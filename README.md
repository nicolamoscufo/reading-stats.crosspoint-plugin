# Reading Stats (Offline) — CrossPoint Reader plugin

A **100% local and offline** reading-statistics plugin for
[CrossPoint Reader](https://crosspointreader.com), designed for the BOOX Picco
(480×800) and any other CrossPoint device with the plugin system.

No server, no account, no cloud, no telemetry. Everything is computed from the
session log that CrossPoint already writes to the microSD
(`/.crosspoint/reading_sessions.jsonl`).

<p align="center">
  <img src="docs/screenshots/app-overview-en.png" alt="Reading Stats native app — Overview (English)" width="240">
  <img src="docs/screenshots/app-calendar-en.png" alt="Reading Stats native app — Calendar (English)" width="240">
  <img src="docs/screenshots/app-books-en.png" alt="Reading Stats native app — Books (English)" width="240">
</p>
<p align="center"><em>Native Dessen app on BOOX Picco (480×800), English UI, real session log.</em></p>

## Features

### Native on-device app (Dessen)

On CrossPoint builds with the **Dessen** runtime enabled (latest `develop` and
next releases), opening **Home → Plugins → Reading Stats (Offline)** runs the
bundled native `app.bin`:

- **Overview** — total reading time, active days and sessions, today, current
  streak and longest streak, books started/finished, daily average, current-week
  bar chart (Mon–Sun) and time-of-day distribution with peak hour.
- **Calendar** — 20-week Monday-first reading heatmap with month labels and
  tappable day detail, this-week/this-month totals, active days, longest streak
  and a by-weekday chart.
- **Books** — all-history started/finished counts plus the 16 most recently read
  books with total time, sessions, furthest progress and progress bars, paged
  with touch buttons or Prev/Next keys.
- **Touch and buttons** — tap tabs, swipe left/right to change tab, `Confirm`
  cycles tabs, `Prev`/`Next` page on Books. Back exits to the plugin list.
- **Offline and instant** — reads the session log directly on the device at
  launch; no WebUI, browser or Wi-Fi needed. English/Italian labels follow the
  reader's UI language.

### Web dashboard (WebUI)

The browser dashboard remains available under **Plugins → Reading Stats
(Offline)** in the reader's WebUI:

- total time, daily goal, current/longest streak, per-book progress;
- 30-day chart, 20-week heatmap, monthly history, time-of-day and weekday
  distribution, 15 achievements, recent sessions and tappable day details;
- complete CSV export and an optional offline 480×800 summary image;
- bilingual IT/EN UI with automatic detection and manual toggle.

<p align="center">
  <img src="docs/screenshots/dashboard-mobile-en.png" alt="Reading Stats web dashboard on mobile (English)" width="300">
  <img src="docs/screenshots/dashboard-desktop-en.png" alt="Reading Stats web dashboard on desktop (English)" width="520">
</p>
<p align="center"><em>Web dashboard with synthetic demo data.</em></p>

On older CrossPoint builds without Dessen, the plugin falls back to the
on-device README dashboard written by the WebUI (or paged plain text from the
plugin menu). The native Dessen app takes precedence whenever `app.bin` can run.

## Install

### From Plugin Hub

1. On the reader enable **Settings → Connectivity → Plugins**.
2. Open **Home → Plugins → Plugin Hub** and find **Reading Stats (Offline)** in
   Community Plugins; install or update it.
3. Open it from **Home → Plugins → Reading Stats (Offline)**.
   - With Dessen-enabled firmware: the native app starts immediately.
   - Otherwise: use the WebUI dashboard and the README fallback.

### Manual installation

Copy the payload folder `reading-stats.crosspoint-plugin/` to
`/.crosspoint/plugins/reading-stats/` on the microSD (or
`/plugins/reading-stats/`). The folder name and `manifest.json → name` must be
`reading-stats`. Enable plugins in Settings.

The native app needs a CrossPoint build with `CROSSPOINT_DESSEN_APPS=1` (on
latest `develop`). Without it, `app.bin` is ignored and the plugin still works
as a WebUI dashboard with README fallback.

## How it works

- **Source:** `/.crosspoint/reading_sessions.jsonl` on the microSD. The Dessen
  app streams it with ranged reads in two passes (all-history counts, recent
  books, calendar days, hourly histogram); it never modifies the log.
- **Privacy:** zero outbound requests, no accounts, no telemetry. The runtime
  `plugin.js`/`core.js` contain no external URLs. The Dessen app declares no
  network usage and only reads the session log.
- **Storage:** WebUI preferences only in browser `localStorage` (language,
  daily goal, book sort). The app keeps no settings or cache.
- **Missing clock / future sessions:** without a valid clock the Today card shows
  `--` and "Clock unavailable"; future-dated sessions are ignored when the clock
  is valid.
- **No page counts:** the firmware log stores time and progress, not page turns,
  so the plugin reports time, sessions and progress.

## Repository layout

```text
.
├── .github/workflows/ci.yml
├── app/
│   ├── app.c                       Dessen C app source
│   ├── app.json                    Dessen store metadata
│   └── README.md                   app build/test notes
├── docs/screenshots/
├── tests/
│   ├── app.scenarios               Dessen screen walks
│   ├── golden/reading_stats/       screen-test goldens (480×800)
│   ├── fixtures/reading-log*       synthetic session logs for screen tests
│   ├── core.test.js
│   └── fixtures/reading_sessions.jsonl
├── tools/
│   ├── build-dessen-app.sh         build app.bin (RISC-V GCC + dessen SDK)
│   ├── test-dessen-app.sh          build + dsn screen tests
│   └── validate.mjs
├── README.md
├── LICENSE
├── CHANGELOG.md
├── package.json
└── reading-stats.crosspoint-plugin/   ← installable Plugin Hub payload
    ├── manifest.json
    ├── app.bin                     native Dessen app
    ├── plugin.js
    ├── core.js
    ├── style.css
    ├── README.md
    └── DETAILS.md
```

Only the direct-child `reading-stats.crosspoint-plugin/` directory is installed
by Plugin Hub; tests, app source and tooling stay outside the payload.

## Development

Web/plugin checks (Node.js 18+, no npm dependencies):

```bash
npm test          # unit tests for the statistics core
npm run validate  # Plugin Hub layout, manifest, app.bin header, privacy checks
npm run check     # both
```

Native Dessen app:

```bash
tools/build-dessen-app.sh   # RISC-V GCC + pinned dessen SDK -> payload app.bin
tools/test-dessen-app.sh    # rebuild + dsn screen tests (goldens, 3 sizes)
```

`tools/build-dessen-app.sh` finds `riscv32-esp-elf-gcc`,
`riscv64-unknown-elf-gcc` or `riscv32-unknown-elf-gcc`, or honours
`RISCV_PREFIX`. It clones the pinned dessen commit into `.cache/dessen` unless
`DESSEN_SDK` points at a checkout. `tools/test-dessen-app.sh` needs the `dsn`
CLI (`curl -fsSL https://raw.githubusercontent.com/Free-Ink/dessen-cli/main/install.sh | sh`).
The app is built for dessen API v1 / RV32IM and requests ~44 KB of guest memory
with an 8 KB stack.

## Publishing to Plugin Hub

This repository follows the
[Plugin Hub standalone-repository contract](https://github.com/crosspoint-reader/crosspoint-plugin-hub/blob/main/PLUGIN_HUB_CONTRACT.md):

- one public GitHub repository per plugin;
- one direct-child payload directory named `reading-stats.crosspoint-plugin/`;
- payload stem equals `manifest.json → name` (`reading-stats`);
- explicit `manifest.json → files` list with every runtime file (including
  `app.bin`);
- `compatibility` metadata for `crosspoint` / plugin API 1;
- stable three-part version in `manifest.json`.

To publish: push the repository, add the **`crosspoint-plugin`** topic, create a
non-draft GitHub Release matching `manifest.json → version` (for example
`v1.3.0`), and wait for the scheduled Plugin Hub catalog refresh. No Plugin Hub
pull request is required.

## License

[MIT](LICENSE) © 2026 Nicola Moscufo.

Reading Stats is an independent community plugin and is not affiliated with
CrossPoint Reader, Xteink or Onyx BOOX.
