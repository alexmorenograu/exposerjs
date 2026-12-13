# Migrate from 0.2 to 1.0 (draft)

Draft for `../exposerjs-doc/guide/migrate-to-1-0.md` (written in phase 6).
Each phase adds its breaking changes here.

## Phase 1 — instance, config

### `exposer.run()` → `createExposer()`

Before:

```js
import { exposer, acl } from 'exposerjs';
import { PrismaClient } from '@prisma/client';

acl.addModel('post', [['findMany', '$']]);
exposer.use(myMethod);
exposer.run({ PrismaClient });
```

After:

```js
import { createExposer, UserError } from 'exposerjs';
import { exporter } from '@exposerjs/orm-prisma'; // becomes `prisma(PrismaClient)` in phase 3
import { PrismaClient } from '@prisma/client';

const exposer = createExposer({ orm: exporter(PrismaClient), config: { tokenKey: process.env.EXPOSER_TOKEN_KEY } });
exposer.acl.addModel('post', [['findMany', '$']]);
exposer.use(myMethod);
await exposer.listen();
```

- Exports: only `createExposer` and `UserError`. `exposer.UserError` → `import { UserError }`.
- `acl` is no longer exported: use `exposer.acl.addModel()` / `exposer.acl.addAcls()`.
- `run({ app })` mounted routes on your app without listening. Now:
  `createExposer({ http: express({ app }), ... })` (see phase 2) and `await exposer.build()` (returns the app). `listen()` always starts the server and
  resolves with the server.
- `createExposer` needs `orm`. The core no longer creates the Prisma client for you.

### Package names

Official packages moved to the `@exposerjs` npm scope:

| Before | After |
|---|---|
| `exposerjs-orm-prisma` | `@exposerjs/orm-prisma` |
| (Express inside the core) | `@exposerjs/adapter-express` |
| `exposerjs-init` | `npm create exposerjs` (`create-exposerjs`) |

`exposerjs` keeps its name.

### autoImport files

Files can no longer import a global `exposer`. The default export must be:

```js
// a method definition → registered with exposer.use()
export default { model: 'post', accepts, returns, http, allow, myMethod };

// or a function → called with the instance
export default exposer => {
    exposer.acl.addModel('post', [['findMany', '$']]);
};
```

- Errors in autoImport files are no longer only logged: `build()`/`listen()` fail with
  the file path. A missing `paths` or folder also fails.
- `use()` and `acl.*` must be called before `build()`. After it they print a warning:
  routes are not created and `aclType` `db`/`cache` reloads ignore them.

### Config

- Order: core defaults < `exposerjs/config.yml` < `createExposer({ config })`.
- Inline config is no longer deprecated (no warning).
- **Deep merge.** Nested objects are merged with the defaults; before, a nested
  object replaced the whole default. Arrays are still replaced.
- **Important for `verbs`:** before, a custom `verbs` object replaced the defaults, so
  you could expose only some methods. Now it is merged, so default methods stay
  exposed. To remove one, set it to `null`:

  ```yml
  verbs:
    get:
      count: null
    delete: null
  ```
- `exposer.config` is read-only (frozen). Pass every option to `createExposer`.
- Warning at start if `tokenVerify` is on and `tokenKey` is the default `"EXPOSER_TOKEN_KEY"`.

### ACL types

- `aclType: db`: ACLs revoked in the DB are now removed (before they stayed until restart).
- `aclType: cache`: `ctx.exposer.acl.getAcls()` now reloads the ACLs from the DB.
  (It is a method, not an HTTP route: the old docs said "routes to get the acls again".)
- `aclType: db` with `aclVerify: false` no longer reads the DB on every request.

### Several instances

The core has no globals, but until phase 4 `@exposerjs/orm-prisma` auth (signIn, signUp,
tokenVerify) reads the config of the last created instance.

### Node

Node >= 22.

## Phase 2 — HTTP adapter

### Express is a separate package

```bash
npm i @exposerjs/adapter-express express
```

```js
import express from '@exposerjs/adapter-express';

const exposer = createExposer({ http: express(), orm, config });
```

- `createExposer` needs `http`. The core no longer depends on `express` or `cors`.
- `express()` creates an app with `cors()` (`express({ cors: false })` to skip it,
  `express({ cors: options })` to configure it).
- Your own app: `express({ app })`. ExposerJS mounts a router on it (it parses JSON and
  urlencoded bodies only for its routes) and does not add `cors`.
- Order matters: ExposerJS answers 404 for every path that reaches its router and matches
  no ExposerJS route. Add your own routes and middleware to `app` **before** `express({ app })`;
  routes added after it are never reached.

```js
const app = expressLib();
app.get('/health', (req, res) => res.send('ok')); // before
const exposer = createExposer({ http: express({ app }), orm, config });
```
- `await exposer.build()` resolves with the native Express app.
- The adapter needs **Express 5** (`express@^5`). If you pass your own app or use
  `ctx.raw`, read the [Express 5 migration guide](https://expressjs.com/en/guide/migrating-5.html). For ExposerJS:
  - custom `http.path` uses the Express 5 syntax: optional params `/:id?` → `{/:id}`,
    wildcards need a name (`/*path`);
  - query strings are not parsed as nested objects (`?a[b]=1` → `{ 'a[b]': '1' }`).
    `?params=<JSON>` and `?token=` work as before.

### `ctx.req` and `ctx.res` in custom methods

They are no longer Express objects:

- `ctx.req`: read only `{ method, url, params, query, body, headers }` (lowercase header names).
- `ctx.res`: `status(code)`, `header(name, value)`, `send(body)`, `sent`.
- `ctx.raw.req` / `ctx.raw.res`: the Express objects. Not portable to other adapters.

Three ways to answer:

```js
hello: async ctx => ({ ok: true }),                    // 1. return a value (as before)

created: async (ctx, id) => {                          // 2. send it yourself
    ctx.res.status(201).header('X-Id', id).send({ ok: true });
},

file: async (ctx, id) => {                             // 3. native Express (not portable)
    ctx.raw.res.download(`/files/${id}.pdf`);
},
```

- `returns` is validated in 1 and 2, not in 3.
- In 2 the return value is ignored. `send()` twice → 500. A throw after `send()`
  answers with the error (nothing is written until the method ends).
- In 3 the method must use `ctx.raw.res` and return `undefined`; then the core sends
  nothing. If you return a value, the core sends it (unless Express already sent).

Before: `ctx.res.status(201).send(x)` (Express). After: the same code works with the
neutral `ctx.res`. Other Express methods (`download`, `sendFile`, `redirect`, `cookie`, ...)
→ `ctx.raw.res`.

### `tokenVerify` as a function

Before: Express middleware `tokenVerify(req, res, next, exposer)`, and the core also
called `next()` (twice). After:

```js
tokenVerify: async ({ req, raw, exposer }) => {
    // return the user (accessUser), or undefined for no user; throw to answer 401
},
```

- It is not called for `user.signIn` / `user.signUp`.
- The token check runs inside ExposerJS routes, not as a global middleware.
  Unknown paths answer 404 (before, 401 without a valid token).
- Public signIn/signUp work with any `prefix` (before only `/api`).

### `req.data` is no longer read

In 0.2 a middleware could set `req.data` and the values were merged into the params of
every route. The core no longer reads it (routes get only query `params`, body and path
params). Move that logic into a custom method and read `ctx.raw.req` there.

### Imports

`package.json` has `exports`: only `exposerjs` and `exposerjs/contracts/http` can be imported.
