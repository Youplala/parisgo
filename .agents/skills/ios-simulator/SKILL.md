---
name: ios-simulator
description: Build, run and drive Paris GO on the iOS simulator or an iPhone — development builds, Metro port pinning, UI automation with axe, injecting test photos, Wi-Fi device installs. Use for any native iOS validation or screenshot.
---

# iOS simulator and device

Expo Go is not enough (maps, camera, media library, glass effect): use a development build.

```bash
npm ci
cd apps/mobile
npx expo run:ios                 # simulator; Xcode 27.2 or newer (iOS 27 SDK)
npx expo run:ios --device        # iPhone over USB
```

`pod install` needs a UTF-8 locale: `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.

## Metro on the right port

Several Metro servers often run at once (one per worktree). A debug build loads port 8081 by
default, which may serve another branch. Start Metro on its own port and launch the app against it:

```bash
npx expo start --dev-client --port 8099
xcrun simctl launch <udid> fr.youplala.repriseparis -RCT_jsLocation localhost:8099
```

`defaults write` alone is not enough. Metro started in a worktree does not pick up file changes
reliably and keeps old code after a branch switch: restart it with `--clear`. Another session may
shut your simulator down; check `xcrun simctl list devices booted`.

## Driving the UI

`axe` (`brew install cameroncooke/axe/axe`): `axe describe-ui`, `axe tap --label "…"`.
Screenshots: `xcrun simctl io <udid> screenshot out.png`. Site screenshots must come from the
simulator (Liquid Glass tab bar), never from a web export.

## Test photos

With the app stopped, captures live in the app container:

- `Library/Application Support/fr.youplala.repriseparis/RCTAsyncLocalStorage_V1/manifest.json`,
  key `reprise.fieldbook.captures.v1` (back it up first);
- images in `Documents/reprise-captures/`.

Find the container with `xcrun simctl get_app_container <udid> fr.youplala.repriseparis data`.

## Physical iPhone over Wi-Fi

`expo run:ios --device` can hang on « Connecting to ». Build, then install and launch manually:

```bash
xcrun devicectl list devices
xcrun devicectl device install app --device <id> path/to/ParisGO.app
xcrun devicectl device process launch --device <id> fr.youplala.repriseparis
```

Camera, lenses, orientation, location, Photos permissions, capture persistence and official-form
attachments can only be validated on a real device. Report device results (model, iOS, build)
separately from simulator results; if no device was available, say so.
