---
name: expo-upgrade
description: Update Paris GO dependencies safely — Expo-aligned patch updates, Dependabot PRs, and full Expo SDK upgrades with native validation. Use when bumping any package, handling a Dependabot PR or moving to a new Expo SDK.
---

# Dependencies and Expo SDK

## Patch alignment (routine)

```bash
cd apps/mobile
npx expo install --check     # lists packages off the SDK's expected versions
npx expo install --fix
npm run check && npm run export:ios
```

Commit as `build(deps): align Expo packages with SDK <version>`.

## Dependabot

`.github/dependabot.yml` opens weekly PRs for npm (outside the Expo SDK) and GitHub Actions.
Packages governed by the SDK (`expo*`, `@expo/*`, `react*`, `react-native*`,
`@react-native-*`, `typescript`, `jest-expo`, `eslint-config-expo`) are ignored there: never
bump them independently of `expo install`. Review the changelog, let CI run, and check native
impact for packages with native code.

## SDK upgrade

1. Branch `build/expo-sdk-<n>`. Read the Expo SDK changelog and the React Native release notes.
2. `npx expo install expo@^<n>.0.0 --fix`, then `npx expo-doctor`.
3. Revisit workarounds: `apps/mobile/test/jest.setup.js` (Reanimated `setCSSEventHandler`, Worklets mock),
   `eas.json` build image, `app.json` plugins.
4. `npm run check`, `npm run export:ios`, then `npx expo prebuild --clean` and native builds on
   both platforms (see `ios-simulator` and `android-emulator`).
5. Commit as `build(deps)!: upgrade to Expo SDK <n>` if anything breaks for users or contributors.
