import { Activity as ActivityProps } from '@tdev-api/activity';
import { Access } from '@tdev-api/document';
import { UnknownMeta } from '@tdev-models/documents/Unknown';
import { RWAccess } from '@tdev-models/helpers/accessPolicy';
import type { ActivityStore } from '@tdev-stores/ActivityStore';
import { action, compareShallow, computed, observable } from 'mobx';

/**
 * The content has no main document. `useDocumentRoot` does not replace the meta, since the root is loaded already:
 * an activity type with a main document needs a way to set it.
 * Such roots are `isUnknown`, although they are loaded: `PermissionStore.addLoadedPermissions` would replace them with
 * a dummy, see `replacePermissionsOfRoots`. Leaving the admin's `PermissionsControl` removes them from the store
 * (`cleanupUnknownDocumentRoots`), the activity page loads them again when it opens.
 */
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
    /** The own access of the current user to the content, as the api decides: RO or RW, for managers also None. */
    @observable accessor access: Access;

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
        this.access = props.access;
    }

    @action
    updateFromApi(props: ActivityProps) {
        this.name = props.name;
        this.ownerId = props.ownerId;
        this.updatedAt = new Date(props.updatedAt);
        this._canManage = props.canManage;
        this.access = props.access;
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

    /** The group permissions set by managers. Shallow equal, so a list row re-renders only for its own changes. */
    @computed({ equals: compareShallow })
    get setGroupPermissions() {
        return this.store.root.permissionStore.groupPermissionsByDocumentRoot(this.id);
    }

    /** The user permissions set by managers: without the owner's own, which the api adds on creation. */
    @computed({ equals: compareShallow })
    get setUserPermissions() {
        return this.store.root.permissionStore
            .userPermissionsByDocumentRoot(this.id)
            .filter((permission) => permission.userId !== this.ownerId);
    }

    @computed
    get activityType() {
        return this.store.activityType(this.type);
    }

    @computed
    get documentRoot() {
        return this.store.root.documentRootStore.find(this.id);
    }

    /** A list adds a dummy root for the permissions, see `replacePermissionsOfRoots`. */
    @computed
    get isContentLoaded() {
        return !!this.documentRoot && !this.documentRoot.isDummy;
    }

    /**
     * Admins manage all activities, but see the content only after giving themselves access, visible to the owner.
     * Only for managers: members have access, but it is unknown until their student groups are loaded.
     */
    @computed
    get isAccessMissing() {
        return this.canManage && this.isContentLoaded && !this.documentRoot?.hasReadAccess;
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
    transferOwnership(ownerId: string) {
        return this.store.transferOwnership(this, ownerId);
    }

    @action
    destroy() {
        return this.store.destroy(this);
    }
}

export default Activity;
