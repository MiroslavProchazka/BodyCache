# BodyCache for Android

This standalone Expo / React Native preview targets ARM64 Android phones running Android 7 or later. The package is `app.bodycache.preview`. It can coexist with the installed web app.

## Try a workout

1. Open Today and tap **Start workout**. Pick a movement or type a new name. Enter weight in kilograms and repetitions. For bodyweight use zero or just the extra weight.
2. Tap **Complete set**. Allow notifications to see the rest countdown on the lock screen. If you decline, the in-app timer and logging still work. Change the duration in Settings.
3. Add another exercise with **+**, undo a set, pause, or use Back to leave a draft. Returning to Today lets you resume. Opening the app after process termination restores the current session.
4. Choose **Finish** and **Save workout**. Check History and start another session to see the previous numbers.

Notifications show a timer without the exercise name or weights. Android controls lock-screen visibility. The countdown uses a system chronometer. Completion uses a callback and an inexact alarm. Battery restrictions or process termination may delay the alert. Force-stopping cancels Android alarms.

## Data boundaries

- The release manifest excludes internet access and disables Android backup. SQLCipher stores current state and history in app-private storage. Expo SecureStore holds the random database key. A missing key or an unknown schema blocks loading without resetting the database.
- **Uninstalling or clearing app data loses the log.** The preview has no export or sync. Keep the web app and your original backups. Use test data until you have a recovery path.
- To try importing, use **Back up now** on the web. Under Settings choose the plain v3 JSON file (maximum 16 MiB). The file contains private data. Keep it private. The app reads the selected document without caching a copy and previews counts before inserting.
- Import covers completed strength and unassisted bodyweight sets in finished sessions. Existing start timestamps win. Encrypted files, plans, photos, notes, tags, assisted sets and other activity types stay outside this preview. Health Connect and Wear OS are future work.

## Build from this directory

Use a path without spaces for the Android native toolchain. Use Node 22, JDK 17, Android SDK 36 with build tools 36.0.0, NDK 27.1.12297006 and CMake 3.22.1. Set ANDROID_HOME and JAVA_HOME and install the required SDK components first. Install dependencies with development packages enabled.

```sh
npm ci
npm run type-check
npm test
npx expo prebuild --platform android --no-install
cd android
NODE_ENV=production ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=4
```

The generated Android project is disposable. Keep native changes in app.json and modules/rest. The release variant bundles JavaScript and native modules for offline use. Expo Go lacks these native modules.

The local Gradle output is `android/app/build/outputs/apk/release/app-release.apk` relative to this directory. The generated Gradle template uses a debug key. For device testing, re-sign with a dedicated private preview key outside the repo and verify the resulting APK with `apksigner verify`. Keep that key for updates. A different signing certificate prevents in-place upgrades. Never commit signing material or use this preview as a Play release.

## Emulator test

Use an English, disposable Android 15 ARM64 emulator with synthetic data, airplane mode on and a swipe lock. Set ANDROID_SERIAL to its emulator identifier. With the preview installed, run the following from this directory. The helper is an independent instrumentation APK, excluded from the app. It reports PASS or the missing step and visible labels.

```sh
bash smoke/install.sh
adb shell am start -W -n app.bodycache.preview/.MainActivity
adb shell "am instrument -w -e steps 'Settings|30 seconds|Today|Start workout|Leg Press|Weight (kg)=72.5|Reps=8|Complete set 1|ALLOW|?Skip rest' app.bodycache.smoke/.Smoke"
```

Lock and wake the emulator. Check that the countdown appears and changes to Rest complete. Unlock, then run:

```sh
adb shell "am instrument -w -e steps 'Pause|?Resume' app.bodycache.smoke/.Smoke"
adb shell am force-stop app.bodycache.preview
adb shell am start -W -n app.bodycache.preview/.MainActivity
adb shell "am instrument -w -e steps 'Resume|?~72.5 kg|Finish|SAVE WORKOUT|?Start workout' app.bodycache.smoke/.Smoke"
adb shell am force-stop app.bodycache.preview
adb shell am start -W -n app.bodycache.preview/.MainActivity
adb shell "am instrument -w -e steps 'History|~Leg Press|?Workout details|?~72.5 kg' app.bodycache.smoke/.Smoke"
```

Also check denied notifications, a draft with the keyboard open using button and gesture navigation, and importing a synthetic web backup twice. Recheck lock-screen visibility and battery restrictions on physical hardware before distribution.
