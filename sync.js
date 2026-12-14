// ☁️ 기기 동기화 (가계부·주식 현황·내 자산 공통)
// - 데이터는 이 기기에서 비밀번호로 암호화해서 올린다(AES-GCM). 서버에는 암호문만 있다.
// - 데이터 키(DK)는 무작위로 만들고, 비밀번호와 복구 코드로 각각 감싸서(PBKDF2 → AES-GCM) 서버에 둔다.
// - 앱을 열 때·다시 볼 때 최신 데이터를 받고, 고치면 몇 초 뒤 자동으로 올린다.
// - 동시에 변경하면 강제 덮어쓰지 않는다. 암호화된 양쪽 버전을 보관하고 사용자 선택까지 기다린다.
(function () {
  const API = '/api/sync', LOCK = 'dd-sync-v2-write', PROTOCOL = 2;
  const LAB_LEGACY='argon_lablog_v1', LAB_WIRE='argon_lab_protected_v2', LAB_BIND='dd_lab_bound_v2';
  const STATE_KEY = 'argon_sync_v1', LOCAL_BACKUP = 'argon_sync_localbackup';
  // 기기마다 다르게 두는 화면 설정은 동기화하지 않음
  const SKIP = new Set([STATE_KEY, LOCAL_BACKUP, 'argon_seen_version', 'argon_dark_mode', 'argon_watch_market_v1', 'argon_watch_range_v1', 'argon_watch_range_v2', 'argon_watch_detail_v1', 'argon_watch_candle_v1', 'argon_fx_usd', 'argon_lotto_mode', 'argon_lotto_win', 'argon_start_today', 'argon_today_place_v1']);
  const ITER = 310000, B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const enc = new TextEncoder(), dec = new TextDecoder(), subtle = window.crypto && crypto.subtle;
  const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const synced = k => k && k.startsWith('argon_') && k!==LAB_LEGACY && k!==LAB_WIRE && !SKIP.has(k);

  // ---------- 작은 도구 ----------
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const randB32 = n => Array.from(rand(n), b => B32[b & 31]).join('');
  const group = s => s.replace(/(.{4})(?=.)/g, '$1-');
  const clean = s => String(s || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function device() { const u = navigator.userAgent; return /iphone/i.test(u) ? 'iPhone' : /ipad/i.test(u) ? 'iPad' : /android/i.test(u) ? 'Android' : /mac/i.test(u) ? 'Mac' : /windows/i.test(u) ? 'Windows PC' : '기기'; }
  const loadState = () => { try { return JSON.parse(localStorage.getItem(STATE_KEY)) || null; } catch (e) { return null; } };
  const saveState = s => s ? rawSet.call(localStorage, STATE_KEY, JSON.stringify(s)) : rawRemove.call(localStorage, STATE_KEY);
  let state = loadState();

  // ---------- 암호화 ----------
  async function kek(secret, salt) {
    const base = await subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function wrap(dkRaw, secret) {
    const salt = rand(16), iv = rand(12), key = await kek(secret, salt);
    return { salt: b64(salt), iv: b64(iv), ct: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, key, dkRaw)) };
  }
  async function unwrap(w, secret) {
    const key = await kek(secret, unb64(w.salt));
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, key, unb64(w.ct)));   // 틀리면 예외
  }
  const dataKey = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function tokenOf(dkRaw) { return b64(await subtle.digest('SHA-256', new Uint8Array([...enc.encode('argon-sync-token:'), ...dkRaw]))); }
  async function gzip(bytes) {
    if (!window.CompressionStream) return bytes;
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  }
  async function gunzip(bytes) {
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
  async function seal(dkRaw, obj) {
    const iv = rand(12), body = await gzip(enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, await dataKey(dkRaw), body)), device: device() };
  }
  async function open(dkRaw, blob) {
    const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, await dataKey(dkRaw), unb64(blob.ct)));
    return JSON.parse(dec.decode(await gunzip(plain)));
  }

  // ---------- 로컬 데이터 ----------
  function snapshot() {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (synced(k)) o[k] = localStorage.getItem(k); }
    return { v: 1, at: new Date().toISOString(), data: Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) };
  }
  function values(snap) {
    if (!snap || snap.v !== 1 || !snap.data || Array.isArray(snap.data) || typeof snap.data !== 'object') throw new Error('동기화 데이터 형식을 확인할 수 없어요.');
    const entries=Object.entries(snap.data).filter(([k])=>synced(k));
    if(entries.some(([,v])=>typeof v!=='string')) throw new Error('동기화 기록의 형식이 달라 이 기기에는 적용하지 않았어요.');
    return Object.fromEntries(entries.sort(([a],[b])=>a<b?-1:a>b?1:0));
  }
  const equal = (a, b) => JSON.stringify(values(a)) === JSON.stringify(values(b));
  // Keep encrypted remote exam data unchanged during other sync writes. The
  // generic sync never reads exam fields from localStorage or applies them there.
  function carryRemoteLab(next,remote){
    for(const k of [LAB_LEGACY,LAB_WIRE]){
      const field=remote?.data?.[k];
      if(field!==undefined && typeof field!=='string')throw Error('서버 검진 데이터의 형식을 확인해 주세요.');
      if(field!==undefined)next.data[k]=field;
    }
    return next;
  }
  const runLocked = fn => {
    if (!navigator.locks) throw new Error('이 브라우저에서는 안전한 동기화를 지원하지 않아요. 기록은 그대로 보존됩니다.');
    return navigator.locks.request(LOCK, fn);
  };
  function journal(id, value) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('dd-sync-v2-safety', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('accounts');
      req.onblocked = () => reject(new Error('동기화 안전 기록을 열 수 없어요.'));
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        let tx;
        try { tx = db.transaction('accounts', value === undefined ? 'readonly' : 'readwrite', value === undefined ? undefined : { durability: 'strict' }); }
        catch (e) { db.close(); reject(e); return; }
        const store = tx.objectStore('accounts');
        const op = value === undefined ? store.get(id) : store.put(value, id);
        tx.oncomplete = () => { db.close(); resolve(value === undefined ? op.result || {} : value); };
        tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error('동기화 안전 기록을 저장하지 못했어요.')); };
      };
    });
  }
  async function protectedApply(ctx, doc, before, incoming, nextDoc) {
    const dk = unb64(ctx.dk);
    const recovery = { before: await seal(dk, before), incoming: await seal(dk, incoming), at: new Date().toISOString() };
    await journal(ctx.id, { ...doc, recovery });
    if (!equal(snapshot(), before)) {
      await journal(ctx.id, doc);
      throw new Error('기록이 방금 바뀌어 적용을 멈췄어요. 다시 시도해 주세요.');
    }
    // No await between the final compare and this local batch. Each touched key can be recovered
    // from the encrypted journal. A crash leaves the journal in place and stops future syncing.
    try {
      const old = values(before), next = values(incoming), touched = [];
      try {
        for (const k of new Set([...Object.keys(old), ...Object.keys(next)])) {
          if (old[k] === next[k]) continue;
          if (localStorage.getItem(k) !== (old[k] ?? null)) throw new Error('동기화 적용 중 이 기기 기록이 바뀌었어요.');
          if (Object.hasOwn(next, k)) rawSet.call(localStorage, k, next[k]); else rawRemove.call(localStorage, k);
          touched.push(k);
        }
      } catch (err) {
        for (const k of touched.reverse()) {
          if (localStorage.getItem(k) !== (next[k] ?? null)) continue;
          if (Object.hasOwn(old, k)) rawSet.call(localStorage, k, old[k]); else rawRemove.call(localStorage, k);
        }
        throw err;
      }
      await journal(ctx.id, { ...nextDoc, lastLocal: recovery.before, recovery: null });
    } catch (e) { throw new Error('기기 저장을 멈췄어요. 동기화 설정의 안전 백업은 보존됩니다.', { cause: e }); }
  }

  // ---------- 서버 ----------
  async function api(body) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, protocol: PROTOCOL }), cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || `오류 (${r.status})`), { status: r.status, body: j });
    return j;
  }
  async function getMeta(id) {
    const r = await fetch(`${API}?op=meta&id=${id}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `오류 (${r.status})`);
    return j.meta;
  }

  // ---------- 동기화 동작 ----------
  let busy = false, queued = false, pushTimer = null, attention = '';
  const age = (ctx, rev, updatedAt) => {
    if (loadState()?.id !== ctx.id) return;
    state = { ...loadState(), rev, syncedAt: updatedAt, dirtyAt: null };
    saveState(state);
  };
  const pullBlob = ctx => api({ op: 'pull', id: ctx.id, token: ctx.token });
  async function create(password) {
    return runLocked(async () => {
      if (loadState()) throw new Error('이미 이 기기에서 동기화가 켜져 있어요.');
      const id = randB32(16), dkRaw = rand(32), rec = randB32(24), token = await tokenOf(dkRaw);
      const meta = { v: 1, iter: ITER, p: await wrap(dkRaw, password), r: await wrap(dkRaw, rec) };
      const tokenHash = hex(await subtle.digest('SHA-256', enc.encode(token)));
      const initial = snapshot();
      const blob = await seal(dkRaw, initial);
      await journal(id, { anchor: blob, rev: 1 });
      const r = await api({ op: 'create', id, meta, tokenHash, blob });
      state = { id, dk: b64(dkRaw), token, rev: r.rev, syncedAt: r.updatedAt, dirtyAt: null };
      saveState(state); badge();
      return { id, rec };
    });
  }
  async function connect(id, secret, useRecovery, newPassword) {
    const meta = await getMeta(id);
    let dkRaw;
    try { dkRaw = await unwrap(useRecovery ? meta.r : meta.p, useRecovery ? clean(secret) : secret); }
    catch (e) { throw new Error(useRecovery ? '복구 코드가 맞지 않아요' : '비밀번호가 맞지 않아요'); }
    const token = await tokenOf(dkRaw);
    const ctx = { id, dk: b64(dkRaw), token };
    const blob = await pullBlob(ctx);
    const snap = blob.rev ? await open(dkRaw, blob) : { v: 1, data: {} };
    const newWrap = useRecovery ? await wrap(dkRaw, newPassword) : null;
    return { async commit() {
      return runLocked(async () => {
        if (loadState()) throw new Error('이미 이 기기에서 동기화가 켜져 있어요.');
        const latest = await pullBlob(ctx);
        if (latest.rev !== blob.rev || latest.ct !== blob.ct || latest.iv !== blob.iv) throw new Error('서버 기록이 바뀌었어요. 다시 연결해 주세요.');
        const doc = await journal(id);
        if (doc.pending || doc.conflict || doc.recovery || doc.labPending) throw new Error('이 계정의 미해결 안전 기록이 남아 있어 덮어쓸 수 없어요.');
        if (newWrap) await api({ op:'rekey', id, token, meta:{ ...meta, p:newWrap } });
        const before = snapshot();
        rawSet.call(localStorage, LOCAL_BACKUP, JSON.stringify(before));
        saveState({ ...ctx, rev:null, syncedAt:null, dirtyAt:null });
        state=loadState();
        await protectedApply(ctx, doc, before, snap, { anchor: blob, rev: blob.rev });
        age(ctx,blob.rev,blob.updatedAt || null);
      });
    }, count: Object.keys(values(snap)).length, at: blob.updatedAt, device: blob.device };
  }
  function remoteSnap(ctx, blob) {
    if (!blob.rev) throw new Error('서버 기록을 확인할 수 없어 변경을 적용하지 않았어요.');
    return open(unb64(ctx.dk), blob);
  }
  async function persistConflict(ctx, doc, blob, here) {
    const local = await seal(unb64(ctx.dk), here);
    // Do not replace an existing conflict, including after reload or a retry.
    await journal(ctx.id, { ...doc, conflict: { local, remote: blob, at: new Date().toISOString() } });
    attention = '충돌 기록 보존됨 · 동기화 설정에서 확인';
  }
  async function submit(ctx, doc) {
    const p = doc.pending;
    try {
      const r = await api({ op: p.op, id:ctx.id, token:ctx.token, baseRev:p.baseRev, mutationId:p.id, ...(p.op === 'push' ? { blob:p.blob } : {}) });
      if (p.resolution) {
        const remote = await pullBlob(ctx);
        if (remote.rev !== r.rev || remote.ct !== p.blob.ct || remote.iv !== p.blob.iv) {
          await journal(ctx.id,{...doc,pending:null, conflict:{local:await seal(unb64(ctx.dk),snapshot()),remote,at:new Date().toISOString()}, archive:p.archive });
          return false;
        }
        const before = await open(unb64(ctx.dk),p.before);
        const incoming = await remoteSnap(ctx,remote);
        if (!equal(snapshot(),before)) {
          await journal(ctx.id,{...doc,pending:null,conflict:{local:await seal(unb64(ctx.dk),snapshot()),remote,at:new Date().toISOString()},archive:p.archive});
          return false;
        }
        await protectedApply(ctx,doc,before,incoming,{...doc,pending:null,conflict:null,anchor:remote,rev:r.rev,archive:p.archive});
      } else if (p.op === 'restore') {
        const remote = await pullBlob(ctx);
        if (remote.rev !== r.rev) {
          await persistConflict(ctx,doc,remote,snapshot());
          return false;
        }
        const before = await open(unb64(ctx.dk), p.before);
        if (equal(snapshot(), before)) await protectedApply(ctx, doc, before, await remoteSnap(ctx, remote), { ...doc, pending:null, anchor:remote, rev:r.rev });
        else { await persistConflict(ctx, doc, remote, snapshot()); return false; }
      } else {
        await journal(ctx.id, { ...doc, pending:null, anchor:p.blob, rev:r.rev });
      }
      age(ctx,r.rev,r.updatedAt); return true;
    } catch (e) {
      if (e.status !== 409 || e.body.code !== 'REVISION_CONFLICT') throw e;
      const remote = await pullBlob(ctx);
      await remoteSnap(ctx, remote);
      if (p.resolution) {
        await journal(ctx.id,{...doc,pending:null,conflict:{local:await seal(unb64(ctx.dk),snapshot()),remote,at:new Date().toISOString()},archive:p.archive});
      } else { await persistConflict(ctx, doc, remote, snapshot()); }
      return false;
    }
  }
  async function cycle(manual) {
    if (busy) { queued = true; return; }
    if (!navigator.onLine || location.protocol === 'file:') return;
    busy = true;
    try {
      await runLocked(async () => {
        const ctx = loadState();
        state = ctx;
        if (!ctx) return;
        let doc = await journal(ctx.id);
        if (doc.labPending) {
          attention='이 기기 검진 공유 화면에서 미완료 동기화를 확인해 주세요.';
          if(manual)toast(attention);
          return;
        }
        if (!doc.recovery && doc.pending?.resolution) {
          if (!(await submit(ctx,doc))) return;
          doc = await journal(ctx.id);
        }
        if (doc.recovery || doc.conflict) {
          attention = doc.recovery ? '안전 복구가 필요해 동기화 일시 중지' : '충돌 기록 보존됨 · 동기화 설정에서 확인';
          if (manual) toast(esc(attention), 7000);
          return;
        }
        if (doc.pending) {
          if (!(await submit(ctx, doc))) return;
          doc = await journal(ctx.id);
        }
        const remote = await pullBlob(ctx);
        const incoming = await remoteSnap(ctx, remote);
        const here = snapshot();
        attention = '';
        if (equal(here, incoming)) {
          await journal(ctx.id, { ...doc, anchor:remote, rev:remote.rev });
          age(ctx,remote.rev,remote.updatedAt);
          if (manual) toast('☁️ 이미 최신이에요');
          return;
        }
        // Legacy state alone cannot prove that its snapshot was the last acknowledged one.
        if (!doc.anchor || !doc.rev || remote.rev < doc.rev) {
          await persistConflict(ctx, doc, remote, here);
          toast(esc(attention), 7000); return;
        }
        const base = await open(unb64(ctx.dk), doc.anchor);
        if (remote.rev === doc.rev && !equal(incoming, base)) {
          await persistConflict(ctx, doc, remote, here);
          return;
        }
        if (equal(here, base)) {
          if (!manual) { attention = '다른 기기 변경 확인 · 동기화 설정에서 적용'; return; }
          // Captured here may have changed while decrypting the baseline; protectedApply rechecks.
          await protectedApply(ctx, doc, here, incoming, { ...doc, anchor:remote, rev:remote.rev });
          age(ctx,remote.rev,remote.updatedAt);
          if (manual) toast('☁️ 최신 기록을 불러왔어요');
          if (document.visibilityState === 'visible') {
            sessionStorage.setItem('argon_sync_toast', '☁️ 최신 기록을 불러왔어요');
            location.reload();
          }
          return;
        }
        if (remote.rev !== doc.rev || !equal(incoming, base)) {
          await persistConflict(ctx, doc, remote, here);
          toast(esc(attention), 7000); return;
        }
        const blob = await seal(unb64(ctx.dk), carryRemoteLab(here,incoming));
        doc = await journal(ctx.id, { ...doc, pending:{ id:crypto.randomUUID(), op:'push', baseRev:remote.rev, blob } });
        await submit(ctx, doc);
      });
    } catch (e) {
      attention = e.status === 426 ? '안전한 동기화를 위해 앱을 업데이트해 주세요.' : '동기화 일시 중지 · 이 기기 기록 유지';
      if (manual) toast('☁️ 동기화 실패: ' + esc(e.message), 7000);
      if (!e.status || e.status >= 500) schedulePush(30000);
    } finally {
      busy = false; state = loadState(); stamp();
      if (queued) { queued = false; schedulePush(0); }
    }
  }
  async function pull(manual) { return cycle(manual); }
  async function push(force) {
    if (force === true) throw new Error('강제 저장은 사용할 수 없어요.');
    return cycle(false);
  }
  function schedulePush(ms) { clearTimeout(pushTimer); pushTimer = setTimeout(() => cycle(false), ms == null ? 2500 : ms); }
  addEventListener('storage', e => {
    if (e.key === STATE_KEY) { state = loadState(); stamp(); }
    if (synced(e.key) && loadState()) schedulePush();
  });
  Storage.prototype.setItem = function (k, v) {
    const changed = this === localStorage && synced(k) && localStorage.getItem(k) !== String(v);
    rawSet.call(this, k, v);
    if (changed && loadState()) schedulePush();
  };
  Storage.prototype.removeItem = function (k) {
    const changed = this === localStorage && synced(k) && localStorage.getItem(k) !== null;
    rawRemove.call(this, k);
    if (changed && loadState()) schedulePush();
  };

  // ---------- 화면 ----------
  function toast(html, ms = 4000) {
    const t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.className = 'fixed left-1/2 -translate-x-1/2 bottom-5 z-[70] max-w-sm w-[calc(100%-1.5rem)] bg-slate-900 text-white text-xs font-bold rounded-xl px-4 py-3 shadow-2xl leading-relaxed';
    t.innerHTML = html; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }
  const ago = iso => { if (!iso) return '-'; const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  function stamp() { const el = document.getElementById('syncStatusLine'); if (el && state) el.textContent = `마지막 동기화 ${ago(state.syncedAt)}${attention ? ' · ' + attention : ''}`; badge(); }
  function badge() { const b = document.getElementById('syncNavBtn'); if (b) b.innerHTML = `☁️ 기기 동기화 <span class="ml-1 text-[10px] px-1.5 py-0.5 rounded-full ${state ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${state ? '켜짐' : '꺼짐'}</span>`; }

  let modal = null;
  function closeModal() { if (modal) { modal.remove(); modal = null; } }
  function show(inner) {
    closeModal();
    modal = document.createElement('div');
    modal.className = 'fixed inset-0 z-[60] bg-slate-900/50 flex items-end sm:items-center justify-center p-3';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', '기기 동기화');
    modal.innerHTML = `<div class="card bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl max-h-[90vh] overflow-auto">${inner}</div>`;
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    document.body.appendChild(modal);
    const f = modal.querySelector('input'); if (f) f.focus();
    return modal;
  }
  const head = (title, sub) => `<div class="flex items-start justify-between gap-2 mb-3"><div><p class="font-extrabold text-slate-900">${title}</p>${sub ? `<p class="text-xs text-slate-500 mt-0.5">${sub}</p>` : ''}</div><button type="button" data-close class="text-slate-400 text-lg font-bold px-1" aria-label="닫기">✕</button></div>`;
  const inp = (id, label, type = 'password', ph = '', extra = '') => `<label class="block text-[11px] font-bold text-slate-500">${label}<input id="${id}" type="${type}" placeholder="${ph}" ${extra} class="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"></label>`;
  const btn = (id, text, cls = 'bg-indigo-600 text-white') => `<button type="button" id="${id}" class="w-full py-2.5 rounded-xl font-bold text-sm ${cls}">${text}</button>`;
  const err = () => `<p id="syncErr" class="text-xs text-rose-600 hidden"></p>`;
  function fail(m) { const e = modal && modal.querySelector('#syncErr'); if (e) { e.textContent = m; e.classList.remove('hidden'); } }
  function wire(map) { modal.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal); Object.entries(map).forEach(([id, fn]) => { const el = modal.querySelector('#' + id); if (el) el.onclick = fn; }); }
  async function working(btnId, fn) {
    const b = modal.querySelector('#' + btnId), t = b.textContent; b.disabled = true; b.textContent = '잠시만요…'; b.style.opacity = '.6';
    try { await fn(); } catch (e) { fail(e.message || '실패했어요'); } finally { if (b.isConnected) { b.disabled = false; b.textContent = t; b.style.opacity = ''; } }
  }

  function openSync() {
    if (typeof closeSideNav === 'function') closeSideNav();
    if (!subtle) return show(head('☁️ 기기 동기화') + '<p class="text-sm text-slate-600">이 브라우저는 암호화 기능을 지원하지 않아요. 최신 크롬·사파리에서 열어주세요.</p>'), wire({});
    state ? viewOn() : viewOff();
  }
  function viewOff() {
    show(head('☁️ 기기 동기화', '폰과 PC에서 같은 데이터를 봐요') + `
      <ul class="text-xs text-slate-600 space-y-1 mb-4">
        <li>🔒 이 기기에서 <b>비밀번호로 암호화</b>해서 올려요. 서버도 내용을 못 봐요.</li>
        <li>🔄 내 변경은 자동으로 올리고, 다른 기기 변경은 동기화 설정에서 적용해요.</li>
        <li>🔑 비밀번호를 잊어도 <b>복구 코드</b>로 열 수 있어요.</li>
      </ul>
      <div class="space-y-2">${btn('sNew', '이 기기 데이터로 새로 시작')}${btn('sJoin', '다른 기기에서 만든 동기화 연결', 'bg-white border border-slate-200 text-slate-700')}</div>`);
    wire({ sNew: viewCreate, sJoin: viewJoin });
  }
  function viewCreate() {
    show(head('새 동기화 만들기', '지금 이 기기 데이터를 올려요') + `<div class="space-y-2">
      ${inp('sPw', '비밀번호 (8자 이상)', 'password', '', 'autocomplete="new-password"')}${inp('sPw2', '비밀번호 확인', 'password', '', 'autocomplete="new-password"')}
      <p class="text-[11px] text-slate-400">이 비밀번호는 서버로 가지 않아요. 다른 기기에서 연결할 때 필요해요.</p>
      ${err()}${btn('sGo', '만들기')}</div>`);
    wire({ sGo: () => working('sGo', async () => {
      const p = modal.querySelector('#sPw').value, p2 = modal.querySelector('#sPw2').value;
      if (p.length < 8) throw new Error('비밀번호는 8자 이상으로 해주세요.');
      if (p !== p2) throw new Error('비밀번호 확인이 달라요.');
      const { id, rec } = await create(p);
      viewKeys(id, rec);
    }) });
  }
  function viewKeys(id, rec) {
    const box = (label, v) => `<div class="bg-slate-50 border border-slate-200 rounded-xl p-3"><p class="text-[11px] font-bold text-slate-500">${label}</p><div class="flex items-center gap-2 mt-1"><code class="flex-1 font-mono font-extrabold text-sm text-slate-900 break-all">${v}</code><button type="button" data-copy="${v}" class="shrink-0 text-xs font-bold text-indigo-600 px-2 py-1 rounded-md bg-indigo-50">복사</button></div></div>`;
    show(head('✅ 동기화를 켰어요', '아래 두 가지를 꼭 저장해 두세요') + `<div class="space-y-2">
      ${box('동기화 ID (다른 기기 연결할 때)', group(id))}
      ${box('복구 코드 (비밀번호를 잊었을 때, 다시 안 보여줘요)', group(rec))}
      <p class="text-[11px] text-amber-600 font-bold">복구 코드는 지금만 보여줘요. 메모 앱이나 비밀번호 관리자에 저장해 두세요.</p>
      <label class="flex items-center gap-2 text-xs font-bold text-slate-700"><input type="checkbox" id="sSaved"> 안전한 곳에 저장했어요</label>
      ${btn('sDone', '완료')}</div>`);
    modal.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = '복사됨'; } catch (e) { b.textContent = '길게 눌러 복사'; } });
    const done = modal.querySelector('#sDone'); done.disabled = true; done.style.opacity = '.5';
    modal.querySelector('#sSaved').onchange = e => { done.disabled = !e.target.checked; done.style.opacity = e.target.checked ? '' : '.5'; };
    modal.querySelector('[data-close]').remove();
    done.onclick = () => { closeModal(); toast('☁️ 동기화를 켰어요. 다른 기기에서 ID와 비밀번호로 연결하세요.'); };
  }
  function viewJoin(useRecovery) {
    useRecovery = useRecovery === true;
    show(head('다른 기기의 동기화 연결', '이 기기 데이터는 동기화 데이터로 바뀌어요') + `<div class="space-y-2">
      ${inp('sId', '동기화 ID', 'text', 'XXXX-XXXX-XXXX-XXXX', 'autocomplete="off" autocapitalize="characters"')}
      ${useRecovery ? inp('sRec', '복구 코드', 'text', 'XXXX-XXXX-…', 'autocomplete="off" autocapitalize="characters"') + inp('sNewPw', '새 비밀번호 (8자 이상)', 'password', '', 'autocomplete="new-password"') : inp('sPw', '비밀번호', 'password', '', 'autocomplete="current-password"')}
      ${err()}${btn('sGo', '연결하기')}
      <button type="button" id="sAlt" class="w-full text-xs font-bold text-slate-500 py-1">${useRecovery ? '비밀번호로 연결하기' : '비밀번호를 잊었어요 (복구 코드로 연결)'}</button></div>`);
    wire({ sAlt: () => viewJoin(!useRecovery), sGo: () => working('sGo', async () => {
      const id = clean(modal.querySelector('#sId').value);
      if (id.length !== 16) throw new Error('동기화 ID를 확인해 주세요 (16자리).');
      let c;
      if (useRecovery) {
        const rec = clean(modal.querySelector('#sRec').value), np = modal.querySelector('#sNewPw').value;
        if (rec.length !== 24) throw new Error('복구 코드를 확인해 주세요 (24자리).');
        if (np.length < 8) throw new Error('새 비밀번호는 8자 이상으로 해주세요.');
        c = await connect(id, rec, true, np);
      } else c = await connect(id, modal.querySelector('#sPw').value, false);
      viewConfirmJoin(c);
    }) });
  }
  function viewConfirmJoin(c) {
    show(head('이 기기 데이터를 바꿀까요?') + `<div class="space-y-3 text-sm text-slate-600">
      <p>동기화 데이터(${esc(c.device || '다른 기기')} · ${ago(c.at)} 저장)로 <b>이 기기의 가계부·주식·자산 데이터가 바뀌어요.</b></p>
      <p class="text-xs text-slate-500">지금 이 기기 데이터는 동기화 설정에서 한 번 되돌릴 수 있게 보관해 둬요.</p>
      ${btn('sYes', '바꾸고 연결하기')}${btn('sNo', '취소', 'bg-white border border-slate-200 text-slate-600')}</div>`);
    wire({ sNo: closeModal, sYes: () => working('sYes', async () => { await c.commit(); sessionStorage.setItem('argon_sync_toast', '☁️ 동기화에 연결했어요. 이제 이 기기도 자동으로 맞춰져요.'); location.reload(); }) });
  }
  // Resolve only from a distinguishable three-way base. Missing keys/records are not inferred
  // as deletes without a verified base, and only the known medication schema is merged row-wise.
  function mergeMedication(base, local, remote) {
    if ([base,local,remote].some(v=>typeof v!=='string')) return undefined;
    try {
      const inputs = [base,local,remote].map(JSON.parse);
      const idx = inputs.map(o=>{
        if (!o || !Array.isArray(o.items) || Object.keys(o).some(k=>k!=='items' && k!=='log')) throw Error('unknown format');
        const m=new Map();
        for (const row of o.items) {
          if (!row || !Number.isSafeInteger(row.id) || row.id<=0 || m.has(row.id)) throw Error('invalid record id');
          m.set(row.id,row);
        }
        return m;
      });
      const repr = JSON.stringify, pick = (b,l,r) => repr(l)===repr(r)?[true,l]:repr(l)===repr(b)?[true,r]:repr(r)===repr(b)?[true,l]:[false];
      const [logs,log] = pick(...inputs.map(o=>o.log));
      if (!logs) return undefined;   // dose/history may be coupled to item changes; review manually
      const [anchor,l,r]=idx;
      // Coupled changes to counts and intake history are never auto-merged.
      if (repr(inputs[0].log)!==repr(inputs[1].log) || repr(inputs[0].log)!==repr(inputs[2].log)) return undefined;
      const items=[];
      for (const id of new Set([...r.keys(),...l.keys(),...anchor.keys()])) {
        const [ok,row]=pick(anchor.get(id),l.get(id),r.get(id));
        if(!ok)return undefined;
        if(row)items.push(row);
      }
      return JSON.stringify(log===undefined?{items}:{items,log});
    } catch { return undefined; }
  }
  async function reviewPlan(ctx,doc,remote,here) {
    const dk=unb64(ctx.dk), remoteClear=await remoteSnap(ctx,remote), server=values(remoteClear), local=values(here);
    const base=!doc.recovery && doc.anchor && Number.isSafeInteger(doc.rev) && doc.rev<remote.rev
      ? values(await open(dk,doc.anchor)) : null;
    const out=Object.create(null), undecided=[];
    const filter=k=>Object.prototype.hasOwnProperty.call(server,k) || Object.prototype.hasOwnProperty.call(local,k) || (base && Object.prototype.hasOwnProperty.call(base,k));
    const archivedLocal=values(await open(dk,doc.recovery?.before || doc.conflict.local));
    const attempted=doc.recovery?values(await open(dk,doc.recovery.incoming)):null;
    for(const k of new Set([...Object.keys(server),...Object.keys(local),...Object.keys(base||{}),...Object.keys(archivedLocal),...Object.keys(attempted||{})])) {
      const r=server[k], l=local[k], a=base?.[k];
      const changedAfterConflict=archivedLocal[k]!==l;
      if(doc.recovery){
        if(l===r && l===archivedLocal[k] && l===attempted[k]){if(l!==undefined)out[k]=l;continue;}
        undecided.push({key:k,local:l,remote:r,archived:archivedLocal[k],attempted:attempted[k],changedAfterConflict:true,recovering:true});
        continue;
      }
      if(l===r && !changedAfterConflict) { if(l!==undefined)out[k]=l; continue; }
      if(base && !changedAfterConflict && filter(k)) {
        if(l===a) { if(r!==undefined)out[k]=r; continue; }
        if(r===a) { if(l!==undefined)out[k]=l; continue; }
        if(k==='argon_meds_v1') {
          const merge=mergeMedication(a,l,r);
          if(merge!==undefined){out[k]=merge;continue;}
        }
      }
      undecided.push({ key:k, local:l, remote:r, archived:archivedLocal[k], changedAfterConflict });
    }
    return {out,undecided,remoteClear};
  }
  const sameEnvelope=(a,b)=>!!a&&!!b&&a.ct===b.ct&&a.iv===b.iv;
  const sameServer=(a,b)=>sameEnvelope(a,b)&&a.rev===b.rev;
  const marker=doc=>doc.recovery ? ['local-apply',doc.recovery.before,doc.recovery.incoming]
                                : doc.conflict ? ['conflict',doc.conflict.local,doc.conflict.remote] : null;
  const sameMarker=(a,b)=>!!a&&!!b&&a[0]===b[0]&&sameEnvelope(a[1],b[1])&&sameEnvelope(a[2],b[2]);
  async function reviewConflict() {
    let preview;
    await runLocked(async()=>{
      const ctx=loadState(),doc=ctx&&await journal(ctx.id);
      if(!doc || !marker(doc) || doc.labPending || (doc.pending?.resolution&&!doc.recovery))
        throw new Error('현재 해결할 수 있는 일반 동기화 문제가 없어요. 미완료 검진 동기화는 검진 화면에서 확인해 주세요.');
      const remote=await pullBlob(ctx), here=snapshot();
      const plan=await reviewPlan(ctx,doc,remote,here);
      preview={id:ctx.id,marker:marker(doc),remote,here,plan};
    });
    const {plan}=preview;
    show(head('동기화 충돌 검토') + '<p>양쪽 기록을 먼저 보관했어요. 달라진 항목은 어느 기록을 사용할지 선택해 주세요.</p>' +
      (plan.undecided.length ? '<div id="sChoice"></div>' : '<p>겹치지 않는 변경을 같이 보존할 수 있어요.</p>') +
      err() + btn('sResolve','선택한 기록 확인 후 적용') + btn('sBack','돌아가기','bg-white border border-slate-200'));
    plan.undecided.forEach((field,i)=>{
      const group=document.createElement('fieldset'),name=document.createElement('legend');
      name.textContent=field.key==='argon_meds_v1'?'복약·영양제':field.key;
      group.append(name);
      for(const [id,value] of Object.entries({local:field.local,remote:field.remote,...(field.changedAfterConflict?{archived:field.archived}:{}),...(field.recovering?{attempted:field.attempted}:{})})){
        const row=document.createElement('label'),radio=document.createElement('input'),detail=document.createElement('details'),label=document.createElement('summary'),code=document.createElement('pre');
        radio.type='radio'; radio.name='safe-choice-'+i; radio.value=id;
        const title={local:'지금 이 기기',remote:'지금 서버',archived:'복구 전 원본',attempted:'중단 당시 적용하려던 기록'}[id];
        row.append(radio,document.createTextNode(title+(value===undefined?' (기록 없음)':'')));
        label.textContent=title+' 기록 확인'; code.textContent=value??'기록 없음';
        detail.append(label,code); group.append(row,detail);
      }
      modal.querySelector('#sChoice').append(group);
    });
    wire({sBack:viewOn,sResolve:()=>working('sResolve',async()=>{
      const decisions=plan.undecided.map((f,i)=>{
        const radio=modal.querySelector('input[name="safe-choice-'+i+'"]:checked');
        if(!radio)throw new Error('모든 충돌 항목을 선택해 주세요.');
        return [f.key,f[radio.value]];
      });
      if(!confirm('검토한 기록을 적용할까요? 이전 기록은 기기에 별도로 보존돼요.')) return;
      await runLocked(async()=>{
        const ctx=loadState(),doc=ctx?.id===preview.id&&await journal(ctx.id);
        if(!doc || doc.labPending || (doc.pending?.resolution&&!doc.recovery) ||
           !sameMarker(marker(doc),preview.marker) || !equal(snapshot(),preview.here))
          throw new Error('검토하는 사이 기록이 바뀌었어요. 다시 확인해 주세요.');
        const remote=await pullBlob(ctx);
        if(!sameServer(remote,preview.remote))throw new Error('서버 기록이 바뀌었어요. 다시 확인해 주세요.');
        const data=Object.assign(Object.create(null),plan.out);
        for(const [k,v] of decisions)if(typeof v==='string')data[k]=v;
        const before=await seal(unb64(ctx.dk),preview.here),blob=await seal(unb64(ctx.dk),carryRemoteLab({v:1,data},plan.remoteClear));
        if(!equal(snapshot(),preview.here))throw Error('검토 뒤 이 기기 기록이 바뀌었어요. 다시 확인해 주세요.');
        const archive=[...(doc.archive||[]),{conflict:doc.conflict||null,recovery:doc.recovery||null,pending:doc.pending||null,before,remote,at:new Date().toISOString()}];
        // Preserve the older intent before replacing it, in the same journal transaction.
        const staged=await journal(ctx.id,{...doc,recovery:null,archive,pending:{resolution:true,op:'push',baseRev:remote.rev,id:crypto.randomUUID(),before,blob,archive}});
        if(await submit(ctx,staged)){attention='';viewOn();toast('양쪽 이전 기록은 보관했고, 선택한 기록으로 동기화를 재개했어요.');}
        else throw new Error('다른 기기의 변경을 감지했어요. 기록을 보존했고 적용을 멈췄어요.');
      });
    })});
  }

  function viewOn() {
    const hasLocal = true; // v2 previous encrypted snapshots are checked when requested
    show(head('☁️ 기기 동기화 <span class="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 align-middle">켜짐</span>') + `<div class="space-y-3">
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-3">
        <p class="text-[11px] font-bold text-slate-500">동기화 ID</p>
        <div class="flex items-center gap-2 mt-1"><code class="flex-1 font-mono font-extrabold text-sm text-slate-900">${group(state.id)}</code><button type="button" id="sCopy" class="text-xs font-bold text-indigo-600 px-2 py-1 rounded-md bg-indigo-50">복사</button></div>
        <p id="syncStatusLine" class="text-[11px] text-slate-500 mt-2"></p>
      </div>
      ${btn('sNow', '지금 동기화')}
      ${btn('sReview', '충돌·중단 기록 검토 및 재개', 'bg-white border border-slate-200')}
      ${btn('sSafety', '충돌·미전송 기록 백업', 'bg-white border border-slate-200 text-slate-700')}
      <details class="text-xs"><summary class="font-bold text-slate-500 cursor-pointer py-1">되돌리기 · 끄기</summary>
        <div class="space-y-2 mt-2">
          ${btn('sPrev', '서버를 바로 전 버전으로 되돌리기', 'bg-white border border-slate-200 text-slate-700')}
          ${hasLocal ? btn('sLocal', '이 기기의 직전 데이터로 되돌리기', 'bg-white border border-slate-200 text-slate-700') : ''}
          ${btn('sOff', '이 기기에서 동기화 끄기', 'bg-white border border-slate-200 text-slate-700')}
          ${btn('sDel', '서버 데이터 삭제 (모든 기기 동기화 끝)', 'bg-white border border-rose-200 text-rose-600')}
          <p class="text-[10px] text-slate-400">끄거나 삭제해도 이 기기 데이터는 그대로 남아요.</p>
        </div></details>
      ${err()}</div>`);
    stamp();
    wire({
      sCopy: async () => { try { await navigator.clipboard.writeText(group(state.id)); modal.querySelector('#sCopy').textContent = '복사됨'; } catch (e) {} },
      sNow: () => working('sNow', async () => { await cycle(true); stamp(); }),
      sReview: () => working('sReview', reviewConflict),
      sSafety: () => working('sSafety', async () => runLocked(async () => {
        const ctx = loadState();
        if (!ctx) throw new Error('동기화 계정을 확인할 수 없어요.');
        const doc = await journal(ctx.id), dk = unb64(ctx.dk);
        // Owner-initiated local backup only; no credentials, external upload or implicit resolution.
        const items = { current: snapshot() };
        if(doc.labPending){const x=await open(dk,doc.labPending.proof);items.protectedExamPending={before:x.before,proposed:x.next};}
        const entries = { attempted:doc.pending?.blob, pendingRestoreBefore:doc.pending?.before, local:doc.conflict?.local, remote:doc.conflict?.remote, before:doc.recovery?.before, incoming:doc.recovery?.incoming, previous:doc.lastLocal };
        for (const [name, blob] of Object.entries(entries)) if (blob) {
          const data = values(await open(dk,blob));
          items[name] = carryRemoteLab({v:1,data},await open(dk,blob));
        }
        const archive = [];
        for(const t of doc.archive || []) {
          const row = {at:t.at};
          for(const [k,b] of Object.entries({local:t.conflict?.local,remote:t.remote,conflictRemote:t.conflict?.remote,before:t.before,attempted:t.pending?.blob,priorRecoveryBefore:t.recovery?.before,priorRecoveryIncoming:t.recovery?.incoming})) {
            if(b){const item=await open(dk,b);row[k]=carryRemoteLab({v:1,data:values(item)},item);}
          }
          if(t.labProof)row.exam=await open(dk,t.labProof);
          if(t.labPriorJob)row.priorExamIntent=await open(dk,t.labPriorJob.proof);
          archive.push(row);
        }
        const url = URL.createObjectURL(new Blob([JSON.stringify({ kind:'dd-sync-recovery', v:1, items, archive },null,2)],{type:'application/json'}));
        const link = document.createElement('a'); link.href=url; link.download='deundeun-sync-recovery.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('복구 파일에는 동기화 기록이 들어 있어요. 이 기기에 안전하게 보관해 주세요.', 7000);
      })),
      sPrev: () => working('sPrev', async () => {
        if (!confirm('서버 데이터를 바로 전 버전으로 되돌리고 이 기기에도 적용할까요?')) return;
        await runLocked(async () => {
          const ctx = loadState(), doc = ctx && await journal(ctx.id);
          if (!doc?.anchor || doc.conflict || doc.recovery || doc.pending || doc.labPending) throw new Error('미해결 기록을 먼저 백업해 주세요. 서버 복원은 보류했어요.');
          const before = snapshot();
          if (!equal(before, await open(unb64(ctx.dk),doc.anchor))) throw new Error('이 기기에 미전송 변경이 있어 서버 복원을 보류했어요.');
          const current=await remoteSnap(ctx,await pullBlob(ctx));
          if(current.data[LAB_WIRE]!==undefined || current.data[LAB_LEGACY]!==undefined)throw Error('검진 기록 보호를 위해 전체 서버 복원을 중지했어요.');

          const staged = await journal(ctx.id, { ...doc, pending:{ op:'restore', id:crypto.randomUUID(), baseRev:doc.rev, before:await seal(unb64(ctx.dk),before) } });
          if (await submit(ctx,staged)) location.reload(); else throw new Error('다른 기기의 변경이 있어 복원을 멈췄어요.');
        });
      }),
      sLocal: () => working('sLocal', async () => {
        if (!confirm('이 기기의 직전 기록을 복원할까요? 서버에는 다음 동기화 때 리비전이 일치할 때만 반영됩니다.')) return;
        await runLocked(async () => {
          const ctx = loadState(), doc = ctx && await journal(ctx.id);
          if (!doc?.anchor || doc.conflict || doc.recovery || doc.pending || doc.labPending) throw new Error('미해결 기록이 있어 복원을 멈췄어요.');
          const before = snapshot();
          if (!equal(before, await open(unb64(ctx.dk),doc.anchor))) throw new Error('이 기기의 미전송 기록을 먼저 보존해 주세요.');
          const prior = doc.lastLocal ? await open(unb64(ctx.dk),doc.lastLocal) : JSON.parse(localStorage.getItem(LOCAL_BACKUP));
          if (!prior) throw new Error('되돌릴 이전 기기 기록이 없어요.');
          await protectedApply(ctx,doc,before,prior,doc);
        });
        await cycle(true);
      }),
      sOff: () => working('sOff', async () => {
        if (!confirm('이 기기에서 동기화를 끌까요? 데이터는 그대로 남아요.')) return;
        await runLocked(async () => {
          const ctx = loadState();
          if (ctx) {
            const doc = await journal(ctx.id);
            if (doc.conflict || doc.pending || doc.recovery || doc.labPending || doc.archive?.length) throw new Error('보존 기록을 다시 열 수 있도록 동기화 설정을 유지해 주세요.');
          }
          state = null; saveState(null);
        });
        closeModal(); badge(); toast('☁️ 이 기기에서 동기화를 껐어요');
      }),
      sDel: () => working('sDel', async () => {
        if (!confirm('서버에 저장된 동기화 데이터를 지울까요? 모든 기기에서 동기화가 끝나요. (각 기기의 데이터는 그대로)')) return;
        await runLocked(async () => {
          const ctx = loadState(), doc = ctx && await journal(ctx.id);
          if (!doc?.anchor || doc.pending || doc.conflict || doc.recovery || doc.labPending || doc.lastLocal || doc.archive?.length || !equal(snapshot(),await open(unb64(ctx.dk),doc.anchor))) throw new Error('미해결 기록, 미전송 변경 또는 보존된 복구 기록이 있어 삭제를 멈췄어요.');
          const current=await remoteSnap(ctx,await pullBlob(ctx));
          if(current.data[LAB_WIRE]!==undefined||current.data[LAB_LEGACY]!==undefined)throw Error('검진 기록이 포함돼 서버 삭제를 보류했어요.');
          await api({op:'delete',id:ctx.id,token:ctx.token,baseRev:doc.rev});
          state = null; saveState(null);
        });
        closeModal(); badge(); toast('☁️ 서버 데이터를 지웠어요');
      })
    });
  }

  function addNavButton() {
    const nav = document.getElementById('sideNav');
    if (!nav || document.getElementById('syncNavBtn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'syncNavBtn'; b.className = 'w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100';
    b.addEventListener('click', openSync);
    let foot = nav.querySelector('.mt-auto');
    if (!foot) { foot = document.createElement('div'); foot.className = 'mt-auto pt-3 border-t border-slate-100'; nav.appendChild(foot); }
    foot.insertBefore(b, foot.firstChild);
    badge();
  }

  function start() {
    addNavButton();
    const t = sessionStorage.getItem('argon_sync_toast');
    if (t) { sessionStorage.removeItem('argon_sync_toast'); setTimeout(() => toast(esc(t), 6000), 400); }
    if (state && location.protocol !== 'file:') {
      pull(false);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') pull(false);
        else if (loadState()) push(false);
      });
      window.addEventListener('online', () => cycle(false));
    }
  }
  if (document.getElementById('sharedNav')) window.addEventListener('dd:sidenav-ready', start, { once: true });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.openSync = openSync;
  const labCompare=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const sameLab=(a,b)=>labCompare(a)===labCompare(b);
  const labMap=rows=>new Map(rows.map(row=>[row.id,row]));
  const labDecode=(lab,x)=>lab.normalizeWire(x===undefined?[]:JSON.parse(x));
  async function finishExamIntent(ctx,lab,doc){
    const dk=unb64(ctx.dk), job=doc.labPending, proof=await open(dk,job.proof);
    const before=labDecode(lab,proof.before), next=labDecode(lab,proof.next);
    const quarantine=labDecode(lab,proof.quarantine);
    let remote=await pullBlob(ctx);
    const justProposed=r=>job.blob && r.rev===proof.base.rev+1 && sameEnvelope(r,job.blob);
    if(job.blob && sameServer(remote,proof.base)){
      await lab.preflightShared(before,next,quarantine);
      await api({op:'push',id:ctx.id,token:ctx.token,baseRev:proof.base.rev,mutationId:job.id,blob:job.blob});
      remote=await pullBlob(ctx);
    }
    if(job.blob?!justProposed(remote):!sameServer(remote,proof.base))
      throw Error('서버 기록이 다시 변경됐어요. 공유 검진의 ‘충돌·중단 기록 검토’에서 양쪽 기록을 확인해 주세요.');
    const here=lab.normalizeWire(await lab.sharedProjection());
    if(!sameLab(here,before)&&!sameLab(here,next))
      throw Error('이 기기 검진 기록이 바뀌었어요. 공유 검진의 ‘충돌·중단 기록 검토’에서 확인해 주세요.');
    await lab.applyVerifiedShared(sameLab(here,next)?next:before,next,quarantine);
    const labAnchor=await seal(dk,{rows:JSON.stringify(next)});
    // Examine only the protected subset if other synchronized screens also changed.
    // A general sync anchor must never claim that unapplied records are already local.
    const generalMatches=equal(snapshot(),await remoteSnap(ctx,remote));
    const updated={...doc,...(generalMatches?{anchor:remote,rev:remote.rev}:{}),labAnchor,labPending:null};
    await journal(ctx.id,updated);
    if(generalMatches)age(ctx,remote.rev,remote.updatedAt);
    window.dispatchEvent(new Event('dd:lab-protected-change'));
  }
  async function stageExamIntent(ctx,lab,doc,{here,there,remote,remoteClear,rows,quarantine=[]}){
    const dk=unb64(ctx.dk);
    await lab.preflightShared(here,rows,quarantine);
    const next=JSON.stringify(rows);
    const blob=sameLab(rows,there)?null:await seal(dk,{...remoteClear,data:{...remoteClear.data,[LAB_WIRE]:next}});
    const proof=await seal(dk,{before:JSON.stringify(here),next,quarantine:JSON.stringify(quarantine),
      base:{rev:remote.rev,ct:remote.ct,iv:remote.iv}});
    const pending={id:crypto.randomUUID(),proof,blob};
    const saved=await journal(ctx.id,{...doc,labPending:pending});
    await finishExamIntent(ctx,lab,saved);
  }
  async function syncProtectedExams(){
    return runLocked(async()=>{
      const ctx=loadState(), lab=window.DDLabCanonical;
      if(!ctx || !lab)throw Error('이 기기에서 먼저 기기 동기화를 연결해 주세요.');
      const binding=localStorage.getItem(LAB_BIND);
      if(binding && binding!==ctx.id)throw Error('공유 검진 영역이 이전 계정에 연결돼 있어요. 기록을 보내지 않았어요.');
      let doc=await journal(ctx.id);
      if(doc.conflict || doc.recovery || doc.pending)throw Error('기존 미해결·미전송 기록을 먼저 확인해 주세요.');
      const dk=unb64(ctx.dk), decode=x=>labDecode(lab,x);
      if(doc.labPending){await finishExamIntent(ctx,lab,doc);return;}
      const remote=await pullBlob(ctx), snap=await remoteSnap(ctx,remote);
      if(!equal(snapshot(),snap))throw Error('검진 외 기기 데이터와 서버가 일치하지 않아요. 먼저 일반 동기화를 마쳐 주세요.');
      const here=decode(JSON.stringify(await lab.sharedProjection())), there=decode(snap.data[LAB_WIRE]);
      const base=doc.labAnchor?decode((await open(dk,doc.labAnchor)).rows):[];
      const src=labMap(here), dst=labMap(there), old=labMap(base), next=[];
      for(const id of new Set([...src.keys(),...dst.keys(),...old.keys()])){
        const a=old.get(id), l=src.get(id), r=dst.get(id);
        if(a&&(!r||!l))throw Error('기존 검진 기록이 한쪽에 없어 자동 적용하지 않았어요.');
        const picked=sameLab(l,r)?l:sameLab(l,a)?r:sameLab(r,a)?l:undefined;
        if(!picked || (a && (picked.rev<a.rev || (a.tombstone&&!picked.tombstone))))throw Error('같은 검진 기록이 양쪽에서 바뀌었어요. 원본을 보존했고 자동 적용하지 않았어요.');
        next.push(picked);
      }
      const rows=lab.normalizeWire(next);
      if(!binding)rawSet.call(localStorage,LAB_BIND,ctx.id);
      await stageExamIntent(ctx,lab,doc,{here,there,rows,remote,remoteClear:snap});
    });
  }

  async function restoredExamId(account,original){
    // Same account and retired row always resolve to the same replacement identity,
    // including a second review after a previously acknowledged server update.
    const bytes=new Uint8Array(await subtle.digest('SHA-256',enc.encode('lab-restore-v1:'+account+':'+original))).slice(0,16);
    bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    const h=hex(bytes);
    return 'new:'+h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }
  async function reviewExamSync(){
    let preview;
    await runLocked(async()=>{
      const ctx=loadState(), lab=window.DDLabCanonical;
      if(!ctx || !lab)throw Error('기기 동기화 계정을 연결해 주세요.');
      const binding=localStorage.getItem(LAB_BIND);
      if(binding && binding!==ctx.id)throw Error('이 검진 공유 영역은 다른 계정에 연결되어 있어요.');
      const doc=await journal(ctx.id);
      if(doc.conflict || doc.recovery || doc.pending)throw Error('일반 동기화의 미해결 기록을 먼저 확인해 주세요.');
      const remote=await pullBlob(ctx), remoteClear=await remoteSnap(ctx,remote), dk=unb64(ctx.dk);
      values(remoteClear);
      const here=await lab.sharedProjection(), there=labDecode(lab,remoteClear.data[LAB_WIRE]);
      const localQuarantine=await lab.quarantinedShared();
      const proof=doc.labPending?await open(dk,doc.labPending.proof):null;
      const before=labDecode(lab,proof?.before), attempted=labDecode(lab,proof?.next);
      const archivedQuarantine=labDecode(lab,proof?.quarantine);
      const maps=[here,there,before,attempted].map(labMap);
      const quarantined=labMap(localQuarantine);
      const keep=[], review=[];
      for(const id of new Set(maps.flatMap(m=>[...m.keys()]))){
        const options=maps.map(m=>m.get(id));
        const known=options.filter(Boolean);
        if(known.every(x=>sameLab(x,known[0]))&&!quarantined.has(id)){keep.push(known[0]);continue;}
        review.push({id,options,known,quarantined:quarantined.get(id)});
      }
      if(!review.length&&!doc.labPending&&!keep.length)throw Error('복구할 공유 검진 기록이 없어요.');
      preview={id:ctx.id,binding,pendingId:doc.labPending?.id,pendingProof:doc.labPending?.proof,
        here,there,remote,remoteClear,before,attempted,localQuarantine,archivedQuarantine,keep,review};
    });
    show(head('검진 충돌·중단 기록 검토','공유 검진만 검토하고 기기 전용 기록은 보내지 않아요.')+
      '<p>다른 버전을 선택해도 원본은 복구 백업에 남아요. 삭제된 기록을 되살릴 때는 새 기록으로 복원해요.</p>'+
      '<div id="examChoices"></div>'+err()+btn('examApply','검토한 기록으로 재개'));
    const choices=modal.querySelector('#examChoices');
    preview.review.forEach(({options,quarantined},i)=>{
      const group=document.createElement('fieldset'), title=document.createElement('legend');
      title.textContent='검진 기록 '+(i+1);group.append(title);
      const names=['이 기기 현재','서버 현재','중단 전 원본','중단 당시 보내려던 기록'];
      options.forEach((row,j)=>{
        if(!row)return;
        const label=document.createElement('label'), radio=document.createElement('input'), details=document.createElement('details'), summary=document.createElement('summary'), body=document.createElement('pre');
        radio.type='radio';radio.name='exam-choice-'+i;radio.value=String(j);
        label.append(radio,document.createTextNode(names[j]+(row.tombstone?' (삭제 기록)':' · '+row.record.date)));
        summary.textContent='내용 확인';body.textContent=row.tombstone?'삭제 기록':JSON.stringify(row.record,null,2);
        details.append(summary,body);group.append(label,details);
      });
      if(quarantined){
        const info=document.createElement('details'), heading=document.createElement('summary'), body=document.createElement('pre');
        heading.textContent='이 기기의 별도 복원 기록 (전송하지 않음)';
        body.textContent=quarantined.tombstone?'삭제 기록':JSON.stringify(quarantined.record,null,2);
        info.append(heading,body);
        const label=document.createElement('label'), allow=document.createElement('input');
        allow.type='checkbox';allow.id='exam-quarantine-'+i;
        label.append(allow,document.createTextNode('이 복원 기록은 기기에만 보존하고, 공유 영역에는 위에서 고른 기록을 적용'));
        group.append(info,label);
      }
      choices.append(group);
    });
    wire({examApply:()=>working('examApply',async()=>{
      const selected=preview.review.map((item,i)=>{
        const radio=choices.querySelector('input[name="exam-choice-'+i+'"]:checked');
        if(!radio)throw Error('각 검진 기록에서 사용할 버전을 선택해 주세요.');
        if(item.quarantined&&!choices.querySelector('#exam-quarantine-'+i)?.checked)throw Error('겹치는 이 기기의 복원 기록 처리에 동의해 주세요.');
        return {item,row:item.options[Number(radio.value)]};
      });
      if(!confirm('검토한 공유 검진으로 동기화를 재개하고 원본을 복구 백업에 보존할까요?'))return;
      await runLocked(async()=>{
        const ctx=loadState(),lab=window.DDLabCanonical,doc=ctx?.id===preview.id&&await journal(ctx.id);
        if(!doc || !lab || doc.conflict || doc.recovery || doc.pending || doc.labPending?.id!==preview.pendingId ||
           (preview.pendingProof&&!sameEnvelope(doc.labPending?.proof,preview.pendingProof)) ||
           localStorage.getItem(LAB_BIND)!==preview.binding ||
           !sameLab(await lab.sharedProjection(),preview.here) || !sameLab(await lab.quarantinedShared(),preview.localQuarantine))
          throw Error('검토 뒤 계정이나 검진 기록이 달라졌어요. 다시 검토해 주세요.');
        const remote=await pullBlob(ctx);
        if(!sameServer(remote,preview.remote))throw Error('서버 기록이 바뀌었어요. 다시 검토해 주세요.');
        const rows=preview.keep.slice(), requiredCopies=[];
        for(const {item,row} of selected){
          // A local-only restored version, including its tombstone, does not change
          // the same-ID shared record or cause a server write on its own.
          if(item.known.every(version=>sameLab(version,row))){rows.push(row);continue;}
          const rev=Math.max(...item.known.map(r=>r.rev))+1;
          if(!row.tombstone&&item.known.some(r=>r.tombstone)){
            const id=await restoredExamId(ctx.id,item.id), record={...row.record,id};
            rows.push({scope:'shared',id:item.id,rev,tombstone:true,record:null});
            requiredCopies.push({id,record});
          }else rows.push({...row,rev});
        }
        const existingRows=labMap(rows);
        for(const copy of requiredCopies){
          const existent=existingRows.get(copy.id);
          if(existent){
            if(existent.tombstone || !sameLab(existent.record,copy.record))
              throw Error('이미 별도로 복원한 버전이 있어 중복 복원하지 않았어요. 해당 버전을 확인하고 기존 삭제 표시를 선택해 주세요.');
          }else{
            const replacement={scope:'shared',id:copy.id,rev:1,tombstone:false,record:copy.record};
            rows.push(replacement);existingRows.set(copy.id,replacement);
          }
        }
        const normalized=lab.normalizeWire(rows);
        const reviewed=selected.filter(({item})=>item.quarantined).map(({item})=>item.quarantined);
        await lab.preflightShared(preview.here,normalized,reviewed);
        const labProof=await seal(unb64(ctx.dk),{original:preview.before,attempted:preview.attempted,
          now:preview.here,remote:preview.there,retainedLocal:reviewed,priorQuarantine:preview.archivedQuarantine});
        const archive=[...(doc.archive||[]),{labProof,labPriorJob:doc.labPending||null,remote,at:new Date().toISOString()}];
        if(!preview.binding)rawSet.call(localStorage,LAB_BIND,ctx.id);
        await stageExamIntent(ctx,lab,{...doc,archive},{here:preview.here,there:preview.there,rows:normalized,
          remote,remoteClear:preview.remoteClear,quarantine:reviewed});
      });
      closeModal();toast('원본을 보관하고 검진 동기화를 재개했어요.');
    })});
  }

  async function getLegacyExamBackup(){
    return runLocked(async()=>{
      const ctx=loadState();
      if(!ctx)throw Error('기기 동기화 계정을 먼저 연결해 주세요.');
      const binding=localStorage.getItem(LAB_BIND);
      if(binding && binding!==ctx.id)throw Error('검진 보호 영역이 다른 계정과 연결돼 있어요.');
      const snap=await remoteSnap(ctx, await pullBlob(ctx));values(snap);
      const legacy=snap.data[LAB_LEGACY];
      if(typeof legacy!=='string')throw Error('이 계정에는 보관된 구버전 검진 기록이 없어요.');
      const content=JSON.parse(legacy);
      if(!Array.isArray(content?.items))throw Error('구버전 검진 백업 형식을 확인해 주세요.');
      return {kind:'full-backup',v:1,app:'든든',at:new Date().toISOString(),ls:{[LAB_LEGACY]:legacy}};
    });
  }
  window.argonSync = { push, pull, syncProtectedExams, getLegacyExamBackup, reviewExamSync, get state() { return state; } };   // 테스트·디버그용
})();
