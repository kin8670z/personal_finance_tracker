// Match only an explicitly observed semantic outcome after its prerequisites pass.
export class KnownSymptom extends Error {}
const baseline = '29a8ff79f185707cfd5bac9c4f92eb2e435225b0';
export const expected = new Map([
  ['RT-07', 'shortcut-after-pin'],
  ['RT-10', 'keyboard-tab-stays'],
  ['RT-11', 'closed-detail-loading'],
  ['RT-13', 'offline-other-document'],
  ['RT-14', 'concurrent-revision'],
  ['RT-15', 'partial-restore-count']
].map(([id, symptom]) => [id, { symptom, baseline, review: '해당 증상 수정 또는 실행 결과 변경 시 재검토' }]));
