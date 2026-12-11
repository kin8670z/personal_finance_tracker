import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createRequire } from 'node:module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const require = createRequire(resolve(ROOT, '.github/wp0/package.json'));
const { chromium } = require('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

let server, base, browser;

before(async () => {
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = url.pathname.replace(/^\/+/, '');
      if (rel === 'android-ports' || rel === 'android-ports/') rel = 'android-ports/index.html';
      if (!/^android-ports\/(?:data\/)?[\w.-]+\.(?:html|css|js|json)$/.test(rel)) {
        res.writeHead(404); return res.end();
      }
      const data = await readFile(resolve(ROOT, rel));
      res.setHeader('Content-Type', MIME[extname(rel)] || 'application/octet-stream');
      res.end(data);
    } catch {
      res.writeHead(404); res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({
    executablePath: process.env.WP0_CHROMIUM || undefined,
    args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1']
  });
});

after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

async function openPage({ width = 390, height = 844, dark = false, hasTouch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch, isMobile: hasTouch });
  const errors = [];
  await ctx.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.fulfill({ status: 200, body: '' }));
  await ctx.addInitScript(isDark => {
    localStorage.setItem('argon_dark_mode', String(isDark));
  }, dark);
  const page = await ctx.newPage();
  page.on('pageerror', err => errors.push(err));
  return { ctx, page, errors };
}

async function auditLayout(page) {
  return page.evaluate(() => {
    const rgba = css => (css.match(/[\d.]+/g) || [0, 0, 0, 1]).map(Number);
    const lum = ([r, g, b]) => {
      const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      return .2126 * lin(r / 255) + .7152 * lin(g / 255) + .0722 * lin(b / 255);
    };
    const bgOf = el => {
      if (!el) return [255, 255, 255];
      const [r, g, b, a = 1] = rgba(getComputedStyle(el).backgroundColor);
      if (a >= 0.999) return [r, g, b];
      return bgOf(el.parentElement).map((base, i) => [r, g, b][i] * a + base * (1 - a));
    };
    const lowContrast = [];
    const smallTargets = [];
    for (const el of document.querySelectorAll('h1, h2, h3, p, label, dt, dd, span.badge, button, a, input, select')) {
      const rect = el.getBoundingClientRect();
      if (!el.checkVisibility() || !rect.width || !rect.height) continue;
      const text = (el.textContent || el.getAttribute('placeholder') || '').trim().slice(0, 40);
      if (el.matches('button, a, input, select') && Math.min(rect.width, rect.height) < 43.5) {
        smallTargets.push([el.tagName, text, Math.round(rect.width), Math.round(rect.height)]);
      }
      const st = getComputedStyle(el);
      const fg = lum(rgba(st.color).slice(0, 3));
      const bg = lum(bgOf(el));
      const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
      const fontSize = parseFloat(st.fontSize);
      const minRatio = fontSize >= 18.66 ? 3.0 : 4.5;
      if (ratio < minRatio) lowContrast.push([el.tagName, text, ratio.toFixed(2)]);
    }
    return {
      overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      lowContrast,
      smallTargets
    };
  });
}

for (const dark of [false, true]) {
  for (const [label, width, height, hasTouch] of [
    ['모바일 320px', 320, 844, true],
    ['모바일 390px', 390, 844, true],
    ['Fold8 펼침 768px', 768, 900, true],
    ['데스크톱 1280px', 1280, 900, false]
  ]) {
    test(`${label} · ${dark ? '다크' : '라이트'} 렌더링, 명암비(4.5:1+), 44px 터치, 가로 넘침 0 확인`, async () => {
      const { ctx, page, errors } = await openPage({ width, height, dark, hasTouch });
      try {
        await page.goto(base + 'android-ports/index.html');
        await page.locator('#portList .port-card').first().waitFor();
        assert.equal(await page.locator('#portList .port-card').count(), 8);

        const metrics = await auditLayout(page);
        assert.deepEqual(metrics, { overflow: 0, lowContrast: [], smallTargets: [] });

        if (process.env.GP1A_SCREENSHOT_DIR && (width === 320 || width === 390 || width === 1280)) {
          await page.screenshot({ path: resolve(process.env.GP1A_SCREENSHOT_DIR, `ports-${width}-${dark ? 'dark' : 'light'}.png`) });
        }

        // 상세 다이얼로그 열기 + 명암비·오버플로 확인 + Escape 닫기
        await page.locator('.detail-open').first().click();
        await page.locator('#detailDialog').waitFor();
        const modalMetrics = await auditLayout(page);
        assert.deepEqual(modalMetrics, { overflow: 0, lowContrast: [], smallTargets: [] });
        assert.match(await page.locator('#detailBody').textContent(), /미확인/);
        if (process.env.GP1A_SCREENSHOT_DIR && width === 390) {
          await page.screenshot({ path: resolve(process.env.GP1A_SCREENSHOT_DIR, `detail-390-${dark ? 'dark' : 'light'}.png`) });
        }
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#detailBackdrop').isVisible(), false);
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }
}

test('한국어 검색, 유형·한국어·게임패드·RP6·원본 필터, 정렬, 빈 결과, 키보드 조작 검증', async () => {
  const { ctx, page, errors } = await openPage({ width: 390, height: 844, dark: true });
  try {
    await page.goto(base + 'android-ports/index.html');
    await page.locator('#portList .port-card').first().waitFor();

    // 한국어 검색 (입력창 포커스 유지 확인)
    const search = page.locator('#searchInput');
    await search.focus();
    await search.fill('디아블로');
    assert.equal(await page.locator('#portList .port-card').count(), 1);
    assert.match(await page.locator('#portList').textContent(), /DevilutionX/);
    assert.equal(await search.evaluate(el => document.activeElement === el), true);

    // 빈 결과 상태 + 초기화
    await search.fill('존재하지않는게임명12345');
    await page.locator('#emptyState').waitFor();
    assert.equal(await page.locator('#portList').isVisible(), false);
    await page.locator('#emptyResetBtn').click();
    assert.equal(await page.locator('#portList .port-card').count(), 8);

    // 포팅 유형 필터: 비공식 네이티브 포팅 (1개: OpenMW Android)
    await page.locator('#typeChips button[data-type="unofficial_native"]').click();
    assert.equal(await page.locator('#portList .port-card').count(), 1);
    assert.match(await page.locator('#portList').textContent(), /OpenMW Android/);
    await page.locator('#resetBtn').click();

    // 게임패드 지원 필터
    await page.locator('#gamepadFilter').selectOption('supported');
    assert.equal(await page.locator('#portList .port-card').count(), 2);
    await page.locator('#resetBtn').click();

    // 한국어 지원 + 원본 불필요 필터
    await page.locator('#koreanFilter').selectOption('supported');
    await page.locator('#originFilter').selectOption('standalone');
    assert.equal(await page.locator('#portList .port-card').count(), 3);
    await page.locator('#resetBtn').click();

    // RP6 실기 확인 필터 -> 0건 (실기 미검증 정직 표기 확인)
    await page.locator('#rp6Filter').selectOption('verified');
    await page.locator('#emptyState').waitFor();
    await page.locator('#resetBtn').click();

    // 이름순 정렬 확인
    await page.locator('#sortSelect').selectOption('name');
    const names = await page.locator('#portList .port-title').allTextContents();
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'ko'));
    assert.deepEqual(names, sorted);

    // 키보드 조작: 상세 버튼 포커스 -> Enter 열기 -> Escape 닫기 -> 원래 버튼 복귀
    const firstDetailBtn = page.locator('.detail-open').first();
    await firstDetailBtn.focus();
    await page.keyboard.press('Enter');
    await page.locator('#detailDialog').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#detailBackdrop').isVisible(), false);
    assert.equal(await firstDetailBtn.evaluate(el => document.activeElement === el), true);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});

test('카탈로그 로드 실패 시 오류 상태 및 다시 불러오기 동작 확인', async () => {
  const { ctx, page, errors } = await openPage({ width: 390, height: 844, dark: false });
  try {
    let failOnce = true;
    await page.route('**/android-ports/data/catalog.json', route => {
      if (failOnce) { failOnce = false; return route.fulfill({ status: 503, body: 'unavailable' }); }
      return route.continue();
    });
    await page.goto(base + 'android-ports/index.html');
    await page.locator('#errorState').waitFor();
    assert.match(await page.locator('#errorMessage').textContent(), /HTTP 503/);
    await page.locator('#retryBtn').click();
    await page.locator('#portList .port-card').first().waitFor();
    assert.equal(await page.locator('#portList .port-card').count(), 8);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
  }
});
