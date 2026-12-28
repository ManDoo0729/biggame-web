/* 미니멀 테이블 — 반응속도 대결 (Reaction) · 서버 신호 시각에 맞춰 로컬에서 즉시 초록불 전환 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});

  function estNow() {
    return NB.estServerNow ? NB.estServerNow() : Date.now() / 1000;
  }

  GAMES.reaction = {
    init: function (ui) {
      ui._rxRound = -1;
      ui._rxPhase = 'wait';
      ui._rxTimer = 0;
      ui._rxPad = null;
      ui._rxLockAt = 0;
    },

    stripExtra: function (st, p) {
      return (p.points !== undefined ? p.points : 0) + '점';
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'go') {
        try { NB.haptic(35); } catch (e) {}
      } else if (f.k === 'foul' && f.seat === NB.mySeat) {
        try { NB.haptic([40, 40, 40]); } catch (e2) {}
      }
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var mode = view.mode || 'wait';
      var roundNo = view.roundNo || 1;

      /* 라운드가 바뀌면 로컬 상태 초기화 */
      if (ui._rxRound !== roundNo) {
        ui._rxRound = roundNo;
        ui._rxPhase = mode === 'go' ? 'go' : (mode === 'result' ? 'result' : 'wait');
        if (ui._rxTimer) { clearTimeout(ui._rxTimer); ui._rxTimer = 0; }
      }
      if (mode === 'go' && ui._rxPhase === 'wait') ui._rxPhase = 'go';
      if (mode === 'result') ui._rxPhase = 'result';

      var wrap = el('div', 'rx-wrap');
      board.appendChild(wrap);

      /* ---- 상단: 라운드 진행 + 점수 ---- */
      var top = el('div', 'rx-top');
      var rchip = el('div', 'rx-roundchip');
      rchip.appendChild(el('b', '', '라운드 ' + roundNo));
      rchip.appendChild(el('span', '', '/' + (view.rounds || 5)));
      top.appendChild(rchip);
      var dots = el('div', 'rx-dots');
      for (var i = 0; i < (view.rounds || 5); i++) {
        dots.appendChild(el('i', 'rx-dot' + (i < roundNo - 1 ? ' done' : '') + (i === roundNo - 1 ? ' now' : '')));
      }
      top.appendChild(dots);
      wrap.appendChild(top);

      var scores = el('div', 'rx-scores');
      players.forEach(function (p, i) {
        var ch = el('div', 'rx-scorechip' + (i === me ? ' me' : '') + (p.bot ? ' bot' : '') + (p.foul ? ' foul' : ''));
        var av = (NB.avatar && NB.avatar.playerChip) ? NB.avatar.playerChip(p, i) : el('span', 'pavatar', (p.name || '?').slice(0, 1));
        if (!(NB.avatar && NB.avatar.ofSeat && NB.avatar.ofSeat(i))) av.style.background = p.bot ? 'linear-gradient(140deg,#7C3AED,#4C1D95)' : NB.PLAYER_GRADS[i % 4];
        ch.appendChild(av);
        var txt = el('div', 'rx-sinfo');
        txt.appendChild(el('span', 'rx-sname', (p.name || '?') + (i === me ? ' (나)' : '')));
        txt.appendChild(el('span', 'rx-sbest', p.bestMs !== null && p.bestMs !== undefined ? ('최고 ' + p.bestMs + 'ms') : '기록 없음'));
        ch.appendChild(txt);
        ch.appendChild(el('b', 'rx-sscore', String(p.points || 0)));
        scores.appendChild(ch);
      });
      wrap.appendChild(scores);

      /* ---- 반응 패드 ---- */
      var phase = ui._rxPhase;
      var myDone = !!view.myDone;
      var myFoul = !!view.myFoul;
      if (mode === 'result') phase = 'result';
      else if (myDone) phase = myFoul ? 'foul' : 'tapped';
      var padCls = 'rx-pad ' + (phase === 'go' ? 'go' : (phase === 'result' ? 'result' : (phase === 'tapped' ? 'tapped' : (phase === 'foul' ? 'foul' : 'wait'))));
      var pad = el('button', padCls);
      pad.type = 'button';
      pad.setAttribute('aria-live', 'polite');
      var mainTxt = '기다리세요…';
      var subTxt = '빨간불 — 아직이에요. 초록불이 되면 바로 탭!';
      if (phase === 'go') { mainTxt = '지금 탭!'; subTxt = '초록불! 최대한 빨리!'; }
      else if (phase === 'tapped') { mainTxt = '탭!'; subTxt = '기록하는 중…'; }
      else if (phase === 'foul') { mainTxt = '파울!'; subTxt = '신호 전에 눌렀어요 — 이번 라운드 0점'; }
      else if (phase === 'result') { mainTxt = '결과'; subTxt = '다음 라운드 준비 중…'; }
      if (mode !== 'result' && phase !== 'result') {
        pad.appendChild(el('span', 'rx-pad-main', mainTxt));
        pad.appendChild(el('span', 'rx-pad-sub', subTxt));
      } else {
        pad.appendChild(el('span', 'rx-pad-main', '라운드 ' + roundNo + ' 결과'));
        pad.appendChild(el('span', 'rx-pad-sub', '결과를 확인하세요'));
      }
      if (myDone || mode === 'result') pad.disabled = true;
      NB.press(pad, function () {
        rxTap(ui, ctx, view, pad);
      });
      wrap.appendChild(pad);
      ui._rxPad = pad;
      ui._rxView = view;
      ui._rxCtx = ctx;

      /* ---- 결과 리스트 ---- */
      if (mode === 'result') {
        var last = (view.history && view.history.length) ? view.history[view.history.length - 1] : null;
        var list = el('div', 'rx-results');
        if (last) {
          var order = [];
          players.forEach(function (p, i) {
            order.push({ i: i, name: p.name, ms: last.times ? last.times[i] : null, foul: last.fouls ? last.fouls[i] : false, pts: last.pts ? last.pts[i] : 0, bot: p.bot });
          });
          order.sort(function (a, b) {
            if (a.ms === null && b.ms === null) return a.pts - b.pts;
            if (a.ms === null) return 1;
            if (b.ms === null) return -1;
            return a.ms - b.ms;
          });
          order.forEach(function (o, idx) {
            var row = el('div', 'rx-rrow' + (o.i === me ? ' me' : '') + (idx === 0 && o.ms !== null ? ' first' : ''));
            row.appendChild(el('span', 'rx-rpos', String(idx + 1)));
            row.appendChild(el('span', 'rx-rname', o.name + (o.i === me ? ' (나)' : '') + (o.bot ? ' AI' : '')));
            var valTxt = o.foul ? '파울' : (o.ms === null ? '실격' : (o.ms + 'ms'));
            row.appendChild(el('span', 'rx-rms' + (o.foul ? ' foul' : (o.ms === null ? ' none' : '')) , valTxt));
            row.appendChild(el('b', 'rx-rpts', '+' + o.pts));
            list.appendChild(row);
          });
        }
        wrap.appendChild(list);
      } else {
        var tip = el('div', 'rx-tipline');
        tip.textContent = (view.falseStart === false)
          ? '신호 전에 눌러도 파울 없음 · 초록불이 되면 바로 탭하세요'
          : '신호 전에 누르면 거짓 출발 파울! 침착하게 기다리세요';
        wrap.appendChild(tip);
      }

      /* ---- 로컬 신호 전환 타이머 (폴링을 기다리지 않고 초록불을 정확히 맞춘다) ---- */
      if (ui._rxTimer) { clearTimeout(ui._rxTimer); ui._rxTimer = 0; }
      if (mode !== 'result' && ui._rxPhase === 'wait' && view.signalAt) {
        var remain = (view.signalAt - estNow()) * 1000;
        if (remain <= 0) {
          rxGo(ui);
        } else {
          ui._rxTimer = setTimeout(function () {
            ui._rxTimer = 0;
            rxGo(ui);
          }, Math.max(10, remain));
        }
      }
      if (phase === 'go' && !ui._rxGoNotified) {
        /* 폴링으로 이미 go 상태를 받은 경우 */
        ui._rxGoNotified = true;
        try { NB.sfx.play('go'); } catch (e3) {}
        try { NB.haptic(35); } catch (e4) {}
      }
      if (mode !== 'go') ui._rxGoNotified = false;

      /* ---- 하단 안내 ---- */
      if (view.phase !== 'playing') return;
      if (mode === 'result') {
        var n0 = el('div', 'pill-note');
        n0.textContent = '다음 라운드 준비 중… (' + roundNo + '/' + (view.rounds || 5) + ')';
        controls.appendChild(n0);
      } else if (phase === 'wait') {
        var n1 = el('div', 'pill-note');
        n1.textContent = '아직 빨간불 — 초록불이 되면 패드를 탭하세요!';
        controls.appendChild(n1);
      } else if (phase === 'go') {
        var n2 = el('div', 'pill-note hot');
        n2.textContent = '지금! 패드를 탭하세요!';
        controls.appendChild(n2);
      } else if (phase === 'foul') {
        var n3 = el('div', 'pill-note bad');
        n3.textContent = '거짓 출발 파울 — 다음 라운드에 만회하세요';
        controls.appendChild(n3);
      } else {
        var n4 = el('div', 'pill-note');
        n4.textContent = '탭 완료! 기록을 기다리는 중…';
        controls.appendChild(n4);
      }

      function rxTap(ui2, ctx2, view2, padEl) {
        if (ui2._rxPad !== padEl) return;
        if (view2.mode === 'result') return;
        if (view2.myDone) return;
        if (ui2._rxPhase === 'result' || ui2._rxPhase === 'tapped' || ui2._rxPhase === 'foul') return;
        if (ui2._rxLockAt && Date.now() - ui2._rxLockAt < 180) return;
        ui2._rxLockAt = Date.now();
        if (ui2._rxPhase === 'wait') {
          if (view2.falseStart === false) {
            /* 파울 없음 설정: 신호 전 탭은 조용히 무시하고 기다리게 한다 (서버 거절 토스트 방지) */
            if (padEl.classList) {
              padEl.classList.remove('nudge');
              void padEl.offsetWidth;
              padEl.classList.add('nudge');
            }
            ctx2.toast('아직 신호 전! 초록불이 되면 탭하세요', '', 1100);
            return;
          }
          ui2._rxPhase = 'foul';
          ui2._rxFoulSent = true;
          ctx2.send({ type: 'tap' });
          return;
        }
        ui2._rxPhase = 'tapped';
        ctx2.sfx('tap');
        ctx2.send({ type: 'tap' });
      }

      function rxGo(ui2) {
        if (ui2._rxPhase !== 'wait') return;
        ui2._rxPhase = 'go';
        ui2._rxGoNotified = true;
        try { NB.sfx.play('go'); } catch (e) {}
        try { NB.haptic(35); } catch (e2) {}
        var p = ui2._rxPad;
        if (p && p.classList && ui2._rxView && ui2._rxView.mode !== 'result') {
          p.classList.remove('wait', 'foul', 'tapped', 'result');
          p.classList.add('go');
          var mainEl = p.querySelector ? p.querySelector('.rx-pad-main') : null;
          var subEl = p.querySelector ? p.querySelector('.rx-pad-sub') : null;
          if (mainEl) mainEl.textContent = '지금 탭!';
          if (subEl) subEl.textContent = '초록불! 최대한 빨리!';
          var note = NB.currentControls && NB.currentControls.querySelector ? NB.currentControls.querySelector('.pill-note') : null;
          if (note) { note.className = 'pill-note hot'; note.textContent = '지금! 패드를 탭하세요!'; }
        }
      }
      ui._rxGo = function () { rxGo(ui); };
      ui._rxTapFn = function () { rxTap(ui, ctx, view, pad); };
    },
  };
})();
