# 《빅게임》 코드 구조 (v2.6.0 — 코드 대분리 이후)

> 목표: **한 게임/한 기능을 고칠 때 여는 파일 수를 최소로.** 겉모습·동작은 v2.5.2 와 100% 동일.
> 단일 소스 = 이 저장소(`ManDoo0729/biggame-web`, 로컬 `work/biggame-web`). `apps/neon-board` 는 여기를 가리키는 심볼릭 링크다(사본 없음).

## 1. 백엔드 (Python · Flask) — v2.6.0 에서 app.py 하나(약 2,600줄)를 6개로 분리

| 파일 | 줄 수 | 담당 (이것만 고치면 되는 일) |
|---|---|---|
| `app.py` | ~80 | 진입점: Flask app 생성 · Blueprint 3개 등록 · after_request 2개(서버 시계 → CORS) · `/healthz` · `__main__`. 기존 이름 재노출(`app.DB_PATH`, `app.db`, `app._award` …) |
| `app_core.py` | ~500 | **버전·경로·설정·식별**: `APP_VERSION`, `DATA_DIR`/`DB_PATH`, `configure_paths()`, `GAME_CATALOG`, `db()`, `init_db()`(스키마·마이그레이션), `err/body/ident/clean_name`, 프로필·방 설정 기억(`_prefs_get/_prefs_save`) |
| `room_core.py` | ~525 | **방 상태 로직**: 방 코드, 참가자, 시작/턴 진행(`_run_ticks`), 보상(`_award`), 강제 종료, 방 정리(`_maintain_room`), `_build_room_response`(응답에 `ver` 포함) |
| `routes_rooms.py` | ~1,150 | **방 API Blueprint**(`bp`, url_prefix 없음): `/api/load`, `/api/rooms`, `/api/room/<code>/*`(join·start·action·config·addbot·emote·away·leave …) |
| `routes_econ.py` | ~250 | **경제 API Blueprint**: 코인·상점·뽑기·프로필 동기화 |
| `routes_web.py` | ~150 | **웹 서빙 Blueprint**: `/`, 정적 파일(`/css`, `/js`, `/img`), `manifest`, `sw`(서비스워커), `_inject_server_clock`, `_web_cors` |
| `game_*.py` (20개) | — | 게임별 규칙 모듈(기존 그대로). 이번에 **선공 랜덤**은 `game_common.first_seat(rng, n)` 로 통일 |
| `game_common.py` | — | 공통 규칙: `first_seat(rng, n)` · `FIRST_SEAT_PIN`(테스트 재현용) · `new_state` · `fx` · `set_turn` · `finish` · 봇 타이머 |
| `economy.py` / `gacha.py` / `shop_data.py` | — | 코인 경제 · 뽑기 · 상점 카탈로그(캐릭터/소품/배경). *5등급 신규 카탈로그는 v2.7.0 예정 — 건드리지 않음* |

## 2. 프론트엔드 (바닐라 JS · 파일별 역할)

| 파일 | 담당 |
|---|---|
| `js/core.js` | 공통 유틸(`NB.el`, `NB.post`, 라우팅 `showScreen`, 텍스트, 사운드, `NB.fx` — `shake`, **`cushion`**(v2.6.0 쿠션 바운스 흔들림), `ripple`, `burst`, `flash`) |
| `js/lobby.js` · `js/room*.js` · `js/shop.js` | 로비 · 대기방 · 상점/뽑기 |
| `js/game_shell.js` | 게임 화면 셸: 방 응답 반영(`applyRoom` — rev 가드), `fx` 처리(카드 내기·공격·승리), 하단 버튼 |
| `js/text_ko.js` | **문구·공지·버전 한 곳**: `NB.APP_VERSION`, `NB.TEXT.*`, `CHANGELOG` |
| `js/g_<게임>.js` | 게임별 클라이언트(20개). 예: `g_onecard.js`(원카드), `g_alkkagi.js`(알까기) |
| `js/g_onecard_fx.js` | **v2.6.0 신규** 원카드 카드 내는 연출(B안): `NB.ocFx.fly/trail/ring` — 호 궤적 비행 · 황금 호 트레일(SVG) · 착지 임팩트 링 |
| `js/g_onecard_guide.js` | **v2.6.0 신규** 원카드 방어 가이드(`NB.ocGuide`): 우상단 😊 아래 🛡️ 버튼 + 공격→방어 표 팝오버(지금 공격·내 손 방어 카드) |
| `js/avatar.js` | 아바타·캐릭터 표시(상점 카탈로그 연동) |

## 3. 스타일 (CSS) — v2.6.0 에서 `g_other.css`(9게임 혼재, 871줄)를 게임별 파일로 분리

- 게임별 1파일: `g_rummi.css` · `g_connect4.css` · `g_othello.css` · `g_blackjack.css` · `g_yacht.css` · **`g_alkkagi.css`** · `g_spot_diff.css` · `g_ox_quiz.css` · `g_reaction.css`
  (원래 `g_other.css` 안에 섞여 있던 것을 셀렉터 접두사 `.rm- .c4- .ot- .bj- .yd- .ak- .sd- .ox- .rx-` 로 나눔 — 캐스케이드 순서 보존: 각 파일은 원문의 부분 수열)
- 그 외 게임별: `g_onecard*.css`(기본→ui→v250→v251→**v260**), `g_abalone.css`, `g_davinci.css`, `g_gomoku.css`, `g_halli.css`, `g_indian_poker*.css`, `g_lost_cities.css`, `g_muffin_time.css`, `g_black_white.css`, `g_quoridor.css`, `g_v199.css`(알까기 헤더·상태 등 v1.9.9 보강)
- 공통: `theme.css`, `theme_kitty.css`, `lobby.css`, `room_sheets.css`, `shop.css`, `emotes.css`, `toy_table.css`, `v230.css`
- **v2.6.0 신규** `g_onecard_v260.css`: B안 호 궤적 키프레임(`oc260FlyPlay`/`oc260FlyDraw`) · `.oc-trail` · `.oc-impact-ring` · `#app.cushion(-big)` · `#oc-guide-btn`/`.oc-guide-pop`

## 4. 이번(v2.6.0)에 바뀐 것 한눈에
1. **선공 랜덤** — 모든 턴제 게임이 `first_seat(rng, n)` 사용. 테스트는 `harness.py` 가 `game_common.FIRST_SEAT_PIN = 0` 으로 고정, v2.6.0 스위트는 `None` 으로 풀고 검증.
2. **원카드 B안 연출** — `g_onecard.js` fx → `NB.ocFx.fly()` · `game_shell.js` 공격 타격 → `NB.fx.cushion(true)`.
3. **알까기 배치 단계** — 서버 `game_alkkagi.py`(`stage='place'`, `place_error`, `auto_place`, `set_ready`) · 클라 `g_alkkagi.js`(`onDownPlace/onUpPlace`, `#ak-ready`) · 가이드선 제거.
4. **방어 가이드** — `js/g_onecard_guide.js` + `css/g_onecard_v260.css` (규칙은 `text_ko.js` `T.onecard.defRows` · 위력 매핑은 `game_onecard.attack_n` 그대로).
5. 버전 `2.6.0` — `app_core.py APP_VERSION` · `css/js ?v=2.6.0` · `text_ko.js` APP_VERSION·CHANGELOG.

## 5. 검증
- `work/neon-board-fp/run_all.py` — 전체 38개 스위트(회귀 37 + `test_v260_upgrade.py`). `--fast` = `smoke.py` + `test_notice.py` + `test_v260_upgrade.py`(빠른 스모크, 약 8초). `--game onecard|alkkagi` 로 게임별만.
- `work/biggame-web/tests/test_web.py`(47), `tests/js_logic_check.py`(18, 문법 39파일).
