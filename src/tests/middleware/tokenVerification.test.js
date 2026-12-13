import { describe, it, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import tokenVerification from '../../middleware/tokenVerification.js';
import { customRoutes, use } from '../../core/methods.js';
import { createFakeApp, createFakeOrm, createRes, loadConfig, silenceConsole } from '../helpers/fakes.js';

const createReq = (url, { token, query = {} } = {}) => ({
    originalUrl: url,
    query: { ...query, token },
    header: () => undefined,
});

describe('middleware/tokenVerification', () => {
    let tokenVerify;
    before(async () => {
        silenceConsole();
        loadConfig();
        global.ORM = createFakeOrm({ models: { user: {} } });
        tokenVerify = mock.fn(async (ctx, token) => {
            if (token != 'good') throw new Error('bad token');
            return { id: 1, role: 'admin' };
        });
        use({ model: 'user', tokenVerify: (...args) => tokenVerify(...args) });
        await customRoutes(createFakeApp()); // builds the `exposer` proxy
    });
    beforeEach(() => loadConfig());

    it('skips everything when tokenVerify is false', async () => {
        loadConfig({ tokenVerify: false });
        const next = mock.fn();
        await tokenVerification(createReq('/api/users'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });

    it('lets signIn and signUp pass without token', async () => {
        for (const url of ['/api/users/signIn', '/api/users/signUp?x=1']) {
            const next = mock.fn();
            await tokenVerification(createReq(url), createRes(), next);
            assert.equal(next.mock.callCount(), 1, url);
        }
    });

    it('public routes follow config.prefix', { todo: 'BUG: "/api/users/signIn" is hardcoded' }, async () => {
        loadConfig({ prefix: '/v2' });
        const next = mock.fn();
        await tokenVerification(createReq('/v2/users/signIn'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });

    it('answers 401 with an invalid token', async () => {
        const next = mock.fn();
        const res = createRes();
        await tokenVerification(createReq('/api/users', { token: 'bad' }), res, next);
        assert.equal(res.statusCode, 401);
        assert.equal(next.mock.callCount(), 0);
    });

    it('sets req.accessUser with a valid token', async () => {
        const next = mock.fn();
        const req = createReq('/api/users', { token: 'good' });
        await tokenVerification(req, createRes(), next);
        assert.deepEqual(req.accessUser, { id: 1, role: 'admin' });
        assert.equal(next.mock.callCount(), 1);
    });

    it('custom tokenVerify function calls next only once', { todo: 'BUG: next() is called by the custom function and again by the core' }, async () => {
        loadConfig({ tokenVerify: (req, res, next) => next() });
        const next = mock.fn();
        await tokenVerification(createReq('/api/users'), createRes(), next);
        assert.equal(next.mock.callCount(), 1);
    });
});
