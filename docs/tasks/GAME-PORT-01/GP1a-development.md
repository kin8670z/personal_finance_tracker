# GAME-PORT-01 · GP1a 개발 및 검수 기록

## 1. 기준 환경 및 충돌 점검
- **작업 브랜치**: `gemini/game-port-01-gp1a`
- **기준 `origin/dev` SHA**: `df89fe8e4e695a41bb8acfb3d8254e0a6027d4a5` (PR #491 반영, 필수 CI run `48729540912`)
- **참고 문서**: `origin/codex/game-port-01-gp1a:docs/tasks/GAME-PORT-01/GP1a.md` (읽기 전용 참고만 수행, 오래된 브랜치 미병합)
- **병렬 작업 충돌 여부**: 없음
  - WP-2 대상(`app.js`, `search.html`, `index.html`, `pwa.js`, `today.js`, 기존 회귀 파일) 미변경
  - DARK-01 대상(`theme.css`, 수정 후보 화면) 미변경
  - 공통 파일(`nav.html`, `sw.js`, 공통 저장/동기화, 기존 CI·배포 설정, 연재 파일) 미변경
  - 기존 WP-0의 루트 HTML 217개 고정 검사를 보존하기 위해 전용 하위 경로 `android-ports/`로 완전 격리

## 2. 구현 산출물 (신규 전용 파일만)
- `android-ports/data/catalog.schema.json`: 카탈로그 JSON 스키마 (`schemaVersion: "1.0.0"`, `emulation` 제외)
- `android-ports/data/catalog.json`: 공식 GitHub Releases 기준으로 확인한 8종 카탈로그
  - 정식 안드로이드 포팅(`official_port`): `SuperTuxKart`, `Mindustry`
  - 비공식 네이티브 포팅(`unofficial_native`): `OpenMW Android (sisah2)`
  - 엔진 재구현(`engine_reimpl`): `DevilutionX`, `VCMI`, `fheroes2`, `OpenRCT2`, `Unciv`
  - 근거 없는 한국어·게임패드·안드로이드 요구 버전 및 실기 미검증 RP6 호환성은 모두 `unknown`(`미확인`)으로 표기
- `android-ports/data/sources.json`: 수동 수집기 공식 허용 목록 (`api.github.com`, `github.com`, 9개 저장소 — 카탈로그 8개 + 신규 후보 발견용 `ja2-stracciatella/ja2-stracciatella` 1개)
- `android-ports/schema.mjs`: 카탈로그·항목 검증, 중복 검사, `github.com` 소유자/저장소명 대소문자 URL 정규화 모듈
- `android-ports/index.html`, `android-ports/styles.css`, `android-ports/app.js`: 독립 Android Port Hub UI (목록·상세 모달·한국어 검색·유형/한국어/게임패드/RP6/원본 데이터 필터·최근 업데이트순/이름순 정렬·로딩/빈 결과/오류 상태·다크/라이트 모드·키보드 접근성)
- `scripts/collect-android-ports.mjs`: 의존성 없는 Node.js 수동 실행형 `dry-run` 수집기 (공식 공개 GitHub Releases 조회, 403/429 제한 시 공개 피드 폴백 지원, 호스트 허용 목록·리다이렉트 차단·크기/시간/건수 제한, 신규/업데이트/무변화/재실행 동일성, 수동 검증 필드 보존)
- `tests/android-ports.test.mjs`, `tests/android-ports.browser.test.mjs`: GP1a 전용 단위·합성 수집·Playwright 브라우저 테스트

## 3. 검증 결과 (실제 수집 vs 합성 테스트 분리)
1. **정적·문서 검사**:
   - `npm run check`: 통과 (루트 HTML 218개 인라인 435블록 유지, Vercel Functions 12/12, JS 76개)
   - `npm run check:docs`: 통과 (기존 문서 58개 원문 줄·백틱 토큰 보존)
2. **단위 및 합성 수집 테스트** (`node --test tests/android-ports.test.mjs`):
   - **5/5 통과** — 스키마 검증, 일반 에뮬레이션(`emulation`)·비안전 URL·중복 거부, 신규 1 + 업데이트 1(수동 필드 보존) + 무변화 1 + 중복 소스 제거 + 재실행 100% 동일 결과, 비안드로이드 자산·프리릴리스 구분, 합성 429·503 부분 실패 처리, 비허용 호스트 리다이렉트 차단
3. **실제 공식 공개 GitHub Releases 라이브 수집** (`node scripts/collect-android-ports.mjs`):
   - 조회 경로: 공식 `api.github.com` REST API (`github_rest_api`, 무토큰 공개 조회, `dry-run`, `catalogMutated: false`)
   - 1차·2차 연속 실행 결과 완전 동일 (`LIVE RERUN IDENTICAL: true`)
   - 집계: `totalSources: 9, inspected: 9, newCandidates: 1 (ja2-stracciatella-android v0.22.1, ja2-stracciatella_0.22.1-git+11e9430_android.apk), updateCandidates: 0, unchanged: 8, failures: 0, rejected: 0, partialRun: false`
4. **전용 브라우저 테스트** (`tests/android-ports.browser.test.mjs`, Chromium 헤드리스):
   - **10/10 통과** — `320px`, `390px`, `768px`(Fold8 펼침 폭), `1280px` × 라이트·다크 모드 전체에서 일반 텍스트 명암비 4.5:1 이상(큰 텍스트 3:1 이상), 44px 이상 터치 영역, 가로 넘침 0px 확인
   - 한국어 검색, 전체 필터(유형·한국어·게임패드·RP6·원본 데이터), 이름순/최신순 정렬, 빈 결과, HTTP 503 오류 및 재시도, 키보드(`Enter`/`Escape` 및 포커스 복귀) 검증 및 스크린샷 육안 확인 완료
5. **미검증 항목 (환경 한계)**:
   - 실물 **RP6** 및 **Galaxy Z Fold8** 단말의 실제 구동·터치·게임패드 입력·접힘/펼침 전환은 원격 환경에서 미실행(미검증).

## 4. 후속 통합 단계 변경 계획 (이번 GP1a 범위 제외)
공통 파일 충돌을 피하기 위해 아래 통합 항목은 후속 승인 단계에서 별도 PR로 진행합니다.
1. **공통 메뉴·검색 연결**: `nav.html` / `pwa.js`(`NAV_GROUPS`, `NAV_KW`) / `search.html`에 `/android-ports/` 링크 등록
2. **PWA 캐시·버전 갱신**: `sw.js`(`SHELL`에 `android-ports/index.html`, `styles.css`, `app.js`, `data/catalog.json` 추가 및 `CACHE` 버전 상향), `pwa.js`(`VERSION`), `index.html`(`APP_VERSION`·릴리스 노트) 동시 갱신
3. **정기 수집 자동화(선택)**: 별도 승인 시 읽기 전용 워크플로에서 `scripts/collect-android-ports.mjs --out ...`을 실행해 후보 리포트만 아티팩트/검토용으로 생성(운영 카탈로그 자동 덮어쓰기 및 자동 배포 금지 유지)
4. **WP-0 회귀 확장(선택)**: 공통 메뉴 통합 시점에 WP-0 화면 목록 및 계약 반영 검토
