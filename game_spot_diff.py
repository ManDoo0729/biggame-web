"""틀린그림찾기 — 절차 생성 장면 두 장에서 다른 곳을 먼저 찾아 점수를 얻는 동시 대결 (2~4인, AI 지원).

서버가 테마별 장면(도형 객체 목록 + B그림 차이)을 만들고, 찾은 곳만 공개한다.
"""
import random
from game_common import (
    new_state, fx, log, is_auto, finish, base_view,
    norm_settings, bot_skill,
)

NAME = "틀린그림찾기"
TAG = "두 그림의 다른 곳 찾기"
DESC = "위·아래 두 그림에서 서로 다른 곳을 가장 먼저 찾아라! 동시에 겨루는 순발력 대결"
ICON = "spot_diff"
COLOR = "#7C3AED"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 35
MINS = 4
RULES = [
    "두 그림에서 다른 곳을 먼저 찾아요",
    "찾으면 +10점 · 틀리면 2초 쿨타임!",
    "힌트는 -4점, 설정한 횟수만큼 써요",
    "라운드가 끝나면 점수가 높은 사람이 우승!",
]
SETTINGS = [
    {"id": "rounds", "label": "라운드 수", "type": "choice", "options": [{"v": 2, "label": "2라운드 (빠름)"}, {"v": 3, "label": "3라운드 (기본)"}, {"v": 5, "label": "5라운드"}], "default": 3},
    {"id": "spots", "label": "다른 곳 개수", "type": "choice", "options": [{"v": 5, "label": "5곳 (쉬움)"}, {"v": 7, "label": "7곳 (기본)"}, {"v": 10, "label": "10곳 (어려움)"}], "default": 7},
    {"id": "roundSecs", "label": "라운드 시간", "type": "choice", "options": [{"v": 25, "label": "25초"}, {"v": 35, "label": "35초 (기본)"}, {"v": 50, "label": "50초"}], "default": 35},
    {"id": "hints", "label": "힌트 횟수", "type": "choice", "options": [{"v": 0, "label": "없음"}, {"v": 1, "label": "1번 (기본)"}, {"v": 2, "label": "2번"}], "default": 1},
]
SCENE_W = 1000
SCENE_H = 640
HINT_SECS = 2.6
COOLDOWN_SECS = 2.0

THEMES = [
    {
        "id": "park", "name": "봄 공원", "bg": ["#CDEBFF", "#F0F9E3"], "ground": "#A7D98A",
        "shapes": ["tree", "flower", "cloud", "bird", "balloon", "house", "heart"],
        "palette": ["#F97316", "#EF4444", "#8B5CF6", "#0EA5E9", "#EAB308", "#EC4899", "#16A34A", "#14B8A6"],
    },
    {
        "id": "ocean", "name": "여름 바다", "bg": ["#BDE8FF", "#E6F9FF"], "ground": "#7DD3FC",
        "shapes": ["fish", "boat", "cloud", "shell", "star", "balloon", "heart"],
        "palette": ["#F97316", "#EF4444", "#A855F7", "#0284C7", "#FACC15", "#EC4899", "#10B981"],
    },
    {
        "id": "space", "name": "별빛 우주", "bg": ["#1E1B4B", "#4338CA"], "ground": "#312E81",
        "shapes": ["planet", "star", "rocket", "balloon", "heart", "cloud", "shell"],
        "palette": ["#F97316", "#FB7185", "#A78BFA", "#38BDF8", "#FDE047", "#34D399", "#F472B6"],
    },
    {
        "id": "candy", "name": "달콤 카페", "bg": ["#FFF1E6", "#FFE4E6"], "ground": "#FDBA74",
        "shapes": ["heart", "ball", "flower", "cloud", "star", "balloon", "house"],
        "palette": ["#F97316", "#EF4444", "#8B5CF6", "#0EA5E9", "#EAB308", "#EC4899", "#10B981"],
    },
    {
        "id": "night", "name": "밤의 언덕", "bg": ["#0F172A", "#1E3A8A"], "ground": "#1E293B",
        "shapes": ["star", "planet", "cloud", "tree", "house", "balloon", "rocket"],
        "palette": ["#FBBF24", "#FB7185", "#A78BFA", "#38BDF8", "#FDE047", "#34D399", "#F472B6"],
    },
]
ROTATABLE = {"flower", "balloon", "star", "fish", "heart", "tree", "rocket", "ball", "planet", "shell"}
FLIPPABLE = {"fish", "bird", "rocket", "boat", "tree"}
DIFF_TYPES = ["color", "hide", "size", "move", "swap", "rot", "flip"]


def valid_count(n):
    return 2 <= n <= 4


def _cfg(st):
    return st.get("settings") or {}


def _gen_scene(theme, n_obj, spots, rng):
    palette = list(theme["palette"])
    cells = [(c, r) for r in range(4) for c in range(4)]
    rng.shuffle(cells)
    chosen = sorted(cells[:n_obj], key=lambda cr: (cr[1], cr[0]))
    objects = []
    for idx, (col, row) in enumerate(chosen):
        x = 125 + col * 250 + rng.uniform(-42, 42)
        y = 118 + row * 120 + rng.uniform(-24, 24)
        shape = rng.choice(theme["shapes"])
        if shape in ("cloud", "house", "tree"):
            size = rng.choice([46, 52, 58])
        else:
            size = rng.choice([30, 34, 38, 42])
        color = rng.choice(palette)
        rot = round(rng.uniform(-14, 14), 1) if shape in ROTATABLE else 0
        flip = bool(rng.random() < 0.5) if shape in FLIPPABLE else False
        objects.append({
            "id": f"o{idx}", "shape": shape,
            "x": round(x, 1), "y": round(y, 1), "size": size,
            "color": color, "rot": rot, "flip": flip, "b": {},
        })
    spot_ids = rng.sample(range(len(objects)), min(spots, len(objects)))
    out_spots = []
    for k, oi in enumerate(spot_ids):
        obj = objects[oi]
        allowed = ["color", "move", "swap"]
        if obj["shape"] in ROTATABLE:
            allowed.append("rot")
        if obj["shape"] in FLIPPABLE:
            allowed.append("flip")
        if obj["size"] <= 46:
            allowed.append("hide")
        allowed.append("size")
        kind = None
        for _ in range(12):
            cand = rng.choice(allowed)
            if cand == "swap":
                opts = [s for s in theme["shapes"] if s != obj["shape"]]
                if not opts:
                    continue
                obj["b"] = {"shape": rng.choice(opts)}
                kind = cand
                break
            if cand == "color":
                opts = [c for c in palette if c != obj["color"]]
                if not opts:
                    continue
                obj["b"] = {"color": rng.choice(opts)}
                kind = cand
                break
            if cand == "hide":
                obj["b"] = {"hide": True}
                kind = cand
                break
            if cand == "size":
                obj["b"] = {"scale": 1.46 if rng.random() < 0.5 else 0.58}
                kind = cand
                break
            if cand == "rot":
                obj["b"] = {"rot": round(obj["rot"] + rng.choice([-65, 65, 110, -110]), 1)}
                kind = cand
                break
            if cand == "flip":
                obj["b"] = {"flip": not obj["flip"]}
                kind = cand
                break
            if cand == "move":
                dx = rng.choice([-40, 40])
                dy = rng.choice([-28, 28])
                nx = max(70, min(SCENE_W - 70, obj["x"] + dx))
                ny = max(70, min(SCENE_H - 70, obj["y"] + dy))
                obj["b"] = {"dx": round(nx - obj["x"], 1), "dy": round(ny - obj["y"], 1)}
                kind = cand
                break
        if not obj["b"]:
            # fallback: 색 바꾸기
            opts = [c for c in palette if c != obj["color"]] or ["#111827"]
            obj["b"] = {"color": rng.choice(opts)}
            kind = "color"
        b = obj["b"]
        dxb = b.get("dx", 0.0)
        dyb = b.get("dy", 0.0)
        cx = obj["x"] + dxb / 2.0
        cy = obj["y"] + dyb / 2.0
        sc = max(1.0, b.get("scale", 1.0))
        r = max(54.0, obj["size"] * 1.15 * sc + 14.0 + (abs(dxb) + abs(dyb)) / 3.0)
        r = min(82.0, r)
        out_spots.append({
            "id": f"s{k}", "x": round(cx, 1), "y": round(cy, 1), "r": round(r, 1),
            "obj": obj["id"], "kind": kind,
        })
    return objects, out_spots


def new_game(players, rng, settings=None):
    st = new_state("spot_diff", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    st["scores"] = [0] * n
    st["hints_left"] = [int(_cfg(st).get("hints", 1))] * n
    st["cooldown"] = [0.0] * n
    st["hint_shows"] = [[] for _ in range(n)]
    st["wrong_taps"] = [0] * n
    st["round_no"] = 0
    st["scene"] = None
    st["found"] = []
    st["spots"] = []
    st["theme"] = None
    st["round_over"] = True
    st["inter_end"] = 0.0
    st["deadline"] = 0.0
    st["turn"] = None
    st["winners"] = []
    st["theme_seed"] = rng.randrange(len(THEMES))
    _start_round(st, 0.0, rng)
    return st


def start(state, now, secs, rng):
    if state.get("phase") == "playing" and not state.get("round_over"):
        # new_game 은 시각 0 기준으로 만들어졌으므로 AI 계획·마감을 실제 now 기준으로 이동
        delta = now
        plan = state.get("bot_plan") or {}
        for key in plan:
            for ent in plan[key]:
                ent["at"] = round(ent["at"] + delta, 2)
        state["deadline"] = now + int((state.get("settings") or {}).get("roundSecs", 35))


def _start_round(st, now, rng):
    st["round_no"] += 1
    st["round"] = st["round_no"]
    spots_n = int(_cfg(st).get("spots", 7))
    rounds = int(_cfg(st).get("rounds", 3))
    secs = int(_cfg(st).get("roundSecs", 35))
    theme = THEMES[(st.get("theme_seed", 0) + st["round_no"] - 1) % len(THEMES)]
    n_obj = max(spots_n + 3, min(16, 10 + spots_n))
    objects, spots = _gen_scene(theme, n_obj, spots_n, rng)
    st["theme"] = {"id": theme["id"], "name": theme["name"], "bg": list(theme["bg"]), "ground": theme["ground"]}
    st["scene"] = {"objects": objects}
    st["spots"] = spots
    st["found"] = []
    st["round_over"] = False
    st["deadline"] = now + secs
    st["inter_end"] = 0.0
    st["hints_left"] = [int(_cfg(st).get("hints", 1))] * len(st["players"])
    st["cooldown"] = [0.0] * len(st["players"])
    st["hint_shows"] = [[] for _ in range(len(st["players"]))]
    st["wrong_taps"] = [0] * len(st["players"])
    # AI가 찾을 계획 (난이도별 속도·정확도)
    plan = {}
    n = len(st["players"])
    for i, p in enumerate(st["players"]):
        if not p.get("bot"):
            continue
        lv = st.get("bot_level", "normal")
        rate = {"easy": 0.52, "normal": 0.70, "hard": 0.85}.get(lv, 0.70)
        start_delay = {"easy": 2.8, "normal": 2.0, "hard": 1.25}.get(lv, 2.0)
        step = max(1.6, (secs * 0.62) / max(1, spots_n))
        order = list(spots)
        rng.shuffle(order)
        entries = []
        tcur = now + start_delay + rng.uniform(0, 0.7)
        for sp in order:
            if rng.random() < rate:
                entries.append({"spot": sp["id"], "at": round(tcur, 2), "done": False})
            tcur += step * rng.uniform(0.75, 1.3)
        plan[str(i)] = entries
    st["bot_plan"] = plan
    fx(st, "round_start", round=st["round_no"], theme=theme["name"])
    log(st, f"라운드 {st['round_no']}/{rounds} — {theme['name']} · 다른 곳 {spots_n}개!")


def _end_round(st, now, reason=""):
    if st["round_over"]:
        return
    st["round_over"] = True
    st["deadline"] = 0.0
    st["inter_end"] = now + 2.4
    st["bot_plan"] = {}
    fx(st, "round_end", round=st["round_no"], reason=reason)
    log(st, f"라운드 {st['round_no']} 종료 — " + ", ".join(f"{st['players'][i]['name']} {st['scores'][i]}점" for i in range(len(st["players"]))))


def _finish_match(st, now):
    n = len(st["players"])
    best = max(st["scores"])
    winners = [i for i in range(n) if st["scores"][i] == best]
    ranking = sorted(range(n), key=lambda i: -st["scores"][i])
    st["winners"] = winners
    finish(st, winners[0], ranking, now)
    if len(winners) > 1:
        st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=winners[0])
    log(st, f"최종 우승: {', '.join(st['players'][i]['name'] for i in winners)} ({best}점)")


def _mark_found(st, spot, seat, now):
    order = len(st["found"]) + 1
    st["found"].append({"spot": spot["id"], "by": seat, "order": order, "at": round(now, 2)})
    st["scores"][seat] += 10
    fx(st, "found", seat=seat, spot=spot["id"], x=spot["x"], y=spot["y"], r=spot["r"], order=order)
    log(st, f"{st['players'][seat]['name']} 다른 곳 발견! +10점 ({order}/{len(st['spots'])})")


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("round_over"):
        return False, "라운드가 끝났습니다 — 다음 라운드를 기다리는 중"
    t = data.get("type")
    if t == "hint":
        if st["hints_left"][seat] <= 0:
            return False, "남은 힌트가 없습니다"
        found_ids = {f["spot"] for f in st["found"]}
        unused = [s for s in st["spots"] if s["id"] not in found_ids]
        if not unused:
            return False, "더 표시할 곳이 없습니다"
        already = {h["spot"] for h in st["hint_shows"][seat]}
        pool = [s for s in unused if s["id"] not in already] or unused
        sp = rng.choice(pool)
        st["hints_left"][seat] -= 1
        st["scores"][seat] = st["scores"][seat] - 4
        st["hint_shows"][seat].append({"spot": sp["id"], "x": sp["x"], "y": sp["y"], "r": sp["r"], "until": round(now + HINT_SECS, 2)})
        fx(st, "hint", seat=seat, spot=sp["id"], x=sp["x"], y=sp["y"], r=sp["r"])
        log(st, f"{st['players'][seat]['name']} 힌트 사용 (-4점)")
        return True, None
    if t == "find":
        if now < st["cooldown"][seat]:
            return False, "오답 쿨타임 중입니다 — 잠깐 기다려 주세요"
        try:
            x = float(data.get("x"))
            y = float(data.get("y"))
        except Exception:
            return False, "좌표 오류"
        if not (0 <= x <= SCENE_W and 0 <= y <= SCENE_H):
            return False, "그림 밖을 탭했습니다"
        found_ids = {f["spot"] for f in st["found"]}
        hit = None
        for sp in st["spots"]:
            if sp["id"] in found_ids:
                continue
            dx = x - sp["x"]
            dy = y - sp["y"]
            if dx * dx + dy * dy <= sp["r"] * sp["r"]:
                hit = sp
                break
        if hit is not None:
            _mark_found(st, hit, seat, now)
            if len(st["found"]) >= len(st["spots"]):
                _end_round(st, now, "all_found")
            return True, None
        # 오답
        st["cooldown"][seat] = now + COOLDOWN_SECS
        st["wrong_taps"][seat] += 1
        fx(st, "miss", seat=seat, x=round(x, 1), y=round(y, 1))
        return True, None
    return False, "알 수 없는 동작"


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    if st.get("round_over"):
        if now >= st.get("inter_end", 0) + 0.0:
            rounds = int(_cfg(st).get("rounds", 3))
            if st["round_no"] >= rounds:
                _finish_match(st, now)
            else:
                _start_round(st, now, rng)
            return True
        return False
    changed = False
    # AI 계획 실행
    plan = st.get("bot_plan") or {}
    found_ids = {f["spot"] for f in st["found"]}
    spots_by_id = {s["id"]: s for s in st["spots"]}
    for key in list(plan.keys()):
        seat = int(key)
        for ent in plan[key]:
            if ent.get("done"):
                continue
            if now >= ent["at"]:
                ent["done"] = True
                changed = True
                if ent["spot"] in found_ids:
                    continue
                if st.get("round_over"):
                    break
                sp = spots_by_id.get(ent["spot"])
                if sp is None:
                    continue
                _mark_found(st, sp, seat, now)
                found_ids.add(sp["id"])
                if len(st["found"]) >= len(st["spots"]):
                    _end_round(st, now, "all_found")
                    break
            else:
                break
        if st.get("round_over"):
            break
    if st.get("round_over"):
        return True
    if st.get("deadline") and now >= st["deadline"]:
        _end_round(st, now, "timeout")
        return True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "spot_diff"
    v["roundNo"] = st.get("round_no", 1)
    v["rounds"] = int(_cfg(st).get("rounds", 3))
    v["roundSecs"] = int(_cfg(st).get("roundSecs", 35))
    v["timerTotal"] = v["roundSecs"]
    v["scene"] = st.get("scene") or {"objects": []}
    v["theme"] = st.get("theme")
    v["spotsTotal"] = len(st.get("spots", []))
    v["found"] = list(st.get("found", []))
    v["scores"] = list(st["scores"])
    v["roundOver"] = bool(st.get("round_over"))
    v["interEnd"] = st.get("inter_end", 0.0)
    v["spotsInfo"] = []  # 찾은 뒤에만 좌표 공개
    found_by_id = {f["spot"]: f for f in st.get("found", [])}
    for sp in st.get("spots", []):
        if sp["id"] in found_by_id:
            f = found_by_id[sp["id"]]
            v["spotsInfo"].append({"id": sp["id"], "x": sp["x"], "y": sp["y"], "r": sp["r"], "by": f["by"], "order": f["order"]})
    my_hints = []
    my_cooldown = 0.0
    my_hints_left = 0
    if seat is not None and 0 <= seat < len(st["players"]):
        my_hints = [h for h in st["hint_shows"][seat] if h["until"] > 0]
        my_cooldown = max(0.0, st["cooldown"][seat])
        my_hints_left = st["hints_left"][seat]
    v["hints"] = my_hints
    v["hintsLeft"] = my_hints_left
    v["cooldownUntil"] = round(my_cooldown, 2)
    v["serverNow"] = None
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "score": st["scores"][i],
            "foundCount": sum(1 for f in st.get("found", []) if f["by"] == i),
        }
        for i, p in enumerate(st["players"])
    ]
    # 모두 동시 진행 게임 표시
    v["simultaneous"] = True
    return v
