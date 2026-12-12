#!/usr/bin/env bash
# Setup for Claude Code on the web / mobile. Repo tooling only.
# Anthropic-hosted VM: Ubuntu 24.04, x86_64, runs as root, uv preinstalled.
# Paste into the environment's setup script field:  bash scripts/cloud-setup.sh
# Keep it under ~5 minutes and exit 0.
set -euo pipefail

# Match .nvmrc (package.json engines wants 24.x).
want_node=$(tr -d 'v' < .nvmrc | cut -d. -f1)
[ "$(node -v | tr -d 'v' | cut -d. -f1)" = "$want_node" ] || { npm i -g n && n "$want_node"; }

# npm ci runs "prepare", which sets core.hooksPath to .githooks.
npm ci
(cd functions && npm ci)

# gitleaks: the pre-commit hook needs it. /usr/local/bin is on PATH in sessions.
if ! command -v gitleaks >/dev/null; then
  tag=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/gitleaks/gitleaks/releases/latest | sed 's#.*/tag/##')
  base="https://github.com/gitleaks/gitleaks/releases/download/${tag}"
  archive="gitleaks_${tag#v}_linux_x64.tar.gz"
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/$archive" "$base/$archive"
  curl -fsSL -o "$tmp/checksums.txt" "$base/gitleaks_${tag#v}_checksums.txt"
  # Install only an archive that matches the release's published checksum.
  (cd "$tmp" && grep " ${archive}$" checksums.txt | sha256sum -c -)
  tar -xzf "$tmp/$archive" -C /usr/local/bin gitleaks
  rm -rf "$tmp"
fi

node -v && gitleaks version && git config core.hooksPath
