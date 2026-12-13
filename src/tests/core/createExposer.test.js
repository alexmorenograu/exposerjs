import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createExposer from '../../core/createExposer.js';
import { createFakeHttp, createFakeOrm, createReq, createRes, silenceConsole } from '../helpers/fakes.js';

const baseConfig = { tokenKey: 'test-key', tokenVerify: false };
const create = ({ config, ...options } = {}) =>
    createExposer({ orm: createFakeOrm(), http: createFakeHttp(), config: { ...baseConfig, ...config }, ...options });

describe('core/createExposer', () => {
    const originalCwd = process.cwd();
    let dir;
    // Run from an empty folder: an exposerjs/config.yml in the real cwd must not change results.
    before(() => {
        silenceConsole();
        dir = mkdtempSync(join(tmpdir(), 'exposer-create-'));
        process.chdir(dir);
    });
    after(() => {
        process.chdir(originalCwd);
        rmSync(dir, { recursive: true, force: true });
    });
    afterEach(() => delete global.CONFIG);

    it('throws a clear error without orm', () => {
        assert.throws(() => createExposer({ http: createFakeHttp(), config: baseConfig }), /orm/);
    });

    it('throws a clear error without an http adapter', () => {
        assert.throws(() => createExposer({ orm: createFakeOrm(), config: baseConfig }), /http/);
    });

    it('returns the public instance', () => {
        const exposer = create();
        assert.deepEqual(Object.keys(exposer).sort(), ['acl', 'build', 'config', 'listen', 'use']);
        assert.deepEqual(Object.keys(exposer.acl).sort(), ['addAcls', 'addModel']);
    });

    it('merges inline config over the defaults', () => {
        const exposer = create({ config: { prefix: '/v1', aclModel: { model: 'x' } } });
        assert.equal(exposer.config.prefix, '/v1');
        assert.equal(exposer.config.aclModel.tableName, 'acls');
    });

    it('sets global.CONFIG only as the TEMP shim for @exposerjs/orm-prisma', () => {
        const exposer = create();
        assert.equal(global.CONFIG, exposer.config);
    });

    it('build() mounts model routes, custom routes and not found on the adapter', async () => {
        const http = createFakeHttp();
        const exposer = create({ http });
        exposer.use({ model: 'post', http: { path: '/hello', verb: 'GET' }, allow: '$', hello: async () => 'hi' });
        assert.equal(await exposer.build(), http.getApp());

        assert.ok(http.find('get', '/api/users/:id'));
        assert.ok(http.find('get', '/api/posts/hello'));
        assert.ok(http.find('get', '/api/users/signIn'));
        const notFound = createRes();
        await http.notFound.fn(createReq(), notFound);
        assert.equal(notFound.statusCode, 404);
        assert.equal(notFound.body.name, 'NOT_FOUND');
    });

    it('build() can be called twice without mounting routes again', async () => {
        const http = createFakeHttp();
        const exposer = create({ http });
        await exposer.build();
        const count = http.routes.length;
        await exposer.build();
        assert.equal(http.routes.length, count);
    });

    it('acl.addModel() and use() work through the routes', async () => {
        const http = createFakeHttp();
        const exposer = create({ http });
        exposer.acl.addModel('user', [['findMany', '$']]);
        exposer.use({ model: 'post', http: { path: '/hello', verb: 'GET' }, allow: ['$'], hello: async () => 'hi' });
        await exposer.build();

        const users = createRes();
        await http.find('get', '/api/users').fn(createReq(), users);
        assert.equal(users.statusCode, 200);

        const hello = createRes();
        await http.find('get', '/api/posts/hello').fn(createReq(), hello);
        assert.equal(hello.body, 'hi');

        const denied = createRes();
        await http.find('get', '/api/users/count').fn(createReq(), denied);
        assert.equal(denied.statusCode, 401);
    });

    it('two instances do not share methods, ACLs or config', async () => {
        const httpA = createFakeHttp();
        const httpB = createFakeHttp();
        const a = create({ http: httpA, config: { prefix: '/a' } });
        const b = create({ http: httpB, config: { prefix: '/b' } });
        a.acl.addModel('user', [['findMany', '$']]);
        a.use({ model: 'post', http: { path: '/onlyA', verb: 'GET' }, onlyA: async () => 1 });
        await a.build();
        await b.build();

        assert.ok(httpA.find('get', '/a/posts/onlyA'));
        assert.equal(httpB.find('get', '/b/posts/onlyA'), undefined);

        const res = createRes();
        await httpB.find('get', '/b/users').fn(createReq(), res);
        assert.equal(res.statusCode, 401);
    });

    it('listen() builds and starts the app on config.port', async () => {
        const http = createFakeHttp();
        const exposer = create({ http, config: { port: 4321 } });
        const server = await exposer.listen();
        assert.equal(http.listen.mock.calls[0].arguments[0], 4321);
        assert.deepEqual(server, { port: 4321 });
        assert.ok(http.find('get', '/api/users'));
    });

    it('listen() starts the server only once', async () => {
        const http = createFakeHttp();
        const exposer = create({ http });
        const [a, b] = await Promise.all([exposer.listen(), exposer.listen()]);
        assert.equal(a, b);
        assert.equal(http.listen.mock.callCount(), 1);
    });

    it('listen() rejects when the adapter cannot listen (e.g. port in use)', async () => {
        const http = createFakeHttp();
        http.listen = async () => {
            throw Object.assign(new Error('in use'), { code: 'EADDRINUSE' });
        };
        await assert.rejects(create({ http }).listen(), { code: 'EADDRINUSE' });
    });

    it('config is read-only', () => {
        const exposer = create();
        assert.throws(() => {
            exposer.config.aclVerify = false;
        }, TypeError);
        assert.throws(() => {
            exposer.config.verbs.get.count = '/x';
        }, TypeError);
    });

    it('warns when use() or acl.* are called after build()', async () => {
        const exposer = create();
        await exposer.build();
        console.warn.mock.resetCalls();
        exposer.use({ model: 'post', late() {} });
        exposer.acl.addModel('post', [['late', '$']]);
        exposer.acl.addAcls(['post', 'late', '$']);
        assert.equal(console.warn.mock.callCount(), 3);
        assert.match(console.warn.mock.calls[0].arguments[0], /after build/);
    });

    it('does not warn for use() and acl.* called by autoImport files during build()', async () => {
        mkdirSync(join(dir, 'methods'), { recursive: true });
        writeFileSync(join(dir, 'methods/hello.js'),
            'export default exposer => { exposer.use({ model: "post", http: { path: "/hi", verb: "GET" }, hi: async () => 1 }); exposer.acl.addModel("post", [["hi", "$"]]); };');
        const http = createFakeHttp();
        const exposer = create({ http, config: { autoImport: { paths: join(dir, 'methods') } } });
        console.warn.mock.resetCalls();
        await exposer.build();
        assert.equal(console.warn.mock.callCount(), 0);
        assert.ok(http.find('get', '/api/posts/hi'));
    });
});
