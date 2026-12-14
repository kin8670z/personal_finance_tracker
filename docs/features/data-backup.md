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

## 동기화 안전 패치 (P0, Safe Track 후보)

- 업데이트된 클라이언트는 모든 동기화 POST에 `protocol: 2`를 붙인다. 이전 버전의 POST는 pull을 포함해 426으로 중단한다. 구 앱에서 받아오기만 허용해도 아직 전송하지 않은 기기 기록을 구 코드가 덮어쓸 수 있기 때문이다. GET의 연결 확인과 암호화 메타데이터 조회는 그대로다. 강제 저장 필드는 새 프로토콜에서도 허용하지 않는다.
- push와 서버 이전 버전 복원은 관찰한 `baseRev`와 하나의 고유 `mutationId`를 요구한다. Redis Lua가 계정과 현재 리비전을 확인하고, 최신본·바로 전 버전·최근 요청 확인 기록을 한 번에 기록한다. 뒤늦은 요청은 409 응답이며 자동으로 최신본을 덮어쓰지 않는다. 응답을 잃은 경우 고유 ID와 암호문을 그대로 재전송하면 같은 확인 결과를 받을 수 있다. 최근 64건을 벗어난 오래된 쓰기는 리비전이 맞지 않아 재승인되지 않는다. 복원 응답은 메타데이터만 반환하므로 업데이트된 클라이언트가 다시 받아오되 기기의 충돌·미저장 편집을 먼저 보호한다. 삭제 역시 관찰한 서버 리비전이 지금도 일치할 때만 실행한다.
- 기존 Redis의 auth·meta·blob·prev 키 이름과 암호문 형식은 유지한다. 새 요청 확인용 키는 기존 계정마다 필요한 시점에 만든다. 저장본이 없거나 손상된 경우 빈 데이터로 대체하지 않고 중단한다. 운영 반영 전 기존 클라이언트가 따라올 수 있는 갱신·복구 절차를 검증한다.
- 되돌릴 때 화면만 이전 버전으로 복귀할 수 있지만 서버의 v2 검사와 구 앱 동기화 차단은 유지해야 한다. 이전 서버까지 전체 되돌리면 강제 저장이 살아난다. 배포 별칭이나 이전 배포 URL이 같은 동기화 저장소에 구 API로 접근할 수 없는지도 운영 승인 전에 확인한다.

### 검진 보호 기록 백업 (v16.0.13 격리 검증 후보)

- 기기 전용 자료를 명시적으로 선택한 전체 백업 파일에 검진 보호 레코드가 들어간다(기본 미포함). 안전하게 보관하고 외부에 공유하지 않는다. 검진 복원은 별도 확인 단계에서 없는 기록만 추가한다. 기존 레코드나 삭제 이력을 덮어쓰지 않으며, 파일의 공유 설정은 적용하지 않는다. 다른 화면은 기존 복원 경로를 유지한다.
