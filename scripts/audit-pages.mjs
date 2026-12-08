// 화면 점검: 모든 HTML을 390px 폭, 라이트/다크로 열어
//   ① 자바스크립트 오류(pageerror) ② 가로 넘침(scrollWidth > 폭) ③ 글자 대비 2.6 미만 을 보고한다.
// 사용법:
//   npm i --no-save playwright && npx playwright install chromium   (package.json에 넣지 않음 — Vercel 설치를 가볍게)
//   npm run audit                 # 전체
//   npm run audit -- today.html   # 일부만
//   npm run audit -- --offline    # 인터넷 없을 때: Tailwind CDN 등을 빈 응답으로 막음 (스타일이 빠져 넘침·대비 결과는 참고용, 오류 검사만 믿을 것)
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2);
const offline = args.includes('--offline');
const only = args.filter(a => a.endsWith('.html'));
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { console.log('playwright 없음 → 미실행. 설치: npm i --no-save playwright && npx playwright install chromium'); process.exit(0); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  try { res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const pages = (only.length ? only : readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'nav.html')).sort();
const browser = await chromium.launch();
const problems = [];
let noStyle = 0;
for (const dark of [false, true]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(d => { try { localStorage.setItem('argon_dark_mode', d ? 'true' : 'false'); } catch {} }, dark);
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (u.includes('/api/')) return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    return offline ? r.fulfill({ status: 200, body: '' }) : r.continue();
  });
  for (const f of pages) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
    try {
      await page.goto(base + f, { waitUntil: 'load', timeout: 15000 });
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); if (a < .5) return null;
          const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
        const bgOf = el => { for (let e = el; e; e = e.parentElement) { const l = lum(getComputedStyle(e).backgroundColor); if (l != null) return l; } return lum(getComputedStyle(document.body).backgroundColor) ?? 1; };
        const low = [];
        for (const el of document.querySelectorAll('body *')) {
          if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          const st = getComputedStyle(el); if (st.visibility === 'hidden' || st.display === 'none' || !el.offsetWidth) continue;
          const rc = el.getBoundingClientRect(); if (rc.right <= 0 || rc.left >= innerWidth) continue; // 닫힌 옆 메뉴 등 화면 밖
          if (/\p{Extended_Pictographic}/u.test(el.textContent.trim()) && el.textContent.trim().length <= 3) continue; // 이모지만
          let hid = false; for (let e = el; e; e = e.parentElement) { const s2 = getComputedStyle(e); if (+s2.opacity === 0 || s2.visibility === 'hidden') { hid = true; break; } } if (hid) continue;
          const fg = lum(st.color); if (fg == null) continue; const bg = bgOf(el);
          const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
          if (ratio < 2.6) low.push(`${el.textContent.trim().slice(0, 20)}(${ratio.toFixed(1)})`);
        }
        const probe = document.createElement('div'); probe.className = 'hidden'; document.body.appendChild(probe);
        const tw = getComputedStyle(probe).display === 'none'; probe.remove(); // Tailwind(또는 같은 클래스 CSS)가 실제로 적용됐는지
        return { tw, over: document.documentElement.scrollWidth - innerWidth, low: low.slice(0, 5), lowN: low.length };
      });
      const tag = `${f} [${dark ? '다크' : '라이트'}]`;
      if (errs.length) problems.push(`${tag} 오류: ${errs.join(' | ')}`);
      if (!r.tw) { noStyle++; await page.close(); continue; }
      if (r.over > 2) problems.push(`${tag} 가로 넘침 ${r.over}px`);
      if (r.lowN) problems.push(`${tag} 대비 낮음 ${r.lowN}곳: ${r.low.join(', ')}`);
    } catch (e) { problems.push(`${f} [${dark ? '다크' : '라이트'}] 열기 실패: ${String(e.message).slice(0, 80)}`); }
    await page.close();
  }
  await ctx.close();
}
await browser.close(); server.close();
console.log(`화면 ${pages.length}개 × 라이트/다크 점검`);
if (noStyle) console.log(`ℹ️ Tailwind를 못 불러온 ${noStyle}건은 넘침·대비 검사 미실행(오류 검사만 함) — 인터넷 되는 곳에서 다시 돌릴 것`);
if (problems.length) { console.log(problems.join('\n')); console.log(`⚠️ ${problems.length}건`); process.exitCode = 1; }
else console.log('✅ 문제 없음');
