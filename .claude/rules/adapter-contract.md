# HTTP adapter contract

The core never touches a framework's `req`/`res`. Adapters (`@exposerjs/adapter-*`)
translate between their framework and neutral objects.

An adapter package exports a default factory `(options) => adapter`:

```js
{
  name,                              // e.g. 'express'
  getApp(),                          // native app instance
  createRoute({ verb, path, handler }),  // verb: get|post|put|patch|delete
  setNotFound(handler),              // requests that match no route
  listen(port),                      // Promise<native server>, rejects on error (EADDRINUSE)
  close(),                           // Promise, safe to call twice or before listen
}
```

## Handler

`handler(req, raw)` → `Promise<reply | undefined>`. The core builds the handlers.

- `req` (neutral request, built by the adapter):
  `{ method, url, params, query, body, headers }`. `url` includes the query string,
  `params` are strings, `body` is parsed JSON/urlencoded (`{}` when there is none), `headers` have lowercase names.
- `raw = { req, res }`: the native objects, passed through for custom methods (`ctx.raw`).
- `reply = { status, headers?, body? }`. The adapter sends it:
  `undefined` body → empty, string/Buffer → as is, anything else → JSON.
- `undefined` reply → the response was sent natively; the adapter sends nothing and
  does not end the response (a native send can finish later, e.g. a file).
- If the native response was already sent, the adapter ignores the reply.
- If the handler throws, the adapter answers 500 and keeps running.

## Rules
- Path params use the `/:param` syntax; adapters translate if their framework differs.
- Adapters declare their framework as a `peerDependency`, never a dependency.
- Every adapter runs the contract suite: `runHttpAdapterContractTests(createAdapter, { sendNative })`
  from `exposerjs/contracts/http` (`src/tests/contracts/http.js`).
- Up to date: `@exposerjs/adapter-express`. Fastify, Hono and Elysia still follow the old
  contract (`addMiddleware`, `createRoute({ fn })`): out of 1.0 scope.
