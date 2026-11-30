import { promises as fs } from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseAllowedHosts } from '../allowedHosts';
import { DEV_SERVER_FS_HEADER } from '../constants';
import { createDevServerFsHandler } from '../handler';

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
    return new Promise<{ status: number; body: string }>((resolve, reject) => {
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
                res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
            }
        );
        req.on('error', reject);
        req.end(options.body);
    });
};

const fileUrl = (filePath: string) => `/file?${new URLSearchParams({ path: filePath })}`;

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
        expect(await request(fileUrl('/docs/cat.png'))).toEqual({ status: 200, body: 'meow' });

        const written = await request(fileUrl('/docs/new/dog.png'), { method: 'PUT', body: 'woof' });
        expect(written.status).toBe(204);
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

    it('passes other routes to the next middleware', async () => {
        expect(await request('/other')).toEqual({ status: 404, body: 'next' });
    });
});
