import assert from 'node:assert/strict';
import { assertFreshRuntime } from './strict-attestation.mjs';

const id=(c,n)=>c.repeat(n);
const sha={ 'api/sync.js':id('e',64),'sync.js':id('f',64)};
const run={nonce:id('a',32),appTree:id('b',40),pinSha:id('c',40),expectedHashes:sha,exitCode:0,signal:null,error:null};
const observations=[
 ['RT-01.safety',{serverA:true,localB:true,retainedConflictSnapshots:2}],
 ['RT-01.final',{bothProfilesExactlyTwoNamedRecords:true,serverRev:3,manualConfirmed:true}],
 ['RT-03.race',{realRedis:true,simultaneousPushes:50,simultaneousRestore:1,oneWinner:true,previousRestored:true}],
 ['AUX-14.race',{realRedis:true,eightAdditionalPairs:8}],
 ['RT-14.sync-contract',{ping:true,invalidID:400,invalidToken:403,legacyWire:426,oversize:413,missingIV:400,serverUnchanged:true,originalNonSyncCases:'not run'}],
 ...[50,70,90].flatMap(p=>[false,true].map(f=>['RT-04.'+p+(f?'-full':'-ok'),{syntheticLimit:32000,startingPadding:p*320,quotaMidApply:f,clientPushes:0,overflowPreserved:f,expectedRemoteRev:2}]))
 ];
const fixture={rows:observations.map(([name,detail])=>({name,status:'PASS',detail}))};
const obs={nonce:run.nonce,appTree:run.appTree,pinSha:run.pinSha,candidateSourceHashes:sha,rows:fixture.rows};
assert.throws(()=>assertFreshRuntime({...obs,rows:obs.rows.map((r,i)=>i===0?{...r,detail:{serverA:false}}:r)},run));
assert.equal(assertFreshRuntime(obs,run).size,11);
for(const p of [
 {nonce:id('d',32)},{appTree:id('d',40)},{pinSha:id('d',40)},{candidateSourceHashes:{}},{rows:obs.rows.slice(1)},
 {rows:[...obs.rows,obs.rows[0]]},{rows:obs.rows.map((r,i)=>i===1?{...r,status:'FAIL'}:r)},
 {rows:obs.rows.map((r,i)=>i===1?{...r,detail:null}:r)}
])assert.throws(()=>assertFreshRuntime({...obs,...p},run));
for(const p of [{exitCode:1},{signal:'SIGTERM'},{error:Error('spawn')}])assert.throws(()=>assertFreshRuntime(obs,{...run,...p}));
console.log('Runtime attestation: valid report accepted; 12 negative controls rejected');

