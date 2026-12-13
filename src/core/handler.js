import buildDbAcl from '../acl/dbImport.js';
import parametizer from '../util/parametizer.js';

import INTERNAL_ERROR from '../errors/internalError.js';

// Shared route handler: ACL check, params, call `fn`, map errors to the response.
export default async (ctx, req, res, { model, method, schema, isModel, fn }) => {
    try {
        const accessUser = req?.accessUser;
        const { aclType, aclVerify } = ctx.config;
        const acl = aclType == 'db' && aclVerify ? await buildDbAcl(ctx) : ctx.acl;

        acl.check(model, method, accessUser?.role);
        const params = parametizer(req, schema, isModel);
        const response = await fn(params, accessUser);

        return res.send(response);
    } catch (e) {
        console.log(e);
        if (e.statusCode)
            return res.status(e.statusCode).send(e);
        return res.status(500).send(INTERNAL_ERROR);
    }
};
