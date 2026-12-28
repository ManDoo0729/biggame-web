/* 미니멀 테이블 — 4목 (Connect 4) · 7×6 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var ROWS = 6;
  var COLS = 7;

  GAMES.connect4 = {
    init: function (ui) { ui._drop = null; ui._lockAt = 0; },

    stripExtra: function (st, p, i) {
      return (i === 0 ? '빨강 ' : '노랑 ') + p.discs + '개';
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'place' && f.r !== undefined && f.c !== undefined) {
        ui._drop = { r: f.r, c: f.c, n: f.n };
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
      var cols = view.cols || [[], [], [], [], [], [], []];
      var heights = [];
      for (var c0 = 0; c0 < COLS; c0++) heights.push((cols[c0] || []).length);

      var winSet = {};
      (view.winLine || []).forEach(function (rc) {
        winSet[(ROWS - 1 - rc[0]) + ',' + rc[1]] = true;
      });
      var last = view.last || null;
      var drop = ui._drop || null;
      ui._drop = null;

      var wrap = el('div', 'c4-wrap');
      board.appendChild(wrap);

      var top = el('div', 'c4-top');
      top.appendChild(el('span', 'c4-chip red', '● ' + (view.players[0] ? view.players[0].discs : 0)));
      top.appendChild(el('span', 'c4-chip yellow', '● ' + (view.players[1] ? view.players[1].discs : 0)));
      wrap.appendChild(top);

      var grid = el('div', 'c4-grid');
      grid.style.setProperty('--cols', String(COLS));

      function dropDisc(c) {
        if (!myTurn || heights[c] >= ROWS) return;
        if (ui._lockAt && (Date.now() - ui._lockAt) < 450) return;
        ui._lockAt = Date.now();
        ctx.sfx('tap');
        ctx.send({ type: 'drop', c: c });
      }

      /* column arrows */
      for (var c = 0; c < COLS; c++) {
        var can = myTurn && heights[c] < ROWS;
        var arrow = el(can ? 'button' : 'div', 'c4-arrow' + (can ? ' can' : '') + (heights[c] >= ROWS ? ' full' : ''));
        if (can) {
          arrow.type = 'button';
          arrow.setAttribute('aria-label', (c + 1) + '열에 떨어뜨리기');
          arrow.textContent = '▼';
          NB.press(arrow, (function (cc) { return function () { dropDisc(cc); }; })(c));
        } else {
          arrow.textContent = '·';
        }
        grid.appendChild(arrow);
      }

      /* 6 rows × 7 cells (top → bottom) */
      for (var r = 0; r < ROWS; r++) {
        for (var c2 = 0; c2 < COLS; c2++) {
          var bottomIdx = ROWS - 1 - r;
          var seat = bottomIdx < heights[c2] ? cols[c2][bottomIdx] : -1;
          var key = r + ',' + c2;
          var isWin = !!winSet[key];
          var isLast = !!(last && (ROWS - 1 - last.r) === r && last.c === c2);
          var isDropping = !!(drop && (ROWS - 1 - drop.r) === r && drop.c === c2);
          var isLanding = seat === -1 && myTurn && bottomIdx === heights[c2] && heights[c2] < ROWS;
          var cell = el(isLanding ? 'button' : 'div', 'c4-cell' + (isWin ? ' win' : '') + (isLast ? ' last' : '') + (isLanding ? ' can-drop' : ''));
          if (isLanding) {
            cell.type = 'button';
            cell.setAttribute('aria-label', (c2 + 1) + '열에 떨어뜨리기');
            NB.press(cell, (function (cc) { return function () { dropDisc(cc); }; })(c2));
          }
          if (seat !== -1) {
            var disc = el('span', 'c4-disc ' + (seat === 0 ? 'red' : 'yellow') + (isDropping ? ' dropping' : ''));
            if (isDropping) disc.style.setProperty('--dr', String(r + 1));
            cell.appendChild(disc);
            if (isLast) cell.appendChild(el('span', 'c4-lastdot'));
          }
          grid.appendChild(cell);
        }
      }
      wrap.appendChild(grid);

      if (view.phase === 'playing') {
        if (myTurn) {
          var note = el('div', 'pill-note hot');
          note.textContent = '열을 탭해 공을 떨어뜨려요 — 4연속을 먼저!';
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
