import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { join } from 'node:path';
import { start } from './environment.mjs';

const sajuKey = 'argon_saju_v1', tarotKey = 'argon_tarot_v1';
const me = { id: 123, name: '합성 본인', birth: '2000-01-01', time: '11:00', me: true, p: { y: 10, m: 20, d: 30, h: null } };
const family = { ...me, id: 456, name: '합성 가족', me: false };
const draw = { id: 't1', mode: 'daily', d: '2026-12-09', cards: [{ id: 'M19', rev: 0 }] };
const alternate = { id: 't2', mode: 'ask', d: draw.d, q: '합성 타로 질문', note: '합성 타로 일기', cards: [{ id: 'M2', rev: 1 }] };
let env;

before(async () => { env = await start(); });
after(async () => { await env?.close(); });

async function seed({ ctx, page }, { people = [me, family], journal = [alternate, draw] } = {}) {
  await page.clock.install({ time: new Date(2026, 11, 9, 23, 57) });
  await ctx.addInitScript(({ people, journal, sajuKey, tarotKey }) => {
    if (location.pathname !== '/saju.html') return;
    localStorage.setItem(sajuKey, JSON.stringify({ people, today: false, cur: people.at(-1)?.id }));
    localStorage.setItem(tarotKey, JSON.stringify({ journal, today: false }));
    window.testStorageWrites = [];
    for (const key of ['setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[key];
      Storage.prototype[key] = function (...args) {
        window.testStorageWrites.push(key);
        return original.apply(this, args);
      };
    }
  }, { people, journal, sajuKey, tarotKey });
}

for (const dark of [false, true]) {
  test(`390px ${dark ? '다크' : '라이트'}에서 기존 사주와 본인 종합운세가 독립적으로 표시된다`, async () => {
    await env.withPage(async context => {
      const { page, go } = context;
      await seed(context);
      await page.emulateMedia({ reducedMotion: dark ? 'reduce' : 'no-preference' });
      await go('saju.html');
      await page.waitForFunction(() => window.DD_NAV_READY);
      const initialWrites = await page.evaluate(() => window.testStorageWrites);
      const section = page.locator('#combinedFortune');
      const result = page.locator('#fortuneResult');
      const saju = page.locator('#daily');
      const before = await saju.textContent();
      assert.match(await page.locator('#dTitle').textContent(), /합성 가족/);
      await section.locator(':scope > summary').click();
      await result.waitFor();
      assert.doesNotMatch(await section.textContent(), /오락용/);
      assert.match(await result.textContent(), /태양.*정방향/);
      assert.doesNotMatch(await section.textContent(), /합성 본인|합성 가족|2000-01-01|11:00|합성 타로 질문|합성 타로 일기/);
      assert.equal(await result.evaluate(node => getComputedStyle(node.parentElement).animationName), dark ? 'none' : 'fortune-reveal');
      const measurements = await result.evaluate(node => {
        const luminance = color => {
          const rgb = color.match(/\d+/g).slice(0, 3).map(x => Number(x) / 255);
          const linear = rgb.map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
          return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
        };
        function background(el) {
          if (!el) return [255, 255, 255];
          const [r, g, b, alpha = 1] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number);
          if (alpha === 1) return [r, g, b];
          return background(el.parentElement).map((parent, i) => parent * (1 - alpha) + [r, g, b][i] * alpha);
        }
        const contrast = [...node.querySelectorAll('p, dt, dd')].filter(text => text.checkVisibility()).map(text => {
          const foreground = luminance(getComputedStyle(text).color);
          const backdrop = luminance('rgb(' + background(text).map(Math.round).join(',') + ')');
          return (Math.max(foreground, backdrop) + .05) / (Math.min(foreground, backdrop) + .05);
        });
        return { overflow: document.documentElement.scrollWidth - innerWidth, contrast: Math.min(...contrast) };
      });
      assert.equal(measurements.overflow, 0);
      assert.ok(measurements.contrast >= 2.6, `최저 대비 ${measurements.contrast}`);
      if (process.env.FORTUNE_SCREENSHOT_DIR) {
        await section.screenshot({ path: join(process.env.FORTUNE_SCREENSHOT_DIR, `fortune-${dark ? 'dark' : 'light'}.png`) });
      }

      const defaultResult = await result.textContent();
      const choice = page.locator('#fortuneCard');
      await page.getByText('카드 바꾸기', { exact: true }).press('Enter');
      await choice.selectOption({ label: '질문하고 뽑기 · 여사제 · 역방향' });
      assert.match(await result.textContent(), /여사제.*역방향/);
      await choice.selectOption({ label: '오늘의 한 장 · 태양 · 정방향' });
      assert.equal(await result.textContent(), defaultResult);
      assert.equal(await saju.textContent(), before);
      assert.deepEqual(await page.evaluate(() => window.testStorageWrites), initialWrites);
    }, { dark });
  });
}

test('본인 프로필이나 당일 카드가 없으면 기존 링크로 안내한다', async () => {
  for (const people of [[family], [me]]) {
    await env.withPage(async context => {
      await seed(context, { people, journal: [{ ...draw, d: '2026-12-08' }] });
      await context.go('saju.html');
      const { page } = context;
      await page.locator('#combinedFortune > summary').click();
      await page.locator('#fortuneStatus').waitFor();
      assert.match(await page.locator('#fortuneStatus').textContent(), people[0].me ? /오늘 저장한 카드가 없어요/ : /‘나’로 지정/);
      assert.equal(await page.locator('#fortuneResult').isVisible(), false);
      assert.equal(await page.locator('#fortuneTarotLink').getAttribute('href'), './tarot.html?daily=1');
      assert.equal(await page.locator('#fortuneTarotLink').isVisible(), true);
    });
  }
});

test('다른 탭에서 지운 카드와 자정에 만료된 카드는 다시 선택한다', async () => {
  await env.withPage(async context => {
    const { ctx, page, base, go } = context;
    await seed(context);
    await go('saju.html');
    await page.waitForFunction(() => window.DD_NAV_READY);
    const initialWrites = await page.evaluate(() => window.testStorageWrites);
    const choice = page.locator('#fortuneCard');
    const status = page.locator('#fortuneStatus');
    const result = page.locator('#fortuneResult');
    await page.locator('#combinedFortune > summary').click();
    await page.getByText('카드 바꾸기', { exact: true }).click();
    await choice.selectOption('0');

    const second = await ctx.newPage();
    await second.goto(base + 'nav.html');
    const nextDraw = { ...draw, id: 't3', d: '2026-12-10' };
    await second.evaluate(({ tarotKey, journal }) => localStorage.setItem(tarotKey, JSON.stringify({ journal })),
      { tarotKey, journal: [nextDraw, draw] });

    await status.waitFor();
    assert.match(await status.textContent(), /삭제됐어요/);
    assert.equal(await page.locator('#fortuneTheme').isVisible(), false);
    await page.getByRole('button', { name: '이 카드로 종합운세 보기' }).click();
    await result.waitFor();
    await page.clock.fastForward(185_000);
    await status.waitFor();
    assert.match(await status.textContent(), /만료되었거나/);
    assert.equal(await page.locator('#fortuneTheme').isVisible(), false);
    await page.getByRole('button', { name: '이 카드로 종합운세 보기' }).click();
    await result.waitFor();
    assert.match(await result.textContent(), /태양/);
    assert.deepEqual(await page.evaluate(() => window.testStorageWrites), initialWrites);
    await second.close();
  });
});
