#!/usr/bin/env bash
# Build the Dessen app and run its screen walks against the committed goldens.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DSN="${DSN:-$(command -v dsn || true)}"
if [ -z "$DSN" ] && [ -x "$HOME/.local/bin/dsn" ]; then DSN="$HOME/.local/bin/dsn"; fi
if [ -z "$DSN" ] || [ ! -x "$DSN" ]; then
  echo "dsn (Dessen CLI) not found. Install: curl -fsSL https://raw.githubusercontent.com/Free-Ink/dessen-cli/main/install.sh | sh" >&2
  exit 1
fi
"$ROOT/tools/build-dessen-app.sh" >/dev/null
"$DSN" test --no-build "$ROOT/reading-stats.crosspoint-plugin/app.bin" "$ROOT/tests/app.scenarios"
