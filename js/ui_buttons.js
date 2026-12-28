/* 미니멀 테이블 — 공통 버튼·터치 (ui_buttons.js)
   담당: NB.press(터치 즉시 반응 + click 중복 방지), NB.btn(버튼·알약·칩 빌더, 한 번만 누르기 잠금).
   버튼 모양/동작 감각을 바꾸려면 이 파일 하나만 보면 됩니다. */
(function () {
  'use strict';
  var NB = window.NB;
  var el = NB.el;

  /* 즉각 반응 헬퍼: 터치/마우스는 pointerdown 에서 먼저 실행하고 이어지는 click 은 중복 무시.
     (click 만 보내는 환경·테스트에서는 onclick 이 그대로 동작한다) */
  function press(node, fn) {
    if (!node) return node;
    node.onclick = function (ev) {
      if (node.__pdAt && (Date.now() - node.__pdAt) < 900) { node.__pdAt = 0; return; }
      fn(ev);
    };
    if (node.addEventListener) {
      node.addEventListener('pointerdown', function (ev) {
        if (ev && ev.isPrimary === false) return;
        if (ev && ev.pointerType === 'mouse' && ev.button !== undefined && ev.button !== 0) return;
        if (node.disabled) return;
        node.__pdAt = Date.now();
        fn(ev);
      }, { passive: true });
    }
    return node;
  }


  function pickOpts(base, opts) {
    var out = {};
    var k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    for (k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) out[k] = opts[k];
    return out;
  }

  /* NB.btn.make — <button type="button"> 를 같은 규칙으로 만든다.
     opts: { cls, text, aria, id, data:{...}, disabled, children:[node...], onClick, press:false } */
  function make(text, cls, opts) {
    opts = opts || {};
    var b = document.createElement('button');
    b.type = opts.type || 'button';
    if (cls) b.className = cls;
    if (text !== undefined && text !== null) b.textContent = text;
    if (opts.aria) b.setAttribute('aria-label', opts.aria);
    if (opts.id) b.id = opts.id;
    if (opts.data) {
      for (var dk in opts.data) {
        if (Object.prototype.hasOwnProperty.call(opts.data, dk) && opts.data[dk] !== undefined && opts.data[dk] !== null) {
          b.setAttribute('data-' + dk, String(opts.data[dk]));
        }
      }
    }
    if (opts.children) {
      for (var i = 0; i < opts.children.length; i++) if (opts.children[i]) b.appendChild(opts.children[i]);
    }
    if (opts.disabled) b.disabled = true;
    if (opts.onClick) {
      if (opts.press === false) b.onclick = opts.onClick;
      else press(b, opts.onClick);
    }
    return b;
  }

  /* 알약 버튼(한 줄) */
  function pill(text, cls, opts) { return make(text, cls, opts); }

  /* 칩 버튼: 'chip' 기본 클래스 + 켜짐(on) */
  function chip(text, cls, opts) {
    opts = opts || {};
    var c = 'chip' + (opts.on ? ' on' : '') + (cls ? ' ' + cls : '');
    return make(text, c, pickOpts(opts, { on: undefined }));
  }

  /* 두 줄 버튼(인디언 포커 등): [메인 / 보조 라벨] — 기존 ip-btn-main / ip-btn-sub 구조 그대로 */
  function twoLine(mainText, subText, cls, opts) {
    opts = opts || {};
    var mainCls = opts.mainCls || 'ip-btn-main';
    var subCls = opts.subCls || 'ip-btn-sub';
    var kids = [el('span', mainCls, mainText)];
    if (subText !== undefined && subText !== null && subText !== '') kids.push(el('span', subCls, subText));
    return make(null, cls, pickOpts(opts, { children: kids }));
  }

  /* scope 안의 모든 버튼을 잠근다 (중복 요청 방지) */
  function lockAll(scope, skip) {
    var all = scope && scope.querySelectorAll ? scope.querySelectorAll('button') : [];
    for (var i = 0; i < all.length; i++) if (all[i] !== skip) all[i].disabled = true;
    return all.length;
  }

  NB.press = press;
  NB.btn = { make: make, pill: pill, chip: chip, twoLine: twoLine, lockAll: lockAll };
})();
