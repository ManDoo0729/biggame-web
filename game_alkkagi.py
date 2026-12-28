"""알까기 — 바둑돌을 당겨 발사해 상대 돌을 보드 밖으로 밀어내는 턴제 물리 대결 (2인, AI 지원).

서버가 탄성 충돌·마찰·보드 밖 탈락을 물리 시뮬레이션해 결과와 궤적(키프레임)을 만든다.
프론트엔드는 키프레임을 60fps 로 보간 재생하고, 드래그로 조준·파워를 정한다.
"""
import math
from game_common import (
    new_state, fx, log, is_auto, set_turn, finish, base_view,
    norm_settings, bot_skill, bot_delay, bot_mistake,
)

NAME = "알까기"
TAG = "바둑돌 물리 대결"
DESC = "내 돌을 당겨 발사해 상대 돌을 보드 밖으로 밀어내라! 탄성 충돌과 마찰을 이용한 턴제 물리 대결"
ICON = "alkkagi"
COLOR = "#0E7490"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 22
MINS = 3
RULES = [
    "내 돌을 당겼다 놓아 반대 방향으로 발사해요",
    "많이 당길수록 세게 날아가요",
    "부딪힌 돌은 튕겨 나가고 보드 밖이면 탈락!",
    "상대 돌을 모두 밀어내면 승리!",
]
SETTINGS = [
    {"id": "stones", "label": "돌 개수", "type": "choice", "options": [{"v": 3, "label": "3개 (빠름)"}, {"v": 5, "label": "5개 (기본)"}, {"v": 7, "label": "7개"}], "default": 5},
    {"id": "friction", "label": "마찰", "type": "choice", "options": [{"v": "ice", "label": "미끄러움"}, {"v": "normal", "label": "보통 (기본)"}, {"v": "rough", "label": "거침"}], "default": "normal"},
]
BOARD = 100.0
R = 4.3
RESTITUTION = 0.96
FRICTION = {"ice": 24.0, "normal": 40.0, "rough": 58.0}
SPEED_MIN = 26.0
SPEED_MAX = 104.0
DT = 1.0 / 120.0
FRAME_EVERY = 6  # 20fps 키프레임 → 프론트에서 60fps 보간


def valid_count(n):
    return n == 2


def _cfg(st):
    return st.get("settings") or {}


STONE_GAP = 11.0   # 한 줄 배치 시 이웃 돌 사이 중심 간격 (2R=8.6 보다 넉넉히)
ROW_Y = {0: 86.0, 1: 14.0}  # 흑(0)=아래 끝 줄, 백(1)=위 끝 줄


def _init_stones(st, n, count):
    """공식 알까기 배치 — 돌 개수와 무관하게 각 플레이어의 돌은 자기 진영 끝 줄에
    반드시 '한 줄'로 나란히 선다 (두 줄 배치 금지)."""
    stones = []
    sid = 0
    count = max(1, int(count))
    for owner in range(2):
        for i in range(count):
            # 가운데(50)를 기준으로 좌우 대칭 한 줄
            x = 50.0 + (i - (count - 1) / 2.0) * STONE_GAP
            y = ROW_Y[owner]
            stones.append({"id": sid, "owner": owner, "x": round(x, 2), "y": round(y, 2), "alive": True})
            sid += 1
    return stones


def new_game(players, rng, settings=None):
    st = new_state("alkkagi", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    count = int(_cfg(st).get("stones", 5))
    st["stones"] = _init_stones(st, 2, count)
    st["shotCount"] = 0
    st["lastShot"] = None
    st["shot_at"] = 0.0
    st["shot_until"] = 0.0
    st["turn"] = 0
    st["winners"] = []
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _alive(st, owner):
    return [s for s in st["stones"] if s["alive"] and s["owner"] == owner]


def _simulate(stones, idx, dx, dy, power, friction):
    """탄성 충돌·마찰·보드 밖 탈락을 시뮬레이션하고 20fps 키프레임을 돌려준다."""
    sim = [{"id": s["id"], "owner": s["owner"], "x": float(s["x"]), "y": float(s["y"]),
            "vx": 0.0, "vy": 0.0, "alive": bool(s["alive"])} for s in stones]
    sp = SPEED_MIN + (SPEED_MAX - SPEED_MIN) * max(0.0, min(1.0, power))
    sim[idx]["vx"] = dx * sp
    sim[idx]["vy"] = dy * sp
    frames = []
    offs = []
    max_steps = int(4.6 / DT)
    t = 0.0
    frame_counter = 0
    for step in range(max_steps):
        # 위치 적분 + 마찰
        for s in sim:
            if not s["alive"]:
                continue
            s["x"] += s["vx"] * DT
            s["y"] += s["vy"] * DT
            v = math.hypot(s["vx"], s["vy"])
            if v > 0:
                nv = v - friction * DT
                if nv < 0.5:
                    nv = 0.0
                k = nv / v
                s["vx"] *= k
                s["vy"] *= k
        # 탄성 충돌 (같은 질량, 운동량 보존 + 반발계수)
        n = len(sim)
        for i in range(n):
            a = sim[i]
            if not a["alive"]:
                continue
            for j in range(i + 1, n):
                b = sim[j]
                if not b["alive"]:
                    continue
                ddx = b["x"] - a["x"]
                ddy = b["y"] - a["y"]
                d2 = ddx * ddx + ddy * ddy
                min_d = 2.0 * R
                if d2 >= min_d * min_d or d2 < 1e-9:
                    continue
                d = math.sqrt(d2)
                nx = ddx / d
                ny = ddy / d
                # 겹침 분리
                overlap = min_d - d
                a["x"] -= nx * overlap * 0.5
                a["y"] -= ny * overlap * 0.5
                b["x"] += nx * overlap * 0.5
                b["y"] += ny * overlap * 0.5
                rvx = b["vx"] - a["vx"]
                rvy = b["vy"] - a["vy"]
                vn = rvx * nx + rvy * ny
                if vn < 0:
                    imp = -(1.0 + RESTITUTION) * vn / 2.0
                    a["vx"] -= imp * nx
                    a["vy"] -= imp * ny
                    b["vx"] += imp * nx
                    b["vy"] += imp * ny
        # 보드 밖으로 완전히 나간 돌은 탈락
        for s in sim:
            if not s["alive"]:
                continue
            if s["x"] < -R * 0.55 or s["x"] > BOARD + R * 0.55 or s["y"] < -R * 0.55 or s["y"] > BOARD + R * 0.55:
                s["alive"] = False
                s["vx"] = 0.0
                s["vy"] = 0.0
                ox = max(-6.0, min(BOARD + 6.0, s["x"]))
                oy = max(-6.0, min(BOARD + 6.0, s["y"]))
                offs.append({"id": s["id"], "x": round(ox, 1), "y": round(oy, 1), "t": round(t, 2)})
        t += DT
        frame_counter += 1
        if frame_counter >= FRAME_EVERY:
            frame_counter = 0
            flat = [round(t, 2)]
            for s in sim:
                if s["alive"]:
                    flat.append(round(s["x"], 2))
                    flat.append(round(s["y"], 2))
                else:
                    flat.append(-1)
                    flat.append(-1)
            frames.append(flat)
        moving = any(s["alive"] and (abs(s["vx"]) > 0.5 or abs(s["vy"]) > 0.5) for s in sim)
        if step > 12 and not moving:
            break
    # 마지막 프레임(정지 상태) 보장
    flat = [round(t, 2)]
    for s in sim:
        if s["alive"]:
            flat.append(round(s["x"], 2))
            flat.append(round(s["y"], 2))
        else:
            flat.append(-1)
            flat.append(-1)
    frames.append(flat)
    return sim, frames, offs, t


def _check_end(st, now):
    n = len(st["players"])
    alive_cnt = [len(_alive(st, i)) for i in range(n)]
    if alive_cnt[0] == 0 and alive_cnt[1] == 0:
        st["draws"] = [0, 1]
        st["winners"] = []
        finish(st, None, [0, 1], now)
        st["over_label"] = "무승부 — 둘 다 돌을 잃었어요"
        log(st, "무승부!")
        return True
    for i in range(n):
        if alive_cnt[i] == 0:
            w = 1 - i
            st["winners"] = [w]
            finish(st, w, [w, i], now)
            fx(st, "win", seat=w)
            log(st, f"{st['players'][w]['name']} 승리! 상대 돌을 모두 밀어냈다")
            return True
    return False


def _do_shoot(st, seat, idx, dx, dy, power, now, secs, rng):
    stones = st["stones"]
    before_alive = [s["alive"] for s in stones]
    friction = FRICTION.get(_cfg(st).get("friction", "normal"), 40.0)
    sim, frames, offs, dur = _simulate(stones, idx, dx, dy, power, friction)
    lost = []
    for i, s in enumerate(sim):
        if before_alive[i] and not s["alive"]:
            lost.append(s["id"])
    for i, s in enumerate(stones):
        s["x"] = round(sim[i]["x"], 2) if sim[i]["alive"] else s["x"]
        s["y"] = round(sim[i]["y"], 2) if sim[i]["alive"] else s["y"]
        s["alive"] = sim[i]["alive"]
    st["shotCount"] = int(st.get("shotCount", 0)) + 1
    seq = int(st.get("seq", 0))
    st["lastShot"] = {
        "seq": seq,
        "by": seat,
        "stone": stones[idx]["id"],
        "power": round(power, 2),
        "frames": frames,
        "offs": offs,
        "dur": round(dur, 2),
        "lost": lost,
    }
    st["shot_at"] = now
    st["shot_until"] = now + dur + 0.15
    fx(st, "shoot", seat=seat, stone=stones[idx]["id"], power=round(power, 2), lost=lost)
    log(st, f"{st['players'][seat]['name']} 발사! (파워 {int(round(power * 100))}%)" + (f" — 돌 {len(lost)}개 아웃" if lost else ""))
    # 발사 직후는 turn=None 으로 두고, 탄환 정지 후(tick) 다음 사람 차례
    st["turn"] = None
    st["deadline"] = 0.0
    if _check_end(st, now):
        return


def launch_vector(drag_x, drag_y):
    """새총(반대) 조작 — 화면에서 당긴(드래그) 벡터의 정반대가 실제 발사 방향이다."""
    length = math.hypot(drag_x, drag_y)
    if length < 1e-9:
        return 0.0, 0.0
    return -drag_x / length, -drag_y / length


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        if st.get("turn") is None:
            return False, "아직 돌이 움직이는 중입니다"
        return False, "당신의 차례가 아닙니다"
    t = data.get("type", "shoot")
    if t != "shoot":
        return False, "알 수 없는 동작"
    try:
        idx = int(data.get("stone"))
    except Exception:
        return False, "돌을 선택하세요"
    if not (0 <= idx < len(st["stones"])):
        return False, "돌 오류"
    stone = st["stones"][idx]
    if not stone["alive"] or stone["owner"] != seat:
        return False, "내 돌을 선택하세요"
    try:
        dx = float(data.get("dx", 0))
        dy = float(data.get("dy", 0))
        power = float(data.get("power", 0.5))
    except Exception:
        return False, "조준 값 오류"
    length = math.hypot(dx, dy)
    if length < 1e-6:
        return False, "발사 방향을 정하세요"
    # 클라이언트는 '내 돌을 잡고 당긴 방향(dx, dy)'을 보낸다 → 발사는 그 반대 방향!
    dx, dy = launch_vector(dx, dy)
    if power < 0.05:
        return False, "파워가 너무 약합니다"
    power = max(0.05, min(1.0, power))
    _do_shoot(st, seat, idx, dx, dy, power, now, secs, rng)
    return True, None


def _bot_shot(st, seat, now, secs, rng, timeout=False):
    mine = _alive(st, seat)
    foes = _alive(st, 1 - seat)
    if not mine:
        return
    if not foes:
        return
    skill = bot_skill(st)
    # 가장 가까운 상대 돌을 노린다
    best_pair = None
    for a in mine:
        for b in foes:
            d = math.hypot(b["x"] - a["x"], b["y"] - a["y"])
            if best_pair is None or d < best_pair[0]:
                best_pair = (d, a, b)
    _d, a, b = best_pair
    dx = b["x"] - a["x"]
    dy = b["y"] - a["y"]
    dist = math.hypot(dx, dy) or 1.0
    dx /= dist
    dy /= dist
    # 난이도별 조준 오차·파워
    if timeout:
        ang_err = 0.0
        p = 0.72
    elif bot_mistake(st, rng, 0.12):
        ang_err = rng.uniform(-0.9, 0.9)
        p = rng.uniform(0.45, 0.95)
    else:
        ang_err = rng.uniform(-1, 1) * (0.35 * (1 - skill))
        p = max(0.35, min(0.98, dist / 55.0 + 0.28 + rng.uniform(-0.08, 0.08) * (1 - skill)))
    ca, sa = math.cos(ang_err), math.sin(ang_err)
    rdx = dx * ca - dy * sa
    rdy = dx * sa + dy * ca
    idx = st["stones"].index(a)
    _do_shoot(st, seat, idx, rdx, rdy, p, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    changed = False
    # 투사체 정지 대기
    if st.get("turn") is None:
        if now >= st.get("shot_until", 0):
            # 오래된 궤적 데이터 정리
            if st.get("lastShot") and len(st["lastShot"].get("frames", [])) > 4 and now > st.get("shot_until", 0) + 1.2:
                st["lastShot"]["frames"] = []
                st["lastShot"]["trimmed"] = True
                changed = True
            nxt = 1 - (st.get("lastShot", {}).get("by", 0))
            if st["phase"] == "playing":
                set_turn(st, nxt, secs, now)
                changed = True
        return changed
    t = st.get("turn")
    if t is None:
        return changed
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + bot_delay(st, rng, 0.7, 0.4, floor=0.6)
            return True
        if now >= st["bot_due"]:
            _bot_shot(st, t, now, secs, rng)
            st["bot_due"] = 0.0
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        log(st, f"{st['players'][t]['name']} 시간 초과 — 자동 발사")
        _bot_shot(st, t, now, secs, rng, timeout=True)
        return True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "alkkagi"
    v["stones"] = [{"id": s["id"], "owner": s["owner"], "x": s["x"], "y": s["y"], "alive": s["alive"]} for s in st["stones"]]
    v["shotCount"] = st.get("shotCount", 0)
    v["lastShot"] = st.get("lastShot")
    v["shotUntil"] = st.get("shot_until", 0)
    v["boardSize"] = BOARD
    v["stoneR"] = R
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "alive": len(_alive(st, i)),
            "aliveStones": [s["id"] for s in _alive(st, i)],
        }
        for i, p in enumerate(st["players"])
    ]
    return v
