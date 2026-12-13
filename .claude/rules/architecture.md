# Architecture

ExposerJS is split into packages. The core (`exposerjs`, this repo) must not
know which HTTP framework or ORM is in use.

```
exposerjs (core)            → routing logic, ACL, params, validation, config
exposerjs-orm-<name>        → ORM integration (today: exposerjs-orm-prisma)
exposerjs-adapter-<name>    → HTTP framework adapter (express, fastify, hono, elysia)
exposerjs-init              → project scaffolding
exposerjs-doc               → VitePress docs site (exposerjs.alexmoreno.dev)
```

Sibling repos live next to this one in `~/Projects/` (adapters under `@exposerjs-adapter-*`).

## Rules
- New code in `src/` must not import `express`, `@prisma/client` or any other
  framework/ORM package. Talk to the ORM through `global.ORM` (the ORM contract)
  and to HTTP through the adapter contract.
- `index.js` still imports `express`, `cors` and `exposerjs-orm-prisma` directly.
  This is legacy coupling to remove, not a pattern to copy.
- A change that needs something new from the ORM or adapter must extend the
  contract (see `orm-contract.md` / `adapter-contract.md`) and be implemented in
  every existing integration, or be explicitly optional.
- Global state (`global.CONFIG`, `global.ORM`, module-level `list`, `aclList`) exists.
  Do not add new globals; prefer passing context.

## Direction (decided 2026-12)
1. Improve the core first. No new ORM/adapter integrations until the core is ready.
2. Plugin system: the core must be easy to extend. ORMs, HTTP adapters and
   features (auth, ACL, ...) should plug in through clear, tested contracts.
3. Express leaves the core and becomes `exposerjs-adapter-express`. The install
   CLI (`exposerjs-init`) asks which adapter to use, Express first "(default)".
4. Remove globals: move to an instance created by the user (e.g. `createExposer()`)
   that holds config, ORM, registry and plugins. Until then, do not add more globals.
5. Big changes: explain the design and get approval before coding (CLAUDE.md).
