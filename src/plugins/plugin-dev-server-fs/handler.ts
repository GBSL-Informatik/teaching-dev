import { createHash } from 'crypto';
import { createReadStream, promises as fs } from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { isAllowedHost } from './allowedHosts';
import {
    DEV_SERVER_FS_HEADER,
    type DevServerFsChange,
    type DevServerFsEntry,
    type DevServerFsMove
} from './constants';
import { SiteWatcher } from './watcher';

export type NextFunction = (err?: unknown) => void;

type RouteHandler = (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<unknown> | void;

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
 * Reads, lists, writes, moves and deletes files of the site directory for the browser, mounted on
 * `DEV_SERVER_FS_ROUTE` of the dev server. Paths are given as `?path=/docs/...`,
 * relative to the site directory. Deleting a missing file succeeds. Symlinks inside the
 * site directory are followed, also when they point outside of it.
 *
 * Files are identified by their git blob sha, sent as `ETag` and checked against `If-Match`
 * when writing, so changes made in another editor are detected like on github.
 * `GET /watch` streams the changes of the site directory as server-sent events.
 */
export const createDevServerFsHandler = (siteDir: string, allowedHosts: string[]) => {
    const watcher = new SiteWatcher(siteDir);
    const routes: Record<string, RouteHandler> = {
        '/watch': (req, res) => handleWatchRequest(req, res, watcher),
        '/file': (req, res, url) => handleFileRequest(req, res, resolveSitePath(siteDir, url)),
        '/list': (req, res, url) => handleListRequest(req, res, siteDir, resolveSitePath(siteDir, url, true)),
        '/move': (req, res) => handleMoveRequest(req, res, siteDir)
    };
    return async (req: IncomingMessage, res: ServerResponse, next: NextFunction) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const route = routes[url.pathname];
        if (!route) {
            return next();
        }
        try {
            assertTrustedRequest(req, allowedHosts);
            await route(req, res, url);
        } catch (err) {
            sendError(res, err);
        }
    };
};

/** the sha git gives the content, see https://git-scm.com/book/en/v2/Git-Internals-Git-Objects */
export const gitBlobSha = (content: Buffer) => {
    return createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
};

const handleFileRequest = async (req: IncomingMessage, res: ServerResponse, filePath: string) => {
    switch (req.method) {
        case 'GET':
            return sendFile(res, filePath);
        case 'PUT':
            return writeFile(req, res, filePath);
        case 'DELETE':
            await fs.rm(filePath, { force: true });
            return res.writeHead(204).end();
        default:
            throw new HttpError(405, `Method ${req.method} not allowed`);
    }
};

const handleListRequest = async (
    req: IncomingMessage,
    res: ServerResponse,
    siteDir: string,
    dirPath: string
) => {
    if (req.method !== 'GET') {
        throw new HttpError(405, `Method ${req.method} not allowed`);
    }
    const entries = await listDirectory(siteDir, dirPath);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(entries));
};

/**
 * Sends `ready` once the changes are watched, and `change` with the changed paths, see `DevServerFsChange`.
 * Changes are missed while no client is connected: a client reloads its files on `ready`.
 */
const handleWatchRequest = (req: IncomingMessage, res: ServerResponse, watcher: SiteWatcher) => {
    if (req.method !== 'GET') {
        throw new HttpError(405, `Method ${req.method} not allowed`);
    }
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive'
    });
    const sendEvent = (event: 'ready' | 'change', data: DevServerFsChange | Record<string, never>) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const unsubscribe = watcher.subscribe({
        onReady: () => sendEvent('ready', {}),
        onChange: (paths) => sendEvent('change', { paths })
    });
    res.on('close', unsubscribe);
};

/** moves a file or directory, the target must not exist (except for a change of the case only) */
const handleMoveRequest = async (req: IncomingMessage, res: ServerResponse, siteDir: string) => {
    if (req.method !== 'POST') {
        throw new HttpError(405, `Method ${req.method} not allowed`);
    }
    const { from, to } = parseMove(await readBody(req));
    const fromPath = resolveSitePath(siteDir, from);
    const toPath = resolveSitePath(siteDir, to);
    if ((await exists(toPath)) && !(await isSameFile(fromPath, toPath))) {
        throw new HttpError(409, `Path ${to} already exists`);
    }
    await fs.access(fromPath);
    await fs.mkdir(path.dirname(toPath), { recursive: true });
    await fs.rename(fromPath, toPath);
    res.writeHead(204).end();
};

/** answers 201 for a new file */
const writeFile = async (req: IncomingMessage, res: ServerResponse, filePath: string) => {
    const current = await fs.readFile(filePath).catch(() => null);
    assertPrecondition(req, current);
    const content = await readBody(req);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content);
    res.writeHead(current ? 204 : 201, { ETag: etagOf(content) }).end();
};

/** `If-Match: "<sha>"` writes only that version, `If-None-Match: *` only a new file */
const assertPrecondition = (req: IncomingMessage, current: Buffer | null) => {
    const expectedEtag = req.headers['if-match'];
    if (expectedEtag && expectedEtag !== etagOf(current)) {
        throw new HttpError(412, 'The file was changed in the meantime');
    }
    if (req.headers['if-none-match'] === '*' && current) {
        throw new HttpError(412, 'The file already exists');
    }
};

const listDirectory = async (siteDir: string, dirPath: string): Promise<DevServerFsEntry[]> => {
    const root = path.resolve(siteDir);
    const names = await fs.readdir(dirPath);
    const isRoot = dirPath === root;
    const visibleNames = names.filter((name) => !(isRoot && isProtected(name)));
    const entries = await Promise.all(visibleNames.map((name) => entryOf(root, path.join(dirPath, name))));
    return entries.filter((entry): entry is DevServerFsEntry => entry !== null);
};

/** @returns null for other kinds of entries, e.g. a broken symlink */
const entryOf = async (root: string, entryPath: string): Promise<DevServerFsEntry | null> => {
    const stats = await fs.stat(entryPath).catch(() => null);
    const relativePath = path.relative(root, entryPath).split(path.sep).join(path.posix.sep);
    const name = path.basename(entryPath);
    if (stats?.isDirectory()) {
        return { name, path: relativePath, type: 'dir', size: 0, sha: '' };
    }
    if (stats?.isFile()) {
        // e.g. a file without read permission is listed, it fails when it is opened
        const sha = await gitBlobShaOfFile(entryPath, stats.size).catch(() => '');
        return { name, path: relativePath, type: 'file', size: stats.size, sha };
    }
    return null;
};

const parseMove = (body: Buffer): DevServerFsMove => {
    try {
        const { from, to } = JSON.parse(body.toString('utf-8'));
        if (typeof from === 'string' && typeof to === 'string') {
            return { from, to };
        }
    } catch {
        // answered below
    }
    throw new HttpError(400, 'Expected a json body { from, to }');
};

/** like `gitBlobSha`, but streamed: large files, e.g. videos, are not read into memory at once */
const gitBlobShaOfFile = async (filePath: string, size: number) => {
    const hash = createHash('sha1').update(`blob ${size}\0`);
    for await (const chunk of createReadStream(filePath)) {
        hash.update(chunk);
    }
    return hash.digest('hex');
};

/** e.g. `Cat.png` and `cat.png` on a case-insensitive file system */
const isSameFile = async (pathA: string, pathB: string) => {
    const [a, b] = await Promise.all([fs.stat(pathA), fs.stat(pathB)]).catch(() => [null, null]);
    return !!a && !!b && a.dev === b.dev && a.ino === b.ino;
};

const etagOf = (content: Buffer | null) => (content ? `"${gitBlobSha(content)}"` : undefined);

const exists = (filePath: string) =>
    fs.access(filePath).then(
        () => true,
        () => false
    );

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

/**
 * The absolute path of the `path` query parameter (or of the given path).
 * Only a listing may name the site directory itself.
 */
const resolveSitePath = (siteDir: string, requested: URL | string, allowRoot = false) => {
    const requestedPath = typeof requested === 'string' ? requested : requested.searchParams.get('path');
    if (requestedPath === null || (!requestedPath && !allowRoot)) {
        throw new HttpError(400, 'Query parameter path is missing');
    }
    const root = path.resolve(siteDir);
    const filePath = path.resolve(root, `.${path.posix.sep}${requestedPath}`);
    const relative = path.relative(root, filePath);
    const isRoot = relative === '';
    const isInsideSite = !isRoot && !relative.startsWith('..') && !path.isAbsolute(relative);
    if (!isInsideSite && !(isRoot && allowRoot)) {
        throw new HttpError(400, `Path ${requestedPath} is outside of the site directory`);
    }
    if (isProtected(relative.split(path.sep)[0])) {
        throw new HttpError(403, `Path ${requestedPath} is protected`);
    }
    return filePath;
};

/** case-insensitive file systems, and windows ignoring trailing dots and spaces, would bypass the check */
const isProtected = (topLevelDirectory: string) => {
    return PROTECTED_DIRECTORIES.has(topLevelDirectory.toLowerCase().replace(/[. ]+$/, ''));
};

const sendFile = async (res: ServerResponse, filePath: string) => {
    const content = await fs.readFile(filePath);
    res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'no-store',
        ETag: etagOf(content)
    });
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
    if (code === 'EISDIR' || code === 'ERR_FS_EISDIR' || code === 'ENOTDIR' || code === 'EINVAL') {
        return 400;
    }
    return 500;
};
