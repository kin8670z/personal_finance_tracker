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
async function raceWithRestore() {
  const blob = { iv: 'fixture', ct: 'before' };
  const tokenHash = createHash('sha256').update('fixture').digest('hex');
  assert.equal((await request('create', { blob, tokenHash })).body.rev, 1);
  assert.equal((await request('push', { baseRev: 1, blob: { ...blob, ct: 'base' } })).body.rev, 2);
  const candidates = Array.from({ length: 50 }, (_, i) => 'edit-' + i);
  const changes = candidates.map(ct => request('push', { baseRev: 2, blob: { ...blob, ct } }));
  const outcomes = await Promise.all([...changes, request('restore')]);
  const restored = outcomes.pop();
  const accepted = outcomes.filter(x => x.status === 200);
  assert.ok(outcomes.every(x => [200, 409].includes(x.status)));
  assert.ok([200, 409].includes(restored.status));
  const current = await request('pull');
  const previous = await request('restore');
  assert.equal(current.status, 200);
  assert.equal(previous.status, 200);
  if (accepted.length === 50 && accepted.every(x => x.body.rev === 3) &&
      restored.body.rev === 3 && current.body.rev === 3 && previous.body.ct === 'base') {
    throw new KnownSymptom('concurrent-revision');
  }
  assert.ok(accepted.length <= 1);
  const revisions = [...accepted, restored].filter(x => x.status === 200).map(x => x.body.rev);
  assert.ok(revisions.length > 0);
  assert.equal(new Set(revisions).size, revisions.length);
  assert.equal(current.body.rev, Math.max(...revisions));
  const history = [{ rev: 2, ct: 'base' }];
  outcomes.forEach((x, i) => { if (x.status === 200) history.push({ rev: x.body.rev, ct: candidates[i] }); });
  if (restored.status === 200) history.push(restored.body);
  history.sort((a,b) => a.rev - b.rev);
  assert.equal(current.body.ct, history.at(-1).ct);
  assert.equal(previous.body.ct, history.at(-2).ct);
}
try { if (process.argv[2] === 'race') await raceWithRestore(); else await verify(); }
catch (error) { process.exitCode = error instanceof KnownSymptom && error.message === 'concurrent-revision' ? 17 : 1; }
