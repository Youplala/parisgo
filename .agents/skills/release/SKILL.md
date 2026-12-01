---
name: release
description: Build and ship Paris GO with EAS — profiles, pinned Xcode image, environment variables, store metadata, App Review material and the authorization gate before any external submission. Use when preparing a TestFlight, App Store or Play build.
---

# Release

**Gate**: `eas build` with `--auto-submit` and `eas submit` publish to Apple or Google. Run them
only when the maintainer explicitly authorizes that specific release. Never resubmit a binary to
App Review unless Apple asked for it: it resets the queue.

## Profiles (`apps/mobile/eas.json`)

Run every `eas` command from `apps/mobile/`.

| Profile | Use |
| --- | --- |
| `development` | dev client, iOS simulator |
| `preview` | internal distribution on devices |
| `production` | stores, build number auto-incremented remotely |

All iOS profiles pin `macos-tahoe-26.6-xcode-27.2`: from April 2027 App Store Connect rejects
binaries built with an SDK older than iOS 27 (ITMS-90725), and an iOS 27 SDK build needs the
UIScene lifecycle that Expo provides since SDK 58. Changing the image requires a stable Xcode ≥ 27;
`apps/mobile/test/eas-build-image.test.mjs` guards it.

## Environment

- `EXPO_APPLE_ID` comes from the shell, never from the repo.
- `GOOGLE_MAPS_API_KEY` must exist in the EAS `production` environment; `app.config.js` fails the
  Android production build without it.

```bash
EXPO_APPLE_ID=… eas build --platform ios --profile production --auto-submit   # authorized only
```

## Before building

- `main` contains every fix meant for the build; `npm run check` and `npm run export:ios` pass.
- Native validation done on simulator and device (see `ios-simulator`, `android-emulator`).
- `docs/PUBLICATION.md`, `apps/mobile/store.config.json`, `docs/CONFIDENTIALITE.md` and the site's privacy
  page match the SDKs and data flows actually shipped.
- `docs/app-review/` holds the App Review answers, recording script and rights letters to CAUE
  and BHVP; update them rather than writing new ones.
