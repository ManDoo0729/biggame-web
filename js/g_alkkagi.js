/* 빅게임 — 알까기 (Alkkagi) · v2.6.0
   - v2.6.0: 시작 시 배치 단계(내 진영에 돌을 하나씩 눌러 놓기 · 옮기기 · [배치 완료]) · 드래그 경로 가이드선 제거
   - v2.0.0
   - 따뜻한 허니 오크 19×19 원목 바둑판 + 광택 흑/백 돌
   - v2.0.0 — 리얼 2D 탄성 충돌 물리(서버)의 키프레임를 60fps 로 보간 재생
   - 반원 컬러 파워 게이지: 초록(SAFE) → 노랑(적당) → 빨강(강함 · 빗나가면 내 돌도 아웃 위험)
   - requestAnimationFrame 60fps 보간 재생 · 마찰 감속 · 충돌 파동/흔들림 · 매끄러운 슬링샷 드래그
   - 새총(반대) 조작: 당긴 방향의 정반대로 발사. seat 1 은 180° 회전(내 돌이 항상 아래). */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var BOARD = 100.0;
  var STONE_R = 4.3;
  var GRID_N = 18;            /* 19×19 교차점 → 18칸 */
  var PULL_FULL = 34.0;       /* 최대 파워를 만드는 당김 거리(보드 단위) */
  /* v2.2.0 — 판 밖으로 떨어진 돌의 낙하 연출 (속도 벡터 유지 + 중력 가속 + z축 느낌 축소·회전) */
  var FALL_DUR = 0.78;        /* 떨어져 나간 순간 → 착지까지 (초) */
  var FALL_GRAV = 150.0;      /* 화면 아래쪽 중력 가속 (보드 단위/초²) */

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  /* 새총(반대) 조작 계산 — 당김(pull) 벡터와 파워 → 발사(launch) 벡터.
     화면의 조준선·파워 게이지·실제 전송이 모두 이 함수 하나를 쓴다. */
  NB.alkkagiAim = function (pullX, pullY, power) {
    var len = Math.sqrt(pullX * pullX + pullY * pullY) || 0;
    var pw = power === undefined ? NB.clamp(len / PULL_FULL, 0, 1) : power;
    if (len < 1e-9) return { pullX: pullX || 0, pullY: pullY || 0, launchX: 0, launchY: 0, power: pw, pullLen: 0 };
    return { pullX: pullX, pullY: pullY, launchX: -pullX / len, launchY: -pullY / len, power: pw, pullLen: len };
  };

  /* v2.0.0 — 파워 구간 색: 초록(안전) → 노랑(적당) → 빨강(강함 · 빗나가면 내 돌도 밖으로) */
  function powerTone(p, safeP, dangerP) {
    if (p >= dangerP) return { key: 'danger', label: '강함! 빗나감 주의', color: '#E0483E' };
    if (p >= safeP) return { key: 'good', label: '적당', color: '#E3A52B' };
    return { key: 'safe', label: '안전', color: '#2F9E5B' };
  }
  function powerColor(t, safeP, dangerP) {
    /* 0..1 → RGB 그라데이션: 초록 → 연두 → 노랑 → 주황 → 빨강 */
    var stops = [
      [0.0, [53, 179, 110]],
      [safeP * 0.85, [139, 205, 92]],
      [safeP, [171, 214, 80]],
      [(safeP + dangerP) / 2, [241, 201, 74]],
      [dangerP, [240, 143, 60]],
      [Math.min(1, dangerP + 0.06), [224, 75, 66]],
      [1.0, [214, 58, 58]],
    ];
    if (t <= 0) return 'rgb(53,179,110)';
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i];
        var k = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
        var r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * k);
        var g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * k);
        var bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * k);
        return 'rgb(' + r + ',' + g + ',' + bl + ')';
      }
    }
    return 'rgb(214,58,58)';
  }
  GAMES._alkkagiPowerTone = powerTone;
  GAMES._alkkagiPowerColor = powerColor;

  /* v1.9.3 — 1인칭 뷰 회전: seat 0 = 아래 진영(그대로) · seat 1 = 위 진영 → 보드를 180° 돌려 내 돌이 항상 아래에 온다 */
  function viewRotFor(me) { return me === 1 ? 180 : 0; }
  /* 화면에서 당긴 벡터(화면 좌표) → 서버로 보낼 당김 벡터(서버 좌표). 180° 회전이면 부호를 뒤집는다 */
  function toServerVec(rot, dx, dy) { return rot === 180 ? [-dx, -dy] : [dx, dy]; }
  GAMES._alkkagiViewRot = viewRotFor;
  GAMES._alkkagiToServerVec = toServerVec;

  GAMES.alkkagi = {
    init: function (ui) {
      ui._anim = null;
      ui._animKey = '';
      ui._drag = null;
      ui._raf = 0;
      ui._canvas = null;
      ui._lastView = null;
      ui._ctx = null;
      ui._lockAt = 0;
      ui._pd = null;        /* v2.6.0 — 배치 단계 포인터 상태 */
      ui._akMsgT = 0;
    },

    stripExtra: function (st, p, i) {
      return '돌 ' + (p.alive !== undefined ? p.alive : '-');
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'shoot') {
        ui._lastShotFxSeq = f.n;
        ui._overshootFx = !!f.overshoot;
      }
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var rot = viewRotFor(me);
      var safeP = (typeof view.safePower === 'number') ? view.safePower : 0.45;
      var dangerP = (typeof view.dangerPower === 'number') ? view.dangerPower : 0.85;
      /* 서버 좌표의 돌 배열 → 화면 좌표(내 돌이 항상 아래)로 변환한 새 배열 */
      function dispStones(arr) {
        if (!rot || !arr) return arr;
        var out = [];
        for (var di = 0; di < arr.length; di++) {
          var ds = arr[di];
          if (!ds || ds.x < -900) { out.push(ds); continue; }
          out.push({ x: BOARD - ds.x, y: BOARD - ds.y, alive: ds.alive });
        }
        return out;
      }
      var players = view.players || [];
      var shots = view.lastShot || null;
      /* v2.6.0 — 배치 단계: 내 진영(아래 절반)에 알을 하나씩 놓고 [배치 완료] → 둘 다 완료하면 발사 대전 */
      var isPlace = view.stage === 'place' && view.phase === 'playing';
      var placeLimit = view.placeLimit || view.stoneCount || 7;
      var myPlaced = view.myPlaced || 0;
      var myReady = !!view.myReady;
      var oppReady = !!view.oppReady;
      var PLACE_LO = BOARD / 2 + STONE_R;
      var PLACE_GAP = (typeof view.placeGap === 'number') ? view.placeGap : 0.8;
      function toServerPos(x, y) { return rot ? [BOARD - x, BOARD - y] : [x, y]; }
      function placeErrAt(arr, x, y, ignoreIdx) {
        if (x < STONE_R || x > BOARD - STONE_R || y < STONE_R || y > BOARD - STONE_R) return '보드 밖에는 놓을 수 없어요';
        if (y < PLACE_LO - 1e-6 || y > BOARD - STONE_R + 1e-6) return '내 진영(경계선 안쪽)에만 놓을 수 있어요';
        for (var pi = 0; pi < arr.length; pi++) {
          var ps = arr[pi];
          if (!ps || ps.alive === false || ps.x < -900 || pi === ignoreIdx) continue;
          if (Math.hypot(ps.x - x, ps.y - y) < 2 * STONE_R + PLACE_GAP) return '이미 놓인 돌과 너무 가까워요';
        }
        return null;
      }
      var animSeqKey = (view.shotCount || 0) + ':' + (shots ? shots.seq : 0);

      /* 새 발사 궤적이 들어오면 애니메이션 시작 (프레임이 있으면) */
      if (shots && shots.frames && shots.frames.length > 1 && ui._animKey !== animSeqKey) {
        ui._animKey = animSeqKey;
        ui._animDone = false;
        ui._anim = { shot: shots, start: (window.performance ? performance.now() : Date.now()), dur: shots.dur || 1.2 };
        ui._akLand = {};
        ui._akLandPulse = null;
      }
      ui._lastView = view;

      var wrap = el('div', 'ak-wrap');
      board.appendChild(wrap);

      /* ---- 상단 원목 헤더: 좌우 돌 개수 + 차례 ---- */
      var head = el('div', 'ak-head');
      var chipL = null, chipR = null;
      players.forEach(function (p, i) {
        var mine = i === me;
        var chip = el('div', 'ak-chip' + (mine ? ' me' : ' opp') + (p.isTurn ? ' turn' : '') + (p.alive === 0 ? ' out' : ''));
        var dot = el('span', 'ak-dot ' + (i === 0 ? 'white' : 'black'));   /* v1.9.9 시안: 내 돌(아래)=흰 돌 · 상대(위)=검은 돌 */
        chip.appendChild(dot);
        chip.appendChild(el('span', 'ak-cname', mine ? '내 돌' : (p.name || '상대')));
        chip.appendChild(el('b', 'ak-cnum', String(p.alive)));
        if (i === me) chipL = chip; else chipR = chip;
        head.appendChild(chip);
      });
      var turnP = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      var turnTxt = view.phase !== 'playing' ? '끝' : (isPlace ? (myReady ? (oppReady ? '곧 시작!' : '배치 완료') : '배치 중') : (view.turn === null ? '…' : (view.turn === me ? '내 차례' : ((turnP ? turnP.name + (turnP.bot ? ' AI' : '') : '상대')))));
      head.appendChild(el('span', 'ak-turn ' + ((isPlace ? (!myReady && myPlaced < placeLimit) : (view.turn === me)) && view.phase === 'playing' ? 'mine' : ''), turnTxt));
      wrap.appendChild(head);

      var box = el('div', 'ak-boardbox');
      var canvas = el('canvas', 'ak-canvas');
      canvas.setAttribute('aria-label', '알까기 원목 보드 — 내 돌을 드래그해 발사');
      box.appendChild(canvas);
      wrap.appendChild(box);

      var status = el('div', 'ak-status');
      var myTurn = view.phase === 'playing' && view.turn === me && !(shots && ui._anim && !ui._animDone);
      function idleStatus() {
        if (view.phase !== 'playing') status.textContent = '게임 종료';
        else if (isPlace) {
          if (myReady) status.textContent = oppReady ? '배치 완료! 곧 시작…' : '배치 완료! 상대를 기다리는 중…';
          else if (myPlaced >= placeLimit) status.textContent = '다 놓았어요 — [배치 완료]를 누르세요';
          else status.textContent = '내 진영을 눌러 알을 놓으세요 (' + myPlaced + '/' + placeLimit + ')';
        } else if (view.turn === null) status.textContent = '돌이 움직이는 중…';
        else if (view.turn === me) status.textContent = '내 차례 — 내 돌을 뒤로 당겨 발사!';
        else {
          var tp = players[view.turn];
          status.textContent = (tp ? tp.name + (tp.bot ? ' AI' : '') : '상대') + ' 차례…';
        }
      }
      idleStatus();
      if (view.phase === 'playing' && shots && ui._anim && !ui._animDone) {
        if (shots.selfLost && shots.selfLost.length) status.textContent = '과한 힘! 내 돌도 함께 아웃!';
        else if (shots.overshoot) status.textContent = '강력 충돌!';
      }
      status.className = 'ak-status' + ((isPlace ? (!myReady) : (view.turn === me)) && view.phase === 'playing' ? ' mine' : '');
      function flashStatus(msg, bad) {
        if (!status) return;
        status.textContent = msg;
        status.className = 'ak-status' + (bad ? ' bad' : '');
        try { if (NB.haptic) NB.haptic(8); } catch (e0) {}
        try { clearTimeout(ui._akMsgT); } catch (e1) {}
        ui._akMsgT = setTimeout(function () { try { if (status.parentNode) idleStatus(); } catch (e2) {} }, 1500);
      }
      wrap.appendChild(status);

      /* ---- Canvas 준비 ---- */
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var vwBudget = (window.innerWidth || 390) - 24;
      var vhBudget = (window.innerHeight || 844) - 290;
      var cssSize = Math.min(vwBudget, vhBudget, 460);
      if (cssSize < 220) cssSize = 220;
      var size = Math.round(cssSize);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';
      if (ui._raf && window.cancelAnimationFrame) { try { window.cancelAnimationFrame(ui._raf); } catch (e) {} ui._raf = 0; }
      var c2d = null;
      try { c2d = canvas.getContext ? canvas.getContext('2d') : null; } catch (e2) { c2d = null; }
      ui._canvas = canvas;
      ui._c2d = c2d;
      ui._size = size;
      ui._dpr = dpr;
      ui._cssSize = cssSize;
      ui._myTurn = myTurn;
      ui._ctxGame = ctx;

      var frame = size * 0.058;         /* 원목 테두리 두께 */
      var bx0 = frame, by0 = frame, bw = size - frame * 2;
      ui._pad = bx0; ui._inner = bw;
      function toPx(v) { return bx0 + (v / BOARD) * bw; }
      function toBoard(px, py) { return [(px - bx0) / bw * BOARD, (py - by0) / bw * BOARD]; }
      ui._toBoard = toBoard;
      var Rpx = (STONE_R / BOARD) * bw;

      function findFrame(frames, t) {
        var lo = 0, hi = frames.length - 1;
        while (lo < hi) {
          var mid = (lo + hi) >> 1;
          if (frames[mid][0] < t) lo = mid + 1; else hi = mid;
        }
        return lo;
      }

      /* v2.5.1 — 알까기 후공(2P) 턴 시작 버그 수정:
         상대가 쏜 돌 궤적 애니메이션이 끝나기 전에 서버가 다음 사람 차례(turn=me)로 넘겨 주면,
         그 렌더 시점엔 ui._anim 이 아직 진행 중이라 myTurn=false 로 계산돼 ui._myTurn 이 false 로 굳어 버렸다
         (그 뒤 애니메이션이 끝나도 다시 렌더가 없어 영원히 발사·드래그가 먹지 않음).
         → 애니메이션이 끝나는 순간 내 차례가 되어 있으면 입력 잠금(ui._myTurn)을 풀어 준다. */
      function unlockMyTurnIfReady() {
        var lv = ui._lastView || view;
        if (!lv || lv.phase !== 'playing' || lv.turn !== me) return;
        ui._myTurn = true;
        if (status) {
          if (status.textContent !== '내 차례 — 내 돌을 뒤로 당겨 발사!') status.textContent = '내 차례 — 내 돌을 뒤로 당겨 발사!';
          if (status.className !== 'ak-status mine') status.className = 'ak-status mine';
          try { status.style.removeProperty('--tone'); } catch (e0) {}
        }
      }

      function currentStones(now) {
        var anim = ui._anim;
        if (anim && anim.shot && anim.shot.frames && anim.shot.frames.length > 1 && !ui._animDone) {
          var el2 = (now - anim.start) / 1000;
          var frames = anim.shot.frames;
          var total = frames[frames.length - 1][0] || anim.dur || 0.1;
          /* v2.2.0 — 떨어지는 돌(offs)의 낙하가 끝날 때까지 연출을 유지한다 */
          var offs0 = anim.shot.offs || [];
          var fallEnd = total;
          for (var oi = 0; oi < offs0.length; oi++) {
            var oe = (offs0[oi].t || 0) + FALL_DUR * 1.1;
            if (oe > fallEnd) fallEnd = oe;
          }
          if (el2 >= fallEnd + 0.12) {
            ui._animDone = true;
            ui._anim = null;
            unlockMyTurnIfReady();
            return { stones: dispStones(ui._lastView ? ui._lastView.stones : view.stones), anim: null };
          }
          var t = Math.min(total, Math.max(0, el2));
          var idx = findFrame(frames, t);
          var f1 = frames[idx] || frames[frames.length - 1];
          var f0 = frames[Math.max(0, idx - 1)];
          var t0 = f0[0], t1 = f1[0];
          var k = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
          var out = [];
          var n = (f0.length - 1) / 2;
          for (var i = 0; i < n; i++) {
            var x0 = f0[1 + i * 2], y0 = f0[2 + i * 2];
            var x1 = f1[1 + i * 2], y1 = f1[2 + i * 2];
            if (x1 < 0 && x0 < 0) { out.push({ x: -999, y: -999, alive: false }); continue; }
            if (x1 < 0) { out.push({ x: -999, y: -999, alive: false }); continue; }
            if (x0 < 0) x0 = x1, y0 = y1;
            out.push({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, alive: true });
          }
          return { stones: dispStones(out), anim: { shot: anim.shot, el: el2, t: t, dur: total } };
        }
        return { stones: dispStones(ui._lastView ? ui._lastView.stones : view.stones), anim: null };
      }
      ui._currentStones = currentStones;

      /* ---- 원목 보드 판 ---- */
      function drawBoard(c) {
        /* 바깥 나무 테두리 */
        roundRect(c, 1.5, 1.5, size - 3, size - 3, size * 0.045);
        var wg = c.createLinearGradient(0, 0, size, size);
        wg.addColorStop(0, '#E7BE84');
        wg.addColorStop(0.45, '#D7A25F');
        wg.addColorStop(1, '#B87F3F');
        c.fillStyle = wg;
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = 'rgba(110,70,30,0.55)';
        c.stroke();

        /* 안쪽 판면 (허니 오크) */
        roundRect(c, bx0 - 4, by0 - 4, bw + 8, bw + 8, size * 0.028);
        var bg = c.createLinearGradient(bx0, by0, bx0 + bw, by0 + bw);
        bg.addColorStop(0, '#F3CE97');
        bg.addColorStop(0.35, '#E9B978');
        bg.addColorStop(0.7, '#DFAA64');
        bg.addColorStop(1, '#D19850');
        c.fillStyle = bg;
        c.fill();
        c.strokeStyle = 'rgba(120,75,30,0.55)';
        c.lineWidth = 1.5;
        c.stroke();

        /* 나무결 (은은한 곡선) */
        c.save();
        roundRect(c, bx0 - 4, by0 - 4, bw + 8, bw + 8, size * 0.028);
        c.clip();
        c.strokeStyle = 'rgba(150,95,40,0.10)';
        c.lineWidth = 1;
        for (var g = 0; g < 9; g++) {
          var gy = by0 + bw * (g + 0.5) / 9;
          c.beginPath();
          c.moveTo(bx0 - 8, gy);
          c.bezierCurveTo(bx0 + bw * 0.35, gy - 6 + (g % 3) * 3, bx0 + bw * 0.65, gy + 7 - (g % 2) * 4, bx0 + bw + 8, gy);
          c.stroke();
        }
        /* 상단 하이라이트 */
        var hg = c.createLinearGradient(0, by0, 0, by0 + bw * 0.35);
        hg.addColorStop(0, 'rgba(255,246,224,0.34)');
        hg.addColorStop(1, 'rgba(255,246,224,0)');
        c.fillStyle = hg;
        c.fillRect(bx0, by0, bw, bw * 0.35);
        c.restore();

        /* 19×19 격자 */
        c.strokeStyle = 'rgba(92,58,24,0.50)';
        c.lineWidth = 1;
        for (var i = 0; i <= GRID_N; i++) {
          var p = bx0 + (bw * i) / GRID_N;
          c.beginPath(); c.moveTo(p, by0); c.lineTo(p, by0 + bw); c.stroke();
          c.beginPath(); c.moveTo(bx0, p); c.lineTo(bx0 + bw, p); c.stroke();
        }
        /* 바깥 테두리선은 살짝 굵게 */
        c.lineWidth = 2;
        c.strokeStyle = 'rgba(80,48,18,0.62)';
        c.strokeRect(bx0, by0, bw, bw);
        /* 화점 (3·9·15 줄) */
        c.fillStyle = 'rgba(74,44,16,0.72)';
        [3, 9, 15].forEach(function (gx) {
          [3, 9, 15].forEach(function (gy) {
            var px = bx0 + (bw * gx) / GRID_N, py = by0 + (bw * gy) / GRID_N;
            c.beginPath(); c.arc(px, py, Math.max(2.2, size * 0.0065), 0, Math.PI * 2); c.fill();
          });
        });
      }

      function drawStone(c, px, py, owner, opts) {
        opts = opts || {};
        var rr = Rpx * (opts.scale || 1);
        /* 그림자 */
        c.beginPath();
        c.ellipse(px + rr * 0.14, py + rr * 0.32, rr * 0.98, rr * 0.78, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(60,32,8,0.30)';
        c.fill();
        /* 본체 */
        var gr = c.createRadialGradient(px - rr * 0.36, py - rr * 0.4, rr * 0.08, px, py, rr * 1.05);
        if (owner === 0) {
          /* v1.9.9 시안: 내 돌 = 광택 흰 돌 */
          gr.addColorStop(0, '#FFFFFF');
          gr.addColorStop(0.5, '#F6F1E4');
          gr.addColorStop(0.85, '#DCD2BC');
          gr.addColorStop(1, '#B9AC90');
        } else {
          gr.addColorStop(0, '#7C7F88');
          gr.addColorStop(0.35, '#3A3C42');
          gr.addColorStop(0.8, '#17181C');
          gr.addColorStop(1, '#08090B');
        }
        c.beginPath();
        c.arc(px, py, rr, 0, Math.PI * 2);
        c.fillStyle = gr;
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = owner === 0 ? 'rgba(120,95,55,0.5)' : 'rgba(255,255,255,0.14)';
        c.stroke();
        /* 광택 하이라이트 */
        c.beginPath();
        c.ellipse(px - rr * 0.34, py - rr * 0.38, rr * 0.34, rr * 0.2, -0.6, 0, Math.PI * 2);
        c.fillStyle = owner === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.42)';
        c.fill();
        c.beginPath();
        c.arc(px + rr * 0.36, py + rr * 0.42, rr * 0.14, 0, Math.PI * 2);
        c.fillStyle = owner === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.10)';
        c.fill();
      }

      function drawPowerArc(c, cx, cy, power) {
        var rad = Math.max(44, Rpx * 3.9);
        var a0 = Math.PI * 1.06, a1 = Math.PI * 1.94;
        var segs = 44;
        c.save();
        c.lineCap = 'round';
        for (var i = 0; i < segs; i++) {
          var t0 = i / segs, t1 = (i + 1) / segs;
          c.beginPath();
          c.arc(cx, cy, rad, a0 + (a1 - a0) * t0, a0 + (a1 - a0) * t1 + 0.012);
          c.strokeStyle = powerColor((t0 + t1) / 2, safeP, dangerP);
          c.lineWidth = Math.max(7, size * 0.021) * (0.82 + 0.35 * t0);
          c.stroke();
        }
        /* 게이지 테두리 그림자 링 */
        c.beginPath();
        c.arc(cx, cy, rad + Math.max(5, size * 0.014), a0, a1);
        c.strokeStyle = 'rgba(255,255,255,0.35)';
        c.lineWidth = 1.5;
        c.stroke();
        /* 바늘 (현재 파워) */
        var ang = a0 + (a1 - a0) * NB.clamp(power, 0, 1);
        var nx0 = cx + Math.cos(ang) * (rad - 10), ny0 = cy + Math.sin(ang) * (rad - 10);
        var nx1 = cx + Math.cos(ang) * (rad + 10), ny1 = cy + Math.sin(ang) * (rad + 10);
        c.beginPath(); c.moveTo(nx0, ny0); c.lineTo(nx1, ny1);
        c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
        c.beginPath();
        c.arc(nx1, ny1, Math.max(4, size * 0.011), 0, Math.PI * 2);
        c.fillStyle = powerColor(NB.clamp(power, 0, 1), safeP, dangerP);
        c.fill();
        c.strokeStyle = '#FFFFFF'; c.lineWidth = 2; c.stroke();
        /* SAFE · DANGER 라벨 */
        var fs = Math.max(10, Math.round(size * 0.028));
        c.font = '800 ' + fs + 'px system-ui, -apple-system, sans-serif';
        c.textBaseline = 'middle';
        var lx = cx + Math.cos(a0) * (rad + 6), ly = cy + Math.sin(a0) * (rad + 4);
        c.textAlign = 'right';
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.9)';
        c.strokeText('SAFE', lx, ly);
        c.fillStyle = '#2E9E5B';
        c.fillText('SAFE', lx, ly);
        var rx2 = cx + Math.cos(a1) * (rad + 6), ry2 = cy + Math.sin(a1) * (rad + 4);
        c.textAlign = 'left';
        c.strokeText('DANGER', rx2, ry2);
        c.fillStyle = '#D4433A';
        c.fillText('DANGER', rx2, ry2);
        c.restore();
      }

      /* v2.2.0 — 판 밖으로 떨어진 돌: 밀린 속도 벡터를 그대로 유지해 가장자리 밖으로 튕겨 나가고,
         중력 가속으로 낙하하며 scale 1.0 → 0.55 · 살짝 기울어짐 · 그림자가 멀어지며 흐려짐 · 알파 페이드아웃.
         착지 순간 묵직한 바둑돌/나무 바닥 착지음 + 미세한 화면 흔들림 + 링 이펙트. */
      function drawFalling(c, cur, liveView) {
        if (!cur.anim || !cur.anim.shot) return;
        var offs = cur.anim.shot.offs || [];
        if (!offs.length) return;
        var seqKey = String(cur.anim.shot.seq !== undefined ? cur.anim.shot.seq : '0');
        if (!ui._akLand) ui._akLand = {};
        var stArr = liveView.stones || [];
        var landT = FALL_DUR * 0.72;
        for (var i = 0; i < offs.length; i++) {
          var off = offs[i];
          var dt = cur.anim.el - (off.t || 0);
          if (dt < 0) continue;
          if (dt > FALL_DUR * 1.12 + 0.15) continue;
          var vx = off.vx || 0, vy = off.vy || 0;
          var x0 = rot ? BOARD - off.x : off.x;
          var y0 = rot ? BOARD - off.y : off.y;
          var vx2 = rot ? -vx : vx;
          var vy2 = rot ? -vy : vy;
          var tused = Math.min(dt, FALL_DUR * 1.12);
          var p = Math.min(1, dt / FALL_DUR);
          var bx = x0 + vx2 * tused;
          var by = y0 + vy2 * tused + 0.5 * FALL_GRAV * tused * tused;
          var px = toPx(bx), py = toPx(by);
          var idx = -1;
          for (var j = 0; j < stArr.length; j++) if (stArr[j].id === off.id) { idx = j; break; }
          var owner = idx >= 0 ? stArr[idx].owner : 1;
          var sc = 1 - 0.45 * p;
          var tilt = vx2 * 0.011 * p + (vx2 >= 0 ? 1 : -1) * 0.32 * p;
          var alpha = p < 0.66 ? 1 : Math.max(0, (1 - p) / 0.34);
          /* 그림자: 돌에서 멀어지며 커지고 흐려짐 */
          var shx = toPx(x0 + vx2 * tused * 0.5);
          var shy = toPx(y0 + vy2 * tused * 0.5 + 2 + 22 * p);
          var shR = Rpx * (1.0 + 0.55 * p);
          var shA = 0.30 * (1 - 0.85 * p);
          if (shA > 0.006) {
            var sg = c.createRadialGradient(shx, shy, shR * 0.25, shx, shy, shR * 1.2);
            sg.addColorStop(0, 'rgba(40,22,6,' + (shA * 1.8).toFixed(3) + ')');
            sg.addColorStop(0.6, 'rgba(40,22,6,' + shA.toFixed(3) + ')');
            sg.addColorStop(1, 'rgba(40,22,6,0)');
            c.beginPath();
            c.ellipse(shx, shy, shR * 1.2, shR * 0.82, 0, 0, Math.PI * 2);
            c.fillStyle = sg;
            c.fill();
          }
          /* 돌 본체 — 스케일 축소 · 기울어짐 · 페이드아웃 */
          if (alpha > 0.01) {
            c.save();
            c.globalAlpha = alpha;
            c.translate(px, py);
            c.rotate(tilt);
            c.scale(sc, sc);
            drawStone(c, 0, 0, owner, { scale: 1 });
            c.restore();
          }
          /* 착지: 묵직한 착지음 + 미세 흔들림 + 링 이펙트 (돌마다 1회) */
          var pid = seqKey + ':' + off.id;
          if (dt >= landT && !ui._akLand[pid]) {
            ui._akLand[pid] = 1;
            try { NB.sfx.play('stoneDrop'); } catch (e0) {}
            try { NB.haptic(10); } catch (e1) {}
            var ltx = x0 + vx2 * landT;
            var lty = y0 + vy2 * landT + 0.5 * FALL_GRAV * landT * landT;
            ui._akLandPulse = { x: toPx(ltx), y: toPx(lty), at: cur.anim.el };
          }
        }
        /* 착지 링 이펙트 */
        var lp = ui._akLandPulse;
        if (lp) {
          var ld = cur.anim.el - lp.at;
          if (ld >= 0 && ld < 0.32) {
            var kk2 = ld / 0.32;
            c.beginPath();
            c.arc(lp.x, lp.y, Rpx * (0.5 + kk2 * 1.6), 0, Math.PI * 2);
            c.strokeStyle = 'rgba(255,244,214,' + (0.78 * (1 - kk2)).toFixed(2) + ')';
            c.lineWidth = 2.4 * (1 - kk2) + 0.6;
            c.stroke();
          } else if (ld >= 0.32) {
            ui._akLandPulse = null;
          }
        }
      }

      function draw(now) {
        if (!c2d) return;
        var c = c2d;
        var cur = currentStones(now);
        var stones = cur.stones || [];
        var liveView = ui._lastView || view;
        var drag = ui._drag;
        var shakeX = 0, shakeY = 0;
        var impacts = (cur.anim && cur.anim.shot && cur.anim.shot.impacts) || [];

        /* 충돌 흔들림 (0.25초 감쇠) */
        if (cur.anim) {
          for (var ii = 0; ii < impacts.length; ii++) {
            var im = impacts[ii];
            var dt = cur.anim.t - (im.t || 0);
            if (dt >= 0 && dt < 0.25) {
              var amp = (im.over ? 4.2 : 2.4) * (1 - dt / 0.25);
              shakeX += Math.sin(now * 0.09 + ii) * amp;
              shakeY += Math.cos(now * 0.11 + ii) * amp;
            }
          }
        }
        /* v2.2.0 — 떨어진 돌 착지 순간의 미세한 화면 흔들림 (0.16초 감쇠 · 과하지 않게) */
        if (cur.anim && ui._akLandPulse) {
          var ldS = cur.anim.el - ui._akLandPulse.at;
          if (ldS >= 0 && ldS < 0.16) {
            var la = 2.1 * (1 - ldS / 0.16);
            shakeX += Math.sin(now * 0.16) * la;
            shakeY += Math.cos(now * 0.19) * la * 0.7;
          }
        }
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, size, size);
        c.save();
        c.translate(shakeX, shakeY);

        drawBoard(c);

        /* v2.6.0 — 배치 단계: 내 진영(아래 절반)을 은은하게 강조 + 중앙 경계선 */
        if (isPlace) {
          var zx0 = toPx(STONE_R), zx1 = toPx(BOARD - STONE_R);
          var zy0 = toPx(PLACE_LO), zy1 = toPx(BOARD - STONE_R);
          c.save();
          roundRect(c, zx0, zy0, zx1 - zx0, zy1 - zy0, Math.max(8, size * 0.02));
          c.fillStyle = myReady ? 'rgba(120,200,140,0.10)' : 'rgba(255,236,170,0.16)';
          c.fill();
          c.strokeStyle = myReady ? 'rgba(80,160,100,0.55)' : 'rgba(255,236,170,0.70)';
          c.lineWidth = 1.5;
          c.setLineDash([7, 6]);
          c.stroke();
          c.setLineDash([]);
          /* 중앙 경계선 (넘으면 못 놓는 선) */
          var cy = toPx(BOARD / 2);
          c.beginPath(); c.moveTo(zx0, cy); c.lineTo(zx1, cy);
          c.strokeStyle = 'rgba(120,70,30,0.55)'; c.lineWidth = 1.6; c.setLineDash([3, 5]); c.stroke(); c.setLineDash([]);
          c.restore();
        }

        /* 충돌 파동 */
        if (cur.anim) {
          for (var k2 = 0; k2 < impacts.length; k2++) {
            var im2 = impacts[k2];
            var d2 = cur.anim.t - (im2.t || 0);
            if (d2 >= 0 && d2 < 0.4) {
              var kk = d2 / 0.4;
              var ix = toPx(rot ? BOARD - im2.x : im2.x), iy = toPx(rot ? BOARD - im2.y : im2.y);
              c.beginPath();
              c.arc(ix, iy, Rpx * (0.9 + kk * (im2.over ? 3.6 : 2.2)), 0, Math.PI * 2);
              c.strokeStyle = im2.over
                ? 'rgba(224,72,62,' + (0.95 * (1 - kk)).toFixed(2) + ')'
                : 'rgba(255,255,255,' + (0.85 * (1 - kk)).toFixed(2) + ')';
              c.lineWidth = im2.over ? 3.4 : 2.2;
              c.stroke();
              if (im2.over) {
                c.beginPath();
                c.arc(ix, iy, Rpx * (0.5 + kk * 1.4), 0, Math.PI * 2);
                c.fillStyle = 'rgba(240,143,60,' + (0.35 * (1 - kk)).toFixed(2) + ')';
                c.fill();
              }
            }
          }
        }

        /* 드래그 조준 (새총 반대 방향) — v2.6.0: 경로 가이드선(점선·화살촉·첫 충돌 링) 제거, 고무줄 밴드 + 파워 게이지만 */
        if (drag && drag.active && drag.place) {
          /* 배치 단계: 돌을 끌어 옮기는 중 — 놓을 자리에 반투명 고스트 + 가능/불가 링 */
          var gx = drag.curX, gy = drag.curY;
          var gErr = placeErrAt(stones, gx, gy, drag.idx);
          var gpx = toPx(gx), gpy = toPx(gy);
          c.save();
          c.globalAlpha = 0.62;
          drawStone(c, gpx, gpy, me, { scale: 1.05 });
          c.globalAlpha = 1;
          c.beginPath();
          c.arc(gpx, gpy, Rpx + 4, 0, Math.PI * 2);
          c.strokeStyle = gErr ? 'rgba(224,72,62,0.95)' : 'rgba(86,180,110,0.95)';
          c.lineWidth = 2.6;
          c.stroke();
          c.restore();
        } else if (drag && drag.active) {
          var dStone = stones[drag.idx];
          if (dStone && dStone.alive !== false && dStone.x > -900) {
            var sx = toPx(dStone.x), sy = toPx(dStone.y);
            var pullX = drag.curX - dStone.x, pullY = drag.curY - dStone.y;
            var len = Math.sqrt(pullX * pullX + pullY * pullY) || 1;
            var power = NB.clamp(len / PULL_FULL, 0, 1);
            var aim = NB.alkkagiAim(pullX, pullY, power);
            ui._aim = aim;
            ui._power = power;
            var fx0 = toPx(drag.curX), fy0 = toPx(drag.curY);

            c.save();
            /* 고무줄 밴드: 손가락 → 돌 (반투명 흰색, 넓게) */
            c.lineCap = 'round';
            c.strokeStyle = 'rgba(255,255,255,0.34)';
            c.lineWidth = Rpx * 0.9;
            c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(sx, sy); c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.65)';
            c.lineWidth = 2;
            c.setLineDash([2, 5]);
            c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(sx, sy); c.stroke();
            c.setLineDash([]);
            /* 당긴 손가락 손잡이 */
            c.beginPath(); c.arc(fx0, fy0, Math.max(5, Rpx * 0.42), 0, Math.PI * 2);
            c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
            c.strokeStyle = 'rgba(120,80,40,0.5)'; c.lineWidth = 1.5; c.stroke();
            /* 반원 컬러 파워 게이지 (v2.6.0 — 발사 경로를 미리 그려 주지 않는다: 손맛으로 당겨서 쏜다) */
            drawPowerArc(c, sx, sy, power);
            c.restore();
          }
        }

        /* v2.0.0 — 강력 충돌 배너: 내 돌이 빗나가 떨어졌으면 '과한 힘! 내 돌 아웃', 아니면 '강력 충돌!' */
        var shotSelfLost = cur.anim && cur.anim.shot && cur.anim.shot.selfLost && cur.anim.shot.selfLost.length;
        if (cur.anim && cur.anim.shot && (shotSelfLost || cur.anim.shot.overshoot) && cur.anim.t < 1.2) {
          var alpha = Math.min(1, 1.2 - cur.anim.t);
          c.save();
          c.globalAlpha = Math.max(0.25, alpha);
          var bw2 = Math.min(size - 60, 220), bh2 = Math.max(28, size * 0.075);
          roundRect(c, (size - bw2) / 2, by0 + bw * 0.045, bw2, bh2, bh2 / 2);
          c.fillStyle = shotSelfLost ? 'rgba(200,48,40,0.92)' : 'rgba(196,112,30,0.92)';
          c.fill();
          c.strokeStyle = 'rgba(255,220,210,0.9)'; c.lineWidth = 2; c.stroke();
          c.fillStyle = '#FFFFFF';
          c.font = '800 ' + Math.max(12, Math.round(size * 0.036)) + 'px system-ui, -apple-system, sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(shotSelfLost ? '과한 힘! 내 돌 아웃' : '강력 충돌!', size / 2, by0 + bw * 0.045 + bh2 / 2 + 1);
          c.restore();
        }

        /* 돌 그리기 */
        for (var si = 0; si < stones.length; si++) {
          var s = stones[si];
          if (!s || s.alive === false || s.x < -900) continue;
          var info = (liveView.stones && liveView.stones[si]) ? liveView.stones[si] : null;
          var owner = info ? info.owner : 0;
          var px = toPx(s.x), py = toPx(s.y);
          /* 내 차례 내 돌 표시 링 */
          if (ui._myTurn && owner === me) {
            c.beginPath();
            c.arc(px, py, Rpx + 4, 0, Math.PI * 2);
            c.strokeStyle = 'rgba(255,214,102,0.95)';
            c.lineWidth = 2.2;
            c.stroke();
            c.beginPath();
            c.arc(px, py, Rpx + 8, 0, Math.PI * 2);
            c.strokeStyle = 'rgba(255,214,102,0.30)';
            c.lineWidth = 2;
            c.stroke();
          }
          var isDragging = !!(drag && drag.active && drag.idx === si);
          drawStone(c, px, py, owner, { scale: isDragging ? 1.12 : 1 });
          if (isDragging) {
            c.beginPath();
            c.arc(px, py, Rpx * 1.12 + 4.5, 0, Math.PI * 2);
            c.strokeStyle = '#FFFFFF';
            c.lineWidth = 2.6;
            c.stroke();
          }
        }
        /* v2.2.0 — 판 밖으로 떨어져 나가는 돌들 (가장 위 레이어) */
        drawFalling(c, cur, liveView);
        c.restore();
      }

      function needsLoop() {
        if (ui._drag && ui._drag.active) return true;
        if (ui._anim && ui._anim.shot && !ui._animDone) {
          var fr = ui._anim.shot.frames || [];
          if (fr.length > 1) return true;
          var offsN = ui._anim.shot.offs || [];
          var nowMs = window.performance ? performance.now() : Date.now();
          var elN = (nowMs - ui._anim.start) / 1000;
          for (var ni = 0; ni < offsN.length; ni++) if (elN < (offsN[ni].t || 0) + FALL_DUR * 1.12) return true;
        }
        return false;
      }

      function loop(now) {
        ui._raf = 0;
        if (!ui._c2d || ui._canvas !== canvas) return;
        draw(now === undefined ? (window.performance ? performance.now() : Date.now()) : now);
        if (needsLoop() && window.requestAnimationFrame) {
          ui._raf = window.requestAnimationFrame(loop);
        }
      }
      ui._draw = draw;
      ui._loop = loop;

      draw(window.performance ? performance.now() : Date.now());
      if (needsLoop() && window.requestAnimationFrame) ui._raf = window.requestAnimationFrame(loop);

      /* ---- 포인터 조작 (드래그 조준 → 발사) ---- */
      function evBoard(ev) {
        var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: cssSize, height: cssSize };
        var rx = (ev.clientX - r.left) / (r.width || cssSize) * cssSize;
        var ry = (ev.clientY - r.top) / (r.height || cssSize) * cssSize;
        return toBoard(rx, ry);
      }
      function setDragUI() {
        if (ui._drag && ui._drag.active) {
          var p = ui._drag.power || 0;
          var tone = powerTone(p, safeP, dangerP) || { label: '', color: '' };
          status.textContent = Math.round(p * 100) + '% · ' + tone.label;
          status.className = 'ak-status drag ' + tone.key;
          status.style.setProperty('--tone', tone.color);
        } else {
          status.style.removeProperty('--tone');
          status.className = 'ak-status' + (view.turn === me && view.phase === 'playing' ? ' mine' : '');
          idleStatus();
        }
      }
      /* ---------- v2.6.0 — 배치 단계 포인터: 빈 곳 탭=놓기 · 내 돌 탭=집기 · 내 돌 끌기=옮기기 ---------- */
      function onDownPlace(ev) {
        if (!isPlace || myReady) return;
        var cur0 = ui._currentStones(0);
        var list0 = cur0.stones || [];
        var b = evBoard(ev);
        /* v2.6.0 — 배치 단계 히트 반경은 좁게(1.5R): 이웃 돌(기본 대형 간격 10.8) 옆에 놓으려고 탭했을 때
           옆 돌을 '집기'로 오해하지 않게 한다 */
        var hit = -1, bestD = STONE_R * 1.5;
        for (var i = 0; i < list0.length; i++) {
          var s = list0[i];
          if (!s || s.alive === false || s.x < -900) continue;
          var d = Math.hypot(s.x - b[0], s.y - b[1]);
          if (d < bestD) { bestD = d; hit = i; }
        }
        ui._pd = { sx: b[0], sy: b[1], hit: hit, moved: false, pointerId: ev.pointerId };
        if (hit >= 0) {
          ui._drag = { active: true, idx: hit, curX: b[0], curY: b[1], power: 0, place: true, pointerId: ev.pointerId };
        }
        if (ev.preventDefault) ev.preventDefault();
        if (!ui._raf && window.requestAnimationFrame) ui._raf = window.requestAnimationFrame(loop);
        else if (!window.requestAnimationFrame) draw(0);
      }
      function onUpPlace(ev) {
        var pd = ui._pd;
        ui._pd = null;
        var drag = ui._drag;
        ui._drag = null;
        if (ev && ev.preventDefault) ev.preventDefault();
        if (!pd || myReady || !ui._ctxGame) return;
        var cur0 = ui._currentStones(0);
        var list0 = cur0.stones || [];
        var lv = ui._lastView || view;
        var lvStones = lv.stones || [];
        var b = evBoard(ev);
        if (drag && drag.place && pd.moved && pd.hit >= 0) {
          /* 끌어서 옮기기 */
          var whyM = placeErrAt(list0, b[0], b[1], pd.hit);
          if (whyM) { flashStatus(whyM, true); return; }
          var inf = lvStones[pd.hit];
          var sp = toServerPos(b[0], b[1]);
          ui._ctxGame.send({ type: 'move', stone: inf ? inf.id : pd.hit, x: Math.round(sp[0] * 100) / 100, y: Math.round(sp[1] * 100) / 100 });
          return;
        }
        if (pd.hit >= 0) {
          /* 내 돌을 탭 → 집기(다시 놓을 수 있게) */
          var inf2 = lvStones[pd.hit];
          ui._ctxGame.send({ type: 'unplace', stone: inf2 ? inf2.id : pd.hit });
          return;
        }
        /* 빈 곳 탭 → 놓기 (진영·간격 검증) */
        if (myPlaced >= placeLimit) { flashStatus('알을 다 놓았어요 — [배치 완료]를 누르세요', true); return; }
        var why = placeErrAt(list0, b[0], b[1], -1);
        if (why) { flashStatus(why, true); return; }
        var sp2 = toServerPos(b[0], b[1]);
        ui._ctxGame.sfx('tap');
        ui._ctxGame.send({ type: 'place', x: Math.round(sp2[0] * 100) / 100, y: Math.round(sp2[1] * 100) / 100 });
      }
      function onDown(ev) {
        if (isPlace) return onDownPlace(ev);
        if (!ui._myTurn || ui._lockAt && (Date.now() - ui._lockAt) < 400) return;
        var cur = ui._currentStones(ui._anim ? (window.performance ? performance.now() : Date.now()) : 0);
        var stones = cur.stones || [];
        var b = evBoard(ev);
        var best = -1, bestD = STONE_R * 2.8;
        for (var i = 0; i < stones.length; i++) {
          var s = stones[i];
          if (!s || s.alive === false || s.x < -900) continue;
          var info = (ui._lastView && ui._lastView.stones && ui._lastView.stones[i]) || null;
          if (!info || info.owner !== me) continue;
          var d = Math.hypot(s.x - b[0], s.y - b[1]);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (best < 0) return;
        ui._drag = { active: true, idx: best, curX: b[0], curY: b[1], power: 0, pointerId: ev.pointerId };
        if (ev.preventDefault) ev.preventDefault();
        ui._ctxGame && ui._ctxGame.sfx('tap');
        setDragUI();
        if (!ui._raf && window.requestAnimationFrame) ui._raf = window.requestAnimationFrame(loop);
        else if (!window.requestAnimationFrame) draw(0);
      }
      function onMove(ev) {
        if (isPlace) {
          var pd0 = ui._pd;
          if (!pd0 || !ui._drag || !ui._drag.active || !ui._drag.place) return;
          var b0 = evBoard(ev);
          ui._drag.curX = b0[0]; ui._drag.curY = b0[1];
          if (Math.hypot(b0[0] - pd0.sx, b0[1] - pd0.sy) > 2.0) pd0.moved = true;
          if (ev.preventDefault) ev.preventDefault();
          if (!window.requestAnimationFrame) draw(0);
          return;
        }
        if (!ui._drag || !ui._drag.active) return;
        var cur = ui._currentStones(0);
        var s = (cur.stones || [])[ui._drag.idx];
        if (!s) return;
        var b = evBoard(ev);
        ui._drag.curX = b[0]; ui._drag.curY = b[1];
        var d = Math.hypot(b[0] - s.x, b[1] - s.y);
        ui._drag.power = NB.clamp(d / PULL_FULL, 0, 1);
        setDragUI();
        if (ev.preventDefault) ev.preventDefault();
        if (!window.requestAnimationFrame) draw(0);
      }
      function onUp(ev) {
        if (isPlace) return onUpPlace(ev);
        if (!ui._drag || !ui._drag.active) return;
        var drag = ui._drag;
        var cur = ui._currentStones(0);
        var s = (cur.stones || [])[drag.idx];
        if (ev.preventDefault) ev.preventDefault();
        if (!s) { ui._drag = null; return; }
        /* 당긴(드래그) 벡터를 그대로 보낸다 — 서버가 정반대를 발사 방향으로 쓴다 */
        var dx = drag.curX - s.x, dy = drag.curY - s.y;
        var len = Math.hypot(dx, dy);
        if (len < 3.5) { ui._drag = null; setDragUI(); return; }
        var power = NB.clamp(len / PULL_FULL, 0.08, 1);
        ui._drag = null;
        ui._lockAt = Date.now();
        ui._myTurn = false;
        ui._lastAim = NB.alkkagiAim(dx / len, dy / len, power);
        ui._lastPower = power;
        /* 화면에서 당긴 벡터 → 서버 좌표의 당김 벡터(180° 회전 역변환) */
        var svec = toServerVec(rot, dx / len, dy / len);
        if (ui._ctxGame) {
          ui._ctxGame.send({ type: 'shoot', stone: drag.idx, dx: svec[0], dy: svec[1], power: power });
        }
        status.textContent = '발사!';
        status.className = 'ak-status';
        status.style.removeProperty('--tone');
      }
      ui._akMove = onMove;
      ui._akUp = onUp;
      if (canvas.addEventListener) {
        canvas.addEventListener('pointerdown', onDown, { passive: false });
      }
      if (!window.__akBound && window.addEventListener) {
        window.__akBound = true;
        window.addEventListener('pointermove', function (ev) {
          var u = NB.ui;
          if (u && u._akMove) u._akMove(ev);
        }, { passive: false });
        window.addEventListener('pointerup', function (ev) {
          var u = NB.ui;
          if (u && u._akUp) u._akUp(ev);
        }, { passive: false });
        window.addEventListener('pointercancel', function () {
          var u = NB.ui;
          if (u) u._drag = null;
        }, { passive: true });
      }

      if (view.phase !== 'playing') return;
      if (isPlace) {
        /* v2.6.0 — 배치 단계 하단: [배치 완료] 버튼 + 한 줄 안내 */
        var rBtn = el('button', 'btn ak-ready-btn' + (myReady ? ' ghost' : (myPlaced >= placeLimit ? ' amber' : ' ghost')), '');
        rBtn.type = 'button';
        rBtn.setAttribute('id', 'ak-ready');
        if (myReady) {
          rBtn.textContent = '✓ 배치 완료 — 누르면 취소';
          rBtn.setAttribute('aria-pressed', 'true');
          NB.press(rBtn, function () { if (ui._ctxGame) ui._ctxGame.send({ type: 'ready', ready: false }); });
        } else {
          rBtn.textContent = (myPlaced >= placeLimit ? '배치 완료 ✓' : '배치 완료 (' + myPlaced + '/' + placeLimit + ')');
          rBtn.setAttribute('aria-pressed', 'false');
          if (myPlaced < placeLimit) rBtn.disabled = true;
          NB.press(rBtn, function () { if (rBtn.disabled) return; if (ui._ctxGame) ui._ctxGame.send({ type: 'ready', ready: true }); });
        }
        controls.appendChild(rBtn);
        var pTip = el('div', 'pill-note' + (myReady ? '' : ' hot'));
        pTip.textContent = myReady ? '상대가 배치를 마치면 발사 대전 시작!' : '내 진영(아래)을 눌러 놓기 · 내 돌은 끌어서 옮기기';
        controls.appendChild(pTip);
      } else if (view.turn === me) {
        var tip = el('div', 'pill-note hot');
        tip.textContent = '뒤로 당겼다 놓기 · 빨간 구간은 빗나가면 내 돌도 아웃!';
        controls.appendChild(tip);
      } else {
        var tp2 = players[view.turn];
        var n2 = el('div', 'pill-note');
        n2.textContent = (tp2 ? tp2.name + (tp2.bot ? ' AI' : '') + ' 조준 중…' : '돌이 움직이는 중…');
        controls.appendChild(n2);
      }
    },
  };
})();
