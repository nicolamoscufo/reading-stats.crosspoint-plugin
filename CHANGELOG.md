# Changelog

All notable changes to Reading Stats (Offline) are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

## [1.3.0] — 2026-12-25

### Added

- **Native Dessen app** (`app.bin`) for CrossPoint firmware with the Dessen
  runtime: a real e-ink screen with **Overview**, **Calendar** and **Books**
  tabs, touch and button navigation, English/Italian labels, and a 20-week
  heatmap + weekday chart.
- Offline screen tests (`tests/app.scenarios`, goldens at 480×800, other sizes
  rendered during the walk) and a reproducible RISC-V C build script
  (`tools/build-dessen-app.sh`).
- New `tools/test-dessen-app.sh` and CI job for the Dessen app.

### Changed

- The plugin now ships a native `app.bin`; Dessen-enabled firmware launches it
  from **Home → Plugins → Reading Stats (Offline)** before the README/catalog.
- `manifest.json` payload includes `app.bin`; validation checks its Dessen
  header and memory budget.
- Refreshed plugin documentation and README; WebUI dashboard and README fallback
  remain for older firmware and browser use.

## [1.2.0] — 2026-12-24

### Added

- **On-device style selector** in the WebUI toolbar: **Minimal** (default) and
  **Full**.
- **Minimal on-device dashboard**: short lines that fit the small e-ink screen,
  bold key figures and headings, no ornaments, compact sections (total, today +
  goal, streak, books, last 14 days, achievements, recent sessions).

### Changed

- Default on-device dashboard is now the clean minimal layout; the previous
  detailed version is available as **Full**.

## [1.1.0] — 2026-12-24

### Changed

- Redesigned the on-device experience around the **plugin menu**: opening
  **Home → Plugins → Reading Stats (Offline)** now shows a readable paged
  dashboard directly in the reader's own font, with **bold headings** and short
  sections (total, today + goal, streak, books with progress, last 14 days,
  achievements, recent sessions).
- The dashboard is written automatically into the plugin's local `README.md`
  whenever the WebUI dashboard is opened; the toolbar button **Update Picco
  summary** forces a refresh and previews the text.
- Removed the unreadable 480×800 image pages and their `/images/reading-stats/`
  output; no need to browse images. `/images/reading-stats.bmp` is no longer
  written by the plugin.

## [1.2.0] — 2026-12-24

### Added

- **On-device style selector** in the WebUI toolbar: **Minimal** (default) and
  **Full**.
- **Minimal on-device dashboard**: short lines that fit the small e-ink screen,
  bold key figures and headings, no ornaments, compact sections (total, today +
  goal, streak, books, last 14 days, achievements, recent sessions).

### Changed

- Default on-device dashboard is now the clean minimal layout; the previous
  detailed version is available as **Full**.

## [1.1.0] — 2026-12-24

### Changed

- Replaced the plain-text on-device summary with a **4-page graphical dashboard**
  rendered for the 480×800 4-gray e-ink screen:
  `01-overview.bmp`, `02-calendar.bmp`, `03-books.bmp`, `04-achievements.bmp`
  in `/images/reading-stats/`. Open the first page from **Browse Files → images →
  reading-stats** and swipe left/right to change page (native image viewer
  sibling navigation).
- Graphical pages include cards, charts, heatmap calendar, progress bars,
  achievement badges and crisp vector typography, in Italian and English.
- `/images/reading-stats.bmp` is kept as a page-1 shortcut; the plugin README is
  now a short pointer to the graphical dashboard.
- Dashboard toolbar button now regenerates all four pages plus the page-1
  shortcut and shows previews of the four pages.

## [1.0.1] — 2026-12-24

### Added

- **On-device stats on the Picco**: opening the dashboard now automatically writes
  a paged plain-text summary (summary, last 14 days, monthly history, books,
  achievements, recent sessions) into the plugin's `README.md`, which the reader
  displays natively from **Home → Plugins → Reading Stats (Offline)** with no
  browser and no Wi-Fi.
- The 480×800 BMP at `/images/reading-stats.bmp` is refreshed automatically at
  the same time; the toolbar button now updates both on-device files and shows a
  preview.
- New on-device hint in the dashboard and localized README summary (IT/EN).

### Tests

- Added unit coverage for the on-device plain-text report, localization, goal
  text and the 16 KiB README size cap.

## [1.0.0] — 2026-12-24

### Added

- 100% offline dashboard for CrossPoint reading sessions
  (`/.crosspoint/reading_sessions.jsonl`), computed entirely in the browser.
- Total reading time, today's time, configurable daily goal, current and
  longest streak.
- Books started/finished, per-book rounding time and progress bars.
- Last 30 days chart, 20-week reading calendar, monthly history, hour-of-day
  and weekday distributions.
- 15 unlockable achievements.
- Recent sessions list and tappable day detail.
- Complete CSV export: summary, daily, monthly, books and all sessions.
- 480×800 2-bit (4 gray levels) BMP e-ink summary saved to
  `/images/reading-stats.bmp` for offline reading on the device.
- Italian and English interface with automatic detection and IT/EN toggle.
- Zero external requests, accounts, telemetry, or cookies.
- Node test suite and Plugin Hub layout validation tooling.
