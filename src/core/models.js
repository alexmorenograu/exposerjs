import pluralize from 'pluralize';
import handler from './handler.js';

// One route per model and per method in config.verbs.
export default async (app, ctx) => {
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

                await app[verb](path, async (req, res) => {
                    return await handler(ctx, req, res, {
                        model,
                        method,
                        schema,
                        isModel: true,
                        fn: async params => await orm.models[model][method](params),
                    });
                });
            }
        }
    }
};
