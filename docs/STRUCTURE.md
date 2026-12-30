# 《빅게임》 코드 구조 (v2.7.0 — 캐릭터 5등급+히든 · 소품 24 · 배경 5 · 경제/가챠 개편)

> 목표: **한 게임/한 기능을 고칠 때 여는 파일 수를 최소로.** 단일 소스 = 이 저장소(`ManDoo0729/biggame-web`, 로컬 `work/biggame-web`). `apps/neon-board` 는 여기를 가리키는 심볼릭 링크다(사본 없음).

## 1. 백엔드 (Python · Flask)

| 파일 | 담당 (이것만 고치면 되는 일) |
|---|---|
| `app.py` | 진입점: Flask app 생성 · Blueprint 3개 등록 · after_request 2개(서버 시계 → CORS) · `/healthz` · `__main__`. 기존 이름 재노출 |
| `app_core.py` | **버전(`APP_VERSION = "2.7.0"`)·경로·설정·식별**: `DATA_DIR`/`DB_PATH`, `configure_paths()`, `GAME_CATALOG`, `db()`, `init_db()`(스키마·마이그레이션), `err/body/ident/clean_name`, 프로필·방 설정 기억 |
| `room_core.py` | **방 상태 로직**: 방 코드·참가자·턴 진행(`_run_ticks`)·보상(`_award` — 승리 +20 / 패배·무승부 +5)·강제 종료·방 정리·`_build_room_response`(응답에 `ver` 포함) |
| `routes_rooms.py` | **방 API Blueprint** (`/api/load`, `/api/rooms`, `/api/room/<code>/*`) |
| `routes_econ.py` | **경제 API Blueprint**: 코인·상점·뽑기(1/5/10연)·아바타 장착(5슬롯: skin/hat/face/acc/bg)·프로필 동기화. `/api/shop/buy` 가 `buyable`(일반 N 전체 + 히든 유니콘만)을 서버에서 이중 검증 |
| `routes_web.py` | **웹 서빙 Blueprint**: `/`, 정적 파일, `manifest`, `sw`, `_inject_server_clock`, `_web_cors` |
| `game_*.py` (20개) | 게임별 규칙 모듈 |
| `game_common.py` | 공통 규칙: `first_seat(rng, n)` · `FIRST_SEAT_PIN` · `new_state` · `fx` · `set_turn` · `finish` · 봇 타이머 |
| `shop_data.py` | **v2.7.0 카탈로그 단일 창구**: 캐릭터 20종(N6·R5·SR4·SSR3·UR1·HYR1, fox/shiba 제거) · 소품 3슬롯(신규 24종 포함) · **배경 슬롯 `bg` 5종** · 등급 메타(HYR `hidden`/`mysteryLabel="??? · 측정 불가"`) · 확률(R65/SR24/SSR8.5/UR2/HYR0.5, N 풀 제외) · 가격(30/120/200, 유니콘 1000) · 환급(R10/SR25/SSR50/UR100/HYR200) · `buyable`(N 전체 + `skin:celestial_unicorn` 만 True) · `normalize_owned/normalize_avatar/avatar_owned`(옛 fox·shiba·bg 없는 값 안전 정규화) |
| `economy.py` | **코인 경제**: 웰컴 +150 · 승리 +20 · 패배/무승부 +5 · 일일 +100 · `economy` 테이블 `bg` 컬럼(+ 기존 DB `ALTER TABLE` 마이그레이션) · 서명 스냅샷(bg 포함, 옛 스냅샷도 복원) |
| `gacha.py` | **뽑기**: 1회 30 / 5연 120 / 10연 200 · R/SR/SSR/UR/HYR 만 등장 · 5연 R+ 자동 · 10연 SR+ 1개 확정 · 중복 환급 · 롤백 안전 |

## 2. 프론트엔드 (바닐라 JS)

| 파일 | 담당 |
|---|---|
| `js/core.js` | 공통 유틸(`NB.el`, `NB.post`, 라우팅, 텍스트, 사운드, `NB.fx` — shake·cushion·ripple·burst·flash) |
| `js/lobby.js` · `js/room*.js` · `js/shop.js` | 로비 · 대기방 · **상점/뽑기**: 뽑기 버튼 30/120/200 · 확률·환급표 · 캐릭터 도감 6등급 그룹(HYR 은 미보유 시 `??? · 측정 불가` → 보유 후 `HYR · 히든`) · 소품 상점 5탭(캐릭터·모자·안경·효과·배경) · 일반 N/유니콘만 구매·나머지 `뽑기 전용` · `??? → HYR!` 공개 팝업(#shop-reveal) · 내 캐릭터 5슬롯 |
| `js/game_shell.js` | 게임 화면 셸: 방 응답 반영, `fx` 처리, 하단 버튼, 결과 시트 코인 배지(+20 승리 / +5 완주) |
| `js/text_ko.js` | **문구·공지·버전 한 곳**: `NB.APP_VERSION = '2.7.0'`, `NB.TEXT.shop.*`, `CHANGELOG` v2.7.0 |
| `js/g_<게임>.js` | 게임별 클라이언트(20개) |
| `js/avatar.js` | **v2.7.0 아바타 SVG 렌더러**: 캐릭터 20종(팔레트+종별 귀·얼굴·날개·꼬리·뿔) · 소품 레이어(기존+신규 모자 7·얼굴 8·효과 9, 단독 아이콘 `ACC_ICONS`) · **배경 레이어 5종**(`bgSvg`) — AV.svg 가 장착 배경을 맨 뒤에 깔고 모든 아바타(칩·좌석·게임·미리보기)에 자동 적용 |

## 3. 스타일 (CSS)

- 게임별 1파일(`g_*.css`) · 공통(`theme.css`, `theme_kitty.css`, `lobby.css`, `room_sheets.css`, `toy_table.css`, `emotes.css`, `v230.css`)
- **`shop.css`**: 상점·뽑기·도감 — v2.7.0 에서 UR/HYR 등급 카드, 10연 결과 그리드(`.gacha-cards-10`), 도감 등급 그룹(`.shop-shelf-group`, `.rar-badge`), 히든 공개 팝업(`.shop-reveal`), `뽑기 전용` 버튼(`.si-btn.locked`) 추가. `backdrop-filter` 등 고비용 효과는 쓰지 않는다.

## 4. 이번(v2.7.0)에 바뀐 것 한눈에
1. **캐릭터 20종 5등급 + 히든**: N6(bear·cat·bunny·penguin·panda·gold_bear) / R5(otter·red_panda·hamster·owl·sheep) / SR4(white_tiger·baby_deer·baby_dragon·koala) / SSR3(golden_lion·baby_phoenix·celestial_dragon) / UR1(starlight_dragon) / **HYR1(celestial_unicorn)** — fox·shiba 제거(옛 DB·스냅샷은 읽을 때 기본 곰으로 정규화).
2. **소품 24종 신규** (모자 7 · 얼굴/안경 8 · 효과 9) — 전부 가챠 전용 R6/SR6/SSR6/UR6.
3. **배경 5종** `bg` 슬롯 추가 — classic_wood(무료 기본)·starry_night(R)·cherry_blossom(SR)·ocean_emerald(SR)·gold_velvet(UR).
4. **경제/가챠**: 승리 +20 / 패배 +5 · 1회 30 / 5연 120 / 10연 200 · 확률 R 65 / SR 24 / SSR 8.5 / UR 2 / HYR 0.5 (N 풀 제외) · 환급 R10/SR25/SSR50/UR100/HYR200 · 10연 SR+ 확정 · 상점 구매는 N 전체 + 유니콘 1,000코인만.
5. **`??? → HYR`**: 미보유 히든은 등급 배지가 `??? · 측정 불가`, 구매/가챠 획득 순간 `HYR` 로 공개(구매 응답 `reveal`, #shop-reveal 팝업, 가챠 결과 배너).
6. 버전 `2.7.0` — `app_core.py APP_VERSION` · `index.html ?v=2.7.0` · `text_ko.js` APP_VERSION·CHANGELOG.

## 5. 검증
- `work/neon-board-fp/run_all.py` — 전체 39개 스위트(회귀 38 + **`test_v270_shop_gacha.py`** 209 checks). `--fast` = `smoke.py` + `test_notice.py` + `test_v270_shop_gacha.py`.
- `work/biggame-web/tests/test_web.py`(47), `tests/js_logic_check.py`(18, 문법 39파일).
