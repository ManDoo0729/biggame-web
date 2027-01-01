"""《빅게임》 백엔드 — 코인·상점·가챠·아바타·백업 API 라우트 (routes_econ.py · v2.6.0 코드 대분리)

Blueprint `bp` — 코인·상점 상태, 캡슐 가챠, 소품 구매, 아바타 장착, 일일 출석, 닉네임·스냅샷 백업·복원 라우트.
"""

from flask import Blueprint, jsonify
import economy
import gacha
import json
import random
import shop_data
import time
from app_core import _profile_payload, body, db, err, ident

bp = Blueprint('econ', __name__)


def _econ_response(conn, uid, now, extra=None):
    """경제·상점 응답 공통 봉투 — economy · profile · 서명 토큰(localStorage 자동 백업) · 카탈로그."""
    payload = {
        "ok": True,
        "economy": economy.economy_payload(conn, uid, now),
        "profile": _profile_payload(conn, uid),
        "token": economy.snapshot_token(conn, uid, now),
        "shop": shop_data.public_catalog(),
    }
    if extra:
        payload.update(extra)
    return payload


@bp.get("/api/shop/state")
def api_shop_state():
    """내 코인·아바타·보유 소품 + 상점·뽑기 카탈로그."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    try:
        conn.execute("BEGIN IMMEDIATE")
        payload = _econ_response(conn, uid, now)
        conn.commit()
    except Exception:
        conn.rollback()
        return err("상점 정보를 불러오지 못했어요", 500)
    finally:
        conn.close()
    return jsonify(payload)


@bp.post("/api/gacha")
def api_gacha():
    """캡슐 뽑기 — 1회 30코인 / 5연 120코인 / 10연 200코인 · 중복 자동 환급 · 실패 시 전액 롤백."""
    uid, role, guest = ident()
    d = body()
    try:
        count = int(d.get("count") or 1)
    except Exception:
        count = 1
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = gacha.pull(conn, uid, count, random.Random(), now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return jsonify(res), 400
        payload = _econ_response(conn, uid, now, {
            "results": res["results"],
            "count": res["count"],
            "cost": res["cost"],
            "refund": res["refund"],
        })
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("뽑기 처리 중 문제가 생겼어요 — 코인은 그대로예요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/shop/buy")
def api_shop_buy():
    """상점 직접 구매 (v2.7.0) — 일반(N) 등급 전체 + 히든 유니콘(1,000코인)만 허용.
    R/SR/SSR/UR 은 뽑기 전용으로 서버에서도 거부한다. 잔액 부족·중복 구매 거부."""
    uid, role, guest = ident()
    d = body()
    slot = d.get("slot")
    item_id = d.get("id")
    item = shop_data.get_item(slot, item_id) if isinstance(slot, str) and isinstance(item_id, str) else None
    if item is None:
        return err("알 수 없는 아이템입니다", 404)
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        acc = economy.account_dict(economy.ensure_account(conn, uid, now))
        if item["free"]:
            conn.rollback()
            conn.close()
            return err("기본으로 주는 아이템이에요", 400)
        if not item.get("buyable"):
            conn.rollback()
            conn.close()
            return err("뽑기 전용 아이템이에요 — 가챠에서만 얻을 수 있어요", 403)
        if item["key"] in acc["owned"]:
            conn.rollback()
            conn.close()
            return err("이미 보유한 아이템이에요", 409)
        if acc["coins"] < item["price"]:
            conn.rollback()
            conn.close()
            return jsonify({"ok": False, "error": "코인이 부족해요", "need": item["price"] - acc["coins"],
                            "price": item["price"], "coins": acc["coins"]}), 400
        owned = acc["owned"] + [item["key"]]
        conn.execute(
            "UPDATE economy SET coins=coins-?, owned=?, updated_at=? WHERE user_id=?",
            (item["price"], json.dumps(owned, ensure_ascii=False), now, uid),
        )
        extra = {"bought": item["key"]}
        if item["rarity"] == "HYR":
            # v2.7.0 — 히든 구매 순간 ??? → HYR! 정체 공개 연출용 정보
            extra["reveal"] = {"key": item["key"], "name": item["name"],
                              "from": shop_data.HYR_MYSTERY_LABEL, "to": "HYR"}
        payload = _econ_response(conn, uid, now, extra)
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("구매 처리 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/avatar")
def api_avatar_set():
    """아바타 장착/해제 — 보유한 아이템만 장착할 수 있다. {slot, id} 또는 {skin, hat, face, acc}."""
    uid, role, guest = ident()
    d = body()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        acc = economy.account_dict(economy.ensure_account(conn, uid, now))
        cur = economy.avatar_of(acc)
        if "slot" in d and "id" in d:
            slot = d.get("slot")
            if slot not in shop_data.SLOTS:
                conn.rollback()
                conn.close()
                return err("알 수 없는 슬롯입니다", 400)
            cur[slot] = d.get("id")
        else:
            for slot in shop_data.SLOTS:
                if slot in d and d.get(slot) is not None:
                    cur[slot] = d.get(slot)
        for slot in shop_data.SLOTS:
            want = cur.get(slot)
            it = shop_data.get_item(slot, want) if isinstance(want, str) else None
            if it is None:
                cur[slot] = shop_data.DEFAULT_AVATAR[slot]
            elif not shop_data.is_owned(acc["owned"], slot, want):
                conn.rollback()
                conn.close()
                return err("아직 보유하지 않은 아이템이에요", 403)
        av = shop_data.avatar_owned(acc["owned"], cur)
        conn.execute(
            "UPDATE economy SET skin=?, hat=?, face=?, acc=?, bg=?, updated_at=? WHERE user_id=?",
            (av["skin"], av["hat"], av["face"], av["acc"], av["bg"], now, uid),
        )
        payload = _econ_response(conn, uid, now, {"avatar": av})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("아바타 저장 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/welcome")
def api_welcome():
    """v2.9.0 첫 접속 입구 — 닉네임 설정 + 시작 캐릭터(곰·토끼·병아리·고양이) 장착을 한 번에.
    닉네임을 한 번도 정하지 않은 계정에서만 동작한다 (이미 시작한 계정은 409)."""
    uid, role, guest = ident()
    d = body()
    name, e = economy.validate_nickname(d.get("name"))
    if e:
        return err(e, 400)
    starter = d.get("starter") or d.get("skin") or "bear"
    if not isinstance(starter, str) or starter not in shop_data.STARTER_SKINS:
        return err("알 수 없는 캐릭터입니다", 400)
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        economy.ensure_account(conn, uid, now)
        prow = conn.execute("SELECT nickname FROM profiles WHERE user_id=?", (uid,)).fetchone()
        if prow is not None and prow["nickname"]:
            conn.rollback()
            conn.close()
            return err("이미 시작한 계정이에요 — 닉네임은 상점의 내 캐릭터에서 바꿀 수 있어요", 409)
        res = economy.apply_welcome(conn, uid, name, starter, now)
        payload = _econ_response(conn, uid, now, {"name": name, "starter": res["starter"], "avatar": res["avatar"]})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("시작 정보를 저장하지 못했어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/daily")
def api_daily():
    """일일 출석 보상 +100코인 (KST 하루 1회)."""
    uid, role, guest = ident()
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.claim_daily(conn, uid, now)
        payload = _econ_response(conn, uid, now, {
            "granted": res["granted"], "duplicate": res["duplicate"], "day": res["day"],
        })
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("출석 보상 처리 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/profile/nickname")
def api_profile_nickname():
    """닉네임(아이디) 설정 — 2~12자 한글·영문·숫자 · 공백 정리 · 금칙어 필터."""
    uid, role, guest = ident()
    d = body()
    name, e = economy.validate_nickname(d.get("name"))
    if e:
        return err(e, 400)
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        economy.apply_nickname(conn, uid, name, now)
        economy.ensure_account(conn, uid, now)
        conn.execute("UPDATE economy SET updated_at=? WHERE user_id=?", (now, uid))
        payload = _econ_response(conn, uid, now, {"name": name})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("닉네임 저장 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/profile/sync")
def api_profile_sync():
    """접속 즉시 자동 복원 — 브라우저 localStorage 의 서명 스냅샷을 검증해 서버가 비었으면 100% 되살린다."""
    uid, role, guest = ident()
    d = body()
    token = d.get("token") or d.get("code") or ""
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.sync_snapshot(conn, uid, token, now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return err(res.get("error") or "백업 코드가 올바르지 않아요", 400)
        payload = _econ_response(conn, uid, now, {"restored": bool(res.get("restored"))})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("복원 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)


@bp.post("/api/profile/restore")
def api_profile_restore():
    """[백업 코드 불러오기] — 새 기기·새 계정(uid)에도 서명이 맞는 백업 코드면 그대로 복원."""
    uid, role, guest = ident()
    d = body()
    code = d.get("code") or d.get("token") or ""
    now = time.time()
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        res = economy.restore_backup(conn, uid, code, now)
        if not res.get("ok"):
            conn.rollback()
            conn.close()
            return err(res.get("error") or "백업 코드가 올바르지 않아요", 400)
        payload = _econ_response(conn, uid, now, {"restored": True})
        conn.commit()
    except Exception:
        conn.rollback()
        conn.close()
        return err("복원 중 문제가 생겼어요", 500)
    conn.close()
    return jsonify(payload)
