/* 미니멀 테이블 — 행동 피드 + fx→문구표 (ui_feed.js)
   담당: 상대가 한 행동을 한 줄로 알려 주는 피드(토이 테이블 밖 게임용)와
         fx 종류를 사람이 읽는 문구로 바꾸는 NB.actLabel 표. */
(function () {
  'use strict';
  var NB = window.NB;
  var $ = NB.$;
  var el = NB.el;
  var clear = NB.clear;

  /* ---------------- 행동 피드: 상대가 무엇을 했는지 한 줄로 놓치지 않게 ---------------- */
  var feedQueue = [];
  var feedTimer = null;
  function seatNameOf(st, seat) {
    if (!st || !st.players || seat === null || seat === undefined || seat < 0) return '';
    var p = st.players[seat];
    return p ? (p.name || '플레이어') : '';
  }

  function feedShow(item) {
    var node = $('action-feed');
    if (!node) return;
    clear(node);
    var line = el('div', 'af-line k-' + (item.kind || 'say'));
    if (item.who) {
      var dot = el('i', 'af-dot');
      dot.style.background = (item.dot || '#8E86E8');
      line.appendChild(dot);
      line.appendChild(el('b', 'af-who', item.who));
      line.appendChild(el('span', 'af-sep', ':'));
    }
    line.appendChild(el('span', 'af-text', item.text));
    node.appendChild(line);
    node.classList.add('show');
  }
  function feedNext() {
    feedTimer = null;
    if (!feedQueue.length) {
      var node = $('action-feed');
      if (node) {
        var last = node.firstChild;
        if (last) last.classList.add('out');
        setTimeout(function () { var n2 = $('action-feed'); if (n2 && n2.classList) n2.classList.remove('show'); }, 400);
      }
      return;
    }
    feedShow(feedQueue.shift());
    if (feedQueue.length) {
      feedTimer = setTimeout(function () {
        var node = $('action-feed');
        if (node && node.firstChild) node.firstChild.classList.add('out');
        feedTimer = setTimeout(feedNext, 220);
      }, 1300);
    } else {
      feedTimer = setTimeout(feedNext, 1900);
    }
  }
  /* seat: 좌석 번호(없으면 이름 없이 문구만), text: '폴드 (기권)' 처럼 행동만 */
  function feedAction(seat, text, kind, whoOverride) {
    if (!text) return;
    var st = NB.room && NB.room.state;
    var who = whoOverride !== undefined ? whoOverride : seatNameOf(st, seat);
    var dot = '#8E86E8';
    try { if (NB.toy && seat !== null && seat !== undefined && seat >= 0) dot = NB.toy.toyOf(seat).dot; } catch (e) {}
    feedQueue.push({ seat: seat, who: who, dot: dot, text: text, kind: kind || 'say' });
    if (feedQueue.length > 8) feedQueue = feedQueue.slice(-8);
    if (!feedTimer) feedNext();
  }
  NB.feedAction = feedAction;
  NB.feedQueueLen = function () { return feedQueue.length; };
  NB.resetFeed = function () { feedQueue = []; if (feedTimer) { try { clearTimeout(feedTimer); } catch (e) {} feedTimer = null; } var n = $('action-feed'); if (n) { clear(n); n.classList.remove('show'); } };

  /* fx → "무엇을 했다" 문구 (게임 모듈이 actLabel 을 정의하면 그것이 우선) */
  NB.actLabel = function (f, st, res) {
    var nm = function (seat) { return seatNameOf(st, seat); };
    switch (f.k) {
      case 'flip': var card = f.card || []; return (NB.FRUIT_KO[card[0]] || card[0]) + ' ' + card[1] + ' 뒤집기!';
      case 'bell': return f.ok ? ('벨 정답! +' + (f.got || 0) + '장') : ('오벨! -' + (f.paid || 0) + '장');
      case 'bell_cancel': return '벨 판정 취소 (벌칙 없음)';
      case 'out': return '탈락!';
      case 'move': return '말 이동 (' + ((f.fr | 0) + 1) + ',' + ((f.fc | 0) + 1) + ') → (' + ((f.r | 0) + 1) + ',' + ((f.c | 0) + 1) + ')';
      case 'wall': return '벽 설치';
      case 'meld': return '타일 ' + (f.n || 0) + '장 내기' + (f.pts !== undefined ? ' (+' + f.pts + '점)' : '');
      case 'place': return '차례 마침';
      case 'draw': return '카드 뽑기';
      case 'reveal': return (f.num !== undefined ? f.num + ' 추리 → ' : '추리 → ') + (f.ok ? '적중!' : '빗나감!');
      case 'fail': return '추리 실패';
      case 'fold': return f.timeout ? '시간 초과 — 자동 폴드' : '폴드 (기권)';
      case 'call': return (f.act === 'check' || (!f.put && !f.amount)) ? '체크!' : ('콜 +' + (f.put || f.amount || 0));
      case 'raise': return f.allin ? ('올인 +' + (f.amount || 0) + '!') : ('레이즈 +' + (f.inc || f.amount || 0) + '!');
      case 'allin': return '올인 +' + (f.put || f.amount || 0) + '!';
      case 'onecard': return '원카드!';
      case 'catch': return nm(f.target) + ' 원카드 누락 잡음! +' + (f.n || 2) + '장';
      case 'bust': return '버스트!';
      case 'pass': return '둘 곳이 없어 패스';
      case 'shoot': return '발사! (파워 ' + Math.round((f.power || 0) * 100) + '%)';
      case 'win_hand': return '판돈 ' + (f.pot || 0) + '칩 획득!';
      case 'deal': return '새 판 시작 — 앤티 ' + (f.ante || 0) + '칩';
      case 'score': return (f.cat || '') + ' → ' + (f.score || 0) + '점';
      case 'roll': return '주사위 굴림 ' + (f.dice || []).join('·');
      case 'keep': return '주사위 킵';
      case 'found': return '다른 곳 발견! +10점';
      case 'miss': return '아쉽게 빗나감';
      case 'hint': return '힌트 사용 (-4점)';
      case 'answer': return (f.value ? 'O' : 'X') + ' 제출' + (f.correct ? (' — 정답! +' + (f.pts || 0) + '점') : ' — 오답');
      case 'q_reveal': return '정답은 ' + (f.answer ? 'O' : 'X') + '!';
      case 'foul': return '거짓 출발 파울!';
      case 'tap': return (f.ms || 0) + 'ms!';
      case 'round_start': return '라운드 시작!';
      case 'round_end': return '라운드 종료';
      case 'round_result': return '라운드 결과 발표';
      case 'question': return '새 문제!';
      default: return null;
    }
  };

})();
