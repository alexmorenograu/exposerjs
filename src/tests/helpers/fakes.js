// Test doubles shared by all unit tests.
// They follow the ORM and HTTP contracts, so no database or real framework is needed.
import { mock } from 'node:test';
import setConfig from '../../core/getConfig.js';

export const VERBS = ['get', 'post', 'put', 'patch', 'delete'];

// Fake HTTP app: records every route so tests can find and call its handler.
export function createFakeApp() {
    const routes = [];
    const app = { routes };
    for (const verb of VERBS)
        app[verb] = mock.fn((path, fn) => routes.push({ verb, path, fn }));

    app.find = (verb, path) => routes.find(r => r.verb == verb && r.path == path);
    return app;
}

// Fake ORM following the ORM contract (see .claude/rules/orm-contract.md).
export function createFakeOrm({ runtimeModels, models } = {}) {
    runtimeModels ??= {
        user: { fields: [{ name: 'id', type: 'Int', isId: true }, { name: 'name', type: 'String', isId: false }] },
    };

    if (!models) {
        models = {};
        for (const model in runtimeModels)
            models[model] = new Proxy({}, {
                get: (target, method) => target[method] ??= mock.fn(async params => ({ model, method, params })),
            });
    }

    return {
        models,
        runtimeModels,
        schematizer: fields => ({
            type: 'object',
            properties: Object.fromEntries(fields.map(f => [f.name, { type: f.type == 'Int' ? 'integer' : 'string' }])),
            required: fields.map(f => f.name),
        }),
        getAcls: mock.fn(async () => []),
        user: { signIn: mock.fn(), signUp: mock.fn(), tokenVerify: mock.fn() },
    };
}

// Fake request with the Express-like shape the core reads today.
export function createReq({ params = {}, query = {}, body = {}, accessUser } = {}) {
    return { params, query, body, accessUser };
}

// Fake response: stores status and body.
export function createRes() {
    return {
        statusCode: 200,
        body: undefined,
        status(code) {
            this.statusCode = code;
            return this;
        },
        send(body) {
            this.body = body;
            return this;
        },
    };
}

// Load default config.yml (plus overrides) into global.CONFIG.
export function loadConfig(overrides) {
    setConfig();
    Object.assign(global.CONFIG, overrides);
    return global.CONFIG;
}

// Silence console.log/warn inside a test file (the core logs errors).
export function silenceConsole() {
    mock.method(console, 'log', () => {});
    mock.method(console, 'warn', () => {});
}
