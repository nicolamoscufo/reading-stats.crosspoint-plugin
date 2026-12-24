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
  const BMP_PATH = '/images/reading-stats.bmp';
  const PAGES_DIR = '/images/reading-stats';
  const PAGE_FILES = ['01-overview.bmp', '02-calendar.bmp', '03-books.bmp', '04-achievements.bmp'];
  const BMP_W = 480;
  const BMP_H = 800;
  const LANG_KEY = 'cpReadingStatsLang';
  const GOAL_KEY = 'cpReadingStatsGoalMin';
  const SORT_KEY = 'cpReadingStatsBookSort';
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
      saveBmp: '▤ Aggiorna pagine per il Picco',
      noDataLeaves: 'Nessun dato lascia il dispositivo',
      onDeviceHint: 'Sul Picco: apri Browse Files → images → reading-stats → 01-overview.bmp e scorri a sinistra/destra per le 4 pagine grafiche. Si aggiornano automaticamente quando apri questa dashboard.',
      onDeviceAutoOk: '4 pagine grafiche sul Picco aggiornate.',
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
      bmpPreparing: 'Genero le 4 pagine grafiche per il Picco…',
      bmpSaved: '4 pagine grafiche aggiornate sul Picco.',
      bmpError: 'Errore immagine: {msg}',
      bmpSaveSdError: 'Salvataggio su SD non riuscito: {msg}',
      bmpReadyTitle: 'Pagine per il Picco aggiornate',
      bmpSavedIn: 'Salvate in /images/reading-stats/ (copertina in /images/reading-stats.bmp).',
      bmpOpenHint: 'Sul Picco: Browse Files → images → reading-stats → 01-overview.bmp; scorri per calendario, libri e traguardi. Tutto offline.',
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
      saveBmp: '▤ Update Picco pages',
      noDataLeaves: 'No data leaves the device',
      onDeviceHint: 'On the Picco: open Browse Files → images → reading-stats → 01-overview.bmp and swipe left/right through the 4 graphical pages. They refresh automatically when you open this dashboard.',
      onDeviceAutoOk: '4 graphical pages updated on the Picco.',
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
      bmpPreparing: 'Rendering the 4 graphical pages for the Picco…',
      bmpSaved: '4 graphical pages updated on the Picco.',
      bmpError: 'Image error: {msg}',
      bmpSaveSdError: 'SD write failed: {msg}',
      bmpReadyTitle: 'Picco pages updated',
      bmpSavedIn: 'Saved to /images/reading-stats/ (cover in /images/reading-stats.bmp).',
      bmpOpenHint: 'On the Picco: Browse Files → images → reading-stats → 01-overview.bmp; swipe through calendar, books and achievements. Fully offline.',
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
    loading: false,
    selectedDay: null,
    bmpUrl: null,
  };
  if (!SORT_OPTIONS.includes(state.sort)) state.sort = 'time';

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

  /* ---------- Graphical 480x800 2-bit (4 gray levels) Picco pages ---------- */
  const PAGE_W = 480;
  const PAGE_H = 800;
  const PAGE_SS = 2;
  const COL = { black: '#000000', dark: '#555555', light: '#aaaaaa', white: '#ffffff' };
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const SERIF = 'Georgia, "Times New Roman", serif';

  function pad2(n) { return String(n).padStart(2, '0'); }

  function makePage() {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W * PAGE_SS;
    canvas.height = PAGE_H * PAGE_SS;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.scale(PAGE_SS, PAGE_SS);
    ctx.fillStyle = COL.white;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = 'alphabetic';
    return { canvas, ctx };
  }

  function bmpFont(ctx, px, weight, family) {
    ctx.font = (weight || 400) + ' ' + px + 'px ' + (family || SANS);
  }

  function bmpFit(ctx, text, maxWidth) {
    const src = String(text == null ? '' : text);
    if (ctx.measureText(src).width <= maxWidth) return src;
    let out = src;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1);
    return out.trimEnd() + '…';
  }

  function bmpText(ctx, text, x, y, opts) {
    const o = opts || {};
    bmpFont(ctx, o.px || 10, o.weight || 400, o.family || SANS);
    ctx.fillStyle = o.color || COL.black;
    ctx.textAlign = o.align || 'left';
    const str = o.maxWidth ? bmpFit(ctx, text, o.maxWidth) : String(text == null ? '' : text);
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function bmpRoundPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function bmpFill(ctx, x, y, w, h, r, color) {
    bmpRoundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function bmpPanel(ctx, x, y, w, h, r, fillColor, borderColor, bw) {
    bmpRoundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = borderColor;
    ctx.fill();
    bmpRoundPath(ctx, x + bw, y + bw, w - 2 * bw, h - 2 * bw, Math.max(0, r - bw));
    ctx.fillStyle = fillColor;
    ctx.fill();
  }

  function bmpStroke(ctx, x, y, w, h, r, color, lw) {
    // Draw card borders as filled rings (solid in the 2-bit output; no dotted AA).
    const bw = lw && lw < 1.5 ? 1 : 2;
    bmpPanel(ctx, x, y, w, h, r, COL.white, color, bw);
  }

  function bmpLine(ctx, x1, y1, x2, y2, color, lw) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawPageHeader(ctx, index, title, subtitle) {
    bmpText(ctx, t('bmpKicker'), 28, 32, { px: 8.5, weight: 700, color: COL.dark });
    bmpText(ctx, pad2(index + 1) + ' / 04', 452, 32, { px: 8.5, weight: 700, color: COL.dark, align: 'right' });
    bmpText(ctx, title, 28, 69, { px: 29, weight: 700, family: SERIF, maxWidth: 424 });
    bmpText(ctx, subtitle, 28, 92, { px: 10, color: COL.dark, maxWidth: 424 });
    bmpLine(ctx, 28, 106, 452, 106, COL.black, 1.2);
  }

  function drawEmptyCard(ctx, y, text) {
    bmpFill(ctx, 28, y, 424, 80, 14, COL.white);
    bmpStroke(ctx, 28, y, 424, 80, 14, COL.light, 1.4);
    bmpText(ctx, text, 240, y + 45, { px: 10, color: COL.dark, align: 'center', maxWidth: 380 });
  }

  function drawOverviewPage(ctx, stats, goalMin) {
    drawPageHeader(ctx, 0, t('pOverviewTitle'), t('bmpRange', {
      range: core.formatDateRange(stats, state.lang),
      sessions: sessionCount(stats.totalSessions),
      days: activeDaysLabel(stats.activeDays),
    }));

    // Hero card
    bmpFill(ctx, 28, 120, 424, 158, 16, COL.black);
    bmpText(ctx, t('pTotal'), 46, 146, { px: 8.5, weight: 700, color: COL.light });
    bmpText(ctx, core.formatDurationCompact(stats.totalSeconds), 44, 198, {
      px: 52, weight: 700, family: SERIF, color: COL.white, maxWidth: 250,
    });
    const best = stats.bestDay
      ? t('pBestDay') + ': ' + core.formatDateKeyShort(stats.bestDay.key, state.lang) + ' · ' +
        core.formatDuration(stats.bestDay.secs)
      : '';
    bmpText(ctx, best, 46, 226, { px: 8.5, color: COL.light, maxWidth: 250 });

    // Today panel
    bmpPanel(ctx, 310, 136, 128, 126, 12, COL.black, COL.light, 2);
    bmpText(ctx, t('bmpToday'), 322, 158, { px: 8.5, weight: 700, color: COL.white });
    bmpText(ctx, core.formatDurationCompact(stats.todaySeconds), 322, 190, {
      px: 26, weight: 700, family: SERIF, color: COL.white, maxWidth: 104,
    });
    if (goalMin > 0) {
      const pct = Math.min(1, stats.todaySeconds / (goalMin * 60));
      bmpFill(ctx, 322, 200, 104, 7, 3, COL.dark);
      if (pct > 0) bmpFill(ctx, 322, 200, Math.max(4, 104 * pct), 7, 3, COL.white);
      bmpText(ctx, t('bmpGoal', { n: goalMin }), 322, 218, { px: 8, color: COL.light, maxWidth: 104 });
      const status = stats.todaySeconds >= goalMin * 60
        ? t('pGoalReached')
        : t('pGoalLeft', { left: core.formatDuration(goalMin * 60 - stats.todaySeconds) });
      bmpText(ctx, status, 322, 234, { px: 8, color: COL.light, maxWidth: 104 });
    } else {
      bmpText(ctx, t('goalNotSet'), 322, 220, { px: 8, color: COL.light, maxWidth: 104 });
    }

    // Four summary cards
    const shortDay = state.lang === 'it' ? 'g' : 'd';
    const cards = [
      [t('bmpStreak'), stats.currentStreak + ' ' + shortDay, t('bmpRecord', { n: stats.longestStreak })],
      [t('bmpFinished'), String(stats.booksFinished), t('bmpOfN', { n: stats.booksStarted })],
      [t('bmpStarted'), String(stats.booksStarted), t('bmpCompleted', { n: stats.booksFinished })],
      [t('bmpSessions'), String(stats.totalSessions),
        t('bmpAvg', { dur: core.formatDurationCompact(stats.averagePerSessionSeconds) })],
    ];
    cards.forEach((c, i) => {
      const x = 28 + i * 108;
      bmpFill(ctx, x, 292, 100, 82, 13, COL.white);
      bmpStroke(ctx, x, 292, 100, 82, 13, COL.light, 1.3);
      bmpText(ctx, c[0], x + 8, 311, { px: 7.2, weight: 700, color: COL.dark, maxWidth: 84 });
      bmpText(ctx, c[1], x + 8, 337, { px: 22, weight: 700, family: SERIF, maxWidth: 84 });
      bmpText(ctx, c[2], x + 8, 358, { px: 7.4, color: COL.dark, maxWidth: 84 });
    });

    // Last 14 days card
    bmpFill(ctx, 28, 388, 424, 194, 16, COL.white);
    bmpStroke(ctx, 28, 388, 424, 194, 16, COL.light, 1.3);
    bmpText(ctx, t('bmpLast14'), 44, 411, { px: 10, weight: 700 });
    bmpText(ctx, core.formatDuration(stats.last14.reduce((sum, d) => sum + d.secs, 0)), 436, 411, {
      px: 8.5, color: COL.dark, align: 'right',
    });
    const bars14 = stats.last14;
    const max14 = Math.max(1, ...bars14.map((d) => d.secs));
    const base14 = 548;
    bmpLine(ctx, 44, base14, 436, base14, COL.dark, 1);
    bars14.forEach((d, i) => {
      const colW = 392 / bars14.length;
      const barW = 16;
      const x = 44 + i * colW + (colW - barW) / 2;
      if (d.secs > 0) {
        const h = Math.max(4, (d.secs / max14) * 92);
        bmpFill(ctx, x, base14 - h, barW, h, 3, d.isToday ? COL.black : COL.dark);
      } else {
        bmpFill(ctx, x, base14 - 2, barW, 2, 1, COL.light);
      }
      bmpText(ctx, String(Number(d.key.slice(8, 10))), x + barW / 2, 564, {
        px: 7.4, weight: d.isToday ? 700 : 400, color: d.isToday ? COL.black : COL.dark, align: 'center',
      });
    });

    // Bottom two cards
    bmpFill(ctx, 28, 596, 208, 112, 14, COL.white);
    bmpStroke(ctx, 28, 596, 208, 112, 14, COL.light, 1.3);
    bmpText(ctx, t('pBestSession'), 42, 618, { px: 8, weight: 700, color: COL.dark });
    bmpText(ctx, stats.bestSession ? core.formatDurationCompact(stats.bestSession.secs) : '—', 42, 654, {
      px: 24, weight: 700, family: SERIF, maxWidth: 180,
    });
    bmpText(ctx, stats.bestSession ? stats.bestSession.title : '', 42, 676, {
      px: 8.2, color: COL.dark, maxWidth: 180,
    });

    bmpFill(ctx, 244, 596, 208, 112, 14, COL.white);
    bmpStroke(ctx, 244, 596, 208, 112, 14, COL.light, 1.3);
    bmpText(ctx, t('pLast7'), 258, 618, { px: 8, weight: 700, color: COL.dark });
    bmpText(ctx, core.formatDurationCompact(stats.last7Seconds), 258, 654, {
      px: 24, weight: 700, family: SERIF, maxWidth: 180,
    });
    bmpText(ctx, t('last7Sub', {
      today: core.formatDurationCompact(stats.todaySeconds),
      yesterday: core.formatDurationCompact(stats.yesterdaySeconds),
    }), 258, 676, { px: 8.2, color: COL.dark, maxWidth: 180 });
  }

  function drawCalendarPage(ctx, stats) {
    drawPageHeader(ctx, 1, t('pCalendarTitle'), t('pCalendarSub', {
      days: activeDaysLabel(stats.activeDays),
      record: stats.longestStreak,
      recordWord: dayWord(stats.longestStreak),
    }));

    // Heatmap card
    bmpFill(ctx, 28, 120, 424, 206, 16, COL.white);
    bmpStroke(ctx, 28, 120, 424, 206, 16, COL.light, 1.3);
    bmpText(ctx, t('pHeatTitle'), 42, 143, { px: 10, weight: 700 });
    bmpText(ctx, t('pHeatSub'), 438, 143, { px: 8.2, color: COL.dark, align: 'right' });
    const cell = 16;
    const gap = 4;
    const gridX = 42;
    const gridY = 156;
    const fills = [COL.white, COL.light, COL.dark, COL.black, COL.black];
    stats.heatmap.weeks.forEach((week, ci) => {
      week.days.forEach((day, ri) => {
        const x = gridX + ci * (cell + gap);
        const y = gridY + ri * (cell + gap);
        if (day.isToday) {
          bmpRoundPath(ctx, x - 1, y - 1, cell + 2, cell + 2, 4);
          ctx.fillStyle = COL.black;
          ctx.fill();
          bmpRoundPath(ctx, x + 1, y + 1, cell - 2, cell - 2, 3);
          ctx.fillStyle = fills[day.level];
          ctx.fill();
        } else {
          bmpFill(ctx, x, y, cell, cell, 3, fills[day.level]);
          if (day.level === 0 || day.future) bmpStroke(ctx, x, y, cell, cell, 3, COL.light, 1);
        }
      });
    });
    bmpText(ctx, t('pHeatLess'), 330, 311, { px: 8, color: COL.dark, align: 'right' });
    [COL.white, COL.light, COL.dark, COL.black].forEach((c, i) => {
      const x = 338 + i * 14;
      bmpFill(ctx, x, 301, 10, 10, 2, c);
      if (i === 0) bmpStroke(ctx, x, 301, 10, 10, 2, COL.light, 1);
    });
    bmpText(ctx, t('pHeatMore'), 438, 311, { px: 8, color: COL.dark, align: 'right' });

    // Last 30 days card
    bmpFill(ctx, 28, 338, 424, 170, 16, COL.white);
    bmpStroke(ctx, 28, 338, 424, 170, 16, COL.light, 1.3);
    bmpText(ctx, t('pLast30'), 44, 361, { px: 10, weight: 700 });
    bmpText(ctx, core.formatDuration(stats.last30.reduce((sum, d) => sum + d.secs, 0)), 436, 361, {
      px: 8.5, color: COL.dark, align: 'right',
    });
    const base30 = 476;
    bmpLine(ctx, 44, base30, 436, base30, COL.dark, 1);
    const max30 = Math.max(1, ...stats.last30.map((d) => d.secs));
    const col30 = 392 / stats.last30.length;
    const barW30 = 9;
    stats.last30.forEach((d, i) => {
      const x = 44 + i * col30 + (col30 - barW30) / 2;
      if (d.secs > 0) {
        const h = Math.max(3, (d.secs / max30) * 82);
        bmpFill(ctx, x, base30 - h, barW30, h, 2, d.isToday ? COL.black : COL.dark);
      } else {
        bmpFill(ctx, x, base30 - 2, barW30, 2, 1, COL.light);
      }
    });
    const first30 = stats.last30[0];
    const mid30 = stats.last30[Math.floor((stats.last30.length - 1) / 2)];
    const last30 = stats.last30[stats.last30.length - 1];
    bmpText(ctx, core.formatDateKeyShort(first30.key, state.lang), 44, 493, { px: 7.5, color: COL.dark });
    bmpText(ctx, core.formatDateKeyShort(mid30.key, state.lang), 240, 493, { px: 7.5, color: COL.dark, align: 'center' });
    bmpText(ctx, core.formatDateKeyShort(last30.key, state.lang), 436, 493, { px: 7.5, color: COL.dark, align: 'right' });

    // Monthly history card
    bmpFill(ctx, 28, 520, 424, 188, 16, COL.white);
    bmpStroke(ctx, 28, 520, 424, 188, 16, COL.light, 1.3);
    bmpText(ctx, t('pMonthly'), 44, 544, { px: 10, weight: 700 });
    const months = stats.monthly.slice().reverse().slice(0, 5);
    const maxMonth = Math.max(1, ...months.map((m) => m.secs));
    if (!months.length) {
      bmpText(ctx, '—', 44, 580, { px: 10, color: COL.dark });
    } else {
      months.forEach((m, i) => {
        const y = 566 + i * 27;
        bmpText(ctx, core.formatMonthKeyLong(m.key, state.lang), 44, y + 13, {
          px: 9.3, weight: 700, family: SERIF, maxWidth: 98,
        });
        bmpFill(ctx, 148, y + 4, 156, 8, 4, COL.light);
        const w = Math.max(2, 156 * (m.secs / maxMonth));
        bmpFill(ctx, 148, y + 4, w, 8, 4, COL.black);
        bmpText(ctx, core.formatDurationCompact(m.secs) + ' · ' + sessionCount(m.sessions),
          438, y + 13, { px: 8, color: COL.dark, align: 'right', maxWidth: 128 });
      });
    }
  }

  function drawBooksPage(ctx, stats) {
    drawPageHeader(ctx, 2, t('pBooksTitle'), t('pBooksSub', {
      started: stats.booksStarted,
      finished: stats.booksFinished,
      dur: core.formatDuration(stats.totalSeconds),
    }));
    const books = stats.books.slice().sort((a, b) => b.seconds - a.seconds);
    const shown = books.slice(0, 4);
    let listBottom = 120;
    if (!shown.length) {
      drawEmptyCard(ctx, 120, t('bmpNoBooks'));
      listBottom = 200;
    } else {
      shown.forEach((b, i) => {
        const y = 120 + i * 120;
        bmpFill(ctx, 28, y, 424, 110, 14, COL.white);
        bmpStroke(ctx, 28, y, 424, 110, 14, COL.light, 1.4);
        bmpFill(ctx, 44, y + 18, 42, 42, 11, b.finished ? COL.black : COL.dark);
        bmpText(ctx, (b.title || '?').trim().charAt(0).toUpperCase(), 65, y + 48, {
          px: 21, weight: 700, family: SERIF, color: COL.white, align: 'center',
        });
        bmpText(ctx, b.title, 100, y + 31, { px: 14, weight: 700, family: SERIF, maxWidth: 250 });
        if (b.finished) {
          bmpFill(ctx, 368, y + 14, 70, 20, 10, COL.black);
          bmpText(ctx, t('bmpBookFinished'), 403, y + 28, {
            px: 8, weight: 700, color: COL.white, align: 'center', maxWidth: 66,
          });
        } else {
          bmpText(ctx, b.progressPct + '%', 438, y + 31, {
            px: 9, weight: 700, color: COL.dark, align: 'right',
          });
        }
        bmpText(ctx, t('bookMeta', {
          sessions: sessionCount(b.sessions),
          dur: core.formatDuration(b.seconds),
          last: t('lastReadShort', { date: core.formatDateKeyShort(b.lastDateKey, state.lang) }),
        }), 100, y + 49, { px: 8.3, color: COL.dark, maxWidth: 330 });
        bmpFill(ctx, 100, y + 63, 338, 8, 4, COL.light);
        if (b.progressPct > 0) bmpFill(ctx, 100, y + 63, 338 * (b.progressPct / 100), 8, 4, COL.black);
        listBottom = y + 110;
      });
    }

    // Recent sessions card
    const y0 = listBottom + 12;
    const cardH = Math.max(86, 712 - y0);
    bmpFill(ctx, 28, y0, 424, cardH, 14, COL.white);
    bmpStroke(ctx, 28, y0, 424, cardH, 14, COL.light, 1.3);
    bmpText(ctx, t('pSessionsTitle'), 42, y0 + 24, { px: 10, weight: 700 });
    if (books.length > 4) {
      bmpText(ctx, t('pMoreBooks', { n: books.length - 4 }), 438, y0 + 24, {
        px: 8, color: COL.dark, align: 'right',
      });
    }
    const maxRows = Math.max(1, Math.floor((cardH - 42) / 34));
    const recent = stats.recent.slice(0, maxRows);
    if (!recent.length) {
      bmpText(ctx, t('noSessions'), 42, y0 + 52, { px: 9, color: COL.dark });
    } else {
      recent.forEach((s, j) => {
        const ry = y0 + 38 + j * 34;
        bmpText(ctx, s.title, 42, ry + 13, { px: 10.2, weight: 600, maxWidth: 318 });
        bmpText(ctx, core.formatDuration(s.secs), 438, ry + 13, {
          px: 10, weight: 700, align: 'right', maxWidth: 66,
        });
        bmpText(ctx, core.formatSessionWhen(s, state.lang), 42, ry + 26, { px: 7.8, color: COL.dark });
        const status = s.to >= core.PROGRESS_SCALE
          ? t('sessionFinished')
          : t('sessionProgress', { pct: (Math.max(0, s.to - s.from) / 100).toFixed(1) });
        bmpText(ctx, status, 438, ry + 26, { px: 7.8, color: COL.dark, align: 'right' });
        if (j < recent.length - 1) bmpLine(ctx, 42, ry + 31, 438, ry + 31, COL.light, 0.6);
      });
    }
  }

  function drawActivityPage(ctx, stats) {
    const achievedCount = stats.milestones.filter((m) => m.achieved).length;
    drawPageHeader(ctx, 3, t('pPatternsTitle'), t('pPatternsSub', {
      a: achievedCount, n: stats.milestones.length,
    }));

    // Hourly card
    bmpFill(ctx, 28, 120, 424, 174, 16, COL.white);
    bmpStroke(ctx, 28, 120, 424, 174, 16, COL.light, 1.3);
    bmpText(ctx, t('pHourTitle'), 44, 144, { px: 10, weight: 700 });
    bmpText(ctx, t('pHourSub'), 436, 144, { px: 8.2, color: COL.dark, align: 'right' });
    const baseHour = 264;
    bmpLine(ctx, 44, baseHour, 436, baseHour, COL.dark, 1);
    const maxHour = Math.max(1, ...stats.hourly);
    const maxHourIdx = stats.hourly.indexOf(Math.max(...stats.hourly));
    const colHour = 392 / 24;
    const barWHour = 9;
    stats.hourly.forEach((secs, hour) => {
      const x = 44 + hour * colHour + (colHour - barWHour) / 2;
      if (secs > 0) {
        const h = Math.max(3, (secs / maxHour) * 82);
        bmpFill(ctx, x, baseHour - h, barWHour, h, 2, hour === maxHourIdx ? COL.black : COL.dark);
      } else {
        bmpFill(ctx, x, baseHour - 2, barWHour, 2, 1, COL.light);
      }
    });
    [0, 6, 12, 18, 23].forEach((h) => {
      const x = 44 + (h / 23) * 392;
      bmpText(ctx, String(h), x, 280, {
        px: 7.5, color: COL.dark, align: h === 0 ? 'left' : h === 23 ? 'right' : 'center',
      });
    });

    // Weekday card
    bmpFill(ctx, 28, 306, 424, 134, 16, COL.white);
    bmpStroke(ctx, 28, 306, 424, 134, 16, COL.light, 1.3);
    bmpText(ctx, t('pWeekTitle'), 44, 330, { px: 10, weight: 700 });
    const baseWeek = 406;
    bmpLine(ctx, 44, baseWeek, 436, baseWeek, COL.dark, 1);
    const maxWeek = Math.max(1, ...stats.weekdayTotals);
    const maxWeekIdx = stats.weekdayTotals.indexOf(Math.max(...stats.weekdayTotals));
    const loc = core.LOCALES[state.lang] || core.LOCALES.en;
    const dayLabels = state.lang === 'it'
      ? ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    for (let i = 0; i < 7; i++) {
      const colW = 392 / 7;
      const barW = 28;
      const x = 44 + i * colW + (colW - barW) / 2;
      const secs = stats.weekdayTotals[i];
      if (secs > 0) {
        const h = Math.max(3, (secs / maxWeek) * 48);
        bmpFill(ctx, x, baseWeek - h, barW, h, 3, i === maxWeekIdx ? COL.black : COL.dark);
      } else {
        bmpFill(ctx, x, baseWeek - 2, barW, 2, 1, COL.light);
      }
      bmpText(ctx, dayLabels[i], x + barW / 2, 422, { px: 8, color: COL.dark, align: 'center' });
    }

    // Achievements card
    bmpFill(ctx, 28, 452, 424, 260, 16, COL.white);
    bmpStroke(ctx, 28, 452, 424, 260, 16, COL.light, 1.3);
    bmpText(ctx, t('pAchievementsTitle'), 44, 476, { px: 10, weight: 700 });
    bmpText(ctx, achievedCount + ' / ' + stats.milestones.length, 436, 476, {
      px: 9, weight: 700, color: COL.dark, align: 'right',
    });
    const sorted = stats.milestones.map((m, i) => ({ ...m, i }))
      .sort((a, b) => (Number(b.achieved) - Number(a.achieved)) || (a.i - b.i));
    const items = sorted.slice(0, 10);
    items.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 42 + col * 202;
      const y = 488 + row * 44;
      bmpFill(ctx, x, y, 194, 38, 10, m.achieved ? COL.black : COL.white);
      if (!m.achieved) bmpStroke(ctx, x, y, 194, 38, 10, COL.light, 1.2);
      bmpText(ctx, m.icon, x + 14, y + 25, {
        px: 14, color: m.achieved ? COL.white : COL.dark, align: 'center',
      });
      const [title, desc] = msText(m.id);
      bmpText(ctx, title, x + 28, y + 16, {
        px: 8.4, weight: 700, color: m.achieved ? COL.white : COL.black, maxWidth: 156,
      });
      bmpText(ctx, desc, x + 28, y + 30, {
        px: 7, color: m.achieved ? COL.light : COL.dark, maxWidth: 156,
      });
    });
  }

  function canvasToBmp2Bit(canvas) {
    const ctx = canvas.getContext('2d');
    const src = ctx.getImageData(0, 0, PAGE_W * PAGE_SS, PAGE_H * PAGE_SS).data;
    const gray = new Float32Array(PAGE_W * PAGE_H);
    const srcW = PAGE_W * PAGE_SS;
    for (let y = 0; y < PAGE_H; y++) {
      for (let x = 0; x < PAGE_W; x++) {
        let sum = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const off = (((y * 2 + dy) * srcW) + (x * 2 + dx)) * 4;
            sum += 0.299 * src[off] + 0.587 * src[off + 1] + 0.114 * src[off + 2];
          }
        }
        gray[y * PAGE_W + x] = sum / 4;
      }
    }
    const levels = [0, 85, 170, 255];
    const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let y = 0; y < PAGE_H; y++) {
      for (let x = 0; x < PAGE_W; x++) {
        const i = y * PAGE_W + x;
        const old = clamp255(gray[i]);
        let best = 0;
        let bestDist = 999;
        for (let k = 0; k < 4; k++) {
          const d = Math.abs(old - levels[k]);
          if (d < bestDist) { bestDist = d; best = k; }
        }
        gray[i] = best;
        const err = old - levels[best];
        if (x + 1 < PAGE_W) gray[i + 1] = clamp255(gray[i + 1] + err * 7 / 16);
        if (y + 1 < PAGE_H) {
          if (x > 0) gray[i + PAGE_W - 1] = clamp255(gray[i + PAGE_W - 1] + err * 3 / 16);
          gray[i + PAGE_W] = clamp255(gray[i + PAGE_W] + err * 5 / 16);
          if (x + 1 < PAGE_W) gray[i + PAGE_W + 1] = clamp255(gray[i + PAGE_W + 1] + err * 1 / 16);
        }
      }
    }
    const rowBytes = ((PAGE_W * 2 + 31) / 32 | 0) * 4;
    const paletteSize = 4 * 4;
    const headerSize = 54 + paletteSize;
    const imageSize = rowBytes * PAGE_H;
    const bytes = new Uint8Array(headerSize + imageSize);
    const put32 = (o, v) => {
      bytes[o] = v & 255; bytes[o + 1] = (v >> 8) & 255;
      bytes[o + 2] = (v >> 16) & 255; bytes[o + 3] = (v >>> 24) & 255;
    };
    const put16 = (o, v) => { bytes[o] = v & 255; bytes[o + 1] = (v >> 8) & 255; };
    bytes[0] = 0x42; bytes[1] = 0x4D;
    put32(2, headerSize + imageSize);
    put32(10, headerSize);
    put32(14, 40);
    put32(18, PAGE_W);
    put32(22, PAGE_H);
    put16(26, 1);
    put16(28, 2);
    put32(30, 0);
    put32(34, imageSize);
    put32(38, 2835);
    put32(42, 2835);
    put32(46, 4);
    put32(50, 4);
    for (let k = 0; k < 4; k++) {
      bytes[54 + k * 4] = levels[k];
      bytes[54 + k * 4 + 1] = levels[k];
      bytes[54 + k * 4 + 2] = levels[k];
      bytes[54 + k * 4 + 3] = 0;
    }
    const pixelBase = headerSize;
    for (let outRow = 0; outRow < PAGE_H; outRow++) {
      const y = PAGE_H - 1 - outRow;
      const rowOff = pixelBase + outRow * rowBytes;
      for (let x = 0; x < PAGE_W; x++) {
        const idx = gray[y * PAGE_W + x];
        bytes[rowOff + (x >> 2)] |= (idx & 3) << (6 - 2 * (x & 3));
      }
    }
    return bytes;
  }

  function buildPiccoPages(stats, goalMin) {
    const renderers = [drawOverviewPage, drawCalendarPage, drawBooksPage, drawActivityPage];
    return renderers.map((draw, i) => {
      const page = makePage();
      draw(page.ctx, stats, goalMin);
      const bytes = canvasToBmp2Bit(page.canvas);
      return { name: PAGE_FILES[i], bytes, canvas: page.canvas };
    });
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

  function buildOnDeviceReadme(stats) {
    const lines = [];
    lines.push(t('pOnDeviceReadmeTitle'));
    lines.push('='.repeat(30));
    lines.push(t('pOnDeviceReadmeOpen'));
    lines.push('');
    lines.push(t('pOnDeviceReadmeSwipe'));
    lines.push('  01-overview.bmp      ' + t('pPage1'));
    lines.push('  02-calendar.bmp      ' + t('pPage2'));
    lines.push('  03-books.bmp         ' + t('pPage3'));
    lines.push('  04-achievements.bmp  ' + t('pPage4'));
    lines.push('');
    lines.push(t('bmpGenerated', { date: core.formatDateTime(stats.nowMs, stats.tzOffset, state.lang) }));
    lines.push(t('pOnDeviceReadmeRefresh'));
    lines.push(t('pOnDeviceReadmePrivacy'));
    lines.push('');
    return lines.join('\n');
  }

  function previewDataUrl(canvas) {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 400;
    c.getContext('2d').drawImage(canvas, 0, 0, 240, 400);
    return c.toDataURL('image/png');
  }

  async function syncOnDevice() {
    if (!state.stats) throw new Error('No stats loaded');
    const dirRaw = typeof api.dir === 'string' && api.dir.startsWith('/') ? api.dir.replace(/\/+$/, '') : '';
    const readmePath = (dirRaw || '/.crosspoint/plugins/reading-stats') + '/README.md';
    const pages = buildPiccoPages(state.stats, state.goalMin);
    let written = 0;
    let coverOk = false;
    let readmeOk = false;
    let firstError = null;

    for (const page of pages) {
      try {
        await api.writeFile(PAGES_DIR + '/' + page.name, bytesToBase64(page.bytes));
        written++;
      } catch (e) {
        if (!firstError) firstError = e;
      }
    }
    if (pages[0]) {
      try {
        await api.writeFile(BMP_PATH, bytesToBase64(pages[0].bytes));
        coverOk = true;
      } catch (e) {
        if (!firstError) firstError = e;
      }
    }
    try {
      await api.writeFile(readmePath, textToBase64(buildOnDeviceReadme(state.stats)));
      readmeOk = true;
    } catch (e) {
      if (!firstError) firstError = e;
    }
    if (written === 0) throw firstError || new Error('write failed');
    return { pages, pagesWritten: written, coverOk, readmeOk, error: firstError };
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
        const urls = result.pages.map((p) => previewDataUrl(p.canvas));
        const labels = [t('pPage1'), t('pPage2'), t('pPage3'), t('pPage4')];
        resultEl.innerHTML = `
          <div class="rs-bmp-text">
            <h3>${esc(t('bmpReadyTitle'))}</h3>
            <p>${esc(t('bmpSavedIn'))}</p>
            <p class="rs-muted">${esc(t('bmpOpenHint'))}</p>
          </div>
          <div class="rs-pages">
            ${urls.map((u, i) => `<figure><img src="${u}" alt="${esc(labels[i])}"><figcaption>${esc(result.pages[i].name)} · ${esc(labels[i])}</figcaption></figure>`).join('')}
          </div>`;
      }
      if (result.error) {
        showAction(t('onDeviceAutoError', { msg: String((result.error && result.error.message) || result.error) }), false);
      } else {
        showAction(t('bmpSaved'), true);
      }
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
