# Public API and compatibility

Public surface (breaking it needs discussion and a migration note):
- Exports: `createExposer`, `UserError` (since 1.0; 0.2 had `exposer.run/use/UserError`, `acl`)
- `createExposer({ config, orm, http })` → `{ config, use, acl: { addModel, addAcls }, build, listen }`
- Custom method definition shape: `{ model, accepts, returns, http: { path, verb }, allow, [name]: fn }`
- Custom method signature: `fn(ctx, ...paramValues)` with `ctx = { accessUser, exposer, req, res, raw }`
  (`req` neutral and read only, `res` neutral `status/header/send`, `raw` native, not portable)
- Custom `tokenVerify` function: `({ req, raw, exposer }) => accessUser` (throw → 401)
- HTTP adapter contract and `exposerjs/contracts/http` (see `adapter-contract.md`)
- `config.yml` keys and the `exposerjs/config.yml` lookup path
- Generated routes: `<prefix>/<pluralized model><verb path>`
- Error response shape: `{ name, notifyMessage, statusCode, type, icon }`

## Versioning
- Current: `0.2.8`. Next: `1.0.0` = new core, **not backwards compatible**.
- 1.0.0 scope: new core (no globals, plugin-ready, Express and Prisma outside the
  core as packages), fix known bugs. **No new features.** Supported: Express + Prisma only.
- During 1.0.0 work, breaking changes are allowed without deprecation warnings,
  but every one must be listed in `CHANGELOG.md` and in the migration guide
  `../exposerjs-doc/guide/migrate-to-1-0.md`.
- After 1.0.0: semver. Breaking change → major. Deprecate (with `console.warn`)
  before removing.
