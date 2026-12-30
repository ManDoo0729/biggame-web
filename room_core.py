"""《빅게임》 백엔드 — 방·게임 상태 코어 (room_core.py · v2.6.0 코드 대분리)

방 코드·좌석·접속(presence)·초대·이모티콘·보상(_award)·턴 진행(_run_ticks/_maintain_room)·
방 응답(_build_room_response)·상태 저장(_save_state). 게임 규칙 자체는 game_<id>.py 에 있다.
"""

import economy
import game_common as gc
import hashlib
import json
import random
import shop_data
import threading
import time
from app_core import APP_VERSION, BOT_NAMES, CODE_CHARS, DISCONNECT_BADGE_SECS, DISCONNECT_KICK_SECS, GAME_MODS, INVITE_TTL, PRESENCE_COLORS, PRESENCE_TTL, _room_settings, _timer_secs_map, _turn_secs, clean_name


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
