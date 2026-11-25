# SpotSlop for Android

Native Android daily real-or-AI game, using the existing Express Daily Five API.
Five photos per day, server-recorded first answers, real/generated comparisons,
local completion streaks, and spoiler-free Android sharing. No login. Internet is
required to load photos and save answers. This is a first Android version; web
practice modes, friend challenges, and admin tools stay on the website.

## Run locally

Requires Android Studio, Android SDK 36, and JDK 17 or 21 (Android Studio's bundled
JBR works). Open this `android` directory in Android Studio and let Gradle sync.
Use a standard Android emulator, then start the server from the repository root:

```powershell
npm run build
npm run demo
```

In another terminal:

```powershell
cd android
$env:JAVA_HOME = 'C:/Program Files/Android/Android Studio/jbr'
$env:ANDROID_HOME = "$env:LOCALAPPDATA/Android/Sdk"
./gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
```

The debug APK is `app/build/outputs/apk/debug/app-debug.apk`. The default API origin
is `http://10.0.2.2:3001`, Android Emulator's route to this computer. Install using
Android Studio or `adb install -r app/build/outputs/apk/debug/app-debug.apk`.

For a USB-connected phone, build with `-PgameServerUrl=http://localhost:3001`, then
run `adb reverse tcp:3001 tcp:3001`. For Wi-Fi, use the computer's LAN IP with the
same property and allow the server port through the local firewall. Localhost or
emulator URLs in shared scores will not work for remote friends.

## Release

### Private beta against the live website

From this directory, with `JAVA_HOME` and `ANDROID_HOME` set as above:

```powershell
./gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug -PgameServerUrl=https://spotslop.art
```

Install `app/build/outputs/apk/debug/app-debug.apk` for private testing. This build
connects directly to the live website without a local server or USB forwarding.
It is debug-signed, has application ID `com.spotslop.daily.debug`, and keeps its
identity separate from the browser. Playing it creates its own live daily attempt.
Rebuild without the property to return to the emulator's local-server default.

Verified October 23, 2026: production-origin APK build, four unit tests, and lint
(zero errors, four advisory warnings). The compiled API origin was checked.
This pass did not install the APK or exercise a physical phone.

### Store release

Deploy the existing backend with persistent daily and dataset storage, then build
against its HTTPS origin:

```powershell
./gradlew.bat :app:bundleRelease -PgameServerUrl=https://your-game.example
```

HTTP origins are rejected for release builds. Configure a signing key through
Android Studio's Generate Signed Bundle / APK flow before distribution. No key,
production hostname, deployment, or Play Store publication is included. Replace
the provisional `com.spotslop.daily` application ID before the first store release
if your organization uses another namespace.

## Behavior and checks

- Server controls the UTC date, photo order, scoring, and first-answer retries.
- The anonymous player ID survives app restarts; reinstalling or clearing app
  storage starts a new identity. Android and browser identities are separate.
- Rotation preserves the open puzzle. Reopening resumes server-recorded progress.
- Answer buttons wait for the photo to load. Failed requests offer retry.
- Completed puzzles can be reviewed again. Share contains only the score and
  correctness squares, never photos, answer labels, or attempt credentials.
- Streaks count consecutive completed daily puzzles, even with a score of zero,
  and retain up to 366 days on this device. They are not account-synced.
- Reset countdown uses server time and elapsed device time. An open puzzle can
  finish after midnight; “Check for a new daily” loads today's server challenge.
- This initial version is English only and uses the light photography theme.

`testDebugUnitTest` covers streak gaps, zero scores, year boundaries, and exact
spoiler-free share output. `lintDebug` checks Android API compatibility. The build
uses the [AGP 8.13 compatibility baseline](https://developer.android.com/build/releases/agp-8-13-0-release-notes)
with Gradle 8.13. Android 8.0 (API 26) is the minimum supported OS.

Verified locally: debug APK build, four unit tests, and Android lint (zero errors;
four advisory warnings). An API 36.1 emulator completed all five photos against
an isolated demo server, displayed comparison notes and a 4/5 result, opened the
native share chooser with the expected spoiler-free text, and restored that
score and one-day streak after a force-stop/relaunch. Home, puzzle, and results
screens were visually checked. Physical devices, Android 8, and signed store
distribution have not yet been tested.
