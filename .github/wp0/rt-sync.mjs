import assert from 'node:assert/strict';
import { randomBytes, webcrypto } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';
import { KnownSymptom } from './expected.mjs';

function family() {
  const bytes = randomBytes(32);
  const key = webcrypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const state = { dk: bytes.toString('base64'), token: 'fixture', id: 'A'.repeat(16), rev: 1 };
  const cloud = { rev: 1 };
  async function encrypt(data) {
    const iv = randomBytes(12);
    const ct = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key, Buffer.from(JSON.stringify({ data })));
    return { iv: iv.toString('base64'), ct: Buffer.from(ct).toString('base64') };
  }
  async function contents() {
    const plain = Buffer.from(await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(cloud.iv, 'base64') },
      await key, Buffer.from(cloud.ct, 'base64')));
    return JSON.parse((plain[0] === 31 ? gunzipSync(plain) : plain).toString()).data;
  }
  async function connect({ ctx, page, go }, options = {}) {
    const calls = [], writes = [];
    await ctx.addInitScript(({ state, options }) => {
      if (!sessionStorage.wp0Seeded) {
        localStorage.setItem('argon_sync_v1', JSON.stringify(state));
        for (const [k, v] of Object.entries(options.seed || {})) localStorage.setItem(k, v);
        sessionStorage.wp0Seeded = '1';
      }
      if (options.capacity) {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k, v) {
          if (this === localStorage) {
            const total = Object.keys(this).filter(n => n !== k).reduce((sum, n) => sum + this[n].length, String(v).length);
            if (total > options.capacity) throw new DOMException('fixture quota', 'QuotaExceededError');
          }
          return set.call(this, k, v);
        };
      }
    }, { state, options });
    if (options.resource) {
      // Control delivery order independently of the CI host's scheduling speed.
      const lateSync = options.resource === 'sync.js' && options.ms > 0;
      let signal;
      const precedingResource = new Promise(resolve => { signal = resolve; });
      await page.exposeFunction('wp0PrecedingResource', signal);
      await ctx.addInitScript(late => {
        if (late) window.addEventListener('dd:sidenav-ready', () => window.wp0PrecedingResource(), {once:true});
        else document.addEventListener('load', e => {
          if (e.target instanceof HTMLScriptElement && e.target.src.endsWith('/sync.js')) window.wp0PrecedingResource();
        },true);
      }, lateSync);
      await page.route(lateSync ? '**/sync.js' : '**/nav.html', async route => {
        await Promise.all([delay(options.ms), Promise.race([precedingResource, delay(5000)])]);
        await route.continue();
      });
    }
    await page.route('**/api/sync', async route => {
      const b = route.request().postDataJSON();
      calls.push(b.op);
      if (b.op === 'pull') return route.fulfill({ json: cloud });
      assert.equal(b.op, 'push');
      writes.push({ force:b.force, rev:b.baseRev });
      if (!b.force && b.baseRev !== cloud.rev) return route.fulfill({ status: 409, json: { rev: cloud.rev } });
      Object.assign(cloud, b.blob, { rev: cloud.rev + 1, updatedAt: new Date().toISOString() });
      return route.fulfill({ json: { rev: cloud.rev, updatedAt: cloud.updatedAt } });
    });
    await go('today.html');
    await page.waitForFunction(() => !!window.argonSync && !!document.querySelector('#sideNav [data-edit]'));
    await delay(200);
    return { calls, writes };
  }
  return { cloud, encrypt, contents, connect };
}

export async function startup(env, resource, ms) {
  const { calls } = await family().connect(env, { resource, ms });
  const initial = calls.filter(op => op === 'pull').length;
  await env.page.evaluate(() => window.dispatchEvent(new Event('dd:sidenav-ready')));
  await delay(200);
  assert.equal(calls.filter(op => op === 'pull').length, 1);
  if (initial === 0) throw new KnownSymptom('late-init');
  assert.equal(initial, 1);
}

export async function differentKeys(environment, phase) {
  const f = family();
  await environment.withPage(async a => {
    await f.connect(a);
    await environment.withPage(async b => {
      await f.connect(b);
      await a.page.evaluate(async () => { localStorage.setItem('argon_fixture_a', 'A'); await argonSync.push(false); });
      assert.equal((await f.contents()).argon_fixture_a, 'A');
      await b.page.evaluate(async () => { localStorage.setItem('argon_fixture_b', 'B'); await argonSync.push(false); });
      const final = await f.contents();
      assert.equal(await b.page.evaluate(() => localStorage.getItem('argon_fixture_b')), 'B');
      const notice = b.page.getByRole('status').filter({ hasText: '다른 기기' });
      if (final.argon_fixture_a === undefined && final.argon_fixture_b === 'B' && f.cloud.rev === 3) {
        assert.equal(await notice.count(), 1);
        assert.equal(await a.page.evaluate(() => localStorage.getItem('argon_fixture_a')), 'A');
        await a.page.evaluate(() => { setTimeout(() => void argonSync.pull(true),50); });
        await a.page.waitForFunction(rev => JSON.parse(localStorage.argon_sync_v1).rev === rev &&
          !localStorage.getItem('argon_fixture_a') && !!document.querySelector('#sideNav [data-edit]'),
          f.cloud.rev, { polling:100, timeout:8000 });
        throw new KnownSymptom('snapshot-replaced');
      }
      if (phase === 'final') {
        assert.equal(final.argon_fixture_b, 'B');
        assert.equal(final.argon_fixture_a, 'A');
        for (const device of [a,b]) {
          await device.page.evaluate(() => { setTimeout(() => void argonSync.pull(true),50); });
          await device.page.waitForFunction(() => localStorage.argon_fixture_a === 'A' && localStorage.argon_fixture_b === 'B',
            undefined, { polling:100, timeout:8000 });
        }
        return;
      }
      // A safe conflict deferral preserves A on the server and B locally with user feedback.
      assert.equal(final.argon_fixture_a, 'A');
      if (final.argon_fixture_b !== 'B') {
        assert.ok(await notice.count());
        assert.ok(await b.page.evaluate(() => !!argonSync.state.dirtyAt));
      }
    });
  });
}

export async function applyLimit(env, percent, overflow) {
  const f = family(), capacity = 32000;
  const padKey = overflow ? 'fixture_pad' : 'argon_fixture_pad';
  const pad = 'x'.repeat(capacity * percent / 100);
  const seed = { [padKey]:pad, argon_fixture_old:'old' };
  const { writes } = await f.connect(env, { capacity, seed });
  const remote = { argon_fixture_a:'new', argon_fixture_b:overflow ? 'b'.repeat(capacity) : 'b' };
  Object.assign(f.cloud, await f.encrypt(remote), { rev:2 });
  await env.page.evaluate(() => { setTimeout(() => void argonSync.pull(true),50); });
  await env.page.waitForFunction(() => JSON.parse(localStorage.argon_sync_v1).rev === 2 ||
    !!document.querySelector('[role=status]'), undefined, { polling:100, timeout:8000 });
  await env.page.waitForLoadState('domcontentloaded');
  const actual = await env.page.evaluate(key => ({ old:localStorage.getItem('argon_fixture_old'),
    a:localStorage.getItem('argon_fixture_a'), b:localStorage.getItem('argon_fixture_b'),
    pad:localStorage.getItem(key), rev:JSON.parse(localStorage.argon_sync_v1).rev }), padKey);
  assert.equal(writes.length, 0);
  if (actual.rev === 2) {
    assert.deepEqual(actual,{ old:null, a:'new', b:remote.argon_fixture_b, pad:overflow ? pad : null, rev:2 });
    await delay(2700);
    assert.equal(writes.length,0);
    return;
  }
  assert.ok(await env.page.getByRole('status').filter({ hasText:/실패|공간/ }).count());
  assert.equal(actual.rev, 1);
  assert.equal(actual.pad, pad);
  assert.equal(actual.b, null);
  const partial = actual.old === null && actual.a === 'new';
  if (!partial) assert.deepEqual([actual.old,actual.a],['old',null]);
  // While the failed revision is unresolved, verify that a subsequent local edit cannot replace it.
  await env.page.evaluate(() => localStorage.setItem('argon_fixture_edit','after failure'));
  await delay(3200);
  const baselineOverwrite = writes.length === 2 && writes[0].force === false && writes[0].rev === 1 &&
    writes[1].force === true && writes[1].rev === 2 && f.cloud.rev === 3;
  if (baselineOverwrite && (await f.contents()).argon_fixture_edit === 'after failure')
    throw new KnownSymptom(partial ? 'partial-apply-and-replace' : 'backup-quota-and-replace');
  assert.equal(writes.some(w => w.force), false);
  assert.equal(f.cloud.rev, 2);
  if (partial) throw new KnownSymptom('partial-apply');
}
