# T-20261209-05 · 1차 개발 및 검증

- `saju.html`에 오늘의 종합운세를 추가했다. 기존에 ‘나’로 표시된 프로필과 기기 현지 날짜의 저장된 타로만 읽는다. 일일 한 장을 기본으로 사용하고, 같은 날 기록에서 카드 한 장을 다시 고를 수 있다. 당일 자료가 없으면 기존 타로 뽑기로 안내한다.
- `combined-fortune.js`는 기존 사주·타로 풀이를 입력으로 받아 관계와 이유, 재물·직장·애정·건강, 행운의 색·숫자·아이템, 작은 미션을 반환한다. 오락용으로 표시한다. 선택은 열린 화면에만 두며, 자료의 금전·의료 판단 문구나 민감 원본을 종합 결과에 넣지 않는다.
- 타로 결과의 이동 링크, 오늘 화면 요약·CTA 및 숨김 설정 연계는 Dots가 T-20261209-04와 WP-2의 충돌을 재확인한 뒤 같은 초안 PR에서 진행한다. 전체 작업은 진행 중이다.

## 실행한 검증

- `npm run check` 및 `npm run check:docs` 통과. Vercel 함수는 12개다.
- `node --test .github/wp0/combined-fortune.test.mjs` 4건 통과. 기존 풀이 유지, 타로 78장의 양 방향 재현성, 합성 규칙 세 갈래, 프로필·카드 입력을 검증했다.
- `WP0_CHROMIUM=/usr/bin/chromium node --test .github/wp0/combined-fortune.browser.test.mjs` 4건 통과. 합성 프로필과 카드만 사용했다. 390px 라이트·다크 화면, 가로 넘침과 대비, 모션 감소, 카드 선택·삭제·현지 자정, 기존 사주 결과와 종합운세 조작 중 저장소 쓰기 여부를 확인했다. 라이트·다크 스크린샷도 검토했다.
- 저장소 전체 WP-0 결과는 초안 PR의 `validate` 검사에서 확인할 수 있다. 종합운세 전용 테스트는 위 명령으로 실행한다.

## 검증 범위

- 브라우저 검증은 로컬 Chromium을 사용했다. 실기기와 운영 환경은 검증 범위에 포함하지 않았다.
- 새 모듈은 기존 서비스 워커의 사전 캐시 목록 밖에 있다. 최초 오프라인 진입 시 모듈이 캐시에 없으면 기존 사주 화면과 종합운세 로드 실패 안내를 표시한다. 새 모듈의 최초 오프라인 진입은 별도로 실행하지 않았다.

## 2차 연계

- 기존 [초안 PR #478](https://github.com/kin8670z/personal_finance_tracker/pull/478)의 1차 HEAD `09b5e2dc67fa7fd3d725330219e8a60a45ebbd33`에서 재개했다. WP-2가 포함된 당시 최신 `dev` `cf5724b77d3a9c389357924ec55ca91ecebd15d9`([CI #75](https://github.com/kin8670z/personal_finance_tracker/actions/runs/48261319784))를 기능 브랜치로 통합했다.
- 오늘 화면의 재미 탭에서 기존 타로·사주 짝 바로 다음에 요약과 링크를 둔다. 사주·타로 중 어느 한쪽의 오늘 표시 설정이라도 꺼져 있으면 종합운세 타일도 숨긴다. ‘나’ 프로필이나 당일 카드가 없으면 설정 또는 뽑기를 안내한다. 같은 날 여러 장 뽑기 기록만 있으면 상세에서 카드 한 장을 고르도록 안내한다.
- 타로 뽑기 영역의 일일 한 장과 완료 결과 아래에 사주 상세 링크를 넣었다. 링크에는 고정 프래그먼트만 사용하며, 도착 시 기존 종합운세를 펼치고 키보드 초점을 제목에 둔다.
- #477 HEAD `d60fbe2e58a5edd807d4a9a369641bc66fa9dfa5`는 시험용 파일로만 사용했다. 격리 작업 디렉터리에서 `git merge-file -p`로 두 버전의 `tarot.html`을 합성했다. 충돌은 없었고 #477의 일기 렌더·토글 영역은 그대로 유지됐다.

### 2차 검증 명령과 결과

- `npm run check`, `npm run check:docs`, `git diff --check` 통과.
- `node --test .github/wp0/combined-fortune.test.mjs` 단위 4건, `WP0_CHROMIUM=/usr/bin/chromium node --test .github/wp0/combined-fortune.browser.test.mjs` 1차 브라우저 회귀 4건 통과.
- `FORTUNE_TAROT_VARIANT=without-477 FORTUNE_TAROT_BASELINE="$baseline" WP0_CHROMIUM=/usr/bin/chromium node --test .github/wp0/combined-fortune-integration.browser.test.mjs` 6건 통과. 390px 라이트·다크, 타일 순서·숨김, 프로필·카드 부재와 카드 선택 안내, 키보드 초점 및 상세 이동, 기존 일일 카드·세 장 결과를 확인했다.
- `FORTUNE_TAROT_VARIANT=with-477 FORTUNE_TAROT_BASELINE="$baseline" WP0_CHROMIUM=/usr/bin/chromium node --test --test-name-pattern='타로 개별 결과' .github/wp0/combined-fortune-integration.browser.test.mjs` 2건 통과. `$baseline`에는 각각의 격리 디렉터리에 해당하는 링크 추가 전 타로 HTML을 지정했다. 두 버전 모두 기존 카드·일기 결과의 HTML이 기준과 일치했다. #477 적용본에서 기록 두 개를 키보드로 각각 펼치고 하나만 닫아도 다른 기록이 유지됐다.
- 저장소 전체 회귀는 PR의 `validate`에서 `.github/wp0` 기준 `npm test`로 확인한다. 실기기와 최초 오프라인 진입은 미실행이다. 기존 초안 PR에서 통합 검토가 남았다.
