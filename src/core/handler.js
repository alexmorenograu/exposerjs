import buildDbAcl from '../acl/dbImport.js';
import parametizer from '../util/parametizer.js';
import verifyToken from '../middleware/tokenVerification.js';

import INTERNAL_ERROR from '../errors/internalError.js';

// Shared route handler given to the HTTP adapter (see .claude/rules/adapter-contract.md).
// Token, ACL, params, then `fn(params, { accessUser, req, raw })`.
// Resolves with the reply `{ status, headers, body }`, or undefined when the
// response was sent through the native objects (`raw`).
export default (ctx, { model, method, schema, isModel, fn }) => async (request, raw) => {
    try {
        const req = Object.freeze({ ...request });
        const accessUser = await verifyToken(ctx, { model, method, req, raw });
        const { aclType, aclVerify } = ctx.config;
        const acl = aclType == 'db' && aclVerify ? await buildDbAcl(ctx) : ctx.acl;

        acl.check(model, method, accessUser?.role);
        const params = parametizer(req, schema, isModel);
        return await fn(params, { accessUser, req, raw });
    } catch (e) {
        console.log(e);
        return errorReply(e);
    }
};

export function errorReply(e) {
    if (e?.statusCode) return { status: e.statusCode, body: e };
    return { status: 500, body: INTERNAL_ERROR };
}
