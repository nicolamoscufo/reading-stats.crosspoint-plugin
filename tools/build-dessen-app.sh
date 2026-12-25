#!/usr/bin/env bash
# Build the native Dessen app (app/app.c) into the plugin payload.
#
# Needs a RISC-V bare-metal GCC (rv32im) and a Free-Ink/dessen checkout.
# DESSEN_SDK can point at an existing checkout; otherwise the pinned commit is
# cloned into .cache/dessen. Set RISCV_PREFIX to choose the compiler explicitly.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/reading-stats.crosspoint-plugin/app.bin}"
DESSEN_REF="${DESSEN_REF:-015fbc04d2f94c95dbe57682c9057fba2f7336f9}"
DESSEN_REPO="${DESSEN_REPO:-https://github.com/Free-Ink/dessen.git}"
DESSEN_SDK="${DESSEN_SDK:-$ROOT/.cache/dessen}"

if [ ! -f "$DESSEN_SDK/sdk/dessen.h" ]; then
  mkdir -p "$(dirname "$DESSEN_SDK")"
  git clone --quiet --filter=blob:none "$DESSEN_REPO" "$DESSEN_SDK"
  git -C "$DESSEN_SDK" fetch --quiet --depth 1 origin "$DESSEN_REF" || true
  git -C "$DESSEN_SDK" checkout --quiet --detach "$DESSEN_REF"
fi

find_tool() {
  if [ -n "${RISCV_PREFIX:-}" ]; then
    if [ -x "${RISCV_PREFIX}gcc" ]; then printf '%s' "$RISCV_PREFIX"; return; fi
    echo "RISCV_PREFIX=${RISCV_PREFIX} has no gcc" >&2
    exit 1
  fi
  for candidate in \
    "$HOME/.platformio/tools/toolchain-riscv32-esp/bin/riscv32-esp-elf-" \
    riscv32-esp-elf- riscv64-unknown-elf- riscv32-unknown-elf-; do
    if command -v "${candidate}gcc" >/dev/null 2>&1; then printf '%s' "$candidate"; return; fi
    if [ -x "${candidate}gcc" ]; then printf '%s' "$candidate"; return; fi
  done
  echo "No RISC-V GCC found. Install gcc-riscv64-unknown-elf or set RISCV_PREFIX." >&2
  exit 1
}
RISCV="$(find_tool)"
OBJCOPY="${RISCV}objcopy"
if ! command -v "$OBJCOPY" >/dev/null 2>&1; then OBJCOPY="${RISCV}objcopy"; fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
ELF="$TMP/app.elf"
"${RISCV}gcc" -march=rv32im -mabi=ilp32 -Os -ffreestanding -nostdlib -mno-relax \
  -fno-tree-loop-distribute-patterns -Wall -Wextra \
  -I "$DESSEN_SDK/sdk" -T "$DESSEN_SDK/sdk/app.ld" -Wl,--no-warn-rwx-segments \
  -Wl,--defsym=APP_STACK=8192 \
  "$DESSEN_SDK/sdk/crt0.S" "$DESSEN_SDK/sdk/rt.c" "$ROOT/app/app.c" -o "$ELF"
"$OBJCOPY" -O binary "$ELF" "$OUT"

python3 - "$OUT" <<'PY'
import struct, sys
path = sys.argv[1]
data = open(path, 'rb').read()
if len(data) < 16:
    raise SystemExit(f'{path}: image too short')
magic, mem_size, entry, api = struct.unpack('<IIII', data[:16])
if magic != 0x314e5344:
    raise SystemExit(f'{path}: bad Dessen magic {magic:#x}')
if (api & 0x7fffffff) != 1:
    raise SystemExit(f'{path}: unsupported Dessen API version {api:#x}')
if mem_size < len(data) or mem_size > 64 * 1024:
    raise SystemExit(f'{path}: memory request {mem_size} out of range for image {len(data)}')
print(f'built {path}: {len(data)} bytes, {mem_size} bytes app memory, API v{api & 0x7fffffff}')
PY
