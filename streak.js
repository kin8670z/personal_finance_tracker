// 🔥 든든 스트릭 (사용자 요청 2026-12-04, 듀오링고 참고): 앱에 기록을 하나라도 남긴 날이 며칠째 이어지는지
// 기록한 날 = activity.js DDActivity.events()(저장된 기록의 id·createdAt 날짜). 빠진 날은 🧊 보호권이 저절로 막아 줌.
// argon_streak_v1 = { frz 보호권 수(최대 3), used{날짜: 쓴 날}, checked 마지막으로 확인한 어제 날짜, best, bestEnd, mile{'시작날:7'}, boss{주 월요일}, cel{'시작날:n'} }
(function () {
  const KEY = 'argon_streak_v1', MAXF = 3, MILES = [7, 30, 50, 100, 200, 365];
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const add = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  function days() {
    const A = window.DDActivity; if (!A) return new Set();
    try { A.reset(); } catch (e) {}
    return new Set(A.events().filter(e => e.k !== KEY).map(e => e.d));
  }
  function state() {
    const st = Object.assign({ frz: 1, used: {}, checked: '', best: 0, bestEnd: '', mile: {}, boss: {}, cel: {} }, load(KEY, {}) || {}), set = days(), T = ymd(new Date()), Y = add(T, -1);
    let changed = false, froze = [];
    const has = d => set.has(d) || !!st.used[d];
    // 지난번 확인 뒤로 빠진 날 → 보호권으로 막기 (이어지던 줄이 있을 때만)
    if (st.checked && st.checked < Y) {
      for (let d = add(st.checked, 1); d <= Y; d = add(d, 1)) {
        if (has(d)) continue;
        if (has(add(d, -1)) && st.frz > 0) { st.frz--; st.used[d] = T; froze.push(d); changed = true; } else break;
      }
    }
    if (st.checked !== Y) { st.checked = Y; changed = true; }
    // 보스 처치 보상 +1
    try { const F = window.DDFri; if (F) { const ws = F.monOf(), B = F.boss(ws); if (B.res === 'win' && !st.boss[ws]) { st.boss[ws] = T; st.frz = Math.min(MAXF, st.frz + 1); changed = true; } } } catch (e) {}
    const today = set.has(T);
    let n = 0, d = today ? T : Y; while (has(d)) { n++; d = add(d, -1); }
    const start = add(d, 1);
    // 7일마다 보호권 +1
    if (n >= 7) { const k = start + ':' + Math.floor(n / 7); if (!st.mile[k]) { st.mile[k] = T; st.frz = Math.min(MAXF, st.frz + 1); changed = true; } }
    if (n > st.best) { st.best = n; st.bestEnd = today ? T : Y; changed = true; }
    const mile = today && MILES.includes(n) && !st.cel[start + ':' + n] ? n : 0;
    if (mile) { st.cel[start + ':' + n] = T; changed = true; }
    if (changed) save(KEY, st);
    return { n, today, start, frz: st.frz, best: st.best, used: st.used, froze, mile, set };
  }
  window.DDStreak = { KEY, MAXF, MILES, state, add, ymd };
})();
