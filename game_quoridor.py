"""쿼리도 — 9x9 보드, 벽을 세워 상대를 막고 골에 먼저 도착한다. 2인 또는 4인."""
from collections import deque
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, seat_of, first_seat

NAME = "쿼리도"
TAG = "9x9 벽 미로 대전"
DESC = "벽을 세워 길을 막고, 반대편 골에 먼저 도착하라"
ICON = "wall"
COLOR = "#D9822B"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 25
RULES = [
    "2인은 벽 10개, 4인은 5개로 시작해요",
    "한 턴에 1칸 이동하거나 벽 1개를 놓아요",
    "막히면 상대 말을 뛰어넘거나 옆으로 돌아가요",
    "벽은 2칸을 막고, 길을 완전히 막을 수 없어요",
    "상대편 골 라인에 먼저 닿으면 승리!",
]

DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1)]


SETTINGS = [
    {"id": "walls", "label": "벽 개수", "type": "choice", "options": [{"v": 6, "label": "적게 (6)"}, {"v": 10, "label": "기본 (10)"}, {"v": 14, "label": "많이 (14)"}], "default": 10},
]


def valid_count(n):
    return n in (2, 4)


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("quoridor", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    w = int((st.get("settings") or {}).get("walls", 10))
    w4 = max(3, round(w / 2))
    if n == 2:
        setup = [(8, 4, "row0", w), (0, 4, "row8", w)]
    else:
        setup = [
            (8, 4, "row0", w4),
            (0, 4, "row8", w4),
            (4, 0, "col8", w4),
            (4, 8, "col0", w4),
        ]
    for i, (r, c, goal, walls) in enumerate(setup):
        st["players"][i].update({"r": r, "c": c, "goal": goal, "walls": walls})
    st["wh"] = []
    st["wv"] = []
    st["wall_owner"] = {"h": {}, "v": {}}
    st["turn"] = first_seat(rng, n)   # v2.6.0 — 선공 랜덤
    st["last_action"] = None
    return st

def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def wall_hits_wall(wh, wv, o, r, c):
    """엄격한 벽 겹침·교차 검사.

    - 수평 벽 H(r,c)는 가로선 y=r+1 위에서 x=c..c+2 구간을 차지한다.
      따라서 같은 행의 H(r,c-1), H(r,c+1)과 한 칸 겹친다.
    - 수직 벽 V(r,c)는 세로선 x=c+1 위에서 y=r..r+2 구간을 차지한다.
      따라서 같은 열의 V(r-1,c), V(r+1,c)와 한 칸 겹친다.
    - H(r,c)와 V(r,c)는 중심 (r,c)에서 십자로 교차한다.
    """
    idx = r * 8 + c
    if o == "h":
        if idx in wh:
            return "이미 벽이 있습니다"
        if idx in wv:
            return "벽이 교차합니다"
        if c > 0 and (r * 8 + c - 1) in wh:
            return "다른 벽과 겹칩니다"
        if c < 7 and (r * 8 + c + 1) in wh:
            return "다른 벽과 겹칩니다"
        return None
    if o == "v":
        if idx in wv:
            return "이미 벽이 있습니다"
        if idx in wh:
            return "벽이 교차합니다"
        if r > 0 and ((r - 1) * 8 + c) in wv:
            return "다른 벽과 겹칩니다"
        if r < 7 and ((r + 1) * 8 + c) in wv:
            return "다른 벽과 겹칩니다"
        return None
    return "벽 방향 오류"


def _is_goal(r, c, goal):
    if goal == "row0":
        return r == 0
    if goal == "row8":
        return r == 8
    if goal == "col8":
        return c == 8
    if goal == "col0":
        return c == 0
    return False


def edge_open(wh, wv, r, c, dr, dc):
    if dr == 1:
        if r >= 8:
            return False
        return not ((r * 8 + c) in wh or (c > 0 and (r * 8 + c - 1) in wh))
    if dr == -1:
        if r <= 0:
            return False
        rr = r - 1
        return not ((rr * 8 + c) in wh or (c > 0 and (rr * 8 + c - 1) in wh))
    if dc == 1:
        if c >= 8:
            return False
        return not ((r * 8 + c) in wv or (r > 0 and ((r - 1) * 8 + c) in wv))
    if dc == -1:
        if c <= 0:
            return False
        cc = c - 1
        return not ((r * 8 + cc) in wv or (r > 0 and ((r - 1) * 8 + cc) in wv))
    return False


def legal_moves(st, seat):
    wh, wv = set(st["wh"]), set(st["wv"])
    p = st["players"][seat]
    occ = {(q["r"], q["c"]) for i, q in enumerate(st["players"]) if i != seat}
    r, c = p["r"], p["c"]
    out = []
    for dr, dc in DIRS:
        nr, nc = r + dr, c + dc
        if not (0 <= nr <= 8 and 0 <= nc <= 8):
            continue
        if not edge_open(wh, wv, r, c, dr, dc):
            continue
        if (nr, nc) not in occ:
            out.append([nr, nc])
            continue
        jr, jc = r + 2 * dr, c + 2 * dc
        can_jump = (
            0 <= jr <= 8
            and 0 <= jc <= 8
            and edge_open(wh, wv, nr, nc, dr, dc)
            and (jr, jc) not in occ
        )
        if can_jump:
            out.append([jr, jc])
        else:
            for pr, pc in ((-dc, dr), (dc, -dr)):
                sr, sc = nr + pr, nc + pc
                if (
                    0 <= sr <= 8
                    and 0 <= sc <= 8
                    and (sr, sc) not in occ
                    and edge_open(wh, wv, nr, nc, pr, pc)
                ):
                    out.append([sr, sc])
    return out


def bfs_dist(wh, wv, start, goal):
    sr, sc = start
    if _is_goal(sr, sc, goal):
        return 0
    dq = deque([(sr, sc, 0)])
    seen = {(sr, sc)}
    while dq:
        r, c, d = dq.popleft()
        for dr, dc in DIRS:
            nr, nc = r + dr, c + dc
            if (
                0 <= nr <= 8
                and 0 <= nc <= 8
                and (nr, nc) not in seen
                and edge_open(wh, wv, r, c, dr, dc)
            ):
                if _is_goal(nr, nc, goal):
                    return d + 1
                seen.add((nr, nc))
                dq.append((nr, nc, d + 1))
    return -1


def bfs_path(wh, wv, start, goal):
    dq = deque([start])
    prev = {start: None}
    end = None
    while dq:
        cur = dq.popleft()
        if _is_goal(cur[0], cur[1], goal):
            end = cur
            break
        for dr, dc in DIRS:
            nr, nc = cur[0] + dr, cur[1] + dc
            if (
                0 <= nr <= 8
                and 0 <= nc <= 8
                and (nr, nc) not in prev
                and edge_open(wh, wv, cur[0], cur[1], dr, dc)
            ):
                prev[(nr, nc)] = cur
                dq.append((nr, nc))
    if end is None:
        return None
    path = []
    cur = end
    while cur is not None:
        path.append(cur)
        cur = prev[cur]
    return path[::-1]


def wall_legal(st, o, r, c):
    if not (0 <= r <= 7 and 0 <= c <= 7):
        return False, "벽 위치가 범위를 벗어났습니다"
    wh, wv = set(st["wh"]), set(st["wv"])
    idx = r * 8 + c
    why = wall_hits_wall(wh, wv, o, r, c)
    if why:
        return False, why
    if o == "h":
        nwh, nwv = wh | {idx}, wv
    else:
        nwh, nwv = wh, wv | {idx}
    for i, p in enumerate(st["players"]):
        if bfs_dist(nwh, nwv, (p["r"], p["c"]), p["goal"]) < 0:
            return False, "상대의 길을 완전히 막을 수 없습니다"
    return True, None


def _next_turn(st, now, secs, rng):
    n = len(st["players"])
    t = (int(st.get("turn", 0)) + 1) % n
    set_turn(st, t, secs, now)


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    p = st["players"][seat]
    t = data.get("type")
    if t == "move":
        try:
            r, c = int(data.get("r")), int(data.get("c"))
        except Exception:
            return False, "이동 위치 오류"
        if [r, c] not in legal_moves(st, seat):
            return False, "이동할 수 없는 칸입니다"
        fr, fc = p["r"], p["c"]
        p["r"], p["c"] = r, c
        fx(st, "move", seat=seat, r=r, c=c, fr=fr, fc=fc)
        st["last_action"] = {
            "seat": seat,
            "type": "move",
            "r": r,
            "c": c,
            "fr": fr,
            "fc": fc,
            "seq": st.get("seq", 0),
        }
        log(st, f"{p['name']} ({r + 1},{c + 1})로 이동")
        if _is_goal(r, c, p["goal"]):
            finish(
                st,
                seat,
                [seat] + [i for i in range(len(st["players"])) if i != seat],
                now,
            )
            fx(st, "win", seat=seat)
            log(st, f"{p['name']} 골인! 승리!")
            return True, None
        _next_turn(st, now, secs, rng)
        return True, None
    if t == "wall":
        o = data.get("o")
        try:
            r, c = int(data.get("r")), int(data.get("c"))
        except Exception:
            return False, "벽 위치 오류"
        if p["walls"] <= 0:
            return False, "남은 벽이 없습니다"
        ok, msg = wall_legal(st, o, r, c)
        if not ok:
            return False, msg
        (st["wh"] if o == "h" else st["wv"]).append(r * 8 + c)
        st.setdefault("wall_owner", {"h": {}, "v": {}}).setdefault(o, {})[str(r * 8 + c)] = seat
        p["walls"] -= 1
        fx(st, "wall", seat=seat, o=o, r=r, c=c)
        st["last_action"] = {
            "seat": seat,
            "type": "wall",
            "o": o,
            "r": r,
            "c": c,
            "seq": st.get("seq", 0),
        }
        log(st, f"{p['name']} {'가로' if o == 'h' else '세로'} 벽 설치 ({r + 1},{c + 1})")
        _next_turn(st, now, secs, rng)
        return True, None
    return False, "알 수 없는 동작"


def _all_wall_ok(st, o, r, c):
    ok, _ = wall_legal(st, o, r, c)
    return ok


def bot_move(st, seat, now, secs, rng):
    wh, wv = set(st["wh"]), set(st["wv"])
    p = st["players"][seat]
    lm = legal_moves(st, seat)
    # 1) immediate win
    for cell in lm:
        if _is_goal(cell[0], cell[1], p["goal"]):
            return action(st, seat, {"type": "move", "r": cell[0], "c": cell[1]}, now, secs, rng)
    my_dist = bfs_dist(wh, wv, (p["r"], p["c"]), p["goal"])
    # 2) consider a wall
    if p["walls"] > 0:
        opps = [i for i in range(len(st["players"])) if i != seat]
        best = None
        for i in opps:
            q = st["players"][i]
            d = bfs_dist(wh, wv, (q["r"], q["c"]), q["goal"])
            if best is None or d < best[1]:
                best = (i, d, q)
        oi, od, oq = best
        wants_wall = (od <= my_dist + 1 or od <= 4) and my_dist > 2
        if p["walls"] <= 2 and od > 2:
            wants_wall = False
        if wants_wall and od > 3 and rng.random() < 0.5:
            wants_wall = False
        if wants_wall:
            path = bfs_path(wh, wv, (oq["r"], oq["c"]), oq["goal"]) or []
            cands = set()
            for (r, c) in path[: min(len(path), 9)]:
                for rr in (r - 1, r):
                    for cc in (c - 1, c):
                        if 0 <= rr <= 7 and 0 <= cc <= 7:
                            cands.add(("h", rr, cc))
                            cands.add(("v", rr, cc))
            scored = []
            for (o, r, c) in cands:
                # 사람과 완전히 같은 검증(겹침·교차·양쪽 경로)을 통과한 벽만 후보로 삼는다
                okw, _why = wall_legal(st, o, r, c)
                if not okw:
                    continue
                idx = r * 8 + c
                if o == "h":
                    nwh, nwv = wh | {idx}, wv
                else:
                    nwh, nwv = wh, wv | {idx}
                nd = bfs_dist(nwh, nwv, (oq["r"], oq["c"]), oq["goal"])
                md = bfs_dist(nwh, nwv, (p["r"], p["c"]), p["goal"])
                if nd < 0 or md < 0:
                    continue
                gain = nd - od
                cost = md - my_dist
                rel = gain - cost
                if gain >= 1 and rel >= 1 and cost <= 2:
                    scored.append((rel * 4 + gain + rng.uniform(0, 0.8), o, r, c))
            if scored:
                scored.sort(reverse=True)
                sc, o, r, c = scored[0]
                if sc >= 4:
                    return action(st, seat, {"type": "wall", "o": o, "r": r, "c": c}, now, secs, rng)
    # 3) walk the shortest path
    path = bfs_path(wh, wv, (p["r"], p["c"]), p["goal"]) or []
    for cell in path[1:]:
        if cell in lm:
            return action(st, seat, {"type": "move", "r": cell[0], "c": cell[1]}, now, secs, rng)
    if lm:
        best = None
        for (r, c) in lm:
            d = bfs_dist(wh, wv, (r, c), p["goal"])
            if d < 0:
                d = 99
            sc = d + rng.uniform(0, 0.45)
            if best is None or sc < best[0]:
                best = (sc, r, c)
        return action(st, seat, {"type": "move", "r": best[1], "c": best[2]}, now, secs, rng)
    # no pawn move at all: place any legal wall (same strict check as humans)
    for o in ("h", "v"):
        for r in range(8):
            for c in range(8):
                if p["walls"] > 0 and wall_legal(st, o, r, c)[0]:
                    return action(st, seat, {"type": "wall", "o": o, "r": r, "c": c}, now, secs, rng)
    # truly stuck: pass by giving up a turn
    _next_turn(st, now, secs, rng)
    return True, None


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.6, 1.1)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        bot_move(st, t, now, secs, rng)
        return True
    return False


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "quoridor"
    v["seat"] = seat
    wh, wv = set(st["wh"]), set(st["wv"])
    v["wh"] = list(st["wh"])
    v["wv"] = list(st["wv"])
    wo = st.get("wall_owner") or {}
    v["wallSeats"] = {"h": dict(wo.get("h") or {}), "v": dict(wo.get("v") or {})}
    pl = []
    for i, p in enumerate(st["players"]):
        pl.append(
            {
                "name": p["name"],
                "bot": p["bot"],
                "auto": is_auto(st, i),
                "r": p["r"],
                "c": p["c"],
                "goal": p["goal"],
                "walls": p["walls"],
                "dist": bfs_dist(wh, wv, (p["r"], p["c"]), p["goal"]),
                "isTurn": st.get("turn") == i,
            }
        )
    v["players"] = pl
    try:
        wset = int((st.get("settings") or {}).get("walls", 10))
    except Exception:
        wset = 10
    v["wallMax"] = wset if len(st["players"]) == 2 else max(3, round(wset / 2))
    v["lastAction"] = st.get("last_action")
    if seat is not None and st.get("turn") == seat and st["phase"] == "playing":
        v["legal"] = legal_moves(st, seat)
    else:
        v["legal"] = []
    return v
