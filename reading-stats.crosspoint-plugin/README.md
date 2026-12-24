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
- Italian and English UI and on-device pages (automatic detection + IT/EN toggle).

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
display, so the plugin renders a **4-page graphical dashboard** sized for the
480×800 4-gray screen and stores it on the microSD:

```text
/images/reading-stats/
  01-overview.bmp       totals, today + goal, streak, last 14 days, best session
  02-calendar.bmp       20-week reading calendar, last 30 days, monthly history
  03-books.bmp          book cards with progress bars, recent sessions
  04-achievements.bmp   hour/weekday charts and achievements
```

Open **Browse Files → images → reading-stats → 01-overview.bmp** on the device.
The reader's image viewer loads the sibling pages: **swipe left/right** (or use
the side buttons) to move through the four pages. Everything is stored locally
and works completely offline, with no browser and no Wi-Fi.

The plugin also writes a short pointer into its own `README.md`, so selecting
**Home → Plugins → Reading Stats (Offline)** tells you where the graphical
dashboard is; `/images/reading-stats.bmp` is updated with page 1 as a shortcut.

The pages are regenerated automatically whenever you open the dashboard in the
reader's local WebUI from **File Transfer → Join Network** (or **Create
Hotspot**). The **Update Picco pages** button forces a refresh from the browser
and shows previews of all four pages.

## How to open the dashboard

1. On the reader enable **File Transfer** → **Join Network** (or **Create
   Hotspot** for a fully offline local network).
2. Open the address shown on the reader in a phone or computer browser.
3. Go to **Plugins** → **Reading Stats (Offline)**.

CrossPoint records a session when you read for at least 10 seconds and turn at
least one page forward. If no session exists yet, read a few pages and press
**Refresh**.

## Graphical pages for the Picco

Opening the dashboard automatically regenerates the four 480×800 2-bit (4 gray
levels) pages in `/images/reading-stats/` plus the page-1 shortcut
`/images/reading-stats.bmp`. The **Update Picco pages** button forces a refresh
and shows previews of all four pages.

## Data and privacy

- Source: `/.crosspoint/reading_sessions.jsonl` on the microSD.
- Processing: entirely in the browser; no external requests.
- Daily goal and sort preference are stored only in the browser `localStorage`.
- No cookies, tracking, accounts or third-party services.

## License

MIT — see the repository root `LICENSE`.
