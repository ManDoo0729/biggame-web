"""오델로 (리버시) — 8×8, 끼어든 상대 돌을 뒤집어 마지막에 돌이 많은 사람이 승리."""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, first_seat

NAME = "오델로"
TAG = "8x8 뒤집기 두뇌전"
DESC = "둘 수 있는 칸에 돌을 놓아 상대 돌을 뒤집어라 — 마지막에 돌이 많으면 승리!"
ICON = "othello"
COLOR = "#166534"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 30
MINS = 4
RULES = [
    "8×8 · 가운데 4돌에서 흑부터 시작해요",
    "점이 표시된 칸에 놓으면 상대 돌을 뒤집어요",
    "둘 곳이 없으면 자동으로 패스돼요",
    "둘 곳이 모두 없으면 종료 · 돌이 많은 사람 승리!",
]

SIZE = 8
SETTINGS = [
    {"id": "hints", "label": "둘 수 있는 칸 표시", "type": "toggle", "default": True},
]
DIRS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
WEIGHTS = [
    [120, -20, 20, 5, 5, 20, -20, 120],
    [-20, -40, -5, -5, -5, -5, -40, -20],
    [20, -5, 15, 3, 3, 15, -5, 20],
    [5, -5, 3, 3, 3, 3, -5, 5],
    [5, -5, 3, 3, 3, 3, -5, 5],
    [20, -5, 15, 3, 3, 15, -5, 20],
    [-20, -40, -5, -5, -5, -5, -40, -20],
    [120, -20, 20, 5, 5, 20, -20, 120],
]


def valid_count(n):
    return n == 2


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("othello", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    b = [[-1] * SIZE for _ in range(SIZE)]
    b[3][3] = 1
    b[4][4] = 1
    b[3][4] = 0
    b[4][3] = 0
    st["board"] = b
    st["last"] = None
    st["lastFlips"] = []
    st["passNote"] = None
    st["counts"] = [2, 2]
    st["turn"] = first_seat(rng, len(players))   # v2.6.0 — 선공 랜덤
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _flips(board, r, c, seat):
    if not (0 <= r < SIZE and 0 <= c < SIZE) or board[r][c] != -1:
        return []
    opp = 1 - seat
    out = []
    for dr, dc in DIRS:
        line = []
        nr, nc = r + dr, c + dc
        while 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == opp:
            line.append((nr, nc))
            nr += dr
            nc += dc
        if line and 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == seat:
            out.extend(line)
    return out


def _legal_moves(board, seat):
    return [(r, c) for r in range(SIZE) for c in range(SIZE) if _flips(board, r, c, seat)]


def _counts(board):
    return [sum(row.count(0) for row in board), sum(row.count(1) for row in board)]


def _settle_turn(st, now, secs, rng):
    """다음 차례 사람이 둘 곳이 없으면 자동 패스. 둘 다 없으면 종료."""
    board = st["board"]
    nxt = st.get("turn")
    for _ in range(2):
        if nxt is None:
            return False
        if _legal_moves(board, nxt):
            set_turn(st, nxt, secs, now)
            return False
        other = 1 - nxt
        if not _legal_moves(board, other):
            counts = _counts(board)
            st["counts"] = counts
            if counts[0] > counts[1]:
                w = 0
            elif counts[1] > counts[0]:
                w = 1
            else:
                w = None
            finish(st, w, ([w, 1 - w] if w is not None else [0, 1]), now)
            if w is not None:
                fx(st, "win", seat=w)
                log(st, f"{st['players'][w]['name']} 승리! 흑 {counts[0]} : 백 {counts[1]}")
            else:
                st["over_label"] = "무승부"
                log(st, f"무승부! 흑 {counts[0]} : 백 {counts[1]}")
            st["passNote"] = None
            return True
        st["passNote"] = nxt
        fx(st, "pass", seat=nxt)
        log(st, f"{st['players'][nxt]['name']} 둘 곳이 없어 자동 패스")
        nxt = other
        st["turn"] = nxt
    return False


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    t = data.get("type", "place")
    if t != "place":
        return False, "알 수 없는 동작"
    try:
        r = int(data.get("r"))
        c = int(data.get("c"))
    except Exception:
        return False, "좌표 오류"
    fl = _flips(st["board"], r, c, seat)
    if not fl:
        return False, "여기에는 돌을 놓을 수 없습니다 (뒤집을 상대 돌이 없어요)"
    st["board"][r][c] = seat
    for fr, fc in fl:
        st["board"][fr][fc] = seat
    st["last"] = [r, c]
    st["lastFlips"] = [list(x) for x in fl]
    st["passNote"] = None
    st["counts"] = _counts(st["board"])
    fx(st, "place", seat=seat, r=r, c=c, flips=st["lastFlips"])
    col = chr(ord("A") + c)
    log(st, f"{st['players'][seat]['name']} {col}{r + 1} 배치 — {len(fl)}개 뒤집음")
    st["turn"] = 1 - seat
    _settle_turn(st, now, secs, rng)
    return True, None


def bot_move(st, seat, now, secs, rng):
    from game_common import bot_mistake
    moves = _legal_moves(st["board"], seat)
    if not moves:
        return
    if bot_mistake(st, rng, 0.12):
        r, c = moves[rng.randrange(len(moves))]
        action(st, seat, {"type": "place", "r": r, "c": c}, now, secs, rng)
        return
    best = None
    noise = {"easy": 2.2, "normal": 1.0, "hard": 0.25}.get(st.get("bot_level"), 1.0)
    for r, c in moves:
        fl = _flips(st["board"], r, c, seat)
        sc = WEIGHTS[r][c] + len(fl) * 1.5 + rng.uniform(0, noise)
        if best is None or sc > best[0]:
            best = (sc, r, c)
    action(st, seat, {"type": "place", "r": best[1], "c": best[2]}, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            from game_common import bot_delay
            st["bot_due"] = now + bot_delay(st, rng, 0.7, 0.35, floor=0.65)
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
    v["game"] = "othello"
    v["board"] = st["board"]
    v["counts"] = st["counts"]
    v["last"] = st["last"]
    v["lastFlips"] = st["lastFlips"]
    v["passNote"] = st.get("passNote")
    legal = _legal_moves(st["board"], seat) if (st["phase"] == "playing" and st.get("turn") == seat) else []
    v["legal"] = [list(x) for x in legal]
    v["showHints"] = bool((st.get("settings") or {}).get("hints", True))
    v["overLabel"] = st.get("over_label")
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "color": "흑" if i == 0 else "백",
            "discs": st["counts"][i],
        }
        for i, p in enumerate(st["players"])
    ]
    return v
