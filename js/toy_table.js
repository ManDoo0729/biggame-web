/* 미니멀 테이블 — 공통 토이 3D 테이블 컴포넌트 (toy_table.js)
   인디언 포커 · 할리갈리 · 원카드 · 다빈치 코드 · 블랙잭 · 요트 다이스가 함께 쓰는
   1인칭 파스텔 크림 테이블 + 동글동글 토이 3D 아바타(좌석별 고유 색) + 이름표 + 행동 말풍선.
   WebGL 없이 CSS 3D(perspective/rotateX)와 SVG 그라디언트만 사용한다. */
(function () {
  'use strict';
  var NB = (window.NB = window.NB || {});

  /* 좌석별 토이 캐릭터 파스텔 팔레트 (라벤더 · 피치 · 민트 · 버터옐로우) */
  var TOYS = [
    { main: '#B9B4F0', dark: '#847CD4', light: '#E6E3FC', band: '#F7A8BC', ear: 'round', dot: '#8E86E8', name: '라벤더' },
    { main: '#F7B79B', dark: '#DB8563', light: '#FDE4D6', band: '#F6DE8E', ear: 'cat', dot: '#E88E6C', name: '피치' },
    { main: '#9FE0C8', dark: '#5FBA9C', light: '#DDF6EE', band: '#B9B4F0', ear: 'bunny', dot: '#63C3A5', name: '민트' },
    { main: '#F6DE8E', dark: '#D2AD47', light: '#FDF3CF', band: '#9FE0C8', ear: 'round', dot: '#E3BD4E', name: '버터' },
  ];
  /* 딜러 전용 토이 (블랙잭 — 슬레이트 블루 + 곰 귀) */
  var DEALER_TOY = { main: '#9FB6E8', dark: '#6379B8', light: '#E1E9FB', band: '#F7A8BC', ear: 'round', dot: '#6379B8', name: '딜러' };

  function toyOf(seat) {
    var i = ((seat || 0) % 4 + 4) % 4;
    return TOYS[i];
  }

  /* 동글동글 토이 3D 캐릭터 SVG — 좌석 색(--main/dark/light)과 귀 모양(곰·고양이·토끼)을 섞는다.
     uid 는 SVG 그라디언트 id 충돌을 막는 짧은 접두사(게임·좌석마다 다르게). */
  function toySvg(uid, toy) {
    var gHead = 'ttH' + uid, gBody = 'ttB' + uid;
    var ears = '';
    if (toy.ear === 'cat') {
      ears = '<path d="M27 32 L24 8 Q24 4 28 6 L45 21 Z" fill="' + toy.main + '"/>' +
             '<path d="M29 28 L27.5 13 L39 22 Z" fill="' + toy.light + '"/>' +
             '<path d="M73 32 L76 8 Q76 4 72 6 L55 21 Z" fill="' + toy.main + '"/>' +
             '<path d="M71 28 L72.5 13 L61 22 Z" fill="' + toy.light + '"/>';
    } else if (toy.ear === 'bunny') {
      ears = '<ellipse cx="33" cy="15" rx="8" ry="19" fill="' + toy.main + '" transform="rotate(-10 33 15)"/>' +
             '<ellipse cx="33" cy="16" rx="4" ry="13" fill="' + toy.light + '" transform="rotate(-10 33 16)"/>' +
             '<ellipse cx="67" cy="15" rx="8" ry="19" fill="' + toy.main + '" transform="rotate(10 67 15)"/>' +
             '<ellipse cx="67" cy="16" rx="4" ry="13" fill="' + toy.light + '" transform="rotate(10 67 16)"/>';
    } else {
      ears = '<circle cx="27" cy="22" r="11" fill="' + toy.main + '"/>' +
             '<circle cx="27" cy="22" r="6" fill="' + toy.light + '"/>' +
             '<circle cx="73" cy="22" r="11" fill="' + toy.main + '"/>' +
             '<circle cx="73" cy="22" r="6" fill="' + toy.light + '"/>';
    }
    return '<svg viewBox="0 0 100 122" class="tt-bust-svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="' + gHead + '" cx="34%" cy="26%" r="86%">' +
      '<stop offset="0" stop-color="#FFFFFF" stop-opacity=".75"/><stop offset="0.42" stop-color="' + toy.main + '"/>' +
      '<stop offset="0.86" stop-color="' + toy.dark + '"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + gBody + '" cx="38%" cy="22%" r="92%">' +
      '<stop offset="0" stop-color="' + toy.light + '"/><stop offset="0.55" stop-color="' + toy.main + '"/>' +
      '<stop offset="1" stop-color="' + toy.dark + '"/>' +
      '</radialGradient>' +
      '</defs>' +
      ears +
      '<ellipse cx="50" cy="104" rx="33" ry="24" fill="url(#' + gBody + ')"/>' +
      '<ellipse cx="50" cy="108" rx="19" ry="16" fill="' + toy.light + '" opacity=".9"/>' +
      '<ellipse cx="50" cy="50" rx="27" ry="25" fill="url(#' + gHead + ')"/>' +
      '<circle cx="39.5" cy="51" r="3.4" fill="#43372E"/>' +
      '<circle cx="38.3" cy="49.7" r="1.15" fill="#FFFFFF"/>' +
      '<circle cx="60.5" cy="51" r="3.4" fill="#43372E"/>' +
      '<circle cx="59.3" cy="49.7" r="1.15" fill="#FFFFFF"/>' +
      '<ellipse cx="33" cy="57.5" rx="4.6" ry="2.6" fill="#F58F9B" opacity=".55"/>' +
      '<ellipse cx="67" cy="57.5" rx="4.6" ry="2.6" fill="#F58F9B" opacity=".55"/>' +
      '<path d="M45.5 58 Q50 62.5 54.5 58" fill="none" stroke="#43372E" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M26 35 C35 29 65 29 74 35 L74 44 C65 38 35 38 26 44 Z" fill="' + toy.band + '"/>' +
      '<path d="M31 35.5 C40 31.5 60 31.5 69 35.5" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* 상대 자리 배치: 내 자리를 뺀 인원에 맞춰 맞은편/좌/우 (1→center, 2→left·right, 3→left·center·right) */
  function seatPositions(nOpps) {
    if (nOpps <= 1) return ['center'];
    if (nOpps === 2) return ['left', 'right'];
    return ['left', 'center', 'right'];
  }

  /* 1인칭 스테이지: perspective stage > scene > 원형 크림 테이블
     count = 전체 인원. 2인전(상대 1명)이면 is-2p · tt-cnt-1 을 함께 달아
     아바타·카드·칩·타일을 1.25~1.45배로 키운다. */
  function stage(el, count, extraCls) {
    var stageEl = el('div', 'tt-stage' + (extraCls ? ' ' + extraCls : ''));
    var scene = el('div', 'tt-scene' + (count ? ' tt-cnt-' + count : '') + (count === 2 ? ' is-2p tt-cnt-1' : ''));
    var table = el('div', 'tt-table');
    table.appendChild(el('div', 'tt-table-inner'));
    scene.appendChild(table);
    stageEl.appendChild(scene);
    return { stage: stageEl, scene: scene, table: table };
  }

  /* 진행 중 인디케이터 — AI 생각 중(🤔 •••) · 카드 딜링(🃏 •••) · 동기화(•••) */
  function thinking(el, kind) {
    var box = el('div', 'tt-think' + (kind ? ' tt-think-' + kind : ''));
    box.setAttribute('aria-hidden', 'true');
    box.appendChild(el('span', 'tt-think-ico', kind === 'deal' ? '🃏' : '🤔'));
    var dots = el('span', 'tt-dots');
    dots.appendChild(el('i'));
    dots.appendChild(el('i'));
    dots.appendChild(el('i'));
    box.appendChild(dots);
    return box;
  }

  /* 행동 말풍선 — 아바타 위/옆에 띄우는 팝업 버블. kind: say|check|call|raise|allin|fold|good|bad|bell|play|hit|miss */
  function bubble(el, text, kind, key) {
    var b = el('div', 'tt-bubble tt-k-' + (kind || 'say') + (key ? ' tt-bk-' + key : ''), text);
    b.setAttribute('role', 'status');
    return b;
  }

  /* 이름표: 좌석 고유 색 점 + 닉네임 + (칩/점수 등) 보조줄 + 상태 태그 */
  function plate(el, p, seat, opts) {
    opts = opts || {};
    var node = el('div', 'tt-plate' + (opts.isMe ? ' me' : ''));
    node.appendChild(el('span', 'tt-pdot'));
    var txt = el('div', 'tt-plate-text');
    txt.appendChild(el('span', 'tt-pname',
      (p && p.name ? p.name : '플레이어') + (opts.isMe ? ' (나)' : '') + (opts.isDealer ? ' · D' : '')));
    if (opts.sub !== undefined && opts.sub !== null && opts.sub !== '') {
      txt.appendChild(el('span', 'tt-psub', String(opts.sub)));
    }
    node.appendChild(txt);
    if (opts.tag) node.appendChild(el('span', 'tt-tag ' + (opts.tagCls || ''), opts.tag));
    return node;
  }

  /* 상대 좌석 한 벌: 토이 아바타 + 이름표 + 말풍선 */
  function oppSeat(el, o) {
    var tp = o.toy || toyOf(o.seat);
    var cls = 'tt-seat tt-opp tt-pos-' + (o.pos || 'center') +
      (o.isTurn ? ' turn' : '') + (o.dim ? ' folded' : '') + (o.allin ? ' allin' : '') +
      (o.cls ? ' ' + o.cls : '');
    var seatEl = el('div', cls);
    seatEl.setAttribute('data-seat', String(o.seat));
    seatEl.style.setProperty('--pc', tp.main);
    seatEl.style.setProperty('--pcd', tp.dark);
    seatEl.style.setProperty('--pcl', tp.light);
    seatEl.style.setProperty('--ptdot', tp.dot || tp.main);
    var fig = el('div', 'tt-figure');
    var bust = el('div', 'tt-bust');
    /* v2.1.0 — 사람 좌석은 그 사람이 장착한 동물 캐릭터 + 소품, 봇은 기존 토이 */
    var ava = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(o.seat) : null;
    if (ava) bust.innerHTML = NB.avatar.svg(ava, { uid: (o.uid || 'tt') + 's' + o.seat, cls: 'av-bust' });
    else bust.innerHTML = toySvg(o.uid + 's' + o.seat, tp);
    fig.appendChild(bust);
    seatEl.appendChild(fig);
    seatEl.appendChild(plate(el, o.p, o.seat, o));
    if (o.bubble) seatEl.appendChild(bubble(el, o.bubble.text, o.bubble.kind, o.bubble.key));
    else if (o.bubbleAct) seatEl.appendChild(bubbleFor(el, o.bubbleAct, o.bubbleKey));
    if (o.thinking) seatEl.appendChild(thinking(el, o.thinking === true ? 'think' : o.thinking));
    seatEl.__fig = fig;
    return seatEl;
  }

  /* 좌석별 마지막 행동 기억 (fx → 다음 렌더의 말풍선) */
  function say(ui, seat, key, text, kind) {
    if (!ui) return;
    ui._ttActs = ui._ttActs || {};
    var prev = ui._ttActs[seat];
    var id = String(text || '') + '|' + String(kind || '') + '|' + String(key || '');
    var changed = !prev || prev.id !== id;
    ui._ttActs[seat] = { text: text, kind: kind || 'say', key: key, id: id, n: ((prev && prev.n) || 0) + (changed ? 1 : 0), changed: changed };
  }
  function actOf(ui, seat, key) {
    var a = ui && ui._ttActs && ui._ttActs[seat];
    if (!a) return null;
    if (key !== undefined && key !== null && a.key !== key) return null;
    return { text: a.text, kind: a.kind, key: a.key, n: a.n, changed: !!a.changed };
  }
  function clearActs(ui) { if (ui) ui._ttActs = {}; }

  /* 중앙 칩 스택 + POT 라벨 (인디언 포커·블랙잭 등 공용) */
  function pot(el, value, word) {
    var box = el('div', 'tt-pot');
    var stacks = el('div', 'tt-pot-stacks');
    var units = Math.max(1, Math.ceil((value || 0) / 10));
    var cols = ['coral', 'mint', 'lavender', 'butter'];
    var nStacks = Math.min(4, Math.max(2, Math.ceil(units / 2)));
    for (var s = 0; s < nStacks; s++) {
      var stEl = el('div', 'tt-pot-stack' + (s === 1 ? ' tall' : ''));
      var h = Math.max(1, Math.min(5, Math.ceil(units / nStacks) + (s === 0 ? 1 : 0)));
      for (var c = 0; c < h; c++) stEl.appendChild(el('i', 'tt-cchip ' + cols[s % 4]));
      stacks.appendChild(stEl);
    }
    box.appendChild(stacks);
    var lbl = el('div', 'tt-pot-label');
    lbl.appendChild(el('span', 'tt-pot-word', word || 'POT'));
    lbl.appendChild(el('b', '', String(value || 0)));
    box.appendChild(lbl);
    return box;
  }

  /* fx 기억(actOf)에서 바로 말풍선 노드로 — 새 행동일 때만 팝 애니메이션(.tt-still 이면 정지) */
  function bubbleFor(el, act, key) {
    if (!act) return null;
    var b = bubble(el, act.text, act.kind, key);
    if (!act.changed) b.classList.add('tt-still');
    return b;
  }

  NB.toy = {
    TOYS: TOYS,
    DEALER_TOY: DEALER_TOY,
    toyOf: toyOf,
    toySvg: toySvg,
    seatPositions: seatPositions,
    stage: stage,
    thinking: thinking,
    bubble: bubble,
    bubbleFor: bubbleFor,
    plate: plate,
    oppSeat: oppSeat,
    say: say,
    actOf: actOf,
    clearActs: clearActs,
    pot: pot,
  };
})();
