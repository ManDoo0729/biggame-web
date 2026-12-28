/* 미니멀 테이블 — 업데이트 공지 게시판 (ui_notice.js)
   담당: 새 버전 1회 자동 팝업 · mt_seen_ver 저장 · 📢 다시 보기 · 점 배지.
   공지 내용/버전은 js/text_ko.js(CHANGELOG · APP_VERSION)만 고치면 됩니다. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var CHANGELOG = NB.CHANGELOG;
  var T = NB.TEXT;
  var readLocal = NB.readLocal, writeLocal = NB.writeLocal;

  function seenVersion() { return readLocal('mt_seen_ver'); }
  function noticeUnseen() { return seenVersion() !== NB.latestVersion(); }
  function syncNoticeDot() {
    var dot = $('notice-dot');
    if (dot) dot.style.display = noticeUnseen() ? '' : 'none';
  }
  NB.syncNoticeDot = syncNoticeDot;

  function openNotice(auto) {
    NB.openModal(function (card, close) {
      card.classList.add('notice-card');
      var head = el('div', 'notice-head');
      var ht = el('div', 'notice-head-text');
      ht.appendChild(el('div', 'notice-title', T.notice.title));
      ht.appendChild(el('div', 'notice-sub', T.notice.sub));
      head.appendChild(ht);
      var x = el('button', 'modal-close', '✕');
      x.type = 'button';
      x.onclick = close;
      head.appendChild(x);
      card.appendChild(head);

      var body = el('div', 'modal-body notice-body');
      function noticeSection(ver, vi) {
        var sec = el('section', 'notice-ver' + (vi === 0 ? ' latest' : ' old'));
        var top = el('div', 'notice-ver-head');
        top.appendChild(el('span', 'notice-ver-chip', 'v' + ver.version));
        top.appendChild(el('span', 'notice-ver-title', ver.title || ''));
        top.appendChild(el('span', 'notice-ver-date', ver.date || ''));
        sec.appendChild(top);
        var ul = el('ul', 'notice-list');
        (ver.items || []).forEach(function (it) { ul.appendChild(el('li', '', it)); });
        sec.appendChild(ul);
        return sec;
      }
      /* v1.9.1 — 한 화면에 핵심만: 최신 버전은 펼쳐 두고, 이전 업데이트는 접어서 시원하게 */
      if (CHANGELOG.length) body.appendChild(noticeSection(CHANGELOG[0], 0));
      if (CHANGELOG.length > 1) {
        var fold = el('details', 'notice-old-fold');
        fold.appendChild(el('summary', 'notice-old-summary', '이전 업데이트 ' + (CHANGELOG.length - 1) + '개 보기'));
        for (var vi = 1; vi < CHANGELOG.length; vi++) fold.appendChild(noticeSection(CHANGELOG[vi], vi));
        body.appendChild(fold);
      }
      card.appendChild(body);

      var acts = el('div', 'modal-actions');
      var ok = el('button', 'btn primary block', T.notice.ok);
      ok.type = 'button';
      ok.onclick = function () {
        writeLocal('mt_seen_ver', NB.latestVersion());
        syncNoticeDot();
        NB.sfx.play('tap');
        close();
      };
      acts.appendChild(ok);
      card.appendChild(acts);
      if (auto) card.classList.add('notice-auto');
    });
  }
  NB.openNotice = openNotice;
  NB.maybeShowNotice = function () {
    syncNoticeDot();
    if (noticeUnseen()) { setTimeout(function () { try { NB.openNotice(true); } catch (e) {} }, 380); return true; }
    return false;
  };

})();
