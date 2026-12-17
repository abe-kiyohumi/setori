// セトリ記録帳 用：TimeTree 公開カレンダーの中継役（Cloudflare Worker）
// ・TimeTree の公開カレンダーの予定を、セトリ記録帳のサイトからだけ読めるように中継します
// ・読み取り専用です（TimeTree に書き込むことはありません）
//
// 使い方（セトリ記録帳から呼び出します）
//   GET /calendar/{カレンダー名}                              … カレンダーの名前など
//   GET /events/{カレンダー名}?from=2025-01-01&to=2025-12-31   … 期間内の予定をまとめて取得
//   （from/to を省略すると 約3か月前〜約2か月先）

const ALLOWED_ORIGINS = [
  'https://idol-live-64a.pages.dev',  // セトリ記録帳（Cloudflare Pages・本体）
  'https://abe-kiyohumi.github.io',   // セトリ記録帳（GitHub Pages・以前のURL）
  'https://idol-live-design.pages.dev', // セトリ記録帳（Cloudflare Pages・UI試作版）
];
const TT = 'https://timetreeapp.com/api/v2/public_calendars/';
// TimeTree の Web版と同じ合図（これがないと断られる）。うまくいく組み合わせを順に試します
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const BASE_H = { 'Accept': 'application/json, text/plain, */*', 'Accept-Language': 'ja,en;q=0.8', 'X-TimeTreeA': 'web/2.1.0/ja' };
const HEADER_SETS = [
  { ...BASE_H, 'User-Agent': UA },
  { ...BASE_H, 'User-Agent': UA, 'Referer': 'https://timetreeapp.com/', 'Origin': 'https://timetreeapp.com' },
  { ...BASE_H },
];
let goodSet = 0;
const JST = 9 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;
const CHUNK = 31 * DAY;          // 1回に問い合わせる長さ
const MAX_SPAN = 3 * 366 * DAY;  // 1度に取れるのは最大で約3年分

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, cors);

    const url = new URL(request.url);
    const m = url.pathname.match(/^\/(calendar|events)\/([A-Za-z0-9_\-]{1,64})\/?$/);
    if (!m) return json({ usage: '/calendar/{name} or /events/{name}?from=YYYY-MM-DD&to=YYYY-MM-DD' }, 404, cors);
    const [, kind, alias] = m;
    if (url.searchParams.get('debug') === '1') { // 動作確認用：TimeTree がどう答えたかを返す
      const tries = [];
      for (let i = 0; i < HEADER_SETS.length; i++) {
        const r = await fetch(TT + alias, { headers: HEADER_SETS[i] });
        tries.push({ set: i, status: r.status, body: (await r.text()).slice(0, 200) });
      }
      return json({ tries }, 200, cors);
    }

    try {
      if (kind === 'calendar') {
        const r = await tt(TT + alias);
        return json(r.body, r.status, cors);
      }
      const today = Math.floor((Date.now() + JST) / DAY) * DAY - JST; // 今日0時（日本時間）
      let from = parseDay(url.searchParams.get('from')) ?? today - 90 * DAY;
      let to = parseDay(url.searchParams.get('to'));
      to = to == null ? today + 60 * DAY : to + DAY; // to の日も含める
      if (to <= from) return json({ error: 'bad_range' }, 400, cors);
      if (to - from > MAX_SPAN) from = to - MAX_SPAN;

      const chunks = [];
      for (let f = from; f < to; f += CHUNK) chunks.push([f, Math.min(f + CHUNK, to)]);
      const results = await Promise.all(chunks.map(async ([f, t]) => {
        const q = new URLSearchParams({ from: String(f), to: String(t), utc_offset: '32400' });
        const r = await tt(`${TT}${alias}/public_events?${q}`);
        return r.status === 200 && r.body && Array.isArray(r.body.public_events) ? r.body.public_events : null;
      }));
      if (results.every(x => x === null)) return json({ error: 'upstream_rejected' }, 502, cors);
      const seen = new Set(), events = [];
      results.forEach(list => (list || []).forEach(e => { if (!seen.has(e.id)) { seen.add(e.id); events.push(e); } }));
      events.sort((a, b) => a.start_at - b.start_at);
      return json({
        alias,
        chunks_ok: results.filter(Boolean).length,
        chunks_total: chunks.length,
        from, to,
        public_events: events,
      }, 200, cors);
    } catch (e) {
      return json({ error: 'upstream_failed' }, 502, cors);
    }
  },
};

// "2025-06-01" → その日0時（日本時間）のミリ秒
function parseDay(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) - JST : null;
}
async function tt(u) {
  let last = null;
  for (let k = 0; k < HEADER_SETS.length; k++) {
    const i = (goodSet + k) % HEADER_SETS.length;
    // 成功した結果だけ10分間使い回す（失敗は使い回さない）
    const r = await fetch(u, { headers: HEADER_SETS[i], cf: { cacheTtlByStatus: { '200-299': 600, '300-599': 0 } } });
    let body = null;
    try { body = await r.json(); } catch (e) { /* JSON でない応答 */ }
    last = { status: r.status, body };
    if (r.status === 200) { goodSet = i; return last; }
  }
  return last;
}
function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}
