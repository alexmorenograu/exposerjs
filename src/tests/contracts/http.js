// Contract tests for HTTP adapters (see .claude/rules/adapter-contract.md).
// Every @exposerjs/adapter-* package runs them against a real server:
//
//   import { runHttpAdapterContractTests } from 'exposerjs/contracts/http';
//   import express from '../index.js';
//   runHttpAdapterContractTests(() => express(), {
//       sendNative: (raw, status, body) => raw.res.status(status).send(body),
//   });
//
// `sendNative(raw, status, body)` sends a text response with the framework's own API.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';

const VERBS = ['get', 'post', 'put', 'patch', 'delete'];

export function runHttpAdapterContractTests(createAdapter, { sendNative } = {}) {
    if (typeof sendNative != 'function') throw new Error('runHttpAdapterContractTests needs { sendNative(raw, status, body) }');

    describe('HTTP adapter contract', () => {
        let http;
        let port;
        const url = path => `http://127.0.0.1:${port}${path}`;
        // Mounts the routes, then starts the server (the core does it in this order).
        const start = async (routes = [], notFound) => {
            for (const route of routes)
                await http.createRoute(route);
            if (notFound) await http.setNotFound(notFound);
            port = await freePort();
            await http.listen(port);
        };

        beforeEach(() => {
            http = createAdapter();
        });
        afterEach(async () => {
            await http.close();
        });

        it('has the contract methods', () => {
            for (const name of ['getApp', 'createRoute', 'setNotFound', 'listen', 'close'])
                assert.equal(typeof http[name], 'function', name);
            assert.ok(http.getApp());
        });

        it('gives the handler a neutral request with path params, query and lowercase headers', async () => {
            let request;
            await start([{ verb: 'get', path: '/items/:id/:code', handler: async req => {
                request = req;
                return { status: 200, body: {} };
            } }]);
            await fetch(url('/items/5/ab?x=1&params=%7B%7D'), { headers: { 'X-Test': 'yes' } });

            assert.equal(request.method, 'GET');
            assert.equal(request.url, '/items/5/ab?x=1&params=%7B%7D');
            assert.deepEqual({ ...request.params }, { id: '5', code: 'ab' });
            assert.equal(request.query.x, '1');
            assert.equal(request.query.params, '{}');
            assert.equal(request.headers['x-test'], 'yes');
        });

        it('parses a JSON body', async () => {
            let body;
            await start([{ verb: 'post', path: '/items', handler: async req => {
                body = req.body;
                return { status: 201, body: { ok: true } };
            } }]);
            const res = await fetch(url('/items'), {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ name: 'a', n: 1 }),
            });
            assert.equal(res.status, 201);
            assert.deepEqual(body, { name: 'a', n: 1 });
        });

        it('gives an empty object as body when the request has none', async () => {
            let body;
            await start([{ verb: 'get', path: '/no-body', handler: async req => {
                body = req.body;
                return { status: 200 };
            } }]);
            await fetch(url('/no-body'));
            assert.deepEqual(body, {});
        });

        it('creates routes for every verb', async () => {
            await start(VERBS.map(verb => ({ verb, path: '/verbs', handler: async req => ({ status: 200, body: { method: req.method } }) })));
            for (const verb of VERBS) {
                const res = await fetch(url('/verbs'), { method: verb.toUpperCase() });
                assert.deepEqual(await res.json(), { method: verb.toUpperCase() }, verb);
            }
        });

        it('sends the reply status, headers and JSON body', async () => {
            await start([{ verb: 'get', path: '/reply', handler: async () => ({ status: 202, headers: { 'x-id': '7' }, body: { a: [1, 2] } }) }]);
            const res = await fetch(url('/reply'));
            assert.equal(res.status, 202);
            assert.equal(res.headers.get('x-id'), '7');
            assert.match(res.headers.get('content-type'), /application\/json/);
            assert.deepEqual(await res.json(), { a: [1, 2] });
        });

        it('sends numbers, booleans and null as JSON', async () => {
            const values = { num: 5, bool: false, nil: null };
            await start(Object.entries(values).map(([name, body]) => ({ verb: 'get', path: `/${name}`, handler: async () => ({ status: 200, body }) })));
            for (const [name, value] of Object.entries(values)) {
                const res = await fetch(url(`/${name}`));
                assert.equal(res.status, 200, name);
                assert.equal(await res.json(), value, name);
            }
        });

        it('sends a string body as it is', async () => {
            await start([{ verb: 'get', path: '/text', handler: async () => ({ status: 200, body: 'hello' }) }]);
            assert.equal(await (await fetch(url('/text'))).text(), 'hello');
        });

        it('sends an empty body when the reply body is undefined', async () => {
            await start([{ verb: 'get', path: '/empty', handler: async () => ({ status: 204 }) }]);
            const res = await fetch(url('/empty'));
            assert.equal(res.status, 204);
            assert.equal(await res.text(), '');
        });

        it('gives native objects in raw and sends nothing when the handler returns undefined', async () => {
            await start([{ verb: 'get', path: '/native', handler: async (req, raw) => {
                sendNative(raw, 299, 'native');
            } }]);
            const res = await fetch(url('/native'));
            assert.equal(res.status, 299);
            assert.equal(await res.text(), 'native');
        });

        it('does not end the response when a native send finishes after the handler', async () => {
            await start([{ verb: 'get', path: '/later', handler: async (req, raw) => {
                setTimeout(() => sendNative(raw, 200, 'later'), 20);
            } }]);
            assert.equal(await (await fetch(url('/later'))).text(), 'later');
        });

        it('ignores the reply when the response was already sent natively', async () => {
            await start([{ verb: 'get', path: '/both', handler: async (req, raw) => {
                sendNative(raw, 200, 'native');
                return { status: 500, body: { error: true } };
            } }]);
            const res = await fetch(url('/both'));
            assert.equal(res.status, 200);
            assert.equal(await res.text(), 'native');
        });

        it('answers 500 and keeps running when a handler throws', async () => {
            await start([
                { verb: 'get', path: '/throws', handler: async () => {
                    throw new Error('boom');
                } },
                { verb: 'get', path: '/ok', handler: async () => ({ status: 200, body: { ok: true } }) },
            ]);
            assert.equal((await fetch(url('/throws'))).status, 500);
            assert.equal((await fetch(url('/ok'))).status, 200);
        });

        it('calls the not found handler for unknown paths', async () => {
            await start([], async req => ({ status: 404, body: { path: req.url } }));
            const res = await fetch(url('/nothing?x=1'));
            assert.equal(res.status, 404);
            assert.deepEqual(await res.json(), { path: '/nothing?x=1' });
        });

        it('listen() resolves with the server and rejects when the port is in use', async () => {
            await start();
            const other = createAdapter();
            await assert.rejects(other.listen(port), { code: 'EADDRINUSE' });
            await other.close();
        });

        it('close() stops the server', async () => {
            await start([{ verb: 'get', path: '/ok', handler: async () => ({ status: 200 }) }]);
            await http.close();
            await assert.rejects(fetch(url('/ok')));
        });
    });
}

// A port that is free right now.
function freePort() {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}
