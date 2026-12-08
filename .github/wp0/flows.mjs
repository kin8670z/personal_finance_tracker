import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { KnownSymptom } from './expected.mjs';

async function pinDiary(page) {
  await page.locator('[aria-label="메뉴 열기"]').first().click();
  await page.locator('#sideNav [data-edit]').click();
  await page.locator('#sideNav a[href="./diary.html"] [data-act="pin"]').first().click();
  await page.locator('#sideNav [data-edit]').click();
  assert.equal(await page.locator('.nav-fav a[href="./diary.html"]').count(), 1);
}

export async function prepareOffline({ page, go, ctx }) {
  await go('today.html');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.ok(await page.evaluate(async () => !!await caches.match('./today.html')));
  await ctx.setOffline(true);
}

export const flows = {
  async 'AUX-03'({ go, page }, dark) {
    await go('today.html');
    const metrics = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.className = 'hidden';
      document.body.append(probe);
      const hidden = getComputedStyle(probe).display;
      probe.remove();
      return { hidden, dark: document.documentElement.classList.contains('dark'), width: innerWidth,
        overflow: document.documentElement.scrollWidth - innerWidth };
    });
    assert.equal(metrics.hidden, 'none');
    assert.equal(metrics.dark, dark);
    assert.equal(metrics.width, 390);
    assert.ok(metrics.overflow <= 2);
  },
  async 'AUX-04'({ page, go }) {
    await page.route('**/nav.html', async route => { await delay(1200); await route.continue(); });
    await go('today.html');
    await page.locator('#sideNav [data-edit]').waitFor({ state: 'attached' });
    await page.locator('[aria-label="메뉴 열기"]').first().click();
    await page.locator('#sideNav.open [data-edit]').waitFor();
  },
  async 'AUX-05'({ page, go }) {
    await go('today.html');
    await page.locator('#menuQ').fill('레시피');
    await page.locator('#menuJump a[href="./recipes.html"]').first().waitFor();
  },
  async 'AUX-06'({ page, go }) {
    await go('today.html');
    await pinDiary(page);
    await page.reload();
    await page.locator('.nav-fav a[href="./diary.html"]').waitFor({ state: 'attached' });
  },
  async 'AUX-07'({ page, go }) {
    await go('today.html');
    const shortcut = page.locator('#quickIcons a[href="./diary.html"]');
    await page.locator('#quickIcons a').first().waitFor();
    await pinDiary(page);
    await delay(400);
    if (!await shortcut.count()) {
      await page.reload();
      await shortcut.waitFor({ state: 'attached' });
      throw new KnownSymptom('shortcut-after-pin');
    }
  },
  async 'AUX-08'({ page, go }) {
    await go('search.html');
    await page.evaluate(() => localStorage.setItem('argon_tx_v3', JSON.stringify([{ merchant: '합성상점', amount: 9000 }])));
    await page.locator('#q').fill('합성상점');
    await page.locator('#q').press('Enter');
    await page.locator('#out').getByText('합성상점', { exact: true }).first().waitFor();
    assert.match(await page.locator('#out').innerText(), /9,000원/);
  },
  async 'AUX-09'({ page, go }) {
    await go('recipes.html');
    await page.locator('#tabs').getByText('우리 집', { exact: false }).click();
    await page.locator('[onclick="openMine()"]').click();
    await page.locator('#mName').fill('합성 레시피');
    await page.locator('#mSave').click();
    await page.reload();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('argon_recipes_v1')).mine[0].name), '합성 레시피');
  },
  async 'AUX-10'({ page, go }) {
    await go('recipes.html');
    const tab = page.locator('#tabs').getByText('우리 집', { exact: false });
    await tab.focus();
    await tab.press('Enter');
    if (await page.locator('#mineSec').isVisible()) return;
    await tab.press('Space');
    assert.equal(await page.locator('#mineSec').isVisible(), false);
    await tab.click();
    await page.locator('#mineSec').waitFor();
    throw new KnownSymptom('keyboard-tab-stays');
  },
  async 'AUX-11'({ page, go, errors }) {
    await go('recipes.html');
    await page.waitForFunction(() => Array.isArray(all) && all.some(item => item.id === '100'));
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/recipe?op=get*', async route => { await gate; await route.fulfill({ json: {} }); });
    const started = page.waitForRequest('**/api/recipe?op=get*');
    await page.evaluate(() => { window.wp0Detail = openDetail('100').then(() => null, e => e.message); });
    try { await started; await page.evaluate(() => closeDetail()); } finally { release(); }
    const message = await page.evaluate(() => window.wp0Detail);
    assert.equal(errors.length, 0);
    if (message === "Cannot set properties of null (setting 'loading')") throw new KnownSymptom('closed-detail-loading');
    assert.equal(message, null);
  },
  async 'AUX-12'(env) {
    await prepareOffline(env);
    await env.page.reload();
    await env.page.locator('#menuQ').waitFor();
    assert.match(await env.page.title(), /오늘/);
  },
  async 'AUX-13'(env) {
    await prepareOffline(env);
    await env.go('bell.html');
    const title = await env.page.title();
    if (/^든든 · 가계부 v[0-9.]+$/.test(title) && await env.page.locator('#menuQ').count() === 0) throw new KnownSymptom('offline-other-document');
    assert.match(title, /오프라인|벨|호출|종|알림/);
  },
  async 'AUX-14'() {
    const child = spawnSync(process.execPath, [fileURLToPath(new URL('./sync-test.mjs', import.meta.url))], { stdio: 'ignore', timeout: 10000 });
    if (child.status === 17) throw new KnownSymptom('concurrent-revision');
    assert.equal(child.status, 0);
  },
  async 'AUX-15'({ page, go }) {
    await go('backup.html');
    await page.evaluate(async () => { pending = { ls: { argon_fixture: '1' }, hood: [{}] }; await applyRestore(); });
    assert.equal(await page.evaluate(() => localStorage.getItem('argon_fixture')), '1');
    const result = await page.locator('#restore').innerText();
    if (result.includes('1개 항목 되살렸어요') && !result.includes('실패')) throw new KnownSymptom('partial-restore-count');
    assert.match(result, /실패/);
  }
};
