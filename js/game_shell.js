/* 미니멀 테이블 — 게임 화면 셸 (game_shell.js)
   담당: 방 폴링(roomGen) · applyRoom · 입장/나가기 · 액션 전송 잠금
         · fx 연출 디스패치 · 게임 뷰 렌더/시그니처 스킵 · 턴 배너/플레이어 줄
         · 타이머 · 종료 오버레이(재경기) · 상단 뒤로가기 확인. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var $ = NB.$, el = NB.el, clear = NB.clear;
  var PLAYER_COLORS = NB.PLAYER_COLORS;
  var PLAYER_GRADS = NB.PLAYER_GRADS;
  var T = NB.TEXT;

  NB.pollKind = null;
  NB.pollBusy = false;
  NB.roomGen = 0;
  NB.pollMs = 0;
  NB.actionLock = false;
  NB.uiKey = '';
  NB.overSig = '';
  NB.viewSig = '';
  NB.ocSig = '';
  NB.lobbySig = '';
  NB.wasMyTurn = null;

  /* ====================== polling ====================== */
  function setPoll(kind, ms) {
    NB.stopPoll();
    NB.pollKind = kind;
    NB.pollMs = ms;
    var gen = NB.roomGen;
    NB.pollTimer = setInterval(function () {
      if (!document.hidden && gen === NB.roomGen) pollRoomNow();
    }, ms);
  }

  function pollRoomNow() {
    if (!NB.code || NB.pollBusy) return;
    if (NB.screen !== 'room' && NB.screen !== 'game') return;
    var gen = NB.roomGen;
    var code = NB.code;
    NB.pollBusy = true;
    NB.api('api/room/' + code).then(function (res) {
      /* 나간 뒤(세대 증가) 또는 다른 방으로 바뀐 뒤 늦게 도착한 응답은 절대 반영하지 않는다 */
      if (gen !== NB.roomGen || code !== NB.code) return;
      NB.pollBusy = false;
      if (res && res.ok) {
        /* v1.9.6 — 30초 넘게 끊겨 자동 정리되거나 내보내진 뒤 돌아온 화면이면 로비로 */
        if (res.you && res.you.inRoom === false && NB.screen !== 'lobby') {
          NB.toast(T.shell.leftRoom, 'bad');
          goLobby();
          return;
        }
        applyRoom(res);
      } else if (res && (res.left || (res.error && res.error.indexOf('찾을 수 없') >= 0))) {
        NB.toast(res.left ? T.shell.leftRoom : T.shell.roomClosed, 'bad');
        goLobby();
      }
    });
  }
  NB.pollRoomNow = pollRoomNow;

  function goLobby() {
    /* 세대를 올려 진행 중인 폴링·액션 응답을 전부 무효화한 뒤 로비로 되돌린다 */
    NB.roomGen++;
    NB.stopPoll();
    NB.pollKind = null;
    NB.pollMs = 0;
    NB.pollBusy = false;
    NB.actionLock = false;
    NB.syncBusy = false;
    NB._queuedAction = null;
    NB.code = null;
    NB.room = null;
    NB.mySeat = null;
    NB.gameId = null;
    NB.round = 0;
    NB.uiKey = '';
    NB.lastSeq = 0;
    NB.overShown = false;
    NB.overSig = '';
    NB.viewSig = '';
    NB.ocSig = '';
    NB.lobbySig = '';
    NB.wasMyTurn = null;
    NB._seatSnap = null;
    NB.roomTab = 'invite';
    NB._roomTabCode = '';
    try { if (NB.resetFeed) NB.resetFeed(); } catch (e0) {}
    try { if (NB.emotes) NB.emotes.close(); } catch (e0b) {}
    try { NB.closeRoomSheet(); } catch (e1) {}
    hideOver();
    if (NB.closeModal) NB.closeModal();
    /* v1.9.6 — 명시적으로 나갔거나 방이 닫혔으면 재접속 배너용 마지막 방 코드도 지운다 */
    /* 웹 어댑터: 방에서 나오면 주소창의 ?room=... 를 지워 새로고침해도 다시 들어가지 않게 한다 */
    try { if (NB.clearInviteParam) NB.clearInviteParam(); } catch (e2) {}
    if (NB.clearLastRoom) NB.clearLastRoom();
    NB.showScreen('lobby');
    NB.startLobbyPoll();
    NB.loadProfile();
    NB.refreshRooms();
    if (NB.checkLastRoom) NB.checkLastRoom();
  }
  NB.goLobby = goLobby;

  /* 나가기: 버튼을 누른 즉시 로비로 전환하고(폴링 취소 + 세대 증가), 서버 leave 는 뒤에서 보낸다.
     서버 응답이 늦거나 실패해도 이미 로비이며, 늦게 도착한 poll 응답은 세대가 달라 무시된다. */
  function leaveRoom() {
    var code = NB.code;
    if (NB.sfx) { try { NB.sfx.play('tap'); } catch (e) {} }
    goLobby();
    if (code) {
      try {
        NB.post('api/room/' + code + '/leave', {}).then(function () {});
      } catch (e2) {}
    }
  }
  NB.leaveRoom = leaveRoom;

  /* ====================== applyRoom ====================== */
  function applyRoom(res) {
    if (!res || !res.ok) {
      if (res && res.error) NB.toast(res.error, 'bad');
      return;
    }
    /* v1.9.2 — 지연 폴링 경합 방지: 같은 방의 더 옛 rev 응답이 늦게 도착하면 화면을 되돌리지 않는다
       (액션 응답이 먼저 반영된 뒤 뒤늦게 온 폴링이 예전 상태로 덮어쓰는 것을 막는다. 이모티콘 피드만 합친다) */
    /* v2.6.0 — 방 비교는 NB.code 가 아니라 지금 화면의 방(NB.room.code) 기준: joinRoom 이 NB.code 를 먼저 바꿔도
       다른 방(새로 들어간 방)의 응답이 '옛 rev' 로 오해받아 무시되지 않게 한다 */
    if (NB.room && NB.room.code === res.code && NB.screen !== 'lobby' &&
        typeof res.rev === 'number' && typeof NB.room.rev === 'number' && res.rev < NB.room.rev) {
      try { if (NB.emotes) NB.emotes.onRoom(res); } catch (eEm0) {}
      return;
    }
    /* 로비에 있는데 방 응답이 뒤늦게 들어오면(나간 방) 다시 방/게임으로 끌고 가지 않는다 */
    if (NB.screen === 'lobby' && NB.code !== res.code) return;
    var prevScreen = NB.screen;
    var prevCode = NB.code;
    var prevStatus = NB.room ? NB.room.status : null;
    var prevRound = NB.round;
    NB.room = res;
    NB.code = res.code || NB.code;
    NB.gameId = res.game;
    NB.mySeat = res.you && res.you.seat !== null && res.you.seat !== undefined ? res.you.seat : null;
    NB.recvAt = performance.now();
    /* v1.9.6 — 아직 살아 있는 내 방(waiting/playing)을 기억해 새로고침·재실행 뒤 로비 배너로 원탭 복귀 */
    if ((res.status === 'waiting' || res.status === 'playing') && !(res.you && res.you.inRoom === false)) {
      if (NB.saveLastRoom) NB.saveLastRoom(res.code);
    }

    if (res.status === 'waiting') {
      hideOver();
      NB.overSig = '';
      var backFromGame = (prevStatus === 'playing' || prevStatus === 'over');
      if (backFromGame) {
        /* v1.9.3 — 게임이 끝나(또는 그만두어) 다 같이 대기방으로 돌아왔다: 방 화면을 새로 그린다 */
        NB.lobbySig = '';
        NB.round = 0;
        NB.overShown = false;
        NB.toast(T.shell.waitingMovedToast, 'good', 1400);
      }
      NB.showScreen('room');
      /* 대기방 폴링도 이미 돌고 있으면 주기를 다시 잡지 않는다 (불필요한 재예약·깜빡임 방지) */
      if (NB.pollKind !== 'room' || NB.pollMs !== 1500) setPoll('room', 1500);
      NB.renderRoom();
      return;
    }
    /* v1.9.3 — 3~4인전 중 먼저 대기방으로 온 나: 방 화면에 '게임 진행 중' 배너를 띄우고,
       판이 끝나면(over) 결과 오버레이 + 카운트다운 뒤 모두와 같이 대기방으로 돌아간다 */
    if (res.you && res.you.inWaiting) {
      NB.showScreen('room');
      if (NB.pollKind !== 'room' || NB.pollMs !== 1500) setPoll('room', 1500);
      NB.renderRoom();
      if (res.status === 'over') {
        if (res.state && res.state.round !== undefined) NB.round = res.state.round;
        showOver(res);
        NB.overShown = true;
      } else {
        hideOver();
        NB.overSig = '';
      }
      return;
    }
    if (prevStatus === 'waiting') NB.lobbySig = '';
    var st = res.state;
    var entering = prevScreen !== 'game' || prevCode !== res.code || !st || prevRound !== st.round || prevStatus !== 'playing';
    if (st && st.round !== undefined) NB.round = st.round;
    enterGame(res);
    if (st) {
      applyView(res, entering);
      /* v1.9.2 — 같은 방 이모티콘·퀵채팅 실시간 동기화 (보드 렌더 스킵과 무관하게 항상 처리) */
      try { if (NB.emotes) NB.emotes.onRoom(res); } catch (eEm) {}
      /* 합계 5가 뜨는 할리갈리 순간에는 폴링을 빠르게 해서 바로 보고 누를 수 있게 한다 */
      var wantPoll = 1100;
      /* v1.9.9 — 할리갈리 전용 고속 동기화: 진행 중 120ms 폴링으로 300ms 공개 버퍼 안에 상대 카드가 도착하게 */
      if (res.game === 'halli' && st.phase === 'playing') wantPoll = 120;
      if (res.game === 'yacht' && st.turn !== NB.mySeat && st.phase === 'playing') wantPoll = 600;
      if (res.game === 'indian_poker' && st.handOver) wantPoll = st.interEnd ? 500 : 1100;
      if (res.game === 'indian_poker' && !st.handOver && (st.revealCountdown || st.pending)) wantPoll = 420;
      if (res.game === 'davinci' && (st.pendingNext || (st.setup && st.turn !== NB.mySeat))) wantPoll = 400;
      if (res.game === 'alkkagi' && (st.turn === null || st.turn !== NB.mySeat)) wantPoll = 700;
      if (res.game === 'spot_diff' || res.game === 'ox_quiz' || res.game === 'reaction') wantPoll = 800;
      /* v1.9.5 — 흑과 백: 라운드 결과 연출(1.7초)이 끝나는 순간 다음 라운드로 바로 넘어가게 */
      if (res.game === 'black_white' && st.stage === 'reveal') wantPoll = 450;
      /* v2.2.0 — 아발로네 · 로스트 시티: 상대 차례·봇 응수를 빠르게, 라운드 결과 카운트다운도 촘촘히 */
      if ((res.game === 'abalone' || res.game === 'lost_cities') && st.phase === 'playing' && st.turn !== NB.mySeat) wantPoll = 600;
      if (res.game === 'lost_cities' && st.stage === 'round_end') wantPoll = 600;
      /* v2.4.0 — 머핀 타임: 카운터 찬스·미니게임 중엔 촘촘히, 상대/봇 차례도 빠르게 */
      if (res.game === 'muffin_time' && st.phase === 'playing') { if (st.window || st.mini) wantPoll = 450; else if (st.turn !== NB.mySeat) wantPoll = 650; }
      if (NB.pollKind !== 'game') setPoll('game', wantPoll);
      else if (NB.pollMs !== wantPoll) setPoll('game', wantPoll);
    }
  }
  NB.applyRoom = applyRoom;

  function enterGame(res) {
    /* showScreen 은 화면이 실제로 바뀔 때만 맨 위로 스크롤한다 — 같은 게임 화면 폴링에서는 그대로 유지 */
    if (NB.screen !== 'game') NB.showScreen('game');
    var meta = NB.gameMeta(res.game);
    var t = $('game-title');
    if (t) t.textContent = meta ? meta.name : res.game;
    var cc = $('btn-copy-code');
    if (cc) cc.textContent = res.code;
    var rc = $('game-round');
    if (rc) rc.textContent = 'R' + (NB.round || 1);
  }

  /* 서버 동기화 중 표시(•••) — 전체 재렌더 없이 바로 붙여 눌림/플립 반응을 지우지 않는다 */
  function showBusy() {
    var board = $('board');
    if (!board || !board.appendChild) return;
    if (board.querySelector && board.querySelector('.ind-busy')) return;
    var busy = el('div', 'ind-busy');
    busy.setAttribute('aria-hidden', 'true');
    busy.appendChild(el('i'));
    busy.appendChild(el('i'));
    busy.appendChild(el('i'));
    board.appendChild(busy);
  }
  NB.showBusy = showBusy;

  NB.sendAction = function (payload) {
    if (!NB.code) return;
    if (NB.actionLock) {
      /* 진행 중인 요청이 끝나자마자 바로 보내도록 가장 마지막 탭을 기억한다(터치가 씵히지 않게) */
      NB._queuedAction = payload;
      return;
    }
    NB.actionLock = true;
    NB.syncBusy = true;
    showBusy();
    var gen = NB.roomGen;
    var actCode = NB.code;
    NB.post('api/room/' + actCode + '/action', payload).then(function (res) {
      if (gen !== NB.roomGen || actCode !== NB.code) return;
      NB.actionLock = false;
      NB.syncBusy = false;
      if (res && res.ok) {
        applyRoom(res);
      } else {
        NB.toast((res && res.error) || T.shell.cantDo, 'bad');
        NB.sfx.play('wrong');
        pollRoomNow();
      }
      var q = NB._queuedAction;
      NB._queuedAction = null;
      if (q) NB.sendAction(q);
    });
  };

  /* ====================== fx handling ====================== */
  function handleFx(f, st, res) {
    var F = NB.fx;
    var mod = GAMES[st.game];
    var cx = window.innerWidth / 2;
    var cy = window.innerHeight * 0.48;
    switch (f.k) {
      case 'flip':
        if (st.game === 'halli' && f.reveal_at_ms && NB.serverNowMs && NB.serverNowMs() < f.reveal_at_ms) {
          /* v1.9.9 — 예약 공개 전: 소리·뒤집기 연출은 공개 순간 g_halli 의 rAF 게이트가 재생 */
          if (NB.ui) {
            NB.ui._flips = NB.ui._flips || {};
            NB.ui._flips[f.seat] = { card: f.card, seq: st.seq || Date.now(), at: f.reveal_at_ms };
          }
          break;
        }
        NB.sfx.play('flip');
        if (st.game === 'halli' && NB.ui) {
          NB.ui._flips = NB.ui._flips || {};
          NB.ui._flips[f.seat] = { card: f.card, seq: st.seq || Date.now() };
        }
        break;
      case 'bell':
        /* v2.8.0 — 할리갈리: 판정 연출(황금 충격파·배지·카메라 펀치)은 g_halli.js 가 직접 그린다 (중복 float 방지) */
        if (st.game === 'halli') {
          NB.sfx.play(f.ok ? (f.combo >= 2 ? 'combo' : 'bell') : 'wrong');
          break;
        }
        if (f.ok) {
          NB.sfx.play(f.combo >= 2 ? 'combo' : 'bell');
          F.shake(f.combo >= 2);
          F.flash('rgba(217,119,6,.22)');
          var bell = document.querySelector('.bell-btn');
          if (bell) {
            bell.classList.remove('ringing');
            void bell.offsetWidth;
            bell.classList.add('ringing');
            var bc = NB.centerOf(bell);
            F.ripple(bc.x, bc.y, '#D97706');
            F.float('+' + f.got + '장', bc.x, bc.y - 70, '#B45309');
            if (typeof f.reactionMs === 'number') F.float((f.reactionMs / 1000).toFixed(2) + '초', bc.x, bc.y - 104, '#B45309', true);
            if (f.combo >= 2) F.float('x' + f.combo + ' 콤보!', bc.x, bc.y - 138, '#B45309', true);
          } else {
            F.ripple(cx, cy, '#D97706');
            F.float('+' + f.got + '장', cx, cy - 60, '#B45309');
          }
          F.burst(cx, window.innerHeight * 0.42, '#D97706', 14);
        } else {
          NB.sfx.play('wrong');
          F.shake(true);
          F.flash('rgba(220,38,38,.18)');
          F.float('오벨! -' + (f.paid || 0) + '장', cx, cy, '#DC2626');
        }
        break;
      case 'bell_cancel':
        NB.sfx.play('tap');
        F.float('판정 취소 · 벌칙 없음', cx, cy - 30, '#5B6472');
        NB.toast('방금 카드가 바뀌어 벨 판정이 취소됐어요 — 벌칙 없음', 'good');
        break;
      case 'bell_false':
        /* v1.9.9 — 공개 예약 시각(reveal_at_ms) 전 벨: 선입력/부정 출발 (정답·오벨 판정 없음) */
        NB.sfx.play('wrong');
        F.shake(true);
        F.flash('rgba(220,38,38,.16)');
        F.float('부정 출발!', cx, cy - 30, '#DC2626');
        NB.toast(T.halli.falseStart || '부정 출발!', 'bad');
        break;
      case 'out':
        NB.sfx.play('bust');
        if (f.seat === NB.mySeat) F.float('탈락…', cx, cy, '#DC2626');
        break;
      case 'win':
        if (f.seat === NB.mySeat) { NB.sfx.play('win'); F.flash('rgba(22,163,74,.2)'); F.burst(cx, cy, '#16A34A', 20); }
        else { NB.sfx.play('lose'); }
        F.shake(true);
        break;
      case 'move':
        NB.sfx.play('move');
        break;
      case 'wall':
        NB.sfx.play('wall');
        F.ripple(cx, cy, '#2563EB');
        break;
      case 'meld':
        NB.sfx.play('place');
        F.ripple(cx, cy, '#B45309');
        F.float('+' + f.n + '장', cx, cy - 40, '#B45309', true);
        break;
      case 'draw':
        NB.sfx.play('draw');
        break;
      case 'place':
        NB.sfx.play('place');
        break;
      case 'reveal':
        if (f.ok) {
          NB.sfx.play('reveal');
          F.flash('rgba(109,40,217,.18)');
          F.float('정답!', cx, cy - 30, '#6D28D9');
          F.burst(cx, cy, '#6D28D9', 10);
        } else {
          NB.sfx.play('revealBad');
          F.flash('rgba(220,38,38,.16)');
          F.float('추리 실패', cx, cy - 30, '#DC2626');
        }
        break;
      case 'fail':
        NB.sfx.play('revealBad');
        break;
      case 'play':
        var isAtk = f.drawCount > 0 && f.card && (f.card === 'JB' || f.card === 'JC' || /[2A]$/.test(f.card));
        if (isAtk) {
          NB.sfx.play('attack');
          /* v2.6.0 (B안) — 공격 카드 타격 흔들림은 끊김 없는 쿠션 바운스(감쇠 X/Y)로 */
          if (F.cushion) F.cushion(true); else F.shake(true);
          F.flash('rgba(220,38,38,.2)');
          F.float('공격 +' + f.drawCount + '!', cx, cy - 40, '#DC2626');
          F.burst(cx, cy, '#DC2626', 12);
        } else {
          NB.sfx.play('play');
          F.ripple(cx, cy, '#16A34A');
        }
        break;
      case 'onecard':
        NB.sfx.play('onecard');
        F.float('원카드!', cx, cy - 30, '#B45309');
        break;
      case 'catch':
        NB.sfx.play('catch');
        F.shake(true);
        F.flash('rgba(217,119,6,.2)');
        F.float('잡았다! +2장', cx, cy, '#B45309');
        break;
      case 'bust':
        NB.sfx.play('bust');
        F.shake(true);
        F.float('버스트!', cx, cy, '#DC2626');
        break;
      case 'deal':
        NB.sfx.play('card');
        break;
      case 'fold':
        NB.sfx.play('tap');
        break;
      case 'call':
        NB.sfx.play('place');
        break;
      case 'raise':
        NB.sfx.play('raise');
        F.ripple(cx, cy, '#B45309');
        break;
      case 'add':
        /* v1.8.2 — 공개 카운트다운 중 추가 베팅 */
        NB.sfx.play('raise');
        F.ripple(cx, cy, '#B45309');
        break;
      case 'allin':
        NB.sfx.play('attack');
        F.shake(false);
        F.flash('rgba(180,83,9,.16)');
        break;
      case 'win_hand':
        NB.sfx.play(f.seat === NB.mySeat ? 'win' : 'reveal');
        break;
      case 'shoot':
        NB.sfx.play('flick');
        break;
      case 'round_start':
        NB.sfx.play('round');
        break;
      case 'found':
        NB.sfx.play('found');
        break;
      case 'miss':
        NB.sfx.play('miss');
        break;
      case 'hint':
        NB.sfx.play('reveal');
        break;
      case 'round_end':
        NB.sfx.play('round');
        break;
      case 'question':
        NB.sfx.play('round');
        break;
      case 'answer':
        /* 내 답 제출 소리는 ox_quiz 모듈이 즉시 재생 (중복 방지), 다른 사람 답은 표시만 */
        break;
      case 'q_reveal':
        NB.sfx.play(f.answer ? 'found' : 'miss');
        break;
      case 'go':
        /* 반응속도 모듈이 신호 순간에 직접 재생 (중복 재생 방지) */
        break;
      case 'tap':
        break;
      case 'foul':
        NB.sfx.play('foul');
        F.shake(true);
        F.flash('rgba(220,38,38,.2)');
        break;
      case 'round_result':
        NB.sfx.play('round');
        break;
      default:
        break;
    }
    if (mod && mod.fx) { try { mod.fx(f, st, res); } catch (e) {} }
    /* 상대 행동 한 줄 피드 — 토이 테이블(말풍선) 게임이 아닌 곳에서 특히 또렷하게 보여 준다 */
    try {
      var toytable = !!(mod && mod.usesToyTable);
      var label = (mod && mod.actLabel) ? mod.actLabel(f, st, res) : NB.actLabel(f, st, res);
      if (label === undefined) label = NB.actLabel(f, st, res);
      var isMine = NB.mySeat !== null && NB.mySeat !== undefined && f.seat === NB.mySeat;
      if (label && !toytable && !isMine && f.k !== 'win' && f.k !== 'bell_cancel') NB.feedAction(f.seat, label, f.k);
    } catch (eFeed) {}
  }

  function processFx(st, res) {
    var list = st.fx || [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.n > NB.lastSeq) handleFx(f, st, res);
    }
    if (typeof st.seq === 'number' && st.seq > NB.lastSeq) NB.lastSeq = st.seq;
  }

  /* ====================== view render ====================== */
  function makeCtx() {
    var st = NB.room ? NB.room.state : null;
    return {
      me: NB.mySeat,
      view: st,
      myTurn: !!st && st.turn === NB.mySeat,
      send: NB.sendAction,
      ui: NB.ui,
      sfx: function (n) { NB.sfx.play(n); },
      el: el,
      clear: clear,
      toast: NB.toast,
      centerOf: NB.centerOf,
      rerender: function () { if (NB.room && NB.room.state) renderGameScreen(NB.room, makeCtx()); },
      modal: NB.openModal,
      closeModal: NB.closeModal,
    };
  }

  /* 재렌더 전후로 스크롤 위치(세로·가로 + 창 스크롤)를 그대로 되돌려 놓는다.
     DOM 을 갈아끼우는 순간 내용이 잠깐 줄어들어 스크롤이 0으로 튀는 것을 막는다. */
  function snapshotScroll(root) {
    var saved = [];
    if (!root) return saved;
    saved.push(['__root', root.scrollTop || 0, root.scrollLeft || 0]);
    var nodes = root.querySelectorAll ? root.querySelectorAll('[data-skey]') : [];
    for (var i = 0; i < nodes.length; i++) {
      saved.push([nodes[i].getAttribute('data-skey'), nodes[i].scrollTop || 0, nodes[i].scrollLeft || 0]);
    }
    return saved;
  }
  function restoreScroll(root, saved) {
    if (!root || !saved || !saved.length) return;
    for (var i = 0; i < saved.length; i++) {
      var key = saved[i][0];
      var n = key === '__root' ? root : (root.querySelector ? root.querySelector('[data-skey="' + key + '"]') : null);
      if (!n) continue;
      if (saved[i][1] && n.scrollTop !== saved[i][1]) n.scrollTop = saved[i][1];
      if (saved[i][2] && n.scrollLeft !== saved[i][2]) n.scrollLeft = saved[i][2];
    }
  }
  function readWinScroll() {
    try {
      if (typeof window.scrollY === 'number') return window.scrollY;
      if (document.documentElement && document.documentElement.scrollTop) return document.documentElement.scrollTop;
      if (document.body && document.body.scrollTop) return document.body.scrollTop;
    } catch (e) {}
    return 0;
  }
  function restoreWinScroll(y) {
    if (!y) return;
    try { if (readWinScroll() !== y) window.scrollTo(0, y); } catch (e) {}
  }
  NB.snapshotScroll = snapshotScroll;
  NB.restoreScroll = restoreScroll;

  function viewSig(res) {
    var st = res.state || {};
    /* 알까기 궤적(frames: 수십 개 배열)는 길이·마지막 시각만 비교해 폴링마다 큰 JSON 직렬화를 피한다 */
    var body = JSON.stringify(st, function (k, v) {
      if (k === 'frames' && v && typeof v.length === 'number' && v.length > 12) {
        var last = v[v.length - 1];
        return 'F' + v.length + ':' + (last && last[0]);
      }
      return v;
    });
    /* v1.9.6 — 참가자 연결 상태(connected)가 바뀌면 상태가 그대로여도 참가자 줄 배지를 다시 그린다 */
    var conn = (res.players || []).map(function (q) { return q.seat + ':' + (q.connected === false ? 0 : 1); }).join(',');
    return res.code + '|' + res.game + '|' + (NB.mySeat === null || NB.mySeat === undefined ? 'x' : NB.mySeat) +
      '|' + (NB.mood || '') + '|v1.9.6c:' + conn + '|' + body;
  }

  /* 조명 변경 등으로 서버 응답 없이도 즉시 다시 그리고 싶을 때 (시그니처를 비워 다음 폴링에서도 다시 그림) */
  NB.rerenderNow = function () {
    if (NB.screen !== 'game' || !NB.room || !NB.room.state) return;
    NB.viewSig = '';
    NB.ocSig = '';
    renderGameScreen(NB.room, makeCtx());
  };

  /* 원카드(v1.8.1): 그림에 영향을 주는 필드만으로 가벼운 시그니처를 만든다.
     타이머·로그·fx·deadline 이나 서버 내부 값만 달라졌을 때는 손패/중앙 DOM 을 아예 건드리지 않는다. */
  function ocStateSig(res) {
    var st = res.state || {};
    var pl = st.players || [];
    var ps = [];
    for (var i = 0; i < pl.length; i++) {
      var p = pl[i] || {};
      ps.push([p.name, p.count, p.out ? 1 : 0, p.onecard ? 1 : 0, p.isTurn ? 1 : 0].join(','));
    }
    var la = st.lastAction || null;
    return [
      res.code, NB.mySeat, st.round, st.phase, st.turn, st.top, st.suit, st.drawCount, st.lastAttack,
      st.deckCount, st.myOne ? 1 : 0, (st.hand || []).join(','), (st.new || []).join(','), st.bustLimit, ps.join(';'),
      la ? (la.type + ':' + (la.card || '') + ':' + ((la.cards || []).join(',')) + ':' + la.seat) : ''
    ].join('|');
  }
  NB.ocStateSig = ocStateSig;

  function applyView(res, skipFx) {
    var st = res.state;
    if (!st) return;
    var key = res.code + ':' + res.game + ':' + st.round;
    if (NB.uiKey !== key) {
      NB.uiKey = key;
      NB.ui = {};
      delete NB.ui._keep;
      var mod0 = GAMES[res.game];
      if (mod0 && mod0.init) { try { mod0.init(NB.ui, st); } catch (e) {} }
    }
    if (skipFx) {
      NB.lastSeq = st.seq || 0;
      NB.viewSig = viewSig(res);
      NB.wasMyTurn = (st.phase === 'playing' && st.turn !== null && st.turn !== undefined) ? (st.turn === NB.mySeat) : null;
    } else {
      var sig = viewSig(res);
      var boardEl = $('board');
      if (res.game === 'onecard' && !skipFx) {
        var osig = ocStateSig(res);
        if (osig === NB.ocSig && NB.screen === 'game' && boardEl && boardEl.childNodes.length) {
          NB.viewSig = sig;
          return;
        }
        NB.ocSig = osig;
      }
      if (sig === NB.viewSig && NB.screen === 'game' && boardEl && boardEl.childNodes.length) {
        /* 바뀐 상태 없음 — DOM 을 갈아끼우지 않아 터치가 씵히거나 깜빡이지 않는다 */
        return;
      }
      NB.viewSig = sig;
      announceTurn(st);
      processFx(st, res);
    }
    var ctx = makeCtx();
    renderGameScreen(res, ctx);
    if (st.phase === 'over') {
      showOver(res);
      if (!NB.overShown) {
        NB.loadProfile().then(function () {
          NB.overSig = '';
          if (NB.room && NB.room.state && NB.room.state.phase === 'over') showOver(NB.room);
        });
      }
      NB.overShown = true;
    } else {
      hideOver();
      NB.overShown = false;
    }
  }

  function renderPlayerStrip(st) {
    var strip = $('player-strip');
    if (!strip) return;
    var rps = (NB.room && NB.room.players) || [];
    var connSig = rps.map(function (q) { return q.seat + ':' + (q.connected === false ? 0 : 1); }).join(',');
    var psig = JSON.stringify([NB.code, st.round, st.turn, st.players]) + '|' + connSig;
    if (strip.__sig === psig && strip.childNodes.length) return;
    strip.__sig = psig;
    var stripLeft = strip.scrollLeft || 0;
    clear(strip);
    var mod = GAMES[st.game];
    (st.players || []).forEach(function (p, i) {
      var isTurn = st.turn === i;
      var rp = null;
      for (var ri = 0; ri < rps.length; ri++) if (rps[ri].seat === i) { rp = rps[ri]; break; }
      var dc = !!(rp && !rp.bot && rp.connected === false);
      var chip = el('div', 'pchip' + (isTurn ? ' turn' : '') + (i === NB.mySeat ? ' me' : '') + ((p.out) ? ' out' : '') + (dc ? ' dc' : ''));
      /* v2.1.0 — 사람은 장착한 동물 캐릭터, 봇은 기존 색·이니셜 */
      var avSeat = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(i) : null;
      var av;
      if (avSeat && NB.avatar.chip) {
        av = NB.avatar.chip(avSeat, p.name, 'pavatar-sm');
      } else {
        av = el('span', 'pavatar', (p.name || '?').slice(0, 1));
        av.style.background = PLAYER_GRADS[i % 4];
      }
      chip.appendChild(av);
      chip.appendChild(el('span', 'pname', p.name + (i === NB.mySeat ? ' (나)' : '')));
      if (p.bot) chip.appendChild(el('span', 'pextra', 'AI'));
      if (dc) chip.appendChild(el('span', 'pextra pchip-dc', T.shell.disconnected));
      if (mod && mod.stripExtra) {
        var extra = '';
        try { extra = mod.stripExtra(st, p, i); } catch (e) { extra = ''; }
        if (extra) chip.appendChild(el('span', 'pextra', extra));
      }
      strip.appendChild(chip);
    });
    if (stripLeft) strip.scrollLeft = stripLeft;
  }

  /* ====================== 내 차례 알림 ====================== */
  function announceTurn(st) {
    var playing = !!(st && st.phase === 'playing' && st.turn !== null && st.turn !== undefined);
    var nowMine = playing && st.turn === NB.mySeat;
    var prev = NB.wasMyTurn;
    if (prev === false && nowMine === true) {
      try { NB.sfx.play('myturn'); } catch (e) {}
      try { NB.haptic(25); } catch (e2) {}
      /* v2.8.0 — 할리갈리는 하단 '내 차례! 덱을 탭!' 칩으로 안내하므로 상단 토스트는 띄우지 않는다 */
      if (!(st && st.game === 'halli')) { try { NB.toast(T.shell.myTurnToast, 'good', 1300); } catch (e3) {} }
    }
    NB.wasMyTurn = playing ? nowMine : null;
  }

  function renderTurnBanner(st) {
    var banner = $('turn-banner');
    var screen = $('screen-game');
    var playing = !!(st && st.phase === 'playing' && st.turn !== null && st.turn !== undefined);
    var simul = !!(st && st.phase === 'playing' && !playing && st.simultaneous);
    var mine = playing && st.turn === NB.mySeat;
    if (screen) screen.classList.toggle('turn-mine', mine);
    if (!banner) return;
    var sig = playing ? (mine ? 'mine' : 'theirs:' + st.turn) : (simul ? 'simul' : 'off');
    if (banner.__sig === sig) return;
    banner.__sig = sig;
    banner.className = 'turn-banner ' + (playing ? (mine ? 'mine' : 'theirs') : (simul ? 'live' : 'off'));
    clear(banner);
    if (!playing && !simul) return;
    banner.appendChild(el('span', 'tb-dot'));
    if (mine) {
      banner.appendChild(el('span', 'tb-text', '내 차례!'));
      banner.appendChild(el('span', 'tb-hint', '지금 바로!'));
    } else if (simul) {
      banner.appendChild(el('span', 'tb-text', '모두 동시에!'));
    } else {
      var p = st.players && st.players[st.turn];
      banner.appendChild(el('span', 'tb-text', '상대 차례 · ' + (p ? p.name : '')));
    }
  }

  function renderGameScreen(res, ctx) {
    var st = res.state;
    if (!st) return;
    /* 인디언 포커(v1.7.1): 상단은 게임 화면 안의 [‹ 나가기] + [N/M] 알약만 — 공용 헤더/상태줄을 감춘다
       다빈치 코드(v1.7.2): 깔끔한 나무 결 1인칭 화면 — 공용 헤더/상태줄(방코드·조명·소리)을 감춘다 */
    var scrEl = $('screen-game');
    if (scrEl) {
      scrEl.classList.toggle('ip-min', st.game === 'indian_poker');
      scrEl.classList.toggle('dv-min', st.game === 'davinci');
      scrEl.classList.toggle('oc-min', st.game === 'onecard');
      scrEl.classList.toggle('gk-min', st.game === 'gomoku');
      scrEl.classList.toggle('bw-min', st.game === 'black_white');
      scrEl.classList.toggle('ab-min', st.game === 'abalone');
      scrEl.classList.toggle('lc-min', st.game === 'lost_cities');
      scrEl.classList.toggle('mt-min', st.game === 'muffin_time');
      scrEl.classList.toggle('hl-min', st.game === 'halli');
    }
    renderTurnBanner(st);
    var rc = $('game-round');
    if (rc) rc.textContent = 'R' + (st.round || 1);
    renderPlayerStrip(st);
    var board = $('board');
    var controls = $('controls');
    var mod = GAMES[st.game];
    if (!mod) {
      clear(board);
      board.appendChild(el('div', 'pill-note', '이 게임은 이 버전에서 열 수 없어요'));
      clear(controls);
      return;
    }
    var winY = readWinScroll();
    var savedBoard = snapshotScroll(board);
    var savedControls = snapshotScroll(controls);
    NB.currentControls = controls;
    try {
      mod.render(st, ctx, board, controls);
    } catch (e) {
      clear(board);
      var msg = el('div', 'pill-note bad', '화면을 그리는 중 문제가 생겼어요');
      board.appendChild(msg);
      if (window.console && console.error) console.error(e);
    }
    restoreScroll(board, savedBoard);
    restoreScroll(controls, savedControls);
    restoreWinScroll(winY);
    /* 서버 동기화 중 인디케이터 (••• 바운스) */
    if (NB.syncBusy && board) {
      var busy = el('div', 'ind-busy');
      busy.setAttribute('aria-hidden', 'true');
      busy.appendChild(el('i'));
      busy.appendChild(el('i'));
      busy.appendChild(el('i'));
      board.appendChild(busy);
    }
    tickTimer();
  }

  /* ====================== timer ====================== */
  function tickTimer() {
    var wrap = $('timer-wrap');
    var bar = $('timer-bar');
    if (!wrap || !bar) return;
    if (NB.screen !== 'game' || !NB.room || !NB.room.state) { wrap.classList.add('off'); return; }
    var st = NB.room.state;
    /* 게임별 라이브 표시(예: 인디언 포커 결과 확인 카운트다운) */
    var gmod = GAMES[st.game];
    if (gmod && gmod.live) { try { gmod.live(st, NB.room); } catch (eLive) {} }
    var total = st.timerTotal || st.turnSecs || NB.room.turnSecs || 0;
    if (st.phase !== 'playing' || !total || !st.deadline) {
      wrap.classList.add('off');
      wrap.classList.remove('urgent');
      bar.style.transform = 'scaleX(1)';
      bar.className = 'timer-bar';
      var hc0 = $('halli-clock');
      if (hc0 && hc0.textContent !== '⏳ –') hc0.textContent = '⏳ –';
      return;
    }
    var elapsed = (performance.now() - NB.recvAt) / 1000;
    var remain = st.deadline - (NB.room.serverNow + elapsed);
    var ratio = NB.clamp(remain / total, 0, 1);
    var mine = st.turn === NB.mySeat || !!st.simultaneous;
    var hc = $('halli-clock');
    if (hc) hc.textContent = '⏳ ' + Math.max(0, Math.ceil(remain)) + 's';
    wrap.classList.remove('off');
    bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    bar.className = 'timer-bar' + (ratio <= 0.28 ? ' warn' : (mine ? '' : ' calm'));
    wrap.classList.toggle('urgent', mine && remain <= 5.5);
  }
  setInterval(tickTimer, 120);

  /* ====================== over overlay ====================== */
  /* v1.9.3 — 결과 화면은 짧게 보여 주고 모두 같이 대기방으로 자동 복귀한다(3초 카운트다운). */
  NB.overCountdownSecs = 3;

  function clearOverTimer() {
    if (NB.overTimer) { clearInterval(NB.overTimer); NB.overTimer = null; }
    if (NB.overTimer2) { clearTimeout(NB.overTimer2); NB.overTimer2 = null; }
  }

  function hideOver() {
    clearOverTimer();
    var old = document.getElementById('over-overlay');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  /* 같은 방(코드·참가자 유지)의 대기방으로 돌아간다.
     · 2인전 진행 중: 누른 사람이 포기(forfeit) → 상대 승리로 즉시 종료 → 결과 화면 뒤 둘 다 대기방으로
     · 3~4인전 진행 중: 나만 대기방으로 빠지고 남은 친구들이 계속 진행(방은 playing 유지)
     · 게임 종료 뒤: 방 전체를 같은 방의 대기방(status='waiting')으로 되돌린다(서버에서 멱등 처리) */
  function backToWaiting() {
    if (!NB.code) return;
    if (NB._returningWait) return;
    NB._returningWait = true;
    var code = NB.code;
    var gen = NB.roomGen;
    NB.post('api/room/' + code + '/back_to_waiting', {}).then(function (res) {
      NB._returningWait = false;
      if (gen !== NB.roomGen || code !== NB.code) return;
      if (res && res.ok) {
        if (res.status === 'waiting') NB.lobbySig = '';
        applyRoom(res);
        return;
      }
      if (res && res.error) NB.toast(res.error, 'bad');
    });
  }
  NB.backToWaiting = backToWaiting;

  NB.overCountdownSecs = 3;
  NB.overDefaultSecs = 10;
  NB.overDurationFor = function (res) {
    var st = (res && res.state) || {};
    var raw;
    if (res && res.settings && res.settings.resultDuration !== undefined && res.settings.resultDuration !== null) raw = res.settings.resultDuration;
    else if (st.settings && st.settings.resultDuration !== undefined && st.settings.resultDuration !== null) raw = st.settings.resultDuration;
    if (raw === undefined || raw === null) raw = String(NB.overDefaultSecs);
    raw = String(raw);
    if (raw === 'manual') return 'manual';
    var n = parseInt(raw, 10);
    if (!(n > 0)) n = NB.overDefaultSecs;
    return n;
  };

  function showOver(res) {
    var st = res.state;
    var votes = (res.players || []).filter(function (p) { return p.rematch; }).length;
    var humans = (res.players || []).filter(function (p) { return !p.bot && !p.left; }).length;
    var myVote = (res.players || []).some(function (p) { return p.isMe && p.rematch; });
    var prof = NB.profile || {};
    var reason = st.reason || '';
    var durSel = NB.overDurationFor(res);
    var sig = [res.code, res.game, st.round, NB.mySeat, (prof.wins || 0) + '/' + (prof.losses || 0) + '/' + (prof.streak || 0),
      reason, st.forfeitBy, st.forfeitName, st.leftName, st.leftSeat, res.you && res.you.host ? 1 : 0, durSel,
      (res.you && res.you.reward ? res.you.reward.amount : 0)].join(':');
    function voteText() {
      return humans > 1 ? ('재경기 찬성 ' + votes + ' / ' + humans + '명' + (myVote ? T.shell.rematchWaiting : '')) : T.shell.rematchOnly;
    }
    /* 이미 같은 결과 화면이 떠 있으면 카운트다운을 되돌리지 않고 투표 줄만 갱신한다 */
    if (NB.overSig === sig && document.getElementById('over-overlay')) {
      var vl0 = document.getElementById('over-votes');
      if (vl0) vl0.textContent = voteText();
      var rb0 = document.getElementById('btn-over-rematch');
      if (rb0) { rb0.textContent = myVote ? T.shell.rematchDone : T.shell.rematch; rb0.disabled = !!myVote; }
      return;
    }
    NB.overSig = sig;
    clearOverTimer();
    hideOver();
    var meta = NB.gameMeta(res.game) || { name: res.game };
    var overlay = el('div', 'over-overlay');
    overlay.id = 'over-overlay';
    var winSeat = st.winner;
    var hasWinner = winSeat !== null && winSeat !== undefined;
    var winners = st.winners && st.winners.length ? st.winners : (hasWinner ? [winSeat] : []);
    var iWon = hasWinner && (winSeat === NB.mySeat || winners.indexOf(NB.mySeat) >= 0);
    var wname = hasWinner && st.players && st.players[winSeat] ? st.players[winSeat].name : '';
    var overTitle = iWon ? T.shell.wonTitle : (st.overLabel || (hasWinner ? wname + ' 승리' : T.shell.drawTitle));
    var crown = iWon ? '🏆' : '🎖️';
    if (reason === 'forfeit') {
      var fname = st.forfeitName || (st.players && st.players[st.forfeitBy] ? st.players[st.forfeitBy].name : '') || '';
      if (st.forfeitBy === NB.mySeat) {
        overTitle = T.shell.forfeitTitle;   /* 포기하고 대기방으로 돌아가요 */
        crown = '🚪';
        iWon = false;
      } else {
        overTitle = fname + T.shell.forfeitSuffix;   /* {이름}님이 포기했습니다! */
        crown = '🏆';
        iWon = true;
      }
    } else if (reason === 'opponent_left') {
      var lname = st.leftName || (st.players && st.players[st.leftSeat] ? st.players[st.leftSeat].name : '') || '';
      if (st.leftSeat === NB.mySeat) {
        overTitle = lname + T.shell.leftSuffix;
        crown = '🚪';
        iWon = false;
      } else {
        overTitle = lname + T.shell.leftSuffix;   /* {이름}님이 나갔어요 · 게임 종료 */
        crown = '🏆';
        iWon = true;
      }
    } else if (reason === 'disconnected') {
      /* v1.9.6 — 2인전 상대가 유예(30초)를 넘겨 끊김 → 남은 사람에게 '연결 끊김으로 승리' */
      if (st.leftSeat === NB.mySeat) {
        overTitle = T.shell.disconnectLoseTitle;
        crown = '🚪';
        iWon = false;
      } else {
        overTitle = T.shell.disconnectWinTitle;
        crown = '🏆';
        iWon = true;
      }
    }

    /* ---------- ① 위쪽 승리 배너 (가운데 최종 보드·공개된 카드/타일을 가리지 않는다) ---------- */
    var top = el('div', 'over-top');
    top.id = 'over-banner';
    top.appendChild(el('div', 'over-crown', crown));
    var titleWrap = el('div', 'over-top-txt');
    titleWrap.appendChild(el('div', 'over-win', overTitle));
    var subLine = meta.name + ' · 라운드 ' + (st.round || 1) + ' 종료';
    if (iWon && hasWinner && winners.length === 1) subLine += ' — ' + (st.players && st.players[winSeat] ? st.players[winSeat].name + ' 승리' : wname);
    titleWrap.appendChild(el('div', 'over-sub', subLine));
    top.appendChild(titleWrap);
    var cdLine = el('div', 'over-count');
    cdLine.id = 'over-count';
    top.appendChild(cdLine);
    overlay.appendChild(top);

    /* ---------- ② 아래쪽 작은 결과 시트 ---------- */
    var sheet = el('div', 'over-sheet');
    sheet.id = 'over-sheet';

    /* v2.0.0 — 게임별 종료 화면 추가 요소(예: 《흑과 백》 라운드 복기표).
       모듈의 overExtra(st, res) 가 { node, secs?, toggle?, toggleLabel? } 를 돌려주면 시트 안에 붙인다.
       toggle 이 있으면 [복기 보기] 버튼으로 접었다 펼 수 있는 작은 스크롤 박스로 보여 준다.
       secs 가 있으면 자동 대기방 복귀 카운트다운을 그만큼 늘려 복기를 읽을 시간을 준다. */
    var overExtraSecs = 0;
    var gmod = GAMES[res.game];
    if (gmod && typeof gmod.overExtra === 'function') {
      var extra = null;
      try { extra = gmod.overExtra(st, res); } catch (eEx) { extra = null; }
      if (extra && extra.node) {
        if (extra.toggle) {
          var wrapX = el('div', 'over-extra');
          var tgBtn = el('button', 'btn ghost over-toggle', extra.toggleLabel || '보기');
          tgBtn.type = 'button';
          tgBtn.id = 'btn-over-extra';
          tgBtn.setAttribute('aria-expanded', 'false');
          extra.node.classList.add('over-extra-hidden');
          tgBtn.onclick = function () {
            var open = !wrapX.classList.contains('open');
            wrapX.classList.toggle('open', open);
            tgBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            tgBtn.textContent = open ? (extra.toggleClose || extra.toggleLabel || '보기') : (extra.toggleLabel || '보기');
            extra.node.classList.toggle('over-extra-hidden', !open);
            try { NB.sfx.play('tap'); } catch (eT) {}
          };
          wrapX.appendChild(tgBtn);
          wrapX.appendChild(extra.node);
          sheet.appendChild(wrapX);
          sheet.classList.add('over-extra-wrap');
        } else {
          sheet.appendChild(extra.node);
        }
        sheet.classList.add('over-has-extra');   /* v1.9.8 — 복기표 등이 붙은 시트: 작은 화면에서 시트 안 스크롤 허용 */
        if (extra.secs && extra.secs > overExtraSecs) overExtraSecs = extra.secs;
      }
    }

    /* 자동 대기방 복귀 카운트다운 (v2.0.0 — 방 설정 '결과 표시 시간') */
    var manual = (durSel === 'manual');
    var remain = 0;
    if (manual) {
      cdLine.textContent = T.shell.overManual;
    } else {
      remain = (typeof durSel === 'number' ? durSel : (parseInt(durSel, 10) || NB.overDefaultSecs));
      if (overExtraSecs && overExtraSecs > remain) remain = overExtraSecs;
      cdLine.textContent = remain + T.shell.countdownSuffix;
      NB.overTimer = setInterval(function () {
        remain -= 1;
        if (remain > 0) {
          if (cdLine.parentNode) cdLine.textContent = remain + T.shell.countdownSuffix;
          return;
        }
        clearOverTimer();
        if (cdLine.parentNode) cdLine.textContent = T.shell.waitingMovedToast + '…';
        NB.backToWaiting();
      }, 1000);
    }

    var rank = el('div', 'over-rank');
    var order = (st.ranking && st.ranking.length) ? st.ranking : [];
    order.forEach(function (seat, idx) {
      var p = st.players[seat];
      if (!p) return;
      var row = el('div', 'over-row' + (idx === 0 ? ' first' : ''));
      row.appendChild(el('span', 'or-pos', String(idx + 1)));
      var avSeat = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
      var av;
      if (avSeat && NB.avatar.chip) {
        av = NB.avatar.chip(avSeat, p.name, 'pavatar-sm');
      } else {
        av = el('span', 'pavatar', (p.name || '?').slice(0, 1));
        av.style.background = PLAYER_GRADS[seat % 4];
        av.style.width = '26px'; av.style.height = '26px'; av.style.fontSize = '12px';
      }
      row.appendChild(av);
      row.appendChild(el('span', 'or-name', p.name + (seat === NB.mySeat ? ' (나)' : '')));
      var tags = [];
      if (st.playerTags && st.playerTags[seat]) tags.push(st.playerTags[seat]);
      else if (idx === 0) tags.push('우승');
      if (p.bot) tags.push('AI');
      row.appendChild(el('span', 'or-tag', tags.join(' · ')));
      rank.appendChild(row);
    });
    sheet.appendChild(rank);

    /* v2.1.0 — 이 판에서 받은 코인 보상 배지: +50 코인! (승리) / +20 코인! (완주) */
    var rw = res.you && res.you.reward;
    if (rw && rw.amount > 0) {
      var kindTxt = rw.kind === 'win' ? T.shop.winReason : T.shop.finishReason;
      var coinBadge = el('div', 'over-coin-badge' + (rw.kind === 'win' ? ' win' : ''),
        T.shop.coinBadgePrefix + rw.amount + T.shop.coinBadgeMid + kindTxt + T.shop.coinBadgeSuffix);
      coinBadge.id = 'over-coin-badge';
      coinBadge.setAttribute('role', 'status');
      sheet.appendChild(coinBadge);
    }

    var myRec = el('p', 'over-sub over-rec');
    if (NB.profile) myRec.textContent = '내 전적: ' + NB.profile.wins + '승 ' + NB.profile.losses + '패' + (NB.profile.streak >= 2 ? ' · 🔥' + NB.profile.streak + '연승 콤보' : '');
    sheet.appendChild(myRec);

    var acts = el('div', 'over-actions');
    var toWaiting = el('button', 'btn primary over-main', T.shell.backToWaiting);
    toWaiting.type = 'button';
    toWaiting.id = 'btn-over-waiting';
    toWaiting.onclick = function () {
      if (toWaiting.disabled) return;
      toWaiting.disabled = true;
      clearOverTimer();
      NB.sfx.play('tap');
      NB.backToWaiting();
    };
    acts.appendChild(toWaiting);
    var rematch = el('button', 'btn ghost', myVote ? T.shell.rematchDone : T.shell.rematch);
    rematch.type = 'button';
    rematch.id = 'btn-over-rematch';
    rematch.disabled = !!myVote;
    rematch.onclick = function () {
      rematch.disabled = true;
      clearOverTimer();   /* 재경기를 누르면 자동 대기방 이동을 멈춘다 */
      if (cdLine.parentNode) cdLine.textContent = '';
      NB.sfx.play('tap');
      NB.post('api/room/' + res.code + '/rematch', {}).then(function (r2) {
        if (r2 && r2.ok) { NB.overSig = ''; applyRoom(r2); }
        else if (r2) { NB.toast(r2.error || '재경기 실패', 'bad'); rematch.disabled = false; }
      });
    };
    var leave = el('button', 'btn ghost', res.you.host ? T.shell.leaveLobby : T.common.exit.replace('‹ ', ''));
    leave.type = 'button';
    leave.id = 'btn-over-lobby';
    leave.onclick = function () { clearOverTimer(); leaveRoom(); };
    acts.appendChild(rematch);
    acts.appendChild(leave);
    sheet.appendChild(acts);
    var voteLine = el('div', 'over-votes');
    voteLine.id = 'over-votes';
    voteLine.textContent = voteText();
    sheet.appendChild(voteLine);

    overlay.appendChild(sheet);
    document.body.appendChild(overlay);
  }

  /* ====================== header buttons ====================== */
  function confirmLeave() {
    var room = NB.room || {};
    var isHost = !!(room.you && room.you.host);
    var playing = room.status === 'playing';
    if (playing) {
      /* v1.9.3 — 진행 중 나가기 시트: [계속 하기] · [대기방으로 이동] · [방 완전히 나가기] */
      var nPlayers = (room.state && room.state.players) ? room.state.players.length : ((room.players || []).length);
      var twoP = nPlayers <= 2;
      NB.openModal(function (card, close) {
        NB.modalHead(card, T.shell.leftOverlayTitle, close);
        var body = el('div', 'modal-body');
        body.appendChild(el('p', '', twoP ? T.shell.leavePlaying2pMsg : T.shell.leavePlayingMoveMsg));
        card.appendChild(body);
        var acts = el('div', 'modal-actions leave-sheet-acts');
        var cancel = el('button', 'btn ghost', T.shell.keepPlaying);
        cancel.type = 'button';
        cancel.onclick = close;
        var wait = el('button', 'btn primary', T.shell.backToWaitingMove);
        wait.type = 'button';
        wait.id = 'btn-leave-to-waiting';
        wait.onclick = function () {
          if (wait.disabled) return;
          wait.disabled = true;
          close();
          NB.sfx.play('tap');
          /* 2인전이면 포기(forfeit) → 상대 승리 종료 → 결과 화면 뒤 둘 다 대기방으로
             3~4인전이면 나만 대기방으로 빠지고 남은 친구들이 계속 진행 */
          NB.backToWaiting();
        };
        var full = el('button', 'btn danger', T.shell.leaveRoomFull);
        full.type = 'button';
        full.id = 'btn-leave-full';
        full.onclick = function () {
          if (full.disabled) return;
          full.disabled = true;
          close();
          leaveRoom();   /* 즉시 로비로 — 서버 leave 응답을 기다리지 않는다 */
        };
        acts.appendChild(cancel);
        acts.appendChild(wait);
        acts.appendChild(full);
        card.appendChild(acts);
      });
      return;
    }
    var msg = isHost ? T.shell.leaveHostMsg : T.shell.leaveGuestMsg;
    NB.openModal(function (card, close) {
      NB.modalHead(card, T.shell.leftOverlayTitle, close);
      var body = el('div', 'modal-body');
      body.appendChild(el('p', '', msg));
      card.appendChild(body);
      var acts = el('div', 'modal-actions');
      var cancel = el('button', 'btn ghost', T.shell.keepPlaying);
      cancel.type = 'button';
      cancel.onclick = close;
      var ok = el('button', 'btn danger', T.shell.leftOverlayTitle);
      ok.type = 'button';
      ok.onclick = function () {
        ok.disabled = true;
        close();
        leaveRoom();   /* 즉시 로비로 — 서버 leave 응답을 기다리지 않는다 */
      };
      acts.appendChild(cancel);
      acts.appendChild(ok);
      card.appendChild(acts);
    });
  }

  function bindHeaderButtons() {
    var b1 = $('btn-room-back');
    if (b1) b1.onclick = confirmLeave;
    var b2 = $('btn-game-back');
    if (b2) b2.onclick = confirmLeave;
    var cc1 = $('btn-room-code');
    if (cc1) cc1.onclick = function () { if (NB.code) NB.copyCode(NB.code); };
    var cc2 = $('btn-room-copy2');
    if (cc2) cc2.onclick = function () { if (NB.code) NB.copyCode(NB.code); };
    var cc3 = $('btn-copy-code');
    if (cc3) cc3.onclick = function () { if (NB.code) NB.copyCode(NB.code); };
  }
  NB.confirmLeave = confirmLeave;
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', bindHeaderButtons);
  else bindHeaderButtons();
})();
