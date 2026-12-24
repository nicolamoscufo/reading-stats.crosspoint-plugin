/* Reading Stats (Offline) — 100% local CrossPoint Reader browser plugin.
 *
 * Reads /.crosspoint/reading_sessions.jsonl from the microSD through the local
 * WebUI, computes statistics entirely in the browser, and can save a 480x800
 * 2-bit BMP summary image to /images/reading-stats.bmp for offline reading on
 * the device. No server, no account, no outbound network requests.
 */
CrossPoint.registerPlugin(async (container, api) => {
  'use strict';

  const DATA_PATH = '/.crosspoint/reading_sessions.jsonl';
  const BMP_W = 480;
  const BMP_H = 800;
  const LANG_KEY = 'cpReadingStatsLang';
  const GOAL_KEY = 'cpReadingStatsGoalMin';
  const SORT_KEY = 'cpReadingStatsBookSort';
  const STYLE_KEY = 'cpReadingStatsOnDeviceStyle';
  const GOAL_OPTIONS = [0, 10, 20, 30, 45, 60, 90];
  const SORT_OPTIONS = ['time', 'recent', 'progress', 'title'];

  async function loadCore() {
    if (globalThis.ReadingStatsCore) return globalThis.ReadingStatsCore;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = api.pluginFile('core.js');
      s.onload = resolve;
      s.onerror = () => reject(new Error('Could not load core.js'));
      document.head.appendChild(s);
    });
    if (!globalThis.ReadingStatsCore) throw new Error('core.js unavailable');
    return globalThis.ReadingStatsCore;
  }

  async function loadStyle() {
    if (document.querySelector('link[data-reading-stats-style]')) return;
    await new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = api.pluginFile('style.css');
      link.dataset.readingStatsStyle = '1';
      link.onload = resolve;
      link.onerror = resolve;
      document.head.appendChild(link);
    });
  }

  let core;
  try {
    core = await loadCore();
    await loadStyle();
  } catch (e) {
    container.innerHTML = '<div class="rs-root"><p class="rs-error">Plugin failed to load: ' +
      String((e && e.message) || e).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p></div>';
    throw e;
  }

  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const MESSAGES = {
    it: {
      kicker: 'CrossPoint · locale e offline',
      title: 'Statistiche di lettura',
      subtitleLoading: 'Caricamento dei dati dalla microSD…',
      refresh: '↻ Aggiorna',
      switchLang: 'Cambia lingua',
      loading: 'Leggo {path}…',
      loadError: 'Errore: {msg}. Controlla che i plugin siano abilitati e ricarica la pagina.',
      emptyTitle: 'Ancora nessuna sessione di lettura',
      emptyBody: 'CrossPoint registra automaticamente una sessione quando leggi almeno 10 secondi e fai almeno una pagina avanti. Apri un libro, leggi qualche pagina, torna qui e premi Aggiorna.',
      emptyMuted: 'I dati restano in {path} sulla microSD.',
      totalLabel: 'Tempo totale di lettura',
      todayLabel: 'Oggi',
      goalLabel: 'Obiettivo giornaliero',
      goalNone: 'Nessuno',
      minutesShort: '{n} min',
      goalNotSet: 'Nessun obiettivo impostato',
      goalReached: 'Obiettivo di {n} min raggiunto ✓',
      goalRemaining: '{today} / {n} min · mancano {left}',
      series: 'Serie attuale',
      record: 'record: {n} {days}',
      booksStarted: 'Libri iniziati',
      completedCount: '{n} completati',
      booksFinished: 'Libri finiti',
      onStarted: 'su {n} iniziati',
      sessionsLabel: 'Sessioni',
      avgSession: 'media {dur}',
      avgPerDay: 'Media per giorno',
      avgSessionSub: 'media per sessione {dur}',
      oneActiveDay: '1 giorno attivo',
      manyActiveDays: '{n} giorni attivi',
      last7: 'Ultimi 7 giorni',
      last7Sub: 'oggi {today} · ieri {yesterday}',
      bestDay: 'Migliore giornata',
      bestSession: 'Migliore sessione',
      exportCsv: '⬇ Esporta CSV',
      saveBmp: '▤ Aggiorna riepilogo sul Picco',
      noDataLeaves: 'Nessun dato lascia il dispositivo',
      onDeviceHint: 'Sul Picco apri Home → Plugins → Reading Stats (Offline): il riepilogo viene scritto qui con il font di lettura e le intestazioni in grassetto. Si aggiorna automaticamente quando apri questa dashboard.',
      styleLabel: 'Stile sul Picco',
      styleMinimal: 'Minimale',
      styleFull: 'Completo',
      onDeviceAutoOk: 'Riepilogo sul Picco aggiornato.',
      onDeviceAutoError: 'Aggiornamento file sul Picco non riuscito: {msg}',
      csvExported: 'CSV esportato: {name}',
      last30: 'Ultimi 30 giorni',
      last30Sum: '{dur} negli ultimi 30 giorni',
      dayHint: 'Tocca una barra o un giorno del calendario per i dettagli.',
      dayDetail: '{date} · {dur} · {sessions}',
      dayBooks: ' · {titles}',
      dayBooksMore: ' +{n}',
      whenRead: 'Quando leggi',
      byHour: 'per fascia oraria',
      weekdays: 'Giorni della settimana',
      totalMinutes: 'minuti totali',
      heatTitle: 'Calendario delle letture',
      heatSub: 'ultime 20 settimane',
      heatLess: 'meno',
      heatMore: 'più',
      monthlyTitle: 'Cronologia mensile',
      monthlySub: 'tutti i mesi',
      monthlyTitleAttr: '{month}: {dur} · {sessions} · {days}',
      booksTitle: 'I tuoi libri',
      sortAria: 'Ordina libri',
      sortTime: 'Per tempo di lettura',
      sortRecent: 'Per ultima lettura',
      sortProgress: 'Per progresso',
      sortTitle: 'Per titolo',
      noBooks: 'Nessun libro registrato nelle sessioni.',
      finishedBadge: 'Finito ✓',
      lastReadShort: 'ultima {date}',
      bookMeta: '{sessions} · {dur} · {last}',
      badgesTitle: 'Traguardi',
      badgesCount: '{a} di {n} sbloccati',
      unlocked: 'Sbloccato',
      sessionsTitle: 'Ultime sessioni',
      sessionsSub: 'minimo 10 secondi',
      noSessions: 'Nessuna sessione.',
      sessionFinished: 'Finito',
      sessionProgress: '+{pct}%',
      footer: 'Sorgente: {path} · tutto elaborato nel browser, nessun server e nessun account.',
      csvBom: 'Statistiche di lettura',
      bmpPreparing: 'Aggiorno il riepilogo sul Picco…',
      bmpSaved: 'Riepilogo sul Picco aggiornato.',
      bmpError: 'Errore immagine: {msg}',
      bmpSaveSdError: 'Salvataggio su SD non riuscito: {msg}',
      bmpReadyTitle: 'Riepilogo sul Picco aggiornato',
      bmpSavedIn: 'Scritto in README.md del plugin: aprilo sul Picco da Home → Plugins → Reading Stats (Offline).',
      bmpOpenHint: 'Il riepilogo usa il font di lettura e le intestazioni in grassetto; scorri le pagine con swipe o tasti. Tutto offline.',
      bmpDownload: 'Scarica anche sul browser',
      bmpPreviewAlt: 'Anteprima scheda statistiche per Picco',
      bmpKicker: 'CROSSPOINT · PICCO',
      bmpTitle: 'Statistiche di lettura',
      bmpRange: '{range} · {sessions} · {days}',
      bmpTotal: 'tempo totale di lettura',
      bmpToday: 'OGGI',
      bmpGoal: 'obiettivo {n} min',
      bmpStreak: 'SERIE',
      bmpFinished: 'LIBRI FINITI',
      bmpStarted: 'INIZIATI',
      bmpSessions: 'SESSIONI',
      bmpRecord: 'record {n} g',
      bmpOfN: 'di {n} iniziati',
      bmpCompleted: '{n} completati',
      bmpAvg: 'media {dur}',
      bmpLast14: 'ULTIMI 14 GIORNI',
      bmpBooks: 'LIBRI',
      bmpNoBooks: 'Nessun libro registrato.',
      bmpBookMeta: '{status} · {dur} · {n} sess.',
      bmpBookFinished: 'Finito',
      bmpGenerated: 'Generato il {date}',
      bmpLocal: 'Dati locali · nessun cloud',
      dayOne: 'giorno',
      dayMany: 'giorni',
      sessionOne: 'sessione',
      sessionMany: 'sessioni',
      pOverviewTitle: 'Statistiche di lettura',
      pTotal: 'TEMPO TOTALE',
      pBestDay: 'Migliore giornata',
      pGoalReached: 'obiettivo raggiunto',
      pGoalLeft: 'mancano {left}',
      pBestSession: 'MIGLIORE SESSIONE',
      pLast7: 'ULTIMI 7 GIORNI',
      pCalendarTitle: 'Calendario e tendenze',
      pCalendarSub: 'Ultime 20 settimane · {days} · record {record} {recordWord}',
      pHeatTitle: 'CALENDARIO LETTURE',
      pHeatSub: 'ultime 20 settimane',
      pHeatLess: 'meno',
      pHeatMore: 'più',
      pLast30: 'ULTIMI 30 GIORNI',
      pMonthly: 'CRONOLOGIA MENSILE',
      pBooksTitle: 'I tuoi libri',
      pBooksSub: '{started} iniziati · {finished} finiti · {dur}',
      pSessionsTitle: 'ULTIME SESSIONI',
      pMoreBooks: '+{n} altri libri',
      pPatternsTitle: 'Attività e traguardi',
      pPatternsSub: '{a} di {n} traguardi sbloccati',
      pHourTitle: 'QUANDO LEGGI',
      pHourSub: 'minuti per fascia oraria',
      pWeekTitle: 'GIORNI DELLA SETTIMANA',
      pAchievementsTitle: 'TRAGUARDI',
      pPage1: 'Panoramica',
      pPage2: 'Calendario e tendenze',
      pPage3: 'Libri',
      pPage4: 'Attività e traguardi',
      pOnDeviceReadmeTitle: 'STATISTICHE DI LETTURA — PICCO',
      pOnDeviceReadmeOpen: 'Dashboard grafica: Browse Files -> images -> reading-stats -> 01-overview.bmp',
      pOnDeviceReadmeSwipe: 'Scorri a sinistra/destra per le 4 pagine:',
      pOnDeviceReadmeRefresh: 'Per aggiornare: File Transfer -> Join Network/Create Hotspot -> browser -> Plugins -> Reading Stats (Offline). Le pagine vengono rigenerate automaticamente.',
      pOnDeviceReadmePrivacy: 'Nessun dato lascia il dispositivo.',
    },
    en: {
      kicker: 'CrossPoint · local & offline',
      title: 'Reading stats',
      subtitleLoading: 'Loading data from the microSD…',
      refresh: '↻ Refresh',
      switchLang: 'Switch language',
      loading: 'Reading {path}…',
      loadError: 'Error: {msg}. Check that plugins are enabled and reload the page.',
      emptyTitle: 'No reading sessions yet',
      emptyBody: 'CrossPoint records a session automatically when you read for at least 10 seconds and turn at least one page forward. Open a book, read a few pages, come back and press Refresh.',
      emptyMuted: 'Data stays in {path} on the microSD.',
      totalLabel: 'Total reading time',
      todayLabel: 'Today',
      goalLabel: 'Daily goal',
      goalNone: 'None',
      minutesShort: '{n} min',
      goalNotSet: 'No daily goal set',
      goalReached: 'Daily goal of {n} min reached ✓',
      goalRemaining: '{today} / {n} min · {left} left',
      series: 'Current streak',
      record: 'record: {n} {days}',
      booksStarted: 'Books started',
      completedCount: '{n} completed',
      booksFinished: 'Books finished',
      onStarted: 'of {n} started',
      sessionsLabel: 'Sessions',
      avgSession: 'avg {dur}',
      avgPerDay: 'Average per day',
      avgSessionSub: 'avg per session {dur}',
      oneActiveDay: '1 active day',
      manyActiveDays: '{n} active days',
      last7: 'Last 7 days',
      last7Sub: 'today {today} · yesterday {yesterday}',
      bestDay: 'Best day',
      bestSession: 'Best session',
      exportCsv: '⬇ Export CSV',
      saveBmp: '▤ Update Picco summary',
      noDataLeaves: 'No data leaves the device',
      onDeviceHint: 'On the Picco open Home → Plugins → Reading Stats (Offline): the summary is written here in the reader font with bold headings. It refreshes automatically when you open this dashboard.',
      styleLabel: 'Picco style',
      styleMinimal: 'Minimal',
      styleFull: 'Full',
      onDeviceAutoOk: 'Picco summary updated.',
      onDeviceAutoError: 'Could not update files on the Picco: {msg}',
      csvExported: 'CSV exported: {name}',
      last30: 'Last 30 days',
      last30Sum: '{dur} in the last 30 days',
      dayHint: 'Tap a bar or a calendar day for details.',
      dayDetail: '{date} · {dur} · {sessions}',
      dayBooks: ' · {titles}',
      dayBooksMore: ' +{n}',
      whenRead: 'When you read',
      byHour: 'by hour of day',
      weekdays: 'Days of the week',
      totalMinutes: 'total minutes',
      heatTitle: 'Reading calendar',
      heatSub: 'last 20 weeks',
      heatLess: 'less',
      heatMore: 'more',
      monthlyTitle: 'Monthly history',
      monthlySub: 'all months',
      monthlyTitleAttr: '{month}: {dur} · {sessions} · {days}',
      booksTitle: 'Your books',
      sortAria: 'Sort books',
      sortTime: 'By reading time',
      sortRecent: 'By last read',
      sortProgress: 'By progress',
      sortTitle: 'By title',
      noBooks: 'No books recorded in the sessions.',
      finishedBadge: 'Finished ✓',
      lastReadShort: 'last {date}',
      bookMeta: '{sessions} · {dur} · {last}',
      badgesTitle: 'Achievements',
      badgesCount: '{a} of {n} unlocked',
      unlocked: 'Unlocked',
      sessionsTitle: 'Recent sessions',
      sessionsSub: '10 second minimum',
      noSessions: 'No sessions.',
      sessionFinished: 'Finished',
      sessionProgress: '+{pct}%',
      footer: 'Source: {path} · everything runs in your browser, no server and no account.',
      bmpPreparing: 'Updating the Picco summary…',
      bmpSaved: 'Picco summary updated.',
      bmpError: 'Image error: {msg}',
      bmpSaveSdError: 'SD write failed: {msg}',
      bmpReadyTitle: 'Picco summary updated',
      bmpSavedIn: 'Written to the plugin README.md: open it on the Picco from Home → Plugins → Reading Stats (Offline).',
      bmpOpenHint: 'The summary uses the reader font and bold headings; swipe or use the buttons to page through it. Fully offline.',
      bmpDownload: 'Also download in browser',
      bmpPreviewAlt: 'Reading stats sheet preview for Picco',
      bmpKicker: 'CROSSPOINT · PICCO',
      bmpTitle: 'Reading stats',
      bmpRange: '{range} · {sessions} · {days}',
      bmpTotal: 'total reading time',
      bmpToday: 'TODAY',
      bmpGoal: 'goal {n} min',
      bmpStreak: 'STREAK',
      bmpFinished: 'BOOKS FINISHED',
      bmpStarted: 'STARTED',
      bmpSessions: 'SESSIONS',
      bmpRecord: 'record {n} d',
      bmpOfN: 'of {n} started',
      bmpCompleted: '{n} completed',
      bmpAvg: 'avg {dur}',
      bmpLast14: 'LAST 14 DAYS',
      bmpBooks: 'BOOKS',
      bmpNoBooks: 'No books recorded.',
      bmpBookMeta: '{status} · {dur} · {n} sess.',
      bmpBookFinished: 'Finished',
      bmpGenerated: 'Generated on {date}',
      bmpLocal: 'Local data · no cloud',
      dayOne: 'day',
      dayMany: 'days',
      sessionOne: 'session',
      sessionMany: 'sessions',
      pOverviewTitle: 'Reading stats',
      pTotal: 'TOTAL READING TIME',
      pBestDay: 'Best day',
      pGoalReached: 'goal reached',
      pGoalLeft: '{left} left',
      pBestSession: 'BEST SESSION',
      pLast7: 'LAST 7 DAYS',
      pCalendarTitle: 'Calendar & trends',
      pCalendarSub: 'Last 20 weeks · {days} · record {record} {recordWord}',
      pHeatTitle: 'READING CALENDAR',
      pHeatSub: 'last 20 weeks',
      pHeatLess: 'less',
      pHeatMore: 'more',
      pLast30: 'LAST 30 DAYS',
      pMonthly: 'MONTHLY HISTORY',
      pBooksTitle: 'Your books',
      pBooksSub: '{started} started · {finished} finished · {dur}',
      pSessionsTitle: 'RECENT SESSIONS',
      pMoreBooks: '+{n} more books',
      pPatternsTitle: 'Activity & achievements',
      pPatternsSub: '{a} of {n} achievements unlocked',
      pHourTitle: 'WHEN YOU READ',
      pHourSub: 'minutes by hour',
      pWeekTitle: 'DAYS OF THE WEEK',
      pAchievementsTitle: 'ACHIEVEMENTS',
      pPage1: 'Overview',
      pPage2: 'Calendar & trends',
      pPage3: 'Books',
      pPage4: 'Activity & achievements',
      pOnDeviceReadmeTitle: 'READING STATS — PICCO',
      pOnDeviceReadmeOpen: 'Graphical dashboard: Browse Files -> images -> reading-stats -> 01-overview.bmp',
      pOnDeviceReadmeSwipe: 'Swipe left/right for the 4 pages:',
      pOnDeviceReadmeRefresh: 'To refresh: File Transfer -> Join Network/Create Hotspot -> browser -> Plugins -> Reading Stats (Offline). Pages are regenerated automatically.',
      pOnDeviceReadmePrivacy: 'No data leaves the device.',
    },
  };

  function loadPref(key, fallback, allowed) {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch (e) { /* storage unavailable */ }
    if (raw == null) return fallback;
    if (allowed) {
      const n = Number(raw);
      return allowed.includes(n) ? n : fallback;
    }
    return allowed === null ? raw : fallback;
  }

  function savePref(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
  }

  function detectLang() {
    let saved = null;
    try { saved = localStorage.getItem(LANG_KEY); } catch (e) { /* ignore */ }
    if (saved === 'it' || saved === 'en') return saved;
    const nav = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
    return nav.startsWith('it') ? 'it' : 'en';
  }

  const state = {
    parsed: null,
    stats: null,
    lang: detectLang(),
    sort: loadPref(SORT_KEY, 'time', null),
    goalMin: loadPref(GOAL_KEY, 30, GOAL_OPTIONS),
    onDeviceStyle: loadPref(STYLE_KEY, 'minimal', null),
    loading: false,
    selectedDay: null,
    bmpUrl: null,
  };
  if (!SORT_OPTIONS.includes(state.sort)) state.sort = 'time';
  if (!['minimal', 'full'].includes(state.onDeviceStyle)) state.onDeviceStyle = 'minimal';

  const $ = (id) => container.querySelector('#' + id);

  function t(key, vars) {
    const dict = MESSAGES[state.lang] || MESSAGES.en;
    let text = dict[key];
    if (text == null) text = MESSAGES.en[key] != null ? MESSAGES.en[key] : key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.split('{' + k + '}').join(String(v));
      }
    }
    return text;
  }

  function msText(id) {
    return core.milestoneText(id, state.lang);
  }

  function dayWord(n) { return n === 1 ? t('dayOne') : t('dayMany'); }
  function sessionWord(n) { return n === 1 ? t('sessionOne') : t('sessionMany'); }
  function sessionCount(n) { return n + ' ' + sessionWord(n); }
  function activeDaysLabel(n) { return n === 1 ? t('oneActiveDay') : t('manyActiveDays', { n }); }

  function showAction(message, ok) {
    const el = $('rs-action-status');
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    el.className = 'rs-status rs-status-inline ' + (ok ? 'rs-ok' : 'rs-error');
  }

  function hideAction() {
    const el = $('rs-action-status');
    if (el) el.hidden = true;
  }

  function buildShell() {
    const goalOptions = ['<option value="0">' + esc(t('goalNone')) + '</option>']
      .concat(GOAL_OPTIONS.filter((n) => n > 0).map((n) =>
        '<option value="' + n + '">' + esc(t('minutesShort', { n })) + '</option>')).join('');
    const sortOptions = [
      ['time', t('sortTime')], ['recent', t('sortRecent')],
      ['progress', t('sortProgress')], ['title', t('sortTitle')],
    ].map(([v, label]) => '<option value="' + v + '">' + esc(label) + '</option>').join('');

    container.innerHTML = `
    <div class="rs-root">
      <header class="rs-head">
        <div class="rs-head-text">
          <div class="rs-kicker">${esc(t('kicker'))}</div>
          <h2 class="rs-title">${esc(t('title'))}</h2>
          <p class="rs-sub" id="rs-sub">${esc(t('subtitleLoading'))}</p>
        </div>
        <div class="rs-head-actions">
          <button type="button" class="rs-btn rs-btn-ghost rs-lang-btn" id="rs-lang"
            title="${esc(t('switchLang'))}" aria-label="${esc(t('switchLang'))}">${state.lang === 'it' ? 'EN' : 'IT'}</button>
          <button type="button" class="rs-btn rs-btn-ghost" id="rs-refresh">${esc(t('refresh'))}</button>
        </div>
      </header>

      <div class="rs-status" id="rs-status" role="status">${esc(t('loading', { path: DATA_PATH }))}</div>

      <div id="rs-empty" class="rs-empty" hidden>
        <div class="rs-empty-icon">◌</div>
        <h3>${esc(t('emptyTitle'))}</h3>
        <p>${esc(t('emptyBody'))}</p>
        <p class="rs-muted">${esc(t('emptyMuted', { path: DATA_PATH }))}</p>
      </div>

      <div id="rs-content" hidden>
        <section class="rs-hero">
          <div class="rs-hero-main">
            <div class="rs-label">${esc(t('totalLabel'))}</div>
            <div class="rs-big" id="rs-total">—</div>
            <div class="rs-hero-range" id="rs-range"></div>
          </div>
          <div class="rs-today">
            <div class="rs-label">${esc(t('todayLabel'))}</div>
            <div class="rs-today-value" id="rs-today">—</div>
            <div class="rs-goal-row">
              <label for="rs-goal">${esc(t('goalLabel'))}</label>
              <select id="rs-goal" class="rs-select-small" aria-label="${esc(t('goalLabel'))}">${goalOptions}</select>
            </div>
            <div class="rs-progress" id="rs-goal-wrap"><span id="rs-goal-bar"></span></div>
            <div class="rs-goal-note" id="rs-goal-note"></div>
          </div>
        </section>

        <section class="rs-stat-grid" id="rs-stat-grid"></section>

        <div class="rs-toolbar">
          <button type="button" class="rs-btn rs-btn-ghost" id="rs-csv">${esc(t('exportCsv'))}</button>
          <button type="button" class="rs-btn" id="rs-bmp">${esc(t('saveBmp'))}</button>
          <label class="rs-style-pick" for="rs-style">${esc(t('styleLabel'))}
            <select id="rs-style" class="rs-select-small" aria-label="${esc(t('styleLabel'))}">
              <option value="minimal">${esc(t('styleMinimal'))}</option>
              <option value="full">${esc(t('styleFull'))}</option>
            </select>
          </label>
          <span class="rs-toolbar-note">${esc(t('noDataLeaves'))}</span>
        </div>
        <div class="rs-ondevice-note">${esc(t('onDeviceHint'))}</div>
        <div id="rs-action-status" class="rs-status rs-status-inline" hidden></div>
        <div id="rs-bmp-result" class="rs-card rs-bmp-result" hidden></div>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('last30'))}</h3>
            <span class="rs-muted" id="rs-30-sum"></span>
          </div>
          <div class="rs-bars" id="rs-bars"></div>
          <div class="rs-axis" id="rs-axis"></div>
          <div class="rs-day-detail" id="rs-day-detail">${esc(t('dayHint'))}</div>
        </section>

        <div class="rs-two">
          <section class="rs-card">
            <div class="rs-card-head">
              <h3>${esc(t('whenRead'))}</h3>
              <span class="rs-muted">${esc(t('byHour'))}</span>
            </div>
            <div class="rs-bars rs-bars-small" id="rs-hours"></div>
            <div class="rs-axis rs-axis-hours"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></div>
          </section>
          <section class="rs-card">
            <div class="rs-card-head">
              <h3>${esc(t('weekdays'))}</h3>
              <span class="rs-muted">${esc(t('totalMinutes'))}</span>
            </div>
            <div class="rs-bars rs-bars-small" id="rs-weekdays"></div>
            <div class="rs-axis rs-axis-weekdays" id="rs-weekdays-axis"></div>
          </section>
        </div>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('heatTitle'))}</h3>
            <span class="rs-muted">${esc(t('heatSub'))}</span>
          </div>
          <div class="rs-heat" id="rs-heat"></div>
          <div class="rs-heat-legend">
            <span>${esc(t('heatLess'))}</span><i class="rs-l0"></i><i class="rs-l1"></i><i class="rs-l2"></i><i class="rs-l3"></i><i class="rs-l4"></i><span>${esc(t('heatMore'))}</span>
          </div>
        </section>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('monthlyTitle'))}</h3>
            <span class="rs-muted">${esc(t('monthlySub'))}</span>
          </div>
          <div class="rs-months" id="rs-months"></div>
        </section>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('booksTitle'))}</h3>
            <select id="rs-sort" class="rs-select-small" aria-label="${esc(t('sortAria'))}">${sortOptions}</select>
          </div>
          <div class="rs-books" id="rs-books"></div>
        </section>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('badgesTitle'))}</h3>
            <span class="rs-muted" id="rs-badge-count"></span>
          </div>
          <div class="rs-badges" id="rs-badges"></div>
        </section>

        <section class="rs-card">
          <div class="rs-card-head">
            <h3>${esc(t('sessionsTitle'))}</h3>
            <span class="rs-muted">${esc(t('sessionsSub'))}</span>
          </div>
          <div class="rs-sessions" id="rs-sessions"></div>
        </section>

        <footer class="rs-foot">
          ${esc(t('footer', { path: DATA_PATH }))}
        </footer>
      </div>
    </div>`;

    $('rs-goal').value = String(state.goalMin);
    $('rs-sort').value = state.sort;
    $('rs-style').value = state.onDeviceStyle;
    $('rs-refresh').addEventListener('click', loadData);
    $('rs-lang').addEventListener('click', toggleLang);
    $('rs-csv').addEventListener('click', exportCsv);
    $('rs-bmp').addEventListener('click', savePiccoBmp);
    $('rs-goal').addEventListener('change', () => {
      state.goalMin = Number($('rs-goal').value) || 0;
      savePref(GOAL_KEY, state.goalMin);
      updateToday();
      if (state.stats && state.stats.totalSessions) {
        syncOnDevice().catch((e) => showAction(t('onDeviceAutoError', { msg: String((e && e.message) || e) }), false));
      }
    });
    $('rs-sort').addEventListener('change', () => {
      state.sort = $('rs-sort').value;
      savePref(SORT_KEY, state.sort);
      if (state.stats) renderBooks(state.stats);
    });
    $('rs-style').addEventListener('change', () => {
      state.onDeviceStyle = $('rs-style').value === 'full' ? 'full' : 'minimal';
      savePref(STYLE_KEY, state.onDeviceStyle);
      if (state.stats && state.stats.totalSessions) {
        syncOnDevice().catch((e) => showAction(t('onDeviceAutoError', { msg: String((e && e.message) || e) }), false));
      }
    });
  }

  function toggleLang() {
    state.lang = state.lang === 'it' ? 'en' : 'it';
    savePref(LANG_KEY, state.lang);
    buildShell();
    if (state.stats) {
      render();
      if (state.stats.totalSessions) {
        syncOnDevice().catch((e) => showAction(t('onDeviceAutoError', { msg: String((e && e.message) || e) }), false));
      }
    } else if (state.loading) {
      const s = $('rs-status');
      if (s) s.textContent = t('loading', { path: DATA_PATH });
    } else if (state.parsed) {
      render();
    }
  }

  function updateToday() {
    const stats = state.stats;
    if (!stats) return;
    const todayEl = $('rs-today');
    if (todayEl) todayEl.textContent = core.formatDuration(stats.todaySeconds);
    const wrap = $('rs-goal-wrap');
    const note = $('rs-goal-note');
    if (!wrap || !note) return;
    const goal = state.goalMin;
    if (!goal) {
      wrap.hidden = true;
      note.textContent = t('goalNotSet');
      return;
    }
    wrap.hidden = false;
    const pct = Math.min(100, (stats.todaySeconds / (goal * 60)) * 100);
    $('rs-goal-bar').style.width = pct.toFixed(1) + '%';
    $('rs-goal-bar').className = pct >= 100 ? 'rs-goal-done' : '';
    if (stats.todaySeconds >= goal * 60) {
      note.textContent = t('goalReached', { n: goal });
    } else {
      const left = Math.max(0, goal * 60 - stats.todaySeconds);
      note.textContent = t('goalRemaining', {
        today: core.formatDuration(stats.todaySeconds),
        n: goal,
        left: core.formatDuration(left),
      });
    }
  }

  function renderStatGrid(stats) {
    const cards = [
      {
        label: t('series'),
        value: stats.currentStreak + ' ' + dayWord(stats.currentStreak),
        sub: t('record', { n: stats.longestStreak, days: dayWord(stats.longestStreak) }),
      },
      { label: t('booksStarted'), value: String(stats.booksStarted), sub: t('completedCount', { n: stats.booksFinished }) },
      { label: t('booksFinished'), value: String(stats.booksFinished), sub: t('onStarted', { n: stats.booksStarted }) },
      { label: t('sessionsLabel'), value: String(stats.totalSessions), sub: t('avgSession', { dur: core.formatDurationCompact(stats.averagePerSessionSeconds) }) },
      { label: t('avgPerDay'), value: core.formatDurationCompact(stats.averagePerActiveDaySeconds), sub: activeDaysLabel(stats.activeDays) },
      {
        label: t('last7'),
        value: core.formatDurationCompact(stats.last7Seconds),
        sub: t('last7Sub', {
          today: core.formatDurationCompact(stats.todaySeconds),
          yesterday: core.formatDurationCompact(stats.yesterdaySeconds),
        }),
      },
      {
        label: t('bestDay'),
        value: stats.bestDay ? core.formatDateKeyShort(stats.bestDay.key, state.lang) : '—',
        sub: stats.bestDay ? core.formatDuration(stats.bestDay.secs) : '',
      },
      {
        label: t('bestSession'),
        value: stats.bestSession ? core.formatDurationCompact(stats.bestSession.secs) : '—',
        sub: stats.bestSession ? stats.bestSession.title : '',
      },
    ];
    $('rs-stat-grid').innerHTML = cards.map((c) =>
      `<div class="rs-stat">
        <div class="rs-stat-label">${esc(c.label)}</div>
        <div class="rs-stat-value">${esc(c.value)}</div>
        <div class="rs-stat-sub" title="${esc(c.sub)}">${esc(c.sub)}</div>
      </div>`).join('');
  }

  function renderDaily(stats) {
    const max = Math.max(1, ...stats.last30.map((d) => d.secs));
    $('rs-bars').innerHTML = stats.last30.map((d) => {
      const pct = d.secs > 0 ? Math.max(4, (d.secs / max) * 100) : 0;
      const title = core.formatDateKeyLong(d.key, state.lang) + ': ' + core.formatDuration(d.secs) +
        (d.sessions ? ' (' + sessionCount(d.sessions) + ')' : '');
      const selected = state.selectedDay === d.key;
      return `<button type="button" class="rs-bar-col${d.isToday ? ' rs-bar-today' : ''}${selected ? ' rs-selected' : ''}"
        data-day="${esc(d.key)}" title="${esc(title)}" aria-label="${esc(title)}">
        <span class="rs-bar${d.secs ? '' : ' rs-bar-zero'}" style="height:${pct.toFixed(1)}%"></span>
      </button>`;
    }).join('');
    const first = stats.last30[0];
    const mid = stats.last30[Math.floor((stats.last30.length - 1) / 2)];
    const last = stats.last30[stats.last30.length - 1];
    $('rs-axis').innerHTML = `<span>${esc(core.formatDateKeyShort(first.key, state.lang))}</span>` +
      `<span>${esc(core.formatDateKeyShort(mid.key, state.lang))}</span>` +
      `<span>${esc(core.formatDateKeyShort(last.key, state.lang))}</span>`;
    const sum30 = stats.last30.reduce((sum, d) => sum + d.secs, 0);
    $('rs-30-sum').textContent = t('last30Sum', { dur: core.formatDuration(sum30) });
    renderDayDetail(stats);
  }

  function renderDayDetail(stats) {
    const el = $('rs-day-detail');
    if (!el) return;
    const key = state.selectedDay;
    if (!key) {
      el.textContent = t('dayHint');
      return;
    }
    const entry = stats.dailyMap[key];
    const secs = entry ? entry.secs : 0;
    const sessions = stats.allSessions.filter((s) => s.dateKey === key);
    let text = t('dayDetail', {
      date: core.formatDateKeyLong(key, state.lang),
      dur: core.formatDuration(secs),
      sessions: sessionCount(sessions.length),
    });
    const titles = Array.from(new Set(sessions.map((s) => s.title)));
    if (titles.length) {
      const shown = titles.slice(0, 3).join(', ');
      text += t('dayBooks', { titles: shown }) +
        (titles.length > 3 ? t('dayBooksMore', { n: titles.length - 3 }) : '');
    }
    el.textContent = text;
  }

  function selectDay(key) {
    if (!state.stats) return;
    state.selectedDay = state.selectedDay === key ? null : key;
    renderDaily(state.stats);
    renderHeatmap(state.stats);
  }

  function renderHours(stats) {
    const max = Math.max(1, ...stats.hourly);
    $('rs-hours').innerHTML = stats.hourly.map((secs, hour) => {
      const pct = secs > 0 ? Math.max(4, (secs / max) * 100) : 0;
      const h = String(hour).padStart(2, '0');
      const title = h + ':00–' + h + ':59 · ' + core.formatDuration(secs);
      return `<div class="rs-bar-col" title="${esc(title)}" aria-label="${esc(title)}">
        <span class="rs-bar${secs ? '' : ' rs-bar-zero'}" style="height:${pct.toFixed(1)}%"></span>
      </div>`;
    }).join('');
  }

  function renderWeekdays(stats) {
    const max = Math.max(1, ...stats.weekdayTotals);
    const days = state.lang === 'it'
      ? ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const daysFull = state.lang === 'it'
      ? ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica']
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    $('rs-weekdays').innerHTML = stats.weekdayTotals.map((secs, i) => {
      const pct = secs > 0 ? Math.max(4, (secs / max) * 100) : 0;
      const title = daysFull[i] + ': ' + core.formatDuration(secs);
      return `<div class="rs-bar-col" title="${esc(title)}" aria-label="${esc(title)}">
        <span class="rs-bar${secs ? '' : ' rs-bar-zero'}" style="height:${pct.toFixed(1)}%"></span>
      </div>`;
    }).join('');
    $('rs-weekdays-axis').innerHTML = days.map((d) => `<span>${esc(d)}</span>`).join('');
  }

  function renderHeatmap(stats) {
    const cells = [];
    for (const week of stats.heatmap.weeks) {
      for (const day of week.days) {
        if (day.future) {
          cells.push('<i class="rs-heat-cell rs-future" aria-hidden="true"></i>');
        } else {
          const title = core.formatDateKeyLong(day.key, state.lang) + ': ' + core.formatDuration(day.secs);
          const selected = state.selectedDay === day.key;
          cells.push(`<button type="button" class="rs-heat-cell rs-l${day.level}${day.isToday ? ' rs-heat-today' : ''}${selected ? ' rs-selected' : ''}"
            data-day="${esc(day.key)}" title="${esc(title)}" aria-label="${esc(title)}"></button>`);
        }
      }
    }
    $('rs-heat').innerHTML = cells.join('');
  }

  function renderMonthly(stats) {
    const months = stats.monthly.slice().reverse();
    if (!months.length) {
      $('rs-months').innerHTML = '';
      return;
    }
    const max = Math.max(1, ...months.map((m) => m.secs));
    $('rs-months').innerHTML = months.map((m) => {
      const pct = Math.max(2, (m.secs / max) * 100);
      const label = core.formatMonthKeyLong(m.key, state.lang);
      const title = t('monthlyTitleAttr', {
        month: label,
        dur: core.formatDuration(m.secs),
        sessions: sessionCount(m.sessions),
        days: activeDaysLabel(m.activeDays),
      });
      return `<div class="rs-month-row" title="${esc(title)}">
        <span class="rs-month-name">${esc(label)}</span>
        <span class="rs-month-track"><span style="width:${pct.toFixed(1)}%"></span></span>
        <span class="rs-month-val">${esc(core.formatDurationCompact(m.secs))} · ${esc(sessionCount(m.sessions))}</span>
      </div>`;
    }).join('');
  }

  function renderBooks(stats) {
    const books = stats.books.slice();
    if (state.sort === 'recent') books.sort((a, b) => b.lastStart - a.lastStart);
    else if (state.sort === 'progress') books.sort((a, b) => b.progressPct - a.progressPct || b.seconds - a.seconds);
    else if (state.sort === 'title') books.sort((a, b) => a.title.localeCompare(b.title, state.lang));
    else books.sort((a, b) => b.seconds - a.seconds || b.lastStart - a.lastStart);

    if (!books.length) {
      $('rs-books').innerHTML = '<p class="rs-muted">' + esc(t('noBooks')) + '</p>';
      return;
    }
    $('rs-books').innerHTML = books.map((b) => {
      const initial = (b.title || '?').trim().charAt(0).toUpperCase() || '?';
      const meta = t('bookMeta', {
        sessions: sessionCount(b.sessions),
        dur: core.formatDuration(b.seconds),
        last: t('lastReadShort', { date: core.formatDateKeyShort(b.lastDateKey, state.lang) }),
      });
      return `<div class="rs-book">
        <div class="rs-book-mark" aria-hidden="true">${esc(initial)}</div>
        <div class="rs-book-body">
          <div class="rs-book-top">
            <div class="rs-book-title">${esc(b.title)}</div>
            ${b.finished ? '<span class="rs-badge-done">' + esc(t('finishedBadge')) + '</span>'
              : '<span class="rs-badge-progress">' + b.progressPct + '%</span>'}
          </div>
          <div class="rs-book-meta">${esc(meta)}</div>
          <div class="rs-book-bar"><span style="width:${b.progressPct}%"></span></div>
        </div>
      </div>`;
    }).join('');
  }

  function renderBadges(stats) {
    const achieved = stats.milestones.filter((m) => m.achieved).length;
    $('rs-badge-count').textContent = t('badgesCount', { a: achieved, n: stats.milestones.length });
    const sorted = stats.milestones.map((m, i) => ({ ...m, i }))
      .sort((a, b) => (Number(b.achieved) - Number(a.achieved)) || (a.i - b.i));
    $('rs-badges').innerHTML = sorted.map((m) => {
      const [title, desc] = msText(m.id);
      return `<div class="rs-badge${m.achieved ? ' rs-badge-on' : ''}" title="${esc(desc)}">
        <div class="rs-badge-icon">${esc(m.icon)}</div>
        <div class="rs-badge-text">
          <div class="rs-badge-title">${esc(title)}</div>
          <div class="rs-badge-desc">${esc(m.achieved ? t('unlocked') : desc)}</div>
        </div>
      </div>`;
    }).join('');
  }

  function renderRecent(stats) {
    if (!stats.recent.length) {
      $('rs-sessions').innerHTML = '<p class="rs-muted">' + esc(t('noSessions')) + '</p>';
      return;
    }
    $('rs-sessions').innerHTML = stats.recent.map((s) => {
      const delta = Math.max(0, s.to - s.from) / 100;
      const progress = s.to >= core.PROGRESS_SCALE ? t('sessionFinished') : t('sessionProgress', { pct: delta.toFixed(1) });
      return `<div class="rs-session">
        <div class="rs-session-main">
          <div class="rs-session-title">${esc(s.title)}</div>
          <div class="rs-session-when">${esc(core.formatSessionWhen(s, state.lang))}</div>
        </div>
        <div class="rs-session-side">
          <span class="rs-session-dur">${esc(core.formatDuration(s.secs))}</span>
          <span class="rs-session-prog">${esc(progress)}</span>
        </div>
      </div>`;
    }).join('');
  }

  function render() {
    const stats = state.stats;
    if (!stats) return;
    const contentEl = $('rs-content');
    const emptyEl = $('rs-empty');
    const statusEl = $('rs-status');
    const subEl = $('rs-sub');
    if (!contentEl || !emptyEl || !statusEl || !subEl) return;
    if (!stats.totalSessions) {
      contentEl.hidden = true;
      emptyEl.hidden = false;
      subEl.textContent = t('emptyTitle');
      statusEl.hidden = true;
      return;
    }
    emptyEl.hidden = true;
    contentEl.hidden = false;
    statusEl.hidden = true;

    subEl.textContent = sessionCount(stats.totalSessions) + ' · ' +
      activeDaysLabel(stats.activeDays) + ' · ' + core.formatDateRange(stats, state.lang);
    $('rs-total').textContent = core.formatDurationCompact(stats.totalSeconds);
    $('rs-range').textContent = core.formatDateRange(stats, state.lang) +
      (stats.bestDay ? ' · ' + t('bestDay').toLowerCase() + ': ' +
        core.formatDateKeyShort(stats.bestDay.key, state.lang) + ' (' +
        core.formatDuration(stats.bestDay.secs) + ')' : '');

    updateToday();
    renderStatGrid(stats);
    renderDaily(stats);
    renderHours(stats);
    renderWeekdays(stats);
    renderHeatmap(stats);
    renderMonthly(stats);
    renderBooks(stats);
    renderBadges(stats);
    renderRecent(stats);
  }

  async function loadData() {
    if (state.loading) return;
    state.loading = true;
    const refresh = $('rs-refresh');
    if (refresh) refresh.disabled = true;
    const statusEl = $('rs-status');
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.className = 'rs-status';
      statusEl.textContent = t('loading', { path: DATA_PATH });
    }
    hideAction();
    try {
      const res = await fetch('/download?path=' + encodeURIComponent(DATA_PATH), { cache: 'no-store' });
      let text = '';
      if (res.status === 404) {
        text = '';
      } else if (!res.ok) {
        throw new Error('HTTP ' + res.status + ' reading ' + DATA_PATH);
      } else {
        text = await res.text();
      }
      const parsed = core.parseSessions(text);
      state.parsed = parsed;
      state.stats = core.computeStats(parsed, { nowMs: Date.now() });
      state.selectedDay = null;
      if (parsed.invalid) console.warn('[reading-stats] ignored invalid lines:', parsed.invalid);
      render();
      if (state.stats.totalSessions > 0) {
        try {
          await syncOnDevice();
          showAction(t('onDeviceAutoOk'), true);
        } catch (e) {
          console.warn('[reading-stats] on-device sync failed', e);
          showAction(t('onDeviceAutoError', { msg: String((e && e.message) || e) }), false);
        }
      }
    } catch (e) {
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.className = 'rs-status rs-error';
        statusEl.textContent = t('loadError', { msg: String((e && e.message) || e) });
      }
      console.error('[reading-stats] load failed', e);
    } finally {
      state.loading = false;
      const btn = $('rs-refresh');
      if (btn) btn.disabled = false;
    }
  }

  function exportCsv() {
    if (!state.stats) return;
    const csv = core.buildCsv(state.stats, state.lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reading-stats-' + state.stats.todayKey + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showAction(t('csvExported', { name: a.download }), true);
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function textToBase64(text) {
    return bytesToBase64(new TextEncoder().encode(String(text)));
  }

  async function syncOnDevice() {
    if (!state.stats) throw new Error('No stats loaded');
    const dirRaw = typeof api.dir === 'string' && api.dir.startsWith('/') ? api.dir.replace(/\/+$/, '') : '';
    const readmePath = (dirRaw || '/.crosspoint/plugins/reading-stats') + '/README.md';
    const report = core.buildOnDeviceReport(state.stats, state.lang, state.goalMin, state.onDeviceStyle);
    const result = await api.writeFile(readmePath, textToBase64(report));
    return {
      bytes: result && result.bytes ? result.bytes : new TextEncoder().encode(report).length,
      report,
    };
  }

  function visibleReport(report) {
    return String(report).replace(/\x01/g, '');
  }

  async function savePiccoBmp() {
    if (!state.stats) return;
    const btn = $('rs-bmp');
    if (btn) btn.disabled = true;
    showAction(t('bmpPreparing'), true);
    try {
      const result = await syncOnDevice();
      const resultEl = $('rs-bmp-result');
      if (resultEl) {
        resultEl.hidden = false;
        resultEl.innerHTML = `
          <div class="rs-bmp-text">
            <h3>${esc(t('bmpReadyTitle'))} (${Math.max(1, Math.round(result.bytes / 1024))} KB)</h3>
            <p>${esc(t('bmpSavedIn'))}</p>
            <p class="rs-muted">${esc(t('bmpOpenHint'))}</p>
            <pre class="rs-report-preview">${esc(visibleReport(result.report))}</pre>
          </div>`;
      }
      showAction(t('bmpSaved'), true);
    } catch (e) {
      showAction(t('bmpError', { msg: String((e && e.message) || e) }), false);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  container.addEventListener('click', (event) => {
    const target = event.target && event.target.closest ? event.target.closest('[data-day]') : null;
    if (target && container.contains(target)) selectDay(target.dataset.day);
  });

  buildShell();
  await loadData();
});
