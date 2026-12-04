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
  curl -fsSL "https://github.com/gitleaks/gitleaks/releases/download/${tag}/gitleaks_${tag#v}_linux_x64.tar.gz" \
    | tar -xz -C /usr/local/bin gitleaks
fi

node -v && gitleaks version && git config core.hooksPath
