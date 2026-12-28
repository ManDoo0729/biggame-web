/* 미니멀 테이블 — 알까기 (Alkkagi) · Canvas 60fps 물리 애니메이션 · 드래그 조준 발사 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var BOARD = 100.0;
  var STONE_R = 4.3;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* 새총(반대) 조작 계산 — 당김(pull) 벡터와 파워 → 발사(launch) 벡터.
     화면의 조준선·파워 게이지·실제 전송이 모두 이 함수 하나를 쓴다. */
  NB.alkkagiAim = function (pullX, pullY, power) {
    var len = Math.sqrt(pullX * pullX + pullY * pullY) || 0;
    var pw = power === undefined ? NB.clamp(len / 34, 0, 1) : power;
    if (len < 1e-9) return { pullX: pullX || 0, pullY: pullY || 0, launchX: 0, launchY: 0, power: pw, pullLen: 0 };
    return { pullX: pullX, pullY: pullY, launchX: -pullX / len, launchY: -pullY / len, power: pw, pullLen: len };
  };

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
    },

    stripExtra: function (st, p, i) {
      return '돌 ' + (p.alive !== undefined ? p.alive : '-');
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'shoot') {
        /* 충돌음은 발사 반응으로 한 번, 나머지는 시각 연출에 맡긴다 */
        ui._lastShotFxSeq = f.n;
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
      function tx(x) { return rot ? (BOARD - x) : x; }
      function ty(y) { return rot ? (BOARD - y) : y; }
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
      var animSeqKey = (view.shotCount || 0) + ':' + (shots ? shots.seq : 0);

      /* 새 발사 궤적이 들어오면 애니메이션 시작 (프레임이 있으면) */
      if (shots && shots.frames && shots.frames.length > 1 && ui._animKey !== animSeqKey) {
        ui._animKey = animSeqKey;
        ui._animDone = false;
        ui._anim = { shot: shots, start: (window.performance ? performance.now() : Date.now()), dur: shots.dur || 1.2 };
      }
      ui._lastView = view;

      var wrap = el('div', 'ak-wrap');
      board.appendChild(wrap);

      /* 상단: 좌우 돌 개수 + 상태 */
      var top = el('div', 'ak-top');
      players.forEach(function (p, i) {
        var chip = el('div', 'ak-pchip' + (i === me ? ' me' : '') + (p.isTurn ? ' turn' : ''));
        var av = el('span', 'pavatar', (p.name || '?').slice(0, 1));
        av.style.background = p.bot ? 'linear-gradient(140deg,#7C3AED,#4C1D95)' : NB.PLAYER_GRADS[i % 4];
        chip.appendChild(av);
        chip.appendChild(el('span', 'ak-pname', (p.name || '?') + (i === me ? ' (나)' : '')));
        var b = el('b', 'ak-pcnt', String(p.alive));
        chip.appendChild(b);
        chip.appendChild(el('span', 'ak-pcntlbl', '돌'));
        top.appendChild(chip);
      });
      wrap.appendChild(top);

      var canvas = el('canvas', 'ak-canvas');
      canvas.setAttribute('aria-label', '알까기 보드 — 내 돌을 드래그해 발사');
      var box = el('div', 'ak-boardbox');
      wrap.appendChild(box);
      box.appendChild(canvas);

      var status = el('div', 'ak-status');
      var myTurn = view.phase === 'playing' && view.turn === me && !(shots && ui._anim && !ui._animDone);
      if (view.phase !== 'playing') status.textContent = '게임 종료';
      else if (view.turn === null) status.textContent = '돌이 움직이는 중…';
      else if (view.turn === me) status.textContent = '내 차례 — 내 돌을 뒤로 당겼다 놓으면 반대 방향으로 발사!';
      else {
        var tp = players[view.turn];
        status.textContent = (tp ? tp.name + (tp.bot ? ' AI' : '') : '상대') + ' 차례를 기다리는 중…';
      }
      wrap.appendChild(status);

      var hint = el('div', 'ak-hint');
      hint.textContent = '내 돌을 뒤로 당길수록 강하게 — 당긴 반대 방향으로 날아가 상대 돌을 밀어낸다';
      wrap.appendChild(hint);

      /* ---- Canvas 준비 ---- */
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      /* 한 화면(100dvh) 안에 상단 칩·상태·하단 컨트롤까지 들어가도록 가로·세로 예산을 함께 본다 */
      var vwBudget = (window.innerWidth || 390) - 28;
      var vhBudget = (window.innerHeight || 844) - 300;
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

      var pad = size * 0.045;
      var inner = size - pad * 2;
      ui._pad = pad; ui._inner = inner;
      function toPx(bx) { return pad + (bx / BOARD) * inner; }
      function toBoard(px, py) { return [(px - pad) / inner * BOARD, (py - pad) / inner * BOARD]; }
      ui._toBoard = toBoard;

      /* ---- 그리기 ---- */
      function findFrame(frames, t) {
        var lo = 0, hi = frames.length - 1;
        while (lo < hi) {
          var mid = (lo + hi) >> 1;
          if (frames[mid][0] < t) lo = mid + 1; else hi = mid;
        }
        return lo;
      }

      function currentStones(now) {
        var anim = ui._anim;
        if (anim && anim.shot && anim.shot.frames && anim.shot.frames.length > 1 && !ui._animDone) {
          var el2 = (now - anim.start) / 1000;
          var frames = anim.shot.frames;
          var total = frames[frames.length - 1][0] || anim.dur || 0.1;
          if (el2 >= total + 0.12) {
            ui._animDone = true;
            ui._anim = null;
            return { stones: dispStones(ui._lastView ? ui._lastView.stones : view.stones), anim: null };
          }
          var t = Math.min(total, el2);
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
            if (x1 < 0 || x0 < 0) { out.push({ x: -999, y: -999, alive: false }); continue; }
            out.push({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, alive: true });
          }
          return { stones: dispStones(out), anim: { shot: anim.shot, el: el2, t: t } };
        }
        if (ui._anim && ui._anim.shot && (!anim || !anim.shot || !anim.shot.frames || anim.shot.frames.length <= 1)) {
          /* 프레임이 정리됐으면 최종 상태로 */
        }
        return { stones: dispStones(ui._lastView ? ui._lastView.stones : view.stones), anim: null };
      }
      ui._currentStones = currentStones;

      function draw(now) {
        if (!c2d) return;
        var c = c2d;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, size, size);

        /* 보드 판 (우드-펠트) */
        roundRect(c, pad, pad, inner, inner, 16);
        var g = c.createLinearGradient(pad, pad, pad + inner, pad + inner);
        g.addColorStop(0, '#1F6E68');
        g.addColorStop(0.5, '#175752');
        g.addColorStop(1, '#0E3D3B');
        c.fillStyle = g;
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = 'rgba(255,255,255,0.18)';
        c.stroke();
        /* 내부 라인 */
        c.save();
        roundRect(c, pad, pad, inner, inner, 16);
        c.clip();
        c.strokeStyle = 'rgba(255,255,255,0.10)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(pad, pad + inner / 2); c.lineTo(pad + inner, pad + inner / 2);
        c.stroke();
        c.beginPath();
        c.arc(pad + inner / 2, pad + inner / 2, inner * 0.17, 0, Math.PI * 2);
        c.stroke();
        /* 코너 표시 */
        c.fillStyle = 'rgba(255,255,255,0.07)';
        c.beginPath(); c.arc(pad + inner * 0.5, pad + inner * 0.88, inner * 0.28, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(pad + inner * 0.5, pad + inner * 0.12, inner * 0.28, 0, Math.PI * 2); c.fill();

        var cur = currentStones(now);
        var stones = cur.stones || [];
        var Rpx = (STONE_R / BOARD) * inner;
        var liveView = ui._lastView || view;
        var drag = ui._drag;

        /* 오프 보드 이펙트 */
        if (cur.anim && cur.anim.shot && cur.anim.shot.offs) {
          cur.anim.shot.offs.forEach(function (o) {
            if (cur.anim.t >= (o.t || 0) && cur.anim.t <= (o.t || 0) + 0.55) {
              var k = (cur.anim.t - (o.t || 0)) / 0.55;
              var ox = toPx(tx(o.x)), oy = toPx(ty(o.y));
              c.beginPath();
              c.arc(ox, oy, Rpx * (1 + k * 2.4), 0, Math.PI * 2);
              c.strokeStyle = 'rgba(253,224,71,' + (0.8 * (1 - k)).toFixed(2) + ')';
              c.lineWidth = 2.4;
              c.stroke();
            }
          });
        }

        /* 새총(반대) 조준선 (드래그 중): 손가락이 당긴 방향의 '정반대'가 실제 발사 방향! */
        if (drag && drag.active) {
          var dStone = stones[drag.idx];
          if (dStone && dStone.alive !== false && dStone.x > -900) {
            var sx = toPx(dStone.x), sy = toPx(dStone.y);
            var pullX = drag.curX - dStone.x, pullY = drag.curY - dStone.y;
            var len = Math.sqrt(pullX * pullX + pullY * pullY) || 1;
            /* 발사 방향 = 당긴 방향의 정반대 */
            var dx = -pullX / len, dy = -pullY / len;
            var power = NB.clamp(len / 34, 0, 1);
            var aim = NB.alkkagiAim(pullX, pullY, power);
            ui._aim = aim;
            /* 첫 충돌 지점 레이캐스트 (발사 방향 기준) */
            var hitT = 999;
            for (var i = 0; i < stones.length; i++) {
              if (i === drag.idx || !stones[i] || stones[i].alive === false || stones[i].x < -900) continue;
              var ox2 = stones[i].x - dStone.x, oy2 = stones[i].y - dStone.y;
              var proj = ox2 * dx + oy2 * dy;
              if (proj <= 0) continue;
              var perp = Math.abs(ox2 * dy - oy2 * dx);
              if (perp < STONE_R * 2) {
                var tt = proj - Math.sqrt(Math.max(0, STONE_R * 4 - perp * perp));
                if (tt < hitT) hitT = tt;
              }
            }
            /* 보드 가장자리까지의 거리 (충돌이 없으면 여기까지) */
            var edgeT = 60;
            if (dx > 1e-6) edgeT = Math.min(edgeT, (BOARD - dStone.x) / dx);
            else if (dx < -1e-6) edgeT = Math.min(edgeT, -dStone.x / dx);
            if (dy > 1e-6) edgeT = Math.min(edgeT, (BOARD - dStone.y) / dy);
            else if (dy < -1e-6) edgeT = Math.min(edgeT, -dStone.y / dy);
            var maxLen = Math.max(0, Math.min(edgeT, hitT < 900 ? hitT : edgeT, 60));
            var ex = toPx(dStone.x + dx * maxLen), ey = toPx(dStone.y + dy * maxLen);
            var fx0 = toPx(drag.curX), fy0 = toPx(drag.curY);

            c.save();
            /* 손가락 → 돌까지 고무줄(당김) */
            c.strokeStyle = 'rgba(255,255,255,0.55)';
            c.lineWidth = 2.2;
            c.setLineDash([3, 4]);
            c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(sx, sy); c.stroke();
            c.setLineDash([]);
            /* 당긴 쪽에 작은 손잡이 점 */
            c.beginPath(); c.arc(fx0, fy0, 4.5, 0, Math.PI * 2);
            c.fillStyle = 'rgba(255,255,255,0.85)'; c.fill();
            /* 발사 예측 궤적 (반대 방향) */
            c.setLineDash([6, 6]);
            c.strokeStyle = 'rgba(253,224,71,0.92)';
            c.lineWidth = 2.6;
            c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
            c.setLineDash([]);
            if (hitT < 900) {
              c.beginPath(); c.arc(ex, ey, Rpx * 0.6, 0, Math.PI * 2);
              c.strokeStyle = 'rgba(253,224,71,0.95)'; c.lineWidth = 2.2; c.stroke();
            }
            /* 파워 게이지 */
            var pgr = 46;
            c.beginPath();
            c.arc(sx, sy, pgr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
            c.strokeStyle = power > 0.8 ? '#F87171' : '#FDE047';
            c.lineWidth = 5;
            c.lineCap = 'round';
            c.stroke();
            c.restore();
            /* 조준 화살촉 (발사 방향 끝) */
            c.beginPath();
            c.moveTo(ex, ey);
            c.lineTo(ex - dx * 12 - dy * 6, ey - dy * 12 + dx * 6);
            c.lineTo(ex - dx * 12 + dy * 6, ey - dy * 12 - dx * 6);
            c.closePath();
            c.fillStyle = 'rgba(253,224,71,0.95)';
            c.fill();
          }
        }

        /* 돌 그리기 */
        for (var si = 0; si < stones.length; si++) {
          var s = stones[si];
          if (!s || s.alive === false || s.x < -900) continue;
          var info = (liveView.stones && liveView.stones[si]) ? liveView.stones[si] : null;
          var owner = info ? info.owner : 0;
          var px = toPx(s.x), py = toPx(s.y);
          /* 그림자 */
          c.beginPath();
          c.ellipse(px + Rpx * 0.16, py + Rpx * 0.3, Rpx * 0.98, Rpx * 0.82, 0, 0, Math.PI * 2);
          c.fillStyle = 'rgba(0,0,0,0.28)';
          c.fill();
          /* 돌 본체 */
          var gr = c.createRadialGradient(px - Rpx * 0.35, py - Rpx * 0.38, Rpx * 0.1, px, py, Rpx);
          if (owner === 0) {
            gr.addColorStop(0, '#8B97A8');
            gr.addColorStop(0.45, '#2B3442');
            gr.addColorStop(1, '#060A10');
          } else {
            gr.addColorStop(0, '#FFFFFF');
            gr.addColorStop(0.55, '#F1ECE0');
            gr.addColorStop(1, '#B9AE99');
          }
          c.beginPath();
          c.arc(px, py, Rpx, 0, Math.PI * 2);
          c.fillStyle = gr;
          c.fill();
          c.lineWidth = 1.2;
          c.strokeStyle = owner === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(90,70,40,0.45)';
          c.stroke();
          /* 하이라이트 */
          c.beginPath();
          c.ellipse(px - Rpx * 0.32, py - Rpx * 0.36, Rpx * 0.3, Rpx * 0.18, -0.6, 0, Math.PI * 2);
          c.fillStyle = owner === 0 ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.85)';
          c.fill();
          /* 내 차례 내 돌 표시 */
          if (ui._myTurn && owner === me) {
            c.beginPath();
            c.arc(px, py, Rpx + 3.2, 0, Math.PI * 2);
            c.strokeStyle = 'rgba(253,224,71,0.85)';
            c.lineWidth = 2;
            c.stroke();
          }
          /* 드래그 중인 돌 강조 */
          if (drag && drag.active && drag.idx === si) {
            c.beginPath();
            c.arc(px, py, Rpx + 4.5, 0, Math.PI * 2);
            c.strokeStyle = '#FFFFFF';
            c.lineWidth = 2.4;
            c.stroke();
          }
        }
        c.restore();

        /* 보드 밖으로 나가는 돌은 반투명하게 보드 가장자리 밖에도 그려 줄 필요 없음(클립) */
      }

      function needsLoop() {
        if (ui._drag && ui._drag.active) return true;
        if (ui._anim && ui._anim.shot && ui._anim.shot.frames && ui._anim.shot.frames.length > 1 && !ui._animDone) return true;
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
        var b = toBoard(rx, ry);
        return b;
      }
      function setDragUI() {
        if (ui._drag && ui._drag.active) {
          status.textContent = '뒤로 당기는 중 — 놓으면 반대(앞) 방향으로 발사! 파워 ' + Math.round((ui._drag.power || 0) * 100) + '%';
        } else if (view.phase === 'playing' && view.turn === me) {
          status.textContent = '내 차례 — 내 돌을 뒤로 당겼다 놓으면 반대 방향으로 발사!';
        }
      }
      function onDown(ev) {
        if (!ui._myTurn || ui._lockAt && (Date.now() - ui._lockAt) < 400) return;
        var cur = ui._currentStones(ui._anim ? (window.performance ? performance.now() : Date.now()) : 0);
        var stones = cur.stones || [];
        var b = evBoard(ev);
        var best = -1, bestD = STONE_R * 2.6;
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
        if (!ui._drag || !ui._drag.active) return;
        var cur = ui._currentStones(0);
        var s = (cur.stones || [])[ui._drag.idx];
        if (!s) return;
        var b = evBoard(ev);
        ui._drag.curX = b[0]; ui._drag.curY = b[1];
        var d = Math.hypot(b[0] - s.x, b[1] - s.y);
        ui._drag.power = NB.clamp(d / 34, 0, 1);
        setDragUI();
        if (ev.preventDefault) ev.preventDefault();
        if (!window.requestAnimationFrame) draw(0);
      }
      function onUp(ev) {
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
        var power = NB.clamp(len / 34, 0.08, 1);
        ui._drag = null;
        ui._lockAt = Date.now();
        ui._myTurn = false;
        ui._lastAim = NB.alkkagiAim(dx / len, dy / len, power);
        /* 화면에서 당긴 벡터 → 서버 좌표의 당김 벡터(180° 회전 역변환) */
        var svec = toServerVec(rot, dx / len, dy / len);
        if (ui._ctxGame) {
          ui._ctxGame.send({ type: 'shoot', stone: drag.idx, dx: svec[0], dy: svec[1], power: power });
        }
        status.textContent = '발사!';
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
      if (view.turn === me) {
        var tip = el('div', 'pill-note hot');
        tip.textContent = '내 돌을 뒤로 당겼다 놓으세요 — 당긴 반대(앞) 방향으로 발사!';
        controls.appendChild(tip);
      } else if (view.turn === null) {
        var n1 = el('div', 'pill-note');
        n1.textContent = '돌이 멈추기를 기다리는 중…';
        controls.appendChild(n1);
      } else {
        var tp2 = players[view.turn];
        var n2 = el('div', 'pill-note');
        n2.textContent = (tp2 ? tp2.name + (tp2.bot ? ' AI' : '') + ' 님이 조준 중…' : '기다리는 중…');
        controls.appendChild(n2);
      }
    },
  };
})();
