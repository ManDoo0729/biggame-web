/* 빅게임 — 틀린그림찾기 (Spot the Difference) · v2.3.0 고급 일러스트 장면 2장
   - 서버가 img/spot/<장면>_a.webp · _b.webp (1080×720 WebP) 두 장을 내려 준다.
   - 그림 위 투명 오버레이(SVG, viewBox 0 0 1000 667)에 찾은 곳 체크 링 · 힌트 링 · 오답 X 를 그린다.
   - 찾은 곳 좌표(spotsInfo)는 서버가 '찾은 뒤에만' 내려 주며, 맞았는지는 서버가 타원 히트박스로 판정한다. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;
  var W = 1000, H = 667;

  function fmt1(n) { return (Math.round(Number(n) * 10) / 10); }

  /* 찾은 곳 — 금색 글로우 링 + 초록 점선 체크 링 + 체크 배지 + 순서번호 */
  function markSvg(sp) {
    var x = Number(sp.x), y = Number(sp.y);
    var rx = Number(sp.rx !== undefined ? sp.rx : (sp.r || 46));
    var ry = Number(sp.ry !== undefined ? sp.ry : (sp.r || 46));
    var bx = x + rx * 0.72, by = y - ry * 0.72;
    if (bx > W - 26) bx = W - 26;
    if (by < 26) by = 26;
    var s = '<g class="sd-mark" data-order="' + sp.order + '" data-spot="' + sp.id + '">';
    s += '<ellipse class="sd-glow" cx="' + x + '" cy="' + y + '" rx="' + fmt1(rx + 9) + '" ry="' + fmt1(ry + 9) + '" fill="rgba(250,204,21,0.12)" stroke="#FACC15" stroke-width="6" opacity="0.55"/>';
    s += '<ellipse class="sd-ring" cx="' + x + '" cy="' + y + '" rx="' + fmt1(rx) + '" ry="' + fmt1(ry) + '" fill="none" stroke="#22C55E" stroke-width="5.5" stroke-dasharray="16 9" stroke-linecap="round"/>';
    s += '<circle class="sd-badge" cx="' + fmt1(bx) + '" cy="' + fmt1(by) + '" r="21" fill="#16A34A" stroke="#FFFFFF" stroke-width="4"/>';
    s += '<path d="M' + fmt1(bx - 9) + ' ' + fmt1(by + 0.5) + ' l6.5 7 l12 -13" fill="none" stroke="#FFFFFF" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<circle cx="' + fmt1(x - rx * 0.76) + '" cy="' + fmt1(y + ry * 0.74) + '" r="13" fill="#F59E0B" stroke="#FFFFFF" stroke-width="3"/>';
    s += '<text x="' + fmt1(x - rx * 0.76) + '" y="' + fmt1(y + ry * 0.74 + 5) + '" text-anchor="middle" font-size="16" font-weight="800" fill="#3B2400" font-family="system-ui,sans-serif">' + sp.order + '</text>';
    s += '</g>';
    return s;
  }

  function hintSvg(h) {
    var x = Number(h.x), y = Number(h.y);
    var rx = Number(h.rx !== undefined ? h.rx : (h.r || 46));
    var ry = Number(h.ry !== undefined ? h.ry : (h.r || 46));
    return '<g class="sd-hint">' +
      '<ellipse class="sd-hint-glow" cx="' + x + '" cy="' + y + '" rx="' + fmt1(rx + 6) + '" ry="' + fmt1(ry + 6) + '" fill="rgba(124,58,237,0.12)" stroke="#7C3AED" stroke-width="6" stroke-dasharray="13 11"/>' +
      '<ellipse cx="' + x + '" cy="' + y + '" rx="' + fmt1(rx * 0.3) + '" ry="' + fmt1(ry * 0.3) + '" fill="none" stroke="#7C3AED" stroke-width="5"/>' +
      '</g>';
  }

  function missSvg(m) {
    if (!m) return '';
    var x = Number(m.x), y = Number(m.y);
    return '<g class="sd-missx">' +
      '<circle cx="' + x + '" cy="' + y + '" r="34" fill="rgba(239,68,68,0.16)" stroke="rgba(239,68,68,0.45)" stroke-width="3"/>' +
      '<line x1="' + (x - 22) + '" y1="' + (y - 22) + '" x2="' + (x + 22) + '" y2="' + (y + 22) + '" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/>' +
      '<line x1="' + (x + 22) + '" y1="' + (y - 22) + '" x2="' + (x - 22) + '" y2="' + (y + 22) + '" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/>' +
      '</g>';
  }

  function overlaySvg(spotsInfo, hints, miss) {
    var s = '<svg class="sd-overlay-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">';
    (spotsInfo || []).forEach(function (sp) { s += markSvg(sp); });
    (hints || []).forEach(function (h) { s += hintSvg(h); });
    if (miss) s += missSvg(miss);
    s += '</svg>';
    return s;
  }

  GAMES.spot_diff = {
    init: function (ui) {
      ui._lastMiss = null;
      ui._coolTimer = 0;
      ui._hintTimer = 0;
      ui._missTimer = 0;
      ui._renderedRound = -1;
      ui._lockAt = 0;
      ui._sdSeenFound = {};
    },

    stripExtra: function (st, p) {
      return (p.score !== undefined ? p.score : 0) + '점';
    },

    fx: function (f) {
      var ui = NB.ui;
      if (!ui || !f) return;
      if (f.k === 'miss') {
        ui._lastMiss = { x: f.x, y: f.y, n: f.n, at: Date.now() };
        try { NB.sfx.play('miss'); } catch (e0) {}
        try { NB.haptic(18); } catch (e0b) {}
      } else if (f.k === 'found') {
        try { NB.sfx.play(f.seat === NB.mySeat ? 'found' : 'tap'); } catch (e1) {}
        if (f.seat === NB.mySeat) { try { NB.haptic(16); } catch (e1b) {} }
      } else if (f.k === 'hint') {
        try { NB.sfx.play('tap'); } catch (e2) {}
      } else if (f.k === 'round_start') {
        try { NB.sfx.play('round'); } catch (e3) {}
        ui._lastMiss = null;
        ui._sdSeenFound = {};
      } else if (f.k === 'round_end') {
        try { NB.sfx.play('reveal'); } catch (e4) {}
        ui._lastMiss = null;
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

      var wrap = el('div', 'sd-wrap sd2-wrap');
      board.appendChild(wrap);

      /* ---- 상단: 라운드 · 장면 이름 · 진행 ---- */
      var head = el('div', 'sd-head');
      var rchip = el('div', 'sd-roundchip');
      rchip.appendChild(el('b', '', '라운드 ' + (view.roundNo || 1)));
      rchip.appendChild(el('span', '', '/' + (view.rounds || 3)));
      head.appendChild(rchip);
      var theme = view.theme || {};
      var themeName = theme.name || '고급 일러스트';
      head.appendChild(el('div', 'sd-themepill', '🖼 ' + themeName));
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

      /* ---- 두 그림 (위 A · 아래 B) ---- */
      var imgA = theme.imageA || (view.scene && view.scene.imageA) || '';
      var imgB = theme.imageB || (view.scene && view.scene.imageB) || '';
      var hintsActive = (view.hints || []).filter(function (h) { return h.until > sNow; });
      var missFresh = !!(ui._lastMiss && (Date.now() - ui._lastMiss.at) < 850);
      var missArg = missFresh ? { x: ui._lastMiss.x, y: ui._lastMiss.y } : null;

      var pics = el('div', 'sd-pics sd2-pics' + (cooling ? ' cooling' : '') + (roundOver ? ' ended' : '') + (missFresh ? ' shake' : ''));
      ['A', 'B'].forEach(function (side) {
        var pic = el('div', 'sd-pic sd-pic-' + side + (missFresh ? ' shake' : ''));
        pic.setAttribute('data-side', side);
        var img = el('img', 'sd-img');
        img.src = side === 'A' ? imgA : imgB;
        img.alt = themeName + ' ' + side + ' 그림';
        img.setAttribute('draggable', 'false');
        img.setAttribute('decoding', 'async');
        img.setAttribute('loading', 'eager');
        img.onerror = function () { pic.classList.add('sd-img-err'); };
        pic.appendChild(img);
        var ov = el('div', 'sd-overlay');
        ov.innerHTML = overlaySvg(view.spotsInfo || [], hintsActive, missArg);
        pic.appendChild(ov);
        pic.appendChild(el('span', 'sd-pic-tag', side));
        (function (node) {
          node.onclick = function (ev) {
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
        })(pic);
        pics.appendChild(pic);
      });
      wrap.appendChild(pics);
      ui._sdPics = pics;

      /* ---- 상태 배너 ---- */
      if (roundOver) {
        var rb = el('div', 'sd-banner roundend');
        rb.appendChild(el('b', '', '라운드 ' + (view.roundNo || 1) + ' 종료!'));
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
      } else if (missFresh) {
        wrap.appendChild(el('div', 'sd-banner cool', '땡! 다른 곳이에요 — 다시 찾아보세요'));
      }

      /* ---- 컨트롤: 힌트 버튼 ---- */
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
      tip.textContent = cooling ? '오답 쿨타임 중…' : '다른 곳 5곳을 두 그림 중 아무 곳이나 탭!';
      ctrl.appendChild(tip);
      controls.appendChild(ctrl);

      /* ---- 자동 갱신 타이머 (쿨타임 · 힌트 만료 · 오답 흔들림) ---- */
      if (ui._coolTimer) { clearTimeout(ui._coolTimer); ui._coolTimer = 0; }
      if (ui._hintTimer) { clearTimeout(ui._hintTimer); ui._hintTimer = 0; }
      if (ui._missTimer) { clearTimeout(ui._missTimer); ui._missTimer = 0; }
      if (cooling) {
        ui._coolTimer = setTimeout(function () { if (ctx.rerender) ctx.rerender(); }, Math.ceil(coolLeft * 1000) + 60);
      }
      if (hintsActive.length) {
        var soonest = Infinity;
        hintsActive.forEach(function (h) { var d = (h.until - sNow) * 1000; if (d < soonest) soonest = d; });
        ui._hintTimer = setTimeout(function () { if (ctx.rerender) ctx.rerender(); }, Math.max(200, Math.ceil(soonest) + 60));
      }
      if (missFresh) {
        var leftMiss = Math.max(120, 880 - (Date.now() - ui._lastMiss.at));
        ui._missTimer = setTimeout(function () {
          ui._lastMiss = null;
          if (ctx.rerender && NB.room && NB.room.state && NB.room.state.game === 'spot_diff') ctx.rerender();
        }, leftMiss);
      }
    },
  };
})();
