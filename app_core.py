"""《빅게임》 백엔드 — 공통 기반 (app_core.py · v2.7.0)

설정 상수 · 게임 카탈로그 · SQLite DB·스키마(init_db) · 플레이어 식별(ident) · 프로필 · 방 설정 기억(room_prefs) 유틸.
라우트(HTTP 엔드포인트)는 routes_*.py 에 있다. app.py 가 이 모듈을 불러 한 프로세스로 묶는다.
"""

from flask import jsonify, request
import economy
import game_abalone
import game_alkkagi
import game_black_white
import game_blackjack
import game_connect4
import game_davinci
import game_gomoku
import game_halli
import game_indian_poker
import game_lost_cities
import game_muffin_time
import game_onecard
import game_othello
import game_ox_quiz
import game_quoridor
import game_reaction
import game_rummi
import game_spot_diff
import game_yacht
import game_common as gc
import json
import os
import sqlite3
import time


APP_VERSION = "2.9.0"


BASE_DIR = os.path.dirname(os.path.abspath(__file__))


DATA_DIR = os.environ.get("DATA_DIR", BASE_DIR)


DB_PATH = os.path.join(DATA_DIR, "neon_board.db")


def configure_paths(data_dir=None):
    """v2.6.0 — DATA_DIR 환경변수를 다시 읽어 DB 경로를 갱신한다.
    (테스트 harness 가 Harness 마다 DATA_DIR 을 바꿔 importlib.reload(app) 하므로 app.py 가 import 때마다 부른다.
     실제 배포에서는 모듈 import 시점의 값과 같다.)"""
    global BASE_DIR, DATA_DIR, DB_PATH
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    DATA_DIR = data_dir or os.environ.get("DATA_DIR", BASE_DIR)
    DB_PATH = os.path.join(DATA_DIR, "neon_board.db")
    os.makedirs(DATA_DIR, exist_ok=True)
    return DB_PATH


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


PRESENCE_TTL = 50.0        # 최근 50초 안에 접속(heartbeat/poll)한 사람만 온라인


INVITE_TTL = 120.0         # 초대 유효 시간 2분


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
    # v2.9.0 — 첫 접속 입구: 닉네임을 한 번도 정하지 않았고 아직 아무것도 안 한 새 계정이면 입구를 띄운다
    nickname_set = bool(row is not None and row["nickname"])
    try:
        fresh = economy._is_fresh_account(economy._row(conn, uid))
    except Exception:
        fresh = False
    welcome_needed = (not nickname_set) and bool(fresh)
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
            "nicknameSet": nickname_set,
            "welcomeNeeded": welcome_needed,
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
        "nicknameSet": nickname_set,
        "welcomeNeeded": welcome_needed,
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
