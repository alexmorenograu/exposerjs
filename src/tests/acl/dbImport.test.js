import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import modelsRoutes from '../../core/models.js';
import useAcl from '../../acl/useAcl.js';
import { createAclRow, createFakeHttp, createReq, createRes, createTestContext, silenceConsole } from '../helpers/fakes.js';

// aclType 'db': ACLs are read from the DB on every request (through the handler).
describe('acl/dbImport (aclType: db)', () => {
    let ctx;
    let app;
    let rows;
    const request = async role => {
        const res = createRes();
        await app.find('get', '/api/users').fn(createReq({ accessUser: role && { role } }), res);
        return res;
    };

    before(silenceConsole);
    beforeEach(async () => {
        rows = [];
        ctx = createTestContext({ config: { aclType: 'db' } });
        ctx.orm.getAcls.mock.mockImplementation(async () => rows);
        app = createFakeHttp();
        await modelsRoutes(app, ctx);
        await useAcl(ctx);
    });

    it('allows a request with an ACL from the DB', async () => {
        rows = [createAclRow('user', 'findMany', 'admin')];
        assert.equal((await request('admin')).statusCode, 200);
    });

    it('gives getAcls the model proxy as ctx.exposer on model routes', async () => {
        rows = [createAclRow('user', 'findMany', '$')];
        const res = await request();
        assert.equal(res.statusCode, 200);
        const [ormCtx, config] = ctx.orm.getAcls.mock.calls[0].arguments;
        assert.ok(ormCtx.exposer);
        assert.equal(ormCtx.exposer, ctx.models);
        assert.equal(config, ctx.config);
    });

    it('removes an ACL revoked in the DB', async () => {
        rows = [createAclRow('user', 'findMany', 'admin')];
        assert.equal((await request('admin')).statusCode, 200);
        rows = [];
        assert.equal((await request('admin')).statusCode, 401);
    });

    it('keeps the ACLs added in code', async () => {
        ctx.acl.addAcls(['user', 'findMany', 'editor']);
        await useAcl(ctx);
        rows = [createAclRow('user', 'findMany', 'admin')];
        assert.equal((await request('editor')).statusCode, 200);
        assert.equal((await request('admin')).statusCode, 200);
    });

    it('does not change ctx.acl', async () => {
        rows = [createAclRow('user', 'findMany', 'admin')];
        await request('admin');
        assert.equal(ctx.acl.snapshot().size, 0);
    });

    it('does not read the DB when aclVerify is false', async () => {
        ctx = createTestContext({ config: { aclType: 'db', aclVerify: false } });
        app = createFakeHttp();
        await modelsRoutes(app, ctx);
        await useAcl(ctx);
        assert.equal((await request()).statusCode, 200);
        assert.equal(ctx.orm.getAcls.mock.callCount(), 0);
    });
});
