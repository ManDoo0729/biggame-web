"""반응속도 대결 — 신호가 바뀌는 순간 가장 먼저 탭하는 동시 반응 게임 (2~4인, AI 지원)."""
import random
from game_common import (
    new_state, fx, log, finish, base_view, norm_settings, bot_skill, is_auto,
)

NAME = "반응속도 대결"
TAG = "초록불에 가장 먼저 탭!"
DESC = "빨간불에서는 참고, 초록불로 바뀌는 순간 가장 먼저 탭! 거짓 출발 파울에 주의하세요"
ICON = "reaction"
COLOR = "#DC2626"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 10
MINS = 2
RULES = [
    "빨간불엔 참고, 초록불에 가장 먼저 탭!",
    "신호 전에 누르면 거짓 출발 파울 (0점)",
    "1등 N점 · 2등 N-1점 · 3.5초 안에 눌러요",
    "총점이 가장 높은 사람이 우승!",
]
SETTINGS = [
    {"id": "rounds", "label": "라운드 수", "type": "choice", "options": [{"v": 3, "label": "3라운드"}, {"v": 5, "label": "5라운드 (기본)"}, {"v": 7, "label": "7라운드"}], "default": 5},
    {"id": "falseStart", "label": "거짓 출발 파울", "type": "toggle", "default": True},
    {"id": "speed", "label": "신호 간격", "type": "choice", "options": [{"v": "fast", "label": "빠름 (0.8~2.2초)"}, {"v": "normal", "label": "보통 (1.5~3.5초)"}, {"v": "slow", "label": "느림 (2.5~5초)"}], "default": "normal"},
]
GRACE = 0.08  # 80ms 클라이언트 시계 오차 허용
TAP_LIMIT = 3.5


def valid_count(n):
    return 2 <= n <= 4


def _cfg(st):
    return st.get("settings") or {}


def _delay_range(st):
    sp = _cfg(st).get("speed", "normal")
    return {"fast": (0.8, 2.2), "normal": (1.5, 3.5), "slow": (2.5, 5.0)}.get(sp, (1.5, 3.5))


def _make_bot_plan(st, seat, rng, signal_at):
    lv = st.get("bot_level", "normal")
    skill = bot_skill(st)
    mean = 180 + (1 - skill) * 420  # easy 411 / normal 298 / hard 201 ms
    jitter = (1 - skill) * 150 + 35
    react = max(110, int(rng.gauss(mean, jitter)))
    foul_p = {"easy": 0.14, "normal": 0.055, "hard": 0.01}.get(lv, 0.055)
    can_foul = bool(_cfg(st).get("falseStart", True))
    foul = can_foul and rng.random() < foul_p
    return {
        "react": react,
        "foul": foul,
        "foul_at": round(signal_at - rng.uniform(0.18, 0.75), 2) if foul else None,
        "tap_at": round(signal_at + react / 1000.0, 2),
    }


def new_game(players, rng, settings=None):
    st = new_state("reaction", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    st["points"] = [0] * n
    st["best_ms"] = [None] * n
    st["history"] = []
    st["round_no"] = 0
    st["turn"] = None
    st["winners"] = []
    st["deadline"] = 0.0
    st["inter_end"] = 0.0
    st["mode"] = "wait"
    st["signal_at"] = 0.0
    st["round_deadline"] = 0.0
    st["taps"] = [None] * n
    st["bot_plan"] = {}
    _start_round(st, 0.0, rng)
    return st


def _start_round(st, now, rng):
    st["round_no"] += 1
    st["round"] = st["round_no"]
    lo, hi = _delay_range(st)
    delay = rng.uniform(lo, hi)
    st["signal_at"] = round(now + delay, 2)
    st["round_deadline"] = round(st["signal_at"] + TAP_LIMIT, 2)
    st["mode"] = "wait"
    st["taps"] = [None] * len(st["players"])
    st["inter_end"] = 0.0
    st["deadline"] = 0.0
    plan = {}
    for i, p in enumerate(st["players"]):
        if p.get("bot"):
            plan[str(i)] = _make_bot_plan(st, i, rng, st["signal_at"])
    st["bot_plan"] = plan
    st["round_pts"] = [0] * len(st["players"])
    fx(st, "round_start", round=st["round_no"])
    log(st, f"라운드 {st['round_no']} — 신호를 기다리세요…")


def start(state, now, secs, rng):
    if state.get("phase") != "playing":
        return
    delta = now
    state["signal_at"] = round(state["signal_at"] + delta, 2)
    state["round_deadline"] = round(state["round_deadline"] + delta, 2)
    plan = state.get("bot_plan") or {}
    for key in plan:
        ent = plan[key]
        ent["tap_at"] = round(ent["tap_at"] + delta, 2)
        if ent.get("foul_at") is not None:
            ent["foul_at"] = round(ent["foul_at"] + delta, 2)
    state["bot_plan"] = plan
    # 시작 시각이 이미 신호 시각을 넘었다면 바로 GO
    if now >= state["signal_at"] and state.get("mode") == "wait":
        state["mode"] = "go"
        fx(state, "go", round=state["round_no"])


def _all_done(st):
    return all(t is not None for t in st["taps"])


def _close_round(st, now, rng):
    if st.get("mode") == "result":
        return
    n = len(st["players"])
    taps = st["taps"]
    valid = []
    for i, t in enumerate(taps):
        if t and not t.get("foul") and t.get("ms") is not None:
            valid.append((t["ms"], i))
    valid.sort()
    pts = [0] * n
    for rank, (_ms, seat) in enumerate(valid):
        pts[seat] = max(1, n - rank)
    for i in range(n):
        st["points"][i] += pts[i]
        t = taps[i]
        if t and not t.get("foul") and t.get("ms") is not None:
            if st["best_ms"][i] is None or t["ms"] < st["best_ms"][i]:
                st["best_ms"][i] = t["ms"]
    st["round_pts"] = pts
    st["mode"] = "result"
    st["deadline"] = 0.0
    st["inter_end"] = now + 2.4
    times = [None if not t or t.get("foul") else t.get("ms") for t in taps]
    fouls = [bool(t and t.get("foul")) for t in taps]
    st["history"].append({"round": st["round_no"], "times": times, "fouls": fouls, "pts": pts})
    fx(st, "round_result", round=st["round_no"])
    log(st, f"라운드 {st['round_no']} 결과 — " + ", ".join(
        f"{st['players'][i]['name']} " + ("파울" if fouls[i] else (f"{times[i]}ms" if times[i] is not None else "실격"))
        for i in range(n)
    ))


def _register_foul(st, seat, now):
    if st["taps"][seat] is not None:
        return False
    st["taps"][seat] = {"foul": True, "ms": None}
    fx(st, "foul", seat=seat)
    log(st, f"{st['players'][seat]['name']} 거짓 출발 파울!")
    if _all_done(st):
        _close_round(st, now, None)
    return True


def _register_tap(st, seat, now):
    if st["taps"][seat] is not None:
        return False
    ms = max(0, int(round((now - st["signal_at"]) * 1000)))
    st["taps"][seat] = {"foul": False, "ms": ms}
    fx(st, "tap", seat=seat, ms=ms)
    log(st, f"{st['players'][seat]['name']} {ms}ms!")
    if _all_done(st):
        _close_round(st, now, None)
    return True


def _finish_match(st, now):
    n = len(st["players"])
    best_pts = max(st["points"])
    tied = [i for i in range(n) if st["points"][i] == best_pts]
    # 동점이면 최고 반응속도가 빠른 사람
    def key(i):
        b = st["best_ms"][i]
        return (st["points"][i], -(b if b is not None else 999999))
    ranking = sorted(range(n), key=key, reverse=True)
    top = ranking[0]
    winners = [i for i in tied if st["best_ms"][i] == st["best_ms"][top]]
    st["winners"] = winners
    finish(st, top, ranking, now)
    if len(winners) > 1:
        st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=top)
    log(st, f"최종 우승: {st['players'][top]['name']} ({best_pts}점, 최고 {st['best_ms'][top]}ms)")


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if data.get("type", "tap") != "tap":
        return False, "알 수 없는 동작"
    if st.get("mode") == "result":
        return False, "라운드가 끝났습니다 — 다음 라운드를 기다리는 중"
    if st["taps"][seat] is not None:
        return False, "이미 탭했습니다"
    if st.get("mode") == "wait" or now < st["signal_at"] - GRACE:
        if _cfg(st).get("falseStart", True):
            _register_foul(st, seat, now)
            return True, None
        return False, "아직 신호 전! 초록색으로 바뀌면 탭하세요"
    # 신호 후 정상 탭
    if now > st["round_deadline"] + 0.2:
        return False, "너무 늦었습니다 — 이번 라운드가 끝났어요"
    _register_tap(st, seat, now)
    return True, None


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    changed = False
    mode = st.get("mode")
    if mode == "result":
        if now >= st.get("inter_end", 0) + 0.0:
            rounds = int(_cfg(st).get("rounds", 5))
            if st["round_no"] >= rounds:
                _finish_match(st, now)
            else:
                _start_round(st, now, rng)
            return True
        return False
    plan = st.get("bot_plan") or {}
    if mode == "wait":
        # 거짓 출발 예정인 AI
        for key in list(plan.keys()):
            ent = plan[key]
            if ent.get("foul") and ent.get("foul_at") is not None and now >= ent["foul_at"] and st["taps"][int(key)] is None:
                ent["foul_at"] = None
                ent["foul"] = False
                ent["tap_at"] = None  # 파울 처리 후 이번 라운드 탭 없음
                _register_foul(st, int(key), now)
                changed = True
        if st.get("mode") == "result":
            return True
        if now >= st["signal_at"]:
            st["mode"] = "go"
            fx(st, "go", round=st["round_no"])
            changed = True
            mode = "go"
        else:
            return changed
    if mode == "go" or st.get("mode") == "go":
        if now >= st["round_deadline"]:
            # 시간 초과한 사람은 None(=실격) 그대로 라운드 종료 (늦게 처리된 봇 탭에 시간이 끼지 않게 먼저 검사)
            _close_round(st, now, rng)
            return True
        for key in list(plan.keys()):
            ent = plan[key]
            seat = int(key)
            if st["taps"][seat] is not None:
                continue
            if ent.get("tap_at") is not None and now >= ent["tap_at"]:
                _register_tap(st, seat, now)
                changed = True
                if st.get("mode") == "result":
                    return True
            elif ent.get("tap_at") is None and ent.get("foul_at") is None and not ent.get("foul"):
                # 파울로 끝난 봇 — 이미 taps 에 기록됨
                pass
        if st.get("mode") == "result":
            return True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "reaction"
    v["mode"] = st.get("mode")
    v["roundNo"] = st.get("round_no", 1)
    v["rounds"] = int(_cfg(st).get("rounds", 5))
    v["points"] = list(st["points"])
    v["bestMs"] = list(st["best_ms"])
    v["history"] = list(st["history"])
    v["roundPts"] = list(st.get("round_pts") or [])
    v["interEnd"] = st.get("inter_end", 0.0)
    v["falseStart"] = bool(_cfg(st).get("falseStart", True))
    # 클라이언트가 신호 순간을 정확히 잡을 수 있도록 signalAt 전달 (대기·신호 중)
    if st.get("mode") in ("wait", "go"):
        v["signalAt"] = st.get("signal_at", 0.0)
        v["roundDeadline"] = st.get("round_deadline", 0.0)
    else:
        v["signalAt"] = None
        v["roundDeadline"] = None
    taps = st["taps"]
    players = []
    for i, p in enumerate(st["players"]):
        t = taps[i] if taps else None
        players.append({
            "name": p["name"], "bot": p["bot"], "auto": is_auto(st, i),
            "points": st["points"][i],
            "bestMs": st["best_ms"][i],
            "done": t is not None,
            "foul": bool(t and t.get("foul")),
            "ms": t.get("ms") if (t and not t.get("foul")) else None,
        })
    v["players"] = players
    if seat is not None and 0 <= seat < len(st["players"]):
        t = taps[seat] if taps else None
        v["myDone"] = t is not None
        v["myFoul"] = bool(t and t.get("foul"))
        v["myMs"] = t.get("ms") if (t and not t.get("foul")) else None
    else:
        v["myDone"] = False
        v["myFoul"] = False
        v["myMs"] = None
    v["simultaneous"] = True
    return v
