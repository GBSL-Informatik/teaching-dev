import { Access } from '@tdev-api/document';
import {
    GroupPermission as GroupPermissionProps,
    Permissions,
    UserPermission as UserPermissionProps,
    documentRootPermissions as apiDocumentRootPermissions,
    createGroupPermission as createGroupPermissionApi,
    createUserPermission as createUserPermissionApi,
    deleteGroupPermission as deleteGroupPermissionApi,
    deleteUserPermission as deleteUserPermissionApi,
    updateGroupPermission as updateGroupPermissionApi,
    updateUserPermission as updateUserPermissionApi
} from '@tdev-api/permission';
import DocumentRoot from '@tdev-models/DocumentRoot';
import GroupPermission from '@tdev-models/GroupPermission';
import StudentGroup from '@tdev-models/StudentGroup';
import User from '@tdev-models/User';
import UserPermission from '@tdev-models/UserPermission';
import { UnknownMeta } from '@tdev-models/documents/Unknown';
import { AccessLevels, NoneAccess } from '@tdev-models/helpers/accessPolicy';
import iStore, { ApiState } from '@tdev-stores/iStore';
import { RootStore } from '@tdev-stores/rootStore';
import { action, computed, observable } from 'mobx';
import { computedFn } from 'mobx-utils';

const LOAD_PERMISSIONS_REQUEST = 'load-all-permissions';

// One key per set of ids: concurrent loads of different document roots must not abort each other.
const loadPermissionsRequestKey = (documentRootIds: string[]) => {
    const sortedIds = [...documentRootIds].sort();
    return `${LOAD_PERMISSIONS_REQUEST}-${sortedIds.join(',')}` as const;
};

class PermissionStore extends iStore<`update-${string}`> {
    readonly root: RootStore;
    userPermissions = observable.array<UserPermission>([]);
    groupPermissions = observable.array<GroupPermission>([]);
    // A map instead of a set: ObservableSet.has() tracks the whole set.
    // See https://mobx.js.org/api.html#observableset
    private readonly loadedDocumentRootIds = observable.map<string, true>();

    constructor(root: RootStore) {
        super();
        this.root = root;
    }

    findUserPermission = computedFn(
        function (this: PermissionStore, id?: string): UserPermission | undefined {
            if (!id) {
                return;
            }
            return this.userPermissions.find((d) => d.id === id);
        },
        { keepAlive: true }
    );

    findGroupPermission = computedFn(
        function (this: PermissionStore, id?: string): GroupPermission | undefined {
            if (!id) {
                return;
            }
            return this.groupPermissions.find((d) => d.id === id);
        },
        { keepAlive: true }
    );

    userPermissionsByDocumentRoot = computedFn(
        function (this: PermissionStore, documentRootId?: string): UserPermission[] {
            if (!documentRootId) {
                return [];
            }
            return this.userPermissions.filter((p) => p.documentRootId === documentRootId);
        },
        { keepAlive: true }
    );

    groupPermissionsByDocumentRoot = computedFn(
        function (this: PermissionStore, documentRootId?: string): GroupPermission[] {
            if (!documentRootId) {
                return [];
            }
            return this.groupPermissions.filter((p) => p.documentRootId === documentRootId);
        },
        { keepAlive: true }
    );

    permissionsByDocumentRoot(documentRootId?: string): (UserPermission | GroupPermission)[] {
        if (!documentRootId) {
            return [];
        }
        return [
            ...this.userPermissionsByDocumentRoot(documentRootId),
            ...this.groupPermissionsByDocumentRoot(documentRootId)
        ];
    }

    hasLoadedPermissions(documentRootId: string) {
        return this.loadedDocumentRootIds.has(documentRootId);
    }

    get studentGroups() {
        return this.root.studentGroupStore.studentGroups;
    }

    @action
    addUserPermission(userPermission: UserPermission) {
        const old = this.findUserPermission(userPermission.id);
        if (old) {
            if (old.access === userPermission.access) {
                return;
            }
            this.userPermissions.remove(old);
        }
        this.userPermissions.push(userPermission);
    }

    @action
    addGroupPermission(groupPermission: GroupPermission) {
        const old = this.findGroupPermission(groupPermission.id);
        if (old) {
            if (old.access === groupPermission.access) {
                return;
            }
            this.groupPermissions.remove(old);
        }
        this.groupPermissions.push(groupPermission);
    }

    @action
    handleUserPermissionUpdate(permission: UserPermissionProps) {
        const docRoot = this.root.documentRootStore.find(permission.documentRootId);
        if (!docRoot) {
            return;
        }
        const newPermission = new UserPermission(permission, this);
        const old = docRoot.permission;
        this.addUserPermission(newPermission);
        const needsReload = NoneAccess.has(old) && !NoneAccess.has(docRoot.permission);
        if (needsReload) {
            this.root.documentRootStore.reload(docRoot);
        }
    }

    @action
    handleGroupPermissionUpdate(permission: GroupPermissionProps) {
        const docRoot = this.root.documentRootStore.find(permission.documentRootId);
        if (!docRoot) {
            return;
        }
        const newPermission = new GroupPermission(permission, this);
        const needsReload =
            NoneAccess.has(docRoot.permission) &&
            !NoneAccess.has(permission.access) &&
            AccessLevels.get(permission.access)! < AccessLevels.get(docRoot.permission)!;
        if (needsReload) {
            this.root.documentRootStore.reload(docRoot);
        } else {
            this.addGroupPermission(newPermission);
        }
    }

    @action
    createUserPermission(documentRootId: string, user: User, access: Access) {
        return this.withAbortController(`create-${documentRootId}-${user.id}`, async (signal) => {
            return createUserPermissionApi(
                {
                    userId: user.id,
                    access: access,
                    documentRootId: documentRootId
                },
                signal.signal
            ).then(({ data }) => {
                this.addUserPermission(new UserPermission(data, this));
                return true;
            });
        });
    }

    @action
    createOrUpdateUserPermission(documentRootId: string, user: User, access: Access) {
        const existingPermission = this.userPermissionsByDocumentRoot(documentRootId).find(
            (p) => p.userId === user.id
        );
        if (existingPermission) {
            return existingPermission.setAccess(access);
        } else {
            return this.createUserPermission(documentRootId, user, access);
        }
    }

    @action
    createOrUpdateGroupPermission(documentRootId: string, group: StudentGroup, access: Access) {
        const existingPermission = this.groupPermissionsByDocumentRoot(documentRootId).find(
            (p) => p.groupId === group.id
        );
        if (existingPermission) {
            existingPermission.setAccess(access);
            return Promise.resolve(existingPermission);
        } else {
            return this.createGroupPermission(documentRootId, group, access);
        }
    }

    @action
    createGroupPermission(documentRootId: string, group: StudentGroup, access: Access) {
        return this.withAbortController(`create-${documentRootId}-${group.id}`, async (signal) => {
            return createGroupPermissionApi(
                {
                    groupId: group.id,
                    access: access,
                    documentRootId: documentRootId
                },
                signal.signal
            ).then(({ data }) => {
                const permission = new GroupPermission(data, this);
                this.addGroupPermission(permission);
                return permission;
            });
        });
    }

    @action
    saveUserPermission(permission: UserPermission) {
        return this.withAbortController(`update-${permission.id}`, async (signal) => {
            return updateUserPermissionApi(permission.id, permission.access, signal.signal).then(
                ({ data }) => {
                    this.addUserPermission(new UserPermission(data, this));
                }
            );
        });
    }

    @action
    saveGroupPermission(permission: GroupPermission) {
        this.withAbortController(`update-${permission.id}`, async (signal) => {
            return updateGroupPermissionApi(permission.id, permission.access, signal.signal).then(
                ({ data }) => {
                    this.addGroupPermission(new GroupPermission(data, this));
                }
            );
        });
    }

    @action
    removeFromStore(permission?: UserPermission | GroupPermission) {
        if (!permission) {
            return;
        }
        if (permission instanceof UserPermission) {
            this.userPermissions.remove(permission);
        } else {
            this.groupPermissions.remove(permission);
        }
        this.loadedDocumentRootIds.delete(permission.documentRootId);
    }

    @action
    removeFromStoreByDocumentRootIds(documentRootIds: string[]) {
        const docIds = new Set(documentRootIds);
        const filteredUserPermissions = this.userPermissions.filter((p) => !docIds.has(p.documentRootId));
        const filteredGroupPermissions = this.groupPermissions.filter((p) => !docIds.has(p.documentRootId));
        this.userPermissions.replace(filteredUserPermissions);
        this.groupPermissions.replace(filteredGroupPermissions);
        documentRootIds.forEach((id) => this.loadedDocumentRootIds.delete(id));
    }

    @action
    deleteUserPermission(permission?: UserPermission) {
        if (!permission) {
            return Promise.resolve();
        }
        this.withAbortController(`destroy-${permission.id}`, async (signal) => {
            return deleteUserPermissionApi(permission.id, signal.signal).then(
                action(({ data }) => {
                    this.userPermissions.remove(permission);
                })
            );
        });
    }

    @action
    deleteGroupPermission(permission?: GroupPermission) {
        if (!permission) {
            return Promise.resolve();
        }
        this.withAbortController(`destroy-${permission.id}`, async (signal) => {
            return deleteGroupPermissionApi(permission.id, signal.signal).then(
                action(({ data }) => {
                    this.groupPermissions.remove(permission);
                })
            );
        });
    }

    @computed
    get isLoadingPermissions() {
        return [...this.apiState.entries()].some(
            ([key, state]) => key.startsWith(LOAD_PERMISSIONS_REQUEST) && state === ApiState.SYNCING
        );
    }

    @action
    loadAllPermissions(documentRootIds: string[], forceReload: boolean = false) {
        const { current } = this.root.userStore;
        if (!current?.hasElevatedAccess) {
            // API currently only allows elevated users to load permissions.
            return Promise.resolve();
        }
        const idsToLoad = forceReload
            ? documentRootIds
            : documentRootIds.filter(
                  (id) => !this.root.documentRootStore.find(id) || !this.hasLoadedPermissions(id)
              );
        if (idsToLoad.length === 0) {
            return Promise.resolve();
        }
        return this.withAbortController(loadPermissionsRequestKey(idsToLoad), async (signal) => {
            return apiDocumentRootPermissions(idsToLoad, signal.signal).then(
                action(({ data }) => {
                    data.forEach((permissions) => this.addLoadedPermissions(permissions));
                })
            );
        });
    }

    /**
     * Adds the access and the permissions of a document root, as returned by `POST /documentRoots/permissions`.
     * For teachers, the response has only the permissions of their own groups and students, so nothing is removed.
     */
    @action
    addLoadedPermissions(p: Permissions) {
        const current = this.root.documentRootStore.find(p.id);
        if (current && !current.isUnknown) {
            current.setRootAccess(p.access, true);
            current.setSharedAccess(p.sharedAccess, true);
        } else {
            this.addDummyRoot(p);
        }
        this.addPermissionsOf(p);
    }

    /**
     * Replaces the permissions of document roots with complete responses of the api, e.g. those of activities
     * for managers, in one action. Roots that are not loaded are added as dummies, e.g. for a list.
     */
    @action
    replacePermissionsOfRoots(permissions: Permissions[]) {
        this.removeFromStoreByDocumentRootIds(permissions.map((p) => p.id));
        permissions.forEach((p) => {
            if (!this.root.documentRootStore.find(p.id)) {
                this.addDummyRoot(p);
            }
            this.addPermissionsOf(p);
        });
    }

    @action
    cleanup() {
        this.userPermissions.clear();
        this.groupPermissions.clear();
        this.loadedDocumentRootIds.clear();
    }

    private addDummyRoot(p: Permissions) {
        const docRoot = new DocumentRoot(
            { id: p.id, access: p.access, sharedAccess: p.sharedAccess },
            new UnknownMeta(),
            this.root.documentRootStore,
            true
        );
        this.root.documentRootStore.addDocumentRoot(docRoot);
    }

    private addPermissionsOf(p: Permissions) {
        p.userPermissions.forEach((up) => {
            this.addUserPermission(new UserPermission({ ...up, documentRootId: p.id }, this));
        });
        p.groupPermissions.forEach((gp) => {
            this.addGroupPermission(new GroupPermission({ ...gp, documentRootId: p.id }, this));
        });
        this.loadedDocumentRootIds.set(p.id, true);
    }
}

export default PermissionStore;
