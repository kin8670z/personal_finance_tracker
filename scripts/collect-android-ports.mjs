#!/usr/bin/env node
import { readFile, writeFile, realpath } from 'node:fs/promises';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  ORIGIN_DATA_STATES,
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
        headers: { 'User-Agent': 'deundeun-gp1a-collector/1.1', ...headers },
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

function pickReleaseFromApi(releases) {
  if (!Array.isArray(releases)) return null;
  const nonDraft = releases.filter(r => r && !r.draft && r.tag_name);
  if (!nonDraft.length) return null;
  const stable = nonDraft.find(r => !r.prerelease);
  const chosen = stable || nonDraft[0];
  const updatedRaw = String(chosen.published_at || chosen.created_at || '').slice(0, 10);
  return {
    releaseId: String(chosen.id ?? chosen.tag_name),
    tag: String(chosen.tag_name),
    title: String(chosen.name || chosen.tag_name),
    updatedAt: /^\d{4}-\d{2}-\d{2}$/.test(updatedRaw) ? updatedRaw : null,
    releaseUrl: String(chosen.html_url || ''),
    prerelease: Boolean(chosen.prerelease),
    draft: Boolean(chosen.draft),
    assets: Array.isArray(chosen.assets) ? chosen.assets.map(a => String(a?.name || '')).filter(Boolean) : []
  };
}

async function fetchRepoRelease(source, opts) {
  const { fetchImpl, allowedHosts, timeoutMs, maxBytes, allowFeedFallback } = opts;
  const apiUrl = `https://api.github.com/repos/${source.repo}/releases?per_page=10`;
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
      const picked = pickReleaseFromApi(json);
      if (!picked) {
        return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'no_published_release', status: res.status, endpoint: apiUrl } };
      }
      return { ok: true, via: 'github_rest_api', rateLimitedFallback: false, release: picked };
    } else {
      apiFailure = { reason: 'http_error', status: res.status, endpoint: apiUrl };
    }
  } catch (err) {
    apiFailure = { reason: err.name === 'AbortError' ? 'timeout' : 'network_error', message: err.message, endpoint: apiUrl };
  }

  if (!allowFeedFallback || !apiRateLimited) {
    return { ok: false, failure: { repo: source.repo, portId: source.portId, ...apiFailure } };
  }

  // Fallback to official public GitHub Releases Atom feed with matching stable-first policy + tag page publish date + asset metadata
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
    const candidates = parseAtomCandidates(atomRes.text, source.repo);
    if (!candidates.length) {
      return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'no_published_release', status: atomRes.status, endpoint: atomUrl } };
    }

    // Align selection policy with REST API: prefer first stable release over prereleases
    let picked = null;
    for (const entry of candidates.slice(0, 5)) {
      const tagUrl = `https://github.com/${source.repo}/releases/tag/${encodeURIComponent(entry.tag)}`;
      const tagRes = await safeFetchText(tagUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers: { Accept: 'text/html' } });
      if (tagRes.status >= 200 && tagRes.status < 300) {
        const meta = parseReleaseTagMetadata(tagRes.text);
        entry.updatedAt = meta.publishedAt || entry.feedUpdatedAt;
        entry.prerelease = entry.prerelease || meta.prerelease;
      } else {
        entry.updatedAt = entry.feedUpdatedAt;
      }
      if (!entry.prerelease) {
        picked = entry;
        break;
      }
      if (!picked) picked = entry;
    }

    const assetsUrl = `https://github.com/${source.repo}/releases/expanded_assets/${encodeURIComponent(picked.tag)}`;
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
          tagObserved: picked.tag,
          apiFailure
        }
      };
    }
    picked.assets = parseExpandedAssets(assetRes.text);
    return { ok: true, via: 'github_public_feed', rateLimitedFallback: true, release: picked };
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

  // Detect source-level conflicts vs exact duplicates before fetching
  const seenExact = new Set();
  const portIdToRepo = new Map();
  const repoToPortId = new Map();
  const uniqueSources = [];
  const conflicts = [];

  for (const source of rawSources) {
    const portId = String(source.portId || '');
    const repoKey = String(source.repo || '').toLowerCase();
    const exactKey = `${portId}::${repoKey}`;
    if (seenExact.has(exactKey)) continue;
    const prevRepo = portIdToRepo.get(portId);
    const prevPort = repoToPortId.get(repoKey);
    if (prevRepo && prevRepo !== repoKey) {
      conflicts.push({ reason: 'conflicting_portId_source', portId, repos: [prevRepo, repoKey] });
      continue;
    }
    if (prevPort && prevPort !== portId) {
      conflicts.push({ reason: 'conflicting_repo_source', repo: source.repo, portIds: [prevPort, portId] });
      continue;
    }
    seenExact.add(exactKey);
    portIdToRepo.set(portId, repoKey);
    repoToPortId.set(repoKey, portId);
    uniqueSources.push(source);
  }

  const inspected = [];
  const candidates = [];
  const unchanged = [];
  const skippedDesktopOnly = [];
  const failures = [];
  const rejected = [];
  const emittedPortIds = new Set();
  const emittedReleaseUrls = new Set();

  for (const source of uniqueSources) {
    const repoKey = String(source.repo || '').toLowerCase();
    const fetched = await fetchRepoRelease(source, { fetchImpl, allowedHosts, timeoutMs, maxBytes, allowFeedFallback });
    if (!fetched.ok) {
      failures.push(fetched.failure);
      continue;
    }

    const rel = fetched.release;
    if (!isOfficialUrl(rel.releaseUrl, 'release')) {
      rejected.push({ kind: 'source_release', portId: source.portId, repo: source.repo, errors: [`허용되지 않은 공식 릴리스 URL: ${rel.releaseUrl}`] });
      continue;
    }

    const androidAssets = rel.assets.filter(name => ANDROID_ASSET_RE.test(name));
    const androidAssetObserved = androidAssets.length > 0;
    const normReleaseUrl = normalizeUrl(rel.releaseUrl);
    const releaseChannel = rel.prerelease ? 'prerelease' : 'stable';
    const hasExternalAndroidChannel = source.androidDistribution === 'external_official_channel';
    const uncertainties = [];
    if (!androidAssetObserved) {
      uncertainties.push(hasExternalAndroidChannel
        ? 'GitHub 릴리스에는 안드로이드 APK 자산이 없으며 별도 공식 채널(itch.io/Google Play 등) 배포 확인이 필요합니다.'
        : 'GitHub 릴리스에서 안드로이드 배포 자산(.apk/android)이 관찰되지 않았습니다.');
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
      releaseChannel
    });

    // Check cross-source releaseUrl / portId conflict against catalog and already-emitted candidates
    const matchByPort = byPortId.get(source.portId) || null;
    const matchByRepo = byRepo.get(repoKey) || null;
    const matchByUrl = normReleaseUrl ? byReleaseUrl.get(normReleaseUrl) || null : null;
    const distinctMatches = new Set([matchByPort, matchByRepo, matchByUrl].filter(Boolean).map(x => x.portId));
    if (distinctMatches.size > 1) {
      conflicts.push({ reason: 'catalog_identity_conflict', portId: source.portId, repo: source.repo, matchedPortIds: [...distinctMatches], releaseUrl: normReleaseUrl });
      continue;
    }
    if (emittedPortIds.has(source.portId) || (normReleaseUrl && emittedReleaseUrls.has(normReleaseUrl))) {
      conflicts.push({ reason: 'duplicate_candidate_release', portId: source.portId, repo: source.repo, releaseUrl: normReleaseUrl });
      continue;
    }

    const existing = matchByPort || matchByRepo || matchByUrl;

    if (existing) {
      // Do NOT overwrite an Android release version with a desktop-only release unless external official Android channel is explicitly declared
      const expectsAndroidAsset = existing.androidAssetObserved || source.androidDistribution === 'github_release_asset';
      if (!androidAssetObserved && expectsAndroidAsset && !hasExternalAndroidChannel) {
        skippedDesktopOnly.push({
          portId: existing.portId,
          repo: source.repo,
          preservedVersion: existing.latestVersion,
          ignoredReleaseTag: rel.tag,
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
        unchanged.push({ portId: existing.portId, repo: source.repo, version: existing.latestVersion, updatedAt: existing.updatedAt });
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
      inspected: inspected.length,
      newCandidates: candidates.filter(c => c.kind === 'new_port').length,
      updateCandidates: candidates.filter(c => c.kind === 'update').length,
      unchanged: unchanged.length,
      skippedDesktopOnly: skippedDesktopOnly.length,
      conflicts: conflicts.length,
      failures: failures.length,
      rejected: rejected.length,
      partialRun: failures.length > 0
    },
    inspected,
    candidates,
    unchanged,
    skippedDesktopOnly,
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
