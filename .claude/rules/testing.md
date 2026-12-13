# Testing

Testing is a core requirement of ExposerJS, not optional. The goal: any plugin,
ORM integration or HTTP adapter can be checked automatically against the core.

## Must
- Every new feature ships with tests. Every bug fix ships with a regression test.
- A change is not done until `npm test` passes. Report the real output.
- Never delete or weaken a test to make it pass. If behavior changes on purpose,
  update the test and explain why.
- Every contract (ORM, HTTP adapter, plugin) must have a reusable contract test
  suite that any implementation can run (see "Contract tests").

## Tools
- Runner: built-in `node:test` + `node:assert/strict`. No Jest, Mocha or Vitest.
- `npm test` → `node --test` (finds every `*.test.js`, each file in its own process).
- `npm run test:watch`, `npm run test:coverage`.
- Run one file: `node --test src/tests/core/models.test.js`.

## Layout
- Unit tests: `src/tests/<same folder as source>/<file>.test.js`
  (e.g. `src/core/models.js` → `src/tests/core/models.test.js`).
- Shared fakes: `src/tests/helpers/fakes.js` (`createTestContext`, `createFakeHttp`,
  `createFakeOrm`, `createReq`, `createRes`, `createAclRow`, `silenceConsole`). Reuse and extend them;
  do not create new ad-hoc fakes in each file.
- Helper files must NOT end in `.test.js`.

## Unit tests
- No database, no network, no real framework. Use the fakes.
- Test through the handler: take the route from `createFakeHttp().find(verb, path)`
  and call `route.fn(req, res)` (the fake adapter runs the core handler and writes the
  reply to the fake res). Assert on `res.statusCode` and `res.body`.
- `createTestContext` uses `tokenVerify: testTokenVerify`: the user is `createReq({ accessUser })`.
- Cover for each route type: success, 400 (validation), 401 (ACL/token),
  `UserError`, 500 (unexpected error).
- No module state: create a fresh `ctx = createTestContext({ config, orm })` in
  `beforeEach` and pass it to the code under test (`modelsRoutes(app, ctx)`,
  `customRoutes(app, ctx)`, `ctx.registry.use(...)`, `ctx.acl.addAcls(...)`).

## Known bugs
- A known bug that is not fixed yet is written as a test with `{ todo: 'BUG: ...' }`.
  It runs and shows in the report but does not fail the suite.
- When you fix the bug, remove the `todo` option so the test protects the fix.

## Contract tests
- Each contract exports a suite from `src/tests/contracts/` (not `*.test.js`), published
  through `package.json` `exports`, so integration packages run the same checks.
- HTTP: `runHttpAdapterContractTests` (`exposerjs/contracts/http`), real server + `fetch`.
- ORM: planned (`runOrmContractTests`, phase 3).

## Integration tests (planned)
- DB-backed tests use `src/tests/docker-compose.yml` (MariaDB on 3305) with
  `db/structure.sql` and `db/fixtures.sql`. Keep them out of `npm test`
  (separate script) so unit tests stay fast and offline.
- `src/tests/server.js` is an old experiment, not used by any test.
