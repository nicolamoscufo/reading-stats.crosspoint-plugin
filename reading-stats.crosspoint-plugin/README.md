# Reading Stats (Offline)

**100% local and offline reading statistics for CrossPoint Reader.**
No server, no account, no cloud, no outbound network requests: the plugin reads
the session history that CrossPoint already saves on the microSD.

## What it shows (English)

- Total reading time, today's time and a configurable daily goal.
- Current streak and longest streak of consecutive days.
- Books started, books finished, time and progress for each book.
- Last 30 days chart and a 20-week reading calendar.
- Monthly history, hour-of-day and weekday distribution.
- 15 unlockable achievements, recent sessions and tappable day details.
- Complete CSV export (summary, daily, monthly, books and all sessions).
- **E-ink image**: creates a 480x800 2-bit (4 gray levels) BMP and saves it to
  `/images/reading-stats.bmp`, readable offline on the device from
  **Browse Files → images → reading-stats.bmp**.
- Italian and English UI and on-device dashboard (automatic detection + IT/EN toggle).

## Come funziona (Italiano)

- Legge `/.crosspoint/reading_sessions.jsonl` dalla microSD.
- Calcola tutto nel browser della WebUI locale: nessun dato lascia il Picco.
- Mostra tempo totale e giornaliero, obiettivo giornaliero, serie attuale e
  record, libri iniziati/finiti con progresso, ultimi 30 giorni, calendario
  ultime 20 settimane, cronologia mensile, fasce orarie, giorni della
  settimana, 15 traguardi, ultime sessioni e dettaglio del giorno al tocco.
- Esporta un CSV completo e genera una scheda immagine 480x800 a 4 livelli di
  grigio in `/images/reading-stats.bmp`, leggibile sul Picco senza Wi-Fi.
- Interfaccia in italiano e inglese con rilevamento automatico e pulsante IT/EN.

## View stats directly from the plugin menu (offline)

On the e-ink display, open **Home → Plugins → Reading Stats (Offline)**. The
reader's native plugin text viewer opens a paged dashboard rendered in your
**reading font** (Libron/Noto/etc. at your reader font size), with **bold
headings** and a clean compact layout:

- updated time and period
- total reading time, sessions, active days, daily average
- current streak and record, last 7 days
- today's time and daily goal status
- books started/finished with per-book progress, time and sessions
- last 14 days (day-by-day reading time)
- achievements unlocked and next targets
- recent sessions with time, duration and progress
- short refresh instructions

The plugin writes this dashboard into its own `README.md` automatically whenever
you open the WebUI dashboard (or press **Update Picco summary**). It stays on the
microSD and updates only when you open the local dashboard; no browser or Wi-Fi
is needed to read it. **Minimal** style is the default (short lines, bold key
figures, no ornaments); a **Full** style with more sections is available from the
style selector in the WebUI toolbar. The firmware plugin API does not allow
custom dynamic screens on the e-ink display, so this native text dashboard is the
on-device interface; the browser dashboard remains available for charts and CSV
export.

## How to open the dashboard

1. On the reader enable **File Transfer** → **Join Network** (or **Create
   Hotspot** for a fully offline local network).
2. Open the address shown on the reader in a phone or computer browser.
3. Go to **Plugins** → **Reading Stats (Offline)**.

CrossPoint records a session when you read for at least 10 seconds and turn at
least one page forward. If no session exists yet, read a few pages and press
**Refresh**.

## On-device dashboard refresh

Opening the browser dashboard automatically rewrites the on-device dashboard in
`README.md` (visible at **Home → Plugins → Reading Stats (Offline)**). The
**Update Picco summary** button forces a refresh and shows a preview of the
text that will appear on the reader.

## Data and privacy

- Source: `/.crosspoint/reading_sessions.jsonl` on the microSD.
- Processing: entirely in the browser; no external requests.
- Daily goal and sort preference are stored only in the browser `localStorage`.
- No cookies, tracking, accounts or third-party services.

## License

MIT — see the repository root `LICENSE`.
