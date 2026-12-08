import assert from 'node:assert/strict';
import { prepareOffline } from './flows.mjs';
import { KnownSymptom } from './expected.mjs';

export async function screen({ page, errors }, name, dark) {
  assert.equal(await page.evaluate(() => innerWidth), 390);
  const usable = await page.evaluate(() => [...document.querySelectorAll('button,a,input,select,[role=button]')].some(el => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return !el.disabled && r.width > 0 && r.height > 0 && x > 0 && x < innerWidth && y > 0 && y < innerHeight &&
      el.contains(document.elementFromPoint(x, y));
  }));
  assert.ok(usable, 'no reachable control in viewport');
  if (name === 'serial-webtoon.html') {
    await page.locator('#backLink').waitFor();
    return; // Standalone editor has a back link instead of a side menu.
  }
  await page.locator('#sideNav').waitFor({ state:'attached' });
  const open = page.locator('[onclick="openSideNav()"]');
  assert.ok(await open.count());
  await open.first().dispatchEvent('click');
  assert.equal(await page.locator('#sideNav.open').count(), 1);
  await page.locator('#sideNav [onclick="closeSideNav()"]').first().dispatchEvent('click');
  const stays = await page.locator('#sideNav.open').count();
  if (stays === 1 && errors.length === 1 && errors[0].message === 'closeSideNav is not defined') {
    errors.pop();
    throw new KnownSymptom('menu-close-missing');
  }
  assert.equal(stays, 0);
  if (name === 'index.html') {
    const themes = await page.evaluate(() => {
      const read = () => document.documentElement.classList.contains('dark');
      const first = read();
      toggleDarkMode();
      const second = read();
      toggleDarkMode();
      toggleHistoryPanel(true);
      const expanded = !document.querySelector('#historyBody').classList.contains('hidden');
      toggleHistoryPanel(false);
      return [first, second, read(), expanded, document.querySelector('#historyBody').classList.contains('hidden')];
    });
    assert.deepEqual(themes, [dark, !dark, dark, true, true]);
  }
}

export async function offline(env) {
  await prepareOffline(env);
  assert.equal(await env.page.evaluate(async () => !!await caches.match('./bell.html')), false);
  const response = await env.page.goto(new URL('bell.html',env.base).href);
  assert.ok([200,503].includes(response?.status()));
  const text = await env.page.locator('body').innerText(), title = await env.page.title();
  if (/^든든 · 가계부 v[0-9.]+$/.test(title)) throw new KnownSymptom('offline-other-document');
  assert.match(text, /오프라인|인터넷 연결/);
}

export async function update(environment, env) {
  const { page, go, ctx } = env;
  await go('today.html');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const old = await page.evaluate(async () => {
    const name = (await caches.keys()).find(k => k.startsWith('argon-shell-'));
    if (!await (await caches.open(name)).match('./today.html')) throw Error('no baseline');
    await (await caches.open('wp0-other')).put('./marker', new Response('keep'));
    return name;
  });
  environment.setFailedUpdate(true);
  try {
    const state = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const changed = new Promise(resolve => reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => {
          if (['activated','redundant'].includes(w.state)) resolve(w.state);
        });
      }, { once:true }));
      await reg.update();
      return Promise.race([changed, new Promise(resolve => setTimeout(() => resolve('timeout'), 10000))]);
    });
    assert.ok(['activated','redundant'].includes(state));
    const keys = await page.evaluate(() => caches.keys());
    await ctx.setOffline(true);
    let available = false;
    try { const response = await page.reload(); available = response?.ok() && !!await page.locator('#menuQ').count(); }
    catch (error) { if (!/ERR_(FAILED|INTERNET_DISCONNECTED)/.test(error.message)) throw error; }
    if (state === 'activated' && !keys.includes(old) && !keys.includes('wp0-other') && !available)
      throw new KnownSymptom('old-caches-removed');
    assert.ok(keys.includes(old) && keys.includes('wp0-other') && available);
  } finally { environment.setFailedUpdate(false); }
}
