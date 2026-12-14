# 🌿 건강 · 마음 돌봄

> 기능별 상세 문서. 공통 규칙은 [../RULES.md](../RULES.md), 알려진 문제는 [../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).
> 이 파일의 항목은 2026-12-08 CLAUDE.md에서 **글자 그대로** 옮겼다. 새 기능을 추가·변경하면 이 파일에 항목을 추가하고 `npm run check:docs`로 확인한다.

- ⏸️ 멈춤 묶음(타로 '매달린 사람'에서 나옴): ⏳ 숙성 상자 `ripen.html`(`argon_ripen_v1`: items — 고민을 3/7/14/30일 넣어 두고 끝나면 한다/안 한다/상관없어짐/일주일 더, thoughts — 🙃 관점 바꾸기 카드 `QS` 36개 질문 답, `#reframe`로 바로 감, 타로 화면에서 링크) · 💌 타임캡슐 편지 `capsule.html`(`argon_capsule_v1.letters`, 사진은 IndexedDB `dd_capsule`, 열 날 전엔 못 열고 '몰래 고치기'만, 아이 8·20살 생일 프리셋) · 🌬️ 숨 고르기 `breathe.html`(`argon_breathe_v1`, 박스·편안·4-7-8·리셋, 30초 넘으면 기록, 도는 동안 Wake Lock으로 화면 안 꺼짐).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 25번째 줄 (원문 그대로 옮김)</sub>

- 🌿 마음 돌봄 = `mind.html` (사용자 요청 2026-12-03, 탭 #today·#hard·#me·#pattern + #sos 응급 카드, `argon_mind_v1`: checks[날짜]{e 기운·t 긴장 0~10·words 감정 단어} · thanks[{d,text}] 감사 세 줄 · worries[{text,ctl can|cant,status park|todo|gone}] 걱정 주차장(할 수 있는 건 할 일로) · thoughts[{sit,auto,emo,b,alt,a}] 생각 다시 보기(CBT 기록지 간단판) · sos{people[{name,tel}],calm[],reasons[],note} · charge{items[{text,lv 1~3}],log} 충전 메뉴 · metime[{d,min,what}] 나를 위한 시간 · cfg.worryAt). 기분 이모지는 `argon_mood_v1` 그대로 씀. 📈 패턴은 기분 × 수면(sleep, who me·night)·운동·감사·나를 위한 시간·지출·주말 비교(각 3일 이상일 때만, '원인 아님' 문구). 상담 번호 109(자살예방, 카톡 '마들랜')·1577-0199(정신건강 위기)·119 — 진단·치료처럼 보이는 문구 쓰지 않기. 하루 마감 1단계에서 링크.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 37번째 줄 (원문 그대로 옮김)</sub>

- 👣 산책 지도 `walk.html` (사용자 요청 2026-12-04, 스트라바 참고, HUBS 'health'): Leaflet 1.9.4(jsdelivr)+OpenStreetMap 타일(출처 문구 필수), `geolocation.watchPosition` 고정밀 — 정확도 35m↑·초속 7m↑(튐)·4m 안 움직임은 버림, 90초 넘게 끊기면 새 구간(점선으로 이음), ⏸/▶ 멈춤도 새 구간, 기록 중엔 Wake Lock·`walk_cur_v1`(기기별)에 계속 저장(새로고침해도 이어짐). 화면이 꺼지면 기록이 멈춤(웹앱 한계). 끝내면 8m 간격으로 점 줄여 `argon_walk_v1.walks[{id,d,start,end,dist m,dur s,segs[[[lat,lng,t]]],name,memo,who}]` + 운동 기록(`argon_workout_v1.logs` e🚶 type 산책, walk=id — 수정·삭제 같이) → 보스·요일 컨셉 '움직이는 날'에 저절로. 🌍 내 동네 지도(모든 길 겹쳐 그리기)·목록 SVG 미리보기·📤 경로 이미지(캔버스, 지도 없이 길만)·✏️ 수정. 오늘 카드 없음.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 45번째 줄 (원문 그대로 옮김)</sub>


- 검진 수치(`lablog.html`): 기존 저장 형식은 그대로 유지한다. 여러 화면의 쓰기는 같은 브라우저 내 잠금과 기록 ID·편집 시작 상태를 대조한다. 동기화 켜기는 명시 확인하며, 이 기기 저장으로 바꿀 때 이전 공유 기록은 삭제하지 않는다. 타임머신·활동에는 현재 기기에서 선택한 저장 위치만 집계한다. 기존 버전 탭이 이미 열려 있으면 새 잠금을 사용하지 않으므로 운영 적용 전 별도 확인이 필요하다.

### 검진 기록 보호 경로 (v16.0.13 격리 검증 후보)

- 검진 저장은 별도 IndexedDB를 사용한다. 구버전 저장 영역의 기록은 사용자 확인 후 추가하고 원본을 남긴다. 같은 기록 편집 시 리비전을 확인한다. 공유 영역을 보는 것과 서버 전송 동의는 다르다. 파일에서 가져온 공유 영역 자료는 전송하지 않는다.
- 타임머신과 활동 집계는 보호 저장소를 읽는다. 충돌이나 실패가 있으면 어느 쪽 기록도 자동 덮어쓰지 않는다.
