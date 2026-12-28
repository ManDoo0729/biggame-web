"""블랙잭 — 딜러(AI) vs 플레이어 1~4인, 52장, 히트/스탠드/더블다운, 에이스 1·11 자동."""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view

NAME = "블랙잭"
TAG = "딜러와 21 승부"
DESC = "21에 가깝게! 히트·스탠드·더블다운으로 딜러를 이겨라"
ICON = "blackjack"
COLOR = "#1F2937"
MIN_PLAYERS = 1
MAX_PLAYERS = 4
BASE_TIMER = 25
MINS = 2
RULES = [
    "딜러와 21을 가깝게 맞히는 게임이에요",
    "히트 · 스탠드 · 더블다운(첫 2장만)을 골라요",
    "에이스는 1 또는 11, 21을 넘으면 버스트!",
    "딜러는 16 이하에서 뽑고 17 이상에서 멈춰요",
    "딜러보다 높으면 승리, 같으면 무승부",
]

SETTINGS = [
    {"id": "soft17", "label": "딜러 소프트 17", "type": "choice", "options": [{"v": "stand", "label": "멈춤 (기본)"}, {"v": "hit", "label": "한 장 더"}], "default": "stand"},
    {"id": "double", "label": "더블다운", "type": "toggle", "default": True},
]
SUITS = ["S", "H", "D", "C"]
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]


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


def _draw(st, rng):
    if not st["deck"]:
        deck = [s + r for s in SUITS for r in RANKS]
        rng.shuffle(deck)
        st["deck"] = deck
    return st["deck"].pop()


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("blackjack", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    deck = [s + r for s in SUITS for r in RANKS]
    rng.shuffle(deck)
    st["deck"] = deck
    st["hands"] = [[] for _ in range(n)]
    st["status"] = ["playing"] * n
    st["doubled"] = [False] * n
    st["acted"] = [False] * n
    st["dealer"] = []
    st["dealerRevealed"] = False
    st["step"] = "player"
    st["outcome"] = None
    st["turn"] = 0
    for _ in range(2):
        for i in range(n):
            st["hands"][i].append(st["deck"].pop())
        st["dealer"].append(st["deck"].pop())
    for i in range(n):
        if hand_total(st["hands"][i]) == 21:
            st["status"][i] = "blackjack"
    return st


def _settle(st, now):
    d_total = hand_total(st["dealer"])
    d_blackjack = len(st["dealer"]) == 2 and d_total == 21
    d_bust = d_total > 21
    n = len(st["players"])
    winners = []
    draws = []
    losers = []
    outcomes = [None] * n
    for i in range(n):
        stt = st["status"][i]
        total = hand_total(st["hands"][i])
        if stt == "bust":
            outcomes[i] = "버스트"
            losers.append(i)
            continue
        if stt == "blackjack":
            if d_blackjack:
                outcomes[i] = "블랙잭 무승부"
                draws.append(i)
            else:
                outcomes[i] = "블랙잭 승리!"
                winners.append(i)
            continue
        if d_bust:
            outcomes[i] = f"{total} 승리!"
            winners.append(i)
        elif total > d_total:
            outcomes[i] = f"{total} 승리!"
            winners.append(i)
        elif total == d_total:
            outcomes[i] = f"{total} 무승부"
            draws.append(i)
        else:
            outcomes[i] = f"{total} 패배 (딜러 {d_total})"
            losers.append(i)
    winners.sort(key=lambda i: -hand_total(st["hands"][i]))
    draws.sort(key=lambda i: -hand_total(st["hands"][i]))
    st["outcome"] = outcomes
    st["winners"] = winners
    st["draws"] = draws
    ranking = winners + draws + losers
    if winners:
        w = winners[0]
        finish(st, w, ranking, now)
        fx(st, "win", seat=w)
        log(st, f"{st['players'][w]['name']} 승리! (딜러 {d_total})")
    else:
        finish(st, None, ranking, now)
        if draws and len(draws) == n:
            st["over_label"] = "무승부"
            log(st, f"무승부! (딜러 {d_total})")
        else:
            st["over_label"] = "딜러 승리"
            log(st, f"딜러 승리! (딜러 {d_total})")


def _dealer_play(st, now, rng):
    st["dealerRevealed"] = True
    st["step"] = "dealer"
    live = any(s in ("stand", "blackjack") for s in st["status"])
    hit_soft = (st.get("settings") or {}).get("soft17", "stand") == "hit"
    if live:
        while hand_total(st["dealer"]) < 17 or (hit_soft and is_soft(st["dealer"]) and hand_total(st["dealer"]) == 17):
            c = _draw(st, rng)
            st["dealer"].append(c)
            fx(st, "draw", seat=-1, card=c)
    _settle(st, now)


def _begin_turn(st, from_seat, now, secs, rng):
    n = len(st["players"])
    for k in range(n):
        s = (from_seat + k) % n
        if st["status"][s] == "playing":
            st["step"] = "player"
            set_turn(st, s, secs, now)
            return
    st["step"] = "dealer"
    _dealer_play(st, now, rng)


def start(state, now, secs, rng):
    _begin_turn(state, 0, now, secs, rng)


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat or st.get("step") != "player":
        return False, "당신의 차례가 아닙니다"
    if st["status"][seat] != "playing":
        return False, "이미 차례가 끝났습니다"
    t = data.get("type")
    if t not in ("hit", "stand", "double"):
        return False, "알 수 없는 동작"
    n = len(st["players"])
    p = st["players"][seat]
    hand = st["hands"][seat]
    if t == "stand":
        st["status"][seat] = "stand"
        fx(st, "place", seat=seat)
        log(st, f"{p['name']} 스탠드 ({hand_total(hand)})")
        _begin_turn(st, (seat + 1) % n, now, secs, rng)
        return True, None
    if t == "double":
        if not (st.get("settings") or {}).get("double", True):
            return False, "이 설정에서는 더블다운을 쓸 수 없습니다"
        if len(hand) != 2 or st["acted"][seat]:
            return False, "더블다운은 첫 두 장일 때만 가능합니다"
        st["doubled"][seat] = True
        st["acted"][seat] = True
        c = _draw(st, rng)
        hand.append(c)
        fx(st, "draw", seat=seat, card=c)
        total = hand_total(hand)
        if total > 21:
            st["status"][seat] = "bust"
            fx(st, "bust", seat=seat)
            log(st, f"{p['name']} 더블다운 → {c} 버스트! ({total})")
        else:
            st["status"][seat] = "stand"
            log(st, f"{p['name']} 더블다운 → {c} ({total}) 스탠드")
        _begin_turn(st, (seat + 1) % n, now, secs, rng)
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
        _begin_turn(st, (seat + 1) % n, now, secs, rng)
    elif total == 21:
        st["status"][seat] = "stand"
        log(st, f"{p['name']} 히트 → {c} 21! 스탠드")
        _begin_turn(st, (seat + 1) % n, now, secs, rng)
    else:
        log(st, f"{p['name']} 히트 → {c} ({total})")
        set_turn(st, seat, secs, now)
    return True, None


def bot_move(st, seat, now, secs, rng):
    hand = st["hands"][seat]
    total = hand_total(hand)
    soft = is_soft(hand)
    up = card_value(st["dealer"][0]) if st["dealer"] else 10
    if len(hand) == 2 and not st["acted"][seat] and total in (10, 11) and (st.get("settings") or {}).get("double", True):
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
    t = st.get("turn")
    if t is None or st.get("step") != "player":
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.7, 1.05)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        action(st, t, {"type": "stand"}, now, secs, rng)
        return True
    return False


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "blackjack"
    v["step"] = st.get("step")
    revealed = bool(st.get("dealerRevealed")) or st["phase"] == "over"
    d = st["dealer"]
    dealer_cards = []
    for idx, c in enumerate(d):
        dealer_cards.append({"hidden": bool((not revealed) and idx == 1), "card": None if ((not revealed) and idx == 1) else c})
    v["dealer"] = dealer_cards
    v["dealerRevealed"] = revealed
    v["dealerTotal"] = hand_total(d) if revealed else (card_value(d[0]) if d else 0)
    n = len(st["players"])
    v["players"] = [
        {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i and st.get("step") == "player",
            "cards": list(st["hands"][i]),
            "total": hand_total(st["hands"][i]),
            "status": st["status"][i],
            "doubled": bool(st["doubled"][i]),
            "outcome": st["outcome"][i] if st.get("outcome") else None,
        }
        for i, p in enumerate(st["players"])
    ]
    if seat is not None and 0 <= seat < n:
        my_turn = (st["phase"] == "playing" and st.get("turn") == seat and st.get("step") == "player"
                   and st["status"][seat] == "playing")
        v["canHit"] = my_turn
        v["canStand"] = my_turn
        v["canDouble"] = my_turn and len(st["hands"][seat]) == 2 and not st["acted"][seat]
        v["mySeat"] = seat
    else:
        v["canHit"] = False
        v["canStand"] = False
        v["canDouble"] = False
        v["mySeat"] = None
    if st.get("outcome"):
        v["playerTags"] = {str(i): st["outcome"][i] for i in range(n)}
    v["overLabel"] = st.get("over_label")
    v["deckCount"] = len(st["deck"])
    return v
