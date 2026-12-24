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
- **On-device reading**: because the plugin API has no dynamic e-ink UI, opening
  the dashboard automatically writes a paged plain-text stats summary into the
  plugin's `README.md` (visible on the device at **Home → Plugins → Reading Stats
  (Offline)**) and a 480x800 2-bit (4 gray levels) BMP at
  `/images/reading-stats.bmp` (visible at **Browse Files → images**). Both work
  completely offline on the device; reopen the local dashboard to refresh them.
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

**Sul Picco**: all'apertura della dashboard il plugin scrive automaticamente un
riepilogo testuale in `README.md`, visibile direttamente sul display da
**Home → Plugins → Reading Stats (Offline)**, e aggiorna l'immagine in
`/images/reading-stats.bmp` (Browse Files → images). Entrambi restano leggibili
offline; per aggiornarli dopo nuove letture basta riaprire la dashboard locale.
