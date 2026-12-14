import assert from 'node:assert/strict';

const required = Object.freeze([
 'RT-01.safety','RT-01.final','RT-03.race',
 ...[50,70,90].flatMap(p=>['ok','full'].map(kind=>'RT-04.'+p+'-'+kind)),
 'AUX-14.race','RT-14.sync-contract',
]);
export function assertFreshRuntime(rep,{nonce,appTree,pinSha,expectedHashes,exitCode,signal,error}){
 assert.ifError(error);
 assert.equal(signal,null);
 assert.equal(exitCode,0,'run the raw runtime child; nonzero is not a valid test result');
 assert.match(nonce,/^[0-9a-f]{32}$/);
 assert.equal(rep.nonce,nonce);
 assert.match(appTree,/^[0-9a-f]{40}$/);
 assert.equal(rep.appTree,appTree);
 assert.match(pinSha,/^[0-9a-f]{40}$/);
 assert.equal(rep.pinSha,pinSha);
 assert.deepEqual(Object.keys(expectedHashes).sort(),['api/sync.js','sync.js']);
 assert(Object.values(expectedHashes).every(x=>/^[0-9a-f]{64}$/.test(x)));
 assert.deepEqual(rep.candidateSourceHashes,expectedHashes);
 assert.ok(Array.isArray(rep.rows));
 assert.deepEqual(rep.rows.map(r=>r.name).sort(),required.toSorted());
 assert(rep.rows.every(r=>r.status==='PASS'&&r.detail&&Object.getPrototypeOf(r.detail)===Object.prototype));
 const rows=new Map(rep.rows.map(r=>[r.name,r.detail]));
 const contract={
  'RT-01.safety':{serverA:true,localB:true,retainedConflictSnapshots:2},
  'RT-01.final':{bothProfilesExactlyTwoNamedRecords:true,serverRev:3,manualConfirmed:true},
  'RT-03.race':{realRedis:true,simultaneousPushes:50,simultaneousRestore:1,oneWinner:true,previousRestored:true},
  'AUX-14.race':{realRedis:true,eightAdditionalPairs:8},
  'RT-14.sync-contract':{ping:true,invalidID:400,invalidToken:403,legacyWire:426,oversize:413,missingIV:400,serverUnchanged:true,originalNonSyncCases:'not run'},
 };
 for(const p of [50,70,90])for(const isFull of [false,true])contract['RT-04.'+p+(isFull?'-full':'-ok')]={syntheticLimit:32000,startingPadding:p*320,quotaMidApply:isFull,clientPushes:0,overflowPreserved:isFull,expectedRemoteRev:2};
 for(const [id,check] of Object.entries(contract)){
  for(const [field,want] of Object.entries(check))assert.equal(rows.get(id)[field],want,'missing/untrue runtime observation '+id+' / '+field);
 }
 return rows;
}

