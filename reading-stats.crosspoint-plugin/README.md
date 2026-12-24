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
- Italian and English UI (automatic detection + IT/EN toggle).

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

## View stats directly on the reader (offline)

The firmware plugin API does not allow custom dynamic screens on the e-ink
display, so the plugin uses the two native on-device surfaces:

- **Home → Plugins → Reading Stats (Offline)** opens a paged plain-text
  summary (total, today, streak, books, last 14 days, monthly history,
  achievements, recent sessions) in the reader's native text viewer. The plugin
  writes this summary into its own `README.md` automatically whenever you open
  the dashboard in the local WebUI.
- **Browse Files → images → reading-stats.bmp** opens a 480×800 2-bit
  (4 gray levels) summary sheet, also refreshed automatically.

Nothing is needed on the device to read them afterwards: both files stay on the
microSD and work fully offline. To refresh after new reading sessions, open the
dashboard once from **File Transfer → Join Network** (or **Create Hotspot**);
it updates the on-device text summary and the image automatically. The button
**Update files for Picco** forces the update from the browser.

## How to open the dashboard

1. On the reader enable **File Transfer** → **Join Network** (or **Create
   Hotspot** for a fully offline local network).
2. Open the address shown on the reader in a phone or computer browser.
3. Go to **Plugins** → **Reading Stats (Offline)**.

CrossPoint records a session when you read for at least 10 seconds and turn at
least one page forward. If no session exists yet, read a few pages and press
**Refresh**.

## Image and text summary for the Picco

Opening the dashboard automatically refreshes both `/images/reading-stats.bmp`
(480×800, 4 gray levels) and the on-device summary in `README.md`. The
**Update files for Picco** button forces a refresh and shows a preview.

## Data and privacy

- Source: `/.crosspoint/reading_sessions.jsonl` on the microSD.
- Processing: entirely in the browser; no external requests.
- Daily goal and sort preference are stored only in the browser `localStorage`.
- No cookies, tracking, accounts or third-party services.

## License

MIT — see the repository root `LICENSE`.
