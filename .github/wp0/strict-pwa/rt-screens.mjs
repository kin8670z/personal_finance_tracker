import { createHash } from 'node:crypto';
import { assertRejectedUpdate } from '../strict-rt07.mjs';
import assert from 'node:assert/strict';
import { prepareOffline, prepareControlledPage } from './flows.mjs';
import { KnownSymptom } from '../expected.mjs';

export async function screen({ page, errors }, name, dark) {
  assert.equal(await page.evaluate(() => innerWidth), 390);
  const usable = () => page.evaluate(() => [...document.querySelectorAll('button,a,input,select,[role=button]')].some(el => {
    if (el.closest('#sideNav, #sideNavBackdrop, [onclick="openSideNav()"]')) return false;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return !el.disabled && r.width > 0 && r.height > 0 && x > 0 && x < innerWidth && y > 0 && y < innerHeight &&
      el.contains(document.elementFromPoint(x, y));
  }));
  const shellIsClosed = () => page.evaluate(() => {
    const nav = document.getElementById('sideNav'), backdrop = document.getElementById('sideNavBackdrop');
    return nav && backdrop && nav.getBoundingClientRect().right <= 1 &&
      (getComputedStyle(backdrop).pointerEvents === 'none' || getComputedStyle(backdrop).display === 'none' ||
        getComputedStyle(backdrop).visibility === 'hidden');
  });
  if (name === 'serial-webtoon.html') {
    assert.ok(await usable(), 'no reachable editor control in viewport');
    await page.locator('#backLink').waitFor();
    return;
  }
  await page.locator('#sideNav [onclick="closeSideNav()"]').first().waitFor({ state:'attached' });
  const initialClosed = await shellIsClosed();
  const initialUsable = await usable();
  const open = page.locator('[onclick="openSideNav()"]').first();
  const blockedByMenu = !initialClosed && await open.evaluate(button => {
    const r = button.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width/2,r.top + r.height/2);
    return !!hit?.closest('#sideNav,#sideNavBackdrop');
  });
  if (!blockedByMenu) {
    await open.click();
    assert.equal(await page.locator('#sideNav.open').count(),1);
  }
  await page.locator('#sideNav [onclick="closeSideNav()"]').first().click();
  const stays = await page.locator('#sideNav.open').count();
  if ((stays === 1 || blockedByMenu) && errors.length === 1 && errors[0].message === 'closeSideNav is not defined') {
    errors.pop();
    if (blockedByMenu) throw new KnownSymptom('menu-open-at-start-and-close-missing');
    if (initialClosed && initialUsable) throw new KnownSymptom('menu-close-missing');
    throw new Error('unexpected initial menu state');
  }
  assert.equal(stays, 0);
  await page.waitForFunction(() => !document.getElementById('sideNav').getAnimations().some(a => a.playState === 'running'));
  const finallyClosed = await shellIsClosed(), finallyUsable = await usable();
  if (!initialClosed || !finallyClosed) throw new KnownSymptom('menu-obstructs');
  assert.ok(initialUsable && finallyUsable, 'no reachable content control in viewport');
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

export async function themeFromMenu({ page, go, errors }, dark) {
  await go('index.html');
  await page.locator('#sideNav #darkBtn').waitFor({ state:'attached' });
  await page.locator('[onclick="openSideNav()"]').first().click();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')),dark);
  await page.locator('#sideNav #darkBtn').click();
  const changed = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  if (changed === dark && errors.length === 1 && errors[0].message === 'toggleDark is not defined') {
    errors.pop();
    throw new KnownSymptom('shared-theme-action-missing');
  }
  assert.equal(changed,!dark);
  assert.equal(await page.evaluate(() => localStorage.argon_dark_mode),String(!dark));
  assert.match(await page.locator('#darkModeMenuText').textContent(), dark ? /다크 모드/ : /라이트 모드/);
  await page.locator('#sideNav [onclick="closeSideNav()"]').click();
  await page.locator('[onclick="toggleHeaderMenu(event)"]').click();
  assert.ok(await page.locator('#headerDropdownMenu').isVisible());
  await page.locator('[onclick="openSideNav()"]').first().click();
  assert.equal(await page.locator('#headerDropdownMenu').isVisible(),false);
  await page.locator('#sideNav [onclick="closeSideNav()"]').click();
  const history = page.locator('[onclick="toggleHistoryPanel()"]');
  await history.click();
  assert.ok(await page.locator('#historyBody').isVisible());
  await history.click();
  assert.equal(await page.locator('#historyBody').isVisible(),false);
}

export async function fallbackMenu({ page, ctx, go }, failure) {
  if (failure === 'script') await page.route('**/pwa.js', route => route.abort());
  if (failure === 'http') await page.route('**/nav.html', route => route.fulfill({ status:503 }));
  if (failure === 'markup') await page.route('**/nav.html', route => route.fulfill({ status:200, body:'<p>fixture</p>' }));
  if (failure === 'init') await ctx.addInitScript(() => {
    localStorage.setItem('argon_nav_v1', JSON.stringify({ pins:null }));
  });
  await go('lablog.html');
  if (failure !== 'script') {
    await page.getByText('전체 메뉴를 불러오지 못했어요.').waitFor({ state:'attached' });
    assert.equal(await page.locator('#sideNav.open').count(),0);
  }
  const bodyReachable = () => page.locator('main').evaluate(main => [...main.querySelectorAll('button,input')].some(control => {
    if (control.matches('[onclick="openSideNav()"]')) return false;
    const rect = control.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      control.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
  }));
  assert.ok(await bodyReachable());
  if (failure !== 'script') {
    await page.locator('[onclick="openSideNav()"]').click();
    assert.equal(await page.locator('#sideNav.open').count(),1);
    await page.locator('#sideNavBackdrop').click({ position:{ x:380, y:20 } });
    assert.equal(await page.locator('#sideNav.open').count(),0);
    await page.locator('[onclick="openSideNav()"]').click();
  }
  if (failure === 'script') await page.unroute('**/pwa.js');
  const fallback = page.locator('#sharedNav');
  assert.ok(await fallback.getByRole('link', { name:'가계부' }).isVisible());
  await Promise.all([
    page.waitForURL('**/today.html'),
    fallback.getByRole('link', { name:/오늘/ }).click()
  ]);
}

export async function replaceOpenMenu({ page, go }) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/nav.html', async route => {
    await gate;
    await route.continue();
  });
  try {
    await go('lablog.html');
    await page.locator('[onclick="openSideNav()"]').click();
    assert.equal(await page.locator('#sideNav.open').count(),1);
    assert.ok(await page.locator('#sideNav a[href="./today.html"]').isVisible());
    release();
    await page.locator('#sideNav [data-edit]').waitFor();
    assert.equal(await page.locator('#sideNav.open').count(),1);
    assert.equal(await page.locator('#sideNavBackdrop.open').count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#sideNav.open,#sideNavBackdrop.open').count(),0);
  } finally { release(); }
}

export async function offline(env) {
  await prepareOffline(env);
  assert.equal(await env.page.evaluate(async () => !!await caches.match('./bell.html')), false);
  const response = await env.page.goto(new URL('bell.html',env.base).href);
  assert.ok(response?.fromServiceWorker() && [200,503].includes(response.status()));
  const text = await env.page.locator('body').innerText(), title = await env.page.title();
  if (/^든든 · 가계부 v[0-9.]+$/.test(title)) throw new KnownSymptom('offline-other-document');
  assert.match(text, /오프라인|인터넷 연결/);
}

export async function update(environment, env) {
  const { page, ctx, base } = env;
  await prepareControlledPage(env);
  const before = await page.evaluate(async () => {
    const reg=await navigator.serviceWorker.ready;
    window.wp0Incumbent={active:reg.active,controller:navigator.serviceWorker.controller};
    const time=await caches.match(new URL('/today.html',location.href));
    if(!time||!window.wp0Incumbent.active||!window.wp0Incumbent.controller) throw Error('missing incumbent controls');
    const names=await caches.keys();
    const cacheName=names.find(n=>n.startsWith('argon-shell-'));
    if(!cacheName) throw Error('missing incumbent cache');
    const shell=await caches.open(cacheName), today=await shell.match(new URL('/today.html',location.href));
    if(!today) throw Error('missing incumbent shell bytes');
    const sentinel=new URL('/wp0-unchanged-sentinel',location.href), other=await caches.open('wp0-other');
    await other.put(sentinel,new Response('wp0 invariant sentinel bytes'));
    const hash=async r=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
    return {cacheName,todaySha:await hash(today),sentinelSha:await hash(await other.match(sentinel))};
  });
  before.faultHits=environment.failedShellHits();
  environment.setFailedUpdate(true);
  try {
    const observed = await page.evaluate(async cacheName => {
      const reg=await navigator.serviceWorker.ready, old=window.wp0Incumbent;
      const changed = new Promise(resolve => reg.addEventListener('updatefound', () => {
        const worker=reg.installing;
        if(!worker){resolve('missing');return}
        const check=()=>{if(['activated','redundant'].includes(worker.state))resolve(worker.state)};
        worker.addEventListener('statechange',check);check();
      }, {once:true}));
      await reg.update();
      const state=await Promise.race([changed,new Promise(resolve=>setTimeout(()=>resolve('timeout'),10000))]);
      const names=await caches.keys();
      const unchangedCache=names.includes(cacheName)?cacheName:null;
      const hash=async r=>r?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join(''):null;
      return {
        state, sameActiveWorker:reg.active===old.active, sameController:navigator.serviceWorker.controller===old.controller,
        cacheName:unchangedCache,
        cachedTodaySha:await hash(unchangedCache?await (await caches.open(unchangedCache)).match(new URL('/today.html',location.href)):null),
        sentinelSha:await hash(await caches.match(new URL('/wp0-unchanged-sentinel',location.href),{cacheName:'wp0-other'}))
      };
    },before.cacheName);
    await ctx.setOffline(true);
    const offlineResponse=await page.goto(new URL('today.html',base).href);
    assert.ok(offlineResponse,'no offline page response');
    assertRejectedUpdate(before,{
      ...observed,faultHits:environment.failedShellHits(),offlineStatus:offlineResponse.status(),
      offlineFromServiceWorker:offlineResponse.fromServiceWorker(),path:new URL(offlineResponse.url()).pathname,
      offlineTodaySha:createHash('sha256').update(await offlineResponse.body()).digest('hex')
    });
  } finally { environment.setFailedUpdate(false); }
}
