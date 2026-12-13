import pluralize from 'pluralize';
import validator from '../util/validator.js';

import BAD_REQUEST from '../errors/badRequest.js';
import INTERNAL_ERROR from '../errors/internalError.js';
import handler from './handler.js';
import createResponse from './response.js';

const camelToSnakeCase = str => str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
const DEFINITION_KEYS = ['model', 'accepts', 'returns', 'http', 'allow'];

// Custom methods: list[model][methodName] = method definition.
export function createRegistry(acl) {
    const list = {};

    function use(method) {
        for (const prop in method) {
            if (DEFINITION_KEYS.includes(prop)) continue;

            if (method.allow) {
                for (const role of method.allow)
                    acl.addAcls([method.model, prop, role]);
            }

            list[method.model] = Object.assign({}, list[method.model], { [prop]: method });
        }
        return list;
    }

    return { list, use };
}

// `exposer` given to custom methods: exposer[model][method] → ORM method or custom method.
export function createModelProxy(orm, list) {
    return new Proxy({}, {
        get: (target, model) => new Proxy({}, {
            get: (target, property) => {
                if (orm.models?.[model]?.[property]) return orm.models[model][property];
                return list[model][property][property];
            },
        }),
    });
}

export async function customRoutes(http, ctx) {
    const { list } = ctx.registry;
    for (const model in list) {
        for (const method in list[model]) {
            const newMethod = list[model][method];

            if (!newMethod.http) continue;
            const path = ctx.config.prefix + '/' + pluralize(newMethod.model) + newMethod.http.path ?? camelToSnakeCase(method);

            await http.createRoute({
                verb: newMethod.http.verb.toLowerCase(),
                path,
                handler: handler(ctx, {
                    model: newMethod.model,
                    method,
                    schema: newMethod.accepts,
                    isModel: false,
                    fn: (params, request) => callMethod(ctx, newMethod, method, params, request),
                }),
            });
        }
    }
}

// Runs a custom method. The response is sent in one of three ways:
// 1. the method returns a value → the core sends it;
// 2. the method calls ctx.res.send(body) → the core sends that body, not the return value;
// 3. the method uses the native response (ctx.raw.res) and returns undefined →
//    the core sends nothing (the adapter also skips any reply once headers are sent).
// `returns` is validated in cases 1 and 2.
async function callMethod(ctx, definition, method, params, { accessUser, req, raw }) {
    validator(params, definition.accepts, BAD_REQUEST);
    const { res, toReply } = createResponse();
    let usedNativeRes = false;
    const nativeRaw = {
        req: raw?.req,
        get res() {
            usedNativeRes = true;
            return raw?.res;
        },
    };

    const value = await definition[method](
        { accessUser, exposer: ctx.models, req, res, raw: nativeRaw },
        ...Object.values(params),
    );
    if (!res.sent && usedNativeRes && value === undefined) return undefined;

    const reply = toReply(value);
    validator(reply.body, definition.returns, INTERNAL_ERROR);
    return reply;
}
