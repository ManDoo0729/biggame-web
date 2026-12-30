/* 빅게임 — 원카드 방어 가이드 (v2.6.0, js/g_onecard_guide.js)
   · 원카드 플레이 화면 우상단 😊 이모티콘 버튼 바로 아래의 작은 🛡️ 버튼(#oc-guide-btn)
   · 누르면 "어떤 공격 카드를 어떤 카드로 막을 수 있는지" 초간단 팝오버(.oc-guide-pop)를 띄운다
   · 규칙은 game_onecard.py 그대로: 공격 중에는 '위력 이상인 공격 카드'로만 누적 방어
       (2=+2 < A=+3 < ♠A/흑백조커=+5 < 컬러조커=+7) · 공격이 없을 땐 무늬/숫자 같거나 조커
   · 지금 받은 공격(+N) · 내 손에 있는 방어 카드까지 한눈에 보여 준다. */
(function () {
  'use strict';
  var NB = window.NB;
  var G = { open: false, btn: null, pop: null, lastView: null, bound: false };

  var SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };

  function txt(k, fb) {
    try { return (NB.TEXT && NB.TEXT.onecard && NB.TEXT.onecard[k]) || fb; } catch (e) { return fb; }
  }
  function label(card) {
    if (card === 'JB') return '흑백조커';
    if (card === 'JC') return '컬러조커';
    if (!card) return '';
    return (SUIT[card.charAt(0)] || '') + card.slice(1);
  }
  /* canCodes: ['2','A','SA','JB','JC'] — '2'/'A' 는 아무 무늬나 그 숫자, 'SA' 는 ♠A, 조커는 코드 그대로 */
  function codeMatch(code, card) {
    if (!card) return false;
    if (code === 'JB' || code === 'JC' || code === 'SA') return card === code;
    if (code === '2' || code === 'A') return card.slice(1) === code;
    return false;
  }
  /* 행 → 위력 (text_ko.defRows 순서와 1:1) */
  var ROW_POWER = [2, 3, 5, 5, 7];

  function rows() {
    var r = txt('defRows', []);
    return (r && r.length) ? r : [];
  }

  function ensureBtn() {
    if (G.btn && G.btn.parentNode) return G.btn;
    var b = document.getElementById('oc-guide-btn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'oc-guide-btn';
      b.setAttribute('aria-label', '방어 가이드 — 어떤 카드로 어떤 공격을 막나');
      b.setAttribute('aria-expanded', 'false');
      b.textContent = '🛡️';
      b.onclick = function () { toggle(); };
      document.body.appendChild(b);
    }
    G.btn = b;
    return b;
  }

  function toggle() { if (G.open) closePop(); else openPop(); }

  function closePop() {
    if (G.pop && G.pop.parentNode) G.pop.parentNode.removeChild(G.pop);
    G.pop = null;
    G.open = false;
    if (G.btn) { G.btn.classList.remove('on'); G.btn.setAttribute('aria-expanded', 'false'); }
  }
  function openPop() {
    if (!G.btn) ensureBtn();
    if (G.pop && G.pop.parentNode) G.pop.parentNode.removeChild(G.pop);
    var p = document.createElement('div');
    p.className = 'oc-guide-pop';
    p.id = 'oc-guide-pop';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', '방어 가이드');
    document.body.appendChild(p);
    G.pop = p;
    G.open = true;
    if (G.btn) { G.btn.classList.add('on'); G.btn.setAttribute('aria-expanded', 'true'); }
    fill();
    if (!G.bound) {
      G.bound = true;
      document.addEventListener('pointerdown', function (ev) {
        if (!G.open) return;
        var t = ev && ev.target;
        if (t && G.pop && (t === G.pop || (G.pop.contains && G.pop.contains(t)))) return;
        if (t && G.btn && (t === G.btn || (G.btn.contains && G.btn.contains(t)))) return;
        closePop();
      }, true);
    }
  }

  function fill() {
    if (!G.pop || !G.open) return;
    var p = G.pop;
    while (p.firstChild) p.removeChild(p.firstChild);
    var view = G.lastView || {};
    var dc = view.drawCount || 0;
    var la = view.lastAttack || 0;
    var hand = view.hand || [];

    var head = NB.el('div', 'og-head');
    head.appendChild(NB.el('b', 'og-title', '🛡️ 방어 가이드'));
    var xb = NB.el('button', 'og-close', '✕');
    xb.type = 'button';
    xb.setAttribute('aria-label', '닫기');
    xb.onclick = function () { closePop(); };
    head.appendChild(xb);
    p.appendChild(head);

    var R = rows();
    var activeRows = [];
    if (dc > 0) {
      for (var i = 0; i < R.length; i++) if (ROW_POWER[i] === la) activeRows.push(i);
      if (!activeRows.length) {   // 알 수 없는 위력이면 그 이상 전부
        for (var j = 0; j < R.length; j++) if (ROW_POWER[j] >= la) activeRows.push(j);
      }
    }

    var now = NB.el('div', 'og-now' + (dc > 0 ? '' : ' calm'));
    if (dc > 0) {
      var need = activeRows.length ? R[activeRows[0]].can : '';
      now.appendChild(NB.el('span', '', '지금 공격 +' + dc + '장 받음 — '));
      now.appendChild(NB.el('span', '', '위력 ' + la + ' 이상으로만 막아요'));
      if (need) now.appendChild(NB.el('span', '', ' (' + need + ')'));
    } else {
      now.appendChild(NB.el('span', '', '공격 없음 — 무늬·숫자가 같거나 조커를 내면 돼요'));
    }
    p.appendChild(now);

    /* 각 공격별 방어 카드 표 — 지금 받은 공격 줄을 강조, 나머지는 살짝 흐리게 */
    for (var k = 0; k < R.length; k++) {
      var row = R[k];
      var isNow = dc > 0 && activeRows.indexOf(k) >= 0;
      var cls = 'og-row' + (isNow ? ' now' : '') + (dc > 0 && !isNow ? ' dim' : '');
      var rEl = NB.el('div', cls);
      rEl.setAttribute('data-p', String(ROW_POWER[k]));
      rEl.appendChild(NB.el('span', 'og-atk', row.atk));
      var right = NB.el('span', '', '');
      right.appendChild(NB.el('span', 'og-can', row.can));
      if (row.note) right.appendChild(NB.el('span', 'og-why', ' · ' + row.note));
      rEl.appendChild(right);
      p.appendChild(rEl);
    }

    /* 내 손패 기준: 지금 막을 수 있는 카드 / 못 막는 카드 */
    var foot = NB.el('div', 'og-foot');
    if (dc > 0) {
      var codes = [];
      for (var a = 0; a < activeRows.length; a++) {
        var cc = R[activeRows[a]].canCodes || [];
        for (var b = 0; b < cc.length; b++) if (codes.indexOf(cc[b]) < 0) codes.push(cc[b]);
      }
      var ok = [], bad = 0;
      for (var h = 0; h < hand.length; h++) {
        var m = false;
        for (var c2 = 0; c2 < codes.length; c2++) if (codeMatch(codes[c2], hand[h])) { m = true; break; }
        if (m) ok.push(label(hand[h])); else bad++;
      }
      if (ok.length) {
        foot.appendChild(NB.el('span', 'og-ok', '내 손 방어 카드 ' + ok.length + '장: ' + ok.join(' ')));
      } else {
        foot.appendChild(NB.el('span', 'og-no', '내 손엔 막을 카드가 없어요 → ' + dc + '장 뽑기'));
      }
    } else {
      foot.appendChild(NB.el('span', '', txt('def3', '3은 공격 카드가 아니라서 막을 수 없어요') + ' · ' + txt('defNote', '방어 카드를 내면 공격 수가 합산되고 기준도 올라가요')));
    }
    p.appendChild(foot);
  }

  var ocGuide = {
    /* 원카드 render() 가 매번 호출 — 버튼을 보여 주고(게임 중) 열려 있으면 내용을 갱신 */
    sync: function (view) {
      G.lastView = view || {};
      var playing = view && view.phase === 'playing';
      var b = ensureBtn();
      if (b) b.style.display = playing ? '' : 'none';
      if (!playing) { closePop(); return; }
      if (G.open) fill();
    },
    hide: function () {
      closePop();
      if (G.btn) G.btn.style.display = 'none';
    },
    toggle: toggle,
    open: openPop,
    close: closePop,
    isOpen: function () { return !!G.open; },
    _label: label,
    _codeMatch: codeMatch,
    _rowPower: ROW_POWER
  };
  NB.ocGuide = ocGuide;
})();
