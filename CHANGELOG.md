# Change Log

```
v1.0.0 (in progress) New core, not backwards compatible
    ✅: Feat: no globals in the core (@exposerjs/orm-prisma auth still reads global.CONFIG until phase 4,
        so several instances in one process share the last config for signIn/signUp/tokenVerify)
    ✅: Feat: warning when tokenVerify is on and tokenKey is the default
    ✅: Feat: warning when use()/acl.* are called after build()
    ✅: Feat: HTTP adapter contract, Express moves to @exposerjs/adapter-express (core has no express/cors deps)
    ✅: Feat: custom methods get neutral ctx.req/ctx.res and native ctx.raw; ctx.res.send() or a native send
    ✅: Feat: contract test suite for HTTP adapters (exposerjs/contracts/http)
    🛠️: Fix: nested config keys dropped by shallow merge
    🛠️: Fix: aclType `db` crashed on model routes (no `exposer` given to getAcls)
    🛠️: Fix: aclType `db` never removed ACLs revoked in the DB
    🛠️: Fix: aclType `cache` registered `acl.getAcls` as a string, now it reloads the ACLs
    🛠️: Fix: `acl.addModel` mutated the given list
    🛠️: Fix: listen() rejects when the port is in use instead of crashing
    🛠️: Fix: signIn/signUp are public with any `prefix` (was hardcoded /api/users/...)
    🛠️: Fix: custom tokenVerify function no longer calls next() twice (new signature)
    ↗️: Migrate: from 0.2.X to 1.0.0
        ⚠️: exposer.run({ config, PrismaClient }) → createExposer({ config, orm: exporter(PrismaClient) }) + await exposer.listen()
        ⚠️: exposer.run({ app, ... }) (mount only) → createExposer({ http: express({ app }), ... }) + await exposer.build(); listen() always starts the server
        ⚠️: import { exposer, acl } → import { createExposer, UserError }; exposer.UserError → UserError
        ⚠️: acl.addModel/addAcls → exposer.acl.addModel/addAcls (per instance)
        ⚠️: autoImport files importing exposer → export default definition or export default exposer => {}
        ⚠️: autoImport errors were logged and ignored → build() fails with the file path
        ⚠️: config shallow merge → deep merge; `null` removes a key (a custom `verbs` no longer replaces the defaults)
        ⚠️: exposer config could be changed at runtime → exposer.config is frozen
        ⚠️: Node >= 18 → Node >= 22
        ⚠️: exposerjs-orm-prisma → @exposerjs/orm-prisma (official packages under the @exposerjs scope)
        ⚠️: Express built in → createExposer({ http: express() }) with @exposerjs/adapter-express; app → express({ app })
        ⚠️: Express 4 → Express 5 (custom http.path follows Express 5 path syntax; query strings are not parsed as nested objects)
        ⚠️: ctx.req/ctx.res were Express objects → neutral objects; Express ones in ctx.raw.req/ctx.raw.res
        ⚠️: tokenVerify function (req, res, next, exposer) → ({ req, raw, exposer }) => accessUser
        ⚠️: tokenVerify function is no longer called for user.signIn / user.signUp
        ⚠️: req.data (set by your own middleware) is no longer merged into the params → use a custom method with ctx.raw.req
        ⚠️: token check runs per ExposerJS route, not as global middleware (unknown paths → 404, not 401)
        ⚠️: deep imports of exposerjs files → only `exposerjs` and `exposerjs/contracts/http` (package exports)

v0.2.7 🌐: Web: New site
v0.2.6 ✅: Feat: Support yml file config
v0.2.5 🛠️: Fix: Parametizer
v0.2.4 
    🛠️: Fix: Models handled errors
    📦: Refactor: Models and Methods use handler
v0.2.3 📦 Refactor: autoImport use readdir instead of opendir (fix node v18)
v0.2.2 🛠️ Fix: autoImport
v0.2.1 🛠️ Fix: autoImport
v0.2.0 autoImport && run params
    ✅: Feat: AutoImport config
    ↗️: Migrate: from 0.1.X to 0.2.0
        ⚠️: exposer.run(PrismaInstance, app || null, config) → exposer.run({PrismaInstance, app, config})

v0.1.0 prepare for multiple orm version
    ✅: Feat: Create exposerjs-orm-prisma
    ✅: Feat: Prisma decoupling from the core
    ✅: Feat: Use exposerjs-orm-prisma by default
    ✅: Feat: Config.aclType ['fast', 'fast&db', 'cache', 'db']
    ✅: Fix: Parametizer
    ↗️: Migrate: from 0.0.X to 0.1.0
        ⚠️: exposer.run(app, PrismaInstance) → exposer.run(PrismaInstance, app | null)

v0.0.10
    ✅: Feat: Express cease to be mandatory parameter

v0.0.9
    ✅: Fix: package.json dependencies

v0.0.8
    ✅: Fix: role bugs

v0.0.7
    ✅: Fix: readme for npm

v0.0.6
    ✅: Fix: readme for npm

v0.0.5
🛠️: ACLs Validation
    ✅: FastACL

v0.0.4
🛠️: Add test environment
    ✅: Start local mariadb
    ✅: Add structure and fixtures
    ✅: Route models

v0.0.3
✅: Token Validation
    ✅: tokenVerify()
    ✅: middleware tokenVerify()
    ✅: signIn()
    ✅: singUp()

v0.0.2
✅: Route customs
    ✅: Validator Accepts(AJV)
    ✅: Validator Return(AJV)
    ✅: Parametizer
✅: Route models
    ✅: Primary key param
    ✅: Parametizer

v0.0.1
✅: Start proyect
```

# Next versions

```
v0.X.X
🛠️: Support Hooks

v0.X.X
🛠️: Add test environment
    🛠️: Token Validation
    🛠️: ACL Validation
    🛠️: ACL Types

v0.X.X
🛠️: Support TypeORM

v0.X.X
🛠️: Support Sequelize

```
