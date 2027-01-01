"""《빅게임》 v2.7.0 — 코인 경제 · 무손실 이중 백업 (economy.py)

· 코인 지급: 신규 웰컴 +150 · 승리 +20 · 패배/무승부 +5 · 일일 출석 +100
· v2.7.0 — 배경 슬롯(bg) 추가 · 옛 fox/shiba 등 없어진 아이템은 안전 정규화(기본 곰 폴백)
· 동일 판 중복 수령 차단: economy_ledger (user_id, key) 기본키로 한 판에 한 번만 지급
· 무손실 이중 백업: HMAC-SHA256 서명 스냅샷 토큰 + 백업 코드(기기 변경용)
  → 브라우저 localStorage(bg_profile_v1) 자동 저장 → /api/profile/sync 로 100% 복원
"""
import base64
import hashlib
import hmac
import json
import os
import sqlite3
import time

import shop_data

WELCOME_BONUS = 150
WIN_REWARD = 20
FINISH_REWARD = 5
DAILY_REWARD = 100

KST_OFFSET = 9 * 3600
SNAPSHOT_VERSION = 1
SNAPSHOT_PREFIX = "BG21"
MAX_COINS = 9_999_999

# 서명 키 (환경변수로 덮어쓸 수 있음 — 공개 저장소 기본값은 게임용 간단 변조 방지)
SECRET = os.environ.get(
    "BG_SNAPSHOT_SECRET", "biggame-v2.1.0-economy-snapshot::7c1f9a0b3e5d"
).encode("utf-8")

# 간단 금칙어 필터 (닉네임)
BAD_WORDS = (
    "시발", "씨발", "시팔", "씨팔", "병신", "개새끼", "좆", "지랄", "엠창",
    "빡대가리", "한남", "김치녀", "창녀", "걸레", "fuck", "shit", "bitch",
    "asshole", "nigger", "cunt",
)

SQL_SCHEMA = """
CREATE TABLE IF NOT EXISTS economy (
    user_id TEXT PRIMARY KEY,
    coins INTEGER NOT NULL DEFAULT 0,
    skin TEXT NOT NULL DEFAULT 'bear',
    hat TEXT NOT NULL DEFAULT 'none',
    face TEXT NOT NULL DEFAULT 'none',
    acc TEXT NOT NULL DEFAULT 'none',
    bg TEXT NOT NULL DEFAULT 'classic_wood',
    owned TEXT NOT NULL DEFAULT '[]',
    last_daily TEXT NOT NULL DEFAULT '',
    welcome INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL DEFAULT 0,
    updated_at REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS economy_ledger (
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, key)
);
"""


def init_db(conn):
    conn.executescript(SQL_SCHEMA)
    # v2.7.0 마이그레이션 — 배경 슬롯(bg) 컬럼 추가 (기존 DB 는 classic_wood 기본)
    try:
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(economy)")}
        if "bg" not in cols:
            conn.execute("ALTER TABLE economy ADD COLUMN bg TEXT NOT NULL DEFAULT 'classic_wood'")
    except Exception:
        pass


def kst_day(now=None):
    """한국 시간(KST) 기준 YYYY-MM-DD — 출석 보상 1일 1회 판정."""
    now = time.time() if now is None else float(now)
    return time.strftime("%Y-%m-%d", time.gmtime(now + KST_OFFSET))


# ---------------------------------------------------------------- 계정·코인

def _owned_list(raw):
    try:
        return shop_data.normalize_owned(json.loads(raw) if raw else [])
    except Exception:
        return []


def account_dict(row):
    if row is None:
        return {
            "coins": 0,
            "skin": shop_data.DEFAULT_AVATAR["skin"],
            "hat": shop_data.DEFAULT_AVATAR["hat"],
            "face": shop_data.DEFAULT_AVATAR["face"],
            "acc": shop_data.DEFAULT_AVATAR["acc"],
            "bg": shop_data.DEFAULT_AVATAR["bg"],
            "owned": [],
            "lastDaily": "",
            "welcome": False,
            "updatedAt": 0.0,
            "createdAt": 0.0,
        }
    keys = row.keys() if hasattr(row, "keys") else []
    owned = _owned_list(row["owned"])
    # v2.7.0 — 옛 fox/shiba · 없어진 아이템은 normalize_avatar / avatar_owned 가 기본값(곰 등)으로 폴백
    av = shop_data.avatar_owned(owned, {
        "skin": row["skin"],
        "hat": row["hat"],
        "face": row["face"],
        "acc": row["acc"],
        "bg": row["bg"] if "bg" in keys else shop_data.DEFAULT_AVATAR["bg"],
    })
    return {
        "coins": int(row["coins"] or 0),
        "skin": av["skin"],
        "hat": av["hat"],
        "face": av["face"],
        "acc": av["acc"],
        "bg": av["bg"],
        "owned": owned,
        "lastDaily": row["last_daily"] or "",
        "welcome": bool(row["welcome"]),
        "updatedAt": float(row["updated_at"] or 0),
        "createdAt": float(row["created_at"] or 0),
    }


def avatar_of(acc):
    return shop_data.normalize_avatar({
        "skin": acc.get("skin"),
        "hat": acc.get("hat"),
        "face": acc.get("face"),
        "acc": acc.get("acc"),
        "bg": acc.get("bg"),
    })


def _row(conn, uid):
    return conn.execute("SELECT * FROM economy WHERE user_id=?", (uid,)).fetchone()


def ensure_account(conn, uid, now=None):
    """계정이 없으면 웰컴 +150 코인과 함께 만든다 (중복 지급 불가 — welcome 원장 키)."""
    if not uid:
        return None
    now = time.time() if now is None else float(now)
    row = _row(conn, uid)
    if row is not None:
        return row
    conn.execute(
        "INSERT OR IGNORE INTO economy(user_id, coins, skin, hat, face, acc, owned, last_daily, welcome, created_at, updated_at) "
        "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        (uid, WELCOME_BONUS, "bear", "none", "none", "none", "[]", "", 1, now, now),
    )
    ins = conn.execute(
        "INSERT OR IGNORE INTO economy_ledger(user_id, key, amount, created_at) VALUES(?,?,?,?)",
        (uid, "welcome", WELCOME_BONUS, now),
    )
    if ins.rowcount == 0:
        # 이미 웰컴을 받은 흔적이 있으면 코인을 다시 얹지 않는다 (원장 기준)
        conn.execute("UPDATE economy SET coins=0, welcome=1, created_at=?, updated_at=? WHERE user_id=?",
                     (now, now, uid))
    return _row(conn, uid)


def peek(conn, uid):
    """계정을 새로 만들지 않고 읽기만 (없으면 기본값)."""
    row = _row(conn, uid) if uid else None
    return account_dict(row)


def avatars_for(conn, pids):
    """여러 플레이어의 아바타를 한 번에 — rooms/players/presence 응답용."""
    pids = [p for p in (pids or []) if p]
    out = {}
    if not pids:
        return out
    marks = ",".join("?" * len(pids))
    try:
        rows = conn.execute(
            "SELECT user_id, skin, hat, face, acc, bg FROM economy WHERE user_id IN (%s)" % marks, pids
        ).fetchall()
    except Exception:
        rows = []
    for r in rows:
        out[r["user_id"]] = shop_data.normalize_avatar({
            "skin": r["skin"],
            "hat": r["hat"],
            "face": r["face"],
            "acc": r["acc"],
            "bg": r["bg"],
        })
    for p in pids:
        if p not in out:
            out[p] = dict(shop_data.DEFAULT_AVATAR)
    return out


def add_coins(conn, uid, amount, key, now, reason=""):
    """원장 키가 처음일 때만 코인을 지급한다 (중복 수령 차단 · 원자적)."""
    amount = int(amount)
    try:
        conn.execute(
            "INSERT INTO economy_ledger(user_id, key, amount, created_at) VALUES(?,?,?,?)",
            (uid, key, amount, now),
        )
    except sqlite3.IntegrityError:
        cur = _row(conn, uid)
        return {"ok": True, "duplicate": True, "granted": 0, "coins": int(cur["coins"]) if cur else 0, "reason": reason}
    conn.execute(
        "UPDATE economy SET coins=MAX(0, MIN(?, coins + ?)), updated_at=? WHERE user_id=?",
        (MAX_COINS, amount, now, uid),
    )
    cur = _row(conn, uid)
    return {"ok": True, "duplicate": False, "granted": amount, "coins": int(cur["coins"]) if cur else 0, "reason": reason}


def award_game(conn, uid, code, round_no, won, now=None, match=None):
    """게임 종료 정산 — 승리 +20 / 패배·무승부 +5. 같은 판(방+매치)은 딱 한 번만 지급."""
    now = time.time() if now is None else float(now)
    if not uid or str(uid).startswith("bot") or ":bot" in str(uid):
        return {"ok": True, "granted": 0, "duplicate": False, "coins": 0, "reason": "bot"}
    ensure_account(conn, uid, now)
    amount = WIN_REWARD if won else FINISH_REWARD
    reason = "win" if won else "finish"
    key = "game:%s:%s" % (code or "-", match if match else round_no)
    res = add_coins(conn, uid, amount, key, now, reason)
    res["kind"] = reason
    return res


def claim_daily(conn, uid, now=None):
    """일일 출석 보상 +100 — 하루(KST)에 한 번만."""
    now = time.time() if now is None else float(now)
    acc = account_dict(ensure_account(conn, uid, now))
    day = kst_day(now)
    if acc["lastDaily"] == day:
        return {"ok": True, "duplicate": True, "granted": 0, "coins": acc["coins"], "day": day}
    res = add_coins(conn, uid, DAILY_REWARD, "daily:" + day, now, "daily")
    conn.execute("UPDATE economy SET last_daily=?, updated_at=? WHERE user_id=?", (day, now, uid))
    cur = _row(conn, uid)
    return {"ok": True, "duplicate": bool(res["duplicate"]), "granted": int(res["granted"]),
            "coins": int(cur["coins"]) if cur else acc["coins"], "day": day}


def economy_payload(conn, uid, now=None):
    """프론트에 내려 주는 내 경제·아바타 상태."""
    now = time.time() if now is None else float(now)
    acc = account_dict(ensure_account(conn, uid, now))
    return {
        "coins": acc["coins"],
        "skin": acc["skin"],
        "hat": acc["hat"],
        "face": acc["face"],
        "acc": acc["acc"],
        "bg": acc["bg"],
        "avatar": avatar_of(acc),
        "owned": acc["owned"],
        "lastDaily": acc["lastDaily"],
        "dailyAvailable": acc["lastDaily"] != kst_day(now),
        "welcome": acc["welcome"],
        "updatedAt": acc["updatedAt"],
    }


# ---------------------------------------------------------------- 닉네임

def validate_nickname(raw):
    """2~12자 한글·영문·숫자(+공백 정리) · 간단 금칙어 필터. (정리된 이름, 오류문구) 반환."""
    if raw is None:
        return None, "닉네임을 입력해 주세요"
    s = str(raw)
    s = "".join(ch for ch in s if ch.isprintable() and ch not in "\u200b\u200c\u200d\ufeff")
    s = " ".join(s.split()).strip()
    if not s:
        return None, "닉네임을 입력해 주세요"
    if len(s) < 2 or len(s) > 12:
        return None, "닉네임은 2~12자로 입력해 주세요"
    for ch in s:
        if ch == " ":
            continue
        o = ord(ch)
        if (0xAC00 <= o <= 0xD7A3) or (0x3131 <= o <= 0x318E) or (0x30A1 <= o <= 0x30FA):
            continue
        if (48 <= o <= 57) or (65 <= o <= 90) or (97 <= o <= 122):
            continue
        return None, "닉네임은 한글·영문·숫자만 쓸 수 있어요"
    low = s.lower().replace(" ", "")
    for w in BAD_WORDS:
        if w in low:
            return None, "사용할 수 없는 닉네임이에요"
    return s, None


def apply_nickname(conn, uid, name, now):
    """profiles · room_players · presence 이름을 한 번에 바꾼다."""
    conn.execute(
        "INSERT INTO profiles(user_id, nickname, updated_at) VALUES(?,?,?) "
        "ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname, updated_at=excluded.updated_at",
        (uid, name, now),
    )
    conn.execute("UPDATE room_players SET name=? WHERE pid=? AND bot=0", (name, uid))
    conn.execute("UPDATE presence SET name=? WHERE user_id=?", (name, uid))


def apply_welcome(conn, uid, name, starter, now=None):
    """v2.9.0 — 첫 접속 입구: 닉네임 설정 + 시작 캐릭터 장착을 한 번에.
    시작 캐릭터 4종(곰·토끼·병아리·고양이) 중 무료 기본(곰·병아리)은 그대로,
    원래 코인으로 사던 일반(N) 캐릭터(토끼·고양이)는 첫 접속 선물로 보유 처리한다."""
    now = time.time() if now is None else float(now)
    if starter not in shop_data.STARTER_SKINS or shop_data.get_item("skin", starter) is None:
        starter = "bear"
    ensure_account(conn, uid, now)
    acc = account_dict(_row(conn, uid))
    owned = list(acc["owned"])
    it = shop_data.get_item("skin", starter)
    key = shop_data.item_key("skin", starter)
    if it is not None and not it["free"] and starter in shop_data.STARTER_GIFT and key not in owned:
        owned.append(key)
    owned = shop_data.normalize_owned(owned)
    apply_nickname(conn, uid, name, now)
    conn.execute(
        "UPDATE economy SET owned=?, skin=?, updated_at=? WHERE user_id=?",
        (json.dumps(owned, ensure_ascii=False), starter, now, uid),
    )
    cur = account_dict(_row(conn, uid))
    return {"avatar": avatar_of(cur), "starter": starter, "owned": owned}


# ---------------------------------------------------------------- 서명 스냅샷 · 백업 코드

def _b64e(raw):
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64d(s):
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


def _sig(body_b64):
    return hmac.new(SECRET, body_b64.encode("ascii"), hashlib.sha256).hexdigest()[:24]


def build_snapshot(conn, uid, now=None):
    """지금 내 계정의 서명 대상 스냅샷 (코인 · 아바타 · 보유 소품 · 닉네임 · 출석 기록)."""
    now = time.time() if now is None else float(now)
    acc = account_dict(ensure_account(conn, uid, now))
    prow = conn.execute("SELECT nickname FROM profiles WHERE user_id=?", (uid,)).fetchone()
    nick = (prow["nickname"] if prow and prow["nickname"] else None) or "플레이어"
    return {
        "v": SNAPSHOT_VERSION,
        "uid": uid,
        "nickname": nick,
        "coins": acc["coins"],
        "skin": acc["skin"],
        "hat": acc["hat"],
        "face": acc["face"],
        "acc": acc["acc"],
        "bg": acc["bg"],
        "owned": list(acc["owned"]),
        "lastDaily": acc["lastDaily"],
        "at": now,
    }


def sign_snapshot(snap):
    body = _b64e(json.dumps(snap, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    return "%s.%s.%s" % (SNAPSHOT_PREFIX, body, _sig(body))


def verify_snapshot(token):
    """서명 검증 → (snap, 오류문구). 조작(코인·소품 바꿔치기)하면 서명이 맞지 않아 거부된다."""
    if not isinstance(token, str):
        return None, "백업 코드가 올바르지 않아요"
    t = token.strip()
    if t.startswith("BG21-"):
        t = t[5:]
    t = "".join(t.split())
    parts = t.split(".")
    if len(parts) != 3 or parts[0] != SNAPSHOT_PREFIX or not parts[1] or not parts[2]:
        return None, "백업 코드가 올바르지 않아요"
    body, sig = parts[1], parts[2]
    try:
        expect = _sig(body)
        sig_ok = hmac.compare_digest(sig.encode("utf-8"), expect.encode("ascii"))
    except Exception:
        sig_ok = False
    if not sig_ok:
        return None, "백업 코드 서명이 맞지 않아요 (변조된 코드예요)"
    try:
        snap = json.loads(_b64d(body).decode("utf-8"))
    except Exception:
        return None, "백업 코드가 올바르지 않아요"
    if not isinstance(snap, dict) or snap.get("v") != SNAPSHOT_VERSION:
        return None, "지원하지 않는 백업 코드예요"
    coins = snap.get("coins")
    if not isinstance(coins, int) or isinstance(coins, bool) or coins < 0 or coins > MAX_COINS:
        return None, "백업 코드가 올바르지 않아요"
    owned = snap.get("owned")
    if not isinstance(owned, list) or len(owned) > 64:
        return None, "백업 코드가 올바르지 않아요"
    av = shop_data.avatar_owned(shop_data.normalize_owned(owned), snap)
    snap["owned"] = shop_data.normalize_owned(owned)
    snap.update(av)
    return snap, None


def snapshot_token(conn, uid, now=None):
    return sign_snapshot(build_snapshot(conn, uid, now))


def make_backup_code(conn, uid, now=None):
    """기기 변경·캐시 삭제 대비 백업 코드 — 서명 스냅샷 토큰과 같은 형식(BG21.<본문>.<서명>)."""
    return snapshot_token(conn, uid, now)


def parse_backup_code(code):
    return verify_snapshot(code)


def _apply_snapshot(conn, uid, snap, now):
    """검증된 스냅샷을 지금 계정(uid)에 복원한다 — 코인·아바타·소품·출석 기록·닉네임."""
    owned = shop_data.normalize_owned(snap.get("owned"))
    av = shop_data.avatar_owned(owned, snap)
    coins = int(snap.get("coins") or 0)
    last_daily = str(snap.get("lastDaily") or "")[:10]
    conn.execute("INSERT OR IGNORE INTO economy(user_id, coins, skin, hat, face, acc, bg, owned, last_daily, welcome, created_at, updated_at) "
                 "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                 (uid, coins, av["skin"], av["hat"], av["face"], av["acc"], av["bg"],
                  json.dumps(owned, ensure_ascii=False), last_daily, 1, now, now))
    conn.execute(
        "UPDATE economy SET coins=?, skin=?, hat=?, face=?, acc=?, bg=?, owned=?, last_daily=?, welcome=1, updated_at=? WHERE user_id=?",
        (coins, av["skin"], av["hat"], av["face"], av["acc"], av["bg"],
         json.dumps(owned, ensure_ascii=False), last_daily, now, uid),
    )
    conn.execute("INSERT OR IGNORE INTO economy_ledger(user_id, key, amount, created_at) VALUES(?,?,?,?)",
                 (uid, "welcome", WELCOME_BONUS, now))
    # 웰컴 중복 지급 방지 표시
    conn.execute("INSERT OR IGNORE INTO economy_ledger(user_id, key, amount, created_at) VALUES(?,?,?,?)",
                 (uid, "restored:%s" % str(snap.get("uid") or "-"), 0, now))
    nick = snap.get("nickname")
    clean, err = validate_nickname(nick) if nick else (None, None)
    if clean and not err:
        apply_nickname(conn, uid, clean, now)
    return shop_data.avatar_owned(owned, av)


def _is_fresh_account(row):
    """아직 아무것도 안 한 새 계정(웰컴 150 만 있는 상태)인지 — 이럴 때만 옛 스냅샷으로 덮어쓴다."""
    if row is None:
        return True
    acc = account_dict(row)
    return bool(
        acc["welcome"]
        and acc["coins"] == WELCOME_BONUS
        and not acc["owned"]
        and acc["lastDaily"] == ""
        and acc["skin"] == "bear" and acc["hat"] == "none" and acc["face"] == "none" and acc["acc"] == "none"
        and acc["bg"] == "classic_wood"
        and abs(acc["updatedAt"] - acc["createdAt"]) < 1e-6
    )


def sync_snapshot(conn, uid, token, now=None):
    """접속 즉시 자동 동기화 — 같은 uid 의 서명 스냅샷이 서버보다 새로우면(또는 서버가 빈 새 계정이면) 복원."""
    now = time.time() if now is None else float(now)
    snap, err = verify_snapshot(token)
    if snap is None:
        return {"ok": False, "error": err}
    if snap.get("uid") != uid:
        return {"ok": False, "error": "다른 기기의 백업 코드예요 — [백업 코드 불러오기]로 복원해 주세요"}
    row = _row(conn, uid)
    if row is not None and not _is_fresh_account(row):
        if float(snap.get("at") or 0) <= float(row["updated_at"] or 0):
            return {
                "ok": True, "restored": False,
                "economy": economy_payload(conn, uid, now),
                "token": snapshot_token(conn, uid, now),
            }
    ensure_account(conn, uid, now)
    _apply_snapshot(conn, uid, snap, now)
    return {
        "ok": True, "restored": True,
        "economy": economy_payload(conn, uid, now),
        "token": snapshot_token(conn, uid, now),
    }


def restore_backup(conn, uid, code, now=None):
    """[백업 코드 불러오기] — 다른 기기/새 계정(uid)에도 서명만 맞으면 그대로 복원한다."""
    now = time.time() if now is None else float(now)
    snap, err = verify_snapshot(code)
    if snap is None:
        return {"ok": False, "error": err}
    ensure_account(conn, uid, now)
    _apply_snapshot(conn, uid, snap, now)
    return {
        "ok": True, "restored": True,
        "economy": economy_payload(conn, uid, now),
        "token": snapshot_token(conn, uid, now),
    }
