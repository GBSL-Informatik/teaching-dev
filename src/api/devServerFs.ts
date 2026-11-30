import globalData from '@generated/globalData';
import {
    DEV_SERVER_FS_HEADER,
    DEV_SERVER_FS_PLUGIN_NAME,
    DEV_SERVER_FS_ROUTE,
    type DevServerFsChange,
    type DevServerFsEntry,
    type DevServerFsMove
} from '@tdev-plugins/plugin-dev-server-fs/constants';

/**
 * The files of the site directory, read and written through the dev server (`yarn start` only).
 * Paths are relative to the site directory, e.g. `/docs/intro/images/cat.png`.
 * Files are identified by their git blob sha, see `plugin-dev-server-fs`.
 */

export type { DevServerFsEntry };

/** the dev server provides the files: in dev mode (`yarn start`), when the site uses the plugin */
export const IS_DEV_SERVER_FS_AVAILABLE = DEV_SERVER_FS_PLUGIN_NAME in globalData;

export interface FileWatchHandlers {
    /** the changes are watched, changes made before (e.g. while disconnected) may be missed */
    onReady: () => void;
    /** the changed files and directories, without a leading slash, e.g. `docs/intro.md` */
    onChange: (paths: string[]) => void;
}

const RECONNECT_DELAY_MS = 2000;

export interface DevServerWriteResult {
    sha: string;
    created: boolean;
}

export class DevServerFsError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export const readFile = async (path: string): Promise<Blob> => {
    const response = await request('GET', path);
    return response.blob();
};

export const readFileWithSha = async (path: string): Promise<{ content: Blob; sha: string }> => {
    const response = await request('GET', path);
    return { content: await response.blob(), sha: shaOf(response) };
};

/** @returns null when the file does not exist */
export const readTextFile = async (path: string): Promise<string | null> => {
    try {
        const response = await request('GET', path);
        return await response.text();
    } catch (err) {
        if (err instanceof DevServerFsError && err.status === 404) {
            return null;
        }
        throw err;
    }
};

/**
 * Fails with status 412 when the file is not the expected one: with `expectedSha`, the file must have
 * this content, with `null` it must not exist. Without, the file is overwritten.
 */
export const writeFile = async (
    path: string,
    content: Blob | string | Uint8Array<ArrayBuffer>,
    expectedSha?: string | null
): Promise<DevServerWriteResult> => {
    const headers = preconditionHeaders(expectedSha);
    const response = await request('PUT', path, { body: content, headers });
    return { sha: shaOf(response), created: response.status === 201 };
};

export const listDirectory = async (path: string): Promise<DevServerFsEntry[]> => {
    const response = await request('GET', path, { route: 'list' });
    return response.json();
};

/** moves a file or directory, fails with status 409 when the target exists */
export const moveEntry = async (from: string, to: string) => {
    const move: DevServerFsMove = { from, to };
    await request('POST', '', { body: JSON.stringify(move), route: 'move' });
};

/**
 * Reports the changes of the site directory until `signal` is aborted.
 * Reconnects when the connection is lost, e.g. after a restart of the dev server.
 */
export const watchFiles = async (handlers: FileWatchHandlers, signal: AbortSignal) => {
    while (!signal.aborted) {
        try {
            await streamChanges(handlers, signal);
        } catch (err) {
            if (!signal.aborted) {
                console.warn('Watching the files of the dev server failed, reconnecting', err);
            }
        }
        await delay(RECONNECT_DELAY_MS, signal);
    }
};

/** succeeds when the file does not exist */
export const deleteFile = async (path: string) => {
    await request('DELETE', path);
};

/** reads the server-sent events of `GET /watch` until the stream ends */
const streamChanges = async (handlers: FileWatchHandlers, signal: AbortSignal) => {
    const response = await request('GET', '', { route: 'watch', signal });
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffered = '';
    while (true) {
        const { value, done } = await reader.read();
        if (done) {
            return;
        }
        // events are separated by an empty line, the last one may be incomplete
        const events = `${buffered}${value}`.split('\n\n');
        buffered = events.pop() ?? '';
        events.forEach((event) => dispatchEvent(event, handlers));
    }
};

/** an event has the lines `event: <name>` and `data: <json>` */
const dispatchEvent = (event: string, handlers: FileWatchHandlers) => {
    const name = /^event: (.*)$/m.exec(event)?.[1];
    const data = /^data: (.*)$/m.exec(event)?.[1];
    if (name === 'ready') {
        handlers.onReady();
    }
    if (name === 'change' && data) {
        const { paths }: DevServerFsChange = JSON.parse(data);
        handlers.onChange(paths);
    }
};

const delay = (ms: number, signal: AbortSignal) => {
    return new Promise<void>((resolve) => {
        const handleAbort = () => {
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', handleAbort);
            resolve();
        }, ms);
        signal.addEventListener('abort', handleAbort, { once: true });
    });
};

const preconditionHeaders = (expectedSha: string | null | undefined): Record<string, string> => {
    if (expectedSha === null) {
        return { 'If-None-Match': '*' };
    }
    return expectedSha ? { 'If-Match': `"${expectedSha}"` } : {};
};

const shaOf = (response: Response) => (response.headers.get('ETag') ?? '').replaceAll('"', '');

interface RequestOptions {
    body?: BodyInit;
    headers?: Record<string, string>;
    route?: 'file' | 'list' | 'move' | 'watch';
    signal?: AbortSignal;
}

const request = async (
    method: 'GET' | 'PUT' | 'DELETE' | 'POST',
    path: string,
    { body, headers = {}, route = 'file', signal }: RequestOptions = {}
) => {
    const url = `${DEV_SERVER_FS_ROUTE}/${route}?${new URLSearchParams({ path })}`;
    const response = await fetch(url, {
        method,
        body,
        headers: { [DEV_SERVER_FS_HEADER]: '1', ...headers },
        signal
    });
    if (!response.ok) {
        throw new DevServerFsError(response.status, `${method} ${path}: ${await response.text()}`);
    }
    return response;
};
