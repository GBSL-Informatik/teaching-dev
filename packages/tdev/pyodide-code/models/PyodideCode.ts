import { Document as DocumentProps, Factory } from '@tdev-api/document';
import iCode from '@tdev-models/documents/iCode';
import DocumentStore from '@tdev-stores/DocumentStore';
import { orderBy } from 'es-toolkit/array';
import { action, computed, observable } from 'mobx';
import type { ErrorMessage, LogMessage } from '../messages';
import { ModelMeta } from './ModelMeta';

export const createModel: Factory<'pyodide_code'> = (data, store) => {
    return new PyodideCode(data, store);
};

class PyodideCode extends iCode<'pyodide_code'> {
    @observable accessor code: string;
    @observable accessor promptResponse: string | null = null;
    constructor(props: DocumentProps<'pyodide_code'>, store: DocumentStore) {
        super(props, store);
        this.code = props.data?.code || this.meta.initCode || '';
    }

    @action
    clearMessages() {
        this.pyodideStore.clearLogs(this.id);
    }

    @computed
    get logs(): (LogMessage | ErrorMessage)[] {
        return orderBy(this.pyodideStore.logsOf(this.id), ['timeStamp'], ['asc']);
    }

    @computed
    get logErrorIndices(): [number, number][] {
        const indices: [number, number][] = [];
        let currentIndex = 1;
        this.logs.forEach((msg, idx) => {
            const lineCount = msg.message.split('\n').length;
            if (msg.type === 'log') {
                currentIndex += lineCount;
                return;
            }
            indices.push([currentIndex, currentIndex + lineCount - 1]);
            currentIndex += lineCount;
        });
        return indices;
    }

    get canExecute(): boolean {
        return true;
    }

    @computed
    get isExecuting(): boolean {
        return this.pyodideStore.executions.has(this.id);
    }

    @computed
    get isPreparing(): boolean {
        return this.pyodideStore.isPreparing(this.id);
    }

    @computed
    get pyodideStore() {
        return this.store.root.viewStore.useStore('pyodideStore');
    }

    @computed
    get hasPrompt(): boolean {
        return this.pyodideStore.awaitingInputPrompt.has(this.id);
    }

    get promptText(): string | null {
        return this.pyodideStore.awaitingInputPrompt.get(this.id) || null;
    }

    @action
    setPromptResponse(response: string) {
        this.promptResponse = response;
    }

    @action
    sendPromptResponse() {
        this.pyodideStore.sendInputResponse(this.id, this.promptResponse ?? '');
        this.promptResponse = null;
    }

    @action
    cancelPrompt() {
        this.stopExecution();
    }

    @action
    runCode(skipRemoteTrigger: boolean = false) {
        if (this.isExecuting) {
            this.stopExecution(skipRemoteTrigger);
        }
        this.pyodideStore.run(this);
        if (this.isPresenting && this.canEdit && this.canExecute && !skipRemoteTrigger) {
            this.triggerRemoteAction({ action: 'runCode' });
        }
    }

    @action
    stopExecution(skipRemoteTrigger: boolean = false) {
        this.promptResponse = null;
        this.pyodideStore.stopExecution(this.id);
        if (this.isPresenting && this.canEdit && this.canExecute && !skipRemoteTrigger) {
            this.triggerRemoteAction({ action: 'stopExecution' });
        }
    }

    @computed
    get meta(): ModelMeta {
        if (this.root?.type === 'pyodide_code') {
            return this.root.meta as ModelMeta;
        }
        return new ModelMeta({});
    }
}

export default PyodideCode;
