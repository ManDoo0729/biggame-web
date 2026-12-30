/* 미니멀 테이블 — 원카드 (One Card) · v1.8.1 전면 재정비
   - 세로 5단 고정 골격: ①상단 알약 바 ②상대 좌석 ③중앙 테이블(덱·버린더미·공격/변경 알약) ④내 손패 ⑤하단 원목 버튼 3개
   - 절대 위치는 덱 위 장수 배지·버린 더미 위 카드 겹침·작은 오류 말풍선뿐. 좌석/말풍선/경고/잡기/배지 모두 일반 흐름(겹침 0)
   - 손패는 CSS 클래스(.n-sm/.n-md/.n-lg) 크기 + flex 축소 + 음수 margin 겹침만으로 한 줄 유지.
     화면 크기를 읽는 getBoundingClientRect/clientWidth 없음 · 폴링마다 스타일 쓰기 없음
   - render 자체 시그니처 스킵 + room.js 원카드 상태 시그니처 스킵 → 바뀐 게 없으면 DOM 을 아예 건드리지 않는다
   - transition 은 transform/opacity 만 · box-shadow 1겹 · filter/backdrop-filter/will-change 없음
   - 자유 선택(못 내는 카드 잠금·힌트 없음) + 공식 규칙(54장·공격 방어·2인전 J/Q/K·7 문양·동시 내기) 그대로 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;
  var SUITS = ['S', 'H', 'D', 'C'];
  var SUIT_SYM_TXT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  var OC_WRAP_PAD = 24;   /* .oc-wrap 좌우 padding 12px × 2 */
  var OC_MIN_CW = 24;     /* 안전 최소 카드 폭(px) */

  function isJoker(c) { return c === 'JB' || c === 'JC'; }
  function cardRank(c) { return isJoker(c) ? 'JOKER' : c.slice(1); }
  function cardSuit(c) { return isJoker(c) ? null : c.charAt(0); }
  function isAttack(c) { var r = cardRank(c); return isJoker(c) || r === '2' || r === 'A'; }
  function attackN(c) {
    if (c === 'JC') return 7;
    if (c === 'JB') return 5;
    if (cardRank(c) === 'A') return cardSuit(c) === 'S' ? 5 : 3;
    if (cardRank(c) === '2') return 2;
    return 0;
  }
  function canPlay(view, card) {
    if (view.drawCount > 0) {
      return isAttack(card) && attackN(card) >= (view.lastAttack || 0);
    }
    if (isJoker(card)) return true;
    if (view.suit === null || view.suit === undefined) return true;
    var top = view.top;
    if (cardSuit(card) === view.suit) return true;
    if (!isJoker(top) && cardRank(card) === cardRank(top)) return true;
    return false;
  }
  function suitKo(s) { return (NB.SUIT_KO && NB.SUIT_KO[s]) || s; }
  function cardText(c) {
    if (isJoker(c)) return c === 'JC' ? T.onecard.colorJoker : T.onecard.monoJoker;
    return SUIT_SYM_TXT[cardSuit(c)] + cardRank(c);
  }
  function stackAllowed(view) {
    return !(view.settings && view.settings.stackSame === false);
  }
  function deadReason(view, card) {
    /* v1.8.2 — 긴 문장 대신 오류일 때만 짧은 말풍선 문구 */
    if (view.drawCount > 0) {
      return T.onecard.errAttackOnly;
    }
    return T.onecard.errSuitRank;
  }
  function nmOf(st, seat) {
    var pl = (st && st.players) || [];
    return (pl[seat] && pl[seat].name) || '?';
  }
  /* v1.9.2 — 1장 남기고 아직 '원카드!'를 외치지 않은 다른 좌석들 (누구나 먼저 잡을 수 있다) */
  function ocCatchSeats(view, me) {
    var out = [];
    var pl = (view && view.players) || [];
    for (var i = 0; i < pl.length; i++) {
      var p = pl[i];
      if (i !== me && p && !p.out && p.count === 1 && !p.onecard) out.push(i);
    }
    return out;
  }
  function ocClock(sec) {
    return Math.max(0, Math.ceil(sec || 0)) + 's';
  }

  /* v2.5.2 — 카드 정돈 3단계 롤링(1 → 2 → 3 → 1 …)
     1) 숫자순   : A→2→…→10→J→Q→K 낮은 수 → 높은 수 (같은 숫자 안에서는 ♠→♥→♦→♣)
     2) 같은숫자 : 같은 랭크(숫자·A·J·Q·K)끼리 묶어 2장 이상 묶음을 앞에(낮은 수→높은 수), 1장짜리는 뒤에(낮은 수→높은 수)
     3) 문양순   : ♠→♥→♦→♣ 묶음, 각 문양 안 A→K
     ※ 조커는 어느 모드든 맨 뒤(흑백 → 컬러) */
  var OC_SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
  var OC_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var OC_RANK_ORDER = {};
  (function () { for (var ri = 0; ri < OC_RANKS.length; ri++) OC_RANK_ORDER[OC_RANKS[ri]] = ri; })();
  function ocSortHand(hand, mode) {
    var m = mode || 1;
    var arr = (hand || []).slice();
    var jokers = [], rest = [];
    for (var i = 0; i < arr.length; i++) {
      if (isJoker(arr[i])) jokers.push(arr[i]); else rest.push(arr[i]);
    }
    jokers.sort();
    if (m === 3) {
      /* 문양끼리: ♠→♥→♦→♣, 같은 문양 안 A→K */
      rest.sort(function (a, b) {
        var sa = OC_SUIT_ORDER[cardSuit(a)], sb = OC_SUIT_ORDER[cardSuit(b)];
        if (sa !== sb) return sa - sb;
        return OC_RANK_ORDER[cardRank(a)] - OC_RANK_ORDER[cardRank(b)];
      });
      return rest.concat(jokers);
    }
    if (m === 2) {
      /* 같은 숫자끼리: 2장 이상 겹치는 랭크 묶음을 앞으로(낮은 수→높은 수), 1장짜리는 뒤에(낮은 수→높은 수) */
      var cnt = {};
      for (var k = 0; k < rest.length; k++) {
        var rk = cardRank(rest[k]);
        cnt[rk] = (cnt[rk] || 0) + 1;
      }
      rest.sort(function (a, b) {
        var ra = cardRank(a), rb = cardRank(b);
        var ga = cnt[ra] >= 2 ? 0 : 1, gb = cnt[rb] >= 2 ? 0 : 1;
        if (ga !== gb) return ga - gb;
        var ia = OC_RANK_ORDER[ra], ib = OC_RANK_ORDER[rb];
        if (ia !== ib) return ia - ib;
        return OC_SUIT_ORDER[cardSuit(a)] - OC_SUIT_ORDER[cardSuit(b)];
      });
      return rest.concat(jokers);
    }
    /* 숫자 낮은 수 → 높은 수 (같은 숫자 안에서는 문양 순) */
    rest.sort(function (a, b) {
      var ia = OC_RANK_ORDER[cardRank(a)], ib = OC_RANK_ORDER[cardRank(b)];
      if (ia !== ib) return ia - ib;
      return OC_SUIT_ORDER[cardSuit(a)] - OC_SUIT_ORDER[cardSuit(b)];
    });
    return rest.concat(jokers);
  }
  /* v2.5.2 — 정돈 버튼 라벨(현재 모드) · 토스트 문구 */
  var OC_SORT_KEYS = ['', '숫자순', '같은숫자', '문양순'];
  function ocSortLabel(mode) {
    var arr = T.onecard.sortLabels;
    if (arr && arr[mode]) return arr[mode];
    return OC_SORT_KEYS[mode] || (T.onecard.sort || '정돈');
  }
  function ocSortToast(mode) {
    var arr = T.onecard.sortToast;
    if (arr && arr[mode]) return arr[mode];
    return ocSortLabel(mode) + ' 정렬!';
  }
  function ocAttackTotal(cards) {
    var t = 0;
    for (var i = 0; i < cards.length; i++) t += attackN(cards[i]);
    return t;
  }
  /* v2.5.0 — 바닥 맨 위 카드가 스킬/특수 카드면 카드 아래 작은 스킬 이름 배지로 보여 준다.
     topPlay(마지막으로 낸 카드 묶음)가 지금 맨 위 카드와 같을 때만 — 다음 카드가 올라오면 자연스럽게 바뀜 */
  function ocSkillOf(view) {
    var tp = view && view.topPlay;
    if (!tp || !view.top || tp.card !== view.top) return null;
    var cs = (tp.cards && tp.cards.length) ? tp.cards : (tp.card ? [tp.card] : []);
    if (!cs.length) return null;
    var r = cardRank(cs[0]);
    var n2 = ((view.players || []).length <= 2);
    if (r === 'J') return { key: 'j', text: T.onecard.skillJ || '다음턴 제외' };
    if (r === 'K') return { key: 'k', text: T.onecard.skillK || '한 번 더!' };
    if (r === 'Q') return { key: 'q', text: n2 ? (T.onecard.skillQ2 || '방향만 반전') : (T.onecard.skillQ || '방향 전환') };
    if (r === '7') return { key: '7', text: (T.onecard.skill7 || '문양 변경') };
    if (r === '2' || r === 'A') return { key: 'atk', text: (T.onecard.skillAtk || '공격 +') + ocAttackTotal(cs) };
    if (r === 'JOKER') return { key: 'joker', text: (T.onecard.skillAtk || '공격 +') + ocAttackTotal(cs) };
    return null;
  }

  /* ---------- 한 줄 손패 계산 (CSS 클래스 .n-sm/.n-md/.n-lg 와 1:1, DOM 읽기 없음) ---------- */
  function ocBoardAvail() {
    var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 390;
    return Math.max(240, Math.min(vw - OC_WRAP_PAD, 560));
  }

  /* v1.9.1 — 카드 선택 전환: 고른 카드를 다시 누르면 취소, 다른 카드를 누르면
     같이 낼 수 있는 카드(같은 숫자 · 동시 제출 허용)일 때만 다중 선택을 유지하고
     아니면 이전 선택을 모두 취소하고 새 카드 하나만 선택한다. */
  function ocToggleSelect(view, sel, card) {
    var cur = Array.isArray(sel) ? sel.slice() : [];
    var idx = cur.indexOf(card);
    if (idx >= 0) { cur.splice(idx, 1); return cur; }
    if (!cur.length) return [card];
    var compatible = stackAllowed(view) && !isJoker(card) && cardRank(card) !== 'JOKER';
    if (compatible) {
      for (var i = 0; i < cur.length; i++) {
        if (isJoker(cur[i]) || cardRank(cur[i]) !== cardRank(card)) { compatible = false; break; }
      }
    }
    return compatible ? cur.concat([card]) : [card];
  }

  function ocHandLayout(n, avail, base) {
    base = base || { w: 58, h: 88, fs: 32, gap: 6 };
    avail = Math.max(120, avail || 320);
    var big = base.w >= 50;      /* 2인전 굵은 카드 */
    var cls = n <= 8 ? 'n-sm' : (n <= 12 ? 'n-md' : 'n-lg');
    var cw = base.w, ch = base.h, fs = base.fs, gap = base.gap, ov = 0;
    if (cls === 'n-md') { cw = big ? 46 : 42; ch = big ? 68 : 58; fs = big ? 24 : 20; gap = 0; ov = big ? 8 : 10; }
    else if (cls === 'n-lg') { cw = big ? 42 : 38; ch = big ? 62 : 52; fs = big ? 22 : 18; gap = 0; ov = big ? 16 : 18; }
    if (!n) return { n: 0, cw: cw, ch: ch, fs: fs, gap: gap, ov: ov, cls: cls, raw: 0, shrink: 1, total: 0 };
    /* CSS: flex: 0 1 cw + gap + (카드 + 카드 margin-left: -ov) → 폭이 모자라면 flex-shrink 가 비율대로 줄인다 */
    var raw = n * cw - (n - 1) * ov + (n - 1) * gap;
    var shrink = raw > avail ? (avail / raw) : 1;
    var total = Math.round(Math.min(raw, avail) * 10) / 10;
    return {
      n: n, cw: cw, ch: ch, fs: fs, gap: gap, ov: ov, cls: cls,
      raw: raw, shrink: Math.round(shrink * 1000) / 1000, total: total
    };
  }

  /* (호환용) 계산값을 CSS 변수로 직접 적용 — render 는 이 함수를 쓰지 않는다(클래스만 토글) */
  function ocApplyHandLayout(handEl, n, avail, base) {
    var m = ocHandLayout(n, avail, base);
    if (handEl && handEl.style && handEl.style.setProperty) {
      handEl.style.setProperty('--oc-cw', m.cw + 'px');
      handEl.style.setProperty('--oc-ch', m.ch + 'px');
      handEl.style.setProperty('--oc-fs', m.fs + 'px');
      handEl.style.setProperty('--oc-gap', m.gap + 'px');
      handEl.style.setProperty('--oc-ov', m.ov + 'px');
      handEl.style.setProperty('--oc-n', String(m.n));
    }
    return m;
  }

  function actLabel(f, st) {
    if (f.k === 'play') {
      var cs = (f.cards && f.cards.length) ? f.cards : [f.card];
      var t = cs.map(cardText).join(' + ') + (cs.length > 1 ? ' ×' + cs.length : '');
      if (f.drawCount > 0 && isAttack(f.card)) t += ' · 공격 +' + f.drawCount + '!';
      if (isJoker(f.card) && f.suit) t += ' · ' + suitKo(f.suit) + ' 문양';
      return t;
    }
    if (f.k === 'draw') return f.attack ? ('공격 +' + (f.n || 0) + '장 받음') : '카드 1장 뽑기';
    if (f.k === 'onecard') return T.onecard.onecard;
    if (f.k === 'catch') return nmOf(st, f.target || f.seat) + ' 원카드 누락 잡음! +2장';
    if (f.k === 'bust') return '버스트!';
    return null;
  }

  function suitSvg(doc, suit) {
    var span = doc.createElement('span');
    span.className = 'oc-suit-wrap';
    span.innerHTML = NB.suitSym(suit);
    return span;
  }

  function cardNode(doc, card) {
    var joker = isJoker(card);
    var suit = cardSuit(card);
    var node = doc.createElement('button');
    node.className = 'oc-card ' + (joker ? card : suit);
    node.type = 'button';
    node.setAttribute('data-card', card);
    if (joker) {
      /* v1.9.2 — 토이풍 광대 모자·방울·별 조커 일러스트 */
      node.appendChild(NB.el('span', 'oc-rank oc-jstar', '★'));
      var jart = NB.el('span', 'oc-joker-art');
      jart.innerHTML = (NB.jokerArt ? NB.jokerArt(card === 'JB' ? 'mono' : 'color') : '');
      node.appendChild(jart);
      node.appendChild(NB.el('span', 'oc-joker-label', card === 'JB' ? T.onecard.monoJoker : T.onecard.colorJoker));
      node.appendChild(NB.el('span', 'oc-joker-atk', '공격 +' + attackN(card)));
    } else {
      node.appendChild(NB.el('span', 'oc-rank', cardRank(card)));
      var tl = suitSvg(doc, suit);
      tl.className = 'oc-suit oc-suit-tl';
      node.appendChild(tl);
      var big = suitSvg(doc, suit);
      big.className = 'oc-suit-big';
      node.appendChild(big);
      var br = suitSvg(doc, suit);
      br.className = 'oc-suit oc-suit-br';
      node.appendChild(br);
      var atk = attackN(card);
      if (atk > 0) node.appendChild(NB.el('span', 'oc-atk', '+' + atk));
    }
    return node;
  }

  /* v2.0.0 — 게임 종료 시 상대 남은 손패 공개용 미니 카드 배지 (예: ♠5 · ♥K · ★) */
  function miniFaceEl(el, card) {
    if (isJoker(card)) {
      var jb = el('i', 'oc-mini-face jk ' + card, '★');
      jb.setAttribute('data-card', card);
      return jb;
    }
    var suit = cardSuit(card);
    var n = el('i', 'oc-mini-face ' + suit, (SUIT_SYM_TXT[suit] || suit) + cardRank(card));
    n.setAttribute('data-card', card);
    return n;
  }

  function hiddenNode(tag, cls) {
    var n = NB.el(tag, cls);
    n.style.display = 'none';
    return n;
  }

  /* v2.5.1 — 원카드 룰 한눈에 보기 (공격 카드 → 방어 가능한 카드 표) */
  function openHelp() {
    var O = T.onecard;
    var el = NB.el;
    NB.openModal(function (card, close) {
      NB.modalHead(card, O.helpTitle || '원카드 — 룰 한눈에 보기', close, '', '#15803D');
      card.style.setProperty('--ac', '#15803D');
      card.style.background = '#FFFBF2';
      card.style.borderColor = '#E0C89E';
      var body = el('div', 'modal-body oc-help-body');
      body.appendChild(el('p', 'oc-help-lead', O.helpLead || ''));
      body.appendChild(el('h4', 'oc-help-h', O.atkTitle || '공격 카드와 위력'));
      var atkWrap = el('div', 'oc-help-atk');
      (O.atkCards || []).forEach(function (t) { atkWrap.appendChild(el('span', 'oc-help-chip', t)); });
      body.appendChild(atkWrap);
      body.appendChild(el('h4', 'oc-help-h', O.defTitle || '어떤 카드로 공격하면 → 어떤 카드로 방어?'));
      var tb = el('div', 'oc-help-table');
      var head = el('div', 'oc-help-tr oc-help-th');
      head.appendChild(el('span', 'oc-help-c1', (O.defHead && O.defHead[0]) || '공격 카드'));
      head.appendChild(el('span', 'oc-help-c2', (O.defHead && O.defHead[1]) || '방어할 수 있는 카드'));
      tb.appendChild(head);
      (O.defRows || []).forEach(function (r) {
        var tr = el('div', 'oc-help-tr');
        tr.appendChild(el('b', 'oc-help-c1', r.atk));
        var c2 = el('span', 'oc-help-c2');
        c2.appendChild(el('span', 'oc-help-can', r.can));
        if (r.note) c2.appendChild(el('span', 'oc-help-note', r.note));
        tr.appendChild(c2);
        tb.appendChild(tr);
      });
      body.appendChild(tb);
      body.appendChild(el('p', 'oc-help-warn', O.def3 || ''));
      body.appendChild(el('p', 'oc-help-foot', O.defNote || ''));
      body.appendChild(el('h4', 'oc-help-h', O.specialTitle || '특수 카드'));
      var ul = el('ul', 'oc-help-list');
      (O.specials || []).forEach(function (x) { ul.appendChild(el('li', '', x)); });
      body.appendChild(ul);
      card.appendChild(body);
    });
  }
  NB.onecardHelp = openHelp;

  GAMES.onecard = {
    usesToyTable: true,

    init: function (ui) {
      ui._sel = [];
      ui._oc = null;
      ui._ttActs = {};
      ui._ocOpt = null;
      ui._ocFan = null;
      ui._ocErrAt = 0;
      ui._oneMode = '';
      ui._oneLockUntil = 0;
      ui._ocSortMode = 0;
      try {
        /* v2.5.2 — 정돈 모드(1 숫자순 · 2 같은숫자 · 3 문양순) 저장·복원. 0 = 받은 순서(아직 안 누름) */
        var sm = parseInt(window.localStorage.getItem('nb_oc_sort'), 10);
        if (sm >= 1 && sm <= 3) ui._ocSortMode = sm;
      } catch (eS) {}
    },

    actLabel: actLabel,

    stripExtra: function (st, p) {
      if (p.out) return '탈락';
      return p.count + '장' + (p.count === 1 && p.onecard ? ' · 원카드' : '');
    },

    /* 상단 타이머 알약 갱신 — room.js tickTimer(120ms)가 매 틱 호출 (텍스트가 바뀔 때만 씀) */
    live: function (st, room) {
      if (!st || st.game !== 'onecard') return;
      var tn = document.getElementById('oc-timer');
      if (!tn) return;
      var nowC = NB.estServerNow ? NB.estServerNow() : (room && room.serverNow) || 0;
      var limitS = (room && room.turnSecs) || (NB.room && NB.room.turnSecs) || 0;
      var remS = (st.deadline && st.phase === 'playing') ? Math.max(0, st.deadline - nowC) : limitS;
      var txt = ocClock(remS);
      if (tn.textContent !== txt) tn.textContent = txt;
    },

    /* 손→버린 더미로 날아가 뒤집히는 연출 / 뽑을 수 있을 때 덱→손 연출 (transform·opacity 만, DOM 측정 없음) */
    fx: function (f, st) {
      var uiFx = NB.ui;
      if (!uiFx) return;
      /* v1.9.2 — '원카드!' 선언 성공 / 잡혀서 벌칙 2장 토스트 */
      try {
        if (f.k === 'onecard' && f.seat === NB.mySeat) NB.toast(T.onecard.onecardDone, 'good', 1500);
        else if (f.k === 'catch' && f.seat === NB.mySeat) NB.toast(T.onecard.penalty2, 'bad', 1700);
      } catch (eT) {}
      /* 한 번에 한 사람의 말풍선만: 새 행동이 나오면 다른 좌석의 이전 말풍선은 지운다 */
      if (f.seat !== undefined && f.seat !== null && uiFx._ttActs) {
        for (var ks in uiFx._ttActs) {
          if (Object.prototype.hasOwnProperty.call(uiFx._ttActs, ks) && String(ks) !== String(f.seat)) {
            uiFx._ttActs[ks] = null;
          }
        }
      }
      if (f.k === 'play' && f.cards && f.cards.length > 1) {
        uiFx._ocFan = { top: f.card, cards: f.cards.slice(0, -1) };
      }
      try {
        if (NB.toy) {
          if (f.k === 'play' && f.seat !== undefined && f.seat !== null) {
            var cs = (f.cards && f.cards.length) ? f.cards : [f.card];
            var bt = cs.map(cardText).join(' ') + (cs.length > 1 ? ' ' + cs.length + '장!' : '');
            var bk = 'play';
            if (f.drawCount > 0 && isAttack(f.card)) { bt += ' +' + f.drawCount + ' 공격!'; bk = 'allin'; }
            if (f.seven) { bt += ' · ' + suitKo(f.suit) + ' 변경'; }
            else if (isJoker(f.card) && f.suit) { bt += ' · ' + suitKo(f.suit) + ' 문양'; }
            NB.toy.say(uiFx, f.seat, 'oc', bt, bk);
          } else if (f.k === 'draw' && f.seat !== undefined && f.seat !== null) {
            NB.toy.say(uiFx, f.seat, 'oc', f.attack ? ('공격 +' + (f.n || 0) + '장 받음!') : '카드 1장 뽑기', f.attack ? 'fold' : 'say');
          } else if (f.k === 'onecard' && f.seat !== undefined && f.seat !== null) {
            NB.toy.say(uiFx, f.seat, 'oc', T.onecard.onecard, 'allin');
          } else if (f.k === 'catch') {
            var catcher = (f.by !== undefined && f.by !== null) ? f.by : f.seat;
            NB.toy.say(uiFx, catcher, 'oc', (nmOf(st, f.seat) + ' 원카드 누락 잡았다!'), 'good');
          } else if (f.k === 'bust' && f.seat !== undefined && f.seat !== null) {
            NB.toy.say(uiFx, f.seat, 'oc', '버스트!', 'fold');
          }
        }
      } catch (eBub) {}
      try {
        var layer = document.getElementById('fx-layer');
        if (!layer || !NB.el) return;
        var W = window.innerWidth || 390, H = window.innerHeight || 844;
        /* v2.5.0 — 날아가는 카드도 중앙 카드와 같은 크기(2인전 80×108 · 다인전 72×96)로 자연스럽게
           비행 → 회전 → 착지 오버슈트. 중앙 위치는 화면 비율로만 계산(getBoundingClientRect 없음) */
        var nPl = (st && st.players && st.players.length) ? st.players.length : 2;
        var is2pFx = nPl === 2;
        var fw = is2pFx ? 80 : 72, fh = is2pFx ? 108 : 96;
        /* 카드 더미 묶음은 화면 중앙 정렬 → 버린 더미(오른쪽 칸)의 중심은 중앙에서 오른쪽으로 (뽑기더미/2 + 간격/2) 만큼 치우친다 */
        var pc = { x: W / 2 + (is2pFx ? 47 : 42), y: H * (is2pFx ? 0.505 : 0.485) };
        function setVars(node, x0, y0, x1, y1, xm, ym) {
          node.style.setProperty('--x0', x0 + 'px'); node.style.setProperty('--y0', y0 + 'px');
          node.style.setProperty('--x1', x1 + 'px'); node.style.setProperty('--y1', y1 + 'px');
          node.style.setProperty('--xm', xm + 'px'); node.style.setProperty('--ym', ym + 'px');
        }
        if (f.k === 'play' && f.card) {
          var cards = (f.cards && f.cards.length) ? f.cards : [f.card];
          var isMine = f.seat === NB.mySeat;
          var x0 = W / 2 - fw / 2, y0 = isMine ? H * 0.70 : H * 0.055;
          var x1 = pc.x - fw / 2, y1 = pc.y - fh / 2;
          var xm = x0 + (x1 - x0) * 0.55, ym = y0 + (y1 - y0) * 0.24 - 58;
          cards.forEach(function (c, idx) {
            var node = document.createElement('div');
            node.className = 'oc-fly fly-play' + (is2pFx ? ' is-2p' : '');
            node.setAttribute('aria-hidden', 'true');
            if (idx > 0) {
              node.style.animationDelay = (idx * 75) + 'ms';
              node.style.animationFillMode = 'both';
              node.style.zIndex = String(5 + idx);
            }
            var cardEl = cardNode(document, c);
            cardEl.disabled = true;
            node.appendChild(cardEl);
            setVars(node, x0, y0, x1 - idx * 5, y1 - idx * 5, xm, ym);
            layer.appendChild(node);
            setTimeout(function () { try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {} }, 620 + idx * 90);
          });
        } else if (f.k === 'draw' && f.seat === NB.mySeat) {
          var node2 = document.createElement('div');
          node2.className = 'oc-fly fly-draw' + (is2pFx ? ' is-2p' : '');
          node2.setAttribute('aria-hidden', 'true');
          var back = NB.el('div', 'oc-card card-back');
          node2.appendChild(back);
          var hx = W / 2 - fw / 2, hy = H * 0.72;
          var px = pc.x - fw / 2, py = pc.y - fh / 2;
          var mx = px + (hx - px) * 0.45, my = py + (hy - py) * 0.72 - 40;
          setVars(node2, hx, hy, px, py, mx, my);
          layer.appendChild(node2);
          setTimeout(function () { try { if (node2.parentNode) node2.parentNode.removeChild(node2); } catch (e2) {} }, 520);
        }
      } catch (e) {}
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var ui = ctx.ui || {};
      var me = ctx.me;
      var doc = document;
      var players = view.players || [];
      var n = Math.max(1, players.length);
      var myTurn = view.phase === 'playing' && view.turn === me;
      var handAll = view.hand || [];
      var is2p = n === 2;

      /* ---------- 1) 골격은 한 번만 만들고 이후에는 값만 바꾼다 ---------- */
      var D = ui._oc;
      var fresh = false;
      if (!D || !D.root || D.root.parentNode !== board) {
        fresh = true;
        var clear = ctx.clear;
        clear(board);
        clear(controls);
        D = ui._oc = { oppMap: {}, handMap: {}, _bubSeen: {}, _oppSig: {}, _footSig: {}, _rsig: '', _ncls: '', handSig: '' };
        D.root = el('div', 'oc-wrap tt-root tt-oc' + (is2p ? ' is-2p tt-cnt-1' : '') + ' oc-cnt-' + n);
        board.appendChild(D.root);

        /* ① 상단 전용 알약 바: [‹ 나가기] [내 차례] [⏱ Ns] */
        D.topbar = el('div', 'oc-topbar');
        D.exitBtn = el('button', 'oc-top-pill oc-exit-pill', T.common.exit);
        D.exitBtn.type = 'button';
        D.exitBtn.setAttribute('aria-label', T.common.leaveAria);
        NB.press(D.exitBtn, function () {
          try { ctx.sfx('tap'); } catch (e0) {}
          if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
        });
        D.turnPill = el('div', 'oc-top-pill oc-turn-pill', '내 차례');
        D.timerPill = el('div', 'oc-top-pill oc-timer-pill');
        D.timerPill.appendChild(el('span', 'oc-clock', '⏱'));
        D.timerVal = el('b', 'oc-timer', ocClock(NB.room && NB.room.turnSecs ? NB.room.turnSecs : 0));
        D.timerVal.setAttribute('id', 'oc-timer');
        D.timerPill.appendChild(D.timerVal);
        /* v2.5.1 — 우측 알약 묶음: 타이머 + 룰 보기(?) 버튼 */
        D.topRight = el('div', 'oc-top-right');
        D.helpBtn = el('button', 'oc-help-pill', '?');
        D.helpBtn.type = 'button';
        D.helpBtn.setAttribute('id', 'oc-help');
        D.helpBtn.setAttribute('aria-label', T.onecard.helpAria || '원카드 룰 한눈에 보기');
        NB.press(D.helpBtn, function () {
          if (!D.ctx) return;
          try { D.ctx.sfx('tap'); } catch (eH1) {}
          openHelp();
        });
        D.topRight.appendChild(D.timerPill);
        D.topRight.appendChild(D.helpBtn);
        D.topbar.appendChild(D.exitBtn);
        D.topbar.appendChild(D.turnPill);
        D.topbar.appendChild(D.topRight);
        D.root.appendChild(D.topbar);

        /* 스테이지: 상대 좌석 → 말풍선 한 줄 → 중앙 테이블 (모두 일반 흐름) */
        D.stageObj = NB.toy.stage(el, n, 'oc-stage');
        D.stage = D.stageObj.stage;
        D.scene = D.stageObj.scene;
        D.root.appendChild(D.stage);

        /* ② 상대 좌석: 아바타 + 닉네임/장수 알약 + 미니 뒷면 팬 + (필요할 때만) 경고/잡기 */
        var opps = [];
        for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
        D.opps = opps;
        var posList = NB.toy.seatPositions(opps.length);
        D.oppsRow = el('div', 'oc-opps-row');
        opps.forEach(function (seat, k) {
          var tp = NB.toy.toyOf(seat);
          var pos = posList[k] || 'center';
          var box = el('div', 'tt-seat tt-opp tt-pos-' + pos);
          box.setAttribute('data-seat', String(seat));
          box.style.setProperty('--pc', tp.main);
          box.style.setProperty('--pcd', tp.dark);
          box.style.setProperty('--pcl', tp.light);
          var fig = el('div', 'tt-figure');
          var bust = el('div', 'tt-bust');
          var ocAva = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
          if (ocAva) bust.innerHTML = NB.avatar.svg(ocAva, { uid: 'ocs' + seat, cls: 'av-bust' });
          else bust.innerHTML = NB.toy.toySvg('oc' + seat, tp);
          fig.appendChild(bust);
          box.appendChild(fig);
          var plate = NB.toy.plate(el, players[seat], seat, { sub: '7장' });
          box.appendChild(plate);
          var sub = plate.querySelector ? plate.querySelector('.tt-psub') : null;
          var fan = el('div', 'oc-mini-fan');
          box.appendChild(fan);
          var foot = el('div', 'oc-seat-foot');
          foot.style.display = 'none';
          var warn = el('span', 'oc-warn', '');
          warn.style.display = 'none';
          var catchBtn = NB.btn.make(T.onecard.onecard, 'oc-catch');
          catchBtn.style.display = 'none';
          catchBtn.setAttribute('aria-label', T.onecard.catchAria);
          (function (seat2) {
            NB.press(catchBtn, function () {
              if (catchBtn.disabled || !D.ctx) return;
              catchBtn.disabled = true;
              D.ctx.sfx('tap');
              D.ctx.send({ type: 'catch', seat: seat2 });
            });
          })(seat);
          foot.appendChild(warn);
          foot.appendChild(catchBtn);
          box.appendChild(foot);
          D.oppsRow.appendChild(box);
          D.oppMap[seat] = { box: box, pos: pos, seat: seat, plate: plate, sub: sub, fan: fan, foot: foot, warn: warn, catchBtn: catchBtn };
        });
        D.scene.appendChild(D.oppsRow);

        /* 상대 행동 말풍선 한 줄 (좌석과 중앙 테이블 사이 — 겹침 0) */
        D.sayRow = el('div', 'oc-say');
        D.sayRow.style.display = 'none';
        D.scene.appendChild(D.sayRow);

        /* ③ 중앙: 덱 더미(남은 장수) · 버린 더미(최신 카드 1장 + 동시 제출 부채꼴) · 공격/변경 알약 */
        D.center = el('div', 'oc-center tt-center');
        D.pile = el('div', 'oc-pile');
        D.deck = el('div', 'oc-deck');
        D.deck.appendChild(el('i', 'oc-deck-back b3'));
        D.deck.appendChild(el('i', 'oc-deck-back b2'));
        D.deck.appendChild(el('i', 'oc-deck-back b1'));
        D.deckCount = el('span', 'oc-deck-count', '0');
        D.deck.appendChild(D.deckCount);
        D.discard = el('div', 'oc-discard');
        D.fan = el('div', 'oc-pile-fan');
        D.topHolder = el('div', 'oc-top-holder');
        D.discard.appendChild(D.fan);
        D.discard.appendChild(D.topHolder);
        D.pile.appendChild(D.deck);
        D.pile.appendChild(D.discard);
        /* v2.5.1 — [원카드!] 버튼은 항상 테이블 중앙 카드 바로 아래 고정 자리(.oc-onecall)에 뜬다 */
        D.oneCall = el('div', 'oc-onecall');
        D.oneCall.style.display = 'none';
        D.pile.appendChild(D.oneCall);
        D.badges = el('div', 'oc-badges');
        D.badges.style.display = 'none';
        /* v2.5.0 — 스킬 카드(Q·J·K·7·공격·조커) 아래 작은 스킬 이름 배지 */
        D.skillPill = hiddenNode('div', 'oc-skill-pill');
        D.skillText = el('span', 'oc-skill-txt', '');
        D.skillPill.appendChild(D.skillText);
        D.suitPill = hiddenNode('div', 'oc-suit-pill');
        D.attackBadge = hiddenNode('div', 'oc-attack-badge');
        D.attackBadge.appendChild(el('span', 'oab-ico', '⚔️'));
        D.attackNum = el('span', 'oab-num', '+0');
        D.attackBadge.appendChild(D.attackNum);
        D.attackLbl = el('span', 'oab-lbl', '누적 0장');
        D.attackBadge.appendChild(D.attackLbl);
        D.badges.appendChild(D.skillPill);
        D.badges.appendChild(D.suitPill);
        D.badges.appendChild(D.attackBadge);
        D.center.appendChild(D.pile);
        D.center.appendChild(D.badges);
        D.scene.appendChild(D.center);

        /* ④ 내 손패 영역: 머리줄(내 이름표·내 말풍선) + 한 줄 손패 + 발밑 안내 */
        D.handZone = el('div', 'oc-hand-zone');
        D.handHead = el('div', 'oc-hand-head');
        D.mePlate = null;
        if (players[me]) {
          D.mePlate = NB.toy.plate(el, players[me], me, { isMe: true, sub: handAll.length + '장' });
          D.mePlate.classList.add('oc-me-plate');
          var mtp = NB.toy.toyOf(me);
          D.mePlate.style.setProperty('--pc', mtp.main);
          D.mePlate.style.setProperty('--pcd', mtp.dark);
          D.meSub = D.mePlate.querySelector ? D.mePlate.querySelector('.tt-psub') : null;
          D.handHead.appendChild(D.mePlate);
        }
        D.headCount = el('span', 'oc-hand-count', '');
        D.myBubSlot = el('span', 'oc-my-bub');
        D.headRight = el('span', 'oc-head-right', '');
        D.handHead.appendChild(D.headCount);
        D.handHead.appendChild(D.myBubSlot);
        D.handHead.appendChild(D.headRight);
        /* v2.5.2 — 카드 정돈 3단계 롤링 버튼(숫자순 → 같은숫자 → 문양순 → 숫자순 …) */
        D.sortBtn = NB.btn.make(ocSortLabel(0), 'oc-sort-btn');
        D.sortBtn.setAttribute('id', 'oc-sort');
        D.sortBtn.setAttribute('aria-label', T.onecard.sortAria || '카드 정돈');
        D.sortBtn.setAttribute('aria-pressed', 'false');
        NB.press(D.sortBtn, function () {
          if (!D.ctx) return;
          try { D.ctx.sfx('tap'); } catch (eS1) {}
          ui._ocSortMode = ((ui._ocSortMode || 0) % 3) + 1;
          try { window.localStorage.setItem('nb_oc_sort', String(ui._ocSortMode)); } catch (eS2) {}
          try { NB.toast(ocSortToast(ui._ocSortMode), 'good', 900); } catch (eS3) {}
          try { D.ctx.rerender(); } catch (eS4) {}
        });
        D.handHead.appendChild(D.sortBtn);
        D.handZone.appendChild(D.handHead);
        D.handEl = el('div', 'oc-hand n-sm');
        D.handEl.setAttribute('data-skey', 'hand');
        D.handZone.appendChild(D.handEl);
        D.foot = el('div', 'oc-hand-foot', '');
        D.handZone.appendChild(D.foot);
        D.root.appendChild(D.handZone);

        /* ⑤ 하단 원목 알약 버튼: [뽑기] [내기] — [원카드!] 는 중앙 카드 아래 고정 자리 */
        D.btns = el('div', 'oc-btns');
        D.drawBtn = NB.btn.make(T.onecard.draw, 'btn ghost oc-draw-btn');
        D.submitBtn = NB.btn.make(T.onecard.submit, 'btn ghost oc-submit-btn');
        D.oneBtn = NB.btn.make(T.onecard.onecard, 'btn amber onecard-btn');
        D.oneCall.appendChild(D.oneBtn);
        D.note = el('div', 'pill-note');
        D.note.style.flex = '1';
        D.btns.appendChild(D.drawBtn);
        D.btns.appendChild(D.submitBtn);
        D.btns.appendChild(D.note);
        controls.appendChild(D.btns);

        NB.press(D.submitBtn, function () { if (D.submitSelection) D.submitSelection(); });
        NB.press(D.drawBtn, function () {
          if (D.drawBtn.disabled || !D.ctx) return;
          D.submitLock = true;
          if (D.refreshControls) D.refreshControls();
          setTimeout(function () {
            if (D.submitLock) { D.submitLock = false; if (D.refreshControls) D.refreshControls(); }
          }, 1200);
          try { D.ctx.sfx('tap'); } catch (e1) {}
          var dc = (D.view && D.view.drawCount) || 0;
          if (D.optimistic) D.optimistic(dc > 0 ? ('공격 +' + dc + T.onecard.drawCountSuffix) : T.onecard.draw, dc > 0 ? 'fold' : 'say');
          D.ctx.send({ type: 'draw' });
        });
        NB.press(D.oneBtn, function () {
          if (D.oneBtn.disabled || !D.ctx) return;
          var v = D.view || {};
          var handNow = v.hand || [];
          var needOne = handNow.length === 1 && !v.myOne;
          var targets = ocCatchSeats(v, D.me);
          if (!needOne && !targets.length) return;
          D.oneBtn.disabled = true;
          ui._oneLockUntil = Date.now() + 1500;
          setTimeout(function () { ui._oneLockUntil = 0; if (D.refreshControls) D.refreshControls(); }, 1500);
          try { D.ctx.sfx('tap'); } catch (e2) {}
          if (needOne) {
            if (D.optimistic) D.optimistic(T.onecard.onecard, 'allin');
            D.ctx.send({ type: 'onecard' });
          } else {
            /* v1.9.2 — 상대가 먼저 누르면 1장 남은 사람이 벌칙 2장 */
            var tgt = targets[0];
            if (D.optimistic) D.optimistic(T.onecard.catchDone, 'good');
            D.ctx.send({ type: 'catch', seat: tgt });
          }
        });
      }
      D.ctx = ctx;
      D.view = view;
      D.me = me;
      ui._oc = D;

      /* 낙관 프레임: 서버 응답(seq 변경) 전까지 내 말풍선을 먼저 보여 주고 상대의 낡은 말풍선은 숨긴다 */
      var opt = ui._ocOpt;
      if (opt && (opt.seq !== view.seq || opt.hand !== handAll.length || (Date.now() - opt.at) > 2500)) {
        opt = ui._ocOpt = null;
      }

      function optimistic(text, kind) {
        var v = D.view || view;
        ui._ocOpt = { seat: D.me, seq: v.seq, hand: ((v.hand || []).length), text: text, kind: kind, at: Date.now(), clearOthers: true };
        NB.toy.say(ui, D.me, 'oc', text, kind);
        try { NB.haptic(10); } catch (eH) {}
        try { if (D.ctx && D.ctx.rerender) D.ctx.rerender(); } catch (eR) {}
      }
      D.optimistic = optimistic;

      /* ---------- 2) 선택 정리 (손에 있는 카드만 유지) ---------- */
      var sel = [];
      if (Array.isArray(ui._sel)) {
        ui._sel.forEach(function (c) {
          if (handAll.indexOf(c) >= 0 && sel.indexOf(c) < 0) sel.push(c);
        });
      }
      ui._sel = sel;
      if (D._lastSeq !== view.seq) {
        D.submitLock = false;
        D._lastSeq = view.seq;
      }

      function orderedSel(v) {
        var arr = ui._sel.slice();
        if (arr.length && !canPlay(v || D.view, arr[0])) {
          for (var i = 1; i < arr.length; i++) {
            if (canPlay(v || D.view, arr[i])) { var lead = arr.splice(i, 1)[0]; arr.unshift(lead); break; }
          }
        }
        return arr;
      }

      function selectionIssue(v) {
        var cards = ui._sel;
        if (!cards.length) return '';
        if (cards.length > 1) {
          if (!stackAllowed(v)) return T.onecard.errOneOnly;
          var r0 = cardRank(cards[0]);
          if (r0 === 'JOKER') return T.onecard.errJokerOnly;
          for (var i = 1; i < cards.length; i++) {
            if (isJoker(cards[i]) || cardRank(cards[i]) !== r0) return T.onecard.errSameNum;
          }
        }
        var any = false;
        for (var k = 0; k < cards.length; k++) if (canPlay(v, cards[k])) { any = true; break; }
        if (!any) return deadReason(v, cards[0]);
        /* v2.5.0 — 공격 누적 방어 중에는 함께 내는 모든 카드가 같은 급 이상 공격이어야 한다 */
        if (v.drawCount > 0) {
          for (var k2 = 0; k2 < cards.length; k2++) if (!canPlay(v, cards[k2])) return T.onecard.errAttackOnly;
        }
        return '';
      }

      /* 작은 빨간 반투명 말풍선 — 손패 바로 위 */
      function showErr(msg) {
        if (D.errBub && D.errBub.parentNode) D.errBub.parentNode.removeChild(D.errBub);
        var bub = el('div', 'oc-err-bub', msg);
        bub.setAttribute('role', 'status');
        D.handZone.appendChild(bub);
        D.errBub = bub;
        ui._ocErrAt = Date.now();
        setTimeout(function () {
          try { if (bub.parentNode) bub.parentNode.removeChild(bub); if (D.errBub === bub) D.errBub = null; } catch (eB) {}
        }, 2000);
      }

      function refreshSelection() {
        var v = D.view;
        handAll.forEach(function (card) {
          var node = D.handMap[card];
          if (!node) return;
          var idx = ui._sel.indexOf(card);
          var isSel = idx >= 0;
          if (node.__isSel !== isSel) {
            node.__isSel = isSel;
            node.classList.toggle('sel', isSel);
          }
          if (isSel && ui._sel.length > 1) {
            if (!node.__badge) {
              var bd = el('span', 'oc-sel-badge', String(idx + 1));
              node.appendChild(bd);
              node.__badge = bd;
            } else if (node.__badge.textContent !== String(idx + 1)) {
              node.__badge.textContent = String(idx + 1);
            }
          } else if (node.__badge) {
            if (node.__badge.parentNode) node.__badge.parentNode.removeChild(node.__badge);
            node.__badge = null;
          }
        });
        var rightTxt;
        if (ui._sel.length) rightTxt = ui._sel.length + '장 선택';
        else {
          var mine2 = v.phase === 'playing' && v.turn === D.me;
          var tp2 = v.turn !== null && v.turn !== undefined && v.players ? v.players[v.turn] : null;
          rightTxt = mine2 ? '' : (tp2 ? (tp2.name + ' 차례') : '');
        }
        if (D.headRight.textContent !== rightTxt) D.headRight.textContent = rightTxt;
        refreshControls();
      }

      function refreshControls() {
        var v = D.view;
        var mine = v.phase === 'playing' && v.turn === D.me;
        var selCount = ui._sel.length;
        /* v1.8.2 — 하단 상시 안내 문장 0 (버튼과 손패만으로 보여 준다) */
        D.note.style.display = 'none';
        if (D.note.textContent !== '') D.note.textContent = '';
        if (v.phase !== 'playing') {
          D.drawBtn.style.display = 'none';
          D.submitBtn.style.display = 'none';
          D.oneBtn.style.display = 'none';
          if (D.oneCall) D.oneCall.style.display = 'none';
          return;
        }
        /* v1.9.2 — 1장 남은 사람 + 상대 모두에게 동시에 [원카드!] 버튼
           · 내 손이 1장(미선언) → 내가 먼저 누르면 선언 성공
           · 상대가 1장(미선언) → 내가 먼저 누르면 잡아서 벌칙 2장 */
        var needOne = handAll.length === 1 && !v.myOne;
        var targets = ocCatchSeats(v, D.me);
        var showOne = needOne || targets.length > 0;
        D.oneBtn.style.display = showOne ? '' : 'none';
        if (D.oneCall) D.oneCall.style.display = showOne ? '' : 'none';
        D.oneBtn.disabled = !showOne || (Date.now() < (ui._oneLockUntil || 0));
        if (showOne) {
          var mode = needOne ? 'declare' : 'catch';
          if (ui._oneMode !== mode) {
            ui._oneMode = mode;
            D.oneBtn.textContent = T.onecard.onecard;
            D.oneBtn.className = 'btn amber onecard-btn' + (mode === 'catch' ? ' oc-catch-race' : '');
            D.oneBtn.setAttribute('aria-label', mode === 'catch' ? T.onecard.catchAria : T.onecard.declareAria);
          }
        }
        if (mine) {
          D.submitBtn.style.display = '';
          var sl = selCount > 1 ? (selCount + T.onecard.submitMultiSuffix) : (selCount === 1 ? T.onecard.submitOne : T.onecard.submit);
          if (D.submitBtn.textContent !== sl) D.submitBtn.textContent = sl;
          D.submitBtn.disabled = selCount === 0 || !!D.submitLock;
          var cls = 'btn oc-submit-btn ' + (selCount > 0 ? 'primary' : 'ghost');
          if (D.submitBtn.className !== cls) D.submitBtn.className = cls;

          D.drawBtn.style.display = '';
          var dc = v.drawCount || 0;
          var dTxt = dc > 0 ? (dc + T.onecard.drawCountSuffix) : T.onecard.draw;
          var dCls = dc > 0 ? 'btn amber oc-draw-btn' : 'btn ghost oc-draw-btn';
          if (D.drawBtn.textContent !== dTxt) D.drawBtn.textContent = dTxt;
          if (D.drawBtn.className !== dCls) D.drawBtn.className = dCls;
          D.drawBtn.disabled = !!D.submitLock;
        } else {
          D.submitBtn.style.display = 'none';
          D.drawBtn.style.display = 'none';
        }
      }

      function submitSelection() {
        var v = D.view;
        if (!(v.phase === 'playing' && v.turn === D.me)) return;
        if (D.submitLock) return;
        if (!ui._sel.length) {
          showErr(T.onecard.errPickCard);
          ctx.sfx('wrong');
          return;
        }
        var cards = orderedSel(v);
        var issue = selectionIssue(v);
        if (issue) {
          showErr(issue);
          ctx.sfx('wrong');
          return;
        }
        D.submitLock = true;
        refreshControls();
        setTimeout(function () {
          if (D.submitLock) { D.submitLock = false; if (D.refreshControls) D.refreshControls(); }
        }, 1200);
        ctx.sfx('tap');
        var rank0 = cardRank(cards[0]);
        /* v1.9.6 — 조커도 7처럼 문양 선택 시트를 연다 (공격 +5/+7 과 동시에 적용) */
        if (rank0 === '7' || rank0 === 'JOKER') { openSuitPicker(cards.slice(), rank0 === 'JOKER'); return; }
        optimistic(cards.map(cardText).join(' + '), 'play');
        ctx.send({ type: 'play', cards: cards.slice() });
      }

      D.orderedSel = orderedSel;
      D.refreshSelection = refreshSelection;
      D.refreshControls = refreshControls;
      D.submitSelection = submitSelection;
      D.openSuitPicker = openSuitPicker;

      function openSuitPicker(cards, isJokerPick) {
        NB.openModal(function (cardEl, close) {
          NB.modalHead(cardEl, isJokerPick ? T.onecard.jokerSuitPickTitle : T.onecard.suitPickTitle, close, '', '#15803D');
          cardEl.style.setProperty('--ac', '#15803D');
          var body = el('div', 'modal-body');
          cardEl.appendChild(body);
          var grid = el('div', 'suit-pick');
          SUITS.forEach(function (s) {
            var b = el('button', 'suit-btn ' + s);
            b.type = 'button';
            b.appendChild(suitSvg(document, s));
            b.appendChild(el('span', 'sb-txt', NB.SUIT_KO[s] + ' ' + SUIT_SYM_TXT[s]));
            NB.press(b, function () {
              if (b.disabled) return;
              b.disabled = true;
              close();
              if (D.optimistic) D.optimistic(cards.map(cardText).join(' + '), 'play');
              D.ctx.send({ type: 'play', cards: cards, suit: s });
            });
            grid.appendChild(b);
          });
          cardEl.appendChild(grid);
        });
        NB.afterModalClose = function () {
          D.submitLock = false;
          if (D.refreshControls) D.refreshControls();
        };
      }

      /* ---------- 2.5) render 자체 시그니처 스킵 — 바뀐 게 없으면 DOM 을 만지지 않는다 ---------- */
      var la0 = view.lastAction || null;
      var plSig = '';
      for (var pi = 0; pi < players.length; pi++) {
        var pp = players[pi];
        plSig += (pp ? (pp.name + ',' + pp.count + ',' + (pp.out ? 1 : 0) + ',' + (pp.onecard ? 1 : 0) + ',' + (pp.isTurn ? 1 : 0) + ',' + (pp.bot ? 1 : 0) + ',' + (pp.auto ? 1 : 0)) : '') + ';';
      }
      var actSig = '';
      for (var ai = 0; ai < players.length; ai++) {
        var am = NB.toy.actOf(ui, ai, 'oc');
        actSig += (am ? (am.text + '~' + am.kind + '~' + am.n) : '') + ';';
      }
      var sig = [
        view.phase, view.turn, view.top, view.suit, view.drawCount, view.lastAttack, view.deckCount,
        view.myOne ? 1 : 0, handAll.join(','), plSig, actSig,
        la0 ? (la0.type + ':' + (la0.card || '') + ':' + ((la0.cards || []).join(',')) + ':' + (la0.seat === undefined ? '' : la0.seat)) : '',
        opt ? (opt.seat + ':' + opt.text + ':' + opt.kind + ':' + opt.seq) : '',
        ui._sel.join(','),
        /* v2.5.0 — NEW 표시 목록 · 정돈 모드 · 버스트 한도 · 맨 위 카드 스킬 */
        (view.new || []).join(','), ui._ocSortMode || 0, view.bustLimit === undefined ? 20 : view.bustLimit,
        view.topPlay ? (view.topPlay.seat + ':' + view.topPlay.card + ':' + (view.topPlay.cards || []).join(',')) : '',
        (NB.room && NB.room.turnSecs) || 0
      ].join('|');
      if (!fresh && D._rsig === sig) {
        /* 타이머 숫자만 조용히 맞춘다 */
        var limitS0 = (NB.room && NB.room.turnSecs) ? NB.room.turnSecs : 0;
        var nowT0 = NB.estServerNow ? NB.estServerNow() : 0;
        var remT0 = (view.deadline && view.phase === 'playing') ? Math.max(0, view.deadline - nowT0) : limitS0;
        var tTxt0 = ocClock(remT0);
        if (D.timerVal.textContent !== tTxt0) D.timerVal.textContent = tTxt0;
        return;
      }
      D._rsig = sig;

      /* ---------- 3) 상단 알약 ---------- */
      var turnTxt = myTurn ? '내 차례' : (view.phase === 'playing' ? '상대 차례' : '게임 종료');
      if (D._turnTxt !== turnTxt) {
        D._turnTxt = turnTxt;
        D.turnPill.textContent = turnTxt;
        D.turnPill.className = 'oc-top-pill oc-turn-pill' + (myTurn ? ' mine' : '');
      }
      var limitSecs = (NB.room && NB.room.turnSecs) ? NB.room.turnSecs : 0;
      var nowT = NB.estServerNow ? NB.estServerNow() : 0;
      var remT = (view.deadline && view.phase === 'playing') ? Math.max(0, view.deadline - nowT) : limitSecs;
      var tTxt = ocClock(remT);
      if (D.timerVal.textContent !== tTxt) D.timerVal.textContent = tTxt;

      /* ---------- 4) 상대 좌석: 알약 · 미니 뒷면 팬 · 경고/잡기 ---------- */
      function bubbleFor(seat) {
        if (opt) {
          if (opt.seat === seat) return { text: opt.text, kind: opt.kind };
          if (opt.clearOthers && seat !== me) return null;
        }
        var memo = NB.toy.actOf(ui, seat, 'oc');
        if (memo) return { text: memo.text, kind: memo.kind };
        return null;
      }

      var saySeat = -1, sayBub = null;
      players.forEach(function (p, i) {
        var o = D.oppMap[i];
        if (!o) return;
        var isTurnOpp = !!p.isTurn && view.phase === 'playing';
        var boxCls = 'tt-seat tt-opp tt-pos-' + o.pos + (isTurnOpp ? ' turn' : '') + (p.out ? ' folded' : '');
        if (o.box.className !== boxCls) o.box.className = boxCls;
        var subTxt = p.out ? '탈락' : (p.count + '장' + (p.count === 1 && p.onecard ? ' · 원카드 ✓' : ''));
        if (o.sub && o.sub.textContent !== subTxt) o.sub.textContent = subTxt;
        var fanN = NB.clamp(p.count || 0, 0, 5);
        /* v2.0.0 — phase == 'over' 이면 서버가 모든 플레이어의 남은 손패(p.hand)를 공개한다 */
        var revealHand = (view.phase === 'over' && p.hand && typeof p.hand.length === 'number');
        var fanSig = revealHand ? ('O:' + p.hand.join(',')) : (fanN + ':' + (p.count || 0));
        if (D._oppSig[i] !== fanSig) {
          D._oppSig[i] = fanSig;
          ctx.clear(o.fan);
          if (revealHand) {
            p.hand.forEach(function (card) { o.fan.appendChild(miniFaceEl(el, card)); });
          } else {
            for (var fb = 0; fb < fanN; fb++) {
              var bk = el('i', 'oc-mini-back');
              bk.style.setProperty('--fi', String(fb));
              bk.style.setProperty('--fn', String(fanN));
              o.fan.appendChild(bk);
            }
            if (p.count > 5) o.fan.appendChild(el('b', 'oc-mini-more', '+' + (p.count - 5)));
          }
        }
        /* 좌석 아래 경고/잡기 — 일반 흐름(필요할 때만 표시) */
        /* v1.9.2 — 1장 남은 상대가 한 명이면 하단 공용 [원카드!] 버튼이 잡기를 맡고,
           여러 명이 동시에 1장이면 좌석마다 [원카드!] 버튼으로 누굴 잡을지 고른다 */
        var multiCatch = ocCatchSeats(view, me).length > 1;
        var footSig = p.out ? 'out' : (p.count === 1 ? (p.onecard ? 'one-y' : 'one-n' + (multiCatch ? '-m' : '-s')) : '');
        if (D._footSig[i] !== footSig) {
          D._footSig[i] = footSig;
          if (footSig === 'out') {
            o.foot.style.display = '';
            o.warn.style.display = '';
            o.warn.className = 'oc-warn bad';
            o.warn.textContent = '탈락';
            o.catchBtn.style.display = 'none';
          } else if (footSig.indexOf('one-n') === 0) {
            o.foot.style.display = '';
            o.warn.style.display = '';
            o.warn.className = 'oc-warn';
            o.warn.textContent = '원카드 안 외침!';
            o.catchBtn.style.display = multiCatch ? '' : 'none';
            o.catchBtn.disabled = false;
          } else if (footSig === 'one-y') {
            o.foot.style.display = '';
            o.warn.style.display = '';
            o.warn.className = 'oc-warn good';
            o.warn.textContent = '원카드 ✓';
            o.catchBtn.style.display = 'none';
          } else {
            o.foot.style.display = 'none';
            o.warn.style.display = 'none';
            o.catchBtn.style.display = 'none';
          }
        }
        /* 말풍선 후보: 지금 말풍선이 있는 상대 한 명 */
        var bub = bubbleFor(i);
        if (bub) { saySeat = i; sayBub = bub; }
      });

      /* 상대 말풍선 한 줄 (한 명만 — 겹침 0) */
      if (D._saySeat !== saySeat || D._sayTxt !== (sayBub ? sayBub.text : '') || D._sayKind !== (sayBub ? sayBub.kind : '')) {
        var bubToShow = sayBub;
        ctx.clear(D.sayRow);
        D._saySeat = saySeat;
        D._sayTxt = sayBub ? sayBub.text : '';
        D._sayKind = sayBub ? sayBub.kind : '';
        if (bubToShow) {
          D.sayRow.style.display = '';
          var bEl = NB.toy.bubble(el, bubToShow.text, bubToShow.kind, 'ocb' + saySeat);
          var bsig = bubToShow.text + '|' + bubToShow.kind;
          if (D._bubSeen.say === bsig) bEl.classList.add('tt-still');
          D._bubSeen.say = bsig;
          D.sayRow.appendChild(bEl);
        } else {
          D.sayRow.style.display = 'none';
          delete D._bubSeen.say;
        }
      }

      /* 내 말풍선 (손패 머리줄) */
      if (D.myBubSlot) {
        var myBub = bubbleFor(me);
        var msig2 = myBub ? (myBub.text + '|' + myBub.kind) : '';
        if (D._myBubSig !== msig2) {
          D._myBubSig = msig2;
          ctx.clear(D.myBubSlot);
          if (myBub) {
            var mEl = NB.toy.bubble(el, myBub.text, myBub.kind, 'ocbm');
            if (D._bubSeen.me === msig2) mEl.classList.add('tt-still');
            D._bubSeen.me = msig2;
            D.myBubSlot.appendChild(mEl);
          } else if (D._bubSeen.me) { delete D._bubSeen.me; }
        }
      }

      /* ---------- 5) 중앙 더미 · 공격 배지 · 무늬 변경 알약 ---------- */
      var deckTxt = String(view.deckCount == null ? 0 : view.deckCount);
      if (D.deckCount.textContent !== deckTxt) D.deckCount.textContent = deckTxt;

      if (D._top !== view.top) {
        D._top = view.top;
        var newTop = cardNode(doc, view.top);
        newTop.disabled = true;
        newTop.style.pointerEvents = 'none';
        newTop.classList.add('oc-top-pop');
        ctx.clear(D.topHolder);
        D.topHolder.appendChild(newTop);
      }

      var la = view.lastAction || null;
      var fanCards = [];
      if (la && la.type === 'play' && la.cards && la.cards.length > 1 && la.cards[la.cards.length - 1] === view.top) {
        fanCards = la.cards.slice(0, -1);
        ui._ocFan = { top: view.top, cards: fanCards.slice() };
      } else if (ui._ocFan && ui._ocFan.top === view.top) {
        fanCards = ui._ocFan.cards || [];
      }
      var fanKey = view.top + '|' + fanCards.join(',');
      if (D._fanKey !== fanKey) {
        D._fanKey = fanKey;
        ctx.clear(D.fan);
        fanCards.forEach(function (c, fi) {
          var fnode = cardNode(doc, c);
          fnode.disabled = true;
          fnode.style.pointerEvents = 'none';
          fnode.classList.add('oc-fan-card');
          fnode.style.setProperty('--fi', String(fi));
          fnode.style.setProperty('--fn', String(fanCards.length));
          D.fan.appendChild(fnode);
        });
      }

      var topSuit = cardSuit(view.top);
      var topIsJoker = isJoker(view.top);
      /* v1.9.6 — 조커도 선택한 문양을 알약으로 보여 준다 ('문양: ♥') */
      var suitChanged = !!(view.suit && (topIsJoker || (topSuit && view.suit !== topSuit)));
      if (suitChanged) {
        var skey = (topIsJoker ? 'j|' : 'c|') + view.suit + '|' + suitKo(view.suit);
        if (D._suitKey !== skey) {
          D._suitKey = skey;
          D.suitPill.className = 'oc-suit-pill ' + view.suit;
          D.suitPill.innerHTML = '';
          D.suitPill.appendChild(suitSvg(doc, view.suit));
          D.suitPill.appendChild(el('b', 'osp-txt', (topIsJoker ? '문양: ' : '변경: ') + (SUIT_SYM_TXT[view.suit] || '')));
        }
        D.suitPill.style.display = '';
      } else {
        D.suitPill.style.display = 'none';
        D._suitKey = '';
      }

      var dcNow = view.drawCount || 0;
      if (dcNow > 0) {
        D.attackBadge.style.display = '';
        var atkSig = dcNow + ':' + (myTurn ? 'm' : 'o');
        if (D._atkSig !== atkSig) {
          D._atkSig = atkSig;
          D.attackBadge.className = 'oc-attack-badge' + (myTurn ? ' mine' : '');
          D.attackNum.textContent = '+' + dcNow;
          D.attackLbl.textContent = '누적 ' + dcNow + '장';
        }
      } else {
        D.attackBadge.style.display = 'none';
        D._atkSig = '';
      }
      var badgesOn = (dcNow > 0) || suitChanged;
      /* v2.5.0 — 스킬 카드 아래 작은 스킬 이름 배지 (Q·J·K·7·공격·조커) */
      var skNow = ocSkillOf(view);
      var skKey = skNow ? (skNow.key + '|' + skNow.text) : '';
      if (skNow) {
        D.skillPill.style.display = '';
        if (D._skKey !== skKey) {
          D._skKey = skKey;
          D.skillPill.className = 'oc-skill-pill sk-' + skNow.key;
          D.skillText.textContent = skNow.text;
        }
        badgesOn = true;
      } else {
        D.skillPill.style.display = 'none';
        D._skKey = '';
      }
      if (D._badgesOn !== badgesOn) {
        D._badgesOn = badgesOn;
        D.badges.style.display = badgesOn ? '' : 'none';
      }

      /* ---------- 6) 내 손패: 한 줄 고정 — 바뀔 때만 카드 노드를 만지고, 크기는 CSS 클래스가 정한다 ---------- */
      var dispHand = ui._ocSortMode ? ocSortHand(handAll, ui._ocSortMode) : handAll.slice();
      var newList = view.new || [];
      var newSig = newList.join(',');
      var dispSig = dispHand.join(',');
      if (fresh || D.handSig !== dispSig || D.newSig !== newSig) {
        D.handSig = dispSig;
        D.newSig = newSig;
        handAll.forEach(function (card) {
          var node = D.handMap[card];
          if (!node) {
            node = cardNode(doc, card);
            node.classList.add('oc-new');
            node.setAttribute('aria-label', cardText(card));
            D.handMap[card] = node;
            node.__badge = null;
            node.__isSel = false;
            node.__isNew = false;
            node.onclick = function () {
              var v = D.view;
              if (!v || v.phase !== 'playing') return;
              ui._sel = ocToggleSelect(v, ui._sel, card);
              try { D.ctx.sfx('tap'); } catch (eC) {}
              if (D.refreshSelection) D.refreshSelection();
            };
          }
          /* v2.5.2 — 새로 뽑은 카드는 NEW 배지 없이 빨간 테두리(.is-new)로만 표시 (여러 장 뽑아도 카드를 가리지 않는다) */
          var isNew = newList.indexOf(card) >= 0;
          if (node.__isNew !== isNew) {
            node.__isNew = isNew;
            node.classList.toggle('is-new', isNew);
          }
        });
        Object.keys(D.handMap).forEach(function (card) {
          if (handAll.indexOf(card) < 0) {
            var gone = D.handMap[card];
            if (gone && gone.parentNode) gone.parentNode.removeChild(gone);
            delete D.handMap[card];
          }
        });
        var frag = doc.createDocumentFragment();
        dispHand.forEach(function (card) { frag.appendChild(D.handMap[card]); });
        D.handEl.appendChild(frag);
      }
      var handBase = is2p ? { w: 54, h: 74, fs: 27, gap: 5 } : { w: 46, h: 62, fs: 22, gap: 4 };
      D.layout = ocHandLayout(handAll.length, ocBoardAvail(), handBase);
      var ncls = D.layout.cls;
      if (D._ncls !== ncls) {
        D._ncls = ncls;
        D.handEl.className = 'oc-hand ' + ncls;
      }
      if (D.sortBtn) {
        var smode = ui._ocSortMode || 0;
        var scls = 'oc-sort-btn' + (smode ? ' on mode-' + smode : '');
        if (D.sortBtn.className !== scls) D.sortBtn.className = scls;
        var slabel = ocSortLabel(smode);
        if (D.sortBtn.textContent !== slabel) D.sortBtn.textContent = slabel;
        var saria = smode ? 'true' : 'false';
        if (D.sortBtn.getAttribute && D.sortBtn.getAttribute('aria-pressed') !== saria) D.sortBtn.setAttribute('aria-pressed', saria);
      }

      if (D.meSub) {
        var meSubTxt = handAll.length + '장';
        if (D.meSub.textContent !== meSubTxt) D.meSub.textContent = meSubTxt;
      }
      var hcTxt = '내 손 ' + handAll.length + '장';
      if (D.headCount.textContent !== hcTxt) D.headCount.textContent = hcTxt;
      var limNow = (view.bustLimit === undefined || view.bustLimit === null) ? 20 : view.bustLimit;
      /* v2.5.2 — 버스트 기준이 '이상'(>=)이라 limNow-1장이 마지막으로 살아 있는 상태 */
      var nearBust = limNow > 0 && handAll.length >= limNow - 1;
      if (D.headCount.className !== ('oc-hand-count' + (nearBust ? ' near-bust' : ''))) {
        D.headCount.className = 'oc-hand-count' + (nearBust ? ' near-bust' : '');
      }
      var footTxt = '';
      if (view.phase === 'playing' && handAll.length === 1 && view.myOne) footTxt = '원카드 ✓';
      else if (view.phase === 'playing' && limNow > 0 && handAll.length >= limNow - 1) footTxt = '버스트 직전! ' + limNow + '장이 되면 탈락';
      if (D.foot.textContent !== footTxt) D.foot.textContent = footTxt;

      /* 선택·컨트롤 갱신 */
      refreshSelection();
    },
  };

  /* v1.8.1 — 한 줄 손패 계산/배치 (테스트에서 직접 확인 가능) */
  GAMES.onecard._handLayout = ocHandLayout;
  GAMES.onecard._applyHandLayout = ocApplyHandLayout;
  GAMES.onecard._boardAvail = ocBoardAvail;
  GAMES.onecard._wrapPad = OC_WRAP_PAD;
  GAMES.onecard._minCardW = OC_MIN_CW;
  GAMES.onecard._cardText = cardText;
  GAMES.onecard._attackN = attackN;
  GAMES.onecard._canPlay = canPlay;
  GAMES.onecard._toggleSelect = ocToggleSelect;
  GAMES.onecard._sortHand = ocSortHand;
  GAMES.onecard._skillOf = ocSkillOf;
  GAMES.onecard._openHelp = openHelp;
})();
