/* 미니멀 테이블 — 사운드·진동 (sound.js)
   담당: Web Audio 합성 효과음(SFX 프리셋), 소리 ON/OFF, 진동(haptic), 소리 버튼 아이콘 동기화.
   효과음을 바꾸려면 아래 bank(프리셋)만 수정하세요. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var readSession = NB.readSession;
  var writeSession = NB.writeSession;

  function haptic(ms) { try { if (navigator && navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) {} }
  NB.haptic = haptic;

  /* ---------------- sound ---------------- */
  var SFX = (function () {
    var ctx;
    function getCtx() {
      if (ctx === undefined) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { ctx = null; return null; }
        try { ctx = new AC(); } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    function muted() { return readSession('nb_mute') === '1'; }
    function tone(freq, dur, type, gain, when, slideTo) {
      var c = getCtx();
      if (!c || muted()) return;
      try {
        var t0 = c.currentTime + (when || 0);
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(c.destination);
        o.start(t0); o.stop(t0 + dur + 0.03);
      } catch (e) {}
    }
    function noise(dur, gain, when, hp) {
      var c = getCtx();
      if (!c || muted()) return;
      try {
        var t0 = c.currentTime + (when || 0);
        var len = Math.max(1, Math.floor(c.sampleRate * dur));
        var buf = c.createBuffer(1, len, c.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        var src = c.createBufferSource(); src.buffer = buf;
        var g = c.createGain(); g.gain.value = gain || 0.1;
        var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 400;
        src.connect(f); f.connect(g); g.connect(c.destination);
        src.start(t0);
      } catch (e) {}
    }
    var bank = {
      tap: function () { tone(620, 0.05, 'triangle', 0.045); },
      flip: function () { noise(0.07, 0.08, 0, 1500); tone(400, 0.07, 'triangle', 0.05, 0, 640); },
      bell: function () {
        var fs = [880, 1320, 1760, 2640];
        for (var i = 0; i < fs.length; i++) tone(fs[i], 0.9 - i * 0.12, 'sine', 0.09 - i * 0.015);
        noise(0.05, 0.08, 0, 3000);
      },
      wrong: function () { tone(190, 0.28, 'sawtooth', 0.08, 0, 90); tone(150, 0.3, 'square', 0.04, 0.05, 80); },
      combo: function () {
        var fs = [660, 880, 1100, 1320];
        for (var i = 0; i < fs.length; i++) tone(fs[i], 0.12, 'triangle', 0.07, i * 0.06);
      },
      move: function () { tone(240, 0.08, 'sine', 0.07, 0, 150); noise(0.04, 0.05, 0, 800); },
      wall: function () { noise(0.09, 0.12, 0, 900); tone(140, 0.12, 'square', 0.06, 0, 90); },
      reveal: function () { tone(880, 0.12, 'sine', 0.08); tone(1320, 0.16, 'sine', 0.07, 0.07); },
      revealBad: function () { tone(330, 0.16, 'sawtooth', 0.07, 0, 200); },
      place: function () { tone(520, 0.07, 'triangle', 0.06, 0, 420); noise(0.03, 0.05, 0, 2000); },
      draw: function () { noise(0.06, 0.07, 0, 1200); tone(330, 0.06, 'triangle', 0.04); },
      play: function () { noise(0.05, 0.09, 0, 1600); tone(480, 0.07, 'triangle', 0.06, 0, 300); },
      attack: function () { noise(0.1, 0.14, 0, 700); tone(120, 0.22, 'sawtooth', 0.1, 0, 60); },
      onecard: function () { tone(740, 0.1, 'square', 0.06); tone(988, 0.16, 'square', 0.06, 0.1); },
      myturn: function () { tone(660, 0.09, 'triangle', 0.065); tone(990, 0.15, 'triangle', 0.06, 0.09); noise(0.03, 0.04, 0, 2500); },
      dice: function () { noise(0.1, 0.12, 0, 1200); noise(0.07, 0.09, 0.07, 900); tone(240, 0.07, 'triangle', 0.05, 0.02, 160); },
      bust: function () { var fs = [300, 260, 210, 160]; for (var i = 0; i < 4; i++) tone(fs[i], 0.16, 'sawtooth', 0.07, i * 0.08); },
      catch: function () { tone(500, 0.07, 'square', 0.06); tone(700, 0.12, 'square', 0.06, 0.07); },
      win: function () {
        var fs = [523, 659, 784, 1046, 1318];
        for (var i = 0; i < fs.length; i++) tone(fs[i], 0.34, 'triangle', 0.085, i * 0.11);
        noise(0.5, 0.05, 0, 4000);
      },
      lose: function () { var fs = [392, 349, 294, 220]; for (var i = 0; i < 4; i++) tone(fs[i], 0.28, 'triangle', 0.07, i * 0.13); },
      flick: function () { noise(0.05, 0.09, 0, 2200); tone(520, 0.08, 'triangle', 0.06, 0, 240); },
      clack: function () { noise(0.03, 0.1, 0, 2600); tone(900, 0.03, 'square', 0.05, 0, 700); },
      go: function () { tone(880, 0.09, 'triangle', 0.09); tone(1320, 0.18, 'triangle', 0.08, 0.06); },
      foul: function () { tone(160, 0.3, 'sawtooth', 0.09, 0, 80); noise(0.12, 0.08, 0, 500); },
      found: function () { tone(880, 0.09, 'sine', 0.08); tone(1174, 0.12, 'sine', 0.07, 0.06); tone(1568, 0.16, 'sine', 0.06, 0.12); },
      miss: function () { tone(220, 0.12, 'square', 0.05, 0, 150); },
      round: function () { tone(520, 0.09, 'triangle', 0.055); tone(660, 0.12, 'triangle', 0.05, 0.07); },
      raise: function () { noise(0.06, 0.07, 0, 1800); tone(720, 0.07, 'triangle', 0.055, 0, 980); },
      card: function () { noise(0.05, 0.07, 0, 1800); tone(420, 0.06, 'triangle', 0.045, 0, 620); },
      /* v2.2.0 — 아발로네 구슬 굴림/탈락 · 알까기 바둑돌 낙하 (가벼운 유리/세라믹 · 묵직한 흑돌) */
      marble: function () { noise(0.035, 0.05, 0, 2400); tone(640, 0.05, 'sine', 0.035, 0, 500); },
      marbleRoll: function () { tone(360, 0.12, 'sine', 0.03, 0, 200); noise(0.09, 0.035, 0, 2600); },
      marbleDrop: function () {
        tone(1480, 0.05, 'sine', 0.06, 0, 900);
        tone(2140, 0.07, 'triangle', 0.028, 0.008);
        noise(0.03, 0.05, 0, 1800);
        tone(520, 0.1, 'sine', 0.04, 0.035, 380);
      },
      stoneDrop: function () {
        noise(0.06, 0.12, 0, 700);
        tone(190, 0.13, 'sine', 0.09, 0, 90);
        tone(660, 0.045, 'square', 0.03, 0.0, 520);
        noise(0.045, 0.06, 0.09, 900);
        tone(230, 0.09, 'sine', 0.045, 0.09, 140);
      },
      cardSlide: function () { noise(0.07, 0.055, 0, 2100); tone(380, 0.08, 'triangle', 0.04, 0, 560); },
      /* v2.3.0 — 인디언 포커 실물 칩: 집어 들기 · 휙 던지기 · 팟에 짤그랑 안착 */
      chipLift: function () { noise(0.03, 0.05, 0, 2800); tone(980, 0.045, 'triangle', 0.04, 0, 720); },
      chipToss: function () { noise(0.07, 0.06, 0, 1800); tone(620, 0.09, 'triangle', 0.045, 0, 320); },
      chipClink: function () {
        var fs = [2380, 3120, 1830, 2740];
        for (var i = 0; i < fs.length; i++) tone(fs[i], 0.09, 'sine', 0.055 - i * 0.008, i * 0.022, fs[i] * 0.82);
        noise(0.05, 0.08, 0.01, 3200);
        tone(430, 0.06, 'triangle', 0.045, 0, 260);
      },
    };
    return {
      play: function (name) { try { if (bank[name] && !muted()) bank[name](); } catch (e) {} },
      muted: muted,
      toggle: function () { var m = !muted(); writeSession('nb_mute', m ? '1' : '0'); return m; },
    };
  })();
  NB.sfx = SFX;

  function syncSoundButtons() {
    var label = SFX.muted() ? '🔇' : '🔊';
    ['btn-room-sound', 'btn-sound-game'].forEach(function (id) {
      var b = $(id);
      if (b) b.textContent = label;
    });
    /* v1.9.1 — 홈 하단 [♫ 소리] 원목 알약 버튼은 아이콘을 유지하고 상태만 바꾼다 */
    var bs = $('btn-sound');
    if (bs) {
      var m = SFX.muted();
      bs.classList.toggle('muted', m);
      bs.setAttribute('aria-label', m ? '소리 켜기' : '소리 끄기');
      bs.setAttribute('aria-pressed', m ? 'false' : 'true');
      var lbl = $('lobby-sound-label');
      if (lbl) lbl.textContent = m ? '소리 끔' : '소리';
    }
  }
  NB.syncSoundButtons = syncSoundButtons;

})();
