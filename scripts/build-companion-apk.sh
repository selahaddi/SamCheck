#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK_DIR="${SAMCHECK_SDK_DIR:-/tmp/samcheck-sdk}"

# Auto-detect JDK (system JAVA_HOME, PATH, or portable SDK_DIR/jdk)
if [ -x "$SDK_DIR/jdk/bin/javac" ]; then
  JAVA_HOME="$SDK_DIR/jdk"
elif [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ]; then
  JAVA_HOME="$JAVA_HOME"
elif command -v javac >/dev/null 2>&1; then
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
else
  echo "HATA: JDK (javac) bulunamadi. JAVA_HOME veya SAMCHECK_SDK_DIR ayarlayin." >&2
  exit 1
fi
export PATH="$JAVA_HOME/bin:$PATH"

# Auto-detect Android build-tools & android.jar (portable SDK_DIR or standard ANDROID_HOME/ANDROID_SDK_ROOT)
BUILD_TOOLS_DIR=""
if [ -x "$SDK_DIR/build-tools/aapt2" ]; then
  BUILD_TOOLS_DIR="$SDK_DIR/build-tools"
else
  ANDROID_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
  if [ -d "$ANDROID_ROOT/build-tools" ]; then
    LATEST_BT="$(ls -1 "$ANDROID_ROOT/build-tools" | sort -V | tail -n 1)"
    if [ -n "$LATEST_BT" ] && [ -x "$ANDROID_ROOT/build-tools/$LATEST_BT/aapt2" ]; then
      BUILD_TOOLS_DIR="$ANDROID_ROOT/build-tools/$LATEST_BT"
    fi
  fi
fi

ANDROID_JAR=""
if [ -f "$SDK_DIR/platform/android.jar" ]; then
  ANDROID_JAR="$SDK_DIR/platform/android.jar"
else
  ANDROID_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
  if [ -d "$ANDROID_ROOT/platforms" ]; then
    LATEST_PLAT="$(ls -1 "$ANDROID_ROOT/platforms" | sort -V | tail -n 1)"
    if [ -n "$LATEST_PLAT" ] && [ -f "$ANDROID_ROOT/platforms/$LATEST_PLAT/android.jar" ]; then
      ANDROID_JAR="$ANDROID_ROOT/platforms/$LATEST_PLAT/android.jar"
    fi
  fi
fi

if [ -z "$BUILD_TOOLS_DIR" ] || [ -z "$ANDROID_JAR" ]; then
  echo "HATA: Android build-tools (aapt2/d8/zipalign/apksigner) veya android.jar bulunamadi." >&2
  exit 1
fi

AAPT2="$BUILD_TOOLS_DIR/aapt2"
D8="$BUILD_TOOLS_DIR/d8"
ZIPALIGN="$BUILD_TOOLS_DIR/zipalign"
APKSIGNER="$BUILD_TOOLS_DIR/apksigner"

SRC_DIR="$PROJECT_DIR/companion-android"
OUT_APK="$PROJECT_DIR/resources/samcheck-companion.apk"
WORK_DIR="/tmp/samcheck-apk-build"

# Persistent signing keystore so v2.1+ updates NEVER fail with INSTALL_FAILED_UPDATE_INCOMPATIBLE!
KEYSTORE="${SAMCHECK_KEYSTORE:-$SRC_DIR/samcheck-debug.keystore}"
if [ ! -f "$KEYSTORE" ]; then
  echo "[0/6] Kalici imzalama anahtari olusturuluyor ($KEYSTORE)..."
  "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass android \
    -keypass android \
    -alias androiddebugkey \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=SamCheck Companion,O=SamCheck,C=TR" >/dev/null 2>&1
fi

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

echo "[6/6] Signing APK (v1 + v2 + v3 schemes) with apksigner..."
"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT_APK" \
  "$WORK_DIR/aligned.apk"

"$APKSIGNER" verify --verbose "$OUT_APK" | head -n 6
ls -lh "$OUT_APK"
