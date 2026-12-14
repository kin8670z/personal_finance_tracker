import assert from 'node:assert/strict';
import {assertRejectedUpdate} from './strict-rt07.mjs';
const d=n=>n.repeat(64);
const before={faultHits:0,cacheName:'argon-shell-baseline',todaySha:d('a'),sentinelSha:d('b')};
const after={faultHits:1,state:'redundant',sameActiveWorker:true,sameController:true,cacheName:before.cacheName,cachedTodaySha:d('a'),sentinelSha:d('b'),offlineStatus:200,offlineFromServiceWorker:true,path:'/today.html',offlineTodaySha:d('a')};
assertRejectedUpdate(before,after);
for(const changes of [
 {faultHits:0},{faultHits:'1'},{state:'activated'},{state:'timeout'},{sameActiveWorker:false},{sameController:false},
 {cacheName:'argon-shell-replacement'},{cachedTodaySha:d('c')},{sentinelSha:d('c')},{offlineStatus:503},
 {offlineFromServiceWorker:false},{path:'/index.html'},{offlineTodaySha:d('c')},{offlineTodaySha:undefined}
]) assert.throws(()=>assertRejectedUpdate(before,{...after,...changes}));
console.log('RT07 evidence: 1 valid control accepted, 14 negative cases rejected');

