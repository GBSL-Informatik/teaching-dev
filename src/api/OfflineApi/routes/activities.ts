import type { Activity, CreateActivity, CreatedActivity, UpdateActivity } from '@tdev-api/activity';
import { Access } from '@tdev-api/document';
import type { GroupPermission, Permissions, UserPermission } from '@tdev-api/permission';
import { Role, type User } from '@tdev-api/user';
import { NoneAccess } from '@tdev-models/helpers/accessPolicy';
import { v4 as uuidv4 } from 'uuid';
import type { DbAdapter, DBSchema } from '../Adapter';
import OfflineHttpError from '../OfflineHttpError';
import type RouteTable from '../RouteTable';
import { deleteDocumentsOfRoot, ownedDocumentRoot } from './documentRoots';

type StoredActivity = DBSchema['activities']['value'];

const DOCUMENT_ROOT_ACCESS = new Set<Access>([
    Access.None_DocumentRoot,
    Access.RO_DocumentRoot,
    Access.RW_DocumentRoot
]);

// `validate` of uuid is stricter than the api: it also checks the version
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Offline, the user has access to every activity, as to every document root. Managing follows the api:
 * see https://github.com/GBSL-Informatik/teaching-api/issues/80
 */
export const registerActivityRoutes = (routes: RouteTable) => {
    routes.register('GET', '/activities', async ({ db, user, query }) => {
        const ofList = await activitiesOfList(db, query.get('listId'));
        return { data: ofList.map((activity) => asApiActivity(activity, user)) };
    });

    routes.register('GET', '/activities/:id', async ({ db, user, params }) => {
        const activity = await findOrThrow(db, params.id);
        return { data: asApiActivity(activity, user) };
    });

    routes.register('GET', '/activities/permissions', async ({ db, user, query }) => {
        const ofList = await activitiesOfList(db, query.get('listId'));
        return { data: await Promise.all(ofList.map((activity) => permissionsOf(db, user, activity))) };
    });

    routes.register('GET', '/activities/:id/permissions', async ({ db, user, params }) => {
        const activity = await findOrThrow(db, params.id);
        return { data: await permissionsOf(db, user, activity) };
    });

    routes.register<Partial<CreateActivity>>('POST', '/activities', async ({ db, user, data }) => {
        if (user.role === Role.STUDENT) {
            throw new OfflineHttpError(403, 'Not authorized');
        }
        const { listId, type, name, sharedAccess } = data;
        if (
            !listId ||
            !isFilled(type) ||
            !isFilled(name) ||
            !sharedAccess ||
            !DOCUMENT_ROOT_ACCESS.has(sharedAccess)
        ) {
            throw new OfflineHttpError(400, 'Missing or invalid listId, type, name or sharedAccess');
        }
        assertUuid(listId, 'listId');
        const id = data.id ?? uuidv4();
        assertUuid(id, 'id');
        if (await db.get<StoredActivity>('activities', id)) {
            throw new OfflineHttpError(400, 'Activity already exists');
        }
        const now = new Date().toISOString();
        const activity: StoredActivity = {
            id,
            listId,
            type,
            name,
            ownerId: user.id,
            createdAt: now,
            updatedAt: now
        };
        await db.put('activities', activity);
        const created: CreatedActivity = {
            activity: asApiActivity(activity, user),
            documentRoot: { ...ownedDocumentRoot(id), access: Access.None_DocumentRoot, sharedAccess }
        };
        return { status: 201, data: created };
    });

    routes.register<UpdateActivity>('PUT', '/activities/:id', async ({ db, user, params, data }) => {
        const activity = await findManagedOrThrow(db, user, params.id);
        if (data.name !== undefined && !isFilled(data.name)) {
            throw new OfflineHttpError(400, 'Name must not be empty');
        }
        if (data.ownerId !== undefined) {
            assertCanBecomeOwner(user, data.ownerId);
        }
        const updated: StoredActivity = {
            ...activity,
            name: data.name ?? activity.name,
            ownerId: data.ownerId ?? activity.ownerId,
            updatedAt: new Date().toISOString()
        };
        await db.put('activities', updated);
        return { data: asApiActivity(updated, user) };
    });

    routes.register('DELETE', '/activities/:id', async ({ db, user, params }) => {
        const activity = await findManagedOrThrow(db, user, params.id);
        await deleteDocumentsOfRoot(db, activity.id);
        await deletePermissionsOfRoot(db, activity.id);
        await db.delete('activities', activity.id);
        return { data: asApiActivity(activity, user) };
    });
};

const activitiesOfList = async (db: DbAdapter, listId: string | null) => {
    if (!listId) {
        throw new OfflineHttpError(400, 'Missing listId');
    }
    assertUuid(listId, 'listId');
    const activities = await db.getAll<StoredActivity>('activities');
    return activities.filter((activity) => activity.listId === listId);
};

/** As the api: otherwise a list with another id works offline, but not online. */
const assertUuid = (value: string, field: string) => {
    if (!UUID.test(value)) {
        throw new OfflineHttpError(400, `${field} must be a UUID`);
    }
};

const isFilled = (value: unknown): value is string => typeof value === 'string' && !!value.trim();

/** Managers get all permissions of the root, others those other than None. */
const permissionsOf = async (db: DbAdapter, user: User, activity: StoredActivity): Promise<Permissions> => {
    const permissions = await permissionsOfRoot(db, activity.id);
    const visible = canManage(user, activity)
        ? permissions
        : permissions.filter((permission) => !NoneAccess.has(permission.access));
    // offline, every root is RW for the user, as in the documentRoots routes
    const { documents, ...documentRoot } = ownedDocumentRoot(activity.id);
    return {
        ...documentRoot,
        userPermissions: visible.filter(isUserPermission),
        groupPermissions: visible.filter(isGroupPermission)
    };
};

const canManage = (user: User, activity: StoredActivity) =>
    activity.ownerId === user.id || user.role === Role.ADMIN;

const asApiActivity = (activity: StoredActivity, user: User): Activity => ({
    ...activity,
    canManage: canManage(user, activity),
    // offline, every root is RW, see GET /activities/:id/permissions
    access: Access.RW_DocumentRoot
});

const findOrThrow = async (db: DbAdapter, id: string) => {
    const activity = await db.get<StoredActivity>('activities', id);
    if (!activity) {
        throw new OfflineHttpError(404, 'Activity not found');
    }
    return activity;
};

const findManagedOrThrow = async (db: DbAdapter, user: User, id: string) => {
    const activity = await findOrThrow(db, id);
    if (!canManage(user, activity)) {
        throw new OfflineHttpError(403, 'Not authorized');
    }
    return activity;
};

/** Offline, the user is the only teacher or admin who can own an activity. */
const assertCanBecomeOwner = (user: User, ownerId: string) => {
    if (ownerId !== user.id) {
        throw new OfflineHttpError(400, 'Unknown owner');
    }
};

const permissionsOfRoot = async (db: DbAdapter, documentRootId: string) => {
    const permissions = await db.getAll<UserPermission | GroupPermission>('permissions');
    return permissions.filter((permission) => permission.documentRootId === documentRootId);
};

const isUserPermission = (permission: UserPermission | GroupPermission): permission is UserPermission =>
    'userId' in permission;

const isGroupPermission = (permission: UserPermission | GroupPermission): permission is GroupPermission =>
    'groupId' in permission;

const deletePermissionsOfRoot = async (db: DbAdapter, documentRootId: string) => {
    for (const permission of await permissionsOfRoot(db, documentRootId)) {
        await db.delete('permissions', permission.id);
    }
};
