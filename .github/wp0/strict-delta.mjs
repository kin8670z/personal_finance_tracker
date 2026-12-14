import assert from 'node:assert/strict';

export const retired = Object.freeze({
  'RT-01.safety':'snapshot-replaced',
  'RT-01.final':'snapshot-replaced',
  'RT-03.race':'concurrent-revision',
  'RT-04.50-ok':'backup-quota-and-replace',
  'RT-04.50-full':'partial-apply-and-replace',
  'RT-04.70-ok':'backup-quota-and-replace',
  'RT-04.70-full':'partial-apply-and-replace',
  'RT-04.90-ok':'backup-quota-and-replace',
  'RT-04.90-full':'partial-apply-and-replace',
  'RT-05.export':'device-default-export',
  'RT-05.device-choice':'no-device-choice',
  'RT-05.secret':'webtoon-secret-export',
  'RT-05.lab-default':'lab-default-export',
  'RT-07.update':'old-caches-removed',
  'AUX-14':'concurrent-revision',
});
export function assertExpectationDelta(original, replacement) {
  const filtered=new Map(original);
  for(const [id,symptom] of Object.entries(retired)) {
    assert.equal(filtered.get(id)?.symptom,symptom,'pinned historical symptom mismatch '+id);
    filtered.delete(id);
  }
  assert.deepEqual(replacement,filtered,'unrelated expectation changed or retirement incomplete');
}
export function assertStrictInventory(executed, expectedIds=Object.keys(retired)){
  const actual=new Map();
  for(const id of executed)actual.set(id,(actual.get(id)??0)+1);
  for(const id of expectedIds)assert.equal(actual.get(id),1,'strict case missing or repeated '+id);
}

