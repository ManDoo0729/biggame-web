/* 빅게임 — 인게임 방해 ZERO 이모티콘 · 짧은 퀵채팅 (emotes.js)
   - 평소: 화면 구석에 작은 😊 버튼 1개만 (게임 보드·카드·하단 버튼 가림 0)
   - 탭: 깔끔한 팝업 트레이 (놀리기 이모티콘 8종 + 퀵채팅 5종 + 한 줄 채팅 최대 30자)
   - 전송: pointer-events:none 으로 보낸 사람 아바타 옆/위에 2.2초간 톡! 떴다가 fade-out
   - 서버: app.py 방별 경량 emotes 버퍼 + 1초 쿨다운 → 폴링으로 같은 방 전원 동기화 */
(function () {
  'use strict';
  var NB = window.NB;
  if (!NB) return;
  var T = (NB.TEXT && NB.TEXT.emote) || {
    fabAria: '이모티콘 · 퀵채팅', title: '이모티콘 · 퀵채팅', closeAria: '이모티콘 닫기',
    placeholder: '한 줄 메시지 (최대 30자)', send: '보내기', cooldown: '1초에 한 번만 보낼 수 있어요',
    emojis: ['😂', '😏', '😜', '😱', '👏', '🔥', '😭', '🤣'],
    quicks: ['빨리해!', 'ㅋㅋㅋ', '오~', '운빨', 'GG!']
  };
  var state = { code: '', seen: {}, pending: [], booted: false, open: false };

  function el(tag, cls, text) { return NB.el(tag, cls, text); }
  function $(id) { return document.getElementById(id); }

  function resetRoom(code) {
    if (state.code === code) return;
    state.code = code || '';
    state.seen = {};
    state.pending = [];
  }

  function myPid() { return (NB.room && NB.room.you && NB.room.you.pid) || ''; }
  function mySeat() { return (NB.room && NB.room.you && NB.room.you.seat !== null && NB.room.you.seat !== undefined) ? NB.room.you.seat : NB.mySeat; }
  function myName() {
    var r = NB.room;
    if (r && r.players) {
      for (var i = 0; i < r.players.length; i++) if (r.players[i].isMe || r.players[i].pid === myPid()) return r.players[i].name || '나';
    }
    return (r && r.you && r.you.name) || '나';
  }

  /* ---------- 말풍선 표시 (터치 방해 0: 레이어 전체 pointer-events:none) ---------- */
  function anchorRect(seat) {
    function usable(r) { return r && r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < (window.innerHeight || 844); }
    var n = null;
    if (document.querySelector) n = document.querySelector('#screen-game [data-seat="' + seat + '"]');
    if (n) {
      var f = (n.querySelector && (n.querySelector('.tt-figure') || n.querySelector('.tt-bust'))) || n;
      var rf = f.getBoundingClientRect();
      if (usable(rf)) return rf;
      var rn = n.getBoundingClientRect();
      if (usable(rn)) return rn;
    }
    if (seat === mySeat()) {
      /* 1인칭 게임의 내 아바타/이름표 (원카드·다빈치·할리갈리 등) */
      var mine = ['.oc-me-plate', '.ip-me', '.dv-me', '.tt-me', '.halli-me', '.gm-me', '.qd-me'];
      for (var k = 0; k < mine.length; k++) {
        var mn = document.querySelector ? document.querySelector('#screen-game ' + mine[k]) : null;
        if (mn) {
          var rm = mn.getBoundingClientRect();
          if (usable(rm)) return rm;
        }
      }
    }
    var chips = document.querySelectorAll ? document.querySelectorAll('#player-strip .pchip') : [];
    if (chips && chips[seat]) {
      var a = chips[seat].querySelector ? (chips[seat].querySelector('.pavatar') || chips[seat]) : chips[seat];
      var ra = a.getBoundingClientRect();
      if (usable(ra)) return ra;
    }
    return null;
  }

  function showBubble(seat, name, kind, value) {
    var layer = $('emote-layer');
    if (!layer) return;
    var W = window.innerWidth || 390;
    var rect = anchorRect(seat);
    var left = W / 2, top = 150, below = false;
    /* v2.8.2 — 게임이 자리( anchor )를 직접 주는 경우(할리갈리 등): 카드·벨을 가리지 않는 머리 위 지점 */
    var modAnchor = null;
    try {
      var gmod = (window.GAMES && NB.room && NB.room.state) ? window.GAMES[NB.room.state.game] : null;
      if (gmod && typeof gmod.emoteAnchor === 'function') modAnchor = gmod.emoteAnchor(seat);
    } catch (eA) {}
    if (modAnchor && typeof modAnchor.x === 'number' && typeof modAnchor.y === 'number') {
      left = NB.clamp(modAnchor.x, 72, W - 72);
      top = modAnchor.y;
    } else if (rect) {
      left = NB.clamp(rect.left + rect.width / 2, 72, W - 72);
      if (rect.top < 130) { top = rect.bottom + 50; below = true; }
      else top = rect.top - 4;
    }
    var node = el('div', 'emote-pop' + (seat === mySeat() ? ' mine' : ''));
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
    node.setAttribute('data-seat', String(seat));
    node.appendChild(el('span', 'emote-pop-name', name || ''));
    var body = el('span', 'emote-pop-body' + (kind === 'emoji' ? ' emoji' : ''));
    body.textContent = kind === 'emoji' ? value : value;
    if (kind === 'emoji') body.classList.add('emote-pop-emoji');
    node.appendChild(body);
    layer.appendChild(node);
    setTimeout(function () { try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {} }, 2400);
  }

  /* ---------- 서버 동기화 피드 (폴링 응답의 emotes[]) ---------- */
  function onRoom(res) {
    if (!res || !res.ok) return;
    resetRoom(res.code || '');
    if (NB.screen !== 'game') return;
    buildTray();
    var list = res.emotes || [];
    var mine = myPid();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || state.seen[e.seq]) continue;
      state.seen[e.seq] = 1;
      /* 내가 방금 낙관적으로 띄운 말풍선과 같은 항목이면 중복으로 띄우지 않는다 */
      if (mine && e.pid === mine) {
        var dup = -1;
        for (var p = 0; p < state.pending.length; p++) {
          var q = state.pending[p];
          if (q.kind === e.kind && q.value === e.value && Math.abs((e.at || 0) * 1000 - q.at) < 2500) { dup = p; break; }
        }
        if (dup >= 0) { state.pending.splice(dup, 1); continue; }
      }
      showBubble(e.seat, e.name, e.kind, e.value);
    }
  }

  function send(kind, value) {
    if (!NB.code) return;
    var v = String(value === undefined || value === null ? '' : value);
    if (kind === 'text') {
      v = v.replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!v) return;
    }
    state.pending.push({ kind: kind, value: v, at: Date.now() });
    showBubble(mySeat(), myName(), kind, v);
    try { NB.sfx.play('tap'); } catch (e) {}
    NB.post('api/room/' + NB.code + '/emote', { kind: kind, value: v }).then(function (r2) {
      if (r2 && r2.ok) {
        if (r2.emote && r2.emote.seq) state.seen[r2.emote.seq] = 1;
        return;
      }
      if (r2 && r2.error) NB.toast(r2.error, 'bad');
    });
  }
  NB.emotesSend = send;

  /* ---------- 트레이 UI ---------- */
  function setOpen(open) {
    var tray = $('emote-tray');
    var btn = $('btn-emote');
    if (!tray || !btn) return;
    state.open = !!open;
    tray.classList.toggle('open', state.open);
    tray.setAttribute('aria-hidden', state.open ? 'false' : 'true');
    btn.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    if (state.open) {
      var inp = $('emote-input');
      if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
    }
  }
  NB.emotesClose = function () { setOpen(false); };

  function buildTray() {
    if (state.booted) return;
    var btn = $('btn-emote');
    var tray = $('emote-tray');
    if (!btn || !tray) return;
    state.booted = true;
    btn.setAttribute('aria-label', T.fabAria);
    NB.press(btn, function () { setOpen(!state.open); });

    var head = el('div', 'emote-head');
    head.appendChild(el('b', 'emote-title', T.title));
    var x = el('button', 'emote-close', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', T.closeAria);
    NB.press(x, function () { setOpen(false); });
    head.appendChild(x);
    tray.appendChild(head);

    var grid = el('div', 'emote-grid');
    (T.emojis || []).forEach(function (em) {
      var b = el('button', 'emote-emoji', em);
      b.type = 'button';
      b.setAttribute('aria-label', em + ' 보내기');
      NB.press(b, function () { send('emoji', em); setOpen(false); });
      grid.appendChild(b);
    });
    tray.appendChild(grid);

    var quicks = el('div', 'emote-quicks');
    (T.quicks || []).forEach(function (q) {
      var c = el('button', 'emote-quick', q);
      c.type = 'button';
      NB.press(c, function () { send('text', q); setOpen(false); });
      quicks.appendChild(c);
    });
    tray.appendChild(quicks);

    var row = el('div', 'emote-input-row');
    var inp = el('input', 'emote-input');
    inp.type = 'text';
    inp.id = 'emote-input';
    inp.maxLength = 30;
    inp.autocomplete = 'off';
    inp.placeholder = T.placeholder;
    inp.setAttribute('aria-label', T.placeholder);
    inp.addEventListener('keydown', function (ev) {
      if (ev && ev.key === 'Enter') { ev.preventDefault && ev.preventDefault(); doSendText(); }
    });
    var sb = el('button', 'emote-send', T.send);
    sb.type = 'button';
    function doSendText() {
      var v = (inp.value || '').trim();
      if (!v) return;
      send('text', v);
      inp.value = '';
      inp.blur && inp.blur();
      setOpen(false);
    }
    NB.press(sb, doSendText);
    row.appendChild(inp);
    row.appendChild(sb);
    tray.appendChild(row);

    /* 바깥을 누르면 닫기 (트레이·버튼 위는 예외) */
    document.addEventListener('pointerdown', function (ev) {
      if (!state.open) return;
      var t = ev && ev.target;
      if (t && tray.contains && tray.contains(t)) return;
      if (t && (t === btn || (btn.contains && btn.contains(t)))) return;
      setOpen(false);
    }, true);
  }

  /* 게임 화면을 벗어나면 트레이를 닫는다 */
  function closeIfLeft() {
    if (state.open && NB.screen !== 'game') setOpen(false);
  }
  setInterval(closeIfLeft, 400);

  NB.emotes = { ensure: buildTray, onRoom: onRoom, close: function () { setOpen(false); } };
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', buildTray);
  else buildTray();
})();
