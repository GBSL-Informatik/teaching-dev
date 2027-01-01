import {
    Activity as ActivityProps,
    allOfList as apiAllOfList,
    create as apiCreate,
    destroy as apiDestroy,
    find as apiFind,
    findPermissions as apiFindPermissions,
    permissionsOfList as apiPermissionsOfList,
    update as apiUpdate,
    UpdateActivity
} from '@tdev-api/activity';
import type { Permissions } from '@tdev-api/permission';
import Activity from '@tdev-models/Activity';
import { ActivityType, ActivityTypeConfig, createActivityType } from '@tdev-models/ActivityType';
import { NoneAccess } from '@tdev-models/helpers/accessPolicy';
import iStore from '@tdev-stores/iStore';
import { RootStore } from '@tdev-stores/rootStore';
import axios from 'axios';
import { orderBy } from 'es-toolkit/array';
import { action, observable } from 'mobx';
import { computedFn } from 'mobx-utils';
import { v4 as uuidv4 } from 'uuid';
import { RegistrationOptions } from './utils/RegistrationOptions';

/**
 * Why an activity is not in the store: the api does not distinguish "unknown" from "no access".
 */
export type ActivityUnavailability = 'notFound' | 'deleted' | 'failed';

export class ActivityStore extends iStore<`list-${string}`> {
    readonly root: RootStore;
    activities = observable.map<string, Activity>([], { deep: false });
    unavailable = observable.map<string, ActivityUnavailability>();
    /** Unlike `apiStateFor`, which is reset shortly after a request, this lasts. Missing until the first answer. */
    listStates = observable.map<string, 'loaded' | 'failed'>();
    private activityTypes = new Map<string, ActivityType>();

    constructor(root: RootStore) {
        super();
        this.root = root;
    }

    /**
     * Registering a type again replaces its previous config and warns,
     * unless `override` says it is replaced on purpose.
     */
    registerActivityType<M extends Activity>(
        config: ActivityTypeConfig<M>,
        options: RegistrationOptions = {}
    ) {
        if (this.activityTypes.has(config.type) && !options.override) {
            console.warn(`Activity type ${config.type} is already registered, replacing it`);
        }
        this.activityTypes.set(config.type, createActivityType(config));
    }

    activityType(type: string): ActivityType | undefined {
        return this.activityTypes.get(type);
    }

    find(id: string): Activity | undefined {
        return this.activities.get(id);
    }

    activitiesOfList = computedFn(
        function (this: ActivityStore, listId: string): Activity[] {
            const ofList = [...this.activities.values()].filter((activity) => activity.listId === listId);
            return orderBy(ofList, ['name', 'createdAt'], ['asc', 'asc']);
        },
        { keepAlive: true }
    );

    /** Also removes the activities of the list the user no longer has access to. */
    @action
    loadList(listId: string) {
        return this.withAbortController(`list-${listId}`, async (ct) => {
            const { data } = await apiAllOfList(listId, ct.signal);
            if (!data) {
                return;
            }
            this.replaceActivitiesOfList(listId, data);
            this.listStates.set(listId, 'loaded');
            // members see only their own access, which the activity record carries
            if (this.activitiesOfList(listId).some((activity) => activity.canManage)) {
                this.loadPermissionsOfList(listId);
            }
        }).catch(
            action((error) => {
                console.warn('Error loading activities', listId, error);
                // keep a loaded list, e.g. while the api restarts
                if (!this.listStates.has(listId)) {
                    this.listStates.set(listId, 'failed');
                }
            })
        );
    }

    /** For the permission badges of managers, one request for the whole list. */
    @action
    loadPermissionsOfList(listId: string) {
        return this.withAbortController(`list-permissions-${listId}`, async (ct) => {
            const { data } = await apiPermissionsOfList(listId, ct.signal);
            if (data) {
                this.root.permissionStore.replacePermissionsOfRoots(data);
            }
        }).catch((error) => console.warn('Error loading permissions of list', listId, error));
    }

    /** Loads the activity without its content (`Activity.loadContent`), e.g. when it is opened or after a reconnect. */
    @action
    load(id: string) {
        return this.withAbortController(`load-${id}`, async (ct) => {
            const { data } = await apiFind(id, ct.signal);
            if (!data) {
                return;
            }
            const activity = this.handleRecord(data);
            // members get their own permissions with the content; managers need all of them for the panel
            if (activity.canManage) {
                this.loadPermissions(id);
            }
        }).catch(
            action((error) => {
                if (isNotFound(error)) {
                    this.handleUnavailable(id, 'notFound');
                    return;
                }
                // keep a loaded activity, e.g. while the api restarts
                console.warn('Error loading activity', id, error);
                if (!this.activities.has(id)) {
                    this.unavailable.set(id, 'failed');
                }
            })
        );
    }

    /** All permissions of the activity's root, for its managers. */
    @action
    loadPermissions(id: string) {
        return this.withAbortController(`load-permissions-${id}`, async (ct) => {
            const { data } = await apiFindPermissions(id, ct.signal);
            if (data) {
                this.root.permissionStore.replacePermissionsOfRoots([data]);
            }
        }).catch((error) => console.warn('Error loading permissions of activity', id, error));
    }

    @action
    create(listId: string, type: string, name: string) {
        const activityType = this.activityType(type);
        if (!activityType) {
            return Promise.reject(new Error(`Unknown activity type ${type}`));
        }
        const props = { id: uuidv4(), listId, type, name, sharedAccess: activityType.sharedAccess };
        return this.withAbortController(`create-${props.id}`, async (ct) => {
            const { data } = await apiCreate(props, ct.signal);
            if (!data) {
                return;
            }
            return this.handleRecord(data.activity);
        });
    }

    @action
    rename(activity: Activity, name: string) {
        return this.update(activity, { name });
    }

    /** Managers hand the activity over to a teacher or an admin, who gets write access (teaching-api#86). */
    @action
    transferOwnership(activity: Activity, ownerId: string) {
        return this.update(activity, { ownerId }).then(() => {
            // the api replaces the new owner's permission, and does not send events to the client that made the request
            if (activity.canManage) {
                this.loadPermissions(activity.id);
            }
        });
    }

    @action
    private update(activity: Activity, data: UpdateActivity) {
        return this.withAbortController(`save-${activity.id}`, async (ct) => {
            const { data: updated } = await apiUpdate(activity.id, data, ct.signal);
            if (updated) {
                this.handleRecord(updated);
            }
        });
    }

    @action
    destroy(activity: Activity) {
        return this.withAbortController(`destroy-${activity.id}`, async (ct) => {
            await apiDestroy(activity.id, ct.signal);
            this.handleDeleted(activity.id);
        }).catch((error) => console.warn('Error deleting activity', activity.id, error));
    }

    /** A new or changed activity, from the api or a socket event. */
    @action
    handleRecord(props: ActivityProps): Activity {
        this.unavailable.delete(props.id);
        const current = this.activities.get(props.id);
        if (current) {
            current.updateFromApi(props);
            return current;
        }
        const activity = this.createModel(props);
        this.activities.set(activity.id, activity);
        return activity;
    }

    /**
     * The changed root of an activity has all permissions the user may see, as `GET /activities/:id/permissions`.
     * Other roots are ignored: everyone gets their updates, with the permissions of all people.
     */
    @action
    handleRootUpdate(permissions: Permissions) {
        const activity = this.activities.get(permissions.id);
        if (!activity) {
            return;
        }
        const hadNoAccess = NoneAccess.has(activity.documentRoot?.permission);
        this.root.permissionStore.replacePermissionsOfRoots([permissions]);
        const hasGainedAccess = hadNoAccess && !NoneAccess.has(activity.documentRoot?.permission);
        // e.g. an admin who becomes the owner while the activity is open
        if (activity.isContentLoaded && hasGainedAccess) {
            activity.loadContent();
        }
    }

    /** Deleted, or the user lost access to it. */
    @action
    handleDeleted(id: string) {
        this.handleUnavailable(id, 'deleted');
    }

    @action
    private handleUnavailable(id: string, reason: ActivityUnavailability) {
        this.unavailable.set(id, reason);
        // a late answer would bring the activity back
        this.abortRequest(`load-${id}`);
        this.abortRequest(`load-permissions-${id}`);
        if (!this.activities.has(id)) {
            return;
        }
        this.activities.delete(id);
        this.removeDocuments(id);
        this.root.documentRootStore.removeFromStore(id);
        this.root.permissionStore.removeFromStoreByDocumentRootIds([id]);
    }

    /**
     * `documentRootStore.removeFromStore` only removes the documents the user can read: when access is withdrawn,
     * the permission is None already, and the documents of others would show up again once access is back.
     */
    @action
    private removeDocuments(id: string) {
        const { documentStore } = this.root;
        documentStore.findByDocumentRoot(id).forEach((document) => {
            documentStore.removeFromStore(document, true);
        });
    }

    @action
    private replaceActivitiesOfList(listId: string, activities: ActivityProps[]) {
        const ids = new Set(activities.map((activity) => activity.id));
        const lost = this.activitiesOfList(listId).filter((activity) => !ids.has(activity.id));
        lost.forEach((activity) => this.handleDeleted(activity.id));
        activities.forEach((activity) => this.handleRecord(activity));
    }

    /** Activities of an unknown type are still listed, as plain activities. */
    private createModel(props: ActivityProps): Activity {
        const activityType = this.activityType(props.type);
        if (!activityType) {
            return new Activity(props, this);
        }
        return activityType.createModel(props, this);
    }
}

const isNotFound = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 404;
