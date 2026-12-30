"""원카드 — 54장(4무늬 13랭크 + 조커 2), 공격/스킵/역방향/한번더/무늬변경/원카드/같은 숫자 동시 내기."""
from collections import Counter
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, seat_of, norm_settings, bot_mistake, first_seat

NAME = "원카드"
TAG = "공격 폭탄 카드전"
DESC = "2·A·조커 공격을 쌓고, 7로 무늬를 바꾸고, 같은 숫자는 한 번에! 원카드를 외쳐라"
ICON = "cards"
COLOR = "#15803D"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 25
MINS = 3
SETTINGS = [
    {"id": "handSize", "label": "시작 손패", "type": "choice", "options": [{"v": 5, "label": "5장 (빠름)"}, {"v": 7, "label": "7장 (기본)"}, {"v": 9, "label": "9장"}], "default": 7},
    {"id": "bustLimit", "label": "버스트", "type": "choice", "options": [{"v": 20, "label": "20장 이상 (기본)"}, {"v": 15, "label": "15장 이상"}, {"v": 0, "label": "없음"}], "default": 20},
    {"id": "stackSame", "label": "같은 숫자 한 번에 내기", "type": "toggle", "default": True},
]
RULES = [
    "각자 7장 · 조커는 무늬 선택 · 무늬/숫자 같으면 내요",
    "공격 위력: 2(+2) < A(+3) < ♠A·흑백조커(+5) < 컬러조커(+7)",
    "2(+2) 공격 → 2·A·♠A·흑백조커·컬러조커로 방어",
    "A(+3) 공격 → A·♠A·흑백조커·컬러조커로 방어 (2는 못 막아요)",
    "♠A·흑백조커(+5) 공격 → ♠A·흑백조커·컬러조커로 방어",
    "컬러조커(+7) 공격 → 컬러조커(+7)로만 방어 (덱에 1장)",
    "3은 공격 카드가 아니라서 막을 수 없어요",
    "방어하면 공격 수가 합산 · 못 막으면 그만큼 뽑아요",
    "7은 무늬 변경 · J는 다음 상대를 건너뛰어요",
    "K는 낸 사람이 한 번 더 · Q는 방향만 반전해요",
    "2인전 Q는 한 번 더 없음! 차례는 상대에게 가요",
    "같은 숫자 카드는 한 번에 내기 — 공격은 합산돼요",
    "1장 남으면 '원카드!' · 놓치면 상대가 잡아 +2장",
    "손을 먼저 비우면 승리 · 20장이 되면 버스트(15장 이상 설정도)!",
    "[정돈] 누를 때마다 숫자순 → 같은 숫자 → 같은 문양 순으로 롤링!",
]

SUITS = ["S", "H", "D", "C"]
SUIT_NAMES = {"S": "스페이드", "H": "하트", "D": "다이아", "C": "클럽"}
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
RANK_ORDER = {r: i for i, r in enumerate(RANKS)}
SUIT_ORDER = {s: i for i, s in enumerate(SUITS)}
JOKER_B = "JB"  # 흑백 조커 +5
JOKER_C = "JC"  # 컬러 조커 +7
BUST_LIMIT = 20   # v2.5.2 — 버스트 기준 '이상'(>=): 20장 이상 설정이면 손패가 정확히 20장이 되는 순간 즉시 버스트 패배


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def make_deck():
    d = [f"{s}{r}" for s in SUITS for r in RANKS]
    return d + [JOKER_B, JOKER_C]


def is_joker(c):
    return c in (JOKER_B, JOKER_C)


def card_rank(c):
    if is_joker(c):
        return "JOKER"
    return c[1:]


def card_suit(c):
    if is_joker(c):
        return None
    return c[0]


def is_attack(c):
    return is_joker(c) or card_rank(c) in ("2", "A")


def attack_n(c):
    if c == JOKER_C:
        return 7
    if c == JOKER_B:
        return 5
    if card_rank(c) == "A":
        return 5 if card_suit(c) == "S" else 3
    if card_rank(c) == "2":
        return 2
    return 0


def oc_sort(hand):
    def k(c):
        if is_joker(c):
            return (9, 0, c)
        return (SUIT_ORDER[card_suit(c)], RANK_ORDER[card_rank(c)], c)

    return sorted(hand, key=k)


def new_game(players, rng, settings=None):
    st = new_state("onecard", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    deck = make_deck()
    rng.shuffle(deck)
    n = len(players)
    for i in range(n):
        st["players"][i].update({"hand": [], "out": False})
    st["deck"] = deck
    hand_size = int((st.get("settings") or {}).get("handSize", 7))
    for _ in range(hand_size):
        for i in range(n):
            st["players"][i]["hand"].append(st["deck"].pop())
    first = None
    for _ in range(30):
        c = st["deck"].pop()
        if not is_joker(c):
            first = c
            break
        st["deck"].insert(0, c)
    if first is None:
        first = "S3"
    st["discard"] = [first]
    st["suit"] = card_suit(first)
    st["drawCount"] = 0
    st["dir"] = 1
    st["onecard"] = [False] * n
    st["warn"] = [0.0] * n
    st["turn"] = first_seat(rng, n)   # v2.6.0 — 선공 랜덤
    st["last_attack"] = 0
    st["last_action"] = None
    # v2.5.0 — 뽑은 카드 NEW 배지용: 좌석별 '이번에 새로 받은 카드' 목록
    st["new"] = [[] for _ in range(n)]
    st["bust_order"] = []
    # v2.5.0 — 손패는 받은 순서 그대로(정돈 버튼으로 문양·숫자 순 정렬). 초기 손패도 섞인 순서 유지
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _draw_cards(st, i, k, rng):
    got = []
    hand = st["players"][i]["hand"]
    for _ in range(k):
        if not st["deck"]:
            if len(st["discard"]) > 1:
                rest = st["discard"][:-1]
                st["discard"] = [st["discard"][-1]]
                rng.shuffle(rest)
                st["deck"] = rest
            else:
                break
        hand.append(st["deck"].pop())
        got.append(hand[-1])
    # v2.5.0 — 받은 순서 유지(정돈 버튼으로 숫자순·같은 숫자·문양순 3단계 롤링 정렬) + 이번에 뽑은 카드 기록
    if not isinstance(st.get("new"), list) or len(st["new"]) != len(st["players"]):
        st["new"] = [[] for _ in range(len(st["players"]))]
    st["new"][i] = list(got)
    if len(hand) != 1:
        st["onecard"][i] = False
        st["warn"][i] = 0.0
    return got


def _dry(st):
    """더미도 버림더미(맨 위 카드 제외)도 남지 않아 더 이상 뽑을 카드가 없는 상태."""
    return (not st["deck"]) and len(st["discard"]) <= 1


def _finish_dry(st, now):
    """더미 소진 — 남은 손패가 가장 적은 사람이 승리한다 (무한 순환 방지)."""
    n = len(st["players"])
    alive = [i for i in range(n) if not st["players"][i]["out"]] or list(range(n))
    order = sorted(alive, key=lambda i: (len(st["players"][i]["hand"]), i))
    best = len(st["players"][order[0]]["hand"])
    winners = [i for i in order if len(st["players"][i]["hand"]) == best]
    ranking = order + [i for i in range(n) if i not in order]
    st["winners"] = winners
    finish(st, winners[0], ranking, now)
    if len(winners) > 1:
        st["over_label"] = "무승부 — 남은 카드가 가장 적은 " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=winners[0])
    log(st, f"더미 소진 — 남은 카드가 가장 적은 {st['players'][winners[0]]['name']} 승리!")


def can_play(st, seat, card):
    if st.get("drawCount", 0) > 0:
        # 같은 등급 이상의 공격 카드로만 누적 방어할 수 있다 (2 < A < ♠A·흑백조커 < 컬러조커)
        return is_attack(card) and attack_n(card) >= int(st.get("last_attack", 0))
    if is_joker(card):
        return True
    if st.get("suit") is None:
        return True
    top = st["discard"][-1]
    if card_suit(card) == st.get("suit"):
        return True
    if not is_joker(top) and card_rank(card) == card_rank(top):
        return True
    return False


def can_play_many(st, seat, cards):
    """첫 카드가 합법이고, 나머지는 첫 카드와 같은 숫자(랭크)일 때만 동시 제출 허용.
    조커는 단독 제출만 가능."""
    if not cards:
        return False
    if len(cards) > 1 and not (st.get("settings") or {}).get("stackSame", True):
        return False
    if not can_play(st, seat, cards[0]):
        return False
    if len(cards) == 1:
        return True
    rank0 = card_rank(cards[0])
    if rank0 == "JOKER":
        return False
    for c in cards[1:]:
        if is_joker(c) or card_rank(c) != rank0:
            return False
        # v2.5.0 — 공격 누적을 받는 중에는 함께 내는 모든 카드가 같은 급 이상 공격이어야 한다
        if st.get("drawCount", 0) > 0 and not (is_attack(c) and attack_n(c) >= int(st.get("last_attack", 0))):
            return False
    return True


def _normalize_cards(data, hand):
    raw = data.get("cards")
    if raw is None:
        raw = data.get("card")
        if raw is None:
            return None, "낼 카드를 선택하세요"
        raw = [raw]
    if not isinstance(raw, list) or not raw:
        return None, "낼 카드를 선택하세요"
    if len(raw) > 4:
        return None, "한 번에 4장까지만 낼 수 있습니다"
    cards = []
    for c in raw:
        if not isinstance(c, str) or c not in hand:
            return None, "손에 없는 카드입니다"
        if c in cards:
            return None, "같은 카드를 두 번 낼 수 없습니다"
        cards.append(c)
    return cards, None


def _advance(st, seat, now, secs, rng, steps=1):
    n = len(st["players"])
    t = seat
    moved = 0
    guard = 0
    while moved < steps and guard < n * steps + n:
        guard += 1
        t = (t + st.get("dir", 1)) % n
        if not st["players"][t]["out"]:
            moved += 1
    set_turn(st, t, secs, now)


def _check_bust(st, seat, now):
    p = st["players"][seat]
    limit = int((st.get("settings") or {}).get("bustLimit", BUST_LIMIT))
    if limit > 0 and not p["out"] and len(p["hand"]) >= limit:
        p["out"] = True
        st.setdefault("bust_order", []).append(seat)
        fx(st, "bust", seat=seat)
        log(st, f"{p['name']} 카드 {limit}장 이상 — 버스트!")
    alive = [i for i, q in enumerate(st["players"]) if not q["out"]]
    if len(alive) <= 1:
        w = alive[0] if alive else seat
        bo = st.get("bust_order") or []
        order = [w] + list(reversed([x for x in bo if x != w])) + [i for i in range(len(st["players"])) if i != w and i not in bo]
        seen = set()
        ranking = [x for x in order if not (x in seen or seen.add(x))]
        st["winners"] = [w]
        if limit > 0:
            st["over_label"] = f"버스트! {limit}장 이상 탈락 💥"
        finish(st, w, ranking, now)
        fx(st, "win", seat=w)
        log(st, f"{st['players'][w]['name']} 최후의 생존자! 승리!")
        return True
    return False


def _play(st, seat, cards, suit_choice, now, secs, rng):
    p = st["players"][seat]
    r = card_rank(cards[0])
    last = cards[-1]
    for c in cards:
        p["hand"].remove(c)
    st["discard"].extend(cards)
    st["onecard"][seat] = False
    st["warn"][seat] = 0.0
    # v2.5.0 — 내가 카드를 냈으면 이번에 뽑아 NEW 가 붙어 있던 표시는 모두 해제
    if isinstance(st.get("new"), list) and seat < len(st["new"]):
        st["new"][seat] = []

    total_atk = 0
    if r in ("2", "A"):
        total_atk = sum(attack_n(c) for c in cards)
        st["drawCount"] = st.get("drawCount", 0) + total_atk
        st["suit"] = card_suit(last)
        # 같은 숫자 공격 카드를 함께 내면 공격은 합산하고, 방어 기준은 가장 강한 카드다
        st["last_attack"] = max(attack_n(c) for c in cards)
    elif r == "JOKER":
        total_atk = attack_n(last)
        st["drawCount"] = st.get("drawCount", 0) + total_atk
        # v1.9.6 — 조커도 7처럼 문양을 정한다: 선택한 문양이 다음 턴 기준(공격 +5/+7과 동시 적용)
        st["suit"] = suit_choice if suit_choice in SUITS else _best_suit(p["hand"])
        st["last_attack"] = total_atk
    elif r == "7":
        st["suit"] = suit_choice if suit_choice in SUITS else card_suit(last)
        st["last_attack"] = 0
    elif r == "Q":
        st["suit"] = card_suit(last)
        st["dir"] = -int(st.get("dir", 1))
        st["last_attack"] = 0
    else:
        st["suit"] = card_suit(last)
        st["last_attack"] = 0

    fx(st, "play", seat=seat, card=last, cards=list(cards), count=len(cards),
       drawCount=st["drawCount"], suit=st["suit"], attack=total_atk, joker=r == "JOKER")
    # v2.5.0 — 바닥 맨 위 카드의 스킬 이름 배지용: 마지막으로 낸 카드 묶음 (뽑기 후에도 유지)
    st["top_play"] = {"seat": seat, "card": last, "cards": list(cards), "attack": st.get("drawCount", 0), "suit": st.get("suit")}
    alive_n = sum(1 for q in st["players"] if not q["out"])
    act = {
        "seat": seat,
        "type": "play",
        "card": last,
        "cards": list(cards),
        "count": len(cards),
        "attack": st.get("drawCount", 0),
        "suit": st.get("suit"),
        "skip": r == "J",
        # v1.9.2 — K는 낸 사람 한 번 더. J는 다음 상대 건너뛰기(2인전이면 상대를 건너뛰어 내가 한 번 더).
        # Q는 방향 반전만! 2인전에서도 한 번 더 없이 상대에게 차례가 간다.
        "extra": (r == "K") or (r == "J" and alive_n <= 2),
        "reverse": r == "Q",
        "seven": r == "7",
        "joker": r == "JOKER",
        "seq": st.get("seq", 0),
    }
    label = " + ".join(cards)
    if len(p["hand"]) == 0:
        st["last_action"] = act
        st["winners"] = [seat]
        finish(st, seat, [seat] + [i for i in range(len(st["players"])) if i != seat], now)
        fx(st, "win", seat=seat)
        if len(cards) > 1:
            log(st, f"{p['name']} {label} ({len(cards)}장) 동시 제출! 마지막 카드! 승리!")
        else:
            log(st, f"{p['name']} 마지막 카드! 승리!")
        return
    if len(p["hand"]) == 1:
        st["warn"][seat] = now
        log(st, f"{p['name']} 카드 1장! '원카드!'를 외쳐라")
    else:
        extra = f" (+{st['drawCount']} 공격!)" if is_attack(last) and st["drawCount"] > 0 else ""
        if len(cards) > 1:
            log(st, f"{p['name']} {label} ({len(cards)}장) 동시 제출!{extra}")
        else:
            log(st, f"{p['name']} 카드 냄{extra}")
    if r == "K":
        st["last_action"] = act
        set_turn(st, seat, secs, now)
        return
    # v1.9.2 — J는 바로 다음 상대 건너뛰기 (2인전이면 상대를 건너뛰어 내가 한 번 더).
    # Q는 방향 반전만 — 2인전에서도 한 번 더 없이 차례가 상대에게 정상 이동한다.
    steps = 2 if r == "J" else 1
    st["last_action"] = act
    _advance(st, seat, now, secs, rng, steps=steps)


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    p = st["players"][seat]
    if p["out"]:
        return False, "탈락했습니다"
    t = data.get("type")
    if t == "play":
        if st.get("turn") != seat:
            return False, "당신의 차례가 아닙니다"
        cards, err = _normalize_cards(data, p["hand"])
        if err:
            return False, err
        if not can_play_many(st, seat, cards):
            if len(cards) > 1 and not (st.get("settings") or {}).get("stackSame", True):
                return False, "이 설정에서는 카드를 한 장씩만 낼 수 있습니다"
            if len(cards) > 1 and card_rank(cards[0]) == "JOKER":
                return False, "조커는 한 장씩만 낼 수 있습니다"
            if len(cards) > 1 and any(is_joker(c) or card_rank(c) != card_rank(cards[0]) for c in cards[1:]):
                return False, "함께 내는 카드는 첫 카드와 같은 숫자여야 합니다"
            return False, "낼 수 없는 카드입니다"
        suit_choice = data.get("suit")
        if card_rank(cards[0]) == "7" and suit_choice not in SUITS:
            return False, "7을 낼 때는 바꿀 무늬를 선택하세요"
        if card_rank(cards[0]) == "JOKER" and suit_choice not in SUITS:
            return False, "조커를 낼 때는 바꿀 무늬를 선택하세요"
        _play(st, seat, cards, suit_choice, now, secs, rng)
        return True, None
    if t == "draw":
        if st.get("turn") != seat:
            return False, "당신의 차례가 아닙니다"
        k = st.get("drawCount", 0)
        if k > 0:
            st["drawCount"] = 0
            st["last_attack"] = 0
            got = _draw_cards(st, seat, k, rng)
            fx(st, "draw", seat=seat, n=len(got), attack=True)
            log(st, f"{p['name']} 공격 {len(got)}장 받음")
        else:
            got = _draw_cards(st, seat, 1, rng)
            fx(st, "draw", seat=seat, n=len(got), attack=False)
            log(st, f"{p['name']} 카드 1장 뽑음")
        st["last_action"] = {"seat": seat, "type": "draw", "n": len(got), "attack": k > 0, "seq": st.get("seq", 0)}
        if _check_bust(st, seat, now):
            return True, None
        if len(got) < (k if k > 0 else 1) and _dry(st):
            _finish_dry(st, now)
            return True, None
        _advance(st, seat, now, secs, rng, steps=1)
        return True, None
    if t == "onecard":
        if len(p["hand"]) != 1:
            return False, "손에 카드가 1장일 때만 외칠 수 있습니다"
        if st["onecard"][seat]:
            return False, "이미 외쳤습니다"
        st["onecard"][seat] = True
        st["warn"][seat] = 0.0
        fx(st, "onecard", seat=seat)
        st["last_action"] = {"seat": seat, "type": "onecard", "seq": st.get("seq", 0)}
        log(st, f"{p['name']}: 원카드!")
        return True, None
    if t == "catch":
        try:
            target = int(data.get("seat"))
        except Exception:
            return False, "대상 오류"
        if target == seat or not (0 <= target < len(st["players"])):
            return False, "대상 오류"
        q = st["players"][target]
        if q["out"] or len(q["hand"]) != 1 or st["onecard"][target]:
            return False, "잡을 수 없습니다"
        got = _draw_cards(st, target, 2, rng)
        fx(st, "catch", seat=target, by=seat)
        st["last_action"] = {"seat": seat, "type": "catch", "target": target, "n": len(got), "seq": st.get("seq", 0)}
        log(st, f"{p['name']}가 {q['name']}의 원카드 누락을 잡았다! +{len(got)}장")
        if _check_bust(st, target, now):
            return True, None
        # v1.9.2 — 잡혀서 카드 2장을 받았으면 차례는 그대로 둔다 (1장 남은 사람이 자기 차례였다면
        # 카드 3장을 든 채로 자기 차례를 계속 진행한다)
        return True, None
    return False, "알 수 없는 동작"


def _best_suit(hand):
    """손패에서 가장 많은 문양 — 같으면 스페이드>하트>다이아>클럽 순으로 고른다."""
    cnt = Counter(card_suit(x) for x in hand if card_suit(x))
    if not cnt:
        return "S"
    return sorted(cnt.items(), key=lambda kv: (-kv[1], SUIT_ORDER[kv[0]]))[0][0]


def _cards_payload(cards, hand):
    payload = {"type": "play", "cards": list(cards)}
    if card_rank(cards[0]) in ("7", "JOKER"):
        # v1.9.6 — AI 는 7·조커를 낼 때 자기 손패에서 가장 많은 문양을 자동 선택한다
        rest = [x for x in hand if x not in cards]
        payload["suit"] = _best_suit(rest)
    return payload


def _play_payload(card, hand):
    return _cards_payload([card], hand)


def _group_with(hand, card, allow_multi=True, min_atk=0):
    """같은 숫자 카드를 함께 묶어 낸다 (조커는 단독, 이미 합법인 card 가 첫 카드).
    min_atk > 0 이면 공격 누적 방어 중 — 그 급 이상 공격만 함께 낸다."""
    r = card_rank(card)
    if r == "JOKER" or not allow_multi:
        return [card]
    same = [c for c in hand if card_rank(c) == r and not is_joker(c)
            and (min_atk <= 0 or (is_attack(c) and attack_n(c) >= min_atk))]
    if len(same) <= 1:
        return [card]
    others = [c for c in same if c != card]
    if r in ("2", "A"):
        # 공격 카드는 마지막(맨 위) 카드가 가장 세도록 정렬
        others.sort(key=lambda c: attack_n(c))
    return [card] + others


def bot_move(st, seat, now, secs, rng):
    p = st["players"][seat]
    hand = p["hand"]
    allow_multi = bool((st.get("settings") or {}).get("stackSame", True))
    opp_min = min(
        [len(q["hand"]) for j, q in enumerate(st["players"]) if j != seat and not q["out"]] or [99]
    )
    if st.get("drawCount", 0) > 0:
        need = int(st.get("last_attack", 0))
        att = [c for c in hand if is_attack(c) and attack_n(c) >= need]
        if att:
            if opp_min <= 2:
                att.sort(key=lambda c: -attack_n(c))
            else:
                att.sort(key=lambda c: attack_n(c))
            cards = _group_with(hand, att[0], allow_multi, need)
            ok, _ = action(st, seat, _cards_payload(cards, hand), now, secs, rng)
            if not ok:  # v2.5.0 — 만에 하나 거부되면 무한 대기 없이 뽑기로 넘어간다
                action(st, seat, {"type": "draw"}, now, secs, rng)
            return
        action(st, seat, {"type": "draw"}, now, secs, rng)
        return
    legal = [c for c in hand if can_play(st, seat, c)]
    if not legal:
        action(st, seat, {"type": "draw"}, now, secs, rng)
        return

    def score(c):
        r = card_rank(c)
        s = rng.uniform(0, 0.25)
        if is_attack(c):
            s += (3.0 + attack_n(c) * 0.35) if opp_min <= 2 else 0.5
        if r == "K":
            s += 2.2
        if r == "J" and opp_min <= 2:
            s += 2.0
        if r == "Q":
            s += 0.3
        if r == "7":
            s += 0.15
        if len(hand) <= 2:
            s += 1.2
        return s

    legal.sort(key=lambda c: -score(c))
    card = legal[0]
    cards = _group_with(hand, card, allow_multi)
    if bot_mistake(st, rng, 0.08) and len(hand) > 2 and not is_attack(card):
        # 쉬움 난이도 실수: 가끔 카드를 뽑고 넘김
        action(st, seat, {"type": "draw"}, now, secs, rng)
        return
    ok, err2 = action(st, seat, _cards_payload(cards, hand), now, secs, rng)
    if not ok:  # v2.5.0 — 규칙상 거부된 선택이면 뽑기로 넘어가 턴이 멈추지 않게
        action(st, seat, {"type": "draw"}, now, secs, rng)
        return
    if len(p["hand"]) == 1 and not st["onecard"][seat]:
        st["onecard"][seat] = True
        st["warn"][seat] = 0.0
        fx(st, "onecard", seat=seat)
        log(st, f"{p['name']}: 원카드!")


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    changed = False
    n = len(st["players"])
    # bots declare their own onecard shortly after; bots catch humans who forgot
    for i, p in enumerate(st["players"]):
        if p["out"]:
            continue
        if len(p["hand"]) == 1 and not st["onecard"][i]:
            if not st["warn"][i]:
                st["warn"][i] = now
                changed = True
                continue
            age = now - st["warn"][i]
            if is_auto(st, i):
                if age >= 0.9:
                    st["onecard"][i] = True
                    st["warn"][i] = 0.0
                    fx(st, "onecard", seat=i)
                    log(st, f"{p['name']}: 원카드!")
                    changed = True
            elif age >= 3.4:
                catcher = None
                for j in range(n):
                    if j != i and is_auto(st, j) and not st["players"][j]["out"]:
                        catcher = j
                        break
                if catcher is not None:
                    ok, _ = action(st, catcher, {"type": "catch", "seat": i}, now, secs, rng)
                    if ok:
                        changed = True
                        if st["phase"] != "playing":
                            return True
    if st["phase"] != "playing":
        return changed
    t = st.get("turn")
    if t is None:
        return changed
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.6, 1.05)
            changed = True
        elif now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            changed = True
    elif st.get("deadline") and now >= st["deadline"]:
        k = st.get("drawCount", 0)
        if k > 0:
            st["drawCount"] = 0
            st["last_attack"] = 0
            got = _draw_cards(st, t, k, rng)
            log(st, f"{st['players'][t]['name']} 시간 초과 — 공격 {len(got)}장 받음")
        else:
            got = _draw_cards(st, t, 1, rng)
            log(st, f"{st['players'][t]['name']} 시간 초과 — 카드 1장 뽑음")
        fx(st, "draw", seat=t, n=len(got), attack=(k > 0))
        st["last_action"] = {"seat": t, "type": "draw", "n": len(got), "attack": k > 0, "timeout": True, "seq": st.get("seq", 0)}
        if not _check_bust(st, t, now):
            if len(got) < (k if k > 0 else 1) and _dry(st):
                _finish_dry(st, now)
            else:
                _advance(st, t, now, secs, rng, steps=1)
        changed = True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "onecard"
    v["top"] = st["discard"][-1]
    v["suit"] = st.get("suit")
    v["drawCount"] = st.get("drawCount", 0)
    v["lastAttack"] = int(st.get("last_attack", 0))
    v["lastAction"] = st.get("last_action")
    v["dir"] = st.get("dir", 1)
    v["deckCount"] = len(st["deck"])
    v["topPlay"] = st.get("top_play")
    v["bustLimit"] = int((st.get("settings") or {}).get("bustLimit", BUST_LIMIT))
    v["yourSeat"] = seat
    # v2.0.0 — 게임 종료(phase == 'over') 시 모든 플레이어의 남은 손패를 공개한다
    over = st.get("phase") == "over"
    v["players"] = []
    for i, p in enumerate(st["players"]):
        pv = {
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "out": p["out"],
            "count": len(p["hand"]),
            "onecard": bool(st["onecard"][i]),
            "isTurn": st.get("turn") == i,
        }
        if over:
            pv["hand"] = list(p["hand"])
            pv["handRevealed"] = True
        v["players"].append(pv)
    if seat is not None and 0 <= seat < len(st["players"]):
        v["hand"] = list(st["players"][seat]["hand"])
        v["myOne"] = bool(st["onecard"][seat])
        nc = st.get("new") or []
        v["new"] = list(nc[seat]) if seat < len(nc) else []
    else:
        v["hand"] = []
        v["myOne"] = False
        v["new"] = []
    return v
