import assert from 'node:assert/strict';
import { KnownSymptom } from './expected.mjs';
import { classify, complete } from './results.mjs';

assert.equal(classify('RT-07', new KnownSymptom('shortcut-after-pin')), 'expected');
assert.equal(classify('RT-07', new Error('shortcut-after-pin')), 'fail');
assert.equal(classify('RT-07', new KnownSymptom('other')), 'fail');
assert.equal(classify('RT-06', new KnownSymptom('shortcut-after-pin')), 'fail');
assert.equal(classify('RT-07'), 'review');
assert.equal(classify('RT-06'), 'pass');
const counts = { pass: 0, expected: 0, fail: 0, missing: 0, review: 0 };
assert.equal(complete(counts), false);
assert.equal(complete({ ...counts, expected: 1 }), true);
for (const status of ['fail', 'missing', 'review']) assert.equal(complete({ ...counts, pass: 1, [status]: 1 }), false);
