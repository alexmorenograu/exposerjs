import jwt from 'jsonwebtoken';
import signIn from './signIn.js';
import signUp from './signUp.js';

// Registers the user methods. Definitions are copied, never mutated.
export default ctx => {
    const methods = { signUp, signIn, tokenVerify: { model: 'user' } };
    for (const name in methods)
        ctx.registry.use({ ...methods[name], [name]: ctx.orm.user[name] });

    ctx.registry.use({
        model: 'user',
        tokenData: (_, token) => jwt.verify(token, ctx.config.tokenKey, { algorithm: 'HS256' }),
    });
};
