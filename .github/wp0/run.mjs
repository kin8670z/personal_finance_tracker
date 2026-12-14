import { strictTest } from './strict-sync-run.mjs';
import { pwaTest, closePwa } from './strict-pwa-adapter.mjs';
import { assertExpectationDelta, assertStrictInventory } from './strict-delta.mjs';
import { expected as originalExpected } from './expected-prior.mjs';
import { expected } from './expected.mjs';
import { classify, complete } from './results.mjs';
import { flows } from './flows.mjs';
import { plan } from './rt-plan.mjs';
import { screen } from './rt-screens.mjs';

const numbers = Array.from({ length:15 }, (_, i) => String(i+1).padStart(2,'0'));
const auxiliary = numbers.map(n => 'AUX-' + n), required = numbers.map(n => 'RT-' + n);
const fresh = () => ({ pass:0, expected:0, fail:0, missing:0, review:0 });
const scheduled = new Set();
const actualAttempts=[];
assertExpectationDelta(originalExpected,expected);
const results = new Map([...required,...auxiliary].map(id => [id,fresh()]));
// Plan before loading browser/style dependencies so setup failures leave real missing counts.
const group = id => id.split('.')[0];
const themes = id => ['AUX-12','AUX-13','AUX-14','AUX-15'].includes(id) ? [false] : [false,true];
for (const c of plan(null)) results.get(group(c.id)).missing++;
results.get('RT-09').missing += 434;
for (const id of auxiliary) results.get(id).missing = ['AUX-01','AUX-02'].includes(id) ? 217 : themes(id).length;

function record(id, error) {
  scheduled.add(id);
  const counts = results.get(group(id));
  const status = classify(id,error);
  counts[status]++;
  counts.missing--;
  if (status === 'fail' || status === 'review') console.log(id,status);
}

async function attempt(id, test) {
  actualAttempts.push(id);
  try { await strictTest(id,()=>pwaTest(id,test)); record(id); }
  catch (e) { record(id, e ?? Error('unknown failure')); }
}

let env;
try {
  const { start, initialLoad } = await import('./environment.mjs');
  env = await start();
  if (env.screens.length !== 217) throw Error('review screen inventory');
  await env.withPage(async ({go,page}) => {
    await go('today.html');
    const styled = await page.evaluate(() => {
      const el = document.createElement('div');
      el.className = 'w-9'; document.body.append(el);
      const width = getComputedStyle(el).width; el.remove();
      return width === '36px';
    });
    if (!styled) throw Error('missing utility CSS');
  });
  for (const c of plan(env)) await attempt(c.id,c.test);
  for (const dark of [false,true]) {
    const id = dark ? 'AUX-02':'AUX-01';
    const queue = [...env.screens];
    async function worker() {
      while (queue.length) {
        const name = queue.shift();
        const rtId = 'RT-09.' + name.replace('.html','') + (dark ? '-dark':'-light');
        // Share the navigation, but only award each assertion to its own suite.
        let active = id;
        try {
          await env.withPage(async context => {
            await initialLoad(context,name);
            if (context.errors.length) throw Error('initial page error');
            record(id);
            active = rtId;
            await screen(context,name,dark);
          },{dark});
          record(rtId);
        } catch (e) { record(active,e); }
      }
    }
    await Promise.all(Array.from({length:3},worker));
  }
  for (const id of auxiliary.slice(2)) for (const dark of themes(id))
    await attempt(id, () => env.withPage(context => flows[id](context,dark),
      { dark, worker:id === 'AUX-12' || id === 'AUX-13' }));
} catch { process.exitCode = 1; }
finally {
  if (env) await env.close();
  await closePwa();
  try { assertStrictInventory(actualAttempts); } catch(e) { console.error(e.message); process.exitCode=1; }
  for (const id of expected.keys()) {
    if (scheduled.has(id)) continue;
    console.log(id,'baseline-not-run');
    process.exitCode = 1;
  }
  for (const [suite,ids] of [['RT',required],['AUX',auxiliary]]) {
    const total = fresh();
    for (const id of ids) {
      const counts = results.get(id);
      console.log(id,format(counts));
      for (const k of Object.keys(total)) total[k] += counts[k];
      if (!complete(counts)) process.exitCode = 1;
    }
    console.log(suite,format(total));
  }
}
function format(counts) {
  return Object.entries(counts).map(([status,n]) => status+'='+n).join(' ');
}
