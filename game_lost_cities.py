"""로스트 시티 (Lost Cities) — v2.2.0 신규 2인 전용 탐험 카드게임.

공식 룰 (Lost Cities 기본판 2인)
  · 카드 60장: 5색(노랑/사막 · 파랑/심해 · 흰색/설산 · 초록/정글 · 빨강/화산)
      색마다 숫자 2~10 (9장) + 악수(베팅 · ×2) 카드 3장 = 12장
  · 준비: 60장 섞어 양쪽에 8장씩, 남은 44장이 뽑기 덱
  · 한 턴 = 정확히 2단계
      1) 카드 1장 내려놓기
         (A) 내 탐험줄(색별 열): 오름차순만 (마지막 숫자보다 큰 숫자만)
             악수 카드는 숫자 카드를 놓기 전 맨 처음에만 · 최대 3장
         (B) 중앙 공용 버림더미: 해당 색 슬롯 위에 앞면으로 버림
      2) 카드 1장 뽑기
         (A) 뽑기 덱 맨 위 1장  또는  (B) 5색 공용 버림더미 중 맨 위 1장
             단, 방금 이 턴에 내가 버린 바로 그 카드는 다시 뽑을 수 없음!
  · 라운드 종료: 뽑기 덱의 마지막 카드가 뽑히는 즉시 종료
  · 점수(색별): 카드 0장 → 0점 / 1장 이상 → (숫자합 - 20) × (1 + 악수 수)
      악수만 놓으면 -20 × (1 + 악수 수) (예: 1장 -40 · 2장 -60 · 3장 -80)
      그 줄에 베팅+숫자 카드가 총 8장 이상이면 +20 보너스 (배수 없이 맨 뒤 합산)
  · 게임 설정 rounds: '3' = 3라운드 합산(공식 기본) / '1' = 1판 단판
  · API 마스킹: 상대 손패 · 뽑기 덱 순서는 view() 에 절대 싣지 않는다 (유출 0건)
"""
from game_common import (
    new_state, fx, log, is_auto, set_turn, finish, base_view,
    norm_settings, bot_delay, bot_level, bot_skill, bot_mistake, first_seat,
)

NAME = "로스트 시티"
TAG = "5색 탐험 카드 두뇌전"
DESC = "5색 탐험줄에 오름차순 카드를 쌓고, 악수(×2) 베팅과 8장 보너스로 점수를 겨뤄라!"
ICON = "lost_cities"
COLOR = "#B7793D"
MIN_PLAYERS = 2
MAX_PLAYERS = 2
BASE_TIMER = 45          # → 빠름 27초 · 보통 45초 · 여유 72초
MINS = 6
RULES = [
    "5색 × 12장(숫자 2~10 · 악수 ×2 3장) 총 60장",
    "각자 8장 · 카드 1장 내기(또는 버리기) → 1장 뽑기",
    "탐험줄은 오름차순 · 악수는 숫자 전에만 최대 3장",
    "뽑기 덱의 마지막 카드를 뽑으면 라운드 종료",
    "점수 (숫자합-20)×(1+악수) · 8장 이상 +20 보너스",
    "기본 3라운드 합산 · 방 설정에서 1판 단판 선택",
]
SETTINGS = [
    {
        "id": "rounds", "label": "게임 방식", "type": "choice",
        "options": [
            {"v": "3", "label": "3라운드 합산 (공식 기본)"},
            {"v": "1", "label": "1판 단판"},
        ],
        "default": "3",
    },
]

COLORS = ("yellow", "blue", "white", "green", "red")
COLOR_KO = {"yellow": "노랑", "blue": "파랑", "white": "흰색", "green": "초록", "red": "빨강"}
COLOR_N = 5
PER_COLOR = 12            # 악수 3 + 숫자 2~10 (9)
WAGER_SLOTS = 3
DECK_SIZE = COLOR_N * PER_COLOR   # 60
HAND_SIZE = 8
ROUND_END_DELAY = 10.0    # 라운드 결과 화면을 보여 주는 시간(초) — 버튼으로 바로 넘어갈 수도 있다


def valid_count(n):
    return n == 2


# ---------------------------------------------------------------- 카드 인코딩
# cid = color * 12 + slot · slot 0~2 = 악수(×2), slot 3~11 = 숫자 2~10 (num = slot - 1)

def card_color(cid):
    return int(cid) // PER_COLOR


def card_slot(cid):
    return int(cid) % PER_COLOR


def is_wager(cid):
    return (int(cid) % PER_COLOR) < WAGER_SLOTS


def card_num(cid):
    s = int(cid) % PER_COLOR
    return 0 if s < WAGER_SLOTS else s - 1


def card_label(cid):
    c = COLOR_KO[COLORS[card_color(cid)]]
    return c + " 악수(×2)" if is_wager(cid) else ("%s %d" % (c, card_num(cid)))


def make_deck():
    return list(range(DECK_SIZE))


# ---------------------------------------------------------------- 점수 계산

def exp_score(exps):
    """탐험줄 1개 점수: 0장 0점 · (숫자합-20)×(1+악수) · 8장 이상 +20(비배수)."""
    if not exps:
        return 0
    w = sum(1 for c in exps if is_wager(c))
    s = sum(card_num(c) for c in exps if not is_wager(c))
    pts = (s - 20) * (1 + w)
    if len(exps) >= 8:
        pts += 20
    return pts


def score_breakdown(st, seat):
    cols = []
    total = 0
    for c in range(COLOR_N):
        exps = st["expeditions"][seat][c]
        w = sum(1 for x in exps if is_wager(x))
        nums = [card_num(x) for x in exps if not is_wager(x)]
        base = (sum(nums) - 20) * (1 + w) if exps else 0
        bonus = 20 if len(exps) >= 8 else 0
        sc = base + bonus if exps else 0
        cols.append({
            "color": COLORS[c], "cards": list(exps), "wagers": w, "nums": nums,
            "sum": sum(nums), "base": base, "bonus": bonus, "score": sc,
        })
        total += sc
    return {"cols": cols, "total": total}


# ---------------------------------------------------------------- 게임 생성 · 라운드

def _deal_round(st, rng, starter=None):
    deck = make_deck()
    rng.shuffle(deck)
    st["hands"] = [sorted(deck[:HAND_SIZE]), sorted(deck[HAND_SIZE:HAND_SIZE * 2])]
    st["deck"] = deck[HAND_SIZE * 2:]          # 44장 · 꼭대기 = deck[-1]
    st["discards"] = [[] for _ in range(COLOR_N)]
    st["expeditions"] = [[[] for _ in range(COLOR_N)] for _ in range(2)]
    st["step"] = "play"                        # 'play' → 'draw'
    st["just_discard"] = None                  # {"card", "color"} — 이번 턴에 내가 버린 카드
    st["round_scores"] = None
    st["round_breakdown"] = None
    if starter is None:
        starter = first_seat(rng, 2)   # v2.6.0 — 매 라운드 선공 좌석 랜덤
    st["starter"] = starter
    st["turn"] = starter


def new_game(players, rng, settings=None):
    st = new_state("lost_cities", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    mode = str((st.get("settings") or {}).get("rounds", "3"))
    st["mode_rounds"] = 3 if mode == "3" else 1
    st["rno"] = 1                              # 이번 판 안의 라운드 번호 1..mode_rounds
    st["totals"] = [0, 0]
    st["round_history"] = []                   # [{round, scores:[a,b], totals:[a,b]}]
    st["round_end_at"] = 0.0
    st["stage"] = "play"                       # 'play' | 'round_end' ('over' 는 phase='over')
    _deal_round(st, rng)
    return st


def start(state, now, secs, rng):
    if state.get("phase") == "playing" and state.get("stage", "play") == "play":
        set_turn(state, state.get("turn", 0) if state.get("turn") is not None else 0, secs, now)


def _start_next_round(st, now, secs, rng):
    st["rno"] = int(st.get("rno", 1)) + 1
    st["round"] = int(st.get("round", 1)) + 1
    prev_starter = st.get("starter", 0)
    _deal_round(st, rng, starter=1 - prev_starter)
    st["stage"] = "play"
    st["round_end_at"] = 0.0
    fx(st, "lc_round_start", round=st["rno"], starter=st["turn"])
    set_turn(st, st["turn"], secs, now)


def _finish_round(st, now, rng):
    bd = [score_breakdown(st, 0), score_breakdown(st, 1)]
    scores = [bd[0]["total"], bd[1]["total"]]
    st["round_scores"] = scores
    st["round_breakdown"] = bd
    st["totals"][0] += scores[0]
    st["totals"][1] += scores[1]
    st["round_history"].append({"round": int(st.get("rno", 1)), "scores": list(scores),
                                "totals": list(st["totals"])})
    fx(st, "lc_round_end", scores=list(scores), totals=list(st["totals"]), rno=int(st.get("rno", 1)))
    log(st, "라운드 %d 종료 — %s %d : %s %d" % (
        st.get("rno", 1), st["players"][0]["name"], scores[0], st["players"][1]["name"], scores[1]))
    if int(st.get("rno", 1)) >= int(st.get("mode_rounds", 3)):
        t0, t1 = st["totals"]
        if t0 == t1:
            winner = None
            ranking = [0, 1]
            label = "무승부! 합계 %d : %d" % (t0, t1)
        else:
            winner = 0 if t0 > t1 else 1
            ranking = [winner, 1 - winner]
            label = "%s 승리! 합계 %d : %d" % (st["players"][winner]["name"], t0, t1)
        finish(st, winner, ranking, now)
        st["over_label"] = label
        st["stage"] = "over"
        if winner is not None:
            fx(st, "win", seat=winner)
        log(st, label)
    else:
        st["stage"] = "round_end"
        st["turn"] = None
        st["deadline"] = 0.0
        st["bot_due"] = 0.0
        st["round_end_at"] = now + ROUND_END_DELAY


# ---------------------------------------------------------------- 합법 동작

def can_play(st, seat, card):
    """내 탐험줄에 이 카드를 놓을 수 있나 — (ok, err)."""
    color = card_color(card)
    exps = st["expeditions"][seat][color]
    has_num = any(not is_wager(c) for c in exps)
    if is_wager(card):
        if has_num:
            return False, "숫자 카드를 낸 뒤에는 악수(베팅) 카드를 낼 수 없어요"
        return True, None
    num = card_num(card)
    nums = [card_num(c) for c in exps if not is_wager(c)]
    if nums and num <= nums[-1]:
        return False, "%d보다 큰 숫자만 낼 수 있어요" % nums[-1]
    return True, None


def _int(v):
    try:
        return int(v)
    except Exception:
        return None


def action(st, seat, data, now, secs, rng):
    if st.get("phase") != "playing":
        return False, "게임이 끝났습니다"
    if seat not in (0, 1) or seat >= len(st.get("players") or []):
        return False, "플레이어가 아닙니다"
    if not isinstance(data, dict):
        return False, "알 수 없는 동작입니다"
    typ = data.get("type")
    if st.get("stage") == "round_end":
        if typ == "next_round":
            _start_next_round(st, now, secs, rng)
            return True, None
        return False, "라운드 결과를 보여 주는 중이에요"
    if st.get("stage") != "play":
        return False, "지금은 플레이할 수 없어요"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    step = st.get("step", "play")
    nm = st["players"][seat]["name"]
    if typ in ("play", "discard"):
        if step != "play":
            return False, "이미 카드를 냈어요 — 뽑기 덱이나 버림 더미에서 1장 뽑아 주세요"
        card = _int(data.get("card"))
        if card is None or card not in st["hands"][seat]:
            return False, "손에 없는 카드예요"
        color = card_color(card)
        if typ == "play":
            ok, err2 = can_play(st, seat, card)
            if not ok:
                return False, err2
            st["hands"][seat].remove(card)
            st["expeditions"][seat][color].append(card)
            st["step"] = "draw"
            st["just_discard"] = None
            fx(st, "lc_play", seat=seat, card=card, color=COLORS[color], wager=is_wager(card))
            log(st, "%s %s" % (nm, card_label(card)) + (" 탐험에 냄" if not is_wager(card) else " 베팅!"))
        else:
            st["hands"][seat].remove(card)
            st["discards"][color].append(card)
            st["step"] = "draw"
            st["just_discard"] = {"card": card, "color": color}
            fx(st, "lc_discard", seat=seat, card=card, color=COLORS[color])
            log(st, "%s %s 버림" % (nm, card_label(card)))
        return True, None
    if typ == "draw_deck":
        if step != "draw":
            return False, "먼저 카드를 1장 내거나 버려 주세요"
        if not st["deck"]:
            return False, "뽑기 덱이 비었어요"
        card = st["deck"].pop()
        st["hands"][seat].append(card)
        st["hands"][seat].sort()
        st["just_discard"] = None
        st["step"] = "play"
        # ★ fx 에는 뽑은 카드를 넣지 않는다 (상대에게 유출 금지)
        fx(st, "lc_draw_deck", seat=seat)
        if not st["deck"]:
            _finish_round(st, now, rng)        # 마지막 카드를 뽑는 즉시 라운드 종료
            return True, None
        st["turn"] = 1 - seat
        set_turn(st, st["turn"], secs, now)
        return True, None
    if typ == "draw_discard":
        if step != "draw":
            return False, "먼저 카드를 1장 내거나 버려 주세요"
        color = data.get("color")
        if isinstance(color, str):
            if color not in COLORS:
                return False, "색 오류"
            color = COLORS.index(color)
        color = _int(color)
        if color is None or not (0 <= color < COLOR_N):
            return False, "색 오류"
        pile = st["discards"][color]
        if not pile:
            return False, "그 색 버림 더미는 비어 있어요"
        top = pile[-1]
        jd = st.get("just_discard")
        if jd and jd.get("color") == color and jd.get("card") == top:
            return False, "방금 내가 버린 카드는 바로 다시 뽑을 수 없어요"
        pile.pop()
        st["hands"][seat].append(top)
        st["hands"][seat].sort()
        st["just_discard"] = None
        st["step"] = "play"
        fx(st, "lc_draw_discard", seat=seat, color=COLORS[color], card=top)
        st["turn"] = 1 - seat
        set_turn(st, st["turn"], secs, now)
        return True, None
    return False, "알 수 없는 동작입니다"


# ---------------------------------------------------------------- AI 봇 · 시간 초과

def _proj_score(st, seat, color, exclude=None):
    """손에 있는 그 색 숫자까지 전부 낼 수 있다고 볼 때의 투영 점수."""
    exps = st["expeditions"][seat][color]
    nums = [card_num(c) for c in exps if not is_wager(c)]
    w = sum(1 for c in exps if is_wager(c))
    last = nums[-1] if nums else 1
    hand = [c for c in st["hands"][seat] if card_color(c) == color and c != exclude]
    hn = sorted(card_num(c) for c in hand if not is_wager(c) and card_num(c) > last)
    hw = sum(1 for c in hand if is_wager(c))
    wagers_est = w + (hw if not nums else 0)
    if not exps and not hn:
        return 0
    pts = (sum(nums) + sum(hn) - 20) * (1 + wagers_est)
    total_cards = len(exps) + len(hn) + (hw if not nums else 0)
    if total_cards >= 8:
        pts += 20
    return pts


def _play_gain(st, seat, card):
    """이 카드를 탐험줄에 내는 게 얼마나 이득인가 (클수록 좋다)."""
    color = card_color(card)
    exps = st["expeditions"][seat][color]
    nums = [card_num(c) for c in exps if not is_wager(c)]
    last = nums[-1] if nums else 1
    if is_wager(card):
        hand_nums = [card_num(c) for c in st["hands"][seat] if card_color(c) == color and not is_wager(c)]
        if len(hand_nums) < 2:
            return -60.0
        return (sum(hand_nums) - 20) + 2.5 * len(hand_nums)
    num = card_num(card)
    proj = _proj_score(st, seat, color)
    hand_nums = [card_num(c) for c in st["hands"][seat]
                 if card_color(c) == color and not is_wager(c) and c != card]
    later = sum(1 for n in hand_nums if n > num)
    skipped = sum(1 for n in hand_nums if last < n < num)
    gain = proj + 0.6 * num + 0.8 * later - 1.6 * skipped
    if proj < 6:
        gain -= (6 - proj) + (14.0 if proj < 0 else 0.0)
    return gain


def _discard_value(st, seat, card):
    """이 카드를 버리고 싶은 정도 (클수록 버리기 좋다)."""
    color = card_color(card)
    exps = st["expeditions"][seat][color]
    nums = [card_num(c) for c in exps if not is_wager(c)]
    last = nums[-1] if nums else 1
    hand_color = [c for c in st["hands"][seat] if card_color(c) == color]
    if is_wager(card):
        if nums:
            return 80.0                       # 숫자 뒤 악수는 영영 못 씀
        hand_nums = [card_num(c) for c in hand_color if not is_wager(c)]
        if len(hand_nums) < 2 or sum(hand_nums) < 20:
            return 46.0 - sum(hand_nums) * 0.5
        return 2.0                            # 쓸 만한 악수는 아깝다
    n = card_num(card)
    if nums and n <= last:
        return 75.0                           # 이미 막힌 숫자(죽은 카드)
    if not nums:
        val = 34.0 - n * 1.4
        val -= 3.0 * (sum(1 for c in hand_color if not is_wager(c)) - 1)
    else:
        val = -20.0 - n * 0.5                 # 진행 중인 탐험줄의 다음 숫자 — 아주 아깝다
    # 상대가 쓸 수 있는 카드는 되도록 안 버린다
    oe = st["expeditions"][1 - seat][color]
    onums = [card_num(c) for c in oe if not is_wager(c)]
    olast = onums[-1] if onums else 1
    if oe and n > olast:
        val -= 4.0
    return val


def _card_value(st, seat, card):
    ok, _ = can_play(st, seat, card)
    if not ok:
        return 0.0
    return max(0.0, _play_gain(st, seat, card))


def _bot_decide_play(st, seat, rng):
    hand = list(st["hands"][seat])
    if not hand:
        return None
    lv = bot_level(st)
    if bot_mistake(st, rng, 0.10 if lv != "easy" else 0.34):
        card = rng.choice(hand)
        ok, _ = can_play(st, seat, card)
        if ok and rng.random() < 0.55:
            return {"type": "play", "card": card}
        return {"type": "discard", "card": card}
    best, best_g = None, -1e9
    for card in hand:
        ok, _ = can_play(st, seat, card)
        if not ok:
            continue
        g = _play_gain(st, seat, card)
        if g > best_g:
            best_g, best = g, card
    thr = 2.0 if lv == "hard" else (2.5 if lv == "normal" else 5.0)
    if best is not None and best_g > thr:
        return {"type": "play", "card": best}
    dc = hand[0]
    dv = -1e9
    for card in hand:
        v = _discard_value(st, seat, card) + rng.random() * 0.01
        if v > dv:
            dv, dc = v, card
    return {"type": "discard", "card": dc}


def _bot_decide_draw(st, seat, rng):
    lv = bot_level(st)
    jd = st.get("just_discard")
    best_c, best_v = None, -1e9
    for c in range(COLOR_N):
        pile = st["discards"][c]
        if not pile:
            continue
        top = pile[-1]
        if jd and jd.get("color") == c and jd.get("card") == top:
            continue
        v = _card_value(st, seat, top)
        if v > best_v:
            best_v, best_c = v, c
    thr = 5.0 if lv == "hard" else (7.0 if lv == "normal" else 12.0)
    if best_c is not None and best_v > thr and rng.random() > (0.2 if lv == "easy" else 0.04):
        return {"type": "draw_discard", "color": best_c}
    if st["deck"]:
        return {"type": "draw_deck"}
    for c in range(COLOR_N):
        pile = st["discards"][c]
        if pile and not (jd and jd.get("card") == pile[-1]):
            return {"type": "draw_discard", "color": c}
    return None


def _bot_step(st, t, now, secs, rng):
    step = st.get("step", "play")
    d = _bot_decide_play(st, t, rng) if step == "play" else _bot_decide_draw(st, t, rng)
    if not d:
        return False
    ok, _ = action(st, t, d, now, secs, rng)
    return ok


def tick(st, now, secs, rng):
    if st.get("phase") != "playing":
        return False
    if st.get("stage") == "round_end":
        if now >= float(st.get("round_end_at") or 0.0):
            _start_next_round(st, now, secs, rng)
            return True
        return False
    if st.get("stage") != "play":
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
            return _bot_step(st, t, now, secs, rng)
        return False
    if st.get("deadline") and now >= st["deadline"]:
        log(st, "%s 시간 초과 — 자동 진행" % st["players"][t]["name"])
        return _bot_step(st, t, now, secs, rng)
    return False


# ---------------------------------------------------------------- view (좌석별 마스킹)

def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "lost_cities"
    v["colors"] = list(COLORS)
    v["stage"] = st.get("stage", "play")
    v["step"] = st.get("step", "play")
    v["rno"] = int(st.get("rno", 1))
    v["roundTotal"] = int(st.get("mode_rounds", 3))
    v["totals"] = list(st["totals"])
    v["roundScores"] = st.get("round_scores")
    v["roundBreakdown"] = st.get("round_breakdown")
    v["roundHistory"] = list(st.get("round_history") or [])
    v["roundEndAt"] = float(st.get("round_end_at") or 0.0)
    v["discards"] = [list(p) for p in st["discards"]]
    v["deckCount"] = len(st["deck"])
    v["justDiscard"] = st.get("just_discard")
    # 공개 정보 — 양쪽 탐험줄 · 실시간 점수
    v["expeditions"] = [[list(col) for col in st["expeditions"][0]],
                        [list(col) for col in st["expeditions"][1]]]
    live = [[exp_score(col) for col in st["expeditions"][s]] for s in (0, 1)]
    v["liveScores"] = live
    v["liveTotals"] = [sum(live[0]), sum(live[1])]
    me = seat if seat in (0, 1) else None
    v["mySeat"] = me
    # ★ 내 손패만 — 상대 손패(handCount 만) · 뽑기 덱 순서(deckCount 만)는 절대 내보내지 않는다
    v["myHand"] = sorted(st["hands"][me]) if me is not None else []
    v["handCounts"] = [len(st["hands"][0]), len(st["hands"][1])]
    jd = st.get("just_discard")
    v["drawable"] = [
        bool(st["discards"][c]) and not (jd and jd.get("color") == c and jd.get("card") == st["discards"][c][-1])
        for c in range(COLOR_N)
    ]
    stage = st.get("stage", "play")
    v["players"] = [
        {
            "name": p["name"], "bot": p["bot"], "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "handCount": len(st["hands"][i]),
            "total": int(st["totals"][i]) + (sum(live[i]) if stage == "play" else 0),
            "live": sum(live[i]),
            "wonRounds": sum(1 for h in (st.get("round_history") or []) if h["scores"][i] > h["scores"][1 - i]),
        }
        for i, p in enumerate(st["players"])
    ]
    return v
