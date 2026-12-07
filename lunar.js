// 든든: 음력 도우미 DDLunar — dday·today·week 화면 <head>에서 pwa.js보다 먼저 불러옴
// 🌙 음력 (사용자 요청 2026-12-07): 폰 브라우저의 한국 음력(dangi) 달력 — D-Day 음력 반복은 날짜(date)를 다음 음력 날로 저절로 맞춰 둠
(function () {
  let f = null;
  try { f = new Intl.DateTimeFormat('ko-KR-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Seoul' }); if (f.resolvedOptions().calendar !== 'dangi') f = null; } catch (e) { f = null; }
  const of = dt => { const p = f.formatToParts(dt), mv = p.find(x => x.type === 'month').value; return { m: +String(mv).replace(/\D/g, ''), leap: /윤/.test(mv), d: +p.find(x => x.type === 'day').value }; };
  // from(날짜) 이후 처음 오는 음력 m월 d일 (30일이 없는 작은달이면 그달 29일, 윤달이 없으면 평달)
  function next(m, d, leap, from) {
    if (!f) return null;
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
    for (let i = 0; i < 800; i++) {
      const x = new Date(base); x.setDate(base.getDate() + i); const l = of(x);
      if (l.m !== m || l.leap !== !!leap) continue;
      if (l.d === d) return x;
      if (d === 30 && l.d === 29) { const y = new Date(x); y.setDate(x.getDate() + 1); if (of(y).d === 1) return x; }
    }
    return leap ? next(m, d, false, from) : null;
  }
  const label = l => l ? `음력 ${l.leap ? '윤' : ''}${l.m}월 ${l.d}일` : '';
  const pad = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  window.DDLunar = { ok: !!f, of: dt => f ? of(dt) : null, next, label, ymd };
  // D-Day 음력 '매년'은 지난 날짜를 다음 음력 날로 (다른 화면들이 date만 봐도 맞게)
  try {
    const k = 'argon_dday_v1', s = JSON.parse(localStorage.getItem(k) || 'null');
    if (f && s && Array.isArray(s.items)) {
      const t = new Date(); t.setHours(0, 0, 0, 0); let ch = false;
      s.items.forEach(it => { if (!(it.lunar && it.lunar.rep)) return; const [y, mo, da] = String(it.date || '').split('-').map(Number); const cur = y ? new Date(y, mo - 1, da) : null; if (cur && cur >= t) return; const n = next(it.lunar.m, it.lunar.d, it.lunar.leap, t); if (n) { it.date = ymd(n); ch = true; } });
      if (ch) localStorage.setItem(k, JSON.stringify(s));
    }
  } catch (e) {}
})();
