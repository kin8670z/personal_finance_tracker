import assert from 'node:assert/strict';
import { expected, KnownSymptom } from './expected.mjs';
import { classify, complete } from './results.mjs';

assert.equal(classify('AUX-07', new KnownSymptom('shortcut-after-pin')), 'expected');
assert.equal(classify('AUX-07', new Error('shortcut-after-pin')), 'fail');
assert.equal(classify('AUX-07', new KnownSymptom('other')), 'fail');
assert.equal(classify('AUX-06', new KnownSymptom('shortcut-after-pin')), 'fail');
assert.equal(classify('AUX-07'), 'review');
assert.equal(classify('AUX-06'), 'pass');
const counts = { pass: 0, expected: 0, fail: 0, missing: 0, review: 0 };
assert.equal(complete(counts), false);
assert.equal(complete({ ...counts, expected: 1 }), true);
for (const status of ['fail', 'missing', 'review']) assert.equal(complete({ ...counts, pass: 1, [status]: 1 }), false);

// An auxiliary baseline never grants an exception to an original requirement.
for (const [id, baseline] of expected) {
  const symptom = new KnownSymptom(baseline.symptom);
  assert.equal(classify(id, symptom), 'expected');
  assert.equal(classify(id + '.unregistered', symptom), 'fail');
  if (id.startsWith('AUX-')) assert.equal(classify(id.replace('AUX-', 'RT-'), symptom), 'fail');
  assert.equal(classify(id, new KnownSymptom('different-symptom')), 'fail');
  assert.equal(classify(id), 'review');
}
