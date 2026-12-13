import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import verifyToken from '../../middleware/tokenVerification.js';
import { createFakeOrm, createTestContext, silenceConsole } from '../helpers/fakes.js';

const createReq = ({ token, headers = {} } = {}) => ({ query: token ? { token } : {}, headers });

// verifyToken of a fresh instance with a fake user.tokenVerify method.
function createVerify(config) {
    const ctx = createTestContext({ config: { tokenVerify: true, ...config }, orm: createFakeOrm({ models: { user: {} } }) });
    ctx.registry.use({
        model: 'user',
        tokenVerify: async (innerCtx, token) => {
            if (token != 'good') throw new Error('bad token');
            return { id: 1, role: 'admin' };
        },
    });
    return ({ model = 'post', method = 'findMany', req = createReq(), raw } = {}) =>
        verifyToken(ctx, { model, method, req, raw });
}

describe('middleware/tokenVerification', () => {
    before(silenceConsole);

    it('gives no user when tokenVerify is false', async () => {
        assert.equal(await createVerify({ tokenVerify: false })(), undefined);
    });

    it('lets signIn and signUp pass without token', async () => {
        const verify = createVerify();
        for (const method of ['signIn', 'signUp'])
            assert.equal(await verify({ model: 'user', method }), undefined, method);
    });

    it('public routes follow config.prefix', async () => {
        // Public routes are found by model and method, not by URL: any prefix works.
        const verify = createVerify({ prefix: '/v2' });
        assert.equal(await verify({ model: 'user', method: 'signIn', req: { url: '/v2/users/signIn', query: {}, headers: {} } }), undefined);
    });

    it('throws 401 with an invalid or missing token', async () => {
        const verify = createVerify();
        await assert.rejects(verify({ req: createReq({ token: 'bad' }) }), { statusCode: 401, name: 'UNAUTHORIZED' });
        await assert.rejects(verify(), { statusCode: 401 });
    });

    it('returns the user with a valid token in ?token=', async () => {
        assert.deepEqual(await createVerify()({ req: createReq({ token: 'good' }) }), { id: 1, role: 'admin' });
    });

    it('reads the token from the Authorization header', async () => {
        const req = createReq({ headers: { authorization: 'good' } });
        assert.deepEqual(await createVerify()({ req }), { id: 1, role: 'admin' });
    });

    it('custom tokenVerify function receives { req, raw, exposer } and returns the user', async () => {
        let received;
        const verify = createVerify({
            tokenVerify: async innerCtx => {
                received = innerCtx;
                return { role: 'custom' };
            },
        });
        const req = createReq();
        const raw = { req: {}, res: {} };
        assert.deepEqual(await verify({ req, raw }), { role: 'custom' });
        assert.equal(received.req, req);
        assert.equal(received.raw, raw);
        assert.ok(received.exposer);
    });

    it('custom tokenVerify function that throws gives 401', async () => {
        const verify = createVerify({
            tokenVerify: () => {
                throw new Error('no');
            },
        });
        await assert.rejects(verify(), { statusCode: 401 });
    });
});
