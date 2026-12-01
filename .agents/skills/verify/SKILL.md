---
name: verify
description: Run and interpret Paris GO's automated checks (TypeScript, ESLint, Node and Jest tests, iOS export) before claiming a change works. Use after any code change, before committing or opening a PR, or when CI fails.
---

# Verify a change

1. Full gate, same as CI:
   ```bash
   npm run check        # typecheck, lint, Node tests then Jest
   npm run export:ios   # iOS JavaScript bundle into dist/ios-export
   ```
2. Faster loops while iterating:
   - one Node test: `node --no-warnings --experimental-strip-types --test tests/<name>.test.mjs`
   - one Jest file: `npx jest __tests__/<name>.test.js`
   - data and privacy only: `npm run data:test`
   - commit conventions: `npm run lint:commit -- --range origin/main..HEAD`

## Reading failures

- Many `tests/*.test.mjs` are **source-contract tests**: they read files (screens, workflows,
  README, site pages) and assert on text. When one fails after a refactor, read what the test
  protects (privacy wording, URLs, a security check) before changing either side. Never weaken a
  privacy or security assertion to make a test pass.
- `jest/setup.js` mocks Worklets and neutralises Reanimated's `setCSSEventHandler`; a Jest crash
  mentioning CSS handlers after an upgrade usually means that workaround needs revisiting.
- `expo lint .` covers `src/`, tests, scripts and config; `store-screenshots/` and the vendored
  MapLibre bundle are excluded on purpose.

## Reporting

State exactly which commands ran and their result. Automated checks never validate native
behaviour (camera, permissions, maps, WebView): list simulator and device checks as done or
pending, separately.
