import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { differentKeys, startup, applyLimit } from './rt-sync.mjs';
import { race, brief } from './rt-contracts.mjs';
import { backup, corrupt, corruptKeys, fullStorage } from './rt-storage.mjs';
import { offline, update, themeFromMenu, fallbackMenu, replaceOpenMenu } from './rt-screens.mjs';
import { keyboard, lateResult } from './rt-interactions.mjs';
import { outputCases } from './rt-output.mjs';

export function plan(environment) {
  const cases = [];
  const add = (id, test) => cases.push({ id, test });
  const browser = (id, test, options) => add(id, () => environment.withPage(test, options));
  for (const phase of ['safety','final']) add('RT-01.' + phase, () => differentKeys(environment, phase));
  for (const resource of ['sync.js','nav.html']) for (const ms of [0,500,1500,3000])
    browser('RT-02.' + resource.split('.')[0] + '-' + ms, env => startup(env,resource,ms));
  add('RT-03.race',race);
  for (const percent of [50,70,90]) for (const overflow of [false,true])
    browser('RT-04.' + percent + (overflow ? '-full':'-ok'), env => applyLimit(env,percent,overflow));
  for (const mode of ['export','damaged','quota','device-choice','secret','lab-default']) browser('RT-05.' + mode, env => backup(env,mode));
  browser('RT-06.full',fullStorage);
  browser('RT-07.update',env => update(environment,env),{ worker:true });
  browser('RT-08.cold',offline,{ worker:true });
  for (const dark of [false,true]) {
    const theme = dark ? 'dark' : 'light';
    browser('RT-09.menu-theme-' + theme, env => themeFromMenu(env,dark), {dark});
    for (const failure of ['http','markup','init','script']) {
      browser('RT-09.fallback-' + failure + '-' + theme, env => fallbackMenu(env,failure), {dark});
    }
    browser('RT-09.replace-open-' + theme, replaceOpenMenu, {dark});
  }
  for (const key of Object.keys(corruptKeys)) browser('RT-10.' + key, env => corrupt(env,key));
  for (const [id, test] of Object.entries(outputCases)) {
    browser('RT-11.' + id, test);
    browser('RT-11.' + id + '-dark', test, { dark:true });
  }
  for (const view of ['close','recipes','dict']) browser('RT-12.' + view, env => lateResult(env,view));
  for (const control of ['tab','chip','confirm']) for (const key of ['Enter','Space'])
    browser('RT-13.' + control + '-' + key, env => keyboard(env,control,key));
  browser('RT-13.escape',async ({page,go}) => {
    await go('recipes.html');
    await page.locator('#sideNav [data-edit]').waitFor({ state:'attached' });
    await page.evaluate(() => openSideNav());
    assert.equal(await page.locator('#sideNav.open').count(),1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#sideNav.open').count(),0);
  });
  add('RT-14.contract', () => {
    const child = spawnSync(process.execPath, ['--input-type=module','-e',
      "import {contract} from './rt-contracts.mjs';await contract()"], {
      cwd:fileURLToPath(new URL('.',import.meta.url)), stdio:'ignore', timeout:10000, env:{}
    });
    assert.equal(child.status,0);
  });
  add('RT-15.brief',brief);
  return cases;
}
