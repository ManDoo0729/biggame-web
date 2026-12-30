#!/usr/bin/env python3
"""빅게임 (구 미니멀 테이블) — 독립 웹 배포판 백엔드 (Flask + SQLite).

원본: apps/neon-board/app.py (피클 미니앱용). 이 파일은 work/biggame-web 전용 사본으로,
피클 앱 없이 브라우저에서 바로 접속하는 친구들을 위해 아래를 더한다.
  · X-Client-Id 헤더(브라우저 localStorage UUID) → 고유 플레이어 ID ('web:<uuid>')
  · 정적 파일 서빙 (/ → index.html, /css/*, /js/*) + CORS
  · /healthz (Render 헬스 체크)"""
import hashlib
import json
import os
import random
import sqlite3
import sys
import threading
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from flask import Flask, jsonify, request, send_from_directory  # noqa: E402

import game_common as gc  # noqa: E402
import game_halli  # noqa: E402
import game_quoridor  # noqa: E402
import game_rummi  # noqa: E402
import game_davinci  # noqa: E402
import game_onecard  # noqa: E402
import game_gomoku  # noqa: E402
import game_connect4  # noqa: E402
import game_othello  # noqa: E402
import game_blackjack  # noqa: E402
import game_yacht  # noqa: E402
import game_indian_poker  # noqa: E402
import game_black_white  # noqa: E402
import game_alkkagi  # noqa: E402
import game_spot_diff  # noqa: E402
import game_ox_quiz  # noqa: E402
import game_reaction  # noqa: E402
# v2.2.0 — 신규 2인 전용 게임 2종 (아발로네 클래식 · 로스트 시티)
import game_abalone  # noqa: E402
import game_lost_cities  # noqa: E402
# v2.5.0 — 원카드 7대 업그레이드 · 머핀 타임 초간단 UI (19게임)
# v2.4.0 — 19번째 게임 《머핀 타임》 (2~8인 코믹 카드 배틀)
import game_muffin_time  # noqa: E402
# v2.1.0 — 코인 경제 · 상점 카탈로그 · 캡슐 가챠 (역할별 모듈 분리)
import economy  # noqa: E402
import gacha  # noqa: E402
import shop_data  # noqa: E402

APP_VERSION = "2.5.2"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("DATA_DIR", BASE_DIR)
DB_PATH = os.path.join(DATA_DIR, "neon_board.db")
os.makedirs(DATA_DIR, exist_ok=True)

app = Flask(__name__, static_folder=None)

GAME_ORDER = [
    "quoridor", "indian_poker", "halli", "davinci", "black_white", "onecard", "gomoku",
    "abalone", "lost_cities",
    "rummi", "connect4", "othello", "blackjack",
    "yacht", "alkkagi", "spot_diff", "ox_quiz", "reaction",
    "muffin_time",
]
GAME_MODS = {
    "halli": game_halli,
    "quoridor": game_quoridor,
    "rummi": game_rummi,
    "davinci": game_davinci,
    "onecard": game_onecard,
    "gomoku": game_gomoku,
    "connect4": game_connect4,
    "othello": game_othello,
    "blackjack": game_blackjack,
    "yacht": game_yacht,
    "indian_poker": game_indian_poker,
    "black_white": game_black_white,
    "alkkagi": game_alkkagi,
    "spot_diff": game_spot_diff,
    "ox_quiz": game_ox_quiz,
    "reaction": game_reaction,
    "abalone": game_abalone,
    "lost_cities": game_lost_cities,
    "muffin_time": game_muffin_time,
}
GAME_MINS = {
    "halli": 3,
    "quoridor": 5,
    "rummi": 6,
    "davinci": 5,
    "onecard": 3,
    "gomoku": 3,
    "connect4": 2,
    "othello": 4,
    "blackjack": 2,
    "yacht": 4,
    "indian_poker": 4,
    "black_white": 4,
    "alkkagi": 2,
    "spot_diff": 3,
    "ox_quiz": 3,
    "reaction": 2,
    "abalone": 5,
    "lost_cities": 6,
    "muffin_time": 6,
}
BOT_LEVELS = [
    {"id": "easy", "label": "쉬움"},
    {"id": "normal", "label": "보통"},
    {"id": "hard", "label": "어려움"},
]
TIMER_FACTOR = {"off": 0.0, "fast": 0.6, "normal": 1.0, "slow": 1.6}
TIMER_MODES = [
    {"id": "off", "label": "끔"},
    {"id": "fast", "label": "빠름"},
    {"id": "normal", "label": "보통"},
    {"id": "slow", "label": "여유"},
]
BOT_NAMES = ["테이블봇", "체커", "타일러", "페어", "핍", "다이스"]
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
# v1.9.4 — 온라인 접속 감지 · 온라인 초대
PRESENCE_TTL = 50.0        # 최근 50초 안에 접속(heartbeat/poll)한 사람만 온라인
INVITE_TTL = 120.0         # 초대 유효 시간 2분
# v1.9.6 — 방 안 연결 끊김 감지 · 자동 정리
DISCONNECT_BADGE_SECS = 10.0   # 10초 넘게 응답이 없거나 away 신호가 오면 '연결 끊김' 배지
DISCONNECT_KICK_SECS = 30.0    # 유예 30초를 넘기면 자동 퇴장 · 2인전은 '연결 끊김으로 승리'
PRESENCE_COLORS = ["#C2703D", "#3E7CB1", "#7C5CBF", "#2F8F6B"]


def _turn_secs(game, timer_mode):
    f = TIMER_FACTOR.get(timer_mode, 1.0)
    if f <= 0:
        return 0
    base = GAME_MODS[game].BASE_TIMER
    floor = 5 if game == "halli" else 6
    return max(floor, int(round(base * f)))


def _timer_secs_map(game, settings=None):
    """v1.9.2 — 방 타이머 설정(끔/빠름/보통/여유)별 '실제 서버 턴 제한 초'.
    할리갈리는 게임 설정 turnSecs(기본 6초)를 방 모드 비율로 환산해 실제 값을 돌려준다."""
    out = {}
    for mode in TIMER_MODES:
        mid = mode["id"]
        if mid == "off":
            out[mid] = 0
            continue
        secs = _turn_secs(game, mid)
        if game == "halli":
            base_set = 6
            if isinstance(settings, dict):
                try:
                    base_set = int(settings.get("turnSecs") or 6)
                except Exception:
                    base_set = 6
            denom = max(1, _turn_secs("halli", "normal"))
            if base_set != denom:
                secs = max(1, int(round(base_set * secs / float(denom))))
        out[mid] = int(secs)
    return out


def _catalog():
    out = []
    for gid in GAME_ORDER:
        m = GAME_MODS[gid]
        out.append(
            {
                "id": gid,
                "name": m.NAME,
                "tag": m.TAG,
                "desc": m.DESC,
                "icon": m.ICON,
                "color": m.COLOR,
                "min": m.MIN_PLAYERS,
                "max": m.MAX_PLAYERS,
                "counts": [n for n in range(m.MIN_PLAYERS, m.MAX_PLAYERS + 1) if m.valid_count(n)],
                "mins": GAME_MINS.get(gid, 3),
                "baseTimer": m.BASE_TIMER,
                "timerSecs": _timer_secs_map(gid),
                "rules": list(m.RULES),
                "settings": list(getattr(m, "SETTINGS", [])) + list(gc.COMMON_SETTINGS),
                "simul": bool(getattr(m, "SIMULTANEOUS", False)),
            }
        )
    return out


GAME_CATALOG = _catalog()

# ---------------------------------------------------------------- database

def db():
    conn = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=10000")
    return conn


def init_db():
    conn = db()
    try:
        conn.execute("PRAGMA journal_mode=WAL")
    except Exception:
        pass
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS profiles (
            user_id TEXT PRIMARY KEY,
            nickname TEXT NOT NULL DEFAULT '플레이어',
            wins INTEGER NOT NULL DEFAULT 0,
            losses INTEGER NOT NULL DEFAULT 0,
            streak INTEGER NOT NULL DEFAULT 0,
            best_streak INTEGER NOT NULL DEFAULT 0,
            played INTEGER NOT NULL DEFAULT 0,
            updated_at REAL NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS game_stats (
            user_id TEXT NOT NULL,
            game TEXT NOT NULL,
            wins INTEGER NOT NULL DEFAULT 0,
            losses INTEGER NOT NULL DEFAULT 0,
            played INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, game)
        );
        CREATE TABLE IF NOT EXISTS rooms (
            code TEXT PRIMARY KEY,
            game TEXT NOT NULL,
            host TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'waiting',
            timer TEXT NOT NULL DEFAULT 'normal',
            settings TEXT NOT NULL DEFAULT '{}',
            bot_level TEXT NOT NULL DEFAULT 'normal',
            state TEXT NOT NULL DEFAULT '{}',
            rev INTEGER NOT NULL DEFAULT 0,
            created_at REAL NOT NULL DEFAULT 0,
            updated REAL NOT NULL DEFAULT 0,
            is_public INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS presence (
            user_id TEXT PRIMARY KEY,
            pub TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL DEFAULT '플레이어',
            color TEXT NOT NULL DEFAULT '#C2703D',
            status TEXT NOT NULL DEFAULT 'lobby',
            room_code TEXT NOT NULL DEFAULT '',
            last_seen REAL NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS invites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_user TEXT NOT NULL,
            from_name TEXT NOT NULL DEFAULT '',
            to_user TEXT NOT NULL,
            room_code TEXT NOT NULL,
            game_id TEXT NOT NULL DEFAULT '',
            created_at REAL NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending'
        );
        CREATE TABLE IF NOT EXISTS room_players (
            code TEXT NOT NULL,
            pid TEXT NOT NULL,
            name TEXT NOT NULL,
            seat INTEGER NOT NULL DEFAULT 0,
            bot INTEGER NOT NULL DEFAULT 0,
            joined REAL NOT NULL DEFAULT 0,
            rematch INTEGER NOT NULL DEFAULT 0,
            seen REAL NOT NULL DEFAULT 0,
            away INTEGER NOT NULL DEFAULT 0,
            away_at REAL NOT NULL DEFAULT 0,
            left INTEGER NOT NULL DEFAULT 0,
            in_waiting INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (code, pid)
        );
        CREATE TABLE IF NOT EXISTS room_prefs (
            user_id TEXT NOT NULL,
            game TEXT NOT NULL,
            settings TEXT NOT NULL DEFAULT '{}',
            timer TEXT NOT NULL DEFAULT 'normal',
            bot_level TEXT NOT NULL DEFAULT 'normal',
            updated_at REAL NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, game)
        );
        """
    )
    # 기존 DB 마이그레이션: 설정·봇 난이도 컬럼
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(rooms)")}
    if "settings" not in cols:
        try:
            conn.execute("ALTER TABLE rooms ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'")
        except Exception:
            pass
    if "bot_level" not in cols:
        try:
            conn.execute("ALTER TABLE rooms ADD COLUMN bot_level TEXT NOT NULL DEFAULT 'normal'")
        except Exception:
            pass
    if "is_public" not in cols:
        try:
            conn.execute("ALTER TABLE rooms ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1")
        except Exception:
            pass
    try:
        conn.execute("CREATE INDEX IF NOT EXISTS idx_invites_to ON invites(to_user, status)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_invites_room ON invites(room_code, status)")
    except Exception:
        pass
    pcols = {r["name"] for r in conn.execute("PRAGMA table_info(room_players)")}
    if "left" not in pcols:
        try:
            conn.execute("ALTER TABLE room_players ADD COLUMN left INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass
    if "in_waiting" not in pcols:
        try:
            conn.execute("ALTER TABLE room_players ADD COLUMN in_waiting INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass
    if "away" not in pcols:
        try:
            conn.execute("ALTER TABLE room_players ADD COLUMN away INTEGER NOT NULL DEFAULT 0")
        except Exception:
            pass
    if "away_at" not in pcols:
        try:
            conn.execute("ALTER TABLE room_players ADD COLUMN away_at REAL NOT NULL DEFAULT 0")
        except Exception:
            pass
    # v2.1.0 — 코인 경제 · 서명 스냅샷 백업 테이블 (economy.py)
    economy.init_db(conn)
    conn.close()


# ---------------------------------------------------------------- helpers

def err(msg, status=400):
    return jsonify({"ok": False, "error": msg}), status


def body():
    return request.get_json(silent=True) or {}


def _web_client_id():
    """독립 웹 어댑터 — 브라우저가 localStorage 에 저장한 UUID 를 X-Client-Id 헤더로 보낸다.
    (헤더가 없으면 ?client_id= / 본문 client_id / nb_cid 쿠키 순으로 찾는다)"""
    cid = request.headers.get("X-Client-Id")
    if not cid:
        cid = request.args.get("client_id") or body().get("client_id") or request.cookies.get("nb_cid")
    if not cid:
        return ""
    cid = "".join(ch for ch in str(cid) if ch.isalnum() or ch in "-_")[:48]
    return cid


def ident():
    """Returns (uid, role, is_guest).
    우선순위: X-User(피클 앱이 넣어 주는 신뢰 헤더) → X-Client-Id(독립 웹 브라우저 UUID)
    → 기존 guest 폴백(player_id)."""
    uid = request.headers.get("X-User")
    role = request.headers.get("X-User-Role", "")
    if uid:
        return uid, role, False
    wid = _web_client_id()
    if wid:
        return "web:" + wid, "web", False
    d = body()
    gid = (
        request.args.get("player_id")
        or d.get("player_id")
        or request.headers.get("X-Guest-Id")
        or "local-player"
    )
    gid = "".join(ch for ch in str(gid) if ch.isalnum() or ch in "-_")[:40] or "local"
    return "guest:" + gid, "", True


def clean_name(raw):
    if raw is None:
        return None
    s = str(raw)
    s = "".join(ch for ch in s if ch.isprintable() and ch not in "\u200b\u200d\ufeff")
    s = " ".join(s.split()).strip()
    if not s:
        return None
    return s[:12]


def _profile_name(conn, uid):
    row = conn.execute("SELECT nickname FROM profiles WHERE user_id=?", (uid,)).fetchone()
    if row and row["nickname"]:
        return row["nickname"]
    return "플레이어"


def _profile_payload(conn, uid):
    row = conn.execute("SELECT * FROM profiles WHERE user_id=?", (uid,)).fetchone()
    per = {g: {"wins": 0, "losses": 0, "played": 0} for g in GAME_ORDER}
    for r in conn.execute("SELECT game, wins, losses, played FROM game_stats WHERE user_id=?", (uid,)):
        if r["game"] in per:
            per[r["game"]] = {"wins": r["wins"], "losses": r["losses"], "played": r["played"]}
    # v2.1.0 — 내 코인 잔액 · 장착 아바타 (첫 조회 시 웰컴 +150 계정 생성)
    try:
        acc = economy.account_dict(economy.ensure_account(conn, uid, time.time()))
    except Exception:
        acc = economy.account_dict(None)
    coins = acc["coins"]
    avatar = economy.avatar_of(acc)
    if row is None:
        return {
            "id": uid,
            "name": "플레이어",
            "wins": 0,
            "losses": 0,
            "streak": 0,
            "best": 0,
            "played": 0,
            "perGame": per,
            "guest": uid.startswith("guest:"),
            "coins": coins,
            "avatar": avatar,
        }
    return {
        "id": uid,
        "name": row["nickname"],
        "wins": row["wins"],
        "losses": row["losses"],
        "streak": row["streak"],
        "best": row["best_streak"],
        "played": row["played"],
        "perGame": per,
        "guest": uid.startswith("guest:"),
        "coins": coins,
        "avatar": avatar,
    }


def _room_settings(mod, raw, patch=None):
    """저장된 방 설정을 스키마로 정규화하고, patch 가 있으면 검증해 합친다. (오류 시 None)"""
    schema = list(getattr(mod, "SETTINGS", []) or []) + list(gc.COMMON_SETTINGS)
    base = gc.norm_settings(schema, raw if isinstance(raw, dict) else {})
    if patch is None:
        return base
    if not isinstance(patch, dict):
        return None
    by_id = {item["id"]: item for item in schema}
    for k, v in patch.items():
        item = by_id.get(k)
        if item is None:
            continue
        if item.get("type") == "choice":
            allowed = [o["v"] for o in item.get("options", [])]
            if v not in allowed or isinstance(item.get("default"), bool) != isinstance(v, bool):
                return None
            base[k] = v
        elif item.get("type") == "toggle":
            if isinstance(v, str):
                v = v.lower() in ("1", "true", "on", "yes")
            base[k] = bool(v)
    return base


def _prefs_get(conn, uid, game):
    """v2.5.2 — 이 사람이 그 게임 대기방에서 마지막으로 고른 방 설정(기억한 값). 없으면 None."""
    row = conn.execute("SELECT * FROM room_prefs WHERE user_id=? AND game=?", (uid, game)).fetchone()
    if row is None:
        return None
    try:
        st = json.loads(row["settings"]) if row["settings"] else {}
    except Exception:
        st = {}
    return {
        "settings": st if isinstance(st, dict) else {},
        "timer": row["timer"],
        "bot_level": row["bot_level"],
    }


def _prefs_save(conn, uid, game, settings, timer, bot_level, now):
    """v2.5.2 — 방 설정을 (사용자, 게임) 별로 기억해 둔다. 방을 닫고 다시 만들어도 설정이 그대로 유지된다."""
    if not uid or not game:
        return
    payload = settings if isinstance(settings, str) else json.dumps(settings or {}, ensure_ascii=False)
    conn.execute(
        "INSERT INTO room_prefs(user_id, game, settings, timer, bot_level, updated_at) VALUES(?,?,?,?,?,?) "
        "ON CONFLICT(user_id, game) DO UPDATE SET settings=excluded.settings, timer=excluded.timer, "
        "bot_level=excluded.bot_level, updated_at=excluded.updated_at",
        (uid, game, payload, timer if timer in TIMER_FACTOR else "normal",
         bot_level if bot_level in ("easy", "normal", "hard") else "normal", now),
    )


def _new_code(conn):
    for _ in range(40):
        c = "".join(random.choice(CODE_CHARS) for _ in range(4))
        if not conn.execute("SELECT 1 FROM rooms WHERE code=?", (c,)).fetchone():
            return c
    return "".join(random.choice(CODE_CHARS) for _ in range(5))


def _cleanup_rooms(conn, now):
    conn.execute("DELETE FROM room_players WHERE code IN (SELECT code FROM rooms WHERE (status='over' AND updated < ?) OR (status='waiting' AND updated < ?) OR updated < ?)",
                 (now - 1800, now - 7200, now - 21600))
    conn.execute("DELETE FROM rooms WHERE (status='over' AND updated < ?) OR (status='waiting' AND updated < ?) OR updated < ?",
                 (now - 1800, now - 7200, now - 21600))
    conn.execute("DELETE FROM presence WHERE last_seen < ?", (now - 3600,))
    conn.execute("DELETE FROM invites WHERE created_at < ?", (now - 7200,))


def _players(conn, code):
    return conn.execute("SELECT * FROM room_players WHERE code=? ORDER BY seat, joined", (code,)).fetchall()


def _reindex(conn, code):
    rows = _players(conn, code)
    for i, r in enumerate(rows):
        if r["seat"] != i:
            conn.execute("UPDATE room_players SET seat=? WHERE code=? AND pid=?", (i, code, r["pid"]))


def _unique_name(rows, name):
    names = {r["name"] for r in rows}
    if name not in names:
        return name
    for k in range(2, 10):
        cand = f"{name}{k}"
        if cand not in names:
            return cand
    return name


def _bot_name(rows):
    names = {r["name"] for r in rows}
    for b in BOT_NAMES:
        if b not in names:
            return b
    return "테이블봇" + str(len(rows) + 1)


# ---------------------------------------------------------------- online presence · invites (v1.9.4)

def _as_bool(v, default=True):
    if v is None:
        return default
    if isinstance(v, str):
        return v.strip().lower() in ("1", "true", "on", "yes")
    return bool(v)


def _pub_of(uid):
    """다른 유저에게 보여 주는 익명 공개 키 — 실제 user_id(X-User / X-Client-Id)는 절대 노출하지 않는다."""
    return hashlib.sha1(("nb-pub:" + str(uid)).encode("utf-8")).hexdigest()[:12]


def _is_ai_uid(uid):
    """v2.0.0 — AI(봇) 계정 식별. presence · 온라인 유저 목록 · 초대 시트 · 공개 방 인원 집계에서
    실제 사람만 보이게 AI 를 전부 제외한다 (bot / bot-0-123 / ai_ / ai- / is_ai 등)."""
    s = str(uid or "").strip().lower()
    if not s:
        return False
    if s == "ai" or s.startswith(("bot", "ai_", "ai-", "ai:", "ai/")):
        return True
    if ":bot" in s or "-bot" in s or ":ai" in s or "_ai" in s or "is_ai" in s or "_bot" in s:
        return True
    return False


def _room_of_user(conn, uid, now=None):
    """이 사용자가 지금 들어가 있는 방(가장 최근 것)을 찾아 presence 상태로 돌려준다."""
    if not uid:
        return None
    row = conn.execute(
        "SELECT r.code, r.status, r.game, r.updated, p.in_waiting, p.left "
        "FROM room_players p JOIN rooms r ON r.code = p.code "
        "WHERE p.pid=? AND p.bot=0 ORDER BY r.updated DESC LIMIT 1",
        (uid,),
    ).fetchone()
    if row is None or row["left"]:
        return None
    if row["status"] == "playing":
        if row["in_waiting"]:
            return {"code": row["code"], "status": "waiting", "game": row["game"]}
        return {"code": row["code"], "status": "playing", "game": row["game"]}
    if row["status"] in ("waiting", "over"):
        return {"code": row["code"], "status": "waiting", "game": row["game"]}
    return None


def _presence_touch(conn, uid, now=None, name=None):
    """접속 중 표시 갱신 — status/room_code 는 지금 들어가 있는 방에서 자동으로 정한다."""
    if not uid or uid == "guest:local-player" or _is_ai_uid(uid):
        return None
    now = time.time() if now is None else now
    if not name:
        prow = conn.execute("SELECT nickname FROM profiles WHERE user_id=?", (uid,)).fetchone()
        name = (prow["nickname"] if prow and prow["nickname"] else None) or "플레이어"
    name = clean_name(name) or "플레이어"
    info = _room_of_user(conn, uid, now)
    status = info["status"] if info else "lobby"
    room_code = info["code"] if info else ""
    color = PRESENCE_COLORS[sum(ord(ch) for ch in str(uid)) % len(PRESENCE_COLORS)]
    conn.execute(
        "INSERT INTO presence(user_id, pub, name, color, status, room_code, last_seen) VALUES(?,?,?,?,?,?,?) "
        "ON CONFLICT(user_id) DO UPDATE SET pub=excluded.pub, name=excluded.name, color=excluded.color, "
        "status=excluded.status, room_code=excluded.room_code, last_seen=excluded.last_seen",
        (uid, _pub_of(uid), name, color, status, room_code, now),
    )
    return {"name": name, "status": status, "color": color}


def _expire_invites(conn, now):
    conn.execute("UPDATE invites SET status='expired' WHERE status='pending' AND created_at < ?", (now - INVITE_TTL,))


def _presence_online(conn, now):
    rows = conn.execute(
        "SELECT user_id, pub, name, color, status, room_code, last_seen FROM presence WHERE last_seen >= ? ORDER BY last_seen DESC",
        (now - PRESENCE_TTL,),
    ).fetchall()
    # v2.0.0 — AI(봇) 계정은 온라인 목록에서 전부 제외 (실제 사람만)
    return [r for r in rows if not _is_ai_uid(r["user_id"])]


def _remove_from_waiting_room(conn, code, uid, now):
    """다른 대기방에 남아 있던 자리를 정리한다(방에 사람이 없으면 방을 닫고, 방장은 넘긴다)."""
    conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, uid))
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        return
    rest = _players(conn, code)
    active = [p for p in rest if not p["left"]]
    humans = [p for p in active if not p["bot"]] or active
    if not humans:
        conn.execute("DELETE FROM room_players WHERE code=?", (code,))
        conn.execute("DELETE FROM rooms WHERE code=?", (code,))
        return
    if r["host"] == uid:
        conn.execute("UPDATE rooms SET host=? WHERE code=?", (humans[0]["pid"], code))
    _reindex(conn, code)
    conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))


# ---------------------------------------------------------------- emotes (v1.9.2)
# 같은 방 친구 모두에게 보이는 경량 이모티콘·퀵채팅 버퍼 (메모리, 1초 쿨다운).
EMOTE_EMOJIS = ["😂", "😏", "😜", "😱", "👏", "🔥", "😭", "🤣"]
EMOTE_COOLDOWN = 1.0
EMOTE_TTL = 6.0
_EMOTES = {}       # code -> {"seq": int, "items": [emote, ...]}
_EMOTE_LAST = {}   # (code, pid) -> 마지막 전송 시각
_EMOTE_LOCK = threading.Lock()


def _emotes_feed(code, now=None):
    now = time.time() if now is None else now
    with _EMOTE_LOCK:
        buf = _EMOTES.get(code)
        if not buf:
            return []
        items = [e for e in buf["items"] if now - e["at"] <= EMOTE_TTL]
        buf["items"] = items
        return [dict(e) for e in items]


def _emotes_add(code, seat, pid, name, kind, value, now):
    with _EMOTE_LOCK:
        buf = _EMOTES.setdefault(code, {"seq": 0, "items": []})
        buf["seq"] += 1
        ent = {"seq": buf["seq"], "seat": seat, "pid": pid, "name": name, "kind": kind, "value": value, "at": now}
        buf["items"] = [e for e in buf["items"] if now - e["at"] <= EMOTE_TTL][-15:] + [ent]
        _EMOTE_LAST[(code, pid)] = now
        return ent


def _resume_deadline(state, seat, now, secs):
    """auto 대행이던 자리를 사람이 되찾을 때, 자기 차례면 남은 시간을 새로 채워 준다."""
    if state.get("phase") != "playing" or secs is None or secs <= 0:
        return
    if state.get("turn") == seat:
        state["deadline"] = now + secs


# ---------------------------------------------------------------- game flow

def _award(conn, state, code=None):
    if state.get("awarded"):
        return
    state["awarded"] = True
    game = state.get("game")
    now = time.time()
    winners = state.get("winners")
    draws = set(state.get("draws") or [])
    # v2.1.0 — 코인 정산: 승리 +50 · 완주(패배/무승부) +20 (같은 판 중복 지급은 economy 원장이 차단)
    rewards = state.get("rewards") if isinstance(state.get("rewards"), dict) else {}
    match = state.get("match") or state.get("round") or 1
    for seat, p in enumerate(state.get("players", [])):
        if p.get("bot"):
            continue
        uid = p.get("pid")
        if not uid:
            continue
        if isinstance(winners, list):
            won = seat in winners
        else:
            won = state.get("winner") == seat
        is_draw = seat in draws
        w_inc = 0 if is_draw else (1 if won else 0)
        l_inc = 0 if is_draw else (0 if won else 1)
        row = conn.execute("SELECT * FROM profiles WHERE user_id=?", (uid,)).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO profiles(user_id, nickname, wins, losses, streak, best_streak, played, updated_at) VALUES(?,?,?,?,?,?,?,?)",
                (uid, p.get("name") or "플레이어", w_inc, l_inc, w_inc, w_inc, 1, now),
            )
        else:
            if is_draw:
                streak = row["streak"]
                best = row["best_streak"]
            elif won:
                streak = row["streak"] + 1
                best = max(row["best_streak"], streak)
            else:
                streak = 0
                best = row["best_streak"]
            conn.execute(
                "UPDATE profiles SET wins=wins+?, losses=losses+?, streak=?, best_streak=?, played=played+1, updated_at=? WHERE user_id=?",
                (w_inc, l_inc, streak, best, now, uid),
            )
        conn.execute(
            "INSERT INTO game_stats(user_id, game, wins, losses, played) VALUES(?,?,?,?,1) "
            "ON CONFLICT(user_id, game) DO UPDATE SET wins=wins+excluded.wins, losses=losses+excluded.losses, played=played+1",
            (uid, game, w_inc, l_inc),
        )
        try:
            rr = economy.award_game(conn, uid, code, int(state.get("round") or 1), bool(won and not is_draw), now, match=match)
            if rr.get("granted"):
                rewards[uid] = {"amount": int(rr["granted"]), "kind": rr.get("kind") or ("win" if (won and not is_draw) else "finish")}
        except Exception:
            pass
    if rewards:
        state["rewards"] = rewards


def _run_ticks(conn, room_row, state, now):
    mod = GAME_MODS[state["game"]]
    secs = _turn_secs(state["game"], room_row["timer"])
    rng = random.Random()
    changed = False
    for _ in range(60):
        c = mod.tick(state, now, secs, rng)
        if not c:
            break
        changed = True
        if state.get("phase") == "over":
            break
    if state.get("phase") == "over":
        _award(conn, state, room_row["code"])
        conn.execute("UPDATE rooms SET status='over' WHERE code=?", (room_row["code"],))
    return changed


def _remaining_seats(conn, code, st):
    """게임 상태의 좌석 중 아직 게임에 남아 있는(나가지도, 대기방으로 빠지지도 않은) seat 목록."""
    out_pids = {p["pid"] for p in _players(conn, code) if p["left"] or p["in_waiting"]}
    return [i for i, p in enumerate(st.get("players") or []) if p.get("pid") not in out_pids]


def _force_finish(conn, code, st, winner, now, reason, by_seat=None, by_name=None, left_seat=None, left_name=None):
    """v1.9.3 — 2인전 중 한 명이 나가거나(opponent_left) 포기(forfeit)하면 게임을 즉시 종료한다."""
    n = len(st.get("players") or [])
    st["phase"] = "over"
    st["turn"] = None
    st["winner"] = winner
    st["winners"] = [winner] if winner is not None else []
    st["ranking"] = ([winner] if winner is not None else []) + [i for i in range(n) if i != winner]
    st["deadline"] = 0.0
    st["bot_due"] = 0.0
    st["over_at"] = now
    st["reason"] = reason
    st["awarded"] = False
    if by_seat is not None:
        st["forfeit_by"] = by_seat
    if by_name is not None:
        st["forfeit_name"] = by_name
    if left_seat is not None:
        st["left_seat"] = left_seat
    if left_name is not None:
        st["left_name"] = left_name
    if reason == "forfeit":
        st["over_label"] = "%s님이 포기했습니다!" % (by_name or "상대")
    elif reason == "opponent_left":
        st["over_label"] = "%s님이 나갔어요 · 게임 종료" % (left_name or "상대")
    elif reason == "disconnected":
        st["over_label"] = "연결 끊김으로 승리!"
    gc.fx(st, "win", seat=winner)
    gc.log(st, st.get("over_label") or "게임 종료")
    _award(conn, st, code)
    conn.execute(
        "UPDATE rooms SET status='over', state=?, updated=?, rev=rev+1 WHERE code=?",
        (json.dumps(st, separators=(",", ":"), ensure_ascii=False), now, code),
    )


# ---------------------------------------------------------------- v1.9.6: 연결 끊김 · 자동 정리 · 재접속 복귀

def _player_alive_at(p):
    return max(float(p["seen"] or 0), float(p["away_at"] or 0))


def _player_connected(p, now):
    """대기방·게임 화면의 '연결됨' 여부 — away 신호가 있거나 10초 넘게 응답이 없으면 False."""
    if p["bot"]:
        return True
    if p["away"]:
        return False
    return (now - float(p["seen"] or 0)) < DISCONNECT_BADGE_SECS


def _player_expired(p, now):
    """유예(30초)를 넘겨 자동 정리 대상이 된 사람인지 (봇 · 이미 나감 · 대기방 대기 제외)."""
    if p["bot"] or p["left"] or p["in_waiting"]:
        return False
    return (now - _player_alive_at(p)) >= DISCONNECT_KICK_SECS


def _maintain_room(conn, code, now):
    """유령 유저 정리 — 대기방 자동 퇴장·방장 승계·빈 방 정리, 게임 중 2인전 연결 끊김 승리, 3~4인전 계속 진행."""
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        return False
    expired = [p for p in _players(conn, code) if _player_expired(p, now)]
    if not expired:
        return False
    if r["status"] == "waiting":
        for p in expired:
            conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, p["pid"]))
        rest = _players(conn, code)
        humans = [p for p in rest if not p["bot"]]
        if not humans:
            # 사람이 아무도 안 남은 빈 방은 정리한다
            conn.execute("DELETE FROM room_players WHERE code=?", (code,))
            conn.execute("DELETE FROM rooms WHERE code=?", (code,))
            return True
        if not any(p["pid"] == r["host"] for p in rest):
            # 방장이 끊겨 나가면 남은 사람 중 다음 사람에게 방장 자동 승계
            conn.execute("UPDATE rooms SET host=? WHERE code=?", (humans[0]["pid"], code))
        _reindex(conn, code)
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
        return True
    if r["status"] == "playing":
        try:
            st = json.loads(r["state"]) if r["state"] else {}
        except Exception:
            st = {}
        if st.get("phase") != "playing":
            for p in expired:
                conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, p["pid"]))
            return True
        seats = []
        for p in expired:
            seats.append(gc.seat_of(st, p["pid"]))
            conn.execute("UPDATE room_players SET left=1, in_waiting=0, rematch=1 WHERE code=? AND pid=?", (code, p["pid"]))
            if r["host"] == p["pid"]:
                others = [q for q in _players(conn, code) if q["pid"] != p["pid"] and not q["bot"] and not q["left"]]
                if not others:
                    others = [q for q in _players(conn, code) if q["pid"] != p["pid"] and not q["left"]]
                if others:
                    conn.execute("UPDATE rooms SET host=? WHERE code=?", (others[0]["pid"], code))
        remaining = _remaining_seats(conn, code, st)
        if len(remaining) <= 1:
            # 2인전(또는 3~4인전에서 한 명만 남았을 때) — 연결 끊김으로 승리 처리 (무한 대기 방지)
            winner = remaining[0] if remaining else None
            p0 = expired[0]
            _force_finish(conn, code, st, winner, now, "disconnected",
                          left_seat=seats[0] if seats else None, left_name=p0["name"])
        else:
            # 3~4인전 — 남은 2명 이상 계속 진행 (끊긴 자리는 AI 대행)
            auto = st.setdefault("auto", [])
            for seat in seats:
                if seat is not None and seat not in auto:
                    auto.append(seat)
            _save_state(conn, code, st, now)
        return True
    return False


def _mod_view(mod, state, seat, now):
    """v1.9.9 — 게임 모듈 view(). VIEW_TAKES_NOW=True 인 모듈(할리갈리)은 서버 시각을 함께 받아
    예약 공개(reveal_at_ms) 전에는 카드 앞면·합계를 내려주지 않는다."""
    if getattr(mod, "VIEW_TAKES_NOW", False):
        return mod.view(state, seat, now)
    return mod.view(state, seat)


def _build_room_response(conn, code, uid, now=None):
    now = time.time() if now is None else now
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        return {"ok": False, "error": "방을 찾을 수 없습니다"}
    pl = _players(conn, code)
    mod = GAME_MODS[r["game"]]
    try:
        state = json.loads(r["state"]) if r["state"] else {}
    except Exception:
        state = {}
    mine = next((p for p in pl if p["pid"] == uid), None)
    seat = None
    if state.get("players"):
        seat = gc.seat_of(state, uid)
    elif mine is not None:
        seat = mine["seat"]
    # v2.1.0 — 사람 플레이어의 장착 아바타 {skin, hat, face, acc} 를 함께 내려 준다 (봇은 None → 토이 폴백)
    avs = economy.avatars_for(conn, [p["pid"] for p in pl if not p["bot"]])
    you = {
        "pid": uid,
        "seat": seat,
        "host": r["host"] == uid,
        "name": mine["name"] if mine is not None else None,
        "inRoom": mine is not None,
        "left": bool(mine["left"]) if mine is not None else False,
        "inWaiting": bool(mine["in_waiting"]) if mine is not None else False,
        "isBot": False,
        "avatar": avs.get(uid) or dict(shop_data.DEFAULT_AVATAR),
    }
    # v2.1.0 — 이 판에서 받은 코인 보상 (+50 승리 / +20 완주) — 결과 시트 배지용
    if isinstance(state, dict):
        rmap = state.get("rewards")
        if isinstance(rmap, dict) and rmap.get(uid):
            you["reward"] = rmap[uid]
    try:
        raw_settings = json.loads(r["settings"]) if r["settings"] else {}
    except Exception:
        raw_settings = {}
    room_settings = _room_settings(mod, raw_settings) or {}
    resp = {
        "ok": True,
        "code": r["code"],
        "game": r["game"],
        "status": r["status"],
        "host": r["host"],
        "isPublic": bool(r["is_public"]),
        "timer": r["timer"],
        "settings": room_settings,
        "timerSecs": _timer_secs_map(r["game"], room_settings),
        "emotes": _emotes_feed(r["code"], now),
        "botLevel": r["bot_level"] if r["bot_level"] in ("easy", "normal", "hard") else "normal",
        "turnSecs": _turn_secs(r["game"], r["timer"]),
        "you": you,
        "players": [
            {
                "seat": p["seat"],
                "pid": p["pid"],
                "name": p["name"],
                "bot": bool(p["bot"]),
                "online": bool(p["bot"]) or (now - (p["seen"] or 0) < 12),
                "connected": _player_connected(p, now),
                "away": bool(p["away"]),
                "rematch": bool(p["rematch"]),
                "left": bool(p["left"]),
                "inWaiting": bool(p["in_waiting"]),
                "isHost": p["pid"] == r["host"],
                "isMe": p["pid"] == uid,
                "avatar": avs.get(p["pid"]) if not p["bot"] else None,
            }
            for p in pl
        ],
        "minPlayers": mod.MIN_PLAYERS,
        "maxPlayers": mod.MAX_PLAYERS,
        "validCount": bool(mod.valid_count(len(pl))),
        "rev": r["rev"],
        "serverNow": now,
        "ver": APP_VERSION,   # v2.5.1 — 클라이언트가 새 배포를 감지해 새로고침
    }
    # v1.9.3 — 지금 게임을 굴러가고 있는 인원(나갔거나 대기방으로 빠진 사람 제외)
    if r["status"] == "playing" and state.get("players"):
        out_pids = {p["pid"] for p in pl if p["left"] or p["in_waiting"]}
        resp["playingCount"] = sum(1 for p in state["players"] if p.get("pid") not in out_pids)
    else:
        resp["playingCount"] = 0
    if state.get("phase"):
        resp["state"] = _mod_view(mod, state, seat, now)
    else:
        resp["state"] = None
    return resp


def _save_state(conn, code, state, now, bump=True):
    if bump:
        conn.execute(
            "UPDATE rooms SET state=?, updated=?, rev=rev+1 WHERE code=?",
            (json.dumps(state, separators=(",", ":"), ensure_ascii=False), now, code),
        )
    else:
        conn.execute(
            "UPDATE rooms SET state=?, updated=? WHERE code=?",
            (json.dumps(state, separators=(",", ":"), ensure_ascii=False), now, code),
        )


# ---------------------------------------------------------------- routes: load / profile

@app.get("/api/load")
def api_load():
    # v1.9.4 — 앱을 열 때(load)도 접속 중으로 표시한다. (앱 자체 호출처럼 사용자를 모르는 경우는 기록하지 않는다)
    uid, role, guest = ident()
    if uid and uid != "guest:local-player":
        now = time.time()
        conn = db()
        try:
            conn.execute("BEGIN IMMEDIATE")
            _presence_touch(conn, uid, now)
            conn.commit()
        finally:
            conn.close()
    return jsonify(
        {
            "ok": True,
            "app": "neon-board",
            "version": APP_VERSION,
            "title": "빅게임",
            "games": GAME_CATALOG,
            "timerModes": TIMER_MODES,
            "botLevels": BOT_LEVELS,
            "defaultTimer": "normal",
            "shop": shop_data.public_catalog(),
        }
    )


@app.get("/api/profile")
def api_profile_get():
    uid, role, guest = ident()
    conn = db()
    p = _profile_payload(conn, uid)
    conn.close()
    return jsonify({"ok": True, "profile": p})


@app.post("/api/profile")
def api_profile_set():
    uid, role, guest = ident()
    d = body()
    name = clean_name(d.get("name"))
    if not name:
        return err("닉네임은 1~12자로 입력해 주세요")
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    conn.execute(
        "INSERT INTO profiles(user_id, nickname, updated_at) VALUES(?,?,?) "
        "ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname, updated_at=excluded.updated_at",
        (uid, name, now),
    )
    conn.execute("UPDATE room_players SET name=? WHERE pid=? AND bot=0", (name, uid))
    conn.execute("UPDATE presence SET name=? WHERE user_id=?", (name, uid))
    p = _profile_payload(conn, uid)
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "profile": p})


# ---------------------------------------------------------------- routes: online (v1.9.4)

@app.get("/api/heartbeat")
@app.post("/api/heartbeat")
def api_heartbeat():
    """v1.9.4 — 접속 중 표시(last_seen) 갱신. 페이지가 20초마다 조용히 불러 온다."""
    uid, role, guest = ident()
    now = time.time()
    info = None
    if uid and uid != "guest:local-player":
        conn = db()
        try:
            conn.execute("BEGIN IMMEDIATE")
            info = _presence_touch(conn, uid, now)
            _expire_invites(conn, now)
            conn.commit()
        finally:
            conn.close()
    return jsonify({"ok": True, "online": True, "presence": info, "serverNow": now})


@app.get("/api/presence")
def api_presence():
    """v1.9.4 — 지금 온라인(최근 50초 이내)인 다른 유저 목록.
    · 본인 · 이미 같은 방에 있는 인원 · 만료 유저는 제외
    · 실제 user_id 대신 익명 공개키(pub)만 내려 준다"""
    uid, role, guest = ident()
    now = time.time()
    room = (request.args.get("room") or "").upper().strip()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    _expire_invites(conn, now)
    rows = _presence_online(conn, now)
    ctx_room = room
    if not ctx_room and uid and uid != "guest:local-player":
        info = _room_of_user(conn, uid, now)
        ctx_room = info["code"] if info else ""
    same_pids = set()
    invited = set()
    if ctx_room:
        rr = conn.execute("SELECT code FROM rooms WHERE code=? AND status='waiting'", (ctx_room,)).fetchone()
        if rr is not None:
            same_pids = {p["pid"] for p in _players(conn, ctx_room) if not p["bot"]}
            for iv in conn.execute(
                "SELECT to_user FROM invites WHERE room_code=? AND status='pending' AND created_at >= ?",
                (ctx_room, now - INVITE_TTL),
            ):
                invited.add(iv["to_user"])
    out = []
    vis = []
    for r in rows:
        if r["user_id"] == uid:
            continue
        if r["user_id"] in same_pids:
            continue
        if _is_ai_uid(r["user_id"]):
            continue
        vis.append(r)
    avs = economy.avatars_for(conn, [r["user_id"] for r in vis])
    for r in vis:
        out.append(
            {
                "id": r["pub"],
                "name": r["name"],
                "color": r["color"],
                "status": r["status"] if r["status"] in ("lobby", "waiting", "playing") else "lobby",
                "invited": r["user_id"] in invited,
                "avatar": avs.get(r["user_id"]) or dict(shop_data.DEFAULT_AVATAR),
            }
        )
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "users": out, "room": ctx_room, "serverNow": now})


@app.get("/api/invites")
def api_invites_list():
    """v1.9.4 — 나에게 온 아직 유효한(pending) 온라인 초대 목록."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    _expire_invites(conn, now)
    rows = conn.execute(
        "SELECT * FROM invites WHERE to_user=? AND status='pending' AND created_at >= ? ORDER BY created_at DESC",
        (uid, now - INVITE_TTL),
    ).fetchall()
    out = []
    stale = []
    for it in rows:
        r = conn.execute("SELECT * FROM rooms WHERE code=?", (it["room_code"],)).fetchone()
        ok = False
        if r is not None and r["status"] == "waiting":
            pl = _players(conn, r["code"])
            mod = GAME_MODS[r["game"]]
            if any(p["pid"] == uid for p in pl):
                ok = False  # 이미 그 방에 들어와 있음 → 조용히 정리
            elif len(pl) < mod.MAX_PLAYERS:
                ok = True
        if ok:
            mod = GAME_MODS[r["game"]]
            out.append(
                {
                    "id": it["id"],
                    "from_name": it["from_name"] or "친구",
                    "room_code": it["room_code"],
                    "game": r["game"],
                    "game_name": mod.NAME,
                    "created_at": it["created_at"],
                    "expires_at": it["created_at"] + INVITE_TTL,
                    "expires_in": max(0, int(round(it["created_at"] + INVITE_TTL - now))),
                }
            )
        else:
            stale.append(it["id"])
    if stale:
        conn.execute("UPDATE invites SET status='expired' WHERE id IN (%s)" % ",".join("?" * len(stale)), stale)
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "invites": out, "serverNow": now})


@app.post("/api/invites")
def api_invite_create():
    """v1.9.4 — 온라인 유저 직접 초대. 같은 방·같은 사람에게 pending 초대가 있으면 중복으로 거절한다."""
    uid, role, guest = ident()
    d = body()
    now = time.time()
    to_pub = str(d.get("to") or "").strip()
    room = str(d.get("room") or "").upper().strip()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        if not room and uid and uid != "guest:local-player":
            info = _room_of_user(conn, uid, now)
            if info and info["status"] == "waiting":
                room = info["code"]
        r = conn.execute("SELECT * FROM rooms WHERE code=?", (room,)).fetchone() if room else None
        if r is None:
            conn.rollback()
            return err("방을 찾을 수 없습니다", 404)
        mine = conn.execute("SELECT * FROM room_players WHERE code=? AND pid=?", (room, uid)).fetchone()
        if mine is None or mine["left"]:
            conn.rollback()
            return err("방 참가자만 친구를 초대할 수 있어요", 403)
        if r["status"] != "waiting":
            conn.rollback()
            return err("대기방에서만 친구를 초대할 수 있어요", 409)
        pl = _players(conn, room)
        mod = GAME_MODS[r["game"]]
        if len(pl) >= mod.MAX_PLAYERS:
            conn.rollback()
            return err("방이 가득 찼어요", 409)
        _expire_invites(conn, now)
        target = conn.execute(
            "SELECT * FROM presence WHERE pub=? AND last_seen >= ?", (to_pub, now - PRESENCE_TTL)
        ).fetchone() if to_pub else None
        if target is None:
            conn.rollback()
            return err("지금 접속 중인 친구가 아니에요", 404)
        to_uid = target["user_id"]
        if to_uid == uid:
            conn.rollback()
            return err("자기 자신은 초대할 수 없어요", 400)
        if any(p["pid"] == to_uid for p in pl):
            conn.rollback()
            return err("이미 이 방에 있는 친구예요", 409)
        dup = conn.execute(
            "SELECT * FROM invites WHERE to_user=? AND room_code=? AND status='pending' AND created_at >= ?",
            (to_uid, room, now - INVITE_TTL),
        ).fetchone()
        if dup is not None:
            conn.commit()
            resp = jsonify({"ok": False, "duplicate": True, "error": "이미 초대했어요", "inviteId": dup["id"]})
            resp.status_code = 409
            return resp
        from_name = mine["name"] or _profile_name(conn, uid)
        cur = conn.execute(
            "INSERT INTO invites(from_user, from_name, to_user, room_code, game_id, created_at, status) VALUES(?,?,?,?,?,?,'pending')",
            (uid, from_name, to_uid, room, r["game"], now),
        )
        inv_id = cur.lastrowid
        _presence_touch(conn, uid, now)
        conn.commit()
        return jsonify(
            {
                "ok": True,
                "invite": {
                    "id": inv_id,
                    "to": to_pub,
                    "to_name": target["name"],
                    "room_code": room,
                    "game": r["game"],
                    "expires_in": int(INVITE_TTL),
                },
            }
        )
    finally:
        try:
            conn.close()
        except Exception:
            pass


@app.post("/api/invites/<int:inv_id>/accept")
def api_invite_accept(inv_id):
    """v1.9.4 — 초대 수락: 코드 입력 없이 바로 그 대기방으로 입장한 것과 같은 방 응답을 돌려준다."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    it = conn.execute("SELECT * FROM invites WHERE id=?", (inv_id,)).fetchone()
    if it is None or it["to_user"] != uid:
        conn.rollback()
        conn.close()
        return err("초대를 찾을 수 없습니다", 404)
    if it["status"] == "accepted":
        conn.rollback()
        conn.close()
        return err("이미 입장한 초대예요", 409)
    if it["status"] != "pending":
        conn.rollback()
        conn.close()
        return err("초대가 만료됐어요", 410)
    if now - it["created_at"] > INVITE_TTL:
        conn.execute("UPDATE invites SET status='expired' WHERE id=?", (inv_id,))
        conn.commit()
        conn.close()
        return err("초대가 만료됐어요", 410)
    code = it["room_code"]
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.execute("UPDATE invites SET status='expired' WHERE id=?", (inv_id,))
        conn.commit()
        conn.close()
        return err("방이 닫혔어요", 404)
    existing = conn.execute("SELECT * FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    if existing is None:
        if r["status"] != "waiting":
            conn.execute("UPDATE invites SET status='expired' WHERE id=?", (inv_id,))
            conn.commit()
            conn.close()
            return err("이미 게임이 시작된 방이에요", 409)
        pl = _players(conn, code)
        mod = GAME_MODS[r["game"]]
        if len(pl) >= mod.MAX_PLAYERS:
            conn.execute("UPDATE invites SET status='expired' WHERE id=?", (inv_id,))
            conn.commit()
            conn.close()
            return err("방이 가득 찼어요", 409)
        # 다른 대기방에 남아 있던 자리는 정리
        for other in conn.execute(
            "SELECT r.code FROM rooms r JOIN room_players p ON p.code=r.code "
            "WHERE p.pid=? AND r.code<>? AND r.status='waiting' AND p.left=0",
            (uid, code),
        ).fetchall():
            _remove_from_waiting_room(conn, other["code"], uid, now)
        seat = max([p["seat"] for p in pl], default=-1) + 1
        name = _unique_name(pl, _profile_name(conn, uid))
        conn.execute(
            "INSERT INTO room_players(code, pid, name, seat, bot, joined, rematch, seen) VALUES(?,?,?,?,0,?,0,?)",
            (code, uid, name, seat, now, now),
        )
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    else:
        conn.execute("UPDATE room_players SET seen=?, away=0, away_at=0, left=0, in_waiting=0 WHERE code=? AND pid=?", (now, code, uid))
        if r["status"] == "playing":
            st = json.loads(r["state"]) if r["state"] else {}
            seat = gc.seat_of(st, uid)
            if seat is not None and seat in st.get("auto", []):
                st["auto"] = [s for s in st["auto"] if s != seat]
                _resume_deadline(st, seat, now, _turn_secs(r["game"], r["timer"]))
                _save_state(conn, code, st, now)
    conn.execute("UPDATE invites SET status='accepted' WHERE id=?", (inv_id,))
    conn.execute("UPDATE invites SET status='declined' WHERE to_user=? AND id<>? AND status='pending'", (uid, inv_id))
    _presence_touch(conn, uid, now)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/invites/<int:inv_id>/decline")
def api_invite_decline(inv_id):
    """v1.9.4 — 초대 거절."""
    uid, role, guest = ident()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    it = conn.execute("SELECT * FROM invites WHERE id=?", (inv_id,)).fetchone()
    if it is None or it["to_user"] != uid:
        conn.rollback()
        conn.close()
        return err("초대를 찾을 수 없습니다", 404)
    if it["status"] == "pending":
        conn.execute("UPDATE invites SET status='declined' WHERE id=?", (inv_id,))
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "status": "declined"})


# ---------------------------------------------------------------- routes: rooms

@app.get("/api/rooms")
def api_rooms_list():
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    _cleanup_rooms(conn, now)
    # v1.9.4 — 비공개 방(is_public=0)은 공개 목록 응답에서 절대 내려주지 않는다
    rows = conn.execute(
        "SELECT code, game, host, status, timer, updated FROM rooms WHERE is_public=1 AND status IN ('waiting','playing') ORDER BY updated DESC LIMIT 24"
    ).fetchall()
    out = []
    for r in rows:
        pl = _players(conn, r["code"])
        humans = [p for p in pl if not p["bot"] and not p["left"]]
        if not humans:
            continue  # 사람 없이 봇만 남은 방은 공개 목록에서 뺀다
        mod = GAME_MODS[r["game"]]
        h_avs = economy.avatars_for(conn, [p["pid"] for p in humans[:4]])
        out.append(
            {
                "code": r["code"],
                "game": r["game"],
                "status": r["status"],
                "timer": r["timer"],
                # v2.0.0 — 인원 집계·이름에 AI(봇) 제외, 실제 사람만 센다
                "count": len(humans),
                "max": mod.MAX_PLAYERS,
                "min": mod.MIN_PLAYERS,
                "names": [p["name"] for p in humans[:4]],
                "avatars": [h_avs.get(p["pid"]) or dict(shop_data.DEFAULT_AVATAR) for p in humans[:4]],
                "full": len(pl) >= mod.MAX_PLAYERS,
                "isPublic": True,
            }
        )
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "rooms": out, "ver": APP_VERSION})   # v2.5.1 — 새 배포 감지용


@app.get("/api/rooms/public")
def api_rooms_public():
    """v1.9.4 — 로비 🌐 온라인 시트에 보여 줄 공개 방 목록 (is_public=1 만 · 비공개 방 절대 비노출)."""
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    _cleanup_rooms(conn, now)
    rows = conn.execute(
        "SELECT code, game, host, status, updated FROM rooms WHERE is_public=1 AND status IN ('waiting','playing') ORDER BY updated DESC LIMIT 30"
    ).fetchall()
    out = []
    for r in rows:
        pl = _players(conn, r["code"])
        humans = [p for p in pl if not p["bot"] and not p["left"]]
        if not humans:
            continue  # 사람 없이 봇만 남은 방은 공개 목록에서 뺀다
        mod = GAME_MODS[r["game"]]
        host_row = next((p for p in pl if p["pid"] == r["host"]), None)
        host_name = (host_row["name"] if host_row else humans[0]["name"]) or "플레이어"
        host_av = economy.avatars_for(conn, [(host_row or humans[0])["pid"]]) if not (host_row or humans[0])["bot"] else {}
        full = len(pl) >= mod.MAX_PLAYERS
        out.append(
            {
                "code": r["code"],
                "game": r["game"],
                "gameName": mod.NAME,
                "icon": mod.ICON,
                "color": mod.COLOR,
                "hostName": host_name,
                "hostAvatar": host_av.get((host_row or humans[0])["pid"]) or dict(shop_data.DEFAULT_AVATAR),
                "status": r["status"],
                # v2.0.0 — AI(봇) 제외, 실제 사람 수만
                "count": len(humans),
                "max": mod.MAX_PLAYERS,
                "min": mod.MIN_PLAYERS,
                "full": full,
                "joinable": bool(r["status"] == "waiting" and not full),
                "updated": r["updated"],
            }
        )
    conn.commit()
    conn.close()
    return jsonify({"ok": True, "rooms": out, "serverNow": now})


@app.post("/api/rooms")
def api_rooms_create():
    uid, role, guest = ident()
    d = body()
    game = d.get("game")
    mod = GAME_MODS.get(game)
    if mod is None:
        return err("알 수 없는 게임입니다")
    is_public = 1 if _as_bool(d.get("public", d.get("isPublic")), True) else 0
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    _cleanup_rooms(conn, now)
    # v2.5.2 — 방 설정 기억: 이 사람이 이 게임 대기방에서 마지막으로 고른 설정·타이머·난이도를 새 방이 그대로 이어받는다
    # (로비에서 방을 다시 열어도 설정이 초기화되지 않는다. 요청에 명시된 값이 있으면 그 값이 우선)
    pref = _prefs_get(conn, uid, game)
    if d.get("timer") in TIMER_FACTOR:
        timer = d.get("timer")
    elif pref and pref.get("timer") in TIMER_FACTOR:
        timer = pref["timer"]
    else:
        timer = "normal"
    if d.get("settings") is not None:
        settings = _room_settings(mod, d.get("settings")) or {}
    elif pref:
        settings = _room_settings(mod, pref.get("settings")) or {}
    else:
        settings = _room_settings(mod, d.get("settings")) or {}
    if d.get("botLevel") in ("easy", "normal", "hard"):
        bot_level = d.get("botLevel")
    elif pref and pref.get("bot_level") in ("easy", "normal", "hard"):
        bot_level = pref["bot_level"]
    else:
        bot_level = "normal"
    # remove this player from any old waiting room they hosted
    old = conn.execute("SELECT code FROM rooms WHERE host=? AND status='waiting'", (uid,)).fetchall()
    for o in old:
        conn.execute("DELETE FROM room_players WHERE code=?", (o["code"],))
        conn.execute("DELETE FROM rooms WHERE code=?", (o["code"],))
    code = _new_code(conn)
    name = clean_name(d.get("name")) or _profile_name(conn, uid)
    conn.execute(
        "INSERT INTO rooms(code, game, host, status, timer, settings, bot_level, state, rev, created_at, updated, is_public) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        (code, game, uid, "waiting", timer, json.dumps(settings, ensure_ascii=False), bot_level, "{}", 0, now, now, is_public),
    )
    conn.execute(
        "INSERT INTO room_players(code, pid, name, seat, bot, joined, rematch, seen) VALUES(?,?,?,?,?,?,?,?)",
        (code, uid, name, 0, 0, now, 0, now),
    )
    _prefs_save(conn, uid, game, settings, timer, bot_level, now)
    _presence_touch(conn, uid, now, name)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/join")
def api_room_join(code):
    uid, role, guest = ident()
    d = body()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    existing = conn.execute(
        "SELECT * FROM room_players WHERE code=? AND pid=?", (code, uid)
    ).fetchone()
    if existing is None:
        if r["status"] != "waiting":
            conn.rollback()
            conn.close()
            return err("이미 게임이 시작된 방입니다")
        pl = _players(conn, code)
        mod = GAME_MODS[r["game"]]
        if len(pl) >= mod.MAX_PLAYERS:
            conn.rollback()
            conn.close()
            return err("방이 가득 찼습니다")
        seat = max([p["seat"] for p in pl], default=-1) + 1
        name = clean_name(d.get("name")) or _profile_name(conn, uid)
        name = _unique_name(pl, name)
        conn.execute(
            "INSERT INTO room_players(code, pid, name, seat, bot, joined, rematch, seen) VALUES(?,?,?,?,0,?,0,?)",
            (code, uid, name, seat, now, now),
        )
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    else:
        # 다시 들어온 플레이어는 '나감' 표시를 지우고(auto-pilot 이었다면) 조종권을 되찾는다
        conn.execute("UPDATE room_players SET seen=?, away=0, away_at=0, left=0, in_waiting=0 WHERE code=? AND pid=?", (now, code, uid))
        if r["status"] == "playing":
            st = json.loads(r["state"])
            seat = gc.seat_of(st, uid)
            if seat is not None and seat in st.get("auto", []):
                st["auto"] = [s for s in st["auto"] if s != seat]
                _resume_deadline(st, seat, now, _turn_secs(r["game"], r["timer"]))
                _save_state(conn, code, st, now)
    _presence_touch(conn, uid, now)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/away")
def api_room_away(code):
    """v1.9.6 — 탭 닫기 · 앱 숨김(pagehide/visibilitychange) 순간 sendBeacon 으로 보내는 이탈 신호.
    seen 은 그대로 두고 away=1, away_at 만 찍는다 — 돌아와서 폴링하면 즉시 정상 복귀한다."""
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    try:
        conn.execute("BEGIN IMMEDIATE")
        r = conn.execute("SELECT code FROM rooms WHERE code=?", (code,)).fetchone()
        if r is not None:
            conn.execute(
                "UPDATE room_players SET away=1, away_at=? WHERE code=? AND pid=? AND bot=0 AND left=0",
                (now, code, uid),
            )
        conn.commit()
    finally:
        conn.close()
    return jsonify({"ok": True, "away": True, "serverNow": now})


@app.get("/api/room/<code>")
def api_room_get(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    # v1.9.6 — 로비 '돌아가기 배너' 확인용 peek: seen/away/게임 상태를 전혀 건드리지 않고 방 존재만 알려 준다
    if request.args.get("peek"):
        mine = conn.execute("SELECT seat, left, in_waiting FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
        in_room = mine is not None and not mine["left"]
        pl = _players(conn, code)
        mod = GAME_MODS[r["game"]]
        resp = {
            "ok": True, "peek": True, "code": r["code"], "game": r["game"], "status": r["status"],
            "you": {
                "inRoom": in_room,
                "seat": mine["seat"] if in_room else None,
                "host": r["host"] == uid,
                "inWaiting": bool(mine["in_waiting"]) if in_room else False,
            },
            "count": len(pl),
            "minPlayers": mod.MIN_PLAYERS, "maxPlayers": mod.MAX_PLAYERS,
            "serverNow": now,
        }
        conn.rollback()
        conn.close()
        return jsonify(resp)
    # 이미 나간 플레이어(게임 중 자리 비우기)의 뒤늦은 폴링 — 방으로 되돌리지 않는다
    gone = conn.execute("SELECT left, in_waiting FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    if r["status"] in ("playing", "over") and gone is not None and gone["left"]:
        conn.rollback()
        conn.close()
        return jsonify({"ok": False, "left": True, "error": "방에서 나갔습니다"})
    # v1.9.6 — 이 요청을 보낸 사람은 살아 있음으로 먼저 찍고(즉시 정상 복귀), 그다음 유령 유저를 정리한다
    conn.execute("UPDATE room_players SET seen=?, away=0, away_at=0 WHERE code=? AND pid=?", (now, code, uid))
    _maintain_room(conn, code, now)
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        # 유령 정리로 빈 방이 삭제된 경우 — 삭제를 확정(commit)하고 404
        conn.commit()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    gone = conn.execute("SELECT left, in_waiting FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    in_waiting = bool(gone is not None and gone["in_waiting"])
    if r["status"] in ("playing", "over") and r["state"]:
        try:
            state = json.loads(r["state"])
        except Exception:
            state = None
        if state and state.get("phase"):
            changed = _run_ticks(conn, r, state, now) if r["status"] == "playing" else False
            # member came back -> resume manual control (대기방으로 빠진 사람은 예외 — 자리는 AI 대행 유지)
            seat = gc.seat_of(state, uid)
            if not in_waiting and seat is not None and seat in state.get("auto", []):
                state["auto"] = [s for s in state["auto"] if s != seat]
                _resume_deadline(state, seat, now, _turn_secs(r["game"], r["timer"]))
                changed = True
            if changed:
                _save_state(conn, code, state, now)
    conn.execute("UPDATE rooms SET updated=? WHERE code=?", (now, code))
    conn.execute("UPDATE room_players SET seen=? WHERE code=? AND pid=?", (now, code, uid))
    _presence_touch(conn, uid, now)
    if r["status"] == "playing":
        conn.execute("UPDATE room_players SET rematch=0 WHERE code=? AND pid=? AND rematch=1", (code, uid))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/action")
def api_room_action(code):
    uid, role, guest = ident()
    d = body()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    if r["status"] != "playing":
        conn.rollback()
        conn.close()
        return err("지금은 게임 중이 아닙니다")
    mine_row = conn.execute("SELECT left, in_waiting FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    if mine_row is not None and mine_row["left"]:
        conn.rollback()
        conn.close()
        return err("방에서 나갔습니다 — 다시 들어오려면 방 코드로 입장하세요")
    if mine_row is not None and mine_row["in_waiting"]:
        conn.rollback()
        conn.close()
        return err("대기방에 있어요 — 진행 중인 판이 끝나면 같이 시작할 수 있어요")
    state = json.loads(r["state"])
    seat = gc.seat_of(state, uid)
    if seat is None:
        conn.rollback()
        conn.close()
        return err("플레이어가 아닙니다")
    if seat in state.get("auto", []):
        state["auto"] = [s for s in state["auto"] if s != seat]
        _resume_deadline(state, seat, now, _turn_secs(r["game"], r["timer"]))
    mod = GAME_MODS[r["game"]]
    secs = _turn_secs(r["game"], r["timer"])
    rng = random.Random()
    ok, msg = mod.action(state, seat, d, now, secs, rng)
    if not ok:
        conn.rollback()
        conn.close()
        return err(msg or "할 수 없는 동작입니다")
    for _ in range(60):
        c = mod.tick(state, now, secs, rng)
        if not c:
            break
        if state.get("phase") == "over":
            break
    if state.get("phase") == "over":
        _award(conn, state, code)
    _save_state(conn, code, state, now)
    if state.get("phase") == "over":
        conn.execute("UPDATE rooms SET status='over' WHERE code=?", (code,))
    conn.execute("UPDATE room_players SET seen=?, away=0, away_at=0 WHERE code=? AND pid=?", (now, code, uid))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/addbot")
def api_room_addbot(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    if r["host"] != uid:
        conn.rollback()
        conn.close()
        return err("방장만 봇을 추가할 수 있습니다")
    if r["status"] != "waiting":
        conn.rollback()
        conn.close()
        return err("게임 시작 전에만 봇을 추가할 수 있습니다")
    pl = _players(conn, code)
    mod = GAME_MODS[r["game"]]
    if len(pl) >= mod.MAX_PLAYERS:
        conn.rollback()
        conn.close()
        return err("최대 인원입니다")
    seat = max([p["seat"] for p in pl], default=-1) + 1
    nbot = sum(1 for p in pl if p["bot"])
    pid = f"bot-{seat}-{int(now * 1000) % 100000}"
    name = _bot_name(pl)
    conn.execute(
        "INSERT INTO room_players(code, pid, name, seat, bot, joined, rematch, seen) VALUES(?,?,?,?,1,?,0,?)",
        (code, pid, name, seat, now, now),
    )
    conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/removebot")
def api_room_removebot(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    if r["host"] != uid:
        conn.rollback()
        conn.close()
        return err("방장만 봇을 뺄 수 있습니다")
    if r["status"] != "waiting":
        conn.rollback()
        conn.close()
        return err("게임 시작 전에만 봇을 뺄 수 있습니다")
    pl = _players(conn, code)
    bots = [p for p in pl if p["bot"]]
    if not bots:
        conn.rollback()
        conn.close()
        return err("뺄 봇이 없습니다")
    last = bots[-1]
    conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, last["pid"]))
    _reindex(conn, code)
    conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/config")
def api_room_config(code):
    uid, role, guest = ident()
    d = body()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    if r["host"] != uid:
        conn.rollback()
        conn.close()
        return err("방장만 설정을 바꿀 수 있습니다")
    # v1.9.4 — 공개/비공개 토글은 방장이면 언제든(게임 중에도) 바꿀 수 있다. 다른 설정은 대기방에서만
    pub_patch = None
    if "public" in d and d.get("public") is not None:
        pub_patch = 1 if _as_bool(d.get("public")) else 0
    other_keys = any(k in d and d.get(k) is not None for k in ("game", "timer", "botLevel", "settings"))
    if r["status"] != "waiting" and (other_keys or pub_patch is None):
        conn.rollback()
        conn.close()
        return err("게임 시작 전에만 바꿀 수 있습니다")
    mod = GAME_MODS[r["game"]]
    fields = []
    vals = []
    if pub_patch is not None:
        fields.append("is_public=?")
        vals.append(pub_patch)
    # v1.9.3 — 대기방에서 방장이 게임 종류를 바꿀 수 있다 (인원이 맞는 게임만)
    cur_base = {}
    pref_new = None
    if "game" in d and d.get("game") is not None:
        gid = d.get("game")
        newmod = GAME_MODS.get(gid)
        if newmod is None:
            conn.rollback()
            conn.close()
            return err("알 수 없는 게임입니다")
        if gid != r["game"]:
            plfit = _players(conn, code)
            if not newmod.valid_count(len(plfit)):
                allowed = [n for n in range(newmod.MIN_PLAYERS, newmod.MAX_PLAYERS + 1) if newmod.valid_count(n)]
                allowed_txt = " 또는 ".join(f"{n}명" for n in allowed)
                conn.rollback()
                conn.close()
                return err(f"{newmod.NAME}은(는) {allowed_txt}일 때만 시작할 수 있어요 — 봇을 조절해 주세요")
            mod = newmod
            fields.append("game=?")
            vals.append(gid)
            # v2.5.2 — 게임이 바뀌면 새 게임에서 이 사람이 마지막으로 고른 설정을 이어받는다 (없으면 새 게임 기본값)
            pref_new = _prefs_get(conn, uid, gid)
            cur_base = (pref_new or {}).get("settings") or {}
    if "timer" in d and d.get("timer") is not None:
        timer = d.get("timer")
        if timer not in TIMER_FACTOR:
            conn.rollback()
            conn.close()
            return err("알 수 없는 타이머 설정입니다")
        fields.append("timer=?")
        vals.append(timer)
    if "botLevel" in d and d.get("botLevel") is not None:
        bl = d.get("botLevel")
        if bl not in ("easy", "normal", "hard"):
            conn.rollback()
            conn.close()
            return err("알 수 없는 난이도입니다")
        fields.append("bot_level=?")
        vals.append(bl)
    if "game=?" in fields:
        # v2.5.2 — 게임을 바꾸면서 타이머·난이도를 따로 안 보냈으면, 새 게임에서 기억한 값을 따른다
        if "timer" not in d and pref_new and pref_new.get("timer") in TIMER_FACTOR and pref_new["timer"] != r["timer"]:
            fields.append("timer=?")
            vals.append(pref_new["timer"])
        if "botLevel" not in d and pref_new and pref_new.get("bot_level") in ("easy", "normal", "hard") and pref_new["bot_level"] != r["bot_level"]:
            fields.append("bot_level=?")
            vals.append(pref_new["bot_level"])
    if "settings" in d and d.get("settings") is not None:
        try:
            cur = json.loads(r["settings"]) if r["settings"] else {}
        except Exception:
            cur = {}
        merged = _room_settings(mod, cur_base if "game=?" in fields else cur, d.get("settings"))
        if merged is None:
            conn.rollback()
            conn.close()
            return err("알 수 없는 게임 설정입니다")
        fields.append("settings=?")
        vals.append(json.dumps(merged, ensure_ascii=False))
    elif "game=?" in fields:
        merged = _room_settings(mod, cur_base, None)
        fields.append("settings=?")
        vals.append(json.dumps(merged if merged is not None else {}, ensure_ascii=False))
    if not fields:
        conn.rollback()
        conn.close()
        return err("바꿀 설정이 없습니다")
    conn.execute("UPDATE rooms SET " + ", ".join(fields) + ", updated=?, rev=rev+1 WHERE code=?", (*vals, now, code))
    # v2.5.2 — 바뀐 방 설정을 이 사람 · 이 게임의 기본 설정으로 기억 (로비에서 방을 다시 만들어도 초기화되지 않는다)
    if r["host"] == uid:
        row2 = conn.execute("SELECT game, settings, timer, bot_level FROM rooms WHERE code=?", (code,)).fetchone()
        if row2 is not None:
            _prefs_save(conn, uid, row2["game"], row2["settings"], row2["timer"], row2["bot_level"], now)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/start")
def api_room_start(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    # v1.9.3 — 다른 참가자들이 게임 중이면 방장이든 대기방에 먼저 온 사람이든 시작할 수 없다(409)
    if r["status"] == "playing":
        conn.rollback()
        conn.close()
        return err("이미 다른 참가자들이 게임 중이에요. 판이 끝난 뒤 시작할 수 있어요.", 409)
    if r["host"] != uid:
        conn.rollback()
        conn.close()
        return err("방장만 게임을 시작할 수 있습니다")
    pl = _players(conn, code)
    mod = GAME_MODS[r["game"]]
    if len(pl) < mod.MIN_PLAYERS:
        conn.rollback()
        conn.close()
        return err(f"최소 {mod.MIN_PLAYERS}명이 필요합니다 — AI 봇을 추가해 보세요")
    if not mod.valid_count(len(pl)):
        allowed = [n for n in range(mod.MIN_PLAYERS, mod.MAX_PLAYERS + 1) if mod.valid_count(n)]
        allowed_txt = " 또는 ".join(f"{n}명" for n in allowed)
        conn.rollback()
        conn.close()
        return err(f"이 게임은 {allowed_txt}일 때만 시작할 수 있습니다 — 봇을 추가/제거해 주세요")
    players = [{"pid": p["pid"], "name": p["name"], "bot": bool(p["bot"])} for p in pl]
    rng = random.Random()
    try:
        raw_settings = json.loads(r["settings"]) if r["settings"] else {}
    except Exception:
        raw_settings = {}
    settings = _room_settings(mod, raw_settings) or {}
    state = mod.new_game(players, rng, settings=settings)
    state["settings"] = settings
    state["bot_level"] = r["bot_level"] if r["bot_level"] in ("easy", "normal", "hard") else "normal"
    left_seats = [p["seat"] for p in pl if p["left"]]
    if left_seats:
        state["auto"] = sorted(left_seats)
    prev = {}
    try:
        prev = json.loads(r["state"]) if r["state"] else {}
    except Exception:
        prev = {}
    if prev.get("phase"):
        state["round"] = int(prev.get("round", 1)) + 1 if r["status"] == "over" else 1
    state["awarded"] = False
    state["match"] = uuid.uuid4().hex[:10]   # v2.1.0 — 이 판 고유 매치 id (코인 중복 정산 차단 키)
    secs = _turn_secs(r["game"], r["timer"])
    if hasattr(mod, "start"):
        mod.start(state, now, secs, rng)
    conn.execute("UPDATE room_players SET rematch=0 WHERE code=?", (code,))
    conn.execute("UPDATE rooms SET status='playing', state=?, updated=?, rev=rev+1 WHERE code=?",
                 (json.dumps(state, separators=(",", ":"), ensure_ascii=False), now, code))
    _presence_touch(conn, uid, now)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/rematch")
def api_room_rematch(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    pl = _players(conn, code)
    mine = next((p for p in pl if p["pid"] == uid), None)
    if mine is None or mine["left"]:
        conn.rollback()
        conn.close()
        return err("플레이어가 아닙니다")
    if r["status"] == "playing":
        conn.rollback()
        conn.close()
        return err("게임이 진행 중입니다")
    conn.execute("UPDATE room_players SET rematch=1 WHERE code=? AND pid=?", (code, uid))
    humans = [p for p in pl if not p["bot"]]
    all_in = len(humans) > 0 and all(p["pid"] == uid or p["rematch"] for p in humans)
    if r["status"] == "over" and all_in:
        mod = GAME_MODS[r["game"]]
        players = [{"pid": p["pid"], "name": p["name"], "bot": bool(p["bot"])} for p in pl]
        prev = {}
        try:
            prev = json.loads(r["state"]) if r["state"] else {}
        except Exception:
            prev = {}
        rng = random.Random()
        try:
            raw_settings = json.loads(r["settings"]) if r["settings"] else {}
        except Exception:
            raw_settings = {}
        settings = _room_settings(mod, raw_settings) or {}
        state = mod.new_game(players, rng, settings=settings)
        state["settings"] = settings
        state["bot_level"] = r["bot_level"] if r["bot_level"] in ("easy", "normal", "hard") else "normal"
        left_seats = [p["seat"] for p in pl if p["left"]]
        if left_seats:
            state["auto"] = sorted(left_seats)
        state["round"] = int(prev.get("round", 1)) + 1
        state["awarded"] = False
        state["match"] = uuid.uuid4().hex[:10]   # v2.1.0 — 재경기도 새 판
        secs = _turn_secs(r["game"], r["timer"])
        if hasattr(mod, "start"):
            mod.start(state, now, secs, rng)
        conn.execute("UPDATE room_players SET rematch=0 WHERE code=?", (code,))
        conn.execute("UPDATE rooms SET status='playing', state=?, updated=?, rev=rev+1 WHERE code=?",
                     (json.dumps(state, separators=(",", ":"), ensure_ascii=False), now, code))
    else:
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/leave")
def api_room_leave(code):
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return jsonify({"ok": True})
    mine = conn.execute("SELECT * FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    if mine is None:
        conn.rollback()
        conn.close()
        return jsonify({"ok": True})
    if r["status"] == "playing":
        # v1.9.3 — 2인전에서 한 명이 나가면 게임 즉시 종료(opponent_left, 남은 사람 승리).
        # 3~4인전은 남은 사람(2명 이상)끼리 계속 — 나간 자리는 AI 대행(auto), 다시 들어오면 되찾는다.
        st = json.loads(r["state"]) if r["state"] else {}
        seat = gc.seat_of(st, uid)
        conn.execute("UPDATE room_players SET rematch=1, left=1, in_waiting=0 WHERE code=? AND pid=?", (code, uid))
        if r["host"] == uid:
            others = [p for p in _players(conn, code) if p["pid"] != uid and not p["bot"] and not p["left"]]
            if not others:
                others = [p for p in _players(conn, code) if p["pid"] != uid and not p["left"]]
            if others:
                conn.execute("UPDATE rooms SET host=? WHERE code=?", (others[0]["pid"], code))
        remaining = _remaining_seats(conn, code, st)
        if st.get("phase") == "playing" and len(remaining) <= 1:
            winner = remaining[0] if remaining else None
            _force_finish(conn, code, st, winner, now, "opponent_left", left_seat=seat, left_name=mine["name"])
            _presence_touch(conn, uid, now)
            conn.commit()
            conn.close()
            return jsonify({"ok": True, "finished": True, "reason": "opponent_left", "winner": winner})
        if seat is not None and seat not in st.get("auto", []):
            st["auto"].append(seat)
            _save_state(conn, code, st, now)
        conn.execute("UPDATE rooms SET updated=? WHERE code=?", (now, code))
        _presence_touch(conn, uid, now)
        conn.commit()
        conn.close()
        return jsonify({"ok": True, "auto": True})
    conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, uid))
    rest = _players(conn, code)
    active = [p for p in rest if not p["left"]]
    if not active or r["host"] == uid and not any(not p["bot"] for p in active):
        conn.execute("DELETE FROM room_players WHERE code=?", (code,))
        conn.execute("DELETE FROM rooms WHERE code=?", (code,))
    else:
        if r["host"] == uid:
            humans = [p for p in active if not p["bot"]] or active
            conn.execute("UPDATE rooms SET host=? WHERE code=?", (humans[0]["pid"], code))
        _reindex(conn, code)
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    _presence_touch(conn, uid, now)
    conn.commit()
    conn.close()
    return jsonify({"ok": True})


@app.post("/api/room/<code>/back_to_waiting")
@app.post("/api/room/<code>/return_lobby")
def api_room_back_to_waiting(code):
    """v1.9.3 — 같은 방(방 코드·참가자·AI 유지)의 대기방(status='waiting')으로 돌아간다.

    · 게임 진행 중 2인전: 누른 사람이 포기(forfeit) → 상대 승리로 즉시 종료(결과 화면 뒤 대기방으로)
    · 게임 진행 중 3~4인전: 그 플레이어만 대기방으로 빠지고(in_waiting=1) 방은 playing 유지 — 남은 사람끼리 계속
    · 게임 종료 뒤: 방을 대기방으로 되돌린다(나간 사람 정리·게임 상태 초기화) — 여러 번 불러도 안전(멱등)"""
    uid, role, guest = ident()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    mine = conn.execute("SELECT * FROM room_players WHERE code=? AND pid=?", (code, uid)).fetchone()
    if mine is None or mine["left"]:
        conn.rollback()
        conn.close()
        return err("플레이어가 아닙니다")
    conn.execute("UPDATE room_players SET seen=?, away=0, away_at=0 WHERE code=? AND pid=?", (now, code, uid))
    if r["status"] == "playing":
        st = json.loads(r["state"]) if r["state"] else {}
        pls = st.get("players") or []
        seat = gc.seat_of(st, uid)
        if len(pls) <= 2 and st.get("phase") == "playing":
            # 2인전 — 포기(forfeit): 상대 승리로 즉시 종료
            other = next((i for i in range(len(pls)) if i != seat), None)
            _force_finish(conn, code, st, other, now, "forfeit", by_seat=seat, by_name=mine["name"])
            _presence_touch(conn, uid, now)
            resp = _build_room_response(conn, code, uid, now)
            conn.commit()
            conn.close()
            return jsonify(resp)
        # 3~4인전 — 이 플레이어만 대기방으로(in_waiting=1). 방은 계속 playing, 남은 사람끼리 진행
        conn.execute("UPDATE room_players SET in_waiting=1, rematch=0 WHERE code=? AND pid=?", (code, uid))
        remaining = _remaining_seats(conn, code, st)
        if st.get("phase") == "playing" and len(remaining) <= 1:
            winner = remaining[0] if remaining else None
            _force_finish(conn, code, st, winner, now, "opponent_left", left_seat=seat, left_name=mine["name"])
        elif seat is not None and seat not in st.get("auto", []):
            st["auto"].append(seat)
            _save_state(conn, code, st, now)
        conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
        _presence_touch(conn, uid, now)
        resp = _build_room_response(conn, code, uid, now)
        conn.commit()
        conn.close()
        return jsonify(resp)
    if r["status"] == "over":
        # 게임 종료 → 같은 방의 대기방으로 (나간 사람 정리 · 게임 상태 초기화 · 설정·참가자·AI 유지)
        conn.execute("DELETE FROM room_players WHERE code=? AND left=1", (code,))
        rest = _players(conn, code)
        if not rest:
            conn.execute("DELETE FROM room_players WHERE code=?", (code,))
            conn.execute("DELETE FROM rooms WHERE code=?", (code,))
            conn.commit()
            conn.close()
            return err("방이 닫혔어요", 404)
        if not any(p["pid"] == r["host"] for p in rest):
            humans = [p for p in rest if not p["bot"]] or rest
            conn.execute("UPDATE rooms SET host=? WHERE code=?", (humans[0]["pid"], code))
        _reindex(conn, code)
        conn.execute("UPDATE room_players SET rematch=0, left=0, in_waiting=0 WHERE code=?", (code,))
        conn.execute(
            "UPDATE rooms SET status='waiting', state='{}', updated=?, rev=rev+1 WHERE code=?",
            (now, code),
        )
        try:
            with _EMOTE_LOCK:
                _EMOTES.pop(code, None)
        except Exception:
            pass
        _presence_touch(conn, uid, now)
        resp = _build_room_response(conn, code, uid, now)
        conn.commit()
        conn.close()
        return jsonify(resp)
    # 이미 대기방 — 그대로 응답(멱등)
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/kick")
def api_room_kick(code):
    uid, role, guest = ident()
    d = body()
    now = time.time()
    code = code.upper()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
    if r is None:
        conn.rollback()
        conn.close()
        return err("방을 찾을 수 없습니다", 404)
    if r["host"] != uid:
        conn.rollback()
        conn.close()
        return err("방장만 내보낼 수 있습니다")
    if r["status"] != "waiting":
        conn.rollback()
        conn.close()
        return err("게임 시작 전에만 내보낼 수 있습니다")
    target = d.get("pid")
    if not target or target == uid:
        conn.rollback()
        conn.close()
        return err("대상 오류")
    conn.execute("DELETE FROM room_players WHERE code=? AND pid=?", (code, target))
    _reindex(conn, code)
    conn.execute("UPDATE rooms SET updated=?, rev=rev+1 WHERE code=?", (now, code))
    resp = _build_room_response(conn, code, uid, now)
    conn.commit()
    conn.close()
    return jsonify(resp)


@app.post("/api/room/<code>/emote")
def api_room_emote(code):
    """v1.9.2 — 인게임 방해 ZERO 이모티콘·퀵채팅 (같은 방 전원 동기화 · 1초 쿨다운)."""
    uid, role, guest = ident()
    d = body()
    now = time.time()
    code = code.upper()
    kind = d.get("kind")
    raw = d.get("value")
    if kind not in ("emoji", "text"):
        return err("이모티콘 종류 오류")
    if kind == "emoji":
        value = str(raw or "").strip()
        if value not in EMOTE_EMOJIS:
            return err("보낼 수 없는 이모티콘입니다")
    else:
        value = "".join(ch for ch in str(raw or "") if ch.isprintable() and ch not in "\u200b\u200d\ufeff")
        value = " ".join(value.split()).strip()[:30]
        if not value:
            return err("메시지를 입력해 주세요")
    conn = db()
    try:
        conn.execute("BEGIN IMMEDIATE")
        r = conn.execute("SELECT * FROM rooms WHERE code=?", (code,)).fetchone()
        if r is None:
            conn.rollback()
            return err("방을 찾을 수 없습니다", 404)
        if r["status"] not in ("playing", "over"):
            conn.rollback()
            return err("게임 중에만 보낼 수 있어요")
        mine = conn.execute(
            "SELECT seat, name, left FROM room_players WHERE code=? AND pid=?", (code, uid)
        ).fetchone()
        if mine is None or mine["left"]:
            conn.rollback()
            return err("플레이어가 아닙니다")
        with _EMOTE_LOCK:
            last = _EMOTE_LAST.get((code, uid), 0.0)
            wait = EMOTE_COOLDOWN - (now - last)
        if wait > 0:
            conn.rollback()
            resp = jsonify({"ok": False, "error": "1초에 한 번만 보낼 수 있어요", "retry": round(wait, 2)})
            resp.status_code = 429
            return resp
        seat = None
        try:
            state = json.loads(r["state"]) if r["state"] else {}
            seat = gc.seat_of(state, uid)
        except Exception:
            seat = None
        if seat is None:
            seat = mine["seat"]
        name = mine["name"] or "플레이어"
        ent = _emotes_add(code, seat, uid, name, kind, value, now)
        conn.commit()
    finally:
        conn.close()
    return jsonify({"ok": True, "emote": ent, "emotes": _emotes_feed(code, now)})


# ---------------------------------------------------------------- v2.1.0: 코인 · 뽑기 · 상점 · 아바타 · 닉네임 · 백업
# 역할별 모듈 분리 — shop_data.py(카탈로그·확률·가격) · economy.py(코인·서명 백업) · gacha.py(캡슐 뽑기).
# 라우트는 "BEGIN IMMEDIATE → 처리 → commit / 예외·실패 시 rollback" 만 책임지고 한 군데로 모은다.

def _econ_response(conn, uid, now, extra=None):
    """경제·상점 응답 공통 봉투 — economy · profile · 서명 토큰(localStorage 자동 백업) · 카탈로그."""
    payload = {
        "ok": True,
        "economy": economy.economy_payload(conn, uid, now),
        "profile": _profile_payload(conn, uid),
        "token": economy.snapshot_token(conn, uid, now),
        "shop": shop_data.public_catalog(),
    }
    if extra:
        payload.update(extra)
    return payload


@app.get("/api/shop/state")
def api_shop_state():
    """내 코인·아바타·보유 소품 + 상점·뽑기 카탈로그."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    try:
        conn.execute("BEGIN IMMEDIATE")
        payload = _econ_response(conn, uid, now)
        conn.commit()
    except Exception:
        conn.rollback()
        return err("상점 정보를 불러오지 못했어요", 500)
    finally:
        conn.close()
    return jsonify(payload)


@app.post("/api/gacha")
def api_gacha():
    """캡슐 뽑기 — 1회 100코인 / 5연 450코인 · 중복 자동 환급 · 실패 시 전액 롤백."""
    uid, role, guest = ident()
    d = body()
    try:
        count = int(d.get("count") or 1)
    except Exception:
        count = 1
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = gacha.pull(conn, uid, count, random.Random(), now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return jsonify(res), 400
        payload = _econ_response(conn, uid, now, {
            "results": res["results"],
            "count": res["count"],
            "cost": res["cost"],
            "refund": res["refund"],
        })
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("뽑기 처리 중 문제가 생겼어요 — 코인은 그대로예요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/shop/buy")
def api_shop_buy():
    """소품 상점 직접 구매 — 잔액 부족·중복 구매 거부."""
    uid, role, guest = ident()
    d = body()
    slot = d.get("slot")
    item_id = d.get("id")
    item = shop_data.get_item(slot, item_id) if isinstance(slot, str) and isinstance(item_id, str) else None
    if item is None:
        return err("알 수 없는 아이템입니다", 404)
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        acc = economy.account_dict(economy.ensure_account(conn, uid, now))
        if item["free"]:
            conn.rollback()
            conn.close()
            return err("기본으로 주는 아이템이에요", 400)
        if item["key"] in acc["owned"]:
            conn.rollback()
            conn.close()
            return err("이미 보유한 아이템이에요", 409)
        if acc["coins"] < item["price"]:
            conn.rollback()
            conn.close()
            return jsonify({"ok": False, "error": "코인이 부족해요", "need": item["price"] - acc["coins"],
                            "price": item["price"], "coins": acc["coins"]}), 400
        owned = acc["owned"] + [item["key"]]
        conn.execute(
            "UPDATE economy SET coins=coins-?, owned=?, updated_at=? WHERE user_id=?",
            (item["price"], json.dumps(owned, ensure_ascii=False), now, uid),
        )
        payload = _econ_response(conn, uid, now, {"bought": item["key"]})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("구매 처리 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/avatar")
def api_avatar_set():
    """아바타 장착/해제 — 보유한 아이템만 장착할 수 있다. {slot, id} 또는 {skin, hat, face, acc}."""
    uid, role, guest = ident()
    d = body()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        acc = economy.account_dict(economy.ensure_account(conn, uid, now))
        cur = economy.avatar_of(acc)
        if "slot" in d and "id" in d:
            slot = d.get("slot")
            if slot not in shop_data.SLOTS:
                conn.rollback()
                conn.close()
                return err("알 수 없는 슬롯입니다", 400)
            cur[slot] = d.get("id")
        else:
            for slot in shop_data.SLOTS:
                if slot in d and d.get(slot) is not None:
                    cur[slot] = d.get(slot)
        for slot in shop_data.SLOTS:
            want = cur.get(slot)
            it = shop_data.get_item(slot, want) if isinstance(want, str) else None
            if it is None:
                cur[slot] = shop_data.DEFAULT_AVATAR[slot]
            elif not shop_data.is_owned(acc["owned"], slot, want):
                conn.rollback()
                conn.close()
                return err("아직 보유하지 않은 아이템이에요", 403)
        av = shop_data.avatar_owned(acc["owned"], cur)
        conn.execute(
            "UPDATE economy SET skin=?, hat=?, face=?, acc=?, updated_at=? WHERE user_id=?",
            (av["skin"], av["hat"], av["face"], av["acc"], now, uid),
        )
        payload = _econ_response(conn, uid, now, {"avatar": av})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("아바타 저장 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/daily")
def api_daily():
    """일일 출석 보상 +100코인 (KST 하루 1회)."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.claim_daily(conn, uid, now)
        payload = _econ_response(conn, uid, now, {
            "granted": res["granted"], "duplicate": res["duplicate"], "day": res["day"],
        })
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("출석 보상 처리 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/profile/nickname")
def api_profile_nickname():
    """닉네임(아이디) 설정 — 2~12자 한글·영문·숫자 · 공백 정리 · 금칙어 필터."""
    uid, role, guest = ident()
    d = body()
    name, e = economy.validate_nickname(d.get("name"))
    if e:
        return err(e, 400)
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        economy.apply_nickname(conn, uid, name, now)
        economy.ensure_account(conn, uid, now)
        conn.execute("UPDATE economy SET updated_at=? WHERE user_id=?", (now, uid))
        payload = _econ_response(conn, uid, now, {"name": name})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("닉네임 저장 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/profile/sync")
def api_profile_sync():
    """접속 즉시 자동 복원 — 브라우저 localStorage 의 서명 스냅샷을 검증해 서버가 비었으면 100% 되살린다."""
    uid, role, guest = ident()
    d = body()
    token = d.get("token") or d.get("code") or ""
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.sync_snapshot(conn, uid, token, now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return err(res.get("error") or "백업 코드가 올바르지 않아요", 400)
        payload = _econ_response(conn, uid, now, {"restored": bool(res.get("restored"))})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("복원 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@app.post("/api/profile/restore")
def api_profile_restore():
    """[백업 코드 불러오기] — 새 기기·새 계정(uid)에도 서명이 맞는 백업 코드면 그대로 복원."""
    uid, role, guest = ident()
    d = body()
    code = d.get("code") or d.get("token") or ""
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.restore_backup(conn, uid, code, now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return err(res.get("error") or "백업 코드가 올바르지 않아요", 400)
        payload = _econ_response(conn, uid, now, {"restored": True})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("복원 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


# ---------------------------------------------------------------- v1.9.9: 서버 시계(ms) 동기화
# 모든 JSON API 응답에 정수 ms "server_now_ms" 를 넣는다 — 클라이언트가 RTT/2 보정 이동평균으로
# clockOffset 을 계산해 할리갈리 예약 공개(reveal_at_ms)를 양쪽 화면이 같은 프레임에 연다.

@app.after_request
def _inject_server_clock(resp):
    try:
        if resp.is_json and resp.status_code < 500:
            data = resp.get_json(silent=True)
            if isinstance(data, dict) and "server_now_ms" not in data:
                data["server_now_ms"] = int(round(time.time() * 1000))
                resp.set_data(json.dumps(data, ensure_ascii=False))
                resp.headers["Content-Type"] = "application/json; charset=utf-8"
    except Exception:
        pass
    return resp


# ---------------------------------------------------------------- web adapter: static + CORS (work/biggame-web)
# 피클 앱의 웹뷰 밖(카톡 링크로 들어온 일반 브라우저)에서도 한 Flask 프로세스만으로 구동한다.
# 같은 출처이지만 개발(로컬 :5057) · 외부 호출을 위해 CORS 를 열어 둔다. (인증은 X-Client-Id 뿐 — 비밀값 없음)

ALLOWED_HEADERS = "Content-Type, X-Client-Id, X-User, X-User-Role, X-Guest-Id"

@app.after_request
def _web_cors(resp):
    resp.headers.setdefault("Access-Control-Allow-Origin", "*")
    resp.headers.setdefault("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    resp.headers.setdefault("Access-Control-Allow-Headers", ALLOWED_HEADERS)
    resp.headers.setdefault("Access-Control-Max-Age", "86400")
    return resp


def _web_file(directory, filename, cache="public, max-age=300"):
    resp = send_from_directory(directory, filename, conditional=True)
    resp.headers["Cache-Control"] = cache
    return resp


@app.get("/")
@app.get("/index.html")
def web_index():
    # ?room=XXXX 는 클라이언트(core.js)가 읽어 자동 입장한다. HTML 은 항상 새로 받도록 no-cache.
    return _web_file(BASE_DIR, "index.html", "no-cache")


@app.get("/css/<path:filename>")
def web_css(filename):
    return _web_file(os.path.join(BASE_DIR, "css"), filename)


@app.get("/js/<path:filename>")
def web_js(filename):
    return _web_file(os.path.join(BASE_DIR, "js"), filename)


@app.get("/img/<path:filename>")
def web_img(filename):
    # v2.3.0 — 틀린그림찾기 고급 일러스트(img/spot/*.webp) 정적 서빙
    return _web_file(os.path.join(BASE_DIR, "img"), filename, "public, max-age=86400")


@app.get("/favicon.ico")
def web_favicon():
    return ("", 204)


@app.get("/healthz")
def web_healthz():
    return jsonify({"ok": True, "app": "biggame-web", "version": APP_VERSION})


init_db()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5057")), debug=False)
