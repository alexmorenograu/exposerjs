import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import useAcl from '../../acl/useAcl.js';
import { createAclRow, createTestContext, silenceConsole } from '../helpers/fakes.js';

function setup(aclType, rows) {
    const ctx = createTestContext({ config: { aclType } });
    ctx.orm.getAcls.mock.mockImplementation(async () => rows);
    ctx.acl.addAcls(['post', 'findMany', '$']);
    return ctx;
}

describe('acl/useAcl', () => {
    before(silenceConsole);

    it('saves the code ACLs in ctx.codeAcls', async () => {
        const ctx = setup('fast', []);
        await useAcl(ctx);
        assert.deepEqual([...ctx.codeAcls.get('post').get('findMany')], ['$']);
    });

    for (const aclType of ['fast', 'db']) {
        it(`"${aclType}" does not read the DB at start`, async () => {
            const ctx = setup(aclType, []);
            await useAcl(ctx);
            assert.equal(ctx.orm.getAcls.mock.callCount(), 0);
        });
    }

    it('"fast&db" loads the DB ACLs at start and keeps the code ACLs', async () => {
        const ctx = setup('fast&db', [createAclRow('user', 'findMany', 'admin')]);
        await useAcl(ctx);
        assert.doesNotThrow(() => ctx.acl.check('user', 'findMany', 'admin'));
        assert.doesNotThrow(() => ctx.acl.check('post', 'findMany'));
        assert.equal(ctx.registry.list.acl, undefined);
    });

    it('"cache" registers acl.getAcls as a function', async () => {
        const ctx = setup('cache', []);
        await useAcl(ctx);
        assert.equal(typeof ctx.models.acl.getAcls, 'function');
    });

    it('"cache": acl.getAcls reloads the DB ACLs and drops revoked ones', async () => {
        const rows = [createAclRow('user', 'findMany', 'admin')];
        const ctx = setup('cache', rows);
        await useAcl(ctx);
        assert.doesNotThrow(() => ctx.acl.check('user', 'findMany', 'admin'));

        rows.splice(0, 1, createAclRow('user', 'create', 'admin'));
        await ctx.models.acl.getAcls();
        assert.throws(() => ctx.acl.check('user', 'findMany', 'admin'), { statusCode: 401 });
        assert.doesNotThrow(() => ctx.acl.check('user', 'create', 'admin'));
        assert.doesNotThrow(() => ctx.acl.check('post', 'findMany'));
    });
});
