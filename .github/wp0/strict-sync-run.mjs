import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {assertFreshRuntime} from './strict-attestation.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const appRoot=fs.realpathSync(process.env.WP0_APP_ROOT || path.resolve(here,'../..'));
const syncCases=Object.freeze([
 'RT-01.safety','RT-01.final','RT-03.race',
 ...[50,70,90].flatMap(p=>['ok','full'].map(k=>'RT-04.'+p+'-'+k)),
 'AUX-14','RT-14.contract',
]);
const use=new Set(syncCases);
const map={'AUX-14':'AUX-14.race','RT-14.contract':'RT-14.sync-contract'};
const sha=/^[0-9a-f]{40}$/;
function evidence() {
  const env=Object.fromEntries(['PATH','HOME','TMPDIR','LD_LIBRARY_PATH','REDIS_SERVER','WP0_CHROMIUM','CHROMIUM','PLAYWRIGHT_BROWSERS_PATH'].flatMap(k=>process.env[k]===undefined?[]:[[k,process.env[k]]]));
  const git=spawnSync('git',['-C',appRoot,'rev-parse','HEAD^{tree}'],{env,encoding:'utf8'});
  assert.ifError(git.error); assert.equal(git.status,0,'candidate app root must be a tracked checkout');
  const appTree=git.stdout.trim(); assert.match(appTree,sha);
  const pinSha=process.env.WP0_SOURCE_SHA; assert.match(pinSha??'',sha,'require immutable workflow harness SHA');
  const nonce=randomBytes(16).toString('hex');
  const expectedHashes=Object.fromEntries(['api/sync.js','sync.js'].map(k=>[k,
    createHash('sha256').update(fs.readFileSync(path.join(appRoot,k))).digest('hex')]));
  const outputDir=fs.mkdtempSync(path.join(os.tmpdir(),'wp0-strict-results-'));
  const output=path.join(outputDir,'report.json');
  try {
    const c=spawnSync(process.execPath,[path.join(here,'strict-local-redis.mjs')],{
      cwd:here, stdio:'inherit', timeout:90000,
      env:{...env, APP_ROOT:appRoot, WP0_NONCE:nonce, WP0_APP_TREE:appTree, WP0_SOURCE_SHA:pinSha, WP0_REPORT:output}
    });
    assert.ifError(c.error); assert.equal(c.signal,null); assert.equal(c.status,0);
    const report=JSON.parse(fs.readFileSync(output,'utf8'));
    return assertFreshRuntime(report,{nonce,appTree,pinSha,expectedHashes,exitCode:c.status,signal:c.signal,error:c.error});
  } finally { fs.rmSync(outputDir,{recursive:true,force:true}); }
}

let runtime;
export async function strictTest(id,original) {
  if(!use.has(id)) return original();
  runtime??=evidence();
  assert(runtime.has(map[id]??id),'missing strict scenario '+id);
  if(id==='RT-14.contract') {
    // Call the unchanged pinned plan callback; it runs the four ancillary contracts.
    return original();
  }
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
 const {plan}=await import('./rt-plan.mjs');
 const rawRT14=plan(null).find(x=>x.id==='RT-14.contract')?.test;
 assert.equal(typeof rawRT14,'function');
 for(const id of syncCases){
   await strictTest(id,id==='RT-14.contract'?rawRT14:()=>assert.fail('requested strict scenario was not selected'));
   console.log('strict fixture PASS',id);
 }
}

