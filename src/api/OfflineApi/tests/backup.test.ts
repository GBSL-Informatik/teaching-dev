import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import IndexedDbAdapter from '../Adapter/IndexedDb';

vi.mock('@tdev-api/base', () => ({ default: {} }));

const ACTIVITY = { id: 'activity', listId: 'list', name: 'Klasse 3a' };

describe('backup of the offline db', () => {
    it('restores the activities with their permissions', async () => {
        const permission = { id: 'permission', documentRootId: ACTIVITY.id };
        const source = new IndexedDbAdapter('backup-test-source');
        await source.put('activities', ACTIVITY);
        await source.put('permissions', permission);
        const target = new IndexedDbAdapter('backup-test-target');

        await target.importDb(await source.exportDb());

        expect(await target.getAll('activities')).toEqual([ACTIVITY]);
        expect(await target.getAll('permissions')).toEqual([permission]);
    });

    it('keeps the stored activities when importing a backup from before activities', async () => {
        const db = new IndexedDbAdapter('backup-test-older');
        await db.put('activities', ACTIVITY);

        await db.importDb({ documents: [], studentGroups: [], permissions: [] });

        expect(await db.getAll('activities')).toEqual([ACTIVITY]);
    });
});
