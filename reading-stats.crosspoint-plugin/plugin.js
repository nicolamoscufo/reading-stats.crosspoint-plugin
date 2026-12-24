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
      saveBmp: '▤ Aggiorna file per il Picco',
      noDataLeaves: 'Nessun dato lascia il dispositivo',
      onDeviceHint: 'Sul Picco il riepilogo si apre da Home → Plugins → Reading Stats (Offline); l’immagine è in /images/reading-stats.bmp. Vengono aggiornati automaticamente quando apri questa dashboard.',
      onDeviceAutoOk: 'Riepilogo e immagine sul Picco aggiornati.',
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
      bmpPreparing: 'Aggiorno riepilogo e immagine per il Picco…',
      bmpSaved: 'Riepilogo e immagine aggiornati sul Picco.',
      bmpError: 'Errore immagine: {msg}',
      bmpSaveSdError: 'Salvataggio su SD non riuscito: {msg}',
      bmpReadyTitle: 'File per il Picco aggiornati {size}',
      bmpSavedIn: 'Immagine salvata in {path} e riepilogo scritto in README.md (visibile da Home → Plugins).',
      bmpOpenHint: 'Sul Picco: Home → Plugins → Reading Stats (Offline) per il riepilogo testuale; Browse Files → images → reading-stats.bmp per l’immagine. Tutto offline.',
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
      saveBmp: '▤ Update files for Picco',
      noDataLeaves: 'No data leaves the device',
      onDeviceHint: 'On the Picco the summary opens from Home → Plugins → Reading Stats (Offline); the image is in /images/reading-stats.bmp. Both refresh automatically when you open this dashboard.',
      onDeviceAutoOk: 'Picco summary and image updated.',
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
      bmpPreparing: 'Updating the Picco summary and image…',
      bmpSaved: 'Picco summary and image updated.',
      bmpError: 'Image error: {msg}',
      bmpSaveSdError: 'SD write failed: {msg}',
      bmpReadyTitle: 'Picco files updated {size}',
      bmpSavedIn: 'Image saved to {path} and summary written to README.md (visible from Home → Plugins).',
      bmpOpenHint: 'On the Picco: Home → Plugins → Reading Stats (Offline) for the text summary; Browse Files → images → reading-stats.bmp for the image. Fully offline.',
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

  /* ---------- 2-bit (4 gray levels) 480x800 BMP for the Picco ---------- */
  function fitText(ctx, text, maxWidth) {
    const src = String(text == null ? '' : text);
    if (ctx.measureText(src).width <= maxWidth) return src;
    let out = src;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1);
    return out.trimEnd() + '…';
  }

  function buildPiccoBmp(stats, goalMin) {
    const W = BMP_W;
    const H = BMP_H;
    const SS = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * SS;
    canvas.height = H * SS;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.scale(SS, SS);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    ctx.textBaseline = 'alphabetic';

    const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const SERIF = 'Georgia, "Times New Roman", serif';
    const font = (px, weight, family) => {
      ctx.font = (weight || 400) + ' ' + px + 'px ' + (family || SANS);
    };
    const line = (x1, y1, x2, y2, width) => {
      ctx.lineWidth = width || 1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const box = (x, y, w, h, lw) => {
      ctx.lineWidth = lw || 1.4;
      ctx.strokeRect(x, y, w, h);
    };

    font(10, 700, SANS);
    ctx.fillText(t('bmpKicker'), 34, 42);
    font(31, 700, SERIF);
    ctx.fillText(fitText(ctx, t('bmpTitle'), 412), 34, 84);
    font(12, 400, SANS);
    ctx.fillText(fitText(ctx, t('bmpRange', {
      range: core.formatDateRange(stats, state.lang),
      sessions: sessionCount(stats.totalSessions),
      days: activeDaysLabel(stats.activeDays),
    }), 412), 34, 109);
    line(34, 124, 446, 124, 1);

    font(60, 700, SERIF);
    ctx.fillText(core.formatDurationCompact(stats.totalSeconds), 34, 190);
    font(12, 400, SANS);
    ctx.fillText(fitText(ctx, t('bmpTotal'), 250), 36, 213);

    box(302, 138, 144, 92, 2);
    font(9, 700, SANS);
    ctx.fillText(t('bmpToday'), 314, 157);
    font(27, 700, SERIF);
    ctx.fillText(fitText(ctx, core.formatDurationCompact(stats.todaySeconds), 118), 314, 188);
    if (goalMin > 0) {
      const pct = Math.min(1, stats.todaySeconds / (goalMin * 60));
      ctx.fillStyle = '#d0d0d0';
      ctx.fillRect(314, 199, 120, 7);
      ctx.fillStyle = '#000000';
      ctx.fillRect(314, 199, 120 * pct, 7);
      font(9, 400, SANS);
      ctx.fillText(fitText(ctx, t('bmpGoal', { n: goalMin }), 120), 314, 221);
    } else {
      font(9, 400, SANS);
      ctx.fillText(fitText(ctx, t('goalNotSet'), 120), 314, 217);
    }

    const boxes = [
      [t('bmpStreak'), stats.currentStreak + ' ' + (state.lang === 'it' ? 'g' : 'd'),
        t('bmpRecord', { n: stats.longestStreak })],
      [t('bmpFinished'), String(stats.booksFinished), t('bmpOfN', { n: stats.booksStarted })],
      [t('bmpStarted'), String(stats.booksStarted), t('bmpCompleted', { n: stats.booksFinished })],
      [t('bmpSessions'), String(stats.totalSessions),
        t('bmpAvg', { dur: core.formatDurationCompact(stats.averagePerSessionSeconds) })],
    ];
    boxes.forEach((b, i) => {
      const x = 34 + i * 104;
      box(x, 242, 100, 76, 1.4);
      font(8.5, 700, SANS);
      ctx.fillText(fitText(ctx, b[0], 84), x + 8, 259);
      font(23, 700, SERIF);
      ctx.fillText(fitText(ctx, b[1], 84), x + 8, 286);
      font(8.5, 400, SANS);
      ctx.fillText(fitText(ctx, b[2], 84), x + 8, 304);
    });

    font(12, 700, SANS);
    ctx.fillText(t('bmpLast14'), 34, 344);
    const bars = stats.last14;
    const maxBar = Math.max(1, ...bars.map((d) => d.secs));
    const chartX = 34;
    const chartY = 360;
    const chartW = 412;
    const chartH = 84;
    const baseY = chartY + chartH;
    line(chartX, baseY, chartX + chartW, baseY, 1);
    const colW = chartW / bars.length;
    const barW = Math.max(12, colW - 7);
    bars.forEach((d, i) => {
      const x = chartX + i * colW + (colW - barW) / 2;
      if (d.secs > 0) {
        const h = Math.max(3, (d.secs / maxBar) * (chartH - 4));
        ctx.fillRect(x, baseY - h, barW, h);
      } else {
        ctx.fillStyle = '#c0c0c0';
        ctx.fillRect(x, baseY - 2, barW, 2);
        ctx.fillStyle = '#000000';
      }
      if (i === bars.length - 1 || i % 3 === 0) {
        const day = Number(d.key.slice(8, 10));
        font(8.5, d.isToday ? 700 : 400, SANS);
        ctx.textAlign = 'center';
        ctx.fillText(String(day), x + barW / 2, baseY + 13);
        ctx.textAlign = 'left';
      }
    });

    font(12, 700, SANS);
    ctx.fillText(t('bmpBooks'), 34, 494);
    const topBooks = stats.books.slice().sort((a, b) => b.seconds - a.seconds).slice(0, 3);
    if (!topBooks.length) {
      font(11, 400, SANS);
      ctx.fillText(t('bmpNoBooks'), 34, 520);
    } else {
      topBooks.forEach((b, i) => {
        const y = 520 + i * 58;
        font(14, 700, SERIF);
        ctx.fillText(fitText(ctx, b.title, 284), 34, y);
        font(10, 400, SANS);
        ctx.textAlign = 'right';
        ctx.fillText(fitText(ctx, t('bmpBookMeta', {
          status: b.finished ? t('bmpBookFinished') : b.progressPct + '%',
          dur: core.formatDurationCompact(b.seconds),
          n: b.sessions,
        }), 128), 446, y);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#d0d0d0';
        ctx.fillRect(34, y + 9, 412, 8);
        ctx.fillStyle = '#000000';
        ctx.fillRect(34, y + 9, 412 * (b.progressPct / 100), 8);
      });
    }

    line(34, 690, 446, 690, 1);
    font(9.5, 400, SANS);
    ctx.fillText(fitText(ctx, t('bmpGenerated', {
      date: core.formatDateTime(stats.nowMs, stats.tzOffset, state.lang),
    }), 230), 34, 711);
    ctx.textAlign = 'right';
    ctx.fillText(fitText(ctx, t('bmpLocal'), 190), 446, 711);
    ctx.textAlign = 'left';

    // 2x downsample to 480x800 grayscale.
    const src = ctx.getImageData(0, 0, W * SS, H * SS).data;
    const gray = new Float32Array(W * H);
    const srcW = W * SS;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const off = (((y * 2 + dy) * srcW) + (x * 2 + dx)) * 4;
            sum += 0.299 * src[off] + 0.587 * src[off + 1] + 0.114 * src[off + 2];
          }
        }
        gray[y * W + x] = sum / 4;
      }
    }

    // Floyd–Steinberg dithering to the 4 native gray levels (0, 85, 170, 255).
    const levels = [0, 85, 170, 255];
    const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const old = clamp255(gray[i]);
        let best = 0;
        let bestDist = 999;
        for (let k = 0; k < 4; k++) {
          const d = Math.abs(old - levels[k]);
          if (d < bestDist) { bestDist = d; best = k; }
        }
        gray[i] = best;
        const err = old - levels[best];
        if (x + 1 < W) gray[i + 1] = clamp255(gray[i + 1] + err * 7 / 16);
        if (y + 1 < H) {
          if (x > 0) gray[i + W - 1] = clamp255(gray[i + W - 1] + err * 3 / 16);
          gray[i + W] = clamp255(gray[i + W] + err * 5 / 16);
          if (x + 1 < W) gray[i + W + 1] = clamp255(gray[i + W + 1] + err * 1 / 16);
        }
      }
    }

    // Build 2-bit BMP (bottom-up rows, 4-entry palette).
    const rowBytes = ((W * 2 + 31) / 32 | 0) * 4;
    const paletteSize = 4 * 4;
    const headerSize = 54 + paletteSize; // 70
    const imageSize = rowBytes * H; // 96000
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
    put32(18, W);
    put32(22, H);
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
    for (let outRow = 0; outRow < H; outRow++) {
      const y = H - 1 - outRow;
      const rowOff = pixelBase + outRow * rowBytes;
      for (let x = 0; x < W; x++) {
        const idx = gray[y * W + x];
        bytes[rowOff + (x >> 2)] |= (idx & 3) << (6 - 2 * (x & 3));
      }
    }
    return { bytes, canvas, width: W, height: H };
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
    let readmeOk = false;
    let bmpBytes = null;
    let bmpOk = false;
    let firstError = null;

    try {
      const report = core.buildOnDeviceReport(state.stats, state.lang, state.goalMin);
      await api.writeFile(readmePath, textToBase64(report));
      readmeOk = true;
    } catch (e) {
      firstError = e;
    }

    try {
      const built = buildPiccoBmp(state.stats, state.goalMin);
      await api.writeFile(BMP_PATH, bytesToBase64(built.bytes));
      bmpBytes = built.bytes;
      bmpOk = true;
    } catch (e) {
      if (!firstError) firstError = e;
    }

    if (!readmeOk && !bmpOk) throw firstError || new Error('write failed');
    return { readmeOk, bmpOk, bmpBytes, error: firstError };
  }

  async function savePiccoBmp() {
    if (!state.stats) return;
    const btn = $('rs-bmp');
    if (btn) btn.disabled = true;
    showAction(t('bmpPreparing'), true);
    try {
      const result = await syncOnDevice();
      let writeInfo = '';
      if (result.bmpOk && result.bmpBytes) {
        writeInfo = ' (' + Math.round(result.bmpBytes.length / 1024) + ' KB)';
        const blob = new Blob([result.bmpBytes], { type: 'image/bmp' });
        if (state.bmpUrl) URL.revokeObjectURL(state.bmpUrl);
        state.bmpUrl = URL.createObjectURL(blob);
        const resultEl = $('rs-bmp-result');
        if (resultEl) {
          resultEl.hidden = false;
          resultEl.innerHTML = `
            <div class="rs-bmp-preview"><img src="${state.bmpUrl}" alt="${esc(t('bmpPreviewAlt'))}" width="240" height="400"></div>
            <div class="rs-bmp-text">
              <h3>${esc(t('bmpReadyTitle', { size: writeInfo }))}</h3>
              <p>${esc(t('bmpSavedIn', { path: BMP_PATH }))}</p>
              <p class="rs-muted">${esc(t('bmpOpenHint'))}</p>
              <a class="rs-btn rs-btn-ghost" href="${state.bmpUrl}" download="reading-stats.bmp">${esc(t('bmpDownload'))}</a>
            </div>`;
        }
      }
      if (result.error) {
        showAction(t('onDeviceAutoError', { msg: String((result.error && result.error.message) || result.error) }), false);
      } else {
        showAction(t('bmpSaved', { path: BMP_PATH }), true);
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
