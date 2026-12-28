/* 미니멀 테이블 — 다빈치 코드 (Da Vinci Code) · 우드 토이 테이블 (v1.7)
   - 총 26장: 검정 0~11 + 검정 조커(─), 흰색 0~11 + 흰색 조커(─). 조커는 어느 자리에나 놓을 수 있다.
   - 중앙의 두꺼운 덱 UI 를 완전히 없애고 그 공간을 상대 타일·내 타일에 쓴다.
   - 뽑기: 내 타일 바로 위 작은 알약 두 개 [흰 뽑기 N] [검 뽑기 N] — 내 차례 뽑기 단계에서 누르면 바로 뽑힌다.
   - 뽑은 타일(숫자·조커 모두)은 놓을 수 있는 자리 전부에 빛나는 [+] 슬롯을 보여 주고 직접 탭해 끼운다.
     조커는 맨 앞~맨 뒤 모든 자리, 숫자는 정렬을 지키는 자리(옆에 조커가 있으면 조커 양옆 모두).
   - 처음 손패에 조커가 있으면 자기 차례 첫 T.davinci.jokerPlace 단계에서 위치를 고른다.
   - 상대가 타일을 끼우면 위에서 그 자리로 날아와 꽂히는 연출 + NEW 하이라이트(숫자는 숨김, 색만 보임). */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  function tileIsJoker(t) { return t === 'BJ' || t === 'WJ'; }
  function tileNum(t) {
    if (t === null || t === undefined || t === '') return null;
    if (tileIsJoker(t)) return null;
    var n = parseInt(String(t).slice(1), 10);
    return isNaN(n) ? null : n;
  }
  function tileCls(t) {
    if (t === null || t === undefined) return 'j';
    return t.charAt(0) === 'B' ? 'b' : 'w';
  }
  function tileLabel(t) {
    if (tileIsJoker(t)) return '─';
    var n = tileNum(t);
    return n === null ? '─' : String(n);
  }
  function guessLabel(num) { return num === 'J' ? '조커' : String(num); }

  /* ---------- v1.7.2 — 타일 줄은 무조건 한 줄 + 컨테이너 안 (화면 밖으로 절대 넘치지 않는다) ----------
     타일 줄(.dv-rack)의 실제 컨테이너 폭(= 좌석 폭 · 내 타일 상자 안쪽 폭)을 그대로 넘겨받아
     그 안에서 타일 nTiles 장 + 놓기 슬롯 nSlots 개가 한 줄로 들어가도록
     타일 폭·높이·글자 크기·간격·슬롯 폭을 장수에 따라 자동으로 줄인다.
     (v1.7.1 은 화면 전체 폭을 기준으로 계산해 좁은 좌석/패딩 안에서 줄이 밀려났다 →
      이제는 좌석·상자 폭을 기준으로 계산하고, CSS flex(1 1 0) 가 남는 폭도 스스로 나눠 갖는다.) */
  var DV_SLOT_RATIO = 0.5; /* 놓기 슬롯 폭 = 타일 폭의 절반 */
  var DV_RACK_PAD = 8;     /* .dv-rack 좌우 padding 4px × 2 (border-box 안쪽 여백) */
  var DV_WRAP_PAD = 28;    /* .tt-dv 좌우 padding 14px × 2 (화면 가장자리 여백) */
  var DV_ME_INSET = 8;     /* .dv-me 좌우 padding 4px × 2 */
  var DV_TILE_CAP = 48;    /* CSS max-width 상한과 같은 값 — 타일은 이보다 커지지 않는다 */

  /* 남은 시간을 00:45 형식으로 */
  function dvClock(sec) {
    var s = Math.max(0, Math.ceil(sec || 0));
    var m = Math.floor(s / 60), r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function dvBoardAvail() {
    var b = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById('board') : null;
    var cw = (b && b.clientWidth) ? b.clientWidth : 0;
    if (!cw) {
      var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 390;
      cw = Math.max(280, vw - 20);
    }
    /* .tt-dv 좌우 padding(14px×2)을 뺀 실제 타일 줄 폭 */
    return Math.min(Math.max(220, cw - DV_WRAP_PAD), 560);
  }

  function dvRowLayout(nTiles, nSlots, avail, base) {
    var n = nTiles + nSlots;
    if (n <= 0 || !(avail > 0)) return null;
    base = base || {};
    var baseW = base.w || 52, baseH = base.h || 70, baseFs = base.fs || 29;
    var baseFsh = base.fsHidden || Math.round(baseFs * 0.76);
    var baseGap = base.gap || 4;
    var denom = nTiles + nSlots * DV_SLOT_RATIO;
    function solve(gap) { return (avail - gap * (n - 1)) / denom; }
    var gap = baseGap;
    var tw = Math.min(baseW, solve(gap));
    if (tw < baseW * 0.72 && gap > 3) { gap = 3; tw = Math.min(baseW, solve(gap)); }
    if (tw < baseW * 0.5 && gap > 2) { gap = 2; tw = Math.min(baseW, solve(gap)); }
    tw = Math.max(4, Math.floor(tw * 10) / 10);
    var sw = nSlots > 0 ? Math.max(2, Math.floor(tw * DV_SLOT_RATIO * 10) / 10) : 0;
    var total = Math.round((nTiles * tw + nSlots * sw + (n - 1) * gap) * 10) / 10;
    /* 반올림으로 한 줄 폭을 아주 살짝 넘으면 타일 폭을 미세하게 줄여 avail 이하를 보장 */
    for (var guard = 0; total > avail && guard < 60; guard++) {
      tw = Math.max(4, Math.floor((tw - 0.1) * 10) / 10);
      if (nSlots > 0) sw = Math.max(2, Math.floor(tw * DV_SLOT_RATIO * 10) / 10);
      total = Math.round((nTiles * tw + nSlots * sw + (n - 1) * gap) * 10) / 10;
    }
    var scale = Math.max(0.25, tw / baseW);
    var th = Math.round(baseH * (tw / baseW) * 10) / 10;
    var fs = Math.max(8, Math.round(baseFs * scale));
    var fsh = Math.max(8, Math.round(baseFsh * scale));
    return { n: n, tw: tw, th: th, sw: sw, fs: fs, fsh: fsh, gap: gap, total: total };
  }

  /* outerAvail = 이 줄이 놓이는 컨테이너의 실제 안쪽 폭(px).
     줄의 padding(좌우 4px)을 뺀 inner 폭으로 타일을 계산하고,
     줄 자체의 폭도 outerAvail 을 넘지 않게 맞춘다. (CSS 의 max-width:100% · flex shrink 가 이중 안전장치) */
  function dvApplyRackLayout(rackEl, nTiles, nSlots, outerAvail, base) {
    var outer = Math.max(40, outerAvail);
    var inner = Math.max(40, outer - DV_RACK_PAD);
    var m = dvRowLayout(nTiles, nSlots, inner, base);
    if (rackEl && rackEl.style && rackEl.style.setProperty) {
      rackEl.style.setProperty('--dv-n', String(nTiles + nSlots));
      rackEl.style.setProperty('--dv-nt', String(nTiles));
      rackEl.style.setProperty('--dv-ns', String(nSlots));
      if (m) {
        rackEl.style.setProperty('--dv-gap', m.gap + 'px');
        rackEl.style.setProperty('--dv-tw', m.tw + 'px');
        rackEl.style.setProperty('--dv-th', m.th + 'px');
        rackEl.style.setProperty('--dv-sw', m.sw + 'px');
        rackEl.style.setProperty('--dv-fs', m.fs + 'px');
        rackEl.style.setProperty('--dv-fsh', m.fsh + 'px');
        rackEl.style.setProperty('--dv-sfs', Math.max(8, Math.round(m.sw * 0.72)) + 'px');
      }
      rackEl.style.width = Math.floor(outer) + 'px';
    }
    return m;
  }

  /* v1.7.3 — 틀린 추리를 맞은 타일 바로 위에 작은 빨간 반투명 말풍선으로 보여 준다.
     (중앙 오답 패널 제거). 문구는 '✗ 7 아님' / '✗ 조커 아님', 값이 없으면 '✗ 오답'. */
  function dvWrongText(pen) {
    var g = pen ? pen.guess : null;
    if (g === null || g === undefined) return '✗ 오답';
    var gl = (g === 'J' || g === 'j' || g === '조커' || g === true) ? '조커' : String(g);
    return '✗ ' + gl + ' 아님';
  }

  /* v1.8.3 — 말풍선을 wrap 기준 절대 좌표에 놓는다.
     · 말풍선은 wrap 직계 자식 + z-index 999 (타일·dv-hot-badge·연출보다 항상 위).
     · 지목한 타일은 틀린 추리 순간 .dv-hot.miss + .dv-shake 로 위로 4px 올라오고(translateY(-4px)),
       바깥 링 6px + 위쪽 '✗ N' 배지(8px)까지 합치면 타일 윗선보다 약 13px 위까지 차지한다.
       그래서 말풍선은 타일 윗선에서 16px(공간이 없으면 아래 16px) 띄워 — 상승·흔들림·공개
       애니메이션 중에도 단 1px도 가려지지 않게 한다.
     · 좌우는 wrap 안쪽으로 clamp, wrap 이 스크롤돼 있어도 보이는 창 기준으로 자리를 잡는다. */
  var DV_BUB_GAP = 16;
  function dvPlaceWrongBubble(wrap, tileEl, pen) {
    if (!wrap || !tileEl || !wrap.appendChild || !document.createElement) return null;
    if (wrap.querySelectorAll) {
      var olds = wrap.querySelectorAll('.dv-err-bub');
      for (var oi = olds.length - 1; oi >= 0; oi--) {
        if (olds[oi] && olds[oi].parentNode === wrap) wrap.removeChild(olds[oi]);
      }
    }
    var bub = document.createElement('div');
    bub.className = 'dv-err-bub';
    bub.setAttribute('role', 'status');
    bub.textContent = dvWrongText(pen);
    wrap.appendChild(bub);
    var wr = wrap.getBoundingClientRect ? wrap.getBoundingClientRect() : null;
    var tr = tileEl.getBoundingClientRect ? tileEl.getBoundingClientRect() : null;
    var vw = (typeof innerWidth === 'number' && innerWidth > 0) ? innerWidth : 390;
    var wrapW = (wr && wr.width) ? wr.width : Math.max(220, vw - 28);
    var wrapH = (wr && wr.height) ? wr.height : 0;
    var scTop = wrap.scrollTop || 0;
    var scLeft = wrap.scrollLeft || 0;
    var br = bub.getBoundingClientRect ? bub.getBoundingClientRect() : null;
    var bw = (br && br.width) ? br.width : Math.max(46, bub.textContent.length * 10 + 18);
    var bh = (br && br.height) ? br.height : 22;
    var tx = (tr && wr && tr.width) ? (tr.left - wr.left + scLeft + tr.width / 2) : wrapW / 2;
    var top = (tr && wr && tr.height) ? (tr.top - wr.top + scTop) : 60;
    var bottom = (tr && wr && tr.height) ? (top + tr.height) : top + 50;
    var half = bw / 2 + 6;
    var cx = NB.clamp(tx, half, wrapW - half);
    bub.style.left = Math.round(cx) + 'px';
    /* wrap 이 스크롤 컨테이너여도 보이는 창([visTop, visBottom]) 안쪽에 뜨게 판단한다 */
    var visTop = scTop;
    var visBottom = wrapH ? (scTop + wrapH) : 0;
    var aboveTop = top - DV_BUB_GAP - bh;
    var belowTop = bottom + DV_BUB_GAP;
    var aboveOk = aboveTop >= visTop + 2;
    var belowOk = !wrapH || (belowTop + bh <= visBottom - 2);
    if (aboveOk) {
      bub.style.top = Math.round(top - DV_BUB_GAP) + 'px';
      bub.classList.add('above');
    } else if (belowOk) {
      /* 위쪽에 자리가 없으면(맨 위 타일) 타일 아래에 꼬리가 위로 향하게 */
      bub.style.top = Math.round(bottom + DV_BUB_GAP) + 'px';
      bub.classList.add('below');
    } else if ((top - visTop) >= (visBottom - bottom)) {
      /* 양쪽 다 빡빡하면 자리가 더 넓은 쪽에 붙이되 wrap 안쪽으로 clamp */
      bub.style.top = Math.round(Math.max(visTop + 2 + bh, top - DV_BUB_GAP)) + 'px';
      bub.classList.add('above');
    } else {
      bub.style.top = Math.round(Math.max(2, Math.min(visBottom - 2 - bh, belowTop))) + 'px';
      bub.classList.add('below');
    }
    return bub;
  }

  GAMES.davinci = {
    usesToyTable: true,

    init: function (ui) {
      ui.picked = null;
      ui._reveal = null;
      ui._shakeSeq = -1;
      ui.logOpen = false;
      ui._ttActs = {};
      ui._insertFx = null;
      ui._drawSentAt = 0;
      ui._slotSentAt = 0;
    },

    stripExtra: function (st, p) {
      if (p.out) return T.common.out;
      return '숨김 ' + p.hidden;
    },

    /* 짧은 말풍선만: 추리 결과 / 뽑기 / 배치 / 조커 놓기 / 탈락 */
    fx: function (f, st) {
      var ui = NB.ui;
      if (!ui) return;
      var key = 'r' + ((st && st.round) || 1);
      if (f.k === 'reveal') {
        ui._reveal = { seat: f.seat, idx: f.idx, ok: !!f.ok, own: f.own, n: f.n };
        if (!f.ok) ui._shakeSeq = f.n;
        var by = (f.by !== undefined && f.by !== null) ? f.by : f.seat;
        NB.toy.say(ui, by, key, guessLabel(f.num) + (f.ok ? ' ✓' : ' ✗'), f.ok ? 'good' : 'fold');
      } else if (f.k === 'fail') {
        ui._shakeSeq = f.n;
        var by2 = (f.by !== undefined && f.by !== null) ? f.by : f.seat;
        NB.toy.say(ui, by2, key, guessLabel(f.num) + ' ✗', 'fold');
      } else if (f.k === 'draw' && f.seat !== undefined && f.seat !== null) {
        NB.toy.say(ui, f.seat, key, '뽑기', 'say');
      } else if (f.k === 'place' && f.seat !== undefined && f.seat !== null) {
        /* 상대·나 모두: 새 타일(색만)이 해당 자리로 날아와 꽂히는 연출용 기록 */
        ui._insertFx = { seat: f.seat, idx: f.idx, color: f.color || null, hidden: !!f.hidden, n: f.n, at: Date.now() };
        NB.toy.say(ui, f.seat, key, f.hidden ? '숨김 배치' : '배치', 'check');
      } else if (f.k === 'joker' && f.seat !== undefined && f.seat !== null) {
        /* 내 조커 놓기만 표시. 다른 사람의 조커 이벤트는 서버가 'move' 로 내려보내 조커 보유를 들키지 않는다 */
        NB.toy.say(ui, f.seat, key, T.davinci.jokerPlace, 'check');
      } else if (f.k === 'move' && f.seat !== undefined && f.seat !== null) {
        NB.toy.say(ui, f.seat, key, T.davinci.tidy, 'check');
      } else if (f.k === 'out' && f.seat !== undefined && f.seat !== null) {
        NB.toy.say(ui, f.seat, key, T.common.out, 'fold');
      }
    },

    /* 상단 타이머 알약 갱신 — room.js tickTimer(120ms)가 매 틱 호출 */
    live: function (st, room) {
      if (!st || st.game !== 'davinci') return;
      var tn = document.getElementById('dv-timer');
      if (tn) {
        var nowC = NB.estServerNow ? NB.estServerNow() : (room && room.serverNow) || 0;
        var limitS = (room && room.turnSecs) || (NB.room && NB.room.turnSecs) || 0;
        var remS = (st.deadline && st.phase === 'playing') ? Math.max(0, st.deadline - nowC) : limitS;
        var ctxt = dvClock(remS);
        if (tn.textContent !== ctxt) tn.textContent = ctxt;
      }
    },

    actLabel: function (f, st) {
      var pl = (st && st.players) || [];
      function nm(i) { var p = pl[i]; return p ? p.name : '?'; }
      if (f.k === 'reveal') {
        var tg = (f.target !== undefined && f.target !== null) ? f.target : f.seat;
        var gi = (f.gidx !== undefined && f.gidx !== null) ? f.gidx : f.idx;
        return (tg === NB.mySeat ? '내' : nm(tg)) + ' ' + ((gi | 0) + 1) + '번 ' + guessLabel(f.num) + (f.ok ? ' ✓' : ' ✗');
      }
      if (f.k === 'draw') return (f.color === 'B' ? '검정' : '흰색') + ' 뽑기';
      if (f.k === 'place') return f.hidden ? '숨김 배치' : '배치';
      if (f.k === 'joker') return T.davinci.jokerPlace;
      if (f.k === 'move') return T.davinci.tidy;
      if (f.k === 'fail') return '추리 실패';
      if (f.k === 'out') return T.common.out;
      return null;
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var myTurn = view.turn === me && view.phase === 'playing';
      var step = view.step;
      var seq = view.seq || 0;
      var players = view.players || [];
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);
      var wrap = el('div', 'dv-wrap tt-root tt-dv' + (n === 2 ? ' is-2p' : ''));
      board.appendChild(wrap);
      var last = view.lastGuess || null;
      var glog = view.guessLog || [];
      var revealFx = ui._reveal && ui._reveal.n === seq ? ui._reveal : null;
      var shakeNow = ui._shakeSeq === seq;
      var lp = view.lastPlace || null;
      var lpFresh = !!(lp && lp.seq !== undefined && seq - lp.seq <= 1 && seq >= lp.seq);
      var ins = ui._insertFx && (Date.now() - ui._insertFx.at) < 1600 ? ui._insertFx : null;

      function pname(i) { var p = players[i]; return p ? p.name : '?'; }

      function tileNode(t, extraCls, disabled) {
        var isJ = tileIsJoker(t);
        var cls = 'dv-tile ' + tileCls(t) + (isJ ? ' joker' : '') + (extraCls ? ' ' + extraCls : '');
        var b = el('button', cls);
        b.type = 'button';
        if (disabled) b.disabled = true;
        if (isJ) {
          /* v2.0.0 — 정품 다빈치 코드의 '—' 볼드 대시 바 타일 (흑 타일=흰 대시 · 백 타일=검은 대시) */
          var ja = el('span', 'dv-joker-art');
          ja.innerHTML = (NB.jokerDashArt ? NB.jokerDashArt(t === 'BJ' ? 'b' : 'w') : '');
          b.appendChild(ja);
          b.appendChild(el('span', 'dv-jok-dash', tileLabel(t)));
        } else {
          b.textContent = tileLabel(t);
        }
        return b;
      }

      /* 상단 바(3알약) · 원목 선반 DOM 조립 */
    /* ---- v1.7.2 상단 바: 둥근 크림 원목 알약 딱 3개 [‹ 나가기] [내 차례 / 상대 차례] [⏱ 00:45] ---- */
    var topbar = el('div', 'dv-topbar');
    var exitBtn = NB.btn.make(T.common.exit, 'dv-top-pill dv-exit-pill', {
      aria: T.common.leaveAria,
      onClick: function () {
        try { ctx.sfx('tap'); } catch (e) {}
        if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
      },
    });
    topbar.appendChild(exitBtn);
    var turnPill = el('div', 'dv-top-pill dv-turn-pill' + (myTurn ? ' mine' : ''),
      myTurn ? T.common.myTurn : (view.phase === 'playing' ? T.common.oppTurn : T.common.gameOver));
    topbar.appendChild(turnPill);
    var timerPill = el('div', 'dv-top-pill dv-timer-pill');
    timerPill.appendChild(el('span', 'dv-clock', '⏱'));
    var limitSecs = (NB.room && NB.room.turnSecs) ? NB.room.turnSecs : 0;
    var nowT = NB.estServerNow ? NB.estServerNow() : 0;
    var remT = (view.deadline && view.phase === 'playing') ? Math.max(0, view.deadline - nowT) : limitSecs;
    var timerVal = el('b', 'dv-timer', dvClock(remT));
    timerVal.setAttribute('id', 'dv-timer');
    timerPill.appendChild(timerVal);
    topbar.appendChild(timerPill);
    wrap.appendChild(topbar);

    /* ---- 최근 추리: 긴 문장 대신 짧은 결과 기호만 (✓ 7 / ✗ 7) — 자세한 기록은 아래 기록 칩에 ---- */
      if (last) {
        var byMe = last.by === me;
        var onMe = last.target === me;
        var bcls = 'dv-banner ' + (last.ok ? 'hit' : 'miss') + (onMe ? ' onme' : (byMe ? ' mine' : ' other'));
        var banner = el('div', bcls);
        banner.setAttribute('role', 'status');
        banner.appendChild(el('span', 'dv-b-ico', last.ok ? '✓' : '✗'));
        var btext = el('span', 'dv-b-text', guessLabel(last.num));
        banner.appendChild(btext);
        wrap.appendChild(banner);
      }

      /* ---- 최근 추리 기록 (접기/펼치기 미니 칩) ---- */
      if (glog.length) {
        var hist = el('div', 'dv-hist');
        var showAll = !!ui.logOpen;
        var ordered = glog.slice().reverse();
        var shown = showAll ? ordered.slice(0, 8) : ordered.slice(0, 2);
        shown.forEach(function (e) {
          var chip = el('span', 'dv-hist-chip ' + (e.ok ? 'hit' : 'miss'));
          var cwho = e.by === me ? '나' : pname(e.by);
          var cwhose = e.target === me ? '내' : pname(e.target);
          chip.textContent = cwho + '→' + cwhose + ' ' + (e.idx + 1) + '·' + guessLabel(e.num) + (e.ok ? ' ✓' : ' ✗');
          hist.appendChild(chip);
        });
        if (glog.length > 2) {
          var tog = NB.btn.make(showAll ? T.davinci.fold : '+' + (Math.min(glog.length, 8) - 2), 'dv-hist-toggle');
          tog.type = 'button';
          tog.setAttribute('aria-expanded', showAll ? 'true' : 'false');
          tog.onclick = function () { ui.logOpen = !ui.logOpen; try { ctx.sfx('tap'); } catch (e) {} ctx.rerender(); };
          hist.appendChild(tog);
        }
        wrap.appendChild(hist);
      }

      var mySpot = null;
      var oppSpot = {};
      if (last) {
        if (last.target === me) mySpot = last;
        else if (last.by === me) oppSpot[last.target] = last;
      }

      /* ---- 1인칭 원목 테이블 스테이지: [상대 줄] 만 — 중앙 덱 없음 ---- */
      var stg = NB.toy.stage(el, n, 'dv-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);

      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posList = NB.toy.seatPositions(opps.length);

      /* v1.7.1 — 한 줄 자동 축소 치수: 상대 줄·내 줄 모두 화면 폭 안에 한 줄로만 */
      var boardAvail = dvBoardAvail();
      var oppCount = Math.max(1, opps.length);
      var oppAvail = oppCount === 1 ? boardAvail : Math.floor((boardAvail - 4 * (oppCount - 1)) / oppCount);
      var meAvail = Math.max(120, boardAvail - DV_ME_INSET);
      var meBase = n === 2
        ? { w: 60, h: 82, fs: 37, fsHidden: 28, gap: 5 }
        : { w: 48, h: 65, fs: 29, fsHidden: 22, gap: 4 };
      var oppBase = n === 2
        ? { w: 62, h: 84, fs: 37, fsHidden: 28, gap: 5 }
        : { w: 52, h: 70, fs: 29, fsHidden: 22, gap: 3 };

      var oppsRow = el('div', 'dv-opps-row');
      var tileNodes = {};   /* v1.7.3 — 틀린 추리 말풍선을 붙일 타일 노드 ("좌석:인덱스") */
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var bub = NB.toy.actOf(ui, seat, roundKey);
        var tag = p.out ? T.common.out : (p.isTurn ? '차례' : null);
        var thinking = p.isTurn && view.phase === 'playing' && !p.out && (p.bot || p.auto) ? 'think' : null;
        var seatEl = NB.toy.oppSeat(el, {
          seat: seat, pos: posList[k] || 'center', p: p, uid: 'dv',
          isTurn: p.isTurn && view.phase === 'playing',
          dim: !!p.out,
          sub: '숨김 ' + p.hidden,
          tag: tag, tagCls: p.out ? 'fold' : 'turn',
          bubbleAct: bub, bubbleKey: 'dvb' + seat,
          thinking: thinking,
        });
        /* 아바타 앞 슬롯에 정렬해 둔 타일 줄 (플렉스 흐름 — 겹침 없음 · 한 줄 고정)
           다인전에서는 좌석 하나가 차지하는 폭을 고르게 나눠 줄이 서로 겹치지 않게 한다 */
        var rack = el('div', 'dv-rack dv-rack-opp');
        /* 좌석 폭 = 타일 줄이 놓이는 컨테이너 폭.
           v1.7.2: 1명일 때도 좌석이 화면 전체 폭을 차지하게 해(아바타·이름표는 가운데 정렬)
           타일 줄이 좌석 밖으로 밀려나 화면 밖으로 나가는 일이 없게 한다. */
        seatEl.style.width = oppAvail + 'px';
        var spot = oppSpot[seat] || null;
        (p.rack || []).forEach(function (cell, kk) {
          if (cell.r) {
            var revCls = 'revealed';
            var revHitSpot = spot && spot.idx === kk && spot.ok;
            if (revHitSpot) revCls += ' dv-hot hit';
            if (revealFx && revealFx.seat === seat && revealFx.idx === kk && revealFx.ok) revCls += ' flip-in';
            if (lpFresh && lp.revealed && lp.seat === seat && lp.idx === kk) revCls += ' just-in';
            var t = tileNode(cell.t, revCls, true);
            t.setAttribute('data-dvseat', String(seat));
            t.setAttribute('data-dvk', String(kk));
            tileNodes[seat + ':' + kk] = t;
            if (tileIsJoker(cell.t)) t.appendChild(el('span', 'dv-jok-tag', '조커'));
            if (revHitSpot) t.appendChild(el('span', 'dv-hot-badge hit', '적중 ' + guessLabel(spot.num)));
            rack.appendChild(t);
          } else {
            var picked = ui.picked && ui.picked.seat === seat && ui.picked.idx === kk;
            var canPick = myTurn && step === 'guess' && !p.out;
            var hot = spot && spot.idx === kk;
            /* v1.8.1 — 아직 초기 조커 자리를 정하지 않은 상대의 숨은 타일은 색조차 보이지 않게 중립 '?' 타일로 */
            var isMasked = !!(cell.masked || cell.c === 'unknown' || !cell.c);
            /* 타일 색(검정/흰색)은 모두에게 보인다 — 숨은 타일도 색깔 타일 등면으로 표시 */
            var tone = isMasked ? '' : (cell.c === 'B' ? ' b' : (cell.c === 'W' ? ' w' : ''));
            var isNewHere = (lpFresh && !lp.revealed && lp.seat === seat && lp.idx === kk) ||
              (ins && ins.seat === seat && ins.idx === kk);
            var cls = 'dv-tile hidden' + tone + (isMasked ? ' masked' : '') + (canPick ? ' pick' : '') + (picked ? ' picked' : '') +
              (hot ? (' dv-hot ' + (spot.ok ? 'hit' : 'miss') + (shakeNow && !spot.ok ? ' dv-shake' : '')) : '') +
              (isNewHere ? ' just-in dv-new-in' : '');
            var b = el('button', cls, hot ? guessLabel(spot.num) : '?');
            b.type = 'button';
            b.setAttribute('data-dvseat', String(seat));
            b.setAttribute('data-dvk', String(kk));
            if (isMasked) b.setAttribute('data-masked', '1');
            tileNodes[seat + ':' + kk] = b;
            if (hot) {
              b.appendChild(el('span', 'dv-hot-badge ' + (spot.ok ? 'hit' : 'miss'),
                guessLabel(spot.num) + (spot.ok ? ' ✓' : ' ✗')));
            }
            if (isNewHere) {
              b.appendChild(el('span', 'dv-new-badge', 'NEW'));
            }
            if (cell.no && cell.no.length) {
              b.appendChild(el('span', 'dv-no', '✗' + cell.no.map(guessLabel).join(' ')));
            }
            if (canPick) {
              b.setAttribute('aria-label', p.name + ' ' + (kk + 1) + '번 숨은 타일 추리');
              NB.press(b, (function (s2, k2, p2) { return function () { openKeypad(s2, k2, p2); }; })(seat, kk, p));
            } else {
              b.disabled = true;
            }
            rack.appendChild(b);
          }
        });
        dvApplyRackLayout(rack, (p.rack || []).length, 0, oppAvail, oppBase);
        seatEl.appendChild(rack);
        oppsRow.appendChild(seatEl);
      });
      scene.appendChild(oppsRow);

      /* ---- 내 타일 (스테이지 아래) ---- */
      var meP = me !== null && me !== undefined ? players[me] : null;
      if (meP) {
        var meBox = el('div', 'dv-me' + (mySpot && !mySpot.ok ? ' was-guessed' : ''));
        var mh = el('div', 'dv-me-head');
        mh.appendChild(el('b', '', '내 타일' + (meP.out ? ' (탈락)' : '')));
        mh.appendChild(el('span', 'dv-hidden', '숨김 ' + meP.hidden));
        var myBub = NB.toy.actOf(ui, me, roundKey);
        if (myBub) mh.appendChild(NB.toy.bubbleFor(el, myBub, 'dvbm'));
        meBox.appendChild(mh);

        var jokerTurn = myTurn && step === 'joker' && (view.jokerPick || 0) > 0;
        var placeTurn = myTurn && step === 'place' && !!view.drawn;

        /* 뽑은 타일 (뽑기 알약 바로 위에) — 긴 안내 문장 없이 타일만 */
        if (placeTurn) {
          var drawnRow = el('div', 'dv-drawn');
          drawnRow.appendChild(el('span', 'dv-drawn-label', '뽑은 타일'));
          drawnRow.appendChild(tileNode(view.drawn, 'drawn-tile', true));
          meBox.appendChild(drawnRow);
        } else if (jokerTurn) {
          var jkRow = el('div', 'dv-drawn dv-joker-hint');
          jkRow.appendChild(el('span', 'dv-drawn-label', T.davinci.jokerPlace));
          meBox.appendChild(jkRow);
        }

        /* 뽑기 알약 2개 — 내 타일 바로 위, 뽑기 단계에서 누르면 바로 뽑힌다 */
        var canDraw = myTurn && step === 'draw' && !meP.out;
        var drawbar = el('div', 'dv-drawbar');
        function drawPill(color, label, count) {
          var on = canDraw && count > 0;
          var pb = el('button', 'dv-pill dv-pill-' + (color === 'W' ? 'w' : 'b') + (on ? ' on' : '') +
            ((!myTurn || step !== 'draw') ? ' off' : '') + (count <= 0 ? ' empty' : ''),
            label + ' ' + count);
          pb.type = 'button';
          pb.disabled = !on;
          pb.setAttribute('data-color', color);
          pb.setAttribute('aria-label', (color === 'W' ? '흰색' : '검정') + ' 타일 뽑기 — ' + count + '장 남음');
          NB.press(pb, function () {
            if (pb.disabled || !on) return;
            if (ui._drawSentAt && (Date.now() - ui._drawSentAt) < 400) return;
            ui._drawSentAt = Date.now();
            try { ctx.sfx('draw'); } catch (e) {}
            try { NB.haptic(12); } catch (e2) {}
            ctx.send({ type: 'draw', color: color });
          });
          return pb;
        }
        drawbar.appendChild(drawPill('W', T.davinci.drawW, view.poolW || 0));
        drawbar.appendChild(drawPill('B', T.davinci.drawB, view.poolB || 0));
        meBox.appendChild(drawbar);
        /* v1.7.2 — 내 타일이 서는 원목 선반 받침대 (장식 · z-index 2, 타일은 그 위 z-index 10) */
        meBox.appendChild(el('div', 'dv-shelf'));

        var spotK = -1;
        if (mySpot) {
          if (mySpot.tt) {
            for (var mk = 0; mk < meP.rack.length; mk++) {
              if (meP.rack[mk].t === mySpot.tt) { spotK = mk; break; }
            }
          }
          if (spotK < 0 && mySpot.idx >= 0 && mySpot.idx < meP.rack.length) spotK = mySpot.idx;
        }
        var ownK = -1;
        if (last && last.by === me && !last.ok && last.own !== null && last.own !== undefined) ownK = last.own;

        /* 내 타일 줄 + 놓을 수 있는 자리 [+] 슬롯 (뽑은 타일 배치 · 조커 놓기) */
        var slots = (myTurn && view.placeSlots) ? view.placeSlots : [];
        var slotSet = {};
        slots.forEach(function (i) { slotSet[i] = 1; });
        function slotNode(i) {
          var sb = el('button', 'dv-slot', '+');
          sb.type = 'button';
          sb.setAttribute('data-idx', String(i));
          sb.setAttribute('aria-label', (jokerTurn ? '조커를 ' : '타일을 ') + (i + 1) + '번 자리에 놓기');
          NB.press(sb, function () {
            if (!myTurn) return;
            if (ui._slotSentAt && (Date.now() - ui._slotSentAt) < 400) return;
            ui._slotSentAt = Date.now();
            try { ctx.sfx('place'); } catch (e) {}
            try { NB.haptic(10); } catch (e2) {}
            if (step === 'joker') ctx.send({ type: 'joker', idx: i });
            else ctx.send({ type: 'place', idx: i });
          });
          return sb;
        }

        var rackEl = el('div', 'dv-rack dv-rack-me');
        meP.rack.forEach(function (cell, kk) {
          if (slotSet[kk]) rackEl.appendChild(slotNode(kk));
          var extra = cell.r ? 'revealed' : '';
          if (mySpot && kk === spotK) {
            extra += ' dv-hot ' + (mySpot.ok ? 'hit' : 'miss') + (shakeNow && !mySpot.ok ? ' dv-shake' : '');
          }
          if (ownK === kk) extra += ' dv-hot own';
          if (revealFx && revealFx.seat === me && revealFx.idx === kk && revealFx.ok) extra += ' flip-in';
          if (lpFresh && lp.seat === me && lp.idx === kk) extra += ' just-in dv-new-in';
          if (jokerTurn && tileIsJoker(cell.t) && !cell.r) extra += ' dv-joker-move';
          var t = tileNode(cell.t, extra, true);
          t.setAttribute('data-dvseat', String(me));
          t.setAttribute('data-dvk', String(kk));
          tileNodes[me + ':' + kk] = t;
          if (tileIsJoker(cell.t)) t.appendChild(el('span', 'dv-jok-tag', '조커'));
          if (mySpot && kk === spotK) {
            t.appendChild(el('span', 'dv-hot-badge ' + (mySpot.ok ? 'hit' : 'miss'),
              guessLabel(mySpot.num) + (mySpot.ok ? ' ✓' : ' ✗')));
          }
          if (ownK === kk) t.appendChild(el('span', 'dv-hot-badge own', '공개'));
          if (revealFx && revealFx.seat === me && revealFx.idx === kk && revealFx.ok) {
            t.appendChild(el('span', 'dv-rev-badge', '공개!'));
          }
          if (lpFresh && lp.seat === me && lp.idx === kk && ownK !== kk) {
            t.appendChild(el('span', 'dv-new-badge' + (lp.revealed ? ' rev' : ''), lp.revealed ? '공개' : '뽑음'));
          }
          rackEl.appendChild(t);
        });
        if (slotSet[meP.rack.length]) rackEl.appendChild(slotNode(meP.rack.length));
        var mySlotCount = 0;
        slots.forEach(function (si) { if (si >= 0 && si <= meP.rack.length && slotSet[si]) mySlotCount++; });
        dvApplyRackLayout(rackEl, meP.rack.length, mySlotCount, meAvail, meBase);
        meBox.appendChild(rackEl);
        wrap.appendChild(meBox);
      }

      /* ---- 상대가 방금 끼운 타일: 위(뽑기 영역)에서 그 자리로 날아와 꽂히는 연출 ---- */
      if (ins && ins.seat !== me && !(lp && lp.revealed)) {
        var target = null;
        if (wrap.querySelectorAll) {
          var cand = wrap.querySelectorAll('.dv-rack-opp .dv-tile');
          for (var ci = 0; ci < cand.length; ci++) {
            if (cand[ci].getAttribute && String(cand[ci].getAttribute('data-dvseat')) === String(ins.seat) &&
              String(cand[ci].getAttribute('data-dvk')) === String(ins.idx)) { target = cand[ci]; break; }
          }
        }
        if (target && wrap.getBoundingClientRect && target.getBoundingClientRect) {
          var wr = wrap.getBoundingClientRect(), tr = target.getBoundingClientRect();
          if (wr && tr && wr.width && tr.width) {
            var fly = el('div', 'dv-flytile ' + (ins.color === 'B' ? 'b' : 'w'));
            fly.style.setProperty('left', (tr.left - wr.left) + 'px');
            fly.style.setProperty('top', (tr.top - wr.top) + 'px');
            fly.style.setProperty('width', tr.width + 'px');
            fly.style.setProperty('height', tr.height + 'px');
            fly.style.setProperty('--dy', (-(tr.top - wr.top) - 36) + 'px');
            wrap.appendChild(fly);
          }
        }
      }

      /* ---- v1.7.3: 추리가 틀렸을 때 — 중앙 오답 패널 대신 지목(추리)한 바로 그 타일 위에 작은 빨간 반투명 말풍선 ----
         (내 타일 · 상대 타일 · 2인전 · 다인전 모두 같은 방식. 타일 흔들림(dv-shake)와 함께 2초 잡시 보였다가 자동 fade-out) */
      var pen = view.penalty || null;
      if (pen) {
        var tgtSeat = (pen.target !== undefined && pen.target !== null) ? pen.target : (last ? last.target : null);
        var tgtIdx = (pen.gidx !== undefined && pen.gidx !== null) ? pen.gidx : (last ? last.idx : null);
        var tgtEl = (tgtSeat !== null && tgtSeat !== undefined && tgtIdx !== null && tgtIdx !== undefined)
          ? tileNodes[tgtSeat + ':' + tgtIdx] : null;
        if (tgtEl) dvPlaceWrongBubble(wrap, tgtEl, pen);
      }

      /* ---- controls (v1.8.2: 긴 안내 문장 제거 — 남는 건 [멈추기] 버튼과 짧은 연속 배지뿐) ---- */
      if (view.phase !== 'playing') return;
      if (!myTurn) {
        /* 차례를 기다리는 동안 하단 안내 문장 없음 (상대 좌석의 🤔 ••• 로만 표시) */
        return;
      }
      if (step === 'guess') {
        var mustGuess = !view.guessed && !(view.guessChain > 0);
        if (view.guessChain > 0) {
          var n2 = el('div', 'dv-chain-badge');
          n2.textContent = '연속 ' + view.guessChain + ' ✓';
          controls.appendChild(n2);
        }
        var stop = NB.btn.make(mustGuess ? (T.davinci.stopGo || '계속 추리') : T.davinci.stop, 'btn dv-stop-btn ' + (mustGuess ? 'dv-stop-wait' : 'dv-stop-go'), {
          aria: mustGuess ? (T.davinci.stopGo || '계속 추리') : T.davinci.stop,
          disabled: mustGuess,
          onClick: function () {
            if (stop.disabled) return;
            stop.disabled = true;
            try { ctx.sfx('tap'); } catch (e) {}
            ctx.send({ type: 'stop' });
          },
        });
        controls.appendChild(stop);
      }

      function openKeypad(seat, idx, p) {
        /* v1.6 — 후보 필터(feasible)·비활성(disabled)·정답 힌트를 모두 걷어냈다.
           0~11 + 조커 13개 버튼은 항상 똑같이 활성화되고, 플레이어가 보드의 공개 타일을 보고
           직접 머리로 추리해 누른다. 틀린 숫자를 눌러도 서버가 그대로 오답 처리한다. */
        ui.picked = { seat: seat, idx: idx };
        try { ctx.sfx('tap'); } catch (e0) {}
        ctx.rerender();
        NB.afterModalClose = function () {
          ui.picked = null;
          if (NB.room && NB.room.state) ctx.rerender();
        };

        var chosen = null;
        NB.openModal(function (card, close) {
          NB.modalHead(card, T.davinci.guessTitle, close, '', '#7C6CD6');
          card.style.setProperty('--ac', '#7C6CD6');
          var body = el('div', 'modal-body');
          body.appendChild(el('p', 'dv-pick-title', p.name + ' ' + (idx + 1) + '번 타일'));
          card.appendChild(body);

          var pad = el('div', 'dv-keypad');
          var keyEls = [];
          for (var n = 0; n <= 11; n++) {
            (function (num) {
              var kb = NB.btn.make(String(num), 'dv-key', {
                onClick: function () {
                  chosen = num;
                  keyEls.forEach(function (x) { x.classList.remove('on'); });
                  kb.classList.add('on');
                  confirmBtn.disabled = false;
                  confirmBtn.textContent = num + ' ' + T.davinci.guess;
                  try { ctx.sfx('tap'); } catch (e) {}
                },
              });
              keyEls.push(kb);
              pad.appendChild(kb);
            })(n);
          }
          /* 조커 추리 버튼 (─ 조커) — 숫자 버튼과 똑같이 항상 활성 */
          var jb = NB.btn.make(T.davinci.joker, 'dv-key dv-key-joker', {
            onClick: function () {
              chosen = 'J';
              keyEls.forEach(function (x) { x.classList.remove('on'); });
              jb.classList.add('on');
              confirmBtn.disabled = false;
              confirmBtn.textContent = T.davinci.jokerGuess;
              try { ctx.sfx('tap'); } catch (e) {}
            },
          });
          keyEls.push(jb);
          pad.appendChild(jb);
          card.appendChild(pad);

          var acts = el('div', 'modal-actions');
          var cancel = el('button', 'btn ghost', T.common.cancel);
          cancel.type = 'button';
          cancel.onclick = close;
          var confirmBtn = el('button', 'btn primary', T.davinci.guess);
          confirmBtn.type = 'button';
          confirmBtn.disabled = true;
          confirmBtn.onclick = function () {
            if (chosen === null) return;
            confirmBtn.disabled = true;
            close();
            try { ctx.sfx('tap'); } catch (e) {}
            try { NB.haptic(12); } catch (e2) {}
            ctx.send({ type: 'guess', seat: seat, idx: idx, num: chosen });
          };
          acts.appendChild(cancel);
          acts.appendChild(confirmBtn);
          card.appendChild(acts);
        });
      }
    },
  };

  /* v1.7.2 — 한 줄 자동 축소 계산 (테스트에서 직접 확인 가능) */
  GAMES.davinci._rowLayout = dvRowLayout;
  GAMES.davinci._applyRackLayout = dvApplyRackLayout;
  GAMES.davinci._boardAvail = dvBoardAvail;
  GAMES.davinci._rackPad = DV_RACK_PAD;
  GAMES.davinci._meInset = DV_ME_INSET;
  GAMES.davinci._tileCap = DV_TILE_CAP;
  /* v1.7.3 — 틀린 추리 말풍선 헬퍼(테스트/검증용 노출) */
  GAMES.davinci._wrongText = dvWrongText;
  GAMES.davinci._placeWrongBubble = dvPlaceWrongBubble;
})();
