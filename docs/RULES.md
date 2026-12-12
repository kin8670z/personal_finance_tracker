# 공통 개발 규칙 (모든 AI 공통)

> 모든 AI는 작업 전에 이 문서와 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)를 읽는다. 협업 순서·배포는 [WORKFLOW.md](WORKFLOW.md), 프로젝트 구조는 [PROJECT.md](PROJECT.md), 기능별 상세는 [features/](features/INDEX.md).
> 2026-12-08 이전 규칙의 원문은 [archive/CLAUDE_2026-12-08.md](archive/CLAUDE_2026-12-08.md)에 그대로 남아 있다.

## 1. 기본 원칙
- 루트 [AGENTS.md](../AGENTS.md)의 '공통 작업 원칙'을 따른다 (승인 없이 소스 수정·라이브러리 추가·main 병합·운영 배포 금지, 다른 AI 작업 임의 삭제 금지).
- 이미 있는 화면·데이터와 겹치는지 먼저 본다. 겹치면 새 화면보다 기존 화면에 이어 붙인다 (기존 데이터 키를 다시 만들지 않는다).
- 사용자 대상 문구·보고는 한국어. 사용자가 직접 요청한 결정은 문서에 `(사용자 요청 YYYY-MM-DD)`로 남긴다 — 결정 근거라서 지우지 않는다.

## 2. 화면(HTML) 만들 때 꼭 지킬 것 (원문)
- **🌙 화면을 추가·수정하면 항상 다크 모드로도 확인** (사용자 요청 2026-12-04): 라이트만 보고 끝내지 않기. Playwright 390px에서 `argon_dark_mode=true`로 열어 스크린샷을 직접 보고(테두리·버튼·입력창이 밝게 튀는지, 글자가 안 보이는지), 대비 2.6 미만·JS 오류도 같이 체크. 묶음(HUBS) 화면이면 같은 묶음 탭 몇 개도 다크로. 새 색 클래스는 theme.css 보정 확인.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 18번째 줄 (원문 그대로)</sub>

- **기록하는 기능이 있으면 수정도 꼭 같이** (사용자 요청 2026-11-30): 새 페이지·새 기록 항목마다 추가·삭제만이 아니라 ✏️ 수정(내용·날짜·종류·사진 바꾸기/빼기 등 입력한 것 전부)까지 만든다. 공통 창 `editSheet({ title, fields, onSave, onDelete })`(pwa.js)를 쓰면 간단 — 항목 옆 '수정' → 창에서 고치고 저장.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 19번째 줄 (원문 그대로)</sub>

- 새 화면 스크립트 안에 ☰ 메뉴 함수 `openSideNav`·`toggleDark`를 꼭 넣는다(pwa.js에 없음). — 출처: [features/releases.md](features/releases.md) v15.1 줄
- `alert()`·`confirm()`·`prompt()` 금지 — 확인은 '두 번 누르기'(`sure()`), 알림은 토스트, 입력은 `editSheet` 또는 화면 안 모달.
- localStorage 읽기·쓰기는 `try/catch`로 감싼다.
- 작은 버튼은 `span role=button`(전역 `button` 16px 규칙 때문), 인라인 onclick 함수 이름이 요소 속성(`title` 등)과 겹치지 않게. — 출처: [features/games-fun.md](features/games-fun.md) 게임방 줄
- **검색·입력창이 있는 화면은 `oninput`에서 입력창이 들어 있는 DOM을 innerHTML로 다시 그리지 않는다**(안드로이드 한글 IME가 깨짐) — 입력창은 두고 결과 영역만 바꾼다. 자세히 → [KNOWN_ISSUES.md#k2](KNOWN_ISSUES.md#k2)
- **화면 스크립트가 처음 실행될 때는 `#sideNav`·`#darkBtn`이 아직 없다**(메뉴는 `nav.html`을 나중에 불러옴) → `(document.getElementById('darkBtn') || {}).textContent = …`, 메뉴 링크를 읽는 코드는 `dd:sidenav-ready` 뒤에. 자세히 → [KNOWN_ISSUES.md#k1](KNOWN_ISSUES.md#k1)
- 메뉴 아이콘 이모지는 기존 메뉴와 겹치지 않게(먼저 grep). 묶음(HUBS) 하나는 3~7개 탭.
- 인라인 `onclick="x='..'"`로 전역 변수를 바꿀 때, 요소 속성과 이름이 겹치면(`dir`·`title`·`lang`·`hidden`·`id` 등) 요소 쪽이 바뀐다. 함수로 감싸서 바꾸기.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 82번째 줄 (원문 그대로)</sub>

- Tailwind `dark:` 클래스를 쓰는 화면(index·weather)은 CDN 뒤에 `tailwind.config = { darkMode: 'class' }` — 안 하면 폰 설정 따라감.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 75번째 줄 (원문 그대로)</sub>

- 다크 모드 보정: `theme.css` (연한 배경·색 글자 → 다크 톤). 새 색 클래스를 쓰면 여기도 확인.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 77번째 줄 (원문 그대로)</sub>

- 🌗 화면 테마(2026-12-11, DNDN-UI-AUDIT-01 2단계): 새 화면 `<head>`에는 theme-color 메타 바로 뒤에 기존 화면과 같은 `<script data-dd-theme-boot>…</script>` 한 줄을 그대로 복사해 넣는다(CSS·CDN보다 먼저). `toggleDark()`는 이제 '색이 바뀌었을 때 다시 그리기' 역할(공통 메뉴 `DDTheme`이 색이 실제로 바뀔 때만 부름) — 차트·캔버스가 있으면 그 안에서 다시 그린다. 화면에 따로 테마 버튼을 두지 않는다(공통 메뉴 아래 🌗 화면 테마). 다크 확인은 `argon_dark_mode=true` 또는 `dd_theme_mode_v1=dark`. 자세히 → [features/menu-nav.md](features/menu-nav.md)


- UI 수정은 기존 타이틀·이동 화살표·아이콘·카드·폰트·여백·테마를 우선 재사용한다. 정보 표현은 콘텐츠에 맞춰 카드, 그리드, 리스트, 캘린더 등을 선택한다. 모바일 320px·390px 각각 라이트·다크에서 실제 렌더링을 나란히 보고, 이동·펼침·잘림과 가로 스크롤을 확인한다.

### 공통 디자인 규격 및 파일럿 적용 범위

- 기본 컨테이너는 한 곳에서 외곽 여백을 관리한다. 일반 최대 너비 768px, 바깥 좌우 12px(좁은 화면) / 24px(768px 이상), 상단 12/20px, 하단 24px와 safe area. 4·8·12·16·24·32px 간격 토큰. 본문 컨테이너에서 바깥 여백을 중복 적용하지 않는다.
- 기본 카드 내부 16px, 카드 간격 12px, 반경 16px. 조밀한 카드 예외는 내부 12px·간격 8px·반경 12px. 제목 22px/1.3, 섹션 18px/1.35, 본문 16px/1.5, 보조 13px/1.45, 입력 최소 16px. 텍스트 확대/줄바꿈과 읽기 순서를 보존한다.
- 공통 헤더 행은 56px 이상, 내부 세로 12px/가로 16px를 기준으로 한다. 탭은 선택·키보드 포커스를 보이고 필요하면 탭 영역에 한하여 가로 스크롤을 제공한다. 기본 조작 영역 44px, 주요 버튼 높이 48px, 버튼 반경 12px, 조작 간격 8px, 아이콘 20px(작은 보조 16px). 밀도 예외와 읽기 흐름의 인라인 링크는 WCAG의 예외와 실제 조작성을 별도 확인한다.
- 일반 텍스트 명암비 4.5:1 이상, 큰 글자와 필요한 비텍스트 3:1 이상을 기준으로 한다. 공통 전경/표면의 기존 테마 값과 포커스를 유지하며 전역 유틸리티를 덮어쓰지 않는다.
- 예외는 영역 단위로 지정한다. 독서(640–720px), 표·차트(필요 시 960px), 직조/캔버스·게임, 편집기 툴바 및 가상 키보드에 필요한 폭·높이를 허용한다. 예외를 늘릴 때 적용 화면·사유·안전 영역·가로 스크롤·조작/테마 검증을 PR에 남긴다.
- 1차 적용 범위: 직조, 살아온 날, 이번 주 나, 공복 타이머, 눈·목 휴식. 파일럿 opt-in 스타일은 지정 화면에만 적용한다. 다른 기존 화면의 일괄 확장은 별도 결정. 모든 작업 AI는 같은 규격을 읽고 명시된 예외 외 임의 토큰 사용을 피한다.
- 변경 증거는 폭 320/390/768/884px, 라이트/다크, 주요 실사용 조작, 텍스트 확대·안전 여백 및 실제 기기/미검증을 구분한다. 새 감사 결과는 보고용이며 기존 필수 CI나 통과 정책을 대체하지 않는다.

## 3. 데이터·저장 규칙
- 기기 간 동기화할 기록은 `argon_*` 키. **기기마다 달라야 하는 값(화면 보정값·마지막 위치·이 기기 전용 비밀 정보)은 `argon_`을 붙이지 않는다** (예: `toolkit_cal_v1`, `memoradio_last_v1`, `codes_local_v1`, `lablog_local_v1`). 동기화 제외 규칙은 `sync.js`.
- 새 키를 만들면: `activity.js` `CATS`/`SKIP`, 날짜가 있으면 `timemachine.html` `build()`·`week.js`, 백업(`backup.html`), 연말 결산(`recap.html`) 포함 여부를 같이 정한다. 자세히 → [features/data-backup.md](features/data-backup.md)
- 사진 같은 큰 데이터는 IndexedDB `dd_*` + 백업에 추가. 기존 키의 모양을 바꿀 땐 옛 데이터를 읽어 옮기는 코드(마이그레이션)를 같이 둔다.

## 4. 버전·배포·서버 제약 (원문)
- 버전: index.html `APP_VERSION`·제목·릴리즈 노트, `pwa.js` `VERSION`, `sw.js` 캐시 이름을 같이 올린다.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 78번째 줄 (원문 그대로)</sub>

- Fast Track이라고 버전·캐시 갱신 규칙을 건너뛰지 않는다. 화면 변경의 안전한 갱신 범위가 검증돼 사용자가 별도 예외를 승인하기 전까지 공통 파일 변경이 필요한 작업은 자동 운영 배포에서 제외한다.

- 비밀값(Upstash, 서울 지하철·열린데이터, STDICT_KEY, MFDS_KEY, FOODSAFETY_KEY, DATA_GO_KR_KEY, TMDB_KEY 등)은 Vercel 환경변수에만. 코드·응답에 노출 금지.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 79번째 줄 (원문 그대로)</sub>

- Vercel Hobby는 하루 배포 100회(미리보기 포함) — 작은 수정은 모아서 push.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 80번째 줄 (원문 그대로)</sub>

- Vercel Hobby는 **함수(api/ 파일) 12개까지** — 넘으면 배포 실패. 새 API는 `lib/`에 두고 기존 함수가 넘겨주기 (예: `api/food.js?svc=medical` → `lib/medical.js`, `api/games.js?svc=anime` → `lib/anime.js` AniList, `svc=tmdb` → `lib/tmdb.js` 국내 OTT, `api/lotto.js?svc=720` → `lib/pension.js` 연금복권). TMDB를 쓰는 화면엔 TMDB·JustWatch 출처 문구 필수(신청서 약속).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 81번째 줄 (원문 그대로)</sub>

- 정적 문법 검사: `npm run check` (JS 문법·Vercel 함수 12개). 문서 누락 검사: `npm run check:docs`.

## 5. 검증 (원문 + 2026-12-08 도구)
- 전체 점검: `/tmp/audit.py` 방식(로컬 Tailwind 빌드 + Playwright로 모든 화면 390px·다크 모드에서 JS 오류·가로 넘침·글자 대비 2.6 미만 찾기) — 큰 작업 뒤에 한 번씩.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 76번째 줄 (원문 그대로)</sub>

- ⚠️ 2026-12-08 갱신: 위 `/tmp/audit.py`는 Claude 작업 환경에만 있던 도구였다. 같은 검사를 누구나 돌릴 수 있게 **`scripts/audit-pages.mjs`**(`npm run audit` — Playwright 필요)로 옮겼다. 사용법은 파일 맨 위 주석.
- `npm run check`는 2026-12-08부터 HTML 안 인라인 `<script>` 문법도 검사한다(recipes.html 사고 — [KNOWN_ISSUES](KNOWN_ISSUES.md)).
- 실행하지 않은 테스트를 '통과'로 보고하지 않는다. 브라우저로 직접 열어 본 것과 정적 검사만 한 것을 구분해서 쓴다.

## 6. 콘텐츠·안전 규칙 (여러 기능 문서에서 모음)
- 저작권: 남의 노래 가사·책·기사 문장을 옮기지 않는다. 공략·뉴스는 제목·링크만, 출처 문구 필수. 보드게임·만화·게임은 이름·그림을 쓰지 않고 규칙만 참고. 연재·밈·브리핑은 직접 쓴 글로.
- 개인정보: 공개 파일(`trend-brief.js` 등)에 사용자 이름·회사·주소를 쓰지 않는다. 서류는 기록만, 내용·사진은 저장하지 않는다(주민번호).
- 건강·마음: 진단·판정처럼 보이는 문구·색(정상/이상, 빨강/초록) 금지, 참고 범위·전문의 상담 문구, 해열제 ml 계산 같은 투약 계산 금지, 상담 번호는 109·1577-0199·119. 공복 등은 '실패' 표시 금지.
- 돈: 투자·대출·특정 종목 권유 금지, '재미용' 화면(주식 차트 놀이·운세·로또)은 그렇다고 밝힌다.
- 비하·혐오 커뮤니티에서 나온 말, 욕설·조롱은 넣지 않는다.

## 7. 새 화면 추가 체크리스트 (통합본)
README의 '새 페이지 연결 체크리스트'를 바탕으로 예전 CLAUDE.md 곳곳의 규칙을 합쳤다.
1. 최근 화면을 복사해 시작(공통 head·theme.css·pwa.js(defer)·sync.js·`<div id="sharedNav">`·header 구조 유지).
2. `nav.html`에 링크 1줄, `pwa.js` `HUBS`(정해진 묶음 **끝에만**, 묶음 id 변경 금지)·`NAV_KW`.
3. `sw.js` `SHELL` 추가 + `CACHE` 번호 +1.
4. 저장 키: 3장 규칙대로(`activity.js`, timemachine, week, backup, recap).
5. 오늘 화면 카드 여부 결정 → [features/today.md](features/today.md) 원칙대로(있으면 `TILE_CAT`·`renderAll`).
6. 추가·✏️ 수정·삭제, 다크 모드, IME, darkBtn, alert 금지 확인.
7. 버전 3곳(index.html·pwa.js·sw.js) + index.html 업데이트 노트.
8. 기능 문서(`docs/features/*.md`)에 한 줄 추가 + `npm run check` + `npm run check:docs` + `npm run audit`(가능하면).
