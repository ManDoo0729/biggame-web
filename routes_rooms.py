"""《빅게임》 백엔드 — 방·초대·접속 API 라우트 (routes_rooms.py · v2.6.0 코드 대분리)

Blueprint `bp` — /api/load · /api/profile · /api/heartbeat · /api/presence · /api/invites* · /api/rooms* · /api/room/<code>/*
"""

from flask import Blueprint, jsonify, request
import economy
import game_common as gc
import json
import random
import shop_data
import time
import uuid
from app_core import APP_VERSION, BOT_LEVELS, GAME_CATALOG, GAME_MODS, INVITE_TTL, PRESENCE_TTL, TIMER_FACTOR, TIMER_MODES, _prefs_get, _prefs_save, _profile_name, _profile_payload, _room_settings, _turn_secs, body, clean_name, db, err, ident
from room_core import EMOTE_COOLDOWN, EMOTE_EMOJIS, _EMOTES, _EMOTE_LAST, _EMOTE_LOCK, _as_bool, _award, _bot_name, _build_room_response, _cleanup_rooms, _emotes_add, _emotes_feed, _expire_invites, _force_finish, _is_ai_uid, _maintain_room, _new_code, _players, _presence_online, _presence_touch, _reindex, _remaining_seats, _remove_from_waiting_room, _resume_deadline, _room_of_user, _run_ticks, _save_state, _unique_name

bp = Blueprint('rooms', __name__)


@bp.get("/api/load")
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


@bp.get("/api/profile")
def api_profile_get():
    uid, role, guest = ident()
    conn = db()
    p = _profile_payload(conn, uid)
    conn.close()
    return jsonify({"ok": True, "profile": p})


@bp.post("/api/profile")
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


@bp.get("/api/heartbeat")
@bp.post("/api/heartbeat")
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


@bp.get("/api/presence")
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


@bp.get("/api/invites")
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


@bp.post("/api/invites")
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


@bp.post("/api/invites/<int:inv_id>/accept")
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


@bp.post("/api/invites/<int:inv_id>/decline")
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


@bp.get("/api/rooms")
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


@bp.get("/api/rooms/public")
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


@bp.post("/api/rooms")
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


@bp.post("/api/room/<code>/join")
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


@bp.post("/api/room/<code>/away")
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


@bp.get("/api/room/<code>")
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


@bp.post("/api/room/<code>/action")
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


@bp.post("/api/room/<code>/addbot")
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


@bp.post("/api/room/<code>/removebot")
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


@bp.post("/api/room/<code>/config")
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


@bp.post("/api/room/<code>/start")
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


@bp.post("/api/room/<code>/rematch")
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


@bp.post("/api/room/<code>/leave")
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


@bp.post("/api/room/<code>/back_to_waiting")
@bp.post("/api/room/<code>/return_lobby")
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


@bp.post("/api/room/<code>/kick")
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


@bp.post("/api/room/<code>/emote")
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
