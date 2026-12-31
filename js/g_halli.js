/* 할리갈리 (Halli Galli) — v2.8.2 《3D 비닐 피규어 스프라이트 × 코지 우드 카페》
   - 확정 초안 2장 그대로: 3D 스프라이트(벨·곰·고양이·토끼·병아리)를 원탁 위 장면 좌표(756×1344)에 배치.
   - 벨 슬랩: pointerdown 즉시(0ms) 낙관 반응 — 내 곰 idle→slap 스프라이트 교차 + 몸 숙임 스냅 + 벨 찌그러짐 + 황금 링.
   - 상대/봇은 스프라이트가 앞으로 쑥 내려찍는 리액션(막대기 팔 0) · 늦은 반응은 움찔+땀방울.
   - 내 덱 터치 → 카드가 포물선 호 + 3D 플립 + 쿠션 바운스로 오픈 슬롯에 착지, 내 곰은 가볍게 까딱.
   - 모든 모션은 GPU 합성 속성(transform/opacity)만 사용 · rAF 는 애니메이션이 활성일 때만 돈다.
   - 회귀 호환: .halli-wrap.tt-halli · .halli-stage .tt-scene > .halli-opps/.halli-bellwrap/.halli-me ·
     .bell-btn + #halli-clock(바로 다음 자식) · .halli-deck.playable · .halli-top(.flip3d/.pending-flip) ·
     .hface-svg(viewBox 0 0 60 84) · .halli-deckcnt · .halli-flip-btn('카드 뒤집기') · .bell-result 등 유지. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  var REF_W = 756, REF_H = 1344;
  var IMG = {
    bg: 'img/halli/halli_bg_cafe.webp?v=2.8.2',
    chair: 'img/halli/halli_chair_fg.webp?v=2.8.2',
    bell: 'img/halli/bell_3d.webp?v=2.8.2',
    cat: 'img/halli/opp_cat_3d.webp?v=2.8.2',
    bunny: 'img/halli/opp_bunny_3d.webp?v=2.8.2',
    chick: 'img/halli/opp_chick_3d.webp?v=2.8.2',
    meIdle: 'img/halli/me_bear_idle_3d.webp?v=2.8.2',
    meSlap: 'img/halli/me_bear_slap_3d.webp?v=2.8.2'
  };

  /* 카드 얼굴 과일 배치 — 카드 SVG viewBox 60×84 안의 고정 좌표 [cx, cy, 크기]. (정품 할리갈리 정통 배열)
     ① 1개: 정중앙 크게 ② 2개: 대각선 균형 ③ 3개: 삼각형(위 1 · 아래 2)
     ④ 4개: 2×2 정사각 ⑤ 5개: 주사위 5 눈(2·1·2 · 네 모서리 + 정중앙). */
  var FACE_POS = {
    1: [[30, 40, 44]],
    2: [[18.5, 23, 30], [41.5, 49.5, 30]],
    3: [[30, 20.5, 27], [15.5, 50.5, 27], [44.5, 50.5, 27]],
    4: [[16.5, 23.5, 24], [43.5, 23.5, 24], [16.5, 50.5, 24], [43.5, 50.5, 24]],
    5: [[14.5, 18.5, 19], [45.5, 18.5, 19], [30, 37.5, 19], [14.5, 56.5, 19], [45.5, 56.5, 19]],
  };
  GAMES._halliFacePos = FACE_POS;   /* 테스트/검증용 노출 */

  /* v2.8.2 — 정품 할리갈리 과일 문양 업그레이드 (64×64 · 일러스트풍 그라디언트 + 광택 + 꼭지/잎)
     · __U__ 는 faceSvg 가 카드마다 고유 접미사로 치환하는 그라디언트 id 자리표시자. */
  var HFRUIT = {
    S: '<defs><radialGradient id="__U__sb" cx="36%" cy="28%" r="82%">' +
       '<stop offset="0" stop-color="#FF6272"/><stop offset=".42" stop-color="#EE2238"/><stop offset="1" stop-color="#B60E28"/></radialGradient></defs>' +
       '<path d="M32 61.6C26.6 58.8 12.4 50.4 8.4 37C5.2 26.2 12.4 15.2 23.4 14.4 27.6 14.1 30.6 16 32 19.2c1.4-3.2 4.4-5.1 8.6-4.8C51.6 15.2 58.8 26.2 55.6 37 51.6 50.4 37.4 58.8 32 61.6z" fill="url(#__U__sb)" stroke="#8E0F1E" stroke-width="2.6" stroke-linejoin="round"/>' +
       '<path d="M32 59.4C21 52.8 11.6 42.4 10.2 30.6c.6 13 10 25.2 21.8 30.8z" fill="#7E0A1C" opacity=".42"/>' +
       '<ellipse cx="21" cy="27.2" rx="4.8" ry="8.8" fill="#FF9AA6" opacity=".62" transform="rotate(24 21 27.2)"/>' +
       '<ellipse cx="18.8" cy="22.6" rx="1.7" ry="3.1" fill="#FFFFFF" opacity=".62" transform="rotate(24 18.8 22.6)"/>' +
       '<g fill="#FFE796" stroke="#B8730C" stroke-width=".5">' +
       '<ellipse cx="22.6" cy="30.8" rx="1.5" ry="2.2" transform="rotate(-18 22.6 30.8)"/><ellipse cx="32" cy="30.2" rx="1.5" ry="2.2"/><ellipse cx="41.4" cy="30.8" rx="1.5" ry="2.2" transform="rotate(18 41.4 30.8)"/>' +
       '<ellipse cx="18.4" cy="39.6" rx="1.5" ry="2.2" transform="rotate(-26 18.4 39.6)"/><ellipse cx="27.4" cy="40.4" rx="1.5" ry="2.2" transform="rotate(-8 27.4 40.4)"/><ellipse cx="36.6" cy="40.4" rx="1.5" ry="2.2" transform="rotate(8 36.6 40.4)"/><ellipse cx="45.6" cy="39.6" rx="1.5" ry="2.2" transform="rotate(26 45.6 39.6)"/>' +
       '<ellipse cx="24" cy="48.8" rx="1.4" ry="2.1" transform="rotate(-16 24 48.8)"/><ellipse cx="32.4" cy="49.8" rx="1.4" ry="2.1"/><ellipse cx="40.4" cy="48.8" rx="1.4" ry="2.1" transform="rotate(16 40.4 48.8)"/>' +
       '<ellipse cx="29.4" cy="56" rx="1.2" ry="1.8"/><ellipse cx="34.8" cy="56" rx="1.2" ry="1.8"/></g>' +
       '<path d="M32 19.6c-6.6-8-15.4-10.6-23.6-7.6 4.6 6.2 12.6 9.2 22.6 9z" fill="#4DBB3F" stroke="#23681C" stroke-width="1.7" stroke-linejoin="round"/>' +
       '<path d="M32 19.6c6.6-8 15.4-10.6 23.6-7.6-4.6 6.2-12.6 9.2-22.6 9z" fill="#41A635" stroke="#23681C" stroke-width="1.7" stroke-linejoin="round"/>' +
       '<path d="M31 18.6C26.6 11.6 21.2 7.6 14.6 6c2 5.4 7 9.6 15.4 12.8z" fill="#72D65A" stroke="#23681C" stroke-width="1.5" stroke-linejoin="round"/>' +
       '<path d="M33 18.6c4.4-7 9.8-11 16.4-12.6-2 5.4-7 9.6-15.4 12.8z" fill="#62C84E" stroke="#23681C" stroke-width="1.5" stroke-linejoin="round"/>' +
       '<path d="M32 17.6c-.8-5 .2-8.8 2.6-12.4 2 3.8 2.2 8 .4 12.6z" fill="#57BE45" stroke="#23681C" stroke-width="1.5" stroke-linejoin="round"/>' +
       '<path d="M32.4 9.6c.6-2.8 2.2-5.2 4.8-7.2" stroke="#3A8F3C" stroke-width="3.4" stroke-linecap="round" fill="none"/>',

    B: '<defs><linearGradient id="__U__ba" x1="0" y1="0" x2="1" y2="1">' +
       '<stop offset="0" stop-color="#FFEB6E"/><stop offset=".5" stop-color="#FFD21E"/><stop offset="1" stop-color="#E9A40D"/></linearGradient>' +
       '<linearGradient id="__U__bb" x1="0" y1="0" x2="1" y2="1">' +
       '<stop offset="0" stop-color="#F3CE22"/><stop offset="1" stop-color="#C98B08"/></linearGradient></defs>' +
       /* 뒤쪽 바나나(한 송이 느낌) */
       '<path d="M23.4 7.4C21 16.6 23.6 27.8 31.4 37.4c7.6 9.2 19.4 14.6 27.6 12.2 3.4-1 4-4.2 1.4-6-1.8-1.2-4.6-.4-7.2.8-7.4 3-15.6-1-21-8.2-5-6.8-5.4-16.2-3-24.2 1-3.4-4-5.6-5.8-4.6z" fill="url(#__U__bb)" stroke="#9A6408" stroke-width="2.4" stroke-linejoin="round"/>' +
       /* 앞쪽 바나나 */
       '<path d="M11.4 10.2C6.6 21.2 9.4 35 19.4 46c7.6 8.4 19.2 14 31 14 4.8 0 7.4-2.6 6.8-6.2-.5-2.8-3.4-4-6.8-3.2-9.8 2.4-18.8-2.6-24.8-10.8C19 31 17 20.4 18.6 11.8c.6-3.4-6-5-8.2-1.8z" fill="url(#__U__ba)" stroke="#A66C0C" stroke-width="2.6" stroke-linejoin="round"/>' +
       '<path d="M14.2 17.4C12.4 27 15.8 37.4 24.2 45.6" stroke="#FFF6B4" stroke-width="4.2" stroke-linecap="round" fill="none" opacity=".92"/>' +
       '<path d="M13.2 15.6C11 20 10.8 26 12.6 31.4" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" fill="none" opacity=".55"/>' +
       /* 갈색 끝점 (꼭지 · 끝) */
       '<path d="M9.6 11.8c-1.2-3.4.4-6.4 3.4-7 3-.6 5.4 1.4 5.2 4.8-.1 2.4-1.6 4-3.8 4.6-1.8.4-3.6-.4-4.8-2.4z" fill="#6E4310" stroke="#4A2A08" stroke-width="1.4" stroke-linejoin="round"/>' +
       '<path d="M50.6 57.2c3.8 1.8 8.6 1 11-2 1.6-2 1.2-4.2-1-5-2-.8-4.2 0-5.8 1.6-1.4 1.4-2.6 3.2-4.2 5.4z" fill="#6E4310" stroke="#4A2A08" stroke-width="1.4" stroke-linejoin="round"/>' +
       '<circle cx="12.8" cy="7.6" r="1.5" fill="#4A2A08"/>',

    L: '<defs><radialGradient id="__U__lm" cx="34%" cy="26%" r="84%">' +
       '<stop offset="0" stop-color="#B4EE66"/><stop offset=".5" stop-color="#63BE38"/><stop offset="1" stop-color="#2F8523"/></radialGradient></defs>' +
       '<g transform="rotate(-14 32 38)">' +
       '<ellipse cx="32" cy="38" rx="19.6" ry="22.4" fill="url(#__U__lm)" stroke="#2A7420" stroke-width="2.8"/>' +
       '<ellipse cx="26.6" cy="30.6" rx="10.6" ry="13" fill="#A9EA66" opacity=".5"/>' +
       '<ellipse cx="22" cy="25.4" rx="4.2" ry="6.6" fill="#FFFFFF" opacity=".72" transform="rotate(24 22 25.4)"/>' +
       '<ellipse cx="18.6" cy="21.6" rx="1.5" ry="2.2" fill="#FFFFFF" opacity=".8" transform="rotate(24 18.6 21.6)"/>' +
       '<path d="M44.4 50.4c3.8-4.6 6-10.4 6.6-17.4" stroke="#2E7F22" stroke-width="2.2" fill="none" opacity=".42" stroke-linecap="round"/>' +
       '<g fill="#2C7C21" opacity=".3"><circle cx="25" cy="40" r=".9"/><circle cx="35.4" cy="37.6" r=".9"/><circle cx="41" cy="42.6" r=".9"/><circle cx="30.4" cy="47.4" r=".9"/><circle cx="22.6" cy="45.4" r=".8"/><circle cx="38.6" cy="30.6" r=".8"/><circle cx="30.6" cy="52.4" r=".8"/></g>' +
       '<ellipse cx="32" cy="24.4" rx="7" ry="5" fill="#82D24A" opacity=".45"/>' +
       '<ellipse cx="32" cy="17.2" rx="4.2" ry="2.6" fill="#387F22"/></g>' +
       '<path d="M35.6 15.2c5.2-7 13.6-10.2 22.2-9-3.6 8.2-11.8 12.4-21 10.8z" fill="#57B63A" stroke="#2A7420" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M41.6 12.2c4.8-2.8 9.8-3.8 14.4-3.4" stroke="#2A7420" stroke-width="1.5" fill="none" opacity=".6" stroke-linecap="round"/>' +
       '<path d="M29.6 17.6c2.2-5.2 6.6-8.8 12.4-10.4-1.6 5-5 8.8-10.2 10.8z" fill="#46A531" stroke="#2A7420" stroke-width="1.6" stroke-linejoin="round"/>' +
       '<path d="M34.2 12.6c.4-4 1.8-7.2 4-9.6" stroke="#3A8224" stroke-width="3.4" stroke-linecap="round" fill="none"/>',

    P: '<defs><radialGradient id="__U__pl" cx="34%" cy="26%" r="84%">' +
       '<stop offset="0" stop-color="#B47BEC"/><stop offset=".48" stop-color="#7C40B4"/><stop offset="1" stop-color="#4A2074"/></radialGradient></defs>' +
       '<circle cx="31" cy="38.6" r="22.2" fill="url(#__U__pl)" stroke="#401B66" stroke-width="2.8"/>' +
       '<path d="M31 60.8C19.4 58 10.6 49 9.2 37.6c2.8 10.4 10.4 17.8 21.8 19.6z" fill="#34115A" opacity=".5"/>' +
       '<ellipse cx="21.4" cy="29.6" rx="6.6" ry="3.6" fill="#F1E2FF" opacity=".85" transform="rotate(-36 21.4 29.6)"/>' +
       '<ellipse cx="18.4" cy="26.4" rx="2.2" ry="1.3" fill="#FFFFFF" opacity=".85" transform="rotate(-36 18.4 26.4)"/>' +
       '<path d="M31.6 17.6c-1.6 9.4-1.6 27 0 42.6" stroke="#401B66" stroke-width="2" stroke-linecap="round" fill="none" opacity=".42"/>' +
       '<path d="M35.6 54.6c4.8-2.2 8.4-6 10.6-11" stroke="#C79BF2" stroke-width="2" fill="none" opacity=".35" stroke-linecap="round"/>' +
       '<path d="M31.6 19c.2-4.8 1.8-8.8 4.6-11.8" stroke="#6E4B2A" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
       '<path d="M34 14C38.8 6.8 48.2 5 54.2 8.2c-4.8 6.8-12.8 9-20 5.8z" fill="#57B63A" stroke="#2A7420" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M37.6 12.6c4.2-2.6 8.8-3.6 12.8-3.2" stroke="#2A7420" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".55"/>' +
       '<path d="M33.4 15.2c1.4-3.6 3.6-6.4 6.6-8.4" stroke="#3A8224" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".5"/>',
  };

  /* 카드 얼굴 전체를 카드 비율(60×84)의 SVG 한 장으로 그린다 (viewBox 고정 좌표라 항상 같은 대칭 배치) */
  var _fruitUid = 0;
  function faceSvg(f, n) {
    var cells = FACE_POS[n] || FACE_POS[1];
    var inner = HFRUIT[f] || (NB.fruitInner ? NB.fruitInner(f) : '');
    if (inner.indexOf('__U__') >= 0) inner = inner.replace(/__U__/g, 'hf' + (++_fruitUid));
    var svg = '<svg class="hface-svg" viewBox="0 0 60 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
    for (var k = 0; k < cells.length; k++) {
      var c = cells[k];
      svg += '<svg x="' + (c[0] - c[2] / 2) + '" y="' + (c[1] - c[2] / 2) + '" width="' + c[2] + '" height="' + c[2] +
        '" viewBox="0 0 64 64">' + inner + '</svg>';
    }
    svg += '</svg>';
    return svg;
  }

  /* Card face: 정품 할리갈리 과일 카드 + 작은 개수 표시 */
  function faceEl(card) {
    var n = card[1];
    var face = document.createElement('span');
    face.className = 'hface n' + n + ' f' + card[0];
    face.innerHTML = faceSvg(card[0], n);
    var num = document.createElement('span');
    num.className = 'hf-n';
    num.textContent = String(n);
    face.appendChild(num);
    return face;
  }

  /* 카드 뒷면 문양 (빨간 할리갈리 백 + 크림색 벨 엠블럼) */
  function bellBackMark() {
    var m = document.createElement('span');
    m.className = 'hcb-mark';
    m.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
      '<circle cx="20" cy="20" r="17.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="2.6 3.2"/>' +
      '<path d="M20 8.2c-4.8 0-8.2 3.6-8.2 8.4v5c0 1.6-.8 2.8-2 3.8h20.4c-1.2-1-2-2.2-2-3.8v-5c0-4.8-3.4-8.4-8.2-8.4z" fill="currentColor"/>' +
      '<circle cx="20" cy="29.4" r="2.8" fill="currentColor"/></svg>';
    return m;
  }

  /* ============================================================
     장면 좌표(756×1344) — 확정 초안에서 실측한 3D 스프라이트 배치
     [x, y, w, h] 또는 카드 슬롯 {cx,cy,cw,ch,rz,rx}
     ============================================================ */
  var LAY = {
    opps: {
      left: {
        spr: [51, 452, 165, 196], img: 'cat',
        card: { cx: 192, cy: 646, cw: 80, ch: 112, rz: -26, ky: 0.72 },
        deck: { cx: 128, cy: 682, cw: 58, ch: 78, rz: -24, ky: 0.62 }
      },
      center: {
        spr: [304, 352, 157, 218], img: 'bunny',
        card: { cx: 377, cy: 585, cw: 72, ch: 100, rz: -2, ky: 0.54 },
        deck: { cx: 450, cy: 574, cw: 36, ch: 50, rz: -2, ky: 0.55 }
      },
      right: {
        spr: [543, 450, 175, 204], img: 'chick',
        card: { cx: 563, cy: 646, cw: 80, ch: 112, rz: 26, ky: 0.72 },
        deck: { cx: 628, cy: 686, cw: 58, ch: 78, rz: 24, ky: 0.62 }
      }
    },
    bell: [310, 642, 142, 123],
    me: {
      idle: [207, 898, 340, 392],
      slap: [196, 678, 355, 639],
      card: { cx: 378, cy: 867, cw: 96, ch: 134, rz: 0, ky: 0.76 },
      deck: { cx: 473, cy: 878, cw: 56, ch: 78, rz: 0, ky: 0.92 }
    },
    chair: [215, 1125, 326, 86]
  };

  /* 캐릭터 스킨별 부드러운 색감 필터 — 3D 비닐 질감은 유지, 색만 살짝 맞춘다 (기본 스프라이트 = 필터 없음) */
  var SKIN_TINT = {
    bear: '', cat: '', bunny: '', 
    gold_bear: 'hue-rotate(-12deg) saturate(1.3) brightness(1.1)',
    penguin: 'hue-rotate(178deg) saturate(.62) brightness(.86)',
    panda: 'saturate(.16) brightness(1.1) contrast(1.04)',
    otter: 'hue-rotate(8deg) saturate(.72) brightness(.93)',
    red_panda: 'hue-rotate(-20deg) saturate(1.3) brightness(1.02)',
    hamster: 'hue-rotate(8deg) saturate(1.22) brightness(1.04)',
    owl: 'hue-rotate(24deg) saturate(.72) brightness(.9)',
    sheep: 'saturate(.34) brightness(1.16)',
    white_tiger: 'saturate(.2) brightness(1.14) contrast(1.03)',
    baby_deer: 'hue-rotate(12deg) saturate(1.08) brightness(.98)',
    baby_dragon: 'hue-rotate(-128deg) saturate(1.05) brightness(.98)',
    celestial_dragon: 'hue-rotate(88deg) saturate(.95) brightness(1.08)',
    starlight_dragon: 'hue-rotate(104deg) saturate(.9) brightness(1.16)',
    baby_phoenix: 'hue-rotate(-26deg) saturate(1.45) brightness(1.04)',
    celestial_unicorn: 'hue-rotate(128deg) saturate(.8) brightness(1.2)',
    golden_lion: 'hue-rotate(-9deg) saturate(1.4) brightness(1.02)',
    koala: 'saturate(.3) brightness(.94)'
  };
  function seatTint(seat) {
    try {
      var ava = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
      var k = ava && ava.skin;
      if (k && Object.prototype.hasOwnProperty.call(SKIN_TINT, k)) return SKIN_TINT[k] || '';
    } catch (e0) {}
    return '';
  }
  function tintCss(f) { return f ? f : 'none'; }

  /* 좌석 오프셋(플라이 카드 시작/도착 지점, 스테이지 중앙 기준 px) — 폴백용 */
  function seatOffset(pos) {
    if (pos === 'me') return { x: 0, y: 190 };
    if (pos === 'left') return { x: -186, y: -30 };
    if (pos === 'right') return { x: 186, y: -30 };
    return { x: 0, y: -160 };
  }

  /* v1.9.9 — 예약 공개 게이트 도우미: 공개된 top 카드만으로 합계 5를 다시 계산 */
  function localFives(players) {
    var tot = { S: 0, B: 0, L: 0, P: 0 };
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.out || !p.top) continue;
      var f = p.top[0], n = p.top[1];
      if (tot[f] !== undefined) tot[f] += n;
    }
    var out = {};
    for (var k in tot) if (Object.prototype.hasOwnProperty.call(tot, k) && tot[k] === 5) out[k] = 5;
    return out;
  }
  GAMES._halliLocalFives = localFives;

  /* revealAtMs 순간 requestAnimationFrame 정밀 타이머로 양쪽이 같은 프레임에 카드를 연다 */
  function scheduleGate(revealAtMs, ui, ctx) {
    if (ui._gateUntil === revealAtMs) return;
    ui._gateUntil = revealAtMs;
    ui._gateCb = ctx && ctx.rerender ? ctx.rerender : null;
    var fired = false;
    function fire() {
      if (fired) return;
      fired = true;
      ui._gateFiredAt = revealAtMs;
      try { if (ctx && ctx.sfx) ctx.sfx('flip'); } catch (e0) {}
      if (ui._gateCb) { try { ui._gateCb(); } catch (e2) {} }
      if (NB.pollRoomNow) { try { NB.pollRoomNow(); } catch (e3) {} }
    }
    function tick() {
      var now = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      if (now >= revealAtMs) { fire(); return; }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
      else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - now));
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
    else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - (NB.serverNowMs ? NB.serverNowMs() : Date.now())));
  }
  GAMES._halliScheduleGate = scheduleGate;

  /* ============================================================
     FX 엔진 — rAF 는 활성 애니메이션이 있을 때만 · 모든 모션은 transform/opacity 만
     ============================================================ */
  var FX = {
    layer: null,
    anims: [],
    running: false,
    raf: 0,
    now: function () {
      try { return (window.performance && performance.now) ? performance.now() : Date.now(); } catch (e) { return Date.now(); }
    }
  };

  var HG = {
    refs: null,
    u: 0.5,
    slap: {},
    cardAnim: {},
    nod: {},
    anim: {},
    veil: {},
    slotFlip3d: {},
    lastBellKey: '',
    lastFlipKey: {},
    lastBellFalseKey: '',
    roundKey: '',
    preloaded: false,
    resizeBound: false,
    lateSeatBusy: false
  };
  window.NB._halliHG = HG;   /* 검증/디버그 노출 */
  HG._slap = function (seat, opt) { return startSlap(seat, opt || {}); };
  HG._ring = function (seat, ok, info) { return playRingFx(seat, ok, info || {}); };
  HG._late = function (seat) { return lateReact(seat); };
  HG._card = function (seat, card) { return startCardAnim(seat, card || null); };
  HG._reset = function () { resetFx(); };

  function fxNow() { return FX.now(); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function eOut(p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function eIn(p) { p = clamp(p, 0, 1); return p * p * p; }
  function eInOut(p) { p = clamp(p, 0, 1); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function eBack(p) { p = clamp(p, 0, 1); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function fxLayer() {
    var host = (typeof document !== 'undefined' && document.getElementById) ? (document.getElementById('screen-game') || document.body) : null;
    if (!host) return null;
    if (FX.layer && FX.layer.parentNode === host) return FX.layer;
    var lay = document.getElementById('hg-fxlayer');
    if (!lay) {
      lay = document.createElement('div');
      lay.id = 'hg-fxlayer';
      lay.className = 'hg-fxlayer';
      lay.setAttribute('aria-hidden', 'true');
      host.appendChild(lay);
    }
    lay.style.setProperty('--u', (HG.u || 0.516).toFixed(4));
    FX.layer = lay;
    return lay;
  }

  function fxTick() {
    var t = fxNow();
    var list = FX.anims;
    var alive = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      a.frames = (a.frames || 0) + 1;
      var p = a.dur > 0 ? clamp((t - a.t0) / a.dur, 0, 1) : 1;
      var force = a.frames > 420;   /* JS 타이머가 멈춘 환경(테스트 목)에서도 루프가 새지 않게 */
      if (force) p = 1;
      try { if (a.step) a.step(p, t); } catch (e) {}
      if (p < 1 && !a.dead) alive.push(a);
      else if (a.done) { try { a.done(); } catch (e2) {} }
    }
    FX.anims = alive;
    if (alive.length) {
      if (typeof requestAnimationFrame === 'function') FX.raf = requestAnimationFrame(fxTick);
      else FX.raf = setTimeout(fxTick, 16);
    } else {
      FX.running = false;
    }
  }

  function addAnim(t0, dur, step, done) {
    if (FX.anims.length > 24) FX.anims.shift();
    var a = { t0: t0, dur: dur, step: step, done: done };
    FX.anims.push(a);
    if (!FX.running) {
      FX.running = true;
      if (typeof requestAnimationFrame === 'function') FX.raf = requestAnimationFrame(fxTick);
      else FX.raf = setTimeout(fxTick, 16);
    }
    return a;
  }

  function fnode(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }
  function later(ms, fn) {
    if (typeof setTimeout === 'function') return setTimeout(function () { try { fn(); } catch (e) {} }, ms);
    return 0;
  }
  function nodeRect(n) {
    if (!n || !n.getBoundingClientRect) return null;
    var r = n.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return r;
  }
  function centerOfRect(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top }; }

  function preload() {
    if (HG.preloaded) return;
    HG.preloaded = true;
    try {
      if (typeof Image === 'function') {
        [IMG.bg, IMG.chair, IMG.bell, IMG.cat, IMG.bunny, IMG.chick, IMG.meIdle, IMG.meSlap].forEach(function (src) {
          var img = new Image();
          img.src = src;
          if (img.decode) { try { img.decode().catch(function () {}); } catch (e) {} }
        });
      }
    } catch (e0) {}
  }

  /* ---- 좌석 기하(뷰포트 px) ---- */
  function posTypeOf(seat) {
    var refs = HG.refs;
    if (!refs) return 'me';
    if (seat === refs.me) return 'me';
    return refs.posOf[seat] || 'center';
  }
  function bellCenter() {
    var refs = HG.refs;
    if (!refs || !refs.bellEl) return null;
    var r = nodeRect(refs.bellEl);
    if (!r) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top };
  }
  function oppImgRect(seat) {
    var refs = HG.refs;
    if (!refs) return null;
    var el = refs.seatEls ? refs.seatEls[seat] : null;
    var img = el && el.querySelector ? el.querySelector('.hg-oppimg') : null;
    return nodeRect(img);
  }
  function applyVeil(seat) {
    var refs = HG.refs;
    if (!refs) return;
    var slot = refs.cardSlots[seat];
    if (slot && slot.classList) slot.classList.toggle('hg-veiled', !!HG.veil[seat]);
  }
  function setVeil(seat, on) {
    HG.veil[seat] = !!on;
    applyVeil(seat);
  }
  function restartClass(el, cls, ms) {
    if (!el || !el.classList) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    if (ms) later(ms, function () { if (el.classList) el.classList.remove(cls); });
  }
  /* 좌석 스프라이트 모션(스프라이트 교차·리액션)을 상태로 관리해 재렌더에도 끊기지 않게 이어간다 */
  var SEAT_ANIM = {
    'hg-slap': 560, 'hg-leap': 520, 'hg-latefr': 860, 'hg-nod': 480
  };
  function seatAnimRemove(seat, cls) {
    var el = HG.refs && HG.refs.seatEls ? HG.refs.seatEls[seat] : null;
    if (el && el.classList) el.classList.remove(cls);
  }
  function seatAnimApply(seat, cls, elapsed) {
    var refs = HG.refs;
    var el = refs && refs.seatEls ? refs.seatEls[seat] : null;
    if (!el || !el.classList) return;
    if (!el.classList.contains(cls)) {
      void el.offsetWidth;
      el.classList.add(cls);
    }
    var isMe = (refs.me !== null && refs.me !== undefined && Number(seat) === Number(refs.me));
    var sel = cls === 'hg-slap' ? '.hg-me-slap' : ((cls === 'hg-nod' && isMe) ? '.hg-me-idle' : '.hg-oppimg');
    var t = el.querySelector ? el.querySelector(sel) : null;
    if (t && t.style) t.style.animationDelay = (-Math.max(0, elapsed)).toFixed(0) + 'ms';
  }
  function seatAnimStart(seat, cls) {
    var dur = SEAT_ANIM[cls] || 480;
    if (!HG.anim[seat]) HG.anim[seat] = {};
    HG.anim[seat][cls] = { start: fxNow(), dur: dur };
    seatAnimApply(seat, cls, 0);
    later(dur + 40, function () {
      if (HG.anim[seat] && HG.anim[seat][cls]) {
        delete HG.anim[seat][cls];
        seatAnimRemove(seat, cls);
      }
    });
  }
  function seatAnimReapply() {
    var now = fxNow();
    for (var s in HG.anim) {
      if (!Object.prototype.hasOwnProperty.call(HG.anim, s)) continue;
      var m = HG.anim[s];
      for (var cls in m) {
        if (!Object.prototype.hasOwnProperty.call(m, cls)) continue;
        var e = now - m[cls].start;
        if (e < m[cls].dur) seatAnimApply(s, cls, e);
      }
    }
  }

  /* ---- 카메라 펀치(보드 스케일) ---- */
  function punchBoard(strength) {
    var board = document.getElementById('board');
    if (!board) return;
    addAnim(fxNow(), 380, function (p) {
      var s = 1 + strength * Math.sin(Math.PI * p) * (1 - p * 0.35);
      board.style.transform = p >= 1 ? '' : 'scale(' + s.toFixed(4) + ')';
    }, function () { board.style.transform = ''; });
  }
  function cushionBoard(strength) {
    var board = document.getElementById('board');
    if (!board) return;
    addAnim(fxNow(), 320, function (p) {
      if (p >= 1) { board.style.transform = ''; return; }
      var q = Math.sin(p * Math.PI * 3) * (1 - p);
      var x = q * strength;
      var y = -Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * strength * 0.55;
      board.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    }, function () { board.style.transform = ''; });
  }

  /* ============================================================
     벨 슬랩 — pointerdown 즉시(0ms) 스프라이트 전환 + 몸 숙임 스냅 → 임팩트 → 복귀
     ============================================================ */
  var SLAP_IMPACT = 120, SLAP_DUR = 520, OPP_LEAP_DUR = 460;

  function startSlap(seat, opt) {
    opt = opt || {};
    var refs = HG.refs;
    if (!refs) return null;
    var cur = HG.slap[seat];
    var now = fxNow();
    if (cur && (now - cur.start) < 170) return cur;   /* 같은 동작 중복 방지 */
    var bc = bellCenter();
    if (!bc) return null;
    var isMe = (seat === refs.me);
    var seatEl = refs.seatEls ? refs.seatEls[seat] : null;
    var rec = { start: now, impactAt: now + SLAP_IMPACT, seat: seat, bell: bc };
    HG.slap[seat] = rec;
    var impacted = false;
    if (isMe) seatAnimStart(seat, 'hg-slap');
    else seatAnimStart(seat, 'hg-leap');
    var u = HG.u;
    addAnim(now, SLAP_DUR, function (p) {
      var ms = p * SLAP_DUR;
      if (!impacted && ms >= SLAP_IMPACT) {
        impacted = true;
        var bEl = HG.refs && HG.refs.bellEl;
        if (bEl && bEl.classList) {
          bEl.classList.remove('ringing', 'pressed');
          void bEl.offsetWidth;
          bEl.classList.add('ringing', 'pressed', 'hg-hit');
          later(620, function () { if (bEl.classList) bEl.classList.remove('hg-hit'); });
        }
        punchBoard(isMe ? 0.022 : 0.016);
        if (opt.onImpact) { try { opt.onImpact(); } catch (eI) {} }
      }
    }, function () {
      if (HG.slap[seat] === rec) delete HG.slap[seat];
    });
    return rec;
  }

  /* ---- 늦은 반응: 상대 스프라이트가 머쓱하게 움찔 + 땀방울 (막대기 팔 금지) ---- */
  function lateReact(seat) {
    var refs = HG.refs;
    if (!refs) return;
    var seatEl = refs.seatEls ? refs.seatEls[seat] : null;
    var lay = fxLayer();
    if (!seatEl || !lay) return;
    seatAnimStart(seat, 'hg-latefr');
    var r = oppImgRect(seat);
    if (!r) return;
    var u = HG.u;
    var sweat = fnode('div', 'hg-sweat', '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 2C7 10 4 15 4 20a8 8 0 0 0 16 0c0-5-3-10-8-18z" fill="#8FD3FF" stroke="#3D8FD0" stroke-width="2.4"/><ellipse cx="9" cy="20" rx="2" ry="3" fill="#FFFFFF" opacity=".7"/></svg>');
    sweat.style.left = (r.left + r.width * 0.76).toFixed(1) + 'px';
    sweat.style.top = (r.top + r.height * 0.10).toFixed(1) + 'px';
    sweat.style.width = (32 * u).toFixed(1) + 'px';
    sweat.style.height = (44 * u).toFixed(1) + 'px';
    lay.appendChild(sweat);
    later(1000, function () { if (sweat.parentNode) sweat.parentNode.removeChild(sweat); });
  }

  /* 판정 결과 한 줄(정답/오벨 + 콤보 + 반응속도) — 상단 판정 버스트 sub 와 결과 배지가 같은 문구를 쓴다 */
  function bellResultText(br, players) {
    if (!br) return '';
    var txt = br.ok
      ? ((T.halli.gainPrefix || '') + (br.got || 0) + T.halli.cardUnit + (br.combo >= 2 ? (T.halli.comboMark || ' x') + br.combo : ''))
      : ((T.halli.obellPrefix || '') + (br.paid || 0) + T.halli.cardUnit);
    if (typeof br.reactionMs === 'number') {
      var w = (players && br.seat !== null && br.seat !== undefined) ? players[br.seat] : null;
      var wn = w ? (w.name || '') : '';
      txt += ' · ' + (wn ? wn + ' ' : '') + (br.reactionMs / 1000).toFixed(2) + '초';
    }
    return txt;
  }
  function bellBurstSub(br, ok, info) {
    var got = (info && info.got) || (br && br.got) || 0;
    var paid = (info && info.paid) || (br && br.paid) || 0;
    var combo = (br && br.combo) || (info && info.combo) || 0;
    var txt = ok ? ('+' + got + '장') : ('오벨 -' + paid + '장');
    if (ok && combo >= 2) txt += (T.halli.comboMark || ' x') + combo;
    var rms = (br && typeof br.reactionMs === 'number') ? br.reactionMs : ((info && typeof info.reactionMs === 'number') ? info.reactionMs : null);
    if (rms !== null) {
      var players = HG.refs && HG.refs.players;
      var seat = (br && br.seat !== null && br.seat !== undefined) ? br.seat : null;
      var w = (players && seat !== null) ? players[seat] : null;
      var wn = w ? (w.name || '') : '';
      txt += ' · ' + (wn ? wn + ' ' : '') + (rms / 1000).toFixed(2) + '초';
    }
    return txt;
  }

  /* ---- 판정 임팩트: 정답 = 황금 방사형 충격파 링 + 스파클 / 오답 = 붉은 경고 링 (벨 중심) ---- */
  function playRingFx(seat, ok, info) {
    var bc = bellCenter();
    var lay = fxLayer();
    if (!bc || !lay) return;
    var u = HG.u;
    var bx = bc.x, by = bc.y + bc.h * 0.10;
    var col = ok ? 'gold' : 'bad';
    var wrap = fnode('div', 'hg-impact ' + col);
    /* 플래시 */
    var flash = fnode('div', 'hg-flash ' + col);
    var fs = Math.round(bc.w * 4.2);
    flash.style.width = fs + 'px'; flash.style.height = fs + 'px';
    flash.style.left = (bx - fs / 2).toFixed(1) + 'px';
    flash.style.top = (by - fs / 2).toFixed(1) + 'px';
    wrap.appendChild(flash);
    /* 충격파 링 3겹 — 벨 받침을 감싸는 황금 링 */
    for (var i = 0; i < 3; i++) {
      var ring = fnode('div', 'hg-ring ' + col);
      var rsI = Math.round(bc.w * (ok ? 1.5 : 1.25));
      ring.style.width = rsI + 'px'; ring.style.height = rsI + 'px';
      ring.style.left = (bx - rsI / 2).toFixed(1) + 'px';
      ring.style.top = (by - rsI / 2).toFixed(1) + 'px';
      ring.style.animationDelay = (i * (ok ? 75 : 60)) + 'ms';
      wrap.appendChild(ring);
    }
    /* 방사형 스파클 */
    var nS = ok ? 18 : 8;
    for (var s = 0; s < nS; s++) {
      var ang = (Math.PI * 2 * s / nS) + (s % 2 ? 0.16 : -0.1);
      var d0 = (ok ? 64 : 40) * u + ((s * 37) % 26) * u;
      var d1 = (ok ? 132 : 78) * u + ((s * 53) % 56) * u;
      var sp = fnode('span', 'hg-spark ' + col);
      var sz = ((s % 3 === 0 ? 26 : 18) + (s % 2) * 4) * u;
      sp.style.width = sz.toFixed(1) + 'px'; sp.style.height = sz.toFixed(1) + 'px';
      sp.style.setProperty('--dx0', (Math.cos(ang) * d0).toFixed(1) + 'px');
      sp.style.setProperty('--dy0', (Math.sin(ang) * d0).toFixed(1) + 'px');
      sp.style.setProperty('--dx', (Math.cos(ang) * d1).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang) * d1).toFixed(1) + 'px');
      sp.style.setProperty('--rot', ((s * 47) % 140 - 70) + 'deg');
      sp.style.animationDelay = ((s % 4) * 26) + 'ms';
      sp.style.left = (bx - sz / 2).toFixed(1) + 'px';
      sp.style.top = (by - sz / 2).toFixed(1) + 'px';
      wrap.appendChild(sp);
    }
    /* 판정 버스트 — 상단 비겹침 밴드(상대 머리 위 빈 카페 공간 · HUD 아래 · 말풍선/이름표 위 · 카드슬롯 0)
       v2.8.2 — 화면 px 고정(146px)이 아니라 장면 좌표(756×1344)로 배치해 375×667·390×844·430×932 어디서나
       HUD 와 상대 말풍선 사이의 빈 밴드에만 뜬다. */
    var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 390;
    var badge = fnode('div', 'hg-burst ' + col);
    var scR = (HG.refs && HG.refs.scene && HG.refs.scene.getBoundingClientRect) ? HG.refs.scene.getBoundingClientRect() : null;
    var bscX = vw / 2, bscY = 146;
    if (scR && scR.width > 0 && scR.height > 0) {
      bscX = scR.left + scR.width * (378 / 756);
      bscY = scR.top + scR.height * (164 / 1344);
    }
    badge.style.left = bscX.toFixed(1) + 'px';
    badge.style.top = bscY.toFixed(1) + 'px';
    badge.appendChild(fnode('span', 'hg-burst-main', ok ? '정답!' : '뻔!'));
    badge.appendChild(fnode('span', 'hg-burst-sub', bellBurstSub(info, ok, info)));
    wrap.appendChild(badge);
    lay.appendChild(wrap);
    punchBoard(ok ? 0.024 : 0.018);
    if (!ok) cushionBoard(5);
    later(2300, function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); });

    /* 정답이면 경쟁자 한 명이 늦게 반응(움찔 + 땀) */
    if (ok && !HG.lateSeatBusy) {
      var other = pickLateSeat(seat);
      if (other !== null) {
        HG.lateSeatBusy = true;
        later(210, function () { lateReact(other); });
        later(1700, function () { HG.lateSeatBusy = false; });
      }
    }
  }

  function pickLateSeat(winner) {
    var refs = HG.refs;
    if (!refs || !refs.players) return null;
    var ps = refs.players;
    var best = null, bestBot = false;
    for (var i = 0; i < ps.length; i++) {
      if (i === winner || ps[i].out) continue;
      var isBot = !!(ps[i].bot || ps[i].auto);
      if (best === null || (isBot && !bestBot)) { best = i; bestBot = isBot; }
    }
    return best;
  }

  function ringTrigger(res, seat) {
    var rec = HG.slap[seat];
    var now = fxNow();
    if (!rec || (now - rec.start) > 1300) rec = startSlap(seat, { ok: res.ok });
    if (!rec) return;
    var at = rec.impactAt;
    var delay = Math.max(0, at - fxNow());
    if (rec.__ringScheduled) return;
    rec.__ringScheduled = true;
    if (delay > 6) later(delay, function () { playRingFx(seat, res.ok, res); });
    else playRingFx(seat, res.ok, res);
  }

  /* ============================================================
     카드 공개 모션 — 덱에서 포물선 호 + 3D 원근 플립 → 슬롯에 쿠션 착지 (막대기 팔 없음)
     v2.8.2 — 플립은 이 비행 카드가 딱 한 번만 담당한다.
       · lift(200ms) → [카드 도착 대기 hold] → arc+flip(396ms) → land(64ms) → fade(100ms)
       · 서버 응답이 늦으면 덱 위에서 살짝 떠서 기다렸다가, 카드가 도착하면 이어서 뒤집는다.
       · 슬롯 카드(.halli-top)는 착지 순간까지 veil 로 가려 두었다가, 착지와 동시에 앞면이 그대로 드러난다.
         (슬롯 .flip3d 는 비행을 띄울 수 없을 때만 쓰는 폴백)
     ============================================================ */
  var CARD_DUR = 760;
  var CARD_LIFT = 200, CARD_ARC = 396, CARD_LAND = 64;
  var CARD_HOLD_MAX = 1400;   /* 응답이 끝내 오지 않을 때 비행을 접는 시간 */

  function setCardFace(anim, card) {
    if (!anim || !card || anim.card) return;
    anim.card = card;
    var f = card[0], n = card[1];
    anim.face.className = 'hg-fcard-face hface n' + n + ' f' + f;
    anim.face.innerHTML = faceSvg(f, n) + '<span class="hf-n">' + n + '</span>';
    anim.back.classList.add('has-card');
    if (anim.stage === 'hold' && anim.resume) { try { anim.resume(); } catch (eR) {} }
  }

  function startCardAnim(seat, card) {
    var refs = HG.refs;
    if (!refs) return null;
    if (HG.cardAnim[seat]) { if (card) setCardFace(HG.cardAnim[seat], card); return HG.cardAnim[seat]; }
    var lay = fxLayer();
    if (!lay) return null;
    var slotEl = refs.cardSlots[seat], deckEl = refs.decks[seat];
    var sr = nodeRect(slotEl);
    var dr = nodeRect(deckEl);
    if (!sr || !dr) return null;
    var u = HG.u;
    var pos = posTypeOf(seat);
    var isMe = pos === 'me';
    var L = isMe ? LAY.me.card : (LAY.opps[pos] || LAY.opps.center).card;
    var cardW = L.cw * u * 0.9, cardH = L.ch * u * 0.9;
    var P0 = { x: dr.left + dr.width / 2, y: dr.top + dr.height / 2 };
    var P2 = { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 };
    var slotTilt = L.rz || 0;
    var landSX = sr.width / Math.max(1, cardW), landSY = sr.height / Math.max(1, cardH);
    var dx = P2.x - P0.x, dy = P2.y - P0.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var arcH = Math.min(dist * 0.5, 170 * u) + 26 * u;
    var ctrlX = (P0.x + P2.x) / 2 + (dy / dist) * 12 * u;
    var ctrlY = (P0.y + P2.y) / 2 - arcH;
    var liftX = P0.x + (dx / dist) * 26 * u, liftY = P0.y + (dy / dist) * 26 * u - 40 * u;
    function bez(q) {
      var a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q;
      return { x: a * P0.x + b * ctrlX + c * P2.x, y: a * P0.y + b * ctrlY + c * P2.y };
    }
    /* 그림자 */
    var sh = fnode('div', 'hg-cshadow');
    sh.style.width = (cardW * 1.25).toFixed(1) + 'px';
    sh.style.height = (cardW * 0.44).toFixed(1) + 'px';
    lay.appendChild(sh);
    /* 카드 (3D 뒤집기 + 착지 시 눕기) */
    var cardWrap = fnode('div', 'hg-fcard');
    cardWrap.style.width = cardW.toFixed(1) + 'px';
    cardWrap.style.height = cardH.toFixed(1) + 'px';
    cardWrap.style.perspective = (cardH * 3.4).toFixed(0) + 'px';
    var cardIn = fnode('div', 'hg-fcard-in');
    var back = fnode('div', 'hg-fcard-back', '<span class="hg-fcard-emblem"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="2.6 3.2"/><path d="M20 8.2c-4.8 0-8.2 3.6-8.2 8.4v5c0 1.6-.8 2.8-2 3.8h20.4c-1.2-1-2-2.2-2-3.8v-5c0-4.8-3.4-8.4-8.2-8.4z" fill="currentColor"/><circle cx="20" cy="29.4" r="2.8" fill="currentColor"/></svg></span>');
    var face = fnode('div', 'hg-fcard-face hface');
    cardIn.appendChild(back);
    cardIn.appendChild(face);
    cardWrap.appendChild(cardIn);
    lay.appendChild(cardWrap);
    setVeil(seat, true);
    /* 좌석 스프라이트가 살짝 까딱 */
    seatAnimStart(seat, 'hg-nod');

    var t0 = fxNow();
    var anim = { seat: seat, card: null, back: back, face: face, cardWrap: cardWrap, shadow: sh, t0: t0, done: false, stage: 'lift', landed: false, hold: null, resume: null };
    if (card) setCardFace(anim, card);
    HG.cardAnim[seat] = anim;
    /* 첫 rAF 전 한 프레임이라도 (0,0)에 맨 카드가 번쩍이지 않게: 덱 위 시작 자세를 즉시 심는다 */
    cardWrap.style.opacity = '0';
    cardWrap.style.transform = 'translate3d(' + P0.x.toFixed(1) + 'px,' + P0.y.toFixed(1) + 'px,0) translate(-50%,-50%) rotateZ(' + (slotTilt * 0.4).toFixed(2) + 'deg) scale(0.56,0.56)';
    cardIn.style.transform = 'rotateY(0deg)';
    sh.style.opacity = '0';
    sh.style.transform = 'translate3d(' + P0.x.toFixed(1) + 'px,' + (P0.y + cardH * 0.16).toFixed(1) + 'px,0) translate(-50%,-50%) scale(0.72)';

    function pose(cx, cy, cs, crz, cry, csx, csy, cop, shx, shy, shs, shp) {
      cardWrap.style.opacity = cop > 0.01 ? '1' : '0';
      cardWrap.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) translate(-50%,-50%) rotateZ(' + crz.toFixed(2) + 'deg) scale(' + (cs * csx).toFixed(3) + ',' + (cs * csy).toFixed(3) + ')';
      cardIn.style.transform = 'rotateY(' + cry.toFixed(1) + 'deg)';
      sh.style.opacity = (shp * (cop > 0.01 ? 1 : 0)).toFixed(3);
      sh.style.transform = 'translate3d(' + shx.toFixed(1) + 'px,' + shy.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + shs.toFixed(3) + ')';
    }

    function finish(aborted) {
      if (anim.done) return;
      anim.done = true;
      if (cardWrap.parentNode) cardWrap.parentNode.removeChild(cardWrap);
      if (sh.parentNode) sh.parentNode.removeChild(sh);
      setVeil(seat, false);
      if (HG.cardAnim[seat] === anim) delete HG.cardAnim[seat];
      if (aborted) {
        /* 응답이 오지 않아 비행을 접음 — 낙관 자리표시(.halli-opt)도 거둔다 */
        try { if (NB.ui && NB.ui._optFlip) NB.ui._optFlip = null; } catch (eA) {}
        try { if (NB.rerenderNow) NB.rerenderNow(); } catch (eB) {}
      }
    }

    function beginLift(now) {
      anim.stage = 'lift';
      var deckPressed = false;
      addAnim(now, CARD_LIFT, function (p) {
        var ms = p * CARD_LIFT;
        var cx, cy, cs, cop, shx, shy, shs, shp;
        if (ms < 110) {                       /* 1) 덱에서 카드가 살짝 들리며 시작 */
          var q = eOut(ms / 110);
          cx = P0.x; cy = P0.y - 4 * u * q; cs = 0.56 + 0.06 * q; cop = q;
          shx = P0.x; shy = P0.y + cardH * 0.16; shs = 0.72 + 0.1 * q; shp = 0.55 * q;
          if (!deckPressed) {
            deckPressed = true;
            if (deckEl && deckEl.classList) restartClass(deckEl, 'hg-press', 280);
          }
        } else {                              /* 2) 살짝 들려 오르기 (그림자 확장) */
          var q2 = eOut((ms - 110) / 90);
          cx = lerp(P0.x, liftX, q2); cy = lerp(P0.y, liftY, q2);
          cs = 0.62 + 0.1 * q2; cop = 1;
          shx = P0.x + (cx - P0.x) * 0.5; shy = P0.y + cardH * 0.18;
          shs = 0.82 + 0.7 * q2; shp = 0.75 * (1 - 0.4 * q2);
        }
        pose(cx, cy, cs, slotTilt * 0.4, 0, 1, 1, cop, shx, shy, shs, shp);
      }, function () {
        if (anim.done) return;
        if (anim.card) beginArc(fxNow()); else beginHold(fxNow());
      });
    }

    function beginHold(now) {
      anim.stage = 'hold';
      anim.hold = addAnim(now, CARD_HOLD_MAX, function (p, t) {
        var ms = Math.max(0, t - now);
        var bob = Math.sin(ms / 1000 * Math.PI * 2.4) * 2.4 * u;
        pose(liftX, liftY + bob, 0.72, slotTilt * 0.4, 0, 1, 1, 1, P0.x + (liftX - P0.x) * 0.5, P0.y + cardH * 0.18, 1.35, 0.6);
      }, function () {
        if (!anim.done && !anim.card) finish(true);
      });
      anim.resume = function () {
        if (anim.stage !== 'hold' || anim.done) return;
        if (anim.hold) anim.hold.dead = true;
        beginArc(fxNow());
      };
    }

    function beginArc(now) {
      anim.stage = 'arc';
      addAnim(now, CARD_ARC, function (p) {   /* 3) 포물선 호 + 3D 플립 */
        var q4 = eInOut(p);
        var bp = bez(q4);
        var flipP = eInOut((q4 - 0.10) / 0.72);
        var cs = 0.72 + 0.28 * q4;
        pose(bp.x, bp.y, cs, slotTilt * (0.4 + 0.6 * q4), -180 * flipP, 1, 1, 1, bp.x, bp.y + cardH * 0.30 * cs, 1.55 - 0.7 * q4, 0.62 + 0.28 * q4);
      }, function () { if (!anim.done) beginLand(fxNow()); });
    }

    function beginLand(now) {
      anim.stage = 'land';
      addAnim(now, CARD_LAND, function (p) {  /* 4) 착지 — 눕기 + 쿠션 바운스 + 그림자 수축 */
        var q5 = p;
        var cy = P2.y + (1 - eOut(q5)) * 4 * u;
        var cs = 1.08 - 0.08 * eBack(q5);
        var qe5 = eOut(q5);
        var csx = lerp(1, landSX, qe5), csy = lerp(1, landSY, qe5);
        pose(P2.x, cy, cs, slotTilt, -180, csx, csy, 1 - q5, P2.x, P2.y + sr.height * 0.30, 1.0 - 0.08 * q5, 0.6);
        if (!anim.landed && q5 > 0.42) {
          anim.landed = true;
          setVeil(seat, false);
          var puff = fnode('div', 'hg-puff');
          puff.style.left = P2.x.toFixed(1) + 'px';
          puff.style.top = (P2.y + sr.height * 0.12).toFixed(1) + 'px';
          puff.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
          lay.appendChild(puff);
          later(700, function () { if (puff.parentNode) puff.parentNode.removeChild(puff); });
        }
      }, function () { if (!anim.done) beginFade(fxNow()); });
    }

    function beginFade(now) {
      anim.stage = 'fade';
      var fadeDur = Math.max(1, CARD_DUR - CARD_LIFT - CARD_ARC - CARD_LAND);
      addAnim(now, fadeDur, function (p) {     /* 5) 마무리(잔상 제거) */
        pose(P2.x, P2.y, 1, slotTilt, -180, landSX, landSY, 0, P2.x, P2.y + sr.height * 0.30, 0.92, 0.55 * (1 - p));
      }, function () { finish(false); });
    }

    beginLift(t0);
    return anim;
  }

  /* ---- 라운드/화면 초기화 ---- */
  function resetFx() {
    FX.anims = [];
    FX.running = false;
    try { if (FX.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(FX.raf); } catch (e0) {}
    if (FX.layer && FX.layer.parentNode) { while (FX.layer.firstChild) FX.layer.removeChild(FX.layer.firstChild); }
    if (HG.refs && HG.refs.seatEls) {
      for (var s in HG.refs.seatEls) {
        if (!Object.prototype.hasOwnProperty.call(HG.refs.seatEls, s)) continue;
        var el = HG.refs.seatEls[s];
        if (el && el.classList) el.classList.remove('hg-slap', 'hg-leap', 'hg-latefr', 'hg-nod');
      }
    }
    HG.slap = {}; HG.cardAnim = {}; HG.veil = {}; HG.nod = {}; HG.anim = {}; HG.slotFlip3d = {};
    HG.lastBellKey = ''; HG.lastFlipKey = {}; HG.lastBellFalseKey = ''; HG.lateSeatBusy = false;
    var board = document.getElementById('board');
    if (board) board.style.transform = '';
  }

  /* ============================================================
     fx() — 서버 이벤트를 ui 상태에 기록 (렌더 후 afterRender 에서 애니메이션 트리거)
     ============================================================ */
  function halliFx(f, st) {
    var ui = NB.ui;
    if (!ui) return;
    var key = 'r' + ((st && st.round) || 1);
    if (f.k === 'flip') {
      if (f.seat !== undefined && f.seat !== null) {
        ui._optFlip = null;
        ui._flips = ui._flips || {};
        ui._flips[f.seat] = { card: f.card, n: f.n, at: f.reveal_at_ms || 0 };
        ui._flipQ = ui._flipQ || {};
        ui._flipQ[f.seat] = { card: f.card || null, n: f.n || 0, at: f.reveal_at_ms || 0 };
      }
      return;
    }
    if (f.k === 'out') {
      NB.toy.say(ui, f.seat, key, T.common.out, 'fold');
      return;
    }
    if (f.k === 'bell_false') {
      ui._bellFalse = { seat: f.seat, at: Date.now(), n: f.n, earlyMs: f.early_ms || 0 };
      NB.toy.say(ui, f.seat, key, T.halli.falseStart || '부정 출발!', 'fold');
      return;
    }
    if (f.k !== 'bell') return;
    ui._bellResult = {
      ok: !!f.ok,
      seat: f.seat,
      got: f.got || 0,
      paid: f.paid || 0,
      combo: f.combo || 0,
      fruitNames: f.fruit_names || [],
      takenFrom: f.taken_from || [],
      paidTo: f.paid_to || [],
      reactionMs: (typeof f.reactionMs === 'number') ? f.reactionMs : null,
      at: Date.now(),
      n: f.n,
    };
    ui._fly = {
      kind: f.ok ? 'hit' : 'obell',
      seat: f.seat,
      from: f.ok ? (f.taken_from || []) : [f.seat],
      to: f.ok ? [f.seat] : (f.paid_to || []),
      at: Date.now(),
      n: f.n,
      rendered: false,
    };
    NB.toy.say(ui, f.seat, key,
      f.ok ? ('+' + (f.got || 0) + T.halli.cardUnit) : ('오벨 -' + (f.paid || 0) + T.halli.cardUnit),
      f.ok ? 'bell' : 'fold');
  }

  /* ============================================================
     렌더 후처리 — 카메라 피트 · 애니메이션 트리거
     ============================================================ */
  function fitCam(refs) {
    if (!refs || !refs.stage) return;
    var r = nodeRect(refs.stage);
    var W = (r && r.width) || window.innerWidth || 390;
    var H = (r && r.height) || window.innerHeight || 844;
    var scale = Math.max(W / REF_W, H / REF_H);
    var sc = refs.scene;
    sc.style.width = (REF_W * scale).toFixed(2) + 'px';
    sc.style.height = (REF_H * scale).toFixed(2) + 'px';
    sc.style.setProperty('--u', scale.toFixed(4));
    HG.u = scale;
    var lay = FX.layer || (document.getElementById ? document.getElementById('hg-fxlayer') : null);
    if (lay) lay.style.setProperty('--u', scale.toFixed(4));
  }

  function afterRender(view, ctx, refs) {
    HG.refs = refs;
    fitCam(refs);
    preload();
    var ui = ctx.ui || {};
    var rkey = (NB.code || '') + ':' + (view.round || 1) + ':' + (view.phase || '');
    if (rkey !== HG.roundKey) {
      var prevRound = HG.roundKey.split(':')[1];
      if (prevRound !== String(view.round || 1)) resetFx();
      HG.roundKey = rkey;
    }
    /* 활성 애니메이션 상태를 새 DOM 에 다시 반영 */
    seatAnimReapply();
    for (var s2 in HG.veil) if (Object.prototype.hasOwnProperty.call(HG.veil, s2)) applyVeil(s2);

    /* 1) 벨 판정 결과 → 슬랩 + 충격파 */
    var bellRes = ui._bellResult;
    if (bellRes && view.phase === 'playing') {
      var bkey = (bellRes.at || 0) + '|' + bellRes.seat + '|' + (bellRes.ok ? 1 : 0) + '|' + (bellRes.got || 0) + '|' + (bellRes.paid || 0) + '|' + (bellRes.n || 0);
      if (bkey !== HG.lastBellKey) {
        HG.lastBellKey = bkey;
        ringTrigger(bellRes, bellRes.seat);
      }
    }
    /* 2) 카드 뒤집기 → 카드 공개 모션 (v2.8.2 — 플립은 이 비행 카드 한 번만. 슬롯 .flip3d 폴백이 이미 처리한 좌석은 건넌다) */
    var flipAnimOn = !(view.flipAnim === 'off' || (view.settings && view.settings.flipAnim === 'off'));
    if (ui._flipQ) {
      for (var seatK in ui._flipQ) {
        if (!Object.prototype.hasOwnProperty.call(ui._flipQ, seatK)) continue;
        var q = ui._flipQ[seatK];
        var fkey = String(q.n || 0) + '|' + (q.card ? q.card.join('') : '') + '|' + (q.at || 0);
        if (HG.lastFlipKey[seatK] !== fkey) {
          HG.lastFlipKey[seatK] = fkey;
          if (!flipAnimOn) continue;
          if (HG.slotFlip3d && HG.slotFlip3d[seatK]) continue;
          startCardAnim(Number(seatK), q.card);
        }
      }
      ui._flipQ = {};
    }
    /* 3) 부정 출발 → 벨 살짝 흔들림 + 슬랩 */
    var bf = ui._bellFalse;
    if (bf && view.phase === 'playing') {
      var fk = (bf.at || 0) + '|' + (bf.n || 0);
      if (fk !== HG.lastBellFalseKey) {
        HG.lastBellFalseKey = fk;
        var rec = HG.slap[bf.seat];
        if (!rec || (fxNow() - rec.start) > 900) startSlap(bf.seat, { ok: false });
        var bEl = refs.bellEl;
        if (bEl && bEl.classList) restartClass(bEl, 'hg-shake', 520);
      }
    }
  }

  /* ============================================================
     규칙 모달
     ============================================================ */
  function openRules() {
    if (!NB.openModal) return;
    NB.openModal(function (card, close) {
      var meta = NB.gameMeta ? NB.gameMeta('halli') : null;
      if (NB.modalHead) NB.modalHead(card, '할리갈리 규칙', close, NB.svgIcon ? '' : '', '#E0695A');
      else {
        var h = NB.el('div', 'modal-title', '할리갈리 규칙'); card.appendChild(h);
        var x = NB.el('button', 'modal-close', '✕'); x.type = 'button'; x.onclick = close; card.appendChild(x);
      }
      var ul = NB.el('ul', 'hg-rules');
      var rules = (meta && meta.rules) || [];
      for (var i = 0; i < rules.length; i++) ul.appendChild(NB.el('li', '', rules[i]));
      card.appendChild(ul);
      var b = NB.el('button', 'btn primary big hg-rules-close', '알겠어!');
      b.type = 'button';
      b.onclick = close;
      card.appendChild(b);
    });
  }

  /* ============================================================
     GAMES.halli
     ============================================================ */
  GAMES.halli = {
    usesToyTable: true,
    faceSvg: faceSvg,
    _fx: halliFx,

    init: function (ui) {
      ui._x = 0;
      ui._bellResult = null;
      ui._bellFalse = null;
      ui._flips = {};
      ui._flipQ = {};
      ui._prevTop = {};
      ui._prevDeck = {};
      ui._deckFx = {};
      ui._optFlip = null;
      ui._fly = null;
      ui._ringAt = 0;
      ui._ttActs = {};
      ui._gateUntil = 0;
      HG.roundKey = '';
      resetFx();
    },

    stripExtra: function (st, p) {
      if (p.out) return '탈락';
      return (p.deck + p.pile) + '장';
    },

    fx: function (f, st) {
      try { halliFx(f, st); } catch (e0) {}
    },

    /* v2.8.2 — 이모티콘 말풍선 자리: 각 캐릭터 머리 위 빈 카페 공간(상대) · 내 카드 슬롯 왼쪽 빈 원탁(나).
       어떤 경우에도 카드 슬롯·벨·덱을 가리지 않는 지점을 장면 좌표로 돌려준다(px). */
    emoteAnchor: function (seat) {
      var refs = HG.refs;
      if (!refs || !refs.scene || !refs.scene.getBoundingClientRect) return null;
      var sr = refs.scene.getBoundingClientRect();
      if (!sr || !sr.width) return null;
      var u = HG.u || (sr.width / REF_W);
      var isMe = (refs.me !== null && refs.me !== undefined && Number(seat) === Number(refs.me));
      var px, py;
      if (isMe) { px = 378; py = 1130; }
      else {
        var pos = refs.posOf[seat] || 'center';
        if (pos === 'left') { px = 146; py = 332; }
        else if (pos === 'right') { px = 614; py = 332; }
        else { px = 382; py = 228; }
      }
      return { x: sr.left + px * u, y: sr.top + py * u };
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      /* v1.9.9 — 틱 동시 공개 게이트 */
      var gateNow = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      var flipAnimOn = !(view.flipAnim === 'off' || (view.settings && view.settings.flipAnim === 'off'));
      var pend = (view.phase === 'playing' && view.pending) ? view.pending : null;
      var gateOpen = !pend || gateNow >= pend.revealAtMs;
      var gateSeat = (pend && !gateOpen) ? pend.seat : -1;
      var players = view.players || [];
      var gateFives = view.fives || {};
      if (pend && gateOpen && pend.card) {
        players = players.map(function (pp, i) {
          if (i !== pend.seat) return pp;
          var cp = {};
          for (var k in pp) if (Object.prototype.hasOwnProperty.call(pp, k)) cp[k] = pp[k];
          cp.top = pend.card; cp.pile = (pp.pile || 0) + 1; cp.pending = false;
          return cp;
        });
        gateFives = localFives(players);
      }
      if (pend && !gateOpen) scheduleGate(pend.revealAtMs, ui, ctx);
      var myTurn = view.turn === me && view.phase === 'playing';
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);

      var wrap = el('div', 'halli-wrap tt-root tt-halli');
      board.appendChild(wrap);

      var bellRes = ui._bellResult;
      var resFresh = bellRes && (Date.now() - bellRes.at) < 3200;
      var flips = ui._flips || {};
      var prevTop = ui._prevTop || (ui._prevTop = {});
      var prevDeck = ui._prevDeck || (ui._prevDeck = {});
      var deckFxMap = ui._deckFx || (ui._deckFx = {});
      var optFlip = ui._optFlip && (Date.now() - ui._optFlip.at) < 1600 ? ui._optFlip : null;
      if (optFlip && ui._optFlip.rev !== undefined && ui._optFlip.rev !== view.tableRev) optFlip = null;

      /* v2.8.2 — 카드 뒤집기 단일화: 비행 카드(hg-fcard)가 이미 이번 플립을 맡고 있으면 슬롯 카드에
         .flip3d 를 다시 붙이지 않는다(올라갔다 내려갔다 두 번 뒤집히는 오류 제거).
         비행을 띄울 수 없는 경우에만 슬롯 .flip3d 가 폴백으로 동작한다. */
      var slotFlip3d = {};
      function flipQKey(q) { return String(q.n || 0) + '|' + (q.card ? q.card.join('') : '') + '|' + (q.at || 0); }
      function flightCovers(seat) {
        if (!flipAnimOn) return false;
        if (HG.cardAnim && HG.cardAnim[seat]) return true;
        var q = ui._flipQ && ui._flipQ[seat];
        if (q && HG.lastFlipKey[seat] !== flipQKey(q)) return true;
        return false;
      }

      function deckFxOf(seat, count) {
        var prev = prevDeck['d' + seat];
        if (prev !== undefined && prev !== count) deckFxMap[seat] = { delta: count - prev, at: Date.now() };
        prevDeck['d' + seat] = count;
        var f = deckFxMap[seat];
        if (f && (Date.now() - f.at) < 900) return f;
        return null;
      }
      function decorateCount(seatEl, seat, count, out, combo) {
        if (out) return;
        var sub = seatEl.querySelector ? seatEl.querySelector('.tt-psub') : null;
        if (!sub) return;
        var f = deckFxOf(seat, count);
        sub.textContent = '';
        var wrapCnt = el('span', 'halli-psubw');
        wrapCnt.appendChild(el('span', 'halli-cnt' + (f ? ' halli-cnt-pop' : ''), count + T.halli.cardUnit));
        if (f) wrapCnt.appendChild(el('span', 'halli-delta ' + (f.delta > 0 ? 'up' : 'down'), (f.delta > 0 ? '+' : '') + f.delta));
        if (combo >= 2) wrapCnt.appendChild(el('span', 'halli-combo', T.halli.comboMark + combo));
        sub.appendChild(wrapCnt);
      }

      /* ---- 1인칭 카메라 스테이지: .tt-scene 이 배경 이미지와 1:1 로 맞춰진 카메라 박스 ---- */
      var stg = NB.toy.stage(el, n, 'halli-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);
      if (stg.table && stg.table.style) stg.table.style.display = 'none';

      var bg = el('img', 'hg-bg');
      bg.src = IMG.bg; bg.alt = ''; bg.draggable = false;
      bg.setAttribute('aria-hidden', 'true');
      scene.appendChild(bg);
      scene.appendChild(el('div', 'hg-vignette'));

      /* ---- 상대 좌석 ---- */
      var seatEls = {};
      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posList = NB.toy.seatPositions(opps.length);
      var posOf = {};
      if (me !== null && me !== undefined) posOf[me] = 'me';
      opps.forEach(function (seat, k) { posOf[seat] = posList[k] || 'center'; });

      var oppsRow = el('div', 'halli-opps');
      var tableLayer = el('div', 'hg-table');
      var refs = { cardSlots: {}, cardTops: {}, decks: {}, cardTilt: {}, seatEls: {}, posOf: posOf, players: players, me: me };
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var pos = posList[k] || 'center';
        var L = LAY.opps[pos] || LAY.opps.center;
        var seatBell = resFresh && bellRes.seat === seat;
        var pendBub = NB.toy.actOf(ui, seat, roundKey);
        var thinking = p.isTurn && view.phase === 'playing' && !p.out && (p.bot || p.auto) ? 'think' : null;
        var myDeckFx = deckFxOf(seat, p.deck);
        /* 좌석 껍데기(팔레트·이름표·말풍선 훅 유지) */
        var tp = (NB.toy && NB.toy.toyOf) ? NB.toy.toyOf(seat) : null;
        var seatEl = el('div', 'tt-seat tt-opp tt-pos-' + pos +
          (p.isTurn && view.phase === 'playing' ? ' turn' : '') + (p.out ? ' folded out' : '') +
          (seatBell ? (bellRes.ok ? ' bell-ok' : ' bell-bad') : ''));
        seatEl.setAttribute('data-seat', String(seat));
        if (tp) {
          seatEl.style.setProperty('--pc', tp.main);
          seatEl.style.setProperty('--pcd', tp.dark);
          seatEl.style.setProperty('--pcl', tp.light);
          seatEl.style.setProperty('--ptdot', tp.dot || tp.main);
        }
        seatEl.style.setProperty('--sx', L.spr[0]); seatEl.style.setProperty('--sy', L.spr[1]);
        seatEl.style.setProperty('--sw', L.spr[2]); seatEl.style.setProperty('--sh', L.spr[3]);
        var tint = seatTint(seat);
        if (tint) seatEl.style.setProperty('--tint', tint);
        /* 이름표 자리(머리 위) · v2.8.2 말풍선/생각 자리:
           이름표 위 빈 카페 공간에 딱 붙되 이름표·카드 슬롯·벨·판정 버스트와 겹치지 않는 밴드.
           · center(토끼)  : 이름표 322 → 말풍선 258 (좌우 146/614 은 화면 밖으로 잘리지 않게 안쪽으로) */
        var plY = pos === 'center' ? 322 : 420;
        var plX = pos === 'center' ? 382 : (pos === 'left' ? 132 : 628);
        var bubX = pos === 'center' ? 382 : (pos === 'left' ? 146 : 614);
        var bubY = pos === 'center' ? 258 : 358;
        seatEl.style.setProperty('--plx', plX);
        seatEl.style.setProperty('--ply', plY);
        seatEl.style.setProperty('--blx', bubX);
        seatEl.style.setProperty('--bly', bubY);
        seatEl.style.setProperty('--tkx', bubX);
        seatEl.style.setProperty('--tky', bubY);
        seatEl.style.setProperty('--gx', (L.card.cx));
        seatEl.style.setProperty('--gy', (L.card.cy - 64));
        /* 호환용 SVG 버스트(숨김) + 3D 스프라이트 */
        var fig = el('div', 'tt-figure');
        var bust = el('div', 'tt-bust');
        var ava = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
        if (ava && NB.avatar.svg) bust.innerHTML = NB.avatar.svg(ava, { uid: 'hl' + seat, cls: 'av-bust' });
        else if (NB.toy && NB.toy.toySvg) bust.innerHTML = NB.toy.toySvg('hl' + seat, tp || { main: '#F6DE8E', dark: '#D2AD47', light: '#FDF3CF', ear: 'round' });
        fig.appendChild(bust);
        var spr = el('img', 'hg-oppimg');
        spr.src = IMG[L.img]; spr.alt = ''; spr.draggable = false;
        spr.setAttribute('aria-hidden', 'true');
        fig.appendChild(spr);
        seatEl.appendChild(fig);
        seatEl.appendChild(NB.toy.plate(el, p, seat, { sub: p.out ? T.common.out : (p.deck + T.halli.cardUnit) }));
        if (pendBub) seatEl.appendChild(NB.toy.bubbleFor(el, pendBub, 'hlb' + seat));
        if (thinking) seatEl.appendChild(NB.toy.thinking(el, thinking));
        decorateCount(seatEl, seat, p.deck, p.out, p.combo || 0);
        if (seatBell && bellRes.ok) {
          var gain = el('div', 'halli-gain');
          for (var gg = 0; gg < 3; gg++) gain.appendChild(el('i', 'hg-card'));
          gain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
          seatEl.appendChild(gain);
        }
        if (seatBell && !bellRes.ok) seatEl.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
        seatEls[seat] = seatEl;
        oppsRow.appendChild(seatEl);

        /* 상대 미니 덱(빨간 카드 뒤) — 오픈 카드 슬롯 옆에 납작하게 */
        var odeck = el('div', 'halli-odeck hg-pos-' + pos);
        odeck.appendChild(bellBackMark());
        tableLayer.appendChild(odeck);
        refs.decks[seat] = odeck;
        if (!p.out) {
          var cnt = el('span', 'halli-deckcnt opp hg-pos-' + pos + (myDeckFx ? ' pop' : ''), String(p.deck));
          tableLayer.appendChild(cnt);
        }

        /* 상대 앞 공개 과일 카드 슬롯 */
        var cardWrap = el('div', 'halli-ocard hg-pos-' + pos);
        var curSig = p.top ? (p.top[0] + p.top[1] + ':' + p.pile) : '';
        var freshFlip = flipAnimOn && (!!(flips[seat]) || (!!curSig && !!prevTop['s' + seat] && prevTop['s' + seat] !== curSig));
        var oppFlip3d = freshFlip && !flightCovers(seat);
        if (oppFlip3d) slotFlip3d[seat] = true;
        if (gateSeat === seat) {
          var pendTop = el('div', 'halli-top pending-flip');
          pendTop.appendChild(bellBackMark());
          cardWrap.appendChild(pendTop);
        } else if (p.top) {
          var tilt = ((p.pile * 7 + seat * 3) % 7) - 3;
          var top = el('div', 'halli-top' + (p.pile >= 2 ? ' pile-' + (p.pile >= 6 ? 2 : 1) : '') + (oppFlip3d ? ' flip3d' : ''));
          top.style.setProperty('--tilt', tilt + 'deg');
          top.appendChild(faceEl(p.top));
          cardWrap.appendChild(top);
          refs.cardTops[seat] = top;
        } else {
          var emp = el('div', 'halli-top empty-top', p.out ? T.common.out : '');
          cardWrap.appendChild(emp);
          refs.cardTops[seat] = emp;
        }
        prevTop['s' + seat] = curSig;
        tableLayer.appendChild(cardWrap);
        refs.cardSlots[seat] = cardWrap;
        refs.cardTilt[seat] = L.card.rz;
      });
      scene.appendChild(oppsRow);

      /* ---- 원탁 위 레이어(상대 카드·덱) ---- */
      scene.appendChild(tableLayer);

      /* ---- 정중앙: 3D 벨 스프라이트 ---- */
      var hasFive = gateFives && Object.keys(gateFives).length > 0;
      var bellWrap = el('div', 'halli-bellwrap');
      var fsRes = ui._bellFalse && (Date.now() - ui._bellFalse.at) < 1600 ? ui._bellFalse : null;
      var bell = el('button', 'bell-btn' + (hasFive && view.phase === 'playing' && gateSeat < 0 ? ' hot' : '') +
        (resFresh && bellRes.ok ? ' ringing' : '') + (resFresh && !bellRes.ok ? ' bell-bad' : '') + (fsRes ? ' bell-bad' : ''), null);
      bell.type = 'button';
      bell.setAttribute('aria-label', T.halli.bellAria);
      var bellImg = el('img', 'hg-bell-img');
      bellImg.src = IMG.bell; bellImg.alt = ''; bellImg.draggable = false;
      bellImg.setAttribute('aria-hidden', 'true');
      bell.appendChild(bellImg);
      NB.press(bell, function () {
        if (view.phase !== 'playing') return;
        if (me !== null && me !== undefined && players[me] && players[me].out) return;
        if (pend && !gateOpen) return;
        if (ui._ringAt && (Date.now() - ui._ringAt) < 160) return;
        ui._ringAt = Date.now();
        /* Optimistic: pointerdown 즉시(0ms) 곰 슬랩 스프라이트 + 벨 눌림 + 서버 요청 병렬 전송 */
        bell.classList.remove('ringing');
        void bell.offsetWidth;
        bell.classList.add('ringing', 'pressed');
        try { ctx.sfx('bell'); } catch (e0) {}
        startSlap(me, { ok: null });
        ctx.send({ type: 'ring', expected_rev: view.tableRev, round: view.round, reveal_ms: pend ? pend.revealAtMs : 0 });
      });
      bellWrap.appendChild(bell);
      /* 턴 타이머: 중앙 벨 바로 아래 (room.js tickTimer 가 매 120ms 갱신) — bell 바로 다음 자식 유지 */
      if (view.phase === 'playing') {
        var clock = el('span', 'halli-clock', '⏳ –');
        clock.id = 'halli-clock';
        if (view.deadline) {
          clock.textContent = '⏳ ' + Math.max(0, Math.ceil(view.deadline - NB.estServerNow())) + 's';
        }
        bellWrap.appendChild(clock);
      }
      /* v2.8.1 — 스포일러 '지금!' 배지 없음: 과일 5개가 돼도 벨 위에 텍스트 힌트를 띄우지 않는다 (본인이 보고 먼저 치는 게임) */
      if (fsRes) bellWrap.appendChild(el('span', 'bell-hint bad halli-fs', T.halli.falseStart || '부정 출발!'));
      scene.appendChild(bellWrap);

      /* ---- 결과 배지: 상단 토스트 (얼굴·벨·곰팔과 절대 겹치지 않음) ---- */
      if (resFresh) {
        /* v2.8.2 — 결과 표시는 상단 판정 버스트(.hg-burst)가 맡고, 이 배지는 같은 문구를 DOM에만 남긴다
           (화면 낭독/테스트용 sr — 예전처럼 토스트가 버스트와 겹쳐 두 번 뜨지 않는다) */
        var rline = el('div', 'bell-result sr ' + (bellRes.ok ? 'ok' : 'bad'));
        var rtext = bellResultText(bellRes, players);
        rline.appendChild(el('span', 'br-main', rtext));
        wrap.appendChild(rline);
      }
      var turnP = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      if (view.phase === 'playing' && turnP && view.turn !== me) {
        var thinkEl = NB.toy.thinking(el, (turnP.bot || turnP.auto) ? 'think' : 'wait');
        thinkEl.classList.add('hg-thinkbar');
        wrap.appendChild(thinkEl);
      }

      /* ---- 내 자리(하단 중앙, 3D 곰 뒷모습) ---- */
      var meP = me !== null && me !== undefined ? players[me] : null;
      function doFlip() {
        if (view.phase !== 'playing' || view.turn !== me) return;
        if (!meP || meP.out || meP.deck <= 0) return;
        if (pend && !gateOpen) return;
        if (ui._optFlip && (Date.now() - ui._optFlip.at) < 1500) return;
        ui._optFlip = { at: Date.now(), rev: view.tableRev };
        try { ctx.sfx('flip'); } catch (e0) {}
        /* pointerdown 즉시: 카드가 덱에서 떠올라 슬롯으로 (서버 응답 전 낙관적) — 연출 끄기면 바로 표시 */
        if (flipAnimOn) { try { startCardAnim(me, null); } catch (eC) {} }
        ctx.send({ type: 'flip' });
        if (ctx.rerender) ctx.rerender();
      }
      if (meP) {
        var canPlay = myTurn && !meP.out && meP.deck > 0;
        var myBub = NB.toy.actOf(ui, me, roundKey);
        var meSeat = el('div', 'tt-seat tt-me halli-me' + (meP.isTurn ? ' turn' : '') + (meP.out ? ' out' : ''));
        var meTint = seatTint(me);
        if (meTint) meSeat.style.setProperty('--me-tint', meTint);
        meSeat.style.setProperty('--gx', 378);
        meSeat.style.setProperty('--gy', 766);
        if (myBub) meSeat.appendChild(NB.toy.bubbleFor(el, myBub, 'hlbm'));
        /* 내 3D 곰 피규어 — idle / slap 스프라이트 교차 */
        var meFig = el('div', 'hg-mefig');
        var meIdle = el('img', 'hg-me-img hg-me-idle');
        meIdle.src = IMG.meIdle; meIdle.alt = ''; meIdle.draggable = false; meIdle.setAttribute('aria-hidden', 'true');
        var meSlap = el('img', 'hg-me-img hg-me-slap');
        meSlap.src = IMG.meSlap; meSlap.alt = ''; meSlap.draggable = false; meSlap.setAttribute('aria-hidden', 'true');
        meFig.appendChild(meIdle);
        meFig.appendChild(meSlap);
        meSeat.appendChild(meFig);

        var meRow = el('div', 'halli-me-row');
        var deckLayers = meP.deck >= 10 ? 3 : (meP.deck >= 4 ? 2 : (meP.deck >= 2 ? 1 : 0));
        var deckBtn = el(canPlay ? 'button' : 'div', 'halli-deck' + (meP.deck <= 0 ? ' empty-deck' : '') +
          (deckLayers ? ' stack-' + deckLayers : '') + (canPlay ? ' playable' : ''));
        if (canPlay) {
          deckBtn.type = 'button';
          deckBtn.setAttribute('aria-label', T.halli.flipAria);
          NB.press(deckBtn, doFlip);
        }
        if (meP.deck > 0) {
          var back = el('div', 'halli-card-back');
          back.appendChild(bellBackMark());
          deckBtn.appendChild(back);
          var meDeckFx = deckFxOf(me, meP.deck);
          deckBtn.appendChild(el('span', 'halli-deckcnt' + (meDeckFx ? ' pop' : ''), String(meP.deck)));
        } else {
          deckFxOf(me, 0);
          deckBtn.appendChild(el('span', 'hcd-empty', '0'));
        }
        meRow.appendChild(deckBtn);
        meRow.appendChild(el('div', 'halli-flip-arrow' + (canPlay ? ' active' : ''), '›'));
        var mySlot = el('div', 'halli-pile-slot halli-my-top');
        var mySig = meP.top ? (meP.top[0] + meP.top[1] + ':' + meP.pile) : '';
        var myFresh = flipAnimOn && (!!(flips[me]) || (!!mySig && !!prevTop.me && prevTop.me !== mySig));
        var myFlip3d = myFresh && !flightCovers(me);
        if (myFlip3d) slotFlip3d[me] = true;
        if (gateSeat === me) {
          var myPendTop = el('div', 'halli-top pending-flip');
          myPendTop.appendChild(bellBackMark());
          mySlot.appendChild(myPendTop);
          refs.cardTops[me] = myPendTop;
        } else if (optFlip) {
          var optCard = el('div', 'halli-top ' + (flipAnimOn && !flightCovers(me) ? 'flip3d ' : 'pending-flip ') + 'halli-opt');
          optCard.appendChild(bellBackMark());
          mySlot.appendChild(optCard);
          refs.cardTops[me] = optCard;
        } else if (meP.top) {
          var myTilt = ((meP.pile * 7) % 7) - 3;
          var myTop = el('div', 'halli-top' + (meP.pile >= 2 ? ' pile-' + (meP.pile >= 6 ? 2 : 1) : '') + (myFlip3d ? ' flip3d' : ''));
          myTop.style.setProperty('--tilt', myTilt + 'deg');
          myTop.appendChild(faceEl(meP.top));
          mySlot.appendChild(myTop);
          refs.cardTops[me] = myTop;
        } else {
          var myEmp = el('div', 'halli-top empty-top', meP.out ? T.common.out : '');
          mySlot.appendChild(myEmp);
          refs.cardTops[me] = myEmp;
        }
        prevTop.me = mySig;
        meRow.appendChild(mySlot);
        meSeat.appendChild(meRow);
        refs.decks[me] = deckBtn;
        refs.cardSlots[me] = mySlot;
        refs.cardTilt[me] = LAY.me.card.rz;
        /* 내 이름표 — 하단 내 덱 근처 */
        meSeat.appendChild(NB.toy.plate(el, meP, me, { isMe: true, sub: meP.deck + '장' }));
        decorateCount(meSeat, me, meP.deck, meP.out, meP.combo || 0);
        if (resFresh && bellRes && bellRes.seat === me) {
          if (bellRes.ok) {
            var mgain = el('div', 'halli-gain');
            for (var mg = 0; mg < 3; mg++) mgain.appendChild(el('i', 'hg-card'));
            mgain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
            meSeat.appendChild(mgain);
          } else {
            meSeat.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
          }
        }
        seatEls[me] = meSeat;
        scene.appendChild(meSeat);

        /* 의자 등받이 앞면 컷아웃 — 내 곰 몸통 앞을 가린다 */
        var chairFg = el('img', 'hg-chairfg');
        chairFg.src = IMG.chair; chairFg.alt = ''; chairFg.draggable = false;
        chairFg.setAttribute('aria-hidden', 'true');
        scene.appendChild(chairFg);
      }
      if (ui._flips && gateSeat < 0) ui._flips = {};
      refs.seatEls = seatEls;
      refs.scene = scene;
      refs.stage = stg.stage;
      refs.wrap = wrap;
      refs.bellEl = bell;
      refs.clock = view.phase === 'playing' ? document.getElementById('halli-clock') : null;

      /* ---- 상단 미니 HUD: 뒤로가기 · 코인 · 규칙 ---- */
      var top = el('div', 'hg-top');
      var backBtn = el('button', 'hg-rbtn hg-back');
      backBtn.type = 'button';
      backBtn.setAttribute('aria-label', '나가기');
      backBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4.5 L7.5 12 L15 19.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      NB.press(backBtn, function () {
        if (NB.confirmLeave) NB.confirmLeave();
        else { var gb = document.getElementById('btn-game-back'); if (gb) gb.click(); }
      });
      top.appendChild(backBtn);
      var coins = (NB.profile && NB.profile.coins) || 0;
      var coinPill = el('div', 'hg-coin');
      coinPill.innerHTML = '<i class="hg-coin-ico" aria-hidden="true"></i><b>' + String(coins).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '</b>';
      top.appendChild(coinPill);
      var gearBtn = el('button', 'hg-rbtn hg-gear');
      gearBtn.type = 'button';
      gearBtn.setAttribute('aria-label', '할리갈리 규칙');
      gearBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zm8.2 3.8c0 .5 0 1-.1 1.5l2 1.4-1.9 3.3-2.3-.9c-.8.6-1.6 1.1-2.5 1.4L15 20.6H9l-.4-2.3c-.9-.3-1.7-.8-2.5-1.4l-2.3.9-1.9-3.3 2-1.4a9 9 0 0 1 0-3l-2-1.4 1.9-3.3 2.3.9c.8-.6 1.6-1.1 2.5-1.4L9 3.2h6l.4 2.3c.9.3 1.7.8 2.5 1.4l2.3-.9 1.9 3.3-2 1.4c.1.4.1.9.1 1.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
      NB.press(gearBtn, openRules);
      top.appendChild(gearBtn);
      wrap.appendChild(top);

      /* ---- 내 차례 안내 칩 ---- */
      if (view.phase === 'playing') {
        var chip = el('div', 'hg-turn' + (myTurn ? ' mine' : ''));
        if (myTurn) chip.appendChild(el('span', 'hg-turn-txt', '내 차례! 덱을 탭!'));
        else if (turnP) chip.appendChild(el('span', 'hg-turn-txt', '상대 차례 · ' + (turnP.name || '')));
        if (chip.firstChild) wrap.appendChild(chip);
      }

      /* ---- 정벨/오벨 카드 비행 연출 (카드가 승자 자리로 곡선으로 날아간다) ---- */
      if (ui._fly && !ui._fly.rendered && (Date.now() - ui._fly.at) < 1400) {
        var fly = ui._fly;
        fly.rendered = true;
        var layer = el('div', 'halli-fly-layer halli-fly-' + fly.kind + (fly.kind === 'hit' ? ' halli-fly-zung' : ' halli-fly-obell'));
        function flyOffset(seat) {
          var node = seatEls[seat];
          if (node && node.getBoundingClientRect && scene.getBoundingClientRect) {
            var nr = node.getBoundingClientRect(), sr2 = scene.getBoundingClientRect();
            var spr = node.querySelector ? node.querySelector('.hg-oppimg') : null;
            var gr = spr ? spr.getBoundingClientRect() : nr;
            if (gr && sr2 && gr.width && sr2.width) {
              return { x: (gr.left + gr.width / 2) - (sr2.left + sr2.width / 2),
                       y: (gr.top + gr.height * 0.55) - (sr2.top + sr2.height / 2) };
            }
          }
          return seatOffset(posOf[seat] || 'center');
        }
        var fi = 0;
        fly.from.forEach(function (fs) {
          var fpos = flyOffset(fs);
          fly.to.forEach(function (ts) {
            var tpos = flyOffset(ts);
            var count = NB.clamp(fly.kind === 'hit' ? fly.from.length + 1 : 2, 1, 3);
            for (var c = 0; c < count; c++) {
              var cardEl = el('i', 'halli-fly-card');
              cardEl.style.setProperty('--sx', fpos.x + 'px');
              cardEl.style.setProperty('--sy', fpos.y + 'px');
              cardEl.style.setProperty('--dx', (tpos.x - fpos.x) + 'px');
              cardEl.style.setProperty('--dy', (tpos.y - fpos.y) + 'px');
              cardEl.style.setProperty('--rot', ((fi * 17) % 24 - 12) + 'deg');
              cardEl.style.setProperty('--d', (fi * 0.05) + 's');
              cardEl.style.setProperty('--arc', (34 + (fi % 3) * 12) + 'px');
              layer.appendChild(cardEl);
              fi++;
            }
          });
        });
        if (fi > 0) scene.appendChild(layer);
      }

      /* ---- 하단 조작 바: 카드 뒤집기 (벨 버튼은 없다 — 중앙 벨 하나뿐) ---- */
      if (view.phase === 'playing') {
        var row = el('div', 'halli-ctrl');
        var flip = NB.btn.make(T.halli.flip, 'btn ghost halli-flip-btn', { disabled: !canPlay, onClick: doFlip });
        row.appendChild(flip);
        controls.appendChild(row);
      }

      /* ---- 렌더 후처리: 카메라 피트 + 애니메이션 트리거 ---- */
      HG.slotFlip3d = slotFlip3d;
      try { afterRender(view, ctx, refs); } catch (eAR) { if (window.console && console.warn) console.warn('halli afterRender', eAR); }
      if (!HG.resizeBound && typeof window !== 'undefined' && window.addEventListener) {
        HG.resizeBound = true;
        window.addEventListener('resize', function () {
          if (HG.refs && HG.refs.stage) { try { fitCam(HG.refs); } catch (eRS) {} }
        });
      }
    },
  };
})();
