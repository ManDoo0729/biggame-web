/* 미니멀 테이블 — 인디언 포커 (Indian Poker) · 우드 토이 1인칭 테이블 (v1.8.3 초간단 2단 레이즈)
   - 덱: A, 2~10, J, Q, K × 4무늬 = 52장 (+ 설정 시 조커 2장) · A 가 가장 높다.
   - v1.7.1: 상단은 [‹ 나가기] + [N/M] 판수 알약만, 좌석마다 작은 이름/칩 알약 1개.
     가운데는 넉넉한 여백 + 크림 원목 알약 바 하나 [내 N | 총 칩 N | 상대 N] (3~4인은 [최고 N]).
     좌석 베팅 배지·칩 스택·과한 뱃지는 모두 걷어냈다. 하단은 2줄 버튼 [폴드|체크/콜] + [+10|+20|올인].
   - 상대 이마에 크고 선명한 카드, 아바타·카드 확대(특히 2인전 .is-2p).
   - 말풍선은 서버가 기록한 '이번 베팅 라운드의 유효한 마지막 행동'만 표시한다.
     (레이즈하면 상대의 예전 체크 말풍선은 지워지고 "콜 +N 필요" 안내가 뜬다)
   - 판이 끝나면(쇼다운·폴드) 가운데에 내 카드 + 상대 카드 + 승패 + 칩 변동을 크게 보여 주고,
     설정의 '결과 확인 시간'(기본 3초 · 5초 · 수동)에 맞춰 카운트다운 뒤 다음 판으로 넘어간다.
     [다음 판] 버튼을 누르면 바로 넘어간다.
   - v1.8.2: 베팅이 서로 같아지면(쇼다운 직전) '공개 전 예고 시간'(기본 5초 · 3초 · 0초) 동안
     화면 가운데에 초간결 패널(큰 숫자 + '후 카드 공개' + '추가 베팅 없으면' + 진행 바)이 뜨고,
     그동안 하단 [추가 베팅 +10 · +20 · 올인] 으로 카운트다운을 취소하고 다시 칩을 걸 수 있다.
     누르면 즉시 '추가 +N' 말풍선 + 칩 비행 연출, 상대가 다시 콜하면 새 카운트다운이 시작된다.
   - v1.8.3: 하단 컨트롤 초간단 2단 — 1단 [폴드(포기) · 체크/콜(+N) · 레이즈(추가베팅)] 3개,
     레이즈를 누르면 2단 조절 바([-10] 금액 [+10] · [올인] · [‹ 뒤로] [N 베팅])가 열려 금액을 정해 베팅한다.
   - v1.9.1: 공개 카운트다운 중에는 하단 #controls 를 비우고 [레이즈(추가 베팅)] 버튼을 중앙 카운트다운 카드
     (.ip-reveal-cd) 바로 아래(카드 하단 테두리에 걸쳐)에 단다. 누르면 일반 턴 레이즈와 똑같은
     buildAdjustPanel() 조절 바(.ip-ctrl-adjust)를 같은 카드 안(중앙)에 그리고, 카드 위에는 '⏳ Ns 후 공개'
     배지만 남긴다. [N 베팅] 확정 순간 카운트다운 취소 + '추가 +N' 말풍선 + 칩 비행 + 베팅 재개. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  /* v2.3.0 — 현재 판 간편 설정 (render 시작에서 view 값으로 갱신) */
  var _aceMode = 'high';   // 'low' → A 자리를 '1' 로 표기 / 'high' → 'A'
  var _bet = 'gold';       // 'gold' | 'chip'
  var _chipVal = 10;       // 칩 모드: 1개 = 앤티(기본 10)

  function suitOf(c) { return c ? c.charAt(0) : 'S'; }
  function rankOf(c) { return c ? c.slice(1) : '?'; }
  function suitSym(s) { return s === 'H' ? '♥' : (s === 'D' ? '♦' : (s === 'C' ? '♣' : '♠')); }
  function isRed(s) { return s === 'H' || s === 'D'; }
  function isJoker(c) { return !!c && rankOf(c) === '★'; }
  function displayRank(c) {
    var r = rankOf(c);
    if (r === 'A' && _aceMode === 'low') return '1';
    return r;
  }
  function isLongRank(c) { return displayRank(c).length > 1; }
  function isChipMode() { return _bet === 'chip'; }
  function chipUnitVal(view) { return Math.max(1, parseInt((view && view.ante) || 10, 10) || 10); }
  /* 칩 모드 금액 → 칩 개수 표기 (30 → '3개', 나눠떨어지지 않으면 '1.5개') */
  function chipCount(amount) {
    var v = (Number(amount) || 0) / _chipVal;
    if (Math.abs(v - Math.round(v)) < 0.001) return Math.round(v) + '개';
    return (Math.round(v * 10) / 10) + '개';
  }
  function curTxt(amount) { return isChipMode() ? chipCount(amount) : String(amount); }
  /* 결과·변동 표기: 골드 '+20칩' / 칩 '칩 +2개' */
  function curSigned(amount) {
    if (!isChipMode()) return signed(amount) + '칩';
    return '칩 ' + (amount > 0 ? '+' : (amount < 0 ? '−' : '')) + chipCount(Math.abs(amount));
  }
  function curPotTxt(amount) { return isChipMode() ? ('칩 ' + chipCount(amount)) : ((amount || 0) + '칩'); }

  function cardFace(el, card, opts) {
    opts = opts || {};
    var s = suitOf(card);
    var joker = isJoker(card);
    var cls = 'ip-card face ' + (isRed(s) ? 'red' : 'black') +
      (isLongRank(card) ? ' ip-long' : '') + (joker ? ' ip-joker' : '') +
      (opts.cls ? ' ' + opts.cls : '');
    var box = el('div', cls);
    if (joker) {
      /* v1.9.2 — 조커 카드: 토이풍 광대 모자·방울·별 일러스트 (★·무늬 코너 마크 유지) */
      var jart = el('span', 'ip-joker-art');
      jart.innerHTML = (NB.jokerArt ? NB.jokerArt(s === 'H' ? 'color' : 'white') : '');
      box.appendChild(jart);
    }
    box.appendChild(el('span', 'ip-rank', displayRank(card)));
    box.appendChild(el('span', 'ip-suit', suitSym(s)));
    box.appendChild(el('span', 'ip-suit-br', suitSym(s)));
    return box;
  }
  function cardBack(el, opts) {
    opts = opts || {};
    var box = el('div', 'ip-card back' + (opts.cls ? ' ' + opts.cls : ''));
    if (opts.label) box.appendChild(el('span', 'ip-back-lbl', opts.label));
    box.appendChild(el('span', 'ip-back-star', '★'));
    return box;
  }

  var KIND_CLS = { fold: 'fold', check: 'check', call: 'call', raise: 'raise', allin: 'allin', add: 'raise' };

  /* 행동 기록 → 짧은 말풍선 문구 (실제 금액 그대로, 느낌표·괄호 없이)
     v2.3.0 — 칩 모드는 금액을 칩 개수('콜 +2개' 등)로 적는다. */
  function ipActText(a) {
    if (!a) return '';
    if (a.kind === 'fold') return T.common.fold;
    if (a.kind === 'check') return T.common.check;
    var chip = isChipMode();
    if (a.kind === 'call') return T.indian_poker.callPrefix + (chip ? chipCount(a.put || 0) : (a.put || 0));
    if (a.kind === 'add') return T.indian_poker.addPrefix + (chip ? chipCount(a.inc || 0) : (a.inc || 0));
    if (a.kind === 'raise') return T.indian_poker.raisePrefix + (chip ? chipCount(a.inc || 0) : (a.inc || 0));
    if (a.kind === 'allin') return T.indian_poker.allinPrefix + (chip ? chipCount(a.bet || a.put || 0) : (a.bet || a.put || 0));
    return '';
  }
  NB.ipActText = ipActText;

  function signed(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n); }

  /* ---------------- v2.3.0 실물 칩 던지기 도우미 ---------------- */
  function makeChipDom(cls, label) {
    var c = document.createElement('i');
    c.className = 'ip-cchip3d ' + (cls || '');
    if (label !== undefined && label !== null && label !== '') {
      var s = document.createElement('span');
      s.className = 'ip-cchip-val';
      s.textContent = String(label);
      c.appendChild(s);
    }
    return c;
  }

  /* 팟(pot) 알약 바의 화면 중심 — 칩이 날아가 안착할 목표 */
  function potCenter() {
    if (document.querySelector) {
      var t = document.querySelector('.ip-bb-pot');
      if (t && t.getBoundingClientRect) {
        var r = t.getBoundingClientRect();
        if (r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      var st = document.querySelector('.ip-stage');
      if (st && st.getBoundingClientRect) {
        var r2 = st.getBoundingClientRect();
        if (r2.width) return { x: r2.left + r2.width / 2, y: r2.top + r2.height * 0.55 };
      }
    }
    return { x: (window.innerWidth || 390) / 2, y: (window.innerHeight || 844) * 0.55 };
  }

  /* 칩이 손을 떠나 팟으로 포물선을 그리며 회전해 안착하는 오버레이 (재렌더에도 살아남는다) */
  function tossOverlay(fromRect, count) {
    if (!document || !document.body) return;
    var layer = document.createElement('div');
    layer.className = 'ip-toss-layer';
    document.body.appendChild(layer);
    var to = potCenter();
    var sx = fromRect && fromRect.width ? (fromRect.left + fromRect.width / 2) : ((window.innerWidth || 390) - 40);
    var sy = fromRect && fromRect.height ? (fromRect.top + fromRect.height / 2) : ((window.innerHeight || 844) - 150);
    var nShow = Math.max(1, Math.min(6, Math.round(count) || 1));
    for (var i = 0; i < nShow; i++) {
      var chip = makeChipDom('ip-toss-chip' + (i % 2 ? ' alt' : ''), (nShow <= 4 && count <= 6) ? String(count) : '');
      chip.style.left = sx + 'px';
      chip.style.top = sy + 'px';
      layer.appendChild(chip);
      var dx = to.x - sx + (i - (nShow - 1) / 2) * 7;
      var dy = to.y - sy + (i % 2 ? -4 : 3);
      var arc = Math.min(130, Math.max(46, Math.abs(dx) * 0.26 + 40));
      var dur = 420 + i * 26;
      var spin = (dx > 0 ? 1 : -1) * 340;
      if (chip.animate) {
        try {
          var anim = chip.animate([
            { transform: 'translate(-50%,-50%) translate(0px,0px) rotate(0deg) scale(1.14)', opacity: 0.95 },
            { transform: 'translate(-50%,-50%) translate(' + (dx * 0.5).toFixed(1) + 'px,' + (dy * 0.5 - arc).toFixed(1) + 'px) rotate(' + (spin * 0.5) + 'deg) scale(1.0)', opacity: 1, offset: 0.52 },
            { transform: 'translate(-50%,-50%) translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) rotate(' + spin + 'deg) scale(0.9)', opacity: 1 },
          ], { duration: dur, delay: i * 32, easing: 'cubic-bezier(.33,.55,.45,1)', fill: 'forwards' });
          anim.onfinish = (function (ch) { return function () { if (ch.parentNode) ch.parentNode.removeChild(ch); }; })(chip);
        } catch (e) { chip.style.opacity = '0'; }
      } else {
        chip.style.display = 'none';
      }
    }
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 980);
  }

  GAMES.indian_poker = {
    usesToyTable: true,

    init: function (ui) {
      ui._raiseOpen = false;
      ui._raiseAmt = null;
      ui._raiseKey = '';
      ui._lockAt = 0;
      ui._lastHand = null;
      ui._ipFly = null;
      ui._ipShownReveal = false;
      ui._ttActs = {};
      ui._dealAt = 0;
      ui._seenHand = 0;
      ui._ipNextAt = 0;
      ui._ipOpt = null;
      ui._chipHand = null;
      ui._chipHandKey = '';
      ui._potBounceAt = 0;
    },

    stripExtra: function (st, p, i) {
      var me = st.players ? st.players[i] : null;
      return (me ? me.chips : '') + '칩';
    },

    /* 상대 행동이 서버 fx 로 들어올 때도 짧은 말풍선 기억을 즉시 갱신 */
    fx: function (f, st) {
      var ui = NB.ui;
      if (!ui) return;
      var handKey = 'h' + (st ? st.handNo : 0);
      if (f.k === 'deal') {
        ui._dealAt = Date.now();
        ui._ttActs = {};
        ui._ipNextAt = 0;
        return;
      }
      if (f.k === 'fold' && f.seat !== undefined && f.seat !== null) {
        NB.toy.say(ui, f.seat, handKey, T.common.fold, 'fold');
      } else if (f.k === 'add' && f.seat !== undefined && f.seat !== null) {
        /* v1.8.2 — 공개 카운트다운 중 추가 베팅: '추가 +N' 말풍선 + 칩 비행 */
        var addAllin = !!f.allin;
        var addTxt = addAllin ? (T.indian_poker.allinPrefix + (isChipMode() ? chipCount(f.amount || f.put || 0) : (f.amount || f.put || 0))) : (T.indian_poker.addPrefix + (isChipMode() ? chipCount(f.inc || f.amount || 0) : (f.inc || f.amount || 0)));
        NB.toy.say(ui, f.seat, handKey, addTxt, addAllin ? 'allin' : 'add');
        ui._ipFly = { seat: f.seat, at: Date.now(), n: f.inc || f.put || f.amount || 1, kind: addAllin ? 'allin' : 'add' };
        if (isChipMode()) { try { NB.sfx.play('chipToss'); setTimeout(function () { try { NB.sfx.play('chipClink'); } catch (eCk) {} }, 400); } catch (eCt) {} }
      } else if ((f.k === 'call' || f.k === 'raise' || f.k === 'allin') && f.seat !== undefined && f.seat !== null) {
        var txt = '';
        var kind = f.k;
        if (f.k === 'call') {
          if (f.act === 'allin') {
            txt = T.indian_poker.allinPrefix + (isChipMode() ? chipCount(f.put || f.amount || 0) : (f.put || f.amount || 0));
            kind = 'allin';
          } else if (f.act === 'check' || !f.put) {
            txt = T.common.check;
            kind = 'check';
          } else {
            txt = T.indian_poker.callPrefix + (isChipMode() ? chipCount(f.put || f.amount || 0) : (f.put || f.amount || 0));
            kind = 'call';
          }
        } else if (f.k === 'raise') {
          txt = f.allin ? (T.indian_poker.allinPrefix + (isChipMode() ? chipCount(f.amount || 0) : (f.amount || 0))) : (T.indian_poker.raisePrefix + (isChipMode() ? chipCount(f.inc || f.amount || 0) : (f.inc || f.amount || 0)));
          kind = f.allin ? 'allin' : 'raise';
        } else {
          txt = T.indian_poker.allinPrefix + (isChipMode() ? chipCount(f.put || f.amount || 0) : (f.put || f.amount || 0));
        }
        NB.toy.say(ui, f.seat, handKey, txt, kind);
        ui._ipFly = { seat: f.seat, at: Date.now(), n: f.put || f.inc || f.amount || 1, kind: kind };
        if (isChipMode() && kind !== 'check') { try { NB.sfx.play('chipToss'); setTimeout(function () { try { NB.sfx.play('chipClink'); } catch (eCk2) {} }, 400); } catch (eCt2) {} }
      }
    },

    actLabel: function () { return null; },

    /* 공개 전 예고 카운트다운 패널 갱신 — 큰 숫자 · 문구 · 진행 바
       v1.9.1 — 중앙 조절 바가 열려 있을 때는 카드 위쪽 배지(⏳ Ns 후 공개)만 갱신 */
    paintRevealCd: function (st) {
      var rc = st && st.revealCountdown;
      if (!rc) return;
      var now = NB.estServerNow ? NB.estServerNow() : 0;
      var left = Math.max(0, (rc.due || 0) - now);
      var total = Math.max(0.001, rc.total || 1);
      var secs = Math.max(0, Math.ceil(left));
      var n = document.getElementById('ip-rc-num');
      if (n && n.textContent !== String(secs)) n.textContent = String(secs);
      var m = document.getElementById('ip-rc-msg');
      var mtxt = secs > 0 ? T.indian_poker.revealTail : T.indian_poker.revealNow;
      if (m && m.textContent !== mtxt) m.textContent = mtxt;
      var bg = document.getElementById('ip-rc-badge');
      if (bg) {
        var btxt = '⏳ ' + secs + 's 후 공개';
        if (bg.textContent !== btxt) bg.textContent = btxt;
      }
      var f = document.getElementById('ip-rc-fill');
      if (f && f.style) {
        var r = NB.clamp(left / total, 0, 1);
        f.style.transform = 'scaleX(' + r.toFixed(3) + ')';
      }
    },

    /* v1.7.2 — 폴드(포기) 안내 패널 카운트다운 갱신: 3 → 2 → 1초 · 마지막엔 '다음 판으로 넘어가는 중…' */
    paintFoldCd: function (st, now) {
      var secs = (st && st.resultSecs) || 0;
      if (!secs) return;
      if (now === undefined) now = NB.estServerNow ? NB.estServerNow() : 0;
      var remain = Math.max(0, Math.ceil((st.interEnd || 0) - now));
      var num = document.getElementById('ip-fold-num');
      if (num) {
        var nt = remain > 0 ? String(remain) : '';
        if (num.textContent !== nt) num.textContent = nt;
      }
      var msg = document.getElementById('ip-fold-msg');
      if (msg) {
        var mt = remain > 0 ? T.indian_poker.afterNext : T.indian_poker.nextNow;
        if (msg.textContent !== mt) msg.textContent = mt;
      }
    },

    /* v1.9.1 — 상단 ⏱ 타이머 문구: 내 턴 제한 · 카드 공개 대기 · 결과 확인 남은 시간을 초로 보여 준다 */
    clockText: function (st, room) {
      if (!st) return '–';
      var now = NB.estServerNow ? NB.estServerNow() : ((room && room.serverNow) || 0);
      if (st.phase === 'playing' && !st.handOver && st.deadline) {
        return Math.max(0, Math.ceil(st.deadline - now)) + 's';
      }
      if (st.revealCountdown) {
        return Math.max(0, Math.ceil((st.revealCountdown.due || 0) - now)) + 's';
      }
      if (st.handOver && st.interEnd) {
        return Math.max(0, Math.ceil(st.interEnd - now)) + 's';
      }
      return '–';
    },

    /* 라이브 카운트다운 갱신 — room.js tickTimer(120ms)가 매 틱 호출 */
    live: function (st, room) {
      if (!st || st.game !== 'indian_poker') return;
      var clk = document.getElementById('ip-clock');
      if (clk) {
        var ct = GAMES.indian_poker.clockText(st, room);
        if (clk.textContent !== ct) clk.textContent = ct;
      }
      if (st.revealCountdown) GAMES.indian_poker.paintRevealCd(st);
      if (!st.handOver) return;
      var now = NB.estServerNow ? NB.estServerNow() : (room && room.serverNow) || 0;
      if (document.getElementById('ip-fold-num') || document.getElementById('ip-fold-msg')) {
        GAMES.indian_poker.paintFoldCd(st, now);
      }
      var node = document.getElementById('ip-cd');
      if (!node) return;
      var secs = st.resultSecs || 0;
      if (!secs) return;
      var remain = Math.max(0, Math.ceil((st.interEnd || 0) - now));
      var txt = remain > 0 ? (remain + T.indian_poker.nextAfterSecs) : T.indian_poker.nextNow;
      if (node.textContent !== txt) node.textContent = txt;
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var handOver = !!view.handOver;
      var pending = !!view.pending && !handOver;
      var revealCd = !handOver && view.revealCountdown ? view.revealCountdown : null;
      var myTurn = view.phase === 'playing' && !handOver && !pending && !revealCd && view.turn === me;
      var myP = me !== null && me !== undefined ? players[me] : null;
      /* v2.3.0 — 이번 판의 간편 설정 3종 (카드 표기 1/A · 골드/칩 · 칩 단위) */
      _aceMode = (view.aceMode === 'low') ? 'low' : 'high';
      _bet = (view.betCurrency === 'chip') ? 'chip' : 'gold';
      _chipVal = chipUnitVal(view);
      var chipCur = isChipMode();
      var reveal = !!view.reveal && !!(view.myCard);
      var n = Math.max(1, players.length);
      var handNo = view.handNo || 0;
      var acts = view.acts || [];
      var actLog = view.actLog || [];

      /* 새 판(딜) 판별: handNo 가 바뀌면 덱에서 카드를 다시 나눠 주는 딜링 연출 */
      if (handNo !== ui._seenHand) {
        ui._seenHand = handNo;
        ui._ipNextAt = 0;
        if (handNo > 0) ui._dealAt = Date.now();
      }
      var dealFresh = ui._dealAt && (Date.now() - ui._dealAt) < 1200;

      /* v2.3.0 — 베팅 금액 파생값을 먼저 계산해 둔다 (칩 던지기·손 칩 고르기에서 공용) */
      var toCall = view.toCall || 0;
      var canRaise = !!view.canRaise;
      var mr = view.minRaise || view.ante || 10;
      var maxRaise = (view.maxRaiseBy !== undefined && view.maxRaiseBy !== null) ? Math.max(0, view.maxRaiseBy)
        : Math.max(0, (myP ? (myP.chips || 0) : 0) - toCall);

      /* ---- 칩 모드: 오른쪽 칩 스택에서 던질 칩 개수(hand)의 기본값과 범위 ---- */
      var chipModeTurn = chipCur && myTurn && !!myP;
      var chipModeReopen = chipCur && !handOver && !!revealCd && !!view.canReopen && !!myP && !myP.folded && !myP.out && (myP.chips || 0) > 0;
      var chipActive = chipModeTurn || chipModeReopen;
      var chipMaxAdd = 0, chipBase = 1, chipMin = 1, chipMax = 1;
      if (chipModeTurn) {
        chipMaxAdd = toCall + maxRaise;
        var callChips0 = Math.max(0, Math.round(toCall / _chipVal));
        var mrChips0 = Math.max(1, Math.round(mr / _chipVal));
        chipMin = Math.max(1, callChips0);
        chipBase = toCall > 0 ? Math.max(1, callChips0) : mrChips0;
        chipMax = Math.max(1, Math.floor(chipMaxAdd / _chipVal));
        if (chipMax < chipMin) chipMax = chipMin;
      } else if (chipModeReopen) {
        chipMaxAdd = (view.reopenMax !== undefined && view.reopenMax !== null) ? Math.max(0, view.reopenMax) : (myP.chips || 0);
        chipBase = Math.max(1, Math.round((view.reopenMin || _chipVal) / _chipVal));
        chipMin = 1;
        chipMax = Math.max(1, Math.floor(chipMaxAdd / _chipVal));
      }
      var chipKey = handNo + '|' + (view.seq || 0) + '|' + (chipModeReopen ? 'r' : (chipModeTurn ? 't' : 'n')) + '|' + chipMin + '|' + chipMax;
      if (ui._chipHandKey !== chipKey) {
        ui._chipHandKey = chipKey;
        ui._chipHand = null;
      }
      function stepHand(delta) {
        var cur = (ui._chipHand === null || ui._chipHand === undefined) ? chipBase : ui._chipHand;
        var nH = cur + delta;
        if (chipModeTurn) {
          var callC = Math.max(0, Math.round(toCall / _chipVal));
          var mrC = Math.max(1, Math.round(mr / _chipVal));
          if (nH < chipMin) nH = chipMin;
          if (nH > chipMax) nH = chipMax;
          if (toCall <= 0) {
            if (nH < mrC) nH = mrC;
          } else {
            var amtH = nH * _chipVal;
            if (nH > callC && amtH < chipMaxAdd && (amtH - toCall) < mr) {
              nH = delta < 0 ? Math.max(chipMin, callC) : Math.min(chipMax, callC + mrC);
            }
            if (nH < callC) nH = callC;
          }
        } else {
          nH = Math.max(1, Math.min(chipMax, nH));
        }
        ui._chipHand = nH;
        try { ctx.sfx('tap'); } catch (eSh) {}
        try { NB.haptic(8); } catch (eSh2) {}
        ctx.rerender();
      }
      var handChips = (ui._chipHand === null || ui._chipHand === undefined) ? chipBase : ui._chipHand;
      if (handChips < chipMin) handChips = chipMin;
      if (handChips > chipMax) handChips = chipMax;

      /* 쇼다운 첫 공개 순간에만 3D 플립 애니메이션 */
      var justRevealed = false;
      if (reveal && !ui._ipShownReveal) { justRevealed = true; ui._ipShownReveal = true; }
      if (!reveal && ui._ipShownReveal) ui._ipShownReveal = false;

      /* Optimistic: 방금 누른 내 행동은 서버 응답(seq 변경) 전까지 내 말풍선으로 먼저 보여 준다.
         v1.7.3 — 내가 레이즈(올인)했을 때는 서버 응답이 오기 전까지 상대의 예전 '체크' 말풍선을 함께 보여 주지 않는다.
         (레이즈는 상대의 예전 행동을 무효로 만든다 — '레이즈 +10' 옆에 낡은 '체크'가 남아 보이지 않게)
         v1.8.2 — 공개 카운트다운 중 '추가 베팅'을 누르면 즉시 카운트다운을 걷어 내고 '추가 +N' 연출을 먼저 보여 준다. */
      var opt = ui._ipOpt;
      if (opt && (opt.hand !== handNo || opt.seq !== view.seq || (Date.now() - opt.at) > 2500)) {
        opt = ui._ipOpt = null;
      }
      var reopenHold = !!(ui._ipReopenAt && ui._ipReopenAt.seq === view.seq &&
        ui._ipReopenAt.hand === handNo && (Date.now() - ui._ipReopenAt.at) < 2500);
      if (ui._ipReopenAt && !reopenHold) ui._ipReopenAt = null;
      var showRevealCd = revealCd && !reopenHold ? revealCd : null;

      /* 좌석의 행동 말풍선: 서버가 준 이번 베팅 라운드의 acts 만 믿는다.
         (acts[seat] 가 비어 있으면 = 레이즈로 리셋돼 새 응답을 기다리는 중 → 예전 말풍선 없음) */
      function bubbleFor(seat, p) {
        if (opt) {
          if (opt.seat === seat) return { text: opt.text, kind: opt.kind };
          if (opt.clearOthers) return null;
        }
        var hasActs = acts && acts.length;
        if (hasActs) {
          var a = acts[seat];
          if (a && a.hand === handNo) {
            var t = ipActText(a);
            if (t) return { text: t, kind: a.kind };
          }
          if (p && p.folded) return { text: T.common.fold, kind: 'fold' };
          return null;
        }
        var memo = NB.toy.actOf(ui, seat, 'h' + handNo);
        if (memo) return { text: memo.text, kind: memo.kind };
        if (p && p.folded) return { text: T.common.fold, kind: 'fold' };
        return null;
      }

      /* v1.7.1 — 작은 원목 이름/칩 알약 1개: [● 이름  🪙 180] (한 줄)
         v2.3.0 — 칩 모드는 금동전 대신 실물 칩 아이콘 + 'N개' */
      function namePlate(p, isMe, seat) {
        var plate = el('div', 'ip-plate' + (isMe ? ' me' : ''));
        plate.appendChild(el('span', 'ip-pdot'));
        plate.appendChild(el('span', 'ip-pname', (p && p.name ? p.name : '플레이어') + (isMe ? ' (나)' : '') + (p && p.isDealer ? ' · D' : '')));
        var chips = el('span', 'ip-pchips');
        chips.appendChild(el('span', 'ip-coin' + (chipCur ? ' ip-coin-chip' : '')));
        chips.appendChild(el('b', '', chipCur ? curTxt(p ? p.chips : 0) : String(p ? p.chips : 0)));
        plate.appendChild(chips);
        return plate;
      }

      /* 카운트다운 카드의 기본 얼굴(큰 숫자 · '후 카드 공개' · '추가 베팅 없으면' · 진행 바) */
      function fillRevealFace(box, cd) {
        var rcBig = el('div', 'ip-rc-big');
        var rcNum = el('span', 'ip-rc-num', String(Math.max(1, (cd && cd.total) || 1)));
        rcNum.setAttribute('id', 'ip-rc-num');
        rcBig.appendChild(rcNum);
        rcBig.appendChild(el('span', 'ip-rc-unit', '초'));
        box.appendChild(rcBig);
        var rcMsg = el('div', 'ip-rc-msg', T.indian_poker.revealTail);
        rcMsg.setAttribute('id', 'ip-rc-msg');
        box.appendChild(rcMsg);
        box.appendChild(el('div', 'ip-rc-sub', T.indian_poker.revealNone));
        var rcBar = el('div', 'ip-rc-bar');
        var rcFill = el('i', 'ip-rc-fill');
        rcFill.setAttribute('id', 'ip-rc-fill');
        rcBar.appendChild(rcFill);
        box.appendChild(rcBar);
      }

      var wrap = el('div', 'ip-wrap ip-fp ip-cnt-' + n + (n === 2 ? ' is-2p tt-cnt-1' : '') + (chipCur ? ' ip-cchipcur' : ''));
      board.appendChild(wrap);

      /* ---- 상단: [‹ 나가기] · [N/M] 판수 알약 · [⏱ Ns] 타이머 알약 (v1.9.1) ---- */
      var top = el('div', 'ip-top');
      var exitBtn = NB.btn.make(T.common.exit, 'ip-exit-pill', { aria: T.common.leaveAria });
      NB.press(exitBtn, function () {
        try { ctx.sfx('tap'); } catch (e) {}
        if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
      });
      top.appendChild(exitBtn);
      var roundPill = el('div', 'ip-round-pill');
      /* v1.9.6 — 끝까지 모드는 '1R', 5판/7판은 '1/5' '1/7' */
      if (view.survival) {
        roundPill.appendChild(el('b', '', (view.handNo || 1) + 'R'));
      } else {
        roundPill.appendChild(el('b', '', String(view.handNo || 1)));
        roundPill.appendChild(el('span', '', '/' + (view.rounds || 5)));
      }
      top.appendChild(roundPill);
      var clockPill = el('div', 'ip-clock-pill');
      clockPill.setAttribute('aria-label', '남은 시간');
      clockPill.appendChild(el('span', 'ip-clock-ico', '⏱'));
      var clockNum = el('b', 'ip-clock-num', GAMES.indian_poker.clockText(view));
      clockNum.setAttribute('id', 'ip-clock');
      clockPill.appendChild(clockNum);
      top.appendChild(clockPill);
      wrap.appendChild(top);

      /* ---- 1인칭 3D 스테이지 ---- */
      var stage = el('div', 'ip-stage');
      wrap.appendChild(stage);
      var scene = el('div', 'ip-scene');
      stage.appendChild(scene);
      var table = el('div', 'ip-table');
      table.appendChild(el('div', 'ip-table-inner'));
      scene.appendChild(table);

      var opps = [];
      for (var i = 0; i < players.length; i++) if (i !== me) opps.push(i);
      var posList = NB.toy.seatPositions(opps.length);
      var oppTurnNeed = 0; /* 차례인 상대가 콜해야 할 금액 (있을 때만 중앙 바 아래 한 줄) */

      opps.forEach(function (seat, oi) {
        var p = players[seat];
        var toy = NB.toy.toyOf(seat);
        var pos = posList[oi] || 'center';
        var cls = 'ip-seat ip-opp ip-pos-' + pos +
          (p.isTurn && !handOver && !pending ? ' turn' : '') +
          (p.folded ? ' folded' : '') + (p.out ? ' out' : '') + (p.allin ? ' allin' : '');
        var seatEl = el('div', cls);
        seatEl.setAttribute('data-seat', String(seat));
        seatEl.style.setProperty('--pc', toy.main);
        seatEl.style.setProperty('--pcd', toy.dark);
        seatEl.style.setProperty('--pcl', toy.light);

        var fig = el('div', 'ip-figure');
        var bust = el('div', 'ip-bust');
        var ipAva = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
        if (ipAva) bust.innerHTML = NB.avatar.svg(ipAva, { uid: 'ips' + seat, cls: 'av-bust' });
        else bust.innerHTML = NB.toy.toySvg('ip' + seat, toy);
        fig.appendChild(bust);

        if (p.card) {
          fig.appendChild(cardFace(el, p.card, {
            cls: 'ip-fhead ip-tilt-' + pos + (p.folded ? ' ip-foldcard' : '') + (justRevealed ? ' ip-flip' : ''),
          }));
        } else if (p.hasCard) {
          fig.appendChild(cardBack(el, { cls: 'ip-fhead ip-tilt-' + pos + ' ip-back-toy', q: '?' }));
        }
        seatEl.appendChild(fig);

        var fly = ui._ipFly;
        if (fly && fly.seat === seat && fly.n > 0 && (Date.now() - fly.at) < 1100) {
          var flyEl = el('div', 'ip-fly' + (chipCur ? ' ip-fly-chipmode' : ''));
          var flyN = chipCur ? Math.max(1, Math.min(5, Math.round((fly.n || 1) / _chipVal) || 1)) : 3;
          for (var fc = 0; fc < flyN; fc++) {
            var chipCls = chipCur ? ('ip-fly-chip ip-fly-cchip' + (fc % 2 ? ' alt2' : ' alt1')) : ('ip-fly-chip ' + ['coral', 'mint', 'lavender'][fc]);
            var chip = el('i', chipCls);
            chip.style.setProperty('--fd', (fc * 0.07) + 's');
            flyEl.appendChild(chip);
          }
          seatEl.appendChild(flyEl);
        }

        seatEl.appendChild(namePlate(p, false, seat));
        /* 차례 상태: 상대가 콜해야 하는 금액이 남아 있으면 중앙 바 아래 한 줄로만 알린다 */
        if (p.isTurn && !handOver && !pending && !p.out) {
          var need = Math.max(0, (view.currentBet || 0) - (p.bet || 0));
          if (need > 0) oppTurnNeed = need;
          var th = NB.toy.thinking(el, (p.bot || p.auto) ? 'think' : 'wait');
          th.className += ' ip-think';
          seatEl.appendChild(th);
        }
        var bub = bubbleFor(seat, p);
        if (bub) {
          ui._ipBubSeen = ui._ipBubSeen || {};
          var bsig = bub.text + '|' + bub.kind;
          var isNewBub = ui._ipBubSeen[seat] !== bsig;
          ui._ipBubSeen[seat] = bsig;
          var bEl = NB.toy.bubble(el, bub.text, KIND_CLS[bub.kind] || bub.kind, 'ipb' + seat);
          if (!isNewBub) bEl.classList.add('tt-still');
          seatEl.appendChild(bEl);
        } else if (ui._ipBubSeen) { delete ui._ipBubSeen[seat]; }
        scene.appendChild(seatEl);
      });

      /* ---- 테이블 중앙: 넉넉한 빈 여백 + 딱 하나의 크림 원목 알약 바 [내 N | 총 칩 N | 상대 N] ----
         (3~4인은 오른쪽이 [최고 N]) · 과한 칩 스택·베팅 배지 없음 (v1.7.1) ---- */
      var potVal = view.pot || 0;
      var myBetVal = (view.myBet !== undefined && view.myBet !== null) ? view.myBet : (myP ? (myP.bet || 0) : 0);
      var oppBetMax = 0;
      opps.forEach(function (s2) { oppBetMax = Math.max(oppBetMax, (players[s2] && players[s2].bet) || 0); });
      var pot = el('div', 'ip-center-pot');
      var barRow = el('div', 'ip-betbar');
      var bbMe = el('div', 'ip-bb ip-bb-me');
      bbMe.appendChild(el('span', 'ip-bb-lbl', chipCur ? '내 칩 ' : T.indian_poker.mineWord));
      bbMe.appendChild(el('b', 'ip-bb-val', chipCur ? curTxt(myBetVal) : String(myBetVal)));
      var bbPot = el('div', 'ip-bb ip-bb-pot');
      bbPot.appendChild(el('span', 'ip-bb-lbl', T.indian_poker.potWord));
      bbPot.appendChild(el('b', 'ip-bb-val', chipCur ? curTxt(potVal) : String(potVal)));
      var bbOp = el('div', 'ip-bb ip-bb-op');
      bbOp.appendChild(el('span', 'ip-bb-lbl', chipCur ? (n === 2 ? '상대 칩 ' : '최고 칩 ') : (n === 2 ? T.indian_poker.oppWord : T.indian_poker.bestWord)));
      bbOp.appendChild(el('b', 'ip-bb-val', chipCur ? curTxt(oppBetMax) : String(oppBetMax)));
      barRow.appendChild(bbMe);
      barRow.appendChild(bbPot);
      barRow.appendChild(bbOp);
      pot.appendChild(barRow);
      /* v2.3.0 — 칩이 팟에 안착한 직후 테이블 알약 바가 톡 튕기는 미세 바운스 */
      if (ui._potBounceAt && (Date.now() - ui._potBounceAt) < 520 && (Date.now() >= ui._potBounceAt - 90)) {
        barRow.classList.add('ip-pot-bounce');
      }
      /* 콜이 필요할 때만 바 바로 아래 작게 '콜 +N' 한 줄 — 내 차례에는 하단 [콜 +N] 버튼이
         같은 금액을 보여 주므로 중복해서 띄우지 않는다 (v1.7.1) */
      if (!myTurn && oppTurnNeed > 0) {
        pot.appendChild(el('div', 'ip-need ip-need-opp', T.indian_poker.callPrefix + (chipCur ? chipCount(oppTurnNeed) : oppTurnNeed)));
      }
      scene.appendChild(pot);

      /* ---- 중앙 알림: 폴드 알림 / 딜링 연출 / 공개 호흡 ---- */
      var logHand = actLog.filter(function (e) { return e.hand === handNo; });
      var lastAct = logHand.length ? logHand[logHand.length - 1] : null;
      if (lastAct && lastAct.kind === 'fold' && !handOver) {
        var fwho = lastAct.seat === me ? '나' : ((players[lastAct.seat] && players[lastAct.seat].name) || '?');
        var foldN = el('div', 'ip-fold-notice', fwho + ' 폴드');
        scene.appendChild(foldN);
      }
      if (dealFresh) {
        var deal = el('div', 'ip-deal');
        for (var dc = 0; dc < 3; dc++) {
          var dcb = el('i', 'ip-deal-card');
          dcb.style.setProperty('--dd', (dc * 0.09) + 's');
          dcb.style.setProperty('--dr', ((dc - 1) * 52) + 'px');
          deal.appendChild(dcb);
        }
        var dlbl = el('span', 'ip-deal-lbl', '🃏');
        deal.appendChild(dlbl);
        scene.appendChild(deal);
      } else if (pending) {
        var pn = el('div', 'ip-pending');
        pn.appendChild(NB.toy.thinking(el, 'deal'));
        scene.appendChild(pn);
      }

      /* ---- 공개 전 예고 카운트다운 카드: 큰 숫자 + '5초 후 카드 공개' (v1.8.2 초간결)
         v1.9.1 — 카운트다운 중 [레이즈(추가 베팅)] 버튼은 이 카드 바로 아래(카드 하단 테두리에 걸쳐)에,
         누르면 열리는 조절 바는 카드 안(중앙 자리)에 일반 턴 레이즈와 같은 컴포넌트로 그린다.
         버튼·조절 바는 아래 컨트롤 구간에서 cdBox 에 채운다. ---- */
      var cdBox = null;
      if (showRevealCd) {
        cdBox = el('div', 'ip-reveal-cd');
        cdBox.setAttribute('role', 'status');
        fillRevealFace(cdBox, showRevealCd);
        scene.appendChild(cdBox);
        wrap.classList.add('ip-cd-on'); /* 카운트다운 카드·레이즈 버튼이 뜨는 동안 중앙 알약 바를 아래로 비켜 놓는다 */
        try { GAMES.indian_poker.paintRevealCd(view); } catch (eRc) {}
      }

      /* ---- v2.3.0 칩 모드: 오른쪽 내 칩 스택 + 끌어서 팟으로 던지기 ---- */
      var trayEl = null;
      function inTableZone(x, y) {
        var stEl = wrap.querySelector ? wrap.querySelector('.ip-stage') : null;
        if (!stEl || !stEl.getBoundingClientRect) return false;
        var r = stEl.getBoundingClientRect();
        if (!r.width || x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
        /* 오른쪽 칩 트레이 세로 띠에서 손을 떼면 취소 (제자리에서 놓침) */
        if (x > r.right - 58 && y > r.bottom - 210) return false;
        return true;
      }

      function doThrow(chips, fromRect) {
        if (!myP) return;
        if (ui._lockAt && (Date.now() - ui._lockAt) < 480) return;
        var amt = Math.round(chips) * _chipVal;
        var payload = null, txt = '', kind = '';
        if (revealCd) {
          if (!(view.canReopen && !reopenHold)) {
            ctx.toast(T.indian_poker.chipCantThrow || '지금은 추가 베팅할 수 없어요', '', 1400);
            return;
          }
          var rmax = (view.reopenMax !== undefined && view.reopenMax !== null) ? Math.max(0, view.reopenMax) : (myP.chips || 0);
          var rmin = (view.reopenMin !== undefined && view.reopenMin !== null) ? Math.max(1, view.reopenMin) : _chipVal;
          if (amt < rmin) { ctx.toast(T.indian_poker.chipShort || '칩이 부족해요', '', 1300); return; }
          if (amt >= rmax) {
            payload = { type: 'allin' };
            txt = T.indian_poker.allinPrefix + chipCount((myP.bet || 0) + rmax);
            kind = 'allin';
            amt = rmax;
          } else {
            payload = { type: 'raise', by: amt };
            txt = T.indian_poker.addPrefix + chipCount(amt);
            kind = 'add';
          }
        } else if (myTurn) {
          if (amt < toCall) {
            ctx.toast(T.indian_poker.chipShortPrefix || '칩이 ', '', 1400);
            try { ctx.sfx('wrong'); } catch (eW) {}
            return;
          }
          var extra = amt - toCall;
          var maxTotal = toCall + maxRaise;
          if (canRaise && maxRaise > 0 && extra >= maxRaise) {
            payload = { type: 'raise', by: maxRaise };
            txt = T.indian_poker.allinPrefix + chipCount((myP.bet || 0) + toCall + maxRaise);
            kind = 'allin';
            amt = maxTotal;
          } else if (extra <= 0) {
            payload = { type: 'call' };
            txt = toCall <= 0 ? T.common.check : (T.indian_poker.callPrefix + chipCount(toCall));
            kind = toCall <= 0 ? 'check' : 'call';
            amt = toCall;
          } else if (extra < mr) {
            ctx.toast((T.indian_poker.raiseMinPrefix || '최소 ') + chipCount(toCall + mr) + (T.indian_poker.raiseMinSuffix || '부터 걸 수 있어요'), '', 1500);
            return;
          } else {
            payload = { type: 'raise', by: extra };
            txt = T.indian_poker.raisePrefix + chipCount(extra);
            kind = 'raise';
          }
        } else {
          return;
        }
        if (!payload) return;
        ui._lockAt = Date.now();
        var nowT = Date.now();
        ui._ipOpt = { seat: me, hand: handNo, seq: view.seq, text: txt, kind: kind, at: nowT,
          clearOthers: (kind === 'raise' || kind === 'allin' || kind === 'add') };
        if (revealCd) {
          ui._ipReopenAt = { seq: view.seq, hand: handNo, at: nowT, amt: amt, allin: kind === 'allin', text: txt };
        }
        NB.toy.say(ui, me, 'h' + handNo, txt, kind);
        ui._potBounceAt = nowT + 430;
        ui._chipHand = null;
        try { ctx.sfx('chipToss'); } catch (eS) {}
        try { NB.haptic(14); } catch (eS2) {}
        var nShowChips = Math.max(1, Math.round(amt / _chipVal));
        tossOverlay(fromRect || (trayEl && trayEl.getBoundingClientRect ? trayEl.getBoundingClientRect() : null), nShowChips);
        setTimeout(function () {
          try { NB.sfx.play('chipClink'); } catch (eS3) {}
          try { NB.haptic(10); } catch (eS4) {}
          try { if (NB.rerenderNow) NB.rerenderNow(); } catch (eS5) {}
        }, 470);
        ctx.send(payload);
        ctx.rerender();
      }

      if (chipCur && view.phase === 'playing' && !handOver && myP && !myP.out) {
        var trayCls = 'ip-ctray' + (chipActive ? ' active' : '') + ((!chipActive || myP.folded) ? ' dim' : '');
        trayEl = el('div', trayCls);
        trayEl.setAttribute('role', 'group');
        trayEl.setAttribute('aria-label', T.indian_poker.trayAria || '내 칩 스택');
        var trayBadge = el('div', 'ip-tray-badge');
        trayBadge.appendChild(el('span', 'ip-tray-lbl', '내 칩'));
        trayBadge.appendChild(el('b', 'ip-tray-num', curTxt(myP.chips || 0)));
        trayEl.appendChild(trayBadge);
        var stackBox = el('div', 'ip-tray-stack');
        var myChipN = Math.max(0, Math.round((myP.chips || 0) / _chipVal));
        var showN = Math.max(1, Math.min(7, myChipN || 1));
        for (var tci = 0; tci < showN; tci++) {
          var tChip = makeChipDom('ip-tray-chip' + (tci % 2 ? ' alt' : ''), (tci === showN - 1 && myChipN > 0 && chipActive) ? String(handChips) : '');
          stackBox.appendChild(tChip);
        }
        trayEl.appendChild(stackBox);
        trayEl.appendChild(el('div', 'ip-tray-hint', chipActive ? (T.indian_poker.trayHint || '끌어서 팟에 던지기') : (myP.folded ? '다이' : (T.indian_poker.trayWait || '내 차례에'))));
        scene.appendChild(trayEl);
        if (chipActive && !myP.folded) {
          (function (tEl) {
            tEl.addEventListener('pointerdown', function (ev) {
              if (ui._lockAt && (Date.now() - ui._lockAt) < 480) return;
              if (ev.preventDefault) ev.preventDefault();
              var sx0 = ev.clientX, sy0 = ev.clientY;
              var hand = el('div', 'ip-drag-hand');
              var nShowD = Math.max(1, Math.min(5, handChips));
              for (var di = 0; di < nShowD; di++) {
                hand.appendChild(makeChipDom('ip-drag-chip' + (di % 2 ? ' alt' : ''), di === nShowD - 1 ? String(handChips) : ''));
              }
              hand.style.left = sx0 + 'px';
              hand.style.top = sy0 + 'px';
              if (document.body) document.body.appendChild(hand);
              tEl.classList.add('grabbing');
              try { ctx.sfx('chipLift'); } catch (eL0) {}
              try { NB.haptic(8); } catch (eL1) {}
              var lastX = sx0, lastY = sy0;
              function onMove(mv) {
                var x = mv.clientX, y = mv.clientY;
                lastX = x; lastY = y;
                hand.style.transform = 'translate(' + (x - sx0) + 'px,' + (y - sy0) + 'px)';
                var dist = Math.sqrt((x - sx0) * (x - sx0) + (y - sy0) * (y - sy0));
                var ready = dist >= 30 && inTableZone(x, y);
                if (ready) hand.classList.add('ready'); else hand.classList.remove('ready');
              }
              function onUp(up) {
                try {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                } catch (eL2) {}
                tEl.classList.remove('grabbing');
                var ux = (up && up.clientX) || lastX, uy = (up && up.clientY) || lastY;
                var dist = Math.sqrt((ux - sx0) * (ux - sx0) + (uy - sy0) * (uy - sy0));
                var ready = dist >= 30 && inTableZone(ux, uy);
                if (hand.parentNode) hand.parentNode.removeChild(hand);
                if (ready) {
                  doThrow(handChips, { left: ux - 20, top: uy - 20, width: 40, height: 40 });
                } else {
                  try { ctx.sfx('tap'); } catch (eL3) {}
                }
              }
              try {
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              } catch (eL4) {}
            });
          })(trayEl);
        }
      }

      /* ---- 하단: 내 숨겨진 카드 + 내 이름표 ---- */
      if (myP && me !== null && me !== undefined) {
        var myToy = NB.toy.toyOf(me);
        var meCls = 'ip-seat me ip-me' + (myP.isTurn && !handOver && !pending ? ' turn' : '') +
          (myP.folded ? ' folded' : '') + (myP.out ? ' out' : '');
        var meSeat = el('div', meCls);
        meSeat.setAttribute('data-seat', String(me));
        meSeat.style.setProperty('--pc', myToy.main);
        meSeat.style.setProperty('--pcd', myToy.dark);
        meSeat.style.setProperty('--pcl', myToy.light);
        var myCard = el('div', 'ip-mycard');
        if (reveal && myP.card) {
          myCard.appendChild(cardFace(el, myP.card, { cls: 'ip-myface' + (justRevealed ? ' ip-flip' : '') }));
        } else {
          myCard.appendChild(cardBack(el, { cls: 'ip-back-toy ip-back-my', label: 'MY CARD' }));
        }
        meSeat.appendChild(myCard);
        /* v1.8.2 — 내가 추가 베팅하면 내 자리에서도 칩이 위로 날아오르는 연출 */
        var myFlyNow = ui._ipFly;
        if (myFlyNow && myFlyNow.seat === me && myFlyNow.n > 0 && (Date.now() - myFlyNow.at) < 1100) {
          var flyMe = el('div', 'ip-fly ip-fly-me');
          for (var fmc = 0; fmc < 3; fmc++) {
            var fmchip = el('i', 'ip-fly-chip ' + ['coral', 'mint', 'lavender'][fmc]);
            fmchip.style.setProperty('--fd', (fmc * 0.07) + 's');
            flyMe.appendChild(fmchip);
          }
          meSeat.appendChild(flyMe);
        }
        var meRow = el('div', 'ip-me-row');
        meRow.appendChild(namePlate(myP, true, me));
        var meBub = bubbleFor(me, myP);
        if (meBub) {
          ui._ipBubSeen = ui._ipBubSeen || {};
          var msig = meBub.text + '|' + meBub.kind;
          var meNew = ui._ipBubSeen.me !== msig;
          ui._ipBubSeen.me = msig;
          var meBEl = NB.toy.bubble(el, meBub.text, KIND_CLS[meBub.kind] || meBub.kind, 'ipbm');
          if (!meNew) meBEl.classList.add('tt-still');
          meRow.appendChild(meBEl);
        } else if (myP.isTurn && !handOver && !pending) {
          meRow.appendChild(el('span', 'ip-badge turn', '내 차례'));
        }
        meSeat.appendChild(meRow);
        stage.appendChild(meSeat);
      }

      /* ---- 결과 화면: 내 카드 + 상대 카드 + 승패 + 칩 변동 + 카운트다운/다음 판 ---- */
      if (handOver && view.handResult) {
        var res = view.handResult;
        var winners = res.winners || [];
        var deltas = res.deltas || {};

        /* ---- v1.7.2: 폴드(포기)로 판이 끝났을 때 — 화면 정중앙 최상단(z-index 30)에 3초 안내 ----
           "○○님이 포기했어요!" + "○○님이 포기해서 N초 후 다음 판으로 넘어갑니다"(3 → 2 → 1)
           + 칩 변동 한 줄(나 +20 · 상대 −20) + [다음 판 ▶] */
        if (res.reason === '모두 폴드') {
          var foldSeat = null;
          for (var lf = 0; lf < logHand.length; lf++) {
            if (logHand[lf] && logHand[lf].kind === 'fold' && logHand[lf].hand === handNo) foldSeat = logHand[lf].seat;
          }
          if (foldSeat === null || foldSeat === undefined) {
            for (var fsx = 0; fsx < players.length; fsx++) {
              if (players[fsx] && players[fsx].folded && !players[fsx].out) { foldSeat = fsx; break; }
            }
          }
          var iFolded = me !== null && me !== undefined && foldSeat === me;
          var folderName = (foldSeat !== null && foldSeat !== undefined && players[foldSeat]) ? (players[foldSeat].name || '') : '';
          var foldTitle = iFolded ? T.indian_poker.foldedTalk : (folderName ? (folderName + T.indian_poker.foldTalkSuffix) : T.indian_poker.oppFolded);
          var foldWho = iFolded ? '내가 포기해서 ' : (folderName ? (folderName + '님이 포기해서 ') : '상대가 포기해서 ');
          var foldPanel = el('div', 'ip-fold-panel');
          foldPanel.setAttribute('role', 'status');
          foldPanel.appendChild(el('div', 'ip-fold-title', foldTitle));
          var fSecs = view.resultSecs || 0;
          var fNow = NB.estServerNow ? NB.estServerNow() : 0;
          var fRemain = fSecs > 0 ? Math.max(0, Math.ceil((view.interEnd || 0) - fNow)) : 0;
          var fcd = el('div', 'ip-fold-cd');
          fcd.appendChild(el('span', 'ip-fold-who', foldWho));
          if (fSecs > 0) {
            var fnum = el('b', 'ip-fold-num', fRemain > 0 ? String(fRemain) : '');
            fnum.setAttribute('id', 'ip-fold-num');
            fcd.appendChild(fnum);
            var fmsg = el('span', 'ip-fold-msg', fRemain > 0 ? T.indian_poker.afterNext : T.indian_poker.nextNow);
            fmsg.setAttribute('id', 'ip-fold-msg');
            fcd.appendChild(fmsg);
          } else {
            var fmsg2 = el('span', 'ip-fold-msg', T.indian_poker.nextPress);
            fmsg2.setAttribute('id', 'ip-fold-msg');
            fcd.appendChild(fmsg2);
          }
          foldPanel.appendChild(fcd);
          var fdel = el('div', 'ip-fold-deltas');
          var fseq = [me].concat(opps);
          var firstDel = true;
          fseq.forEach(function (seat) {
            if (seat === null || seat === undefined) return;
            var fp = players[seat];
            if (!fp || fp.out) return;
            if (!firstDel) fdel.appendChild(el('span', 'ip-fold-dot', ' · '));
            firstDel = false;
            var fdv = deltas[String(seat)];
            if (fdv === undefined || fdv === null) fdv = 0;
            fdel.appendChild(el('span', 'ip-fold-delta' + (seat === me ? ' me' : '') + (fdv > 0 ? ' plus' : (fdv < 0 ? ' minus' : '')),
              (seat === me ? '나' : (fp.name || '?')) + ' ' + (chipCur ? curSigned(fdv) : signed(fdv))));
          });
          foldPanel.appendChild(fdel);
          var fnext = NB.btn.make(T.common.next, 'btn ip-fold-next' + (fSecs > 0 ? '' : ' primary'), {
            id: 'ip-fold-next',
            aria: T.indian_poker.nextSkip,
            onClick: function () {
              if (fnext.disabled) return;
              if (ui._ipNextAt && (Date.now() - ui._ipNextAt) < 500) return;
              ui._ipNextAt = Date.now();
              fnext.disabled = true;
              try { ctx.sfx('tap'); } catch (eFn) {}
              try { NB.haptic(12); } catch (eFn2) {}
              ctx.send({ type: 'next' });
            },
          });
          foldPanel.appendChild(fnext);
          stage.appendChild(foldPanel);
          return;
        }
        var myDelta = 0;
        if (me !== null && me !== undefined) {
          if (deltas[String(me)] !== undefined) myDelta = deltas[String(me)];
          else myDelta = ((res.shares && res.shares[String(me)]) || 0) - (myP ? myP.bet : 0);
        }
        var iWon = me !== null && me !== undefined && winners.indexOf(me) >= 0;
        var draw = winners.length > 1;
        var tone = iWon ? (draw ? 'draw' : 'win') : 'lose';
        var panel = el('div', 'ip-res-panel ' + tone);
        panel.setAttribute('role', 'status');

        var headTxt;
        if (!winners.length) headTxt = '무효 판';
        else if (iWon && draw) headTxt = '🤝 무승부 · 판돈 나눔 ' + curSigned(myDelta);
        else if (iWon) headTxt = '🏆 승리! ' + curSigned(myDelta);
        else if (draw) headTxt = '🤝 무승부 · ' + curSigned(myDelta);
        else headTxt = '😣 패배 ' + curSigned(myDelta);
        panel.appendChild(el('div', 'ip-res-title', headTxt));

        var winNames = winners.map(function (s) { return (players[s] && players[s].name) || '?'; }).join(', ');
        var reasonTxt = res.reason === '모두 폴드'
          ? (winNames ? winNames + ' 승 (폴드)' : '모두 폴드')
          : (winNames ? '쇼다운 · ' + winNames + ' 최고 카드 +' + curPotTxt(res.pot || 0) : (res.reason || ''));
        panel.appendChild(el('div', 'ip-res-reason', reasonTxt));

        var cardRow = el('div', 'ip-res-cards');
        function addResCard(label, card, isMeCard, folded) {
          var cell = el('div', 'ip-res-cell' + (isMeCard ? ' me' : '') + (folded ? ' folded' : ''));
          var cbox = el('div', 'ip-res-cardbox');
          if (card) cbox.appendChild(cardFace(el, card, { cls: 'ip-res-face' }));
          else cbox.appendChild(cardBack(el, {}));
          cell.appendChild(cbox);
          cell.appendChild(el('span', 'ip-res-who', label));
          cardRow.appendChild(cell);
        }
        if (myP) addResCard('나', view.myCard || (myP.card || null), true, !!myP.folded);
        opps.forEach(function (seat, oi) {
          var p = players[seat];
          if (p.out) return;
          addResCard(p.name || ('플레이어 ' + (oi + 1)), p.card || null, false, !!p.folded);
        });
        panel.appendChild(cardRow);

        var deltaRow = el('div', 'ip-res-deltas');
        [me].concat(opps).forEach(function (seat, idx) {
          if (seat === null || seat === undefined) return;
          var p = players[seat];
          if (!p || p.out) return;
          var dv = deltas[String(seat)];
          if (dv === undefined) dv = 0;
          var dEl = el('span', 'ip-res-delta' + (seat === me ? ' me' : '') + (dv > 0 ? ' plus' : (dv < 0 ? ' minus' : '')),
            (seat === me ? '나' : (p.name || '?')) + ' ' + curSigned(dv));
          deltaRow.appendChild(dEl);
        });
        panel.appendChild(deltaRow);

        var foot = el('div', 'ip-res-foot');
        var secs = view.resultSecs || 0;
        var cdTxt = '';
        if (secs > 0) {
          var nowS = NB.estServerNow ? NB.estServerNow() : 0;
          var remain = Math.max(0, Math.ceil((view.interEnd || 0) - nowS));
          cdTxt = remain > 0 ? (remain + T.indian_poker.nextAfterSecs) : T.indian_poker.nextNow;
        } else {
          cdTxt = T.indian_poker.nextNeedBtn;
        }
        var cd = el('span', 'ip-cd', cdTxt);
        cd.setAttribute('id', 'ip-cd');
        foot.appendChild(cd);

        var nextBtn = NB.btn.make(secs > 0 ? T.common.next : T.common.nextShort, 'btn ip-next-btn' + (secs > 0 ? '' : ' primary'), {
          id: 'ip-next',
          onClick: function () {
            if (nextBtn.disabled) return;
            if (ui._ipNextAt && (Date.now() - ui._ipNextAt) < 500) return;
            ui._ipNextAt = Date.now();
            nextBtn.disabled = true;
            try { ctx.sfx('tap'); } catch (e) {}
            try { NB.haptic(12); } catch (e2) {}
            ctx.send({ type: 'next' });
          },
        });
        foot.appendChild(nextBtn);
        panel.appendChild(foot);

        stage.appendChild(panel);
      }

      /* ---- 컨트롤 ---- */
      if (view.phase !== 'playing') return;
      if (handOver) return;
      if (pending) return;

      /* v1.8.3 — 하단 컨트롤 초간단 2단 구조
         1단: [폴드·포기] [체크 / 콜 +N] [레이즈·추가베팅] 딱 3개
         2단: 레이즈를 누르면 [-10] 금액 [+10] · [올인] · [‹ 뒤로] [N 베팅] 조절 바가 열린다.
         (공개 카운트다운 중에는 하단이 아니라 중앙 카운트다운 카드 안팎에 같은 버튼·같은 조절 바로 그린다 — 아래 revealCd 분기)
         판/차례(seq)/모드가 바뀌면 2단은 저절로 닫힌다. */
      var raiseMode = revealCd ? 'reopen' : (myTurn ? 'turn' : null);
      var raiseKey = handNo + '|' + (view.seq || 0) + '|' + (raiseMode || 'none');
      if (ui._raiseKey !== raiseKey) {
        ui._raiseKey = raiseKey;
        ui._raiseOpen = false;
        ui._raiseAmt = null;
      }

      /* 칩 단위: 앤티(기본 10) → [-10] [+10] (앤티 5면 -5/+5 · 앤티 20이면 -20/+20) */
      var unit = Math.max(1, parseInt(view.ante || 10, 10) || 10);

      function adjSfx(kind) { try { ctx.sfx(kind || 'tap'); } catch (eAd) {} }
      function adjHaptic() { try { NB.haptic(12); } catch (eAd2) {} }

      /* 2단 레이즈 조절 바 — o = { min, max, onConfirm }
         v2.3.0 — 칩 모드에서는 금액을 칩 개수 단위(1개씩)로 보여 주고 확정 시 실제 금액으로 돌려준다. */
      function buildAdjustPanel(panel, o) {
        var scale = chipCur ? _chipVal : 1;
        var maxAmt = Math.max(1, Math.round((o.max || 1) / scale));
        var minAmt = Math.max(1, Math.round((o.min || 1) / scale));
        var lo = Math.min(minAmt, maxAmt);
        var step = chipCur ? 1 : unit;
        var amt = (ui._raiseAmt === null || ui._raiseAmt === undefined || isNaN(ui._raiseAmt)) ? lo : Math.round(ui._raiseAmt);
        if (amt < lo) amt = lo;
        if (amt > maxAmt) amt = maxAmt;
        ui._raiseAmt = amt;

        function setAmt(v) {
          var nv = NB.clamp(v, lo, maxAmt);
          if (nv === ui._raiseAmt) return;
          ui._raiseAmt = nv;
          adjSfx('tap');
          ctx.rerender();
        }
        function amtShow(a) { return chipCur ? (a + '개') : String(a); }

        /* 숫자 조절 줄: [-10] · 큰 현재 금액 숫자 · [+10] (칩 모드는 [-1] · 'N개' · [+1]) */
        var numRow = el('div', 'ip-adj-row ip-adj-num');
        var minus = NB.btn.make('-' + step, 'btn chip ip-adj-btn ip-adj-minus', {
          aria: step + T.indian_poker.chipMinusSuffix,
          disabled: amt <= lo,
          onClick: function () { if (minus.disabled) return; setAmt(amt - step); },
        });
        numRow.appendChild(minus);
        var valBox = el('div', 'ip-adj-val');
        valBox.setAttribute('role', 'status');
        valBox.setAttribute('aria-live', 'polite');
        var valEl = el('b', 'ip-adj-amt', amtShow(amt));
        valEl.setAttribute('id', 'ip-adj-amt');
        valBox.appendChild(valEl);
        numRow.appendChild(valBox);
        var plus = NB.btn.make('+' + step, 'btn chip ip-adj-btn ip-adj-plus', {
          aria: step + T.indian_poker.chipPlusSuffix,
          disabled: amt >= maxAmt,
          onClick: function () { if (plus.disabled) return; setAmt(amt + step); },
        });
        numRow.appendChild(plus);
        /* v1.9.1 — [+30] 제거: 맨 오른쪽에 [올인] 하나만 */
        var qAll = NB.btn.make(T.common.allin, 'btn chip ip-raise-chip ip-adj-allin allin', {
          aria: T.indian_poker.allinAria,
          disabled: amt >= maxAmt,
          onClick: function () { if (qAll.disabled) return; setAmt(maxAmt); },
        });
        numRow.appendChild(qAll);
        panel.appendChild(numRow);

        /* 확정 줄: [‹ 뒤로] · [N 베팅] (올인이면 [올인 베팅]) */
        var footRow = el('div', 'ip-adj-row ip-adj-foot');
        var back = NB.btn.make(T.indian_poker.back, 'btn ip-adj-back', {
          aria: T.indian_poker.backAria,
          onClick: function () {
            adjSfx('tap');
            ui._raiseOpen = false;
            ui._raiseAmt = null;
            ctx.rerender();
          },
        });
        footRow.appendChild(back);
        var isAll = amt >= maxAmt;
        var confirmLabel = isAll ? T.indian_poker.allinBet : (chipCur ? (amt + '개 베팅') : (amt + T.indian_poker.betSuffix));
        var confirm = NB.btn.make(confirmLabel, 'btn ip-adj-confirm' + (isAll ? ' allin' : ''), {
          id: 'ip-adj-confirm',
          data: { amt: amt, allin: isAll ? '1' : '0' },
          aria: isAll ? T.indian_poker.allinConfirmAria : (amt + T.indian_poker.chipBetConfirmSuffix),
          onClick: function () {
            if (confirm.disabled) return;
            o.onConfirm(amt * scale, isAll, panel);
          },
        });
        footRow.appendChild(confirm);
        panel.appendChild(footRow);
        return confirm;
      }

      if (revealCd) {
        /* v1.9.1 — 카운트다운 중에는 하단 #controls 를 비운다.
           ① 닫힘: 카운트다운 카드 바로 아래에 [레이즈(추가 베팅)] 버튼 하나(카드 하단 테두리에 걸쳐).
           ② 열림: 누르면 일반 턴 레이즈와 100% 같은 buildAdjustPanel() 조절 바(.ip-ctrl-adjust)를
              같은 중앙 카운터 카드 안에 그린다. 카드 위쪽에는 작은 '⏳ Ns 후 공개' 배지만 남는다.
           ③ [N 베팅] 확정 순간 즉시 카운트다운 취소 + '추가 +N' 말풍선 + 칩 비행 + 베팅 재개 */
        if (!cdBox) return; /* 낙관 확정 직후(서버 응답 대기)에는 카드·버튼 모두 숨김 */
        if (!myP || myP.folded || myP.out) {
          try { GAMES.indian_poker.paintRevealCd(view); } catch (eRc0) {}
          return;
        }
        var canAny = !!view.canReopen && !reopenHold && !(ui._lockAt && (Date.now() - ui._lockAt) < 500);
        function lockReopen() {
          ui._lockAt = Date.now();
          NB.btn.lockAll(cdBox);
        }
        function reopenNow(amt, isAllin) {
          if (ui._lockAt && (Date.now() - ui._lockAt) < 500) return;
          lockReopen();
          var totalBet = (myP.bet || 0) + amt;
          var rtxt = isAllin ? (T.indian_poker.allinPrefix + (chipCur ? chipCount(totalBet) : totalBet))
            : (T.indian_poker.addPrefix + (chipCur ? chipCount(amt) : amt));
          var rkind = isAllin ? 'allin' : 'add';
          ui._ipReopenAt = { seq: view.seq, hand: handNo, at: Date.now(), amt: amt, allin: isAllin, text: rtxt };
          ui._ipOpt = { seat: me, hand: handNo, seq: view.seq, text: rtxt, kind: rkind, at: Date.now(), clearOthers: true };
          if (!chipCur) ui._ipFly = { seat: me, at: Date.now(), n: amt, kind: rkind };
          NB.toy.say(ui, me, 'h' + handNo, rtxt, rkind);
          ui._raiseOpen = false;
          ui._raiseAmt = null;
          ui._chipHand = null;
          if (chipCur) {
            ui._potBounceAt = Date.now() + 430;
            tossOverlay(cdBox && cdBox.getBoundingClientRect ? cdBox.getBoundingClientRect() : null, Math.max(1, Math.round(amt / _chipVal)));
          }
          adjSfx(chipCur ? 'chipToss' : 'place');
          adjHaptic();
          ctx.rerender();
          ctx.send({ type: isAllin ? 'allin' : 'raise', by: amt });
        }
        if (ui._raiseOpen && canAny && (myP.chips || 0) > 0) {
          /* ② 중앙 조절 바: 같은 카드가 '⏳ Ns 후 공개' 배지 + 일반 턴과 같은 .ip-ctrl-adjust 로 바뀐다 */
          clear(cdBox);
          cdBox.className = 'ip-reveal-cd ip-reveal-cd-adj';
          var rcBadge = el('span', 'ip-rc-badge');
          rcBadge.setAttribute('id', 'ip-rc-badge');
          cdBox.appendChild(rcBadge);
          var rcAdj = el('div', 'ip-ctrl ip-ctrl-adjust');
          buildAdjustPanel(rcAdj, {
            min: view.reopenMin || unit,
            max: (view.reopenMax !== undefined && view.reopenMax !== null) ? Math.max(0, view.reopenMax) : (myP.chips || 0),
            onConfirm: function (amt, isAllin) { reopenNow(amt, isAllin); },
          });
          cdBox.appendChild(rcAdj);
          try { GAMES.indian_poker.paintRevealCd(view); } catch (eRc1) {}
          return;
        }
        /* ① 닫힘: 카드 하단 테두리에 걸친 [레이즈(추가 베팅)] 버튼 */
        cdBox.classList.add('ip-cd-has-raise');
        var rcCtrl = el('div', 'ip-ctrl ip-ctrl-reopen ip-cd-ctl');
        var rrow2 = el('div', 'ip-reopen-row ip-reopen-single');
        var openBtn = NB.btn.make(chipCur ? (T.indian_poker.btnChipAdd || '칩 더 던지기') : T.indian_poker.btnRaise, 'btn ip-btn ip-btn-raise ip-reopen-btn', {
          disabled: !canAny || (myP.chips || 0) <= 0,
          aria: T.indian_poker.raiseAria,
          onClick: function () {
            if (openBtn.disabled) return;
            adjSfx('tap');
            ui._raiseOpen = true;
            var rmax = (view.reopenMax !== undefined && view.reopenMax !== null) ? view.reopenMax : (myP.chips || 0);
            ui._raiseAmt = chipCur
              ? NB.clamp(Math.max(1, Math.round((view.reopenMin || _chipVal) / _chipVal)), 1, Math.max(1, Math.floor(rmax / _chipVal)))
              : NB.clamp(Math.max(1, view.reopenMin || unit), 1, Math.max(1, rmax));
            ctx.rerender();
          },
        });
        rrow2.appendChild(openBtn);
        rcCtrl.appendChild(rrow2);
        cdBox.appendChild(rcCtrl);
        try { GAMES.indian_poker.paintRevealCd(view); } catch (eRc2) {}
        return;
      }
      if (!myTurn) {
        if (ui._raiseOpen) { ui._raiseOpen = false; ui._raiseAmt = null; }
        return;
      }
      if (!myP) return;

      /* ---- v2.3.0 칩 모드 하단: 1줄 [다이] [체크/콜 칩N개] [올인] · 2줄 [−1] [던질 칩 N개] [+칩] [칩 N개 던지기] ---- */
      if (chipCur) {
        if (ui._raiseOpen) { ui._raiseOpen = false; ui._raiseAmt = null; }
        var chipCtrl = el('div', 'ip-ctrl ip-ctrl-main ip-ctrl-chip');
        var chipRow = el('div', 'ip-btns ip-btns3');
        var dieBtn = NB.btn.make(T.indian_poker.chipDie || '다이', 'btn ip-btn ip-btn-fold', {
          aria: T.indian_poker.foldAria,
          onClick: function () {
            if (dieBtn.disabled || !lock(chipCtrl)) return;
            optimistic(T.common.fold, 'fold');
            ctx.send({ type: 'fold' });
          },
        });
        chipRow.appendChild(dieBtn);
        var callLabelC = toCall <= 0 ? T.indian_poker.btnCheck
          : ((toCall >= (myP.chips || 0) ? T.indian_poker.btnCallAllin : T.indian_poker.btnCall) + ' 칩 ' + chipCount(toCall));
        var callBtnC = NB.btn.make(callLabelC, 'btn ip-btn ' + (toCall <= 0 ? 'ip-btn-check' : 'ip-btn-call'), {
          aria: toCall <= 0 ? T.indian_poker.btnCheck : (T.indian_poker.callPrefix + chipCount(toCall)),
          onClick: function () {
            if (callBtnC.disabled || !lock(chipCtrl)) return;
            if (toCall > 0) {
              ui._potBounceAt = Date.now() + 430;
              var fromR = callBtnC.getBoundingClientRect ? callBtnC.getBoundingClientRect() : null;
              tossOverlay(fromR, Math.max(1, Math.round(toCall / _chipVal)));
              try { ctx.sfx('chipToss'); } catch (eC0) {}
              setTimeout(function () { try { NB.sfx.play('chipClink'); } catch (eC1) {} }, 430);
            }
            optimistic(toCall <= 0 ? T.common.check : (T.indian_poker.callPrefix + chipCount(toCall)), toCall <= 0 ? 'check' : 'call');
            ctx.send({ type: 'call' });
          },
        });
        chipRow.appendChild(callBtnC);
        var canAllinC = (canRaise && maxRaise > 0) || (toCall > 0 && (myP.chips || 0) > 0);
        var allinBtnC = NB.btn.make(T.common.allin, 'btn ip-btn ip-btn-raise ip-allin-btn', {
          disabled: !canAllinC,
          aria: T.indian_poker.allinAria,
          onClick: function () {
            if (allinBtnC.disabled || !lock(chipCtrl)) return;
            if (canRaise && maxRaise > 0) {
              var totalAll = (myP.bet || 0) + toCall + maxRaise;
              ui._potBounceAt = Date.now() + 430;
              tossOverlay(allinBtnC.getBoundingClientRect ? allinBtnC.getBoundingClientRect() : null, Math.max(1, Math.round((toCall + maxRaise) / _chipVal)));
              try { ctx.sfx('chipToss'); } catch (eA0) {}
              setTimeout(function () { try { NB.sfx.play('chipClink'); } catch (eA1) {} }, 430);
              optimistic(T.indian_poker.allinPrefix + chipCount(totalAll), 'allin');
              ctx.send({ type: 'raise', by: maxRaise });
            } else {
              optimistic(T.indian_poker.allinPrefix + chipCount(myP.bet || 0), 'allin');
              ctx.send({ type: 'call' });
            }
          },
        });
        chipRow.appendChild(allinBtnC);
        chipCtrl.appendChild(chipRow);

        var handRow = el('div', 'ip-handrow');
        var tcChips = Math.max(0, Math.round(toCall / _chipVal));
        var minHandC = toCall > 0 ? Math.max(1, tcChips) : Math.max(1, Math.round(mr / _chipVal));
        var minusB = NB.btn.make('−1', 'btn chip ip-hand-btn ip-hand-minus', {
          aria: T.indian_poker.handMinusAria || '칩 1개 빼기',
          disabled: handChips <= minHandC,
          onClick: function () { if (minusB.disabled) return; stepHand(-1); },
        });
        handRow.appendChild(minusB);
        var handPill = el('div', 'ip-hand-pill');
        handPill.appendChild(el('span', 'ip-hand-lbl', T.indian_poker.handLbl || '던질 칩'));
        var handNum = el('b', 'ip-hand-num', handChips + '개');
        handNum.setAttribute('id', 'ip-hand-num');
        handPill.appendChild(handNum);
        handRow.appendChild(handPill);
        var plusB = NB.btn.make('+칩', 'btn chip ip-hand-btn ip-hand-plus', {
          aria: T.indian_poker.handPlusAria || '칩 1개 더하기',
          disabled: handChips >= chipMax,
          onClick: function () { if (plusB.disabled) return; stepHand(1); },
        });
        handRow.appendChild(plusB);
        var throwB = NB.btn.make((T.indian_poker.throwPrefix || '칩 ') + handChips + (T.indian_poker.throwSuffix || '개 던지기'), 'btn ip-hand-throw', {
          id: 'ip-throw-btn',
          aria: T.indian_poker.throwAria || '고른 칩을 팟에 던지기',
          onClick: function () {
            if (throwB.disabled) return;
            var rB = throwB.getBoundingClientRect ? throwB.getBoundingClientRect() : null;
            doThrow(handChips, rB);
          },
        });
        handRow.appendChild(throwB);
        chipCtrl.appendChild(handRow);
        controls.appendChild(chipCtrl);
        return;
      }

      /* 2단: 레이즈 조절 바 */
      if (ui._raiseOpen && canRaise && maxRaise > 0) {
        var adjCtrl = el('div', 'ip-ctrl ip-ctrl-adjust');
        buildAdjustPanel(adjCtrl, {
          min: mr,
          max: maxRaise,
          onConfirm: function (amt, isAllin) {
            if (ui._lockAt && (Date.now() - ui._lockAt) < 500) return;
            ui._lockAt = Date.now();
            ui._raiseOpen = false;
            ui._raiseAmt = null;
            var txt = isAllin ? (T.indian_poker.allinPrefix + ((myP.bet || 0) + toCall + amt)) : (T.indian_poker.raisePrefix + amt);
            optimistic(txt, isAllin ? 'allin' : 'raise');
            ctx.send({ type: 'raise', by: amt });
          },
        });
        controls.appendChild(adjCtrl);
        return;
      }
      if (ui._raiseOpen) { ui._raiseOpen = false; ui._raiseAmt = null; }

      /* 1단: 딱 3개 — [폴드(포기)] [체크 / 콜 +N] [레이즈(추가 베팅)] (v1.9.1 괄호 표기) */
      var ctrl = el('div', 'ip-ctrl ip-ctrl-main');
      var row = el('div', 'ip-btns ip-btns3');

      var foldBtn = NB.btn.make(T.indian_poker.btnFold, 'btn ip-btn ip-btn-fold', {
        aria: T.indian_poker.foldAria,
        onClick: function () {
          if (foldBtn.disabled || !lock(ctrl)) return;
          optimistic(T.common.fold, 'fold');
          ctx.send({ type: 'fold' });
        },
      });
      row.appendChild(foldBtn);

      var callLabel = toCall <= 0 ? T.indian_poker.btnCheck
        : ((toCall >= (myP.chips || 0) ? T.indian_poker.btnCallAllin : T.indian_poker.btnCall) + ' +' + toCall);
      var callBtn = NB.btn.make(callLabel, 'btn ip-btn ' + (toCall <= 0 ? 'ip-btn-check' : 'ip-btn-call'), {
        aria: toCall <= 0 ? T.indian_poker.btnCheck : (T.indian_poker.callPrefix + toCall),
        onClick: function () {
          if (callBtn.disabled || !lock(ctrl)) return;
          optimistic(toCall <= 0 ? T.common.check : (T.indian_poker.callPrefix + toCall), toCall <= 0 ? 'check' : 'call');
          ctx.send({ type: 'call' });
        },
      });
      row.appendChild(callBtn);

      var raiseBtn = NB.btn.make(T.indian_poker.btnRaise, 'btn ip-btn ip-btn-raise', {
        disabled: !canRaise,
        aria: T.indian_poker.raiseAria,
        onClick: function () {
          if (raiseBtn.disabled) return;
          adjSfx('tap');
          ui._raiseOpen = true;
          ui._raiseAmt = NB.clamp(Math.max(1, mr), 1, Math.max(1, maxRaise));
          ctx.rerender();
        },
      });
      row.appendChild(raiseBtn);

      ctrl.appendChild(row);
      controls.appendChild(ctrl);

      /* Optimistic: 누르는 즉시 내 말풍선·사운드·진동·눌림을 먼저 보여 준다 */
      function optimistic(text, kind) {
        ui._ipOpt = { seat: me, hand: handNo, seq: view.seq, text: text, kind: kind, at: Date.now(),
          clearOthers: (kind === 'raise' || kind === 'allin' || kind === 'add') };
        NB.toy.say(ui, me, 'h' + handNo, text, kind);
        try { ctx.sfx(kind === 'fold' ? 'tap' : (kind === 'check' ? 'tap' : (isChipMode() ? 'chipToss' : 'place'))); } catch (e) {}
        try { NB.haptic(12); } catch (e2) {}
        ctx.rerender();
      }

      function lock(scope) {
        if (ui._lockAt && (Date.now() - ui._lockAt) < 500) return false;
        ui._lockAt = Date.now();
        NB.btn.lockAll(scope || ctrl);
        return true;
      }
    },
  };
})();
