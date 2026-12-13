---
name: new-http-adapter
description: Create or finish an ExposerJS HTTP adapter (@exposerjs/adapter-<framework>) or work on integrating adapters into the core. Use for Express, Fastify, Hono, Elysia or new frameworks.
---
# HTTP adapter

1. Read `.claude/rules/adapter-contract.md` and `../exposerjs-adapter-express/index.js`
   (the only complete one; hono/fastify/elysia are stubs).
2. Implement `getApp, listen, addMiddleware, createRoute, stop`.
3. In `createRoute`, convert the native request into the core's normalized
   request (`params`, `query`, `body`, headers/`Authorization`) and map the core's
   response (`status`, body) back to the framework. Middleware (token
   verification) must be able to attach `accessUser` and short-circuit with 401.
4. Translate path syntax if the framework does not use `/:param`.
5. Framework goes in `peerDependencies`. No `console.log` debugging left behind.
6. Test: start the adapter with a mocked core, hit a GET with `:id`, a POST
   with body and a protected route without token.
7. Update docs and README "Supported Frameworks".
