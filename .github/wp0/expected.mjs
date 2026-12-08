// Match only an explicitly observed semantic outcome after its prerequisites pass.
export class KnownSymptom extends Error {}
const baseline = '29a8ff79f185707cfd5bac9c4f92eb2e435225b0';
export const expected = new Map([
  ['AUX-07', 'shortcut-after-pin'],
  ['AUX-10', 'keyboard-tab-stays'],
  ['AUX-11', 'closed-detail-loading'],
  ['AUX-13', 'offline-other-document'],
  ['AUX-14', 'concurrent-revision'],
  ['AUX-15', 'partial-restore-count']
].map(([id, symptom]) => [id, { symptom, baseline, review: '해당 증상 수정 또는 실행 결과 변경 시 재검토' }]));
