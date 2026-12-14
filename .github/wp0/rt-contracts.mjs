import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import push from '../../api/push.js';
import games from '../../api/games.js';
import { KnownSymptom } from './expected.mjs';

export function race() {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('./sync-test.mjs', import.meta.url)), 'race'],
    { timeout: 10000, stdio: 'ignore' });
  if (child.status === 17) throw new KnownSymptom('concurrent-revision');
  assert.equal(child.status, 0);
}

export async function contract() {
  const token = 'synthetic';
  const previousFetch = globalThis.fetch;
  const endpoint = process.env.KV_REST_API_URL, credential = process.env.KV_REST_API_TOKEN;
  process.env.KV_REST_API_URL = 'http://fixture.invalid';
  process.env.KV_REST_API_TOKEN = token;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://fixture.invalid/pipeline');
    const results = JSON.parse(options.body).map(([cmd,key]) => {
      assert.ok(['PING','GET','HVALS','HLEN'].includes(cmd));
      return { result: cmd === 'PING' ? 'PONG' : cmd === 'HVALS' ? [] : cmd === 'HLEN' ? 20 : key.startsWith('argon:sync:') ? 'fixture' : null };
    });
    return { ok: true, json: async () => results };
  };
  async function call(handler, req, status) {
    let data;
    const res = { setHeader() {}, end(value) { data = JSON.parse(value); } };
    await handler(req, res);
    assert.equal(res.statusCode, status);
    return data;
  }
  try {
    const poll = await call(games, { method:'GET', url:'/api/games?svc=poll&op=get&s=test&ep=1' }, 200);
    assert.equal(poll.total, 0);
    const toon = await call(games, { method:'GET', url:'/api/games?ep=1&s=test&svc=toon' }, 200);
    assert.deepEqual(toon, { cuts:[] });
    await call(push, { method:'POST', url:'/api/push', body:{ op:'sub', endpoint:'https://fixture.mozilla.com/sample' } },429);
    await call(games, { method:'GET', url:'/api/games?y=1900' }, 400);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [name, value] of [['KV_REST_API_URL', endpoint], ['KV_REST_API_TOKEN', credential]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
}

export function brief() {
  const source = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  const compose = runInNewContext(source + '\ncomposeBrief', { URL, self:{ registration:{scope:'https://fixture.invalid/'}, addEventListener() {} } });
  const good = { todos:[{ n:'정상항목', due:'2000-01-01' }] };
  const normal = compose(good);
  assert.ok(normal.some(line => line.includes('정상항목')));
  let result;
  try { result = compose({ ...good, gifts:[{ n:'이상항목', exp:null }] }); }
  catch (error) {
    if (error.name === 'TypeError' && /null.*split/.test(error.message)) throw new KnownSymptom('brief-interrupted');
    throw error;
  }
  assert.deepEqual(Array.from(result), Array.from(normal));
}
