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

// Internal state of one instance. Every module receives it instead of reading globals.
export function createContext({ config, orm }) {
    const acl = createAcl(config);
    const registry = createRegistry(acl);
    const models = createModelProxy(orm, registry.list);
    return { config, orm, acl, registry, models, codeAcls: undefined };
}

export default function createExposer({ config, orm, http } = {}) {
    if (!orm) throw new Error('ExposerJS: createExposer needs `orm` (e.g. exporter(PrismaClient) from @exposerjs/orm-prisma)');
    if (!http) throw new Error('ExposerJS: createExposer needs `http`, an HTTP adapter (e.g. express() from @exposerjs/adapter-express)');

    const ctx = createContext({ config: deepFreeze(loadConfig(config)), orm });
    // TEMP: removed in phase 4. @exposerjs/orm-prisma user functions (signIn, signUp,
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
        // Mounts every route on the adapter and resolves with its native app. Calling it again returns the same result.
        // If it fails the app may be half mounted: create a new instance instead of retrying.
        build: () => building ??= build(),
        // Builds and starts the HTTP server once. Resolves with the server, rejects if it cannot listen.
        listen: () => listening ??= listen(),
    };

    async function listen() {
        await exposer.build();
        const { port } = ctx.config;
        const server = await http.listen(port);
        console.log(`Listening at port ${port}`.bgGreen);
        return server;
    }

    async function build() {
        const start = Date.now();
        if (ctx.config.autoImport) await autoImport(exposer, ctx.config.autoImport);

        useUser(ctx);
        await customRoutes(http, ctx);
        await modelsRoutes(http, ctx);
        await useAcl(ctx);
        await http.setNotFound(notFound);
        mounted = true;

        console.log(figlet.textSync('ExposerJS', {
            font: 'Small Slant',
            horizontalLayout: 'universal  smushing',
            verticalLayout: 'universal  smushing',
        }));
        console.log(`Deployed in ${Date.now() - start}ms ⚡`.bgCyan);
        return http.getApp();
    }

    return exposer;
}

function deepFreeze(value) {
    if (Object.prototype.toString.call(value) !== '[object Object]') return value;
    for (const key in value)
        deepFreeze(value[key]);
    return Object.freeze(value);
}
