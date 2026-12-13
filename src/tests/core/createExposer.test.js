import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import createExposer from '../../core/createExposer.js';
import { createFakeApp, createFakeOrm, createReq, createRes, silenceConsole } from '../helpers/fakes.js';

const baseConfig = { tokenKey: 'test-key', tokenVerify: false };
const create = ({ config, ...options } = {}) =>
    createExposer({ orm: createFakeOrm(), app: createFakeApp(), config: { ...baseConfig, ...config }, ...options });

describe('core/createExposer', () => {
    before(silenceConsole);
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
});
