const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {createHash,createCipheriv,createDecipheriv,randomBytes}=require('node:crypto'),{gunzipSync}=require('node:zlib');
const root=fs.realpathSync(process.env.APP_ROOT), api=require(path.join(root,'api/sync.js'));
const pinned=__dirname;
const sha=x=>createHash('sha256').update(x).digest('hex');
const pinFiles=['expected.mjs','results.mjs','rt-sync.mjs','rt-plan.mjs','rt-contracts.mjs','flows.mjs','run.mjs'];
const filehash=(dir,files)=>Object.fromEntries(files.map(k=>[k,sha(fs.readFileSync(path.join(dir,k)))]));
const pinBefore=filehash(pinned,pinFiles), rows=[], states=[], wire={};
const start=Date.now();
function add(name,detail){rows.push({name,status:'PASS',detail});console.log('PASS',name,detail);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,ms=5500){for(const start=Date.now();Date.now()-start<ms;){try{if(await fn())return;}catch(e){if(!String(e).includes("Execution context was destroyed"))throw e;}await sleep(60);}throw Error('condition timed out '+fn);}
const state=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('argon_sync_v1')));
const doc=(p,id)=>p.evaluate(id=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('dd-sync-v2-safety',1);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onerror=reject;
 r.onsuccess=()=>{const d=r.result,t=d.transaction('accounts'),q=t.objectStore('accounts').get(id);q.onsuccess=()=>resolve(q.result);q.onerror=reject;t.oncomplete=()=>d.close()};
}),id);
const local=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const set=(p,k,v)=>p.evaluate(([k,v])=>localStorage.setItem(k,v),[k,v]);
const decoded=(blob,key)=>{
 const bytes=Buffer.from(blob.ct,'base64'),d=createDecipheriv('aes-256-gcm',Buffer.from(key,'base64'),Buffer.from(blob.iv,'base64'));
 d.setAuthTag(bytes.subarray(-16));const raw=Buffer.concat([d.update(bytes.subarray(0,-16)),d.final()]);
 return JSON.parse((raw[0]===31&&raw[1]===139?gunzipSync(raw):raw).toString());
};
const encrypted=(data,key)=>{
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',Buffer.from(key,'base64'),iv),p=Buffer.from(JSON.stringify({v:1,at:new Date().toISOString(),data}));
 return {iv:iv.toString('base64'),ct:Buffer.concat([c.update(p),c.final(),c.getAuthTag()]).toString('base64'),device:'synthetic'};
};
const expected={
 'RT-01.safety':'Both independent changes survive first conflict, one server and one local before resolution.',
 'RT-01.final':'Explicitly resolve then verify exact two keys across both independently profiled devices and server.',
 'RT-03.race':'One CAS accept and one stale reject for same revision, surviving exact server bytes.',
 'AUX-14.race':'Same CAS invariant across repeated fixture families.',
 'RT-04':'50/70/90% starting LS synthetic budget, normal remote apply and overflow preservation plus blocked unsafe push.',
 'RT-14.sync-contract':'Current v2 ping, input/auth/size handling; old wire compatibility is refused against loopback fixture, no mutation. Unrelated API routes remain original/pinned, not represented as run.'
};
module.exports=async()=>{
 const server=http.createServer(async (req,res)=>{
  const pp=new URL(req.url,'http://local').pathname;
  if(pp==='/api/sync'){
   try{
    if(req.method==='POST'){
     const raw=[];for await(const chunk of req)raw.push(chunk);req.body=JSON.parse(Buffer.concat(raw).toString());
     const end=res.end.bind(res);
     res.end=(b,...args)=>{const key=req.body.op+':'+res.statusCode;wire[key]=(wire[key]||0)+1;return end(b,...args)};
    }
    return await api(req,res);
   }catch(e){res.statusCode=500;res.end(JSON.stringify({error:'fixture wrapper failure'}));}
   return;
  }
  if(pp==='/fixture'){res.setHeader('content-type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><div id="sideNav"></div><script defer src="/sync.js"></script>');}
  if(pp==='/sync.js'){res.setHeader('content-type','application/javascript');return fs.createReadStream(path.join(root,'sync.js')).pipe(res);}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const rpc=async data=>{const r=await fetch(origin+'/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return [r.status,await r.json()];};
 const pull=async ctx=>{const [code,h]=await rpc({op:'pull',protocol:2,id:ctx.id,token:ctx.token});assert.equal(code,200);return h;};
 const contents=async ctx=>decoded(await pull(ctx),ctx.dk).data;
 let b;
 try{
  b=await chromium.launch({headless:true,executablePath:process.env.WP0_CHROMIUM||process.env.CHROMIUM||undefined,args:['--no-sandbox']});
  async function profile(quota){
   const c=await b.newContext({locale:'ko-KR',serviceWorkers:'block',viewport:{width:390,height:850}});states.push(c);
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   if(quota)await c.addInitScript(()=>{const original=Storage.prototype.setItem, remove=Storage.prototype.removeItem;
    const relevant=new Set(['argon_fixture_old','argon_fixture_a','argon_fixture_b','argon_fixture_pad','fixture_nonsync_pad']);
    const eventKey='wp0FixtureQuotaEvents';
    const record=event=>{
      const history=JSON.parse(sessionStorage.getItem(eventKey)||'[]');
      history.push(event); original.call(sessionStorage,eventKey,JSON.stringify(history));
    };
    Storage.prototype.setItem=function(k,v){
     const watch=this===localStorage&&window.fixtureLimit;
     if(watch){
      let used=String(v).length;for(let i=0;i<this.length;i++){const key=this.key(i);if(key!==k)used+=String(this.getItem(key)).length;}
      if(used>32000){if(relevant.has(k))record(['set',k,'quota']);throw new DOMException('synthetic storage capacity 32000','QuotaExceededError');}
     }
     const result=original.call(this,k,v);
     if(watch&&relevant.has(k))record(['set',k,'applied']);
     return result;
    };
    Storage.prototype.removeItem=function(k){
     const result=remove.call(this,k);
     if(this===localStorage&&window.fixtureLimit&&relevant.has(k))record(['remove',k,'applied']);
     return result;
    };
   });
   const p=await c.newPage();p.setDefaultTimeout(6500);await p.goto(origin+'/fixture');
   await p.waitForFunction(()=>!!window.argonSync);return {c,p};
  }
  async function create(p){
   await p.evaluate(()=>window.openSync());await p.locator('#sNew').click();await p.locator('#sPw').fill('synthetic-fixture-only');
   await p.locator('#sPw2').fill('synthetic-fixture-only');await p.locator('#sGo').click();await p.locator('#sSaved').check();await p.locator('#sDone').click();
   const ctx=await state(p);assert(ctx.id);return ctx;
  }
  const sync=(p,manual=false)=>p.evaluate(m=>window.argonSync.pull(m),manual);
  async function seedPeer(p,ctx){
   await set(p,'argon_sync_v1',JSON.stringify(ctx));await sync(p);await wait(async()=>!!(await doc(p,ctx.id))?.anchor);
  }
  async function edit(p,name,v){await set(p,name,v);await sync(p);}
  const a=await profile(),z=await profile();
  const aa=a.p, zz=z.p, acct=await create(aa);
  await seedPeer(zz,acct);
  await edit(aa,'argon_fixture_a','A');await wait(async()=> (await pull(acct)).rev===2);
  await edit(zz,'argon_fixture_b','B');await wait(async()=>!!(await doc(zz,acct.id))?.conflict);
  assert.deepEqual(await contents(acct),{argon_fixture_a:'A'});
  assert.equal(await local(aa,'argon_fixture_a'),'A');assert.equal(await local(zz,'argon_fixture_b'),'B');
  const conflict=(await doc(zz,acct.id)).conflict;
  assert.deepEqual(decoded(conflict.local,acct.dk).data,{argon_fixture_b:'B'});
  assert.deepEqual(decoded(conflict.remote,acct.dk).data,{argon_fixture_a:'A'});
  add('RT-01.safety',{serverA:true,localB:true,retainedConflictSnapshots:2});
  await zz.evaluate(()=>openSync());await zz.locator('#sReview').click();await zz.locator('#sResolve').waitFor();
  assert.equal(await zz.locator('#sChoice input').count(),0);
  zz.once('dialog',dlg=>dlg.accept());
  await zz.locator('#sResolve').click();
  await wait(async()=> (await pull(acct)).rev===3);
  await wait(async()=>await local(zz,'argon_fixture_a')==='A');
  await sync(aa,true);
  await wait(async()=>await local(aa,'argon_fixture_b')==='B');
  assert.deepEqual(await contents(acct),{argon_fixture_a:'A',argon_fixture_b:'B'});
  for(const p of [aa,zz])assert.deepEqual([await local(p,'argon_fixture_a'),await local(p,'argon_fixture_b')],['A','B']);
  add('RT-01.final',{bothProfilesExactlyTwoNamedRecords:true,serverRev:3,manualConfirmed:true});
  await a.c.close();await z.c.close();
  for(const pct of [50,70,90])for(const overflow of [false,true]){
   const a=await profile(),z=await profile(true),x=a.p,y=z.p,padKey=overflow?'fixture_nonsync_pad':'argon_fixture_pad';
   const padding='p'.repeat(pct*320);
   await set(x,'argon_fixture_old','old');await set(y,'argon_fixture_old','old');
   if(!overflow)await set(x,padKey,padding);
   await set(y,padKey,padding);
   const ctx=await create(x);await seedPeer(y,ctx);
   const startingPadding=await y.evaluate(k=>localStorage.getItem(k)?.length,padKey);
   assert.equal(startingPadding,pct*320);await y.evaluate(()=>window.fixtureLimit=true);
   // Build an exact v2 encrypted remote independent of the receiving browser.
   const newData={argon_fixture_a:'new',argon_fixture_b:overflow?'b'.repeat(32000):'b'};
   const [ack]=await rpc({protocol:2,op:'push',id:ctx.id,token:ctx.token,baseRev:1,mutationId:randomBytes(12).toString('hex'),blob:encrypted(newData,ctx.dk)});
   assert.equal(ack,200);
   const serverPushes=()=>Object.entries(wire).filter(([key])=>key.startsWith('push:')).reduce((n,[,count])=>n+count,0);
   const beforeOfferedPushes=serverPushes();
   await sync(y,true);
   let quotaMidApply=false;
   const events=()=>y.evaluate(()=>JSON.parse(sessionStorage.getItem('wp0FixtureQuotaEvents')||'[]'));
   if(overflow){
    await wait(async()=>!!(await doc(y,ctx.id))?.recovery);
    const d=(await doc(y,ctx.id)).recovery;
    assert.deepEqual(decoded(d.before,ctx.dk).data,{argon_fixture_old:'old'});assert.deepEqual(decoded(d.incoming,ctx.dk).data,newData);
    assert.equal(await local(y,'argon_fixture_old'),'old');assert.equal(await local(y,'argon_fixture_a'),null);assert.equal(await local(y,'argon_fixture_b'),null);
    assert.equal(await local(y,padKey),padding);
    const observed=await events();
    const quota=observed.findIndex(([op,key,outcome])=>op==='set'&&key==='argon_fixture_b'&&outcome==='quota');
    assert.ok(quota>0&&observed.slice(0,quota).some(([op,key,state])=>op==='set'&&key==='argon_fixture_a'&&state==='applied'),'failure did not occur after partial application');
    assert.ok(observed.slice(quota+1).some(([op,key,state])=>op==='remove'&&key==='argon_fixture_a'&&state==='applied'),'partial write not compensated');
    quotaMidApply=true;
    await set(y,'argon_fixture_posterror','held locally');await sync(y,true);
    assert.equal(await local(y,'argon_fixture_posterror'),'held locally');
    // Observe the original auto-push timing window too, not only a manual immediate retry.
    await sleep(3200);
   }else{
    await wait(async()=> (await doc(y,ctx.id))?.rev===2);
    assert.deepEqual([await local(y,'argon_fixture_old'),await local(y,padKey),await local(y,'argon_fixture_a'),await local(y,'argon_fixture_b')],[null,null,'new','b']);
    const observed=await events();
    assert.equal(observed.filter(([op,,status])=>op==='set'&&status==='applied').length,2);
    assert.ok(observed.every(e=>e[2]!=='quota'));

   }
   assert.deepEqual(await contents(ctx),newData);assert.equal((await pull(ctx)).rev,2);
   assert.equal(serverPushes(),beforeOfferedPushes,'receiving client offered an unintended push');
   add('RT-04.'+pct+(overflow?'-full':'-ok'),{syntheticLimit:32000,startingPadding,quotaMidApply,clientPushes:serverPushes()-beforeOfferedPushes,overflowPreserved:overflow,expectedRemoteRev:2});
   await a.c.close();await z.c.close();
  }
  const q=await profile(), ctx=await create(q.p);
  const before=(await pull(ctx));
  const ping=await fetch(origin+'/api/sync?op=ping');assert.equal((await ping.json()).ping,'PONG');
  assert.equal((await fetch(origin+'/api/sync?op=meta&id=invalid')).status,400);
  assert.equal((await rpc({op:'pull',id:ctx.id,protocol:2,token:'synthetic-wrong-local-token'}))[0],403);
  assert.equal((await rpc({op:'pull',id:ctx.id,token:ctx.token}))[0],426);
  assert.equal((await rpc({op:'pull',id:ctx.id,protocol:2}))[0],403);
  const tooBig={...encrypted({},ctx.dk),ct:'a'.repeat(3*1024*1024+4)};
  assert.equal((await rpc({op:'create',id:'B'.repeat(16),protocol:2,tokenHash:'0'.repeat(64),blob:tooBig}))[0],413);
  assert.equal((await rpc({op:'push',id:ctx.id,baseRev:1,protocol:2,token:ctx.token,mutationId:randomBytes(12).toString('hex'),blob:tooBig}))[0],413);
  assert.equal((await rpc({op:'push',id:ctx.id,baseRev:1,protocol:2,token:ctx.token,mutationId:randomBytes(12).toString('hex'),blob:{ct:'invalid'}}))[0],400);
  assert.deepEqual(await pull(ctx),before);
  add('RT-14.sync-contract',{ping:true,invalidID:400,invalidToken:403,legacyWire:426,oversize:413,missingIV:400,serverUnchanged:true,originalNonSyncCases:'not run'});
  async function race(ctx){
   const baseRev=(await pull(ctx)).rev;
   const request=(v)=>rpc({protocol:2,op:'push',baseRev,id:ctx.id,token:ctx.token,mutationId:randomBytes(12).toString('hex'),blob:encrypted({argon_fixture_race:v},ctx.dk)});
   const [a,b]=await Promise.all([request('left'),request('right')]);
   assert.deepEqual([a[0],b[0]].sort(),[200,409]);
   const rejected=a[0]===409?a:b;assert.equal(rejected[1].code,'REVISION_CONFLICT');
   const latest=await pull(ctx);assert.equal(latest.rev,baseRev+1);
   assert.deepEqual(decoded(latest,ctx.dk).data,{argon_fixture_race:a[0]===200?'left':'right'});
  }
  const mutate=(op,baseRev,blob)=>rpc({protocol:2,op,baseRev,id:ctx.id,token:ctx.token,mutationId:randomBytes(12).toString('hex'),...(blob?{blob}:{})});
  assert.equal((await mutate('push',1,encrypted({argon_fixture_race:'base'},ctx.dk)))[0],200);
  const batch=await Promise.all([...Array.from({length:50},(_,i)=>mutate('push',2,encrypted({argon_fixture_race:'edit-'+i},ctx.dk))),mutate('restore',2)]);
  const success=batch.findIndex(([status])=>status===200);assert.notEqual(success,-1);
  for(const [index,[status,body]] of batch.entries()){
    assert.equal(status,index===success?200:409);assert.equal(body.rev,3);
    if(index!==success)assert.equal(body.code,'REVISION_CONFLICT');
  }
  const head=await pull(ctx);assert.equal(head.rev,3);
  assert.deepEqual(decoded(head,ctx.dk).data,success===50?decoded(before,ctx.dk).data:{argon_fixture_race:'edit-'+success});
  const [after,ack]=await mutate('restore',3);assert.equal(after,200);assert.equal(ack.rev,4);
  const restored=await pull(ctx);assert.equal(restored.rev,4);
  assert.deepEqual(decoded(restored,ctx.dk).data,{argon_fixture_race:'base'});
  add('RT-03.race',{realRedis:true,simultaneousPushes:50,simultaneousRestore:1,oneWinner:true,previousRestored:true});
  for(let i=0;i<8;i++)await race(ctx);
  add('AUX-14.race',{realRedis:true,eightAdditionalPairs:8});
 }catch(e){
  rows.push({status:'FAIL',detail:String(e),stack:e.stack});throw e;
 }finally{
  assert.deepEqual(filehash(pinned,pinFiles),pinBefore);
  fs.writeFileSync(process.env.WP0_REPORT,JSON.stringify({nonce:process.env.WP0_NONCE,appTree:process.env.WP0_APP_TREE,pinSha:process.env.WP0_SOURCE_SHA,elapsedMs:Date.now()-start,candidateSourceHashes:filehash(root,['api/sync.js','sync.js']),pinnedUnchanged:pinBefore,expected,rows,wire},null,2)+'\n',{flag:'wx'});
  await b?.close();server.close();
 }
};
