/* 미니멀 테이블 — 조명(낮/노을/밤) · 배경 전환 (mood.js)
   담당: data-mood 속성 · 조명 토큰 UI · LumenBG 배경 연동 · mt_mood 저장. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var MOOD_META = {
    day: { label: '낮', icon: '☀️' },
    sunset: { label: '노을', icon: '🌇' },
    night: { label: '밤', icon: '🌙' }
  };
  var MOOD_ORDER = ['day', 'sunset', 'night'];
  var readLocal = NB.readLocal, writeLocal = NB.writeLocal, setRootAttr = NB.setRootAttr;

  NB.mood = 'day';

  function updateMoodUI() {
    var btns = document.querySelectorAll ? document.querySelectorAll('.mood-btn') : [];
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', btns[i].getAttribute('data-mood') === NB.mood);
    }
    var meta = MOOD_META[NB.mood] || MOOD_META.day;
    ['btn-mood-room', 'btn-mood-game'].forEach(function (id) {
      var b = $(id);
      if (b) b.textContent = meta.icon + ' ' + meta.label;
    });
  }
  NB.updateMoodUI = updateMoodUI;

  NB.setMood = function (key, opts) {
    if (!MOOD_META[key]) key = 'day';
    var changed = key !== NB.mood;
    NB.mood = key;
    setRootAttr('data-mood', key);
    if (changed) writeLocal('mt_mood', key);
    updateMoodUI();
    if (window.LumenBG && window.LumenBG.setMood) {
      try { window.LumenBG.setMood(key, !!(opts && opts.instant)); } catch (e) {}
    }
    /* 조명이 바뀌면 보드/타일 색(무드 토큰)도 바로 다시 그려 흰 화면 깜박임 없이 맞춘다 */
    if (changed && NB.rerenderNow) { try { NB.rerenderNow(); } catch (e3) {} }
    if (changed && !(opts && opts.silent)) { try { NB.sfx.play('tap'); } catch (e2) {} }
  };

  NB.cycleMood = function () {
    var i = MOOD_ORDER.indexOf(NB.mood);
    NB.setMood(MOOD_ORDER[(i + 1) % MOOD_ORDER.length]);
  };

  function initLumen() {
    var saved = readLocal('mt_mood');
    if (!MOOD_META[saved]) {
      saved = 'day';
      try {
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) saved = 'night';
      } catch (e) {}
    }
    NB.mood = saved;
    setRootAttr('data-mood', saved);
    setRootAttr('data-tilt', '3d');

    if (window.LumenBG && window.LumenBG.init) {
      try { window.LumenBG.init({ mood: NB.mood }); } catch (e2) {}
    }
    var segBtns = document.querySelectorAll ? document.querySelectorAll('.mood-btn') : [];
    for (var i = 0; i < segBtns.length; i++) {
      (function (b) {
        b.onclick = function () { NB.setMood(b.getAttribute('data-mood')); };
      })(segBtns[i]);
    }
    ['btn-mood', 'btn-mood-room', 'btn-mood-game'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = function () { NB.cycleMood(); };
    });
    updateMoodUI();
  }
  NB.initLumen = initLumen;

})();
