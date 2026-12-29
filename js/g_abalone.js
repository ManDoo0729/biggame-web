/* 빅게임 — 아발로네 클래식 (Abalone Classic) · v2.2.0 신규 2인 전용 구슬 밀치기
   - 매트 블랙 육각 보드(61칸) + 유광 오비시디안 흑구슬 / 펄 화이트 구슬 (순수 SVG/CSS)
   - 탭 다중 선택(1~3개) + 방향 화살표 탭 + 드래그 밀기 둘 다 지원
   - 수미토 배지(2 vs 1 · 3 vs 1 · 3 vs 2) · 상·하단 6칸 탈락 트레이
   - 60fps 스프링 밀기 트랜지션 + 판 밖으로 굴러 떨어져 트레이에 안착하는 탈락 연출 + 효과음 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  /* viewBox 400×360 · 큐브/액시얼(q,r) → 화면 좌표 (pointy-top) */
  var VW = 400, VH = 360, CX = 200, CY = 180;
  var DX = 41.9, DY = 36.3, MARBLE_R = 17;
  var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  var CAPTURE_GOAL = 6;

  function inBoard(q, r) {
    return Math.abs(q) <= 4 && Math.abs(r) <= 4 && Math.abs(q + r) <= 4;
  }
  var CELLS = [];
  (function () {
    for (var r = -4; r <= 4; r++) {
      for (var q = -4; q <= 4; q++) if (inBoard(q, r)) CELLS.push([q, r]);
    }
  })();

  function cellXY(q, r) { return { x: CX + (q + r / 2) * DX, y: CY + r * DY }; }
  function dirVec(d) { return { x: (d[0] + d[1] / 2) * DX, y: d[1] * DY }; }
  function keyOf(q, r) { return q + ',' + r; }
  function parseKey(k) { var a = String(k).split(','); return [parseInt(a[0], 10), parseInt(a[1], 10)]; }

  /* 둥근 다각형 path (육각 보드 실루엣) */
  function roundedPoly(pts, rad) {
    var n = pts.length, d = '';
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
      var v1x = p0[0] - p1[0], v1y = p0[1] - p1[1], v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
      var l1 = Math.sqrt(v1x * v1x + v1y * v1y) || 1, l2 = Math.sqrt(v2x * v2x + v2y * v2y) || 1;
      var s1x = p1[0] + v1x / l1 * rad, s1y = p1[1] + v1y / l1 * rad;
      var s2x = p1[0] + v2x / l2 * rad, s2y = p1[1] + v2y / l2 * rad;
      d += (i === 0 ? 'M' : 'L') + s1x.toFixed(1) + ' ' + s1y.toFixed(1);
      d += ' Q' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + ' ' + s2x.toFixed(1) + ' ' + s2y.toFixed(1);
    }
    return d + 'Z';
  }
  function hexPath(cy, a, b, rad) {
    var cx = CX;
    return roundedPoly([[cx - a, cy], [cx - a / 2, cy - b], [cx + a / 2, cy - b],
      [cx + a, cy], [cx + a / 2, cy + b], [cx - a / 2, cy + b]], rad);
  }

  function colorOfSeat(seat) { return seat === 0 ? 'black' : 'white'; }

  /* ---------------- 선택 · 합법 수 헬퍼 (DOM 없이도 동작 — 테스트에서 직접 호출) ---------------- */
  function sameCells(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var sa = {}, i;
    for (i = 0; i < a.length; i++) sa[keyOf(a[i][0], a[i][1])] = 1;
    for (i = 0; i < b.length; i++) if (!sa[keyOf(b[i][0], b[i][1])]) return false;
    return true;
  }
  function selCells(ui) {
    var out = [], sel = (ui && ui._abSel) || [];
    for (var i = 0; i < sel.length; i++) out.push(parseKey(sel[i]));
    return out;
  }
  function isLine(keys, view, me) {
    if (!keys || !keys.length || keys.length > 3) return false;
    var pts = [], i, j;
    var byKey = {};
    var mlist = (view && view.marbles) || [];
    for (i = 0; i < mlist.length; i++) if (mlist[i].alive) byKey[keyOf(mlist[i].q, mlist[i].r)] = mlist[i];
    for (i = 0; i < keys.length; i++) {
      var m = byKey[keys[i]];
      if (!m || m.owner !== me) return false;
      pts.push(parseKey(keys[i]));
    }
    if (pts.length === 1) return true;
    // 6방향 중 하나로 일직선 연속인지
    for (var di = 0; di < 6; di++) {
      var d = DIRS[di];
      // 가장 뒤쪽 점 찾기
      for (i = 0; i < pts.length; i++) {
        var ok = true;
        for (j = 0; j < pts.length; j++) {
          if (j === i) continue;
          var dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
          var step = -1;
          for (var t = 1; t <= 2; t++) if (dx === d[0] * t && dy === d[1] * t) step = t;
          if (step < 0) { ok = false; break; }
        }
        if (ok) {
          // 연속성(빈 칸 없이 1·2·3번째가 모두 있는지)
          var all = true;
          for (var k = 1; k < pts.length; k++) {
            var kx = pts[i][0] + d[0] * k, ky = pts[i][1] + d[1] * k;
            var found = false;
            for (j = 0; j < pts.length; j++) if (pts[j][0] === kx && pts[j][1] === ky) found = true;
            if (!found) { all = false; break; }
          }
          if (all) return true;
        }
      }
    }
    return false;
  }
  function candMoves(view, ui) {
    var sel = selCells(ui);
    if (!sel.length) return [];
    var out = [], moves = (view && view.moves) || [];
    for (var i = 0; i < moves.length; i++) if (sameCells(moves[i].cells, sel)) out.push(moves[i]);
    return out;
  }

  /* ---------------- 탈락 구슬 굴러떨어지기 (rAF 물리 연출) ---------------- */
  var FALL_MS = 820;
  function makeGhost(owner, sizePx) {
    var g = document.createElement('div');
    g.className = 'ab-ghost ab-g-' + (owner === 0 ? 'b' : 'w');
    g.style.width = sizePx + 'px';
    g.style.height = sizePx + 'px';
    g.innerHTML = '';
    return g;
  }
  function makeShadow(sizePx) {
    var s = document.createElement('div');
    s.className = 'ab-ghost-sh';
    s.style.width = sizePx * 1.05 + 'px';
    s.style.height = sizePx * 0.8 + 'px';
    return s;
  }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInQuad(t) { return t * t; }

  /* 판 밖으로 떨어지는 구슬 1개 — rim tilt(0.1s) → 중력 낙하(scale↓·회전·그림자 벌어짐) → 트레이 안착 */
  function dropMarble(area, svgEl, opts) {
    // opts: {owner, x, y, outX, outY, trayEl, slotIdx, onDone}
    if (!window.requestAnimationFrame || !svgEl || !svgEl.getBoundingClientRect) { if (opts.onDone) opts.onDone(); return; }
    var rect = svgEl.getBoundingClientRect();
    if (!rect || !rect.width) { if (opts.onDone) opts.onDone(); return; }
    var sx = rect.left + (opts.x / VW) * rect.width;
    var sy = rect.top + (opts.y / VH) * rect.height;
    var radPx = (MARBLE_R / VW) * rect.width;
    var ex = sx + 80, ey = sy + 80;
    var slot = null;
    if (opts.trayEl && opts.trayEl.querySelectorAll) {
      var slots = opts.trayEl.querySelectorAll('.ab-slot');
      // mock DOM 은 querySelectorAll 결과가 없을 수 있다 — data-i 로 한 번 더 찾는다
      for (var i = 0; i < slots.length; i++) {
        if (String(slots[i].getAttribute('data-i')) === String(opts.slotIdx)) slot = slots[i];
      }
      if (!slot) {
        var all = opts.trayEl.querySelectorAll('[data-i]');
        for (var j = 0; j < all.length; j++) if (String(all[j].getAttribute('data-i')) === String(opts.slotIdx)) slot = all[j];
      }
    }
    if (slot && slot.getBoundingClientRect) {
      var sr = slot.getBoundingClientRect();
      if (sr && sr.width) { ex = sr.left + sr.width / 2; ey = sr.top + sr.height / 2; }
    }
    var ghost = makeGhost(opts.owner, radPx * 2);
    var sh = makeShadow(radPx * 2);
    ghost.style.left = (sx - radPx) + 'px';
    ghost.style.top = (sy - radPx) + 'px';
    sh.style.left = (sx - radPx) + 'px';
    sh.style.top = (sy - radPx * 0.8) + 'px';
    document.body.appendChild(sh);
    document.body.appendChild(ghost);
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    var landed = false, sounded = false;
    var spin = (opts.outX >= 0 ? 1 : -1) * (170 + Math.random() * 90);
    // 1단계 rim 위치(살짝 가장자리 밖으로 기울며 넘어감)
    var rimX = sx + opts.outX * radPx * 0.55;
    var rimY = sy + opts.outY * radPx * 0.55;
    // 포물선 제어점 (판 밖으로 튀어 오른 뒤 트레이로 떨어짐)
    var midX = (rimX + ex) / 2 + opts.outX * radPx * 0.75;
    var midY = Math.min(rimY, ey) - radPx * 1.25;
    function frame(now) {
      var ms = now - t0;
      var p = Math.min(1, ms / FALL_MS);
      var px, py, rot, sc, shOff, shOp, shSc;
      if (ms < 110) {
        // 1) rim tilt — 가장자리에서 살짝 흔들리며 넘어감
        var a = ms / 110;
        var e = easeOutCubic(a);
        px = sx + (rimX - sx) * e;
        py = sy + (rimY - sy) * e - Math.sin(Math.PI * a) * radPx * 0.12;
        rot = spin * 0.06 * a;
        sc = 1 + 0.04 * Math.sin(Math.PI * a) - 0.04 * a;
        shOff = radPx * 0.18 * a;
        shOp = 0.5;
        shSc = 1;
      } else if (ms < 600) {
        // 2) 중력 가속 낙하 — 포물선 + scale 축소 + 회전 + 그림자 벌어지며 흐려짐
        var b = (ms - 110) / 490;
        var eb = easeInQuad(b);
        var ex2 = (1 - eb) * (1 - eb) * rimX + 2 * (1 - eb) * eb * midX + eb * eb * ex;
        var ey2 = (1 - eb) * (1 - eb) * rimY + 2 * (1 - eb) * eb * midY + eb * eb * ey;
        px = ex2; py = ey2;
        rot = spin * (0.06 + 0.94 * eb);
        sc = 1 - 0.42 * eb;
        shOff = radPx * (0.2 + 0.75 * eb);
        shOp = 0.5 * (1 - 0.75 * eb);
        shSc = 1 + 0.7 * eb;
        if (b > 0.78 && !sounded) {
          sounded = true;
          try { NB.sfx.play('marbleDrop'); } catch (e1) {}
          try { NB.haptic(12); } catch (e2) {}
        }
      } else {
        // 3) 트레이 홈에 톡 안착 (작은 바운스)
        var c = Math.min(1, (ms - 600) / (FALL_MS - 600));
        px = ex; py = ey;
        var bounce = c < 0.45 ? (c / 0.45) : (1 - (c - 0.45) / 0.55);
        sc = 0.58 + 0.42 * easeOutCubic(Math.min(1, c * 1.7)) + 0.1 * Math.sin(Math.PI * bounce) * (1 - c);
        rot = spin * 0.06 * (1 - c) + (c > 0.6 ? (c - 0.6) * 0 : 0);
        rot = 0;
        shOp = 0; shOff = 0; shSc = 1;
        if (!sounded) {
          sounded = true;
          try { NB.sfx.play('marbleDrop'); } catch (e3) {}
          try { NB.haptic(12); } catch (e4) {}
        }
      }
      ghost.style.transform = 'translate(' + (px - sx).toFixed(2) + 'px,' + (py - sy).toFixed(2) + 'px) rotate(' + rot.toFixed(1) + 'deg) scale(' + sc.toFixed(3) + ')';
      ghost.style.opacity = p > 0.93 ? String(Math.max(0, (1 - p) / 0.07)) : '1';
      sh.style.transform = 'translate(' + (opts.outX * shOff).toFixed(2) + 'px,' + (opts.outY * shOff + shOff * 0.4).toFixed(2) + 'px) scale(' + shSc.toFixed(3) + ')';
      sh.style.opacity = String(Math.max(0, shOp));
      if (ms < FALL_MS) {
        window.requestAnimationFrame(frame);
      } else {
        if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
        if (sh.parentNode) sh.parentNode.removeChild(sh);
        if (opts.onDone) opts.onDone();
      }
    }
    try { NB.sfx.play('marbleRoll'); } catch (e0) {}
    window.requestAnimationFrame(frame);
  }

  GAMES.abalone = {
    init: function (ui) {
      ui._abSel = [];
      ui._abPos = null;
      ui._abAlive = null;
      ui._abMoveNo = 0;
      ui._abDrag = null;
      ui._abPending = {};
      ui._abLockUntil = 0;
    },

    stripExtra: function (st, p, i) {
      return (p && p.captured !== undefined ? p.captured : 0) + '/6';
    },

    actLabel: function (f) {
      if (!f) return null;
      if (f.k === 'ab_capture') return (f.push ? ('수미토! ' + f.mine + ' vs ' + f.push + ' — ') : '') + '상대 구슬 아웃!';
      if (f.k === 'ab_move') return f.push ? ('수미토 ' + f.mine + ' vs ' + f.push) : '구슬 이동';
      return null;
    },

    fx: function (f) {
      if (!f) return;
      if (f.k === 'ab_capture') {
        try { NB.haptic(10); } catch (e) {}
      }
    },

    /* ---- 테스트·내부용 순수 로직 ---- */
    _select: function (ui, view, q, r, me) {
      var key = keyOf(q, r);
      var cur = (ui._abSel || []).slice();
      var idx = cur.indexOf(key);
      if (idx >= 0) {
        if (cur.length === 1) { ui._abSel = []; return ui._abSel.slice(); }
        var rest = cur.slice(0, idx).concat(cur.slice(idx + 1));
        if (isLine(rest, view, me)) { ui._abSel = rest; return ui._abSel.slice(); }
        ui._abSel = [key];
        return ui._abSel.slice();
      }
      if (cur.length === 0 || cur.length >= 3) { ui._abSel = [key]; return ui._abSel.slice(); }
      var next = cur.concat([key]);
      if (isLine(next, view, me)) { ui._abSel = next; return ui._abSel.slice(); }
      ui._abSel = [key];
      return ui._abSel.slice();
    },
    _cand: function (view, ui) { return candMoves(view, ui); },
    _findDir: function (cands, dq, dr) {
      for (var i = 0; i < cands.length; i++) {
        if (cands[i].dir[0] === dq && cands[i].dir[1] === dr) return i;
      }
      return -1;
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var A = T.abalone || {};
      var ui = ctx.ui || {};
      var me = (ctx.me === null || ctx.me === undefined) ? 0 : ctx.me;
      var opp = 1 - me;
      var players = view.players || [];
      var phase = view.phase;
      var myTurn = phase === 'playing' && view.turn === me;
      var moves = view.moves || [];
      var captured = view.captured || [[], []];
      var aliveMarbles = [];
      var byKey = {};
      var i, m;
      for (i = 0; i < (view.marbles || []).length; i++) {
        m = view.marbles[i];
        if (!m.alive) continue;
        aliveMarbles.push(m);
        byKey[keyOf(m.q, m.r)] = m;
      }

      /* 선택 정리: 차례가 아니거나 내 구슬이 아니면 비운다 */
      if (!myTurn) ui._abSel = [];
      if (ui._abSel && ui._abSel.length) {
        var validSel = true;
        for (i = 0; i < ui._abSel.length; i++) {
          var mm = byKey[ui._abSel[i]];
          if (!mm || mm.owner !== me) { validSel = false; break; }
        }
        if (!validSel || !isLine(ui._abSel, view, me)) ui._abSel = [];
      }
      var sel = ui._abSel || [];
      var selMap = {};
      for (i = 0; i < sel.length; i++) selMap[sel[i]] = 1;
      var cands = myTurn ? candMoves(view, ui) : [];

      /* ---- 애니메이션 준비: 이전 렌더 위치와 비교 ---- */
      var prevPos = ui._abPos;
      var prevAlive = ui._abAlive;
      var moveNo = view.moveNo || 0;
      var animate = !!(prevPos && moveNo > (ui._abMoveNo || 0));
      var fallen = [];
      var idToMarble = {};
      for (i = 0; i < (view.marbles || []).length; i++) idToMarble[view.marbles[i].id] = view.marbles[i];
      if (animate && prevAlive) {
        for (var pid in prevAlive) {
          if (!Object.prototype.hasOwnProperty.call(prevAlive, pid)) continue;
          var pm = idToMarble[pid];
          if (pm && !pm.alive) fallen.push(parseInt(pid, 10));
        }
      }
      var newPos = {}, newAlive = {};
      for (i = 0; i < aliveMarbles.length; i++) {
        m = aliveMarbles[i];
        var xy = cellXY(m.q, m.r);
        newPos[m.id] = xy;
        newAlive[m.id] = 1;
      }

      /* ---- 화면 뼈대 ---- */
      var wrap = el('div', 'ab-wrap' + (myTurn ? ' ab-myturn' : ''));
      board.appendChild(wrap);
      ui._abWrap = wrap;

      /* 트레이 슬롯 찾기 (항상 현재 DOM 기준) */
      function findTraySlot(seat, slotIdx) {
        var w = ui._abWrap;
        if (!w || !w.querySelectorAll) return null;
        var trays = w.querySelectorAll('.ab-tray');
        for (var ti = 0; ti < trays.length; ti++) {
          if (String(trays[ti].getAttribute('data-seat')) !== String(seat)) continue;
          var sl = trays[ti].querySelectorAll('.ab-slot');
          for (var si = 0; si < sl.length; si++) {
            if (String(sl[si].getAttribute('data-i')) === String(slotIdx)) return sl[si];
          }
        }
        return null;
      }

      /* 1) 상단 바 */
      var top = el('div', 'ab-topbar');
      var back = el('button', 'ab-back', '←');
      back.type = 'button';
      back.setAttribute('aria-label', T.common.leaveAria);
      back.onclick = function () {
        try { ctx.sfx('tap'); } catch (e0) {}
        if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
      };
      top.appendChild(back);
      var title = el('div', 'ab-title');
      title.appendChild(el('b', 'ab-title-main', 'ABALONE'));
      title.appendChild(el('span', 'ab-title-sub', 'CLASSIC'));
      top.appendChild(title);
      var turnChip = el('div', 'ab-turnchip' + (myTurn ? ' mine' : ''),
        phase !== 'playing' ? '종료' : (myTurn ? (A.myTurn || '내 차례') : (A.oppTurn || '상대 차례')));
      top.appendChild(turnChip);
      wrap.appendChild(top);

      /* 2) 플레이어 카드 · 6칸 탈락 트레이 */
      function playerCard(seat, isOpp) {
        var p = players[seat] || { name: '' };
        var col = colorOfSeat(seat);
        var card = el('div', 'ab-player ' + (isOpp ? 'ab-player-opp' : 'ab-player-me') +
          (view.turn === seat && phase === 'playing' ? ' turn' : ''));
        var disc = el('span', 'ab-disc ab-disc-' + col);
        card.appendChild(disc);
        var info = el('div', 'ab-pinfo');
        info.appendChild(el('b', 'ab-pname', (p.name || '') + (seat === me ? (T.common.meSuffix || ' (나)') : '')));
        var sub = (p.captured || 0) + ' / ' + CAPTURE_GOAL + ' ' + (A.capturedLbl || '잡음');
        if (view.turn === seat && phase === 'playing') sub = (p.bot ? 'AI · ' : '') + (A.turnLbl || '차례') + ' · ' + sub;
        info.appendChild(el('span', 'ab-psub', sub));
        card.appendChild(info);

        var tray = el('div', 'ab-tray ab-tray-' + (isOpp ? 'opp' : 'me'));
        tray.setAttribute('data-seat', String(seat));
        var capList = captured[seat] || [];
        var capOwner = 1 - seat;
        var thtml = '';
        for (var s = 0; s < CAPTURE_GOAL; s++) {
          var filled = s < capList.length;
          var pendKey = seat + '-' + s;
          var isPend = !!(ui._abPending && ui._abPending[pendKey]);
          var cls = 'ab-slot' + (filled ? ' full ' + (capOwner === 0 ? 'ab-b' : 'ab-w') : '') + (isPend ? ' pending' : '');
          thtml += '<span class="' + cls + '" data-i="' + s + '"></span>';
        }
        tray.innerHTML = thtml;
        card.appendChild(tray);
        return card;
      }
      wrap.appendChild(playerCard(opp, true));

      /* 3) 보드 영역 */
      var area = el('div', 'ab-boardarea');
      var sql = '';
      var D = 'cx="' + CX + '" cy="' + CY + '"';
      sql += '<svg class="ab-svg" viewBox="0 0 ' + VW + ' ' + VH + '" width="' + VW + '" height="' + VH + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
      sql += '<defs>';
      sql += '<linearGradient id="abBoardG" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#33383F"/><stop offset="0.45" stop-color="#1B1E23"/><stop offset="1" stop-color="#0B0D10"/></linearGradient>';
      sql += '<radialGradient id="abHoleG" cx="42%" cy="36%" r="72%">' +
        '<stop offset="0" stop-color="#343942"/><stop offset="0.55" stop-color="#14171B"/><stop offset="1" stop-color="#040507"/></radialGradient>';
      sql += '<radialGradient id="abBlackG" cx="34%" cy="28%" r="80%">' +
        '<stop offset="0" stop-color="#A7AEBC"/><stop offset="0.22" stop-color="#565C68"/>' +
        '<stop offset="0.6" stop-color="#17191E"/><stop offset="1" stop-color="#040506"/></radialGradient>';
      sql += '<radialGradient id="abWhiteG" cx="34%" cy="28%" r="82%">' +
        '<stop offset="0" stop-color="#FFFFFF"/><stop offset="0.42" stop-color="#F6F1E5"/>' +
        '<stop offset="0.8" stop-color="#D2CBBB"/><stop offset="1" stop-color="#9E9787"/></radialGradient>';
      sql += '</defs>';

      /* 매트 블랙 육각 보드 */
      sql += '<path d="' + hexPath(CY + 8, 195, 168.9, 24) + '" fill="#000000" opacity="0.42"/>';
      sql += '<path class="ab-hex" d="' + hexPath(CY, 192, 166.3, 22) + '" fill="url(#abBoardG)" stroke="#3E444C" stroke-width="2.2"/>';
      /* 가장자리 홈(트레이 채널) 6면 */
      sql += '<path d="' + hexPath(CY, 181, 156.8, 18) + '" fill="none" stroke="#040506" stroke-width="7.5" opacity="0.72"/>';
      sql += '<path d="' + hexPath(CY, 176, 152.4, 16) + '" fill="none" stroke="rgba(255,255,255,0.075)" stroke-width="1.6"/>';
      sql += '<path d="' + hexPath(CY, 169, 146.4, 15) + '" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="1.4"/>';

      /* 61개 음각 홈 */
      sql += '<g class="ab-holes">';
      for (i = 0; i < CELLS.length; i++) {
        var hx = CX + (CELLS[i][0] + CELLS[i][1] / 2) * DX;
        var hy = CY + CELLS[i][1] * DY;
        sql += '<circle class="ab-hole" cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="20.4" fill="url(#abHoleG)" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>';
        sql += '<circle cx="' + hx.toFixed(1) + '" cy="' + (hy + 1.4).toFixed(1) + '" r="18.8" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="1.4"/>';
      }
      sql += '</g>';

      /* 선택 금빛 링 */
      for (i = 0; i < sel.length; i++) {
        var sc2 = parseKey(sel[i]);
        var sxy = cellXY(sc2[0], sc2[1]);
        sql += '<circle class="ab-selring" cx="' + sxy.x.toFixed(1) + '" cy="' + sxy.y.toFixed(1) + '" r="19.4" fill="none" stroke="#F6D48A" stroke-width="2.6"/>';
        sql += '<circle class="ab-selhalo" cx="' + sxy.x.toFixed(1) + '" cy="' + sxy.y.toFixed(1) + '" r="22.4" fill="none" stroke="rgba(246,212,138,0.32)" stroke-width="4.5"/>';
      }

      /* 구슬들 (이동하는 구슬은 이전 위치에서 시작 → 다음 프레임에 새 위치로 스프링 트랜지션) */
      var moveEls = [];
      sql += '<g class="ab-marbles">';
      for (i = 0; i < aliveMarbles.length; i++) {
        m = aliveMarbles[i];
        var nx = newPos[m.id].x, ny = newPos[m.id].y;
        var sx = nx, sy = ny, willMove = false;
        if (animate && prevPos && prevPos[m.id]) {
          var ddx = nx - prevPos[m.id].x, ddy = ny - prevPos[m.id].y;
          if (Math.abs(ddx) + Math.abs(ddy) > 0.5) { sx = prevPos[m.id].x; sy = prevPos[m.id].y; willMove = true; }
        }
        var kk = keyOf(m.q, m.r);
        var cls = 'ab-marble ab-m-' + m.owner + (selMap[kk] ? ' sel' : '') + (willMove ? ' ab-mv' : '');
        sql += '<g class="' + cls + '" data-id="' + m.id + '" data-q="' + m.q + '" data-r="' + m.r + '" style="transform:translate(' + sx.toFixed(2) + 'px,' + sy.toFixed(2) + 'px)">';
        sql += '<ellipse class="ab-msh" cx="1" cy="4.6" rx="15.8" ry="11.6" fill="rgba(0,0,0,0.5)"/>';
        sql += '<circle class="ab-body" r="' + MARBLE_R + '" fill="url(#' + (m.owner === 0 ? 'abBlackG' : 'abWhiteG') + ')" stroke="' + (m.owner === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(120,104,78,0.55)') + '" stroke-width="1.2"/>';
        sql += '<ellipse cx="-5.6" cy="-6.8" rx="5.4" ry="3.2" fill="' + (m.owner === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.92)') + '" transform="rotate(-28 -5.6 -6.8)"/>';
        sql += '<circle cx="6.4" cy="7.2" r="2.1" fill="' + (m.owner === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.55)') + '"/>';
        sql += '</g>';
        if (willMove) moveEls.push({ id: String(m.id), x: nx, y: ny });
      }
      sql += '</g>';

      /* 방향 화살표 (선택한 줄에서 가능한 합법 수) */
      var arrowPos = {};
      for (i = 0; i < cands.length; i++) {
        var mv = cands[i];
        var cxs = 0, cys = 0;
        for (var ci = 0; ci < mv.cells.length; ci++) {
          var cc = cellXY(mv.cells[ci][0], mv.cells[ci][1]);
          cxs += cc.x; cys += cc.y;
        }
        cxs /= mv.cells.length; cys /= mv.cells.length;
        var dv = dirVec(mv.dir);
        var ax = cxs + dv.x * 1.06, ay = cys + dv.y * 1.06;
        arrowPos[i] = { x: ax, y: ay };
        var ang = Math.atan2(dv.y, dv.x) * 180 / Math.PI;
        var acls = 'ab-arrow' + (mv.capture ? ' cap' : (mv.push ? ' push' : '')) + (mv.in_line ? ' inline' : ' side');
        var afill = mv.capture ? 'rgba(236,122,84,0.96)' : (mv.push ? 'rgba(244,198,104,0.96)' : 'rgba(244,218,158,0.95)');
        sql += '<g class="' + acls + '" data-di="' + i + '" data-dq="' + mv.dir[0] + '" data-dr="' + mv.dir[1] + '" transform="translate(' + ax.toFixed(1) + ',' + ay.toFixed(1) + ')">';
        sql += '<circle r="15" fill="' + afill + '" stroke="#FFF7E6" stroke-width="1.6"/>';
        sql += '<g transform="rotate(' + ang.toFixed(1) + ')"><path d="M-4.6 0 H4.6 M0.6 -4.6 L5.2 0 L0.6 4.6" fill="none" stroke="#2B2419" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></g>';
        sql += '</g>';
      }
      sql += '</svg>';
      var svgBox = el('div', 'ab-svgbox');
      svgBox.innerHTML = sql;
      area.appendChild(svgBox);

      /* 수미토 배지 (선택한 줄에 밀기 가능한 수가 있으면 표시) */
      var bestPush = -1;
      for (i = 0; i < cands.length; i++) {
        if (cands[i].push > 0) {
          if (bestPush < 0 || cands[i].capture > cands[bestPush].capture ||
            (cands[i].capture === cands[bestPush].capture && cands[i].push > cands[bestPush].push)) bestPush = i;
        }
      }
      if (bestPush >= 0 && arrowPos[bestPush]) {
        var bm = cands[bestPush];
        var ap = arrowPos[bestPush];
        var badge = el('div', 'ab-badge' + (bm.capture ? ' cap' : ''), '');
        badge.appendChild(el('b', 'ab-badge-main', 'SUMITO'));
        badge.appendChild(el('span', 'ab-badge-sub', '(' + bm.mine + ' vs ' + bm.push + ')' + (bm.capture ? ' +1 아웃!' : '')));
        badge.style.left = (ap.x / VW * 100).toFixed(1) + '%';
        badge.style.top = (ap.y / VH * 100).toFixed(1) + '%';
        if (ap.x > 280) badge.style.transform = 'translate(-100%, -150%)';
        else badge.style.transform = 'translate(8px, -150%)';
        area.appendChild(badge);
      }
      wrap.appendChild(area);

      /* 4) 상태 힌트 */
      var status = el('div', 'ab-status');
      if (phase !== 'playing') {
        status.textContent = T.common.gameOver || '게임 종료';
      } else if (!myTurn) {
        status.textContent = (players[view.turn] ? players[view.turn].name + (players[view.turn].bot ? ' AI' : '') : '') + (A.oppThinking || ' 생각 중…');
      } else if (!sel.length) {
        status.textContent = A.hintPick || '내 구슬을 탭해 1~3개 고르세요';
      } else if (cands.length) {
        status.textContent = (A.hintMove || '화살표를 탭하거나 그 방향으로 드래그!') + (sel.length > 1 ? (' · ' + sel.length + '개 선택') : '');
      } else {
        status.textContent = A.hintNoMove || '이 줄은 움직일 수 없어요 — 다른 구슬을 고르세요';
      }
      wrap.appendChild(status);

      /* 5) 내 카드 (하단 · 트레이 포함) */
      wrap.appendChild(playerCard(me, false));

      /* ---- DOM 후처리: 이동 트랜지션 시작 · 탈락 구슬 낙하 ---- */
      var svgEl = null;
      try { svgEl = svgBox.querySelector ? svgBox.querySelector('.ab-svg') : null; } catch (eQ) { svgEl = null; }

      if (svgEl && moveEls.length && window.requestAnimationFrame) {
        for (i = 0; i < moveEls.length; i++) {
          (function (info) {
            var node = null;
            try { node = svgEl.querySelector ? svgEl.querySelector('.ab-marble[data-id="' + info.id + '"]') : null; } catch (e1) { node = null; }
            if (!node || !node.style) return;
            window.requestAnimationFrame(function () {
              window.requestAnimationFrame(function () {
                node.style.transform = 'translate(' + info.x.toFixed(2) + 'px,' + info.y.toFixed(2) + 'px)';
                node.classList.remove('ab-mv');
              });
            });
          })(moveEls[i]);
        }
      }

      if (animate && fallen.length) {
        ui._abLockUntil = Date.now() + 760;
        for (i = 0; i < fallen.length; i++) {
          (function (fid) {
            var p0 = prevPos[fid];
            var mb = idToMarble[fid];
            if (!p0 || !mb) return;
            var capturer = 0;
            var slotIdx = (captured[0] || []).indexOf(fid);
            if (slotIdx < 0) { capturer = 1; slotIdx = (captured[1] || []).indexOf(fid); }
            if (slotIdx < 0) slotIdx = Math.max(0, (captured[capturer] || []).length - 1);
            var pendKey = capturer + '-' + slotIdx;
            var hasRaf = !!(window.requestAnimationFrame && svgEl);
            if (hasRaf) ui._abPending[pendKey] = true;
            // 판 바깥 방향 (보드 중심 → 구슬)
            var ox = p0.x - CX, oy = p0.y - CY;
            var ol = Math.sqrt(ox * ox + oy * oy) || 1;
            var trayForCap = null;
            try {
              var trays = wrap.querySelectorAll ? wrap.querySelectorAll('.ab-tray') : [];
              for (var ti = 0; ti < trays.length; ti++) {
                if (String(trays[ti].getAttribute('data-seat')) === String(capturer)) { trayForCap = trays[ti]; break; }
              }
            } catch (eT) { trayForCap = null; }
            var slotNode = findTraySlot(capturer, slotIdx);
            if (slotNode && slotNode.classList) slotNode.classList.add('pending');
            dropMarble(area, svgEl, {
              owner: mb.owner, x: p0.x, y: p0.y, outX: ox / ol, outY: oy / ol,
              trayEl: trayForCap, slotIdx: slotIdx,
              onDone: function () {
                delete ui._abPending[pendKey];
                var sn = findTraySlot(capturer, slotIdx) || slotNode;
                if (sn && sn.classList) { sn.classList.remove('pending'); sn.classList.add('landed'); }
              },
            });
          })(fallen[i]);
        }
      }

      /* 렌더 상태 저장 */
      ui._abPos = newPos;
      ui._abAlive = newAlive;
      ui._abMoveNo = moveNo;
      ui._abG = { ctx: ctx, view: view, me: me, area: area, svgEl: svgEl };

      /* ---- 포인터 조작: 탭 선택/화살표 탭 + 드래그 밀기 ---- */
      function evPoint(ev) {
        var s = ui._abG && ui._abG.svgEl;
        if (!s || !s.getBoundingClientRect) return null;
        var r = s.getBoundingClientRect();
        if (!r || !r.width) return null;
        return { x: (ev.clientX - r.left) / r.width * VW, y: (ev.clientY - r.top) / r.height * VH };
      }
      function hitArrow(pt) {
        var cs = candMoves(view, ui);
        for (var ai = 0; ai < cs.length; ai++) {
          var mv2 = cs[ai];
          var mx = 0, my = 0;
          for (var ci2 = 0; ci2 < mv2.cells.length; ci2++) {
            var cc2 = cellXY(mv2.cells[ci2][0], mv2.cells[ci2][1]);
            mx += cc2.x; my += cc2.y;
          }
          mx /= mv2.cells.length; my /= mv2.cells.length;
          var dv2 = dirVec(mv2.dir);
          var ax2 = mx + dv2.x * 1.06, ay2 = my + dv2.y * 1.06;
          if (Math.sqrt((pt.x - ax2) * (pt.x - ax2) + (pt.y - ay2) * (pt.y - ay2)) <= 20) return ai;
        }
        return -1;
      }
      function hitCell(pt) {
        var best = null, bestD = MARBLE_R * 1.55;
        for (var ci3 = 0; ci3 < CELLS.length; ci3++) {
          var cxy = cellXY(CELLS[ci3][0], CELLS[ci3][1]);
          var dd = Math.sqrt((pt.x - cxy.x) * (pt.x - cxy.x) + (pt.y - cxy.y) * (pt.y - cxy.y));
          if (dd < bestD) { bestD = dd; best = CELLS[ci3]; }
        }
        return best;
      }
      function sendMove(mv3) {
        if (!mv3) return;
        ui._abSel = [];
        ui._abDrag = null;
        try { ctx.sfx(mv3.capture ? 'marble' : 'marble'); } catch (eS) {}
        if (mv3.push > 0) { try { NB.haptic(8); } catch (eS2) {} }
        ctx.send({ type: 'move', cells: mv3.cells, dir: mv3.dir });
      }
      function onDown(ev) {
        if (phase !== 'playing' || !myTurn) return;
        if (Date.now() < (ui._abLockUntil || 0)) return;
        var pt = evPoint(ev);
        if (!pt) return;
        var ai = hitArrow(pt);
        if (ai >= 0) {
          var cs2 = candMoves(view, ui);
          if (ev.preventDefault) ev.preventDefault();
          if (cs2[ai]) sendMove(cs2[ai]);
          return;
        }
        var cell = hitCell(pt);
        if (!cell) {
          if ((ui._abSel || []).length) { ui._abSel = []; ctx.rerender(); }
          return;
        }
        var mk = byKey[keyOf(cell[0], cell[1])];
        if (mk && mk.owner === me) {
          GAMES.abalone._select(ui, view, cell[0], cell[1], me);
          var cxy2 = cellXY(cell[0], cell[1]);
          ui._abDrag = { active: true, startX: cxy2.x, startY: cxy2.y, curX: pt.x, curY: pt.y, dir: -1, idx: ai };
          if (ev.preventDefault) ev.preventDefault();
          try { ctx.sfx('tap'); } catch (eT2) {}
          ctx.rerender();
          return;
        }
        // 빈 칸·상대 구슬 탭 → 선택 해제
        if ((ui._abSel || []).length) { ui._abSel = []; ctx.rerender(); }
      }
      function refreshDragHot() {
        var dg = ui._abDrag;
        var svgNow = ui._abG && ui._abG.svgEl;
        if (!svgNow || !svgNow.querySelectorAll) return;
        var arrows = svgNow.querySelectorAll('.ab-arrow');
        for (var q = 0; q < arrows.length; q++) {
          var on = dg && dg.dir >= 0 && String(arrows[q].getAttribute('data-di')) === String(dg.dir);
          if (arrows[q].classList) arrows[q].classList.toggle('hot', !!on);
        }
      }
      function onMove(ev) {
        var dg = ui._abDrag;
        if (!dg || !dg.active) return;
        var pt = evPoint(ev);
        if (!pt) return;
        dg.curX = pt.x; dg.curY = pt.y;
        var dx = pt.x - dg.startX, dy = pt.y - dg.startY;
        var len = Math.sqrt(dx * dx + dy * dy);
        var cs3 = candMoves(view, ui);
        var best = -1, bestDot = 0.35 * len;
        if (len > 7) {
          for (var di = 0; di < DIRS.length; di++) {
            var dv3 = dirVec(DIRS[di]);
            var dl = Math.sqrt(dv3.x * dv3.x + dv3.y * dv3.y) || 1;
            var dot = (dx * dv3.x + dy * dv3.y) / dl;
            if (dot > bestDot && GAMES.abalone._findDir(cs3, DIRS[di][0], DIRS[di][1]) >= 0) {
              bestDot = dot; best = GAMES.abalone._findDir(cs3, DIRS[di][0], DIRS[di][1]);
            }
          }
        }
        if (dg.dir !== best) { dg.dir = best; refreshDragHot(); }
        if (ev.preventDefault) ev.preventDefault();
      }
      function onUp(ev) {
        var dg = ui._abDrag;
        if (!dg || !dg.active) return;
        ui._abDrag = null;
        if (dg.dir >= 0) {
          var cs4 = candMoves(view, ui);
          if (ev && ev.preventDefault) ev.preventDefault();
          if (cs4[dg.dir]) { sendMove(cs4[dg.dir]); return; }
        }
        refreshDragHot();
      }
      if (ui._abG.area) {
        svgBox.onpointerdown = onDown;
      }
      ui._abMove = onMove;
      ui._abUp = onUp;
      if (!window.__abBound && window.addEventListener) {
        window.__abBound = true;
        window.addEventListener('pointermove', function (ev) {
          var u = NB.ui;
          if (u && u._abMove) u._abMove(ev);
        }, { passive: false });
        window.addEventListener('pointerup', function (ev) {
          var u = NB.ui;
          if (u && u._abUp) u._abUp(ev);
        }, { passive: false });
        window.addEventListener('pointercancel', function () {
          var u = NB.ui;
          if (u) { u._abDrag = null; }
        }, { passive: true });
      }
    },
  };
})();
