import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { validateCatalog, validatePortEntry } from '../android-ports/schema.mjs';
import { collectAndroidPorts } from '../scripts/collect-android-ports.mjs';

const catalogRaw = JSON.parse(await readFile(new URL('../android-ports/data/catalog.json', import.meta.url), 'utf8'));
const sourcesRaw = JSON.parse(await readFile(new URL('../android-ports/data/sources.json', import.meta.url), 'utf8'));

function makeMockResponse(status, body, headers = {}) {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  return {
    status,
    headers: { get: k => map.get(String(k).toLowerCase()) ?? null },
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
  };
}

test('카탈로그 JSON 스키마 유효성 및 중복 검사를 통과한다', () => {
  const res = validateCatalog(catalogRaw);
  assert.equal(res.valid, true, `검증 오류: ${res.errors.join(', ')}`);
  assert.ok(catalogRaw.ports.length >= 5 && catalogRaw.ports.length <= 10);
  for (const p of catalogRaw.ports) {
    assert.equal(p.rp6Compat, 'unknown', `${p.portId}: 실물 RP6 미검증은 unknown이어야 함`);
  }
});

test('일반 에뮬레이션(emulation)과 비안전 URL·중복 항목은 스키마 검증에서 거부된다', () => {
  const badEmul = { ...catalogRaw.ports[0], portType: 'emulation' };
  const emulErrs = validatePortEntry(badEmul, 0);
  assert.ok(emulErrs.some(e => e.includes('일반 에뮬레이션')));

  const badUrl = { ...catalogRaw.ports[0], officialUrl: 'javascript:alert(1)' };
  assert.ok(validatePortEntry(badUrl, 0).some(e => e.includes('https URL')));

  const dupCatalog = { ...catalogRaw, ports: [catalogRaw.ports[0], { ...catalogRaw.ports[0] }] };
  const dupRes = validateCatalog(dupCatalog);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some(e => e.includes('중복된 portId')));
});

test('합성 수집 테스트: 신규 1, 업데이트 1(수동 필드 보존), 변화 없음, 중복 소스 제거, 재실행 동일 결과', async () => {
  const baseEntry = {
    ...catalogRaw.ports[0],
    latestVersion: '1.5.4',
    releaseUrl: 'https://github.com/diasurgical/devilutionX/releases/tag/1.5.4',
    koreanSupport: 'supported',
    gamepadSupport: 'partial',
    rp6Compat: 'unknown',
    manualVerified: { koreanSupport: true, gamepadSupport: true, rp6Compat: false },
    notes: '수동 검증 메모 보존 확인용'
  };
  const sameEntry = catalogRaw.ports[1]; // vcmi 1.7.5 unchanged
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [baseEntry, sameEntry] };
  const syntheticSources = {
    schemaVersion: '1.0.0',
    allowedHosts: ['api.github.com', 'github.com'],
    sources: [
      sourcesRaw.sources[0], // devilutionX -> update 1.5.4 -> 1.5.5
      sourcesRaw.sources[0], // duplicate source entry -> deduped
      sourcesRaw.sources[1], // vcmi -> unchanged 1.7.5
      sourcesRaw.sources[8]  // ja2-stracciatella -> new_port
    ]
  };

  const mockFetch = async url => {
    if (url.includes('diasurgical/devilutionX')) {
      return makeMockResponse(200, [
        { id: 10, tag_name: '1.6.0-draft', draft: true, prerelease: false, published_at: '2026-12-11T00:00:00Z', html_url: 'https://github.com/diasurgical/devilutionX/releases/tag/1.6.0-draft', assets: [] },
        { id: 11, tag_name: '1.5.5', draft: false, prerelease: false, published_at: '2026-08-15T00:00:00Z', html_url: 'https://github.com/diasurgical/devilutionX/releases/tag/1.5.5', assets: [{ name: 'devilutionx-android.apk' }] }
      ]);
    }
    if (url.includes('vcmi/vcmi')) {
      return makeMockResponse(200, [
        { id: 20, tag_name: '1.7.5', draft: false, prerelease: false, published_at: '2026-08-15T00:00:00Z', html_url: 'https://github.com/vcmi/vcmi/releases/tag/1.7.5', assets: [{ name: 'VCMI-Android-arm64-v8a.apk' }] }
      ]);
    }
    if (url.includes('ja2-stracciatella/ja2-stracciatella')) {
      return makeMockResponse(200, [
        { id: 30, tag_name: 'v0.22.1', draft: false, prerelease: false, published_at: '2025-10-11T00:00:00Z', html_url: 'https://github.com/ja2-stracciatella/ja2-stracciatella/releases/tag/v0.22.1', assets: [{ name: 'ja2-stracciatella_android.apk' }] }
      ]);
    }
    return makeMockResponse(404, {});
  };

  const run1 = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });
  const run2 = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });

  assert.deepEqual(run1, run2, '재실행 시 결과가 완전히 동일해야 함');
  assert.equal(run1.mode, 'dry-run');
  assert.equal(run1.catalogMutated, false);
  assert.equal(run1.summary.totalSources, 3, '중복 소스 제거');
  assert.equal(run1.summary.updateCandidates, 1);
  assert.equal(run1.summary.newCandidates, 1);
  assert.equal(run1.summary.unchanged, 1);
  assert.equal(run1.summary.failures, 0);

  const upd = run1.candidates.find(c => c.kind === 'update');
  assert.equal(upd.previousVersion, '1.5.4');
  assert.equal(upd.newVersion, '1.5.5');
  assert.equal(upd.proposedEntry.koreanSupport, 'supported');
  assert.equal(upd.proposedEntry.gamepadSupport, 'partial');
  assert.equal(upd.proposedEntry.rp6Compat, 'unknown');
  assert.equal(upd.proposedEntry.notes, '수동 검증 메모 보존 확인용');
  assert.deepEqual(upd.proposedEntry.manualVerified, { koreanSupport: true, gamepadSupport: true, rp6Compat: false });

  const added = run1.candidates.find(c => c.kind === 'new_port');
  assert.equal(added.portId, 'ja2-stracciatella-android');
  assert.equal(added.proposedEntry.koreanSupport, 'unknown');
  assert.equal(added.proposedEntry.gamepadSupport, 'unknown');
  assert.equal(added.proposedEntry.rp6Compat, 'unknown');
  assert.equal(added.androidAssetObserved, true);
});

test('합성 수집 테스트: 비안드로이드 자산·프리릴리스 구분, 429/503 부분 실패 및 스키마 거부 처리', async () => {
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [catalogRaw.ports[0]] };
  const syntheticSources = {
    schemaVersion: '1.0.0',
    allowedHosts: ['api.github.com', 'github.com'],
    sources: [
      sourcesRaw.sources[0], // 429 rate limit
      { gameId: 'srv-fail', portId: 'srv-fail-android', repo: 'org/srv-fail', portType: 'official_port', projectName: 'SrvFail', developer: 'Org', distributionChannel: 'github_releases' },
      { gameId: 'no-android-asset', portId: 'desktop-only-port', repo: 'org/desktop-only', portType: 'official_port', projectName: 'DesktopOnly', developer: 'Org', distributionChannel: 'official_site' },
      { gameId: 'bad-emul', portId: 'bad-emul-port', repo: 'org/bad-emul', portType: 'emulation', projectName: 'BadEmul', developer: 'Org', distributionChannel: 'github_releases' }
    ]
  };

  const mockFetch = async url => {
    if (url.includes('diasurgical/devilutionX')) return makeMockResponse(429, { message: 'rate limit' }, { 'x-ratelimit-remaining': '0' });
    if (url.includes('org/srv-fail')) return makeMockResponse(503, 'Service Unavailable');
    if (url.includes('org/desktop-only')) {
      return makeMockResponse(200, [
        { id: 91, tag_name: 'v2.0.0-beta1', draft: false, prerelease: true, published_at: '2026-12-10T00:00:00Z', html_url: 'https://github.com/org/desktop-only/releases/tag/v2.0.0-beta1', assets: [{ name: 'desktop-linux.tar.gz' }] }
      ]);
    }
    if (url.includes('org/bad-emul')) {
      return makeMockResponse(200, [
        { id: 92, tag_name: 'v1.0.0', draft: false, prerelease: false, published_at: '2026-12-10T00:00:00Z', html_url: 'https://github.com/org/bad-emul/releases/tag/v1.0.0', assets: [{ name: 'emul-android.apk' }] }
      ]);
    }
    return makeMockResponse(404, {});
  };

  const report = await collectAndroidPorts({
    catalog: syntheticCatalog,
    sourcesConfig: syntheticSources,
    fetchImpl: mockFetch,
    allowFeedFallback: false,
    checkedDate: '2026-12-11'
  });

  assert.equal(report.summary.partialRun, true);
  assert.equal(report.summary.failures, 2);
  assert.ok(report.failures.some(f => f.reason === 'rate_limited' && f.status === 429));
  assert.ok(report.failures.some(f => f.reason === 'http_error' && f.status === 503));
  assert.equal(report.summary.rejected, 1);
  assert.ok(report.rejected[0].errors.some(e => e.includes('일반 에뮬레이션')));

  assert.equal(report.candidates.length, 1);
  assert.equal(report.candidates[0].androidAssetObserved, false);
  assert.equal(report.candidates[0].releaseChannel, 'prerelease');
  assert.ok(report.candidates[0].uncertainties.length >= 2);
});

test('허용되지 않은 호스트로의 리다이렉트는 차단된다', async () => {
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [catalogRaw.ports[0]] };
  const syntheticSources = {
    schemaVersion: '1.0.0',
    allowedHosts: ['api.github.com', 'github.com'],
    sources: [sourcesRaw.sources[0]]
  };
  const mockFetch = async () => makeMockResponse(302, '', { location: 'https://evil.example/payload.apk' });
  const report = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, allowFeedFallback: false });
  assert.equal(report.summary.failures, 1);
  assert.match(report.failures[0].message, /disallowed_host:evil\.example/);
});
