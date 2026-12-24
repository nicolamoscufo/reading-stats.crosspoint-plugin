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
- **On-device dashboard from the plugin menu**: open **Home → Plugins → Reading
  Stats (Offline)** to read a paged dashboard directly on the e-ink screen in the
  reader's own font, with bold headings and short sections (total, today + goal,
  streak, books, last 14 days, achievements, recent sessions). The plugin writes
  it automatically into its local `README.md` whenever the WebUI dashboard opens;
  no browser or Wi-Fi is needed to read it afterwards.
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

**Sul Picco**: apri **Home → Plugins → Reading Stats (Offline)**. Il visualizzatore
testo nativo del firmware mostra un riepilogo impaginato nel font di lettura, con
intestazioni in grassetto e sezioni brevi (tempo totale, oggi e obiettivo, serie,
libri, ultimi 14 giorni, traguardi, ultime sessioni). Il plugin lo scrive
automaticamente nel proprio `README.md` quando apri la dashboard WebUI; dopo
resta leggibile offline senza browser né Wi-Fi.
