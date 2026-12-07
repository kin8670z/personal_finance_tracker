// 오늘의 뉴스 — 구글 뉴스 RSS(공개, 키 없음). api/games.js가 svc=news 일 때 넘겨줌 (Hobby 함수 12개 제한)
//   GET /api/games?svc=news&op=top            → { top: [...], cat: { biz, it, soc, world, ent, sport } }
//   GET /api/games?svc=news&op=q&q=a|b|c[&days=7] → { q: { a: [...], b: [...] } }  (최근 days일(기본 1), 키워드마다 최대 6개·7일이면 12개)
// item: { t 제목, src 언론사, url, at(ms), n 같은 소식 묶음 수(여러 언론이 다룰수록 큼) }
const BASE = 'https://news.google.com/rss', P = 'hl=ko&gl=KR&ceid=KR:ko';
const TOPIC = { biz: 'BUSINESS', it: 'TECHNOLOGY', soc: 'NATION', world: 'WORLD', ent: 'ENTERTAINMENT', sport: 'SPORTS' };

function send(res, status, body, maxAge) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', status === 200 ? `public, s-maxage=${maxAge}, stale-while-revalidate=1800` : 'no-store');
  res.end(JSON.stringify(body));
}
const ent = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const tag = (x, n) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`)); return m ? ent(m[1]).trim() : ''; };
function parse(xml) {
  return (String(xml).match(/<item>[\s\S]*?<\/item>/g) || []).map(it => {
    let t = tag(it, 'title'); const src = tag(it, 'source'), link = tag(it, 'link'), at = Date.parse(tag(it, 'pubDate')) || 0, desc = tag(it, 'description');
    if (src && t.endsWith(' - ' + src)) t = t.slice(0, -(src.length + 3)); else t = t.replace(/\s+-\s+[^-]{1,30}$/, '');
    const n = Math.max(1, (desc.match(/<li>/g) || []).length);
    return { t, src, url: link, at, n };
  }).filter(i => i.t && i.url);
}
async function rss(path) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(`${BASE}${path}${path.includes('?') ? '&' : '?'}${P}`, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (dd-news)', Accept: 'application/rss+xml,application/xml' } }); if (!r.ok) throw new Error('rss ' + r.status); return parse(await r.text()); }
  finally { clearTimeout(to); }
}
const settle = async (p, d) => { try { return await p; } catch (e) { return d; } };
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://localhost'), op = u.searchParams.get('op') || 'top';
  try {
    if (op === 'q') {
      const qs = (u.searchParams.get('q') || '').split('|').map(s => s.trim()).filter(Boolean).slice(0, 8);
      const days = Math.min(30, Math.max(1, parseInt(u.searchParams.get('days') || '1', 10) || 1)), n = days > 1 ? 12 : 6; // days: 밈 화면은 7일 (사용자 요청 2026-12-07)
      const out = {}; await Promise.all(qs.map(async q => { out[q] = (await settle(rss(`/search?q=${encodeURIComponent(q + ` when:${days}d`)}`), [])).slice(0, n); }));
      return send(res, 200, { q: out, at: Date.now() }, days > 1 ? 21600 : 900);
    }
    const [top, ...cats] = await Promise.all([settle(rss(''), []), ...Object.values(TOPIC).map(t => settle(rss(`/headlines/section/topic/${t}`), []))]);
    const cat = {}; Object.keys(TOPIC).forEach((k, i) => cat[k] = cats[i].slice(0, 15));
    if (!top.length && !cats.some(c => c.length)) return send(res, 502, { error: '뉴스를 못 가져왔어요' }, 0);
    return send(res, 200, { top: top.slice(0, 40), cat, at: Date.now() }, 600);
  } catch (e) { return send(res, 502, { error: String(e.message || e) }, 0); }
};
module.exports.parse = parse;
