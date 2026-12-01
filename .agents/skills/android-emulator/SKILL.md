---
name: android-emulator
description: Build and run Paris GO on the Android emulator — JDK 17, AVD, Google Maps key, Metro redirection, injecting test data, driving the UI and debugging the WebView. Use for any Android build or validation.
---

# Android emulator

## Prerequisites

- `ANDROID_HOME=~/Library/Android/sdk`, an arm64 AVD (for example `Pixel_9`, Android 16).
- **JDK 17**: Android Studio's bundled JDK 25 breaks `:react-native-worklets:configureCMakeDebug`
  (« A restricted method in java.lang.System has been called »).
  `export JAVA_HOME=$(/usr/libexec/java_home -v 17)`.
- `GOOGLE_MAPS_API_KEY` in `apps/mobile/.env.local` (copy `apps/mobile/.env.example`; only
  `.env*.local` is ignored).
  Without it the app crashes at launch with « API key not found » because the map tab mounts
  eagerly. Copy `.env.local` into each worktree.

## Build and run

```bash
cd apps/mobile
npx expo prebuild --platform android --clean --no-install
npx expo run:android --device Pixel_9      # the AVD name, not emulator-5554
```

`--port` and `--no-bundler` are mutually exclusive. The first `adb install` right after boot can
fail transiently: retry. Gradle builds are disk-hungry; check `df -h` first.

## Pointing the app at another Metro

Write `debug_http_host=localhost:PORT` in
`shared_prefs/fr.youplala.repriseparis_preferences.xml` (via `adb shell run-as`), then
`adb reverse tcp:PORT tcp:PORT`.

## Test data

AsyncStorage is `databases/RKStorage`, table `catalystLocalStorage`. Store values as TEXT
(`CAST(... AS TEXT)`): a BLOB is ignored.

## Driving the UI

`adb shell uiautomator dump` then `adb shell input tap X Y` with real screen coordinates
(screenshots may be downscaled).

## Debugging the official-form WebView

```bash
adb shell pidof fr.youplala.repriseparis
adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
```

Then use Chrome DevTools (`chrome://inspect`) or the CDP `Runtime.evaluate` method.

## Code rules

Icons go through `@/components/symbol` (SF Symbol name → Material Symbol), never `expo-symbols`
directly. Use Android-safe fallbacks for iOS-only visuals.

## Cleaning up disk space safely

Regenerable: `android/app/build`, `android/app/.cxx`, Xcode `DerivedData/ParisGO-*`,
`ModuleCache.noindex`, `npm cache clean --force`, Gradle caches for versions other than the
wrapper's. Never delete AVDs or other sessions' worktrees.
