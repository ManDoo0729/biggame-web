#!/usr/bin/env python3
"""빅게임 (구 미니멀 테이블) — 독립 웹 배포판 백엔드 진입점 (Flask + SQLite).

v2.6.0 코드 대분리 — 2,600줄짜리 단일 app.py 를 "고칠 때 파일 하나만 열면 되는" 단위로 나눴다.
  · app_core.py      설정 상수 · 게임 카탈로그 · DB 스키마(init_db) · 식별(ident) · 프로필 · 방 설정 기억(room_prefs)
  · room_core.py     방 코드·좌석·접속(presence)·초대·이모티콘·보상(_award)·턴 진행·방 응답(_build_room_response)·상태 저장
  · routes_rooms.py  Blueprint 'rooms'  로드·프로필·하트비트·접속·초대·방 목록·방 입장/설정/시작/재경기/나가기/이모티콘 라우트
  · routes_econ.py   Blueprint 'econ'   코인·상점·가챠·아바타·일일·닉네임·백업 라우트
  · routes_web.py    Blueprint 'web'    정적 파일 서빙(홈 · css · js · img · favicon) · CORS · server_now_ms 훅
  · game_<id>.py     게임별 서버 규칙 19종 (그대로)
  · js/ · css/       프론트엔드 (index.html 이 로드 순서를 선언)

이 파일은 Flask 앱을 만들고 위 모듈을 하나로 묶기만 한다 — APP_VERSION · /healthz · 실행 진입점.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from flask import Flask, jsonify  # noqa: E402

import app_core  # noqa: E402
import room_core  # noqa: E402
import routes_econ  # noqa: E402
import routes_rooms  # noqa: E402
import routes_web  # noqa: E402

# v2.6.0 — 테스트(harness)가 DATA_DIR 을 바꿔 importlib.reload(app) 하므로 DATA_DIR/DB_PATH 를 여기서 다시 읽는다.
app_core.configure_paths()

# 재노출(exports) — `import app as nb` 하는 기존 코드·테스트가 app.db · app._turn_secs · app.DB_PATH 처럼 그대로 쓰도록.
from app_core import (  # noqa: F401,E402
    APP_VERSION, BASE_DIR, DATA_DIR, DB_PATH, GAME_ORDER, GAME_MODS, GAME_MINS, GAME_CATALOG,
    BOT_LEVELS, TIMER_FACTOR, TIMER_MODES, BOT_NAMES, CODE_CHARS, PRESENCE_TTL, INVITE_TTL,
    DISCONNECT_BADGE_SECS, DISCONNECT_KICK_SECS, PRESENCE_COLORS,
    _turn_secs, _timer_secs_map, _catalog, db, init_db, err, body, _web_client_id, ident,
    clean_name, _profile_name, _profile_payload, _room_settings, _prefs_get, _prefs_save,
    configure_paths,
)
from room_core import (  # noqa: F401,E402
    _new_code, _cleanup_rooms, _players, _reindex, _unique_name, _bot_name, _as_bool,
    _pub_of, _is_ai_uid, _room_of_user, _presence_touch, _expire_invites, _presence_online,
    _remove_from_waiting_room, EMOTE_EMOJIS, EMOTE_COOLDOWN, EMOTE_TTL, _EMOTES, _EMOTE_LAST,
    _EMOTE_LOCK, _emotes_feed, _emotes_add, _resume_deadline, _award, _run_ticks,
    _remaining_seats, _force_finish, _player_alive_at, _player_connected, _player_expired,
    _maintain_room, _mod_view, _build_room_response, _save_state,
)

app = Flask(__name__, static_folder=None)
app.register_blueprint(routes_rooms.bp)
app.register_blueprint(routes_econ.bp)
app.register_blueprint(routes_web.bp)
# after_request 훅 — 등록 순서 그대로 (Flask 는 역순으로 실행: CORS → 서버 시계)
app.after_request(routes_web._inject_server_clock)
app.after_request(routes_web._web_cors)


@app.get("/healthz")
def web_healthz():
    return jsonify({"ok": True, "app": "biggame-web", "version": APP_VERSION})


init_db()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5057")), debug=False)
