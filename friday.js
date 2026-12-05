// 🎉 금요일 묶음 공통 (주간 보스전 boss.html · 위클리 랩드 wrapped.html · 금요 가챠 gacha.html · 오늘 화면)
// 한 주(월~일) 동안 앱에 남긴 기록을 모아 점수로 바꿈 — 보스 데미지·가챠 뽑기권·랩드 통계가 같이 씀 (사용자 요청 2026-12-04)
(function () {
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return ymd(d); };
  const monOf = s => { const d = D(s || ymd(new Date())), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ymd(d); };
  // [종류, 이모지, 이름, 한 번에 점수, 하루 최대 횟수]
  const KINDS = [
    ['work', '💼', '업무일지', 3, 6], ['habit', '💧', '습관', 2, 8], ['workout', '🏃', '운동', 10, 2], ['conquer', '🚇', '출퇴근', 5, 2],
    ['diary', '📔', '한줄 일기', 4, 2], ['mood', '🙂', '기분', 2, 1], ['kidsay', '💬', '아이 어록', 6, 3], ['first', '🌟', '처음·순간', 10, 3],
    ['tx', '📒', '가계부', 1, 10], ['devq', '💻', '개발 퀴즈', 3, 1], ['sleep', '😴', '수면 기록', 2, 2], ['photo', '📷', '하루 한 장', 3, 1],
    ['media', '🎬', '다 본 것', 8, 2], ['serial', '📖', '연재 읽기', 2, 4], ['visit', '📍', '나들이', 8, 2], ['quest', '🎲', '요일 미션', 20, 1], ['origami', '🎨', '아이 작품', 8, 2]
  ];
  const K = {}; KINDS.forEach(k => { K[k[0]] = { id: k[0], e: k[1], n: k[2], p: k[3], max: k[4] }; });
  let inQ = false;
  function collect(ws) {
    ws = ws || monOf(); const we = add(ws, 6), inW = s => s && String(s).slice(0, 10) >= ws && String(s).slice(0, 10) <= we, ev = [];
    const push = (k, d, t) => { if (inW(d)) ev.push({ k, d: String(d).slice(0, 10), t: t || '' }); };
    const tryIt = f => { try { f(); } catch (e) {} };
    tryIt(() => Object.entries(((load('argon_worklog_v1', null) || {}).days) || {}).forEach(([d, x]) => (x.items || []).filter(i => i.st !== 'todo').forEach(i => push('work', d, i.t))));
    tryIt(() => { const H = window.Habits, st = H && H.get(); if (st && st.habits) for (let d = ws; d <= we; d = add(d, 1)) st.habits.forEach(h => { if (H.done(st, h, d)) push('habit', d, h.name); }); });
    tryIt(() => (((load('argon_workout_v1', null) || {}).logs) || []).forEach(l => push('workout', l.date, l.e || l.name)));
    tryIt(() => (((load('argon_conquer_v1', null) || {}).logs) || []).forEach(l => push('conquer', l.d, l.k)));
    tryIt(() => (((load('argon_diary_v1', {}) || {}).entries) || []).forEach(x => push('diary', x.date, x.text)));
    tryIt(() => Object.entries(((load('argon_mood_v1', {}) || {}).days) || {}).forEach(([d, x]) => push('mood', d, x && x.s)));
    tryIt(() => (((load('argon_kidsay_v1', {}) || {}).items) || []).forEach(x => push('kidsay', x.date, x.text)));
    tryIt(() => (((load('argon_firsts_v1', {}) || {}).items) || []).forEach(x => push('first', x.date, x.title)));
    tryIt(() => (load('argon_tx_v3', []) || []).forEach(x => push('tx', x.date, x.merchant)));
    tryIt(() => Object.entries(((load('argon_devquiz_v1', null) || {}).days) || {}).forEach(([d, x]) => { if (x && Object.keys(x.res || {}).length) push('devq', d); }));
    tryIt(() => (((load('argon_sleep_v1', {}) || {}).logs) || []).forEach(l => { if (l.end) push('sleep', ymd(new Date(l.end))); }));
    tryIt(() => Object.keys(load('photoday_index_v1', {}) || {}).forEach(d => push('photo', d)));
    tryIt(() => (((load('argon_media_v1', {}) || {}).items) || []).filter(i => i.status === 'done').forEach(i => push('media', i.date, i.title)));
    tryIt(() => { const r = ((load('argon_serial_v1', {}) || {}).reads) || {}; Object.values(r).forEach(m => Object.values(m || {}).forEach(d => { if (typeof d === 'string') push('serial', d); })); });
    tryIt(() => (((load('argon_origami_v1', {}) || {}).made) || []).forEach(x => push('origami', x.d, x.m)));
    tryIt(() => (((load('argon_paint_v1', {}) || {}).items) || []).forEach(x => push('origami', x.d, x.t || '그림')));
    tryIt(() => (((load('argon_visited_v1', {}) || {}).visits) || []).forEach(v => push('visit', v.date, v.place)));
    tryIt(() => (((load('argon_places_v1', {}) || {}).items) || []).forEach(p => (p.visits || []).forEach(d => push('visit', d, p.name))));
    // 🎲 요일 컨셉 미션 성공 (dayquest.js — 그 안에서 collect를 다시 부르므로 한 번만)
    if (!inQ && window.DDDay) { inQ = true; try { DDDay.wins(ws).forEach(d => push('quest', d, DDDay.of(d).n)); } catch (e) {} finally { inQ = false; } }
    // 하루 최대 횟수까지만 점수
    const cnt = {}, byKind = {}, byDay = {}; let pts = 0;
    ev.sort((a, b) => a.d.localeCompare(b.d)).forEach(x => {
      const c = K[x.k], key = x.k + x.d; cnt[key] = (cnt[key] || 0) + 1; x.p = cnt[key] <= c.max ? c.p : 0;
      byKind[x.k] = byKind[x.k] || { n: 0, p: 0 }; byKind[x.k].n++; byKind[x.k].p += x.p; byDay[x.d] = (byDay[x.d] || 0) + x.p; pts += x.p;
    });
    return { ws, we, ev, byKind, byDay, pts, n: ev.length };
  }
  // 🐉 주간 보스: [이모지, 이름, 무협 모드 이름, 약점 기록 종류, 한 줄, 처치 칭호] — 주마다 차례로 (2026-01-05 주 = 0번)
  const BOSSES = [
    ['🐉', '월요병 드래곤', '혈마 흑룡', 'workout', '월요일 아침마다 이불 속으로 끌어당긴다', '월요병 퇴치사'],
    ['🗿', '야근 골렘', '철갑 강시', 'work', '퇴근 시간만 되면 일거리를 던진다', '칼퇴의 기사'],
    ['👻', '미루기 유령', '귀영 수라', 'habit', '"내일 하지 뭐"를 귀에 속삭인다', '오늘의 해결사'],
    ['💸', '지름신', '금전 마군', 'tx', '장바구니에 자꾸 뭔가를 담게 만든다', '지갑 수호자'],
    ['😴', '졸음 마왕', '수면 마녀', 'sleep', '오후 3시에 눈꺼풀을 내리누른다', '꿀잠 용사'],
    ['📱', '무한스크롤 히드라', '천안 마두', 'diary', '머리 하나를 자르면 쇼츠가 두 개 생긴다', '스크롤 탈출자'],
    ['🌧️', '먹구름 거인', '음풍 노괴', 'mood', '기분 위에 비를 뿌리고 다닌다', '맑음 마법사'],
    ['🍜', '야식 오우거', '탐식 요괴', 'workout', '밤 11시에 라면 냄새를 풍긴다', '야식 사냥꾼'],
    ['🧟', '무한 회의 좀비', '시체 장문인', 'work', '끝난 회의를 자꾸 되살린다', '회의 종결자'],
    ['🦖', '마감 티라노', '천근 마두', 'devq', '마감일만 되면 쿵쿵 달려온다', '마감 조련사'],
    ['🌀', '잡생각 소용돌이', '심마', 'diary', '머릿속을 빙글빙글 어지럽힌다', '마음 정리왕'],
    ['🕷️', '귀차니즘 거미', '나태 독거미', 'habit', '소파에 끈끈한 거미줄을 친다', '부지런 전사']
  ];
  const BKEY = 'argon_boss_v1';
  const bossOf = ws => BOSSES[((Math.round((D(ws) - D('2026-01-05')) / 6048e5) % BOSSES.length) + BOSSES.length) % BOSSES.length];
  const bossName = b => (load('argon_pet_v1', {}) || {}).mode === 'wuxia' ? b[2] : b[1];
  function hpOf(ws, st) {
    const W = ((st || load(BKEY, {}) || {}).weeks || {})[ws]; if (W && W.hp) return W.hp;
    const prev = [1, 2, 3].map(i => collect(add(ws, -7 * i)).pts).filter(p => p > 0), avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
    return Math.max(150, Math.min(800, Math.round((avg ? avg * 1.15 : 200) / 10) * 10)); // 평소 한 주 기록보다 조금 세게 — 기록만으로는 살짝 남고, 금요일 일격(25~35%)으로 마무리
  }
  // 그 주 보스 상태: { b, hp, dmg(기록 데미지, 약점 2배), bonus(최종 일격), left, res 'win'|'flee'|'' }
  function boss(ws, R) {
    ws = ws || monOf(); R = R || collect(ws); const st = load(BKEY, {}) || {}, W = (st.weeks || {})[ws] || {}, b = bossOf(ws), hp = hpOf(ws, st);
    let dmg = 0; Object.entries(R.byKind).forEach(([k, v]) => { dmg += v.p * (k === b[3] ? 2 : 1); });
    const bonus = W.bonus || 0, left = Math.max(0, hp - dmg - bonus);
    return { b, hp, dmg, bonus, left, res: W.res || '', W };
  }
  // 🎰 가챠 뽑기권: 기록 점수 25점마다 1장(최대 10) + 보스 처치 +3 − 이번 주에 쓴 것
  function tickets(ws, R) { ws = ws || monOf(); R = R || collect(ws); const B = boss(ws, R), earn = Math.min(10, Math.floor(R.pts / 25)), bonus = B.res === 'win' ? 3 : 0, spent = (((load('argon_gacha_v1', {}) || {}).spent) || {})[ws] || 0; return { R, earn, bonus, total: earn + bonus, left: Math.max(0, earn + bonus - spent), next: 25 - R.pts % 25 }; }
  // 금요일 낮 12시 ~ 일요일 밤: 최종 일격·가챠가 열리는 때
  function open(now) { const n = now || new Date(), d = n.getDay(); return (d === 5 && n.getHours() >= 12) || d === 6 || d === 0; }
  const WN = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
  function weekLabel(ws) { const d = D(add(ws, 3)); return `${d.getMonth() + 1}월 ${WN[Math.floor((d.getDate() - 1) / 7)]} 주`; }
  window.DDFri = { KINDS, K, collect, monOf, add, ymd, D, open, weekLabel, BOSSES, bossOf, bossName, hpOf, boss, BKEY, tickets };
})();
