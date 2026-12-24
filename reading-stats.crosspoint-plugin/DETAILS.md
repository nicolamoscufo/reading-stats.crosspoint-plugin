# Reading Stats (Offline)

A completely local statistics dashboard for CrossPoint Reader. It reads the
reading-session history already stored by the firmware on the microSD
(`/.crosspoint/reading_sessions.jsonl`) and computes everything in the browser
served by the reader's own WebUI.

- Works in **Join Network** or **Create Hotspot** mode: no Internet connection,
  no account, no external server, no telemetry.
- **Dashboard**: total time, daily goal, current and longest streak, books
  started/finished, per-book progress, last 30 days, 20-week reading calendar,
  monthly history, time of day and weekday distribution, 15 achievements,
  recent sessions and a tappable day detail.
- **Exports**: complete CSV (summary, daily, monthly, books and all sessions).
- **On-device graphical dashboard**: because the plugin API has no custom dynamic
  e-ink UI, the plugin renders **4 graphical 480x800 pages** (2-bit, 4 gray levels)
  to `/images/reading-stats/`: `01-overview.bmp`, `02-calendar.bmp`,
  `03-books.bmp`, `04-achievements.bmp`. Open `01-overview.bmp` on the device from
  **Browse Files → images → reading-stats** and swipe left/right through the
  pages. `/images/reading-stats.bmp` is kept as a page-1 shortcut. The pages are
  regenerated automatically when the dashboard is opened in the local WebUI and
  work fully offline.
- **Bilingual**: Italian and English UI, with automatic language detection and
  a manual toggle.

## IT

Dashboard delle statistiche di lettura **completamente offline**: legge il
registro delle sessioni già salvato da CrossPoint sulla microSD e calcola tutto
nel browser della WebUI locale. Nessun server, nessun account, nessun dato che
esce dal dispositivo.

Include tempo totale e giornaliero, obiettivo giornaliero, serie di giorni
consecutivi, libri iniziati/finiti con progresso, grafico ultimi 30 giorni,
calendario ultime 20 settimane, cronologia mensile, distribuzione per ora e
giorno della settimana, 15 traguardi, ultime sessioni, dettaglio giornaliero al
tocco, esportazione CSV completa e una scheda immagine 480x800 a 4 livelli di
grigio salvata in `/images/reading-stats.bmp`.

**Sul Picco**: all'apertura della dashboard il plugin genera automaticamente
**4 pagine grafiche** 480x800 in `/images/reading-stats/`: `01-overview.bmp`
(panoramica), `02-calendar.bmp` (calendario e tendenze), `03-books.bmp` (libri),
`04-achievements.bmp` (attività e traguardi). Apri `01-overview.bmp` da **Browse
Files → images → reading-stats** e scorri a sinistra/destra per cambiare pagina;
`/images/reading-stats.bmp` resta come scorciatoia della prima pagina. Le pagine
si rigenerano automaticamente quando apri la dashboard locale e funzionano
completamente offline.
