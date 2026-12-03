// 🗳️ 연재 다음 화 투표 — api/games.js?svc=poll 이 넘겨줌 (Vercel 함수 12개 제한 때문에 lib/에 둠)
//   GET  ?svc=poll&op=get&s=gamble&ep=1  → { s, ep, counts:[3,1], total:4 }   (누구나 읽기 — 연재 예약 작업이 WebFetch로 읽음)
//   POST ?svc=poll {s, ep, i, v}          → 같은 모양 (v = 기기마다 만든 무작위 투표자 id, 한 기기 한 표 — 다시 누르면 바뀜)
// 저장: Upstash 해시 argon:poll:<작품>:<화> (필드=투표자 id, 값=고른 번호). 개인 정보 없음.
const S_RE = /^[a-z]{2,16}$/, V_RE = /^[a-z0-9]{8,40}$/i, PREFIX = 'argon:poll:';
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
const err = (status, message) => Object.assign(new Error(message), { status });
async function redis(cmds) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL, token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw err(503, '저장소가 연결되지 않았어요');
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw err(502, `저장소 오류 (${r.status})`);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 4096) throw err(413, '요청이 너무 커요'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { throw err(400, '잘못된 요청'); }
}
function where(s, ep) {
  ep = Number(ep);
  if (!S_RE.test(String(s || '')) || !Number.isInteger(ep) || ep < 1 || ep > 999) throw err(400, '작품·회차를 확인해 주세요');
  return { s, ep, key: `${PREFIX}${s}:${ep}` };
}
function tally(vals) { const counts = [0, 0, 0, 0]; (vals || []).forEach(v => { const i = Number(v); if (i >= 0 && i < 4) counts[i]++; }); while (counts.length > 2 && !counts[counts.length - 1]) counts.pop(); return counts; }

module.exports = async (req, res) => {
  try {
    const q = new URL(req.url, 'http://localhost').searchParams;
    if (req.method === 'GET') {
      const { s, ep, key } = where(q.get('s'), q.get('ep'));
      const [vals] = await redis([['HVALS', key]]); const counts = tally(vals);
      return send(res, 200, { s, ep, counts, total: counts.reduce((a, b) => a + b, 0) });
    }
    if (req.method === 'POST') {
      const b = await readBody(req), { s, ep, key } = where(b.s, b.ep), i = Number(b.i);
      if (!Number.isInteger(i) || i < 0 || i > 3) throw err(400, '선택지를 확인해 주세요');
      if (!V_RE.test(String(b.v || ''))) throw err(400, '투표자 id가 이상해요');
      const [, , vals] = await redis([['HSET', key, b.v, String(i)], ['EXPIRE', key, 60 * 60 * 24 * 120], ['HVALS', key]]); const counts = tally(vals);
      return send(res, 200, { s, ep, counts, total: counts.reduce((a, c) => a + c, 0) });
    }
    send(res, 405, { error: 'GET/POST만 돼요' });
  } catch (e) { send(res, e.status || 500, { error: e.status ? e.message : '서버 오류' }); }
};
