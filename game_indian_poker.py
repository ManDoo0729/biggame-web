"""인디언 포커 — 상대 카드만 보고 베팅하는 심리전 카드 게임 (2~4인, AI 지원).

각자 1장의 카드를 받되 자기 카드는 보이지 않는다. 앞사람 카드를 보며
폴드 / 콜 / 레이즈 / 올인으로 칩을 걸고, 생존자 모두의 베팅이 같아졌을 때만 쇼다운으로
가장 높은 카드가 판돈을 가져간다. 정해진 판 수(또는 한 명만 남을 때까지)를 치러 칩이 가장 많은 사람이 승리.

v2.3.0 — 간편 설정 3가지:
  · deckMode   : 숫자만(1~10 두 세트 20장) / 숫자+영어(A~K 52장) / 모든 카드(조커 2장 포함 54장)
  · aceMode    : A 가장 낮음(랭크 1 · 카드 표기 '1') / A 가장 높음(랭크 14 · 카드 표기 'A')
  · betCurrency: 골드(기존) / 칩(실물 카지노 칩 — 프론트 연출·표기)
"""
import random
from collections import Counter
from game_common import (
    new_state, fx, log, is_auto, set_turn, finish, base_view,
    norm_settings, bot_skill, bot_delay, bot_mistake, first_seat,
)

NAME = "인디언 포커"
TAG = "내 카드만 가린 심리전"
DESC = "상대 카드만 보이며 칩을 걸고 폴드·콜·레이즈로 심리전! 가장 높은 카드가 판돈을 가져간다"
ICON = "indian_poker"
COLOR = "#D9772B"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 25
MINS = 4

# ---- 카드 덱: A, 2~10, J, Q, K × 4무늬 = 52장 (+ 설정 시 조커 2장) ----
SUITS = ["S", "H", "D", "C"]
RANK_ORDER = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
ACE_HIGH = True        # 레거시 상수(기본 A 최고) — 새 설정은 aceMode("low" / "high")
JOKER_DEFAULT = False  # 조커 포함 기본 OFF (모든 카드 = deckMode "all")
JOKER_CARDS = ["S★", "H★"]
_RANK_VALS = {r: i + 2 for i, r in enumerate(["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"])}
_RANK_VALS["A"] = 14
MAX_RANK = 14
JOKER_RANK = 15   # 조커는 어떤 카드보다도 세다(랭크 15 · 조커끼리 동점이면 판돈을 나눈다)

# v2.3.0 — 카드 구성 3종 · A 크기 2종 · 베팅 화폐 2종
DECK_NUMBERS = "numbers"   # 숫자만 1~10 두 세트(20장) — 에이스 자리는 A 크기 설정에 따라 '1' 또는 'A'
DECK_LETTERS = "letters"   # A, 2~10, J, Q, K × 4무늬 (52장)
DECK_ALL = "all"           # 숫자+영어 + 조커 2장 (54장)
DECK_MODES = (DECK_NUMBERS, DECK_LETTERS, DECK_ALL)
NUMBER_RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10"]
NUMBER_SUITS = ["S", "H"]
ACE_MODE_LOW = "low"       # A 가장 낮음 — 랭크 1 · 카드 표기 '1'
ACE_MODE_HIGH = "high"     # A 가장 높음 — 랭크 14 · 카드 표기 'A'
ACE_MODES = (ACE_MODE_LOW, ACE_MODE_HIGH)
BET_GOLD = "gold"
BET_CHIP = "chip"
BET_CURRENCIES = (BET_GOLD, BET_CHIP)

RULES = [
    "각자 카드 1장 — 내 카드만 가려요",
    "카드: 숫자만(1~10)·숫자+영어·조커 2장",
    "A 크기: 낮음(1) 또는 높음(A) 선택",
    "A·K·Q·J 순 · 조커가 가장 세요 (무늬 무관)",
    "폴드·체크·콜·레이즈로 골드/칩 베팅해요",
    "베팅 같아지면 3·5·10초 뒤 공개 · 추가 베팅 가능",
    "폴드하면 건 칩만 잃어요 (추가 벌칙 없음)",
    "높은 카드 독식 · 끝까지 남거나 칩 최다 우승!",
]
SETTINGS = [
    # v2.3.0 — 간편 설정 3가지 (대기방 상단에 바로 · group: core)
    {"id": "deckMode", "label": "카드 구성", "type": "choice", "group": "core",
     "options": [{"v": DECK_NUMBERS, "label": "숫자만 (1~10)"}, {"v": DECK_LETTERS, "label": "숫자+영어 (A~K)"}, {"v": DECK_ALL, "label": "모든 카드 (조커 2장)"}],
     "default": DECK_LETTERS},
    {"id": "aceMode", "label": "A 크기", "type": "choice", "group": "core",
     "options": [{"v": ACE_MODE_LOW, "label": "가장 낮음 (1)"}, {"v": ACE_MODE_HIGH, "label": "가장 높음 (A)"}],
     "default": ACE_MODE_HIGH},
    {"id": "betCurrency", "label": "베팅 화폐", "type": "choice", "group": "core",
     "options": [{"v": BET_GOLD, "label": "골드"}, {"v": BET_CHIP, "label": "칩"}],
     "default": BET_GOLD},
    # ↓ 접이식 '더보기 (고급 설정)' (group: more)
    # v1.9.6 — 기본은 '1등 빼고 다 탈락할 때까지'(survival) · 5판/7판은 그 판 수 뒤 칩 최다 승리
    {"id": "rounds", "label": "게임 길이", "type": "choice", "group": "more", "options": [{"v": "survival", "label": "끝까지 (기본)"}, {"v": 5, "label": "5판"}, {"v": 7, "label": "7판"}], "default": "survival"},
    {"id": "ante", "label": "기본 칩(앤티)", "type": "choice", "group": "more", "options": [{"v": 5, "label": "5칩"}, {"v": 10, "label": "10칩 (기본)"}, {"v": 20, "label": "20칩"}], "default": 10},
    {"id": "startChips", "label": "시작 칩", "type": "choice", "group": "more", "options": [{"v": 100, "label": "100칩"}, {"v": 200, "label": "200칩 (기본)"}, {"v": 300, "label": "300칩"}], "default": 200},
    {"id": "joker", "label": "조커 포함", "type": "toggle", "group": "more", "default": JOKER_DEFAULT},
    # v1.9.6 — 카드 공개 전 대기 기본 10초 (3 / 5 / 10)
    {"id": "revealSecs", "label": "카드 공개 대기 시간", "type": "choice", "group": "more", "options": [{"v": 3, "label": "3초"}, {"v": 5, "label": "5초"}, {"v": 10, "label": "10초 (기본)"}], "default": 10},
    {"id": "resultTime", "label": "결과 확인 시간", "type": "choice", "group": "more", "options": [{"v": 5, "label": "5초"}, {"v": 3, "label": "3초 (기본)"}, {"v": 0, "label": "수동 (다음 판 버튼)"}], "default": 3},
]
MAX_RAISES = 4
SHOW_DELAY = 0.9      # 마지막 베팅 → 쇼다운/판돈 정산까지의 호흡(초)
BOT_MIN_DELAY = 0.9   # AI 행동 하나당 최소 읽기 시간(초)
RESULT_DEFAULT = 3    # 결과 확인 시간 기본(초) — 0 이면 수동(다음 판 버튼)
REVEAL_DEFAULT = 10   # v1.9.6 — 카드 공개 대기 시간 기본(초) 10 (3 / 5 / 10)
# v1.8.2 — 공개 카운트다운 중 '추가 베팅'으로 베팅 재개 (사람 + AI 모두 가능)
AI_REOPEN_MAX = 2      # 한 판(핸드)당 AI 가 추가 베팅으로 재개하는 최대 횟수
AI_REOPEN_BASE = 0.22  # AI 추가 베팅 기본 확률 (~20~25%, 상대 이마 카드가 약할수록↑)
AI_REOPEN_MIN_AT = 1.5 # 카운트다운 진입 후 AI 가 고민을 시작하는 시각(초)
AI_REOPEN_MAX_AT = 3.5 # 카운트다운 진입 후 AI 가 고민을 마치는 시각(초)


def valid_count(n):
    return 2 <= n <= 4


def _record_act(st, seat, kind, put=0, inc=0, bet=0):
    """좌석별 마지막 행동 + 이번 판 행동 순서를 기록한다 (프론트 말풍선·피드용)."""
    ent = {"seat": seat, "kind": kind, "put": int(put), "inc": int(inc), "bet": int(bet), "hand": st["hand_no"]}
    st["acts"][seat] = ent
    st.setdefault("act_log", []).append(ent)
    if len(st["act_log"]) > 8:
        st["act_log"] = st["act_log"][-8:]
    return ent


def _rank(card, ace_mode=ACE_MODE_HIGH):
    if not card:
        return 0
    r = card[1:]
    if r == "★":
        return JOKER_RANK
    if r == "A":
        return 1 if ace_mode == ACE_MODE_LOW else 14
    return _RANK_VALS.get(r, 0)


def _rank_label(card, ace_mode=ACE_MODE_HIGH):
    """카드 앞면에 찍히는 글자 — A 크기 설정이 낮음이면 A 자리를 '1'로 표기."""
    if not card:
        return "?"
    r = card[1:]
    if r == "A" and ace_mode == ACE_MODE_LOW:
        return "1"
    return r


def _card_label(c, ace_mode=ACE_MODE_HIGH):
    if not c:
        return "?"
    suit = {"S": "♠", "H": "♥", "D": "♦", "C": "♣"}.get(c[0], "?")
    return suit + _rank_label(c, ace_mode)


def _cfg(st):
    return st.get("settings") or {}


def _deck_mode(st):
    v = _cfg(st).get("deckMode", DECK_LETTERS)
    return v if v in DECK_MODES else DECK_LETTERS


def _ace_mode(st):
    v = _cfg(st).get("aceMode", ACE_MODE_HIGH)
    return v if v in ACE_MODES else ACE_MODE_HIGH


def _bet_currency(st):
    v = _cfg(st).get("betCurrency", BET_GOLD)
    return v if v in BET_CURRENCIES else BET_GOLD


def _joker_on(st):
    return _deck_mode(st) == DECK_ALL


def _top_rank(st):
    """이 판에서 가장 강한 카드의 랭크 (AI 승률 추정용)."""
    if _joker_on(st):
        return JOKER_RANK
    am = _ace_mode(st)
    if _deck_mode(st) == DECK_NUMBERS:
        return 14 if am == ACE_MODE_HIGH else 10
    return 14 if am == ACE_MODE_HIGH else 13


def _deck_size(deck_mode):
    if deck_mode == DECK_NUMBERS:
        return len(NUMBER_SUITS) * len(NUMBER_RANKS)   # 20장 (두 세트)
    if deck_mode == DECK_ALL:
        return 54
    return 52


def _result_secs(st):
    try:
        v = int(_cfg(st).get("resultTime", RESULT_DEFAULT))
    except Exception:
        v = RESULT_DEFAULT
    return v if v in (0, 3, 5) else RESULT_DEFAULT


def _reveal_secs(st):
    """쇼다운 전 카드 공개 대기 시간(초) — 3 / 5 / 10(기본)."""
    try:
        v = int(_cfg(st).get("revealSecs", REVEAL_DEFAULT))
    except Exception:
        v = REVEAL_DEFAULT
    return v if v in (3, 5, 10) else REVEAL_DEFAULT


# ---------------- v1.9.6: 올인 기준 통일 (2·3·4인 활성 플레이어 기준) ----------------
# 살아있는(폴드하지 않고 칩 > 0) 참여 플레이어 중 가장 적게 가진 사람의 '총 스택(남은 칩 + 이번 판에 건 베팅)'을
# 올인 상한으로 삼는다. 예) 2인전 나 100 / 상대 30 → 내 [올인] 은 총 30 베팅(남은 70 은 내 칩에 안전하게 남음).
# 칩이 0 이 된 올인 플레이어는 이 기준에서 빠지므로, 남은 사람끼리 사이드 팟이 생길 수 있다.

def _stack_total(st, i):
    return int(st["chips"][i]) + int(st["bets"][i])


def _live_contestants(st):
    """폴드·탈락하지 않았고 아직 칩이 남아 있는(칩 > 0) 플레이어."""
    n = len(st["players"])
    return [i for i in range(n) if not st["out"][i] and not st["folded"][i] and int(st["chips"][i]) > 0]


def _cap_total(st, seat):
    """이 좌석의 올인 상한(이번 판 최대 총 베팅액) — 나와 다른 활성 플레이어들의 총 스택 중 최솟값."""
    if seat is None or seat < 0 or seat >= len(st["players"]):
        return 0
    mine = _stack_total(st, seat)
    others = [_stack_total(st, i) for i in _live_contestants(st) if i != seat]
    if not others:
        return mine
    return min(mine, min(others))


def _max_add(st, seat):
    """이번 행동에서 더 넣을 수 있는 최대 칩 = 올인 상한 − 이미 건 베팅 (남은 칩 이내)."""
    if seat is None or seat < 0 or seat >= len(st["players"]):
        return 0
    cap = _cap_total(st, seat)
    room = cap - int(st["bets"][seat])
    return max(0, min(int(st["chips"][seat]), room))


def _round_limit(st):
    """5/7판이면 그 판 수, 끝까지(survival)면 0."""
    rmode = _cfg(st).get("rounds", "survival")
    if isinstance(rmode, bool):
        return 0
    try:
        n = int(rmode)
    except Exception:
        n = 0
    return n if n > 0 else 0


def _make_deck(rng, with_joker=False, deck_mode=None, ace_mode=None):
    """덱 구성.
    · deck_mode=None (레거시): A~K 4무늬 52장 + with_joker 면 조커 2장
    · numbers: 숫자만 1~10 두 세트(♠·♥) 20장 — 에이스 자리는 aceMode 에 따라 '1'/'A' 로 표시
    · letters: A~K 4무늬 52장 · all: 52장 + 조커 2장 = 54장
    카드 id 는 aceMode 와 무관하게 'SA' 로 두고, 표기·랭크만 aceMode 로 바꾼다."""
    if deck_mode == DECK_NUMBERS:
        d = [f"{s}{r}" for s in NUMBER_SUITS for r in NUMBER_RANKS]
    else:
        d = [f"{s}{r}" for s in SUITS for r in RANK_ORDER]
        if deck_mode == DECK_ALL or (deck_mode is None and with_joker):
            d = d + list(JOKER_CARDS)
    rng.shuffle(d)
    return d


def _sync_legacy_joker(settings, raw=None):
    """v2.3.0 — 옛 'joker' 토글과 새 deckMode 를 한 방향으로 맞춘다.
    · deckMode 가 있으면 그 값이 기준 (joker = deckMode=='all')
    · 옛 요청({"joker": True})만 있으면 deckMode='all' 로 승격"""
    raw = raw if isinstance(raw, dict) else {}
    if "deckMode" in raw:
        settings["joker"] = (settings.get("deckMode") == DECK_ALL)
    elif raw.get("joker") is True:
        settings["deckMode"] = DECK_ALL
        settings["joker"] = True
    else:
        settings["joker"] = (settings.get("deckMode") == DECK_ALL)
    return settings


def new_game(players, rng, settings=None):
    st = new_state("indian_poker", players)
    st["settings"] = _sync_legacy_joker(norm_settings(SETTINGS, settings), settings)
    n = len(players)
    start = int(_cfg(st).get("startChips", 200))
    st["chips"] = [start] * n
    st["out"] = [False] * n
    st["hand_no"] = 0
    # v2.6.0 — 선공 랜덤: 첫 핸드의 딜러 자리를 무작위로 정한다 (_start_hand 가 +1 해서 첫 행동자가 정해진다)
    st["dealer"] = (first_seat(rng, n) - 1) % n
    st["cards"] = [None] * n
    st["bets"] = [0] * n
    st["folded"] = [False] * n
    st["allin"] = [False] * n
    st["acted"] = [False] * n
    st["pot"] = 0
    st["currentBet"] = 0
    st["lastRaise"] = 0
    st["raises"] = 0
    st["hand_over"] = False
    st["reveal"] = False
    st["hand_result"] = None
    st["inter_end"] = 0.0
    st["total_pot"] = 0
    st["winners"] = []
    st["acts"] = [None] * n
    st["act_log"] = []
    st["pending"] = None
    st["end_due"] = 0.0
    st["reveal_cd"] = None
    st["ai_reopen_count"] = 0
    st["ai_reopen_at"] = 0.0
    _start_hand(st, 0.0, 0, rng)
    return st


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing" and not state.get("hand_over"):
        set_turn(state, t, secs, now)


def _active_seats(st):
    return [i for i in range(len(st["players"])) if not st["out"][i]]


def _can_act(st, i):
    return (not st["out"][i]) and (not st["folded"][i]) and (not st["allin"][i])


def _next_can_act(st, frm):
    n = len(st["players"])
    for k in range(1, n + 1):
        j = (frm + k) % n
        if _can_act(st, j):
            return j
    return None


def _start_hand(st, now, secs, rng):
    n = len(st["players"])
    ante = int(_cfg(st).get("ante", 10))
    st["hand_no"] += 1
    st["dealer"] = (st["dealer"] + 1) % n
    # 탈락 정리
    for i in range(n):
        if st["chips"][i] <= 0:
            st["out"][i] = True
    active = _active_seats(st)
    if len(active) <= 1:
        _finish_match(st, now)
        return
    deck = _make_deck(rng, with_joker=_joker_on(st), deck_mode=_deck_mode(st), ace_mode=_ace_mode(st))
    st["cards"] = [None] * n
    st["bets"] = [0] * n
    st["folded"] = [False] * n
    st["allin"] = [False] * n
    st["acted"] = [False] * n
    st["pot"] = 0
    st["currentBet"] = 0
    st["lastRaise"] = 0
    st["raises"] = 0
    st["hand_over"] = False
    st["reveal"] = False
    st["hand_result"] = None
    st["inter_end"] = 0.0
    st["total_pot"] = 0
    st["acts"] = [None] * n
    st["act_log"] = []
    st["pending"] = None
    st["end_due"] = 0.0
    st["reveal_cd"] = None
    st["ai_reopen_count"] = 0
    st["ai_reopen_at"] = 0.0
    for i in active:
        st["cards"][i] = deck.pop()
        pay = min(ante, st["chips"][i])
        st["chips"][i] -= pay
        st["bets"][i] += pay
        st["pot"] += pay
        if st["chips"][i] <= 0:
            st["allin"][i] = True
    st["currentBet"] = max(st["bets"]) if st["bets"] else 0
    st["total_pot"] = st["pot"]
    fx(st, "deal", hand=st["hand_no"], ante=ante)
    log(st, f"제 {st['hand_no']}판 — 앤티 {ante}칩, 판돈 {st['pot']}칩")
    # 첫 행동자
    frm = st["dealer"]
    nxt = _next_can_act(st, frm)
    if nxt is None:
        # 모두 올인 → 바로 쇼다운
        _showdown(st, now, rng)
        return
    set_turn(st, nxt, secs, now)


def _finalize_hand(st, shares, winners, total_pot, contrib, now, reason, pots=None):
    """판 정산 공통 마무리 — shares(좌석별 받는 칩)를 실제 칩에 더하고 결과를 기록한다.
    contrib 는 이번 판에서 각 좌석이 실제로 건 칩(환급 전 원래 베팅액)이다."""
    n = len(st["players"])
    for w, amt in shares.items():
        st["chips"][w] += int(amt)
    deltas = {}
    for i in range(n):
        if st["out"][i]:
            deltas[str(i)] = 0
        else:
            deltas[str(i)] = int(shares.get(i, 0)) - int(contrib[i])
    st["hand_result"] = {
        "winners": list(winners),
        "pot": int(total_pot),
        "shares": {str(k): int(v) for k, v in shares.items() if v},
        "deltas": deltas,
        "bets": [int(x) for x in contrib],
        "reason": reason,
        # v1.7.2 — 이번 판에서 폴드(포기)한 좌석들 (프론트 중앙 폴드 안내가 포기자를 정확히 고르도록)
        "folded": [i for i in range(n) if st["folded"][i]],
    }
    if pots:
        st["hand_result"]["pots"] = [
            {"amount": int(a), "eligible": [int(x) for x in e]} for a, e in pots
        ]
    st["pot"] = 0
    st["hand_over"] = True
    st["reveal"] = True
    st["turn"] = None
    st["deadline"] = 0.0
    rt = _result_secs(st)
    st["inter_end"] = (now + rt) if rt > 0 else 0.0   # 0 이면 수동 — '다음 판' 버튼을 눌러야 넘어간다
    st["last_winner"] = winners[0] if winners else None
    for w in winners:
        fx(st, "win_hand", seat=w, pot=int(shares.get(w, total_pot)))
        log(st, f"{st['players'][w]['name']} 판돈 분배 {shares.get(w, 0)}칩 ({reason})")
    for i in range(n):
        if not st["out"][i] and st["chips"][i] <= 0:
            st["out"][i] = True
            log(st, f"{st['players'][i]['name']} 칩 소진 — 탈락")


def _award_pot(st, winners, now, reason):
    """폴드 종료 등 지정 승자 정산 — 판돈 전체를 winners 가 나눠 갖는다(무효면 각자 환급)."""
    n = len(st["players"])
    pot = int(st["pot"])
    contrib = [int(x) for x in st["bets"]]
    shares = {}
    order = sorted(set(int(w) for w in (winners or [])))
    if order:
        base = pot // len(order)
        rem = pot % len(order)
        for k, w in enumerate(order):
            shares[w] = base + (1 if k < rem else 0)
        win_list = order
    else:
        # 무효 — 각자 건 칩을 그대로 돌려준다
        for i in range(n):
            if not st["out"][i] and contrib[i] > 0:
                shares[i] = contrib[i]
        win_list = []
    _finalize_hand(st, shares, win_list, pot, contrib, now, reason)


def _split_pot(amount, winners, dealer, n):
    """팟을 winners 에게 균등 분배. 나머지 1칩은 딜러 다음 순서부터 1칩씩."""
    order = sorted(winners, key=lambda i: (i - dealer - 1) % n)
    base = amount // len(order)
    rem = amount % len(order)
    return {w: base + (1 if k < rem else 0) for k, w in enumerate(order)}


def _showdown(st, now, rng):
    n = len(st["players"])
    participants = [i for i in range(n) if not st["out"][i] and not st["folded"][i]]
    contrib = [int(x) for x in st["bets"]]
    pot = int(st["pot"])
    if not participants:
        _award_pot(st, [], now, "무효")
        return
    if len(participants) == 1:
        _award_pot(st, participants, now, "쇼다운 최고 카드")
        return
    # 사이드 팟: 올인으로 건 칩이 서로 다르면 단계별로 팟을 나눠 자격 있는 사람끼리만 경쟁한다.
    levels = sorted(set(contrib[i] for i in participants if contrib[i] > 0))
    am = _ace_mode(st)
    if not levels:
        # 아무도 칩을 안 건 특수한 경우(앤티 0 등) → 판돈 0, 최고 카드 승자만 기록
        best = max(_rank(st["cards"][i], am) for i in participants)
        w = [i for i in participants if _rank(st["cards"][i], am) == best]
        _finalize_hand(st, {}, w, 0, contrib, now, "쇼다운 최고 카드")
        return
    dealer = int(st.get("dealer", 0))
    pots = []
    prevL = 0
    for L in levels:
        amt = 0
        for i in range(n):
            amt += min(contrib[i], L) - min(contrib[i], prevL)
        elig = [i for i in participants if contrib[i] >= L]
        prevL = L
        if amt > 0 and elig:
            pots.append([amt, elig])
    # 혹시 모자란 금액이 있으면 본 팟(첫 팟)에 합산해 전액이 분배되게 한다
    allocated = sum(p[0] for p in pots)
    if pots and allocated < pot:
        pots[0][0] += pot - allocated
    shares = {}
    winners_seq = []
    for amt, elig in pots:
        best = max(_rank(st["cards"][i], am) for i in elig)
        w = [i for i in elig if _rank(st["cards"][i], am) == best]
        for wi, sh in _split_pot(amt, w, dealer, n).items():
            shares[wi] = shares.get(wi, 0) + sh
            if wi not in winners_seq:
                winners_seq.append(wi)
    if not shares:
        _award_pot(st, participants, now, "쇼다운 최고 카드")
        return
    winners = sorted(winners_seq, key=lambda i: (-shares.get(i, 0), i))
    _finalize_hand(st, shares, winners, pot, contrib, now, "쇼다운 최고 카드", pots)


def _finish_match(st, now):
    n = len(st["players"])
    chips = st["chips"]
    alive = [i for i in range(n) if chips[i] > 0]
    if len(alive) == 1:
        winners = alive
        ranking = alive + [i for i in range(n) if i not in alive]
    else:
        best = max(chips)
        winners = [i for i in range(n) if chips[i] == best]
        ranking = sorted(range(n), key=lambda i: -chips[i])
    st["winners"] = winners
    st["hand_over"] = False
    st["reveal"] = True
    finish(st, winners[0], ranking, now)
    if len(winners) > 1:
        st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=winners[0])
    log(st, f"최종 우승: {', '.join(st['players'][i]['name'] for i in winners)} ({max(chips)}칩)")


def _advance_hand(st, now, secs, rng):
    """판이 끝난 뒤 다음 판 시작(또는 경기 종료).
    v1.9.6 — 끝까지(survival)면 1명만 남을 때까지 계속, 5판/7판은 그 판 수 뒤 칩 최다 승리."""
    if st.get("phase") != "playing" or not st.get("hand_over"):
        return False
    if len(_active_seats(st)) <= 1:
        _finish_match(st, now)
        return True
    limit = _round_limit(st)
    if limit > 0 and st["hand_no"] >= limit:
        _finish_match(st, now)
        return True
    _start_hand(st, now, secs, rng)
    return True


def _betting_done(st):
    active = [i for i in range(len(st["players"])) if not st["out"][i] and not st["folded"][i]]
    if len(active) <= 1:
        return True
    actable = [i for i in active if not st["allin"][i]]
    if not actable:
        return True
    for i in actable:
        if not st["acted"][i] or st["bets"][i] != st["currentBet"]:
            return False
    return True


def _end_street(st, now, kind, winners=None, reason=None):
    """베팅이 끝난 순간 — 바로 정산하지 않고 SHOW_DELAY 만큼 보여 준 뒤 공개한다.
    (마지막 폴드/레이즈 말풍선을 플레이어가 눈으로 확인할 수 있게)"""
    st["turn"] = None
    st["deadline"] = 0.0
    st["bot_due"] = 0.0
    st["pending"] = {"kind": kind, "winners": list(winners or []), "reason": reason or ""}
    st["end_due"] = now + SHOW_DELAY


def _after_action(st, seat, now, secs, rng):
    active = [i for i in range(len(st["players"])) if not st["out"][i] and not st["folded"][i]]
    if len(active) == 1:
        _end_street(st, now, "fold", winners=active, reason="모두 폴드")
        return
    if _betting_done(st):
        _end_street(st, now, "showdown")
        return
    nxt = _next_can_act(st, seat)
    if nxt is None:
        _end_street(st, now, "showdown")
        return
    set_turn(st, nxt, secs, now)


def _pay(st, seat, amount):
    pay = min(amount, st["chips"][seat])
    st["chips"][seat] -= pay
    st["bets"][seat] += pay
    st["pot"] += pay
    if st["chips"][seat] <= 0:
        st["allin"][seat] = True
    return pay


# ---------------- v1.8.2: 공개 카운트다운 중 추가 베팅 재개 ----------------

def _has_other_actable(st, seat):
    for i in range(len(st["players"])):
        if i != seat and _can_act(st, i):
            return True
    return False


def _reopen_ok(st, seat):
    """지금 이 좌석이 공개 카운트다운 중 '추가 베팅'을 할 수 있는지."""
    if not st.get("reveal_cd"):
        return False
    if seat is None or seat < 0 or seat >= len(st["players"]):
        return False
    if st.get("hand_over") or st["out"][seat] or st["folded"][seat] or st["allin"][seat]:
        return False
    if st["chips"][seat] <= 0:
        return False
    if _max_add(st, seat) <= 0:
        return False
    if st["raises"] >= MAX_RAISES:
        return False
    if not _has_other_actable(st, seat):
        return False
    return True


def _do_reopen(st, seat, inc, now, secs, rng, allin=False):
    """추가 베팅 실행 — 카운트다운 즉시 취소 · 칩 차감 · pot/currentBet 갱신 ·
    상대 acted/acts 리셋 뒤 상대 차례로 정상 베팅 라운드 재개."""
    p = st["players"][seat]
    ante = int(_cfg(st).get("ante", 10))
    cap_add = _max_add(st, seat)   # v1.9.6 — 올인 상한(가장 적은 활성 스택)까지
    if allin:
        inc = cap_add
    try:
        inc = int(inc)
    except Exception:
        inc = 0
    if inc <= 0:
        return False, "추가 베팅 금액이 올바르지 않습니다"
    if cap_add <= 0:
        return False, "올인 상한에 도달해 추가 베팅할 수 없어요"
    inc = min(inc, cap_add)
    at_cap = inc >= cap_add
    st["reveal_cd"] = None
    st["ai_reopen_at"] = 0.0
    pay = _pay(st, seat, inc)
    new_bet = int(st["bets"][seat])
    raise_by = new_bet - int(st["currentBet"])
    st["currentBet"] = new_bet
    real_allin = bool(st["allin"][seat])
    if real_allin:
        st["lastRaise"] = max(int(st["lastRaise"]), ante)
    else:
        st["lastRaise"] = max(raise_by, ante)
    st["raises"] = int(st["raises"]) + 1
    for i in range(len(st["players"])):
        if i != seat and _can_act(st, i):
            st["acted"][i] = False
            st["acts"][i] = None   # 이전 콜·체크 말풍선은 무효 — 새 응답을 기다린다
    st["acted"][seat] = True
    kind = "allin" if at_cap else "add"
    _record_act(st, seat, kind, put=pay, inc=raise_by, bet=new_bet)
    fx(st, "add", seat=seat, amount=new_bet, inc=raise_by, put=pay, allin=at_cap)
    log(st, f"{p['name']} 추가 베팅 +{raise_by} → {new_bet}칩 (공개 취소)")
    _after_action(st, seat, now, secs, rng)
    return True, None


def _reopen_action(st, seat, data, t, now, secs, rng):
    """reveal_cd 중 들어온 액션 — raise / allin / bet(금액>0) 만 추가 베팅으로 허용."""
    if t not in ("raise", "allin", "bet", "add"):
        return False, "카드 공개 중입니다 — 추가 베팅만 할 수 있어요"
    if st["out"][seat] or st["folded"][seat] or st["allin"][seat] or st["chips"][seat] <= 0:
        return False, "추가 베팅할 칩이 없습니다"
    if st["raises"] >= MAX_RAISES:
        return False, "이번 판 베팅 한도에 도달했습니다 — 추가 베팅할 수 없어요"
    if not _has_other_actable(st, seat):
        return False, "상대가 올인이라 추가 베팅할 수 없어요"
    if t == "allin":
        inc = _max_add(st, seat)   # v1.9.6 — 올인 상한까지
    else:
        d = data if isinstance(data, dict) else {}
        try:
            inc = int(d.get("by") or d.get("amount") or 0)
        except Exception:
            inc = 0
        if inc <= 0:
            return False, "추가 베팅 금액이 필요합니다"
    return _do_reopen(st, seat, inc, now, secs, rng, allin=(t == "allin"))


def _ai_reopen_odds(st, seat, rng):
    """AI 가 공개 카운트다운 중 추가 베팅할 확률 (0.05~0.45) 과 강도(0~1).
    상대 이마 카드가 약할수록(강도↑) 확률이 올라가고, 기본은 20~25% 안팎이다."""
    n = len(st["players"])
    opp_cards = [st["cards"][i] for i in range(n)
                 if i != seat and not st["out"][i] and not st["folded"][i] and st["cards"][i]]
    _am = _ace_mode(st)
    max_opp = max((_rank(c, _am) for c in opp_cards), default=0)
    top = _top_rank(st)
    strength = max(0.0, (top - max_opp) / float(top - 1)) if max_opp > 0 else 0.9
    skill = bot_skill(st)
    noise = (1.0 - skill) * 0.22
    strength = max(0.0, min(1.0, strength + rng.uniform(-noise, noise)))
    prob = AI_REOPEN_BASE * (0.35 + 1.15 * strength)
    if strength >= 0.62:
        prob += 0.08
    if strength < 0.30:
        prob = min(prob, 0.05)
    prob *= (0.75 + 0.35 * skill)
    return max(0.0, min(0.45, prob)), strength


def _ai_reopen_eligible(st, seat):
    return (is_auto(st, seat) and _reopen_ok(st, seat)
            and int(st.get("ai_reopen_count", 0)) < AI_REOPEN_MAX)


def _plan_ai_reopen(st, now, rng):
    """공개 카운트다운에 들어가면 AI 가 다시 베팅할지 고민할 시각을 1.5~3.5초 사이로 한 번 예약."""
    st["ai_reopen_at"] = 0.0
    rc = st.get("reveal_cd")
    if not rc:
        return
    if int(st.get("ai_reopen_count", 0)) >= AI_REOPEN_MAX:
        return
    if not any(_ai_reopen_eligible(st, i) for i in range(len(st["players"]))):
        return
    remain = float(rc.get("due", 0) or 0) - float(now)
    hi = min(AI_REOPEN_MAX_AT, remain - 0.35)
    lo = AI_REOPEN_MIN_AT
    if hi < lo:
        return
    st["ai_reopen_at"] = float(now) + rng.uniform(lo, hi)


def _ai_try_reopen(st, now, secs, rng):
    """예약 시각이 되면 AI 한 명만 확률 판정 — 낮은 확률로만 추가 베팅해 긴장감을 준다."""
    elig = [i for i in range(len(st["players"])) if _ai_reopen_eligible(st, i)]
    if not elig:
        return False
    seat = elig[rng.randrange(len(elig))]
    prob, strength = _ai_reopen_odds(st, seat, rng)
    if rng.random() >= prob:
        return False
    ante = int(_cfg(st).get("ante", 10))
    inc = ante * (2 if (strength >= 0.72 and st["chips"][seat] > ante * 3) else 1)
    inc = max(ante, min(inc, int(st["chips"][seat])))
    ok, _ = _do_reopen(st, seat, inc, now, secs, rng, allin=False)
    if ok:
        st["ai_reopen_count"] = int(st.get("ai_reopen_count", 0)) + 1
        return True
    return False


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    t = data.get("type") if isinstance(data, dict) else None
    if t == "next":
        # 판 종료 후 '다음 판' 버튼(수동 모드 또는 자동 카운트다운 건너뛰기)
        if not st.get("hand_over"):
            return False, "아직 판이 끝나지 않았습니다"
        if seat is None or seat >= len(st["players"]):
            return False, "플레이어가 아닙니다"
        _advance_hand(st, now, secs, rng)
        return True, None
    if st.get("hand_over"):
        return False, "판이 끝났습니다 — 다음 판을 기다리는 중"
    if st.get("reveal_cd"):
        # v1.8.2 — 공개 카운트다운 중에는 추가 베팅(raise / allin / 금액>0)으로
        # 카운트다운을 취소하고 정상 베팅 라운드를 다시 연다 (그 외 액션은 거부).
        return _reopen_action(st, seat, data, t, now, secs, rng)
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    if st["out"][seat] or st["folded"][seat] or st["allin"][seat]:
        return False, "베팅할 수 없습니다"
    p = st["players"][seat]
    to_call = max(0, st["currentBet"] - st["bets"][seat])
    ante = int(_cfg(st).get("ante", 10))
    if t == "check":
        # v1.7.3 — 체크는 to_call == 0 일 때만 허용한다.
        # 누군가 레이즈해 to_call > 0 이면 체크는 절대 불가 (콜 · 레이즈 · 폴드만).
        # (거부 시 acted/acts/fx 를 전혀 건드리지 않으며, 쇼다운으로도 넘어가지 않는다)
        if to_call > 0:
            return False, f"레이즈를 받아 {to_call}칩을 맞춰야 해요 — 체크 대신 콜 +{to_call} · 레이즈 · 폴드 중에서 골라 주세요"
        st["acted"][seat] = True
        _record_act(st, seat, "check", put=0, bet=st["bets"][seat])
        fx(st, "call", seat=seat, amount=0, put=0, act="check")
        log(st, f"{p['name']} 체크")
        _after_action(st, seat, now, secs, rng)
        return True, None
    if t == "fold":
        st["folded"][seat] = True
        st["acted"][seat] = True
        _record_act(st, seat, "fold", bet=st["bets"][seat])
        fx(st, "fold", seat=seat)
        log(st, f"{p['name']} 폴드 (기권)")
        _after_action(st, seat, now, secs, rng)
        return True, None
    if t == "call":
        if to_call >= st["chips"][seat] and to_call > 0:
            # 가진 칩 전부로 콜 = 올인
            pay = _pay(st, seat, to_call)
            st["acted"][seat] = True
            _record_act(st, seat, "allin", put=pay, inc=pay, bet=st["bets"][seat])
            fx(st, "allin", seat=seat, amount=st["bets"][seat], put=pay)
            log(st, f"{p['name']} 올인 콜 (+{pay}칩)")
        else:
            pay = _pay(st, seat, to_call)
            st["acted"][seat] = True
            # to_call > 0 이면 '체크'가 아니라 반드시 '콜 +to_call' 로 기록된다
            kind = "check" if to_call == 0 else "call"
            _record_act(st, seat, kind, put=pay, bet=st["bets"][seat])
            fx(st, "call", seat=seat, amount=to_call, put=pay, act=kind)
            log(st, f"{p['name']} " + ("체크" if to_call == 0 else f"콜 +{to_call}칩"))
        _after_action(st, seat, now, secs, rng)
        return True, None
    if t == "raise":
        if st["raises"] >= MAX_RAISES:
            return False, "이번 판 레이즈 한도에 도달했습니다 — 콜 또는 폴드하세요"
        if st["chips"][seat] <= to_call:
            return False, "남은 칩이 없어 레이즈할 수 없습니다 — 올인 콜 또는 폴드"
        # v1.9.6 — 올인 상한: 나와 살아있는(폴드 X · 칩 > 0) 플레이어 중 가장 적은 총 스택
        max_add = _max_add(st, seat)
        max_by = max(0, max_add - to_call)
        if max_by <= 0:
            return False, "올인 상한에 도달했습니다 — 콜 또는 폴드하세요"
        try:
            by = int(data.get("by") or data.get("amount") or 0)
        except Exception:
            by = 0
        min_by = max(st["lastRaise"], ante)
        if by <= 0:
            by = min_by
        if by > max_by:
            by = max_by   # 상한을 넘는 요청은 상한(올인)으로 맞춘다
        if by < min_by and by < max_by:
            return False, f"레이즈는 최소 {min_by}칩 이상이어야 합니다"
        # 콜 금액 + by 만큼 내되, 올인 상한(또는 남은 칩)을 넘지 않는다
        total_put = to_call + by
        if total_put > max_add:
            total_put = max_add
            by = max(0, total_put - to_call)
        if total_put <= to_call:
            return False, "레이즈할 칩이 부족합니다"
        at_cap = total_put >= max_add
        pay = _pay(st, seat, total_put)
        new_bet = st["bets"][seat]
        if new_bet > st["currentBet"]:
            raise_by = new_bet - st["currentBet"]
            st["currentBet"] = new_bet
            real_allin = bool(st["allin"][seat])
            st["lastRaise"] = max(raise_by, ante) if not real_allin else max(st["lastRaise"], ante)
            st["raises"] += 1
            for i in range(len(st["players"])):
                if i != seat and _can_act(st, i):
                    st["acted"][i] = False
                    st["acts"][i] = None   # 레이즈 전의 예전 체크·콜 말풍선은 이제 무효 — 새 응답을 기다린다
            st["acted"][seat] = True
            _record_act(st, seat, "allin" if at_cap else "raise", put=pay, inc=raise_by, bet=new_bet)
            fx(st, "raise", seat=seat, amount=new_bet, inc=raise_by, put=pay, allin=at_cap)
            log(st, f"{p['name']} " + (f"올인 +{new_bet}칩!" if at_cap else f"레이즈 +{raise_by} → {new_bet}칩"))
        else:
            # 올인 금액이 현재 베팅을 넘지 못하면 그냥 콜 처리
            st["acted"][seat] = True
            _record_act(st, seat, "allin", put=pay, inc=pay, bet=new_bet)
            fx(st, "call", seat=seat, amount=pay, put=pay, act="allin")
            log(st, f"{p['name']} 올인 콜 {new_bet}칩")
        _after_action(st, seat, now, secs, rng)
        return True, None
    return False, "알 수 없는 동작"


def bot_move(st, seat, now, secs, rng):
    """상대들의 보이는 카드로 내 카드의 승률을 추정해 베팅한다 (내 카드는 모름)."""
    n = len(st["players"])
    opp_cards = [st["cards"][i] for i in range(n) if i != seat and not st["out"][i] and not st["folded"][i] and st["cards"][i]]
    _am = _ace_mode(st)
    max_opp = max((_rank(c, _am) for c in opp_cards), default=0)
    # 내 카드는 아직 공개 전 — 남은 카드 중 상대 최고 카드보다 높을 확률로 강도를 추정
    top = _top_rank(st)
    strength = max(0.0, (top - max_opp) / float(top - 1)) if max_opp > 0 else 0.9
    skill = bot_skill(st)
    noise = (1 - skill) * 0.55
    strength += rng.uniform(-noise, noise)
    to_call = max(0, st["currentBet"] - st["bets"][seat])
    ante = int(_cfg(st).get("ante", 10))
    pot = max(1, st["pot"])
    pot_odds = to_call / float(pot + to_call) if to_call > 0 else 0.0
    can_raise = st["raises"] < MAX_RAISES and st["chips"][seat] > to_call and _max_add(st, seat) > to_call
    min_by = max(st["lastRaise"], ante)

    if bot_mistake(st, rng, 0.05) and to_call > 0:
        action(st, seat, {"type": "fold"}, now, secs, rng)
        return
    if to_call == 0:
        # 공짜로 볼 수 있으면 보통 체크, 강하면 레이즈, 가끔 블러프
        if can_raise and (strength > 0.55 or rng.random() < 0.10 * skill):
            by = min_by * (2 if strength > 0.8 and st["chips"][seat] > to_call + min_by * 2 else 1)
            ok, _ = action(st, seat, {"type": "raise", "by": by}, now, secs, rng)
            if ok:
                return
        action(st, seat, {"type": "call"}, now, secs, rng)
        return
    # 콜 금액이 있으면 승률 vs 팟 오즈
    if strength < pot_odds * 0.85:
        action(st, seat, {"type": "fold"}, now, secs, rng)
        return
    if can_raise and strength > 0.74 and rng.random() < 0.35 + 0.4 * skill:
        ok, _ = action(st, seat, {"type": "raise", "by": min_by}, now, secs, rng)
        if ok:
            return
    if st["chips"][seat] <= to_call:
        # 콜하면 올인 — 승률이 충분하면 올인, 아니면 폴드
        if strength >= pot_odds * 0.8:
            action(st, seat, {"type": "call"}, now, secs, rng)
        else:
            action(st, seat, {"type": "fold"}, now, secs, rng)
        return
    action(st, seat, {"type": "call"}, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    changed = False
    if st.get("hand_over"):
        # 자동 모드(resultTime 3/5초)만 카운트다운이 끝나면 넘어간다. 수동(0)이면 '다음 판' 버튼을 기다린다.
        ie = st.get("inter_end", 0.0) or 0.0
        if ie > 0 and now >= ie:
            return _advance_hand(st, now, secs, rng)
        return False
    if st.get("pending"):
        if now >= st.get("end_due", 0):
            pend = st.pop("pending")
            st["end_due"] = 0.0
            if pend.get("kind") == "showdown":
                # 쇼다운 전에 '공개 전 예고 시간' 동안 카운트다운을 먼저 보여 준다 (0초면 바로 공개)
                rs = _reveal_secs(st)
                if rs > 0:
                    st["reveal_cd"] = {"at": float(now), "due": float(now) + float(rs), "total": int(rs)}
                    fx(st, "reveal_wait", secs=rs, due=float(now) + float(rs))
                    log(st, f"{rs}초 후 카드 공개")
                    _plan_ai_reopen(st, now, rng)
                    return True
                _showdown(st, now, rng)
            else:
                _award_pot(st, pend.get("winners") or [], now, pend.get("reason") or "모두 폴드")
            return True
        return False
    rc = st.get("reveal_cd")
    if rc:
        # 공개 예고 카운트다운이 끝나면 그때 카드를 공개한다
        if now >= float(rc.get("due", 0) or 0):
            st["reveal_cd"] = None
            st["ai_reopen_at"] = 0.0
            _showdown(st, now, rng)
            return True
        ai_at = st.get("ai_reopen_at", 0.0) or 0.0
        if ai_at > 0 and now >= ai_at:
            st["ai_reopen_at"] = 0.0
            if _ai_try_reopen(st, now, secs, rng):
                return True
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + bot_delay(st, rng, 0.95, 0.3, floor=BOT_MIN_DELAY)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            st["bot_due"] = 0.0
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        # 시간 초과 — 자동 폴드
        p = st["players"][t]
        st["folded"][t] = True
        st["acted"][t] = True
        _record_act(st, t, "fold", bet=st["bets"][t])
        fx(st, "fold", seat=t, timeout=True)
        log(st, f"{p['name']} 시간 초과 — 자동 폴드")
        _after_action(st, t, now, secs, rng)
        return True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "indian_poker"
    v["chips"] = list(st["chips"])
    v["pot"] = st["pot"]
    v["currentBet"] = st["currentBet"]
    ante = int(_cfg(st).get("ante", 10))
    v["minRaise"] = max(st["lastRaise"], ante)
    v["ante"] = ante
    v["handNo"] = st["hand_no"]
    # v1.9.6 — 끝까지(survival)면 rounds=0 · survival=True · 헤더 표기 '1R' / 5·7판은 '1/5' '1/7'
    _rlim = _round_limit(st)
    v["rounds"] = _rlim
    v["survival"] = _rlim <= 0
    v["roundLabel"] = (f"{st['hand_no']}R" if _rlim <= 0 else f"{st['hand_no']}/{_rlim}")
    v["dealer"] = st["dealer"]
    v["handOver"] = bool(st["hand_over"])
    # v2.0.0 — 게임 종료(phase == 'over') 시 전원 마지막 카드 공개
    _over_now = st.get("phase") == "over"
    v["reveal"] = bool(st["reveal"]) or _over_now
    v["handResult"] = st.get("hand_result")
    v["raises"] = st["raises"]
    v["maxRaises"] = MAX_RAISES
    v["interEnd"] = st.get("inter_end", 0.0)
    v["resultSecs"] = _result_secs(st)
    v["canNext"] = bool(st["hand_over"] and st["phase"] == "playing")
    v["joker"] = _joker_on(st)
    # v2.3.0 — 간편 설정 3종을 뷰에 노출 (카드 표기 '1'/'A' · 골드/칩 표기 · 덱 크기)
    v["deckMode"] = _deck_mode(st)
    v["aceMode"] = _ace_mode(st)
    v["betCurrency"] = _bet_currency(st)
    v["deckSize"] = _deck_size(_deck_mode(st))
    v["chipValue"] = ante
    v["pending"] = bool(st.get("pending"))
    v["endDue"] = st.get("end_due", 0.0)
    rc = st.get("reveal_cd")
    v["revealCountdown"] = dict(rc) if rc else None
    v["revealSecs"] = _reveal_secs(st)
    # v1.8.2 — 공개 카운트다운 중 추가 베팅 가능 여부 (칩 있고 올인·폴드 아님 · 다른 액터 있음)
    v["canReopen"] = bool(_reopen_ok(st, seat)) if (seat is not None and 0 <= seat < len(st["players"])) else False
    v["reopenMin"] = ante
    v["aiReopenCount"] = int(st.get("ai_reopen_count", 0))
    v["acts"] = [dict(a) if a else None for a in st.get("acts", [])]
    v["actLog"] = [dict(a) for a in st.get("act_log", [])]
    reveal = bool(st["reveal"]) or _over_now
    my_card = None
    my_to_call = 0
    my_can_raise = False
    my_cap_add = 0
    my_cap_total = 0
    if seat is not None and 0 <= seat < len(st["players"]):
        my_card = st["cards"][seat] if reveal else None
        my_to_call = max(0, st["currentBet"] - st["bets"][seat])
        # v1.9.6 — 프론트 [올인]·[-10/+10] 최대값도 백엔드와 같은 올인 상한으로 계산한다
        my_cap_add = _max_add(st, seat)
        my_cap_total = _cap_total(st, seat)
        my_can_raise = (
            st["phase"] == "playing" and not st["hand_over"] and st.get("turn") == seat
            and not st["out"][seat] and not st["folded"][seat] and not st["allin"][seat]
            and st["raises"] < MAX_RAISES and st["chips"][seat] > my_to_call
            and my_cap_add > my_to_call
        )
    v["myCard"] = my_card
    v["toCall"] = my_to_call
    v["canRaise"] = my_can_raise
    # v1.9.6 — 올인 상한 파생값: maxRaiseBy = 레이즈로 더 올릴 수 있는 최대(콜 위 추가분), reopenMax = 공개 중 추가 베팅 최대
    v["allinCap"] = int(my_cap_total)
    v["myStack"] = int(_stack_total(st, seat)) if (seat is not None and 0 <= seat < len(st["players"])) else 0
    v["maxRaiseBy"] = int(max(0, my_cap_add - my_to_call))
    v["reopenMax"] = int(my_cap_add)
    if seat is not None and 0 <= seat < len(st["players"]):
        v["myBet"] = int(st["bets"][seat])
        v["myChips"] = int(st["chips"][seat])
    else:
        v["myBet"] = 0
        v["myChips"] = 0
    v["players"] = []
    for i, p in enumerate(st["players"]):
        card = st["cards"][i]
        show = bool(card) and (reveal or i != seat)
        v["players"].append({
            "name": p["name"],
            "bot": p["bot"],
            "auto": is_auto(st, i),
            "chips": st["chips"][i],
            "bet": st["bets"][i],
            "folded": bool(st["folded"][i]),
            "allin": bool(st["allin"][i]),
            "out": bool(st["out"][i]),
            "isTurn": st.get("turn") == i and not st["hand_over"],
            "isDealer": st.get("dealer") == i,
            "card": card if show else None,
            "hasCard": bool(card),
        })
    return v
