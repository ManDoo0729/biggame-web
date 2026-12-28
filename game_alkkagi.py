"""알까기 — 바둑돌을 당겨 발사해 상대 돌을 보드 밖으로 밀어내는 턴제 물리 대결 (2인, AI 지원).

서버가 탄성 충돌·마찰·보드 밖 탈락을 물리 시뮬레이션해 결과와 궤적(키프레임)을 만든다.
프론트엔드는 키프레임을 60fps 로 보간 재생하고, 드래그로 조준·파워를 정한다.

v1.9.9 —
  · 돌 개수 설정 stoneCount: 7(기본) / 9 / 10 — 내 진영 아래(1인칭 회전 포함) 겹침 없는 대칭 대형 배치
  · 힘 조절 리얼 튜닝: 충돌 순간 속도가 RECOIL_SPEED 이상인 정면 타격은 '과한 힘' —
    반동으로 내 돌도 보드 밖까지 밀려나 동반 탈락한다. 적당한 힘(50~75%)이면 상대 돌만 떨어지고 내 돌은 생존.
  · 키프레임 40fps + 클라이언트 60fps 보간, 충돌 파동(impacts)·과한 힘(overshoot) 정보 전달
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
    "돌 7·9·10개 · 많이 당길수록 세게 날아가요",
    "빨간 구간(과한 힘)은 반동으로 내 돌도 같이 아웃!",
    "부딪힌 돌은 보드 밖이면 탈락 · 상대 돌 다 밀면 승리!",
]
SETTINGS = [
    {"id": "stoneCount", "label": "돌 개수", "type": "choice", "options": [{"v": 7, "label": "7개 (기본)"}, {"v": 9, "label": "9개"}, {"v": 10, "label": "10개"}], "default": 7},
    {"id": "friction", "label": "마찰", "type": "choice", "options": [{"v": "ice", "label": "미끄러움"}, {"v": "normal", "label": "보통 (기본)"}, {"v": "rough", "label": "거침"}], "default": "normal"},
]
BOARD = 100.0
R = 4.3
RESTITUTION = 0.96
FRICTION = {"ice": 24.0, "normal": 40.0, "rough": 58.0}
SPEED_MIN = 36.0
SPEED_SPAN = 86.0
SPEED_MAX = SPEED_MIN + SPEED_SPAN   # 122.0
DT = 1.0 / 120.0
FRAME_EVERY = 3  # v1.9.9 — 40fps 키프레임 → 프론트에서 60fps 보간 (충돌 파동·진동까지 매끄럽게)

# ---------------- v1.9.9: 힘 조절 리얼 물리 ----------------
RECOIL_SPEED = 90.0    # 충돌 순간 속도(units/s)가 이 이상인 정면 타격은 '과한 힘'
RECOIL_RATIO = 0.60    # 과한 힘: 내 돌이 반동으로 되튀어 나가는 속도 비율
TARGET_GAIN = 0.90     # 과한 힘: 맞은 돌이 받는 속도 비율
HEAD_ON_COS = 0.72     # 정면 타격 판정(발사 방향과 충돌 법선의 코사인)
SAFE_POWER = 0.45      # 게이지 초록(안전) 상한 — 노랑(적당) 0.45 ~ dangerPower, 빨강(위험) >= dangerPower


def valid_count(n):
    return n == 2


def _cfg(st):
    return st.get("settings") or {}


STONE_GAP = 10.8   # 이웃 돌 중심 간격 (2R=8.6 보다 넉넉)
ROW_GAP = 9.6      # 앞줄·뒷줄 중심 간격 (2R=8.6 보다 큼 — 겹침 없음)
ROW_Y = {0: 88.0, 1: 12.0}         # 흑(0)=아래 끝줄, 백(1)=위 끝줄
FRONT_Y = {0: 78.4, 1: 21.6}       # 앞줄 (가운데 쪽)
STONE_COUNTS = (7, 9, 10)

# v1.9.9 — 대칭 대형 배치: (뒷줄 x 오프셋 단위, 앞줄 x 오프셋 단위). 단위 = STONE_GAP, 가운데 50 기준.
FORMATIONS = {
    7: {"back": [-1.5, -0.5, 0.5, 1.5], "front": [-1.0, 0.0, 1.0]},
    9: {"back": [-2.0, -1.0, 0.0, 1.0, 2.0], "front": [-1.5, -0.5, 0.5, 1.5]},
    10: {"back": [-2.0, -1.0, 0.0, 1.0, 2.0], "front": [-2.0, -1.0, 0.0, 1.0, 2.0]},
}


def _init_stones(st, n, count):
    """v1.9.9 — 돌 7·9·10개 모두 좌우 대칭인 두 줄 대형(뒷줄 + 앞줄). 겹침 없음.
    owner 0 은 아래 진영(뒷줄 y=88, 앞줄 y=78.4), owner 1 은 위 진영(뒷줄 y=12, 앞줄 y=21.6) — 위아래 거울 대칭."""
    stones = []
    sid = 0
    count = int(count)
    if count not in FORMATIONS:
        count = 7
    form = FORMATIONS[count]
    for owner in range(2):
        for row, offs, y in (("back", form["back"], ROW_Y[owner]), ("front", form["front"], FRONT_Y[owner])):
            for off in offs:
                x = 50.0 + off * STONE_GAP
                stones.append({"id": sid, "owner": owner, "x": round(x, 2), "y": round(y, 2), "alive": True, "row": row})
                sid += 1
    return stones


def danger_power(friction):
    """이 마찰에서 과한 힘(동반 탈락 위험)이 시작되는 파워 — 앞줄 돌을 정면으로 맞힐 때 기준."""
    travel = (FRONT_Y[0] - FRONT_Y[1]) - 2.0 * R
    v0_req = math.sqrt(RECOIL_SPEED * RECOIL_SPEED + 2.0 * float(friction) * max(0.0, travel))
    p = (v0_req - SPEED_MIN) / SPEED_SPAN
    return round(max(0.05, min(1.0, p)), 3)


def new_game(players, rng, settings=None):
    st = new_state("alkkagi", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    count = int(_cfg(st).get("stoneCount", 7))
    if count not in STONE_COUNTS:
        count = 7
    st["stone_count"] = count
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


def _edge_distance(x, y, ux, uy):
    """(x,y) 에서 방향 (ux,uy) 로 보드 밖까지의 거리(중심 기준)."""
    ds = []
    if ux > 1e-9:
        ds.append((BOARD + R - x) / ux)
    elif ux < -1e-9:
        ds.append((0 - R - x) / ux)
    if uy > 1e-9:
        ds.append((BOARD + R - y) / uy)
    elif uy < -1e-9:
        ds.append((0 - R - y) / uy)
    ds = [d for d in ds if d > 0]
    return min(ds) if ds else 0.0


def _simulate(stones, idx, dx, dy, power, friction):
    """탄성 충돌·마찰·보드 밖 탈락을 시뮬레이션하고 키프레임 + 충돌 파동(impacts) + 과한 힘(overshoot)을 돌려준다.

    v1.9.9 — '과한 힘' 규칙:
      발사한 돌이 충돌 순간 속도 RECOIL_SPEED 이상으로 정면(HEAD_ON_COS 이상) 타격하면
      맞은 돌은 TARGET_GAIN 만큼 튕겨 나가고, 발사한 돌은 반동(RECOIL_RATIO 배)으로 되튀어
      자기 진영 바깥으로 밀려날 수 있다 → 동반 탈락(같이 죽음).
    """
    sim = [{"id": s["id"], "owner": s["owner"], "x": float(s["x"]), "y": float(s["y"]),
            "vx": 0.0, "vy": 0.0, "alive": bool(s["alive"])} for s in stones]
    sp = SPEED_MIN + SPEED_SPAN * max(0.0, min(1.0, power))
    sim[idx]["vx"] = dx * sp
    sim[idx]["vy"] = dy * sp
    frames = []
    offs = []
    impacts = []
    overshoot = False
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
        # 탄성 충돌 (같은 질량, 운동량 보존 + 반발계수) / 과한 힘은 반동으로 동반 탈락
        n = len(sim)
        flying = bool(sim[idx].get("flying"))
        for i in range(n):
            a = sim[i]
            if not a["alive"]:
                continue
            for j in range(i + 1, n):
                b = sim[j]
                if not b["alive"]:
                    continue
                if flying and (i == idx or j == idx):
                    continue   # 반동으로 날아가는 내 돌은 통과해 보드 밖으로 나간다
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
                if vn >= 0:
                    continue
                impact_speed = -vn
                hit_x = round((a["x"] + b["x"]) * 0.5, 2)
                hit_y = round((a["y"] + b["y"]) * 0.5, 2)
                # ---- v1.9.9 과한 힘 판정: 발사한 돌이 정면으로 빠르게 부딪힘 ----
                over = False
                if i == idx or j == idx:
                    shooter = a if i == idx else b
                    target = b if i == idx else a
                    snx = (target["x"] - shooter["x"]) / d
                    sny = (target["y"] - shooter["y"]) / d
                    sv = math.hypot(shooter["vx"], shooter["vy"])
                    if impact_speed >= RECOIL_SPEED and sv > 1e-6:
                        head_on = (shooter["vx"] * snx + shooter["vy"] * sny) / sv
                        if head_on >= HEAD_ON_COS:
                            over = True
                            t_imp = TARGET_GAIN * impact_speed
                            target["vx"] = snx * t_imp
                            target["vy"] = sny * t_imp
                            # 반동: 내 돌은 반대 방향으로 되튀어 보드 밖까지 밀려난다(동반 탈락).
                            # 마찰 설정과 무관하게 '밖까지' 밀려나도록 남은 가장자리 거리 기준 속도를 보장한다.
                            rux, ruy = -snx, -sny
                            edge = _edge_distance(shooter["x"], shooter["y"], rux, ruy)
                            r_imp = max(RECOIL_RATIO * impact_speed, math.sqrt(2.0 * friction * (edge + 4.0)) * 1.05)
                            shooter["vx"] = rux * r_imp
                            shooter["vy"] = ruy * r_imp
                            shooter["flying"] = True   # 과한 힘으로 튕겨 나가는 중 — 내 돌들과는 부딪히지 않고 밖으로 날아간다
                            overshoot = True
                            impacts.append({"x": hit_x, "y": hit_y, "t": round(t, 2), "over": True, "speed": round(impact_speed, 1)})
                if not over:
                    imp = -(1.0 + RESTITUTION) * vn / 2.0
                    a["vx"] -= imp * nx
                    a["vy"] -= imp * ny
                    b["vx"] += imp * nx
                    b["vy"] += imp * ny
                    impacts.append({"x": hit_x, "y": hit_y, "t": round(t, 2), "over": False, "speed": round(impact_speed, 1)})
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
    if len(impacts) > 12:
        impacts = impacts[:12]
    return sim, frames, offs, t, impacts, overshoot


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
    sim, frames, offs, dur, impacts, overshoot = _simulate(stones, idx, dx, dy, power, friction)
    lost = []
    for i, s in enumerate(sim):
        if before_alive[i] and not s["alive"]:
            lost.append(s["id"])
    self_lost = [s["id"] for s in sim if s["owner"] == seat and s["id"] in lost]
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
        "impacts": impacts,
        "overshoot": bool(overshoot),
        "selfLost": self_lost,
        "dur": round(dur, 2),
        "lost": lost,
    }
    st["shot_at"] = now
    st["shot_until"] = now + dur + 0.15
    fx(st, "shoot", seat=seat, stone=stones[idx]["id"], power=round(power, 2), lost=lost, overshoot=bool(overshoot), selfLost=self_lost)
    if self_lost:
        log(st, f"{st['players'][seat]['name']} 과한 힘! 반동으로 내 돌 {len(self_lost)}개 아웃")
    else:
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
        fr = FRICTION.get(_cfg(st).get("friction", "normal"), 40.0)
        dp = danger_power(fr)
        # v1.9.9 — AI 는 과한 힘(빨강 구간)을 피해 적당한 힘으로 쏜다
        p = max(0.35, min(dp - 0.03, dist / 55.0 + 0.28 + rng.uniform(-0.08, 0.08) * (1 - skill)))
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
    fr = FRICTION.get(_cfg(st).get("friction", "normal"), 40.0)
    v["stoneCount"] = int(st.get("stone_count", len([s for s in st["stones"] if s["owner"] == 0]) or 7))
    v["safePower"] = SAFE_POWER
    v["dangerPower"] = danger_power(fr)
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
