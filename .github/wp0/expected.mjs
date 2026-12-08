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

// Only these individual acceptance cases have evidence at the baseline.
function baselineCases(ids, symptom) {
  for (const id of ids) expected.set(id, { symptom, baseline, review:'담당 WP 반영 또는 관찰 결과 변경 시 재검토' });
}
baselineCases(['RT-01.safety','RT-01.final'],'snapshot-replaced');
baselineCases(['RT-02.sync-500','RT-02.sync-1500','RT-02.sync-3000'],'late-init');
baselineCases(['RT-03.race'],'concurrent-revision');
baselineCases(['RT-04.50-full','RT-04.70-full','RT-04.90-full'],'partial-apply-and-replace');
baselineCases(['RT-04.50-ok','RT-04.70-ok','RT-04.90-ok'],'backup-quota-and-replace');
baselineCases(['RT-05.secret'],'webtoon-secret-export');
baselineCases(['RT-05.lab-default'],'lab-default-export');
baselineCases(['RT-09.menu-theme-light','RT-09.menu-theme-dark'],'shared-theme-action-missing');
baselineCases(['RT-05.export'],'device-default-export');
baselineCases(['RT-05.device-choice'],'no-device-choice');
baselineCases(['RT-05.damaged'],'partial-restore-count');
baselineCases(['RT-06.full'],'phantom-save');
baselineCases(['RT-07.update'],'old-caches-removed');
baselineCases(['RT-08.cold'],'offline-other-document');
for (const name of ['fasting','lablog','myage','pose','posture','roadtrip','talkcard','toolkit']) {
  baselineCases(['RT-09.' + name + '-light','RT-09.' + name + '-dark'],'menu-open-at-start-and-close-missing');
}
baselineCases(['todo','diary','recipes','fridge','goals','kid','books','places','meds','wish'].map(k => 'RT-10.'+k),'silent-fallback');
baselineCases(['RT-11.index'],'literal-markup');
baselineCases(['RT-12.close'],'closed-detail-loading');
baselineCases(['RT-12.recipes','RT-12.dict'],'stale-detail');
baselineCases(['RT-13.tab-Enter','RT-13.chip-Enter','RT-13.chip-Space','RT-13.confirm-Enter','RT-13.confirm-Space'],'key-inactive');
baselineCases(['RT-13.tab-Space'],'key-scroll');
baselineCases(['RT-15.brief'],'brief-interrupted');
