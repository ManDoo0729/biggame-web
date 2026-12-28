/* 미니멀 테이블 — 요트 다이스 (Yacht) · 1인칭 3D 토이 테이블
   - 테이블 건너편 토이 아바타들 + 점수 칩, 한가운데 3D 주사위 트레이(5개),
     아래에 컴팩트 미니 점수표 & 굴리기/킵. 족보·점수 선택을 말풍선으로 보여 준다. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  /* 주사위 면: front=1, back=6, right=3, left=4, top=5, bottom=2 */
  var FACES = [
    { v: 1, cls: 'f-front' }, { v: 6, cls: 'f-back' },
    { v: 3, cls: 'f-right' }, { v: 4, cls: 'f-left' },
    { v: 5, cls: 'f-top' }, { v: 2, cls: 'f-bottom' },
  ];
  var ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
  var CAT_KO = { '1': '1의 합', '2': '2의 합', '3': '3의 합', '4': '4의 합', '5': '5의 합', '6': '6의 합', 'full': '풀하우스', 'yacht': '요트' };

  function pipsEl(el, v) {
    var g = el('span', 'yd-pips');
    var on = PIPS[v] || [];
    for (var i = 0; i < 9; i++) g.appendChild(el('i', on.indexOf(i) >= 0 ? 'on' : ''));
    return g;
  }

  function dieNode(el, val, kept, rolling, idx) {
    var box = el('button', 'yd-die' + (kept ? ' kept' : '') + (val ? '' : ' blank') + (rolling ? ' rolling' : ''));
    box.type = 'button';
    var cube = el('span', 'yd-cube');
    var rot = ROT[val] || ROT[1];
    cube.style.setProperty('--ox', rot[0] + 'deg');
    cube.style.setProperty('--oy', rot[1] + 'deg');
    FACES.forEach(function (fc) {
      var f = el('span', 'yd-face ' + fc.cls);
      f.appendChild(pipsEl(el, fc.v));
      cube.appendChild(f);
    });
    box.appendChild(cube);
    if (kept) box.appendChild(el('span', 'yd-keep-tag', '킵'));
    return box;
  }

  GAMES.yacht = {
    usesToyTable: true,

    init: function (ui) { ui._roll = null; ui._lockAt = 0; ui._ttActs = {}; },

    stripExtra: function (st, p) {
      return p.total + '점';
    },

    fx: function (f, st) {
      var ui = NB.ui;
      if (!ui) return;
      var key = 'r' + ((st && st.round) || 1);
      if (f.k === 'roll') {
        ui._roll = { rolled: f.rolled || [], n: f.n };
        NB.toy.say(ui, f.seat, key, '주사위 ' + (f.dice || []).join('·') + '!', 'play');
        try { NB.sfx.play('dice'); } catch (e) {}
      } else if (f.k === 'keep') {
        try { NB.sfx.play('tap'); } catch (e2) {}
      } else if (f.k === 'score') {
        NB.toy.say(ui, f.seat, key, (CAT_KO[f.cat] || f.cat || '') + ' → ' + (f.score || 0) + '점!', (f.score || 0) > 0 ? 'good' : 'fold');
        try { NB.sfx.play('place'); } catch (e3) {}
      }
    },

    actLabel: function (f) {
      if (f.k === 'roll') return '주사위 굴림 ' + (f.dice || []).join('·');
      if (f.k === 'score') return (CAT_KO[f.cat] || f.cat || '') + ' → ' + (f.score || 0) + '점!';
      return null;
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);
      var myTurn = view.phase === 'playing' && view.turn === me;
      var dice = view.dice || [0, 0, 0, 0, 0];
      var kept = view.kept || [false, false, false, false, false];
      var rollsLeft = view.rollsLeft === undefined ? 3 : view.rollsLeft;
      var rolled = dice[0] !== 0;
      var allKept = rolled && dice.every(function (d, i) { return d && kept[i]; });
      var rollFx = (ui._roll && ui._roll.n === view.seq) ? ui._roll : null;
      ui._roll = null;
      var myP = me !== null && me !== undefined ? players[me] : null;

      var wrap = el('div', 'yd-wrap tt-root tt-yd');
      board.appendChild(wrap);

      /* ---- 상단 슬림 정보 ---- */
      var top = el('div', 'tt-top');
      var turnChip = el('div', 'ip-chip ip-chip-pot');
      var turnP = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      turnChip.appendChild(el('span', '', '차례'));
      turnChip.appendChild(el('b', '', myTurn ? '나' : (turnP ? turnP.name : '-')));
      top.appendChild(turnChip);
      if (myP) {
        var myChip = el('div', 'ip-chip');
        myChip.appendChild(el('span', '', '내 점수'));
        myChip.appendChild(el('b', '', String(myP.total)));
        myChip.appendChild(el('span', '', '점'));
        top.appendChild(myChip);
      }
      var rollChip = el('div', 'ip-chip');
      rollChip.appendChild(el('span', '', '남은 굴림'));
      rollChip.appendChild(el('b', '', String(view.phase === 'playing' ? rollsLeft : 0)));
      rollChip.appendChild(el('span', '', '회'));
      top.appendChild(rollChip);
      wrap.appendChild(top);

      /* ---- 1인칭 3D 토이 테이블 ---- */
      var stg = NB.toy.stage(el, n, 'yd-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);

      /* ---- 상대 좌석: 토이 아바타 + 점수 칩 + 말풍선 ---- */
      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posList = NB.toy.seatPositions(opps.length);
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var bub = NB.toy.actOf(ui, seat, roundKey);
        var seatEl = NB.toy.oppSeat(el, {
          seat: seat, pos: posList[k] || 'center', p: p, uid: 'yd',
          isTurn: p.isTurn && view.phase === 'playing',
          sub: p.total + '점',
          bubbleAct: bub, bubbleKey: 'ydb' + seat,
        });
        scene.appendChild(seatEl);
      });

      /* ---- 가운데: 3D 주사위 트레이 ---- */
      var tray = el('div', 'yd-tray' + (myTurn ? ' mine' : ''));
      var trayLabel = el('div', 'yd-tray-lbl');
      trayLabel.textContent = myTurn ? (rolled ? (rollsLeft > 0 ? '주사위를 탭해 킵 · 다시 굴리기' : '점수표에서 칸을 골라 확정!') : '아래 굴리기 버튼을 눌러 시작!')
        : ((turnP ? turnP.name + (turnP.bot ? ' AI' : '') : '') + ' 주사위');
      tray.appendChild(trayLabel);
      var diceRow = el('div', 'yd-dice');
      for (var i = 0; i < 5; i++) {
        var val = dice[i];
        var isRolling = !!(rollFx && rollFx.rolled.indexOf(i) >= 0);
        var box = dieNode(el, val, !!kept[i], isRolling, i);
        if (!myTurn || !rolled) {
          box.disabled = true;
        } else if (rollsLeft > 0) {
          box.classList.add('togglable');
          box.setAttribute('aria-label', (val || '?') + ' 주사위 — 탭해 킵/해제');
        } else {
          box.classList.add('locked');
        }
        NB.press(box, (function (idx, v) {
          return function () {
            if (view.phase !== 'playing') return;
            if (!myTurn) { ctx.toast('내 차례가 아니에요', 'bad'); return; }
            if (!rolled) { ctx.toast('먼저 주사위를 굴려 주세요', 'bad'); return; }
            if (rollsLeft <= 0) { ctx.toast('점수표에서 칸을 골라 점수를 확정하세요', 'bad'); return; }
            ctx.sfx('tap');
            ctx.send({ type: 'keep', i: idx });
          };
        })(i, val));
        diceRow.appendChild(box);
      }
      tray.appendChild(diceRow);
      scene.appendChild(tray);

      /* ---- 내 자리 (아래): 말풍선 + 이름표 ---- */
      if (myP) {
        var myBub = NB.toy.actOf(ui, me, roundKey);
        var meSeat = el('div', 'tt-seat tt-me yd-me' + (myTurn ? ' turn' : ''));
        if (myBub) meSeat.appendChild(NB.toy.bubbleFor(el, myBub, 'ydbm'));
        meSeat.appendChild(NB.toy.plate(el, myP, me, { isMe: true, sub: myP.total + '점' }));
        scene.appendChild(meSeat);
      }

      /* ---- 안내 한 줄 ---- */
      var hint = el('div', 'yd-hint');
      if (view.phase === 'playing') {
        if (myTurn) {
          if (!rolled) hint.textContent = '주사위 5개를 굴려 시작! 최대 ' + (view.rollsMax || 3) + '번까지 굴릴 수 있어요';
          else if (rollsLeft > 0) hint.textContent = '남은 굴림 ' + rollsLeft + '회 · 주사위를 탭해 킵(잠금) 후 다시 굴리기';
          else hint.textContent = '굴림 완료! 미리보기 점수표에서 칸을 탭해 확정!';
        } else {
          hint.textContent = turnP ? (turnP.name + (turnP.bot ? ' AI' : '') + ' 차례를 기다리는 중…') : '';
        }
      } else {
        hint.textContent = '게임 종료';
      }
      wrap.appendChild(hint);

      /* ---- 미니 8칸 점수표 ---- */
      var sheet = el('div', 'yd-sheet');
      var myScores = view.myScores || {};
      var preview = view.preview || null;
      (view.cats || []).forEach(function (cat) {
        var id = cat.id;
        var used = myScores[id] !== null && myScores[id] !== undefined;
        var pv = (preview && Object.prototype.hasOwnProperty.call(preview, id)) ? preview[id] : null;
        var canPick = myTurn && rolled && !used && view.phase === 'playing';
        var best = canPick && view.bestCat === id;
        var cell = el(canPick ? 'button' : 'div', 'yd-cat' + (used ? ' used' : '') + (canPick ? ' pick' : '') + (best ? ' best' : ''));
        if (canPick) cell.type = 'button';
        cell.appendChild(el('span', 'yc-label', cat.label));
        var valTxt = used ? String(myScores[id]) : (pv !== null ? String(pv) : '–');
        cell.appendChild(el('span', 'yc-val', valTxt + (used ? '점' : (pv !== null ? '점' : ''))));
        if (best) cell.appendChild(el('span', 'yc-best', '추천'));
        if (canPick) {
          NB.press(cell, (function (cid) {
            return function () {
              if (ui._lockAt && (Date.now() - ui._lockAt) < 450) return;
              ui._lockAt = Date.now();
              ctx.sfx('tap');
              ctx.send({ type: 'score', cat: cid });
            };
          })(id));
        }
        sheet.appendChild(cell);
      });
      wrap.appendChild(sheet);

      /* ---- 컨트롤 ---- */
      if (view.phase !== 'playing') return;
      if (myTurn) {
        var rollBtn = NB.btn.make(rollsLeft > 0 ? ('주사위 굴리기 · 남은 ' + rollsLeft + '회') : '굴림 완료 — 점수표에서 칸 선택', 'btn primary big block', {
          disabled: rollsLeft <= 0 || allKept,
          onClick: function () {
            if (rollBtn.disabled) return;
            rollBtn.disabled = true;
            ctx.sfx('tap');
            ctx.send({ type: 'roll' });
          },
        });
        controls.appendChild(rollBtn);
        if (allKept && rollsLeft > 0) {
          var nK = el('div', 'pill-note');
          nK.textContent = '모든 주사위를 킵했어요 — 하나를 풀거나 점수표에서 칸을 고르세요';
          controls.appendChild(nK);
        }
      } else {
        var note = el('div', 'pill-note');
        note.textContent = turnP ? (turnP.name + (turnP.bot ? ' AI' : '') + ' 차례를 기다리는 중…') : '';
        controls.appendChild(note);
      }
    },
  };
})();
