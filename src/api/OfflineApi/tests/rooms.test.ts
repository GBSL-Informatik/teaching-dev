import { Access, type Document } from '@tdev-api/document';
import type { DocumentRoot } from '@tdev-api/documentRoot';
import type { UserPermission } from '@tdev-api/permission';
import type { CreatedRoom, CreateRoom, Room } from '@tdev-api/room';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_OFFLINE_USER } from '../OfflineUser';
import { createOfflineApi, DB_MODES, expectRejection, STUDENT, TEACHER } from './offlineApi';

vi.mock('@tdev-api/base', () => ({ default: {} }));

type Api = ReturnType<typeof createOfflineApi>['api'];

const NEW_ROOM: CreateRoom = {
    listId: 'list-1',
    type: 'simple_chat',
    name: 'Klasse 3a',
    sharedAccess: Access.RO_DocumentRoot
};

const createRoom = async (api: Api, room: Partial<CreateRoom> = {}) => {
    const response = await api.post<CreatedRoom>('/rooms', { ...NEW_ROOM, ...room });
    return response.data.room;
};

describe.each(DB_MODES)('offline rooms endpoints (%s db)', (mode) => {
    describe('POST /rooms', () => {
        it('creates the room with the creator as owner and a root only they can access', async () => {
            const { api } = createOfflineApi(mode);

            const { status, data } = await api.post<CreatedRoom>('/rooms', NEW_ROOM);

            expect(status).toBe(201);
            expect(data.room).toMatchObject({
                listId: NEW_ROOM.listId,
                type: NEW_ROOM.type,
                name: NEW_ROOM.name,
                ownerId: DEFAULT_OFFLINE_USER.id,
                canManage: true
            });
            expect(data.documentRoot).toMatchObject({
                id: data.room.id,
                access: Access.None_DocumentRoot,
                sharedAccess: Access.RO_DocumentRoot
            });
        });

        it('rejects students', async () => {
            const { api } = createOfflineApi(mode, STUDENT);

            await expectRejection(api.post('/rooms', NEW_ROOM), 403);
        });

        it.each([
            ['listId', { listId: '' }],
            ['type', { type: '' }],
            ['name', { name: '' }],
            ['a sharedAccess of a user', { sharedAccess: Access.RW_User }]
        ])('rejects a missing or invalid %s', async (_, invalid) => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.post('/rooms', { ...NEW_ROOM, ...invalid }), 400);
        });

        it('rejects an id that is already used', async () => {
            const { api } = createOfflineApi(mode);
            const room = await createRoom(api);

            await expectRejection(api.post('/rooms', { ...NEW_ROOM, id: room.id }), 400);
        });
    });

    describe('GET /rooms', () => {
        it('lists only the rooms of the list, with canManage for the requesting user', async () => {
            const { api, db } = createOfflineApi(mode, TEACHER);
            const own = await createRoom(api);
            await createRoom(api, { listId: 'list-2' });
            const { api: otherTeacher } = createOfflineApi(mode, { ...TEACHER, id: 'other-teacher' }, db);

            const { data } = await otherTeacher.get<Room[]>('/rooms', { params: { listId: 'list-1' } });

            expect(data).toEqual([{ ...own, canManage: false }]);
        });

        it('rejects a request without listId', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.get('/rooms'), 400);
        });
    });

    describe('GET /rooms/:id', () => {
        it('answers 404 for an unknown room', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.get('/rooms/unknown'), 404);
        });
    });

    describe('PUT /rooms/:id', () => {
        it('renames the room', async () => {
            const { api } = createOfflineApi(mode);
            const room = await createRoom(api);

            const { data } = await api.put<Room>(`/rooms/${room.id}`, { name: 'Neu' });

            expect(data).toMatchObject({ id: room.id, name: 'Neu', ownerId: room.ownerId });
            expect((await api.get<Room>(`/rooms/${room.id}`)).data.name).toBe('Neu');
        });

        it('rejects an empty name', async () => {
            const { api } = createOfflineApi(mode);
            const room = await createRoom(api);

            await expectRejection(api.put(`/rooms/${room.id}`, { name: '' }), 400);
        });

        it('rejects teachers who do not own the room', async () => {
            const { api, db } = createOfflineApi(mode, TEACHER);
            const room = await createRoom(api);
            const { api: otherTeacher } = createOfflineApi(mode, { ...TEACHER, id: 'other-teacher' }, db);

            await expectRejection(otherTeacher.put(`/rooms/${room.id}`, { name: 'Neu' }), 403);
        });

        it('lets admins manage rooms of others', async () => {
            const { api, db } = createOfflineApi(mode, TEACHER);
            const room = await createRoom(api);
            const { api: admin } = createOfflineApi(mode, DEFAULT_OFFLINE_USER, db);

            const { data } = await admin.put<Room>(`/rooms/${room.id}`, { name: 'Neu' });

            expect(data).toMatchObject({ name: 'Neu', ownerId: TEACHER.id, canManage: true });
        });

        it('lets only admins change the owner', async () => {
            const { api } = createOfflineApi(mode, TEACHER);
            const room = await createRoom(api);

            await expectRejection(api.put(`/rooms/${room.id}`, { ownerId: TEACHER.id }), 403);
        });

        it('answers 404 for an unknown room', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.put('/rooms/unknown', { name: 'Neu' }), 404);
        });
    });

    describe('DELETE /rooms/:id', () => {
        it('deletes the room with all documents and permissions of its root', async () => {
            const { api, db } = createOfflineApi(mode);
            const room = await createRoom(api);
            const other = await createRoom(api);
            await api.post<Document<any>>('/documents', {
                documentRootId: room.id,
                type: 'string',
                data: {}
            });
            const kept = await api.post<Document<any>>('/documents', {
                documentRootId: other.id,
                type: 'string',
                data: {}
            });
            const permission = { userId: STUDENT.id, documentRootId: room.id, access: Access.RW_User };
            await api.post<UserPermission>('/permissions/user', permission);

            await api.delete(`/rooms/${room.id}`);

            await expectRejection(api.get(`/rooms/${room.id}`), 404);
            const roots = await api.post<DocumentRoot[]>(`/users/${DEFAULT_OFFLINE_USER.id}/documentRoots`, {
                documentRootIds: [room.id, other.id]
            });
            expect(roots.data[0].documents).toEqual([]);
            expect(roots.data[1].documents).toEqual([kept.data]);
            expect(await db.getAll('permissions')).toEqual([]);
        });

        it('rejects teachers who do not own the room', async () => {
            const { api, db } = createOfflineApi(mode, TEACHER);
            const room = await createRoom(api);
            const { api: otherTeacher } = createOfflineApi(mode, { ...TEACHER, id: 'other-teacher' }, db);

            await expectRejection(otherTeacher.delete(`/rooms/${room.id}`), 403);
            expect((await api.get<Room>(`/rooms/${room.id}`)).data.id).toBe(room.id);
        });
    });
});
