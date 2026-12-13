---
name: new-orm-integration
description: Create or extend an ExposerJS ORM integration package (@exposerjs/orm-<name>), e.g. Sequelize or TypeORM. Use when adding ORM support or changing what the core needs from the ORM.
---
# New ORM integration

1. Read `.claude/rules/orm-contract.md` and the reference implementation in
   `../exposerjs-orm-prisma` (`index.js`, `src/schematizer.js`, `src/getAcls.js`, `src/user/*`).
2. Create `../exposerjs-orm-<name>/` with `package.json` (`type: module`,
   ORM as `peerDependency`, MIT, author Alex Moreno) and `index.js` exporting `exporter`.
3. Implement every contract member:
   - `models`: wrap the ORM so `models[model][prismaMethodName](params)` works for
     every method listed in `config.yml > verbs`. Translate Prisma-style params
     (`where`, `select`, `include`, `data`, `orderBy`, `take`, `skip`) to the ORM.
   - `runtimeModels`: normalize to `{ fields: [{ name, type, isId }] }` with
     Prisma type names (`Int`, `String`, `DateTime`, ...).
   - `schematizer`, `getAcls`, `user.signIn/signUp/tokenVerify`.
4. Document unsupported methods explicitly (throw a clear error, do not fail silently).
5. Add tests in the ORM package and a doc page in `../exposerjs-doc/extensions/orm-<name>.md`.
6. Update `exposerjs-doc/blog/state.md` and the README "Supported ORMs".
7. Never modify the core to special-case the new ORM; if the contract is
   insufficient, propose a contract change first.
