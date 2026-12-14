// 기기 간 동기화 저장소 (Upstash Redis)
// 서버는 암호문만 보관한다. 암호화·복호화는 전부 브라우저(sync.js)에서 하고,
// 비밀번호·복구 코드·데이터 키는 서버로 오지 않는다.
//
//   GET  /api/sync?op=ping                     연결 확인
//   GET  /api/sync?op=meta&id=ID               비밀번호로 데이터 키를 풀기 위한 정보(암호화된 키, salt)
//   POST는 모두 protocol:2 필요. 이전 앱은 업데이트 전 접근 금지(로컬 데이터 보호).
//   POST /api/sync {op:'create', id, meta, tokenHash, blob}
//   POST /api/sync {op:'pull',   id, token}
//   POST /api/sync {op:'push',   id, token, baseRev, mutationId, blob}
//   POST /api/sync {op:'rekey',  id, token, meta}          비밀번호 변경(복구)
//   POST /api/sync {op:'restore',id, token, baseRev, mutationId}                서버의 바로 전 버전으로 되돌리기
//   POST /api/sync {op:'delete', id, token, baseRev}                서버 데이터 삭제
const crypto = require('crypto');

const ID_RE = /^[A-Z2-7]{16}$/;
const MAX_BLOB = 3 * 1024 * 1024;   // 암호문(base64) 최대 3MB
const MAX_META = 8 * 1024;
const PREFIX = 'argon:sync:';

// Production readiness requires a new database whose credential was never present in an old deployment.
const FENCE_KEY = 'deundeun:sync:authority:v2';
const EPOCH_RE = /^[0-9a-f]{32}$/;
function creds() {
  const raw = process.env.DNDN_SYNC_V2_REST_URL;
  const token = process.env.DNDN_SYNC_V2_REST_TOKEN;
  const epoch = process.env.DNDN_SYNC_V2_EPOCH;
  if (!raw || !token || !EPOCH_RE.test(epoch || '')) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.upstash\.io$/.test(url.hostname) ||
      url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  for (const legacy of [process.env.KV_REST_API_URL, process.env.UPSTASH_REDIS_REST_URL]) {
    if (!legacy) continue;
    try { if (new URL(legacy).origin === url.origin) return null; } catch { return null; }
  }
  if ([process.env.KV_REST_API_TOKEN, process.env.UPSTASH_REDIS_REST_TOKEN].includes(token)) return null;
  return { url: url.origin, token, epoch };
}
const fenceError = () => Object.assign(new Error('보호 저장소 전환을 확인하지 못했습니다. 기기 기록을 보존해 주세요.'), { status: 503, code:'AUTHORITY_UNAVAILABLE' });
function authority() {
  const config = creds();
  if (!config) throw fenceError();
  return config;
}
async function redis(cmds, config = authority()) {
  const { url, token } = config;
  const r = await fetch(`${url}/pipeline`, {
    method: 'POST', redirect:'error', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds), signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw Object.assign(new Error(`저장소 오류 (${r.status})`), { status: r.status === 413 ? 413 : 502 });
  const out = await r.json();
  return out.map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
const k = (id, part) => `${PREFIX}${id}:${part}`;
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
function same(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BLOB + 64 * 1024) throw Object.assign(new Error('데이터가 너무 커요'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { throw Object.assign(new Error('잘못된 요청'), { status: 400 }); }
}
function checkBlob(b) {
  const malformed=()=>Object.assign(new Error('잘못된 데이터'),{status:400});
  if (!b || typeof b.iv !== 'string' || typeof b.ct !== 'string') throw malformed();
  if (b.ct.length > MAX_BLOB) throw Object.assign(new Error('데이터가 너무 커요 (3MB 이하)'), { status: 413 });
  // The server cannot authenticate the plaintext, but will not replace a valid
  // snapshot with a structurally invalid AES-GCM envelope.
  const iv=Buffer.from(b.iv,'base64'), ct=Buffer.from(b.ct,'base64');
  if(iv.length!==12 || ct.length<16 || iv.toString('base64')!==b.iv || ct.toString('base64')!==b.ct)throw malformed();
  return { iv: b.iv, ct: b.ct, device: String(b.device || '').slice(0, 40) };
}
async function auth(id, token) {
  if (!ID_RE.test(id || '')) throw Object.assign(new Error('잘못된 동기화 ID'), { status: 400 });
  const config = authority();
  const [[epoch,h,cur]] = await redis([['MGET', FENCE_KEY, k(id, 'auth'), k(id, 'blob')]], config);
  if (epoch !== config.epoch) throw fenceError();
  if (!h) throw Object.assign(new Error('동기화 정보를 찾을 수 없어요'), { status: 404 });
  if (!token || !same(sha(token), h)) throw Object.assign(new Error('인증에 실패했어요'), { status: 403 });
  return cur;
}

// The existing auth/meta/blob/prev keys and AES-GCM envelope remain unchanged.
// Before writing, Lua validates all inputs and stored metadata. MSET is the one
// commit step for head, previous and bounded replay receipts (scripts are atomic
// to observers, but Redis does not roll back a script's earlier writes on error).
const WRITE_LUA = `
local op, hash, expected, mutation, digest, payload, now, epoch = unpack(ARGV)
local values = redis.call('MGET', unpack(KEYS))
local auth, meta, head, prev, receipts, marker = unpack(values)
if marker ~= epoch then return { 'AUTHORITY_UNAVAILABLE' } end
local function readJSON(x)
  if not x then return nil end
  local ok, v = pcall(cjson.decode, x)
  if ok and type(v) == 'table' then return v end
  return nil
end
local function revOf(x)
  if not x or type(x.rev) ~= 'number' or x.rev % 1 ~= 0 or x.rev < 1 or x.rev >= 1000000000000 then return nil end
  if type(x.iv) ~= 'string' or type(x.ct) ~= 'string' or type(x.updatedAt) ~= 'string' then return nil end
  return x.rev
end
if op == 'create' then
  if auth or meta or head or prev or receipts then return { 'EXISTS' } end
  local data = readJSON(payload)
  if not data or type(data.meta) ~= 'string' or type(data.head) ~= 'string' then return { 'INVALID' } end
  redis.call('MSET', KEYS[1], hash, KEYS[2], data.meta, KEYS[3], data.head)
  return { 'OK', 1, now, 0 }
end
if not auth then return { 'NOT_FOUND' } end
if #auth ~= 64 or #hash ~= 64 then return { 'AUTH' } end
local mismatched = 0
for i = 1, 64 do
  if string.byte(auth, i) ~= string.byte(hash, i) then mismatched = mismatched + 1 end
end
if mismatched ~= 0 then return { 'AUTH' } end
if op == 'rekey' then redis.call('SET', KEYS[2], payload); return { 'OK' } end
local cur = readJSON(head)
local rev = revOf(cur)
if not rev then return { 'STORAGE_INVALID' } end
if op == 'delete' then
  if rev ~= tonumber(expected) then return { 'STALE', rev, cur.updatedAt, type(cur.device) == 'string' and cur.device or '' } end
  redis.call('DEL', KEYS[1], KEYS[2], KEYS[3], KEYS[4], KEYS[5])
  return { 'OK' }
end
local journal = {}
if receipts then
  journal = readJSON(receipts)
  if not journal then return { 'STORAGE_INVALID' } end
end
for _, receipt in ipairs(journal) do
  if type(receipt) ~= 'table' then return { 'STORAGE_INVALID' } end
  if receipt.id == mutation then
    if receipt.digest ~= digest then return { 'OP_REUSE' } end
    if type(receipt.rev) ~= 'number' or type(receipt.at) ~= 'string' then return { 'STORAGE_INVALID' } end
    return { 'OK', receipt.rev, receipt.at, 1 }
  end
end
if rev ~= tonumber(expected) then return { 'STALE', rev, cur.updatedAt, type(cur.device) == 'string' and cur.device or '' } end
local next
if op == 'restore' then
  if not prev then return { 'NO_PREVIOUS' } end
  next = readJSON(prev)
  if not revOf(next) then return { 'STORAGE_INVALID' } end
else
  next = readJSON(payload)
  if not next or type(next.iv) ~= 'string' or type(next.ct) ~= 'string' then return { 'INVALID' } end
end
next.rev = rev + 1
next.updatedAt = now
table.insert(journal, { id = mutation, digest = digest, rev = next.rev, at = now })
while #journal > 64 do table.remove(journal, 1) end
local encodedHead, encodedJournal = cjson.encode(next), cjson.encode(journal)
redis.call('MSET', KEYS[3], encodedHead, KEYS[4], head, KEYS[5], encodedJournal)
return { 'OK', next.rev, now, 0 }
`;
const keys = id => ['auth','meta','blob','prev','receipts_v2'].map(part => k(id, part));

async function write(op,id,hash,{expected='',mutation='',digest='',payload='',now=new Date().toISOString()}={}) {
  const config=authority(), fields=[...keys(id),FENCE_KEY];
  const [result] = await redis([['EVAL', WRITE_LUA, fields.length, ...fields, op,hash,expected,mutation,digest,payload,now,config.epoch]], config);
  if (!Array.isArray(result)) throw Error('unexpected Redis result');
  return result;
}
function writeReply(res,op,[result,rev,updatedAt,replayed]) {
  if (result === 'OK') {
    if (op === 'create') return send(res, 200, { rev, updatedAt });
    if (op === 'push' || op === 'restore') return send(res, 200, { rev, updatedAt, replayed: replayed === 1 });
    return send(res, 200, { ok: true });
  }
  if (result === 'AUTHORITY_UNAVAILABLE') throw fenceError();
  if (result === 'STALE') return send(res, 409, { code:'REVISION_CONFLICT', error:'다른 기기에서 먼저 바뀌었어요', rev, updatedAt, device:replayed });
  if (result === 'OP_REUSE') return send(res, 409, { code:'OP_REUSE', error:'같은 요청 ID가 다른 내용으로 쓰였어요' });
  if (result === 'EXISTS') return send(res, 409, { error:'이미 있는 ID예요' });
  if (result === 'NO_PREVIOUS') return send(res, 404, { code:'NO_PREVIOUS', error:'되돌릴 이전 버전이 없어요' });
  if (result === 'NOT_FOUND') return send(res, 404, { error:'동기화 정보를 찾을 수 없어요' });
  if (result === 'AUTH') return send(res, 403, { error:'인증에 실패했어요' });
  if (result === 'INVALID') return send(res, 400, { error:'잘못된 요청' });
  return send(res, 503, { code:'STORAGE_INVALID', error:'기존 동기화 데이터 확인이 필요해 저장하지 않았어요' });
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://localhost').searchParams, op = q.get('op');
      if (op === 'ping') {
        const config = authority();
        const [epoch] = await redis([['GET', FENCE_KEY]], config);
        if (epoch !== config.epoch) throw fenceError();
        return send(res, 200, { configured: true, ping: 'PONG' });
      }
      if (op === 'meta') {
        const id = String(q.get('id') || '').toUpperCase();
        if (!ID_RE.test(id)) return send(res, 400, { error: '잘못된 동기화 ID' });
        const config = authority();
        const [[epoch,m]] = await redis([['MGET', FENCE_KEY, k(id, 'meta')]], config);
        if (epoch !== config.epoch) throw fenceError();
        if (!m) return send(res, 404, { error: '이 ID로 만든 동기화가 없어요' });
        return send(res, 200, { meta: JSON.parse(m) });
      }
      return send(res, 400, { error: '알 수 없는 요청' });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'POST만 돼요' });

    const b = await readBody(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: '잘못된 요청' });
    const op=b.op, id=String(b.id || '').toUpperCase();
    if (!['create','pull','push','restore','rekey','delete'].includes(op)) return send(res, 400, { error:'알 수 없는 요청' });
    if (b.protocol !== 2) return send(res, 426, { code:'UPGRADE_REQUIRED', error:'든든을 업데이트한 뒤 동기화해 주세요' });
    if (Object.hasOwn(b,'force')) return send(res, 409, { code:'FORCE_DISABLED', error:'강제 동기화는 지원하지 않아요' });
    if (!ID_RE.test(id)) return send(res, 400, { error:'잘못된 동기화 ID' });
    if (op === 'create') {
      const meta=JSON.stringify(b.meta || {});
      if (meta.length > MAX_META || typeof b.tokenHash !== 'string' || !/^[0-9a-f]{64}$/.test(b.tokenHash)) return send(res, 400, { error:'잘못된 요청' });
      const now=new Date().toISOString(), head=JSON.stringify({ ...checkBlob(b.blob), rev:1, updatedAt:now });
      return writeReply(res,op,await write(op,id,b.tokenHash,{payload:JSON.stringify({meta,head}),now}));
    }
    if (typeof b.token !== 'string' || !b.token || b.token.length > 128) return send(res, 403, { error:'인증에 실패했어요' });
    if (op === 'pull') {
      const cur = await auth(id,b.token);
      let head;
      try { head=cur && JSON.parse(cur); } catch {}
      if (!head || !Number.isSafeInteger(head.rev) || head.rev < 1 || head.rev >= 1000000000000 ||
          typeof head.iv !== 'string' || typeof head.ct !== 'string' || typeof head.updatedAt !== 'string') {
        return send(res, 503, { code:'STORAGE_INVALID', error:'서버 저장본 확인이 필요해요. 기기 기록은 보존해 주세요' });
      }
      return send(res, 200, head);
    }
    if (op === 'push' || op === 'restore') {
      if (!Number.isSafeInteger(b.baseRev) || b.baseRev < 1 || b.baseRev >= 999999999999 ||
          typeof b.mutationId !== 'string' || !/^[a-zA-Z0-9_-]{12,80}$/.test(b.mutationId)) {
        return send(res, 400, { code:'INVALID_MUTATION', error:'버전 또는 요청 ID를 확인해 주세요' });
      }
      const payload=op==='push' ? JSON.stringify(checkBlob(b.blob)) : '';
      const digest=sha(JSON.stringify([op,b.baseRev,payload]));
      return writeReply(res,op,await write(op,id,sha(b.token),{expected:b.baseRev,mutation:b.mutationId,digest,payload}));
    }
    if (op === 'rekey') {
      const payload=JSON.stringify(b.meta || {});
      if (payload.length > MAX_META) return send(res, 400, { error:'잘못된 요청' });
      return writeReply(res,op,await write(op,id,sha(b.token),{payload}));
    }
    if (!Number.isSafeInteger(b.baseRev) || b.baseRev < 1 || b.baseRev >= 1000000000000) {
      return send(res, 400, { code:'INVALID_MUTATION', error:'삭제할 버전을 확인해 주세요' });
    }
    return writeReply(res,op,await write(op,id,sha(b.token),{expected:b.baseRev}));
  } catch (e) {
    // Do not log response bodies, credentials or encrypted user data.
    console.error('[sync] request failed', e.status || 500);
    return send(res, e.status || 500, { ...(e.code === 'AUTHORITY_UNAVAILABLE' ? {code:e.code} : {}), error: e.status ? e.message : '서버 오류가 났어요' });
  }
};
