import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { validateCatalog, validatePortEntry, isOfficialUrl } from '../android-ports/schema.mjs';
import { collectAndroidPorts, assertSafeOutputPath } from '../scripts/collect-android-ports.mjs';

const catalogRaw = JSON.parse(await readFile(new URL('../android-ports/data/catalog.json', import.meta.url), 'utf8'));
const sourcesRaw = JSON.parse(await readFile(new URL('../android-ports/data/sources.json', import.meta.url), 'utf8'));

function makeMockResponse(status, body, headers = {}) {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const textBody = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    headers: { get: k => map.get(String(k).toLowerCase()) ?? null },
    text: async () => textBody
  };
}

test('카탈로그 JSON 스키마 유효성·공식 날짜 정정·근거 링크 검증을 통과한다', () => {
  const res = validateCatalog(catalogRaw);
  assert.equal(res.valid, true, `검증 오류: ${res.errors.join(', ')}`);
  assert.ok(catalogRaw.ports.length >= 5 && catalogRaw.ports.length <= 10);

  const byId = Object.fromEntries(catalogRaw.ports.map(p => [p.portId, p]));
  assert.equal(byId['devilutionx-android'].updatedAt, '2025-10-30');
  assert.match(byId['devilutionx-android'].originalDataNote, /spawn\.mpq/);
  assert.equal(byId['supertuxkart-android'].updatedAt, '2025-10-20');
  assert.equal(byId['fheroes2-android'].androidRequirement, 'Android 5.1+ (API 22)');
  assert.ok(byId['mindustry-android'].androidInstallUrls.length >= 2);
  assert.match(byId['openmw-android-sisah2'].notes, /엔진 재구현.*비공식 네이티브/);

  for (const p of catalogRaw.ports) {
    assert.equal(p.rp6Compat, 'unknown', `${p.portId}: 실물 RP6 미검증은 unknown이어야 함`);
  }

  const ja2 = sourcesRaw.sources.find(s => s.portId === 'ja2-stracciatella-android');
  assert.equal(ja2.portType, 'unofficial_native');
  assert.equal(ja2.requiresOriginalData, 'required');
});

test('일반 에뮬레이션, 비공식 호스트/경로, 근거 링크 위조, 중복 항목은 거부된다', () => {
  assert.equal(isOfficialUrl('https://github.com/login', 'project'), false);
  assert.equal(isOfficialUrl('https://github.com/diasurgical/DevilutionX', 'release'), false);
  assert.equal(isOfficialUrl('https://evil.example/diasurgical/DevilutionX/releases/tag/1.5.5', 'release'), false);
  assert.equal(isOfficialUrl('https://anuke.itch.io/mindustry', 'install'), true);
  assert.equal(isOfficialUrl('https://play.google.com/store/apps/details?id=io.anuke.mindustry', 'install'), true);

  const badEmul = { ...catalogRaw.ports[0], portType: 'emulation' };
  assert.ok(validatePortEntry(badEmul, 0).some(e => e.includes('일반 에뮬레이션')));

  const badEvidence = { ...catalogRaw.ports[0], evidence: [{ label: '위조', url: 'https://evil.example/fake' }] };
  assert.ok(validatePortEntry(badEvidence, 0).some(e => e.includes('검증된 공식 출처')));

  const dupCatalog = { ...catalogRaw, ports: [catalogRaw.ports[0], { ...catalogRaw.ports[0] }] };
  const dupRes = validateCatalog(dupCatalog);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some(e => e.includes('중복된 portId')));
});

test('합성 테스트: 신규(원본 요구 미확인 유지), 업데이트(수동 필드 보존), 무변화, 중복 제거, 재실행 동일 결과', async () => {
  const baseEntry = {
    ...catalogRaw.ports[0],
    latestVersion: '1.5.4',
    updatedAt: '2025-01-01',
    releaseUrl: 'https://github.com/diasurgical/DevilutionX/releases/tag/1.5.4',
    koreanSupport: 'supported',
    gamepadSupport: 'partial',
    rp6Compat: 'unknown',
    manualVerified: { koreanSupport: true, gamepadSupport: true, rp6Compat: false },
    notes: '수동 검증 메모 보존'
  };
  const sameEntry = catalogRaw.ports[1]; // vcmi 1.7.5 (2026-08-15)
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [baseEntry, sameEntry] };
  const syntheticSources = {
    schemaVersion: '1.0.0',
    allowedHosts: ['api.github.com', 'github.com'],
    sources: [
      sourcesRaw.sources[0], // devilutionX -> update
      sourcesRaw.sources[0], // exact duplicate -> deduped
      sourcesRaw.sources[1], // vcmi -> unchanged
      { gameId: 'unknown-origin-game', portId: 'unknown-origin-port', repo: 'org/unknown-origin', portType: 'unofficial_native', projectName: 'UnknownOrigin', developer: 'Org', distributionChannel: 'github_releases', androidDistribution: 'github_release_asset' }
    ]
  };

  const mockFetch = async url => {
    if (url.includes('diasurgical/devilutionX')) {
      return makeMockResponse(200, [
        { id: 10, tag_name: '1.6.0-draft', draft: true, prerelease: false, published_at: '2026-12-11T00:00:00Z', html_url: 'https://github.com/diasurgical/DevilutionX/releases/tag/1.6.0-draft', assets: [] },
        { id: 11, tag_name: '1.5.5', draft: false, prerelease: false, published_at: '2025-10-30T00:00:00Z', html_url: 'https://github.com/diasurgical/DevilutionX/releases/tag/1.5.5', assets: [{ name: 'devilutionx-android.apk' }] }
      ]);
    }
    if (url.includes('vcmi/vcmi')) {
      return makeMockResponse(200, [
        { id: 20, tag_name: '1.7.5', draft: false, prerelease: false, published_at: '2026-08-15T00:00:00Z', html_url: 'https://github.com/vcmi/vcmi/releases/tag/1.7.5', assets: [{ name: 'VCMI-Android-arm64-v8a.apk' }] }
      ]);
    }
    if (url.includes('org/unknown-origin')) {
      return makeMockResponse(200, [
        { id: 30, tag_name: 'v1.0.0', draft: false, prerelease: false, published_at: '2026-10-01T00:00:00Z', html_url: 'https://github.com/org/unknown-origin/releases/tag/v1.0.0', assets: [{ name: 'unknown-android.apk' }] }
      ]);
    }
    return makeMockResponse(404, {});
  };

  const run1 = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });
  const run2 = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });

  assert.deepEqual(run1, run2);
  assert.equal(run1.summary.totalSources, 3);
  assert.equal(run1.summary.updateCandidates, 1);
  assert.equal(run1.summary.newCandidates, 1);
  assert.equal(run1.summary.unchanged, 1);

  const upd = run1.candidates.find(c => c.kind === 'update');
  assert.equal(upd.proposedEntry.koreanSupport, 'supported');
  assert.equal(upd.proposedEntry.gamepadSupport, 'partial');
  assert.equal(upd.proposedEntry.notes, '수동 검증 메모 보존');
  assert.deepEqual(upd.proposedEntry.manualVerified, { koreanSupport: true, gamepadSupport: true, rp6Compat: false });

  const added = run1.candidates.find(c => c.kind === 'new_port');
  assert.equal(added.proposedEntry.requiresOriginalData, 'unknown', '원본 데이터 요구 미확인은 true로 단정하지 않고 unknown 유지');
});

test('합성 테스트: 출처 충돌(동일 portId·저장소·정규화 릴리스 링크) 감지 및 합산 후보 중복 방지', async () => {
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [catalogRaw.ports[0]] };
  const syntheticSources = {
    schemaVersion: '1.0.0',
    allowedHosts: ['api.github.com', 'github.com'],
    sources: [
      sourcesRaw.sources[0],
      { ...sourcesRaw.sources[0], repo: 'other/fork-devilutionx' }, // same portId, different repo -> conflict
      { ...sourcesRaw.sources[0], portId: 'devilutionx-dup' }, // same repo, different portId -> conflict
      { gameId: 'g1', portId: 'p1', repo: 'org/repo-a', portType: 'official_port', projectName: 'A', developer: 'Org', distributionChannel: 'github_releases' },
      { gameId: 'g2', portId: 'p2', repo: 'org/repo-b', portType: 'official_port', projectName: 'B', developer: 'Org', distributionChannel: 'github_releases' }
    ]
  };
  const sharedUrl = 'https://github.com/org/repo-a/releases/tag/v1.0.0';
  const mockFetch = async url => {
    if (url.includes('diasurgical/devilutionX')) {
      return makeMockResponse(200, [{ id: 1, tag_name: '1.5.5', draft: false, prerelease: false, published_at: '2025-10-30T00:00:00Z', html_url: 'https://github.com/diasurgical/DevilutionX/releases/tag/1.5.5', assets: [{ name: 'devilutionx-android.apk' }] }]);
    }
    return makeMockResponse(200, [{ id: 2, tag_name: 'v1.0.0', draft: false, prerelease: false, published_at: '2026-12-01T00:00:00Z', html_url: sharedUrl, assets: [{ name: 'app-android.apk' }] }]);
  };

  const report = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });
  assert.equal(report.summary.conflicts, 3);
  assert.ok(report.conflicts.some(c => c.reason === 'conflicting_portId_source'));
  assert.ok(report.conflicts.some(c => c.reason === 'conflicting_repo_source'));
  assert.ok(report.conflicts.some(c => c.reason === 'duplicate_candidate_release'));
  assert.equal(report.candidates.length, 1, '합산 후보에 중복 릴리스가 남지 않아야 함');
});

test('합성 테스트: 429 후 Atom은 성공해도 자산 조회 503이면 부분 실패로 처리해 기존 값 보존 (REST/Atom stable 우선 일치)', async () => {
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [catalogRaw.ports[0]] };
  const syntheticSources = { schemaVersion: '1.0.0', allowedHosts: ['api.github.com', 'github.com'], sources: [sourcesRaw.sources[0]] };

  const atomXml = `<?xml version="1.0"?><feed>
    <entry><id>pre</id><link href="https://github.com/diasurgical/DevilutionX/releases/tag/1.6.0-beta1"/><updated>2026-12-10T00:00:00Z</updated><title>1.6.0-beta1</title></entry>
    <entry><id>st</id><link href="https://github.com/diasurgical/DevilutionX/releases/tag/1.5.5"/><updated>2026-08-15T00:00:00Z</updated><title>1.5.5</title></entry>
  </feed>`;

  const mockFetch = async url => {
    if (url.startsWith('https://api.github.com/')) return makeMockResponse(429, { message: 'rate limit' }, { 'x-ratelimit-remaining': '0' });
    if (url.endsWith('/releases.atom')) return makeMockResponse(200, atomXml);
    if (url.includes('/releases/tag/1.6.0-beta1')) return makeMockResponse(200, '<span>Pre-release</span><relative-time datetime="2026-12-10T00:00:00Z"></relative-time>');
    if (url.includes('/releases/tag/1.5.5')) return makeMockResponse(200, '<relative-time datetime="2025-10-30T00:00:00Z"></relative-time>');
    if (url.includes('/expanded_assets/1.5.5')) return makeMockResponse(503, 'Service Unavailable');
    return makeMockResponse(404, '');
  };

  const report = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, allowFeedFallback: true, checkedDate: '2026-12-11' });
  assert.equal(report.summary.partialRun, true);
  assert.equal(report.summary.failures, 1);
  assert.equal(report.failures[0].reason, 'asset_fetch_failed');
  assert.equal(report.failures[0].status, 503);
  assert.equal(report.failures[0].androidAssetStatus, 'unknown');
  assert.equal(report.failures[0].tagObserved, '1.5.5', 'Atom 폴백도 beta 프리릴리스를 건너뛰고 stable 1.5.5를 선택해야 함');
  assert.equal(report.candidates.length, 0, '자산 조회 실패 시 기존 값을 덮어쓰는 후보를 만들지 않아야 함');
});

test('합성 테스트: 데스크톱 전용 릴리스로 Android 버전을 교체하지 않고 날짜 불일치는 탐지한다', async () => {
  const datedEntry = { ...catalogRaw.ports[0], updatedAt: '2026-08-15' }; // stale date vs real 2025-10-30
  const androidPort = catalogRaw.ports[1]; // vcmi 1.7.5 (androidAssetObserved: true)
  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [datedEntry, androidPort] };
  const syntheticSources = { schemaVersion: '1.0.0', allowedHosts: ['api.github.com', 'github.com'], sources: [sourcesRaw.sources[0], sourcesRaw.sources[1]] };

  const mockFetch = async url => {
    if (url.includes('diasurgical/devilutionX')) {
      return makeMockResponse(200, [
        { id: 1, tag_name: '1.5.5', draft: false, prerelease: false, published_at: '2025-10-30T00:00:00Z', html_url: 'https://github.com/diasurgical/DevilutionX/releases/tag/1.5.5', assets: [{ name: 'devilutionx-android.apk' }] }
      ]);
    }
    if (url.includes('vcmi/vcmi')) {
      return makeMockResponse(200, [
        { id: 2, tag_name: '1.7.6-desktop', draft: false, prerelease: false, published_at: '2026-12-10T00:00:00Z', html_url: 'https://github.com/vcmi/vcmi/releases/tag/1.7.6-desktop', assets: [{ name: 'vcmi-windows-x64.exe' }] }
      ]);
    }
    return makeMockResponse(404, {});
  };

  const report = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: mockFetch, checkedDate: '2026-12-11' });
  assert.equal(report.summary.skippedDesktopOnly, 1);
  assert.equal(report.skippedDesktopOnly[0].portId, 'vcmi-android');
  assert.equal(report.skippedDesktopOnly[0].preservedVersion, '1.7.5');

  assert.equal(report.summary.updateCandidates, 1);
  assert.equal(report.candidates[0].portId, 'devilutionx-android');
  assert.deepEqual(report.candidates[0].changeReasons, ['updatedAt']);
  assert.deepEqual(report.candidates[0].dateMismatch, { catalogDate: '2026-08-15', sourceDate: '2025-10-30' });
});

test('dry-run --out 입력 파일 덮어쓰기 차단 및 응답 크기 상한·비허용 리다이렉트 차단 확인', async () => {
  await assert.rejects(() => assertSafeOutputPath('android-ports/data/catalog.json'), /unsafe_output_path/);
  await assert.rejects(() => assertSafeOutputPath('android-ports/data/sources.json'), /unsafe_output_path/);
  await assert.rejects(() => assertSafeOutputPath('android-ports/data/candidate.json'), /unsafe_output_path/);

  const syntheticCatalog = { schemaVersion: '1.0.0', updatedAt: '2026-12-10', ports: [catalogRaw.ports[0]] };
  const syntheticSources = { schemaVersion: '1.0.0', allowedHosts: ['api.github.com', 'github.com'], sources: [sourcesRaw.sources[0]] };

  const oversizeFetch = async () => makeMockResponse(200, 'x'.repeat(2048));
  const oversizeReport = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: oversizeFetch, allowFeedFallback: false, maxBytes: 512 });
  assert.equal(oversizeReport.summary.failures, 1);
  assert.match(oversizeReport.failures[0].message, /response_too_large/);

  const redirFetch = async () => makeMockResponse(302, '', { location: 'https://evil.example/payload.apk' });
  const redirReport = await collectAndroidPorts({ catalog: syntheticCatalog, sourcesConfig: syntheticSources, fetchImpl: redirFetch, allowFeedFallback: false });
  assert.equal(redirReport.summary.failures, 1);
  assert.match(redirReport.failures[0].message, /disallowed_host:evil\.example/);
});
