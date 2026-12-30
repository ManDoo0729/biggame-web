"""다빈치 코드 — 검정/흰색 0~11 + 조커 2장 = 총 26장, 상대 숨은 타일 숫자·조커를 추리한다."""
from collections import Counter
from game_common import new_state, fx, log, is_auto, set_turn, finish, base_view, seat_of, first_seat

NAME = "다빈치 코드"
TAG = "타일 추리 두뇌전"
DESC = "정렬된 상대 타일 사이를 읽고, 숨은 숫자·조커를 맞혀라"
ICON = "code"
COLOR = "#8C7AE6"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 30
RULES = [
    "검정·흰색 0~11 + 조커 2장, 총 26장이에요",
    "숫자는 오름차순 · 색은 보이고 숫자만 숨겨요",
    "처음 손에 조커가 있으면 시작 전에 놓을 자리를 정해요",
    "뽑은 조커는 원하는 자리에 끼워 넣을 수 있어요",
    "조커 자리를 정하기 전엔 상대에게 ?로 보여요",
    "내 차례: 타일 1장 뽑아 줄에 끼우고 추리!",
    "맞히면 계속 · 틀리면 뽑은 타일 공개 후 턴 넘김",
    "숨은 타일이 모두 공개되면 탈락! 마지막 생존자 승리",
]

JOKERS = ("BJ", "WJ")
ALL_TILES = [f"B{i}" for i in range(12)] + ["BJ"] + [f"W{i}" for i in range(12)] + ["WJ"]
WRONG_PAUSE = 2.0   # 추리가 틀렸을 때 뽑은 타일을 공개하고 보여 주는 시간(초)


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


def is_joker(t):
    return t in JOKERS


def tkey(t):
    """숫자 타일 정렬 키 (조커는 None — 조커는 어느 자리에나 놓을 수 있다)."""
    if is_joker(t):
        return None
    c = t[0]
    n = int(t[1:])
    return (n, 0 if c == "B" else 1)


def tnum(t):
    if is_joker(t):
        return None
    return int(t[1:])


def _sorted_ok(rack):
    last = None
    for t in rack:
        if is_joker(t):
            continue
        k = tkey(t)
        if last is not None and not (k > last):
            return False
        last = k
    return True


def _insert_idx(rack, tile):
    """오름차순(같은 숫자는 검정이 먼저)을 유지하는 삽입 위치. 조커는 None(아무 자리나 가능)."""
    if is_joker(tile):
        return None
    k = tkey(tile)
    for i, t in enumerate(rack):
        if is_joker(t):
            continue
        if tkey(t) > k:
            return i
    return len(rack)




SETTINGS = [
    {"id": "startTiles", "label": "시작 타일 수", "type": "choice", "options": [{"v": 0, "label": "자동 (4인은 3장)"}, {"v": 3, "label": "3장"}, {"v": 4, "label": "4장"}], "default": 0},
]


def new_game(players, rng, settings=None):
    from game_common import norm_settings
    st = new_state("davinci", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    deck = list(ALL_TILES)
    rng.shuffle(deck)
    n = len(players)
    chosen = int((st.get("settings") or {}).get("startTiles", 0) or 0)
    per = chosen if chosen in (3, 4) else (3 if n == 4 else 4)
    for i in range(n):
        rack = sorted(deck[i * per : (i + 1) * per], key=lambda t: (99, 0) if is_joker(t) else tkey(t))
        st["players"][i].update({"rack": rack, "rev": [False] * per, "out": False})
    rest = deck[n * per :]
    st["poolB"] = [t for t in rest if t[0] == "B"]
    st["poolW"] = [t for t in rest if t[0] == "W"]
    rng.shuffle(st["poolB"])
    rng.shuffle(st["poolW"])
    # v1.9.1 — 처음 손패에 조커가 있으면 게임을 시작하기 전에 모두 조커 위치부터 정한다.
    # (조커가 있는 사람은 'joker' 단계에서 자리를 고르고, 모두 끝나면 색이 그대로 보이는
    #  정상 차례(seat 0 · 뽑기)로 바로 들어간다. 그래야 첫 추리부터 색을 보고 맞힐 수 있다.)
    st["joker_pick"] = [sum(1 for t in p["rack"] if is_joker(t)) for p in st["players"]]
    st["setup"] = any(c > 0 for c in st["joker_pick"])
    # v2.6.0 — 선공 랜덤: 무작위 좌석에서 시계 방향으로 처음 만나는 조커 보유자(없으면 그 좌석)부터
    s0 = first_seat(rng, n)
    if st["setup"]:
        first = next((s0 + k) % n for k in range(n) if st["joker_pick"][(s0 + k) % n] > 0)
        st["turn"] = first
        st["step"] = "joker"
    else:
        st["turn"] = s0
        st["step"] = _turn_step(st, s0)
    st["drawn"] = None
    st["drawn_color"] = None
    st["drawn_idx"] = None
    st["guess_chain"] = 0
    st["guessed"] = False
    st["known_not"] = {}
    st["guess_log"] = []
    st["last_place"] = None
    st["penalty"] = None
    return st

def start(state, now, secs, rng):
    t = state.get("turn")
    if t is not None and state.get("phase") == "playing":
        set_turn(state, t, secs, now)


def _turn_step(st, seat):
    """차례를 시작할 때의 단계: 손에 든 조커를 아직 안 놓았으면 'joker', 아니면 'draw'."""
    jp = st.get("joker_pick") or []
    if seat is not None and 0 <= seat < len(jp) and jp[seat] > 0:
        return "joker"
    return "draw" if (st.get("poolB") or st.get("poolW")) else "guess"


def place_slots_for(rack, tile):
    """타일을 줄에 끼울 수 있는 자리(0..len(rack)) 전체 — 조커는 어느 자리나, 숫자는 정렬을 지키는 자리,
    옆에 조커가 있으면 조커 양옆 모두 가능한 자리를 돌려준다."""
    if tile is None:
        return []
    out = []
    for i in range(len(rack) + 1):
        if _sorted_ok(rack[:i] + [tile] + rack[i:]):
            out.append(i)
    return out


def _remap_on_move(st, seat, ji, idx):
    """seat 줄에서 ji번 타일을 빼서 idx(빼고 난 줄 기준)에 다시 끼운다 — 기억된 추리 기록 위치를 맞춘다."""
    def shift(kk):
        # v1.8.1 — 조커 타일 자체에 붙은 기록(추리 실패 ✗ 등)은 조커가 옮겨 간 자리(idx)로 따라간다
        if kk == ji:
            return idx
        if kk > ji:
            kk -= 1
        if kk >= idx:
            kk += 1
        return kk

    kn = st.get("known_not") or {}
    if kn:
        pre = f"{seat}:"
        nkn = {}
        for k, v in kn.items():
            if k.startswith(pre):
                try:
                    kk = int(k.split(":", 1)[1])
                except Exception:
                    kk = 0
                nkn[f"{seat}:{shift(kk)}"] = v
            else:
                nkn[k] = v
        st["known_not"] = nkn
    for e in st.get("guess_log", []) or []:
        if e.get("target") == seat and e.get("idx") is not None:
            e["idx"] = shift(e["idx"])
        if e.get("by") == seat and e.get("own") is not None:
            e["own"] = shift(e["own"])


def _remap_on_insert(st, seat, idx):
    """seat의 타일 줄에 새 타일이 idx에 들어가면 기억된 추리 기록의 위치를 한 칸씩 민다."""
    kn = st.get("known_not") or {}
    if kn:
        pre = f"{seat}:"
        nkn = {}
        for k, v in kn.items():
            if k.startswith(pre):
                try:
                    kk = int(k.split(":", 1)[1])
                except Exception:
                    kk = 0
                if kk >= idx:
                    kk += 1
                nkn[f"{seat}:{kk}"] = v
            else:
                nkn[k] = v
        st["known_not"] = nkn
    for e in st.get("guess_log", []) or []:
        if e.get("target") == seat and e.get("idx") is not None and e["idx"] >= idx:
            e["idx"] += 1
        if e.get("by") == seat and e.get("own") is not None and e["own"] >= idx:
            e["own"] += 1


def _push_guess(st, ent):
    gl = st.setdefault("guess_log", [])
    gl.append(ent)
    if len(gl) > 16:
        st["guess_log"] = gl[-16:]


def _next(st, now, secs, rng):
    n = len(st["players"])
    t = int(st.get("turn", 0))
    st["penalty"] = None
    for k in range(1, n + 1):
        j = (t + k) % n
        if not st["players"][j]["out"]:
            set_turn(st, j, secs, now)
            st["drawn"] = None
            st["drawn_color"] = None
            st["drawn_idx"] = None
            st["guess_chain"] = 0
            st["guessed"] = False
            st["drawn_idx"] = None
            st["step"] = _turn_step(st, j)
            return


def _check_out(st, seat, now):
    q = st["players"][seat]
    if q["out"]:
        return
    if all(q["rev"]):
        q["out"] = True
        fx(st, "out", seat=seat)
        log(st, f"{q['name']} 탈락! 숨은 타일이 모두 공개됐다")
        alive = [i for i, p in enumerate(st["players"]) if not p["out"]]
        if len(alive) <= 1:
            w = alive[0] if alive else seat
            finish(st, w, [w] + [i for i in range(len(st["players"])) if i != w], now)
            fx(st, "win", seat=w)
            log(st, f"{st['players'][w]['name']} 승리!")


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st.get("turn") != seat:
        return False, "당신의 차례가 아닙니다"
    p = st["players"][seat]
    if p["out"]:
        return False, "탈락했습니다"
    t = data.get("type")
    step = st.get("step")
    if t == "draw":
        if step != "draw":
            return False, "지금은 뽑을 차례가 아닙니다"
        col = data.get("color")
        if col not in ("B", "W"):
            return False, "검정 또는 흰색을 선택하세요"
        pool = st["poolB"] if col == "B" else st["poolW"]
        if not pool:
            return False, "그 색 타일이 남아 있지 않습니다"
        tile = pool.pop(rng.randrange(len(pool)))
        st["drawn"] = tile
        st["drawn_color"] = col
        st["drawn_idx"] = None
        # 뽑은 타일은 내 타일 줄의 가능한 자리[+]를 골라 직접 끼워 넣는다
        st["step"] = "place"
        st["deadline"] = (now + secs) if (secs and secs > 0 and not is_auto(st, seat)) else 0.0
        fx(st, "draw", seat=seat, color=col)
        log(st, f"{p['name']} {'검정' if col == 'B' else '흰색'} 타일 뽑기")
        return True, None
    if t == "joker":
        # 처음 손패에 조커가 있으면 자기 차례 첫 단계에서 조커를 놓을 자리를 고른다
        if step != "joker":
            return False, "지금은 조커를 놓을 차례가 아닙니다"
        jp = st.get("joker_pick") or []
        if seat >= len(jp) or jp[seat] <= 0:
            return False, "놓을 조커가 없습니다"
        rack = p["rack"]
        rev = p["rev"]
        ji = None
        for k, tt in enumerate(rack):
            if is_joker(tt) and not rev[k]:
                ji = k
                break
        if ji is None:
            st["joker_pick"][seat] = 0
            st["step"] = _turn_step(st, seat)
            return True, None
        try:
            idx = int(data.get("idx"))
        except Exception:
            return False, "조커 위치 오류"
        rest = rack[:ji] + rack[ji + 1 :]
        rest_rev = rev[:ji] + rev[ji + 1 :]
        if idx < 0:
            idx = 0
        if idx > len(rest):
            idx = len(rest)
        jok = rack[ji]
        p["rack"] = rest[:idx] + [jok] + rest[idx:]
        p["rev"] = rest_rev[:idx] + [rev[ji]] + rest_rev[idx:]
        _remap_on_move(st, seat, ji, idx)
        fx(st, "joker", seat=seat, idx=idx)
        log(st, f"{p['name']} 조커 위치 정하기")
        st["joker_pick"][seat] = jp[seat] - 1
        if st.get("setup"):
            # 아직 조커를 놓지 않은 좌석이 있으면 그 좌석으로, 모두 놓았으면 정상 게임 시작(seat 0 뽑기)
            n_pl = len(st["players"])
            nxt = None
            for k in range(n_pl):
                j = (seat + k) % n_pl
                if st["joker_pick"][j] > 0:
                    nxt = j
                    break
            if nxt is not None:
                set_turn(st, nxt, secs, now)
                st["step"] = "joker"
                st["deadline"] = (now + secs) if (secs and secs > 0 and not is_auto(st, nxt)) else 0.0
            else:
                st["setup"] = False
                set_turn(st, 0, secs, now)
                st["drawn"] = None
                st["drawn_color"] = None
                st["drawn_idx"] = None
                st["guess_chain"] = 0
                st["guessed"] = False
                st["step"] = _turn_step(st, 0)
                fx(st, "setup_done")
                log(st, "조커 자리 정하기 완료 — 게임 시작")
        else:
            st["step"] = _turn_step(st, seat)
            st["deadline"] = (now + secs) if (secs and secs > 0 and not is_auto(st, seat)) else 0.0
        return True, None
    if t == "place":
        if step != "place":
            return False, "지금은 배치할 차례가 아닙니다"
        tile = st["drawn"]
        if tile is None:
            return False, "뽑은 타일이 없습니다"
        try:
            idx = int(data.get("idx"))
        except Exception:
            return False, "배치 위치 오류"
        if idx < 0 or idx > len(p["rack"]):
            return False, "배치 위치 오류"
        nr = p["rack"][:idx] + [tile] + p["rack"][idx:]
        if not _sorted_ok(nr):
            return False, "정렬 순서가 맞지 않습니다 — 다시 배치하세요"
        p["rack"] = nr
        p["rev"] = p["rev"][:idx] + [False] + p["rev"][idx:]
        # keep remembered failed guesses / guess log attached to the same hidden slots
        _remap_on_insert(st, seat, idx)
        st["drawn"] = None
        st["drawn_idx"] = idx   # 방금 끼운(아직 숨은) 타일 위치 — 틀린 추리 때 이 자리를 공개한다
        st["step"] = "guess"
        st["deadline"] = (now + secs) if (secs and secs > 0 and not is_auto(st, seat)) else 0.0
        fx(st, "place", seat=seat, idx=idx, color=tile[0])
        st["last_place"] = {"seat": seat, "idx": idx, "revealed": False, "color": tile[0], "seq": st.get("seq", 0)}
        log(st, f"{p['name']} 타일 배치 완료")
        return True, None
    if t == "guess":
        if step == "place":
            return False, "먼저 뽑은 타일을 내 타일 줄에 놓아 주세요"
        if step != "guess":
            return False, "지금은 추리할 차례가 아닙니다"
        try:
            ts = int(data.get("seat"))
            ti = int(data.get("idx"))
        except Exception:
            return False, "추리 대상 오류"
        raw = data.get("num")
        guess_j = False
        if isinstance(raw, str) and raw.strip().upper() in ("J", "JOKER", "JC", "-", "─"):
            guess_j = True
            num = "J"
        elif raw is True:
            guess_j = True
            num = "J"
        else:
            try:
                num = int(raw)
            except Exception:
                return False, "추리 대상 오류"
            if not (0 <= num <= 11):
                return False, "숫자는 0~11 사이입니다"
        if ts == seat or not (0 <= ts < len(st["players"])):
            return False, "추리 대상 오류"
        q = st["players"][ts]
        if q["out"] or not (0 <= ti < len(q["rack"])) or q["rev"][ti]:
            return False, "숨겨진 타일이 아닙니다"
        real_tile = q["rack"][ti]
        real_j = is_joker(real_tile)
        hit = (guess_j and real_j) or ((not guess_j) and (not real_j) and tnum(real_tile) == num)
        st["guessed"] = True
        if hit:
            q["rev"][ti] = True
            fx(st, "reveal", seat=ts, idx=ti, tile=q["rack"][ti], by=seat, ok=True, num=num, target=ts, gidx=ti)
            _push_guess(
                st,
                {
                    "seq": st.get("seq", 0),
                    "by": seat,
                    "target": ts,
                    "idx": ti,
                    "num": num,
                    "ok": True,
                    "tile": q["rack"][ti],
                    "tt": q["rack"][ti],
                    "color": q["rack"][ti][0],
                    "own": None,
                },
            )
            log(st, f"{p['name']} 추리 성공! {q['name']}의 {'조커' if guess_j else num} 공개")
            st["guess_chain"] = st.get("guess_chain", 0) + 1
            _check_out(st, ts, now)
            if st["phase"] != "playing":
                return True, None
            st["deadline"] = (now + secs) if (secs and secs > 0 and not is_auto(st, seat)) else 0.0
            return True, None
        # 추리 실패: 이번 차례에 뽑은 타일을 공개한 채 올바른 정렬 위치에 넣고 턴 종료
        ent = {
            "seq": st.get("seq", 0),
            "by": seat,
            "target": ts,
            "idx": ti,
            "num": num,
            "ok": False,
            "tile": None,
            "tt": q["rack"][ti],
            "color": q["rack"][ti][0],
            "own": None,
        }
        placed_idx = st.get("drawn_idx")
        if placed_idx is not None and 0 <= placed_idx < len(p["rack"]):
            # 이미 내가 끼워 둔(숨긴) 뽑은 타일이 있다 — 틀렸으니 이 자리를 공개하고 턴 종료
            di = placed_idx
            dtile = p["rack"][di]
            if not p["rev"][di]:
                p["rev"][di] = True
            ent["own"] = di
            ent["tile"] = dtile
            fx(st, "reveal", seat=seat, idx=di, tile=dtile, by=seat, ok=False, num=num, target=ts, gidx=ti, own=di)
            st["last_place"] = {"seat": seat, "idx": di, "revealed": True, "tile": dtile, "color": dtile[0], "seq": st.get("seq", 0)}
        elif st.get("drawn") is not None:
            dtile = st["drawn"]
            di = _insert_idx(p["rack"], dtile)
            if di is None:
                di = rng.randrange(len(p["rack"]) + 1)
            p["rack"].insert(di, dtile)
            p["rev"].insert(di, True)
            _remap_on_insert(st, seat, di)
            ent["own"] = di
            ent["tile"] = dtile
            fx(st, "reveal", seat=seat, idx=di, tile=dtile, by=seat, ok=False, num=num, target=ts, gidx=ti, own=di)
            st["last_place"] = {"seat": seat, "idx": di, "revealed": True, "tile": dtile, "color": dtile[0], "seq": st.get("seq", 0)}
        else:
            fx(st, "fail", seat=seat, by=seat, num=num, target=ts, gidx=ti)
        _push_guess(st, ent)
        log(st, f"{p['name']} 추리 실패 — {'조커' if guess_j else num}이 아니다")
        kn = st.setdefault("known_not", {})
        kk = f"{ts}:{ti}"
        if num not in kn.setdefault(kk, []):
            kn[kk].append(num)
        # 추리가 틀리면 방금 뽑은 타일을 선명하게 보여 주고 WRONG_PAUSE(2초) 뒤 다음 사람 턴으로 넘긴다
        dtile = ent.get("tile") or st.get("drawn")
        dplaced = ent.get("own")
        st["penalty"] = {
            "seat": seat,
            "tile": dtile,
            "idx": dplaced,
            "at": float(now),
            "due": float(now) + WRONG_PAUSE,
            "secs": WRONG_PAUSE,
            "guess": num,
            "target": ts,
            "gidx": ti,
        }
        st["drawn"] = None
        st["drawn_color"] = None
        st["drawn_idx"] = None
        st["guess_chain"] = 0
        st["deadline"] = 0.0
        st["bot_due"] = 0.0
        _check_out(st, seat, now)
        if st["phase"] != "playing":
            st["penalty"] = None
            return True, None
        # turn 은 그대로 두고 penalty 가 끝나면 tick 이 _next 로 다음 사람에게 넘긴다
        return True, None
    if t == "stop":
        if step == "place":
            return False, "먼저 뽑은 타일을 내 타일 줄에 놓아 주세요"
        if step != "guess":
            return False, "지금은 멈출 수 없습니다"
        if not st.get("guessed") and _guess_options(st, seat):
            return False, "이번 차례에는 최소 한 번은 추리해야 합니다"
        # (예전 흐름 호환) 뽑은 타일이 아직 줄 밖에 있으면 숨긴 채 정렬 위치에 넣는다
        if st.get("drawn") is not None:
            dtile = st["drawn"]
            di = _insert_idx(p["rack"], dtile)
            if di is None:
                di = rng.randrange(len(p["rack"]) + 1)
            p["rack"].insert(di, dtile)
            p["rev"].insert(di, False)
            _remap_on_insert(st, seat, di)
            fx(st, "place", seat=seat, idx=di, color=dtile[0], hidden=True)
            st["last_place"] = {"seat": seat, "idx": di, "revealed": False, "color": dtile[0], "seq": st.get("seq", 0)}
            log(st, f"{p['name']} 뽑은 타일을 숨긴 채 정렬해 넣고 턴 종료")
        else:
            log(st, f"{p['name']} 추리를 멈추고 턴 종료")
        st["drawn"] = None
        st["drawn_color"] = None
        st["drawn_idx"] = None
        _next(st, now, secs, rng)
        return True, None
    return False, "알 수 없는 동작"


def _guess_options(st, seat):
    """봇이 고를 수 있는 추리 후보 (확률 내림차순). 후보 값 num 은 0~11 또는 "J"(조커)."""
    p = st["players"][seat]
    known = set(p["rack"])
    if st.get("drawn"):
        known.add(st["drawn"])
    for q in st["players"]:
        for i, t in enumerate(q["rack"]):
            if q["rev"][i]:
                known.add(t)
    unknown = [t for t in ALL_TILES if t not in known]
    total = len(unknown)
    if total == 0:
        return []
    unk_j = sum(1 for t in unknown if is_joker(t))
    opts = []
    for ts, q in enumerate(st["players"]):
        if ts == seat or q["out"]:
            continue
        rack = q["rack"]
        rev = q["rev"]
        for ti in range(len(rack)):
            if rev[ti]:
                continue
            # 타일 색(검정/흰색)은 모두에게 보인다 — 같은 색 후보만 확률에 넣는다
            color = rack[ti][0]
            lo = None
            hi = None
            for k in range(ti - 1, -1, -1):
                if rev[k] and not is_joker(rack[k]):
                    lo = rack[k]
                    break
            for k in range(ti + 1, len(rack)):
                if rev[k] and not is_joker(rack[k]):
                    hi = rack[k]
                    break
            loK = tkey(lo) if lo else None
            hiK = tkey(hi) if hi else None
            no_list = st.get("known_not", {}).get(f"{ts}:{ti}", [])
            cands = []
            joker_tile = "BJ" if color == "B" else "WJ"
            if "J" not in no_list and joker_tile in unknown:
                cands.append(("J", 1))
            for num in range(12):
                if num in no_list:
                    continue
                c = 0
                for t in unknown:
                    if is_joker(t) or tnum(t) != num or t[0] != color:
                        continue
                    k = tkey(t)
                    if loK is not None and not (k > loK):
                        continue
                    if hiK is not None and not (k < hiK):
                        continue
                    c += 1
                if c > 0:
                    cands.append((num, c))
            if not cands:
                continue
            for val, c in cands:
                opts.append((c / float(total), total, ts, ti, val))
    opts.sort(key=lambda x: (-x[0], x[1], x[2], x[3], 0 if x[4] == "J" else x[4] + 1))
    return opts


def bot_move(st, seat, now, secs, rng):
    p = st["players"][seat]
    if st.get("step") == "joker":
        rk = p["rack"]
        idx = rng.randrange(len(rk)) if rk else 0
        action(st, seat, {"type": "joker", "idx": idx}, now, secs, rng)
        return
    if st.get("step") == "draw":
        nb, nw = len(st["poolB"]), len(st["poolW"])
        if nb + nw == 0:
            st["step"] = "guess"
            return
        if nb == 0:
            col = "W"
        elif nw == 0:
            col = "B"
        else:
            col = "B" if rng.random() < nb / (nb + nw) else "W"
        action(st, seat, {"type": "draw", "color": col}, now, secs, rng)
        return
    if st.get("step") == "place":
        tile = st.get("drawn")
        if tile is None:
            st["step"] = "guess"
            return
        if is_joker(tile):
            idx = rng.randrange(len(p["rack"]) + 1)
        else:
            idx = _insert_idx(p["rack"], tile)
            if idx is None:
                idx = len(p["rack"])
        action(st, seat, {"type": "place", "idx": idx}, now, secs, rng)
        return
    if st.get("step") == "guess":
        opts = _guess_options(st, seat)
        chain = st.get("guess_chain", 0)
        must_guess = not st.get("guessed")
        if not opts:
            action(st, seat, {"type": "stop"}, now, secs, rng)
            return
        pr, _cl, ts, ti, num = opts[0]
        if not must_guess and chain >= 1 and (pr < 0.5 or chain >= 4):
            action(st, seat, {"type": "stop"}, now, secs, rng)
            return
        if not must_guess and chain == 0 and pr < 0.16 and rng.random() < 0.3:
            action(st, seat, {"type": "stop"}, now, secs, rng)
            return
        action(st, seat, {"type": "guess", "seat": ts, "idx": ti, "num": num}, now, secs, rng)
        return


def _auto_turn(st, seat, now, secs, rng):
    bot_move(st, seat, now, secs, rng)


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    pen = st.get("penalty")
    if pen:
        # 틀린 추리 — 뽑은 타일을 WRONG_PAUSE(2초) 보여 준 뒤 다음 사람 턴으로 넘긴다
        if now >= float(pen.get("due", 0)):
            _next(st, now, secs, rng)
            return True
        return False
    t = st.get("turn")
    if t is None:
        return False
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + rng.uniform(0.6, 1.0)
            return True
        if now >= st["bot_due"]:
            bot_move(st, t, now, secs, rng)
            return True
    elif st.get("deadline") and now >= st["deadline"]:
        _auto_turn(st, t, now, secs, rng)
        return True
    return False


def _joker_pending(st, i):
    """i번 좌석이 아직 처음 손패의 조커 위치를 정하지 않았는가 (joker_pick > 0)."""
    jp = st.get("joker_pick") or []
    return 0 <= i < len(jp) and int(jp[i] or 0) > 0


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "davinci"
    n_pl = len(st["players"])
    # v2.0.0 — 게임이 완전히 끝나면(phase == 'over') 내·상대 모든 타일을 앞면으로 공개한다.
    # (진행 중 playing 단계에서는 기존처럼 숨은 타일 숫자를 절대 내리지 않는다)
    over = st.get("phase") == "over"
    # v1.8.1 — 초기 조커 위치를 아직 정하지 않은 좌석의 숨은 타일은 다른 사람에게 색조차 보이지 않게 중립 마스킹("?")
    masked_seats = set() if over else set(i for i in range(n_pl) if i != seat and _joker_pending(st, i))
    pen = st.get("penalty")
    v["penalty"] = dict(pen) if pen else None
    v["pendingNext"] = bool(pen)
    if pen:
        # 타일 공개 연출 중에는 아무도 차례가 아니다 (입력 잠금)
        v["turn"] = None
        v["deadline"] = 0.0
    v["setup"] = bool(st.get("setup"))
    step_now = st.get("step")
    # 조커 배치 중이라는 사실 자체가 조커 보유를 들키게 하므로 다른 사람에게는 draw 단계처럼 보여 준다
    if step_now == "joker" and seat != st.get("turn"):
        step_now = "draw"
    v["step"] = step_now
    v["poolB"] = len(st["poolB"])
    v["poolW"] = len(st["poolW"])
    v["yourSeat"] = seat
    is_my_turn = seat is not None and seat == st.get("turn") and not pen
    v["drawn"] = st.get("drawn") if (is_my_turn and st.get("step") == "place") else None
    v["drawnIdx"] = st.get("drawn_idx") if is_my_turn else None
    v["jokerPick"] = 0
    v["placeSlots"] = []
    if is_my_turn and seat is not None and 0 <= seat < len(st["players"]):
        myrack = st["players"][seat]["rack"]
        if st.get("step") == "place" and st.get("drawn") is not None:
            v["placeSlots"] = place_slots_for(myrack, st["drawn"])
        elif st.get("step") == "joker":
            jp = st.get("joker_pick") or []
            v["jokerPick"] = int(jp[seat]) if seat < len(jp) else 0
            # 조커를 옮길 수 있는 최종 자리(0..len-1) 전부
            v["placeSlots"] = list(range(len(myrack))) if len(myrack) > 0 else [0]
    v["guessed"] = bool(st.get("guessed")) if is_my_turn else False
    v["guessChain"] = st.get("guess_chain", 0) if is_my_turn else 0
    lp = st.get("last_place")
    if lp:
        # 숨은 배치 위치는 색만 공개한다 — 숫자(타일 id)는 절대 내보내지 않는다
        lp_out = {
            "seat": lp.get("seat"),
            "idx": lp.get("idx"),
            "revealed": bool(lp.get("revealed")),
            "color": lp.get("color") or (lp.get("tile")[0] if lp.get("tile") else None),
            "seq": lp.get("seq", 0),
        }
        if lp.get("revealed") and lp.get("tile"):
            lp_out["tile"] = lp.get("tile")
        v["lastPlace"] = lp_out
    else:
        v["lastPlace"] = None
    gl = []
    for e in (st.get("guess_log", []) or [])[-8:]:
        item = {
            "n": e.get("seq", 0),
            "by": e["by"],
            "target": e["target"],
            "idx": e["idx"],
            "num": e["num"],
            "ok": bool(e["ok"]),
            "own": e.get("own"),
            "tile": e.get("tile"),
        }
        if e["target"] == seat:
            # 내 타일을 지목한 추리: 내가 아는 색과 타일 id로 정확히 그 타일을 짚을 수 있다
            item["tt"] = e.get("tt")
            item["color"] = e.get("color")
        gl.append(item)
    v["guessLog"] = gl
    v["lastGuess"] = gl[-1] if gl else None
    pl = []
    for i, p in enumerate(st["players"]):
        hidden = sum(1 for r in p["rev"] if not r)
        if i == seat:
            rack = [{"t": t, "r": p["rev"][k]} for k, t in enumerate(p["rack"])]
        elif over:
            # v2.0.0 — 종료 시 전원 타일 앞면 공개
            hidden = 0
            rack = [{"t": t, "r": True, "c": t[0], "no": []} for k, t in enumerate(p["rack"])]
        elif i in masked_seats:
            # 아직 조커 자리를 정하지 않은 좌석: 숨은 타일은 색·조커 여부 없이 중립 '?' (masked) 로만
            rack = []
            for k, t in enumerate(p["rack"]):
                if p["rev"][k]:
                    rack.append({"t": t, "r": True, "c": t[0], "no": list(st.get("known_not", {}).get(f"{i}:{k}", []))})
                else:
                    rack.append({
                        "t": None,
                        "r": False,
                        "c": "unknown",
                        "masked": True,
                        "label": "?",
                        "no": list(st.get("known_not", {}).get(f"{i}:{k}", [])),
                    })
        else:
            rack = [
                {
                    "t": (t if p["rev"][k] else None),
                    "r": p["rev"][k],
                    "c": t[0],  # 타일 색(검정/흰색)은 공식 규칙처럼 모두에게 보이고 숫자만 숨긴다
                    "no": list(st.get("known_not", {}).get(f"{i}:{k}", [])),
                }
                for k, t in enumerate(p["rack"])
            ]
        pl.append(
            {
                "name": p["name"],
                "bot": p["bot"],
                "auto": is_auto(st, i),
                "out": p["out"],
                "rack": rack,
                "hidden": hidden,
                "isTurn": (st.get("turn") == i) and not pen,
                "me": i == seat,
            }
        )
    v["players"] = pl
    # fx 의 'joker' 이벤트(조커 놓기)는 다른 사람에게 중립 'move' 로만 내려보낸다 (조커 보유·자리 비노출)
    fxs = []
    for e in (v.get("fx") or []):
        if e.get("k") == "joker" and e.get("seat") != seat:
            fxs.append({"n": e.get("n"), "k": "move", "seat": e.get("seat")})
        else:
            fxs.append(e)
    v["fx"] = fxs
    # 공용 로그의 'OO 조커 위치 정하기' 문구도 다른 사람에게는 가린다
    mypre = (st["players"][seat]["name"] + " ") if (seat is not None and 0 <= seat < n_pl) else None
    logs = []
    for line in (v.get("log") or []):
        if "조커 위치" in line and not (mypre is not None and line.startswith(mypre)):
            logs.append("타일 정리")
        else:
            logs.append(line)
    v["log"] = logs
    return v
