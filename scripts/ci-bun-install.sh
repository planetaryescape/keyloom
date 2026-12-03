#!/usr/bin/env bash
set -euo pipefail

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

export NO_COLOR=1
if bun install --frozen-lockfile 2>&1 | tee "$scratch/install.log"; then
  exit 0
else
  status=$?
fi

if ! grep -q '^error: IntegrityCheckFailed extracting tarball from ' "$scratch/install.log"; then
  exit "$status"
fi

echo '::warning::Bun rejected a package tarball. Retrying once with an empty cache.'
bun install --frozen-lockfile --cache-dir="$scratch/cache"
