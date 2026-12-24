import { AxiosPromise } from 'axios';
import api from './base';
import { Access } from './document';
import { DocumentRoot } from './documentRoot';

/**
 * A room of a list, e.g. a chat. Its content is the document root with the same id.
 * See https://github.com/GBSL-Informatik/teaching-api/issues/80
 */
export interface Room {
    id: string;
    listId: string;
    type: string;
    name: string;
    ownerId: string | null;
    /** For the user who receives the record: the owner and admins manage a room. */
    canManage: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CreateRoom {
    id?: string;
    listId: string;
    type: string;
    name: string;
    sharedAccess: Access;
}

export interface CreatedRoom {
    room: Room;
    documentRoot: DocumentRoot;
}

export interface UpdateRoom {
    name?: string;
    ownerId?: string;
}

export function allOfList(listId: string, signal: AbortSignal): AxiosPromise<Room[]> {
    return api.get('/rooms', { params: { listId }, signal });
}

export function find(id: string, signal: AbortSignal): AxiosPromise<Room> {
    return api.get(`/rooms/${id}`, { signal });
}

export function create(data: CreateRoom, signal: AbortSignal): AxiosPromise<CreatedRoom> {
    return api.post('/rooms', data, { signal });
}

export function update(id: string, data: UpdateRoom, signal: AbortSignal): AxiosPromise<Room> {
    return api.put(`/rooms/${id}`, data, { signal });
}

export function destroy(id: string, signal: AbortSignal): AxiosPromise<Room> {
    return api.delete(`/rooms/${id}`, { signal });
}
