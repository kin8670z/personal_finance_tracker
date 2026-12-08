// 오늘 화면 설정 및 알림 기능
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

