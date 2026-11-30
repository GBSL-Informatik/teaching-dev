import { DEV_SERVER_FS_HEADER, DEV_SERVER_FS_ROUTE } from '@tdev-plugins/plugin-dev-server-fs/constants';

/**
 * The files of the site directory, read and written through the dev server (`yarn start` only).
 * Paths are relative to the site directory, e.g. `/docs/intro/images/cat.png`.
 */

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

export const writeFile = async (path: string, content: Blob | string) => {
    await request('PUT', path, content);
};

/** succeeds when the file does not exist */
export const deleteFile = async (path: string) => {
    await request('DELETE', path);
};

const request = async (method: 'GET' | 'PUT' | 'DELETE', path: string, body?: Blob | string) => {
    const url = `${DEV_SERVER_FS_ROUTE}/file?${new URLSearchParams({ path })}`;
    const response = await fetch(url, { method, body, headers: { [DEV_SERVER_FS_HEADER]: '1' } });
    if (!response.ok) {
        throw new DevServerFsError(response.status, `${method} ${path}: ${await response.text()}`);
    }
    return response;
};
