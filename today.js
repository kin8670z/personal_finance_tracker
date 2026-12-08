    const load = (k, d) => DDData.readJSON(k, d);
    function save(k, v) { DDData.writeJSON(k, v); }
    const esc = s => DDData.escapeHTML(s);
    const isDark = () => document.documentElement.classList.contains('dark');
    const won = n => Math.round(n || 0).toLocaleString('ko-KR') + '원';
    const pad = n => String(n).padStart(2, '0');
    const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = () => ymd(new Date());
    // 카드 머리 = 왼쪽 제목 + 오른쪽 '이동할 메뉴 이름 →' (사용자 요청 2026-12-04: 전체·열기·기록 같은 제각각 말 대신 메뉴 이름으로 통일)
    let MENU_NAMES = null;
    const menuKey = h => (h || '').replace(/^\.\//, '').split(/[?#]/)[0];
    function menuName(href) {
      if (!MENU_NAMES) { MENU_NAMES = {}; document.querySelectorAll('a.nav-item[href]').forEach(a => { const k = menuKey(a.getAttribute('href')), s = a.querySelector('span'); if (s && !(k in MENU_NAMES)) MENU_NAMES[k] = s.textContent.trim(); }); MENU_NAMES['index.html'] = MENU_NAMES['']; }
      return MENU_NAMES[menuKey(href)] || '';
    }
    const head = (title, link, linkText) => `<div class="tile-head flex items-center justify-between gap-2 mb-2"><h2 class="text-sm md:text-base font-extrabold text-slate-900">${title}</h2>${link ? `<a href="${link}" class="text-[11px] font-bold text-indigo-600 shrink-0">${menuName(link) || linkText || '자세히'} →</a>` : ''}</div>`;
    // 짧은 알림 카드: 머리 + 누르면 가는 한 덩어리(.tile-body) — 짧으면 저절로 반쪽 타일
    const card1 = (title, link, emo, body, href) => head(title, link) + `<a href="${href || link}" class="tile-body flex items-center gap-3">${emo ? `<span class="text-3xl shrink-0">${emo}</span>` : ''}<span class="min-w-0 flex-1">${body}</span></a>`;
    const PLACE_KEY = 'argon_today_place_v1';
    const HOME = { name: '하남시', lat: 37.5393, lng: 127.2149 };

    // ---------- 인사 ----------
    function renderHello() {
      const d = new Date(), h = d.getHours(), W = '일월화수목금토';
      const hi = h < 5 ? '🌙 늦은 밤이에요' : h < 11 ? '☀️ 좋은 아침이에요' : h < 14 ? '🍱 점심 맛있게 드세요' : h < 18 ? '☕ 오후도 힘내요' : h < 22 ? '🌆 오늘도 수고했어요' : '🌙 푹 쉬어요';
      document.getElementById('hello').textContent = hi;
      document.getElementById('dateLine').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 (${W[d.getDay()]})`;
    }

    // ---------- 날씨 (Open-Meteo, 키 없이 무료) ----------
    const WMO = c => c === 0 ? ['☀️', '맑음'] : c <= 2 ? ['🌤️', '구름 조금'] : c === 3 ? ['☁️', '흐림'] : c <= 48 ? ['🌫️', '안개'] : c <= 57 ? ['🌦️', '이슬비'] : c <= 67 ? ['🌧️', '비'] : c <= 77 ? ['🌨️', '눈'] : c <= 82 ? ['🌧️', '소나기'] : c <= 86 ? ['🌨️', '눈 소나기'] : ['⛈️', '뇌우'];
    // 환경부 기준 미세먼지 등급
    const pmGrade = (v, fine) => { const t = fine ? [15, 35, 75] : [30, 80, 150]; return v == null ? ['-', 'text-slate-500', ''] : v <= t[0] ? ['좋음', 'text-sky-600', 'bg-sky-50'] : v <= t[1] ? ['보통', 'text-emerald-600', 'bg-emerald-50'] : v <= t[2] ? ['나쁨', 'text-amber-600', 'bg-amber-50'] : ['매우 나쁨', 'text-rose-600', 'bg-rose-50']; };
    async function loadWeather() {
      const box = document.getElementById('weather'), p = load(PLACE_KEY, HOME);
      try {
        const q = `latitude=${p.lat}&longitude=${p.lng}&timezone=Asia%2FSeoul`;
        const [w, a] = await Promise.all([
          fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,apparent_temperature,weather_code,precipitation&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2`).then(r => { if (!r.ok) throw 0; return r.json(); }),
          fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).then(r => r.ok ? r.json() : null).catch(() => null)
        ]);
        const c = w.current, [ic, desc] = WMO(c.weather_code), hi = Math.round(w.daily.temperature_2m_max[0]), lo = Math.round(w.daily.temperature_2m_min[0]), rain = w.daily.precipitation_probability_max[0];
        try { save('wx_today_v1', { d: today(), place: p.name, feel: Math.round(c.apparent_temperature), hi, lo }); renderClosetCard(); } catch (e) {}
        const pm10 = a && a.current ? Math.round(a.current.pm10) : null, pm25 = a && a.current ? Math.round(a.current.pm2_5) : null;
        const g10 = pmGrade(pm10, false), g25 = pmGrade(pm25, true);
        // 지금부터 12시간
        const nowIdx = w.hourly.time.findIndex(t => t >= c.time.slice(0, 13));
        const hours = w.hourly.time.slice(Math.max(0, nowIdx), Math.max(0, nowIdx) + 12).map((t, i) => ({ h: Number(t.slice(11, 13)), temp: Math.round(w.hourly.temperature_2m[nowIdx + i]), pop: w.hourly.precipitation_probability[nowIdx + i], code: w.hourly.weather_code[nowIdx + i] }));
        const tips = [];
        const rainAhead = Math.max(rain || 0, ...hours.map(h => h.pop || 0));
        if (rainAhead >= 60) tips.push('☂️ 우산 꼭 챙기세요'); else if (rainAhead >= 30) tips.push('🌂 작은 우산 있으면 좋아요');
        if (lo <= -5) tips.push('🧤 많이 추워요, 장갑·목도리'); else if (lo <= 3) tips.push('🧥 두꺼운 외투 챙기세요');
        if (hi - lo >= 10) tips.push(`🌡️ 일교차 ${hi - lo}도`);
        if (/나쁨/.test(g10[0] + g25[0])) tips.push('😷 마스크 챙기세요');
        if (hi >= 31) tips.push('🥵 더워요, 물 자주');
        box.innerHTML = head(`🌤️ 날씨 <span class="text-[11px] font-bold text-slate-500">${esc(p.name)}</span>`, './weather.html', '주간·일출') +
          `<div class="flex items-center gap-4">
            <div class="text-5xl leading-none">${ic}</div>
            <div class="min-w-0"><p class="text-3xl font-extrabold num text-slate-900">${Math.round(c.temperature_2m)}°</p>
              <p class="text-xs font-bold text-slate-500">${desc} · 체감 ${Math.round(c.apparent_temperature)}° · <span class="up">${hi}°</span> / <span class="down">${lo}°</span> · 비 ${rain ?? 0}%</p></div>
          </div>
          <div class="grid grid-cols-2 gap-2 mt-3">
            <div class="rounded-xl px-3 py-2 ${g10[2] || 'bg-slate-50'}"><p class="text-[10px] font-bold text-slate-500">미세먼지</p><p class="text-sm font-extrabold ${g10[1]}">${g10[0]} <span class="text-[11px] font-bold text-slate-500 num">${pm10 ?? '-'}㎍</span></p></div>
            <div class="rounded-xl px-3 py-2 ${g25[2] || 'bg-slate-50'}"><p class="text-[10px] font-bold text-slate-500">초미세먼지</p><p class="text-sm font-extrabold ${g25[1]}">${g25[0]} <span class="text-[11px] font-bold text-slate-500 num">${pm25 ?? '-'}㎍</span></p></div>
          </div>
          ${tips.length ? `<div class="flex flex-wrap gap-1.5 mt-3">${tips.map(t => `<span class="text-[11px] font-bold px-2 py-1 rounded-full bg-indigo-50 text-indigo-700">${t}</span>`).join('')}</div>` : ''}
          <div class="flex gap-2 overflow-x-auto mt-3 pb-1 -mx-1 px-1">${hours.map((h, i) => `<div class="shrink-0 w-11 text-center rounded-lg py-1.5 ${i === 0 ? 'bg-indigo-50' : 'bg-slate-50'}">
              <p class="text-[10px] font-bold text-slate-500">${i === 0 ? '지금' : h.h + '시'}</p><p class="text-base leading-tight">${WMO(h.code)[0]}</p><p class="text-xs font-extrabold num text-slate-800">${h.temp}°</p><p class="text-[9px] font-bold ${h.pop >= 50 ? 'text-sky-600' : 'text-slate-500'}">${h.pop ?? 0}%</p></div>`).join('')}</div>
          <div class="flex items-center justify-between mt-2"><span role="button" tabindex="0" onclick="useMyPlace()" class="text-[11px] font-bold text-indigo-600 cursor-pointer">📍 지금 위치로</span>${p.name !== HOME.name ? `<span role="button" tabindex="0" onclick="resetPlace()" class="text-[11px] font-bold text-slate-500 cursor-pointer">하남시로</span>` : ''}<span class="text-[9px] text-slate-500">Open-Meteo · 미세먼지는 예측 모델 값</span></div>`;
      } catch (e) {
        box.innerHTML = head('🌤️ 날씨') + `<p class="text-xs text-slate-500">날씨를 불러오지 못했어요. 🔄 다시 시도해 보세요.</p>`;
      }
    }
    function useMyPlace() {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(pos => { save(PLACE_KEY, { name: '현재 위치', lat: +pos.coords.latitude.toFixed(3), lng: +pos.coords.longitude.toFixed(3) }); loadWeather(); }, () => alertBox('위치 권한이 없어서 하남시 날씨를 보여줘요.'), { timeout: 8000, maximumAge: 6e5 });
    }
    function resetPlace() { localStorage.removeItem(PLACE_KEY); loadWeather(); }
    function alertBox(msg) { const b = document.getElementById('weather'); b.insertAdjacentHTML('beforeend', `<p class="text-[11px] text-amber-600 mt-1">${esc(msg)}</p>`); }

    // ---------- 지하철: 출근(오후 2시 전) / 퇴근 역 ----------
    const label = n => n === '서울' ? '서울역' : n + '역';
    // ---------- 출퇴근 경로 (commute.js) ----------
    const commuteOpts = () => ({ variant: 'today', onChange: () => loadSubway() });
    function editCommute(on) { Commute.mount(document.getElementById('subway'), Object.assign(commuteOpts(), { edit: !!on })).then(() => Commute.editor(on)); }

    async function loadSubway() {
      const box = document.getElementById('subway');
      if (Commute.editing()) return;
      if (window.ArgonTT && ArgonTT.dayType() !== '1') { box.classList.add('hidden'); return; }   // 주말·공휴일엔 출퇴근 없음
      if (leaveToday()) { box.classList.add('hidden'); return; }   // 연차·병가 날도
      box.classList.remove('hidden');
      if (Commute.has()) return Commute.mount(box, commuteOpts());
      return loadFavSubway();
    }
    async function loadFavSubway() {
      const box = document.getElementById('subway'), favs = load('argon_subway_v1', []);
      const am = new Date().getHours() < 14, want = am ? '출근' : '퇴근';
      const f = favs.find(x => x.tag === want) || favs.find(x => !x.tag) || favs[0];
      const setup = `<span role="button" tabindex="0" onclick="editCommute(true)" class="cursor-pointer inline-block mt-2 text-[11px] font-bold text-indigo-600">🧭 출퇴근 경로 등록하면 도착 시간까지 알려줘요 →</span>`;
      if (!f) { box.innerHTML = head('🚇 지하철', './subway.html', '역 등록') + `<p class="text-xs text-slate-500">지하철 화면에서 출근·퇴근 역을 등록하면 여기 바로 떠요.</p>` + setup; return; }
      const title = `🚇 ${esc(label(f.name))} ${f.tag ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full ${f.tag === '출근' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'}">${f.tag === '출근' ? '🌅 출근' : '🌙 퇴근'}</span>` : ''}`;
      try {
        const r = await fetch(`./api/subway?station=${encodeURIComponent(f.name)}`), j = await r.json();
        if (!r.ok || j.needKey) throw 0;
        const list = j.arrivals || [];
        if (!list.length) { box.innerHTML = head(title, './subway.html', '전체') + `<p class="text-xs text-slate-500">지금 도착 정보가 없어요. 운행 시간이 아닐 수 있어요.</p>`; return; }
        const at = Date.now(), dirs = {};
        list.forEach(a => { const k = a.lineName + '|' + a.dir; (dirs[k] = dirs[k] || []).push(a); });
        box.innerHTML = head(title, './subway.html', '전체') + `<div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${Object.values(dirs).slice(0, 4).map(g => {
            g.sort((x, y) => String(x.order).localeCompare(String(y.order))); const a = g[0];
            return `<div class="bg-slate-50 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                <span class="min-w-0"><span class="block text-[10px] font-extrabold truncate" style="color:${a.color}">${esc(a.lineName)} · ${esc(a.dir)}</span><span class="block text-xs font-bold text-slate-700 truncate">${esc(a.dest || '')}행${a.est != null && a.pos ? ` <span class="text-[10px] text-slate-500">· ${esc(a.pos)}</span>` : ''}</span></span>
                <span class="text-xs font-extrabold num shrink-0 tick" data-sec="${a.sec || 0}" data-est="${a.est ?? ''}" data-msg="${esc(a.msg || '')}" data-at="${at}"></span></div>`;
          }).join('')}</div>`;
        box.insertAdjacentHTML('beforeend', setup);
        tick();
        const h = new Date().getHours();
        if (h >= 21 || h < 2) appendLast(box, f.name);   // 밤엔 막차까지 남은 시간
      } catch (e) {
        box.innerHTML = head(title, './subway.html', '전체') + `<p class="text-xs text-slate-500">실시간 정보를 못 불러와서 시간표로 보여줘요.</p><div id="ttFallback"></div>`;
        ttFallback(f.name);
      }
    }
    async function ttFallback(name) {
      const el = document.getElementById('ttFallback'); if (!el) return;
      try {
        const t = await ArgonTT.load(name, ArgonTT.dayType());
        el.innerHTML = (t.lines || []).flatMap(L => L.dirs.map(D => { const nx = ArgonTT.upcoming(D.trains, 3);
          return `<div class="bg-slate-50 rounded-lg px-2.5 py-2 mt-1.5"><p class="text-[10px] font-extrabold text-slate-500">${esc(L.line)} · ${esc(D.name)}</p><p class="text-xs font-bold text-slate-800 num mt-0.5">${nx.length ? nx.map(x => `${ArgonTT.disp(x[0])} <span class="text-[10px] text-slate-500">${ArgonTT.untilText(x[0])}</span>`).join(' · ') : '오늘 운행 끝 🌙'}</p></div>`; })).join('') || '';
      } catch (e) {}
    }
    async function appendLast(box, name) {
      try {
        const t = await ArgonTT.load(name, ArgonTT.dayType());
        const rows = (t.lines || []).flatMap(L => L.dirs.map(D => { const last = D.trains[D.trains.length - 1]; const gone = ArgonTT.minsOf(last[0]) < ArgonTT.nowMins();
          return `<span class="text-[11px] font-bold ${gone ? 'text-slate-500 line-through' : 'text-slate-600'}">${esc(D.name)} ${ArgonTT.disp(last[0])}${gone ? '' : ` <span class="text-rose-600">${ArgonTT.untilText(last[0])} 남음</span>`}</span>`; }));
        if (rows.length) box.insertAdjacentHTML('beforeend', `<div class="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-x-3 gap-y-1 items-center"><span class="text-[11px] font-extrabold text-slate-700">🌙 막차</span>${rows.join('')}</div>`);
      } catch (e) {}
    }
    function tick() {
      if (++friTickN % 30 === 0) { const b = document.getElementById('fridayCard'); if (b && (b.dataset.mode === 'count' || ((friMode() || {}).k || '') !== (b.dataset.mode || ''))) renderFridayCard(); }
      document.querySelectorAll('#subway .tick').forEach(el => {
        const sec = Number(el.dataset.sec), left = sec - Math.floor((Date.now() - Number(el.dataset.at)) / 1000);
        const est = el.dataset.est === '' ? null : Number(el.dataset.est) - Math.floor((Date.now() - Number(el.dataset.at)) / 1000);
        el.textContent = sec > 0 ? (left > 0 ? `${Math.floor(left / 60)}분 ${pad(left % 60)}초` : '곧 도착') : est != null ? (est > 40 ? `약 ${Math.ceil(est / 60)}분` : '곧 도착') : (el.dataset.msg || '-').replace(/\[(\d+)\]번째 전역/, '$1정거장 전').replace(/\s*\(.*\)$/, '');
        el.className = `text-xs font-extrabold num shrink-0 tick ${(sec > 0 && left <= 90) || (est != null && est <= 90) ? 'text-rose-600' : 'text-slate-900'}`;
      });
    }


    // ---------- 📻 든든 라디오: 지금 오늘 화면에 떠 있는 카드를 DJ처럼 차례로 읽어 줌 (폰 음성 엔진, 속도·목소리는 연재 듣기 설정 serial_tts_v1) ----------
    const RD = { on: false, i: 0, segs: [], tok: 0, wake: null };
    const rdClean = t => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/gu, '').replace(/D-(\d+)/g, '$1일 남음').replace(/D-day|D-DAY/gi, '오늘').replace(/[→›‹←✕↻·|]/g, ' ').replace(/\s+/g, ' ').trim();
    function radioScript() {
      const d = new Date(), h = d.getHours(), W = '일월화수목금토', hi = h < 11 ? '좋은 아침이에요' : h < 17 ? '좋은 오후예요' : '편안한 저녁이에요';
      const out = [{ t: `${hi}! 든든 라디오입니다. 오늘은 ${d.getMonth() + 1}월 ${d.getDate()}일 ${W[d.getDay()]}요일이에요.` }], bridge = ['먼저,', '다음 소식입니다.', '이어서,', '그리고', '또,'];
      const cards = [...document.querySelectorAll('section.card')].filter(c => !c.classList.contains('hidden') && c.offsetParent && c.id !== 'quote' && !c.closest('#radioBar'));
      cards.forEach(c => {
        const lines = c.innerText.split('\n').map(rdClean).filter(l => l.length > 1 && !/^(전체|수정|닫기|설정|더보기|열기|접기|새로고침|업적|일정|구독|지원금|포인트|예적금)$/.test(l) && !/^[\d\s.:%,-]+$/.test(l));
        if (!lines.length) return;
        const [title, ...rest] = lines; out.push({ t: `${bridge[Math.min(out.length - 1, bridge.length - 1)]} ${title}. ${rest.slice(0, 5).join('. ')}`.replace(/([.?!])\s*\./g, '$1'), el: c });
      });
      const Q = window.QUOTES || []; if (Q.length) { const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5), [qt, who] = Q[quoteIdx ?? (day * 7) % Q.length]; out.push({ t: `오늘의 한마디. ${rdClean(qt)}. ${who ? rdClean(who) + '.' : ''}`, el: document.getElementById('quote') }); }
      out.push({ t: cards.length ? '오늘 소식은 여기까지예요. 오늘도 든든한 하루 보내세요!' : '오늘은 챙길 소식이 없네요. 여유로운 하루 보내세요!' });
      return out;
    }
    function rdSpeak(i) {
      const tok = ++RD.tok; speechSynthesis.cancel(); RD.i = i;
      document.querySelectorAll('section.card').forEach(c => c.style.outline = '');
      if (i >= RD.segs.length) return radioStop();
      const sg = RD.segs[i], cfg = (() => { try { return JSON.parse(localStorage.getItem('serial_tts_v1')) || {}; } catch (e) { return {}; } })();
      if (sg.el) { sg.el.style.outline = '3px solid rgba(217,119,6,.6)'; sg.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      document.getElementById('radioNow').textContent = sg.t.slice(0, 60);
      const parts = sg.t.match(/[^.!?]+[.!?]?/g) || [sg.t];
      parts.forEach((p, k) => { const u = new SpeechSynthesisUtterance(p.trim()); u.lang = 'ko-KR'; u.rate = cfg.rate || 1; u.pitch = 1.02;
        const v = speechSynthesis.getVoices().find(x => x.name === cfg.voice); if (v) u.voice = v;
        if (k === parts.length - 1) u.onend = () => { if (tok === RD.tok && RD.on) setTimeout(() => tok === RD.tok && RD.on && rdSpeak(i + 1), 350); };
        speechSynthesis.speak(u); });
    }
    async function radioStart() {
      if (!window.speechSynthesis) { alert('이 브라우저는 소리로 읽기를 지원하지 않아요'); return; }
      RD.segs = radioScript(); RD.on = true; document.getElementById('radioBar').classList.remove('hidden'); document.getElementById('radioPP').textContent = '⏸';
      try { RD.wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
      rdSpeak(0);
    }
    function radioPause() { if (RD.on) { RD.on = false; RD.tok++; speechSynthesis.cancel(); document.getElementById('radioPP').textContent = '▶'; } else { RD.on = true; document.getElementById('radioPP').textContent = '⏸'; rdSpeak(RD.i); } }
    function radioNext() { if (!RD.segs.length) return; RD.on = true; document.getElementById('radioPP').textContent = '⏸'; rdSpeak(RD.i + 1); }
    function radioStop() { RD.on = false; RD.tok++; try { speechSynthesis.cancel(); } catch (e) {} try { RD.wake && RD.wake.release(); } catch (e) {} RD.wake = null; document.getElementById('radioBar').classList.add('hidden'); document.querySelectorAll('section.card').forEach(c => c.style.outline = ''); }
    // ---------- 하루 명언 (날마다 바뀜, ↻로 다른 명언) ----------
    let quoteIdx = null;
    function renderQuote(next) {
      const box = document.getElementById('quote'), Q = window.QUOTES || [];
      if (!Q.length) { box.classList.add('hidden'); return; }
      const d = new Date(), day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5);
      if (quoteIdx == null) quoteIdx = (day * 7) % Q.length;
      if (next) { let k; do { k = Math.floor(Math.random() * Q.length); } while (Q.length > 1 && k === quoteIdx); quoteIdx = k; }
      const [text, who] = Q[quoteIdx];
      box.innerHTML = `<div class="flex items-start gap-3">
          <span class="text-2xl leading-none shrink-0" aria-hidden="true">💬</span>
          <span class="min-w-0 flex-1"><span class="block text-[10px] font-bold text-slate-500">${next ? '다른 명언' : '하루 명언'}</span><span class="block text-sm font-extrabold text-slate-800 leading-snug mt-0.5">${esc(text)}</span><span class="block text-[11px] font-bold text-slate-500 mt-1">— ${esc(who)}</span></span>
          <span role="button" tabindex="0" onclick="renderQuote(true)" aria-label="다른 명언" class="cursor-pointer text-slate-500 text-lg leading-none px-1 shrink-0">↻</span>
        </div>`;
    }

    // ---------- 고정한 D-Day ----------
    // 고정(⭐)한 게 2개 이상이면 그것만, 아니면 전체 D-Day를 (고정한 것 먼저) 3초마다 위로 넘기며 보여줌
    let ddList = [], ddIdx = 0, ddTimer = null;
    function renderDdays() {
      const el = document.getElementById('ddays'), st = load('argon_dday_v1', null);
      // D-Day 화면을 아직 안 열었으면 그쪽 기본 목록과 같게
      const items = st ? (st.items || []) : [{ name: '크리스마스', emoji: '🎄', date: '2026-12-25', yearly: true, pin: true }, { name: '새해', emoji: '🎆', date: '2027-01-01', yearly: true }, { name: '설날', emoji: '🧧', date: '2027-02-07' }, { name: '어린이날', emoji: '🎈', date: '2027-05-05', yearly: true }];
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const days = it => { if (it.lunar && it.lunar.rep && window.DDLunar && DDLunar.ok) { const ln = DDLunar.next(it.lunar.m, it.lunar.d, it.lunar.leap, t); if (ln) return Math.round((new Date(ln.getFullYear(), ln.getMonth(), ln.getDate()) - t) / 864e5); } const [y, m, d] = it.date.split('-').map(Number); let n = new Date(y, m - 1, d); if (it.yearly) { n = new Date(t.getFullYear(), m - 1, d); if (n < t) n = new Date(t.getFullYear() + 1, m - 1, d); } return Math.round((n - t) / 864e5); };
      const tag = k => k > 0 ? `D-${k}` : k === 0 ? 'D-DAY' : `D+${1 - k}`;
      const pins = items.filter(x => x.pin);
      const pool = pins.length >= 2 ? pins : [...pins, ...items.filter(x => !x.pin).sort((a, b) => (days(a) < 0) - (days(b) < 0) || days(a) - days(b))];
      if (!pool.length) { el.classList.add('hidden'); clearInterval(ddTimer); return; }
      ddList = pool.map(it => { const k = days(it); return `${esc(it.emoji)} <span class="ml-1.5 text-sm font-extrabold text-slate-800 truncate">${esc(it.name)}</span> <span class="ml-2 text-sm font-extrabold num shrink-0 ${k === 0 ? 'text-rose-600' : k < 0 ? 'text-emerald-600' : 'text-indigo-600'}">${tag(k)}</span>`; });
      if (ddIdx >= ddList.length) ddIdx = 0;
      const roll = document.getElementById('ddRoll');
      roll.innerHTML = `<span class="in">${ddList[ddIdx]}</span>`;
      el.classList.remove('hidden');
      ddDots();
      clearInterval(ddTimer);
      if (ddList.length > 1) ddTimer = setInterval(ddNext, 3000);
    }
    function ddDots() {
      document.getElementById('ddDots').innerHTML = ddList.length > 1 ? ddList.map((_, i) => `<span class="w-1.5 h-1.5 rounded-full ${i === ddIdx ? 'bg-indigo-500' : 'bg-slate-300'}"></span>`).join('') : '';
    }
    function ddNext() {
      if (document.visibilityState !== 'visible' || ddList.length < 2) return;
      const roll = document.getElementById('ddRoll'), cur = roll.firstElementChild;
      ddIdx = (ddIdx + 1) % ddList.length;
      const nx = document.createElement('span'); nx.className = 'below'; nx.innerHTML = ddList[ddIdx];
      roll.appendChild(nx);
      requestAnimationFrame(() => requestAnimationFrame(() => { nx.className = 'in'; if (cur) cur.className = 'above'; }));
      setTimeout(() => { if (cur && cur.parentNode) cur.remove(); }, 500);
      ddDots();
    }

    // ---------- 점심 (오전 10시~오후 2시) ----------
    function renderLunch() {
      const box = document.getElementById('lunch'), h = new Date().getHours(), st = load('argon_lunch_v1', null);
      if (h < 11 || h >= 13) { box.classList.add('hidden'); return; }   // 점심시간 11~13시만 (맨 위)
      const today = ymd(new Date()), ate = st && st.history && st.history.find(x => x.date === today), last = st && st.history && st.history.find(x => x.date !== today);
      box.classList.remove('hidden');
      box.innerHTML = head('🍱 점심 뭐 먹지?', './lunch.html') + `<a href="./lunch.html" class="tile-body flex items-center justify-between gap-3"><span class="min-w-0"><span class="block text-sm md:text-base font-extrabold text-slate-900">${ate ? `오늘 점심은 ${esc(ate.name)}` : '룰렛 돌려 볼까요?'}</span><span class="block text-[11px] text-slate-500">${ate ? '맛점하세요 😋' : last ? `지난번엔 ${esc(last.name)}` : '오늘 메뉴 정하기'}</span></span><span class="text-2xl shrink-0">🎡</span></a>`;
      const again = ((load('argon_places_v1', {}) || {}).items || []).filter(p => p.again && !/카페|디저트|술집|놀러|여행/.test(p.cat || ''));
      if (!ate && again.length) { const p = again[new Date().getDate() % again.length]; box.insertAdjacentHTML('beforeend', `<a href="./places.html" class="block mt-2 text-[11px] font-bold text-amber-700">😋 또 가고 싶은 곳: ${esc(p.name)}${p.menu ? ` · ${esc(p.menu)}` : ''}</a>`); }
    }

    // ---------- 오늘의 외국어 (날마다 바뀜): 영어 + 일본어 ----------
    function pickOfDay(deck, map, salt) {
      const all = []; deck.forEach(c => c.items.forEach((x, i) => all.push(Object.assign({ id: `${c.id}:${i}`, cat: c.name }, map(x)))));
      const d = new Date(), n = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5);
      return all[(n * 37 + salt) % all.length];   // 날짜마다 다른 문장 (상황이 골고루 섞이게)
    }
    function streakOf(key) {
      const en = load(key, null); if (!en || !en.days) return 0;
      let k = 0; const t = new Date(); if (!en.days[ymd(t)]) t.setDate(t.getDate() - 1);
      while (en.days[ymd(t)]) { k++; t.setDate(t.getDate() - 1); } return k;
    }
    function renderPhrase() {
      const box = document.getElementById('phrase'); if (!window.EN_DECK) { box.classList.add('hidden'); return; }
      const rows = [
        { c: pickOfDay(EN_DECK, x => ({ t: x[0], ko: x[1] }), 0), lang: 'en-US', page: './english.html', q: 'lang=en&', flag: '🇺🇸', s: streakOf('argon_english_v1') },
        window.JA_DECK && { c: pickOfDay(JA_DECK, x => ({ t: x[0], r: x[1], p: x[2], ko: x[3] }), 11), lang: 'ja-JP', page: './english.html', q: 'lang=ja&', flag: '🇯🇵', s: streakOf('argon_japanese_v1') }
      ].filter(Boolean);
      box.innerHTML = `<h2 class="text-sm md:text-base font-extrabold text-slate-900 mb-2">🗣️ 오늘의 한 문장</h2><div class="space-y-2.5">${rows.map(({ c, lang, page, q, flag, s }) => `<div class="flex items-center gap-3">
          <span role="button" tabindex="0" onclick="sayPhrase(${JSON.stringify(c.t).replace(/"/g, '&quot;')}, '${lang}')" aria-label="듣기" class="cursor-pointer w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0" style="background:#4f46e5">🔊</span>
          <a href="${page}?${q}card=${encodeURIComponent(c.id)}" class="min-w-0 flex-1"><span class="block text-[10px] font-bold text-slate-500">${flag} ${esc(c.cat)}${s ? ` · 🔥 ${s}일 연속` : ''}</span><span class="block text-base font-extrabold text-slate-900">${esc(c.t)}</span>${c.p ? `<span class="block text-[11px] font-bold text-indigo-500">${esc(c.p)}</span>` : ''}<span class="block text-xs text-slate-500">${esc(c.ko)}</span></a>
        </div>`).join('')}</div>`;
    }
    function sayPhrase(t, lang) {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = lang || 'en-US'; u.rate = 0.9;
      const re = lang === 'ja-JP' ? /ja[-_]JP/i : /en[-_]US/i, v = speechSynthesis.getVoices().find(x => re.test(x.lang)); if (v) u.voice = v;
      speechSynthesis.speak(u);
    }

    // ---------- 곧 만료되는 기프티콘 (7일 이내) ----------
    function renderGifts() {
      const box = document.getElementById('gifts'), st = load('argon_gift_v1', { items: [] }), t0 = new Date(); t0.setHours(0, 0, 0, 0);
      const left = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - t0) / 864e5); };
      const soon = (st.items || []).filter(x => !x.used && left(x.exp) >= 0 && left(x.exp) <= 7).sort((a, b) => a.exp.localeCompare(b.exp));
      if (!soon.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🧧 곧 만료되는 기프티콘', './gift.html', '전체') + `<div class="space-y-1.5">${soon.map(x => { const n = left(x.exp); return `<a href="./gift.html?id=${x.id}" class="flex items-center gap-2"><span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600 shrink-0">${n === 0 ? '오늘까지' : `D-${n}`}</span><span class="text-sm font-bold text-slate-800 truncate">${esc(x.name)}</span><span class="text-[11px] text-slate-500 shrink-0">${esc(x.store || '')}</span></a>`; }).join('')}</div>`;
    }

    // ---------- 여행 (30일 안에 출발하거나 여행 중) ----------
    function renderTrip() {
      const box = document.getElementById('trip'), st = load('argon_trip_v1', { trips: [], stays: [] }), t0 = ymd(new Date());
      const dd = (a, b) => { const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); };
      const t = (st.trips || []).find(x => x.start <= t0 && t0 <= x.end) || (st.trips || []).filter(x => x.start > t0 && dd(t0, x.start) <= 30).sort((a, b) => a.start.localeCompare(b.start))[0];
      if (!t) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const going = t.start <= t0, stays = (st.stays || []).filter(s => s.trip === t.id);
      const sIn = stays.find(s => s.in === t0), sOut = stays.find(s => s.out === t0), sNow = stays.find(s => s.in < t0 && t0 < s.out), sNext = stays.filter(s => s.in > t0).sort((a, b) => a.in.localeCompare(b.in))[0];
      const line = sIn ? `🏨 오늘 ${esc(sIn.inT)} 체크인 · ${esc(sIn.name)}` : sOut ? `🧳 오늘 ${esc(sOut.outT)} 체크아웃 · ${esc(sOut.name)}` : sNow ? `🏨 ${esc(sNow.name)}에서 숙박 중` : sNext ? `🏨 ${esc(sNext.name)} 체크인 ${+sNext.in.slice(5, 7)}/${+sNext.in.slice(8)} ${esc(sNext.inT)}` : '';
      box.innerHTML = head(`${esc(t.emoji || '✈️')} ${esc(t.name)}`, './trip.html', '자세히') + `<a href="./trip.html" class="block"><p class="text-lg font-extrabold text-sky-600">${going ? `여행 ${dd(t.start, t0) + 1}일째${t0 === t.end ? ' · 오늘 귀가' : ''}` : dd(t0, t.start) === 1 ? '내일 출발!' : `D-${dd(t0, t.start)}`}</p>${line ? `<p class="text-xs font-bold text-slate-600 mt-0.5">${line}</p>` : ''}</a>`;
    }
    // ---------- 관심 게임 (7일 안에 출시) ----------
    function renderGames() {
      const box = document.getElementById('games'), t0 = new Date(new Date().toDateString()), today = ymd(t0), lines = [];
      // 🚗 토미카 신차: 매달 셋째 토요일 (전날부터 알려줌)
      const third = (y, m) => { const f = new Date(y, m, 1); return new Date(y, m, 1 + ((6 - f.getDay() + 7) % 7) + 14); };
      const tr = third(t0.getFullYear(), t0.getMonth()), tk = Math.round((tr - t0) / 864e5);
      if (tk === 0 || tk === 1) lines.push(`<a href="./tomica.html" class="flex items-center justify-between py-1"><span class="text-sm font-extrabold text-slate-800">🚗 토미카 신차 나오는 날</span><span class="text-sm font-extrabold shrink-0 ${tk ? 'text-indigo-600' : 'text-amber-600'}">${tk ? '내일!' : '오늘! 🎉'}</span></a>`);
      const PLN = { WIN: 'PC', OSX: 'Mac', LIN: 'Linux', PS5: 'PS5', PS4: 'PS4', NS2: '스위치2', NS: '스위치', 'XBX/S': 'Xbox', XBO: 'XB1', iOS: 'iOS', DROID: '안드로이드', Quest: 'Quest', PSVR: 'PSVR', PSVR2: 'PSVR2' };
      const badges = ps => (ps || []).map(p => `<span class="text-[9px] font-bold px-1 py-0.5 rounded ${/PS/.test(p) ? 'bg-blue-100 text-blue-700' : /NS/.test(p) ? 'bg-rose-100 text-rose-700' : /XB/.test(p) ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}">${PLN[p] || esc(p)}</span>`).join(' ');
      // ⭐ 관심 게임 (7일 안)
      const fs = ((load('argon_games_v1', {}) || {}).fav || []).filter(f => f.d).map(f => ({ ...f, k: Math.round((new Date(+f.d.slice(0, 4), +f.d.slice(5, 7) - 1, +f.d.slice(8)) - t0) / 864e5) })).filter(f => f.k >= 0 && f.k <= 7).sort((a, b) => a.k - b.k);
      fs.forEach(f => lines.push(`<a href="./games.html" class="flex items-center justify-between py-1"><span class="min-w-0"><span class="block text-sm font-extrabold text-slate-800 truncate">⭐ ${esc(f.t)}</span><span class="flex flex-wrap gap-0.5 mt-0.5">${badges(f.p)}</span></span><span class="text-sm font-extrabold shrink-0 ${f.k === 0 ? 'text-amber-600' : 'text-indigo-600'}">${f.k === 0 ? '오늘 출시! 🎉' : `D-${f.k}`}</span></a>`));
      // 🎮 오늘 나오는 주요 게임 (게임 캘린더의 플랫폼 필터 따라감)
      const show = () => {
        const gs = todayGames || [], favT = new Set(fs.map(f => f.t.toLowerCase())), plats = ((load('argon_games_v1', {}) || {}).plats || []);
        const PL = { PC: ['WIN', 'OSX', 'LIN'], PS5: ['PS5'], PS4: ['PS4'], 스위치2: ['NS2'], 스위치: ['NS'], Xbox: ['XBX/S', 'XBO'], 모바일: ['iOS', 'DROID'], VR: ['Quest', 'PSVR', 'PSVR2'] };
        const want = plats.flatMap(p => PL[p] || []);
        const hits = gs.filter(g => g[0] === today && g[2] && !favT.has(String(g[1]).toLowerCase()) && (!want.length || (g[3] || []).some(x => want.includes(x))));
        const all = [...lines];
        if (hits.length) all.push(`<a href="./games.html" class="block py-1"><span class="text-xs font-extrabold text-slate-500">🎮 오늘 출시 ${hits.length}개</span>${hits.slice(0, 4).map(g => `<span class="flex items-center justify-between gap-2 py-0.5"><span class="text-sm font-bold text-slate-800 truncate">${esc(g[1])}</span><span class="flex flex-wrap justify-end gap-0.5 shrink-0">${badges(g[3])}</span></span>`).join('')}${hits.length > 4 ? `<span class="block text-[11px] text-slate-500">외 ${hits.length - 4}개 →</span>` : ''}</a>`);
        if (!all.length) { box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        box.innerHTML = head('🎮 게임·토미카', './games.html', '캘린더') + all.join('');
      };
      show();
      if (todayGames === null) {
        todayGames = [];
        const ck = 'games_today_' + today;
        try { const c = JSON.parse(sessionStorage.getItem(ck) || 'null'); if (c) { todayGames = c; show(); return; } } catch (e) {}
        fetch(`./api/games?y=${t0.getFullYear()}`).then(r => r.ok ? r.json() : null).then(j => { if (!j) return; todayGames = (j.games || []).filter(g => g[0] === today); try { sessionStorage.setItem(ck, JSON.stringify(todayGames)); } catch (e) {} show(); }).catch(() => {});
      }
    }
    let todayGames = null;
    // ---------- 주차 중 ----------
    function renderParking() {
      const box = document.getElementById('parking'), c = (load('argon_parking_v1', {}) || {}).cur;
      if (!c) { box.classList.add('hidden'); return; }
      const m = Math.floor((Date.now() - c.t) / 6e4), d = m < 60 ? `${m}분` : m < 1440 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 1440)}일`;
      box.classList.remove('hidden');
      box.innerHTML = head('🅿️ 주차 중', './parking.html', '자세히') + `<a href="./parking.html" class="flex items-center gap-2">${c.floor ? `<span class="px-3 py-1 rounded-xl bg-indigo-600 text-white text-xl font-extrabold">${esc(c.floor)}</span>` : ''}${c.zone ? `<span class="px-3 py-1 rounded-xl bg-amber-400 text-slate-900 text-xl font-extrabold">${esc(c.zone)}</span>` : ''}<span class="min-w-0 text-xs font-bold text-slate-500">${esc(c.place || '')}${c.memo ? ` · ${esc(c.memo)}` : ''}<br>${d} 지났어요${c.photo ? ' · 📷' : ''}</span></a>`;
    }
    // ---------- 칭찬 스티커 (진행 중인 판) ----------
    function renderSticker() {
      const box = document.getElementById('sticker'), s = load('argon_sticker_v1', { boards: [] }), kids = (load('argon_kid_v1', {}).kids || []);
      const bs = (s.boards || []).filter(b => !b.doneAt && Object.values(s.cur || {}).includes(b.id));
      if (!bs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('⭐ 칭찬 스티커', './sticker.html', '붙이기') + bs.map(b => { const k = kids.find(x => x.id === b.kid), n = b.items.length;
        return `<a href="./sticker.html" class="block py-1"><div class="flex justify-between text-xs font-bold"><span class="text-slate-700">${k && !b.title.includes(k.name) ? esc(k.name) + ' · ' : ''}${esc(b.title)}</span><span class="text-slate-500">${n}/${b.goal} · 🎁 ${esc(b.reward || '선물')}</span></div><div class="h-2 rounded-full bg-slate-100 mt-1"><div class="h-full rounded-full ${b.theme === 'santa' ? 'bg-rose-500' : 'bg-indigo-500'}" style="width:${n / b.goal * 100}%"></div></div></a>`; }).join('');
    }
    // ---------- 아이 어록: 몇 년 전 오늘 ----------
    // ---------- 📅 몇 년 전 오늘: 아이 어록 · 우리 아이 순간들 · 책·영화 ----------
    function renderKidsay() {
      const box = document.getElementById('kidsay'), t = new Date(), mdk = ymd(t).slice(5), y = String(t.getFullYear()), ago = d => `${t.getFullYear() - +d.slice(0, 4)}년 전`;
      const old = x => x.date && x.date.slice(5) === mdk && x.date.slice(0, 4) < y, lines = [];
      const ksY = (load('argon_kid_v1', {}).kids || []), knY = x => { if (ksY.length < 2) return ''; const n = (ksY.find(k => String(k.id) === String(x.kid)) || {}).name; return n ? `<span class="text-[11px] font-bold text-slate-500">${esc(n)}</span> ` : ''; };
      (load('argon_kidsay_v1', {}).items || []).filter(old).slice(0, 2).forEach(x => lines.push(`<a href="./kidsay.html" class="block text-sm font-extrabold text-slate-800 py-1">${x.e || '💬'} ${knY(x)}“${esc(x.text)}” <span class="text-[10px] font-bold text-slate-500">${ago(x.date)}</span></a>`));
      (load('argon_firsts_v1', {}).items || []).filter(old).slice(0, 2).forEach(x => lines.push(`<a href="./firsts.html" class="block text-sm font-extrabold text-slate-800 py-1">${({ did: '🏆', moment: '💛' })[x.kind] || '🌟 처음'} ${knY(x)}${esc(x.title)} <span class="text-[10px] font-bold text-slate-500">${ago(x.date)}</span></a>`));
      (load('argon_media_v1', {}).items || []).filter(x => x.status === 'done' && old(x)).slice(0, 2).forEach(x => lines.push(`<a href="./media.html" class="block text-sm font-bold text-slate-700 py-1">📚 ${esc(x.title)} ${x.star ? '⭐'.repeat(x.star) : ''} <span class="text-[10px] font-bold text-slate-500">${ago(x.date)} ${x.type === 'book' ? '읽었어요' : x.type === 'game' ? '했어요' : '봤어요'}</span></a>`));
      (load('argon_museum_v1', {}).items || []).filter(x => x.d && x.d.slice(5) === mdk && x.d.slice(0, 4) < y).slice(0, 1).forEach(x => lines.push(`<a href="./museum.html" class="block text-sm font-bold text-slate-700 py-1">🏛️ 국보 제${String(x.no).padStart(3, '0')}호 ${esc(x.name)} <span class="text-[10px] font-bold text-slate-500">${t.getFullYear() - +x.d.slice(0, 4)}년 전</span></a>`));
      if (!lines.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('📅 몇 년 전 오늘', './kidsay.html', '추억') + lines.join('');
    }
    // ---------- 😴 수면: 자는 중이거나, 오전에 어젯밤 수면 ----------
    function renderSleep() {
      const box = document.getElementById('sleep'), st = load('argon_sleep_v1', { logs: [] }) || { logs: [] }, ks = (load('argon_kid_v1', {}).kids || []), now = Date.now();
      const name = w => !w || w === 'me' ? '나' : ((ks.find(k => String(k.id) === String(w)) || {}).name || '아이');
      const dur = ms => { const m = Math.round(ms / 6e4); return `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
      const on = (st.logs || []).filter(l => !l.end), lines = on.map(l => `<a href="./sleep.html" class="flex justify-between py-1"><span class="text-sm font-extrabold text-slate-800">${l.type === 'nap' ? '💤' : '😴'} ${esc(name(l.who))} 자는 중</span><span class="text-sm font-extrabold text-indigo-600 num">${dur(now - l.start)}</span></a>`);
      if (new Date().getHours() < 12) { const today = ymd(new Date()), last = (st.logs || []).filter(l => l.end && l.type === 'night' && ymd(new Date(l.end)) === today).sort((a, b) => b.end - a.end);
        const seen = new Set(); last.forEach(l => { const w = l.who || 'me'; if (seen.has(w)) return; seen.add(w); lines.push(`<a href="./sleep.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-700">${esc(name(w))} 어젯밤</span><span class="text-sm font-extrabold text-slate-900 num">${dur(l.end - l.start)}</span></a>`); }); }
      if (!lines.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); box.innerHTML = head('😴 수면', './sleep.html', '기록') + lines.join('');
    }
    // ---------- 🙂 기분: 저녁(17시~)에 오늘 기분을 아직 안 남겼을 때만 ----------
    function renderMood() {
      const box = document.getElementById('mood'), st = load('argon_mood_v1', { days: {} }) || { days: {} }, today = ymd(new Date());
      if (new Date().getHours() < 17 || (st.days || {})[today]) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🙂 오늘 하루 어땠어요?', './mood.html', '달력') + `<div class="grid grid-cols-5 gap-2">${[[5, '😄'], [4, '🙂'], [3, '😐'], [2, '😔'], [1, '😫']].map(([v, e]) => `<span role="button" tabindex="0" onclick="saveMood(${v})" class="cursor-pointer text-3xl text-center py-1 rounded-xl bg-slate-50">${e}</span>`).join('')}</div>`;
    }
    function saveMood(v) { const st = load('argon_mood_v1', { days: {} }) || { days: {} }; st.days = st.days || {}; st.days[ymd(new Date())] = { s: v, tags: [], note: '', t: Date.now() }; save('argon_mood_v1', st); renderMood(); }
    // ---------- 💐 경조사: 3일 안에 갈 예정 ----------
    // 📰 오늘의 뉴스 TOP 5 — 한 줄씩 돌아가며 (headlines.html 캐시, 오래되면 조용히 새로)
    let newsTimer = null, newsIdx = 0;
    function renderHeadCard() {
      const box = document.getElementById('headCard'), opt = load('argon_headlines_v1', {}) || {};
      if (opt.today === false) { box.classList.add('hidden'); return; }
      const c = load('headlines_cache_v1', null), fresh = c && Date.now() - c.at < 60 * 60e3;
      if (!fresh && navigator.onLine && !renderHeadCard.busy) { renderHeadCard.busy = 1; fetch('/api/games?svc=news&op=top').then(r => r.ok ? r.json() : null).then(a => { if (!a || !a.top) return; const seen = new Set(), top5 = []; a.top.forEach(i => { const k = i.t.replace(/\s/g, '').slice(0, 16); if (seen.has(k)) return; seen.add(k); top5.push({ ...i, s: i.n * 3 + Math.max(0, 12 - (Date.now() - i.at) / 3600e3), why: i.n > 1 ? `📢 언론 ${i.n}곳` : '' }); }); const prev = c && c.d && c.d.q ? c.d.q : {}; save('headlines_cache_v1', { at: Date.now(), d: { top: a.top, cat: a.cat, q: prev }, top5: top5.sort((x, y) => y.s - x.s).slice(0, 5) }); renderHeadCard(); }).catch(() => {}).finally(() => { renderHeadCard.busy = 0; }); }
      const xs = c && c.top5 && Date.now() - c.at < 24 * 3600e3 ? c.top5 : [];
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); newsIdx = newsIdx % xs.length;
      const show = () => { const i = xs[newsIdx], el = document.getElementById('newsRoll'); if (!el) return; el.style.opacity = 0; el.style.transform = 'translateY(6px)'; setTimeout(() => { el.innerHTML = `<span class="text-rose-600 font-black mr-1">${newsIdx + 1}</span>${esc(i.t)}<span class="block text-[11px] font-bold text-slate-500 mt-0.5">${esc(i.src || '')}${i.why ? ` · ${esc(i.why)}` : ''}</span>`; el.dataset.u = i.url; el.style.opacity = 1; el.style.transform = 'none'; document.getElementById('newsDots').innerHTML = xs.map((_, k) => `<span role="button" tabindex="0" onclick="newsGo(${k})" class="cursor-pointer p-1.5 -m-0.5"><span class="block ${k === newsIdx ? 'w-4 bg-rose-500' : 'w-1.5 bg-slate-300'} h-1.5 rounded-full transition-all"></span></span>`).join(''); }, 180); };
      box.innerHTML = head('📰 오늘의 뉴스 TOP 5', './headlines.html', '전체') + `<span role="button" tabindex="0" id="newsRoll" onclick="if (newsSwiped) return; this.dataset.u && window.open(this.dataset.u, '_blank', 'noopener')" style="touch-action:pan-y" class="cursor-pointer block text-sm font-extrabold text-slate-800 leading-snug min-h-[44px] transition-all duration-200"></span><div class="flex items-center justify-between mt-1"><span id="newsDots" class="flex gap-1"></span><span class="flex gap-1"><span role="button" tabindex="0" onclick="newsStep(-1)" class="cursor-pointer w-9 h-7 flex items-center justify-center rounded-lg bg-slate-100 text-slate-600 text-sm font-black" aria-label="이전 뉴스">‹</span><span role="button" tabindex="0" onclick="newsStep(1)" class="cursor-pointer w-9 h-7 flex items-center justify-center rounded-lg bg-slate-100 text-slate-600 text-sm font-black" aria-label="다음 뉴스">›</span></span></div>`;
      newsStep.show = show; newsStep.n = xs.length; show(); newsAuto();
      // 👆 손가락으로 밀면 다음/이전 (톡 누르면 기사 열기)
      if (!box.dataset.swipe) { box.dataset.swipe = 1; let x0 = null, y0 = 0;
        box.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
        box.addEventListener('touchend', e => { if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { newsSwiped = true; setTimeout(() => { newsSwiped = false; }, 350); newsStep(dx < 0 ? 1 : -1); } }, { passive: true }); }
    }
    let newsSwiped = false;
    function newsAuto() { clearInterval(newsTimer); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) newsTimer = setInterval(() => { if (document.hidden || !newsStep.show) return; newsIdx = (newsIdx + 1) % newsStep.n; newsStep.show(); }, 4500); }
    // 직접 넘기면 자동 넘김은 처음부터 다시 (바로 또 넘어가지 않게)
    function newsStep(d) { if (!newsStep.show) return; newsIdx = (newsIdx + d + newsStep.n) % newsStep.n; newsStep.show(); newsAuto(); }
    function newsGo(k) { if (!newsStep.show) return; newsIdx = k; newsStep.show(); newsAuto(); }
    // 💌 타임캡슐: 여는 날이 됐는데 아직 안 연 편지
    function renderCapsuleCard() {
      const box = document.getElementById('capsuleCard'), xs = ((load('argon_capsule_v1', {}) || {}).letters || []).filter(a => !a.openedAt && a.openAt <= today());
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = card1('💌 타임캡슐 편지', './capsule.html', '', `<span class="block text-sm font-extrabold text-slate-900">오늘 열 수 있는 편지가 ${xs.length}통 있어요</span><span class="block text-[11px] font-bold text-slate-500 truncate">${xs.map(a => `To. ${esc(a.to)} — ${esc(a.title)}`).join(' · ')}</span>`);
    }
    // 📦 숙성 상자: 다시 볼 날이 된 고민(결정 전까지)
    function renderRipenCard() {
      const box = document.getElementById('ripenCard'), xs = ((load('argon_ripen_v1', {}) || {}).items || []).filter(a => a.status === 'aging' && a.openAt <= today());
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('📦 숙성 끝 — 이제 정해 볼까요?', './ripen.html', '숙성 상자') + xs.slice(0, 3).map(a => `<a href="./ripen.html" class="block py-1 text-sm font-extrabold text-slate-800 truncate">⏳ ${esc(a.text)}<span class="text-[11px] font-bold text-slate-500"> · ${Math.round((Date.now() - a.createdAt) / 864e5)}일 묵힘</span></a>`).join('');
    }
    // 🔮 오늘의 타로: 아직 안 뽑았으면 뽑기 버튼, 뽑았으면 그 카드 한 줄 (설정에서 끔)
    // 📖 연재 소설: 최근 3일 안에 올라온 새 화를 아직 안 읽었을 때 (작품 파일 목록 = SERIAL_FILES, serial.html과 같게)
    const SERIAL_FILES = ['./serial-data.js', './serial-court.js', './serial-office.js', './serial-sf.js', './serial-school.js', './serial-fantasy.js', './serial-tower.js', './serial-pingpong.js', './serial-joseon.js', './serial-murim.js', './serial-hero.js', './serial-esper.js', './serial-revenge.js', './serial-history.js', './serial-gamble.js'];
    function renderSerialCard() {
      const el = document.getElementById('serialCard'); if (!el) return;
      if (!window.__serialLoaded) { if (!window.__serialLoading) { window.__serialLoading = 1; let left = SERIAL_FILES.length; SERIAL_FILES.forEach(f => { const sc = document.createElement('script'); sc.src = f; sc.onload = sc.onerror = () => { if (--left === 0) { window.__serialLoaded = 1; renderSerialCard(); } }; document.head.appendChild(sc); }); } return el.classList.add('hidden'); }
      if (isCommute()) { el.classList.add('hidden'); renderCommuteCard(); return; }
      const ALL = window.SERIALS || {}, st = load('argon_serial_v1', {}) || {}, reads = st.reads || { myeon: st.read || {} };
      const fresh = []; Object.values(ALL).forEach(S => { const r = reads[S.id] || {}; S.eps.forEach(e => { if (!r[e.n] && (Date.now() - new Date(e.d + 'T00:00')) / 864e5 <= 3) fresh.push([S, e]); }); });
      if (!fresh.length) return el.classList.add('hidden');
      fresh.sort((a, b) => b[1].d.localeCompare(a[1].d)); const [S, e] = fresh[0], more = fresh.length - 1;
      el.innerHTML = card1(`📖 연재 소설 새 화${more ? ` <span class="text-xs font-bold text-slate-500">+${more}</span>` : ''}`, './serial.html', S.cover || '📖', `<span class="block text-sm font-extrabold text-slate-900 truncate">「${esc(S.title)}」 ${e.n}화</span><span class="block text-[11px] font-bold text-slate-500 truncate">${esc(e.t)}</span>`, `./serial.html#s=${S.id}&ep=${e.n}`);
      el.classList.remove('hidden');
    }
    function renderTarotCard() {
      const box = document.getElementById('tarotCard'), t = load('argon_tarot_v1', {}) || {};
      if (t.today === false) { box.classList.add('hidden'); return; }
      const e = (t.journal || []).find(j => j.mode === 'daily' && j.d === today());
      box.classList.remove('hidden');
      if (!e) { box.innerHTML = card1('🔮 오늘의 타로', './tarot.html', '', `<span class="block text-sm font-extrabold text-slate-900">오늘의 한 장 뽑기</span><span class="block text-[11px] font-bold text-slate-500">하루 한 장, 오늘의 키워드</span>`, './tarot.html?daily=1'); return; }
      const c = e.cards[0], T = window.DDTarot;
      if (!T) { box.classList.add('hidden'); return; }
      const r = T.daily(c.id, c.rev);
      box.innerHTML = card1('🔮 오늘의 타로', './tarot.html', r.c.e || '🔮', `<span class="block text-[11px] font-bold text-violet-700">${esc(r.c.n)}${c.rev ? ' (역)' : ''}</span><span class="block text-sm font-extrabold text-slate-900">${esc(r.kw)}</span><span class="block text-xs text-slate-600 leading-snug mt-0.5">💡 ${esc(r.msg)}</span>${e.note ? `<span class="block text-[11px] text-slate-500 truncate">📝 ${esc(e.note)}</span>` : ''}`);
    }
    // 👔 오늘 코디 추천: 아침(6~11시)·저장한 코디가 있고 오늘 날씨를 알 때
    function renderClosetCard() {
      const box = document.getElementById('closetCard'), h = new Date().getHours(), c = load('argon_closet_v1', {}) || {}, wx = load('wx_today_v1', null);
      if (h < 6 || h >= 11 || !(c.outfits || []).length || !wx || wx.d !== today()) { box.classList.add('hidden'); return; }
      const B = [[28, '🔥 한여름'], [23, '☀️ 여름'], [17, '🌤️ 봄·가을'], [10, '🍂 쌀쌀'], [5, '🧣 추움'], [-99, '🥶 한겨울']], b = B.find(x => wx.feel >= x[0])[1];
      const xs = c.outfits.filter(o => o.band === b).sort((x, y) => ((x.worn || []).at(-1) || '').localeCompare((y.worn || []).at(-1) || ''));
      if ((c.outfits || []).some(o => (o.worn || []).includes(today()))) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('👔 오늘 뭐 입지?', './closet.html', '옷장') + `<p class="text-xs font-bold text-slate-600">체감 ${wx.feel}° (${wx.lo}°~${wx.hi}°) · ${b}</p>` + (xs.length ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${xs.slice(0, 3).map(o => `<a href="./closet.html" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 text-xs font-extrabold text-indigo-800">💾 ${esc(o.name)}</a>`).join('')}</div>` : `<p class="text-xs text-slate-500 mt-1">이 날씨에 맞는 코디가 아직 없어요 — 옷장에서 입혀 보고 저장해 봐요</p>`);
    }
    // 📅 일정·예약 + 🏥 진료 예약: 오늘(안 끝난 것)·내일(17시부터, 진료는 항상)
    function renderApptCard() {
      const box = document.getElementById('apptCard'), t0 = new Date(new Date().toDateString()), now = Date.now(), eve = new Date().getHours() >= 17;
      const K = (window.DDSched && DDSched.KE) || { food: '🍽️', hair: '💇', car: '🚗', edu: '📚', hosp: '🏥', home: '🏠', meet: '🤝', etc: '📌' };
      const med = ((load('argon_med_appt_v1', {}) || {}).items || []).filter(a => !a.done && a.at).map(a => ({ e: '🏥', n: a.hosp, who: a.who, date: a.at.slice(0, 10), time: a.at.slice(11, 16), sub: [a.dept, a.prep && '🎒 ' + a.prep].filter(Boolean).join(' · '), href: './medical.html', med: 1 })); // 옛 진료 예약 (sched-core가 일정으로 옮긴 뒤엔 빔)
      const sc = (window.DDSched ? DDSched.upcoming(((load('argon_schedule_v1', {}) || {}).items || []), 3) : ((load('argon_schedule_v1', {}) || {}).items || []).filter(a => !a.done && a.date)).map(a => ({ e: K[a.kind] || '📌', n: a.title, who: a.who, date: a.date, time: a.time || '', sub: a.kind === 'hosp' ? [a.place && !String(a.title).startsWith(a.place) ? a.place : '', a.prep && '🎒 ' + a.prep].filter(Boolean).join(' · ') : a.place || '', href: './schedule.html', med: a.kind === 'hosp' ? 1 : 0 }));
      const xs = [...med, ...sc].map(a => ({ ...a, k: Math.round((new Date(a.date + 'T00:00') - t0) / 864e5) }))
        .filter(a => (a.k === 0 && (!a.time || new Date(`${a.date}T${a.time}`).getTime() > now - 3 * 3600e3)) || (a.k === 1 && (eve || a.med)))
        .sort((a, b) => (a.date + (a.time || '00:00')).localeCompare(b.date + (b.time || '00:00')));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const tm = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ` ${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`; };
      box.innerHTML = head('📅 오늘·내일 일정', './schedule.html', '일정') + xs.map(a => `<a href="${a.href}" class="block py-1"><span class="flex justify-between gap-2"><span class="text-sm font-extrabold text-slate-800 truncate">${a.e} ${esc(a.n)}${a.who && !['나', '우리 가족'].includes(a.who) ? ` · ${esc(a.who)}` : ''}</span><span class="text-sm font-extrabold whitespace-nowrap ${a.k ? 'text-indigo-600' : 'text-amber-600'}">${a.k ? '내일' : '오늘'}${tm(a.time)}</span></span>${a.sub ? `<span class="block text-[11px] font-bold text-slate-500 truncate">${esc(a.sub)}</span>` : ''}</a>`).join('');
    }
    function renderCeremony() {
      const box = document.getElementById('ceremony'), items = (load('argon_ceremony_v1', {}).items || []), t0 = new Date(new Date().toDateString());
      const dd = d => Math.round((new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) - t0) / 864e5);
      const plans = items.filter(i => i.dir === 'plan' && dd(i.date) >= 0 && dd(i.date) <= 3).sort((a, b) => a.date.localeCompare(b.date));
      if (!plans.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('💐 다가오는 경조사', './ceremony.html', '장부') + plans.map(p => { const k = dd(p.date), past = items.filter(i => i.person === p.person && i.dir !== 'plan').sort((a, b) => b.date.localeCompare(a.date))[0];
        return `<a href="./ceremony.html" class="block py-1"><span class="flex justify-between"><span class="text-sm font-extrabold text-slate-800">${esc(p.person)} ${esc(String(p.kind).split(' ').pop())}</span><span class="text-sm font-extrabold ${k ? 'text-indigo-600' : 'text-amber-600'}">${k === 0 ? '오늘' : k === 1 ? '내일' : `D-${k}`}</span></span>${past ? `<span class="block text-[11px] font-bold text-slate-500">지난번: ${past.date.slice(2).replace(/-/g, '.')} ${past.dir === 'get' ? '받음' : '냄'} ${Number(past.amount || 0).toLocaleString('ko-KR')}원</span>` : ''}</a>`; }).join('');
    }

    // ---------- ⚡ 한 줄 빠른 기록 (quick.js DDQuick.parse) — 어디에 넣을지 보여 주고 '넣기'를 눌러야 저장 ----------
    let qCands = [], qPick = 0;
    const QLINK = { tx: './index.html', fever: './fever.html', price: './prices.html', kidsay: './kidsay.html', sched: './schedule.html', shop: './todo.html', todo: './todo.html' };
    function quickPreview() {
      const v = document.getElementById('qIn').value.trim(), box = document.getElementById('qPrev');
      qCands = window.DDQuick && v ? DDQuick.parse(v) : []; qPick = 0;
      if (!qCands.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); quickDraw();
    }
    function quickDraw() {
      const c = qCands[qPick], box = document.getElementById('qPrev');
      box.innerHTML = `<div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200"><span class="text-lg shrink-0">${c.icon}</span><span class="min-w-0 flex-1"><span class="block text-[10px] font-black text-amber-800">${c.where}에 넣을게요</span><span class="block text-sm font-bold text-slate-800 truncate">${esc(c.sum)}</span></span><span role="button" tabindex="0" onclick="quickSave()" class="cursor-pointer shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold">넣기</span></div>
        ${qCands.length > 1 ? `<div class="flex flex-wrap gap-1 mt-1"><span class="text-[10px] font-bold text-slate-500 self-center">다른 곳:</span>${qCands.map((x, i) => i === qPick ? '' : `<span role="button" tabindex="0" onclick="qPick=${i};quickDraw()" class="cursor-pointer px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">${x.icon} ${x.where}</span>`).join('')}</div>` : ''}`;
    }
    function quickSave(e) {
      if (e) e.preventDefault(); const c = qCands[qPick]; if (!c) return false;
      try { c.save(); } catch (err) { alert('저장하지 못했어요'); return false; }
      document.getElementById('qIn').value = ''; qCands = [];
      document.getElementById('qPrev').innerHTML = `<p class="px-3 py-2 rounded-xl bg-emerald-50 text-sm font-bold text-emerald-800">✅ ${c.where}에 넣었어요 · <a href="${QLINK[c.kind] || './today.html'}" class="underline">보러 가기</a></p>`;
      setTimeout(() => { if (!qCands.length) document.getElementById('qPrev').classList.add('hidden'); }, 3500);
      try { refreshAll(); } catch (err) {}
      return false;
    }
    // 🎙️ 말로 기록 — 폰 음성 인식(크롬). 듣고 나면 입력창에 채우고 미리보기 (저장은 직접 '넣기')
    let qRec = null;
    function quickVoice() {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition, btn = document.getElementById('qMic');
      if (!R) { alert('이 브라우저는 음성 인식을 지원하지 않아요'); return; }
      if (qRec) { qRec.stop(); return; }
      qRec = new R(); qRec.lang = 'ko-KR'; qRec.interimResults = true; qRec.maxAlternatives = 1;
      btn.textContent = '⏺'; btn.classList.add('animate-pulse');
      qRec.onresult = ev => { document.getElementById('qIn').value = [...ev.results].map(r => r[0].transcript).join(' '); quickPreview(); };
      qRec.onend = qRec.onerror = () => { btn.textContent = '🎙️'; btn.classList.remove('animate-pulse'); qRec = null; };
      qRec.start();
    }
    if (new URLSearchParams(location.search).get('quick')) setTimeout(() => { const i = document.getElementById('qIn'); i.focus(); i.scrollIntoView({ block: 'center' }); }, 300);
    // ---------- 🔎 메뉴 찾기 (사용자 요청 2026-12-07: 사전 찾기 대신) — 치는 대로 '이 화면으로 가기' 칩(이름·관련 단어·초성), Enter = 첫 번째 화면 ----------
    const MCHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const mcho = x => [...String(x)].map(c => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? MCHO[Math.floor(k / 588)] : c; }).join('').replace(/\s/g, '');
    const mnrm = x => String(x || '').toLowerCase().replace(/\s/g, '');
    function menuScreens() {
      const N = window.DDNav || {}, kw = N.NAV_KW || {}, hubs = N.HUBS || [], hubOf = N.HUB_OF || {};
      return [...document.querySelectorAll('#sideNav a.nav-item')].filter(a => !a.dataset.hub).map(a => {
        const f = (a.getAttribute('href') || '').replace('./', '') || 'index.html', sp = a.querySelector('span'), name = sp ? sp.textContent.trim() : a.textContent.trim(), e = a.textContent.trim().split(/\s/)[0], h = hubs.find(x => x[0] === hubOf[f]);
        return { f, name, e, hub: h ? h[2] : '', kws: String(kw[f] || '').split(/\s+/).filter(Boolean) };
      }).filter(x => x.f !== 'today.html');
    }
    function menuHits(q) {
      q = mnrm(q); if (!q) return [];
      const only = /^[ㄱ-ㅎ]+$/.test(q), seen = new Set();
      const sc = x => { const n = mnrm(x.name); if (only) { const c = mcho(n); return c === q ? 5 : c.startsWith(q) ? 4 : c.includes(q) ? 3 : x.kws.some(k => mcho(k).startsWith(q)) ? 1 : 0; }
        return n === q ? 9 : n.startsWith(q) ? 8 : x.kws.some(k => mnrm(k) === q) ? 7.5 : n.includes(q) ? 7 : x.kws.some(k => mnrm(k).startsWith(q)) ? 5 : mnrm(x.hub).includes(q) ? 3 : q.length > 1 && x.kws.some(k => mnrm(k).includes(q)) ? 2 : 0; };
      return menuScreens().map(x => [x, sc(x)]).filter(x => x[1] && !seen.has(x[0].f) && seen.add(x[0].f)).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
    }
    function renderMenuJump() {
      const box = document.getElementById('menuJump'), raw = document.getElementById('menuQ').value.trim();
      if (!raw) { box.classList.add('hidden'); return; }
      const hs = menuHits(raw), qs = encodeURIComponent(raw), only = /^[ㄱ-ㅎ]+$/.test(raw);
      box.innerHTML = (hs.length ? hs.map(x => `<a href="./${x.f}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-extrabold">${x.e} ${esc(x.name)}${x.hub ? `<span class="text-[10px] font-bold text-indigo-400">${esc(x.hub)}</span>` : ''}</a>`).join('') : '<span class="text-[11px] font-bold text-slate-500 py-1">맞는 메뉴가 없어요</span>')
        + `<a href="./search.html?q=${qs}" class="inline-flex items-center px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">🔎 기록에서 '${esc(raw)}'</a>`
        + (only ? '' : `<a href="./dict.html?src=${/[぀-ヿ一-龯]/.test(raw) && !/[가-힣]/.test(raw) ? 'ja' : /[가-힣]/.test(raw) ? 'ko' : 'en'}&q=${qs}" class="inline-flex items-center px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">📕 사전에서</a>`);
      box.classList.remove('hidden');
    }
    function goSearch() { const q = document.getElementById('menuQ').value.trim(); location.href = './search.html' + (q ? '?q=' + encodeURIComponent(q) : ''); }
    function goMenu(e) { if (e) e.preventDefault(); const q = document.getElementById('menuQ').value.trim(); if (!q) { document.getElementById('menuQ').focus(); return false; } const h = menuHits(q)[0]; location.href = h ? './' + h.f : './search.html?q=' + encodeURIComponent(q); return false; }
    document.getElementById('menuQ').addEventListener('input', renderMenuJump);

    // ---------- 🎯 목표: 마감 7일 안, 월말 이틀은 회고, 1월 첫 주엔 목표 세우기 ----------
    function renderGoalsCard() {
      const box = document.getElementById('goalsCard'), g = load('argon_goals_v1', {}) || {}, now = new Date(), yr = (g.years || {})[now.getFullYear()] || { goals: [], reviews: {} }, T = new Date(now.toDateString());
      const dd = s => Math.round((new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) - T) / 864e5), mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const due = (yr.goals || []).filter(x => x.due && !x.done && !x.doneAt && dd(x.due) >= 0 && dd(x.due) <= 7).sort((a, b) => a.due.localeCompare(b.due));
      const review = now.getDate() >= lastDay - 1 && !(yr.reviews || {})[mk], start = now.getMonth() === 0 && now.getDate() <= 7 && !(yr.goals || []).length;
      if (!due.length && !review && !start) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🎯 목표', './goals.html', '전체') + due.map(x => `<a href="./goals.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(x.title)}</span><span class="text-sm font-extrabold ${dd(x.due) <= 1 ? 'text-rose-500' : 'text-amber-600'} shrink-0">${dd(x.due) ? `D-${dd(x.due)}` : '오늘 마감'}</span></a>`).join('')
        + (review ? `<a href="./goals.html?tab=review" class="block py-1 text-sm font-extrabold text-indigo-600">🗓️ ${now.getMonth() + 1}월이 끝나가요 — 한 줄 회고 남기기 →</a>` : '') + (start ? `<a href="./goals.html" class="block py-1 text-sm font-extrabold text-indigo-600">✨ ${now.getFullYear()}년 목표 세워 볼까요? →</a>` : '');
    }
    // ---------- 🎁 위시리스트: 고민 기간 끝난 것 ----------
    function renderWishCard() {
      const box = document.getElementById('wishCard'), T = new Date(new Date().toDateString());
      const xs = (((load('argon_wish_v1', {}) || {}).items) || []).filter(i => i.status === 'wait').filter(i => { const [y, m, d] = i.added.split('-').map(Number); return new Date(y, m - 1, d + (i.wait || 30)) <= T; });
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🎁 고민 끝!', './wish.html', '위시리스트') + xs.map(i => `<a href="./wish.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}</span><span class="text-xs font-extrabold text-amber-600 shrink-0">아직 갖고 싶어요?</span></a>`).join('');
    }
    // ---------- 🏃 운동: 저녁(18시~)에 스트레칭 루틴이 남았을 때 ----------
    function renderWorkoutCard() {
      const box = document.getElementById('workoutCard'), st = load('argon_workout_v1', null), now = new Date();
      const r = (st || {}).routine || [], done = ((st || {}).rdone || {})[ymd(now)] || [], left = r.filter(x => !done.includes(x.id));
      if (!st || !r.length || !left.length || now.getHours() < 18) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(`🧘 오늘 스트레칭 ${r.length - left.length}/${r.length}`, './workout.html', '운동') + `<a href="./workout.html" class="block text-sm font-bold text-slate-700">${left.slice(0, 3).map(x => esc(x.n)).join(' · ')}${left.length > 3 ? ' …' : ''} <span class="text-indigo-600 font-extrabold">하러 가기 →</span></a>`;
    }

    // ---------- 🥛 냉장고: 오늘·내일까지 or 지난 것 (냉동 제외) ----------
    function renderFridgeCard() {
      const box = document.getElementById('fridgeCard'), T = new Date(new Date().toDateString()), dd = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - T) / 864e5); };
      const xs = (((load('argon_fridge_v1', {}) || {}).items) || []).filter(i => i.place !== 'freezer' && dd(i.exp) <= 1).sort((a, b) => a.exp.localeCompare(b.exp));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🥛 빨리 먹어야 해요', './fridge.html', '냉장고') + xs.slice(0, 5).map(i => { const n = dd(i.exp); return `<a href="./fridge.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}</span><span class="text-xs font-extrabold ${n < 0 ? 'text-rose-500' : 'text-amber-600'}">${n < 0 ? -n + '일 지남' : n === 0 ? '오늘까지' : '내일까지'}</span></a>`; }).join('') + `<a href="./recipes.html?tab=fridge" class="block mt-1 text-xs font-extrabold text-indigo-600">🍳 냉장고 털기 — 이걸로 만들 요리 →</a>`;
    }
    // ---------- 📅 만료·갱신: 7일 안·지난 것, 30일 전 당일 ----------
    function renderRenewCard() {
      const box = document.getElementById('renewCard'), T = new Date(new Date().toDateString()), dd = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - T) / 864e5); };
      const xs = (((load('argon_renew_v1', {}) || {}).items) || []).filter(i => { const n = dd(i.date); return (n <= 7 && n >= -30) || n === 30; }).sort((a, b) => a.date.localeCompare(b.date));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('⏰ 만료·갱신 챙기기', './renew.html', '만료·갱신') + xs.map(i => { const n = dd(i.date); return `<a href="./renew.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}${i.who ? ` <span class="text-xs text-slate-500">${esc(i.who)}</span>` : ''}</span><span class="text-xs font-extrabold ${n < 0 ? 'text-rose-500' : n <= 7 ? 'text-amber-600' : 'text-slate-500'}">${n < 0 ? -n + '일 지남' : n === 0 ? '오늘 만료' : 'D-' + n}</span></a>`; }).join('');
    }
    // ---------- 📦 택배: 오늘 도착 예정·늦어지는 것 ----------
    function renderParcelCard() {
      const box = document.getElementById('parcelCard'), t = ymd(new Date());
      const xs = (((load('argon_parcel_v1', {}) || {}).items) || []).filter(i => !i.got && i.eta && i.eta <= t);
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('📦 오늘 오는 택배', './parcel.html', '택배') + xs.map(i => `<a href="./parcel.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}</span><span class="text-xs font-extrabold ${i.eta < t ? 'text-rose-500' : 'text-emerald-600'}">${i.eta < t ? '늦어지는 중' : '오늘 도착'}</span></a>`).join('');
    }
    // ---------- 🎙️ 목소리: 월말 3일, 이번 달 아직일 때 ----------
    function renderVoiceCard() {
      const box = document.getElementById('voiceCard'), now = new Date(), last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), m = ymd(now).slice(0, 7);
      const ks = ((load('argon_kid_v1', {}) || {}).kids) || [], idx = load('voice_index_v1', []) || [];
      const gi = load('growth_index_v1', []) || [];
      const need = ks.filter(k => !idx.some(i => String(i.kid) === String(k.id) && String(i.date).startsWith(m)));
      const needP = ks.filter(k => !gi.some(i => String(i.kid) === String(k.id) && i.ym === m));
      if (!ks.length || last - now.getDate() > 2 || (!need.length && !needP.length)) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(`💛 ${now.getMonth() + 1}월의 아이 기록`, '', '') + (needP.length ? `<a href="./growth.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-700">📸 ${needP.map(k => esc(k.name)).join('·')} 이번 달 사진</span><span class="text-xs font-extrabold text-indigo-600">찍기 →</span></a>` : '') + (need.length ? `<a href="./voice.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-700">🎙️ ${need.map(k => esc(k.name)).join('·')} 이번 달 목소리</span><span class="text-xs font-extrabold text-indigo-600">녹음 →</span></a>` : '');
    }

    // ---------- 🎆 연말 결산: 12/15 ~ 1/10 ----------
    function renderRecapCard() {
      const box = document.getElementById('recapCard'), n = new Date(), m = n.getMonth() + 1, d = n.getDate();
      const on = (m === 12 && d >= 15) || (m === 1 && d <= 10), y = m === 1 ? n.getFullYear() - 1 : n.getFullYear();
      if (!on || !(load('argon_tx_v3', []) || []).length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = `<a href="./recap.html?y=${y}" class="block rounded-2xl p-4 text-white" style="background:linear-gradient(135deg,#4f46e5,#db2777)"><p class="text-xs font-extrabold opacity-90">🎆 ${y} 연말 결산</p><p class="text-base font-extrabold mt-1">올해 든든에 쌓인 기록으로 1년을 돌아봐요 →</p></a>`;
    }
    // ---------- 💾 백업: 매달 1~3일, 30일 넘게 안 했을 때 ----------
    function renderBackupCard() {
      const box = document.getElementById('backupCard'), n = new Date(), last = localStorage.getItem('backup_last_v1');
      const old = !last || (n - new Date(last + 'T00:00:00')) / 864e5 > 30;
      if (n.getDate() > 3 || !old || (load('argon_tx_v3', []) || []).length < 20) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('💾 이번 달 백업', './backup.html', '백업') + `<a href="./backup.html" class="block text-sm font-bold text-slate-700">${last ? `마지막 백업이 ${Math.round((n - new Date(last + 'T00:00:00')) / 864e5)}일 전이에요` : '아직 백업한 적이 없어요'}. 사진·녹음은 이 기기에만 있으니 파일로 한 번 받아 둘까요?</a>`;
    }
    // ---------- 🏢 관리비: 고지서 오는 날 이후, 이번 달 아직 (기록이 있을 때만) ----------
    function renderBillsCard() {
      const box = document.getElementById('billsCard'), b = load('argon_bills_v1', null), n = new Date(), m = ymd(n).slice(0, 7);
      if (!b || !(b.items || []).length || n.getDate() < (b.day || 20) || b.items.some(i => i.ym === m)) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🏢 관리비 고지서', './bills.html', '관리비') + `<a href="./bills.html" class="block text-sm font-bold text-slate-700">${n.getMonth() + 1}월 관리비 나왔나요? 숫자만 적으면 작년이랑 비교해 줘요</a>`;
    }
    // ---------- 🎅 산타: 크리스마스·생일·어린이날 14일 안, 후보나 준비한 게 있을 때 ----------
    function renderSantaCard() {
      const box = document.getElementById('santaCard'), s = load('argon_santa_v1', null), its = ((s || {}).items || []).filter(i => i.status !== 'given');
      if (!its.length) { box.classList.add('hidden'); return; }
      const T = new Date(new Date().toDateString()), y = T.getFullYear(), nx = (m, d) => { let x = new Date(y, m - 1, d); if (x < T) x = new Date(y + 1, m - 1, d); return Math.round((x - T) / 864e5); };
      const ev = [['🎄 크리스마스', nx(12, 25)], ['🎈 어린이날', nx(5, 5)], ...(((load('argon_kid_v1', {}) || {}).kids) || []).filter(k => k.birth).map(k => [`🎂 ${k.name} 생일`, nx(+k.birth.slice(5, 7), +k.birth.slice(8, 10))])].filter(e => e[1] <= 14).sort((a, b) => a[1] - b[1]);
      if (!ev.length) { box.classList.add('hidden'); return; }
      const bo = its.filter(i => i.status === 'bought').length, id = its.filter(i => i.status === 'idea').length;
      box.classList.remove('hidden');
      box.innerHTML = head(`🎅 ${ev[0][0]} ${ev[0][1] ? 'D-' + ev[0][1] : '오늘!'}`, './santa.html', '산타 리스트') + `<a href="./santa.html" class="block text-sm font-bold ${bo ? 'text-slate-700' : 'text-rose-500'}">${bo ? `🎁 준비한 선물 ${bo}개${ev[0][1] === 0 ? ' — 오늘 짠! 🎉' : ''}` : `아직 준비한 선물이 없어요${id ? ` (후보 ${id}개)` : ''}`}</a>`;
    }
    // ---------- 💼 업무일지: 평일 17시~ 오늘 아직 안 썼을 때 (연차 날 X), 금요일엔 주간보고 ----------
    function renderWorklogCard() {
      const box = document.getElementById('worklogCard'), w = load('argon_worklog_v1', null), n = new Date(), t = ymd(n), dt = window.ArgonTT ? ArgonTT.dayType() : (n.getDay() % 6 ? '1' : '3');
      const lv = ((load('argon_leave_v1', {}) || {}).uses || []).some(u => u.date === t && !/반차/.test(u.kind));
      if (!w || dt !== '1' || lv || n.getHours() < 17) { box.classList.add('hidden'); return; }
      const d = (w.days || {})[t], wrote = d && (d.items || []).some(x => x.st !== 'todo'), fri = n.getDay() === 5;
      if (wrote && !fri) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('💼 업무일지', './worklog.html', '업무일지') + (wrote ? '' : `<a href="./worklog.html" class="block text-sm font-bold text-slate-700">오늘 한 일 한 줄씩 남기고 퇴근해요 🙌</a>`) + (fri ? `<a href="./worklog.html?tab=week" class="block mt-1 text-sm font-extrabold text-indigo-600">📋 이번 주 주간보고 복사하기 →</a>` : '');
    }
    // ---------- 📺 애니: 오늘 방영·밀린 화 ----------
    function renderOtakuCard() {
      const box = document.getElementById('otakuCard'), o = load('argon_otaku_v1', null), n = new Date(), t = ymd(n), W = 7 * 864e5, rows = [];
      ((o || {}).anime || []).filter(a => !a.done && a.at).forEach(a => {
        const base = a.at * 1000 + (a.delay || 0) * 864e5, k = Date.now() >= base ? Math.floor((Date.now() - base) / W) + 1 : 0, aired = Math.min(a.ep + k - 1, a.eps || 1e9), nextEp = a.ep + k, nx = new Date(base + k * W), back = aired - (a.seen || 0);
        if (back > 0) rows.push([`📺 ${esc(a.ko || a.t)}`, `<span class="text-rose-500">${(a.seen || 0) + 1}화${back > 1 ? ` 외 ${back - 1}` : ''}</span>`]);
        else if ((!a.eps || nextEp <= a.eps) && ymd(nx) === t) rows.push([`📺 ${esc(a.ko || a.t)}`, `${pad(nx.getHours())}:${pad(nx.getMinutes())} ${nextEp}화`]);
      });
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🍿 오늘 볼 애니', './anime.html', '방영표') + rows.slice(0, 4).map(([a, b]) => `<a href="./anime.html" class="flex justify-between gap-1 py-1"><span class="text-sm font-bold text-slate-800 truncate">${a}</span><span class="text-xs font-extrabold text-indigo-600 shrink-0">${b}</span></a>`).join('');
    }
    // ---------- 🎫 공연·전시: 오늘·내일 공연, 오늘 티켓 오픈, 무료 취소 오늘·내일까지, 전시 3일 안 끝 ----------
    function renderTicketCard() {
      const box = document.getElementById('ticketCard'), its = ((load('argon_tickets_v1', {}) || {}).items) || [], T = new Date(new Date().toDateString()), dd = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Math.round((new Date(y, m - 1, d) - T) / 864e5); }, rows = [];
      its.forEach(i => {
        if (i.status === 'booked' && i.date && [0, 1].includes(dd(i.date))) rows.push([dd(i.date), `🎫 ${esc(i.title)}`, `${dd(i.date) ? '내일' : '오늘'} ${(i.time || '').slice(0, 5)}`, i.venue ? '📍 ' + esc(i.venue) + (i.seat ? ' · 💺 ' + esc(i.seat) : '') : '']);
        if (i.status === 'want' && i.open && dd(i.open) === 0) rows.push([0, `🔔 ${esc(i.title)}`, `${i.open.slice(11, 16)} 티켓 오픈`, i.site ? esc(i.site) : '']);
        if (i.status === 'booked' && i.cancel && [0, 1].includes(dd(i.cancel)) && (!i.date || dd(i.date) > 1)) rows.push([1, `⚠️ ${esc(i.title)}`, `무료 취소 ${dd(i.cancel) ? '내일' : '오늘'}까지`, '']);
        const per = ['exhibit', 'popup', 'fest'].includes(i.kind), ico = i.kind === 'popup' ? '🛍️' : i.kind === 'fest' ? '🎪' : '🖼️';
        if ((i.status === 'booked' || i.status === 'want') && per && !i.date && i.from && dd(i.from) === 0) rows.push([1, `${ico} ${esc(i.title)}`, '오늘 오픈!', i.venue ? '📍 ' + esc(i.venue) : '']);
        else if ((i.status === 'booked' || i.status === 'want') && per && !i.date && i.until && (!i.from || dd(i.from) < 0) && dd(i.until) >= 0 && dd(i.until) <= 3) rows.push([2, `${ico} ${esc(i.title)}`, dd(i.until) ? `D-${dd(i.until)} 종료` : '오늘 끝', i.venue ? '📍 ' + esc(i.venue) : '']);
      });
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🎫 공연·전시·팝업', './tickets.html', '예매') + rows.sort((a, b) => a[0] - b[0]).map(([, a, b, c]) => `<a href="./tickets.html" class="block py-1"><span class="flex justify-between"><span class="text-sm font-bold text-slate-800 truncate">${a}</span><span class="text-xs font-extrabold text-indigo-600 shrink-0">${b}</span></span>${c ? `<span class="block text-[11px] font-bold text-slate-500 truncate">${c}</span>` : ''}</a>`).join('');
    }
    // ---------- 🏛️ 도서관 반납: 내일·오늘·연체 ----------
    function renderLoanCard() {
      const box = document.getElementById('loanCard'), ls = ((((load('argon_kidbooks_v1', {}) || {}).loans) || [])).filter(l => !l.ret), T = new Date(new Date().toDateString()), dd = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - T) / 864e5); };
      const due = ls.filter(l => dd(l.due) <= 1).sort((a, b) => a.due.localeCompare(b.due));
      if (!due.length) { box.classList.add('hidden'); return; }
      const n = dd(due[0].due);
      box.classList.remove('hidden');
      box.innerHTML = head(`🏛️ 도서관 ${n < 0 ? `${-n}일 연체!` : n === 0 ? '오늘 반납' : '내일 반납'}`, './kidbooks.html', '아이 책') + `<a href="./kidbooks.html" class="block text-sm font-bold ${n < 0 ? 'text-rose-500' : 'text-slate-700'}">${due.slice(0, 4).map(l => '📕 ' + esc(l.t)).join(' · ')}${due.length > 4 ? ` 외 ${due.length - 4}권` : ''}</a>`;
    }
    // ---------- 🍽️ 식단표: 오늘 정해 둔 끼니 (지난 끼니는 빼고) ----------
    function renderMealCard() {
      const box = document.getElementById('mealCard'), d = ((((load('argon_meal_v1', {}) || {}).days) || {})[ymd(new Date())]) || {}, h = new Date().getHours();
      const rows = [['b', '🌅 아침', 10], ['l', '☀️ 점심', 14], ['d', '🌙 저녁', 22]].filter(([k, , end]) => (d[k] || []).length && h < end).map(([k, l]) => [l, d[k].map(x => esc(x.t)).join(' · ')]);
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🍽️ 오늘 식단', './meal.html', '식단표') + rows.map(([l, t]) => `<a href="./meal.html" class="flex justify-between gap-2 py-1"><span class="text-xs font-bold text-slate-500 shrink-0">${l}</span><span class="text-sm font-extrabold text-slate-800 truncate">${t}</span></a>`).join('');
    }
    // ---------- 📷 하루 한 장: 20시 이후 오늘 아직 + 최근 7일 안에 찍은 적 있을 때 ----------
    function renderPhotodayCard() {
      const box = document.getElementById('photodayCard'), idx = load('photoday_index_v1', {}) || {}, n = new Date(), t = ymd(n);
      const recent = Object.keys(idx).some(k => k < t && (n - new Date(k + 'T00:00:00')) / 864e5 <= 7);
      if (n.getHours() < 20 || idx[t] || !recent) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('📷 하루 한 장', './photoday.html', '하루 한 장') + '<a href="./photoday.html" class="block text-sm font-bold text-slate-700">오늘의 한 장 아직이에요 — 오늘은 어떤 하루였어요?</a>';
    }
    // ---------- 🐷 용돈: 정한 요일이고 아직 안 줬을 때 ----------
    function renderAllowCard() {
      const box = document.getElementById('allowCard'), a = load('argon_allowance_v1', null), ks = ((load('argon_kid_v1', {}) || {}).kids) || [], n = new Date(), t = ymd(n);
      const due = Object.entries((a || {}).plan || {}).filter(([k, p]) => p && p.amt && p.day === n.getDay() && !(a.tx || []).some(x => String(x.kid) === k && x.d === t && x.m === '주간 용돈'));
      if (!due.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🐷 오늘 용돈 날', './allowance.html', '저금통') + due.map(([k, p]) => `<a href="./allowance.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800">${esc((ks.find(x => String(x.id) === k) || {}).name || '아이')}</span><span class="text-sm font-extrabold text-emerald-600">${Number(p.amt).toLocaleString()}원</span></a>`).join('');
    }
    // ---------- 🌌 밤하늘: 오늘 밤 보름달·유성우 극대·월식 (밤하늘 화면에서 계산해 둔 것 + 유성우 표) ----------
    function renderSkyCard() {
      const box = document.getElementById('skyCard'), t = ymd(new Date()), md0 = t.slice(5);
      let ev = []; try { ev = JSON.parse(localStorage.getItem('sky_events_v1') || '[]').filter(x => x.d === t).map(x => x.t); } catch (e) {}
      const MET = { '01-04': '🌠 사분의자리 유성우 극대', '08-12': '🌠 페르세우스자리 유성우 극대', '12-14': '🌠 쌍둥이자리 유성우 극대' };
      if (MET[md0] && !ev.some(x => x.includes('유성우'))) ev.push(MET[md0]);
      if (!ev.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🌌 오늘 밤 하늘', './sky.html', '밤하늘') + ev.map(x => `<a href="./sky.html" class="block py-0.5 text-sm font-bold text-slate-800">${esc(x)}</a>`).join('');
    }
    // ---------- 🕐 생활계획표: 오늘 요일 계획표가 있고 지금 칸이 채워져 있을 때 (설정으로 끌 수 있음) ----------
    // 오늘의 나라: 설정 켜짐 + 오늘 나라 도장 아직일 때만
    function renderCountryCard() {
      const box = document.getElementById('countryCard'), st = load('argon_countries_v1', {}) || {};
      if (!window.DDCountries || st.showToday === false) { box.classList.add('hidden'); return; }
      const x = DDCountries.ofDay();
      if ((st.stamps || {})[x.c]) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🌍 오늘의 나라', './countries.html') + `<a href="./countries.html" class="tile-body flex items-center gap-3"><span class="text-5xl shrink-0" style="font-family:'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${DDCountries.flag(x.c)}</span><span class="min-w-0 flex-1"><span class="block text-lg font-black text-slate-900">${esc(x.n)} <span class="text-sm font-bold text-slate-500">· ${esc(x.hi)} [${esc(x.hiKo)}]</span></span><span class="block text-xs font-bold text-slate-600 truncate">${esc(x.animal)} · ${esc(x.food)} · 도장 찍으러 가기</span></span></a>`;
    }
    // 가족 우체통: 다른 사람이 보낸(나한테·가족 모두) 새 쪽지가 있을 때만
    function renderMailCard() {
      const box = document.getElementById('mailCard'), me = localStorage.getItem('mailbox_me_v1') || '', seen = Number(localStorage.getItem('mailbox_seen_v1') || 0);
      const xs = (((load('argon_mailbox_v1', {}) || {}).notes) || []).filter(n => n.from !== me && n.at > seen && (!n.to || n.to === me));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(`📬 새 쪽지 ${xs.length}개`, './mailbox.html', '우체통') + xs.slice(0, 2).map(n => `<a href="./mailbox.html" class="flex items-start gap-2 py-1"><span class="text-xl shrink-0">${n.s || '💌'}</span><span class="min-w-0"><span class="block text-sm font-bold text-slate-800 line-clamp-2">${esc(n.text)}</span><span class="block text-[11px] font-bold text-slate-500">${esc(n.from)}${n.to ? ` → ${esc(n.to)}` : ''}</span></span></a>`).join('');
    }
    // ---------- 🎉 불금 모드 (금요일, 사용자 요청 2026-12-04) ----------
    // 12시~퇴근: 퇴근 카운트다운 게이지 → 퇴근 뒤(또는 퇴근 도장): 🎊 색종이 한 번 + 이번 주 하이라이트 3 + 불금 저녁 뽑기
    const FRI_KEY = 'argon_friday_v1';
    const FRI_DINNER = ['🍗 치킨', '🍕 피자', '🍣 초밥', '🥩 고기 구워 먹기', '🌶️ 마라탕', '🍔 버거', '🍝 파스타', '🍲 샤브샤브', '🥟 중국집', '🍜 라멘', '🥘 집에서 부대찌개', '🍛 카레 집밥', '🌮 타코', '🍱 편의점 파티'];
    let friSpin = false, friTickN = 0;
    const friCfg = () => Object.assign({ end: '18:00', off: false, dinner: {} }, load(FRI_KEY, {}) || {});
    function friMode() {
      const n = new Date(); if (n.getDay() !== 5) return null;
      const c = friCfg(); if (c.off) return null;
      const m = n.getHours() * 60 + n.getMinutes(), [eh, em] = c.end.split(':').map(Number), end = eh * 60 + em, t = today();
      const work = window.ArgonTT ? ArgonTT.dayType() === '1' && !leaveToday() : true;
      const stamped = (((load('argon_conquer_v1', null) || {}).logs) || []).some(l => l.d === t && l.k === 'back');
      if (work && !stamped && m >= 720 && m < end) return { k: 'count', m, end };
      if (m >= (work && !stamped ? end : 720)) return { k: 'party' };
      return null;
    }
    function friConfetti() {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:60';
      box.innerHTML = '<style>@keyframes ddpop{0%{transform:translate(0,0) rotate(0);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--r));opacity:0}}</style>';
      const set = ['🎉', '🎊', '✨', '🥳', '🍻', '⭐', '🎈'];
      for (let i = 0; i < 34; i++) { const s = document.createElement('span'); s.textContent = set[i % set.length]; s.style.cssText = `position:absolute;left:${10 + Math.random() * 80}%;top:100%;font-size:${16 + Math.random() * 16}px;--dx:${(Math.random() - .5) * 220}px;--dy:${-(45 + Math.random() * 55)}vh;--r:${(Math.random() - .5) * 720}deg;animation:ddpop ${1.6 + Math.random() * 1.4}s cubic-bezier(.2,.7,.4,1) ${Math.random() * .4}s forwards`; box.appendChild(s); }
      document.body.appendChild(box); setTimeout(() => box.remove(), 3800);
    }
    // 🎬 한 달 영상: 매달 1~5일, 지난달 사진(하루 한 장·성장 사진)이 5장 넘고 아직 안 만들었을 때
    function renderReelCard() {
      const box = document.getElementById('reelCard'), n = new Date(); if (!box) return;
      const pm = ymd(new Date(n.getFullYear(), n.getMonth() - 1, 1)).slice(0, 7), made = ((load('argon_reel_v1', {}) || {}).made || {})[pm];
      const c = Object.keys(load('photoday_index_v1', {}) || {}).filter(d => d.startsWith(pm)).length + (load('growth_index_v1', []) || []).filter(g => (g.date || '').startsWith(pm) || g.ym === pm).length;
      if (n.getDate() > 5 || made || c < 5) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = card1('🎬 지난달 영상', './reel.html', '🎞️', `<span class="block text-sm font-extrabold text-slate-900">${+pm.slice(5)}월 사진 ${c}장으로 영상 만들기</span><span class="block text-[11px] font-bold text-slate-500">음악 깔린 30초 세로 영상 — 가족 단톡에 딱</span>`, './reel.html?ym=' + pm);
    }
    // 📄 서류 지갑: 낼 날이 7일 안(지난 것 포함)인데 아직 못 챙긴 서류가 있는 일
    // 💊 복약·영양제 (meds.html, 사용자 요청 2026-12-07): 지금까지 시간대에 안 먹은 것(원탭 체크) + 5일치 이하 재구매
    const MED_SL = [['am', '🌅', '아침'], ['noon', '☀️', '점심'], ['pm', '🌆', '저녁'], ['bed', '🌙', '자기 전']];
    function renderMedsCard() {
      const box = document.getElementById('medsCard'); if (!box) return;
      const st = load('argon_meds_v1', {}) || {}, items = (st.items || []).filter(i => !i.off), t = today(), L = (st.log || {})[t] || {}, h = new Date().getHours(), ni = h < 11 ? 0 : h < 15 ? 1 : h < 20 ? 2 : 3;
      const todo = []; MED_SL.slice(0, ni + 1).forEach(([k, e, n]) => items.forEach(it => { if ((it.slots || []).includes(k) && !(L[it.id] || []).includes(k)) todo.push([it, k, e, n]); }));
      const low = items.filter(it => it.left != null && it.left !== '' && Math.floor(+it.left / Math.max(1, (+it.dose || 1) * (it.slots || []).length)) <= 5);
      if (!todo.length && !low.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('💊 약·영양제', './meds.html') + (todo.length ? `<div class="flex flex-wrap gap-1.5">${todo.slice(0, 8).map(([it, k, e]) => `<span role="button" tabindex="0" onclick="medsTap(${it.id},'${k}')" class="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-extrabold">○ ${e} ${esc(it.name)}</span>`).join('')}</div><p class="text-[10px] font-bold text-slate-500 mt-1">누르면 먹은 걸로 체크돼요</p>` : '')
        + (low.length ? `<a href="./meds.html" class="block mt-2 text-xs font-extrabold text-rose-600">🛒 재구매: ${low.map(it => esc(it.name)).join(', ')}</a>` : '');
    }
    function medsTap(id, k) {
      const st = load('argon_meds_v1', {}) || {}, it = (st.items || []).find(x => x.id === id); if (!it) return; const t = today(); st.log = st.log || {}; const L = st.log[t] = st.log[t] || {}, a = L[id] = L[id] || [];
      if (!a.includes(k)) { a.push(k); if (it.left != null && it.left !== '') it.left = Math.max(0, +it.left - (+it.dose || 1)); }
      try { localStorage.setItem('argon_meds_v1', JSON.stringify(st)); } catch (e) {} renderMedsCard();
    }
    // 👜 짐 싸기 (packing.html, 사용자 요청 2026-12-07): 출발 3일 안·오늘 출발이고 남은 짐이 있을 때
    function renderPackCard() {
      const box = document.getElementById('packCard'); if (!box) return;
      const t = today(), xs = (((load('argon_packing_v1', {}) || {}).lists) || []).filter(l => l.start && l.start >= t && (new Date(l.start + 'T00:00') - new Date(t + 'T00:00')) / 864e5 <= 3 && (l.items || []).some(i => !i.done));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('👜 짐 싸기', './packing.html') + xs.slice(0, 2).map(l => { const dd = Math.round((new Date(l.start + 'T00:00') - new Date(t + 'T00:00')) / 864e5), all = l.items.length, dn = l.items.filter(i => i.done).length;
        return `<a href="./packing.html" class="block py-1"><div class="flex justify-between gap-2"><span class="text-sm font-extrabold text-slate-800 truncate">${esc(l.e || '🎒')} ${esc(l.name)}</span><span class="text-xs font-black ${dd <= 1 ? 'text-rose-600' : 'text-slate-600'}">${dd ? 'D-' + dd : '오늘 출발'}</span></div><div class="h-2 rounded-full bg-slate-100 overflow-hidden mt-1"><div class="h-full bg-sky-500" style="width:${Math.max(3, dn / all * 100)}%"></div></div><p class="text-[11px] font-bold text-slate-500 mt-0.5">${all - dn}개 남음</p></a>`; }).join('');
    }
    // 🤲 빌려준·빌린 (lend.html, 사용자 요청 2026-12-07): 반납 예정일이 오늘이거나 지난 것
    function renderLendCard() {
      const box = document.getElementById('lendCard'); if (!box) return; const t = today();
      const xs = (((load('argon_lend_v1', {}) || {}).items) || []).filter(i => !i.done && i.due && i.due <= t).sort((a, b) => a.due.localeCompare(b.due));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🤲 반납 챙기기', './lend.html') + xs.slice(0, 3).map(i => { const n = Math.round((new Date(t + 'T00:00') - new Date(i.due + 'T00:00')) / 864e5);
        return `<a href="./lend.html" class="block py-1 text-sm font-bold text-slate-800">${i.dir === 'out' ? '📤 받을 것' : '📥 돌려줄 것'} · ${esc(i.who)} · ${esc(i.kind === 'money' ? (+i.amt || 0).toLocaleString() + '원' : i.what)} <span class="text-xs font-extrabold ${n ? 'text-rose-600' : 'text-amber-600'}">${n ? n + '일 지남' : '오늘까지'}</span></a>`; }).join('');
    }
    // 💉 검진·접종 (checkup.html, 사용자 요청 2026-12-07): 영유아검진 기간 안인데 안 한 것 + 7일 안에 시작하는 것 (접종은 마감 14일 안만)
    const CHK_WIN = [['chk1', '영유아검진 1차', 0, 1, [14, 35]], ['chk2', '영유아검진 2차', 4, 6], ['chk3', '영유아검진 3차', 9, 12], ['chk4', '영유아검진 4차 (+구강)', 18, 24], ['chk5', '영유아검진 5차', 30, 36], ['chk6', '영유아검진 6차 (+구강)', 42, 48], ['chk7', '영유아검진 7차 (+구강)', 54, 60], ['chk8', '영유아검진 8차', 66, 71]];
    function renderCheckupCard() {
      const box = document.getElementById('checkupCard'); if (!box) return; const kd = load('argon_kid_v1', {}) || {}, t = today(), out = [];
      const addM = (s, m) => { const d = new Date(s + 'T00:00'), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ymd(d); };
      const addDd = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d); };
      (kd.kids || []).filter(k => k.birth).forEach(k => { const done = (kd.vax || {})[k.id] || {};
        CHK_WIN.forEach(([id, n, s, e, dd]) => { if (done[id]) return; const st = dd ? addDd(k.birth, dd[0]) : addM(k.birth, s), en = dd ? addDd(k.birth, dd[1]) : addDd(addM(k.birth, e + 1), -1);
          const left = Math.round((new Date(en + 'T00:00') - new Date(t + 'T00:00')) / 864e5), until = Math.round((new Date(st + 'T00:00') - new Date(t + 'T00:00')) / 864e5);
          if (t >= st && t <= en) out.push({ k: k.name, n, s: `마감 D-${left}`, hot: left <= 14 }); else if (until > 0 && until <= 7) out.push({ k: k.name, n, s: `${until}일 뒤부터` }); }); });
      if (!out.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('💉 검진 챙기기', './checkup.html') + out.slice(0, 3).map(o => `<a href="./checkup.html" class="block py-1 text-sm font-bold text-slate-800">🩺 ${esc(o.k)} ${esc(o.n)} <span class="text-xs font-extrabold ${o.hot ? 'text-rose-600' : 'text-indigo-600'}">${o.s}</span></a>`).join('');
    }
    function renderDocsCard() {
      const box = document.getElementById('docsCard'); if (!box) return;
      const t = today(), xs = (((load('argon_docs_v1', {}) || {}).packs) || []).filter(p => !p.done && p.due && (new Date(p.due + 'T00:00') - new Date(t + 'T00:00')) / 864e5 <= 7 && p.items.some(i => !i.done));
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('📄 서류 챙기기', './docs.html') + xs.slice(0, 3).map(p => { const dd = Math.round((new Date(p.due + 'T00:00') - new Date(t + 'T00:00')) / 864e5), left = p.items.filter(i => !i.done).length; return `<a href="./docs.html" class="flex justify-between gap-2 py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(p.title)} · ${left}개 남음</span><span class="text-xs font-extrabold ${dd <= 1 ? 'text-rose-600' : 'text-amber-600'} shrink-0">${dd > 0 ? `D-${dd}` : dd === 0 ? '오늘' : `${-dd}일 지남`}</span></a>`; }).join('');
    }
    // 🔥 든든 스트릭 (streak.js): 헤더 칩 — 오늘 아직이면 주황 '오늘 아직', 누르면 달력·보호권 창
    function renderStreak() {
      const el = document.getElementById('streakChip'), S = window.DDStreak; if (!el || !S) return;
      const x = S.state(); el.classList.remove('hidden');
      el.innerHTML = x.n ? `🔥 <span class="num">${x.n}</span>${x.today ? '' : '<span class="text-[10px] font-bold" style="color:#fcd34d"> 오늘 아직</span>'}` : '🔥 <span class="text-[10px] font-bold">시작!</span>';
      el.title = x.n ? `${x.n}일 연속 기록 중` : '오늘 기록 하나로 시작';
      if (x.mile) setTimeout(() => { friConfetti(); openStreak(); }, 600);
    }
    function openStreak() {
      const S = window.DDStreak, x = S.state(), T = today(), old = document.getElementById('streakSheet'); if (old) old.remove();
      const startW = S.add(T, -((new Date().getDay() + 6) % 7) - 7 * 7), W = '월화수목금토일';
      let cal = '<div class="grid gap-1" style="grid-template-columns:auto repeat(8,1fr)">';
      for (let r = 0; r < 7; r++) { cal += `<span class="text-[10px] font-bold text-slate-500 pr-1">${W[r]}</span>`; for (let c = 0; c < 8; c++) { const d = S.add(startW, c * 7 + r), fut = d > T, on = x.set.has(d), fz = !!x.used[d]; cal += `<span title="${d}" class="aspect-square rounded" style="background:${fut ? 'transparent' : on ? '#f97316' : fz ? '#38bdf8' : 'rgba(148,163,184,.25)'};${d === T ? 'outline:2px solid #6366f1;outline-offset:1px' : ''}"></span>`; } }
      cal += '</div>';
      const w = document.createElement('div'); w.id = 'streakSheet'; w.className = 'fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-2'; w.style.background = 'rgba(2,6,23,.6)';
      w.onclick = e => { if (e.target === w) w.remove(); };
      w.innerHTML = `<div class="card w-full max-w-md p-5"><div class="flex justify-end"><button type="button" onclick="document.getElementById('streakSheet').remove()" class="text-slate-500 text-sm font-bold">닫기</button></div>
        <div class="text-center"><p class="text-6xl">${x.n ? '🔥' : '🪵'}</p><p class="text-3xl font-black text-slate-900 mt-1">${x.n}일 연속</p>
        <p class="text-sm font-bold ${x.today ? 'text-emerald-600' : 'text-amber-600'} mt-1">${x.today ? '✅ 오늘도 기록했어요' : x.n ? '⏳ 오늘 기록 하나만 남기면 이어져요' : '오늘 기록 하나로 불을 붙여요'}</p>
        <p class="text-xs font-bold text-slate-500 mt-1">최고 기록 ${x.best}일 · 🧊 보호권 ${x.frz}/${S.MAXF}${x.froze.length ? ` · 방금 ${x.froze.length}개 써서 지켰어요` : ''}</p></div>
        <div class="mt-4">${cal}<div class="flex gap-3 justify-center mt-2 text-[10px] font-bold text-slate-500"><span><i class="inline-block w-2.5 h-2.5 rounded-sm align-middle" style="background:#f97316"></i> 기록한 날</span><span><i class="inline-block w-2.5 h-2.5 rounded-sm align-middle" style="background:#38bdf8"></i> 보호권으로 지킨 날</span></div></div>
        <div class="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] font-bold text-slate-600 leading-relaxed">💡 가계부·일기·습관·아이 어록… 앱 어디든 기록 하나면 그날은 성공이에요.<br>🧊 보호권: 7일 이어갈 때마다 1개, 🐉 보스 처치하면 1개 (최대 ${S.MAXF}개) — 하루 빠지면 저절로 써서 지켜 줘요.</div></div>`;
      document.body.appendChild(w);
    }
    // 🃏 요일 컨셉 (dayquest.js): 오늘의 컨셉 미션 — 금요일은 불금 카드가 대신, 월요일 처음엔 이번 주 라인업 공개
    function renderDayCard() {
      const box = document.getElementById('dayCard'), Q = window.DDDay; if (!box || !Q) return;
      const t = today(), c = Q.of(t); if (c.id === 'fri') { box.classList.add('hidden'); return; }
      const x = Q.state(t), ws = Q.monOf(), W = Q.plan(ws); box.classList.remove('hidden'); box.dataset.ok = x.ok ? '1' : ''; const rv = !W.seen && ['월', '화'].includes('일월화수목금토'[new Date().getDay()]);
      const line = rv ? `<div class="grid grid-cols-7 gap-1 mb-2">${[0, 1, 2, 3, 4, 5, 6].map(i => { const cc = Q.of(Q.add(ws, i)); return `<a href="./dayquest.html" class="rounded-lg ${Q.add(ws, i) === t ? 'bg-indigo-100' : 'bg-slate-100'} py-1 text-center"><span class="block text-[10px] font-black text-slate-500">${Q.WD[i]}</span><span class="block text-lg leading-tight">${cc.e}</span></a>`; }).join('')}</div>` : '';
      box.innerHTML = head(rv ? '🃏 이번 주 요일 컨셉 공개!' : `🃏 오늘은 ${c.e} ${esc(c.n)}`, './dayquest.html') + line + (rv ? `<p class="text-sm font-extrabold text-slate-900">오늘은 ${c.e} ${esc(c.n)}</p>` : '') + `<p class="text-xs font-bold text-slate-500 mb-2">${esc(c.d)}</p>` + Q.ui(t);
    }
    function dqAct(d, k) { const Q = window.DDDay, before = Q.state(d).ok, x = Q.act(d, k); renderDayCard(); renderBossCard(); if (x.ok && !before) friConfetti(); }
    // 🐉 주간 보스전: 월~목(금 12시 전)엔 이번 주 보스 HP, 주말엔 최종 일격·뽑기권이 남았을 때만 (금요일 오후엔 불금 카드가 대신)
    function renderBossCard() {
      const box = document.getElementById('bossCard'), FR = window.DDFri; if (!box || !FR) return;
      const n = new Date(), d = n.getDay(), R = FR.collect(), B = FR.boss(null, R), pct = Math.round(B.left / B.hp * 100), wk = FR.K[B.b[3]];
      if (d === 5 && n.getHours() >= 12 && friMode()) { box.classList.add('hidden'); return; }
      if (d === 6 || d === 0 || (d === 5 && n.getHours() >= 12)) {
        const T = FR.tickets(null, R); if (B.res && !T.left) { box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        box.innerHTML = card1('🎉 금요일 이벤트', './boss.html', B.res === 'win' ? '🏆' : B.b[0], `<span class="block text-sm font-extrabold text-slate-900">${B.res ? `🎰 뽑기권 ${T.left}장 남았어요` : '⚔️ 최종 일격이 남았어요!'}</span><span class="block text-[11px] font-bold text-slate-500">일요일 밤이 지나면 사라져요</span>`, B.res ? './gacha.html' : './boss.html');
        return;
      }
      box.classList.remove('hidden');
      box.innerHTML = card1(d === 1 && n.getHours() < 12 ? '🚨 새 보스 등장!' : '🐉 주간 보스전', './boss.html', B.b[0], `<span class="block text-sm font-extrabold text-slate-900 truncate">${esc(FR.bossName(B.b))}</span><span class="block mt-1 h-2 rounded-full bg-slate-100 overflow-hidden"><span class="block h-full rounded-full" style="width:${pct}%;background:linear-gradient(90deg,#ef4444,#f97316)"></span></span><span class="block text-[11px] font-bold text-slate-500 mt-0.5">HP ${pct}% · 약점 ${wk.e} ${wk.n}</span>`);
    }
    function renderFridayCard() {
      const box = document.getElementById('fridayCard'); if (!box || friSpin) return;
      const md = friMode(); box.dataset.mode = md ? md.k : '';
      if (!md) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const c = friCfg(), t = today(), set = `<span role="button" tabindex="0" onclick="friSettings()" class="cursor-pointer text-[11px] font-bold text-slate-500">⚙️ 퇴근 ${c.end}</span>`;
      if (md.k === 'count') {
        const left = md.end - md.m, st = Math.min(540, md.end - 60), pct = Math.max(0, Math.min(100, Math.round((md.m - st) / (md.end - st) * 100)));
        box.innerHTML = head('🎉 불금 카운트다운', './boss.html') + `<div class="flex items-end justify-between gap-2"><p class="text-sm font-extrabold text-slate-800">불금까지 <span class="text-2xl font-black text-rose-600 num">${left >= 60 ? `${Math.floor(left / 60)}시간 ` : ''}${left % 60}분</span></p>${set}</div>
          <div class="mt-2 h-3 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full" style="width:${pct}%;background:linear-gradient(90deg,#f59e0b,#ef4444,#ec4899)"></div></div>
          <p class="mt-1 text-[11px] font-bold text-slate-500">${pct >= 90 ? '🏃 거의 다 왔어요! 짐 챙기기' : pct >= 60 ? '☕ 조금만 더 힘내요' : '💪 이번 주 마지막 오후'} · ${pct}%</p>` + (window.DDFri ? (() => { const B = DDFri.boss(); return `<a href="./boss.html" class="mt-2 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2"><span class="text-2xl">${B.b[0]}</span><span class="flex-1 min-w-0 text-xs font-extrabold text-violet-800">${esc(DDFri.bossName(B.b))} HP ${Math.round(B.left / B.hp * 100)}% 남음<span class="block text-[11px] font-bold text-slate-500">퇴근하면 최종 일격! 그 전까지 기록으로 깎아 두기</span></span></a>`; })() : '');
        return;
      }
      const seenK = 'friday_confetti_v1'; if (localStorage.getItem(seenK) !== t) { localStorage.setItem(seenK, t); setTimeout(friConfetti, 300); }
      const pick = c.dinner[t], lastD = Object.keys(c.dinner).filter(d => d < t).sort().pop(), FR = window.DDFri;
      let ev = '';
      if (FR) { const R = FR.collect(), B = FR.boss(null, R), T = FR.tickets(null, R), btn = (href, e, l, s2, hot) => `<a href="${href}" class="rounded-xl ${hot ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-800'} px-2 py-2.5 text-center"><span class="block text-2xl leading-none">${e}</span><span class="block text-xs font-black mt-1">${l}</span><span class="block text-[10px] font-bold ${hot ? 'text-white/85' : 'text-slate-500'} truncate">${s2}</span></a>`;
        ev = `<div class="mt-2 grid grid-cols-3 gap-1.5">${btn('./boss.html', B.res === 'win' ? '🏆' : B.res === 'flee' ? '💨' : B.b[0], B.res ? '보스전' : '최종 일격!', B.res === 'win' ? '처치 성공' : B.res === 'flee' ? '도망침' : `HP ${B.left}/${B.hp}`, !B.res)}${btn('./wrapped.html?play=1', '🎞️', '위클리 랩드', `기록 ${R.n}개`, false)}${btn('./gacha.html', '🎰', '금요 가챠', `🎟️ ${T.left}장`, T.left > 0 && !!B.res)}</div>`; }
      box.innerHTML = head('🥳 불금이에요!', './boss.html') + `<p class="text-sm font-extrabold text-slate-800">이번 주도 수고했어요 👏</p>${ev}
        <div class="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2"><span class="text-xs font-extrabold text-amber-700 shrink-0">🍽️ 불금 저녁</span><span id="friPick" class="flex-1 min-w-0 truncate text-sm font-black text-slate-900">${pick ? esc(pick) : lastD ? `<span class="text-xs font-bold text-slate-500">지난 금요일엔 ${esc(c.dinner[lastD])}</span>` : ''}</span><span role="button" tabindex="0" onclick="friRoll()" class="cursor-pointer shrink-0 px-3 py-1.5 rounded-full bg-amber-600 text-white text-xs font-extrabold">${pick ? '🎰 다시' : '🎰 뽑기'}</span></div>
        <div class="mt-2 flex justify-end">${set}</div>`;
    }
    function friRoll() {
      if (friSpin) return; const el = document.getElementById('friPick'); if (!el) return;
      const c = friCfg(), t = today(), lastD = Object.keys(c.dinner).filter(d => d < t).sort().pop(), last = lastD && c.dinner[lastD];
      const fav = (((load('argon_places_v1', {}) || {}).items) || []).filter(p => p.again && !/카페|디저트|놀러|여행/.test(p.cat || '')).map(p => '📍 ' + p.name);
      const opts = [...FRI_DINNER, ...fav].filter(x => x !== last && x !== c.dinner[t]), fin = opts[Math.floor(Math.random() * opts.length)];
      friSpin = true; let i = 0; const N = 14;
      const step = () => { el.textContent = i < N ? opts[Math.floor(Math.random() * opts.length)] : fin; if (i++ < N) setTimeout(step, 50 + i * 12); else { friSpin = false; const s = friCfg(); s.dinner[t] = fin; const ks = Object.keys(s.dinner).sort(); while (ks.length > 30) delete s.dinner[ks.shift()]; save(FRI_KEY, s); renderFridayCard(); } };
      step();
    }
    function friSettings() {
      const c = friCfg(), times = []; for (let m = 15 * 60; m <= 21 * 60; m += 30) times.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
      editSheet({ title: '🎉 불금 모드', fields: [{ k: 'end', label: '금요일 퇴근 시간', type: 'select', value: c.end, options: times.map(x => [x, x]) }, { k: 'off', label: '오늘 화면 불금 카드', type: 'select', value: c.off ? '1' : '', options: [['', '보이기'], ['1', '끄기']] }],
        onSave: v => { const s = friCfg(); s.end = v.end; s.off = !!v.off; save(FRI_KEY, s); renderFridayCard(); } });
    }
    // 주말 뭐하지: 금요일 17시~ / 주말엔 그날 계획이 있거나 토요일 오전
    function renderWeekendCard() {
      const box = document.getElementById('weekendCard'), n = new Date(), dw = n.getDay(), h = n.getHours(), t = ymd(n);
      const plans = (((load('argon_weekend_v1', {}) || {}).plans) || []).filter(p => !p.done);
      let title = '', items = [];
      if (dw === 5 && h >= 17) { const sat = new Date(n); sat.setDate(n.getDate() + 1); const sun = new Date(n); sun.setDate(n.getDate() + 2); items = plans.filter(p => p.date === ymd(sat) || p.date === ymd(sun)); title = '🧺 주말 뭐하지?'; }
      else if (dw === 6 || dw === 0) { items = plans.filter(p => p.date === t); if (items.length) title = '🧺 오늘 주말 계획'; else if (dw === 6 && h < 12) title = '🗺️ 오늘 뭐하고 놀까?'; }
      if (!title) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(title, './weekend.html', '추천 보기') + (items.length ? items.slice(0, 4).map(p => `<a href="./weekend.html" class="block py-0.5 text-sm font-bold text-slate-800">✅ ${esc(p.t)} <span class="text-[11px] text-slate-500">${'일월화수목금토'[new Date(p.date + 'T00:00').getDay()]}${p.memo ? ` · ${esc(p.memo)}` : ''}</span></a>`).join('') : '<a href="./weekend.html" class="block text-sm font-bold text-slate-700">날씨 보고 할 거리 3개 골라 줄게요 →</a>');
    }
    // 가족 빙고: 매달 1~3일(새 판) · 마지막 3일(남은 칸 있을 때)
    function renderBingoCard() {
      const box = document.getElementById('bingoCard'), n = new Date(), m = ymd(n).slice(0, 7), d = n.getDate(), last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      const b = (((load('argon_bingo_v1', {}) || {}).boards) || {})[m];
      const start = d <= 3 && (!b || !b.cells.some(c => c.done)), end = d > last - 3 && b && b.cells.some(c => !c.done);
      if (!start && !end) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const left = b ? b.cells.filter(c => !c.done) : [];
      box.innerHTML = head(start ? `🎯 ${n.getMonth() + 1}월 가족 빙고 시작!` : `🎲 빙고 ${left.length}칸 남았어요`, './bingo.html', '빙고판') + (start ? '<a href="./bingo.html" class="block text-sm font-bold text-slate-700">이번 달 빙고판이 나왔어요. 같이 하나씩 채워 봐요 →</a>' : `<a href="./bingo.html" class="block text-sm font-bold text-slate-700">${left.slice(0, 3).map(c => esc(c.t)).join(' · ')}${left.length > 3 ? ' …' : ''}</a><p class="text-[11px] font-bold text-slate-500 mt-0.5">이번 달 ${last - d + 1}일 남았어요</p>`);
    }
    // 든든이: 자랐을 때 · 이틀 넘게 기록 없을 때 · 저녁 8시 넘어 오늘 기록 없을 때
    function renderPetCard() {
      const box = document.getElementById('petCard'); if (!window.DDActivity) { box.classList.add('hidden'); return; }
      const A = DDActivity, ev = A.events(), st = load('argon_pet_v1', {}) || {}, wx = st.mode === 'wuxia', name = wx ? (st.wname || '무명소협') : (st.name || '든든이'), SG = wx ? A.WSTAGES : A.STAGES;
      const xp = A.xp(ev) + Object.keys(st.snacks || {}).length, s = A.stage(xp), seen = Number(localStorage.getItem('pet_seen_stage') ?? -1), t = ymd(new Date());
      const last = ev.length ? ev[ev.length - 1] : null, idle = last ? Math.floor((new Date(new Date().toDateString()) - new Date(new Date(last.t).toDateString())) / 864e5) : 99;
      const jj = w => (String(w).charCodeAt(String(w).length - 1) - 0xAC00) % 28, ga = jj(name) ? '이' : '가', ro = w => [0, 8].includes(jj(w)) ? '로' : '으로';
      let msg = '';
      if (seen >= 0 && s > seen) msg = wx ? `🎉 ${esc(name)}${ga} ${SG[s][1]} ${SG[s][2]} 경지에 올랐소! 보러 가기 →` : `🎉 ${esc(name)}${ga} ${SG[s][1]} ${SG[s][2]}${ro(SG[s][2])} 자랐어요! 보러 가기 →`;
      else if (ev.length && idle >= 2) msg = wx ? `😵‍💫 ${idle}일째 수련을 쉬었소… 주화입마 직전! 기록 하나만 남겨 주시오` : `🥺 ${esc(name)}${ga} ${idle}일째 기다리고 있어요… 기록 하나만 남겨 줘요`;
      else if (ev.length && new Date().getHours() >= 20 && !ev.some(e => e.d === t)) msg = wx ? `📜 ${esc(name)}, 오늘 수련 기록이 아직 없소` : `🍚 ${esc(name)}${ga} 배고파요. 오늘 기록이 아직 없어요`;
      if (!msg) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = card1(wx ? '🥋 무공 수련' : '🐣 든든이', './pet.html', wx ? '🥋' : SG[s][1], `<span class="block text-sm font-bold text-slate-800">${msg.replace(/\s*(보러 가기\s*)?→\s*$/, '')}</span>`);
    }
    // 주간 신문: 일요일 18시~
    function renderNewsCard() {
      const box = document.getElementById('newsCard'), n = new Date();
      if (!(n.getDay() === 0 && n.getHours() >= 18)) { box.classList.add('hidden'); return; }
      const st = load('argon_news_v1', {}) || {}, kn = (((load('argon_kid_v1', {}) || {}).kids || [])[0] || {}).name, fam = st.title || (kn ? `${kn}네` : '우리 집');
      box.classList.remove('hidden');
      box.innerHTML = card1('🗞️ 우리 집 주간 신문', './news.html', '', `<span class="block text-sm font-extrabold text-slate-900">${esc(fam)} 일보 이번 주 호 나왔어요!</span><span class="block text-[11px] font-bold text-slate-500">한 주 기록으로 만든 신문 1면</span>`);
    }
    function renderRoutineCard() {
      const box = document.getElementById('routineCard'), r = load('argon_routine_v1', null), n = new Date(), p = r && r.showToday !== false && (r.plans || []).find(x => (x.days || []).includes(n.getDay()));
      const N = p ? p.slots.length : 288, st = 1440 / N, i = Math.floor((n.getHours() * 60 + n.getMinutes()) / st), a = p ? p.slots[i] : -1;
      if (!p || a < 0) { box.classList.add('hidden'); return; }
      let s = i, e = i; while (p.slots[(s - 1 + N) % N] === a && s > i - N + 1) s--; while (p.slots[(e + 1) % N] === a && e < i + N - 1) e++;
      const tm = k => { const m = ((k % N) + N) % N * st; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }, act = p.acts[a], nx = p.acts[p.slots[(e + 1) % N]];
      box.classList.remove('hidden');
      box.innerHTML = card1('🗓️ 하루 일과', './routine.html', act.emo, `<span class="block text-[11px] font-extrabold text-amber-700">${esc(p.name)} · 지금은</span><span class="block text-base font-extrabold text-slate-900">${esc(act.t)} 시간 <span class="text-xs font-bold text-slate-500">~${tm(e + 1)}</span></span>${nx && nx !== act ? `<span class="block text-[11px] font-bold text-slate-500">다음: ${nx.emo} ${esc(nx.t)}</span>` : ''}`);
    }
    // ---------- 📅 시장 이벤트: 오늘(한국 시간) 있는 경제 일정·내 종목 실적, 저녁엔 내일 새벽 것도 ----------
    function renderMkEvents() {
      const box = document.getElementById('mkev'), ME = window.MarketEvents; if (!ME) { box.classList.add('hidden'); return; }
      const now = new Date(), T = ymd(now), tm = new Date(now); tm.setDate(tm.getDate() + 1); const N = ymd(tm), eve = now.getHours() >= 17;
      const ok = e => e.date === T || (eve && e.date === N && e.time < '07:00');
      const xs = ME.macro(T, 2).filter(ok).map(e => [e.date, e.time, e.ico, e.name + (e.big ? (e.k === 'kopex' ? ' (네 마녀의 날)' : ' (쿼드러플 위칭)') : '')]);
      let ev = null; try { ev = JSON.parse(localStorage.getItem('stock_events_v1')); } catch (e) {}
      ((ev || {}).us || []).filter(e => e.kdate && ok({ date: e.kdate, time: e.ktime || '' })).forEach(e => xs.push([e.kdate, e.ktime || '', '📣', `${e.name || e.sym} 실적 발표`]));
      if (!xs.length) { box.classList.add('hidden'); return; }
      xs.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
      const when = (d, t) => { const h = +String(t).slice(0, 2); return d === T ? (t ? (h < 7 ? `오늘 새벽 ${t}` : h >= 18 ? `오늘 밤 ${t}` : `오늘 ${t}`) : '오늘') : `내일 새벽 ${t}`; };
      box.classList.remove('hidden');
      box.innerHTML = head('📅 시장 이벤트', './stocks.html', '자세히') + xs.map(([d, t, i, n]) => `<a href="./stocks.html" class="flex items-center gap-2 py-1"><span class="text-lg">${i}</span><span class="flex-1 text-sm font-bold text-slate-800">${esc(n)}</span><span class="text-[11px] font-extrabold text-indigo-600 shrink-0">${when(d, t)}</span></a>`).join('');
    }

    // ---------- 🎒 어린이집: 오전엔 오늘, 15시 이후엔 내일 챙길 것 (다 챙기면 숨김) ----------
    function renderDaycare() {
      const box = document.getElementById('daycare'), st = load('argon_daycare_v1', null), h = new Date().getHours();
      if (!st || (!(st.items || []).length && !(st.weekly || []).length) || (h >= 12 && h < 15)) { box.classList.add('hidden'); return; }
      const d = new Date(); if (h >= 15) d.setDate(d.getDate() + 1); const k = ymd(d), wd = d.getDay();
      const xs = [...(st.items || []).filter(i => i.date === k).map(i => ({ id: i.id, x: i.text, done: i.done, src: 'i' })), ...(st.weekly || []).filter(w => (w.days || []).includes(wd)).map(w => ({ id: w.id, x: w.text, done: ((st.wdone || {})[k] || []).includes(w.id), src: 'w' }))];
      if (!xs.length || xs.every(x => x.done)) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(`🎒 ${h >= 15 ? '내일' : '오늘'} 어린이집`, './daycare.html', '알림장') + xs.map(x => `<div role="button" tabindex="0" onclick="dcTog('${x.src}', ${x.id}, '${k}')" class="cursor-pointer flex items-center gap-2 py-1"><span class="w-5 h-5 rounded-md border-2 flex items-center justify-center text-[11px] font-extrabold ${x.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300'}">${x.done ? '✓' : ''}</span><span class="text-sm font-bold ${x.done ? 'text-slate-500 line-through' : 'text-slate-800'}">${esc(x.x)}</span></div>`).join('');
    }
    function dcTog(src, id, k) { const st = load('argon_daycare_v1', null); if (!st) return; if (src === 'i') { const i = (st.items || []).find(x => x.id === id); if (i) i.done = !i.done; } else { st.wdone = st.wdone || {}; const a = st.wdone[k] || []; st.wdone[k] = a.includes(id) ? a.filter(x => x !== id) : [...a, id]; } save('argon_daycare_v1', st); renderDaycare(); }
    // ---------- 🧾 구독: 오늘·내일 결제, 무료체험 오늘·내일 끝 ----------
    function subNext(i) { if (!i.next) return null; const t = new Date(new Date().toDateString()); let d = new Date(+i.next.slice(0, 4), +i.next.slice(5, 7) - 1, +i.next.slice(8)), n = 0; while (d < t && n++ < 60) { if (i.cyc === 'y') d.setFullYear(d.getFullYear() + 1); else { d = new Date(d.getFullYear(), d.getMonth() + 1, 1); d.setDate(Math.min(i.day || 1, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } } return ymd(d); }
    function renderSubs() {
      const box = document.getElementById('subs'), items = ((load('argon_subs_v1', {}) || {}).items || []).filter(i => !i.off), t0 = new Date(new Date().toDateString());
      const dd = s => Math.round((new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) - t0) / 864e5);
      const rows = [...items.filter(i => i.amt > 0).map(i => [i, subNext(i)]).filter(([, n]) => n && dd(n) <= 1).map(([i, n]) => `<a href="./subs.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800">${esc(i.emoji || '🧾')} ${dd(n) ? '내일' : '오늘'} ${esc(i.name)} 결제</span><span class="text-sm font-extrabold num text-slate-900">${Number(i.amt || 0).toLocaleString()}원</span></a>`),
        ...items.filter(i => i.trial && dd(i.trial) >= 0 && dd(i.trial) <= 1).map(i => `<a href="./subs.html" class="block py-1 text-sm font-extrabold text-amber-600">⏳ ${esc(i.name)} 무료체험 ${dd(i.trial) ? '내일' : '오늘'} 끝 — 안 쓰면 해지!</a>`)];
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); box.innerHTML = head('🔁 구독', './subs.html', '전체') + rows.join('');
    }
    // ---------- 🔧 교체 주기: 바꿀 때 됐거나 지난 것 ----------
    function renderSupplies() {
      const box = document.getElementById('supplies'), st = load('argon_supplies_v1', null), t0 = new Date(new Date().toDateString());
      const late = ((st || {}).items || []).map(i => { const d = new Date(+i.last.slice(0, 4), +i.last.slice(5, 7) - 1, +i.last.slice(8) + i.cycle); return [i, Math.round((d - t0) / 864e5)]; }).filter(([, k]) => k <= 0).sort((a, b) => a[1] - b[1]);
      if (!late.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🔧 바꿀 때 됐어요', './supplies.html', '전체') + late.slice(0, 4).map(([i, k]) => `<div class="flex items-center gap-2 py-1"><span class="text-xl">${esc(i.emoji)}</span><span class="flex-1 min-w-0"><span class="block text-sm font-extrabold text-slate-800 truncate">${esc(i.name)}</span><span class="block text-[11px] font-bold ${k < 0 ? 'text-rose-500' : 'text-amber-600'}">${k < 0 ? `${-k}일 지났어요` : '오늘이에요'}</span></span><span role="button" tabindex="0" onclick="supDone(${i.id})" class="cursor-pointer shrink-0 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold">바꿨어요</span></div>`).join('') + (late.length > 4 ? `<p class="text-[11px] font-bold text-slate-500">외 ${late.length - 4}개</p>` : '');
    }
    function supDone(id) { const st = load('argon_supplies_v1', null); if (!st) return; const i = st.items.find(x => x.id === id); if (!i) return; (i.hist = i.hist || []).push(i.last); i.hist = i.hist.slice(-12); i.last = ymd(new Date()); save('argon_supplies_v1', st); renderSupplies(); }
    // ---------- 📦 보증서: 보증 만료 14일 안 ----------
    function renderWarranty() {
      const box = document.getElementById('warranty'), t0 = new Date(new Date().toDateString());
      const xs = (((load('argon_warranty_v1', {}) || {}).items) || []).filter(i => i.months).map(i => { const e = new Date(+i.date.slice(0, 4), +i.date.slice(5, 7) - 1 + +i.months, +i.date.slice(8) - 1); return [i, Math.round((e - t0) / 864e5)]; }).filter(([, k]) => k >= 0 && k <= 14).sort((a, b) => a[1] - b[1]);
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🔖 보증 곧 끝나요', './warranty.html', '보증서') + xs.map(([i, k]) => `<a href="./warranty.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}</span><span class="text-sm font-extrabold ${k <= 3 ? 'text-rose-500' : 'text-amber-600'} shrink-0">${k ? `D-${k}` : '오늘까지'}</span></a>`).join('') + '<p class="text-[11px] font-bold text-slate-500 mt-1">고장 난 곳 있으면 보증 끝나기 전에 AS 받아요</p>';
    }

    // ---------- 🚉 출퇴근 정복기: 써 본 적 있을 때·평일 6~11시 출근 도장 / 17~23시 퇴근 도장 (한 번 눌러 바로 찍기) ----------
    function renderConquerCard() {
      const box = document.getElementById('conquerCard'), c = load('argon_conquer_v1', null), h = new Date().getHours(), t = today();
      const work = window.ArgonTT ? ArgonTT.dayType() === '1' : ![0, 6].includes(new Date().getDay());
      if (!c || !(c.logs || []).length || !work) { box.classList.add('hidden'); return; }
      const k = h >= 6 && h < 11 ? 'go' : h >= 17 && h < 23 ? 'back' : null;
      if (!k || c.logs.some(l => l.d === t && l.k === k)) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🚉 출퇴근 정복기', './conquer.html', '기록') + `<span role="button" tabindex="0" onclick="conquerStamp('${k}')" class="cursor-pointer block text-center py-3 rounded-xl ${k === 'go' ? 'bg-amber-600' : 'bg-indigo-600'} text-white text-base font-extrabold">${k === 'go' ? '🌅 출근 도장 찍기' : '🌙 퇴근 도장 찍기'}</span><p class="text-[11px] font-bold text-slate-500 mt-1 text-center">지금까지 ${c.logs.length}번 · 눌러서 바로 쾅!</p>`;
    }
    function conquerStamp(k) { const c = load('argon_conquer_v1', null) || { logs: [] }, d = new Date(); c.logs = c.logs || []; if (!c.logs.some(l => l.d === today() && l.k === k)) c.logs.push({ id: Date.now(), d: today(), k, t: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }); save('argon_conquer_v1', c); renderConquerCard(); }
    // ---------- 💻 개발 퀴즈: 한 번이라도 풀어 봤고 오늘 3문제를 아직 다 안 풀었을 때 ----------
    function renderDevqCard() {
      const box = document.getElementById('devqCard'), q = load('argon_devquiz_v1', null), t = today(), h = new Date().getHours();
      if (isCommute()) { box.classList.add('hidden'); return; }   // 출퇴근 시간엔 '🚇 가는 길에' 카드에 같이
      if (!q || !Object.keys(q.cards || {}).length || h < 6 || h >= 23) { box.classList.add('hidden'); return; }
      const d = (q.days || {})[t], solved = d ? Object.keys(d.res || {}).length : 0;
      if (d && d.ids.length && solved >= d.ids.length) { box.classList.add('hidden'); return; }
      const due = Object.values(q.cards).filter(c => c.due && c.due <= t).length;
      box.classList.remove('hidden');
      box.innerHTML = head('💻 오늘의 개발 퀴즈', './devquiz.html', '풀기') + `<a href="./devquiz.html" class="block text-sm font-bold text-slate-800">${solved ? `${solved}문제 풀었어요 · 마저 풀기 →` : '3문제 풀고 가요 →'}${due ? ` <span class="text-[11px] text-amber-700">🔁 다시 볼 문제 ${due}개</span>` : ''}</a>`;
    }
    // ---------- 🏅 우리 집 시상식: 12/15~1/10, 그해 시상식을 아직 안 열어 봤을 때 ----------
    function renderAwardsCard() {
      const box = document.getElementById('awardsCard'), d = new Date(), m = d.getMonth() + 1, day = d.getDate();
      const on = (m === 12 && day >= 15) || (m === 1 && day <= 10), Y = m === 1 ? d.getFullYear() - 1 : d.getFullYear(), a = load('argon_awards_v1', {}) || {};
      if (!on || (a[Y] && a[Y].opened)) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head(`🏅 ${Y} 우리 집 시상식`, './awards.html', '열기') + '<a href="./awards.html" class="block text-sm font-bold text-slate-800">올해의 어록상·맛집상·연재상… 후보가 기다려요. 가족이랑 시상식 열어 봐요 🏆</a>';
    }
    // ---------- 🏆 업적: 새로 딴(아직 업적 화면에서 안 본) 배지가 있을 때만 ----------
    function renderBadgeCard() {
      const box = document.getElementById('badgeCard'); if (!window.DDBadges) return;
      let R; try { R = DDBadges.check(); } catch (e) { return; }
      const xs = R.unseen.slice(0, 4); if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🏆 새 배지를 땄어요!', './badges.html', '업적') + `<div class="flex flex-wrap gap-1.5">${xs.map(b => `<a href="./badges.html" class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">${b.icon} ${b.name} ${b.goal}${b.unit}</a>`).join('')}${R.unseen.length > 4 ? `<span class="text-xs font-bold text-slate-500 self-center">+${R.unseen.length - 4}</span>` : ''}</div>`;
    }
    // ---------- 🏦 예적금: 만기 7일 안·지났는데 안 받음 / 🎯 포인트: 소멸 14일 안 / 👶 육아 지원금: 신청 마감 14일 안·오늘 들어오는 날 ----------
    const ddOf = s => Math.round((new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - new Date(new Date().toDateString())) / 864e5);
    const ddTxt = k => k < 0 ? `${-k}일 지남` : k === 0 ? '오늘' : `D-${k}`;
    // ---------- 🚇 출퇴근 모드: 평일(공휴일·연차 X) 6:30~9:30·17:30~20:00 — 연재 이어 읽기·듣기, 개발 퀴즈, 여행 외국어를 한 카드로 ----------
    function isCommute() { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return !!(window.ArgonTT && ArgonTT.dayType() === '1' && !leaveToday() && ((m >= 390 && m < 570) || (m >= 1050 && m < 1200))); }
    function renderCommuteCard() {
      const box = document.getElementById('commuteCard'); if (!isCommute()) { box.classList.add('hidden'); return; }
      if (!window.__serialLoaded) { renderSerialCard(); }   // 작품 파일을 불러오면 다시 그림
      const rows = [], sst = load('argon_serial_v1', {}) || {}, reads = sst.reads || { myeon: sst.read || {} };
      if (window.__serialLoaded) {
        // 읽던 작품 중 안 읽은 다음 화 (최근에 올라온 것 먼저), 없으면 새 화
        const cand = []; Object.values(window.SERIALS || {}).forEach(S => { const r = reads[S.id] || {}, read = Object.keys(r).length; const nx = S.eps.find(e => !r[e.n]); if (nx && (read || (Date.now() - new Date(nx.d + 'T00:00')) / 864e5 <= 3)) cand.push([S, nx, read]); });
        cand.sort((a, b) => (b[2] > 0) - (a[2] > 0) || b[1].d.localeCompare(a[1].d));
        cand.slice(0, 2).forEach(([S, e]) => rows.push(`<a href="./serial.html#s=${S.id}&ep=${e.n}" class="flex items-center gap-2 py-1"><span class="text-xl">${S.cover || '📖'}</span><span class="flex-1 min-w-0"><span class="block text-sm font-extrabold text-slate-800 truncate">「${esc(S.title)}」 ${e.n}화</span><span class="block text-[11px] font-bold text-slate-500 truncate">${esc(e.t)} · 🎧 리더 위 '듣기'로 귀로도</span></span><span class="text-xs font-extrabold text-amber-700 shrink-0">읽기 →</span></a>`));
      }
      const q = load('argon_devquiz_v1', null), d = q && (q.days || {})[today()], solved = d ? Object.keys(d.res || {}).length : 0;
      if (q && Object.keys(q.cards || {}).length && !(d && d.ids.length && solved >= d.ids.length)) rows.push(`<a href="./devquiz.html" class="flex items-center gap-2 py-1"><span class="text-xl">💻</span><span class="flex-1 text-sm font-extrabold text-slate-800">개발 퀴즈 ${solved ? '마저 풀기' : '3문제'}</span><span class="text-xs font-extrabold text-indigo-600">풀기 →</span></a>`);
      rows.push(`<a href="./english.html" class="flex items-center gap-2 py-1"><span class="text-xl">🗣️</span><span class="flex-1 text-sm font-extrabold text-slate-800">여행 외국어 한 문장 듣기</span><span class="text-xs font-extrabold text-indigo-600">→</span></a>`);
      box.classList.remove('hidden');
      box.innerHTML = head(new Date().getHours() < 12 ? '🚇 출근길에' : '🚇 퇴근길에', '', '') + rows.join('');
    }
    // ---------- 🌿 마음 돌봄: 정해 둔 걱정 시간(30분)·주차한 걱정 있을 때 / 오늘 기분 😔이하·기운 3 이하이고 아직 충전 안 했을 때 ----------
    function renderMindCard() {
      const box = document.getElementById('mindCard'), m = load('argon_mind_v1', null), t = today(), n = new Date(), nm = n.getHours() * 60 + n.getMinutes();
      if (!m) { box.classList.add('hidden'); return; }
      const rows = [], park = (m.worries || []).filter(w => w.status === 'park'), [wh, wmm] = String((m.cfg || {}).worryAt || '21:00').split(':').map(Number), w0 = wh * 60 + wmm;
      if (park.length && nm >= w0 && nm < w0 + 30) rows.push(`<a href="./mind.html#hard" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800">🅿️ 걱정 시간이에요 — 주차한 걱정 ${park.length}개</span><span class="text-xs font-extrabold text-indigo-600">보기 →</span></a>`);
      const md = (((load('argon_mood_v1', {}) || {}).days) || {})[t], ck = (m.checks || {})[t], low = (md && md.s <= 2) || (ck && ck.e <= 3);
      if (low && !((m.charge || {}).log || []).some(l => l.d === t)) rows.push(`<a href="./mind.html#me" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800">🔋 기운 없는 날이에요 — 충전 하나만 해 볼까요?</span><span class="text-xs font-extrabold text-indigo-600">고르기 →</span></a>`);
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); box.innerHTML = head('🌿 마음 돌봄', './mind.html', '열기') + rows.join('');
    }
    // ---------- 🌙 하루 마감: 20시~새벽 4시, 오늘 마감 안 했을 때 (wrapup.html) ----------
    function renderWrapCard() {
      const box = document.getElementById('wrapCard'), n = new Date(), h = n.getHours(); if (h >= 4 && h < 20) { box.classList.add('hidden'); return; }
      const d = new Date(n); if (h < 4) d.setDate(d.getDate() - 1); const t = ymd(d), w = ((load('argon_wrapup_v1', {}) || {}).days || {})[t] || {};
      if (w.done) { box.classList.add('hidden'); return; }
      const done = [!!((load('argon_mood_v1', {}) || {}).days || {})[t], ((load('argon_diary_v1', {}) || {}).entries || []).some(x => x.date === t), !!(load('photoday_index_v1', {}) || {})[t] || !!w.noPhoto, (load('argon_tx_v3', []) || []).some(x => x.date === t) || !!w.noSpend, !!w.plan].filter(Boolean).length;
      box.classList.remove('hidden');
      box.innerHTML = card1('🌙 하루 마감', './wrapup.html', '', `<span class="block text-sm font-extrabold text-slate-900">하루 마감 3분 · ${done}/5</span><span class="block text-[11px] font-bold text-slate-500">기분 · 한 줄 · 사진 · 가계부 · 내일</span>`);
    }
    // ---------- 🍂 계절: 절기 당일 · 어드벤트(12/1~24 오늘 칸) · 계절 준비(계절 시작 3주, 남은 것) · 버킷리스트(주말 오전, 남은 것) ----------
    function renderSeasonCard() {
      const box = document.getElementById('seasonCard'); if (!window.DDSeason) return box.classList.add('hidden');
      const S = DDSeason, t = today(), n = new Date(), m = n.getMonth() + 1, d = n.getDate(), se = S.seasonOf(t), rows = [], R = (href, l, r) => rows.push(`<a href="${href}" class="flex items-center gap-2 py-1"><span class="flex-1 min-w-0 text-sm font-bold text-slate-800">${l}</span><span class="text-xs font-extrabold text-indigo-600 shrink-0">${menuName(href) || r} →</span></a>`);
      if (m === 12 && d <= 24) { const a = ((load('argon_advent_v1', {}) || {})[n.getFullYear()] || {}); if (!(a.open || {})[d]) R('./advent.html', `🧦 어드벤트 ${d}일 칸이 기다려요`, '열기'); else if (!(a.done || {})[d]) R('./advent.html', `🧦 오늘 ${d}일 미션 했나요?`, '보기'); }
      const since = Math.round((new Date(t + 'T12:00') - new Date(se.start + 'T12:00')) / 864e5);
      if (since < 21) { const p = load('argon_seasonprep_v1', {}) || {}, done = Object.keys((p.done || {})[se.key] || {}).length, PREN = { winter: 10, spring: 8, summer: 8, autumn: 8 }[se.id] - (p.hidden || []).filter(h => h[0] === { winter: 'w', spring: 'p', summer: 's', autumn: 'a' }[se.id]).length + (p.custom || []).filter(c => c.s === se.id).length;
        if (done < PREN) R('./seasonprep.html', `🧤 ${se.name} 준비 ${done}/${PREN}`, '챙기기'); }
      const dw = n.getDay(); if ((dw === 6 || dw === 0) && n.getHours() < 13) { const b = ((load('argon_bucket_v1', {}) || {}).items || []).filter(x => x.s === se.key && !x.done); if (b.length) { const x = b[(n.getDate() + dw) % b.length]; R('./bucket.html', `⛄ 이번 주말엔? ${esc(x.t)}`, '버킷'); } }
      if (!rows.length) return box.classList.add('hidden');
      box.classList.remove('hidden'); box.innerHTML = head(`${se.emoji} ${se.name}`, './seasons.html', '계절') + rows.join('');
    }
    // ---------- 🌏 오늘의 절기: 절기 당일에만, 브리핑 탭 날씨 아래 (사용자 요청 2026-12-07) ----------
    function renderTermCard() {
      const box = document.getElementById('termCard'), S = window.DDSeason, t = today();
      const term = S && S.termOn(t); if (!term) return box.classList.add('hidden');
      const m = +t.slice(5, 7), se = S.seasonOf(t), nx = S.termNow(t), next = nx && nx.next;
      const dn = next ? Math.round((new Date(next[1] + 'T12:00') - new Date(t + 'T12:00')) / 864e5) : 0;
      const foods = (S.FOOD[m] || []).slice(0, 3);
      box.classList.remove('hidden');
      box.innerHTML = head('🌏 오늘의 절기', './seasons.html')
        + `<a href="./seasons.html" class="term-hero term-${se.id} block rounded-2xl px-4 py-3 mt-1"><div class="flex items-center gap-3"><span class="text-5xl leading-none">${se.emoji}</span><div class="min-w-0"><p class="text-[11px] font-extrabold term-sub">오늘은 24절기</p><p class="term-name">${esc(term)}</p></div></div><p class="text-sm font-bold term-txt leading-relaxed mt-2">${esc(S.INFO[term] || '')}</p></a>`
        + ((S.DO || {})[term] ? `<p class="text-sm font-bold text-slate-800 mt-2.5">✅ 오늘 해 볼 것 · ${esc(S.DO[term])}</p>` : '')
        + (foods.length ? `<div class="flex flex-wrap items-center gap-1.5 mt-2"><span class="text-[11px] font-extrabold text-slate-500">이맘때 제철</span>${foods.map(f => `<a href="./recipes.html?q=${encodeURIComponent(f)}" class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-extrabold">${esc(f)}</a>`).join('')}</div>` : '')
        + (next ? `<p class="text-[11px] font-bold text-slate-500 mt-2">다음 절기 ${esc(next[0])} · ${+next[1].slice(5, 7)}월 ${+next[1].slice(8)}일 (${dn}일 뒤)</p>` : '');
    }
    // ---------- 🧭 주말 탐험: 토·일 8~14시, 동네 도감의 가 보고 싶은 곳·오래 안 간 곳 / 지하철역 뽑기에 나온 역 (사용자 요청 2026-12-07) ----------
    function renderExploreCard() {
      const box = document.getElementById('exploreCard'), now = new Date(), h = now.getHours(), wd = now.getDay();
      if (!((wd === 0 || wd === 6) && h >= 8 && h < 14)) return box.classList.add('hidden');
      const hood = ((load('argon_hood_v1', {}) || {}).spots || []), sta = load('argon_stations_v1', {}) || {}, t = today(), lines = [];
      const last = s => (s.visits || []).reduce((a, v) => v.d > a ? v.d : a, '');
      const wish = hood.filter(s => !(s.visits || []).length), old = hood.filter(s => (s.visits || []).length && last(s) <= ymd(new Date(Date.now() - 30 * 864e5))).sort((a, b) => last(a).localeCompare(last(b)));
      const seed = +t.replace(/-/g, '') % 97;
      if (wish.length) { const s = wish[seed % wish.length]; lines.push(`🔍 가 보고 싶던 곳: <b>${esc(s.name)}</b>`); }
      else if (old.length) { const s = old[0]; lines.push(`🏘️ 오래 못 간 곳: <b>${esc(s.name)}</b> <span class="text-[11px] text-slate-500">(${Math.round((Date.now() - new Date(last(s) + 'T12:00')) / 864e5)}일 전)</span>`); }
      const pk = sta.pick, it = pk && (sta.items || []).find(x => x.name === pk.name), done = it && (it.visits || []).some(v => v.d >= pk.d);
      if (pk && !done) lines.push(`🚏 뽑아 둔 역: <b>${esc(pk.name === '서울' ? '서울역' : pk.name + '역')}</b>`);
      if (!lines.length) return box.classList.add('hidden');
      box.classList.remove('hidden');
      box.innerHTML = card1('🧭 주말 탐험', './hood.html', '', `<span class="block text-sm font-bold text-slate-800 leading-relaxed">${lines.join('<br>')}</span>`, wish.length || old.length ? './hood.html' : './stations.html');
    }
    // ---------- 🧭 트렌드 나침반: 달 마지막 3일, 고른 키워드 중 이번 달 체크 안 한 게 있을 때 ----------
    function renderTrendCard() {
      const box = document.getElementById('trendCard'), n = new Date(), last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(), all = load('argon_trend_v1', {}) || {};
      const br = (window.DD_BRIEFS || [])[0];
      if (br && br.ym === today().slice(0, 7) && localStorage.getItem('trend_brief_seen_v1') !== br.ym) { box.classList.remove('hidden'); box.innerHTML = card1('🧭 트렌드 브리핑', './trend.html', '', `<span class="block text-sm font-extrabold text-slate-900">${+br.ym.slice(5)}월 트렌드 브리핑이 나왔어요</span><span class="block text-[11px] font-bold text-slate-500 truncate">${br.items.map(x => x.e + ' ' + x.t).slice(0, 2).map(esc).join(' · ')}</span>`, './trend.html#brief'); return; }
      const y = Object.keys(all).filter(k => /^\d{4}$/.test(k) && (all[k].picks || []).length).sort().pop(), m = y && all[y], ym = today().slice(0, 7);
      if (!m || n.getDate() < last - 2) return box.classList.add('hidden');
      const left = m.picks.filter(id => !((m.checks || {})[ym] || {})[id]); if (!left.length) return box.classList.add('hidden');
      box.classList.remove('hidden'); box.innerHTML = card1('🧭 트렌드 다짐', './trend.html', '', `<span class="block text-sm font-extrabold text-slate-900">이번 달 트렌드 다짐, 해봤나요?</span><span class="block text-[11px] font-bold text-slate-500 truncate">${left.map(id => esc((m.labels || {})[id] || id)).join(' · ')}</span>`);
    }
    // ---------- 🧾 연말정산: 12/15~31 챙길 것 남았을 때 · 1/15~25 간소화 자료 확인 안 했을 때 (tax-prep.js) ----------
    function renderTaxCard() {
      const box = document.getElementById('taxCard'), P = window.DDTaxPrep, n = new Date(), m = n.getMonth() + 1, d = n.getDate();
      if (!P) return box.classList.add('hidden');
      if (m === 12 && d >= 15) {
        const xs = P.left(P.year(), 'dec'); if (!xs.length) return box.classList.add('hidden');
        let adv = ''; try { const T = window.ArgonTax, s = T && T.loadSettings(); if (s && s.salary) { const a = T.analyze(s); adv = `<p class="text-xs text-slate-600 leading-relaxed mt-1">💳 ${esc(a.advice.text)}</p>`; } } catch (e) {}
        box.classList.remove('hidden');
        box.innerHTML = head(`🧾 연말정산 · 12월 31일까지 ${32 - d}일`, './tax.html', '챙길 것') + xs.slice(0, 3).map(i => `<a href="./tax.html" class="block text-sm font-bold text-slate-800 py-0.5 truncate">${i.e} ${esc(i.t)}</a>`).join('') + (xs.length > 3 ? `<p class="text-[11px] font-bold text-slate-500">외 ${xs.length - 3}개</p>` : '') + adv;
        return;
      }
      if (m === 1 && d >= 15 && d <= 25 && P.left(P.year(), 'jan').length) {
        box.classList.remove('hidden');
        box.innerHTML = card1('🧾 연말정산', './tax.html', '', `<span class="block text-sm font-extrabold text-slate-900">간소화 자료가 열렸어요</span><span class="block text-[11px] font-bold text-slate-500">빠진 영수증 없는지 보고 회사에 내기</span>`);
        return;
      }
      box.classList.add('hidden');
    }
    // ---------- 🧒 연말 인터뷰: 12/15~1/10, 올해 인터뷰 안 끝낸 아이가 있을 때 ----------
    function renderIvCard() {
      const box = document.getElementById('ivCard'), n = new Date(), m = n.getMonth() + 1, d = n.getDate();
      if (!((m === 12 && d >= 15) || (m === 1 && d <= 10))) return box.classList.add('hidden');
      const y = m === 1 ? n.getFullYear() - 1 : n.getFullYear(), ks = (load('argon_kid_v1', {}) || {}).kids || [], iv = load('argon_interview_v1', {}) || {}, Y = (iv.years || {})[y] || {};
      const left = (ks.length ? ks.map(k => [String(k.id), k.name]) : [['x', '아이']]).filter(([id]) => !(Y[id] || {}).d);
      if (!left.length) return box.classList.add('hidden');
      box.classList.remove('hidden');
      box.innerHTML = card1(`🧒 ${y} 연말 인터뷰`, './interview.html', '', `<span class="block text-sm font-extrabold text-slate-900">${esc(left.map(x => x[1]).join('·'))} 인터뷰 해 볼까요?</span><span class="block text-[11px] font-bold text-slate-500">해마다 같은 질문 12개 · 목소리도 같이</span>`);
    }
    // ---------- 🧩 만다라트: 12/26~1/7, 새해 계획표가 아직 없을 때 ----------
    function renderMandalCard() {
      const box = document.getElementById('mandalCard'), n = new Date(), m = n.getMonth() + 1, d = n.getDate();
      if (!((m === 12 && d >= 26) || (m === 1 && d <= 7))) return box.classList.add('hidden');
      const y = m === 12 ? n.getFullYear() + 1 : n.getFullYear(), bs = (load('argon_mandal_v1', {}) || {}).boards || [];
      if (bs.some(b => +b.year === y)) return box.classList.add('hidden');
      box.classList.remove('hidden');
      box.innerHTML = card1('🧩 새해 계획표', './mandal.html', '', `<span class="block text-sm font-extrabold text-slate-900">${y}년 만다라트 짜 볼까요?</span><span class="block text-[11px] font-bold text-slate-500">큰 목표 1 → 세부 목표 8 → 실천 64</span>`);
    }
    // ---------- 🀄 오늘의 운세: 사주에 '나'를 넣었고 끄지 않았을 때 (saju.js) ----------
    function renderSajuCard() {
      const box = document.getElementById('sajuCard'), sj = load('argon_saju_v1', {}) || {}, p = (sj.people || []).find(x => x.me) || (sj.people || [])[0];
      if (!window.DDSaju || !p || !p.p || sj.today === false) return box.classList.add('hidden');
      const r = DDSaju.daily(p, today()), st = n => '★'.repeat(n) + '☆'.repeat(5 - n);
      box.classList.remove('hidden');
      box.innerHTML = card1('🀄 오늘의 운세', './saju.html', '', `<span class="block text-sm font-extrabold text-amber-500">${st(r.st.all)}</span><span class="block text-xs font-bold text-slate-600 truncate">${esc(r.title)} · 💰${r.st.money} 💼${r.st.work} 💗${r.st.love} 🍀${r.st.health} · 🎨${esc(r.lucky.color)}</span>`);
    }
    // ---------- 📆 이번 주 챙길 것: 일요일 17시~·월요일 오전, 앞으로 7일 날짜 있는 것 (week.js) ----------
    function renderWeekCard() {
      const box = document.getElementById('weekCard'), n = new Date(), dw = n.getDay(), h = n.getHours();
      if (!window.DDWeek || !((dw === 0 && h >= 17) || (dw === 1 && h < 12))) { box.classList.add('hidden'); return; }
      // 일요일 저녁엔 내일(월)부터 7일
      const all = DDWeek.collect(8).filter(x => dw !== 0 || x.d > ymd(n)), xs = all.slice(0, 4);
      if (!all.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden'); const WK = '일월화수목금토';
      box.innerHTML = head(`📆 이번 주 챙길 것 ${all.length}개`, './week.html', '한 장으로') + xs.map(x => { const d = new Date(+x.d.slice(0, 4), +x.d.slice(5, 7) - 1, +x.d.slice(8)); return `<a href="${x.href}" class="flex items-center gap-2 py-1"><span class="text-[11px] font-extrabold text-indigo-600 w-12 shrink-0">${d.getMonth() + 1}/${d.getDate()}(${WK[d.getDay()]})</span><span class="text-sm font-bold text-slate-800 truncate">${esc(x.icon)} ${esc(x.text)}</span></a>`; }).join('') + (all.length > 4 ? `<a href="./week.html" class="block text-[11px] font-bold text-slate-500 mt-1">외 ${all.length - 4}개 더 보기 →</a>` : '');
    }
    function renderSavingsCard() {
      const box = document.getElementById('savingsCard'), endOf = i => { const d = new Date(+i.start.slice(0, 4), +i.start.slice(5, 7) - 1, +i.start.slice(8, 10)); d.setMonth(d.getMonth() + (i.months || 0)); return ymd(d); };
      const xs = (((load('argon_savings_v1', {}) || {}).items) || []).filter(i => !i.done && i.start && i.months).map(i => [i, ddOf(endOf(i))]).filter(([, k]) => k <= 7).sort((a, b) => a[1] - b[1]);
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🏦 예적금 만기', './savings.html', '예적금') + xs.map(([i, k]) => `<a href="./savings.html" class="flex justify-between py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}</span><span class="text-sm font-extrabold ${k <= 0 ? 'text-rose-500' : 'text-amber-600'} shrink-0">${ddTxt(k)}</span></a>`).join('') + '<p class="text-[11px] font-bold text-slate-500 mt-1">만기 돈을 어디로 옮길지 미리 금리 비교해 둬요</p>';
    }
    function renderPointsCard() {
      const box = document.getElementById('pointsCard');
      const xs = (((load('argon_points_v1', {}) || {}).items) || []).filter(i => i.exp && (i.bal || i.expAmt)).map(i => [i, ddOf(i.exp)]).filter(([, k]) => k >= 0 && k <= 14).sort((a, b) => a[1] - b[1]);
      if (!xs.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🪙 포인트 곧 사라져요', './points.html', '포인트') + xs.map(([i, k]) => `<a href="./points.html" class="flex justify-between gap-2 py-1"><span class="text-sm font-bold text-slate-800 truncate">${esc(i.name)}${i.expAmt ? ` <span class="text-xs text-rose-500">${Math.round(i.expAmt).toLocaleString('ko-KR')}${i.unit === '원' ? '원' : i.unit}</span>` : ''}</span><span class="text-sm font-extrabold ${k <= 3 ? 'text-rose-500' : 'text-amber-600'} shrink-0">${ddTxt(k)}</span></a>`).join('');
    }
    function renderBenefitCard() {
      const box = document.getElementById('benefitCard'), b = load('argon_benefits_v1', {}) || {}, items = b.items || [], recs = b.recs || [], t = ymd(new Date()), dnum = new Date().getDate();
      const todo = items.filter(i => i.status === 'todo' && i.to).map(i => [i, ddOf(i.to)]).filter(([, k]) => k >= 0 && k <= 14).sort((a, b) => a[1] - b[1]);
      const pay = items.filter(i => i.status === 'getting' && i.freq === 'month' && i.pay === dnum && !recs.some(r => r.item === i.id && r.d.startsWith(t.slice(0, 7))));
      if (!todo.length && !pay.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🍼 육아 지원금', './benefits.html', '지원금') + pay.map(i => `<a href="./benefits.html" class="flex justify-between gap-2 py-1"><span class="text-sm font-bold text-slate-800 truncate">💰 오늘 ${esc(i.name)} 들어오는 날</span>${i.amt ? `<span class="text-sm font-extrabold text-emerald-600 shrink-0">${Math.round(i.amt).toLocaleString('ko-KR')}원</span>` : ''}</a>`).join('')
        + todo.map(([i, k]) => `<a href="./benefits.html" class="flex justify-between gap-2 py-1"><span class="text-sm font-bold text-slate-800 truncate">📝 ${esc(i.name)} 신청 마감</span><span class="text-sm font-extrabold ${k <= 3 ? 'text-rose-500' : 'text-amber-600'} shrink-0">${ddTxt(k)}</span></a>`).join('');
    }
    // ---------- 🏖️ 연차: 오늘 휴가거나 7일 안 ----------
    const leaveUses = () => (load('argon_leave_v1', {}) || {}).uses || [];
    const leaveToday = () => leaveUses().some(u => u.date === ymd(new Date()) && (u.amt >= 1 || u.amt === 0));
    function renderLeave() {
      const box = document.getElementById('leave'), t0 = new Date(new Date().toDateString()), us = leaveUses().filter(u => u.date >= ymd(t0)).sort((a, b) => a.date.localeCompare(b.date));
      const dd = s => Math.round((new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) - t0) / 864e5), W = '일월화수목금토';
      const now = us.filter(u => u.date === ymd(t0)), soon = us.find(u => dd(u.date) > 0 && dd(u.date) <= 7);
      if (!now.length && !soon) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🏖️ 휴가', './leave.html', '연차') + (now.length ? `<p class="text-base font-extrabold text-slate-900">오늘 ${esc(now.map(u => u.kind).join('·'))}${now.some(u => u.amt >= 1) ? '! 푹 쉬어요 🌿' : '예요 🌿'}</p>${now[0].memo ? `<p class="text-[11px] font-bold text-slate-500">${esc(now[0].memo)}</p>` : ''}` : '')
        + (soon ? `<a href="./leave.html" class="flex justify-between py-1 ${now.length ? 'mt-1' : ''}"><span class="text-sm font-bold text-slate-700">${(() => { const d = new Date(+soon.date.slice(0, 4), +soon.date.slice(5, 7) - 1, +soon.date.slice(8)); return `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]})`; })()} ${esc(soon.kind)}</span><span class="text-sm font-extrabold text-indigo-600">${dd(soon.date) === 1 ? '내일' : `D-${dd(soon.date)}`}</span></a>` : '');
    }
    // ---------- 🗑️ 분리수거: 오늘 내놓을 것(안 내놨을 때), 17시 이후엔 내일 '전날 저녁부터' 것도 ----------
    function renderTrash() {
      const box = document.getElementById('trash'), st = load('argon_trash_v1', null), now = new Date(), tm = new Date(now); tm.setDate(tm.getDate() + 1);
      if (!st || !(st.items || []).length) { box.classList.add('hidden'); return; }
      const dn = k => (st.done || {})[k] || [], tk = ymd(now), nk = ymd(tm);
      const rows = [...st.items.filter(i => (i.days || []).includes(now.getDay()) && !dn(tk).includes(i.id)).map(i => [i, tk, '오늘']),
        ...(now.getHours() >= 17 ? st.items.filter(i => i.from === 'eve' && (i.days || []).includes(tm.getDay()) && !dn(nk).includes(i.id)).map(i => [i, nk, '오늘 밤']) : [])];
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🗑️ 분리수거', './trash.html', '요일') + rows.map(([i, k, l]) => `<div class="flex items-center gap-2 py-1"><span class="text-xl">${String(i.name).split(' ')[0]}</span><span class="flex-1 min-w-0"><span class="block text-sm font-extrabold text-slate-800">${l} ${esc(String(i.name).replace(/^\S+\s/, ''))} 내놓기</span>${i.time ? `<span class="block text-[11px] font-bold text-slate-500">${esc(i.time)}</span>` : ''}</span><span role="button" tabindex="0" onclick="trashDone(${i.id}, '${k}')" class="cursor-pointer shrink-0 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold">내놨어요</span></div>`).join('');
    }
    function trashDone(id, k) { const st = load('argon_trash_v1', null); if (!st) return; st.done = st.done || {}; (st.done[k] = st.done[k] || []).push(id); save('argon_trash_v1', st); renderTrash(); }
    // ---------- 📰 이번 주 나: 일요일 17시~ 이번 주, 월요일 오전 지난주 ----------
    function renderWeekly() {
      const box = document.getElementById('weekly'), d = new Date(), sun = d.getDay() === 0 && d.getHours() >= 17, mon = d.getDay() === 1 && d.getHours() < 12;
      if (!sun && !mon) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = card1('🪞 이번 주 나', './weekly.html', '', `<span class="block text-sm font-extrabold text-slate-900">${sun ? '이번 주 정리가 나왔어요' : '지난주 정리 보고 시작해요'}</span><span class="block text-[11px] font-bold text-slate-500">지출·수면·기분·집중을 한 장으로</span>`, `./weekly.html${mon ? '?w=last' : ''}`);
    }

    // ---------- ⏱️ 타이머: 돌고 있을 때만 (1초마다 갱신) ----------
    let timerTick = null;
    function renderTimer() {
      const box = document.getElementById('timer'), t = load('timer_state', null);
      if (!t || t.done) { box.classList.add('hidden'); if (timerTick) { clearInterval(timerTick); timerTick = null; } return; }
      const left = Math.max(0, t.running ? t.endAt - Date.now() : t.left), s = Math.ceil(left / 1000), ph = t.phase === 'focus' ? ['💪 집중', 'text-indigo-600', 'bg-indigo-500'] : t.phase === 'rest' ? ['☕ 휴식', 'text-emerald-600', 'bg-emerald-500'] : ['⏲️ 타이머', 'text-amber-600', 'bg-amber-500'];
      const fmt = `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, end = new Date(t.endAt);
      box.classList.remove('hidden');
      box.innerHTML = head('⏱️ 타이머', './timer.html', '열기') + `<a href="./timer.html" class="flex items-center justify-between gap-3"><span><span class="block text-sm font-extrabold ${ph[1]}">${t.running && !left ? '⏰ 바뀔 시간이에요 · ' : ''}${ph[0]}${t.mode === 'int' ? ` · ${t.cycle}번째` : ''}${t.running ? '' : ' · 일시정지'}</span>${t.running ? `<span class="block text-[11px] font-bold text-slate-500">${end.getHours()}:${String(end.getMinutes()).padStart(2, '0')}에 ${t.phase === 'focus' ? '휴식' : t.phase === 'rest' ? '집중' : '끝'}</span>` : ''}</span><span class="text-3xl font-extrabold num text-slate-900">${fmt}</span></a>
        <div class="h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden"><div class="h-full rounded-full ${ph[2]}" style="width:${(100 * (1 - left / (t.total || 1))).toFixed(1)}%"></div></div>`;
      if (t.running && !timerTick) timerTick = setInterval(renderTimer, 1000);
      if (!t.running && timerTick) { clearInterval(timerTick); timerTick = null; }
    }

    // ---------- 🩹 아플 때: 아직 안 나은 기록이 있을 때만 ----------
    function renderHealth() {
      const box = document.getElementById('health'), eps = (load('argon_health_v1', {}).eps || []).filter(e => !e.end), ks = (load('argon_kid_v1', {}).kids || []), today = ymd(new Date());
      if (!eps.length) { box.classList.add('hidden'); return; }
      const name = w => !w || w === 'me' ? '' : (((ks.find(k => String(k.id) === String(w)) || {}).name || '아이') + ' ');
      const dayN = s => Math.floor((new Date(new Date().toDateString()) - new Date(new Date(s).toDateString())) / 864e5) + 1;
      box.classList.remove('hidden');
      box.innerHTML = head('🩹 아픈 곳', './health.html', '기록') + eps.map(e => { const ls = e.logs || [], last = ls.reduce((a, x) => !a || x.t >= a.t ? x : a, null), lp = last ? last.pain : null, done = ls.some(l => l.t.slice(0, 10) === today);
        return `<a href="./health.html" class="flex items-center justify-between gap-2 py-1"><span class="min-w-0"><span class="block text-sm font-extrabold text-slate-800 truncate">${esc(name(e.who))}${esc(e.part)} <span class="text-indigo-600">${dayN(e.start)}일째</span></span>${done ? '' : '<span class="block text-[11px] font-bold text-amber-600">오늘 상태 아직 안 남겼어요 →</span>'}</span>${lp != null ? `<span class="text-sm font-extrabold num shrink-0 ${lp >= 7 ? 'text-rose-600' : lp >= 4 ? 'text-amber-600' : 'text-emerald-600'}">통증 ${lp}</span>` : ''}</a>`; }).join('');
    }

    // ---------- 🛒 공동구매: 오늘 오픈하거나, 오늘·내일 마감하는 것만 (산 것·패스는 제외) ----------
    function renderGroupbuy() {
      const box = document.getElementById('groupbuy'), items = (load('argon_groupbuy_v1', {}).items || []), now = Date.now(), t0 = new Date(new Date().toDateString());
      const day = s => s ? Math.round((new Date(new Date(s).toDateString()) - t0) / 864e5) : null, hm = s => s.slice(11, 16);
      const left = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
      const rows = items.filter(i => (!i.status || i.status === 'wait') && !(i.close && new Date(i.close) <= now)).map(i => {
        const o = i.open ? new Date(i.open) : null, ko = day(i.open), kc = day(i.close);
        if (o && o > now && ko === 0) return { i, k: 0, txt: `${hm(i.open)} 오픈`, sub: o - now < 36e5 * 3 ? `${left(o - now)} 뒤` : '', cls: 'text-indigo-600' };
        if ((!o || o <= now) && (kc === 0 || kc === 1)) return { i, k: 1, txt: `${kc ? '내일' : '오늘'} ${hm(i.close)} 마감`, sub: kc === 0 ? `${left(new Date(i.close) - now)} 남음` : '', cls: kc === 0 ? 'text-rose-500' : 'text-amber-600' };
        return null; }).filter(Boolean).sort((a, b) => (a.i.open || a.i.close).localeCompare(b.i.open || b.i.close));
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('🤝 공동구매', './groupbuy.html', '전체') + rows.map(r => { const u = /^https?:\/\//i.test(r.i.link || '') ? r.i.link : '';
        return `<div class="flex items-center gap-2 py-1.5"><a href="./groupbuy.html" class="flex-1 min-w-0"><span class="block text-sm font-extrabold text-slate-800 truncate">${esc(r.i.name)}</span><span class="block text-[11px] font-bold text-slate-500 truncate">${esc(r.i.chan || '')}${r.i.seller ? ` · ${esc(r.i.seller)}` : ''}${r.i.price ? ` · ${Number(r.i.price).toLocaleString('ko-KR')}원` : ''}</span></a>
          <span class="text-right shrink-0"><span class="block text-xs font-extrabold ${r.cls}">${r.txt}</span>${r.sub ? `<span class="block text-[10px] font-bold text-slate-500">${r.sub}</span>` : ''}</span>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="shrink-0 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-extrabold">🔗</a>` : ''}</div>`; }).join('');
    }

    // ---------- 체온 (최근 24시간 안에 기록 있을 때만) ----------
    function renderFever() {
      const box = document.getElementById('fever'), st = load('argon_fever_v1', { logs: [] }), kids = (load('argon_kid_v1', { kids: [] }).kids || []), now = Date.now();
      const rows = kids.map(k => { const ls = (st.logs || []).filter(l => l.kid === k.id && now - l.t < 24 * 36e5).sort((a, b) => a.t - b.t); const t = ls.filter(l => l.type === 'temp').slice(-1)[0], m = ls.filter(l => l.type === 'med').slice(-1)[0]; return t || m ? { k, t, m } : null; }).filter(Boolean);
      if (!rows.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const ago = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간 전`; };
      const col = v => v >= 39 ? 'text-rose-600' : v >= 38 ? 'text-orange-600' : v >= 37.5 ? 'text-amber-600' : 'text-emerald-600';
      const MN = { acet: '아세트아미노펜', ibu: '이부프로펜', dexi: '덱시부프로펜', other: '기타 약' };
      box.innerHTML = head('🌡️ 체온', './fever.html', '기록하기') + rows.map(r => `<a href="./fever.html" class="flex items-center gap-2 py-1"><span class="text-sm font-extrabold text-slate-800 w-16 truncate">${esc(r.k.name)}</span>${r.t ? `<span class="num text-lg font-extrabold ${col(r.t.temp)}">${r.t.temp.toFixed(1)}℃</span><span class="text-[11px] font-bold text-slate-500">${ago(now - r.t.t)}</span>` : ''}${r.m ? `<span class="ml-auto text-[11px] font-bold text-slate-500 truncate">💊 ${MN[r.m.med] || '약'} ${ago(now - r.m.t)}</span>` : ''}</a>`).join('');
    }

    // ---------- 칼로리 (오늘 기록이 있을 때만) ----------
    function renderFood() {
      const box = document.getElementById('food'), f = load('argon_food_v1', {}) || {}, xs = ((f.logs || {})[ymd(new Date())] || []);
      if (!xs.length) { box.classList.add('hidden'); return; }
      const tot = xs.reduce((a, x) => a + Math.round(x.kcal * x.qty), 0);
      box.classList.remove('hidden');
      box.innerHTML = head('🍽️ 오늘 먹은 것', './food.html', '추가') + `<a href="./food.html" class="flex items-baseline gap-2"><span class="text-2xl font-extrabold text-slate-900 num">${tot.toLocaleString('ko-KR')}</span><span class="text-xs font-bold text-slate-500">kcal${f.goal ? ` / 목표 ${f.goal.toLocaleString('ko-KR')}` : ''} · ${xs.length}개</span></a>`;
    }
    // ---------- 습관 체크 ----------
    function renderHabits() {
      const box = document.getElementById('habits'), H = window.Habits, st = H.get(), today = ymd(new Date());
      if (!st.habits.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const n = st.habits.filter(h => H.done(st, h, today)).length;
      box.innerHTML = head(`💧 습관 <span class="text-xs font-bold text-slate-500">${n}/${st.habits.length}${n === st.habits.length ? ' 🎉' : ''}</span>`, './habits.html', '전체') +
        `<div class="flex flex-wrap gap-2">${st.habits.map(h => { const c = H.count(st, h, today), t = h.target || 1, ok = c >= t, s = H.streak(st, h);
          return `<span role="button" tabindex="0" onclick="tapHabit(${h.id})" title="${esc(h.name)}" class="${h.auto ? '' : 'cursor-pointer'} flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-extrabold ${ok ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-700'}">${esc(h.emoji)} ${esc(h.name)}${t > 1 ? ` <span class="num">${c}/${t}</span>` : ok ? ' ✓' : ''}${s > 1 ? ` <span class="${ok ? 'text-amber-200' : 'text-amber-600'}">🔥${s}</span>` : ''}</span>`; }).join('')}</div>`;
    }
    function tapHabit(id) { const H = window.Habits, st = H.get(), h = st.habits.find(x => x.id === id); if (!h) return; if (h.auto) { location.href = h.auto === 'lang' ? './english.html' : './diary.html'; return; } H.tap(st, id, ymd(new Date())); renderHabits(); }

    // ---------- 할 일 (오늘까지 · 마감 없는 것) ----------
    function renderTodo() {
      const box = document.getElementById('todo'), st = load('argon_todo_v1', { todos: [], shop: [] }), today = ymd(new Date());
      const open = (st.todos || []).filter(x => !x.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
      const shop = (st.shop || []).filter(x => !x.done);
      const show = open.filter(x => !x.due || x.due <= today).slice(0, 5), later = open.length - show.length;
      if (!show.length && !shop.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = head('✅ 할 일', './todo.html', '전체') +
        (show.length ? `<div class="space-y-1.5">${show.map(x => `<div class="flex items-center gap-2"><span role="checkbox" tabindex="0" aria-checked="false" onclick="doneTodo(${x.id})" class="cursor-pointer w-5 h-5 rounded-md border-2 border-slate-300 shrink-0"></span><span class="flex-1 min-w-0 text-sm font-bold text-slate-800 truncate">${esc(x.text)}</span>${x.due && x.due < today ? '<span class="text-[10px] font-bold text-rose-600 shrink-0">지남</span>' : x.due === today ? '<span class="text-[10px] font-bold text-amber-600 shrink-0">오늘</span>' : ''}</div>`).join('')}</div>`
          : `<p class="text-xs text-slate-500">오늘 할 일은 없어요 🎉</p>`) +
        `<div class="flex gap-3 mt-2 text-[11px] font-bold text-slate-500">${later > 0 ? `<span>나중 할 일 ${later}개</span>` : ''}${shop.length ? `<a href="./todo.html?tab=shop" class="text-indigo-600">🛒 장보기 ${shop.length}개: ${esc(shop.slice(0, 3).map(x => x.name).join(', '))}${shop.length > 3 ? '…' : ''}</a>` : ''}</div>`;
    }
    function doneTodo(id) { const st = load('argon_todo_v1', { todos: [] }); const t = (st.todos || []).find(x => x.id === id); if (t) { t.done = true; t.doneAt = Date.now(); save('argon_todo_v1', st); } renderTodo(); }

    // ---------- 한줄 일기: 여기서 바로 쓰기 ----------
    function renderDiary() {
      const box = document.getElementById('diary'), st = load('argon_diary_v1', { entries: [] }), today = ymd(new Date());
      const mine = (st.entries || []).filter(x => x.date === today).sort((a, b) => a.time.localeCompare(b.time));
      const t = new Date(), y1 = ymd(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate())), past = (st.entries || []).filter(x => x.date === y1);
      box.innerHTML = head('📔 한줄 일기', './diary.html', '전체') +
        (mine.length ? `<div class="space-y-1 mb-2">${mine.map(x => `<p class="text-sm text-slate-700"><span class="mr-1">${esc(x.emoji || '🙂')}</span>${esc(x.text)} <span class="text-[10px] text-slate-500 num">${esc(x.time)}</span></p>`).join('')}</div>` : '') +
        `<form onsubmit="quickDiary(event)" class="flex gap-2" autocomplete="off"><input id="diaryText" maxlength="200" placeholder="${mine.length ? '한 줄 더 남기기' : '오늘 있었던 일 한 줄'}" class="flex-1 min-w-0 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"><button type="submit" class="px-3 bg-indigo-600 text-white font-bold rounded-lg shrink-0">기록</button></form>` +
        (past.length ? `<p class="text-[11px] text-slate-500 mt-2">💭 1년 전 오늘: ${past.map(x => `${esc(x.emoji || '')} ${esc(x.text)}`).join(' · ')}</p>` : '');
    }
    function quickDiary(e) {
      e.preventDefault();
      const el = document.getElementById('diaryText'), text = el.value.trim(); if (!text) return;
      const st = load('argon_diary_v1', { entries: [] }); st.entries = st.entries || [];
      const n = new Date();
      st.entries.push({ id: Math.max(Date.now(), ...st.entries.map(x => x.id + 1)), date: ymd(n), time: `${pad(n.getHours())}:${pad(n.getMinutes())}`, text, emoji: '🙂' });
      save('argon_diary_v1', st); renderDiary();
    }

    // ---------- 가계부: 오늘·이번 달 ----------
    function renderMoney() {
      const tx = load('argon_tx_v3', []), budgets = load('argon_cat_budgets_v3', null), d = new Date(), today = ymd(d), ym = today.slice(0, 7);
      const exp = tx.filter(t => t.type === 'expense');
      const todaySpent = exp.filter(t => t.date === today).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const monthSpent = exp.filter(t => t.date && t.date.startsWith(ym) && t.date <= today).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const budget = budgets ? Object.values(budgets).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
      const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), left = dim - d.getDate() + 1;
      const remain = budget - monthSpent, perDay = remain / left;
      const pct = budget ? Math.min(100, monthSpent / budget * 100) : 0, dayPct = (d.getDate() / dim) * 100;
      const box = document.getElementById('money');
      box.innerHTML = head('📒 가계부', './', '기록하기') + `<div class="grid grid-cols-3 gap-2">
          <div><p class="text-[10px] font-bold text-slate-500">오늘 쓴 돈</p><p class="text-base font-extrabold num text-slate-900">${won(todaySpent)}</p></div>
          <div><p class="text-[10px] font-bold text-slate-500">이번 달</p><p class="text-base font-extrabold num text-slate-900">${won(monthSpent)}</p></div>
          <div><p class="text-[10px] font-bold text-slate-500">${budget ? (remain >= 0 ? '하루 써도 되는 돈' : '예산 초과') : '예산'}</p><p class="text-base font-extrabold num ${remain >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${budget ? won(Math.abs(remain >= 0 ? perDay : remain)) : '-'}</p></div>
        </div>
        ${budget ? `<div class="mt-3"><div class="relative h-2.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${pct > dayPct + 5 ? 'bg-rose-500' : 'bg-indigo-500'}" style="width:${pct.toFixed(1)}%"></div></div>
          <div class="relative h-0"><span class="absolute -top-3 w-0.5 h-3.5 bg-slate-500" style="left:${dayPct.toFixed(1)}%"></span></div>
          <p class="text-[10px] text-slate-500 mt-1.5">예산 ${won(budget)} 중 ${Math.round(pct)}% 사용 · 세로선은 오늘 (${d.getDate()}/${dim}일) · ${pct > dayPct + 5 ? '속도가 조금 빨라요' : '속도 괜찮아요'}</p></div>` : ''}`;
    }

    // ---------- 시장 ----------
    async function loadMarket() {
      const box = document.getElementById('market'), watch = load('argon_watchlist_v1', []) || [];
      if (window.ArgonTT && ArgonTT.dayType() !== '1') { box.classList.add('hidden'); return; }   // 주말·공휴일은 장 쉬는 날
      box.classList.remove('hidden');
      const code = s => s.split(':')[1], kr = watch.filter(w => w.symbol.startsWith('KRX:')).map(w => code(w.symbol)), us = watch.filter(w => w.symbol.startsWith('US:')).map(w => code(w.symbol));
      try {
        const p = new URLSearchParams({ op: 'quotes', kr: kr.join(','), us: us.join(','), idx: 'KOSPI,KOSDAQ', fx: '1' });
        const r = await fetch(`./api/stock?${p}`, { cache: 'no-store' }); if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw 0;
        const j = await r.json(), Q = {};
        (j.kr || []).forEach(q => Q['KRX:' + q.id] = q); (j.us || []).forEach(q => Q['US:' + q.id] = q);
        const usd = (j.fx || [])[0], fx = usd ? usd.price : 0;
        const cls = d => d === 'up' || d > 0 ? 'up' : d === 'down' || d < 0 ? 'down' : 'flat';
        const rt = r => (r > 0 ? '+' : '') + (Number(r) || 0).toFixed(2) + '%';
        const tiles = [...(j.idx || []).map(q => ({ name: q.name || q.id, price: q.price, rate: q.rate, dir: q.dir })), ...(usd ? [{ name: '원/달러', price: usd.price, rate: usd.rate, dir: usd.dir }] : [])];
        // 보유 종목 오늘 손익
        let todayPL = 0, held = 0;
        watch.forEach(w => { const q = Q[w.symbol]; if (q && w.qty > 0 && q.change != null) { todayPL += w.qty * q.change * (w.symbol.startsWith('US:') ? fx : 1); held++; } });
        const movers = watch.map(w => ({ w, q: Q[w.symbol] })).filter(x => x.q).sort((a, b) => Math.abs(b.q.rate) - Math.abs(a.q.rate)).slice(0, 4);
        box.innerHTML = head('📈 시장', './stocks.html', '주식 현황') + `<div class="grid grid-cols-3 gap-2">${tiles.map(t => `<div class="bg-slate-50 rounded-xl px-2.5 py-2"><p class="text-[10px] font-bold text-slate-500 truncate">${esc(t.name)}</p><p class="text-sm font-extrabold num text-slate-900">${Number(t.price).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}</p><p class="text-[11px] font-bold num ${cls(t.dir)}">${rt(t.rate)}</p></div>`).join('')}</div>
          ${held ? `<p class="text-xs font-bold text-slate-600 mt-3">💼 보유 종목 오늘 <span class="num ${cls(Math.round(todayPL))}">${todayPL > 0 ? '+' : ''}${won(todayPL)}</span></p>` : ''}
          ${movers.length ? `<div class="divide-y divide-slate-100 mt-2">${movers.map(({ w, q }) => `<div class="flex items-center justify-between gap-2 py-1.5"><span class="text-xs font-bold text-slate-700 truncate">${esc(w.name || q.name)}</span><span class="text-xs font-extrabold num ${cls(q.dir)} shrink-0">${rt(q.rate)}</span></div>`).join('')}</div>` : ''}`;
      } catch (e) { box.innerHTML = head('📈 시장', './stocks.html', '주식 현황') + `<p class="text-xs text-slate-500">시세를 불러오지 못했어요.</p>`; }
    }

    // ---------- 로또 ----------
    function nextDraw(now) { const d = new Date(now); const add = (6 - d.getDay() + 7) % 7; d.setDate(d.getDate() + add); d.setHours(20, 35, 0, 0); if (d < now) d.setDate(d.getDate() + 7); return d; }
    // 로또: 추첨일(토요일)이고 그 회차 번호를 산 기록이 있을 때만
    async function loadLotto() {
      const box = document.getElementById('lotto'), mine = load('argon_lotto_v1', []), now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const round = Math.floor((today - new Date(2002, 11, 7)) / (7 * 864e5)) + 1;   // 1회 2002-12-07(토)부터 매주
      const tickets = now.getDay() === 6 ? mine.filter(m => String(m.target) === String(round)) : [];
      if (!tickets.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const ball = (n, hit) => `<span class="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white ${hit === false ? 'opacity-30' : ''}" style="background:${n <= 10 ? '#eab308' : n <= 20 ? '#3b82f6' : n <= 30 ? '#ef4444' : n <= 40 ? '#64748b' : '#22c55e'}">${n}</span>`;
      const mineHTML = (win, bonus) => tickets.map((m, i) => { const c = win ? m.nums.filter(n => win.has(n)).length : null, b = win && m.nums.includes(bonus);
        const rank = c === 6 ? '🥇 1등!' : c === 5 && b ? '🥈 2등!' : c === 5 ? '🥉 3등' : c === 4 ? '4등' : c === 3 ? '5등' : '';
        return `<div class="flex items-center gap-1 mt-1.5 flex-wrap"><span class="text-[10px] font-bold text-slate-500 w-4">${'ABCDE'[i] || i + 1}</span>${m.nums.map(n => ball(n, win ? win.has(n) : undefined)).join('')}${c != null ? `<span class="text-[11px] font-extrabold ml-1 ${rank ? 'text-rose-600' : 'text-slate-500'}">${c}개${rank ? ` · ${rank}` : ''}</span>` : ''}</div>`; }).join('');
      box.innerHTML = head(`🍀 로또 ${round}회 · 오늘 추첨`, './lotto.html', '자세히') + `<p class="text-xs font-bold text-slate-600">내 번호 ${tickets.length}게임 · 추첨 저녁 8:35</p>` + mineHTML(null);
      try {
        const j = await lottoApi(); if (!j) throw 0;
        const L = j.latest;
        if (L && L.no === round) {   // 추첨 끝: 당첨번호랑 맞춰보기
          const win = new Set(L.nums);
          box.innerHTML = head(`🍀 로또 ${round}회 결과`, './lotto.html', '자세히') + `<div class="flex items-center gap-1 flex-wrap">${L.nums.map(n => ball(n)).join('')}<span class="text-xs font-bold text-slate-500 mx-0.5">+</span>${ball(L.bonus)}</div><p class="text-[10px] text-slate-500 mt-1 mb-1">당첨번호 · 아래는 내 번호</p>` + mineHTML(win, L.bonus);
        }
      } catch (e) {}
    }


    // ---------- 🎉 로또 당첨 (사용자 요청 2026-12-06): 가장 최근 회차에 산 번호가 당첨됐으면 브리핑 맨 위에, '확인했어요' 누르면 숨김 ----------
    let _lottoP = null;
    const lottoApi = () => _lottoP || (_lottoP = fetch('./api/lotto').then(r => r.ok ? r.json() : null).catch(() => null));
    async function loadLottoWin() {
      const box = document.getElementById('lottoWin'), mine = load('argon_lotto_v1', []), seen = load('lotto_win_seen_v1', []);
      if (!mine.length) { box.classList.add('hidden'); return; }
      const j = await lottoApi(); if (!j || !j.latest) { box.classList.add('hidden'); return; }
      const last = j.latest.no, byNo = {}; (j.draws || []).forEach(d => { byNo[d[0]] = d; });
      const PRIZE = { 2: 55000000, 3: 1500000, 4: 50000, 5: 5000 };
      const wins = mine.filter(m => +m.target === last && !seen.includes(m.id)).map(m => {
        const d = byNo[+m.target]; if (!d) return null; const w = d.slice(2, 8), c = m.nums.filter(n => w.includes(n)).length, b = m.nums.includes(d[8]);
        const rank = c === 6 ? 1 : c === 5 && b ? 2 : c === 5 ? 3 : c === 4 ? 4 : c === 3 ? 5 : 0; if (!rank) return null;
        const real = j.prizes && j.prizes[d[0]] && j.prizes[d[0]].d && j.prizes[d[0]].d[rank - 1];
        return { m, d, rank, c, b, prize: real && real[0] != null ? real[0] : rank === 1 ? (d[9] || 0) : PRIZE[rank] };
      }).filter(Boolean).sort((a, b) => a.rank - b.rank);
      if (!wins.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const won = n => !n ? '' : n >= 1e8 ? `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}억원` : n >= 1e4 ? `${Math.round(n / 1e4).toLocaleString()}만원` : `${n.toLocaleString()}원`;
      const RK = ['', '🥇 1등', '🥈 2등', '🥉 3등', '4등', '5등'], sum = wins.reduce((s, w) => s + (w.prize || 0), 0);
      const ball = (n, hit) => `<span class="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white ${hit ? '' : 'opacity-30'}" style="background:${n <= 10 ? '#eab308' : n <= 20 ? '#3b82f6' : n <= 30 ? '#ef4444' : n <= 40 ? '#64748b' : '#22c55e'}">${n}</span>`;
      box.innerHTML = head(`🎉 로또 당첨${wins.length > 1 ? ` ${wins.length}게임` : ''}!`, './lotto.html')
        + `<p class="text-sm font-extrabold text-slate-800">${RK[wins[0].rank]}${wins.length > 1 ? ' 포함' : ''} · 합계 약 <span class="text-rose-600">${won(sum)}</span></p>`
        + wins.slice(0, 5).map(w => `<div class="flex items-center gap-1 mt-1.5 flex-wrap"><span class="text-[10px] font-extrabold text-slate-500">${w.d[0]}회</span>${w.m.nums.map(n => ball(n, w.d.slice(2, 8).includes(n) || (w.rank === 2 && n === w.d[8]))).join('')}<span class="text-[11px] font-extrabold ml-1 text-rose-600">${RK[w.rank]} · ${won(w.prize)}</span></div>`).join('')
        + `<p class="text-[10px] font-bold text-slate-500 mt-2">${wins[0].rank <= 3 ? '1~3등은 당첨금 받는 곳이 따로 있어요 — 동행복권 안내를 꼭 확인해요.' : '4·5등은 가까운 복권 판매점에서 받을 수 있어요.'} 지급 기한은 지급 개시일부터 1년이에요.</p>`
        + `<div class="flex gap-2 mt-2"><button type="button" onclick="lottoWinSeen()" class="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-extrabold text-slate-700">✅ 확인했어요</button></div>`;
      if (!sessionStorage.getItem('lotto_win_conf') && typeof friConfetti === 'function') { sessionStorage.setItem('lotto_win_conf', '1'); try { friConfetti(); } catch (e) {} }
      box.dataset.ids = JSON.stringify(wins.map(w => w.m.id));
    }
    function lottoWinSeen() { const box = document.getElementById('lottoWin'), ids = JSON.parse(box.dataset.ids || '[]'); save('lotto_win_seen_v1', [...new Set([...load('lotto_win_seen_v1', []), ...ids])].slice(-200)); box.classList.add('hidden'); }

    // ---------- 연금복권 ----------
    // 연금복권: 추첨일(목요일)이고 그 회차 번호를 산 기록이 있을 때만
    async function loadPension() {
      const box = document.getElementById('pension'), now = new Date();
      if (now.getDay() !== 4) { box.classList.add('hidden'); return; }
      const round = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 4, 7)) / (7 * 864e5)) + 1;   // 1회 2020-05-07(목)
      const tickets = load('argon_pension_v1', []).filter(m => m.target === round);
      if (!tickets.length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const PC = ['#dc2626', '#ea580c', '#b45309', '#15803d', '#2563eb', '#7c3aed'];
      const tl = (a, b) => { let k = 0; while (k < 6 && a[5 - k] === b[5 - k]) k++; return k; };
      const RK = ['', '🥇 1등!', '🥈 2등!', '🥉 3등', '4등', '5등', '6등', '7등'];
      const row = (m, d) => { const k = d ? tl(m.n, d[3]) : 6, r = !d ? '' : m.n === d[4] && k < 6 ? '🎁 보너스!' : k === 6 ? RK[m.g === d[2] ? 1 : 2] : k ? RK[8 - k] : '';
        return `<div class="flex items-center gap-1 mt-1.5"><span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-800 text-white">${m.g}조</span>${[...m.n].map((c, j) => `<span class="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-extrabold text-white ${d && j < 6 - k && m.n !== d[4] ? 'opacity-30' : ''}" style="background:${PC[j]}">${c}</span>`).join('')}${r ? `<span class="text-[11px] font-extrabold ml-1 text-rose-600">${r}</span>` : d ? '<span class="text-[11px] font-bold ml-1 text-slate-500">낙첨</span>' : ''}</div>`; };
      const list = tickets.slice().sort((a, b) => a.n.localeCompare(b.n) || a.g - b.g).slice(0, 10), more = tickets.length > 10 ? `<p class="text-[10px] text-slate-500 mt-1">외 ${tickets.length - 10}장</p>` : '';
      box.innerHTML = head(`🎫 연금복권 ${round}회 · 오늘 추첨`, './pension.html', '자세히') + `<p class="text-xs font-bold text-slate-600">내 번호 ${tickets.length}장 · 추첨 저녁 7:05</p>` + list.map(m => row(m)).join('') + more;
      try {
        const r = await fetch('./api/lotto?svc=720'); if (!r.ok) throw 0;
        const d = ((await r.json()).draws || []).find(x => x[0] === round);
        if (d) box.innerHTML = head(`🎫 연금복권 ${round}회 결과`, './pension.html', '자세히') + `<p class="text-xs font-bold text-slate-600">1등 <b>${d[2]}조 ${d[3]}</b> · 보너스 각조 ${d[4]}</p>` + list.map(m => row(m, d)).join('') + more;
      } catch (e) {}
    }

    // ---------- 첫 화면 설정 ----------
    const startOn = () => localStorage.getItem('argon_start_today') !== '0';
    function renderStart() { const b = document.getElementById('startBtn'), on = startOn(); b.setAttribute('aria-checked', String(on)); b.style.background = on ? '#4f46e5' : '#cbd5e1'; b.firstElementChild.style.left = on ? '1.5rem' : '.25rem'; }
    // ---------- 아침 알림 (Web Push) ----------
    const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    let pushBusy = false;
    function pushUI(on, note) {
      const b = document.getElementById('pushBtn');
      b.setAttribute('aria-checked', String(!!on)); b.className = `w-12 h-7 rounded-full relative shrink-0 transition-colors ${on ? 'bg-indigo-600' : 'bg-slate-300'}`;
      b.firstElementChild.style.left = on ? '1.5rem' : '0.25rem';
      document.getElementById('pushTestRow').classList.toggle('hidden', !on);
      if (note) document.getElementById('pushSub').textContent = note;
    }
    async function pushState() {
      if (!pushOK) { pushUI(false, isIOS && !standalone ? '아이폰은 홈 화면에 추가한 앱에서 켤 수 있어요 (공유 → 홈 화면에 추가)' : '이 브라우저는 알림을 지원하지 않아요'); return null; }
      const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
      pushUI(!!sub && Notification.permission === 'granted'); return sub;
    }
    const b64ToBytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
    const pushApi = body => fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
    async function togglePush() {
      if (!pushOK || pushBusy) return pushState(); pushBusy = true;
      try {
        const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === 'granted') {
          await pushApi({ op: 'unsub', endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe();
          pushUI(false, '알림을 껐어요'); return;
        }
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { pushUI(false, '알림 권한이 꺼져 있어요. 휴대폰 설정에서 든든 알림을 허용해 주세요'); return; }
        const { key } = await fetch('/api/push?op=key').then(r => r.json());
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
        await pushApi({ op: 'sub', sub: sub.toJSON() });
        if (window.saveBrief) saveBrief();
        pushUI(true, '켜졌어요! 매일 아침 8시쯤 알려드릴게요');
      } catch (e) { pushUI(false, `알림을 켜지 못했어요 (${e.message})`); }
      finally { pushBusy = false; }
    }
    function showPushHelp(t) { const h = document.getElementById('pushHelp'); h.textContent = t; h.classList.remove('hidden'); }
    // 서버를 거치지 않고 이 폰에서 바로 알림 → 뜨면 폰 설정은 OK, 서버 푸시 쪽 문제
    async function localPush(el) {
      try {
        if (Notification.permission !== 'granted') { showPushHelp('알림 권한이 꺼져 있어요. 폰 설정 → 애플리케이션 → (Chrome 또는 삼성 인터넷) → 알림에서 허용해 주세요.'); return; }
        await (await navigator.serviceWorker.ready).showNotification('🔔 든든 알림 테스트', { body: '이게 보이면 폰 알림 설정은 괜찮아요', icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'dd-local' });
        el.textContent = '띄웠어요 ✓';
        showPushHelp('알림이 안 보이면: 폰 설정 → 애플리케이션 → (Chrome 또는 삼성 인터넷) → 알림 → 사이트 알림/personalfinancetracker 허용, 그리고 배터리 → 백그라운드 사용 제한에서 "잠자는 앱"에 없는지 확인해 주세요.');
      } catch (e) { el.textContent = `실패: ${e.message}`; }
      setTimeout(() => { el.textContent = '📱 폰에서 바로 띄워보기'; }, 5000);
    }
    async function testPush(el) {
      try {
        if (window.saveBrief) saveBrief(); el.textContent = '보내는 중…';
        const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
        await new Promise(r => setTimeout(r, 400));
        await pushApi({ op: 'test', endpoint: sub.endpoint }); el.textContent = '보냈어요! 잠시 후 알림이 와요 ✓';
        setTimeout(() => showPushHelp('10초 넘게 안 오면 왼쪽 "📱 폰에서 바로 띄워보기"를 눌러 보세요. 그것도 안 뜨면 폰 설정 문제예요.'), 10000);
      } catch (e) { el.textContent = `실패: ${e.message}`; }
      setTimeout(() => { el.textContent = '지금 테스트 알림 받아보기 →'; }, 5000);
    }
    pushState().catch(() => {});

    function toggleStart() { localStorage.setItem('argon_start_today', startOn() ? '0' : '1'); renderStart(); }
    const fxOn = () => localStorage.getItem('season_fx_v1') !== '0';
    function renderFx() { const b = document.getElementById('fxBtn'); if (!b) return; const on = fxOn(); b.setAttribute('aria-checked', String(on)); b.style.background = on ? '#4f46e5' : '#cbd5e1'; b.firstElementChild.style.left = on ? '1.5rem' : '.25rem'; }
    function toggleFx() { localStorage.setItem('season_fx_v1', fxOn() ? '0' : '1'); renderFx(); }
    renderFx();

    // ---------- 🧱 타일 보드: 짧은 카드는 반쪽 타일, 긴 카드는 한 줄 전체 · 종류별 색 · 위 칩으로 골라 보기 ----------
    const TILE_CAT = {
      money: ['lendCard', 'gifts', 'subs', 'warranty', 'savingsCard', 'pointsCard', 'benefitCard', 'money', 'billsCard', 'loanCard', 'lotto', 'pension', 'taxCard', 'groupbuy', 'wishCard', 'renewCard', 'market', 'mkev'],
      kid: ['checkupCard', 'reelCard', 'fever', 'sticker', 'kidsay', 'daycare', 'voiceCard', 'santaCard', 'allowCard', 'countryCard', 'bingoCard', 'ivCard', 'mailCard'],
      fun: ['bossCard', 'games', 'badgeCard', 'conquerCard', 'devqCard', 'awardsCard', 'serialCard', 'tarotCard', 'sajuCard', 'petCard', 'otakuCard', 'ticketCard', 'weekendCard', 'exploreCard'],
      world: ['medsCard', 'lottoWin', 'lunch', 'fridayCard', 'dayCard', 'ddays', 'headCard', 'weather', 'subway', 'newsCard', 'skyCard', 'trendCard', 'termCard']
    };
    const CAT_OF = {}; Object.entries(TILE_CAT).forEach(([c, ids]) => ids.forEach(id => { CAT_OF[id] = c; }));
    // (2026-12-04) '전체'는 빼고 탭처럼 하나씩 — 맨 앞 📰 브리핑(뉴스·날씨·D-Day·명언·점심·지하철)이 기본
    const TILE_CHIPS = [['world', '📰 브리핑'], ['life', '🏠 생활'], ['money', '💰 돈'], ['kid', '👶 아이'], ['fun', '🎮 재미']];
    const TILE_WIDE = new Set(['lottoWin', 'fridayCard', 'dayCard', 'routineCard', 'timer', 'lunch', 'headCard', 'ddays', 'quote', 'weather', 'subway', 'phrase', 'habits', 'todo', 'diary', 'money', 'market', 'mkev', 'commuteCard', 'weekCard', 'seasonCard', 'apptCard', 'termCard']);
    // 중요한 순서: 1 지금 할 것 → 2 오늘 알림·마감 → 3 기록·정보 → 4 매일 같은 것·재미 (같은 단계 안에선 원래 순서)
    const TILE_P = {
      1: ['commuteCard', 'wrapCard', 'apptCard', 'timer', 'subway', 'daycare', 'trash', 'fever', 'mindCard', 'parking', 'mood', 'sleep', 'weekCard', 'worklogCard', 'mealCard', 'photodayCard', 'allowCard', 'ticketCard', 'parcelCard', 'leave', 'ceremony', 'todo'],
      3: ['headCard', 'weather', 'habits', 'diary', 'money', 'ddays'],
      4: ['serialCard', 'tarotCard', 'sajuCard', 'countryCard', 'devqCard', 'conquerCard', 'lunch', 'sticker', 'quote', 'phrase', 'lotto', 'pension', 'workoutCard', 'food', 'kidsay', 'market', 'mkev', 'games', 'otakuCard', 'skyCard', 'bingoCard', 'petCard', 'badgeCard']
    };
    // 사용자 요청(2026-12-04): 맨 위 뉴스 → 날씨, 지하철은 출근 준비(6:00~9:30)·퇴근 무렵(17:00~20:00) 평일에만 위로(아니면 기록 아래), 구독은 가계부 바로 아래
    function subwayHot() { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return !!(window.ArgonTT && ArgonTT.dayType() === '1' && !leaveToday() && ((m >= 360 && m < 570) || (m >= 1020 && m < 1200))); }
    // 반쪽으로 나란히 놓을 짝 (사용자 요청 2026-12-04): 연재 소설 + 오늘 볼 애니, 오늘의 타로 + 오늘의 운세
    const TILE_PAIRS = [['mindCard', 'health'], ['serialCard', 'otakuCard'], ['tarotCard', 'sajuCard']], TILE_HALF = new Set(TILE_PAIRS.flat());
    const TILE_PAIR_ORD = { mindCard: 11, health: 12, serialCard: 41, otakuCard: 42, tarotCard: 43, sajuCard: 44 };
    function tileOrder(id) {
      if (id === 'apptCard') return -5; // 📅 오늘·내일 일정: 브리핑 맨 위 (사용자 요청 2026-12-07)
      if (id === 'lottoWin') return -3; // 로또 당첨: 브리핑 맨 위 (사용자 요청 2026-12-06)
      if (id === 'lunch') return -1;
      if (id === 'ddays') return 0;
      if (id === 'fridayCard') return 0.5; // 불금 모드: D-Day 바로 아래
      if (id === 'dayCard') { const b = document.getElementById('dayCard'); return b && b.dataset.ok ? 36 : 0.6; } // 요일 컨셉: 해내면 아래로
      if (id === 'quote') return 1;
      if (id in TILE_PAIR_ORD) return TILE_PAIR_ORD[id];
      if (id === 'headCard') return 2;
      if (id === 'weather') return 3;
      if (id === 'termCard') return 1.5; // 절기: 명언 아래·뉴스·날씨 위 — 눈에 띄게 (사용자 요청 2026-12-07)
      if (id === 'subway') return subwayHot() ? 5 : 35;
      if (id === 'subs') return 31;
      if (id === 'routineCard') return -2; // 생활 탭 맨 위 (사용자 요청 2026-12-04)
      if (id === 'diary') return 10.5; if (id === 'habits') return 10.6; // 마음 돌봄·아픈 곳(11·12)보다 위
      return (P_OF[id] || 2) * 10;
    }
    const P_OF = {}; Object.entries(TILE_P).forEach(([p, ids]) => ids.forEach(id => { P_OF[id] = +p; }));
    const TILE_COMPACT = new Set(); // (2026-12-04 사용자 요청) 내용 많은 카드는 접지 않고 한 줄 전체로 — 반쪽은 짧은 알림 카드만
    let tileF = localStorage.getItem('today_tile_f_v1') || 'world', tileBusy = false; if (!TILE_CHIPS.some(c => c[0] === tileF)) tileF = 'world';
    function tileize() {
      const box = document.getElementById('tiles'); if (!box || tileBusy) return; tileBusy = true;
      clearTimeout(window._stkT); window._stkT = setTimeout(() => { try { renderStreak(); } catch (e) {} }, 900);
      const kids = [...box.children].filter(el => el.id && el.tagName !== 'STYLE');
      const shown = kids.filter(el => !el.classList.contains('hidden'));
      const small = [];
      kids.forEach(el => {
        const cat = CAT_OF[el.id] || 'life', want = 't-' + cat;
        ['t-money', 't-kid', 't-fun', 't-world', 't-life'].forEach(c => { if (c !== want && el.classList.contains(c)) el.classList.remove(c); });
        if (el.classList.contains('card') && !el.classList.contains(want)) el.classList.add(want);
        const ord = String(Math.round(tileOrder(el.id) * 10)); if (el.style.order !== ord) el.style.order = ord;
        const isC = TILE_COMPACT.has(el.id); if (el.classList.contains('tile-c') !== isC) el.classList.toggle('tile-c', isC);
        const b = el.children.length === 2 && el.children[1].matches('a.tile-body') ? el.children[1] : null, isS = isC || TILE_HALF.has(el.id) || (!TILE_WIDE.has(el.id) && b && el.textContent.trim().length < 115);
        const isA = isS && !!b; if (el.classList.contains('tile-a') !== isA) el.classList.toggle('tile-a', isA);
        if (isS && shown.includes(el) && inTab(el, tileF)) small.push(el);
        const off = !inTab(el, tileF);
        if (el.classList.contains('f-off') !== off) el.classList.toggle('f-off', off);
      });
      small.sort((x, y) => (+x.style.order || 200) - (+y.style.order || 200));
      // 짝 카드가 둘 다 보이면 반드시 같은 줄에: 앞에 짝 없는 반쪽이 하나 남아 있으면 그걸 한 줄로
      const inPair = el => TILE_PAIRS.some(p => p.includes(el.id));
      for (let i = 0; i < small.length; i++) {
        const pr = TILE_PAIRS.find(p => p[0] === small[i].id); if (!pr || !small.some(x => x.id === pr[1])) continue;
        if (i % 2 === 1) {
          const prev = small[i - 1], j = small.findIndex((x, k) => k > i + 1 && !inPair(x));
          // 앞의 외톨이가 꼭 반쪽이어야 하는 카드(타이머 등)면 뒤쪽 짧은 카드 하나를 끌어와 옆에 붙이고, 아니면 외톨이를 한 줄로
          if (TILE_HALF.has(prev.id) && !inPair(prev) && j > 0) { const [m] = small.splice(j, 1); m.style.order = String(+prev.style.order + 1); small.splice(i, 0, m); i++; }
          else { small.splice(i - 1, 1); i--; }
        }
        i++;
      }
      // 반쪽 타일이 홀수면 마지막 하나는 한 줄 전체로
      kids.forEach(el => { const s2 = small.includes(el) && !(small.length % 2 === 1 && el === small[small.length - 1]); if (el.classList.contains('tile-s') !== s2) el.classList.toggle('tile-s', s2); });
      const cnt = c => shown.filter(el => inTab(el, c)).length;
      document.getElementById('tileChips').innerHTML = TILE_CHIPS.map(([c, l]) => { const n = cnt(c); return n || c === tileF ? `<span role="button" tabindex="0" onclick="setTileF('${c}')" class="cursor-pointer shrink-0 px-3.5 py-2 rounded-full text-[13px] font-extrabold whitespace-nowrap ${tileF === c ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 border border-slate-200'}">${l} <span class="${tileF === c ? 'text-white/70' : 'text-slate-500'}">${n}</span></span>` : ''; }).join('');
      setTimeout(() => { tileBusy = false; }, 0);
    }
    // 접힌 카드(날씨·명언 등)를 누르면 자리는 그대로 두고 아래에서 올라오는 창으로 크게 보기 — 카드 자체를 잠깐 옮겼다가 닫으면 제자리로
    let tileSheetEl = null, tileSheetMark = null;
    document.getElementById('tiles').addEventListener('click', e => {
      if (e.target.closest('a,button,input,select,textarea,[role=button],label,summary')) return;
      const el = e.target.closest('#tiles > section'); if (!el || !el.classList.contains('tile-c')) return;
      openTileSheet(el);
    });
    function openTileSheet(el) {
      closeTileSheet();
      const wrap = document.createElement('div'); wrap.id = 'tileSheet'; wrap.className = 'fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-2';
      wrap.style.background = 'rgba(2,6,23,.6)';
      wrap.innerHTML = '<div class="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl" style="overscroll-behavior:contain"><div class="flex justify-end mb-1"><button type="button" onclick="closeTileSheet()" aria-label="닫기" class="w-9 h-9 rounded-full bg-white/90 text-slate-700 font-extrabold">✕</button></div><div data-slot></div></div>';
      wrap.addEventListener('click', ev => { if (ev.target === wrap) closeTileSheet(); });
      tileSheetMark = document.createComment('tile'); el.replaceWith(tileSheetMark);
      el.classList.remove('tile-c', 'tile-s'); el.style.order = '';
      wrap.querySelector('[data-slot]').appendChild(el); document.body.appendChild(wrap); document.body.style.overflow = 'hidden';
      tileSheetEl = el;
    }
    function closeTileSheet() {
      const w = document.getElementById('tileSheet'); if (!w) return;
      if (tileSheetEl && tileSheetMark) tileSheetMark.replaceWith(tileSheetEl);
      tileSheetEl = tileSheetMark = null; w.remove(); document.body.style.overflow = ''; tileize();
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTileSheet(); });
    // 📰 브리핑 탭엔 세상 소식 + 지금 할 것(TILE_P 1단계: 일정·출퇴근·타이머·하루 마감·분리수거·어린이집 등)과 아픈 곳도 같이 (원래 탭에도 그대로)
    // 브리핑으로 옮긴 '지금 할 것' — 원래 탭엔 안 나옴, 겹치지 않게 (사용자 요청 2026-12-04)
    const BRIEF_ONLY = new Set(['apptCard', 'commuteCard', 'timer', 'parcelCard']);
    const inTab = (el, t) => { const c = BRIEF_ONLY.has(el.id) ? 'world' : (CAT_OF[el.id] || 'life'); return t === 'all' || c === t; };
    function setTileF(c) { tileF = c; localStorage.setItem('today_tile_f_v1', c); tileize(); }
    let tileRaf = 0; new MutationObserver(() => { if (tileBusy) return; cancelAnimationFrame(tileRaf); tileRaf = requestAnimationFrame(tileize); }).observe(document.getElementById('tiles'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    // ---------- ⭐ 자주 쓰는 화면 아이콘 (메뉴의 ⭐ 자주 쓰는 것 + 기본) ----------
    const QI_BASE = [['./', '📒', '가계부'], ['./schedule.html', '📅', '일정'], ['./todo.html', '✅', '할 일'], ['./subway.html', '🚇', '지하철'], ['./kid.html', '👶', '아이'], ['./serial.html', '📖', '연재'], ['./saju.html', '🀄', '운세'], ['./photoday.html', '📷', '한 장'], ['./weather.html', '🌤️', '날씨']];
    const QI_BG = ['#eef2ff', '#ecfdf5', '#fef3c7', '#fdf2f8', '#eff6ff', '#fff7ed', '#f5f3ff', '#f0fdfa', '#fef2f2'], QI_BGD = ['#272b52', '#0f2e26', '#33290f', '#35172a', '#12233f', '#33210f', '#241d42', '#0f2c2a', '#3a1717'];
    function renderQuickIcons() {
      const fav = [...document.querySelectorAll('#sideNav .nav-fav a')].map(a => { const t = [...a.childNodes].filter(n => !(n.classList && (n.classList.contains('nav-ed') || n.textContent.trim() === '📌'))).map(n => n.textContent).join(' ').replace(/📌/g, '').replace(/\s+/g, ' ').trim(), m = t.match(/^(\S+)\s+(.*)$/); return m ? [a.getAttribute('href'), m[1], m[2].replace(/\s*\d+$/, '')] : null; }).filter(Boolean);
      const seen = new Set(), list = [];
      [...fav, ...QI_BASE].forEach(x => { const k = (x[0] || '').replace(/^\.\//, '').replace(/[?#].*$/, '') || 'index.html'; const k2 = k === '' ? 'index.html' : k; if (seen.has(k2) || list.length >= 9) return; seen.add(k2); list.push(x); });
      const dk = document.documentElement.classList.contains('dark');
      document.getElementById('quickIcons').innerHTML = list.map((x, i) => `<a href="${esc(x[0])}"><span class="qi" style="background:${(dk ? QI_BGD : QI_BG)[i % 9]}">${esc(x[1])}</span><span class="ql">${esc(x[2])}</span></a>`).join('')
        + `<a href="#" onclick="event.preventDefault(); window.openMenuMap ? openMenuMap() : openSideNav()"><span class="qi" style="background:${dk ? '#1f2937' : '#f1f5f9'}">☰</span><span class="ql">전체</span></a>`;
    }
    new MutationObserver(() => renderQuickIcons()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (document.readyState === 'complete') setTimeout(renderQuickIcons, 50); else window.addEventListener('load', () => setTimeout(renderQuickIcons, 50));
    let busy = false;
    async function refreshAll() {
      if (busy) return; busy = true; document.getElementById('refreshBtn').style.opacity = '.5';
      renderHello(); renderStreak(); renderWrapCard(); renderMindCard(); renderCommuteCard(); renderWeekCard(); renderSeasonCard(); renderTermCard(); renderExploreCard(); renderTrendCard(); renderTaxCard(); renderSajuCard(); renderIvCard(); renderMandalCard(); renderHeadCard(); renderApptCard(); renderClosetCard(); renderCapsuleCard(); renderRipenCard(); renderSerialCard(); renderTarotCard(); renderPetCard(); renderNewsCard(); renderMailCard(); renderReelCard(); renderDocsCard(); renderMedsCard(); renderPackCard(); renderLendCard(); renderCheckupCard(); renderFridayCard(); renderDayCard(); renderBossCard(); renderWeekendCard(); renderBingoCard(); renderCountryCard(); renderDdays(); if (quoteIdx == null) renderQuote(); renderLunch(); renderGifts(); renderTrip(); renderParking(); renderGames(); renderFever(); renderSticker(); renderKidsay(); renderDaycare(); renderGoalsCard(); renderWishCard(); renderFridgeCard(); renderRenewCard(); renderParcelCard(); renderVoiceCard(); renderRecapCard(); renderBackupCard(); renderBillsCard(); renderSantaCard(); renderWorklogCard(); renderOtakuCard(); renderTicketCard(); renderLoanCard(); renderMealCard(); renderPhotodayCard(); renderAllowCard(); renderSkyCard(); renderRoutineCard(); renderWorkoutCard(); renderMkEvents(); renderSubs(); renderSupplies(); renderWarranty(); renderBadgeCard(); renderConquerCard(); renderDevqCard(); renderAwardsCard(); renderSavingsCard(); renderPointsCard(); renderBenefitCard(); renderLeave(); renderTrash(); renderWeekly(); renderTimer(); renderHealth(); renderSleep(); renderMood(); renderCeremony(); renderGroupbuy(); renderFood(); renderHabits(); renderTodo(); if (!document.activeElement || document.activeElement.id !== 'diaryText') renderDiary(); renderPhrase(); renderMoney();
      tileize();
      await Promise.all([loadWeather(), loadSubway(), loadMarket(), loadLotto(), loadLottoWin(), loadPension()]);
      busy = false; tileize(); document.getElementById('refreshBtn').style.opacity = '';
    }
    setInterval(tick, 1000);
    setInterval(() => { if (document.visibilityState === 'visible') loadSubway(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { renderHello(); renderStreak(); renderMoney(); loadSubway(); } });

    function openSideNav() { document.getElementById('sideNav').classList.add('open'); document.getElementById('sideNavBackdrop').classList.add('open'); }
    function closeSideNav() { document.getElementById('sideNav').classList.remove('open'); document.getElementById('sideNavBackdrop').classList.remove('open'); }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSideNav(); });
    function toggleDark() {
      const on = !isDark(); document.documentElement.classList.toggle('dark', on);
      try { localStorage.setItem('argon_dark_mode', String(on)); } catch (e) {}
      document.getElementById('darkBtn').textContent = on ? '☀️ 라이트 모드' : '🌙 다크 모드';
    }
    document.getElementById('darkBtn').textContent = isDark() ? '☀️ 라이트 모드' : '🌙 다크 모드';
    renderStart(); refreshAll();
