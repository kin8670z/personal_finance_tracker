import { classify, complete } from './results.mjs';
import { flows } from './flows.mjs';

const numbers = Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0'));
const auxiliary = numbers.map(number => 'AUX-' + number);
// Required audit scenarios stay missing until a verified test executes their criteria.
const required = numbers.map(number => 'RT-' + number);
const results = new Map([...required, ...auxiliary].map(id =>
  [id, { pass: 0, expected: 0, fail: 0, missing: 1, review: 0 }]));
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
  for (const id of auxiliary) {
    const dark = id === 'AUX-02';
    if (id === 'AUX-01' || dark) {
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
      const themes = ['AUX-12', 'AUX-13', 'AUX-14', 'AUX-15'].includes(id) ? [false] : [false, true];
      results.get(id).missing = themes.length;
      for (const theme of themes) {
        await run(id, () => environment.withPage(env => flows[id](env, theme),
          { dark: theme, worker: id === 'AUX-12' || id === 'AUX-13' }));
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
