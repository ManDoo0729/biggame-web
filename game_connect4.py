"""커넥트4 (구 4목 · Connect 4) — 7×6 수직 보드, 열에 공을 떨어뜨려 4연속을 먼저 만들면 승리 (v1.9.9)."""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, first_seat

NAME = "커넥트4"
TAG = "7x6 4연속 낙하"
DESC = "열을 탭해 공을 떨어뜨리고, 가로·세로·대각 4연속을 먼저 만들어라!"
ICON = "connect4"
COLOR = "#C2410C"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 25
MINS = 2
RULES = [
    "7×6 보드 · 빨강이 먼저 번갈아 떨어뜨려요",
    "열을 탭하면 가장 아래 빈 칸에 떨어져요",
    "가로·세로·대각 4개를 먼저 만들면 승리!",
    "보드가 가득 차면 무승부",
]
ROWS = 6
COLS = 7
SETTINGS = [
    {"id": "winLen", "label": "승리 조건", "type": "choice", "options": [{"v": 4, "label": "4연속 (기본)"}, {"v": 3, "label": "3연속 (스피드)"}], "default": 4},
]


def valid_count(n):
    return n == 2


def _wl(st):
    return int((st.get("settings") or {}).get("winLen", 4))


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("connect4", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    st["cols"] = [[] for _ in range(COLS)]
    st["last"] = None
    st["winLine"] = []
    st["moves"] = 0
    st["turn"] = first_seat(rng, len(players))   # v2.6.0 — 선공 랜덤
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _check4(cols, r, c, seat, wl=4):
    def at(rr, cc):
        return 0 <= rr < ROWS and 0 <= cc < COLS and rr < len(cols[cc]) and cols[cc][rr] == seat

    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        line = [(r, c)]
        for k in range(1, wl):
            if at(r + dr * k, c + dc * k):
                line.append((r + dr * k, c + dc * k))
            else:
                break
        for k in range(1, wl):
            if at(r - dr * k, c - dc * k):
                line.insert(0, (r - dr * k, c - dc * k))
            else:
                break
        if len(line) >= wl:
            return [list(x) for x in line]
    return None


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    t = data.get("type", "drop")
    if t != "drop":
        return False, "알 수 없는 동작"
    try:
        c = int(data.get("c"))
    except Exception:
        return False, "열 오류"
    if not (0 <= c < COLS):
        return False, "열 범위 밖입니다"
    if len(st["cols"][c]) >= ROWS:
        return False, "이미 가득 찬 열입니다"
    r = len(st["cols"][c])
    st["cols"][c].append(seat)
    st["moves"] += 1
    st["last"] = {"r": r, "c": c, "seat": seat}
    fx(st, "place", seat=seat, r=r, c=c)
    wl = _wl(st)
    line = _check4(st["cols"], r, c, seat, wl)
    if line:
        st["winLine"] = line
        finish(st, seat, [seat, 1 - seat], now)
        fx(st, "win", seat=seat)
        log(st, f"{st['players'][seat]['name']} {wl}연속 완성! 승리!")
        return True, None
    if st["moves"] >= ROWS * COLS:
        finish(st, None, [0, 1], now)
        log(st, "보드가 가득 찼습니다 — 무승부")
        return True, None
    set_turn(st, 1 - seat, secs, now)
    return True, None


CENTER_BONUS = [0, 1, 2, 3, 2, 1, 0]


def _would_win(cols, c, seat, wl=4):
    if len(cols[c]) >= ROWS:
        return False
    r = len(cols[c])
    cols[c].append(seat)
    ok = _check4(cols, r, c, seat, wl) is not None
    cols[c].pop()
    return ok


def _score_col(cols, c, seat, wl=4):
    r = len(cols[c])
    cols[c].append(seat)
    sc = CENTER_BONUS[c] * 2.0
    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        cnt = 1
        for sgn in (1, -1):
            k = 1
            while True:
                rr, cc = r + dr * k * sgn, c + dc * k * sgn
                if 0 <= rr < ROWS and 0 <= cc < COLS and rr < len(cols[cc]) and cols[cc][rr] == seat:
                    cnt += 1
                    k += 1
                else:
                    break
        if cnt >= wl:
            sc += 1000
        elif cnt == wl - 1:
            sc += 30
        elif cnt == wl - 2:
            sc += 6
        else:
            sc += 1
    cols[c].pop()
    return sc


def bot_move(st, seat, now, secs, rng):
    from game_common import bot_mistake
    cols = st["cols"]
    valid = [c for c in range(COLS) if len(cols[c]) < ROWS]
    if not valid:
        return
    wl = _wl(st)
    if bot_mistake(st, rng, 0.14):
        action(st, seat, {"type": "drop", "c": valid[rng.randrange(len(valid))]}, now, secs, rng)
        return
    # 1) 내가 이기는 열
    for c in valid:
        if _would_win(cols, c, seat, wl):
            action(st, seat, {"type": "drop", "c": c}, now, secs, rng)
            return
    # 2) 상대가 이기는 열 막기
    opp = 1 - seat
    for c in valid:
        if _would_win(cols, c, opp, wl):
            action(st, seat, {"type": "drop", "c": c}, now, secs, rng)
            return
    # 3) 점수 + 중앙 선호
    best = None
    noise = {"easy": 1.8, "normal": 0.8, "hard": 0.2}.get(st.get("bot_level"), 0.8)
    for c in valid:
        sc = _score_col(cols, c, seat, wl) + rng.uniform(0, noise)
        if best is None or sc > best[0]:
            best = (sc, c)
    action(st, seat, {"type": "drop", "c": best[1]}, now, secs, rng)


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
    v["game"] = "connect4"
    v["rows"] = ROWS
    v["winLen"] = _wl(st)
    v["cols"] = st["cols"]
    v["last"] = st["last"]
    v["winLine"] = st["winLine"]
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "discs": sum(1 for col in st["cols"] for x in col if x == i),
        }
        for i, p in enumerate(st["players"])
    ]
    return v
