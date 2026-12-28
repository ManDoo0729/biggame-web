/* 빅게임 — 루미큐브 (Rummikub) · v1.9.9
   - 확정 시안 downloads/rk-draft-1-oak.png: 따뜻한 오크 원목 테이블 + 입체 크림 세라믹 타일(빨·파·주·검 1~13 + 귀여운 조커 SVG)
     + 하단 허니 오크 원목 타일 받침대 + 상단 상대 남은 타일 수 알약 배지 + 타이머
   - 하단 버튼: [777] 같은 숫자 정렬 · [789] 연속 숫자 정렬 · [되돌리기] · [턴 완료] / [타일 뽑기]
   - 규칙: 30점 최초 등록 필수 · 방 설정 '조커 첫 등록 점수' 대체 숫자 인정(기본) / 0점(미인정)
   - 조작: 탭 선택 · 드래그 배치(포인터) · 무효 시 작은 빨간 반투명 말풍선 · 긴 문장 0개 */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var CI = { R: 0, C: 1, A: 2, V: 3 };

  function isJoker(t) { return t.charAt(0) === 'J'; }
  function tileColor(t) { return t.charAt(0); }
  function tileNum(t) { return parseInt(t.slice(1, -1), 10); }

  /* 777 — 같은 숫자 정렬(숫자 → 색) */
  function handCmpNum(a, b) {
    var ja = isJoker(a), jb = isJoker(b);
    if (ja || jb) { if (ja && jb) return a < b ? -1 : 1; return ja ? 1 : -1; }
    var na = tileNum(a), nb = tileNum(b);
    if (na !== nb) return na - nb;
    return CI[tileColor(a)] - CI[tileColor(b)];
  }
  /* 789 — 연속 숫자 정렬(색 → 숫자) */
  function handCmp(a, b) {
    var ja = isJoker(a), jb = isJoker(b);
    if (ja || jb) { if (ja && jb) return a < b ? -1 : 1; return ja ? 1 : -1; }
    var ca = CI[tileColor(a)], cb = CI[tileColor(b)];
    if (ca !== cb) return ca - cb;
    var na = tileNum(a), nb = tileNum(b);
    if (na !== nb) return na - nb;
    return a < b ? -1 : 1;
  }

  /* 귀여운 조커 SVG — 웃는 노란 얼굴 (빨간 테두리) */
  function jokerSvg() {
    return '<svg class="rk-joker-svg" viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
      '<circle cx="20" cy="20" r="16" fill="#F8D45A" stroke="#D8443C" stroke-width="2.4"/>' +
      '<circle cx="14.2" cy="17" r="2.1" fill="#3A2A1E"/>' +
      '<circle cx="25.8" cy="17" r="2.1" fill="#3A2A1E"/>' +
      '<circle cx="10.8" cy="22" r="2.3" fill="#F29B8E" opacity=".85"/>' +
      '<circle cx="29.2" cy="22" r="2.3" fill="#F29B8E" opacity=".85"/>' +
      '<path d="M13 24.5 Q20 31 27 24.5" fill="none" stroke="#D8443C" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* mirror of the server's meld validation (서버 meld_info 와 같은 이유 + 조커 점수) */
  function meldInfo(tiles) {
    if (!tiles || tiles.length < 3) return { ok: false, code: 'need3', err: '3장 필요' };
    var seen = {}, nat = [], jok = [];
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (seen[t]) return { ok: false, code: 'dup', err: '중복 타일' };
      seen[t] = 1;
      if (isJoker(t)) jok.push(t); else nat.push(t);
    }
    if (!nat.length) return { ok: false, code: 'jokonly', err: '조커만 불가' };
    if (tiles.length > 14) return { ok: false, code: 'long', err: '너무 길어요' };
    var nums = {}, cols = {}, dupCol = false;
    for (var k = 0; k < nat.length; k++) {
      var tn = nat[k], c = tileColor(tn), n = tileNum(tn);
      if (CI[c] === undefined || !(n >= 1 && n <= 13)) return { ok: false, code: 'bad', err: '알 수 없는 타일' };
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
        best = { ok: true, kind: 'group', pts: n0 * total, jokerPts: n0 * jok.length, arr: ordered.concat(jok) };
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
            var jokerPts = gapVals;
            for (v = mn - lowTake; v < mn; v++) jokerPts += v;
            for (v = mx + 1; v <= mx + highTake; v++) jokerPts += v;
            var pts = jokerPts;
            for (var i5 = 0; i5 < ns.length; i5++) pts += ns[i5];
            if (!best || pts > best.pts) best = { ok: true, kind: 'run', pts: pts, jokerPts: jokerPts, arr: arr };
          }
        }
      }
    }
    if (!best) {
      if (numKeys.length === 1) {
        if (dupCol) return { ok: false, code: 'setcolor', err: '같은 색 겹침' };
        if (tiles.length > 4) return { ok: false, code: 'set4', err: '세트 4장까지' };
        if (jok.length > 4 - nat.length) return { ok: false, code: 'setjok', err: '조커 초과' };
      }
      if (colKeys.length === 1) {
        var ns2 = nat.map(tileNum).sort(function (a, b) { return a - b; });
        var dupN = false;
        for (var i6 = 1; i6 < ns2.length; i6++) if (ns2[i6] === ns2[i6 - 1]) dupN = true;
        if (dupN) return { ok: false, code: 'rundup', err: '숫자 겹침' };
        var gp = 0;
        for (var i7 = 1; i7 < ns2.length; i7++) gp += ns2[i7] - ns2[i7 - 1] - 1;
        if (gp > jok.length) return { ok: false, code: 'gap', err: '빈칸 부족' };
        if (tiles.length > 13) return { ok: false, code: 'run13', err: '13장까지' };
        return { ok: false, code: 'range', err: '1~13만' };
      }
      return { ok: false, code: 'shape', err: '조합 아님' };
    }
    return best;
  }

  function serverSig(view) {
    var t = (view.table || []).map(function (m) { return m.tiles.join(','); }).join(';');
    return (view.round || 1) + '|' + (view.hand || []).join(',') + '|' + t;
  }

  /* 첫 등록 점수(조커 설정 반영) */
  function meldPoints(view, info) {
    if (!info || !info.ok) return 0;
    var pts = info.pts;
    if (view.jokerFirst === 'zero') pts -= (info.jokerPts || 0);
    return Math.max(0, pts);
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
      if (infos[j] && infos[j].ok) { pts += meldPoints(view, infos[j]); newCount++; }
    }
    return { pts: pts, newCount: newCount };
  }

  function analyze(view, draft) {
    var need = Math.max(0, parseInt(view.need || 0, 10) || 0);
    var res = { ok: false, cls: 'bad', code: '', msg: '', infos: [], dirty: false, added: 0, newPts: 0 };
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
    if (missing.length) { res.code = 'keep'; res.msg = '테이블 타일 유지'; return res; }
    for (var i = 0; i < infos.length; i++) {
      if (!infos[i].ok) {
        res.code = infos[i].code;
        res.msg = infos[i].err;
        res.badIdx = i;
        return res;
      }
    }
    var curKeys = (view.table || []).map(function (m) { return m.tiles.slice().sort().join(','); });
    var consumed = {};
    var newPts = 0, newCount = 0;
    for (var j = 0; j < draft.table.length; j++) {
      var key = draft.table[j].slice().sort().join(',');
      var hit = -1;
      for (var c = 0; c < curKeys.length; c++) if (!consumed[c] && curKeys[c] === key) { hit = c; break; }
      if (hit >= 0) { consumed[hit] = true; }
      else { newPts += meldPoints(view, infos[j]); newCount += 1; }
    }
    res.newPts = newPts;
    if (!view.melded) {
      var allMatched = true;
      for (var c2 = 0; c2 < curKeys.length; c2++) if (!consumed[c2]) allMatched = false;
      if (!allMatched) { res.code = 'firstonly'; res.msg = '첫 등록은 내 손으로만'; return res; }
      if (newCount === 0 || added.length === 0) {
        res.code = 'firstneed';
        res.msg = need > 0 ? ('첫 등록 ' + newPts + '/' + need) : '첫 등록 필요';
        return res;
      }
      if (newPts < need) {
        res.code = 'short';
        res.msg = (need - newPts) + '점 부족';
        return res;
      }
      res.ok = true; res.cls = 'good';
      res.msg = '첫 등록 ' + newPts + '점';
      return res;
    }
    if (added.length === 0) {
      res.code = res.dirty ? 'needone' : 'pick';
      res.msg = res.dirty ? '1장 이상 내기' : '타일을 고르세요';
      return res;
    }
    res.ok = true; res.cls = 'good';
    res.msg = '+' + newCount + ' 멜드 · ' + added.length + '장';
    return res;
  }

  function tileClass(t) { return isJoker(t) ? 'cJ' : 'c' + tileColor(t); }

  function tileButton(el, t, cls) {
    var b = el('button', 'rk-tile rm-tile ' + tileClass(t) + (cls ? ' ' + cls : ''));
    b.type = 'button';
    if (isJoker(t)) {
      b.innerHTML = jokerSvg();
      var jl = el('span', 'rk-joker-lbl', 'JOKER');
      b.appendChild(jl);
    } else {
      b.appendChild(el('span', 'rk-num', String(tileNum(t))));
    }
    b.setAttribute('data-tile', t);
    return b;
  }

  GAMES.rummi = {
    init: function (ui) {
      ui.draft = null;
      ui.sel = [];
      ui.sig = '';
      ui.sortMode = 'num';     /* v1.9.9 — 기본은 [777] 같은 숫자 정렬 */
      ui._bubble = null;
    },

    stripExtra: function (st, p) {
      return p.count + '장' + (p.melded ? ' ✓' : '');
    },

    /* 타이머 알약(mm:ss) — room.js tickTimer 가 120ms 마다 호출 */
    live: function (st, room) {
      var t = document.getElementById ? document.getElementById('rk-timer') : null;
      if (!t) return;
      if (st.phase !== 'playing' || !st.deadline) { t.textContent = '⏳ –'; return; }
      var remain = Math.max(0, st.deadline - NB.estServerNow());
      var m = Math.floor(remain / 60), s = Math.floor(remain % 60);
      t.textContent = '⏳ ' + m + ':' + (s < 10 ? '0' + s : s);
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
      var need = Math.max(0, parseInt(view.need || 0, 10) || 0);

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
      var viewHand = dispHand.slice().sort(ui.sortMode === 'color' ? handCmp : handCmpNum);

      function bubble(text, kind) {
        ui._bubble = { text: text, kind: kind || 'bad', at: Date.now() };
      }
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
      function newMeldFrom(tiles) {
        if (!tiles.length) return;
        pullTiles(tiles);
        draft.table.push(tiles.slice());
        ui.sel = [];
      }
      function newMeld() {
        if (!ui.sel.length) { bubble('타일을 고르세요', 'warn'); ctx.rerender(); return; }
        var tiles = ui.sel.slice();
        newMeldFrom(tiles);
        try { ctx.sfx('place'); } catch (e0) {}
        ctx.rerender();
      }
      function mergeInto(targetIdx, onlyTiles) {
        var tiles = onlyTiles && onlyTiles.length ? onlyTiles.slice() : ui.sel.slice();
        if (!tiles.length) return;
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
        try { ctx.sfx('place'); } catch (e1) {}
        ctx.rerender();
      }
      function resetDraft() {
        ui.draft = {
          table: (view.table || []).map(function (m) { return m.tiles.slice(); }),
          hand: (view.hand || []).slice(),
        };
        ui.sel = [];
        ui._bubble = null;
        try { ctx.sfx('tap'); } catch (e2) {}
        ctx.rerender();
      }
      function setSort(mode) {
        if (ui.sortMode === mode) return;
        ui.sortMode = mode;
        try { ctx.sfx('tap'); } catch (e3) {}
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
        if (!an.ok) { bubble(an.msg || '조합 아님', 'bad'); try { ctx.sfx('wrong'); } catch (e4) {} ctx.rerender(); return; }
        ctx.send({ type: 'commit', table: draft.table.map(function (m) { return m.slice(); }) });
      }
      function draw() {
        if (!myTurn) return;
        if (an && an.dirty) { bubble('변경 버리고 뽑기', 'warn'); ctx.rerender(); ctx.send({ type: 'draw' }); return; }
        ctx.send({ type: 'draw' });
      }

      /* --- 최상위: 원목 테이블 판 --- */
      var wrap = el('div', 'rk-wrap ru-wrap');
      board.appendChild(wrap);

      /* 상단: 상대 알약 배지 + 타이머 */
      var others = el('div', 'rm-others rk-others');
      (view.players || []).forEach(function (p, i) {
        if (i === me) return;
        var chip = el('span', 'rm-other rk-opp' + (p.isTurn ? ' turn' : '') + (p.melded ? ' melded' : ''));
        var av = el('span', 'rk-av', (p.name || '?').slice(0, 1));
        av.style.background = NB.PLAYER_GRADS[i % 4];
        chip.appendChild(av);
        chip.appendChild(el('span', 'rk-oname', p.name + (p.bot ? ' AI' : '')));
        var cnt = el('b', 'rk-ocnt', '(' + p.count + ')');
        chip.appendChild(cnt);
        if (p.melded) chip.appendChild(el('i', 'rk-ocheck', '✓'));
        /* v2.0.0 — 게임 종료(phase == 'over') 시 모든 플레이어 남은 타일 공개 */
        if (view.phase === 'over' && p.hand && typeof p.hand.length === 'number') {
          var rev = el('span', 'rm-oreveal');
          p.hand.forEach(function (t) {
            rev.appendChild(el('i', 'rk-otile ' + tileClass(t), isJoker(t) ? '★' : String(tileNum(t))));
          });
          chip.appendChild(rev);
        }
        others.appendChild(chip);
      });
      wrap.appendChild(others);

      var topBar = el('div', 'rk-topbar');
      var tPill = el('span', 'rk-chip rk-timer');
      tPill.id = 'rk-timer';
      var remain0 = (view.phase === 'playing' && view.deadline) ? Math.max(0, view.deadline - NB.estServerNow()) : 0;
      tPill.textContent = '⏳ ' + Math.floor(remain0 / 60) + ':' + (Math.floor(remain0 % 60) < 10 ? '0' : '') + Math.floor(remain0 % 60);
      topBar.appendChild(tPill);
      var poolPill = el('span', 'rk-chip', '더미 ' + (view.poolCount || 0));
      topBar.appendChild(poolPill);
      if (!view.melded) {
        var regPill = el('span', 'rk-chip rk-reg' + (turnInfo && need > 0 && turnInfo.pts >= need ? ' done' : ''), '첫 등록 ' + (turnInfo ? turnInfo.pts : 0) + '/' + need);
        regPill.id = 'rk-reg';
        topBar.appendChild(regPill);
      }
      if (view.jokerFirst === 'zero') {
        var jfPill = el('span', 'rk-chip rk-jf', '조커 0점');
        topBar.appendChild(jfPill);
      }
      wrap.appendChild(topBar);

      /* 테이블 (멜드들) */
      var tableEl = el('div', 'rm-table rk-table');
      tableEl.setAttribute('data-skey', 'table');
      if (!dispTable.length) {
        tableEl.appendChild(el('div', 'rm-empty-table rk-empty', '첫 멜드를 내려놓으세요'));
      }
      dispTable.forEach(function (m, mi) {
        var info = infos[mi];
        var arr = info.ok ? info.arr : m.slice();
        var tray = el('div', 'rm-meld rk-meld' + (info.ok ? ' valid' : ' invalid') + (myTurn && ui.sel.length ? ' can-drop' : ''));
        tray.setAttribute('data-meld', String(mi));
        arr.forEach(function (t) {
          var isFresh = !!freshSet[t];
          var b = tileButton(el, t, (myTurn && inSel(t) ? 'sel' : '') + (isFresh ? ' rm-new' + (freshSeat === me ? ' mine' : ' theirs') : ''));
          b.onclick = function (ev) {
            ev.stopPropagation();
            if (!myTurn) return;
            toggle(t);
          };
          tray.appendChild(b);
        });
        if (myTurn && ui.sel.length) {
          var addBtn = el('button', 'rk-tile rk-add', '＋');
          addBtn.type = 'button';
          addBtn.setAttribute('aria-label', '선택한 타일을 이 멜드에 합치기');
          addBtn.onclick = function (ev) { ev.stopPropagation(); mergeInto(mi); };
          tray.appendChild(addBtn);
        }
        tray.onclick = function () { if (myTurn && ui.sel.length) mergeInto(mi); };
        tray.setAttribute('data-mi', String(mi));
        var cell = el('div', 'rm-meld-cell rk-meld-cell');
        var kindTxt = info.ok
          ? ((info.kind === 'group' ? '세트' : '런') + ' ' + (view.melded || true ? meldPoints(view, info) || info.pts : info.pts))
          : '✗ ' + (info.err || '');
        cell.appendChild(el('span', 'rm-meld-tag rk-meld-tag' + (info.ok ? '' : ' bad'), kindTxt));
        cell.appendChild(tray);
        tableEl.appendChild(cell);
      });
      wrap.appendChild(tableEl);

      /* 무효 말풍선 (작은 빨간 반투명) */
      var showBub = null;
      if (myTurn && ui._bubble && (Date.now() - ui._bubble.at) < 2200) showBub = ui._bubble;
      else if (myTurn && an && an.dirty && !an.ok) showBub = { text: an.msg || '조합 아님', kind: 'bad' };
      var bubEl = el('div', 'rk-bubble ' + (showBub ? (showBub.kind === 'warn' ? 'warn on' : 'bad on') : 'off'), showBub ? showBub.text : '');
      bubEl.id = 'rk-bubble';
      tableEl.appendChild(bubEl);

      /* 하단: 허니 오크 원목 타일 받침대 */
      var rackZone = el('div', 'rm-hand-zone rk-rack');
      var rackWood = el('div', 'rk-rack-wood');
      var handEl = el('div', 'rm-hand rk-hand');
      handEl.setAttribute('data-skey', 'hand');
      viewHand.forEach(function (t, hi) {
        var b = tileButton(el, t, 'mine' + (myTurn && inSel(t) ? ' sel' : ''));
        b.onclick = null;
        NB.press(b, function () {
          if (!myTurn) return;
          toggle(t);
        });
        /* 드래그 배치: 내 타일을 멜드 위로 끌어다 놓으면 합치기 / 빈 테이블 위면 새 멜드 */
        if (b.addEventListener) {
          b.addEventListener('pointerdown', function (ev) { startDrag(ev, t, b); });
        }
        handEl.appendChild(b);
      });
      rackWood.appendChild(handEl);
      rackZone.appendChild(rackWood);
      if (myTurn) {
        rackZone.appendChild(el('div', 'rk-handhint', ui.sortMode === 'color' ? '789 연속 정렬' : '777 숫자 정렬'));
      }
      wrap.appendChild(rackZone);
      board.appendChild(wrap);

      /* ---- 드래그 배치 (포인터) ---- */
      function startDrag(ev, t, node) {
        if (!myTurn) return;
        if (!ev || ev.isPrimary === false) return;
        ui._dragTile = t;
        ui._dragNode = node;
        ui._dragStart = { x: ev.clientX, y: ev.clientY, moved: false };
        if (window.__rkDragBound) return;
        window.__rkDragBound = true;
        window.addEventListener('pointermove', function (e2) {
          var u = NB.ui;
          if (!u || !u._dragTile) return;
          var dx = e2.clientX - u._dragStart.x, dy = e2.clientY - u._dragStart.y;
          if (!u._dragStart.moved && Math.hypot(dx, dy) < 8) return;
          u._dragStart.moved = true;
          var g = document.getElementById ? document.getElementById('rk-ghost') : null;
          if (!g) {
            g = NB.el('div', 'rk-ghost');
            g.id = 'rk-ghost';
            document.body.appendChild(g);
            if (u._dragNode && u._dragNode.classList) u._dragNode.classList.add('dragging');
          }
          g.textContent = isJoker(u._dragTile) ? '★' : String(tileNum(u._dragTile));
          g.className = 'rk-ghost ' + tileClass(u._dragTile);
          g.style.left = (e2.clientX - 20) + 'px';
          g.style.top = (e2.clientY - 26) + 'px';
          if (e2.preventDefault) e2.preventDefault();
        }, { passive: false });
        window.addEventListener('pointerup', function (e3) {
          var u = NB.ui;
          if (!u || !u._dragTile) return;
          var tile = u._dragTile;
          var moved = u._dragStart && u._dragStart.moved;
          var g = document.getElementById ? document.getElementById('rk-ghost') : null;
          if (g && g.parentNode) g.parentNode.removeChild(g);
          if (u._dragNode && u._dragNode.classList) u._dragNode.classList.remove('dragging');
          u._dragTile = null;
          if (!moved) return;   /* 탭은 NB.press 가 처리 */
          var target = document.elementFromPoint ? document.elementFromPoint(e3.clientX, e3.clientY) : null;
          var trayNode = target && target.closest ? target.closest('.rk-meld') : null;
          if (trayNode) {
            var mi = parseInt(trayNode.getAttribute('data-meld'), 10);
            if (!isNaN(mi) && u.draft) { mergeInto(mi, [tile]); return; }
          }
          var tableNode = target && target.closest ? target.closest('.rk-table') : null;
          if (tableNode && u.draft) { newMeldFrom([tile]); u.sel = []; NB.ui && NB.ui._ctxRerender && NB.ui._ctxRerender(); }
        }, { passive: true });
      }
      ui._ctxRerender = ctx.rerender;

      /* ---- 컨트롤 버튼 ---- */
      var statRow = el('div', 'rk-ctrl-row');
      function btn(text, cls, disabled, fn, aria) {
        var b = el('button', 'rk-btn ' + cls + (disabled ? ' off' : ''), text);
        b.type = 'button';
        if (aria) b.setAttribute('aria-label', aria);
        b.disabled = !!disabled;
        if (!disabled) NB.press(b, fn);
        return b;
      }
      var b777 = btn('777', 'rk-sort rk-777' + (ui.sortMode === 'num' ? ' on' : ''), !myTurn, function () { setSort('num'); }, '같은 숫자 정렬');
      var b789 = btn('789', 'rk-sort rk-789' + (ui.sortMode === 'color' ? ' on' : ''), !myTurn, function () { setSort('color'); }, '연속 숫자 정렬');
      var bReset = btn('되돌리기', 'rk-reset', !myTurn || !an || !an.dirty, resetDraft);
      statRow.appendChild(b777);
      statRow.appendChild(b789);
      statRow.appendChild(bReset);
      controls.appendChild(statRow);

      var actRow = el('div', 'rk-ctrl-row rk-ctrl-main');
      var bDraw = btn('타일 뽑기', 'rk-draw', !myTurn, draw);
      var bOk = btn(myTurn && an && an.ok ? '턴 완료' : '턴 완료', 'rk-done ' + (myTurn && an && an.ok ? 'primary' : 'off'), !myTurn || !an || !an.ok, commit);
      actRow.appendChild(bDraw);
      actRow.appendChild(bOk);
      controls.appendChild(actRow);

      if (!myTurn && view.phase === 'playing') {
        var tp = view.turn !== null && view.turn !== undefined ? view.players[view.turn] : null;
        controls.appendChild(el('div', 'rk-waitpill', (tp ? tp.name : '') + ' 차례…'));
      }
    },
  };
})();
