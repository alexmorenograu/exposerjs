---
name: add-config-option
description: Add or change an ExposerJS configuration option (config.yml). Use whenever a feature needs a new setting or a default changes.
---
# Add a config option

1. Add the key with its default to `config.yml` (the source of defaults).
   Group related keys under an object like `aclModel`, `userModel`.
2. Read it through `global.CONFIG.<key>`; never hardcode values that depend on
   config (e.g. the prefix — see `tokenVerification.js` hardcoding `/api`).
3. Keep backwards compatibility: missing key = old behavior. Note that
   `getConfig.js` does a shallow merge, so nested user objects replace the whole default object.
4. Test with and without the key.
5. Document it in `../exposerjs-doc/features/default-config.md` and add a
   `✅: Feat:` line in `CHANGELOG.md`.
