# 💽 데이터 저장 · 활동 기록 · 백업

> 기능별 상세 문서. 공통 규칙은 [../RULES.md](../RULES.md), 알려진 문제는 [../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).
> 이 파일의 항목은 2026-12-08 CLAUDE.md에서 **글자 그대로** 옮겼다. 새 기능을 추가·변경하면 이 파일에 항목을 추가하고 `npm run check:docs`로 확인한다.

- 💽 backup.html 저장 공간 `renderUsage`(localStorage 바이트 합 ÷ 5MB, TOP 5 `keyName`, navigator.storage.estimate) · 🔎 search.html 화면 바로가기 `renderJump`(메뉴 이름·NAV_KW·초성, 최대 8, 빈 칸이면 📌 pins + nav_recent) · 🗞️ news.html 📅 월간 `renderMonth`(`?m=YYYY-MM`, 1~3일엔 지난달 기본, 어록·순간·하루 한 장 썸네일 8·일기·지출·운동·콘텐츠, `@page A4` 인쇄).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 72번째 줄 (원문 그대로 옮김)</sub>

- 새로운 데이터 키를 만들면 연말 결산(recap.html)에 넣을 만한지 같이 보기. 전체 백업(backup.html)은 localStorage 전부 + `dd_voice`·`dd_growth`·`dd_photoday`·`dd_drawing`·`dd_closet`·`dd_dressup`·`dd_capsule`·`dd_outgrow`·`dd_layout`·`dd_bucket`·`dd_tickets`·`dd_paint`·`dd_museum`·`dd_songs`·`deundeun_webtoon_db`(웹툰 컷, blob→dataURL)를 담음 (동기화 키·캐시 제외) — 새 IndexedDB를 쓰면 백업에도 추가.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 83번째 줄 (원문 그대로 옮김)</sub>

- 아이 목소리 녹음은 IndexedDB `dd_voice` + `voice_index_v1`, 성장 사진은 `dd_growth` + `growth_index_v1`, 하루 한 장은 `dd_photoday`(id=날짜, 't'+날짜=썸네일) + `photoday_index_v1` (argon_ 아님 → 동기화 X, 기기에만). 그림 살아 움직이기는 `dd_drawing`(id=오린 그림 png, 'o'+id=원본) + `drawing_index_v1`.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 84번째 줄 (원문 그대로 옮김)</sub>

- 앱 활동(`activity.js` `DDActivity`): 저장된 기록의 id·createdAt(=Date.now())으로 언제 기록했는지 모음 → 든든이 키우기·든든이가 본 나·오늘 카드에서 씀. 키→종류(돈·건강·아이·공부) 표는 `CATS`, 새 기록 키를 만들면 여기 넣기.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 85번째 줄 (원문 그대로 옮김)</sub>
