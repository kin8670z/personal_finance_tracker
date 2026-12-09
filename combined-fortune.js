// 오늘의 종합운세 전용. 시계, DOM, 저장소는 사주 화면에서 다룬다.
(function (root) {
  'use strict';

  const RULE_VERSION = 1;
  const SAJU_PACE = { bi: 1, sik: 1, jae: 0, gwan: 0, in: -1 };
  const PACE_LABEL = { '-1': '살피기', 0: '정리하기', 1: '움직이기' };
  const RULES = {
    aligned: {
      label: '같은 방향',
      keywords: ['한 가지에 집중', '같은 박자'],
      items: ['작은 메모지', '책갈피'],
      money: '최근 적어 둔 지출 내역에서 기억에 남는 항목 하나를 골라 봐요.',
      work: '할 일 한 가지를 고르고 그 일의 첫 단계에 집중해 봐요.',
      love: '고마웠던 일을 하나 떠올려 짧게 전해 봐요.',
      health: '일과 중 잠깐 쉬어 갈 시간을 하나 골라 봐요.',
      mission: '오늘 집중하고 싶은 한 가지를 한 줄로 적어 봐요.'
    },
    complementary: {
      label: '서로 보완',
      keywords: ['빈칸 채우기', '한 번 더 살피기'],
      items: ['연필', '작은 수첩'],
      money: '이번 주에 쓴 돈을 두 가지 항목으로 나누어 적어 봐요.',
      work: '정리한 계획에서 빠진 다음 단계 하나를 찾아 봐요.',
      love: '안부를 물은 뒤 대답을 끝까지 들어 봐요.',
      health: '일정 사이에 잠깐 자리에서 일어날 여유를 만들어 봐요.',
      mission: '미뤄 둔 일 옆에 가장 쉬운 첫 단계를 적어 봐요.'
    },
    conflicting: {
      label: '속도 조절',
      keywords: ['한 박자 쉬기', '속도 맞추기'],
      items: ['컵 받침', '모래시계'],
      money: '장바구니에 담긴 물건을 보며 처음 담은 이유를 떠올려 봐요.',
      work: '급하게 적은 메모를 잠시 뒤에 다시 읽어 봐요.',
      love: '답장을 쓰기 전에 상대가 한 말을 한 번 떠올려 봐요.',
      health: '하던 일을 내려놓고 잠시 창밖을 바라봐요.',
      mission: '서두르고 싶은 일 하나를 골라 잠시 멈춘 뒤 다시 바라봐요.'
    }
  };
  const MODES = { daily: '오늘의 한 장', three: '과거·현재·미래', ask: '질문하고 뽑기' };
  // 계산 결과의 관계와 기존 미션을 오늘 카드에서 짧게 풀어 쓴다.
  const PREVIEW = {
    aligned: ['오늘은 한 가지에 힘을 모아 봐요.', '사주와 타로가 같은 박자를 가리켜요.', '마음에 둔 일의 첫걸음에 집중하기 좋은 흐름이에요.'],
    complementary: ['미뤄 둔 일에서 가장 쉬운 첫걸음을 찾아봐요.', '사주와 타로가 가리키는 박자가 조금 달라요.', '하나가 놓친 부분을 다른 쪽에서 살펴볼 수 있어요.'],
    conflicting: ['서두르고 싶은 일일수록 한 박자 쉬어 봐요.', '사주와 타로가 가리키는 박자가 서로 달라요.', '바로 움직이기 전에 한 번 더 살펴볼 여지를 남겨요.']
  };

  function preview(result) {
    const relation = Object.keys(RULES).find(key => RULES[key].label === result.label);
    const [headline, connection, interpretation] = PREVIEW[relation];
    return { headline, connection, interpretation, keywords: RULES[relation].keywords };
  }

  function personalProfile(people) {
    if (!Array.isArray(people)) return null;
    const person = people.find(p => p?.me === true);
    const validPillar = n => Number.isInteger(n) && n >= 0 && n < 60;
    if (!person || !person.p || !Number.isSafeInteger(person.id)) return null;
    const { y, m, d, h } = person.p;
    if (![y, m, d].every(validPillar) || (h != null && !validPillar(h))) return null;
    return { id: person.id, p: { y, m, d, h } };
  }

  function dailyCards(journal, date, deck) {
    if (!Array.isArray(journal)) return [];
    const cards = new Map();
    for (const entry of journal) {
      if (entry?.d !== date || !Object.hasOwn(MODES, entry.mode) ||
          typeof entry.id !== 'string' || !Array.isArray(entry.cards)) continue;
      for (const card of entry.cards) {
        if (!deck.includes(card?.id) || ![0, 1, false, true].includes(card.rev)) continue;
        const rev = Boolean(card.rev);
        const key = JSON.stringify([entry.id, card.id, rev]);
        cards.set(key, { key, id: card.id, rev, mode: entry.mode, label: MODES[entry.mode] });
      }
    }
    return [...cards.values()];
  }

  function resolveCard(cards, selectedKey, requireChoice) {
    if (requireChoice) return null;
    if (selectedKey !== null) return cards.find(card => card.key === selectedKey) ?? null;
    return cards.find(card => card.mode === 'daily') ?? null;
  }

  function combine(date, profileId, saju, card, tarot) {
    const sajuPace = SAJU_PACE[saju.gr];
    const tarotPace = card.rev ? -tarot.c.yn : tarot.c.yn;
    const distance = Math.abs(sajuPace - tarotPace);
    const relation = ['aligned', 'complementary', 'conflicting'][distance];
    const rule = RULES[relation];
    // FNV-1a. 기존 프로필의 내부 ID와 카드 ID·방향만 사용하며 시드는 반환하지 않는다.
    let seed = 2166136261;
    for (const char of JSON.stringify([RULE_VERSION, date, profileId, card.id, card.rev])) {
      seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
    }
    const orientation = card.rev ? '역방향' : '정방향';
    return {
      label: rule.label,
      keyword: rule.keywords[seed % rule.keywords.length],
      reason: `사주 ‘${saju.title}’은 ${PACE_LABEL[sajuPace]}, 타로 ‘${tarot.c.n}’(${orientation}, ${tarot.key})은 ${PACE_LABEL[tarotPace]} 쪽이에요.`,
      money: rule.money,
      work: rule.work,
      love: rule.love,
      health: rule.health,
      color: saju.lucky.color,
      number: 1 + (seed % 9),
      item: rule.items[(seed >>> 4) % rule.items.length],
      mission: rule.mission
    };
  }

  root.DDCombinedFortune = { personalProfile, dailyCards, resolveCard, combine, preview };
})(globalThis);
