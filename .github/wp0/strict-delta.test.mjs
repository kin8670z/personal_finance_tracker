import assert from 'node:assert/strict';
import { retired, assertExpectationDelta, assertStrictInventory } from './strict-delta.mjs';
import {expected as original} from './expected-prior.mjs';
const replacement=new Map([...original].filter(([id])=>!Object.hasOwn(retired,id)));
assertExpectationDelta(original,replacement);
assertStrictInventory(Object.keys(retired));
for(const m of [
 new Map(replacement).set('AUX-07',{...replacement.get('AUX-07'),symptom:'changed'}),
 new Map(replacement).set('RT-07.update',original.get('RT-07.update')),
 new Map(replacement).set('review-fill',{}),
 new Map([...replacement].slice(1)),
])assert.throws(()=>assertExpectationDelta(original,m));
assert.throws(()=>assertStrictInventory(Object.keys(retired).slice(1)));
assert.throws(()=>assertStrictInventory([...Object.keys(retired),'RT-07.update']));
console.log('Exact whitelist and strict inventory: 2 positive controls; 6 negative controls');

