import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import useUser from '../../user/useUser.js';
import signIn from '../../user/signIn.js';
import { createTestContext } from '../helpers/fakes.js';

describe('user/useUser', () => {
    it('registers signIn, signUp, tokenVerify and tokenData from the ORM', () => {
        const ctx = createTestContext();
        useUser(ctx);
        const { user } = ctx.registry.list;
        assert.deepEqual(Object.keys(user).sort(), ['signIn', 'signUp', 'tokenData', 'tokenVerify']);
        assert.equal(user.signIn.signIn, ctx.orm.user.signIn);
        assert.equal(user.signIn.http.path, '/signIn');
    });

    it('does not mutate the shared method definitions', () => {
        useUser(createTestContext());
        assert.equal('signIn' in signIn, false);
    });

    it('two instances keep their own ORM functions', () => {
        const a = createTestContext();
        const b = createTestContext();
        useUser(a);
        useUser(b);
        assert.equal(a.registry.list.user.signIn.signIn, a.orm.user.signIn);
        assert.equal(b.registry.list.user.signIn.signIn, b.orm.user.signIn);
    });

    it('signIn and signUp are public ("$")', () => {
        const ctx = createTestContext();
        useUser(ctx);
        assert.doesNotThrow(() => ctx.acl.check('user', 'signIn'));
        assert.doesNotThrow(() => ctx.acl.check('user', 'signUp'));
    });

    it('tokenData verifies with the instance tokenKey', () => {
        const ctx = createTestContext({ config: { tokenKey: 'my-key' } });
        useUser(ctx);
        const { tokenData } = ctx.registry.list.user.tokenData;
        assert.equal(tokenData({}, jwt.sign({ id: 1 }, 'my-key')).id, 1);
        assert.throws(() => tokenData({}, jwt.sign({ id: 1 }, 'other')));
    });
});
