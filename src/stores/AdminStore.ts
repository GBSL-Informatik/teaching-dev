import {
    AllowedAction,
    allowedActions as apiAllowedActions,
    createAllowedAction as apiCreateAllowedAction,
    deleteAllowedAction as apiDeleteAllowedAction,
    exportUserData,
    linkUserPassword,
    revokeUserPassword
} from '@tdev-api/admin';
import { DocumentType } from '@tdev-api/document';
import iStore from '@tdev-stores/iStore';
import { RootStore } from '@tdev-stores/rootStore';
import { authClient } from '@tdev/auth-client';
import { HttpStatusCode } from 'axios';
import { action, observable } from 'mobx';

export class AdminStore extends iStore<
    `set-user-pw-${string}` | `revoke-user-pw-${string}` | `request-user-data-export-${string}`
> {
    readonly root: RootStore;
    allowedActions = observable<AllowedAction>([]);
    constructor(root: RootStore) {
        super();
        this.root = root;
    }

    @action
    load() {
        return this.withAbortController(`load-all`, async (ct) => {
            return apiAllowedActions(ct.signal).then(
                action((res) => {
                    this.allowedActions.replace(res.data);
                })
            );
        });
    }

    @action
    destroyAllowedAction(id: string) {
        const allowedAction = this.allowedActions.find((a) => a.id === id);
        if (allowedAction) {
            return this.withAbortController(`destroy-${id}`, async (ct) => {
                return apiDeleteAllowedAction(id, ct.signal).then(
                    action((res) => {
                        this.allowedActions.remove(allowedAction);
                    })
                );
            });
        }
        return Promise.resolve();
    }

    @action
    createAllowedAction(allowedAction: `update@${string}`, documentType: DocumentType) {
        return this.withAbortController(`create-new`, async (ct) => {
            return apiCreateAllowedAction({ action: allowedAction, documentType }, ct.signal).then(
                action((res) => {
                    this.allowedActions.push(res.data);
                })
            );
        });
    }

    /**
     * Admins may manage the password of any user. Teachers may manage the passwords of students
     * in the groups they administrate, but never those of other teachers or admins.
     */
    canManagePassword(userId: string): boolean {
        const current = this.root.userStore.current;
        if (!current) {
            return false;
        }
        if (current.isAdmin) {
            return true;
        }
        if (!current.isTeacher) {
            return false;
        }
        const user = this.root.userStore.find(userId);
        if (!user?.isStudent) {
            return false;
        }
        return this.root.studentGroupStore.managedStudentGroups.some(
            (group) => group.adminIds.has(current.id) && group.userIds.has(userId)
        );
    }

    @action
    setUserPassword(userId: string, newPassword: string) {
        if (!this.canManagePassword(userId)) {
            return Promise.reject(new Error('Not authorized'));
        }
        const user = this.root.userStore.find(userId);
        if (user && user.hasEmailPasswordAuth) {
            return authClient.admin
                .setUserPassword({
                    userId: userId,
                    newPassword: newPassword
                })
                .then((res) => {
                    if (res.data) {
                        return { success: true, id: userId };
                    }
                    return { success: false, id: userId, reason: res.error?.message || 'Unbekannter Fehler' };
                })
                .catch((err) => {
                    return { success: false, id: userId, reason: err.message || 'Unbekannter Fehler' };
                });
        }
        return this.withAbortController(`set-user-pw-${userId}`, async (ct) => {
            return linkUserPassword(userId, newPassword, ct.signal);
        })
            .then((res) => {
                if (res.status === HttpStatusCode.Created) {
                    return { success: true, id: userId };
                }
                return { success: false, id: userId, reason: 'Unbekannter Fehler' };
            })
            .catch((err) => {
                return { success: false, id: userId, reason: err.message || 'Unbekannter Fehler' };
            });
    }

    @action
    revokeUserPassword(userId: string) {
        if (!this.canManagePassword(userId)) {
            return Promise.reject(new Error('Not authorized'));
        }
        return this.withAbortController(`revoke-user-pw-${userId}`, async (ct) => {
            return revokeUserPassword(userId, ct.signal);
        });
    }

    @action
    requestUserDataExport(userIds: string[], ignoredDocumentTypes: DocumentType[] = ['script_version']) {
        return this.withAbortController(`request-user-data-export-${userIds.join('-')}`, async (ct) => {
            return exportUserData(userIds, ignoredDocumentTypes, ct.signal);
        });
    }
}
