/* 빅게임 — 머핀 타임 (Muffin Time) · v2.4.0 신규 2~8인 코믹 팝아트 카드 배틀
   - 빨강 함정(TRAP) · 파랑 행동(ACTION) · 초록 카운터(COUNTER) 3색 카드 + 병맛 머핀 SVG
   - 내 차례: 함정 설치(선택, 최대 3칸) → 뽑기 1장 또는 행동 카드 1장
   - 카운터 찬스 배너(LIFO) · 미니게임 모달 5종 · 정확히 10장 노란 '머핀 타임!' 발광 버튼 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT || {};

  function txt(k, fb) {
    var m = T.muffin_time || {};
    return (m[k] === undefined || m[k] === null) ? fb : m[k];
  }

  /* ---------------- 머핀 SVG 일러스트 (병맛 표정) ---------------- */
  function muffinSvg(kind) {
    var k = kind || 'action';
    var s = '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
    if (k === 'trap') {
      /* 빨강 함정 — 성난 눈썹 + 폭탄 심지 */
      s += '<path d="M50 12 C53 8 57 8 59 5 M51 13 C55 10 58 11 61 9" fill="none" stroke="#7a1c12" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="58" cy="6" r="3.2" fill="#FFD24C" stroke="#B34A00" stroke-width="1.4"/>';
    }
    if (k === 'action') {
      /* 파랑 행동 — 질주선 */
      s += '<path d="M4 30 h8 M2 38 h9 M7 46 h7" stroke="#17457f" stroke-width="2.4" stroke-linecap="round"/>';
    }
    /* 머핀 컵 (주름) */
    s += '<path d="M16 38 L20 58 Q32 62 44 58 L48 38 Z" fill="#C98845" stroke="#5b3410" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M23 42 L25 57 M31 42 L31.5 58 M39 42 L38 57" stroke="#8d5a26" stroke-width="2" stroke-linecap="round"/>';
    /* 머핀 윗면 (도톰한 빵) */
    s += '<path d="M10 38 C7 22 18 10 32 10 C46 10 57 22 54 38 C50 45 42 46 32 46 C22 46 14 45 10 38 Z" fill="#F6C067" stroke="#5b3410" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M19 21 C23 16 28 14 32 14" fill="none" stroke="#FFE2A6" stroke-width="3" stroke-linecap="round" opacity=".85"/>';
    /* 초코칩 */
    s += '<circle cx="17" cy="29" r="2" fill="#6b3a16"/><circle cx="44" cy="25" r="2" fill="#6b3a16"/><circle cx="47" cy="35" r="1.8" fill="#6b3a16"/><circle cx="27" cy="17" r="1.6" fill="#6b3a16"/>';
    /* 얼굴 */
    if (k === 'trap') {
      s += '<path d="M21 26 L28 29 M43 26 L36 29" stroke="#3a1c08" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="25" cy="32" r="2.4" fill="#3a1c08"/><circle cx="39" cy="32" r="2.4" fill="#3a1c08"/>' +
        '<path d="M26 40 Q32 35 38 40" fill="none" stroke="#3a1c08" stroke-width="2.4" stroke-linecap="round"/>';
    } else if (k === 'counter') {
      s += '<circle cx="25" cy="30" r="2.4" fill="#3a1c08"/><circle cx="39" cy="30" r="2.4" fill="#3a1c08"/>' +
        '<path d="M26 38 Q32 42 38 38" fill="none" stroke="#3a1c08" stroke-width="2.4" stroke-linecap="round"/>';
    } else {
      /* 행동 — 도둑 복면 */
      s += '<path d="M14 27 Q32 24 50 27 L49 34 Q32 31 15 34 Z" fill="#1e293b" stroke="#0f172a" stroke-width="1.6"/>' +
        '<ellipse cx="25" cy="30.5" rx="3" ry="1.9" fill="#fff"/><ellipse cx="39" cy="30.5" rx="3" ry="1.9" fill="#fff"/>' +
        '<circle cx="25.6" cy="30.5" r="1.2" fill="#0f172a"/><circle cx="38.4" cy="30.5" r="1.2" fill="#0f172a"/>' +
        '<path d="M26 40 Q32 44 38 40" fill="none" stroke="#3a1c08" stroke-width="2.4" stroke-linecap="round"/>';
    }
    /* 볼터치 */
    s += '<ellipse cx="19" cy="36" rx="2.6" ry="1.5" fill="#ff8a7a" opacity=".55"/><ellipse cx="45" cy="36" rx="2.6" ry="1.5" fill="#ff8a7a" opacity=".55"/>';
    if (k === 'counter') {
      /* 초록 방패 */
      s += '<path d="M46 32 L58 36 L56 52 Q50 57 44 52 L42 36 Z" fill="#35b45c" stroke="#0f3d1f" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M48 39 L52 48" stroke="#d9ffe2" stroke-width="2.2" stroke-linecap="round"/>';
    }
    s += '</svg>';
    return s;
  }

  var KIND_CLS = { trap: 'trap', action: 'action', counter: 'counter' };
  var KIND_KO = { trap: '함정', action: '행동', counter: '카운터' };
  var KIND_EN = { trap: 'TRAP', action: 'ACTION', counter: 'COUNTER' };
  var KIND_ICON = { trap: '🔥', action: '⚡', counter: '🛡' };
  var MINI_NAME = { rps_battle: '가위바위보 배틀', rps_duel: '가위바위보 결투', reflex: '번개 반응 탭', number_gut: '눈치 숫자 대결', muffin_quiz: '스피드 머핀 퀴즈' };
  var MINI_DESC = {
    rps_battle: '전원 가위바위보! 진 사람은 전원 1장 버려! 무승부면 도전자가 1장 뽑아!',
    rps_duel: '대상과 1판! 진 사람 1장 버리고 이긴 사람 2장 뽑아! 무승부면 도전자 1장!',
    reflex: '초록불로 바뀌는 순간 먼저 탭! 1등이 꼴찌에게서 1장 뺏어! 너무 빠르면 파울!',
    number_gut: '1~5 중 비밀 숫자를 골라! 겹친 사람은 1장 버리고, 유일한 최고 숫자는 2장 뽑아!',
    muffin_quiz: '4지선다! 가장 빠르게 맞힌 사람이 2장 뽑아!'
  };

  function shortOf(c) { return (c && (c.short || c.desc)) || ''; }

  function cardHtml(card, big) {
    var k = KIND_CLS[card.kind] || 'action';
    return '<div class="mt-card mt-k-' + k + (big ? ' mt-big' : '') + '" data-cid="' + card.id + '">' +
      '<div class="mt-c-top"><span>' + KIND_EN[k] + '</span><span class="mt-c-ico">' + KIND_ICON[k] + '</span></div>' +
      '<div class="mt-c-art">' + muffinSvg(k) + '</div>' +
      '<div class="mt-c-name">' + card.name + '</div>' +
      '<div class="mt-c-desc">' + shortOf(card) + '</div>' +
      '</div>';
  }

  /* v2.5.0 — 카드 길게 누르기: 원문 설명까지 자세히 보기 */
  function openCardDetail(card) {
    NB.openModal(function (box, close) {
      NB.modalHead(box, card.name, close, '', '#E4572E');
      box.style.background = '#FFFDF2';
      var b = NB.el('div', 'modal-body mt-help-body mt-detail');
      b.appendChild(NB.el('span', 'mt-sheet-kind ' + (KIND_CLS[card.kind] || 'action'), KIND_KO[card.kind] || ''));
      b.appendChild(NB.el('p', 'mt-detail-short', shortOf(card)));
      if (card.desc && card.desc !== shortOf(card)) b.appendChild(NB.el('p', 'mt-detail-full', card.desc));
      box.appendChild(b);
    });
  }

  /* v2.5.0 — 지금 바로 쓸 수 있는 카드인지 (못 쓰는 카드는 살짝 흐리게) */
  function usableNow(c, view, myTurn, busyChain) {
    if (!view || view.phase !== 'playing') return false;
    if (c.kind === 'counter') {
      var w = view.window;
      if (!w || !w.iEligible || w.iPassed) return false;
      var topK = (view.stack && view.stack.length) ? view.stack[view.stack.length - 1].kind : null;
      return validFor(c, topK);
    }
    if (!myTurn || busyChain) return false;
    if (c.kind === 'trap') return !view.installedThisTurn;
    return c.kind === 'action';
  }

  function validFor(card, topKind) {
    if (!card || card.kind !== 'counter') return false;
    var v = card.valid || 'any';
    return v === 'any' || v === topKind;
  }

  /* ---------------- 순수 동작 핸들러 (테스트에서 직접 호출) ---------------- */
  function tapHand(ui, ctx, view, uid) {
    if (!view || view.phase !== 'playing') return 'over';
    if (view.mini) return 'mini';
    ui._mtSel = (ui._mtSel === uid) ? null : uid;
    ui._mtTargeting = false;
    ui._mtDetail = false;
    try { ctx.sfx('tap'); } catch (e) {}
    ctx.rerender();
    return ui._mtSel === null ? 'cleared' : 'selected';
  }

  function tapDraw(ui, ctx, view) {
    if (!view || view.phase !== 'playing') return 'over';
    var me = view.mySeat;
    if (view.mini) { try { ctx.toast(txt('needMini', '미니게임을 먼저 끝내 주세요'), '', 1300); } catch (e0) {} return 'mini'; }
    if (view.window) { try { ctx.toast(txt('needCounter', '먼저 카운터를 낼지 패스할지 골라 주세요'), '', 1400); } catch (e1) {} return 'window'; }
    if (view.turn !== me) { try { ctx.toast(txt('notTurn', '내 차례가 아니에요'), '', 1200); } catch (e2) {} return 'noturn'; }
    try { ctx.sfx('draw'); } catch (e3) {}
    ctx.send({ type: 'draw' });
    return 'drew';
  }

  function tapDeclare(ui, ctx, view) {
    if (!view || view.phase !== 'playing') return 'over';
    if (view.myDeclared) return 'already';
    if (!view.canDeclare) { try { ctx.toast(txt('needTen', '손패가 정확히 10장일 때만 선언할 수 있어요'), 'bad', 1500); } catch (e0) {} return 'not10'; }
    try { ctx.sfx('reveal'); } catch (e1) {}
    ctx.send({ type: 'declare' });
    return 'declared';
  }

  function tapCounter(ui, ctx, view, uid) {
    if (!view || !view.window) return 'nowindow';
    var me = view.mySeat;
    if (!view.window.iEligible || view.window.iPassed) return 'noteligible';
    var top = view.stack && view.stack.length ? view.stack[view.stack.length - 1] : null;
    var card = null, i;
    for (i = 0; i < (view.myHand || []).length; i++) if (view.myHand[i].u === uid) card = view.myHand[i];
    if (!card || !validFor(card, top ? top.kind : null)) return 'invalid';
    try { ctx.sfx('play'); } catch (e0) {}
    ui._mtSel = null;
    ctx.send({ type: 'counter', card: uid });
    return 'countered';
  }

  function tapPass(ui, ctx, view) {
    if (!view || !view.window) return 'nowindow';
    if (!view.window.iEligible || view.window.iPassed) return 'noteligible';
    try { ctx.sfx('tap'); } catch (e0) {}
    ctx.send({ type: 'pass' });
    return 'passed';
  }

  function installCard(ui, ctx, view, uid, replace) {
    if (!view || view.phase !== 'playing') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.installedThisTurn) return 'already';
    var p = { type: 'install_trap', card: uid };
    if (replace !== undefined && replace !== null) p.replace = replace;
    ui._mtSel = null;
    ui._mtReplace = false;
    try { ctx.sfx('place'); } catch (e0) {}
    ctx.send(p);
    return 'installing';
  }

  function playCard(ui, ctx, view, uid, target) {
    if (!view || view.phase !== 'playing') return 'over';
    if (view.turn !== view.mySeat) return 'noturn';
    if (view.window || view.mini) return 'busy';
    var card = null, i;
    for (i = 0; i < (view.myHand || []).length; i++) if (view.myHand[i].u === uid) card = view.myHand[i];
    if (!card || card.kind !== 'action') return 'notaction';
    var p = { type: 'play_action', card: uid };
    if (card.target) {
      if (target === undefined || target === null || target === view.mySeat) return 'needtarget';
      p.target = target;
    }
    ui._mtSel = null;
    ui._mtTargeting = false;
    try { ctx.sfx(card.mini ? 'round' : 'play'); } catch (e0) {}
    ctx.send(p);
    return 'played';
  }

  function miniSend(ctx, payload) {
    try { ctx.sfx('tap'); } catch (e0) {}
    ctx.send(payload);
  }

  function openHelp() {
    NB.openModal(function (card, close) {
      NB.modalHead(card, txt('helpTitle', '머핀 타임 — 룰 한눈에 보기'), close);
      card.style.background = '#FFFDF2';
      card.style.borderColor = '#111';
      var body = NB.el('div', 'modal-body mt-help-body');
      body.appendChild(NB.el('p', 'mt-help-lead', txt('helpLead', '정확히 10장을 모아 머핀 타임!을 지켜내면 승리!')));
      var leg = NB.el('div', 'mt-help-legend');
      [['trap', '🔥 빨강 함정'], ['action', '⚡ 파랑 행동'], ['counter', '🛡 초록 카운터']].forEach(function (x) {
        leg.appendChild(NB.el('span', 'mt-help-pill ' + x[0], x[1]));
      });
      body.appendChild(leg);
      var ul = NB.el('ul', 'mt-help-list');
      for (var i = 1; i <= 7; i++) {
        var line = txt('help' + i, '');
        if (line) ul.appendChild(NB.el('li', '', line));
      }
      body.appendChild(ul);
      body.appendChild(NB.el('p', 'mt-help-lead', txt('helpFoot', '함정에 걸린 사람은 5초 안에 카운터로 끼어들 수 있어요!')));
      card.appendChild(body);
    });
  }

  /* ---------------- 렌더 ---------------- */
  function render(view, ctx, board, controls) {
    var el = ctx.el, clear = ctx.clear;
    clear(board);
    clear(controls);
    var ui = ctx.ui || (ctx.ui = {});
    var me = view.mySeat;
    var myHand = view.myHand || [];
    var myTraps = view.myTraps || [];
    var players = view.players || [];
    var phase = view.phase;
    var myTurn = phase === 'playing' && view.turn === me;
    var busyChain = (view.stack && view.stack.length > 0) || !!view.window || !!view.mini;
    if (ui._mtSel !== null && ui._mtSel !== undefined) {
      var found = false;
      for (var i0 = 0; i0 < myHand.length; i0++) if (myHand[i0].u === ui._mtSel) found = true;
      if (!found) { ui._mtSel = null; ui._mtTargeting = false; }
    }
    var sel = (ui._mtSel === null || ui._mtSel === undefined) ? null : ui._mtSel;
    var selCard = null;
    for (var i1 = 0; i1 < myHand.length; i1++) if (myHand[i1].u === sel) selCard = myHand[i1];

    var wrap = el('div', 'mt-wrap' + (myTurn ? ' mt-mine' : '') + (busyChain ? ' mt-busy' : '') + (selCard && !view.mini ? ' mt-sel' : ''));
    board.appendChild(wrap);

    /* 1) 상단 바 */
    var top = el('div', 'mt-top');
    var back = el('button', 'mt-icon', '←');
    back.type = 'button';
    back.id = 'mt-back';
    back.setAttribute('aria-label', T.common ? T.common.leaveAria : '나가기');
    back.onclick = function () {
      try { ctx.sfx('tap'); } catch (e0) {}
      if (typeof NB.confirmLeave === 'function') NB.confirmLeave();
    };
    top.appendChild(back);
    var logo = el('div', 'mt-logo');
    logo.appendChild(el('b', '', 'MUFFIN TIME'));
    var tp = el('span', 'mt-turnpill' + (myTurn ? ' mine' : (phase === 'playing' ? ' wait' : '')), '');
    if (phase !== 'playing') tp.textContent = txt('over', '종료');
    else if (myTurn) tp.textContent = txt('myTurn', '내 차례!');
    else {
      var tn = players[view.turn] ? players[view.turn].name : '';
      tp.textContent = tn + ' 차례';
    }
    logo.appendChild(tp);
    top.appendChild(logo);
    var help = el('button', 'mt-icon', '?');
    help.type = 'button';
    help.id = 'mt-help';
    help.setAttribute('aria-label', txt('helpAria', '룰 한눈에 보기'));
    help.onclick = function () { try { ctx.sfx('tap'); } catch (eH) {} openHelp(); };
    top.appendChild(help);
    wrap.appendChild(top);

    /* 2) 플레이어 칩 바 */
    var pbar = el('div', 'mt-players');
    players.forEach(function (p, idx) {
      var cls = 'mt-pchip' + (p.isTurn ? ' turn' : '') + (idx === me ? ' me' : '') + (p.declared ? ' declared' : '') + (p.skip ? ' skip' : '');
      var chip = el('div', cls);
      chip.setAttribute('data-seat', String(idx));
      var av = el('span', 'mt-pav', (p.name || '?').slice(0, 1));
      chip.appendChild(av);
      chip.appendChild(el('span', 'mt-pname', p.name + (idx === me ? ' (나)' : '')));
      var cnt = el('span', 'mt-pcnt' + (p.handCount >= 8 ? ' near' : ''), String(p.handCount) + '/10');
      chip.appendChild(cnt);
      if (p.trapCount > 0) chip.appendChild(el('span', 'mt-ptrap', '🔒' + p.trapCount));
      if (p.declared) chip.appendChild(el('span', 'mt-pdecl', '🧁선언'));
      if (p.skip) chip.appendChild(el('span', 'mt-pdecl', '💤'));
      pbar.appendChild(chip);
    });
    wrap.appendChild(pbar);

    /* 3) 테이블 */
    var table = el('div', 'mt-table');

    /* -- 카운터 찬스 배너 -- */
    if (view.window) {
      var w = view.window;
      var topCard = view.stack && view.stack.length ? view.stack[view.stack.length - 1] : null;
      var cb = el('div', 'mt-counter');
      cb.id = 'mt-counter';
      var ch = el('div', 'mt-counter-head');
      ch.appendChild(el('span', 'mt-ct-title', '⚡ ' + txt('counterChance', '카운터 찬스!') + ' ' +
        (topCard ? ((players[topCard.seat] ? players[topCard.seat].name : '') + ' → ' + topCard.name) : '')));
      var cd = el('span', 'mt-cd', '5');
      cd.id = 'mt-win-cd';
      ch.appendChild(cd);
      cb.appendChild(ch);
      if (w.iEligible && !w.iPassed) {
        var row = el('div', 'mt-counter-cards');
        var any = false;
        myHand.forEach(function (c) {
          if (!validFor(c, topCard ? topCard.kind : null)) return;
          any = true;
          var b = el('button', 'mt-cbtn');
          b.type = 'button';
          b.setAttribute('data-uid', String(c.u));
          b.setAttribute('data-counter', '1');
          b.appendChild(el('span', '', '🛡 ' + c.name));
          b.appendChild(el('small', '', shortOf(c)));
          b.onclick = function () { tapCounter(ui, ctx, view, c.u); };
          row.appendChild(b);
        });
        if (!any) row.appendChild(el('span', 'mt-counter-wait', txt('noCounterCard', '지금 막을 수 있는 카운터가 없어요')));
        var pb = el('button', 'mt-passbtn', txt('pass', '패스'));
        pb.type = 'button';
        pb.id = 'mt-pass';
        pb.onclick = function () { tapPass(ui, ctx, view); };
        row.appendChild(pb);
        cb.appendChild(row);
      } else {
        var waited = (w.waiting || []).map(function (s) { return players[s] ? players[s].name : ''; }).filter(function (x) { return !!x; });
        cb.appendChild(el('div', 'mt-counter-wait', w.iPassed ? txt('passedWait', '패스했어요 — 다른 사람의 응답을 기다리는 중…')
          : ((waited.length ? waited.join(', ') + ' 님 응답 기다리는 중…' : txt('resolving', '효과를 처리하는 중…')))));
      }
      table.appendChild(cb);
    }

    /* -- 뽑기 / 스택 / 버림 -- */
    var piles = el('div', 'mt-piles');
    var canDraw = myTurn && !busyChain;
    var drawBtn = el('button', 'mt-pile draw' + (canDraw ? ' can' : ''));
    drawBtn.type = 'button';
    drawBtn.id = 'mt-drawpile';
    drawBtn.setAttribute('aria-label', txt('drawAria', '뽑기 더미에서 1장 뽑기'));
    var dIco = el('span', 'mt-pile-ico');
    dIco.innerHTML = muffinSvg('face');
    drawBtn.appendChild(dIco);
    drawBtn.appendChild(el('b', '', txt('drawPile', '뽑기')));
    drawBtn.appendChild(el('span', '', String(view.deckCount || 0)));
    drawBtn.onclick = function () { tapDraw(ui, ctx, view); };
    piles.appendChild(drawBtn);

    var stackBox = el('div', 'mt-stack');
    stackBox.id = 'mt-stack';
    if (view.stack && view.stack.length) {
      var n = view.stack.length;
      var sc = el('div', 'mt-stackcard mt-k-' + (view.stack[n - 1].kind || 'action') + (n > 1 ? ' mt-chain2' : ''));
      var sct = el('div', 'mt-sc-top');
      sct.appendChild(el('span', 'mt-sc-kind', KIND_KO[view.stack[n - 1].kind] || '효과'));
      sct.appendChild(el('span', '', (players[view.stack[n - 1].seat] ? players[view.stack[n - 1].seat].name : '')));
      sc.appendChild(sct);
      sc.appendChild(el('div', 'mt-sc-name', view.stack[n - 1].name));
      sc.appendChild(el('div', 'mt-sc-desc', shortOf(view.stack[n - 1])));
      stackBox.appendChild(sc);
      if (n > 1) stackBox.appendChild(el('div', 'mt-stackmore', '⚡ 체인 ×' + n));
    } else {
      stackBox.appendChild(el('div', 'mt-stackempty', txt('noStack', '효과 카드가 여기에 표시돼요')));
    }
    piles.appendChild(stackBox);

    var disc = el('div', 'mt-pile discard');
    var dcIco = el('span', 'mt-pile-ico');
    dcIco.innerHTML = muffinSvg('trap');
    disc.appendChild(dcIco);
    disc.appendChild(el('b', '', txt('discardPile', '버림')));
    disc.appendChild(el('span', '', String(view.discardCount || 0)));
    piles.appendChild(disc);
    table.appendChild(piles);

    /* -- 내 앞 함정 슬롯 3칸 -- */
    var traps = el('div', 'mt-traps');
    traps.id = 'mt-traps';
    for (var ti = 0; ti < 3; ti++) {
      var slot = el('div', 'mt-tslot' + (myTraps[ti] ? ' filled' : '') + (ui._mtReplace ? ' mt-pick' : ''));
      slot.setAttribute('data-slot', String(ti));
      if (myTraps[ti]) {
        var tico = el('span', 'mt-tslot-ico');
        tico.innerHTML = muffinSvg('trap');
        slot.appendChild(tico);
        slot.appendChild(el('span', 'mt-tslot-name', myTraps[ti].name));
        slot.appendChild(el('span', 'mt-tslot-tag', txt('trapShort', '함정')));
      } else {
        slot.appendChild(el('span', '', '🔒 ?'));
        slot.appendChild(el('span', '', txt('trapEmpty', '함정 빈칸')));
      }
      traps.appendChild(slot);
    }
    table.appendChild(traps);

    /* -- 가운데 무대: 코믹 머핀 + 내 손패 10장 게이지 -- */
    var stage = el('div', 'mt-stage');
    stage.id = 'mt-stage';
    var sart = el('div', 'mt-stage-art');
    sart.innerHTML = muffinSvg(view.myDeclared || view.canDeclare ? 'face' : (myTurn ? 'action' : 'face'));
    stage.appendChild(sart);
    var dots = el('div', 'mt-stage-dots');
    for (var di = 0; di < 10; di++) {
      dots.appendChild(el('span', 'mt-sdot' + (di < myHand.length ? ' on' : '') + (di < myHand.length && myHand.length === 10 ? ' full' : ''), ''));
    }
    stage.appendChild(dots);
    var scap = '';
    if (view.myDeclared) scap = txt('stageDeclared', '선언됨! 다음 내 차례까지 10장 유지!');
    else if (view.canDeclare) scap = txt('stageDeclare', '10장 완성! 머핀 타임!을 외쳐라!');
    else if (myHand.length >= 7) scap = txt('stageNear', '거의 다 왔다! ') + myHand.length + ' / 10';
    else scap = txt('stageGo', '10장을 모아 머핀 타임! ') + myHand.length + ' / 10';
    stage.appendChild(el('div', 'mt-stage-cap', scap));
    table.appendChild(stage);

    /* -- 메시지 줄 -- */
    var msg = el('div', 'mt-msg');
    msg.id = 'mt-msg';
    var msgText = '';
    if (phase !== 'playing') msgText = T.common ? T.common.gameOver : '게임 종료';
    else if (view.mini) msgText = txt('msgMini', '⚡ 미니게임! 아래에서 선택');
    else if (view.window) msgText = txt('msgWindow', '⚡ 카운터 찬스!');
    else if (view.myDeclared && myHand.length === 10) msgText = txt('msgDeclared', '🧁 10장 유지 중!');
    else if (view.canDeclare) msgText = txt('msgCanDeclare', '10장! 머핀 타임! 누르기');
    else if (myTurn) {
      var hasTrap = false;
      for (var it = 0; it < myHand.length; it++) if (myHand[it].kind === 'trap') hasTrap = true;
      if (!view.installedThisTurn && hasTrap && myTraps.length < 3) msgText = txt('msgInstall', '함정 놓기 또는 뽑기');
      else msgText = txt('msgMain', '뽑거나 행동 카드 내기');
    } else {
      var curName = players[view.turn] ? players[view.turn].name : '';
      msgText = curName + txt('msgWait', ' 차례…');
    }
    msg.textContent = msgText;

    /* -- 머핀 타임! 버튼 (메시지 줄과 나란히 — 겹침 없이) -- */
    var brow = el('div', 'mt-bottomrow');
    brow.appendChild(msg);
    /* v2.5.0 — 내 차례엔 큰 [🃏 뽑기] 버튼을 바로 보여 준다 */
    if (myTurn && !busyChain) {
      var drBig = el('button', 'mt-actbig draw', txt('actDraw', '🃏 뽑기'));
      drBig.type = 'button';
      drBig.id = 'mt-act-draw';
      drBig.onclick = function () { tapDraw(ui, ctx, view); };
      brow.appendChild(drBig);
    }
    var decBtn = el('button', 'mt-muffin' + (view.canDeclare ? ' on' : '') + (view.myDeclared ? ' declared' : ''));
    decBtn.type = 'button';
    decBtn.id = 'mt-declare';
    decBtn.setAttribute('aria-label', txt('declareAria', '머핀 타임! 선언'));
    if (view.myDeclared) {
      decBtn.appendChild(el('span', '', '🧁 선언됨!'));
      decBtn.appendChild(el('small', '', '10장 유지 중'));
    } else {
      decBtn.appendChild(el('span', '', '🧁 머핀 타임!'));
      decBtn.appendChild(el('small', '', view.canDeclare ? txt('declareNow', '지금 선언!') : (myHand.length + '/10')));
    }
    decBtn.onclick = function () { tapDeclare(ui, ctx, view); };
    brow.appendChild(decBtn);
    table.appendChild(brow);
    wrap.appendChild(table);

    /* 4) 내 손패 */
    var hz = el('div', 'mt-handzone');
    var hi = el('div', 'mt-handinfo');
    var hiL = el('span', '');
    hiL.appendChild(el('span', '', txt('myHand', '내 손패') + ' '));
    hiL.appendChild(el('b', '', String(myHand.length)));
    hiL.appendChild(el('span', '', ' / 10'));
    hi.appendChild(hiL);
    var hiR = el('span', 'mt-hi-right', txt('trapShort', '함정') + ' ' + myTraps.length + '/3');
    hi.appendChild(hiR);
    hz.appendChild(hi);
    var handEl = el('div', 'mt-hand' + (myHand.length > 7 ? ' mt-many' : '') + (myHand.length >= 5 ? ' mt-tight' : ''));
    handEl.id = 'mt-hand';
    /* v2.5.0 — 카드 수에 맞춰 폭을 줄여 겹침 없이 한눈에 (5~7장 46~70px · 8장 이상은 mt-many 겹침) */
    if (myHand.length <= 7) {
      var hcw = Math.max(46, Math.min(80, Math.floor((352 - 3 * (myHand.length - 1)) / Math.max(1, myHand.length))));
      handEl.style.setProperty('--mt-cw', hcw + 'px');
    }
    myHand.forEach(function (c) {
      var usable = usableNow(c, view, myTurn, busyChain);
      var hb = el('button', 'mt-hcard' + (sel === c.u ? ' sel' : '') + (usable ? ' mt-playable' : ' mt-dim'));
      hb.type = 'button';
      hb.setAttribute('data-uid', String(c.u));
      hb.setAttribute('data-kind', c.kind);
      hb.setAttribute('aria-label', c.name + ' — ' + shortOf(c));
      hb.innerHTML = cardHtml(c, false);
      /* v2.5.0 — 길게 누르면 원문 설명 자세히 보기 */
      var lp = null, lpFired = false;
      hb.onpointerdown = function () {
        lpFired = false;
        if (lp) clearTimeout(lp);
        lp = setTimeout(function () { lp = null; lpFired = true; openCardDetail(c); }, 450);
      };
      hb.onpointerup = hb.onpointercancel = hb.onpointerleave = function () { if (lp) { clearTimeout(lp); lp = null; } };
      hb.onclick = function () { if (lpFired) { lpFired = false; return; } tapHand(ui, ctx, view, c.u); };
      handEl.appendChild(hb);
    });
    hz.appendChild(handEl);
    wrap.appendChild(hz);

    /* 5) 선택 카드 시트 */
    if (selCard && !view.mini) {
      var sheet = el('div', 'mt-sheet');
      sheet.id = 'mt-sheet';
      var scw = el('div', 'mt-sheet-card');
      scw.innerHTML = cardHtml(selCard, true);
      sheet.appendChild(scw);
      var info = el('div', 'mt-sheet-info');
      info.appendChild(el('div', 'mt-sheet-name', selCard.name));
      info.appendChild(el('span', 'mt-sheet-kind ' + KIND_CLS[selCard.kind], KIND_KO[selCard.kind] + (selCard.mini ? ' · ⚡미니게임' : '')));
      info.appendChild(el('div', 'mt-sheet-short', shortOf(selCard)));
      if (selCard.desc && selCard.desc !== shortOf(selCard)) {
        var detBtn = el('button', 'mt-sheet-detailbtn' + (ui._mtDetail ? ' on' : ''), txt('detail', '자세히 ?'));
        detBtn.type = 'button';
        detBtn.id = 'mt-sheet-detail';
        detBtn.onclick = function () { ui._mtDetail = !ui._mtDetail; try { ctx.sfx('tap'); } catch (eD) {} ctx.rerender(); };
        info.appendChild(detBtn);
        if (ui._mtDetail) info.appendChild(el('div', 'mt-sheet-desc', selCard.desc));
      }
      var btns = el('div', 'mt-sheet-btns');
      if (selCard.kind === 'trap') {
        if (myTurn && !busyChain && !view.installedThisTurn) {
          if (myTraps.length < 3) {
            var ib = el('button', 'mt-abtn red', txt('installBtn', '내 앞에 설치'));
            ib.type = 'button';
            ib.id = 'mt-install';
            ib.onclick = function () { installCard(ui, ctx, view, selCard.u, null); };
            btns.appendChild(ib);
          } else {
            info.appendChild(el('div', 'mt-sheet-hint', txt('replaceHint', '함정이 3장 꽉 찼어요 — 바꿔 버릴 함정을 고르세요')));
            for (var ri = 0; ri < myTraps.length; ri++) {
              (function (idx) {
                var rb = el('button', 'mt-abtn sm red', '↔ ' + myTraps[idx].name + ' 교체');
                rb.type = 'button';
                rb.setAttribute('data-replace', String(idx));
                rb.onclick = function () { installCard(ui, ctx, view, selCard.u, idx); };
                btns.appendChild(rb);
              })(ri);
            }
          }
        } else {
          info.appendChild(el('div', 'mt-sheet-hint', !myTurn ? txt('trapOnlyTurn', '내 차례에만 함정을 설치할 수 있어요')
            : (view.installedThisTurn ? txt('trapAlready', '이번 차례에는 이미 함정을 설치했어요') : txt('trapWait', '카운터·미니게임이 끝난 뒤 설치할 수 있어요'))));
        }
      } else if (selCard.kind === 'action') {
        if (myTurn && !busyChain) {
          if (selCard.target) {
            if (!ui._mtTargeting) {
              var tb = el('button', 'mt-abtn blue', txt('pickTarget', '대상 고르기'));
              tb.type = 'button';
              tb.id = 'mt-picktarget';
              tb.onclick = function () { ui._mtTargeting = true; try { ctx.sfx('tap'); } catch (eT) {} ctx.rerender(); };
              btns.appendChild(tb);
            } else {
              info.appendChild(el('div', 'mt-sheet-hint', txt('whoTarget', '누구에게 쓸까요?')));
              players.forEach(function (p, idx) {
                if (idx === me) return;
                var pb2 = el('button', 'mt-abtn sm blue', p.name + ' (' + p.handCount + ')');
                pb2.type = 'button';
                pb2.setAttribute('data-target-seat', String(idx));
                pb2.onclick = function () { playCard(ui, ctx, view, selCard.u, idx); };
                btns.appendChild(pb2);
              });
            }
          } else {
            var ub = el('button', 'mt-abtn blue', selCard.mini ? txt('miniGo', '⚡ 미니게임 도전!') : txt('useBtn', '사용하기'));
            ub.type = 'button';
            ub.id = 'mt-use';
            ub.onclick = function () { playCard(ui, ctx, view, selCard.u, null); };
            btns.appendChild(ub);
          }
        } else {
          info.appendChild(el('div', 'mt-sheet-hint', txt('actionOnlyTurn', '내 차례에 사용할 수 있어요')));
        }
      } else if (selCard.kind === 'counter') {
        var topK = (view.stack && view.stack.length) ? view.stack[view.stack.length - 1].kind : null;
        if (view.window && view.window.iEligible && !view.window.iPassed && validFor(selCard, topK)) {
          var kb = el('button', 'mt-abtn green', '⚡ ' + txt('counterNow', '지금 끼어들기!'));
          kb.type = 'button';
          kb.id = 'mt-interject';
          kb.onclick = function () { tapCounter(ui, ctx, view, selCard.u); };
          btns.appendChild(kb);
        } else {
          info.appendChild(el('div', 'mt-sheet-hint', txt('counterHint', '카운터 찬스가 열리면 자기 차례가 아니어도 끼어들 수 있어요!')));
        }
      }
      var cb2 = el('button', 'mt-abtn sm grey', txt('cancel', '닫기'));
      cb2.type = 'button';
      cb2.id = 'mt-sheet-close';
      cb2.onclick = function () { ui._mtSel = null; ui._mtTargeting = false; try { ctx.sfx('tap'); } catch (eC) {} ctx.rerender(); };
      btns.appendChild(cb2);
      info.appendChild(btns);
      sheet.appendChild(info);
      wrap.appendChild(sheet);
    }

    /* 6) 미니게임 모달 */
    if (view.mini) {
      var m = view.mini;
      var ov = el('div', 'mt-mini');
      ov.id = 'mt-mini';
      var box = el('div', 'mt-mini-box');
      var mh = el('div', 'mt-mini-head');
      mh.appendChild(el('span', 'mt-mini-bolt', '⚡'));
      mh.appendChild(el('div', 'mt-mini-title', MINI_NAME[m.kind] || txt('miniTitle', '미니게임')));
      var mcd = el('span', 'mt-mini-cd', '9');
      mcd.id = 'mt-mini-cd';
      mh.appendChild(mcd);
      box.appendChild(mh);
      box.appendChild(el('div', 'mt-mini-desc', MINI_DESC[m.kind] || ''));
      var parts = m.participants || [];
      var doneN = 0;
      parts.forEach(function (s) {
        if (s === me ? m.meDone : false) doneN++;
      });
      if (!m.done) {
        if (m.meIn && !m.meDone) {
          if (m.kind === 'rps_battle' || m.kind === 'rps_duel') {
            var rps = el('div', 'mt-rps');
            [['rock', '✊', '바위'], ['paper', '✋', '보'], ['scissors', '✌️', '가위']].forEach(function (o) {
              var ob = el('button', 'mt-opt');
              ob.type = 'button';
              ob.setAttribute('data-choice', o[0]);
              ob.innerHTML = '<b>' + o[1] + '</b>' + o[2];
              ob.onclick = function () { miniSend(ctx, { type: 'mini', choice: o[0] }); };
              rps.appendChild(ob);
            });
            box.appendChild(rps);
          } else if (m.kind === 'number_gut') {
            var nums = el('div', 'mt-nums');
            for (var ni = 1; ni <= 5; ni++) {
              (function (v) {
                var nb = el('button', 'mt-opt', String(v));
                nb.type = 'button';
                nb.setAttribute('data-choice', String(v));
                nb.onclick = function () { miniSend(ctx, { type: 'mini', choice: v }); };
                nums.appendChild(nb);
              })(ni);
            }
            box.appendChild(nums);
          } else if (m.kind === 'muffin_quiz') {
            box.appendChild(el('div', 'mt-mini-q', m.question || ''));
            var opts = el('div', 'mt-mini-opts');
            (m.options || []).forEach(function (label, oi) {
              (function (idx) {
                var ob2 = el('button', 'mt-opt', (idx + 1) + '. ' + label);
                ob2.type = 'button';
                ob2.setAttribute('data-choice', String(idx));
                ob2.onclick = function () { miniSend(ctx, { type: 'mini', choice: idx }); };
                opts.appendChild(ob2);
              })(oi);
            });
            box.appendChild(opts);
          } else if (m.kind === 'reflex') {
            var rb2 = el('button', 'mt-reflex-btn', '기다려…');
            rb2.type = 'button';
            rb2.id = 'mt-reflex';
            rb2.setAttribute('data-signal', String(m.signalAt || 0));
            rb2.onclick = function () {
              if (ui._mtReflexLock) return;
              ui._mtReflexLock = true;
              miniSend(ctx, { type: 'mini', tap: true });
            };
            box.appendChild(rb2);
            box.appendChild(el('div', 'mt-mini-foot', txt('reflexHint', '빨간불엔 참고! 초록불이 되면 바로 탭하세요 (너무 빠르면 파울)')));
          }
        } else if (m.meIn && m.meDone) {
          var dbox = el('div', 'mt-mini-done' + (m.kind === 'reflex' ? (m.myFoul ? ' foul' : ' good') : ''));
          if (m.kind === 'reflex') {
            dbox.textContent = m.myFoul ? txt('foul', '💥 거짓 출발 파울!') : ((m.myMs !== null && m.myMs !== undefined) ? (txt('myTime', '내 기록 ') + m.myMs + 'ms!') : txt('tapped', '탭 완료!'));
          } else if (m.kind === 'muffin_quiz') {
            dbox.textContent = txt('picked', '선택 완료! ') + ((m.myChoice !== null && m.myChoice !== undefined) ? ((m.myChoice + 1) + '. ' + (m.options ? m.options[m.myChoice] : '')) : '');
          } else if (m.kind === 'number_gut') {
            dbox.textContent = txt('pickedNum', '내 숫자: ') + m.myChoice;
          } else {
            dbox.textContent = txt('pickedHand', '선택 완료! ') + (m.myChoice === 'rock' ? '✊ 바위' : m.myChoice === 'paper' ? '✋ 보' : '✌️ 가위');
          }
          box.appendChild(dbox);
          box.appendChild(el('div', 'mt-mini-foot', txt('waitOthers', '다른 사람을 기다리는 중…')));
        } else {
          box.appendChild(el('div', 'mt-mini-foot', txt('watching', '이 미니게임의 참가자가 아니에요 — 구경하는 중…')));
        }
      } else {
        /* 결과 공개 */
        var rev = el('div', 'mt-mini-reveal');
        (m.reveal || []).forEach(function (r) {
          var row = el('div', 'mt-rev-row' + (r.seat === me ? ' me' : ''));
          row.appendChild(el('span', '', r.name + (r.seat === me ? ' (나)' : '')));
          row.appendChild(el('b', '', r.label || ''));
          rev.appendChild(row);
        });
        box.appendChild(rev);
        box.appendChild(el('div', 'mt-mini-result', m.result || ''));
        if (m.kind === 'muffin_quiz' && m.options && m.answer !== undefined && m.answer !== null) {
          box.appendChild(el('div', 'mt-mini-foot', txt('answerIs', '정답: ') + (m.answer + 1) + '. ' + m.options[m.answer]));
        }
        box.appendChild(el('div', 'mt-mini-foot', txt('soonContinue', '잠시 후 계속됩니다…')));
      }
      /* 참가자 진행 점 */
      var prog = [];
      parts.forEach(function (s) {
        var pname = players[s] ? players[s].name : ('P' + (s + 1));
        var isDone = (s === me) ? m.meDone : (m.done || false);
        prog.push(pname + (isDone ? ' ✓' : ' …'));
      });
      box.appendChild(el('div', 'mt-mini-foot', prog.join(' · ')));
      ov.appendChild(box);
      wrap.appendChild(ov);
    }
  }

  /* ---------------- 라이브 카운트다운 ---------------- */
  function live(st, room) {
    if (!st || st.game !== 'muffin_time') return;
    var nowS = NB.estServerNow ? NB.estServerNow() : ((room && room.serverNow) || 0);
    if (st.window) {
      var c = document.getElementById('mt-win-cd');
      if (c) {
        var rem = Math.max(0, Math.ceil((st.window.deadline || 0) - nowS));
        if (c.textContent !== String(rem)) c.textContent = String(rem);
      }
    }
    var m = st.mini;
    if (m) {
      var c2 = document.getElementById('mt-mini-cd');
      if (c2) {
        var end = m.done ? (m.closeAt || 0) : (m.deadline || 0);
        var rem2 = Math.max(0, Math.ceil(end - nowS));
        if (c2.textContent !== String(rem2)) c2.textContent = String(rem2);
      }
      if (m.kind === 'reflex' && !m.done && !m.myDone) {
        var b = document.getElementById('mt-reflex');
        if (b) {
          var go = nowS >= (m.signalAt || 0);
          if (b.classList.contains('go') !== go) b.classList.toggle('go', go);
          var lab = go ? '지금 탭!!' : '기다려…';
          if (b.textContent !== lab) b.textContent = lab;
        }
      }
    }
  }

  /* ---------------- fx · 피드 ---------------- */
  function actLabel(f) {
    if (!f) return null;
    switch (f.k) {
      case 'play_card': return (f.cardKind === 'counter' ? '🛡 ' : '') + f.name;
      case 'trap_fire': return '함정 발동 · ' + f.name;
      case 'trap_reveal': return '함정 공개 · ' + f.name;
      case 'draw': return '카드 ' + (f.n || 1) + '장 뽑기';
      case 'steal': return (f.n || 1) + '장 뺏기!';
      case 'discard': return (f.n || 1) + '장 버리기';
      case 'install': return '함정 설치';
      case 'declare': return '🧁 머핀 타임! 선언';
      case 'decl_broken': return '선언 무효!';
      case 'mini_start': return '⚡ 미니게임 시작!';
      case 'mini_result': return '미니게임 결과';
      case 'swap': return '손패 맞바꾸기!';
      case 'swap_trap': return '함정 맞바꾸기';
      case 'shuffle_hands': return '손패 뒤섞기';
      case 'peek': return '함정 몰래 엿보기';
      case 'give': return '카드 ' + (f.n || 1) + '장 떠넘기기';
      case 'negated': return '효과 취소됨';
      case 'reflect': return '반사!';
      case 'counter_steal': return '카드 채가기!';
      case 'trap_destroy': return '함정 파괴';
      case 'trap_collect': return '함정 회수';
      case 'trap_steal': return '함정 빼앗기';
      case 'explode': return '함정 폭발!';
      case 'skip': return '턴 건너뛰기';
      case 'reverse': return '방향 반전!';
      case 'win': return '🏆 승리!';
      default: return null;
    }
  }

  function fx(f) {
    if (!f) return;
    try {
      if (f.k === 'play_card') NB.sfx.play(f.cardKind === 'counter' ? 'place' : 'play');
      else if (f.k === 'trap_fire') NB.sfx.play('attack');
      else if (f.k === 'declare') NB.sfx.play('reveal');
      else if (f.k === 'decl_broken' || f.k === 'negated' || f.k === 'mini_foul') NB.sfx.play('wrong');
      else if (f.k === 'mini_start' || f.k === 'mini_result' || f.k === 'mini_go') NB.sfx.play('round');
      else if (f.k === 'draw') NB.sfx.play('draw');
      else if (f.k === 'steal' || f.k === 'counter_steal') NB.sfx.play('catch');
      else if (f.k === 'install') NB.sfx.play('place');
      else if (f.k === 'win') NB.sfx.play('win');
      else if (f.k === 'discard' || f.k === 'explode') NB.sfx.play('bust');
      else if (f.k === 'reflect') NB.sfx.play('reveal');
    } catch (e) {}
  }

  function overExtra(st, res) {
    if (!st || st.phase !== 'over') return null;
    var el = NB.el;
    var box = el('div', 'mt-over-extra');
    box.id = 'mt-over-extra';
    var ps = st.players || [];
    var me = (res && res.you && res.you.seat !== null && res.you.seat !== undefined) ? res.you.seat : st.mySeat;
    ps.forEach(function (p, i) {
      var row = el('div', 'mt-over-row' + (i === me ? ' me' : '') + (i === st.winner ? ' win' : ''));
      row.appendChild(el('span', '', (p.name || '') + (i === me ? ' (나)' : '')));
      row.appendChild(el('span', '', (i === st.winner ? '🧁 우승! ' : '') + (p.handCount !== undefined ? ('손패 ' + p.handCount + '장') : '')));
      box.appendChild(row);
    });
    return { node: box, secs: 3 };
  }

  GAMES.muffin_time = {
    init: function (ui) { ui._mtSel = null; ui._mtTargeting = false; ui._mtReplace = false; ui._mtReflexLock = false; ui._mtDetail = false; },
    render: render,
    live: live,
    fx: fx,
    actLabel: actLabel,
    overExtra: overExtra,
    _tapHand: tapHand,
    _tapDraw: tapDraw,
    _tapDeclare: tapDeclare,
    _tapCounter: tapCounter,
    _tapPass: tapPass,
    _installCard: installCard,
    _playCard: playCard,
    _miniSend: miniSend,
    _openHelp: openHelp,
    _muffinSvg: muffinSvg,
    _cardHtml: cardHtml,
    _validFor: validFor,
    _shortOf: shortOf,
    _usableNow: usableNow,
    _openCardDetail: openCardDetail,
  };
})();
