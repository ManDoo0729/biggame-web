"""《빅게임》 백엔드 — 웹 어댑터 (routes_web.py · v2.6.0 코드 대분리)

정적 파일 서빙(/ · /css/* · /js/* · /img/*) · CORS · 서버 시계(server_now_ms) after_request 훅.
Blueprint `bp` + app.py 가 after_request 로 등록하는 훅 함수 2개.
"""

from flask import Blueprint, send_from_directory
import json
import os
import time
from app_core import BASE_DIR

bp = Blueprint('web', __name__)


def _inject_server_clock(resp):
    try:
        if resp.is_json and resp.status_code < 500:
            data = resp.get_json(silent=True)
            if isinstance(data, dict) and "server_now_ms" not in data:
                data["server_now_ms"] = int(round(time.time() * 1000))
                resp.set_data(json.dumps(data, ensure_ascii=False))
                resp.headers["Content-Type"] = "application/json; charset=utf-8"
    except Exception:
        pass
    return resp


ALLOWED_HEADERS = "Content-Type, X-Client-Id, X-User, X-User-Role, X-Guest-Id"


def _web_cors(resp):
    resp.headers.setdefault("Access-Control-Allow-Origin", "*")
    resp.headers.setdefault("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    resp.headers.setdefault("Access-Control-Allow-Headers", ALLOWED_HEADERS)
    resp.headers.setdefault("Access-Control-Max-Age", "86400")
    return resp


def _web_file(directory, filename, cache="public, max-age=300"):
    resp = send_from_directory(directory, filename, conditional=True)
    resp.headers["Cache-Control"] = cache
    return resp


@bp.get("/")
@bp.get("/index.html")
def web_index():
    # ?room=XXXX 는 클라이언트(core.js)가 읽어 자동 입장한다. HTML 은 항상 새로 받도록 no-cache.
    return _web_file(BASE_DIR, "index.html", "no-cache")


@bp.get("/css/<path:filename>")
def web_css(filename):
    return _web_file(os.path.join(BASE_DIR, "css"), filename)


@bp.get("/js/<path:filename>")
def web_js(filename):
    return _web_file(os.path.join(BASE_DIR, "js"), filename)


@bp.get("/img/<path:filename>")
def web_img(filename):
    # v2.3.0 — 틀린그림찾기 고급 일러스트(img/spot/*.webp) 정적 서빙
    return _web_file(os.path.join(BASE_DIR, "img"), filename, "public, max-age=86400")


@bp.get("/favicon.ico")
def web_favicon():
    return ("", 204)
