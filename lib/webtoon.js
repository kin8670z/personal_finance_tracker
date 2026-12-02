// 🎨 웹툰 컷 서버 저장 — api/games.js?svc=toon 이 넘겨줌 (Vercel 함수 12개 제한 때문에 lib/에 둠)
//   이미지 = Vercel Blob(public, webtoon/<작품>/<화>/…webp), 컷 목록 = Upstash(argon:toon:<작품>:<화>)
//   GET  ?svc=toon&op=get&s=myeon&ep=2   → { cuts:[{u, cap}], at }        (누구나 읽기)
//   GET  ?svc=toon&op=index              → { myeon:[1,2], court:[1] }     (웹툰 있는 화 목록)
//   POST ?svc=toon {op:'check', token}                                      업로드 비밀번호 확인
//   POST ?svc=toon {op:'put',  token, s, ep, data:'data:image/webp;base64,…'} → { u }  컷 한 장 올리기
//   POST ?svc=toon {op:'save', token, s, ep, cuts:[{u, cap}]}               컷 목록 저장(빠진 그림은 Blob에서 지움)
// 쓰기는 Vercel 환경변수 WEBTOON_TOKEN(사용자가 정한 업로드 비밀번호)이 맞아야만 됨. 비밀번호는 코드·응답에 남기지 않음.
const crypto = require('crypto');

const S_RE = /^[a-z]{2,16}$/;
const MAX_IMG = 3 * 1024 * 1024;      // 컷 한 장 base64 최대 3MB (브라우저에서 webp로 줄여서 보냄)
const MAX_CUTS = 60;
const PREFIX = 'argon:toon:';

function send(res, status, body, maxAge = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', status === 200 && maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=300` : 'no-store');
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
  for await (const c of req) { size += c.length; if (size > MAX_IMG + 64 * 1024) throw err(413, '그림이 너무 커요'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { throw err(400, '잘못된 요청'); }
}
function checkToken(t) {
  const want = process.env.WEBTOON_TOKEN;
  if (!want) throw err(503, '업로드 비밀번호(WEBTOON_TOKEN)가 Vercel에 아직 설정되지 않았어요');
  const a = crypto.createHash('sha256').update(String(t || '')).digest(), b = crypto.createHash('sha256').update(want).digest();
  if (!crypto.timingSafeEqual(a, b)) throw err(401, '업로드 비밀번호가 맞지 않아요');
}
function where(s, ep) {
  ep = Number(ep);
  if (!S_RE.test(String(s || '')) || !Number.isInteger(ep) || ep < 1 || ep > 999) throw err(400, '작품·회차를 확인해 주세요');
  return { s, ep, key: `${PREFIX}${s}:${ep}` };
}
const isBlobUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && /\.public\.blob\.vercel-storage\.com$/.test(x.hostname); } catch (e) { return false; } };
const blob = () => { try { return require('@vercel/blob'); } catch (e) { throw err(503, '그림 저장소(Vercel Blob) 모듈이 없어요'); } };

module.exports = async (req, res) => {
  try {
    const q = new URL(req.url, 'http://localhost').searchParams;
    if (req.method === 'GET') {
      if (q.get('op') === 'index') {
        const [m] = await redis([['HGETALL', PREFIX + 'index']]); const out = {};
        for (let i = 0; i < (m || []).length; i += 2) { const [s, ep] = m[i].split(':'); if (Number(m[i + 1]) > 0) (out[s] = out[s] || []).push(Number(ep)); }
        Object.values(out).forEach(a => a.sort((x, y) => x - y));
        return send(res, 200, out, 60);
      }
      const { key } = where(q.get('s'), q.get('ep'));
      const [v] = await redis([['GET', key]]);
      return send(res, 200, v ? JSON.parse(v) : { cuts: [] }, 60);
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'GET/POST만 돼요' });
    const b = await readBody(req);
    checkToken(b.token);
    if (b.op === 'check') return send(res, 200, { ok: true });
    const { s, ep, key } = where(b.s, b.ep);
    if (b.op === 'put') {
      const m = String(b.data || '').match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) throw err(400, '그림 형식이 맞지 않아요 (webp/jpg/png)');
      if (m[2].length > MAX_IMG) throw err(413, '그림이 너무 커요');
      const ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[m[1]];
      const r = await blob().put(`webtoon/${s}/${ep}/cut.${ext}`, Buffer.from(m[2], 'base64'), { access: 'public', contentType: m[1], addRandomSuffix: true });
      return send(res, 200, { u: r.url });
    }
    if (b.op === 'save') {
      if (!Array.isArray(b.cuts) || b.cuts.length > MAX_CUTS) throw err(400, `컷은 ${MAX_CUTS}장까지예요`);
      const cuts = b.cuts.map(c => ({ u: String(c.u || ''), cap: String(c.cap || '').slice(0, 300) }));
      if (cuts.some(c => !isBlobUrl(c.u) || !c.u.includes(`/webtoon/${s}/${ep}/`))) throw err(400, '이 화에 올린 그림만 넣을 수 있어요');
      const [old] = await redis([['GET', key]]);
      const gone = old ? (JSON.parse(old).cuts || []).map(c => c.u).filter(u => !cuts.some(c => c.u === u)) : [];
      await redis(cuts.length ? [['SET', key, JSON.stringify({ cuts, at: new Date().toISOString() })], ['HSET', PREFIX + 'index', `${s}:${ep}`, String(cuts.length)]] : [['DEL', key], ['HDEL', PREFIX + 'index', `${s}:${ep}`]]);
      if (gone.length) { try { await blob().del(gone.filter(isBlobUrl)); } catch (e) { console.error('blob del', e.message); } }
      return send(res, 200, { ok: true, n: cuts.length, removed: gone.length });
    }
    return send(res, 400, { error: '알 수 없는 요청' });
  } catch (e) {
    if (!e.status) console.error('toon', e.message);
    return send(res, e.status || 500, { error: e.status ? e.message : '서버 오류가 났어요. 잠시 뒤 다시 해 주세요.' });
  }
};
