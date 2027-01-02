import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';
import siteConfig from '@generated/docusaurus.config';
import { isDummyId } from '@tdev-hooks/useDummyId';
import type ViewStore from '@tdev-stores/ViewStores';
import * as Comlink from 'comlink';
import {
    action,
    computed,
    observable,
    observableRef,
    reaction,
    runInAction,
    type IObservableArray
} from 'mobx';
import { PY_AWAIT_INPUT, PY_CANCEL_ALL, PY_CANCEL_INPUT, PY_INPUT } from '../config';
import type { EventDeliveryResult, ExecutionEvent } from '../events';
import type { ExtensionMessage } from '../extensions';
import ClientExtensions from '../extensions/client';
import { initializeInputServiceWorker } from '../helpers/inputServiceWorker';
import { receiveWorkerMessages } from '../messageChannel';
import type { ErrorMessage, LogMessage, Message } from '../messages';
import type PyodideCode from '../models/PyodideCode';
import PyodideRuntime from '../models/PyodideRuntime';
import ExtensionEventStore from './ExtensionEventStore';

const BASE_URL = siteConfig.baseUrl || '/';
const NO_LOGS: readonly (LogMessage | ErrorMessage)[] = [];

interface InputRequest {
    requestId: string;
    serviceWorker: ServiceWorker;
}

export default class PyodideStore {
    viewStore: ViewStore;
    // By editor id, not on the document: loading the page's content again, e.g. after a reconnect, replaces it.
    readonly executions = observable.map<string, number>();
    /** The latest executions whose code has started, after preparing Python and its packages. */
    private readonly startedExecutions = observable.map<string, number>();
    private readonly logs = observable.map<string, IObservableArray<LogMessage | ErrorMessage>>([], {
        deep: false
    });
    readonly events = new ExtensionEventStore(this);
    readonly extensions: ClientExtensions;
    private readonly retainedRuntimes = new Set<string>();
    private readonly runtimes = new Map<string, PyodideRuntime>();
    private idleRuntime?: PyodideRuntime;
    // Delayed callbacks may arrive after completion; stop/restart invalidates them.
    private readonly latestExecutions = new Map<string, number>();
    private nextExecutionId = 0;
    private clientId = '';
    private readonly inputRequests = new Map<string, InputRequest>();
    private initialization: Promise<void> | null = null;
    private readonly cancellations = new Map<number, () => void>();
    @observable accessor initializationState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
    @observable accessor initializationError: string | null = null;
    @observableRef accessor _serviceWorkerRegistration: ServiceWorker | null = null;
    awaitingInputPrompt = observable.map<string, string | null>();
    constructor(viewStore: ViewStore) {
        this.viewStore = viewStore;
        this.extensions = new ClientExtensions(viewStore.root, this.events);
        if (ExecutionEnvironment.canUseDOM && 'serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', this.handleInputMessage);
            window.addEventListener('beforeunload', () => this.cancelAllCodeExecutions());
        }
        // Code must not run unseen: its output is gone once the user leaves the page or,
        // as a teacher, switches to another user's documents.
        reaction(
            () => [viewStore.root.pageStore.currentPath, viewStore.root.userStore.viewedUserId],
            () => this.leaveEditors()
        );
    }

    isPreparing(id: string): boolean {
        return this.executions.has(id) && this.startedExecutions.get(id) !== this.executions.get(id);
    }

    logsOf(id: string): readonly (LogMessage | ErrorMessage)[] {
        return this.logs.get(id) ?? NO_LOGS;
    }

    @action
    clearLogs(id: string) {
        this.logs.delete(id);
    }

    @action
    addLog(message: LogMessage | ErrorMessage) {
        const logs = this.logs.get(message.id);
        if (logs) {
            logs.push(message);
            return;
        }
        this.logs.set(message.id, observable.array([message], { deep: false }));
    }

    @action
    async run(code: PyodideCode) {
        if (this.executions.has(code.id)) {
            return;
        }
        const executionId = ++this.nextExecutionId;
        const source = code.combinedCode;
        const title = code.title;
        const packages = [...code.meta.packages];
        this.clearLogs(code.id);
        this.executions.set(code.id, executionId);
        this.latestExecutions.set(code.id, executionId);
        this.retainedRuntimes.delete(code.id);
        const stopped = new Promise<void>((resolve) => {
            this.cancellations.set(executionId, resolve);
        });
        let runtime: PyodideRuntime | undefined;
        let closeChannel: (() => void) | undefined;
        try {
            const initialized = await Promise.race([
                this.initialize().then(() => true),
                stopped.then(() => false)
            ]);
            if (!initialized || this.latestExecutions.get(code.id) !== executionId) {
                return;
            }
            runtime = this.runtimeFor(code.id);
            const worker = await Promise.race([
                runtime.api,
                runtime.stopped.then(() => null),
                stopped.then(() => null)
            ]);
            if (!worker || this.latestExecutions.get(code.id) !== executionId) {
                return;
            }
            if (!runtime.isUsable) {
                throw new Error('Python worker failed. Run the code again to retry.');
            }
            const { port1, port2 } = new MessageChannel();
            closeChannel = receiveWorkerMessages(
                port1,
                action((message: Message) => {
                    if (this.latestExecutions.get(code.id) === executionId) {
                        this.handleMessage(code, message);
                    }
                })
            );
            const result = await Promise.race([
                worker.run(
                    code.id,
                    source,
                    Comlink.transfer(port2, [port2]),
                    title,
                    this.clientId,
                    executionId,
                    packages
                ),
                runtime.stopped,
                runtime.failed
            ]);
            runInAction(() => {
                if (result && this.latestExecutions.get(code.id) === executionId) {
                    const { message } = result;
                    if (!result.reusable) {
                        this.retainedRuntimes.add(code.id);
                    }
                    if (!(message.type === 'log' && !message.message)) {
                        this.handleMessage(code, message);
                    }
                }
            });
        } catch (error: unknown) {
            runInAction(() => {
                if (this.latestExecutions.get(code.id) !== executionId) {
                    return;
                }
                const message = error instanceof Error ? error.message : String(error);
                this.addLog({ type: 'error', message, id: code.id, timeStamp: Date.now() });
                this.cancelCodeExecution(code.id);
                this.retainedRuntimes.add(code.id);
                this.latestExecutions.delete(code.id);
            });
        } finally {
            closeChannel?.();
            runInAction(() => {
                this.events.close(code.id, executionId);
                this.cancellations.delete(executionId);
                if (this.executions.get(code.id) === executionId) {
                    this.endExecution(code.id);
                }
                if (runtime) {
                    this.releaseRuntime(code.id, runtime);
                }
            });
        }
    }

    @action
    stopExecution(id: string) {
        const executionId = this.executions.get(id);
        if (executionId === undefined) {
            return;
        }
        this.latestExecutions.delete(id);
        this.events.close(id, executionId);
        if (this.awaitingInputPrompt.has(id)) {
            this.cancelCodeExecution(id);
        }
        this.cancellations.get(executionId)?.();
        this.cancellations.delete(executionId);
        this.endExecution(id);
        this.runtimes.get(id)?.terminate();
        this.runtimes.delete(id);
        // One warm replacement for all editors: a stopped editor may never run again.
        this.idleRuntime ??= new PyodideRuntime();
        this.retainedRuntimes.delete(id);
    }

    @action
    handleMessage(code: PyodideCode, message: Message) {
        switch (message.type) {
            case 'execution-started':
                this.startedExecutions.set(code.id, message.executionId);
                break;
            case 'event-subscriptions':
                if (message.operation === 'close') {
                    this.events.close(code.id, message.executionId);
                } else {
                    this.events.open(code.id, message.executionId, message.sources);
                }
                break;
            case 'extension':
                this.handleExtensionMessage(code, message);
                break;
            case 'clear':
                this.clearLogs(code.id);
                break;
            case 'log':
                this.addLog(message);
                break;
            case 'error':
                this.retainedRuntimes.add(code.id);
                this.addLog(message);
                break;
        }
    }

    async deliverEvent(event: ExecutionEvent): Promise<EventDeliveryResult> {
        if (this.executions.get(event.editorId) !== event.executionId) {
            return 'inactive';
        }
        const runtime = this.runtimes.get(event.editorId);
        if (!runtime) {
            return 'inactive';
        }
        return runtime.deliverEvent(event);
    }

    @computed
    get isInitialized() {
        return this.initializationState === 'ready';
    }

    @action
    cancelCodeExecution(id: string) {
        const request = this.inputRequests.get(id);
        if (!request) {
            return;
        }
        this.awaitingInputPrompt.delete(id);
        this.inputRequests.delete(id);
        const notified = this.notifyInputWorker(request.serviceWorker, {
            type: PY_CANCEL_INPUT,
            requestId: request.requestId
        });
        if (!notified) {
            this.failInput(id);
        }
    }

    @action
    cancelAllCodeExecutions() {
        const workers = new Set([...this.inputRequests.values()].map((request) => request.serviceWorker));
        if (this._serviceWorkerRegistration) {
            workers.add(this._serviceWorkerRegistration);
        }
        for (const id of [...this.inputRequests.keys()]) {
            this.cancelCodeExecution(id);
        }
        this.awaitingInputPrompt.clear();
        for (const worker of workers) {
            this.notifyInputWorker(worker, { type: PY_CANCEL_ALL });
        }
    }

    @action
    sendInputResponse(id: string, value: string) {
        const request = this.inputRequests.get(id);
        if (!request) {
            return;
        }
        this.awaitingInputPrompt.delete(id);
        this.inputRequests.delete(id);
        const notified = this.notifyInputWorker(request.serviceWorker, {
            type: PY_INPUT,
            requestId: request.requestId,
            value
        });
        if (!notified) {
            this.failInput(id);
        }
    }

    /** Stops by id, without the remote action of PyodideCode.stopExecution(): only this browser's view changed. */
    @action
    private leaveEditors() {
        for (const id of [...this.executions.keys()]) {
            this.stopExecution(id);
        }
        // Ids of editors without a stored document are generated, and may be used again on the next page.
        [...this.logs.keys()].filter(isDummyId).forEach((id) => this.logs.delete(id));
    }

    private handleExtensionMessage(code: PyodideCode, message: ExtensionMessage) {
        const executionId = this.executions.get(code.id);
        try {
            this.extensions.handleMessage(code, message);
        } catch (error: unknown) {
            if (executionId === undefined || this.executions.get(code.id) !== executionId) {
                return;
            }
            this.addLog({
                type: 'error',
                message: error instanceof Error ? error.message : String(error),
                id: code.id,
                timeStamp: Date.now()
            });
            this.stopExecution(code.id);
        }
    }

    private initialize(): Promise<void> {
        if (this.isInitialized && this._serviceWorkerRegistration === navigator.serviceWorker.controller) {
            return Promise.resolve();
        }
        if (this.initialization) {
            return this.initialization;
        }
        runInAction(() => {
            this.initializationState = 'loading';
            this.initializationError = null;
            this._serviceWorkerRegistration = null;
        });
        this.initialization = initializeInputServiceWorker(BASE_URL)
            .then(
                action(({ serviceWorker, clientId }) => {
                    this._serviceWorkerRegistration = serviceWorker;
                    this.clientId = clientId;
                    this.initializationState = 'ready';
                })
            )
            .catch(
                action((error: unknown) => {
                    this.initializationState = 'error';
                    this.initializationError = error instanceof Error ? error.message : String(error);
                    throw error;
                })
            )
            .finally(() => {
                this.initialization = null;
            });
        return this.initialization;
    }

    private handleInputMessage = action((event: MessageEvent) => {
        if (event.data?.type !== PY_AWAIT_INPUT || !(event.source instanceof ServiceWorker)) {
            return;
        }
        const { id, executionId } = event.data;
        if (this.executions.get(id) !== executionId || this.latestExecutions.get(id) !== executionId) {
            this.notifyInputWorker(event.source, { type: PY_CANCEL_INPUT, requestId: event.data.requestId });
            return;
        }
        this.inputRequests.set(event.data.id, {
            requestId: event.data.requestId,
            serviceWorker: event.source
        });
        this.awaitingInputPrompt.set(event.data.id, event.data.prompt);
    });

    private endExecution(id: string) {
        this.executions.delete(id);
        this.startedExecutions.delete(id);
    }

    private runtimeFor(id: string) {
        const retainedRuntime = this.runtimes.get(id);
        if (retainedRuntime?.isUsable) {
            return retainedRuntime;
        }
        retainedRuntime?.terminate();
        let runtime = this.idleRuntime;
        this.idleRuntime = undefined;
        if (runtime && !runtime.isUsable) {
            runtime.terminate();
            runtime = undefined;
        }
        runtime ||= new PyodideRuntime();
        this.runtimes.set(id, runtime);
        return runtime;
    }

    private releaseRuntime(id: string, runtime: PyodideRuntime) {
        if (this.runtimes.get(id) !== runtime) {
            return;
        }
        if (this.retainedRuntimes.has(id) || !runtime.isUsable) {
            return;
        }
        this.runtimes.delete(id);
        this.idleRuntime?.terminate();
        this.idleRuntime = runtime;
    }

    private notifyInputWorker(
        worker: ServiceWorker,
        message: { type: string; requestId?: string; value?: string }
    ): boolean {
        try {
            worker.postMessage(message);
            return true;
        } catch {
            return false;
        }
    }

    private failInput(id: string) {
        this.runtimes
            .get(id)
            ?.fail(new Error('Python input connection failed. Run the code again to retry.'));
    }
}
