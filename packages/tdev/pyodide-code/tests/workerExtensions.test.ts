import type { PyodideAPI } from 'pyodide';
import { describe, expect, it, vi } from 'vitest';
import { defineWorkerExtension, type WorkerContext } from '../extensions';
import { createWorkerExtensions as createExtensions } from '../extensions/worker';
import { registerJsModule } from '../workers/registerJsModule';
import { registerPythonModule } from '../workers/registerPythonModule';

vi.mock('../workers/registerJsModule', () => ({ registerJsModule: vi.fn() }));
vi.mock('../workers/registerPythonModule', () => ({ registerPythonModule: vi.fn() }));

const pyodide = {} as PyodideAPI;
const createContext = (overrides: Partial<Parameters<typeof createExtensions>[0]> = {}) => ({
    id: 'editor',
    getTime: Date.now,
    postMessage: vi.fn(),
    sendMessageAndWait: vi.fn(() => Promise.resolve()),
    ...overrides
});
const createWorkerExtensions = (
    context: Parameters<typeof createExtensions>[0],
    extensions: Parameters<typeof createExtensions>[1]
) =>
    createExtensions(context, extensions, (extension, targetId) => ({ extension, targetId, executionId: 1 }));

describe('Pyodide worker extensions', () => {
    it('registers Python sources after the JavaScript bridges', async () => {
        const extension = defineWorkerExtension(() => ({ _bridge: {} }), { example: 'value = 42' });
        const session = createWorkerExtensions(createContext(), [{ name: 'example', extension }]);
        session.register(pyodide);
        expect(registerJsModule).toHaveBeenLastCalledWith(pyodide, '_bridge', {});
        expect(registerPythonModule).toHaveBeenLastCalledWith(pyodide, 'example', 'value = 42');
        expect(vi.mocked(registerJsModule).mock.invocationCallOrder.at(-1)).toBeLessThan(
            vi.mocked(registerPythonModule).mock.invocationCallOrder.at(-1)!
        );
        await session.finish();
    });

    it.each(['browser_input', 'webio', 'duplicate'])(
        'rejects reserved or duplicate Python source names: %s',
        async (name) => {
            const extension = defineWorkerExtension(() => ({ duplicate: {} }), { [name]: '' });
            const session = createWorkerExtensions(createContext(), [{ name: 'example', extension }]);
            expect(() => session.register(pyodide)).toThrow(`Duplicate or reserved Pyodide module: ${name}`);
            await session.finish();
        }
    );

    it('acknowledges awaited deliveries and rejects use after execution finishes', async () => {
        let context!: WorkerContext<number>;
        let acknowledge!: () => void;
        const delivery = new Promise<void>((resolve) => {
            acknowledge = resolve;
        });
        const session = createWorkerExtensions(createContext({ sendMessageAndWait: () => delivery }), [
            {
                name: 'example',
                extension: defineWorkerExtension<number>((ctx) => {
                    context = ctx;
                    return {};
                })
            }
        ]);
        session.register(pyodide);
        let delivered = false;
        const frame = context.sendAndWait('grid', 42).then(() => {
            delivered = true;
        });
        await Promise.resolve();
        expect(delivered).toBe(false);
        acknowledge();
        await frame;
        expect(delivered).toBe(true);
        await session.finish();
        await expect(context.sendAndWait('grid', 43)).rejects.toThrow('execution has ended');
    });

    it('rejects an awaited delivery whose handler failed', async () => {
        let context!: WorkerContext<number>;
        const failure = new Error('renderer failed');
        const session = createWorkerExtensions(
            createContext({ sendMessageAndWait: () => Promise.reject(failure) }),
            [
                {
                    name: 'example',
                    extension: defineWorkerExtension<number>((ctx) => {
                        context = ctx;
                        return {};
                    })
                }
            ]
        );
        session.register(pyodide);
        await expect(context.sendAndWait('grid', 42)).rejects.toBe(failure);
        await session.finish();
    });

    it('adds transport metadata without confusing editor and target IDs', async () => {
        const postMessage = vi.fn();
        const extension = defineWorkerExtension<number>((context) => ({
            clock: { update: () => context.send('target-clock', 42) }
        }));
        const session = createWorkerExtensions(
            createContext({ id: 'source-editor', getTime: () => 123, postMessage }),
            [{ name: 'example', extension }]
        );
        session.register(pyodide);
        const module = vi.mocked(registerJsModule).mock.lastCall?.[2] as { update: () => void };
        module.update();
        await session.finish();
        expect(postMessage).toHaveBeenCalledWith({
            type: 'extension',
            extension: 'example',
            id: 'source-editor',
            targetId: 'target-clock',
            timeStamp: 123,
            payload: 42
        });
    });

    it('creates fresh module objects and context for each execution', async () => {
        const createModules = vi.fn((context: WorkerContext<number>) => ({
            counter: { editor: context.editorId, value: 0 }
        }));
        const extensions = [{ name: 'example', extension: defineWorkerExtension(createModules) }];
        const modules: object[] = [];
        for (const id of ['first', 'second']) {
            const session = createWorkerExtensions(createContext({ id }), extensions);
            session.register(pyodide);
            modules.push(vi.mocked(registerJsModule).mock.lastCall![2]);
            await session.finish();
        }
        expect(createModules).toHaveBeenCalledTimes(2);
        expect(modules).toEqual([
            { editor: 'first', value: 0 },
            { editor: 'second', value: 0 }
        ]);
        expect(modules[0]).not.toBe(modules[1]);
    });

    it.each(['browser_input', 'webio'])('rejects the reserved %s module', async (name) => {
        const session = createWorkerExtensions(createContext(), [
            { name: 'example', extension: defineWorkerExtension(() => ({ [name]: {} })) }
        ]);
        expect(() => session.register(pyodide)).toThrow(`Duplicate or reserved Pyodide module: ${name}`);
        await session.finish();
    });

    it('ignores messages sent after a later factory failed and the session finished', async () => {
        let context: WorkerContext<number>;
        const postMessage = vi.fn();
        const session = createWorkerExtensions(createContext({ postMessage }), [
            {
                name: 'first',
                extension: defineWorkerExtension<number>((ctx) => {
                    context = ctx;
                    ctx.send('clock', 1);
                    return { clock: {} };
                })
            },
            {
                name: 'second',
                extension: defineWorkerExtension(() => {
                    throw new Error('factory failed');
                })
            }
        ]);
        expect(() => session.register(pyodide)).toThrow('factory failed');
        await session.finish();
        context!.send('clock', 2);
        expect(postMessage).toHaveBeenCalledTimes(1);
    });
});
