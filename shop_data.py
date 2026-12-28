"""《빅게임》 v2.1.0 — 캐릭터·소품 카탈로그 단일 창구 (shop_data.py)

동물 캐릭터 스킨 8종 · 장착 소품 3슬롯(hat/face/acc) · 등급(N/R/SR/SSR) ·
뽑기 확률표 · 중복 환급표 · 상점 가격을 이 파일 하나에서만 정의한다.
모든 그래픽은 프론트 js/avatar.js 의 순수 경량 SVG 로 그린다 (이미지·외부 폰트 파일 0개).
"""

SLOTS = ("skin", "hat", "face", "acc")
SLOT_LABELS = {"skin": "캐릭터", "hat": "모자", "face": "안경", "acc": "효과"}
DEFAULT_AVATAR = {"skin": "bear", "hat": "none", "face": "none", "acc": "none"}

RARITY_ORDER = ("N", "R", "SR", "SSR")
RARITY_META = {
    "N": {"label": "일반", "stars": 1, "color": "#8E9AA6"},
    "R": {"label": "레어", "stars": 2, "color": "#3E8ED0"},
    "SR": {"label": "에픽", "stars": 3, "color": "#9B5DE5"},
    "SSR": {"label": "전설", "stars": 4, "color": "#E8A020"},
}

# 가챠 확률 (합 100%) — N 60 / R 30 / SR 8 / SSR 2
GACHA_RATES = {"N": 60, "R": 30, "SR": 8, "SSR": 2}
GACHA_COST_1 = 100
GACHA_COST_5 = 450            # 5연 10% 할인 (500 → 450)
# 중복 뽑기 자동 환급 코인
REFUND = {"N": 30, "R": 60, "SR": 150, "SSR": 300}

# ---------------------------------------------------------------- 카탈로그
# price 0 · free=True 는 처음부터 무료 보유 (기본 곰 · '없음' 소품)
SKINS = [
    {"id": "bear", "name": "곰", "rarity": "N", "price": 0, "free": True},
    {"id": "cat", "name": "고양이", "rarity": "N", "price": 80, "free": False},
    {"id": "bunny", "name": "토끼", "rarity": "N", "price": 80, "free": False},
    {"id": "fox", "name": "여우", "rarity": "R", "price": 120, "free": False},
    {"id": "shiba", "name": "시바견", "rarity": "R", "price": 120, "free": False},
    {"id": "penguin", "name": "펭귄", "rarity": "R", "price": 120, "free": False},
    {"id": "panda", "name": "판다", "rarity": "SR", "price": 180, "free": False},
    {"id": "gold_bear", "name": "황금 곰", "rarity": "SSR", "price": 350, "free": False},
]
HATS = [
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "party_hat", "name": "고깔 모자", "rarity": "N", "price": 80, "free": False},
    {"id": "beret", "name": "베레모", "rarity": "R", "price": 100, "free": False},
    {"id": "cherry_ribbon", "name": "체리 리본", "rarity": "R", "price": 110, "free": False},
    {"id": "gold_crown", "name": "금 왕관", "rarity": "SR", "price": 150, "free": False},
    {"id": "headphones", "name": "헤드폰", "rarity": "SR", "price": 150, "free": False},
    {"id": "angel_halo", "name": "천사 링", "rarity": "SSR", "price": 300, "free": False},
]
FACES = [
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "blush", "name": "볼터치", "rarity": "N", "price": 50, "free": False},
    {"id": "round_glasses", "name": "동그란 안경", "rarity": "N", "price": 60, "free": False},
    {"id": "retro_shades", "name": "레트로 선글라스", "rarity": "R", "price": 120, "free": False},
    {"id": "heart_shades", "name": "하트 선글라스", "rarity": "SR", "price": 160, "free": False},
]
ACCS = [
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "bowtie", "name": "나비 넥타이", "rarity": "N", "price": 60, "free": False},
    {"id": "check_scarf", "name": "체크 머플러", "rarity": "N", "price": 80, "free": False},
    {"id": "sparkle_aura", "name": "반짝이 오라", "rarity": "SR", "price": 120, "free": False},
    {"id": "cherry_blossom", "name": "벚꽃 이펙트", "rarity": "SSR", "price": 280, "free": False},
]

_BY_SLOT = {"skin": SKINS, "hat": HATS, "face": FACES, "acc": ACCS}


def item_key(slot, item_id):
    return "%s:%s" % (slot, item_id)


# 전체 아이템 평탄화: key("slot:id") -> dict
ITEMS = {}
for _slot in SLOTS:
    for _it in _BY_SLOT[_slot]:
        ITEMS[item_key(_slot, _it["id"])] = {
            "key": item_key(_slot, _it["id"]),
            "slot": _slot,
            "id": _it["id"],
            "name": _it["name"],
            "rarity": _it["rarity"],
            "price": int(_it["price"]),
            "free": bool(_it["free"]),
        }

# 뽑기 풀 — 무료 기본 아이템(곰 · 없음)은 제외한 21종
POOL = [k for k, v in ITEMS.items() if not v["free"]]
POOL_BY_RARITY = {
    r: [k for k in POOL if ITEMS[k]["rarity"] == r] for r in RARITY_ORDER
}


def get_item(slot, item_id):
    return ITEMS.get(item_key(slot, item_id))


def get_key(key):
    return ITEMS.get(key)


def slot_items(slot):
    return [ITEMS[item_key(slot, it["id"])] for it in _BY_SLOT.get(slot, [])]


def default_key(slot):
    return item_key(slot, DEFAULT_AVATAR[slot])


def is_owned(owned, slot, item_id):
    """무료 기본 아이템은 항상 보유. owned 는 'slot:id' 키 목록."""
    it = get_item(slot, item_id)
    if it is None:
        return False
    if it["free"]:
        return True
    return item_key(slot, item_id) in (owned or [])


def normalize_owned(owned):
    out = []
    if isinstance(owned, (list, tuple)):
        for k in owned:
            if isinstance(k, str) and k in ITEMS and not ITEMS[k]["free"] and k not in out:
                out.append(k)
    return out


def normalize_avatar(raw):
    """어떤 값이 와도 유효한 {skin, hat, face, acc} 로 정규화한다."""
    raw = raw if isinstance(raw, dict) else {}
    out = {}
    for slot in SLOTS:
        val = raw.get(slot)
        it = get_item(slot, val) if isinstance(val, str) else None
        out[slot] = it["id"] if it is not None else DEFAULT_AVATAR[slot]
    return out


def avatar_owned(owned, avatar):
    """장착 중인 아바타가 실제로 보유한 아이템인지 확인하고, 아니면 기본값으로 되돌린다."""
    av = normalize_avatar(avatar)
    for slot in SLOTS:
        if not is_owned(owned, slot, av[slot]):
            av[slot] = DEFAULT_AVATAR[slot]
    return av


def public_catalog():
    """프론트에 내려 주는 상점·뽑기 카탈로그 (확률·가격·환급·아이템 목록)."""
    return {
        "rarities": RARITY_META,
        "rarityOrder": list(RARITY_ORDER),
        "rates": dict(GACHA_RATES),
        "costs": {"single": GACHA_COST_1, "five": GACHA_COST_5},
        "refund": dict(REFUND),
        "poolSize": len(POOL),
        "defaults": dict(DEFAULT_AVATAR),
        "slotLabels": dict(SLOT_LABELS),
        "items": [dict(ITEMS[k]) for k in POOL] + [
            dict(ITEMS[item_key(slot, DEFAULT_AVATAR[slot])]) for slot in SLOTS
        ],
    }
