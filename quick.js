// ⚡ 한 줄 빠른 기록 — 문장 하나를 읽어 어디에 넣을지 추측 (기기 안에서만, 서버·AI 없음)
// DDQuick.parse(text) → 후보 목록 [{ kind, icon, where, sum, save() }] (첫 번째가 가장 그럴듯한 것). today.html·share.html이 같이 씀.
(function () {
  const L = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const S = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); try { window.dispatchEvent(new StorageEvent('storage', { key: k })); } catch (e) {} };
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
  const kids = () => (L('argon_kid_v1', { kids: [] }).kids || []);
  // 가계부 분류 — index.html guessCategory와 같은 규칙 (거기를 바꾸면 여기도)
  const RULES = [['📺 구독', '넷플릭스 유튜브 티빙 웨이브 왓챠 디즈니 쿠팡플레이 멜론 지니 스포티파이 밀리의서재 리디 구독'], ['✈️ 여행', '호텔 모텔 펜션 리조트 에어비앤비 야놀자 여기어때 아고다 호스텔 게스트하우스 글램핑 면세점 렌터카 항공'], ['💐 경조사', '축의금 조의금 부의금 경조사 화환 근조'], ['☕ 카페/간식', '스타벅스 투썸 메가 빽다방 컴포즈 이디야 커피 카페 베이커리 빵 아이스크림 디저트 간식'], ['🍔 식비', '식당 배민 요기요 쿠팡이츠 맥도날드 버거킹 김밥 국밥 마라탕 치킨 피자 점심 저녁 아침 밥 찌개 짜장 짬뽕 라면 돈까스 초밥 회식'], ['🚌 교통/차량', '택시 카카오T 코레일 SRT KTX 티머니 주유 주차 버스 지하철 톨비'], ['🛍️ 쇼핑/생활', '쿠팡 네이버 무신사 올리브영 다이소 이마트 롯데마트 홈플러스 코스트코 마트 편의점 GS25 CU 세븐일레븐 기저귀 물티슈 장보기'], ['🏠 주거/통신', '관리비 도시가스 전기 월세 통신 SKT KT LGU 인터넷'], ['🏥 의료/건강', '약국 병원 의원 치과 한의원 소아과 진료 약값'], ['🎬 문화/여가', 'CGV 메가박스 롯데시네마 영화 교보문고 책 키즈카페 놀이공원 공연 전시']].map(([c, k]) => [c, k.split(' ')]);
  const guessCat = m => { const s = m.toLowerCase(); for (const [c, ks] of RULES) if (ks.some(w => s.includes(w.toLowerCase()))) return c; return '🎸 기타지출'; };
  // "9000" "9,000원" "1만2천원" "3만원" "만원" "2.5만"
  function money(t) {
    let m = t.match(/(\d+(?:\.\d+)?)\s*만\s*(?:(\d+)\s*천)?\s*원?/); if (m) return { v: Math.round(parseFloat(m[1]) * 10000 + (m[2] ? +m[2] * 1000 : 0)), s: m[0] };
    m = t.match(/(?:^|\s)만\s*원/); if (m) return { v: 10000, s: m[0] };
    m = t.match(/(\d+)\s*천\s*원/); if (m) return { v: +m[1] * 1000, s: m[0] };
    m = t.match(/(\d{1,3}(?:,\d{3})+|\d{3,})\s*원?/); if (m) return { v: +m[1].replace(/,/g, ''), s: m[0] };
    return null;
  }
  // 날짜: 오늘·내일·모레·(다음 주)X요일·M월 D일·M/D·D일
  function when(t, base = new Date()) {
    const d0 = new Date(base.getFullYear(), base.getMonth(), base.getDate()); let d = null, s = '';
    const W = '일월화수목금토', rel = { 오늘: 0, 내일: 1, 모레: 2, 글피: 3 };
    let m = t.match(/(오늘|내일|모레|글피)/); if (m) { d = new Date(d0); d.setDate(d.getDate() + rel[m[1]]); s = m[0]; }
    if (!d && (m = t.match(/(다음\s*주|담주|이번\s*주)?\s*([일월화수목금토])요일/))) { const w = W.indexOf(m[2]), mon = x => (x + 6) % 7, day = d0.getDay(); let add;
      if (m[1] && /다음|담/.test(m[1])) add = (7 - mon(day)) + mon(w); else if (m[1]) add = mon(w) - mon(day); else add = (w - day + 7) % 7;
      d = new Date(d0); d.setDate(d.getDate() + add); s = m[0]; }
    if (!d && (m = t.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/))) { d = new Date(d0.getFullYear(), +m[1] - 1, +m[2]); if (d < d0 && d0 - d > 60 * 864e5) d.setFullYear(d.getFullYear() + 1); s = m[0]; }
    if (!d && (m = t.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/))) { d = new Date(d0.getFullYear(), +m[1] - 1, +m[2]); s = m[0]; }
    if (!d && (m = t.match(/(?:^|\s)(\d{1,2})\s*일(?=\s|에|$)/))) { d = new Date(d0.getFullYear(), d0.getMonth(), +m[1]); if (d < d0) d.setMonth(d.getMonth() + 1); s = m[0]; }
    return d ? { d: ymd(d), s } : null;
  }
  function clock(t) {
    let m = t.match(/(오전|오후|저녁|밤|아침|새벽)?\s*(\d{1,2})\s*시\s*(?:(\d{1,2})\s*분|(반))?/);
    if (m) { let h = +m[2]; const ap = m[1] || ''; if (/오후|저녁|밤/.test(ap) && h < 12) h += 12; if (!ap && h >= 1 && h <= 7) h += 12; return { t: `${pad(h)}:${pad(m[4] ? 30 : +(m[3] || 0))}`, s: m[0] }; }
    m = t.match(/(\d{1,2}):(\d{2})/); if (m) return { t: `${pad(+m[1])}:${m[2]}`, s: m[0] };
    return null;
  }
  const strip = (t, ...parts) => parts.filter(Boolean).reduce((a, p) => a.replace(p, ' '), t).replace(/\s+/g, ' ').trim();
  function kidIn(t) { const ks = kids(); return ks.find(k => k.name && (t.includes(k.name) || t.includes(k.name.slice(-2)))) || (ks.length === 1 ? ks[0] : null); }

  function parse(raw) {
    const t = String(raw || '').trim(); if (!t) return [];
    const out = [], mo = money(t), dt = when(t), ck = clock(t), today = ymd(new Date());
    // 💬 아이 어록 — 따옴표 안 말
    const q = t.match(/["“”'‘’「](.+?)["“”'‘’」]/);
    if (q && q[1].length >= 2) { const k = kidIn(t); out.push({ kind: 'kidsay', icon: '💬', where: '아이 어록', sum: `${k ? k.name + ': ' : ''}"${q[1]}"`, score: 9,
      save() { const st = Object.assign({ items: [] }, L('argon_kidsay_v1', {})); st.items.push({ id: Date.now(), kid: k ? k.id : null, text: q[1], date: today, emo: '😂' }); S('argon_kidsay_v1', st); } }); }
    // 🌡️ 체온 — 35.0~42.9
    const tm = t.match(/(3[5-9]|4[0-2])\.(\d)/);
    if (tm && (/체온|열|도\b|℃|°/.test(t) || !mo)) { const v = parseFloat(tm[0]), k = kidIn(t); if (k) out.push({ kind: 'fever', icon: '🌡️', where: '체온 기록', sum: `${k.name} ${v}℃`, score: /체온|열|℃|도/.test(t) ? 9 : 5,
      save() { const st = Object.assign({ logs: [] }, L('argon_fever_v1', {})); st.logs.push({ id: Date.now(), kid: k.id, t: Date.now(), type: 'temp', memo: '', temp: v }); S('argon_fever_v1', st); } }); }
    // 🛒 장바구니 물가 — 양(900ml, 30개…)과 값이 같이 있을 때
    const qty = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l|L|개|매|롤|팩|봉)(?![가-힣])/);
    if (qty && mo && !/만\s*원|천\s*원/.test(qty[0])) {
      let n = parseFloat(qty[1]), u = qty[2]; if (u === 'kg') { n *= 1000; u = 'g'; } if (/^l$/i.test(u)) { n *= 1000; u = 'ml'; }
      const rest = strip(t, mo.s, qty[0], dt && dt.s), words = rest.split(' '), stores = ((L('argon_prices_v1', {}).recs) || []).map(r => r.store).filter(Boolean);
      const store = words.find(w => stores.includes(w) || /마트|쿠팡|편의점|시장|코스트코|다이소|컬리|이마트|홈플러스/.test(w)) || '', name = words.filter(w => w !== store).join(' ') || '물건';
      out.push({ kind: 'price', icon: '🛒', where: '장바구니 물가', sum: `${name} ${n}${u} ${won(mo.v)}${store ? ' · ' + store : ''}`, score: 8,
        save() { const st = Object.assign({ items: [], recs: [] }, L('argon_prices_v1', {})); let it = st.items.find(i => i.name === name); if (!it) { it = { id: Date.now() + 1, name, unit: u }; st.items.push(it); } st.recs.push({ id: Date.now(), item: it.id, price: mo.v, qty: n, store, d: dt ? dt.d : today, note: '' }); S('argon_prices_v1', st); } });
    }
    // 💸 가계부 — 금액이 있으면
    if (mo && mo.v > 0) {
      const income = /월급|급여|용돈\s*받|입금|환급|받았/.test(t), merchant = strip(t, mo.s, dt && dt.s, ck && ck.s).replace(/(에서|썼어|씀|결제|지출|샀어|샀음)$/, '').trim() || (income ? '수입' : '지출');
      const cat = income ? (/월급|급여/.test(t) ? '💰 월급' : '🎁 용돈/보너스') : guessCat(merchant), d = dt && dt.d <= today ? dt.d : today;
      out.push({ kind: 'tx', icon: income ? '💰' : '💸', where: '가계부', sum: `${merchant} ${won(mo.v)} · ${cat}${d !== today ? ' · ' + d.slice(5) : ''}`, score: qty ? 6 : 8,
        save() { const list = L('argon_tx_v3', []) || [], id = Math.max(Date.now() * 1000, ...list.map(x => (+x.id || 0) + 1));
          list.push({ id, createdAt: id, date: d, type: income ? 'income' : 'expense', category: cat, method: income ? '계좌이체' : '신용카드', cardCompany: '-', merchant, memo: '⚡ 빠른 기록', amount: mo.v, installmentMonths: 1, installmentCurrent: 1, installmentTotalAmount: mo.v, groupId: null }); S('argon_tx_v3', list); } });
    }
    // 📅 일정 — 날짜나 시각이 있고 돈 얘기가 아닐 때
    if ((dt || ck) && !(mo && !ck)) {
      const title = strip(t, dt && dt.s, ck && ck.s, mo && mo.s).replace(/^(에|에는)\s*/, '') || '일정', d = dt ? dt.d : today;
      const kind = /병원|소아과|치과|진료|약/.test(title) ? 'etc' : /미용|머리|헤어/.test(title) ? 'hair' : /식당|저녁|점심|밥/.test(title) ? 'food' : /약속|만나/.test(title) ? 'meet' : /학원|상담/.test(title) ? 'edu' : 'etc';
      out.push({ kind: 'sched', icon: '📅', where: '일정·예약', sum: `${d.slice(5).replace('-', '/')}${ck ? ' ' + ck.t : ''} ${title}`, score: 7 + (dt ? 1 : 0) + (ck ? 1 : 0),
        save() { const st = Object.assign({ items: [] }, L('argon_schedule_v1', {})); st.items.push({ id: 'sc' + Date.now(), createdAt: Date.now(), title, date: d, time: ck ? ck.t : '', kind, place: '', who: '', memo: '⚡ 빠른 기록', ref: '', done: false }); S('argon_schedule_v1', st); } });
    }
    // 🛍️ 장보기 목록 — "장보기 우유 계란" / "사야 할 거"
    const shop = t.match(/^(?:장보기|장 볼 거|사야\s*(?:할\s*거|됨|해)|살\s*거)\s*[:：]?\s*(.+)$/) || t.match(/^(.+?)\s*(?:사야\s*(?:해|됨|함|돼)|사 와야|사오기)$/);
    if (shop) { const names = shop[1].split(/[,，\s]+/).filter(Boolean).slice(0, 10); out.push({ kind: 'shop', icon: '🛍️', where: '장보기 목록', sum: names.join(', '), score: 9,
      save() { const st = Object.assign({ todos: [], shop: [] }, L('argon_todo_v1', {})); names.forEach((name, i) => st.shop.push({ id: Math.max(Date.now() + i, ...st.shop.map(x => x.id + 1)), name, qty: '', done: false, price: null })); S('argon_todo_v1', st); } }); }
    // ✅ 할 일 — 늘 마지막 후보로
    out.push({ kind: 'todo', icon: '✅', where: '할 일', sum: t, score: /해야|하기|챙기기|잊지|까먹지/.test(t) ? 7 : 1,
      save() { const st = Object.assign({ todos: [], shop: [] }, L('argon_todo_v1', {})); st.todos.push({ id: Math.max(Date.now(), ...st.todos.map(x => x.id + 1)), text: t, due: dt ? dt.d : '', done: false, at: Date.now() }); S('argon_todo_v1', st); } });
    return out.sort((a, b) => b.score - a.score);
  }
  window.DDQuick = { parse, money, when, clock, guessCat };
})();
