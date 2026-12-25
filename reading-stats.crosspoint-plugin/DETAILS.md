# Reading Stats (Offline)

A completely local reading-statistics plugin for CrossPoint Reader. It reads the
session history stored by the firmware on the microSD
(`/.crosspoint/reading_sessions.jsonl`) and computes every statistic on the
device or in the browser served by the reader's own WebUI.

- Works in **Join Network** or **Create Hotspot** mode: no Internet connection,
  no account, no external server, no telemetry.
- **Native Dessen app** (Home → Plugins → Reading Stats): Overview, Calendar
  and Books tabs drawn with the reader's fonts; touch and buttons; English and
  Italian; reads the log on launch without WebUI or Wi-Fi.
- **Web dashboard**: total time, daily goal, current/longest streak, books
  started/finished, 30-day chart, 20-week calendar, monthly history, time-of-day
  and weekday distribution, 15 achievements, recent sessions, day details and
  complete CSV export.
- **Fallback on older firmware**: the WebUI writes a paged readable dashboard
  into the plugin's `README.md`, shown by the native text viewer.

The plugin never modifies the session log and makes no network requests.
