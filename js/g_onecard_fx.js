/* 빅게임 — 원카드 카드 내는 연출 (B안 · v2.6.0, js/g_onecard_fx.js)
   · 손패 → 중앙 더미: 쫀득한 호 궤적 (CSS transform/opacity + calc — 레이아웃 리플로우 0)
   · 얇고 선명한 황금빛 호 트레일: SVG <path pathLength="1"> 를 stroke-dashoffset 으로 그린다 (blur 필터 없음)
   · 착지 순간 은은한 방사형 임팩트 링 (.oc-impact-ring)
   · 부드러운 쿠션 바운스 흔들림: core.js NB.fx.cushion() + css/g_onecard_v260.css 의 #app.cushion
   - g_onecard.js 의 fx() 가 카드 노드를 만들어 NB.ocFx.fly(node, {...}) 로 넘긴다. */
(function () {
  'use strict';
  var NB = window.NB;
  var OCX = {};
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function fxLayer() { return document.getElementById('fx-layer'); }

  /* 착지 방사형 임팩트 링 (x, y = 화면 px 중심) */
  OCX.ring = function (x, y) {
    var layer = fxLayer();
    if (!layer) return null;
    var r = document.createElement('div');
    r.className = 'oc-impact-ring';
    r.setAttribute('aria-hidden', 'true');
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    layer.appendChild(r);
    setTimeout(function () { try { if (r.parentNode) r.parentNode.removeChild(r); } catch (e) {} }, 560);
    return r;
  };

  /* 황금빛 호 트레일 — 시작 중심(x0,y0) → 도착 중심(x1,y1), 꼭대기 높이 arc(px)의 2차 베지어 */
  OCX.trail = function (x0, y0, x1, y1, arc, delay) {
    var layer = fxLayer();
    if (!layer || !document.createElementNS) return null;
    try {
      var W = window.innerWidth || 390, H = window.innerHeight || 844;
      var cxp = (x0 + x1) / 2;
      var cyp = (y0 + y1) / 2 - arc * 2;   /* B(0.5) = 중점 + (0, -arc) 이 되는 조절점 */
      var d = 'M ' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
              ' Q ' + cxp.toFixed(1) + ' ' + cyp.toFixed(1) +
              ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
      var svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'oc-trail');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.style.setProperty('--d', (delay || 0) + 'ms');
      ['oc-trail-glow', 'oc-trail-line'].forEach(function (cls) {
        var p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', cls);
        p.setAttribute('pathLength', '1');
        p.setAttribute('vector-effect', 'non-scaling-stroke');
        svg.appendChild(p);
      });
      layer.appendChild(svg);
      setTimeout(function () { try { if (svg.parentNode) svg.parentNode.removeChild(svg); } catch (e) {} }, (delay || 0) + 980);
      return svg;
    } catch (e) { return null; }
  };

  /* 카드 비행 — node: .oc-fly 요소(내용물 = 카드), o = { x0, y0, x1, y1, w, h, arc, delay, ms, kind }
     시작 좌상단 (x0,y0) → 도착 좌상단 (x1,y1). kind: 'play'(기본) | 'draw' */
  OCX.fly = function (node, o) {
    var layer = fxLayer();
    if (!layer || !node) return;
    o = o || {};
    var x0 = o.x0 || 0, y0 = o.y0 || 0, x1 = o.x1 || 0, y1 = o.y1 || 0;
    var w = o.w || 72, h = o.h || 96;
    var arc = (typeof o.arc === 'number') ? o.arc : 52;
    var delay = o.delay || 0;
    var ms = o.ms || (o.kind === 'draw' ? 440 : 540);
    node.style.setProperty('--x0', x0 + 'px');
    node.style.setProperty('--y0', y0 + 'px');
    node.style.setProperty('--dx', (x1 - x0) + 'px');
    node.style.setProperty('--dy', (y1 - y0) + 'px');
    node.style.setProperty('--arc', arc + 'px');
    node.style.animationDelay = delay + 'ms';
    node.style.animationFillMode = 'both';
    layer.appendChild(node);
    /* 황금 호 트레일 + 착지 임팩트 링 */
    var xc0 = x0 + w / 2, yc0 = y0 + h / 2, xc1 = x1 + w / 2, yc1 = y1 + h / 2;
    OCX.trail(xc0, yc0, xc1, yc1, arc, delay);
    var landAt = delay + Math.round(ms * 0.86);
    setTimeout(function () { OCX.ring(xc1, yc1); }, landAt);
    setTimeout(function () { try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {} }, delay + ms + 90);
  };

  NB.ocFx = OCX;
})();
