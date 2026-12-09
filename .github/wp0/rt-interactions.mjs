import assert from 'node:assert/strict';
import { flows } from './flows.mjs';
import { KnownSymptom } from './expected.mjs';

export async function lateResult(env, view) {
  if (view === 'close') return flows['AUX-11'](env);
  const recipe = view === 'recipes';
  const items = ['100','200'].map((id,i) => ({ id, name:'fixture-' + i, steps:[] }));
  if (recipe) await env.page.route('**/api/recipe?op=list', r => r.fulfill({ json:{ items } }));
  await env.go(view + '.html');
  if (recipe) await env.page.waitForFunction(() => all?.length === 2);
  const requests = [];
  let arrived;
  await env.page.route(recipe ? '**/api/recipe?op=get*' : '**/api/dict?*', route => { requests.push(route); arrived(); });
  for (let i=0; i<2; i++) {
    const started = new Promise(resolve => { arrived = resolve; });
    await env.page.evaluate(({recipe,i}) => {
      window.wp0Replies ||= [];
      wp0Replies.push(recipe ? openDetail(i ? '200':'100') : search(i ? 'second':'first'));
    }, {recipe,i});
    await Promise.race([started, new Promise((_,reject) => setTimeout(() => reject(Error('request missing')),8000))]);
  }
  assert.equal(requests.length, 2);
  const output = env.page.locator(recipe ? '#dBody' : '#result');
  for (const i of [1,0]) {
    await requests[i].fulfill({ json: recipe ? { item:items[i] } : { notFound:true } });
    await env.page.evaluate(i => wp0Replies[i], i);
    if (i === 1) assert.match(await output.innerText(), recipe ? /fixture-1/ : /second/);
  }
  const text = await output.innerText();
  if (text.includes(recipe ? 'fixture-0' : 'first') && !text.includes(recipe ? 'fixture-1' : 'second'))
    throw new KnownSymptom('stale-detail');
  assert.ok(text.includes(recipe ? 'fixture-1' : 'second'));
}

export async function keyboard(env, control, key) {
  await env.go('recipes.html');
  const {page} = env;
  let target;
  if (control === 'tab') target = page.locator('#tabs').getByText('우리 집');
  if (control === 'chip') {
    await page.evaluate(() => setTab('fridge'));
    target = page.locator('#fQuick [role=button]').first();
  }
  if (control === 'confirm') {
    await page.evaluate(() => {
      setTab('mine'); openMine(); document.querySelector('#mName').value = 'fixture'; saveMine();
      return openDetail('m' + st.mine[0].id);
    });
    target = page.locator('#dBody').getByText('삭제',{ exact:true });
  }
  await target.focus();
  const actionState = () => page.evaluate(control => control === 'tab' ? st.tab === 'mine' :
    control === 'chip' ? st.fridge.length === 1 :
    document.querySelector('#dBody [data-sure="1"]') !== null, control);
  assert.equal(await actionState(), false);
  await target.evaluate(el => {
    window.wp0Clicks = 0;
    el.addEventListener('click', () => window.wp0Clicks++, true);
    el.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', isComposing:true, bubbles:true }));
  });
  assert.equal(await page.evaluate(() => wp0Clicks),0);
  assert.equal(await actionState(),false);
  const before = await page.evaluate(() => scrollY);
  await target.press(key);
  await page.waitForTimeout(250);
  const [clicks,scroll] = await page.evaluate(() => [wp0Clicks, scrollY]);
  const acted = await actionState();
  if (!clicks && !acted) {
    await target.dispatchEvent('click');
    assert.ok(await actionState());
    throw new KnownSymptom(scroll === before ? 'key-inactive' : 'key-scroll');
  }
  assert.equal(clicks,1); assert.ok(acted); assert.equal(scroll,before);
  if (control === 'confirm') {
    await target.press(key);
    assert.equal(await page.evaluate(() => st.mine.length),0);
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#sideNav.open').count(),0);
}
