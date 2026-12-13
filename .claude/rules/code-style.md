---
paths:
  - "**/*.js"
---
# Code style

Follows `.eslintrc.yml` (google base). Key points:
- ES modules (`import`/`export`), Node >= 22. No TypeScript, no build step.
- 4-space indent, `object-curly-spacing: always`, no space before function parens.
- Single-param arrows without parens: `x => x * 2`.
- `curly: multi-or-nest`: omit braces for single-line bodies.
- File names camelCase; one default export per file for single-purpose modules.
- Errors: throw the objects from `src/errors/` (or `UserError`); handlers map
  `statusCode`. Do not `res.status().send()` from deep code.
- Remove commented-out code instead of adding more; put ideas in an issue/roadmap.
- Use `node:` prefix for built-ins in new code (`node:fs/promises`).
