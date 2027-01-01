import type { Access } from '@tdev-api/document';
import type { GroupPermission, UserPermission } from '@tdev-api/permission';
import { v4 as uuidv4 } from 'uuid';
import OfflineHttpError from '../OfflineHttpError';
import type RouteTable from '../RouteTable';

export const registerPermissionRoutes = (routes: RouteTable) => {
    for (const kind of ['user', 'group'] as const) {
        routes.register<Omit<UserPermission | GroupPermission, 'id'>>(
            'POST',
            `/permissions/${kind}`,
            async ({ db, data }) => {
                const permission = { id: uuidv4(), ...data };
                await db.put('permissions', permission);
                return { data: permission };
            }
        );
        routes.register<{ access: Access }>(
            'PUT',
            `/permissions/${kind}/:id`,
            async ({ db, params, data }) => {
                const permission = await db.get<UserPermission | GroupPermission>('permissions', params.id);
                if (!permission) {
                    throw new OfflineHttpError(404, 'Permission not found');
                }
                const updated = { ...permission, access: data.access };
                await db.put('permissions', updated);
                return { data: updated };
            }
        );
        routes.register('DELETE', `/permissions/${kind}/:id`, async ({ db, params }) => {
            await db.delete('permissions', params.id);
            return { data: null };
        });
    }
};
