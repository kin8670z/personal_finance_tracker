# 👶 아이 · 가족 기록 · 아이 놀이

> 기능별 상세 문서. 공통 규칙은 [../RULES.md](../RULES.md), 알려진 문제는 [../KNOWN_ISSUES.md](../KNOWN_ISSUES.md).
> 이 파일의 항목은 2026-12-08 CLAUDE.md에서 **글자 그대로** 옮겼다. 새 기능을 추가·변경하면 이 파일에 항목을 추가하고 `npm run check:docs`로 확인한다.

- 🎤 우리집 노래방 = `songs.html` (`argon_songs_v1.songs`: title·lyrics·mood rock|cute|calm·bpm·key·seed). 가사 → `compile()`이 한 글자=한 음으로 멜로디 자동 작곡(seed로 고정, 🎲로 바꿈, 같은 줄은 같은 멜로디), 반주는 WebAudio로 기기에서 합성(`schedule`이 소리를 바로 만들지 않고 큐 `Q`에 넣음 → `pump()`가 150ms마다 2.2초 앞까지만 만듦 — 한꺼번에 다 만들면 안드로이드에서 튐, `latencyHint:'playback'`, 컴프레서 −14dB·4:1, 사각·톱니파 3.2kHz 로우패스), [후렴]/[내레이션]/[엔딩] 구간·(괄호)=외침. 부르는 동안 Wake Lock으로 화면 안 꺼짐. 내레이션 녹음은 IndexedDB `dd_songs`(id=노래id|줄해시). 기본 곡 '낮잠 안 잘게여'(직접 지은 가사 — 남의 노래 가사 넣지 않기). ✨ 가사 자동 만들기 `makeLyrics(gen)` — 서버·AI 없이 주제 `TOPICS`(문장 모음)·직접 주제 `customTopic`·스타일 `STYLES`(선언송/동요/자장가)·아이 이름(`njo` 지윤→지윤이는) 조합, `song.gen`(seed·out) 있으면 '가사 다시 만들기'.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 26번째 줄 (원문 그대로 옮김)</sub>

- 🎬 한 달 영상 `reel.html` (사용자 요청 2026-12-04, 플레이스토어 '컷츠메이크' 참고, HUBS 'kidrec'): 그 달 사진(하루 한 장 `dd_photoday`·성장 사진 `dd_growth`·종이접기 `dd_origami`·버킷 `dd_bucket`)을 골라 캔버스 720×1280에 그림(제목 → 사진마다 줌·날짜·메모 자막 → 끝, 0.6초 교차 전환) + WebAudio로 합성한 음악(잔잔/신나게/없음) → `canvas.captureStream`+`MediaRecorder`(mp4 되면 mp4, 아니면 webm) → 저장·공유. 영상은 저장 안 함(기기 다운로드). `argon_reel_v1`: sec·mood·title[달]·off[달] 뺀 사진·srcOff·made[달]. 오늘 카드 `renderReelCard`(매달 1~5일, 지난달 사진 5장↑·안 만들었을 때, 아이 탭). 머리 head의 `W`(요일)와 겹치니 화면 크기는 VW·VH.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 46번째 줄 (원문 그대로 옮김)</sub>

- 🦢 종이접기 `origami.html` + 데이터 `origami-data.js` (사용자 요청 2026-12-04, HUBS 'kidplay'): `window.ORIGAMI` 그림 작품 9개(강아지·고양이·비행기·모자·컵·튤립·고래·봉투·책갈피 — 단계 좌표는 `tools-origami_gen.py`(평면 접기 계산기: fold(접는 선, 움직일 쪽, tags, behind)·crease·flip·done)로 만들어 붙여 넣음, 새 작품도 여기서 계산 → 미리보기로 꼭 눈으로 확인) + `ORIGAMI_VIDEO` 단계 많은 작품 5개(학·개구리·하트·표창·딱지 — 순서 요약은 직접 쓴 글, 유튜브 검색 링크). 화면 그림은 `ogSvg(M, 단계, big)`(파란 점선 골짜기·빨간 산·노란 움직이는 부분·주황 화살표 애니메이션), 따라 접기 전체 화면(스와이프·Wake Lock) → 완성 시 누가·📷 사진. `argon_origami_v1.made[{id,m,d,who,memo,ph}]`·사진 IndexedDB `dd_origami`(id='p'+기록id, 백업 포함), ✏️ 수정(작품·날짜·누가·메모·사진 바꾸기/빼기). friday.js에 '🦢 종이접기' 점수, 요일 컨셉 '아이 작품 데이'가 종이접기 기록으로 저절로 성공. 오늘 카드 없음.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 48번째 줄 (원문 그대로 옮김)</sub>

- 🗞️ 우리 집 주간 신문 `news.html` 아이 이름 (사용자 요청 2026-12-06): 어록·순간은 `mergeSame`으로 같은 내용(글·제목)을 한 줄로 합치고 `kidNames`가 이름을 같이(전원이면 '지윤·도윤 둘 다', 아이 모름은 '우리 아이'), 순서는 kids() 순. 신문 이름 기본값은 두 아이 이름+네. 기사 문구는 `POOL`(종류별 4~5개 — first·did·say·moment·show·visit + 한 줄 설명 *Sub)에서 `pick`이 주 시드로 시작해 안 쓴 것부터 차례로 → 한 호 안에 같은 문구 반복 X(새 기사 종류도 POOL로). 제목 속 이름은 '둘 다' 빼고 '지윤·도윤'.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 58번째 줄 (원문 그대로 옮김)</sub>

- 🎹 꼬마 피아노 `piano.html`: 소리(`SOUNDS`)마다 건반 모양이 바뀜(사용자 요청 2026-12-05, `renderKeys` + CSS `.sk-piano|xylo|box|game|flute`) — 피아노=흰 건반+검은 건반(장식, pointer-events none), 실로폰=색 막대+받침, 오르골=금속 빗살, 뿅뿅=네온 패드, 피리=나무 몸통+구멍. 8개 `.key[data-i]` 구조는 그대로(누르기·따라 치기·녹음 공통).
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 60번째 줄 (원문 그대로 옮김)</sub>

- 🎨 그림 그리기 `paint.html` (사용자 요청 2026-12-05, HUBS 'kidplay', 아이 모드 기본 허용): 캔버스 900×1200 두 겹(`paintCv` 칠하는 층 + `lineCv` 색칠 놀이 밑그림 층). 도구 `TOOLS` 크레용·마커·물감·무지개·반짝이·🪣채우기(`flood` — 밑그림 선·그린 선 둘 다 벽, 가장자리 2px 더 칠함)·도장 `STAMPS`·지우개, 색 16+직접, 굵기 3, ↩️↪️ 25단계, ⛶ 크게 그리기(Wake Lock). 🖍️ 색칠 놀이 밑그림 `TPL`(집·물고기·꽃·자동차·고양이·아이스크림·로켓·공룡 — 직접 그린 단순한 선, 캐릭터 X). 저장 `argon_paint_v1.items[{id,d,t,who,memo,tpl,at}]` + IndexedDB `dd_paint`(pics {id,paint 칠한 층 png,full 합친 png,th 썸네일}, 백업 포함) — 🖼️ 미술관(아이별 필터)·이어 그리기(덮어 저장)·✏️ 수정·삭제·사진으로 저장·보내기. 요일 컨셉 '아이 작품 데이'·friday '🎨 아이 작품' 점수에 같이 셈. 오늘 카드 없음.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 61번째 줄 (원문 그대로 옮김)</sub>

- 🆘 아이 응급 카드 `sos.html` (사용자 요청 2026-12-07, HUBS kidcare): `argon_sos_v1`: kids{아이id: {blood, allergy(쉼표), meds, cond, hosp, hospTel}} · people[{id,name,rel,tel}] — 이름·생일·성별·몸무게는 `argon_kid_v1`(kids·recs 최근 w), 최근 24시간 체온·약은 `argon_fever_v1` 읽기만. 바로 전화 119·1339·소아과·연락처 앞 4명, 🔍 크게(Wake Lock)·📋 복사(cardText). **해열제 ml 계산은 넣지 않음**(시럽 농도·나이 제한 때문 — 약 설명서 체중표·의사·약사 안내 + 체온 기록 링크). 오늘 카드 없음.
<sub>출처: `docs/archive/CLAUDE_2026-12-08.md` 65번째 줄 (원문 그대로 옮김)</sub>
