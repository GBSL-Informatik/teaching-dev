/// <reference types="@rspack/core/module" />
import { ActivityStore } from '@tdev-stores/ActivityStore';
import { AdminStore } from '@tdev-stores/AdminStore';
import { DocumentRootStore } from '@tdev-stores/DocumentRootStore';
import DocumentStore from '@tdev-stores/DocumentStore';
import { PageStore } from '@tdev-stores/PageStore';
import PermissionStore from '@tdev-stores/PermissionStore';
import { SessionStore } from '@tdev-stores/SessionStore';
import SiteStore from '@tdev-stores/SiteStore';
import { SocketDataStore } from '@tdev-stores/SocketDataStore';
import { StudentGroupStore } from '@tdev-stores/StudentGroupStore';
import { UserStore } from '@tdev-stores/UserStore';
import { action } from 'mobx';
import React from 'react';
import { AuthStore } from './AuthStore';
import ComponentStore from './ComponentStore';
import ViewStore from './ViewStores';

export class RootStore {
    documentRootStore: DocumentRootStore;
    userStore: UserStore;
    sessionStore: SessionStore;
    socketStore: SocketDataStore;
    studentGroupStore: StudentGroupStore;
    permissionStore: PermissionStore;
    documentStore: DocumentStore;
    pageStore: PageStore;
    adminStore: AdminStore;
    siteStore: SiteStore;
    viewStore: ViewStore;
    authStore: AuthStore;
    componentStore: ComponentStore;
    activityStore: ActivityStore;

    // @observable accessor initialized = false;
    constructor() {
        this.viewStore = new ViewStore(this);
        this.documentRootStore = new DocumentRootStore(this);
        this.sessionStore = new SessionStore(this);
        this.userStore = new UserStore(this);
        this.socketStore = new SocketDataStore(this);
        this.studentGroupStore = new StudentGroupStore(this);
        this.permissionStore = new PermissionStore(this);
        this.documentStore = new DocumentStore(this);
        this.pageStore = new PageStore(this);
        this.adminStore = new AdminStore(this);
        this.siteStore = new SiteStore(this);
        this.authStore = new AuthStore(this);
        this.componentStore = new ComponentStore(this);
        this.activityStore = new ActivityStore(this);
    }

    @action
    load(userId: string) {
        this.pageStore.loadPageIndex();
        this.sessionStore.setCurrentUserId(userId);
        this.sessionStore.setIsLoggedIn(!!userId);
        this.userStore.loadCurrent().then((user) => {
            if (user) {
                this.socketStore.reconnect();
                this.documentRootStore.loadQueued();
                /**
                 * load stores
                 */

                this.userStore.load();
                this.studentGroupStore.load();
                if (user.hasElevatedAccess) {
                    this.adminStore.load();
                }
            }
        });
    }

    @action
    cleanup() {
        /**
         * could be probably ignored since the page gets reloaded on logout?
         */
        console.log('cleanup data stores');
        this.viewStore.cleanup();
        this.sessionStore.setIsLoggedIn(false);
        this.userStore.cleanup();
        this.socketStore.cleanup();
        this.studentGroupStore.cleanup();
        this.permissionStore.cleanup();
    }
}

export const rootStore = Object.freeze(new RootStore());

// A hot reload replaces the rootStore: close the old socket, otherwise it stays connected.
// No `?.` here: rspack 1.7 compiles `import.meta.webpackHot?.dispose` to `undefined(...)` in production.
if (import.meta.webpackHot) {
    import.meta.webpackHot.dispose(() => rootStore.socketStore.cleanup());
}

export const storesContext = React.createContext(rootStore);
export const StoresProvider = storesContext.Provider;
