// 오늘 화면 타일 보드 및 빠른 메뉴 아이콘
    // ---------- 🧱 타일 보드: 짧은 카드는 반쪽 타일, 긴 카드는 한 줄 전체 · 종류별 색 · 위 칩으로 골라 보기 ----------
    const TILE_CAT = {
      money: ['lendCard', 'gifts', 'subs', 'warranty', 'savingsCard', 'pointsCard', 'benefitCard', 'money', 'billsCard', 'loanCard', 'lotto', 'pension', 'taxCard', 'groupbuy', 'wishCard', 'renewCard', 'market', 'mkev'],
      kid: ['checkupCard', 'reelCard', 'fever', 'sticker', 'kidsay', 'daycare', 'voiceCard', 'santaCard', 'allowCard', 'countryCard', 'bingoCard', 'ivCard', 'mailCard'],
      fun: ['bossCard', 'games', 'badgeCard', 'conquerCard', 'devqCard', 'awardsCard', 'serialCard', 'tarotCard', 'sajuCard', 'combinedFortuneCard', 'petCard', 'otakuCard', 'ticketCard', 'weekendCard', 'exploreCard'],
      world: ['medsCard', 'lottoWin', 'lunch', 'fridayCard', 'dayCard', 'ddays', 'headCard', 'weather', 'subway', 'newsCard', 'skyCard', 'trendCard', 'termCard']
    };
    const CAT_OF = {}; Object.entries(TILE_CAT).forEach(([c, ids]) => ids.forEach(id => { CAT_OF[id] = c; }));
    // (2026-12-04) '전체'는 빼고 탭처럼 하나씩 — 맨 앞 📰 브리핑(뉴스·날씨·D-Day·명언·점심·지하철)이 기본
    const TILE_CHIPS = [['world', '📰 브리핑'], ['life', '🏠 생활'], ['money', '💰 돈'], ['kid', '👶 아이'], ['fun', '🎮 재미']];
    const TILE_WIDE = new Set(['lottoWin', 'fridayCard', 'dayCard', 'routineCard', 'timer', 'lunch', 'headCard', 'ddays', 'quote', 'weather', 'subway', 'phrase', 'habits', 'todo', 'diary', 'money', 'market', 'mkev', 'commuteCard', 'weekCard', 'seasonCard', 'apptCard', 'termCard', 'combinedFortuneCard']);
    // 중요한 순서: 1 지금 할 것 → 2 오늘 알림·마감 → 3 기록·정보 → 4 매일 같은 것·재미 (같은 단계 안에선 원래 순서)
    const TILE_P = {
      1: ['commuteCard', 'wrapCard', 'apptCard', 'timer', 'subway', 'daycare', 'trash', 'fever', 'mindCard', 'parking', 'mood', 'sleep', 'weekCard', 'worklogCard', 'mealCard', 'photodayCard', 'allowCard', 'ticketCard', 'parcelCard', 'leave', 'ceremony', 'todo'],
      3: ['headCard', 'weather', 'habits', 'diary', 'money', 'ddays'],
      4: ['serialCard', 'tarotCard', 'sajuCard', 'combinedFortuneCard', 'countryCard', 'devqCard', 'conquerCard', 'lunch', 'sticker', 'quote', 'phrase', 'lotto', 'pension', 'workoutCard', 'food', 'kidsay', 'market', 'mkev', 'games', 'otakuCard', 'skyCard', 'bingoCard', 'petCard', 'badgeCard']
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
      if (id === 'combinedFortuneCard') return TILE_PAIR_ORD.sajuCard + 1;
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
    window.addEventListener('dd:sidenav-ready', () => renderQuickIcons());
    if (document.readyState === 'complete') setTimeout(renderQuickIcons, 50); else window.addEventListener('load', () => setTimeout(renderQuickIcons, 50));
