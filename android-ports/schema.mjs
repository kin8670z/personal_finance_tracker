export const SCHEMA_VERSION = '1.0.0';
export const PORT_TYPES = Object.freeze(['official_port', 'unofficial_native', 'engine_reimpl']);
export const DISALLOWED_PORT_TYPES = Object.freeze(['emulation']);
export const SUPPORT_STATES = Object.freeze(['supported', 'partial', 'unsupported', 'unknown']);
export const RP6_STATES = Object.freeze(['verified', 'playable', 'issues', 'unsupported', 'unknown']);
export const ORIGIN_DATA_STATES = Object.freeze(['required', 'standalone', 'unknown']);
export const CHANNELS = Object.freeze(['github_releases', 'google_play', 'itch_io', 'official_site']);
export const RELEASE_CHANNELS = Object.freeze(['stable', 'prerelease', 'unknown']);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9-]+$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const GH_PROJECT_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const GH_RELEASE_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases(?:\/tag\/[^/?#]+)?\/?$/;
const GH_EVIDENCE_PATH_RE = /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/(?:releases(?:\/tag\/[^/?#]+)?|blob\/[^/?#]+\/.+))?\/?$/;
const ITCH_HOST_RE = /^[a-z0-9-]+\.itch\.io$/;
const ITCH_PATH_RE = /^\/[a-z0-9-]+\/?$/;

export function isSafeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function isOfficialUrl(value, kind = 'evidence') {
  if (!isSafeHttpsUrl(value)) return false;
  const u = new URL(value);
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  if (host === 'github.com') {
    if (kind === 'project') return GH_PROJECT_PATH_RE.test(path);
    if (kind === 'release') return GH_RELEASE_PATH_RE.test(path);
    return GH_EVIDENCE_PATH_RE.test(path);
  }
  if (host === 'play.google.com') {
    return (kind === 'install' || kind === 'evidence') && path === '/store/apps/details' && /^[A-Za-z0-9_.-]+$/.test(u.searchParams.get('id') || '');
  }
  if (ITCH_HOST_RE.test(host)) {
    return (kind === 'install' || kind === 'evidence') && ITCH_PATH_RE.test(path);
  }
  return false;
}

export function normalizeUrl(value) {
  if (!isSafeHttpsUrl(value)) return '';
  const u = new URL(value);
  u.hash = '';
  const host = u.hostname.toLowerCase();
  let pathname = u.pathname.replace(/\/+$/, '') || '/';
  if (host === 'github.com') {
    const parts = pathname.split('/');
    if (parts.length >= 3) {
      parts[1] = parts[1].toLowerCase();
      parts[2] = parts[2].toLowerCase();
      pathname = parts.join('/');
    }
  }
  return `${u.protocol}//${host}${pathname}${u.search}`;
}

export function validatePortEntry(entry, index = 0) {
  const errors = [];
  const prefix = `ports[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return [`${prefix}: 객체여야 합니다.`];
  }
  if (typeof entry.gameId !== 'string' || !SLUG_RE.test(entry.gameId)) errors.push(`${prefix}.gameId: 유효한 슬러그가 아닙니다.`);
  if (typeof entry.portId !== 'string' || !SLUG_RE.test(entry.portId)) errors.push(`${prefix}.portId: 유효한 슬러그가 아닙니다.`);
  for (const field of ['title', 'originalTitle', 'originalPlatform', 'projectName', 'developer', 'latestVersion', 'androidRequirement', 'originalDataNote', 'installGuide']) {
    if (typeof entry[field] !== 'string' || !entry[field].trim()) errors.push(`${prefix}.${field}: 필수 문자열이 비어 있습니다.`);
  }
  if (DISALLOWED_PORT_TYPES.includes(entry.portType)) {
    errors.push(`${prefix}.portType: 일반 에뮬레이션(emulation)은 공개 네이티브 포팅 카탈로그에 등록할 수 없습니다.`);
  } else if (!PORT_TYPES.includes(entry.portType)) {
    errors.push(`${prefix}.portType: 허용되지 않은 포팅 유형(${String(entry.portType)})입니다.`);
  }
  if (!CHANNELS.includes(entry.distributionChannel)) errors.push(`${prefix}.distributionChannel: 허용되지 않은 배포 채널입니다.`);
  if (!RELEASE_CHANNELS.includes(entry.releaseChannel)) errors.push(`${prefix}.releaseChannel: 허용되지 않은 릴리스 채널입니다.`);
  if (typeof entry.androidAssetObserved !== 'boolean') errors.push(`${prefix}.androidAssetObserved: boolean이어야 합니다.`);
  if (!ORIGIN_DATA_STATES.includes(entry.requiresOriginalData)) {
    errors.push(`${prefix}.requiresOriginalData: required|standalone|unknown 중 하나여야 합니다.`);
  }
  if (!DATE_RE.test(String(entry.updatedAt || ''))) errors.push(`${prefix}.updatedAt: YYYY-MM-DD 형식이어야 합니다.`);
  if (!DATE_RE.test(String(entry.verifiedAt || ''))) errors.push(`${prefix}.verifiedAt: YYYY-MM-DD 형식이어야 합니다.`);
  if (!SUPPORT_STATES.includes(entry.koreanSupport)) errors.push(`${prefix}.koreanSupport: 허용되지 않은 값입니다.`);
  if (!SUPPORT_STATES.includes(entry.gamepadSupport)) errors.push(`${prefix}.gamepadSupport: 허용되지 않은 값입니다.`);
  if (!RP6_STATES.includes(entry.rp6Compat)) errors.push(`${prefix}.rp6Compat: 허용되지 않은 값입니다.`);
  if (!isOfficialUrl(entry.officialUrl, 'project')) errors.push(`${prefix}.officialUrl: 허용된 공식 프로젝트 https URL이어야 합니다.`);
  if (!isOfficialUrl(entry.releaseUrl, 'release')) errors.push(`${prefix}.releaseUrl: 허용된 공식 릴리스 https URL이어야 합니다.`);
  if (entry.androidInstallUrls !== undefined) {
    if (!Array.isArray(entry.androidInstallUrls)) {
      errors.push(`${prefix}.androidInstallUrls: 배열이어야 합니다.`);
    } else {
      entry.androidInstallUrls.forEach((link, idx) => {
        if (!link || typeof link.label !== 'string' || !link.label.trim() || !isOfficialUrl(link.url, 'install')) {
          errors.push(`${prefix}.androidInstallUrls[${idx}]: label과 허용된 공식 설치 URL(Play/itch.io/GitHub)이 필요합니다.`);
        }
      });
    }
  }
  if (entry.sourceRepo !== null && (typeof entry.sourceRepo !== 'string' || !REPO_RE.test(entry.sourceRepo))) {
    errors.push(`${prefix}.sourceRepo: owner/repo 형식 또는 null이어야 합니다.`);
  }
  if (!Array.isArray(entry.evidence) || entry.evidence.length === 0) {
    errors.push(`${prefix}.evidence: 최소 1개 이상의 공식 출처 근거가 필요합니다.`);
  } else {
    entry.evidence.forEach((ev, idx) => {
      if (!ev || typeof ev.label !== 'string' || !ev.label.trim() || !isOfficialUrl(ev.url, 'evidence')) {
        errors.push(`${prefix}.evidence[${idx}]: label과 검증된 공식 출처 https URL이 필요합니다.`);
      }
    });
  }
  if (!entry.manualVerified || typeof entry.manualVerified !== 'object') {
    errors.push(`${prefix}.manualVerified: 필수 객체가 누락되었습니다.`);
  } else {
    for (const k of ['koreanSupport', 'gamepadSupport', 'rp6Compat']) {
      if (typeof entry.manualVerified[k] !== 'boolean') errors.push(`${prefix}.manualVerified.${k}: boolean이어야 합니다.`);
    }
  }
  return errors;
}

export function validateCatalog(catalog) {
  const errors = [];
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) {
    return { valid: false, errors: ['카탈로그 최상위는 객체여야 합니다.'] };
  }
  if (catalog.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion은 ${SCHEMA_VERSION}이어야 합니다.`);
  }
  if (!DATE_RE.test(String(catalog.updatedAt || ''))) {
    errors.push('updatedAt은 YYYY-MM-DD 형식이어야 합니다.');
  }
  if (!Array.isArray(catalog.ports) || catalog.ports.length === 0) {
    errors.push('ports 배열에 최소 1개 이상의 항목이 필요합니다.');
    return { valid: false, errors };
  }
  const seenPortIds = new Set();
  const seenRepos = new Set();
  const seenUrls = new Set();
  catalog.ports.forEach((entry, idx) => {
    errors.push(...validatePortEntry(entry, idx));
    if (entry && typeof entry.portId === 'string') {
      if (seenPortIds.has(entry.portId)) errors.push(`중복된 portId: ${entry.portId}`);
      seenPortIds.add(entry.portId);
    }
    if (entry && typeof entry.sourceRepo === 'string') {
      const repoKey = entry.sourceRepo.toLowerCase();
      if (seenRepos.has(repoKey)) errors.push(`중복된 sourceRepo: ${entry.sourceRepo}`);
      seenRepos.add(repoKey);
    }
    if (entry && isSafeHttpsUrl(entry.releaseUrl)) {
      const norm = normalizeUrl(entry.releaseUrl);
      if (seenUrls.has(norm)) errors.push(`중복된 releaseUrl: ${norm}`);
      seenUrls.add(norm);
    }
  });
  return { valid: errors.length === 0, errors };
}
