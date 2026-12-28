import {
    Activity as ActivityProps,
    allOfList as apiAllOfList,
    create as apiCreate,
    destroy as apiDestroy,
    find as apiFind,
    findPermissions as apiFindPermissions,
    permissionsOfList as apiPermissionsOfList,
    update as apiUpdate
} from '@tdev-api/activity';
import { Permissions } from '@tdev-api/permission';
import Activity from '@tdev-models/Activity';
import { ActivityType, ActivityTypeConfig, createActivityType } from '@tdev-models/ActivityType';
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
            this.loadPermissionsOfList(listId);
        }).catch((error) => console.warn('Error loading activities', listId, error));
    }

    /** The permissions for the badges of a list: who has access for managers, the own access for members. */
    @action
    loadPermissionsOfList(listId: string) {
        return this.withAbortController(`list-permissions-${listId}`, async (ct) => {
            const { data } = await apiPermissionsOfList(listId, ct.signal);
            data?.forEach((permissions) => this.addPermissions(permissions));
        }).catch((error) => {
            // until the api has the endpoint (teaching-api#85), it answers 500: one request per activity instead
            console.warn('Error loading permissions of list', listId, error);
            this.activitiesOfList(listId).forEach((activity) => this.loadPermissions(activity.id));
        });
    }

    /** Loads the activity with its content, e.g. when it is opened or after a reconnect. */
    @action
    load(id: string) {
        return this.withAbortController(`load-${id}`, async (ct) => {
            const { data } = await apiFind(id, ct.signal);
            if (!data) {
                return;
            }
            this.handleRecord(data).loadContent();
            this.loadPermissions(id);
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

    /** Who has access to the activity: all permissions for managers, those other than None for members. */
    @action
    loadPermissions(id: string) {
        return this.withAbortController(`load-permissions-${id}`, async (ct) => {
            const { data } = await apiFindPermissions(id, ct.signal);
            if (!data) {
                return;
            }
            this.addPermissions(data);
        }).catch((error) => console.warn('Error loading permissions of activity', id, error));
    }

    @action
    private addPermissions(permissions: Permissions) {
        if (this.root.documentRootStore.find(permissions.id)) {
            this.root.permissionStore.replacePermissionsOfRoot(permissions);
            return;
        }
        // in a list, the root is not loaded: add it for the badges and the panel, opening the activity replaces it
        this.root.permissionStore.addLoadedPermissions(permissions);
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
        return this.withAbortController(`save-${activity.id}`, async (ct) => {
            const { data } = await apiUpdate(activity.id, { name }, ct.signal);
            if (data) {
                this.handleRecord(data);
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

    /** Deleted, or the user lost access to it. */
    @action
    handleDeleted(id: string) {
        this.handleUnavailable(id, 'deleted');
    }

    @action
    private handleUnavailable(id: string, reason: ActivityUnavailability) {
        this.unavailable.set(id, reason);
        if (!this.activities.has(id)) {
            return;
        }
        this.activities.delete(id);
        this.root.documentRootStore.removeFromStore(id);
        this.root.permissionStore.removeFromStoreByDocumentRootIds([id]);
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
