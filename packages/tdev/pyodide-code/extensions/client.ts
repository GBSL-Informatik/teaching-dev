import extensions from '@tdev-pyodide/client-extensions';
import type { RootStore } from '@tdev-stores/rootStore';
import type { ComponentType } from 'react';
import type PyodideCode from '../models/PyodideCode';
import type ExtensionEventStore from '../stores/ExtensionEventStore';
import type { ClientExtension, EditorOutputProps, ExtensionMessage } from './index';

interface ClientInstance {
    extension: ClientExtension;
    store: unknown;
}

export interface EditorOutputEntry {
    name: string;
    Component: ComponentType<EditorOutputProps>;
    store: unknown;
}

export default class ClientExtensions {
    private readonly instancesByName = new Map<string, ClientInstance>();
    private readonly storesByExtension = new Map<ClientExtension, unknown>();
    readonly editorOutputs: readonly EditorOutputEntry[];

    constructor(root: RootStore, events: ExtensionEventStore) {
        for (const { name, extension } of extensions) {
            if (this.storesByExtension.has(extension)) {
                throw new Error(`Pyodide client entry is registered more than once: ${name}`);
            }
            const store = extension.createStore({ root, name, events });
            this.instancesByName.set(name, { extension, store });
            this.storesByExtension.set(extension, store);
        }
        this.editorOutputs = [...this.instancesByName].flatMap(([name, { extension, store }]) =>
            extension.EditorOutput ? [{ name, Component: extension.EditorOutput, store }] : []
        );
    }

    useStore<Store>(extension: ClientExtension<Store>): Store {
        // A store-typed definition is still the same lookup key as its unknown-typed registration.
        if (!this.storesByExtension.has(extension as ClientExtension)) {
            throw new Error('This Pyodide extension is not configured. Add its folder to extensions.');
        }
        // The definition that creates the store is also its typed lookup key.
        return this.storesByExtension.get(extension as ClientExtension) as Store;
    }

    handleMessage(code: PyodideCode, message: ExtensionMessage) {
        const instance = this.instancesByName.get(message.extension);
        if (!instance) {
            throw new Error(`Unknown Pyodide extension: ${message.extension}`);
        }
        instance.extension.handleMessage(instance.store, {
            editorId: message.id,
            documentRootId: code.documentRootId,
            targetId: message.targetId,
            timeStamp: message.timeStamp,
            payload: message.payload
        });
    }
}
