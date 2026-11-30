import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SiteWatcher } from '../watcher';

let siteDir: string;

beforeEach(async () => {
    siteDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dev-server-fs-watch-'));
    await fs.mkdir(path.join(siteDir, 'docs'));
});

afterEach(async () => {
    await fs.rm(siteDir, { recursive: true, force: true });
});

/** subscribes and resolves once the watcher is ready, collecting the reported changes */
const subscribe = (watcher: SiteWatcher) => {
    const changes: string[][] = [];
    return new Promise<{ changes: string[][]; unsubscribe: () => void }>((resolve) => {
        const unsubscribe = watcher.subscribe({
            onReady: () => resolve({ changes, unsubscribe }),
            onChange: (paths) => changes.push(paths)
        });
    });
};

const waitUntil = async (condition: () => boolean, timeoutMs = 5000) => {
    const start = Date.now();
    while (!condition()) {
        if (Date.now() - start > timeoutMs) {
            throw new Error('timed out');
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
};

describe('SiteWatcher', () => {
    it('reports changes made at the same time together', async () => {
        const watcher = new SiteWatcher(siteDir);
        const { changes, unsubscribe } = await subscribe(watcher);

        await fs.writeFile(path.join(siteDir, 'docs', 'a.md'), 'a');
        await fs.writeFile(path.join(siteDir, 'docs', 'b.md'), 'b');
        await waitUntil(() => changes.flat().length >= 2);

        expect(changes).toHaveLength(1);
        expect(changes[0].sort()).toEqual(['docs/a.md', 'docs/b.md']);
        unsubscribe();
    });

    it('watches only while someone listens', async () => {
        const watcher = new SiteWatcher(siteDir);
        expect(watcher.isWatching).toBe(false);

        const first = await subscribe(watcher);
        const second = await subscribe(watcher);
        first.unsubscribe();
        expect(watcher.isWatching).toBe(true);

        second.unsubscribe();
        expect(watcher.isWatching).toBe(false);
    });
});
