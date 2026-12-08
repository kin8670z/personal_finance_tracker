# AI 협업 프로세스 · 브랜치 · 배포

> 2026-12-08 사용자 결정: **운영 배포(main 머지)는 사용자 승인제.** 예외는 예약 콘텐츠 작업(연재·월간 브리핑·트렌드 코리아)뿐.

## 1. 역할
| 누구 | 역할 | 남기는 문서 |
|---|---|---|
| 사용자 | 최종 의사결정 (개발 착수·운영 배포 승인) | — |
| Dots | 프로젝트 총괄 PM — 작업 ID 발급·우선순위·진행 관리 | [TASKS.md](TASKS.md), [ROADMAP.md](ROADMAP.md) |
| ChatGPT | 서비스 기획·요구사항 정의 | [SPEC.md](SPEC.md) |
| Codex | 메인 개발·테스트 ([AGENTS.md](../AGENTS.md) Codex 전용 역할) | [DEV_PLAN.md](DEV_PLAN.md), [TEST_REPORT.md](TEST_REPORT.md), 기능 문서 갱신 |
| Gemini Antigravity | 기술 설계 검증 ([GEMINI.md](../GEMINI.md)) | [DESIGN_REVIEW.md](DESIGN_REVIEW.md) |
| Claude Opus | 코드 리뷰·품질 개선 ([CLAUDE.md](../CLAUDE.md)) + 예약 콘텐츠 작업 | [CODE_REVIEW.md](CODE_REVIEW.md) |

## 2. 기본 흐름 (작업 ID 하나 기준)
1. **요청** → Dots가 작업 ID(`T-YYYYMMDD-NN`)를 만들어 TASKS.md에 등록.
2. **기획** → ChatGPT가 SPEC.md에 요구사항 작성 (기존 화면·데이터와 겹치는지 표시).
3. **개발 계획** → Codex가 영향 범위·수정 파일·데이터 키·묶음 배치를 DEV_PLAN.md에.
4. **설계 검증** → Gemini가 DESIGN_REVIEW.md에 승인 가능 / 조건부 승인 / 재설계 필요.
5. **사용자 승인** (개발 착수).
6. **구현·테스트** → Codex가 `codex/<작업ID>-<짧은이름>` 브랜치에서 구현, TEST_REPORT.md(실제로 돌린 것만).
7. **코드 리뷰** → Claude가 PR 변경분을 리뷰해 CODE_REVIEW.md에 차단/필수/권장.
8. **반영** → Codex가 필수 항목 반영(필요하면 Claude가 승인받은 범위만 `claude/review-<작업ID>`에서 수정).
9. **dev 머지** → PR → `dev` (GitHub Actions `npm run check` 통과 필수).
10. **운영 배포 승인** → 사용자가 승인하면 `dev` → `main` PR(merge commit) → Vercel 상태 success 확인 → CHANGELOG.md·index.html 업데이트 노트.

## 3. 브랜치 이름
| 브랜치 | 누가 | Vercel 자동 배포 |
|---|---|---|
| `codex/*` | Codex 개발 | 끔 (2026-12-08 `vercel.json`) |
| `claude/review-*` | Claude 리뷰 수정 | 끔 (`claude/*`) |
| `claude/serial-ep*`, `claude/brief-YYYY-MM`, `claude/trend-ed-YYYY` | 예약 콘텐츠 작업 | 끔, main에 바로 머지(예외) |
| `gemini/*`, `feature/*` | 필요할 때 | 끔 |
| `dev` | 통합 | 끔 |
| `main` | 운영 | **켜짐 = 운영 배포** |

## 4. 공통 git 규칙
- 새 작업 브랜치는 최신 `dev`에서 따고, **시작 전에 `origin/main`을 dev에 먼저 합친다**(예약 작업이 main에 바로 올라가기 때문 — [KNOWN_ISSUES.md K9](KNOWN_ISSUES.md)).
- 다른 AI가 작업 중인 브랜치·변경을 지우거나 덮어쓰지 않는다. 같은 파일을 동시에 고칠 땐 TASKS.md에 표시.
- 하루 배포 100회 한도 — 한 요청 안의 여러 수정은 모아서 한 번에.

## 5. 예약 콘텐츠 작업 (자동 배포 예외 — 사용자 결정 2026-12-08 유지)
- 연재 15개(요일별)·월간 트렌드 브리핑(+밈)·트렌드 코리아 새 판. Claude 예약 작업이 실행하고, 정해진 콘텐츠 파일만 바꿔 main에 바로 머지한다. dev→main 머지는 하지 않는다.
- **규칙 원문의 기준 위치는 [CLAUDE.md](../CLAUDE.md) '🚀 배포 흐름'과 '예약 작업이 읽는 원문' 절이다.** 예약 작업 프롬프트가 CLAUDE.md의 그 줄들을 직접 읽고 고치므로 그 줄들은 CLAUDE.md에서 옮기지 않는다.

## 6. 2026-12-08 이전 배포 규칙 (기록용 — 지금은 위 승인제가 우선)
## 🚀 배포 흐름 (사용자 요청 2026-12-03: 기본은 자동 배포, "배포하지 마"라고 할 때만 멈춤)
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 89번째 줄 (원문 그대로)</sub>

- 작업 브랜치 `claude/*` → PR → **`dev`에 머지** (vercel.json `git.deploymentEnabled`로 `dev`·`claude/*`는 자동 배포 안 됨).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 90번째 줄 (원문 그대로)</sub>

- 대화 중 작업은 dev 머지 후 **묻지 않고 바로** `dev` → `main` PR(merge commit)로 운영 배포 (`main` 머지 = 운영 배포 1회). 사용자가 "배포하지 마"·"배포는 나중에"라고 하면 그 작업은 dev에만 두고, 배포해 달라고 할 때 같이 내보냄.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 91번째 줄 (원문 그대로)</sub>

- 하루 배포 100회 제한이 있으니 한 번의 요청 안에서 여러 수정은 모아서 한 번에 배포.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 92번째 줄 (원문 그대로)</sub>

- 새 작업 브랜치는 항상 최신 `dev`에서 따기.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 97번째 줄 (원문 그대로)</sub>

