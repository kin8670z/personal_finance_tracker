import assert from 'node:assert/strict';
import { KnownSymptom } from '../expected.mjs';

// Count user-visible feedback, including native alerts. Keep contents local to the page.
async function monitor(ctx) {
  await ctx.addInitScript(() => {
    const messages = [];
    const visible = new WeakMap();
    window.wp0Notices = messages;
    window.alert = value => messages.push(String(value));
    const observer = new MutationObserver(() => {
      for (const el of document.querySelectorAll('[role="alert"], [role="status"], #toast, .toast')) {
        const text = el.checkVisibility({ opacityProperty:true, visibilityProperty:true }) ? el.innerText.trim() : '';
        if (text && visible.get(el) !== text) messages.push(text);
        visible.set(el,text);
      }
    });
    observer.observe(document, { childList:true, subtree:true, attributes:true, characterData:true });
  });
}
export const corruptKeys = {
  todo:'todos', diary:'entries', recipes:'mine', fridge:'items', goals:'bucket',
  kid:'kids', books:'logs', places:'items', meds:'items', wish:'items'
};
export async function corrupt(env, name) {
  const key = 'argon_' + name + '_v1';
  await monitor(env.ctx);
  const peers = Object.keys(corruptKeys).filter(n => n !== name).map(n => 'argon_' + n + '_v1');
  await env.ctx.addInitScript(({k, peers}) => {
    for (const peer of peers) localStorage.setItem(peer, '{"fixture":true}');
    localStorage.setItem(k, '{');
    localStorage.setItem('argon_fixture_keeper', 'preserved');
  }, { k:key, peers });
  await env.go(name + '.html');
  assert.ok(await env.page.locator('body').innerText());
  const state = await env.page.evaluate(field => ({
    fallback: st[field], keeper: localStorage.argon_fixture_keeper, notices:[...wp0Notices]
  }), corruptKeys[name]);
  assert.ok(await env.page.evaluate(keys => keys.every(k => localStorage.getItem(k) === '{"fixture":true}'), peers));
  assert.deepEqual(state.fallback, []);
  assert.equal(state.keeper, 'preserved');
  if (!state.notices.length) throw new KnownSymptom('silent-fallback');
  assert.ok(state.notices.some(n => /복구|초기|손상|읽|오류/.test(n)));
}

export async function fullStorage(env) {
  await monitor(env.ctx);
  await env.ctx.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      if (window.wp0Full && this === localStorage) throw new DOMException('fixture quota', 'QuotaExceededError');
      return original.call(this,k,v);
    };
  });
  await env.go('recipes.html');
  await env.page.evaluate(() => { setTab('mine'); openMine(); });
  await env.page.locator('#mName').fill('합성 저장');
  await env.page.evaluate(() => { wp0Notices.length = 0; window.wp0Full = true; });
  await env.page.locator('#mSave').click();
  const observed = await env.page.evaluate(() => ({
    stored: JSON.parse(localStorage.argon_recipes_v1).mine.length,
    shown: document.querySelector('#grid')?.innerText.includes('합성 저장'),
    notices: [...wp0Notices]
  }));
  assert.equal(observed.stored, 0);
  if (observed.shown && !observed.notices.length) throw new KnownSymptom('phantom-save');
  assert.equal(observed.shown, false);
  assert.equal(observed.notices.length, 1);
}

export async function backup(env, mode) {
  if (mode === 'quota') {
    await env.ctx.addInitScript(() => {
      const set=Storage.prototype.setItem;
      window.wp0QuotaEnabled=false;window.wp0QuotaPosts=[];
      Storage.prototype.setItem=function(k,v){
        if(this===localStorage&&['fixture_ok','fixture_full','fixture_after'].includes(k)) {
          wp0QuotaPosts.push([k,v]);
          if(k==='fixture_full'&&wp0QuotaEnabled)throw new DOMException('fixture quota','QuotaExceededError');
        }
        return set.call(this,k,v);
      };
    });
  }
  await env.go('backup.html');
  if (mode === 'damaged') {
    const result = await env.page.evaluate(async () => {
      pending = { ls:{ fixture_ok:'1' }, hood:[{ id:'valid', data:'fixture-picture' },{}] };
      await applyRestore();
      return { local:localStorage.fixture_ok, pictures:await hdPics(), summary:document.querySelector('#restore').innerText };
    });
    assert.equal(result.local,'1');
    assert.deepEqual(result.pictures,[{ id:'valid', data:'fixture-picture' }]);
    if (/1개 항목 되살렸어요/.test(result.summary) && !/실패/.test(result.summary))
      throw new KnownSymptom('partial-restore-count');
    assert.match(result.summary,/1개 항목/);
    assert.match(result.summary,/사진.*1/);
    assert.match(result.summary,/1개.*실패/);
    assert.match(result.summary,/손상|형식|필수/);
    return;
  }
  if (mode === 'quota') {
    const input={app:'든든',kind:'full-backup',v:1,at:'2026-12-13T00:00:00Z',ls:{fixture_ok:'new',fixture_full:'second',fixture_after:'third'}};
    await env.page.evaluate(() => {localStorage.fixture_ok='before';localStorage.fixture_keeper='retained';wp0QuotaPosts.length=0;wp0QuotaEnabled=true;});
    const file={name:'quota-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))};
    const restoreButton=()=>env.page.locator('#restore button[onclick*=applyRestore]');
    const apply=async()=>{
      await env.page.locator('#file').setInputFiles(file);await restoreButton().waitFor({state:'visible'});
      await restoreButton().click();await restoreButton().click();
    };
    const observe=()=>env.page.evaluate(()=>({
      keys:['fixture_ok','fixture_full','fixture_after','fixture_keeper'].map(k=>localStorage.getItem(k)),
      calls:[...wp0QuotaPosts],summary:document.querySelector('#restore').innerText
    }));
    await apply();
    await env.page.waitForFunction(()=>document.querySelector('#restore [role=alert]') || /되살렸어요/.test(document.querySelector('#restore')?.innerText||''));

    const stopped=await observe();
    assert.deepEqual(stopped.calls,[['fixture_ok','new'],['fixture_full','second'],['fixture_ok','before']],JSON.stringify(stopped));
    assert.deepEqual(stopped.keys,['before',null,null,'retained']);
    assert.match(stopped.summary,/복원을 멈췄|실패/);
    assert.match(stopped.summary,/원본 백업 파일/);
    assert.doesNotMatch(stopped.summary,/되살렸어요/);
    // The same validated file must succeed when storage is available; always blocking is a fail.
    await env.page.evaluate(()=>{wp0QuotaEnabled=false;});
    await apply();
    await env.page.getByText(/3개 항목.*되살렸어요/).waitFor({state:'visible'});
    const success=await observe();
    assert.deepEqual(success.keys,['new','second','third','retained']);
    assert.deepEqual(success.calls.slice(-3),[['fixture_ok','new'],['fixture_full','second'],['fixture_after','third']]);
    return {stopped,success};
  }
  if (mode === 'device-choice') {
    const choice = env.page.getByRole('checkbox', { name:/기기 전용|기기.*포함|생활 코드/ });
    if (await choice.count() === 0 && await env.page.locator('#withMedia').count() === 1)
      throw new KnownSymptom('no-device-choice');
    assert.equal(await choice.isChecked(), false);
    await choice.check();
  }
  await env.page.evaluate(async () => {
    localStorage.setItem('argon_sync_v1', JSON.stringify({ token:'fixture-private', dk:'fixture-private' }));
    const db = await hdDB();
    await new Promise((resolve,reject) => {
      const tx = db.transaction('pics','readwrite');
      tx.objectStore('pics').put({ id:'fixture', data:'fixture-picture' });
      tx.oncomplete = resolve; tx.onerror = reject;
    });
    localStorage.setItem('argon_fixture_public','합성');
    localStorage.setItem('argon_sync_localbackup','fixture-private');
    localStorage.setItem('codes_local_v1','fixture-device');
    localStorage.setItem('webtoon_token_v1','fixture-webtoon');
    localStorage.setItem('lablog_local_v1','fixture-lab-data');
  });
  const ready = env.page.waitForEvent('download');
  await env.page.locator('#dlBtn').click();
  const download = await ready;
  const chunks = [];
  for await (const part of await download.createReadStream()) chunks.push(part);
  const file = Buffer.concat(chunks), data = JSON.parse(file);
  assert.equal(data.ls.argon_fixture_public,'합성');
  assert.equal(JSON.stringify(data).includes('fixture-private'), false);
  assert.deepEqual(data.hood, [{ id:'fixture', data:'fixture-picture' }]);
  if (mode === 'secret') {
    if (data.ls.webtoon_token_v1 === 'fixture-webtoon') throw new KnownSymptom('webtoon-secret-export');
    return assert.equal(JSON.stringify(data).includes('fixture-webtoon'),false);
  }
  if (mode === 'lab-default') {
    if (data.ls.lablog_local_v1 === 'fixture-lab-data') throw new KnownSymptom('lab-default-export');
    return assert.equal(data.ls.lablog_local_v1,undefined);
  }
  await env.page.evaluate(async () => {
    localStorage.removeItem('argon_fixture_public');
    const db = await hdDB();
    await new Promise((resolve,reject) => {
      const tx = db.transaction('pics','readwrite');
      tx.objectStore('pics').clear();
      tx.oncomplete = resolve; tx.onerror = reject;
    });
  });
  await env.page.locator('#file').setInputFiles({ name:'fixture.json', mimeType:'application/json', buffer:file });
  await env.page.locator('#restore button').last().waitFor();
  await env.page.evaluate(() => applyRestore());
  assert.equal(await env.page.evaluate(() => localStorage.argon_fixture_public),'합성');
  assert.deepEqual(await env.page.evaluate(() => hdPics()), data.hood);
  if (mode === 'device-choice') {
    assert.equal(data.ls.codes_local_v1, 'fixture-device');
    assert.equal(data.ls.lablog_local_v1, 'fixture-lab-data');
    return assert.equal(JSON.stringify(data).includes('fixture-webtoon'),false);
  }
  if (data.ls.codes_local_v1 === 'fixture-device') throw new KnownSymptom('device-default-export');
  assert.equal(data.ls.codes_local_v1, undefined);
}
