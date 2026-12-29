"""틀린그림찾기 (Spot the Difference) — 고급 일러스트 장면 두 장에서 다른 곳 5곳을 먼저 찾아 점수를 얻는 동시 대결 (2~4인, AI 지원).

v2.3.0 — 절차 생성 도형 장면을 버리고 **손그림풍 고해상도 일러스트 6종**으로 전면 교체.
각 장면은 정확히 5곳의 국소 차이(색·사라짐·추가·모양)를 갖고, 좌표는 장면 좌표계
(가로 1000 × 세로 667, 3:2)의 타원 히트박스 `(x, y, rx, ry)` 로 저장된다.
찾은 곳만 view.spotsInfo 로 공개하고, 찾지 못한 곳의 좌표는 클라이언트에 절대 보내지 않는다.
"""
import random
from game_common import (
    new_state, fx, log, is_auto, finish, base_view,
    norm_settings, bot_skill,
)

NAME = "틀린그림찾기"
TAG = "두 그림의 다른 곳 찾기"
DESC = "위·아래 고급 일러스트 두 장에서 서로 다른 5곳을 가장 먼저 찾아라! 동시에 겨루는 순발력 대결"
ICON = "spot_diff"
COLOR = "#7C3AED"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 35
MINS = 4
RULES = [
    "두 그림에서 다른 곳 5곳을 먼저 찾아요",
    "찾으면 +10점 · 틀리면 2초 쿨타임!",
    "힌트는 -4점, 설정한 횟수만큼 써요",
    "라운드가 끝나면 점수가 높은 사람이 우승!",
    "고급 일러스트 6편: 항구·베이커리·온실·라멘집·서재·피크닉",
]
SETTINGS = [
    {"id": "rounds", "label": "라운드 수", "type": "choice", "options": [{"v": 2, "label": "2라운드 (빠름)"}, {"v": 3, "label": "3라운드 (기본)"}, {"v": 5, "label": "5라운드"}], "default": 3},
    {"id": "roundSecs", "label": "라운드 시간", "type": "choice", "options": [{"v": 25, "label": "25초"}, {"v": 35, "label": "35초 (기본)"}, {"v": 50, "label": "50초"}], "default": 35},
    {"id": "hints", "label": "힌트 횟수", "type": "choice", "options": [{"v": 0, "label": "없음"}, {"v": 1, "label": "1번 (기본)"}, {"v": 2, "label": "2번"}], "default": 1},
]
SCENE_W = 1000
SCENE_H = 667
HINT_SECS = 2.6
COOLDOWN_SECS = 2.0
SPOTS_PER_SCENE = 5

# v2.3.0 — 고급 일러스트 장면 6종 (좌표는 1000×667 장면 좌표계의 타원 히트박스)
#   A/B 그림: img/spot/<id>_a.webp · <id>_b.webp (1080×720 WebP ≤ 150KB)
SCENES = [
    {"id": "harbor", "name": "노을 항구 카페", "a": "harbor_a.webp", "b": "harbor_b.webp",
     "spots": [{"id": "s0", "x": 54.9, "y": 395.2, "rx": 54.9, "ry": 54.5}, {"id": "s1", "x": 142.2, "y": 69.3, "rx": 80.5, "ry": 69.3}, {"id": "s2", "x": 719.6, "y": 357.6, "rx": 44.0, "ry": 44.0}, {"id": "s3", "x": 832.5, "y": 446.5, "rx": 44.0, "ry": 44.0}, {"id": "s4", "x": 296.1, "y": 527.5, "rx": 44.0, "ry": 44.0}]},
    {"id": "bakery", "name": "아침 베이커리", "a": "bakery_a.webp", "b": "bakery_b.webp",
     "spots": [{"id": "s0", "x": 136.2, "y": 430.5, "rx": 44.0, "ry": 44.0}, {"id": "s1", "x": 227.6, "y": 275.4, "rx": 44.0, "ry": 44.0}, {"id": "s2", "x": 911.5, "y": 202.0, "rx": 74.1, "ry": 44.0}, {"id": "s3", "x": 845.0, "y": 455.4, "rx": 60.5, "ry": 44.0}, {"id": "s4", "x": 385.8, "y": 607.3, "rx": 69.3, "ry": 44.0}]},
    {"id": "greenhouse", "name": "유리 온실 정원", "a": "greenhouse_a.webp", "b": "greenhouse_b.webp",
     "spots": [{"id": "s0", "x": 88.9, "y": 343.5, "rx": 80.1, "ry": 59.7}, {"id": "s1", "x": 337.7, "y": 596.5, "rx": 63.7, "ry": 54.5}, {"id": "s2", "x": 407.9, "y": 115.8, "rx": 61.7, "ry": 111.0}, {"id": "s3", "x": 733.6, "y": 520.7, "rx": 44.0, "ry": 44.0}, {"id": "s4", "x": 874.2, "y": 220.1, "rx": 60.1, "ry": 65.3}]},
    {"id": "ramen", "name": "밤 골목 라멘집", "a": "ramen_a.webp", "b": "ramen_b.webp",
     "spots": [{"id": "s0", "x": 246.0, "y": 66.5, "rx": 64.1, "ry": 66.5}, {"id": "s1", "x": 253.6, "y": 268.6, "rx": 55.7, "ry": 76.1}, {"id": "s2", "x": 532.1, "y": 193.2, "rx": 59.3, "ry": 105.8}, {"id": "s3", "x": 333.7, "y": 585.6, "rx": 54.1, "ry": 69.3}, {"id": "s4", "x": 883.4, "y": 446.1, "rx": 50.1, "ry": 58.1}]},
    {"id": "library", "name": "비 오는 서재", "a": "library_a.webp", "b": "library_b.webp",
     "spots": [{"id": "s0", "x": 302.9, "y": 121.5, "rx": 50.5, "ry": 45.3}, {"id": "s1", "x": 528.8, "y": 326.3, "rx": 46.5, "ry": 149.1}, {"id": "s2", "x": 683.5, "y": 367.6, "rx": 44.0, "ry": 44.0}, {"id": "s3", "x": 788.5, "y": 599.7, "rx": 84.9, "ry": 46.5}, {"id": "s4", "x": 174.7, "y": 623.0, "rx": 60.9, "ry": 44.0}]},
    {"id": "picnic", "name": "노을 정원 피크닉", "a": "picnic_a.webp", "b": "picnic_b.webp",
     "spots": [{"id": "s0", "x": 217.9, "y": 118.2, "rx": 56.1, "ry": 59.7}, {"id": "s1", "x": 596.6, "y": 442.1, "rx": 60.1, "ry": 70.0}, {"id": "s2", "x": 702.7, "y": 477.4, "rx": 44.0, "ry": 44.0}, {"id": "s3", "x": 325.3, "y": 494.2, "rx": 47.3, "ry": 44.0}, {"id": "s4", "x": 595.0, "y": 556.4, "rx": 90.9, "ry": 44.0}]},
]


def valid_count(n):
    return 2 <= n <= 4


def _cfg(st):
    return st.get("settings") or {}


def _hit(sp, x, y):
    """장면 좌표 (x, y) 가 스팟 타원 안인가."""
    rx = max(1.0, float(sp.get("rx", sp.get("r", 46.0))))
    ry = max(1.0, float(sp.get("ry", sp.get("r", 46.0))))
    dx = (x - float(sp["x"])) / rx
    dy = (y - float(sp["y"])) / ry
    return dx * dx + dy * dy <= 1.0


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
    st["theme_seed"] = rng.randrange(len(SCENES))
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
    rounds = int(_cfg(st).get("rounds", 3))
    secs = int(_cfg(st).get("roundSecs", 35))
    idx = (st.get("theme_seed", 0) + st["round_no"] - 1) % len(SCENES)
    sc = SCENES[idx]
    spots = [{"id": sp["id"], "x": float(sp["x"]), "y": float(sp["y"]), "rx": float(sp["rx"]), "ry": float(sp["ry"])}
             for sp in sc["spots"]]
    st["scene_idx"] = idx
    st["theme"] = {
        "id": sc["id"], "name": sc["name"],
        "imageA": "img/spot/" + sc["a"], "imageB": "img/spot/" + sc["b"],
    }
    st["scene"] = {"imageA": st["theme"]["imageA"], "imageB": st["theme"]["imageB"]}
    st["spots"] = spots
    st["found"] = []
    st["round_over"] = False
    st["deadline"] = now + secs
    st["inter_end"] = 0.0
    st["hints_left"] = [int(_cfg(st).get("hints", 1))] * len(st["players"])
    st["cooldown"] = [0.0] * len(st["players"])
    st["hint_shows"] = [[] for _ in range(len(st["players"]))]
    st["wrong_taps"] = [0] * len(st["players"])
    spots_n = len(spots)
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
    fx(st, "round_start", round=st["round_no"], theme=sc["name"])
    log(st, f"라운드 {st['round_no']}/{rounds} — {sc['name']} · 다른 곳 {spots_n}개!")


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
    fx(st, "found", seat=seat, spot=spot["id"], x=spot["x"], y=spot["y"], rx=spot["rx"], ry=spot["ry"], order=order)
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
        st["hint_shows"][seat].append({"spot": sp["id"], "x": sp["x"], "y": sp["y"], "rx": sp["rx"], "ry": sp["ry"], "until": round(now + HINT_SECS, 2)})
        fx(st, "hint", seat=seat, spot=sp["id"], x=sp["x"], y=sp["y"], rx=sp["rx"], ry=sp["ry"])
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
            if _hit(sp, x, y):
                hit = sp
                break
        if hit is not None:
            _mark_found(st, hit, seat, now)
            if len(st["found"]) >= len(st["spots"]):
                _end_round(st, now, "all_found")
            return True, None
        # 오답 — 쿨타임 + 흔들림/X 피드백
        st["cooldown"][seat] = now + COOLDOWN_SECS
        st["wrong_taps"][seat] += 1
        fx(st, "miss", seat=seat, x=round(x, 1), y=round(y, 1), wrong=st["wrong_taps"][seat])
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
    # v2.3.0 — 일러스트 A/B 경로 + 이름만 (찾지 못한 스팟 좌표는 비공개)
    v["scene"] = {"imageA": (st.get("theme") or {}).get("imageA"), "imageB": (st.get("theme") or {}).get("imageB")}
    v["theme"] = st.get("theme")
    v["spotsTotal"] = len(st.get("spots", []))
    v["found"] = list(st.get("found", []))
    v["scores"] = list(st["scores"])
    v["roundOver"] = bool(st.get("round_over"))
    v["interEnd"] = st.get("inter_end", 0.0)
    v["spotsInfo"] = []  # 찾은 뒤에만 좌표 공개
    spots_by_id = {s["id"]: s for s in st.get("spots", [])}
    found_by_id = {f["spot"]: f for f in st.get("found", [])}
    for sp in st.get("spots", []):
        if sp["id"] in found_by_id:
            f = found_by_id[sp["id"]]
            v["spotsInfo"].append({"id": sp["id"], "x": sp["x"], "y": sp["y"], "rx": sp["rx"], "ry": sp["ry"],
                                   "by": f["by"], "order": f["order"]})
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
