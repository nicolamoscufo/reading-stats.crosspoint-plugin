// Reading Statistics for CrossPoint Reader (Dessen app).
// Streams /.crosspoint/reading_sessions.jsonl (never writes to it) and draws
// Overview, Calendar and Books tabs with the reader's own fonts and renderer.
#include "dessen.h"

#define LOG_PATH "/.crosspoint/reading_sessions.jsonl"
#define DAYS 371  // 53 weeks of daily history for the heatmap
#define MAX_BOOKS 16
#define UNIQUE_SLOTS 1024
#define DAY_MIN 10957u  // 2000-01-01, days since Unix epoch
#define DAY_SPAN 36530u
#define ACTIVE_WORDS ((DAY_SPAN + 31u) / 32u)
#define TITLE_CAP 64
#define READ_BUF 1024

#define TAB_OVERVIEW 0
#define TAB_CALENDAR 1
#define TAB_BOOKS 2

struct Book {
  uint32_t key;
  uint32_t secs;
  uint32_t last_start;
  uint16_t sessions;
  uint16_t max_progress;
  uint8_t finished;
  uint8_t title_len;
  char title[TITLE_CAP];
};

struct Cand {
  uint32_t key;
  uint32_t last_start;
};

struct Stats {
  uint32_t today_day;
  uint32_t end_day;
  uint8_t have_clock;
  uint8_t any_day;
  uint8_t loaded;
  int err;
  uint32_t day[DAYS];
  uint32_t hour[24];
  uint32_t active[ACTIVE_WORDS];
  uint32_t first_day;
  uint32_t last_day;
  uint32_t active_days;
  uint32_t total_secs;
  uint32_t total_sessions;
  uint32_t started_books;
  uint32_t finished_books;
  uint32_t current_streak;
  uint32_t longest_streak;
  uint32_t month_secs;
  uint32_t weekday_secs[7];
  uint32_t ukeys[UNIQUE_SLOTS];
  uint8_t ufinished[UNIQUE_SLOTS];
  uint16_t unique_count;
  struct Cand cands[MAX_BOOKS];
  uint8_t ncand;
  struct Book books[MAX_BOOKS];
  uint8_t nbooks;
};

static struct Stats st;

struct Str {
  char b[112];
  int n;
};

struct Rect {
  int x, y, w, h;
};

static int lang_it;
static int W, H, ls, lb, lt, gutter;
static int top_bar_y, top_bar_h, tab_y, tab_h, content_y, content_bottom;
static dsn_device_info dev;
static int ui_tab = TAB_OVERVIEW;
static int book_page = 0;
static uint32_t selected_day = 0;
static struct Rect tab_rect[3];
static struct Rect prev_rect, next_rect;
static int heat_grid_x, heat_grid_y, heat_cell, heat_pitch, heat_cols;
static uint32_t heat_week_start;
static int heat_card_x, heat_card_y, heat_card_w, heat_card_h;

static const char *T(const char *en, const char *it) { return lang_it ? it : en; }

static int slen(const char *s) {
  int n = 0;
  if (s) while (s[n]) n++;
  return n;
}

static int utf8_cap(const char *s, int cap) {
  int i = 0, last = 0;
  while (s && s[i] && i < cap) {
    unsigned char c = (unsigned char)s[i];
    int need = 1;
    if ((c & 0x80) == 0) need = 1;
    else if ((c & 0xe0) == 0xc0) need = 2;
    else if ((c & 0xf0) == 0xe0) need = 3;
    else if ((c & 0xf8) == 0xf0) need = 4;
    if (i + need > cap) break;
    i += need;
    last = i;
  }
  return last;
}

static void s_init(struct Str *s) { s->n = 0; s->b[0] = 0; }
static void s_ch(struct Str *s, char c) {
  if (s->n < (int)sizeof(s->b) - 1) {
    s->b[s->n++] = c;
    s->b[s->n] = 0;
  }
}
static void s_str(struct Str *s, const char *t) {
  if (t) while (*t) s_ch(s, *t++);
}
static void s_u(struct Str *s, uint32_t v) {
  char tmp[12];
  int i = 0;
  if (v == 0) { s_ch(s, '0'); return; }
  while (v && i < (int)sizeof(tmp)) { tmp[i++] = (char)('0' + v % 10); v /= 10; }
  while (i--) s_ch(s, tmp[i]);
}
static void s_dur(struct Str *s, uint32_t secs) {
  if (secs == 0) { s_ch(s, '0'); s_ch(s, 'm'); return; }
  if (secs < 60) { s_u(s, secs); s_ch(s, 's'); return; }
  uint32_t mins = (secs + 30) / 60;
  if (mins < 60) { s_u(s, mins); s_ch(s, 'm'); return; }
  uint32_t h = mins / 60, m = mins % 60;
  s_u(s, h); s_ch(s, 'h');
  if (m) {
    s_ch(s, ' ');
    if (m < 10) s_ch(s, '0');
    s_u(s, m); s_ch(s, 'm');
  }
}
static const char *plural(uint32_t n, const char *en1, const char *enN, const char *it1, const char *itN) {
  if (lang_it) return n == 1 ? it1 : itN;
  return n == 1 ? en1 : enN;
}
static const char *weekday_short(int wd) {
  static const char *const en[7] = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
  static const char *const it[7] = {"lun", "mar", "mer", "gio", "ven", "sab", "dom"};
  return lang_it ? it[wd % 7] : en[wd % 7];
}
static const char *month_short(int m) {
  static const char *const en[12] = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
  static const char *const it[12] = {"gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"};
  if (m < 1 || m > 12) return "?";
  return lang_it ? it[m - 1] : en[m - 1];
}

static int32_t days_from_civil(int y, int m, int d) {
  y -= m <= 2;
  int era = (y >= 0 ? y : y - 399) / 400;
  unsigned yoe = (unsigned)(y - era * 400);
  unsigned doy = (153u * (unsigned)(m + (m > 2 ? -3 : 9)) + 2u) / 5u + (unsigned)d - 1u;
  unsigned doe = yoe * 365u + yoe / 4u - yoe / 100u + doy;
  return (int32_t)era * 146097 + (int32_t)doe - 719468;
}
static void civil_from_days(int32_t z, int *y, int *m, int *d) {
  z += 719468;
  int32_t era = (z >= 0 ? z : z - 146096) / 146097;
  unsigned doe = (unsigned)(z - era * 146097);
  unsigned yoe = (doe - doe / 1460u + doe / 36524u - doe / 146096u) / 365u;
  int yy = (int)yoe + (int)era * 400;
  unsigned doy = doe - (365u * yoe + yoe / 4u - yoe / 100u);
  unsigned mp = (5u * doy + 2u) / 153u;
  unsigned dd = doy - (153u * mp + 2u) / 5u + 1u;
  int mm = (int)mp + (mp < 10u ? 3 : -9);
  yy += (mm <= 2);
  *y = yy;
  *m = mm;
  *d = (int)dd;
}
static int weekday_mon(uint32_t day) { return (int)((day + 3u) % 7u); }  // Monday = 0

static void format_day(struct Str *s, uint32_t day) {
  int y, m, d;
  civil_from_days((int32_t)day, &y, &m, &d);
  s_str(s, weekday_short(weekday_mon(day)));
  s_ch(s, ' ');
  s_u(s, (uint32_t)d);
  s_ch(s, ' ');
  s_str(s, month_short(m));
}

static void fix_title(char *dst, int cap, const char *title, const char *path) {
  const char *src = title;
  if (!src || !*src) {
    if (path && *path) {
      const char *base = path;
      for (const char *p = path; *p; ++p)
        if (*p == '/') base = p + 1;
      src = base;
    } else {
      src = T("Untitled", "Senza titolo");
    }
  }
  if (!src || !*src) src = T("Untitled", "Senza titolo");
  int n = utf8_cap(src, cap - 1);
  for (int i = 0; i < n; ++i) dst[i] = src[i];
  dst[n] = 0;
}

static uint32_t fnv1a(const char *s, int n) {
  uint32_t h = 2166136261u;
  for (int i = 0; i < n; ++i) {
    h ^= (unsigned char)s[i];
    h *= 16777619u;
  }
  return h ? h : 1u;
}

static int find_field(const char *line, int len, const char *key, int klen, int *after) {
  if (klen <= 0 || len < klen) return 0;
  for (int i = 0; i + klen <= len; ++i) {
    int j = 0;
    while (j < klen && line[i + j] == key[j]) j++;
    if (j == klen) {
      *after = i + klen;
      return 1;
    }
  }
  return 0;
}
static uint32_t parse_u32(const char *line, int len, const char *key) {
  int p;
  if (!find_field(line, len, key, slen(key), &p)) return 0;
  while (p < len && (line[p] == ' ' || line[p] == '\t')) p++;
  uint32_t v = 0;
  while (p < len && line[p] >= '0' && line[p] <= '9') {
    v = v * 10u + (uint32_t)(line[p] - '0');
    p++;
  }
  return v;
}
static int parse_i32(const char *line, int len, const char *key) {
  int p;
  if (!find_field(line, len, key, slen(key), &p)) return 0;
  while (p < len && (line[p] == ' ' || line[p] == '\t')) p++;
  int neg = 0;
  if (p < len && line[p] == '-') { neg = 1; p++; }
  int v = 0;
  while (p < len && line[p] >= '0' && line[p] <= '9') {
    if (v < 100000) v = v * 10 + (line[p] - '0');
    p++;
  }
  return neg ? -v : v;
}
static int parse_str(const char *line, int len, const char *key, char *out, int cap) {
  int p;
  if (!find_field(line, len, key, slen(key), &p)) { if (cap > 0) out[0] = 0; return 0; }
  while (p < len && (line[p] == ' ' || line[p] == '\t')) p++;
  if (p >= len || line[p] != '"') { out[0] = 0; return 0; }
  p++;
  int n = 0;
  while (p < len && line[p] != '"') {
    char c = line[p++];
    if (c == '\\' && p < len) {
      char e = line[p++];
      if (e == 'n') c = '\n';
      else if (e == 't') c = '\t';
      else c = e;
    }
    if (n < cap - 1) out[n++] = c;
  }
  if (cap > 0) out[n] = 0;
  return n;
}

static int active_get(uint32_t day) {
  if (day < DAY_MIN || day >= DAY_MIN + DAY_SPAN) return 0;
  uint32_t idx = day - DAY_MIN;
  return (st.active[idx >> 5] >> (idx & 31u)) & 1u;
}
static void active_set(uint32_t day) {
  if (day < DAY_MIN || day >= DAY_MIN + DAY_SPAN) return;
  uint32_t idx = day - DAY_MIN;
  uint32_t mask = 1u << (idx & 31u);
  if (!(st.active[idx >> 5] & mask)) {
    st.active[idx >> 5] |= mask;
    st.active_days++;
  }
  if (st.first_day == 0xffffffffu || day < st.first_day) st.first_day = day;
  if (day > st.last_day) st.last_day = day;
}

static int uidx_for(uint32_t key) {
  uint32_t h = key;
  h ^= h >> 16;
  h *= 0x7feb352du;
  h ^= h >> 15;
  return (int)(h & (UNIQUE_SLOTS - 1));
}
static void unique_add(uint32_t key, int finished) {
  int idx = uidx_for(key);
  for (int probe = 0; probe < UNIQUE_SLOTS; ++probe) {
    int i = (idx + probe) & (UNIQUE_SLOTS - 1);
    if (st.ukeys[i] == 0) {
      if (st.unique_count >= UNIQUE_SLOTS * 3 / 4) return;
      st.ukeys[i] = key;
      st.ufinished[i] = finished ? 1 : 0;
      st.unique_count++;
      st.started_books++;
      if (finished) st.finished_books++;
      return;
    }
    if (st.ukeys[i] == key) {
      if (finished && !st.ufinished[i]) {
        st.ufinished[i] = 1;
        st.finished_books++;
      }
      return;
    }
  }
}

static void add_candidate(uint32_t key, uint32_t start) {
  int found = -1;
  for (int i = 0; i < st.ncand; ++i)
    if (st.cands[i].key == key) { found = i; break; }
  if (found >= 0) {
    if (start > st.cands[found].last_start) st.cands[found].last_start = start;
    return;
  }
  if (st.ncand < MAX_BOOKS) {
    st.cands[st.ncand].key = key;
    st.cands[st.ncand].last_start = start;
    st.ncand++;
    return;
  }
  int oldest = 0;
  for (int i = 1; i < MAX_BOOKS; ++i)
    if (st.cands[i].last_start < st.cands[oldest].last_start) oldest = i;
  if (start > st.cands[oldest].last_start) {
    st.cands[oldest].key = key;
    st.cands[oldest].last_start = start;
  }
}

static void shift_days(uint32_t delta) {
  if (delta >= DAYS) {
    for (int i = 0; i < DAYS; ++i) st.day[i] = 0;
    return;
  }
  for (int i = 0; i < DAYS - (int)delta; ++i) st.day[i] = st.day[i + delta];
  for (int i = DAYS - (int)delta; i < DAYS; ++i) st.day[i] = 0;
}

struct ParsedSession {
  uint32_t start;
  uint32_t secs;
  uint32_t local;
  uint32_t day;
  int to;
};

static int parse_session(const char *line, int len, struct ParsedSession *out) {
  uint32_t start = parse_u32(line, len, "\"start\":");
  uint32_t secs = parse_u32(line, len, "\"secs\":");
  if (start < 946684800u || start > 0xf0000000u || secs == 0 || secs > 7u * 86400u) return 0;
  int tz = parse_i32(line, len, "\"tz\":");
  if (tz < -720) tz = -720;
  if (tz > 840) tz = 840;
  uint32_t local = start + (int32_t)(tz * 60);
  uint32_t day = local / 86400u;
  if (st.have_clock && day > st.today_day) return 0;  // future clock skew: ignore
  out->start = start;
  out->secs = secs;
  out->local = local;
  out->day = day;
  int to = parse_i32(line, len, "\"to\":");
  if (to < 0) to = 0;
  if (to > 10000) to = 10000;
  out->to = to;
  return 1;
}

static uint32_t book_key_from_line(const char *line, int len, char *title, int title_cap) {
  char path[256], raw_title[96], doc[48];
  parse_str(line, len, "\"path\":", path, sizeof path);
  parse_str(line, len, "\"title\":", raw_title, sizeof raw_title);
  parse_str(line, len, "\"doc\":", doc, sizeof doc);
  const char *ident = path[0] ? path : (raw_title[0] ? raw_title : (doc[0] ? doc : "unknown"));
  if (title && title_cap > 0) fix_title(title, title_cap, raw_title, path);
  return fnv1a(ident, slen(ident));
}

static void pass1_line(const char *line, int len) {
  struct ParsedSession s;
  if (!parse_session(line, len, &s)) return;

  if (!st.have_clock) {
    if (!st.any_day || s.day > st.end_day) {
      if (st.any_day) shift_days(s.day - st.end_day);
      st.end_day = s.day;
      st.any_day = 1;
    }
  }
  uint32_t age = st.end_day - s.day;
  if (age < DAYS) st.day[DAYS - 1 - age] += s.secs;

  uint32_t cur = s.local, end = s.local + s.secs;
  int guard = 0;
  while (cur < end && guard++ < 200) {
    uint32_t hour = (cur % 86400u) / 3600u;
    uint32_t next = cur - (cur % 3600u) + 3600u;
    uint32_t chunk_end = end < next ? end : next;
    if (hour < 24) st.hour[hour] += chunk_end - cur;
    cur = chunk_end;
  }

  st.total_secs += s.secs;
  st.total_sessions++;
  active_set(s.day);

  uint32_t key = book_key_from_line(line, len, 0, 0);
  unique_add(key, s.to >= 10000);
  add_candidate(key, s.start);
}

static void pass2_line(const char *line, int len) {
  struct ParsedSession s;
  if (!parse_session(line, len, &s)) return;
  char title[96];
  uint32_t key = book_key_from_line(line, len, title, sizeof title);
  for (int i = 0; i < st.nbooks; ++i) {
    if (st.books[i].key != key) continue;
    struct Book *b = &st.books[i];
    b->secs += s.secs;
    if (b->sessions < 65535) b->sessions++;
    if (s.start > b->last_start) b->last_start = s.start;
    if ((uint16_t)s.to > b->max_progress) b->max_progress = (uint16_t)s.to;
    if (s.to >= 10000) b->finished = 1;
    b->title_len = (uint8_t)utf8_cap(title, TITLE_CAP - 1);
    for (int j = 0; j < b->title_len; ++j) b->title[j] = title[j];
    b->title[b->title_len] = 0;
    break;
  }
}

static int stream_log(int pass) {
  static char buf[READ_BUF];
  int len = 0, skip = 0;
  uint32_t off = 0;
  for (;;) {
    int n = dsn_fs_read_at(LOG_PATH, sizeof(LOG_PATH) - 1, off, buf + len, (int)sizeof(buf) - len);
    if (n <= 0) {
      if (pass == 1 && n == DSN_ERR_UNAVAILABLE) st.err = n;
      break;
    }
    if (n > (int)sizeof(buf) - len) n = (int)sizeof(buf) - len;
    off += (uint32_t)n;
    len += n;
    int s = 0;
    while (s < len) {
      int nl = s;
      while (nl < len && buf[nl] != '\n') nl++;
      if (nl >= len) break;
      if (!skip) {
        if (pass == 1) pass1_line(buf + s, nl - s);
        else pass2_line(buf + s, nl - s);
      }
      skip = 0;
      s = nl + 1;
    }
    if (s > 0) {
      for (int i = 0; i < len - s; ++i) buf[i] = buf[s + i];
      len -= s;
    }
    if (len == (int)sizeof(buf)) {
      len = 0;
      skip = 1;
    }
  }
  return 0;
}

static void sort_books(void) {
  for (int i = 1; i < st.nbooks; ++i) {
    struct Book key = st.books[i];
    int j = i - 1;
    while (j >= 0 && st.books[j].last_start < key.last_start) {
      st.books[j + 1] = st.books[j];
      j--;
    }
    st.books[j + 1] = key;
  }
}

static void finish_stats(void) {
  st.current_streak = 0;
  st.longest_streak = 0;
  st.month_secs = 0;
  for (int i = 0; i < 7; ++i) st.weekday_secs[i] = 0;
  if (st.first_day != 0xffffffffu) {
    uint32_t run = 0;
    uint32_t day = st.first_day;
    for (;;) {
      if (active_get(day)) {
        run++;
        if (run > st.longest_streak) st.longest_streak = run;
      } else {
        run = 0;
      }
      if (day >= st.last_day) break;
      day++;
    }
    uint32_t cur_day = st.have_clock ? st.today_day : st.end_day;
    if (st.have_clock && cur_day > 0 && !active_get(cur_day)) cur_day--;
    while (active_get(cur_day)) {
      st.current_streak++;
      if (cur_day == 0) break;
      cur_day--;
    }
  }
  if (st.any_day && st.end_day) {
    int y, m, d;
    civil_from_days((int32_t)st.end_day, &y, &m, &d);
    for (int i = 0; i < DAYS; ++i) {
      uint32_t age = (uint32_t)(DAYS - 1 - i);
      if (age > st.end_day) continue;
      uint32_t day = st.end_day - age;
      int yy, mm, dd;
      civil_from_days((int32_t)day, &yy, &mm, &dd);
      if (yy == y && mm == m) st.month_secs += st.day[i];
      st.weekday_secs[weekday_mon(day)] += st.day[i];
    }
  }
  if (selected_day == 0 || (st.any_day && selected_day > st.end_day))
    selected_day = st.have_clock ? st.today_day : st.end_day;
}

static void load_stats(void) {
  for (uint32_t i = 0; i < DAYS; ++i) st.day[i] = 0;
  for (int i = 0; i < 24; ++i) st.hour[i] = 0;
  for (uint32_t i = 0; i < ACTIVE_WORDS; ++i) st.active[i] = 0;
  for (int i = 0; i < UNIQUE_SLOTS; ++i) {
    st.ukeys[i] = 0;
    st.ufinished[i] = 0;
  }
  st.today_day = 0;
  st.end_day = 0;
  st.have_clock = 0;
  st.any_day = 0;
  st.first_day = 0xffffffffu;
  st.last_day = 0;
  st.active_days = 0;
  st.total_secs = 0;
  st.total_sessions = 0;
  st.started_books = 0;
  st.finished_books = 0;
  st.current_streak = 0;
  st.longest_streak = 0;
  st.month_secs = 0;
  for (int i = 0; i < 7; ++i) st.weekday_secs[i] = 0;
  st.unique_count = 0;
  st.ncand = 0;
  st.nbooks = 0;
  st.err = 0;
  st.loaded = 0;

  dsn_clock_t c;
  for (int i = 0; i < (int)sizeof c; ++i) ((unsigned char *)&c)[i] = 0;
  if (dsn_clock(&c, sizeof c) >= 0 && c.year >= 2000 && c.year <= 2100 && c.month >= 1 && c.month <= 12 &&
      c.day >= 1 && c.day <= 31) {
    st.have_clock = 1;
    st.today_day = (uint32_t)days_from_civil(c.year, c.month, c.day);
    st.end_day = st.today_day;
    st.any_day = 1;
  }

  stream_log(1);

  st.nbooks = st.ncand;
  for (int i = 0; i < st.nbooks; ++i) {
    struct Book *b = &st.books[i];
    b->key = st.cands[i].key;
    b->secs = 0;
    b->last_start = 0;
    b->sessions = 0;
    b->max_progress = 0;
    b->finished = 0;
    b->title_len = 0;
    b->title[0] = 0;
  }
  if (st.nbooks > 0) stream_log(2);
  int kept = 0;
  for (int i = 0; i < st.nbooks; ++i) {
    if (st.books[i].sessions == 0) continue;
    if (kept != i) st.books[kept] = st.books[i];
    kept++;
  }
  st.nbooks = (uint8_t)kept;
  sort_books();
  finish_stats();
  st.loaded = 1;
}

static int use_wide(void) { return W > H + 80; }

static int text_w(const char *s, int font, int flags) {
  return (int)(dsn_measure_text(s, slen(s), font, flags) >> 16);
}
static void txt_n(int x, int y, int w, int h, const char *s, int font, int align, int flags, int max_lines) {
  int n = slen(s);
  if (n > 0 && w > 0 && h > 0) dsn_text_box(x, y, w, h, s, n, font, align, max_lines, flags);
}
static void txt(int x, int y, int w, int h, const char *s, int font, int align, int flags) {
  txt_n(x, y, w, h, s, font, align, flags, 1);
}
static void describe(const char *kind, const char *label, int x, int y, int w, int h, const char *style) {
  struct Str r;
  s_init(&r);
  s_str(&r, kind);
  s_ch(&r, '\n');
  s_str(&r, label);
  if (style) {
    s_ch(&r, '\n');
    s_str(&r, "style=");
    s_str(&r, style);
  }
  dsn_describe(x, y, w, h, r.b, r.n);
}

static void draw_top(void) {
  const char *title = T("Reading Statistics", "Statistiche di lettura");
  struct Str d;
  s_init(&d);
  s_dur(&d, st.total_secs);
  int tw = text_w(d.b, DSN_FONT_SMALL, 0);
  txt(gutter, top_bar_y, W - 2 * gutter - tw - 14, lb, title, DSN_FONT_BODY, DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
  txt(W - gutter - tw, top_bar_y + (lb - ls) / 2, tw + 2, ls, d.b, DSN_FONT_SMALL, DSN_ALIGN_RIGHT, 0);
  dsn_line(gutter, tab_y - 1, W - gutter, tab_y - 1, 1, DSN_BLACK);

  static const char *const en[3] = {"Overview", "Calendar", "Books"};
  static const char *const it[3] = {"Panoramica", "Calendario", "Libri"};
  const char *labels[3] = {lang_it ? it[0] : en[0], lang_it ? it[1] : en[1], lang_it ? it[2] : en[2]};
  int gap = 6;
  int slot = (W - 2 * gutter - 2 * gap) / 3;
  int radius = tab_h / 2 - 3;
  if (radius > 12) radius = 12;
  if (radius < 4) radius = 4;
  for (int i = 0; i < 3; ++i) {
    int x = gutter + i * (slot + gap);
    int w = i == 2 ? W - gutter - x : slot;
    tab_rect[i] = (struct Rect){x, tab_y + 2, w, tab_h - 4};
    int sel = ui_tab == i;
    if (sel) dsn_fill_round(x, tab_y + 2, w, tab_h - 4, DSN_BLACK, radius, DSN_CORNERS_ALL);
    int font = DSN_FONT_BODY;
    if (text_w(labels[i], font, sel ? DSN_TEXT_INVERTED : 0) > w - 12) font = DSN_FONT_SMALL;
    int lh = font == DSN_FONT_BODY ? lb : ls;
    int ty = tab_y + 2 + (tab_h - 4 - lh) / 2;
    txt(x + 4, ty, w - 8, lh, labels[i], font, DSN_ALIGN_CENTER, sel ? DSN_TEXT_INVERTED : 0);
    describe("button", labels[i], x, tab_y + 2, w, tab_h - 4, sel ? "selected" : "bordered");
  }
}

static void card(int x, int y, int w, int h) { dsn_stroke(x, y, w, h, DSN_BLACK, 1, 8, DSN_CORNERS_ALL); }

static void metric_card(int x, int y, int w, int h, const char *label, const char *value, const char *caption) {
  card(x, y, w, h);
  int padx = 8;
  int inner = w - 2 * padx;
  txt(x + padx, y + 6, inner, ls, label, DSN_FONT_SMALL, DSN_ALIGN_CENTER, 0);
  int vfont = DSN_FONT_BODY;
  if (text_w(value, DSN_FONT_BODY, DSN_TEXT_BOLD) > inner) vfont = DSN_FONT_SMALL;
  int vlh = vfont == DSN_FONT_BODY ? lb : ls;
  int cap_y = y + h - 6 - ls;
  int val_y = cap_y - 4 - vlh;
  txt(x + padx, val_y, inner, vlh, value, vfont, DSN_ALIGN_CENTER, DSN_TEXT_BOLD);
  if (caption && caption[0]) txt(x + padx, cap_y, inner, ls, caption, DSN_FONT_SMALL, DSN_ALIGN_CENTER, 0);
}

static void metric_pair(int x, int y, int w, int h, const char *l1, const char *v1, const char *c1,
                        const char *l2, const char *v2, const char *c2) {
  int gap = 8;
  int cw = (w - gap) / 2;
  metric_card(x, y, cw, h, l1, v1, c1);
  metric_card(x + cw + gap, y, w - cw - gap, h, l2, v2, c2);
}

static void make_day_caption(struct Str *s) {
  s_init(s);
  if (!st.have_clock) {
    s_str(s, T("Clock unavailable", "Orologio non disponibile"));
  } else if (st.day[DAYS - 1] == 0) {
    s_str(s, T("No reading yet", "Nessuna lettura oggi"));
  } else {
    s_str(s, weekday_short(weekday_mon(st.today_day)));
  }
}

static uint32_t week_start_of(uint32_t day) { return day - (uint32_t)weekday_mon(day); }
static uint32_t day_seconds(uint32_t day) {
  if (!st.any_day || day > st.end_day) return 0;
  uint32_t age = st.end_day - day;
  if (age >= DAYS) return 0;
  return st.day[DAYS - 1 - age];
}

static void draw_week_card(int x, int y, int w, int h) {
  card(x, y, w, h);
  int pad = 12;
  uint32_t ref = st.end_day ? st.end_day : 3u;
  uint32_t ws = week_start_of(ref);
  uint32_t total = 0, max = 0;
  for (int i = 0; i < 7; ++i) {
    uint32_t v = day_seconds(ws + (uint32_t)i);
    total += v;
    if (v > max) max = v;
  }
  struct Str dur;
  s_init(&dur);
  s_dur(&dur, total);
  int dw = text_w(dur.b, DSN_FONT_SMALL, 0);
  txt(x + pad, y + pad, w - 2 * pad - dw - 10, ls, T("This week", "Questa settimana"), DSN_FONT_SMALL,
      DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
  txt(x + w - pad - dw, y + pad, dw + 2, ls, dur.b, DSN_FONT_SMALL, DSN_ALIGN_RIGHT, 0);
  int labels_y = y + h - pad - ls;
  int base_y = labels_y - 5;
  int chart_top = y + pad + ls + 6;
  int chart_h = base_y - chart_top;
  if (chart_h < 8) chart_h = 8;
  dsn_line(x + pad, base_y, x + w - pad, base_y, 1, DSN_BLACK);
  int cw = (w - 2 * pad) / 7;
  int left = x + (w - (cw * 7)) / 2;
  int today_idx = st.any_day ? weekday_mon(ref) : -1;
  for (int i = 0; i < 7; ++i) {
    uint32_t v = day_seconds(ws + (uint32_t)i);
    int bh = 0;
    if (v > 0 && max > 0) {
      bh = (int)((uint32_t)chart_h * v / max);
      if (bh < 2) bh = 2;
      if (bh > chart_h) bh = chart_h;
    }
    if (bh > 0) {
      int bw = cw / 2;
      if (bw < 4) bw = 4;
      if (bw > 20) bw = 20;
      dsn_fill(left + i * cw + (cw - bw) / 2, base_y - bh, bw, bh, DSN_BLACK);
    }
    int flags = i == today_idx ? DSN_TEXT_BOLD : 0;
    txt(left + i * cw, labels_y, cw, ls, weekday_short(i), DSN_FONT_SMALL, DSN_ALIGN_CENTER, flags);
  }
}

static void draw_hour_card(int x, int y, int w, int h) {
  card(x, y, w, h);
  int pad = 12;
  uint32_t max = 0;
  int peak = -1;
  for (int i = 0; i < 24; ++i) {
    if (st.hour[i] > max) { max = st.hour[i]; peak = i; }
  }
  struct Str peak_s;
  s_init(&peak_s);
  if (peak >= 0) {
    s_str(&peak_s, T("Peak ", "Picco "));
    if (peak < 10) s_ch(&peak_s, '0');
    s_u(&peak_s, (uint32_t)peak);
    s_str(&peak_s, ":00");
  }
  int pw = peak_s.n ? text_w(peak_s.b, DSN_FONT_SMALL, 0) : 0;
  txt(x + pad, y + pad, w - 2 * pad - pw - 10, ls, T("Reading by hour", "Lettura per ora"), DSN_FONT_SMALL,
      DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
  if (peak_s.n) txt(x + w - pad - pw, y + pad, pw + 2, ls, peak_s.b, DSN_FONT_SMALL, DSN_ALIGN_RIGHT, 0);
  int labels_y = y + h - pad - ls;
  int base_y = labels_y - 4;
  int chart_top = y + pad + ls + 6;
  int chart_h = base_y - chart_top;
  if (chart_h < 6) chart_h = 6;
  int inner = w - 2 * pad;
  int cw = inner / 24;
  if (cw < 2) cw = 2;
  int left = x + (w - cw * 24) / 2;
  dsn_line(left, base_y, left + cw * 24, base_y, 1, DSN_BLACK);
  for (int i = 0; i < 24; ++i) {
    int bh = 0;
    if (st.hour[i] > 0 && max > 0) {
      bh = (int)((uint32_t)chart_h * st.hour[i] / max);
      if (bh < 2) bh = 2;
      if (bh > chart_h) bh = chart_h;
    }
    if (bh > 0) {
      int bw = cw - 2;
      if (bw < 2) bw = 2;
      dsn_fill(left + i * cw + 1, base_y - bh, bw, bh, DSN_BLACK);
    }
    if (i == 0 || i == 6 || i == 12 || i == 18) {
      struct Str lab;
      s_init(&lab);
      s_u(&lab, (uint32_t)i);
      txt(left + i * cw, labels_y, cw * 2, ls, lab.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    }
  }
}

static int small_card_h(void) {
  int h = 6 + ls + 1 + lb + 4 + ls + 6;
  return h;
}

static void draw_overview(void) {
  int x = gutter, w = W - 2 * gutter;
  int y = content_y;
  int bottom = content_bottom;
  int hero_h = 10 + ls + 2 + (lt > lb ? lt : lb) + 4 + ls + 10;
  int card_h = small_card_h();
  int gap = 8;

  struct Str hero_val, hero_cap, streak_val, longest_cap, avg_val, books_val, finished_cap, today_cap;
  s_init(&hero_val);
  s_dur(&hero_val, st.total_secs);
  s_init(&hero_cap);
  s_u(&hero_cap, st.active_days);
  s_ch(&hero_cap, ' ');
  s_str(&hero_cap, plural(st.active_days, "active day", "active days", "giorno attivo", "giorni attivi"));
  s_str(&hero_cap, " - ");
  s_u(&hero_cap, st.total_sessions);
  s_ch(&hero_cap, ' ');
  s_str(&hero_cap, plural(st.total_sessions, "session", "sessions", "sessione", "sessioni"));

  s_init(&streak_val);
  s_u(&streak_val, st.current_streak);
  s_ch(&streak_val, ' ');
  s_str(&streak_val, plural(st.current_streak, "day", "days", "giorno", "giorni"));
  s_init(&longest_cap);
  s_str(&longest_cap, T("Longest: ", "Record: "));
  s_u(&longest_cap, st.longest_streak);
  s_ch(&longest_cap, ' ');
  s_str(&longest_cap, plural(st.longest_streak, "day", "days", "giorno", "giorni"));

  s_init(&avg_val);
  uint32_t avg = st.active_days ? st.total_secs / st.active_days : 0;
  s_dur(&avg_val, avg);
  s_init(&books_val);
  s_u(&books_val, st.started_books);
  s_init(&finished_cap);
  s_u(&finished_cap, st.finished_books);
  s_ch(&finished_cap, ' ');
  s_str(&finished_cap, plural(st.finished_books, "finished", "finished", "finito", "finiti"));

  struct Str today_val;
  s_init(&today_val);
  if (!st.have_clock) {
    s_str(&today_val, "--");
  } else {
    s_dur(&today_val, st.day[DAYS - 1]);
  }
  make_day_caption(&today_cap);

  if (!use_wide()) {
    // Hero card
    card(x, y, w, hero_h);
    int tx = x + 12, tw = w - 24;
    txt(tx, y + 10, tw, ls, T("Total reading time", "Tempo totale di lettura"), DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    int vf = DSN_FONT_TITLE;
    if (text_w(hero_val.b, DSN_FONT_TITLE, DSN_TEXT_BOLD) > tw) vf = DSN_FONT_BODY;
    int vlh = vf == DSN_FONT_TITLE ? lt : lb;
    txt(tx, y + 10 + ls + 2, tw, vlh, hero_val.b, vf, DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
    txt(tx, y + hero_h - 10 - ls, tw, ls, hero_cap.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    y += hero_h + gap;

    metric_pair(x, y, w, card_h, T("Today", "Oggi"), today_val.b, today_cap.b, T("Current streak", "Serie attuale"),
                streak_val.b, longest_cap.b);
    y += card_h + gap;
    metric_pair(x, y, w, card_h, T("Books started", "Libri iniziati"), books_val.b, finished_cap.b,
                T("Daily average", "Media giornaliera"), avg_val.b, T("Per active day", "Per giorno attivo"));
    y += card_h + gap;

    int charts_h = bottom - y;
    int week_over = 12 + ls + 6 + 5 + ls + 12;
    int hour_over = 12 + ls + 6 + 4 + ls + 12;
    int bars_total = charts_h - gap - week_over - hour_over;
    if (bars_total < 24) bars_total = 24;
    int week_bars = bars_total * 56 / 100;
    int hour_bars = bars_total - week_bars;
    if (week_bars < 24) week_bars = 24;
    if (hour_bars < 16) hour_bars = 16;
    int week_h = week_over + week_bars;
    if (week_h > charts_h - gap - (hour_over + hour_bars)) week_h = charts_h - gap - (hour_over + hour_bars);
    if (week_h < week_over) week_h = week_over;
    draw_week_card(x, y, w, week_h);
    y += week_h + gap;
    draw_hour_card(x, y, w, bottom - y);
  } else {
    int col_gap = 12;
    int left_w = (w - col_gap) / 2;
    int left_x = x, right_x = x + left_w + col_gap, right_w = w - left_w - col_gap;
    int cards_avail = (bottom - y - hero_h - gap - gap) / 2;
    if (cards_avail < card_h) card_h = cards_avail;
    if (card_h < 30) card_h = 30;
    int ly = y;
    card(left_x, ly, left_w, hero_h);
    txt(left_x + 12, ly + 10, left_w - 24, ls, T("Total reading time", "Tempo totale di lettura"),
        DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    int vf = DSN_FONT_TITLE;
    if (text_w(hero_val.b, DSN_FONT_TITLE, DSN_TEXT_BOLD) > left_w - 24) vf = DSN_FONT_BODY;
    int vlh = vf == DSN_FONT_TITLE ? lt : lb;
    txt(left_x + 12, ly + 10 + ls + 2, left_w - 24, vlh, hero_val.b, vf, DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
    txt(left_x + 12, ly + hero_h - 10 - ls, left_w - 24, ls, hero_cap.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    ly += hero_h + gap;
    metric_pair(left_x, ly, left_w, card_h, T("Today", "Oggi"), today_val.b, today_cap.b,
                T("Current streak", "Serie attuale"), streak_val.b, longest_cap.b);
    ly += card_h + gap;
    metric_pair(left_x, ly, left_w, card_h, T("Books started", "Libri iniziati"), books_val.b, finished_cap.b,
                T("Daily average", "Media giornaliera"), avg_val.b, T("Per active day", "Per giorno attivo"));

    int charts_h = bottom - y;
    int week_over = 12 + ls + 6 + 5 + ls + 12;
    int hour_over = 12 + ls + 6 + 4 + ls + 12;
    int bars_total = charts_h - gap - week_over - hour_over;
    if (bars_total < 24) bars_total = 24;
    int week_bars = bars_total * 56 / 100;
    int hour_bars = bars_total - week_bars;
    if (week_bars > 140) week_bars = 140;
    if (hour_bars > 100) hour_bars = 100;
    int week_h = week_over + week_bars;
    draw_week_card(right_x, y, right_w, week_h);
    int hour_y = y + week_h + gap;
    int hour_h = hour_over + hour_bars;
    if (hour_y + hour_h > bottom) hour_h = bottom - hour_y;
    if (hour_h > hour_over) draw_hour_card(right_x, hour_y, right_w, hour_h);
  }
}

static void heat_metrics(int card_w, int *cols_out, int *cell_out, int *pitch_out, int *label_w_out) {
  int lw = text_w("Wed", DSN_FONT_SMALL, 0);
  int lw_it = text_w("mer", DSN_FONT_SMALL, 0);
  if (lw_it > lw) lw = lw_it;
  lw += 6;
  int pad = 12;
  int grid_w = card_w - 2 * pad - lw;
  int cell = ls * 2 / 3;
  if (cell < 8) cell = 8;
  if (cell > 16) cell = 16;
  int pitch = cell + 4;
  int cols = (grid_w + 4) / pitch;
  if (cols > 20) cols = 20;
  if (cols < 8) cols = 8;
  *cols_out = cols;
  *cell_out = cell;
  *pitch_out = pitch;
  *label_w_out = lw;
}

static int heat_card_height(int card_w) {
  int cols, cell, pitch, lw;
  heat_metrics(card_w, &cols, &cell, &pitch, &lw);
  int grid_h = 7 * pitch - (pitch - cell);
  return 12 + ls + 6 + ls + 3 + grid_h + 8 + ls + 12;
}

static void draw_heatmap_card(int x, int y, int w, int h) {
  card(x, y, w, h);
  int cols, cell, pitch, lw;
  heat_metrics(w, &cols, &cell, &pitch, &lw);
  int pad = 12;
  int grid_h = 7 * pitch - (pitch - cell);
  uint32_t ref = st.end_day ? st.end_day : 3u;
  uint32_t week_end = week_start_of(ref);
  uint32_t start_week = week_end - (uint32_t)((cols - 1) * 7);
  int ty = y + pad;
  {
    struct Str title;
    s_init(&title);
    s_str(&title, T("Last ", "Ultime "));
    s_u(&title, (uint32_t)cols);
    s_str(&title, T(" weeks", " settimane"));
    txt(x + pad, ty, w - 2 * pad, ls, title.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
  }
  int my = ty + ls + 6;
  int grid_x = x + pad + lw;
  int grid_y = my + ls + 3;
  int used_w = cols * pitch - 4;
  int avail_w = w - 2 * pad - lw;
  if (used_w < avail_w) grid_x += (avail_w - used_w) / 2;

  // Month labels along the top of the grid.
  int last_month = -1, last_label_end = -999;
  for (int c = 0; c < cols; ++c) {
    uint32_t day = start_week + (uint32_t)(c * 7);
    int yy, mm, dd;
    civil_from_days((int32_t)day, &yy, &mm, &dd);
    int lx = grid_x + c * pitch;
    if (mm != last_month && lx >= last_label_end + 4) {
      const char *name = month_short(mm);
      int nw = text_w(name, DSN_FONT_SMALL, 0);
      txt(lx, my, nw + 4, ls, name, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
      last_label_end = lx + nw;
      last_month = mm;
    }
  }

  // Weekday labels at rows 0,2,4,6.
  for (int r = 0; r < 7; r += 2) {
    int ly = grid_y + r * pitch + (cell - ls) / 2;
    if (ly + ls > grid_y + grid_h + 2) ly = grid_y + grid_h - ls;
    txt(x + pad, ly, lw, ls, weekday_short(r), DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
  }

  for (int c = 0; c < cols; ++c) {
    for (int r = 0; r < 7; ++r) {
      uint32_t day = start_week + (uint32_t)(c * 7 + r);
      if (day > ref) continue;
      int cx = grid_x + c * pitch;
      int cy = grid_y + r * pitch;
      uint32_t secs = day_seconds(day);
      int level = 0;
      uint32_t mins = secs / 60u;
      if (mins > 0) level = mins <= 14 ? 1 : (mins <= 44 ? 2 : 3);
      if (level == 0) dsn_stroke(cx, cy, cell, cell, DSN_LIGHT_GRAY, 1, 2, DSN_CORNERS_ALL);
      else dsn_fill_round(cx, cy, cell, cell, level == 1 ? DSN_LIGHT_GRAY : (level == 2 ? DSN_DARK_GRAY : DSN_BLACK),
                          2, DSN_CORNERS_ALL);
      if (day == selected_day) {
        dsn_stroke(cx, cy, cell, cell, level == 3 ? DSN_WHITE : DSN_BLACK, 2, 2, DSN_CORNERS_ALL);
      }
    }
  }

  heat_grid_x = grid_x;
  heat_grid_y = grid_y;
  heat_cell = cell;
  heat_pitch = pitch;
  heat_cols = cols;
  heat_week_start = start_week;
  heat_card_x = x;
  heat_card_y = y;
  heat_card_w = w;
  heat_card_h = h;

  int detail_y = grid_y + grid_h + 8;
  uint32_t sd = selected_day;
  if (!sd || (st.any_day && sd > ref)) sd = ref;
  struct Str det;
  s_init(&det);
  format_day(&det, sd);
  s_str(&det, " - ");
  uint32_t secs = day_seconds(sd);
  if (secs > 0) {
    s_dur(&det, secs);
  } else {
    s_str(&det, T("No reading", "Nessuna lettura"));
  }
  txt(x + pad, detail_y, w - 2 * pad, ls, det.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
  describe("grid", T("Reading calendar", "Calendario di lettura"), grid_x, grid_y, used_w, grid_h, "weeks");
}

static void draw_weekday_card(int x, int y, int w, int h) {
  if (h < 12 + ls + 6 + 5 + ls + 12) return;
  card(x, y, w, h);
  int pad = 12;
  txt(x + pad, y + pad, w - 2 * pad, ls, T("By weekday", "Per giorno"), DSN_FONT_SMALL, DSN_ALIGN_LEFT,
      DSN_TEXT_BOLD);
  int labels_y = y + h - pad - ls;
  int base_y = labels_y - 5;
  int chart_top = y + pad + ls + 6;
  int chart_h = base_y - chart_top;
  if (chart_h < 6) chart_h = 6;
  uint32_t max = 0;
  for (int i = 0; i < 7; ++i)
    if (st.weekday_secs[i] > max) max = st.weekday_secs[i];
  dsn_line(x + pad, base_y, x + w - pad, base_y, 1, DSN_BLACK);
  int cw = (w - 2 * pad) / 7;
  int left = x + (w - cw * 7) / 2;
  int today_idx = st.any_day ? weekday_mon(st.end_day) : -1;
  for (int i = 0; i < 7; ++i) {
    uint32_t v = st.weekday_secs[i];
    int bh = 0;
    if (v > 0 && max > 0) {
      bh = (int)((uint32_t)chart_h * v / max);
      if (bh < 2) bh = 2;
      if (bh > chart_h) bh = chart_h;
    }
    if (bh > 0) {
      int bw = cw / 2;
      if (bw < 4) bw = 4;
      if (bw > 22) bw = 22;
      dsn_fill(left + i * cw + (cw - bw) / 2, base_y - bh, bw, bh, DSN_BLACK);
    }
    txt(left + i * cw, labels_y, cw, ls, weekday_short(i), DSN_FONT_SMALL, DSN_ALIGN_CENTER,
        i == today_idx ? DSN_TEXT_BOLD : 0);
  }
}

static void draw_calendar(void) {
  int x = gutter, w = W - 2 * gutter, y = content_y;
  struct Str active_val, week_val, month_val, longest_val, week_cap;
  s_init(&active_val);
  s_u(&active_val, st.active_days);
  uint32_t ref = st.end_day ? st.end_day : 3u;
  uint32_t ws = week_start_of(ref);
  uint32_t wsum = 0;
  for (int i = 0; i < 7; ++i) wsum += day_seconds(ws + (uint32_t)i);
  s_init(&week_val);
  s_dur(&week_val, wsum);
  s_init(&month_val);
  s_dur(&month_val, st.month_secs);
  s_init(&longest_val);
  s_u(&longest_val, st.longest_streak);
  s_ch(&longest_val, ' ');
  s_str(&longest_val, plural(st.longest_streak, "day", "days", "giorno", "giorni"));
  s_init(&week_cap);
  s_str(&week_cap, T("Current week", "Settimana corrente"));

  if (!use_wide()) {
    int hh = heat_card_height(w);
    draw_heatmap_card(x, y, w, hh);
    y += hh + 10;
    int card_h = small_card_h();
    metric_pair(x, y, w, card_h, T("Active days", "Giorni attivi"), active_val.b, "", T("This week", "Questa settimana"),
                week_val.b, "");
    y += card_h + 8;
    metric_pair(x, y, w, card_h, T("This month", "Questo mese"), month_val.b, "", T("Longest streak", "Serie record"),
                longest_val.b, "");
    y += card_h + 10;
    int rem = content_bottom - y;
    if (rem > 230) rem = 230;
    if (rem > 12 + ls + 6 + 5 + ls + 12) draw_weekday_card(x, y, w, rem);
  } else {
    int gap = 12;
    int left_w = (w - gap) / 2;
    int right_x = x + left_w + gap;
    int right_w = w - left_w - gap;
    int hh = heat_card_height(left_w);
    if (hh > content_bottom - y) hh = content_bottom - y;
    draw_heatmap_card(x, y, left_w, hh);
    int y2 = y;
    int card_h = small_card_h();
    int avail = content_bottom - y2;
    if (card_h * 2 + 8 > avail) card_h = (avail - 8) / 2;
    if (card_h < 30) card_h = 30;
    metric_pair(right_x, y2, right_w, card_h, T("Active days", "Giorni attivi"), active_val.b, "",
                T("This week", "Questa settimana"), week_val.b, "");
    y2 += card_h + 8;
    if (y2 + card_h <= content_bottom)
      metric_pair(right_x, y2, right_w, card_h, T("This month", "Questo mese"), month_val.b, "",
                  T("Longest streak", "Serie record"), longest_val.b, "");
    int top_bottom = y + hh;
    int tiles_bottom = y + card_h * 2 + 8;
    int row_bottom = top_bottom > tiles_bottom ? top_bottom : tiles_bottom;
    int rem = content_bottom - (row_bottom + 10);
    if (rem > 220) rem = 220;
    if (rem > 12 + ls + 6 + 5 + ls + 12) draw_weekday_card(x, row_bottom + 10, w, rem);
  }
}

static void draw_pager_button(int x, int y, int w, int h, const char *label) {
  int radius = h / 2;
  if (radius > 18) radius = 18;
  dsn_stroke(x, y, w, h, DSN_BLACK, 2, radius, DSN_CORNERS_ALL);
  int font = DSN_FONT_BODY;
  if (text_w(label, font, 0) > w - 12) font = DSN_FONT_SMALL;
  txt(x + 4, y, w - 8, h, label, font, DSN_ALIGN_CENTER, 0);
  describe("button", label, x, y, w, h, "bordered");
}

static void draw_books(void) {
  int x = gutter, w = W - 2 * gutter;
  int y = content_y;
  if (st.nbooks == 0) {
    txt(x, content_y + 40, w, 3 * lb, T("No book history yet.", "Ancora nessun libro nello storico."), DSN_FONT_BODY,
        DSN_ALIGN_CENTER, 0);
    return;
  }
  struct Str summary;
  s_init(&summary);
  s_u(&summary, st.started_books);
  s_ch(&summary, ' ');
  s_str(&summary, plural(st.started_books, "started", "started", "iniziato", "iniziati"));
  s_str(&summary, " - ");
  s_u(&summary, st.finished_books);
  s_ch(&summary, ' ');
  s_str(&summary, plural(st.finished_books, "finished", "finished", "finito", "finiti"));
  txt(x, y, w, ls, summary.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
  y += ls + 8;

  int row_h = lb + 2 + ls + 5 + 6 + 10;
  int pager_h = lb + 16;
  if (pager_h < (int)dev.min_touch) pager_h = dev.min_touch;
  int avail = content_bottom - y;
  int per_page = avail / row_h;
  if (per_page < 1) per_page = 1;
  if (per_page > 8) per_page = 8;
  int pages = (st.nbooks + per_page - 1) / per_page;
  if (pages > 1) {
    int avail2 = avail - pager_h - 8;
    per_page = avail2 / row_h;
    if (per_page < 1) per_page = 1;
    if (per_page > 8) per_page = 8;
    pages = (st.nbooks + per_page - 1) / per_page;
  }
  if (book_page < 0) book_page = 0;
  if (book_page >= pages) book_page = pages - 1;

  int start = book_page * per_page;
  int end = start + per_page;
  if (end > st.nbooks) end = st.nbooks;
  int ry = y;
  for (int i = start; i < end; ++i) {
    struct Book *b = &st.books[i];
    const char *title = b->title[0] ? b->title : T("Untitled", "Senza titolo");
    txt(x, ry, w, lb, title, DSN_FONT_BODY, DSN_ALIGN_LEFT, DSN_TEXT_BOLD);
    struct Str meta;
    s_init(&meta);
    int pct = b->finished ? 100 : (int)(((uint32_t)b->max_progress + 50u) / 100u);
    if (pct > 100) pct = 100;
    if (b->finished) {
      s_str(&meta, T("Finished", "Finito"));
      s_str(&meta, " - ");
    } else if (b->max_progress > 0) {
      s_u(&meta, (uint32_t)pct);
      s_ch(&meta, '%');
      s_str(&meta, " - ");
    }
    s_dur(&meta, b->secs);
    s_str(&meta, " - ");
    s_u(&meta, b->sessions);
    s_ch(&meta, ' ');
    s_str(&meta, plural(b->sessions, "session", "sessions", "sessione", "sessioni"));
    txt(x, ry + lb + 2, w, ls, meta.b, DSN_FONT_SMALL, DSN_ALIGN_LEFT, 0);
    int bar_y = ry + lb + 2 + ls + 5;
    dsn_fill_round(x, bar_y, w, 6, DSN_LIGHT_GRAY, 3, DSN_CORNERS_ALL);
    if (pct > 0) {
      int fw = (int)((uint32_t)w * (uint32_t)pct / 100u);
      if (fw < 4) fw = 4;
      if (fw > w) fw = w;
      dsn_fill_round(x, bar_y, fw, 6, DSN_BLACK, 3, DSN_CORNERS_ALL);
    }
    ry += row_h;
  }

  prev_rect = (struct Rect){0, 0, 0, 0};
  next_rect = (struct Rect){0, 0, 0, 0};
  if (pages > 1) {
    int py = content_bottom - pager_h;
    const char *prev_lab = T("Previous", "Precedente");
    const char *next_lab = T("Next", "Successivo");
    int bw = text_w(prev_lab, DSN_FONT_BODY, 0);
    int bw2 = text_w(next_lab, DSN_FONT_BODY, 0);
    if (bw2 > bw) bw = bw2;
    bw += 32;
    if (bw > w / 2 - 8) bw = w / 2 - 8;
    if (book_page > 0) {
      prev_rect = (struct Rect){x, py, bw, pager_h};
      draw_pager_button(x, py, bw, pager_h, prev_lab);
    }
    if (book_page + 1 < pages) {
      next_rect = (struct Rect){W - gutter - bw, py, bw, pager_h};
      draw_pager_button(W - gutter - bw, py, bw, pager_h, next_lab);
    }
    struct Str pg;
    s_init(&pg);
    s_str(&pg, T("Page ", "Pagina "));
    s_u(&pg, (uint32_t)(book_page + 1));
    s_str(&pg, T(" of ", " di "));
    s_u(&pg, (uint32_t)pages);
    int px = prev_rect.w ? prev_rect.x + prev_rect.w + 8 : x;
    int pr = next_rect.w ? next_rect.x - 8 : W - gutter;
    if (pr - px > 30) txt(px, py, pr - px, pager_h, pg.b, DSN_FONT_SMALL, DSN_ALIGN_CENTER, 0);
  }
}

static void draw_message(const char *line1, const char *line2) {
  int mid = content_y + (content_bottom - content_y) / 2;
  txt_n(gutter, mid - 2 * lb, W - 2 * gutter, 2 * lb, line1, DSN_FONT_BODY, DSN_ALIGN_CENTER, DSN_TEXT_BOLD, 2);
  if (line2 && line2[0])
    txt_n(gutter, mid + 4, W - 2 * gutter, 3 * lb, line2, DSN_FONT_BODY, DSN_ALIGN_CENTER, 0, 3);
}

static void draw_button_hints(void) {
  const char *labels;
  if (ui_tab == TAB_BOOKS) {
    if (lang_it)
      labels = "Indietro\nScheda succ.\nPag. prec.\nPag. succ.";
    else
      labels = "Back\nNext tab\nPrev page\nNext page";
  } else {
    if (lang_it)
      labels = "Indietro\nScheda succ.\nScheda prec.\nScheda succ.";
    else
      labels = "Back\nNext tab\nPrev tab\nNext tab";
  }
  dsn_button_hints(labels, slen(labels));
}

static void draw(void) {
  dsn_clear();
  prev_rect = (struct Rect){0, 0, 0, 0};
  next_rect = (struct Rect){0, 0, 0, 0};
  draw_top();
  if (st.err == DSN_ERR_UNAVAILABLE) {
    draw_message(T("Reading history needs newer firmware.", "Lo storico richiede un firmware piu recente."),
                 T("Update CrossPoint to use reading statistics.", "Aggiorna CrossPoint per usare le statistiche."));
  } else if (st.total_sessions == 0) {
    draw_message(T("No reading sessions yet", "Ancora nessuna sessione di lettura"),
                 T("Read a book and your reading time will appear here.", "Leggi un libro e il tempo apparira qui."));
  } else if (ui_tab == TAB_OVERVIEW) {
    draw_overview();
  } else if (ui_tab == TAB_CALENDAR) {
    draw_calendar();
  } else {
    draw_books();
  }
  draw_button_hints();
  dsn_refresh();
}

static void set_tab(int tab) {
  if (tab < 0) tab = 2;
  if (tab > 2) tab = 0;
  if (tab == ui_tab) return;
  ui_tab = tab;
  draw();
}

static void set_book_page(int page) {
  // Pages are clamped by draw_books; redraw even at the edge is harmless but
  // avoid a flash when nothing can change.
  if (st.nbooks == 0) return;
  if (page == book_page) return;
  if (page < 0) return;
  book_page = page;
  draw();
}

static void handle_tap(int x, int y) {
  if (y >= tab_y && y < tab_y + tab_h) {
    for (int i = 0; i < 3; ++i) {
      if (x >= tab_rect[i].x && x < tab_rect[i].x + tab_rect[i].w) {
        set_tab(i);
        return;
      }
    }
  }
  if (ui_tab == TAB_BOOKS) {
    if (prev_rect.w && x >= prev_rect.x && x < prev_rect.x + prev_rect.w && y >= prev_rect.y &&
        y < prev_rect.y + prev_rect.h) {
      set_book_page(book_page - 1);
      return;
    }
    if (next_rect.w && x >= next_rect.x && x < next_rect.x + next_rect.w && y >= next_rect.y &&
        y < next_rect.y + next_rect.h) {
      set_book_page(book_page + 1);
      return;
    }
  }
  if (ui_tab == TAB_CALENDAR && heat_cols > 0) {
    if (x >= heat_grid_x && y >= heat_grid_y) {
      int c = (x - heat_grid_x) / heat_pitch;
      int r = (y - heat_grid_y) / heat_pitch;
      if (c >= 0 && c < heat_cols && r >= 0 && r < 7) {
        int cx = heat_grid_x + c * heat_pitch;
        int cy = heat_grid_y + r * heat_pitch;
        if (x < cx + heat_cell && y < cy + heat_cell) {
          uint32_t day = heat_week_start + (uint32_t)(c * 7 + r);
          if (day <= st.end_day && day != selected_day) {
            selected_day = day;
            draw();
          }
        }
      }
    }
  }
}

static int books_visible_pages(void) {
  if (st.nbooks == 0) return 1;
  // Mirror the paging math in draw_books; keeping a small helper makes key
  // handling know whether PREV/NEXT should page or switch tabs.
  int y = content_y + ls + 8;
  int row_h = lb + 2 + ls + 5 + 6 + 10;
  int pager_h = lb + 16;
  if (pager_h < (int)dev.min_touch) pager_h = dev.min_touch;
  int avail = content_bottom - y;
  int per = avail / row_h;
  if (per < 1) per = 1;
  if (per > 8) per = 8;
  int pages = (st.nbooks + per - 1) / per;
  if (pages > 1) {
    per = (avail - pager_h - 8) / row_h;
    if (per < 1) per = 1;
    if (per > 8) per = 8;
    pages = (st.nbooks + per - 1) / per;
  }
  return pages;
}

int main(void) {
  W = dsn_screen_width();
  H = dsn_screen_height();
  ls = dsn_line_height(DSN_FONT_SMALL);
  lb = dsn_line_height(DSN_FONT_BODY);
  lt = dsn_line_height(DSN_FONT_TITLE);
  for (int i = 0; i < (int)sizeof dev; ++i) ((unsigned char *)&dev)[i] = 0;
  dsn_device(&dev, sizeof dev);
  lang_it = 0;
  {
    char code[12];
    for (int i = 0; i < 12; ++i) code[i] = 0;
    if (dsn_locale(code, sizeof code) > 0 && (code[0] == 'i' || code[0] == 'I') && (code[1] == 't' || code[1] == 'T'))
      lang_it = 1;
  }
  gutter = W < 560 ? 20 : 28;
  top_bar_y = 8;
  top_bar_h = lb + 16;
  tab_y = top_bar_y + top_bar_h + 4;
  tab_h = lb + 16;
  if (tab_h < (int)dev.min_touch) tab_h = dev.min_touch;
  if (tab_h < ls + 14) tab_h = ls + 14;
  content_y = tab_y + tab_h + 8;
  int hint = dev.hint_height;
  if (hint < 0) hint = 0;
  content_bottom = H - hint - 8;
  if (content_bottom < content_y) content_bottom = content_y;

  load_stats();
  draw();

  for (;;) {
    int e = dsn_wait_event();
    int type = DSN_EV_TYPE(e);
    if (type == DSN_EV_BACK) return 0;
    if (type == DSN_EV_TAP) {
      handle_tap(DSN_EV_X(e), DSN_EV_Y(e));
      continue;
    }
    if (type == DSN_EV_CONFIRM) {
      set_tab((ui_tab + 1) % 3);
      continue;
    }
    if (type == DSN_EV_SWIPE_LEFT) {
      set_tab((ui_tab + 1) % 3);
      continue;
    }
    if (type == DSN_EV_SWIPE_RIGHT) {
      set_tab((ui_tab + 2) % 3);
      continue;
    }
    if (ui_tab == TAB_BOOKS) {
      int pages = books_visible_pages();
      if (type == DSN_EV_NEXT) {
        if (pages > 1) {
          if (book_page + 1 < pages) {
            book_page++;
            draw();
          }
        } else {
          set_tab((ui_tab + 1) % 3);
        }
      } else if (type == DSN_EV_PREV) {
        if (pages > 1) {
          if (book_page > 0) {
            book_page--;
            draw();
          }
        } else {
          set_tab((ui_tab + 2) % 3);
        }
      } else if (type == DSN_EV_SWIPE_UP) {
        if (pages > 1 && book_page + 1 < pages) {
          book_page++;
          draw();
        }
      } else if (type == DSN_EV_SWIPE_DOWN) {
        if (pages > 1 && book_page > 0) {
          book_page--;
          draw();
        }
      }
    } else {
      if (type == DSN_EV_NEXT) set_tab((ui_tab + 1) % 3);
      else if (type == DSN_EV_PREV) set_tab((ui_tab + 2) % 3);
    }
  }
}
