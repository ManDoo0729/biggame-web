/* 미니멀 테이블 — 오델로 (Othello / Reversi) · 8×8 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var SIZE = 8;
  var COLS = 'ABCDEFGH';

  GAMES.othello = {
    init: function (ui) { ui._anim = null; ui._lockAt = 0; },

    stripExtra: function (st, p, i) {
      return (i === 0 ? '● 흑 ' : '○ 백 ') + p.discs;
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'place' && f.r !== undefined) {
        ui._anim = { r: f.r, c: f.c, flips: f.flips || [], n: f.n };
      } else if (f.k === 'pass') {
        try { NB.sfx.play('tap'); } catch (e) {}
      }
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui;
      var me = ctx.me;
      var myTurn = view.phase === 'playing' && view.turn === me;
      var b = view.board || [];
      var counts = view.counts || [0, 0];
      var legal = view.legal || [];
      var showHints = view.showHints !== false;
      var legalMap = {};
      legal.forEach(function (rc) { legalMap[rc[0] + ',' + rc[1]] = true; });
      var anim = ui._anim || null;
      ui._anim = null;
      var animFlips = {};
      if (anim) (anim.flips || []).forEach(function (rc) { animFlips[rc[0] + ',' + rc[1]] = true; });

      var wrap = el('div', 'ot-wrap');
      board.appendChild(wrap);

      /* 흑/백 개수 게이지 */
      var gauge = el('div', 'ot-gauge');
      var gtop = el('div', 'ot-gauge-top');
      gtop.appendChild(el('span', 'ot-gscore black', '● 흑 ' + counts[0]));
      gtop.appendChild(el('span', 'ot-gscore white', '○ 백 ' + counts[1]));
      gauge.appendChild(gtop);
      var bar = el('div', 'ot-bar');
      var total = Math.max(1, counts[0] + counts[1]);
      var bf = el('i', 'ot-bfill');
      bf.style.width = (counts[0] / total * 100).toFixed(2) + '%';
      var wf = el('i', 'ot-wfill');
      wf.style.width = (counts[1] / total * 100).toFixed(2) + '%';
      bar.appendChild(bf);
      bar.appendChild(wf);
      gauge.appendChild(bar);
      wrap.appendChild(gauge);

      if (view.passNote !== null && view.passNote !== undefined) {
        var pp = view.players && view.players[view.passNote];
        var passB = el('div', 'ot-pass');
        passB.textContent = (pp ? pp.name + (pp.bot ? ' AI' : '') : '상대') + ' — 둘 곳이 없어 자동 패스!';
        wrap.appendChild(passB);
      }

      var grid = el('div', 'ot-grid');
      for (var r = 0; r < SIZE; r++) {
        for (var c = 0; c < SIZE; c++) {
          var v = b[r] && b[r][c] !== undefined ? b[r][c] : -1;
          var key = r + ',' + c;
          var isLegal = !!legalMap[key];
          var canTap = isLegal || (!showHints && myTurn && v === -1 && legal.length > 0);
          var cell = el(canTap ? 'button' : 'div', 'ot-cell' + (isLegal ? ' legal' : '') + (canTap && !isLegal ? ' guess' : ''));
          if (canTap) {
            cell.type = 'button';
            cell.setAttribute('aria-label', COLS.charAt(c) + (r + 1) + '에 두기');
            NB.press(cell, (function (rr, cc) {
              return function () {
                if (!myTurn) return;
                if (ui._lockAt && (Date.now() - ui._lockAt) < 450) return;
                ui._lockAt = Date.now();
                ctx.sfx('tap');
                ctx.send({ type: 'place', r: rr, c: cc });
              };
            })(r, c));
          }
          if (v !== -1) {
            var colorCls = v === 0 ? 'black' : 'white';
            if (anim && animFlips[key]) {
              /* 3D 플립: 앞면=이전 색, 뒷면=바뀐 색 */
              var oldCls = v === 0 ? 'white' : 'black';
              var dw = el('span', 'ot-disc3d flipping');
              var front = el('span', 'ot-face ' + oldCls);
              var back = el('span', 'ot-face back ' + colorCls);
              dw.appendChild(front);
              dw.appendChild(back);
              cell.appendChild(dw);
            } else {
              var disc = el('span', 'ot-disc ' + colorCls + (anim && anim.r === r && anim.c === c ? ' placed' : ''));
              cell.appendChild(disc);
            }
            if (anim && anim.r === r && anim.c === c) cell.classList.add('placed-cell');
          }
          if (isLegal && showHints) cell.appendChild(el('span', 'ot-dot'));
          grid.appendChild(cell);
        }
      }
      wrap.appendChild(grid);

      if (view.phase === 'playing') {
        if (myTurn) {
          var note = el('div', 'pill-note hot');
          note.textContent = legal.length
            ? (showHints ? ('점이 있는 칸 ' + legal.length + '곳을 탭하면 상대 돌이 뒤집혀요') : '힌트 꺼짐 — 둘 수 있는 칸을 직접 찾아 탭해 보세요')
            : '둘 곳이 없어 패스 처리 중…';
          controls.appendChild(note);
        } else {
          var tp = view.turn !== null && view.turn !== undefined ? view.players[view.turn] : null;
          var note2 = el('div', 'pill-note');
          note2.textContent = (tp ? tp.name + (tp.bot ? ' AI' : '') + ' 차례를 기다리는 중…' : '');
          controls.appendChild(note2);
        }
      }
    },
  };
})();
