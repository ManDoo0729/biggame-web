/* 빅게임 — 커넥트4 (Connect 4) · v1.9.9
   - 확정 시안 downloads/c4-draft-1-oak.png: 따뜻한 입체 허니 오크 7×6 프레임 + 하단 받침
   - 광택 코랄 레드 / 머스타드 옐로우 디스크 · 상단 열 선택 화살표
   - 중력 가속 → 바닥 찰칵 통통 튀는 바운스 애니메이션 + 4연속 승리 하이라이트
   - 키티 테마: 프레임 테두리·화살표가 체리 핑크·크림 톤으로 자동 대응 (css/g_v199.css) */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var ROWS = 6;
  var COLS = 7;

  GAMES.connect4 = {
    init: function (ui) { ui._drop = null; ui._lockAt = 0; ui._hoverCol = -1; },

    stripExtra: function (st, p, i) {
      return (i === 0 ? '빨강 ' : '노랑 ') + p.discs + '개';
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'place' && f.r !== undefined && f.c !== undefined) {
        ui._drop = { r: f.r, c: f.c, n: f.n, at: Date.now() };
      } else if (f.k === 'win') {
        ui._winAt = Date.now();
      }
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var myTurn = view.phase === 'playing' && view.turn === me;
      var cols = view.cols || [[], [], [], [], [], [], []];
      var heights = [];
      for (var c0 = 0; c0 < COLS; c0++) heights.push((cols[c0] || []).length);
      var players = view.players || [];
      var over = view.phase !== 'playing';
      var winner = view.winner;
      var draw = over && (winner === null || winner === undefined);

      var winSet = {};
      (view.winLine || []).forEach(function (rc) {
        winSet[(ROWS - 1 - rc[0]) + ',' + rc[1]] = true;
      });
      var last = view.last || null;
      var drop = ui._drop && (Date.now() - ui._drop.at) < 1200 ? ui._drop : null;
      ui._drop = null;

      var wrap = el('div', 'c4-wrap c4-oak');
      board.appendChild(wrap);

      /* ---- 차례 알약 ---- */
      var turnPill = el('div', 'c4-turn' + (over ? ' over' : '') + (myTurn ? ' mine' : ''));
      if (draw) {
        turnPill.appendChild(el('span', 'c4-turn-dot both'));
        turnPill.appendChild(el('span', 'c4-turn-txt', '무승부'));
      } else {
        var who = over ? winner : view.turn;
        var wname = (who !== null && who !== undefined && players[who]) ? (who === 0 ? '레드' : '옐로우') : '';
        turnPill.appendChild(el('span', 'c4-turn-dot ' + (who === 0 ? 'red' : 'yellow')));
        turnPill.appendChild(el('span', 'c4-turn-txt', over ? (wname + ' 승리!') : (wname + ' 차례')));
      }
      wrap.appendChild(turnPill);

      /* ---- 프레임 + 그리드 ---- */
      var frame = el('div', 'c4-frame');
      var grid = el('div', 'c4-grid');
      grid.style.setProperty('--cols', String(COLS));

      function dropDisc(c) {
        if (!myTurn || heights[c] >= ROWS) return;
        if (ui._lockAt && (Date.now() - ui._lockAt) < 450) return;
        ui._lockAt = Date.now();
        ctx.sfx('tap');
        ctx.send({ type: 'drop', c: c });
      }

      /* 상단 열 선택 화살표 (프레임 위 바깥 — 초안의 노란 화살표) */
      var arrowRow = el('div', 'c4-arrows');
      for (var c = 0; c < COLS; c++) {
        var can = myTurn && heights[c] < ROWS;
        var arrow = el(can ? 'button' : 'div', 'c4-arrow' + (can ? ' can' : '') + (heights[c] >= ROWS ? ' full' : '') +
          (last && last.c === c && !over ? ' lastcol' : ''));
        if (can) {
          arrow.type = 'button';
          arrow.setAttribute('aria-label', (c + 1) + '열에 떨어뜨리기');
          arrow.textContent = '▼';
          NB.press(arrow, (function (cc) { return function () { dropDisc(cc); }; })(c));
        } else {
          arrow.textContent = '·';
        }
        arrowRow.appendChild(arrow);
      }
      frame.appendChild(arrowRow);

      /* 6 rows × 7 cells — 나무 프레임 안의 둥근 구멍 */
      for (var r = 0; r < ROWS; r++) {
        for (var c2 = 0; c2 < COLS; c2++) {
          var bottomIdx = ROWS - 1 - r;
          var seat = bottomIdx < heights[c2] ? cols[c2][bottomIdx] : -1;
          var key = r + ',' + c2;
          var isWin = !!winSet[key];
          var isLast = !!(last && (ROWS - 1 - last.r) === r && last.c === c2);
          var isDropping = !!(drop && (ROWS - 1 - drop.r) === r && drop.c === c2);
          var isLanding = seat === -1 && myTurn && bottomIdx === heights[c2] && heights[c2] < ROWS;
          var cell = el(isLanding ? 'button' : 'div', 'c4-cell' + (isWin ? ' win' : '') + (isLast ? ' last' : '') +
            (isLanding ? ' can-drop' : '') + (seat === 0 ? ' h-red' : (seat === 1 ? ' h-yellow' : '')));
          if (isLanding) {
            cell.type = 'button';
            cell.setAttribute('aria-label', (c2 + 1) + '열에 떨어뜨리기');
            NB.press(cell, (function (cc) { return function () { dropDisc(cc); }; })(c2));
          }
          if (seat !== -1) {
            var disc = el('span', 'c4-disc ' + (seat === 0 ? 'red' : 'yellow') + (isDropping ? ' dropping' : '') +
              (isWin ? ' win' : ''));
            if (isDropping) disc.style.setProperty('--dr', String(r + 1));
            if (isWin && ui._winAt && (Date.now() - ui._winAt) < 1600) disc.classList.add('winpop');
            cell.appendChild(disc);
          }
          grid.appendChild(cell);
        }
      }
      frame.appendChild(grid);
      /* 하단 받침(legs) */
      frame.appendChild(el('div', 'c4-legs'));
      wrap.appendChild(frame);

      /* ---- 플레이어 배지 (레드 · 옐로우) ---- */
      var foot = el('div', 'c4-foot');
      [0, 1].forEach(function (i) {
        var p = players[i] || { name: i === 0 ? '레드' : '옐로우', discs: 0 };
        var badge = el('div', 'c4-player ' + (i === 0 ? 'red' : 'yellow') +
          (view.turn === i && !over ? ' turn' : '') + (i === me ? ' me' : '') + (over && winner === i ? ' winner' : ''));
        var face = el('span', 'c4-face');
        face.appendChild(el('span', 'c4-face-eye l'));
        face.appendChild(el('span', 'c4-face-eye r'));
        face.appendChild(el('span', 'c4-face-smile'));
        badge.appendChild(face);
        if (p.bot) badge.appendChild(el('span', 'c4-ai', 'AI'));
        badge.appendChild(el('span', 'c4-pname', (i === 0 ? '레드' : '옐로우') + (i === me ? ' (나)' : '')));
        badge.appendChild(el('b', 'c4-pnum', String(p.discs || 0)));
        foot.appendChild(badge);
      });
      wrap.appendChild(foot);

      if (!over) {
        if (myTurn) {
          var note = el('div', 'pill-note hot');
          note.textContent = '열을 탭해 공을 떨어뜨려요 — 4연속을 먼저!';
          controls.appendChild(note);
        } else {
          var tp = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
          var note2 = el('div', 'pill-note');
          note2.textContent = (tp ? (tp.name + (tp.bot ? ' AI' : '')) : '') + ' 차례를 기다리는 중…';
          controls.appendChild(note2);
        }
      }
    },
  };
})();
