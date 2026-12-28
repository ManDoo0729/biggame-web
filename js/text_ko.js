/* 빅게임 (구 미니멀 테이블) — 문구 · 공지 · 버전 (text_ko.js)
   ★ 문구를 바꾸려면 여기 한 FILE 만 열면 됩니다.
     - NB.APP_VERSION : 앱 버전 (app.py APP_VERSION 과 test_notice.py 가 맞는지 검사)
     - NB_TEXT        : 공통 UI · 로비/대기방/게임 셸 · 핵심 6종(쿼리도·인디언 포커·할리갈리·다빈치 코드·원카드·오목)의
                        주요 버튼 / 말풍선 / 토스트 / 오류 문구 딕셔너리
     - CHANGELOG      : 📢 업데이트 공지 게시판 (맨 위 항목이 최신 버전)
   ※ 숫자·이름이 끼는 문장은 각 게임 파일에서 이 문구를 조합해 씁니다. */
(function () {
  'use strict';
  var NB = (window.NB = window.NB || {});

  NB.APP_VERSION = '1.9.2';

  var NB_TEXT = {
    common: {
      exit: '‹ 나가기',
      cancel: '취소',
      back: '‹ 뒤로',
      close: '✕',
      next: '다음 판 ▶',
      nextShort: '다음 판',
      player: '플레이어',
      meSuffix: ' (나)',
      out: '탈락',
      myTurn: '내 차례',
      oppTurn: '상대 차례',
      gameOver: '게임 종료',
      win: '🏆 승리!',
      draw: '무승부',
      lose: '😣 패배',
      fold: '폴드',
      check: '체크',
      call: '콜',
      raise: '레이즈',
      allin: '올인',
      leaveAria: '나가기',
      noRead: '응답을 읽을 수 없어요',
      offline: '연결이 안 돼요. 잠시 후 다시 시도해 주세요'
    },
    notice: {
      title: '📢 업데이트 공지',
      sub: '새로 바뀐 점을 알기 쉽게 정리했어요',
      ok: '확인했어요'
    },
    lobby: {
      roomsTitle: '열린 방',
      emptyRooms: '지금 열린 방이 없어요.\n게임을 골라 첫 방을 만들어 보세요!',
      previewNote: '미리보기 모드예요 — 게임은 Pickle 앱에서 열어 주세요',
      joinHint: '4자리 방 코드를 입력해 주세요',
      joinFail: '방에 들어가지 못했어요',
      createFail: '방을 만들지 못했어요',
      startFail: '시작하지 못했어요',
      profileTitle: '내 프로필',
      saveNick: '닉네임 저장',
      nickSaved: '닉네임을 저장했어요',
      nickEmpty: '닉네임을 입력해 주세요',
      sheetInvite: '친구와 방 만들기',
      sheetSolo: 'AI 대전',
      ruleView: '규칙 보기',
      timerLabel: '턴 제한'
    },
    room: {
      tabs: { invite: '🎚 AI 난이도 · 봇', settings: '⏱ 설정 · 타이머', rules: '📖 게임 룰' },
      botBoxTitle: 'AI 봇 · 난이도',
      startHost: '게임 시작하기',
      startGuest: '방장이 시작하면 시작돼요',
      leaveHost: '방 닫기',
      leaveGuest: '나가기',
      codeToastPrefix: '방 코드: ',
      codeToastSuffix: ' — 길게 눌러 복사',
      emptySeatTitle: '빈 자리',
      emptySeatDesc: 'AI 봇을 넣거나 친구를 초대해요',
      addBot: '🤖 AI 봇 추가',
      inviteCodePrefix: '🔗 초대 코드 ',
      botHostOnly: 'AI 봇은 방장만 넣을 수 있어요',
      ready: '준비 완료! 게임 시작하기를 눌러 주세요',
      waitHost: '방장이 시작하기를 기다리는 중이에요 · ',
      settingsInstant: '바꾸는 즉시 이 방에 반영돼요',
      settingsHostOnly: '방장만 설정을 바꿀 수 있어요',
      rulesNone: '이 게임은 추가 설정 없이 기본 규칙으로 진행해요'
    },
    invite: {
      title: '친구 초대 · 공유',
      codeLabel: '방 코드',
      copyCode: '코드 복사',
      copyCodeOk: '방 코드를 복사했어요',
      share: '공유하기',
      copyText: '문구 복사',
      copyTextOk: '초대 문구를 복사했어요',
      msgLabel: '초대 문구',
      msgOpening: '《빅게임》 같이 하자!',
      msgCodePrefix: ' 방 코드: ',
      msgLinkPrefix: '👉 링크 누르면 바로 입장: ',
      msgToastFail: '초대 문구를 길게 눌러 복사해 주세요',
      tip1: '링크를 복사해 카카오톡으로 보내면',
      tip2: '친구는 누르는 순간 이 방에 바로 들어와요!',
      noRoom: '게임을 골라 방을 만들면 방 코드가 함께 공유돼요'
    },
    shell: {
      leftRoom: '방에서 나왔어요',
      roomClosed: '방이 닫혔어요',
      cantDo: '할 수 없어요',
      myTurnToast: '내 차례!',
      leftOverlayTitle: '나가기',
      leavePlayingMsg: '게임에서 나가면 내 자리는 AI가 대신 플레이해요. 다시 들어오면 이어서 할 수 있어요.',
      leaveHostMsg: '방을 닫고 로비로 돌아갈까요?',
      leaveGuestMsg: '방에서 나갈까요?',
      keepPlaying: '계속 하기',
      leaveSeat: '자리 비우기',
      rematch: '재경기',
      rematchDone: '찬성함 ✓',
      rematchOnly: '재경기를 누르면 바로 다음 판이 시작돼요',
      rematchWaiting: ' — 다른 플레이어를 기다리는 중…',
      wonTitle: '내가 이겼다!',
      drawTitle: '무승부',
      leaveLobby: '방 닫고 로비로'
    },
    halli: {
      flip: '카드 뒤집기',
      flipAria: '내 카드 더미에서 뒤집기',
      bellAria: '벨 울리기',
      now: '지금!',
      gainPrefix: '🔔 +',
      obellPrefix: '✗ 오벨 ',
      cardUnit: '장',
      comboMark: ' · 🔥x',
      justNow: '지금!'
    },
    quoridor: {
      move: '🐾 이동',
      wallH: '가로 벽',
      wallV: '세로 벽',
      cancel: '취소',
      place: '놓기',
      placeAria: '이 자리에 벽 놓기',
      boardTap: '보드 탭 영역',
      boardAria: '쿼리도 우드 보드',
      emptyBoard: '보드 안쪽 교차점을 탭하세요',
      occupied: '이미 벽이 있어요',
      cross: '벽이 십자로 교차할 수 없어요',
      overlap: '다른 벽과 겹쳐요',
      dirError: '벽 방향 오류',
      blocked: '여기에 놓으면 길이 완전히 막혀요',
      cannot: '불가',
      same: '그대로',
      myWall: '내 벽',
      exact: '정확히 그 자리',
      animals: { bear: '곰', bunny: '토끼', cat: '고양이', chick: '병아리' }
    },
    davinci: {
      drawW: '흰 뽑기',
      drawB: '검 뽑기',
      stop: '멈추기',
      cancel: '취소',
      guess: '추리',
      joker: '조커',
      jokerPlace: '조커 놓기',
      wrongJoker: '✗ 조커 아님',
      wrong: '✗ 오답',
      notSuffix: ' 아님',
      out: '탈락',
      myTurn: '내 차례',
      oppTurn: '상대 차례',
      gameOver: '게임 종료',
      black: '검정',
      white: '흰색',
      pick: '뽑기',
      place: '배치',
      hidePlace: '숨김 배치',
      tidy: '타일 정리',
      fold: '접기',
      hint: '숫자 추리',
      jokerGuess: '조커 추리',
      cardsLeft: '장 남음',
      reveal: '공개',
      guessTitle: '숫자 추리',
      chainPrefix: '연속 '
    },
    indian_poker: {
      fold: '폴드',
      foldSub: '포기',
      btnFold: '폴드(포기)',
      btnCheck: '체크',
      btnCall: '콜',
      btnCallAllin: '올인 콜',
      btnRaise: '레이즈(추가 베팅)',
      foldAria: '폴드 — 이번 판 포기',
      check: '체크',
      call: '콜',
      raise: '레이즈',
      raiseSub: '추가베팅',
      raiseAria: '레이즈 — 추가 베팅 금액 고르기',
      callAllin: '올인 콜',
      allin: '올인',
      allinAria: '올인 — 남은 칩 전부 베팅',
      allinBet: '올인 베팅',
      confirmBetPrefix: '',
      betSuffix: ' 베팅',
      maxBet: '최대 베팅',
      lowChips: '칩 부족',
      back: '‹ 뒤로',
      backAria: '레이즈 조절 닫고 처음 버튼으로',
      potLabel: '총 칩 ',
      mineLabel: '내 ',
      bestLabel: '최고 ',
      oppLabel: '상대 ',
      revealTail: '후 카드 공개',
      revealNone: '추가 베팅 없으면',
      revealNow: '지금 공개!',
      reopenBtn: '추가 베팅',
      nextWait: '다음 판으로 넘어가는 중…',
      nextPress: '버튼을 눌러 다음 판으로 넘어갑니다',
      nextSkip: '다음 판으로 바로 넘어가기',
      foldTalk: '포기했어요!',
      folded: '폴드',
      chipMinus: '칩 빼기',
      chipPlus: '칩 더하기',
      showdown: '쇼다운 · ',
      showdownBest: ' 최고 카드 +',
      noShow: '무효 판',
      resultWin: '🏆 승리! ',
      resultDraw: '🤝 무승부 · ',
      resultLose: '😣 패배 ',
      resultFoldWin: ' 승 (폴드)',
      allFolded: '모두 폴드',
      addPrefix: '추가 +',
      raisePrefix: '레이즈 +',
      allinPrefix: '올인 +',
      callPrefix: '콜 +',
      foldTalkSuffix: '님이 포기했어요!',
      foldedTalk: '포기했어요!',
      oppFolded: '상대가 포기했어요!',
      afterNext: '초 후 다음 판으로 넘어갑니다',
      nextNow: '다음 판으로 넘어가는 중…',
      nextNeedBtn: '다음 판 버튼을 눌러 주세요',
      nextAfterSecs: '초 뒤 다음 판',
      chipMinusSuffix: '칩 빼기',
      chipPlusSuffix: '칩 더하기',
      jumpPlusSuffix: '칩 더하기',
      allinConfirmAria: '올인 베팅 확정',
      chipBetConfirmSuffix: '칩 베팅 확정',
      raiseOnly: '추가 베팅',
      potWord: '총 칩 ',
      mineWord: '내 ',
      oppWord: '상대 ',
      bestWord: '최고 '
    },
    onecard: {
      draw: '뽑기',
      submit: '내기',
      onecard: '원카드!',
      catch: '잡기',
      drawAria: '카드 1장 뽑기',
      colorJoker: '컬러 조커',
      monoJoker: '흑백 조커',
      suitPickTitle: '7 — 바꿀 무늬 선택',
      errSuitRank: '문양·숫자 안 맞음',
      errSameNum: '같은 숫자만!',
      errAttackOnly: '공격 카드만!',
      errOneOnly: '한 장씩만!',
      errJokerOnly: '조커는 한 장만!',
      errPickCard: '카드를 골라!',
      drawCountSuffix: '장 받기',
      submitMultiSuffix: '장 내기',
      submitOne: '1장 내기',
      catchDone: '누락 잡음! +2장',
      onecardDone: '원카드 선언 완료! 방어 성공',
      penalty2: '원카드 누락 — 벌칙 +2장!',
      declareAria: '원카드! 선언',
      catchAria: '원카드! 잡기'
    },
    emote: {
      fabAria: '이모티콘 · 퀵채팅',
      title: '이모티콘 · 퀵채팅',
      closeAria: '이모티콘 닫기',
      placeholder: '한 줄 메시지 (최대 30자)',
      send: '보내기',
      cooldown: '1초에 한 번만 보낼 수 있어요',
      emojis: ['😂', '😏', '😜', '😱', '👏', '🔥', '😭', '🤣'],
      quicks: ['빨리해!', 'ㅋㅋㅋ', '오~', '운빨', 'GG!']
    },
    gomoku: {
      black: '● 흑 ',
      white: '○ 백 ',
      notTurn: '내 차례가 아니에요',
      occupied: '이미 돌이 있는 자리예요',
      placeTail: '] 착수',
      place: '착수'
    }
  };
  NB.TEXT = NB_TEXT;
  /* 점 표기로 안전하게 읽기: NB.t('halli.flip') — 없으면 fallback */
  NB.t = function (key, fallback) {
    var cur = NB_TEXT, parts = String(key || '').split('.');
    for (var i = 0; i < parts.length; i++) {
      if (cur === null || cur === undefined) return fallback !== undefined ? fallback : key;
      cur = cur[parts[i]];
    }
    return cur === undefined ? (fallback !== undefined ? fallback : key) : cur;
  };

  /* ---------------- 업데이트 공지 게시판 (패치노트) ---------------- */
  var CHANGELOG = [
    {
      version: "1.9.2", date: "2026.12.28", title: "《빅게임》 타이머 초 표시 · 원카드 규칙 · 조커 · 이모티콘",
      items: [
        "⏱ 타이머 설정을 실제 초로 표시",
        "🎴 원카드 J·Q·K 규칙 수정",
        "📖 원카드·다빈치 코드 룰 정리",
        "🃏 조커 카드를 귀여운 광대로 새 단장",
        "🖐 원카드! 동시 버튼 · 늦으면 +2장",
        "💬 방해 없는 이모티콘 · 퀵채팅",
        "🤝 2~4명 멀티플레이 점검 · 버그 수정",
        "✨ 홈 화면 드래그 깜빡임 라인 제거",
      ],
    },
    {
      version: "1.9.1", date: "2026.12.28", title: "《빅게임》 원목 선반 홈 · 10가지 개선",
      items: [
        "🪵 원목 선반 홈 화면으로 새 단장",
        "🏷️ 앱 이름을 《빅게임》으로 변경",
        "🃏 인디언 포커 타이머·버튼·레이즈 정리",
        "🔔 할리갈리 공식 56장 전체가 기본",
        "🂠 다빈치 조커 배치 후 색상 정상 표시",
        "🎴 원카드 카드 선택 전환 편하게",
        "🧱 쿼리도 미리보기 벽 바로 회전",
        "📖 전 게임 설정·룰 1줄 요약 정리",
      ],
    },
    {
      version: "1.9.0", date: "2026.12.28", title: "코드 대분리 — 한 파일씩 고치게 정리",
      items: [
        "🧱 역할별 파일로 코드 분리",
        "🎨 CSS도 역할별로 나눠 정리",
        "⚡ 빠른 테스트 실행 추가",
        "✨ 겉모습·규칙은 그대로",
      ],
    },
    {
      version: "1.8.3", date: "2026.12.28", title: "다빈치 말풍선 · 인디언 포커 2단 레이즈",
      items: [
        "🂠 다빈치 오답 말풍선 가림 수정",
        "🃏 인디언 포커 하단 버튼 3개로",
        "🔢 레이즈 조절 바 새로 정리",
      ],
    },
    {
      version: "1.8.2", date: "2026.12.28", title: "인디언 포커 추가 베팅 · 긴 문장 정리",
      items: [
        "🃏 공개 전 추가 베팅 다시 가능",
        "✂️ 6종 게임 긴 안내 문장 제거",
      ],
    },
    {
      version: "1.8.1", date: "2026.12.28", title: "원카드 재정비 · 다빈치 ? 타일",
      items: [
        "🎴 원카드 화면 처음부터 재정비",
        "🪙 인디언 포커 팟 → 총 칩 표시",
        "🕵️ 다빈치 조커 자리 전엔 ? 타일",
      ],
    },
    {
      version: "1.8.0", date: "2026.12.28", title: "원카드·오목 우드 토이 · 홈 6종 정렬",
      items: [
        "🎴 원카드 우드 토이로 새 단장",
        "⚫ 오목 나무 바둑판·입체 돌로",
        "🏠 홈 맨 위 핵심 6종 정렬",
      ],
    },
    {
      version: "1.7.3", date: "2026.12.28", title: "할리갈리 합 칩 제거 · 오답 말풍선",
      items: [
        "🔔 할리갈리 과일 합 칩 제거",
        "🂠 다빈치 타일 위 빨간 말풍선",
        "🃏 인디언 포커 레이즈 응답 표시",
      ],
    },
    {
      version: "1.7.2", date: "2026.12.28", title: "다빈치 나무 결 화면 · 넘침 수정",
      items: [
        "🂠 다빈치 나무 결 화면으로 새 단장",
        "📐 타일 화면 밖 넘침·가림 수정",
        "🃏 인디언 포커 포기 3초 안내",
      ],
    },
    {
      version: "1.7.1", date: "2026.12.28", title: "인디언 포커 심플 알약 바 · 타일 축소",
      items: [
        "🃏 인디언 포커 심플 알약 바로",
        "🂠 다빈치 타일 한 줄 자동 축소",
      ],
    },
    {
      version: "1.7.0", date: "2026.12.28", title: "인디언 포커 베팅 한눈에 · 쿼리도 벽",
      items: [
        "🔔 할리갈리 시작 카드 장수 선택",
        "🔢 할리갈리 남은 장수 즉시 표시",
        "🧱 쿼리도 가로·세로 벽 토글",
        "🂠 다빈치 타일 크게 + [+] 끼우기",
        "💰 인디언 포커 총 팟 비교 바",
      ],
    },
    {
      version: "1.6.0", date: "2026.12.28", title: "할리갈리 딸기 새 단장 · 공개 예고",
      items: [
        "🍓 할리갈리 딸기·바나나 새 단장",
        "🔢 다빈치 자유 추리 13개 버튼",
        "🎴 원카드 자유 선택·짧은 안내",
        "🂡 인디언 포커 공개 5초 예고",
        "🧱 쿼리도 벽 놓기 간단하게",
      ],
    },
    {
      version: "1.5.1", date: "2026.12.28", title: "인디언 포커 베팅 수정 · 3D 토글 제거",
      items: [
        "🔧 쓰임 없던 3D/평면 토글 제거",
        "🃏 인디언 포커 레이즈·콜 규칙 수정",
        "🏆 결과 확인 화면·다음 판 버튼",
        "🃏 인디언 포커 52장 덱 · 조커 설정",
      ],
    },
    {
      version: "1.5.0", date: "2026.12.28", title: "우드 토이 4종 전면 개편",
      items: [
        "🪵 우드 토이 4종 새 단장",
        "🏠 홈 2열 원목 카드 15종",
        "🔔 할리갈리 중앙 벨 하나로",
        "🃏 다빈치 조커 포함 26장",
        "🎴 인디언 포커 딜링 연출",
      ],
    },
    {
      version: "1.4.0", date: "2026.12.28", title: "토이 테이블 대개편",
      items: [
        "🎲 1인칭 토이 테이블 6종 통일",
        "🚪 게임 나가면 바로 로비로",
        "⚫ 알까기 돌 한 줄·발사 방향 수정",
        "💬 상대 행동 말풍선·피드 표시",
        "🌤️ 햇살 드는 카페 벽면 배경",
      ],
    },
    {
      version: "1.3.0", date: "2026.12.27", title: "15가지 게임 · 3D 조명",
      items: [
        "🎮 15가지 게임 모두 열림",
        "🪑 인디언 포커 토이 테이블 적용",
        "💡 낮·노을·밤 조명 3종 추가",
      ],
    },
  ];
  NB.CHANGELOG = CHANGELOG;
  NB.latestVersion = function () { return CHANGELOG.length ? CHANGELOG[0].version : '0'; };
})();
