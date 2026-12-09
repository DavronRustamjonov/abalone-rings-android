#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [[ -z "$sdk" ]]; then
    echo 'ANDROID_SDK_ROOT ni belgilang (platform android-35 va build-tools 35.0.0).' >&2
    exit 2
fi
tools="$sdk/build-tools/35.0.0"
android_jar="$sdk/platforms/android-35/android.jar"
java="${JAVA_HOME:+$JAVA_HOME/bin/}"
build="$root/build"
src="$root/app/src/main"
version="$(sed -nE 's/.*android:versionName="([^"]+)".*/\1/p' "$src/AndroidManifest.xml")"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo 'AndroidManifest.xml ichida to‘g‘ri versionName qiymati kerak.' >&2
    exit 2
fi
output="$root/dist/Abalone-Rings-v$version.apk"
mkdir -p "$build" "$root/dist"
scratch="$(mktemp -d "$build/apk.XXXXXX")"
trap 'rm -rf "$scratch"' EXIT
mkdir -p "$scratch/classes"
"$tools/aapt2" compile --dir "$src/res" -o "$scratch/resources.zip"
"$tools/aapt2" link -I "$android_jar" --manifest "$src/AndroidManifest.xml" \
    -A "$src/assets" -o "$scratch/app.apk" "$scratch/resources.zip"
"${java}javac" --release 8 -encoding UTF-8 -classpath "$android_jar" \
    -d "$scratch/classes" "$src/java/uz/abalone/rings/MainActivity.java"
"${java}jar" cf "$scratch/classes.jar" -C "$scratch/classes" .
"$tools/d8" --lib "$android_jar" --min-api 24 --output "$scratch" "$scratch/classes.jar"
(cd "$scratch" && zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$scratch/app.apk" "$scratch/aligned.apk"
key="${ABALONE_KEYSTORE:-$build/debug.keystore}"
if [[ -z "${ABALONE_KEYSTORE:-}" && ! -f "$key" ]]; then
    "${java}keytool" -genkeypair -keystore "$key" -storepass android -keypass android \
        -alias androiddebugkey -dname 'CN=Android Debug,O=Android,C=US' \
        -keyalg RSA -keysize 2048 -validity 10000
fi
export ABALONE_STORE_PASSWORD="${ABALONE_STORE_PASSWORD:-android}"
export ABALONE_KEY_PASSWORD="${ABALONE_KEY_PASSWORD:-$ABALONE_STORE_PASSWORD}"
"$tools/apksigner" sign --ks "$key" --ks-key-alias "${ABALONE_KEY_ALIAS:-androiddebugkey}" \
    --ks-pass env:ABALONE_STORE_PASSWORD --key-pass env:ABALONE_KEY_PASSWORD \
    --v4-signing-enabled false --out "$scratch/signed.apk" "$scratch/aligned.apk"
"$tools/zipalign" -c 4 "$scratch/signed.apk"
"$tools/apksigner" verify --verbose "$scratch/signed.apk"
mv "$scratch/signed.apk" "$output"
echo "$output"
