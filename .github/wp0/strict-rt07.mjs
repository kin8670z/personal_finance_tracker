import assert from 'node:assert/strict';

// RT-07 supplemental evidence contract. All booleans must be observations, not defaults.
export function assertRejectedUpdate(before, after) {
  assert.ok(Number.isSafeInteger(before.faultHits) && before.faultHits >= 0);
  assert.ok(Number.isSafeInteger(after.faultHits) && after.faultHits > before.faultHits, 'injected 503 never reached install');
  assert.equal(after.state, 'redundant', 'mixed or failed build must never activate');
  assert.equal(after.sameActiveWorker, true, 'incumbent registration active object changed');
  assert.equal(after.sameController, true, 'incumbent page controller changed');
  assert.ok(before.cacheName?.startsWith('argon-shell-'));
  assert.equal(after.cacheName, before.cacheName, 'incumbent shell cache lost');
  assert.match(before.todaySha, /^[0-9a-f]{64}$/);
  assert.equal(after.cachedTodaySha, before.todaySha, 'incumbent today cache bytes changed');
  assert.match(before.sentinelSha, /^[0-9a-f]{64}$/);
  assert.equal(after.sentinelSha, before.sentinelSha, 'unrelated sentinel bytes changed');
  assert.equal(after.offlineStatus, 200, 'no cached offline response');
  assert.equal(after.offlineFromServiceWorker, true, 'response not served by service worker');
  assert.equal(after.path, '/today.html', 'offline navigation substituted another document');
  assert.equal(after.offlineTodaySha, before.todaySha, 'offline response is not exact incumbent today');
}

