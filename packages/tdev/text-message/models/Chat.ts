import DocumentStore from '@tdev-stores/DocumentStore';
import { orderBy } from 'es-toolkit/array';
import { action, computed } from 'mobx';
import TextMessage from './TextMessage';

/**
 * The messages of a chat are `text_message` documents directly on its document root:
 * the same chat works in a page (`<SimpleChat id>`) and as an activity.
 */
class Chat {
    readonly documentRootId: string;
    readonly store: DocumentStore;

    constructor(documentRootId: string, store: DocumentStore) {
        this.documentRootId = documentRootId;
        this.store = store;
    }

    @computed
    get documentRoot() {
        return this.store.root.documentRootStore.find(this.documentRootId);
    }

    @computed
    get messages(): TextMessage[] {
        const documents = this.documentRoot?.documents ?? [];
        const messages = documents.filter((document) => document instanceof TextMessage);
        return orderBy(messages, ['createdAt', 'id'], ['asc', 'asc']);
    }

    @computed
    get canRead() {
        return !!this.documentRoot?.hasReadAccess;
    }

    /** Not before the root is loaded: messages cannot be created on a dummy root, e.g. one that `replacePermissionsOfRoots` adds for a list. */
    @computed
    get canWrite() {
        const root = this.documentRoot;
        return !!root && !root.isDummy && root.hasRWAccess;
    }

    /** Resolves to whether the message was sent. */
    @action
    send(text: string): Promise<boolean> {
        const trimmed = text.trim();
        if (!trimmed || !this.canWrite) {
            return Promise.resolve(false);
        }
        return this.store
            .create({ documentRootId: this.documentRootId, type: 'text_message', data: { text: trimmed } })
            .then((message) => !!message);
    }

    /** Deletes the messages the user may delete: all of them for managers of an activity. */
    @action
    clearHistory() {
        const deletable = this.messages.filter((message) => this.store.canDelete(message));
        return Promise.all(deletable.map((message) => this.store.apiDelete(message)));
    }
}

export default Chat;
