import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { customRoutes } from '../../core/methods.js';
import UserError from '../../errors/userError.js';
import { createFakeApp, createReq, createRes, createTestContext, silenceConsole } from '../helpers/fakes.js';

let counter = 0;
const uniqueModel = () => `model${++counter}`;

function define(overrides = {}) {
    const model = overrides.model ?? uniqueModel();
    return {
        model,
        accepts: {
            type: 'object',
            properties: { id: { type: 'integer' }, name: { type: 'string' } },
            required: ['id'],
        },
        returns: { type: 'object' },
        http: { path: '/myMethod', verb: 'GET' },
        allow: '$',
        myMethod: async (ctx, id, name) => ({ id, name }),
        ...overrides,
    };
}

describe('core/methods', () => {
    let app;
    let ctx;
    const use = definition => ctx.registry.use(definition);
    const rolesOf = (model, name) => [...ctx.acl.snapshot().get(model).get(name)];
    before(silenceConsole);
    beforeEach(() => {
        ctx = createTestContext();
        app = createFakeApp();
    });

    describe('use()', () => {
        it('registers every function property as a method of the model', () => {
            const model = uniqueModel();
            use({ model, method1() {}, method2() {} });
            assert.deepEqual(Object.keys(ctx.registry.list[model]), ['method1', 'method2']);
        });

        it('keeps methods already registered for the same model', () => {
            const model = uniqueModel();
            use({ model, a() {} });
            use({ model, b() {} });
            assert.deepEqual(Object.keys(ctx.registry.list[model]), ['a', 'b']);
        });

        it('adds ACLs from allow', () => {
            const def = define({ allow: ['admin', 'editor'] });
            use(def);
            assert.deepEqual(rolesOf(def.model, 'myMethod'), ['admin', 'editor']);
        });

        it('accepts allow as a single role string', { todo: 'BUG: a string is iterated char by char ("admin" → a,d,m,i,n). Works only for "$" and "*"' }, () => {
            const def = define({ allow: 'admin' });
            use(def);
            assert.deepEqual(rolesOf(def.model, 'myMethod'), ['admin']);
        });
    });

    describe('customRoutes()', () => {
        it('creates the route <prefix>/<pluralized model><http.path>', async () => {
            const def = define();
            use(def);
            await customRoutes(app, ctx);
            assert.ok(app.find('get', `/api/${def.model}s/myMethod`));
        });

        it('gives a clear error when http has no verb', { todo: 'BUG: http: {} crashes customRoutes with "reading toLowerCase" and stops all routes' }, async () => {
            use({ model: uniqueModel(), http: {}, broken() {} });
            await assert.rejects(customRoutes(app, ctx), /verb/);
        });

        it('does not create a route when http is missing', async () => {
            const def = define({ http: undefined });
            use(def);
            await customRoutes(app, ctx);
            assert.equal(app.routes.some(r => r.path.includes(def.model)), false);
        });

        it('uses the method name when http.path is missing', { todo: 'BUG: `+` runs before `??`, so the path ends with "undefined"' }, async () => {
            const def = define({ http: { verb: 'GET' } });
            use(def);
            await customRoutes(app, ctx);
            assert.ok(app.find('get', `/api/${def.model}s/my_method`));
        });

        it('calls the method with ctx and the params in accepts order', async () => {
            const def = define();
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            const query = { params: JSON.stringify({ name: 'bob', id: 1 }) };
            await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ query }), res);

            assert.equal(res.statusCode, 200);
            assert.deepEqual(res.body, { id: 1, name: 'bob' });
        });

        it('passes ctx with accessUser, exposer, req and res', async () => {
            let received;
            const def = define({
                myMethod: async ctx => {
                    received = ctx;
                    return {};
                },
            });
            use(def);
            await customRoutes(app, ctx);
            const req = createReq({ body: { id: 1 }, accessUser: { id: 3, role: 'admin' } });
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(req, res);

            assert.equal(received.accessUser.id, 3);
            assert.equal(received.req, req);
            assert.equal(received.res, res);
            assert.ok(received.exposer);
        });

        it('ctx.exposer gives access to ORM models and custom methods', async () => {
            const helper = define({ http: undefined, helper: async () => 'from helper', myMethod: undefined });
            delete helper.myMethod;
            use(helper);
            const def = define({
                myMethod: async ctx => ({
                    orm: await ctx.exposer.user.findMany({}),
                    custom: await ctx.exposer[helper.model].helper(),
                }),
            });
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ body: { id: 1 } }), res);

            assert.equal(res.body.orm.method, 'findMany');
            assert.equal(res.body.custom, 'from helper');
        });

        it('answers 400 when params do not match accepts', async () => {
            const def = define();
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ body: { name: 'no id' } }), res);

            assert.equal(res.statusCode, 400);
            assert.equal(res.body.name, 'BAD_REQUEST');
        });

        it('answers 500 when the response does not match returns', async () => {
            const def = define({ returns: { type: 'string' } });
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ body: { id: 1 } }), res);

            assert.equal(res.statusCode, 500);
        });

        it('answers with the UserError status and data', async () => {
            const def = define({
                myMethod: async () => {
                    throw new UserError('Name taken');
                },
            });
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ body: { id: 1 } }), res);

            assert.equal(res.statusCode, 400);
            assert.equal(res.body.notifyMessage, 'Name taken');
        });

        it('answers 401 when the role is not allowed', async () => {
            const def = define({ allow: ['admin'] });
            use(def);
            await customRoutes(app, ctx);
            const res = createRes();
            const req = createReq({ body: { id: 1 }, accessUser: { role: 'guest' } });
            await app.find('get', `/api/${def.model}s/myMethod`).fn(req, res);

            assert.equal(res.statusCode, 401);
        });
    });
});
