/* 미니멀 테이블 — 흑과 백 (Black & White) · v1.9.5 신규 2인 전용 두뇌 심리전
   - 각자 0~8 타일 9장: 짝수(0·2·4·6·8)=흑(매트 차콜) · 홀수(1·3·5·7)=백(아이보리)
   - 선이 1장을 내면 후는 색(흑/백)만 보고 1장을 낸다. 높은 숫자 +1점, 같으면 무승부.
   - 화면: [←] [라운드 1/9] [나 0 : 0 상대] 알약 바 → 상대 아바타·남은 흑/백 개수 →
           중앙 원목 대결 트레이(상대 슬롯 · VS · 내 슬롯) → 내 타일 랙(한 줄 9칸 고정) → 지난 라운드 기록.
   - 상대 숫자는 서버가 끝까지 비공개로 내려 준다 (색만 표시).
   - 타일은 1회 탭 = 선택(올라오기) → 같은 타일 재탭 또는 [N 내기] 버튼으로 제출. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  function colorOf(n) { return (n % 2 === 0) ? 'black' : 'white'; }
  function isBlack(color) { return color === 'black'; }

  /* 귀여운 얼굴 아바타 (상대 표시) */
  function avatarSvg() {
    return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<circle cx="24" cy="24" r="22" fill="#FBEFD9" stroke="#C79B63" stroke-width="2"/>' +
      '<circle cx="24" cy="27" r="13.5" fill="#FBD9B0" stroke="#B9824F" stroke-width="1.6"/>' +
      '<path d="M9.6 25.4C10.4 15.6 16.8 9.6 24 9.6s13.6 6 14.4 15.8c-3.6-4.6-8.4-6.6-14.4-6.6s-10.8 2-14.4 6.6z" fill="#8A5A33" stroke="#6B4423" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<circle cx="19" cy="26.6" r="1.9" fill="#4B2E16"/><circle cx="29" cy="26.6" r="1.9" fill="#4B2E16"/>' +
      '<circle cx="18.4" cy="26" r="0.6" fill="#FFFFFF"/><circle cx="28.4" cy="26" r="0.6" fill="#FFFFFF"/>' +
      '<ellipse cx="15.6" cy="30.4" rx="2.6" ry="1.5" fill="#F2A0A0" opacity=".75"/><ellipse cx="32.4" cy="30.4" rx="2.6" ry="1.5" fill="#F2A0A0" opacity=".75"/>' +
      '<path d="M20.6 31.6q3.4 3 6.8 0" fill="none" stroke="#4B2E16" stroke-width="1.7" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* 타일 면(숫자) — 랙의 타일과 트레이 슬롯의 타일이 같은 모양 */
  function tileFace(el, num, extraCls) {
    var c = colorOf(num);
    var t = el('div', 'bw-face ' + (isBlack(c) ? 'b' : 'w') + (extraCls ? ' ' + extraCls : ''), String(num));
    t.setAttribute('data-color', c);
    return t;
  }
  /* 색 타일(상대가 낸 것 — 숫자 없이 '흑'/'백' 글자만) */
  function colorFace(el, color, extraCls) {
    var t = el('div', 'bw-face bw-colorface ' + (isBlack(color) ? 'b' : 'w') + (extraCls ? ' ' + extraCls : ''), isBlack(color) ? T.black_white.black : T.black_white.white);
    t.setAttribute('data-color', color);
    return t;
  }

  GAMES.black_white = {
    init: function (ui) {
      ui._bwSel = null;
      ui._bwSent = null;
      ui._bwErrAt = 0;
    },

    stripExtra: function (st, p, i) { return (p.score || 0) + '점'; },

    /* v1.9.8 — 게임 종료 결과 화면(공용 오버레이)에 붙는 라운드별 복기표.
       서버가 숫자 공개=게임 종료 후 공개(on_end)일 때만 게임이 완전히 끝난 뒤 review 를 내려 준다.
       진행 중 · 연장전 중 · 비공개(never)에는 review 가 비어 있어 표를 그리지 않는다.
       돌려주는 { node, secs } — secs 만큼 자동 대기방 복귀 카운트다운을 늘려 복기를 읽을 시간을 준다. */
    overExtra: function (st) {
      var B = T.black_white;
      if (!st || st.phase !== 'over' || st.revealNumbers === 'never') return null;
      var review = st.review || [];
      if (!review.length) return null;
      var mk = NB.el;
      var box = mk('div', 'bw-review');
      box.id = 'bw-review';
      box.setAttribute('role', 'table');
      box.setAttribute('aria-label', B.reviewAria);
      var head = mk('div', 'bw-review-head');
      head.appendChild(mk('span', 'bw-review-title', B.reviewTitle));
      head.appendChild(mk('span', 'bw-review-legend', B.reviewLegend));
      box.appendChild(head);
      var list = mk('div', 'bw-review-list');
      var lastOt = -1;
      review.forEach(function (r) {
        if (r.ot !== lastOt) {
          if (r.ot > 0) {
            var seg = mk('div', 'bw-rseg');
            seg.appendChild(mk('span', 'bw-rseg-txt', B.overtime + ' ' + r.ot));
            list.appendChild(seg);
          }
          lastOt = r.ot;
        }
        var row = mk('div', 'bw-rrow r-' + r.result + (r.ot > 0 ? ' ot' : ''));
        row.setAttribute('role', 'row');
        row.setAttribute('data-r', (r.ot > 0 ? 'E' : 'R') + r.r);
        row.setAttribute('data-lead', r.myLead ? 'me' : 'opp');
        row.appendChild(mk('span', 'bw-rno', r.ot > 0 ? ('E' + r.r) : (r.r + 'R')));
        var myB = r.myColor === 'black', opB = r.oppColor === 'black';
        var myTile = mk('span', 'bw-rtile ' + (myB ? 'b' : 'w') + (r.myLead ? ' lead' : ''), (myB ? B.black : B.white) + ' ' + r.myNum);
        if (r.myLead) myTile.appendChild(mk('i', 'bw-rlead', B.leadTag));
        row.appendChild(myTile);
        row.appendChild(mk('span', 'bw-rvs', B.vs));
        var opTile = mk('span', 'bw-rtile ' + (opB ? 'b' : 'w') + (!r.myLead ? ' lead' : ''), (opB ? B.black : B.white) + ' ' + r.oppNum);
        if (!r.myLead) opTile.appendChild(mk('i', 'bw-rlead', B.leadTag));
        row.appendChild(opTile);
        var resTxt = r.result === 'win' ? B.reviewWin : (r.result === 'lose' ? B.reviewLose : B.reviewDraw);
        row.appendChild(mk('span', 'bw-rres r-' + r.result, resTxt));
        list.appendChild(row);
      });
      box.appendChild(list);
      return { node: box, secs: 15, toggle: true, toggleLabel: B.reviewToggle || '복기 보기', toggleClose: B.reviewClose || '복기 접기' };
    },

    /* 피드(상단 한 줄 알림)는 쓰지 않는다 — 트레이가 직접 보여 준다 */
    actLabel: function () { return null; },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'bw_play') {
        if (f.seat === NB.mySeat) ui._bwSel = null;
        try { NB.sfx.play(f.seat === NB.mySeat ? 'clack' : 'place'); } catch (e0) {}
      } else if (f.k === 'bw_result') {
        var snd = (f.winner === NB.mySeat) ? 'found' : (f.winner === null || f.winner === undefined ? 'round' : 'miss');
        try { NB.sfx.play(snd); } catch (e1) {}
        if (f.winner === NB.mySeat) { try { NB.haptic(18); } catch (e2) {} }
      } else if (f.k === 'bw_round') {
        try { NB.sfx.play('round'); } catch (e3) {}
        ui._bwSel = null;
        ui._bwSent = null;
      } else if (f.k === 'bw_ot') {
        try { NB.sfx.play('reveal'); } catch (e4) {}
      } else if (f.k === 'bw_timeout') {
        try { NB.sfx.play('tap'); } catch (e5) {}
      }
    },

    /* 턴 제한 시간 막대(알약 바 아래 3px) — room.js tickTimer(120ms)가 매 틱 호출 */
    live: function (st, room) {
      if (!st || st.game !== 'black_white') return;
      var bar = document.getElementById('bw-timebar');
      if (!bar) return;
      var total = (room && room.turnSecs) || (NB.room && NB.room.turnSecs) || 0;
      var active = st.phase === 'playing' && st.deadline && (st.stage === 'lead' || st.stage === 'follow');
      var fill = bar.firstChild;
      if (!active || !total) { if (!bar.classList.contains('off')) bar.classList.add('off'); return; }
      var nowC = NB.estServerNow ? NB.estServerNow() : ((room && room.serverNow) || 0);
      var rem = Math.max(0, st.deadline - nowC);
      var ratio = Math.min(1, Math.max(0, rem / total));
      if (bar.classList.contains('off')) bar.classList.remove('off');
      bar.classList.toggle('urgent', rem <= 5.5 && st.turn === NB.mySeat);
      if (fill && fill.style) fill.style.width = (ratio * 100).toFixed(1) + '%';
    },

    /* 테스트에서 직접 부를 수 있는 타일 탭 처리 */
    _tapTile: function (ui, g, num) {
      var v = g && g.view;
      if (!v) return 'noview';
      if (v.phase !== 'playing' || (v.stage !== 'lead' && v.stage !== 'follow')) return 'over';
      if (g.pend) return 'pending';
      if (v.turn !== g.me) { ui._bwErrAt = Date.now(); try { g.ctx.sfx('wrong'); } catch (e0) {} return 'noturn'; }
      if ((v.myHand || []).indexOf(num) < 0) return 'used';
      if (ui._bwSel === num) { return GAMES.black_white._playTile(ui, g, num); }
      ui._bwSel = num;
      try { g.ctx.sfx('tap'); } catch (e1) {}
      g.ctx.rerender();
      return 'selected';
    },

    _playTile: function (ui, g, num) {
      if (!g || g.pend) return 'pending';
      ui._bwSel = null;
      ui._bwSent = { num: num, seq: g.view.seq, at: Date.now() };
      try { g.ctx.sfx('clack'); } catch (e0) {}
      try { NB.haptic(12); } catch (e1) {}
      g.ctx.rerender();
      g.ctx.send({ type: 'play', num: num });
      return 'sent';
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var B = T.black_white;
      var ui = ctx.ui || {};
      var me = (ctx.me === null || ctx.me === undefined) ? 0 : ctx.me;
      var opp = 1 - me;
      var players = view.players || [];
      var phase = view.phase;
      var stage = view.stage || 'lead';
      var turn = view.turn;
      var leader = view.leader;
      var rno = view.rno || 1;
      var total = view.total || 9;
      var ot = view.ot || 0;
      var scores = view.scores || [0, 0];
      var myHand = view.myHand || [];
      var oppCounts = view.oppCounts || { black: 0, white: 0 };
      var played = view.played || {};
      var last = view.last || null;
      var history = view.history || [];
      var nextLeader = view.nextLeader;
      var playing = phase === 'playing';
      var acting = playing && (stage === 'lead' || stage === 'follow');

      /* 낙관 프레임(방금 누른 타일): 서버 응답 전까지 내 슬롯에 먼저 보여 준다 */
      var pend = ui._bwSent;
      if (pend && (pend.seq !== view.seq || (played.mine && played.mine.num === pend.num) || (Date.now() - pend.at) > 2500)) {
        pend = ui._bwSent = null;
      }
      var mine = played.mine ? { num: played.mine.num, color: played.mine.color } : (pend ? { num: pend.num, color: colorOf(pend.num) } : null);
      var theirs = played.opp || null;          // { color } — 숫자 없음
      var myTurn = acting && turn === me && !pend;
      var sel = (ui._bwSel !== null && ui._bwSel !== undefined && myTurn && myHand.indexOf(ui._bwSel) >= 0) ? ui._bwSel : null;
      if (ui._bwSel !== null && ui._bwSel !== undefined && sel === null) ui._bwSel = null;

      var wrap = el('div', 'bw-wrap bw-st-' + stage + (myTurn ? ' bw-myturn' : ''));
      board.appendChild(wrap);

      /* ---------- 1) 상단 미니멀 알약 바: [←] · [라운드 1/9] · [나 0 : 0 상대] ---------- */
      var top = el('div', 'bw-top');
      var back = el('button', 'bw-back', '←');
      back.type = 'button';
      back.setAttribute('aria-label', T.common.leaveAria);
      back.onclick = function () {
        try { ctx.sfx('tap'); } catch (e0) {}
        if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
      };
      top.appendChild(back);
      var roundTxt = ot > 0 ? (B.overtime + ' ' + ot + ' · ' + rno + '/' + total) : (B.round + ' ' + rno + '/' + total);
      top.appendChild(el('div', 'bw-pill bw-round-pill', roundTxt));
      var sc = el('div', 'bw-pill bw-score-pill');
      sc.appendChild(el('span', 'bw-sc-lbl', B.me));
      sc.appendChild(el('b', 'bw-sc-num bw-sc-me', String(scores[me] || 0)));
      sc.appendChild(el('i', 'bw-sc-colon', ':'));
      sc.appendChild(el('b', 'bw-sc-num bw-sc-opp', String(scores[opp] || 0)));
      sc.appendChild(el('span', 'bw-sc-lbl', B.opp));
      top.appendChild(sc);
      var tbar = el('div', 'bw-timebar off');
      tbar.id = 'bw-timebar';
      tbar.appendChild(el('i', 'bw-timebar-fill'));
      top.appendChild(tbar);
      wrap.appendChild(top);

      /* ---------- 2) 상대 영역: 아바타 + 이름 + 남은 타일 개수 (● 흑 5 ○ 백 4) ---------- */
      var oppBox = el('div', 'bw-opp');
      var av = el('span', 'bw-avatar');
      av.innerHTML = avatarSvg();
      oppBox.appendChild(av);
      var oinfo = el('div', 'bw-opp-info');
      var oppP = players[opp] || { name: B.opp };
      oinfo.appendChild(el('div', 'bw-opp-name', oppP.name || B.opp));
      var counts = el('div', 'bw-opp-counts');
      var cb = el('span', 'bw-cnt bw-cnt-b');
      cb.appendChild(el('i', 'bw-dot b'));
      cb.appendChild(el('span', 'bw-cnt-txt', B.black + ' ' + (oppCounts.black || 0)));
      var cw = el('span', 'bw-cnt bw-cnt-w');
      cw.appendChild(el('i', 'bw-dot w'));
      cw.appendChild(el('span', 'bw-cnt-txt', B.white + ' ' + (oppCounts.white || 0)));
      counts.appendChild(cb);
      counts.appendChild(cw);
      oinfo.appendChild(counts);
      oppBox.appendChild(oinfo);
      wrap.appendChild(oppBox);

      /* ---------- 3) 중앙 원목 대결 트레이 ---------- */
      var area = el('div', 'bw-tray-area');
      var tray = el('div', 'bw-tray st-' + stage + (myTurn ? ' my-turn' : ''));
      tray.setAttribute('role', 'img');
      tray.setAttribute('aria-label', B.boardAria);

      /* 3-a) 상대 타일 슬롯 — 색만 보여 준다 (숫자 절대 비노출) */
      var oppLeadNow = playing && stage !== 'reveal' && leader === opp;
      var oppSlot = el('div', 'bw-slot bw-slot-opp' + (theirs ? ' filled ' + theirs.color : '') + (oppLeadNow ? ' lead' : ''));
      oppSlot.id = 'bw-slot-opp';
      if (theirs) {
        /* v2.0.0 — each_round: 판정 순간(reveal)에 서버가 상대 숫자(played.opp.num)를 내려 준다 */
        if (theirs.num !== undefined && theirs.num !== null) {
          oppSlot.appendChild(tileFace(el, theirs.num, 'revealed'));
        } else {
          oppSlot.appendChild(colorFace(el, theirs.color));
        }
      } else {
        oppSlot.appendChild(el('span', 'bw-slot-ghost', ''));
      }
      if (oppLeadNow) oppSlot.appendChild(el('span', 'bw-lead-tag', B.leadTag));
      if (playing && stage === 'lead' && leader === opp) oppSlot.appendChild(el('span', 'bw-think', '•••'));
      tray.appendChild(oppSlot);

      /* 3-b) 가운데 원형 원목 VS 배지 */
      tray.appendChild(el('div', 'bw-vs', B.vs));

      /* 3-c) 내 타일 슬롯 — 빈 점선 프레임 → 선택/착수한 타일 */
      var myLeadNow = playing && stage !== 'reveal' && leader === me;
      var errFresh = ui._bwErrAt && (Date.now() - ui._bwErrAt) < 420;
      var mySlot = el('div', 'bw-slot bw-slot-me' + (mine ? ' filled ' + mine.color : '') + (sel !== null ? ' picking' : '') +
        (myLeadNow ? ' lead' : '') + (myTurn && !mine ? ' active' : '') + (errFresh ? ' err' : ''));
      mySlot.id = 'bw-slot-me';
      if (mine) {
        mySlot.appendChild(tileFace(el, mine.num, pend ? ' pending' : ''));
      } else if (sel !== null) {
        mySlot.appendChild(tileFace(el, sel, 'ghost pick'));
      } else {
        mySlot.appendChild(el('span', 'bw-slot-ghost', ''));
      }
      if (myLeadNow) mySlot.appendChild(el('span', 'bw-lead-tag', B.leadTag));
      tray.appendChild(mySlot);

      /* 3-d) 라운드 결과 연출 (승! +1 / 패 / 무승부 + 다음 선 배지) */
      if (phase === 'playing' && stage === 'reveal' && last) {
        var res = el('div', 'bw-result r-' + last.result);
        res.id = 'bw-result';
        res.appendChild(el('b', 'bw-result-main', last.result === 'win' ? B.win : (last.result === 'lose' ? B.lose : B.draw)));
        /* v2.0.0 — each_round: 판정 순간 숫자 공개 (결과 바에도 나란히 표시) */
        if (last.myNum !== undefined && last.myNum !== null && last.oppNum !== undefined && last.oppNum !== null) {
          var nums = el('div', 'bw-res-nums');
          nums.appendChild(el('span', 'bw-rn ' + (last.myColor === 'black' ? 'b' : 'w'), (last.myColor === 'black' ? B.black : B.white) + ' ' + last.myNum));
          nums.appendChild(el('span', 'bw-res-vs', B.vs));
          nums.appendChild(el('span', 'bw-rn ' + (last.oppColor === 'black' ? 'b' : 'w'), (last.oppColor === 'black' ? B.black : B.white) + ' ' + last.oppNum));
          res.appendChild(nums);
        }
        if (nextLeader !== null && nextLeader !== undefined) {
          var nxt = el('div', 'bw-result-next');
          nxt.appendChild(el('span', 'bw-next-lbl', '다음 선'));
          nxt.appendChild(el('b', 'bw-next-badge ' + (nextLeader === me ? 'me' : 'opp'), nextLeader === me ? B.myLead : B.oppLead));
          res.appendChild(nxt);
        }
        tray.appendChild(res);
      }
      area.appendChild(tray);
      wrap.appendChild(area);

      /* ---------- 4) 내 타일 라벨 / [N 내기] 확인 줄 ---------- */
      var head = el('div', 'bw-rack-head');
      if (sel !== null) {
        var cf = NB.btn.make(sel + ' ' + B.play, 'bw-confirm', {
          id: 'bw-confirm',
          aria: B.confirmAria,
          onClick: function () {
            if (ui._bwSent) return;
            GAMES.black_white._playTile(ui, ui._bwG, sel);
          },
        });
        head.appendChild(cf);
      } else {
        head.appendChild(el('span', 'bw-rack-lbl', B.myTiles + ' (' + myHand.length + ')'));
      }
      wrap.appendChild(head);

      /* ---------- 5) 하단 원목 랙: 0 1 2 3 4 5 6 7 8 — 한 줄 9칸 고정 ---------- */
      var rack = el('div', 'bw-rack');
      rack.setAttribute('role', 'group');
      rack.setAttribute('aria-label', B.roundAria);
      for (var n = 0; n < 9; n++) {
        var inHand = myHand.indexOf(n) >= 0;
        var tb = el('button', 'bw-tile ' + (n % 2 === 0 ? 'b' : 'w') + (inHand ? '' : ' used') + (sel === n ? ' sel' : '') + (myTurn ? '' : ' idle'));
        tb.type = 'button';
        tb.setAttribute('data-num', String(n));
        tb.textContent = inHand ? String(n) : '';
        tb.disabled = !inHand;
        tb.setAttribute('aria-label', n + ' ' + (n % 2 === 0 ? B.black : B.white) + (inHand ? '' : ' (냄)'));
        tb.onclick = (function (num) {
          return function () {
            var p = GAMES.black_white._tapTile(ui, ui._bwG, num);
            if (p === 'noturn') { try { NB.toast(B.notTurn, '', 1200); } catch (eN) {} }
          };
        })(n);
        rack.appendChild(tb);
      }
      wrap.appendChild(rack);

      /* ---------- 6) 지난 라운드 기록 (설정 ON 기본 · 색과 승패만, 숫자 없음) ---------- */
      if (view.showHistory !== false && history.length) {
        var hist = el('div', 'bw-hist');
        hist.id = 'bw-hist';
        history.forEach(function (h) {
          var cls = 'bw-hpill r-' + h.result + (h.ot > 0 ? ' ot' : '');
          var tag = (h.ot > 0 ? 'E' : 'R') + h.r;
          var myC = h.myColor === 'black' ? B.black : B.white;
          var opC = h.oppColor === 'black' ? B.black : B.white;
          var rr = h.result === 'win' ? B.histWin : (h.result === 'lose' ? B.histLose : B.histDraw);
          /* v2.0.0 — each_round: 이미 판정이 난 라운드는 기록에도 숫자를 함께 표시 */
          var hasNums = (h.myNum !== undefined && h.myNum !== null && h.oppNum !== undefined && h.oppNum !== null);
          hist.appendChild(el('span', cls, hasNums
            ? (tag + ' ' + myC + ' ' + h.myNum + ' vs ' + opC + ' ' + h.oppNum + ' ' + rr)
            : (tag + ' ' + myC + ' vs ' + opC + ' ' + rr)));
        });
        wrap.appendChild(hist);
      }

      /* 렌더 상태 저장(탭 처리·테스트용) */
      ui._bwG = { ctx: ctx, view: view, me: me, pend: !!pend };
    },
  };
})();
