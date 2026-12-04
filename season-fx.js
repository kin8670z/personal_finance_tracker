// 🎨 계절 꾸미기: 오늘 화면을 열면 몇 초 동안 계절 따라 눈❄️·벚꽃🌸·물방울🫧·낙엽🍂이 내려와요 (season_fx_v1 = '0'이면 끔, 움직임 줄이기 설정이면 안 함)
(function () {
  if (localStorage.getItem('season_fx_v1') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const m = new Date().getMonth() + 1, d = new Date().getDate();
  const set = m === 12 && d >= 20 && d <= 25 ? ['❄️', '❄️', '⭐', '❄️'] : m <= 2 || m === 12 ? ['❄️', '❅', '❄️'] : m <= 5 ? ['🌸', '🌸', '🌼'] : m <= 8 ? ['🫧', '💧'] : ['🍂', '🍁', '🍂'];
  const go = () => {
    const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:45';
    const st = document.createElement('style'); st.textContent = '@keyframes ddfall{0%{transform:translate(0,-8vh) rotate(0)}100%{transform:translate(var(--dx),108vh) rotate(var(--r))}}@keyframes ddfade{0%,80%{opacity:var(--o)}100%{opacity:0}}';
    box.appendChild(st);
    const n = innerWidth < 500 ? 16 : 26;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span'), dur = 5 + Math.random() * 4;
      s.textContent = set[i % set.length];
      s.style.cssText = `position:absolute;top:0;left:${Math.random() * 100}%;font-size:${12 + Math.random() * 14}px;--dx:${(Math.random() - .5) * 120}px;--r:${(Math.random() - .5) * 540}deg;--o:${.55 + Math.random() * .4};opacity:var(--o);animation:ddfall ${dur}s linear ${Math.random() * 2.5}s forwards, ddfade ${dur}s linear ${Math.random() * 2.5}s forwards`;
      box.appendChild(s);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 12000);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
})();
