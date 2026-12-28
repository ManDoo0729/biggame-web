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

  /* v1.9.9 — 예약 공개 게이트 도우미: 공개된 top 카드만으로 합계 5를 다시 계산 */
  function localFives(players) {
    var tot = { S: 0, B: 0, L: 0, P: 0 };
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.out || !p.top) continue;
      var f = p.top[0], n = p.top[1];
      if (tot[f] !== undefined) tot[f] += n;
    }
    var out = {};
    for (var k in tot) if (Object.prototype.hasOwnProperty.call(tot, k) && tot[k] === 5) out[k] = 5;
    return out;
  }
  GAMES._halliLocalFives = localFives;

  /* revealAtMs 순간 requestAnimationFrame 정밀 타이머로 양쪽이 같은 프레임에 카드를 연다 */
  function scheduleGate(revealAtMs, ui, ctx) {
    if (ui._gateUntil === revealAtMs) return;
    ui._gateUntil = revealAtMs;
    ui._gateCb = ctx && ctx.rerender ? ctx.rerender : null;
    var fired = false;
    function fire() {
      if (fired) return;
      fired = true;
      ui._gateFiredAt = revealAtMs;
      try { if (ctx && ctx.sfx) ctx.sfx('flip'); } catch (e0) {}
      if (ui._gateCb) { try { ui._gateCb(); } catch (e2) {} }
      if (NB.pollRoomNow) { try { NB.pollRoomNow(); } catch (e3) {} }
    }
    function tick() {
      var now = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      if (now >= revealAtMs) { fire(); return; }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
      else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - now));
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
    else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - (NB.serverNowMs ? NB.serverNowMs() : Date.now())));
  }
  GAMES._halliScheduleGate = scheduleGate;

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
      if (f.k === 'bell_false') {
        /* v1.9.9 — 공개 전 벨: 부정 출발 (판정 없음) */
        ui._bellFalse = { seat: f.seat, at: Date.now(), n: f.n, earlyMs: f.early_ms || 0 };
        NB.toy.say(ui, f.seat, key, T.halli.falseStart || '부정 출발!', 'fold');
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
        reactionMs: (typeof f.reactionMs === 'number') ? f.reactionMs : null,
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
      /* v1.9.9 — 틱 동시 공개 게이트. 서버 pending 은 revealAtMs 전까지 뒷면(공개 중)으로만 보여 주고,
         revealAtMs 순간 rAF 정밀 타이머로 양쪽이 같은 프레임에 앞면·합계를 연다. */
      var gateNow = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      /* v2.0.0 — 방 설정 '카드 여는 연출' (flipAnim): 'off' 면 플립 회전 애니메이션 없이 예약 시각에 즉시 표시 */
      var flipAnimOn = !(view.flipAnim === 'off' || (view.settings && view.settings.flipAnim === 'off'));
      var pend = (view.phase === 'playing' && view.pending) ? view.pending : null;
      var gateOpen = !pend || gateNow >= pend.revealAtMs;
      var gateSeat = (pend && !gateOpen) ? pend.seat : -1;
      var players = view.players || [];
      var gateFives = view.fives || {};
      if (pend && gateOpen && pend.card) {
        players = players.map(function (pp, i) {
          if (i !== pend.seat) return pp;
          var cp = {};
          for (var k in pp) if (Object.prototype.hasOwnProperty.call(pp, k)) cp[k] = pp[k];
          cp.top = pend.card; cp.pile = (pp.pile || 0) + 1; cp.pending = false;
          return cp;
        });
        gateFives = localFives(players);
      }
      if (pend && !gateOpen) scheduleGate(pend.revealAtMs, ui, ctx);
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
      if (optFlip && ui._optFlip.rev !== undefined && ui._optFlip.rev !== view.tableRev) optFlip = null;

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
        var freshFlip = flipAnimOn && (!!(flips[seat]) || (!!curSig && !!prevTop['s' + seat] && prevTop['s' + seat] !== curSig));
        if (gateSeat === seat) {
          /* 공개 예정 카드 — 아직 앞면·합계는 보여 주지 않는다 */
          var pendTop = el('div', 'halli-top pending-flip');
          pendTop.appendChild(bellBackMark());
          cardWrap.appendChild(pendTop);
        } else if (p.top) {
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
      var hasFive = gateFives && Object.keys(gateFives).length > 0;
      var bellWrap = el('div', 'halli-bellwrap');
      var fsRes = ui._bellFalse && (Date.now() - ui._bellFalse.at) < 1600 ? ui._bellFalse : null;
      var bell = el('button', 'bell-btn' + (hasFive && view.phase === 'playing' && gateSeat < 0 ? ' hot' : '') +
        (resFresh && bellRes.ok ? ' ringing' : '') + (resFresh && !bellRes.ok ? ' bell-bad' : '') + (fsRes ? ' bell-bad' : ''), null);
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
        /* v1.9.9 — 공개 전 벨은 무시(서버도 부정 출발 처리) */
        if (pend && !gateOpen) return;
        if (ui._ringAt && (Date.now() - ui._ringAt) < 450) return;
        ui._ringAt = Date.now();
        /* Optimistic: 누르는 즉시 울림·눌림을 먼저 보여 주고 요청은 뒤에서 보낸다 (v2.0.0 — 진동 제거) */
        bell.classList.remove('ringing');
        void bell.offsetWidth;
        bell.classList.add('ringing', 'pressed');
        try { ctx.sfx('bell'); } catch (e0) {}
        var bc = ctx.centerOf(bell);
        if (NB.fx && NB.fx.ripple) { try { NB.fx.ripple(bc.x, bc.y, '#E8B04A'); } catch (e2) {} }
        ctx.send({ type: 'ring', expected_rev: view.tableRev, round: view.round, reveal_ms: pend ? pend.revealAtMs : 0 });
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
      if (view.phase === 'playing' && hasFive && gateSeat < 0) bellWrap.appendChild(el('span', 'bell-hint hot', T.halli.now));
      if (fsRes) {
        bellWrap.appendChild(el('span', 'bell-hint bad halli-fs', T.halli.falseStart || '부정 출발!'));
      }
      if (resFresh) {
        /* v1.8.2 — 긴 결과 문장 대신 짧게: 🔔 +N장 / ✗ 오벨 N장 (이름·말풍선은 좌석에 이미 표시) */
        var rline = el('div', 'bell-result ' + (bellRes.ok ? 'ok' : 'bad'));
        var rtext = bellRes.ok
          ? (T.halli.gainPrefix + bellRes.got + T.halli.cardUnit + (bellRes.combo >= 2 ? ' x' + bellRes.combo : ''))
          : (T.halli.obellPrefix + bellRes.paid + T.halli.cardUnit);
        /* v1.9.9 — 승자 이름 + 반응속도(ms) 표시 */
        if (typeof bellRes.reactionMs === 'number') {
          var wseat = bellRes.seat;
          var wname = (wseat !== null && wseat !== undefined && players[wseat]) ? players[wseat].name : '';
          rtext += ' · ' + (wname ? wname + ' ' : '') + (bellRes.reactionMs / 1000).toFixed(2) + '초';
        }
        rline.appendChild(el('span', 'br-main', rtext));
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
        if (pend && !gateOpen) return;   /* v1.9.9 — 공개 중엔 다음 카드를 뒤집지 않는다 */
        if (ui._optFlip && (Date.now() - ui._optFlip.at) < 1500) return;
        /* Optimistic: 누르는 즉시 소리 + 뒤집히는 카드 연출 (v2.0.0 — 진동 제거) */
        ui._optFlip = { at: Date.now(), rev: view.tableRev };
        try { ctx.sfx('flip'); } catch (e0) {}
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
        var myFresh = flipAnimOn && (!!(flips[me]) || (!!mySig && !!prevTop.me && prevTop.me !== mySig));
        if (gateSeat === me) {
          var myPendTop = el('div', 'halli-top pending-flip');
          myPendTop.appendChild(bellBackMark());
          mySlot.appendChild(myPendTop);
        } else if (optFlip) {
          /* 서버 응답 전: 누르는 즉시 뒤집히는 카드(뒤집기 3D 0.28s) — 연출 끄기면 뒷면만 즉시 */
          var optCard = el('div', 'halli-top ' + (flipAnimOn ? 'flip3d ' : 'pending-flip ') + 'halli-opt');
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
      if (ui._flips && gateSeat < 0) ui._flips = {};   /* v1.9.9 — 공개 대기 중엔 뒤집기 표시를 유지해 공개 순간 flip3d */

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
