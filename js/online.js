/* 빅게임 — 온라인 (online.js)
   담당: 접속 감지(heartbeat 20초) · 온라인 초대 폴링(3.5초)/토스트 카드
         · 대기방 초대 시트의 '온라인 유저 초대' 목록 · 로비 🌐 온라인(공개 방 + 접속 중인 친구).
   ※ 초대 코드/카톡 링크 초대·대기방 렌더는 js/room.js, 로비는 js/lobby.js 를 보세요. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var clear = NB.clear;
  var T = NB.TEXT;
  var O = T.online;

  NB._invitesShown = {};
  NB._invitedSent = {};
  NB._invitePollBusy = false;
  NB._heartbeatTimer = null;
  NB._inviteTimer = null;
  NB.publicRoomsCache = [];
  NB.presenceCache = [];
  NB.onlineOpen = false;

  function statusText(s) {
    if (s === 'playing') return O.statusPlaying;
    if (s === 'waiting') return O.statusWaiting;
    return O.statusLobby;
  }
  NB.onlineStatusText = statusText;

  /* ---------------- heartbeat (접속 중 표시) ---------------- */
  NB.heartbeat = function () {
    return NB.post('api/heartbeat', {});
  };

  /* ---------------- v1.9.6: 탭 닫기·숨김 순간 이탈 신호 (away) ----------------
     pagehide / visibilitychange(hidden) 에서 sendBeacon 또는 fetch(keepalive) 로
     POST api/room/<code>/away 를 즉시 보내 상대 화면에 '⚠️ 연결 끊김' 이 뜨게 한다.
     (sendBeacon 은 헤더를 못 넣으므로 웹은 client_id·player_id 를 주소/본문에 함께 넣는다) */
  NB.sendAway = function () {
    var code = NB.code;
    if (!code) return false;
    var cid = NB.clientId || '';
    var url = 'api/room/' + encodeURIComponent(code) + '/away';
    var q = [];
    if (cid) q.push('client_id=' + encodeURIComponent(cid));
    if (NB.gid) q.push('player_id=' + encodeURIComponent(NB.gid));
    if (q.length) url += '?' + q.join('&');
    var payload = JSON.stringify({ client_id: cid, player_id: NB.gid });
    try {
      if (typeof navigator !== 'undefined' && navigator && typeof navigator.sendBeacon === 'function') {
        var blob = new Blob([payload], { type: 'application/json' });
        return navigator.sendBeacon(url, blob) !== false;
      }
    } catch (e) {}
    try {
      var headers = { 'Content-Type': 'application/json' };
      if (cid) headers['X-Client-Id'] = cid;
      fetch(url, { method: 'POST', keepalive: true, headers: headers, body: payload });
      return true;
    } catch (e2) {}
    return false;
  };

  /* ---------------- 온라인 초대: 내가 받은 pending 초대 폴링 ---------------- */
  NB.checkInvites = function () {
    if (NB._invitePollBusy) return Promise.resolve();
    if (document.hidden) return Promise.resolve();
    NB._invitePollBusy = true;
    return NB.api('api/invites').then(function (res) {
      NB._invitePollBusy = false;
      if (res && res.ok) {
        NB._invitesCache = res.invites || [];
        syncInviteToasts(NB._invitesCache);
      }
    });
  };

  function removeInviteCard(id) {
    var card = NB._invitesShown[id];
    if (card && card.parentNode) card.parentNode.removeChild(card);
    delete NB._invitesShown[id];
  }

  function clearInviteCards() {
    Object.keys(NB._invitesShown).forEach(function (id) { removeInviteCard(id); });
  }
  NB.clearInviteCards = clearInviteCards;

  function setBusy(card, on) {
    if (!card) return;
    card.__busy = !!on;
    if (card.classList) card.classList.toggle('busy', !!on);
  }

  function syncInviteToasts(list) {
    var root = $('invite-toast-root');
    if (!root) return;
    var ids = {};
    (list || []).forEach(function (inv) { ids[String(inv.id)] = inv; });
    Object.keys(NB._invitesShown).forEach(function (id) {
      var c = NB._invitesShown[id];
      if (!ids[id] && !(c && c.__busy)) removeInviteCard(id);
    });
    (list || []).forEach(function (inv) {
      if (!NB._invitesShown[String(inv.id)]) showInviteCard(inv);
    });
  }

  function showInviteCard(inv) {
    var root = $('invite-toast-root');
    if (!root) return;
    var id = String(inv.id);
    if (NB._invitesShown[id]) return;
    var meta = NB.gameMeta(inv.game) || {};
    var gameName = inv.game_name || meta.name || inv.game || '';
    var card = el('div', 'invite-toast');
    card.id = 'invite-toast-' + id;
    card.setAttribute('data-invite', id);

    var top = el('div', 'invite-toast-top');
    var art = el('span', 'invite-toast-art');
    art.style.setProperty('--ac', meta.color || '#B9814F');
    art.innerHTML = (NB.artHtml && NB.artHtml(inv.game)) || NB.iconHtml(meta.icon) || '';
    top.appendChild(art);
    var txt = el('div', 'invite-toast-txt');
    txt.appendChild(el('b', 'invite-toast-title', (inv.from_name || '친구') + O.invitedRoomPrefix + gameName + O.invitedRoomSuffix));
    if (inv.room_code) txt.appendChild(el('span', 'invite-toast-sub', O.inviteCodePrefix + inv.room_code));
    top.appendChild(txt);
    card.appendChild(top);

    var acts = el('div', 'invite-toast-acts');
    var no = el('button', 'btn ghost sm invite-toast-no', O.decline);
    no.type = 'button';
    no.onclick = function () { declineInvite(inv, card); };
    var yes = el('button', 'btn primary sm invite-toast-yes', O.accept);
    yes.type = 'button';
    yes.onclick = function () { acceptInvite(inv, card); };
    acts.appendChild(no);
    acts.appendChild(yes);
    card.appendChild(acts);

    root.appendChild(card);
    NB._invitesShown[id] = card;
  }

  function declineInvite(inv, card) {
    if (card && card.__busy) return;
    try { NB.sfx.play('tap'); } catch (e) {}
    setBusy(card, true);
    NB.post('api/invites/' + inv.id + '/decline', {}).then(function () {
      removeInviteCard(String(inv.id));
    });
  }

  function acceptInvite(inv, card) {
    if (card && card.__busy) return;
    try { NB.sfx.play('tap'); } catch (e) {}
    setBusy(card, true);
    var prevCode = NB.code;
    function go() {
      NB.post('api/invites/' + inv.id + '/accept', {}).then(function (res) {
        if (res && res.ok) {
          clearInviteCards();
          NB.offline = false;
          if (NB.closeModal) NB.closeModal();
          NB.code = res.code;
          try { NB.sfx.play('join'); } catch (e2) {}
          NB.applyRoom(res);
          NB.toast(O.acceptedToast, 'good', 1500);
        } else {
          setBusy(card, false);
          removeInviteCard(String(inv.id));
          if (res && res.error) NB.toast(res.error, 'bad');
          NB.checkInvites();
        }
      });
    }
    if (prevCode && prevCode !== inv.room_code) {
      /* 다른 방/게임에 있었으면 그 방에서 나온 뒤 초대받은 방으로 들어간다 */
      NB.goLobby();
      NB.post('api/room/' + prevCode + '/leave', {}).then(go);
    } else {
      go();
    }
  }

  /* ---------------- 대기방 초대 시트: 온라인 유저 초대 목록 ---------------- */
  function sendInvite(u, room, btn) {
    if (btn.disabled) return;
    btn.disabled = true;
    try { NB.sfx.play('tap'); } catch (e) {}
    NB.post('api/invites', { to: u.id, room: room }).then(function (res) {
      if (res && res.ok) {
        NB._invitedSent[u.id] = room;
        btn.textContent = O.invited;
        btn.classList.remove('primary');
        btn.classList.add('ghost');
        NB.toast((u.name || '친구') + O.sentToast, 'good', 1500);
      } else if (res && res.duplicate) {
        NB._invitedSent[u.id] = room;
        btn.textContent = O.invited;
        NB.toast(O.alreadySent, '', 1400);
      } else {
        btn.disabled = false;
        if (res && res.error) NB.toast(res.error, 'bad');
      }
    });
  }

  NB.fillOnlineInviteList = function (roomCode) {
    var url = 'api/presence' + (roomCode ? ('?room=' + encodeURIComponent(roomCode)) : '');
    return NB.api(url).then(function (res) {
      var list = document.getElementById('inv-online-list');
      if (!list) return;
      clear(list);
      if (!res || !res.ok) {
        list.appendChild(el('p', 'inv-online-empty', O.loadFail));
        return;
      }
      var users = res.users || [];
      NB.presenceCache = users;
      if (!users.length) {
        list.appendChild(el('p', 'inv-online-empty', O.noOnline));
        return;
      }
      users.forEach(function (u) {
        var row = el('div', 'inv-online-row');
        row.setAttribute('data-pub', u.id);
        var dot = el('span', 'inv-online-dot');
        dot.style.setProperty('--pc', u.color || '#C2703D');
        /* v2.1.0 — 온라인 친구도 장착한 동물 캐릭터 그대로 */
        if (u.avatar && NB.avatar) {
          dot.classList.add('inv-online-av');
          dot.innerHTML = NB.avatar.svg(u.avatar, { uid: 'onl', cls: 'av-dot' });
        } else {
          dot.appendChild(el('b', '', (u.name || '플레이어').slice(0, 1)));
        }
        row.appendChild(dot);
        var info = el('div', 'inv-online-info');
        info.appendChild(el('div', 'inv-online-name', u.name || '플레이어'));
        info.appendChild(el('div', 'inv-online-sub', statusText(u.status)));
        row.appendChild(info);
        if (!roomCode) {
          row.appendChild(el('span', 'inv-online-note', O.makeRoomFirst));
        } else {
          var sent = !!(u.invited || NB._invitedSent[u.id] === roomCode);
          var btn = el('button', 'btn sm inv-online-btn ' + (sent ? 'ghost' : 'primary'), sent ? O.invited : O.invite);
          btn.type = 'button';
          btn.setAttribute('data-pub', u.id);
          btn.disabled = sent;
          if (!sent) btn.onclick = function () { sendInvite(u, roomCode, btn); };
          row.appendChild(btn);
        }
        list.appendChild(row);
      });
    });
  };

  /* ---------------- 로비 🌐 온라인: 공개 방 + 접속 중인 친구 ---------------- */
  NB.refreshPresence = function () {
    return NB.api('api/presence').then(function (res) {
      if (res && res.ok) {
        NB.presenceCache = res.users || [];
        if (NB.onlineOpen) renderOnlineModal();
      }
    });
  };

  NB.refreshOnline = function () {
    if (NB.screen !== 'lobby' && !NB.onlineOpen) return Promise.resolve();
    return NB.api('api/rooms/public').then(function (res) {
      if (res && res.ok) {
        NB.publicRoomsCache = res.rooms || [];
        if (NB.updateRoomsBadge) NB.updateRoomsBadge(false);
        if (NB.onlineOpen) {
          renderOnlineModal();
          NB.refreshPresence();
        }
      }
    });
  };

  function publicRoomCard(r) {
    var meta = NB.gameMeta(r.game) || {};
    var card = el('div', 'pub-room-card' + (r.joinable ? '' : ' off'));
    card.setAttribute('data-room', r.code);
    var art = el('span', 'pub-room-art');
    art.style.setProperty('--ac', r.color || meta.color || '#B9814F');
    art.innerHTML = (NB.artHtml && NB.artHtml(r.game)) || NB.iconHtml(r.icon || meta.icon) || '';
    card.appendChild(art);
    var info = el('div', 'pub-room-info');
    var line1 = el('div', 'pub-room-name');
    line1.appendChild(el('b', '', r.gameName || meta.name || r.game));
    line1.appendChild(el('span', 'pub-room-status' + (r.status === 'playing' ? ' playing' : ''), r.status === 'playing' ? O.roomPlaying : O.roomWaiting));
    info.appendChild(line1);
    info.appendChild(el('div', 'pub-room-sub', O.hostPrefix + (r.hostName || '플레이어') + ' · ' + r.count + '/' + r.max + O.peopleSuffix));
    card.appendChild(info);
    var label = r.joinable ? O.join : (r.status === 'playing' ? O.roomPlaying : O.full);
    var btn = el('button', 'btn sm inv-pub-join ' + (r.joinable ? 'primary' : 'ghost'), label);
    btn.type = 'button';
    btn.setAttribute('data-join', r.code);
    btn.disabled = !r.joinable;
    btn.onclick = function () {
      if (btn.disabled) return;
      try { NB.sfx.play('tap'); } catch (e) {}
      NB.closeModal();
      NB.joinRoom(r.code);
    };
    card.appendChild(btn);
    return card;
  }

  function renderOnlineModal() {
    var body = document.getElementById('online-modal-body');
    if (!body) return;
    clear(body);
    var rooms = NB.publicRoomsCache || [];
    var sec1 = el('div', 'online-sec');
    var h1 = el('div', 'online-sec-head');
    h1.appendChild(el('b', 'online-sec-title', '🌐 ' + O.publicRooms));
    h1.appendChild(el('span', 'online-sec-hint', O.publicRoomsHint + ' · ' + rooms.length));
    sec1.appendChild(h1);
    if (!rooms.length) {
      sec1.appendChild(el('p', 'online-empty', O.noPublicRooms));
    } else {
      var list = el('div', 'pub-room-list');
      rooms.forEach(function (r) { list.appendChild(publicRoomCard(r)); });
      sec1.appendChild(list);
    }
    body.appendChild(sec1);

    var users = NB.presenceCache || [];
    var sec2 = el('div', 'online-sec');
    var h2 = el('div', 'online-sec-head');
    h2.appendChild(el('b', 'online-sec-title', '👥 ' + O.onlineUsers));
    h2.appendChild(el('span', 'online-sec-hint', O.onlineUsersHint + ' · ' + users.length));
    sec2.appendChild(h2);
    if (!users.length) {
      sec2.appendChild(el('p', 'online-empty', O.noOnlineUsers));
    } else {
      var ul = el('div', 'online-user-list');
      users.forEach(function (u) {
        var row = el('div', 'online-user-row');
        var dot = el('span', 'inv-online-dot');
        dot.style.setProperty('--pc', u.color || '#C2703D');
        if (u.avatar && NB.avatar) {
          dot.classList.add('inv-online-av');
          dot.innerHTML = NB.avatar.svg(u.avatar, { uid: 'onu', cls: 'av-dot' });
        } else {
          dot.appendChild(el('b', '', (u.name || '플레이어').slice(0, 1)));
        }
        row.appendChild(dot);
        row.appendChild(el('span', 'online-user-name', u.name || '플레이어'));
        row.appendChild(el('span', 'online-user-status s-' + (u.status || 'lobby'), statusText(u.status)));
        ul.appendChild(row);
      });
      sec2.appendChild(ul);
    }
    body.appendChild(sec2);
  }

  NB.openOnlineModal = function () {
    NB.onlineOpen = true;
    NB.openModal(function (card, close) {
      NB.modalHead(card, O.onlineTitle, close);
      var body = el('div', 'modal-body online-body');
      body.id = 'online-modal-body';
      card.appendChild(body);
      renderOnlineModal();
    });
    NB.afterModalClose = function () { NB.onlineOpen = false; };
    NB.refreshOnline();
    NB.refreshPresence();
  };

  /* ---------------- timers (boot 에서 시작) ---------------- */
  NB.startOnlineTimers = function () {
    if (NB._heartbeatTimer) { clearInterval(NB._heartbeatTimer); NB._heartbeatTimer = null; }
    if (NB._inviteTimer) { clearInterval(NB._inviteTimer); NB._inviteTimer = null; }
    NB._heartbeatTimer = setInterval(function () {
      if (document.hidden) return;
      NB.heartbeat();
    }, 20000);
    NB._inviteTimer = setInterval(function () {
      if (document.hidden) return;
      NB.checkInvites();
    }, 3500);
  };
})();
