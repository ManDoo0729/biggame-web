/* 《빅게임》 v2.9.0 — 첫 접속 입구 (js/welcome.js)
   담당: 닉네임/프로필을 한 번도 정하지 않은 첫 접속 유저(초대 링크로 처음 온 친구 포함)에게
         홈/방 화면보다 먼저 보여 주는 전체 오버레이 입구.
         · 캐릭터 4종(곰·토끼·병아리·고양이) 선택 + 닉네임(2~12자, 서버 economy.validate_nickname 과 같은 규칙)
         · [시작하기] → POST api/welcome (닉네임 저장 + 시작 캐릭터 장착) → 부드럽게 닫고 원래 가려던 화면(홈 또는 ?room= 대기방)으로
         · [백업 코드로 불러오기] → 카드 안에서 복원 화면으로 전환 → POST api/profile/restore (기존 복원 API)
   ※ 스타일은 css/welcome.css. 문구 라벨은 NB.TEXT.welcome. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  var T = (NB.TEXT && NB.TEXT.welcome) || {};
  var W = (NB.welcome = NB.welcome || {});
  W.open = false;
  W.view = 'setup';
  W.busy = false;
  W.selected = W.selected || 'bear';

  /* 시작 캐릭터 4종 — 라벨은 text_ko.js, 이미지는 img/welcome/*.webp (3D 비닐 토이) */
  var STARTERS = [
    { id: 'bear',  name: T.charBear  || '곰',    img: 'img/welcome/bear.webp?v=2.9.0' },
    { id: 'bunny', name: T.charBunny || '토끼',  img: 'img/welcome/bunny.webp?v=2.9.0' },
    { id: 'chick', name: T.charChick || '병아리', img: 'img/welcome/chick.webp?v=2.9.0' },
    { id: 'cat',   name: T.charCat   || '고양이', img: 'img/welcome/cat.webp?v=2.9.0' }
  ];
  W.STARTERS = STARTERS;
  W.images = STARTERS.map(function (s) { return s.img; });

  /* 서버 economy.validate_nickname 과 글자 하나까지 같은 규칙 */
  var BAD_WORDS = ['시발', '씨발', '시팔', '씨팔', '병신', '개새끼', '좆', '지랄', '엠창',
    '빡대가리', '한남', '김치녀', '창녀', '걸레', 'fuck', 'shit', 'bitch',
    'asshole', 'nigger', 'cunt'];

  function validateName(raw) {
    if (raw === undefined || raw === null) return { name: null, error: T.errEmpty || '닉네임을 입력해 주세요' };
    var s = String(raw);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code === 0x200b || code === 0x200c || code === 0x200d || code === 0xfeff) continue; /* 너비 0 문자 제거 */
      if (code < 0x20 || code === 0x7f) continue;                                           /* 출력 불가 제어문자 제거 */
      out += s.charAt(i);
    }
    out = out.replace(/\s+/g, ' ').replace(/^ +| +$/g, '');                                  /* 공백 정리(서버 " ".join(split())) */
    if (!out) return { name: null, error: T.errEmpty || '닉네임을 입력해 주세요' };
    if (out.length < 2 || out.length > 12) return { name: null, error: T.errLen || '닉네임은 2~12자로 입력해 주세요' };
    for (var j = 0; j < out.length; j++) {
      var c = out.charAt(j);
      if (c === ' ') continue;
      var o = out.charCodeAt(j);
      if ((o >= 0xAC00 && o <= 0xD7A3) || (o >= 0x3131 && o <= 0x318E) || (o >= 0x30A1 && o <= 0x30FA)) continue;
      if ((o >= 48 && o <= 57) || (o >= 65 && o <= 90) || (o >= 97 && o <= 122)) continue;
      return { name: null, error: T.errChars || '닉네임은 한글·영문·숫자만 쓸 수 있어요' };
    }
    var low = out.toLowerCase().replace(/ /g, '');
    for (var k = 0; k < BAD_WORDS.length; k++) {
      if (low.indexOf(BAD_WORDS[k]) >= 0) return { name: null, error: T.errBad || '사용할 수 없는 닉네임이에요' };
    }
    return { name: out, error: null };
  }
  W.validateName = validateName;

  /* ---------------- 장식 SVG (배경 미플·주사위 패턴 + 브랜드 로고) ---------------- */

  function bgArtSvg() {
    /* 미플 실루엣 — 머리(원) + 팔 두 개 · 몸통 · 다리 두 개를 둥근 획으로 그려 보드게임 나무 미플 모양을 만든다 */
    var MEEP_ARMS = ['M50 40 L24 56', 'M50 40 L76 56'];
    var MEEP_BODY = ['M50 35 L50 58'];
    var MEEP_LEGS = ['M50 57 L34 83', 'M50 57 L66 83'];
    function strokes(list, width, color) {
      return '<g fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round">' +
        list.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g>';
    }
    function meeple(x, y, rot, sc, op, fill, line) {
      var o = 2.6; /* 테두리 두께 */
      return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + sc + ') translate(-50 -50)" opacity="' + op + '">' +
        strokes(MEEP_ARMS, 14 + o * 2, line) + strokes(MEEP_BODY, 21 + o * 2, line) + strokes(MEEP_LEGS, 15 + o * 2, line) +
        strokes(MEEP_ARMS, 14, fill) + strokes(MEEP_BODY, 21, fill) + strokes(MEEP_LEGS, 15, fill) +
        '<circle cx="50" cy="20" r="17" fill="' + line + '"/><circle cx="50" cy="20" r="14.4" fill="' + fill + '"/>' +
        '</g>';
    }
    function dice(x, y, rot, sc, op) {
      return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + sc + ') translate(-50 -50)" opacity="' + op + '">' +
        '<rect x="8" y="8" width="84" height="84" rx="19" fill="#F6E6CB" stroke="#CCA170" stroke-width="5"/>' +
        '<g fill="#C89A66"><circle cx="32" cy="32" r="6.4"/><circle cx="68" cy="32" r="6.4"/><circle cx="50" cy="50" r="6.4"/><circle cx="32" cy="68" r="6.4"/><circle cx="68" cy="68" r="6.4"/></g>' +
        '</g>';
    }
    var MF = '#DCAD7C', ML = '#C99661';
    return '<svg viewBox="0 0 390 844" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
      /* 위쪽 — 왼쪽 미플 + 주사위, 오른쪽 주사위 + 미플 + 가장자리 주사위 */
      meeple(56, 128, -16, 0.62, .42, MF, ML) +
      dice(120, 86, -14, 0.50, .60) +
      dice(298, 82, 15, 0.52, .60) +
      meeple(338, 128, 16, 0.62, .42, MF, ML) +
      dice(396, 190, -20, 0.48, .52) +
      /* 아래쪽 — 왼쪽 미플 + 주사위, 오른쪽 주사위 + 미플 */
      meeple(54, 758, 9, 0.64, .42, MF, ML) +
      dice(102, 806, 22, 0.50, .56) +
      dice(300, 806, -11, 0.50, .56) +
      meeple(344, 754, -13, 0.64, .42, MF, ML) +
      '</svg>';
  }

  function logoMarkup() {
    var o = 4.4;
    var arms = ['M50 41 L24 57', 'M50 41 L76 57'];
    var body = ['M50 36 L50 58'];
    var legs = ['M50 57 L35 83', 'M50 57 L65 83'];
    function strokes(list, width, color) {
      return '<g fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round">' +
        list.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g>';
    }
    return '<svg viewBox="0 0 132 100" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="wcDice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF7E4"/><stop offset="1" stop-color="#F0D5A7"/></linearGradient>' +
      '<linearGradient id="wcMeep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1C281"/><stop offset="1" stop-color="#C9863C"/></linearGradient>' +
      '</defs>' +
      /* 주사위 — 오른쪽 뒤 */
      '<g transform="translate(94 48) rotate(14)">' +
      '<rect x="-27" y="-27" width="54" height="54" rx="11" fill="url(#wcDice)" stroke="#A9743A" stroke-width="3.6"/>' +
      '<rect x="-20" y="-20" width="40" height="40" rx="6.5" fill="none" stroke="#E3C796" stroke-width="2"/>' +
      '<g fill="#A9743A"><circle cx="-11" cy="-11" r="3.7"/><circle cx="11" cy="-11" r="3.7"/><circle cx="0" cy="0" r="3.7"/><circle cx="-11" cy="11" r="3.7"/><circle cx="11" cy="11" r="3.7"/></g>' +
      '</g>' +
      /* 나무 미플 — 왼쪽 앞 (둥근 획으로 그린 보드게임 미플: 머리 + 팔 + 몸통 + 다리) */
      '<g transform="translate(50 51) rotate(-8) scale(.92) translate(-50 -50)">' +
      strokes(arms, 14 + o * 2, '#96602A') + strokes(body, 21 + o * 2, '#96602A') + strokes(legs, 15 + o * 2, '#96602A') +
      strokes(arms, 14, 'url(#wcMeep)') + strokes(body, 21, 'url(#wcMeep)') + strokes(legs, 15, 'url(#wcMeep)') +
      '<circle cx="50" cy="20" r="18.4" fill="#96602A"/><circle cx="50" cy="20" r="14" fill="url(#wcMeep)"/>' +
      '<path d="M41 15c2.6-3.6 7.4-5.2 11.6-3.8" fill="none" stroke="#FFEAC6" stroke-width="3.2" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M24 53c2.6-1.8 5-3 7.2-3.9" fill="none" stroke="#FFEAC6" stroke-width="2.8" stroke-linecap="round" opacity=".6"/>' +
      '<path d="M40 66c-1-2.6-1.6-4.6-2-6.6" fill="none" stroke="#FFEAC6" stroke-width="2.8" stroke-linecap="round" opacity=".5"/>' +
      '</g>' +
      '</svg>';
  }

  /* ---------------- DOM ---------------- */
  var refs = {};

  function build() {
    if (refs.overlay) return;
    var ov = el('div', 'welcome-overlay');
    ov.id = 'welcome-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', T.aria || '빅게임 시작하기');

    var art = el('div', 'wc-art');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = bgArtSvg();
    ov.appendChild(art);

    var shell = el('div', 'wc-shell');

    /* 브랜드 */
    var brand = el('header', 'wc-brand');
    var logo = el('div', 'wc-logo');
    logo.innerHTML = logoMarkup();
    brand.appendChild(logo);
    brand.appendChild(el('h1', 'wc-title', T.title || '빅게임'));
    brand.appendChild(el('p', 'wc-sub', T.sub || 'BIG GAME'));
    shell.appendChild(brand);

    /* 카드 */
    var card = el('section', 'wc-card');
    card.id = 'wc-card';

    /* 1) 시작 화면 — 캐릭터 선택 · 닉네임 · 시작하기 · 백업 코드로 불러오기 */
    var setup = el('div', 'wc-view wc-setup');
    setup.id = 'wc-setup';
    setup.appendChild(el('h2', 'wc-card-title', T.charTitle || '캐릭터 선택'));

    var chars = el('div', 'wc-chars');
    chars.id = 'wc-chars';
    chars.setAttribute('role', 'radiogroup');
    chars.setAttribute('aria-label', T.charTitle || '캐릭터 선택');
    STARTERS.forEach(function (st) {
      var b = el('button', 'wc-char');
      b.type = 'button';
      b.id = 'wc-char-' + st.id;
      b.setAttribute('data-skin', st.id);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', st.name);
      b.setAttribute('aria-checked', st.id === W.selected ? 'true' : 'false');
      if (st.id === W.selected) b.classList.add('on');
      var img = document.createElement('img');
      img.className = 'wc-char-img';
      img.src = st.img;
      img.alt = st.name;
      img.draggable = false;
      img.setAttribute('draggable', 'false');
      b.appendChild(img);
      var ck = el('span', 'wc-char-check', '✓');
      ck.setAttribute('aria-hidden', 'true');
      b.appendChild(ck);
      b.onclick = function () { pick(st.id); };
      chars.appendChild(b);
    });
    setup.appendChild(chars);

    var lab = el('label', 'wc-label', T.nickLabel || '닉네임');
    lab.setAttribute('for', 'wc-nick');
    setup.appendChild(lab);

    var inp = el('input', 'wc-input');
    inp.id = 'wc-nick';
    inp.type = 'text';
    inp.setAttribute('maxlength', '12');
    inp.setAttribute('placeholder', T.nickPlaceholder || '2~12자 입력');
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('autocapitalize', 'off');
    inp.setAttribute('spellcheck', 'false');
    inp.setAttribute('enterkeyhint', 'go');
    inp.setAttribute('aria-label', T.nickLabel || '닉네임');
    inp.oninput = function () { setErr(''); };
    inp.onkeydown = function (ev) {
      if (ev && (ev.key === 'Enter' || ev.keyCode === 13)) {
        if (ev.preventDefault) ev.preventDefault();
        doStart();
      }
    };
    setup.appendChild(inp);

    var err = el('p', 'wc-err');
    err.id = 'wc-err';
    err.setAttribute('role', 'alert');
    setup.appendChild(err);

    var start = el('button', 'wc-start', T.start || '시작하기');
    start.id = 'wc-start';
    start.type = 'button';
    start.onclick = doStart;
    setup.appendChild(start);

    var wrap = el('div', 'wc-link-wrap');
    var link = el('button', 'wc-link', T.restoreLink || '백업 코드로 불러오기');
    link.id = 'wc-restore-link';
    link.type = 'button';
    link.onclick = showRestore;
    wrap.appendChild(link);
    setup.appendChild(wrap);
    card.appendChild(setup);

    /* 2) 복원 화면 — 백업 코드로 불러오기 (카드 안 전환) */
    var rest = el('div', 'wc-view wc-restore hide');
    rest.id = 'wc-restore';
    var back = el('button', 'wc-back', T.back || '‹ 돌아가기');
    back.id = 'wc-restore-back';
    back.type = 'button';
    back.onclick = showSetup;
    rest.appendChild(back);
    rest.appendChild(el('h2', 'wc-card-title wc-restore-title', T.restoreLink || '백업 코드로 불러오기'));
    rest.appendChild(el('p', 'wc-restore-desc', T.restoreDesc || '전에 받아 둔 백업 코드를 붙여 넣으면\n코인·캐릭터·전적이 그대로 돌아와요.'));

    var lab2 = el('label', 'wc-label', T.codeLabel || '백업 코드');
    lab2.setAttribute('for', 'wc-code');
    rest.appendChild(lab2);

    var ta = document.createElement('textarea');
    ta.className = 'wc-code';
    ta.id = 'wc-code';
    ta.setAttribute('rows', '3');
    ta.setAttribute('placeholder', T.codePlaceholder || 'BG21.… 백업 코드를 붙여 넣어 주세요');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('autocomplete', 'off');
    ta.setAttribute('aria-label', T.codeLabel || '백업 코드');
    ta.oninput = function () { setRestoreErr(''); };
    rest.appendChild(ta);

    var rerr = el('p', 'wc-err');
    rerr.id = 'wc-restore-err';
    rerr.setAttribute('role', 'alert');
    rest.appendChild(rerr);

    var go = el('button', 'wc-start', T.restoreGo || '불러오기');
    go.id = 'wc-restore-go';
    go.type = 'button';
    go.onclick = doRestore;
    rest.appendChild(go);

    var wrap2 = el('div', 'wc-link-wrap');
    var cancel = el('button', 'wc-link', T.restoreCancel || '처음부터 새로 시작하기');
    cancel.id = 'wc-restore-cancel';
    cancel.type = 'button';
    cancel.onclick = showSetup;
    wrap2.appendChild(cancel);
    rest.appendChild(wrap2);
    card.appendChild(rest);

    shell.appendChild(card);
    ov.appendChild(shell);
    document.body.appendChild(ov);
    refs.overlay = ov;
    refs.card = card;
    refs.setup = setup;
    refs.restore = rest;
  }

  /* ---------------- 화면 상태 ---------------- */

  function pick(id) {
    var ok = false;
    for (var i = 0; i < STARTERS.length; i++) if (STARTERS[i].id === id) ok = true;
    if (!ok) return;
    W.selected = id;
    STARTERS.forEach(function (st) {
      var b = $('wc-char-' + st.id);
      if (!b) return;
      var on = st.id === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    try { if (NB.sfx) NB.sfx.play('tap'); } catch (e) {}
  }
  W.pick = pick;

  function setErr(msg) {
    var e = $('wc-err');
    if (e) { e.textContent = msg || ''; e.classList.toggle('show', !!msg); }
    var inp = $('wc-nick');
    if (inp) inp.classList.toggle('bad', !!msg);
  }
  function setRestoreErr(msg) {
    var e = $('wc-restore-err');
    if (e) { e.textContent = msg || ''; e.classList.toggle('show', !!msg); }
    var ta = $('wc-code');
    if (ta) ta.classList.toggle('bad', !!msg);
  }
  function setBusy(on) {
    var a = $('wc-start'); if (a) a.disabled = !!on;
    var b = $('wc-restore-go'); if (b) b.disabled = !!on;
  }

  function showRestore() {
    W.view = 'restore';
    build();
    if (refs.setup) refs.setup.classList.add('hide');
    if (refs.restore) refs.restore.classList.remove('hide');
    setRestoreErr('');
    try { if (NB.sfx) NB.sfx.play('tap'); } catch (e) {}
  }
  function showSetup() {
    W.view = 'setup';
    if (refs.restore) refs.restore.classList.add('hide');
    if (refs.setup) refs.setup.classList.remove('hide');
    try { if (NB.sfx) NB.sfx.play('tap'); } catch (e) {}
  }
  W.showRestore = showRestore;
  W.showSetup = showSetup;

  /* ---------------- 저장 · 복원 ---------------- */

  function applyPayload(res) {
    if (!res) return;
    if (NB.applyEcon) { NB.applyEcon(res); return; }
    /* 폴백 — shop.js 가 없을 때도 최소 반영 */
    if (res.economy) { NB.economy = res.economy; if (NB.shop) NB.shop.econ = res.economy; }
    if (res.token) { try { NB.writeLocal('bg_profile_v1', res.token); } catch (e) {} }
    if (res.profile && NB.setProfile) NB.setProfile(res.profile);
    if (NB.updateCoinPills) NB.updateCoinPills();
  }

  function markDone() {
    W.done = true;
    try { NB.writeLocal('biggame_welcomed', '1'); } catch (e) {}
  }

  var wentNext = false;
  function goNext() {
    if (wentNext) return;
    wentNext = true;
    /* 초대 링크(?room=코드)로 처음 들어왔으면 시작하자마자 그 대기방으로 이어서 입장 */
    if (NB.applyInviteFromUrl) { try { NB.applyInviteFromUrl(); } catch (e) {} }
  }

  function close() {
    if (!W.open) return;
    W.open = false;
    var ov = refs.overlay;
    if (ov) {
      ov.classList.remove('open');
      ov.classList.add('closing');
      try {
        setTimeout(function () {
          if (ov.classList) ov.classList.remove('closing');
          if (ov.style && ov.style.removeProperty) ov.style.removeProperty('pointer-events');
        }, 280);
      } catch (e) {}
    }
    try { if (document.body.classList) document.body.classList.remove('welcome-open'); } catch (e2) {}
  }

  function doStart() {
    if (W.busy || !W.open) return;
    var inp = $('wc-nick');
    var v = validateName(inp ? inp.value : '');
    if (v.error) {
      setErr(v.error);
      try { if (NB.sfx) NB.sfx.play('wrong'); } catch (e) {}
      if (inp && inp.focus) { try { inp.focus(); } catch (e2) {} }
      return;
    }
    setErr('');
    W.busy = true;
    setBusy(true);
    NB.post('api/welcome', { name: v.name, starter: W.selected }).then(function (res) {
      W.busy = false;
      setBusy(false);
      if (res && res.ok) {
        applyPayload(res);
        markDone();
        try { if (NB.sfx) NB.sfx.play('found'); } catch (e) {}
        close();
        goNext();
        return;
      }
      if (res && /이미 시작한/.test(String(res.error || ''))) {
        /* 그사이 다른 곳에서 이미 시작한 계정 — 조용히 닫고 기존 상태로 이어 간다 */
        markDone();
        close();
        goNext();
        if (NB.loadEconomy) { try { NB.loadEconomy(); } catch (e0) {} }
        return;
      }
      setErr((res && res.error) || (T.errSave || '저장하지 못했어요 — 잠시 후 다시 시도해 주세요'));
      try { if (NB.sfx) NB.sfx.play('wrong'); } catch (e) {}
      if (inp && inp.focus) { try { inp.focus(); } catch (e3) {} }
    });
  }
  W.doStart = doStart;

  function doRestore() {
    if (W.busy || !W.open) return;
    var ta = $('wc-code');
    var code = ta ? String(ta.value || '').trim() : '';
    if (!code) {
      setRestoreErr(T.errCode || '백업 코드를 붙여 넣어 주세요');
      try { if (NB.sfx) NB.sfx.play('wrong'); } catch (e) {}
      if (ta && ta.focus) { try { ta.focus(); } catch (e1) {} }
      return;
    }
    setRestoreErr('');
    W.busy = true;
    setBusy(true);
    NB.post('api/profile/restore', { code: code }).then(function (res) {
      W.busy = false;
      setBusy(false);
      if (res && res.ok) {
        applyPayload(res);
        markDone();
        try { if (NB.sfx) NB.sfx.play('found'); } catch (e) {}
        if (NB.toast) { try { NB.toast(T.restored || '백업 코드로 복원했어요!', 'good', 1800); } catch (e2) {} }
        close();
        goNext();
        return;
      }
      setRestoreErr((res && res.error) || (T.errCodeBad || '백업 코드가 올바르지 않아요'));
      try { if (NB.sfx) NB.sfx.play('wrong'); } catch (e) {}
      if (ta && ta.focus) { try { ta.focus(); } catch (e3) {} }
    });
  }
  W.doRestore = doRestore;

  /* ---------------- 보이기 · 첫 접속 판정 ---------------- */

  function show() {
    build();
    W.open = true;
    W.view = 'setup';
    if (refs.restore) refs.restore.classList.add('hide');
    if (refs.setup) refs.setup.classList.remove('hide');
    pick(W.selected);
    setErr('');
    setRestoreErr('');
    if (refs.overlay) {
      refs.overlay.classList.remove('closing');
      refs.overlay.classList.add('open');
    }
    try { if (document.body.classList) document.body.classList.add('welcome-open'); } catch (e) {}
  }
  W.show = show;

  /* core.boot 이 프로필을 읽은 뒤 호출 — true 를 돌려주면 초대 링크 입장을 입구가 닫힌 뒤로 미룬다 */
  W.check = function () {
    if (W.open) return true;
    if (wentNext) return false;
    var flag = '';
    try { flag = NB.readLocal('biggame_welcomed') || ''; } catch (e) {}
    if (flag === '1') { W.done = true; return false; }
    var p = NB.profile || null;
    if (p) {
      if (p.nicknameSet || p.welcomeNeeded === false) { markDone(); return false; }
      if (p.welcomeNeeded !== true) {
        /* welcomeNeeded 를 모르는 옛 응답 — 이름이 기본값이면 첫 접속으로 본다 */
        if (!p.name || p.name !== '플레이어') { markDone(); return false; }
      }
    }
    show();
    return true;
  };
  NB.welcomeCheck = function () { return W.check(); };
})();
