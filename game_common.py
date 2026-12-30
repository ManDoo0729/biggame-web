"""Shared helpers for the Neon Board game modules.

Every game module exposes:
  NAME, TAG, DESC, ICON, COLOR, MIN_PLAYERS, MAX_PLAYERS, BASE_TIMER, RULES
  valid_count(n) -> bool
  new_game(players, rng) -> state dict
  start(state, now, secs, rng) -> None
  action(state, seat, data, now, secs, rng) -> (ok, err)
  tick(state, now, secs, rng) -> bool (changed)
  view(state, seat) -> dict for the client
"""


import random

# ---------------------------------------------------------------- v2.6.0: 선공(시작 순서) 랜덤
# 매 판 시작 순서를 무작위로 뽑아 "한 사람만 계속 먼저 하는" 편향을 없앤다.
# 실제 게임에서는 항상 None — 테스트에서 옛 회귀(선공 seat 0 고정)를 재현할 때만 숫자(0..n-1)를 넣는다.
FIRST_SEAT_PIN = None


def first_seat(rng, n):
    """0..n-1 중 선공(첫 차례) 좌석을 무작위로 고른다. n <= 1 이면 0.

    rng 를 넘기면 그 난수원(random.Random)만 쓴다 — 같은 seed 면 같은 결과가 나와 재현 가능.
    """
    n = int(n or 0)
    if n <= 1:
        return 0
    if FIRST_SEAT_PIN is not None:
        try:
            return int(FIRST_SEAT_PIN) % n
        except Exception:
            pass
    r = rng if rng is not None else random
    return int(r.randrange(n))


def new_state(game, players):
    return {
        "game": game,
        "phase": "playing",
        "turn": 0,
        "deadline": 0.0,
        "winner": None,
        "ranking": [],
        "auto": [],
        "seq": 0,
        "fx": [],
        "log": [],
        "awarded": False,
        "bot_due": 0.0,
        "round": 1,
        "over_at": 0.0,
        "players": [
            {"pid": p["pid"], "name": p["name"], "bot": bool(p.get("bot"))}
            for p in players
        ],
    }


def fx(state, kind, **kw):
    state["seq"] = int(state.get("seq", 0)) + 1
    e = {"n": state["seq"], "k": kind}
    e.update(kw)
    state.setdefault("fx", []).append(e)
    if len(state["fx"]) > 30:
        state["fx"] = state["fx"][-30:]
    return e


def log(state, text):
    state.setdefault("log", []).append(str(text))
    if len(state["log"]) > 7:
        state["log"] = state["log"][-7:]


def is_auto(state, seat):
    try:
        if state["players"][seat].get("bot"):
            return True
    except Exception:
        return False
    return seat in state.get("auto", [])


def set_turn(state, seat, secs, now):
    """Seat takes the turn. Deadlines apply only to human players."""
    state["turn"] = seat
    if secs and secs > 0 and not is_auto(state, seat):
        state["deadline"] = now + secs
    else:
        state["deadline"] = 0.0
    state["bot_due"] = 0.0


def finish(state, winner, ranking=None, now=0.0):
    state["phase"] = "over"
    state["winner"] = winner
    state["turn"] = None
    n = len(state["players"])
    if ranking:
        state["ranking"] = list(ranking)
    else:
        state["ranking"] = ([winner] if winner is not None else []) + [
            i for i in range(n) if i != winner
        ]
    state["deadline"] = 0.0
    state["bot_due"] = 0.0
    state["over_at"] = now


def base_view(state, seat):
    return {
        "phase": state["phase"],
        "turn": state.get("turn"),
        "deadline": state.get("deadline", 0.0),
        "winner": state.get("winner"),
        "winners": state.get("winners", []),
        "draws": state.get("draws", []),
        "overLabel": state.get("over_label"),
        "ranking": state.get("ranking", []),
        "seq": state.get("seq", 0),
        "fx": state.get("fx", []),
        "log": state.get("log", []),
        "round": state.get("round", 1),
        "auto": state.get("auto", []),
        "settings": state.get("settings", {}),
        "botLevel": state.get("bot_level", "normal"),
        # v1.9.3 — 게임이 끝난 이유(opponent_left · forfeit) / 나간·포기한 사람 표시
        "reason": state.get("reason"),
        "forfeitBy": state.get("forfeit_by"),
        "forfeitName": state.get("forfeit_name"),
        "leftSeat": state.get("left_seat"),
        "leftName": state.get("left_name"),
    }


def seat_of(state, pid):
    for i, p in enumerate(state.get("players", [])):
        if p.get("pid") == pid:
            return i
    return None


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def norm_settings(schema, raw):
    """게임 모듈 SETTINGS 스키마에 맞춰 설정값을 검증·보정한다."""
    out = {}
    raw = raw if isinstance(raw, dict) else {}
    for item in schema or []:
        key = item["id"]
        default = item.get("default")
        val = raw.get(key, default) if key in raw else default
        tp = item.get("type")
        if tp == "choice":
            allowed = [o["v"] for o in item.get("options", [])]
            if val not in allowed:
                val = default
            # bool 은 int 의 서브클래스라 JSON true/1 혼동을 막는다
            if isinstance(default, bool) != isinstance(val, bool):
                val = default
        elif tp == "toggle":
            if isinstance(val, str):
                val = val.lower() in ("1", "true", "on", "yes")
            else:
                val = bool(val)
        out[key] = val
    return out


def setting(st, key, default=None):
    s = st.get("settings") if isinstance(st, dict) else None
    if isinstance(s, dict) and key in s:
        return s[key]
    return default


def bot_level(st):
    lv = (st or {}).get("bot_level", "normal")
    return lv if lv in ("easy", "normal", "hard") else "normal"


def bot_skill(st):
    """0..1 — 쉬움 0.45 / 보통 0.72 / 어려움 0.95"""
    return {"easy": 0.45, "normal": 0.72, "hard": 0.95}.get(bot_level(st), 0.72)


def bot_delay(st, rng, base=0.6, spread=0.35, floor=0.08):
    """난이도에 따른 AI 반응 지연(초). 쉬움은 느리고 어려움은 빠르다.

    floor: 플레이어가 AI의 행동을 눈으로 따라갈 수 있도록 보장하는 최소 지연(초).
    (fake clock 기반 시뮬 테스트도 이 지연만큼 시계를 진행시키면 그대로 완주한다)"""
    lv = bot_level(st)
    scale = {"easy": 1.55, "normal": 1.0, "hard": 0.62}.get(lv, 1.0)
    return max(floor, (base + rng.uniform(0, spread)) * scale)


def bot_mistake(st, rng, base=0.16):
    """쉬울수록 실수(무작위 수) 확률이 높다."""
    lv = bot_level(st)
    p = {"easy": base * 2.6, "normal": base, "hard": base * 0.22}.get(lv, base)
    return rng.random() < p


MIN_PLAYERS = 2
MAX_PLAYERS = 4

# ---------------------------------------------------------------- v2.0.0: 전 게임 공통 방 설정
# app.py 의 _room_settings() · _catalog() 가 각 게임 SETTINGS 뒤에 이 목록을 붙여 준다.
RESULT_DURATIONS = ("5", "10", "15", "manual")
COMMON_SETTINGS = [
    {
        "id": "resultDuration", "label": "결과 표시 시간", "type": "choice",
        "options": [
            {"v": "5", "label": "5초"},
            {"v": "10", "label": "10초 (기본)"},
            {"v": "15", "label": "15초"},
            {"v": "manual", "label": "직접 누를 때까지"},
        ],
        "default": "10",
    },
]


def result_duration(st):
    """v2.0.0 — 방 설정 '결과 표시 시간' ("5" | "10" | "15" | "manual")."""
    v = (st.get("settings") or {}).get("resultDuration", "10") if isinstance(st, dict) else "10"
    v = str(v)
    return v if v in RESULT_DURATIONS else "10"

