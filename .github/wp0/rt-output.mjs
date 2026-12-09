import assert from 'node:assert/strict';

const tag = 'wp0-marker';
const text = `<${tag}>합성표식</${tag}> & "예시"`;
const memo = `기록 ${text}`;
const recordSearch = '합성표식';

async function plain(page, output, value) {
  await output.filter({ hasText:value }).waitFor({ state:'attached' });
  assert.ok((await output.textContent()).includes(value));
  assert.equal(await page.locator(tag).count(), 0);
}

async function ledgerData(ctx) {
  await ctx.addInitScript(({ text, memo }) => {
    const d = new Date();
    const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('argon_tx_v3', JSON.stringify([{ id:1, createdAt:1, date,
      merchant:text, memo, type:'expense', amount:9000, category:'🍔 식비', method:'현금',
      installmentMonths:2, installmentCurrent:1 }]));
    localStorage.setItem('argon_fixed_expenses_v3', JSON.stringify([{ id:1, name:text,
      category:'🏠 주거/통신', day:5, amount:9000 }]));
    localStorage.setItem('argon_logs_v3', JSON.stringify([{ id:1, category:'수정',
      action:'내역 수정', detail:memo, time:'12:00' }]));
    localStorage.setItem('argon_sms_templates_v1', '[]');
  }, { text, memo });
}

function message(merchant) {
  return ['금액 9,000원', '카드 하나카드', '사용처 ' + merchant].join('\n');
}

async function storedLedger(page) {
  return page.evaluate(() => ['argon_tx_v3', 'argon_logs_v3', 'argon_sms_templates_v1']
    .map(key => localStorage.getItem(key)));
}

export const outputCases = {
  async index({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    const output = page.locator('#txList');
    await plain(page, output, text);
    await plain(page, output, memo);
    assert.equal(await output.locator('.day-head').count(), 1);
    await plain(page, page.locator('#instMiniList'), text);
    await page.locator('#searchInput').fill('기록');
    await plain(page, output, memo);
    await output.getByRole('button', { name:'수정' }).click();
    assert.equal(await page.locator('#txMemo').inputValue(), memo);
  },
  async 'index-fixed'({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    await page.evaluate(() => openFixedExpenseModal());
    const output = page.locator('#fixedExpenseList');
    await plain(page, output, text);
    assert.equal(await output.locator('b').count(), 2);
    assert.ok((await output.textContent()).includes('매월 5일'));
    assert.ok((await output.textContent()).includes('9,000원'));
  },
  async 'index-log'({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    await plain(page, page.locator('#latestLogSummary'), memo);
    await plain(page, page.locator('#changeLogList'), memo);
    assert.equal(await page.locator('#latestLogSummary b').textContent(), '[내역 수정]');
  },
  async 'index-sms'({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    const original = await storedLedger(page);
    await page.locator('#smsInput').fill(message(text));
    const output = page.locator('#smsPreviewList');
    await plain(page, output, text);
    assert.deepEqual(await output.locator('b').allTextContents(), ['[하나카드]', '9,000원']);
    await page.locator('#smsPreviewArea button').first().click();
    assert.equal(await page.locator('#txMerchant').inputValue(), text);
    assert.deepEqual(await storedLedger(page), original);
  },
  async 'index-sms-template'({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    const original = await storedLedger(page);
    await page.evaluate(() => openSmsTemplateModal());
    await page.locator('#tplSample').fill(['하나카드 승인', '9,000원', '12/09 10:20', text].join('\n'));
    await page.locator('#tplKey').fill('하나카드');
    await page.locator('#tplMerchant').fill(text);
    const output = page.locator('#tplPreviewBox');
    await plain(page, output, text);
    assert.deepEqual(await output.locator('b').allTextContents(), ['[하나카드]', '9,000원']);
    assert.deepEqual(await storedLedger(page), original);
  },
  async 'index-sms-url'({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    const original = await storedLedger(page);
    for (const key of ['sms', 'text']) {
      const params = new URLSearchParams({ [key]:message('합성 거래처'), auto:'1' });
      await go('index.html?' + params);
      assert.equal(await page.locator('#smsInput').inputValue(), '');
      assert.equal(await page.locator('#smsPreviewArea').isHidden(), true);
      // Wait longer than the retired delayed registration before inspecting storage.
      await page.waitForTimeout(550);
      assert.deepEqual(await storedLedger(page), original);
    }
  },
  async search({ page, ctx, go }) {
    await ledgerData(ctx);
    await go('index.html');
    const query = "봄 & 가을 '산책' · 2 < 3";
    await page.locator('button[onclick="openSideNav()"]:visible').first().click();
    await page.locator('#navQ').fill(query);
    const link = page.locator('#navRes a').last();
    const label = link.locator('span');
    assert.equal(await label.textContent(), `기록에서 '${query}' 찾기`);
    assert.equal(await label.locator('*').count(), 0);
    assert.equal(await link.getAttribute('href'), './search.html?q=' + encodeURIComponent(query));
    await Promise.all([page.waitForURL(url => url.pathname.endsWith('/search.html') && url.searchParams.get('q') === query), link.click()]);
    assert.equal(await page.locator('#q').inputValue(), query);
    await page.locator('#q').fill(recordSearch);
    await page.locator('#q').press('Enter');
    const output = page.locator('#out');
    await plain(page, output, text);
    assert.equal(await output.locator('mark').first().textContent(), recordSearch);
    assert.ok((await output.textContent()).includes('9,000원'));
    assert.equal(await output.locator('a[href="./index.html"]').count() > 0, true);
  },
  async 'search-recent'({ page, ctx, go }) {
    await ledgerData(ctx);
    await ctx.addInitScript(v => localStorage.setItem('search_recent', JSON.stringify([v])), text);
    await go('search.html');
    await plain(page, page.locator('#chips'), text);
    await page.locator('#chips [role="button"]').first().click();
    assert.equal(await page.locator('#q').inputValue(), text);
    await plain(page, page.locator('#out'), text);
  },
  async today({ page, go }) {
    await go('today.html');
    const item = `<${tag}>합성표식</${tag}>`;
    await page.locator('#qIn').fill('장보기 ' + item);
    const output = page.locator('#qPrev');
    await plain(page, output, item);
    assert.equal(await output.getByText('넣기', { exact:true }).count(), 1);
  },
  async 'today-news'({ page, ctx, go }) {
    await ctx.addInitScript(v => {
      localStorage.setItem('headlines_cache_v1', JSON.stringify({
        at:Date.now(), top5:[{ t:v, src:'합성 매체', url:'https://example.test/article' },
          { t:'다음 소식', src:'합성 매체', url:'링크 없음' }]
      }));
    }, text);
    await go('today.html');
    const roll = page.locator('#newsRoll');
    await plain(page, roll, text);
    assert.equal(await roll.getAttribute('data-u'), 'https://example.test/article');
    await page.locator('#headCard [aria-label="다음 뉴스"]').click();
    await roll.filter({ hasText:'다음 소식' }).waitFor({ state:'attached' });
    assert.equal(await roll.getAttribute('data-u'), '');
  },
  async 'today-weather'({ page, go }) {
    await page.route('https://api.open-meteo.com/**', route => route.fulfill({ json:{
      current:{ weather_code:0, temperature_2m:17, apparent_temperature:16, time:'2026-12-09T12:00' },
      daily:{ temperature_2m_max:[19], temperature_2m_min:[10], precipitation_probability_max:[text] },
      hourly:{ time:['2026-12-09T12:00'], temperature_2m:[17], precipitation_probability:[25], weather_code:[0] }
    } }));
    await go('today.html');
    const output = page.locator('#weather');
    await plain(page, output, text);
    assert.ok((await output.textContent()).includes('17°'));
    assert.ok((await output.textContent()).includes('25%'));
    assert.equal(await output.locator('.tile-head h2').count(), 1);
  }
};
