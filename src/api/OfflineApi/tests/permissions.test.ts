import { Access } from '@tdev-api/document';
import type { GroupPermission, UserPermission } from '@tdev-api/permission';
import { describe, expect, it, vi } from 'vitest';
import { createOfflineApi, DB_MODES, expectRejection } from './offlineApi';

vi.mock('@tdev-api/base', () => ({ default: {} }));

describe.each(DB_MODES)('offline permissions endpoints (%s db)', (mode) => {
    describe.each([
        ['user', { userId: 'user-1' }],
        ['group', { groupId: 'group-1' }]
    ])('PUT /permissions/%s/:id', (kind, target) => {
        it('changes only the access', async () => {
            const { api, db } = createOfflineApi(mode);
            const { data: permission } = await api.post<UserPermission | GroupPermission>(
                `/permissions/${kind}`,
                { ...target, documentRootId: 'root-1', access: Access.RO_DocumentRoot }
            );

            const { data: updated } = await api.put(`/permissions/${kind}/${permission.id}`, {
                access: Access.RW_DocumentRoot
            });

            expect(updated).toEqual({ ...permission, access: Access.RW_DocumentRoot });
            expect(await db.get('permissions', permission.id)).toEqual(updated);
        });

        it('answers 404 for an unknown permission', async () => {
            const { api } = createOfflineApi(mode);

            const request = api.put(`/permissions/${kind}/unknown`, { access: Access.RW_DocumentRoot });

            await expectRejection(request, 404);
        });
    });
});
