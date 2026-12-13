import { describe, it, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import tokenVerification from '../../middleware/tokenVerification.js';
import { createFakeOrm, createRes, createTestContext, silenceConsole } from '../helpers/fakes.js';

const createReq = (url, { token, query = {} } = {}) => ({
    originalUrl: url,
    query: { ...query, token },
    header: () => undefined,
});

// Middleware of a fresh instance with a fake user.tokenVerify method.
function createMiddleware(config) {
    const ctx = createTestContext({ config, orm: createFakeOrm({ models: { user: {} } }) });
    ctx.registry.use({
        model: 'user',
        tokenVerify: async (innerCtx, token) => {
            if (token != 'good') throw new Error('bad token');
            return { id: 1, role: 'admin' };
        },
    });
    return tokenVerification(ctx);
}

describe('middleware/tokenVerification', () => {
    before(silenceConsole);

    it('skips everything when tokenVerify is false', async () => {
        const next = mock.fn();
        await createMiddleware({ tokenVerify: false })(createReq('/api/users'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });

    it('lets signIn and signUp pass without token', async () => {
        const middleware = createMiddleware();
        for (const url of ['/api/users/signIn', '/api/users/signUp?x=1']) {
            const next = mock.fn();
            await middleware(createReq(url), createRes(), next);
            assert.equal(next.mock.callCount(), 1, url);
        }
    });

    it('public routes follow config.prefix', { todo: 'BUG: "/api/users/signIn" is hardcoded' }, async () => {
        const next = mock.fn();
        await createMiddleware({ prefix: '/v2' })(createReq('/v2/users/signIn'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });

    it('answers 401 with an invalid token', async () => {
        const next = mock.fn();
        const res = createRes();
        await createMiddleware()(createReq('/api/users', { token: 'bad' }), res, next);
        assert.equal(res.statusCode, 401);
        assert.equal(next.mock.callCount(), 0);
    });

    it('sets req.accessUser with a valid token', async () => {
        const next = mock.fn();
        const req = createReq('/api/users', { token: 'good' });
        await createMiddleware()(req, createRes(), next);
        assert.deepEqual(req.accessUser, { id: 1, role: 'admin' });
        assert.equal(next.mock.callCount(), 1);
    });

    it('custom tokenVerify function calls next only once', { todo: 'BUG: next() is called by the custom function and again by the core' }, async () => {
        const next = mock.fn();
        await createMiddleware({ tokenVerify: (req, res, nextFn) => nextFn() })(createReq('/api/users'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });
});
