import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const runtime = {};
runtime.window = runtime;
for (const file of ['saju.js', 'tarot-data.js', 'combined-fortune.js']) {
  runInNewContext(readFileSync(new URL('../../' + file, import.meta.url), 'utf8'), runtime);
}
const { personalProfile, dailyCards, resolveCard, combine } = runtime.DDCombinedFortune;
const { DDSaju, DDTarot } = runtime;
const date = '2026-12-09';
const person = { id: 123, me: true, p: { y: 10, m: 20, d: 30, h: null } };
const entry = (id, mode, card, d = date) => ({ id, mode, d, cards: [card], note: '합성 일기' });
const card = (id, rev = 0) => ({ id, rev });

test('본인 표시가 있는 프로필의 내부 ID와 네 기둥만 사용한다', () => {
  const family = { ...person, me: false, id: 456 };
  assert.equal(personalProfile([family]), null);
  assert.equal(personalProfile([{ ...person, p: { ...person.p, d: -1 } }]), null);
  const selected = personalProfile([family, { ...person, name: '합성 이름', birth: '2000-01-01', time: '11:00' }]);
  assert.equal(selected.id, person.id);
  assert.deepEqual(Object.keys(selected), ['id', 'p']);
  assert.equal(selected.p.h, null);
});

test('당일 카드만 선택하며 일일 한 장을 우선하고 만료·삭제 시 재선택한다', () => {
  const draw = entry('t1', 'daily', card('M19'));
  const alternate = entry('t2', 'three', card('c1', 1));
  const old = entry('t3', 'daily', card('s2'), '2026-12-08');
  const invalid = entry('t4', 'ask', card('M22'));
  const badOrientation = entry('t5', 'daily', card('M0', '0'));
  const list = dailyCards([alternate, old, invalid, badOrientation, draw, null], date, DDTarot.DECK);
  assert.equal(list.length, 2);
  assert.equal(resolveCard(list, null, false).id, 'M19');
  assert.equal(resolveCard(list, list[0].key, false).rev, true);
  assert.equal(resolveCard(list.slice(1), list[0].key, false), null);
  assert.equal(resolveCard(list, null, true), null);
  assert.equal(resolveCard(list.slice(0, 1), null, false), null);
  assert.equal(dailyCards([draw, alternate], '2026-12-10', DDTarot.DECK).length, 0);
  assert.equal(dailyCards(null, date, DDTarot.DECK).length, 0);
});

test('규칙표의 같은 방향·서로 보완·속도 조절을 실제 타로 카드로 확인한다', () => {
  const saju = { gr: 'bi', title: '합성 사주', lucky: { color: '초록' } };
  for (const [id, rev, label] of [
    ['M19', false, '같은 방향'], ['M2', false, '서로 보완'], ['M19', true, '속도 조절']
  ]) {
    const result = combine(date, person.id, saju, { id, rev }, DDTarot.daily(id, rev));
    assert.equal(result.label, label);
    assert.match(result.reason, /합성 사주/);
    assert.equal(result.color, '초록');
    assert.ok(result.money && result.work && result.love && result.health && result.item && result.mission);
  }
});

test('기존 두 풀이를 바꾸지 않으며 모든 카드의 양 방향에서 결과가 재현된다', () => {
  const originalSaju = DDSaju.daily(person, date);
  const boundary = personalProfile([person]);
  for (const id of DDTarot.DECK) {
    for (const rev of [false, true]) {
      const originalTarot = DDTarot.daily(id, rev);
      const result = combine(date, boundary.id, DDSaju.daily(boundary, date), { id, rev }, originalTarot);
      assert.deepEqual(result, combine(date, person.id, originalSaju, { id, rev }, DDTarot.daily(id, rev)));
      assert.ok(Number.isInteger(result.number) && result.number >= 1 && result.number <= 9);
      assert.deepEqual(DDTarot.daily(id, rev), originalTarot);
    }
  }
  assert.deepEqual(DDSaju.daily(person, date), originalSaju);
  const reading = { id: 'M19', rev: false };
  const tarot = DDTarot.daily(reading.id, reading.rev);
  const result = combine(date, person.id, originalSaju, reading, tarot);
  assert.notDeepEqual(combine('2026-12-10', person.id, originalSaju, reading, tarot), result);
  assert.notDeepEqual(combine(date, 456, originalSaju, reading, tarot), result);
});
