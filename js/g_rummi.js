/* 미니멀 테이블 — 루미큐브 (Rummikub) */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var CI = { R: 0, C: 1, A: 2, V: 3 };

  function isJoker(t) { return t.charAt(0) === 'J'; }
  function tileColor(t) { return t.charAt(0); }
  function tileNum(t) { return parseInt(t.slice(1, -1), 10); }

  function handCmp(a, b) {
    var ja = isJoker(a), jb = isJoker(b);
    if (ja || jb) { if (ja && jb) return a < b ? -1 : 1; return ja ? 1 : -1; }
    var ca = CI[tileColor(a)], cb = CI[tileColor(b)];
    if (ca !== cb) return ca - cb;
    var na = tileNum(a), nb = tileNum(b);
    if (na !== nb) return na - nb;
    return a < b ? -1 : 1;
  }
  function handCmpNum(a, b) {
    var ja = isJoker(a), jb = isJoker(b);
    if (ja || jb) { if (ja && jb) return a < b ? -1 : 1; return ja ? 1 : -1; }
    var na = tileNum(a), nb = tileNum(b);
    if (na !== nb) return na - nb;
    return CI[tileColor(a)] - CI[tileColor(b)];
  }

  /* mirror of the server's meld validation (서버 meld_info 와 같은 이유 메시지) */
  function meldInfo(tiles) {
    if (!tiles || tiles.length < 3) return { ok: false, err: '3장 이상 필요해요 (지금 ' + (tiles ? tiles.length : 0) + '장)' };
    var seen = {}, nat = [], jok = [];
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (seen[t]) return { ok: false, err: '같은 타일이 중복됐어요' };
      seen[t] = 1;
      if (isJoker(t)) jok.push(t); else nat.push(t);
    }
    if (!nat.length) return { ok: false, err: '조커만으로는 조합할 수 없어요' };
    if (tiles.length > 14) return { ok: false, err: '멜드가 너무 길어요 (최대 13장)' };
    var nums = {}, cols = {}, dupCol = false;
    for (var k = 0; k < nat.length; k++) {
      var tn = nat[k], c = tileColor(tn), n = tileNum(tn);
      if (CI[c] === undefined || !(n >= 1 && n <= 13)) return { ok: false, err: '알 수 없는 타일이에요' };
      nums[n] = 1;
      if (cols[c]) dupCol = true;
      cols[c] = 1;
    }
    var best = null;
    var numKeys = Object.keys(nums);
    var colKeys = Object.keys(cols);
    if (numKeys.length === 1 && !dupCol) {
      var total = tiles.length;
      if (total >= 3 && total <= 4 && jok.length <= 4 - nat.length) {
        var n0 = parseInt(numKeys[0], 10);
        var ordered = nat.slice().sort(function (a, b) { return CI[tileColor(a)] - CI[tileColor(b)]; });
        best = { ok: true, kind: 'group', pts: n0 * total, arr: ordered.concat(jok) };
      }
    }
    if (colKeys.length === 1) {
      var ns = nat.map(tileNum).sort(function (a, b) { return a - b; });
      var distinct = true;
      for (var i2 = 1; i2 < ns.length; i2++) if (ns[i2] === ns[i2 - 1]) distinct = false;
      if (distinct) {
        var gaps = 0, gapVals = 0;
        for (var i3 = 1; i3 < ns.length; i3++) {
          var g = ns[i3] - ns[i3 - 1] - 1;
          gaps += g;
          gapVals += ((ns[i3 - 1] + 1 + ns[i3] - 1) * g) / 2;
        }
        var extra = jok.length - gaps;
        var total2 = tiles.length;
        if (extra >= 0 && total2 <= 13 && total2 >= 3) {
          var mn = ns[0], mx = ns[ns.length - 1];
          var slackLow = mn - 1, slackHigh = 13 - mx;
          if (extra <= slackLow + slackHigh) {
            var highTake = Math.min(extra, slackHigh);
            var lowTake = extra - highTake;
            var arr = [], jl = jok.slice(), ji = 0;
            var v;
            for (v = mn - lowTake; v < mn; v++) arr.push(jl[ji++]);
            var nmap = {};
            for (var i4 = 0; i4 < nat.length; i4++) nmap[tileNum(nat[i4])] = nat[i4];
            for (v = mn; v <= mx; v++) { if (nmap[v]) arr.push(nmap[v]); else arr.push(jl[ji++]); }
            for (var k2 = 0; k2 < highTake; k2++) arr.push(jl[ji++]);
            var pts = gapVals;
            for (var i5 = 0; i5 < ns.length; i5++) pts += ns[i5];
            for (v = mn - lowTake; v < mn; v++) pts += v;
            for (v = mx + 1; v <= mx + highTake; v++) pts += v;
            if (!best || pts > best.pts) best = { ok: true, kind: 'run', pts: pts, arr: arr };
          }
        }
      }
    }
    if (!best) {
      /* 이유를 정확히 알려 준다 */
      if (numKeys.length === 1) {
        if (dupCol) return { ok: false, err: '세트는 같은 숫자·다른 색이어야 해요 (같은 색이 겹쳤어요)' };
        if (tiles.length > 4) return { ok: false, err: '세트는 최대 4장까지예요' };
        if (jok.length > 4 - nat.length) return { ok: false, err: '세트에는 조커를 섞어 최대 4장까지만 가능해요' };
      }
      if (colKeys.length === 1) {
        var ns2 = nat.map(tileNum).sort(function (a, b) { return a - b; });
        var dupN = false;
        for (var i6 = 1; i6 < ns2.length; i6++) if (ns2[i6] === ns2[i6 - 1]) dupN = true;
        if (dupN) return { ok: false, err: '런은 같은 색 연속 숫자여야 해요 (같은 숫자가 겹쳤어요)' };
        var gp = 0;
        for (var i7 = 1; i7 < ns2.length; i7++) gp += ns2[i7] - ns2[i7 - 1] - 1;
        if (gp > jok.length) return { ok: false, err: '연속 숫자가 끊겼어요 — 빈칸 ' + gp + '곳에 조커가 ' + (gp - jok.length) + '장 더 필요해요' };
        if (tiles.length > 13) return { ok: false, err: '런은 13장까지예요' };
        return { ok: false, err: '런은 1~13 안에서만 이어져요 (12-13-1 연결 불가)' };
      }
      return { ok: false, err: '세트(같은 숫자·다른 색) 또는 런(같은 색 연속 숫자)이어야 해요' };
    }
    return best;
  }

  function serverSig(view) {
    var t = (view.table || []).map(function (m) { return m.tiles.join(','); }).join(';');
    return (view.round || 1) + '|' + (view.hand || []).join(',') + '|' + t;
  }

  function draftTurnInfo(view, draft, infos) {
    var curKeys = (view.table || []).map(function (m) { return m.tiles.slice().sort().join(','); });
    var used = {};
    var pts = 0, newCount = 0;
    for (var j = 0; j < draft.table.length; j++) {
      var key = draft.table[j].slice().sort().join(',');
      var hit = -1;
      for (var c = 0; c < curKeys.length; c++) if (!used[c] && curKeys[c] === key) { hit = c; break; }
      if (hit >= 0) { used[hit] = true; continue; }
      if (infos[j] && infos[j].ok) { pts += infos[j].pts; newCount++; }
    }
    return { pts: pts, newCount: newCount };
  }

  function analyze(view, draft) {
    var res = { ok: false, cls: 'bad', msg: '', infos: [], dirty: false, added: 0, newPts: 0 };
    var infos = draft.table.map(function (m) { return meldInfo(m); });
    res.infos = infos;

    var curSet = {};
    (view.table || []).forEach(function (m) { m.tiles.forEach(function (t) { curSet[t] = 1; }); });
    var draftSet = {};
    draft.table.forEach(function (m) { m.forEach(function (t) { draftSet[t] = 1; }); });
    var added = Object.keys(draftSet).filter(function (t) { return !curSet[t]; });
    res.added = added.length;

    var srvTableSig = JSON.stringify((view.table || []).map(function (m) { return m.tiles.slice().sort().join(','); }));
    var draftTableSig = JSON.stringify(draft.table.map(function (m) { return m.slice().sort().join(','); }));
    var srvHandSig = JSON.stringify((view.hand || []).slice().sort());
    var draftHandSig = JSON.stringify(draft.hand.slice().sort());
    res.dirty = srvTableSig !== draftTableSig || srvHandSig !== draftHandSig;

    /* every tile that was on the table must still be on the table */
    var missing = Object.keys(curSet).filter(function (t) { return !draftSet[t]; });
    if (missing.length) {
      res.msg = '테이블 타일은 테이블에 남아 있어야 해요';
      return res;
    }
    for (var i = 0; i < infos.length; i++) {
      if (!infos[i].ok) {
        res.msg = '멜드 ' + (i + 1) + ': ' + infos[i].err;
        return res;
      }
    }
    /* new melds = draft melds whose tile-set isn't an untouched original meld */
    var curKeys = (view.table || []).map(function (m) { return m.tiles.slice().sort().join(','); });
    var consumed = {};
    var newPts = 0, newCount = 0;
    for (var j = 0; j < draft.table.length; j++) {
      var key = draft.table[j].slice().sort().join(',');
      var hit = -1;
      for (var c = 0; c < curKeys.length; c++) if (!consumed[c] && curKeys[c] === key) { hit = c; break; }
      if (hit >= 0) { consumed[hit] = true; }
      else { newPts += infos[j].pts; newCount += 1; }
    }
    res.newPts = newPts;
    if (!view.melded) {
      var allMatched = true;
      for (var c2 = 0; c2 < curKeys.length; c2++) if (!consumed[c2]) allMatched = false;
      if (!allMatched) {
        res.msg = '첫 등록 전에는 테이블 멜드를 바꿀 수 없어요 — 내 손 타일만으로 내려놓으세요';
        return res;
      }
      if (newCount === 0 || added.length === 0) {
        res.msg = '첫 등록은 손에서 3장 이상·합계 30점 이상이어야 해요 (현재 ' + newPts + '점)';
        return res;
      }
      if (newPts < 30) {
        res.msg = '첫 등록 30점까지 ' + (30 - newPts) + '점 부족 (현재 ' + newPts + '점) — 조금 더 붙여 보세요';
        return res;
      }
      res.ok = true; res.cls = 'good';
      res.msg = '첫 등록 ' + newPts + '점 완성! [확정]을 누르세요';
      return res;
    }
    if (added.length === 0) {
      res.msg = res.dirty ? '손에서 타일을 최소 1장은 내야 해요' : '손 타일을 탭해 고르고, 새 멜드 만들기 또는 멜드에 합치세요';
      return res;
    }
    res.ok = true; res.cls = 'good';
    res.msg = '테이블 유효 · 손에서 ' + added.length + '장 냄 ([확정] 누르기)';
    return res;
  }

  function tileClass(t) { return isJoker(t) ? 'cJ' : 'c' + tileColor(t); }

  GAMES.rummi = {
    init: function (ui) {
      ui.draft = null;
      ui.sel = [];
      ui.sig = '';
      ui.sortMode = 'color';
    },

    stripExtra: function (st, p) {
      return p.count + '장' + (p.melded ? ' ✓' : '');
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui;
      var me = ctx.me;
      var myTurn = view.turn === me && view.phase === 'playing';
      var sig = serverSig(view);

      if (!myTurn) {
        ui.draft = null;
        ui.sel = [];
        ui.sig = '';
      } else if (!ui.draft || ui.sig !== sig) {
        ui.draft = {
          table: (view.table || []).map(function (m) { return m.tiles.slice(); }),
          hand: (view.hand || []).slice(),
        };
        ui.sel = [];
        ui.sig = sig;
      }
      var draft = ui.draft;
      var dispTable = myTurn ? draft.table : (view.table || []).map(function (m) { return m.tiles.slice(); });
      var dispHand = myTurn ? draft.hand : (view.hand || []);
      var viewHand = dispHand.slice().sort(ui.sortMode === 'num' ? handCmpNum : handCmp);

      function inSel(t) { return ui.sel.indexOf(t) >= 0; }
      function toggle(t) {
        var i = ui.sel.indexOf(t);
        if (i >= 0) ui.sel.splice(i, 1); else ui.sel.push(t);
        ctx.sfx('tap');
        ctx.rerender();
      }
      function pullTiles(tiles) {
        var set = {};
        tiles.forEach(function (t) { set[t] = 1; });
        draft.hand = draft.hand.filter(function (t) { return !set[t]; });
        var nt = [];
        draft.table.forEach(function (m) {
          var k = m.filter(function (t) { return !set[t]; });
          if (k.length) nt.push(k);
        });
        draft.table = nt;
      }
      function newMeld() {
        if (!ui.sel.length) { ctx.toast('내려놓을 타일을 먼저 탭해 고르세요', 'bad'); return; }
        var tiles = ui.sel.slice();
        pullTiles(tiles);
        draft.table.push(tiles);
        ui.sel = [];
        ctx.sfx('tap');
        ctx.rerender();
      }
      function mergeInto(targetIdx) {
        if (!ui.sel.length) return;
        var tiles = ui.sel.slice();
        var selSet = {};
        tiles.forEach(function (t) { selSet[t] = 1; });
        var target = draft.table[targetIdx].slice();
        var adding = tiles.filter(function (t) { return target.indexOf(t) < 0; });
        draft.hand = draft.hand.filter(function (t) { return !selSet[t]; });
        var nt = [];
        draft.table.forEach(function (m, mi) {
          if (mi === targetIdx) return;
          var k = m.filter(function (t) { return !selSet[t]; });
          if (k.length) nt.push(k);
        });
        nt.push(target.concat(adding));
        draft.table = nt;
        ui.sel = [];
        ctx.sfx('place');
        ctx.rerender();
      }
      function resetDraft() {
        ui.draft = {
          table: (view.table || []).map(function (m) { return m.tiles.slice(); }),
          hand: (view.hand || []).slice(),
        };
        ui.sel = [];
        ctx.sfx('tap');
        ctx.rerender();
      }
      function toggleSort() {
        ui.sortMode = ui.sortMode === 'num' ? 'color' : 'num';
        ctx.sfx('tap');
        ctx.rerender();
      }

      var an = myTurn ? analyze(view, draft) : null;
      var infos = myTurn ? an.infos : dispTable.map(function (m) { return meldInfo(m); });
      var turnInfo = myTurn ? draftTurnInfo(view, draft, infos) : null;

      /* 방금 테이블에 새로 내려진 타일 (NEW 강조용) */
      var freshSet = {};
      (view.table || []).forEach(function (m) {
        (m.fresh || []).forEach(function (t) { freshSet[t] = 1; });
      });
      var freshSeat = -1;
      if (view.lastCommit && view.lastCommit.seat !== undefined && view.lastCommit.seat !== null) freshSeat = view.lastCommit.seat;

      function commit() {
        if (!myTurn || !an) return;
        if (!an.ok) { ctx.toast(an.msg, 'bad'); ctx.sfx('wrong'); return; }
        ctx.send({ type: 'commit', table: draft.table.map(function (m) { return m.slice(); }) });
      }
      function draw() {
        if (!myTurn) return;
        if (an && an.dirty) {
          ctx.modal(function (card, close) {
            NB.modalHead(card, '타일 뽑기', close);
            var body = el('div', 'modal-body');
            body.appendChild(el('p', '', '테이블에 올려 둔 변경사항을 버리고 카드를 1장 뽑을까요?'));
            card.appendChild(body);
            var acts = el('div', 'modal-actions');
            var cancel = el('button', 'btn ghost', '계속 편집');
            cancel.type = 'button';
            cancel.onclick = close;
            var ok = el('button', 'btn primary', '뽑기');
            ok.type = 'button';
            ok.onclick = function () { ok.disabled = true; close(); ctx.send({ type: 'draw' }); };
            acts.appendChild(cancel);
            acts.appendChild(ok);
            card.appendChild(acts);
          });
        } else {
          ctx.send({ type: 'draw' });
        }
      }

      /* --- render --- */
      var wrap = el('div', 'rm-wrap');
      board.appendChild(wrap);

      function statChip(label, num, unit) {
        var c = el('span', 'rm-chip');
        c.appendChild(document.createTextNode(label + ' '));
        c.appendChild(el('b', '', String(num)));
        c.appendChild(document.createTextNode(unit));
        return c;
      }
      var topline = el('div', 'rm-topline');
      topline.appendChild(statChip('남은 더미', view.poolCount || 0, '장'));
      topline.appendChild(statChip('내 손', dispHand.length, '장'));
      topline.appendChild(statChip('테이블', dispTable.length, '멜드'));
      wrap.appendChild(topline);

      var others = el('div', 'rm-others');
      (view.players || []).forEach(function (p, i) {
        if (i === me) return;
        var chip = el('span', 'rm-other' + (p.isTurn ? ' turn' : ''));
        var av = el('span', 'pavatar', (p.name || '?').slice(0, 1));
        av.style.cssText = 'width:20px;height:20px;font-size:11px;background:' + NB.PLAYER_GRADS[i % 4] + ';';
        chip.appendChild(av);
        chip.appendChild(document.createTextNode(p.name + (p.bot ? ' AI ' : ' ')));
        chip.appendChild(el('b', '', String(p.count)));
        chip.appendChild(document.createTextNode('장'));
        if (p.melded) chip.appendChild(el('span', 'melded', '등록 ✓'));
        others.appendChild(chip);
      });
      if (others.childNodes.length) wrap.appendChild(others);

      var tableEl = el('div', 'rm-table');
      tableEl.setAttribute('data-skey', 'table');
      if (!dispTable.length) {
        tableEl.appendChild(el('div', 'rm-empty-table', '테이블이 비어 있어요 — 첫 멜드를 만들어 보세요!'));
      }
      dispTable.forEach(function (m, mi) {
        var info = infos[mi];
        var arr = info.ok ? info.arr : m.slice();
        var tray = el('div', 'rm-meld' + (info.ok ? ' valid' : ' invalid') + (myTurn && ui.sel.length ? ' can-drop' : ''));
        arr.forEach(function (t) {
          var isFresh = !!freshSet[t];
          var b = el('button', 'rm-tile ' + tileClass(t) + (myTurn && inSel(t) ? ' sel' : '') + (isFresh ? ' rm-new' + (freshSeat === me ? ' mine' : ' theirs') : ''));
          b.type = 'button';
          if (isJoker(t)) {
            b.appendChild(el('span', 'rj-star', '★'));
            b.appendChild(el('span', 'rj-lbl', 'JOKER'));
          } else {
            b.textContent = String(tileNum(t));
          }
          if (isFresh) {
            b.appendChild(el('span', 'rm-new-badge', freshSeat === me ? 'NEW' : 'NEW'));
          }
          b.onclick = function (ev) {
            ev.stopPropagation();
            if (!myTurn) return;
            toggle(t);
          };
          tray.appendChild(b);
        });
        if (myTurn && ui.sel.length) {
          var addBtn = el('button', 'rm-tile cJ rm-add', '＋');
          addBtn.type = 'button';
          addBtn.setAttribute('aria-label', '선택한 타일을 이 멜드에 합치기');
          addBtn.onclick = function (ev) { ev.stopPropagation(); mergeInto(mi); };
          tray.appendChild(addBtn);
        }
        tray.onclick = function () { if (myTurn) mergeInto(mi); };
        var cell = el('div', 'rm-meld-cell');
        var kindTxt = info.ok ? (info.kind === 'group' ? '세트' : '런') + ' · ' + info.pts + '점' : '✗ ' + info.err;
        cell.appendChild(el('span', 'rm-meld-tag' + (info.ok ? '' : ' bad'), kindTxt));
        cell.appendChild(tray);
        tableEl.appendChild(cell);
      });
      wrap.appendChild(tableEl);

      var handZone = el('div', 'rm-hand-zone');
      var hh = el('div', 'rm-hand-head');
      hh.appendChild(el('span', '', '내 손 ' + dispHand.length + '장' + (myTurn ? ' · 탭해서 선택' : '')));
      hh.appendChild(el('span', '', view.melded ? '등록 완료 ✓' : '첫 멜드 30점 필요'));
      handZone.appendChild(hh);

      /* 30-point registration gauge / this turn's score */
      if (myTurn) {
        if (!view.melded) {
          var need = 30;
          var gauge = el('div', 'rm-gauge' + (an && an.ok ? ' done' : ''));
          var gh = el('div', 'rm-gauge-head');
          gh.appendChild(el('span', '', '첫 멜드 등록 점수'));
          gh.appendChild(el('b', '', (turnInfo ? turnInfo.pts : 0) + ' / ' + need + '점'));
          gauge.appendChild(gh);
          var bar = el('div', 'rm-gauge-bar');
          var fillBar = el('i', '');
          fillBar.style.width = NB.clamp(Math.round((turnInfo ? turnInfo.pts : 0) / need * 100), 0, 100) + '%';
          bar.appendChild(fillBar);
          gauge.appendChild(bar);
          handZone.appendChild(gauge);
        } else {
          var ts = el('div', 'rm-turnscore');
          ts.appendChild(document.createTextNode('이번 턴 새 점수 '));
          ts.appendChild(el('b', '', '+' + (turnInfo ? turnInfo.pts : 0) + '점'));
          ts.appendChild(document.createTextNode(' · 낸 타일 '));
          ts.appendChild(el('b', '', (an ? an.added : 0) + '장'));
          ts.appendChild(document.createTextNode(' · 정렬 ' + (ui.sortMode === 'num' ? '숫자별' : '색상별')));
          handZone.appendChild(ts);
        }
      }

      var handEl = el('div', 'rm-hand');
      handEl.setAttribute('data-skey', 'hand');
      viewHand.forEach(function (t) {
        var b = el('button', 'rm-tile mine ' + tileClass(t) + (myTurn && inSel(t) ? ' sel' : ''));
        b.type = 'button';
        if (isJoker(t)) {
          b.appendChild(el('span', 'rj-star', '★'));
          b.appendChild(el('span', 'rj-lbl', 'JOKER'));
        } else {
          b.textContent = String(tileNum(t));
        }
        b.onclick = null;
        NB.press(b, function () {
          if (!myTurn) return;
          toggle(t);
        });
        handEl.appendChild(b);
      });
      handZone.appendChild(handEl);
      wrap.appendChild(handZone);
      board.appendChild(wrap);

      /* controls */
      var stat = el('div', 'rm-status' + (myTurn && an ? ' ' + an.cls : ''));
      if (myTurn && an) stat.textContent = an.msg;
      else {
        var tp = view.turn !== null && view.turn !== undefined ? view.players[view.turn] : null;
        stat.textContent = view.phase === 'playing' ? ((tp ? tp.name : '') + ' 차례를 기다리는 중…') : '';
      }
      controls.appendChild(stat);

      var btns = el('div', 'rm-btns');
      var bNew = el('button', 'btn ghost', '새 멜드');
      bNew.type = 'button';
      bNew.disabled = !myTurn || !ui.sel.length;
      NB.press(bNew, newMeld);
      var bReset = el('button', 'btn ghost', '초기화');
      bReset.type = 'button';
      bReset.disabled = !myTurn || !an || !an.dirty;
      NB.press(bReset, resetDraft);
      var bSort = el('button', 'btn ghost', '정렬 · ' + (ui.sortMode === 'num' ? '숫자별' : '색상별'));
      bSort.type = 'button';
      NB.press(bSort, toggleSort);
      var bDraw = el('button', 'btn ghost', '뽑기');
      bDraw.type = 'button';
      bDraw.disabled = !myTurn;
      NB.press(bDraw, draw);
      var bOk = el('button', 'btn ' + (myTurn && an && an.ok ? 'primary' : 'ghost'), '확정');
      bOk.type = 'button';
      bOk.disabled = !myTurn;
      NB.press(bOk, commit);
      [bNew, bSort, bDraw, bReset, bOk].forEach(function (b) { btns.appendChild(b); });
      controls.appendChild(btns);
    },
  };
})();
