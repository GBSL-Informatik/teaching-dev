import type { Activity, CreateActivity, CreatedActivity } from '@tdev-api/activity';
import { Access, type Document } from '@tdev-api/document';
import type { DocumentRoot } from '@tdev-api/documentRoot';
import type { Permissions, UserPermission } from '@tdev-api/permission';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_OFFLINE_USER } from '../OfflineUser';
import { createOfflineApi, DB_MODES, expectRejection, STUDENT } from './offlineApi';

vi.mock('@tdev-api/base', () => ({ default: {} }));

type Api = ReturnType<typeof createOfflineApi>['api'];

const LIST_ID = '3f0c8a52-6a0e-4c55-9d0b-6f6b7f1f0a01';
const OTHER_LIST_ID = '3f0c8a52-6a0e-4c55-9d0b-6f6b7f1f0a02';

const NEW_ACTIVITY: CreateActivity = {
    listId: LIST_ID,
    type: 'simple_chat',
    name: 'Klasse 3a',
    sharedAccess: Access.RO_DocumentRoot
};

const createActivity = async (api: Api, activity: Partial<CreateActivity> = {}) => {
    const response = await api.post<CreatedActivity>('/activities', { ...NEW_ACTIVITY, ...activity });
    return response.data.activity;
};

describe.each(DB_MODES)('offline activities endpoints (%s db)', (mode) => {
    describe('POST /activities', () => {
        it('creates the activity with the creator as owner and a root only they can access', async () => {
            const { api } = createOfflineApi(mode);

            const { status, data } = await api.post<CreatedActivity>('/activities', NEW_ACTIVITY);

            expect(status).toBe(201);
            expect(data.activity).toMatchObject({
                listId: NEW_ACTIVITY.listId,
                type: NEW_ACTIVITY.type,
                name: NEW_ACTIVITY.name,
                ownerId: DEFAULT_OFFLINE_USER.id,
                canManage: true,
                access: Access.RW_DocumentRoot
            });
            expect(data.documentRoot).toMatchObject({
                id: data.activity.id,
                access: Access.None_DocumentRoot,
                sharedAccess: Access.RO_DocumentRoot
            });
        });

        it('rejects students', async () => {
            const { api } = createOfflineApi(mode, STUDENT);

            await expectRejection(api.post('/activities', NEW_ACTIVITY), 403);
        });

        it.each([
            ['listId', { listId: '' }],
            ['listId that is not a UUID', { listId: 'chats' }],
            ['id that is not a UUID', { id: 'chat-1' }],
            ['blank type', { type: ' ' }],
            ['blank name', { name: ' ' }],
            ['a sharedAccess of a user', { sharedAccess: Access.RW_User }]
        ])('rejects a missing or invalid %s', async (_, invalid) => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.post('/activities', { ...NEW_ACTIVITY, ...invalid }), 400);
        });

        it('rejects an id that is already used', async () => {
            const { api } = createOfflineApi(mode);
            const activity = await createActivity(api);

            await expectRejection(api.post('/activities', { ...NEW_ACTIVITY, id: activity.id }), 400);
        });
    });

    describe('GET /activities', () => {
        it('lists only the activities of the list', async () => {
            const { api } = createOfflineApi(mode);
            const activity = await createActivity(api);
            await createActivity(api, { listId: OTHER_LIST_ID });

            const { data } = await api.get<Activity[]>('/activities', { params: { listId: LIST_ID } });

            expect(data).toEqual([activity]);
        });

        it('rejects a request without listId', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.get('/activities'), 400);
        });

        it('rejects a listId that is not a UUID', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.get('/activities', { params: { listId: 'chats' } }), 400);
        });
    });

    describe('GET /activities/:id', () => {
        it('answers 404 for an unknown activity', async () => {
            const { api } = createOfflineApi(mode);

            await expectRejection(api.get('/activities/unknown'), 404);
        });
    });

    describe('GET /activities/permissions', () => {
        it('answers the permissions of every activity of the list', async () => {
            const { api } = createOfflineApi(mode);
            const first = await createActivity(api);
            const second = await createActivity(api);
            await createActivity(api, { listId: OTHER_LIST_ID });
            await api.post('/permissions/group', {
                groupId: 'group-1',
                documentRootId: first.id,
                access: Access.None_StudentGroup
            });
            await api.post('/permissions/group', {
                groupId: 'group-2',
                documentRootId: second.id,
                access: Access.RO_StudentGroup
            });

            const { data } = await api.get<Permissions[]>('/activities/permissions', {
                params: { listId: LIST_ID }
            });

            const groups = data.map((p) => [p.id, p.groupPermissions.map((gp) => gp.groupId)]);
            expect(Object.fromEntries(groups)).toEqual({
                [first.id]: ['group-1'],
                [second.id]: ['group-2']
            });
        });
    });

    describe('GET /activities/:id/permissions', () => {
        const addPermissions = async (api: Api, documentRootId: string) => {
            await api.post('/permissions/user', {
                userId: STUDENT.id,
                documentRootId,
                access: Access.None_User
            });
            await api.post('/permissions/group', {
                groupId: 'group-1',
                documentRootId,
                access: Access.RW_StudentGroup
            });
            await api.post('/permissions/user', {
                userId: 'other',
                documentRootId: 'other-root',
                access: Access.RW_User
            });
        };

        it('answers all permissions of the root, and only those', async () => {
            const { api } = createOfflineApi(mode);
            const activity = await createActivity(api);
            await addPermissions(api, activity.id);

            const { data } = await api.get<Permissions>(`/activities/${activity.id}/permissions`);

            expect(data.id).toBe(activity.id);
            expect(data.userPermissions).toEqual([
                expect.objectContaining({ userId: STUDENT.id, access: Access.None_User })
            ]);
            expect(data.groupPermissions).toEqual([expect.objectContaining({ groupId: 'group-1' })]);
        });
    });

    describe('PUT /activities/:id', () => {
        it('renames the activity', async () => {
            const { api } = createOfflineApi(mode);
            const activity = await createActivity(api);

            const { data } = await api.put<Activity>(`/activities/${activity.id}`, { name: 'Neu' });

            expect(data).toMatchObject({ id: activity.id, name: 'Neu', ownerId: activity.ownerId });
            expect((await api.get<Activity>(`/activities/${activity.id}`)).data.name).toBe('Neu');
        });

        it('rejects a blank name', async () => {
            const { api } = createOfflineApi(mode);
            const activity = await createActivity(api);

            await expectRejection(api.put(`/activities/${activity.id}`, { name: ' ' }), 400);
        });
    });

    describe('DELETE /activities/:id', () => {
        it('deletes the activity with all documents and permissions of its root', async () => {
            const { api, db } = createOfflineApi(mode);
            const activity = await createActivity(api);
            const other = await createActivity(api);
            await api.post<Document<any>>('/documents', {
                documentRootId: activity.id,
                type: 'string',
                data: {}
            });
            const kept = await api.post<Document<any>>('/documents', {
                documentRootId: other.id,
                type: 'string',
                data: {}
            });
            const permission = { userId: STUDENT.id, documentRootId: activity.id, access: Access.RW_User };
            await api.post<UserPermission>('/permissions/user', permission);

            await api.delete(`/activities/${activity.id}`);

            await expectRejection(api.get(`/activities/${activity.id}`), 404);
            const roots = await api.post<DocumentRoot[]>(`/users/${DEFAULT_OFFLINE_USER.id}/documentRoots`, {
                documentRootIds: [activity.id, other.id]
            });
            expect(roots.data[0].documents).toEqual([]);
            expect(roots.data[1].documents).toEqual([kept.data]);
            expect(await db.getAll('permissions')).toEqual([]);
        });
    });
});
