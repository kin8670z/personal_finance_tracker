// 🧸 아이 모드 (kidmode.html, 기기별 kidmode_v1): 잠겨 있으면 허락한 화면만 — 나머지는 아이 모드 화면으로 돌려보내고 메뉴를 숨김
(function () {
  try {
    const km = JSON.parse(localStorage.getItem('kidmode_v1') || 'null'); if (!km || !km.on) return;
    const f = location.pathname.split('/').pop() || 'index.html', ok = ['kidmode.html'].concat(km.pages || ['piano.html', 'storybook.html', 'blocks.html', 'dressup.html', 'drawing.html', 'songs.html', 'paint.html']);
    if (!ok.includes(f)) { location.replace('./kidmode.html'); return; }
    document.documentElement.classList.add('kid-lock');
    const st = document.createElement('style');
    st.textContent = '.kid-lock #sideNav,.kid-lock #sideNavBackdrop,.kid-lock [onclick="openSideNav()"],.kid-lock #hubHead{display:none!important}.kid-lock #kidHome{display:flex}';
    document.head.appendChild(st);
    const add = () => { if (f === 'kidmode.html' || document.getElementById('kidHome')) return; const a = document.createElement('a'); a.id = 'kidHome'; a.href = './kidmode.html'; a.textContent = '🧸'; a.setAttribute('aria-label', '아이 모드 처음으로'); a.style.cssText = 'position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:60;width:52px;height:52px;border-radius:999px;background:#fde68a;align-items:center;justify-content:center;font-size:28px;box-shadow:0 4px 14px rgba(0,0,0,.2);text-decoration:none'; document.body.appendChild(a); };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', add) : add();
    // 머리글 '오늘 화면으로' 링크 등은 눌러도 위에서 돌려보냄
  } catch (e) {}
})();
// 🌗 화면 테마 (DNDN-UI-AUDIT-01 2단계): 🖥️ 시스템 · ☀️ 라이트 · 🌙 다크
// - 고른 값은 이 기기에만: dd_theme_mode_v1 (argon_ 이 아니라 sync.js 동기화 대상은 아님; backup.html 전체 백업은 NOSAVE 외 키라 포함됨)
// - 저장 값이 없으면 기기(OS) 설정, 옛 argon_dark_mode 'true'/'false'는 직접 고른 값으로 읽음 (옛 버전·롤백용으로 같이 맞춰 둠)
// - 첫 그림 전 적용은 각 화면 <head>의 data-dd-theme-boot 스크립트가 같은 규칙으로 함 → 여기는 바꾸기·다른 탭·기기 설정 변경 담당
// - 실제 색이 바뀔 때만 화면의 toggleDark()(차트·캔버스 다시 그리기)를 한 번 부르고 dd:themechange 이벤트를 보냄
(function () {
  const KEY = 'dd_theme_mode_v1', LEGACY = 'argon_dark_mode', MODES = ['system', 'light', 'dark'];
  const NAME = { system: '시스템', light: '라이트', dark: '다크' }, ICON = { system: '🖥️', light: '☀️', dark: '🌙' };
  const root = document.documentElement;
  let store = null; try { store = window.localStorage; } catch (e) {}
  const mq = (() => { try { return window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { return null; } })();
  let memory = null;   // 저장이 안 될 때 이 화면에서만 쓰는 선택
  const get = k => { try { return store ? store.getItem(k) : null; } catch (e) { return null; } };
  function read() {
    if (memory) return { mode: memory, source: 'memory' };
    const v = get(KEY), l = get(LEGACY);
    if (MODES.includes(v)) return { mode: v, source: 'saved' };
    if (l === 'true' || l === 'false') return { mode: l === 'true' ? 'dark' : 'light', source: 'legacy' };
    return { mode: 'system', source: v == null ? 'default' : 'invalid' };
  }
  const systemDark = () => !!(mq && mq.matches);
  const resolve = mode => mode === 'dark' || (mode === 'system' && systemDark());
  function paint(dark, mode) {
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.setAttribute('data-theme-mode', mode);
    document.querySelectorAll('meta[name="theme-color"][data-dd-theme]').forEach(m => { m.content = dark ? '#0f172a' : '#f1f5f9'; });
  }
  // 화면마다 있는 toggleDark()가 다시 그리기를 맡는다. 그 안의 옛 키 쓰기는 이 순간만 막아서 저장 값을 흔들지 않는다.
  function redraw(dark) {
    const fn = window.toggleDark;
    if (typeof fn === 'function' && root.classList.contains('dark') !== dark) {
      const proto = window.Storage && Storage.prototype, orig = proto && proto.setItem;
      if (orig) proto.setItem = function (k, v) { if (this === store && k === LEGACY) return; return orig.apply(this, arguments); };
      try { fn(); } catch (e) {} finally { if (orig) proto.setItem = orig; }
    }
    root.classList.toggle('dark', dark);   // 화면 함수가 없거나 실패해도 색은 맞춘다
  }
  function apply(reason) {
    const st = read(), dark = resolve(st.mode), changed = root.classList.contains('dark') !== dark;
    if (changed) redraw(dark);
    paint(dark, st.mode);
    render();
    if (changed) { try { window.dispatchEvent(new CustomEvent('dd:themechange', { detail: { mode: st.mode, dark, reason } })); } catch (e) {} }
    return changed;
  }
  function set(mode) {
    if (!MODES.includes(mode)) return false;
    let saved = false;
    try {
      store.setItem(KEY, mode);
      if (mode === 'system') store.removeItem(LEGACY); else store.setItem(LEGACY, String(mode === 'dark'));
      saved = true; memory = null;
    } catch (e) { memory = mode; }
    apply('user');
    return saved;
  }
  const toggle = () => set(root.classList.contains('dark') ? 'light' : 'dark');
  // 다른 탭(같은 기기)에서 바꾼 값 따라가기 — 옛 버전 화면이 옛 키만 바꿨으면 그것을 마지막 선택으로 받아들임
  window.addEventListener('storage', e => {
    if (e.storageArea && store && e.storageArea !== store) return;
    if (e.key === null || e.key === KEY) { memory = null; apply('storage'); return; }
    if (e.key !== LEGACY) return;
    memory = null;
    if ((e.newValue === 'true' || e.newValue === 'false') && get(LEGACY) === e.newValue) {
      const want = e.newValue === 'true' ? 'dark' : 'light';
      if (get(KEY) !== want) { try { store.setItem(KEY, want); } catch (err) {} }
    }
    apply('storage');
  });
  const onSystem = () => { if (read().mode === 'system') apply('system'); };
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', onSystem); else if (mq.addListener) mq.addListener(onSystem); }
  window.addEventListener('pageshow', e => { if (e.persisted) apply('pageshow'); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply('visible'); });

  // ---- 공통 왼쪽 메뉴 아래 컨트롤 (nav.html을 못 불러온 셸 메뉴에도 같이 붙음) ----
  function css() {
    if (document.getElementById('ddThemeCss')) return;
    const c = document.createElement('style'); c.id = 'ddThemeCss';
    c.textContent = '#ddTheme,#ddTheme *{box-sizing:border-box}#ddTheme{margin:.25rem 0 .375rem;padding:.5rem;border:1px solid #e2e8f0;border-radius:.875rem;background:#f8fafc;color:#334155}'
      + '#ddTheme .ddt-head{display:flex;align-items:center;justify-content:space-between;gap:.375rem;margin-bottom:.375rem}'
      + '#ddTheme .ddt-title{font-size:12px;font-weight:800;color:#334155}'
      + '#ddTheme button{font-size:12px!important;line-height:1.2;font-weight:800;border-radius:.625rem;cursor:pointer;-webkit-tap-highlight-color:transparent}'
      + '#ddTheme #darkBtn{min-width:44px;min-height:44px;padding:.5rem .625rem;border:1px solid #cbd5e1;background:#fff;color:#334155;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center}'
      + '#ddTheme .ddt-seg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.25rem;padding:.1875rem;border-radius:.75rem;background:#e2e8f0}'
      + '#ddTheme .ddt-seg button{min-width:44px;min-height:44px;padding:.25rem .125rem;border:1px solid transparent;background:transparent;color:#475569;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}'
      + '#ddTheme .ddt-seg button[aria-checked="true"]{background:#fff;color:#3730a3;border-color:#6366f1;box-shadow:0 1px 2px rgba(15,23,42,.12)}'
      + '#ddTheme button:focus-visible{outline:2px solid #4f46e5;outline-offset:2px}'
      + '#ddTheme .ddt-note{margin-top:.375rem;font-size:11px;font-weight:700;line-height:1.35;color:#475569}'
      + 'html.dark #ddTheme{background:#0f172a;border-color:#334155;color:#e2e8f0}html.dark #ddTheme .ddt-title{color:#e2e8f0}'
      + 'html.dark #ddTheme #darkBtn{background:#1e293b;border-color:#475569;color:#f1f5f9}'
      + 'html.dark #ddTheme .ddt-seg{background:#1e293b}html.dark #ddTheme .ddt-seg button{color:#cbd5e1}'
      + 'html.dark #ddTheme .ddt-seg button[aria-checked="true"]{background:#312e81;color:#fff;border-color:#a5b4fc}'
      + 'html.dark #ddTheme button:focus-visible{outline-color:#a5b4fc}html.dark #ddTheme .ddt-note{color:#cbd5e1}';
    document.head.appendChild(c);
  }
  function render() {
    const box = document.getElementById('ddTheme'); if (!box) return;
    const st = read(), dark = root.classList.contains('dark');
    box.querySelectorAll('[data-theme-pick]').forEach(b => {
      const on = b.getAttribute('data-theme-pick') === st.mode;
      b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    });
    const btn = box.querySelector('#darkBtn');
    if (btn) {
      btn.textContent = dark ? '☀️ 라이트로' : '🌙 다크로';
      btn.setAttribute('aria-label', `지금 ${dark ? '다크' : '라이트'} 화면. 누르면 ${dark ? '라이트' : '다크'}로 바로 바꿔요`);
    }
    const now = `지금 ${dark ? '🌙 다크' : '☀️ 라이트'} 화면`;
    const why = st.source === 'memory' ? '이 기기에 저장이 안 돼 이 화면에서만 적용돼요'
      : st.mode === 'system' ? (st.source === 'invalid' ? '저장 값을 읽지 못해 기기 설정을 따라요' : '기기(시스템) 설정을 따라요')
      : '직접 고른 테마예요';
    const note = box.querySelector('.ddt-note'); if (note && note.textContent !== now + ' · ' + why) note.textContent = now + ' · ' + why;
  }
  function mount() {
    const nav = document.getElementById('sideNav'); if (!nav) return;
    if (nav.querySelector('#ddTheme')) { render(); return; }
    css();
    const box = document.createElement('div'); box.id = 'ddTheme';
    box.innerHTML = '<div class="ddt-head"><span id="ddThemeTitle" class="ddt-title">🌗 화면 테마</span><button type="button" id="darkBtn"></button></div>'
      + '<div class="ddt-seg" role="radiogroup" aria-labelledby="ddThemeTitle">'
      + MODES.map(m => `<button type="button" role="radio" data-theme-pick="${m}" aria-checked="false"><span aria-hidden="true">${ICON[m]}</span><span>${NAME[m]}</span></button>`).join('')
      + '</div><p class="ddt-note" aria-live="polite"></p>';
    box.querySelector('#darkBtn').addEventListener('click', toggle);
    const picks = [...box.querySelectorAll('[data-theme-pick]')];
    picks.forEach((b, i) => {
      b.addEventListener('click', () => set(b.getAttribute('data-theme-pick')));
      b.addEventListener('keydown', e => {
        const k = e.key, step = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 0;
        const j = k === 'Home' ? 0 : k === 'End' ? picks.length - 1 : step ? (i + step + picks.length) % picks.length : -1;
        if (j < 0) return;
        e.preventDefault(); set(picks[j].getAttribute('data-theme-pick')); picks[j].focus();
      });
    });
    // 옛 nav.html의 다크 버튼 자리(있으면)에 넣고, 없으면 메뉴 맨 아래 묶음의 버전 버튼 앞에
    const old = nav.querySelector('#darkBtn');
    let foot = nav.querySelector('.mt-auto');
    if (old) old.replaceWith(box);
    else {
      if (!foot) { foot = document.createElement('div'); foot.className = 'mt-auto pt-3 border-t border-slate-100'; nav.appendChild(foot); }
      const ver = foot.querySelector('#versionNavBtn');
      ver ? foot.insertBefore(box, ver) : foot.appendChild(box);
    }
    render();
  }
  window.DDTheme = { KEY, LEGACY, MODES, read, resolve, set, toggle, apply, mount, state: () => Object.assign(read(), { dark: root.classList.contains('dark'), system: systemDark() ? 'dark' : 'light' }) };
  apply('init');   // 머리 스크립트가 없는 옛 캐시 화면이어도 여기서 한 번 맞춤
})();
// 홈 화면 앱 설치 (가계부·주식 현황 공통)
// - 서비스 워커 등록
// - 사이드 메뉴에 "📲 홈 화면에 앱 설치" 버튼 추가 (이미 앱으로 열었으면 숨김)
// - 안드로이드 크롬: 설치 창 바로 띄우기 / 아이폰·기타: 방법 안내
(function () {
  // 모든 화면에서 공통 사이드 메뉴를 불러온다. fetch 중에도 메뉴 버튼이 안전하게 동작하도록 작은 셸을 먼저 만든다.
  const navHost = document.getElementById('sharedNav');
  const fallbackNav = '<div id="sideNavBackdrop" onclick="closeSideNav()" class="fixed inset-0 bg-slate-900/40 z-40"></div>'
    + '<nav id="sideNav" aria-label="페이지 이동" class="fixed top-0 left-0 bottom-0 w-64 max-w-[80vw] bg-white border-r border-slate-200 z-50 p-4 flex flex-col gap-1 shadow-xl" style="padding-top: max(1rem, env(safe-area-inset-top));">'
    + '<div class="flex items-center justify-between mb-3"><p class="dd-nav-title text-sm font-extrabold text-slate-900">💛 든든</p><button type="button" onclick="closeSideNav()" class="text-slate-400 text-lg font-bold px-2" aria-label="메뉴 닫기">✕</button></div>'
    + '<a href="./today.html" class="nav-item flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100">☀️ <span>오늘</span></a>'
    + '<a href="./" class="nav-item flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100">💰 <span>가계부</span></a></nav>';
  function setMenuOpen(open) {
    navHost?.querySelector('#sideNav')?.classList.toggle('open', open);
    navHost?.querySelector('#sideNavBackdrop')?.classList.toggle('open', open);
  }
  if (navHost) {
    // These layout defaults apply even while the CDN loads. Page styles take precedence.
    const style = document.createElement('style');
    style.textContent = `
      :where(#sharedNav > #sideNav) { position: fixed; inset: 0 auto 0 0; width: min(16rem, 80vw);
        z-index: 50; padding: 1rem; overflow-y: auto; background: white; transform: translateX(-100%);
        transition: transform .22s ease; }
      :where(#sharedNav > #sideNav.open) { transform: translateX(0); }
      .dark :where(#sharedNav) #sideNav { background-color: #1e293b; color: #f1f5f9; }
      .dark :where(#sharedNav) #sideNav .dd-nav-title { color: #f1f5f9; }
      :where(#sharedNav > #sideNavBackdrop) { position: fixed; inset: 0; z-index: 40;
        background: rgba(15, 23, 42, .4); opacity: 0; pointer-events: none; transition: opacity .2s ease; }
      :where(#sharedNav > #sideNavBackdrop.open) { opacity: 1; pointer-events: auto; }
      @media (prefers-reduced-motion: reduce) {
        :where(#sharedNav > #sideNav, #sharedNav > #sideNavBackdrop) { transition: none; }
      }`;
    document.head.prepend(style);
    navHost.innerHTML = fallbackNav;
    if (typeof window.openSideNav !== 'function') window.openSideNav = () => setMenuOpen(true);
    if (typeof window.closeSideNav !== 'function') {
      const close = () => setMenuOpen(false);
      window.closeSideNav = close;
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && window.closeSideNav === close) close();
      });
    }
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  let deferred = null;

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; const b = document.getElementById('installAppBtn'); if (b) b.remove(); });

  function guide() {
    const steps = isIOS
      ? ['Safari 아래쪽 <b>공유 버튼</b>(네모에 위쪽 화살표)을 눌러요', '목록에서 <b>홈 화면에 추가</b>를 눌러요', '오른쪽 위 <b>추가</b>를 누르면 끝!']
      : ['브라우저 오른쪽 위 <b>메뉴(⋮)</b>를 눌러요', '<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 눌러요', '<b>설치</b>를 누르면 끝!'];
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-[60] bg-slate-900/50 flex items-end sm:items-center justify-center p-3';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', '홈 화면에 앱 설치 방법');
    wrap.innerHTML = `<div class="card bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl">
        <div class="flex items-center gap-3 mb-3"><img src="icons/icon-192.png" alt="" class="w-11 h-11 rounded-xl"><div><p class="font-extrabold text-slate-900">홈 화면에 앱 설치</p><p class="text-xs text-slate-500">주소창 없이 앱처럼 열려요</p></div></div>
        <ol class="space-y-2 text-sm text-slate-700">${steps.map((s, i) => `<li class="flex gap-2"><span class="w-5 h-5 shrink-0 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">${i + 1}</span><span>${s}</span></li>`).join('')}</ol>
        ${isIOS && !/safari/i.test(ua) ? '<p class="text-[11px] text-amber-600 mt-3">카카오톡 등 앱 안에서 열었다면, 먼저 Safari로 열어주세요.</p>' : ''}
        <button type="button" class="mt-4 w-full py-2.5 bg-indigo-600 text-white font-bold rounded-xl">알겠어요</button>
      </div>`;
    const close = () => wrap.remove();
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.tagName === 'BUTTON') close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    document.body.appendChild(wrap);
    wrap.querySelector('button').focus();
  }

  async function install() {
    if (typeof closeSideNav === 'function') closeSideNav();
    if (deferred) {
      deferred.prompt();
      try { await deferred.userChoice; } catch (e) {}
      deferred = null;
      return;
    }
    guide();
  }

  function addButton() {
    const nav = document.getElementById('sideNav');
    if (!nav || standalone() || document.getElementById('installAppBtn')) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'installAppBtn';
    btn.className = 'w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-indigo-600 hover:bg-indigo-50';
    btn.textContent = '📲 홈 화면에 앱 설치';
    btn.addEventListener('click', install);
    let foot = nav.querySelector('.mt-auto');
    if (!foot) { foot = document.createElement('div'); foot.className = 'mt-auto pt-3 border-t border-slate-100'; nav.appendChild(foot); }
    foot.insertBefore(btn, foot.firstChild);
  }
  // 사이드 메뉴 맨 아래: 버전 · 업데이트 노트 (새 버전을 아직 안 봤으면 점 표시)
  const VERSION = '16.0';
  window.ARGON_VERSION = VERSION;
  function addVersion() {
    const nav = document.getElementById('sideNav');
    if (!nav || document.getElementById('versionNavBtn')) return;
    let foot = nav.querySelector('.mt-auto');
    if (!foot) { foot = document.createElement('div'); foot.className = 'mt-auto pt-3 border-t border-slate-100'; nav.appendChild(foot); }
    const seen = (() => { try { return localStorage.getItem('argon_seen_version'); } catch (e) { return null; } })();
    const btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'versionNavBtn';
    btn.className = 'w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center justify-between';
    btn.innerHTML = `<span>🆕 업데이트 노트</span><span class="flex items-center gap-1.5"><span class="text-[10px] font-extrabold text-indigo-600">v${VERSION}</span>${seen !== VERSION ? '<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>' : ''}</span>`;
    btn.addEventListener('click', () => {
      if (typeof openReleaseModal === 'function') { if (typeof closeSideNav === 'function') closeSideNav(); openReleaseModal(); }
      else location.href = './?notes=1';   // 업데이트 노트는 가계부 화면에 있음
    });
    foot.appendChild(btn);
  }
  // 아침 알림용: 알림 문구에 쓸 최소 데이터를 IndexedDB에 넣어둔다 (서비스 워커가 읽음 · 서버로 안 감)
  function saveBrief() {
    try {
      const L = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
      const g = L('argon_gift_v1'), d = L('argon_dday_v1'), t = L('argon_todo_v1'), kd = L('argon_kid_v1');
      const brief = {
        at: Date.now(),
        gifts: ((g && g.items) || []).filter(x => !x.used && x.exp).map(x => ({ n: x.name, s: x.store || '', exp: x.exp })).slice(0, 50),
        ddays: d ? (d.items || []).map(x => ({ n: x.name, e: x.emoji || '📅', date: x.date, y: !!x.yearly })).slice(0, 50)
          : [{ n: '크리스마스', e: '🎄', date: '2026-12-25', y: true }, { n: '새해', e: '🎆', date: '2027-01-01', y: true }, { n: '어린이날', e: '🎈', date: '2027-05-05', y: true }],
        todos: ((t && t.todos) || []).filter(x => !x.done).map(x => ({ n: x.text, due: x.due || '' })).slice(0, 50),
        shop: ((t && t.shop) || []).filter(x => !x.done).length,
        kids: ((kd && kd.kids) || []).map(x => ({ n: x.name, b: x.birth })),
        trip: (() => { const tr = L('argon_trip_v1'); return tr ? { trips: (tr.trips || []).map(x => ({ n: x.name, e: x.emoji, s: x.start, en: x.end, id: x.id })), stays: (tr.stays || []).map(x => ({ t: x.trip, n: x.name, in: x.in, inT: x.inT, out: x.out, outT: x.outT })) } : null; })(),
        games: ((L('argon_games_v1') || {}).fav || []).filter(f => f.d).map(f => ({ t: f.t, d: f.d })),
        tomica: Object.keys((L('argon_tomica_v1') || {}).own || {}).length,
        appt: [...((L('argon_med_appt_v1') || {}).items || []).filter(a => !a.done && a.at).map(a => ({ h: a.hosp, at: a.at, w: a.who || '' })), ...(window.DDSched ? DDSched.upcoming(((L('argon_schedule_v1') || {}).items || []).filter(a => a.kind === 'hosp'), 60) : ((L('argon_schedule_v1') || {}).items || []).filter(a => a.kind === 'hosp' && !a.done && a.date)).map(a => ({ h: a.hosp || a.place || a.title, at: `${a.date}T${a.time || '09:00'}`, w: a.who || '' }))].slice(-40),
        news: (h => h && Date.now() - h.at < 14 * 3600e3 && (L('argon_headlines_v1') || {}).today !== false ? { at: h.at, t: (h.top5 || []).slice(0, 2).map(i => i.t) } : null)(L('headlines_cache_v1')),
        ripen: ((L('argon_ripen_v1') || {}).items || []).filter(a => a.status === 'aging').map(a => ({ d: a.openAt, t: a.text.slice(0, 30) })).slice(0, 20),
        capsule: ((L('argon_capsule_v1') || {}).letters || []).filter(a => !a.openedAt).map(a => ({ d: a.openAt, t: a.title.slice(0, 24), to: a.to })).slice(0, 30),
        sched: (window.DDSched ? DDSched.upcoming(((L('argon_schedule_v1') || {}).items || []).filter(a => a.kind !== 'hosp'), 60) : ((L('argon_schedule_v1') || {}).items || []).filter(a => a.kind !== 'hosp' && !a.done && a.date)).map(a => ({ n: a.title, d: a.date, t: a.time || '' })).slice(-60),
        ceremony: ((L('argon_ceremony_v1') || {}).items || []).filter(x => x.dir === 'plan').map(x => ({ p: x.person, k: x.kind, d: x.date })),
        health: ((L('argon_health_v1') || {}).eps || []).filter(x => !x.end).map(x => ({ p: String(x.part).replace(/^\S+\s/, ''), s: x.start, w: x.who })),
        trash: ((L('argon_trash_v1') || {}).items || []).map(x => ({ n: String(x.name).replace(/^\S+\s/, ''), e: String(x.name).split(' ')[0], d: x.days || [] })),
        leave: ((L('argon_leave_v1') || {}).uses || []).filter(u => u.date >= new Date(Date.now() - 864e5).toISOString().slice(0, 10)).map(u => ({ d: u.date, k: u.kind })),
        supplies: ((L('argon_supplies_v1') || {}).items || []).map(x => ({ n: x.name, l: x.last, c: x.cycle })),
        subs: ((L('argon_subs_v1') || {}).items || []).filter(x => !x.off).map(x => ({ n: x.name, a: x.amt, nx: x.next, y: x.cyc === 'y', d: x.day, t: x.trial || '' })),
        warranty: ((L('argon_warranty_v1') || {}).items || []).filter(x => x.months).map(x => ({ n: x.name, d: x.date, m: x.months })),
        savings: ((L('argon_savings_v1') || {}).items || []).filter(x => !x.done && x.start && x.months).map(x => { const d = new Date(+x.start.slice(0, 4), +x.start.slice(5, 7) - 1 + x.months, +x.start.slice(8, 10)); return { n: x.name, e: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }; }),
        points: ((L('argon_points_v1') || {}).items || []).filter(x => x.exp).map(x => ({ n: x.name, e: x.exp })),
        daycare: (() => { const v = L('argon_daycare_v1') || {}, t = new Date(), td = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; return { items: (v.items || []).filter(i => i.date >= td && !i.done).map(i => ({ d: i.date, x: i.text })), weekly: (v.weekly || []).map(w => ({ days: w.days, x: w.text })) }; })(),
        earn: (() => { try { return ((JSON.parse(localStorage.getItem('stock_events_v1')) || {}).us || []).filter(e => e.kdate).map(e => ({ n: e.name || e.sym, d: e.kdate, t: e.ktime || '' })); } catch (e) { return []; } })(),
        wish: ((L('argon_wish_v1') || {}).items || []).filter(i => i.status === 'wait').map(i => { const [y, m, d] = i.added.split('-').map(Number), x = new Date(y, m - 1, d + (i.wait || 30)); return { n: i.name, d: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }; }),
        goals: (() => { const g = L('argon_goals_v1') || {}, y = g.years && g.years[new Date().getFullYear()]; return ((y || {}).goals || []).filter(x => x.due && !x.doneAt && !x.done).map(x => ({ n: x.title, d: x.due })); })(),
        groupbuy: ((L('argon_groupbuy_v1') || {}).items || []).filter(x => !x.status || x.status === 'wait').map(x => ({ n: x.name, o: x.open || '', c: x.close || '' })),
        fridge: ((L('argon_fridge_v1') || {}).items || []).filter(x => x.place !== 'freezer').map(x => ({ n: x.name, d: x.exp })),
        renew: ((L('argon_renew_v1') || {}).items || []).map(x => ({ n: x.name, d: x.date })),
        parcel: ((L('argon_parcel_v1') || {}).items || []).filter(x => !x.got && x.eta).map(x => ({ n: x.name, d: x.eta })),
        santa: (() => { const s = L('argon_santa_v1') || {}, ks = ((L('argon_kid_v1') || {}).kids) || []; return { b: (s.items || []).filter(i => i.status === 'bought').length, i: (s.items || []).filter(i => i.status === 'idea').length, bd: ks.filter(k => k.birth).map(k => ({ n: k.name, d: k.birth })) }; })(),
        otaku: (() => { const o = L('argon_otaku_v1') || {}; return { a: (o.anime || []).filter(a => !a.done && a.at).map(a => ({ n: a.ko || a.t, at: a.at, ep: a.ep, e: a.eps, dl: a.delay || 0 })), w: [] }; })(),
        tickets: ((L('argon_tickets_v1') || {}).items || []).filter(i => i.status === 'booked' || i.status === 'want').map(i => ({ n: i.title, s: i.status, d: i.date || '', t: i.time || '', o: i.open || '', u: i.until || '', f: i.from || '', k: i.kind || '', c: i.cancel || '', v: i.venue || '' })),
        loans: (() => { const by = {}; (((L('argon_kidbooks_v1') || {}).loans) || []).filter(l => !l.ret).forEach(l => by[l.due] = (by[l.due] || 0) + 1); return Object.entries(by).map(([d, n]) => ({ d, n })); })(),
        meal: (() => { const m = ((L('argon_meal_v1') || {}).days) || {}, t = new Date(), k = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`, d = m[k] || {}; return ['b', 'l', 'd'].map(x => (d[x] || []).map(y => y.t).join('·')).filter(Boolean); })(),
        allow: (() => { const a = L('argon_allowance_v1') || {}, ks = ((L('argon_kid_v1') || {}).kids) || []; return Object.entries(a.plan || {}).filter(([, p]) => p && p.amt).map(([k, p]) => ({ n: (ks.find(x => String(x.id) === k) || {}).name || '아이', day: p.day, amt: p.amt })); })(),
        sky: (() => { try { return JSON.parse(localStorage.getItem('sky_events_v1') || '[]'); } catch (e) { return []; } })(),
        place: L('argon_today_place_v1') || { name: '하남시', lat: 37.5393, lng: 127.2149 }
      };
      const rq = indexedDB.open('dd_notify', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { const db = rq.result; const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(brief, 'brief'); tx.oncomplete = () => db.close(); };
    } catch (e) {}
  }
  window.saveBrief = saveBrief;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveBrief(); });
  // 사이드 메뉴를 카테고리로 묶기 (오늘은 맨 위 그대로, 나머지는 접었다 펴는 그룹)
  // 🧺 메뉴 묶음 (사용자 요청 2026-12-04 '메뉴 다이어트'): 묶음은 메뉴에 한 줄, 들어가면 위쪽 탭 줄로 서로 오감 (화면·기록은 그대로)
  const HUBS = [
    ['day', '📔', '하루 기록', ['diary.html', 'mood.html', 'photoday.html', 'wrapup.html', 'dayreceipt.html']],
    ['review', '🔄', '돌아보기', ['weekly.html', 'wrapped.html', 'recap.html', 'timemachine.html', 'credits.html', 'tapestry.html', 'myage.html']],
    ['goal', '🎯', '목표', ['goals.html', 'mandal.html']],
    ['plan', '✅', '할 일·일정', ['todo.html', 'schedule.html', 'week.html', 'dday.html']],
    ['habit', '⏰', '하루 습관', ['routine.html', 'habits.html', 'timer.html', 'hydration.html', 'warmup.html', 'posture.html', 'fasting.html']],
    ['mind', '🌿', '마음 돌봄', ['mind.html', 'ripen.html', 'breathe.html', 'shredder.html', 'projector.html']],
    ['health', '💪', '건강', ['health.html', 'medical.html', 'sleep.html', 'workout.html', 'walk.html', 'meds.html', 'lablog.html']],
    ['kidrec', '👶', '성장·앨범', ['kid.html', 'firsts.html', 'growth.html', 'reel.html', 'timeline.html', 'pose.html']],
    ['kidtalk', '💭', '말·타임캡슐', ['kidsay.html', 'words.html', 'voice.html', 'interview.html', 'capsule.html', 'kidfaq.html', 'talkcard.html']],
    ['kidcare', '🩺', '어린이집·건강', ['daycare.html', 'fever.html', 'sos.html', 'sizes.html', 'outgrow.html', 'checkup.html', 'decibel.html']],
    ['kidlife', '🎈', '책·생활습관', ['kidbooks.html', 'allowance.html', 'sticker.html', 'santa.html']],
    ['kidplay', '🧸', '아이 놀이', ['kidmode.html', 'piano.html', 'songs.html', 'paint.html', 'drawing.html', 'storybook.html']],
    ['kidgame', '🪁', '가족 놀이', ['bingo.html', 'treasure.html', 'mystery.html', 'countries.html', 'origami.html', 'court.html', 'roadtrip.html']],
    ['ledger', '📒', '가계부', ['index.html', 'receipt.html', 'report.html', 'split.html', 'nospend.html']],
    ['out', '🧾', '나가는 돈', ['subs.html', 'bills.html', 'ceremony.html', 'tax.html', 'lend.html']],
    ['save', '🏦', '모으는 돈', ['assets.html', 'savings.html', 'stocks.html', 'points.html', 'benefits.html', 'whatif.html']],
    ['buy', '🛒', '살 것', ['prices.html', 'wish.html', 'groupbuy.html', 'calc.html', 'hourworth.html', 'myindex.html']],
    ['brief', '📡', '오늘 브리핑', ['weather.html', 'headlines.html', 'trend.html', 'sky.html', 'memes.html']],
    ['commute', '🚇', '출퇴근', ['subway.html', 'conquer.html', 'stations.html', 'leave.html', 'worklog.html', 'excuse.html']],
    ['food', '🍚', '먹거리', ['lunch.html', 'recipes.html', 'meal.html', 'fridge.html', 'food.html']],
    ['house', '🔔', '기한·알림', ['parcel.html', 'gift.html', 'warranty.html', 'renew.html', 'supplies.html']],
    ['homerec', '🧰', '집·차 기록', ['trash.html', 'stash.html', 'parking.html', 'car.html', 'docs.html', 'codes.html', 'toolkit.html']],
    ['home', '🏠', '우리 집', ['layout.html', 'closet.html', 'mailbox.html', 'news.html', 'awards.html', 'quiz.html', 'museum.html']],
    ['season', '🍂', '계절', ['seasons.html', 'advent.html', 'bucket.html', 'firstseason.html', 'seasonprep.html']],
    ['fortune', '🔮', '운세·복권', ['tarot.html', 'saju.html', 'lotto.html']],
    ['dd', '🐣', '든든이', ['pet.html', 'badges.html', 'mirror.html', 'rpg.html', 'alien.html', 'hall200.html']],
    ['friday', '🎉', '한 주 이벤트', ['dayquest.html', 'boss.html', 'gacha.html', 'multiverse.html', 'bet.html']],
    ['hobby', '🎮', '취미', ['arcade.html', 'mygames.html', 'games.html', 'anime.html', 'tomica.html', 'media.html', 'tickets.html']],
    ['taste', '🎖️', '나의 취향', ['tier.html', 'coffee.html', 'mystock.html', 'memoradio.html', 'bgm.html']],
    ['trip', '✈️', '여행·나들이', ['trip.html', 'weekend.html', 'places.html', 'visited.html', 'hood.html', 'fx.html', 'packing.html']],
    ['study', '📚', '공부', ['english.html', 'devquiz.html', 'dict.html', 'til.html', 'books.html']]
  ];
  const HUB_OF = {}; HUBS.forEach(h => h[3].forEach(f => { HUB_OF[f] = h[0]; }));
  const NAV_GROUPS = [
    ['daily', '☀️', '매일', ['hub:day', 'hub:review', 'hub:plan', 'hub:habit', 'hub:mind', 'hub:health', 'hub:goal', 'search.html', 'backup.html']],
    ['kid', '👶', '아이', ['hub:kidrec', 'hub:kidtalk', 'hub:kidcare', 'hub:kidlife', 'hub:kidplay', 'hub:kidgame']],
    ['money', '💰', '돈', ['hub:ledger', 'hub:out', 'hub:save', 'hub:buy']],
    ['life', '🏠', '생활', ['hub:brief', 'hub:season', 'hub:commute', 'hub:food', 'hub:house', 'hub:homerec', 'hub:home']],
    ['fun', '🎮', '취미·재미', ['serial.html', 'hub:taste', 'hub:friday', 'hub:fortune', 'hub:hobby', 'hub:dd']],
    ['trip', '✈️', '여행·공부', ['hub:trip', 'hub:study']]
  ];
  // 메뉴 검색용 다른 이름들 (메뉴 이름에 없는 말로 찾을 때)
  const NAV_KW = {
    'kidfaq.html': '아이 Q&A 북 가족 FAQ 질문 카드 엄마 아빠 만남 이름 태명 타임캡슐',
    'excuse.html': '정중한 거절 핑계 자판기 회식 모임 부탁 퇴근 카톡 멘트 복사',
    'myindex.html': '국밥 아아 지수 체감 물가 인플레이션 빅맥 지수 아메리카노 김밥 커트 가격 그래프',
    'warmup.html': '아침 30초 뇌 워밍업 암산 스트룹 테스트 순간 기억 6자리 출근길 컨디션',
    'bgm.html': '인생 BGM 자판기 상황별 음악 유튜브 플레이리스트 주크박스 월요병 육퇴 설거지 드라이브',
    'today.html': '오늘 홈 메인 브리핑', '': '가계부 지출 수입 돈 소비 카드 결제', 'index.html': '가계부 지출 수입 돈 소비 카드 결제', 'report.html': '리포트 소비 분석 통계 줄일 인사이트 예측 이번 달 속도 고정비 매달 나가는 돈 절약',
    'ceremony.html': '축의금 조의금 결혼 장례 부조 돌잔치', 'subs.html': '구독 넷플릭스 유튜브 정기결제 OTT 티빙 쿠팡', 'stocks.html': '주식 증권 코스피 코스닥 토스 관심종목 실적 공시 CPI FOMC 금리 이벤트 랭킹 인기검색 상승 하락 외국인 기관 업종 시장흐름 투자원칙', 'assets.html': '자산 순자산 계좌 예금',
    'hood.html': '동네 탐험 도감 놀이터 공원 도서관 빵집 카페 산책길 장소 도장 발견 지도 배지', 'stations.html': '지하철역 역 도감 정복 도장 노선 환승 하차 출퇴근 역 뽑기', 'tier.html': '티어표 티어 랭킹 순위 S A B C 점심 야식 메뉴 비교', 'coffee.html': '커피 카페 원두 아메리카노 라떼 드립 취향 커피값 맛 산미 바디', 'mystock.html': '내 주식 차트 주가 캔들 기분 수면 운동 지출 지수 시황 놀이',
    'paint.html': '그림 그리기 미술 색칠 색칠놀이 크레용 물감 도장 스케치 아이 그림 미술관', 'walk.html': '산책 걷기 GPS 지도 경로 트래킹 걸음 거리 동네 러닝 달리기 기록', 'reel.html': '영상 동영상 슬라이드쇼 사진 한 달 아이 음악 숏폼 공유', 'docs.html': '서류 등본 초본 가족관계증명서 정부24 발급 증명서 대출 이사 어린이집 원천징수 재직증명서 건강보험 자격득실 소득금액증명원 서류 지갑', 'origami.html': '종이접기 색종이 접기 학 비행기 강아지 고양이 컵 모자 딱지 만들기 아이 놀이', 'dayquest.html': '요일 컨셉 요일 미션 랜덤 이번 주 라인업 월요일 무지출 해봄 가족', 'boss.html': '보스 주간 보스전 게임 데미지 HP 최종 일격 칭호 금요일 불금', 'wrapped.html': '랩드 wrapped 결산 이번 주 한 주 스토리 통계 금요일', 'gacha.html': '가챠 뽑기 캡슐 도감 수집 금요일 불금 뽑기권', 'saju.html': '사주 팔자 운세 오늘의 운세 띠 오행 궁합 신년운세 토정비결 재물운', 'tax.html': '연말정산 세금 공제 13월의 월급 연금저축 IRP 고향사랑기부 의료비 영수증 홈택스 간소화', 'interview.html': '아이 인터뷰 연말 질문 대답 해마다 비교 녹음 목소리', 'mandal.html': '만다라트 신년 계획 목표 81칸 실천 새해 다짐', 'lotto.html': '복권 로또 연금복권 720 당첨 번호', 'weather.html': '날씨 기온 일출 일몰 미세먼지 비 눈 주간', 'subway.html': '지하철 출근 퇴근 열차 도착 막차',
    'lunch.html': '점심 메뉴 룰렛 밥 뭐먹지', 'recipes.html': '레시피 요리 반찬 국 찌개 냉장고 재료 집밥 만들기 저녁 뭐먹지', 'places.html': '맛집 장소 카페 식당', 'gift.html': '기프티콘 쿠폰 선물 바코드', 'groupbuy.html': '공구 공동구매 오픈 마감', 'parking.html': '주차 몇층',
    'stash.html': '물건 위치 어디뒀 보관', 'trash.html': '쓰레기 재활용 분리배출 음식물 페트', 'supplies.html': '필터 칫솔 교체 소모품 청소 주기', 'warranty.html': '보증 영수증 AS 가전 시리얼',
    'car.html': '차 자동차 주유 정비 엔진오일', 'leave.html': '연차 휴가 반차 공휴일 징검다리 쉬는날', 'diary.html': '일기 한줄 메모', 'mood.html': '기분 컨디션 감정', 'todo.html': '할일 장보기 체크리스트',
    'habits.html': '습관 물 운동 영양제 루틴', 'food.html': '칼로리 음식 식단 다이어트 식약처', 'timer.html': '타이머 뽀모도로 집중 휴식 스톱워치', 'sleep.html': '잠 수면 낮잠 기상',
    'timemachine.html': '타임머신 그날 과거 날짜 추억 회상 그때 몇년전 오늘 하루 돌아보기 기록 모아보기',
    'health.html': '아플때 통증 병원 약 허리 증상 몸', 'dday.html': '디데이 기념일 생일 카운트', 'trend.html': '트렌드 코리아 키워드 소비 트렌드 전망 알파쉽 김난도 나침반 방향', 'seasons.html': '절기 24절기 제철 음식 입춘 동지 계절', 'advent.html': '어드벤트 크리스마스 달력 12월 미션 아이', 'bucket.html': '버킷리스트 계절 할일 겨울 여름 놀거리 앨범', 'firstseason.html': '첫눈 첫 벚꽃 계절 처음 기록 비교', 'seasonprep.html': '계절 준비 체크리스트 보일러 가습기 에어컨 옷장 환절기', 'layout.html': '가구 배치 평면도 인테리어 이사 집 방 도면 소파 침대 놓기 치수', 'mind.html': '마음 정신건강 감정 감사 걱정 불안 우울 스트레스 응급 SOS 상담 자기돌봄 셀프케어 힐링 번아웃', 'words.html': '단어 말 언어 발달 첫마디 어휘 옹알이', 'outgrow.html': '작아진 옷 중고 당근 팔기 나눔 물려주기 정리 장난감', 'timeline.html': '연표 타임라인 추억 연대기 가족 역사 돌아보기', 'kidmode.html': '아이 모드 잠금 키즈 폰 넘겨주기 유아', 'whatif.html': '만약 절약 줄이기 커피 배달 시뮬레이션 계산기 아끼기 복리', 'wrapup.html': '하루 마감 정리 저녁 회고 무지출 일기 기분 내일 준비', 'week.html': '이번주 일주일 다가오는 챙길것 한눈에 캘린더 달력 주간 일정', 'receipt.html': '영수증 사진 찍기 OCR 글자 인식 가계부 자동', 'share.html': '공유 받기 링크 저장', 'weekly.html': '주간 리포트 이번주 정리 요약', 'wish.html': '위시리스트 사고싶은 충동구매 고민 30일 갖고싶은', 'workout.html': '운동 헬스 러닝 걷기 스트레칭 허리 홈트 만보', 'goals.html': '목표 버킷리스트 다짐 신년 회고 올해 계획', 'kid.html': '아이 성장 키 몸무게 예방접종',
    'fever.html': '열 체온 해열제 열나요', 'kidfaq.html': '아이 Q&A 북 가족 FAQ 질문 카드 엄마 아빠 만남 이름 태명 타임캡슐', 'excuse.html': '정중한 거절 핑계 자판기 회식 모임 부탁 퇴근 카톡 멘트 복사', 'myindex.html': '국밥 아아 지수 체감 물가 인플레이션 빅맥 지수 아메리카노 김밥 커트 가격 그래프', 'warmup.html': '아침 30초 뇌 워밍업 암산 스트룹 테스트 순간 기억 6자리 출근길 컨디션', 'bgm.html': '인생 BGM 자판기 상황별 음악 유튜브 플레이리스트 주크박스 월요병 육퇴 설거지 드라이브', 'decibel.html': '고양이 깨우지 마 실내 소음 신호등 데시벨 dB 층간소음 마이크 조용히 미션', 'tapestry.html': '색실 직조 아트 태피스트리 1년 365일 배경화면 PNG 제너레이티브', 'bet.html': '예측 시장 든든코인 베팅 배당률 적중률 촉 내기 목표', 'alien.html': '외계인 관찰 보고서 자연 다큐 비밀 요원 첩보문 지구인 주간 리포트', 'projector.html': '반딧불이 오로라 무드등 잠들기 전 수면등 오르골 펜타토닉 취침 타이머', 'shredder.html': '스트레스 분쇄기 소각 화 짜증 잊기 흑역사 블랙홀 파쇄 감정 해소', 'rpg.html': 'RPG 스탯 능력치 레벨 칭호 캐릭터 게임 레이더', 'court.html': '법정 판결 재판 논쟁 다툼 부부 싸움 판례 벌칙 가족 투표', 'dayreceipt.html': '영수증 하루 정리 감성 이미지 오늘 요약', 'memoradio.html': '라디오 주파수 추억 노래 음악 플레이리스트 레트로', 'multiverse.html': '평행우주 호외 신문 상상 만약 가상 기사', 'museum.html': '박물관 유물 전시 국보 추억 물건 수집 아카이브', 'credits.html': '엔딩 크레딧 영화 연말 한 해 결산 상영 여행 마무리', 'hourworth.html': '시급 시간 돈 환산 노동 배달비 가성비 계산 아까워', 'hall200.html': '200호 기념관 200 화면 탐험 모자이크 인증서 연대기 기념 최애 랭킹 업데이트 역사', 'memes.html': '밈 유행어 신조어 요즘말 MZ 퀴즈 말투 줄임말 트렌드', 'calc.html': '계산기 단가 할인 쿠폰 평수 평 제곱미터 계량 큰술 작은술 종이컵 마트 비교', 'nospend.html': '무지출 참은 돈 절약 챌린지 아낀 돈 방어 짠테크', 'checkup.html': '영유아 건강검진 예방접종 접종 검진 백신 독감 구강검진 소아과', 'codes.html': '와이파이 wifi QR 비밀번호 공동현관 택배함 관리사무소 주차 코드 번호', 'lend.html': '빌려준 빌린 대여 반납 돈 빌려 갚을 받을 물건', 'books.html': '독서 책 완독 문장 밑줄 인용 독서 타이머 진도', 'meds.html': '약 영양제 비타민 오메가3 유산균 복약 처방약 알람 복용 재구매', 'hydration.html': '물 수분 카페인 커피 마시기 음료 반감기 잠', 'packing.html': '짐 준비물 체크리스트 여행 캠핑 본가 기저귀 짐싸기', 'split.html': 'N빵 엔빵 정산 더치페이 모임 회비 송금 나누기 여행 경비', 'sos.html': '응급 비상 119 혈액형 알레르기 연락처 응급실 병원 아이 정보 카드', 'sticker.html': '칭찬 스티커 보상', 'kidsay.html': '어록 아이 말 대화', 'firsts.html': '아이 처음 첫 걸음마 순간 기록 해냈어요 칭찬 추억 특별한 일', 'daycare.html': '어린이집 유치원 준비물 알림장',
    'sizes.html': '사이즈 옷 신발 기저귀 치수', 'games.html': '게임 출시 발매 캘린더', 'ripen.html': '숙성 상자 고민 결정 보류 기다림 관점 바꾸기 카드 생각 정리', 'breathe.html': '숨 고르기 호흡 명상 심호흡 박스호흡 478 마음 진정 멈춤', 'songs.html': '노래방 노래 작곡 작사 가사 반주 동요 카라오케 부르기 내레이션 녹음 퇴사할게여 낮잠', 'capsule.html': '타임캡슐 편지 미래의 나 아이에게 편지 봉인', 'savings.html': '예금 적금 만기 이자 금리 저축 은행 갈아타기 파킹', 'points.html': '포인트 마일리지 소멸 지역화폐 상품권 멤버십 잔액 카드포인트', 'prices.html': '물가 장보기 가격 비교 단가 마트 쿠팡 최저가 우유 기저귀 장바구니', 'benefits.html': '육아 지원금 부모급여 아동수당 첫만남이용권 양육수당 보육료 바우처 복지로 정부24 혜택', 'badges.html': '업적 배지 뱃지 도전 기록 연속 달성 트로피', 'treasure.html': '보물찾기 보물 찾기 쪽지 힌트 수수께끼 아이 놀이 인쇄', 'quiz.html': '퀴즈 퀴즈쇼 가족 문제 맞히기 추억 게임', 'awards.html': '시상식 연말 상 트로피 수상 소감 올해의', 'conquer.html': '출퇴근 출근 퇴근 도장 지하철 통근 칭호 정복', 'devquiz.html': '개발 퀴즈 코딩 Vue PostgreSQL 오라클 Spring MyBatis 자바스크립트 공부', 'mystery.html': '추리 탐정 범인 쿠키 누가 먹었을까 단서 아이 게임', 'serial.html': '연재 소설 무협 면객 법정 추리 등대 회사원 판타지 이세계 차세대 SF 우주 식당 학원물 분실물 중세 판타지 기사 탑 등반 짐꾼 탁구 스포츠 불꽃 드라이브 조선 수사 사극 먹물과 발자국 먼치킨 삼류 무사 왕도 용사 모험 녹슨 검 초능력 능력자 5초 복수 사이다 레시피 역사 판타지 서라벌 별지기 신화 심리전 서스펜스 생존게임 이월 백화점 웹소설 웹툰 이야기 읽기 다음 화', 'tarot.html': '타로 타로카드 운세 오늘의 카드 점 메이저 아르카나', 'closet.html': '옷장 코디 옷 입혀보기 마네킹 스타일링 오늘 뭐 입지 패션 옷입히기', 'headlines.html': '뉴스 오늘의 뉴스 헤드라인 속보 TOP5 경제 IT 사회 국제', 'schedule.html': '일정 예약 약속 캘린더 달력 미용실 식당 정비 상담 스케줄', 'arcade.html': '게임방 오락실 고전게임 미니게임 테트리스 블록 벽돌깨기 뱀 점프 달리기 날갯짓 길건너기 먹보 미로 외계인 우주 슈팅 탁구 퐁 핀볼 스도쿠 2048 짝맞추기 지뢰찾기 숫자퍼즐 15퍼즐 하노이 숫자야구 직소 퍼즐 오목 오셀로 사목 커넥트포 체스 장기 강호 객잔 무협 RPG 옷입히기 인형 꾸미기 드레스업 솔리테어 프리셀 스파이더 카드 보드게임 방탈출 라이어 종치기 할리갈리 보석 숫자 타일 땅따먹기', 'tomica.html': '토미카 장난감 미니카 신차', 'media.html': '책 영화 드라마 애니 공연 콘텐츠 독서', 'mirror.html': '통계 습관 분석 리포트 칭호 나 사용 패턴', 'news.html': '신문 주간 뉴스 가족 소식 한 주 정리 인쇄 이번 주 나 주간 리포트 요약', 'pet.html': '펫 다마고치 키우기 든든이 캐릭터 병아리', 'mailbox.html': '쪽지 메모 우체통 편지 가족 메시지 칭찬', 'weekend.html': '주말 나들이 추천 계획 날씨 놀러 가기 갈만한 곳', 'bingo.html': '빙고 가족 미션 놀이 이번 달 할 일 도장', 'storybook.html': '그림책 동화 책 만들기 읽어주기 아이 그림 순간', 'piano.html': '피아노 실로폰 건반 동요 노래 악기 음악 아이', 'drawing.html': '그림 애니메이션 움직이기 아이 미술 스티커 영상', 'countries.html': '세계 나라 국기 지도 여행 여권 도장 인사 아이 공부', 'trip.html': '여행 숙소 일정 체크인', 'fx.html': '환율 달러 엔 유로 환전', 'english.html': '영어 회화 문장', 'japanese.html': '일본어 회화', 'dict.html': '사전 단어 뜻 국어', 'insight.html': '인사이트 분석 예측 월말 예산 초과 이상 지출 절약 시뮬레이션 할부 고정비 오른', 'routine.html': '하루 일과 타임라인 생활계획표 계획표 시간표 방학 루틴 24시간', 'sky.html': '밤하늘 별 별자리 달 행성 천체 유성우 월식 보름달 관측', 'meal.html': '식단 식단표 메뉴 저녁 뭐먹지 장보기 주간', 'photoday.html': '하루 한장 사진 일기 1일1사진 포토', 'allowance.html': '용돈 저금통 아이 돈 저축 목표 기입장', 'kidbooks.html': '아이 책 그림책 독서 100권 챌린지 읽어주기 도서관 반납 대출', 'tickets.html': '영화 예매 CGV 롯데시네마 메가박스 극장 공연 전시 팝업 팝업스토어 행사 축제 예매 티켓 뮤지컬 콘서트 연극 티켓팅 인터파크 예스24 좌석', 'anime.html': '애니 애니메이션 방영 신작 분기 방영표 요일 라프텔 넷플릭스 티빙 OTT', 'worklog.html': '업무일지 주간보고 회사 업무 일일보고 실적 계획 이슈 출근', 'growth.html': '성장 사진 아이 사진 매달 비교 키 컸다', 'santa.html': '산타 크리스마스 선물 생일 어린이날 장난감 갖고싶은', 'bills.html': '관리비 아파트 난방비 전기 수도 가스 고지서 공과금', 'search.html': '검색 찾기 전체 기록 어디 적었 언제', 'recap.html': '연말 결산 올해 1년 정리 회고 랩 wrapped 돌아보기', 'backup.html': '백업 복원 내보내기 폰 교체 기기 변경 저장 파일', 'fridge.html': '냉장고 유통기한 소비기한 식재료 우유 상함 버림', 'renew.html': '만료 갱신 여권 운전면허 적성검사 자동차보험 자동차검사 약정 휴대폰 인터넷', 'parcel.html': '택배 배송 운송장 도착 쿠팡 주문 조회', 'medical.html': '병원 약국 소아과 소아청소년과 진료시간 야간 휴일 달빛 이비인후과 응급', 'voice.html': '목소리 녹음 아이 타임캡슐 음성', 'til.html': 'TIL 오늘배운것 공부 개발 메모 잔디 기술', 'visited.html': '가본곳 지도 여행 시도 전국 지역 다녀온', 'mygames.html': '내게임 백로그 플레이 엔딩 게임기록 쌓아둔'
  };
  Object.assign(NAV_KW, {
    'roadtrip.html': '차 안 자동차 여행 가족 놀이 끝말잇기 폭탄 번호판 10 스무고개 창밖 빙고',
    'pose.html': '가족 사진 포즈 자판기 촬영 아이랑 커플 단체 사진 아이디어',
    'talkcard.html': '식탁 대화 질문 카드 가족 대화 아이 어록 밸런스 게임',
    'toolkit.html': '수평계 화면 자 전광판 생활 공구함 기울기 센서',
    'myage.html': '살아온 날 만 나이 태어난 지 며칠 행성 나이 천일 기념일',
    'posture.html': '눈 휴식 20-20-20 거북목 스트레칭 타이머 자세 목 어깨',
    'fasting.html': '공복 타이머 간헐적 단식 야식 방어 16:8 기록',
    'lablog.html': '건강검진 수치 혈압 혈당 콜레스테롤 검사 기록 그래프'
  });
  // 메뉴에 안 나오는 화면(다른 화면에서 들어감) — 🎊 200호 기념관 화면 수 세기에 씀
  const HIDDEN_SCREENS = ['japanese.html', 'share.html', 'serial-webtoon.html'];
  window.DDNav = { HUBS, HUB_OF, NAV_KW, NAV_GROUPS, HIDDEN_SCREENS }; // search.html 화면 바로가기·hall200에서 씀
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const cho = s => [...s].map(c => { const n = c.charCodeAt(0) - 0xAC00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; }).join('');
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  function navSearch(nav, links, wrap, file, groupOf) {
    const box = document.createElement('div'); box.className = 'mb-1';
    box.innerHTML = '<div class="relative"><input id="navQ" type="search" autocomplete="off" placeholder="🔍 메뉴 찾기 (예: 넷플릭스, ㄱㄷ)" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 placeholder:text-slate-400 placeholder:font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-300"></div><div id="navRes" class="hidden flex flex-col gap-0.5 mt-1"></div>';
    const q = box.querySelector('#navQ'), res = box.querySelector('#navRes');
    const items = links.map(a => { const f = a.dataset.hub ? 'hub:' + a.dataset.hub : (file(a) || 'index.html'), label = [...a.childNodes].filter(n => !(n.classList && n.classList.contains('nav-ed'))).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim(); return { a, f, label, name: norm(label.replace(/^\S+\s/, '')), kw: norm(NAV_KW[f] || ''), kws: (NAV_KW[f] || '').split(' ').map(norm), g: groupOf(a) }; });
    let recent = []; try { recent = JSON.parse(localStorage.getItem('nav_recent') || '[]'); } catch (e) {}
    const tdy = links.find(a => file(a) === 'today.html'), show = on => { wrap.classList.toggle('hidden', !on); if (tdy) tdy.classList.toggle('hidden', !on); };
    const row = (it, i) => `<a href="${it.a.getAttribute('href')}" class="nav-item flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold ${i === 0 ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-100'}">${it.a.innerHTML}<span class="ml-auto text-[10px] font-bold text-slate-400">${it.g}</span></a>`;
    function run() {
      const v = norm(q.value);
      if (!v) {
        const rs = recent.map(f => items.find(it => it.f === f)).filter(Boolean).slice(0, 5);
        if (document.activeElement === q && rs.length) { res.innerHTML = '<p class="px-3 pt-1 text-[10px] font-bold text-slate-400">최근 본 메뉴</p>' + rs.map((it, i) => row(it, -1)).join(''); res.classList.remove('hidden'); show(false); }
        else { res.classList.add('hidden'); show(true); }
        return;
      }
      const onlyCho = /^[ㄱ-ㅎ]+$/.test(v);
      const score = it => { const n = it.name; if (onlyCho) { const c = cho(n); return c === v ? 4 : c.startsWith(v) ? 3 : c.includes(v) ? 2 : it.kws.some(k => cho(k).startsWith(v)) ? 1 : 0; }
        return n === v ? 7 : n.startsWith(v) ? 6 : n.includes(v) ? 5 : it.kws.includes(v) ? 4.5 : it.kws.some(k => k.startsWith(v)) ? 4 : it.kw.includes(v) ? 3 : norm(it.g).includes(v) ? 2 : 0; };
      const hit = items.map(it => [it, score(it)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      const all = onlyCho ? '' : `<a href="./search.html?q=${encodeURIComponent(q.value.trim())}" class="nav-item flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-indigo-600 hover:bg-slate-100">🔎 <span class="truncate"></span></a>`;
      res.innerHTML = (hit.length ? hit.map(row).join('') : '<p class="px-3 py-2 text-xs font-bold text-slate-400">찾는 메뉴가 없어요</p>') + all;
      if (all) res.lastElementChild.querySelector('span').textContent = `기록에서 '${q.value.trim()}' 찾기`;
      res.classList.remove('hidden'); show(false);
    }
    q.addEventListener('input', run); q.addEventListener('focus', run);
    q.addEventListener('blur', () => setTimeout(() => { if (!q.value) run(); }, 150));
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = res.querySelector('a'); if (a) location.href = a.getAttribute('href'); } if (e.key === 'Escape') { q.value = ''; run(); q.blur(); } });
    // 데스크톱: / 또는 Ctrl+K 로 바로 찾기
    document.addEventListener('keydown', e => { const t = (document.activeElement || {}).tagName; if (((e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t)) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'))) { e.preventDefault(); if (window.openSideNav) window.openSideNav(); setTimeout(() => q.focus(), 50); } });
    return box;
  }
  // 메뉴 방문 점수 (기기별, 오래되면 줄어듦) → ⭐ 자주 쓰는 것
  const NAVC = 'nav_count_v1', NAVS = 'argon_nav_v1';   // NAVS = 고정·숨김 (기기 간 동기화)
  const navCount = () => { try { return JSON.parse(localStorage.getItem(NAVC) || '{}'); } catch (e) { return {}; } };
  const navScore = c => c ? c.n * Math.pow(0.97, (Date.now() - c.t) / 864e5) : 0;
  const NAV_ALIAS = { 'pension.html': 'lotto.html', 'insight.html': 'report.html', 'blocks.html': 'arcade.html', 'breakout.html': 'arcade.html', 'snake.html': 'arcade.html', 'runner.html': 'arcade.html', 'flappy.html': 'arcade.html', 'crossy.html': 'arcade.html', 'maze.html': 'arcade.html', 'invaders.html': 'arcade.html', 'shooter.html': 'arcade.html', 'pong.html': 'arcade.html', 'pinball.html': 'arcade.html', 'brain.html': 'arcade.html', 'mines.html': 'arcade.html', 'slide.html': 'arcade.html', 'hanoi.html': 'arcade.html', 'baseball.html': 'arcade.html', 'jigsaw.html': 'arcade.html', 'gomoku.html': 'arcade.html', 'othello.html': 'arcade.html', 'connect4.html': 'arcade.html', 'chess.html': 'arcade.html', 'escape.html': 'arcade.html', 'escapekit.html': 'arcade.html', 'bell.html': 'arcade.html', 'tiles.html': 'arcade.html', 'numtile.html': 'arcade.html', 'gems.html': 'arcade.html', 'liar.html': 'arcade.html', 'janggi.html': 'arcade.html', 'wuxia.html': 'arcade.html', 'dressup.html': 'arcade.html', 'solitaire.html': 'arcade.html', 'freecell.html': 'arcade.html', 'spider.html': 'arcade.html' };   // 탭으로 묶인 화면은 메뉴 하나로 셈
  window.DDNav.NAV_ALIAS = NAV_ALIAS;
  // 화면별로 연 적 있는지 (기기별, 묶음으로 합치기 전 진짜 파일) — 🎊 200호 기념관 탐험률
  function rememberSeen() { try { const f = location.pathname.split('/').pop() || 'index.html', S = JSON.parse(localStorage.getItem('page_seen_v1') || '{}'), o = S[f] || { n: 0, first: Date.now() }; o.n++; o.last = Date.now(); S[f] = o; localStorage.setItem('page_seen_v1', JSON.stringify(S)); } catch (e) {} }
  function rememberPage() { rememberSeen(); try { let f = location.pathname.split('/').pop() || ''; f = NAV_ALIAS[f] || f || 'index.html'; if (f === 'today.html') return; const hb = HUB_OF[f]; if (hb) { try { const L = JSON.parse(localStorage.getItem('hub_last_v1') || '{}'); L[hb] = f; localStorage.setItem('hub_last_v1', JSON.stringify(L)); } catch (e) {} f = 'hub:' + hb; } let r = JSON.parse(localStorage.getItem('nav_recent') || '[]'); r = [f, ...r.filter(x => x !== f)].slice(0, 8); localStorage.setItem('nav_recent', JSON.stringify(r));
    const c = navCount(), k = f || 'index.html', o = c[k]; c[k] = { n: navScore(o) + 1, t: Date.now() }; localStorage.setItem(NAVC, JSON.stringify(c)); } catch (e) {} }
  const EXTRA_NAV = [
    ['decibel.html', '🐱', '고양이 소음등'],
    ['tapestry.html', '🧶', '1년 색실 직조'],
    ['bet.html', '🗳️', '인생 예측 시장'],
    ['alien.html', '🛸', '외계인 관찰 보고서'],
    ['projector.html', '🌠', '반딧불이 무드등'],
    ['hall200.html', '🎊', '200호 기념관'],
    ['kidfaq.html', '📓', '아이 Q&A 북'],
    ['excuse.html', '🫢', '거절 자판기'],
    ['myindex.html', '🍲', '국밥·아아 지수'],
    ['warmup.html', '⚡', '30초 뇌 워밍업'],
    ['bgm.html', '🎧', '인생 BGM 자판기']
  ];
  function groupNav() {
    const nav = document.getElementById('sideNav');
    if (!nav || nav.dataset.grouped) return; nav.dataset.grouped = '1';
    const css = document.createElement('style');
    css.textContent = '.dark .nav-fav{background:rgba(120,90,20,.18)!important;border-color:rgba(251,191,36,.25)!important}.dark .nav-group{color:#e2e8f0}.dark .nav-group:hover{background:#334155}.dark #sideNav .border-slate-100{border-color:#334155}'
      + '.nav-ed{display:none}#sideNav.nav-editing .nav-ed{display:inline-flex}#sideNav.nav-editing a.nav-item{padding-right:.25rem}.nav-ed span{width:1.75rem;height:1.75rem;align-items:center;justify-content:center;display:inline-flex;border-radius:.5rem;font-size:.8rem}.nav-ed .off{opacity:.25;filter:grayscale(1)}';
    document.head.appendChild(css);
    const file = a => (a.getAttribute('href') || '').replace(/^\.\//, '').replace(/[?#].*$/, '');
    const key = a => a.dataset.hub ? 'hub:' + a.dataset.hub : (file(a) || 'index.html');
    const curFile = location.pathname.split('/').pop() || 'index.html';
    const foot0 = nav.querySelector('.mt-auto');
    EXTRA_NAV.forEach(([f, emo, lbl]) => {
      if ([...nav.querySelectorAll(':scope > a.nav-item')].some(a => file(a) === f)) return;
      const a = document.createElement('a'); a.href = './' + f;
      a.className = 'nav-item flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold ' + (curFile === f ? 'active' : 'text-slate-700 hover:bg-slate-100');
      a.innerHTML = `${emo} <span>${lbl}</span>`;
      if (foot0) nav.insertBefore(a, foot0); else nav.appendChild(a);
    });
    const members = [...nav.querySelectorAll(':scope > a.nav-item')];
    const fk = a => a.dataset.hub ? 'hub:' + a.dataset.hub : (file(a) || 'index.html');
    // 묶음 줄 만들기: 묶인 화면은 메뉴에서 빼고(검색엔 남김) 묶음 한 줄을 넣음
    const hubLinks = HUBS.map(([id, emo, name, fs]) => { const ms = fs.map(f => members.find(a => fk(a) === f)).filter(Boolean); if (!ms.length) return null;
      const a = document.createElement('a'); a.dataset.hub = id; a.href = './' + (fs[0] === 'index.html' ? '' : fs[0]); const act = ms.some(m => m.classList.contains('active'));
      a.className = 'nav-item flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold ' + (act ? 'active' : 'text-slate-700 hover:bg-slate-100'); if (act) { const m = ms.find(m => m.classList.contains('active')); a.style.cssText = m.style.cssText; a.className = m.className.replace(/\bpy-2\b/, 'py-2.5'); }
      a.innerHTML = `${emo} <span>${name}</span><span class="ml-1 text-[10px] font-bold text-slate-400">${ms.length}</span>`; nav.insertBefore(a, ms[0]); return a; }).filter(Boolean);
    const inHub = a => !a.dataset.hub && HUB_OF[file(a) || 'index.html'];
    members.filter(inHub).forEach(a => a.classList.add('hidden'));
    const links = [...nav.querySelectorAll(':scope > a.nav-item')].filter(a => !inHub(a));
    const today = links.find(a => file(a) === 'today.html'), foot = nav.querySelector('.mt-auto');
    let open = {}; try { open = JSON.parse(localStorage.getItem('nav_open') || '{}'); } catch (e) {}
    let ns = { pins: [], hidden: [] }; try { ns = Object.assign(ns, JSON.parse(localStorage.getItem(NAVS) || '{}')); } catch (e) {}
    const saveNs = () => { try { localStorage.setItem(NAVS, JSON.stringify(ns)); } catch (e) {} };
    const toHub = k => { k = ({ 'hub:news': 'headlines.html' })[k] || k; return HUB_OF[k] ? 'hub:' + HUB_OF[k] : k; }; ns.pins = [...new Set(ns.pins.map(toHub))]; ns.hidden = [...new Set(ns.hidden.map(toHub))];
    let editing = false;
    const base = NAV_GROUPS.map(g => [g, links.filter(a => g[3].includes(key(a))).sort((a, b) => g[3].indexOf(key(a)) - g[3].indexOf(key(b)))]);
    const rest = links.filter(a => a !== today && !base.some(([, ls]) => ls.includes(a)));
    if (rest.length) base.push([['etc', '✨', '더보기', []], rest]);
    // 편집용 📌 👁 버튼 (편집 모드에서만 보임)
    links.filter(a => a !== today).forEach(a => {
      const ed = document.createElement('span'); ed.className = 'nav-ed ml-auto gap-0.5 shrink-0';
      ed.innerHTML = '<span data-act="pin" title="자주 쓰는 것에 고정">📌</span><span data-act="hide" title="숨기기">👁</span>';
      ed.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const act = e.target.closest('[data-act]'); if (!act) return; const k = key(a), arr = act.dataset.act === 'pin' ? ns.pins : ns.hidden, i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); else { arr.push(k); if (act.dataset.act === 'hide') ns.pins = ns.pins.filter(x => x !== k); } saveNs(); build(); });
      a.appendChild(ed);
      a.addEventListener('click', e => { if (editing) e.preventDefault(); });
    });
    const wrap = document.createElement('div'); wrap.className = 'flex-1 flex flex-col gap-0.5 overflow-y-auto -mx-1 px-1 min-h-0';
    const mkGroup = (id, emoji, name, ls, extra) => {
      const active = ls.some(a => a.classList.contains('active')), isOpen = editing || (open[id] !== undefined ? open[id] : active);
      const head = document.createElement('button'); head.type = 'button';
      head.className = 'nav-group flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-extrabold text-slate-800 hover:bg-slate-100 w-full text-left mt-1';
      head.setAttribute('aria-expanded', String(isOpen));
      head.innerHTML = `<span>${emoji}</span><span class="flex-1">${name}</span>${extra || ''}<span class="text-[10px] font-bold text-slate-400">${ls.length}</span><span class="nav-chev text-xs text-slate-400 transition-transform" style="transform:rotate(${isOpen ? 90 : 0}deg)">▸</span>`;
      const box = document.createElement('div'); box.className = 'flex flex-col gap-0.5 pl-3 ml-3 border-l-2 border-slate-100' + (isOpen ? '' : ' hidden');
      ls.forEach(a => { a.classList.remove('py-2.5'); a.classList.add('py-2'); box.appendChild(a); });
      head.addEventListener('click', e => {
        if (e.target.closest('[data-edit]')) return;
        const now = box.classList.toggle('hidden') === false;
        head.setAttribute('aria-expanded', String(now)); head.querySelector('.nav-chev').style.transform = `rotate(${now ? 90 : 0}deg)`;
        open[id] = now; try { localStorage.setItem('nav_open', JSON.stringify(open)); } catch (e) {}
      });
      wrap.appendChild(head); wrap.appendChild(box);
    };
    function build() {
      wrap.innerHTML = '';
      nav.classList.toggle('nav-editing', editing);
      const hid = new Set(ns.hidden), byKey = k => links.find(a => key(a) === k);
      // ⭐ 자주 쓰는 것: 고정한 것 + 많이 연 것 (합쳐 6개까지, 숨긴 것·오늘 제외)
      const c0 = navCount(), c = {}; Object.entries(c0).forEach(([k, v]) => { const h = toHub(NAV_ALIAS[k] || k), o = c[h]; c[h] = o ? { n: navScore(o) + navScore(v), t: Date.now() } : v; });
      const pins = ns.pins.map(byKey).filter(a => a && !hid.has(key(a)));
      const auto = links.filter(a => a !== today && !hid.has(key(a)) && !pins.includes(a) && navScore(c[key(a)]) >= 2).sort((x, y) => navScore(c[key(y)]) - navScore(c[key(x)])).slice(0, Math.max(0, 6 - pins.length));
      const fav = [...pins, ...auto];
      const fh = document.createElement('div'); fh.className = 'flex items-center gap-2 px-3 pt-1 pb-0.5';
      fh.innerHTML = `<span class="flex-1 text-[11px] font-extrabold text-slate-400">${fav.length ? '⭐ 자주 쓰는 것' : ''}</span><button type="button" data-edit class="text-[11px] font-extrabold ${editing ? 'text-white bg-indigo-600' : 'text-slate-400'} px-2 py-0.5 rounded-lg">${editing ? '✅ 편집 끝' : '✏️ 메뉴 편집'}</button>`;
      fh.querySelector('[data-edit]').addEventListener('click', () => { editing = !editing; build(); });
      wrap.appendChild(fh);
      if (editing) { const tip = document.createElement('p'); tip.className = 'px-3 pb-1 text-[11px] font-bold text-indigo-600'; tip.textContent = '📌 누르면 위에 고정, 👁 누르면 숨겨요 (메뉴 검색으론 계속 찾아져요)'; wrap.appendChild(tip); }
      if (fav.length && !editing) { const fb = document.createElement('div'); fb.className = 'nav-fav flex flex-col gap-0.5 rounded-2xl p-1 bg-amber-50 border border-amber-100';
        fav.forEach(a => { const cl = a.cloneNode(true); cl.querySelector('.nav-ed')?.remove(); cl.classList.remove('py-2.5'); cl.classList.add('py-2'); if (ns.pins.includes(key(a))) cl.insertAdjacentHTML('beforeend', '<span class="ml-auto text-[10px] opacity-50">📌</span>'); fb.appendChild(cl); });
        wrap.appendChild(fb); }
      if (!editing) { const sep = document.createElement('div'); sep.className = 'flex items-center gap-2 px-3 pt-3 pb-0.5'; sep.innerHTML = '<span class="text-[11px] font-extrabold text-slate-400">📂 전체 메뉴</span><span class="flex-1 border-t border-slate-200"></span>'; wrap.appendChild(sep); }
      base.forEach(([[id, emoji, name], ls]) => { const v = ls.filter(a => !hid.has(key(a))); if (v.length) mkGroup(id, emoji, name, v); });
      const hl = links.filter(a => hid.has(key(a)));
      if (hl.length) mkGroup('hidden', '🙈', '숨긴 메뉴', hl);
      links.forEach(a => { const ed = a.querySelector('.nav-ed'); if (!ed) return; const k = key(a); ed.querySelector('[data-act=pin]').classList.toggle('off', !ns.pins.includes(k)); ed.querySelector('[data-act=hide]').textContent = hid.has(k) ? '🙈' : '👁'; ed.querySelector('[data-act=hide]').classList.toggle('off', !hid.has(k)); });
    }
    build();
    window.addEventListener('storage', e => { if (e.key === NAVS) { try { ns = Object.assign({ pins: [], hidden: [] }, JSON.parse(e.newValue || '{}')); } catch (er) {} build(); } });
    if (today) today.after(wrap); else if (foot) nav.insertBefore(wrap, foot); else nav.appendChild(wrap);
    const groups = base;
    const groupOf = a => { const g = groups.find(([, ls]) => ls.includes(a)); return g ? g[0][2] : ''; };
    const hubName = a => { const h = HUBS.find(x => x[0] === HUB_OF[file(a) || 'index.html']); return h ? h[1] + ' ' + h[2] : ''; };
    // 🗺️ 전체 메뉴 한눈에: 분류 → 묶음 → 화면, 누르면 바로 이동
    const labOf = a => [...a.childNodes].filter(n => !(n.classList && n.classList.contains('nav-ed'))).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
    const byFile = f => members.find(a => !a.dataset.hub && (file(a) || 'index.html') === f);
    const esc_ = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const cur = (() => { const f = location.pathname.split('/').pop() || 'index.html'; return NAV_ALIAS[f] || f; })();
    const chipA = f => { const a = byFile(f); if (!a) return ''; const on = f === cur; return `<a href="${a.getAttribute('href')}" class="mm-a inline-flex items-center px-2.5 py-1.5 rounded-xl text-xs font-bold ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}" data-t="${esc_(labOf(a))}">${esc_(labOf(a))}</a>`; };
    function openMap() {
      let ov = document.getElementById('menuMap');
      if (!ov) {
        ov = document.createElement('div'); ov.id = 'menuMap'; ov.className = 'fixed inset-0 z-[70] bg-black/40 flex justify-center items-end sm:items-center';
        ov.innerHTML = `<div class="bg-white w-full max-w-lg max-h-[88vh] rounded-t-3xl sm:rounded-3xl flex flex-col shadow-2xl" style="padding-bottom:env(safe-area-inset-bottom)">
          <div class="flex items-center gap-2 p-4 pb-2"><h2 class="flex-1 text-base font-extrabold text-slate-900">🗺️ 전체 메뉴</h2><button type="button" data-x class="px-3 py-1 rounded-lg bg-slate-100 text-sm font-extrabold text-slate-600">✕</button></div>
          <div class="px-4 pb-2"><input type="search" data-q placeholder="🔍 여기서 찾기" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800"></div>
          <div data-body class="overflow-y-auto px-4 pb-4 space-y-4"></div></div>`;
        document.body.appendChild(ov);
        ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) ov.remove(); });
        const body = ov.querySelector('[data-body]');
        const ACC = ['#6366f1', '#ec4899', '#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6'];
        if (!document.getElementById('mmCss')) { const c = document.createElement('style'); c.id = 'mmCss'; c.textContent = `
          #menuMap .mm-sheet{background:#fff}.dark #menuMap .mm-sheet{background:#0b1120}
          #menuMap .mm-sec{border-radius:18px;border:1px solid #e2e8f0;background:#f8fafc;overflow:hidden}.dark #menuMap .mm-sec{background:#111827;border-color:#334155}
          #menuMap .mm-cat{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:900;font-size:15px;color:#fff}
          #menuMap .mm-cat small{margin-left:auto;font-size:11px;font-weight:800;opacity:.85}
          #menuMap .mm-in{padding:10px;display:flex;flex-direction:column;gap:8px}
          #menuMap .mm-hub{border-radius:14px;border:1px solid #e2e8f0;background:#fff;padding:9px}.dark #menuMap .mm-hub{background:#1e293b;border-color:#475569}
          #menuMap .mm-hh{display:flex;align-items:center;gap:6px;margin-bottom:7px;font-size:12px;font-weight:900;color:#334155}.dark #menuMap .mm-hh{color:#e2e8f0}
          #menuMap .mm-tag{font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;background:#fef3c7;color:#92400e}.dark #menuMap .mm-tag{background:rgba(245,158,11,.2);color:#fcd34d}
          #menuMap .mm-solo{border-radius:14px;border:1px dashed #cbd5e1;padding:9px}.dark #menuMap .mm-solo{border-color:#475569}
          #menuMap .mm-a{background:#f1f5f9;color:#334155}.dark #menuMap .mm-a{background:#334155;color:#e2e8f0}
          #menuMap .mm-a.on{background:#4f46e5!important;color:#fff!important}
          #menuMap .mm-note{color:#64748b}.dark #menuMap .mm-note{color:#94a3b8}`; document.head.appendChild(c); }
        ov.querySelector('.bg-white').classList.add('mm-sheet');
        const chip = f => chipA(f).replace('bg-indigo-600 text-white', 'on').replace('bg-slate-100 text-slate-700', '');
        body.innerHTML = `<a href="./today.html" class="mm-a inline-flex items-center px-2.5 py-1.5 rounded-xl text-xs font-bold" data-t="오늘">☀️ 오늘</a>` + NAV_GROUPS.map(([, emo, name, ks], gi) => {
          const singles = ks.filter(k => !k.startsWith('hub:')), hubs = ks.filter(k => k.startsWith('hub:')).map(k => HUBS.find(h => h[0] === k.slice(4))).filter(Boolean), n = hubs.reduce((a, h) => a + h[3].length, 0) + singles.length;
          return `<section class="mm-sec"><div class="mm-cat" style="background:${ACC[gi % ACC.length]}">${emo} ${name}<small>화면 ${n}개</small></div><div class="mm-in">`
            + hubs.map(([, he, hn, fs]) => `<div class="mm-hub"><div class="mm-hh">${he} ${hn}<span class="mm-tag">탭 ${fs.length}개</span></div><div class="flex flex-wrap gap-1.5">${fs.map(chip).join('')}</div></div>`).join('')
            + (singles.length ? `<div class="mm-solo"><div class="mm-hh">📄 따로 있는 화면</div><div class="flex flex-wrap gap-1.5">${singles.map(chip).join('')}</div></div>` : '') + '</div></section>';
        }).join('') + `<p class="mm-note text-[11px] font-bold text-center pt-1">🟨 탭 묶음 = 메뉴엔 한 줄, 들어가면 위쪽 탭으로 오가요 · 📄 = 메뉴에 바로 있는 화면</p>`;
        body.querySelectorAll('.mm-solo, .mm-hub').forEach(x => x.classList.add('mm-box'));
        const q = ov.querySelector('[data-q]');
        q.addEventListener('input', () => { const v = norm(q.value), cv = /^[ㄱ-ㅎ]+$/.test(v);
          body.querySelectorAll('.mm-a').forEach(a => { const t = norm(a.dataset.t).replace(/^\S+/, '') || norm(a.dataset.t), kw = norm(NAV_KW[(a.getAttribute('href') || '').replace(/^\.\//, '') || 'index.html'] || ''); a.classList.toggle('hidden', !!v && !(cv ? cho(t).includes(v) : (t.includes(v) || kw.includes(v)))); });
          body.querySelectorAll('.mm-box').forEach(h => h.classList.toggle('hidden', !!v && !h.querySelector('.mm-a:not(.hidden)')));
          body.querySelectorAll('.mm-sec').forEach(h => h.classList.toggle('hidden', !!v && !h.querySelector('.mm-a:not(.hidden)'))); });
      }
      if (window.closeSideNav) window.closeSideNav();
    }
    window.openMenuMap = openMap;
    const mapBtn = document.createElement('button'); mapBtn.type = 'button';
    mapBtn.className = 'mt-1 mb-1 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-extrabold text-indigo-700 bg-indigo-50 hover:bg-indigo-100';
    mapBtn.innerHTML = '🗺️ 전체 메뉴 한눈에 보기'; mapBtn.addEventListener('click', openMap);
    wrap.after(mapBtn);
    const sbox = navSearch(nav, links.concat(members.filter(inHub)), wrap, file, a => inHub(a) ? hubName(a) : groupOf(a));
    const first = today || wrap; first.parentNode.insertBefore(sbox, first);
  }
  // 묶음 안 화면: 머리 카드 아래에 탭 줄 (메뉴 글씨·아이콘을 그대로 씀)
  // 묶음(HUBS) 화면: 맨 위 [☰ 묶음 이름] + 탭 줄을 같은 모양으로 → 탭을 옮겨 다녀도 위쪽이 그대로. 원래 머리 카드는 ☰·제목을 빼고 그 화면 내용(부제·버튼)만 남김
  function hubTabs() {
    let f = location.pathname.split('/').pop() || 'index.html'; f = NAV_ALIAS[f] || f; const h = HUBS.find(x => x[3].includes(f)); if (!h) return;
    const nav = document.getElementById('sideNav'), hd = document.querySelector('header'); if (!nav || !hd || document.getElementById('hubTabs')) return;
    const lab = g => { const a = [...nav.querySelectorAll('a.nav-item')].find(x => !x.dataset.hub && ((x.getAttribute('href') || '').replace(/^\.\//, '').replace(/[?#].*$/, '') || 'index.html') === g); return a ? [...a.childNodes].filter(n => !(n.classList && n.classList.contains('nav-ed'))).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim() : null; };
    const tabs = h[3].map(g => [g, lab(g)]).filter(x => x[1]); if (tabs.length < 2) return;
    if (!document.getElementById('hubHeadCss')) { const c = document.createElement('style'); c.id = 'hubHeadCss'; c.textContent = 'html.dark #hubHead .hh-btn{background:rgba(255,255,255,.06)!important;border-color:#334155!important;color:#e2e8f0!important}html.dark #hubHead .hh-title{color:#f1f5f9!important}html.dark #hubHead .hh-tab{background:rgba(255,255,255,.05)!important;border-color:#334155!important;color:#cbd5e1!important}html.dark #hubHead .hh-on{background:#4f46e5!important;color:#fff!important;border-color:#4f46e5!important}'; document.head.appendChild(c); }
    const box = document.createElement('div'); box.id = 'hubHead'; box.className = 'card p-3 md:p-4';
    box.innerHTML = `<div class="flex items-center gap-2 min-w-0 mb-2.5"><button type="button" onclick="openSideNav()" aria-label="메뉴 열기" class="hh-btn w-9 h-9 flex items-center justify-center rounded-xl bg-white/70 border border-slate-200 text-slate-700 font-bold shrink-0">☰</button><a href="./today.html" title="☀️ 오늘 화면으로" class="hh-title min-w-0 truncate text-base sm:text-lg md:text-xl font-extrabold text-slate-900 tracking-tight">${h[1]} ${h[2]}</a></div>
      <nav id="hubTabs" aria-label="${h[2]}" class="flex gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5" style="scrollbar-width:none;position:relative">${tabs.map(([g, l]) => `<a href="./${g === 'index.html' ? '' : g}" class="shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap ${g === f ? 'hh-on bg-indigo-600 text-white border border-indigo-600' : 'hh-tab bg-white/60 text-slate-700 border border-slate-200'}" ${g === f ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
    hd.before(box); const bar = box.querySelector('#hubTabs'), cur = bar.querySelector('[aria-current]');
    // 고른 탭이 가운데 보이게 — Tailwind CDN이 늦게 스타일을 입히면 처음 계산이 무시돼서 몇 번 더 맞춤
    const center = () => { if (cur && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2); };
    center(); requestAnimationFrame(center); setTimeout(center, 150); setTimeout(center, 600); window.addEventListener('load', center); document.fonts && document.fonts.ready.then(center);
    // 원래 머리 카드: ☰ 버튼·제목(h1)은 숨기고, 남는 게 없으면 카드째 숨김 (나중에 채워지면 다시 보임)
    hd.classList.add('hub-sub');
    hd.querySelectorAll('button[onclick*="openSideNav"]').forEach(b => { b.style.display = 'none'; });
    const h1 = hd.querySelector('h1'); if (h1) h1.style.display = 'none';
    const vis = el => [...el.querySelectorAll('*')].some(x => x.offsetParent !== null && (/^(INPUT|SELECT|TEXTAREA|BUTTON|CANVAS|IMG|SVG|svg|AUDIO|VIDEO)$/.test(x.tagName) || [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())));
    const upd = () => { hd.style.display = ''; if (!vis(hd)) hd.style.display = 'none'; };
    upd(); new MutationObserver(() => upd()).observe(hd, { subtree: true, childList: true, characterData: true }); window.addEventListener('load', upd);
  }
  function useFallbackNav() {
    if (!navHost) return;
    navHost.innerHTML = fallbackNav;
    const note = document.createElement('p');
    note.className = 'px-3 py-2 text-xs font-bold text-rose-600';
    note.textContent = '전체 메뉴를 불러오지 못했어요.';
    navHost.querySelector('#sideNav').appendChild(note);
  }

  async function loadSharedSideNav() {
    if (!navHost) return false;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller && setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch('./nav.html', { signal: controller?.signal });
      if (!response.ok) throw new Error('메뉴 로드 실패');
      const template = document.createElement('template');
      template.innerHTML = await response.text();
      const nav = template.content.querySelector('nav#sideNav');
      const backdrop = template.content.querySelector('#sideNavBackdrop');
      if (nav?.parentNode !== template.content || backdrop?.parentNode !== template.content ||
          !nav.querySelector('button[onclick="closeSideNav()"]') || !nav.querySelector('a.nav-item[href]')) {
        throw new Error('메뉴 구조 오류');
      }
      const wasOpen = !!navHost.querySelector('#sideNav.open');
      navHost.replaceChildren(template.content);
      setMenuOpen(wasOpen);
      const current = location.pathname.split('/').pop() || 'index.html';
      nav.querySelectorAll(':scope > a.nav-item').forEach(a => {
        const href = (a.getAttribute('href') || '').replace(/^\.\//, '').replace(/[?#].*$/, '') || 'index.html';
        const active = href === current;
        a.classList.toggle('active', active);
        a.classList.toggle('text-slate-700', !active);
        a.classList.toggle('hover:bg-slate-100', !active);
      });
      return true;
    } catch (error) {
      useFallbackNav();
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  async function init() {
    const loaded = await loadSharedSideNav();
    rememberPage();
    if (loaded) {
      try { groupNav(); hubTabs(); }
      catch (error) { useFallbackNav(); }
    }
    addButton(); addVersion(); saveBrief();
    try { if (window.DDTheme) window.DDTheme.mount(); } catch (e) {}
    window.DD_NAV_READY = true;
    window.dispatchEvent(new Event('dd:sidenav-ready'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.installApp = install;
  // ---------- ✏️ 기록 고치기 공통 창 ----------
  // editSheet({ title, fields: [{ k, label, type: text|textarea|number|date|datetime|select|photo, value, options: [[값, 글자]], step, min, max, placeholder, showIf: {k, v} }], onSave(v) → false면 안 닫음, onDelete? })
  // photo: value = 지금 사진 주소(미리보기용) → 저장 시 v[k] = 새 dataURL · '' = 뺌 · 안 바꾸면 처음 value 그대로 (required: 빼기 버튼 없음)
  window.editSheet = function (o) {
    const e2 = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    document.getElementById('ddEditSheet')?.remove();
    const wrap = document.createElement('div'); wrap.id = 'ddEditSheet';
    wrap.className = 'fixed inset-0 z-[90] bg-black/40 flex items-end sm:items-center justify-center p-2';
    const inp = 'w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-white text-base text-slate-900';
    const photos = {};
    const field = (f, i) => {
      const id = 'ddf' + i, lab = `<span class="block text-[11px] font-extrabold text-slate-500 mb-1">${e2(f.label)}</span>`;
      if (f.type === 'textarea') return `<label class="block">${lab}<textarea id="${id}" rows="${f.rows || 3}" maxlength="${f.max || 500}" class="${inp} resize-none">${e2(f.value)}</textarea></label>`;
      if (f.type === 'select') return `<label class="block">${lab}<select id="${id}" class="${inp}">${(f.options || []).map(([v, t]) => `<option value="${e2(v)}" ${String(v) === String(f.value) ? 'selected' : ''}>${e2(t)}</option>`).join('')}</select></label>`;
      if (f.type === 'photo') { photos[f.k] = f.value || ''; return `<div>${lab}<div class="flex items-center gap-2"><img id="${id}p" alt="" class="${f.value ? '' : 'hidden '}w-20 h-20 object-cover rounded-lg bg-slate-100"><label class="cursor-pointer px-3 py-2 rounded-lg bg-slate-100 text-sm font-bold text-slate-700">📷 ${f.value ? '바꾸기' : '넣기'}<input id="${id}" type="file" accept="image/*" class="hidden"></label><button type="button" id="${id}x" class="${f.value && !f.required ? '' : 'hidden '}px-3 py-2 rounded-lg bg-slate-100 text-sm font-bold text-slate-500">빼기</button></div></div>`; }
      const ty = f.type === 'datetime' ? 'datetime-local' : f.type || 'text';
      return `<label class="block">${lab}<input id="${id}" type="${ty}" ${f.type === 'number' ? `inputmode="decimal" step="${f.step || 'any'}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null && f.type !== 'text' ? `max="${f.max}"` : ''} ${f.type === 'text' || !f.type ? `maxlength="${f.max || 120}"` : ''} placeholder="${e2(f.placeholder || '')}" value="${e2(f.value)}" class="${inp}"></label>`;
    };
    wrap.innerHTML = `<div class="card bg-white w-full max-w-md p-4 max-h-[90vh] overflow-y-auto rounded-2xl" role="dialog" aria-modal="true" aria-label="${e2(o.title || '고치기')}">
      <div class="flex items-center justify-between mb-3"><p data-dd-sheet-title class="text-base font-extrabold text-slate-900">✏️ ${e2(o.title || '고치기')}</p><button type="button" data-x class="text-slate-500 text-sm font-bold px-1">닫기</button></div>
      <div class="space-y-3">${o.fields.map((f, i) => `<div data-fi="${i}">${field(f, i)}</div>`).join('')}</div>
      <p data-err class="hidden text-xs font-bold text-rose-500 mt-2"></p>
      <div class="flex gap-2 mt-4">${o.onDelete ? '<button type="button" data-del class="px-4 py-2.5 rounded-xl bg-slate-100 text-sm font-bold text-rose-500">삭제</button>' : ''}<button type="button" data-save class="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-extrabold">저장</button></div></div>
      <style>
        html.dark #ddEditSheet [role="dialog"] { background-color: #1e293b !important; }
        html.dark #ddEditSheet [data-dd-sheet-title] { color: #f8fafc !important; }
        html.dark #ddEditSheet [data-del] { background-color: #4c1d28 !important; color: #fda4af !important; }
      </style>`;
    document.body.appendChild(wrap);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); };
    const esc = ev => { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    wrap.addEventListener('click', ev => { if (ev.target === wrap) close(); });
    wrap.querySelector('[data-x]').onclick = close;
    o.fields.forEach((f, i) => {
      if (f.type !== 'photo') return;
      const el = document.getElementById('ddf' + i), pv = document.getElementById('ddf' + i + 'p'), x = document.getElementById('ddf' + i + 'x');
      el.onchange = () => { const file = el.files[0]; if (!file) return; const img = new Image(); img.onload = () => { const m = f.size || 900, s = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); photos[f.k] = c.toDataURL('image/jpeg', f.quality || 0.75); pv.src = photos[f.k]; pv.classList.remove('hidden'); if (!f.required) x.classList.remove('hidden'); }; img.src = URL.createObjectURL(file); };
      x.onclick = () => { photos[f.k] = ''; pv.classList.add('hidden'); x.classList.add('hidden'); };
      if (f.value) pv.src = f.value;
    });
    // showIf: { k: 다른 칸, v: 값|[값들] } — 그 칸이 그 값일 때만 보임 (예: 종류가 병원일 때만 '챙길 것')
    o.fields.forEach((f, i) => { if (!f.showIf) return; const ci = o.fields.findIndex(x => x.k === f.showIf.k), ctl = ci >= 0 && document.getElementById('ddf' + ci), box = wrap.querySelector(`[data-fi="${i}"]`); if (!ctl || !box) return;
      const vs = [].concat(f.showIf.v).map(String), upd = () => box.classList.toggle('hidden', !vs.includes(String(ctl.value))); ctl.addEventListener('change', upd); upd(); });
    if (o.onDelete) { const d = wrap.querySelector('[data-del]'); d.onclick = () => { if (d.dataset.sure !== '1') { d.dataset.sure = '1'; d.textContent = '정말 삭제?'; return; } o.onDelete(); close(); }; }
    wrap.querySelector('[data-save]').onclick = () => {
      const v = {}; o.fields.forEach((f, i) => { if (f.type === 'photo') { v[f.k] = photos[f.k]; return; } const raw = document.getElementById('ddf' + i).value; v[f.k] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : f.type === 'text' || f.type === 'textarea' || !f.type ? raw.trim() : raw; });
      const r = o.onSave(v); if (typeof r === 'string') { const er = wrap.querySelector('[data-err]'); er.textContent = r; er.classList.remove('hidden'); return; } if (r !== false) close();
    };
    setTimeout(() => { const f = wrap.querySelector('input:not([type=file]), textarea, select'); if (f) f.focus({ preventScroll: true }); }, 50);
  };
})();

