# DNDN-UI-AUDIT-01 2단계 — 공통 테마 통합 (개발 기록)

- 작업 브랜치: `claude/dndn-ui-audit-02-theme` · 기준: dev `b28076b784a74f9c6a59017b7cbd1c50e26e67d5`(#500 병합, 착수 전 브랜치·SHA 일치 확인)
- 담당: Claude(개발) · 검증: Dots · 대상: dev 초안 PR까지 (dev/main 병합·배포 없음)
- 보존: #499 가족 카드(myage)·#500 수정 창 대비(pwa.js `editSheet`)·GP1a(android-ports)·WP-2 범위 코드 미변경. WP-0(`.github/wp0`)·기대 실패 목록·CI 설정 미변경.

## 1. 동작
| 저장 상태 | 결과 |
|---|---|
| `dd_theme_mode_v1` = `system`/`light`/`dark` | 그 값 (system은 OS 설정을 바로 따라감) |
| 새 키 없음·손상 + 옛 `argon_dark_mode` `'true'`/`'false'` | 사용자가 직접 고른 다크/라이트로 읽음 (읽기만으로 새 키를 쓰지 않음) |
| 둘 다 없음·손상 | 시스템(OS) |
| 저장소 읽기 불가 | 시스템, 고르면 이 화면에서만 적용(문구로 알림) |

- 고르면 새 키 + 옛 키를 같이 맞춤(라이트 `'false'`·다크 `'true'`·시스템은 옛 키 삭제) → 옛 버전 화면·롤백에서도 라이트/다크 선택 유지, 시스템은 옛 기본(라이트).
- `dd_` 이름이라 `sync.js`(argon_만 수집) 동기화 대상 아님. 옛 키는 원래 `sync.js` SKIP. ⚠️ `backup.html` 전체 백업은 원래부터 NOSAVE 목록 외 모든 키를 담는다 → 새 키도 옛 키처럼 백업 파일에 들어감(기존 WP-0 기대 실패 RT-05.export 'device-default-export'와 같은 문제, 이번 범위에서 백업 스키마는 바꾸지 않음).
- 공통 메뉴 아래 `#ddTheme`: 시스템·라이트·다크 라디오(방향키·Home/End·Space/Enter·터치 40px), `#darkBtn` 빠른 바꾸기, "지금 다크 화면 · 기기(시스템) 설정을 따라요 / 직접 고른 테마예요" 문구(선택과 실제 색 구분). 셸 메뉴(nav.html 실패)에도 붙음. 웹툰 편집기는 공통 메뉴가 없어 머리 스크립트만.
- 첫 그림: 216개 화면 `<head>`의 theme-color 메타 바로 뒤(모든 CSS·스크립트보다 먼저) 같은 `<script data-dd-theme-boot>`가 `html.dark`·`color-scheme`·`data-theme-mode`·theme-color(`#f1f5f9`인 화면만 `#0f172a`로)를 맞춤. 가계부(index.html)는 원래 body 끝에서 늦게 적용했는데 이제 다른 화면과 같이 머리에서.
- 다시 그리기: 색이 실제로 바뀔 때만 화면의 기존 `toggleDark()`를 한 번 부름(차트·캔버스·습관 잔디·언어 통계·주식 차트 등 기존 동작 그대로, 그 안의 옛 키 쓰기는 그 순간만 막음) + `dd:themechange`. 색이 같으면 부르지 않음 → 주식 화면 차트 다시 받기 같은 요청 없음.
- 따라가기: 다른 탭 `storage`(옛 버전 탭이 옛 키만 바꿔도 받아들임), OS `matchMedia` change, bfcache `pageshow`, 화면 다시 보임.

## 2. 바뀐 파일
- `pwa.js`: `DDTheme` 모듈 추가, 메뉴 초기화 끝의 darkBtn 글자 줄 → `DDTheme.mount()`. (메뉴·editSheet·HUBS 등 다른 코드 미변경)
- `nav.html`: `#darkBtn` onclick만 — `DDTheme`이 있으면 그것, 없으면(옛 pwa.js와 섞임) 예전처럼 화면 `toggleDark`. 새 pwa.js가 이 자리에 `#ddTheme`을 넣음.
- HTML 216개(215개 기존 머리 한 줄 + 가계부): 옛 머리 한 줄 삭제, 새 머리 스크립트 추가. `japanese.html`(english.html로 바로 넘기는 별칭)·`nav.html`(조각) 제외.
- 8개 화면 개별 토글: fasting·lablog·myage·pose·posture·talkcard·toolkit 머리 ◐ 버튼 삭제(공통 메뉴 + 묶음 머리 ☰로 대체 접근 확인), roadtrip은 버튼이 원래 없음. 8개 모두 `toggleDark()` 함수는 다시 그리기·혼합 버전 대비로 남김.
- `index.html`(가계부): `initDarkMode`·`toggleDarkMode`만 — 머리 메뉴 '🌙 다크 모드 켜기'는 **남김**(예외: WP-0 RT-09 `themeFromMenu`가 `#darkModeMenuText` 글자를 확인하고 `screen`이 `toggleDarkMode()`를 부름 → 지우면 WP-0 필수 검사 실패, WP-0 변경 금지). 대신 직접 고른 값으로 `DDTheme.set`을 거치고, 메뉴·다른 탭·OS로 색이 바뀌면 `dd:themechange`로 글자·`render()`.
- `tests/theme.browser.test.mjs`(신규, CI 미연결 — CI 정책 변경 없음), `docs/features/menu-nav.md`·`docs/RULES.md` 한 줄씩, 이 문서.
- 바꾸지 않음: `sw.js`(새 정적 자원 없음 → SHELL·CACHE 그대로, #495 무관), `theme.css`, `sync.js`, `backup.html`, `app.js`(어느 화면도 불러오지 않는 옛 파일 — 옛 키 코드가 남아 있으나 실행되지 않음), `.github/**`, `package*.json`, 버전 3곳(최근 dev PR #494·#499·#500처럼 릴리스 때 올림 — 운영 배포 전 확인 필요).

## 3. 검증 (2026-12-11, 이 컨테이너 Chromium 151 headless — 실제 기기 아님)
| 항목 | 결과 |
|---|---|
| `npm run check` · `npm run check:docs` | 통과 |
| WP-0 전체(`.github/wp0` `npm test`) 작업 전 b28076b vs 작업 후 | 동일: RT pass 476·expected 40·fail 0·missing 0, AUX pass 447·expected 9·fail 0 (RT-09 446/446 포함) |
| `node --test tests/theme.browser.test.mjs` | 12/12 통과 (아래) |
| 작업 전·후 217화면 비교(로컬 Tailwind 빌드, 옛 키로 라이트/다크 강제): 페이지 오류·가로 넘침·글자 대비<2.6·입력칸 대비<3 | 390·320·768px(OS 라이트) + 390px(OS 다크) 각 434/434 동일 — 나빠진 곳 0 |

테마 테스트 내용: 정적 머리 스크립트 216개 위치·동일성 / 저장 값 10종(없음·시스템·라이트·다크·옛 true·옛 false·새 키 손상·손상+옛 키·옛 키 손상·새 키 우선) × OS 라이트·다크 × 오늘·위시·포즈·가계부(색·color-scheme·theme-color·라디오·문구·저장소 안 바뀜) / 클릭·키보드(방향키·Home·End·Space)·터치, 시스템 변경 따라감·직접 선택은 안 따라감, 다른 화면·다시 열기 / 320·390·768 라이트·다크 넘침·터치 40px·대비 4.5 / Tailwind CDN을 붙잡은 상태에서 첫 프레임 다크(작업 전 화면은 같은 검사 실패 확인) / 점심 룰렛·습관·주식: 색이 같으면 `toggleDark` 0회·API 0건, 바뀌면 1회, 옛 키 안 흔들림 / 웹툰 편집기 메뉴 안 만듦 / 두 탭 따라감 + 작업 전 버전 탭의 옛 토글 받아들임 + 롤백(다크·라이트·시스템 → 옛 화면 다크·라이트·라이트) / 저장소 차단(작업 전보다 오류 많지 않음, 테마 코드 오류 0)·쓰기만 실패 / nav.html 503·잘못된 마크업·옛 nav.html·옛 pwa.js / 옛 HTML + 새 pwa.js / 서비스 워커 온라인 후 오프라인 다른 화면 열기·바꾸기.

## 4. 미검증·남은 것
- 실제 Galaxy Fold8(접힘·펼침)·iOS Safari·안드로이드 설치 앱(standalone)에서의 상태바 theme-color·첫 그림은 **미실행**(이 환경에 기기 없음). Chromium headless 결과만.
- 실제 Tailwind CDN(cdn.tailwindcss.com)은 이 환경 네트워크에서 막혀 있어 로컬 빌드 CSS로 대신함 → `npm run audit`(CDN 필요)은 **미실행**.
- 운영 서비스 워커 갱신(기존 사용자 기기 캐시) 실측 미실행 — 로컬 서비스 워커 온라인→오프라인만 확인.
- 비용: 외부 유료 서비스·권한 추가 없음.
