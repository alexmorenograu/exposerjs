# HTTP adapter contract

Adapters (`exposerjs-adapter-*`) export a default object:

```js
{
  getApp(),                          // native app instance
  listen(config, cb),                // start server on config.port, returns server
  addMiddleware(middleware),         // global middleware
  createRoute({ verb, path, fn }),   // verb: get|post|put|patch|delete
  stop(),                            // close server
}
```

- The core still uses Express directly (`app[verb](path, (req, res) => ...)`,
  `res.status().send()`, `req.params/query/body`). Integrating adapters requires
  a normalized request/response shape defined in the core; until that exists,
  do not make the core depend on an adapter's native req/res.
- Path params use the `/:param` syntax; adapters translate if their framework differs.
- Adapters declare their framework as a `peerDependency`, never a dependency.
