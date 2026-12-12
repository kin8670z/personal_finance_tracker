# 🧭 사이드 메뉴 · 묶음(HUBS) · 메뉴 검색

> 기능별 상세 문서. 공통 규칙은 [../RULES.md](../RULES.md), 알려진 문제는 [../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).
> 이 파일의 항목은 2026-12-08 CLAUDE.md에서 **글자 그대로** 옮겼다. 새 기능을 추가·변경하면 이 파일에 항목을 추가하고 `npm run check:docs`로 확인한다.

> ⚠️ 2026-12-08 갱신 메모: `window.DDNav`는 지금 `{ HUBS, HUB_OF, NAV_KW, NAV_GROUPS, HIDDEN_SCREENS, NAV_ALIAS }`. 메뉴 링크는 각 HTML이 아니라 `nav.html` 한 곳에 넣는다(예전 원문의 '모든 HTML에 링크 일괄 삽입'은 더 이상 하지 않음).

- 사이드 메뉴 맨 위 ⭐ 자주 쓰는 것 = 📌 고정(`argon_nav_v1.pins`, 동기화) + 방문 점수(`nav_count_v1`, 기기별·하루 3%씩 줄어듦) 합쳐 6개. 👁 숨긴 메뉴(`argon_nav_v1.hidden`)는 맨 아래 🙈 그룹.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 20번째 줄 (원문 그대로 옮김)</sub>

- 🧭 메뉴 재편 v15.0 (사용자 요청 2026-12-07, 제미나이 안 검토 후 — 묶음 id는 그대로 두고 쪼개기만 해서 📌·방문 점수가 이어짐): 하루 기록(4)+🔄 review 돌아보기(weekly·wrapped·recap·timemachine) · 👶 kidrec 성장·앨범 / 💭 kidtalk 말·타임캡슐 / 🩺 kidcare 어린이집·건강(+sos) / 🎈 kidlife 책·생활습관 / 🧸 kidplay 아이 놀이(kidmode·piano·songs·paint·drawing·storybook) / 🪁 kidgame 가족 놀이(bingo·treasure·mystery·countries·origami) · stocks → save · lotto → fortune(운세·복권) · 📡 brief 오늘 브리핑(weather·headlines·trend·sky) · 🔔 house 기한·알림(parcel·gift·warranty·renew·supplies) / 🧰 homerec 집·차 기록(trash·stash·parking·car·docs) · wrapped는 friday에서 review로. 연재(serial)는 단독 유지. insight는 report 탭(NAV_ALIAS) 그대로. 묶음은 3~7탭 안쪽으로. `window.DDNav = { HUBS, HUB_OF, NAV_KW }`(search.html 화면 바로가기가 씀). 묶음 id를 없애거나 바꾸면 `toHub`에 옛 id → 새 id 이관을 넣기.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 64번째 줄 (원문 그대로 옮김)</sub>

- 사이드 메뉴 (사용자 요청 2026-12-04 '메뉴 다이어트', 113줄 → 30줄): `pwa.js` `HUBS`=[id, 아이콘, 이름, [화면들]] 묶음은 메뉴에 한 줄(키 `hub:id`, 첫 화면으로 감)·들어가면 맨 위에 같은 모양의 묶음 머리 `#hubHead`(☰ + 묶음 아이콘·이름 + 탭 줄, `hubTabs`, 글씨는 메뉴 링크에서 가져옴 — 사용자 요청 2026-12-04: 탭을 옮겨도 위쪽이 들쑥날쑥하지 않게). 그 화면 원래 `<header>`는 `.hub-sub`가 되어 ☰·h1을 숨기고 부제·버튼만 남김(남는 게 없으면 카드째 숨김, MutationObserver로 나중에 채워지면 다시 보임) — 새 화면도 header 구조만 지키면 저절로 맞춰짐. 아이 모드 잠금 땐 #hubHead 숨김. 다크 모드 색은 pwa.js가 넣는 `#hubHeadCss`(hh-btn·hh-title·hh-tab·hh-on — index처럼 theme.css 보정이 안 먹는 화면도 맞게), 고른 탭은 가운데로 스크롤(Tailwind 늦게 입혀져도 몇 번 다시 맞춤), 묶인 화면 링크는 숨기지만 메뉴 검색엔 '🩺 아이 돌봄' 표시와 함께 나옴. `NAV_GROUPS`(매일·아이·돈·생활·취미·재미·여행·공부)는 `hub:xxx`나 화면 파일을 담음 — **새 화면은 어울리는 HUBS 묶음에 넣기**(아무 데도 없으면 "✨ 더보기"). 방문 점수·📌·👁·최근 본 메뉴는 묶음 단위(`HUB_OF`로 옛 화면 키도 묶음으로 바꿔 셈), 묶음별 마지막 화면 `hub_last_v1`. 메뉴 아래 '🗺️ 전체 메뉴 한눈에 보기'(`openMenuMap`) = NAV_GROUPS → HUBS → 화면 칩 전체 지도(여기서 찾기 필터, 지금 화면 강조) — HUBS·NAV_GROUPS에서 자동으로 만들어짐. 메뉴 검색용 관련 단어는 `NAV_KW`에 같이 넣기.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 73번째 줄 (원문 그대로 옮김)</sub>

- ⚠️ 공통 사이드 메뉴는 `nav.html`을 pwa.js가 fetch로 넣음(`#sharedNav`, 늦게 옴 — 3.5초 넘으면 포기하고 셸 메뉴) → **화면 스크립트가 처음 실행될 땐 `#sideNav`·`#darkBtn`이 아직 없다.** `darkBtn`은 `(document.getElementById('darkBtn') || {}).textContent = …`로 쓰기(이것 때문에 v15.10에서 오늘 화면 `renderStart()`가 안 돌아 빈 화면이던 버그, v15.10.1에서 고침). 메뉴 링크를 읽는 코드는 `dd:sidenav-ready` 이벤트(또는 `window.DD_NAV_READY`) 뒤에. sw.js는 네트워크 먼저지만 3.5초 넘으면 저장본을 먼저 줌.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 74번째 줄 (원문 그대로 옮김)</sub>

- 메뉴의 단일 마크업 원본은 루트 `nav.html`이다. 사이드 메뉴가 있는 페이지에는 `<div id="sharedNav"></div>`만 두고, 공통 `pwa.js`가 메뉴 셸을 만든 뒤 `nav.html`을 불러 채운다.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 101번째 줄 (원문 그대로 옮김)</sub>

- `pwa.js`는 메뉴를 채운 다음 현재 페이지 표시, 묶음·검색·자주 쓰는 메뉴·설치/버전 버튼을 초기화한다. 새 메뉴 페이지를 추가할 때는 `nav.html`에 링크를 한 번 추가하고 `HUBS`, `NAV_GROUPS`, `NAV_KW` 연결을 확인한다.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 102번째 줄 (원문 그대로 옮김)</sub>

- 새 메뉴 항목은 `<a class="nav-item">` 형태와 `./페이지.html` 링크를 유지한다. 오프라인 메뉴를 위해 `nav.html`은 `sw.js`의 `SHELL`에 포함하고 캐시 버전을 올린다.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 103번째 줄 (원문 그대로 옮김)</sub>

- `japanese.html`, `serial-webtoon.html`은 사이드 메뉴를 사용하지 않는 예외 페이지다.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 104번째 줄 (원문 그대로 옮김)</sub>

## WP-1 공통 메뉴 초기화와 대체 탐색

- 공통 셸은 스타일 CDN과 별개로 닫힌 상태에서 시작한다. 페이지에 이미 있는 열기·닫기 함수가 우선이며, 닫기 함수가 없는 화면은 공통 닫기와 ESC를 사용한다.
- 메뉴 응답이 늦어도 셸에서 오늘·가계부로 이동할 수 있다. 정상 메뉴로 교체할 때 열림 상태를 유지한다. 요청 실패, 잘못된 응답, 메뉴 구성 중 예외가 발생하면 본문이 가려지지 않는 닫힌 셸로 복구한다.
- WP-1 대상 8개 화면은 공통 스크립트가 로드되지 않아도 본문 위의 오늘·가계부 링크가 남는다. 가계부 공통 메뉴의 테마 버튼은 가계부의 기존 테마 전환 함수를 사용한다.

- 🌗 화면 테마 (DNDN-UI-AUDIT-01 2단계, 2026-12-11): 공통 왼쪽 메뉴 맨 아래 `#ddTheme` = 🖥️ 시스템·☀️ 라이트·🌙 다크 라디오 묶음(방향키·Home/End·터치) + `#darkBtn`(지금 색 반대로 바로 바꾸기, 고른 값은 직접 선택으로 저장) + 지금 실제 색과 선택 출처 문구. `pwa.js` `DDTheme`(`set`·`toggle`·`apply`·`mount`·`state`)가 만들며 `nav.html`을 못 불러온 셸 메뉴에도 붙는다(웹툰 편집기처럼 공통 메뉴가 없는 화면엔 만들지 않음). 저장 = 기기별 `dd_theme_mode_v1`(`system`|`light`|`dark`, `argon_`이 아니라 동기화 X). 값이 없거나 손상이면 옛 `argon_dark_mode` `'true'`/`'false'`를 직접 고른 값으로, 그것도 없으면 OS 설정. 고를 때 옛 키도 같이 맞춤(라이트 `'false'`·다크 `'true'`·시스템은 지움 → 롤백한 옛 버전은 라이트). 첫 그림 전 적용은 각 화면 `<head>` 맨 앞(theme-color 바로 뒤, CSS·CDN보다 먼저) `<script data-dd-theme-boot>`가 같은 규칙으로 `html.dark`·`color-scheme`·`theme-color`(`#f1f5f9`↔`#0f172a`, 다른 색 화면은 그대로)를 맞춘다. 실제 색이 바뀔 때만 그 화면의 `toggleDark()`(차트·캔버스 다시 그리기)를 한 번 부르고(그 안의 옛 키 쓰기는 막음) `dd:themechange` 이벤트를 보낸다 — 가계부는 이 이벤트로 메뉴 글자·`render()`. 다른 탭(`storage`)·OS 변경(`matchMedia`)·bfcache 복귀·화면 다시 보임에 따라감. 저장이 막히면 이 화면에서만 적용하고 문구로 알림. 검사: `node --test tests/theme.browser.test.mjs`(.github/wp0 의존성 사용).
