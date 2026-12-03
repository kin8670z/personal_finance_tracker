// 🏆 든든 업적 — 앱에 쌓인 기록으로 배지를 계산 (기기 안에서만, activity.js 필요). badges.html·today.html이 같이 씀.
// 딴 날짜는 argon_badges_v1.got['배지id:단계'] = 'YYYY-MM-DD' (기기 간 동기화), 오늘 카드에서 본 건 seen.
(function () {
  const L = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const KEY = 'argon_badges_v1';
  // [id, 아이콘, 이름, 단위, [단계 목표…], 무엇을 세는지(설명), 링크]
  const FAM = [
    ['streak', '🔥', '연속 기록', '일 연속', [3, 7, 30, 100], '하루도 빠짐없이 뭐든 기록한 날', './today.html'],
    ['days', '📅', '든든과 함께', '일', [10, 50, 200, 365], '기록이 하나라도 있는 날', './today.html'],
    ['tx', '💸', '가계부 꼬박꼬박', '개', [10, 100, 500, 1000], '가계부 기록', './index.html'],
    ['allround', '🌈', '올라운더', '번', [1, 10, 50], '하루에 돈·건강·아이·공부 기록을 다 한 날', './pet.html'],
    ['pet', '🐣', '든든이 키우기', '단계', [1, 2, 3, 4, 5], '든든이가 자란 단계', './pet.html'],
    ['read', '📖', '연재 독자', '화', [1, 10, 50, 100, 300], '연재 소설에서 읽은 화', './serial.html'],
    ['vote', '🗳️', '이야기 감독', '표', [1, 10, 30], '연재 다음 화 투표', './serial.html'],
    ['note', '💬', '열혈 댓글러', '개', [1, 10, 30], '연재 감상 한 줄', './serial.html'],
    ['kidsay', '💬', '아이 어록 수집가', '개', [1, 10, 50, 100], '아이 어록 기록', './kidsay.html'],
    ['firsts', '🌟', '순간 포착', '개', [1, 10, 30], '우리 아이 순간들', './firsts.html'],
    ['photo', '📷', '하루 한 장', '장', [1, 30, 100, 365], '하루 한 장 사진', './photoday.html'],
    ['diary', '📔', '한 줄 작가', '개', [1, 30, 100, 365], '한줄 일기', './diary.html'],
    ['mood', '🙂', '마음 날씨', '일', [7, 30, 100], '기분 남긴 날', './mood.html'],
    ['workout', '🏃', '움직이는 사람', '번', [1, 10, 50, 100], '운동 기록', './workout.html'],
    ['sleep', '😴', '잠 기록', '일', [7, 30, 100], '수면 기록', './sleep.html'],
    ['prices', '🛒', '알뜰 장보기', '번', [5, 30, 100], '장바구니 물가 기록', './prices.html'],
    ['points', '🪙', '포인트 지킴이', '곳', [1, 5], '포인트 지갑에 넣은 곳', './points.html'],
    ['savings', '🏦', '만기 축하', '번', [1, 3, 10], '예적금 만기 받은 것', './savings.html'],
    ['songs', '🎤', '우리집 작곡가', '곡', [1, 5, 20], '노래방에 만든 노래', './songs.html'],
    ['conquer', '🚉', '출퇴근 정복', '번', [10, 50, 100, 365], '출퇴근 도장', './conquer.html'],
    ['devq', '💻', '코드 근육', '문제', [10, 50, 150], '개발 퀴즈 맞힌 문제', './devquiz.html'],
    ['quiz', '🙋', '퀴즈쇼 진행자', '판', [1, 10, 30], '우리 집 퀴즈쇼', './quiz.html'],
    ['mystery', '🕵️', '명탐정', '건', [1, 10, 30], '해결한 추리 사건', './mystery.html'],
    ['early', '🌅', '아침형 인간', '번', [1, 10, 50], '새벽 5~7시에 한 기록', './today.html'],
    ['owl', '🦉', '올빼미', '번', [1, 10, 50], '자정~새벽 4시에 한 기록', './today.html'],
    ['backup', '💾', '든든한 백업', '번', [1], '전체 백업 해 두기', './backup.html'],
  ];
  function values() {
    const A = window.DDActivity, evs = A ? A.events() : [], byKey = {}, days = new Set(), dayCats = {};
    evs.forEach(e => { byKey[e.k] = (byKey[e.k] || 0) + 1; days.add(e.d); (dayCats[e.d] = dayCats[e.d] || new Set()).add(e.c); });
    let streak = 0; { const d = new Date(); if (!days.has(ymd(d))) d.setDate(d.getDate() - 1); while (days.has(ymd(d))) { streak++; d.setDate(d.getDate() - 1); } }
    const ser = L('argon_serial_v1', {}) || {}, reads = Object.values(ser.reads || {}).reduce((a, r) => a + Object.keys(r || {}).length, 0);
    const ph = L('photoday_index_v1', {}), moodDays = Object.keys((L('argon_mood_v1', {}) || {}).days || {}).length;
    const n = k => byKey[k] || 0;
    return {
      streak, days: days.size, tx: n('argon_tx_v3'), allround: Object.values(dayCats).filter(s => ['money', 'health', 'kid', 'study'].every(c => s.has(c))).length,
      pet: A ? A.stage(A.xp(evs)) : 0, read: reads, vote: Object.keys(ser.votes || {}).length, note: (ser.notes || []).length,
      kidsay: n('argon_kidsay_v1'), firsts: n('argon_firsts_v1'), photo: Array.isArray(ph) ? ph.length : Object.keys(ph || {}).length,
      diary: ((L('argon_diary_v1', {}) || {}).entries || []).length || n('argon_diary_v1'), mood: moodDays, workout: n('argon_workout_v1'), sleep: n('argon_sleep_v1'),
      prices: ((L('argon_prices_v1', {}) || {}).recs || []).length, points: ((L('argon_points_v1', {}) || {}).items || []).length,
      savings: ((L('argon_savings_v1', {}) || {}).items || []).filter(i => i.done).length, songs: ((L('argon_songs_v1', {}) || {}).songs || []).length,
      conquer: ((L('argon_conquer_v1', {}) || {}).logs || []).length, devq: Object.values((L('argon_devquiz_v1', {}) || {}).cards || {}).reduce((a, c) => a + (c.ok || 0), 0),
      quiz: ((L('argon_quiz_v1', {}) || {}).games || []).length, mystery: ((L('argon_mystery_v1', {}) || {}).log || []).filter(g => g.ok).length,
      early: evs.filter(e => e.h >= 5 && e.h < 7).length, owl: evs.filter(e => e.h < 4).length, backup: localStorage.getItem('backup_last_v1') ? 1 : 0,
    };
  }
  // 계산 + 새로 딴 배지 기록. 돌려줌: { fams:[{…, v, tier, next}], got, newOnes:[{id, icon, name, goal, unit}] }
  function check() {
    const st = Object.assign({ got: {}, seen: {} }, L(KEY, {})), v = values(), today = ymd(new Date()), newOnes = [];
    const fams = FAM.map(([id, icon, name, unit, goals, desc, href]) => {
      const val = v[id] || 0; let tier = 0;
      goals.forEach((g, i) => { if (val >= g) { tier = i + 1; const k = id + ':' + (i + 1); if (!st.got[k]) { st.got[k] = today; newOnes.push({ k, id, icon, name, goal: g, unit }); } } });
      return { id, icon, name, unit, goals, desc, href, v: val, tier, next: goals[tier] };
    });
    if (newOnes.length) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
    const unseen = Object.keys(st.got).filter(k => !st.seen[k]).map(k => { const [id, t] = k.split(':'), f = FAM.find(x => x[0] === id); return f ? { k, id, icon: f[1], name: f[2], goal: f[4][t - 1], unit: f[3], d: st.got[k] } : null; }).filter(Boolean).sort((a, b) => b.d.localeCompare(a.d));
    return { fams, got: st.got, newOnes, unseen, total: FAM.reduce((a, f) => a + f[4].length, 0), have: Object.keys(st.got).length };
  }
  function markSeen() { const st = Object.assign({ got: {}, seen: {} }, L(KEY, {})); Object.keys(st.got).forEach(k => st.seen[k] = 1); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  window.DDBadges = { FAM, values, check, markSeen };
})();
