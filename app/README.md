# Dessen app — Reading Stats (native e-ink UI)

`app.c` is a freestanding C Dessen app built for the RV32IM ABI v1 runtime
shipped in CrossPoint Reader builds with `CROSSPOINT_DESSEN_APPS=1`.

- Reads `/.crosspoint/reading_sessions.jsonl` in chunks with `dsn_fs_read_at`;
  never writes to the log and makes no network calls.
- Tabs: **Overview** (hero total, today, streak, books, average, this week,
  hourly distribution), **Calendar** (20-week heatmap, month/week summary,
  weekday chart), **Books** (all-history started/finished + recent 16 books
  with progress, paged).
- Touch and buttons: tab taps, swipes, `Confirm` cycles tabs, `Prev`/`Next`
  page on Books (or switch tabs on the other tabs).
- English/Italian labels are chosen from `dsn_locale`.

## Build

`app.bin` is committed in the plugin payload so users never need a toolchain.

```sh
tools/build-dessen-app.sh          # rebuilds reading-stats.crosspoint-plugin/app.bin
```

The script finds `riscv32-esp-elf-gcc` (PlatformIO), `riscv64-unknown-elf-gcc`
or `riscv32-unknown-elf-gcc`, or uses `RISCV_PREFIX`. It clones the pinned
dessen commit into `.cache/dessen` unless `DESSEN_SDK` points at a checkout.
The app links with an 8 KB stack and requests ~44 KB of app memory (fits the
64 KB guest limit and the C3 128 KB cap).

## Screen tests

```sh
tools/test-dessen-app.sh           # rebuilds and runs dsn test against goldens
```

Screen walks and fixtures live in `tests/app.scenarios`, `tests/fixtures/reading-log*`
and `tests/golden/reading_stats/`. The fixed test clock is 2025-11-24 16:00 UTC.
