/* 미니멀 테이블 — 핵심 코어 (core.js)
   담당: NB 상태 · DOM 헬퍼($ el clear centerOf josa) · 세션/로컬 저장 · API 통신
         · fx 연출 · 토스트 · 모달 · 화면 전환 · 게임 목록 fallback · 부팅(boot)
   ※ 게임별 규칙은 js/g_*.js, 문구는 js/text_ko.js, 소리는 js/sound.js 를 보세요. */
(function () {
  'use strict';

  /* 먼저 로드된 text_ko.js 의 NB(APP_VERSION · TEXT · CHANGELOG)를 그대로 이어받는다 */
  var NB = (window.NB = window.NB || {});
  NB.data = null;
  NB.profile = null;
  NB.screen = 'lobby';
  NB.room = null;
  NB.code = null;
  NB.gameId = null;
  NB.lastSeq = 0;
  NB.round = 0;
  NB.mySeat = null;
  NB.pollTimer = null;
  NB.pollBusy = false;
  NB.lobbyTimer = null;
  NB.recvAt = 0;
  NB.offline = false;
  NB.ui = {};
  NB.sheetTimer = 'normal';
  NB.modalOpen = false;
  NB.overShown = false;

  /* ---------------- dom helpers ---------------- */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }
  function centerOf(node) {
    if (!node) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  NB.$ = $; NB.el = el; NB.clear = clear; NB.centerOf = centerOf;
  NB.PLAYER_COLORS = ['#2563EB', '#DC2626', '#B45309', '#7C3AED'];
  NB.PLAYER_GRADS = [
    'linear-gradient(140deg,#2563EB,#1E40AF)',
    'linear-gradient(140deg,#DC2626,#991B1B)',
    'linear-gradient(140deg,#B45309,#78350F)',
    'linear-gradient(140deg,#7C3AED,#5B21B6)',
  ];

  /* 이름 받침에 맞는 조사 (이/가, 로/으로) */
  function josa(name) {
    var s = String(name === null || name === undefined ? '' : name).slice(-1);
    var c = s.charCodeAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) return ((c - 0xAC00) % 28) ? '이' : '가';
    return '가';
  }
  function josaRo(num) {
    var d = String(num).slice(-1);
    return (d === '0' || d === '3' || d === '6') ? '으로' : '로';
  }
  NB.josa = josa;
  NB.josaRo = josaRo;
  /* 숫자 클램프 공용 헬퍼: NB.clamp(v, lo, hi) */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  NB.clamp = clamp;

  /* ---------------- guest id (fallback when the app adds no X-User) ---------------- */

  function readSession(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function writeSession(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  var gid = readSession('nb_gid');
  if (!gid) {
    gid = 'g' + Math.random().toString(36).slice(2, 10);
    writeSession('nb_gid', gid);
  }
  NB.gid = gid;
  NB.readSession = readSession; NB.writeSession = writeSession;


  /* ---------------- 웹 어댑터: 내 기기 고유 ID (X-Client-Id) ----------------
     독립 웹 배포판에서는 피클 앱의 X-User 헤더가 없다.
     localStorage 에 UUID 를 영구 저장해 새로고침·재방문에도 같은 사람으로 유지하고,
     다른 친구의 기기는 각자의 UUID 로 완전히 다른 플레이어가 된다. */
  function newUuid() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (e0) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      var v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
  function readClientId() {
    var v = null;
    try { v = window.localStorage.getItem('nb_client_id'); } catch (e1) {}
    if (!v) { try { v = window.sessionStorage.getItem('nb_client_id'); } catch (e2) {} }
    return v;
  }
  function writeClientId(v) {
    try { window.localStorage.setItem('nb_client_id', v); return; } catch (e3) {}
    try { window.sessionStorage.setItem('nb_client_id', v); } catch (e4) {}
  }
  var clientId = readClientId();
  if (!clientId || !/^[A-Za-z0-9_-]{8,64}$/.test(clientId)) {
    clientId = newUuid();
    writeClientId(clientId);
  }
  NB.clientId = clientId;
  NB.ensureClientId = function () {
    if (!NB.clientId) {
      NB.clientId = readClientId() || newUuid();
      writeClientId(NB.clientId);
    }
    return NB.clientId;
  };


  /* ---------------- api ---------------- */

  /* ---------------- v1.9.9: 서버 시계 오프셋(ms) — 할리갈리 틱 동기화 ----------------
     모든 API 응답의 정수 server_now_ms 로 RTT/2 보정 표본을 모아 최근 5개 중앙값을 clockOffset 으로 쓴다.
     서버 시각(ms) = Date.now() + clockOffset → 양쪽 화면이 같은 reveal_at_ms 프레임에 카드를 연다. */
  NB.clockOffset = 0;
  NB.clockSamples = [];
  NB.clockRtt = 0;
  NB.syncClock = function (data, sentAt, recvAt) {
    if (!data || typeof data.server_now_ms !== 'number' || !isFinite(data.server_now_ms)) return 0;
    var rtt = Math.max(0, recvAt - sentAt);
    var sample = data.server_now_ms + rtt / 2 - recvAt;
    var arr = NB.clockSamples;
    arr.push(sample);
    while (arr.length > 5) arr.shift();
    var s = arr.slice().sort(function (a, b) { return a - b; });
    NB.clockOffset = s[Math.floor(s.length / 2)];
    NB.clockRtt = rtt;
    return rtt;
  };
  NB.serverNowMs = function () { return Date.now() + (NB.clockOffset || 0); };

  function api(path, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    var clean = String(path || '').replace(/^\/+/, '');
    var url = clean + (clean.indexOf('?') >= 0 ? '&' : '?') + 'player_id=' + encodeURIComponent(NB.gid);
    var init = { method: method, headers: {} };
    var sentAt = Date.now();
    /* 웹 어댑터: 이 브라우저의 고유 플레이어 ID — 서버 app.py ident() 가 'web:<uuid>' 로 식별 */
    init.headers['X-Client-Id'] = NB.ensureClientId();
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      var b = {};
      for (var k in opts.body) if (Object.prototype.hasOwnProperty.call(opts.body, k)) b[k] = opts.body[k];
      b.player_id = NB.gid;
      init.body = JSON.stringify(b);
    }
    return fetch(url, init).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: NB.TEXT.common.noRead }; }).then(function (data) {
        try { NB.syncClock(data, sentAt, Date.now()); } catch (eClk) {}
        try { NB.checkServerVer(data); } catch (eVer) {}
        return data;
      });
    }).catch(function () {
      NB.offline = true;
      return { ok: false, offline: true, error: NB.TEXT.common.offline };
    });
  }
  NB.api = api;

  /* v2.5.1 — 서버가 새 배포(ver)를 알려 주면 내 앱 버전과 비교해 새 코드를 바로 받는다.
     (폰이 옛 JS 를 오래 물고 있어 새 기능이 안 보이던 문제 방지 — 한 버전당 한 번만 새로고침) */
  var _verReloading = false;
  NB.checkServerVer = function (data) {
    if (!data || !data.ver || !NB.APP_VERSION) return;
    if (data.ver === NB.APP_VERSION || _verReloading) return;
    try {
      if (window.sessionStorage && window.sessionStorage.getItem('nb_ver_try') === data.ver) return;
      if (window.sessionStorage) window.sessionStorage.setItem('nb_ver_try', data.ver);
    } catch (e0) {}
    _verReloading = true;
    try { NB.toast('새 버전이 나왔어요 — 새로고침!', 'good', 1400); } catch (e1) {}
    try { setTimeout(function () { try { window.location.reload(); } catch (e3) {} }, 600); } catch (e2) {}
  };

  function post(path, body) { return api(path, { method: 'POST', body: body || {} }); }
  NB.post = post;


  /* ---------------- fx layer ---------------- */
  var fxLayer = function () { return $('fx-layer'); };

  function shake(big) {
    var app = $('app');
    if (!app) return;
    app.classList.remove('shake', 'shake-big');
    void app.offsetWidth;
    app.classList.add(big ? 'shake-big' : 'shake');
    setTimeout(function () { app.classList.remove('shake', 'shake-big'); }, big ? 560 : 400);
  }
  /* v2.6.0 — 쿠션 바운스 흔들림: 시작·끝이 부드러운 감쇠 X/Y 진동 (v2.5 까지의 #app.shake 는 4프레임 점프라 끊겨 보였다)
     CSS 키프레임: css/g_onecard_v260.css 의 appCushion / appCushionBig */
  function cushion(big) {
    var app = $('app');
    if (!app) return;
    app.classList.remove('cushion', 'cushion-big', 'shake', 'shake-big');
    void app.offsetWidth;
    app.classList.add(big ? 'cushion-big' : 'cushion');
    setTimeout(function () { app.classList.remove('cushion', 'cushion-big'); }, big ? 700 : 590);
  }
  function ripple(x, y, color) {
    var layer = fxLayer(); if (!layer) return;
    var d = el('div', 'fx-ripple');
    d.style.left = x + 'px'; d.style.top = y + 'px';
    if (color) d.style.setProperty('--c', color);
    layer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 780);
  }
  function floater(text, x, y, color, small) {
    var layer = fxLayer(); if (!layer) return;
    var d = el('div', 'fx-float' + (small ? ' sm' : ''), text);
    d.style.left = x + 'px'; d.style.top = y + 'px';
    if (color) d.style.setProperty('--c', color);
    layer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1050);
  }
  function burst(x, y, color, n) {
    var layer = fxLayer(); if (!layer) return;
    var count = n || 14;
    for (var i = 0; i < count; i++) {
      var d = el('div', 'fx-burst');
      var ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      var dist = 46 + Math.random() * 72;
      d.style.left = x + 'px'; d.style.top = y + 'px';
      if (color) d.style.setProperty('--c', color);
      d.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      d.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      layer.appendChild(d);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 680); })(d);
    }
  }
  function flash(color, x, y) {
    var layer = fxLayer(); if (!layer) return;
    var d = el('div', 'fx-flash');
    if (color) d.style.setProperty('--c', color);
    if (x !== undefined) { d.style.setProperty('--x', x + 'px'); d.style.setProperty('--y', y + 'px'); }
    layer.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 540);
  }
  NB.fx = { shake: shake, cushion: cushion, ripple: ripple, float: floater, burst: burst, flash: flash };



  /* ---------------- toast ---------------- */
  function toast(msg, kind, ms) {
    var root = $('toast-root'); if (!root) return;
    var t = el('div', 'toast' + (kind ? ' ' + kind : ''), msg);
    root.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260); }, ms || 2200);
  }
  NB.toast = toast;



  /* ---------------- modal ---------------- */
  function openModal(build) {
    var root = $('modal-root');
    clear(root);
    root.classList.remove('hidden');
    NB.modalOpen = true;
    var card = el('div', 'modal-card');
    root.appendChild(card);
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      NB.modalOpen = false;
      root.classList.add('hidden');
      clear(root);
      NB.afterModalClose && NB.afterModalClose();
      NB.afterModalClose = null;
    }
    build(card, close);
    root.onclick = function (ev) { if (ev.target === root) close(); };
    return close;
  }
  NB.openModal = openModal;
  function closeModal() {
    var root = $('modal-root');
    if (!root || root.classList.contains('hidden')) return;
    root.classList.add('hidden');
    clear(root);
    NB.modalOpen = false;
    if (NB.afterModalClose) { var f = NB.afterModalClose; NB.afterModalClose = null; f(); }
  }
  NB.closeModal = closeModal;

  function modalHead(card, title, close, iconHtml, accent) {
    var head = el('div', 'modal-head');
    if (iconHtml) {
      var ic = el('div', 'sheet-icon');
      if (accent) ic.style.setProperty('--ac', accent);
      ic.innerHTML = iconHtml;
      head.appendChild(ic);
    }
    head.appendChild(el('div', 'modal-title', title));
    var x = el('button', 'modal-close', '✕');
    x.type = 'button';
    x.onclick = close;
    head.appendChild(x);
    card.appendChild(head);
  }
  NB.modalHead = modalHead;



  /* ---------------- screens ---------------- */
  function showScreen(name) {
    /* 같은 화면을 폴링으로 다시 부를 때는 절대 스크롤을 건드리지 않는다.
       (예전에는 게임 폴링 1.1초마다 scrollTo(0,0) 이 실행돼 화면이 위로 튕겼다) */
    var changed = NB.screen !== name;
    if (changed) { try { if (NB.ocGuide && NB.ocGuide.hide) NB.ocGuide.hide(); } catch (eG0) {} }   /* v2.6.0 — 원카드 방어 가이드 버튼 정리 */
    NB.screen = name;
    ['lobby', 'room', 'game'].forEach(function (s) {
      var n = $('screen-' + s);
      if (n) n.classList.toggle('active', s === name);
    });
    if (changed) {
      try { window.scrollTo(0, 0); } catch (e) {}
      try { if (document.documentElement) document.documentElement.scrollTop = 0; } catch (e2) {}
      try { if (document.body) document.body.scrollTop = 0; } catch (e3) {}
    }
  }
  NB.showScreen = showScreen;


  /* ---------------- game catalog fallback (view-only link has no window.initialData) ---------------- */

  var FALLBACK_LOAD = {
    app: 'neon-board', version: NB.APP_VERSION, title: '빅게임', defaultTimer: 'normal',
    timerModes: [{ id: 'off', label: '끔' }, { id: 'fast', label: '빠름' }, { id: 'normal', label: '보통' }, { id: 'slow', label: '여유' }],
    botLevels: [{ id: 'easy', label: '쉬움' }, { id: 'normal', label: '보통' }, { id: 'hard', label: '어려움' }],
    games: [
      { id: 'quoridor', name: '쿼리도', tag: '9x9 벽 미로 대전', desc: '벽을 세워 길을 막고, 반대편 골에 먼저 도착하라', icon: 'wall', color: '#D9822B', min: 2, max: 4, counts: [2, 4], mins: 5, baseTimer: 25, rules: ["2인은 벽 10개, 4인은 5개로 시작해요", "한 턴에 1칸 이동하거나 벽 1개를 놓아요", "막히면 상대 말을 뛰어넘거나 옆으로 돌아가요", "벽은 2칸을 막고, 길을 완전히 막을 수 없어요", "상대편 골 라인에 먼저 닿으면 승리!"] },
      { id: 'indian_poker', name: '인디언 포커', tag: '내 카드만 가린 심리전', desc: '상대 카드만 보이며 칩을 걸고 폴드·콜·레이즈로 심리전! 가장 높은 카드가 판돈을 가져간다', icon: 'indian_poker', color: '#B45309', min: 2, max: 4, counts: [2, 3, 4], mins: 4, baseTimer: 25, rules: ["각자 카드 1장 — 내 카드만 가려요", "카드: 숫자만(1~10)·숫자+영어·조커 2장", "A 크기: 낮음(1) 또는 높음(A) 선택", "A·K·Q·J 순 · 조커가 가장 세요 (무늬 무관)", "폴드·체크·콜·레이즈로 골드/칩 베팅해요", "베팅 같아지면 3·5·10초 뒤 공개 · 추가 베팅 가능", "폴드하면 건 칩만 잃어요 (추가 벌칙 없음)", "높은 카드 독식 · 끝까지 남거나 칩 최다 우승!"] },
      { id: 'halli', name: '할리갈리', tag: '순발력 벨 배틀', desc: '과일 합이 딱 5! 누구보다 빨리 중앙 벨을 울려라', icon: 'bell', color: '#E0695A', min: 2, max: 4, counts: [2, 3, 4], mins: 3, baseTimer: 6, rules: ["제한 시간 안에 차례마다 카드 1장 뒤집기", "과일 합이 5가 되면 중앙 벨을 눌러요!", "정답 벨 → 테이블 카드를 전부 가져가요", "오벨 → 다른 사람에게 1장씩 줘요", "카드를 다 잃으면 탈락 · 마지막 1명 승리!", "기본 시작 카드 장수는 공식 56장 전체예요"] },
      { id: 'davinci', name: '다빈치 코드', tag: '타일 추리 두뇌전', desc: '정렬된 상대 타일 사이를 읽고, 숨은 숫자·조커를 맞혀라', icon: 'code', color: '#8C7AE6', min: 2, max: 4, counts: [2, 3, 4], mins: 5, baseTimer: 30, rules: ["검정·흰색 0~11 + 조커 2장, 총 26장이에요", "숫자는 오름차순 · 색은 보이고 숫자만 숨겨요", "처음 손에 조커가 있으면 시작 전에 놓을 자리를 정해요", "뽑은 조커는 원하는 자리에 끼워 넣을 수 있어요", "조커 자리를 정하기 전엔 상대에게 ?로 보여요", "내 차례: 타일 1장 뽑아 줄에 끼우고 추리!", "맞히면 계속 · 틀리면 뽑은 타일 공개 후 턴 넘김", "숨은 타일이 모두 공개되면 탈락! 마지막 생존자 승리"] },
      { id: 'black_white', name: '흑과 백', tag: '색만 보고 겨루는 두뇌전', desc: '상대 타일은 색(흑·백)만 보여요. 높은 숫자로 승점을 쌓아 9라운드·5점 선취를 노려라!', icon: 'black_white', color: '#3E3A37', min: 2, max: 2, counts: [2], mins: 4, baseTimer: 25, rules: ["각자 0~8 타일 9장 · 짝수=흑, 홀수=백", "선이 1장 내면 후는 색만 보고 1장을 내요", "높은 숫자가 승점 +1 · 같으면 무승부", "라운드 승자가 다음 선 · 무승부면 선 유지", "9라운드 끝 승점 높으면 승리 · 동점은 연장전", "5점 선취 · 종료 후 복기 공개(기본) · 진행 중 비밀"] },
      { id: 'rummi', name: '루미큐브', tag: '타일 조합 두뇌전', desc: '세트와 런을 만들고 기존 멜드를 쪼개 붙이며 손을 비워라', icon: 'tiles', color: '#B45309', min: 2, max: 4, counts: [2, 3, 4], mins: 6, baseTimer: 45, rules: ["각자 14장 · 3장 이상 세트나 런으로 내요", "같은 숫자 다른 색 = 세트, 같은 색 연속 = 런", "첫 등록은 합계 30점 이상이어야 해요", "조커는 어떤 타일로도 쓸 수 있어요", "손을 먼저 다 내면 승리!"] },
      { id: 'onecard', name: '원카드', tag: '공격 폭탄 카드전', desc: '2·A·조커 공격을 쌓고, 7로 무늬를 바꾸고, 같은 숫자는 한 번에!', icon: 'cards', color: '#15803D', min: 2, max: 4, counts: [2, 3, 4], mins: 3, baseTimer: 25, rules: ["각자 7장 · 조커는 무늬 선택 · 무늬/숫자 같으면 내요", "공격 위력: 2(+2) < A(+3) < ♠A·흑백조커(+5) < 컬러조커(+7)", "2(+2) 공격 → 2·A·♠A·흑백조커·컬러조커로 방어", "A(+3) 공격 → A·♠A·흑백조커·컬러조커로 방어 (2는 못 막아요)", "♠A·흑백조커(+5) 공격 → ♠A·흑백조커·컬러조커로 방어", "컬러조커(+7) 공격 → 컬러조커(+7)로만 방어 (덱에 1장)", "3은 공격 카드가 아니라서 막을 수 없어요", "방어하면 공격 수가 합산 · 못 막으면 그만큼 뽑아요", "7은 무늬 변경 · J는 다음 상대를 건너뛰어요", "K는 낸 사람이 한 번 더 · Q는 방향만 반전해요", "2인전 Q는 한 번 더 없음! 차례는 상대에게 가요", "같은 숫자 카드는 한 번에 내기 — 공격은 합산돼요", "1장 남으면 '원카드!' · 놓치면 상대가 잡아 +2장", "손을 먼저 비우면 승리 · 20장이 되면 버스트(15장 이상 설정도)!", "[정돈] 누를 때마다 숫자순 → 같은 숫자 → 같은 문양 순으로 롤링!"] },
      { id: 'gomoku', name: '오목', tag: '15x15 5목 대결', desc: '흑과 백이 번갈아 두고, 가로·세로·대각선 5목을 먼저 완성!', icon: 'gomoku', color: '#334155', min: 2, max: 2, counts: [2], mins: 3, baseTimer: 30, rules: ["15×15 · 흑이 먼저 번갈아 한 점씩 둬요", "한 번 탭 = 미리보기, 다시 탭 = 착수", "가로·세로·대각 5개 이상 이으면 승리!", "판이 가득 차면 무승부"] },
      { id: 'connect4', name: '커넥트4', tag: '7x6 4연속 낙하', desc: '열을 탭해 공을 떨어뜨리고, 가로·세로·대각 4연속을 먼저 만들어라!', icon: 'connect4', color: '#C2410C', min: 2, max: 2, counts: [2], mins: 2, baseTimer: 25, rules: ["7×6 보드 · 빨강이 먼저 번갈아 떨어뜨려요", "열을 탭하면 가장 아래 빈 칸에 떨어져요", "가로·세로·대각 4개를 먼저 만들면 승리!", "보드가 가득 차면 무승부"] },
      { id: 'abalone', name: '아발로네', tag: '흰·검 구슬 밀치기 보드게임', desc: '육각 보드에서 내 구슬 1~3개를 밀어 상대 구슬을 판 밖으로! 6개를 먼저 떨어뜨리면 승리!', icon: 'abalone', color: '#23272E', min: 2, max: 2, counts: [2], mins: 5, baseTimer: 40, rules: ["육각 61칸 · 흑 14개 선공, 백 14개 후공", "내 구슬 1~3개를 일직선으로 골라 6방향 중 한 칸 이동", "2 vs 1 · 3 vs 1 · 3 vs 2 만 밀 수 있어요", "측면 이동으로는 상대를 밀 수 없어요 (빈 칸만)", "상대 구슬 6개를 먼저 보드 밖으로 떨어뜨리면 승리!"] },
      { id: 'lost_cities', name: '로스트 시티', tag: '5색 탐험 카드 두뇌전', desc: '5색 탐험줄에 오름차순 카드를 쌓고, 악수(×2) 베팅과 8장 보너스로 점수를 겨뤄라!', icon: 'lost_cities', color: '#B7793D', min: 2, max: 2, counts: [2], mins: 6, baseTimer: 45, rules: ["5색 × 12장(숫자 2~10 · 악수 ×2 3장) 총 60장", "각자 8장 · 카드 1장 내기(또는 버리기) → 1장 뽑기", "탐험줄은 오름차순 · 악수는 숫자 전에만 최대 3장", "뽑기 덱의 마지막 카드를 뽑으면 라운드 종료", "점수 (숫자합-20)×(1+악수) · 8장 이상 +20 보너스", "기본 3라운드 합산 · 방 설정에서 1판 단판 선택"] },
      { id: 'connect4', name: '커넥트4', tag: '7x6 4연속 낙하', desc: '열을 탭해 공을 떨어뜨리고, 가로·세로·대각 4연속을 먼저 만들어라!', icon: 'connect4', color: '#C2410C', min: 2, max: 2, counts: [2], mins: 2, baseTimer: 25, rules: ["7×6 보드 · 빨강이 먼저 번갈아 떨어뜨려요", "열을 탭하면 가장 아래 빈 칸에 떨어져요", "가로·세로·대각 4개를 먼저 만들면 승리!", "보드가 가득 차면 무승부"] },
      { id: 'othello', name: '오델로', tag: '8x8 뒤집기 두뇌전', desc: '둘 수 있는 칸에 돌을 놓아 상대 돌을 뒤집어라 — 마지막에 돌이 많으면 승리!', icon: 'othello', color: '#166534', min: 2, max: 2, counts: [2], mins: 4, baseTimer: 30, rules: ["8×8 · 가운데 4돌에서 흑부터 시작해요", "점이 표시된 칸에 놓으면 상대 돌을 뒤집어요", "둘 곳이 없으면 자동으로 패스돼요", "둘 곳이 모두 없으면 종료 · 돌이 많은 사람 승리!"] },
      { id: 'blackjack', name: '블랙잭', tag: '딜러와 21 승부', desc: '칩을 걸고 21에 가깝게! 히트·스탠드·더블로 딜러를 이겨라', icon: 'blackjack', color: '#1F2937', min: 1, max: 4, counts: [1, 2, 3, 4], mins: 2, baseTimer: 25, rules: ["칩을 베팅하고 전원 딜러와 21을 겨뤄요", "히트(한 장) · 스탠드(멈춤) · 더블(2배·1장)", "블랙잭(첫 2장 21) 1.5배 · 승 1배 · 무승부 반환", "21을 넘으면 버스트 즉시 패배예요", "딜러는 17 이상(소프트 17)에서 멈춰요"] },
      { id: 'yacht', name: '요트 다이스', tag: '주사위 8칸 점수전', desc: '주사위 5개를 3번까지 굴려 미니 8칸 점수표를 먼저 채워라!', icon: 'yacht', color: '#0F766E', min: 2, max: 4, counts: [2, 3, 4], mins: 4, baseTimer: 30, rules: ["주사위 5개를 최대 3번 굴려요", "주사위를 탭해 킵하면 다음 굴림에 남아요", "8칸 점수표: 1~6 합 · 풀하우스 · 요트", "총점이 가장 높은 사람이 우승!"] },
      { id: 'alkkagi', name: '알까기', tag: '바둑돌 물리 대결', desc: '내 돌을 당겨 발사해 상대 돌을 보드 밖으로 밀어내라! 탄성 충돌과 마찰을 이용한 턴제 물리 대결', icon: 'alkkagi', color: '#0E7490', min: 2, max: 2, counts: [2], mins: 3, baseTimer: 22, rules: ["내 돌을 당겼다 놓아 반대 방향으로 발사해요", "돌 7·9·10개 · 많이 당길수록 세게 날아가요", "빨간 구간(과한 힘)은 빗나가면 내 돌도 함께 밖으로!", "부딪힌 돌은 보드 밖이면 탈락 · 상대 돌 다 밀면 승리!"] },
      { id: 'spot_diff', name: '틀린그림찾기', tag: '두 그림의 다른 곳 찾기', desc: '위·아래 고급 일러스트 두 장에서 서로 다른 5곳을 가장 먼저 찾아라! 동시에 겨루는 순발력 대결', icon: 'spot_diff', color: '#7C3AED', min: 2, max: 4, counts: [2, 3, 4], mins: 4, baseTimer: 35, rules: ["두 그림에서 다른 곳 5곳을 먼저 찾아요", "찾으면 +10점 · 틀리면 2초 쿨타임!", "힌트는 -4점, 설정한 횟수만큼 써요", "라운드가 끝나면 점수가 높은 사람이 우승!", "고급 일러스트 6편: 항구·베이커리·온실·라멘집·서재·피크닉"] },
      { id: 'ox_quiz', name: 'OX 퀴즈', tag: 'O/X 순발력 상식 대결', desc: '재미있는 상식·과학·게임·넌센스 문제를 O와 X로! 빠를수록 점수가 높아진다', icon: 'ox_quiz', color: '#0891B2', min: 2, max: 4, counts: [2, 3, 4], mins: 3, baseTimer: 12, rules: ["OX 문제에 동시에 답해요 (한 문제 한 번)", "빠를수록 점수가 높아요 · 정답 10점+보너스", "오답은 0점, 연속 정답이 끊겨요", "총점이 가장 높은 사람이 우승!"] },
      { id: 'reaction', name: '반응속도 대결', tag: '초록불에 가장 먼저 탭!', desc: '빨간불에서는 참고, 초록불로 바뀌는 순간 가장 먼저 탭! 거짓 출발 파울에 주의하세요', icon: 'reaction', color: '#DC2626', min: 2, max: 4, counts: [2, 3, 4], mins: 2, baseTimer: 10, rules: ["빨간불엔 참고, 초록불에 가장 먼저 탭!", "신호 전에 누르면 거짓 출발 파울 (0점)", "1등 N점 · 2등 N-1점 · 3.5초 안에 눌러요", "총점이 가장 높은 사람이 우승!"] },
      { id: 'muffin_time', name: '머핀 타임', tag: '10장 모아 머핀 타임! 코믹 카드 배틀', desc: "빨강 함정으로 덫을 깔고, 파랑 행동으로 뺏고 버리고, 초록 카운터로 끼어들어라! 정확히 10장을 모아 '머핀 타임!'을 외치면 승리!", icon: 'muffin_time', color: '#E4572E', min: 2, max: 8, counts: [2, 3, 4, 5, 6, 7, 8], mins: 6, baseTimer: 40, rules: ["2~8명 · 각자 3장 · 내 차례엔 뽑기 또는 행동 1장", "빨강 함정은 앞에 뒷면 최대 3장 · 4번째는 1장 교체", "초록 카운터는 언제든 끼어들어 LIFO로 취소!", "⚡미니게임 카드는 카운터 불가 (가위바위보·반응·퀴즈)", "손패 정확히 10장(함정 제외)이면 머핀 타임! 버튼 발광", "선언 뒤 다음 내 차례까지 10장 유지하면 승리!", "9장·11장 불인정 · 미선언 10장은 한 바퀴 더!"] }
    ],
  };
  NB.gameMeta = function (id) {
    var games = (NB.data && NB.data.games) || FALLBACK_LOAD.games;
    for (var i = 0; i < games.length; i++) if (games[i].id === id) return games[i];
    return null;
  };
  NB.timerModes = function () {
    var modes = (NB.data && NB.data.timerModes) || FALLBACK_LOAD.timerModes;
    return modes;
  };
  /* v1.9.2 — 방 타이머 모드(끔/빠름/보통/여유)의 '실제 서버 초'.
     서버가 내려준 meta.timerSecs 가 있으면 그걸 쓰고, 없으면 baseTimer 로 같은 공식을 계산한다.
     (끔=0, 빠름=0.6배, 보통=1배, 여유=1.6배 · 최소 5초(할리갈리)/6초(그 외)) */
  NB.timerSecsFor = function (meta, modeId) {
    if (!meta) return 0;
    if (meta.timerSecs && Object.prototype.hasOwnProperty.call(meta.timerSecs, modeId)) {
      return Number(meta.timerSecs[modeId]) || 0;
    }
    var f = { off: 0, fast: 0.6, normal: 1.0, slow: 1.6 }[modeId];
    if (f === undefined) f = 1.0;
    if (f <= 0) return 0;
    var base = Number(meta.baseTimer) || 20;
    var floor = meta.id === 'halli' ? 5 : 6;
    var secs = Math.max(floor, Math.round(base * f));
    if (meta.id === 'halli') {
      /* 할리갈리는 게임 설정 턴 제한(기본 6초)을 방 모드 비율로 환산 (서버 _timer_secs_map 과 동일) */
      var setSecs = 6;
      var stg = (meta.settings || []);
      for (var i = 0; i < stg.length; i++) {
        if (stg[i].id === 'turnSecs' && stg[i].default) setSecs = Number(stg[i].default) || 6;
      }
      var denom = Math.max(1, Math.max(floor, Math.round(base * 1.0)));
      if (setSecs !== denom) secs = Math.max(1, Math.round(setSecs * secs / denom));
    }
    return secs;
  };
  /* v1.9.2 — 화면에 보여 줄 타이머 칩 라벨: '빠름 15초' / '보통 25초' / '여유 40초' / '끔' */
  NB.timerModeLabels = function (meta) {
    return NB.timerModes().map(function (m) {
      if (m.id === 'off') return { id: m.id, label: m.label, text: m.label || '끔', secs: 0 };
      var secs = NB.timerSecsFor(meta, m.id);
      return { id: m.id, label: m.label, secs: secs, text: m.label + ' ' + secs + '초' };
    });
  };
  NB.timerModeText = function (meta, modeId) {
    var arr = NB.timerModeLabels(meta);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === modeId) return arr[i];
    return arr[0] || { id: modeId, text: '' };
  };
  NB.botLevels = function () {
    var lv = (NB.data && NB.data.botLevels) || FALLBACK_LOAD.botLevels;
    return lv;
  };
  /* 현재 게임 목록(서버 데이터 우선, 없으면 view-only 용 fallback 카탈로그) */
  NB.allGames = function () { return (NB.data && NB.data.games) || FALLBACK_LOAD.games; };
  /* 화면에 그려진 서버 시각 추정 (폴링 사이에도 부드럽게 흐르는 시계) */
  NB.estServerNow = function () {
    if (!NB.room || !NB.room.serverNow) return Date.now() / 1000;
    return NB.room.serverNow + (performance.now() - NB.recvAt) / 1000;
  };

  /* ---------------- local storage helpers ---------------- */

  function readLocal(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function writeLocal(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function setRootAttr(k, v) {
    var root = document.documentElement || document.body;
    if (root && root.setAttribute) root.setAttribute(k, v);
  }


  NB.readLocal = readLocal; NB.writeLocal = writeLocal; NB.setRootAttr = setRootAttr;

  /* v1.9.6 — 재접속 복귀용 마지막 방 코드 (로비 배너 · 새로고침해도 남아 있으면 원탭 복귀) */
  NB.saveLastRoom = function (code) {
    if (!code) return;
    var c = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (!c) return;
    try { if (readLocal('nb_last_room') !== c) writeLocal('nb_last_room', c); } catch (e) {}
  };
  NB.clearLastRoom = function () {
    try { if (readLocal('nb_last_room')) writeLocal('nb_last_room', ''); } catch (e) {}
    NB.lastRoom = null;
  };
  NB.lastRoomCode = function () {
    var v = '';
    try { v = readLocal('nb_last_room') || ''; } catch (e) {}
    return String(v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  };


  /* ---------------- polling stop (로비·방 폴링 공용) ---------------- */

  function stopPoll() {
    if (NB.lobbyTimer) { clearInterval(NB.lobbyTimer); NB.lobbyTimer = null; }
    if (NB.pollTimer) { clearInterval(NB.pollTimer); NB.pollTimer = null; }
  }
  NB.stopPoll = stopPoll;


  /* ---------------- 웹 어댑터: 초대 링크 (?room=코드) ---------------- */

  /* 이 페이지의 기본 주소 (예: https://biggame.onrender.com/) */
  function webBaseUrl() {
    var loc = window.location;
    var path = (loc.pathname || '/').replace(/\/index\.html?$/i, '/');
    if (path.charAt(path.length - 1) !== '/') path += '/';
    return loc.origin + path;
  }
  /* 방 코드가 있으면 https://.../?room=QL2X */
  NB.inviteUrl = function (code) {
    var c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    return c ? (webBaseUrl() + '?room=' + encodeURIComponent(c)) : webBaseUrl();
  };
  function inviteCodeFromUrl() {
    var search = '';
    try { search = window.location.search || ''; } catch (e) { return ''; }
    var c = '';
    try {
      if (typeof URLSearchParams === 'function') {
        c = (new URLSearchParams(search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      }
    } catch (e2) { c = ''; }
    if (c.length !== 4) {
      /* URLSearchParams 가 없는 오래된 웹뷰용 폴백 */
      var m = /[?&]room=([A-Za-z0-9]{1,4})(?:&|$)/.exec(search);
      c = m ? m[1].toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    }
    c = c.slice(0, 4);
    return c.length === 4 ? c : '';
  }
  /* 주소창의 ?room=... 를 지운다 (방에서 나왔을 때 새로고침으로 다시 들어가지 않도록) */
  NB.clearInviteParam = function () {
    try {
      if (!inviteCodeFromUrl() || !window.history || !window.history.replaceState) return;
      window.history.replaceState(null, '', webBaseUrl() + (window.location.hash || ''));
    } catch (e) {}
  };
  NB.applyInviteFromUrl = function () {
    var code = inviteCodeFromUrl();
    if (!code || !NB.joinRoom) return;
    var ji = $('join-code');
    if (ji) { ji.value = code; if (NB.syncCodeBoxes) NB.syncCodeBoxes(code); }
    NB.pendingInviteCode = code;
    var p = NB.joinRoom(code);
    if (p && typeof p.then === 'function') {
      p.then(function (res) {
        NB.pendingInviteCode = '';
        if (!res || !res.ok) NB.clearInviteParam(); /* 없는 방·가득 찬 방이면 링크 파라미터를 정리 */
      });
    }
  };

  /* ---------------- boot ---------------- */
  NB.boot = function () {
    NB.initLumen();
    /* v1.9.6 — 저장된 테마(곰/고양이)를 부팅 직후 적용 */
    if (NB.initTheme) NB.initTheme();
    NB.data = (window.initialData && window.initialData.games) ? window.initialData : FALLBACK_LOAD;
    NB.syncSoundButtons();
    NB.renderProfileChip();
    NB.renderGameGrid();

    ['btn-sound', 'btn-room-sound', 'btn-sound-game'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = function () { NB.sfx.toggle(); NB.syncSoundButtons(); if (!NB.sfx.muted()) NB.sfx.play('tap'); };
    });
    var bp = $('btn-profile');
    if (bp) bp.onclick = function () { NB.sfx.play('tap'); NB.openProfileModal(); };
    /* v1.9.1 — 원목 코드 알약: [ # 1 2 3 4 ] 코드 입력 🔑 · 4자리를 다 치면 즉시 입장 */
    function syncCodeBoxes(v) {
      var boxes = document.querySelectorAll ? document.querySelectorAll('#code-boxes .bg-code-box') : [];
      for (var ci = 0; ci < boxes.length; ci++) {
        var ch = v.charAt(ci);
        boxes[ci].textContent = ch || String(ci + 1);
        boxes[ci].classList.toggle('ph', !ch);
      }
      var pill = $('code-pill');
      if (pill) pill.classList.toggle('has-val', !!v);
      var lbl = $('code-label');
      if (lbl) lbl.textContent = v ? ('코드 ' + v.length + '/4') : '코드 입력';
    }
    NB.syncCodeBoxes = syncCodeBoxes;
    var bj = $('btn-join');
    if (bj) bj.onclick = function () {
      var c = ($('join-code') ? $('join-code').value : '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (c.length < 4) { if ($('join-code') && $('join-code').focus) $('join-code').focus(); return; }
      NB.sfx.play('tap'); NB.joinRoom(c);
    };
    var ji = $('join-code');
    if (ji) {
      ji.addEventListener('input', function () {
        var v = ji.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        if (ji.value !== v) ji.value = v;
        syncCodeBoxes(v);
        if (v.length === 4) {
          if (ji.__lastAuto !== v) {
            ji.__lastAuto = v;
            if (NB.joinRoom) NB.joinRoom(v);
          }
        } else {
          ji.__lastAuto = '';
        }
      });
      ji.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { NB.sfx.play('tap'); NB.joinRoom(ji.value); } });
    }
    var cp = $('code-pill');
    if (cp) cp.onclick = function (ev) {
      if (ev && ev.target && ev.target.id === 'btn-join') return;
      if (ji && ji.focus) { try { ji.focus(); } catch (eF) {} }
    };
    var br = $('btn-rooms');
    if (br) br.onclick = function () { NB.sfx.play('tap'); if (NB.openOnlineModal) NB.openOnlineModal(); else NB.openRoomsModal(); };
    var bn = $('btn-notice');
    if (bn) bn.onclick = function () { NB.sfx.play('tap'); NB.openNotice(false); };
    /* 친구 초대 · 공유 버튼 (로비 우상단 · 대기방 헤더 · 설정 시트) */
    ['btn-invite', 'btn-room-invite', 'btn-invite-settings'].forEach(function (id) {
      var bi = $(id);
      if (bi) bi.onclick = function () { NB.sfx.play('tap'); if (NB.openInviteSheet) NB.openInviteSheet(); };
    });

    NB.showScreen('lobby');
    NB.maybeShowNotice();
    NB.startLobbyPoll();
    /* v2.1.0 — 상점·경제 초기화: localStorage 서명 스냅샷을 서버로 먼저 자동 동기화한 뒤 프로필을 읽는다 */
    if (NB.shopInit) NB.shopInit();
    /* v2.9.0 — 프로필을 읽은 뒤 첫 접속 입구(welcome)를 먼저 판정하고,
       입구가 뜨면 ?room= 초대 링크 입장은 [시작하기] 이후로 미룬다 */
    function afterProfileBoot() {
      var held = false;
      try { if (NB.welcomeCheck) held = !!NB.welcomeCheck(); } catch (eW) {}
      if (!held && NB.applyInviteFromUrl) NB.applyInviteFromUrl();
    }
    if (NB.shopBoot) {
      NB.shopBoot().then(function () { return NB.loadProfile(); }).then(afterProfileBoot, afterProfileBoot);
    } else {
      var lp0 = NB.loadProfile();
      if (lp0 && typeof lp0.then === 'function') lp0.then(afterProfileBoot, afterProfileBoot);
      else afterProfileBoot();
    }
    NB.refreshRooms();
    /* v1.9.6 — 새로고침/재실행 후 아직 살아 있는 내 방이 있으면 로비 상단에 복귀 배너 */
    if (NB.checkLastRoom) NB.checkLastRoom();
    /* v1.9.4 — 접속 감지(heartbeat) + 온라인 초대 폴링(3.5초) 시작 */
    if (NB.startOnlineTimers) NB.startOnlineTimers();
    if (NB.heartbeat) NB.heartbeat();
    if (NB.checkInvites) NB.checkInvites();

    /* 웹 어댑터: 피클 앱은 initialData 를 주입하지만 독립 웹은 /api/load 에서 게임 카탈로그를 받아 온다 */
    NB.api('api/load').then(function (res) {
      if (res && res.ok && res.games && res.games.length) {
        NB.data = res;
        if (NB.renderGameGrid) NB.renderGameGrid();
        /* v2.3.0 — ?room= 링크로 곧장 입장하면 join 이 api/load 보다 먼저 끝날 수 있다.
           그때 대기방이 FALLBACK 메타(설정 없음)로 그려진 채 굳지 않도록 강제로 다시 그린다 */
        if (NB.screen === 'room') { NB.lobbySig = ''; if (NB.renderRoom) NB.renderRoom(); }
      }
    });

    /* ?room=QL2X 카톡 링크로 들어오면 자동으로 그 방에 입장 — v2.9.0 부터는 첫 접속 입구가 닫힌 뒤(afterProfileBoot) 처리한다 */

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        /* v1.9.6 — 탭을 떠나는 순간 이탈 신호(away)를 보내 상대 화면에 '연결 끊김' 배지가 뜨게 한다 */
        if (NB.sendAway) NB.sendAway();
        return;
      }
      if (NB.heartbeat) NB.heartbeat();
      if (NB.checkInvites) NB.checkInvites();
      if (NB.screen === 'lobby') { NB.refreshRooms(); if (NB.checkLastRoom) NB.checkLastRoom(); }
      else if (NB.pollRoomNow) NB.pollRoomNow();
    });
    /* v1.9.6 — 탭 닫기 · 앱 강제 종료 순간에도 sendBeacon/keepalive 로 즉시 away */
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', function () { if (NB.sendAway) NB.sendAway(); });
    }
    window.addEventListener('pointerdown', function () {
      // first gesture unlocks AudioContext on mobile
      try { if (window.AudioContext || window.webkitAudioContext) NB.sfx.play('tap'); } catch (e) {}
    }, { once: true });
  };
})();
