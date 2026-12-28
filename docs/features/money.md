# 💰 돈 · 가계부 · 자산

> 기능별 상세 문서. 공통 규칙은 [../RULES.md](../RULES.md), 알려진 문제는 [../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).
> 이 파일의 항목은 2026-12-08 CLAUDE.md에서 **글자 그대로** 옮겼다. 새 기능을 추가·변경하면 이 파일에 항목을 추가하고 `npm run check:docs`로 확인한다.

- 💰 가계 도움 4종 (사용자 요청 2026-12-02, 메뉴 자산관리 그룹): 🛒 장바구니 물가 `prices.html`(`argon_prices_v1`: items{id,name,unit g|ml|개|매|롤|팩|봉} · recs{item,price,qty,store,d,note} — 단가 g·ml=100당/나머지 1개당, 가게별 최저·지난달 대비 %) · 🎯 포인트 지갑 `points.html`(`argon_points_v1.items`: kind card|mile|local|gift|member|etc, bal·unit·rate(1당 원, 마일 기본 15 대략)·exp·expAmt) · 🏦 예적금 만기 `savings.html`(`argon_savings_v1.items`: type save(매달)|dep(한 번에), start·months·amt·rate·tax(15.4/9.5/1.4/0) — 단리 계산, done·got·next=받은 기록) · 👶 육아 지원금 `benefits.html`(`argon_benefits_v1`: items{status todo|applied|getting|end, kid, amt, freq month|once|year|voucher, pay 매달 n일, to, link} · recs{item,d,amt} — 금액은 사용자가 적은 값만, 제도 설명·금액은 안 적고 복지로·정부24·아이사랑 링크). 카드 실적은 가계부(index.html) 안에 이미 있음. 아침 알림에 예적금 만기·포인트 소멸 줄, 연말 결산 '잘한 것들'에 예적금 이자·받은 지원금.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 32번째 줄 (원문 그대로 옮김)</sub>

- 🧹 중복 정리 (사용자 요청 2026-12-02): 💡 소비 인사이트(insight.html)는 📊 소비 리포트(report.html)와 위쪽 탭으로 묶음 — 메뉴엔 report만(`NAV_ALIAS`, 복권 탭과 같은 방식). (2026-12-04 메뉴 정리: 🪞 이번 주 나(weekly.html)는 탭 묶음에서 빼서 '매일'의 따로 있는 화면, 🗞️ 우리 집 주간 신문(news.html)·🏅 시상식·🙋 퀴즈쇼는 HUBS 'home'(우리 집), '뉴스' 묶음은 없애고 📰 오늘의 뉴스·🌌 오늘 밤 하늘은 '생활'의 따로 있는 화면 — 옛 'hub:news' 고정·방문 점수는 headlines로 옮겨 셈) 인사이트 '매달 나가는 돈'의 구독에 없는 곳 → `subs.html?add=이름&amt=금액`(구독 화면이 폼 미리 채움). 가 본 곳(visited)이 맛집·장소의 '놀러 갈 곳·여행지'를 지역 글자로 시·도 추측해 가져오기(visit.pl=장소id, `skipPlaces`). 예적금(savings) 항목 `acct` = 내 자산 예금·적금 계좌 id(잔액은 자산, 만기는 예적금 — 자산 화면 계좌 줄에 '🏦 만기 D-n'). 차 소모품은 차계부(car)만 — 교체 주기(supplies)엔 차 프리셋 없음·차 같은 이름엔 차계부 안내. D-Day 화면에 일정·예약·진료 30일 안 읽기 전용(`renderSched`). 점심 룰렛 '이걸로 먹을게요' → 식단표에 점심 칸이 켜져 있으면 오늘 점심에도 적음. 만료·갱신 화면에 기프티콘·포인트·무료체험·보증·예적금 30일 안 모아 보기(`renderOthers`, 읽기만). 한줄 일기 날짜 옆에 그날 기분 이모지·📷 하루 한 장. 메뉴 아이콘은 서로 안 겹치게(새 화면 만들 때 이미 쓰는 이모지인지 확인).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 33번째 줄 (원문 그대로 옮김)</sub>

- 🎟️ 복권 = `lotto.html`(로또) + `pension.html`(연금복권) 두 파일을 위쪽 탭으로 오감. 메뉴엔 lotto.html 하나만 (pwa.js `NAV_ALIAS`로 방문 점수도 합침).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 63번째 줄 (원문 그대로 옮김)</sub>

- 📒 가계부 수입엔 카드사 없음 (사용자 요청 2026-12-07): 수입은 카드사 칸이 숨겨져도 값이 남아 '신한카드'가 저장되던 버그 — index.html `incomeCard(type, cc)`가 수입이면 '…카드'를 '-'로, 열 때 예전 수입 기록도 한 번 정리, 목록 줄은 수입이면 method(계좌이체). 다른 화면에서 수입을 넣을 땐 cardCompany '-'.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 71번째 줄 (원문 그대로 옮김)</sub>

- T-20261209-02: 가계부에서 거래 메모·이력·고정지출·문자 미리보기의 입력값을 평문으로 표시한다. 주소로 전달된 문자는 자동 등록하거나 저장하지 않는다. 화면에서 직접 실행하는 문자 미리보기와 등록을 제공한다.
- 📒 가계부 1.x 오류 3개 수정 (사용자 요청 2026-12-28, index.html): ① 결제 문자 연도 `smsDate(월, 일)` — 올해로 읽어 오늘보다 31일 넘게 뒤면 작년(문자 읽는 네 갈래 공통) ② 이력 복구 `followLog` — 앞의 이력을 복구하면 그 뒤에 이어진 수정·삭제 이력도 함께 복구 끝으로 표시해 같은 내역이 두 벌 생기지 않음. 삭제 복구는 이미 돌아온 내역이면 넣지 않고 알림 ③ 고정 지출 일괄 등록은 그달에 없는 날이면 마지막 날로. 이미 저장된 내역은 고치지 않음.
