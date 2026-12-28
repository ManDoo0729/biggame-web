/* 미니멀 테이블 — OX 퀴즈 · 동시 O/X 버저와 속도 보너스 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});

  GAMES.ox_quiz = {
    init: function (ui) {
      ui._lockAt = 0;
      ui._lastRound = -1;
      ui._lastClosed = false;
    },

    stripExtra: function (st, p) {
      return (p.score !== undefined ? p.score : 0) + '점';
    },

    fx: function (f) {
      /* 사운드·연출은 room.js handleFx(q_reveal/answer)에서 한 번만 처리 */
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var closed = !!view.closed;
      var reveal = view.reveal || null;
      var myDone = !!view.myDone;
      var myAnswer = view.myAnswer;
      var playing = view.phase === 'playing';
      var canAnswer = playing && !closed && !myDone;

      var wrap = el('div', 'ox-wrap');
      board.appendChild(wrap);

      /* ---- 진행 바 + 점수 ---- */
      var top = el('div', 'ox-top');
      var prog = el('div', 'ox-prog');
      prog.appendChild(el('b', '', 'Q' + (view.qNo || 1)));
      prog.appendChild(el('span', '', '/' + (view.total || 10)));
      top.appendChild(prog);
      var dots = el('div', 'ox-dots');
      var totalQ = view.total || 10;
      for (var qi = 0; qi < totalQ; qi++) {
        dots.appendChild(el('i', 'ox-dot' + (qi < (view.qNo || 1) - 1 ? ' done' : '') + (qi === (view.qNo || 1) - 1 ? ' now' : '')));
      }
      top.appendChild(dots);
      wrap.appendChild(top);

      var scores = el('div', 'ox-scores');
      players.forEach(function (p, i) {
        var ch = el('div', 'ox-scorechip' + (i === me ? ' me' : '') + (p.bot ? ' bot' : '') +
          (closed && p.correct ? ' correct' : '') + (closed && p.answered && !p.correct ? ' wrong' : ''));
        var av = (NB.avatar && NB.avatar.playerChip) ? NB.avatar.playerChip(p, i) : el('span', 'pavatar', (p.name || '?').slice(0, 1));
        if (!(NB.avatar && NB.avatar.ofSeat && NB.avatar.ofSeat(i))) av.style.background = p.bot ? 'linear-gradient(140deg,#7C3AED,#4C1D95)' : NB.PLAYER_GRADS[i % 4];
        ch.appendChild(av);
        var nm = el('span', 'ox-sname', (p.name || '?') + (i === me ? ' (나)' : ''));
        ch.appendChild(nm);
        if (!closed && p.answered) ch.appendChild(el('span', 'ox-waitdot', '답함'));
        if (closed && p.answered) ch.appendChild(el('span', 'ox-mark', p.correct ? '✓' : '✗'));
        if (p.streak >= 2) ch.appendChild(el('span', 'ox-streak', '🔥' + p.streak));
        ch.appendChild(el('b', 'ox-sscore', String(p.score || 0)));
        scores.appendChild(ch);
      });
      wrap.appendChild(scores);

      /* ---- 문제 카드 ---- */
      var qCard = el('div', 'ox-qcard' + (closed ? ' closed' : '') + (reveal && reveal.answer ? ' ans-o' : (reveal ? ' ans-x' : '')));
      var cat = el('span', 'ox-cat', (view.q && view.q.cat) || '상식');
      qCard.appendChild(cat);
      qCard.appendChild(el('p', 'ox-qtext', (view.q && view.q.text) || ''));
      wrap.appendChild(qCard);

      /* ---- O / X 패드 ---- */
      var padRow = el('div', 'ox-pads');
      function pad(side) {
        var isO = side === 'O';
        var val = isO;
        var chosen = myDone && myAnswer === val;
        var cls = 'ox-pad ' + (isO ? 'o' : 'x') + (chosen ? ' chosen' : '') + (myDone && !chosen ? ' unchosen' : '');
        if (closed && reveal) {
          if (reveal.answer === val) cls += ' answer';
          else if (chosen) cls += ' wrongpick';
        }
        var b = el('button', cls);
        b.type = 'button';
        b.appendChild(el('span', 'ox-pad-letter', side));
        if (closed && reveal && reveal.answer === val) b.appendChild(el('span', 'ox-pad-ans', '정답!'));
        if (chosen) b.appendChild(el('span', 'ox-pad-ans', closed ? (reveal && reveal.answer === val ? '내 선택 ✓' : '내 선택') : '선택함 ✓'));
        b.disabled = !canAnswer;
        NB.press(b, function () {
          if (!canAnswer || b.disabled) return;
          if (ui._lockAt && Date.now() - ui._lockAt < 300) return;
          ui._lockAt = Date.now();
          var all = padRow.querySelectorAll ? padRow.querySelectorAll('button') : [];
          for (var i = 0; i < all.length; i++) all[i].disabled = true;
          ctx.sfx('tap');
          ctx.send({ type: 'answer', value: val });
        });
        return b;
      }
      padRow.appendChild(pad('O'));
      padRow.appendChild(pad('X'));
      wrap.appendChild(padRow);

      /* ---- 상태 안내 / 정답 해설 ---- */
      if (closed && reveal) {
        var res = el('div', 'ox-reveal' + (reveal.answer ? ' o' : ' x'));
        var head = el('div', 'ox-reveal-head');
        head.appendChild(el('span', 'ox-reveal-badge', reveal.answer ? 'O' : 'X'));
        head.appendChild(el('b', '', '정답은 ' + (reveal.answer ? 'O' : 'X') + '!'));
        var myP = reveal.per && me !== null && me !== undefined ? reveal.per[me] : null;
        if (myP) {
          var perTxt = !myP.answered ? '답하지 않음' : (myP.correct ? ('정답! +' + myP.pts + '점') : '아쉽게 오답');
          head.appendChild(el('span', 'ox-reveal-mine' + (myP.correct ? ' good' : ' bad'), perTxt));
        }
        res.appendChild(head);
        res.appendChild(el('p', 'ox-tip', reveal.tip || ''));
        wrap.appendChild(res);
      } else if (myDone) {
        var wait = el('div', 'ox-waitbanner');
        wait.textContent = '제출 완료! 다른 사람을 기다리는 중…';
        wrap.appendChild(wait);
      } else if (canAnswer) {
        wrap.appendChild(el('div', 'ox-hintline', '맞으면 O · 틀리면 X — 빠를수록 점수가 높아요!'));
      }
      wrap.appendChild(el('div', 'ox-padnote', '동시 진행 · 한 문제에 한 번만 답할 수 있어요'));

      /* 라운드 전환 애니메이션용 상태 */
      if (ui._lastRound !== view.qNo) {
        ui._lastRound = view.qNo;
        ui._lockAt = 0;
      }

      if (!playing) return;
      if (closed) {
        var n0 = el('div', 'pill-note');
        n0.textContent = '다음 문제 준비 중…';
        controls.appendChild(n0);
      } else if (!myDone) {
        var n1 = el('div', 'pill-note hot');
        n1.textContent = 'O 또는 X를 눌러 답하세요!';
        controls.appendChild(n1);
      } else {
        var n2 = el('div', 'pill-note');
        n2.textContent = '답을 제출했어요 — 결과를 기다리는 중…';
        controls.appendChild(n2);
      }
    },
  };
})();
