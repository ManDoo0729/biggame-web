/* 할리갈리 (Halli Galli) — v2.8.0 《코지 3D 보드게임 카페 × 빅게임 동물 피규어》 (A안)
   - 할리갈리 화면만 개편: 코지 우드 카페 원탁 배경(2.5D 하이브리드) + 빅게임 20종 동물 피규어 착석.
   - 손(앞발) 슬랩: pointerdown 즉시(0ms) 낙관적 반응 · 예비동작 → 스냅 → 임팩트(찌그러짐) → 반동 → 복귀.
   - 내 덱 터치 → 앞발이 카드를 집어 올려(그림자 확장) 포물선 호 + 3D 플립으로 내 카드 자리에 탁!
   - 판정 임팩트: 정답 = 황금 방사형 충격파 링 + 스파클 + 경쟁자 늦은 앞발 / 오답 = 붉은 경고 링.
   - 모든 모션은 GPU 합성 속성(transform/opacity)만 사용 · rAF 는 애니메이션이 활성일 때만 돈다.
   - 회귀 호환: .halli-wrap.tt-halli · .halli-stage .tt-scene > .halli-opps/.halli-bellwrap/.halli-me ·
     .bell-btn + #halli-clock(바로 다음 자식) · .halli-deck.playable · .halli-top(.flip3d/.pending-flip) ·
     .hface-svg(viewBox 0 0 60 84) · .halli-deckcnt · .halli-flip-btn('카드 뒤집기') · .bell-hint/.bell-result 등 유지. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;

  var REF_W = 756, REF_H = 1344;
  var BG_URL = 'img/halli/halli_bg_cafe.webp?v=2.8.0';
  var FG_URL = 'img/halli/halli_table_fg.webp?v=2.8.0';

  /* 카드 얼굴 과일 배치 — 카드 SVG viewBox 60×84 안의 고정 좌표 [cx, cy, 크기]. (정품 할리갈리 정통 배열)
     ① 1개: 정중앙 크게 ② 2개: 대각선 균형 ③ 3개: 삼각형(위 1 · 아래 2)
     ④ 4개: 2×2 정사각 ⑤ 5개: 주사위 5 눈(2·1·2 · 네 모서리 + 정중앙). */
  var FACE_POS = {
    1: [[30, 42, 42]],
    2: [[17.5, 24.5, 31], [42.5, 55.5, 31]],
    3: [[30, 21.5, 27], [16, 55, 27], [44, 55, 27]],
    4: [[17.5, 25, 24], [42.5, 25, 24], [17.5, 55, 24], [42.5, 55, 24]],
    5: [[15.5, 20, 20], [44.5, 20, 20], [30, 41, 20], [15.5, 62, 20], [44.5, 62, 20]],
  };
  GAMES._halliFacePos = FACE_POS;   /* 테스트/검증용 노출 */

  /* v2.8.0 — 정품 할리갈리 원본 과일 문양 (64×64 · 0.01초에 읽히는 고시인성 4과일)
     딸기=선명한 빨강 + 초록 꼭지 + 씨앗 / 바나나=노랑 곡선 + 갈색 꼭지 / 라임=연둣빛 타원 + 잎 광택 / 자두=진보라 + 꼭지·하이라이트 */
  var HFRUIT = {
    S: '<path d="M32 60.6C19.4 54.2 7.8 42.6 7.4 29.6 7 20.2 14.2 13.4 22.8 13.4c3.9 0 7 1.8 9.2 4.8 2.2-3 5.3-4.8 9.2-4.8 8.6 0 15.8 6.8 15.4 16.2C56.2 42.6 44.6 54.2 32 60.6z" fill="#E8263C" stroke="#96101F" stroke-width="2.8" stroke-linejoin="round"/>' +
       '<path d="M32 59C21.4 52.6 11.6 42.4 10.2 30.4c.4 12.8 10.2 25.2 21.8 30.8z" fill="#B5102A" opacity=".55"/>' +
       '<ellipse cx="21.4" cy="27" rx="5.6" ry="10.8" fill="#FF8E9A" opacity=".7" transform="rotate(26 21.4 27)"/>' +
       '<g fill="#FFE38A" stroke="#C98416" stroke-width=".8">' +
       '<ellipse cx="22.6" cy="35" rx="1.8" ry="2.6"/><ellipse cx="31.8" cy="32.4" rx="1.8" ry="2.6"/><ellipse cx="41" cy="35" rx="1.8" ry="2.6"/>' +
       '<ellipse cx="18.8" cy="44.2" rx="1.8" ry="2.6"/><ellipse cx="28.2" cy="45.2" rx="1.8" ry="2.6"/><ellipse cx="37.2" cy="45.2" rx="1.8" ry="2.6"/><ellipse cx="45.6" cy="44.2" rx="1.8" ry="2.6"/>' +
       '<ellipse cx="32.2" cy="53.6" rx="1.8" ry="2.6"/></g>' +
       '<path d="M32 19.8c-4.8-7.2-12.4-10.8-21.6-10.2 1.2 7.4 8.4 12.6 19.8 13.2z" fill="#4CB43C" stroke="#26761F" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M32 19.8c4.8-7.2 12.4-10.8 21.6-10.2-1.2 7.4-8.4 12.6-19.8 13.2z" fill="#3C9A30" stroke="#26761F" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M31 20c-1.6-5.6-4.6-9.6-9.6-12.6 1 5.2 3.4 9.4 8.2 13z" fill="#6BCB52" stroke="#26761F" stroke-width="1.6" stroke-linejoin="round"/>' +
       '<path d="M32.4 17.2c.2-4.2 1.6-7.8 4-10.6" stroke="#3A8F3C" stroke-width="4" stroke-linecap="round" fill="none"/>',
    B: '<path d="M9.4 12.4c1.6 20 15.6 37.8 36.4 41.8 6.6 1.3 11.8-.4 13-4.8.9-3.2-.8-5.6-4.2-5.8-1.5-.1-3 .1-4.4.4C33.4 41 20.2 28.6 17.2 11.2c-.4-2.8-2.4-4.2-4.8-3.6-2.4.6-3.3 2.4-3 4.8z" fill="#FFD21E" stroke="#B0720E" stroke-width="2.8" stroke-linejoin="round"/>' +
       '<path d="M15.4 14.6c2.6 15.8 13.4 27.8 29.8 32.8" stroke="#FFF3A2" stroke-width="5.2" stroke-linecap="round" fill="none"/>' +
       '<path d="M13.2 12.8c-2.6 3-5.4 3.4-7.8 2.4.4-3.4 2.6-5.6 5.4-6 1.8-.2 2.8 1 2.4 3.6z" fill="#7A4A12" stroke="#54300C" stroke-width="1.5" stroke-linejoin="round"/>' +
       '<path d="M52.4 47.4c3.4-.4 5.8 1.2 5.2 4.2-.6 3.6-4.2 5.8-8.6 5.2 3.2-2.4 4.6-5.8 3.4-9.4z" fill="#7A4A12" stroke="#54300C" stroke-width="1.5" stroke-linejoin="round"/>' +
       '<circle cx="13.2" cy="10.2" r="1.6" fill="#54300C"/>',
    L: '<g transform="rotate(-14 32 38)">' +
       '<ellipse cx="32" cy="38" rx="19.6" ry="22.4" fill="#63BE38" stroke="#2A7420" stroke-width="2.8"/>' +
       '<ellipse cx="28.6" cy="33.4" rx="13" ry="15.2" fill="#8FD84E" opacity=".92"/>' +
       '<ellipse cx="22.8" cy="27.4" rx="5.4" ry="7.8" fill="#FFFFFF" opacity=".55" transform="rotate(22 22.8 27.4)"/>' +
       '<path d="M38.8 55.6c5.6-4.6 8.8-11 9.2-18.4" stroke="#3C8C26" stroke-width="2.2" fill="none" opacity=".65" stroke-linecap="round"/>' +
       '<ellipse cx="32" cy="16.2" rx="4" ry="2.6" fill="#3A8224"/></g>' +
       '<path d="M36.2 14.6c5.4-6.8 13.4-9.4 21.4-8.4-4.2 8-12.2 11.4-20.8 9.8z" fill="#57B63A" stroke="#2A7420" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M38.6 14c5.4-3.6 11-5 16.2-5" stroke="#2A7420" stroke-width="1.6" fill="none" opacity=".6" stroke-linecap="round"/>' +
       '<path d="M34.6 12.4c.4-4.2 1.8-7.6 4-10" stroke="#3A8224" stroke-width="3.6" stroke-linecap="round" fill="none"/>',
    P: '<circle cx="31" cy="37.6" r="22" fill="#7C40B4" stroke="#48206F" stroke-width="2.8"/>' +
       '<path d="M31 59.6C19.4 57 10.8 48.2 9.2 36.8c2.6 10.6 10.4 18 21.8 19.6z" fill="#48206F" opacity=".55"/>' +
       '<ellipse cx="22" cy="29" rx="6.8" ry="3.8" fill="#E9D6FB" opacity=".82" transform="rotate(-36 22 29)"/>' +
       '<path d="M31.4 16.2c-1.6 9.4-1.6 26.6 0 42.4" stroke="#48206F" stroke-width="2" stroke-linecap="round" fill="none" opacity=".45"/>' +
       '<path d="M31.4 17.8c.2-4.8 1.8-8.8 4.6-11.8" stroke="#6E4B2A" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
       '<path d="M33.8 13.2C38.6 6 48 4.2 54 7.4c-4.8 6.8-12.8 9-20 5.8z" fill="#57B63A" stroke="#2A7420" stroke-width="1.8" stroke-linejoin="round"/>' +
       '<path d="M37.4 11.8c4.2-2.6 8.8-3.6 12.8-3.2" stroke="#2A7420" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".55"/>',
  };

  /* 카드 얼굴 전체를 카드 비율(60×84)의 SVG 한 장으로 그린다 (viewBox 고정 좌표라 항상 같은 대칭 배치) */
  function faceSvg(f, n) {
    var cells = FACE_POS[n] || FACE_POS[1];
    var inner = HFRUIT[f] || (NB.fruitInner ? NB.fruitInner(f) : '');
    var svg = '<svg class="hface-svg" viewBox="0 0 60 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
    for (var k = 0; k < cells.length; k++) {
      var c = cells[k];
      svg += '<svg x="' + (c[0] - c[2] / 2) + '" y="' + (c[1] - c[2] / 2) + '" width="' + c[2] + '" height="' + c[2] +
        '" viewBox="0 0 64 64">' + inner + '</svg>';
    }
    svg += '</svg>';
    return svg;
  }

  /* Card face: 정품 할리갈리 과일 카드 + 작은 개수 표시 */
  function faceEl(card) {
    var n = card[1];
    var face = document.createElement('span');
    face.className = 'hface n' + n + ' f' + card[0];
    face.innerHTML = faceSvg(card[0], n);
    var num = document.createElement('span');
    num.className = 'hf-n';
    num.textContent = String(n);
    face.appendChild(num);
    return face;
  }

  /* 카드 뒷면 문양 (빨간 할리갈리 백 + 크림색 벨 엠블럼) */
  function bellBackMark() {
    var m = document.createElement('span');
    m.className = 'hcb-mark';
    m.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">' +
      '<circle cx="20" cy="20" r="17.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="2.6 3.2"/>' +
      '<path d="M20 8.2c-4.8 0-8.2 3.6-8.2 8.4v5c0 1.6-.8 2.8-2 3.8h20.4c-1.2-1-2-2.2-2-3.8v-5c0-4.8-3.4-8.4-8.2-8.4z" fill="currentColor"/>' +
      '<circle cx="20" cy="29.4" r="2.8" fill="currentColor"/></svg>';
    return m;
  }

  /* ============================================================
     좌표계 — 756×1344 기준 카메라 박스(.tt-scene) 안의 정규화 좌표(ref px)
     ============================================================ */
  var GEO = {
    bell: { x: 378, y: 730 },
    me: { fig: [378, 1252], figW: 300, card: [378, 920, 0], deck: [118, 1252], rest: [[298, 990], [458, 990]] },
    center: { fig: [378, 606], figW: 196, card: [378, 584, -2], deck: [456, 562], rest: [[314, 566], [442, 566]] },
    left: { fig: [156, 706], figW: 176, card: [216, 684, -13], deck: [148, 638], rest: [[148, 706]] },
    right: { fig: [600, 700], figW: 176, card: [540, 680, 13], deck: [608, 634], rest: [[610, 706]] },
    fg: { cx: 378, cy: 769, rx: 343, ry: 238 }
  };

  /* 좌석 오프셋(플라이 카드 시작/도착 지점, 스테이지 중앙 기준 px) */
  function seatOffset(pos) {
    if (pos === 'me') return { x: 0, y: 190 };
    if (pos === 'left') return { x: -150, y: -120 };
    if (pos === 'right') return { x: 150, y: -120 };
    return { x: 0, y: -160 };
  }

  /* v1.9.9 — 예약 공개 게이트 도우미: 공개된 top 카드만으로 합계 5를 다시 계산 */
  function localFives(players) {
    var tot = { S: 0, B: 0, L: 0, P: 0 };
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.out || !p.top) continue;
      var f = p.top[0], n = p.top[1];
      if (tot[f] !== undefined) tot[f] += n;
    }
    var out = {};
    for (var k in tot) if (Object.prototype.hasOwnProperty.call(tot, k) && tot[k] === 5) out[k] = 5;
    return out;
  }
  GAMES._halliLocalFives = localFives;

  /* revealAtMs 순간 requestAnimationFrame 정밀 타이머로 양쪽이 같은 프레임에 카드를 연다 */
  function scheduleGate(revealAtMs, ui, ctx) {
    if (ui._gateUntil === revealAtMs) return;
    ui._gateUntil = revealAtMs;
    ui._gateCb = ctx && ctx.rerender ? ctx.rerender : null;
    var fired = false;
    function fire() {
      if (fired) return;
      fired = true;
      ui._gateFiredAt = revealAtMs;
      try { if (ctx && ctx.sfx) ctx.sfx('flip'); } catch (e0) {}
      if (ui._gateCb) { try { ui._gateCb(); } catch (e2) {} }
      if (NB.pollRoomNow) { try { NB.pollRoomNow(); } catch (e3) {} }
    }
    function tick() {
      var now = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      if (now >= revealAtMs) { fire(); return; }
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
      else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - now));
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
    else if (typeof setTimeout === 'function') setTimeout(tick, Math.max(1, revealAtMs - (NB.serverNowMs ? NB.serverNowMs() : Date.now())));
  }
  GAMES._halliScheduleGate = scheduleGate;

  /* ============================================================
     캐릭터 팔레트 · 내 뒷모습 피규어 · 앞발(손) SVG
     ============================================================ */
  function seatPalette(seat) {
    var ava = (NB.avatar && NB.avatar.ofSeat) ? NB.avatar.ofSeat(seat) : null;
    if (ava && NB.avatar.SKINS && NB.avatar.SKINS[ava.skin]) {
      var s = NB.avatar.SKINS[ava.skin];
      return { kind: s.kind, fur: s.head, furD: s.headD, furL: s.light, body: s.body, bodyD: s.bodyD, line: s.line || '#6B4A2A', inner: s.inner, ava: ava };
    }
    var toy = (NB.toy && NB.toy.toyOf) ? NB.toy.toyOf(seat) : { main: '#F6DE8E', dark: '#D2AD47', light: '#FDF3CF', ear: 'round' };
    var kind = toy.ear === 'cat' ? 'cat' : (toy.ear === 'bunny' ? 'bunny' : 'bear');
    return { kind: kind, fur: toy.main, furD: toy.dark, furL: toy.light, body: toy.main, bodyD: toy.dark, line: '#6B4A2A', inner: toy.light, ava: null };
  }

  /* 내 캐릭터 뒷모습(오버더숄더) — 장착 캐릭터의 귀·머리·몸통 색을 그대로 반영 */
  function meBackSvg(pal) {
    var k = pal.kind;
    var h = pal.fur, hd = pal.furD, hl = pal.furL, bd = pal.body, bdd = pal.bodyD, ln = pal.line || '#6B4A2A';
    var ears = '';
    function rnd(cx, cy, r, innerR) {
      return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/>' +
        (innerR ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + innerR + '" fill="' + pal.inner + '" opacity=".9"/>' : '');
    }
    if (k === 'bunny') {
      ears += '<g transform="rotate(-9 98 72)"><ellipse cx="98" cy="44" rx="19" ry="46" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><ellipse cx="98" cy="48" rx="9" ry="30" fill="' + pal.inner + '"/></g>';
      ears += '<g transform="rotate(9 202 72)"><ellipse cx="202" cy="44" rx="19" ry="46" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><ellipse cx="202" cy="48" rx="9" ry="30" fill="' + pal.inner + '"/></g>';
    } else if (k === 'cat' || k === 'white_tiger') {
      ears += '<path d="M68 94 L50 28 Q48 20 58 24 L118 60 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/><path d="M77 80 L67 44 L100 66 Z" fill="' + pal.inner + '"/>';
      ears += '<path d="M232 94 L250 28 Q252 20 242 24 L182 60 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/><path d="M223 80 L233 44 L200 66 Z" fill="' + pal.inner + '"/>';
    } else if (k === 'penguin') {
      ears += '';
    } else if (k === 'panda') {
      ears += rnd(88, 44, 26, 0) + rnd(212, 44, 26, 0);
    } else if (k === 'koala') {
      ears += '<circle cx="62" cy="86" r="34" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="62" cy="86" r="18" fill="' + pal.inner + '"/>' +
        '<circle cx="238" cy="86" r="34" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="238" cy="86" r="18" fill="' + pal.inner + '"/>';
    } else if (k === 'sheep') {
      ears += '<circle cx="84" cy="54" r="24" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="216" cy="54" r="24" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="110" cy="34" r="22" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="190" cy="34" r="22" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/><circle cx="150" cy="26" r="24" fill="' + h + '" stroke="' + ln + '" stroke-width="4"/>';
    } else if (k === 'owl') {
      ears += '<path d="M68 90 Q56 46 68 22 Q100 42 114 70 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M232 90 Q244 46 232 22 Q200 42 186 70 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/>';
    } else if (k === 'baby_deer') {
      ears += '<ellipse cx="68" cy="82" rx="30" ry="16" fill="' + h + '" stroke="' + ln + '" stroke-width="4" transform="rotate(-30 68 82)"/>' +
        '<ellipse cx="232" cy="82" rx="30" ry="16" fill="' + h + '" stroke="' + ln + '" stroke-width="4" transform="rotate(30 232 82)"/>' +
        '<path d="M108 54 Q100 28 88 14 M100 36 Q112 24 116 12 M192 54 Q200 28 212 14 M200 36 Q188 24 184 12" fill="none" stroke="#8A5E32" stroke-width="6" stroke-linecap="round"/>';
    } else if (k === 'baby_dragon' || k === 'celestial_dragon' || k === 'starlight_dragon') {
      var hornC = k === 'starlight_dragon' ? '#FFE08A' : hl;
      ears += '<path d="M110 54 Q96 22 116 4 Q132 28 128 58 Z" fill="' + hornC + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M190 54 Q204 22 184 4 Q168 28 172 58 Z" fill="' + hornC + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M106 86 Q86 64 76 46 Q96 58 120 72 M194 86 Q214 64 224 46 Q204 58 180 72" fill="' + h + '" stroke="' + ln + '" stroke-width="3.4" stroke-linejoin="round"/>';
    } else if (k === 'baby_phoenix') {
      ears += '<path d="M130 48 Q122 18 142 4 Q150 22 160 10 Q158 32 174 50 Z" fill="#FF8A2E" stroke="#B8420F" stroke-width="4" stroke-linejoin="round"/>';
    } else if (k === 'celestial_unicorn') {
      ears += '<path d="M136 44 Q146 14 150 -2 Q156 14 164 44 Z" fill="#FFD24C" stroke="#C99A2A" stroke-width="3.6" stroke-linejoin="round"/>' +
        '<path d="M104 70 Q78 92 76 152 Q96 128 116 112 Z" fill="#FFB3D9" stroke="#C77BA8" stroke-width="3"/>' +
        '<path d="M110 74 Q88 96 88 140 Q104 120 120 106 Z" fill="#C7B3FF" opacity=".9"/>';
    } else if (k === 'golden_lion') {
      var mane = '';
      for (var j = 0; j < 16; j++) {
        var a = Math.PI * 2 * j / 16;
        mane += '<circle cx="' + (150 + Math.cos(a) * 92).toFixed(1) + '" cy="' + (114 + Math.sin(a) * 86).toFixed(1) + '" r="24" fill="' + (j % 2 ? '#F2A62E' : '#FFC94E') + '" stroke="' + ln + '" stroke-width="3.4"/>';
      }
      ears += mane + rnd(92, 52, 20, 0) + rnd(208, 52, 20, 0);
    } else if (k === 'red_panda') {
      ears += '<path d="M68 94 L50 30 Q48 20 60 26 L118 62 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/><path d="M77 80 L67 46 L100 66 Z" fill="' + hl + '"/>' +
        '<path d="M232 94 L250 30 Q252 20 240 26 L182 62 Z" fill="' + h + '" stroke="' + ln + '" stroke-width="4" stroke-linejoin="round"/><path d="M223 80 L233 46 L200 66 Z" fill="' + hl + '"/>';
    } else if (k === 'gold_bear' || k === 'bear') {
      ears += rnd(90, 48, 27, 12) + rnd(210, 48, 27, 12);
    } else {
      ears += rnd(92, 54, 20, 10) + rnd(208, 54, 20, 10);
    }
    return '<svg class="hg-me-svg" viewBox="0 0 300 260" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="hgMeH" cx="36%" cy="24%" r="86%"><stop offset="0" stop-color="' + hl + '"/><stop offset=".45" stop-color="' + h + '"/><stop offset="1" stop-color="' + hd + '"/></radialGradient>' +
      '<radialGradient id="hgMeB" cx="38%" cy="18%" r="90%"><stop offset="0" stop-color="' + hl + '"/><stop offset=".5" stop-color="' + bd + '"/><stop offset="1" stop-color="' + bdd + '"/></radialGradient>' +
      '<radialGradient id="hgMeSh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2A140A" stop-opacity=".48"/><stop offset=".7" stop-color="#2A140A" stop-opacity=".22"/><stop offset="1" stop-color="#2A140A" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<ellipse cx="150" cy="250" rx="130" ry="16" fill="url(#hgMeSh)"/>' +
      ears +
      '<path d="M24 260 Q16 198 68 166 Q106 144 150 144 Q194 144 232 166 Q284 198 276 260 Z" fill="url(#hgMeB)" stroke="' + ln + '" stroke-width="4.4" stroke-linejoin="round"/>' +
      '<ellipse cx="150" cy="210" rx="66" ry="42" fill="' + hl + '" opacity=".2"/>' +
      '<circle cx="150" cy="116" r="86" fill="url(#hgMeH)" stroke="' + ln + '" stroke-width="4.4"/>' +
      '<ellipse cx="106" cy="70" rx="34" ry="20" fill="#FFFFFF" opacity=".3" transform="rotate(-24 106 70)"/>' +
      '<path d="M84 156 Q150 180 216 156" fill="none" stroke="' + hd + '" stroke-width="5" opacity=".32" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* ============================================================
     FX 엔진 — rAF 는 활성 애니메이션이 있을 때만 · 모든 모션은 transform/opacity 만
     ============================================================ */
  var FX = {
    layer: null,
    anims: [],
    running: false,
    raf: 0,
    now: function () {
      try { return (window.performance && performance.now) ? performance.now() : Date.now(); } catch (e) { return Date.now(); }
    }
  };

  var HG = {
    refs: null,
    u: 0.5,
    lean: {},
    slap: {},
    cardAnim: {},
    restFlags: {},
    veil: {},
    lastBellKey: '',
    lastFlipKey: {},
    lastBellFalseKey: '',
    roundKey: '',
    preloaded: false,
    resizeBound: false,
    lateSeatBusy: false
  };
  window.NB._halliHG = HG;   /* 검증/디버그 노출 */
  HG._slap = function (seat, opt) { return startSlap(seat, opt || {}); };
  HG._ring = function (seat, ok, info) { return playRingFx(seat, ok, info || {}); };
  HG._late = function (seat) { return latePaw(seat); };
  HG._card = function (seat, card) { return startCardAnim(seat, card || null); };
  HG._reset = function () { resetFx(); };

  function fxNow() { return FX.now(); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function eOut(p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function eIn(p) { p = clamp(p, 0, 1); return p * p * p; }
  function eInOut(p) { p = clamp(p, 0, 1); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function eBack(p) { p = clamp(p, 0, 1); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function fxLayer() {
    var host = (typeof document !== 'undefined' && document.getElementById) ? (document.getElementById('screen-game') || document.body) : null;
    if (!host) return null;
    if (FX.layer && FX.layer.parentNode === host) return FX.layer;
    var lay = document.getElementById('hg-fxlayer');
    if (!lay) {
      lay = document.createElement('div');
      lay.id = 'hg-fxlayer';
      lay.className = 'hg-fxlayer';
      lay.setAttribute('aria-hidden', 'true');
      host.appendChild(lay);
    }
    lay.style.setProperty('--u', (HG.u || 0.516).toFixed(4));
    FX.layer = lay;
    return lay;
  }

  function fxTick() {
    var t = fxNow();
    var list = FX.anims;
    var alive = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead) continue;
      a.frames = (a.frames || 0) + 1;
      var p = a.dur > 0 ? clamp((t - a.t0) / a.dur, 0, 1) : 1;
      var force = a.frames > 420;   /* JS 타이머가 멈춘 환경(테스트 목)에서도 루프가 새지 않게 */
      if (force) p = 1;
      try { if (a.step) a.step(p, t); } catch (e) {}
      if (p < 1 && !a.dead) alive.push(a);
      else if (a.done) { try { a.done(); } catch (e2) {} }
    }
    FX.anims = alive;
    if (alive.length) {
      if (typeof requestAnimationFrame === 'function') FX.raf = requestAnimationFrame(fxTick);
      else FX.raf = setTimeout(fxTick, 16);
    } else {
      FX.running = false;
    }
  }

  function addAnim(t0, dur, step, done) {
    if (FX.anims.length > 24) FX.anims.shift();
    var a = { t0: t0, dur: dur, step: step, done: done };
    FX.anims.push(a);
    if (!FX.running) {
      FX.running = true;
      if (typeof requestAnimationFrame === 'function') FX.raf = requestAnimationFrame(fxTick);
      else FX.raf = setTimeout(fxTick, 16);
    }
    return a;
  }

  function fnode(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }
  function later(ms, fn) {
    if (typeof setTimeout === 'function') return setTimeout(function () { try { fn(); } catch (e) {} }, ms);
    return 0;
  }
  function nodeRect(n) {
    if (!n || !n.getBoundingClientRect) return null;
    var r = n.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return r;
  }
  function centerOfRect(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top }; }

  function preload() {
    if (HG.preloaded) return;
    HG.preloaded = true;
    try {
      if (typeof Image === 'function') {
        [BG_URL, FG_URL].forEach(function (src) {
          var img = new Image();
          img.src = src;
          if (img.decode) { try { img.decode().catch(function () {}); } catch (e) {} }
        });
      }
    } catch (e0) {}
  }

  /* ---- 좌석 기하(뷰포트 px) ---- */
  function posTypeOf(seat) {
    var refs = HG.refs;
    if (!refs) return 'me';
    if (seat === refs.me) return 'me';
    return refs.posOf[seat] || 'center';
  }
  function restPrimary(seat) {
    var refs = HG.refs;
    if (!refs) return null;
    var arr = refs.restPaws[seat] || [];
    if (!arr.length) return null;
    var pick = seat === refs.me ? arr[arr.length - 1] : arr[0];
    return centerOfRect(nodeRect(pick) || { left: 0, top: 0, width: 1, height: 1 });
  }
  function seatGeom(seat) {
    var refs = HG.refs;
    if (!refs) return null;
    var fig = refs.figs[seat];
    var fr = nodeRect(fig);
    if (!fr) return null;
    var pos = posTypeOf(seat);
    var sh = [];
    if (pos === 'me') {
      sh.push({ x: fr.left + fr.width * 0.24, y: fr.top + fr.height * 0.84 });   /* 왼쪽 어깨 */
      sh.push({ x: fr.left + fr.width * 0.76, y: fr.top + fr.height * 0.84 });   /* 오른쪽 어깨 */
    } else if (pos === 'left') {
      sh.push({ x: fr.left + fr.width * 0.76, y: fr.top + fr.height * 0.72 });
      sh.push({ x: fr.left + fr.width * 0.62, y: fr.top + fr.height * 0.78 });
    } else if (pos === 'right') {
      sh.push({ x: fr.left + fr.width * 0.24, y: fr.top + fr.height * 0.72 });
      sh.push({ x: fr.left + fr.width * 0.38, y: fr.top + fr.height * 0.78 });
    } else {
      sh.push({ x: fr.left + fr.width * 0.33, y: fr.top + fr.height * 0.78 });
      sh.push({ x: fr.left + fr.width * 0.67, y: fr.top + fr.height * 0.78 });
    }
    var rest = restPrimary(seat) || { x: fr.left + fr.width * 0.5, y: fr.top + fr.height * 0.85 };
    return {
      pos: pos,
      fig: { l: fr.left, t: fr.top, w: fr.width, h: fr.height, cx: fr.left + fr.width / 2, cy: fr.top + fr.height / 2, b: fr.top + fr.height },
      shoulders: sh,
      rest: { x: rest.x, y: rest.y }
    };
  }
  function shoulderFor(geo, pt) {
    var sh = geo.shoulders || [];
    if (!sh.length) return { x: geo.fig.cx, y: geo.fig.cy };
    if (sh.length === 1) return sh[0];
    var d0 = Math.pow(sh[0].x - pt.x, 2) + Math.pow(sh[0].y - pt.y, 2);
    var d1 = Math.pow(sh[1].x - pt.x, 2) + Math.pow(sh[1].y - pt.y, 2);
    return d1 < d0 ? sh[1] : sh[0];
  }
  function bellCenter() {
    var refs = HG.refs;
    if (!refs || !refs.bellEl) return null;
    var r = nodeRect(refs.bellEl);
    if (!r) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top };
  }

  function applyLean(seat) {
    var refs = HG.refs;
    if (!refs) return;
    var node = refs.lean[seat];
    if (!node) return;
    var l = HG.lean[seat];
    if (!l || (!l.x && !l.y && !l.r)) { node.style.transform = ''; return; }
    node.style.transform = 'translate3d(' + l.x.toFixed(2) + 'px,' + l.y.toFixed(2) + 'px,0) rotate(' + l.r.toFixed(2) + 'deg)';
  }
  function setLean(seat, x, y, r) {
    HG.lean[seat] = { x: x, y: y, r: r };
    applyLean(seat);
  }
  function applyRestFlags(seat) {
    var refs = HG.refs;
    if (!refs) return;
    var f = HG.restFlags[seat] || {};
    var hide = !!(f.slap || f.card || f.late);
    var arr = refs.restPaws[seat] || [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].classList) arr[i].classList.toggle('hg-rest-hide', hide);
    }
  }
  function restFlag(seat, key, on) {
    if (!HG.restFlags[seat]) HG.restFlags[seat] = {};
    HG.restFlags[seat][key] = !!on;
    applyRestFlags(seat);
  }
  function applyVeil(seat) {
    var refs = HG.refs;
    if (!refs) return;
    var slot = refs.cardSlots[seat];
    if (slot && slot.classList) slot.classList.toggle('hg-veiled', !!HG.veil[seat]);
  }
  function setVeil(seat, on) {
    HG.veil[seat] = !!on;
    applyVeil(seat);
  }

  /* ---- 팔(앞발) 노드 ---- */
  function makeArm(seat, pal, L0, W, P, u) {
    var root = fnode('div', 'hg-arm hg-arm-' + posTypeOf(seat));
    var seg = fnode('div', 'hg-arm-seg');
    seg.style.width = W.toFixed(1) + 'px';
    seg.style.height = L0.toFixed(1) + 'px';
    seg.style.top = (-L0).toFixed(1) + 'px';
    /* 어깨는 넓고 손목으로 갈수록 가늘어지는 둥근 팔 (preserveAspectRatio=none 로 길이만 늘고 굵기는 유지) */
    seg.innerHTML = '<svg viewBox="0 0 60 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
      '<path d="M8 200 C6 150 15 92 21 16 Q30 2 39 16 C45 92 54 150 52 200 Z" style="fill:var(--fur,#EDC08A);stroke:var(--line,#6B4A2A);stroke-opacity:.78" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>' +
      '<path d="M13 196 C12 150 19 94 24 24" fill="none" style="stroke:var(--furD,#D39A5C)" stroke-width="10" stroke-linecap="round" opacity=".5" vector-effect="non-scaling-stroke"/>' +
      '<path d="M40 190 C45 150 48 100 43 34" fill="none" style="stroke:var(--furL,#FBEBCC)" stroke-width="7" stroke-linecap="round" opacity=".6" vector-effect="non-scaling-stroke"/>' +
      '</svg>';
    var paw = fnode('div', 'hg-paw');
    paw.style.width = P.toFixed(1) + 'px';
    paw.style.height = P.toFixed(1) + 'px';
    paw.style.borderWidth = Math.max(1.4, 2.2 * u).toFixed(2) + 'px';
    paw.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<ellipse cx="35" cy="30" rx="22" ry="13" fill="#FFFFFF" opacity=".36" transform="rotate(-26 35 30)"/>' +
      '<path d="M36 11 Q38 22 38 32 M64 11 Q62 22 62 32" fill="none" stroke="rgba(40,20,6,.26)" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M22 74 Q30 88 50 90" fill="none" stroke="rgba(40,20,6,.16)" stroke-width="5" stroke-linecap="round"/>' +
      '</svg>';
    root.appendChild(seg);
    root.appendChild(paw);
    root.style.setProperty('--fur', pal.fur);
    root.style.setProperty('--furD', pal.furD);
    root.style.setProperty('--furL', pal.furL);
    root.style.setProperty('--line', pal.line || '#6B4A2A');
    return { root: root, seg: seg, paw: paw, L0: L0 };
  }
  function armPose(arm, sx, sy, px, py, scale) {
    var dx = px - sx, dy = py - sy;
    var D = Math.sqrt(dx * dx + dy * dy) || 0.001;
    var ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    arm.root.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg)';
    var k = clamp(D / arm.L0, 0.22, 1.6);
    arm.seg.style.transform = 'translateX(-50%) scaleY(' + k.toFixed(3) + ')';
    arm.paw.style.transform = 'translate(-50%,-50%) translateY(' + (-D).toFixed(1) + 'px) scale(' + (scale || 1).toFixed(3) + ')';
  }

  /* ---- 카메라 펀치(보드 스케일) ---- */
  function punchBoard(strength) {
    var board = document.getElementById('board');
    if (!board) return;
    addAnim(fxNow(), 380, function (p) {
      var s = 1 + strength * Math.sin(Math.PI * p) * (1 - p * 0.35);
      board.style.transform = p >= 1 ? '' : 'scale(' + s.toFixed(4) + ')';
    }, function () { board.style.transform = ''; });
  }
  function cushionBoard(strength) {
    var board = document.getElementById('board');
    if (!board) return;
    addAnim(fxNow(), 320, function (p) {
      if (p >= 1) { board.style.transform = ''; return; }
      var q = Math.sin(p * Math.PI * 3) * (1 - p);
      var x = q * strength;
      var y = -Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * strength * 0.55;
      board.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    }, function () { board.style.transform = ''; });
  }

  /* ============================================================
     벨 슬랩 (앞발이 벨을 먼저 내리침) — 예비동작 → 스냅 → 임팩트 → 반동 → 복귀
     ============================================================ */
  var SLAP_IMPACT = 190, SLAP_DUR = 540;

  function bellImpactFx(bx, by, u, ok) {
    var lay = fxLayer();
    if (!lay) return;
    /* 탁! 별 모양 임팩트 */
    var tap = fnode('div', 'hg-tap' + (ok === false ? ' bad' : ''));
    tap.style.left = bx.toFixed(1) + 'px';
    tap.style.top = (by - 24 * u).toFixed(1) + 'px';
    tap.appendChild(fnode('span', 'hg-tap-star'));
    tap.appendChild(fnode('span', 'hg-tap-txt', ok === false ? '땡!' : '탁!'));
    lay.appendChild(tap);
    later(900, function () { if (tap.parentNode) tap.parentNode.removeChild(tap); });
  }

  function startSlap(seat, opt) {
    opt = opt || {};
    var refs = HG.refs;
    if (!refs) return null;
    var cur = HG.slap[seat];
    var now = fxNow();
    if (cur && (now - cur.start) < 200) return cur;   /* 같은 동작 중복 방지 */
    var geo = seatGeom(seat);
    var bc = bellCenter();
    if (!geo || !bc) return null;
    var u = HG.u;
    var target = { x: bc.x, y: bc.y - bc.h * 0.05 };
    var S = shoulderFor(geo, target), R = geo.rest;
    var pal = seatPalette(seat);
    var dxT = target.x - S.x, dyT = target.y - S.y;
    var distT = Math.sqrt(dxT * dxT + dyT * dyT) || 1;
    var ux = dxT / distT, uy = dyT / distT;
    var isMe = geo.pos === 'me';
    var pawP = (isMe ? 78 : 64) * u;
    var armW = (isMe ? 62 : 52) * u;
    var dr = Math.sqrt((R.x - S.x) * (R.x - S.x) + (R.y - S.y) * (R.y - S.y));
    var L0 = Math.max(distT, dr, 40) * 1.02;
    var arm = makeArm(seat, pal, L0, armW, pawP, u);
    var lay = fxLayer();
    if (!lay) return null;
    lay.appendChild(arm.root);
    restFlag(seat, 'slap', true);
    var t0 = fxNow();
    var rec = { start: t0, impactAt: t0 + SLAP_IMPACT, bell: bc };
    HG.slap[seat] = rec;
    var impacted = false;
    var leanMax = isMe ? Math.min(distT * 0.26, 46 * u + 8) : Math.min(distT * 0.27, 42 * u + 8);
    var cockX = R.x - ux * 13 * u, cockY = R.y - uy * 13 * u - 11 * u;
    var cx0 = target.x, cy0 = target.y;

    addAnim(t0, SLAP_DUR + 40, function (p) {
      var ms = p * (SLAP_DUR + 40);
      var px, py, sc = 1, la = 0, lr = 0;
      if (ms < 90) {                       /* 1) 예비동작 — 몸을 살짝 뒤로 당기며 앞발을 든다 */
        var q = eOut(ms / 90);
        px = lerp(R.x, cockX, q); py = lerp(R.y, cockY, q);
        la = -0.30 * q; lr = -2.6 * q; sc = 1 - 0.05 * q;
      } else if (ms < SLAP_IMPACT) {       /* 2) 스냅 — 가속하며 벨 위로 쭉! */
        var q2 = eIn((ms - 90) / (SLAP_IMPACT - 90));
        var arc = Math.sin(Math.PI * q2) * 10 * u;
        px = lerp(cockX, cx0, q2); py = lerp(cockY, cy0, q2) - arc;
        la = -0.30 + 1.30 * q2; lr = -2.6 + 6.6 * q2; sc = 1 + 0.09 * q2;
      } else if (ms < 262) {               /* 3) 임팩트 정지 — 눌림(찌그러짐) */
        px = cx0; py = cy0 + 3 * u; sc = 0.88;
        la = 1; lr = 4;
        if (!impacted) {
          impacted = true;
          var bEl = HG.refs && HG.refs.bellEl;
          if (bEl && bEl.classList) {
            bEl.classList.remove('ringing', 'pressed');
            void bEl.offsetWidth;
            bEl.classList.add('ringing', 'pressed', 'hg-hit');
            later(620, function () { if (bEl.classList) bEl.classList.remove('hg-hit'); });
          }
          punchBoard(0.018);
          bellImpactFx(bc.x, bc.y, u, opt.ok);
          if (opt.onImpact) { try { opt.onImpact(); } catch (eI) {} }
        }
      } else if (ms < 356) {               /* 4) 반동 — 살짝 튕겨 오르며 풀림 */
        var q3 = eOut((ms - 262) / 94);
        px = cx0 + ux * 9 * u * q3; py = cy0 - 12 * u * q3; sc = 0.88 + 0.18 * q3;
        la = 1 - 0.16 * q3; lr = 4 - 0.9 * q3;
      } else {                             /* 5) 복귀 — 자연스럽게 원위치 */
        var q4 = eInOut((ms - 356) / (SLAP_DUR - 356));
        var sx0 = cx0 + ux * 9 * u, sy0 = cy0 - 12 * u;
        px = lerp(sx0, R.x, q4); py = lerp(sy0, R.y, q4);
        sc = 1.06 - 0.06 * q4;
        la = 0.84 * (1 - q4); lr = 3.1 * (1 - q4);
      }
      var lx = ux * leanMax * la, ly = uy * leanMax * la;
      armPose(arm, S.x + lx, S.y + ly, px, py, sc);
      setLean(seat, lx, ly, lr);
    }, function () {
      if (arm.root.parentNode) arm.root.parentNode.removeChild(arm.root);
      restFlag(seat, 'slap', false);
      if (HG.slap[seat] === rec) delete HG.slap[seat];
      if (!HG.cardAnim[seat]) setLean(seat, 0, 0, 0);
    });
    return rec;
  }

  /* ---- 늦게 뻗었다가 머쓱하게 빠지는 경쟁자 앞발 ---- */
  function latePaw(seat) {
    var geo = seatGeom(seat);
    var bc = bellCenter();
    var lay = fxLayer();
    if (!geo || !bc || !lay) return;
    var u = HG.u;
    var hover = { x: bc.x, y: bc.y - bc.h * 0.03 };
    var S = shoulderFor(geo, hover), R = geo.rest;
    var pal = seatPalette(seat);
    var dx = bc.x - S.x, dy = bc.y - S.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / dist, uy = dy / dist;
    hover = { x: bc.x - ux * 46 * u, y: bc.y - uy * 46 * u - bc.h * 0.02 };
    var pawP = (geo.pos === 'me' ? 72 : 60) * u, armW = (geo.pos === 'me' ? 58 : 48) * u;
    var L0 = Math.max(dist, 40) * 1.03;
    var arm = makeArm(seat, pal, L0, armW, pawP, u);
    lay.appendChild(arm.root);
    restFlag(seat, 'late', true);
    /* 땀방울 */
    var sweat = fnode('div', 'hg-sweat', '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 2C7 10 4 15 4 20a8 8 0 0 0 16 0c0-5-3-10-8-18z" fill="#8FD3FF" stroke="#3D8FD0" stroke-width="2.4"/><ellipse cx="9" cy="20" rx="2" ry="3" fill="#FFFFFF" opacity=".7"/></svg>');
    sweat.style.left = (geo.fig.cx + geo.fig.w * 0.22).toFixed(1) + 'px';
    sweat.style.top = (geo.fig.t + geo.fig.h * 0.16).toFixed(1) + 'px';
    lay.appendChild(sweat);
    var t0 = fxNow();
    var dur = 640;
    addAnim(t0, dur, function (p) {
      var ms = p * dur;
      var px, py, la = 0, lr = 0;
      if (ms < 200) {
        var q = eOut(ms / 200);
        px = lerp(R.x, hover.x, q); py = lerp(R.y, hover.y, q) - Math.sin(Math.PI * q) * 10 * u;
        la = 0.62 * q; lr = 2.2 * q;
      } else if (ms < 400) {
        var w = Math.sin((ms - 200) / 28) * 2.2 * u;
        px = hover.x + ux * w; py = hover.y + uy * w;
        la = 0.62; lr = 2.2;
      } else {
        var q2 = eInOut((ms - 400) / (dur - 400));
        px = lerp(hover.x, R.x, q2); py = lerp(hover.y, R.y, q2);
        la = 0.62 * (1 - q2); lr = 2.2 * (1 - q2);
      }
      armPose(arm, S.x + ux * 16 * u * la, S.y + uy * 16 * u * la, px, py, 1);
      setLean(seat, ux * 16 * u * la, uy * 16 * u * la, lr);
    }, function () {
      if (arm.root.parentNode) arm.root.parentNode.removeChild(arm.root);
      if (sweat.parentNode) sweat.parentNode.removeChild(sweat);
      restFlag(seat, 'late', false);
      if (!HG.slap[seat] && !HG.cardAnim[seat]) setLean(seat, 0, 0, 0);
    });
  }

  /* ---- 판정 임팩트: 정답 = 황금 방사형 충격파 링 + 스파클 / 오답 = 붉은 경고 링 ---- */
  function playRingFx(seat, ok, info) {
    var bc = bellCenter();
    var lay = fxLayer();
    if (!bc || !lay) return;
    var u = HG.u;
    var bx = bc.x, by = bc.y;
    var col = ok ? 'gold' : 'bad';
    var wrap = fnode('div', 'hg-impact ' + col);
    /* 플래시 */
    var flash = fnode('div', 'hg-flash ' + col);
    var fs = Math.round(bc.w * 3.4);
    flash.style.width = fs + 'px'; flash.style.height = fs + 'px';
    flash.style.left = (bx - fs / 2).toFixed(1) + 'px';
    flash.style.top = (by - fs / 2).toFixed(1) + 'px';
    wrap.appendChild(flash);
    /* 충격파 링 3겹 */
    for (var i = 0; i < 3; i++) {
      var ring = fnode('div', 'hg-ring ' + col);
      var rsI = Math.round(bc.w * (ok ? 1.15 : 0.95));
      ring.style.width = rsI + 'px'; ring.style.height = rsI + 'px';
      ring.style.left = (bx - rsI / 2).toFixed(1) + 'px';
      ring.style.top = (by - rsI / 2).toFixed(1) + 'px';
      ring.style.animationDelay = (i * (ok ? 75 : 60)) + 'ms';
      wrap.appendChild(ring);
    }
    /* 방사형 스파클 */
    var nS = ok ? 18 : 8;
    for (var s = 0; s < nS; s++) {
      var ang = (Math.PI * 2 * s / nS) + (s % 2 ? 0.16 : -0.1);
      var d0 = (ok ? 54 : 36) * u + ((s * 37) % 26) * u;
      var d1 = (ok ? 120 : 70) * u + ((s * 53) % 56) * u;
      var sp = fnode('span', 'hg-spark ' + col);
      var sz = ((s % 3 === 0 ? 26 : 18) + (s % 2) * 4) * u;
      sp.style.width = sz.toFixed(1) + 'px'; sp.style.height = sz.toFixed(1) + 'px';
      sp.style.setProperty('--dx0', (Math.cos(ang) * d0).toFixed(1) + 'px');
      sp.style.setProperty('--dy0', (Math.sin(ang) * d0).toFixed(1) + 'px');
      sp.style.setProperty('--dx', (Math.cos(ang) * d1).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang) * d1).toFixed(1) + 'px');
      sp.style.setProperty('--rot', ((s * 47) % 140 - 70) + 'deg');
      sp.style.animationDelay = ((s % 4) * 26) + 'ms';
      sp.style.left = (bx - sz / 2).toFixed(1) + 'px';
      sp.style.top = (by - sz / 2).toFixed(1) + 'px';
      wrap.appendChild(sp);
    }
    /* 판정 배지 */
    var badge = fnode('div', 'hg-burst ' + col);
    badge.style.left = bx.toFixed(1) + 'px';
    badge.style.top = (by - bc.h * 0.86).toFixed(1) + 'px';
    badge.appendChild(fnode('span', 'hg-burst-main', ok ? '정답!' : '뻔!'));
    badge.appendChild(fnode('span', 'hg-burst-sub', ok ? ('+' + ((info && info.got) || 0) + '장') : ('오벨 -' + ((info && info.paid) || 0) + '장')));
    wrap.appendChild(badge);
    lay.appendChild(wrap);
    punchBoard(ok ? 0.026 : 0.02);
    if (!ok) cushionBoard(5);
    later(2200, function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); });

    /* 정답이면 경쟁자 한 명이 늦게 뻗었다가 머쓱하게 빠지는 손 */
    if (ok && !HG.lateSeatBusy) {
      var other = pickLateSeat(seat);
      if (other !== null) {
        HG.lateSeatBusy = true;
        later(210, function () { latePaw(other); });
        later(1600, function () { HG.lateSeatBusy = false; });
      }
    }
  }

  function pickLateSeat(winner) {
    var refs = HG.refs;
    if (!refs || !refs.players) return null;
    var ps = refs.players;
    var best = null, bestBot = false;
    for (var i = 0; i < ps.length; i++) {
      if (i === winner || ps[i].out) continue;
      var isBot = !!(ps[i].bot || ps[i].auto);
      if (best === null || (isBot && !bestBot)) { best = i; bestBot = isBot; }
    }
    return best;
  }

  function ringTrigger(res, seat) {
    var rec = HG.slap[seat];
    var now = fxNow();
    if (!rec || (now - rec.start) > 1300) rec = startSlap(seat, { ok: res.ok });
    if (!rec) return;
    var at = rec.impactAt;
    var delay = Math.max(0, at - fxNow());
    if (rec.__ringScheduled) return;
    rec.__ringScheduled = true;
    if (delay > 6) later(delay, function () { if (HG.slap[seat] === rec || true) playRingFx(seat, res.ok, res); });
    else playRingFx(seat, res.ok, res);
  }

  /* ============================================================
     카드 공개 모션 — 앞발로 덱에서 카드를 집어 올려(그림자 확장) 포물선 호 + 3D 플립 → 착지 → 복귀
     ============================================================ */
  var CARD_DUR = 780;

  function setCardFace(anim, card) {
    if (!anim || !card || anim.card) return;
    anim.card = card;
    var f = card[0], n = card[1];
    anim.face.className = 'hg-fcard-face hface n' + n + ' f' + f;
    anim.face.innerHTML = faceSvg(f, n) + '<span class="hf-n">' + n + '</span>';
    anim.back.classList.add('has-card');
  }

  function startCardAnim(seat, card) {
    var refs = HG.refs;
    if (!refs) return null;
    if (HG.cardAnim[seat]) { if (card) setCardFace(HG.cardAnim[seat], card); return HG.cardAnim[seat]; }
    var lay = fxLayer();
    if (!lay) return null;
    var slotEl = refs.cardSlots[seat], deckEl = refs.decks[seat];
    var sr = nodeRect(slotEl);
    var dr = nodeRect(deckEl);
    var geo = seatGeom(seat);
    if (!sr || !dr || !geo) return null;
    var u = HG.u;
    var R = geo.rest;
    var cardW = sr.width, cardH = sr.height;
    var P0 = { x: dr.left + dr.width / 2, y: dr.top + dr.height / 2 };
    var S = shoulderFor(geo, P0);
    var P2 = { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 };
    var slotTilt = refs.cardTilt[seat] || 0;
    var dx = P2.x - P0.x, dy = P2.y - P0.y;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var arcH = Math.min(dist * 0.55, 190 * u) + 30 * u;
    var ctrlX = (P0.x + P2.x) / 2 + (dy / dist) * 12 * u;
    var ctrlY = (P0.y + P2.y) / 2 - arcH;
    function bez(q) {
      var a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q;
      return { x: a * P0.x + b * ctrlX + c * P2.x, y: a * P0.y + b * ctrlY + c * P2.y };
    }
    /* 그림자 */
    var sh = fnode('div', 'hg-cshadow');
    sh.style.width = (cardW * 1.15).toFixed(1) + 'px';
    sh.style.height = (cardW * 0.42).toFixed(1) + 'px';
    lay.appendChild(sh);
    /* 카드 (3D 뒤집기) */
    var cardWrap = fnode('div', 'hg-fcard');
    cardWrap.style.width = cardW.toFixed(1) + 'px';
    cardWrap.style.height = cardH.toFixed(1) + 'px';
    cardWrap.style.perspective = (cardH * 5.2).toFixed(0) + 'px';
    var cardIn = fnode('div', 'hg-fcard-in');
    var back = fnode('div', 'hg-fcard-back', '<span class="hg-fcard-emblem"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="2.6 3.2"/><path d="M20 8.2c-4.8 0-8.2 3.6-8.2 8.4v5c0 1.6-.8 2.8-2 3.8h20.4c-1.2-1-2-2.2-2-3.8v-5c0-4.8-3.4-8.4-8.2-8.4z" fill="currentColor"/><circle cx="20" cy="29.4" r="2.8" fill="currentColor"/></svg></span>');
    var face = fnode('div', 'hg-fcard-face hface');
    cardIn.appendChild(back);
    cardIn.appendChild(face);
    cardWrap.appendChild(cardIn);
    lay.appendChild(cardWrap);
    /* 팔 */
    var pal = seatPalette(seat);
    var isMe = geo.pos === 'me';
    var pawP = (isMe ? 70 : 58) * u, armW = (isMe ? 56 : 46) * u;
    var dDeck = Math.sqrt((P0.x - S.x) * (P0.x - S.x) + (P0.y - S.y) * (P0.y - S.y));
    var L0 = Math.max(dDeck, Math.sqrt((P2.x - S.x) * (P2.x - S.x) + (P2.y - S.y) * (P2.y - S.y)), 60) * 1.03;
    var arm = makeArm(seat, pal, L0, armW, pawP, u);
    lay.appendChild(arm.root);
    restFlag(seat, 'card', true);
    setVeil(seat, true);

    var t0 = fxNow();
    var anim = { seat: seat, card: null, back: back, face: face, cardWrap: cardWrap, shadow: sh, arm: arm, t0: t0, done: false };
    if (card) setCardFace(anim, card);
    HG.cardAnim[seat] = anim;
    /* 방향(몸 기울기) */
    var dxD = P0.x - S.x, dyD = P0.y - S.y;
    var dD = Math.sqrt(dxD * dxD + dyD * dyD) || 1;
    var uxD = dxD / dD, uyD = dyD / dD;
    var leanAmt = Math.min(dD * 0.16, 26 * u + 4);
    var grabY = P0.y - cardH * 0.30;
    var deckPressed = false, landed = false;

    addAnim(t0, CARD_DUR, function (p) {
      var ms = p * CARD_DUR;
      var px, py, sc = 1, la = 0, lr = 0;
      /* 카드 상태 기본(아직 덱 위) */
      var cx = P0.x, cy = P0.y, cs = 0.58, crz = 0, cry = 0, cop = 0;
      var shx = P0.x, shy = P0.y + cardH * 0.16, shs = 0.8, shp = 0;
      if (ms < 130) {                       /* 1) 앞발이 덱으로 쓱 이동 */
        var q = eOut(ms / 130);
        px = lerp(R.x, P0.x, q); py = lerp(R.y, grabY, q) - Math.sin(Math.PI * q) * 12 * u;
        la = 0.45 * q; lr = 2.4 * q;
      } else if (ms < 205) {                /* 2) 덱을 살짝 누르며 잡기 */
        var q2 = eOut((ms - 130) / 75);
        px = P0.x; py = grabY + 3 * u * q2;
        la = 0.45 + 0.2 * q2; lr = 2.4 + 0.8 * q2;
        cx = P0.x; cy = P0.y - 1 * u; cs = 0.58 + 0.03 * q2; cop = q2;
        if (!deckPressed) {
          deckPressed = true;
          if (deckEl && deckEl.classList) {
            deckEl.classList.add('hg-press');
            later(260, function () { if (deckEl.classList) deckEl.classList.remove('hg-press'); });
          }
        }
      } else if (ms < 285) {                /* 3) 카드와 함께 살짝 들려 오르기 (그림자 확장) */
        var q3 = eOut((ms - 205) / 80);
        cx = lerp(P0.x, P0.x + (dx / dist) * 30 * u, q3);
        cy = lerp(P0.y, P0.y + (dy / dist) * 30 * u - 36 * u, q3);
        cs = 0.62 + 0.12 * q3; cop = 1;
        shx = P0.x + (cx - P0.x) * 0.5; shy = P0.y + cardH * 0.2;
        shs = 0.85 + 0.8 * q3; shp = 0.9 * (1 - 0.45 * q3);
        px = cx; py = cy - cardH * 0.30 * cs;
        la = 0.65; lr = 3.2;
      } else if (ms < 606) {                /* 4) 포물선 호 + 3D 플립 */
        var q4 = eInOut((ms - 285) / 321);
        var bp = bez(q4);
        var flipP = eInOut((q4 - 0.10) / 0.72);
        cx = bp.x; cy = bp.y;
        cs = 0.74 + 0.26 * q4;
        crz = slotTilt * q4;
        cry = -180 * flipP;
        cop = 1;
        shx = bp.x; shy = bp.y + cardH * 0.34 * cs;
        shs = 1.6 - 0.66 * q4; shp = 0.62 + 0.3 * q4;
        px = cx; py = cy - cardH * 0.30 * cs;
        la = 0.65 - 0.1 * q4; lr = 3.2 - 0.6 * q4;
      } else if (ms < 664) {                /* 5) 착지 — 쿠션 바운스 + 그림자 수축 */
        var q5 = (ms - 606) / 58;
        cx = P2.x; cy = P2.y + (1 - eOut(q5)) * 5 * u;
        cs = 1.12 - 0.12 * eBack(q5); crz = slotTilt; cry = -180; cop = 1 - q5;
        shx = P2.x; shy = P2.y + cardH * 0.36; shs = 1.02 - 0.1 * q5; shp = 0.6;
        px = cx; py = cy - cardH * 0.30 - 12 * u * eOut(q5);
        la = 0.55 - 0.1 * q5; lr = 2.6 - 0.4 * q5;
        if (!landed && q5 > 0.42) {
          landed = true;
          setVeil(seat, false);
          var puff = fnode('div', 'hg-puff');
          puff.style.left = P2.x.toFixed(1) + 'px';
          puff.style.top = P2.y.toFixed(1) + 'px';
          puff.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
          lay.appendChild(puff);
          later(700, function () { if (puff.parentNode) puff.parentNode.removeChild(puff); });
        }
      } else {                              /* 6) 앞발 원위치 복귀 */
        var q6 = eInOut((ms - 664) / (CARD_DUR - 664));
        cx = P2.x; cy = P2.y; cs = 1; crz = slotTilt; cry = -180; cop = 0;
        shx = P2.x; shy = P2.y + cardH * 0.36; shs = 0.92; shp = 0.55 * (1 - q6);
        px = lerp(P2.x, R.x, q6); py = lerp(P2.y - cardH * 0.30 - 12 * u, R.y, q6) - Math.sin(Math.PI * q6) * 14 * u;
        la = 0.45 * (1 - q6); lr = 2.2 * (1 - q6);
      }
      var lx = uxD * leanAmt * la, ly = uyD * leanAmt * la;
      armPose(arm, S.x + lx, S.y + ly, px, py, 1);
      setLean(seat, lx, ly, lr);
      /* 카드 그리기 */
      cardWrap.style.opacity = cop ? '1' : '0';
      cardWrap.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) translate(-50%,-50%) rotateZ(' + crz.toFixed(2) + 'deg) scale(' + cs.toFixed(3) + ')';
      cardIn.style.transform = 'rotateY(' + cry.toFixed(1) + 'deg)';
      sh.style.opacity = (shp * (cop ? 1 : 0)).toFixed(3);
      sh.style.transform = 'translate3d(' + shx.toFixed(1) + 'px,' + shy.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + shs.toFixed(3) + ')';
    }, function () {
      anim.done = true;
      if (arm.root.parentNode) arm.root.parentNode.removeChild(arm.root);
      if (cardWrap.parentNode) cardWrap.parentNode.removeChild(cardWrap);
      if (sh.parentNode) sh.parentNode.removeChild(sh);
      restFlag(seat, 'card', false);
      setVeil(seat, false);
      if (HG.cardAnim[seat] === anim) delete HG.cardAnim[seat];
      if (!HG.slap[seat]) setLean(seat, 0, 0, 0);
    });
    return anim;
  }

  /* ---- 라운드/화면 초기화 ---- */
  function resetFx() {
    FX.anims = [];
    FX.running = false;
    try { if (FX.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(FX.raf); } catch (e0) {}
    if (FX.layer && FX.layer.parentNode) { while (FX.layer.firstChild) FX.layer.removeChild(FX.layer.firstChild); }
    HG.lean = {}; HG.slap = {}; HG.cardAnim = {}; HG.restFlags = {}; HG.veil = {};
    HG.lastBellKey = ''; HG.lastFlipKey = {}; HG.lastBellFalseKey = ''; HG.lateSeatBusy = false;
    var board = document.getElementById('board');
    if (board) board.style.transform = '';
  }

  /* ============================================================
     fx() — 서버 이벤트를 ui 상태에 기록 (렌더 후 afterRender 에서 애니메이션 트리거)
     ============================================================ */
  function halliFx(f, st) {
    var ui = NB.ui;
    if (!ui) return;
    var key = 'r' + ((st && st.round) || 1);
    if (f.k === 'flip') {
      if (f.seat !== undefined && f.seat !== null) {
        ui._optFlip = null;
        ui._flips = ui._flips || {};
        ui._flips[f.seat] = { card: f.card, n: f.n, at: f.reveal_at_ms || 0 };
        ui._flipQ = ui._flipQ || {};
        ui._flipQ[f.seat] = { card: f.card || null, n: f.n || 0, at: f.reveal_at_ms || 0 };
      }
      return;
    }
    if (f.k === 'out') {
      NB.toy.say(ui, f.seat, key, T.common.out, 'fold');
      return;
    }
    if (f.k === 'bell_false') {
      ui._bellFalse = { seat: f.seat, at: Date.now(), n: f.n, earlyMs: f.early_ms || 0 };
      NB.toy.say(ui, f.seat, key, T.halli.falseStart || '부정 출발!', 'fold');
      return;
    }
    if (f.k !== 'bell') return;
    ui._bellResult = {
      ok: !!f.ok,
      seat: f.seat,
      got: f.got || 0,
      paid: f.paid || 0,
      combo: f.combo || 0,
      fruitNames: f.fruit_names || [],
      takenFrom: f.taken_from || [],
      paidTo: f.paid_to || [],
      reactionMs: (typeof f.reactionMs === 'number') ? f.reactionMs : null,
      at: Date.now(),
      n: f.n,
    };
    ui._fly = {
      kind: f.ok ? 'hit' : 'obell',
      seat: f.seat,
      from: f.ok ? (f.taken_from || []) : [f.seat],
      to: f.ok ? [f.seat] : (f.paid_to || []),
      at: Date.now(),
      n: f.n,
      rendered: false,
    };
    NB.toy.say(ui, f.seat, key,
      f.ok ? ('+' + (f.got || 0) + T.halli.cardUnit) : ('오벨 -' + (f.paid || 0) + T.halli.cardUnit),
      f.ok ? 'bell' : 'fold');
  }

  /* ============================================================
     렌더 후처리 — 카메라 피트 · 앵커 · 애니메이션 트리거
     ============================================================ */
  function fitCam(refs) {
    if (!refs || !refs.stage) return;
    var r = nodeRect(refs.stage);
    var W = (r && r.width) || window.innerWidth || 390;
    var H = (r && r.height) || window.innerHeight || 844;
    var scale = Math.max(W / REF_W, H / REF_H);
    var sc = refs.scene;
    sc.style.width = (REF_W * scale).toFixed(2) + 'px';
    sc.style.height = (REF_H * scale).toFixed(2) + 'px';
    sc.style.setProperty('--u', scale.toFixed(4));
    HG.u = scale;
    var lay = FX.layer || (document.getElementById ? document.getElementById('hg-fxlayer') : null);
    if (lay) lay.style.setProperty('--u', scale.toFixed(4));
  }

  function afterRender(view, ctx, refs) {
    HG.refs = refs;
    fitCam(refs);
    preload();
    var ui = ctx.ui || {};
    var rkey = (NB.code || '') + ':' + (view.round || 1) + ':' + (view.phase || '');
    if (rkey !== HG.roundKey) {
      /* 라운드가 바뀌면 이전 라운드 연출 정리(단, 같은 라운드의 phase 변화는 유지) */
      var prevRound = HG.roundKey.split(':')[1];
      if (prevRound !== String(view.round || 1)) resetFx();
      HG.roundKey = rkey;
    }
    /* 활성 애니메이션 상태를 새 DOM 에 다시 반영 */
    for (var s in HG.lean) if (Object.prototype.hasOwnProperty.call(HG.lean, s)) applyLean(s);
    for (var s2 in HG.veil) if (Object.prototype.hasOwnProperty.call(HG.veil, s2)) applyVeil(s2);
    for (var s3 in HG.restFlags) if (Object.prototype.hasOwnProperty.call(HG.restFlags, s3)) applyRestFlags(s3);

    /* 1) 벨 판정 결과 → 슬랩 + 충격파 */
    var bellRes = ui._bellResult;
    if (bellRes && view.phase === 'playing') {
      var bkey = (bellRes.at || 0) + '|' + bellRes.seat + '|' + (bellRes.ok ? 1 : 0) + '|' + (bellRes.got || 0) + '|' + (bellRes.paid || 0) + '|' + (bellRes.n || 0);
      if (bkey !== HG.lastBellKey) {
        HG.lastBellKey = bkey;
        ringTrigger(bellRes, bellRes.seat);
      }
    }
    /* 2) 카드 뒤집기 → 손으로 집어 공개 모션 */
    if (ui._flipQ) {
      for (var seatK in ui._flipQ) {
        if (!Object.prototype.hasOwnProperty.call(ui._flipQ, seatK)) continue;
        var q = ui._flipQ[seatK];
        var fkey = String(q.n || 0) + '|' + (q.card ? q.card.join('') : '') + '|' + (q.at || 0);
        if (HG.lastFlipKey[seatK] !== fkey) {
          HG.lastFlipKey[seatK] = fkey;
          startCardAnim(Number(seatK), q.card);
        }
      }
      ui._flipQ = {};
    }
    /* 3) 부정 출발 → 벨 살짝 흔들림 */
    var bf = ui._bellFalse;
    if (bf && view.phase === 'playing') {
      var fk = (bf.at || 0) + '|' + (bf.n || 0);
      if (fk !== HG.lastBellFalseKey) {
        HG.lastBellFalseKey = fk;
        var rec = HG.slap[bf.seat];
        if (!rec || (fxNow() - rec.start) > 900) startSlap(bf.seat, { ok: false });
        var bEl = refs.bellEl;
        if (bEl && bEl.classList) {
          bEl.classList.add('hg-shake');
          later(520, function () { if (bEl.classList) bEl.classList.remove('hg-shake'); });
        }
      }
    }
  }

  /* ============================================================
     규칙 모달
     ============================================================ */
  function openRules() {
    if (!NB.openModal) return;
    NB.openModal(function (card, close) {
      var meta = NB.gameMeta ? NB.gameMeta('halli') : null;
      if (NB.modalHead) NB.modalHead(card, '할리갈리 규칙', close, NB.svgIcon ? '' : '', '#E0695A');
      else {
        var h = NB.el('div', 'modal-title', '할리갈리 규칙'); card.appendChild(h);
        var x = NB.el('button', 'modal-close', '✕'); x.type = 'button'; x.onclick = close; card.appendChild(x);
      }
      var ul = NB.el('ul', 'hg-rules');
      var rules = (meta && meta.rules) || [];
      for (var i = 0; i < rules.length; i++) ul.appendChild(NB.el('li', '', rules[i]));
      card.appendChild(ul);
      var b = NB.el('button', 'btn primary big hg-rules-close', '알겠어!');
      b.type = 'button';
      b.onclick = close;
      card.appendChild(b);
    });
  }

  /* ============================================================
     GAMES.halli
     ============================================================ */
  GAMES.halli = {
    usesToyTable: true,
    faceSvg: faceSvg,
    _fx: halliFx,

    init: function (ui) {
      ui._x = 0;
      ui._bellResult = null;
      ui._bellFalse = null;
      ui._flips = {};
      ui._flipQ = {};
      ui._prevTop = {};
      ui._prevDeck = {};
      ui._deckFx = {};
      ui._optFlip = null;
      ui._fly = null;
      ui._ringAt = 0;
      ui._ttActs = {};
      ui._gateUntil = 0;
      HG.roundKey = '';
      resetFx();
    },

    stripExtra: function (st, p) {
      if (p.out) return '탈락';
      return (p.deck + p.pile) + '장';
    },

    fx: function (f, st) {
      try { halliFx(f, st); } catch (e0) {}
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui || {};
      var me = ctx.me;
      /* v1.9.9 — 틱 동시 공개 게이트 */
      var gateNow = NB.serverNowMs ? NB.serverNowMs() : Date.now();
      var flipAnimOn = !(view.flipAnim === 'off' || (view.settings && view.settings.flipAnim === 'off'));
      var pend = (view.phase === 'playing' && view.pending) ? view.pending : null;
      var gateOpen = !pend || gateNow >= pend.revealAtMs;
      var gateSeat = (pend && !gateOpen) ? pend.seat : -1;
      var players = view.players || [];
      var gateFives = view.fives || {};
      if (pend && gateOpen && pend.card) {
        players = players.map(function (pp, i) {
          if (i !== pend.seat) return pp;
          var cp = {};
          for (var k in pp) if (Object.prototype.hasOwnProperty.call(pp, k)) cp[k] = pp[k];
          cp.top = pend.card; cp.pile = (pp.pile || 0) + 1; cp.pending = false;
          return cp;
        });
        gateFives = localFives(players);
      }
      if (pend && !gateOpen) scheduleGate(pend.revealAtMs, ui, ctx);
      var myTurn = view.turn === me && view.phase === 'playing';
      var n = Math.max(1, players.length);
      var roundKey = 'r' + (view.round || 1);

      var wrap = el('div', 'halli-wrap tt-root tt-halli');
      board.appendChild(wrap);

      var bellRes = ui._bellResult;
      var resFresh = bellRes && (Date.now() - bellRes.at) < 3200;
      var flips = ui._flips || {};
      var prevTop = ui._prevTop || (ui._prevTop = {});
      var prevDeck = ui._prevDeck || (ui._prevDeck = {});
      var deckFxMap = ui._deckFx || (ui._deckFx = {});
      var optFlip = ui._optFlip && (Date.now() - ui._optFlip.at) < 1600 ? ui._optFlip : null;
      if (optFlip && ui._optFlip.rev !== undefined && ui._optFlip.rev !== view.tableRev) optFlip = null;

      function deckFxOf(seat, count) {
        var prev = prevDeck['d' + seat];
        if (prev !== undefined && prev !== count) deckFxMap[seat] = { delta: count - prev, at: Date.now() };
        prevDeck['d' + seat] = count;
        var f = deckFxMap[seat];
        if (f && (Date.now() - f.at) < 900) return f;
        return null;
      }
      function decorateCount(seatEl, seat, count, out, combo) {
        if (out) return;
        var sub = seatEl.querySelector ? seatEl.querySelector('.tt-psub') : null;
        if (!sub) return;
        var f = deckFxOf(seat, count);
        sub.textContent = '';
        var wrapCnt = el('span', 'halli-psubw');
        wrapCnt.appendChild(el('span', 'halli-cnt' + (f ? ' halli-cnt-pop' : ''), count + T.halli.cardUnit));
        if (f) wrapCnt.appendChild(el('span', 'halli-delta ' + (f.delta > 0 ? 'up' : 'down'), (f.delta > 0 ? '+' : '') + f.delta));
        if (combo >= 2) wrapCnt.appendChild(el('span', 'halli-combo', T.halli.comboMark + combo));
        sub.appendChild(wrapCnt);
      }

      /* ---- 1인칭 카메라 스테이지: .tt-scene 이 배경 이미지와 1:1 로 맞춰진 카메라 박스 ---- */
      var stg = NB.toy.stage(el, n, 'halli-stage');
      var scene = stg.scene;
      wrap.appendChild(stg.stage);
      if (stg.table && stg.table.style) stg.table.style.display = 'none';

      var bg = el('img', 'hg-bg');
      bg.src = BG_URL; bg.alt = ''; bg.draggable = false;
      bg.setAttribute('aria-hidden', 'true');
      scene.appendChild(bg);
      scene.appendChild(el('div', 'hg-vignette'));

      /* ---- 상대 좌석 ---- */
      var seatEls = {};
      var opps = [];
      for (var oi = 0; oi < players.length; oi++) if (oi !== me) opps.push(oi);
      var posList = NB.toy.seatPositions(opps.length);
      var posOf = {};
      if (me !== null && me !== undefined) posOf[me] = 'me';
      opps.forEach(function (seat, k) { posOf[seat] = posList[k] || 'center'; });

      var oppsRow = el('div', 'halli-opps');
      var tableLayer = el('div', 'hg-table');
      var refs = { cardSlots: {}, cardTops: {}, decks: {}, figs: {}, lean: {}, restPaws: {}, cardTilt: {}, posOf: posOf, players: players, me: me };
      opps.forEach(function (seat, k) {
        var p = players[seat];
        var pos = posList[k] || 'center';
        var g = GEO[pos] || GEO.center;
        var seatBell = resFresh && bellRes.seat === seat;
        var pendBub = NB.toy.actOf(ui, seat, roundKey);
        var thinking = p.isTurn && view.phase === 'playing' && !p.out && (p.bot || p.auto) ? 'think' : null;
        var myDeckFx = deckFxOf(seat, p.deck);
        var seatEl = NB.toy.oppSeat(el, {
          seat: seat, pos: pos, p: p, uid: 'hl', isTurn: p.isTurn && view.phase === 'playing',
          dim: !!p.out,
          sub: p.out ? T.common.out : (p.deck + T.halli.cardUnit),
          bubbleAct: pendBub, bubbleKey: 'hlb' + seat,
          thinking: thinking,
          cls: (seatBell ? (bellRes.ok ? ' bell-ok' : ' bell-bad') : ''),
        });
        decorateCount(seatEl, seat, p.deck, p.out, p.combo || 0);
        refs.figs[seat] = seatEl.__fig || (seatEl.querySelector ? seatEl.querySelector('.tt-figure') : null);
        refs.lean[seat] = seatEl.querySelector ? seatEl.querySelector('.tt-bust') : null;

        /* 상대 덱(뒷면 미니 더미) + 남은 장수 배지 */
        var odeck = el('div', 'halli-odeck hg-pos-' + pos);
        odeck.appendChild(bellBackMark());
        if (!p.out) odeck.appendChild(el('span', 'halli-deckcnt opp' + (myDeckFx ? ' pop' : ''), String(p.deck)));
        tableLayer.appendChild(odeck);
        refs.decks[seat] = odeck;

        /* 상대 앞 공개 과일 카드 슬롯 */
        var cardWrap = el('div', 'halli-ocard');
        var curSig = p.top ? (p.top[0] + p.top[1] + ':' + p.pile) : '';
        var freshFlip = flipAnimOn && (!!(flips[seat]) || (!!curSig && !!prevTop['s' + seat] && prevTop['s' + seat] !== curSig));
        if (gateSeat === seat) {
          var pendTop = el('div', 'halli-top pending-flip');
          pendTop.appendChild(bellBackMark());
          cardWrap.appendChild(pendTop);
        } else if (p.top) {
          var tilt = ((p.pile * 7 + seat * 3) % 7) - 3;
          var top = el('div', 'halli-top' + (p.pile >= 2 ? ' pile-' + (p.pile >= 6 ? 2 : 1) : '') + (freshFlip ? ' flip3d' : ''));
          top.style.setProperty('--tilt', tilt + 'deg');
          top.appendChild(faceEl(p.top));
          cardWrap.appendChild(top);
          refs.cardTops[seat] = top;
        } else {
          var emp = el('div', 'halli-top empty-top', p.out ? T.common.out : '');
          cardWrap.appendChild(emp);
          refs.cardTops[seat] = emp;
        }
        prevTop['s' + seat] = curSig;
        cardWrap.className = 'halli-ocard hg-pos-' + pos;
        tableLayer.appendChild(cardWrap);
        refs.cardSlots[seat] = cardWrap;
        refs.cardTilt[seat] = g.card[2];
        if (seatBell && bellRes.ok) {
          var gain = el('div', 'halli-gain');
          for (var gg = 0; gg < 3; gg++) gain.appendChild(el('i', 'hg-card'));
          gain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
          seatEl.appendChild(gain);
        }
        if (seatBell && !bellRes.ok) seatEl.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
        seatEls[seat] = seatEl;
        oppsRow.appendChild(seatEl);
      });
      scene.appendChild(oppsRow);

      /* ---- 테이블 앞면(원탁) 오버레이 — 상대 피규어는 원탁 뒤에 앉아 다리가 가려진다 ---- */
      var fg = el('img', 'hg-fg');
      fg.src = FG_URL; fg.alt = ''; fg.draggable = false;
      fg.setAttribute('aria-hidden', 'true');
      scene.appendChild(fg);
      scene.appendChild(tableLayer);

      /* ---- 원탁 위에 얹힌 앞발(대기 자세) ---- */
      var pawsLayer = el('div', 'hg-paws');
      scene.appendChild(pawsLayer);
      function addRestPaw(seat, pt, size, pal) {
        var pw = el('div', 'hg-rest');
        pw.style.left = (pt[0] / REF_W * 100).toFixed(3) + '%';
        pw.style.top = (pt[1] / REF_H * 100).toFixed(3) + '%';
        pw.style.width = 'calc(var(--u) * ' + size + 'px)';
        pw.style.height = 'calc(var(--u) * ' + (size * 0.86) + 'px)';
        pw.style.setProperty('--fur', pal.fur);
        pw.style.setProperty('--furD', pal.furD);
        pw.style.setProperty('--furL', pal.furL);
        pw.style.setProperty('--line', pal.line || '#6B4A2A');
        pawsLayer.appendChild(pw);
        if (!refs.restPaws[seat]) refs.restPaws[seat] = [];
        refs.restPaws[seat].push(pw);
      }
      opps.forEach(function (seat) {
        var pos = posOf[seat];
        var g = GEO[pos] || GEO.center;
        if (players[seat].out) return;
        var pal = seatPalette(seat);
        for (var i = 0; i < g.rest.length; i++) addRestPaw(seat, g.rest[i], pos === 'center' ? 40 : 44, pal);
      });
      if (me !== null && me !== undefined && players[me] && !players[me].out) {
        var mePal0 = seatPalette(me);
        for (var rp = 0; rp < GEO.me.rest.length; rp++) addRestPaw(me, GEO.me.rest[rp], 62, mePal0);
      }

      /* ---- 정중앙: 빨간 받침 · 은색 돔 벨 ---- */
      var hasFive = gateFives && Object.keys(gateFives).length > 0;
      var bellWrap = el('div', 'halli-bellwrap');
      var fsRes = ui._bellFalse && (Date.now() - ui._bellFalse.at) < 1600 ? ui._bellFalse : null;
      var bell = el('button', 'bell-btn' + (hasFive && view.phase === 'playing' && gateSeat < 0 ? ' hot' : '') +
        (resFresh && bellRes.ok ? ' ringing' : '') + (resFresh && !bellRes.ok ? ' bell-bad' : '') + (fsRes ? ' bell-bad' : ''), null);
      bell.type = 'button';
      bell.setAttribute('aria-label', T.halli.bellAria);
      /* 벨 3D 일러스트: 붉은 원형 받침 + 은색 돔 + 빨간 꼭지 (두 겹 SVG 레이어) */
      var baseSvg = '<span class="bell-base"><svg viewBox="0 0 220 200" aria-hidden="true" focusable="false">' +
        '<defs>' +
        '<radialGradient id="hgBaseG" cx="38%" cy="34%" r="78%"><stop offset="0" stop-color="#FF7566"/><stop offset=".45" stop-color="#E63426"/><stop offset=".82" stop-color="#B4180F"/><stop offset="1" stop-color="#7C0E08"/></radialGradient>' +
        '<radialGradient id="hgBaseTop" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#8E120C"/><stop offset=".7" stop-color="#B01A11"/><stop offset="1" stop-color="#D8301F"/></radialGradient>' +
        '<radialGradient id="hgGround" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2A1206" stop-opacity=".55"/><stop offset=".72" stop-color="#2A1206" stop-opacity=".28"/><stop offset="1" stop-color="#2A1206" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<ellipse cx="110" cy="164" rx="104" ry="30" fill="url(#hgGround)"/>' +
        '<ellipse cx="110" cy="142" rx="90" ry="44" fill="url(#hgBaseG)"/>' +
        '<ellipse cx="110" cy="142" rx="90" ry="44" fill="none" stroke="#5E0A06" stroke-width="2.6" opacity=".8"/>' +
        '<ellipse cx="110" cy="136" rx="76" ry="34" fill="url(#hgBaseTop)"/>' +
        '<ellipse cx="110" cy="130" rx="64" ry="27" fill="#5A0A06" opacity=".55"/>' +
        '</svg></span>';
      var domeSvg = '<span class="bell-dome"><svg viewBox="0 0 220 170" aria-hidden="true" focusable="false">' +
        '<defs>' +
        '<radialGradient id="hgDomeG" cx="34%" cy="22%" r="88%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".16" stop-color="#F4F7FB"/><stop offset=".38" stop-color="#CFD7E2"/><stop offset=".64" stop-color="#9BA6B6"/><stop offset=".86" stop-color="#6F7A8C"/><stop offset="1" stop-color="#4C5567"/></radialGradient>' +
        '<linearGradient id="hgRimG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2F5F9"/><stop offset=".45" stop-color="#B7C0CE"/><stop offset="1" stop-color="#6B7586"/></linearGradient>' +
        '<radialGradient id="hgKnobG" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="#FFA69A"/><stop offset=".4" stop-color="#EE4030"/><stop offset="1" stop-color="#8E0E08"/></radialGradient>' +
        '</defs>' +
        '<path d="M28 122 C28 70 63 30 110 30 C157 30 192 70 192 122 Z" fill="url(#hgDomeG)" stroke="#3E4657" stroke-width="2.6"/>' +
        '<ellipse cx="110" cy="122" rx="84" ry="24" fill="url(#hgRimG)" stroke="#3E4657" stroke-width="2.4"/>' +
        '<ellipse cx="110" cy="117" rx="74" ry="17" fill="#DDE4EE" opacity=".55"/>' +
        '<path d="M52 96 C56 64 78 44 104 40" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M150 60 C164 74 172 92 174 108" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".55"/>' +
        '<ellipse cx="152" cy="114" rx="16" ry="5" fill="#FFFFFF" opacity=".45"/>' +
        '<ellipse cx="110" cy="26" rx="20" ry="6" fill="#6B7586" opacity=".8"/>' +
        '<circle cx="110" cy="16" r="17" fill="url(#hgKnobG)" stroke="#6E0A06" stroke-width="2.4"/>' +
        '<ellipse cx="104" cy="9" rx="6" ry="4" fill="#FFFFFF" opacity=".75"/>' +
        '</svg></span>';
      bell.innerHTML = baseSvg + domeSvg;
      bell.appendChild(el('span', 'bell-gloss'));
      NB.press(bell, function () {
        if (view.phase !== 'playing') return;
        if (me !== null && me !== undefined && players[me] && players[me].out) return;
        if (pend && !gateOpen) return;
        if (ui._ringAt && (Date.now() - ui._ringAt) < 160) return;
        ui._ringAt = Date.now();
        /* Optimistic: pointerdown 즉시(0ms) 앞발 슬랩 + 벨 눌림 + 서버 요청 병렬 전송 */
        bell.classList.remove('ringing');
        void bell.offsetWidth;
        bell.classList.add('ringing', 'pressed');
        try { ctx.sfx('bell'); } catch (e0) {}
        startSlap(me, { ok: null });
        ctx.send({ type: 'ring', expected_rev: view.tableRev, round: view.round, reveal_ms: pend ? pend.revealAtMs : 0 });
      });
      bellWrap.appendChild(bell);
      /* 턴 타이머: 중앙 벨 바로 아래 (room.js tickTimer 가 매 120ms 갱신) — bell 바로 다음 자식 유지 */
      if (view.phase === 'playing') {
        var clock = el('span', 'halli-clock', '⏳ –');
        clock.id = 'halli-clock';
        if (view.deadline) {
          clock.textContent = '⏳ ' + Math.max(0, Math.ceil(view.deadline - NB.estServerNow())) + 's';
        }
        bellWrap.appendChild(clock);
      }
      if (view.phase === 'playing' && hasFive && gateSeat < 0) bellWrap.appendChild(el('span', 'bell-hint hot', T.halli.now));
      if (fsRes) bellWrap.appendChild(el('span', 'bell-hint bad halli-fs', T.halli.falseStart || '부정 출발!'));
      if (resFresh) {
        var rline = el('div', 'bell-result ' + (bellRes.ok ? 'ok' : 'bad'));
        var rtext = bellRes.ok
          ? (T.halli.gainPrefix + bellRes.got + T.halli.cardUnit + (bellRes.combo >= 2 ? ' x' + bellRes.combo : ''))
          : (T.halli.obellPrefix + bellRes.paid + T.halli.cardUnit);
        if (typeof bellRes.reactionMs === 'number') {
          var wseat = bellRes.seat;
          var wname = (wseat !== null && wseat !== undefined && players[wseat]) ? players[wseat].name : '';
          rtext += ' · ' + (wname ? wname + ' ' : '') + (bellRes.reactionMs / 1000).toFixed(2) + '초';
        }
        rline.appendChild(el('span', 'br-main', rtext));
        wrap.appendChild(rline);
      }
      var turnP = view.turn !== null && view.turn !== undefined ? players[view.turn] : null;
      if (view.phase === 'playing' && turnP && view.turn !== me) {
        var thinkEl = NB.toy.thinking(el, (turnP.bot || turnP.auto) ? 'think' : 'wait');
        thinkEl.classList.add('hg-thinkbar');
        wrap.appendChild(thinkEl);
      }
      scene.appendChild(bellWrap);

      /* ---- 내 자리(하단 중앙, 뒷모습 오버더숄더) ---- */
      var meP = me !== null && me !== undefined ? players[me] : null;
      function doFlip() {
        if (view.phase !== 'playing' || view.turn !== me) return;
        if (!meP || meP.out || meP.deck <= 0) return;
        if (pend && !gateOpen) return;
        if (ui._optFlip && (Date.now() - ui._optFlip.at) < 1500) return;
        ui._optFlip = { at: Date.now(), rev: view.tableRev };
        try { ctx.sfx('flip'); } catch (e0) {}
        /* pointerdown 즉시: 손이 덱으로 미끄러져 카드를 집어 든다 (서버 응답 전 낙관적) */
        try { startCardAnim(me, null); } catch (eC) {}
        ctx.send({ type: 'flip' });
        if (ctx.rerender) ctx.rerender();
      }
      if (meP) {
        var canPlay = myTurn && !meP.out && meP.deck > 0;
        var myBub = NB.toy.actOf(ui, me, roundKey);
        var meSeat = el('div', 'tt-seat tt-me halli-me' + (meP.isTurn ? ' turn' : '') + (meP.out ? ' out' : ''));
        if (myBub) meSeat.appendChild(NB.toy.bubbleFor(el, myBub, 'hlbm'));
        /* 내 뒷모습 피규어 */
        var mePal = seatPalette(me);
        var meFig = el('div', 'hg-mefig');
        var meBreath = el('div', 'hg-mebreath');
        meBreath.innerHTML = meBackSvg(mePal);
        meFig.appendChild(meBreath);
        meSeat.appendChild(meFig);
        refs.figs[me] = meFig;
        refs.lean[me] = meBreath;

        var meRow = el('div', 'halli-me-row');
        var deckLayers = meP.deck >= 10 ? 3 : (meP.deck >= 4 ? 2 : (meP.deck >= 2 ? 1 : 0));
        var deckBtn = el(canPlay ? 'button' : 'div', 'halli-deck' + (meP.deck <= 0 ? ' empty-deck' : '') +
          (deckLayers ? ' stack-' + deckLayers : '') + (canPlay ? ' playable' : ''));
        if (canPlay) {
          deckBtn.type = 'button';
          deckBtn.setAttribute('aria-label', T.halli.flipAria);
          NB.press(deckBtn, doFlip);
        }
        if (meP.deck > 0) {
          var back = el('div', 'halli-card-back');
          back.appendChild(bellBackMark());
          deckBtn.appendChild(back);
          var meDeckFx = deckFxOf(me, meP.deck);
          deckBtn.appendChild(el('span', 'halli-deckcnt' + (meDeckFx ? ' pop' : ''), String(meP.deck)));
        } else {
          deckFxOf(me, 0);
          deckBtn.appendChild(el('span', 'hcd-empty', '0'));
        }
        meRow.appendChild(deckBtn);
        meRow.appendChild(el('div', 'halli-flip-arrow' + (canPlay ? ' active' : ''), '›'));
        var mySlot = el('div', 'halli-pile-slot halli-my-top');
        var mySig = meP.top ? (meP.top[0] + meP.top[1] + ':' + meP.pile) : '';
        var myFresh = flipAnimOn && (!!(flips[me]) || (!!mySig && !!prevTop.me && prevTop.me !== mySig));
        if (gateSeat === me) {
          var myPendTop = el('div', 'halli-top pending-flip');
          myPendTop.appendChild(bellBackMark());
          mySlot.appendChild(myPendTop);
          refs.cardTops[me] = myPendTop;
        } else if (optFlip) {
          var optCard = el('div', 'halli-top ' + (flipAnimOn ? 'flip3d ' : 'pending-flip ') + 'halli-opt');
          optCard.appendChild(bellBackMark());
          mySlot.appendChild(optCard);
          refs.cardTops[me] = optCard;
        } else if (meP.top) {
          var myTilt = ((meP.pile * 7) % 7) - 3;
          var myTop = el('div', 'halli-top' + (meP.pile >= 2 ? ' pile-' + (meP.pile >= 6 ? 2 : 1) : '') + (myFresh ? ' flip3d' : ''));
          myTop.style.setProperty('--tilt', myTilt + 'deg');
          myTop.appendChild(faceEl(meP.top));
          mySlot.appendChild(myTop);
          refs.cardTops[me] = myTop;
        } else {
          var myEmp = el('div', 'halli-top empty-top', meP.out ? T.common.out : '');
          mySlot.appendChild(myEmp);
          refs.cardTops[me] = myEmp;
        }
        prevTop.me = mySig;
        meRow.appendChild(mySlot);
        meSeat.appendChild(meRow);
        refs.decks[me] = deckBtn;
        refs.cardSlots[me] = mySlot;
        refs.cardTilt[me] = 0;
        /* 내 이름표(작게) */
        meSeat.appendChild(NB.toy.plate(el, meP, me, { isMe: true, sub: meP.deck + '장' }));
        decorateCount(meSeat, me, meP.deck, meP.out, meP.combo || 0);
        if (resFresh && bellRes && bellRes.seat === me) {
          if (bellRes.ok) {
            var mgain = el('div', 'halli-gain');
            for (var mg = 0; mg < 3; mg++) mgain.appendChild(el('i', 'hg-card'));
            mgain.appendChild(el('span', 'hg-num', '+' + (bellRes.got || 0)));
            meSeat.appendChild(mgain);
          } else {
            meSeat.appendChild(el('span', 'halli-pay-chip', '-' + bellRes.paid));
          }
        }
        seatEls[me] = meSeat;
        scene.appendChild(meSeat);
      }
      if (ui._flips && gateSeat < 0) ui._flips = {};
      refs.seatEls = seatEls;
      refs.scene = scene;
      refs.stage = stg.stage;
      refs.wrap = wrap;
      refs.bellEl = bell;
      refs.clock = view.phase === 'playing' ? document.getElementById('halli-clock') : null;

      /* ---- 상단 미니 HUD: 뒤로가기 · 코인 · 규칙 ---- */
      var top = el('div', 'hg-top');
      var backBtn = el('button', 'hg-rbtn hg-back');
      backBtn.type = 'button';
      backBtn.setAttribute('aria-label', '나가기');
      backBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4.5 L7.5 12 L15 19.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      NB.press(backBtn, function () {
        if (NB.confirmLeave) NB.confirmLeave();
        else { var gb = document.getElementById('btn-game-back'); if (gb) gb.click(); }
      });
      top.appendChild(backBtn);
      var coins = (NB.profile && NB.profile.coins) || 0;
      var coinPill = el('div', 'hg-coin');
      coinPill.innerHTML = '<i class="hg-coin-ico" aria-hidden="true"></i><b>' + String(coins).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '</b>';
      top.appendChild(coinPill);
      var gearBtn = el('button', 'hg-rbtn hg-gear');
      gearBtn.type = 'button';
      gearBtn.setAttribute('aria-label', '할리갈리 규칙');
      gearBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6zm8.2 3.8c0 .5 0 1-.1 1.5l2 1.4-1.9 3.3-2.3-.9c-.8.6-1.6 1.1-2.5 1.4L15 20.6H9l-.4-2.3c-.9-.3-1.7-.8-2.5-1.4l-2.3.9-1.9-3.3 2-1.4a9 9 0 0 1 0-3l-2-1.4 1.9-3.3 2.3.9c.8-.6 1.6-1.1 2.5-1.4L9 3.2h6l.4 2.3c.9.3 1.7.8 2.5 1.4l2.3-.9 1.9 3.3-2 1.4c.1.4.1.9.1 1.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
      NB.press(gearBtn, openRules);
      top.appendChild(gearBtn);
      wrap.appendChild(top);

      /* ---- 내 차례 안내 칩 ---- */
      if (view.phase === 'playing') {
        var chip = el('div', 'hg-turn' + (myTurn ? ' mine' : ''));
        if (myTurn) chip.appendChild(el('span', 'hg-turn-txt', '내 차례! 덱을 탭!'));
        else if (turnP) chip.appendChild(el('span', 'hg-turn-txt', '상대 차례 · ' + (turnP.name || '')));
        if (chip.firstChild) wrap.appendChild(chip);
      }

      /* ---- 정벨/오벨 카드 비행 연출 (카드가 승자 자리로 곡선으로 날아간다) ---- */
      if (ui._fly && !ui._fly.rendered && (Date.now() - ui._fly.at) < 1400) {
        var fly = ui._fly;
        fly.rendered = true;
        var layer = el('div', 'halli-fly-layer halli-fly-' + fly.kind + (fly.kind === 'hit' ? ' halli-fly-zung' : ' halli-fly-obell'));
        function flyOffset(seat) {
          var node = seatEls[seat];
          if (node && node.getBoundingClientRect && scene.getBoundingClientRect) {
            var nr = node.getBoundingClientRect(), sr2 = scene.getBoundingClientRect();
            if (nr && sr2 && nr.width && sr2.width) {
              return { x: (nr.left + nr.width / 2) - (sr2.left + sr2.width / 2),
                       y: (nr.top + nr.height * 0.46) - (sr2.top + sr2.height / 2) };
            }
          }
          return seatOffset(posOf[seat] || 'center');
        }
        var fi = 0;
        fly.from.forEach(function (fs) {
          var fpos = flyOffset(fs);
          fly.to.forEach(function (ts) {
            var tpos = flyOffset(ts);
            var count = NB.clamp(fly.kind === 'hit' ? fly.from.length + 1 : 2, 1, 3);
            for (var c = 0; c < count; c++) {
              var cardEl = el('i', 'halli-fly-card');
              cardEl.style.setProperty('--sx', fpos.x + 'px');
              cardEl.style.setProperty('--sy', fpos.y + 'px');
              cardEl.style.setProperty('--dx', (tpos.x - fpos.x) + 'px');
              cardEl.style.setProperty('--dy', (tpos.y - fpos.y) + 'px');
              cardEl.style.setProperty('--rot', ((fi * 17) % 24 - 12) + 'deg');
              cardEl.style.setProperty('--d', (fi * 0.05) + 's');
              cardEl.style.setProperty('--arc', (34 + (fi % 3) * 12) + 'px');
              layer.appendChild(cardEl);
              fi++;
            }
          });
        });
        if (fi > 0) scene.appendChild(layer);
      }

      /* ---- 하단 조작 바: 카드 뒤집기 (벨 버튼은 없다 — 중앙 벨 하나뿐) ---- */
      if (view.phase === 'playing') {
        var row = el('div', 'halli-ctrl');
        var flip = NB.btn.make(T.halli.flip, 'btn ghost halli-flip-btn', { disabled: !canPlay, onClick: doFlip });
        row.appendChild(flip);
        controls.appendChild(row);
      }

      /* ---- 렌더 후처리: 카메라 피트 + 애니메이션 트리거 ---- */
      try { afterRender(view, ctx, refs); } catch (eAR) { if (window.console && console.warn) console.warn('halli afterRender', eAR); }
      if (!HG.resizeBound && typeof window !== 'undefined' && window.addEventListener) {
        HG.resizeBound = true;
        window.addEventListener('resize', function () {
          if (HG.refs && HG.refs.stage) { try { fitCam(HG.refs); } catch (eRS) {} }
        });
      }
    },
  };
})();
