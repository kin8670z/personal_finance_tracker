import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { join } from 'node:path';
import { start } from './environment.mjs';

const date = '2026-12-09';
const me = { id: 123, name: '합성 본인', birth: '2000-01-01', time: '11:00', me: true, p: { y: 10, m: 20, d: 30, h: null } };
const daily = { id: 'daily-fixture', mode: 'daily', d: date, cards: [{ id: 'M19', rev: 0 }] };
const minor = { id: 'minor-fixture', mode: 'ask', d: date, q: '합성 질문', note: '합성 메모', cards: [{ id: 'w2', rev: 1 }] };
let env;

before(async () => { env = await start(); });
after(async () => { await env?.close(); });

async function seed({ page, go, ctx }, journal = [daily, minor]) {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12));
  await go('nav.html');
  await page.evaluate(({ me, journal }) => {
    localStorage.setItem('argon_saju_v1', JSON.stringify({ people: [me], cur: me.id }));
    localStorage.setItem('argon_tarot_v1', JSON.stringify({ journal, deck: 'full' }));
  }, { me, journal });
  await ctx.addInitScript(() => {
    window.fortuneRecordWrites = [];
    for (const operation of ['setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[operation];
      Storage.prototype[operation] = function (key, ...args) {
        if (operation === 'clear' || ['argon_saju_v1', 'argon_tarot_v1'].includes(key)) {
          window.fortuneRecordWrites.push([operation, key]);
        }
        return original.call(this, key, ...args);
      };
    }
  });
}

async function checkLayout(region, zoom = 1, dark = false) {
  const measured = await region.evaluate((root, { zoom, dark }) => {
    const rgba = css => css.match(/[\d.]+/g).map(Number);
    const luminance = channels => {
      const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
      return channels.reduce((sum, value, i) => sum + linear(value / 255) * [.2126, .7152, .0722][i], 0);
    };
    const isNearWhite = css => {
      if (!css || css === 'none') return false;
      const [r, g, b, alpha = 1] = rgba(css);
      return alpha >= 0.5 && r > 210 && g > 210 && b > 210;
    };
    function background(el) {
      if (!el) return [255, 255, 255];
      const [r, g, b, alpha = 1] = rgba(getComputedStyle(el).backgroundColor);
      if (alpha === 1) return [r, g, b];
      return background(el.parentElement).map((base, i) => [r, g, b][i] * alpha + base * (1 - alpha));
    }
    const rect = root.getBoundingClientRect();
    const lowContrast = [], smallTargets = [], overflow = [], whiteBorders = [];
    for (const el of root.querySelectorAll('h1, h2, h3, h4, p, li, dt, dd, a, button, select, summary')) {
      const bounds = el.getBoundingClientRect();
      if (!el.checkVisibility() || !bounds.width || !bounds.height) continue;
      const label = el.textContent.trim().slice(0, 50);
      if (bounds.left < rect.left - 1 || bounds.right > rect.right + 1 || el.scrollWidth > el.clientWidth + 1) overflow.push(label);
      if (el.matches('a, button, select, summary') && Math.min(bounds.width, bounds.height) < 44 * zoom - 0.5) smallTargets.push(label);
      const bg = luminance(background(el));
      const fg = luminance(rgba(getComputedStyle(el).color).slice(0, 3));
      const ratio = (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05);
      if (ratio < 4.5) lowContrast.push([label, ratio.toFixed(2)]);
    }
    if (dark) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (!el.checkVisibility()) continue;
        const style = getComputedStyle(el);
        for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
          if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && isNearWhite(style[`border${side}Color`])) {
            whiteBorders.push([el.tagName, el.className.toString().slice(0, 40), `border${side}`, style[`border${side}Color`]]);
            break;
          }
        }
        if (parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== 'none' && isNearWhite(style.outlineColor)) {
          whiteBorders.push([el.tagName, el.className.toString().slice(0, 40), 'outline', style.outlineColor]);
        }
      }
    }
    return { lowContrast, smallTargets, overflow, whiteBorders, fitsViewport: rect.left >= 0 && rect.right <= innerWidth + 1 };
  }, { zoom, dark });
  assert.deepEqual(measured, { lowContrast: [], smallTargets: [], overflow: [], whiteBorders: [], fitsViewport: true });
}

for (const dark of [false, true]) {
  for (const width of [320, 360, 390, 430]) {
    test(`${width}px ${dark ? '다크' : '라이트'}에서 재미 탭부터 카드 상세까지 100%·200% 표시 확인`, async () => {
      await env.withPage(async context => {
        const { page, go } = context;
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await seed(context);
        await go('today.html');
        await page.locator('#tileChips').getByRole('button', { name: /재미/ }).click();
        const tile = page.locator('#combinedFortuneCard');
        await tile.waitFor();
        assert.doesNotMatch(await tile.textContent(), /오락용/);
        if ((width === 320 || width === 390) && process.env.FORTUNE_SCREENSHOT_DIR) {
          await tile.screenshot({ path: join(process.env.FORTUNE_SCREENSHOT_DIR, `today-${width}-${dark ? 'dark' : 'light'}.png`) });
        }
        for (const zoom of [1, 2]) {
          await page.evaluate(value => { document.documentElement.style.zoom = value; }, zoom);
          await checkLayout(tile, zoom, dark);
        }
        await tile.getByRole('link', { name: '오늘의 종합운세 자세히' }).press('Enter');
        const fortune = page.locator('#combinedFortune');
        const result = page.locator('#fortuneResult');
        await result.waitFor();
        assert.doesNotMatch(await fortune.textContent(), /오락용/);
        assert.equal(await fortune.locator('.fortune-reveal').evaluate(el => getComputedStyle(el).animationName), 'none');
        assert.deepEqual(await result.locator('h3').allTextContents(), [
          '✨ 오늘의 테마', '💬 오늘의 한마디', '🧭 분야별 종합운세', '✅ 추천 행동과 주의',
          '🍀 행운 정보', '🔮 함께 볼 타로', '🪄 종합운세 추가 해석'
        ]);
        assert.deepEqual((await result.locator('dt').allTextContents()).slice(0, 4), ['💼 업무', '💰 금전', '💬 관계', '🍀 컨디션']);
        assert.deepEqual(await result.locator('h4').allTextContents(), ['🀄 사주 메시지', '🔮 타로 메시지', '🔗 두 결과의 접점', '🪄 종합 해석']);
        const original = await page.evaluate(({ date, me }) =>
          DDCombinedFortune.combine(date, me.id, DDSaju.daily(me, date), { id: 'M19', rev: false }, DDTarot.daily('M19', false)), { date, me });
        const luck = result.locator('.fortune-lucky');
        assert.deepEqual(await luck.locator('dd').allTextContents(), [original.color, String(original.number), original.item]);
        assert.equal(await luck.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 3);
        const reason = await page.evaluate(({ date, me }) =>
          DDCombinedFortune.combine(date, me.id, DDSaju.daily(me, date), { id: 'M19', rev: false }, DDTarot.daily('M19', false)).reason, { date, me });
        assert.ok((await result.textContent()).includes(reason.replace('(정방향, 기쁨)', '(정방향)')));
        assert.equal(await result.locator('#fortuneCardPreview .rounded-full').textContent(), '기쁨');
        assert.match(await result.locator('#fortuneCardPreview').innerText(), /기본 의미 성공·활력/);
        assert.equal(await result.getByRole('heading', { name: /타로 메시지/ }).locator('..').locator('p').textContent(), '성과가 빛나요');
        const picker = page.locator('#fortunePicker');
        const accordion = result.locator('.fortune-tarot-details');
        const summary = accordion.locator('summary');
        assert.equal(await picker.getAttribute('open'), null);
        assert.equal(await accordion.getAttribute('open'), null);
        await summary.press('Enter');
        assert.equal(await accordion.evaluate(el => el.open), true);
        assert.equal(await summary.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);
        assert.match(await accordion.innerText(), /정방향 · 선택한 방향.*기쁨/s);
        if ((width === 320 || width === 390) && process.env.FORTUNE_SCREENSHOT_DIR) {
          const name = width === 390 ? `saju-ux-${dark ? 'dark' : 'light'}.png` : `saju-320-${dark ? 'dark' : 'light'}.png`;
          await fortune.screenshot({ path: join(process.env.FORTUNE_SCREENSHOT_DIR, name) });
        }

        await picker.locator('summary').press('Enter');
        await page.keyboard.press('Tab');
        const choice = picker.locator('select');
        assert.equal(await choice.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);
        await choice.selectOption({ label: '질문하고 뽑기 · 완드 3 · 역방향' });
        assert.equal(await choice.evaluate(el => el === document.activeElement), true);
        assert.match(await result.locator('#fortuneCardPreview').textContent(), /완드 3 · 역방향.*지연/s);
        assert.equal(await result.locator('svg').count(), 1);
        assert.equal(await result.locator('.fortune-card-art').evaluate(el => getComputedStyle(el).transform), 'matrix(-1, 0, 0, -1, 0, 0)');
        assert.equal(await accordion.getAttribute('open'), null);
        assert.doesNotMatch(await accordion.textContent(), /태양|기쁨/);
        const currentUrl = page.url();
        await summary.press('Space');
        assert.equal(await accordion.evaluate(el => el.open), true);
        assert.match(await accordion.innerText(), /역방향 · 선택한 방향.*지연/s);
        for (const zoom of [1, 2]) {
          await page.evaluate(value => { document.documentElement.style.zoom = value; }, zoom);
          await checkLayout(fortune, zoom, dark);
          assert.equal(await luck.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), zoom === 1 ? 3 : 1);
        }
        await summary.press('Enter');
        assert.equal(await accordion.getAttribute('open'), null);
        assert.equal(page.url(), currentUrl);
        assert.deepEqual(await page.evaluate(() => window.fortuneRecordWrites), []);
      }, { dark });
    });
  }
}

for (const dark of [false, true]) {
  for (const width of [320, 390]) {
    test(`FU2-UI1 ${width}px ${dark ? '다크' : '라이트'}: 링크 진입 및 터치·키보드 포커스`, async () => {
      await env.withPage(async context => {
        const { page, ctx, go } = context;
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await seed(context);

        const todayLink = async () => {
          await go('today.html');
          await page.locator('#tileChips').getByRole('button', { name: /재미/ }).click();
          return page.locator('#combinedFortuneCard').getByRole('link', { name: '오늘의 종합운세 자세히' });
        };
        const tap = async target => {
          await target.scrollIntoViewIfNeeded();
          const rect = await target.boundingBox();
          assert.ok(rect);
          const touchPoints = [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }];
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        };
        const title = page.locator('#combinedFortune > summary');
        const state = () => title.evaluate(el => {
          const css = getComputedStyle(el);
          return { focused: el === document.activeElement, open: el.parentElement.open,
            ring: css.outlineStyle, color: css.outlineColor, width: css.outlineWidth,
            arrow: getComputedStyle(el.querySelector('.fortune-chevron'), '::after').transform };
        });
        const keyboardRing = dark ? 'rgb(165, 180, 252)' : 'rgb(79, 70, 229)';
        const assertKeyboard = ({ focused, ring, color, width }) =>
          assert.deepEqual([focused, ring, color, width], [true, 'solid', keyboardRing, '2px']);
        const landing = () => page.waitForURL('**/saju.html#combinedFortune', { waitUntil: 'load' });
        const settled = () => page.waitForFunction(() => document.activeElement === document.querySelector('#combinedFortune > summary'));

        const keyboardLink = await todayLink();
        await Promise.all([landing(), keyboardLink.press('Enter')]);
        await settled();
        const initial = await state();
        assertKeyboard(initial);
        assert.equal(initial.open, true);
        await page.keyboard.press('Shift+Tab');
        assert.equal((await state()).focused, false);
        await page.keyboard.press('Tab');
        assertKeyboard(await state());
        await page.keyboard.press('Enter');
        const closed = await state();
        assert.equal(closed.open, false);
        assert.notEqual(closed.arrow, initial.arrow);
        await page.keyboard.press('Space');
        assert.equal((await state()).open, true);
        assertKeyboard(await state());
        await tap(title);
        const touchClosed = await state();
        assert.deepEqual([touchClosed.open, touchClosed.ring, touchClosed.arrow], [false, 'none', closed.arrow]);
        await tap(title);
        const touchOpened = await state();
        assert.deepEqual([touchOpened.open, touchOpened.ring, touchOpened.arrow], [true, 'none', initial.arrow]);
        await page.keyboard.press('Enter');
        assert.equal((await state()).open, false);
        assertKeyboard(await state());

        const touchLink = await todayLink();
        await Promise.all([landing(), tap(touchLink)]);
        await settled();
        const touchLanding = await state();
        assert.deepEqual([touchLanding.open, touchLanding.ring], [true, 'none']);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('dd:combined-fortune-pointer')), null);
        assert.deepEqual(await page.evaluate(() => window.fortuneRecordWrites), []);
      }, { dark });
    });
  }
}

test('한 장이면 그림과 상세가 보이고 일일 카드가 아닌 경우에만 명시적 선택이 필요하다', async () => {
  for (const [entry, needsChoice] of [[daily, false], [minor, true]]) {
    await env.withPage(async context => {
      const { page, go } = context;
      await seed(context, [entry]);
      await go('saju.html#combinedFortune');
      const picture = page.locator('#fortuneCardPreview svg');
      await picture.waitFor();
      assert.equal(await page.locator('#fortunePicker').isVisible(), false);
      const single = page.getByRole('button', { name: '이 카드로 종합운세 보기' });
      assert.equal(await single.isVisible(), needsChoice);
      const theme = page.locator('#fortuneTheme');
      assert.equal(await theme.isVisible(), !needsChoice);
      if (needsChoice) {
        assert.match(await page.locator('#fortuneStatus').textContent(), /한 장을 골라 주세요/);
        await single.press('Enter');
        await theme.waitFor();
        assert.equal(await page.locator('#fortuneCardHeading').evaluate(el => el === document.activeElement), true);
      }
      const accordion = page.locator('.fortune-tarot-details');
      assert.equal(await accordion.getAttribute('open'), null);
      await accordion.locator('summary').press('Enter');
      assert.match(await accordion.innerText(), /정방향.*역방향/s);
      assert.deepEqual(await page.evaluate(() => window.fortuneRecordWrites), []);
    });
  }
});

test('SVG가 없을 때 텍스트와 내부 상세로 확인하고 유효하지 않은 카드 주소는 무시한다', async () => {
  await env.withPage(async context => {
    const { page, go, base } = context;
    await seed(context, [daily]);
    await page.route('**/tarot-data.js', async route => {
      const response = await route.fetch();
      const referer = route.request().headers().referer || '';
      if (referer.includes('/saju.html') || referer.includes('?cached=1')) {
        await route.fulfill({ response, body: (await response.text()) + '\nwindow.DDTarot.art = undefined;' });
      } else {
        await route.fulfill({ response });
      }
    });
    await go('saju.html#combinedFortune');
    const preview = page.locator('#fortuneCardPreview');
    await preview.getByText('카드 그림을 불러오지 못했어요.').waitFor();
    assert.match(await preview.textContent(), /태양 · 정방향.*기쁨/s);
    await preview.locator('summary').press('Enter');
    assert.match(await preview.locator('details').innerText(), /정방향.*역방향/s);
    assert.equal(await preview.getByRole('link').count(), 0);
    await go('tarot.html#card=M19');
    await page.locator('#linkedTarotCard svg').waitFor();
    await page.goto(base + 'tarot.html#card=unknown');
    await page.locator('#tarotApp').waitFor();
    assert.equal(await page.locator('#linkedTarotCard').isVisible(), false);
    await go('tarot.html?cached=1#card=M19');
    const cached = page.locator('#linkedTarotCard');
    await cached.waitFor();
    assert.equal(await cached.locator('svg').count(), 0);
    assert.match(await cached.textContent(), /태양.*정방향.*역방향/s);
    assert.deepEqual(await page.evaluate(() => window.fortuneRecordWrites), []);
  });
});

test('#477 일기 키보드 초점, 실제 카드 뽑기·메모 저장과 타로 카드 사전을 확인한다', async () => {
  await env.withPage(async context => {
    const { page, go } = context;
    const question = { ...minor, cards: [...minor.cards, { id: 'M2', rev: 0 }, { id: 'M0', rev: 0 }] };
    await seed(context, [{ ...daily, d: '2026-12-08' }, question]);
    await go('tarot.html?daily=1');
    const journalToggle = page.locator('#journal button[aria-expanded]').first();
    await journalToggle.press('Enter');
    assert.equal(await journalToggle.getAttribute('aria-expanded'), 'true');
    await journalToggle.press('Space');
    assert.equal(await journalToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await journalToggle.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);

    await page.getByRole('button', { name: /카드 섞기/ }).click();
    await page.getByRole('button', { name: '78번째 카드', exact: true }).click();
    const reading = page.locator('#reading');
    await reading.waitFor();
    await reading.getByRole('button', { name: /메모/ }).click();
    const memo = page.locator('textarea:visible');
    await memo.fill('합성 뽑기 후 메모');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await reading.getByText(/합성 뽑기 후 메모/).waitFor();
    const drawn = await page.evaluate(() => JSON.parse(localStorage.getItem('argon_tarot_v1')).journal[0]);
    assert.equal(drawn.mode, 'daily');
    assert.equal(drawn.d, date);
    assert.equal(drawn.cards.length, 1);
    assert.equal(drawn.note, '합성 뽑기 후 메모');
    await page.locator('#dexTabs').getByRole('button', { name: /완드/ }).click();
    await page.locator('#dex [role=button]').first().click();
    assert.match(await page.locator('#cardInfo').textContent(), /완드 에이스.*정방향.*역방향/s);
  });
});

test('오늘 재미 탭은 현지 자정에 갱신되고 일일 카드가 없는 여러 장은 명시적으로 고른다', async () => {
  await env.withPage(async context => {
    const { page, go, ctx } = context;
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' });
    const nextDay = '2026-12-10';
    const nextJournal = [
      { ...minor, id: 'next-one', d: nextDay },
      { ...minor, id: 'next-two', d: nextDay, cards: [{ id: 'M2', rev: 0 }] }
    ];
    await seed(context, [daily, ...nextJournal]);
    await page.clock.install({ time: new Date('2026-12-09T14:59:30Z') });
    await go('today.html');
    await page.locator('#tileChips').getByRole('button', { name: /재미/ }).click();
    const tile = page.locator('#combinedFortuneCard');
    await tile.getByRole('link', { name: '오늘의 종합운세 자세히' }).waitFor();
    await page.clock.fastForward(31_000);
    await tile.getByRole('link', { name: '오늘의 종합운세 자세히' }).press('Enter');
    const picker = page.locator('#fortunePicker');
    await picker.locator('select').waitFor();
    assert.equal(await picker.locator('select').inputValue(), '');
    assert.equal(await page.locator('#fortuneTheme').isVisible(), false);
    await picker.locator('select').selectOption('1');
    assert.match(await page.locator('#fortuneCardPreview').textContent(), /여사제 · 정방향/);
    assert.equal(await page.locator('#fortuneTheme').isVisible(), true);
    assert.deepEqual(await page.evaluate(() => window.fortuneRecordWrites), []);
  });
});
