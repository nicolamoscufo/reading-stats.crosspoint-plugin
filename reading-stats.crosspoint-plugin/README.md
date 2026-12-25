# Reading Stats (Offline)

**100% local and offline reading statistics for CrossPoint Reader.** No server,
no account, no cloud, no outbound network requests: it reads the session
history that CrossPoint already saves on the microSD.

## Native on-device app (Dessen)

On CrossPoint firmware with the Dessen runtime, opening
**Home → Plugins → Reading Stats (Offline)** starts a native e-ink app:

- **Overview**: total reading time, active days, sessions, today, current and
  longest streak, books started/finished, daily average, this-week chart and
  time-of-day distribution.
- **Calendar**: 20-week heatmap, tappable day detail, week/month totals and a
  by-weekday chart.
- **Books**: all-history started/finished counts and the 16 most recent books
  with time, sessions, progress and paging.
- Touch and buttons are supported; labels follow the reader language (EN/IT).
- Works offline without opening the WebUI. Back returns to the plugin list.

On older firmware without Dessen, the plugin falls back to the WebUI dashboard
and paged README text.

## Web dashboard

Open **File Transfer → Join Network** (or **Create Hotspot** for a fully offline
local network), open the reader address in a browser and go to
**Plugins → Reading Stats (Offline)**:

- total time, daily goal, current/longest streak, books with progress;
- 30-day chart, 20-week calendar, monthly history, hour/weekday distribution;
- 15 achievements, recent sessions, tappable day details, CSV export;
- bilingual English/Italian UI.

## Data and privacy

- Source: `/.crosspoint/reading_sessions.jsonl` on the microSD.
- Processing: entirely on the device (Dessen app) or in the local WebUI page.
- No cookies, tracking, accounts, or third-party services.

## License

MIT — see the repository root `LICENSE`.
