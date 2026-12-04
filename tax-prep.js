// 🧾 연말정산 '12월 31일 전에 챙길 것' — tax.html 체크리스트 + today.html 카드가 같이 씀
// 조건·한도는 2026년 귀속 기준 요약 (설명은 직접 풀어 쓴 것). 해마다 바뀌면 ITEMS만 고치기.
(function () {
  const KEY = 'argon_taxprep_v1';
  const ITEMS = [
    { id: 'pension', e: '💰', t: '연금저축·IRP 넣기', d: '연금저축 600만원, IRP까지 합쳐 900만원까지 세액공제돼요. 12월 31일에 들어간 돈까지 올해 걸로 쳐요.', when: 'dec' },
    { id: 'hometown', e: '🏡', t: '고향사랑기부', d: '10만원까지는 거의 다 돌려받고 답례품도 받아요. 2026년분부터 10만~20만원 구간 공제율이 40%로 올랐어요. 12월 31일 기부분까지.', when: 'dec', link: ['https://ilovegohyang.go.kr', '고향사랑e음'] },
    { id: 'house', e: '🏠', t: '주택청약 무주택 확인', d: '무주택 세대주이고 총급여 7천만원 이하면 청약 납입액(연 300만원까지)의 40%가 소득공제돼요. 은행에 무주택 확인서를 냈는지 확인.', when: 'dec' },
    { id: 'rent', e: '🔑', t: '월세 서류 모으기', d: '무주택 세대주, 총급여 8천만원 이하면 월세 1,000만원까지 15~17% 세액공제. 임대차계약서·이체 내역을 챙겨요.', when: 'dec' },
    { id: 'medical', e: '🏥', t: '의료비 영수증', d: '총급여의 3%를 넘게 쓴 부분부터 공제돼요. 안경·콘택트렌즈(1명 50만원까지)는 간소화 자료에 안 뜰 수 있어 영수증을 따로 받아 두세요.', when: 'dec', go: ['medical.html', '🏥 병원 기록'] },
    { id: 'edu', e: '🎒', t: '아이 교육비', d: '어린이집·유치원비, 취학 전 아이의 학원·체육시설비도 교육비로 공제돼요. 학원은 교육비 납입증명서가 필요할 수 있어요.', when: 'dec' },
    { id: 'donate', e: '🙏', t: '기부금 영수증', d: '종교단체나 작은 단체 기부는 간소화 자료에 안 뜨는 경우가 있어요. 영수증을 미리 요청해 두세요.', when: 'dec' },
    { id: 'family', e: '👪', t: '맞벌이면 누가 받을지 정하기', d: '아이 기본공제·의료비·카드 사용액을 누구 쪽으로 넣을지 부부가 같이 정해요. 한 사람이 받은 공제는 다른 사람이 중복으로 못 받아요.', when: 'dec' },
    { id: 'simple', e: '📅', t: '간소화 자료 확인 (1월 15일쯤)', d: '홈택스 연말정산 간소화 서비스가 열리면 빠진 자료가 없는지 보고 회사에 내요.', when: 'jan', link: ['https://www.hometax.go.kr', '홈택스'] }
  ];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // 귀속 연도: 1~2월엔 작년 것
  const year = (now = new Date()) => now.getMonth() <= 1 ? now.getFullYear() - 1 : now.getFullYear();
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const get = (y = year()) => { const a = all(), r = a[y] || {}; return { done: r.done || {}, memo: r.memo || {}, hide: r.hide || [], custom: r.custom || [] }; };
  const put = (y, r) => { const a = all(); a[y] = r; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} };
  // 보이는 항목 (기본 + 직접 넣은 것), 숨긴 것 빼고
  const list = (y = year()) => { const r = get(y); return ITEMS.filter(i => !r.hide.includes(i.id)).concat(r.custom.map(c => ({ id: c.id, e: '📝', t: c.t, d: c.d || '', when: 'dec', custom: true }))); };
  const left = (y = year(), when) => { const r = get(y); return list(y).filter(i => !r.done[i.id] && (!when || i.when === when)); };
  window.DDTaxPrep = { KEY, ITEMS, year, get, put, list, left, ymd };
})();
