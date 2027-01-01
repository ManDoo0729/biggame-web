/* 빅게임 — 공용 동물 캐릭터 20종 + 소품 3슬롯 + 배경 5종 순수 SVG 렌더러 (avatar.js · v2.7.0)
   담당: 캐릭터 20종(일반 N 6 · 레어 R 5 · 에픽 SR 4 · 전설 SSR 3 · 신화 UR 1 · 히든 HYR 1) ·
         소품 3슬롯(hat/face/acc) v2.7.0 신규 24종 포함 · 배경 슬롯(bg) 5종 · 아바타 조합 SVG.
         → 로비/상점/대기방/인게임 좌석/결과 화면 어디서나 같은 모습으로 그린다.
   ※ 이미지 파일 0 — 전부 경량 SVG 문자열. 카탈로그(이름·등급·가격)는 서버 shop_data.py 가 단일 창구. */
(function () {
  'use strict';
  var NB = (window.NB = window.NB || {});
  var AV = (NB.avatar = NB.avatar || {});

  AV.DEFAULT = { skin: 'bear', hat: 'none', face: 'none', acc: 'none', bg: 'classic_wood' };
  AV.SLOTS = ['skin', 'hat', 'face', 'acc', 'bg'];
  var uidSeq = 0;

  /* 동물 캐릭터 20종 팔레트 (전부 귀여운 미니멀 토이 · v2.7.0 에서 fox/shiba 제거) */
  var SKINS = {
    /* ---- 일반 (N) 7종 ---- */
    bear: { kind: 'bear', head: '#EDC08A', headD: '#D39A5C', body: '#E8B77E', bodyD: '#CF9558', light: '#FBEBCC', inner: '#F7D9B4', line: '#8A5A2C', nose: '#4B2E16' },
    /* v2.9.0 — 첫 접속 입구 기본 무료 캐릭터 '병아리' */
    chick: { kind: 'chick', head: '#FFE27A', headD: '#F0C34E', body: '#FFDA62', bodyD: '#E9B93F', light: '#FFF7D6', inner: '#FFB5A2', line: '#B37A28', nose: '#F58A28' },
    cat: { kind: 'cat', head: '#F8D6A6', headD: '#DEB27A', body: '#F3C58F', bodyD: '#D9A56E', light: '#FFF4E4', inner: '#FFC6D1', line: '#8C6239', nose: '#EF8CA0' },
    bunny: { kind: 'bunny', head: '#FBF4EC', headD: '#E4D6C7', body: '#F8EFE6', bodyD: '#E2D3C3', light: '#FFFFFF', inner: '#FFC9D5', line: '#9A8474', nose: '#F28BA3' },
    penguin: { kind: 'penguin', head: '#414E64', headD: '#2B3547', body: '#3F4B60', bodyD: '#2A3345', light: '#FFFFFF', inner: '#F4A62A', line: '#1F2836', nose: '#F4A62A' },
    panda: { kind: 'panda', head: '#FFFFFF', headD: '#E8E8EC', body: '#FFFFFF', bodyD: '#E3E3E8', light: '#FFFFFF', inner: '#3A3A42', line: '#3A3A42', nose: '#2E2E36' },
    gold_bear: { kind: 'gold_bear', head: '#FFE38C', headD: '#E2A227', body: '#FFD976', bodyD: '#D99A1C', light: '#FFF6CC', inner: '#FFF0C0', line: '#9A6A12', nose: '#6B4508' },
    /* ---- 레어 (R) 5종 ---- */
    otter: { kind: 'otter', head: '#C69A6C', headD: '#9E7248', body: '#B98A5C', bodyD: '#8C623C', light: '#F4E2C8', inner: '#E8C9A6', line: '#6B4423', nose: '#3A2414' },
    red_panda: { kind: 'red_panda', head: '#E8813F', headD: '#C45F26', body: '#E0762F', bodyD: '#B85520', light: '#FFF1DE', inner: '#FFE2C4', line: '#7E3A16', nose: '#3A1F12' },
    hamster: { kind: 'hamster', head: '#F4B55E', headD: '#D8923A', body: '#F0AA50', bodyD: '#D18A32', light: '#FFF3D8', inner: '#FFE0B8', line: '#8C5A24', nose: '#E88CA0' },
    owl: { kind: 'owl', head: '#B0855B', headD: '#86603C', body: '#A67A50', bodyD: '#7C5734', light: '#F5E5CB', inner: '#EAD3B0', line: '#4E3420', nose: '#F29A2E' },
    sheep: { kind: 'sheep', head: '#FFF8EE', headD: '#E8DAC6', body: '#FFF8EE', bodyD: '#E2D3BE', light: '#F6E3CC', inner: '#FFD2DA', line: '#8A7766', nose: '#D88A96' },
    /* ---- 에픽 (SR) 4종 ---- */
    white_tiger: { kind: 'white_tiger', head: '#F7F9FC', headD: '#D6DDE8', body: '#F3F6FA', bodyD: '#CFD8E4', light: '#FFFFFF', inner: '#FFD3DC', line: '#5E7088', nose: '#F08CA2' },
    baby_deer: { kind: 'baby_deer', head: '#CE9C64', headD: '#A97844', body: '#C9935A', bodyD: '#A06F3C', light: '#FBEFD8', inner: '#F7D8B6', line: '#71481F', nose: '#5A3A22' },
    baby_dragon: { kind: 'baby_dragon', head: '#B49BE8', headD: '#8B6FD0', body: '#A98BE0', bodyD: '#8163C4', light: '#EFE6FF', inner: '#D9C7FF', line: '#4E3688', nose: '#6B4FA8' },
    koala: { kind: 'koala', head: '#B7BFC9', headD: '#939DAB', body: '#AEB6C2', bodyD: '#8993A2', light: '#EEF2F7', inner: '#E6EAF0', line: '#5A6472', nose: '#39414E' },
    /* ---- 전설 (SSR) 3종 ---- */
    golden_lion: { kind: 'golden_lion', head: '#FFD65E', headD: '#D99A1C', body: '#F7C64A', bodyD: '#C98E18', light: '#FFF6CC', inner: '#FFF0B8', line: '#8A5A12', nose: '#6B4508' },
    baby_phoenix: { kind: 'baby_phoenix', head: '#FFC24E', headD: '#E8802A', body: '#FFB23E', bodyD: '#E0761E', light: '#FFF6D6', inner: '#FFE2A8', line: '#9A4A14', nose: '#F26A2A' },
    celestial_dragon: { kind: 'celestial_dragon', head: '#F2F7FF', headD: '#C4D6EF', body: '#E9F1FD', bodyD: '#B9CEEA', light: '#FFFFFF', inner: '#D9ECFF', line: '#5C79A6', nose: '#6B8AB8' },
    /* ---- 신화 (UR) 1종 ---- */
    starlight_dragon: { kind: 'starlight_dragon', head: '#DCD8FF', headD: '#AFA6F2', body: '#D2CDFF', bodyD: '#A49BEB', light: '#F6F4FF', inner: '#F7D9FF', line: '#5F53B8', nose: '#8A6FE0' },
    /* ---- 히든 특수 (HYR) 1종 ---- */
    celestial_unicorn: { kind: 'celestial_unicorn', head: '#FFFDFB', headD: '#E9DCEF', body: '#FFFAFA', bodyD: '#E3D3EA', light: '#FFFFFF', inner: '#FFD3EA', line: '#8C7AA6', nose: '#E88CB0' }
  };
  AV.SKINS = SKINS;

  var BGS = ['classic_wood', 'starry_night', 'cherry_blossom', 'ocean_emerald', 'gold_velvet'];
  AV.BGS = BGS;

  function normalize(a) {
    a = a && typeof a === 'object' ? a : {};
    return {
      skin: SKINS[a.skin] ? a.skin : 'bear',
      hat: typeof a.hat === 'string' && a.hat ? a.hat : 'none',
      face: typeof a.face === 'string' && a.face ? a.face : 'none',
      acc: typeof a.acc === 'string' && a.acc ? a.acc : 'none',
      bg: BGS.indexOf(a.bg) >= 0 ? a.bg : 'classic_wood'
    };
  }
  AV.normalize = normalize;

  /* ---------------- SVG 조각 헬퍼 ---------------- */
  function star(cx, cy, r, fill, stroke) {
    var d = 'M' + cx + ' ' + (cy - r) +
      ' Q' + (cx + r * 0.18) + ' ' + (cy - r * 0.18) + ' ' + (cx + r) + ' ' + cy +
      ' Q' + (cx + r * 0.18) + ' ' + (cy + r * 0.18) + ' ' + cx + ' ' + (cy + r) +
      ' Q' + (cx - r * 0.18) + ' ' + (cy + r * 0.18) + ' ' + (cx - r) + ' ' + cy +
      ' Q' + (cx - r * 0.18) + ' ' + (cy - r * 0.18) + ' ' + cx + ' ' + (cy - r) + ' Z';
    return '<path d="' + d + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1.4" stroke-linejoin="round"' : '') + '/>';
  }
  function sparkle(cx, cy, r, fill) {
    var k = r * 0.2;
    var d = 'M' + cx + ' ' + (cy - r) + ' Q' + (cx + k) + ' ' + (cy - k) + ' ' + (cx + r) + ' ' + cy +
      ' Q' + (cx + k) + ' ' + (cy + k) + ' ' + cx + ' ' + (cy + r) +
      ' Q' + (cx - k) + ' ' + (cy + k) + ' ' + (cx - r) + ' ' + cy +
      ' Q' + (cx - k) + ' ' + (cy - k) + ' ' + cx + ' ' + (cy - r) + ' Z';
    return '<path d="' + d + '" fill="' + fill + '"/>';
  }
  function flower(cx, cy, r, petal, core) {
    var out = '';
    for (var i = 0; i < 5; i++) {
      var ang = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      var px = cx + Math.cos(ang) * r * 0.62;
      var py = cy + Math.sin(ang) * r * 0.62;
      out += '<ellipse cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" rx="' + (r * 0.46).toFixed(1) + '" ry="' + (r * 0.34).toFixed(1) +
        '" fill="' + petal + '" transform="rotate(' + ((ang * 180) / Math.PI + 90).toFixed(0) + ' ' + px.toFixed(1) + ' ' + py.toFixed(1) + ')"/>';
    }
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.26).toFixed(1) + '" fill="' + core + '"/>';
    return out;
  }
  function heartPath(cx, cy, s) {
    return 'M' + cx + ' ' + (cy + s * 0.95) +
      ' C' + (cx - s * 1.18) + ' ' + (cy + s * 0.05) + ' ' + (cx - s * 1.0) + ' ' + (cy - s * 1.08) + ' ' + cx + ' ' + (cy - s * 0.36) +
      ' C' + (cx + s * 1.0) + ' ' + (cy - s * 1.08) + ' ' + (cx + s * 1.18) + ' ' + (cy + s * 0.05) + ' ' + cx + ' ' + (cy + s * 0.95) + ' Z';
  }
  function eyeDots(cx1, cy1, cx2, cy2, r, color, glint) {
    color = color || '#3A2A1E';
    return '<circle cx="' + cx1 + '" cy="' + cy1 + '" r="' + r + '" fill="' + color + '"/>' +
      '<circle cx="' + (cx1 + r * 0.32) + '" cy="' + (cy1 - r * 0.34) + '" r="' + (glint || r * 0.36) + '" fill="#FFFFFF"/>' +
      '<circle cx="' + cx2 + '" cy="' + cy2 + '" r="' + r + '" fill="' + color + '"/>' +
      '<circle cx="' + (cx2 + r * 0.32) + '" cy="' + (cy2 - r * 0.34) + '" r="' + (glint || r * 0.36) + '" fill="#FFFFFF"/>';
  }

  /* ---------------- 몸통 · 머리 (스킨별) ---------------- */

  function earsOf(s, uid) {
    var k = s.kind;
    if (k === 'cat') {
      return '<path d="M25 42 L21 12 Q20.5 7 25.5 9.5 L49 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M28.5 35 L26 19 L38 27.5 Z" fill="' + s.inner + '"/>' +
        '<path d="M95 42 L99 12 Q99.5 7 94.5 9.5 L71 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M91.5 35 L94 19 L82 27.5 Z" fill="' + s.inner + '"/>';
    }
    if (k === 'bunny') {
      return '<g transform="rotate(-9 40 14)"><ellipse cx="40" cy="14" rx="9" ry="21" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<ellipse cx="40" cy="15" rx="4.6" ry="14" fill="' + s.inner + '"/></g>' +
        '<g transform="rotate(9 80 14)"><ellipse cx="80" cy="14" rx="9" ry="21" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<ellipse cx="80" cy="15" rx="4.6" ry="14" fill="' + s.inner + '"/></g>';
    }
    if (k === 'penguin') return '';
    if (k === 'chick') {
      /* 머리 위 삐죽 깃털 한 줌 */
      return '<path d="M52 33 Q47 15 56 7 Q59 17 62 8 Q66 17 68 33 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M56 28 Q54 19 57 14" fill="none" stroke="' + s.headD + '" stroke-width="1.8" stroke-linecap="round"/>';
    }
    if (k === 'panda') {
      return '<circle cx="29" cy="32" r="12.5" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="91" cy="32" r="12.5" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.4"/>';
    }
    if (k === 'bear' || k === 'gold_bear') {
      return '<circle cx="29" cy="32" r="12.5" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="29" cy="32" r="6.6" fill="' + s.inner + '"/>' +
        '<circle cx="91" cy="32" r="12.5" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="91" cy="32" r="6.6" fill="' + s.inner + '"/>';
    }
    if (k === 'otter' || k === 'hamster') {
      return '<circle cx="27" cy="34" r="9" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="27" cy="34" r="4.6" fill="' + s.inner + '"/>' +
        '<circle cx="93" cy="34" r="9" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="93" cy="34" r="4.6" fill="' + s.inner + '"/>';
    }
    if (k === 'red_panda') {
      return '<path d="M24 42 L20 12 Q20 7 25 9 L48 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M27 34 L25 19 L38 27 Z" fill="' + s.light + '"/>' +
        '<path d="M26 15 L22.5 11 L28 12 Z" fill="' + s.line + '" opacity=".55"/>' +
        '<path d="M96 42 L100 12 Q100 7 95 9 L72 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M93 34 L95 19 L82 27 Z" fill="' + s.light + '"/>' +
        '<path d="M94 15 L97.5 11 L92 12 Z" fill="' + s.line + '" opacity=".55"/>';
    }
    if (k === 'owl') {
      return '<path d="M28 38 Q22 19 27 9 Q40 16 45 28 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M92 38 Q98 19 93 9 Q80 16 75 28 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>';
    }
    if (k === 'sheep') {
      var w = '';
      var pts = [[60, 17, 15], [37, 21, 13], [83, 21, 13], [23, 35, 10], [97, 35, 10], [27, 49, 8], [93, 49, 8]];
      for (var i = 0; i < pts.length; i++) {
        w += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="' + pts[i][2] + '" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2"/>';
      }
      w += '<ellipse cx="21" cy="52" rx="9" ry="5.6" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(-24 21 52)"/>' +
        '<ellipse cx="99" cy="52" rx="9" ry="5.6" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(24 99 52)"/>';
      return w;
    }
    if (k === 'white_tiger') {
      return '<path d="M25 42 L21 12 Q20.5 7 25.5 9.5 L49 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M28.5 35 L26 19 L38 27.5 Z" fill="' + s.inner + '"/>' +
        '<path d="M30 20 L27 13 L34 16 Z" fill="#7C93AE"/>' +
        '<path d="M95 42 L99 12 Q99.5 7 94.5 9.5 L71 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M91.5 35 L94 19 L82 27.5 Z" fill="' + s.inner + '"/>' +
        '<path d="M90 20 L93 13 L86 16 Z" fill="#7C93AE"/>';
    }
    if (k === 'baby_deer') {
      return '<ellipse cx="24" cy="35" rx="12" ry="6.6" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" transform="rotate(-34 24 35)"/>' +
        '<ellipse cx="23" cy="35" rx="7.4" ry="3.2" fill="' + s.inner + '" transform="rotate(-34 23 35)"/>' +
        '<ellipse cx="96" cy="35" rx="12" ry="6.6" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" transform="rotate(34 96 35)"/>' +
        '<ellipse cx="97" cy="35" rx="7.4" ry="3.2" fill="' + s.inner + '" transform="rotate(34 97 35)"/>' +
        '<path d="M46 27 Q42 13 35 8 M41 17 Q47 11 49 6 M74 27 Q78 13 85 8 M79 17 Q73 11 71 6" fill="none" stroke="#8A5E32" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="35" cy="8" r="2.4" fill="#B98A5C" stroke="#8A5E32" stroke-width="1.2"/>' +
        '<circle cx="85" cy="8" r="2.4" fill="#B98A5C" stroke="#8A5E32" stroke-width="1.2"/>';
    }
    if (k === 'baby_dragon') {
      return '<path d="M43 27 Q38 12 46 5 Q51 14 51 24 Z" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M77 27 Q82 12 74 5 Q69 14 69 24 Z" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>';
    }
    if (k === 'koala') {
      return '<circle cx="22" cy="35" r="15" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="22" cy="35" r="9" fill="' + s.inner + '"/>' +
        '<circle cx="98" cy="35" r="15" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="98" cy="35" r="9" fill="' + s.inner + '"/>';
    }
    if (k === 'golden_lion') {
      var m = '';
      for (var j = 0; j < 14; j++) {
        var a = (Math.PI * 2 * j) / 14;
        var mx = 60 + Math.cos(a) * 37;
        var my = 58 + Math.sin(a) * 34;
        m += '<circle cx="' + mx.toFixed(1) + '" cy="' + my.toFixed(1) + '" r="13.2" fill="' + (j % 2 ? '#F2A62E' : '#FFC94E') + '" stroke="' + s.line + '" stroke-width="2"/>';
      }
      m += '<circle cx="33" cy="32" r="10" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2"/>' +
        '<circle cx="33" cy="32" r="5" fill="' + s.inner + '"/>' +
        '<circle cx="87" cy="32" r="10" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2"/>' +
        '<circle cx="87" cy="32" r="5" fill="' + s.inner + '"/>';
      return m;
    }
    if (k === 'baby_phoenix') {
      return '<path d="M50 29 Q44 13 55 3 Q57 12 63 7 Q62 17 69 29 Z" fill="#FF7A2E" stroke="#B8420F" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M58 27 Q57 15 65 8 Q69 16 75 15 Q72 23 68 29 Z" fill="#FFD34E" stroke="#B8420F" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M44 26 Q39 18 44 12 Q48 18 48 26 Z" fill="#FF9A3E" stroke="#B8420F" stroke-width="1.8" stroke-linejoin="round"/>';
    }
    if (k === 'celestial_dragon') {
      return '<path d="M43 28 Q35 14 40 4 Q48 13 52 25 Z" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M77 28 Q85 14 80 4 Q72 13 68 25 Z" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<circle cx="27" cy="52" r="8.4" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2"/>' +
        '<circle cx="93" cy="52" r="8.4" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2"/>';
    }
    if (k === 'starlight_dragon') {
      return '<path d="M43 28 Q35 14 40 4 Q48 13 52 25 Z" fill="#FFE08A" stroke="#B9824F" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M77 28 Q85 14 80 4 Q72 13 68 25 Z" fill="#FFE08A" stroke="#B9824F" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M48 23 L46 9 L54 15 L60 4 L66 15 L74 9 L72 23 Z" fill="#FFD24C" stroke="#B9824F" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="60" cy="12" r="2.4" fill="#FF8FC7"/>' +
        star(30, 26, 4, '#FFE98A', null) + star(92, 18, 3.4, '#FFE98A', null);
    }
    if (k === 'celestial_unicorn') {
      return '<path d="M30 41 Q23 25 30 15 Q40 22 43 34 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M31 35 Q27 25 31 19 Q36 25 38 32 Z" fill="' + s.inner + '"/>' +
        '<path d="M90 41 Q97 25 90 15 Q80 22 77 34 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M89 35 Q93 25 89 19 Q84 25 82 32 Z" fill="' + s.inner + '"/>' +
        /* 무지개 갈기 (왼쪽으로 흐르는 파스텔 갈기) */
        '<path d="M38 22 Q20 34 20 54 Q18 68 26 76 Q34 66 30 54 Q32 38 48 28 Z" fill="#FFB3D9" stroke="#C77BA8" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M42 24 Q26 40 27 58 Q27 68 33 72 Q38 62 34 52 Q36 38 50 28 Z" fill="#C7B3FF" opacity=".9"/>' +
        '<path d="M44 26 Q32 42 33 60 Q34 66 37 68 Q40 58 38 50 Q40 38 50 30 Z" fill="#B3E0FF" opacity=".85"/>';
    }
    return '';
  }

  /* 머리 뒤/위 장식 (뿔·안테나 등) — head ellipse 와 face 사이에 들어가는 요소는 earsOf 에서 처리 */
  function faceOf(s, uid) {
    var k = s.kind;
    var out = '';
    if (k === 'penguin') {
      out += '<ellipse cx="60" cy="62" rx="25" ry="23" fill="#FFFFFF"/>';
      out += '<circle cx="47" cy="58" r="4.4" fill="#25303F"/><circle cx="48.4" cy="56.4" r="1.5" fill="#FFFFFF"/>';
      out += '<circle cx="73" cy="58" r="4.4" fill="#25303F"/><circle cx="74.4" cy="56.4" r="1.5" fill="#FFFFFF"/>';
      out += '<path d="M53 66 L67 66 L60 75 Z" fill="' + s.nose + '" stroke="#B9741A" stroke-width="1.6" stroke-linejoin="round"/>';
      out += '<ellipse cx="30" cy="68" rx="5" ry="3" fill="#F58F9B" opacity=".45"/><ellipse cx="90" cy="68" rx="5" ry="3" fill="#F58F9B" opacity=".45"/>';
      return out;
    }
    if (k === 'panda') {
      out += '<ellipse cx="47" cy="61" rx="10.5" ry="12" fill="#2F2F37" transform="rotate(-14 47 61)"/>';
      out += '<ellipse cx="73" cy="61" rx="10.5" ry="12" fill="#2F2F37" transform="rotate(14 73 61)"/>';
      out += '<circle cx="48" cy="60" r="3.4" fill="#FFFFFF"/><circle cx="48.6" cy="60.6" r="1.9" fill="#23232A"/>';
      out += '<circle cx="72" cy="60" r="3.4" fill="#FFFFFF"/><circle cx="72.6" cy="60.6" r="1.9" fill="#23232A"/>';
      out += '<ellipse cx="60" cy="68" rx="4.2" ry="3" fill="' + s.nose + '"/>';
      out += '<path d="M60 71 Q56.5 75.5 52.5 73.5 M60 71 Q63.5 75.5 67.5 73.5" fill="none" stroke="#3A3A42" stroke-width="2.2" stroke-linecap="round"/>';
      out += '<ellipse cx="33" cy="70" rx="5.2" ry="3" fill="#F58F9B" opacity=".4"/><ellipse cx="87" cy="70" rx="5.2" ry="3" fill="#F58F9B" opacity=".4"/>';
      return out;
    }
    if (k === 'owl') {
      out += '<circle cx="45" cy="59" r="15.5" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="1.8"/>' +
        '<circle cx="75" cy="59" r="15.5" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="1.8"/>';
      out += '<circle cx="45" cy="59" r="7.4" fill="#3A2A1E"/><circle cx="47" cy="56.6" r="2.6" fill="#FFFFFF"/>' +
        '<circle cx="75" cy="59" r="7.4" fill="#3A2A1E"/><circle cx="77" cy="56.6" r="2.6" fill="#FFFFFF"/>';
      out += '<path d="M53 62 L67 62 L60 75 Z" fill="' + s.nose + '" stroke="#B96A14" stroke-width="1.8" stroke-linejoin="round"/>';
      out += '<ellipse cx="30" cy="69" rx="4.6" ry="2.8" fill="#F58F9B" opacity=".4"/><ellipse cx="90" cy="69" rx="4.6" ry="2.8" fill="#F58F9B" opacity=".4"/>';
      return out;
    }
    if (k === 'sheep') {
      out += eyeDots(47, 60, 73, 60, 4.2, '#3A2A1E');
      out += '<ellipse cx="60" cy="69" rx="4.2" ry="3.1" fill="' + s.nose + '"/>';
      out += '<path d="M60 72 Q56.6 76 53.2 74 M60 72 Q63.4 76 66.8 74" fill="none" stroke="#8A7766" stroke-width="2" stroke-linecap="round"/>';
      out += '<ellipse cx="33" cy="69" rx="6" ry="3.4" fill="#F58F9B" opacity=".5"/><ellipse cx="87" cy="69" rx="6" ry="3.4" fill="#F58F9B" opacity=".5"/>';
      out += '<circle cx="50" cy="36" r="7.4" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2"/>' +
        '<circle cx="63" cy="33" r="8" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2"/>' +
        '<circle cx="74" cy="37" r="6.6" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2"/>';
      return out;
    }
    if (k === 'otter') {
      out += '<ellipse cx="60" cy="69" rx="17" ry="11.5" fill="' + s.light + '"/>';
      out += eyeDots(47, 59, 73, 59, 4.2, '#3A2A1E');
      out += '<ellipse cx="60" cy="65.5" rx="4.6" ry="3.3" fill="' + s.nose + '"/>';
      out += '<path d="M60 69 Q56.5 73.6 53 71.6 M60 69 Q63.5 73.6 67 71.6" fill="none" stroke="' + s.nose + '" stroke-width="2" stroke-linecap="round"/>';
      out += '<g stroke="#E8D2B4" stroke-width="1.5" stroke-linecap="round"><path d="M44 67 L30 64 M44 70 L31 71 M76 67 L90 64 M76 70 L89 71"/></g>';
      out += '<ellipse cx="33" cy="69" rx="5" ry="3" fill="#E8A08E" opacity=".45"/><ellipse cx="87" cy="69" rx="5" ry="3" fill="#E8A08E" opacity=".45"/>';
      return out;
    }
    if (k === 'red_panda') {
      out += '<ellipse cx="42" cy="51" rx="9" ry="5" fill="' + s.light + '" transform="rotate(-14 42 51)"/>' +
        '<ellipse cx="78" cy="51" rx="9" ry="5" fill="' + s.light + '" transform="rotate(14 78 51)"/>';
      out += '<ellipse cx="60" cy="69" rx="16" ry="11" fill="' + s.light + '"/>';
      out += eyeDots(47, 59, 73, 59, 4.3, '#3A2014');
      out += '<path d="M40 63 Q43 68 40 72 M80 63 Q77 68 80 72" fill="none" stroke="#7E3A16" stroke-width="2" stroke-linecap="round"/>';
      out += '<ellipse cx="60" cy="65.5" rx="4.4" ry="3.2" fill="' + s.nose + '"/>';
      out += '<path d="M60 69 Q56.5 73.6 53 71.6 M60 69 Q63.5 73.6 67 71.6" fill="none" stroke="' + s.nose + '" stroke-width="2" stroke-linecap="round"/>';
      out += '<ellipse cx="30" cy="66" rx="6" ry="4" fill="' + s.light + '"/><ellipse cx="90" cy="66" rx="6" ry="4" fill="' + s.light + '"/>';
      return out;
    }
    if (k === 'hamster') {
      out += '<circle cx="37" cy="68" r="11.5" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="1.6"/>' +
        '<circle cx="83" cy="68" r="11.5" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="1.6"/>';
      out += eyeDots(47, 59, 73, 59, 4.2, '#3A2A1E');
      out += '<ellipse cx="60" cy="66" rx="4.2" ry="3.1" fill="' + s.nose + '"/>';
      out += '<path d="M60 69 Q56.5 73.4 53 71.6 M60 69 Q63.5 73.4 67 71.6" fill="none" stroke="#8C5A24" stroke-width="2" stroke-linecap="round"/>';
      out += '<g stroke="#D8B88C" stroke-width="1.4" stroke-linecap="round"><path d="M44 68 L30 65 M44 71 L31 72 M76 68 L90 65 M76 71 L89 72"/></g>';
      out += '<ellipse cx="34" cy="64" rx="4.6" ry="2.8" fill="#F58F9B" opacity=".5"/><ellipse cx="86" cy="64" rx="4.6" ry="2.8" fill="#F58F9B" opacity=".5"/>';
      return out;
    }
    if (k === 'white_tiger') {
      out += '<ellipse cx="60" cy="70" rx="15" ry="10" fill="' + s.light + '"/>';
      out += eyeDots(47, 59, 73, 59, 4.8, '#2C4A6E');
      out += '<circle cx="48.6" cy="57.2" r="1.4" fill="#BFE4FF"/><circle cx="74.6" cy="57.2" r="1.4" fill="#BFE4FF"/>';
      out += '<path d="M55.6 66 Q60 64.4 64.4 66 Q60 72 55.6 66 Z" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q56.6 74.2 53.2 72.2 M60 70 Q63.4 74.2 66.8 72.2" fill="none" stroke="#5E7088" stroke-width="2" stroke-linecap="round"/>';
      out += '<g stroke="#7C93AE" stroke-width="2.6" stroke-linecap="round" fill="none">' +
        '<path d="M53 35 Q58 38 56 42 M60 33 Q63 37 61 42 M67 35 Q62 38 64 42"/>' +
        '<path d="M33 62 L22 59 M33 67 L21 68 M87 62 L98 59 M87 67 L99 68"/></g>';
      out += '<ellipse cx="30" cy="66" rx="5" ry="3" fill="#FFC6D1" opacity=".5"/><ellipse cx="90" cy="66" rx="5" ry="3" fill="#FFC6D1" opacity=".5"/>';
      return out;
    }
    if (k === 'baby_deer') {
      out += '<ellipse cx="60" cy="70" rx="14.5" ry="10" fill="' + s.light + '"/>';
      out += eyeDots(47, 60, 73, 60, 5.2, '#2C1D12');
      out += '<circle cx="48.6" cy="57.8" r="1.6" fill="#FFFFFF"/><circle cx="74.6" cy="57.8" r="1.6" fill="#FFFFFF"/>';
      out += '<ellipse cx="60" cy="66" rx="4.4" ry="3.2" fill="' + s.nose + '"/>';
      out += '<path d="M60 69.6 Q56.6 73.8 53.4 72 M60 69.6 Q63.4 73.8 66.6 72" fill="none" stroke="#5A3A22" stroke-width="2" stroke-linecap="round"/>';
      out += '<g fill="#FFF6E4"><circle cx="44" cy="45" r="2.4"/><circle cx="60" cy="42" r="2.8"/><circle cx="76" cy="45" r="2.4"/><circle cx="52" cy="50" r="1.8"/><circle cx="68" cy="50" r="1.8"/></g>';
      out += '<ellipse cx="32" cy="68" rx="5.4" ry="3.2" fill="#F58F9B" opacity=".5"/><ellipse cx="88" cy="68" rx="5.4" ry="3.2" fill="#F58F9B" opacity=".5"/>';
      return out;
    }
    if (k === 'baby_dragon') {
      out += eyeDots(47, 59, 73, 59, 5, '#2A1E4A');
      out += '<circle cx="48.6" cy="56.8" r="1.7" fill="#FFFFFF"/><circle cx="74.6" cy="56.8" r="1.7" fill="#FFFFFF"/>';
      out += '<ellipse cx="60" cy="69" rx="12.5" ry="9" fill="' + s.light + '"/>';
      out += '<ellipse cx="55.6" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/><ellipse cx="64.4" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/>';
      out += '<path d="M55 73 Q60 76.6 65 73" fill="none" stroke="' + s.line + '" stroke-width="2" stroke-linecap="round"/>';
      out += '<ellipse cx="31" cy="68" rx="5" ry="3" fill="#FF9ED0" opacity=".5"/><ellipse cx="89" cy="68" rx="5" ry="3" fill="#FF9ED0" opacity=".5"/>';
      out += '<path d="M40 40 Q46 36 50 40" fill="none" stroke="' + s.line + '" stroke-width="2.2" stroke-linecap="round" opacity=".5"/>';
      return out;
    }
    if (k === 'koala') {
      out += eyeDots(47, 58, 73, 58, 3.8, '#2A2E36');
      out += '<ellipse cx="60" cy="65" rx="7.6" ry="9.2" fill="' + s.nose + '"/>' +
        '<ellipse cx="57.6" cy="61.8" rx="2.2" ry="2.8" fill="#6A7484"/>';
      out += '<path d="M60 74 Q57 77 54.6 75.4 M60 74 Q63 77 65.4 75.4" fill="none" stroke="#39414E" stroke-width="2" stroke-linecap="round"/>';
      out += '<ellipse cx="33" cy="68" rx="5.4" ry="3.2" fill="#F58F9B" opacity=".35"/><ellipse cx="87" cy="68" rx="5.4" ry="3.2" fill="#F58F9B" opacity=".35"/>';
      return out;
    }
    if (k === 'golden_lion') {
      out += '<ellipse cx="60" cy="71" rx="16" ry="11" fill="' + s.light + '"/>';
      out += eyeDots(47, 59, 73, 59, 4.6, '#5A3A0A');
      out += '<circle cx="48.4" cy="57.4" r="1.4" fill="#FFF0A0"/><circle cx="74.4" cy="57.4" r="1.4" fill="#FFF0A0"/>';
      out += '<path d="M55 66 Q60 64 65 66 Q60 72 55 66 Z" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q56.4 74.6 53 72.6 M60 70 Q63.6 74.6 67 72.6" fill="none" stroke="' + s.nose + '" stroke-width="2.1" stroke-linecap="round"/>';
      out += star(34, 42, 4.6, '#FFFFFF', null) + star(88, 44, 3.6, '#FFFFFF', null) + star(80, 34, 2.6, '#FFF7C8', null);
      return out;
    }
    if (k === 'baby_phoenix') {
      out += eyeDots(47, 59, 73, 59, 5, '#3A1E0A');
      out += '<circle cx="48.4" cy="56.8" r="1.8" fill="#FFF3A8"/><circle cx="74.4" cy="56.8" r="1.8" fill="#FFF3A8"/>';
      out += '<path d="M53 63 L67 63 L60 73 Z" fill="' + s.nose + '" stroke="#B8420F" stroke-width="1.8" stroke-linejoin="round"/>';
      out += '<ellipse cx="32" cy="68" rx="5.4" ry="3.2" fill="#FF7A9A" opacity=".5"/><ellipse cx="88" cy="68" rx="5.4" ry="3.2" fill="#FF7A9A" opacity=".5"/>';
      return out;
    }
    if (k === 'celestial_dragon') {
      out += eyeDots(47, 59, 73, 59, 5.4, '#2E5E9E');
      out += '<circle cx="48.6" cy="56.6" r="1.8" fill="#BFE8FF"/><circle cx="74.6" cy="56.6" r="1.8" fill="#BFE8FF"/>';
      out += '<ellipse cx="60" cy="69" rx="12.5" ry="9" fill="' + s.light + '"/>';
      out += '<ellipse cx="55.6" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/><ellipse cx="64.4" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/>';
      out += '<path d="M55 73 Q60 76.6 65 73" fill="none" stroke="' + s.line + '" stroke-width="2" stroke-linecap="round"/>';
      /* 콧수염처럼 길게 흐르는 용 수염 */
      out += '<path d="M48 68 Q30 64 22 72 M72 68 Q90 64 98 72" fill="none" stroke="' + s.line + '" stroke-width="2" stroke-linecap="round" opacity=".7"/>';
      out += '<path d="M42 44 Q48 40 52 44 M78 44 Q72 40 68 44" fill="none" stroke="' + s.headD + '" stroke-width="2.4" stroke-linecap="round"/>';
      return out;
    }
    if (k === 'starlight_dragon') {
      out += eyeDots(47, 59, 73, 59, 5.4, '#3B2E8C');
      out += '<circle cx="48.6" cy="56.6" r="1.9" fill="#FFD1F5"/><circle cx="74.6" cy="56.6" r="1.9" fill="#FFD1F5"/>';
      out += '<ellipse cx="60" cy="69" rx="12.5" ry="9" fill="' + s.light + '"/>';
      out += '<ellipse cx="55.6" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/><ellipse cx="64.4" cy="67" rx="1.8" ry="1.3" fill="' + s.line + '"/>';
      out += '<path d="M55 73 Q60 76.6 65 73" fill="none" stroke="' + s.line + '" stroke-width="2" stroke-linecap="round"/>';
      out += star(60, 42, 5.4, '#FFE98A', '#E0A62A') + star(32, 48, 3, '#FFE98A', null) + star(88, 50, 2.6, '#FFE98A', null);
      out += '<ellipse cx="30" cy="68" rx="5" ry="3" fill="#FF9ED0" opacity=".55"/><ellipse cx="90" cy="68" rx="5" ry="3" fill="#FF9ED0" opacity=".55"/>';
      return out;
    }
    if (k === 'celestial_unicorn') {
      /* 금빛 유니콘 뿔 (이마 위) */
      var hg = 'avHorn' + uid;
      out += '<defs><linearGradient id="' + hg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF6C4"/><stop offset=".5" stop-color="#FFD24C"/><stop offset="1" stop-color="#E0A62A"/></linearGradient></defs>' +
        '<path d="M54 30 Q58 14 60 2 Q62 14 66 30 Z" fill="url(#' + hg + ')" stroke="#C99A2A" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M56.5 22 Q60 20 63.5 22 M57.5 15 Q60 13.4 62.5 15 M58.6 9 Q60 8 61.4 9" fill="none" stroke="#C99A2A" stroke-width="1.4" stroke-linecap="round"/>';
      out += eyeDots(47, 60, 73, 60, 5.6, '#5B3E8C');
      out += '<circle cx="48.6" cy="57.4" r="2" fill="#FFD3F0"/><circle cx="74.6" cy="57.4" r="2" fill="#FFD3F0"/>' +
        '<circle cx="50" cy="62.4" r="1" fill="#FFFFFF" opacity=".8"/><circle cx="76" cy="62.4" r="1" fill="#FFFFFF" opacity=".8"/>';
      out += '<path d="M40 56 Q37 52 40 49 M80 56 Q83 52 80 49" fill="none" stroke="#8C7AA6" stroke-width="1.8" stroke-linecap="round"/>';
      out += '<ellipse cx="60" cy="70" rx="12.5" ry="8.4" fill="' + s.light + '"/>';
      out += '<ellipse cx="60" cy="66.4" rx="3.6" ry="2.6" fill="' + s.nose + '"/>';
      out += '<path d="M60 69.4 Q57 72.8 54.6 71 M60 69.4 Q63 72.8 65.4 71" fill="none" stroke="' + s.line + '" stroke-width="1.9" stroke-linecap="round"/>';
      out += '<ellipse cx="31" cy="69" rx="5.6" ry="3.4" fill="#FFA8D4" opacity=".55"/><ellipse cx="89" cy="69" rx="5.6" ry="3.4" fill="#FFA8D4" opacity=".55"/>';
      out += star(22, 28, 4.6, '#FFE98A', null) + star(98, 34, 4, '#FFD1F5', null) + star(90, 12, 3, '#FFFFFF', null) + sparkle(30, 12, 4, '#BFE8FF');
      return out;
    }
    /* 공통 — 곰 · 황금 곰 · 고양이 · 토끼 */
    if (k === 'chick') {
      out += eyeDots(47, 60, 73, 60, 4.4, '#3A2A1E');
      out += '<ellipse cx="34" cy="69" rx="5.6" ry="3.2" fill="#F58F9B" opacity=".45"/><ellipse cx="86" cy="69" rx="5.6" ry="3.2" fill="#F58F9B" opacity=".45"/>';
      out += '<path d="M53.4 66.6 Q60 64.4 66.6 66.6 Q64.4 73.4 60 76 Q55.6 73.4 53.4 66.6 Z" fill="' + s.nose + '" stroke="#C96A16" stroke-width="1.8" stroke-linejoin="round"/>';
      out += '<path d="M55.6 69.2 Q60 70.4 64.4 69.2" fill="none" stroke="#C96A16" stroke-width="1.4" stroke-linecap="round"/>';
      return out;
    }
    out += eyeDots(47, 60, 73, 60, 4.4, '#3A2A1E');
    out += '<ellipse cx="34" cy="69" rx="5.6" ry="3.2" fill="#F58F9B" opacity=".45"/><ellipse cx="86" cy="69" rx="5.6" ry="3.2" fill="#F58F9B" opacity=".45"/>';
    if (k === 'bear' || k === 'gold_bear') {
      out += '<ellipse cx="60" cy="71" rx="15" ry="10.5" fill="' + s.light + '"/>';
      out += '<ellipse cx="60" cy="67" rx="4.2" ry="3.1" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q56.5 74.6 53 72.6 M60 70 Q63.5 74.6 67 72.6" fill="none" stroke="' + s.nose + '" stroke-width="2.1" stroke-linecap="round"/>';
    } else if (k === 'cat') {
      out += '<path d="M55.5 66 Q60 64.4 64.5 66 Q60 72 55.5 66 Z" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q56.6 74.2 53.2 72.2 M60 70 Q63.4 74.2 66.8 72.2" fill="none" stroke="#7A5A3A" stroke-width="2" stroke-linecap="round"/>';
      out += '<g stroke="#9C7752" stroke-width="1.6" stroke-linecap="round"><path d="M29 64 L13 60 M28 69 L11 69 M29 74 L14 78"/><path d="M91 64 L107 60 M92 69 L109 69 M91 74 L106 78"/></g>';
      out += '<path d="M53 38 Q56 44 53 48 M60 36 Q63 43 60 48 M67 38 Q70 44 67 48" fill="none" stroke="' + s.headD + '" stroke-width="3.4" stroke-linecap="round"/>';
    } else if (k === 'bunny') {
      out += '<path d="M56.4 66.4 Q60 64.6 63.6 66.4 Q60 72 56.4 66.4 Z" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q57 73 54 71.6 M60 70 Q63 73 66 71.6" fill="none" stroke="#8A7466" stroke-width="2" stroke-linecap="round"/>';
      out += '<rect x="56.6" y="73.4" width="3.2" height="5.2" rx="1.2" fill="#FFFFFF" stroke="#B7A494" stroke-width="1.1"/>';
      out += '<rect x="60.2" y="73.4" width="3.2" height="5.2" rx="1.2" fill="#FFFFFF" stroke="#B7A494" stroke-width="1.1"/>';
    }
    if (k === 'gold_bear') {
      out += star(38, 40, 5, '#FFFFFF', null) + star(86, 46, 3.6, '#FFFFFF', null);
    }
    return out;
  }

  /* 몸통 위에 얹는 디테일 (가슴 · 소품 · 무늬) */
  function bodyExtraOf(s, uid) {
    var k = s.kind;
    if (k === 'owl') {
      return '<ellipse cx="31" cy="106" rx="8" ry="15" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(16 31 106)"/>' +
        '<ellipse cx="89" cy="106" rx="8" ry="15" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(-16 89 106)"/>' +
        '<ellipse cx="60" cy="110" rx="16" ry="15" fill="' + s.light + '"/>' +
        '<path d="M50 103 Q55 108 60 103 Q65 108 70 103 M50 110 Q55 115 60 110 Q65 115 70 110 M53 117 Q57 121 62 117" fill="none" stroke="' + s.headD + '" stroke-width="2.2" stroke-linecap="round"/>';
    }
    if (k === 'sheep') {
      var w = '';
      var puffs = [[36, 114, 11], [47, 100, 11], [60, 96, 12], [73, 100, 11], [84, 114, 11], [60, 122, 11], [46, 124, 9], [74, 124, 9]];
      for (var i = 0; i < puffs.length; i++) {
        w += '<circle cx="' + puffs[i][0] + '" cy="' + puffs[i][1] + '" r="' + puffs[i][2] + '" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2"/>';
      }
      /* 파란 리본 */
      w += '<g stroke="#2F6FB8" stroke-width="2" stroke-linejoin="round">' +
        '<path d="M60 86 L45 79 L45 93 Z" fill="#4A9BE8"/><path d="M60 86 L75 79 L75 93 Z" fill="#4A9BE8"/>' +
        '<circle cx="60" cy="86" r="4.6" fill="#7FC0FF"/></g>';
      return w;
    }
    if (k === 'koala') {
      return '<g stroke="#2E8C82" stroke-width="2" stroke-linejoin="round">' +
        '<path d="M60 88 L42 80 L42 96 Z" fill="#59C2B4"/><path d="M60 88 L78 80 L78 96 Z" fill="#59C2B4"/>' +
        '<circle cx="60" cy="88" r="5" fill="#8FE0D2"/></g>' +
        '<circle cx="60" cy="89" r="2.2" fill="#FFE08A"/>';
    }
    if (k === 'otter') {
      return '<ellipse cx="60" cy="108" rx="9" ry="6.4" fill="#8FD8F4" stroke="#3E8ED0" stroke-width="2"/>' +
        '<path d="M54 106 Q60 103 66 106" fill="none" stroke="#DFF6FF" stroke-width="2" stroke-linecap="round"/>' +
        '<ellipse cx="48" cy="107" rx="5.4" ry="4.4" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="1.8"/>' +
        '<ellipse cx="72" cy="107" rx="5.4" ry="4.4" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="1.8"/>';
    }
    if (k === 'hamster') {
      return '<ellipse cx="60" cy="108" rx="6" ry="8" fill="#9A6A34" stroke="#6B4420" stroke-width="1.8"/>' +
        '<path d="M60 101 L60 115" stroke="#F6DCB0" stroke-width="2" stroke-linecap="round"/>' +
        '<ellipse cx="50" cy="108" rx="5" ry="4.4" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="1.8"/>' +
        '<ellipse cx="70" cy="108" rx="5" ry="4.4" fill="' + s.headD + '" stroke="' + s.line + '" stroke-width="1.8"/>';
    }
    if (k === 'white_tiger') {
      return '<g stroke="#7C93AE" stroke-width="3" stroke-linecap="round" fill="none">' +
        '<path d="M36 104 Q42 108 38 114 M44 101 Q50 105 46 111 M76 101 Q70 105 74 111 M84 104 Q78 108 82 114"/></g>';
    }
    if (k === 'baby_deer') {
      return '<g fill="#FFF6E4"><circle cx="42" cy="108" r="2.4"/><circle cx="50" cy="116" r="2"/><circle cx="76" cy="108" r="2.4"/><circle cx="68" cy="117" r="2"/></g>';
    }
    if (k === 'baby_dragon' || k === 'celestial_dragon' || k === 'starlight_dragon') {
      var extra = '';
      if (k === 'starlight_dragon') {
        extra += star(44, 108, 3.4, '#FFE98A', null) + star(76, 100, 2.8, '#FFD1F5', null) + sparkle(66, 116, 3.4, '#BFE8FF');
      } else if (k === 'celestial_dragon') {
        extra += '<path d="M40 108 Q48 102 56 108" fill="none" stroke="' + s.headD + '" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M64 112 Q72 106 80 112" fill="none" stroke="' + s.headD + '" stroke-width="2.2" stroke-linecap="round"/>';
      }
      return extra;
    }
    if (k === 'golden_lion') {
      return '<path d="M60 130 L84 126 Q92 124 90 118 Q86 114 82 120" fill="none" stroke="' + s.line + '" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="82" cy="119" r="5" fill="#FFE47A" stroke="' + s.line + '" stroke-width="2"/>';
    }
    return '';
  }

  /* 몸통 뒤(아래 레이어) — 날개 · 꼬리 */
  function backOf(s, uid) {
    var k = s.kind;
    var out = '';
    if (k === 'red_panda') {
      /* 줄무늬 꼬리 */
      out += '<g transform="rotate(18 92 112)">' +
        '<ellipse cx="96" cy="112" rx="17" ry="10" fill="' + s.body + '" stroke="' + s.line + '" stroke-width="2.2"/>' +
        '<path d="M88 104 Q88 120 88 120 M97 103 Q97 121 97 121 M106 106 Q106 118 106 118" fill="none" stroke="' + s.line + '" stroke-width="5" opacity=".55"/>' +
        '<ellipse cx="112" cy="111" rx="7" ry="6" fill="' + s.light + '" stroke="' + s.line + '" stroke-width="1.8"/></g>';
      return out;
    }
    if (k === 'baby_dragon' || k === 'celestial_dragon' || k === 'starlight_dragon') {
      var c1 = k === 'baby_dragon' ? '#C6B2F4' : (k === 'celestial_dragon' ? '#E4F0FF' : '#FFC9E8');
      var c2 = k === 'baby_dragon' ? '#9D82E0' : (k === 'celestial_dragon' ? '#B9D8FA' : '#C7B8FF');
      var lc = k === 'baby_dragon' ? '#4E3688' : (k === 'celestial_dragon' ? '#5C79A6' : '#5F53B8');
      out += '<g transform="translate(30 96)">' +
        '<path d="M0 0 Q-20 -8 -25 -32 Q-10 -27 -3 -16 Q-14 -27 -12 -44 Q0 -31 5 -14 Q-3 -29 3 -46 Q13 -27 11 -6 Z" fill="' + c1 + '" stroke="' + lc + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M-1 -8 Q-11 -16 -15 -28" fill="none" stroke="' + c2 + '" stroke-width="2.2" stroke-linecap="round"/></g>' +
        '<g transform="translate(90 96) scale(-1 1)">' +
        '<path d="M0 0 Q-20 -8 -25 -32 Q-10 -27 -3 -16 Q-14 -27 -12 -44 Q0 -31 5 -14 Q-3 -29 3 -46 Q13 -27 11 -6 Z" fill="' + c1 + '" stroke="' + lc + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M-1 -8 Q-11 -16 -15 -28" fill="none" stroke="' + c2 + '" stroke-width="2.2" stroke-linecap="round"/></g>';
      /* 꼬리 */
      out += '<path d="M82 126 Q102 130 106 114 Q100 118 92 116" fill="' + c1 + '" stroke="' + lc + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M104 114 L112 106 L108 116 Z" fill="' + c2 + '" stroke="' + lc + '" stroke-width="1.6" stroke-linejoin="round"/>';
      if (k === 'starlight_dragon') out += star(18, 60, 4, '#FFE98A', null) + star(102, 56, 3.4, '#BFE8FF', null);
      return out;
    }
    if (k === 'celestial_unicorn') {
      /* 천사 같은 흰 날개 + 무지개 꼬리 */
      out += '<g transform="translate(30 94)">' +
        '<path d="M0 0 Q-22 -10 -26 -36 Q-12 -30 -4 -18 Q-15 -30 -13 -48 Q0 -34 6 -16 Q-3 -32 4 -50 Q15 -30 12 -6 Z" fill="#FFFFFF" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M-1 -8 Q-12 -18 -16 -30 M2 -10 Q0 -24 -2 -36 M6 -10 Q10 -22 8 -34" fill="none" stroke="#C9B8E8" stroke-width="1.8" stroke-linecap="round"/></g>' +
        '<g transform="translate(90 94) scale(-1 1)">' +
        '<path d="M0 0 Q-22 -10 -26 -36 Q-12 -30 -4 -18 Q-15 -30 -13 -48 Q0 -34 6 -16 Q-3 -32 4 -50 Q15 -30 12 -6 Z" fill="#FFFFFF" stroke="' + s.line + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M-1 -8 Q-12 -18 -16 -30 M2 -10 Q0 -24 -2 -36 M6 -10 Q10 -22 8 -34" fill="none" stroke="#C9B8E8" stroke-width="1.8" stroke-linecap="round"/></g>';
      out += '<path d="M84 124 Q104 128 110 112 Q118 120 112 130 Q100 132 86 130 Z" fill="#FFB3D9" stroke="#C77BA8" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M88 126 Q104 130 110 118 Q115 124 111 131 Q100 132 88 130 Z" fill="#C7B3FF" opacity=".85"/>';
      return out;
    }
    if (k === 'baby_phoenix') {
      /* 불꽃 날개 */
      out += '<g transform="translate(30 98)">' +
        '<path d="M0 0 Q-18 -4 -24 -24 Q-10 -22 -4 -12 Q-14 -22 -12 -38 Q0 -26 6 -12 Q0 -24 4 -36 Q12 -22 10 -4 Z" fill="#FF9A3E" stroke="#B8420F" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M-2 -6 Q-9 -14 -12 -22" fill="none" stroke="#FFE27A" stroke-width="2.2" stroke-linecap="round"/></g>' +
        '<g transform="translate(90 98) scale(-1 1)">' +
        '<path d="M0 0 Q-18 -4 -24 -24 Q-10 -22 -4 -12 Q-14 -22 -12 -38 Q0 -26 6 -12 Q0 -24 4 -36 Q12 -22 10 -4 Z" fill="#FF9A3E" stroke="#B8420F" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M-2 -6 Q-9 -14 -12 -22" fill="none" stroke="#FFE27A" stroke-width="2.2" stroke-linecap="round"/></g>' +
        '<path d="M78 126 Q92 132 94 120 Q100 128 102 118 Q104 132 88 132 Z" fill="#FF6A2A" stroke="#B8420F" stroke-width="1.8" stroke-linejoin="round"/>';
      return out;
    }
    if (k === 'golden_lion') {
      return '';
    }
    return out;
  }

  function skinParts(skin, uid) {
    var s = SKINS[skin] || SKINS.bear;
    var hg = 'avH' + uid, bg = 'avB' + uid;
    var defs = '<defs>' +
      '<radialGradient id="' + hg + '" cx="34%" cy="24%" r="88%">' +
      '<stop offset="0" stop-color="#FFFFFF" stop-opacity=".72"/>' +
      '<stop offset=".45" stop-color="' + s.head + '"/>' +
      '<stop offset="1" stop-color="' + s.headD + '"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + bg + '" cx="38%" cy="20%" r="94%">' +
      '<stop offset="0" stop-color="' + s.light + '"/>' +
      '<stop offset=".58" stop-color="' + s.body + '"/>' +
      '<stop offset="1" stop-color="' + s.bodyD + '"/>' +
      '</radialGradient>' +
      '</defs>';
    var body = '<ellipse cx="46" cy="129" rx="8.6" ry="5" fill="' + s.bodyD + '" stroke="' + s.line + '" stroke-width="2"/>' +
      '<ellipse cx="74" cy="129" rx="8.6" ry="5" fill="' + s.bodyD + '" stroke="' + s.line + '" stroke-width="2"/>' +
      '<ellipse cx="60" cy="109" rx="27" ry="23" fill="url(#' + bg + ')" stroke="' + s.line + '" stroke-width="2.4"/>';
    if (s.kind === 'penguin') {
      body += '<ellipse cx="60" cy="112" rx="17" ry="16" fill="#FFFFFF"/>' +
        '<ellipse cx="32" cy="108" rx="7" ry="14" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(14 32 108)"/>' +
        '<ellipse cx="88" cy="108" rx="7" ry="14" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(-14 88 108)"/>';
    } else if (s.kind === 'panda') {
      body += '<ellipse cx="60" cy="113" rx="16" ry="14.5" fill="#FFFFFF"/>' +
        '<ellipse cx="31" cy="106" rx="8" ry="13" fill="#2F2F37" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(18 31 106)"/>' +
        '<ellipse cx="89" cy="106" rx="8" ry="13" fill="#2F2F37" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(-18 89 106)"/>';
    } else if (s.kind === 'chick') {
      body += '<ellipse cx="60" cy="113" rx="16" ry="14" fill="' + s.light + '" opacity=".9"/>' +
        '<ellipse cx="32" cy="108" rx="7.6" ry="13" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(16 32 108)"/>' +
        '<ellipse cx="88" cy="108" rx="7.6" ry="13" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.2" transform="rotate(-16 88 108)"/>';
    } else if (s.kind === 'sheep') {
      body += '';
    } else if (s.kind === 'owl') {
      body += '';
    } else {
      body += '<ellipse cx="60" cy="114" rx="16" ry="14.5" fill="' + s.light + '" opacity=".92"/>';
    }
    body += bodyExtraOf(s, uid);
    var head = earsOf(s, uid) +
      '<ellipse cx="60" cy="60" rx="34" ry="30" fill="url(#' + hg + ')" stroke="' + s.line + '" stroke-width="2.4"/>' +
      faceOf(s, uid);
    return { defs: defs, body: body, head: head, back: backOf(s, uid) };
  }

  /* ---------------- 얼굴 소품 ---------------- */

  function faceLayer(face, uid) {
    if (face === 'round_glasses') {
      return '<g fill="rgba(255,255,255,.22)" stroke="#6B4A2E" stroke-width="2.6">' +
        '<circle cx="47" cy="60" r="11.5"/><circle cx="73" cy="60" r="11.5"/>' +
        '</g><path d="M58.5 60 L61.5 60 M35.5 59 L26 56 M84.5 59 L94 56" fill="none" stroke="#6B4A2E" stroke-width="2.6" stroke-linecap="round"/>';
    }
    if (face === 'retro_shades') {
      return '<g>' +
        '<rect x="32" y="52" width="27" height="15" rx="7" fill="#3A2E28" stroke="#1E1612" stroke-width="2"/>' +
        '<rect x="61" y="52" width="27" height="15" rx="7" fill="#3A2E28" stroke="#1E1612" stroke-width="2"/>' +
        '<rect x="57" y="56" width="6" height="4" rx="2" fill="#3A2E28"/>' +
        '<path d="M37 56 L44 56 M66 56 L73 56" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
        '</g>';
    }
    if (face === 'heart_shades') {
      return '<g stroke="#B8304A" stroke-width="2" stroke-linejoin="round">' +
        '<path d="M47 54.5 C43.5 49 36 52.5 40 60 L47 68 L54 60 C58 52.5 50.5 49 47 54.5 Z" fill="#E8516B"/>' +
        '<path d="M73 54.5 C69.5 49 62 52.5 66 60 L73 68 L80 60 C84 52.5 76.5 49 73 54.5 Z" fill="#E8516B"/>' +
        '</g><path d="M54.5 58 L59 58 M66.5 58 L71 58" stroke="#B8304A" stroke-width="2"/>' +
        '<path d="M42 55 L45 55 M68 55 L71 55" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>';
    }
    if (face === 'blush') {
      return '<ellipse cx="35" cy="69" rx="8.2" ry="4.8" fill="#FF8FA8" opacity=".72"/>' +
        '<ellipse cx="85" cy="69" rx="8.2" ry="4.8" fill="#FF8FA8" opacity=".72"/>' +
        '<path d="M29 62.5 C27 59.5 23.5 61 25 64.5 L29 68 L33 64.5 C34.5 61 31 59.5 29 62.5 Z" fill="#FF7E9A" opacity=".85"/>' +
        '<path d="M91 62.5 C89 59.5 85.5 61 87 64.5 L91 68 L95 64.5 C96.5 61 93 59.5 91 62.5 Z" fill="#FF7E9A" opacity=".85"/>';
    }
    /* ---- v2.7.0 신규 8종 ---- */
    if (face === 'cucumber_goggles') {
      return '<g>' +
        '<path d="M26 58 L35 60 M85 60 L94 58" stroke="#3E8E4E" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="47" cy="60" r="12" fill="#9BE08A" stroke="#3E8E4E" stroke-width="3.2"/>' +
        '<circle cx="47" cy="60" r="8" fill="#D6F4C4"/>' +
        '<circle cx="44.6" cy="57.6" r="1.3" fill="#8CC47A"/><circle cx="49.2" cy="57.8" r="1.2" fill="#8CC47A"/>' +
        '<circle cx="46.6" cy="62.4" r="1.2" fill="#8CC47A"/><circle cx="50" cy="61.6" r="1" fill="#8CC47A"/>' +
        '<circle cx="73" cy="60" r="12" fill="#9BE08A" stroke="#3E8E4E" stroke-width="3.2"/>' +
        '<circle cx="73" cy="60" r="8" fill="#D6F4C4"/>' +
        '<circle cx="70.6" cy="57.6" r="1.3" fill="#8CC47A"/><circle cx="75.2" cy="57.8" r="1.2" fill="#8CC47A"/>' +
        '<circle cx="72.6" cy="62.4" r="1.2" fill="#8CC47A"/><circle cx="76" cy="61.6" r="1" fill="#8CC47A"/>' +
        '<path d="M59 60 L61 60" stroke="#3E8E4E" stroke-width="3"/>' +
        '<circle cx="38" cy="49" r="1.6" fill="#B9F0A4"/><circle cx="82" cy="49" r="1.4" fill="#D6F4C4"/>' +
        '</g>';
    }
    if (face === 'monocle_mustache') {
      return '<g>' +
        '<path d="M35 60 L20 68 Q15 74 20 82" fill="none" stroke="#E0A62A" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="47" cy="60" r="12" fill="rgba(200,236,255,.4)" stroke="#E0A62A" stroke-width="3.2"/>' +
        '<circle cx="47" cy="60" r="12" fill="none" stroke="#FFF0A8" stroke-width="1.2" opacity=".8"/>' +
        '<path d="M40 54 L44 52" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".7"/>' +
        '<g fill="#5B3A1E" stroke="#3E2A18" stroke-width="1.6" stroke-linejoin="round">' +
        '<path d="M60 70 Q48 67 43 72 Q40 77 46 78 Q51 76 54 73 Q57 73 60 72 Z"/>' +
        '<path d="M60 70 Q72 67 77 72 Q80 77 74 78 Q69 76 66 73 Q63 73 60 72 Z"/>' +
        '</g>' +
        '<path d="M60 70 Q57 74 54 73 M60 70 Q63 74 66 73" fill="none" stroke="#3E2A18" stroke-width="1.6"/>' +
        '</g>';
    }
    if (face === 'panda_sleep_mask') {
      return '<g>' +
        '<circle cx="36" cy="49" r="7" fill="#2F2F37" stroke="#1E1E24" stroke-width="1.8"/>' +
        '<circle cx="84" cy="49" r="7" fill="#2F2F37" stroke="#1E1E24" stroke-width="1.8"/>' +
        '<rect x="28" y="50" width="64" height="20" rx="10" fill="#33333C" stroke="#1E1E24" stroke-width="2"/>' +
        '<path d="M34 55 Q42 62 50 55 M70 55 Q78 62 86 55" fill="none" stroke="#C9C9D4" stroke-width="2.2" stroke-linecap="round"/>' +
        '<ellipse cx="60" cy="63" rx="5" ry="3.4" fill="#4E4E5A"/>' +
        '<path d="M59 68 L61 68" stroke="#8A8A98" stroke-width="2" stroke-linecap="round"/>' +
        '</g>';
    }
    if (face === 'blush_star_stickers') {
      return '<g>' +
        '<ellipse cx="33" cy="68" rx="8.6" ry="5" fill="#FF8FA8" opacity=".7"/>' +
        '<ellipse cx="87" cy="68" rx="8.6" ry="5" fill="#FF8FA8" opacity=".7"/>' +
        star(29, 58, 5, '#FFE066', '#E0A62A') + star(91, 58, 5, '#FFE066', '#E0A62A') +
        star(36, 76, 3.4, '#FFF3B0', '#E0A62A') + star(84, 76, 3.4, '#FFF3B0', '#E0A62A') +
        sparkle(60, 44, 4.4, '#FF9ED0') + sparkle(20, 68, 3, '#FFE066') + sparkle(100, 68, 3, '#FFE066') +
        '<path d="M26 63 L29 61 M91 63 L94 61" stroke="#FF7E9A" stroke-width="1.8" stroke-linecap="round"/>' +
        '</g>';
    }
    if (face === 'lobster_sunglasses') {
      return '<g>' +
        '<path d="M33 53 Q28 40 36 36 Q42 38 41 46 Q38 42 35 44 Q35 49 39 53 Z" fill="#E84D4D" stroke="#8E2424" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M87 53 Q92 40 84 36 Q78 38 79 46 Q82 42 85 44 Q85 49 81 53 Z" fill="#E84D4D" stroke="#8E2424" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<rect x="30" y="50" width="30" height="19" rx="8" fill="#E8383E" stroke="#E8B23A" stroke-width="2.6"/>' +
        '<rect x="60" y="50" width="30" height="19" rx="8" fill="#E8383E" stroke="#E8B23A" stroke-width="2.6"/>' +
        '<rect x="56" y="56" width="8" height="5" rx="2" fill="#FFD24C" stroke="#B9824F" stroke-width="1.4"/>' +
        '<path d="M35 56 Q40 53 46 55" fill="none" stroke="#FF9B9B" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        '<path d="M65 56 Q70 53 76 55" fill="none" stroke="#FF9B9B" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        '<circle cx="26" cy="50" r="2.2" fill="#FFD24C"/><circle cx="94" cy="50" r="2.2" fill="#FFD24C"/>' +
        '</g>';
    }
    if (face === 'pixel_shades') {
      var pg = 'avPx' + uid;
      return '<defs><linearGradient id="' + pg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF0A8"/><stop offset=".55" stop-color="#FFD24C"/><stop offset="1" stop-color="#D99A1C"/></linearGradient></defs>' +
        '<g fill="url(#' + pg + ')" stroke="#8A5A12" stroke-width="1.6" shape-rendering="crispEdges">' +
        '<rect x="28" y="52" width="28" height="6"/><rect x="30" y="58" width="26" height="6"/><rect x="32" y="64" width="22" height="5"/>' +
        '<rect x="64" y="52" width="28" height="6"/><rect x="64" y="58" width="26" height="6"/><rect x="66" y="64" width="22" height="5"/>' +
        '<rect x="56" y="55" width="8" height="4"/>' +
        '<rect x="24" y="50" width="4" height="4"/><rect x="92" y="50" width="4" height="4"/>' +
        '</g>' +
        '<g fill="#FFFFFF" opacity=".75"><rect x="34" y="53" width="8" height="2.4"/><rect x="70" y="53" width="8" height="2.4"/></g>' +
        sparkle(38, 45, 3.4, '#FFF7CF') + sparkle(84, 45, 3, '#FFF7CF');
    }
    if (face === 'heart_ruby_glasses') {
      var rg = 'avRb' + uid;
      return '<defs><radialGradient id="' + rg + '" cx="35%" cy="30%" r="80%">' +
        '<stop offset="0" stop-color="#FF8FA8"/><stop offset=".5" stop-color="#E8284E"/><stop offset="1" stop-color="#9E1230"/></radialGradient></defs>' +
        '<g>' +
        '<path d="M30 58 L18 52 M29 60 L18 58 M90 58 L102 52 M91 60 L102 58" stroke="#E0A62A" stroke-width="2.8" stroke-linecap="round"/>' +
        '<path d="' + heartPath(47, 61, 11.5) + '" fill="url(#' + rg + ')" stroke="#E8B23A" stroke-width="3"/>' +
        '<path d="' + heartPath(73, 61, 11.5) + '" fill="url(#' + rg + ')" stroke="#E8B23A" stroke-width="3"/>' +
        '<path d="M57 59 Q60 56 63 59" fill="none" stroke="#E8B23A" stroke-width="2.6"/>' +
        '<path d="M41 58 Q44 54 48 55" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>' +
        '<path d="M67 58 Q70 54 74 55" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>' +
        '</g>';
    }
    if (face === 'diamond_pacifier') {
      var dg = 'avDm' + uid;
      return '<defs><linearGradient id="' + dg + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#BFE8FF"/><stop offset="1" stop-color="#6FB8F0"/></linearGradient></defs>' +
        '<g>' +
        '<circle cx="60" cy="79" r="8" fill="none" stroke="#E0A62A" stroke-width="3.2"/>' +
        '<ellipse cx="60" cy="71" rx="13" ry="7.4" fill="#FFE08A" stroke="#B9824F" stroke-width="2"/>' +
        '<path d="M60 59 L71 67 L60 77 L49 67 Z" fill="url(#' + dg + ')" stroke="#3E8ED0" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M60 59 L60 77 M49 67 L71 67" stroke="#FFFFFF" stroke-width="1.4" opacity=".75"/>' +
        '<path d="M53 64 L57 62" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>' +
        sparkle(44, 60, 3, '#FFFFFF') + sparkle(78, 63, 2.6, '#FFE98A') +
        '</g>';
    }
    return '';
  }

  /* ---------------- 머리 소품 (모자) ---------------- */

  function hatLayer(hat, uid) {
    if (hat === 'gold_crown') {
      var gg = 'avG' + uid;
      return '<defs><linearGradient id="' + gg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF0A8"/><stop offset=".55" stop-color="#F7C948"/><stop offset="1" stop-color="#D99A1C"/>' +
        '</linearGradient></defs>' +
        '<path d="M35 35 L33 14 L47 25 L60 8 L73 25 L87 14 L85 35 Z" fill="url(#' + gg + ')" stroke="#A66C0E" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<rect x="35" y="31" width="50" height="8" rx="3.6" fill="#F7C948" stroke="#A66C0E" stroke-width="2.4"/>' +
        '<circle cx="33" cy="13" r="3" fill="#FFE47A" stroke="#A66C0E" stroke-width="1.6"/>' +
        '<circle cx="60" cy="7" r="3.2" fill="#FFE47A" stroke="#A66C0E" stroke-width="1.6"/>' +
        '<circle cx="87" cy="13" r="3" fill="#FFE47A" stroke="#A66C0E" stroke-width="1.6"/>' +
        '<circle cx="45" cy="35" r="2.6" fill="#E8516B"/><circle cx="60" cy="35" r="2.6" fill="#4A9BE8"/><circle cx="75" cy="35" r="2.6" fill="#4BC07A"/>';
    }
    if (hat === 'cherry_ribbon') {
      return '<g transform="translate(86 22) rotate(16)">' +
        '<path d="M0 0 C-8 -8 -16 -4 -15 2 C-14 9 -5 8 0 2 Z" fill="#E84D63" stroke="#8E2434" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M0 0 C8 -8 16 -4 15 2 C14 9 5 8 0 2 Z" fill="#E84D63" stroke="#8E2434" stroke-width="2" stroke-linejoin="round"/>' +
        '<ellipse cx="0" cy="2" rx="4.2" ry="4.6" fill="#FF6B81" stroke="#8E2434" stroke-width="2"/>' +
        '</g>' +
        '<path d="M84 28 Q82 38 78 44 M88 28 Q90 36 93 42" fill="none" stroke="#4E8B3A" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="77" cy="46" r="5.4" fill="#E23E52" stroke="#8E2434" stroke-width="1.8"/>' +
        '<circle cx="93" cy="44" r="5.4" fill="#E23E52" stroke="#8E2434" stroke-width="1.8"/>' +
        '<circle cx="75.4" cy="44.2" r="1.5" fill="#FFFFFF" opacity=".8"/><circle cx="91.4" cy="42.2" r="1.5" fill="#FFFFFF" opacity=".8"/>';
    }
    if (hat === 'party_hat') {
      var cp = 'avPC' + uid;
      return '<defs><clipPath id="' + cp + '"><path d="M41 35 L60 2 L79 35 Z"/></clipPath></defs>' +
        '<path d="M41 35 L60 2 L79 35 Z" fill="#FFD66B" stroke="#B9824F" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<g clip-path="url(#' + cp + ')"><path d="M38 22 L78 34 M44 10 L80 24 M48 4 L74 14" stroke="#F58F9B" stroke-width="6"/>' +
        '<path d="M50 36 L82 21 M44 24 L66 36" stroke="#8FD3F4" stroke-width="5"/></g>' +
        '<path d="M41 35 L79 35" stroke="#B9824F" stroke-width="2.4"/>' +
        '<circle cx="60" cy="3.5" r="5.6" fill="#FFFFFF" stroke="#B9824F" stroke-width="2"/>';
    }
    if (hat === 'beret') {
      return '<g transform="rotate(-12 58 16)">' +
        '<ellipse cx="58" cy="17" rx="27" ry="11" fill="#E8695A" stroke="#A63A2E" stroke-width="2.4"/>' +
        '<path d="M36 21 Q58 28 80 21" fill="none" stroke="#A63A2E" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M56 6 Q58 2 61 4" fill="none" stroke="#A63A2E" stroke-width="2.6" stroke-linecap="round"/>' +
        '</g>';
    }
    if (hat === 'headphones') {
      return '<path d="M22 60 Q21 14 60 14 Q99 14 98 60" fill="none" stroke="#4A4F66" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M22 60 Q21 18 60 18 Q99 18 98 60" fill="none" stroke="#8D96B8" stroke-width="2.2" stroke-linecap="round"/>' +
        '<rect x="14" y="48" width="15" height="27" rx="7" fill="#6B7390" stroke="#3A3F55" stroke-width="2.2"/>' +
        '<rect x="91" y="48" width="15" height="27" rx="7" fill="#6B7390" stroke="#3A3F55" stroke-width="2.2"/>' +
        '<rect x="18" y="53" width="7" height="17" rx="3.5" fill="#F58F9B"/>' +
        '<rect x="95" y="53" width="7" height="17" rx="3.5" fill="#F58F9B"/>';
    }
    if (hat === 'angel_halo') {
      return '<ellipse cx="60" cy="7.5" rx="22" ry="6.4" fill="none" stroke="#FFE27A" stroke-width="9" opacity=".35"/>' +
        '<ellipse cx="60" cy="7.5" rx="22" ry="6.4" fill="none" stroke="#FFD24C" stroke-width="4.6"/>' +
        '<ellipse cx="60" cy="7.5" rx="22" ry="6.4" fill="none" stroke="#FFF7CF" stroke-width="1.6"/>' +
        star(30, 18, 4.2, '#FFE27A', null) + star(91, 20, 3.6, '#FFE27A', null);
    }
    /* ---- v2.7.0 신규 모자 7종 ---- */
    if (hat === 'gold_banana_hat') {
      var bng = 'avBn' + uid;
      return '<defs><linearGradient id="' + bng + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF6A8"/><stop offset=".5" stop-color="#FFE24C"/><stop offset="1" stop-color="#E8B020"/></linearGradient></defs>' +
        '<g>' +
        /* 껍질 벗겨진 3갈래 */
        '<path d="M40 28 Q34 10 44 4 Q46 14 52 20 Z" fill="#F2D34E" stroke="#B98A14" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M60 22 Q60 8 68 2 Q72 12 70 22 Z" fill="#F2D34E" stroke="#B98A14" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M80 28 Q86 10 76 4 Q74 14 68 20 Z" fill="#F2D34E" stroke="#B98A14" stroke-width="2" stroke-linejoin="round"/>' +
        /* 바나나 몸통 — 머리에 얹힌 곡선 */
        '<path d="M24 36 Q28 10 60 8 Q92 10 96 36 Q86 20 60 19 Q34 20 24 36 Z" fill="url(#' + bng + ')" stroke="#B98A14" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M32 26 Q44 15 60 15" fill="none" stroke="#FFFBD0" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        '<circle cx="60" cy="9" r="4" fill="#FFF6C4" stroke="#B98A14" stroke-width="1.8"/>' +
        sparkle(26, 32, 3.4, '#FFFBD0') + sparkle(94, 30, 3.4, '#FFFBD0') +
        '</g>';
    }
    if (hat === 'chicken_crown') {
      var ckg = 'avCk' + uid;
      return '<defs><linearGradient id="' + ckg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFE28A"/><stop offset=".5" stop-color="#F2B23A"/><stop offset="1" stop-color="#C97A1C"/></linearGradient></defs>' +
        '<g>' +
        /* 닭다리 튀김 (왕관 위) */
        '<ellipse cx="52" cy="16" rx="19" ry="13" fill="url(#' + ckg + ')" stroke="#8A4E12" stroke-width="2.4"/>' +
        '<path d="M38 14 Q46 8 56 10 M40 20 Q50 24 60 20" fill="none" stroke="#FFE9A8" stroke-width="2" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M68 14 L78 10" stroke="#FFF6E0" stroke-width="6" stroke-linecap="round"/>' +
        '<circle cx="80" cy="9" r="4.2" fill="#FFF6E0" stroke="#B98A5A" stroke-width="1.8"/>' +
        '<circle cx="85" cy="14" r="3.8" fill="#FFF6E0" stroke="#B98A5A" stroke-width="1.8"/>' +
        /* 금 왕관 */
        '<path d="M30 38 L30 24 L40 31 L48 20 L56 31 L64 20 L72 31 L80 20 L90 38 Z" fill="#FFD24C" stroke="#A66C0E" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<rect x="30" y="35" width="60" height="8" rx="3.6" fill="#F7C948" stroke="#A66C0E" stroke-width="2.2"/>' +
        '<circle cx="42" cy="39" r="2.6" fill="#E8516B"/><circle cx="60" cy="39" r="2.6" fill="#4A9BE8"/><circle cx="78" cy="39" r="2.6" fill="#4BC07A"/>' +
        '</g>';
    }
    if (hat === 'sushi_salmon_hat') {
      return '<g>' +
        /* 밥 */
        '<rect x="34" y="24" width="52" height="20" rx="9" fill="#FFFFFF" stroke="#C9B9A4" stroke-width="2.4"/>' +
        '<path d="M42 34 Q46 30 50 34 M58 34 Q62 30 66 34 M74 34 Q78 30 82 34" fill="none" stroke="#E4D8C8" stroke-width="2" stroke-linecap="round"/>' +
        /* 연어 */
        '<path d="M32 26 Q32 10 60 10 Q88 10 88 26 Q74 30 60 30 Q46 30 32 26 Z" fill="#FF8A5E" stroke="#C94E2A" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M42 16 Q46 20 44 26 M54 12 Q58 18 56 27 M68 12 Q72 18 70 27 M80 16 Q82 21 78 26" fill="none" stroke="#FFD3C0" stroke-width="3" stroke-linecap="round"/>' +
        /* 김 밴드 */
        '<rect x="52" y="10" width="14" height="34" rx="3" fill="#2E4A3A" stroke="#1E3228" stroke-width="2"/>' +
        /* 연어알 */
        '<circle cx="60" cy="14" r="3" fill="#FF7A3E" stroke="#C94E2A" stroke-width="1.2"/>' +
        '<circle cx="57" cy="12.4" r="2.2" fill="#FFA26E"/><circle cx="63" cy="12.4" r="2.2" fill="#FFA26E"/>' +
        '<path d="M84 20 L94 12 L90 24 Z" fill="#EFE4D0" stroke="#B98A5A" stroke-width="1.6"/>' +
        '</g>';
    }
    if (hat === 'croissant_hat') {
      var crg = 'avCr' + uid;
      return '<defs><linearGradient id="' + crg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFD98A"/><stop offset=".55" stop-color="#E8A44A"/><stop offset="1" stop-color="#B9742A"/></linearGradient></defs>' +
        '<g>' +
        '<path d="M22 34 Q20 14 44 8 Q60 2 76 8 Q100 14 98 34 Q88 22 76 20 Q60 16 44 20 Q32 22 22 34 Z" fill="url(#' + crg + ')" stroke="#8A5216" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M38 12 Q34 20 36 26 M52 8 Q50 16 52 22 M68 8 Q70 16 68 22 M82 12 Q86 20 84 26" fill="none" stroke="#B9742A" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M28 28 Q28 18 40 14" fill="none" stroke="#FFF0C8" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>' +
        /* 작은 왕관 장식 */
        '<path d="M50 12 L50 3 L55 7 L60 1 L65 7 L70 3 L70 12 Z" fill="#FFD24C" stroke="#A66C0E" stroke-width="1.8" stroke-linejoin="round"/>' +
        '</g>';
    }
    if (hat === 'baroque_wig') {
      var wg = 'avWg' + uid;
      return '<defs><radialGradient id="' + wg + '" cx="40%" cy="30%" r="80%">' +
        '<stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#E8E4EA"/><stop offset="1" stop-color="#B9B4C2"/></radialGradient></defs>' +
        '<g fill="url(#' + wg + ')" stroke="#8A8494" stroke-width="2.2">' +
        /* 양옆 큰 곱슬 가발 */
        '<circle cx="24" cy="46" r="14"/><circle cx="20" cy="62" r="13"/><circle cx="24" cy="78" r="12"/><circle cx="32" cy="90" r="10"/>' +
        '<circle cx="96" cy="46" r="14"/><circle cx="100" cy="62" r="13"/><circle cx="96" cy="78" r="12"/><circle cx="88" cy="90" r="10"/>' +
        /* 위쪽 곱슬 */
        '<circle cx="40" cy="20" r="12"/><circle cx="60" cy="14" r="13"/><circle cx="80" cy="20" r="12"/>' +
        '</g>' +
        '<path d="M30 46 Q34 30 48 30 M90 46 Q86 30 72 30" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        /* 작은 금 서클릿 */
        '<path d="M42 22 L58 14 L78 22" fill="none" stroke="#E0A62A" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="60" cy="13" r="4.4" fill="#E8516B" stroke="#E0A62A" stroke-width="1.8"/>' +
        '<circle cx="42" cy="22" r="3" fill="#FFE47A" stroke="#C99A2A" stroke-width="1.4"/><circle cx="78" cy="22" r="3" fill="#FFE47A" stroke="#C99A2A" stroke-width="1.4"/>';
    }
    if (hat === 'strawberry_beret') {
      var sbg = 'avSb' + uid;
      return '<defs><linearGradient id="' + sbg + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#FF7A8A"/><stop offset=".6" stop-color="#E83E56"/><stop offset="1" stop-color="#B8203A"/></linearGradient></defs>' +
        '<g transform="rotate(-8 60 22)">' +
        '<path d="M26 34 Q24 12 52 8 Q60 6 68 8 Q96 12 94 34 Q82 26 60 26 Q38 26 26 34 Z" fill="url(#' + sbg + ')" stroke="#8E1E30" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<ellipse cx="42" cy="20" rx="2" ry="2.8" fill="#FFE08A"/><ellipse cx="56" cy="15" rx="2" ry="2.8" fill="#FFE08A"/>' +
        '<ellipse cx="70" cy="16" rx="2" ry="2.8" fill="#FFE08A"/><ellipse cx="82" cy="22" rx="2" ry="2.8" fill="#FFE08A"/>' +
        '<ellipse cx="48" cy="27" rx="1.8" ry="2.4" fill="#FFE08A"/><ellipse cx="66" cy="26" rx="1.8" ry="2.4" fill="#FFE08A"/>' +
        '<path d="M34 20 Q44 12 58 11" fill="none" stroke="#FFC2CC" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        /* 딸기 꼭지 */
        '<path d="M60 8 L52 1 L58 6 L60 0 L62 6 L68 1 Z" fill="#4E9A3A" stroke="#2E6E22" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<circle cx="60" cy="8" r="3" fill="#5FB04A" stroke="#2E6E22" stroke-width="1.6"/>' +
        '</g>';
    }
    if (hat === 'royal_wizard_hat') {
      var wzg = 'avWz' + uid;
      return '<defs><linearGradient id="' + wzg + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#9A6BE8"/><stop offset=".55" stop-color="#6B3FC4"/><stop offset="1" stop-color="#43208C"/></linearGradient></defs>' +
        '<g>' +
        '<path d="M38 36 Q40 16 44 10 Q50 2 58 1 Q72 2 76 14 Q84 24 86 36 Z" fill="url(#' + wzg + ')" stroke="#E0A62A" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<ellipse cx="60" cy="38" rx="38" ry="8" fill="#5A2FA8" stroke="#E0A62A" stroke-width="2.6"/>' +
        '<path d="M36 33 Q60 27 84 33 L85 38 Q60 32 36 38 Z" fill="#FFD24C" stroke="#B9824F" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<rect x="56" y="30" width="8" height="9" rx="2" fill="#FFE47A" stroke="#B9824F" stroke-width="1.6"/>' +
        star(54, 18, 4.4, '#FFE98A', null) + star(72, 24, 3.2, '#FFE98A', null) + star(64, 11, 2.6, '#FFFFFF', null) +
        '<path d="M66 16 A4.4 4.4 0 1 0 66 24 A3.4 3.4 0 1 1 66 16 Z" fill="#FFE98A"/>' +
        sparkle(46, 26, 3.2, '#FFF7CF') + sparkle(78, 32, 3, '#FFF7CF') +
        '</g>';
    }
    return '';
  }

  /* ---------------- 목 소품 · 효과 ---------------- */

  function accLayer(acc, uid) {
    if (acc === 'bowtie') {
      return '<g stroke="#A63A2E" stroke-width="2.2" stroke-linejoin="round">' +
        '<path d="M60 88 L40 78 L40 98 Z" fill="#E8695A"/>' +
        '<path d="M60 88 L80 78 L80 98 Z" fill="#E8695A"/>' +
        '<circle cx="60" cy="88" r="5.4" fill="#F58F9B"/></g>';
    }
    if (acc === 'check_scarf') {
      var sc = 'avSC' + uid;
      return '<defs><clipPath id="' + sc + '"><rect x="34" y="83" width="52" height="14" rx="7"/></clipPath></defs>' +
        '<rect x="34" y="83" width="52" height="14" rx="7" fill="#F6DCB9" stroke="#B98A5A" stroke-width="2.2"/>' +
        '<g clip-path="url(#' + sc + ')"><path d="M34 89.5 L86 89.5" stroke="#E8695A" stroke-width="3.4"/>' +
        '<path d="M48 83 L48 97 M68 83 L68 97" stroke="#E8695A" stroke-width="3.4"/>' +
        '<path d="M58 83 L58 97 M78 83 L78 97" stroke="#B98A5A" stroke-width="1.6" opacity=".55"/></g>' +
        '<path d="M73 90 L88 90 L88 113 Q88 118 83 118 L78 118 Q73 118 73 113 Z" fill="#F6DCB9" stroke="#B98A5A" stroke-width="2.2"/>' +
        '<path d="M73 98 L88 98 M73 106 L88 106" stroke="#E8695A" stroke-width="3.2"/>' +
        '<path d="M76 118 L76 122 M80 118 L80 123 M84 118 L84 122" stroke="#B98A5A" stroke-width="2" stroke-linecap="round"/>';
    }
    /* ---- v2.7.0 신규 효과 6종 (앞/주변) ---- */
    if (acc === 'gold_rubber_duck') {
      return '<g transform="translate(8 92) scale(.62)">' +
        '<ellipse cx="26" cy="48" rx="22" ry="7" fill="#FFFFFF" stroke="#C9D6E8" stroke-width="2" opacity=".95"/>' +
        '<ellipse cx="26" cy="36" rx="18" ry="12" fill="#FFD24C" stroke="#B9824F" stroke-width="2.4"/>' +
        '<circle cx="30" cy="22" r="11" fill="#FFE08A" stroke="#B9824F" stroke-width="2.4"/>' +
        '<path d="M38 22 L48 25 L38 29 Z" fill="#F28A3A" stroke="#B9541E" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<circle cx="31" cy="19" r="2.2" fill="#3A2A1E"/>' +
        '<path d="M22 12 L22 3 L27 7 L31 1 L35 7 L40 3 L40 12 Z" fill="#FFE47A" stroke="#A66C0E" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M10 36 Q24 32 34 40" fill="none" stroke="#FFF0A8" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        '<circle cx="24" cy="33" r="2" fill="#3A2A1E"/>' +
        '</g>';
    }
    if (acc === 'golden_spoon') {
      return '<g transform="rotate(24 100 84)">' +
        '<rect x="96" y="62" width="7" height="60" rx="3.5" fill="#FFD24C" stroke="#A66C0E" stroke-width="2"/>' +
        '<ellipse cx="99.5" cy="52" rx="12" ry="16" fill="#FFE08A" stroke="#A66C0E" stroke-width="2.2"/>' +
        '<ellipse cx="99.5" cy="52" rx="6.6" ry="10" fill="#FFF6CC"/>' +
        '<circle cx="99.5" cy="88" r="4.2" fill="#E8516B" stroke="#A66C0E" stroke-width="1.4"/>' +
        sparkle(106, 36, 4, '#FFF7CF') +
        '</g>';
    }
    if (acc === 'trophy_confetti') {
      var tg = 'avTp' + uid;
      return '<defs><linearGradient id="' + tg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF0A8"/><stop offset=".55" stop-color="#FFD24C"/><stop offset="1" stop-color="#C98A1C"/></linearGradient></defs>' +
        '<g transform="translate(84 86) scale(.9)">' +
        '<path d="M-12 2 Q-26 0 -24 14 Q-20 24 -8 22" fill="none" stroke="#E0A62A" stroke-width="3.4"/>' +
        '<path d="M12 2 Q26 0 24 14 Q20 24 8 22" fill="none" stroke="#E0A62A" stroke-width="3.4"/>' +
        '<path d="M-14 0 L14 0 L11 20 Q0 30 -11 20 Z" fill="url(#' + tg + ')" stroke="#A66C0E" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<rect x="-3" y="26" width="6" height="9" fill="#E0A62A" stroke="#A66C0E" stroke-width="1.8"/>' +
        '<rect x="-12" y="34" width="24" height="6" rx="2.4" fill="#FFD24C" stroke="#A66C0E" stroke-width="2"/>' +
        star(0, 11, 5, '#FFFFFF', '#C99A2A') +
        '<circle cx="-20" cy="-8" r="2.4" fill="#FF7A8A"/><circle cx="18" cy="-12" r="2.6" fill="#7FC0FF"/><circle cx="24" cy="2" r="2.2" fill="#8FE08A"/>' +
        '<path d="M-24 -14 L-16 -8 M22 -18 L14 -10" stroke="#FFE066" stroke-width="2.4" stroke-linecap="round"/>' +
        '</g>';
    }
    if (acc === 'gold_taiyaki_halo') {
      return '<g transform="translate(60 6)">' +
        '<ellipse cx="0" cy="0" rx="20" ry="5.4" fill="none" stroke="#FFE27A" stroke-width="5.4" opacity=".4"/>' +
        '<ellipse cx="0" cy="0" rx="20" ry="5.4" fill="none" stroke="#FFD24C" stroke-width="3"/>' +
        '<g transform="translate(0 12)">' +
        '<path d="M-18 0 Q-14 -8 -4 -8 Q10 -8 16 -2 L26 -6 L24 2 L26 10 L16 6 Q10 12 -4 12 Q-14 12 -18 4 Z" fill="#FFD24C" stroke="#A66C0E" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="26" cy="-3" r="1.6" fill="#3A2A1E"/><circle cx="26" cy="7" r="1.6" fill="#3A2A1E"/>' +
        '<path d="M-8 -4 Q-4 0 -8 4 M0 -5 Q4 0 0 5 M8 -4 Q12 0 8 4" fill="none" stroke="#C98A1C" stroke-width="1.8" stroke-linecap="round"/>' +
        '</g>' +
        sparkle(-28, -4, 3.4, '#FFF7CF') + sparkle(30, 12, 3, '#FFF7CF') +
        '</g>';
    }
    if (acc === 'jeweled_boba_aura') {
      return '<g transform="translate(6 84) scale(.66)">' +
        '<circle cx="30" cy="30" r="28" fill="#FFE3F6" opacity=".35"/>' +
        '<path d="M10 12 L50 12 L45 54 Q44 60 38 60 L22 60 Q16 60 15 54 Z" fill="#FFE0B8" stroke="#B9824F" stroke-width="2.4"/>' +
        '<path d="M10 20 L50 20 L49 32 L11 32 Z" fill="#C99A6A" stroke="#8A5E32" stroke-width="1.8"/>' +
        '<rect x="30" y="-8" width="7" height="34" rx="3.5" fill="#FF8FC7" stroke="#B85A8E" stroke-width="1.8" transform="rotate(12 33 10)"/>' +
        '<circle cx="22" cy="52" r="4.4" fill="#5B3A1E"/><circle cx="33" cy="54" r="4.4" fill="#5B3A1E"/><circle cx="27" cy="45" r="4" fill="#5B3A1E"/>' +
        '<path d="M14 40 L20 36" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>' +
        '<circle cx="44" cy="42" r="3" fill="#7FE0FF" stroke="#3E8ED0" stroke-width="1.2"/>' +
        '<circle cx="8" cy="46" r="2.6" fill="#FF9ED0" stroke="#C77BA8" stroke-width="1.2"/>' +
        sparkle(6, 10, 4, '#FFE98A') + sparkle(52, 26, 3.4, '#FFFFFF') + star(38, 6, 3, '#FFD1F5', null) +
        '</g>';
    }
    if (acc === 'money_rain') {
      var rain = '';
      var bills = [[18, 16, -18], [98, 26, 16], [12, 70, 12], [106, 76, -14], [24, 112, -10], [96, 110, 14]];
      for (var bi = 0; bi < bills.length; bi++) {
        var bx = bills[bi][0], by = bills[bi][1], br = bills[bi][2];
        rain += '<g transform="translate(' + bx + ' ' + by + ') rotate(' + br + ')">' +
          '<rect x="-11" y="-6" width="22" height="12" rx="2.4" fill="#8FE0A8" stroke="#2E8C52" stroke-width="1.8"/>' +
          '<rect x="-8" y="-3.4" width="16" height="6.8" rx="1.4" fill="none" stroke="#2E8C52" stroke-width="1.1"/>' +
          '<circle cx="0" cy="0" r="2.4" fill="#2E8C52"/>' +
          '</g>';
      }
      var coins = [[34, 8, 4.6], [84, 10, 4.2], [30, 44, 4], [92, 52, 4.4], [34, 86, 3.8], [88, 96, 4], [60, 120, 4.2], [42, 126, 3.4]];
      for (var ci = 0; ci < coins.length; ci++) {
        rain += '<circle cx="' + coins[ci][0] + '" cy="' + coins[ci][1] + '" r="' + coins[ci][2] + '" fill="#FFD24C" stroke="#B9824F" stroke-width="1.4"/>' +
          '<circle cx="' + coins[ci][0] + '" cy="' + coins[ci][1] + '" r="' + (coins[ci][2] * 0.5) + '" fill="none" stroke="#FFF0A8" stroke-width="1.1"/>';
      }
      rain += sparkle(58, 30, 3.4, '#FFF7CF') + sparkle(70, 76, 3, '#FFF7CF') + sparkle(20, 96, 2.8, '#FFE98A');
      return rain;
    }
    return '';
  }

  function backLayer(acc, uid) {
    if (acc === 'sparkle_aura') {
      return '<circle cx="60" cy="70" r="58" fill="url(#avGl' + uid + ')"/>' +
        star(18, 22, 8, '#FFE066', '#F2B93B') + star(103, 32, 6.5, '#FFE066', '#F2B93B') +
        star(24, 94, 5.5, '#FFF3B0', '#F2B93B') + star(99, 98, 6.5, '#FFE066', '#F2B93B') +
        star(12, 62, 4.2, '#FFF3B0', '#F2B93B') + star(108, 68, 4.2, '#FFF3B0', '#F2B93B');
    }
    if (acc === 'cherry_blossom') {
      return flower(14, 24, 10, '#FFC2D4', '#FFE08A') + flower(105, 26, 9, '#FFC2D4', '#FFE08A') +
        flower(17, 104, 8.5, '#FFD3E0', '#FFE08A') + flower(104, 106, 9.5, '#FFC2D4', '#FFE08A') +
        '<ellipse cx="30" cy="12" rx="4.4" ry="2.6" fill="#FFC2D4" transform="rotate(-24 30 12)"/>' +
        '<ellipse cx="92" cy="12" rx="4.2" ry="2.5" fill="#FFD3E0" transform="rotate(22 92 12)"/>' +
        '<ellipse cx="8" cy="76" rx="4" ry="2.3" fill="#FFD3E0" transform="rotate(40 8 76)"/>' +
        '<ellipse cx="111" cy="50" rx="4" ry="2.3" fill="#FFC2D4" transform="rotate(-38 111 50)"/>';
    }
    /* ---- v2.7.0 신규 효과 3종 (뒤/오라) ---- */
    if (acc === 'tiny_angel_wings') {
      var w = '<path d="M34 92 Q10 82 6 56 Q22 62 30 74 Q18 60 22 42 Q36 58 40 78 Q34 60 40 46 Q50 64 48 88 Z" fill="#FFFFFF" stroke="#B9C6DC" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M28 80 Q16 70 14 58 M32 76 Q28 62 30 52 M36 80 Q36 68 38 58" fill="none" stroke="#D6E0F0" stroke-width="1.8" stroke-linecap="round"/>';
      return '<g>' + w +
        '<g transform="translate(120 0) scale(-1 1)">' + w + '</g>' +
        '<ellipse cx="60" cy="18" rx="18" ry="5" fill="none" stroke="#FFE27A" stroke-width="4" opacity=".85"/>' +
        sparkle(16, 36, 4, '#FFF7CF') + sparkle(104, 40, 3.6, '#FFF7CF') + '</g>';
    }
    if (acc === 'rainbow_star_trail') {
      var rb = 'avRbw' + uid;
      return '<defs><linearGradient id="' + rb + '" x1="0" y1="1" x2="1" y2="0">' +
        '<stop offset="0" stop-color="#FF7A8A"/><stop offset=".3" stop-color="#FFB24C"/><stop offset=".55" stop-color="#FFE24C"/>' +
        '<stop offset=".75" stop-color="#6FE08A"/><stop offset="1" stop-color="#6FB8FF"/></linearGradient></defs>' +
        '<g fill="none" stroke="url(#' + rb + ')" stroke-linecap="round">' +
        '<path d="M8 132 Q0 54 44 16 Q60 2 76 16 Q120 54 112 132" stroke-width="9" opacity=".9"/>' +
        '<path d="M16 132 Q10 62 48 26 Q60 15 72 26 Q110 62 104 132" stroke-width="5" opacity=".55"/>' +
        '</g>' +
        star(28, 46, 6, '#FFE98A', '#E0A62A') + star(92, 44, 5.4, '#FFD1F5', '#C77BA8') +
        star(14, 80, 4.4, '#BFE8FF', '#5C9AD8') + star(106, 84, 4.4, '#FFE98A', '#E0A62A') +
        sparkle(44, 12, 4.6, '#FFFFFF') + sparkle(80, 24, 3.6, '#FFFFFF') + sparkle(60, 60, 3.2, '#FFF7CF');
    }
    if (acc === 'galaxy_pearl_rings') {
      var gg2 = 'avGlx' + uid;
      return '<defs><radialGradient id="' + gg2 + '" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0" stop-color="#B9A8FF" stop-opacity=".45"/><stop offset=".7" stop-color="#7C6BE0" stop-opacity=".16"/>' +
        '<stop offset="1" stop-color="#7C6BE0" stop-opacity="0"/></radialGradient></defs>' +
        '<circle cx="60" cy="70" r="60" fill="url(#' + gg2 + ')"/>' +
        '<g fill="none" stroke="#C9B8FF" stroke-width="2.2" opacity=".8">' +
        '<ellipse cx="60" cy="70" rx="54" ry="16" transform="rotate(-24 60 70)"/>' +
        '<ellipse cx="60" cy="70" rx="50" ry="14" transform="rotate(28 60 70)" stroke="#8FD3F4"/>' +
        '<ellipse cx="60" cy="70" rx="40" ry="11" transform="rotate(-68 60 70)" stroke="#FFB3D9"/>' +
        '</g>' +
        /* 진주 & 행성 */
        '<circle cx="16" cy="40" r="5" fill="#FFF6E8" stroke="#D9BE99" stroke-width="1.4"/>' +
        '<circle cx="104" cy="44" r="4.4" fill="#FFF6E8" stroke="#D9BE99" stroke-width="1.4"/>' +
        '<circle cx="98" cy="100" r="5" fill="#BFE8FF" stroke="#5C9AD8" stroke-width="1.4"/>' +
        '<circle cx="20" cy="102" r="5.6" fill="#FFD1F5" stroke="#C77BA8" stroke-width="1.4"/>' +
        '<circle cx="64" cy="8" r="4.2" fill="#FFE98A" stroke="#C99A2A" stroke-width="1.4"/>' +
        '<ellipse cx="64" cy="8" rx="8" ry="2.4" fill="none" stroke="#FFE98A" stroke-width="1.6" transform="rotate(-18 64 8)"/>' +
        star(36, 20, 4.4, '#FFE98A', null) + star(88, 22, 3.4, '#FFFFFF', null) + star(10, 72, 3, '#BFE8FF', null) +
        sparkle(110, 70, 3.6, '#FFFFFF') + sparkle(44, 114, 3, '#FFD1F5');
    }
    return '';
  }

  function backDefs(acc, uid) {
    if (acc === 'sparkle_aura') {
      return '<defs><radialGradient id="avGl' + uid + '" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0" stop-color="#FFF0A8" stop-opacity=".55"/>' +
        '<stop offset=".62" stop-color="#FFE27A" stop-opacity=".22"/>' +
        '<stop offset="1" stop-color="#FFE27A" stop-opacity="0"/>' +
        '</radialGradient></defs>';
    }
    return '';
  }

  /* ---------------- 배경 5종 (bg 슬롯) ---------------- */

  function bgSvg(id, uid) {
    if (id === 'starry_night') {
      var sg = 'avBgS' + uid;
      return '<defs><linearGradient id="' + sg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#22336E"/><stop offset=".55" stop-color="#162452"/><stop offset="1" stop-color="#0C1538"/></linearGradient></defs>' +
        '<rect x="0" y="0" width="120" height="136" rx="16" fill="url(#' + sg + ')"/>' +
        '<circle cx="96" cy="24" r="13" fill="#FFE9A8" opacity=".22"/>' +
        '<path d="M103 16 A10.5 10.5 0 1 0 103 32 A8 8 0 1 1 103 16 Z" fill="#FFE9A8"/>' +
        '<g fill="#FFFFFF">' +
        '<circle cx="18" cy="20" r="1.6"/><circle cx="40" cy="12" r="1.2"/><circle cx="56" cy="30" r="1.4"/><circle cx="28" cy="46" r="1.1"/>' +
        '<circle cx="76" cy="52" r="1.3"/><circle cx="14" cy="72" r="1.2"/><circle cx="108" cy="62" r="1.5"/><circle cx="92" cy="80" r="1.1"/>' +
        '<circle cx="34" cy="92" r="1.4"/><circle cx="64" cy="106" r="1.2"/><circle cx="104" cy="112" r="1.3"/><circle cx="18" cy="118" r="1"/>' +
        '</g>' +
        star(30, 22, 4.4, '#FFE98A', null) + star(82, 14, 3.4, '#FFF3B0', null) + star(100, 46, 3, '#BFE8FF', null) +
        star(12, 54, 2.8, '#FFFFFF', null) + star(70, 74, 3.2, '#FFE98A', null) + star(42, 118, 2.6, '#BFE8FF', null) +
        '<g fill="none" stroke="#8FB4F0" stroke-width="1" opacity=".65">' +
        '<path d="M22 64 L36 54 L48 62 L60 48 L74 56"/>' +
        '<path d="M78 94 L88 86 L98 92 L106 84"/>' +
        '</g>' +
        '<g fill="#CFE4FF"><circle cx="22" cy="64" r="1.5"/><circle cx="36" cy="54" r="1.5"/><circle cx="48" cy="62" r="1.5"/><circle cx="60" cy="48" r="1.5"/><circle cx="74" cy="56" r="1.5"/><circle cx="78" cy="94" r="1.3"/><circle cx="88" cy="86" r="1.3"/><circle cx="98" cy="92" r="1.3"/></g>';
    }
    if (id === 'cherry_blossom') {
      var cg = 'avBgC' + uid;
      return '<defs><linearGradient id="' + cg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFEAF2"/><stop offset=".6" stop-color="#FFDCE9"/><stop offset="1" stop-color="#FFC9DD"/></linearGradient>' +
        '<pattern id="avPk' + uid + '" width="12" height="12" patternUnits="userSpaceOnUse">' +
        '<rect width="12" height="12" fill="#FFD3E3"/><rect width="6" height="6" fill="#FFE9F1"/><rect x="6" y="6" width="6" height="6" fill="#FFE9F1"/></pattern></defs>' +
        '<rect x="0" y="0" width="120" height="136" rx="16" fill="url(#' + cg + ')"/>' +
        '<path d="M0 84 Q34 72 62 86 Q92 98 120 80 L120 136 L0 136 Z" fill="url(#avPk' + uid + ')" opacity=".85"/>' +
        '<path d="M0 84 Q34 72 62 86 Q92 98 120 80" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".8"/>' +
        flower(22, 22, 12, '#FFB7CE', '#FFE08A') + flower(52, 12, 8, '#FFC9DA', '#FFE08A') +
        flower(100, 96, 11, '#FFB7CE', '#FFE08A') + flower(84, 118, 8, '#FFD3E0', '#FFE08A') +
        '<g fill="#FFFFFF" opacity=".9">' +
        '<ellipse cx="88" cy="26" rx="4.6" ry="2.6" fill="#FFC2D4" transform="rotate(24 88 26)"/>' +
        '<ellipse cx="36" cy="56" rx="3.8" ry="2.2" fill="#FFD3E0" transform="rotate(-28 36 56)"/>' +
        '<ellipse cx="14" cy="94" rx="3.6" ry="2.2" fill="#FFC2D4" transform="rotate(38 14 94)"/>' +
        '<ellipse cx="104" cy="54" rx="3.4" ry="2" fill="#FFD3E0" transform="rotate(-32 104 54)"/>' +
        '</g>' +
        '<circle cx="30" cy="36" r="1.8" fill="#FF9EBE"/><circle cx="72" cy="42" r="1.6" fill="#FF9EBE"/><circle cx="48" cy="108" r="1.6" fill="#FF9EBE"/>';
    }
    if (id === 'ocean_emerald') {
      var og = 'avBgO' + uid;
      return '<defs><linearGradient id="' + og + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#C8F3EA"/><stop offset=".5" stop-color="#9BE4D8"/><stop offset="1" stop-color="#6FCFC2"/></linearGradient></defs>' +
        '<rect x="0" y="0" width="120" height="136" rx="16" fill="url(#' + og + ')"/>' +
        '<path d="M0 34 Q22 24 44 34 T88 34 T120 34 L120 60 Q96 50 74 60 T28 60 T0 60 Z" fill="#B7EEE4" opacity=".8"/>' +
        '<path d="M0 66 Q20 56 42 66 T84 66 T120 66 L120 96 Q98 86 76 96 T32 96 T0 96 Z" fill="#8FDCCF" opacity=".75"/>' +
        '<path d="M0 98 Q24 88 46 98 T90 98 T120 98 L120 136 L0 136 Z" fill="#63C4B6" opacity=".65"/>' +
        '<g fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8">' +
        '<path d="M12 42 Q22 36 32 42 M66 50 Q76 44 86 50 M22 76 Q34 69 46 76 M82 108 Q94 101 106 108"/>' +
        '</g>' +
        /* 조개 */
        '<g transform="translate(94 26)"><path d="M0 0 Q-12 -12 -2 -16 Q0 -8 0 0 Z" fill="#FFD3C0" stroke="#D89A80" stroke-width="1.4"/>' +
        '<path d="M0 0 Q12 -12 2 -16 Q0 -8 0 0 Z" fill="#FFD3C0" stroke="#D89A80" stroke-width="1.4"/>' +
        '<path d="M0 0 Q-6 -14 -0.5 -18 M0 0 Q6 -14 0.5 -18" fill="none" stroke="#D89A80" stroke-width="1.2"/></g>' +
        '<g transform="translate(22 114) scale(.8)"><path d="M0 0 Q-12 -12 -2 -16 Q0 -8 0 0 Z" fill="#FFE4B8" stroke="#D8B070" stroke-width="1.4"/>' +
        '<path d="M0 0 Q12 -12 2 -16 Q0 -8 0 0 Z" fill="#FFE4B8" stroke="#D8B070" stroke-width="1.4"/></g>' +
        '<g fill="#FFFFFF" opacity=".65"><circle cx="20" cy="56" r="2.6"/><circle cx="30" cy="44" r="1.6"/><circle cx="102" cy="66" r="2.2"/><circle cx="90" cy="54" r="1.4"/><circle cx="60" cy="112" r="2"/></g>' +
        '<g fill="#FFE98A"><circle cx="14" cy="20" r="3"/><circle cx="34" cy="14" r="1.6"/><circle cx="76" cy="18" r="2.2"/></g>';
    }
    if (id === 'gold_velvet') {
      var vg = 'avBgV' + uid;
      return '<defs><radialGradient id="' + vg + '" cx="35%" cy="25%" r="90%">' +
        '<stop offset="0" stop-color="#8E1D36"/><stop offset=".55" stop-color="#5E1226"/><stop offset="1" stop-color="#320916"/></radialGradient></defs>' +
        '<rect x="0" y="0" width="120" height="136" rx="16" fill="url(#' + vg + ')"/>' +
        '<path d="M18 136 Q40 76 116 84 L120 136 Z" fill="#FF8A9A" opacity=".12"/>' +
        '<path d="M0 40 Q50 60 72 136 L0 136 Z" fill="#000000" opacity=".14"/>' +
        /* 금장 테두리 */
        '<rect x="5" y="5" width="110" height="126" rx="12" fill="none" stroke="#E0B45A" stroke-width="2.4"/>' +
        '<rect x="9" y="9" width="102" height="118" rx="9" fill="none" stroke="#FFE08A" stroke-width="1" opacity=".7"/>' +
        '<g fill="#E8C06A">' +
        '<path d="M9 20 Q15 9 26 9 Q18 14 16 22 Z"/><path d="M111 20 Q105 9 94 9 Q102 14 104 22 Z"/>' +
        '<path d="M9 116 Q15 127 26 127 Q18 122 16 114 Z"/><path d="M111 116 Q105 127 94 127 Q102 122 104 114 Z"/>' +
        '</g>' +
        '<circle cx="60" cy="9" r="2.4" fill="#FFE08A"/><circle cx="60" cy="127" r="2.4" fill="#FFE08A"/>' +
        '<circle cx="9" cy="68" r="2.2" fill="#FFE08A"/><circle cx="111" cy="68" r="2.2" fill="#FFE08A"/>' +
        star(60, 68, 8, '#FFE08A', '#B9824F') + sparkle(34, 30, 3.4, '#FFE9A8') + sparkle(88, 108, 3, '#FFE9A8');
    }
    /* classic_wood (기본) — 따뜻한 원목 판자 + 주사위·체스말 소품 */
    var wg = 'avBgW' + uid;
    return '<defs><linearGradient id="' + wg + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#E7B67A"/><stop offset=".5" stop-color="#D9A267"/><stop offset="1" stop-color="#C08A52"/></linearGradient></defs>' +
      '<rect x="0" y="0" width="120" height="136" rx="16" fill="url(#' + wg + ')"/>' +
      '<g stroke="#B07C46" stroke-width="1.6" opacity=".75">' +
      '<path d="M0 26 L120 26 M0 52 L120 52 M0 78 L120 78 M0 104 L120 104"/>' +
      '</g>' +
      '<g fill="none" stroke="#F0CC98" stroke-width="1.2" opacity=".55">' +
      '<path d="M8 16 Q30 12 52 16 M24 40 Q50 35 74 40 M60 66 Q86 61 110 66 M10 92 Q34 88 56 92 M66 118 Q90 114 112 118"/>' +
      '</g>' +
      /* 주사위 (오른쪽 위) */
      '<g transform="translate(90 16) rotate(12)">' +
      '<rect x="-9" y="-9" width="18" height="18" rx="4" fill="#FFF9EC" stroke="#8A5A2C" stroke-width="2"/>' +
      '<circle cx="-3.4" cy="-3.4" r="1.5" fill="#5B3A1E"/><circle cx="3.4" cy="3.4" r="1.5" fill="#5B3A1E"/><circle cx="0" cy="0" r="1.5" fill="#5B3A1E"/></g>' +
      '<g transform="translate(106 30) rotate(-14)">' +
      '<rect x="-7" y="-7" width="14" height="14" rx="3.4" fill="#FFF9EC" stroke="#8A5A2C" stroke-width="1.8"/>' +
      '<circle cx="-2.8" cy="-2.8" r="1.2" fill="#5B3A1E"/><circle cx="2.8" cy="2.8" r="1.2" fill="#5B3A1E"/><circle cx="-2.8" cy="2.8" r="1.2" fill="#5B3A1E"/><circle cx="2.8" cy="-2.8" r="1.2" fill="#5B3A1E"/></g>' +
      /* 체스 말 (아래) */
      '<g fill="#F6E6CC" stroke="#8A5A2C" stroke-width="1.6">' +
      '<path d="M14 118 L22 118 L20 112 Q22 108 18 106 Q14 108 16 112 Z"/><rect x="12" y="118" width="12" height="4" rx="1.6"/>' +
      '<path d="M100 120 L108 120 L106 114 Q108 110 104 108 Q100 110 102 114 Z"/><rect x="98" y="120" width="12" height="4" rx="1.6"/>' +
      '</g>';
  }

  /* ---------------- 공개 API ---------------- */

  var seq = 0;
  AV.svg = function (avatar, opts) {
    opts = opts || {};
    var a = normalize(avatar);
    var uid = String(opts.uid || ('v' + (++seq))).replace(/[^A-Za-z0-9_-]/g, '') + (++uidSeq);
    var parts = skinParts(a.skin, uid);
    var back = backLayer(a.acc, uid);
    var front = faceLayer(a.face, uid) + hatLayer(a.hat, uid) + accLayer(a.acc, uid);
    var cls = 'av-svg' + (opts.cls ? ' ' + opts.cls : '');
    var bgHtml = (opts.bg === false) ? '' : bgSvg(a.bg, uid);
    return '<svg viewBox="0 0 120 136" class="' + cls + '" aria-hidden="true" focusable="false">' +
      bgHtml + parts.defs + backDefs(a.acc, uid) +
      parts.back + back +
      '<ellipse cx="60" cy="130.5" rx="29" ry="5.2" fill="#5A3E22" opacity=".16"/>' +
      parts.body + parts.head + front +
      '</svg>';
  };

  /* 아이템 하나만 크게 보여 주는 아이콘 (상점·뽑기 카드용) */
  var BOX = {
    'hat:party_hat': [34, 0, 52, 42], 'hat:beret': [24, 0, 66, 32], 'hat:cherry_ribbon': [66, 4, 44, 52],
    'hat:gold_crown': [26, 0, 68, 46], 'hat:headphones': [6, 8, 108, 74], 'hat:angel_halo': [24, 0, 72, 32],
    'hat:gold_banana_hat': [16, 0, 88, 46], 'hat:chicken_crown': [20, 0, 76, 46], 'hat:sushi_salmon_hat': [22, 2, 76, 44],
    'hat:croissant_hat': [16, 0, 88, 42], 'hat:baroque_wig': [10, 2, 100, 98], 'hat:strawberry_beret': [18, 0, 84, 42],
    'hat:royal_wizard_hat': [16, 0, 88, 50],
    'face:blush': [18, 52, 84, 36], 'face:round_glasses': [22, 42, 76, 38],
    'face:retro_shades': [24, 44, 72, 34], 'face:heart_shades': [24, 42, 72, 36],
    'face:cucumber_goggles': [22, 44, 76, 34], 'face:monocle_mustache': [16, 40, 80, 48],
    'face:panda_sleep_mask': [22, 40, 76, 36], 'face:blush_star_stickers': [16, 48, 88, 38],
    'face:lobster_sunglasses': [18, 34, 84, 42], 'face:pixel_shades': [20, 40, 80, 36],
    'face:heart_ruby_glasses': [16, 34, 88, 44], 'face:diamond_pacifier': [36, 52, 48, 42],
    'acc:bowtie': [30, 70, 60, 38], 'acc:check_scarf': [24, 72, 72, 56],
    'acc:sparkle_aura': [0, 0, 120, 136], 'acc:cherry_blossom': [0, 0, 120, 136],
    'acc:tiny_angel_wings': [0, 0, 120, 136], 'acc:rainbow_star_trail': [0, 0, 120, 136],
    'acc:galaxy_pearl_rings': [0, 0, 120, 136],
    'acc:gold_rubber_duck': [14, 96, 52, 48], 'acc:golden_spoon': [64, 26, 56, 100],
    'acc:trophy_confetti': [60, 74, 56, 56], 'acc:gold_taiyaki_halo': [22, 0, 76, 48],
    'acc:jeweled_boba_aura': [0, 68, 62, 68], 'acc:money_rain': [0, 0, 120, 136]
  };

  /* 아이콘 카드용 — 주변에 떠 있는 효과 아이템은 가운데 큰 단독 일러스트로 */
  function accIcon(id, uid) {
    if (id === 'gold_rubber_duck') {
      return '<ellipse cx="60" cy="102" rx="34" ry="10" fill="#FFFFFF" stroke="#C9D6E8" stroke-width="2.2" opacity=".95"/>' +
        '<ellipse cx="58" cy="78" rx="30" ry="21" fill="#FFD24C" stroke="#B9824F" stroke-width="3"/>' +
        '<circle cx="66" cy="50" r="19" fill="#FFE08A" stroke="#B9824F" stroke-width="3"/>' +
        '<path d="M79 48 L97 53 L79 60 Z" fill="#F28A3A" stroke="#B9541E" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<circle cx="68" cy="45" r="3.6" fill="#3A2A1E"/><circle cx="69.4" cy="43.6" r="1.2" fill="#FFFFFF"/>' +
        '<path d="M52 31 L52 12 L61 22 L68 8 L75 22 L84 12 L84 31 Z" fill="#FFE47A" stroke="#A66C0E" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M36 76 Q58 68 76 84" fill="none" stroke="#FFF0A8" stroke-width="3.4" stroke-linecap="round" opacity=".8"/>' +
        '<path d="M34 88 Q44 96 60 96" fill="none" stroke="#B9824F" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>' +
        '<circle cx="52" cy="74" r="3.6" fill="#3A2A1E"/>' +
        sparkle(24, 40, 5, '#FFF7CF') + sparkle(98, 30, 4, '#FFF7CF') + star(30, 112, 5, '#FFE98A', null);
    }
    if (id === 'golden_spoon') {
      var sg = 'avSp' + uid;
      return '<defs><linearGradient id="' + sg + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#FFF6C4"/><stop offset=".5" stop-color="#FFD24C"/><stop offset="1" stop-color="#B9824F"/></linearGradient></defs>' +
        '<g transform="rotate(38 60 68)">' +
        '<rect x="55" y="40" width="10" height="76" rx="5" fill="url(#' + sg + ')" stroke="#A66C0E" stroke-width="2.6"/>' +
        '<ellipse cx="60" cy="34" rx="18" ry="24" fill="url(#' + sg + ')" stroke="#A66C0E" stroke-width="2.8"/>' +
        '<ellipse cx="60" cy="34" rx="10" ry="15" fill="#FFF6CC" opacity=".85"/>' +
        '<path d="M52 78 L68 78 M52 86 L68 86" stroke="#A66C0E" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="60" cy="66" r="6" fill="#E8516B" stroke="#A66C0E" stroke-width="2"/>' +
        '<circle cx="60" cy="66" r="2.2" fill="#FFD3DC"/>' +
        '</g>' +
        sparkle(22, 22, 6, '#FFF7CF') + sparkle(98, 100, 5, '#FFF7CF') + star(94, 26, 4.4, '#FFE98A', null);
    }
    if (id === 'trophy_confetti') {
      var tg = 'avTp' + uid;
      return '<defs><linearGradient id="' + tg + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#FFF0A8"/><stop offset=".55" stop-color="#FFD24C"/><stop offset="1" stop-color="#C98A1C"/></linearGradient></defs>' +
        '<g transform="translate(60 70) scale(1.5)">' +
        '<path d="M-18 0 Q-36 -2 -32 16 Q-26 30 -10 26" fill="none" stroke="#E0A62A" stroke-width="4"/>' +
        '<path d="M18 0 Q36 -2 32 16 Q26 30 10 26" fill="none" stroke="#E0A62A" stroke-width="4"/>' +
        '<path d="M-18 -2 L18 -2 L14 22 Q0 34 -14 22 Z" fill="url(#' + tg + ')" stroke="#A66C0E" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<rect x="-4" y="30" width="8" height="11" fill="#E0A62A" stroke="#A66C0E" stroke-width="2"/>' +
        '<rect x="-16" y="40" width="32" height="8" rx="3" fill="#FFD24C" stroke="#A66C0E" stroke-width="2.4"/>' +
        star(0, 10, 7, '#FFFFFF', '#C99A2A') +
        '<circle cx="-26" cy="-14" r="3" fill="#FF7A8A"/><circle cx="24" cy="-18" r="3.4" fill="#7FC0FF"/><circle cx="32" cy="0" r="2.8" fill="#8FE08A"/>' +
        '<circle cx="-34" cy="-4" r="2.4" fill="#FFE066"/><circle cx="-10" cy="-24" r="2.6" fill="#FF9ED0"/>' +
        '<path d="M-30 -24 L-18 -14 M28 -28 L16 -18 M36 12 L22 16" stroke="#FFE066" stroke-width="3" stroke-linecap="round"/>' +
        '</g>' +
        sparkle(20, 30, 6, '#FFF7CF') + sparkle(102, 70, 5, '#FFF7CF');
    }
    if (id === 'gold_taiyaki_halo') {
      return '<g transform="translate(0 16)">' +
        '<ellipse cx="60" cy="26" rx="34" ry="10" fill="none" stroke="#FFE27A" stroke-width="10" opacity=".35"/>' +
        '<ellipse cx="60" cy="26" rx="34" ry="10" fill="none" stroke="#FFD24C" stroke-width="5"/>' +
        '<g transform="translate(60 82) scale(1.7)">' +
        '<path d="M-24 0 Q-18 -12 -4 -12 Q14 -12 22 -4 L36 -10 L33 0 L36 10 L22 4 Q14 12 -4 12 Q-18 12 -24 4 Z" fill="#FFD24C" stroke="#A66C0E" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<circle cx="30" cy="-4" r="2" fill="#3A2A1E"/><circle cx="30" cy="4" r="2" fill="#3A2A1E"/>' +
        '<path d="M-10 -6 Q-5 0 -10 6 M0 -8 Q5 0 0 8 M10 -6 Q15 0 10 6 M20 -4 Q23 0 20 4" fill="none" stroke="#C98A1C" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M-22 -4 Q-16 -10 -6 -10" fill="none" stroke="#FFF6CC" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
        '</g>' +
        star(18, 68, 6, '#FFE98A', '#E0A62A') + star(102, 100, 5, '#FFE98A', '#E0A62A') + sparkle(28, 112, 5, '#FFFFFF') + sparkle(98, 48, 5, '#FFFFFF') +
        '</g>';
    }
    if (id === 'jeweled_boba_aura') {
      return '<circle cx="60" cy="72" r="50" fill="#FFE3F6" opacity=".35"/>' +
        '<g transform="translate(60 72) scale(1.45) translate(-30 -30)">' +
        '<path d="M10 12 L50 12 L45 54 Q44 60 38 60 L22 60 Q16 60 15 54 Z" fill="#FFE0B8" stroke="#B9824F" stroke-width="2.6"/>' +
        '<path d="M10 20 L50 20 L49 32 L11 32 Z" fill="#C99A6A" stroke="#8A5E32" stroke-width="2"/>' +
        '<rect x="30" y="-12" width="7" height="36" rx="3.5" fill="#FF8FC7" stroke="#B85A8E" stroke-width="2" transform="rotate(12 33 8)"/>' +
        '<circle cx="22" cy="52" r="4.6" fill="#5B3A1E"/><circle cx="33" cy="54" r="4.6" fill="#5B3A1E"/><circle cx="27" cy="45" r="4.2" fill="#5B3A1E"/>' +
        '<path d="M14 40 L20 36" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>' +
        '<circle cx="44" cy="42" r="3.4" fill="#7FE0FF" stroke="#3E8ED0" stroke-width="1.4"/>' +
        '<circle cx="8" cy="46" r="3" fill="#FF9ED0" stroke="#C77BA8" stroke-width="1.4"/>' +
        '</g>' +
        sparkle(18, 24, 6, '#FFE98A') + sparkle(100, 42, 5, '#FFFFFF') + star(92, 16, 5, '#FFD1F5', null) + star(22, 118, 4.4, '#FFE98A', null) +
        '<circle cx="102" cy="102" r="4" fill="#7FE0FF" stroke="#3E8ED0" stroke-width="1.4"/>';
    }
    if (id === 'money_rain') {
      var r = '';
      var bills = [[34, 34, -18], [86, 50, 14], [30, 86, 10], [88, 102, -12]];
      for (var i = 0; i < bills.length; i++) {
        r += '<g transform="translate(' + bills[i][0] + ' ' + bills[i][1] + ') rotate(' + bills[i][2] + ') scale(1.25)">' +
          '<rect x="-17" y="-10" width="34" height="20" rx="3.4" fill="#8FE0A8" stroke="#2E8C52" stroke-width="2"/>' +
          '<rect x="-12" y="-5.6" width="24" height="11.2" rx="2" fill="none" stroke="#2E8C52" stroke-width="1.4"/>' +
          '<circle cx="0" cy="0" r="3.6" fill="#2E8C52"/>' +
          '</g>';
      }
      var coins = [[62, 18, 9], [24, 60, 7], [100, 30, 7], [58, 106, 8], [106, 74, 6], [16, 110, 6], [70, 62, 6], [44, 118, 5]];
      for (var c = 0; c < coins.length; c++) {
        r += '<circle cx="' + coins[c][0] + '" cy="' + coins[c][1] + '" r="' + coins[c][2] + '" fill="#FFD24C" stroke="#B9824F" stroke-width="2"/>' +
          '<circle cx="' + coins[c][0] + '" cy="' + coins[c][1] + '" r="' + (coins[c][2] * 0.5) + '" fill="none" stroke="#FFF0A8" stroke-width="1.6"/>';
      }
      r += sparkle(48, 46, 6, '#FFF7CF') + sparkle(92, 80, 5, '#FFF7CF') + star(20, 16, 5, '#FFE98A', '#E0A62A');
      return r;
    }
    return '';
  }
  var ACC_ICONS = {
    gold_rubber_duck: 1, golden_spoon: 1, trophy_confetti: 1, gold_taiyaki_halo: 1,
    jeweled_boba_aura: 1, money_rain: 1
  };

  AV.itemSvg = function (slot, id, opts) {
    opts = opts || {};
    if (slot === 'skin') {
      return AV.svg({ skin: id, hat: 'none', face: 'none', acc: 'none' }, { uid: opts.uid || 'it', cls: opts.cls || '', bg: false });
    }
    var uid = String(opts.uid || ('i' + (++seq))).replace(/[^A-Za-z0-9_-]/g, '') + (++uidSeq);
    if (slot === 'bg') {
      return '<svg viewBox="0 0 120 136" class="av-svg av-item-svg' + (opts.cls ? ' ' + opts.cls : '') + '" aria-hidden="true" focusable="false">' +
        bgSvg(id, uid) + '</svg>';
    }
    var key = slot + ':' + id;
    var isAura = slot === 'acc' && (id === 'sparkle_aura' || id === 'cherry_blossom' || id === 'tiny_angel_wings' || id === 'rainbow_star_trail' || id === 'galaxy_pearl_rings');
    if (slot === 'acc' && ACC_ICONS[id]) {
      return '<svg viewBox="0 0 120 136" class="av-svg av-item-svg' + (opts.cls ? ' ' + opts.cls : '') + '" aria-hidden="true" focusable="false">' +
        accIcon(id, uid) + '</svg>';
    }
    var part = slot === 'hat' ? hatLayer(id, uid) : (slot === 'face' ? faceLayer(id, uid) : accLayer(id, uid));
    if (id === 'none' || (!part && !isAura)) {
      return '<svg viewBox="0 0 120 136" class="av-svg av-item-none' + (opts.cls ? ' ' + opts.cls : '') + '" aria-hidden="true" focusable="false">' +
        '<circle cx="60" cy="68" r="34" fill="none" stroke="#C9B08C" stroke-width="4" stroke-dasharray="8 9"/>' +
        '<path d="M44 68 L76 68" stroke="#C9B08C" stroke-width="5" stroke-linecap="round"/></svg>';
    }
    var b = BOX[key] || [10, 10, 100, 100];
    var extra = isAura ? (backDefs(id, uid) + backLayer(id, uid)) : '';
    var vb = b[0] + ' ' + b[1] + ' ' + b[2] + ' ' + b[3];
    return '<svg viewBox="' + vb + '" class="av-svg av-item-svg' + (opts.cls ? ' ' + opts.cls : '') + '" aria-hidden="true" focusable="false">' +
      part + extra + '</svg>';
  };

  /* 이름표·참가자 줄·결과표의 작은 아바타 칩 (기존 .pavatar 자리) */
  AV.chip = function (avatar, name, cls) {
    var span = NB.el('span', 'pavatar pavatar-av' + (cls ? ' ' + cls : ''));
    span.innerHTML = AV.svg(avatar, { uid: 'chip', cls: 'av-chip' });
    return span;
  };

  /* 게임 점수 칩용 — 사람이면 장착 아바타, 봇이면 기존 색·이니셜 */
  AV.playerChip = function (p, seat) {
    var ava = (p && !p.bot && AV.ofSeat) ? AV.ofSeat(seat) : null;
    if (ava) return AV.chip(ava, p && p.name, 'pavatar-sm');
    var av = NB.el('span', 'pavatar', ((p && p.name) || '?').slice(0, 1));
    av.style.background = (p && p.bot) ? 'linear-gradient(140deg,#7C3AED,#4C1D95)' : NB.PLAYER_GRADS[seat % 4];
    return av;
  };

  /* 지금 방(대기방/인게임) 좌석의 아바타 — 사람이면 {skin,hat,face,acc,bg}, 봇·없음이면 null */
  AV.ofSeat = function (seat) {
    var r = NB.room;
    if (!r || !r.players) return null;
    for (var i = 0; i < r.players.length; i++) {
      var p = r.players[i];
      if (p.seat === seat && !p.bot && p.avatar) return normalize(p.avatar);
    }
    return null;
  };
})();
