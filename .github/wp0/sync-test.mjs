import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import handler from '../../api/sync.js';
import { KnownSymptom } from './expected.mjs';

// The production handler runs in a separate process with a memory-only transport.
const records = new Map();
process.env.KV_REST_API_URL = 'http://fixture.invalid';
process.env.KV_REST_API_TOKEN = 'fixture';
globalThis.fetch = async (url, options) => {
  assert.equal(url, 'http://fixture.invalid/pipeline');
  const replies = JSON.parse(options.body).map(([cmd, key, value, mode]) => {
    if (cmd === 'GET') return { result: records.get(key) ?? null };
    assert.equal(cmd, 'SET');
    if (mode === 'NX' && records.has(key)) return { result: null };
    records.set(key, value);
    return { result: 'OK' };
  });
  return { ok: true, json: async () => replies };
};

async function request(op, fields = {}) {
  let body;
  const res = { setHeader() {}, end(data) { body = JSON.parse(data); } };
  await handler({ method: 'POST', body: { op, id: 'A'.repeat(16), token: 'fixture', ...fields } }, res);
  return { status: res.statusCode, body };
}
export async function verify() {
  const blob = { iv: 'fixture', ct: 'initial' };
  const tokenHash = createHash('sha256').update('fixture').digest('hex');
  const created = await request('create', { blob, tokenHash });
  assert.equal(created.status, 200);
  assert.equal(created.body.rev, 1);
  const writes = await Promise.all(['a', 'b'].map(ct => request('push', { baseRev: 1, blob: { ...blob, ct } })));
  const current = await request('pull');
  assert.equal(current.status, 200);
  assert.equal(current.body.rev, 2);
  assert.ok(['a', 'b'].includes(current.body.ct));
  if (writes.every(w => w.status === 200 && w.body.rev === 2)) throw new KnownSymptom('concurrent-revision');
  assert.deepEqual(writes.map(w => w.status).sort(), [200, 409]);
}
try { await verify(); }
catch (error) { process.exitCode = error instanceof KnownSymptom && error.message === 'concurrent-revision' ? 17 : 1; }
