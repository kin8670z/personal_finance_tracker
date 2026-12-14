// 🐣 앱 활동 모으기 — 든든이 키우기·든든이가 본 나·주간 신문이 같이 씀 (기기 안에서만 계산)
// 기록 대부분이 id = Date.now() 라서, 저장된 데이터 속 id·createdAt으로 "언제 기록했는지"를 알아낸다.
(function () {
  const CATS = {
    money: ['🍚', '밥', '돈 기록', ['argon_tx_v3', 'argon_nospend_v1', 'argon_lend_v1', 'argon_split_v1', 'argon_coffee_v1', 'argon_fixed_expenses_v3', 'argon_bills_v1', 'argon_networth_v1', 'argon_accounts_v1', 'argon_subs_v1', 'argon_wish_v1', 'argon_gift_v1', 'argon_groupbuy_v1', 'argon_card_perf_v1', 'argon_tax_v1', 'argon_lotto_v1', 'argon_pension_v1', 'argon_ceremony_v1', 'argon_savings_v1', 'argon_points_v1', 'argon_prices_v1', 'argon_benefits_v1', 'argon_whatif_v1', 'argon_trend_v1', 'argon_outgrow_v1']],
    health: ['⚽', '놀이', '건강·운동', ['argon_workout_v1', 'argon_meds_v1', 'argon_hydration_v1', 'argon_hood_v1', 'argon_stations_v1', 'argon_mind_v1', 'argon_breathe_v1', 'argon_health_v1', 'argon_sleep_v1', 'argon_habits_v1', 'argon_mood_v1', 'argon_medical_v1', 'argon_med_appt_v1', 'argon_food_v1', 'argon_lunch_v1', 'argon_meal_v1', 'argon_posture_v1', 'argon_fasting_v1', 'argon_lablog_v1', 'lablog_local_v1']],
    kid: ['💖', '사랑', '아이 기록', ['argon_paint_v1', 'argon_museum_v1', 'argon_court_v1', 'argon_checkup_v1', 'argon_firsts_v1', 'argon_words_v1', 'argon_interview_v1', 'argon_bucket_v1', 'argon_seasonfirst_v1', 'argon_capsule_v1', 'argon_songs_v1', 'argon_kidsay_v1', 'argon_fever_v1', 'argon_daycare_v1', 'argon_santa_v1', 'argon_allowance_v1', 'argon_kidbooks_v1', 'argon_sizes_v1', 'argon_bingo_v1', 'argon_countries_v1', 'argon_tomica_v1', 'argon_kid_v1', 'growth_index_v1', 'voice_index_v1', 'drawing_index_v1', 'storybook_v1', 'piano_v1', 'argon_treasure_v1', 'argon_quiz_v1', 'argon_mystery_v1', 'argon_roadtrip_v1', 'argon_pose_v1', 'argon_talkcard_v1', 'argon_myage_v1']],
    study: ['📚', '공부', '배움·기록', ['argon_english_v1', 'argon_bet_v1', 'argon_alien_v1', 'argon_dayreceipt_v1', 'argon_memoradio_v1', 'argon_multiverse_v1', 'argon_hourworth_v1', 'argon_memes_v1', 'argon_books_v1', 'argon_ripen_v1', 'argon_mandal_v1', 'argon_serial_v1', 'argon_japanese_v1', 'argon_til_v1', 'argon_dict_v1', 'argon_media_v1', 'argon_worklog_v1', 'argon_diary_v1', 'argon_otaku_v1', 'argon_mygames_v1', 'argon_brain_v1', 'argon_jigsaw_v1', 'argon_devquiz_v1', 'argon_wrapup_v1']],
  };
  const SKIP = /^(argon_(sync|mystock|rpg|hall200|credits|shredder|decibel|tapestry|projector|excuse|nav|today_place|weather_places|watch_[a-z_]+|logs|subway|subway_routes|commute_pins|sms_templates|timer|pet|news|mirror|toolkit)_v\d)$/;
  CATS.money[3].push('argon_myindex_v1');
  CATS.health[3].push('argon_warmup_v1');
  CATS.kid[3].push('argon_kidfaq_v1');
  CATS.study[3].push('argon_bgm_v1');
  const catOf = k => { for (const [c, v] of Object.entries(CATS)) if (v[3].includes(k)) return c; return 'snack'; };
  const MIN = 1577836800000;   // 2020-01-01
  function scanKey(k, raw, now, out) {
    let v; try { v = JSON.parse(raw); } catch (e) { return; }
    const seen = new Set(), walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 6) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
      let t = null;
      if (typeof o.createdAt === 'number') t = o.createdAt > 1e14 ? o.createdAt / 1000 : o.createdAt;
      else if (typeof o.id === 'number' && o.id > MIN && o.id < now + 864e5) t = Math.floor(o.id);
      if (t && t > MIN && t <= now + 6e4) { const s = Math.floor(t / 2000); if (!seen.has(s)) { seen.add(s); out.push({ t, k }); } }
      for (const x of Object.values(o)) if (x && typeof x === 'object') walk(x, depth + 1);
    };
    walk(v, 0);
  }
  let cache = null, labRows = [], labReadId = 0;
  async function refreshLab() {
    if (!window.DDLabCanonical) return;
    const id=++labReadId;
    try {
      const rows=await DDLabCanonical.readVisible();
      if(id!==labReadId)return;
      labRows=rows.map(e=>e.record);cache=null;
      window.dispatchEvent(new Event('dd:activity-ready'));
    } catch(e) { if(id===labReadId) window.dispatchEvent(new Event('dd:activity-lab-unavailable')); }
  }
  window.addEventListener('dd:lab-protected-change',refreshLab);
  void refreshLab();
  function events() {
    if (cache) return cache;
    const now = Date.now(), out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k === 'argon_lablog_v1' || k === 'lablog_local_v1') continue;
      if (!(k.startsWith('argon_') || /_index_v\d$/.test(k) || k === 'storybook_v1' || k === 'piano_v1') || SKIP.test(k)) continue;
      scanKey(k, localStorage.getItem(k), now, out);
    }
    scanKey('lablog_local_v1', JSON.stringify(labRows), now, out);
    out.forEach(e => { e.c = catOf(e.k); const d = new Date(e.t); e.d = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; e.h = d.getHours(); e.w = d.getDay(); });
    out.sort((a, b) => a.t - b.t);
    return (cache = out);
  }
  // 하루·종류별 최대 8번만 셈 (몰아서 누르기 방지)
  function xp(evs) { const per = {}; let n = 0; for (const e of evs) { const key = e.d + e.c; per[key] = (per[key] || 0) + 1; if (per[key] <= 8) n++; } return n; }
  const STAGES = [[0, '🥚', '알'], [8, '🐣', '아기'], [40, '🐥', '꼬마'], [120, '🐤', '어린이'], [300, '🐔', '어른'], [700, '👑', '전설']];
  const WSTAGES = [[0, '🌱', '입문'], [8, '🥉', '삼류'], [40, '🥈', '이류'], [120, '🥇', '일류'], [300, '⚔️', '절정'], [700, '🐉', '화경']];
  function stage(n) { let s = 0; STAGES.forEach(([min], i) => { if (n >= min) s = i; }); return s; }
  window.DDActivity = { CATS, events, xp, STAGES, WSTAGES, stage, catOf, reset: () => { cache = null; } };
})();
