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
    const calls = [];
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
      if (!b.force && b.baseRev !== cloud.rev) return route.fulfill({ status: 409, json: { rev: cloud.rev } });
      Object.assign(cloud, b.blob, { rev: cloud.rev + 1, updatedAt: new Date().toISOString() });
      return route.fulfill({ json: { rev: cloud.rev, updatedAt: cloud.updatedAt } });
    });
    await go('today.html');
    await page.waitForFunction(() => !!window.argonSync && !!document.querySelector('#sideNav [data-edit]'));
    await delay(200);
    return calls;
  }
  return { cloud, encrypt, contents, connect };
}

export async function startup(env, resource, ms) {
  const calls = await family().connect(env, { resource, ms });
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
        if (phase === 'final') throw new KnownSymptom('snapshot-replaced');
        return;
      }
      if (phase === 'final') {
        assert.equal(final.argon_fixture_b, 'B');
        assert.equal(final.argon_fixture_a, 'A');
        for (const device of [a,b]) {
          await device.page.evaluate(() => { void argonSync.pull(true); });
          await device.page.waitForFunction(() => localStorage.argon_fixture_a === 'A' && localStorage.argon_fixture_b === 'B');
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
  const seed = { fixture_pad: 'x'.repeat(capacity * percent / 100), argon_fixture_old: 'old' };
  const calls = await f.connect(env, { capacity, seed });
  const remote = { argon_fixture_a: 'new', argon_fixture_b: overflow ? 'b'.repeat(capacity) : 'b' };
  Object.assign(f.cloud, await f.encrypt(remote), { rev: 2 });
  await env.page.evaluate(() => { void argonSync.pull(true); });
  await delay(2700); // Include the normal automatic push interval and any success reload.
  if (!overflow) await env.page.waitForFunction(() => JSON.parse(localStorage.argon_sync_v1).rev === 2);
  else await env.page.waitForFunction(() => !!document.querySelector('[role=status]') || !!localStorage.argon_fixture_b);
  const actual = await env.page.evaluate(() => ({ old: localStorage.getItem('argon_fixture_old'),
    a: localStorage.getItem('argon_fixture_a'), b: localStorage.getItem('argon_fixture_b'), rev: argonSync.state.rev }));
  assert.equal(calls.includes('push'), false);
  if (actual.rev === 2) return assert.deepEqual(actual, { old: null, a: 'new', b: remote.argon_fixture_b, rev: 2 });
  assert.ok(overflow);
  assert.ok(await env.page.getByRole('status').filter({ hasText: /실패|공간/ }).count());
  if (actual.old === null && actual.a === 'new' && actual.b === null && actual.rev === 1) throw new KnownSymptom('partial-apply');
  assert.deepEqual(actual, { old: 'old', a: null, b: null, rev: 1 });
}
