// 🗓️ 이번 주 챙길 것 — 앱 곳곳의 날짜 있는 기록을 모아 앞으로 n일을 한 장에 (week.html·today.html이 같이 씀, 기기 안에서만)
// DDWeek.collect(days=7) → [{ d:'YYYY-MM-DD', time, icon, text, sub, href, kind }] 날짜·시간 순
(function () {
  const L = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const P = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
  // 매년 반복(생일 등): 시작일 이후 가장 가까운 그 날
  const yearly = (s, from) => { let d = new Date(from.getFullYear(), +s.slice(5, 7) - 1, +s.slice(8, 10)); if (d < from) d = new Date(from.getFullYear() + 1, +s.slice(5, 7) - 1, +s.slice(8, 10)); return ymd(d); };
  // 구독 다음 결제일 (today.html subNext와 같은 규칙)
  function subNext(i, t) { if (!i.next) return null; let d = P(i.next), n = 0; while (d < t && n++ < 60) { if (i.cyc === 'y') d.setFullYear(d.getFullYear() + 1); else { d = new Date(d.getFullYear(), d.getMonth() + 1, 1); d.setDate(Math.min(i.day || 1, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } } return ymd(d); }
  function collect(days = 7) {
    const t0 = new Date(new Date().toDateString()), end = new Date(t0); end.setDate(end.getDate() + days - 1);
    const A = ymd(t0), B = ymd(end), inR = d => d && d >= A && d <= B, out = [];
    const add = (d, icon, text, href, o = {}) => { if (inR(d)) out.push(Object.assign({ d, time: '', icon, text, sub: '', href, kind: '' }, o)); };
    const safe = f => { try { f(); } catch (e) {} };
    safe(() => { const K = (window.DDSched && DDSched.KE) || { food: '🍽️', hair: '💇', car: '🚗', edu: '📚', hosp: '🏥', home: '🏠', meet: '🤝', etc: '📌' };
      (window.DDSched ? DDSched.upcoming(L('argon_schedule_v1', {}).items || [], 45) : (L('argon_schedule_v1', {}).items || []).filter(a => !a.done)).forEach(a => add(a.date, K[a.kind] || '📌', a.title, './schedule.html', { time: a.time || '', sub: [a.who && !['나', '우리 가족'].includes(a.who) ? a.who : '', a.place && !String(a.title).startsWith(a.place) ? a.place : '', a.prep && '🎒 ' + a.prep].filter(Boolean).join(' · '), kind: a.kind === 'hosp' ? '진료' : '일정' })); });
    safe(() => (L('argon_med_appt_v1', {}).items || []).filter(a => !a.done && a.at).forEach(a => add(a.at.slice(0, 10), '🏥', a.hosp + (a.dept ? ' ' + a.dept : ''), './medical.html', { time: a.at.slice(11, 16), sub: [a.who, a.prep && '🎒 ' + a.prep].filter(Boolean).join(' · '), kind: '진료' })));
    safe(() => (L('argon_lend_v1', {}).items || []).filter(i => !i.done && i.due).forEach(i => add(i.due, '🤲', `${i.who} ${i.dir === 'out' ? '돌려받기' : '돌려주기'}: ${i.kind === 'money' ? (+i.amt || 0).toLocaleString() + '원' : i.what}`, './lend.html', { kind: '반납' })));
    safe(() => (L('argon_todo_v1', {}).todos || []).filter(x => !x.done && x.due).forEach(x => add(x.due, '✅', x.text, './todo.html', { kind: '할 일' })));
    safe(() => (L('argon_subs_v1', {}).items || []).filter(i => !i.off).forEach(i => { if (i.amt > 0) add(subNext(i, t0), i.emoji || '🧾', i.name + ' 결제', './subs.html', { sub: won(i.amt), kind: '구독' }); if (i.trial) add(i.trial, '⏳', i.name + ' 무료체험 끝', './subs.html', { sub: '안 쓰면 해지!', kind: '구독' }); }));
    safe(() => (L('argon_savings_v1', {}).items || []).filter(i => !i.done && i.start && i.months).forEach(i => { const d = P(i.start); d.setMonth(d.getMonth() + i.months); add(ymd(d), '🏦', i.name + ' 만기', './savings.html', { kind: '돈' }); }));
    safe(() => (L('argon_points_v1', {}).items || []).filter(i => i.exp && (i.bal || i.expAmt)).forEach(i => add(i.exp, '🪙', i.name + ' 소멸', './points.html', { sub: i.expAmt ? Math.round(i.expAmt).toLocaleString('ko-KR') + (i.unit === '원' ? '원' : i.unit || '') : '', kind: '돈' })));
    safe(() => (L('argon_benefits_v1', {}).items || []).forEach(i => { if (i.status === 'todo' && i.to) add(i.to, '📝', i.name + ' 신청 마감', './benefits.html', { kind: '돈' });
      if (i.status === 'getting' && i.freq === 'month' && i.pay) for (let k = 0; k < days; k++) { const d = new Date(t0); d.setDate(d.getDate() + k); if (d.getDate() === +i.pay) add(ymd(d), '💰', i.name + ' 들어오는 날', './benefits.html', { sub: i.amt ? won(i.amt) : '', kind: '돈' }); } }));
    safe(() => (L('argon_gift_v1', {}).items || []).filter(x => !x.used && x.exp).forEach(x => add(x.exp, '🧧', (x.name || x.brand || '기프티콘') + ' 만료', './gift.html', { kind: '만료' })));
    safe(() => (L('argon_warranty_v1', {}).items || []).filter(i => i.months && i.date).forEach(i => { const e = new Date(+i.date.slice(0, 4), +i.date.slice(5, 7) - 1 + +i.months, +i.date.slice(8) - 1); add(ymd(e), '🔖', i.name + ' 보증 끝', './warranty.html', { kind: '만료' }); }));
    safe(() => (L('argon_renew_v1', {}).items || []).forEach(i => add(i.date, '⏰', i.name + ' 만료·갱신', './renew.html', { sub: i.who || '', kind: '만료' })));
    safe(() => (L('argon_kid_v1', {}).kids || []).filter(k => k.birth).forEach(k => { const d = yearly(k.birth, t0); add(d, '🎂', `${k.name} 생일 (${+d.slice(0, 4) - +k.birth.slice(0, 4)}살)`, './kid.html', { kind: '가족' }); }));
    safe(() => (L('argon_dday_v1', {}).items || []).filter(i => i.date).forEach(i => add(i.yearly ? yearly(i.date, t0) : i.date, i.emoji || '📌', i.name, './dday.html', { kind: 'D-Day' })));
    safe(() => (L('argon_trip_v1', {}).trips || []).forEach(t => { add(t.start, t.emoji || '✈️', t.name + ' 출발', './trip.html', { kind: '여행' }); if (t.end !== t.start) add(t.end, '🧳', t.name + ' 돌아오는 날', './trip.html', { kind: '여행' }); }));
    safe(() => (L('argon_ceremony_v1', {}).items || []).filter(i => i.dir === 'plan').forEach(i => add(i.date, '💐', `${i.person} ${String(i.kind || '').split(' ').pop()}`, './ceremony.html', { kind: '경조사' })));
    safe(() => (L('argon_kidbooks_v1', {}).loans || []).filter(l => !l.ret && l.due).forEach(l => add(l.due, '🏛️', '도서관 반납 · ' + l.t, './kidbooks.html', { kind: '아이' })));
    safe(() => (L('argon_parcel_v1', {}).items || []).filter(i => !i.got && i.eta).forEach(i => add(i.eta < A ? A : i.eta, '📦', i.name + (i.eta < A ? ' (늦어지는 중)' : ' 도착 예정'), './parcel.html', { kind: '택배' })));
    safe(() => (L('argon_leave_v1', {}).uses || []).forEach(u => add(u.date, '🏖️', (u.kind || '휴가') + (u.memo ? ' · ' + u.memo : ''), './leave.html', { kind: '휴가' })));
    safe(() => (L('argon_tickets_v1', {}).items || []).forEach(i => { if (i.status === 'booked' && i.date) add(i.date.slice(0, 10), '🎫', i.title, './tickets.html', { time: (i.time || '').slice(0, 5), sub: i.venue || '', kind: '공연' });
      if (i.status === 'want' && i.open) add(i.open.slice(0, 10), '🔔', i.title + ' 티켓 오픈', './tickets.html', { time: i.open.slice(11, 16), kind: '공연' });
      if (i.status === 'booked' && i.cancel) add(i.cancel.slice(0, 10), '⚠️', i.title + ' 무료 취소 마감', './tickets.html', { kind: '공연' }); }));
    safe(() => (L('argon_capsule_v1', {}).letters || []).filter(l => !l.openedAt && l.openAt).forEach(l => add(l.openAt.slice(0, 10), '💌', (l.title || '타임캡슐 편지') + ' 여는 날', './capsule.html', { kind: '가족' })));
    return out.sort((a, b) => (a.d + (a.time || '99:99')).localeCompare(b.d + (b.time || '99:99')));
  }
  window.DDWeek = { collect };
})();
