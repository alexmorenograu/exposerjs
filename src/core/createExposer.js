import 'colors';
import figlet from 'figlet';

import loadConfig from './config.js';
import modelsRoutes from './models.js';
import { createRegistry, createModelProxy, customRoutes } from './methods.js';
import createAcl from '../acl/aclVerification.js';
import useAcl from '../acl/useAcl.js';
import useUser from '../user/useUser.js';
import autoImport from '../util/autoImport.js';
import notFound from '../middleware/notFound.js';
import tokenVerification from '../middleware/tokenVerification.js';

// Internal state of one instance. Every module receives it instead of reading globals.
export function createContext({ config, orm }) {
    const acl = createAcl(config);
    const registry = createRegistry(acl);
    const models = createModelProxy(orm, registry.list);
    return { config, orm, acl, registry, models, codeAcls: undefined };
}

export default function createExposer({ config, orm, app } = {}) {
    if (!orm) throw new Error('ExposerJS: createExposer needs `orm` (e.g. exporter(PrismaClient) from exposerjs-orm-prisma)');

    const ctx = createContext({ config: loadConfig(config), orm });
    global.CONFIG = ctx.config; // TEMP: removed in phase 4 (exposerjs-orm-prisma user functions still read it)

    let building;
    const exposer = {
        config: ctx.config,
        use: definition => {
            ctx.registry.use(definition);
        },
        acl: {
            addAcls: ctx.acl.addAcls,
            addModel: ctx.acl.addModel,
        },
        // Mounts every route on the app. Safe to call more than once.
        build: () => building ??= build(),
        // Builds and starts the HTTP server. Resolves with the server.
        listen: async () => {
            const builtApp = await exposer.build();
            return new Promise(resolve => {
                const server = builtApp.listen(ctx.config.port, () => {
                    console.log(`Listening at port ${ctx.config.port}`.bgGreen);
                    resolve(server);
                });
            });
        },
    };

    async function build() {
        const start = Date.now();
        if (ctx.config.autoImport) await autoImport(exposer, ctx.config.autoImport);

        app ??= await createExpressApp();
        useUser(ctx);
        app.use(tokenVerification(ctx));
        await customRoutes(app, ctx);
        await modelsRoutes(app, ctx);
        await useAcl(ctx);
        app.use(notFound);

        console.log(figlet.textSync('ExposerJS', {
            font: 'Small Slant',
            horizontalLayout: 'universal  smushing',
            verticalLayout: 'universal  smushing',
        }));
        console.log(`Deployed in ${Date.now() - start}ms ⚡`.bgCyan);
        return app;
    }

    return exposer;
}

// TEMP: moves to exposerjs-adapter-express in phase 2.
async function createExpressApp() {
    const { default: express, json, urlencoded } = await import('express');
    const { default: cors } = await import('cors');
    const app = express();
    app.use(cors());
    app.use(json());
    app.use(urlencoded({ extended: true }));
    return app;
}
