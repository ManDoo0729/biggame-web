/* 빅게임 — 공용 동물 캐릭터 + 소품 3슬롯 순수 SVG 렌더러 (avatar.js)
   담당: 동물 스킨 8종 · 소품 3슬롯(hat/face/acc) · 아바타 조합 SVG
         → 로비/상점/대기방/인게임 좌석/결과 화면 어디서나 같은 모습으로 그린다.
   ※ 이미지 파일 0 — 전부 경량 SVG 문자열. 카탈로그(이름·등급·가격)는 서버 shop_data.py 가 단일 창구. */
(function () {
  'use strict';
  var NB = (window.NB = window.NB || {});
  var AV = (NB.avatar = NB.avatar || {});

  AV.DEFAULT = { skin: 'bear', hat: 'none', face: 'none', acc: 'none' };
  AV.SLOTS = ['skin', 'hat', 'face', 'acc'];
  var uidSeq = 0;

  /* 동물 스킨 8종 팔레트 (전부 귀여운 미니멀 토이) */
  var SKINS = {
    bear: { kind: 'bear', head: '#EDC08A', headD: '#D39A5C', body: '#E8B77E', bodyD: '#CF9558', light: '#FBEBCC', inner: '#F7D9B4', line: '#8A5A2C', nose: '#4B2E16' },
    cat: { kind: 'cat', head: '#F8D6A6', headD: '#DEB27A', body: '#F3C58F', bodyD: '#D9A56E', light: '#FFF4E4', inner: '#FFC6D1', line: '#8C6239', nose: '#EF8CA0' },
    bunny: { kind: 'bunny', head: '#FBF4EC', headD: '#E4D6C7', body: '#F8EFE6', bodyD: '#E2D3C3', light: '#FFFFFF', inner: '#FFC9D5', line: '#9A8474', nose: '#F28BA3' },
    fox: { kind: 'fox', head: '#EE9447', headD: '#D2722B', body: '#E8873B', bodyD: '#C96A26', light: '#FFF3E1', inner: '#FFD9B8', line: '#8A4A1C', nose: '#3E2A1D' },
    shiba: { kind: 'shiba', head: '#E2AC58', headD: '#C68C3B', body: '#DC9F4B', bodyD: '#BF8335', light: '#FFF6E8', inner: '#F5D5AE', line: '#8A5A2C', nose: '#3E2A1D' },
    penguin: { kind: 'penguin', head: '#414E64', headD: '#2B3547', body: '#3F4B60', bodyD: '#2A3345', light: '#FFFFFF', inner: '#F4A62A', line: '#1F2836', nose: '#F4A62A' },
    panda: { kind: 'panda', head: '#FFFFFF', headD: '#E8E8EC', body: '#FFFFFF', bodyD: '#E3E3E8', light: '#FFFFFF', inner: '#3A3A42', line: '#3A3A42', nose: '#2E2E36' },
    gold_bear: { kind: 'gold_bear', head: '#FFE38C', headD: '#E2A227', body: '#FFD976', bodyD: '#D99A1C', light: '#FFF6CC', inner: '#FFF0C0', line: '#9A6A12', nose: '#6B4508' }
  };
  AV.SKINS = SKINS;

  function normalize(a) {
    a = a && typeof a === 'object' ? a : {};
    return {
      skin: SKINS[a.skin] ? a.skin : 'bear',
      hat: typeof a.hat === 'string' && a.hat ? a.hat : 'none',
      face: typeof a.face === 'string' && a.face ? a.face : 'none',
      acc: typeof a.acc === 'string' && a.acc ? a.acc : 'none'
    };
  }
  AV.normalize = normalize;

  function star(cx, cy, r, fill, stroke) {
    var d = 'M' + cx + ' ' + (cy - r) +
      ' Q' + (cx + r * 0.18) + ' ' + (cy - r * 0.18) + ' ' + (cx + r) + ' ' + cy +
      ' Q' + (cx + r * 0.18) + ' ' + (cy + r * 0.18) + ' ' + cx + ' ' + (cy + r) +
      ' Q' + (cx - r * 0.18) + ' ' + (cy + r * 0.18) + ' ' + (cx - r) + ' ' + cy +
      ' Q' + (cx - r * 0.18) + ' ' + (cy - r * 0.18) + ' ' + cx + ' ' + (cy - r) + ' Z';
    return '<path d="' + d + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1.4" stroke-linejoin="round"' : '') + '/>';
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

  /* ---------------- 몸통 · 머리 (스킨별) ---------------- */

  function earsOf(s, uid) {
    var k = s.kind;
    if (k === 'cat' || k === 'fox' || k === 'shiba') {
      var tip = k === 'fox' ? '<path d="M25 37 L23.5 16 L36 24 Z" fill="' + s.line + '"/><path d="M95 37 L96.5 16 L84 24 Z" fill="' + s.line + '"/>' : '';
      return tip +
        '<path d="M25 42 L21 12 Q20.5 7 25.5 9.5 L49 27 Z" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4" stroke-linejoin="round"/>' +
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
    if (k === 'panda') {
      return '<circle cx="29" cy="32" r="12.5" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
        '<circle cx="91" cy="32" r="12.5" fill="' + s.inner + '" stroke="' + s.line + '" stroke-width="2.4"/>';
    }
    /* bear · gold_bear */
    return '<circle cx="29" cy="32" r="12.5" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
      '<circle cx="29" cy="32" r="6.6" fill="' + s.inner + '"/>' +
      '<circle cx="91" cy="32" r="12.5" fill="' + s.head + '" stroke="' + s.line + '" stroke-width="2.4"/>' +
      '<circle cx="91" cy="32" r="6.6" fill="' + s.inner + '"/>';
  }

  function faceOf(s) {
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
    /* 공통 눈 + 볼터치 */
    out += '<circle cx="47" cy="60" r="4.4" fill="#3A2A1E"/><circle cx="48.4" cy="58.4" r="1.6" fill="#FFFFFF"/>';
    out += '<circle cx="73" cy="60" r="4.4" fill="#3A2A1E"/><circle cx="74.4" cy="58.4" r="1.6" fill="#FFFFFF"/>';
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
    } else if (k === 'fox' || k === 'shiba') {
      out += '<path d="M32 68 Q44 82 60 82 Q76 82 88 68 Q80 76 60 75 Q40 76 32 68 Z" fill="' + s.light + '"/>';
      out += '<ellipse cx="60" cy="71" rx="17" ry="11" fill="' + s.light + '"/>';
      out += '<ellipse cx="60" cy="67" rx="4.2" ry="3.1" fill="' + s.nose + '"/>';
      out += '<path d="M60 70 Q56.5 74.6 53 72.6 M60 70 Q63.5 74.6 67 72.6" fill="none" stroke="' + s.nose + '" stroke-width="2.1" stroke-linecap="round"/>';
      if (k === 'shiba') {
        out += '<ellipse cx="44" cy="47" rx="4.6" ry="2.6" fill="' + s.light + '"/><ellipse cx="76" cy="47" rx="4.6" ry="2.6" fill="' + s.light + '"/>';
      }
    }
    if (k === 'gold_bear') {
      out += star(38, 40, 5, '#FFFFFF', null) + star(86, 46, 3.6, '#FFFFFF', null);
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
    } else {
      body += '<ellipse cx="60" cy="114" rx="16" ry="14.5" fill="' + s.light + '" opacity=".92"/>';
    }
    var head = earsOf(s, uid) +
      '<ellipse cx="60" cy="60" rx="34" ry="30" fill="url(#' + hg + ')" stroke="' + s.line + '" stroke-width="2.4"/>' +
      faceOf(s);
    return { defs: defs, body: body, head: head };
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
    return '<svg viewBox="0 0 120 136" class="' + cls + '" aria-hidden="true" focusable="false">' +
      parts.defs + backDefs(a.acc, uid) +
      back +
      '<ellipse cx="60" cy="130.5" rx="29" ry="5.2" fill="#5A3E22" opacity=".16"/>' +
      parts.body + parts.head + front +
      '</svg>';
  };

  /* 아이템 하나만 크게 보여 주는 아이콘 (상점·뽑기 카드용) */
  var BOX = {
    'hat:party_hat': [34, 0, 52, 42], 'hat:beret': [24, 0, 66, 32], 'hat:cherry_ribbon': [66, 4, 44, 52],
    'hat:gold_crown': [26, 0, 68, 46], 'hat:headphones': [6, 8, 108, 74], 'hat:angel_halo': [24, 0, 72, 32],
    'face:blush': [18, 52, 84, 36], 'face:round_glasses': [22, 42, 76, 38],
    'face:retro_shades': [24, 44, 72, 34], 'face:heart_shades': [24, 42, 72, 36],
    'acc:bowtie': [30, 70, 60, 38], 'acc:check_scarf': [24, 74, 72, 56],
    'acc:sparkle_aura': [0, 0, 120, 136], 'acc:cherry_blossom': [0, 0, 120, 136]
  };

  AV.itemSvg = function (slot, id, opts) {
    opts = opts || {};
    if (slot === 'skin') {
      return AV.svg({ skin: id, hat: 'none', face: 'none', acc: 'none' }, { uid: opts.uid || 'it', cls: opts.cls || '' });
    }
    var uid = String(opts.uid || ('i' + (++seq))).replace(/[^A-Za-z0-9_-]/g, '') + (++uidSeq);
    var key = slot + ':' + id;
    var isAura = slot === 'acc' && (id === 'sparkle_aura' || id === 'cherry_blossom');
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

  /* 지금 방(대기방/인게임) 좌석의 아바타 — 사람이면 {skin,hat,face,acc}, 봇·없음이면 null */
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
