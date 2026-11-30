import { promises as fs } from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { isAllowedHost } from './allowedHosts';
import { DEV_SERVER_FS_HEADER } from './constants';

export type NextFunction = (err?: unknown) => void;

const MAX_BODY_BYTES = 50 * 1024 * 1024;

/** top level directories which are never read or written, e.g. `.git/hooks` would run code */
const PROTECTED_DIRECTORIES = new Set(['.git', 'node_modules']);

class HttpError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

/**
 * Reads, writes and deletes files of the site directory for the browser, mounted on
 * `DEV_SERVER_FS_ROUTE` of the dev server. Paths are given as `?path=/docs/...`,
 * relative to the site directory. Deleting a missing file succeeds. Symlinks inside the
 * site directory are followed, also when they point outside of it.
 */
export const createDevServerFsHandler = (siteDir: string, allowedHosts: string[]) => {
    return async (req: IncomingMessage, res: ServerResponse, next: NextFunction) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname !== '/file') {
            return next();
        }
        try {
            assertTrustedRequest(req, allowedHosts);
            const filePath = resolveSitePath(siteDir, url.searchParams.get('path'));
            await handleFileRequest(req, res, filePath);
        } catch (err) {
            sendError(res, err);
        }
    };
};

const handleFileRequest = async (req: IncomingMessage, res: ServerResponse, filePath: string) => {
    switch (req.method) {
        case 'GET':
            return sendFile(res, filePath);
        case 'PUT':
            await fs.mkdir(path.dirname(filePath), { recursive: true });
            await fs.writeFile(filePath, await readBody(req));
            return res.writeHead(204).end();
        case 'DELETE':
            await fs.rm(filePath, { force: true });
            return res.writeHead(204).end();
        default:
            throw new HttpError(405, `Method ${req.method} not allowed`);
    }
};

/**
 * `allowedHosts: 'all'` of docusaurus disables the host check of the dev server,
 * so it is checked here against DNS rebinding. See `parseAllowedHosts`.
 */
const assertTrustedRequest = (req: IncomingMessage, allowedHosts: string[]) => {
    const host = req.headers.host ?? '';
    const hostname = hostnameOf(host);
    if (!hostname || !isAllowedHost(hostname, allowedHosts)) {
        throw new HttpError(403, `Host ${host} is not allowed, see DEV_SERVER_FS_ALLOWED_HOSTS`);
    }
    if (!req.headers[DEV_SERVER_FS_HEADER]) {
        throw new HttpError(403, `Header ${DEV_SERVER_FS_HEADER} is missing`);
    }
    // not compared to the host: a forwarding proxy may rewrite the host, but not the origin
    const origin = req.headers.origin;
    const originHostname = origin && originHostnameOf(origin);
    if (origin && (!originHostname || !isAllowedHost(originHostname, allowedHosts))) {
        throw new HttpError(403, `Origin ${origin} is not allowed`);
    }
};

/** @returns null for an origin which is no url, e.g. `null` of a sandboxed iframe */
const originHostnameOf = (origin: string) => {
    try {
        return new URL(origin).hostname;
    } catch {
        return null;
    }
};

const hostnameOf = (host: string) => {
    try {
        return new URL(`http://${host}`).hostname;
    } catch {
        return null;
    }
};

const resolveSitePath = (siteDir: string, requestedPath: string | null) => {
    if (!requestedPath) {
        throw new HttpError(400, 'Query parameter path is missing');
    }
    const root = path.resolve(siteDir);
    const filePath = path.resolve(root, `.${path.posix.sep}${requestedPath}`);
    const relative = path.relative(root, filePath);
    const isInsideSite = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
    if (!isInsideSite) {
        throw new HttpError(400, `Path ${requestedPath} is outside of the site directory`);
    }
    if (PROTECTED_DIRECTORIES.has(normalizedTopLevelDirectory(relative))) {
        throw new HttpError(403, `Path ${requestedPath} is protected`);
    }
    return filePath;
};

/** case-insensitive file systems, and windows ignoring trailing dots and spaces, would bypass the check */
const normalizedTopLevelDirectory = (relativePath: string) => {
    const [topLevelDirectory] = relativePath.split(path.sep);
    return topLevelDirectory.toLowerCase().replace(/[. ]+$/, '');
};

const sendFile = async (res: ServerResponse, filePath: string) => {
    const content = await fs.readFile(filePath);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(content);
};

const readBody = async (req: IncomingMessage) => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
            throw new HttpError(413, `Files larger than ${MAX_BODY_BYTES} bytes are not accepted`);
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
};

const sendError = (res: ServerResponse, err: unknown) => {
    const status = errorStatus(err);
    const message = err instanceof Error ? err.message : String(err);
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(message);
};

const errorStatus = (err: unknown) => {
    if (err instanceof HttpError) {
        return err.status;
    }
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
        return 404;
    }
    if (code === 'EISDIR' || code === 'ERR_FS_EISDIR') {
        return 400;
    }
    return 500;
};
