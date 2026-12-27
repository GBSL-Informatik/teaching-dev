import { Activity as ActivityProps } from '@tdev-api/activity';
import { UnknownMeta } from '@tdev-models/documents/Unknown';
import { RWAccess } from '@tdev-models/helpers/accessPolicy';
import type { ActivityStore } from '@tdev-stores/ActivityStore';
import { action, computed, observable } from 'mobx';

/** The meta until a content component loads the root again with the meta of its document type, if it needs one. */
const ROOT_META = new UnknownMeta();

/**
 * An activity of a list, e.g. a chat. Its content is the document root with the same id.
 * Activity types with content of their own extend it, see `ActivityTypeConfig.model`.
 */
class Activity {
    readonly store: ActivityStore;
    readonly id: string;
    readonly listId: string;
    readonly type: string;
    readonly createdAt: Date;

    @observable accessor name: string;
    @observable accessor ownerId: string | null;
    @observable accessor updatedAt: Date;
    @observable accessor _canManage: boolean;

    constructor(props: ActivityProps, store: ActivityStore) {
        this.store = store;
        this.id = props.id;
        this.listId = props.listId;
        this.type = props.type;
        this.createdAt = new Date(props.createdAt);
        this.name = props.name;
        this.ownerId = props.ownerId;
        this.updatedAt = new Date(props.updatedAt);
        this._canManage = props.canManage;
    }

    @action
    updateFromApi(props: ActivityProps) {
        this.name = props.name;
        this.ownerId = props.ownerId;
        this.updatedAt = new Date(props.updatedAt);
        this._canManage = props.canManage;
    }

    /** Whether the current user may rename and delete the activity and set its permissions, as the api decides. */
    @computed
    get canManage() {
        return this._canManage && !this.store.root.userStore.isUserSwitched;
    }

    /** Inside activities, managers and members with write access to documents of others delete them (R15). */
    @computed
    get canDeleteDocumentsOfOthers() {
        if (this.canManage) {
            return true;
        }
        return RWAccess.has(this.documentRoot?.sharedPermission) && !this.store.root.userStore.isUserSwitched;
    }

    @computed
    get activityType() {
        return this.store.activityType(this.type);
    }

    @computed
    get documentRoot() {
        return this.store.root.documentRootStore.find(this.id);
    }

    @computed
    get href() {
        return `/activities/${this.id}`;
    }

    /** Loads the document root with its permissions and documents, again after a reconnect. */
    @action
    loadContent() {
        this.store.root.documentRootStore.loadInNextBatch(this.id, this.documentRoot?.meta ?? ROOT_META, {
            documentRoot: 'replace',
            skipCreate: true
        });
    }

    @action
    rename(name: string) {
        return this.store.rename(this, name);
    }

    @action
    destroy() {
        return this.store.destroy(this);
    }
}

export default Activity;
