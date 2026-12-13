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

    const ctx = createContext({ config: deepFreeze(loadConfig(config)), orm });
    // TEMP: removed in phase 4. exposerjs-orm-prisma user functions (signIn, signUp,
    // tokenVerify) still read it, so with several instances they use the last one's config.
    global.CONFIG = ctx.config;

    let building;
    let listening;
    let mounted = false;
    const warnIfBuilt = name => {
        if (mounted) console.warn(`ExposerJS: ${name}() after build() does not create routes and is ignored by aclType "db"/"cache" reloads. Call it before build().`);
    };

    const exposer = {
        // Read-only (frozen).
        config: ctx.config,
        use: definition => {
            warnIfBuilt('use');
            ctx.registry.use(definition);
        },
        acl: {
            addAcls: acls => {
                warnIfBuilt('acl.addAcls');
                ctx.acl.addAcls(acls);
            },
            addModel: (model, acls) => {
                warnIfBuilt('acl.addModel');
                ctx.acl.addModel(model, acls);
            },
        },
        // Mounts every route on the app and resolves with it. Calling it again returns the same result.
        // If it fails the app may be half mounted: create a new instance instead of retrying.
        build: () => building ??= build(),
        // Builds and starts the HTTP server once. Resolves with the server, rejects if it cannot listen.
        listen: () => listening ??= listen(),
    };

    async function listen() {
        const builtApp = await exposer.build();
        const { port } = ctx.config;
        return new Promise((resolve, reject) => {
            const server = builtApp.listen(port, err => {
                if (err) return reject(err); // Express 5 passes listen errors to the callback
                console.log(`Listening at port ${port}`.bgGreen);
                resolve(server);
            });
            server?.once?.('error', reject);
        });
    }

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
        mounted = true;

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

function deepFreeze(value) {
    if (Object.prototype.toString.call(value) !== '[object Object]') return value;
    for (const key in value)
        deepFreeze(value[key]);
    return Object.freeze(value);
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
