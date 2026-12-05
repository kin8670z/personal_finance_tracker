// 🎲 요일 컨셉 (사용자 요청 2026-12-04): 컨셉 모음 POOL에서 매주 월요일에 요일별(월~목·토·일) 컨셉을 랜덤으로 정하고 그 주 내내 그대로 — 금요일은 늘 🎉 불금
// argon_dayquest_v1 = { weeks: { 'YYYY-MM-DD'(월요일): { plan: { 0..6: 컨셉id }, seen, rr(다시 뽑기 쓴 날), done: { 'YYYY-MM-DD': { ok, pick, c, at } } } } }
// 해낸 미션은 friday.js collect에 '🎲 요일 미션'으로 들어가 보스 데미지(+20)·가챠 점수가 됨
(function () {
  const KEY = 'argon_dayquest_v1';
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return ymd(d); };
  const monOf = s => { const d = D(s || ymd(new Date())), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ymd(d); };
  const today = () => ymd(new Date());
  const cnt = (arr, f) => (arr || []).filter(f).length;
  // how: auto(앱 기록으로 저절로) · pick(미션 뽑기 → 했어요) · count(n번 누르기) · check(했어요 한 번)
  const POOL = [
    { id: 'nospend', e: '💸', n: '무지출 데이', d: '오늘 하루 0원 도전! 가계부에 지출이 없으면 자정에 성공', how: 'auto', go: './index.html', late: 1,
      ok: d => !cnt(load('argon_tx_v3', []), t => t.type === 'expense' && t.date === d), live: d => { const n = cnt(load('argon_tx_v3', []), t => t.type === 'expense' && t.date === d); return n ? `오늘 지출 ${n}건 — 내일 다시 도전!` : '아직 0원 👍 이대로 자정까지!'; } },
    { id: 'try', e: '🧭', n: '해봄 데이', d: '안 해 본 작은 일 하나 해 보기', how: 'pick', go: './firsts.html',
      picks: ['안 가 본 점심집 가 보기', '처음 듣는 장르 노래 한 곡', '새 영어 단어 3개 외우기', '안 타 본 길로 퇴근하기', '아이랑 처음 해 보는 놀이', '안 먹어 본 편의점 신상 먹기', '새 레시피 하나 해 보기', '동료에게 먼저 커피 사기', '처음 보는 동네 산책', '안 읽던 분야 기사 하나 읽기'] },
    { id: 'family', e: '🏡', n: '가족 15분', d: '퇴근하고 아이랑 15분 오롯이 놀기', how: 'pick', go: './quiz.html',
      picks: ['🙋 우리 집 퀴즈쇼 한 판', '🎤 우리집 노래방 한 곡', '🗝️ 집안 보물찾기', '🎲 가족 빙고 한 칸', '🎨 같이 그림 그리기', '📚 그림책 두 권 읽어 주기', '🧱 블록 성 쌓기', '🤸 이불 위 레슬링', '🕵️ 누가 먹었을까? 추리 한 판'] },
    { id: 'move', e: '🏃', n: '움직이는 날', d: '운동 기록 하나 남기기 (산책·계단도 OK)', how: 'auto', go: './workout.html', manual: 1,
      ok: d => cnt(((load('argon_workout_v1', {}) || {}).logs), l => l.date === d) > 0 },
    { id: 'record', e: '📝', n: '기록 덕후 데이', d: '오늘 앱에 기록 5개 남기기', how: 'auto', go: './today.html',
      ok: d => { const F = window.DDFri; return F ? F.collect(monOf(d)).ev.filter(x => x.d === d && x.k !== 'quest').length >= 5 : false; },
      live: d => { const F = window.DDFri, n = F ? F.collect(monOf(d)).ev.filter(x => x.d === d && x.k !== 'quest').length : 0; return `오늘 기록 ${n} / 5`; } },
    { id: 'thanks', e: '🙏', n: '감사 데이', d: '감사한 일 세 줄 쓰기', how: 'auto', go: './mind.html#me', manual: 1,
      ok: d => cnt(((load('argon_mind_v1', {}) || {}).thanks), x => x.d === d) >= 3, live: d => `감사 ${cnt(((load('argon_mind_v1', {}) || {}).thanks), x => x.d === d)} / 3줄` },
    { id: 'tidy', e: '🧹', n: '정리 10분', d: '딱 한 곳만 10분 정리', how: 'pick', go: './timer.html',
      picks: ['책상 서랍 하나', '냉장고 한 칸', '휴대폰 사진 50장 지우기', '메일함 정리', '장난감 바구니', '현관 신발장', '노트북 바탕화면', '옷장 한 칸', '가방 속 영수증', '욕실 선반'] },
    { id: 'photo', e: '📷', n: '순간 포착', d: '오늘의 한 장 찍어 남기기', how: 'auto', go: './photoday.html',
      ok: d => !!(load('photoday_index_v1', {}) || {})[d] },
    { id: 'phone', e: '📵', n: '폰 내려놓기', d: '저녁 1시간 폰을 멀리 두기', how: 'check', go: './breathe.html' },
    { id: 'praise', e: '💬', n: '칭찬 릴레이', d: '가족에게 칭찬 세 번 하기', how: 'count', max: 3 },
    { id: 'chef', e: '🍳', n: '집밥 셰프', d: '오늘 저녁은 집밥으로', how: 'check', go: './recipes.html' },
    { id: 'learn', e: '📖', n: '배움 한 스푼', d: '개발 퀴즈를 풀거나 오늘 배운 것 하나 적기', how: 'auto', go: './til.html',
      ok: d => cnt(((load('argon_til_v1', {}) || {}).items), x => x.date === d) > 0 || Object.keys((((load('argon_devquiz_v1', null) || {}).days || {})[d] || {}).res || {}).length > 0 },
    { id: 'art', e: '🎨', n: '아이 작품 데이', d: '아이랑 그림·만들기·종이접기 하나 완성', how: 'auto', manual: 1, go: './origami.html', ok: d => cnt(((load('argon_origami_v1', {}) || {}).made), x => x.d === d) + cnt(((load('argon_paint_v1', {}) || {}).items), x => x.d === d) > 0 },
    { id: 'sleep', e: '😴', n: '꿀잠 데이', d: '오늘은 23시 전에 눕기', how: 'check', go: './sleep.html' },
    { id: 'water', e: '💧', n: '물 데이', d: '물 8잔 마시기', how: 'count', max: 8 },
    { id: 'kind', e: '🤝', n: '작은 친절', d: '누군가에게 작은 친절 하나', how: 'pick',
      picks: ['엘리베이터 잡아 주기', '고맙다는 메시지 보내기', '동료 커피 챙기기', '부모님께 안부 전화', '배우자 일 하나 대신 하기', '경비·택배 기사님께 인사', '후기·별점 남겨 주기'] }
  ];
  const P = {}; POOL.forEach(c => { P[c.id] = c; });
  const FRI = { id: 'fri', e: '🎉', n: '불금', d: '퇴근 카운트다운 → 보스 최종 일격 → 랩드 → 가챠', how: 'fri', go: './boss.html' };
  const WD = '월화수목금토일';
  function rng(seed) { let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const st = () => Object.assign({ weeks: {} }, load(KEY, {}) || {});
  function plan(ws, s) {
    s = s || st(); ws = ws || monOf();
    if (!s.weeks[ws] || !s.weeks[ws].plan) {
      const r = rng('dq' + ws), prevPlan = Object.values((s.weeks[add(ws, -7)] || {}).plan || {}), ids = POOL.map(c => c.id).sort((a, b) => (prevPlan.includes(a) - prevPlan.includes(b)) || (r() - .5));
      const pick = ids.slice(0, 6).sort(() => r() - .5), pl = {}; [0, 1, 2, 3, 5, 6].forEach((i, k) => { pl[i] = pick[k]; });
      s.weeks[ws] = Object.assign(s.weeks[ws] || {}, { plan: pl, done: (s.weeks[ws] || {}).done || {} }); save(KEY, s);
    }
    return s.weeks[ws];
  }
  const dayIdx = d => (D(d).getDay() + 6) % 7;
  function of(d) { d = d || today(); const i = dayIdx(d); if (i === 4) return FRI; const W = plan(monOf(d)); return P[W.plan[i]] || FRI; }
  // 그날 미션 상태: { c 컨셉, ok, rec(사람이 남긴 것), status 글 }
  function state(d) {
    d = d || today(); const c = of(d), W = plan(monOf(d)), rec = (W.done || {})[d] || {}, t = today();
    if (c.how === 'fri') return { c, ok: false, rec, status: '' };
    let ok = !!rec.ok;
    if (c.how === 'auto') { try { ok = ok || (c.ok(d) && (!c.late || d < t)); } catch (e) {} }
    if (c.how === 'count') ok = (rec.c || 0) >= c.max;
    let status = ok ? '✅ 성공!' : '';
    if (!ok) { if (c.how === 'auto') { try { status = c.live ? c.live(d) : '기록하면 저절로 성공'; } catch (e) {} } else if (c.how === 'count') status = `${rec.c || 0} / ${c.max}`; else if (c.how === 'pick') status = rec.pick ? `미션: ${rec.pick}` : '미션을 뽑아요'; else status = '해내면 눌러 주세요'; }
    return { c, ok, rec, status };
  }
  function setRec(d, f) { const s = st(), ws = monOf(d); plan(ws, s); const W = s.weeks[ws]; W.done = W.done || {}; const r = Object.assign({}, W.done[d] || {}); f(r); r.at = Date.now(); W.done[d] = r; save(KEY, s); }
  function act(d, kind) {
    d = d || today(); const x = state(d), c = x.c;
    if (kind === 'pick' && c.picks) setRec(d, r => { const ps = c.picks.filter(p => p !== r.pick); r.pick = ps[Math.floor(Math.random() * ps.length)]; });
    else if (kind === 'done') setRec(d, r => { r.ok = true; });
    else if (kind === 'undo') setRec(d, r => { r.ok = false; if (c.how === 'count') r.c = Math.max(0, (r.c || 0) - 1); });
    else if (kind === 'plus') setRec(d, r => { r.c = Math.min(c.max, (r.c || 0) + 1); if (r.c >= c.max) r.ok = true; });
    return state(d);
  }
  // 이번 주 다시 뽑기 (한 주 한 번): 오늘부터 남은 요일 중 아직 안 한 것만 새 컨셉으로
  function reroll() {
    const s = st(), ws = monOf(), W = plan(ws, s), t = today(); if (W.rr) return false;
    const used = Object.values(W.plan), left = POOL.map(c => c.id).filter(id => !used.includes(id)).sort(() => Math.random() - .5);
    [0, 1, 2, 3, 5, 6].forEach(i => { const d = add(ws, i); if (d >= t && !state(d).ok && left.length) { left.push(W.plan[i]); W.plan[i] = left.shift(); } });
    W.rr = t; save(KEY, s); return true;
  }
  function seen(ws) { const s = st(); ws = ws || monOf(); plan(ws, s); const W = s.weeks[ws]; const was = !!W.seen; if (!was) { W.seen = 1; save(KEY, s); } return was; }
  // 지난 날 성공 목록 (friday.js가 보스 점수로 씀)
  function wins(ws) { const out = []; for (let i = 0; i < 7; i++) { const d = add(ws, i); if (d > today() || i === 4) continue; const s = st(); if (!s.weeks[ws] || !s.weeks[ws].plan) continue; try { if (state(d).ok) out.push(d); } catch (e) {} } return out; }
  // 미션 버튼 묶음 (오늘 화면·요일 컨셉 화면 같이 씀) — 누르면 전역 dqAct(날짜, 종류)를 부름
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function ui(d, small) {
    d = d || today(); const x = state(d), c = x.c, r = x.rec, fut = d > today(), B = (k, l, main) => `<span role="button" tabindex="0" onclick="event.preventDefault();event.stopPropagation();dqAct('${d}','${k}')" class="cursor-pointer inline-block px-3 py-1.5 rounded-full text-xs font-extrabold ${main ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}">${l}</span>`;
    if (c.how === 'fri') return '';
    let h = `<p class="text-sm font-extrabold ${x.ok ? 'text-emerald-600' : 'text-slate-800'}">${esc(x.status)}</p>`;
    if (c.how === 'count') h += `<div class="flex gap-1 mt-1.5">${Array.from({ length: c.max }, (_, i) => `<span class="w-5 h-2 rounded-full ${i < (r.c || 0) ? 'bg-emerald-500' : 'bg-slate-200'}"></span>`).join('')}</div>`;
    if (fut) return h.replace(esc(x.status), '🔒 그날이 되면 열려요');
    const bs = [];
    if (!x.ok) {
      if (c.how === 'pick') { if (!r.pick) bs.push(B('pick', '🎲 미션 뽑기', 1)); else { bs.push(B('done', '✅ 했어요', 1)); bs.push(B('pick', '🔄 다른 미션')); } }
      else if (c.how === 'check') bs.push(B('done', '✅ 했어요', 1));
      else if (c.how === 'count') bs.push(B('plus', '＋1', 1));
      else if (c.manual) bs.push(B('done', '✅ 직접 했어요'));
    } else { h += `<p class="text-[11px] font-bold text-rose-600 mt-0.5">⚔️ 이번 주 보스에게 +20 데미지!</p>`; if (c.how !== 'auto' || r.ok) bs.push(B('undo', '되돌리기')); }
    if (c.go && !small) bs.push(`<a href="${c.go}" onclick="event.stopPropagation()" class="inline-block px-3 py-1.5 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700">바로 가기 →</a>`);
    return h + (bs.length ? `<div class="flex flex-wrap gap-1.5 mt-2">${bs.join('')}</div>` : '');
  }
  window.DDDay = { KEY, POOL, P, FRI, WD, plan, of, state, act, reroll, seen, wins, monOf, add, ui, today };
})();
