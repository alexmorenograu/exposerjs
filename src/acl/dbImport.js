import createAcl from './aclVerification.js';

// New ACL with the code ACLs (ctx.codeAcls) plus the rows from the DB.
// It never touches ctx.acl, so concurrent requests do not see a half-loaded list.
export default async function buildDbAcl(ctx) {
    const { aclModel, roleModel } = ctx.config;
    const acl = createAcl(ctx.config);
    acl.restore(ctx.codeAcls);

    const rows = await ctx.orm.getAcls({ exposer: ctx.models }, ctx.config);
    for (const row of rows) {
        acl.addAcls({
            model: row[aclModel.model],
            name: row[aclModel.name],
            role: row[roleModel.tableName][roleModel.name],
        });
    }
    return acl;
}
