---
name: release
description: Prepare an ExposerJS release - bump version, changelog, docs state. Use when the user asks to release, publish or bump the version.
disable-model-invocation: true
---
# Release

1. `git status` must be clean except release files; run `npm test` and report the result.
2. Decide version (0.x): fix/feat → patch, breaking → minor. Confirm with the user.
3. Bump `package.json` `version` (and `package-lock.json` via `npm version <v> --no-git-tag-version`).
4. Add an entry at the top of `CHANGELOG.md` following the existing format:
   `vX.Y.Z <emoji> <Type>: <summary>` with emojis ✅ Feat, 🛠️ Fix, 📦 Refactor,
   🌐 Web, ↗️ Migrate (with ⚠️ old → new lines for breaking changes).
5. Update `../exposerjs-doc/blog/state.md` if feature status changed, and add a
   migration guide in `../exposerjs-doc/guide/` for breaking changes.
6. If an ORM/adapter package changed, release it first and bump the dependency here.
7. Commit as `chore: bump version to X.Y.Z`. Do not run `npm publish` or push
   without explicit confirmation.
