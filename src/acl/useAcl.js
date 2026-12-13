import buildDbAcl from './dbImport.js';

// Runs at build time, after every method and route is registered.
// aclType: 'fast' (code only), 'db' (DB on every request, see handler),
// 'fast&db' (DB once at start), 'cache' (DB at start + `acl.getAcls` to reload).
export default async ctx => {
    ctx.codeAcls = ctx.acl.snapshot();
    const { aclType } = ctx.config;
    if (['fast', 'db'].includes(aclType)) return;

    const reload = async () => ctx.acl.restore((await buildDbAcl(ctx)).snapshot());
    await reload();
    if (aclType != 'cache') return;

    ctx.registry.use({ model: 'acl', getAcls: reload });
};
