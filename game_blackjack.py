"""블랙잭 — 전원 vs 딜러(AI) · v1.9.9 (인디언 포커 통일 UX + 정통 카지노 룰)

한 판 흐름:
  베팅(step='bet', 각자 칩을 건다 → [-10] 금액 [+10] [올인] 조절 바)
  → 카드 배분(플레이어 2장, 딜러 2장 중 1장은 숨김)
  → 히트(한 장) · 스탠드(멈춤) · 더블(2배·1장)
  → 딜러 공개·플레이(17 이상 스탠드 · 소프트 17 스탠드)
  → 정산: 블랙잭(첫 2장 21) 1.5배 · 일반 승 1배 · 푸시 반환 · 버스트 22+ 패배
  → 결과 3초 확인 → 다음 판 (게임 길이: 끝까지(기본) / 5판 / 7판)

보안: 딜러 홀 카드(2번째 카드)는 모든 플레이어의 행동이 끝나 딜러가 공개하기 전까지
      view() · fx · log 어디에도 내려주지 않는다(완전 마스킹).
"""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, norm_settings, first_seat

NAME = "블랙잭"
TAG = "딜러와 21 승부"
DESC = "칩을 걸고 21에 가깝게! 히트·스탠드·더블로 딜러를 이겨라"
ICON = "blackjack"
COLOR = "#1F2937"
MIN_PLAYERS = 1
MAX_PLAYERS = 4
BASE_TIMER = 25
MINS = 2
RULES = [
    "칩을 베팅하고 전원 딜러와 21을 겨뤄요",
    "히트(한 장) · 스탠드(멈춤) · 더블(2배·1장)",
    "블랙잭(첫 2장 21) 1.5배 · 승 1배 · 무승부 반환",
    "21을 넘으면 버스트 즉시 패배예요",
    "딜러는 17 이상(소프트 17)에서 멈춰요",
]
SETTINGS = [
    {"id": "rounds", "label": "게임 길이", "type": "choice", "options": [{"v": "survival", "label": "끝까지 (기본)"}, {"v": 5, "label": "5판"}, {"v": 7, "label": "7판"}], "default": "survival"},
    {"id": "startChips", "label": "시작 칩", "type": "choice", "options": [{"v": 100, "label": "100칩 (기본)"}, {"v": 200, "label": "200칩"}, {"v": 300, "label": "300칩"}], "default": 100},
    {"id": "unit", "label": "칩 단위", "type": "choice", "options": [{"v": 10, "label": "10칩 (기본)"}, {"v": 20, "label": "20칩"}], "default": 10},
]
SUITS = ["S", "H", "D", "C"]
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
RESULT_SHOW = 3.0     # 결과 확인 후 다음 판까지(초)
BOT_MIN_DELAY = 0.7   # AI 최소 반응 지연


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def card_value(c):
    r = c[1:]
    if r == "A":
        return 11
    if r in ("J", "Q", "K", "10"):
        return 10
    return int(r)


def hand_total(cards):
    total = sum(card_value(c) for c in cards)
    aces = sum(1 for c in cards if c[1:] == "A")
    while total > 21 and aces > 0:
        total -= 10
        aces -= 1
    return total


def is_soft(cards):
    total = sum(card_value(c) for c in cards)
    aces = sum(1 for c in cards if c[1:] == "A")
    while total > 21 and aces > 0:
        total -= 10
        aces -= 1
    return aces > 0 and total <= 21


def _cfg(st):
    return st.get("settings") or {}


def _unit(st):
    try:
        u = int(_cfg(st).get("unit", 10) or 10)
    except Exception:
        u = 10
    return u if u > 0 else 10


def _round_limit(st):
    rmode = _cfg(st).get("rounds", "survival")
    if isinstance(rmode, bool):
        return 0
    try:
        n = int(rmode)
    except Exception:
        n = 0
    return n if n > 0 else 0


def _draw(st, rng):
    if not st["deck"]:
        deck = [s + r for s in SUITS for r in RANKS]
        rng.shuffle(deck)
        st["deck"] = deck
    return st["deck"].pop()


def _active_seats(st):
    return [i for i in range(len(st["players"])) if not st["out"][i]]


def new_game(players, rng, settings=None):
    st = new_state("blackjack", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    start = int(_cfg(st).get("startChips", 100) or 100)
    st["chips"] = [start] * n
    st["out"] = [False] * n
    st["hand_no"] = 0
    st["bets"] = [0] * n
    st["betted"] = [False] * n
    st["hands"] = [[] for _ in range(n)]
    st["status"] = ["idle"] * n
    st["doubled"] = [False] * n
    st["acted"] = [False] * n
    st["results"] = [None] * n
    st["dealer"] = []
    st["dealerRevealed"] = False
    st["step"] = "bet"
    st["hand_over"] = False
    st["inter_end"] = 0.0
    st["outcome"] = None
    st["deck"] = []
    st["turn"] = None
    st["deadline"] = 0.0
    _start_hand(st, 0.0, 0, rng, first=True)
    return st


def start(state, now, secs, rng):
    if state.get("phase") != "playing" or state.get("hand_over"):
        return
    t = state.get("turn")
    if t is not None:
        set_turn(state, t, secs, now)


def _start_hand(st, now, secs, rng, first=False):
    n = len(st["players"])
    st["hand_no"] = int(st.get("hand_no", 0)) + 1
    for i in range(n):
        if st["chips"][i] <= 0:
            st["out"][i] = True
    active = _active_seats(st)
    if not active:
        _finish_match(st, now)
        return
    st["bets"] = [0] * n
    st["betted"] = [False] * n
    st["hands"] = [[] for _ in range(n)]
    st["status"] = ["idle"] * n
    st["doubled"] = [False] * n
    st["acted"] = [False] * n
    st["results"] = [None] * n
    st["dealer"] = []
    st["dealerRevealed"] = False
    st["hand_over"] = False
    st["inter_end"] = 0.0
    st["outcome"] = None
    deck = [s + r for s in SUITS for r in RANKS]
    rng.shuffle(deck)
    st["deck"] = deck
    st["step"] = "bet"
    fx(st, "deal", hand=st["hand_no"])
    log(st, f"제 {st['hand_no']}판 — 베팅하세요")
    # v2.6.0 — 매 핸드 시작(베팅·플레이 순서)을 무작위 좌석에서 시작한다
    fs = first_seat(rng, n)
    st["first_seat"] = fs
    first_bet = next((fs + k) % n for k in range(n) if (fs + k) % n in active)
    if first:
        st["turn"] = first_bet
        st["deadline"] = 0.0
        st["bot_due"] = 0.0
    else:
        set_turn(st, first_bet, secs, now)


def _do_bet(st, seat, amount, now, secs, rng):
    """베팅 확정 — 칩을 내고 다음 베팅 차례로. 모두 베팅하면 카드를 나눠 준다."""
    n = len(st["players"])
    chips = int(st["chips"][seat])
    unit = _unit(st)
    try:
        amount = int(round(float(amount)))
    except Exception:
        return False, "베팅 금액이 올바르지 않습니다"
    if amount < unit:
        amount = unit
    if amount > chips:
        amount = chips
    if amount <= 0:
        return False, "베팅할 칩이 없습니다"
    st["chips"][seat] = chips - amount
    st["bets"][seat] = amount
    st["betted"][seat] = True
    fx(st, "bet", seat=seat, amount=amount)
    log(st, f"{st['players'][seat]['name']} 베팅 {amount}칩")
    nxt = None
    for k in range(1, n + 1):
        j = (seat + k) % n
        if not st["out"][j] and not st["betted"][j]:
            nxt = j
            break
    if nxt is not None:
        st["step"] = "bet"
        set_turn(st, nxt, secs, now)
        return True, None
    _deal_after_bets(st, now, secs, rng)
    return True, None


def _deal_after_bets(st, now, secs, rng):
    n = len(st["players"])
    active = _active_seats(st)
    for i in active:
        st["status"][i] = "playing"
    for round_i in range(2):
        for i in active:
            c = _draw(st, rng)
            st["hands"][i].append(c)
            fx(st, "deal", seat=i, card=c)
        # 딜러: 첫 장은 공개, 두 번째 장(홀 카드)은 절대 카드 값을 fx/log/view 로 내보내지 않는다
        c = _draw(st, rng)
        st["dealer"].append(c)
        if round_i == 0:
            fx(st, "deal", seat=-1, card=c, up=True)
        else:
            fx(st, "deal", seat=-1, hidden=True, up=False)
    for i in active:
        if hand_total(st["hands"][i]) == 21:
            st["status"][i] = "blackjack"
            log(st, f"{st['players'][i]['name']} 블랙잭!")
    log(st, f"딜러 공개 카드 {st['dealer'][0]}")
    _begin_play(st, st.get("first_seat", 0), now, secs, rng)   # v2.6.0 — 이번 핸드의 첫 좌석부터


def _begin_play(st, frm, now, secs, rng):
    n = len(st["players"])
    for k in range(n):
        s = (frm + k) % n
        if st["status"][s] == "playing":
            st["step"] = "play"
            set_turn(st, s, secs, now)
            return
    _dealer_play(st, now, secs, rng)


def _dealer_play(st, now, secs, rng):
    st["step"] = "dealer"
    st["turn"] = None
    st["deadline"] = 0.0
    st["bot_due"] = 0.0
    st["dealerRevealed"] = True
    hole = st["dealer"][1] if len(st["dealer"]) > 1 else None
    fx(st, "dealer_reveal", card=hole)
    log(st, f"딜러 공개 — 합 {hand_total(st['dealer'])}")
    live = any(st["status"][i] in ("stand", "blackjack") for i in range(len(st["players"])))
    # 정통 룰: 17 이상 스탠드 · 소프트 17 도 스탠드 (16 이하에서만 한 장 더)
    guard = 0
    while live and hand_total(st["dealer"]) < 17 and guard < 12:
        guard += 1
        c = _draw(st, rng)
        st["dealer"].append(c)
        fx(st, "draw", seat=-1, card=c)
    _settle(st, now)


def _settle(st, now):
    n = len(st["players"])
    d = st["dealer"]
    d_total = hand_total(d)
    d_bj = len(d) == 2 and d_total == 21
    outcomes = [None] * n
    any_win = False
    for i in range(n):
        bet = int(st["bets"][i])
        if st["out"][i] or bet <= 0:
            continue
        hand = st["hands"][i]
        total = hand_total(hand)
        stt = st["status"][i]
        p_bj = (stt == "blackjack")
        if stt == "bust":
            payout = 0
            key, label = "lose", "버스트"
        elif p_bj and not d_bj:
            payout = int(round(bet * 2.5))   # 1.5배 당첨 + 원금
            key, label = "blackjack", "블랙잭!"
        elif p_bj and d_bj:
            payout = bet
            key, label = "push", "무승부"
        elif d_bj:
            payout = 0
            key, label = "lose", "패"
        elif d_total > 21:
            payout = bet * 2
            key, label = "win", "승"
        elif total > d_total:
            payout = bet * 2
            key, label = "win", "승"
        elif total == d_total:
            payout = bet
            key, label = "push", "무승부"
        else:
            payout = 0
            key, label = "lose", "패"
        st["chips"][i] = int(st["chips"][i]) + payout
        outcomes[i] = {
            "key": key,
            "label": label,
            "total": total,
            "dealer": d_total,
            "bet": bet,
            "payout": payout,
            "delta": payout - bet,
        }
        if key in ("win", "blackjack"):
            any_win = True
    st["outcome"] = outcomes
    st["hand_over"] = True
    st["step"] = "result"
    st["turn"] = None
    st["deadline"] = 0.0
    st["bot_due"] = 0.0
    st["inter_end"] = now + RESULT_SHOW
    fx(st, "settle", dealerTotal=d_total, dealerBust=bool(d_total > 21))
    log(st, f"딜러 {d_total}" + (" 버스트!" if d_total > 21 else ""))
    if any_win:
        fx(st, "win_hand")


def _advance_hand(st, now, secs, rng):
    if st.get("phase") != "playing" or not st.get("hand_over"):
        return False
    for i in range(len(st["players"])):
        if st["chips"][i] <= 0:
            st["out"][i] = True
    if len(_active_seats(st)) == 0:
        _finish_match(st, now)
        return True
    limit = _round_limit(st)
    if limit > 0 and st["hand_no"] >= limit:
        _finish_match(st, now)
        return True
    _start_hand(st, now, secs, rng)
    return True


def _finish_match(st, now):
    n = len(st["players"])
    chips = st["chips"]
    alive = [i for i in range(n) if chips[i] > 0]
    pool = alive if alive else list(range(n))
    best = max(chips[i] for i in pool)
    winners = [i for i in pool if chips[i] == best]
    ranking = sorted(range(n), key=lambda i: (-chips[i], i))
    st["winners"] = winners
    st["hand_over"] = False
    finish(st, winners[0], ranking, now)
    if len(winners) > 1:
        st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=winners[0])
    log(st, f"최종 우승: {', '.join(st['players'][i]['name'] for i in winners)} ({best}칩)")


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("hand_over"):
        return False, "이번 판이 끝났습니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    if st["out"][seat]:
        return False, "탈락했습니다"
    t = data.get("type")
    step = st.get("step")
    n = len(st["players"])
    p = st["players"][seat]
    if step == "bet":
        if t != "bet":
            return False, "먼저 베팅하세요"
        if st["betted"][seat]:
            return False, "이미 베팅했습니다"
        return _do_bet(st, seat, data.get("amount"), now, secs, rng)
    if step != "play":
        return False, "지금은 행동할 수 없습니다"
    if st["status"][seat] != "playing":
        return False, "이미 차례가 끝났습니다"
    if t not in ("hit", "stand", "double"):
        return False, "알 수 없는 동작"
    hand = st["hands"][seat]
    if t == "stand":
        st["status"][seat] = "stand"
        fx(st, "place", seat=seat)
        log(st, f"{p['name']} 스탠드 ({hand_total(hand)})")
        _begin_play(st, (seat + 1) % n, now, secs, rng)
        return True, None
    if t == "double":
        if len(hand) != 2 or st["acted"][seat]:
            return False, "더블은 첫 두 장일 때만 가능합니다"
        bet = int(st["bets"][seat])
        if int(st["chips"][seat]) < bet:
            return False, "더블할 칩이 부족합니다"
        st["chips"][seat] = int(st["chips"][seat]) - bet
        st["bets"][seat] = bet * 2
        st["doubled"][seat] = True
        st["acted"][seat] = True
        c = _draw(st, rng)
        hand.append(c)
        fx(st, "draw", seat=seat, card=c, doubled=True)
        total = hand_total(hand)
        if total > 21:
            st["status"][seat] = "bust"
            fx(st, "bust", seat=seat)
            log(st, f"{p['name']} 더블 → {c} 버스트! ({total})")
        else:
            st["status"][seat] = "stand"
            log(st, f"{p['name']} 더블 → {c} ({total}) 스탠드")
        _begin_play(st, (seat + 1) % n, now, secs, rng)
        return True, None
    # hit
    st["acted"][seat] = True
    c = _draw(st, rng)
    hand.append(c)
    fx(st, "draw", seat=seat, card=c)
    total = hand_total(hand)
    if total > 21:
        st["status"][seat] = "bust"
        fx(st, "bust", seat=seat)
        log(st, f"{p['name']} 히트 → {c} 버스트! ({total})")
        _begin_play(st, (seat + 1) % n, now, secs, rng)
    elif total == 21:
        st["status"][seat] = "stand"
        log(st, f"{p['name']} 히트 → {c} 21! 스탠드")
        _begin_play(st, (seat + 1) % n, now, secs, rng)
    else:
        log(st, f"{p['name']} 히트 → {c} ({total})")
        set_turn(st, seat, secs, now)
    return True, None


def bot_move(st, seat, now, secs, rng):
    if st.get("step") == "bet":
        unit = _unit(st)
        chips = int(st["chips"][seat])
        amt = unit
        if chips >= unit * 3 and rng.random() < 0.25:
            amt = unit * 2
        action(st, seat, {"type": "bet", "amount": min(amt, chips)}, now, secs, rng)
        return
    hand = st["hands"][seat]
    total = hand_total(hand)
    soft = is_soft(hand)
    up = card_value(st["dealer"][0]) if st["dealer"] else 10
    bet = int(st["bets"][seat])
    if len(hand) == 2 and not st["acted"][seat] and total in (10, 11) and int(st["chips"][seat]) >= bet:
        action(st, seat, {"type": "double"}, now, secs, rng)
        return
    if total >= 17 or (soft and total >= 18):
        action(st, seat, {"type": "stand"}, now, secs, rng)
        return
    if not soft and 12 <= total <= 16 and up <= 6:
        action(st, seat, {"type": "stand"}, now, secs, rng)
        return
    action(st, seat, {"type": "hit"}, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    if st.get("hand_over"):
        if now >= float(st.get("inter_end") or 0.0):
            return _advance_hand(st, now, secs, rng)
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + max(BOT_MIN_DELAY, rng.uniform(BOT_MIN_DELAY, 1.05))
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        if st.get("step") == "bet":
            _do_bet(st, t, min(_unit(st), int(st["chips"][t])), now, secs, rng)
        else:
            action(st, t, {"type": "stand"}, now, secs, rng)
        return True
    return False


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "blackjack"
    n = len(st["players"])
    # v2.0.0 — 게임이 끝나면(phase == 'over') 딜러 홀 카드까지 전부 공개한다
    revealed = bool(st.get("dealerRevealed")) or st.get("phase") == "over"
    d = st["dealer"]
    dealer_cards = []
    for idx, c in enumerate(d):
        hidden = (not revealed) and idx == 1
        dealer_cards.append({"hidden": hidden, "card": None if hidden else c})
    v["dealer"] = dealer_cards
    v["dealerRevealed"] = revealed
    v["dealerTotal"] = hand_total(d) if revealed else (card_value(d[0]) if d else 0)
    v["dealerUp"] = card_value(d[0]) if d else 0
    v["dealerHidden"] = bool(len(d) >= 2 and not revealed)
    v["step"] = st.get("step")
    v["handNo"] = int(st.get("hand_no", 0))
    v["handOver"] = bool(st.get("hand_over"))
    v["interEnd"] = float(st.get("inter_end", 0.0))
    rlim = _round_limit(st)
    v["roundLimit"] = rlim
    v["roundLabel"] = (f"{st['hand_no']}R" if rlim <= 0 else f"{st['hand_no']}/{rlim}")
    v["unit"] = _unit(st)
    v["chips"] = list(st["chips"])
    v["bets"] = list(st["bets"])
    v["outcomes"] = st.get("outcome")
    v["players"] = []
    for i, p in enumerate(st["players"]):
        v["players"].append(
            {
                "name": p["name"],
                "bot": p["bot"],
                "auto": is_auto(st, i),
                "isTurn": st.get("turn") == i,
                "chips": int(st["chips"][i]),
                "bet": int(st["bets"][i]),
                "betted": bool(st["betted"][i]),
                "out": bool(st["out"][i]),
                "cards": list(st["hands"][i]),
                "total": hand_total(st["hands"][i]) if st["hands"][i] else 0,
                "status": st["status"][i],
                "doubled": bool(st["doubled"][i]),
                "outcome": (st["outcome"][i] if st.get("outcome") else None),
            }
        )
    if seat is not None and 0 <= seat < n:
        my_turn = st["phase"] == "playing" and not st.get("hand_over") and st.get("turn") == seat
        v["mySeat"] = seat
        v["myChips"] = int(st["chips"][seat])
        v["myBet"] = int(st["bets"][seat])
        v["myOut"] = bool(st["out"][seat])
        v["canBet"] = bool(my_turn and st.get("step") == "bet" and not st["betted"][seat] and st["chips"][seat] > 0)
        v["minBet"] = int(min(_unit(st), st["chips"][seat])) if st["chips"][seat] > 0 else 0
        v["maxBet"] = int(st["chips"][seat])
        v["canHit"] = bool(my_turn and st.get("step") == "play" and st["status"][seat] == "playing")
        v["canStand"] = v["canHit"]
        v["canDouble"] = bool(v["canHit"] and len(st["hands"][seat]) == 2 and not st["acted"][seat] and int(st["chips"][seat]) >= int(st["bets"][seat]))
    else:
        v["mySeat"] = None
        v["myChips"] = 0
        v["myBet"] = 0
        v["myOut"] = False
        v["canBet"] = False
        v["minBet"] = 0
        v["maxBet"] = 0
        v["canHit"] = False
        v["canStand"] = False
        v["canDouble"] = False
    v["overLabel"] = st.get("over_label")
    v["winner"] = st.get("winner")
    v["winners"] = st.get("winners", [])
    v["deckCount"] = len(st.get("deck") or [])
    return v
