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

## How to open it

1. On the reader enable **File Transfer** → **Join Network** (or **Create
   Hotspot** for a fully offline local network).
2. Open the address shown on the reader in a phone or computer browser.
3. Go to **Plugins** → **Reading Stats (Offline)**.

CrossPoint records a session when you read for at least 10 seconds and turn at
least one page forward. If no session exists yet, read a few pages and press
**Refresh**.

## Image for the Picco

Press **Save image for Picco** to generate the 480x800 4-gray BMP in
`/images/reading-stats.bmp`. Open it on the reader from **Browse Files → images**
— it is a static image and stays readable offline. Press the button again after
new reading sessions to refresh it.

## Data and privacy

- Source: `/.crosspoint/reading_sessions.jsonl` on the microSD.
- Processing: entirely in the browser; no external requests.
- Daily goal and sort preference are stored only in the browser `localStorage`.
- No cookies, tracking, accounts or third-party services.

## License

MIT — see the repository root `LICENSE`.
