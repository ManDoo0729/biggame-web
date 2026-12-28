/* 미니멀 테이블 — 오목 (Gomoku) · v1.8.0 우드 토이 업그레이드
   - 따뜻한 오크 나무 결 15×15 바둑판 + 입체 광택 흑/백 바둑돌(하이라이트·접지 그림자)
   - 전용 미니멀 상단: [‹ 나가기] · [내 차례 / 상대 차례] · [⏱ Ns]
   - 상단(상대/내) 알약: 흑/백 돌 아이콘 · 닉네임 · 착수 수 · 진행 중 🤔 •••
   - 직전 착수점 붉은 링/점 · 5목 완성 시 연결 선 + 5돌 반짝임 · 착수 팝 애니메이션
   - 조준 프리뷰: 1회 탭 → 반투명 돌 + 조준선, 같은 칸 재탭 또는 [착수] 버튼으로 착수 (오착 방지)
   - 작은 반투명 실수 알림 말풍선 (.gk-err-bub) */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SIZE = 15;
  var PAD = 26;
  var STEP = 28;
  var VB = PAD * 2 + STEP * (SIZE - 1);

  function svg(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    }
    return n;
  }
  function cx(c) { return PAD + c * STEP; }
  function cellName(r, c) {
    var col = '';
    var n = c;
    do { col = String.fromCharCode(65 + (n % 26)) + col; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return col + (r + 1);
  }
  function gkClock(sec) { return Math.max(0, Math.ceil(sec || 0)) + 's'; }

  GAMES.gomoku = {
    init: function (ui) {
      ui._aim = null;
      ui._gkErr = null;
      ui._gkPending = null;
      ui._gkPop = null;
      ui._gk = null;
    },

    stripExtra: function (st, p, i) {
      return (i === 0 ? T.gomoku.black : T.gomoku.white) + p.stones;
    },

    /* 피드(상단 한 줄 알림)는 쓰지 않는다 — 작은 말풍선/강조로만 안내 */
    actLabel: function () { return null; },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'place') {
        if (f.seat === NB.mySeat) ui._aim = null;
        ui._gkPop = { key: f.r + ',' + f.c, at: Date.now() };
      }
      if (f.k === 'win') ui._aim = null;
    },

    /* 상단 타이머 알약 갱신 — room.js tickTimer(120ms)가 매 틱 호출 */
    live: function (st, room) {
      if (!st || st.game !== 'gomoku') return;
      var tn = document.getElementById('gk-timer');
      if (!tn) return;
      var nowC = NB.estServerNow ? NB.estServerNow() : (room && room.serverNow) || 0;
      var limitS = (room && room.turnSecs) || (NB.room && NB.room.turnSecs) || 0;
      var remS = (st.deadline && st.phase === 'playing') ? Math.max(0, st.deadline - nowC) : limitS;
      var txt = gkClock(remS);
      if (tn.textContent !== txt) tn.textContent = txt;
    },

    /* 테스트에서 직접 호출할 수 있는 착수 탭 처리 (좌표 → 프리뷰/착수/말풍선) */
    _tapCell: function (ui, r, c) {
      var g = ui && ui._gk;
      if (!g) return 'nogk';
      var v = g.view;
      if (!v || v.phase !== 'playing') return 'over';
      if (!(v.turn === g.me)) {
        ui._gkErr = { r: r, c: c, at: Date.now(), msg: T.gomoku.notTurn };
        try { g.ctx.sfx('wrong'); } catch (e0) {}
        g.ctx.rerender();
        return 'noturn';
      }
      if (ui._gkPending) return 'pending';
      if (g.grid[r][c] !== -1) {
        ui._gkErr = { r: r, c: c, at: Date.now(), msg: T.gomoku.occupied };
        try { g.ctx.sfx('wrong'); } catch (e1) {}
        g.ctx.rerender();
        return 'occupied';
      }
      if (ui._aim && ui._aim.r === r && ui._aim.c === c) {
        ui._aim = null;
        sendPlace(g, r, c);
        return 'placed';
      }
      ui._aim = { r: r, c: c };
      ui._gkErr = null;
      try { g.ctx.sfx('tap'); } catch (e2) {}
      g.ctx.rerender();
      return 'aimed';
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var myTurn = view.phase === 'playing' && view.turn === me;
      var mySeat = (me === null || me === undefined) ? 0 : me;
      var oppSeat = 1 - mySeat;
      var wl = view.winLen || 5;
      var grid = [];
      for (var r0 = 0; r0 < SIZE; r0++) { var row = []; for (var c0 = 0; c0 < SIZE; c0++) row.push(-1); grid.push(row); }
      (view.moves || []).forEach(function (m) { grid[m[0]][m[1]] = m[2]; });
      var last = view.last || null;
      var winLine = view.winLine || [];
      var winSet = {};
      winLine.forEach(function (rc) { winSet[rc[0] + ',' + rc[1]] = true; });

      /* 낙관 프레임(내가 방금 누른 착수): 서버 응답 전까지 반투명 아닌 선명한 돌로 먼저 보여 준다 */
      var pend = ui._gkPending;
      if (pend && (pend.seq !== view.seq || (Date.now() - pend.at) > 2500 || grid[pend.r][pend.c] !== -1)) {
        pend = ui._gkPending = null;
      }
      var aim = (myTurn && !pend && ui._aim && grid[ui._aim.r][ui._aim.c] === -1) ? ui._aim : null;
      if (!myTurn && ui._aim) ui._aim = null;

      var wrap = el('div', 'gk-wrap');
      board.appendChild(wrap);

      /* ---- 전용 미니멀 상단: [‹ 나가기] [내 차례] [⏱ Ns] ---- */
      var topbar = el('div', 'gk-topbar');
      var exitBtn = NB.btn.make(T.common.exit, 'gk-top-pill gk-exit-pill', {
        aria: T.common.leaveAria,
        onClick: function () {
          try { ctx.sfx('tap'); } catch (e0) {}
          if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
        },
      });
      topbar.appendChild(exitBtn);
      var turnTxt = myTurn ? T.common.myTurn : (view.phase === 'playing' ? T.common.oppTurn : T.common.gameOver);
      topbar.appendChild(el('div', 'gk-top-pill gk-turn-pill' + (myTurn ? ' mine' : ''), turnTxt));
      var timerPill = el('div', 'gk-top-pill gk-timer-pill');
      timerPill.appendChild(el('span', 'gk-clock', '⏱'));
      var limitSecs = (NB.room && NB.room.turnSecs) ? NB.room.turnSecs : 0;
      var nowT = NB.estServerNow ? NB.estServerNow() : 0;
      var remT = (view.deadline && view.phase === 'playing') ? Math.max(0, view.deadline - nowT) : limitSecs;
      var timerVal = el('b', 'gk-timer', gkClock(remT));
      timerVal.setAttribute('id', 'gk-timer');
      timerPill.appendChild(timerVal);
      topbar.appendChild(timerPill);
      wrap.appendChild(topbar);

      /* ---- 상대 / 내 알약 (흑·백 돌 아이콘 · 닉네임 · 착수 수) ---- */
      function seatPill(seat, isMe) {
        var p = players[seat] || { name: '?', stones: 0 };
        var isTurnSeat = view.phase === 'playing' && view.turn === seat;
        var pill = el('div', 'gk-seat-pill gk-pos-' + (seat === 0 ? 'black' : 'white') +
          (isTurnSeat ? ' turn' : '') + (isMe ? ' me' : ' opp'));
        var ico = el('i', 'gk-ico ' + (seat === 0 ? 'b' : 'w'));
        ico.setAttribute('aria-hidden', 'true');
        pill.appendChild(ico);
        pill.appendChild(el('b', 'gk-seat-name', (p.name || '플레이어') + (isMe ? ' (나)' : '')));
        pill.appendChild(el('span', 'gk-seat-cnt', (p.stones || 0) + '수'));
        return pill;
      }
      var seats = el('div', 'gk-seats');
      seats.appendChild(seatPill(oppSeat, false));
      var thinkSlot = el('div', 'gk-think-slot');
      var oppP = players[oppSeat];
      if (view.phase === 'playing' && !myTurn && oppP && (oppP.bot || oppP.auto)) {
        var think = NB.toy.thinking(el, 'think');
        think.className += ' gk-think';
        thinkSlot.appendChild(think);
      }
      seats.appendChild(thinkSlot);
      seats.appendChild(seatPill(mySeat, true));
      wrap.appendChild(seats);

      /* ---- 바둑판 ---- */
      var area = el('div', 'gk-board-area');
      var box = el('div', 'gk-board-box');
      var root = svg('svg', {
        viewBox: '0 0 ' + VB + ' ' + VB, class: 'gk-svg', role: 'img',
        'aria-label': '오목 판 ' + SIZE + '×' + SIZE, preserveAspectRatio: 'xMidYMid meet',
      });

      var defs = svg('defs');
      /* 오크 나무 결 (밝은 원목 + 결 패턴) */
      var wood = svg('linearGradient', { id: 'gkWood', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      wood.appendChild(svg('stop', { offset: '0%', 'stop-color': '#EBCB97' }));
      wood.appendChild(svg('stop', { offset: '45%', 'stop-color': '#E3BE84' }));
      wood.appendChild(svg('stop', { offset: '100%', 'stop-color': '#D6AB6C' }));
      defs.appendChild(wood);
      var woodIn = svg('linearGradient', { id: 'gkWoodIn', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      woodIn.appendChild(svg('stop', { offset: '0%', 'stop-color': '#F7E4BE' }));
      woodIn.appendChild(svg('stop', { offset: '50%', 'stop-color': '#F0D6A8' }));
      woodIn.appendChild(svg('stop', { offset: '100%', 'stop-color': '#E7C690' }));
      defs.appendChild(woodIn);
      var grain = svg('pattern', { id: 'gkGrain', width: 46, height: 46, patternUnits: 'userSpaceOnUse' });
      [8, 19, 31, 40].forEach(function (yy, gi) {
        grain.appendChild(svg('path', {
          d: 'M0 ' + yy + ' C 12 ' + (yy - 2 + gi) + ', 30 ' + (yy + 2 - gi) + ', 46 ' + yy,
          fill: 'none', stroke: 'rgba(150,105,55,.16)', 'stroke-width': (gi % 2 ? 1.4 : 1),
        }));
      });
      defs.appendChild(grain);
      /* 흑돌 / 백돌 입체 광택 그라디언트 */
      var gB = svg('radialGradient', { id: 'gkGradB', cx: '34%', cy: '28%', r: '80%' });
      gB.appendChild(svg('stop', { offset: '0%', 'stop-color': '#7E8696' }));
      gB.appendChild(svg('stop', { offset: '38%', 'stop-color': '#3A3F4C' }));
      gB.appendChild(svg('stop', { offset: '82%', 'stop-color': '#1C1F27' }));
      gB.appendChild(svg('stop', { offset: '100%', 'stop-color': '#0B0D12' }));
      defs.appendChild(gB);
      var gW = svg('radialGradient', { id: 'gkGradW', cx: '34%', cy: '28%', r: '82%' });
      gW.appendChild(svg('stop', { offset: '0%', 'stop-color': '#FFFFFF' }));
      gW.appendChild(svg('stop', { offset: '52%', 'stop-color': '#F6F1E5' }));
      gW.appendChild(svg('stop', { offset: '86%', 'stop-color': '#DCD2BC' }));
      gW.appendChild(svg('stop', { offset: '100%', 'stop-color': '#C2B596' }));
      defs.appendChild(gW);
      root.appendChild(defs);

      /* 원목 프레임 + 안쪽 판 + 나무 결 */
      root.appendChild(svg('rect', { x: 0, y: 0, width: VB, height: VB, rx: 22, class: 'gk-board' }));
      root.appendChild(svg('rect', { x: 11, y: 11, width: VB - 22, height: VB - 22, rx: 15, class: 'gk-board-in' }));
      root.appendChild(svg('rect', { x: 11, y: 11, width: VB - 22, height: VB - 22, rx: 15, fill: 'url(#gkGrain)', class: 'gk-grain' }));

      /* 격자 — 얇은 에스프레소 선 + 바깥 테두리 */
      var edge = PAD + STEP * (SIZE - 1);
      for (var i = 0; i < SIZE; i++) {
        var pos = PAD + i * STEP;
        root.appendChild(svg('line', { x1: PAD, y1: pos, x2: edge, y2: pos, class: 'gk-line' }));
        root.appendChild(svg('line', { x1: pos, y1: PAD, x2: pos, y2: edge, class: 'gk-line' }));
      }
      root.appendChild(svg('rect', { x: PAD, y: PAD, width: edge - PAD, height: edge - PAD, class: 'gk-grid-border' }));
      /* 화점 5개 */
      [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(function (p) {
        root.appendChild(svg('circle', { cx: cx(p[1]), cy: cx(p[0]), r: 3.9, class: 'gk-star' }));
      });

      /* 승리 연결 선 (돌 아래에 그려 돌 위로 반짝이는 강조 링이 올라간다) */
      if (winLine.length >= wl) {
        var a = winLine[0], b = winLine[winLine.length - 1];
        root.appendChild(svg('line', {
          x1: cx(a[1]), y1: cx(a[0]), x2: cx(b[1]), y2: cx(b[0]), class: 'gk-winline',
        }));
      }

      /* 돌 — 접지 그림자 + 광택 구체 + 하이라이트 */
      function addStone(rr, cc, seat, extraCls) {
        var isLast = !!(last && last[0] === rr && last[1] === cc);
        var isWin = !!winSet[rr + ',' + cc];
        var popNow = !!(ui._gkPop && ui._gkPop.key === (rr + ',' + cc) && (Date.now() - ui._gkPop.at) < 650);
        var g = svg('g', {
          class: 'gk-stoneg ' + (seat === 0 ? 'b' : 'w') + (isWin ? ' win' : '') +
            (isLast ? ' last' : '') + (popNow ? ' pop' : '') + (extraCls ? ' ' + extraCls : ''),
        });
        g.appendChild(svg('ellipse', { cx: cx(cc) + 0.9, cy: cx(rr) + 3.6, rx: 12, ry: 9.8, class: 'gk-shadow' }));
        g.appendChild(svg('circle', { cx: cx(cc), cy: cx(rr), r: 12.5, class: 'gk-stone ' + (seat === 0 ? 'b' : 'w') }));
        g.appendChild(svg('ellipse', { cx: cx(cc) - 4.1, cy: cx(rr) - 4.6, rx: 4.6, ry: 2.8, class: 'gk-gloss' }));
        if (isWin) {
          g.appendChild(svg('circle', { cx: cx(cc), cy: cx(rr), r: 15, class: 'gk-win-ring' }));
        }
        root.appendChild(g);
      }
      (view.moves || []).forEach(function (m) { addStone(m[0], m[1], m[2], ''); });
      if (pend && grid[pend.r][pend.c] === -1) addStone(pend.r, pend.c, pend.seat, 'pending');

      /* 직전 착수점 — 붉은 링 + 점 (어디 뒀는지 한눈에) */
      if (last && !pend) {
        root.appendChild(svg('circle', { cx: cx(last[1]), cy: cx(last[0]), r: 15.2, class: 'gk-last-ring' }));
        root.appendChild(svg('circle', { cx: cx(last[1]), cy: cx(last[0]), r: 3.2, class: 'gk-last-dot' }));
      }

      /* 조준 프리뷰 — 반투명 돌 + 십자 조준선 */
      if (aim) {
        root.appendChild(svg('line', { x1: PAD, y1: cx(aim.r), x2: edge, y2: cx(aim.r), class: 'gk-cross' }));
        root.appendChild(svg('line', { x1: cx(aim.c), y1: PAD, x2: cx(aim.c), y2: edge, class: 'gk-cross' }));
        root.appendChild(svg('circle', { cx: cx(aim.c), cy: cx(aim.r), r: 15.6, class: 'gk-aimring' }));
        root.appendChild(svg('circle', { cx: cx(aim.c), cy: cx(aim.r), r: 12.5, class: 'gk-ghost ' + (mySeat === 0 ? 'b' : 'w') }));
      }

      /* 탭 → 교차점 계산 (브라우저: getScreenCTM, 그 외: 균등 meet 매핑) */
      root.addEventListener('click', function (ev) {
        if (view.phase !== 'playing') return;
        var loc = null;
        try {
          if (root.createSVGPoint && root.getScreenCTM) {
            var pt = root.createSVGPoint();
            pt.x = ev.clientX; pt.y = ev.clientY;
            var ctm = root.getScreenCTM();
            if (ctm) loc = pt.matrixTransform(ctm.inverse());
          }
        } catch (e) { loc = null; }
        if (!loc) {
          var rect = root.getBoundingClientRect ? root.getBoundingClientRect() : { left: 0, top: 0, width: VB, height: VB };
          var sc = Math.min((rect.width || VB) / VB, (rect.height || VB) / VB) || 1;
          var ox = (rect.left || 0) + ((rect.width || VB) - VB * sc) / 2;
          var oy = (rect.top || 0) + ((rect.height || VB) - VB * sc) / 2;
          loc = { x: (ev.clientX - ox) / sc, y: (ev.clientY - oy) / sc };
        }
        var c = Math.round((loc.x - PAD) / STEP);
        var r = Math.round((loc.y - PAD) / STEP);
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return;
        GAMES.gomoku._tapCell(ui, r, c);
      });

      box.appendChild(root);

      /* 작은 반투명 실수 알림 말풍선 (이미 돌이 있는 자리 / 내 차례 아님) */
      if (ui._gkErr && (Date.now() - ui._gkErr.at) < 1600) {
        var eb = el('div', 'gk-err-bub', ui._gkErr.msg || T.gomoku.occupied);
        eb.setAttribute('role', 'status');
        eb.style.left = (cx(ui._gkErr.c) / VB * 100).toFixed(2) + '%';
        eb.style.top = (cx(ui._gkErr.r) / VB * 100).toFixed(2) + '%';
        var errSnap = ui._gkErr;
        box.appendChild(eb);
        setTimeout(function () {
          if (ui._gkErr === errSnap) {
            ui._gkErr = null;
            try { if (NB.screen === 'game' && NB.room && NB.room.state) ctx.rerender(); } catch (eR) {}
          }
        }, 1700);
      }

      area.appendChild(box);
      wrap.appendChild(area);

      /* 렌더 상태 저장 (탭 처리·테스트용) */
      ui._gk = { ctx: ctx, view: view, grid: grid, me: me };
      ui._gkPop = null;

      /* ---- 하단 조작: [H8] 착수 버튼만 — 긴 안내 문장 없이 반투명 돌 프리뷰·조준링으로 보여 준다 (v1.8.2) ---- */
      if (view.phase === 'playing' && myTurn) {
        if (pend) {
          /* 낙관 착수 직후 — 서버 응답을 기다리는 동안 잠시 비움 */
        } else if (aim) {
          var go = NB.btn.make('[' + cellName(aim.r, aim.c) + T.gomoku.placeTail, 'btn primary big block gk-go-btn', {
            onClick: function () {
              if (go.disabled || ui._gkPending) return;
              go.disabled = true;
              ui._aim = null;
              sendPlace(ui._gk, aim.r, aim.c);
            },
          });
          controls.appendChild(go);
        }
      }
    },
  };

  /* 낙관 착수: 보드에 내 돌을 즉시 그리고 서버로 보낸다 */
  function sendPlace(g, r, c) {
    if (!g || !g.ctx) return;
    var ui = NB.ui || {};
    var mySeat = (g.me === null || g.me === undefined) ? 0 : g.me;
    ui._gkPending = { r: r, c: c, seat: mySeat, seq: g.view.seq, at: Date.now() };
    try { g.ctx.sfx('place'); } catch (e) {}
    try { NB.haptic(10); } catch (e2) {}
    g.ctx.rerender();
    g.ctx.send({ type: 'place', r: r, c: c });
  }
  GAMES.gomoku._sendPlace = sendPlace;
})();
