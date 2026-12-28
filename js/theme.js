/* 빅게임 — 테마 (js/theme.js)
   v1.9.6 — 🐻 곰 테마(기본 · 따뜻한 우드 토이) ↔ 🐱 고양이 테마(딸기우유 핑크 + 리본 고양이) 원터치 전환.
   - html[data-theme="bear"|"kitty"] · localStorage 'mt_theme' 영구 저장 (새로고침/재접속 유지)
   - 색·배경·카드·선반·로비 로고는 css/theme_kitty.css 가 html[data-theme="kitty"] 아래에서 덮어쓴다.
   - 곰 테마는 기존 그대로 100% 유지된다. */
(function () {
  'use strict';
  var NB = window.NB;
  var THEMES = ['bear', 'kitty'];
  NB.theme = 'bear';

  function readTheme() {
    var v = null;
    try { v = NB.readLocal('mt_theme'); } catch (e) {}
    return THEMES.indexOf(v) >= 0 ? v : 'bear';
  }

  function themeTxt(key, fallback) {
    try {
      if (NB.TEXT && NB.TEXT.theme && NB.TEXT.theme[key]) return NB.TEXT.theme[key];
    } catch (e) {}
    return fallback;
  }

  function updateThemeUI() {
    var root = document.documentElement || document.body;
    if (root && root.setAttribute) root.setAttribute('data-theme', NB.theme);
    var btn = document.getElementById ? document.getElementById('btn-theme') : null;
    if (btn) {
      btn.setAttribute('aria-checked', NB.theme === 'kitty' ? 'true' : 'false');
      btn.setAttribute('aria-label', NB.theme === 'kitty' ? themeTxt('toBear', '곰 테마로 바꾸기') : themeTxt('toKitty', '고양이 테마로 바꾸기'));
      btn.setAttribute('title', NB.theme === 'kitty' ? themeTxt('toBear', '곰 테마로 바꾸기') : themeTxt('toKitty', '고양이 테마로 바꾸기'));
      if (btn.classList) {
        btn.classList.toggle('is-kitty', NB.theme === 'kitty');
        btn.classList.toggle('is-bear', NB.theme !== 'kitty');
      }
    }
    var bear = document.getElementById ? document.getElementById('theme-opt-bear') : null;
    var cat = document.getElementById ? document.getElementById('theme-opt-kitty') : null;
    if (bear && bear.classList) bear.classList.toggle('on', NB.theme !== 'kitty');
    if (cat && cat.classList) cat.classList.toggle('on', NB.theme === 'kitty');
  }
  NB.updateThemeUI = updateThemeUI;

  NB.setTheme = function (key, opts) {
    if (THEMES.indexOf(key) < 0) key = 'bear';
    var changed = key !== NB.theme;
    NB.theme = key;
    try { NB.writeLocal('mt_theme', key); } catch (e) {}
    updateThemeUI();
    if (changed && NB.rerenderNow) { try { NB.rerenderNow(); } catch (e2) {} }
    if (changed && NB.renderGameGrid) { try { NB.renderGameGrid(); } catch (e3) {} }
    if (changed && !(opts && opts.silent)) { try { NB.sfx.play('tap'); } catch (e4) {} }
  };

  NB.toggleTheme = function () {
    NB.setTheme(NB.theme === 'kitty' ? 'bear' : 'kitty');
  };

  NB.initTheme = function () {
    NB.theme = readTheme();
    updateThemeUI();
    var btn = document.getElementById ? document.getElementById('btn-theme') : null;
    if (btn) btn.onclick = function () { NB.toggleTheme(); };
  };
})();
