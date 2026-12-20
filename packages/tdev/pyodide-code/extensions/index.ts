import type { RootStore } from '@tdev-stores/rootStore';
import { createElement, type ComponentType, type ReactNode } from 'react';
import type { ExecutionEventSource } from '../events';
import type PyodideCode from '../models/PyodideCode';
import type ExtensionEventStore from '../stores/ExtensionEventStore';

export interface ExtensionMessage {
    type: 'extension';
    extension: string;
    id: string;
    targetId: string;
    timeStamp: number;
    payload: unknown;
}

export interface WorkerContext<Payload> {
    editorId: string;
    send: (targetId: string, payload: Payload) => void;
    sendAndWait: (targetId: string, payload: Payload) => Promise<void>;
    /** Runs once the Python code has finished, before the last messages are delivered. */
    onFinish: (callback: () => void) => void;
    events: {
        source: (targetId: string) => ExecutionEventSource;
    };
}

export interface ClientContext {
    root: RootStore;
    name: string;
    events: ExtensionEventStore;
}

export interface ExtensionDelivery<Payload> {
    editorId: string;
    /** The editor that runs the code. */
    code: PyodideCode;
    targetId: string;
    timeStamp: number;
    payload: Payload;
}

export interface WorkerExtension {
    createModules: (context: WorkerContext<unknown>) => Record<string, object>;
    pythonModules?: Readonly<Record<string, string>>;
}

export interface EditorOutputProps<Store = unknown> {
    code: PyodideCode;
    store: Store;
}

export interface ClientExtension<Store = unknown> {
    createStore(context: ClientContext): Store;
    handleMessage(store: Store, message: ExtensionDelivery<unknown>): undefined;
    /** Rendered with every Pyodide editor, e.g. for output that belongs to the editor. */
    renderEditorOutput?(store: Store, code: PyodideCode): ReactNode;
}

export interface ClientExtensionOptions<Payload, Store> {
    createStore: (context: ClientContext) => Store;
    handleMessage: (store: Store, message: ExtensionDelivery<Payload>) => undefined;
    EditorOutput?: ComponentType<EditorOutputProps<Store>>;
}

export interface RegisteredExtension<Extension> {
    name: string;
    extension: Extension;
}

export const defineWorkerExtension = <Payload>(
    createModules: (context: WorkerContext<Payload>) => Record<string, object>,
    pythonModules?: Readonly<Record<string, string>>
): WorkerExtension => ({
    pythonModules,
    createModules: (context) =>
        createModules({
            editorId: context.editorId,
            events: context.events,
            send: (targetId, payload) => context.send(targetId, payload),
            sendAndWait: (targetId, payload) => context.sendAndWait(targetId, payload),
            onFinish: (callback) => context.onFinish(callback)
        })
});

export function defineClientExtension<Payload>(
    handleMessage: (context: ClientContext, message: ExtensionDelivery<Payload>) => undefined
): ClientExtension<ClientContext>;
export function defineClientExtension<Payload, Store>(
    options: ClientExtensionOptions<Payload, Store>
): ClientExtension<Store>;
export function defineClientExtension<Payload, Store>(
    options:
        | ClientExtensionOptions<Payload, Store>
        | ((context: ClientContext, message: ExtensionDelivery<Payload>) => undefined)
): ClientExtension<Store> | ClientExtension<ClientContext> {
    if (typeof options === 'function') {
        return defineClientExtension<Payload, ClientContext>({
            createStore: (context) => context,
            handleMessage: options
        });
    }
    const { EditorOutput } = options;
    return {
        createStore: options.createStore,
        renderEditorOutput:
            EditorOutput &&
            ((store: Store, code: PyodideCode) => createElement(EditorOutput, { store, code })),
        // The configured worker and client entries share their payload contract.
        handleMessage: (store: Store, message: ExtensionDelivery<unknown>) =>
            options.handleMessage(store, message as ExtensionDelivery<Payload>)
    };
}
