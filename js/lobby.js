/* 미니멀 테이블 — 홈 로비·프로필·열린 방·방 만들기/입장 (lobby.js)
   담당: 내 전적/닉네임 모달, 15종 게임 그리드(핵심 6종 정렬), 게임 소개 시트,
         방 만들기/코드 입장/열린 방 목록, 로비 폴링. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var clear = NB.clear;
  var T = NB.TEXT;

  /* ---------------- profile ---------------- */
  function setProfile(p) {
    NB.profile = p;
    /* v2.1.0 — 프로필 응답의 최신 코인·아바타를 상점 경제 상태와 맞춘다 (게임 보상 후 자동 갱신) */
    if (p && NB.shop && NB.shop.econ) {
      if (typeof p.coins === 'number') NB.shop.econ.coins = p.coins;
      if (p.avatar) {
        NB.shop.econ.skin = p.avatar.skin;
        NB.shop.econ.hat = p.avatar.hat;
        NB.shop.econ.face = p.avatar.face;
        NB.shop.econ.acc = p.avatar.acc;
        NB.shop.econ.avatar = p.avatar;
      }
    }
    renderProfileChip();
  }
  NB.setProfile = setProfile;
  NB.renderProfileChip = function () { renderProfileChip(); };

  function renderProfileChip() {
    var p = NB.profile || { name: '플레이어', wins: 0, losses: 0, streak: 0, best: 0, played: 0, perGame: {} };
    var nm = p.name || '플레이어';
    var av = $('prof-avatar');
    if (av) av.textContent = nm.slice(0, 1);
    var n = $('prof-name');
    if (n) n.textContent = nm;
    var r = $('prof-rec');
    if (r) {
      var txt = p.wins + '승 ' + p.losses + '패';
      if (p.streak >= 2) txt += ' · 🔥' + p.streak + '연승';
      r.textContent = txt;
    }
    NB.renderGameGrid();
    if (NB.updateCoinPills) NB.updateCoinPills();
  }

  function loadProfile() {
    return NB.api('api/profile').then(function (res) {
      if (res && res.ok && res.profile) setProfile(res.profile);
      else renderProfileChip();
    });
  }
  NB.loadProfile = loadProfile;

  function openProfileModal() {
    var p = NB.profile || { name: '플레이어', wins: 0, losses: 0, streak: 0, best: 0, played: 0, perGame: {} };
    NB.openModal(function (card, close) {
      NB.modalHead(card, T.lobby.profileTitle, close);
      var body = el('div', 'modal-body');
      /* v2.1.0 — 내 아바타 미리보기 + 상점에서 꾸미기 바로가기 */
      if (NB.avatar) {
        var meRow = el('div', 'prof-me-row');
        var meBox = el('div', 'prof-me-avatar');
        meBox.innerHTML = NB.avatar.svg((NB.profile && NB.profile.avatar) || (NB.shop && NB.shop.econ) || { skin: 'bear', hat: 'none', face: 'none', acc: 'none' }, { uid: 'prof' });
        meRow.appendChild(meBox);
        var meTxt = el('div', 'prof-me-txt');
        meTxt.appendChild(el('b', 'prof-me-name', p.name || '플레이어'));
        meTxt.appendChild(el('span', 'prof-me-coins', '🪙 ' + ((NB.profile && NB.profile.coins) || (NB.shop && NB.shop.econ && NB.shop.econ.coins) || 0) + ' 코인'));
        meRow.appendChild(meTxt);
        var shopGo = el('button', 'btn primary sm prof-me-shop', '상점에서 꾸미기');
        shopGo.type = 'button';
        shopGo.id = 'btn-prof-shop';
        shopGo.onclick = function () { close(); if (NB.shopOpen) NB.shopOpen('me'); };
        meRow.appendChild(shopGo);
        body.appendChild(meRow);
      }
      var grid = el('div', 'record-grid');
      var boxes = [
        { num: p.wins, label: '승리' },
        { num: p.losses, label: '패배' },
        { num: p.streak, label: '연승 콤보', hot: p.streak >= 2 },
      ];
      boxes.forEach(function (b) {
        var box = el('div', 'record-box' + (b.hot ? ' hot' : ''));
        box.appendChild(el('div', 'rb-num', String(b.num)));
        box.appendChild(el('div', 'rb-label', b.label));
        grid.appendChild(box);
      });
      body.appendChild(grid);
      body.appendChild(el('div', 'field-label', '닉네임'));
      var input = el('input', 'nick-input');
      input.type = 'text';
      input.maxLength = 12;
      input.value = p.name || '';
      input.placeholder = '1~12자';
      input.setAttribute('aria-label', '닉네임');
      body.appendChild(input);
      var saveBtn = el('button', 'btn primary block', T.lobby.saveNick);
      saveBtn.type = 'button';
      saveBtn.style.marginTop = '10px';
      saveBtn.onclick = function () {
        var v = (input.value || '').trim();
        if (!v) { NB.toast(T.lobby.nickEmpty, 'bad'); return; }
        saveBtn.disabled = true;
        NB.post('api/profile', { name: v }).then(function (res) {
          saveBtn.disabled = false;
          if (res && res.ok && res.profile) {
            setProfile(res.profile);
            NB.toast(T.lobby.nickSaved, 'good');
            close();
            if (NB.screen === 'room') NB.renderRoom && NB.renderRoom();
          } else {
            NB.toast((res && res.error) || '저장 실패', 'bad');
          }
        });
      };
      body.appendChild(saveBtn);

      var games = (NB.data && NB.data.games) || NB.allGames();
      body.appendChild(el('div', 'field-label', '게임별 전적'));
      games.forEach(function (g) {
        var rec = (p.perGame && p.perGame[g.id]) || { wins: 0, losses: 0, played: 0 };
        var row = el('div', 'per-game-row');
        row.appendChild(el('span', '', g.name));
        row.appendChild(el('b', '', rec.wins + '승 ' + rec.losses + '패'));
        body.appendChild(row);
      });
      body.appendChild(el('p', '', '최고 연승: ' + (p.best || 0) + ' · 총 ' + (p.played || 0) + '판'));
      card.appendChild(body);
    });
  }
  NB.openProfileModal = openProfileModal;

  /* ---------------- lobby ---------------- */
  function playerCountLabel(g) {
    var counts = g.counts && g.counts.length ? g.counts : null;
    if (!counts) {
      if (g.id === 'quoridor') counts = [2, 4];
      else if (g.min === g.max) counts = [g.min];
      else counts = [g.min, g.max];
    }
    if (counts.length === 1) return counts[0] + '인';
    var contiguous = true;
    for (var i = 1; i < counts.length; i++) if (counts[i] !== counts[i - 1] + 1) contiguous = false;
    return contiguous ? (counts[0] + '~' + counts[counts.length - 1] + '인') : (counts.join('·') + '인');
  }
  NB.playerCountLabel = playerCountLabel;

  function tileMeta(g) {
    return playerCountLabel(g) + ' · ' + (g.mins || 3) + '분';
  }
  NB.tileMeta = tileMeta;

  /* v1.9.5 — 맨 위 핵심 7종 순서: 쿼리도 · 인디언 포커 · 할리갈리 · 다빈치 코드 · 흑과 백 · 원카드 · 오목 */
  var FEATURED = ['muffin_time', 'quoridor', 'indian_poker', 'halli', 'davinci', 'black_white', 'onecard', 'gomoku'];
  var FEATURED_BADGE = 4;
  NB.FEATURED = FEATURED;
  function renderGameGrid() {
    var grid = $('game-grid');
    if (!grid) return;
    var games = (NB.data && NB.data.games) || NB.allGames();
    var lc = $('lobby-count');
    if (lc) lc.textContent = games.length + '가지 게임';
    /* 같은 목록이면 DOM 을 다시 만들지 않는다 — 스크롤 위치도 그대로 */
    var sig = (NB.mood || '') + '|' + games.map(function (g) { return g.id + ':' + g.name + ':' + g.icon + ':' + g.color; }).join(',');
    if (grid.__sig === sig && grid.childNodes.length) return;
    var keepTop = grid.scrollTop || 0;
    grid.__sig = sig;
    clear(grid);
    /* 맨 위 6개(핵심)를 먼저: 쿼리도 · 인디언 포커 · 할리갈리 · 다빈치 코드 · 원카드 · 오목 */
    var ordered = [];
    FEATURED.forEach(function (id) {
      for (var i = 0; i < games.length; i++) if (games[i].id === id) { ordered.push(games[i]); break; }
    });
    games.forEach(function (g) { if (FEATURED.indexOf(g.id) < 0) ordered.push(g); });
    ordered.forEach(function (g, idx) {
      var feat = idx < FEATURED_BADGE;
      var btn = el('button', 'game-tile game-tile-big' + (feat ? ' featured' : '') + ' gt-c-' + g.id);
      btn.type = 'button';
      btn.setAttribute('role', 'listitem');
      btn.setAttribute('aria-label', g.name + ' — 대기방 열기');
      btn.style.setProperty('--ac', g.color || '#B9814F');
      var top = el('span', 'gt-top');
      var dot = el('i', 'gt-dot');
      dot.setAttribute('aria-hidden', 'true');
      top.appendChild(dot);
      if (feat) top.appendChild(el('span', 'gt-star', '추천'));
      btn.appendChild(top);
      var art = el('span', 'gt-art');
      art.setAttribute('aria-hidden', 'true');
      /* v1.9.1 — 홈 선반 카드는 토이풍 입체 일러스트(NB.artHtml)를 우선 사용 */
      art.innerHTML = (NB.artHtml && NB.artHtml(g.id)) || NB.iconHtml(g.icon) || '';
      btn.appendChild(art);
      var txt = el('span', 'gt-text');
      txt.appendChild(el('span', 'gt-name', g.name));
      /* v1.9.7 — 인원수와 소요 시간을 나눠 둔다: 키티 테마는 인원수만 알약 배지로, 곰 테마는 .gt-meta 전체를 숨긴다 */
      var meta = el('span', 'gt-meta');
      meta.appendChild(el('span', 'gt-meta-players', playerCountLabel(g)));
      meta.appendChild(el('span', 'gt-meta-time', ' · ' + (g.mins || 3) + '분'));
      txt.appendChild(meta);
      btn.appendChild(txt);
      btn.onclick = function () { NB.sfx.play('tap'); enterWaitingRoom(g); };
      grid.appendChild(btn);
    });
    if (keepTop) grid.scrollTop = keepTop;
  }
  NB.renderGameGrid = renderGameGrid;

  function openGameSheet(g) {
    var modes = NB.timerModeLabels(g);
    NB.sheetTimer = NB.sheetTimer && modes.some(function (m) { return m.id === NB.sheetTimer; }) ? NB.sheetTimer : 'normal';
    NB.openModal(function (card, close) {
      NB.modalHead(card, g.name, close, NB.iconHtml(g.icon) || '', g.color);
      card.style.setProperty('--ac', g.color);
      var body = el('div', 'modal-body');
      body.appendChild(el('p', 'sheet-desc', g.desc));
      body.appendChild(el('p', 'sheet-quick', tileMeta(g) + ' · 턴 제한 ' + (NB.timerSecsFor(g, 'normal') || g.baseTimer || 20) + '초'));

      var det = el('details', 'rules-fold');
      det.appendChild(el('summary', 'rules-summary', T.lobby.ruleView));
      var ul = el('ul', 'rules-list');
      ul.style.setProperty('--ac', g.color);
      (g.rules || []).forEach(function (r) { ul.appendChild(el('li', '', r)); });
      det.appendChild(ul);
      body.appendChild(det);

      body.appendChild(el('div', 'field-label', T.lobby.timerLabel));
      var chips = el('div', 'chips');
      chips.style.marginTop = '6px';
      var chipEls = [];
      modes.forEach(function (m) {
        var c = el('button', 'chip' + (m.id === NB.sheetTimer ? ' on' : ''), m.text);
        c.type = 'button';
        c.setAttribute('data-timer', m.id);
        c.onclick = function () {
          NB.sheetTimer = m.id;
          chipEls.forEach(function (x) { x.classList.remove('on'); });
          c.classList.add('on');
          NB.sfx.play('tap');
        };
        chipEls.push(c);
        chips.appendChild(c);
      });
      body.appendChild(chips);
      card.appendChild(body);

      var actions = el('div', 'modal-actions');
      var invite = el('button', 'btn ghost', T.lobby.sheetInvite);
      invite.type = 'button';
      invite.onclick = function () { invite.disabled = true; NB.sfx.play('tap'); createRoom(g.id, NB.sheetTimer, false); };
      var solo = el('button', 'btn primary', T.lobby.sheetSolo);
      solo.type = 'button';
      solo.onclick = function () { solo.disabled = true; NB.sfx.play('tap'); createRoom(g.id, NB.sheetTimer, true); };
      actions.appendChild(invite);
      actions.appendChild(solo);
      card.appendChild(actions);
    });
  }
  NB.openGameSheet = openGameSheet;

  /* 로비에서 게임 타일을 누르면 → 바로 그 게임의 대기방(초대·설정·룰)으로 들어간다 */
  function enterWaitingRoom(g) {
    if (NB.creatingRoom) return;
    NB.creatingRoom = true;
    /* v2.5.2 — 타이머를 같이 보내지 않는다: 서버가 이 사람이 이 게임에서 마지막으로 고른 타이머·설정을 이어받는다 */
    NB.post('api/rooms', { game: g.id }).then(function (res) {
      NB.creatingRoom = false;
      if (res && res.ok) {
        NB.closeModal();
        NB.code = res.code;
        NB.applyRoom(res);
        return;
      }
      if (res && res.offline) {
        /* 미리보기(오프라인)에서는 대기방을 못 열므로 게임 소개 시트를 보여 준다 */
        openGameSheet(g);
        return;
      }
      NB.toast((res && res.error) || '대기방을 만들지 못했어요', 'bad');
    });
  }
  NB.enterWaitingRoom = enterWaitingRoom;

  function createRoom(game, timer, withBot) {
    NB.post('api/rooms', { game: game, timer: timer }).then(function (res) {
      if (!res || !res.ok) { NB.toast((res && res.error) || T.lobby.createFail, 'bad'); return; }
      NB.closeModal();
      NB.code = res.code;
      NB.applyRoom(res);
      if (withBot) {
        NB.post('api/room/' + res.code + '/addbot', {}).then(function (res2) {
          if (res2 && res2.ok) {
            applyRoom(res2);
            NB.post('api/room/' + res.code + '/start', {}).then(function (res3) {
              if (res3 && res3.ok) applyRoom(res3);
              else NB.toast((res3 && res3.error) || T.lobby.startFail, 'bad');
            });
          }
        });
      }
    });
  }
  NB.createRoom = createRoom;

  function joinRoom(code) {
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length < 4) { NB.toast(T.lobby.joinHint, 'bad'); return; }
    /* 웹 어댑터: ?room= 링크 자동 입장(core.js applyInviteFromUrl)이 성공/실패를 알 수 있게 promise 를 돌려준다 */
    return NB.post('api/room/' + code + '/join', {}).then(function (res) {
      if (!res || !res.ok) { NB.toast((res && res.error) || T.lobby.joinFail, 'bad'); return res; }
      NB.sfx.play('tap');
      NB.code = res.code;
      NB.applyRoom(res);
      return res;
    });
  }
  NB.joinRoom = joinRoom;

  NB.roomsCache = null;
  NB.roomsOpen = false;

  function renderRoomsInto(list, offline) {
    if (!list) return;
    clear(list);
    if (offline) {
      list.appendChild(el('div', 'empty-note', T.lobby.previewNote));
      return;
    }
    var rooms = NB.roomsCache || [];
    if (!rooms.length) {
      list.appendChild(el('div', 'empty-note', T.lobby.emptyRooms));
      return;
    }
    rooms.forEach(function (r) {
      var g = NB.gameMeta(r.game) || { name: r.game, color: '#00E5FF' };
      var row = el('div', 'room-row');
      row.appendChild(el('span', 'r-code', r.code));
      var info = el('div', 'r-info');
      info.appendChild(el('div', 'r-game', g.name + ' · ' + r.count + '/' + r.max + '명'));
      var sub = el('div', 'r-sub');
      var dot = el('span', 'status-dot' + (r.status === 'playing' ? ' playing' : ''));
      sub.appendChild(dot);
      sub.appendChild(document.createTextNode((r.status === 'playing' ? '진행 중' : '대기 중') + ' · ' + (r.names || []).join(', ')));
      info.appendChild(sub);
      row.appendChild(info);
      var canJoin = r.status === 'waiting' && !r.full;
      var btn = el('button', 'btn sm ' + (canJoin ? 'primary' : 'ghost'), canJoin ? '참여' : '진행 중');
      btn.type = 'button';
      btn.disabled = !canJoin;
      btn.onclick = function () { NB.closeModal(); joinRoom(r.code); };
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function updateRoomsBadge(offline) {
    var b = $('rooms-count');
    var btn = $('btn-rooms');
    var n = offline ? 0 : ((NB.publicRoomsCache && NB.publicRoomsCache.length) || 0);
    if (b) b.textContent = offline ? '—' : String(n);
    /* v1.9.4 — 🌐 온라인 버튼: 공개 방이 없어도 접속 중인 친구를 볼 수 있게 로비에 항상 표시 */
    if (btn) {
      btn.style.display = offline ? 'none' : '';
      btn.setAttribute('aria-label', '온라인 · 공개 방 ' + n + '개 보기');
    }
  }
  NB.updateRoomsBadge = updateRoomsBadge;

  function openRoomsModal() {
    NB.roomsOpen = true;
    NB.openModal(function (card, close) {
      NB.modalHead(card, T.lobby.roomsTitle, close);
      var body = el('div', 'modal-body');
      var list = el('div', 'rooms-list');
      list.id = 'rooms-modal-list';
      body.appendChild(list);
      card.appendChild(body);
      renderRoomsInto(list);
      refreshRooms();
    });
    NB.afterModalClose = function () { NB.roomsOpen = false; };
  }

  /* ---------------- v1.9.6: 재접속 복귀 배너 ---------------- */
  function hideRejoinBanner() {
    var box = $('lobby-rejoin');
    if (!box) return;
    clear(box);
    box.style.display = 'none';
  }

  function renderRejoinBanner(info) {
    var box = $('lobby-rejoin');
    if (!box) return;
    clear(box);
    if (!info) { box.style.display = 'none'; return; }
    box.style.display = '';
    var meta = NB.gameMeta(info.game) || { name: info.game };
    var playing = info.status === 'playing' && !(info.you && info.you.inWaiting);
    var main = el('button', 'btn primary lobby-rejoin-main');
    main.type = 'button';
    main.id = 'btn-rejoin-room';
    if (playing) {
      main.appendChild(el('span', 'lr-main-txt', T.lobby.rejoinPlaying));
      main.appendChild(el('span', 'lr-sub-txt', meta.name + ' · ' + T.lobby.rejoinPlayingSub));
    } else {
      main.appendChild(el('span', 'lr-main-txt', T.lobby.rejoinWaitingPrefix + info.code + T.lobby.rejoinWaitingSuffix));
      main.appendChild(el('span', 'lr-sub-txt', meta.name + ' · ' + T.lobby.rejoinWaitingSub));
    }
    main.onclick = function () {
      if (main.disabled) return;
      main.disabled = true;
      try { NB.sfx.play('tap'); } catch (e0) {}
      NB.post('api/room/' + info.code + '/join', {}).then(function (res) {
        main.disabled = false;
        if (res && res.ok) {
          NB.lastRoom = null;
          NB.code = res.code;
          NB.applyRoom(res);
        } else {
          if (res && res.error) NB.toast(res.error, 'bad');
          NB.checkLastRoom();
        }
      });
    };
    var leave = el('button', 'btn ghost lobby-rejoin-leave', T.lobby.rejoinLeave);
    leave.type = 'button';
    leave.id = 'btn-rejoin-leave';
    leave.setAttribute('aria-label', T.lobby.rejoinLeaveAria);
    leave.onclick = function () {
      if (leave.disabled) return;
      leave.disabled = true;
      try { NB.sfx.play('tap'); } catch (e1) {}
      var code = info.code;
      if (NB.clearLastRoom) NB.clearLastRoom();
      hideRejoinBanner();
      NB.post('api/room/' + code + '/leave', {}).then(function () {});
    };
    box.appendChild(main);
    box.appendChild(leave);
  }

  /* 마지막으로 있던 방이 아직 살아 있으면(waiting/playing) 로비 상단에 복귀 배너를 띄우고,
     닫힌 방 · 이미 나간 방이면 저장된 코드를 자동 정리한다. */
  NB.checkLastRoom = function () {
    if (NB.screen !== 'lobby') return Promise.resolve();
    var code = NB.lastRoomCode ? NB.lastRoomCode() : '';
    if (!code) { NB.lastRoom = null; hideRejoinBanner(); return Promise.resolve(); }
    return NB.api('api/room/' + code + '?peek=1').then(function (res) {
      if (res && res.ok && res.peek && res.you && res.you.inRoom &&
          (res.status === 'waiting' || res.status === 'playing')) {
        NB.lastRoom = res;
        renderRejoinBanner(res);
      } else {
        NB.lastRoom = null;
        if (NB.clearLastRoom) NB.clearLastRoom();
        else { try { NB.writeLocal('nb_last_room', ''); } catch (e) {} }
        hideRejoinBanner();
      }
    });
  };

  function refreshRooms() {
    if (NB.screen !== 'lobby') return Promise.resolve();
    /* v1.9.4 — 🌐 온라인(공개 방 + 접속 중인 친구)도 같이 갱신 */
    if (NB.refreshOnline) NB.refreshOnline();
    /* v1.9.6 — 아직 살아 있는 내 방 복귀 배너 갱신 */
    if (NB.checkLastRoom) NB.checkLastRoom();
    return NB.api('api/rooms').then(function (res) {
      if (res && res.ok) {
        NB.offline = false;
        NB.roomsCache = res.rooms || [];
        updateRoomsBadge(false);
        if (NB.roomsOpen) renderRoomsInto($('rooms-modal-list'), false);
      } else if (res && res.offline) {
        NB.roomsCache = null;
        updateRoomsBadge(true);
        if (NB.roomsOpen) renderRoomsInto($('rooms-modal-list'), true);
      }
    });
  }
  NB.refreshRooms = refreshRooms;

  function startLobbyPoll() {
    NB.stopPoll();
    NB.pollKind = 'lobby';
    NB.lobbyTimer = setInterval(function () { if (!document.hidden && NB.screen === 'lobby') refreshRooms(); }, 2600);
  }

  NB.startLobbyPoll = startLobbyPoll;
})();
