---
paths:
  - "src/acl/**"
  - "src/user/**"
  - "src/core/**"
  - "index.js"
---
# ORM contract

## Decisions (2026-12)
- **No query language of our own.** ExposerJS does not define or translate
  queries. Request params go to the ORM method as they are; the ORM validates them.
- **Each ORM package ships a template**: which methods are exposed, with which
  HTTP verb and path (today this is `verbs` in `config.yml`, Prisma-specific).
  The user config can change or remove anything from the template.
- **Auth and ACL logic are ORM-agnostic** and live in the core (future auth plugin).
  The ORM package only gives the small data functions they need.
- **Model metadata format**: not decided yet. Do not create "pseudo models" or
  change `runtimeModels` without discussing it first.

## Current contract (legacy)
`exporter(Client)` returns:

```js
{
  models,          // models[modelName][method](params) → Promise
  runtimeModels,   // Prisma _runtimeDataModel shape: { [model]: { fields: [{ name, type, isId }] } }
  schematizer,     // (primaryKeyFields) → AJV schema for URL params
  getAcls,         // (ctx, config) → acl rows with role relation
  user: { signIn, signUp, tokenVerify },  // to be moved to the core auth plugin
}
```

## Rules
- Never add ORM-specific branches (`if (orm === 'prisma')`) in the core.
- Never parse, rewrite or validate ORM query params in the core beyond what the
  ORM template asks for (e.g. how URL params like `:id` are mapped).
- Do not add new auth/ACL logic to ORM packages; put it in the core.
