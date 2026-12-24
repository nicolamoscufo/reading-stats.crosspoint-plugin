# Reading Stats (Offline) — CrossPoint Reader plugin

A **100% local and offline** reading-stats dashboard for
[CrossPoint Reader](https://crosspointreader.com), designed for the BOOX Picco
(480×800, 4 gray levels) and any other CrossPoint device with the plugin system.

No server, no account, no cloud, no telemetry: the plugin reads the session
history that CrossPoint already writes to the microSD
(`/.crosspoint/reading_sessions.jsonl`) and computes everything in the browser
served by the reader's own WebUI.

<p align="center">
  <img src="docs/screenshots/dashboard-mobile-en.png" alt="Reading Stats dashboard on mobile (English)" width="300">
  <img src="docs/screenshots/picco-01-overview.png" alt="Picco on-device graphical dashboard — overview page" width="300">
</p>
<p align="center">
  <img src="docs/screenshots/picco-02-calendar.png" alt="Picco on-device page 2 — calendar and trends" width="210">
  <img src="docs/screenshots/picco-03-books.png" alt="Picco on-device page 3 — books" width="210">
  <img src="docs/screenshots/picco-04-achievements.png" alt="Picco on-device page 4 — achievements" width="210">
</p>
<p align="center">
  <img src="docs/screenshots/dashboard-desktop-en.png" alt="Reading Stats dashboard on desktop (English)" width="720">
</p>
<p align="center"><em>Repository screenshots use synthetic demo data and the English interface.</em></p>

## Features

- **Overview** — total reading time, today's time with optional daily goal,
  current streak and longest streak, books started/finished, average per active
  day, last 7 days, best day and best session.
- **Daily & calendar** — 30-day bar chart and a 20-week Monday-first heatmap,
  both tappable for a day-by-day detail (duration, sessions, book titles).
- **Monthly history** — chronological monthly totals with sessions and active
  days.
- **Time patterns** — reading time by hour of day and by weekday.
- **Books** — started/finished counts, per-book time, sessions, progress bar and
  last-read date, sortable by time, recency, progress or title.
- **Achievements** — 15 milestones for hours read, finished books, streaks and
  long sessions.
- **Recent sessions** — latest 8 sessions with date, duration and progress.
- **Complete CSV export** — summary, daily rows, monthly rows, books and
  **all** sessions (not just the visible ones).
- **On-device graphical dashboard (offline)** — on every dashboard open the plugin
  renders **4 graphical 480×800 pages** (2-bit, 4 gray levels) to
  `/images/reading-stats/`: **overview**, **calendar & trends**, **books**, and
  **achievements**, with charts, progress bars, icon badges and vector typography.
  Open `01-overview.bmp` on the Picco from **Browse Files → images →
  reading-stats** and **swipe left/right** through the four pages — no browser and
  no Wi-Fi needed. A page-1 shortcut is kept at `/images/reading-stats.bmp`.
- **Bilingual IT/EN** — automatic browser-language detection plus a manual
  IT/EN toggle; preference kept in `localStorage`.
- **Privacy** — zero outbound requests. No `http://`/`https://` URLs in runtime
  code; all data stays on the device and in the browser tab.
- **No dependencies** — plain vanilla JS, CSS and a UMD core that also runs in
  Node for tests.

## Install

### From Plugin Hub (recommended, after release)

1. On the reader enable **Settings → Connectivity → Plugins**.
2. Open **Home → Plugins → Plugin Hub**, find **Reading Stats (Offline)** in
   Community Plugins and install it.
3. Open **File Transfer → Join Network** (or **Create Hotspot** for a fully
   offline local network), open the reader's WebUI in a browser and go to
   **Plugins → Reading Stats (Offline)**.

### Manual installation

Copy the payload folder `reading-stats.crosspoint-plugin/` to
`/.crosspoint/plugins/reading-stats/` on the microSD (or `/plugins/reading-stats/`).
The folder name and `manifest.json → name` must be `reading-stats`.
Enable plugins in Settings and open the dashboard from the WebUI **Plugins**
page.

## How it works

- **Data source:** `/.crosspoint/reading_sessions.jsonl` on the microSD,
  downloaded through the local WebUI endpoint `/download?path=...`.
  CrossPoint records a session when at least 10 active seconds and a forward
  page turn happen; `from`/`to` are whole-book progress in basis points
  (`0..10000`). The firmware does not store page counts, so the plugin reports
  time and progress, not a synthetic page count.
- **Language:** the interface detects the browser language (`it` vs other →
  English) and exposes an **IT/EN** toggle. The generated BMP and CSV follow the
  selected language.
- **Offline:** the plugin is browser-side and works inside the reader's local
  WebUI, including in **Create Hotspot** mode with no Internet connection. The
  four graphical pages in `/images/reading-stats/` are static 2-bit BMPs stored on
  the SD card, viewable on the Picco with no browser and no connection through the
  native image viewer (which supports swiping between sibling images). The
  firmware plugin API has no custom dynamic e-ink screen; these pages are the
  graphical on-device interface. Open the local dashboard once after new reading
  sessions to regenerate all four pages automatically.
- **Storage:** only `localStorage` preferences (language, daily goal, book sort).
  No data is uploaded anywhere.

## Repository layout

```text
reading-stats.crosspoint-plugin/
├── .github/workflows/ci.yml
├── docs/screenshots/
├── tests/
│   ├── core.test.js
│   └── fixtures/reading_sessions.jsonl
├── tools/validate.mjs
├── README.md
├── LICENSE
├── CHANGELOG.md
├── package.json
└── reading-stats.crosspoint-plugin/   ← installable Plugin Hub payload
    ├── manifest.json
    ├── plugin.js
    ├── core.js
    ├── style.css
    ├── README.md
    └── DETAILS.md
```

Only the direct-child `reading-stats.crosspoint-plugin/` directory is installed
by Plugin Hub; tests, tooling, screenshots and repository docs stay outside the
payload.

## Development

Requires Node.js 18+ (no npm dependencies to install):

```bash
npm test          # unit tests for the statistics core
npm run validate  # check Plugin Hub layout, manifest, files and privacy rules
npm run check     # both
```

`core.js` is a UMD module: it attaches `ReadingStatsCore` in the browser and
exports the same API via `module.exports` in Node. The fixture under
`tests/fixtures/` contains only synthetic reading sessions (no personal data).

## Publishing to Plugin Hub

This repository already follows the
[Plugin Hub standalone-repository contract](https://github.com/crosspoint-reader/crosspoint-plugin-hub/blob/main/PLUGIN_HUB_CONTRACT.md):

- one public GitHub repository per plugin;
- one direct-child payload directory named `reading-stats.crosspoint-plugin/`;
- payload stem equals `manifest.json → name` (`reading-stats`);
- explicit `manifest.json → files` list with every runtime file;
- `compatibility` metadata for `crosspoint` / plugin API 1;
- stable three-part version `1.0.0` in `manifest.json`.

To publish:

1. Push this repository publicly (suggested name:
   `reading-stats.crosspoint-plugin`).
2. Add the GitHub topic **`crosspoint-plugin`**.
3. Create a non-draft, non-prerelease GitHub Release with tag **`v1.0.0`**
   matching `manifest.json → version`.
4. Wait for the scheduled Plugin Hub catalog refresh (every 3 hours) or ask a
   maintainer to trigger it.

No Plugin Hub pull request is required.

## License

[MIT](LICENSE) © 2026 Nicola Moscufo.

Reading Stats is an independent community plugin and is not affiliated with
CrossPoint Reader, Xteink or Onyx BOOX.
