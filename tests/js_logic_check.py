#!/usr/bin/env python3
"""JS 검증 (선택) — Node/브라우저 없이 QuickJS 로 (1) js/ 전체 문법 검사 (2) 웹 어댑터 로직 단위 실행.

준비:  pip install quickjs        (또는 QUICKJS_DIR 환경변수에 quickjs 패키지 폴더)
실행:  python3 work/biggame-web/tests/js_logic_check.py
"""
import json
import os
import sys

try:
    import quickjs  # type: ignore
except ImportError:
    qdir = os.environ.get("QUICKJS_DIR", "")
    if qdir:
        sys.path.insert(0, qdir)
    try:
        import quickjs  # type: ignore
    except ImportError:
        print("quickjs 가 없습니다 — `pip install quickjs` 후 다시 실행하세요 (선택 검사).")
        sys.exit(2)

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = sorted(os.path.join("js", f) for f in os.listdir(os.path.join(APP, "js")) if f.endswith(".js"))

print("== 1. 전체 JS 문법 검사 (new Function 컴파일, 실행 안 함) ==")
bad = []
for rel in FILES:
    src = open(os.path.join(APP, rel), encoding="utf-8").read()
    ctx = quickjs.Context()
    try:
        ctx.eval("new Function(" + json.dumps(src) + ")")
    except Exception as e:  # noqa: BLE001
        bad.append((rel, str(e).splitlines()[0]))
print(f"  검사 {len(FILES)}개 · 실패 {len(bad)}")
for b in bad:
    print("   FAIL", b)
assert not bad, bad

print("\n== 2. 웹 어댑터 로직 단위 실행 (core.js + room.js + text_ko.js) ==")
results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("  [PASS] " if cond else "  [FAIL] ") + name + ((" — " + str(detail)) if detail else ""))


def make_ctx(local_store="{}", session_store="{}", origin="https://biggame-web.onrender.com",
             pathname="/", search="", hash_=""):
    ctx = quickjs.Context()
    ctx.eval(
        """
        var __ls = %s, __ss = %s;
        globalThis.window = globalThis;
        var localStorage = {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(__ls, k) ? __ls[k] : null; },
          setItem: function (k, v) { __ls[k] = String(v); },
          removeItem: function (k) { delete __ls[k]; }
        };
        var sessionStorage = {
          getItem: function (k) { return Object.prototype.hasOwnProperty.call(__ss, k) ? __ss[k] : null; },
          setItem: function (k, v) { __ss[k] = String(v); }
        };
        window.localStorage = localStorage; window.sessionStorage = sessionStorage;
        var location = { origin: %s, pathname: %s, search: %s, hash: %s, href: %s };
        globalThis.location = location; window.location = location;
        var __replaceCalls = [];
        globalThis.history = { replaceState: function (a, b, url) { __replaceCalls.push(url); } };
        window.history = history;
        var __fetchCalls = [];
        globalThis.fetch = function (url, init) {
          __fetchCalls.push({ url: url, init: init });
          return { then: function () { return this; }, catch: function () { return this; } };
        };
        var document = {
          getElementById: function () { return null; },
          querySelector: function () { return null; },
          querySelectorAll: function () { return []; },
          createElement: function () { return { style: { setProperty: function () {} }, appendChild: function () {}, setAttribute: function () {} }; },
          addEventListener: function () {},
          documentElement: { setAttribute: function () {} },
          body: { appendChild: function () {} }
        };
        globalThis.document = document; window.document = document;
        globalThis.URLSearchParams = undefined;
        """ % (local_store, session_store, json.dumps(origin), json.dumps(pathname), json.dumps(search),
               json.dumps(hash_), json.dumps(origin + pathname + search))
    )
    for rel in ("js/text_ko.js", "js/core.js", "js/room.js"):
        ctx.eval(open(os.path.join(APP, rel), encoding="utf-8").read())
    return ctx


c1 = make_ctx()
cid1 = c1.eval("NB.clientId")
check("core.js 로드 → NB.clientId UUID 생성", isinstance(cid1, str) and len(cid1) >= 32, cid1)
stored = json.loads(c1.eval("JSON.stringify(__ls)"))
check("localStorage nb_client_id 에 영구 저장", stored.get("nb_client_id") == cid1, stored)
c2 = make_ctx(local_store=json.dumps(stored))
check("새로고침(같은 localStorage) → 같은 clientId 유지", c2.eval("NB.clientId") == cid1)
c3 = make_ctx()
check("다른 기기(빈 localStorage) → 완전히 다른 clientId", c3.eval("NB.clientId") != cid1)

c1.eval("NB.api('api/load')")
fc = json.loads(c1.eval("JSON.stringify(__fetchCalls)"))[-1]
check("NB.api → X-Client-Id 헤더에 NB.clientId", fc["init"]["headers"].get("X-Client-Id") == cid1, fc["init"]["headers"])
check("NB.api URL 에 player_id 호환 파라미터 유지", "player_id=" in fc["url"], fc["url"])
c1.eval("NB.post('api/rooms', {game:'onecard'})")
fc2 = json.loads(c1.eval("JSON.stringify(__fetchCalls)"))[-1]
check("NB.post → POST · Content-Type · X-Client-Id", fc2["init"]["method"] == "POST"
      and fc2["init"]["headers"]["Content-Type"] == "application/json"
      and fc2["init"]["headers"]["X-Client-Id"] == cid1, fc2["init"]["headers"])

check("inviteUrl('QL2X') = origin/?room=QL2X", c1.eval("NB.inviteUrl('QL2X')") == "https://biggame-web.onrender.com/?room=QL2X")
check("inviteUrl 소문자·공백 정규화", c1.eval("NB.inviteUrl(' ql2x ')") == "https://biggame-web.onrender.com/?room=QL2X")
msg = c1.eval("NB.inviteMessage('QL2X')")
check("inviteMessage = 방 코드 + 링크 한 줄", ("방 코드: QL2X" in msg) and ("https://biggame-web.onrender.com/?room=QL2X" in msg) and msg.startswith("《빅게임》 같이 하자!"), repr(msg))
check("inviteMessage·안내에 '피클' 문구 없음", "피클" not in msg and "피클" not in c1.eval("NB.TEXT.invite.tip1 + NB.TEXT.invite.tip2"))
c_sub = make_ctx(origin="https://example.com", pathname="/biggame/")
check("하위 경로 배포에서도 현재 주소 기준 링크", c_sub.eval("NB.inviteUrl('AB12')") == "https://example.com/biggame/?room=AB12")

c4 = make_ctx(search="?room=ql2x")
c4.eval("""
  var __joined = [];
  NB.joinRoom = function (code) { __joined.push(code); return { then: function (cb) { cb({ ok: true }); } }; };
  NB.applyInviteFromUrl();
""")
check("?room=ql2x → NB.joinRoom('QL2X') 자동 호출", json.loads(c4.eval("JSON.stringify(__joined)")) == ["QL2X"])
check("입장 성공 시 링크 파라미터 유지(새로고침 재입장용)", json.loads(c4.eval("JSON.stringify(__replaceCalls)")) == [])

c5 = make_ctx(search="?room=ZZZZ")
c5.eval("""
  var __joined = [];
  NB.joinRoom = function (code) { __joined.push(code); return { then: function (cb) { cb({ ok: false, error: '방을 찾을 수 없습니다' }); } }; };
  NB.applyInviteFromUrl();
""")
check("없는 방 링크 → 입장 실패 시 ?room= 정리", json.loads(c5.eval("JSON.stringify(__replaceCalls)")) == ["https://biggame-web.onrender.com/"])

c6 = make_ctx()
c6.eval("var __joined = []; NB.joinRoom = function (c) { __joined.push(c); }; NB.applyInviteFromUrl();")
check("?room= 없으면 자동 입장 안 함", json.loads(c6.eval("JSON.stringify(__joined)")) == [])
c7 = make_ctx(search="?room=ab")
check("?room= 2글자(잘못된 코드) → 무시", c7.eval("(function(){var __j=[]; NB.joinRoom=function(c){__j.push(c);}; NB.applyInviteFromUrl(); return __j.length;})()") == 0)
c4.eval("NB.clearInviteParam()")
check("clearInviteParam → history.replaceState 로 주소 정리", json.loads(c4.eval("JSON.stringify(__replaceCalls)")) == ["https://biggame-web.onrender.com/"])

fails = [r for r in results if not r[1]]
print("\n===============================")
print(f"JS 검사 총 {len(results)}개 · PASS {len(results) - len(fails)} · FAIL {len(fails)} · 문법 {len(FILES)}파일 OK")
print("===============================")
sys.exit(1 if fails else 0)
