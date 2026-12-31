/* 미니멀 테이블 — 대기방 (room.js)
   담당: 둥근 원목 테이블 좌석 배치 · 방 코드 복사 · 난이도/설정/룰 바텀시트
         · AI 봇 추가/제거 · 인원·설정 변경 · 시작/나가기 버튼 렌더.
   (게임 화면·폴링·연출은 js/game_shell.js, 홈 로비는 js/lobby.js) */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var clear = NB.clear;
  var T = NB.TEXT;

  /* ====================== room lobby (대기방: 누구랑 · 게임 설정 · 룰 보기) ====================== */
  var ROOM_TABS = ['invite', 'settings', 'rules'];
  NB.roomTab = 'invite';
  NB._roomTabCode = '';

  /* 텍스트를 골라 둔다 — 스크립트 복사가 막힌 웹뷰에서 사용자가 꾹 눌러 바로 복사하도록 */
  function selectText(node) {
    try {
      if (node && window.getSelection && document.createRange) {
        var r = document.createRange();
        r.selectNodeContents(node);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } catch (e) {}
  }

  /* 옛 웹뷰용 복사(execCommand) — 지원하지 않으면 false */
  function legacyCopy(text) {
    try {
      if (typeof document.execCommand !== 'function') return false;
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      var ok = false;
      try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return !!ok;
    } catch (e2) { return false; }
  }

  /* 공용 복사: navigator.clipboard → execCommand → 실패하면 글자를 선택하고 안내 문구 */
  function copyRich(text, okMsg, onFail) {
    function fallback() {
      if (legacyCopy(text)) { NB.toast(okMsg, 'good'); return; }
      if (onFail) onFail();
    }
    try {
      var nav = (typeof navigator !== 'undefined' && navigator) ? navigator : (window.navigator || null);
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        var p = nav.clipboard.writeText(text);
        if (p && typeof p.then === 'function') {
          p.then(function () { NB.toast(okMsg, 'good'); }, fallback);
          return;
        }
        NB.toast(okMsg, 'good');
        return;
      }
    } catch (e) {}
    fallback();
  }

  function copyCode(code, targetEl) {
    // 원탭 복사를 먼저 시도하고, 막힌 웹뷰에서는 코드 글자를 골라 손으로 눌러 복사하도록 안내한다
    var elx = targetEl || document.getElementById('invite-sheet-code') || document.getElementById('room-code-big');
    copyRich(code, T.invite.copyCodeOk, function () {
      selectText(elx);
      NB.toast(T.room.codeToastPrefix + code + T.room.codeToastSuffix, 'good');
    });
  }
  NB.copyCode = copyCode;

  /* ====================== 친구 초대 · 공유 시트 ====================== */
  function inviteCode() {
    return (NB.room && NB.room.code) || NB.code || null;
  }
  /* 웹 어댑터: 초대 문구 = 방 코드 + 이 페이지 주소/?room=코드 (친구는 링크만 누르면 바로 입장)
     inviteUrl(code) 는 core.js 의 NB.inviteUrl 을 그대로 쓴다. */
  function inviteUrl(code) {
    return NB.inviteUrl ? NB.inviteUrl(code) : '';
  }
  function inviteMessage(code) {
    var I = T.invite;
    var msg = I.msgOpening + (code ? (I.msgCodePrefix + code) : '');
    var url = code ? inviteUrl(code) : '';
    if (url) msg += '\n' + (I.msgLinkPrefix || '') + url;
    return msg;
  }
  NB.inviteMessage = inviteMessage;

  function canShareInvite() {
    try { return !!(typeof navigator !== 'undefined' && navigator && typeof navigator.share === 'function'); } catch (e) { return false; }
  }

  function copyInviteText(code) {
    copyRich(inviteMessage(code), T.invite.copyTextOk, function () {
      selectText(document.getElementById('invite-sheet-msg'));
      NB.toast(T.invite.msgToastFail, 'good');
    });
  }

  function shareInvite(code) {
    if (canShareInvite()) {
      try {
        var shareUrl = code ? inviteUrl(code) : undefined;
        var shareData = { title: '빅게임', text: inviteMessage(code) };
        if (shareUrl) shareData.url = shareUrl;
        var p = navigator.share(shareData);
        if (p && typeof p.catch === 'function') p.catch(function () { copyInviteText(code); });
        return;
      } catch (e) {}
    }
    copyInviteText(code);
  }

  function openInviteSheet() {
    var I = T.invite;
    var code = inviteCode();
    var shareOk = canShareInvite();
    NB.openModal(function (card, close) {
      NB.modalHead(card, I.title, close);
      var body = el('div', 'modal-body inv-body');

      /* v1.9.4 — ① 코드 · 링크 초대 (기존 그대로) / ② 온라인 유저 초대 두 섹션 */
      body.appendChild(el('div', 'inv-sec-label', T.online.codeSectionTitle));

      if (code) {
        var codeBox = el('div', 'inv-code-box');
        codeBox.appendChild(el('span', 'inv-code-label', I.codeLabel));
        var codeEl = el('div', 'inv-code', code);
        codeEl.id = 'invite-sheet-code';
        codeBox.appendChild(codeEl);
        var codeCopy = el('button', 'btn primary inv-code-copy', I.copyCode);
        codeCopy.type = 'button';
        codeCopy.id = 'btn-invite-copy-code';
        codeCopy.onclick = function () { NB.sfx.play('tap'); copyCode(code, codeEl); };
        codeBox.appendChild(codeCopy);
        body.appendChild(codeBox);
      } else {
        body.appendChild(el('p', 'inv-no-room', I.noRoom));
      }

      var msgBox = el('div', 'inv-msg-box');
      msgBox.appendChild(el('span', 'inv-msg-label', I.msgLabel));
      var msgEl = el('div', 'inv-msg', inviteMessage(code));
      msgEl.id = 'invite-sheet-msg';
      msgBox.appendChild(msgEl);
      body.appendChild(msgBox);

      var acts = el('div', 'inv-actions');
      if (shareOk) {
        var sh = el('button', 'btn primary', I.share);
        sh.type = 'button';
        sh.id = 'btn-invite-share';
        sh.onclick = function () { NB.sfx.play('tap'); shareInvite(code); };
        acts.appendChild(sh);
      }
      var cp = el('button', 'btn' + (shareOk ? ' ghost' : ' primary'), I.copyText);
      cp.type = 'button';
      cp.id = 'btn-invite-copy-text';
      cp.onclick = function () { NB.sfx.play('tap'); copyInviteText(code); };
      acts.appendChild(cp);
      body.appendChild(acts);

      var tip = el('div', 'inv-tip');
      tip.appendChild(el('p', 'inv-tip-line', I.tip1));
      tip.appendChild(el('p', 'inv-tip-line', I.tip2));
      body.appendChild(tip);

      /* v1.9.4 — ② 온라인 유저 초대: 지금 접속 중인 다른 유저에게 원탭 초대 */
      var onBox = el('div', 'inv-online-box');
      var onHead = el('div', 'inv-online-head');
      onHead.appendChild(el('b', 'inv-online-title', T.online.onlineInviteTitle));
      onHead.appendChild(el('span', 'inv-online-hint', T.online.onlineInviteHint));
      onBox.appendChild(onHead);
      var onList = el('div', 'inv-online-list');
      onList.id = 'inv-online-list';
      onBox.appendChild(onList);
      body.appendChild(onBox);
      NB._inviteSheetCode = code || '';
      if (NB.fillOnlineInviteList) NB.fillOnlineInviteList(NB._inviteSheetCode);
      if (NB._inviteSheetTimer) { clearInterval(NB._inviteSheetTimer); NB._inviteSheetTimer = null; }
      NB._inviteSheetTimer = setInterval(function () {
        if (document.hidden) return;
        if (!document.getElementById('inv-online-list')) {
          clearInterval(NB._inviteSheetTimer);
          NB._inviteSheetTimer = null;
          return;
        }
        if (NB.fillOnlineInviteList) NB.fillOnlineInviteList(NB._inviteSheetCode);
      }, 4000);

      card.appendChild(body);
    });
  }
  NB.openInviteSheet = openInviteSheet;

  function qAll(sel) {
    return (document.querySelectorAll ? document.querySelectorAll(sel) : []);
  }

  function setRoomTab(tab, silent) {
    if (ROOM_TABS.indexOf(tab) < 0) tab = 'invite';
    NB.roomTab = tab;
    var tabs = qAll('#room-tabs .rtab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-rtab') === tab;
      tabs[i].classList.toggle('on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var panels = qAll('#room-tab-body .room-panel');
    for (var j = 0; j < panels.length; j++) {
      panels[j].classList.toggle('active', panels[j].getAttribute('data-rpanel') === tab);
    }
    if (!silent) { try { NB.sfx.play('tap'); } catch (e) {} }
  }
  NB.setRoomTab = setRoomTab;

  /* 대기방 하단 3버튼 → 바텀시트(난이도 · 설정/타이머 · 룰) */
  var SHEET_TITLES = T.room.tabs;
  function openRoomSheet(tab, silent) {
    if (ROOM_TABS.indexOf(tab) < 0) tab = 'invite';
    setRoomTab(tab, true);
    var t = $('room-sheet-title');
    if (t) t.textContent = SHEET_TITLES[tab] || '';
    var body = $('room-tab-body');
    var mask = $('room-sheet-mask');
    if (body && body.classList) body.classList.add('open');
    if (mask && mask.classList) mask.classList.add('open');
    if (!silent) { try { NB.sfx.play('tap'); } catch (e) {} }
  }
  function closeRoomSheet() {
    var body = $('room-tab-body');
    var mask = $('room-sheet-mask');
    if (body && body.classList) body.classList.remove('open');
    if (mask && mask.classList) mask.classList.remove('open');
  }
  NB.openRoomSheet = openRoomSheet;
  NB.closeRoomSheet = closeRoomSheet;

  /* 빈 자리 탭 → AI 봇 추가 또는 친구 초대 코드 안내 시트 */
  function openEmptySeatSheet(res, isHost, maxP, n) {
    try { NB.sfx.play('tap'); } catch (e0) {}
    NB.openModal(function (card, close) {
      NB.modalHead(card, T.room.emptySeatTitle, close);
      var body = el('div', 'modal-body');
      body.appendChild(el('p', 'sheet-desc', T.room.emptySeatDesc));
      card.appendChild(body);
      var acts = el('div', 'modal-actions room-empty-acts');
      if (isHost && n < maxP) {
        var add = el('button', 'btn primary', T.room.addBot);
        add.type = 'button';
        add.onclick = function () {
          add.disabled = true;
          NB.sfx.play('tap');
          NB.post('api/room/' + res.code + '/addbot', {}).then(function (r2) {
            if (r2 && r2.ok) { close(); NB.applyRoom(r2); }
            else { add.disabled = false; if (r2) NB.toast(r2.error || '봇을 넣지 못했어요', 'bad'); }
          });
        };
        acts.appendChild(add);
      }
      var invite = el('button', 'btn ghost', T.room.inviteCodePrefix + res.code);
      invite.type = 'button';
      invite.onclick = function () { close(); copyCode(res.code); };
      acts.appendChild(invite);
      card.appendChild(acts);
      if (!isHost) {
        var note = el('p', 'settings-note');
        note.textContent = T.room.botHostOnly;
        card.appendChild(note);
      }
    });
  }

  function countsLabel(meta) {
    var counts = (meta.counts && meta.counts.length) ? meta.counts : null;
    if (!counts) {
      if (meta.id === 'quoridor') counts = [2, 4];
      else if (meta.min === meta.max) counts = [meta.min];
      else counts = [meta.min, meta.max];
    }
    var contiguous = true;
    for (var i = 1; i < counts.length; i++) if (counts[i] !== counts[i - 1] + 1) contiguous = false;
    return contiguous && counts.length > 1 ? (counts[0] + '~' + counts[counts.length - 1] + '인') : (counts.join('·') + '인');
  }

  function allowedText(meta, res) {
    var counts = (meta.counts && meta.counts.length) ? meta.counts : null;
    if (!counts) {
      counts = [];
      for (var n = res.minPlayers || 2; n <= (res.maxPlayers || 4); n++) counts.push(n);
    }
    return counts.join('명 또는 ') + '명';
  }

  function postConfig(res, patch) {
    return NB.post('api/room/' + res.code + '/config', patch).then(function (r2) {
      if (r2 && r2.ok) NB.applyRoom(r2);
      else if (r2) NB.toast(r2.error || '설정을 바꾸지 못했어요', 'bad');
      return r2;
    });
  }

  function renderRoomLobby(res) {
    /* v2.8.1 — 할리갈리 대기방: 따뜻한 우드 카페 톤 프로필 원(room-halli) 전용 클래스 */
    try {
      var rsEl = document.getElementById('screen-room');
      if (rsEl && rsEl.classList) rsEl.classList.toggle('room-halli', res.game === 'halli');
    } catch (eRH) {}
    var meta = NB.gameMeta(res.game) || { name: res.game, color: '#111827', min: 2, max: 4, settings: [], rules: [], desc: '', baseTimer: 20, mins: 3 };
    var settings = res.settings || {};
    /* v1.9.3 — 3~4인전 진행 중 먼저 대기방으로 온 사람이 보는 화면: 게임은 계속 돌아가는 중(playing) */
    var gameRunning = res.status === 'playing';
    var gameEndedHere = res.status === 'over';
    /* 바뀐 내용이 없으면 DOM 을 그대로 둔다 (1.5초마다 깜빡·터치 씵힘 방지) */
    var lsig = res.code + '|' + JSON.stringify([res.game, res.timer, settings, res.botLevel, res.you, res.players, res.validCount, res.maxPlayers, res.minPlayers, res.status, res.playingCount, res.isPublic]);
    if (lsig === NB.lobbySig) return;
    NB.lobbySig = lsig;
    var tabBody = $('room-tab-body');
    var scEl0 = document.querySelector ? document.querySelector('#room-tab-body .room-sheet-scroll') : null;
    if (scEl0) NB._sheetScroll = scEl0.scrollTop || 0;
    if (NB._roomTabCode !== res.code) {
      NB._roomTabCode = res.code;
      NB.roomTab = 'invite';
    }
    var isHost = !!(res.you && res.you.host);
    var playersAll = res.players || [];
    /* 진행 중인 판이 있을 때는 방을 완전히 나간(left) 사람을 좌석에서 뺀다 */
    var players = (gameRunning || gameEndedHere) ? playersAll.filter(function (p) { return !p.left; }) : playersAll;
    var maxP = res.maxPlayers || 4;
    var n = players.length;
    var bots = players.filter(function (p) { return p.bot; });

    /* ---- 헤더 · 히어로 ---- */
    $('room-game').textContent = meta.name;
    $('room-hero-name').textContent = meta.name;
    $('room-hero-desc').textContent = meta.desc || '';
    var heroIcon = $('room-hero-icon');
    if (heroIcon) {
      heroIcon.style.setProperty('--ac', meta.color || '#111827');
      heroIcon.innerHTML = NB.iconHtml(meta.icon) || '';
    }
    $('room-code-big').textContent = res.code;
    var invCode = $('room-invite-code');
    if (invCode) invCode.textContent = res.code;
    var inviteLine = $('room-invite');
    if (inviteLine) inviteLine.textContent = 'CODE: ' + res.code;
    var codeBtn = $('btn-room-code');
    if (codeBtn) codeBtn.setAttribute('data-code', res.code);

    /* v1.9.3 — 3~4인전 진행 중 먼저 대기방으로 온 사람: 진행 배너 + (평소엔) 게임 바꾸기 버튼 */
    var liveBan = $('room-live-banner');
    if (liveBan) {
      clear(liveBan);
      if (gameRunning) {
        liveBan.style.display = '';
        var inGameCnt = res.playingCount || 0;
        if (!inGameCnt) inGameCnt = Math.max(0, n - players.filter(function (q) { return q.inWaiting; }).length);
        liveBan.appendChild(el('b', '', '🎮 ' + T.shell.gamePlayingBanner + ' (' + inGameCnt + T.shell.gamePlayingSuffix + ')'));
        liveBan.appendChild(el('span', '', T.shell.gamePlayingNote));
      } else if (gameEndedHere) {
        liveBan.style.display = '';
        liveBan.appendChild(el('b', '', '🏁 ' + T.shell.gameEndedSoon));
      } else {
        liveBan.style.display = 'none';
      }
    }
    var cgBtn = $('btn-change-game');
    if (cgBtn) {
      cgBtn.style.display = (gameRunning || gameEndedHere) ? 'none' : '';
      cgBtn.disabled = !isHost;
      /* v1.9.4 — [쿼리도 ▾ 게임 바꾸기] 지금 게임 이름을 크게 보여 준다 */
      clear(cgBtn);
      cgBtn.appendChild(el('b', 'cg-cur-name', meta.name));
      cgBtn.appendChild(el('span', 'cg-cur-tail', T.online.changeGameTail));
      cgBtn.onclick = function () {
        if (cgBtn.disabled) return;
        NB.sfx.play('tap');
        openChangeGameModal(res);
      };
    }
    /* v1.9.4 — 공개/비공개 배지: 방장은 원탭 토글, 참가자는 읽기 전용 */
    var pubBtn = $('btn-room-privacy');
    if (pubBtn) {
      var isPub = res.isPublic !== false;
      pubBtn.textContent = isPub ? T.online.publicOn : T.online.publicOff;
      pubBtn.classList.toggle('on', isPub);
      pubBtn.classList.toggle('private', !isPub);
      pubBtn.disabled = !isHost;
      pubBtn.setAttribute('aria-pressed', isPub ? 'true' : 'false');
      pubBtn.title = isHost ? T.online.privacyHostHint : T.online.privacyGuestHint;
      pubBtn.onclick = function () {
        if (!isHost) return;
        NB.sfx.play('tap');
        NB.post('api/room/' + res.code + '/config', { public: !isPub }).then(function (r2) {
          if (r2 && r2.ok) {
            NB.applyRoom(r2);
            NB.toast(!isPub ? T.online.toastPublic : T.online.toastPrivate, 'good', 1500);
          } else if (r2) {
            NB.toast(r2.error || '바꾸지 못했어요', 'bad');
          }
        });
      };
    }

    /* ---- 탭(하단 3버튼) + 바텀시트 바인딩 ---- */
    var tabBtns = qAll('#room-tabs .rtab');
    for (var ti = 0; ti < tabBtns.length; ti++) {
      (function (b) {
        b.onclick = function () { openRoomSheet(b.getAttribute('data-rtab')); };
      })(tabBtns[ti]);
    }
    var sheetClose = $('room-sheet-close');
    if (sheetClose) sheetClose.onclick = function () { closeRoomSheet(); };
    var sheetMask = $('room-sheet-mask');
    if (sheetMask) sheetMask.onclick = function () { closeRoomSheet(); };

    /* ---- 둥근 원목 테이블 좌석 (최대 인원 2/4에 맞춰 top·left·right·bottom) ---- */
    var grid = $('seat-grid');
    clear(grid);
    grid.className = 'seat-grid room-seats seat-n' + maxP;
    var SEAT_POS = maxP === 2 ? ['top', 'bottom'] : ['top', 'left', 'right', 'bottom'];
    var prevSnap = (NB._seatSnap && NB._seatSnap.code === res.code) ? NB._seatSnap.list : [];
    var prevByPid = {};
    var ghostBySeat = {};
    prevSnap.forEach(function (q) { prevByPid[q.pid] = q; });
    var curPids = {};
    players.forEach(function (q) { curPids[q.pid] = true; });
    prevSnap.forEach(function (q) { if (!curPids[q.pid]) ghostBySeat[q.seat] = q; });
    var bySeat = {};
    players.forEach(function (p) { bySeat[p.seat] = p; });
    for (var i = 0; i < maxP; i++) {
      var p = bySeat[i];
      var posName = SEAT_POS[i] || 'bottom';
      if (p) {
        var tp = NB.toy.toyOf(i);
        var seatedDc = !p.bot && p.connected === false;
        var card = el('div', 'seat room-seat room-seat-' + posName + (p.isMe ? ' me' : '') + (p.isHost ? ' host' : '') + (p.bot ? ' bot' : '') + (seatedDc ? ' disconnected' : '') + (prevByPid[p.pid] ? '' : ' seat-new'));
        card.setAttribute('data-seat', String(i));
        card.setAttribute('data-pos', posName);
        card.style.setProperty('--pc', tp.main);
        card.style.setProperty('--pcd', tp.dark);
        card.style.setProperty('--pcl', tp.light);
        /* v1.9.3 — 진행 중인 판이 있으면: 아직 게임을 안 나온 참가자 아바타 바로 위에 '🎮 게임 중' 배지, 대기방으로 빠진 사람은 '대기방' */
        if (gameRunning) {
          var inGame = !p.inWaiting;
          card.appendChild(el('span', 'seat-game-badge' + (inGame ? '' : ' waiting'), inGame ? ('🎮 ' + T.shell.seatInGame) : T.shell.seatInWaiting));
        }
        var toyBox = el('div', 'seat-toy' + (p.bot ? '' : ' seat-toy-av'));
        /* v2.1.0 — 사람은 내가 장착한 동물 캐릭터 + 소품 그대로, AI 봇은 기존 토이 */
        if (!p.bot && p.avatar && NB.avatar) {
          toyBox.innerHTML = NB.avatar.svg(p.avatar, { uid: 'rm' + i + 's' + res.code, cls: 'av-seat' });
        } else {
          toyBox.innerHTML = NB.toy.toySvg('rm' + i + 's' + res.code, tp);
        }
        card.appendChild(toyBox);
        /* v1.9.6 — 10초 넘게 응답이 없거나 away 신호를 보낸 참가자: 이름표에 '⚠️ 연결 끊김' 배지 */
        if (seatedDc) {
          var dcBadge = el('span', 'seat-dc-badge', T.shell.disconnected);
          dcBadge.setAttribute('role', 'status');
          card.appendChild(dcBadge);
        }
        var info = el('div', 'seat-info');
        info.appendChild(el('div', 'seat-name', p.name || '플레이어'));
        var tags = el('div', 'seat-tags');
        if (p.isHost) tags.appendChild(el('span', 'tagchip host', '방장'));
        if (p.isMe) tags.appendChild(el('span', 'tagchip me', '나'));
        if (p.bot) tags.appendChild(el('span', 'tagchip bot', 'AI'));
        if (seatedDc) tags.appendChild(el('span', 'tagchip off off-dc', T.shell.disconnected));
        info.appendChild(tags);
        card.appendChild(info);
        if (p.bot) {
          if (isHost) {
            var bx = el('button', 'seat-kick seat-bot-x', '✕');
            bx.type = 'button';
            bx.setAttribute('aria-label', (p.name || '') + ' AI 빼기');
            bx.onclick = function () {
              NB.sfx.play('tap');
              NB.post('api/room/' + res.code + '/removebot', {}).then(function (r2) { if (r2 && r2.ok) NB.applyRoom(r2); });
            };
            card.appendChild(bx);
          }
        } else if (isHost && !p.isMe) {
          var kick = el('button', 'seat-kick', '✕');
          kick.type = 'button';
          kick.setAttribute('aria-label', (p.name || '') + ' 내보내기');
          kick.onclick = function (pid) {
            return function () {
              NB.sfx.play('tap');
              NB.post('api/room/' + res.code + '/kick', { pid: pid }).then(function (r2) { if (r2 && r2.ok) NB.applyRoom(r2); });
            };
          }(p.pid);
          card.appendChild(kick);
        }
        grid.appendChild(card);
      } else {
        var empty = el('div', 'seat empty room-seat room-seat-' + posName);
        empty.setAttribute('data-pos', posName);
        var chair = el('div', 'seat-chair');
        chair.appendChild(el('span', 'seat-empty-plus', '＋'));
        empty.appendChild(chair);
        empty.appendChild(el('div', 'seat-empty-lbl', '초대 +'));
        /* 방금 나간 자리(봇 빼기 · 친구 퇴장)는 뚝 사라지지 않고 그 자리에서 부드럽게 접혀 나간다 */
        var gq = ghostBySeat[i] || null;
        if (gq) {
          var ghost = el('div', 'seat-ghost');
          var gtp = NB.toy.toyOf(gq.seat);
          var gtoy = el('div', 'seat-toy' + (gq.bot ? '' : ' seat-toy-av'));
          if (!gq.bot && gq.avatar && NB.avatar) {
            gtoy.innerHTML = NB.avatar.svg(gq.avatar, { uid: 'gh' + i + res.code, cls: 'av-seat' });
          } else {
            gtoy.innerHTML = NB.toy.toySvg('gh' + i + res.code, gtp);
          }
          ghost.appendChild(gtoy);
          var ginfo = el('div', 'seat-info');
          ginfo.appendChild(el('div', 'seat-name', gq.name || '플레이어'));
          ghost.appendChild(ginfo);
          empty.appendChild(ghost);
        }
        empty.onclick = function (rr, ih, mp, nn) {
          return function () { openEmptySeatSheet(rr, ih, mp, nn); };
        }(res, isHost, maxP, n);
        grid.appendChild(empty);
      }
    }
    NB._seatSnap = { code: res.code, list: players.map(function (q) { return { pid: q.pid, seat: q.seat, name: q.name, bot: q.bot, avatar: q.avatar || null }; }) };
    var seatCountEl = $('room-seat-count');
    if (seatCountEl) seatCountEl.textContent = n + '/' + maxP + '명 · ' + countsLabel(meta);

    /* ---- 누구랑: AI 봇 ---- */
    $('bot-count').textContent = bots.length + '명';
    var minus = $('btn-bot-minus'), plus = $('btn-bot-plus');
    minus.disabled = !isHost || bots.length === 0;
    plus.disabled = !isHost || n >= maxP;
    minus.onclick = function () {
      if (minus.disabled) return;
      NB.sfx.play('tap');
      NB.post('api/room/' + res.code + '/removebot', {}).then(function (r2) { if (r2 && r2.ok) NB.applyRoom(r2); else if (r2) NB.toast(r2.error || '오류', 'bad'); });
    };
    plus.onclick = function () {
      if (plus.disabled) return;
      NB.sfx.play('tap');
      NB.post('api/room/' + res.code + '/addbot', {}).then(function (r2) { if (r2 && r2.ok) NB.applyRoom(r2); else if (r2) NB.toast(r2.error || '오류', 'bad'); });
    };
    var lvWrap = $('bot-level-chips');
    clear(lvWrap);
    NB.botLevels().forEach(function (lv) {
      var c = el('button', 'chip' + (res.botLevel === lv.id ? ' on' : ''), lv.label);
      c.type = 'button';
      c.disabled = !isHost;
      c.onclick = function () {
        if (!isHost || res.botLevel === lv.id) return;
        NB.sfx.play('tap');
        postConfig(res, { botLevel: lv.id });
      };
      lvWrap.appendChild(c);
    });
    $('bot-note').textContent = isHost
      ? (bots.length ? '＋/−로 봇 수를 조절해요' : '봇을 넣으면 혼자서도 바로 시작해요')
      : T.room.botHostOnly;

    /* ---- 게임 설정 ---- */
    var chips = $('timer-chips');
    clear(chips);
    /* v1.9.2 — 빠름/보통/여유 대신 실제 서버 턴 제한 초를 함께 보여 준다 (예: 보통 25초) */
    var tmeta = { id: meta.id, baseTimer: meta.baseTimer, settings: meta.settings, timerSecs: res.timerSecs || meta.timerSecs };
    NB.timerModeLabels(tmeta).forEach(function (m) {
      var c = el('button', 'chip' + (res.timer === m.id ? ' on' : ''), m.text);
      c.type = 'button';
      c.disabled = !isHost;
      c.setAttribute('data-timer', m.id);
      c.onclick = function () {
        if (!isHost || res.timer === m.id) return;
        NB.sfx.play('tap');
        postConfig(res, { timer: m.id });
      };
      chips.appendChild(c);
    });
    var gsWrap = $('game-settings');
    clear(gsWrap);
    var schema = meta.settings || [];
    if (!schema.length) {
      gsWrap.appendChild(el('p', 'empty-note', T.room.rulesNone));
    }
    /* v2.3.0 — 간편 설정: schema 에 group('core' | 'more')이 있으면
       핵심 설정(group: core)을 먼저 보여 주고 나머지는 접이식 '더보기 · 고급 설정'에 묻는다.
       group 이 없는 게임은 예전처럼 그대로 나열한다. */
    var hasGroups = schema.some(function (it) { return !!it.group; });
    function renderSettingBlock(item) {
      var box = el('div', 'setting-block');
      var head = el('div', 'setting-head');
      head.appendChild(el('span', 'setting-label', item.label || item.id));
      var cur = Object.prototype.hasOwnProperty.call(settings, item.id) ? settings[item.id] : item.default;
      var curTxt = '';
      var opts = item.type === 'toggle'
        ? [{ v: true, label: '켜짐' }, { v: false, label: '끔' }]
        : (item.options || []);
      opts.forEach(function (o) { if (o.v === cur) curTxt = o.label; });
      /* v1.9.1 — 현재 값은 고른 칩 하나로만 보여 준다 (중복 문구 제거로 한눈에 깔끔하게) */
      if (item.type !== 'toggle' && !opts.length) head.appendChild(el('span', 'setting-cur', curTxt || ''));
      box.appendChild(head);
      var row = el('div', 'chips setting-chips');
      opts.forEach(function (o) {
        var on = o.v === cur;
        var c = el('button', 'chip' + (on ? ' on' : ''), o.label);
        c.type = 'button';
        c.disabled = !isHost || on;
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
        c.onclick = function () {
          if (!isHost || o.v === cur) return;
          NB.sfx.play('tap');
          var patch = {};
          patch[item.id] = o.v;
          postConfig(res, { settings: patch });
        };
        row.appendChild(c);
      });
      box.appendChild(row);
      return box;
    }
    if (!hasGroups) {
      schema.forEach(function (item) { gsWrap.appendChild(renderSettingBlock(item)); });
    } else {
      var coreItems = schema.filter(function (it) { return it.group === 'core'; });
      var hasDeck = schema.some(function (it) { return it.id === 'deckMode'; });
      /* 옛 'joker' 토글은 deckMode('모든 카드')와 같은 뜻이라 deckMode 가 있으면 숨긴다 */
      var moreItems = schema.filter(function (it) {
        if (it.group === 'core') return false;
        if (hasDeck && it.id === 'joker') return false;
        return true;
      });
      coreItems.forEach(function (item) { gsWrap.appendChild(renderSettingBlock(item)); });
      if (moreItems.length) {
        var det = el('details', 'setting-more');
        if (NB._settingMoreOpen && NB._settingMoreOpen[meta.id]) det.setAttribute('open', 'open');
        var sum = el('summary', 'setting-more-head');
        sum.appendChild(el('span', 'setting-more-title', '더보기 · 고급 설정'));
        sum.appendChild(el('span', 'setting-more-count', moreItems.length + '개'));
        det.appendChild(sum);
        var moreBody = el('div', 'setting-more-body');
        moreItems.forEach(function (item) { moreBody.appendChild(renderSettingBlock(item)); });
        det.appendChild(moreBody);
        det.addEventListener('toggle', function () {
          NB._settingMoreOpen = NB._settingMoreOpen || {};
          NB._settingMoreOpen[meta.id] = !!(det.open || (det.getAttribute && det.getAttribute('open') !== null));
        });
        gsWrap.appendChild(det);
      }
    }
    $('settings-note').textContent = isHost ? T.room.settingsInstant : T.room.settingsHostOnly;

    /* ---- 룰 보기 ---- */
    var normalSecs = NB.timerSecsFor(tmeta, 'normal') || meta.baseTimer || 20;
    $('rules-meta').textContent = countsLabel(meta) + ' · 약 ' + (meta.mins || 3) + '분 · 턴 제한 ' + normalSecs + '초';
    $('rules-desc').textContent = meta.desc || '';
    var rl = $('room-rules');
    clear(rl);
    (meta.rules || []).forEach(function (r, idx) {
      var li = el('li', 'room-rule');
      li.style.setProperty('--ac', meta.color || '#111827');
      var num = el('span', 'rule-num', String(idx + 1));
      li.appendChild(num);
      li.appendChild(el('span', 'rule-text', r));
      rl.appendChild(li);
    });

    /* ---- 하단: 힌트 + 시작/나가기 ---- */
    var hint = $('room-hint');
    var valid = res.validCount && n >= (res.minPlayers || 2);
    if (gameRunning) {
      hint.textContent = T.shell.gamePlayingNote;
    } else if (gameEndedHere) {
      hint.textContent = T.shell.gameEndedSoon;
    } else if (!isHost) {
      hint.textContent = T.room.waitHost + n + '/' + maxP + '명';
    } else if (n < (res.minPlayers || 2)) {
      hint.textContent = '최소 ' + (res.minPlayers || 2) + '명이 필요해요 — AI 봇을 추가해 보세요';
    } else if (!res.validCount) {
      hint.textContent = meta.name + '은(는) ' + allowedText(meta, res) + '일 때만 시작할 수 있어요 — 봇을 조절해 주세요';
    } else {
      hint.textContent = T.room.ready;
    }
    var startBtn = $('btn-start');
    var leaveBtn = $('btn-leave');
    if (startBtn) {
      if (gameRunning || gameEndedHere) {
        /* 진행 중인 판이 끝나면 다 같이 대기방으로 돌아온 뒤 [게임 시작하기] 가능 */
        startBtn.textContent = T.shell.startLockedPlaying;
        startBtn.disabled = true;
      } else {
        startBtn.textContent = isHost ? T.room.startHost : T.room.startGuest;
        startBtn.disabled = !isHost || !valid;
      }
      startBtn.onclick = function () {
        if (startBtn.disabled) return;
        startBtn.disabled = true;
        NB.sfx.play('tap');
        NB.post('api/room/' + res.code + '/start', {}).then(function (r2) {
          if (r2 && r2.ok) NB.applyRoom(r2);
          else { startBtn.disabled = false; if (r2) NB.toast(r2.error || '시작할 수 없어요', 'bad'); }
        });
      };
    }
    if (leaveBtn) {
      leaveBtn.textContent = isHost ? T.room.leaveHost : T.room.leaveGuest;
      leaveBtn.onclick = function () { NB.leaveRoom(); };
    }
    setRoomTab(NB.roomTab, true);
    /* v1.9.4 — 방장이 게임을 바꿔 반영됐을 때(참가자 폴링 포함) 눈에 띄게 안내 */
    if (NB._roomGameSeen && NB._roomGameSeen.code === res.code && NB._roomGameSeen.game !== res.game) {
      NB.toast(T.online.gameChangedPrefix + meta.name + T.online.gameChangedMid + NB.josaRo(meta.name) + T.online.gameChangedSuffix, 'good', 1600);
    }
    NB._roomGameSeen = { code: res.code, game: res.game };
    var sheetScroll = document.querySelector ? document.querySelector('#room-tab-body .room-sheet-scroll') : null;
    if (sheetScroll && NB._sheetScrollCode === res.code && NB._sheetScroll) sheetScroll.scrollTop = NB._sheetScroll;
    NB._sheetScrollCode = res.code;
  }
  /* v1.9.3 — 대기방에서 방장이 게임 종류를 바꾼다 (인원이 맞는 게임만 · 시작 전/waiting 에서만) */
  function openChangeGameModal(res) {
    if (!(res.you && res.you.host)) { NB.toast(T.shell.changeGameHostOnly, '', 1500); return; }
    var games = NB.allGames();
    var FEAT = ['muffin_time', 'quoridor', 'indian_poker', 'halli', 'davinci', 'black_white', 'onecard', 'gomoku'];
    var ordered = [];
    FEAT.forEach(function (id) { for (var i = 0; i < games.length; i++) if (games[i].id === id) { ordered.push(games[i]); break; } });
    games.forEach(function (g) { if (FEAT.indexOf(g.id) < 0) ordered.push(g); });
    var nPlayers = (res.players || []).length;
    NB.openModal(function (card, close) {
      NB.modalHead(card, T.shell.changeGameTitle, close);
      var body = el('div', 'modal-body');
      var grid = el('div', 'cg-grid');
      ordered.forEach(function (g) {
        var counts = (g.counts && g.counts.length) ? g.counts : null;
        if (!counts) counts = (g.min === g.max) ? [g.min] : [g.min, g.max];
        var fits = counts.indexOf(nPlayers) >= 0;
        var cur = g.id === res.game;
        var b = el('button', 'cg-item' + (cur ? ' on' : '') + (fits ? '' : ' off'));
        b.type = 'button';
        b.setAttribute('data-game', g.id);
        b.style.setProperty('--ac', g.color || '#B9814F');
        var art = el('span', 'cg-art');
        art.innerHTML = (NB.artHtml && NB.artHtml(g.id)) || NB.iconHtml(g.icon) || '';
        b.appendChild(art);
        b.appendChild(el('span', 'cg-name', g.name));
        var noFitTxt = nPlayers + T.online.changeGameNoFit + ' · ' + (counts.length === 1 ? (counts[0] + T.online.changeGameOnly) : (counts.join('·') + '인'));
        b.appendChild(el('span', 'cg-meta', cur ? '지금 게임' : (fits ? (NB.tileMeta ? NB.tileMeta(g) : (g.min + '~' + g.max + '인')) : noFitTxt)));
        b.disabled = !fits || cur;
        b.onclick = function () {
          if (b.disabled) return;
          b.disabled = true;
          NB.sfx.play('tap');
          NB.post('api/room/' + res.code + '/config', { game: g.id }).then(function (r2) {
            if (r2 && r2.ok) { close(); NB.lobbySig = ''; NB.applyRoom(r2); }
            else { b.disabled = false; if (r2) NB.toast(r2.error || '게임을 바꾸지 못했어요', 'bad'); }
          });
        };
        grid.appendChild(b);
      });
      body.appendChild(grid);
      card.appendChild(body);
    });
  }
  NB.openChangeGameModal = openChangeGameModal;

  NB.renderRoom = function () { if (NB.room) renderRoomLobby(NB.room); };

})();
