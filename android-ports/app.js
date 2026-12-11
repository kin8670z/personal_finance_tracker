(() => {
  'use strict';

  const TYPE_LABELS = {
    official_port: '정식 안드로이드 포팅',
    unofficial_native: '비공식 네이티브 포팅',
    engine_reimpl: '엔진 재구현'
  };

  const SUPPORT_LABELS = {
    supported: '지원',
    partial: '부분 지원',
    unsupported: '미지원',
    unknown: '미확인'
  };

  const RP6_LABELS = {
    verified: '실기 확인',
    playable: '구동 가능',
    issues: '이슈 있음',
    unsupported: '미지원',
    unknown: '미확인 (실기 미검증)'
  };

  const ORIGIN_LABELS = {
    required: '필요 (정품 보유)',
    standalone: '불필요 (독립)',
    unknown: '미확인'
  };

  const CHANNEL_LABELS = {
    github_releases: 'GitHub Releases',
    google_play: 'Google Play',
    itch_io: 'itch.io',
    official_site: '공식 웹사이트 / 스토어'
  };

  const GH_PROJECT_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
  const GH_RELEASE_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases(?:\/tag\/[^/?#]+)?\/?$/;
  const GH_EVIDENCE_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/(?:releases(?:\/tag\/[^/?#]+)?|blob\/[^/?#]+\/.+))?\/?$/;
  const ITCH_HOST_RE = /^[a-z0-9-]+\.itch\.io$/;
  const ITCH_PATH_RE = /^\/[a-z0-9-]+\/?$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const state = {
    catalog: null,
    ports: [],
    query: '',
    portType: 'all',
    korean: 'all',
    gamepad: 'all',
    rp6: 'all',
    origin: 'all',
    sort: 'updated',
    lastTrigger: null
  };

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  function safeOfficialHref(url, kind = 'evidence') {
    if (typeof url !== 'string' || !url.startsWith('https://')) return '';
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return '';
      const host = parsed.hostname.toLowerCase();
      const path = parsed.pathname;
      if (host === 'github.com') {
        if (kind === 'project') return GH_PROJECT_PATH_RE.test(path) ? parsed.href : '';
        if (kind === 'release') return GH_RELEASE_PATH_RE.test(path) ? parsed.href : '';
        return GH_EVIDENCE_PATH_RE.test(path) ? parsed.href : '';
      }
      if (host === 'play.google.com') {
        return (kind === 'install' || kind === 'evidence') && path === '/store/apps/details' && /^[A-Za-z0-9_.-]+$/.test(parsed.searchParams.get('id') || '')
          ? parsed.href
          : '';
      }
      if (ITCH_HOST_RE.test(host)) {
        return (kind === 'install' || kind === 'evidence') && ITCH_PATH_RE.test(path) ? parsed.href : '';
      }
      return '';
    } catch {
      return '';
    }
  }

  function badgeClass(val) {
    if (val === 'supported' || val === 'verified' || val === 'playable') return 'badge-ok';
    if (val === 'partial' || val === 'issues' || val === 'unsupported') return 'badge-warn';
    return 'badge-unk';
  }

  function syncThemeButton() {
    const dark = document.documentElement.classList.contains('dark');
    const btn = $('themeToggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(dark));
    btn.textContent = dark ? '☀️ 라이트 모드' : '🌙 다크 모드';
  }

  function validateClientCatalog(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.schemaVersion !== '1.0.0' || !Array.isArray(data.ports) || !data.ports.length) {
      return '카탈로그 스키마 형식이 올바르지 않습니다.';
    }
    if (!DATE_RE.test(String(data.updatedAt || ''))) {
      return '카탈로그 기준 날짜 형식이 올바르지 않습니다.';
    }
    const seenIds = new Set();
    for (const item of data.ports) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return '유효하지 않은 카탈로그 항목 구조입니다.';
      }
      if (!item.portId || typeof item.portId !== 'string' || seenIds.has(item.portId)) {
        return '중복되거나 누락된 portId가 포함되어 있습니다.';
      }
      seenIds.add(item.portId);
      if (!item.title || !TYPE_LABELS[item.portType] || !SUPPORT_LABELS[item.koreanSupport] || !SUPPORT_LABELS[item.gamepadSupport] || !RP6_LABELS[item.rp6Compat] || !ORIGIN_LABELS[item.requiresOriginalData]) {
        return '허용되지 않은 분류·지원 값이 포함되어 있습니다.';
      }
      if (!DATE_RE.test(String(item.updatedAt || '')) || !DATE_RE.test(String(item.verifiedAt || ''))) {
        return '항목 날짜 형식이 올바르지 않습니다.';
      }
      if (!safeOfficialHref(item.officialUrl, 'project') || !safeOfficialHref(item.releaseUrl, 'release')) {
        return '검증된 공식 호스트·경로가 아닌 프로젝트/릴리스 URL이 포함되어 있습니다.';
      }
      if (item.androidInstallUrls !== undefined) {
        if (!Array.isArray(item.androidInstallUrls)) return '설치 링크 목록 형식이 올바르지 않습니다.';
        for (const link of item.androidInstallUrls) {
          if (!link || typeof link.label !== 'string' || !safeOfficialHref(link.url, 'install')) {
            return '허용되지 않은 공식 설치 URL이 포함되어 있습니다.';
          }
        }
      }
      if (!Array.isArray(item.evidence) || !item.evidence.length) {
        return '공식 출처 근거 목록이 누락되어 있습니다.';
      }
      for (const ev of item.evidence) {
        if (!ev || typeof ev.label !== 'string' || !safeOfficialHref(ev.url, 'evidence')) {
          return '검증된 공식 호스트·경로가 아닌 출처 근거 URL이 포함되어 있습니다.';
        }
      }
    }
    return '';
  }

  function filteredPorts() {
    const q = state.query.trim().toLowerCase();
    const list = state.ports.filter(item => {
      if (state.portType !== 'all' && item.portType !== state.portType) return false;
      if (state.korean !== 'all' && item.koreanSupport !== state.korean) return false;
      if (state.gamepad !== 'all' && item.gamepadSupport !== state.gamepad) return false;
      if (state.rp6 !== 'all' && item.rp6Compat !== state.rp6) return false;
      if (state.origin !== 'all' && item.requiresOriginalData !== state.origin) return false;
      if (q) {
        const hay = [
          item.title, item.originalTitle, item.projectName, item.developer, item.originalPlatform
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (state.sort === 'name') return a.title.localeCompare(b.title, 'ko');
      const byDate = String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      return byDate !== 0 ? byDate : a.title.localeCompare(b.title, 'ko');
    });
  }

  function renderList() {
    const listEl = $('portList');
    const emptyEl = $('emptyState');
    const countEl = $('resultCount');
    const items = filteredPorts();

    countEl.textContent = `전체 ${state.ports.length}개 중 ${items.length}개 표시 · 기준일 ${state.catalog?.updatedAt || '-'}`;
    if (!items.length) {
      listEl.hidden = true;
      listEl.replaceChildren();
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;
    listEl.innerHTML = items.map(item => {
      const releaseHref = safeOfficialHref(item.releaseUrl, 'release');
      const primaryInstall = Array.isArray(item.androidInstallUrls) && item.androidInstallUrls.length
        ? { label: item.androidInstallUrls[0].label, href: safeOfficialHref(item.androidInstallUrls[0].url, 'install') }
        : null;
      const actionHref = primaryInstall && primaryInstall.href ? primaryInstall.href : releaseHref;
      const actionLabel = primaryInstall && primaryInstall.href ? 'Android 설치 ↗' : '공식 릴리스 ↗';
      const koText = SUPPORT_LABELS[item.koreanSupport] || '미확인';
      const padText = SUPPORT_LABELS[item.gamepadSupport] || '미확인';
      const rp6Text = item.rp6Compat === 'unknown' ? '미확인' : (RP6_LABELS[item.rp6Compat] || '미확인');
      const originText = ORIGIN_LABELS[item.requiresOriginalData] || '미확인';
      return `<article class="card port-card" data-port-id="${esc(item.portId)}">
        <div class="port-head">
          <div class="badges">
            <span class="badge badge-type">${esc(TYPE_LABELS[item.portType])}</span>
            <span class="badge ${badgeClass(item.koreanSupport)}">한국어: ${esc(koText)}</span>
            <span class="badge ${badgeClass(item.gamepadSupport)}">패드: ${esc(padText)}</span>
            <span class="badge ${badgeClass(item.rp6Compat)}">RP6: ${esc(rp6Text)}</span>
          </div>
          <h2 class="port-title">${esc(item.title)}</h2>
          <p class="port-sub">${esc(item.originalPlatform)} · ${esc(item.projectName)} (${esc(item.developer)})</p>
        </div>
        <dl class="port-meta">
          <div><dt>최신 버전</dt><dd>${esc(item.latestVersion)}</dd></div>
          <div><dt>출시일</dt><dd>${esc(item.updatedAt)}</dd></div>
          <div><dt>원본 데이터</dt><dd>${esc(originText)}</dd></div>
          <div><dt>안드로이드 요구</dt><dd>${esc(item.androidRequirement)}</dd></div>
        </dl>
        <div class="port-actions">
          <button type="button" class="btn btn-primary detail-open" data-port-id="${esc(item.portId)}">상세 정보</button>
          ${actionHref ? `<a class="btn" href="${esc(actionHref)}" target="_blank" rel="noopener noreferrer">${actionLabel}</a>` : ''}
        </div>
      </article>`;
    }).join('');
  }

  function getFocusableInModal() {
    const dialog = $('detailDialog');
    if (!dialog) return [];
    return [...dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.offsetParent !== null);
  }

  function openDetail(portId, trigger) {
    const item = state.ports.find(p => p.portId === portId);
    if (!item) return;
    state.lastTrigger = trigger || document.activeElement;

    $('detailTitle').textContent = item.title;
    $('detailSub').textContent = `${item.originalTitle} · ${item.originalPlatform}`;

    const officialHref = safeOfficialHref(item.officialUrl, 'project');
    const releaseHref = safeOfficialHref(item.releaseUrl, 'release');
    const installLinks = (item.androidInstallUrls || [])
      .map(link => ({ label: link.label, href: safeOfficialHref(link.url, 'install') }))
      .filter(link => Boolean(link.href));
    const evidenceHtml = (item.evidence || []).map(ev => {
      const href = safeOfficialHref(ev.url, 'evidence');
      return href
        ? `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(ev.label)} ↗</a></li>`
        : `<li>${esc(ev.label)}</li>`;
    }).join('');

    $('detailBody').innerHTML = `
      <div class="badges">
        <span class="badge badge-type">${esc(TYPE_LABELS[item.portType])}</span>
        <span class="badge ${badgeClass(item.koreanSupport)}">한국어: ${esc(SUPPORT_LABELS[item.koreanSupport] || '미확인')}</span>
        <span class="badge ${badgeClass(item.gamepadSupport)}">게임패드: ${esc(SUPPORT_LABELS[item.gamepadSupport] || '미확인')}</span>
        <span class="badge ${badgeClass(item.rp6Compat)}">RP6: ${esc(RP6_LABELS[item.rp6Compat] || '미확인')}</span>
      </div>
      <dl class="detail-grid">
        <div class="detail-item"><dt>개발자 / 프로젝트</dt><dd>${esc(item.projectName)} · ${esc(item.developer)}</dd></div>
        <div class="detail-item"><dt>최신 버전 / 출시일</dt><dd>${esc(item.latestVersion)} (${esc(item.updatedAt)})</dd></div>
        <div class="detail-item"><dt>배포 채널 / Android 자산</dt><dd>${esc(CHANNEL_LABELS[item.distributionChannel] || item.distributionChannel)} · ${item.androidAssetObserved ? 'GitHub 안드로이드 파일 확인' : '별도 공식 채널 배포'}</dd></div>
        <div class="detail-item"><dt>안드로이드 요구 사항</dt><dd>${esc(item.androidRequirement)}</dd></div>
        <div class="detail-item"><dt>원본 게임 데이터</dt><dd>${esc(ORIGIN_LABELS[item.requiresOriginalData] || '미확인')}</dd></div>
        <div class="detail-item"><dt>출처 확인 날짜</dt><dd>${esc(item.verifiedAt)}</dd></div>
      </dl>
      <section class="detail-sec">
        <h3>원본 데이터 안내</h3>
        <p>${esc(item.originalDataNote)}</p>
      </section>
      <section class="detail-sec">
        <h3>설치 방법 (공식 배포 기준)</h3>
        <p>${esc(item.installGuide)}</p>
      </section>
      ${installLinks.length ? `<section class="detail-sec">
        <h3>공식 Android 설치 링크 (GitHub 버전 근거와 분리)</h3>
        <div class="port-actions">${installLinks.map(link => `<a class="btn btn-primary" href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${esc(link.label)} ↗</a>`).join('')}</div>
      </section>` : ''}
      ${item.notes ? `<section class="detail-sec"><h3>확인 메모</h3><p>${esc(item.notes)}</p></section>` : ''}
      <section class="detail-sec">
        <h3>공식 출처 및 근거</h3>
        <ul class="evidence-list">${evidenceHtml}</ul>
      </section>
      <div class="port-actions">
        ${officialHref ? `<a class="btn${installLinks.length ? '' : ' btn-primary'}" href="${esc(officialHref)}" target="_blank" rel="noopener noreferrer">공식 프로젝트 페이지 ↗</a>` : ''}
        ${releaseHref ? `<a class="btn" href="${esc(releaseHref)}" target="_blank" rel="noopener noreferrer">공식 GitHub 릴리스 ↗</a>` : ''}
      </div>
    `;

    $('detailBackdrop').hidden = false;
    $('closeDetailBtn').focus();
  }

  function closeDetail() {
    if ($('detailBackdrop').hidden) return;
    $('detailBackdrop').hidden = true;
    if (state.lastTrigger && typeof state.lastTrigger.focus === 'function') {
      state.lastTrigger.focus();
    }
    state.lastTrigger = null;
  }

  function handleModalKeydown(e) {
    if ($('detailBackdrop').hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDetail();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = getFocusableInModal();
    if (!focusables.length) {
      e.preventDefault();
      $('detailDialog').focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !$('detailDialog').contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !$('detailDialog').contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  function resetFilters() {
    state.query = '';
    state.portType = 'all';
    state.korean = 'all';
    state.gamepad = 'all';
    state.rp6 = 'all';
    state.origin = 'all';
    state.sort = 'updated';
    $('searchInput').value = '';
    $('koreanFilter').value = 'all';
    $('gamepadFilter').value = 'all';
    $('rp6Filter').value = 'all';
    $('originFilter').value = 'all';
    $('sortSelect').value = 'updated';
    document.querySelectorAll('#typeChips .chip').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.type === 'all'));
    });
    renderList();
  }

  async function loadCatalog() {
    $('loadingState').hidden = false;
    $('errorState').hidden = true;
    $('emptyState').hidden = true;
    $('portList').hidden = true;
    $('resultCount').textContent = '불러오는 중...';

    try {
      const res = await fetch('./data/catalog.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const validationError = validateClientCatalog(data);
      if (validationError) throw new Error(validationError);
      state.catalog = data;
      state.ports = data.ports;
      if (data.emulationPolicy) $('policyBanner').textContent = `${data.emulationPolicy} APK·ROM·원본 파일은 제공하거나 재배포하지 않으며 공식 배포 링크만 안내합니다. 근거가 없는 한국어·게임패드·RP6 항목은 ‘미확인’으로 표기합니다.`;
      $('loadingState').hidden = true;
      renderList();
    } catch (err) {
      $('loadingState').hidden = true;
      $('portList').hidden = true;
      $('emptyState').hidden = true;
      $('errorState').hidden = false;
      $('errorMessage').textContent = `카탈로그 데이터를 불러오지 못했습니다. (${err && err.message ? err.message : '알 수 없는 오류'})`;
      $('resultCount').textContent = '데이터 불러오기 실패';
    }
  }

  function init() {
    syncThemeButton();
    $('themeToggle').addEventListener('click', () => {
      document.documentElement.classList.toggle('dark');
      syncThemeButton();
    });
    $('searchInput').addEventListener('input', e => {
      state.query = e.target.value;
      renderList();
    });
    $('typeChips').addEventListener('click', e => {
      const btn = e.target.closest('.chip[data-type]');
      if (!btn) return;
      state.portType = btn.dataset.type;
      document.querySelectorAll('#typeChips .chip').forEach(el => {
        el.setAttribute('aria-pressed', String(el === btn));
      });
      renderList();
    });
    $('koreanFilter').addEventListener('change', e => { state.korean = e.target.value; renderList(); });
    $('gamepadFilter').addEventListener('change', e => { state.gamepad = e.target.value; renderList(); });
    $('rp6Filter').addEventListener('change', e => { state.rp6 = e.target.value; renderList(); });
    $('originFilter').addEventListener('change', e => { state.origin = e.target.value; renderList(); });
    $('sortSelect').addEventListener('change', e => { state.sort = e.target.value; renderList(); });
    $('resetBtn').addEventListener('click', resetFilters);
    $('emptyResetBtn').addEventListener('click', resetFilters);
    $('retryBtn').addEventListener('click', loadCatalog);

    $('portList').addEventListener('click', e => {
      const btn = e.target.closest('.detail-open');
      if (!btn) return;
      openDetail(btn.dataset.portId, btn);
    });
    $('closeDetailBtn').addEventListener('click', closeDetail);
    $('detailBackdrop').addEventListener('click', e => {
      if (e.target === $('detailBackdrop')) closeDetail();
    });
    window.addEventListener('keydown', handleModalKeydown);

    loadCatalog();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
