"""아발로네 클래식 (Abalone Classic) — v2.2.0 신규 2인 전용 구슬 밀치기 보드게임.

공식 룰 (Abalone Classic Standard)
  · 보드: 정육각형 61칸 (각 변 5칸, 큐브/액시얼 좌표 q, r — |q|≤4, |r|≤4, |q+r|≤4)
  · 초기 배치: 흑 14개(선공 · 아래) = 맨 아래 2줄(5+6) + 3번째 줄 가운데 3개
              백 14개(후공 · 위)   = 맨 위 2줄(5+6) + 3번째 줄 가운데 3개
  · 이동: 자기 구슬 1~3개를 인접·일직선으로 골라 6방향 중 한 방향으로 1칸
      - 직선(In-line) 이동: 선택한 줄 방향으로 1칸. 앞이 상대면 수미토(밀기) 가능
      - 측면(Sidestep) 이동: 나란한 방향으로 1칸 (빈 칸으로만 · 상대를 밀 수 없음!)
  · 수미토(Sumito): 직선 이동 + 내 줄 > 상대 줄 + 상대 줄 ≤ 2 + 상대 줄 뒤가 빈 칸 또는 보드 밖
      → 2 vs 1 · 3 vs 1 · 3 vs 2 만 가능 (3개 방어벽 · 1 vs 1 · 동수 · 4개 이상 불가)
      → 상대 뒤가 내 구슬/다른 구슬로 막혀 있으면(샌드위치) 불가
      → 뒤에 내 구슬이 더 있어도 밀려는 줄은 최대 3개까지만
  · 승리: 상대 구슬 6개를 먼저 보드 밖으로 밀어내면 즉시 승리!
  · AI 봇: 합법 수 생성 + 탈락/수미토/중앙 지배 우선 휴리스틱 (난이도 easy/normal/hard)
"""
import math
from game_common import (
    new_state, fx, log, is_auto, set_turn, finish, base_view,
    norm_settings, bot_delay, bot_level, bot_skill, bot_mistake, first_seat,
)

NAME = "아발로네"
TAG = "흰·검 구슬 밀치기 보드게임"
DESC = "육각 보드에서 내 구슬 1~3개를 밀어 상대 구슬을 판 밖으로! 6개를 먼저 떨어뜨리면 승리!"
ICON = "abalone"
COLOR = "#23272E"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 40          # → 빠름 24초 · 보통 40초 · 여유 64초
MINS = 5
RULES = [
    "육각 61칸 · 흑 14개 선공, 백 14개 후공",
    "내 구슬 1~3개를 일직선으로 골라 6방향 중 한 칸 이동",
    "2 vs 1 · 3 vs 1 · 3 vs 2 만 밀 수 있어요",
    "측면 이동으로는 상대를 밀 수 없어요 (빈 칸만)",
    "상대 구슬 6개를 먼저 보드 밖으로 떨어뜨리면 승리!",
]
SETTINGS = []

BOARD_MAX = 4                     # |q|, |r|, |q+r| <= 4 → 61칸
DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]
DIR_SET = set(DIRS)
AXES = [(1, 0), (0, 1), (1, -1)]  # 직선 3방향 (각 축의 반대 방향은 -d)
TARGET_CAPTURES = 6               # 상대 구슬 6개를 밀어내면 승리
BLACK = 0                         # seat 0 = 흑 (선공 · 아래 진영)
WHITE = 1                         # seat 1 = 백 (후공 · 위 진영)


def valid_count(n):
    return n == 2


# ---------------------------------------------------------------- 좌표

def in_board(q, r):
    return (-BOARD_MAX <= q <= BOARD_MAX and -BOARD_MAX <= r <= BOARD_MAX
            and -BOARD_MAX <= q + r <= BOARD_MAX)


def all_cells():
    """보드의 61칸 (r행 오름차순, q 오름차순)."""
    out = []
    for r in range(-BOARD_MAX, BOARD_MAX + 1):
        for q in range(-BOARD_MAX, BOARD_MAX + 1):
            if in_board(q, r):
                out.append((q, r))
    return out


def initial_cells():
    """클래식 표준 배치 — (흑 14칸, 백 14칸)."""
    black, white = [], []
    # 백(후공 · 위): r=-4(5칸) · r=-3(6칸) · r=-2 가운데 3칸(q=0,1,2)
    for r in (-4, -3):
        for q in range(-BOARD_MAX, BOARD_MAX + 1):
            if in_board(q, r):
                white.append((q, r))
    for q in (0, 1, 2):
        white.append((q, -2))
    # 흑(선공 · 아래): r=4(5칸) · r=3(6칸) · r=2 가운데 3칸(q=-2,-1,0)
    for r in (4, 3):
        for q in range(-BOARD_MAX, BOARD_MAX + 1):
            if in_board(q, r):
                black.append((q, r))
    for q in (-2, -1, 0):
        black.append((q, 2))
    return black, white


# ---------------------------------------------------------------- 게임 생성

def new_game(players, rng, settings=None):
    st = new_state("abalone", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    black, white = initial_cells()
    marbles = []
    for i, (q, r) in enumerate(black):
        marbles.append({"id": i, "owner": BLACK, "q": q, "r": r, "alive": True})
    for i, (q, r) in enumerate(white):
        marbles.append({"id": 14 + i, "owner": WHITE, "q": q, "r": r, "alive": True})
    st["marbles"] = marbles
    # captured[seat] = 그 좌석이 보드 밖으로 밀어낸 상대 구슬 id 목록
    st["captured"] = [[], []]
    st["moveNo"] = 0
    st["lastMove"] = None
    st["turn"] = first_seat(rng, 2)   # v2.6.0 — 선공 랜덤 (흑=seat 0 · 백=seat 1 중 무작위, 색 배정은 그대로)
    return st


def start(state, now, secs, rng):
    if state.get("phase") == "playing":
        set_turn(state, state.get("turn", BLACK) if state.get("turn") is not None else BLACK, secs, now)


def _board(st):
    return {(m["q"], m["r"]): m for m in st["marbles"] if m["alive"]}


# ---------------------------------------------------------------- 합법 수 생성

def _add_line_move(b, seat, ordered, d, k, moves, seen):
    """직선(In-line) 이동 — ordered 는 뒤→앞 순서(진행 방향 d 기준)."""
    front = ordered[-1]
    tq, tr = front[0] + d[0], front[1] + d[1]
    if not in_board(tq, tr):
        return                                 # 내 구슬을 보드 밖으로 보낼 수는 없다
    tm = b.get((tq, tr))
    key_cells = frozenset(ordered)
    key = (key_cells, d)
    if key in seen:
        return
    if tm is None:
        seen.add(key)
        moves.append({
            "cells": [list(c) for c in ordered], "dir": [d[0], d[1]], "in_line": True,
            "mine": k, "push": 0, "capture": 0,
            "targets": [list(c) for c in ordered], "pushed": [],
        })
        return
    if tm["owner"] == seat:
        return                                 # 내 구슬은 밀 수 없다
    # 앞의 상대 구슬 줄 세기 (최대 4개까지 세어 3개 이상이면 밀 수 없음)
    opp_cells = []
    cq, cr = tq, tr
    while True:
        cm = b.get((cq, cr))
        if cm is None or cm["owner"] != 1 - seat:
            break
        opp_cells.append((cq, cr))
        cq, cr = cq + d[0], cr + d[1]
        if len(opp_cells) > 3:
            break
    m = len(opp_cells)
    if m > 2 or k <= m:
        return                                 # 3개 방어벽 · 동수 · 1 vs 1 불가
    bq, br = opp_cells[-1][0] + d[0], opp_cells[-1][1] + d[1]
    if in_board(bq, br):
        if b.get((bq, br)) is not None:
            return                             # 샌드위치(뒤가 막힘) 불가
        capture = 0
    else:
        capture = 1                            # 맨 앞 상대 구슬이 보드 밖으로 탈락
    seen.add(key)
    moves.append({
        "cells": [list(c) for c in ordered], "dir": [d[0], d[1]], "in_line": True,
        "mine": k, "push": m, "capture": capture,
        "targets": [list(c) for c in ordered],
        "pushed": [list(c) for c in opp_cells],
    })


def _add_side_move(b, seat, cells, d, k, moves, seen):
    """측면(Sidestep) 이동 — 모든 대상 칸이 빈 칸이어야 함 (상대를 밀 수 없음)."""
    targets = []
    for (q, r) in cells:
        tq, tr = q + d[0], r + d[1]
        if not in_board(tq, tr) or (tq, tr) in b:
            return
        targets.append((tq, tr))
    key = (frozenset(cells), d)
    if key in seen:
        return
    seen.add(key)
    moves.append({
        "cells": [list(c) for c in cells], "dir": [d[0], d[1]], "in_line": False,
        "mine": k, "push": 0, "capture": 0,
        "targets": [list(c) for c in targets], "pushed": [],
    })


def legal_moves(st, seat):
    """현재 좌석의 모든 합법 수 목록을 생성한다."""
    b = _board(st)
    moves = []
    seen = set()
    own_cells = [c for c, m in b.items() if m["owner"] == seat]
    for axis in AXES:
        ad = axis
        back = (-axis[0], -axis[1])
        for (q, r) in own_cells:
            # 줄의 시작(뒤쪽 -ad 칸이 내 구슬이 아닌 곳)에서만 센다
            pm = b.get((q - ad[0], r - ad[1]))
            if pm is not None and pm["owner"] == seat:
                continue
            run = []
            cq, cr = q, r
            while True:
                cm = b.get((cq, cr))
                if cm is None or cm["owner"] != seat:
                    break
                run.append((cq, cr))
                cq, cr = cq + ad[0], cr + ad[1]
            L = len(run)
            for i in range(L):
                for k in range(1, min(3, L - i) + 1):
                    cells = tuple(run[i:i + k])
                    # 직선 이동: +ad 방향(뒤→앞 그대로) · -ad 방향(순서 뒤집음)
                    _add_line_move(b, seat, cells, ad, k, moves, seen)
                    _add_line_move(b, seat, tuple(reversed(cells)), back, k, moves, seen)
                    # 측면 이동: 2~3개만 · 축에 수직인 4방향
                    if k >= 2:
                        for d in DIRS:
                            if d == ad or d == back:
                                continue
                            _add_side_move(b, seat, cells, d, k, moves, seen)
    return moves


# ---------------------------------------------------------------- 이동 적용

def _apply_move(st, seat, mv, now, secs, rng):
    b = _board(st)
    cells = [tuple(c) for c in mv["cells"]]
    d = (mv["dir"][0], mv["dir"][1])
    own = [b[c] for c in cells]
    for m in own:
        m["q"] += d[0]
        m["r"] += d[1]
    pushed_ids = []
    if mv["push"] > 0:
        opp_cells = [tuple(c) for c in (mv.get("pushed") or [])]
        opp = [b[c] for c in opp_cells]
        pushed_ids = [m["id"] for m in opp]
        for m in opp:
            m["q"] += d[0]
            m["r"] += d[1]
        if mv["capture"]:
            front = opp[-1]               # 맨 앞 상대 구슬이 보드 밖으로
            front["alive"] = False
            st["captured"][seat].append(front["id"])
    st["moveNo"] = int(st.get("moveNo", 0)) + 1
    st["lastMove"] = {
        "seat": seat, "cells": [list(c) for c in cells], "dir": [d[0], d[1]],
        "push": mv["push"], "mine": mv["mine"], "capture": mv["capture"],
        "pushed": pushed_ids, "inLine": bool(mv["in_line"]),
    }
    nm = st["players"][seat]["name"] if seat < len(st.get("players") or []) else "플레이어"
    if mv["capture"]:
        cap_n = len(st["captured"][seat])
        fx(st, "ab_capture", seat=seat, id=st["captured"][seat][-1], n=cap_n,
           push=mv["push"], mine=mv["mine"])
        if mv["push"]:
            log(st, "%s 수미토! (%d vs %d) 상대 구슬 아웃 (%d/6)" % (nm, mv["mine"], mv["push"], cap_n))
        else:
            log(st, "%s 상대 구슬 아웃! (%d/6)" % (nm, cap_n))
    else:
        fx(st, "ab_move", seat=seat, push=mv["push"], mine=mv["mine"], inLine=bool(mv["in_line"]))
        if mv["push"]:
            log(st, "%s 수미토 (%d vs %d)" % (nm, mv["mine"], mv["push"]))
    if len(st["captured"][seat]) >= TARGET_CAPTURES:
        w = seat
        finish(st, w, [w, 1 - w], now)
        st["over_label"] = "%s 승리! 상대 구슬 6개를 밀어냈다" % nm
        fx(st, "win", seat=w)
        log(st, "%s 승리! 상대 구슬 6개 아웃" % nm)
        return
    set_turn(st, 1 - seat, secs, now)


def action(st, seat, data, now, secs, rng):
    if st.get("phase") != "playing":
        return False, "게임이 끝났습니다"
    if seat not in (0, 1) or seat >= len(st.get("players") or []):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    if not isinstance(data, dict):
        return False, "알 수 없는 동작입니다"
    if data.get("type", "move") != "move":
        return False, "알 수 없는 동작입니다"
    try:
        raw_cells = data.get("cells") or []
        cells = [(int(c[0]), int(c[1])) for c in raw_cells]
        d = data.get("dir") or []
        d = (int(d[0]), int(d[1]))
    except Exception:
        return False, "좌표 오류"
    if len(cells) < 1 or len(cells) > 3:
        return False, "구슬은 1~3개까지 움직일 수 있어요"
    if len(set(cells)) != len(cells):
        return False, "같은 칸을 두 번 고를 수 없어요"
    if d not in DIR_SET:
        return False, "방향 오류"
    target = set(cells)
    found = None
    for mv in legal_moves(st, seat):
        if (mv["dir"][0], mv["dir"][1]) == d and set(tuple(c) for c in mv["cells"]) == target:
            found = mv
            break
    if found is None:
        return False, "그 방향으로는 움직일 수 없어요"
    _apply_move(st, seat, found, now, secs, rng)
    return True, None


# ---------------------------------------------------------------- AI 봇 · 시간 초과

def _center_w(q, r):
    """가장자리 0 … 중앙 4 — 중앙 지배 휴리스틱."""
    return 4 - max(abs(q), abs(r), abs(q + r))


def _steps_to_edge(q, r, d):
    """(q,r) 에서 방향 d 로 몇 칸 더 가면 보드 밖인지."""
    n = 0
    q, r = q + d[0], r + d[1]
    while in_board(q, r):
        n += 1
        q += d[0]
        r += d[1]
    return n


def _move_score(st, seat, mv, b):
    d = (mv["dir"][0], mv["dir"][1])
    cells = [tuple(c) for c in mv["cells"]]
    score = 0.0
    if mv["capture"]:
        # 탈락 우선 — 6개째 탈락이면 사실상 승리
        score += 4000.0 + 300.0 * len(st["captured"][seat])
    if mv["push"] > 0:
        score += 70.0 + 22.0 * mv["push"]
        for (pq, pr) in (mv.get("pushed") or []):
            nq, nr = pq + d[0], pr + d[1]
            steps = _steps_to_edge(nq, nr, d)
            # 밀린 상대 구슬이 가장자리에 가까울수록 좋다
            score += 40.0 if steps == 0 else 12.0 / (steps + 1) * 2.0
    for (cq, cr) in cells:
        nq, nr = cq + d[0], cr + d[1]
        score += 3.0 * (_center_w(nq, nr) - _center_w(cq, cr))
        w = _center_w(nq, nr)
        if w == 0:
            score -= 5.0           # 내 구슬을 가장자리로 보내는 건 위험
        elif w == 1:
            score -= 1.0
    # 내 구슬끼리 뭉쳐 있으면 좋다 (이동한 구슬 주변 아군 수)
    for (cq, cr) in cells:
        nq, nr = cq + d[0], cr + d[1]
        near = 0
        for dd in DIRS:
            mm = b.get((nq + dd[0], nr + dd[1]))
            if mm is not None and mm["owner"] == seat and (nq + dd[0], nr + dd[1]) not in cells:
                near += 1
        score += 0.6 * near
    return score


def _bot_choose(st, seat, rng):
    moves = legal_moves(st, seat)
    if not moves:
        return None
    lv = bot_level(st)
    if bot_mistake(st, rng, 0.10 if lv != "easy" else 0.34):
        return rng.choice(moves)
    b = _board(st)
    noise = 1.5 if lv == "hard" else (5.0 if lv == "normal" else 18.0)
    scored = [(_move_score(st, seat, mv, b) + rng.random() * noise, mv) for mv in moves]
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1]


def tick(st, now, secs, rng):
    if st.get("phase") != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + bot_delay(st, rng, 0.62, 0.3, floor=0.55)
            return True
        if now >= st["bot_due"]:
            st["bot_due"] = 0.0
            mv = _bot_choose(st, t, rng)
            if mv is None:
                return False
            _apply_move(st, t, mv, now, secs, rng)
            return True
        return False
    if st.get("deadline") and now >= st["deadline"]:
        mv = _bot_choose(st, t, rng)
        if mv is None:
            return False
        log(st, "%s 시간 초과 — 자동 이동" % st["players"][t]["name"])
        _apply_move(st, t, mv, now, secs, rng)
        return True
    return False


# ---------------------------------------------------------------- view

def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "abalone"
    v["marbles"] = [
        {"id": m["id"], "owner": m["owner"], "q": m["q"], "r": m["r"], "alive": bool(m["alive"])}
        for m in st["marbles"]
    ]
    v["captured"] = [list(st["captured"][0]), list(st["captured"][1])]
    v["target"] = TARGET_CAPTURES
    v["moveNo"] = int(st.get("moveNo", 0))
    v["lastMove"] = st.get("lastMove")
    me = seat if seat in (0, 1) else None
    v["mySeat"] = me
    playing = st.get("phase") == "playing" and st.get("turn") == me and me is not None
    v["moves"] = legal_moves(st, me) if playing else []
    v["players"] = [
        {
            "name": p["name"], "bot": p["bot"], "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "captured": len(st["captured"][i]),
            "color": "black" if i == BLACK else "white",
            "left": sum(1 for m in st["marbles"] if m["alive"] and m["owner"] == i),
        }
        for i, p in enumerate(st["players"])
    ]
    return v
