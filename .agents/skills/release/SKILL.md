---
name: release
description: Release the Paris GO app — release-please versions and changelog, the Release workflow, EAS builds to TestFlight and the Play internal track behind the owner's approval, store metadata and App Review material. Use when preparing a version, a TestFlight or Play build, or anything touching eas.json or store listings.
---

# Release

Full process for humans: `docs/RELEASE.md`. This skill is the agent's checklist.

## Gates (never bypass)

- Merge the release PR (`chore: release X.Y.Z`) or dispatch `release.yml` **only when the owner
  asks for it in the session**.
- **Never approve** a deployment of the `store` environment (no `gh api …/pending_deployments`):
  that approval is the owner's consent.
- Never run `eas build` or `eas submit` locally; builds go through `release.yml`.
- Never resubmit a binary to App Review unless Apple asked: it resets the queue.

## How a version ships

1. `feat`/`fix` commits touching `apps/mobile/` feed the release PR kept by release-please
   (`release-please-config.json`, `.release-please-manifest.json`). It bumps
   `apps/mobile/package.json` and `app.json` and writes `apps/mobile/CHANGELOG.md`.
2. Merging it tags `vX.Y.Z` and publishes the GitHub release.
3. `release.yml` then queues `eas build --profile production --auto-submit` for iOS and
   Android in the `store` environment; after approval, iOS goes to TestFlight and Android to
   the Play internal track (draft).
4. On request: `gh workflow run release.yml -f platform=ios -f submit=true` (also waits for
   approval).

## Configuration (`apps/mobile/eas.json`)

| Profile | Use |
| --- | --- |
| `development` | dev client, iOS simulator |
| `preview` | internal distribution on devices |
| `production` | stores; build numbers incremented remotely (`appVersionSource: remote`) |

All iOS profiles pin `macos-tahoe-26.6-xcode-27.2`: from April 2027 App Store Connect rejects
binaries built with an SDK older than iOS 27 (ITMS-90725), and an iOS 27 SDK build needs the
UIScene lifecycle that Expo provides since SDK 58. Changing the image requires a stable Xcode ≥ 27;
`apps/mobile/test/eas-build-image.test.mjs` guards it. `submit.production` targets App Store
Connect app `6799068813` and the Play `internal` track.

Secrets live outside the repository: `EXPO_TOKEN` in the `store` environment, App Store Connect
API key and Google service account in EAS credentials, `GOOGLE_MAPS_API_KEY` in the EAS
`production` environment (`app.config.js` fails the Android production build without it).

## Before asking the owner to release

- `main` contains every fix meant for the build; CI is green.
- Native validation done on simulator and device (see `ios-simulator`, `android-emulator`).
- `docs/PUBLICATION.md`, `apps/mobile/store.config.json`, `docs/CONFIDENTIALITE.md` and the
  site's privacy page match the SDKs and data flows actually shipped.
- `docs/app-review/` holds the App Review answers, recording script and rights letters to CAUE
  and BHVP; update them rather than writing new ones.
