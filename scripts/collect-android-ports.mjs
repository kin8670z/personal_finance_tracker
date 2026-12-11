#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SCHEMA_VERSION,
  isSafeHttpsUrl,
  normalizeUrl,
  validateCatalog,
  validatePortEntry
} from '../android-ports/schema.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DEFAULT_CATALOG = resolve(ROOT, 'android-ports/data/catalog.json');
const DEFAULT_SOURCES = resolve(ROOT, 'android-ports/data/sources.json');
const DEFAULT_ALLOWED_HOSTS = new Set(['api.github.com', 'github.com']);
const ANDROID_ASSET_RE = /(?:android|\.apk(?:\b|$))/i;

function assertAllowedUrl(rawUrl, allowedHosts) {
  if (!isSafeHttpsUrl(rawUrl)) throw new Error(`disallowed_url:${rawUrl}`);
  const parsed = new URL(rawUrl);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error(`disallowed_host:${parsed.hostname}`);
  }
  return parsed.href;
}

async function safeFetchText(rawUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers }) {
  let current = assertAllowedUrl(rawUrl, allowedHosts);
  for (let hop = 0; hop < 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'deundeun-gp1a-collector/1.0', ...headers },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
    if (res.status >= 300 && res.status < 400 && res.headers?.get?.('location')) {
      const nextUrl = new URL(res.headers.get('location'), current).href;
      current = assertAllowedUrl(nextUrl, allowedHosts);
      continue;
    }
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error(`response_too_large:${current}`);
    }
    return { status: res.status, headers: res.headers, text, url: current };
  }
  throw new Error(`too_many_redirects:${rawUrl}`);
}

function parseAtomLatestRelease(xml, repo) {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  for (const entry of entries) {
    const link = entry.match(/<link[^>]+href="([^"]+)"/)?.[1] || '';
    const tagMatch = link.match(/\/releases\/tag\/([^/?#]+)/);
    if (!tagMatch) continue;
    const tag = decodeURIComponent(tagMatch[1]);
    const updated = (entry.match(/<updated>([^<]+)<\/updated>/)?.[1] || '').slice(0, 10);
    const title = (entry.match(/<title[^>]*>([^<]+)<\/title>/)?.[1] || tag).trim();
    const releaseId = (entry.match(/<id>([^<]+)<\/id>/)?.[1] || `${repo}@${tag}`).trim();
    const isPre = /(?:alpha|beta|rc\d*|pre|preview|nightly|dev)/i.test(tag);
    return {
      releaseId,
      tag,
      title,
      updatedAt: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : null,
      releaseUrl: link.startsWith('https://') ? link : `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`,
      prerelease: isPre,
      draft: false,
      assets: []
    };
  }
  return null;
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
  const apiUrl = `https://api.github.com/repos/${source.repo}/releases?per_page=5`;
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

  // Fallback to official public GitHub Releases Atom feed + expanded_assets metadata (no token, no APK download)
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
    const picked = parseAtomLatestRelease(atomRes.text, source.repo);
    if (!picked) {
      return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: 'no_published_release', status: atomRes.status, endpoint: atomUrl } };
    }
    const assetsUrl = `https://github.com/${source.repo}/releases/expanded_assets/${encodeURIComponent(picked.tag)}`;
    const assetRes = await safeFetchText(assetsUrl, { fetchImpl, allowedHosts, timeoutMs, maxBytes, headers: { Accept: 'text/html' } });
    if (assetRes.status >= 200 && assetRes.status < 300) {
      picked.assets = parseExpandedAssets(assetRes.text);
    }
    return { ok: true, via: 'github_public_feed', rateLimitedFallback: true, release: picked };
  } catch (err) {
    return { ok: false, failure: { repo: source.repo, portId: source.portId, reason: err.name === 'AbortError' ? 'timeout' : 'network_error', message: err.message, endpoint: atomUrl, apiFailure } };
  }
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

  const seenSourceKeys = new Set();
  const inspected = [];
  const candidates = [];
  const unchanged = [];
  const failures = [];
  const rejected = [];

  for (const source of rawSources) {
    const repoKey = String(source.repo || '').toLowerCase();
    const dedupeKey = `${source.portId}::${repoKey}`;
    if (seenSourceKeys.has(dedupeKey)) continue;
    seenSourceKeys.add(dedupeKey);

    const fetched = await fetchRepoRelease(source, { fetchImpl, allowedHosts, timeoutMs, maxBytes, allowFeedFallback });
    if (!fetched.ok) {
      failures.push(fetched.failure);
      continue;
    }

    const rel = fetched.release;
    const androidAssets = rel.assets.filter(name => ANDROID_ASSET_RE.test(name));
    const androidAssetObserved = androidAssets.length > 0;
    const normReleaseUrl = normalizeUrl(rel.releaseUrl);
    const releaseChannel = rel.prerelease ? 'prerelease' : 'stable';
    const uncertainties = [];
    if (!androidAssetObserved) uncertainties.push('GitHub 릴리스에서 안드로이드 배포 자산(.apk/android)이 관찰되지 않아 별도 공식 배포 채널 확인이 필요합니다.');
    if (rel.prerelease) uncertainties.push('프리릴리스(prerelease)로 표시된 릴리스입니다.');
    if (!rel.updatedAt) uncertainties.push('릴리스 날짜를 파싱하지 못해 확인 날짜로 대체했습니다.');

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

    const existing = byPortId.get(source.portId) || byRepo.get(repoKey) || (normReleaseUrl ? byReleaseUrl.get(normReleaseUrl) : null);

    if (existing) {
      const sameVersion = existing.latestVersion === rel.tag;
      const sameUrl = normalizeUrl(existing.releaseUrl) === normReleaseUrl;
      const sameAssetFlag = existing.androidAssetObserved === androidAssetObserved;
      const sameChannel = existing.releaseChannel === releaseChannel;
      if (sameVersion && sameUrl && sameAssetFlag && sameChannel) {
        unchanged.push({ portId: existing.portId, repo: source.repo, version: existing.latestVersion });
        continue;
      }

      // Preserve ALL manually curated fields!
      const proposed = {
        ...existing,
        latestVersion: rel.tag,
        updatedAt: rel.updatedAt || existing.updatedAt,
        releaseChannel,
        androidAssetObserved,
        releaseUrl: rel.releaseUrl || existing.releaseUrl,
        verifiedAt: checkedDate,
        manualVerified: { ...existing.manualVerified }
      };
      const errors = validatePortEntry(proposed, 0);
      if (errors.length) {
        rejected.push({ kind: 'update', portId: existing.portId, repo: source.repo, errors });
        continue;
      }
      candidates.push({
        kind: 'update',
        portId: existing.portId,
        gameId: existing.gameId,
        repo: source.repo,
        releaseId: rel.releaseId,
        previousVersion: existing.latestVersion,
        newVersion: rel.tag,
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
      const releaseUrl = rel.releaseUrl || `https://github.com/${source.repo}/releases/tag/${encodeURIComponent(rel.tag)}`;
      const officialUrl = `https://github.com/${source.repo}`;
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
        requiresOriginalData: true,
        originalDataNote: '원본 게임 데이터 필요 여부 및 준비 방법은 공식 안내 문서를 검토해 확정해야 합니다.',
        installGuide: '공식 GitHub Releases 페이지의 설치 안내를 확인한 뒤 기기에 설치합니다.',
        officialUrl,
        releaseUrl,
        sourceRepo: source.repo,
        evidence: [
          {
            label: `공식 GitHub Releases ${rel.tag}${androidAssetObserved ? ` (${androidAssets[0]} 확인)` : ' (안드로이드 자산 미관찰)'}`,
            url: releaseUrl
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
      totalSources: seenSourceKeys.size,
      inspected: inspected.length,
      newCandidates: candidates.filter(c => c.kind === 'new_port').length,
      updateCandidates: candidates.filter(c => c.kind === 'update').length,
      unchanged: unchanged.length,
      failures: failures.length,
      rejected: rejected.length,
      partialRun: failures.length > 0
    },
    inspected,
    candidates,
    unchanged,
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
  const report = await collectAndroidPorts({ allowFeedFallback, maxSources: limit });
  const serialized = JSON.stringify(report, null, 2) + '\n';
  if (outPath) {
    await writeFile(resolve(process.cwd(), outPath), serialized, 'utf8');
    console.log(`dry-run candidate report written to ${outPath}`);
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
