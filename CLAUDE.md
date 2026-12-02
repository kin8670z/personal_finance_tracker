# 든든 (personal_finance_tracker)

개인용 PWA. 정적 HTML 페이지 + Vercel 함수(`api/`), 데이터는 기기 localStorage (`argon_*` 키는 기기 간 동기화됨).

## ☀️ 오늘 화면(today.html) 원칙
- **오늘과 관련된 것만** 보여준다. 해당 사항이 없는 날엔 카드를 `hidden`으로 숨긴다 (빈 카드·"없어요" 카드 만들지 않기).
  - 예: 지하철·시장은 평일(공휴일 제외, `ArgonTT.dayType() === '1'`)만, 로또는 토요일이고 그 회차를 샀을 때만, 연금복권은 목요일이고 그 회차를 샀을 때만, 체온은 최근 24시간 기록이 있을 때만, 여행은 30일 안 출발·여행 중일 때만, 기프티콘은 7일 안 만료만, 토미카는 신차 날(셋째 토요일) 전날·당일만, 기분은 17시 이후 아직 안 남겼을 때만, 수면은 자는 중이거나 오전에 어젯밤 기록, 경조사는 3일 안 예정, 오늘의 뉴스(headlines.html)는 TOP 5를 한 줄씩 돌려 보여줌(`renderHeadCard`, `headlines_cache_v1` 1시간 지나면 조용히 새로, 설정 `argon_headlines_v1.today`로 끔 — 주간 신문 카드 `newsCard`와 다름), 오늘의 타로(tarot.html)는 오늘 아직 안 뽑았으면 '뽑기', 뽑았으면 그 카드 한 줄(`argon_tarot_v1.today`로 끔), 옷장(closet.html)은 아침 6~11시·저장한 코디가 있고 오늘 날씨(`wx_today_v1`, today loadWeather가 저장)를 알 때 맞는 코디 추천(오늘 입음 기록하면 숨김), 일정·예약(schedule.html `argon_schedule_v1`)·진료 예약(medical.html `argon_med_appt_v1`)은 한 카드 '📅 오늘·내일 일정'(`renderApptCard`) — 오늘(안 끝난 것)·내일(일정은 17시부터, 진료는 항상), 아픈 곳은 안 나은 기록이 있을 때, 타이머는 돌고 있을 때(timer_state), 분리수거는 그날(17시 이후 내일 '전날 저녁부터' 것도)·안 내놨을 때, 연차는 그날·7일 안(연차 날엔 지하철 숨김), 주간 리포트는 일요일 17시~·월요일 오전, 교체 주기는 바꿀 때 됐거나 지난 것, 구독은 오늘·내일 결제·무료체험 끝, 보증서는 만료 14일 안, 어린이집은 오전엔 오늘·15시 이후엔 내일 것(다 챙기면 숨김), 아이 사이즈·레시피는 오늘 카드 없음, 위시리스트는 고민 기간 끝난 것, 운동은 18시 이후 스트레칭 루틴 남았을 때, 목표는 마감 7일 안·월말 이틀 회고·1월 첫 주 목표 없을 때, 시장 이벤트(market-events.js 경제 일정·내 종목 실적)는 오늘(한국 시간)·17시 이후엔 내일 새벽 것도, 공동구매는 오늘 오픈·오늘/내일 마감(산 것·패스 제외), '몇 년 전 오늘'은 어록·우리 아이 순간들(firsts.html)·책·영화 중 날짜가 맞을 때만, 냉장고는 오늘·내일까지·지난 것(냉동 제외), 만료·갱신은 7일 안·지난 것·딱 30일 전, 택배는 오늘 도착 예정·늦어지는 것, 목소리·성장 사진은 월말 3일·이번 달 아직일 때(한 카드), 관리비는 고지서 오는 날(설정) 이후 이번 달 아직일 때, 산타 리스트는 크리스마스·생일·어린이날 14일 안, 업무일지는 평일 17시 이후 오늘 아직 안 썼을 때(연차 날 X)·금요일엔 주간보고 링크, 애니 방영표는 오늘 방영(내 딜레이 포함)·밀린 화, 공연·전시는 오늘·내일 공연, 오늘 티켓 오픈, 무료 취소 오늘·내일까지, 날짜 안 정한 전시·팝업·행사는 오늘 오픈·끝나기 3일 안, 아이 책은 도서관 반납 내일·오늘·연체일 때, 식단표는 오늘 정해 둔 끼니(지난 끼니 빼고), 하루 한 장은 20시 이후 오늘 아직·최근 7일 안에 찍었을 때, 용돈은 정한 요일·아직 안 줬을 때, 밤하늘은 오늘 밤 보름달·유성우 극대·월식(sky.html이 `sky_events_v1`에 75일치 저장 + 큰 유성우 표), 생활계획표는 오늘 요일 계획표의 지금 칸(설정에서 끌 수 있음), 오늘의 나라는 오늘 나라 도장 찍기 전까지(설정에서 끌 수 있음, 나라 목록·날짜별 선택은 `countries-data.js`), 가족 우체통은 다른 사람이 보낸(나·가족 모두에게) 안 읽은 쪽지(`mailbox_me_v1`·`mailbox_seen_v1`은 기기별), 주말 뭐하지는 금요일 17시~·주말엔 그날 계획 있거나 토요일 오전, 가족 빙고는 매달 1~3일(새 판)·마지막 3일(남은 칸), 든든이(pet.html)는 자랐을 때(`pet_seen_stage`)·이틀 넘게 기록 없을 때·20시 넘어 오늘 기록 없을 때 (🥋 무공 수련 모드 `argon_pet_v1.mode==='wuxia'`면 이름 `wname`·경지 `DDActivity.WSTAGES`·무협 말투), 주간 신문은 일요일 18시~, 냉장고 카드 → 레시피 냉장고 털기(`recipes.html?tab=fridge`, 냉장고 유통기한 재료 자동 포함), 연말 결산은 12/15~1/10(가계부 기록 있을 때), 백업은 매달 1~3일·30일 넘게 안 했을 때(`backup_last_v1`), 타임캡슐 편지(capsule.html)는 열 날이 된·아직 안 연 편지, 숙성 상자(ripen.html)는 숙성 끝나 결정할 차례인 것, 병원·약국·TIL·가 본 곳·내 게임·직소 퍼즐·두뇌 게임·소비 인사이트·그림 살아 움직이기·꼬마 피아노·우리 아이 그림책·든든이가 본 나·블록 쌓기·솔리테어·핀볼·게임방(arcade.html)의 모든 게임·숨 고르기(breathe.html)·우리집 노래방(songs.html)은 오늘 카드 없음, 📖 무협 연재(serial.html)는 3일 안에 올라온 안 읽은 새 화(`renderSerialCard`, serial-data.js를 그때 불러옴).
- **새 페이지를 만들 때마다** "오늘 화면에 보여줄 게 있나?"를 같이 정한다. 있으면 `renderXxx()`를 만들어 조건이 맞을 때만 카드를 띄우고, `renderAll` 목록에 넣는다.
- 아침 알림(sw.js `composeBrief`)도 같은 기준. 오늘·곧 다가오는 것만 한 줄씩. 데이터는 pwa.js `saveBrief()`가 IndexedDB에 넣는다(서버로 안 보냄).
- 헤더 아래 📖 사전 찾기 입력창은 항상 있음 (카드 아님) → dict.html?src=&q= 로 이동.
- 설정류(알림·시작 화면)는 맨 아래 접힌 "⚙️ 이 화면 설정" 안에.

## 공통 구조
- **기록하는 기능이 있으면 수정도 꼭 같이** (사용자 요청 2026-11-30): 새 페이지·새 기록 항목마다 추가·삭제만이 아니라 ✏️ 수정(내용·날짜·종류·사진 바꾸기/빼기 등 입력한 것 전부)까지 만든다. 공통 창 `editSheet({ title, fields, onSave, onDelete })`(pwa.js)를 쓰면 간단 — 항목 옆 '수정' → 창에서 고치고 저장.
- 사이드 메뉴 맨 위 ⭐ 자주 쓰는 것 = 📌 고정(`argon_nav_v1.pins`, 동기화) + 방문 점수(`nav_count_v1`, 기기별·하루 3%씩 줄어듦) 합쳐 6개. 👁 숨긴 메뉴(`argon_nav_v1.hidden`)는 맨 아래 🙈 그룹.
- 🥋 든든이 키우기(pet.html)는 🐣 든든이 / 🥋 무공 수련 두 모드 — 같은 경험치, 그림·말투·단계 이름만 다름 (`heroSVG`, `LINESW`, `CATL_WX`). 단계 이름을 바꾸면 activity.js `STAGES`/`WSTAGES` 둘 다.
- 🎮 게임방 = `arcade.html` 허브 하나만 메뉴에 (게임 화면들은 `NAV_ALIAS`로 arcade에 합침, 각 게임 화면 메뉴에선 게임방이 active). 새 게임은 `gamekit.js`(`GK({key:'game_xxx_v1', asc, fmt})` → 하는 사람·효과음·최고 기록 수정/삭제·오버레이)를 쓰고 arcade.html `GROUPS`에 추가. 게임 키는 argon_ 아님(기기별). 두뇌 게임은 `brain.html?tab=sdk|g2|mem`. 🏮 강호 객잔(wuxia.html)은 무협 **덱빌딩** RPG(슬레이 더 스파이어식) — 매 턴 카드 5장·내공 3, 초식 카드 `CARDS`(t: atk/skill/power/bad, u=강화값, fx=연출 키), 심법(유물) `RELICS`, 적 `FOE_DB`(행동 `moves`: 무게 w·연속 제한 max·쿨다운 cd·조건 if·next 강제 다음 행동·charge, `first` 첫 행동, `phase` 체력 % 이하 본모습). 진행 중 여정은 `game_wuxia_run_v1`(R.deck 없는 옛 저장은 버림), 판을 넘는 기록(협·마 명성, 도감, 마두 처치 수 → 절정 난이도·마교 이탈자 잠금 해제)은 `game_wuxia_v1.wx`. 전투 연출은 화면 위 캔버스 `FX` — 카드 fx별 `skillFx`, 적 행동은 `foeFx`(enemyTurn이 만드는 ev). 새 카드를 만들면 fx 키도 지정. 📜 비급서(공략) `openGuide(tab)` 오버레이 — 초식·심법·적 패턴·팁을 `CARDS`/`RELICS`/`FOE_DB`에서 자동으로 만들고(`foeTips`), 못 만난 적은 '스포일러' 표시 → 카드·적을 바꾸면 공략도 자동 반영, 기초 `BASIC`·출신 `SECT_TIP`·마두 순서 글은 손으로 쓴 것이라 규칙 바꾸면 같이 고치기. 인라인 onclick 함수 이름 주의: `title()` 쓰면 버튼의 title 속성을 집음 → `goTitle()`. 작은 버튼은 `span role=button`(전역 button 16px 규칙).
- 👔 내 옷장 = `closet.html` (`argon_closet_v1`: items·outfits, 사진은 IndexedDB `dd_closet` — id=배경 지운 png, 'o'+id=원본, 't'+코디id=썸네일). 마네킹 위 자리 `SLOT`, 날씨 구간 `BANDS`. 👗 옷입히기 놀이 = `dressup.html`(게임방, SVG 캐릭터, 사진첩 `dressup_gallery_v1` + IndexedDB `dd_dressup`, 아이 그림을 무늬로).
- 🔮 오늘의 타로 = `tarot.html` (78장 데이터 `MAJ`·`MIN`·`SUITS`, 카드 그림은 직접 그린 SVG `face()`/`BACK`, 기록 `argon_tarot_v1.journal` — 오늘의 한 장은 하루 1번).
- ⏸️ 멈춤 묶음(타로 '매달린 사람'에서 나옴): ⏳ 숙성 상자 `ripen.html`(`argon_ripen_v1`: items — 고민을 3/7/14/30일 넣어 두고 끝나면 한다/안 한다/상관없어짐/일주일 더, thoughts — 🙃 관점 바꾸기 카드 `QS` 36개 질문 답, `#reframe`로 바로 감, 타로 화면에서 링크) · 💌 타임캡슐 편지 `capsule.html`(`argon_capsule_v1.letters`, 사진은 IndexedDB `dd_capsule`, 열 날 전엔 못 열고 '몰래 고치기'만, 아이 8·20살 생일 프리셋) · 🌬️ 숨 고르기 `breathe.html`(`argon_breathe_v1`, 박스·편안·4-7-8·리셋, 30초 넘으면 기록, 도는 동안 Wake Lock으로 화면 안 꺼짐).
- 🎤 우리집 노래방 = `songs.html` (`argon_songs_v1.songs`: title·lyrics·mood rock|cute|calm·bpm·key·seed). 가사 → `compile()`이 한 글자=한 음으로 멜로디 자동 작곡(seed로 고정, 🎲로 바꿈, 같은 줄은 같은 멜로디), 반주는 WebAudio로 기기에서 합성(`schedule`), [후렴]/[내레이션]/[엔딩] 구간·(괄호)=외침. 부르는 동안 Wake Lock으로 화면 안 꺼짐. 내레이션 녹음은 IndexedDB `dd_songs`(id=노래id|줄해시). 기본 곡 '낮잠 안 잘게여'(직접 지은 가사 — 남의 노래 가사 넣지 않기). ✨ 가사 자동 만들기 `makeLyrics(gen)` — 서버·AI 없이 주제 `TOPICS`(문장 모음)·직접 주제 `customTopic`·스타일 `STYLES`(선언송/동요/자장가)·아이 이름(`njo` 지윤→지윤이는) 조합, `song.gen`(seed·out) 있으면 '가사 다시 만들기'.
- today.html의 날짜 함수: `ymd(d)`·`today()`(= 오늘 YYYY-MM-DD). 다른 화면 head의 `today`와 같은 뜻 — 새 오늘 카드에서 써도 됨.
- 📖 무협 연재 = `serial.html` + 글은 `serial-data.js`(`window.SERIAL.eps`: n·t·d(올린 날)·body — 빈 줄=문단, `---`=장면 전환). 사용자가 "다음 화 써줘" 하면 eps 끝에 새 화 추가(지난 줄거리·인물 이어서, Claude 창작 — 실존 작품 인물·초식 이름 빌리지 않기). 읽음·감상(추가·수정·삭제)·글자 크기·명조/고딕·종이/하양/밤은 `argon_serial_v1`. 「면객」 설정: 소운(17, 객잔 국수쟁이), 진 노인(천면문 생존자), 천면문=국수 동작 무공(반죽=장법·면 뽑기=검법·칼국수 썰기=도법·육수=내공), 비급=《가전 면보》, 적=마교 장로·흑의 사내들.
- 🕹️ 내 게임(mygames.html) 📖 공략 바로 보기: 게임마다 `g.guide`(chs 챕터·cur 지금 위치·links 저장한 공략 링크·notes 메모, 챕터별/전체) — 지금 챕터 검색(네이버·유튜브·나무위키·구글) 바로가기, 역전재판 시리즈는 챕터 자동(`PRESET`). 공략 글을 가져와 보여주지 않고 링크로만 (저작권).
- 📰 오늘의 뉴스 = `headlines.html` + `lib/news.js`(구글 뉴스 RSS, `api/games.js?svc=news&op=top|q`). TOP 5 = 여러 언론이 다룬 수(n)·최신성 + 내 관심 키워드(`argon_headlines_v1.kw`, 주식 관심 종목 자동) 최대 2개. 제목·언론사·링크만 보여주고 출처 문구 필수. 주간 신문(news.html)과 별개.
- 🎟️ 복권 = `lotto.html`(로또) + `pension.html`(연금복권) 두 파일을 위쪽 탭으로 오감. 메뉴엔 lotto.html 하나만 (pwa.js `NAV_ALIAS`로 방문 점수도 합침).
- 사이드 메뉴 그룹: `pwa.js`의 `NAV_GROUPS` (새 페이지는 여기에 넣지 않으면 "✨ 더보기"로 감). 메뉴 검색용 관련 단어는 `NAV_KW`에 같이 넣기.
- Tailwind `dark:` 클래스를 쓰는 화면(index·weather)은 CDN 뒤에 `tailwind.config = { darkMode: 'class' }` — 안 하면 폰 설정 따라감.
- 전체 점검: `/tmp/audit.py` 방식(로컬 Tailwind 빌드 + Playwright로 모든 화면 390px·다크 모드에서 JS 오류·가로 넘침·글자 대비 2.6 미만 찾기) — 큰 작업 뒤에 한 번씩.
- 다크 모드 보정: `theme.css` (연한 배경·색 글자 → 다크 톤). 새 색 클래스를 쓰면 여기도 확인.
- 버전: index.html `APP_VERSION`·제목·릴리즈 노트, `pwa.js` `VERSION`, `sw.js` 캐시 이름을 같이 올린다.
- 비밀값(Upstash, 서울 지하철·열린데이터, STDICT_KEY, MFDS_KEY, FOODSAFETY_KEY, DATA_GO_KR_KEY, TMDB_KEY 등)은 Vercel 환경변수에만. 코드·응답에 노출 금지.
- Vercel Hobby는 하루 배포 100회(미리보기 포함) — 작은 수정은 모아서 push.
- Vercel Hobby는 **함수(api/ 파일) 12개까지** — 넘으면 배포 실패. 새 API는 `lib/`에 두고 기존 함수가 넘겨주기 (예: `api/food.js?svc=medical` → `lib/medical.js`, `api/games.js?svc=anime` → `lib/anime.js` AniList, `svc=tmdb` → `lib/tmdb.js` 국내 OTT, `api/lotto.js?svc=720` → `lib/pension.js` 연금복권). TMDB를 쓰는 화면엔 TMDB·JustWatch 출처 문구 필수(신청서 약속).
- 인라인 `onclick="x='..'"`로 전역 변수를 바꿀 때, 요소 속성과 이름이 겹치면(`dir`·`title`·`lang`·`hidden`·`id` 등) 요소 쪽이 바뀐다. 함수로 감싸서 바꾸기.
- 새로운 데이터 키를 만들면 연말 결산(recap.html)에 넣을 만한지 같이 보기. 전체 백업(backup.html)은 localStorage 전부 + `dd_voice`·`dd_growth`·`dd_photoday`·`dd_drawing`·`dd_closet`·`dd_dressup`·`dd_capsule`·`dd_songs`를 담음 (동기화 키·캐시 제외) — 새 IndexedDB를 쓰면 백업에도 추가.
- 아이 목소리 녹음은 IndexedDB `dd_voice` + `voice_index_v1`, 성장 사진은 `dd_growth` + `growth_index_v1`, 하루 한 장은 `dd_photoday`(id=날짜, 't'+날짜=썸네일) + `photoday_index_v1` (argon_ 아님 → 동기화 X, 기기에만). 그림 살아 움직이기는 `dd_drawing`(id=오린 그림 png, 'o'+id=원본) + `drawing_index_v1`.
- 앱 활동(`activity.js` `DDActivity`): 저장된 기록의 id·createdAt(=Date.now())으로 언제 기록했는지 모음 → 든든이 키우기·든든이가 본 나·오늘 카드에서 씀. 키→종류(돈·건강·아이·공부) 표는 `CATS`, 새 기록 키를 만들면 여기 넣기.
- 천체 계산은 `vendor/astronomy.min.js` (Astronomy Engine, MIT) — 기기에서 계산, 키·서버 없음.
- 경제 일정(FOMC·CPI·고용·금통위)은 `market-events.js`에 직접 적어 둔 것 — 연말마다 다음 해 일정 확인해서 추가하기.

## 🚀 배포 흐름 (사용자 요청: 머지까지만 하고 배포는 물어보기)
- 작업 브랜치 `claude/*` → PR → **`dev`에 머지** (vercel.json `git.deploymentEnabled`로 `dev`·`claude/*`는 자동 배포 안 됨).
- 배포는 사용자가 OK 했을 때만 `dev` → `main` PR(merge commit)로 한 번에. `main` 머지 = 운영 배포 1회.
- 미리보기가 꼭 필요하면(예: api/ 새 엔드포인트 확인) 배포 1회가 드니 먼저 물어보기.
- 새 작업 브랜치는 항상 최신 `dev`에서 따기.

