/* 빅게임 — 블랙잭 (Blackjack) · v1.9.9 (전원 vs 딜러 · 인디언 포커 통일 UX)
   - 확정 시안 downloads/bj-draft-1-oak.png: 따뜻한 오크 원목 테이블 프레임 + 크림 인셋 패널
   - 긴 문장 0개 · 중앙 한 줄 칩 알약 바([내 칩] [베팅] [딜러 10+?])
   - 베팅: 인디언 포커와 100% 같은 [-10] 금액 [+10] [올인] 조절 바 + [베팅]
   - 액션: 심플 3버튼 히트(한 장) · 스탠드(멈춤) · 더블(2배·1장)
   - 게임 길이: 끝까지(기본) / 5판 / 7판 · 블랙잭 1.5배 · 푸시 반환 · 버스트 패배 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  var SUIT_CLS = { S: 's', H: 'h', D: 'd', C: 'c' };
  var RANK_ORDER = { J: 11, Q: 12, K: 13, A: 1 };

  function cardText(c) { return c ? (SUIT_SYM[c.charAt(0)] || '') + c.slice(1) : '?'; }
  function splitCard(c) { return { suit: c.charAt(0), rank: c.slice(1) }; }

  /* 숫자 카드 핍 배치 (x%, y%) — 3×5 격자 기준. A 는 가운데 큰 무늬 하나, J/Q/K 는 왕관/얼굴 무늬 */
  var PIPS = {
    2: [[50, 22], [50, 78]],
    3: [[50, 20], [50, 50], [50, 80]],
    4: [[32, 22], [68, 22], [32, 78], [68, 78]],
    5: [[32, 22], [68, 22], [50, 50], [32, 78], [68, 78]],
    6: [[32, 20], [68, 20], [32, 50], [68, 50], [32, 80], [68, 80]],
    7: [[32, 20], [68, 20], [50, 35], [32, 50], [68, 50], [32, 80], [68, 80]],
    8: [[32, 20], [68, 20], [50, 35], [32, 50], [68, 50], [50, 65], [32, 80], [68, 80]],
    9: [[32, 18], [68, 18], [32, 46], [68, 46], [50, 50], [32, 74], [68, 74], [32, 86], [68, 86]],
    10: [[32, 16], [68, 16], [50, 31], [32, 42], [68, 42], [32, 58], [68, 58], [50, 69], [32, 84], [68, 84]],
  };

  function faceCard(el, card, cls) {
    var sc = splitCard(card);
    var red = sc.suit === 'H' || sc.suit === 'D';
    var n = el('div', 'bj2-card ' + SUIT_CLS[sc.suit] + (cls ? ' ' + cls : ''));
    n.setAttribute('data-card', card);
    var corner = el('span', 'bj2-corner');
    corner.appendChild(el('b', 'bj2-rank', sc.rank));
    corner.appendChild(el('i', 'bj2-csuit', SUIT_SYM[sc.suit]));
    n.appendChild(corner);
    var body = el('div', 'bj2-body');
    if (sc.rank === 'A') {
      body.appendChild(el('i', 'bj2-big', SUIT_SYM[sc.suit]));
    } else if (sc.rank === 'J' || sc.rank === 'Q' || sc.rank === 'K') {
      var face = el('span', 'bj2-face ' + (red ? 'red' : 'black'));
      face.appendChild(el('b', '', sc.rank));
      face.appendChild(el('i', '', SUIT_SYM[sc.suit]));
      body.appendChild(face);
    } else {
      var pts = PIPS[parseInt(sc.rank, 10)] || PIPS[2];
      for (var i = 0; i < pts.length; i++) {
        var p = el('i', 'bj2-pip', SUIT_SYM[sc.suit]);
        p.style.left = pts[i][0] + '%';
        p.style.top = pts[i][1] + '%';
        if (i >= 4) p.classList.add('flip');
        body.appendChild(p);
      }
    }
    n.appendChild(body);
    var corner2 = corner.cloneNode ? corner.cloneNode(true) : corner;
    corner2.classList.add('br');
    if (corner.cloneNode) n.appendChild(corner2);
    return n;
  }

  function backCard(el, cls) {
    var b = el('div', 'bj2-card back' + (cls ? ' ' + cls : ''));
    var orn = el('span', 'bj2-back-orn');
    orn.appendChild(el('i', 'bj2-back-rosette'));
    b.appendChild(orn);
    return b;
  }

  /* v2.0.0 — 다른 플레이어용 미니 카드 배지: [Q♥] [A♠] 처럼 깔끔한 가로 칩 (뭉개짐·뒤집힘 0) */
  function miniCard(el, card) {
    var sc = splitCard(card);
    var n = el('span', 'bj2-mcard ' + SUIT_CLS[sc.suit]);
    n.setAttribute('data-card', card);
    n.appendChild(el('b', 'bj2-mrank', sc.rank));
    n.appendChild(el('i', 'bj2-msuit', SUIT_SYM[sc.suit]));
    return n;
  }

  function statusTag(p) {
    if (!p) return null;
    if (p.outcome) {
      var k = p.outcome.key;
      var cls = (k === 'win' || k === 'blackjack') ? 'good' : (k === 'push' ? 'turn' : 'fold');
      return { text: p.outcome.label, cls: cls };
    }
    if (p.status === 'bust') return { text: '버스트', cls: 'fold' };
    if (p.status === 'blackjack') return { text: '블랙잭!', cls: 'allin' };
    if (p.status === 'stand') return { text: '스탠드', cls: 'check' };
    if (p.isTurn) return { text: '차례', cls: 'turn' };
    return null;
  }

  GAMES.blackjack = {
    usesToyTable: false,

    init: function (ui) {
      ui._lockAt = 0;
      ui._betAmt = null;
      ui._betKey = '';
      ui._just = null;
    },

    stripExtra: function (st, p) {
      var s = p.total + '점';
      if (p.status === 'bust') s += ' · 버스트';
      else if (p.status === 'blackjack') s += ' · 블랙잭';
      else if (p.status === 'stand') s += ' · 스탠드';
      return s;
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'draw' || f.k === 'deal' || f.k === 'dealer_reveal') {
        ui._just = { seat: f.seat, card: f.card, n: f.n, hidden: !!f.hidden };
      }
    },

    actLabel: function (f) {
      if (f.k === 'draw') return f.seat === -1 ? ('딜러 +' + cardText(f.card)) : ('카드 +' + cardText(f.card));
      if (f.k === 'place') return '스탠드!';
      if (f.k === 'bust') return '버스트!';
      if (f.k === 'bet' && f.amount) return '베팅 ' + f.amount;
      if (f.k === 'dealer_reveal') return '딜러 공개' + (f.card ? ' ' + cardText(f.card) : '');
      if (f.k === 'settle') return '정산';
      if (f.k === 'win_hand') return '승리!';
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
      var myP = (me !== null && me !== undefined) ? players[me] : null;
      var just = (ui._just && ui._just.n === view.seq) ? ui._just : null;
      ui._just = null;
      var over = view.phase !== 'playing';
      var handOver = !!view.handOver;
      var step = view.step || 'bet';
      var revealed = !!view.dealerRevealed;
      var unit = Math.max(1, parseInt(view.unit || 10, 10) || 10);

      var wrap = el('div', 'bj2-wrap bj-fp');
      board.appendChild(wrap);

      var frame = el('div', 'bj2-frame');
      wrap.appendChild(frame);

      /* ---- 상단 타이틀 줄 ---- */
      var titleRow = el('div', 'bj2-title');
      titleRow.appendChild(el('span', 'bj2-crown', '♛'));
      titleRow.appendChild(el('b', 'bj2-title-txt', 'BLACKJACK'));
      var handLbl = view.roundLabel || (view.handNo ? (view.handNo + 'R') : '1R');
      titleRow.appendChild(el('span', 'bj2-handno', handLbl));
      frame.appendChild(titleRow);

      /* ---- 딜러 패널 ---- */
      var dArea = el('div', 'bj2-dealer bj2-panel');
      var dHead = el('div', 'bj2-panel-head');
      var dPill = el('span', 'bj2-mini-pill bj2-dealer-pill');
      if (revealed) {
        dPill.appendChild(el('span', '', '딜러'));
        dPill.appendChild(el('b', '', String(view.dealerTotal)));
        if (view.dealerTotal > 21) dPill.appendChild(el('em', 'bj2-bust-em', '버스트'));
        else if (view.dealerTotal === 21 && (view.dealer || []).length === 2) dPill.appendChild(el('em', 'bj2-bj-em', '블랙잭'));
      } else if ((view.dealer || []).length) {
        dPill.appendChild(el('span', '', '딜러'));
        dPill.appendChild(el('b', '', (view.dealerUp || 0) + '+?'));
      } else {
        dPill.appendChild(el('span', '', '딜러 ?'));
      }
      dHead.appendChild(dPill);
      dArea.appendChild(dHead);
      var dCards = el('div', 'bj2-cards bj2-dealer-cards');
      (view.dealer || []).forEach(function (dc, idx) {
        if (dc.hidden || !dc.card) dCards.appendChild(backCard(el, 'hole'));
        else dCards.appendChild(faceCard(el, dc.card, (just && just.seat === -1 && idx === view.dealer.length - 1) ? 'deal' : ''));
      });
      dArea.appendChild(dCards);
      frame.appendChild(dArea);

      /* ---- 중앙 한 줄 칩 알약 바 ---- */
      var bar = el('div', 'bj2-chipbar');
      var pChip = el('span', 'bj2-pill');
      pChip.appendChild(el('i', 'bj2-ico coin'));
      pChip.appendChild(el('span', 'bj2-pill-lbl', '내 칩'));
      pChip.appendChild(el('b', 'bj2-pill-val', String(view.myChips !== undefined ? view.myChips : (myP ? myP.chips : 0))));
      bar.appendChild(pChip);
      var pBet = el('span', 'bj2-pill bj2-pill-bet' + ((view.myBet || (myP && myP.bet)) ? ' on' : ''));
      pBet.appendChild(el('i', 'bj2-ico chip'));
      pBet.appendChild(el('span', 'bj2-pill-lbl', '베팅'));
      pBet.appendChild(el('b', 'bj2-pill-val', String(view.myBet !== undefined ? view.myBet : (myP ? myP.bet : 0))));
      bar.appendChild(pBet);
      /* v2.0.0 — [딜러 2+?] 알약은 딜러 패널 위 1곳에만 (중복 제거) */
      frame.appendChild(bar);

      /* ---- 내(플레이어) 패널 ---- */
      var mArea = el('div', 'bj2-me bj2-panel' + (myP && myP.status === 'bust' ? ' bust' : ''));
      /* 다른 플레이어들 (2~4인) — 컴팩트 줄 */
      var others = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) others.push(oi);
      if (others.length) {
        var oRows = el('div', 'bj2-others');
        others.forEach(function (seat) {
          var p = players[seat];
          var row = el('div', 'bj2-orow' + (p.isTurn && !handOver && !over ? ' turn' : '') + (p.out ? ' out' : '') + (p.status === 'bust' ? ' bust' : ''));
          var av = el('span', 'bj2-oav', (p.name || '?').slice(0, 1));
          av.style.background = NB.PLAYER_GRADS[seat % 4];
          row.appendChild(av);
          row.appendChild(el('span', 'bj2-oname', p.name + (p.bot ? ' AI' : '')));
          var mini = el('span', 'bj2-ominicards');
          (p.cards || []).forEach(function (c) { mini.appendChild(miniCard(el, c)); });
          row.appendChild(mini);
          var tot = el('span', 'bj2-otot', p.out ? '탈락' : (p.cards && p.cards.length ? String(p.total) : '—'));
          row.appendChild(tot);
          if (p.bet) row.appendChild(el('span', 'bj2-obet', '◎' + p.bet));
          var tg = statusTag(p);
          if (tg) row.appendChild(el('span', 'bj2-otag ' + tg.cls, tg.text));
          oRows.appendChild(row);
        });
        mArea.appendChild(oRows);
      }

      /* 내 카드 + 합계 배지 */
      var myCards = el('div', 'bj2-cards bj2-my-cards');
      var myCardsArr = (myP && myP.cards) ? myP.cards : [];
      if (!myCardsArr.length) {
        var ph = el('div', 'bj2-empty-hand');
        ph.textContent = handOver || step === 'result' ? '' : (step === 'bet' ? '베팅하고 카드 받기' : '');
        myCards.appendChild(ph);
      }
      myCardsArr.forEach(function (c, idx) {
        var extra = '';
        if (just && just.seat === me && idx === myCardsArr.length - 1) extra = 'deal';
        myCards.appendChild(faceCard(el, c, extra));
      });
      mArea.appendChild(myCards);

      if (myP && (myCardsArr.length || (myP.bet && step === 'bet'))) {
        var badge = el('div', 'bj2-total' + (myP.total === 21 && myCardsArr.length === 2 ? ' gold' : '') +
          (myP.total > 21 ? ' bust' : ''));
        badge.appendChild(el('span', 'bj2-total-lbl', '내 합'));
        badge.appendChild(el('b', 'bj2-total-num', myCardsArr.length ? String(myP.total) : '—'));
        mArea.appendChild(badge);
      }
      var myTg = statusTag(myP);
      if (myTg) {
        var myTagEl = el('div', 'bj2-mytag ' + myTg.cls, myTg.text + (myP.outcome && myP.outcome.delta ? '  ' + (myP.outcome.delta > 0 ? '+' : '') + myP.outcome.delta : ''));
        mArea.appendChild(myTagEl);
      }
      frame.appendChild(mArea);

      /* ---- 결과 카운트다운(짧게) ---- */
      if (handOver && !over) {
        var remain = Math.max(0, Math.ceil((view.interEnd || 0) - NB.estServerNow()));
        var cd = el('div', 'bj2-next');
        cd.textContent = '다음 판 ' + remain + '초';
        wrap.appendChild(cd);
      } else if (over) {
        var endPill = el('div', 'bj2-next over');
        endPill.textContent = view.overLabel || '종료';
        wrap.appendChild(endPill);
      }

      if (over) return;

      /* ---- 컨트롤 ---- */
      if (handOver) {
        var noteR = el('div', 'pill-note');
        noteR.textContent = (view.outcomes && myP && myP.outcome) ? ('결과 · ' + myP.outcome.label) : '정산 중…';
        controls.appendChild(noteR);
        return;
      }

      /* ① 베팅 단계 — 인디언 포커와 100% 동일한 [-10] 금액 [+10] [올인] 조절 바 */
      if (step === 'bet') {
        if (view.canBet) {
          var betKey = (view.handNo || 0) + '|' + (view.seq || 0);
          if (ui._betKey !== betKey) { ui._betKey = betKey; ui._betAmt = null; }
          var lo = Math.max(1, view.minBet || unit);
          var hi = Math.max(lo, view.maxBet || lo);
          var amt = ui._betAmt;
          if (amt === null || amt === undefined || isNaN(amt)) amt = lo;
          amt = Math.round(amt / unit) * unit;
          if (amt < lo) amt = lo;
          if (amt > hi) amt = hi;
          ui._betAmt = amt;

          var adj = el('div', 'bj2-ctrl-adjust');
          var numRow = el('div', 'bj2-adj-row bj2-adj-num');
          function setAmt(v) {
            var nv = NB.clamp(Math.round(v / unit) * unit, lo, hi);
            if (nv === ui._betAmt) return;
            ui._betAmt = nv;
            try { ctx.sfx('tap'); } catch (e0) {}
            try { NB.haptic(10); } catch (e1) {}
            ctx.rerender();
          }
          var minus = NB.btn.make('-' + unit, 'btn chip bj2-adj-btn bj2-adj-minus', {
            aria: unit + '칩 빼기',
            disabled: amt <= lo,
            onClick: function () { if (minus.disabled) return; setAmt(amt - unit); },
          });
          numRow.appendChild(minus);
          var valBox = el('div', 'bj2-adj-val');
          valBox.setAttribute('role', 'status');
          valBox.setAttribute('aria-live', 'polite');
          valBox.appendChild(el('b', 'bj2-adj-amt', String(amt)));
          numRow.appendChild(valBox);
          var plus = NB.btn.make('+' + unit, 'btn chip bj2-adj-btn bj2-adj-plus', {
            aria: unit + '칩 더하기',
            disabled: amt >= hi,
            onClick: function () { if (plus.disabled) return; setAmt(amt + unit); },
          });
          numRow.appendChild(plus);
          var allin = NB.btn.make('올인', 'btn chip bj2-raise-chip bj2-adj-allin allin', {
            aria: '올인 — 내 칩 전체 베팅',
            disabled: amt >= hi,
            onClick: function () { if (allin.disabled) return; setAmt(hi); },
          });
          numRow.appendChild(allin);
          adj.appendChild(numRow);

          var confirm = NB.btn.make('베팅', 'btn bj2-adj-confirm' + (amt >= hi ? ' allin' : ''), {
            id: 'bj2-bet-confirm',
            data: { amt: amt, allin: amt >= hi ? '1' : '0' },
            aria: amt + '칩 베팅 확정',
            onClick: function () {
              if (confirm.disabled) return;
              if (ui._lockAt && (Date.now() - ui._lockAt) < 400) return;
              ui._lockAt = Date.now();
              NB.btn.lockAll(adj);
              try { ctx.sfx('place'); } catch (e2) {}
              try { NB.haptic(12); } catch (e3) {}
              ctx.send({ type: 'bet', amount: amt });
            },
          });
          adj.appendChild(confirm);
          controls.appendChild(adj);
        } else {
          var tp = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
          var nb = el('div', 'pill-note');
          nb.textContent = tp ? ((tp === myP ? '베팅 중…' : (tp.name + (tp.bot ? ' AI' : '') + ' 베팅 중…'))) : '베팅 중…';
          controls.appendChild(nb);
        }
        return;
      }

      /* ② 액션 단계 — 심플 3버튼: 히트(한 장) · 스탠드(멈춤) · 더블(2배·1장) */
      if (view.canHit) {
        var btns = el('div', 'bj2-btns');
        function sendOnce(type) {
          if (ui._lockAt && (Date.now() - ui._lockAt) < 350) return;
          ui._lockAt = Date.now();
          var all = btns.querySelectorAll ? btns.querySelectorAll('button') : [];
          for (var bi = 0; bi < all.length; bi++) all[bi].disabled = true;
          try { ctx.sfx('tap'); } catch (e4) {}
          ctx.send({ type: type });
        }
        function twoLine(main, sub) {
          var b = el('button', 'btn bj2-act');
          b.type = 'button';
          b.appendChild(el('b', 'bj2-act-main', main));
          b.appendChild(el('span', 'bj2-act-sub', sub));
          return b;
        }
        var hit = twoLine('히트', '(한 장)');
        hit.classList.add('bj2-act-hit');
        var stand = twoLine('스탠드', '(멈춤)');
        stand.classList.add('bj2-act-stand', 'primary');
        var dbl = twoLine('더블', '(2배·1장)');
        dbl.classList.add('bj2-act-double');
        dbl.disabled = !view.canDouble;
        NB.press(hit, function () { if (hit.disabled) return; sendOnce('hit'); });
        NB.press(stand, function () { if (stand.disabled) return; sendOnce('stand'); });
        NB.press(dbl, function () { if (dbl.disabled) return; sendOnce('double'); });
        btns.appendChild(hit);
        btns.appendChild(stand);
        btns.appendChild(dbl);
        controls.appendChild(btns);
        return;
      }

      var tp2 = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      var note = el('div', 'pill-note');
      if (step === 'dealer') note.textContent = '딜러 차례…';
      else if (tp2) note.textContent = tp2 === myP ? '내 차례…' : (tp2.name + (tp2.bot ? ' AI' : '') + ' 차례…');
      else note.textContent = '기다리는 중…';
      controls.appendChild(note);
    },
  };
})();
