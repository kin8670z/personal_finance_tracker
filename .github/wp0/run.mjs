import { classify, complete } from './results.mjs';
import { flows } from './flows.mjs';

const ids = Array.from({ length: 15 }, (_, i) => 'RT-' + String(i + 1).padStart(2, '0'));
const results = new Map(ids.map(id => [id, { pass: 0, expected: 0, fail: 0, missing: 1, review: 0 }]));
async function run(id, test) {
  const counts = results.get(id);
  let status;
  try { await test(); status = classify(id); }
  catch (error) { status = classify(id, error ?? new Error('unknown failure')); }
  counts[status]++;
  counts.missing--;
}

let environment;
try {
  const { start, initialLoad } = await import('./environment.mjs');
  environment = await start();
  // Do not classify functional regressions before verifying that real utility CSS is active.
  await environment.withPage(async ({ go, page }) => {
    await go('today.html');
    const styled = await page.evaluate(() => {
      const el = document.createElement('div');
      el.className = 'w-9';
      document.body.append(el);
      const width = getComputedStyle(el).width;
      el.remove();
      return width === '36px';
    });
    if (!styled) throw Error('missing styles');
  });
  for (const id of ids) {
    const dark = id === 'RT-02';
    if (id === 'RT-01' || dark) {
      const queue = [...environment.screens];
      results.get(id).missing = queue.length;
      async function worker() {
        while (queue.length) {
          const name = queue.shift();
          await run(id, () => environment.withPage(env => initialLoad(env, name), { dark }));
        }
      }
      await Promise.all(Array.from({ length: 3 }, worker));
    } else {
      const themes = ['RT-12', 'RT-13', 'RT-14', 'RT-15'].includes(id) ? [false] : [false, true];
      results.get(id).missing = themes.length;
      for (const theme of themes) {
        await run(id, () => environment.withPage(env => flows[id](env, theme),
          { dark: theme, worker: id === 'RT-12' || id === 'RT-13' }));
      }
    }
  }
} catch { process.exitCode = 1; }
finally {
  if (environment) await environment.close();
  for (const [id, counts] of results) {
    console.log(id, Object.entries(counts).map(([status, n]) => status + '=' + n).join(' '));
    if (!complete(counts)) process.exitCode = 1;
  }
}
