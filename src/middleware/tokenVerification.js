import UNAUTHORIZED from '../errors/unauthorized.js';

// Returns the middleware that sets req.accessUser from the token.
export default ctx => async (req, res, next) => {
    const { tokenVerify } = ctx.config;
    if (!tokenVerify) return next();
    if (typeof tokenVerify == 'function') {
        tokenVerify(req, res, next, ctx.models);
        return next();
    }
    if (['/api/users/signIn', '/api/users/signUp'].includes(req.originalUrl.split('?')[0])) return next();
    const token = req?.query?.token ?? req.header('Authorization');

    try {
        req.accessUser = await ctx.models.user.tokenVerify({ exposer: ctx.models }, token);
    } catch (e) {
        console.log(e, UNAUTHORIZED);
        return res.status(UNAUTHORIZED.statusCode).send(UNAUTHORIZED);
    }

    next();
};
