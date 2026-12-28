/* 미니멀 테이블 — 틀린그림찾기 (Spot the Difference) · 절차 생성 SVG 장면 2장 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var W = 1000, H = 640;

  function starPoints(r1, r2, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var r = i % 2 === 0 ? r1 : r2;
      var a = -Math.PI / 2 + i * Math.PI / n;
      pts.push((Math.cos(a) * r).toFixed(1) + ',' + (Math.sin(a) * r).toFixed(1));
    }
    return pts.join(' ');
  }

  function shapeMarkup(shape, color, s) {
    var c = color || '#F97316';
    switch (shape) {
      case 'cloud':
        return '<g fill="' + c + '">' +
          '<circle cx="' + (-s * 0.42) + '" cy="' + (s * 0.08) + '" r="' + (s * 0.44) + '"/>' +
          '<circle cx="0" cy="' + (-s * 0.14) + '" r="' + (s * 0.56) + '"/>' +
          '<circle cx="' + (s * 0.44) + '" cy="' + (s * 0.1) + '" r="' + (s * 0.42) + '"/>' +
          '<rect x="' + (-s * 0.58) + '" y="' + (s * 0.1) + '" width="' + (s * 1.16) + '" height="' + (s * 0.42) + '" rx="' + (s * 0.2) + '"/>' +
          '<circle cx="' + (-s * 0.16) + '" cy="' + (-s * 0.24) + '" r="' + (s * 0.2) + '" fill="rgba(255,255,255,0.5)"/>' +
          '</g>';
      case 'tree':
        return '<g>' +
          '<rect x="' + (-s * 0.12) + '" y="' + (s * 0.1) + '" width="' + (s * 0.24) + '" height="' + (s * 0.8) + '" rx="' + (s * 0.07) + '" fill="#8B5A2B"/>' +
          '<circle cx="0" cy="' + (-s * 0.3) + '" r="' + (s * 0.6) + '" fill="' + c + '"/>' +
          '<circle cx="' + (-s * 0.36) + '" cy="' + (s * 0.02) + '" r="' + (s * 0.42) + '" fill="' + c + '"/>' +
          '<circle cx="' + (s * 0.36) + '" cy="' + (s * 0.02) + '" r="' + (s * 0.42) + '" fill="' + c + '"/>' +
          '<circle cx="' + (-s * 0.18) + '" cy="' + (-s * 0.44) + '" r="' + (s * 0.16) + '" fill="rgba(255,255,255,0.28)"/>' +
          '</g>';
      default:
        break;
    }
    if (shape === 'flower') {
      // (위 return 에서 이미 flower 반환됨 — 여기 도달하지 않음)
      return '';
    }
    return '';
  }

  /* 가독성을 위해 꽃·하트·별 등은 별도 함수로 완성 */
  function shapeMarkupFull(shape, color, s) {
    var c = color || '#F97316';
    if (shape === 'flower') {
      var petals = '';
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        petals += '<circle cx="' + (Math.cos(a) * s * 0.42).toFixed(1) + '" cy="' + (Math.sin(a) * s * 0.42 - s * 0.28).toFixed(1) + '" r="' + (s * 0.3) + '" fill="' + c + '"/>';
      }
      return '<g>' +
        '<rect x="' + (-s * 0.05) + '" y="' + (-s * 0.05) + '" width="' + (s * 0.1) + '" height="' + (s * 0.95) + '" rx="' + (s * 0.05) + '" fill="#16A34A"/>' +
        '<ellipse cx="' + (s * 0.24) + '" cy="' + (s * 0.42) + '" rx="' + (s * 0.22) + '" ry="' + (s * 0.11) + '" fill="#22C55E" transform="rotate(-24 ' + (s * 0.24) + ' ' + (s * 0.42) + ')"/>' +
        petals +
        '<circle cx="0" cy="' + (-s * 0.28) + '" r="' + (s * 0.2) + '" fill="#FDE047"/>' +
        '</g>';
    }
    if (shape === 'bird') {
      return '<g>' +
        '<ellipse cx="0" cy="0" rx="' + (s * 0.62) + '" ry="' + (s * 0.42) + '" fill="' + c + '"/>' +
        '<path d="M' + (s * 0.45) + ' -' + (s * 0.16) + ' L' + (s * 0.86) + ' 0 L' + (s * 0.45) + ' ' + (s * 0.14) + 'z" fill="#F59E0B"/>' +
        '<path d="M-' + (s * 0.62) + ' -' + (s * 0.1) + ' L-' + (s * 1.0) + ' -' + (s * 0.32) + ' L-' + (s * 0.84) + ' 0 L-' + (s * 1.0) + ' ' + (s * 0.3) + 'z" fill="' + c + '" opacity="0.85"/>' +
        '<ellipse cx="' + (-s * 0.05) + '" cy="0" rx="' + (s * 0.34) + '" ry="' + (s * 0.2) + '" fill="rgba(255,255,255,0.32)" transform="rotate(18)"/>' +
        '<circle cx="' + (s * 0.34) + '" cy="' + (-s * 0.14) + '" r="' + (s * 0.07) + '" fill="#111827"/>' +
        '</g>';
    }
    if (shape === 'boat') {
      return '<g>' +
        '<path d="M-' + (s * 0.95) + ' ' + (s * 0.18) + ' L' + (s * 0.95) + ' ' + (s * 0.18) + ' L' + (s * 0.62) + ' ' + (s * 0.58) + ' L-' + (s * 0.62) + ' ' + (s * 0.58) + 'z" fill="' + c + '"/>' +
        '<rect x="' + (-s * 0.05) + '" y="' + (-s * 0.78) + '" width="' + (s * 0.1) + '" height="' + (s * 0.98) + '" fill="#7C2D12"/>' +
        '<path d="M' + (s * 0.08) + ' ' + (-s * 0.74) + ' L' + (s * 0.7) + ' ' + (s * 0.02) + ' L' + (s * 0.08) + ' ' + (s * 0.02) + 'z" fill="#FFFFFF" opacity="0.92"/>' +
        '<path d="M-' + (s * 0.08) + ' ' + (-s * 0.52) + ' L-' + (s * 0.54) + ' ' + (s * 0.02) + ' L-' + (s * 0.08) + ' ' + (s * 0.02) + 'z" fill="#FDE68A" opacity="0.95"/>' +
        '</g>';
    }
    if (shape === 'fish') {
      return '<g>' +
        '<path d="M-' + (s * 0.62) + ' 0 L-' + (s * 1.02) + ' -' + (s * 0.38) + ' L-' + (s * 1.02) + ' ' + (s * 0.38) + 'z" fill="' + c + '" opacity="0.85"/>' +
        '<ellipse cx="0" cy="0" rx="' + (s * 0.7) + '" ry="' + (s * 0.44) + '" fill="' + c + '"/>' +
        '<path d="M-' + (s * 0.1) + ' -' + (s * 0.36) + ' Q' + (s * 0.12) + ' -' + (s * 0.75) + ' ' + (s * 0.34) + ' -' + (s * 0.28) + 'z" fill="' + c + '" opacity="0.8"/>' +
        '<circle cx="' + (s * 0.38) + '" cy="' + (-s * 0.1) + '" r="' + (s * 0.09) + '" fill="#FFFFFF"/><circle cx="' + (s * 0.4) + '" cy="' + (-s * 0.1) + '" r="' + (s * 0.045) + '" fill="#111827"/>' +
        '<path d="M' + (s * 0.16) + ' ' + (s * 0.12) + ' q' + (s * 0.16) + ' ' + (s * 0.2) + ' ' + (s * 0.34) + ' 0" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="' + Math.max(2, s * 0.06) + '" stroke-linecap="round"/>' +
        '</g>';
    }
    if (shape === 'star') {
      return '<g><polygon points="' + starPoints(s * 0.9, s * 0.4, 5) + '" fill="' + c + '" stroke="rgba(255,255,255,0.4)" stroke-width="' + Math.max(1.5, s * 0.05) + '" stroke-linejoin="round"/>' +
        '<circle cx="' + (-s * 0.14) + '" cy="' + (-s * 0.16) + '" r="' + (s * 0.1) + '" fill="rgba(255,255,255,0.5)"/></g>';
    }
    if (shape === 'planet') {
      return '<g>' +
        '<ellipse cx="0" cy="' + (s * 0.04) + '" rx="' + (s * 1.05) + '" ry="' + (s * 0.28) + '" fill="none" stroke="' + c + '" stroke-width="' + (s * 0.14) + '" opacity="0.7" transform="rotate(-18)"/>' +
        '<circle cx="0" cy="0" r="' + (s * 0.62) + '" fill="' + c + '"/>' +
        '<circle cx="' + (-s * 0.2) + '" cy="' + (-s * 0.2) + '" r="' + (s * 0.16) + '" fill="rgba(255,255,255,0.35)"/>' +
        '<circle cx="' + (s * 0.24) + '" cy="' + (s * 0.16) + '" r="' + (s * 0.1) + '" fill="rgba(0,0,0,0.16)"/>' +
        '</g>';
    }
    if (shape === 'rocket') {
      return '<g>' +
        '<path d="M0 -' + (s * 0.95) + ' Q' + (s * 0.42) + ' -' + (s * 0.42) + ' ' + (s * 0.34) + ' ' + (s * 0.34) + ' L-' + (s * 0.34) + ' ' + (s * 0.34) + ' Q-' + (s * 0.42) + ' -' + (s * 0.42) + ' 0 -' + (s * 0.95) + 'z" fill="' + c + '"/>' +
        '<path d="M-' + (s * 0.34) + ' ' + (s * 0.08) + ' L-' + (s * 0.62) + ' ' + (s * 0.52) + ' L-' + (s * 0.3) + ' ' + (s * 0.36) + 'z" fill="' + c + '" opacity="0.8"/>' +
        '<path d="M' + (s * 0.34) + ' ' + (s * 0.08) + ' L' + (s * 0.62) + ' ' + (s * 0.52) + ' L' + (s * 0.3) + ' ' + (s * 0.36) + 'z" fill="' + c + '" opacity="0.8"/>' +
        '<circle cx="0" cy="' + (-s * 0.32) + '" r="' + (s * 0.16) + '" fill="#E0F2FE" stroke="#0EA5E9" stroke-width="' + (s * 0.06) + '"/>' +
        '<path d="M-' + (s * 0.16) + ' ' + (s * 0.36) + ' L0 ' + (s * 0.92) + ' L' + (s * 0.16) + ' ' + (s * 0.36) + 'z" fill="#FBBF24"/>' +
        '</g>';
    }
    if (shape === 'balloon') {
      return '<g>' +
        '<path d="M0 ' + (s * 0.75) + ' q' + (s * 0.15) + ' ' + (s * 0.3) + ' 0 ' + (s * 0.6) + '" fill="none" stroke="rgba(60,60,70,0.5)" stroke-width="' + Math.max(2, s * 0.05) + '"/>' +
        '<ellipse cx="0" cy="' + (-s * 0.05) + '" rx="' + (s * 0.58) + '" ry="' + (s * 0.7) + '" fill="' + c + '"/>' +
        '<path d="M' + (-s * 0.12) + ' ' + (s * 0.62) + ' L0 ' + (s * 0.76) + ' L' + (s * 0.12) + ' ' + (s * 0.62) + 'z" fill="' + c + '"/>' +
        '<ellipse cx="' + (-s * 0.22) + '" cy="' + (-s * 0.3) + '" rx="' + (s * 0.12) + '" ry="' + (s * 0.24) + '" fill="rgba(255,255,255,0.45)" transform="rotate(-20 ' + (-s * 0.22) + ' ' + (-s * 0.3) + ')"/>' +
        '</g>';
    }
    if (shape === 'house') {
      return '<g>' +
        '<rect x="' + (-s * 0.7) + '" y="' + (-s * 0.1) + '" width="' + (s * 1.4) + '" height="' + (s * 0.86) + '" rx="' + (s * 0.08) + '" fill="' + c + '"/>' +
        '<path d="M-' + (s * 0.86) + ' -' + (s * 0.08) + ' L0 -' + (s * 0.78) + ' L' + (s * 0.86) + ' -' + (s * 0.08) + 'z" fill="#B91C1C"/>' +
        '<rect x="' + (-s * 0.16) + '" y="' + (s * 0.28) + '" width="' + (s * 0.32) + '" height="' + (s * 0.48) + '" rx="' + (s * 0.05) + '" fill="#7C2D12"/>' +
        '<rect x="' + (-s * 0.52) + '" y="' + (s * 0.1) + '" width="' + (s * 0.26) + '" height="' + (s * 0.26) + '" rx="' + (s * 0.04) + '" fill="#FDE68A"/>' +
        '<rect x="' + (s * 0.26) + '" y="' + (s * 0.1) + '" width="' + (s * 0.26) + '" height="' + (s * 0.26) + '" rx="' + (s * 0.04) + '" fill="#FDE68A"/>' +
        '</g>';
    }
    if (shape === 'heart') {
      return '<g><path d="M0 ' + (s * 0.78) + ' C-' + (s * 0.95) + ' ' + (s * 0.1) + ' -' + (s * 0.78) + ' -' + (s * 0.72) + ' -' + (s * 0.3) + ' -' + (s * 0.5) + ' C-' + (s * 0.1) + ' -' + (s * 0.48) + ' 0 -' + (s * 0.26) + ' 0 -' + (s * 0.26) + ' C0 -' + (s * 0.26) + ' ' + (s * 0.1) + ' -' + (s * 0.48) + ' ' + (s * 0.3) + ' -' + (s * 0.5) + ' C' + (s * 0.78) + ' -' + (s * 0.72) + ' ' + (s * 0.95) + ' ' + (s * 0.1) + ' 0 ' + (s * 0.78) + 'z" fill="' + c + '"/>' +
        '<ellipse cx="' + (-s * 0.36) + '" cy="' + (-s * 0.3) + '" rx="' + (s * 0.14) + '" ry="' + (s * 0.09) + '" fill="rgba(255,255,255,0.5)" transform="rotate(-30 ' + (-s * 0.36) + ' ' + (-s * 0.3) + ')"/></g>';
    }
    if (shape === 'ball') {
      return '<g>' +
        '<circle cx="0" cy="0" r="' + (s * 0.7) + '" fill="' + c + '"/>' +
        '<path d="M-' + (s * 0.68) + ' 0 Q0 -' + (s * 0.28) + ' ' + (s * 0.68) + ' 0" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="' + (s * 0.12) + '"/>' +
        '<path d="M0 -' + (s * 0.68) + ' Q-' + (s * 0.28) + ' 0 0 ' + (s * 0.68) + '" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="' + (s * 0.1) + '"/>' +
        '<circle cx="' + (-s * 0.26) + '" cy="' + (-s * 0.28) + '" r="' + (s * 0.14) + '" fill="rgba(255,255,255,0.5)"/>' +
        '</g>';
    }
    if (shape === 'shell') {
      var ribs = '';
      for (var k = -2; k <= 2; k++) {
        ribs += '<path d="M0 ' + (s * 0.56) + ' L' + (k * s * 0.26) + ' -' + (s * 0.5) + '" stroke="rgba(255,255,255,0.55)" stroke-width="' + Math.max(1.5, s * 0.05) + '" stroke-linecap="round"/>';
      }
      return '<g>' +
        '<path d="M-' + (s * 0.78) + ' ' + (s * 0.2) + ' Q0 -' + (s * 0.95) + ' ' + (s * 0.78) + ' ' + (s * 0.2) + ' Q0 ' + (s * 0.86) + ' -' + (s * 0.78) + ' ' + (s * 0.2) + 'z" fill="' + c + '"/>' +
        ribs +
        '</g>';
    }
    return shapeMarkup(shape, color, s);
  }

  function decorative(themeId) {
    var out = '';
    if (themeId === 'space' || themeId === 'night') {
      var pts = [[90, 70], [210, 150], [330, 60], [470, 110], [620, 55], [750, 130], [880, 80], [950, 190], [120, 230], [560, 200], [820, 260], [690, 210]];
      for (var i = 0; i < pts.length; i++) {
        var r = 2.5 + (i % 3) * 1.6;
        out += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="' + r + '" fill="#FDE68A" opacity="' + (0.35 + (i % 3) * 0.18).toFixed(2) + '"/>';
      }
    } else {
      out += '<circle cx="120" cy="84" r="46" fill="#FDE047" opacity="0.9"/>' +
        '<circle cx="120" cy="84" r="64" fill="#FDE047" opacity="0.18"/>';
    }
    return out;
  }

  function buildSceneSvg(scene, theme, side, spotsInfo, hints) {
    theme = theme || { bg: ['#CDEBFF', '#F0F9E3'], ground: '#A7D98A', id: 'park' };
    var bgId = 'sdbg' + side;
    var svg = '<svg class="sd-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">';
    svg += '<defs><linearGradient id="' + bgId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + (theme.bg && theme.bg[0] || '#CDEBFF') + '"/>' +
      '<stop offset="1" stop-color="' + (theme.bg && theme.bg[1] || '#F0F9E3') + '"/></linearGradient></defs>';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#' + bgId + ')"/>';
    svg += decorative(theme.id);
    svg += '<path d="M0 548 Q 200 505 430 535 T 780 528 T 1000 540 L1000 640 L0 640 Z" fill="' + (theme.ground || '#A7D98A') + '" opacity="0.85"/>';
    svg += '<path d="M0 590 Q 260 560 520 584 T 1000 578 L1000 640 L0 640 Z" fill="' + (theme.ground || '#A7D98A') + '" opacity="0.6"/>';

    var objs = (scene && scene.objects) || [];
    var ordered = objs.slice().sort(function (a, b) {
      var sa = (a.shape === 'cloud') ? 0 : 1;
      var sb = (b.shape === 'cloud') ? 0 : 1;
      return sa - sb;
    });
    ordered.forEach(function (o) {
      var b = (side === 'B' && o.b) ? o.b : {};
      if (b.hide) return;
      var shape = b.shape || o.shape;
      var color = b.color || o.color;
      var size = o.size || 36;
      var scale = b.scale || 1;
      var rot = b.rot !== undefined ? b.rot : (o.rot || 0);
      var flip = b.flip !== undefined ? b.flip : o.flip;
      var x = o.x + (b.dx || 0);
      var y = o.y + (b.dy || 0);
      svg += '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + ((flip ? -1 : 1) * scale) + ' ' + scale + ')">' +
        shapeMarkupFull(shape, color, size) + '</g>';
    });

    /* 찾은 곳 표시 (두 장 모두) */
    (spotsInfo || []).forEach(function (sp) {
      svg += '<g class="sd-mark" data-order="' + sp.order + '">' +
        '<circle cx="' + sp.x + '" cy="' + sp.y + '" r="' + (sp.r + 10) + '" fill="none" stroke="#F59E0B" stroke-width="8" opacity="0.28"/>' +
        '<circle cx="' + sp.x + '" cy="' + sp.y + '" r="' + sp.r + '" fill="none" stroke="#F59E0B" stroke-width="5" stroke-dasharray="14 10"/>' +
        '<circle cx="' + (sp.x + sp.r * 0.78) + '" cy="' + (sp.y - sp.r * 0.78) + '" r="19" fill="#F59E0B" stroke="#FFFFFF" stroke-width="4"/>' +
        '<text x="' + (sp.x + sp.r * 0.78) + '" y="' + (sp.y - sp.r * 0.78 + 7) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#1F1300">' + sp.order + '</text>' +
        '</g>';
    });
    /* 내 힌트 표시 */
    (hints || []).forEach(function (h) {
      svg += '<g class="sd-hint"><circle cx="' + h.x + '" cy="' + h.y + '" r="' + h.r + '" fill="rgba(124,58,237,0.10)" stroke="#7C3AED" stroke-width="7" stroke-dasharray="12 12"/>' +
        '<circle cx="' + h.x + '" cy="' + h.y + '" r="' + (h.r * 0.25) + '" fill="none" stroke="#7C3AED" stroke-width="6"/></g>';
    });
    svg += '</svg>';
    return svg;
  }

  GAMES.spot_diff = {
    init: function (ui) {
      ui._lastMiss = null;
      ui._coolTimer = 0;
      ui._hintTimer = 0;
      ui._renderedRound = -1;
      ui._lockAt = 0;
    },

    stripExtra: function (st, p) {
      return (p.score !== undefined ? p.score : 0) + '점';
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui) return;
      if (f.k === 'miss') {
        ui._lastMiss = { x: f.x, y: f.y, n: f.n, at: Date.now() };
      }
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      var players = view.players || [];
      var roundOver = !!view.roundOver;
      var playing = view.phase === 'playing' && !roundOver;
      var sNow = NB.estServerNow ? NB.estServerNow() : 0;
      var cooling = view.cooldownUntil && view.cooldownUntil > sNow;
      var coolLeft = cooling ? Math.max(0.1, view.cooldownUntil - sNow) : 0;

      var wrap = el('div', 'sd-wrap');
      board.appendChild(wrap);

      /* ---- 상단: 라운드 · 진행 · 점수 ---- */
      var head = el('div', 'sd-head');
      var rchip = el('div', 'sd-roundchip');
      rchip.appendChild(el('b', '', '라운드 ' + (view.roundNo || 1)));
      rchip.appendChild(el('span', '', '/' + (view.rounds || 3)));
      head.appendChild(rchip);
      var foundN = (view.found || []).length;
      var fchip = el('div', 'sd-foundchip');
      fchip.appendChild(el('b', '', String(foundN)));
      fchip.appendChild(el('span', '', '/' + (view.spotsTotal || 0) + '곳 발견'));
      head.appendChild(fchip);
      wrap.appendChild(head);

      var scores = el('div', 'sd-scores');
      players.forEach(function (p, i) {
        var ch = el('div', 'sd-scorechip' + (i === me ? ' me' : '') + (p.bot ? ' bot' : ''));
        var av = (NB.avatar && NB.avatar.playerChip) ? NB.avatar.playerChip(p, i) : el('span', 'pavatar', (p.name || '?').slice(0, 1));
        if (!(NB.avatar && NB.avatar.ofSeat && NB.avatar.ofSeat(i))) av.style.background = p.bot ? 'linear-gradient(140deg,#7C3AED,#4C1D95)' : NB.PLAYER_GRADS[i % 4];
        ch.appendChild(av);
        ch.appendChild(el('span', 'sd-sname', (p.name || '?') + (i === me ? ' (나)' : '')));
        ch.appendChild(el('b', 'sd-sscore', String(p.score !== undefined ? p.score : (view.scores ? view.scores[i] : 0))));
        scores.appendChild(ch);
      });
      wrap.appendChild(scores);

      /* ---- 두 그림 ---- */
      var theme = view.theme || { id: 'park', bg: ['#CDEBFF', '#F0F9E3'], ground: '#A7D98A' };
      var hintsActive = (view.hints || []).filter(function (h) { return h.until > sNow; });
      var pics = el('div', 'sd-pics' + (cooling ? ' cooling' : '') + (roundOver ? ' ended' : ''));
      var missMark = '';
      if (ui._lastMiss && Date.now() - ui._lastMiss.at < 900) {
        missMark = true;
      }
      ['A', 'B'].forEach(function (side) {
        var pic = el('div', 'sd-pic sd-pic-' + side);
        pic.setAttribute('data-side', side);
        var layer = el('div', 'sd-svgwrap');
        var svgHtml = buildSceneSvg(view.scene, theme, side, view.spotsInfo || [], hintsActive);
        if (missMark) {
          svgHtml = svgHtml.replace('</svg>', '<g class="sd-missx"><line x1="' + (ui._lastMiss.x - 26) + '" y1="' + (ui._lastMiss.y - 26) + '" x2="' + (ui._lastMiss.x + 26) + '" y2="' + (ui._lastMiss.y + 26) + '" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/><line x1="' + (ui._lastMiss.x + 26) + '" y1="' + (ui._lastMiss.y - 26) + '" x2="' + (ui._lastMiss.x - 26) + '" y2="' + (ui._lastMiss.y + 26) + '" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/></g></svg>');
        }
        layer.innerHTML = svgHtml;
        pic.appendChild(layer);
        pic.appendChild(el('span', 'sd-pic-tag', side));
        (function (node) {
          var handler = function (ev) {
            if (!playing) return;
            if (ui._lockAt && Date.now() - ui._lockAt < 120) return;
            var nowS = NB.estServerNow ? NB.estServerNow() : 0;
            if (view.cooldownUntil && view.cooldownUntil > nowS) { ctx.toast('오답 쿨타임! 잠깐만요', '', 1200); return; }
            var r = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
            if (!r || !r.width) return;
            var x = (ev.clientX - r.left) / r.width * W;
            var y = (ev.clientY - r.top) / r.height * H;
            if (x < 0 || x > W || y < 0 || y > H) return;
            ui._lockAt = Date.now();
            ctx.sfx('tap');
            ctx.send({ type: 'find', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
          };
          node.onclick = handler;
        })(pic);
        pics.appendChild(pic);
      });
      wrap.appendChild(pics);
      ui._sdPics = pics;

      /* ---- 상태 배너 (라운드 종료/쿨타임/힌트) ---- */
      if (roundOver) {
        var rb = el('div', 'sd-banner roundend');
        var rn = el('b', '', '라운드 ' + (view.roundNo || 1) + ' 종료!');
        rb.appendChild(rn);
        var parts = [];
        players.forEach(function (p, i) { parts.push((p.name || '?') + ' ' + (view.scores ? view.scores[i] : p.score) + '점'); });
        rb.appendChild(el('span', '', parts.join(' · ')));
        wrap.appendChild(rb);
      } else if (cooling) {
        var cb = el('div', 'sd-banner cool');
        cb.textContent = '오답! ' + coolLeft.toFixed(1) + '초 뒤에 다시 찾을 수 있어요';
        wrap.appendChild(cb);
      } else if (hintsActive.length) {
        wrap.appendChild(el('div', 'sd-banner hint', '보라색 동그라미가 힌트예요!'));
      }

      /* ---- 컨트롤: 힌트 버튼 / 상태 ---- */
      if (view.phase !== 'playing') return;
      if (roundOver) {
        var n0 = el('div', 'pill-note');
        n0.textContent = '다음 라운드 준비 중…';
        controls.appendChild(n0);
        return;
      }
      var ctrl = el('div', 'sd-ctrl');
      var leftHint = view.hintsLeft || 0;
      if (leftHint > 0) {
        var hb = el('button', 'btn ghost sd-hintbtn', '힌트 (' + leftHint + '회 · -4점)');
        hb.type = 'button';
        hb.disabled = cooling;
        NB.press(hb, function () {
          if (hb.disabled) return;
          hb.disabled = true;
          ctx.sfx('tap');
          ctx.send({ type: 'hint' });
        });
        ctrl.appendChild(hb);
      }
      var tip = el('div', 'pill-note sd-tip');
      tip.textContent = cooling ? '오답 쿨타임 중…' : '다른 곳을 탭하면 +10점! 두 그림 중 아무 곳이나';
      ctrl.appendChild(tip);
      controls.appendChild(ctrl);

      /* ---- 타이머에 맞춘 자동 갱신 (쿨타임 · 힌트 만료) ---- */
      if (ui._coolTimer) { clearTimeout(ui._coolTimer); ui._coolTimer = 0; }
      if (ui._hintTimer) { clearTimeout(ui._hintTimer); ui._hintTimer = 0; }
      if (cooling) {
        ui._coolTimer = setTimeout(function () { if (ctx.rerender) ctx.rerender(); }, Math.ceil(coolLeft * 1000) + 60);
      }
      if (hintsActive.length) {
        var soonest = Infinity;
        hintsActive.forEach(function (h) { var d = (h.until - sNow) * 1000; if (d < soonest) soonest = d; });
        ui._hintTimer = setTimeout(function () { if (ctx.rerender) ctx.rerender(); }, Math.max(200, Math.ceil(soonest) + 60));
      }
      /* 오답 X 표시 지우기 */
      if (missMark) {
        setTimeout(function () { if (ctx.rerender && NB.room && NB.room.state && NB.room.state.game === 'spot_diff') ctx.rerender(); }, 950);
      }
    },
  };
})();
