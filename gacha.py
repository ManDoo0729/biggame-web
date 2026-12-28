"""《빅게임》 v2.1.0 — 캡슐 가챠 뽑기 (gacha.py)

· 1회 뽑기 100코인 / 5연 뽑기 450코인 (10% 할인)
· 등급 확률 N 60% · R 30% · SR 8% · SSR 2% (shop_data.GACHA_RATES)
· 이미 보유한 아이템이 나오면 등급별 자동 환급 (N +30 / R +60 / SR +150 / SSR +300)
· conn 은 호출자가 BEGIN IMMEDIATE 로 연 트랜잭션 — 중간에 예외가 나면 호출자가 rollback 하므로
  코인 차감·소품 변화가 통째로 되돌아간다 (롤백 안전 원자적 처리).
"""
import json
import random
import time

import economy
import shop_data


class GachaError(Exception):
    pass


def cost_for(count):
    if count == 1:
        return shop_data.GACHA_COST_1
    if count == 5:
        return shop_data.GACHA_COST_5
    return None


def roll_rarity(rng):
    """0~100 난수 하나로 등급 추첨 — 확률 합 100%."""
    r = rng.random() * 100.0
    acc = 0.0
    for rarity in shop_data.RARITY_ORDER:
        acc += shop_data.GACHA_RATES[rarity]
        if r < acc:
            return rarity
    return shop_data.RARITY_ORDER[-1]


def _store_owned(conn, uid, owned, now):
    """보유 목록 저장 (테스트에서 여기에 예외를 주입해 롤백 안전성을 검증한다)."""
    conn.execute(
        "UPDATE economy SET owned=?, updated_at=? WHERE user_id=?",
        (json.dumps(owned, ensure_ascii=False), now, uid),
    )


def pull(conn, uid, count=1, rng=None, now=None, hook=None):
    """뽑기 실행. 성공 {ok: True, results, cost, refund, coins, owned} / 실패 {ok: False, error...}."""
    now = time.time() if now is None else float(now)
    rng = rng if rng is not None else random.Random()
    cost = cost_for(count)
    if cost is None:
        return {"ok": False, "error": "뽑기는 1회 또는 5연만 할 수 있어요", "coins": economy.peek(conn, uid)["coins"]}
    row = economy.ensure_account(conn, uid, now)
    acc = economy.account_dict(row)
    if acc["coins"] < cost:
        return {
            "ok": False,
            "error": "코인이 부족해요",
            "need": cost - acc["coins"],
            "cost": cost,
            "coins": acc["coins"],
        }
    # 1) 뽑기 비용 차감 (같은 트랜잭션 — 뒤에서 실패하면 rollback)
    conn.execute("UPDATE economy SET coins=coins-?, updated_at=? WHERE user_id=?", (cost, now, uid))
    owned = list(acc["owned"])
    owned_set = set(owned)
    results = []
    refund_total = 0
    for i in range(count):
        rarity = roll_rarity(rng)
        cands = shop_data.POOL_BY_RARITY[rarity]
        if not cands:
            raise GachaError("뽑기 풀이 비어 있어요: " + rarity)
        key = rng.choice(cands)
        item = shop_data.ITEMS[key]
        dup = key in owned_set
        if dup:
            refund = int(shop_data.REFUND[rarity])
            refund_total += refund
        else:
            owned.append(key)
            owned_set.add(key)
            refund = 0
        results.append({
            "key": key,
            "slot": item["slot"],
            "id": item["id"],
            "name": item["name"],
            "rarity": rarity,
            "new": not dup,
            "refund": refund,
        })
        if hook:
            hook(i)
    # 2) 중복 환급 합산
    if refund_total:
        conn.execute("UPDATE economy SET coins=coins+? WHERE user_id=?", (refund_total, uid))
    # 3) 보유 목록 저장 — 여기서 예외가 나면 호출자 rollback 으로 차감·환급까지 통째로 원복
    _store_owned(conn, uid, owned, now)
    cur = conn.execute("SELECT coins FROM economy WHERE user_id=?", (uid,)).fetchone()
    return {
        "ok": True,
        "results": results,
        "count": count,
        "cost": cost,
        "refund": refund_total,
        "coins": int(cur["coins"]) if cur else 0,
        "owned": owned,
    }
