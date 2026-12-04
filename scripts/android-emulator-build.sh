#!/usr/bin/env bash
# Builds a debug APK for an x86_64 Android emulator that targets Android 17
# (API 37). See docs/agents/builds.md#emulator-builds.
#
#   local   Firebase Local Emulator Suite only (demo-feral-spotter project).
#   online  Live Firebase, sign-in, consent records, analytics and maps,
#           with the settings pulled from the GitHub development environment.
set -euo pipefail

MODE=${1:-local}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEMO_PROJECT=demo-feral-spotter
CONFIG="$ROOT/google-services.json"

cd "$ROOT"

is_demo_config() {
  grep -q "\"project_id\": \"$DEMO_PROJECT\"" "$CONFIG"
}

case "$MODE" in
  local)
    # A demo- project exists only in the emulators, so this build cannot
    # reach live Firebase. Refuse to build over a real native config.
    if [[ -f "$CONFIG" ]]; then
      if ! is_demo_config; then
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
    ;;
  online)
    if [[ ! -f "$CONFIG" ]] || is_demo_config; then
      echo "An online build needs the app's real google-services.json."
      echo "Put it in the repo root, then run this script again."
      exit 1
    fi
    node scripts/check-online-env.mjs
    ;;
  *)
    echo "Usage: $0 [local|online]"
    exit 1
    ;;
esac

npx expo prebuild --clean --platform android

cd android
./gradlew assembleDebug \
  -PreactNativeArchitectures=x86_64 \
  --init-script "$ROOT/scripts/gradle/target-sdk-37.gradle"

echo "APK ($MODE): android/app/build/outputs/apk/debug/app-debug.apk"
