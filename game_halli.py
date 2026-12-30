"""할리갈리 — 56장, 과일 합이 정확히 5가 되면 벨을 울린다."""
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, seat_of, first_seat

NAME = "할리갈리"
TAG = "순발력 벨 배틀"
DESC = "과일 합이 딱 5! 누구보다 빨리 벨을 울려라"
ICON = "bell"
COLOR = "#E0695A"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 6
RULES = [
    "제한 시간 안에 차례마다 카드 1장 뒤집기",
    "과일 합이 5가 되면 중앙 벨을 눌러요!",
    "정답 벨 → 테이블 카드를 전부 가져가요",
    "오벨 → 다른 사람에게 1장씩 줘요",
    "카드를 다 잃으면 탈락 · 마지막 1명 승리!",
    "기본 시작 카드 장수는 공식 56장 전체예요",
]

SETTINGS = [
    {"id": "startCards", "label": "시작 카드 장수", "type": "choice", "options": [{"v": 14, "label": "빠른 판 14장"}, {"v": 20, "label": "표준 20장"}, {"v": 56, "label": "공식 56장 전체 (기본)"}], "default": 56},
    {"id": "turnSecs", "label": "턴 제한 시간", "type": "choice", "options": [{"v": 5, "label": "5초"}, {"v": 6, "label": "6초"}, {"v": 8, "label": "8초"}], "default": 6},
    {"id": "obell", "label": "오벨 벌칙", "type": "choice", "options": [{"v": 1, "label": "1장"}, {"v": 2, "label": "2장"}], "default": 1},
    {"id": "botBell", "label": "AI 벨 반응", "type": "choice", "options": [{"v": "slow", "label": "느림"}, {"v": "normal", "label": "보통"}, {"v": "fast", "label": "빠름"}], "default": "normal"},
    # v2.0.0 — 카드 여는 연출: 켜기(기본 · 3D 플립) / 끄기(즉시 표시)
    {"id": "flipAnim", "label": "카드 여는 연출", "type": "choice", "options": [{"v": "on", "label": "켜기 (기본)"}, {"v": "off", "label": "끄기 (즉시 표시)"}], "default": "on"},
]

FRUITS = ["S", "B", "L", "P"]  # 딸기, 바나나, 라임, 자두
FRUIT_NAMES = {"S": "딸기", "B": "바나나", "L": "라임", "P": "자두"}
CARDS = []
for _f in FRUITS:
    for _n, _cnt in ((1, 5), (2, 3), (3, 3), (4, 2), (5, 1)):
        for _ in range(_cnt):
            CARDS.append((_f, _n))
DECK_SIZE = 56


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def _card(c):
    return [CARDS[c][0], CARDS[c][1]]


def deal_counts(n, wanted):
    """시작 카드 장수 배분(v1.9.1):
    - 공식 56장 전체(56 이상) → 56장을 남김없이 최대한 똑같이 나눈다.
      2인 28·28 / 3인 19·19·18 / 4인 14·14·14·14
    - 빠른 판·표준(14·20) → 56장을 n 명에게 똑같이 나눌 수 있는 범위로 자른다.
      (예: 4인 20장 → 14장씩, 3인 20장 → 18장씩, 2인 20장 → 20장씩)"""
    n = max(1, int(n))
    try:
        wanted = int(wanted)
    except Exception:
        wanted = 56
    if wanted <= 0:
        wanted = 56
    if wanted >= DECK_SIZE:
        base, rem = divmod(DECK_SIZE, n)
        return [base + (1 if i < rem else 0) for i in range(n)]
    per = max(1, min(wanted, DECK_SIZE // n))
    return [per] * n


def start_cards_per_player(n, wanted):
    """한 사람이 받는 시작 카드 장수(3인 56장이면 가장 많은 사람 기준 19장)."""
    return max(deal_counts(n, wanted))


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("halli", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    deck = list(range(DECK_SIZE))
    rng.shuffle(deck)
    n = len(players)
    wanted = int((st.get("settings") or {}).get("startCards", 56) or 56)
    counts = deal_counts(n, wanted)
    per = max(counts)
    st["start_cards"] = per
    st["start_counts"] = list(counts)
    st["start_wanted"] = wanted
    st["start_clamped"] = (wanted < DECK_SIZE and per < wanted)
    off = 0
    for i in range(n):
        cnt = counts[i]
        st["players"][i].update(
            {
                "deck": deck[off : off + cnt],
                "pile": [],
                "out": False,
                "combo": 0,
                "best": 0,
                "rings": 0,
                "wrong": 0,
            }
        )
        off += cnt
    st["turn"] = first_seat(rng, n)   # v2.6.0 — 선공(첫 뒤집기) 랜덤
    st["bot_ring"] = {}
    st["table_rev"] = 0
    st["rev_log"] = [{"rev": 0, "five": False, "at": 0.0, "reveal_ms": 0}]
    st["five_at"] = 0.0
    # v1.9.9 — 예약 공개(reveal_at_ms) · 부정 출발 · 최근 벨 기록
    st["reveal_at_ms"] = 0
    st["reveal_rev"] = 0
    st["reveal_seat"] = None
    st["reveal_card"] = None
    st["last_reveal_ms"] = 0
    st["last_ring"] = None
    st["fs_until"] = 0.0
    st["fs_count"] = 0
    return st

def _hsecs(st, secs):
    """턴 제한 시간(v1.9.2): 방 타이머 '끔'이면 0, 아니면 게임 설정 turnSecs(5/6/8초)를
    방 타이머 모드 비율(빠름 5/6 · 보통 1 · 여유 10/6)로 환산해 실제 서버 제한에 쓴다."""
    if not secs or secs <= 0:
        st["turn_secs"] = 0
        return 0
    try:
        base_set = int((st.get("settings") or {}).get("turnSecs", 6) or 6)
    except Exception:
        base_set = 6
    ratio = float(secs) / float(BASE_TIMER or 6)
    if abs(ratio - 1.0) < 1e-6:
        eff = base_set
    else:
        eff = max(3, int(round(base_set * ratio)))
    st["turn_secs"] = eff
    return eff


def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, _hsecs(state, secs), now)


# 합계 5가 나타난 뒤 아무도(특히 AI)가 바로 다음 카드를 뒤집거나 벨을 울리지 않고
# 사람이 보고 누를 시간을 주는 보호 창(초).
BELL_WINDOW = 3.0
BOT_RING_MIN = 1.7
BOT_RING_SPAN = 0.9  # 1.7 ~ 2.6초 사이에 AI가 벨을 울린다

# ---------------- v1.9.9: 틱 초정밀 동시 공개 동기화 ----------------
# 카드를 내면(flip) 서버는 즉시 앞면을 보여 주지 않고 reveal_at_ms = now_ms + 300 으로 예약한다.
# · view() 는 그 시각 전까지 pending 카드의 앞면·합계를 내려주지 않고, 클라이언트는 같은 reveal_at_ms
#   순간 requestAnimationFrame 정밀 타이머로 양쪽이 똑같은 프레임에 카드를 연다. (미리 보기 치팅 차단)
# · reveal_at_ms 이전에 도착한 벨은 부정 출발(판정 없음).
# · 유효한 벨은 서버 수신 시각(ms) 선착순으로 정확히 1명만 정답 처리 + 반응속도(reactionMs) 기록.
REVEAL_BUFFER_MS = 300     # 공개 예약 버퍼(ms)
FALSE_START_LOCK = 0.45    # 부정 출발 뒤 잠깐 재입력 잠금(초)
VIEW_TAKES_NOW = True      # app.py 가 view(state, seat, now) 로 서버 시각을 함께 넘긴다


def _now_ms(now):
    return int(round(float(now) * 1000.0))


def _sync_five_at(st, now):
    """합계 5 창이 새로 열리면 시작 시각, 닫히면 0으로 맞춘다."""
    fv, _ = fives(st)
    cur = st.get("five_at") or 0.0
    if fv:
        if not cur:
            st["five_at"] = float(now)
    else:
        st["five_at"] = 0.0


def _bump_rev(st, now, reveal_ms=0):
    """테이블 상태 버전을 올리고, 그 버전에서 합계 5가 있었는지 기록한다."""
    st["table_rev"] = int(st.get("table_rev", 0)) + 1
    fv, _ = fives(st)
    logl = st.setdefault("rev_log", [])
    logl.append({"rev": st["table_rev"], "five": bool(fv), "at": float(now), "reveal_ms": int(reveal_ms)})
    if len(logl) > 24:
        st["rev_log"] = logl[-24:]


def _clear_reveal(st):
    st["reveal_at_ms"] = 0
    st["reveal_rev"] = 0
    st["reveal_seat"] = None
    st["reveal_card"] = None


def _reveal_due(st, now):
    """예약된 공개 시각이 아직 지나지 않았으면 True."""
    ra = int(st.get("reveal_at_ms") or 0)
    return bool(ra and _now_ms(now) < ra)


def visible_sums(st):
    tot = {f: 0 for f in FRUITS}
    for p in st["players"]:
        if p["out"] or not p["pile"]:
            continue
        f, n = CARDS[p["pile"][-1]]
        tot[f] += n
    return tot


def fives(st):
    tot = visible_sums(st)
    return {f: v for f, v in tot.items() if v == 5}, tot


def _can_flip(p):
    return (not p["out"]) and len(p["deck"]) > 0


def _sync_rings(st, now, rng):
    fv, _ = fives(st)
    br = st.get("bot_ring") or {}
    if not fv or st["phase"] != "playing":
        if br:
            st["bot_ring"] = {}
        return
    base = st.get("five_at") or now
    for i, p in enumerate(st["players"]):
        if p["out"]:
            continue
        key = str(i)
        if is_auto(st, i) and key not in br:
            # 합계 5가 열린 시점 기준으로 AI가 벨을 울린다 (난이도·설정에 따라 조절)
            lv = {"slow": 2.3, "normal": BOT_RING_MIN, "fast": 1.15}.get((st.get("settings") or {}).get("botBell", "normal"), BOT_RING_MIN)
            if st.get("bot_level") == "hard":
                lv = min(lv, 1.25)
            elif st.get("bot_level") == "easy":
                lv = max(lv, 2.2)
            br[key] = base + rng.uniform(lv, lv + 0.6)
    st["bot_ring"] = br


def _check_out(st, now):
    n = len(st["players"])
    for i, p in enumerate(st["players"]):
        if not p["out"] and not p["deck"] and not p["pile"]:
            p["out"] = True
            fx(st, "out", seat=i)
            log(st, f"{p['name']} 탈락!")
    alive = [i for i, p in enumerate(st["players"]) if not p["out"]]
    if len(alive) <= 1:
        w = alive[0] if alive else 0
        ranking = [w] + [i for i in range(n) if i != w]
        finish(st, w, ranking, now)
        fx(st, "win", seat=w)
        log(st, f"{st['players'][w]['name']} 승리!")


def _advance(st, now, secs, rng):
    n = len(st["players"])
    start = st.get("turn")
    if start is None:
        start = 0
    for k in range(1, n + 1):
        j = (start + k) % n
        if _can_flip(st["players"][j]):
            set_turn(st, j, secs, now)
            return
    # nobody can flip any more: most cards wins
    counts = [(len(p["deck"]) + len(p["pile"]), i) for i, p in enumerate(st["players"]) if not p["out"]]
    if not counts:
        counts = [(len(p["deck"]) + len(p["pile"]), i) for i, p in enumerate(st["players"])]
    counts.sort(reverse=True)
    ranking = [i for _, i in counts]
    w = ranking[0]
    finish(st, w, ranking, now)
    fx(st, "win", seat=w)
    log(st, f"더 뒤집을 카드가 없어 종료 — 카드가 가장 많은 {st['players'][w]['name']} 승리!")


def _do_flip(st, seat, now, secs, rng):
    p = st["players"][seat]
    if not _can_flip(p):
        _advance(st, now, secs, rng)
        return
    c = p["deck"].pop()
    p["pile"].append(c)
    f, num = CARDS[c]
    # v1.9.9 — 즉시 공개하지 않고 reveal_at_ms = now_ms + 300 으로 예약
    rev_ms = _now_ms(now) + REVEAL_BUFFER_MS
    fx(st, "flip", seat=seat, card=[f, num], reveal_at_ms=rev_ms, rev=int(st.get("table_rev", 0)) + 1)
    log(st, f"{p['name']} → {FRUIT_NAMES[f]} {num}")
    _sync_five_at(st, now)
    st["reveal_at_ms"] = rev_ms
    st["reveal_rev"] = int(st.get("table_rev", 0)) + 1
    st["reveal_seat"] = seat
    st["reveal_card"] = [f, num]
    st["last_reveal_ms"] = rev_ms
    _bump_rev(st, now, reveal_ms=rev_ms)
    _sync_rings(st, now, rng)
    _advance(st, now, secs, rng)


def _do_ring(st, seat, now, secs, rng, reaction_ms=None):
    fv, _tot = fives(st)
    p = st["players"][seat]
    cur_rev = int(st.get("table_rev", 0))
    deadline_ms = int(st.get("reveal_at_ms") or 0)
    if fv:
        # 공식 규칙: 성공한 사람은 테이블에 공개된 모든 카드(모든 더미의 전부)를 가져가
        # 자기 덱 맨 아래에 넣는다.
        cards = []
        taken = []
        for j, q in enumerate(st["players"]):
            if q["pile"]:
                taken.append(j)
                cards.extend(q["pile"])
                q["pile"] = []
        rng.shuffle(cards)
        p["deck"] = cards + p["deck"]
        p["rings"] = p.get("rings", 0) + 1
        p["combo"] = p.get("combo", 0) + 1
        p["best"] = max(p.get("best", 0), p["combo"])
        for j, q in enumerate(st["players"]):
            if j != seat:
                q["combo"] = 0
        fruit = sorted(fv.keys())[0]
        fx(
            st,
            "bell",
            seat=seat,
            ok=True,
            got=len(cards),
            fruit=fruit,
            fruit_names=[FRUIT_NAMES[f] for f in fv],
            taken_from=taken,
            combo=p["combo"],
            reactionMs=reaction_ms,
            rev=cur_rev,
        )
        log(
            st,
            f"{p['name']} 정답 벨! {FRUIT_NAMES[fruit]} 합 5 → 카드 {len(cards)}장 획득",
        )
        st["bot_ring"] = {}
    else:
        p["wrong"] = p.get("wrong", 0) + 1
        paid = 0
        paid_to = []
        obell = int((st.get("settings") or {}).get("obell", 1))
        for j, q in enumerate(st["players"]):
            if j == seat or q["out"]:
                continue
            for _k in range(obell):
                if p["deck"]:
                    card = p["deck"].pop()
                elif p["pile"]:
                    card = p["pile"].pop(0)
                else:
                    break
                q["deck"].insert(0, card)
                paid += 1
            paid_to.append(j)
        fx(st, "bell", seat=seat, ok=False, paid=paid, paid_to=paid_to, combo=0, reactionMs=reaction_ms, rev=cur_rev)
        log(st, f"{p['name']} 잘못된 벨! 벌칙 {paid}장")
    st["last_ring"] = {
        "seat": seat,
        "ok": bool(fv),
        "reactionMs": (int(reaction_ms) if reaction_ms is not None else None),
        "rev": cur_rev,
        "atMs": _now_ms(now),
        "got": (int(len(cards)) if fv else 0),
        "paid": (int(paid) if not fv else 0),
    }
    _clear_reveal(st)
    _sync_five_at(st, now)
    _bump_rev(st, now, reveal_ms=0)
    _check_out(st, now)
    if st["phase"] != "playing":
        return
    cur = st.get("turn")
    if cur is not None and (st["players"][cur]["out"] or not st["players"][cur]["deck"]):
        _advance(st, now, secs, rng)
    else:
        # bell did not consume the turn: refresh the current flipper's timer
        if cur is not None:
            if secs and secs > 0 and not is_auto(st, cur):
                st["deadline"] = now + secs
            else:
                st["deadline"] = 0.0
        elif cur is None:
            _advance(st, now, secs, rng)
    _sync_rings(st, now, rng)


def action(st, seat, data, now, secs, rng):
    secs = _hsecs(st, secs)
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    p = st["players"][seat]
    if p["out"]:
        return False, "탈락했습니다"
    t = data.get("type")
    now_ms = _now_ms(now)
    if t == "flip":
        if st.get("turn") != seat:
            return False, "당신의 차례가 아닙니다"
        if not _can_flip(p):
            return False, "뒤집을 카드가 없습니다"
        if _reveal_due(st, now):
            return False, "카드가 열리는 중이에요"
        _do_flip(st, seat, now, secs, rng)
        return True, None
    if t == "ring":
        # v1.9.9 — 공개 예약 시각 전 벨은 부정 출발(선입력): 판정 없음 · 벌칙 없음
        rev_at = int(st.get("reveal_at_ms") or 0)
        if rev_at and now_ms < rev_at:
            st["fs_count"] = int(st.get("fs_count", 0)) + 1
            st["fs_until"] = now + FALSE_START_LOCK
            fx(st, "bell_false", seat=seat, rev=int(st.get("reveal_rev", 0)), earlyMs=int(rev_at - now_ms))
            log(st, f"{p['name']} 부정 출발 — 아직 카드가 열리기 전!")
            return True, None
        # 클라이언트가 벨을 누를 때 보던 테이블 버전(expected_rev)을 함께 받는다.
        # 통신·렌더 지연 사이 카드가 바뀌어 5가 사라졌다면, 그 시점에 실제로 5였던
        # 벨은 억울하게 오답 처리하지 않는다(판정 취소, 벌칙 없음).
        exp = data.get("expected_rev")
        if exp is None:
            exp = data.get("expectedRev")
        exp_round = data.get("round")
        if exp_round is not None:
            try:
                if int(exp_round) != int(st.get("round", 1)):
                    fx(st, "bell_cancel", seat=seat, reason="round")
                    return True, None
            except Exception:
                pass
        if exp is not None:
            try:
                exp = int(exp)
            except Exception:
                exp = None
        fv, _ = fives(st)
        cur_rev = int(st.get("table_rev", 0))
        if not fv and exp is not None and exp != cur_rev:
            ent = None
            for e in reversed(st.get("rev_log", [])):
                if e.get("rev") == exp:
                    ent = e
                    break
            if ent is None or ent.get("five"):
                fx(st, "bell_cancel", seat=seat, reason="late", was_five=bool(ent and ent.get("five")))
                log(st, f"{p['name']} 벨 — 방금 카드가 바뀌어 판정 취소(벌칙 없음)")
                return True, None
            # 기대한 버전이 정말 합계 5가 아니었다 -> 정상적인 오답 처리
        # v1.9.9 — 반응속도(ms): 예약 공개 시각 → 서버 수신 시각
        reaction = None
        lr = int(st.get("last_reveal_ms") or 0)
        if lr and now_ms >= lr and (exp is None or exp == cur_rev):
            reaction = int(now_ms - lr)
        _do_ring(st, seat, now, secs, rng, reaction_ms=reaction)
        return True, None
    return False, "알 수 없는 동작"


def tick(st, now, secs, rng):
    secs = _hsecs(st, secs)
    if st["phase"] != "playing":
        return False
    changed = False
    # 1) bot bell rings that became due
    fv, _ = fives(st)
    br = st.get("bot_ring") or {}
    if fv and br:
        due = sorted((float(v), int(k)) for k, v in br.items() if now >= float(v))
        for _, seat in due:
            if st["players"][seat]["out"]:
                continue
            fv2, _ = fives(st)
            if fv2:
                _do_ring(st, seat, now, secs, rng)
                changed = True
                break
            st["bot_ring"] = {}
            changed = True
            break
    if st["phase"] != "playing":
        return changed
    # v1.9.9 — 예약 공개 시각 전에는 아무도 다음 카드를 뒤집지 않는다 (공개 순간을 양쪽이 함께 본다)
    if _reveal_due(st, now):
        return changed
    # 2) flipping turn: bots pace themselves, humans time out
    #    합계 5 보호 창(five_at ~ five_at + BELL_WINDOW) 동안에는 아무도 다음 카드를
    #    뒤집지 않는다. 사람이 보고 벨을 누를 시간을 확보한다.
    t = st.get("turn")
    if t is not None and _can_flip(st["players"][t]):
        five_at = st.get("five_at") or 0.0
        in_window = five_at > 0.0 and now < five_at + BELL_WINDOW
        if is_auto(st, t):
            if in_window:
                return changed
            if not st.get("bot_due"):
                st["bot_due"] = now + rng.uniform(0.55, 1.05)
                changed = True
            elif now >= st["bot_due"]:
                _do_flip(st, t, now, secs, rng)
                changed = True
        elif st.get("deadline") and now >= st["deadline"]:
            if in_window:
                st["deadline"] = five_at + BELL_WINDOW
                changed = True
            else:
                _do_flip(st, t, now, secs, rng)
                changed = True
    return changed


def _vis_top_index(st, seat_idx, pending):
    p = st["players"][seat_idx]
    pl = p["pile"]
    if not pl:
        return -1
    if pending and seat_idx == st.get("reveal_seat") and len(pl) >= 1:
        return len(pl) - 2
    return len(pl) - 1


def _visible_sums(st, pending):
    """공개된(예약 대기 중인 카드 앞면은 빼고) 테이블 과일 합계."""
    tot = {f: 0 for f in FRUITS}
    for i, p in enumerate(st["players"]):
        if p["out"] or not p["pile"]:
            continue
        ti = _vis_top_index(st, i, pending)
        if ti < 0:
            continue
        f, n = CARDS[p["pile"][ti]]
        tot[f] += n
    return tot


def view(st, seat, now=None):
    v = base_view(st, seat)
    rev_at = int(st.get("reveal_at_ms") or 0)
    now_ms = _now_ms(now) if now is not None else None
    # v1.9.9 — now 가 없으면(단위 테스트의 구식 호출) 예약 대기 없음으로 본다
    pending = bool(rev_at and now_ms is not None and now_ms < rev_at)
    if pending:
        tot = _visible_sums(st, True)
        fv = {f: x for f, x in tot.items() if x == 5}
    else:
        fv, tot = fives(st)
    v["game"] = "halli"
    v["fives"] = fv
    v["totals"] = tot
    v["seat"] = seat
    v["startCards"] = int(st.get("start_cards", 56) or 56)
    v["startWanted"] = int(st.get("start_wanted", v["startCards"]) or v["startCards"])
    v["startCounts"] = list(st.get("start_counts") or [v["startCards"]] * len(st["players"]))
    v["startClamped"] = bool(st.get("start_clamped", False))
    v["tableRev"] = int(st.get("table_rev", 0))
    v["fiveAt"] = 0.0 if pending else float(st.get("five_at") or 0.0)
    v["revealAtMs"] = rev_at if pending else 0
    # v2.0.0 — 카드 여는 연출 설정 ('on': 3D 플립 / 'off': 예약 시각에 즉시 표시)
    v["flipAnim"] = ("off" if str((st.get("settings") or {}).get("flipAnim", "on")) == "off" else "on")
    v["pending"] = (
        {
            "seat": st.get("reveal_seat"),
            "rev": int(st.get("reveal_rev", 0)),
            "card": list(st.get("reveal_card")) if st.get("reveal_card") else None,
            "revealAtMs": rev_at,
        }
        if pending
        else None
    )
    v["lastRing"] = st.get("last_ring")
    v["fsCount"] = int(st.get("fs_count", 0))
    try:
        v["turnSecs"] = int(st["turn_secs"]) if st.get("turn_secs") is not None else int((st.get("settings") or {}).get("turnSecs", 6) or 6)
    except Exception:
        v["turnSecs"] = 6
    v["timerTotal"] = v["turnSecs"]
    v["players"] = []
    for i, p in enumerate(st["players"]):
        ti = _vis_top_index(st, i, pending)
        v["players"].append(
            {
                "name": p["name"],
                "bot": p["bot"],
                "out": p["out"],
                "deck": len(p["deck"]),
                "pile": ti + 1,
                "top": _card(p["pile"][ti]) if ti >= 0 else None,
                "combo": p.get("combo", 0),
                "best": p.get("best", 0),
                "rings": p.get("rings", 0),
                "wrong": p.get("wrong", 0),
                "isTurn": st.get("turn") == i,
                "auto": is_auto(st, i),
                "pending": bool(pending and i == st.get("reveal_seat")),
            }
        )
    return v
