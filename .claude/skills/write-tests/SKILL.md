---
name: write-tests
description: Write or fix tests for ExposerJS core using node:test. Use when adding functionality, fixing bugs, when tests fail, or to check a plugin/adapter/ORM integration.
---
# Write tests

1. Read `.claude/rules/testing.md` and the existing tests in `src/tests/`.
2. Create `src/tests/<folder>/<file>.test.js` next to the same folder as the source.
3. Setup with the shared fakes from `src/tests/helpers/fakes.js`:
   ```js
   before(silenceConsole);
   beforeEach(() => {
       loadConfig();                 // config.yml defaults (+ overrides)
       global.ORM = createFakeOrm(); // or createFakeOrm({ runtimeModels, models })
       dropAcls();
       app = createFakeApp();
   });
   ```
4. Call the real handler: `await app.find('get', '/api/users').fn(createReq({...}), res)`.
5. Cover: success, 400, 401, `UserError`, 500. One behavior per `it`, name it
   as a sentence ("answers 401 when ...").
6. Found a bug you are not fixing now? Add the test with `{ todo: 'BUG: ...' }`.
   Fixing a bug? Remove its `todo` first and see it fail, then fix.
7. If a fake is missing something, add it to `helpers/fakes.js`, not in the test file.
8. Run `npm test` (and `npm run test:coverage` for new modules) and report the real output.
