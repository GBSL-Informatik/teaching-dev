import { promises as fs } from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseAllowedHosts } from '../allowedHosts';
import { DEV_SERVER_FS_HEADER } from '../constants';
import { createDevServerFsHandler, gitBlobSha } from '../handler';

let siteDir: string;
let server: http.Server;
let port: number;

interface RequestOptions {
    method?: string;
    body?: string;
    headers?: Record<string, string>;
}

/** sends a request with a raw path, unlike fetch, which normalizes `..` segments */
const request = (requestPath: string, options: RequestOptions = {}) => {
    return new Promise<{ status: number; body: string; etag?: string }>((resolve, reject) => {
        const req = http.request(
            {
                port,
                path: requestPath,
                method: options.method ?? 'GET',
                headers: { [DEV_SERVER_FS_HEADER]: '1', host: `localhost:${port}`, ...options.headers }
            },
            (res) => {
                let body = '';
                res.on('data', (chunk) => (body += chunk));
                res.on('end', () => resolve({ status: res.statusCode ?? 0, body, etag: res.headers.etag }));
            }
        );
        req.on('error', reject);
        req.end(options.body);
    });
};

/** an open `GET /watch` stream, whose events are collected as text */
const openWatch = () => {
    let received = '';
    let closeStream = () => {};
    const opened = new Promise<void>((resolve, reject) => {
        const req = http.request(
            { port, path: '/watch', headers: { [DEV_SERVER_FS_HEADER]: '1', host: `localhost:${port}` } },
            (res) => {
                res.setEncoding('utf-8');
                res.on('data', (chunk) => (received += chunk));
                resolve();
            }
        );
        req.on('error', reject);
        req.end();
        closeStream = () => req.destroy();
    });
    const waitFor = async (text: string, timeoutMs = 5000) => {
        const start = Date.now();
        while (!received.includes(text)) {
            if (Date.now() - start > timeoutMs) {
                throw new Error(`"${text}" not received, got: ${received}`);
            }
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
    };
    return { opened, waitFor, received: () => received, close: () => closeStream() };
};

const fileUrl = (filePath: string) => `/file?${new URLSearchParams({ path: filePath })}`;
const listUrl = (dirPath: string) => `/list?${new URLSearchParams({ path: dirPath })}`;
const move = (from: string, to: string) =>
    request('/move', { method: 'POST', body: JSON.stringify({ from, to }) });

beforeEach(async () => {
    siteDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dev-server-fs-'));
    await fs.mkdir(path.join(siteDir, 'docs'));
    await fs.writeFile(path.join(siteDir, 'docs', 'cat.png'), 'meow');
    const handler = createDevServerFsHandler(siteDir, parseAllowedHosts('192.168.1.5, .app.github.dev'));
    server = http.createServer((req, res) =>
        handler(req, res, () => {
            res.writeHead(404).end('next');
        })
    );
    await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
    port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(siteDir, { recursive: true, force: true });
});

describe('dev server fs handler', () => {
    it('reads, writes and deletes a file of the site directory', async () => {
        expect(await request(fileUrl('/docs/cat.png'))).toMatchObject({ status: 200, body: 'meow' });

        const written = await request(fileUrl('/docs/new/dog.png'), { method: 'PUT', body: 'woof' });
        expect(written.status).toBe(201);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'new', 'dog.png'), 'utf-8')).toBe('woof');

        const deleted = await request(fileUrl('/docs/cat.png'), { method: 'DELETE' });
        expect(deleted.status).toBe(204);
        await expect(fs.access(path.join(siteDir, 'docs', 'cat.png'))).rejects.toThrow();
    });

    it('answers 404 for a missing file and succeeds deleting it', async () => {
        expect((await request(fileUrl('/docs/missing.png'))).status).toBe(404);
        expect((await request(fileUrl('/docs/missing.png'), { method: 'DELETE' })).status).toBe(204);
    });

    it('rejects paths outside of the site directory', async () => {
        const outside = await request(fileUrl('/../outside.txt'), { method: 'PUT', body: 'x' });
        expect(outside.status).toBe(400);
        await expect(fs.access(path.join(siteDir, '..', 'outside.txt'))).rejects.toThrow();

        expect((await request(fileUrl('/'))).status).toBe(400);
        expect((await request('/file')).status).toBe(400);
    });

    it('rejects directories', async () => {
        expect((await request(fileUrl('/docs'))).status).toBe(400);
        expect((await request(fileUrl('/docs'), { method: 'DELETE' })).status).toBe(400);
    });

    it('rejects requests without the custom header', async () => {
        const response = await request(fileUrl('/docs/cat.png'), { headers: { [DEV_SERVER_FS_HEADER]: '' } });
        expect(response.status).toBe(403);
    });

    it('rejects hosts other than localhost, e.g. after a DNS rebinding', async () => {
        const response = await request(fileUrl('/docs/cat.png'), { headers: { host: `evil.com:${port}` } });
        expect(response.status).toBe(403);
    });

    it('accepts the hosts of StackBlitz WebContainers', async () => {
        const host = 'abc--3000--1a2b.local-credentialless.webcontainer-api.io';
        const response = await request(fileUrl('/docs/cat.png'), {
            headers: { host, origin: `https://${host}` }
        });
        expect(response.status).toBe(200);
    });

    it('accepts configured hosts and subdomains of configured domains', async () => {
        const ip = await request(fileUrl('/docs/cat.png'), { headers: { host: `192.168.1.5:${port}` } });
        expect(ip.status).toBe(200);
        const codespace = await request(fileUrl('/docs/cat.png'), {
            headers: { host: 'my-space-3000.app.github.dev' }
        });
        expect(codespace.status).toBe(200);
    });

    it('rejects hosts only ending like an allowed domain', async () => {
        const response = await request(fileUrl('/docs/cat.png'), { headers: { host: 'evilapp.github.dev' } });
        expect(response.status).toBe(403);
    });

    it('rejects a malformed host', async () => {
        const response = await request(fileUrl('/docs/cat.png'), { headers: { host: 'a b' } });
        expect(response.status).toBe(403);
    });

    it('rejects requests from another origin', async () => {
        const response = await request(fileUrl('/docs/cat.png'), {
            method: 'PUT',
            body: 'x',
            headers: { origin: 'http://evil.com' }
        });
        expect(response.status).toBe(403);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'cat.png'), 'utf-8')).toBe('meow');
    });

    it('rejects the opaque origin of sandboxed iframes', async () => {
        const response = await request(fileUrl('/docs/cat.png'), { headers: { origin: 'null' } });
        expect(response.status).toBe(403);
    });

    it('accepts an allowed origin behind a proxy rewriting the host', async () => {
        const response = await request(fileUrl('/docs/cat.png'), {
            headers: { origin: 'https://my-space-3000.app.github.dev' }
        });
        expect(response.status).toBe(200);
    });

    it('rejects the git and node_modules directories regardless of their case', async () => {
        const upperCase = await request(fileUrl('/.GIT/hooks/pre-commit'), { method: 'PUT', body: 'x' });
        expect(upperCase.status).toBe(403);
        const trailingDot = await request(fileUrl('/.git./hooks/pre-commit'), { method: 'PUT', body: 'x' });
        expect(trailingDot.status).toBe(403);
        expect((await request(fileUrl('/Node_Modules/pkg/index.js'))).status).toBe(403);

        const hook = await request(fileUrl('/.git/hooks/pre-commit'), { method: 'PUT', body: 'x' });
        expect(hook.status).toBe(403);
        await expect(fs.access(path.join(siteDir, '.git'))).rejects.toThrow();
        expect((await request(fileUrl('/node_modules/pkg/index.js'))).status).toBe(403);
    });

    it('rejects unsupported methods', async () => {
        expect((await request(fileUrl('/docs/cat.png'), { method: 'POST' })).status).toBe(405);
    });

    it('computes the sha git gives a blob', () => {
        expect(gitBlobSha(Buffer.from(''))).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    });

    it('sends the sha of a file as etag, when read and written', async () => {
        const read = await request(fileUrl('/docs/cat.png'));
        expect(read.etag).toBe(`"${gitBlobSha(Buffer.from('meow'))}"`);

        const written = await request(fileUrl('/docs/cat.png'), { method: 'PUT', body: 'purr' });
        expect(written).toMatchObject({ status: 204, etag: `"${gitBlobSha(Buffer.from('purr'))}"` });
    });

    it('writes a file only when if-match is the sha of the current file', async () => {
        const { etag } = await request(fileUrl('/docs/cat.png'));
        const outdated = await request(fileUrl('/docs/cat.png'), {
            method: 'PUT',
            body: 'x',
            headers: { 'if-match': '"0000"' }
        });
        expect(outdated.status).toBe(412);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'cat.png'), 'utf-8')).toBe('meow');

        const current = await request(fileUrl('/docs/cat.png'), {
            method: 'PUT',
            body: 'purr',
            headers: { 'if-match': etag! }
        });
        expect(current.status).toBe(204);
    });

    it('rejects if-match for a missing file', async () => {
        const response = await request(fileUrl('/docs/dog.png'), {
            method: 'PUT',
            body: 'woof',
            headers: { 'if-match': `"${gitBlobSha(Buffer.from('woof'))}"` }
        });
        expect(response.status).toBe(412);
    });

    it('writes a file with if-none-match only when it does not exist', async () => {
        const options = { method: 'PUT', body: 'x', headers: { 'if-none-match': '*' } };
        expect((await request(fileUrl('/docs/cat.png'), options)).status).toBe(412);
        expect((await request(fileUrl('/docs/dog.png'), options)).status).toBe(201);
    });

    it('lists a directory with the sha of its files', async () => {
        await fs.mkdir(path.join(siteDir, 'docs', 'images'));
        const response = await request(listUrl('/docs'));
        expect(response.status).toBe(200);
        const entries = JSON.parse(response.body);
        expect(
            entries.sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name))
        ).toEqual([
            {
                name: 'cat.png',
                path: 'docs/cat.png',
                type: 'file',
                size: 4,
                sha: gitBlobSha(Buffer.from('meow'))
            },
            { name: 'images', path: 'docs/images', type: 'dir', size: 0, sha: '' }
        ]);
    });

    it('lists the site directory without the protected directories', async () => {
        await fs.mkdir(path.join(siteDir, 'node_modules'));
        await fs.mkdir(path.join(siteDir, '.git'));
        const response = await request(listUrl(''));
        expect(JSON.parse(response.body).map((entry: { name: string }) => entry.name)).toEqual(['docs']);
    });

    it('rejects listing a file, a missing or a protected directory', async () => {
        expect((await request(listUrl('/docs/cat.png'))).status).toBe(400);
        expect((await request(listUrl('/missing'))).status).toBe(404);
        expect((await request(listUrl('/.git'))).status).toBe(403);
        expect((await request(listUrl('/..'))).status).toBe(400);
        expect((await request('/list')).status).toBe(400);
    });

    it('moves a file into a new directory', async () => {
        expect((await move('/docs/cat.png', '/docs/pets/kitten.png')).status).toBe(204);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'pets', 'kitten.png'), 'utf-8')).toBe('meow');
        await expect(fs.access(path.join(siteDir, 'docs', 'cat.png'))).rejects.toThrow();
    });

    it('lists a file which cannot be read, without its sha', async () => {
        await fs.writeFile(path.join(siteDir, 'docs', 'secret.md'), 'x');
        await fs.chmod(path.join(siteDir, 'docs', 'secret.md'), 0o000);
        const response = await request(listUrl('/docs'));
        expect(response.status).toBe(200);
        const secret = JSON.parse(response.body).find(
            (entry: { name: string }) => entry.name === 'secret.md'
        );
        expect(secret).toMatchObject({ type: 'file', size: 1, sha: '' });
    });

    it('moves a file onto itself, e.g. when only the case changes on a case-insensitive file system', async () => {
        expect((await move('/docs/cat.png', '/docs/cat.png')).status).toBe(204);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'cat.png'), 'utf-8')).toBe('meow');
    });

    it('does not overwrite an existing target when moving', async () => {
        await fs.writeFile(path.join(siteDir, 'docs', 'dog.png'), 'woof');
        expect((await move('/docs/cat.png', '/docs/dog.png')).status).toBe(409);
        expect(await fs.readFile(path.join(siteDir, 'docs', 'dog.png'), 'utf-8')).toBe('woof');
    });

    it('rejects moving a missing file, outside of the site or with an invalid body', async () => {
        expect((await move('/docs/missing.png', '/docs/dog.png')).status).toBe(404);
        expect((await move('/docs/cat.png', '/../cat.png')).status).toBe(400);
        expect((await move('/docs/cat.png', '/.git/hooks/pre-commit')).status).toBe(403);
        expect((await request('/move', { method: 'POST', body: 'nope' })).status).toBe(400);
        expect((await request('/move', { method: 'GET' })).status).toBe(405);
    });

    it('streams the changed files of the site directory', async () => {
        const stream = openWatch();
        await stream.opened;
        await stream.waitFor('event: ready');

        await fs.writeFile(path.join(siteDir, 'docs', 'dog.png'), 'woof');
        await stream.waitFor('event: change');
        expect(stream.received()).toContain('"paths":["docs/dog.png"]');
        stream.close();
    });

    it('does not report changes of ignored directories', async () => {
        const stream = openWatch();
        await stream.opened;
        await stream.waitFor('event: ready');

        await fs.mkdir(path.join(siteDir, 'node_modules', 'pkg'), { recursive: true });
        await fs.writeFile(path.join(siteDir, 'node_modules', 'pkg', 'index.js'), 'x');
        await fs.mkdir(path.join(siteDir, '.docusaurus'));
        await fs.writeFile(path.join(siteDir, '.docusaurus', 'routes.js'), 'x');
        await fs.writeFile(path.join(siteDir, 'docs', 'dog.png'), 'woof');
        await stream.waitFor('event: change');
        expect(stream.received()).not.toMatch(/node_modules|\.docusaurus/);
        stream.close();
    });

    it('rejects watching without the custom header', async () => {
        const response = await request('/watch', { headers: { [DEV_SERVER_FS_HEADER]: '' } });
        expect(response.status).toBe(403);
    });

    it('passes other routes to the next middleware', async () => {
        expect(await request('/other')).toEqual({ status: 404, body: 'next' });
    });
});
