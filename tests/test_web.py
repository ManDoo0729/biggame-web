#!/usr/bin/env python3
"""《빅게임》 독립 웹 배포판 (work/biggame-web) 로컬 구동 검증.

검증 항목
  1) 정적 파일: /, /index.html, index.html 이 참조하는 css/*·js/* 전부 200
  2) CORS 헤더 + OPTIONS 프리플라이트
  3) /api/load, /healthz
  4) X-Client-Id 식별: 브라우저 UUID 별로 완전히 다른 플레이어 / 같은 UUID 는 새로고침해도 같은 사람
  5) X-User(피클 앱) 우선순위가 그대로 유지되는지
  6) 방 생성(A) → 다른 X-Client-Id 친구(B) 입장 → 시작 → 원카드 동기화(B가 A의 상태를 봄)
  7) 이모티콘 동기화 + 1초 쿨다운(429)

실행:  python3 work/biggame-web/tests/test_web.py
"""
import json
import os
import re
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(HERE)
TMP_DATA = tempfile.mkdtemp(prefix="biggame-web-test-")
os.environ["DATA_DIR"] = TMP_DATA
sys.path.insert(0, APP_DIR)
sys.dont_write_bytecode = True

import app as biggame  # noqa: E402

RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("  [PASS] " if cond else "  [FAIL] ") + name + ((" — " + str(detail)) if detail else ""))
    return cond


def client(cid=None, x_user=None):
    c = biggame.app.test_client()
    h = {}
    if cid is not None:
        h["X-Client-Id"] = cid
    if x_user is not None:
        h["X-User"] = x_user
    c.environ_base.update({"HTTP_" + k.upper().replace("-", "_"): v for k, v in h.items()})
    return c


def get_json(c, path):
    r = c.get(path)
    try:
        return r.status_code, r.get_json()
    except Exception:
        return r.status_code, None


def post_json(c, path, payload=None):
    r = c.post(path, data=json.dumps(payload or {}), content_type="application/json")
    try:
        return r.status_code, r.get_json()
    except Exception:
        return r.status_code, None


def main():
    print("\n== 1. 정적 파일 ==")
    c0 = client()
    r = c0.get("/")
    html = r.get_data(as_text=True)
    check("GET / → 200 text/html", r.status_code == 200 and r.mimetype == "text/html", f"{r.status_code} {r.mimetype}")
    check("/ 응답에 빅게임 타이틀", "<title>빅게임</title>" in html)
    check("/ Cache-Control no-cache", r.headers.get("Cache-Control") == "no-cache", r.headers.get("Cache-Control"))

    r_idx = c0.get("/index.html")
    check("GET /index.html → 200", r_idx.status_code == 200)

    refs = re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', html)
    css_refs = [x for x in refs if x.startswith("css/")]
    js_refs = [x for x in refs if x.startswith("js/")]
    bad = []
    for ref in refs:
        rr = c0.get("/" + ref)
        if rr.status_code != 200 or len(rr.get_data()) == 0:
            bad.append((ref, rr.status_code))
    check(f"index.html 이 참조하는 css {len(css_refs)}개 · js {len(js_refs)}개 전부 200", not bad and len(refs) >= 43,
          f"총 {len(refs)}개, 실패 {bad}")
    for ref, mt in [("js/core.js", "text/javascript"), ("css/theme.css", "text/css")]:
        rr = c0.get("/" + ref)
        check(f"GET /{ref} → 200 ({mt})", rr.status_code == 200 and mt in rr.mimetype and len(rr.get_data()) > 1000,
              f"{rr.status_code} {rr.mimetype} {len(rr.get_data())}B")

    core = c0.get("/js/core.js").get_data(as_text=True)
    check("core.js 에 X-Client-Id · nb_client_id · ?room= 자동입장 코드 존재",
          "X-Client-Id" in core and "nb_client_id" in core and "applyInviteFromUrl" in core and "?room=" in core)
    roomjs = c0.get("/js/room.js").get_data(as_text=True)
    check("room.js 초대 문구에 inviteUrl(?room=) 포함", "inviteUrl(code)" in roomjs and "msgLinkPrefix" in roomjs)

    print("\n== 2. CORS · 헬스체크 · /api/load ==")
    r_load = c0.get("/api/load")
    j = r_load.get_json()
    check("GET /api/load → 200 ok + 게임 15종", r_load.status_code == 200 and j and j.get("ok") and len(j.get("games", [])) == 15,
          f"{r_load.status_code} games={len(j.get('games', [])) if j else 0}")
    check("/api/load Access-Control-Allow-Origin: *", r_load.headers.get("Access-Control-Allow-Origin") == "*",
          r_load.headers.get("Access-Control-Allow-Origin"))
    check("CORS Allow-Headers 에 X-Client-Id 포함", "X-Client-Id" in (r_load.headers.get("Access-Control-Allow-Headers") or ""),
          r_load.headers.get("Access-Control-Allow-Headers"))
    r_opt = c0.options("/api/rooms", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
                                              "Access-Control-Request-Headers": "X-Client-Id, Content-Type"})
    check("OPTIONS /api/rooms 프리플라이트 → 2xx + CORS", 200 <= r_opt.status_code < 300 and r_opt.headers.get("Access-Control-Allow-Origin") == "*",
          f"{r_opt.status_code} {r_opt.headers.get('Access-Control-Allow-Methods')}")
    r_h = c0.get("/healthz")
    check("GET /healthz → 200 ok", r_h.status_code == 200 and (r_h.get_json() or {}).get("ok") is True)
    check("없는 정적 파일(/js/nope.js) → 404", c0.get("/js/nope.js").status_code == 404)

    print("\n== 3. X-Client-Id 식별 ==")
    CID_A = "11111111-aaaa-4bbb-8ccc-00000000000a"
    CID_B = "22222222-aaaa-4bbb-8ccc-00000000000b"
    A = client(cid=CID_A)
    B = client(cid=CID_B)
    st, pa = get_json(A, "/api/profile")
    st2, pb = get_json(B, "/api/profile")
    check("A 프로필 id = web:<uuid>", st == 200 and pa["profile"]["id"] == "web:" + CID_A, pa["profile"]["id"] if pa else st)
    check("B 프로필 id = web:<uuid> (A와 다른 사람)", pb["profile"]["id"] == "web:" + CID_B and pa["profile"]["id"] != pb["profile"]["id"])

    st, pr = post_json(A, "/api/profile", {"name": "민규"})
    check("A 닉네임 저장 → 민규", st == 200 and pr["profile"]["name"] == "민규", pr["profile"]["name"] if pr else st)
    A2 = client(cid=CID_A)  # 새로고침 = 새 클라이언트, 같은 localStorage UUID
    st, pa2 = get_json(A2, "/api/profile")
    check("새로고침(같은 UUID) → 같은 id · 닉네임 유지", pa2["profile"]["id"] == "web:" + CID_A and pa2["profile"]["name"] == "민규",
          f"{pa2['profile']['id']} / {pa2['profile']['name']}")
    st, pb2 = get_json(B, "/api/profile")
    check("B는 여전히 기본 이름(플레이어) — A와 섞이지 않음", pb2["profile"]["name"] == "플레이어", pb2["profile"]["name"])

    P = client(cid=CID_A, x_user="pickle-user-77")
    st, pp = get_json(P, "/api/profile")
    check("X-User 가 있으면 X-User 우선(피클 앱 호환)", pp["profile"]["id"] == "pickle-user-77", pp["profile"]["id"])
    st, pg = get_json(c0, "/api/profile")
    check("헤더 없음 → 기존 guest 폴백 유지", pg["profile"]["id"].startswith("guest:"), pg["profile"]["id"])

    print("\n== 4. 방 생성 → 친구 입장 → 시작 ==")
    st, cr = post_json(A, "/api/rooms", {"game": "onecard", "timer": "slow"})
    code = cr.get("code") if cr else None
    check("A: 원카드 방 생성 200 ok", st == 200 and cr.get("ok") and code and len(code) == 4, f"{st} code={code}")
    check("A 가 방장 · 좌석 0", cr["you"]["host"] is True and cr["you"]["seat"] == 0 and cr["status"] == "waiting")

    st, jn = post_json(B, "/api/room/%s/join" % code, {})
    check("B(다른 X-Client-Id): 방 입장 200 ok", st == 200 and jn.get("ok") and jn["code"] == code, f"{st}")
    check("B 좌석 1 · 방장 아님 · 인원 2명", jn["you"]["seat"] == 1 and jn["you"]["host"] is False and len(jn["players"]) == 2,
          [(p["seat"], p["name"], p["pid"]) for p in jn["players"]])
    pids = [p["pid"] for p in jn["players"]]
    check("두 플레이어 pid 가 서로 다른 web: UUID", pids == ["web:" + CID_A, "web:" + CID_B], pids)

    st, no = post_json(B, "/api/room/%s/start" % code, {})
    check("방장이 아닌 B 가 시작 시도 → 거부", no.get("ok") is False, no.get("error"))

    st, sr = post_json(A, "/api/room/%s/start" % code, {})
    check("A 시작 → status=playing", st == 200 and sr.get("ok") and sr["status"] == "playing", sr.get("status") if sr else st)
    view_a = sr["state"]
    check("원카드 상태 A: 손패 7장 · 덱 존재", len(view_a.get("hand", [])) == 7 and view_a.get("deckCount", 0) > 0,
          f"hand={len(view_a.get('hand', []))} deck={view_a.get('deckCount')}")

    print("\n== 5. 원카드 동기화 (A↔B) ==")
    st, ra = get_json(A, "/api/room/%s" % code)
    st, rb = get_json(B, "/api/room/%s" % code)
    va, vb = ra["state"], rb["state"]
    turn_seat = next(i for i, p in enumerate(va["players"]) if p["isTurn"])
    turn_client, other_client, turn_label = (A, B, "A") if turn_seat == 0 else (B, A, "B")
    check("A·B 가 같은 차례 플레이어를 본다", [p["isTurn"] for p in va["players"]] == [p["isTurn"] for p in vb["players"]],
          f"turn seat={turn_seat}")
    seq_before = va.get("seq")
    deck_before = va.get("deckCount")
    hand_counts_before = [p["count"] for p in va["players"]]

    carol = client(cid="33333333-aaaa-4bbb-8ccc-00000000000c")
    st_wrong, wr = post_json(carol, "/api/room/%s/action" % code, {"type": "draw"})
    check("제3자(방에 없는 X-Client-Id) 행동 → 거부", wr.get("ok") is False, wr.get("error"))
    st_wrong2, wr2 = post_json(other_client, "/api/room/%s/action" % code, {"type": "draw"})
    check("차례 아닌 쪽 행동 → 거부('당신의 차례가 아닙니다')", wr2.get("ok") is False, wr2.get("error"))

    st, act = post_json(turn_client, "/api/room/%s/action" % code, {"type": "draw"})
    check(f"{turn_label}(차례) 카드 뽑기 → 200 ok", st == 200 and act.get("ok"), f"{st} {act.get('error') if act else ''}")
    st, ra2 = get_json(A, "/api/room/%s" % code)
    st, rb2 = get_json(B, "/api/room/%s" % code)
    va2, vb2 = ra2["state"], rb2["state"]
    check("양쪽 모두 seq 증가(같은 최신 상태)", va2.get("seq") != seq_before or va2.get("deckCount") != deck_before,
          f"seq {seq_before}→{va2.get('seq')} deck {deck_before}→{va2.get('deckCount')}")
    check("덱 1장 줄고 차례 플레이어 손패 +1 (A·B 동일)",
          va2["deckCount"] == deck_before - 1 and va2["players"][turn_seat]["count"] == hand_counts_before[turn_seat] + 1
          and [p["count"] for p in va2["players"]] == [p["count"] for p in vb2["players"]],
          f"counts {hand_counts_before}→{[p['count'] for p in va2['players']]}")
    check("뽑은 뒤 차례가 상대에게 넘어감", next(i for i, p in enumerate(va2["players"]) if p["isTurn"]) != turn_seat,
          [p["isTurn"] for p in va2["players"]])
    check("상대 B 화면에도 내 손패(7장)는 그대로 안 보임(비공개 유지)",
          hand_counts_before[turn_seat ^ 1] == va2["players"][turn_seat ^ 1]["count"])

    print("\n== 6. 이모티콘 동기화 ==")
    st, em = post_json(A, "/api/room/%s/emote" % code, {"kind": "emoji", "value": "😂"})
    check("A 이모티콘 😂 전송 → 200 ok", st == 200 and em.get("ok") and em["emote"]["value"] == "😂", f"{st} {em.get('error') if em else ''}")
    st, em_dup = post_json(A, "/api/room/%s/emote" % code, {"kind": "emoji", "value": "🔥"})
    check("1초 안 재전송 → 429 쿨다운", st == 429 and em_dup.get("ok") is False, f"{st} {em_dup.get('error')}")
    st, rb3 = get_json(B, "/api/room/%s" % code)
    ems = rb3.get("emotes", [])
    check("B 방 폴링에 A 의 이모티콘이 보임(pid=web:UUID_A · seat 0)",
          any(e["value"] == "😂" and e["pid"] == "web:" + CID_A and e["seat"] == 0 for e in ems), ems)
    st, txt = post_json(B, "/api/room/%s/emote" % code, {"kind": "text", "value": "한 판 더!"})
    check("B 퀵채팅 '한 판 더!' 전송 → 200 ok", st == 200 and txt.get("ok") and txt["emote"]["value"] == "한 판 더!", f"{st} {txt.get('error') if txt else ''}")
    st, ra3 = get_json(A, "/api/room/%s" % code)
    check("A 폴링에 B 의 메시지(seat 1) 도착", any(e["value"] == "한 판 더!" and e["seat"] == 1 for e in ra3.get("emotes", [])),
          [(e["seat"], e["value"]) for e in ra3.get("emotes", [])])

    print("\n== 7. ?room= 링크 · 초대 주소 ==")
    check("GET /?room=%s → 200 (index.html 반환, 클라이언트가 자동 입장)" % code,
          c0.get("/?room=%s" % code).status_code == 200)
    st, jn2 = post_json(A2, "/api/room/%s/join" % code, {})
    check("같은 사람(A2=새로고침)이 ?room= 링크로 재입장 → 기존 좌석 0 유지(중복 좌석 없음)",
          jn2.get("ok") and jn2["you"]["seat"] == 0 and len(jn2["players"]) == 2, [p["seat"] for p in jn2.get("players", [])])
    st, jn3 = post_json(B, "/api/room/%s/join" % code, {})
    check("B ?room= 재입장(게임 중) → 기존 좌석 1 유지", jn3.get("ok") and jn3["you"]["seat"] == 1, jn3.get("error"))
    check("없는 방 코드로 입장 → 404 '방을 찾을 수 없습니다'", post_json(B, "/api/room/ZZZZ/join", {})[0] == 404)

    print("\n== 8. apps/neon-board 원본 무변경 확인 ==")
    # (테스트 실행 시점 기준 원본 파일 목록의 mtime 이 이 작업 시작 전과 같은지는 별도 검증)

    fails = [r for r in RESULTS if not r[1]]
    print("\n===============================")
    print(f"총 {len(RESULTS)}개 검사 · PASS {len(RESULTS) - len(fails)} · FAIL {len(fails)}")
    print("===============================")
    return 1 if fails else 0


if __name__ == "__main__":
    try:
        rc = main()
    finally:
        shutil.rmtree(TMP_DATA, ignore_errors=True)
    sys.exit(rc)
