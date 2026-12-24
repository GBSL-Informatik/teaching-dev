import { Access } from '@tdev-api/document';
import type { GroupPermission, UserPermission } from '@tdev-api/permission';
import type { CreatedRoom, CreateRoom, Room, UpdateRoom } from '@tdev-api/room';
import { Role, type User } from '@tdev-api/user';
import { v4 as uuidv4 } from 'uuid';
import type { DbAdapter, DBSchema } from '../Adapter';
import OfflineHttpError from '../OfflineHttpError';
import type RouteTable from '../RouteTable';
import { deleteDocumentsOfRoot, ownedDocumentRoot } from './documentRoots';

type StoredRoom = DBSchema['rooms']['value'];

const DOCUMENT_ROOT_ACCESS = new Set<Access>([
    Access.None_DocumentRoot,
    Access.RO_DocumentRoot,
    Access.RW_DocumentRoot
]);

/**
 * Offline, the user has access to every room, as to every document root. Managing follows the api:
 * see https://github.com/GBSL-Informatik/teaching-api/issues/80
 */
export const registerRoomRoutes = (routes: RouteTable) => {
    routes.register('GET', '/rooms', async ({ db, user, query }) => {
        const listId = query.get('listId');
        if (!listId) {
            throw new OfflineHttpError(400, 'Missing listId');
        }
        const rooms = await db.getAll<StoredRoom>('rooms');
        const ofList = rooms.filter((room) => room.listId === listId);
        return { data: ofList.map((room) => asApiRoom(room, user)) };
    });

    routes.register('GET', '/rooms/:id', async ({ db, user, params }) => {
        const room = await findOrThrow(db, params.id);
        return { data: asApiRoom(room, user) };
    });

    routes.register<Partial<CreateRoom>>('POST', '/rooms', async ({ db, user, data }) => {
        if (user.role === Role.STUDENT) {
            throw new OfflineHttpError(403, 'Not authorized');
        }
        const { listId, type, name, sharedAccess } = data;
        if (!listId || !type || !name || !sharedAccess || !DOCUMENT_ROOT_ACCESS.has(sharedAccess)) {
            throw new OfflineHttpError(400, 'Missing or invalid listId, type, name or sharedAccess');
        }
        const id = data.id ?? uuidv4();
        if (await db.get<StoredRoom>('rooms', id)) {
            throw new OfflineHttpError(400, 'Room already exists');
        }
        const now = new Date().toISOString();
        const room: StoredRoom = { id, listId, type, name, ownerId: user.id, createdAt: now, updatedAt: now };
        await db.put('rooms', room);
        const created: CreatedRoom = {
            room: asApiRoom(room, user),
            documentRoot: { ...ownedDocumentRoot(id), access: Access.None_DocumentRoot, sharedAccess }
        };
        return { status: 201, data: created };
    });

    routes.register<UpdateRoom>('PUT', '/rooms/:id', async ({ db, user, params, data }) => {
        const room = await findManagedOrThrow(db, user, params.id);
        if (data.name !== undefined && !data.name) {
            throw new OfflineHttpError(400, 'Name must not be empty');
        }
        if (data.ownerId !== undefined) {
            assertCanBecomeOwner(user, data.ownerId);
        }
        const updated: StoredRoom = {
            ...room,
            name: data.name ?? room.name,
            ownerId: data.ownerId ?? room.ownerId,
            updatedAt: new Date().toISOString()
        };
        await db.put('rooms', updated);
        return { data: asApiRoom(updated, user) };
    });

    routes.register('DELETE', '/rooms/:id', async ({ db, user, params }) => {
        const room = await findManagedOrThrow(db, user, params.id);
        await deleteDocumentsOfRoot(db, room.id);
        await deletePermissionsOfRoot(db, room.id);
        await db.delete('rooms', room.id);
        return { data: asApiRoom(room, user) };
    });
};

const canManage = (user: User, room: StoredRoom) => room.ownerId === user.id || user.role === Role.ADMIN;

const asApiRoom = (room: StoredRoom, user: User): Room => ({ ...room, canManage: canManage(user, room) });

const findOrThrow = async (db: DbAdapter, id: string) => {
    const room = await db.get<StoredRoom>('rooms', id);
    if (!room) {
        throw new OfflineHttpError(404, 'Room not found');
    }
    return room;
};

const findManagedOrThrow = async (db: DbAdapter, user: User, id: string) => {
    const room = await findOrThrow(db, id);
    if (!canManage(user, room)) {
        throw new OfflineHttpError(403, 'Not authorized');
    }
    return room;
};

/** Offline, the user is the only one who can become the owner. */
const assertCanBecomeOwner = (user: User, ownerId: string) => {
    if (user.role !== Role.ADMIN) {
        throw new OfflineHttpError(403, 'Only admins can change the owner');
    }
    if (ownerId !== user.id) {
        throw new OfflineHttpError(400, 'Unknown owner');
    }
};

const deletePermissionsOfRoot = async (db: DbAdapter, documentRootId: string) => {
    const permissions = await db.getAll<UserPermission | GroupPermission>('permissions');
    const ofRoot = permissions.filter((permission) => permission.documentRootId === documentRootId);
    for (const permission of ofRoot) {
        await db.delete('permissions', permission.id);
    }
};
