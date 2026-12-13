import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { customRoutes } from '../../core/methods.js';
import UserError from '../../errors/userError.js';
import { createFakeHttp, createReq, createRes, createTestContext, silenceConsole } from '../helpers/fakes.js';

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
        app = createFakeHttp();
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

        it('passes ctx with accessUser, exposer, neutral req/res and raw', async () => {
            let received;
            const def = define({
                myMethod: async ctx => {
                    received = ctx;
                    return {};
                },
            });
            use(def);
            await customRoutes(app, ctx);
            const req = createReq({ url: '/x?a=1', body: { id: 1 }, headers: { 'x-a': '1' }, accessUser: { id: 3, role: 'admin' } });
            const res = createRes();
            await app.find('get', `/api/${def.model}s/myMethod`).fn(req, res);

            assert.equal(received.accessUser.id, 3);
            assert.deepEqual(received.req, { method: 'GET', url: '/x?a=1', params: {}, query: {}, body: { id: 1 }, headers: { 'x-a': '1' } });
            assert.ok(Object.isFrozen(received.req));
            assert.deepEqual(Object.keys(received.res).sort(), ['header', 'send', 'sent', 'status']);
            assert.equal(received.raw.req, req);
            assert.equal(received.raw.res, res);
            assert.ok(received.exposer);
        });

        describe('sending the response', () => {
            const call = async (myMethod, overrides) => {
                const def = define({ myMethod, ...overrides });
                use(def);
                await customRoutes(app, ctx);
                const res = createRes();
                await app.find('get', `/api/${def.model}s/myMethod`).fn(createReq({ body: { id: 1 } }), res);
                return res;
            };

            it('1. return value: the core sends it with ctx.res status and headers', async () => {
                const res = await call(async ctx => {
                    ctx.res.status(201).header('X-Id', '7');
                    return { ok: true };
                });
                assert.equal(res.statusCode, 201);
                assert.deepEqual(res.headers, { 'x-id': '7' });
                assert.deepEqual(res.body, { ok: true });
            });

            it('2. ctx.res.send(): the core sends that body, not the return value', async () => {
                const res = await call(async (ctx, id) => {
                    ctx.res.status(202).header('X-Id', String(id)).send({ sent: true });
                    assert.equal(ctx.res.sent, true);
                    return { ignored: true };
                });
                assert.equal(res.statusCode, 202);
                assert.deepEqual(res.headers, { 'x-id': '1' });
                assert.deepEqual(res.body, { sent: true });
            });

            it('2. ctx.res.send() body is validated against returns', async () => {
                const res = await call(async ctx => {
                    ctx.res.send('not an object');
                }, { returns: { type: 'object' } });
                assert.equal(res.statusCode, 500);
                assert.equal(res.body.name, 'INTERNAL_ERROR');
            });

            it('2. ctx.res.send() twice answers 500', async () => {
                const res = await call(async ctx => {
                    ctx.res.send({ a: 1 });
                    ctx.res.send({ b: 2 });
                });
                assert.equal(res.statusCode, 500);
            });

            it('3. native send through ctx.raw.res: the core sends nothing', async () => {
                const res = await call(async ctx => {
                    ctx.raw.res.status(299).send('native');
                }, { returns: { type: 'object' } });
                assert.equal(res.statusCode, 299);
                assert.equal(res.body, 'native');
            });

            it('3. native send that ends later (e.g. a file): the core does not send', async () => {
                let resolveLater;
                const later = new Promise(resolve => {
                    resolveLater = resolve;
                });
                const res = await call(async ctx => {
                    const native = ctx.raw.res;
                    setImmediate(() => {
                        native.send('file');
                        resolveLater();
                    });
                });
                assert.equal(res.headersSent, false);
                await later;
                assert.equal(res.body, 'file');
            });

            it('reading only ctx.raw.req still sends the return value', async () => {
                const res = await call(async ctx => ({ url: ctx.raw.req.url }));
                assert.deepEqual(res.body, { url: '/' });
            });

            it('an error after ctx.res.send() answers with the error', async () => {
                const res = await call(async ctx => {
                    ctx.res.send({ ok: true });
                    throw new UserError('Too late');
                });
                assert.equal(res.statusCode, 400);
                assert.equal(res.body.notifyMessage, 'Too late');
            });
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
