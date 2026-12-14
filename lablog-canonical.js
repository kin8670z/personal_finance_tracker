/* Synthetic structural experiment only. This code never writes to legacy localStorage. */
(() => {
'use strict';
const database='dndn_lab_canonical_v2', store='exam_records', protocol=1;
const sourceKey=Object.freeze({device:'lablog_local_v1',shared:'argon_lablog_v1'});
const checkScope=s=>{if(!Object.hasOwn(sourceKey,s))throw Error('invalid scope');return s;};
const canon=x=>x&&typeof x==='object'?(Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]))):x;
const serial=x=>JSON.stringify(canon(x));
const clone=x=>structuredClone(x);
function request(r){return new Promise((ok,bad)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)})}
function open(){
 return new Promise((ok,bad)=>{
  const r=indexedDB.open(database,protocol);
  r.onupgradeneeded=()=>r.result.createObjectStore(store,{keyPath:['scope','id']});
  r.onerror=()=>bad(r.error);r.onblocked=()=>bad(Error('storage blocked'));
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
async function transact(mode,action){
 const db=await open();
 try{
  const tx=db.transaction(store,mode), s=tx.objectStore(store);
  const done=new Promise((ok,bad)=>{tx.oncomplete=ok;tx.onabort=()=>bad(tx.error||Error('storage aborted'));tx.onerror=()=>{}});
  done.catch(()=>{});
  try{const result=await action(s,tx);await done;return result;}
  catch(e){try{tx.abort()}catch{};await done.catch(()=>{});throw e;}
 }finally{db.close()}
}
const legacyId=n=>'legacy:'+n;
const visible=e=>!e.tombstone;
async function list(scope){checkScope(scope);return transact('readonly',async s=>(await request(s.getAll())).filter(e=>e.scope===scope&&visible(e)))}
async function add(scope,fields){
 checkScope(scope);
 if(!fields||typeof fields!=='object'||Array.isArray(fields))throw Error('invalid record');
 return committed(transact('readwrite',async s=>{
  const id='new:'+crypto.randomUUID(), e={scope,id,rev:1,tombstone:false,record:{...clone(fields),id}};
  await request(s.add(e));return e;
 }));
}
async function mutate(scope,id,expectedRev,mode,fields){
 checkScope(scope);
 if(typeof id!=='string'||!Number.isSafeInteger(expectedRev)||expectedRev<1||!['edit','delete'].includes(mode) ||
 (mode==='edit'&&(!fields||typeof fields!=='object'||Array.isArray(fields))))throw Error('invalid edit');
 return committed(transact('readwrite',async s=>{
  const current=await request(s.get([scope,id]));
  if(!current||current.tombstone||current.rev!==expectedRev)throw Error('stale record; retain draft');
  const next={...current,rev:current.rev+1,tombstone:mode==='delete',record:mode==='delete'?null:{...current.record,...clone(fields),id:current.record.id}};
  await request(s.put(next));return next;
 }));
}
function parseLegacy(raw){
 if(raw===null)return {present:false,rows:[]};
 if(raw.length>2*1024*1024)throw Error('legacy snapshot exceeds prototype limit');
 let v;try{v=JSON.parse(raw)}catch{throw Error('invalid legacy JSON; no write')}
 if(!v||!Array.isArray(v.items))throw Error('invalid legacy shape; no write');
 const seen=new Set();
 for(const row of v.items){
  if(!row||!Number.isSafeInteger(row.id)||row.id<=0||seen.has(row.id))throw Error('invalid or duplicate legacy ID; no write');
  seen.add(row.id);
 }
 return {present:true,rows:v.items};
}
async function digest(x){const out=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x));return Array.from(new Uint8Array(out)).map(v=>v.toString(16).padStart(2,'0')).join('')}
async function inspectLegacy(scope){
 checkScope(scope);
 const raw=localStorage.getItem(sourceKey[scope]), {present,rows}=parseLegacy(raw), sha=await digest(JSON.stringify(raw));
 return transact('readonly',async s=>{
  const canonical=(await request(s.getAll())).filter(e=>e.scope===scope), byId=new Map(canonical.map(e=>[e.id,e]));
  const candidates=[], unchanged=[], divergent=[], tombstoned=[], oldIds=new Set(rows.map(r=>legacyId(r.id)));
  for(const row of rows){
   const e=byId.get(legacyId(row.id));
   if(!e)candidates.push(clone(row));
   else if(e.tombstone)tombstoned.push(row.id);
   else if(serial(e.record)===serial(row))unchanged.push(row.id);
   else divergent.push(row.id);
  }
  const missing=canonical.filter(e=>visible(e)&&e.id.startsWith('legacy:')&&!oldIds.has(e.id)).map(e=>e.record.id);
  return {scope,present,sha,candidates,unchanged,divergent,tombstoned,missing};
 });
}
async function importSelected(scope, reviewedDigest, selectedIds){
 checkScope(scope);
 if(!/^[a-f0-9]{64}$/.test(reviewedDigest)||!Array.isArray(selectedIds)||new Set(selectedIds).size!==selectedIds.length||selectedIds.some(id=>!Number.isSafeInteger(id)||id<=0))throw Error('invalid review');
 // Capture a single immutable reviewed snapshot. The old writer does not share a lock.
 // Re-read within the IDB transaction and again before returning to abort if it changed
 // during this operation. After commit, legacy changes still cannot modify canonical rows.
 const raw=localStorage.getItem(sourceKey[scope]), {present,rows}=parseLegacy(raw);
 if(!present||await digest(JSON.stringify(raw))!==reviewedDigest)throw Error('legacy source changed; review again');
 const byId=new Map(rows.map(row=>[row.id,row]));
 return committed(transact('readwrite',async (s,tx)=>{
  const assertSource=()=>{if(localStorage.getItem(sourceKey[scope])!==raw){tx.abort();throw Error('legacy source changed; review again');}};
  assertSource();
  const staged=[];
  for(const n of selectedIds){
   const row=byId.get(n), id=legacyId(n), existing=await request(s.get([scope,id]));
   if(!row||existing)throw Error('selection is absent or already resolved; review again');
   staged.push({scope,id,rev:1,tombstone:false,record:clone(row),...(scope==='shared'?{restoredUnverified:true}:{})});
  }
  for(const e of staged)await request(s.add(e));
  assertSource();
  return staged.length;
 }));
}
// Explicit full protected backup. Local consent, transport credentials and legacy
// localStorage are deliberately not part of this schema. Backups may contain private
// exam data; callers should show an export warning and keep files entirely local.
const backupKind='dndn-lab-protected', backupVersion=1, maxBackup=8*1024*1024, maxRows=10000;
const metrics=new Set(['sbp','dbp','glucose','tc','ldl','hdl','tg','ast','alt','wt','waist']);
function ownKeys(x, names){
 return x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k));
}
function jsonCompatible(value, depth=0){
 if(depth>24) return false;
 if(value===null||typeof value==='string'||typeof value==='boolean')return true;
 if(typeof value==='number')return Number.isFinite(value);
 if(Array.isArray(value))return value.every(x=>jsonCompatible(x,depth+1));
 if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return false;
 return Object.entries(value).every(([k,v])=>!['__proto__','prototype','constructor'].includes(k)&&jsonCompatible(v,depth+1));
}
function validRecordId(id){
 if(typeof id!=='string')return false;
 if(/^legacy:[1-9]\d*$/.test(id))return Number.isSafeInteger(Number(id.slice(7)));
 return /^new:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
}
function validDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00.000Z');
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
}
function validateBackup(file){
 if(!ownKeys(file,['kind','v','entries'])||file.kind!==backupKind||file.v!==backupVersion||!Array.isArray(file.entries)||file.entries.length>maxRows)throw Error('올바른 검진 보호 백업 파일이 아니에요.');
 if(!jsonCompatible(file)||new TextEncoder().encode(JSON.stringify(file)).length>maxBackup)throw Error('검진 백업 형식 또는 크기를 확인해 주세요.');
 const seen=new Set();
 for(const e of file.entries){
  if(!ownKeys(e,['scope','id','rev','tombstone','record'])||!Object.hasOwn(sourceKey,e.scope)||!validRecordId(e.id)||
   !Number.isSafeInteger(e.rev)||e.rev<1||e.rev>=Number.MAX_SAFE_INTEGER||typeof e.tombstone!=='boolean')throw Error('보호 기록의 영역·ID·버전을 확인해 주세요.');
  const identity=e.scope+'\u0000'+e.id;
  if(seen.has(identity))throw Error('백업에 같은 영역과 ID의 기록이 중복됐어요.');
  seen.add(identity);
  if(e.tombstone){if(e.record!==null)throw Error('삭제 기록에 본문이 들어 있어요.');continue;}
  const r=e.record, id=e.id.startsWith('legacy:')?Number(e.id.slice(7)):e.id;
  if(!r||typeof r!=='object'||Array.isArray(r)||r.id!==id||!validDate(r.date)||
   ['org','memo'].some(k=>Object.hasOwn(r,k)&&r[k]!==null&&typeof r[k]!=='string')||
   Object.entries(r).some(([k,v])=>metrics.has(k)&&v!==null&&v!==''&&(typeof v!=='number'&&!(typeof v==='string'&&v.trim()&&Number.isFinite(Number(v))))))throw Error('백업의 검진 날짜 또는 기록 형식을 확인해 주세요.');
 }
 return clone(file.entries);
}
const backupEntry=({scope,id,rev,tombstone,record})=>({scope,id,rev,tombstone,record});
async function exportBackup(){
 return transact('readonly',async s=>{
  const file={kind:backupKind,v:backupVersion,entries:(await request(s.getAll())).map(backupEntry)};
  validateBackup(file);
  return file;
 });
}
async function restoreBackup(file){
 // Synchronous validation and snapshot before entering any IndexedDB transaction.
 // Inserting only missing IDs means even a newer backup cannot replace local data
 // or turn an active record into a tombstone. A missing tombstone does get preserved.
 const entries=validateBackup(file);
 return committed(transact('readwrite',async s=>{
  const summary={added:0,unchanged:0,conflicts:[],quarantined:0,tombstones:0};
  for(const e of entries){
   const here=await request(s.get([e.scope,e.id]));
   if(here){
    if(serial(backupEntry(here))===serial(e))summary.unchanged++;
    else summary.conflicts.push({scope:e.scope,id:e.id,currentRev:here.rev,backupRev:e.rev,currentDeleted:here.tombstone,backupDeleted:e.tombstone});
    continue;
   }
   // File data cannot convey permission to send. Even an imported shared-scope
   // record remains local pending a separate provenance/consent flow.
   await request(s.add(e.scope==='shared'?{...e,restoredUnverified:true}:e));
   summary.added++;
   if(e.scope==='shared')summary.quarantined++;
   if(e.tombstone)summary.tombstones++;
  }
  return summary;
 }));
}
let channel=null;
try{channel=new BroadcastChannel('dd-lab-protected');}catch{}
function notify(){window.dispatchEvent(new Event('dd:lab-protected-change'));}
if(channel)channel.onmessage=notify;
async function committed(job){const result=await job;notify();channel?.postMessage('changed');return result;}
const sorted=entries=>entries.slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
async function readVisible(){return transact('readonly',async s=>(await request(s.getAll())).filter(visible));}
function sharedFile(entries){return {kind:backupKind,v:backupVersion,entries};}
function normalizeWire(entries){
 const rows=validateBackup(sharedFile(entries));
 if(rows.some(e=>e.scope!=='shared'))throw Error('공유 영역이 아닌 기록은 적용하지 않았어요.');
 return sorted(rows);
}
const project=rows=>sorted(rows.filter(e=>e.scope==='shared'&&!e.restoredUnverified).map(backupEntry));
async function sharedProjection(){return transact('readonly',async s=>project(await request(s.getAll())));}
function validateSharedTransition(all, expected, next, reviewed) {
 const here=project(all);
 if(serial(here)!==serial(expected))throw Error('다른 탭에서 검진 기록을 변경했어요.');
 const byId=new Map(all.filter(e=>e.scope==='shared').map(e=>[e.id,e]));
 const desired=new Map(next.map(e=>[e.id,e]));
 for(const e of here)if(!desired.has(e.id))throw Error('누락된 검진 기록은 삭제하지 않았어요.');
 for(const e of next){
  const old=byId.get(e.id);
  if(old?.restoredUnverified && !reviewed.some(x=>serial(x)===serial(backupEntry(old))))throw Error('복원한 검진 기록과 겹쳐 적용을 중지했어요.');
  if(old && !old.restoredUnverified && (old.rev>e.rev || (old.tombstone&&!e.tombstone) || (old.rev===e.rev && serial(old)!==serial(e))))throw Error('검진 기록의 보호 버전이 맞지 않아요.');
 }
 return byId;
}
async function quarantinedShared(){return transact('readonly',async s=>sorted((await request(s.getAll())).filter(e=>e.scope==='shared'&&e.restoredUnverified).map(backupEntry)));}
async function preflightShared(expected,incoming,reviewed=[]){
 const before=normalizeWire(expected), next=normalizeWire(incoming);
 await transact('readonly',async s=>validateSharedTransition(await request(s.getAll()),before,next,normalizeWire(reviewed)));
}
async function applyVerifiedShared(expected,incoming,reviewed=[]){
 const before=normalizeWire(expected), next=normalizeWire(incoming);
 return committed(transact('readwrite',async s=>{
  const byId=validateSharedTransition(await request(s.getAll()),before,next,normalizeWire(reviewed));
  for(const e of next){
   const old=byId.get(e.id);
   if(old?.restoredUnverified){
    // The exact reviewed local-only variant is archived before this transaction;
    // atomically retain a readable device copy before installing the shared row.
    const existing=await request(s.get(['device',old.id]));
    const local={...backupEntry(old),scope:'device'};
    if(!existing){
     await request(s.add(local));
    }else if(!old.tombstone && serial(backupEntry(existing))!==serial(local)){
     const id='new:'+crypto.randomUUID();
     await request(s.add({scope:'device',id,rev:1,tombstone:false,record:{...old.record,id}}));
    }
   }
   if(!old || serial(old)!==serial(e))await request(s.put(e));
  }
 }));
}
window.DDLabCanonical=Object.freeze({list,add,mutate,inspectLegacy,importSelected,readVisible,sharedProjection,quarantinedShared,normalizeWire,preflightShared,applyVerifiedShared,exportBackup,restoreBackup});
})();
