import { describe, it, beforeEach, before } from 'node:test';
import assert from 'node:assert/strict';
import modelsRoutes from '../../core/models.js';
import { createFakeHttp, createFakeOrm, createReq, createRes, createTestContext, silenceConsole } from '../helpers/fakes.js';

describe('core/models', () => {
    let app;
    let ctx;
    const addAcls = acls => ctx.acl.addAcls(acls);
    before(silenceConsole);
    beforeEach(() => {
        ctx = createTestContext();
        app = createFakeHttp();
    });

    describe('route generation', () => {
        it('creates one route per method in config.verbs', async () => {
            await modelsRoutes(app, ctx);
            for (const verb in ctx.config.verbs)
                assert.equal(app.routes.filter(r => r.verb == verb).length, Object.keys(ctx.config.verbs[verb]).length, verb);
        });

        it('builds paths as <prefix>/<pluralized model><verb path>', async () => {
            await modelsRoutes(app, ctx);
            const paths = app.routes.map(r => `${r.verb} ${r.path}`);
            assert.ok(paths.includes('get /api/users/:id'));
            assert.ok(paths.includes('get /api/users'));
            assert.ok(paths.includes('get /api/users/count'));
            assert.ok(paths.includes('post /api/users'));
            assert.ok(paths.includes('delete /api/users/:id'));
        });

        it('uses config.prefix', async () => {
            ctx = createTestContext({ config: { prefix: '/v2' } });
            await modelsRoutes(app, ctx);
            assert.ok(app.find('get', '/v2/users/:id'));
        });

        it('creates routes for every model', async () => {
            ctx = createTestContext({ orm: createFakeOrm({
                runtimeModels: {
                    user: { fields: [{ name: 'id', type: 'Int', isId: true }] },
                    post: { fields: [{ name: 'id', type: 'Int', isId: true }] },
                },
            }) });
            await modelsRoutes(app, ctx);
            assert.ok(app.find('get', '/api/posts/:id'));
            assert.ok(app.find('get', '/api/users/:id'));
        });

        it('uses the primary key name in the path', async () => {
            ctx = createTestContext({ orm: createFakeOrm({ runtimeModels: { item: { fields: [{ name: 'code', type: 'String', isId: true }] } } }) });
            await modelsRoutes(app, ctx);
            assert.ok(app.find('get', '/api/items/:code'));
        });

        it('supports composite primary keys', { todo: 'BUG: Prisma marks composite keys in model.primaryKey, not field.isId. Path becomes "/:"' }, async () => {
            ctx = createTestContext({ orm: createFakeOrm({
                runtimeModels: {
                    roleInherit: {
                        primaryKey: { name: null, fields: ['roleId', 'roleInheritId'] },
                        fields: [{ name: 'roleId', type: 'Int', isId: false }, { name: 'roleInheritId', type: 'Int', isId: false }],
                    },
                },
            }) });
            await modelsRoutes(app, ctx);
            assert.ok(app.find('get', '/api/roleInherits/:roleId/:roleInheritId'));
        });
    });

    describe('route handler', () => {
        it('calls the ORM method and sends its result', async () => {
            addAcls(['user', 'findMany', '$']);
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users').fn(createReq(), res);

            assert.equal(res.statusCode, 200);
            assert.equal(res.body.method, 'findMany');
            assert.equal(ctx.orm.models.user.findMany.mock.callCount(), 1);
        });

        it('converts integer URL params and puts them in where', async () => {
            addAcls(['user', 'findUnique', '$']);
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users/:id').fn(createReq({ params: { id: '7' } }), res);

            assert.deepEqual(res.body.params.where, { id: 7 });
        });

        it('does not send URL params outside where', { todo: 'BUG: parametizer also copies {id} to the top level, Prisma rejects unknown args' }, async () => {
            addAcls(['user', 'findUnique', '$']);
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users/:id').fn(createReq({ params: { id: '7' } }), res);

            assert.deepEqual(res.body.params, { where: { id: 7 } });
        });

        it('merges query params (JSON in ?params=) with URL params in where', async () => {
            addAcls(['user', 'findMany', '$']);
            await modelsRoutes(app, ctx);
            const res = createRes();
            const query = { params: JSON.stringify({ where: { name: 'a' }, take: 5 }) };
            await app.find('get', '/api/users').fn(createReq({ query }), res);

            assert.deepEqual(res.body.params.where, { name: 'a' });
            assert.equal(res.body.params.take, 5);
        });

        it('answers 401 when there is no ACL for the method', async () => {
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users').fn(createReq(), res);

            assert.equal(res.statusCode, 401);
            assert.equal(ctx.orm.models.user.findMany.mock.callCount(), 0);
        });

        it('answers 401 before the ORM when the token is not valid', async () => {
            ctx = createTestContext({ config: { tokenVerify: () => {
                throw new Error('bad token');
            } } });
            addAcls(['user', 'findMany', '$']);
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users').fn(createReq({ query: { token: 'bad' } }), res);

            assert.equal(res.statusCode, 401);
            assert.equal(res.body.name, 'UNAUTHORIZED');
            assert.equal(ctx.orm.models.user.findMany.mock.callCount(), 0);
        });

        it('answers 500 when the ORM throws an unknown error', async () => {
            addAcls(['user', 'findMany', '$']);
            ctx.orm.models.user.findMany = async () => {
                throw new Error('db down');
            };
            await modelsRoutes(app, ctx);
            const res = createRes();
            await app.find('get', '/api/users').fn(createReq(), res);

            assert.equal(res.statusCode, 500);
            assert.equal(res.body.name, 'INTERNAL_ERROR');
        });
    });
});
