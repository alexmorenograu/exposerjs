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
import { exporter } from 'exposerjs-orm-prisma'; // becomes `prisma(PrismaClient)` in phase 3
import { PrismaClient } from '@prisma/client';

const exposer = createExposer({ orm: exporter(PrismaClient), config: { tokenKey: process.env.EXPOSER_TOKEN_KEY } });
exposer.acl.addModel('post', [['findMany', '$']]);
exposer.use(myMethod);
await exposer.listen();
```

- Exports: only `createExposer` and `UserError`. `exposer.UserError` → `import { UserError }`.
- `acl` is no longer exported: use `exposer.acl.addModel()` / `exposer.acl.addAcls()`.
- `run({ app })` mounted routes on your app without listening. Now: `createExposer({ app, ... })`
  and `await exposer.build()` (returns the app). `listen()` always starts the server and
  resolves with the server.
- `createExposer` needs `orm`. The core no longer creates the Prisma client for you.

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

The core has no globals, but until phase 4 `exposerjs-orm-prisma` auth (signIn, signUp,
tokenVerify) reads the config of the last created instance.

### Node

Node >= 22.
