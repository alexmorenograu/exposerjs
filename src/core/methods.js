import pluralize from 'pluralize';
import validator from '../util/validator.js';

import BAD_REQUEST from '../errors/badRequest.js';
import INTERNAL_ERROR from '../errors/internalError.js';
import handler from './handler.js';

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

export async function customRoutes(app, ctx) {
    const { list } = ctx.registry;
    for (const model in list) {
        for (const method in list[model]) {
            const newMethod = list[model][method];

            if (!newMethod.http) continue;
            const path = ctx.config.prefix + '/' + pluralize(newMethod.model) + newMethod.http.path ?? camelToSnakeCase(method);

            await app[newMethod.http.verb.toLowerCase()](path, async (req, res) => {
                return await handler(ctx, req, res, {
                    model: newMethod.model,
                    method,
                    schema: newMethod.accepts,
                    isModel: false,
                    fn: async (params, accessUser) => {
                        validator(params, newMethod.accepts, BAD_REQUEST);
                        const response = await newMethod[method](
                            { accessUser, exposer: ctx.models, req, res },
                            ...Object.values(params),
                        );
                        validator(response, newMethod.returns, INTERNAL_ERROR);
                        return response;
                    },
                });
            });
        }
    }
}
