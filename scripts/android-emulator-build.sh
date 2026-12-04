#!/usr/bin/env bash
# Builds a debug APK for an x86_64 Android emulator that targets Android 17
# (API 37) and talks only to the Firebase Local Emulator Suite.
# See docs/agents/builds.md#local-emulator-build.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEMO_PROJECT=demo-feral-spotter
CONFIG="$ROOT/google-services.json"

cd "$ROOT"

# A demo- project exists only in the emulators, so this build cannot reach
# live Firebase. Refuse to build over a real native config.
if [[ -f "$CONFIG" ]]; then
  if ! grep -q "\"project_id\": \"$DEMO_PROJECT\"" "$CONFIG"; then
    echo "google-services.json is not for $DEMO_PROJECT."
    echo "Move it aside, then run this script again."
    exit 1
  fi
else
  cat > "$CONFIG" <<JSON
{
  "project_info": {
    "project_number": "000000000000",
    "project_id": "$DEMO_PROJECT",
    "storage_bucket": "$DEMO_PROJECT.appspot.com"
  },
  "client": [
    {
      "client_info": {
        "mobilesdk_app_id": "1:000000000000:android:0000000000000000",
        "android_client_info": { "package_name": "com.mmanning.feralspotter" }
      },
      "oauth_client": [],
      "api_key": [{ "current_key": "local-emulator-placeholder" }],
      "services": { "appinvite_service": { "other_platform_oauth_client": [] } }
    }
  ]
}
JSON
  echo "Wrote a placeholder google-services.json for $DEMO_PROJECT."
fi

npx expo prebuild --clean --platform android

cd android
./gradlew assembleDebug \
  -PreactNativeArchitectures=x86_64 \
  --init-script "$ROOT/scripts/gradle/target-sdk-37.gradle"

echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"
