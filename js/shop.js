/* 빅게임 — 상점 · 캡슐 뽑기 · 내 캐릭터 (shop.js)
   담당: [뽑기 | 소품 상점 | 내 캐릭터] 3탭 통합 화면 · 원목 캡슐 머신 연출 ·
         출석 보상 · 닉네임 변경 · 백업 코드 복사/불러오기 · localStorage 서명 스냅샷 자동 동기화.
   ※ 코인·가챠·상점 규칙은 서버 economy.py / gacha.py / shop_data.py 가 단일 창구.
      아바타 SVG 렌더러는 js/avatar.js, 스타일은 css/shop.css. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var clear = NB.clear;
  var T = NB.TEXT.shop;

  var state = (NB.shop = NB.shop || {});
  state.open = false;
  state.tab = state.tab || 'gacha';
  state.itemSlot = state.itemSlot || 'skin';
  state.meSlot = state.meSlot || 'skin';
  state.econ = state.econ || null;
  state.catalog = state.catalog || null;
  state.token = state.token || '';
  state.busy = false;
  state.rolling = false;
  state.result = null;
  state.pendingResult = null;
  state.backupOpen = false;
  state.backupCode = '';
  state.nickDraft = '';
  state.reveal = null;          /* v2.7.0 — 히든(HYR) 구매 순간 ??? → HYR! 공개 팝업 */

  NB.economy = NB.economy || null;

  /* ---------------- 데이터 helpers ---------------- */

  function catalog() {
    if (state.catalog) return state.catalog;
    if (NB.data && NB.data.shop) { state.catalog = NB.data.shop; return state.catalog; }
    return null;
  }
  function rarityIndex(r) {
    var c = catalog();
    var ord = (c && c.rarityOrder) || ['N', 'R', 'SR', 'SSR', 'UR', 'HYR'];
    var i = ord.indexOf(r);
    return i < 0 ? 0 : i;
  }
  function itemsOf(slot) {
    var c = catalog();
    if (!c || !c.items) return [];
    var arr = c.items.filter(function (it) { return it.slot === slot; });
    /* 기본(무료) 아이템을 맨 앞에 — 곰 · 없음 · 클래식 우드, 그 뒤 등급순 · 가격순 */
    arr.sort(function (a, b) {
      if ((a.free ? 1 : 0) !== (b.free ? 1 : 0)) return (b.free ? 1 : 0) - (a.free ? 1 : 0);
      var ra = rarityIndex(a.rarity), rb = rarityIndex(b.rarity);
      if (ra !== rb) return ra - rb;
      return (a.price || 0) - (b.price || 0);
    });
    return arr;
  }
  function itemOf(slot, id) {
    var arr = itemsOf(slot);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function econ() { return state.econ || NB.economy || null; }
  function coins() {
    var e = econ();
    if (e && typeof e.coins === 'number') return e.coins;
    return (NB.profile && NB.profile.coins) || 0;
  }
  function owns(slot, id) {
    var it = itemOf(slot, id);
    if (it && it.free) return true;
    var e = econ();
    return !!(e && e.owned && e.owned.indexOf(slot + ':' + id) >= 0);
  }
  function equipped(slot, id) { var e = econ(); return !!(e && e[slot] === id); }
  function defaultId(slot) {
    var c = catalog();
    if (c && c.defaults && c.defaults[slot]) return c.defaults[slot];
    return slot === 'skin' ? 'bear' : 'none';
  }
  function avatar() {
    var e = econ();
    if (e && e.skin) return { skin: e.skin, hat: e.hat, face: e.face, acc: e.acc, bg: e.bg || 'classic_wood' };
    if (NB.profile && NB.profile.avatar) return NB.profile.avatar;
    return { skin: 'bear', hat: 'none', face: 'none', acc: 'none', bg: 'classic_wood' };
  }
  function rarityMeta(r) {
    var c = catalog();
    return (c && c.rarities && c.rarities[r]) || { label: r, color: '#8E9AA6' };
  }
  /* v2.7.0 — 히든(HYR)은 보유 전까지 등급 배지가 '??? · 측정 불가', 보유하면 'HYR · 히든' */
  function rarityBadge(it) {
    if (!it) return '';
    if (it.rarity === 'HYR' && !owns(it.slot, it.id)) return T.hyrMystery;
    var rm = rarityMeta(it.rarity);
    return it.rarity + ' · ' + (rm.label || it.rarity);
  }
  function isMystery(it) { return !!(it && it.rarity === 'HYR' && !owns(it.slot, it.id)); }

  NB.updateCoinPills = function () {
    var c = String(coins());
    var a = $('shop-coin-num'); if (a) a.textContent = c;
    var b = $('btn-coin-num'); if (b) b.textContent = c;
  };

  function applyEcon(payload) {
    if (!payload) return;
    if (payload.economy) { state.econ = payload.economy; NB.economy = payload.economy; }
    if (payload.shop) state.catalog = payload.shop;
    if (payload.profile && NB.setProfile) NB.setProfile(payload.profile);
    if (payload.token) {
      state.token = payload.token;
      try { NB.writeLocal('bg_profile_v1', payload.token); } catch (e) {}
    }
    updateMeHead();
    NB.updateCoinPills();
    if (state.open && !state.rolling) renderPanel(state.tab);
  }

  function loadState() {
    return NB.api('api/shop/state').then(function (res) {
      if (res && res.ok) {
        applyEcon(res);
        return res;
      }
      /* 오프라인이어도 카탈로그는 /api/load 에서 받아 둔 것이 있으면 그린다 */
      if (res && res.offline) {
        var c = catalog();
        if (c) { NB.updateCoinPills(); if (state.open) renderPanel(state.tab); }
      }
      return res;
    });
  }
  NB.applyEcon = applyEcon;
  NB.loadEconomy = loadState;

  /* 부팅: localStorage 서명 스냅샷 → 서버 자동 동기화(서버가 비었으면 100% 복원) → 없으면 상점 상태만 불러오기 */
  NB.shopBoot = function () {
    var tok = '';
    try { tok = NB.readLocal('bg_profile_v1') || ''; } catch (e) {}
    if (tok) {
      return NB.post('api/profile/sync', { token: tok }).then(function (res) {
        if (res && res.ok) { applyEcon(res); return res; }
        return loadState();
      });
    }
    return loadState();
  };

  /* ---------------- 열기/닫기 · 탭 ---------------- */

  function syncTabs() {
    var tabs = ['gacha', 'items', 'me'];
    tabs.forEach(function (t) {
      var b = $('shop-tab-' + t);
      if (b) {
        b.classList.toggle('on', t === state.tab);
        b.setAttribute('aria-selected', t === state.tab ? 'true' : 'false');
      }
      var p = $('shop-panel-' + t);
      if (p) p.classList.toggle('active', t === state.tab);
    });
  }

  function renderPanel(tab) {
    if (tab === 'gacha') renderGacha();
    else if (tab === 'items') renderItems();
    else renderMe();
    NB.updateCoinPills();
  }

  NB.shopTab = function (tab) {
    if (tab !== 'gacha' && tab !== 'items' && tab !== 'me') tab = 'gacha';
    state.tab = tab;
    syncTabs();
    renderPanel(tab);
    try { NB.sfx.play('tap'); } catch (e) {}
  };

  NB.shopOpen = function (tab) {
    state.open = true;
    var ov = $('shop-overlay');
    if (ov) ov.classList.remove('hidden');
    state.tab = tab || state.tab || 'gacha';
    syncTabs();
    if (!state.catalog || !state.econ) {
      loadState().then(function () { if (state.open) renderPanel(state.tab); });
    }
    renderPanel(state.tab);
    renderReveal();
    try { if (document.body && document.body.classList) document.body.classList.add('shop-open'); } catch (e) {}
  };

  NB.shopClose = function () {
    state.open = false;
    state.reveal = null;
    renderReveal();
    var ov = $('shop-overlay');
    if (ov) ov.classList.add('hidden');
    try { if (document.body && document.body.classList) document.body.classList.remove('shop-open'); } catch (e) {}
  };

  /* ---------------- 캡슐 머신 SVG (원목 + 고양이 귀 + 가챠 뽑기 간판) ---------------- */

  function machineSvg() {
    var root = document.documentElement;
    var kitty = !!(root && root.getAttribute && root.getAttribute('data-theme') === 'kitty');
    var pal = kitty ? {
      w1: '#FFD3DA', w2: '#F7A7B4', w3: '#E86A7D',
      d1: '#F08E9E', d2: '#D65068',
      a1: '#E84D63', a2: '#FFF1F4', aStroke: '#B2354C',
      signBg: '#FFFFFF', signBd: '#E86A7D', signInk: '#C94257',
      g1: '#FFFFFF', g2: '#FFE9EE', g3: '#F8C6D0'
    } : {
      w1: '#E7B375', w2: '#D29A58', w3: '#B97C40',
      d1: '#C98D4E', d2: '#9E6631',
      a1: '#E87461', a2: '#FFF1D8', aStroke: '#B9543F',
      signBg: '#F8E4C4', signBd: '#A06E38', signInk: '#7A4A22',
      g1: '#FFFFFF', g2: '#E6F1FA', g3: '#BFD9EC'
    };
    var caps = [
      [96, 140, 16, '#F58F9B'], [126, 114, 15, '#8FD3F4'], [154, 130, 16, '#B9E6A8'],
      [112, 164, 15, '#FFE066'], [144, 164, 15, '#C9B4F0'], [170, 154, 13, '#FFB07C'],
      [82, 160, 13, '#9BE0D2'], [134, 140, 14, '#FFD1E0'], [160, 106, 13, '#FFE9A0'],
      [100, 114, 13, '#C7E0FF'], [126, 184, 14, '#F7A8BC'], [178, 130, 12, '#BFE3B0'],
      [86, 126, 12, '#F9D7A0']
    ];
    var cp = '';
    for (var i = 0; i < caps.length; i++) {
      var c = caps[i];
      cp += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + c[3] + '" stroke="rgba(90,60,30,.16)" stroke-width="1.6"/>' +
        '<path d="M' + (c[0] - c[2] * 0.5) + ' ' + (c[1] - c[2] * 0.35) + ' Q' + (c[0] - c[2] * 0.15) + ' ' + (c[1] - c[2] * 0.72) + ' ' + (c[0] + c[2] * 0.15) + ' ' + (c[1] - c[2] * 0.62) +
        '" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".6"/>' +
        '<path d="M' + (c[0] - c[2] * 0.78) + ' ' + (c[1] + c[2] * 0.22) + ' Q' + c[0] + ' ' + (c[1] + c[2] * 0.52) + ' ' + (c[0] + c[2] * 0.78) + ' ' + (c[1] + c[2] * 0.22) +
        '" fill="none" stroke="rgba(90,60,30,.14)" stroke-width="2"/>';
    }
    var awn = '';
    var cols = [pal.a1, pal.a2];
    for (var a = 0; a < 8; a++) {
      var ax = 64 + a * 19;
      awn += '<rect x="' + ax + '" y="64" width="19" height="16" fill="' + cols[a % 2] + '"/>' +
        '<circle cx="' + (ax + 9.5) + '" cy="80" r="9.5" fill="' + cols[a % 2] + '" stroke="' + pal.aStroke + '" stroke-width="1.4"/>';
    }
    var ears = '<path d="M74 66 Q67 30 94 22 L108 42 Q119 37 130 37 Q141 37 152 42 L166 22 Q193 30 186 66 Z" fill="url(#smWood)" stroke="' + pal.d2 + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M86 46 Q84 33 96 30 L103 43 Z" fill="' + (kitty ? '#FFFFFF' : '#F6D7B0') + '"/>' +
      '<path d="M174 46 Q176 33 164 30 L157 43 Z" fill="' + (kitty ? '#FFFFFF' : '#F6D7B0') + '"/>';
    return '<svg viewBox="0 0 260 300" class="shop-machine-svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="smWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + pal.w1 + '"/><stop offset=".55" stop-color="' + pal.w2 + '"/><stop offset="1" stop-color="' + pal.w3 + '"/></linearGradient>' +
      '<linearGradient id="smWoodD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + pal.d1 + '"/><stop offset="1" stop-color="' + pal.d2 + '"/></linearGradient>' +
      '<radialGradient id="smGlass" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="' + pal.g1 + '" stop-opacity=".8"/><stop offset=".55" stop-color="' + pal.g2 + '" stop-opacity=".45"/><stop offset="1" stop-color="' + pal.g3 + '" stop-opacity=".38"/></radialGradient>' +
      '<linearGradient id="smGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE891"/><stop offset="1" stop-color="#DFA227"/></linearGradient>' +
      '<clipPath id="smBowl"><circle cx="130" cy="142" r="60"/></clipPath>' +
      '</defs>' +
      '<ellipse cx="130" cy="287" rx="102" ry="11" fill="#5A3E22" opacity=".18"/>' +
      /* 받침 · 몸통 */
      '<rect x="42" y="196" width="176" height="84" rx="16" fill="url(#smWoodD)" stroke="' + pal.d2 + '" stroke-width="5"/>' +
      '<rect x="52" y="206" width="156" height="64" rx="11" fill="url(#smWood)" stroke="' + pal.d1 + '" stroke-width="2.6"/>' +
      /* 배출구 */
      '<rect x="148" y="230" width="46" height="38" rx="12" fill="' + (kitty ? '#7A2F3C' : '#4E3219') + '" stroke="' + pal.d2 + '" stroke-width="4"/>' +
      '<rect x="148" y="230" width="46" height="12" rx="6" fill="' + (kitty ? '#55202A' : '#33200E') + '"/>' +
      /* 금 손잡이 */
      '<circle cx="84" cy="246" r="24" fill="url(#smGold)" stroke="#A9711C" stroke-width="4"/>' +
      '<path d="M71 233 L97 259" stroke="#FFF0B0" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M71 233 L97 259" stroke="#A9711C" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
      /* 가운데 몸통 */
      '<rect x="38" y="118" width="184" height="86" rx="18" fill="url(#smWood)" stroke="' + pal.d2 + '" stroke-width="5"/>' +
      /* 유리 구 */
      '<circle cx="130" cy="142" r="64" fill="url(#smGlass)" stroke="' + (kitty ? '#F2B4BC' : '#C7D7E6') + '" stroke-width="6"/>' +
      '<g clip-path="url(#smBowl)">' + cp + '</g>' +
      '<path d="M86 112 Q104 84 140 80" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" opacity=".7"/>' +
      /* 지붕 + 고양이 귀 + 간판 */
      ears +
      '<rect x="82" y="42" width="96" height="25" rx="9" fill="' + pal.signBg + '" stroke="' + pal.signBd + '" stroke-width="3"/>' +
      '<text x="130" y="60" text-anchor="middle" font-size="15" font-weight="800" fill="' + pal.signInk + '" font-family="Jua, Pretendard, sans-serif">가챠 뽑기</text>' +
      /* 차양 */
      '<path d="M56 64 L204 64 L200 76 L60 76 Z" fill="' + pal.a1 + '" stroke="' + pal.aStroke + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      awn +
      /* 반짝이 */
      '<path d="M34 72 Q36 66 42 64 Q36 62 34 56 Q32 62 26 64 Q32 66 34 72 Z" fill="#FFE27A"/>' +
      '<path d="M228 108 Q230 103 235 101 Q230 99 228 94 Q226 99 221 101 Q226 103 228 108 Z" fill="#FFE27A"/>' +
      '<path d="M212 36 Q213.5 31 218 29.5 Q213.5 28 212 23 Q210.5 28 206 29.5 Q210.5 31 212 36 Z" fill="#FFF3B0"/>' +
      '</svg>';
  }

  /* ---------------- 뽑기 탭 ---------------- */

  function renderGachaButtons() {
    var wrap = $('shop-gacha-buttons');
    if (!wrap) return;
    clear(wrap);
    var c = catalog();
    if (!c) { wrap.appendChild(el('div', 'shop-empty-note', T.noShopData)); return; }
    var c1 = c.costs.single, c5 = c.costs.five;
    var c10 = (typeof c.costs.ten === 'number') ? c.costs.ten : 200;
    function mk(id, count, label, cost, discountTxt, extraCls) {
      var b = el('button', 'shop-pull-btn' + (extraCls ? ' ' + extraCls : '') + (coins() < cost ? ' is-short' : '') + (state.busy || state.rolling ? ' is-off' : ''));
      b.type = 'button';
      b.id = id;
      b.setAttribute('data-count', String(count));
      b.appendChild(el('i', 'shop-coin-ico'));
      b.appendChild(el('span', 'spb-txt', label));
      if (discountTxt) b.appendChild(el('i', 'shop-discount', discountTxt));
      b.onclick = function () {
        if (state.busy || state.rolling) return;
        try { NB.sfx.play('tap'); } catch (e) {}
        pull(count);
      };
      return b;
    }
    wrap.appendChild(mk('btn-gacha-1', 1, T.pull1, c1, false, 'spb-1'));
    wrap.appendChild(mk('btn-gacha-5', 5, T.pull5, c5, T.discount5 || T.discount, 'spb-5'));
    wrap.appendChild(mk('btn-gacha-10', 10, T.pull10 || '10연 뽑기 · 200코인', c10, T.discount10 || '33% 할인', 'spb-10'));
  }

  function renderGacha() {
    if (!state.catalog) {
      var cat0 = catalog();
      if (cat0) state.catalog = cat0;
    }
    var machine = $('shop-machine');
    if (machine) {
      machine.classList.remove('is-shaking');
      machine.innerHTML = machineSvg();
    }
    renderGachaButtons();

    var rates = $('shop-rates');
    if (rates) {
      clear(rates);
      var c = catalog();
      if (c) {
        var rt = c.rates, rf = c.refund;
        var order = c.gachaOrder || ['R', 'SR', 'SSR', 'UR', 'HYR'];
        rates.appendChild(el('div', 'shop-rate-line', T.ratesLabel + ' · ' + order.map(function (r) { return r + ' ' + rt[r] + '%'; }).join(' · ')));
        rates.appendChild(el('div', 'shop-rate-line', T.refundLabel + ' · ' + order.map(function (r) { return r + ' +' + rf[r]; }).join(' / ')));
        rates.appendChild(el('div', 'shop-rate-line shop-rate-guard', (T.guarantee5 || 'R+ 1개 확정') + ' (5연) · ' + (T.guarantee10 || 'SR+ 1개 확정') + ' (10연)'));
      }
    }

    var res = $('shop-gacha-result');
    if (res) {
      clear(res);
      if (state.result) {
        res.classList.remove('hidden');
        renderResultInto(res, state.result);
      } else {
        res.classList.add('hidden');
      }
    }

    var shelf = $('shop-shelf');
    if (shelf) {
      clear(shelf);
      var c2 = catalog();
      var head = el('div', 'shop-sec-head');
      head.appendChild(el('b', 'shop-sec-title', T.shelfTitle));
      head.appendChild(el('span', 'shop-sec-hint', T.shelfHint));
      shelf.appendChild(head);
      var skins = itemsOf('skin');
      var order2 = (c2 && c2.rarityOrder) || ['N', 'R', 'SR', 'SSR', 'UR', 'HYR'];
      order2.forEach(function (r) {
        var list = skins.filter(function (it) { return it.rarity === r; });
        if (!list.length) return;
        var rm = rarityMeta(r);
        var grp = el('div', 'shop-shelf-group r-' + r + (r === 'HYR' ? ' ssg-hyr' : '') + (r === 'HYR' && isMystery(list[0]) ? ' is-mystery' : ''));
        var gh = el('div', 'ssg-head');
        var badgeTxt;
        if (r === 'HYR') badgeTxt = isMystery(list[0]) ? T.hyrMystery : (T.hyrBadge || 'HYR · 히든');
        else badgeTxt = r + ' · ' + (rm.label || r);
        var badge = el('span', 'rar-badge rb-' + r, badgeTxt);
        badge.style.setProperty('--rc', rm.color || '#8E9AA6');
        gh.appendChild(badge);
        if (r === 'N') gh.appendChild(el('span', 'ssg-note', T.shelfNNote || ''));
        if (r === 'HYR') gh.appendChild(el('span', 'ssg-note', isMystery(list[0]) ? (T.shelfHyrNote || '') : '보유 중 — HYR 공개!'));
        grp.appendChild(gh);
        var row = el('div', 'shop-shelf-row');
        list.forEach(function (it) {
          var hidden = isMystery(it);
          var b = el('button', 'shop-shelf-item r-' + it.rarity + (hidden ? ' is-mystery' : ''));
          b.type = 'button';
          b.setAttribute('data-skin', it.id);
          var art = el('div', 'ssi-art');
          art.innerHTML = NB.avatar.itemSvg('skin', it.id, { uid: 'sh' + it.id });
          b.appendChild(art);
          b.appendChild(el('span', 'ssi-name', it.name));
          b.appendChild(el('span', 'ssi-rar', rarityBadgeTextFor(it)));
          b.onclick = function () {
            state.itemSlot = 'skin';
            NB.shopTab('items');
          };
          row.appendChild(b);
        });
        grp.appendChild(row);
        shelf.appendChild(grp);
      });
    }
  }

  function rarityBadgeTextFor(it) {
    if (it.rarity === 'HYR' && !owns(it.slot, it.id)) return T.hyrMystery;
    return it.rarity;
  }

  function renderResultInto(root, result) {
    var head = el('div', 'gacha-res-head');
    var titleTxt = result.count === 10 ? (T.pullDone10 || '10연 뽑기 완료!') : (result.count === 5 ? T.pullDone5 : T.pullDone1);
    var title = el('b', 'gacha-res-title', titleTxt);
    head.appendChild(title);
    if (result.refund) head.appendChild(el('span', 'gacha-res-refund', T.refundSummaryPrefix + result.refund + T.refundSummarySuffix));
    var ok = el('button', 'gacha-res-ok', T.ok);
    ok.type = 'button';
    ok.id = 'btn-gacha-ok';
    ok.onclick = function () {
      state.result = null;
      try { NB.sfx.play('tap'); } catch (e) {}
      renderGacha();
    };
    head.appendChild(ok);
    root.appendChild(head);
    /* v2.7.0 — 히든(HYR) 획득 시 ??? → HYR! 정체 공개 배너 */
    var hasHyr = (result.results || []).some(function (r) { return r.rarity === 'HYR'; });
    if (hasHyr) {
      var hyrBan = el('div', 'gacha-hyr-banner');
      hyrBan.appendChild(el('span', 'ghb-from', T.hyrMystery));
      hyrBan.appendChild(el('span', 'ghb-arrow', '→'));
      hyrBan.appendChild(el('span', 'ghb-to', 'HYR!'));
      hyrBan.appendChild(el('span', 'ghb-title', T.hyrPullTitle || '천상 유니콘 등장!'));
      root.appendChild(hyrBan);
    }
    var cntCls = result.count === 10 ? '10' : (result.count === 5 ? '5' : '1');
    var cards = el('div', 'gacha-cards gacha-cards-' + cntCls);
    (result.results || []).forEach(function (r, idx) { cards.appendChild(resultCard(r, idx)); });
    root.appendChild(cards);
  }

  function resultCard(r, idx) {
    var rm = rarityMeta(r.rarity);
    var isHyr = r.rarity === 'HYR';
    var card = el('div', 'gacha-card r-' + r.rarity + (r.new ? ' is-new' : ' is-dup') + (isHyr ? ' is-hyr' : ''));
    card.setAttribute('data-rarity', r.rarity);
    card.style.setProperty('--rc', rm.color);
    card.style.setProperty('--d', (idx * 0.09) + 's');
    card.appendChild(el('div', 'gcard-rar', isHyr ? (T.hyrBadge || 'HYR · 히든') : (r.rarity + ' · ' + (rm.label || r.rarity))));
    if (isHyr) card.appendChild(el('div', 'gcard-hyr-reveal', T.hyrReveal || '??? → HYR!'));
    var art = el('div', 'gcard-art');
    art.innerHTML = NB.avatar.itemSvg(r.slot, r.id, { uid: 'gc' + idx });
    card.appendChild(art);
    card.appendChild(el('div', 'gcard-name', r.name));
    card.appendChild(el('div', 'gcard-tag', r.new ? T.newBadge : (T.dupBadge + ' +' + r.refund)));
    return card;
  }

  function pull(count) {
    if (state.busy || state.rolling) return;
    var c = catalog();
    if (!c) { NB.toast(T.noShopData, 'bad'); return; }
    var cost = count === 10 ? (c.costs.ten || 200) : (count === 5 ? c.costs.five : c.costs.single);
    if (coins() < cost) {
      NB.toast(T.needCoins + ' · ' + (cost - coins()) + T.shortSuffix, 'bad', 1800);
      try { NB.sfx.play('wrong'); } catch (e) {}
      return;
    }
    state.busy = true;
    state.rolling = true;
    state.result = null;
    renderGachaButtons();
    var machine = $('shop-machine');
    if (machine) machine.classList.add('is-shaking');
    NB.post('api/gacha', { count: count }).then(function (res) {
      state.busy = false;
      if (!res || !res.ok) {
        state.rolling = false;
        if (machine) machine.classList.remove('is-shaking');
        NB.toast((res && res.error) || T.needCoins, 'bad');
        renderPanel('gacha');
        return;
      }
      applyEcon(res);
      state.pendingResult = { results: res.results || [], count: res.count || count, cost: res.cost || cost, refund: res.refund || 0 };
      /* 캡슐 머신이 흔들린 뒤 결과 카드 오픈 연출 */
      setTimeout(function () {
        state.rolling = false;
        state.result = state.pendingResult;
        state.pendingResult = null;
        var m2 = $('shop-machine');
        if (m2) m2.classList.remove('is-shaking');
        if (state.open && state.tab === 'gacha') renderGacha();
        try { NB.sfx.play(state.result && state.result.refund ? 'combo' : 'reveal'); } catch (e2) {}
      }, 650);
    });
  }
  NB.shopPull = pull;

  /* ---------------- 소품 상점 탭 ---------------- */

  function itemCard(it, mode) {
    var slot = it.slot, id = it.id;
    var isOwn = owns(slot, id);
    var isEq = equipped(slot, id);
    var hidden = isMystery(it);
    var buyable = !!it.buyable;
    var card = el('div', 'shop-item r-' + it.rarity + (isEq ? ' is-eq' : '') + (isOwn ? ' is-own' : '') + (hidden ? ' is-mystery' : '') + (!buyable && !isOwn ? ' is-gachaonly' : ''));
    card.setAttribute('data-item', slot + ':' + id);
    card.style.setProperty('--rc', rarityMeta(it.rarity).color);
    var art = el('div', 'si-art');
    art.innerHTML = NB.avatar.itemSvg(slot, id, { uid: 'it' + slot + id });
    card.appendChild(art);
    card.appendChild(el('div', 'si-name', it.name));
    card.appendChild(el('div', 'si-rar', rarityBadge(it)));
    if (mode === 'wardrobe') {
      card.appendChild(el('div', 'si-state' + (isEq ? ' on' : ''), isEq ? T.equipped : T.equip));
    } else {
      var b = el('button', 'si-btn' + (isEq ? ' on' : (isOwn ? ' ghost' : (buyable ? ' primary' : ' locked'))));
      b.type = 'button';
      b.id = 'shop-item-btn-' + slot + '-' + id;
      if (isEq) {
        b.appendChild(el('span', '', T.equipped));
      } else if (isOwn) {
        b.appendChild(el('span', '', T.equip));
      } else if (!buyable) {
        /* v2.7.0 — R/SR/SSR/UR 아이템은 뽑기 전용 (상점 구매 불가) */
        b.appendChild(el('span', '', T.gachaOnly || '뽑기 전용'));
      } else {
        if (coins() < it.price) b.classList.add('is-short');
        b.appendChild(el('i', 'shop-coin-ico sm'));
        b.appendChild(el('span', '', String(it.price)));
      }
      b.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        onItemTap(slot, id);
      };
      card.appendChild(b);
    }
    card.onclick = function () { onItemTap(slot, id); };
    return card;
  }

  function renderItems() {
    var tabs = $('shop-item-tabs');
    if (tabs) {
      clear(tabs);
      ['skin', 'hat', 'face', 'acc', 'bg'].forEach(function (slot) {
        var b = el('button', 'shop-chip' + (state.itemSlot === slot ? ' on' : ''), T.itemTabs[slot]);
        b.type = 'button';
        b.id = 'shop-islot-' + slot;
        b.setAttribute('data-slot', slot);
        b.onclick = function () { state.itemSlot = slot; try { NB.sfx.play('tap'); } catch (e) {} renderItems(); };
        tabs.appendChild(b);
      });
    }
    var grid = $('shop-item-grid');
    if (grid) {
      clear(grid);
      var list = itemsOf(state.itemSlot);
      if (!list.length) {
        grid.appendChild(el('div', 'shop-empty-note', T.noShopData));
      } else {
        list.forEach(function (it) { grid.appendChild(itemCard(it, 'shop')); });
      }
    }
  }

  function onItemTap(slot, id) {
    if (state.busy || state.rolling) return;
    var it = itemOf(slot, id);
    if (!it) return;
    if (equipped(slot, id)) {
      var def = defaultId(slot);
      if (id === def) return;             /* 기본값은 해제할 것이 없음 */
      equip(slot, def);
      return;
    }
    if (owns(slot, id)) { equip(slot, id); return; }
    if (!it.buyable) {
      NB.toast(T.gachaOnlyToast || '뽑기에서만 얻을 수 있어요', 'bad', 1800);
      try { NB.sfx.play('wrong'); } catch (e) {}
      return;
    }
    if (coins() < it.price) {
      NB.toast(T.needCoins + ' · ' + (it.price - coins()) + T.shortSuffix, 'bad', 1800);
      try { NB.sfx.play('wrong'); } catch (e) {}
      return;
    }
    buy(slot, id);
  }

  /* v2.7.0 — 히든(HYR) 정체 공개 팝업 (??? → HYR!) */
  function renderReveal() {
    var rv = $('shop-reveal');
    if (!rv) return;
    clear(rv);
    if (!state.reveal) { rv.classList.add('hidden'); return; }
    rv.classList.remove('hidden');
    var inner = el('div', 'reveal-card');
    var steps = el('div', 'reveal-steps');
    steps.appendChild(el('span', 'reveal-from', T.hyrMystery));
    steps.appendChild(el('span', 'reveal-arrow', '→'));
    steps.appendChild(el('span', 'reveal-to', 'HYR!'));
    inner.appendChild(steps);
    var art = el('div', 'reveal-art');
    art.innerHTML = NB.avatar.svg({ skin: state.reveal.id || 'celestial_unicorn', hat: 'none', face: 'none', acc: 'none', bg: 'starry_night' }, { uid: 'rv' });
    inner.appendChild(art);
    inner.appendChild(el('div', 'reveal-title', T.hyrBuyTitle || '??? → HYR! 히든 캐릭터 공개!'));
    inner.appendChild(el('div', 'reveal-desc', T.hyrBuyDesc || ''));
    inner.appendChild(el('div', 'reveal-name', state.reveal.name || '천상 유니콘'));
    var ok = el('button', 'btn primary reveal-ok', T.ok);
    ok.type = 'button';
    ok.id = 'btn-reveal-ok';
    ok.onclick = function () {
      state.reveal = null;
      try { NB.sfx.play('tap'); } catch (e) {}
      renderReveal();
      if (state.open) renderPanel(state.tab);
    };
    inner.appendChild(ok);
    rv.appendChild(inner);
  }
  NB.shopCloseReveal = function () { state.reveal = null; renderReveal(); };

  function buy(slot, id) {
    if (state.busy) return;
    state.busy = true;
    try { NB.sfx.play('tap'); } catch (e) {}
    NB.post('api/shop/buy', { slot: slot, id: id }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        applyEcon(res);
        NB.toast(T.buyDone, 'good', 2000);
        try { NB.sfx.play('found'); } catch (e2) {}
        if (res.reveal || res.bought === 'skin:celestial_unicorn') {
          /* ??? → HYR! 정체 공개 팝업 */
          var k = (res.reveal && res.reveal.key) || res.bought || 'skin:celestial_unicorn';
          state.reveal = { id: String(k).split(':')[1] || 'celestial_unicorn', name: (res.reveal && res.reveal.name) || '천상 유니콘' };
          renderReveal();
          try { NB.sfx.play('combo'); } catch (e4) {}
        }
      } else {
        NB.toast((res && res.error) || T.needCoins, 'bad');
        try { NB.sfx.play('wrong'); } catch (e3) {}
        if (res && res.economy) applyEcon(res);
      }
      if (state.open) renderPanel(state.tab);
    });
  }

  function equip(slot, id) {
    if (state.busy) return;
    state.busy = true;
    NB.post('api/avatar', { slot: slot, id: id }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        applyEcon(res);
        var def = defaultId(slot);
        NB.toast(id === def ? T.unequipDone : T.equipDone, 'good', 1500);
        try { NB.sfx.play(id === def ? 'tap' : 'found'); } catch (e2) {}
      } else {
        NB.toast((res && res.error) || '장착 실패', 'bad');
        try { NB.sfx.play('wrong'); } catch (e3) {}
      }
      if (state.open) renderPanel(state.tab);
    });
  }
  NB.shopEquip = equip;
  NB.shopBuy = buy;

  /* ---------------- 내 캐릭터 탭 ---------------- */

  /* 닉네임 입력칸이 다시 그려져도 입력 중인 글자가 날아가지 않게 */
  function updateMeHead() {
    var pv = $('shop-preview');
    if (pv) pv.innerHTML = NB.avatar.svg(avatar(), { uid: 'me' });
    var nm = $('shop-preview-name');
    var p = NB.profile || {};
    if (nm) nm.textContent = p.name || '플레이어';
  }

  function renderMe() {
    var panel = $('shop-panel-me');
    if (!panel) return;
    clear(panel);
    var e = econ();
    var p = NB.profile || {};
    var c = catalog();

    /* ① 닉네임(아이디) 카드 */
    var nickCard = el('div', 'me-card me-nick-card');
    nickCard.id = 'shop-nick-card';
    nickCard.appendChild(el('div', 'me-card-title', T.nickLabel));
    var nickRow = el('div', 'me-nick-row');
    var input = el('input', 'me-nick-input');
    input.type = 'text';
    input.id = 'shop-nick-input';
    input.maxLength = 12;
    input.placeholder = T.nickPlaceholder;
    input.setAttribute('aria-label', T.nickLabel);
    var curName = p.name && p.name !== '플레이어' ? p.name : '';
    input.value = state.nickDraft !== '' ? state.nickDraft : curName;
    input.oninput = function () { state.nickDraft = input.value || ''; };
    nickRow.appendChild(input);
    var saveBtn = el('button', 'btn primary sm me-nick-save', T.nickSave);
    saveBtn.type = 'button';
    saveBtn.id = 'btn-nick-save';
    saveBtn.onclick = function () { saveNickname(); };
    nickRow.appendChild(saveBtn);
    nickCard.appendChild(nickRow);
    nickCard.appendChild(el('div', 'me-hint', T.nickHint));
    panel.appendChild(nickCard);

    /* ② 큰 프리뷰 (옷장 느낌) */
    var closet = el('div', 'me-closet');
    var frame = el('div', 'me-closet-frame');
    var stage = el('div', 'me-closet-stage');
    var pv = el('div', 'me-preview');
    pv.id = 'shop-preview';
    pv.innerHTML = NB.avatar.svg(avatar(), { uid: 'me' });
    stage.appendChild(pv);
    frame.appendChild(stage);
    var pname = el('div', 'me-preview-name');
    pname.id = 'shop-preview-name';
    pname.textContent = p.name || '플레이어';
    frame.appendChild(pname);
    frame.appendChild(el('div', 'me-preview-coin', '🪙 ' + coins()));
    closet.appendChild(frame);
    panel.appendChild(closet);

    /* ③ 슬롯 칩 + 보유 소품 (탭하면 바로 장착/해제) */
    var slotChips = el('div', 'me-slot-chips');
    slotChips.id = 'shop-slot-chips';
    ['skin', 'hat', 'face', 'acc', 'bg'].forEach(function (slot) {
      var b = el('button', 'shop-chip' + (state.meSlot === slot ? ' on' : ''), T.itemTabs[slot]);
      b.type = 'button';
      b.id = 'shop-mslot-' + slot;
      b.setAttribute('data-slot', slot);
      b.onclick = function () { state.meSlot = slot; try { NB.sfx.play('tap'); } catch (e0) {} renderMe(); };
      slotChips.appendChild(b);
    });
    panel.appendChild(slotChips);

    var wardrobe = el('div', 'me-wardrobe');
    wardrobe.id = 'shop-wardrobe';
    var ownedHere = itemsOf(state.meSlot).filter(function (it) { return owns(state.meSlot, it.id); });
    if (!ownedHere.length) {
      wardrobe.appendChild(el('div', 'shop-empty-note', T.wardrobeEmpty));
    } else {
      ownedHere.forEach(function (it) { wardrobe.appendChild(itemCard(it, 'wardrobe')); });
    }
    panel.appendChild(wardrobe);

    /* ④ 일일 출석 보상 */
    var daily = el('div', 'me-card me-daily-card');
    daily.id = 'shop-daily-card';
    var dhead = el('div', 'me-daily-head');
    dhead.appendChild(el('div', 'me-daily-title', '📅 ' + T.dailyTitle));
    dhead.appendChild(el('div', 'me-daily-desc', T.dailyDesc));
    daily.appendChild(dhead);
    var dAvail = !!(e && e.dailyAvailable);
    var dbtn = el('button', 'btn me-daily-btn ' + (dAvail ? 'primary' : 'ghost'), dAvail ? T.dailyBtn : T.dailyDone);
    dbtn.type = 'button';
    dbtn.id = 'btn-daily';
    dbtn.disabled = !dAvail;
    dbtn.onclick = function () { claimDaily(); };
    daily.appendChild(dbtn);
    panel.appendChild(daily);

    /* ⑤ 백업 코드 · 이중 저장 */
    var bk = el('div', 'me-card me-backup-card');
    bk.id = 'shop-backup-card';
    bk.appendChild(el('div', 'me-card-title', '💾 ' + T.backupTitle));
    bk.appendChild(el('div', 'me-hint', T.backupNote));
    var actions = el('div', 'me-backup-actions');
    var bc = el('button', 'btn ghost sm me-backup-btn', T.backupCopy);
    bc.type = 'button';
    bc.id = 'btn-backup-copy';
    bc.onclick = function () { state.backupOpen = true; state.backupCode = state.token || ''; copyText(state.backupCode, T.backupCopied); renderMe(); };
    actions.appendChild(bc);
    var bl = el('button', 'btn ghost sm me-backup-btn', T.backupLoad);
    bl.type = 'button';
    bl.id = 'btn-backup-load';
    bl.onclick = function () { state.backupOpen = true; state.backupCode = ''; renderMe(); };
    actions.appendChild(bl);
    bk.appendChild(actions);
    if (state.backupOpen) {
      var box = el('div', 'me-backup-box');
      box.id = 'shop-backup-box';
      var ta = el('textarea', 'me-backup-input');
      ta.id = 'shop-backup-input';
      ta.rows = 3;
      ta.placeholder = T.backupPlaceholder;
      ta.value = state.backupCode || '';
      box.appendChild(ta);
      var row = el('div', 'me-backup-row');
      var rs = el('button', 'btn primary sm', T.backupRestore);
      rs.type = 'button';
      rs.id = 'btn-backup-restore';
      rs.onclick = function () { restoreBackup(); };
      row.appendChild(rs);
      var cl = el('button', 'btn ghost sm', T.backupCancel);
      cl.type = 'button';
      cl.id = 'btn-backup-close';
      cl.onclick = function () { state.backupOpen = false; state.backupCode = ''; renderMe(); };
      row.appendChild(cl);
      box.appendChild(row);
      bk.appendChild(box);
    }
    panel.appendChild(bk);

    if (!c) {
      panel.appendChild(el('div', 'shop-empty-note', T.noShopData));
    }
  }

  function saveNickname() {
    if (state.busy) return;
    var input = $('shop-nick-input');
    var raw = input ? (input.value || '') : '';
    state.busy = true;
    NB.post('api/profile/nickname', { name: raw }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        state.nickDraft = '';
        applyEcon(res);
        NB.toast(T.nickSaved, 'good', 1600);
        try { NB.sfx.play('found'); } catch (e) {}
        if (state.open) renderMe();
        if (NB.screen === 'room' && NB.renderRoom) { try { NB.renderRoom(); } catch (e2) {} }
      } else {
        NB.toast((res && res.error) || '저장 실패', 'bad', 2200);
        try { NB.sfx.play('wrong'); } catch (e3) {}
      }
    });
  }
  NB.shopSaveNickname = saveNickname;

  function claimDaily() {
    if (state.busy) return;
    state.busy = true;
    NB.post('api/daily', {}).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        applyEcon(res);
        NB.toast(res.granted ? T.dailyGot : T.dailyAlready, res.granted ? 'good' : '', 1800);
        try { NB.sfx.play(res.granted ? 'found' : 'tap'); } catch (e2) {}
      } else {
        NB.toast((res && res.error) || '출석 보상 실패', 'bad');
        try { NB.sfx.play('wrong'); } catch (e3) {}
      }
      if (state.open) renderPanel(state.tab);
    });
  }
  NB.shopClaimDaily = claimDaily;

  function fallbackCopy(text, okMsg) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      if (ta.style) { ta.style.position = 'fixed'; ta.style.left = '-9999px'; }
      document.body.appendChild(ta);
      if (ta.select) { try { ta.select(); } catch (e1) {} }
      if (typeof document.execCommand === 'function') ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
    if (ok) NB.toast(okMsg, 'good');
    else NB.toast(T.backupCopyManual, '', 2600);
  }

  function copyText(text, okMsg) {
    try {
      var nav = (typeof navigator !== 'undefined' && navigator) ? navigator : (window.navigator || null);
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        var p = nav.clipboard.writeText(text);
        if (p && typeof p.then === 'function') {
          p.then(function () { NB.toast(okMsg, 'good'); }, function () { fallbackCopy(text, okMsg); });
          return;
        }
        NB.toast(okMsg, 'good');
        return;
      }
    } catch (e) {}
    fallbackCopy(text, okMsg);
  }

  function restoreBackup() {
    if (state.busy) return;
    var ta = $('shop-backup-input');
    var code = ta ? String(ta.value || '').trim() : '';
    if (!code) { NB.toast(T.backupPlaceholder, 'bad'); return; }
    state.busy = true;
    NB.post('api/profile/restore', { code: code }).then(function (res) {
      state.busy = false;
      if (res && res.ok) {
        state.backupOpen = false;
        state.backupCode = '';
        state.nickDraft = '';
        applyEcon(res);
        NB.toast(T.backupRestored, 'good', 2000);
        try { NB.sfx.play('found'); } catch (e2) {}
        if (state.open) renderPanel(state.tab);
      } else {
        NB.toast((res && res.error) || '백업 코드가 올바르지 않아요', 'bad', 2400);
        try { NB.sfx.play('wrong'); } catch (e3) {}
      }
    });
  }
  NB.shopRestoreBackup = restoreBackup;

  /* ---------------- 초기화 (core.js boot 에서 호출) ---------------- */

  NB.shopInit = function () {
    var bs = $('btn-shop');
    if (bs) bs.onclick = function () { NB.sfx.play('tap'); NB.shopOpen('gacha'); };
    var bc = $('btn-coin');
    if (bc) bc.onclick = function () { NB.sfx.play('tap'); NB.shopOpen('gacha'); };
    var home = $('shop-home');
    if (home) home.onclick = function () { NB.sfx.play('tap'); NB.shopClose(); };
    ['gacha', 'items', 'me'].forEach(function (t) {
      var b = $('shop-tab-' + t);
      if (b) b.onclick = function () { NB.shopTab(t); };
    });
    var ov = $('shop-overlay');
    if (ov) ov.onclick = function (ev) { if (ev && ev.target === ov) NB.shopClose(); };
    var rv = $('shop-reveal');
    if (rv) rv.onclick = function (ev) { if (ev && ev.target === rv) NB.shopCloseReveal(); };
    syncTabs();
    NB.updateCoinPills();
  };
})();
