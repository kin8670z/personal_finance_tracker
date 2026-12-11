#!/usr/bin/env node
import { readFile, writeFile, realpath } from 'node:fs/promises';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  PORT_TYPES,
  DISALLOWED_PORT_TYPES,
  ORIGIN_DATA_STATES,
  CHANNELS,
  isSafeHttpsUrl,
  isOfficialUrl,
  normalizeUrl,
  validateCatalog,
  validatePortEntry
} from '../android-ports/schema.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA_DIR = resolve(ROOT, 'android-ports/data');
const DEFAULT_CATALOG = resolve(DATA_DIR, 'catalog.json');
const DEFAULT_SOURCES = resolve(DATA_DIR, 'sources.json');
const DEFAULT_SCHEMA = resolve(DATA_DIR, 'catalog.schema.json');
const DEFAULT_ALLOWED_HOSTS = new Set(['api.github.com', 'github.com']);
const ANDROID_ASSET_RE = /(?:android|\.apk(?:\b|$))/i;
const PRERELEASE_TAG_RE = /(?:^|[-_.])(?:alpha|beta|rc\d*|pre|preview|nightly|dev)(?:$|[.\d_-])/i;
const SLUG_RE = /^[a-z0-9-]+$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function extractGitHubRepo(rawUrl) {
  if (!isSafeHttpsUrl(rawUrl)) return null;
  try {
    const u = new URL(rawUrl);
    if (u.hostname.toLowerCase() !== 'github.com') return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    return `${parts[0]}/${parts[1]}`.toLowerCase();
  } catch {
    return null;
  }
}

export function validateSourceEntry(source, index = 0) {
  const errors = [];
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return [`sources[${index}]: 출처 항목은 객체여야 합니다.`];
  }
  if (typeof source.portId !== 'string' || !SLUG_RE.test(source.portId)) {
    errors.push(`sources[${index}].portId: 유효한 슬러그가 아닙니다.`);
  }
  if (typeof source.gameId !== 'string' || !SLUG_RE.test(source.gameId)) {
    errors.push(`sources[${index}].gameId: 유효한 슬러그가 아닙니다.`);
  }
  if (typeof source.repo !== 'string' || !REPO_RE.test(source.repo)) {
    errors.push(`sources[${index}].repo: owner/repo 형식이어야 합니다.`);
  }
  if (DISALLOWED_PORT_TYPES.includes(source.portType)) {
    errors.push(`sources[${index}].portType: 일반 에뮬레이션(emulation)은 허용되지 않습니다.`);
  } else if (!PORT_TYPES.includes(source.portType)) {
    errors.push(`sources[${index}].portType: 허용되지 않은 포팅 유형입니다.`);
  }
  if (typeof source.projectName !== 'string' || !source.projectName.trim()) {
    errors.push(`sources[${index}].projectName: 비어 있을 수 없습니다.`);
  }
  if (typeof source.developer !== 'string' || !source.developer.trim()) {
    errors.push(`sources[${index}].developer: 비어 있을 수 없습니다.`);
  }
  if (source.distributionChannel !== undefined && !CHANNELS.includes(source.distributionChannel)) {
    errors.push(`sources[${index}].distributionChannel: 허용되지 않은 배포 채널입니다.`);
  }
  if (source.requiresOriginalData !== undefined && !ORIGIN_DATA_STATES.includes(source.requiresOriginalData)) {
    errors.push(`sources[${index}].requiresOriginalData: required|standalone|unknown 중 하나여야 합니다.`);
  }
  return errors;
}

function assertAllowedUrl(rawUrl, allowedHosts) {
  if (!isSafeHttpsUrl(rawUrl)) throw new Error(`disallowed_url:${rawUrl}`);
  const parsed = new URL(rawUrl);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error(`disallowed_host:${parsed.hostname}`);
  }
  return parsed.href;
}

async function readBodyWithLimit(res, maxBytes, signal) {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        if (signal?.aborted) throw Object.assign(new Error('response_timeout'), { name: 'AbortError' });
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch {}
          throw new Error('response_too_large');
        }
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks).toString('utf8');
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }
  const text = await res.text();
  if (signal?.aborted) throw Object.assign(new Error('response_timeout'), { name: 'AbortError' });
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('response_too_large');
  return text;
}

async function safeFetchText(rawUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers }) {
  let current = assertAllowedUrl(rawUrl, allowedHosts);
  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'deundeun-gp1a-collector/1.2', ...headers },
        signal: controller.signal
      });
      if (res.status >= 300 && res.status < 400 && res.headers?.get?.('location')) {
        const nextUrl = new URL(res.headers.get('location'), current).href;
        current = assertAllowedUrl(nextUrl, allowedHosts);
        continue;
      }
      const text = await readBodyWithLimit(res, maxBytes, controller.signal);
      return { status: res.status, headers: res.headers, text, url: current };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`too_many_redirects:${rawUrl}`);
}

function parseAtomCandidates(xml, repo) {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  const parsed = [];
  for (const entry of entries) {
    const link = entry.match(/<link[^>]+href="([^"]+)"/)?.[1] || '';
    const tagMatch = link.match(/\/releases\/tag\/([^/?#]+)/);
    if (!tagMatch) continue;
    const tag = decodeURIComponent(tagMatch[1]);
    const updated = (entry.match(/<updated>([^<]+)<\/updated>/)?.[1] || '').slice(0, 10);
    const title = (entry.match(/<title[^>]*>([^<]+)<\/title>/)?.[1] || tag).trim();
    const releaseId = (entry.match(/<id>([^<]+)<\/id>/)?.[1] || `${repo}@${tag}`).trim();
    const releaseUrl = link.startsWith('https://') ? link : `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`;
    parsed.push({
      releaseId,
      tag,
      title,
      feedUpdatedAt: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : null,
      updatedAt: null,
      releaseUrl,
      prerelease: PRERELEASE_TAG_RE.test(tag),
      draft: false,
      assets: []
    });
  }
  return parsed;
}

function parseReleaseTagMetadata(html) {
  const dt = html.match(/<relative-time[^>]+datetime="([^"]+)"/)?.[1]?.slice(0, 10) || null;
  const isPre = />\s*Pre-release\s*</i.test(html.slice(0, 80_000));
  return {
    publishedAt: dt && /^\d{4}-\d{2}-\d{2}$/.test(dt) ? dt : null,
    prerelease: isPre
  };
}

function parseExpandedAssets(html) {
  const names = new Set();
  for (const m of html.matchAll(/releases\/download\/[^"<>]+\/([^"<>\/?]+)"/g)) {
    try { names.add(decodeURIComponent(m[1])); } catch { names.add(m[1]); }
  }
  return [...names];
}

function normalizeApiRelease(r) {
  const updatedRaw = String(r.published_at || r.created_at || '').slice(0, 10);
  return {
    releaseId: String(r.id ?? r.tag_name),
    tag: String(r.tag_name),
    title: String(r.name || r.tag_name),
    updatedAt: /^\d{4}-\d{2}-\d{2}$/.test(updatedRaw) ? updatedRaw : null,
    releaseUrl: String(r.html_url || ''),
    prerelease: Boolean(r.prerelease),
    draft: Boolean(r.draft),
    assets: Array.isArray(r.assets) ? r.assets.map(a => String(a?.name || '')).filter(Boolean) : []
  };
}

function pickReleaseFromApi(releases, { requireAndroidAsset = false, preferStable = true, maxScan = 10 } = {}) {
  if (!Array.isArray(releases)) return null;
  const nonDraft = releases.filter(r => r && !r.draft && r.tag_name).map(normalizeApiRelease);
  if (!nonDraft.length) return null;

  const bounded = nonDraft.slice(0, maxScan);
  const stableList = bounded.filter(r => !r.prerelease);
  const pool = stableList.length ? stableList : bounded;
  const windowExhausted = nonDraft.length > maxScan;

  if (!requireAndroidAsset) {
    return {
      release: pool[0],
      androidSearch: {
        status: pool[0].assets.some(n => ANDROID_ASSET_RE.test(n)) ? 'found' : 'external_or_unrequired',
        scannedCount: 1,
        skippedNewerDesktopReleases: [],
        windowExhausted: false
      }
    };
  }

  const skippedNewerDesktopReleases = [];
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[i];
    if (candidate.assets.some(n => ANDROID_ASSET_RE.test(n))) {
      return {
        release: candidate,
        androidSearch: {
          status: 'found',
          scannedCount: i + 1,
          skippedNewerDesktopReleases,
          windowExhausted: false
        }
      };
    }
    skippedNewerDesktopReleases.push(candidate.tag);
  }

  // If no stable release in window had an Android asset, do NOT downgrade stable channel to prerelease
  if (preferStable && stableList.length) {
    return {
      release: stableList[0],
      androidSearch: {
        status: windowExhausted ? 'not_found_in_window_uninspected_older' : 'not_found_in_window',
        scannedCount: pool.length,
        skippedNewerDesktopReleases,
        windowExhausted
      }
    };
  }

  return {
    release: pool[0],
    androidSearch: {
      status: windowExhausted ? 'not_found_in_window_uninspected_older' : 'not_found_in_window',
      scannedCount: pool.length,
      skippedNewerDesktopReleases,
      windowExhausted
    }
  };
}

async function fetchRepoRelease(source, opts) {
  const {
    fetchImpl,
    allowedHosts,
    timeoutMs,
    maxBytes,
    allowFeedFallback,
    requireAndroidAsset = false,
    preferStable = true,
    maxApiScan = 10,
    maxFeedScan = 5
  } = opts;
  const apiUrl = `https://api.github.com/repos/${source.repo}/releases?per_page=${maxApiScan}`;
  let apiRateLimited = false;
  let apiFailure = null;

  try {
    const res = await safeFetchText(apiUrl, {
      fetchImpl,
      allowedHosts,
      timeoutMs,
      maxBytes,
      headers: { Accept: 'application/vnd.github+json' }
    });
    const remaining = res.headers?.get?.('x-ratelimit-remaining');
    if (res.status === 429 || (res.status === 403 && remaining === '0')) {
      apiRateLimited = true;
      apiFailure = { reason: 'rate_limited', status: res.status, endpoint: apiUrl };
    } else if (res.status >= 200 && res.status < 300) {
      let json;
      try { json = JSON.parse(res.text); } catch {
        return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'invalid_payload', status: res.status, endpoint: apiUrl } };
      }
      const picked = pickReleaseFromApi(json, { requireAndroidAsset, preferStable, maxScan: maxApiScan });
      if (!picked) {
        return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'no_published_release', status: res.status, endpoint: apiUrl } };
      }
      return { ok: true, via: 'github_rest_api', rateLimitedFallback: false, release: picked.release, androidSearch: picked.androidSearch };
    } else {
      apiFailure = { reason: 'http_error', status: res.status, endpoint: apiUrl };
    }
  } catch (err) {
    apiFailure = { reason: err.name === 'AbortError' ? 'timeout' : 'network_error', message: err.message, endpoint: apiUrl };
  }

  if (!allowFeedFallback || !apiRateLimited) {
    return { ok: false, failure: { repo: source.repo, portId: source.portId, ...apiFailure } };
  }

  // Fallback to official public GitHub Releases Atom feed with matching stable-first & bounded Android-release discovery
  const atomUrl = `https://github.com/${source.repo}/releases.atom`;
  try {
    const atomRes = await safeFetchText(atomUrl, {
      fetchImpl,
      allowedHosts,
      timeoutMs,
      maxBytes,
      headers: { Accept: 'application/atom+xml,application/xml' }
    });
    if (atomRes.status < 200 || atomRes.status >= 300) {
      return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'http_error', status: atomRes.status, endpoint: atomUrl, apiFailure } };
    }
    const allCandidates = parseAtomCandidates(atomRes.text, source.repo);
    if (!allCandidates.length) {
      return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'no_published_release', status: atomRes.status, endpoint: atomUrl } };
    }

    const bounded = allCandidates.slice(0, maxFeedScan);
    const windowExhausted = allCandidates.length > maxFeedScan;
    const enriched = [];
    for (const entry of bounded) {
      const tagUrl = `https://github.com/${source.repo}/releases/tag/${encodeURIComponent(entry.tag)}`;
      const tagRes = await safeFetchText(tagUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers: { Accept: 'text/html' } });
      if (tagRes.status >= 200 && tagRes.status < 300) {
        const meta = parseReleaseTagMetadata(tagRes.text);
        entry.updatedAt = meta.publishedAt || entry.feedUpdatedAt;
        entry.prerelease = entry.prerelease || meta.prerelease;
      } else {
        return {
          ok: false,
          failure: {
            repo: source.repo,
            portId: source.portId,
            reason: 'tag_metadata_fetch_failed',
            status: tagRes.status,
            endpoint: tagUrl,
            tagObserved: entry.tag,
            apiFailure
          }
        };
      }
      enriched.push(entry);
      if (!requireAndroidAsset && !entry.prerelease) break;
    }

    const stableList = enriched.filter(e => !e.prerelease);
    const pool = stableList.length ? stableList : enriched;
    const skippedNewerDesktopReleases = [];

    for (let i = 0; i < pool.length; i++) {
      const entry = pool[i];
      const assetsUrl = `https://github.com/${source.repo}/releases/expanded_assets/${encodeURIComponent(entry.tag)}`;
      const assetRes = await safeFetchText(assetsUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers: { Accept: 'text/html' } });
      if (assetRes.status < 200 || assetRes.status >= 300) {
        return {
          ok: false,
          failure: {
            repo: source.repo,
            portId: source.portId,
            reason: 'asset_fetch_failed',
            status: assetRes.status,
            endpoint: assetsUrl,
            androidAssetStatus: 'unknown',
            tagObserved: entry.tag,
            skippedNewerDesktopReleases,
            apiFailure
          }
        };
      }
      entry.assets = parseExpandedAssets(assetRes.text);
      const hasAndroid = entry.assets.some(n => ANDROID_ASSET_RE.test(n));
      if (!requireAndroidAsset || hasAndroid) {
        return {
          ok: true,
          via: 'github_public_feed',
          rateLimitedFallback: true,
          release: entry,
          androidSearch: {
            status: hasAndroid ? 'found' : 'external_or_unrequired',
            scannedCount: i + 1,
            skippedNewerDesktopReleases,
            windowExhausted: false
          }
        };
      }
      skippedNewerDesktopReleases.push(entry.tag);
    }

    return {
      ok: true,
      via: 'github_public_feed',
      rateLimitedFallback: true,
      release: pool[0],
      androidSearch: {
        status: windowExhausted ? 'not_found_in_window_uninspected_older' : 'not_found_in_window',
        scannedCount: pool.length,
        skippedNewerDesktopReleases,
        windowExhausted
      }
    };
  } catch (err) {
    return {
      ok: false,
      failure: {
        repo: source.repo,
        portId: source.portId,
        reason: err.name === 'AbortError' ? 'timeout' : 'network_error',
        message: err.message,
        endpoint: atomUrl,
        apiFailure
      }
    };
  }
}

export async function assertSafeOutputPath(outPath, protectedPaths = [DEFAULT_CATALOG, DEFAULT_SOURCES, DEFAULT_SCHEMA]) {
  const absOut = resolve(process.cwd(), outPath);
  const relToData = relative(DATA_DIR, absOut);
  if (relToData === '' || (!relToData.startsWith('..') && !resolve(DATA_DIR, relToData).startsWith('..'))) {
    throw new Error(`unsafe_output_path: dry-run 출력 경로는 android-ports/data/ 내부를 덮어쓸 수 없습니다 (${outPath})`);
  }
  let realOut = absOut;
  try { realOut = await realpath(absOut); } catch {}
  for (const p of protectedPaths) {
    if (!p) continue;
    const absProtected = resolve(p);
    let realProtected = absProtected;
    try { realProtected = await realpath(absProtected); } catch {}
    if (absOut === absProtected || realOut === realProtected) {
      throw new Error(`unsafe_output_path: dry-run 출력이 입력 파일(${absProtected})을 덮어쓸 수 없습니다.`);
    }
  }
  return absOut;
}

export async function collectAndroidPorts(options = {}) {
  const {
    catalog,
    sourcesConfig,
    catalogPath = DEFAULT_CATALOG,
    sourcesPath = DEFAULT_SOURCES,
    fetchImpl = globalThis.fetch,
    allowFeedFallback = true,
    timeoutMs = 10_000,
    maxBytes = 1_048_576,
    maxSources = 20,
    maxApiScan = 10,
    maxFeedScan = 5,
    checkedDate = new Date().toISOString().slice(0, 10)
  } = options;

  const currentCatalog = catalog || JSON.parse(await readFile(catalogPath, 'utf8'));
  const currentValidation = validateCatalog(currentCatalog);
  if (!currentValidation.valid) {
    throw new Error(`existing_catalog_invalid: ${currentValidation.errors.join('; ')}`);
  }

  const sourcesDoc = sourcesConfig || JSON.parse(await readFile(sourcesPath, 'utf8'));
  const allowedHosts = new Set((sourcesDoc.allowedHosts || [...DEFAULT_ALLOWED_HOSTS]).map(h => h.toLowerCase()));
  const rawSources = Array.isArray(sourcesDoc.sources) ? sourcesDoc.sources.slice(0, maxSources) : [];

  const byPortId = new Map();
  const byRepo = new Map();
  const byReleaseUrl = new Map();
  for (const p of currentCatalog.ports) {
    byPortId.set(p.portId, p);
    if (p.sourceRepo) byRepo.set(p.sourceRepo.toLowerCase(), p);
    if (p.releaseUrl) byReleaseUrl.set(normalizeUrl(p.releaseUrl), p);
  }

  // Per-entry validation + source-level conflict/duplicate detection (never abort healthy sources due to one bad entry)
  const seenExact = new Set();
  const portIdToRepo = new Map();
  const repoToPortId = new Map();
  const uniqueSources = [];
  const invalidSources = [];
  const conflicts = [];

  rawSources.forEach((source, idx) => {
    const sourceErrors = validateSourceEntry(source, idx);
    if (sourceErrors.length) {
      invalidSources.push({
        index: idx,
        portId: source && typeof source === 'object' ? source.portId ?? null : null,
        repo: source && typeof source === 'object' ? source.repo ?? null : null,
        reason: 'invalid_source_entry',
        errors: sourceErrors
      });
      return;
    }
    const portId = source.portId;
    const repoKey = source.repo.toLowerCase();
    const exactKey = `${portId}::${repoKey}`;
    if (seenExact.has(exactKey)) return;

    const prevRepo = portIdToRepo.get(portId);
    const prevPort = repoToPortId.get(repoKey);
    if (prevRepo && prevRepo !== repoKey) {
      conflicts.push({ reason: 'conflicting_portId_source', portId, repos: [prevRepo, repoKey], manualReviewRequired: true });
      return;
    }
    if (prevPort && prevPort !== portId) {
      conflicts.push({ reason: 'conflicting_repo_source', repo: source.repo, portIds: [prevPort, portId], manualReviewRequired: true });
      return;
    }
    seenExact.add(exactKey);
    portIdToRepo.set(portId, repoKey);
    repoToPortId.set(repoKey, portId);
    uniqueSources.push(source);
  });

  const inspected = [];
  const candidates = [];
  const unchanged = [];
  const skippedDesktopOnly = [];
  const failures = [];
  const rejected = [];
  const emittedPortIds = new Set();
  const emittedReleaseUrls = new Set();

  for (const source of uniqueSources) {
    const repoKey = source.repo.toLowerCase();
    const matchByPortPre = byPortId.get(source.portId) || null;
    const matchByRepoPre = byRepo.get(repoKey) || null;

    // Guard 1: Check existing catalog identity BEFORE fetching so a misconfigured source never mixes another project into an existing portId
    if (matchByPortPre && matchByPortPre.sourceRepo && matchByPortPre.sourceRepo.toLowerCase() !== repoKey) {
      conflicts.push({
        reason: 'existing_port_repo_mismatch',
        portId: matchByPortPre.portId,
        existingRepo: matchByPortPre.sourceRepo,
        configuredRepo: source.repo,
        manualReviewRequired: true,
        note: '기존 카탈로그의 sourceRepo와 설정 repo가 다릅니다. 기존 항목을 보존하며, 정당한 저장소 이동은 수동 검토가 필요합니다.'
      });
      continue;
    }
    if (matchByRepoPre && matchByRepoPre.portId !== source.portId) {
      conflicts.push({
        reason: 'existing_repo_portId_mismatch',
        portId: source.portId,
        existingPortId: matchByRepoPre.portId,
        repo: source.repo,
        manualReviewRequired: true
      });
      continue;
    }

    const existingPre = matchByPortPre || matchByRepoPre;
    const hasExternalAndroidChannel = source.androidDistribution === 'external_official_channel';
    const requireAndroidAsset = !hasExternalAndroidChannel && (Boolean(existingPre?.androidAssetObserved) || source.androidDistribution === 'github_release_asset');
    const preferStable = !existingPre || existingPre.releaseChannel === 'stable';

    const fetched = await fetchRepoRelease(source, {
      fetchImpl,
      allowedHosts,
      timeoutMs,
      maxBytes,
      allowFeedFallback,
      requireAndroidAsset,
      preferStable,
      maxApiScan,
      maxFeedScan
    });
    if (!fetched.ok) {
      failures.push(fetched.failure);
      continue;
    }

    const rel = fetched.release;
    const androidSearch = fetched.androidSearch;
    if (!isOfficialUrl(rel.releaseUrl, 'release')) {
      rejected.push({ kind: 'source_release', portId: source.portId, repo: source.repo, errors: [`허용되지 않은 공식 릴리스 URL: ${rel.releaseUrl}`] });
      continue;
    }

    // Guard 2: Verify response release URL's official GitHub owner/repo matches configured repo (and existing sourceRepo if any)
    const releaseRepo = extractGitHubRepo(rel.releaseUrl);
    if (!releaseRepo || releaseRepo !== repoKey) {
      conflicts.push({
        reason: 'release_url_repo_mismatch',
        portId: source.portId,
        configuredRepo: source.repo,
        existingRepo: existingPre?.sourceRepo ?? null,
        releaseRepo,
        releaseUrl: normalizeUrl(rel.releaseUrl),
        manualReviewRequired: true,
        note: '응답 릴리스 URL의 GitHub owner/repo가 설정 저장소와 다릅니다. 저장소 이전·리다이렉트 여부를 수동 확인하세요.'
      });
      continue;
    }

    const androidAssets = rel.assets.filter(name => ANDROID_ASSET_RE.test(name));
    const androidAssetObserved = androidAssets.length > 0;
    const normReleaseUrl = normalizeUrl(rel.releaseUrl);
    const releaseChannel = rel.prerelease ? 'prerelease' : 'stable';
    const uncertainties = [];
    if (!androidAssetObserved) {
      uncertainties.push(hasExternalAndroidChannel
        ? 'GitHub 릴리스에는 안드로이드 APK 자산이 없으며 별도 공식 채널(itch.io/Google Play 등) 배포 확인이 필요합니다.'
        : '조회 범위 내 공식 릴리스에서 안드로이드 배포 자산(.apk/android)이 관찰되지 않았습니다.');
    }
    if (androidSearch?.skippedNewerDesktopReleases?.length) {
      uncertainties.push(`최신 데스크톱 전용 릴리스(${androidSearch.skippedNewerDesktopReleases.join(', ')})를 건너뛰고 안드로이드 배포 자산이 있는 공식 릴리스를 선택했습니다.`);
    }
    if (rel.prerelease) uncertainties.push('프리릴리스(prerelease)로 표시된 릴리스입니다.');
    if (!rel.updatedAt) uncertainties.push('릴리스 출시 날짜를 파싱하지 못했습니다.');

    inspected.push({
      repo: source.repo,
      portId: source.portId,
      via: fetched.via,
      rateLimitedFallback: fetched.rateLimitedFallback,
      tag: rel.tag,
      updatedAt: rel.updatedAt,
      androidAssets,
      androidAssetObserved,
      releaseChannel,
      androidSearch
    });

    // Cross-source & catalog identity checks including normalized releaseUrl
    const matchByPort = byPortId.get(source.portId) || null;
    const matchByRepo = byRepo.get(repoKey) || null;
    const matchByUrl = normReleaseUrl ? byReleaseUrl.get(normReleaseUrl) || null : null;
    const distinctMatches = new Set([matchByPort, matchByRepo, matchByUrl].filter(Boolean).map(x => x.portId));
    if (distinctMatches.size > 1) {
      conflicts.push({ reason: 'catalog_identity_conflict', portId: source.portId, repo: source.repo, matchedPortIds: [...distinctMatches], releaseUrl: normReleaseUrl, manualReviewRequired: true });
      continue;
    }
    if (emittedPortIds.has(source.portId) || (normReleaseUrl && emittedReleaseUrls.has(normReleaseUrl))) {
      conflicts.push({ reason: 'duplicate_candidate_release', portId: source.portId, repo: source.repo, releaseUrl: normReleaseUrl, manualReviewRequired: true });
      continue;
    }

    const existing = matchByPort || matchByRepo || matchByUrl;

    if (existing) {
      if (existing.sourceRepo && existing.sourceRepo.toLowerCase() !== releaseRepo) {
        conflicts.push({
          reason: 'existing_port_repo_mismatch',
          portId: existing.portId,
          existingRepo: existing.sourceRepo,
          configuredRepo: source.repo,
          releaseRepo,
          releaseUrl: normReleaseUrl,
          manualReviewRequired: true
        });
        continue;
      }

      if (!androidAssetObserved && requireAndroidAsset && !hasExternalAndroidChannel) {
        skippedDesktopOnly.push({
          portId: existing.portId,
          repo: source.repo,
          preservedVersion: existing.latestVersion,
          ignoredReleaseTag: rel.tag,
          androidSearchStatus: androidSearch?.status || 'not_found_in_window',
          scannedCount: androidSearch?.scannedCount || 1,
          windowExhausted: Boolean(androidSearch?.windowExhausted),
          skippedNewerDesktopReleases: androidSearch?.skippedNewerDesktopReleases || [rel.tag],
          reason: 'desktop_only_release_without_android_asset'
        });
        continue;
      }

      const changeReasons = [];
      if (existing.latestVersion !== rel.tag) changeReasons.push('version');
      if (normalizeUrl(existing.releaseUrl) !== normReleaseUrl) changeReasons.push('releaseUrl');
      if (existing.androidAssetObserved !== androidAssetObserved) changeReasons.push('androidAssetObserved');
      if (existing.releaseChannel !== releaseChannel) changeReasons.push('releaseChannel');
      if (rel.updatedAt && existing.updatedAt !== rel.updatedAt) changeReasons.push('updatedAt');

      if (!changeReasons.length) {
        unchanged.push({
          portId: existing.portId,
          repo: source.repo,
          version: existing.latestVersion,
          updatedAt: existing.updatedAt,
          skippedNewerDesktopReleases: androidSearch?.skippedNewerDesktopReleases || []
        });
        continue;
      }

      const proposed = {
        ...existing,
        latestVersion: rel.tag,
        updatedAt: rel.updatedAt || existing.updatedAt,
        releaseChannel,
        androidAssetObserved,
        releaseUrl: rel.releaseUrl,
        verifiedAt: checkedDate,
        manualVerified: { ...existing.manualVerified }
      };
      const errors = validatePortEntry(proposed, 0);
      if (errors.length) {
        rejected.push({ kind: 'update', portId: existing.portId, repo: source.repo, errors });
        continue;
      }
      emittedPortIds.add(existing.portId);
      if (normReleaseUrl) emittedReleaseUrls.add(normReleaseUrl);
      candidates.push({
        kind: 'update',
        portId: existing.portId,
        gameId: existing.gameId,
        repo: source.repo,
        releaseId: rel.releaseId,
        changeReasons,
        previousVersion: existing.latestVersion,
        newVersion: rel.tag,
        dateMismatch: rel.updatedAt && existing.updatedAt !== rel.updatedAt ? { catalogDate: existing.updatedAt, sourceDate: rel.updatedAt } : null,
        androidAssets,
        androidAssetObserved,
        releaseChannel,
        skippedNewerDesktopReleases: androidSearch?.skippedNewerDesktopReleases || [],
        uncertainties,
        preservedManualFields: {
          koreanSupport: existing.koreanSupport,
          gamepadSupport: existing.gamepadSupport,
          rp6Compat: existing.rp6Compat,
          manualVerified: { ...existing.manualVerified },
          notes: existing.notes || ''
        },
        proposedEntry: proposed
      });
    } else {
      const officialUrl = `https://github.com/${source.repo}`;
      const originDataState = ORIGIN_DATA_STATES.includes(source.requiresOriginalData) ? source.requiresOriginalData : 'unknown';
      const proposed = {
        gameId: source.gameId,
        portId: source.portId,
        title: `${source.projectName}`,
        originalTitle: `${source.projectName}`,
        originalPlatform: '미확인',
        portType: source.portType,
        projectName: source.projectName,
        developer: source.developer,
        distributionChannel: source.distributionChannel || 'github_releases',
        latestVersion: rel.tag,
        updatedAt: rel.updatedAt || checkedDate,
        releaseChannel,
        androidAssetObserved,
        androidRequirement: '미확인',
        koreanSupport: 'unknown',
        gamepadSupport: 'unknown',
        rp6Compat: 'unknown',
        requiresOriginalData: originDataState,
        originalDataNote: originDataState === 'required'
          ? '정품 원본 게임 데이터 파일 준비가 필요합니다. 세부 파일 경로는 공식 설치 문서를 확인하세요.'
          : originDataState === 'standalone'
            ? '별도 원본 게임 데이터 없이 독립 실행 가능한 배포판입니다.'
            : '원본 게임 데이터 필요 여부는 공식 설치 문서를 검토해 확정해야 합니다(미확인).',
        installGuide: '공식 GitHub Releases 페이지의 설치 안내를 확인한 뒤 기기에 설치합니다.',
        officialUrl,
        releaseUrl: rel.releaseUrl,
        sourceRepo: source.repo,
        evidence: [
          {
            label: `공식 GitHub Releases ${rel.tag}${androidAssetObserved ? ` (${androidAssets[0]} 확인)` : ' (안드로이드 자산 미관찰)'}`,
            url: rel.releaseUrl
          }
        ],
        verifiedAt: checkedDate,
        manualVerified: { koreanSupport: false, gamepadSupport: false, rp6Compat: false },
        notes: '자동 수집으로 감지된 신규 후보입니다. 수동 검토 후 카탈로그 반영 여부를 결정하세요.'
      };
      const errors = validatePortEntry(proposed, 0);
      if (errors.length) {
        rejected.push({ kind: 'new_port', portId: source.portId, repo: source.repo, errors });
        continue;
      }
      emittedPortIds.add(source.portId);
      if (normReleaseUrl) emittedReleaseUrls.add(normReleaseUrl);
      candidates.push({
        kind: 'new_port',
        portId: source.portId,
        gameId: source.gameId,
        repo: source.repo,
        releaseId: rel.releaseId,
        newVersion: rel.tag,
        androidAssets,
        androidAssetObserved,
        releaseChannel,
        skippedNewerDesktopReleases: androidSearch?.skippedNewerDesktopReleases || [],
        uncertainties,
        proposedEntry: proposed
      });
    }
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    mode: 'dry-run',
    catalogMutated: false,
    checkedDate,
    summary: {
      totalSources: uniqueSources.length,
      invalidSources: invalidSources.length,
      inspected: inspected.length,
      newCandidates: candidates.filter(c => c.kind === 'new_port').length,
      updateCandidates: candidates.filter(c => c.kind === 'update').length,
      unchanged: unchanged.length,
      skippedDesktopOnly: skippedDesktopOnly.length,
      conflicts: conflicts.length,
      failures: failures.length,
      rejected: rejected.length,
      partialRun: failures.length > 0 || invalidSources.length > 0
    },
    inspected,
    candidates,
    unchanged,
    skippedDesktopOnly,
    invalidSources,
    conflicts,
    failures,
    rejected
  };
}

async function main() {
  const args = process.argv.slice(2);
  let outPath = '';
  let allowFeedFallback = true;
  let limit = 20;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) outPath = args[++i];
    else if (args[i] === '--no-feed-fallback') allowFeedFallback = false;
    else if (args[i] === '--limit' && args[i + 1]) limit = Math.max(1, Number(args[++i]) || 20);
  }
  let safeOut = '';
  if (outPath) {
    safeOut = await assertSafeOutputPath(outPath, [DEFAULT_CATALOG, DEFAULT_SOURCES, DEFAULT_SCHEMA]);
  }
  const report = await collectAndroidPorts({ allowFeedFallback, maxSources: limit });
  const serialized = JSON.stringify(report, null, 2) + '\n';
  if (safeOut) {
    await writeFile(safeOut, serialized, 'utf8');
    console.log(`dry-run candidate report written to ${safeOut}`);
  } else {
    process.stdout.write(serialized);
  }
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
