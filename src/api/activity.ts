import { AxiosPromise } from 'axios';
import api from './base';
import { Access } from './document';
import { DocumentRoot } from './documentRoot';
import { Permissions } from './permission';

/**
 * An activity of a list, e.g. a chat. Its content is the document root with the same id.
 * See https://github.com/GBSL-Informatik/teaching-api/issues/80
 */
export interface Activity {
    id: string;
    listId: string;
    type: string;
    name: string;
    ownerId: string | null;
    /** Whether the requesting user manages the activity: the owner and admins do. */
    canManage: boolean;
    /** The requesting user's access to the activity's root: RO or RW, for managers also None. */
    access: Access;
    createdAt: string;
    updatedAt: string;
}

export interface CreateActivity {
    id?: string;
    listId: string;
    type: string;
    name: string;
    sharedAccess: Access;
}

export interface CreatedActivity {
    activity: Activity;
    documentRoot: DocumentRoot;
}

export interface UpdateActivity {
    name?: string;
    ownerId?: string;
}

export function allOfList(listId: string, signal: AbortSignal): AxiosPromise<Activity[]> {
    return api.get('/activities', { params: { listId }, signal });
}

export function find(id: string, signal: AbortSignal): AxiosPromise<Activity> {
    return api.get(`/activities/${id}`, { signal });
}

/** Managers get all permissions, members those other than None. */
export function findPermissions(id: string, signal: AbortSignal): AxiosPromise<Permissions> {
    return api.get(`/activities/${id}/permissions`, { signal });
}

/** Same rules as `findPermissions`, see https://github.com/GBSL-Informatik/teaching-api/issues/85 */
export function permissionsOfList(listId: string, signal: AbortSignal): AxiosPromise<Permissions[]> {
    return api.get('/activities/permissions', { params: { listId }, signal });
}

export function create(data: CreateActivity, signal: AbortSignal): AxiosPromise<CreatedActivity> {
    return api.post('/activities', data, { signal });
}

export function update(id: string, data: UpdateActivity, signal: AbortSignal): AxiosPromise<Activity> {
    return api.put(`/activities/${id}`, data, { signal });
}

export function destroy(id: string, signal: AbortSignal): AxiosPromise<Activity> {
    return api.delete(`/activities/${id}`, { signal });
}
