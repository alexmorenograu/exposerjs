import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createExposer from '../../core/createExposer.js';
import { createFakeApp, createFakeOrm, createReq, createRes, silenceConsole } from '../helpers/fakes.js';

const baseConfig = { tokenKey: 'test-key', tokenVerify: false };
const create = ({ config, ...options } = {}) =>
    createExposer({ orm: createFakeOrm(), app: createFakeApp(), config: { ...baseConfig, ...config }, ...options });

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
        assert.throws(() => createExposer({ config: baseConfig }), /orm/);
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

    it('sets global.CONFIG only as the TEMP shim for exposerjs-orm-prisma', () => {
        const exposer = create();
        assert.equal(global.CONFIG, exposer.config);
    });

    it('build() mounts model routes, custom routes and middleware on the given app', async () => {
        const app = createFakeApp();
        const exposer = create({ app });
        exposer.use({ model: 'post', http: { path: '/hello', verb: 'GET' }, allow: '$', hello: async () => 'hi' });
        assert.equal(await exposer.build(), app);

        assert.ok(app.find('get', '/api/users/:id'));
        assert.ok(app.find('get', '/api/posts/hello'));
        assert.ok(app.find('get', '/api/users/signIn'));
        assert.equal(app.middlewares.length, 2); // tokenVerification + notFound
    });

    it('build() can be called twice without mounting routes again', async () => {
        const app = createFakeApp();
        const exposer = create({ app });
        await exposer.build();
        const count = app.routes.length;
        await exposer.build();
        assert.equal(app.routes.length, count);
    });

    it('acl.addModel() and use() work through the routes', async () => {
        const app = createFakeApp();
        const exposer = create({ app });
        exposer.acl.addModel('user', [['findMany', '$']]);
        exposer.use({ model: 'post', http: { path: '/hello', verb: 'GET' }, allow: ['$'], hello: async () => 'hi' });
        await exposer.build();

        const users = createRes();
        await app.find('get', '/api/users').fn(createReq(), users);
        assert.equal(users.statusCode, 200);

        const hello = createRes();
        await app.find('get', '/api/posts/hello').fn(createReq(), hello);
        assert.equal(hello.body, 'hi');

        const denied = createRes();
        await app.find('get', '/api/users/count').fn(createReq(), denied);
        assert.equal(denied.statusCode, 401);
    });

    it('two instances do not share methods, ACLs or config', async () => {
        const appA = createFakeApp();
        const appB = createFakeApp();
        const a = create({ app: appA, config: { prefix: '/a' } });
        const b = create({ app: appB, config: { prefix: '/b' } });
        a.acl.addModel('user', [['findMany', '$']]);
        a.use({ model: 'post', http: { path: '/onlyA', verb: 'GET' }, onlyA: async () => 1 });
        await a.build();
        await b.build();

        assert.ok(appA.find('get', '/a/posts/onlyA'));
        assert.equal(appB.find('get', '/b/posts/onlyA'), undefined);

        const res = createRes();
        await appB.find('get', '/b/users').fn(createReq(), res);
        assert.equal(res.statusCode, 401);
    });

    it('listen() builds and starts the app on config.port', async () => {
        const app = createFakeApp();
        const exposer = create({ app, config: { port: 4321 } });
        const server = await exposer.listen();
        assert.equal(app.listen.mock.calls[0].arguments[0], 4321);
        assert.deepEqual(server, { port: 4321 });
        assert.ok(app.find('get', '/api/users'));
    });

    it('listen() starts the server only once', async () => {
        const app = createFakeApp();
        const exposer = create({ app });
        const [a, b] = await Promise.all([exposer.listen(), exposer.listen()]);
        assert.equal(a, b);
        assert.equal(app.listen.mock.callCount(), 1);
    });

    it('listen() rejects when the server emits an error (e.g. port in use)', async () => {
        const app = createFakeApp();
        app.listen = () => {
            const server = new EventEmitter();
            setImmediate(() => server.emit('error', Object.assign(new Error('in use'), { code: 'EADDRINUSE' })));
            return server;
        };
        await assert.rejects(create({ app }).listen(), { code: 'EADDRINUSE' });
    });

    it('listen() rejects when listen passes an error to the callback (Express 5)', async () => {
        const app = createFakeApp();
        app.listen = (port, cb) => {
            setImmediate(() => cb(new Error('in use')));
            return new EventEmitter();
        };
        await assert.rejects(create({ app }).listen(), /in use/);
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
        const app = createFakeApp();
        const exposer = create({ app, config: { autoImport: { paths: join(dir, 'methods') } } });
        console.warn.mock.resetCalls();
        await exposer.build();
        assert.equal(console.warn.mock.callCount(), 0);
        assert.ok(app.find('get', '/api/posts/hi'));
    });
});
