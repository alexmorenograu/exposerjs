import pluralize from 'pluralize';
import handler from './handler.js';

// One route per model and per method in config.verbs.
export default async (http, ctx) => {
    const { verbs, prefix } = ctx.config;
    const { orm } = ctx;

    for (const model in orm.runtimeModels) {
        for (const verb in verbs) {
            for (const method in verbs[verb]) {
                let path = `${prefix}/${pluralize(model)}${verbs[verb][method]}`;
                let schema;
                if (path.includes(':id')) {
                    const primaryKeys = orm.runtimeModels[model].fields.filter(field => field.isId);
                    const pkNames = primaryKeys.map(ids => ids.name);
                    schema = orm.schematizer(primaryKeys);
                    path = path.replace(':id', `:${pkNames.join('/:')}`);
                }

                await http.createRoute({
                    verb,
                    path,
                    handler: handler(ctx, {
                        model,
                        method,
                        schema,
                        isModel: true,
                        fn: async params => ({ status: 200, body: await orm.models[model][method](params) }),
                    }),
                });
            }
        }
    }
};
