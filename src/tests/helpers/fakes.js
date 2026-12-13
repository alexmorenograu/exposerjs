// Test doubles shared by all unit tests.
// They follow the ORM and HTTP contracts, so no database or real framework is needed.
import { mock } from 'node:test';
import loadConfig from '../../core/config.js';
import { createContext } from '../../core/createExposer.js';

export const VERBS = ['get', 'post', 'put', 'patch', 'delete'];

// Fake HTTP adapter following the adapter contract (see .claude/rules/adapter-contract.md).
// Records every route. `find(verb, path).fn(req, res)` calls the core handler like a real
// adapter: fake native req/res in (createReq/createRes), reply written to `res`.
export function createFakeHttp() {
    const routes = [];
    const app = { name: 'fake native app' };
    const http = {
        routes,
        notFound: undefined,
        getApp: () => app,
        createRoute: mock.fn(({ verb, path, handler }) =>
            routes.push({ verb, path, handler, fn: (req, res) => runHandler(handler, req, res) })),
        setNotFound: mock.fn(handler => {
            http.notFound = { handler, fn: (req, res) => runHandler(handler, req, res) };
        }),
        listen: mock.fn(async port => ({ port })),
        close: mock.fn(async () => {}),
        find: (verb, path) => routes.find(r => r.verb == verb && r.path == path),
    };
    return http;
}

// What an adapter does on each request.
async function runHandler(handler, req, res) {
    const { method, url, params, query, body, headers } = req;
    const reply = await handler({ method, url, params, query, body, headers }, { req, res });
    if (!reply || res.headersSent) return;
    res.status(reply.status).set(reply.headers ?? {}).send(reply.body);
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

// Fake native request. Its fields are the neutral request; `accessUser` is read by the
// default test tokenVerify (see createTestContext).
export function createReq({ method = 'GET', url = '/', params = {}, query = {}, body = {}, headers = {}, accessUser } = {}) {
    return { method, url, params, query, body, headers, accessUser };
}

// Fake native response: stores status, headers and body. `headersSent` after send().
export function createRes() {
    return {
        statusCode: 200,
        headers: {},
        body: undefined,
        headersSent: false,
        status(code) {
            this.statusCode = code;
            return this;
        },
        set(headers) {
            Object.assign(this.headers, headers);
            return this;
        },
        send(body) {
            if (this.headersSent) throw new Error('fake res: already sent');
            this.headersSent = true;
            this.body = body;
            return this;
        },
    };
}

// Default tokenVerify of the tests: the user is `accessUser` of the fake native request.
export const testTokenVerify = ({ raw }) => raw?.req?.accessUser;

// Fresh instance context (config, orm, acl, registry, models) with no shared state.
// Reads only the core config.yml: the cwd has no exposerjs/config.yml.
export function createTestContext({ config, orm } = {}) {
    return createContext({
        config: loadConfig({ tokenKey: 'test-key', tokenVerify: testTokenVerify, ...config }, { cwd: import.meta.dirname ?? '.' }),
        orm: orm ?? createFakeOrm(),
    });
}

// Silence console.log/warn inside a test file (the core logs errors).
export function silenceConsole() {
    mock.method(console, 'log', () => {});
    mock.method(console, 'warn', () => {});
}

// ACL row as the ORM getAcls returns it, with the default aclModel/roleModel config.
export function createAclRow(model, name, role) {
    return { model, name, role: { name: role } };
}
