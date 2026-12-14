#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK_DIR="${SAMCHECK_SDK_DIR:-/tmp/samcheck-sdk}"
JAVA_HOME="$SDK_DIR/jdk"
PATH="$JAVA_HOME/bin:$PATH"

AAPT2="$SDK_DIR/build-tools/aapt2"
D8="$SDK_DIR/build-tools/d8"
ZIPALIGN="$SDK_DIR/build-tools/zipalign"
APKSIGNER="$SDK_DIR/build-tools/apksigner"
ANDROID_JAR="$SDK_DIR/platform/android.jar"

SRC_DIR="$PROJECT_DIR/companion-android"
OUT_APK="$PROJECT_DIR/resources/samcheck-companion.apk"
WORK_DIR="/tmp/samcheck-apk-build"

rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR/compiled_res" "$WORK_DIR/gen" "$WORK_DIR/classes" "$WORK_DIR/dex" "$PROJECT_DIR/resources"

echo "[1/6] Compiling Android resources with aapt2..."
"$AAPT2" compile --dir "$SRC_DIR/res" -o "$WORK_DIR/compiled_res/res.zip"

echo "[2/6] Linking manifest and generating R.java..."
"$AAPT2" link \
  -I "$ANDROID_JAR" \
  --manifest "$SRC_DIR/AndroidManifest.xml" \
  --java "$WORK_DIR/gen" \
  -o "$WORK_DIR/unaligned.apk" \
  "$WORK_DIR/compiled_res/res.zip"

echo "[3/6] Compiling Java sources (target Java 11 bytecode for d8)..."
find "$SRC_DIR/java" "$WORK_DIR/gen" -name "*.java" > "$WORK_DIR/sources.txt"
"$JAVA_HOME/bin/javac" \
  --release 11 \
  -cp "$ANDROID_JAR" \
  -d "$WORK_DIR/classes" \
  @"$WORK_DIR/sources.txt"

echo "[4/6] Converting bytecode to classes.dex with d8..."
find "$WORK_DIR/classes" -name "*.class" > "$WORK_DIR/classes.txt"
"$D8" \
  --lib "$ANDROID_JAR" \
  --min-api 26 \
  --output "$WORK_DIR/dex" \
  $(cat "$WORK_DIR/classes.txt")

(cd "$WORK_DIR/dex" && zip -q "$WORK_DIR/unaligned.apk" classes.dex)

echo "[5/6] Aligning APK with zipalign..."
"$ZIPALIGN" -f 4 "$WORK_DIR/unaligned.apk" "$WORK_DIR/aligned.apk"

KEYSTORE="$WORK_DIR/debug.keystore"
"$JAVA_HOME/bin/keytool" -genkeypair \
  -keystore "$KEYSTORE" \
  -storepass android \
  -keypass android \
  -alias androiddebugkey \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=SamCheck Companion,O=SamCheck,C=TR" >/dev/null 2>&1

echo "[6/6] Signing APK (v1 + v2 + v3 schemes) with apksigner..."
"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT_APK" \
  "$WORK_DIR/aligned.apk"

"$APKSIGNER" verify --verbose "$OUT_APK" | head -n 6
ls -lh "$OUT_APK"
