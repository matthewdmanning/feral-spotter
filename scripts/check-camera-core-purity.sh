#!/usr/bin/env bash
# Fails if the shared Android camera core imports Expo or React Native.
# The core (modules/native-identification-camera/android/core/) is compiled by
# both the Expo module and the standalone app in apps/feral-camera-android, and
# the standalone app has neither dependency.
# Usage: bash scripts/check-camera-core-purity.sh (from the repository root)
set -euo pipefail

CORE="modules/native-identification-camera/android/core"
if grep -rnE '^import (expo\.|com\.facebook\.react)' "$CORE"; then
  echo "error: $CORE must not import expo.* or com.facebook.react.*" >&2
  exit 1
fi
echo "camera core is free of Expo and React Native imports"
