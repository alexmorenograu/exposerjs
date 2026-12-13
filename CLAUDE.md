
# ExposerJS - Development Guidelines

## Project overview
ExposerJS is a Node.js framework for automatically
exposing database models as REST APIs.

## Architecture
- Keep the core independent from specific frameworks.
- Support different HTTP framework adapters.
- Keep ORM integrations isolated from the core.
- Avoid unnecessary dependencies.

## Coding conventions
- Use Javascript.
- Prefer readable and maintainable code.
- Avoid duplicated logic.
- Follow the existing project structure.
- Do not introduce abstractions without a clear benefit.

## Development rules
- Inspect existing code before making changes.
- Don't break existing public APIs without discussion.
- Add tests for new functionality.
- Run relevant tests after changes.
- Update documentation when changing public features. All documentation lives in
  `../exposerjs-doc` (VitePress site); never create doc pages in this repo.

## Decision making
- Explain architectural decisions before implementing
  significant changes.
- Prefer simple solutions over over-engineering.
- Ask before introducing major dependencies.

## Agents (`.claude/agents/`)
- `architecture-reviewer` (read-only): review a change against the rules before commit.
- `test-writer`: write and run `node:test` tests.
- `contract-implementer`: apply ORM/adapter contract changes in every sibling repo.
- `docs-writer`: update `exposerjs-doc`, `CHANGELOG.md` and migration pages.
