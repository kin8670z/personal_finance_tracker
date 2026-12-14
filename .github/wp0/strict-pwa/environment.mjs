import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import postcss from 'postcss';
import tailwind from 'tailwindcss';

const root = process.env.WP0_APP_ROOT || fileURLToPath(new URL('../../../', import.meta.url));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

export async function start() {
  const names = await readdir(root);
  const screens = names.filter(name => name.endsWith('.html') && name !== 'nav.html').sort();
  if (!screens.includes('today.html') || !screens.includes('recipes.html')) throw Error('missing screens');
  const { css } = await postcss([tailwind({ content: [join(root, '*.html'), join(root, '*.js')] })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  // Use only static repository assets. All function calls return synthetic responses.
  let failedUpdate = false, failedShellHits = 0;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const name = url.pathname.slice(1) || 'index.html';
      if (name === 'wp0.css') { res.setHeader('Content-Type', 'text/css'); return res.end(css); }
      if (name.startsWith('api/')) {
        res.setHeader('Content-Type', 'application/json');
        const items = name === 'api/recipe' ? [{ id: '100', name: '합성두부', type: '반찬' }] : [];
        return res.end(JSON.stringify({ items }));
      }
      if (!/^(?:(?:icons|vendor|serial)\/)?[\w.-]+\.(?:html|js|css|json|png|svg|webp|ico)$/.test(name)) {
        res.writeHead(404); return res.end();
      }
      if (failedUpdate && name === 'stocks.html') { failedShellHits++; res.writeHead(503); return res.end(); }
      if (failedUpdate && name === 'sw.js') {
        res.setHeader('Content-Type', types['.js']);
        const original = await readFile(join(root, name), 'utf8');
        return res.end(original.replace(/const CACHE = '([^']+)'/, "const CACHE = '$1-wp0'"));
      }
      const file = await readFile(join(root, name));
      res.setHeader('Content-Type', types[extname(name)] || 'application/octet-stream');
      // Source bytes are part of the service worker install contract. Do not rewrite HTML.
      res.end(file);
    } catch { res.writeHead(404); res.end(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://localhost:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.WP0_CHROMIUM || undefined,
      args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1', '--no-sandbox'] });
  } catch (error) { server.close(); throw error; }

  async function withPage(test, { dark = false, worker = false } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: worker ? 'allow' : 'block' });
    const errors = [];
    try {
      await ctx.route('**/*', route => route.request().url().startsWith(base)
        ? route.continue() : route.fulfill({ status: 200, body: '' }));
      await ctx.addInitScript(value => {
        localStorage.setItem('argon_dark_mode', String(value));
        // Online CSS fixture only. Do not mutate the actual response or PWA install bytes.
        addEventListener('DOMContentLoaded', () => {
          if (!navigator.onLine || !document.querySelector('script[src^="https://cdn.tailwindcss.com"]')) return;
          const link=document.createElement('link');link.rel='stylesheet';link.href='/wp0.css';document.head.append(link);
        }, {once:true});
      }, dark);
      const page = await ctx.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', error => errors.push(error));
      const go = async name => {
        const response = await page.goto(base + name);
        if (!response?.ok()) throw Error('navigation failed');
      };
      try { await test({ page, ctx, go, errors, base }); }
      finally { if (errors.length) throw Error('unexpected page error'); }
    } finally { await ctx.close(); }
  }
  return { screens, withPage, failedShellHits() { return failedShellHits; }, setFailedUpdate(value) { failedUpdate = value; }, close: async () => { try { await browser.close(); } finally { server.close(); } } };
}

export async function initialLoad({ page, go }, screen) {
  await go(screen);
  await delay(200);
  if (await page.locator('link[href="/wp0.css"]').count()) {
    const loaded = await page.evaluate(() => [...document.styleSheets].some(sheet =>
      sheet.href === location.origin + '/wp0.css' && sheet.cssRules.length > 0));
    if (!loaded) throw Error('missing screen stylesheet');
  }
  if (!await page.locator('body').count()) throw Error('missing body');
}
