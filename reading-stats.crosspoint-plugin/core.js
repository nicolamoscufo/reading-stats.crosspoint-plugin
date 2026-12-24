/* Reading Stats (Offline) — pure data/statistics core (browser + Node tests). */
(function (root, factory) {
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else root.ReadingStatsCore = value;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY_MS = 86400000;
  const PROGRESS_SCALE = 10000;
  const HEATMAP_WEEKS = 20;

  const LOCALES = {
    it: {
      monthsShort: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
      monthsFull: [
        'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
        'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
      ],
      weekdaysShort: ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'],
      weekdaysFull: ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'],
    },
    en: {
      monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      monthsFull: [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ],
      weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      weekdaysFull: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    },
  };

  function locale(lang) {
    return LOCALES[lang] || LOCALES.en;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function localEpochOf(startSec, tzMin) {
    return startSec + (Number.isFinite(tzMin) ? tzMin : 0) * 60;
  }

  function dateKeyFromEpoch(localEpochSec) {
    return new Date(localEpochSec * 1000).toISOString().slice(0, 10);
  }

  function dayNum(key) {
    const parts = String(key).split('-').map(Number);
    return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / DAY_MS);
  }

  function keyFromDayNum(n) {
    return new Date(n * DAY_MS).toISOString().slice(0, 10);
  }

  function addDays(key, delta) {
    return keyFromDayNum(dayNum(key) + delta);
  }

  function weekdayIndex(key) {
    return (new Date(dayNum(key) * DAY_MS).getUTCDay() + 6) % 7; // Monday = 0
  }

  function normalizeSession(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const start = Number(raw.start);
    const secs = Number(raw.secs);
    if (!Number.isFinite(start) || start <= 0 || !Number.isFinite(secs) || secs <= 0) return null;
    const tz = Number.isFinite(Number(raw.tz)) ? Number(raw.tz) : 0;
    const localEpoch = localEpochOf(start, tz);
    const dateKey = dateKeyFromEpoch(localEpoch);
    const from = clamp(Math.round(Number(raw.from) || 0), 0, PROGRESS_SCALE);
    const to = clamp(Math.round(Number(raw.to) || 0), 0, PROGRESS_SCALE);
    const path = typeof raw.path === 'string' ? raw.path : '';
    let title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) {
      const base = path.split('/').filter(Boolean).pop() || '';
      title = base || 'Untitled';
    }
    return {
      doc: typeof raw.doc === 'string' ? raw.doc : '',
      start: Math.round(start),
      secs: Math.round(secs),
      tz,
      from,
      to,
      title,
      path,
      clk: !!raw.clk,
      localEpoch,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      weekday: weekdayIndex(dateKey),
    };
  }

  function parseSessions(text) {
    const sessions = [];
    let invalid = 0;
    const src = String(text == null ? '' : text);
    for (const rawLine of src.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch (e) {
        invalid++;
        continue;
      }
      const session = normalizeSession(obj);
      if (!session) {
        invalid++;
        continue;
      }
      sessions.push(session);
    }
    sessions.sort((a, b) => a.start - b.start);
    return { sessions, invalid };
  }

  function computeStats(input, options) {
    const opts = options || {};
    const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const rawSessions = Array.isArray(input) ? input : (input && input.sessions) || [];
    const sessions = rawSessions.map(normalizeSession).filter(Boolean).sort((a, b) => a.start - b.start);

    const browserTz = -new Date(nowMs).getTimezoneOffset();
    const latestTz = sessions.length ? sessions[sessions.length - 1].tz : browserTz;
    const tzOffset = Number.isFinite(opts.tzOffset) ? opts.tzOffset : latestTz;
    const todayKey = dateKeyFromEpoch(nowMs / 1000 + tzOffset * 60);
    const todayNum = dayNum(todayKey);

    const dailyMap = new Map(); // dateKey -> { secs, sessions }
    const monthMap = new Map(); // YYYY-MM -> { secs, sessions }
    const bookMap = new Map();
    let totalSeconds = 0;
    let bestDayKey = null;
    let bestSession = null;

    for (const s of sessions) {
      totalSeconds += s.secs;

      const day = dailyMap.get(s.dateKey) || { secs: 0, sessions: 0 };
      day.secs += s.secs;
      day.sessions += 1;
      dailyMap.set(s.dateKey, day);

      const month = monthMap.get(s.monthKey) || { key: s.monthKey, secs: 0, sessions: 0, activeDays: new Set() };
      month.secs += s.secs;
      month.sessions += 1;
      month.activeDays.add(s.dateKey);
      monthMap.set(s.monthKey, month);

      if (!bestDayKey || day.secs > dailyMap.get(bestDayKey).secs) bestDayKey = s.dateKey;
      if (!bestSession || s.secs > bestSession.secs) bestSession = s;

      const bookKey = s.path || s.title || s.doc || 'unknown';
      const book = bookMap.get(bookKey) || {
        key: bookKey,
        title: s.title,
        path: s.path,
        seconds: 0,
        sessions: 0,
        firstStart: s.start,
        lastStart: s.start,
        lastLocalEpoch: s.localEpoch,
        lastDateKey: s.dateKey,
        minProgressBp: s.from,
        maxProgressBp: s.to,
        finished: false,
      };
      book.title = s.title || book.title;
      book.seconds += s.secs;
      book.sessions += 1;
      book.firstStart = Math.min(book.firstStart, s.start);
      if (s.start >= book.lastStart) {
        book.lastStart = s.start;
        book.lastLocalEpoch = s.localEpoch;
        book.lastDateKey = s.dateKey;
      }
      book.minProgressBp = Math.min(book.minProgressBp, s.from);
      book.maxProgressBp = Math.max(book.maxProgressBp, s.to);
      book.finished = book.finished || s.to >= PROGRESS_SCALE;
      bookMap.set(bookKey, book);
    }

    const books = Array.from(bookMap.values()).map((b) => ({
      ...b,
      finished: b.finished || b.maxProgressBp >= PROGRESS_SCALE,
      progressPct: b.finished || b.maxProgressBp >= PROGRESS_SCALE
        ? 100
        : clamp(Math.round(b.maxProgressBp / (PROGRESS_SCALE / 100)), 0, 100),
    })).sort((a, b) => b.seconds - a.seconds || b.lastStart - a.lastStart);

    const booksFinished = books.filter((b) => b.finished).length;
    const activeDays = dailyMap.size;
    const bestDayEntry = bestDayKey ? dailyMap.get(bestDayKey) : null;

    function hasReading(key) {
      const entry = dailyMap.get(key);
      return !!entry && entry.secs > 0;
    }

    // Current and longest daily reading streaks.
    let currentStreak = 0;
    let cursor = hasReading(todayKey)
      ? todayKey
      : hasReading(addDays(todayKey, -1))
        ? addDays(todayKey, -1)
        : null;
    while (cursor && hasReading(cursor)) {
      currentStreak++;
      cursor = addDays(cursor, -1);
    }
    let longestStreak = 0;
    let run = 0;
    let prevDay = null;
    for (const key of Array.from(dailyMap.keys()).sort()) {
      if (!hasReading(key)) continue;
      const n = dayNum(key);
      if (prevDay !== null && n === prevDay + 1) run++;
      else run = 1;
      if (run > longestStreak) longestStreak = run;
      prevDay = n;
    }

    // Last 30 calendar days, zero-filled.
    const last30 = [];
    for (let i = 29; i >= 0; i--) {
      const key = addDays(todayKey, -i);
      const entry = dailyMap.get(key);
      last30.push({
        key,
        secs: entry ? entry.secs : 0,
        sessions: entry ? entry.sessions : 0,
        isToday: key === todayKey,
      });
    }
    const last14 = last30.slice(-14);

    // Reading time by hour of day (splits a session across hour boundaries).
    const hourly = new Array(24).fill(0);
    for (const s of sessions) {
      let cur = s.localEpoch;
      let rem = s.secs;
      while (rem > 0) {
        const hourStart = Math.floor(cur / 3600) * 3600;
        const take = Math.min(rem, hourStart + 3600 - cur);
        const hour = ((Math.floor(cur / 3600) % 24) + 24) % 24;
        hourly[hour] += take;
        cur += take;
        rem -= take;
      }
    }

    // Reading time by weekday.
    const weekdayTotals = new Array(7).fill(0);
    for (const s of sessions) weekdayTotals[s.weekday] += s.secs;

    // 20-week calendar heatmap, Monday-first columns, ending in the current week.
    const todayDow = weekdayIndex(todayKey);
    const heatStartKey = addDays(todayKey, -((HEATMAP_WEEKS - 1) * 7 + todayDow));
    const weeks = [];
    for (let c = 0; c < HEATMAP_WEEKS; c++) {
      const days = [];
      for (let r = 0; r < 7; r++) {
        const key = addDays(heatStartKey, c * 7 + r);
        const future = dayNum(key) > todayNum;
        const entry = future ? null : dailyMap.get(key);
        const secs = entry ? entry.secs : 0;
        const minutes = secs / 60;
        const level = secs <= 0 ? 0 : minutes < 15 ? 1 : minutes < 30 ? 2 : minutes < 60 ? 3 : 4;
        days.push({ key, secs, level, future, isToday: key === todayKey });
      }
      weeks.push({ days });
    }

    const todaySeconds = (dailyMap.get(todayKey) || {}).secs || 0;
    const yesterdaySeconds = (dailyMap.get(addDays(todayKey, -1)) || {}).secs || 0;
    const last7Seconds = last30.slice(-7).reduce((sum, d) => sum + d.secs, 0);
    const maxSessionSeconds = bestSession ? bestSession.secs : 0;

    const milestones = [
      { id: 'first', icon: '✦', achieved: sessions.length >= 1, progress: clamp(sessions.length, 0, 1) },
      { id: 'hour1', icon: '◷', achieved: totalSeconds >= 3600, progress: clamp(totalSeconds / 3600, 0, 1) },
      { id: 'hour5', icon: '◷', achieved: totalSeconds >= 5 * 3600, progress: clamp(totalSeconds / (5 * 3600), 0, 1) },
      { id: 'hour10', icon: '◷', achieved: totalSeconds >= 10 * 3600, progress: clamp(totalSeconds / (10 * 3600), 0, 1) },
      { id: 'hour25', icon: '◷', achieved: totalSeconds >= 25 * 3600, progress: clamp(totalSeconds / (25 * 3600), 0, 1) },
      { id: 'hour50', icon: '★', achieved: totalSeconds >= 50 * 3600, progress: clamp(totalSeconds / (50 * 3600), 0, 1) },
      { id: 'hour100', icon: '★', achieved: totalSeconds >= 100 * 3600, progress: clamp(totalSeconds / (100 * 3600), 0, 1) },
      { id: 'book1', icon: '▤', achieved: booksFinished >= 1, progress: clamp(booksFinished, 0, 1) },
      { id: 'book3', icon: '▤', achieved: booksFinished >= 3, progress: clamp(booksFinished / 3, 0, 1) },
      { id: 'book5', icon: '▤', achieved: booksFinished >= 5, progress: clamp(booksFinished / 5, 0, 1) },
      { id: 'streak3', icon: '⚡', achieved: longestStreak >= 3, progress: clamp(longestStreak / 3, 0, 1) },
      { id: 'streak7', icon: '⚡', achieved: longestStreak >= 7, progress: clamp(longestStreak / 7, 0, 1) },
      { id: 'streak30', icon: '⚡', achieved: longestStreak >= 30, progress: clamp(longestStreak / 30, 0, 1) },
      { id: 'marathon', icon: '☕', achieved: maxSessionSeconds >= 3600, progress: clamp(maxSessionSeconds / 3600, 0, 1) },
      { id: 'marathon2', icon: '☕', achieved: maxSessionSeconds >= 7200, progress: clamp(maxSessionSeconds / 7200, 0, 1) },
    ];

    const recent = sessions.slice().sort((a, b) => b.start - a.start).slice(0, 8);
    const sortedDayKeys = Array.from(dailyMap.keys()).sort();
    const monthly = Array.from(monthMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((m) => ({
        key: m.key,
        secs: m.secs,
        sessions: m.sessions,
        activeDays: m.activeDays.size,
      }));

    return {
      nowMs,
      tzOffset,
      todayKey,
      firstDateKey: sessions.length ? sessions[0].dateKey : null,
      lastDateKey: sessions.length ? sessions[sessions.length - 1].dateKey : null,
      totalSeconds,
      totalSessions: sessions.length,
      activeDays,
      averagePerActiveDaySeconds: activeDays ? totalSeconds / activeDays : 0,
      averagePerSessionSeconds: sessions.length ? totalSeconds / sessions.length : 0,
      todaySeconds,
      yesterdaySeconds,
      last7Seconds,
      currentStreak,
      longestStreak,
      books,
      booksStarted: books.length,
      booksFinished,
      bestDay: bestDayKey ? { key: bestDayKey, secs: dailyMap.get(bestDayKey).secs, sessions: dailyMap.get(bestDayKey).sessions } : null,
      bestSession,
      dailyMap: Object.fromEntries(sortedDayKeys.map((k) => [k, dailyMap.get(k)])),
      sortedDayKeys,
      monthly,
      allSessions: sessions,
      last30,
      last14,
      hourly,
      weekdayTotals,
      heatmap: { weeks, startKey: heatStartKey, endKey: todayKey },
      milestones,
      recent,
    };
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s === 0) return '0 min';
    if (s < 60) return s + ' s';
    const totalMin = Math.round(s / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return m ? h + ' h ' + pad2(m) + ' min' : h + ' h';
    return totalMin + ' min';
  }

  function formatDurationCompact(seconds) {
    const s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s === 0) return '0m';
    if (s < 60) return s + 's';
    const totalMin = Math.round(s / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return m ? h + 'h ' + pad2(m) + 'm' : h + 'h';
    return totalMin + 'm';
  }

  function formatDateKeyShort(key, lang) {
    if (!key) return '';
    const l = locale(lang);
    const parts = String(key).split('-').map(Number);
    return parts[2] + ' ' + l.monthsShort[parts[1] - 1];
  }

  function formatDateKeyLong(key, lang) {
    if (!key) return '';
    const l = locale(lang);
    const parts = String(key).split('-').map(Number);
    return parts[2] + ' ' + l.monthsFull[parts[1] - 1] + ' ' + parts[0];
  }

  function formatMonthKeyLong(key, lang) {
    if (!key) return '';
    const l = locale(lang);
    const parts = String(key).split('-').map(Number);
    return l.monthsFull[parts[1] - 1] + ' ' + parts[0];
  }

  function formatMonthKeyShort(key, lang) {
    if (!key) return '';
    const l = locale(lang);
    const parts = String(key).split('-').map(Number);
    return l.monthsShort[parts[1] - 1] + ' ' + String(parts[0]).slice(2);
  }

  function formatDateRange(stats, lang) {
    if (!stats.firstDateKey) return '';
    const a = stats.firstDateKey;
    const b = stats.lastDateKey || stats.firstDateKey;
    if (a === b) return formatDateKeyLong(a, lang);
    const ay = a.slice(0, 4);
    const by = b.slice(0, 4);
    if (ay === by) return formatDateKeyShort(a, lang) + ' – ' + formatDateKeyLong(b, lang);
    return formatDateKeyLong(a, lang) + ' – ' + formatDateKeyLong(b, lang);
  }

  function formatSessionWhen(session, lang) {
    const l = locale(lang);
    const d = new Date(session.localEpoch * 1000);
    const dow = l.weekdaysShort[(d.getUTCDay() + 6) % 7];
    return dow + ' ' + d.getUTCDate() + ' ' + l.monthsShort[d.getUTCMonth()] + ', ' +
      pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  }

  function formatDateTime(nowMs, tzOffset, lang) {
    const l = locale(lang);
    const localEpoch = nowMs / 1000 + (Number.isFinite(tzOffset) ? tzOffset : 0) * 60;
    const d = new Date(localEpoch * 1000);
    return d.getUTCDate() + ' ' + l.monthsFull[d.getUTCMonth()] + ' ' + d.getUTCFullYear() +
      ', ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  }

  function csvCell(value) {
    const text = value == null ? '' : String(value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function csvNumber(value) {
    return String(Math.round((Number(value) || 0) * 10) / 10).replace('.', ',');
  }

  const CSV_TEXT = {
    it: {
      title: 'Statistiche di lettura CrossPoint',
      generated: 'Generato il',
      summary: 'RIEPILOGO',
      metric: 'Voce',
      value: 'Valore',
      totalMin: 'Tempo totale (minuti)',
      sessions: 'Sessioni',
      activeDays: 'Giorni attivi',
      booksStarted: 'Libri iniziati',
      booksFinished: 'Libri finiti',
      currentStreak: 'Serie attuale (giorni)',
      longestStreak: 'Record serie (giorni)',
      daily: 'GIORNALIERO',
      date: 'Data',
      minutes: 'Minuti',
      seconds: 'Secondi',
      monthly: 'MENSILE',
      month: 'Mese',
      books: 'LIBRI',
      bookTitle: 'Titolo',
      bookPath: 'Percorso',
      bookProgress: 'Progresso %',
      finished: 'Finito',
      lastRead: 'Ultima lettura',
      allSessions: 'SESSIONI',
      when: 'Quando',
      fromPct: 'Da %',
      toPct: 'A %',
      yes: 'sì',
      no: 'no',
    },
    en: {
      title: 'CrossPoint Reading Stats',
      generated: 'Generated on',
      summary: 'SUMMARY',
      metric: 'Metric',
      value: 'Value',
      totalMin: 'Total time (minutes)',
      sessions: 'Sessions',
      activeDays: 'Active days',
      booksStarted: 'Books started',
      booksFinished: 'Books finished',
      currentStreak: 'Current streak (days)',
      longestStreak: 'Longest streak (days)',
      daily: 'DAILY',
      date: 'Date',
      minutes: 'Minutes',
      seconds: 'Seconds',
      monthly: 'MONTHLY',
      month: 'Month',
      books: 'BOOKS',
      bookTitle: 'Title',
      bookPath: 'Path',
      bookProgress: 'Progress %',
      finished: 'Finished',
      lastRead: 'Last read',
      allSessions: 'SESSIONS',
      when: 'When',
      fromPct: 'From %',
      toPct: 'To %',
      yes: 'yes',
      no: 'no',
    },
  };

  function buildCsv(stats, lang) {
    const l = CSV_TEXT[lang] || CSV_TEXT.en;
    const f = (key) => l[key];
    const lines = [];
    lines.push(csvCell(f('title')));
    lines.push(csvCell(f('generated')) + ';' + csvCell(formatDateTime(stats.nowMs, stats.tzOffset, lang)));
    lines.push('');
    lines.push(csvCell(f('summary')));
    lines.push([f('metric'), f('value')].map(csvCell).join(';'));
    const summary = [
      [f('totalMin'), csvNumber(stats.totalSeconds / 60)],
      [f('sessions'), stats.totalSessions],
      [f('activeDays'), stats.activeDays],
      [f('booksStarted'), stats.booksStarted],
      [f('booksFinished'), stats.booksFinished],
      [f('currentStreak'), stats.currentStreak],
      [f('longestStreak'), stats.longestStreak],
    ];
    for (const [name, value] of summary) lines.push([csvCell(name), csvCell(value)].join(';'));
    lines.push('');
    lines.push(csvCell(f('daily')));
    lines.push([f('date'), f('minutes'), f('seconds'), f('sessions')].map(csvCell).join(';'));
    for (const key of stats.sortedDayKeys) {
      const entry = stats.dailyMap[key];
      lines.push([
        csvCell(key),
        csvNumber(entry.secs / 60),
        csvCell(entry.secs),
        csvCell(entry.sessions),
      ].join(';'));
    }
    lines.push('');
    lines.push(csvCell(f('monthly')));
    lines.push([f('month'), f('minutes'), f('seconds'), f('sessions'), f('activeDays')].map(csvCell).join(';'));
    for (const m of stats.monthly) {
      lines.push([
        csvCell(m.key),
        csvNumber(m.secs / 60),
        csvCell(m.secs),
        csvCell(m.sessions),
        csvCell(m.activeDays),
      ].join(';'));
    }
    lines.push('');
    lines.push(csvCell(f('books')));
    lines.push([f('bookTitle'), f('bookPath'), f('minutes'), f('seconds'), f('sessions'),
      f('bookProgress'), f('finished'), f('lastRead')].map(csvCell).join(';'));
    for (const b of stats.books) {
      lines.push([
        csvCell(b.title),
        csvCell(b.path),
        csvNumber(b.seconds / 60),
        csvCell(b.seconds),
        csvCell(b.sessions),
        csvCell(b.finished ? 100 : b.progressPct),
        csvCell(b.finished ? f('yes') : f('no')),
        csvCell(formatDateKeyShort(b.lastDateKey, lang)),
      ].join(';'));
    }
    lines.push('');
    lines.push(csvCell(f('allSessions')));
    lines.push([f('when'), f('bookTitle'), f('minutes'), f('seconds'), f('fromPct'), f('toPct'), f('finished')]
      .map(csvCell).join(';'));
    for (const s of stats.allSessions) {
      lines.push([
        csvCell(formatSessionWhen(s, lang)),
        csvCell(s.title),
        csvNumber(s.secs / 60),
        csvCell(s.secs),
        csvCell((s.from / 100).toFixed(2)),
        csvCell((s.to / 100).toFixed(2)),
        csvCell(s.to >= PROGRESS_SCALE ? f('yes') : f('no')),
      ].join(';'));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  const MILESTONE_TEXT = {
    it: {
      first: ['Prima sessione', 'Apri un libro e leggi almeno 10 secondi'],
      hour1: ['1 ora di lettura', 'Un’ora accumulata in totale'],
      hour5: ['5 ore', 'Cinque ore accumulate'],
      hour10: ['10 ore', 'Dieci ore accumulate'],
      hour25: ['25 ore', 'Un giorno intero di lettura'],
      hour50: ['50 ore', 'Cinquanta ore accumulate'],
      hour100: ['100 ore', 'Cento ore accumulate'],
      book1: ['Primo libro finito', 'Arriva all’ultima pagina'],
      book3: ['3 libri finiti', 'Tre libri completati'],
      book5: ['5 libri finiti', 'Cinque libri completati'],
      streak3: ['3 giorni di fila', 'Leggi per tre giorni consecutivi'],
      streak7: ['7 giorni di fila', 'Una settimana senza interruzioni'],
      streak30: ['30 giorni di fila', 'Un mese di lettura quotidiana'],
      marathon: ['Un’ora di fila', 'Una singola sessione da 60 minuti'],
      marathon2: ['Maratona', 'Una singola sessione da 2 ore'],
    },
    en: {
      first: ['First session', 'Open a book and read for at least 10 seconds'],
      hour1: ['1 hour of reading', 'One hour accumulated in total'],
      hour5: ['5 hours', 'Five hours accumulated'],
      hour10: ['10 hours', 'Ten hours accumulated'],
      hour25: ['25 hours', 'A full day of reading'],
      hour50: ['50 hours', 'Fifty hours accumulated'],
      hour100: ['100 hours', 'One hundred hours accumulated'],
      book1: ['First finished book', 'Reach the last page'],
      book3: ['3 finished books', 'Three books completed'],
      book5: ['5 finished books', 'Five books completed'],
      streak3: ['3-day streak', 'Read on three consecutive days'],
      streak7: ['7-day streak', 'A whole week without gaps'],
      streak30: ['30-day streak', 'A month of daily reading'],
      marathon: ['One-hour session', 'A single 60-minute session'],
      marathon2: ['Marathon', 'A single 2-hour session'],
    },
  };

  function milestoneText(id, lang) {
    const dict = MILESTONE_TEXT[lang] || MILESTONE_TEXT.en;
    return dict[id] || MILESTONE_TEXT.en[id] || [id, ''];
  }

  const REPORT_TEXT = {
    it: {
      title: 'STATISTICHE DI LETTURA',
      updated: 'Aggiornato',
      period: 'Periodo',
      summary: 'RIEPILOGO',
      total: 'Tempo totale: {dur} ({sessions})',
      todayNoGoal: 'Oggi: {today}',
      todayGoal: 'Oggi: {today} / obiettivo {goal} min ({status})',
      goalReached: 'raggiunto',
      goalLeft: 'mancano {left}',
      streak: 'Serie attuale: {cur} {daysCur} (record: {best} {daysBest})',
      books: 'Libri: {started} {startedWord}, {finished} {finishedWord}',
      activeDays: 'Giorni attivi: {days} - media {avg} al giorno',
      last7: 'Ultimi 7 giorni: {dur}',
      recent14: 'ULTIMI 14 GIORNI',
      noRecent14: 'Nessuna lettura negli ultimi 14 giorni.',
      monthly: 'CRONOLOGIA MENSILE',
      monthlyNone: 'Nessun mese registrato.',
      monthlyLine: '{month}: {dur} ({sessions})',
      monthlyMore: '... e altri {n} mesi',
      booksTitle: 'LIBRI',
      booksNone: 'Nessun libro registrato.',
      bookLine: '- {title} - {status} - {dur} - {sessions}',
      bookFinished: 'Finito',
      recent: 'ULTIME SESSIONI',
      recentNone: 'Nessuna sessione.',
      recentLine: '- {when} - {title} - {dur}',
      achievements: 'TRAGUARDI ({achieved}/{total})',
      unlocked: 'Sbloccati: {titles}',
      next: 'Prossimi: {titles}',
      none: 'nessuno',
      footer1: 'Apri File Transfer -> Plugins -> Reading Stats (Offline) nel browser locale per aggiornare questo riepilogo e /images/reading-stats.bmp.',
      footer2: 'Nessun dato lascia il dispositivo.',
    },
    en: {
      title: 'READING STATS',
      updated: 'Updated',
      period: 'Period',
      summary: 'SUMMARY',
      total: 'Total time: {dur} ({sessions})',
      todayNoGoal: 'Today: {today}',
      todayGoal: 'Today: {today} / goal {goal} min ({status})',
      goalReached: 'reached',
      goalLeft: '{left} left',
      streak: 'Current streak: {cur} {daysCur} (record: {best} {daysBest})',
      books: 'Books: {started} {startedWord}, {finished} {finishedWord}',
      activeDays: 'Active days: {days} - average {avg} per day',
      last7: 'Last 7 days: {dur}',
      recent14: 'LAST 14 DAYS',
      noRecent14: 'No reading in the last 14 days.',
      monthly: 'MONTHLY HISTORY',
      monthlyNone: 'No months recorded.',
      monthlyLine: '{month}: {dur} ({sessions})',
      monthlyMore: '... and {n} more months',
      booksTitle: 'BOOKS',
      booksNone: 'No books recorded.',
      bookLine: '- {title} - {status} - {dur} - {sessions}',
      bookFinished: 'Finished',
      recent: 'RECENT SESSIONS',
      recentNone: 'No sessions.',
      recentLine: '- {when} - {title} - {dur}',
      achievements: 'ACHIEVEMENTS ({achieved}/{total})',
      unlocked: 'Unlocked: {titles}',
      next: 'Next: {titles}',
      none: 'none',
      footer1: 'Open File Transfer -> Plugins -> Reading Stats (Offline) in the local browser to refresh this summary and /images/reading-stats.bmp.',
      footer2: 'No data leaves the device.',
    },
  };

  function fill(template, vars) {
    let out = template;
    for (const [key, value] of Object.entries(vars || {})) {
      out = out.split('{' + key + '}').join(String(value));
    }
    return out;
  }

  function utf8Length(text) {
    return new TextEncoder().encode(String(text)).length;
  }

  function truncateUtf8(text, maxBytes) {
    const src = String(text);
    if (utf8Length(src) <= maxBytes) return src;
    let lo = 0;
    let hi = src.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (utf8Length(src.slice(0, mid)) <= maxBytes) lo = mid;
      else hi = mid - 1;
    }
    let out = src.slice(0, lo);
    while (out && /[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1);
    return out;
  }

  // Plain-text summary written by the browser plugin into its README.md so the
  // reader's Home -> Plugins picker displays live stats directly on the e-ink
  // screen (the firmware caps that README at 16 KiB; we stay below 15 KB).
  function buildOnDeviceReport(stats, lang, goalMin) {
    const lg = lang === 'it' ? 'it' : 'en';
    const r = REPORT_TEXT[lg];
    const it = lg === 'it';
    const dayWord = (n) => (it ? (n === 1 ? 'giorno' : 'giorni') : (n === 1 ? 'day' : 'days'));
    const sessionWord = (n) => (it ? (n === 1 ? 'sessione' : 'sessioni') : (n === 1 ? 'session' : 'sessions'));
    const startedWord = (n) => (it ? (n === 1 ? 'iniziato' : 'iniziati') : 'started');
    const finishedWord = (n) => (it ? (n === 1 ? 'finito' : 'finiti') : 'finished');
    const lines = [];

    lines.push(r.title);
    lines.push('='.repeat(Math.max(8, r.title.length)));
    lines.push(r.updated + ': ' + formatDateTime(stats.nowMs, stats.tzOffset, lang));
    lines.push(r.period + ': ' + formatDateRange(stats, lang));
    lines.push('');

    lines.push(r.summary);
    lines.push('-'.repeat(r.summary.length));
    lines.push(fill(r.total, {
      dur: formatDuration(stats.totalSeconds),
      sessions: stats.totalSessions + ' ' + sessionWord(stats.totalSessions),
    }));
    if (goalMin > 0) {
      const reached = stats.todaySeconds >= goalMin * 60;
      const left = Math.max(0, goalMin * 60 - stats.todaySeconds);
      lines.push(fill(r.todayGoal, {
        today: formatDuration(stats.todaySeconds),
        goal: goalMin,
        status: reached ? r.goalReached : fill(r.goalLeft, { left: formatDuration(left) }),
      }));
    } else {
      lines.push(fill(r.todayNoGoal, { today: formatDuration(stats.todaySeconds) }));
    }
    lines.push(fill(r.streak, {
      cur: stats.currentStreak,
      best: stats.longestStreak,
      daysCur: dayWord(stats.currentStreak),
      daysBest: dayWord(stats.longestStreak),
    }));
    lines.push(fill(r.books, {
      started: stats.booksStarted,
      finished: stats.booksFinished,
      startedWord: startedWord(stats.booksStarted),
      finishedWord: finishedWord(stats.booksFinished),
    }));
    lines.push(fill(r.activeDays, {
      days: stats.activeDays,
      avg: formatDurationCompact(stats.averagePerActiveDaySeconds),
    }));
    lines.push(fill(r.last7, { dur: formatDuration(stats.last7Seconds) }));
    lines.push('');

    lines.push(r.recent14);
    lines.push('-'.repeat(r.recent14.length));
    const active14 = stats.last14.filter((d) => d.secs > 0).slice().reverse();
    if (!active14.length) {
      lines.push(r.noRecent14);
    } else {
      const max14 = Math.max(1, ...active14.map((d) => d.secs));
      for (const d of active14) {
        const barLen = Math.max(1, Math.round((d.secs / max14) * 10));
        lines.push(formatDateKeyShort(d.key, lang).padEnd(7, ' ') + ' ' +
          '#'.repeat(barLen).padEnd(10, ' ') + ' ' + formatDuration(d.secs));
      }
    }
    lines.push('');

    lines.push(r.monthly);
    lines.push('-'.repeat(r.monthly.length));
    const months = stats.monthly.slice().reverse();
    if (!months.length) {
      lines.push(r.monthlyNone);
    } else {
      for (const m of months.slice(0, 12)) {
        lines.push(fill(r.monthlyLine, {
          month: formatMonthKeyLong(m.key, lang),
          dur: formatDurationCompact(m.secs),
          sessions: m.sessions + ' ' + sessionWord(m.sessions),
        }));
      }
      if (months.length > 12) lines.push(fill(r.monthlyMore, { n: months.length - 12 }));
    }
    lines.push('');

    lines.push(r.booksTitle);
    lines.push('-'.repeat(r.booksTitle.length));
    if (!stats.books.length) {
      lines.push(r.booksNone);
    } else {
      for (const b of stats.books.slice(0, 10)) {
        lines.push(fill(r.bookLine, {
          title: b.title,
          status: b.finished ? r.bookFinished : b.progressPct + '%',
          dur: formatDuration(b.seconds),
          sessions: b.sessions + ' ' + sessionWord(b.sessions),
        }));
      }
      if (stats.books.length > 10) lines.push('... +' + (stats.books.length - 10));
    }
    lines.push('');

    const achieved = stats.milestones.filter((m) => m.achieved);
    const next = stats.milestones.filter((m) => !m.achieved).slice(0, 3);
    lines.push(fill(r.achievements, { achieved: achieved.length, total: stats.milestones.length }));
    lines.push('-'.repeat(r.achievements.length + 4));
    lines.push(fill(r.unlocked, {
      titles: achieved.length
        ? achieved.map((m) => milestoneText(m.id, lg)[0]).join(', ')
        : r.none,
    }));
    if (next.length) {
      lines.push(fill(r.next, { titles: next.map((m) => milestoneText(m.id, lg)[0]).join(', ') }));
    }
    lines.push('');

    lines.push(r.recent);
    lines.push('-'.repeat(r.recent.length));
    if (!stats.recent.length) {
      lines.push(r.recentNone);
    } else {
      for (const s of stats.recent.slice(0, 5)) {
        lines.push(fill(r.recentLine, {
          when: formatSessionWhen(s, lang),
          title: s.title,
          dur: formatDuration(s.secs),
        }));
      }
    }
    lines.push('');
    lines.push(r.footer1);
    lines.push(r.footer2);
    lines.push('');
    return truncateUtf8(lines.join('\n'), 15000);
  }

  return {
    DAY_MS,
    PROGRESS_SCALE,
    HEATMAP_WEEKS,
    LOCALES,
    parseSessions,
    normalizeSession,
    computeStats,
    formatDuration,
    formatDurationCompact,
    formatDateKeyShort,
    formatDateKeyLong,
    formatMonthKeyShort,
    formatMonthKeyLong,
    formatDateRange,
    formatSessionWhen,
    formatDateTime,
    buildCsv,
    buildOnDeviceReport,
    MILESTONE_TEXT,
    milestoneText,
    dateKeyFromEpoch,
    addDays,
    dayNum,
  };
});
