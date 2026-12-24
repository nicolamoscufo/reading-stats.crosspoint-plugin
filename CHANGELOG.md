# Changelog

All notable changes to Reading Stats (Offline) are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/).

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
