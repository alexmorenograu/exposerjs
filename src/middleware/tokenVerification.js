import UNAUTHORIZED from '../errors/unauthorized.js';

// Routes that never need a token.
const PUBLIC_METHODS = { user: ['signIn', 'signUp'] };

// Resolves with the user of the request (`accessUser`) or throws UNAUTHORIZED.
// config.tokenVerify: false (no token), true (`user.tokenVerify` of the ORM) or
// a function `({ req, raw, exposer }) => accessUser` (throw to answer 401).
export default async (ctx, { model, method, req, raw }) => {
    const { tokenVerify } = ctx.config;
    if (!tokenVerify || PUBLIC_METHODS[model]?.includes(method)) return undefined;

    try {
        if (typeof tokenVerify == 'function')
            return await tokenVerify({ req, raw, exposer: ctx.models });

        const token = req.query?.token ?? req.headers?.authorization;
        return await ctx.models.user.tokenVerify({ exposer: ctx.models }, token);
    } catch (e) {
        console.log(e, UNAUTHORIZED);
        throw UNAUTHORIZED;
    }
};
