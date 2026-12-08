# 알려진 문제 · 사고 기록 · 웹앱 한계

> 실제로 일어났던 문제와 그 뒤에 생긴 규칙. 코드 리뷰(Claude)는 이 목록을 체크리스트로 쓴다. 새 사고가 나면 맨 아래에 같은 형식으로 추가한다.

<a id="k1"></a>
## K1. 메뉴가 늦게 와서 화면이 덜 그려짐 (v15.10 → v15.10.1)
- 증상: 앱을 열면 오늘 화면이 비거나 일부만 나옴. 거의 모든 화면에서 시작 오류.
- 원인: 사이드 메뉴를 `nav.html`에서 나중에 불러오게 바꾼 뒤, 화면 스크립트가 시작하자마자 `document.getElementById('darkBtn').textContent`를 바꾸려다 null 오류 → 그 뒤 코드(`renderStart()` 등) 미실행.
- 해결·규칙: `(document.getElementById('darkBtn') || {}).textContent = …`. 메뉴 링크를 읽는 코드는 `dd:sidenav-ready` 이벤트(또는 `window.DD_NAV_READY`) 뒤에(검색·백업·든든이가 본 나·200호 기념관). `nav.html` 요청은 3.5초 넘으면 포기하고 셸 메뉴로 진행.
- 원문: `docs/archive/CLAUDE_2026-12-08.md` 74번째 줄 → [features/menu-nav.md](features/menu-nav.md)

<a id="k2"></a>
## K2. 검색창에 한글이 끊겨 입력됨 (v15.7.1)
- 원인: 글자마다 입력창까지 innerHTML로 다시 그림 → 안드로이드 IME 조합이 끊김. (😎 요즘 밈, 📑 독서 문장 검색)
- 규칙: 입력창은 그대로 두고 결과 영역만 바꾼다. 원문: 68번째 줄 → [features/games-fun.md](features/games-fun.md)

## K3. 인라인 onclick이 요소 속성을 건드림
- `onclick="x='..'"`에서 `dir`·`title`·`lang`·`hidden`·`id` 같은 이름은 요소 쪽이 바뀌고, `title()` 함수는 버튼의 title 속성을 집는다 → 함수로 감싸고 `goTitle()`처럼 이름을 바꾼다. 원문: 22·82번째 줄.

## K4. 가계부 수입에 카드사(신한카드)가 저장됨 (v15.9.1)
- 원인: 수입을 고르면 카드사 칸이 숨겨지기만 하고 기본값이 남아 저장. 규칙: 수입은 cardCompany `'-'`. 원문: 71번째 줄 → [features/money.md](features/money.md)

## K5. 안드로이드에서 소리가 튐
- 소리를 한꺼번에 만들면 튐 → 큐에 넣고 조금씩 앞당겨 만드는 방식(노래방 `pump()`), `latencyHint:'playback'`. 원문: 26번째 줄 → [features/kids-family.md](features/kids-family.md)

## K6. 웹앱 한계 (고칠 수 없음 — 화면에 안내)
- 화면이 꺼지거나 다른 앱을 쓰면 타이머·위치 기록이 멈추거나 알림이 늦다(산책 지도, 눈 휴식 타이머, 공복 타이머) → Wake Lock + `Date.now()` 기준 계산 + 안내 문구. 원문: 45번째 줄, v16 줄(107).
- 아이폰 기울기 센서는 버튼으로 권한 요청이 필요(공구함 수평계).

## K7. Tailwind `dark:`가 폰 설정을 따라감
- 원문: 75번째 줄 → [RULES.md](RULES.md)

## K8. Vercel 한도
- 함수(api/ 파일) 12개, 하루 배포 100회(미리보기 포함). 원문: 80·81번째 줄.
- 2026-12-08: `codex/*` 브랜치는 push마다 미리보기 배포가 돌아 한도를 썼다 → `vercel.json` `git.deploymentEnabled`에 `codex/*`·`gemini/*`·`feature/*` 추가(자동 배포 끔).

## K9. main에 먼저 올라간 작업과 충돌
- 예약 작업(연재·브리핑)과 다른 AI가 main에 바로 올린 작업 때문에 dev→main PR이 충돌한 적이 있다(v15.8/v15.9 버전 번호 겹침). 규칙: **작업 시작 전 `origin/main`을 dev에 먼저 합친다**, 버전 번호는 머지 직전에 다시 확인.

## K10. 서비스 워커·캐시
- HTML·JS는 네트워크 먼저, 3.5초 넘으면 저장본을 먼저 보여 준다(v15.10.1). 새 파일은 `SHELL`에 넣고 `CACHE` 번호를 올리지 않으면 오프라인·업데이트가 꼬인다. `nav.html`은 꼭 `SHELL`에.

## K11. 기기별 값을 동기화하면 안 되는 것
- 화면 크기에 따라 다른 값(자 보정), 마지막으로 본 위치, 집 보안 정보, 건강 수치(기본) → `argon_` 없이 기기 키로. → [RULES.md 3장](RULES.md)

## K12. 생성 때 다른 화면 코드를 복사한 화면
- 🖨️ 하루 영수증(`dayreceipt.html`)은 타임머신 `build()`를 만들 때 그대로 복사했다 → 타임머신 `build()`를 바꾸면 영수증도 다시 맞춰야 한다. 원문: 69번째 줄 → [features/games-fun.md](features/games-fun.md)

## K13. 새 IndexedDB를 백업에서 빼먹음
- 새 `dd_*` 저장소는 `backup.html` 내보내기·복원 둘 다에 넣어야 한다. 원문: 83번째 줄 → [features/data-backup.md](features/data-backup.md)

## K14. HTML 인라인 스크립트 문법 오류가 운영까지 나감 (2026-12-08)
- 증상: v16.0 `recipes.html` 목록 템플릿에서 `${x.have ? `…` : ''}`의 닫는 부분이 빠져 `SyntaxError: Unexpected token ')'` → 레시피 화면 스크립트 전체가 안 돎.
- 원인: `npm run check`가 `.js` 파일만 검사하고 HTML 안 `<script>`는 안 봤음.
- 규칙: `npm run check`가 이제 인라인 스크립트도 검사한다(v16.0.1). 중첩 템플릿 문자열은 한 줄에 몰지 말고 작은 함수로 나눈다.

