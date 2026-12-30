"""요트 다이스 — 주사위 5개, 최대 3번 굴리기 + 킵, 미니 8칸 점수표."""
from collections import Counter
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, first_seat

NAME = "요트 다이스"
TAG = "주사위 8칸 점수전"
DESC = "주사위 5개를 3번까지 굴려 미니 8칸 점수표를 먼저 채워라!"
ICON = "yacht"
COLOR = "#0F766E"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 30
MINS = 4
CATS = ["1", "2", "3", "4", "5", "6", "full", "yacht"]
SETTINGS = [
    {"id": "rolls", "label": "굴림 횟수", "type": "choice", "options": [{"v": 3, "label": "3번 (기본)"}, {"v": 4, "label": "4번 (여유)"}], "default": 3},
    {"id": "bonus", "label": "상단 보너스", "type": "toggle", "default": True},
]
CAT_LABEL = {
    "1": "1의 합",
    "2": "2의 합",
    "3": "3의 합",
    "4": "4의 합",
    "5": "5의 합",
    "6": "6의 합",
    "full": "풀하우스 25",
    "yacht": "요트 50",
}
RULES = [
    "주사위 5개를 최대 3번 굴려요",
    "주사위를 탭해 킵하면 다음 굴림에 남아요",
    "8칸 점수표: 1~6 합 · 풀하우스 · 요트",
    "총점이 가장 높은 사람이 우승!",
]


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def cat_score(cat, dice):
    if not dice or any(d == 0 for d in dice):
        return 0
    cnt = Counter(dice)
    if cat in ("1", "2", "3", "4", "5", "6"):
        v = int(cat)
        return sum(d for d in dice if d == v)
    if cat == "full":
        vals = sorted(cnt.values())
        return 25 if vals == [2, 3] or vals == [5] else 0
    if cat == "yacht":
        return 50 if max(cnt.values()) == 5 else 0
    return 0


def total_of(scores, bonus=False):
    t = sum(v for v in scores.values() if isinstance(v, int))
    if bonus:
        top = sum(scores.get(c) or 0 for c in ("1", "2", "3", "4", "5", "6"))
        if top >= 63:
            t += 35
    return t


def _rolls(st):
    return int((st.get("settings") or {}).get("rolls", 3))


def _bonus(st):
    return bool((st.get("settings") or {}).get("bonus", True))


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("yacht", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    for p in st["players"]:
        p["scores"] = {c: None for c in CATS}
    st["dice"] = [0, 0, 0, 0, 0]
    st["kept"] = [False, False, False, False, False]
    st["rollsLeft"] = _rolls(st)
    st["turn"] = first_seat(rng, len(players))   # v2.6.0 — 선공 랜덤
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _next_turn(st, seat, now, secs, rng):
    n = len(st["players"])
    st["dice"] = [0, 0, 0, 0, 0]
    st["kept"] = [False, False, False, False, False]
    st["rollsLeft"] = _rolls(st)
    if all(all(p["scores"].get(c) is not None for c in CATS) for p in st["players"]):
        totals = [total_of(p["scores"], _bonus(st)) for p in st["players"]]
        best = max(totals)
        winners = [i for i, t in enumerate(totals) if t == best]
        order = sorted(range(n), key=lambda i: -totals[i])
        finish(st, winners[0], order, now)
        st["winners"] = winners
        if len(winners) > 1:
            st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
        fx(st, "win", seat=winners[0])
        log(st, f"{st['players'][winners[0]]['name']} 승리! {best}점")
        return
    nxt = (seat + 1) % n
    set_turn(st, nxt, secs, now)


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    t = data.get("type")
    p = st["players"][seat]
    if t == "roll":
        if st["rollsLeft"] <= 0:
            return False, "이번 차례 굴림을 모두 썼습니다 — 점수표에서 칸을 골라 주세요"
        rolled = []
        for i in range(5):
            if (not st["kept"][i]) or st["dice"][i] == 0:
                st["dice"][i] = rng.randint(1, 6)
                rolled.append(i)
        if not rolled:
            return False, "모든 주사위를 킵했습니다"
        st["rollsLeft"] -= 1
        fx(st, "roll", seat=seat, dice=list(st["dice"]), rolled=rolled, left=st["rollsLeft"])
        log(st, f"{p['name']} 굴림 {''.join(str(d) for d in st['dice'])} (남은 {st['rollsLeft']}회)")
        return True, None
    if t == "keep":
        if st["dice"][0] == 0:
            return False, "먼저 주사위를 굴려 주세요"
        if st["rollsLeft"] <= 0:
            return False, "남은 굴림이 없습니다 — 점수표에서 칸을 골라 주세요"
        try:
            i = int(data.get("i"))
        except Exception:
            return False, "주사위 오류"
        if not (0 <= i < 5):
            return False, "주사위 오류"
        st["kept"][i] = not st["kept"][i]
        fx(st, "keep", seat=seat, i=i, kept=st["kept"][i])
        return True, None
    if t == "score":
        cat = data.get("cat")
        if cat not in CATS:
            return False, "알 수 없는 칸입니다"
        if st["dice"][0] == 0:
            return False, "먼저 주사위를 굴려 주세요"
        if p["scores"].get(cat) is not None:
            return False, "이미 채운 칸입니다"
        sc = cat_score(cat, st["dice"])
        p["scores"][cat] = sc
        fx(st, "score", seat=seat, cat=cat, score=sc)
        log(st, f"{p['name']} {CAT_LABEL[cat]} → {sc}점")
        _next_turn(st, seat, now, secs, rng)
        return True, None
    return False, "알 수 없는 동작"


def bot_move(st, seat, now, secs, rng):
    scores = st["players"][seat]["scores"]
    avail = [c for c in CATS if scores.get(c) is None]
    if st["dice"][0] == 0:
        action(st, seat, {"type": "roll"}, now, secs, rng)
        return
    dice = st["dice"]
    best_cat = None
    best_sc = -1
    for c in avail:
        sc = cat_score(c, dice)
        if sc > best_sc:
            best_sc = sc
            best_cat = c
    if st["rollsLeft"] <= 0:
        action(st, seat, {"type": "score", "cat": best_cat}, now, secs, rng)
        return
    if (best_cat == "yacht" and best_sc == 50) or (best_cat == "full" and best_sc == 25):
        action(st, seat, {"type": "score", "cat": best_cat}, now, secs, rng)
        return
    cnt = Counter(dice)
    mode_val, mode_cnt = cnt.most_common(1)[0]
    target = best_cat
    if target in ("full", "yacht") and best_sc == 0:
        num_cats = [c for c in avail if c in "123456"]
        if num_cats:
            target = max(num_cats, key=lambda c: cnt.get(int(c), 0) * int(c))
    keep_vals = set()
    if target in "123456":
        v = int(target)
        keep_vals = {v} if cnt.get(v, 0) > 0 else ({mode_val} if mode_cnt >= 3 else set())
    elif target == "yacht":
        keep_vals = {mode_val} if mode_cnt >= 3 else set()
    elif target == "full":
        if mode_cnt >= 3:
            keep_vals = {mode_val}
            others = [v for v in cnt if v != mode_val]
            if others:
                keep_vals.add(max(others, key=lambda v: cnt[v]))
        elif mode_cnt == 2:
            keep_vals = {v for v, k in cnt.items() if k >= 2}
    new_kept = [d in keep_vals for d in dice]
    if all(new_kept):
        action(st, seat, {"type": "score", "cat": best_cat}, now, secs, rng)
        return
    for i in range(5):
        if bool(st["kept"][i]) != new_kept[i]:
            action(st, seat, {"type": "keep", "i": i}, now, secs, rng)
    action(st, seat, {"type": "roll"}, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.65, 1.05)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            st["bot_due"] = 0
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        bot_move(st, t, now, secs, rng)
        return True
    return False


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "yacht"
    v["dice"] = list(st["dice"])
    v["kept"] = list(st["kept"])
    v["rollsLeft"] = st["rollsLeft"]
    v["rollsMax"] = _rolls(st)
    v["cats"] = [{"id": c, "label": CAT_LABEL[c]} for c in CATS]
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "scores": p["scores"],
            "total": total_of(p["scores"], _bonus(st)),
        }
        for i, p in enumerate(st["players"])
    ]
    my_scores = None
    preview = None
    best_cat = None
    if seat is not None and 0 <= seat < len(st["players"]):
        my_scores = st["players"][seat]["scores"]
        if st["phase"] == "playing" and st.get("turn") == seat and st["dice"][0] != 0:
            preview = {c: cat_score(c, st["dice"]) for c in CATS if my_scores.get(c) is None}
            if preview:
                best_cat = max(preview.items(), key=lambda kv: (kv[1], -CATS.index(kv[0])))[0]
    v["myScores"] = my_scores
    v["preview"] = preview
    v["bestCat"] = best_cat
    return v
