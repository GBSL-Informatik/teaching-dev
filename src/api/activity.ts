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
    /** For the user who receives the record: the owner and admins manage an activity. */
    canManage: boolean;
    /**
     * For the user who receives the record: the own access to the activity's root, RO or RW.
     * Optional until the api sends it, see teaching-api#85.
     */
    access?: Access;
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

/** The permissions of the activities of a list, with the rules of `findPermissions` (teaching-api#85). */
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
