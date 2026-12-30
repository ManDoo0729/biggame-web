"""흑과 백 — v1.9.5 신규 2인 전용 두뇌 심리전 보드게임 (더 지니어스 《흑과 백》 규칙).

규칙
  · 각자 0~8 숫자 타일 9장: 짝수(0·2·4·6·8)=흑(black), 홀수(1·3·5·7)=백(white)
  · 1라운드 선(leader)은 랜덤. 2라운드부터 직전 라운드 승자가 선, 무승부면 직전 선 유지
  · 선이 1장을 내면 후는 색(흑/백)만 보고 1장을 낸다
  · 둘 다 내면 높은 숫자가 승점 +1, 같으면 무승부(0점)
  · 승리 조건(방 설정 mode): '9r' = 9라운드 끝까지 승점 높은 사람 / 'first5' = 5점 선취
  · 9라운드 종료 후 동점이면 0~8 타일 9장을 새로 받아 연장전(ot 1, 2, …) 자동 진행
  · 턴 제한 시간 초과 → 남은 타일 중 무작위 1장 자동 제출

★ 비밀 정보 원칙 (v2.0.0 — 방 설정 `revealNumbers` 3단계)
  · 'each_round'(기본): 라운드 승패가 갈리는 순간(stage == 'reveal')에만 그 라운드의 상대 숫자를
    공개한다(played.opp.num · last/history 의 상대 숫자). 선·후가 타일을 내는 동안에는 색만 보인다.
  · 'on_end': 게임 진행 중(playing · reveal · 연장전 등 모든 중간 상태)에는
    상대가 어떤 '숫자'를 냈는지 서버 응답(state · fx · log · history)에 절대 싣지 않는다.
    게임이 완전히 끝난 뒤(phase == 'over')에만 좌석별 복기(review)를 내려 준다.
  · 'never'(비공개·원작): 종료 후에도 숫자를 절대 내리지 않는다.
  (st["hands"] · st["picks"] · st["rounds"] 의 숫자는 내부 전용 — view() 가 걸러 낸다)
"""
from game_common import (
    new_state, fx, log, is_auto, set_turn, finish, base_view,
    norm_settings, bot_delay, bot_level, first_seat,
)

NAME = "흑과 백"
TAG = "색만 보고 겨루는 두뇌전"
DESC = "상대 타일은 색(흑·백)만 보여요. 높은 숫자로 승점을 쌓아 9라운드·5점 선취를 노려라!"
ICON = "black_white"
COLOR = "#3E3A37"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 25          # → 타이머 모드별 15초(빠름) · 25초(보통) · 40초(여유)
MINS = 4
RULES = [
    "각자 0~8 타일 9장 · 짝수=흑, 홀수=백",
    "선이 1장 내면 후는 색만 보고 1장을 내요",
    "높은 숫자가 승점 +1 · 같으면 무승부",
    "라운드 승자가 다음 선 · 무승부면 선 유지",
    "9라운드 끝 승점 높으면 승리 · 동점은 연장전",
    "5점 선취 · 진행 중 비밀 · 라운드·종료 후 복기 공개",
]
SETTINGS = [
    {
        "id": "mode", "label": "승리 조건", "type": "choice",
        "options": [
            {"v": "9r", "label": "9라운드 끝까지"},
            {"v": "first5", "label": "5점 선취"},
        ],
        "default": "9r",
    },
    # v2.0.0 — 숫자 공개 3단계: 라운드마다 바로 공개(기본) / 게임 종료 후 공개 / 비공개(원작)
    {
        "id": "revealNumbers", "label": "숫자 공개", "type": "choice",
        "options": [
            {"v": "each_round", "label": "라운드마다 바로 공개 (기본)"},
            {"v": "on_end", "label": "게임 종료 후 공개"},
            {"v": "never", "label": "비공개(원작)"},
        ],
        "default": "each_round",
    },
    {"id": "history", "label": "지난 라운드 기록", "type": "toggle", "default": True},
]

BLACK = "black"
WHITE = "white"
REVEAL_EACH_ROUND = "each_round"  # v2.0.0 — 라운드 승패가 갈리는 즉시 그 라운드 상대 숫자 공개(기본)
REVEAL_ON_END = "on_end"         # v1.9.8 — 게임 종료 후 라운드별 복기 공개
REVEAL_NEVER = "never"            # v1.9.8 — 종료 후에도 숫자 비공개(원작)
TILES = tuple(range(9))          # 0..8
ROUNDS = 9                       # 한 세그먼트(본선/연장전 한 판) 라운드 수
FIRST5 = 5                       # 5점 선취 목표
REVEAL = 1.7                     # 라운드 결과를 보여 주는 짧은 연출(초)
MAX_OT = 8                       # 안전장치: 연장전이 8번 연속 비겨도 종료 (무한 루프 방지)


def valid_count(n):
    return n == 2


def color_of(num):
    """짝수 = 흑(black), 홀수 = 백(white)."""
    return BLACK if int(num) % 2 == 0 else WHITE


def _mode(st):
    return (st.get("settings") or {}).get("mode", "9r")


def _show_history(st):
    return bool((st.get("settings") or {}).get("history", True))


def _reveal_mode(st):
    """v2.0.0 — 숫자 공개 설정: 'each_round'(라운드마다 바로 공개·기본) / 'on_end'(종료 후 공개) / 'never'(비공개·원작)."""
    v = (st.get("settings") or {}).get("revealNumbers", REVEAL_EACH_ROUND)
    return v if v in (REVEAL_EACH_ROUND, REVEAL_ON_END, REVEAL_NEVER) else REVEAL_EACH_ROUND


# ---------------------------------------------------------------- game lifecycle

def new_game(players, rng, settings=None):
    st = new_state("black_white", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    st["hands"] = [list(TILES), list(TILES)]      # 내부 전용: 각 좌석의 남은 타일 숫자
    st["scores"] = [0, 0]
    st["rno"] = 1                                 # 이번 세그먼트 라운드(1..9)
    st["ot"] = 0                                  # 연장전 횟수(0 = 본선)
    st["stage"] = "lead"                          # 'lead' → 'follow' → 'reveal'
    st["picks"] = [None, None]                    # 내부 전용: 이번 라운드 각 좌석이 낸 숫자
    st["rounds"] = []                             # 내부 전용 기록(숫자 포함) — view() 가 절대 통째로 내보내지 않는다
    st["last"] = None                             # 마지막으로 끝난 라운드(내부 기록)
    st["reveal_until"] = 0.0
    st["leader"] = first_seat(rng, 2)             # v2.6.0 — 1라운드 선공 랜덤
    st["next_leader"] = None
    st["next_ot"] = False
    st["turn"] = st["leader"]
    return st


def start(state, now, secs, rng):
    if state.get("phase") == "playing" and state.get("stage") in ("lead", "follow"):
        set_turn(state, state["turn"], secs, now)


# ---------------------------------------------------------------- action

def action(st, seat, data, now, secs, rng):
    if st.get("phase") != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st.get("players") or []):
        return False, "플레이어가 아닙니다"
    if not isinstance(data, dict):
        return False, "알 수 없는 동작입니다"
    if data.get("type", "play") != "play":
        return False, "알 수 없는 동작입니다"
    stage = st.get("stage")
    if stage not in ("lead", "follow"):
        return False, "라운드 결과를 보여 주는 중이에요"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    if stage == "follow" and st["picks"][1 - seat] is None:
        return False, "선이 아직 타일을 내지 않았어요"
    try:
        num = int(data.get("num"))
    except Exception:
        return False, "타일 숫자 오류"
    if num < 0 or num > 8:
        return False, "타일 숫자 오류"
    if num not in st["hands"][seat]:
        return False, "이미 낸 타일이거나 없는 타일입니다"

    # 타일 내기 — fx 에는 색만 남긴다 (숫자는 절대 넣지 않는다)
    st["hands"][seat].remove(num)
    st["picks"][seat] = num
    fx(st, "bw_play", seat=seat, color=color_of(num))

    if stage == "lead":
        # 선이 냈다 → 후의 차례 (후는 방금 낸 색만 본다)
        st["stage"] = "follow"
        set_turn(st, 1 - seat, secs, now)
        return True, None

    # 후까지 냈다 → 라운드 판정
    _resolve(st, now, secs, rng)
    return True, None


def _resolve(st, now, secs, rng):
    """둘 다 낸 뒤 숫자를 비교해 승점을 반영하고 결과 연출(reveal)로 넘어간다."""
    leader = st["leader"]
    a, b = st["picks"][0], st["picks"][1]
    winner = None if a == b else (0 if a > b else 1)
    rec = {"ot": st["ot"], "r": st["rno"], "leader": leader, "nums": [a, b], "winner": winner}
    st["rounds"].append(rec)
    st["last"] = rec
    if winner is not None:
        st["scores"][winner] += 1

    # 결과 연출 — 승자/선/라운드만. 숫자는 절대 싣지 않는다.
    fx(st, "bw_result", winner=winner, leader=leader, r=st["rno"], ot=st["ot"])
    wname = st["players"][winner]["name"] if winner is not None else None
    # log 에는 숫자를 넣지 않는다 (숫자를 남기는 순간 상대 타일 숫자와 섞일 여지가 생긴다)
    log(st, ("%s 승" % wname) if winner is not None else "무승부")

    # 다음 라운드 선: 직전 라운드 승자, 무승부면 직전 선 유지
    st["next_leader"] = winner if winner is not None else leader
    st["next_ot"] = False

    # --- 종료 판정 ---
    mode = _mode(st)
    if winner is not None and mode == "first5" and st["scores"][winner] >= FIRST5:
        st["stage"] = "reveal"
        st["turn"] = None
        st["deadline"] = 0.0
        st["bot_due"] = 0.0
        _finish_game(st, winner, now, "%s 선취 승리!" % wname)
        return
    if st["rno"] >= ROUNDS:
        s0, s1 = st["scores"][0], st["scores"][1]
        if s0 != s1:
            w = 0 if s0 > s1 else 1
            st["stage"] = "reveal"
            st["turn"] = None
            st["deadline"] = 0.0
            st["bot_due"] = 0.0
            _finish_game(st, w, now, "%s 승리!" % st["players"][w]["name"])
            return
        if st["ot"] >= MAX_OT:
            st["stage"] = "reveal"
            st["turn"] = None
            st["deadline"] = 0.0
            st["bot_due"] = 0.0
            _finish_game(st, None, now, "무승부")
            return
        # 동점 → 연장전: 새 타일 9장씩 지급
        st["next_ot"] = True

    # 결과 연출 잠깐 → tick() 이 다음 라운드/연장전으로 넘긴다
    st["stage"] = "reveal"
    st["reveal_until"] = now + REVEAL
    st["turn"] = None
    st["deadline"] = 0.0
    st["bot_due"] = 0.0


def _finish_game(st, winner, now, text):
    n = len(st["players"])
    if winner is None:
        ranking = list(range(n))
    else:
        ranking = [winner] + [i for i in range(n) if i != winner]
    finish(st, winner, ranking, now)
    st["reveal_until"] = 0.0
    st["next_leader"] = None
    if winner is not None:
        fx(st, "win", seat=winner)
    log(st, text)


def _begin_next(st, now, secs, rng):
    """결과 연출이 끝난 뒤 다음 라운드(또는 연장전 첫 라운드)를 연다."""
    if st.get("next_ot"):
        st["ot"] = int(st.get("ot", 0)) + 1
        st["rno"] = 1
        st["hands"] = [list(TILES), list(TILES)]
        st["scores"] = [0, 0]
        st["next_ot"] = False
        log(st, "연장전 — 새 타일 지급!")
        fx(st, "bw_ot", ot=st["ot"])
    else:
        st["rno"] = int(st.get("rno", 1)) + 1
    nl = st.get("next_leader")
    st["leader"] = nl if nl is not None else st["leader"]
    st["picks"] = [None, None]
    st["stage"] = "lead"
    st["reveal_until"] = 0.0
    set_turn(st, st["leader"], secs, now)
    fx(st, "bw_round", r=st["rno"], ot=st["ot"], leader=st["leader"])


# ---------------------------------------------------------------- tick (연출 진행 · 봇 · 시간 초과)

def _auto_move(st, seat, now, secs, rng):
    """시간 초과(사람) — 남은 타일 중 무작위 1장 자동 제출."""
    hand = list(st["hands"][seat])
    if not hand:
        return False
    fx(st, "bw_timeout", seat=seat)
    ok, _ = action(st, seat, {"type": "play", "num": rng.choice(hand)}, now, secs, rng)
    return ok


def tick(st, now, secs, rng):
    if st.get("phase") != "playing":
        return False
    if st.get("stage") == "reveal":
        if now >= float(st.get("reveal_until") or 0.0):
            _begin_next(st, now, secs, rng)
            return True
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + bot_delay(st, rng, 0.72, 0.35, floor=0.65)
            return True
        if now >= st["bot_due"]:
            st["bot_due"] = 0.0
            _bot_move(st, t, now, secs, rng)
            return True
        return False
    if st.get("deadline") and now >= st["deadline"]:
        _auto_move(st, t, now, secs, rng)
        return True
    return False


# ---------------------------------------------------------------- AI (추리형 스마트 봇 · 삼사법)

def _match_ok(adj, k):
    """이분 매칭(Kuhn) — 라운드 i 에 상대가 낸 타일 후보 adj[i] 를 서로 겹치지 않게 짝지을 수 있나."""
    match_to = [-1] * k

    def dfs(i, seen):
        for j in adj[i]:
            if seen[j]:
                continue
            seen[j] = True
            if match_to[j] == -1 or dfs(match_to[j], seen):
                match_to[j] = i
                return True
        return False

    for i in range(k):
        if not dfs(i, [False] * k):
            return False
    return True


def _seg_rounds(st):
    """이번 세그먼트(본선/연장전 한 판)에서 이미 끝난 라운드 목록."""
    return [r for r in st["rounds"] if r["ot"] == st["ot"]]


def _opp_hands(st, seat, precise=True):
    """상대(1-seat)가 지금 가졌을 후보 손패 목록 (각 손패는 남은 타일 숫자 리스트).

    공개 정보만 쓴다: 내가 낸 숫자(내 기록), 상대가 낸 색, 그 라운드 승패.
      · 상대가 이겼다 → 상대 숫자 > 내 숫자
      · 내가 이겼다   → 상대 숫자 < 내 숫자
      · 무승부        → 상대 숫자 == 내 숫자
    + 한 번 낸 숫자는 다시 못 쓴다 → 완료된 라운드들과 남은 타일 사이의 이분 매칭으로 판정.
    precise=False(쉬움 난이도)면 승패 관계는 무시하고 '남은 장수'만 맞는 조합을 균등 취급한다.
    """
    opp = 1 - seat
    rounds = _seg_rounds(st) if precise else []
    k = len(rounds)
    need = 9 - k
    out = []
    for mask in range(512):
        R = [n for n in TILES if (mask >> n) & 1]
        if len(R) != need:
            continue
        if not precise:
            out.append(R)
            continue
        played = [n for n in TILES if not ((mask >> n) & 1)]
        adj = []
        ok = True
        for r in rounds:
            c = color_of(r["nums"][opp])       # 상대가 낸 색(공개)
            myn = r["nums"][seat]              # 내가 낸 숫자(내 기록)
            w = r["winner"]
            allowed = []
            for j, pn in enumerate(played):
                if color_of(pn) != c:
                    continue
                if w is None:
                    if pn != myn:
                        continue
                elif w == opp:
                    if pn <= myn:
                        continue
                else:
                    if pn >= myn:
                        continue
                allowed.append(j)
            if not allowed:
                ok = False
                break
            adj.append(allowed)
        if ok and _match_ok(adj, k):
            out.append(R)
    return out


def _opp_response(H, c_tiles):
    """선이 색 c 를 냈을 때, 상대(후)가 손패 H 에서 고를 타일 한 장(합리적 응수 모델).
    상대는 내 색 c 타일 후보(c_tiles)에 균등하게 견줘 이길 확률이 가장 높은 타일을 고른다고 본다.
    기대값이 같으면 작은 타일(이길 때는 작게)."""
    best_o, best_ev = None, -1.0
    n = float(len(c_tiles)) or 1.0
    for o in sorted(H):
        win = sum(1 for v in c_tiles if o > v) / n
        draw = sum(1 for v in c_tiles if o == v) / n
        ev = win + 0.2 * draw
        if ev > best_ev + 1e-9:
            best_ev = ev
            best_o = o
    return best_o


def _pair_wins(A, B):
    """남은 내 타일 A 와 상대 타일 B 가 무작위로 짝지어질 때 내가 이기는 쌍의 수."""
    return sum(1 for a in A for b in B if a > b)


def _round_cands(st, seat, precise):
    """후보 타일별 (타일, 기대 총점, 이번 라운드 승리 확률) 목록.

    기대 총점 = 이번 라운드 기대 승점 + 남은 라운드 기대 승점.
      · 이번 라운드: 상대 타일 추정 분포와의 승패
      · 남은 라운드: 내 손패·상대 손패에서 두 타일을 뺀 뒤 무작위로 짝지어진다고 보고 (이기는 쌍 수)/(남은 라운드 수)
    상대 타일 분포는 '상대 남은 흑/백 개수 · 색 이력 · 승패 이력'에서 추론한 후보 손패들에서 나온다.
    """
    hand = list(st["hands"][seat])
    n = len(hand)
    opp = 1 - seat
    out = []
    if st.get("stage") == "follow":
        # 후: 선이 낸 색만 보고 응수 → 그 색의 가능한 숫자 분포
        c = color_of(st["picks"][opp])
        pre = _opp_hands(st, seat, precise) or [list(TILES)]
        scen = [(H, t) for H in pre for t in H if color_of(t) == c]
        if not scen:
            return [(m, 0.0, 0.0) for m in hand]
        for m in hand:
            rest = [a for a in hand if a != m]
            tot = 0.0
            pw = 0.0
            for H, t in scen:
                if m > t:
                    pw += 1.0
                v = 1.0 if m > t else 0.0
                if n > 1:
                    v += _pair_wins(rest, [o for o in H if o != t]) / float(n - 1)
                tot += v
            out.append((m, tot / len(scen), pw / len(scen)))
        return out
    # 선: 내 타일 색 c 를 내면 상대가 응수한다 → 상대 손패 후보별 '합리적 응수'와 견줘 기대값 평균
    opp_hands = _opp_hands(st, seat, precise) or [list(TILES)]
    for m in hand:
        c = color_of(m)
        c_tiles = [x for x in hand if color_of(x) == c]     # 상대가 보게 되는 내 색 c 후보
        rest = [a for a in hand if a != m]
        tot = 0.0
        pw = 0.0
        for H in opp_hands:
            o = _opp_response(H, c_tiles)
            if m > o:
                pw += 1.0
                v = 1.0                    # 이김 (+1점 · 다음 선 유지)
            elif m == o:
                v = 0.25                   # 무승부 (0점 · 선 유지)
            else:
                v = 0.0
            if n > 1:
                v += _pair_wins(rest, [x for x in H if x != o]) / float(n - 1)
            tot += v
        out.append((m, tot / len(opp_hands), pw / len(opp_hands)))
    return out


def _samsa_choice(cands, tol):
    """삼사법 감각: 이길 때는 작게, 질 때는 크게 버리기.

    cands: [(타일, 기대 총점, 이번 라운드 승리 확률)]
      · 기대 총점이 가장 좋은 것과 tol 안에 드는 '비슷한 가치'의 타일들 중에서 고른다
      · 이번 라운드를 이길 각(승리 확률 0.5 이상)이면 → 그중 가장 작은 타일 (이길 때는 작게)
      · 이길 각이 없으면 → 그중 가장 큰 타일을 먼저 버린다 (질 때는 크게 버리기)
    """
    best = max(v for _, v, _ in cands)
    near = [(m, v, pw) for m, v, pw in cands if v >= best - tol]
    if len(near) == 1:
        return near[0][0]
    if max(pw for _, _, pw in near) >= 0.5:
        return min(m for m, _, _ in near)
    return max(m for m, _, _ in near)


_LEVELS = {
    #        실수 확률, 정밀 추리, 동점 허용폭(비슷한 가치로 보는 범위)
    "easy": (0.40, False, 0.05),
    "normal": (0.16, True, 0.02),
    "hard": (0.03, True, 0.02),
}


def _bot_choose(st, seat, rng):
    hand = list(st["hands"][seat])
    if len(hand) <= 1:
        return hand[0]
    lv = bot_level(st)
    miss, precise, tol = _LEVELS.get(lv, _LEVELS["normal"])
    if rng.random() < miss:
        return rng.choice(hand)
    cands = _round_cands(st, seat, precise)
    if not cands:
        return rng.choice(hand)
    return _samsa_choice(cands, tol)


def _bot_move(st, seat, now, secs, rng):
    try:
        num = _bot_choose(st, seat, rng)
    except Exception:
        hand = list(st["hands"][seat])
        num = rng.choice(hand) if hand else None
    if num is None:
        return False
    ok, _ = action(st, seat, {"type": "play", "num": num}, now, secs, rng)
    return ok


# ---------------------------------------------------------------- view (좌석별 필터링 — 핵심 보안)

def _pub_round(rec, seat, with_numbers=False):
    """라운드 기록 1개를 좌석 시점으로 — 기본은 색과 승패만, 숫자는 절대 없다.
    with_numbers=True 는 revealNumbers='each_round' 에서 **이미 판정이 난 라운드**에만 사용한다."""
    if not rec:
        return None
    opp = 1 - seat
    w = rec.get("winner")
    res = "draw" if w is None else ("win" if w == seat else "lose")
    out = {
        "r": rec["r"],
        "ot": rec["ot"],
        "myColor": color_of(rec["nums"][seat]),
        "oppColor": color_of(rec["nums"][opp]),
        "result": res,
        "leader": rec["leader"],
    }
    if with_numbers:
        out["myNum"] = int(rec["nums"][seat])
        out["oppNum"] = int(rec["nums"][opp])
        out["revealed"] = True
    return out


def _review_round(rec, seat):
    """v1.9.8 — 종료 후 복기(숫자 공개=on_end) 전용 라운드 1개를 좌석 시점으로.
    진행 중에는 절대 호출하지 않는다 (view() 가 phase == 'over' 일 때만 붙인다)."""
    opp = 1 - seat
    w = rec.get("winner")
    res = "draw" if w is None else ("win" if w == seat else "lose")
    return {
        "r": rec["r"],
        "ot": rec["ot"],
        "leader": rec["leader"],
        "myLead": rec["leader"] == seat,
        "myNum": int(rec["nums"][seat]),
        "myColor": color_of(rec["nums"][seat]),
        "oppNum": int(rec["nums"][opp]),
        "oppColor": color_of(rec["nums"][opp]),
        "result": res,
    }


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "black_white"
    me = seat if seat in (0, 1) else None
    opp = (1 - me) if me is not None else None
    scores = list(st.get("scores") or [0, 0])
    hands = st.get("hands") or [[], []]
    picks = st.get("picks") or [None, None]
    stage = st.get("stage", "lead")
    rev = _reveal_mode(st)
    over = st.get("phase") == "over"
    v["mode"] = _mode(st)
    v["revealNumbers"] = rev
    v["showHistory"] = _show_history(st)
    v["scores"] = scores
    v["rno"] = int(st.get("rno", 1))
    v["total"] = ROUNDS
    v["ot"] = int(st.get("ot", 0))
    v["stage"] = stage
    v["leader"] = st.get("leader")
    v["first5"] = FIRST5
    v["revealMs"] = int(REVEAL * 1000)

    if me is None:
        # 관전자/비참가자: 숫자 정보를 일절 내리지 않는다 (종료 후에도 복기 없음)
        v["myHand"] = []
        v["oppCounts"] = {"black": 0, "white": 0}
        v["played"] = {"mine": None, "opp": None}
        v["last"] = None
        v["history"] = []
        v["review"] = []
        v["nextLeader"] = None
        v["players"] = [
            {"name": p["name"], "bot": p["bot"], "auto": is_auto(st, i), "isTurn": st.get("turn") == i,
             "score": int(scores[i]) if i < len(scores) else 0,
             "count": len(hands[i]) if i < len(hands) else 0}
            for i, p in enumerate(st["players"])
        ]
        return v

    my_hand = sorted(hands[me])
    opp_hand = hands[opp]
    mine = picks[me]
    theirs = picks[opp]
    v["myHand"] = my_hand
    v["oppCounts"] = {
        "black": sum(1 for n in opp_hand if n % 2 == 0),
        "white": sum(1 for n in opp_hand if n % 2 == 1),
    }
    # v2.0.0 — each_round(기본): 선·후가 타일을 내고 판정이 난 뒤(reveal 연출 순간)에만
    # 그 라운드의 상대 숫자를 공개한다. 그 전(lead/follow)에는 철벽 비공개(색만).
    reveal_round = (rev == REVEAL_EACH_ROUND)
    opp_played = None
    if theirs is not None:
        opp_played = {"color": color_of(theirs)}
        if reveal_round and stage == "reveal":
            opp_played["num"] = int(theirs)
            opp_played["revealed"] = True
    v["played"] = {
        "mine": ({"num": int(mine), "color": color_of(mine)} if mine is not None else None),
        "opp": opp_played,   # ★ 기본(on_end/never)에서는 색만! 숫자 비노출
    }
    v["last"] = _pub_round(st.get("last"), me, with_numbers=reveal_round)
    if _show_history(st):
        hist = [_pub_round(r, me, with_numbers=reveal_round) for r in st["rounds"] if r["ot"] == st["ot"]]
        hist.reverse()                      # 최근 라운드가 앞
        v["history"] = hist
    else:
        v["history"] = []
    # v2.0.0 — 게임이 완전히 끝난 뒤: each_round(이미 전부 공개됨)·on_end(종료 후 공개)일 때만 복기표. never 는 끝까지 비밀
    if over and rev in (REVEAL_EACH_ROUND, REVEAL_ON_END):
        v["review"] = [_review_round(r, me) for r in st.get("rounds", [])]
    else:
        v["review"] = []
    v["nextLeader"] = st.get("next_leader") if (stage == "reveal" and st.get("phase") == "playing") else None
    v["players"] = [
        {"name": p["name"], "bot": p["bot"], "auto": is_auto(st, i), "isTurn": st.get("turn") == i,
         "score": int(scores[i]) if i < len(scores) else 0,
         "count": len(hands[i]) if i < len(hands) else 0}
        for i, p in enumerate(st["players"])
    ]
    return v
