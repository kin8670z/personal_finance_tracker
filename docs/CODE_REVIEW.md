# 코드 리뷰

> 작성: Claude Opus · 작업 ID는 [TASKS.md](TASKS.md) 기준 · 최신 항목을 **맨 위**에 추가한다.

## T-20261208-02 · 커밋 ed046f4 (codex/v16-screens, 이미 main 반영) · 2026-12-08
- 리뷰 범위: `npm run audit` 첫 전체 실행에서 나온 결과 (화면 217개 × 라이트/다크)
- 직접 실행한 검증: `npm run check` 통과 · `npm run audit` 실행(이 환경은 Tailwind CDN이 막혀 넘침·대비는 미실행, JS 오류 검사만 유효)
- 🔴 차단: `recipes.html` 두 번째 인라인 `<script>` 115줄 근처 템플릿 문자열 문법 오류 → 페이지 로드 시 `SyntaxError: Unexpected token ')'`, 스크립트 블록 전체가 실행되지 않음(운영 반영 상태). 재현: 로컬 서버로 recipes.html 열고 콘솔 확인, 또는 인라인 스크립트를 떼어 `node --check`.
  - 고치는 방향: 115줄 `${x.have ? `…` : …}` 중첩 템플릿의 괄호·백틱 짝 맞추기. `npm run check`가 HTML 안 인라인 스크립트는 검사하지 않아 못 잡았음 → check-project.mjs에 인라인 스크립트 `node --check` 추가 제안(별도 작업).
- 결론: 수정 필요 → 사용자 승인(2026-12-08) 후 v16.0.1로 수정 — 템플릿 닫는 `` ` : ''} `` 추가, `npm run check`에 HTML 인라인 스크립트 문법 검사(434블록) 추가. 수정 전 파일로 새 검사가 오류를 잡는 것 확인, 냉장고 탭(재료 있음 분기)까지 브라우저로 확인.

## [작업 ID] PR #번호 · 리뷰 날짜
- 리뷰 범위(커밋·파일):
- 직접 실행한 검증: (npm run check / check:docs / audit / 수동 확인 — 실행한 것만)
- 🔴 차단 (머지 불가):
- 🟠 필수 수정:
- 🟡 권장:
- KNOWN_ISSUES 체크: K1 darkBtn·메뉴 / K2 IME / alert 금지 / 다크 모드 / 버전 3곳·캐시 / 묶음 7개 / 키 동기화·백업 / 수정·삭제 / 함수 12개 / 저작권·개인정보·건강 문구
- 결론: 머지 가능 / 수정 후 머지 / 재작업
