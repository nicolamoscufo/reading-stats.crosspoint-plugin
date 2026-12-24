'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const core = require('../reading-stats.crosspoint-plugin/core.js');
const fixturePath = path.join(__dirname, 'fixtures', 'reading_sessions.jsonl');
const fixtureText = fs.readFileSync(fixturePath, 'utf8');
const nowMs = Date.UTC(2026, 11, 12, 17, 0, 0); // 18:00 local with tz +60
const opts = { nowMs, tzOffset: 60 };

function fixtureStats() {
  const parsed = core.parseSessions(fixtureText);
  return { parsed, stats: core.computeStats(parsed, opts) };
}

test('parseSessions parses valid JSONL and ignores malformed lines', () => {
  const parsed = core.parseSessions(fixtureText + '\nnot json\n{}\n{"start":1,"secs":0}\n');
  assert.equal(parsed.sessions.length, 13);
  assert.equal(parsed.invalid, 3);
  assert.deepEqual(
    parsed.sessions.map((s) => s.start),
    parsed.sessions.map((s) => s.start).slice().sort((a, b) => a - b),
  );
});

test('parseSessions handles empty input', () => {
  assert.deepEqual(core.parseSessions(''), { sessions: [], invalid: 0 });
  assert.deepEqual(core.parseSessions(null), { sessions: [], invalid: 0 });
});

test('computeStats totals, books, streaks and monthly history', () => {
  const { stats } = fixtureStats();
  assert.equal(stats.totalSeconds, 25500);
  assert.equal(stats.totalSessions, 13);
  assert.equal(stats.activeDays, 13);
  assert.equal(stats.booksStarted, 3);
  assert.equal(stats.booksFinished, 1);
  assert.equal(stats.currentStreak, 5); // 8–12 December
  assert.equal(stats.longestStreak, 6); // 20–25 November
  assert.equal(stats.todayKey, '2026-12-12');
  assert.equal(stats.todaySeconds, 3000);
  assert.equal(stats.yesterdaySeconds, 2000);
  assert.equal(stats.bestDay.key, '2026-11-23');
  assert.equal(stats.bestDay.secs, 3600);
  assert.equal(stats.bestSession.title, 'Il nome della rosa');
  assert.equal(stats.bestSession.secs, 3600);

  const byTitle = Object.fromEntries(stats.books.map((b) => [b.title, b]));
  assert.equal(byTitle['Il nome della rosa'].finished, true);
  assert.equal(byTitle['Il nome della rosa'].progressPct, 100);
  assert.equal(byTitle['Il nome della rosa'].seconds, 12600);
  assert.equal(byTitle['Le città invisibili'].progressPct, 45);
  assert.equal(byTitle['Le città invisibili'].finished, false);
  assert.equal(byTitle['Se una notte d’inverno un viaggiatore'].progressPct, 18);

  assert.equal(stats.monthly.length, 2);
  assert.deepEqual(stats.monthly.map((m) => [m.key, m.secs, m.sessions, m.activeDays]), [
    ['2026-11', 15300, 8, 8],
    ['2026-12', 10200, 5, 5],
  ]);
  assert.equal(stats.allSessions.length, 13);
  assert.equal(stats.recent.length, 8);
  assert.equal(stats.recent[0].title, 'Le città invisibili');
});

test('charts and heatmap have the expected shape', () => {
  const { stats } = fixtureStats();
  assert.equal(stats.last30.length, 30);
  assert.equal(stats.last14.length, 14);
  assert.equal(stats.last30[stats.last30.length - 1].key, '2026-12-12');
  assert.equal(stats.last30[stats.last30.length - 1].isToday, true);
  assert.equal(stats.hourly.length, 24);
  assert.equal(stats.weekdayTotals.length, 7);
  assert.equal(stats.weekdayTotals[0], 3600); // Monday 23 Nov only in this fixture
  assert.equal(stats.heatmap.weeks.length, 20);
  assert.equal(stats.heatmap.weeks.flatMap((w) => w.days).length, 140);
  const days = stats.heatmap.weeks.flatMap((w) => w.days);
  assert.equal(days[0].key, '2026-07-27'); // Monday of 19 weeks before current week
  assert.equal(days.find((d) => d.isToday).key, '2026-12-12');
  assert.equal(days.find((d) => d.isToday).level, 3); // 50 minutes -> 30..60 min level
});

test('milestones and progress values are computed', () => {
  const { stats } = fixtureStats();
  const byId = Object.fromEntries(stats.milestones.map((m) => [m.id, m]));
  assert.equal(byId.first.achieved, true);
  assert.equal(byId.hour1.achieved, true);
  assert.equal(byId.hour5.achieved, true);
  assert.equal(byId.hour10.achieved, false);
  assert.equal(byId.hour25.achieved, false);
  assert.equal(byId.book1.achieved, true);
  assert.equal(byId.book3.achieved, false);
  assert.equal(byId.streak3.achieved, true);
  assert.equal(byId.streak7.achieved, false);
  assert.equal(byId.marathon.achieved, true);
  assert.equal(byId.marathon2.achieved, false);
  assert.ok(byId.hour10.progress > 0 && byId.hour10.progress < 1);
});

test('hourly distribution splits sessions across hour boundaries', () => {
  const sessions = core.parseSessions(JSON.stringify({
    start: Date.UTC(2026, 11, 10, 22, 30) / 1000,
    secs: 7200,
    tz: 60,
    from: 0,
    to: 100,
    title: 'Night',
  }));
  const stats = core.computeStats(sessions, { nowMs: Date.UTC(2026, 11, 11, 12), tzOffset: 60 });
  // 22:30 UTC + 60 min = 23:30 local; two hours span 23, 0 and 1.
  assert.equal(Math.round(stats.hourly[23] / 60), 30);
  assert.equal(Math.round(stats.hourly[0] / 60), 60);
  assert.equal(Math.round(stats.hourly[1] / 60), 30);
});

test('timezone offset controls the local day grouping', () => {
  const start = Date.UTC(2026, 11, 10, 23, 30) / 1000; // 00:30 on 11 Dec at +60, still 10 Dec at UTC
  const parsed = core.parseSessions(JSON.stringify({ start, secs: 600, tz: 60, from: 0, to: 50, title: 'TZ' }));
  const stats = core.computeStats(parsed, { nowMs: Date.UTC(2026, 11, 11, 12), tzOffset: 60 });
  assert.equal(parsed.sessions[0].dateKey, '2026-12-11');
  assert.equal(stats.todayKey, '2026-12-11');
  assert.equal(stats.todaySeconds, 600);
});

test('formatting helpers are localized in Italian and English', () => {
  assert.equal(core.formatDuration(0), '0 min');
  assert.equal(core.formatDuration(45), '45 s');
  assert.equal(core.formatDuration(3660), '1 h 01 min');
  assert.equal(core.formatDurationCompact(3660), '1h 01m');
  assert.equal(core.formatDateKeyLong('2026-12-12', 'it'), '12 dicembre 2026');
  assert.equal(core.formatDateKeyLong('2026-12-12', 'en'), '12 December 2026');
  assert.equal(core.formatMonthKeyLong('2026-11', 'it'), 'novembre 2026');
  assert.equal(core.formatMonthKeyLong('2026-11', 'en'), 'November 2026');
  const session = core.parseSessions(fixtureText).sessions[0];
  assert.equal(core.formatSessionWhen(session, 'it'), 'ven 20 nov, 21:00');
  assert.equal(core.formatSessionWhen(session, 'en'), 'Fri 20 Nov, 21:00');
  const { stats } = fixtureStats();
  assert.equal(core.formatDateRange(stats, 'it'), '20 nov – 12 dicembre 2026');
  assert.equal(core.formatDateRange(stats, 'en'), '20 Nov – 12 December 2026');
});

test('CSV export contains every session, monthly history and summary in both languages', () => {
  const { stats } = fixtureStats();
  const it = core.buildCsv(stats, 'it');
  const en = core.buildCsv(stats, 'en');
  assert.ok(it.startsWith('\uFEFF'));
  assert.ok(it.includes('"RIEPILOGO"'));
  assert.ok(it.includes('"GIORNALIERO"'));
  assert.ok(it.includes('"MENSILE"'));
  assert.ok(it.includes('"LIBRI"'));
  assert.ok(it.includes('"SESSIONI"'));
  assert.ok(en.includes('"SUMMARY"'));
  assert.ok(en.includes('"MONTHLY"'));
  assert.ok(en.includes('"SESSIONS"'));
  // All 13 sessions, including the very first one (older than the 8 recent ones).
  assert.ok(it.includes('ven 20 nov, 21:00'));
  assert.ok(it.includes('ven 20 nov, 21:00') && it.includes('"Il nome della rosa"'));
  const sessionBlockIt = it.slice(it.indexOf('"SESSIONI"'));
  assert.equal((sessionBlockIt.match(/^"ven 20 nov, 21:00";/gm) || []).length, 1);
  const sessionRows = sessionBlockIt.split('\r\n').filter((line) => /^"(ven|sab|dom|lun|mar|mer|gio) /.test(line));
  assert.equal(sessionRows.length, 13);
  assert.ok(it.includes('"2026-11"'));
  assert.ok(it.includes('"2026-12"'));
});

test('empty input produces safe zeroed stats', () => {
  const stats = core.computeStats([], opts);
  assert.equal(stats.totalSeconds, 0);
  assert.equal(stats.totalSessions, 0);
  assert.equal(stats.books.length, 0);
  assert.equal(stats.monthly.length, 0);
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.longestStreak, 0);
  assert.equal(stats.last30.length, 30);
  assert.equal(stats.milestones.filter((m) => m.achieved).length, 0);
});


test('on-device dashboard uses bold headings, readable sections and correct grammar', () => {
  const { stats } = fixtureStats();
  const it = core.buildOnDeviceReport(stats, 'it', 30, 'full');
  const en = core.buildOnDeviceReport(stats, 'en', 30, 'full');
  assert.ok(it.includes('\x01Statistiche di lettura\n'));
  assert.ok(it.includes('\x01Tempo totale\n'));
  assert.ok(it.includes('7 h 05 min in 13 sessioni'));
  assert.ok(it.includes('13 giorni attivi'));
  assert.ok(it.includes('Serie: 5 giorni (record 6 giorni)'));
  assert.ok(it.includes('50 min su obiettivo 30 min\nObiettivo raggiunto'));
  assert.ok(it.includes('3 iniziati • 1 finito'));
  assert.ok(it.includes('• Il nome della rosa\n  Finito • 3 h 30 min • 6 sessioni'));
  assert.ok(it.includes('\x01Ultimi 14 giorni\n'));
  assert.ok(it.includes('• 12 dic — 50 min'));
  assert.ok(it.includes('\x01Traguardi (6/15)\n'));
  assert.ok(it.includes('\x01Ultime sessioni\n'));
  assert.ok(it.includes('File Transfer > Plugins > Reading Stats (Offline).'));
  assert.ok(en.includes('\x01Reading stats\n'));
  assert.ok(en.includes('7 h 05 min in 13 sessions'));
  assert.ok(en.includes('3 started • 1 finished'));
  assert.ok(en.includes('Finished • 3 h 30 min • 6 sessions'));
  assert.ok(en.includes('\x01Achievements (6/15)\n'));
  const noGoal = core.buildOnDeviceReport(stats, 'en', 0, 'full');
  assert.ok(noGoal.includes('50 min\n'));
  assert.ok(!noGoal.includes('of goal'));
  // Every heading line starts with the bold marker at byte 0.
  for (const line of it.split('\n')) {
    if (/^(Tempo totale|Oggi|Libri|Ultimi 14 giorni|Traguardi|Ultime sessioni|Per aggiornare)/.test(line)) {
      assert.fail('heading missing bold marker: ' + line);
    }
  }
});

test('on-device dashboard stays below the 16 KiB README cap', () => {
  const rows = [];
  for (let i = 0; i < 80; i++) {
    rows.push(JSON.stringify({
      start: Date.UTC(2026, 10, 1 + (i % 20), 10) / 1000,
      secs: 600,
      tz: 60,
      from: 0,
      to: 100,
      title: 'Libro numero ' + i + ' con un titolo molto lungo per testare il limite',
      path: '/books/book-' + i + '.epub',
    }));
  }
  const stats = core.computeStats(core.parseSessions(rows.join('\n')), opts);
  const report = core.buildOnDeviceReport(stats, 'it', 30, 'full');
  assert.ok(new TextEncoder().encode(report).length < 16000);
  assert.ok(report.includes('... +74'));
});

test('minimal on-device dashboard is the clean default', () => {
  const { stats } = fixtureStats();
  const it = core.buildOnDeviceReport(stats, 'it', 30);
  const en = core.buildOnDeviceReport(stats, 'en', 30);
  assert.ok(it.includes('\x01Statistiche di lettura\n'));
  assert.ok(it.includes('\x017h 05m\n'));
  assert.ok(it.includes('Tempo totale • 13 sessioni'));
  assert.ok(it.includes('Serie 5 giorni • record 6 giorni'));
  assert.ok(it.includes('\x01Oggi\n50 min su 30 min\nObiettivo raggiunto'));
  assert.ok(it.includes('3 iniziati • 1 finito'));
  assert.ok(it.includes('• Il nome della rosa\n  Finito • 3 h 30 min • 6 sessioni'));
  assert.ok(it.includes('\x01Ultimi 14 giorni\n12 dic — 50 min'));
  assert.ok(it.includes('\x01Traguardi\n6 di 15 sbloccati'));
  assert.ok(it.includes('Prossimi: 10 ore, 25 ore, 50 ore'));
  assert.ok(it.includes('\x01Ultime sessioni\n12 dic — Le città invisibili — 50 min'));
  assert.ok(it.includes('Aggiorna da File Transfer > Plugins.'));
  assert.ok(en.includes('\x01Reading stats\n'));
  assert.ok(en.includes('Total time • 13 sessions'));
  assert.ok(en.includes('3 started • 1 finished'));
  assert.ok(en.includes('Refresh from File Transfer > Plugins.'));
  assert.ok(new TextEncoder().encode(it).length < 3000);
});
