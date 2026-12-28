/* 미니멀 테이블 — 할리갈리 (Halli Galli) · 우드 토이 테이블 (v1.5)
   - 따뜻한 원목 테이블 위에서 좌석별 토이 캐릭터(라벤더·피치·민트·버터)가 마주 보고,
     명확한 그리드/플렉스 슬롯(상대 카드 줄 · 중앙 벨 · 내 카드 줄)로 겹침 없이 배치한다.
   - 벨은 테이블 정중앙의 종 버튼 하나뿐. 카드는 3D rotateY 0.28s 로 부드럽게 뒤집히고,
     정답/오벨 순간 카드가 덱으로 날아가는 비행 연출이 나온다.
   - 누르는 즉시(Optimistic) 소리·진동·눌림·뒤집기 반응을 먼저 내고 서버 요청을 병렬 전송한다. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  /* 카드 얼굴 과일 배치 — 카드 SVG viewBox 60×84 안의 고정 좌표 [cx, cy, 크기].
     ① 1개: 정중앙 크게 ② 2개: 대각선 균형 ③ 3개: 삼각형(위 1 · 아래 2)
     ④ 4개: 2×2 정사각 ⑤ 5개: 주사위 5 눈(2·1·2). 모두 좌우·위아래 대칭이고 카드 밖으로 절대 넘치지 않는다. */
  var FACE_POS = {
    1: [[30, 42, 42]],
    2: [[17.5, 24.5, 31], [42.5, 55.5, 31]],
    3: [[30, 21.5, 27], [16, 55, 27], [44, 55, 27]],
    4: [[17.5, 25, 24], [42.5, 25, 24], [17.5, 55, 24], [42.5, 55, 24]],
    5: [[15.5, 20, 20], [44.5, 20, 20], [30, 41, 20], [15.5, 62, 20], [44.5, 62, 20]],
  };
  GAMES._halliFacePos = FACE_POS;   /* 테스트/검증용 노출 */

  /* 카드 얼굴 전체를 카드 비율(60×84)의 SVG 한 장으로 그린다 —
     CSS Grid 대신 viewBox 고정 좌표라 기기·글자 크기와 무관하게 항상 같은 대칭 배치가 나온다. */
  function faceSvg(f, n) {
    var cells = FACE_POS[n] || FACE_POS[1];
    var inner = NB.fruitInner ? NB.fruitInner(f) : '';
    var svg = '<svg class="hface-svg" viewBox="0 0 60 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
    for (var k = 0; k < cells.length; k++) {
      var c = cells[k];
      svg += '<svg x="' + (c[0] - c[2] / 2) + '" y="' + (c[1] - c[2] / 2) + '" width="' + c[2] + '" height="' + c[2] +
        '" viewBox="0 0 64 64">' + inner + '</svg>';
    }
    svg += '</svg>';
    return svg;
  }

  /* Card face: fruit icons arranged like the real board game + small count badge */
  function faceEl(card) {
    var n = card[1];
    var face = document.createElement('span');
    face.className = 'hface n' + n + ' f' + card[0];
    face.innerHTML = faceSvg(card[0], n);
    var num = document.createElement('span');
    num.className = 'hf-n';
    num.textContent = String(n);
    face.appendChild(num);
    return face;
  }

  function bellBackMark() {
    var m = document.createElement('span');
    m.className = 'hcb-mark';
    return m;
  }

  /* 좌석 오프셋(플라이 카드 시작/도착 지점, 스테이지 중앙 기준 px) */
  function seatOffset(pos) {
    if (pos === 'me') return { x: 0, y: 150 };
    if (pos === 'left') return { x: -118, y: -128 };
    if (pos === 'right') return { x: 118, y: -128 };
    return { x: 0, y: -150 };
  }

  GAMES.halli = {
    usesToyTable: true,
    faceSvg: faceSvg,

    init: function (ui) {
      ui._x = 0;
      ui._bellResult = null;
      ui._flips = {};
      ui._prevTop = {};
      ui._prevDeck = {};
      ui._deckFx = {};
      ui._optFlip = null;
      ui._fly = null;
      ui._ringAt = 0;
      ui._ttActs = {};
    },

    stripExtra: function (st, p) {
      if (p.out) return '탈락';
      return (p.deck + p.pile) + '장';
    },

    /* 행동 말풍선용 기억 — 카드 뒤집기에는 말풍선을 띄우지 않는다(벨 결과만 짧게) */
    fx: function (f, st) {
      var ui = NB.ui;
      if (!ui) return;
      var key = 'r' + ((st && st.round) || 1);
      if (f.k === 'flip') {
        if (f.seat !== undefined && f.seat !== null) {
          ui._optFlip = null;
          ui._flips = ui._flips || {};
          ui._flips[f.seat] = true;
        }
        return;
      }
      if (f.k === 'out') {
        NB.toy.say(ui, f.seat, key, T.common.out, 'fold');
        return;
      }
      if (f.k !== 'bell') return;
      ui._bellResult = {
        ok: !!f.ok,
        seat: f.seat,
        got: f.got || 0,
        paid: f.paid || 0,
        combo: f.combo || 0,
        fruitNames: f.fruit_names || [],
        takenFrom: f.taken_from || [],
        paidTo: f.paid_to || [],
        at: Date.now(),
        n: f.n,
      };
      ui._fly = {
        kind: f.ok ? 'hit' : 'obell',
        seat: f.seat,
        from: f.ok ? (f.taken_from || []) : [f.seat],
        to: f.ok ? [f.seat] : (f.paid_to || []),
        at: Date.now(),
        n: f.n,
        rendered: false,
      };
      NB.toy.say(ui, f.seat, key,
        f.ok ? ('+' + (f.got || 0) + T.halli.cardUnit) : ('오벨 -' + (f.paid || 0) + T.halli.cardUnit),
        f.ok ? 'bell' : 'fold');
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var myTurn = view.turn === me && view.phase === 'playing';
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);
      var wrap = el('div', 'halli-wrap tt-root tt-halli');
      board.appendChild(wrap);

      var bellRes = ui._bellResult;
      var resFresh = bellRes && (Date.now() - bellRes.at) < 3200;
      var flips = ui._flips || {};
      var prevTop = ui._prevTop || (ui._prevTop = {});
      var prevDeck = ui._prevDeck || (ui._prevDeck = {});
      var deckFxMap = ui._deckFx || (ui._deckFx = {});
      var optFlip = ui._optFlip && (Date.now() - ui._optFlip.at) < 1600 ? ui._optFlip : null;

      /* 남은 장수(덱) 변화 감지 — 뒤집을 때마다 -1, 정벌/오벨 때는 +N / -N 을 살짝 띄운다 */
      function deckFxOf(seat, count) {
        var prev = prevDeck['d' + seat];
        if (prev !== undefined && prev !== count) {
          deckFxMap[seat] = { delta: count - prev, at: Date.now() };
        }
        prevDeck['d' + seat] = count;
        var f = deckFxMap[seat];
        if (f && (Date.now() - f.at) < 900) return f;
        return null;
      }
      function decorateCount(seatEl, seat, count, out, combo) {
        if (out) return;
        var sub = seatEl.querySelector ? seatEl.querySelector('.tt-psub') : null;
        if (!sub) return;
        var f = deckFxOf(seat, count);
        sub.textContent = '';
        var wrapCnt = el('span', 'halli-psubw');
        wrapCnt.appendChild(el('span', 'halli-cnt' + (f ? ' halli-cnt-pop' : ''), count + T.halli.cardUnit));
        if (f) {
          wrapCnt.appendChild(el('span', 'halli-delta ' + (f.delta > 0 ? 'up' : 'down'), (f.delta > 0 ? '+' : '') + f.delta));
        }
        if (combo >= 2) wrapCnt.appendChild(el('span', 'halli-combo', T.halli.comboMark + combo));
        sub.appendChild(wrapCnt);
      }

      /* v1.7.3 — 상단 '과일 × 숫자' 합계 칩은 제거. 종 아래 숫자(턴 타이머 ⏳ Ns)만 중앙 벨 바로 아래에 둔다 */
      /* ---- 1인칭 원목 테이블 스테이지: [상대 줄] [중앙 벨] [내 줄] 세로 플렉스 슬롯 ---- */
      var stg = NB.toy.stage(el, n, 'halli-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);

      var seatEls = {};
      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posList = NB.toy.seatPositions(opps.length);
      var posOf = {};
      posOf[me] = 'me';
      opps.forEach(function (seat, k) { posOf[seat] = posList[k] || 'center'; });

      /* 상대 줄 (플렉스 행 — 절대 겹치지 않음) */
      var oppsRow = el('div', 'halli-opps');
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var pos = posList[k] || 'center';
        var seatBell = resFresh && bellRes.seat === seat;
        var pendBub = NB.toy.actOf(ui, seat, roundKey);
        var thinking = p.isTurn && view.phase === 'playing' && !p.out && (p.bot || p.auto) ? 'think' : null;
        var myDeckFx = deckFxOf(seat, p.deck);
        var seatEl = NB.toy.oppSeat(el, {
          seat: seat, pos: pos, p: p, uid: 'hl', isTurn: p.isTurn && view.phase === 'playing',
          dim: !!p.out,
          sub: p.out ? T.common.out : (p.deck + T.halli.cardUnit),
          bubbleAct: pendBub, bubbleKey: 'hlb' + seat,
          thinking: thinking,
          cls: (seatBell ? (bellRes.ok ? ' bell-ok' : ' bell-bad') : ''),
        });
        decorateCount(seatEl, seat, p.deck, p.out, p.combo || 0);

        /* 상대 앞 공개 과일 카드 슬롯 */
        var cardWrap = el('div', 'halli-ocard');
        var curSig = p.top ? (p.top[0] + p.top[1] + ':' + p.pile) : '';
        var freshFlip = !!(flips[seat]) || (!!curSig && !!prevTop['s' + seat] && prevTop['s' + seat] !== curSig);
        if (p.top) {
          var tilt = ((p.pile * 7 + seat * 3) % 7) - 3;
          var top = el('div', 'halli-top' + (p.pile >= 2 ? ' pile-' + (p.pile >= 6 ? 2 : 1) : '') + (freshFlip ? ' flip3d' : ''));
          top.style.setProperty('--tilt', tilt + 'deg');
          top.appendChild(faceEl(p.top));
          cardWrap.appendChild(top);
        } else {
          cardWrap.appendChild(el('div', 'halli-top empty-top', p.out ? T.common.out : ''));
        }
        if (!p.out) {
          cardWrap.appendChild(el('span', 'halli-deckcnt opp' + (myDeckFx ? ' pop' : ''), String(p.deck)));
        }
        prevTop['s' + seat] = curSig;
        seatEl.appendChild(cardWrap);
        if (seatBell && bellRes.ok) {
          var gain = el('div', 'halli-gain');
          for (var gg = 0; gg < 3; gg++) gain.appendChild(el('i', 'hg-card'));
          gain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
          seatEl.appendChild(gain);
        }
        if (seatBell && !bellRes.ok) seatEl.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
        seatEls[seat] = seatEl;
        oppsRow.appendChild(seatEl);
      });
      scene.appendChild(oppsRow);

      /* ---- 정중앙: 세상에 하나뿐인 중앙 벨 ---- */
      var hasFive = view.fives && Object.keys(view.fives).length > 0;
      var bellWrap = el('div', 'halli-bellwrap');
      var bell = el('button', 'bell-btn' + (hasFive && view.phase === 'playing' ? ' hot' : '') +
        (resFresh && bellRes.ok ? ' ringing' : '') + (resFresh && !bellRes.ok ? ' bell-bad' : ''), null);
      bell.type = 'button';
      bell.setAttribute('aria-label', T.halli.bellAria);
      var bico = el('span', 'bell-ico');
      bico.appendChild(NB.svgIcon('bell'));
      var dome = el('span', 'bell-dome');
      dome.appendChild(bico);
      bell.appendChild(dome);
      bell.appendChild(el('span', 'bell-gloss'));
      NB.press(bell, function () {
        if (view.phase !== 'playing') return;
        if (me !== null && me !== undefined && players[me] && players[me].out) return;
        if (ui._ringAt && (Date.now() - ui._ringAt) < 450) return;
        ui._ringAt = Date.now();
        /* Optimistic: 누르는 즉시 울림·눌림·진동을 먼저 보여 주고 요청은 뒤에서 보낸다 */
        bell.classList.remove('ringing');
        void bell.offsetWidth;
        bell.classList.add('ringing', 'pressed');
        try { ctx.sfx('bell'); } catch (e0) {}
        try { NB.haptic(24); } catch (e1) {}
        var bc = ctx.centerOf(bell);
        if (NB.fx && NB.fx.ripple) { try { NB.fx.ripple(bc.x, bc.y, '#E8B04A'); } catch (e2) {} }
        ctx.send({ type: 'ring', expected_rev: view.tableRev, round: view.round });
      });
      bellWrap.appendChild(bell);
      /* 턴 타이머: 중앙 벨 바로 아래 (room.js tickTimer 가 매 120ms 갱신) */
      if (view.phase === 'playing') {
        var clock = el('span', 'halli-clock', '⏳ –');
        clock.id = 'halli-clock';
        if (view.deadline) {
          clock.textContent = '⏳ ' + Math.max(0, Math.ceil(view.deadline - NB.estServerNow())) + 's';
        }
        bellWrap.appendChild(clock);
      }
      if (view.phase === 'playing' && hasFive) bellWrap.appendChild(el('span', 'bell-hint hot', T.halli.now));
      if (resFresh) {
        /* v1.8.2 — 긴 결과 문장 대신 짧게: 🔔 +N장 / ✗ 오벨 N장 (이름·말풍선은 좌석에 이미 표시) */
        var rline = el('div', 'bell-result ' + (bellRes.ok ? 'ok' : 'bad'));
        rline.appendChild(el('span', 'br-main', bellRes.ok
          ? (T.halli.gainPrefix + bellRes.got + T.halli.cardUnit + (bellRes.combo >= 2 ? ' x' + bellRes.combo : ''))
          : (T.halli.obellPrefix + bellRes.paid + T.halli.cardUnit)));
        bellWrap.appendChild(rline);
      }
      /* 상대 차례(AI 생각 중 / 상대 차례)면 중앙에 귀여운 진행 인디케이터 */
      var turnP = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      if (view.phase === 'playing' && turnP && view.turn !== me) {
        bellWrap.appendChild(NB.toy.thinking(el, (turnP.bot || turnP.auto) ? 'think' : 'wait'));
      }
      scene.appendChild(bellWrap);

      /* ---- 내 자리(아래 슬롯): 내 덱 · 방금 뒤집은 내 카드 · 내 이름표 ---- */
      var meP = me !== null && me !== undefined ? players[me] : null;
      function doFlip() {
        if (view.phase !== 'playing' || view.turn !== me) return;
        if (!meP || meP.out || meP.deck <= 0) return;
        if (ui._optFlip && (Date.now() - ui._optFlip.at) < 1500) return;
        /* Optimistic: 누르는 즉시 소리·진동 + 뒤집히는 카드 연출 */
        ui._optFlip = { at: Date.now() };
        try { ctx.sfx('flip'); } catch (e0) {}
        try { NB.haptic(10); } catch (e1) {}
        ctx.send({ type: 'flip' });
        if (ctx.rerender) ctx.rerender();
      }
      if (meP) {
        var canPlay = myTurn && !meP.out && meP.deck > 0;
        var myBub = NB.toy.actOf(ui, me, roundKey);
        var meSeat = el('div', 'tt-seat tt-me halli-me' + (meP.isTurn ? ' turn' : '') + (meP.out ? ' out' : ''));
        if (myBub) meSeat.appendChild(NB.toy.bubbleFor(el, myBub, 'hlbm'));
        var meRow = el('div', 'halli-me-row');
        var deckLayers = meP.deck >= 10 ? 3 : (meP.deck >= 4 ? 2 : (meP.deck >= 2 ? 1 : 0));
        var deckBtn = el(canPlay ? 'button' : 'div', 'halli-deck' + (meP.deck <= 0 ? ' empty-deck' : '') +
          (deckLayers ? ' stack-' + deckLayers : '') + (canPlay ? ' playable' : ''));
        if (canPlay) {
          deckBtn.type = 'button';
          deckBtn.setAttribute('aria-label', T.halli.flipAria);
          NB.press(deckBtn, doFlip);
        }
        if (meP.deck > 0) {
          var back = el('div', 'halli-card-back');
          back.appendChild(bellBackMark());
          deckBtn.appendChild(back);
          var meDeckFx = deckFxOf(me, meP.deck);
          deckBtn.appendChild(el('span', 'halli-deckcnt' + (meDeckFx ? ' pop' : ''), String(meP.deck)));
        } else {
          deckFxOf(me, 0);
          deckBtn.appendChild(el('span', 'hcd-empty', '0'));
        }
        meRow.appendChild(deckBtn);
        meRow.appendChild(el('div', 'halli-flip-arrow' + (canPlay ? ' active' : ''), '›'));
        var mySlot = el('div', 'halli-pile-slot halli-my-top');
        var mySig = meP.top ? (meP.top[0] + meP.top[1] + ':' + meP.pile) : '';
        var myFresh = !!(flips[me]) || (!!mySig && !!prevTop.me && prevTop.me !== mySig);
        if (optFlip) {
          /* 서버 응답 전: 누르는 즉시 뒤집히는 카드(뒤집기 3D 0.28s) */
          var optCard = el('div', 'halli-top flip3d halli-opt');
          optCard.appendChild(bellBackMark());
          mySlot.appendChild(optCard);
        } else if (meP.top) {
          var myTilt = ((meP.pile * 7) % 7) - 3;
          var myTop = el('div', 'halli-top' + (meP.pile >= 2 ? ' pile-' + (meP.pile >= 6 ? 2 : 1) : '') + (myFresh ? ' flip3d' : ''));
          myTop.style.setProperty('--tilt', myTilt + 'deg');
          myTop.appendChild(faceEl(meP.top));
          mySlot.appendChild(myTop);
        } else {
          mySlot.appendChild(el('div', 'halli-top empty-top', meP.out ? T.common.out : ''));
        }
        prevTop.me = mySig;
        meRow.appendChild(mySlot);
        meSeat.appendChild(meRow);
        meSeat.appendChild(NB.toy.plate(el, meP, me, {
          isMe: true, sub: meP.deck + '장',
        }));
        decorateCount(meSeat, me, meP.deck, meP.out, meP.combo || 0);
        if (resFresh && bellRes && bellRes.seat === me) {
          if (bellRes.ok) {
            var mgain = el('div', 'halli-gain');
            for (var mg = 0; mg < 3; mg++) mgain.appendChild(el('i', 'hg-card'));
            mgain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
            meSeat.appendChild(mgain);
          } else {
            meSeat.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
          }
        }
        seatEls[me] = meSeat;
        scene.appendChild(meSeat);
      }
      if (ui._flips) ui._flips = {};

      /* ---- 정벨/오벨 카드 비행 연출 (카드가 덱으로 날아간다) ---- */
      if (ui._fly && !ui._fly.rendered && (Date.now() - ui._fly.at) < 1400) {
        var fly = ui._fly;
        fly.rendered = true;
        var layer = el('div', 'halli-fly-layer halli-fly-' + fly.kind + (fly.kind === 'hit' ? ' halli-fly-zung' : ' halli-fly-obell'));
        /* 실제 좌석 위치(무대 중앙 기준 px)를 재서 카드가 보이는 자리에서 출발·도착하게 한다 */
        function flyOffset(seat) {
          var node = seatEls[seat];
          if (node && node.getBoundingClientRect && scene.getBoundingClientRect) {
            var nr = node.getBoundingClientRect(), sr = scene.getBoundingClientRect();
            if (nr && sr && nr.width && sr.width) {
              return { x: (nr.left + nr.width / 2) - (sr.left + sr.width / 2),
                       y: (nr.top + nr.height * 0.46) - (sr.top + sr.height / 2) };
            }
          }
          return seatOffset(posOf[seat] || 'center');
        }
        var fi = 0;
        fly.from.forEach(function (fs) {
          var fpos = flyOffset(fs);
          fly.to.forEach(function (ts) {
            var tpos = flyOffset(ts);
            var count = NB.clamp(fly.kind === 'hit' ? fly.from.length + 1 : 2, 1, 3);
            for (var c = 0; c < count; c++) {
              var card = el('i', 'halli-fly-card');
              card.style.setProperty('--sx', fpos.x + 'px');
              card.style.setProperty('--sy', fpos.y + 'px');
              card.style.setProperty('--dx', (tpos.x - fpos.x) + 'px');
              card.style.setProperty('--dy', (tpos.y - fpos.y) + 'px');
              card.style.setProperty('--rot', ((fi * 17) % 24 - 12) + 'deg');
              card.style.setProperty('--d', (fi * 0.05) + 's');
              layer.appendChild(card);
              fi++;
            }
          });
        });
        if (fi > 0) scene.appendChild(layer);
      }

      /* ---- 하단 조작 바: 카드 뒤집기 (벨 버튼은 없다 — 중앙 벨 하나뿐) ---- */
      if (view.phase === 'playing') {
        var row = el('div', 'halli-ctrl');
        var flip = NB.btn.make(T.halli.flip, 'btn ghost halli-flip-btn', { disabled: !canPlay, onClick: doFlip });
        row.appendChild(flip);
        controls.appendChild(row);
      }
    },
  };
})();
