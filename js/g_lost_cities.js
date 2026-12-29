/* 빅게임 — 로스트 시티 (Lost Cities) · v2.2.0 신규 2인 전용 탐험 카드게임
   - 따뜻한 오크 원목 + 매트 크림 보드 + 미니멀 숫자 카드 (5색: 사막·심해·설산·정글·화산)
   - 한 턴 2단계: 카드 1장 내기(내 탐험줄 오름차순 / 공용 버림더미) → 1장 뽑기(덱 / 버림더미, 방금 버린 카드 제외)
   - 내 탐험줄 색별 실시간 점수 배지 · 합법 슬롯만 하이라이트 · 카드 슬라이드 애니메이션
   - ? 룰 한눈에 보기 시트 · 라운드 결과 시트 · 3라운드 합산 / 1판 단판 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  var COLORS = ['yellow', 'blue', 'white', 'green', 'red'];
  var COLOR_KO = ['노랑', '파랑', '흰색', '초록', '빨강'];
  var COLOR_SUB = ['사막', '심해', '설산', '정글', '화산'];
  var WAGER_SLOTS = 3, PER_COLOR = 12;

  function cColor(cid) { return Math.floor(cid / PER_COLOR); }
  function cSlot(cid) { return cid % PER_COLOR; }
  function cWager(cid) { return (cid % PER_COLOR) < WAGER_SLOTS; }
  function cNum(cid) { var s = cid % PER_COLOR; return s < WAGER_SLOTS ? 0 : s - 1; }
  function cardName(cid) {
    var c = cColor(cid);
    return COLOR_KO[c] + (cWager(cid) ? ' 악수 ×2' : (' ' + cNum(cid)));
  }
  function fmtScore(n) { return n > 0 ? ('+' + n) : String(n); }
  function scoreCls(n) { return n > 0 ? 'pos' : (n < 0 ? 'neg' : 'zero'); }

  var SYM = [
    /* 사막 피라미드 */ '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2 L21 20 H3 Z" fill="#FFF6D8" stroke="#7A5510" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 3.2 V20 M7.4 12 H16.6 M5.4 16 H18.6" fill="none" stroke="#9A6B12" stroke-width="1.2"/></svg>',
    /* 심해 파도 */ '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.6 12.6 C5.8 7.4 9 7.4 12 12.6 S18.2 17.8 21.4 12.6" fill="none" stroke="#15467F" stroke-width="2.2" stroke-linecap="round"/><path d="M2.6 17.4 C5.8 12.6 9 12.6 12 17.4 S18.2 22 21.4 17.4" fill="none" stroke="#3F7DD8" stroke-width="1.9" stroke-linecap="round"/></svg>',
    /* 설산 */ '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.4 19 L9 7 L13 13.4 L15.6 9.8 L21.6 19 Z" fill="#FFFFFF" stroke="#5E6B78" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.8 11.2 L9 13.6 L10.6 11.6" fill="none" stroke="#7C8A99" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    /* 정글 잎 */ '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20 C4 10 10 4 20 4 C20 14 14 20 4 20 Z" fill="#E8F5D4" stroke="#1F5F37" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.2 18.8 C9 13.8 13 9.8 18 5.8" fill="none" stroke="#2E8450" stroke-width="1.5" stroke-linecap="round"/></svg>',
    /* 화산 */ '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.4 20 L9 11 L12 14 L15 10 L21.6 20 Z" fill="#FFD9CF" stroke="#7A1F16" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 8.2 C11 6 13 5 12 2.6 M14.6 7.2 C14 5.4 15.6 4.4 15 2.4" fill="none" stroke="#B8322A" stroke-width="1.4" stroke-linecap="round"/></svg>',
  ];
  var HS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.6 11.4 L6.8 7.2 L11 11.4 L8.8 13.6 L7 11.8"/><path d="M21.4 11.4 L17.2 7.2 L13 11.4 L15.2 13.6 L17 11.8"/><path d="M8.8 13.6 L12 16.8 L15.2 13.6"/></svg>';

  /* ---------------- 순수 로직 (테스트에서 직접 호출) ---------------- */
  function canPlayOn(view, seat, color, cid) {
    if (cColor(cid) !== color) return false;
    var exps = (view.expeditions && view.expeditions[seat] && view.expeditions[seat][color]) || [];
    var hasNum = false, last = 0, i;
    for (i = 0; i < exps.length; i++) if (!cWager(exps[i])) { hasNum = true; last = cNum(exps[i]); }
    if (cWager(cid)) return !hasNum;
    return !last || cNum(cid) > last;
  }

  function cardHtml(cid, extraCls) {
    var c = cColor(cid), w = cWager(cid), n = cNum(cid);
    return '<div class="lc-card lc-c-' + COLORS[c] + (w ? ' lc-wager' : '') + (extraCls ? ' ' + extraCls : '') + '" data-cid="' + cid + '" data-color="' + c + '">' +
      '<span class="lc-card-top"><b>' + (w ? '×2' : n) + '</b><i class="lc-card-ico">' + SYM[c] + '</i></span>' +
      (w ? '<span class="lc-card-hs">' + HS_SVG + '</span><b class="lc-card-big lc-big-w">×2</b>'
        : '<b class="lc-card-big">' + n + '</b><span class="lc-card-lbl">' + COLOR_SUB[c] + '</span>') +
      '</div>';
  }

  function tapCard(ui, ctx, view, cid) {
    if (view.phase !== 'playing' || view.stage === 'round_end') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.step !== 'play') {
      try { ctx.toast(T.lost_cities.needDraw, '', 1400); } catch (e0) {}
      return 'needdraw';
    }
    if ((view.myHand || []).indexOf(cid) < 0) return 'nocard';
    ui._lcSel = (ui._lcSel === cid) ? null : cid;
    try { ctx.sfx('tap'); } catch (e1) {}
    ctx.rerender();
    return ui._lcSel === null ? 'cleared' : 'selected';
  }

  function tapColumn(ui, ctx, view, color) {
    if (view.phase !== 'playing' || view.stage !== 'play') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.step !== 'play') {
      try { ctx.toast(T.lost_cities.needDraw, '', 1400); } catch (e0) {}
      return 'needdraw';
    }
    var sel = ui._lcSel;
    if (sel === null || sel === undefined) {
      try { ctx.toast(T.lost_cities.pickFirst, '', 1200); } catch (e1) {}
      return 'nosel';
    }
    if (!canPlayOn(view, view.mySeat, color, sel)) {
      try { ctx.sfx('wrong'); } catch (e2) {}
      try { ctx.toast(T.lost_cities.cantPlayThere, 'bad', 1400); } catch (e3) {}
      return 'illegal';
    }
    ui._lcSel = null;
    try { ctx.sfx('place'); } catch (e4) {}
    ctx.send({ type: 'play', card: sel });
    return 'played';
  }

  function tapDiscard(ui, ctx, view, color) {
    if (view.phase !== 'playing' || view.stage !== 'play') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.step !== 'play') return 'needdraw';
    var sel = ui._lcSel;
    if (sel === null || sel === undefined) {
      try { ctx.toast(T.lost_cities.pickFirst, '', 1200); } catch (e1) {}
      return 'nosel';
    }
    ui._lcSel = null;
    try { ctx.sfx('cardSlide'); } catch (e4) {}
    ctx.send({ type: 'discard', card: sel });
    return 'discarded';
  }

  function tapDeck(ui, ctx, view) {
    if (view.phase !== 'playing' || view.stage !== 'play') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.step !== 'draw') return 'notdraw';
    if (!(view.deckCount > 0)) return 'empty';
    try { ctx.sfx('draw'); } catch (e0) {}
    ctx.send({ type: 'draw_deck' });
    return 'drew_deck';
  }

  function tapDrawDiscard(ui, ctx, view, color) {
    if (view.phase !== 'playing' || view.stage !== 'play') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.step !== 'draw') return 'notdraw';
    if (!(view.drawable && view.drawable[color])) {
      try { ctx.sfx('wrong'); } catch (e0) {}
      return 'blocked';
    }
    try { ctx.sfx('flip'); } catch (e1) {}
    ctx.send({ type: 'draw_discard', color: color });
    return 'drew_discard';
  }

  function tapNextRound(ui, ctx, view) {
    if (view.phase !== 'playing' || view.stage !== 'round_end') return 'nostage';
    try { ctx.sfx('tap'); } catch (e0) {}
    ctx.send({ type: 'next_round' });
    return 'next';
  }

  function openHelp() {
    var L = T.lost_cities;
    NB.openModal(function (card, close) {
      NB.modalHead(card, L.helpTitle, close);
      /* 원목 테마에서도 글자가 또렷하도록 도움말 시트는 불투명 크림 카드로 */
      card.style.background = '#FFFBF2';
      card.style.borderColor = '#E0C89E';
      var body = NB.el('div', 'modal-body lc-help-body');
      body.appendChild(NB.el('p', 'lc-help-lead', L.helpLead));
      var ul = NB.el('ul', 'lc-help-list');
      [L.help1, L.help2, L.help3, L.help4, L.help5, L.help6].forEach(function (x) {
        ul.appendChild(NB.el('li', '', x));
      });
      body.appendChild(ul);
      body.appendChild(NB.el('p', 'lc-help-score', L.helpScore));
      body.appendChild(NB.el('p', 'lc-help-score2', L.helpScore2));
      body.appendChild(NB.el('p', 'lc-help-score3', L.helpScore3));
      card.appendChild(body);
    });
  }
  NB.lostCitiesHelp = openHelp;

  GAMES.lost_cities = {
    init: function (ui) {
      ui._lcSel = null;
      ui._lcPrev = null;
    },

    actLabel: function (f) {
      if (!f) return null;
      if (f.k === 'lc_play') return cardName(f.card) + ' 탐험에 냄';
      if (f.k === 'lc_discard') return cardName(f.card) + ' 버림';
      if (f.k === 'lc_draw_deck') return '뽑기 덱에서 1장 뽑음';
      if (f.k === 'lc_draw_discard') return '버림 더미에서 ' + cardName(f.card) + ' 뽑음';
      if (f.k === 'lc_round_end') return '라운드 종료';
      if (f.k === 'lc_round_start') return '새 라운드 시작';
      return null;
    },

    fx: function (f) {
      if (!f) return;
      try {
        if (f.k === 'lc_round_end' || f.k === 'lc_round_start') NB.sfx.play('round');
      } catch (e) {}
    },

    live: function (st, room) {
      if (!st || st.game !== 'lost_cities' || st.stage !== 'round_end') return;
      var c = document.getElementById('lc-countdown');
      if (!c) return;
      var nowC = NB.estServerNow ? NB.estServerNow() : ((room && room.serverNow) || 0);
      var rem = Math.max(0, Math.ceil((st.roundEndAt || 0) - nowC));
      var txt = String(rem);
      if (c.textContent !== txt) c.textContent = txt;
    },

    overExtra: function (st, res) {
      if (!st || st.phase !== 'over') return null;
      var L = T.lost_cities;
      var hist = st.roundHistory || [];
      if (!hist.length) return null;
      var el = NB.el;
      var box = el('div', 'lc-over-extra');
      box.id = 'lc-over-extra';
      var rows = el('div', 'lc-ov-rows');
      var me = (res && res.you && res.you.seat !== null && res.you.seat !== undefined) ? res.you.seat : (st.mySeat || 0);
      hist.forEach(function (h) {
        var row = el('div', 'lc-ov-row', (L.roundWord || '라운드 ') + h.round + '  ·  ' + (h.scores[me] >= 0 ? '+' : '') + h.scores[me] + ' : ' + (h.scores[1 - me] >= 0 ? '+' : '') + h.scores[1 - me]);
        rows.appendChild(row);
      });
      var tot = el('div', 'lc-ov-total', (L.totalWord || '합계') + '  ' + (st.totals[me] || 0) + ' : ' + (st.totals[1 - me] || 0));
      box.appendChild(el('div', 'lc-ov-title', L.overReviewTitle || '라운드별 점수 (나 : 상대)'));
      box.appendChild(rows);
      box.appendChild(tot);
      return { node: box, secs: 12 };
    },

    _tapCard: tapCard,
    _tapColumn: tapColumn,
    _tapDiscard: tapDiscard,
    _tapDeck: tapDeck,
    _tapDrawDiscard: tapDrawDiscard,
    _tapNextRound: tapNextRound,
    _canPlayOn: canPlayOn,
    _openHelp: openHelp,

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var L = T.lost_cities;
      var ui = ctx.ui || {};
      var me = (view.mySeat !== null && view.mySeat !== undefined) ? view.mySeat : ((ctx.me === null || ctx.me === undefined) ? 0 : ctx.me);
      var opp = 1 - me;
      var players = view.players || [];
      var phase = view.phase;
      var stage = view.stage || 'play';
      var step = view.step || 'play';
      var myTurn = phase === 'playing' && stage === 'play' && view.turn === me;
      var myHand = view.myHand || [];
      var exps = view.expeditions || [[[], [], [], [], []], [[], [], [], [], []]];
      var liveScores = view.liveScores || [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
      var discards = view.discards || [[], [], [], [], []];
      var rno = view.rno || 1;
      var rtotal = view.roundTotal || 3;

      /* 선택 정리 */
      if (!myTurn || step !== 'play' || (ui._lcSel !== null && ui._lcSel !== undefined && myHand.indexOf(ui._lcSel) < 0)) {
        ui._lcSel = null;
      }
      var sel = (ui._lcSel === null || ui._lcSel === undefined) ? null : ui._lcSel;

      /* 새 카드 감지 (슬라이드 인 애니메이션) */
      var prev = ui._lcPrev || null;
      var prevHand = prev ? prev.hand : null;
      var newHand = {};
      if (prevHand) {
        for (var hi = 0; hi < myHand.length; hi++) if (prevHand.indexOf(myHand[hi]) < 0) newHand[myHand[hi]] = 1;
      }
      var colNew = [false, false, false, false, false];
      var discNew = [false, false, false, false, false];
      if (prev) {
        for (var c0 = 0; c0 < 5; c0++) {
          var colArr = exps[me] ? exps[me][c0] : [];
          var lastNow = colArr.length ? colArr[colArr.length - 1] : null;
          if (lastNow !== null && lastNow !== prev.myCols[c0]) colNew[c0] = true;
          var dArr = discards[c0] || [];
          var dNow = dArr.length ? dArr[dArr.length - 1] : null;
          if (dNow !== null && dNow !== prev.disc[c0]) discNew[c0] = true;
        }
      }

      var wrap = el('div', 'lc-wrap' + (myTurn ? ' lc-myturn' : '') + ' lc-step-' + step);
      board.appendChild(wrap);

      /* ---------- 1) 상단 바 ---------- */
      var top = el('div', 'lc-topbar');
      var back = el('button', 'lc-back', '←');
      back.type = 'button';
      back.setAttribute('aria-label', T.common.leaveAria);
      back.onclick = function () {
        try { ctx.sfx('tap'); } catch (e0) {}
        if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
      };
      top.appendChild(back);
      var title = el('div', 'lc-title');
      title.appendChild(el('b', 'lc-title-main', 'LOST CITIES'));
      title.appendChild(el('span', 'lc-round-pill', (L.roundWord || '라운드 ') + rno + ' / ' + rtotal));
      top.appendChild(title);
      var help = el('button', 'lc-help', '?');
      help.type = 'button';
      help.id = 'lc-help';
      help.setAttribute('aria-label', L.helpAria || '룰 한눈에 보기');
      help.onclick = function () { try { ctx.sfx('tap'); } catch (eH) {} openHelp(); };
      top.appendChild(help);
      wrap.appendChild(top);

      /* ---------- 2) 상대 요약 ---------- */
      var oppP = players[opp] || { name: L.oppName || '상대' };
      var oppBox = el('div', 'lc-opp');
      var oav = el('span', 'lc-avatar lc-av-opp', (oppP.name || '?').slice(0, 1));
      oppBox.appendChild(oav);
      var oinfo = el('div', 'lc-opp-info');
      oinfo.appendChild(el('b', 'lc-opp-name', oppP.name || L.oppName || '상대'));
      var osub = (L.handWord || '손 ') + (view.handCounts ? view.handCounts[opp] : 0) + (L.handUnit || '장');
      if (oppP.bot) osub = 'AI · ' + osub;
      if (phase === 'playing' && stage === 'play' && view.turn === opp) osub += ' · 차례';
      oinfo.appendChild(el('span', 'lc-opp-sub', osub));
      oppBox.appendChild(oinfo);
      var oscore = el('div', 'lc-opp-score');
      oscore.appendChild(el('b', 'lc-opp-total', String(oppP.total !== undefined ? oppP.total : 0)));
      oscore.appendChild(el('span', 'lc-opp-pt', L.ptWord || '점'));
      oppBox.appendChild(oscore);
      wrap.appendChild(oppBox);
      var oexps = el('div', 'lc-opp-exps');
      for (var oc = 0; oc < 5; oc++) {
        var osc = liveScores[opp] ? liveScores[opp][oc] : 0;
        var och = el('span', 'lc-opp-col lc-c-' + COLORS[oc]);
        var oci = el('i', 'lc-opp-sym');
        oci.innerHTML = SYM[oc];
        och.appendChild(oci);
        och.appendChild(el('b', 'lc-opp-cs ' + scoreCls(osc), fmtScore(osc)));
        oexps.appendChild(och);
      }
      wrap.appendChild(oexps);

      /* ---------- 3) 중앙 매트: 5색 버림더미 + 뽑기 덱 ---------- */
      var mat = el('div', 'lc-mat');
      var discRow = el('div', 'lc-discards');
      for (var d = 0; d < 5; d++) {
        var pile = discards[d] || [];
        var topCard = pile.length ? pile[pile.length - 1] : null;
        var dCan = false, dDraw = false;
        if (myTurn && step === 'play' && sel !== null) dCan = true;
        if (myTurn && step === 'draw' && view.drawable && view.drawable[d]) dDraw = true;
        var db = el('button', 'lc-disc lc-c-' + COLORS[d] + (dCan ? ' can-discard' : '') + (dDraw ? ' drawable' : ''));
        db.type = 'button';
        db.setAttribute('data-color', String(d));
        db.id = 'lc-disc-' + d;
        var dh = el('span', 'lc-disc-head');
        var dsi = el('i', 'lc-disc-sym');
        dsi.innerHTML = SYM[d];
        dh.appendChild(dsi);
        dh.appendChild(el('span', 'lc-disc-name', COLOR_KO[d]));
        dh.appendChild(el('b', 'lc-disc-cnt', String(pile.length)));
        db.appendChild(dh);
        var dbody = el('span', 'lc-disc-body');
        dbody.innerHTML = topCard !== null
          ? cardHtml(topCard, 'lc-mini' + (discNew[d] ? ' lc-new' : ''))
          : '<span class="lc-disc-empty">' + (L.emptyPile || '비어 있음') + '</span>';
        db.appendChild(dbody);
        db.onclick = (function (col) {
          return function () {
            if (view.step === 'draw') tapDrawDiscard(ui, ctx, view, col);
            else tapDiscard(ui, ctx, view, col);
          };
        })(d);
        discRow.appendChild(db);
      }
      mat.appendChild(discRow);

      var deckDrawable = myTurn && step === 'draw' && view.deckCount > 0;
      var deck = el('button', 'lc-deck' + (deckDrawable ? ' drawable' : ''));
      deck.type = 'button';
      deck.id = 'lc-deck';
      var dkStack = el('span', 'lc-deck-stack');
      dkStack.innerHTML = '<i class="lc-dk lc-dk3"></i><i class="lc-dk lc-dk2"></i><i class="lc-dk lc-dk1">LC</i>';
      deck.appendChild(dkStack);
      deck.appendChild(el('b', 'lc-deck-n', String(view.deckCount || 0)));
      deck.appendChild(el('span', 'lc-deck-lbl', L.deckWord || '뽑기 덱'));
      deck.onclick = function () { tapDeck(ui, ctx, view); };
      mat.appendChild(deck);
      wrap.appendChild(mat);

      /* ---------- 4) 내 탐험줄 5색 ---------- */
      var colsBox = el('div', 'lc-cols');
      for (var c = 0; c < 5; c++) {
        var colCards = (exps[me] && exps[me][c]) || [];
        var sc = liveScores[me] ? liveScores[me][c] : 0;
        var isSelColor = sel !== null && cColor(sel) === c;
        var playable = sel !== null && canPlayOn(view, me, c, sel);
        var colCls = 'lc-col lc-c-' + COLORS[c] + (isSelColor && playable ? ' can-play' : '') +
          (isSelColor && !playable ? ' no-play' : '') + (colCards.length ? ' has-cards' : '');
        var colEl = el('button', colCls);
        colEl.type = 'button';
        colEl.setAttribute('data-color', String(c));
        colEl.id = 'lc-col-' + c;
        var chd = el('span', 'lc-col-head');
        var csi = el('i', 'lc-col-sym');
        csi.innerHTML = SYM[c];
        chd.appendChild(csi);
        chd.appendChild(el('b', 'lc-col-name', COLOR_KO[c]));
        chd.appendChild(el('b', 'lc-col-score lc-score-badge ' + scoreCls(sc), fmtScore(sc)));
        colEl.appendChild(chd);
        var cbody = el('span', 'lc-col-cards');
        if (colCards.length) {
          var ch = '';
          for (var ci = 0; ci < colCards.length; ci++) {
            ch += cardHtml(colCards[ci], 'lc-mini' + (ci === colCards.length - 1 && colNew[c] ? ' lc-new' : ''));
          }
          cbody.innerHTML = ch;
        } else {
          cbody.innerHTML = '<span class="lc-col-empty">' + (playable ? (L.dropHere || '여기에 놓기') : (L.emptyCol || '탐험 시작')) + '</span>';
        }
        colEl.appendChild(cbody);
        colEl.onclick = (function (col) { return function () { tapColumn(ui, ctx, view, col); }; })(c);
        colsBox.appendChild(colEl);
      }
      wrap.appendChild(colsBox);

      /* ---------- 5) 하단 원목 카드 받침대 · 8장 부채꼴 손패 ---------- */
      var handZone = el('div', 'lc-handzone');
      var handLbl = el('div', 'lc-handlbl');
      handLbl.appendChild(el('span', 'lc-hl-l', L.myHand || '내 손패'));
      var meP = players[me] || {};
      handLbl.appendChild(el('b', 'lc-hl-score', (L.meTotal || '내 점수') + ' ' + (meP.total !== undefined ? meP.total : (view.totals ? view.totals[me] : 0)) + (L.ptWord || '점')));
      handZone.appendChild(handLbl);
      var hand = el('div', 'lc-hand');
      var n = myHand.length;
      for (var k = 0; k < n; k++) {
        var cid = myHand[k];
        var mid = (n - 1) / 2;
        var off = k - mid;
        var rot = (off * 2.6).toFixed(2);
        var lift = (Math.abs(off) * Math.abs(off) * 1.5).toFixed(2);
        var hb = el('button', 'lc-hcard lc-c-' + COLORS[cColor(cid)] + (cWager(cid) ? ' lc-wager' : '') +
          (sel === cid ? ' sel' : '') + (newHand[cid] ? ' lc-new' : '') +
          (myTurn && step === 'play' ? '' : ' idle'));
        hb.type = 'button';
        hb.setAttribute('data-cid', String(cid));
        hb.setAttribute('aria-label', cardName(cid));
        hb.style.setProperty('--fan-r', rot + 'deg');
        hb.style.setProperty('--fan-y', lift + 'px');
        hb.innerHTML = cardHtml(cid);
        hb.onclick = (function (cardId) { return function () { tapCard(ui, ctx, view, cardId); }; })(cid);
        hand.appendChild(hb);
      }
      handZone.appendChild(hand);
      wrap.appendChild(handZone);

      /* ---------- 6) 상태 힌트 ---------- */
      var status = el('div', 'lc-status');
      if (phase !== 'playing') {
        status.textContent = T.common.gameOver || '게임 종료';
      } else if (stage === 'round_end') {
        status.textContent = L.statusRoundEnd || '라운드 종료 — 결과를 확인하세요';
      } else if (!myTurn) {
        status.textContent = ((players[view.turn] && players[view.turn].name) || L.oppName || '상대') + (L.thinking || ' 차례…');
      } else if (step === 'draw') {
        status.textContent = L.hintDraw || '카드를 1장 뽑으세요 — 뽑기 덱 또는 버림 더미';
      } else if (sel !== null) {
        var playableAny = false;
        for (var cc = 0; cc < 5; cc++) if (canPlayOn(view, me, cc, sel)) playableAny = true;
        status.textContent = (L.hintSelected || '') + cardName(sel) + ' — ' + (playableAny ? (L.hintTargets || '빛나는 탐험줄에 놓거나 버림 더미에 버리세요') : (L.hintDiscardOnly || '버림 더미에 버리세요'));
      } else {
        status.textContent = L.hintPick || '내 손패에서 카드를 골라 주세요';
      }
      status.className = 'lc-status' + (myTurn ? ' mine' : '');
      wrap.appendChild(status);

      /* ---------- 7) 라운드 결과 오버레이 (중간 라운드) ---------- */
      if (phase === 'playing' && stage === 'round_end') {
        var rbd = view.roundBreakdown || [];
        var rs = view.roundScores || [0, 0];
        var ov = el('div', 'lc-roundend');
        ov.id = 'lc-roundend';
        var card = el('div', 'lc-re-card');
        card.appendChild(el('h3', 'lc-re-title', (L.roundWord || '라운드 ') + rno + (L.roundEndSuffix || ' 종료')));
        var totRow = el('div', 'lc-re-tot');
        var t1 = el('span', 'lc-re-side me', (L.me || '나') + ' ' + fmtScore(rs[me]));
        var t2 = el('span', 'lc-re-side opp', (L.opp || '상대') + ' ' + fmtScore(rs[opp]));
        totRow.appendChild(t1);
        totRow.appendChild(t2);
        card.appendChild(totRow);
        var bdRows = el('div', 'lc-re-cols');
        for (var bc = 0; bc < 5; bc++) {
          var bme = (rbd[me] && rbd[me].cols) ? rbd[me].cols[bc] : null;
          var bop = (rbd[opp] && rbd[opp].cols) ? rbd[opp].cols[bc] : null;
          if (!bme) continue;
          var rrow = el('div', 'lc-re-row lc-c-' + COLORS[bc]);
          var rsi = el('i', 'lc-re-sym');
          rsi.innerHTML = SYM[bc];
          rrow.appendChild(rsi);
          rrow.appendChild(el('span', 'lc-re-cname', COLOR_KO[bc]));
          rrow.appendChild(el('b', 'lc-re-cs ' + scoreCls(bme.score), fmtScore(bme.score)));
          rrow.appendChild(el('span', 'lc-re-detail',
            bme.cards.length ? ((bme.wagers ? ('악수' + bme.wagers + ' · ') : '') + '합' + bme.sum + ' · ' + (bme.sum - 20) + '×' + (1 + bme.wagers) + (bme.bonus ? ' +20' : ''))
              + (bop && bop.cards.length ? (' · 상대 ' + fmtScore(bop.score)) : '') : '—'));
          bdRows.appendChild(rrow);
        }
        card.appendChild(bdRows);
        card.appendChild(el('div', 'lc-re-totals', (L.totalWord || '합계') + '  ' + (L.me || '나') + ' ' + (view.totals ? view.totals[me] : 0) + ' · ' + (L.opp || '상대') + ' ' + (view.totals ? view.totals[opp] : 0)));
        var nxt = el('button', 'lc-btn-next', L.nextRound || '다음 라운드 ▶');
        nxt.type = 'button';
        nxt.id = 'lc-next';
        nxt.onclick = function () { tapNextRound(ui, ctx, view); };
        card.appendChild(nxt);
        var cd = el('p', 'lc-re-cd');
        cd.appendChild(el('span', '', (L.autoStartPre || '잠시 후 자동으로 시작 · ')));
        var cdN = el('b', '', '');
        cdN.id = 'lc-countdown';
        cdN.textContent = String(Math.max(0, Math.ceil((view.roundEndAt || 0) - (NB.estServerNow ? NB.estServerNow() : 0))));
        cd.appendChild(cdN);
        cd.appendChild(el('span', '', (L.autoStartPost || '초')));
        card.appendChild(cd);
        ov.appendChild(card);
        wrap.appendChild(ov);
      }

      /* 이전 상태 저장 */
      var myLast = [], dLast = [];
      for (var q = 0; q < 5; q++) {
        var mc = (exps[me] && exps[me][q]) || [];
        myLast.push(mc.length ? mc[mc.length - 1] : null);
        var dd = discards[q] || [];
        dLast.push(dd.length ? dd[dd.length - 1] : null);
      }
      ui._lcPrev = { hand: myHand.slice(), myCols: myLast, disc: dLast };
      ui._lcG = { ctx: ctx, view: view, me: me };

      /* 최신 카드가 보이도록 각 탐험줄 스크롤을 맨 아래로 */
      if (window.requestAnimationFrame && wrap.querySelectorAll) {
        window.requestAnimationFrame(function () {
          try {
            var boxes = wrap.querySelectorAll('.lc-col-cards');
            for (var b = 0; b < boxes.length; b++) {
              if (boxes[b].scrollHeight > boxes[b].clientHeight) boxes[b].scrollTop = boxes[b].scrollHeight;
            }
          } catch (eS) {}
        });
      }
    },
  };
})();
