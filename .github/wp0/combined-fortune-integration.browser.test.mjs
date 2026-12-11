import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { start } from './environment.mjs';

const date = '2026-12-09';
const me = { id: 123, name: '합성 본인', birth: '2000-01-01', time: '11:00', me: true, p: { y: 10, m: 20, d: 30, h: null } };
const daily = { id: 't1', mode: 'daily', d: date, createdAt: 1, cards: [{ id: 'M19', rev: 0 }], note: '합성 일기' };
const three = { id: 't2', mode: 'three', d: date, createdAt: 2, cards: [{ id: 'M2', rev: 1 }, { id: 'M19', rev: 0 }, { id: 'w2', rev: 0 }], note: '합성 두 번째 일기' };
const sajuKey = 'argon_saju_v1', tarotKey = 'argon_tarot_v1';
let env;

before(async () => { env = await start(); });
after(async () => { await env?.close(); });

async function seed({ page, go }, { people = [me], journal = [daily, three], fun = false } = {}) {
  await page.clock.install({ time: new Date(2026, 11, 9, 12) });
  await go('nav.html');
  await page.evaluate(({ people, journal, sajuKey, tarotKey, fun }) => {
    localStorage.setItem(sajuKey, JSON.stringify({ people, today: true, cur: people[0]?.id }));
    localStorage.setItem(tarotKey, JSON.stringify({ journal, today: true, deck: 'full' }));
    if (fun) localStorage.setItem('today_tile_f_v1', 'fun');
  }, { people, journal, sajuKey, tarotKey, fun });
}

for (const dark of [false, true]) {
  test(`오늘 요약과 키보드 이동, 기존 두 타일 표시 · 390px ${dark ? '다크' : '라이트'}`, async () => {
    await env.withPage(async context => {
      const { page, go } = context;
      await seed(context);
      await go('today.html');
      const tile = page.locator('#combinedFortuneCard');
      await page.waitForFunction(() => window.DD_NAV_READY);
      assert.equal(await tile.isVisible(), false);
      await page.locator('#tileChips').getByRole('button', { name: /재미/ }).click();
      await tile.waitFor();
      const tarot = page.locator('#tarotCard'), saju = page.locator('#sajuCard');
      await tarot.waitFor();
      await saju.waitFor();
      assert.match(await tarot.textContent(), /태양.*기쁨/);
      assert.match(await saju.textContent(), /★/);
      const order = await page.locator('#tarotCard, #sajuCard, #combinedFortuneCard')
        .evaluateAll(nodes => nodes.map(el => Number(getComputedStyle(el).order)));
      assert.deepEqual(order, [430, 440, 450]);
      assert.match(await tile.textContent(), /같은 방향.*흐름이 한곳으로 모여요.*오늘의 한마디.*가짓수가 적어도 하루는 충분히 알찰 수 있어요\..*해볼 행동.*행운의 아이템/s);
      assert.doesNotMatch(await tile.textContent(), /오락용/);
      assert.deepEqual(await tile.getByRole('list', { name: '오늘의 키워드' }).locator('li').allTextContents(), ['한 가지에 집중', '같은 박자']);
      assert.doesNotMatch(await tile.textContent(), /★|기쁨|성공|활력/);
      assert.equal(await tile.evaluate(el => getComputedStyle(el).gridColumn), '1 / -1');
      assert.doesNotMatch(await tile.textContent(), /합성|2000-01-01|11:00/);
      assert.equal(await tile.getByRole('link').count(), 1);
      const link = tile.getByRole('link', { name: '오늘의 종합운세 자세히' });
      assert.equal(await link.textContent(), '자세히 →');
      for (const neighbor of [tarot, saju]) {
        assert.equal(await neighbor.locator('.tile-head a').getAttribute('class'), await link.getAttribute('class'));
      }
      assert.equal(await link.getAttribute('href'), './saju.html#combinedFortune');
      assert.ok((await link.boundingBox()).height >= 44);
      assert.equal(await tile.evaluate(el => el.scrollWidth <= el.clientWidth), true);
      await saju.getByRole('link').last().focus();
      await page.keyboard.press('Tab');
      assert.equal(await link.evaluate(el => document.activeElement === el), true);
      assert.equal(await link.evaluate(el => el.matches(':focus-visible')), true);
      if (process.env.FORTUNE_SCREENSHOT_DIR) {
        await tile.screenshot({ path: join(process.env.FORTUNE_SCREENSHOT_DIR, `today-fortune-${dark ? 'dark' : 'light'}.png`) });
      }
      await link.press('Enter');
      await page.locator('#fortuneResult').waitFor();
      assert.match(await page.locator('#fortuneResult').textContent(), /태양.*정방향/);
      await page.waitForFunction(() => document.activeElement === document.querySelector('#combinedFortune > summary'));
    }, { dark });
  });
}

test('사주·타로 숨김 토글이 각각 종합운세를 숨기고 반대쪽 기존 타일은 보존한다', async () => {
  await env.withPage(async context => {
    const { ctx, page, go, base } = context;
    await seed(context, { fun: true });
    await go('today.html');
    const tile = page.locator('#combinedFortuneCard');
    await tile.waitFor();
    const settings = await ctx.newPage();
    for (const [path, toggle, hiddenTile, visibleTile] of [
      ['saju.html', '#todayOn', '#sajuCard', '#tarotCard'],
      ['tarot.html', '#optToday', '#tarotCard', '#sajuCard']
    ]) {
      await settings.goto(base + path);
      await settings.locator(toggle).uncheck();
      await tile.waitFor({ state: 'hidden' });
      assert.equal(await tile.getByRole('link', { includeHidden: true }).count(), 0);
      await go('today.html');
      await page.locator(visibleTile).waitFor();
      assert.equal(await page.locator(hiddenTile).isVisible(), false);
      assert.equal(await tile.isVisible(), false);
      await settings.locator(toggle).check();
      await tile.waitFor();
    }
    await settings.close();
  });
});

test('본인 프로필 부재, 지난 카드만 있음, 당일 선택만 가능을 각각 안내한다', async () => {
  for (const fixture of [
    { people: [{ ...me, me: false }], notice: /‘나’로 지정/, state: 'profile' },
    { journal: [{ ...daily, d: '2026-12-08' }], notice: /오늘 저장한 타로 카드가 없어요/, state: 'empty' },
    { journal: [three], notice: /한 장을 골라 주세요/, state: 'choice' }
  ]) {
    await env.withPage(async context => {
      await seed(context, { ...fixture, fun: true });
      await context.go('today.html');
      const tile = context.page.locator('#combinedFortuneCard');
      await tile.waitFor();
      assert.match(await tile.textContent(), fixture.notice);
      const link = tile.getByRole('link', { name: '오늘의 종합운세 자세히' });
      assert.equal(await tile.getByRole('link').count(), 1);
      assert.equal(await link.textContent(), '자세히 →');
      assert.equal(await link.getAttribute('href'), './saju.html#combinedFortune');
      await link.press('Enter');
      await context.page.waitForURL('**/saju.html#combinedFortune');
      await context.page.locator('#fortuneStatus').waitFor();
      if (fixture.state === 'empty') {
        await context.page.getByRole('link', { name: '오늘의 타로 뽑기' }).press('Enter');
        await context.page.waitForURL('**/tarot.html?daily=1');
      }
    });
  }
});

async function tarotSnapshot(page) {
  const reading = page.locator('#reading');
  await reading.waitFor();
  const dailyResult = await reading.innerHTML();
  const journal = page.locator('#journal');
  const toggles = journal.locator('button');
  const inline = await toggles.first().getAttribute('aria-controls') !== null;
  const link = './saju.html#combinedFortune';
  const journalDetails = [];
  if (inline) {
    const [firstId, secondId] = await Promise.all([0, 1].map(index => toggles.nth(index).getAttribute('aria-controls')));
    const first = page.locator('#' + firstId), second = page.locator('#' + secondId);
    await toggles.first().press('Enter');
    await toggles.nth(1).press('Space');
    assert.equal(await first.isVisible(), true);
    assert.equal(await second.isVisible(), true);
    assert.match(await first.textContent(), /여사제.*역방향.*태양.*정방향.*합성 두 번째 일기/s);
    assert.match(await second.textContent(), /태양.*정방향.*합성 일기/s);
    journalDetails.push(await first.innerHTML(), await second.innerHTML());
    await toggles.first().press('Enter');
    assert.equal(await first.isVisible(), false);
    assert.equal(await second.isVisible(), true);
  } else {
    const detail = page.locator('#journalDetail');
    await toggles.first().click();
    assert.match(await detail.textContent(), /여사제.*역방향.*태양.*합성 두 번째 일기/s);
    journalDetails.push(await detail.innerHTML());
    await toggles.nth(1).click();
    assert.match(await detail.textContent(), /태양.*합성 일기/s);
    assert.doesNotMatch(await detail.textContent(), /여사제/);
    journalDetails.push(await detail.innerHTML());
  }
  assert.equal(await page.locator(`#journal a[href="${link}"], #journalDetail a[href="${link}"]`).count(), 0);

  // 완료 상태에 합성 3장 기록을 넣어 실제 결과 렌더러의 두 번째 분기를 확인한다.
  await page.evaluate(id => { mode = 'three'; phase = 'done'; viewEntry = id; render(); }, three.id);
  const threeResult = await reading.innerHTML();
  assert.match(threeResult, /여사제/);
  assert.match(threeResult, /역방향/);
  assert.match(threeResult, /태양/);
  return { inline, dailyResult, journalDetails, threeResult };
}

for (const dark of [false, true]) {
  test(`타로 개별 결과 링크와 일기 분리, 기존 한 장·세 장 결과와 기록 표시 보존 · ${dark ? '다크' : '라이트'}`, async () => {
    await env.withPage(async context => {
      const { page, go } = context;
      await seed(context);
      let baseline;
      if (process.env.FORTUNE_TAROT_BASELINE) {
        const body = (await readFile(process.env.FORTUNE_TAROT_BASELINE, 'utf8'))
          .replace('<script src="https://cdn.tailwindcss.com"></script>', '<link rel="stylesheet" href="/wp0.css">');
        await page.route('**/tarot.html?baseline=1', route => route.fulfill({ status: 200, contentType: 'text/html', body }));
        await go('tarot.html?baseline=1');
        assert.equal(await page.getByRole('link', { name: '오늘의 종합운세 보기' }).count(),
          process.env.FORTUNE_TAROT_BASELINE_WITH_LINK ? 1 : 0);
        baseline = await tarotSnapshot(page);
      }
      await go('tarot.html');
      const link = page.locator('#table').getByRole('link', { name: '오늘의 종합운세 보기' });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), './saju.html#combinedFortune');
      assert.ok((await link.boundingBox()).height >= 44);
      if (process.env.FORTUNE_SCREENSHOT_DIR) {
        await page.locator('#table').screenshot({ path: join(process.env.FORTUNE_SCREENSHOT_DIR, `tarot-fortune-${dark ? 'dark' : 'light'}.png`) });
      }
      const current = await tarotSnapshot(page);
      if (baseline) assert.deepEqual(current, baseline);
      if (process.env.FORTUNE_TAROT_VARIANT) assert.equal(current.inline, process.env.FORTUNE_TAROT_VARIANT === 'with-477');
      await link.focus();
      await link.press('Enter');
      await page.locator('#fortuneResult').waitFor();
      assert.match(await page.locator('#fortuneResult').textContent(), /태양.*정방향/);
    }, { dark });
  });
}
