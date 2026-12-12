# 프로젝트 공통 개발 규칙

> 든든(personal_finance_tracker) — 한 가족이 쓰는 개인용 PWA. **모든 AI(Codex·Claude·Gemini 등)의 공통 시작점.** 이 파일은 짧게 유지하고(Codex가 기본 약 32KB까지만 읽음) 상세는 `docs/`에 둔다.

## 프로젝트 환경
- HTML, CSS, JavaScript 기반 PWA
- 정적 멀티페이지 PWA + Vercel Functions(`api/` 12개 한도·`lib/`) + Upstash 동기화 — 새 서버 기능은 최소화 (2026-12-08 정정: 예전 문구 "백엔드 없음"은 사실과 달라 고침)
- Vercel 배포
- 기존 프로젝트 구조 및 코딩 스타일 유지

## 공통 작업 원칙
- 작업 전 Git 상태와 현재 브랜치를 확인한다.
- 관련 기획서와 개발 문서를 확인한다.
- 기존 기능의 안정성을 최우선으로 한다.
- 승인 없이 소스를 수정하지 않는다. 단, [Fast Track 시범 범위](docs/WORKFLOW.md#21-fast-track--safe-track-시범)에서 구체적인 수정 요청은 착수 승인으로 본다.
- 승인 없이 외부 라이브러리를 추가하지 않는다.
- 일반 작업의 커밋, 푸시, main 병합, 운영 배포는 사용자가 승인한 범위에서 진행한다.
- 다른 AI가 작업 중인 변경사항을 임의로 삭제하지 않는다.

## Codex 전용 역할
Codex는 프로젝트의 메인 개발자다.

### 분석 단계
- 기존 소스 구조 분석
- 수정 대상 파일 확인
- 영향 범위 분석
- 개발 계획 작성
- Safe Track 또는 승인 범위가 불명확하면 사용자 승인 대기

### 개발 단계
- 기능별 브랜치 사용
- 승인된 요구사항 구현
- Safe Track의 설계 검토 결과 확인. Fast Track은 필요한 경우만 독립 검토한다.
- 모바일 화면 및 PWA 동작 검증
- Service Worker 캐시 영향 확인

### 검증 단계
- 정상 및 예외 상황 테스트
- 기존 기능 회귀 테스트
- 리뷰를 실시한 경우 결과 검증 및 반영

### 완료 보고
1. 작업 ID
2. 작업 브랜치
3. 변경 파일
4. 구현 내용
5. 테스트 결과
6. 미해결 문제
7. 다음 작업

실행하지 않은 테스트를 성공으로 보고하지 않는다.
모든 결과는 한국어로 작성한다.

## 📚 작업 전 꼭 읽을 문서 (순서대로)
1. [docs/RULES.md](docs/RULES.md) — 공통 개발 규칙 (화면 규칙·데이터 키·버전·안전 규칙·새 화면 체크리스트)
2. [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) — 실제로 났던 사고와 그 뒤 규칙 (darkBtn·한글 입력·카드사·캐시 …)
3. [docs/WORKFLOW.md](docs/WORKFLOW.md) — 역할·작업 흐름·브랜치·배포 승인
4. [docs/PROJECT.md](docs/PROJECT.md) — 구조·서버·데이터·예약 작업
5. 고칠 기능의 문서 — [docs/features/INDEX.md](docs/features/INDEX.md)에서 화면 이름으로 찾기
- 재구성 전 원문(2026-12-08 CLAUDE.md)은 [docs/archive/CLAUDE_2026-12-08.md](docs/archive/CLAUDE_2026-12-08.md)에 그대로 있다(수정 금지).

## 🤝 AI 역할 (자세히 → docs/WORKFLOW.md)
- 사용자: 최종 의사결정 · Dots: 총괄 PM(TASKS·ROADMAP) · ChatGPT: 기획(SPEC) · **Codex: 메인 개발·테스트(이 파일 아래 'Codex 전용 역할')** · Gemini Antigravity: 설계 검증([GEMINI.md](GEMINI.md)) · Claude Opus: 코드 리뷰·품질 개선 + 예약 콘텐츠 작업([CLAUDE.md](CLAUDE.md)).
- 기본 승인 흐름(Safe Track): 요청 → SPEC → DEV_PLAN → DESIGN_REVIEW → **사용자 승인** → 구현·TEST_REPORT → CODE_REVIEW → 반영 → dev 머지 → **사용자 배포 승인** → main.

## 🚀 배포 규칙 요약 (2026-12-08 사용자 결정)
- 운영 배포는 **사용자 승인제**. 사전 승인된 Fast Track 시범 대상만 [배포 조건](docs/WORKFLOW.md#21-fast-track--safe-track-시범)에 따라 단일 운영 PR을 사용할 수 있다.
- 예약 콘텐츠는 기존 개별 승인·보류를 따른다. 과거 Claude 연재 자동 배포 예외는 재활성화하지 않는다.
- 브랜치: Codex `codex/*`, Claude 리뷰 수정 `claude/review-*` (둘 다 Vercel 자동 배포 꺼 둠). 별도 승인 없이 `main`과 `dev`를 동기화하지 않는다.
- 검사: `npm run check` (필수) · `npm run check:docs` 및 GitHub 필수 전체 회귀 · `npm run audit` (화면을 바꿨으면 권장, Playwright 필요).

## ✍️ Codex 추가 규칙 (2026-12-08)
- 기능을 추가·변경하면 해당 `docs/features/*.md`에 항목을 추가/갱신하고, 필요하면 `docs/features/INDEX.md`에 화면을 넣는다. (예전엔 CLAUDE.md에 적었지만 이제 기능 문서가 기준)
- Safe Track은 [작업 등록 프롬프트](docs/prompts/00-task-registration.md)에서 시작하고 기존 작업 기록을 사용한다. Fast Track 시범은 기존 PR에 요약만 남긴다.
- Claude 리뷰(신규 작업의 `code-review.md` 또는 기존 `docs/CODE_REVIEW.md`)의 🔴 차단·🟠 필수 항목은 반영하거나, 반영하지 않는 이유를 남긴다.

UI 작업은 [공통 디자인 규격 및 파일럿 적용 범위](docs/RULES.md#공통-디자인-규격-및-파일럿-적용-범위)를 단일 기준으로 사용합니다.
