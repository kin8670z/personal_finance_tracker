# AI 협업 프로세스 · 브랜치 · 배포

> 2026-12-08 사용자 결정: **운영 배포(main 머지)는 사용자 승인제.** 예외는 예약 콘텐츠 작업(연재·월간 브리핑·트렌드 코리아)뿐.

## 1. 역할

| 담당 | 역할 |
|---|---|
| 사용자 | 개발 착수와 릴리스 범위 승인 |
| Dots | 작업 ID 발급, 작업 목록·로드맵·진행 관리 |
| ChatGPT | 요구사항 및 작업 계획 작성, 일일 보고 작성 |
| Codex | 현황 분석과 개발 계획, 구현·검증, 리뷰 반영, 완료·릴리스 |
| Gemini Antigravity | 독립 설계 검토 |
| Claude Opus | 독립 코드 리뷰와 승인된 품질 개선, 기존 예약 콘텐츠 작업 |

## 2. 작업 순서와 기록 위치

Dots는 [작업 목록](TASKS.md)에서 비어 있는 `T-YYYYMMDD-NN`을 하나 발급한다. 산출물은 `docs/tasks/{TASK_ID}/`에 저장하고, 작업 목록에는 상태와 `task.md` 링크를 적는다. 기존 공용 기획·계획·검토·검증 문서는 과거 기록을 찾는 데 사용한다.

| 단계 | 작업 폴더의 산출물 |
|---|---|
| [00 · 작업 등록](prompts/00-task-registration.md) | `task.md` |
| [01 · 작업 계획](prompts/01-planning.md) | `planning.md` |
| [02 · 현황 및 영향 분석](prompts/02-analysis.md) | `analysis.md` |
| [03 · 설계 검토](prompts/03-design-review.md) | `design-review.md` |
| [04 · 개발](prompts/04-development.md) | `development.md` |
| [05 · 코드 리뷰](prompts/05-code-review.md) | `code-review.md` |
| [06 · 리뷰 반영 및 개선](prompts/06-improvement.md) | `improvement.md` |
| [07 · 완료 보고](prompts/07-completion.md) | `completion.md` |
| [08 · 릴리스 준비 및 실행](prompts/08-release.md) | `release.md` |
| [09 · 빠른 수정](prompts/09-quick-fix.md) | `quick-fix.md` |
| [10 · 일일 진행 보고](prompts/10-daily-report.md) | `daily-report-YYYY-MM-DD.md` |

- 설계 검토의 필수 조건을 해결하고 사용자가 개발을 승인하면 구현을 시작한다. 코드 리뷰가 재검토를 요구하면 수정 후 리뷰로 돌아간다.
- 빠른 수정은 작업 등록에서 시작해 필요한 리뷰를 거쳐 완료 보고로 넘긴다. 일일 보고는 필요한 날짜의 작업 기록을 모아 작성한다.
- 커밋과 푸시는 사용자 요청에 포함된 범위에서 진행한다. `dev` PR은 GitHub 검사를 통과해야 한다. `main` 병합에는 자동 Vercel 운영 배포를 포함해 승인을 확인한다.
- 운영 릴리스는 머지 커밋을 사용하고 Vercel 성공 상태를 확인한다. 기능 릴리스의 변경 이력은 [CHANGELOG.md](CHANGELOG.md)와 앱 업데이트 노트에 남긴다.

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

