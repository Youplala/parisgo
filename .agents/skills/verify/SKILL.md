---
name: verify
description: Run and interpret Paris GO's automated checks (TypeScript, ESLint, Node and Jest tests, iOS export) before claiming a change works. Use after any code change, before committing or opening a PR, or when CI fails.
---

# Verify a change

1. Web-only changes use `npm run check:web`. Mobile or shared changes use the full CI gate:
   ```bash
   npm run check        # typecheck, lint, Node tests then Jest
   npm run export:ios   # iOS JavaScript bundle into dist/ios-export
   ```
2. Faster loops while iterating:
   - one workspace: `npm test -w @parisgo/mobile` (or `@parisgo/web`, `@parisgo/data`)
   - one Node test, from `apps/mobile`: `node --no-warnings --experimental-strip-types --test test/<name>.test.mjs`
   - one Jest file, from `apps/mobile`: `npx jest test/<name>.test.js`
   - data and privacy only: `npm run data:test`
   - commit conventions: `npm run lint:commit -- --range origin/main..HEAD`

## Reading failures

- Many `test/*.test.mjs` files are **source-contract tests**: they read files (screens, workflows,
  README, site pages) and assert on text. When one fails after a refactor, read what the test
  protects (privacy wording, URLs, a security check) before changing either side. Never weaken a
  privacy or security assertion to make a test pass.
- `apps/mobile/test/jest.setup.js` mocks Worklets and neutralises Reanimated's `setCSSEventHandler`; a Jest crash
  mentioning CSS handlers after an upgrade usually means that workaround needs revisiting.
- `npm run lint` (ESLint from the root) covers every workspace, tests, scripts and config; only
  generated folders and the vendored MapLibre bundle are excluded.

## Reporting

State exactly which commands ran and their result. Automated checks never validate native
behaviour (camera, permissions, maps, WebView): list simulator and device checks as done or
pending, separately.
