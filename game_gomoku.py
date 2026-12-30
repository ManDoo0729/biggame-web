"""오목 — 15×15, 흑/백이 번갈아 두고 가로·세로·대각 5목을 먼저 완성한다."""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, norm_settings, bot_delay, bot_mistake, first_seat

NAME = "오목"
TAG = "15x15 5목 대결"
DESC = "흑과 백이 번갈아 두고, 가로·세로·대각선 5목을 먼저 완성!"
ICON = "gomoku"
COLOR = "#334155"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 30
MINS = 3
RULES = [
    "15×15 · 흑이 먼저 번갈아 한 점씩 둬요",
    "한 번 탭 = 미리보기, 다시 탭 = 착수",
    "가로·세로·대각 5개 이상 이으면 승리!",
    "판이 가득 차면 무승부",
]
SIZE = 15
DIRS = [(0, 1), (1, 0), (1, 1), (1, -1)]
SETTINGS = [
    {"id": "winLen", "label": "승리 조건", "type": "choice", "options": [{"v": 5, "label": "5목 (기본)"}, {"v": 4, "label": "4목 (빠름)"}], "default": 5},
]


def valid_count(n):
    return n == 2


def _wl(st):
    return int((st.get("settings") or {}).get("winLen", 5))


def new_game(players, rng, settings=None):
    st = new_state("gomoku", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    st["board"] = [[-1] * SIZE for _ in range(SIZE)]
    st["moves"] = []
    st["last"] = None
    st["winLine"] = []
    st["turn"] = first_seat(rng, len(players))   # v2.6.0 — 선공 랜덤
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _line_from(board, r, c, dr, dc, seat):
    cells = [(r, c)]
    nr, nc = r + dr, c + dc
    while 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == seat:
        cells.append((nr, nc))
        nr += dr
        nc += dc
    nr, nc = r - dr, c - dc
    while 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == seat:
        cells.insert(0, (nr, nc))
        nr -= dr
        nc -= dc
    return cells


def _win_line(board, r, c, seat, wl=5):
    for dr, dc in DIRS:
        cells = _line_from(board, r, c, dr, dc, seat)
        if len(cells) >= wl:
            return [list(x) for x in cells]
    return None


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
    if not (0 <= r < SIZE and 0 <= c < SIZE):
        return False, "판 밖입니다"
    if st["board"][r][c] != -1:
        return False, "이미 돌이 있는 자리입니다"
    st["board"][r][c] = seat
    st["moves"].append([r, c, seat])
    st["last"] = [r, c]
    fx(st, "place", seat=seat, r=r, c=c)
    p = st["players"][seat]
    wl = _wl(st)
    line = _win_line(st["board"], r, c, seat, wl)
    if line:
        st["winLine"] = line
        finish(st, seat, [seat, 1 - seat], now)
        fx(st, "win", seat=seat)
        log(st, f"{p['name']} {wl}목 완성! 승리!")
        return True, None
    if len(st["moves"]) >= SIZE * SIZE:
        finish(st, None, [0, 1], now)
        log(st, "판이 가득 찼습니다 — 무승부")
        return True, None
    set_turn(st, 1 - seat, secs, now)
    return True, None


def _would_win(board, r, c, seat, wl=5):
    board[r][c] = seat
    ok = False
    for dr, dc in DIRS:
        if len(_line_from(board, r, c, dr, dc, seat)) >= wl:
            ok = True
            break
    board[r][c] = -1
    return ok


def _candidates(board):
    cand = set()
    any_stone = False
    for r in range(SIZE):
        row = board[r]
        for c in range(SIZE):
            if row[c] != -1:
                any_stone = True
                for dr in (-2, -1, 0, 1, 2):
                    nr = r + dr
                    if not (0 <= nr < SIZE):
                        continue
                    for dc in (-2, -1, 0, 1, 2):
                        nc = c + dc
                        if 0 <= nc < SIZE and board[nr][nc] == -1:
                            cand.add((nr, nc))
    if not any_stone:
        return [(7, 7)]
    return list(cand)


def _line_stats(board, r, c, dr, dc, seat):
    """(r,c)에 seat 돌이 놓인 상태 기준으로 그 방향의 연속 수(자신 포함)와 열린 끝 수."""
    cnt = 1
    open_ends = 0
    nr, nc = r + dr, c + dc
    while 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == seat:
        cnt += 1
        nr += dr
        nc += dc
    if 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == -1:
        open_ends += 1
    nr, nc = r - dr, c - dc
    while 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == seat:
        cnt += 1
        nr -= dr
        nc -= dc
    if 0 <= nr < SIZE and 0 <= nc < SIZE and board[nr][nc] == -1:
        open_ends += 1
    return cnt, open_ends


def _pattern_value(cnt, open_ends, wl=5):
    """자유 5목 기준 위협 등급. cnt 는 방금 놓은 돌을 포함한 연속 수."""
    if cnt >= wl:
        return 5_000_000
    if cnt == wl - 1:
        if open_ends == 2:
            return 400_000
        return 60_000 if open_ends == 1 else 0
    if cnt == wl - 2:
        if open_ends == 2:
            return 8_000
        return 800 if open_ends == 1 else 0
    if cnt == wl - 3:
        if open_ends == 2:
            return 300
        return 60 if open_ends == 1 else 0
    if cnt == wl - 4:
        if open_ends == 2:
            return 12
        return 2 if open_ends == 1 else 0
    return 0


def _score_point(board, r, c, seat, wl=5):
    """(r,c)에 seat 가 둔 뒤 만들어지는 위협 점수 합(방향별 최대 위협의 합)."""
    board[r][c] = seat
    total = 0
    for dr, dc in DIRS:
        cnt, oe = _line_stats(board, r, c, dr, dc, seat)
        total += _pattern_value(cnt, oe, wl)
    board[r][c] = -1
    return total


def _score_move(board, r, c, seat, wl=5):
    """내 공격 점수 + 상대가 그 자리에 뒀을 때의 위협(0.95 가중)을 합쳐 수를 평가한다."""
    opp = 1 - seat
    own = _score_point(board, r, c, seat, wl)
    deny = _score_point(board, r, c, opp, wl)
    center = (7 - abs(r - 7)) * 1.5 + (7 - abs(c - 7)) * 1.5
    return own + deny * 0.95 + center


def bot_move(st, seat, now, secs, rng):
    board = st["board"]
    wl = _wl(st)
    opp = 1 - seat
    cand = sorted(_candidates(board))
    if not cand:
        cand = [(r, c) for r in range(SIZE) for c in range(SIZE) if board[r][c] == -1]
    if not cand:
        return
    # 1) 이기는 자리
    for r, c in cand:
        if _would_win(board, r, c, seat, wl):
            action(st, seat, {"type": "place", "r": r, "c": c}, now, secs, rng)
            return
    # 2) 상대가 이기는 자리 막기 (여러 곳이면 막으면서 내 점수가 가장 높은 자리)
    blocks = [(r, c) for r, c in cand if _would_win(board, r, c, opp, wl)]
    if blocks:
        best_b = max(blocks, key=lambda rc: _score_point(board, rc[0], rc[1], seat, wl))
        action(st, seat, {"type": "place", "r": best_b[0], "c": best_b[1]}, now, secs, rng)
        return
    # 3) 점수표 — 상대 위협(열린 3 → 열린 4, 4 → 승리)을 막으면서 내 열린 4/4/열린 3를 만든다
    noise = {"easy": 0.85, "normal": 0.32, "hard": 0.06}.get(st.get("bot_level"), 0.32)
    scored = []
    for r, c in cand:
        sc = _score_move(board, r, c, seat, wl)
        scored.append((sc * (1.0 + rng.uniform(0, noise)), sc, r, c))
    scored.sort(key=lambda t: -t[0])
    # 4) 열린 4(또는 4목 모드의 이중 위협)는 막을 수 없는 승리 수 — 실수 없이 둔다
    best_sc = scored[0][1]
    if best_sc < 60_000:
        # 쉬움 난이도 실수: 결정적 위협이 없을 때만 가끔 무작위 자리에 둔다
        if bot_mistake(st, rng, 0.10):
            r, c = cand[rng.randrange(len(cand))]
            action(st, seat, {"type": "place", "r": r, "c": c}, now, secs, rng)
            return
    r, c = scored[0][2], scored[0][3]
    action(st, seat, {"type": "place", "r": r, "c": c}, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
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
    v["game"] = "gomoku"
    v["size"] = SIZE
    v["winLen"] = _wl(st)
    v["moves"] = st["moves"]
    v["last"] = st["last"]
    v["winLine"] = st["winLine"]
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "stones": sum(1 for m in st["moves"] if m[2] == i),
        }
        for i, p in enumerate(st["players"])
    ]
    return v
