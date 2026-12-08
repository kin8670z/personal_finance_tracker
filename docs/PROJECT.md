# 든든 프로젝트 개요

개인용 PWA. 정적 HTML 페이지 + Vercel 함수(`api/`), 데이터는 기기 localStorage (`argon_*` 키는 기기 간 동기화됨).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 3번째 줄 (원문 그대로)</sub>

- 한 가족이 쓰는 개인용 앱. 저장소는 공개라서 사용자 실명·회사·주소 같은 개인 정보는 파일에 새로 쓰지 않는다.
- 운영 주소: `https://personalfinancetracker-topaz.vercel.app/` · 저장소: `kin8670z/personal_finance_tracker` · 주 사용 기기: 안드로이드 폰(PWA 설치).
- 화면 수: 200개 넘음(2026-12-08 기준 HTML 218개, nav.html 포함). 정확한 수는 🎊 `hall200.html`이 자동으로 센다.

## 구조 (자세히는 [README.md](../README.md))
- 루트 `*.html` 화면 · `*.js` 공통/화면 스크립트 · `theme.css` · `nav.html`(공통 사이드 메뉴) · `sw.js`(서비스 워커) · `manifest`.
- `api/`(Vercel 함수, **12개 한도**) + `lib/`(함수가 넘겨받는 서버 로직, 예: `api/games.js?svc=news` → `lib/news.js`).
- `vendor/`(외부 라이브러리 사본: astronomy·qrcode 등), `serial/`(웹툰 그림), `icons/`.
- 빌드 도구 없음. 일부 화면은 필요할 때 CDN에서 불러옴(Tailwind CDN, Leaflet, three.js, Tesseract.js).
- 검사: `npm run check`(JS 문법·함수 수), `npm run check:docs`(문서 누락), `npm run audit`(브라우저 점검, Playwright 필요). GitHub Actions `validate.yml`이 dev·main PR에서 check를 돌림.

## 서버·외부 서비스 (비밀값은 Vercel 환경변수에만)
- Upstash Redis: 기기 간 동기화(`sync.js`, `argon_*` 키 암호화), 연재 투표(`lib/poll.js`), 웹툰 컷 목록.
- Vercel Blob: 웹툰 컷 이미지. Vercel cron: `/api/push?op=cron`(아침 알림).
- 외부 API(서버 경유): 지하철·열린데이터·표준국어대사전·식약처·공공데이터·TMDB·AniList·구글 뉴스 RSS·로또/연금복권. Open-Meteo는 화면에서 바로.
- 환경변수 이름 예: Upstash, `STDICT_KEY`, `MFDS_KEY`, `FOODSAFETY_KEY`, `DATA_GO_KR_KEY`, `TMDB_KEY`, `WEBTOON_TOKEN` (값은 절대 문서·코드에 쓰지 않음).

## 데이터
- localStorage: 기록은 `argon_*_vN`(동기화), 기기별 값은 접두어 없이. IndexedDB `dd_*`: 사진·녹음 같은 큰 것(기기에만, 백업 파일에 포함).
- 앱 활동 집계 `activity.js`(`DDActivity`)가 든든이·스트릭·RPG·요일 컨셉 등에 쓰인다 → 새 기록 키는 여기 등록.
- 자세히 → [features/data-backup.md](features/data-backup.md), 규칙 → [RULES.md](RULES.md) 3장.

## 예약 작업 (Claude, 저장소 밖에서 실행)
- 연재 15개: 월 office·revenge / 화 sf·esper / 수 school·pingpong / 목 fantasy·hero / 금 court·joseon / 토 면객·murim·gamble / 일 tower·history (각 07시대 KST).
- 매달 1일 07:19 월간 트렌드 브리핑(+요즘 밈 2~4개), 매년 12/1 07:41 트렌드 코리아 새 판.
- 규칙 원문은 [CLAUDE.md](../CLAUDE.md). 예약 작업 설정(프롬프트)은 Claude 쪽에 있어서 저장소에서 볼 수 없다 — 바꿀 땐 사용자에게 요청.

## 문서 지도
| 문서 | 내용 |
|---|---|
| [AGENTS.md](../AGENTS.md) | 모든 AI 공통 시작점 + Codex 역할 |
| [CLAUDE.md](../CLAUDE.md) · [GEMINI.md](../GEMINI.md) | AI별 역할 |
| [RULES.md](RULES.md) · [KNOWN_ISSUES.md](KNOWN_ISSUES.md) · [WORKFLOW.md](WORKFLOW.md) | 공통 규칙 · 사고 기록 · 협업/배포 |
| [features/](features/INDEX.md) | 기능별 상세 (화면 → 문서 찾아보기) |
| SPEC · DEV_PLAN · DESIGN_REVIEW · CODE_REVIEW · TEST_REPORT · TASKS · ROADMAP · CHANGELOG | 역할별 작업 기록 |
| [archive/CLAUDE_2026-12-08.md](archive/CLAUDE_2026-12-08.md) | 재구성 전 CLAUDE.md 원문 (수정 금지) |
