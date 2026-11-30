// 🎮 게임방 공통: 하는 사람·효과음·최고 기록(수정·삭제)·오버레이·효과음·축하
// const K = GK({ key: 'game_snake_v1', unit: '점', asc: false, fmt: s => ... })
(function () {
  const e2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let ac;
  window.GK = function (opt) {
    const o = Object.assign({ unit: '점', asc: false, keep: 20, fmt: null, extra: null }, opt);
    let st = {}; try { st = JSON.parse(localStorage.getItem(o.key) || '{}') || {}; } catch (e) {}
    st = Object.assign({ player: '', sound: true, scores: [] }, st);
    const save = () => { try { st.bt = st.scores[0] ? fmt(st.scores[0]) : ''; st.n = (st.n || 0); localStorage.setItem(o.key, JSON.stringify(st)); } catch (e) {} };
    const fmt = r => o.fmt ? o.fmt(r.s, r) : `${Number(r.s).toLocaleString()}${o.unit}`;
    const sort = () => st.scores.sort((a, b) => o.asc ? a.s - b.s : b.s - a.s);
    const kidNames = () => { try { return ((JSON.parse(localStorage.getItem('argon_kid_v1') || '{}') || {}).kids || []).map(k => k.name).filter(Boolean); } catch (e) { return []; } };
    const K = {
      st, save,
      beep(f, d = .08, type = 'sine', vol = .07) { if (!st.sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const x = ac.createOscillator(), v = ac.createGain(), n = ac.currentTime; x.type = type; x.frequency.value = f; v.gain.setValueAtTime(vol, n); v.gain.exponentialRampToValueAtTime(.001, n + d); x.connect(v).connect(ac.destination); x.start(n); x.stop(n + d + .02); } catch (e) {} },
      tune(notes, gap = .1) { notes.forEach((f, i) => setTimeout(() => K.beep(f, .15, 'triangle'), i * gap * 1000)); },
      add(s, extra) { st.n = (st.n || 0) + 1; st.last = Date.now(); const rec = Object.assign({ id: Date.now(), d: today(), s, who: st.player || '' }, extra || {}); st.scores.push(rec); sort(); st.scores = st.scores.slice(0, o.keep); save(); K.renderScores(); return st.scores.findIndex(x => x.id === rec.id) + 1; },
      best() { return st.scores[0] || null; },
      bestTxt() { const b = K.best(); return b ? `🏆 최고 ${fmt(b)}${b.who ? ` · ${e2(b.who)}` : ''}` : ''; },
      renderPlayers(id = 'gkPlayers') {
        const el = document.getElementById(id); if (!el) return;
        const ppl = ['', ...new Set([...kidNames(), '엄마', '아빠', ...st.scores.map(s => s.who).filter(Boolean)])];
        el.innerHTML = ppl.map(p => `<button type="button" data-p="${e2(p)}" aria-pressed="${p === st.player}" class="px-2.5 py-1 rounded-full text-xs font-extrabold ${p === st.player ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}">${p ? e2(p) : '이름 없이'}</button>`).join('');
        el.querySelectorAll('button').forEach(b => b.onclick = () => { st.player = b.dataset.p; save(); K.renderPlayers(id); });
        const snd = document.getElementById('gkSound'); if (snd) { snd.checked = !!st.sound; snd.onchange = () => { st.sound = snd.checked; save(); }; }
      },
      renderScores(id = 'gkScores') {
        const el = document.getElementById(id); if (!el) return; const mdf = typeof md === 'function' ? md : (s => s);
        const cnt = document.getElementById('gkCount'); if (cnt) cnt.textContent = st.scores.length ? `${st.scores.length}판` : '';
        el.innerHTML = st.scores.slice(0, 10).map((r, i) => `<div class="flex items-center gap-2 py-1.5 border-b border-slate-100"><span class="w-6 text-center font-black ${i < 3 ? 'text-amber-600' : 'text-slate-500'}">${i + 1}</span><span class="flex-1 min-w-0"><span class="text-sm font-extrabold text-slate-900 num">${fmt(r)}</span> <span class="text-[11px] font-bold text-slate-500">${r.x ? `${e2(r.x)} · ` : ''}${r.who ? `${e2(r.who)} · ` : ''}${mdf(r.d)}</span></span><span role="button" tabindex="0" data-id="${r.id}" class="cursor-pointer text-[11px] font-bold text-indigo-600 px-1">수정</span></div>`).join('') || '<p class="text-xs text-slate-500">아직 기록이 없어요. 한 판 해 볼까요? 🎮</p>';
        el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => K.edit(+b.dataset.id));
      },
      edit(rid) {
        const r = st.scores.find(x => x.id === rid); if (!r || !window.editSheet) return;
        editSheet({ title: '기록 고치기', fields: [{ k: 'who', label: '누가 했나요', value: r.who || '', max: 10, placeholder: '예: 콩이' }, { k: 'd', label: '날짜', type: 'date', value: r.d }],
          onDelete: () => { st.scores = st.scores.filter(x => x.id !== rid); save(); K.renderScores(); K.renderPlayers(); },
          onSave: v => { r.who = v.who; r.d = v.d || r.d; save(); K.renderScores(); K.renderPlayers(); } });
      },
      overlay(html, id = 'gkOv') { const el = document.getElementById(id); if (!el) return; if (html == null) { el.classList.add('hidden'); return; } el.innerHTML = html; el.classList.remove('hidden'); },
      celebrate(e = '🎉') { for (let k = 0; k < 26; k++) { const s = document.createElement('span'); s.textContent = [e, '⭐', '🎊', '✨'][k % 4]; s.style.cssText = `position:fixed;top:-20px;left:${Math.random() * 100}vw;font-size:26px;pointer-events:none;z-index:80;transition:transform ${1.4 + Math.random() * 1.4}s linear,opacity 3s`; document.body.appendChild(s); requestAnimationFrame(() => { s.style.transform = `translateY(110vh) rotate(${Math.random() * 720}deg)`; }); setTimeout(() => s.remove(), 3200); } },
    };
    st.seen = Date.now(); save();
    return K;
  };
})();
