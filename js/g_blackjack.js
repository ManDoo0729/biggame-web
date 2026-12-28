/* 미니멀 테이블 — 블랙잭 (Blackjack) · 1인칭 3D 토이 테이블
   - 맞은편 가운데에 슬레이트 블루 딜러 토이 캐릭터(· D 뱃지), 좌우에 다른 플레이어 토이 좌석,
     테이블 위에 각자의 카드와 덱 칩, 아래에 내 카드 + 히트/스탠드/더블다운.
   - 히트 · 스탠드 · 더블다운 · 버스트 · 블랙잭을 아바타 말풍선으로 선명하게 보여 준다. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };

  function cardText(c) { return c ? (SUIT_SYM[c.charAt(0)] || '') + c.slice(1) : '?'; }

  function cardNode(el, card, hidden, extra) {
    if (hidden || !card) {
      var b = el('div', 'bj-card back' + (extra ? ' ' + extra : ''));
      b.appendChild(el('span', 'bj-back-mark'));
      return b;
    }
    var suit = card.charAt(0);
    var rank = card.slice(1);
    var red = suit === 'H' || suit === 'D';
    var n = el('div', 'bj-card ' + (red ? 'red' : 'black') + (extra ? ' ' + extra : ''));
    n.appendChild(el('span', 'bj-rank', rank));
    n.appendChild(el('span', 'bj-suit', SUIT_SYM[suit] || ''));
    return n;
  }

  function statusTag(p) {
    if (!p) return null;
    if (p.outcome) {
      var cls = p.outcome.indexOf('승리') >= 0 ? 'good' : (p.outcome.indexOf('무승부') >= 0 ? 'turn' : 'fold');
      return { text: p.outcome, cls: cls };
    }
    if (p.status === 'bust') return { text: '버스트', cls: 'fold' };
    if (p.status === 'blackjack') return { text: '블랙잭!', cls: 'allin' };
    if (p.status === 'stand') return { text: '스탠드', cls: 'check' };
    if (p.isTurn) return { text: '차례', cls: 'turn' };
    return null;
  }

  GAMES.blackjack = {
    usesToyTable: true,

    init: function (ui) { ui._just = null; ui._lockAt = 0; ui._ttActs = {}; },

    stripExtra: function (st, p) {
      var s = p.total + '점';
      if (p.status === 'bust') s += ' · 버스트';
      else if (p.status === 'blackjack') s += ' · 블랙잭';
      else if (p.status === 'stand') s += ' · 스탠드';
      return s;
    },

    fx: function (f, st) {
      var ui = NB.ui;
      if (!ui) return;
      var key = 'r' + ((st && st.round) || 1);
      if (f.k === 'draw') {
        ui._just = { seat: f.seat, card: f.card, n: f.n };
        if (f.seat === -1) NB.toy.say(ui, -1, key, '딜러 +' + cardText(f.card), 'say');
        else if (f.seat !== undefined && f.seat !== null) NB.toy.say(ui, f.seat, key, '카드 +' + cardText(f.card), 'play');
      } else if (f.k === 'place' && f.seat !== undefined && f.seat !== null) {
        NB.toy.say(ui, f.seat, key, '스탠드!', 'check');
      } else if (f.k === 'bust' && f.seat !== undefined && f.seat !== null && f.seat >= 0) {
        NB.toy.say(ui, f.seat, key, '버스트!', 'fold');
      }
    },

    actLabel: function (f) {
      if (f.k === 'draw') return f.seat === -1 ? ('딜러 +' + cardText(f.card)) : ('카드 +' + cardText(f.card));
      if (f.k === 'place') return '스탠드!';
      if (f.k === 'bust') return '버스트!';
      return null;
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var just = (ui._just && ui._just.n === view.seq) ? ui._just : null;
      ui._just = null;
      var players = view.players || [];
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);
      var myP = me !== null && me !== undefined ? players[me] : null;

      var wrap = el('div', 'bj-wrap tt-root tt-bj');
      board.appendChild(wrap);

      /* ---- 상단 슬림 정보 ---- */
      var top = el('div', 'tt-top');
      var dChip = el('div', 'ip-chip');
      dChip.appendChild(el('span', '', '딜러'));
      dChip.appendChild(el('b', '', view.dealerRevealed ? String(view.dealerTotal) : (view.dealerTotal + ' + ?')));
      top.appendChild(dChip);
      if (myP) {
        var mChip = el('div', 'ip-chip ip-chip-pot');
        mChip.appendChild(el('span', '', '내 합'));
        mChip.appendChild(el('b', '', String(myP.total)));
        top.appendChild(mChip);
      }
      var deckChip = el('div', 'ip-chip');
      deckChip.appendChild(el('span', '', '덱'));
      deckChip.appendChild(el('b', '', String(view.deckCount === undefined ? '-' : view.deckCount)));
      deckChip.appendChild(el('span', '', '장'));
      top.appendChild(deckChip);
      wrap.appendChild(top);

      /* ---- 1인칭 3D 토이 테이블 ---- */
      var stg = NB.toy.stage(el, n, 'bj-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);

      /* ---- 딜러 (맞은편 가운데) ---- */
      var dTag = null;
      if (view.dealerRevealed && view.phase === 'over') {
        dTag = { text: view.dealerTotal > 21 ? '딜러 버스트!' : (view.dealerTotal === 21 ? '딜러 블랙잭!' : '딜러 스탠드'), cls: view.dealerTotal > 21 ? 'good' : 'turn' };
      }
      var dBub = NB.toy.actOf(ui, -1, roundKey);
      var dealerSeat = NB.toy.oppSeat(el, {
        seat: -1, toy: NB.toy.DEALER_TOY, pos: 'center', uid: 'bj',
        p: { name: '딜러' }, isDealer: true,
        isTurn: view.step === 'dealer' && view.phase === 'playing',
        sub: view.dealerRevealed ? ('합 ' + view.dealerTotal) : (view.dealerTotal + ' + ?'),
        tag: dTag ? dTag.text : null, tagCls: dTag ? dTag.cls : '',
        bubbleAct: dBub, bubbleKey: 'bjb-1',
        cls: 'tt-dealer',
      });
      var drow = el('div', 'bj-drow');
      (view.dealer || []).forEach(function (dc, idx) {
        var extra = '';
        if (just && just.seat === -1 && idx === (view.dealer.length - 1)) extra = 'deal';
        drow.appendChild(cardNode(el, dc.card, dc.hidden, extra));
      });
      dealerSeat.appendChild(drow);
      scene.appendChild(dealerSeat);

      /* ---- 다른 플레이어들 (좌 · 우 · 아래왼쪽) ---- */
      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posMap = opps.length <= 1 ? ['left'] : (opps.length === 2 ? ['left', 'right'] : ['left', 'right', 'lowleft']);
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var bub = NB.toy.actOf(ui, seat, roundKey);
        var tg = statusTag(p);
        var seatEl = NB.toy.oppSeat(el, {
          seat: seat, pos: posMap[k] || 'left', p: p, uid: 'bj',
          isTurn: p.isTurn && view.phase === 'playing',
          dim: p.status === 'bust',
          sub: '합 ' + p.total + (p.doubled ? ' · 더블 ×' : ''),
          tag: tg ? tg.text : null, tagCls: tg ? tg.cls : '',
          bubbleAct: bub, bubbleKey: 'bjb' + seat,
          cls: p.status === 'bust' ? 'is-bust' : (p.status === 'blackjack' ? 'is-natural' : ''),
        });
        var row = el('div', 'bj-drow');
        (p.cards || []).forEach(function (c, idx) {
          var extra = '';
          if (just && just.seat === seat && idx === (p.cards.length - 1)) extra = 'deal';
          row.appendChild(cardNode(el, c, false, extra));
        });
        seatEl.appendChild(row);
        scene.appendChild(seatEl);
      });

      /* ---- 테이블 중앙: 덱 칩 스택 ---- */
      var center = el('div', 'bj-center');
      center.appendChild(NB.toy.pot(el, view.deckCount || 0, '덱'));
      scene.appendChild(center);

      /* ---- 내 자리 (아래): 카드 + 말풍선 + 이름표 ---- */
      if (myP) {
        var myBub = NB.toy.actOf(ui, me, roundKey);
        var meSeat = el('div', 'tt-seat tt-me bj-me' + (myP.isTurn ? ' turn' : '') + (myP.status === 'bust' ? ' folded' : ''));
        if (myBub) meSeat.appendChild(NB.toy.bubbleFor(el, myBub, 'bjbm'));
        var mrow = el('div', 'bj-drow bj-myrow');
        (myP.cards || []).forEach(function (c, idx) {
          var extra = '';
          if (just && just.seat === me && idx === (myP.cards.length - 1)) extra = 'deal';
          mrow.appendChild(cardNode(el, c, false, extra));
        });
        if (myP.doubled) mrow.appendChild(el('span', 'bj-double-tag', '더블 ×'));
        meSeat.appendChild(mrow);
        var mtg = statusTag(myP);
        meSeat.appendChild(NB.toy.plate(el, myP, me, {
          isMe: true, sub: '합 ' + myP.total + (myP.doubled ? ' · 더블 ×' : ''),
          tag: mtg ? mtg.text : null, tagCls: mtg ? mtg.cls : '',
        }));
        scene.appendChild(meSeat);
      }

      /* ---- 결과 안내 한 줄 ---- */
      if (view.dealerRevealed && view.phase === 'over') {
        wrap.appendChild(el('div', 'bj-dealer-note', '딜러 ' + view.dealerTotal + (view.dealerTotal > 21 ? ' — 버스트!' : (view.dealerTotal === 21 ? ' — 블랙잭!' : ' — 스탠드'))));
      }

      /* ---- 컨트롤: 히트 · 스탠드 · 더블다운 ---- */
      if (view.phase !== 'playing') return;
      if (view.canHit) {
        var btns = el('div', 'bj-btns');
        var hit = NB.btn.make('히트', 'btn primary');
        var stand = NB.btn.make('스탠드', 'btn ghost');
        var noDouble = !!(view.settings && view.settings.double === false);
        var dbl = NB.btn.make(noDouble ? '더블 끔' : '더블다운', 'btn amber', { disabled: !view.canDouble || noDouble });
        function sendOnce(type) {
          if (ui._lockAt && (Date.now() - ui._lockAt) < 350) return;
          ui._lockAt = Date.now();
          hit.disabled = true; stand.disabled = true; dbl.disabled = true;
          ctx.sfx('tap');
          ctx.send({ type: type });
        }
        NB.press(hit, function () { if (hit.disabled) return; sendOnce('hit'); });
        NB.press(stand, function () { if (stand.disabled) return; sendOnce('stand'); });
        NB.press(dbl, function () { if (dbl.disabled) return; sendOnce('double'); });
        btns.appendChild(hit);
        btns.appendChild(stand);
        btns.appendChild(dbl);
        controls.appendChild(btns);
      } else {
        var tp = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
        var note = el('div', 'pill-note');
        note.textContent = view.step === 'dealer' ? '딜러가 카드를 공개하는 중…' : (tp ? tp.name + (tp.bot ? ' AI' : '') + ' 차례를 기다리는 중…' : '다음 차례를 기다리는 중…');
        controls.appendChild(note);
      }
    },
  };
})();
