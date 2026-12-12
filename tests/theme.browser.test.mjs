// 🌗 화면 테마(DNDN-UI-AUDIT-01 2단계) 브라우저 검사 — 로컬 정적 서버 + Playwright(.github/wp0 의존성 재사용), 외부 CDN·API는 가짜 응답.
// 실행: (cd .github/wp0 && npm ci) 후 `node --test tests/theme.browser.test.mjs`
//   Chromium 경로가 다르면 WP0_CHROMIUM=/path/to/chrome. 옛 버전 비교는 git(기준 커밋 THEME_BASE, 기본 b28076b)에서 읽음.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createRequire } from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(resolve(ROOT, '.github/wp0/package.json'))('playwright');
const BASE_REV = process.env.THEME_BASE || 'b28076b784a74f9c6a59017b7cbd1c50e26e67d5';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const oldFile = name => execFileSync('git', ['show', `${BASE_REV}:${name}`], { cwd: ROOT, maxBuffer: 64 << 20 });

let server, base, browser;
const apiHits = [];
before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    if (name.startsWith('api/')) { apiHits.push(name + url.search); res.setHeader('Content-Type', 'application/json'); return res.end('{}'); }
    // /__old/<파일> = 기준 커밋(작업 전) 내용, 같은 출처라 localStorage를 같이 씀 → 혼합 버전·롤백 검사
    const old = name.startsWith('__old/');
    if (old) name = name.slice(6);
    if (!/^(?:(?:icons|vendor|serial)\/)?[\w.-]+\.(?:html|js|css|json|png|webp)$/.test(name)) { res.writeHead(404); return res.end(); }
    try {
      const body = old ? oldFile(name) : await readFile(resolve(ROOT, name));
      res.setHeader('Content-Type', MIME[extname(name)] || 'application/octet-stream');
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.WP0_CHROMIUM || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

// 외부 요청: Tailwind CDN은 빈 스크립트(hold면 붙잡아 둠), 나머지 외부는 빈 응답
async function context({ os = 'light', init, width = 390, touch = false, hold } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: os, hasTouch: touch, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async route => {
    if (hold && route.request().url().includes('cdn.tailwindcss.com')) await hold;
    route.fulfill({ status: 200, body: '', contentType: route.request().resourceType() === 'stylesheet' ? 'text/css' : 'text/javascript' });
  });
  if (init) await ctx.addInitScript(init);
  return ctx;
}
// 컨텍스트(=한 기기)마다 한 번만 심음 — 새 탭·다시 열기에서는 그대로 둠
const seed = store => { if (localStorage.getItem('__seeded')) return; localStorage.clear(); for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); };
async function open(ctx, name, errors = []) {
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + name);
  await page.waitForFunction(() => window.DD_NAV_READY === true);
  return page;
}
const snap = page => page.evaluate(() => ({
  dark: document.documentElement.classList.contains('dark'),
  scheme: document.documentElement.style.colorScheme,
  mode: document.documentElement.getAttribute('data-theme-mode'),
  meta: document.querySelector('meta[name="theme-color"]')?.content,
  key: localStorage.getItem('dd_theme_mode_v1'), legacy: localStorage.getItem('argon_dark_mode')
}));

test('정적: 화면마다 머리 스크립트 1개, CSS·스크립트보다 먼저, 모두 같은 글자, 옛 한 줄 없음', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
  const boots = new Set(); let n = 0;
  for (const f of files) {
    const s = readFileSync(resolve(ROOT, f), 'utf8');
    const m = s.match(/<script data-dd-theme-boot>[\s\S]*?<\/script>/g) || [];
    if (f === 'nav.html' || f === 'japanese.html') { assert.equal(m.length, 0, f); continue; }   // 메뉴 조각·일본어 별칭(바로 english.html로 넘김)
    assert.equal(m.length, 1, f); n++; boots.add(m[0]);
    const at = s.indexOf(m[0]), first = s.search(/<script(?! data-dd-theme-boot)|<link[^>]*rel="stylesheet"|<style/);
    assert.ok(first > at, f + ' boot after CSS/script');
    assert.ok(at > s.search(/<meta name="theme-color"/) && at < s.indexOf('</head>'), f);
    assert.doesNotMatch(s, /localStorage\.getItem\('argon_dark_mode'\) === 'true'\) document\.documentElement\.classList\.add/, f);
  }
  assert.equal(n, 216); assert.equal(boots.size, 1);
});

const CASES = [
  // [이름, 저장 값, OS 라이트일 때 기대, OS 다크일 때 기대, 기대 mode]
  ['설정 없음', {}, false, true, 'system'],
  ['시스템', { dd_theme_mode_v1: 'system' }, false, true, 'system'],
  ['라이트', { dd_theme_mode_v1: 'light' }, false, false, 'light'],
  ['다크', { dd_theme_mode_v1: 'dark' }, true, true, 'dark'],
  ['옛 키 true', { argon_dark_mode: 'true' }, true, true, 'dark'],
  ['옛 키 false', { argon_dark_mode: 'false' }, false, false, 'light'],
  ['손상(새 키)', { dd_theme_mode_v1: '{"x":1' }, false, true, 'system'],
  ['손상 + 옛 키', { dd_theme_mode_v1: 'blue', argon_dark_mode: 'true' }, true, true, 'dark'],
  ['옛 키 손상', { argon_dark_mode: 'yes' }, false, true, 'system'],
  ['새 키가 옛 키보다 우선', { dd_theme_mode_v1: 'light', argon_dark_mode: 'true' }, false, false, 'light']
];

for (const os of ['light', 'dark']) {
  test(`저장 값별 첫 적용·메뉴 표시 · OS ${os}`, async () => {
    for (const [label, store, lightExp, darkExp, mode] of CASES) {
      const want = os === 'dark' ? darkExp : lightExp, errors = [];
      const ctx = await context({ os, init: `(${seed})(${JSON.stringify(store)})` });
      try {
        for (const name of ['today.html', 'wish.html', 'pose.html', 'index.html']) {
          const page = await open(ctx, name, errors);
          const s = await snap(page);
          assert.equal(s.dark, want, `${label} ${name} dark`);
          assert.equal(s.scheme, want ? 'dark' : 'light', `${label} ${name} color-scheme`);
          assert.equal(s.mode, mode, `${label} ${name} mode`);
          assert.equal(s.meta, want ? '#0f172a' : '#f1f5f9', `${label} ${name} theme-color`);
          // 읽기만으로는 저장소를 바꾸지 않는다 (옛 키 이전 X)
          assert.equal(s.key, store.dd_theme_mode_v1 ?? null, `${label} ${name} key untouched`);
          assert.equal(s.legacy, store.argon_dark_mode ?? null, `${label} ${name} legacy untouched`);
          const ui = await page.evaluate(() => ({
            checked: [...document.querySelectorAll('#sideNav #ddTheme [role=radio][aria-checked=true]')].map(b => b.dataset.themePick),
            note: document.querySelector('#ddTheme .ddt-note')?.textContent }));
          assert.deepEqual(ui.checked, [mode], `${label} ${name} radio`);
          assert.match(ui.note, want ? /지금 🌙 다크/ : /지금 ☀️ 라이트/);
          if (label.startsWith('손상(')) assert.match(ui.note, /저장 값을 읽지 못해/);
          await page.close();
        }
      } finally { await ctx.close(); }
      assert.deepEqual(errors, [], label);
    }
  });
}

test('메뉴 컨트롤: 클릭·키보드·터치, 시스템 변경, 다른 화면·재실행 유지', async () => {
  const errors = [], ctx = await context({ os: 'light', touch: true, init: `(${seed})({})` });
  try {
    const page = await open(ctx, 'today.html', errors);
    await page.evaluate(() => openSideNav());
    const radio = m => page.locator(`#ddTheme [data-theme-pick="${m}"]`);
    assert.equal(await page.locator('#ddTheme [role=radiogroup]').getAttribute('aria-labelledby'), 'ddThemeTitle');
    await radio('dark').tap();
    let s = await snap(page);
    assert.deepEqual([s.dark, s.key, s.legacy, s.meta], [true, 'dark', 'true', '#0f172a']);
    // 키보드: 왼쪽 화살표 = 라이트, Home = 시스템, Enter/Space로도 고름
    await radio('dark').focus(); await page.keyboard.press('ArrowLeft');
    s = await snap(page); assert.deepEqual([s.dark, s.key, s.legacy], [false, 'light', 'false']);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.themePick), 'light');
    await page.keyboard.press('Home');
    s = await snap(page); assert.deepEqual([s.dark, s.key, s.legacy], [false, 'system', null]);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#ddTheme [role=radio]')].map(b => b.tabIndex)), [0, -1, -1]);
    await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('End'); s = await snap(page); assert.equal(s.key, 'dark');
    await radio('system').focus(); await page.keyboard.press('Space'); s = await snap(page); assert.equal(s.key, 'system');
    // 시스템 모드는 OS 변경을 바로 따라감, 직접 고른 값은 안 따라감
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    assert.match(await page.locator('#ddTheme .ddt-note').textContent(), /지금 🌙 다크 화면 · 기기\(시스템\) 설정을 따라요/);
    await radio('light').click(); s = await snap(page); assert.equal(s.dark, false);
    await page.emulateMedia({ colorScheme: 'light' }); await page.emulateMedia({ colorScheme: 'dark' });
    assert.equal((await snap(page)).dark, false);
    // 빠른 바꾸기(#darkBtn)는 직접 고른 값으로
    await page.locator('#ddTheme #darkBtn').click(); s = await snap(page); assert.deepEqual([s.dark, s.key, s.legacy], [true, 'dark', 'true']);
    assert.equal(await page.locator('#ddTheme #darkBtn').textContent(), '☀️ 라이트로');
    // 다른 화면·재실행(새 페이지)
    const other = await open(ctx, 'lunch.html', errors);
    assert.equal((await snap(other)).dark, true);
    await page.close(); await other.close();
    const again = await open(ctx, 'index.html', errors);
    assert.equal((await snap(again)).dark, true);
    assert.equal(await again.locator('#darkModeMenuText').textContent(), '☀️ 라이트 모드로 전환');
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
});

test('320·390·768 라이트·다크: 메뉴 컨트롤(라디오 3개·퀵 버튼) 44x44px 이상·넘침 없음·대비 충분', async () => {
  const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  for (const width of [320, 390, 768]) for (const mode of ['light', 'dark']) {
    const ctx = await context({ width, init: `(${seed})(${JSON.stringify({ dd_theme_mode_v1: mode })})` });
    try {
      const page = await open(ctx, 'today.html');
      await page.evaluate(() => openSideNav());
      await page.waitForFunction(() => document.getElementById('sideNav').getBoundingClientRect().left >= 0);
      const m = await page.evaluate(() => {
        const box = document.getElementById('ddTheme'), r = box.getBoundingClientRect(), nav = document.getElementById('sideNav').getBoundingClientRect();
        const bg = el => { for (; el; el = el.parentElement) { const c = getComputedStyle(el).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255,255,255)'; };
        const rect = el => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height }; };
        const radios = [...box.querySelectorAll('[role=radio]')].map(b => ({ pick: b.dataset.themePick, ...rect(b) }));
        const quick = rect(box.querySelector('#darkBtn'));
        return { inside: r.left >= nav.left - 1 && r.right <= nav.right + 1, overflow: [...box.querySelectorAll('button')].some(b => b.scrollWidth > b.clientWidth + 1),
          radios, quick,
          pairs: [...box.querySelectorAll('button, .ddt-note, .ddt-title')].map(el => [getComputedStyle(el).color, bg(el)]) };
      });
      assert.ok(m.inside && !m.overflow, `${width} ${mode} layout`);
      assert.equal(m.radios.length, 3, `${width} ${mode} radio count`);
      for (const btn of m.radios) {
        assert.ok(btn.w >= 44 && btn.h >= 44, `${width} ${mode} radio(${btn.pick}) touch target ${btn.w}x${btn.h}`);
      }
      assert.ok(m.quick.w >= 44 && m.quick.h >= 44, `${width} ${mode} #darkBtn touch target ${m.quick.w}x${m.quick.h}`);
      for (const [fg, b] of m.pairs) { const [x, y] = [lum(fg), lum(b)].sort((p, q) => q - p); assert.ok((x + .05) / (y + .05) >= 4.5, `${width} ${mode} contrast ${fg} on ${b}`); }
      if (process.env.THEME_SHOTS) await page.locator('#ddTheme').screenshot({ path: `${process.env.THEME_SHOTS}/menu-${width}-${mode}.png` });
    } finally { await ctx.close(); }
  }
});

test('느린 CDN: Tailwind가 오기 전, 첫 프레임부터 다크(색·color-scheme·theme-color)', async () => {
  // 첫 requestAnimationFrame(첫 그림 직전)에 html 상태를 기록 — CDN 응답을 붙잡아 둔 채로 확인
  const firstFrame = () => { requestAnimationFrame(() => { const d = document.documentElement; window.__first = { dark: d.classList.contains('dark'), scheme: getComputedStyle(d).colorScheme, meta: (document.querySelector('meta[name="theme-color"]') || {}).content, cdnPending: !window.tailwind && !!document.querySelector('script[src*="cdn.tailwindcss.com"]') }; }); };
  for (const name of ['wish.html', 'today.html', 'index.html', 'pose.html', 'stocks.html', 'serial-webtoon.html']) {
    let release; const hold = new Promise(r => { release = r; });
    const ctx = await context({ os: 'dark', hold, init: `(${seed})({});(${firstFrame})()` });
    try {
      const page = await ctx.newPage();
      await page.goto(base + name, { waitUntil: 'commit' });
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-theme-mode'));
      const early = await page.evaluate(() => ({ dark: document.documentElement.classList.contains('dark'), scheme: getComputedStyle(document.documentElement).colorScheme,
        meta: document.querySelector('meta[name="theme-color"]').content, tw: !!window.tailwind }));
      assert.deepEqual(early, { dark: true, scheme: 'dark', meta: '#0f172a', tw: false }, name);
      release(); await page.waitForLoadState('load');
      const first = await (await page.waitForFunction(() => window.__first)).jsonValue();
      assert.deepEqual([first.dark, first.scheme, first.meta], [true, 'dark', '#0f172a'], name + ' first frame');
    } finally { release(); await ctx.close(); }
  }
});

test('다시 그리기: 실제 색이 바뀔 때만 한 번, 옛 키를 흔들지 않음, 불필요한 API 요청 없음', async () => {
  const errors = [], ctx = await context({ os: 'dark', init: `(${seed})({})` });
  try {
    for (const name of ['lunch.html', 'habits.html', 'stocks.html']) {
      const page = await open(ctx, name, errors);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => { const f = window.toggleDark; window.__calls = 0; window.toggleDark = function () { window.__calls++; return f.apply(this, arguments); }; });
      const hits = apiHits.length;
      await page.evaluate(() => DDTheme.set('dark'));     // OS 다크에서 시스템 → 다크: 색 그대로
      assert.equal(await page.evaluate(() => window.__calls), 0, name);
      await page.evaluate(() => DDTheme.set('system'));
      assert.equal(await page.evaluate(() => window.__calls), 0, name);
      await page.waitForTimeout(300);
      assert.equal(apiHits.length, hits, `${name} fetch on unchanged color`);
      await page.evaluate(() => DDTheme.set('light'));    // 색이 바뀜 → 한 번
      assert.equal(await page.evaluate(() => window.__calls), 1, name);
      assert.equal((await snap(page)).dark, false);
      await page.evaluate(() => DDTheme.set('system'));   // 다시 다크 → 한 번 더, 옛 키는 지워진 채
      const s = await snap(page);
      assert.deepEqual([await page.evaluate(() => window.__calls), s.dark, s.key, s.legacy], [2, true, 'system', null], name);
      await page.close();
    }
    // 웹툰 편집기: 공통 메뉴를 만들지 않고 머리 스크립트만
    const wt = await ctx.newPage(); wt.on('pageerror', e => errors.push(e.message));
    await wt.goto(base + 'serial-webtoon.html'); await wt.waitForLoadState('load');
    assert.deepEqual(await wt.evaluate(() => [document.documentElement.classList.contains('dark'), !!document.getElementById('sideNav'), !!window.DDTheme]), [true, false, false]);
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
});

test('여러 탭: 한 탭에서 바꾸면 다른 탭이 따라감, 옛 버전 탭의 옛 키 쓰기도 받아들임', async () => {
  const errors = [], ctx = await context({ os: 'light', init: `(${seed})({})` });
  try {
    const a = await open(ctx, 'today.html', errors);
    const b = await open(ctx, 'wish.html', errors);
    await a.evaluate(() => DDTheme.set('dark'));
    await b.waitForFunction(() => document.documentElement.classList.contains('dark'));
    assert.equal(await b.locator('#ddTheme [aria-checked=true]').getAttribute('data-theme-pick'), 'dark');
    await a.evaluate(() => DDTheme.set('system'));
    await b.waitForFunction(() => !document.documentElement.classList.contains('dark'));
    // 연속 전환(dark -> system) 시 이전 옛 키 storage 이벤트가 새 키를 되돌리지 않아야 함
    await a.evaluate(() => { DDTheme.set('dark'); DDTheme.set('system'); });
    await b.waitForTimeout(150);
    assert.deepEqual([(await snap(a)).key, (await snap(a)).legacy, (await snap(b)).dark, (await snap(b)).mode], ['system', null, false, 'system']);
    // 옛 버전 화면(작업 전 커밋)의 ◐/메뉴 토글이 옛 키만 씀
    const old = await ctx.newPage(); old.on('pageerror', e => errors.push('old ' + e.message));
    await old.goto(base + '__old/pose.html'); await old.waitForLoadState('load');
    assert.equal(await old.evaluate(() => document.documentElement.classList.contains('dark')), false);
    await old.evaluate(() => toggleDark());
    await a.waitForFunction(() => document.documentElement.classList.contains('dark'));
    await b.waitForFunction(() => document.documentElement.classList.contains('dark'));
    assert.deepEqual([(await snap(a)).key, (await snap(a)).legacy], ['dark', 'true']);
    // 롤백: 새 버전에서 라이트/다크/시스템을 고른 뒤 옛 버전 화면을 열면
    for (const [mode, oldDark] of [['dark', true], ['light', false], ['system', false]]) {
      await a.evaluate(m => DDTheme.set(m), mode);
      await old.reload(); await old.waitForLoadState('load');
      assert.equal(await old.evaluate(() => document.documentElement.classList.contains('dark')), oldDark, 'rollback ' + mode);
    }
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
});

test('웹툰 단독 편집기(serial-webtoon.html): 두 탭·OS 변경 실시간 추적, 명시 override·레거시, 메뉴 미주입·편집 동작', async () => {
  const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=', 'base64');
  // 1) 두 탭 실제 UI 모드 변경 + 열린 상태 OS 에뮬 변경 + 명시 override + 메뉴 미주입 + 합성 편집 동작
  const errors = [], ctx = await context({ os: 'light', init: `(${seed})({})` });
  try {
    const tab = await open(ctx, 'today.html', errors);
    const wt = await ctx.newPage(); wt.on('pageerror', e => errors.push('wt ' + e.message));
    await wt.goto(base + 'serial-webtoon.html'); await wt.waitForLoadState('load');
    await wt.waitForFunction(() => document.querySelectorAll('#seriesSelect option').length > 0);
    // 메뉴 미주입·단독 실행 확인
    assert.deepEqual(await wt.evaluate(() => [!!document.getElementById('sideNav'), !!document.getElementById('sharedNav'), !!window.DDTheme]), [false, false, false]);
    assert.deepEqual(await snap(wt), { dark: false, scheme: 'light', mode: 'system', meta: '#f1f5f9', key: null, legacy: null });

    // 합성 컷 추가·설명 입력·저장 등 편집기 동작 확인 (사용자 데이터 없음)
    const seriesCount = await wt.locator('#seriesSelect option').count();
    assert.ok(seriesCount > 1, 'series options populated');
    await wt.locator('#fileInput').setInputFiles({ name: 'synthetic-cut-1.png', mimeType: 'image/png', buffer: PNG_1X1 });
    await wt.waitForFunction(() => document.getElementById('count').textContent === '1컷');
    assert.equal(await wt.locator('#empty').evaluate(el => el.classList.contains('hidden')), true);
    const cap = wt.locator('#cuts textarea[data-caption]').first();
    await cap.fill('합성 테스트 대사');
    await wt.locator('#saveBtn').click();
    await wt.waitForFunction(() => /저장 완료 · 1컷/.test(document.getElementById('status').textContent));

    // 다른 탭 Drawer UI로 실제 모드 변경 (다크 -> 라이트 -> 시스템 -> 퀵 버튼) -> 새로고침 없이 즉시 반영
    await tab.evaluate(() => openSideNav());
    await tab.locator('#ddTheme [data-theme-pick="dark"]').click();
    await wt.waitForFunction(() => document.documentElement.classList.contains('dark') && document.documentElement.getAttribute('data-theme-mode') === 'dark');
    assert.deepEqual(await snap(wt), { dark: true, scheme: 'dark', mode: 'dark', meta: '#0f172a', key: 'dark', legacy: 'true' });

    // 명시 다크 override 상태에서 OS 라이트/다크 변경 무시
    await wt.emulateMedia({ colorScheme: 'dark' });
    await wt.emulateMedia({ colorScheme: 'light' });
    await wt.waitForTimeout(100);
    assert.equal((await snap(wt)).dark, true);

    await tab.locator('#ddTheme [data-theme-pick="light"]').click();
    await wt.waitForFunction(() => !document.documentElement.classList.contains('dark') && document.documentElement.getAttribute('data-theme-mode') === 'light');
    assert.deepEqual(await snap(wt), { dark: false, scheme: 'light', mode: 'light', meta: '#f1f5f9', key: 'light', legacy: 'false' });

    // 명시 라이트 override 상태에서 OS 다크 변경 무시
    await wt.emulateMedia({ colorScheme: 'dark' });
    await wt.waitForTimeout(100);
    assert.equal((await snap(wt)).dark, false);

    // 다른 탭에서 시스템 모드로 전환 -> 현재 OS(다크) 즉시 반영
    await tab.locator('#ddTheme [data-theme-pick="system"]').click();
    await wt.waitForFunction(() => document.documentElement.classList.contains('dark') && document.documentElement.getAttribute('data-theme-mode') === 'system');
    assert.deepEqual(await snap(wt), { dark: true, scheme: 'dark', mode: 'system', meta: '#0f172a', key: 'system', legacy: null });

    // 열린 편집기 상태에서 OS 에뮬 변경 (다크 -> 라이트 -> 다크) 새로고침 없이 즉시 추적
    await wt.emulateMedia({ colorScheme: 'light' });
    await wt.waitForFunction(() => !document.documentElement.classList.contains('dark'));
    assert.deepEqual(await snap(wt), { dark: false, scheme: 'light', mode: 'system', meta: '#f1f5f9', key: 'system', legacy: null });
    await tab.emulateMedia({ colorScheme: 'dark' });
    await wt.emulateMedia({ colorScheme: 'dark' });
    await wt.waitForFunction(() => document.documentElement.classList.contains('dark'));
    assert.deepEqual(await snap(wt), { dark: true, scheme: 'dark', mode: 'system', meta: '#0f172a', key: 'system', legacy: null });

    // 다른 탭 퀵 버튼(#darkBtn)으로도 즉시 반영 (다크 -> 라이트)
    await tab.waitForFunction(() => document.documentElement.classList.contains('dark'));
    await tab.locator('#ddTheme #darkBtn').click();
    await wt.waitForFunction(() => !document.documentElement.classList.contains('dark') && document.documentElement.getAttribute('data-theme-mode') === 'light');

    // 테마 전환 후에도 편집기 컷·대사·메뉴 미주입 그대로 유지
    assert.equal(await wt.locator('#count').textContent(), '1컷');
    assert.equal(await wt.locator('#cuts textarea[data-caption]').first().inputValue(), '합성 테스트 대사');
    assert.deepEqual(await wt.evaluate(() => [!!document.getElementById('sideNav'), !!window.DDTheme]), [false, false]);

    // 옛 버전 탭의 옛 키 쓰기도 열린 편집기가 새로고침 없이 따라감
    const old = await ctx.newPage(); old.on('pageerror', e => errors.push('old ' + e.message));
    await old.goto(base + '__old/pose.html'); await old.waitForLoadState('load');
    await old.evaluate(() => toggleDark());
    await wt.waitForFunction(() => document.documentElement.classList.contains('dark') && document.documentElement.getAttribute('data-theme-mode') === 'dark');
    assert.deepEqual([(await snap(wt)).key, (await snap(wt)).legacy], ['dark', 'true']);
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);

  // 2) 과거 설정(argon_dark_mode만 존재): 읽기만으로 새 키를 쓰지 않고 명시 override 유지
  for (const [legacy, os, wantDark, wantMode] of [['true', 'light', true, 'dark'], ['false', 'dark', false, 'light']]) {
    const errs = [], ctx2 = await context({ os, init: `(${seed})(${JSON.stringify({ argon_dark_mode: legacy })})` });
    try {
      const wt = await ctx2.newPage(); wt.on('pageerror', e => errs.push(e.message));
      await wt.goto(base + 'serial-webtoon.html'); await wt.waitForLoadState('load');
      assert.deepEqual(await snap(wt), {
        dark: wantDark, scheme: wantDark ? 'dark' : 'light', mode: wantMode,
        meta: wantDark ? '#0f172a' : '#f1f5f9', key: null, legacy
      });
      await wt.emulateMedia({ colorScheme: wantDark ? 'light' : 'dark' });
      await wt.waitForTimeout(100);
      assert.equal((await snap(wt)).dark, wantDark);
      assert.equal((await snap(wt)).key, null);
    } finally { await ctx2.close(); }
    assert.deepEqual(errs, []);
  }
});

test('저장소를 못 쓸 때: 테마 코드 오류 없이 시스템 설정, 고르면 이 화면에서만', async () => {
  const block = () => { const no = () => { throw new DOMException('blocked', 'SecurityError'); }; Storage.prototype.getItem = no; Storage.prototype.setItem = no; Storage.prototype.removeItem = no; };
  // 저장소가 막히면 화면 자체 코드(작업 전부터)가 오류를 낼 수 있음 → 작업 전(__old)과 개수를 비교하고, 테마 코드에서 난 오류는 0
  const run = async name => {
    const ctx = await context({ os: 'dark', init: block }), errors = [];
    try {
      const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.stack || e.message));
      await page.goto(base + name); await page.waitForFunction(() => window.DD_NAV_READY === true); await page.waitForTimeout(300);
      return { page, ctx, errors };
    } catch (e) { await ctx.close(); throw e; }
  };
  for (const name of ['today.html', 'wish.html', 'index.html']) {
    const neu = await run(name), old = await run('__old/' + name);
    try {
      assert.ok(neu.errors.length <= old.errors.length, `${name} errors ${neu.errors.length} > ${old.errors.length}`);
      assert.ok(!neu.errors.some(e => /DDTheme|data-dd-theme-boot|ddTheme/.test(e)), name);
      assert.equal(await neu.page.evaluate(() => document.documentElement.classList.contains('dark')), true, name);
      await neu.page.evaluate(() => openSideNav());
      await neu.page.locator('#ddTheme [data-theme-pick="light"]').click();
      assert.equal(await neu.page.evaluate(() => document.documentElement.classList.contains('dark')), false);
      assert.match(await neu.page.locator('#ddTheme .ddt-note').textContent(), /이 화면에서만/);
      await neu.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await neu.page.evaluate(() => document.documentElement.classList.contains('dark')), false);
    } finally { await neu.ctx.close(); await old.ctx.close(); }
  }
  // 쓰기만 실패(용량 초과)
  const errors = [];
  const ctx2 = await context({ os: 'light', init: () => { localStorage.clear(); Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; } });
  try {
    const page = await open(ctx2, 'wish.html', errors);
    assert.equal(await page.evaluate(() => DDTheme.set('dark')), false);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
  } finally { await ctx2.close(); }
  assert.ok(!errors.some(e => /DDTheme|ddTheme/.test(e)));
});

test('공통 메뉴 실패·혼합 버전: 셸 메뉴에도 컨트롤, 옛 nav.html·옛 pwa.js와 섞여도 바꾸기 가능', async () => {
  const errors = [];
  for (const kind of ['nav-503', 'nav-markup', 'old-nav', 'old-pwa']) {
    const ctx = await context({ os: 'light', init: `(${seed})({})` });
    try {
      if (kind === 'nav-503') await ctx.route('**/nav.html', r => r.fulfill({ status: 503 }));
      if (kind === 'nav-markup') await ctx.route('**/nav.html', r => r.fulfill({ status: 200, body: '<p>x</p>' }));
      if (kind === 'old-nav') await ctx.route(/\/nav\.html$/, r => r.fulfill({ status: 200, contentType: 'text/html', body: oldFile('nav.html') }));
      if (kind === 'old-pwa') await ctx.route(/\/pwa\.js$/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: oldFile('pwa.js') }));
      const page = await open(ctx, 'lablog.html', errors);
      await page.evaluate(() => openSideNav());
      if (kind === 'old-pwa') {
        // 새 nav.html의 #darkBtn이 화면 toggleDark로 대신 바꿈 (머리 스크립트는 이미 새 규칙)
        await page.locator('#sideNav #darkBtn').click();
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, kind);
      } else {
        assert.equal(await page.locator('#sideNav #ddTheme').count(), 1, kind);
        assert.equal(await page.locator('#sideNav #darkBtn').count(), 1, kind);
        await page.locator('#ddTheme [data-theme-pick="dark"]').click();
        assert.deepEqual(Object.values(await snap(page)).slice(0, 1), [true], kind);
        if (kind.startsWith('nav-')) assert.equal(await page.getByText('전체 메뉴를 불러오지 못했어요.').count(), 1);
      }
    } finally { await ctx.close(); }
  }
  assert.deepEqual(errors, []);
});

test('혼합 버전: 옛 HTML(옛 머리 한 줄) + 새 pwa.js·nav.html이면 pwa.js가 새 규칙으로 맞춤', async () => {
  const errors = [];
  const ctx = await context({ os: 'light', init: `(${seed})(${JSON.stringify({ dd_theme_mode_v1: 'dark' })})` });
  try {
    await ctx.route(/\/__old\/(pwa\.js|nav\.html)$/, async r => { const n = r.request().url().split('/').pop(); r.fulfill({ status: 200, contentType: n.endsWith('.js') ? 'text/javascript' : 'text/html', body: await readFile(resolve(ROOT, n)) }); });
    for (const name of ['__old/pose.html', '__old/lunch.html']) {
      const page = await open(ctx, name, errors);
      const s = await snap(page);
      assert.deepEqual([s.dark, s.scheme, s.mode], [true, 'dark', 'dark'], name);
      await page.evaluate(() => openSideNav());
      await page.locator('#ddTheme [data-theme-pick="light"]').click();
      assert.equal((await snap(page)).dark, false, name);
      await page.evaluate(() => DDTheme.set('dark'));
      await page.close();
    }
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
});

test('서비스 워커: 온라인으로 연 뒤 오프라인 다시 열기에서도 테마 적용·바꾸기', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: 'dark', serviceWorkers: 'allow' });
  const errors = [];
  try {
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.fulfill({ status: 200, body: '' }));
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    const local = base.replace('127.0.0.1', 'localhost');
    await page.goto(local + 'today.html');
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload(); await page.waitForFunction(() => window.DD_NAV_READY);
    await page.evaluate(() => DDTheme.set('light'));
    await ctx.setOffline(true);
    await page.goto(local + 'wish.html'); await page.waitForFunction(() => window.DD_NAV_READY);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);
    await page.evaluate(() => openSideNav());
    await page.locator('#ddTheme [data-theme-pick="system"]').click();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
    assert.equal(await page.locator('#sideNav a[href="./today.html"]').count() > 0, true);
  } finally { await ctx.close(); }
  assert.deepEqual(errors, []);
});
