// 든든: 일정·예약 공통 (사용자 요청 2026-12-07 일정 리모델링) — 반복 일정 펼치기
// 일정 항목 argon_schedule_v1.items[]: { id, title, kind, date(첫날), time, place, who, ref, memo, done,
//   rep: '' | 'w' 매주 | '2w' 격주 | 'm' 매달(같은 날) | 'y' 매년 | 'ly' 매년 음력(lunar {m,d,leap}, 없으면 첫날의 음력 — lunar.js 먼저 불러야 함), until: 'YYYY-MM-DD'|'', skip: [날짜], doneOn: [날짜] }
// 반복이 아니면 그대로 date 하루. 반복이면 from~to 사이 날짜마다 하나씩 (skip 빼고), 그날 끝냈는지는 doneOn.
(function () {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const REP = { '': '', w: '매주', '2w': '격주', m: '매달', y: '매년', ly: '매년 음력' };
  function dates(a, from, to) {
    if (!a || !a.date) return [];
    if (!a.rep) return a.date >= from && a.date <= to ? [a.date] : [];
    const out = [], start = D(a.date), end = a.until && a.until < to ? a.until : to, skip = new Set(a.skip || []);
    if (a.date > end) return out;
    const push = d => { const s = ymd(d); if (s >= from && s <= end && s >= a.date && !skip.has(s)) out.push(s); };
    if (a.rep === 'w' || a.rep === '2w') {
      const step = a.rep === 'w' ? 7 : 14, f = D(from), k = Math.max(0, Math.floor((f - start) / 864e5 / step));
      for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + k * step), i = 0; ymd(d) <= end && i < 600; d.setDate(d.getDate() + step), i++) push(d);
    } else if (a.rep === 'm') {
      const day = start.getDate(); let y = start.getFullYear(), m = start.getMonth();
      const f = D(from); if (f > start) { y = f.getFullYear(); m = f.getMonth() - 1; if (m < 0) { m = 11; y--; } if (y < start.getFullYear() || (y === start.getFullYear() && m < start.getMonth())) { y = start.getFullYear(); m = start.getMonth(); } }
      for (let i = 0; i < 400; i++) { const last = new Date(y, m + 1, 0).getDate(), d = new Date(y, m, Math.min(day, last)); if (ymd(d) > end) break; push(d); m++; if (m > 11) { m = 0; y++; } }
    } else if (a.rep === 'y') {
      for (let y = Math.max(start.getFullYear(), D(from).getFullYear()); y <= D(end).getFullYear(); y++) { const last = new Date(y, start.getMonth() + 1, 0).getDate(); push(new Date(y, start.getMonth(), Math.min(start.getDate(), last))); }
    } else if (a.rep === 'ly') {
      const L = window.DDLunar; if (!L || !L.ok) return a.date >= from && a.date <= end ? [a.date] : [];
      const l = a.lunar || L.of(new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12)); if (!l) return out;
      let cur = D(from) > start ? D(from) : start;
      for (let i = 0; i < 120; i++) { const n = L.next(l.m, l.d, l.leap, cur); if (!n || ymd(n) > end) break; push(n); cur = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); }
    }
    return out;
  }
  // 펼친 일정: 원래 항목을 복사해 date를 그날로, base=첫날, done=그날 끝냈는지
  function expand(items, from, to) {
    const out = [];
    (items || []).forEach(a => dates(a, from, to).forEach(d => out.push(Object.assign({}, a, { date: d, base: a.date, done: a.rep ? (a.doneOn || []).includes(d) : !!a.done, occ: !!a.rep }))));
    return out.sort((x, y) => `${x.date}T${x.time || '00:00'}`.localeCompare(`${y.date}T${y.time || '00:00'}`));
  }
  // 앞으로(오늘부터 n일) 안 끝난 것
  function upcoming(items, n) { const t = new Date(), f = ymd(t), e = new Date(t); e.setDate(e.getDate() + (n || 60)); return expand(items, f, ymd(e)).filter(a => !a.done); }
  const load = () => { try { return (JSON.parse(localStorage.getItem('argon_schedule_v1') || 'null') || {}).items || []; } catch (e) { return []; } };
  window.DDSched = { dates, expand, upcoming, load, REP, ymd };
})();
