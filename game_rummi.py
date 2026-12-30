"""루미큐브 — 106 타일, 세트/런 조합, 첫 멜드 30점, 손을 먼저 비우면 승리."""
from itertools import combinations
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, seat_of, first_seat

NAME = "루미큐브"
TAG = "타일 조합 두뇌전"
DESC = "세트와 런을 만들고 기존 멜드를 쪼개 붙이며 손을 비워라"
ICON = "tiles"
COLOR = "#B45309"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 45
RULES = [
    "각자 14장 · 3장 이상 세트나 런으로 내요",
    "같은 숫자 다른 색 = 세트, 같은 색 연속 = 런",
    "첫 등록은 합계 30점 이상이어야 해요",
    "조커는 어떤 타일로도 쓸 수 있어요",
    "손을 먼저 다 내면 승리!",
]

COLORS = ["R", "C", "A", "V"]  # red, cyan, amber, violet
COLOR_ORDER = {c: i for i, c in enumerate(COLORS)}
JOKERS = ("J0", "J1")


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def make_deck():
    d = []
    for c in COLORS:
        for n in range(1, 14):
            d.append(f"{c}{n}a")
            d.append(f"{c}{n}b")
    return d + list(JOKERS)


def parse(t):
    if not isinstance(t, str) or len(t) < 3:
        return None, None
    if t[0] == "J":
        return None, None
    if t[0] not in COLOR_ORDER:
        return None, None
    try:
        n = int(t[1:-1])
    except Exception:
        return None, None
    if not (1 <= n <= 13):
        return None, None
    return t[0], n


def sort_hand(hand):
    def k(t):
        c, n = parse(t)
        if c is None:
            return (9, 0, t)
        return (COLOR_ORDER[c], n, t)

    return sorted(hand, key=k)


def meld_info(tiles):
    if not isinstance(tiles, list) or len(tiles) < 3:
        n_in = len(tiles) if isinstance(tiles, list) else 0
        return {"ok": False, "err": f"3장 이상 필요해요 (지금 {n_in}장)"}
    if len(tiles) != len(set(tiles)):
        return {"ok": False, "err": "같은 타일이 중복됐어요"}
    if len(tiles) > 14:
        return {"ok": False, "err": "멜드가 너무 길어요 (최대 13장)"}
    nat = []
    joks = []
    for t in tiles:
        c, n = parse(t)
        if t in JOKERS:
            joks.append(t)
        elif c is None:
            return {"ok": False, "err": "알 수 없는 타일이에요"}
        else:
            nat.append((c, n, t))
    if not nat:
        return {"ok": False, "err": "조커만으로는 조합을 만들 수 없어요"}
    jok = len(joks)
    best = None
    # --- group: same number, distinct colors, 3-4 tiles
    nums = {n for _, n, _ in nat}
    cols = [c for c, _, _ in nat]
    if len(nums) == 1 and len(set(cols)) == len(cols):
        total = len(tiles)
        if 3 <= total <= 4 and jok <= 4 - len(nat):
            num = nat[0][1]
            arr = [t for _, _, t in sorted(nat, key=lambda x: COLOR_ORDER[x[0]])] + joks
            best = {"ok": True, "kind": "group", "pts": num * total, "jokerPts": num * jok, "arr": arr}
    # --- run: same color, consecutive, jokers fill gaps or extend ends
    if len(set(c for c, _, _ in nat)) == 1:
        ns = sorted(n for _, n, _ in nat)
        if len(ns) == len(set(ns)):
            gaps = 0
            gap_vals = 0
            for i in range(len(ns) - 1):
                g = ns[i + 1] - ns[i] - 1
                gaps += g
                gap_vals += sum(range(ns[i] + 1, ns[i + 1]))
            extra = jok - gaps
            total = len(tiles)
            if extra >= 0 and total <= 13 and total >= 3:
                mn, mx = ns[0], ns[-1]
                slack_low = mn - 1
                slack_high = 13 - mx
                if extra <= slack_low + slack_high:
                    high_take = min(extra, slack_high)
                    low_take = extra - high_take
                    low_vals = list(range(mn - low_take, mn))
                    jl = list(joks)
                    ji = 0
                    arr = []
                    for _ in low_vals:
                        arr.append(jl[ji])
                        ji += 1
                    nmap = {n: t for _, n, t in nat}
                    for v in range(mn, mx + 1):
                        if v in nmap:
                            arr.append(nmap[v])
                        else:
                            arr.append(jl[ji])
                            ji += 1
                    for _ in range(high_take):
                        arr.append(jl[ji])
                        ji += 1
                    joker_pts = (
                        gap_vals
                        + sum(low_vals)
                        + sum(range(mx + 1, mx + 1 + high_take))
                    )
                    pts = sum(ns) + joker_pts
                    if best is None or pts > best["pts"]:
                        best = {"ok": True, "kind": "run", "pts": pts, "jokerPts": joker_pts, "arr": arr}
    if best is None:
        # 왜 조합이 안 되는지 정확히 알려 준다
        nums = {n for _, n, _ in nat}
        cols = [c for c, _, _ in nat]
        colset = set(cols)
        jok = len(joks)
        total = len(tiles)
        if len(nums) == 1:
            if len(colset) != len(cols):
                return {"ok": False, "err": "세트는 같은 숫자·다른 색이어야 해요 (같은 색이 겹쳤어요)"}
            if total > 4:
                return {"ok": False, "err": "세트는 최대 4장까지예요"}
            if jok > 4 - len(nat):
                return {"ok": False, "err": "세트에는 조커를 섞어 최대 4장까지만 가능해요"}
        if len(colset) == 1:
            ns = sorted(n for _, n, _ in nat)
            if len(ns) != len(set(ns)):
                return {"ok": False, "err": "런은 같은 색 연속 숫자여야 해요 (같은 숫자가 겹쳤어요)"}
            gaps = sum(ns[i + 1] - ns[i] - 1 for i in range(len(ns) - 1))
            if gaps > jok:
                return {"ok": False, "err": f"연속 숫자가 끊겼어요 — 빈칸 {gaps}곳에 조커가 {gaps - jok}장 더 필요해요"}
            if total > 13:
                return {"ok": False, "err": "런은 13장까지예요"}
            return {"ok": False, "err": "런은 1~13 안에서만 이어져요 (12-13-1 연결 불가)"}
        return {"ok": False, "err": "세트(같은 숫자·다른 색) 또는 런(같은 색 연속 숫자)이어야 해요"}
    return best


SETTINGS = [
    {"id": "firstMeld", "label": "첫 등록 점수", "type": "choice", "options": [{"v": 30, "label": "30점 (기본)"}, {"v": 20, "label": "20점 (쉬움)"}, {"v": 0, "label": "제한 없음"}], "default": 30},
    {"id": "jokerFirst", "label": "조커 첫 등록 점수", "type": "choice", "options": [{"v": "value", "label": "대체 숫자 인정 (기본)"}, {"v": "zero", "label": "0점 (미인정)"}], "default": "value"},
]


def joker_first_zero(st):
    return str((st.get("settings") or {}).get("jokerFirst", "value")) == "zero"


def meld_points(st, info):
    """v1.9.9 — 첫 등록 점수에서 조커를 대체 숫자로 인정(기본)할지 0점(미인정)으로 볼지."""
    if not info or not info.get("ok"):
        return 0
    pts = int(info.get("pts", 0))
    if joker_first_zero(st):
        pts -= int(info.get("jokerPts", 0) or 0)
    return max(0, pts)


def _need(st):
    try:
        return int((st.get("settings") or {}).get("firstMeld", 30))
    except Exception:
        return 30


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("rummi", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    deck = make_deck()
    rng.shuffle(deck)
    n = len(players)
    for i in range(n):
        st["players"][i].update(
            {"hand": sort_hand(deck[i * 14 : (i + 1) * 14]), "melded": False}
        )
    st["table"] = []
    st["pool"] = deck[n * 14 :]
    st["turn"] = first_seat(rng, n)   # v2.6.0 — 선공 랜덤
    st["last_commit"] = None
    return st

def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _next(st, now, secs, rng):
    n = len(st["players"])
    t = (int(st.get("turn", 0)) + 1) % n
    set_turn(st, t, secs, now)


def _apply_commit(st, seat, draft_table, now, secs, rng):
    if not isinstance(draft_table, list):
        return False, "테이블 형식 오류"
    cur_table = [list(m) for m in st["table"]]
    cur_ids = [t for m in cur_table for t in m]
    cur_set = set(cur_ids)
    p = st["players"][seat]
    hand = list(p["hand"])
    hand_set = set(hand)
    draft_flat = []
    melds = []
    for m in draft_table:
        if not isinstance(m, list):
            return False, "테이블 형식 오류"
        if len(m) == 0:
            continue
        melds.append(list(m))
        for t in m:
            if not isinstance(t, str):
                return False, "타일 형식 오류"
            if t not in hand_set and t not in cur_set:
                return False, "가지고 있지 않은 타일입니다"
            draft_flat.append(t)
    if len(draft_flat) != len(set(draft_flat)):
        return False, "같은 타일이 중복되었습니다"
    infos = []
    for m in melds:
        info = meld_info(m)
        if not info["ok"]:
            return False, "잘못된 멜드: " + info["err"]
        infos.append(info)
    draft_set = set(draft_flat)
    added = draft_set - cur_set
    removed = cur_set - draft_set
    if removed:
        return False, "테이블의 타일은 테이블에 남아 있어야 합니다"
    if not added <= hand_set:
        return False, "손에 없는 타일입니다"
    cur_sets = [frozenset(m) for m in cur_table]
    new_pts = 0
    new_count = 0
    for m, info in zip(melds, infos):
        if frozenset(m) not in cur_sets:
            new_pts += meld_points(st, info)
            new_count += 1
    if not p["melded"]:
        remaining = list(cur_sets)
        for m in melds:
            fs = frozenset(m)
            if fs in remaining:
                remaining.remove(fs)
        if remaining:
            return False, "첫 멜드 전에는 기존 멜드를 바꿀 수 없습니다"
        if new_count == 0 or not added:
            return False, "첫 멜드를 내야 합니다"
        need = _need(st)
        if new_pts < need:
            return False, f"첫 멜드는 {need}점 이상이어야 합니다 (현재 {new_pts}점)"
    else:
        if not added:
            return False, "손에서 타일을 1장 이상 내야 합니다"
    new_hand = list(hand)
    for t in added:
        new_hand.remove(t)
    p["hand"] = sort_hand(new_hand)
    st["table"] = melds
    p["melded"] = True
    st["dry"] = 0
    fx(st, "meld", seat=seat, n=len(added), pts=new_pts, count=len(melds))
    st["last_commit"] = {
        "seat": seat,
        "tiles": sorted(added),
        "n": len(added),
        "seq": st.get("seq", 0),
    }
    log(st, f"{p['name']} 타일 {len(added)}장 냄 (테이블 {len(melds)}멜드)")
    if not p["hand"]:
        finish(st, seat, [seat] + [i for i in range(len(st["players"])) if i != seat], now)
        fx(st, "win", seat=seat)
        log(st, f"{p['name']} 손을 비웠습니다! 승리!")
        return True, None
    _next(st, now, secs, rng)
    return True, None


def _apply_draw(st, seat, now, secs, rng):
    p = st["players"][seat]
    if st["pool"]:
        t = st["pool"].pop()
        p["hand"] = sort_hand(p["hand"] + [t])
        fx(st, "draw", seat=seat, n=len(st["pool"]))
        log(st, f"{p['name']} 타일 1장 드로우")
    else:
        fx(st, "draw", seat=seat, n=0)
        log(st, f"{p['name']} 드로우 — 풀이 비었습니다")
    if not st["pool"]:
        st["dry"] = int(st.get("dry", 0)) + 1
        if st["dry"] >= len(st["players"]):
            counts = sorted((len(q["hand"]), i) for i, q in enumerate(st["players"]))
            ranking = [i for _, i in counts]
            w = ranking[0]
            finish(st, w, ranking, now)
            fx(st, "win", seat=w)
            log(st, f"풀이 비고 모두 낼 수 없어 종료 — 손이 가장 적은 {st['players'][w]['name']} 승리!")
            return True, None
    _next(st, now, secs, rng)
    return True, None


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    t = data.get("type")
    if t == "commit":
        return _apply_commit(st, seat, data.get("table"), now, secs, rng)
    if t == "draw":
        return _apply_draw(st, seat, now, secs, rng)
    return False, "알 수 없는 동작"


# ---------------- bots ----------------
def _gen_candidates(hand, joker_zero=False):
    jokers = [t for t in hand if t in JOKERS]
    J = len(jokers)
    out = {}

    def add(tiles):
        fs = frozenset(tiles)
        if len(fs) != len(tiles):
            return
        info = meld_info(list(tiles))
        if not info["ok"]:
            return
        pts = info["pts"] - (int(info.get("jokerPts", 0) or 0) if joker_zero else 0)
        if fs not in out or pts > out[fs][1]:
            out[fs] = (tuple(tiles), pts, info["kind"])

    by_color = {}
    for t in hand:
        c, n = parse(t)
        if c is None:
            continue
        by_color.setdefault(c, {}).setdefault(n, []).append(t)
    for c, nummap in by_color.items():
        nums = sorted(nummap.keys())
        for i in range(len(nums)):
            for j in range(i, len(nums)):
                base = nums[i : j + 1]
                gaps = sum(base[k + 1] - base[k] - 1 for k in range(len(base) - 1))
                if gaps > J:
                    continue
                base_tiles = [nummap[n][0] for n in base]
                for extra in range(0, J - gaps + 1):
                    total = len(base) + gaps + extra
                    if total < 3 or total > 13:
                        continue
                    add(base_tiles + jokers[: gaps + extra])
    by_num = {}
    for t in hand:
        c, n = parse(t)
        if c is None:
            continue
        by_num.setdefault(n, {})
        if c not in by_num[n]:
            by_num[n][c] = t
    for n, cmap in by_num.items():
        cols = list(cmap.keys())
        for r in range(1, len(cols) + 1):
            for comb in combinations(cols, r):
                for k in (3, 4):
                    need = k - r
                    if need < 0 or need > J:
                        continue
                    add([cmap[c] for c in comb] + jokers[:need])
    res = [(v[0], v[1], v[2]) for v in out.values()]
    res.sort(key=lambda x: (-x[1], -len(x[0])))
    return res


def _best_initial(cands, hand):
    idx_of = {t: i for i, t in enumerate(hand)}
    cs = []
    for tiles, pts, kind in cands:
        m = 0
        ok = True
        for t in tiles:
            if t not in idx_of:
                ok = False
                break
            m |= 1 << idx_of[t]
        if ok:
            cs.append((m, pts, tiles))
    n = len(cs)
    best = {"pts": 0, "melds": []}
    nodes = [0]

    def rec(mask, pts, chosen, start):
        nodes[0] += 1
        if nodes[0] > 6000:
            return
        if pts > best["pts"]:
            best["pts"] = pts
            best["melds"] = list(chosen)
        for k in range(start, n):
            m, p2, tiles = cs[k]
            if mask & m:
                continue
            chosen.append(tiles)
            rec(mask | m, pts + p2, chosen, k + 1)
            chosen.pop()

    rec(0, 0, [], 0)
    return best["pts"], best["melds"]


def _bot_initial(st, seat, now, secs, rng):
    p = st["players"][seat]
    hand = list(p["hand"])
    cands = _gen_candidates(hand, joker_zero=joker_first_zero(st))
    pts, melds = _best_initial(cands, hand)
    if pts < _need(st):
        return False
    table = [list(m) for m in st["table"]] + [list(t) for t in melds]
    ok, _msg = _apply_commit(st, seat, table, now, secs, rng)
    return ok


def _bot_play_melded(st, seat, now, secs, rng):
    p = st["players"][seat]
    hand = list(p["hand"])
    table = [list(m) for m in st["table"]]
    changed = 0
    guard = 0
    while hand and guard < 40:
        guard += 1
        progress = False
        for t in list(hand):
            for mi, m in enumerate(table):
                if meld_info(m + [t])["ok"]:
                    table[mi] = m + [t]
                    hand.remove(t)
                    changed += 1
                    progress = True
                    break
            if progress:
                break
        if progress:
            continue
        cands = _gen_candidates(hand, joker_zero=joker_first_zero(st))
        if cands:
            tiles, _pts, _kind = cands[0]
            table.append(list(tiles))
            for t in tiles:
                hand.remove(t)
            changed += 1
            continue
        break
    return table, hand, changed


def bot_move(st, seat, now, secs, rng):
    p = st["players"][seat]
    if not p["melded"]:
        if _bot_initial(st, seat, now, secs, rng):
            return
        _apply_draw(st, seat, now, secs, rng)
        return
    table, _hand, changed = _bot_play_melded(st, seat, now, secs, rng)
    if changed:
        ok, _msg = _apply_commit(st, seat, table, now, secs, rng)
        if ok:
            return
    _apply_draw(st, seat, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.6, 1.05)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        _apply_draw(st, t, now, secs, rng)
        return True
    return False


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "rummi"
    v["seat"] = seat
    tbl = []
    lc = st.get("last_commit") or None
    fresh_set = set(lc["tiles"]) if lc else set()
    for m in st["table"]:
        info = meld_info(m)
        if info["ok"]:
            arr = info["arr"]
            tbl.append(
                {
                    "tiles": arr,
                    "ok": True,
                    "kind": info["kind"],
                    "pts": info["pts"],
                    "fresh": [t for t in arr if t in fresh_set],
                    "freshBy": lc["seat"] if lc else None,
                }
            )
        else:
            tbl.append({"tiles": list(m), "ok": False, "kind": None, "pts": 0, "fresh": [], "freshBy": None})
    v["table"] = tbl
    v["lastCommit"] = lc
    v["poolCount"] = len(st["pool"])
    # v2.0.0 — 게임 종료(phase == 'over') 시 모든 플레이어의 남은 타일 공개
    over = st.get("phase") == "over"
    v["players"] = []
    for i, p in enumerate(st["players"]):
        pv = {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "count": len(p["hand"]),
            "melded": p["melded"],
            "isTurn": st.get("turn") == i,
        }
        if over:
            pv["hand"] = list(p["hand"])
            pv["handRevealed"] = True
        v["players"].append(pv)
    if seat is not None and 0 <= seat < len(st["players"]):
        v["hand"] = list(st["players"][seat]["hand"])
        v["melded"] = bool(st["players"][seat]["melded"])
        v["need"] = 0 if st["players"][seat]["melded"] else _need(st)
    else:
        v["hand"] = []
        v["melded"] = False
        v["need"] = 0
    v["jokerFirst"] = "zero" if joker_first_zero(st) else "value"
    v["firstMeld"] = _need(st)
    return v
