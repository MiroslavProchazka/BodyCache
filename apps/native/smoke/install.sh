#!/bin/bash
set -eu
cd "$(dirname "$0")"
: "${ANDROID_HOME:?}" "${ANDROID_SERIAL:?}"
[[ "$ANDROID_SERIAL" == emulator-* ]] && [[ "$(adb shell getprop ro.kernel.qemu)" == 1 ]] || exit 1
export PATH="$ANDROID_HOME/build-tools/36.0.0:$PATH"
jar="$ANDROID_HOME/platforms/android-36/android.jar"
out="$(mktemp -d)"
key="${ANDROID_USER_HOME:-$HOME/.android}/bodycache-emulator-test.jks"
javac --release 11 -cp "$jar" -d "$out" Smoke.java
d8 --min-api 26 --lib "$jar" --output "$out" "$out/app/bodycache/smoke/Smoke.class"
aapt2 link -I "$jar" --manifest AndroidManifest.xml -o "$out/test.apk"
cd "$out"
zip -q test.apk classes.dex
zipalign 4 test.apk aligned.apk
[[ -f "$key" ]] || keytool -genkeypair -alias test -storepass android -keystore "$key" -keyalg RSA -validity 10 -dname CN=EmulatorTest
apksigner sign --ks "$key" --ks-pass pass:android aligned.apk
adb install --no-incremental -r aligned.apk
