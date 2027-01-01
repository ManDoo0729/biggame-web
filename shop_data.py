"""《빅게임》 v2.9.0 — 캐릭터·소품·배경 카탈로그 단일 창구 (shop_data.py)

캐릭터 21종 (일반 N 7 · 레어 R 5 · 에픽 SR 4 · 전설 SSR 3 · 신화 UR 1 · 히든 HYR 1) ·
소품 3슬롯(hat/face/acc) · 배경 슬롯(bg) 5종 · 등급(N/R/SR/SSR/UR/HYR) ·
뽑기 확률표(R 65 / SR 24 / SSR 8.5 / UR 2 / HYR 0.5) · 중복 환급표 · 상점 가격을 이 파일 하나에서만 정의한다.
모든 그래픽은 프론트 js/avatar.js 의 순수 경량 SVG 로 그린다 (이미지·외부 폰트 파일 0개).

■ v2.7.0 규칙
· 가챠 풀에는 일반(N) 등급이 없다 — R/SR/SSR/UR/HYR 만 등장 (확률 합 100%).
· 상점 코인 구매는 "일반(N) 등급 전체 + 히든 유니콘(skin:celestial_unicorn, 1,000코인)" 만 허용.
  R/SR/SSR/UR 캐릭터·소품·상위 배경은 전부 뽑기 전용(buyable=False) — 서버 /api/shop/buy 가 거부한다.
· 히든(HYR)은 보유 전에는 등급 배지가 "??? · 측정 불가"로 보이고, 보유(구매·뽑기) 후 "HYR"로 공개된다.
· fox · shiba 는 v2.7.0 에서 제거 — 옛 DB 의 owned/장착값은 normalize_owned / avatar_owned 가 안전 정규화.
"""

SLOTS = ("skin", "hat", "face", "acc", "bg")
SLOT_LABELS = {"skin": "캐릭터", "hat": "모자", "face": "안경", "acc": "효과", "bg": "배경"}
DEFAULT_AVATAR = {"skin": "bear", "hat": "none", "face": "none", "acc": "none", "bg": "classic_wood"}

# v2.9.0 — 첫 접속 입구에서 고를 수 있는 기본 4종 (곰·토끼·병아리·고양이).
# STARTER_GIFT: 원래 40코인 일반(N) 캐릭터지만 첫 접속 선물로 무료 보유 처리하는 2종.
STARTER_SKINS = ("bear", "bunny", "chick", "cat")
STARTER_GIFT = ("bunny", "cat")

RARITY_ORDER = ("N", "R", "SR", "SSR", "UR", "HYR")
GACHA_ORDER = ("R", "SR", "SSR", "UR", "HYR")
HYR_MYSTERY_LABEL = "??? · 측정 불가"
RARITY_META = {
    "N": {"label": "일반", "stars": 1, "color": "#8E9AA6", "hidden": False},
    "R": {"label": "레어", "stars": 2, "color": "#3E8ED0", "hidden": False},
    "SR": {"label": "에픽", "stars": 3, "color": "#9B5DE5", "hidden": False},
    "SSR": {"label": "전설", "stars": 4, "color": "#E8A020", "hidden": False},
    "UR": {"label": "신화", "stars": 5, "color": "#E85FC0", "hidden": False},
    "HYR": {"label": "히든", "stars": 6, "color": "#7C5CFF", "hidden": True,
            "mysteryLabel": HYR_MYSTERY_LABEL},
}

# 가챠 확률 (합 100%) — 일반 N 등급은 뽑기 풀 제외
GACHA_RATES = {"R": 65.0, "SR": 24.0, "SSR": 8.5, "UR": 2.0, "HYR": 0.5}
GACHA_COST_1 = 30
GACHA_COST_5 = 120             # 5연 20% 할인 (150 → 120) · R+ 1개 확정 (N 이 없으므로 자동)
GACHA_COST_10 = 200            # 10연 33% 할인 (300 → 200) · SR+ 1개 확정
GACHA_DISCOUNT = {"five": 20, "ten": 33}
GACHA_GUARANTEE = {"5": "R", "10": "SR"}
# 중복 뽑기 자동 환급 코인
REFUND = {"N": 0, "R": 10, "SR": 25, "SSR": 50, "UR": 100, "HYR": 200}

# 상점 판매 예외 — 히든 유니콘만 일반 등급이 아닌데도 코인 구매 가능
SHOP_SPECIAL = ("skin:celestial_unicorn",)
HYR_PRICE = 1000

# ---------------------------------------------------------------- 카탈로그
# price 0 · free=True 는 처음부터 무료 보유 (기본 곰 · '없음' 소품 · 클래식 우드 배경)
# 일반(N)은 상점 코인 구매 가능(40~80코인), R/SR/SSR/UR 은 가챠 전용(price 0 · buyable False).
SKINS = [
    # ---- 일반 (N) 7종 — 상점 구매 가능 (bear·chick 은 기본 무료) ----
    {"id": "bear", "name": "곰", "rarity": "N", "price": 0, "free": True},
    # v2.9.0 — 첫 접속 입구(캐릭터 선택)의 기본 무료 캐릭터 '병아리' 추가
    {"id": "chick", "name": "병아리", "rarity": "N", "price": 0, "free": True},
    {"id": "cat", "name": "고양이", "rarity": "N", "price": 40, "free": False},
    {"id": "bunny", "name": "토끼", "rarity": "N", "price": 40, "free": False},
    {"id": "penguin", "name": "펭귄", "rarity": "N", "price": 60, "free": False},
    {"id": "panda", "name": "판다", "rarity": "N", "price": 60, "free": False},
    {"id": "gold_bear", "name": "황금 곰", "rarity": "N", "price": 80, "free": False},
    # ---- 레어 (R) 5종 — 가챠 전용 ----
    {"id": "otter", "name": "수달", "rarity": "R", "price": 0, "free": False},
    {"id": "red_panda", "name": "레서판다", "rarity": "R", "price": 0, "free": False},
    {"id": "hamster", "name": "햄스터", "rarity": "R", "price": 0, "free": False},
    {"id": "owl", "name": "올빼미", "rarity": "R", "price": 0, "free": False},
    {"id": "sheep", "name": "양", "rarity": "R", "price": 0, "free": False},
    # ---- 에픽 (SR) 4종 — 가챠 전용 ----
    {"id": "white_tiger", "name": "백호", "rarity": "SR", "price": 0, "free": False},
    {"id": "baby_deer", "name": "아기 사슴", "rarity": "SR", "price": 0, "free": False},
    {"id": "baby_dragon", "name": "아기 용", "rarity": "SR", "price": 0, "free": False},
    {"id": "koala", "name": "코알라", "rarity": "SR", "price": 0, "free": False},
    # ---- 전설 (SSR) 3종 — 가챠 전용 ----
    {"id": "golden_lion", "name": "황금 사자", "rarity": "SSR", "price": 0, "free": False},
    {"id": "baby_phoenix", "name": "아기 불사조", "rarity": "SSR", "price": 0, "free": False},
    {"id": "celestial_dragon", "name": "백룡", "rarity": "SSR", "price": 0, "free": False},
    # ---- 신화 (UR) 1종 — 가챠 전용 ----
    {"id": "starlight_dragon", "name": "별빛 드래곤", "rarity": "UR", "price": 0, "free": False},
    # ---- 히든 특수 (HYR) 1종 — 상점 1,000코인 + 가챠 0.5% ----
    {"id": "celestial_unicorn", "name": "천상 유니콘", "rarity": "HYR", "price": HYR_PRICE, "free": False},
]

HATS = [
    # 기존 소품 — 전부 일반(N) · 상점 구매 가능
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "party_hat", "name": "고깔 모자", "rarity": "N", "price": 40, "free": False},
    {"id": "beret", "name": "베레모", "rarity": "N", "price": 50, "free": False},
    {"id": "cherry_ribbon", "name": "체리 리본", "rarity": "N", "price": 50, "free": False},
    {"id": "gold_crown", "name": "금 왕관", "rarity": "N", "price": 70, "free": False},
    {"id": "headphones", "name": "헤드폰", "rarity": "N", "price": 60, "free": False},
    {"id": "angel_halo", "name": "천사 링", "rarity": "N", "price": 80, "free": False},
    # v2.7.0 신규 소품 24종 중 모자 7종 — 가챠 전용
    {"id": "gold_banana_hat", "name": "금박 바나나 모자", "rarity": "R", "price": 0, "free": False},
    {"id": "chicken_crown", "name": "치킨 왕관", "rarity": "R", "price": 0, "free": False},
    {"id": "sushi_salmon_hat", "name": "연어초밥 모자", "rarity": "R", "price": 0, "free": False},
    {"id": "croissant_hat", "name": "크루아상 모자", "rarity": "SR", "price": 0, "free": False},
    {"id": "baroque_wig", "name": "바로크 가발", "rarity": "SR", "price": 0, "free": False},
    {"id": "strawberry_beret", "name": "딸기 베레모", "rarity": "SR", "price": 0, "free": False},
    {"id": "royal_wizard_hat", "name": "로열 마법사 모자", "rarity": "UR", "price": 0, "free": False},
]

FACES = [
    # 기존 소품 — 전부 일반(N) · 상점 구매 가능
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "blush", "name": "볼터치", "rarity": "N", "price": 40, "free": False},
    {"id": "round_glasses", "name": "동그란 안경", "rarity": "N", "price": 40, "free": False},
    {"id": "retro_shades", "name": "레트로 선글라스", "rarity": "N", "price": 60, "free": False},
    {"id": "heart_shades", "name": "하트 선글라스", "rarity": "N", "price": 60, "free": False},
    # v2.7.0 신규 소품 24종 중 얼굴/안경 8종 — 가챠 전용
    {"id": "cucumber_goggles", "name": "오이팩 고글", "rarity": "R", "price": 0, "free": False},
    {"id": "monocle_mustache", "name": "모노클+콧수염", "rarity": "R", "price": 0, "free": False},
    {"id": "panda_sleep_mask", "name": "판다 수면안대", "rarity": "SR", "price": 0, "free": False},
    {"id": "blush_star_stickers", "name": "볼터치&별 스티커", "rarity": "SR", "price": 0, "free": False},
    {"id": "lobster_sunglasses", "name": "황금 랍스터 선글라스", "rarity": "SSR", "price": 0, "free": False},
    {"id": "pixel_shades", "name": "황금 픽셀 선글라스", "rarity": "SSR", "price": 0, "free": False},
    {"id": "heart_ruby_glasses", "name": "하트 루비 안경", "rarity": "SSR", "price": 0, "free": False},
    {"id": "diamond_pacifier", "name": "다이아 쪽쪽이", "rarity": "UR", "price": 0, "free": False},
]

ACCS = [
    # 기존 소품 — 전부 일반(N) · 상점 구매 가능
    {"id": "none", "name": "없음", "rarity": "N", "price": 0, "free": True},
    {"id": "bowtie", "name": "나비 넥타이", "rarity": "N", "price": 40, "free": False},
    {"id": "check_scarf", "name": "체크 머플러", "rarity": "N", "price": 40, "free": False},
    {"id": "sparkle_aura", "name": "반짝이 오라", "rarity": "N", "price": 60, "free": False},
    {"id": "cherry_blossom", "name": "벚꽃 이펙트", "rarity": "N", "price": 80, "free": False},
    # v2.7.0 신규 소품 24종 중 효과/오라 9종 — 가챠 전용
    {"id": "golden_spoon", "name": "황금 수저", "rarity": "R", "price": 0, "free": False},
    {"id": "gold_rubber_duck", "name": "24K 금 목욕 오리", "rarity": "SR", "price": 0, "free": False},
    {"id": "trophy_confetti", "name": "트로피 콘페티", "rarity": "SSR", "price": 0, "free": False},
    {"id": "gold_taiyaki_halo", "name": "황금 붕어빵 헤일로", "rarity": "SSR", "price": 0, "free": False},
    {"id": "tiny_angel_wings", "name": "천사 날개", "rarity": "SSR", "price": 0, "free": False},
    {"id": "jeweled_boba_aura", "name": "보석 버블티 오라", "rarity": "UR", "price": 0, "free": False},
    {"id": "money_rain", "name": "돈벼락&금화 비", "rarity": "UR", "price": 0, "free": False},
    {"id": "rainbow_star_trail", "name": "무지개 별 궤적", "rarity": "UR", "price": 0, "free": False},
    {"id": "galaxy_pearl_rings", "name": "은하 진주 링", "rarity": "UR", "price": 0, "free": False},
]

BGS = [
    # v2.7.0 신규 배경 5종 — 클래식 우드 무료 기본, 나머지는 가챠 전용
    {"id": "classic_wood", "name": "클래식 우드", "rarity": "N", "price": 0, "free": True},
    {"id": "starry_night", "name": "별빛 밤하늘", "rarity": "R", "price": 0, "free": False},
    {"id": "cherry_blossom", "name": "벚꽃 피크닉", "rarity": "SR", "price": 0, "free": False},
    {"id": "ocean_emerald", "name": "에메랄드 바다", "rarity": "SR", "price": 0, "free": False},
    {"id": "gold_velvet", "name": "로열 골드 벨벳", "rarity": "UR", "price": 0, "free": False},
]

_BY_SLOT = {"skin": SKINS, "hat": HATS, "face": FACES, "acc": ACCS, "bg": BGS}


def item_key(slot, item_id):
    return "%s:%s" % (slot, item_id)


def _buyable(slot, item_id, rarity, free):
    """상점 코인 구매 허용: 일반(N) 등급 전체 + 히든 유니콘(1,000코인) 만."""
    if free:
        return False
    k = item_key(slot, item_id)
    return rarity == "N" or k in SHOP_SPECIAL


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
            "buyable": _buyable(_slot, _it["id"], _it["rarity"], _it["free"]),
        }

# 뽑기 풀 — 일반(N) 등급과 무료 기본 아이템은 제외한 R/SR/SSR/UR/HYR 42종
POOL = [k for k, v in ITEMS.items() if not v["free"] and v["rarity"] in GACHA_ORDER]
POOL_BY_RARITY = {
    r: [k for k in POOL if ITEMS[k]["rarity"] == r] for r in GACHA_ORDER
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
    """보유 목록 정규화 — 없어진 아이템(옛 fox·shiba 등)과 무료 기본은 조용히 버린다."""
    out = []
    if isinstance(owned, (list, tuple)):
        for k in owned:
            if isinstance(k, str) and k in ITEMS and not ITEMS[k]["free"] and k not in out:
                out.append(k)
    return out


def normalize_avatar(raw):
    """어떤 값이 와도 유효한 {skin, hat, face, acc, bg} 로 정규화한다."""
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
        "gachaOrder": list(GACHA_ORDER),
        "rates": dict(GACHA_RATES),
        "costs": {"single": GACHA_COST_1, "five": GACHA_COST_5, "ten": GACHA_COST_10},
        "discount": dict(GACHA_DISCOUNT),
        "guarantee": dict(GACHA_GUARANTEE),
        "refund": dict(REFUND),
        "poolSize": len(POOL),
        "defaults": dict(DEFAULT_AVATAR),
        "slotLabels": dict(SLOT_LABELS),
        "hyrMystery": HYR_MYSTERY_LABEL,
        "shopSpecial": list(SHOP_SPECIAL),
        "items": [dict(ITEMS[k]) for k in POOL]
        # v2.9.0 — 일반(N) 등급은 무료 기본(곰·병아리·없음·클래식 우드)까지 전부 카탈로그에 포함
        + [dict(ITEMS[k]) for k, v in ITEMS.items() if v["rarity"] == "N"],
    }
