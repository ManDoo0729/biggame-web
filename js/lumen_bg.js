/* 미니멀 테이블 — 배경(따뜻한 햇살 미니멀 카페 벽면) 전환만 담당하는 가벼운 모듈
   - 실제 그림은 style.css 의 #lumen-stage 레이어(CSS 그라디언트 + 경량 SVG 실루엣)가 그린다.
   - WebGL · Canvas · requestAnimationFrame 없음 → 배터리·발열·프레임 부담 0.
   - data-mood="day|sunset|night" 속성만 바꾸면 CSS 트랜지션으로 부드럽게 조명이 바뀐다. */
(function () {
  'use strict';
  var MOODS = ['day', 'sunset', 'night'];
  var S = { mood: 'day', inited: false };

  function apply(key, instant) {
    if (MOODS.indexOf(key) < 0) key = 'day';
    S.mood = key;
    var root = document.documentElement || document.body;
    if (root && root.setAttribute) root.setAttribute('data-mood', key);
    var stage = document.getElementById ? document.getElementById('lumen-stage') : null;
    if (stage && stage.classList) {
      if (instant) stage.classList.add('no-fade');
      else stage.classList.remove('no-fade');
    }
  }

  var api = {
    init: function (opts) { S.inited = true; apply((opts && opts.mood) || 'day', true); return api; },
    setMood: function (key, instant) { apply(key, !!instant); return api; },
    state: function () { return { mode: 'css', mood: S.mood, inited: S.inited }; },
  };
  window.LumenBG = api;
})();
