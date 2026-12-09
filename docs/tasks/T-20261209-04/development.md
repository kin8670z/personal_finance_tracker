# T-20261209-04 타로 일기 상세 개발·검증

- 작업 브랜치 `codex/t-20261209-04-tarot-inline`, PR 대상 `dev`.
- 시작점 `dfcb6d81244be5ef9a18e6d704c3f13549d2b5e8`은 최신 `dev` `e61d4d4cf7b41ccf763c1cb6ff35c1ed57f69887`에 이 작업의 인계 문서만 추가한 커밋이다. 시작 전 제목과 브랜치명으로 중복 PR이 없음을 확인했다. [기준 dev CI](https://github.com/kin8670z/personal_finance_tracker/actions/runs/48227015411)
- 각 행 아래에 카드, 정·역방향, 해석, 메모를 표시한다. 펼침 상태는 기록 ID로 관리하며, 토글할 때 누른 버튼과 다른 행의 상태를 유지한다. 날짜를 이동하면 접히고 메모를 고쳐도 같은 날짜의 열린 기록은 그대로 표시한다.
- `tarot.html`은 기존 서비스 워커 캐시 목록에 있다. 배포 단계에서 캐시 버전 정책을 적용한다.

## 검증 환경

Playwright와 시스템 Chromium에서 로컬 서버를 사용했다. 날짜를 2026-12-09로 고정하고 이틀에 걸친 합성 기록 세 건을 시드했다. 새 브라우저 컨텍스트에서 외부 네트워크 요청을 차단했다.

## 검증 결과

- Chromium 360px·390px 라이트/다크 네 조합 통과. 기본 접힘, 두 건 동시 펼침, 한 건만 접힘, 행 배경과 화살표, 가로 넘침 여부.
- 클릭, Enter, Space, 토글 후 포커스 유지, 강제 스크롤 여부. 접근성 트리에서 상세 내용, `aria-expanded`와 고유한 `aria-controls` 연결 확인.
- 일·월 이동 후 접힘, 메모 저장 후 두 건 펼침 유지, 기록 날짜 수정 후 접힘, 두 번 눌러 삭제한 뒤 다른 기록 펼침 유지.
- 카드 사전 분류 전환과 카드 상세 표시, 오늘의 한 장 섞기·선택·결과 표시 및 합성 저장.
- `npm run check`, `npm run check:docs`, `git diff --check` 통과.
- 전체 회귀 실행 명령은 `WP0_CHROMIUM=/usr/bin/chromium npm --prefix .github/wp0 test`. GitHub 필수 검사 `static-checks`와 `wp0-regression`의 결과는 초안 PR의 Checks에서 확인한다.
- 실제 모바일 기기와 화면 낭독기 음성 출력은 미실행. 별도 `npm run audit`는 미실행.
