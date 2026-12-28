/* 미니멀 테이블 — 쿼리도 (Quoridor) 9x9 · 따뜻한 우드 토이 보드 (v1.5)
   - 입체 메이플/월넛 9×9 체크 원목 보드 + 목재 프레임 + 음각 홈 + 파스텔 나무 블록 벽(코랄·민트·라벤더·버터)
   - 동그란 돌 대신 귀여운 토이 동물 피규어 말(곰·토끼·고양이·병아리 SVG, 플레이어별 고유 파스텔 색 + 입체 음영)
   - 말을 옮길 때마다 글/말풍선을 띄우지 않는다 — 부드러운 말 이동 트윈만. 누르는 즉시(Optimistic) 이동. */
(function () {
  'use strict';
  var NB = window.NB;
  var GAMES = (window.GAMES = window.GAMES || {});
  var T = NB.TEXT;
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* 동물 피규어 말 4종: 곰 · 토끼 · 고양이 · 병아리 (플레이어별 고유 파스텔 색) */
  var PAWNS = [
    { animal: 'bear', ko: T.quoridor.animals.bear, main: '#F4A189', dark: '#D97B62', light: '#FFE0D6', ink: '#6B3F30' },
    { animal: 'bunny', ko: T.quoridor.animals.bunny, main: '#B9B4F0', dark: '#8A82D6', light: '#ECEAFD', ink: '#4B4580' },
    { animal: 'cat', ko: T.quoridor.animals.cat, main: '#8FD9C0', dark: '#5FB79B', light: '#D9F6EC', ink: '#2F6A59' },
    { animal: 'chick', ko: T.quoridor.animals.chick, main: '#F6DE8E', dark: '#D2AD47', light: '#FDF3CF', ink: '#7A5B14' },
  ];

  /* 파스텔 나무 블록 벽 색 (초안처럼 세이지 · 버터 · 코랄 · 라벤더) */
  var WALLS = [
    { main: '#A9C79A', dark: '#7FA671', light: '#DCEFD2' },
    { main: '#EAD28A', dark: '#C9AA4E', light: '#FBF1CC' },
    { main: '#F29A8E', dark: '#CE6F65', light: '#FFD9D3' },
    { main: '#B9B4F0', dark: '#8A82D6', light: '#E8E5FC' },
  ];
  var WOOD = {
    day: { frame: '#B98456', frameHi: '#D9A36C', frameLo: '#8C5A32', cellL: '#F6DFB8', cellD: '#ECCB98', grain: '#A66F3E', groove: '#8C5A32' },
    sunset: { frame: '#B47B4B', frameHi: '#D69E68', frameLo: '#875632', cellL: '#F7D9A8', cellD: '#EBC28E', grain: '#A2693A', groove: '#845430' },
    night: { frame: '#6A5C86', frameHi: '#8F7FAE', frameLo: '#4C4166', cellL: '#E8DBCC', cellD: '#D3BFAE', grain: '#8A7370', groove: '#5A4A60' },
  };

  function isGoal(r, c, goal) {
    if (goal === 'row0') return r === 0;
    if (goal === 'row8') return r === 8;
    if (goal === 'col8') return c === 8;
    if (goal === 'col0') return c === 0;
    return false;
  }
  function edgeOpen(wh, wv, r, c, dr, dc) {
    if (dr === 1) {
      if (r >= 8) return false;
      return !(has(wh, r * 8 + c) || (c > 0 && has(wh, r * 8 + c - 1)));
    }
    if (dr === -1) {
      if (r <= 0) return false;
      var rr = r - 1;
      return !(has(wh, rr * 8 + c) || (c > 0 && has(wh, rr * 8 + c - 1)));
    }
    if (dc === 1) {
      if (c >= 8) return false;
      return !(has(wv, r * 8 + c) || (r > 0 && has(wv, (r - 1) * 8 + c)));
    }
    if (dc === -1) {
      if (c <= 0) return false;
      var cc = c - 1;
      return !(has(wv, r * 8 + cc) || (r > 0 && has(wv, (r - 1) * 8 + cc)));
    }
    return false;
  }
  function bfsDist(wh, wv, sr, sc, goal) {
    if (isGoal(sr, sc, goal)) return 0;
    var seen = {};
    seen[sr * 9 + sc] = 1;
    var q = [[sr, sc, 0]];
    var head = 0;
    while (head < q.length) {
      var cur = q[head++];
      for (var k = 0; k < 4; k++) {
        var nr = cur[0] + DIRS[k][0], nc = cur[1] + DIRS[k][1];
        if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
        var key = nr * 9 + nc;
        if (seen[key]) continue;
        if (!edgeOpen(wh, wv, cur[0], cur[1], DIRS[k][0], DIRS[k][1])) continue;
        if (isGoal(nr, nc, goal)) return cur[2] + 1;
        seen[key] = 1;
        q.push([nr, nc, cur[2] + 1]);
      }
    }
    return -1;
  }
  function toSet(arr) {
    var s = {};
    (arr || []).forEach(function (v) { s[v] = 1; });
    return s;
  }
  function has(setObj, v) { return !!setObj[v]; }

  /* ---------- v1.9.3 — 1인칭 뷰 회전: 내 진영(출발선)이 항상 화면 아래, 목표선이 위로 ----------
     rot: 0 = 그대로 · 180 = 위아래·좌우 반전 · 270 = 반시계 90°(좌→하) · 90 = 시계 90°(우→하) */
  function quorRotOf(view, me) {
    if (me === null || me === undefined || !view || !view.players || !view.players[me]) return 0;
    var g = view.players[me].goal;
    if (g === 'row8') return 180;
    if (g === 'col8') return 270;
    if (g === 'col0') return 90;
    return 0;
  }
  /* 서버 칸(0..8) → 화면 칸 */
  function rotCell(rot, r, c) {
    if (rot === 180) return [8 - r, 8 - c];
    if (rot === 270) return [8 - c, r];
    if (rot === 90) return [c, 8 - r];
    return [r, c];
  }
  /* 화면 칸 → 서버 칸 (rotCell 의 역변환) */
  function invCell(rot, vr, vc) {
    if (rot === 180) return [8 - vr, 8 - vc];
    if (rot === 270) return [vc, 8 - vr];
    if (rot === 90) return [8 - vc, vr];
    return [vr, vc];
  }
  /* 서버 벽 슬롯(0..7 모서리) → 화면 벽 { o, r, c } — 90°/270° 회전에서는 가로↔세로가 바뀐다 */
  function rotWall(rot, o, r, c) {
    if (rot === 180) return { o: o, r: 7 - r, c: 7 - c };
    if (rot === 270) return { o: o === 'h' ? 'v' : 'h', r: 7 - c, c: r };
    if (rot === 90) return { o: o === 'h' ? 'v' : 'h', r: c, c: 7 - r };
    return { o: o, r: r, c: c };
  }
  /* 화면 벽 슬롯 → 서버 벽 슬롯 = 반대 방향 회전 */
  function invRotWall(rot, o, r, c) { return rotWall((360 - rot) % 360, o, r, c); }
  /* 화면 교차점 슬롯(0..7) → 서버 벽 슬롯 (H·V 가 같은 중심을 쓰므로 방향 무관) */
  function invSlot(rot, vh, vw) {
    if (rot === 180) return [7 - vh, 7 - vw];
    if (rot === 270) return [vw, 7 - vh];
    if (rot === 90) return [7 - vw, vh];
    return [vh, vw];
  }
  /* 서버 목표선(goal) → 화면 기준 목표선 */
  function rotGoal(rot, goal) {
    if (rot === 180) return { row0: 'row8', row8: 'row0', col0: 'col8', col8: 'col0' }[goal] || goal;
    if (rot === 270) return { row0: 'row8', row8: 'row0', col0: 'col0', col8: 'col8' }[goal] || goal;
    if (rot === 90) return { row0: 'col8', row8: 'col0', col0: 'row0', col8: 'row8' }[goal] || goal;
    return goal;
  }

  /* 벽을 놓을 수 없는 이유 — null 이면 합법. 서버 game_quoridor.wall_legal 과 완전히 같은 규칙
     (범위 · 겹침 · 십자 교차 · 어떤 플레이어의 길도 완전히 막을 수 없음). */
  function wallLegalWhy(view, o, r, c) {
    if (r < 0 || r > 7 || c < 0 || c > 7) return T.quoridor.emptyBoard;
    var wh = toSet(view.wh), wv = toSet(view.wv);
    var idx = r * 8 + c;
    if (o === 'h') {
      if (has(wh, idx)) return T.quoridor.occupied;
      if (has(wv, idx)) return T.quoridor.cross;
      if ((c > 0 && has(wh, r * 8 + c - 1)) || (c < 7 && has(wh, r * 8 + c + 1))) return T.quoridor.overlap;
      wh[idx] = 1;
    } else if (o === 'v') {
      if (has(wv, idx)) return T.quoridor.occupied;
      if (has(wh, idx)) return T.quoridor.cross;
      if ((r > 0 && has(wv, (r - 1) * 8 + c)) || (r < 7 && has(wv, (r + 1) * 8 + c))) return T.quoridor.overlap;
      wv[idx] = 1;
    } else {
      return T.quoridor.dirError;
    }
    for (var i = 0; i < view.players.length; i++) {
      var p = view.players[i];
      if (bfsDist(wh, wv, p.r, p.c, p.goal) < 0) return T.quoridor.blocked;
    }
    return null;
  }
  GAMES._quorWallLegalWhy = wallLegalWhy;
  GAMES._quorSlotFromPoint = function (x, y) {
    var c = Math.round(x / 100) - 1;
    var r = Math.round(y / 100) - 1;
    if (c < 0) c = 0; else if (c > 7) c = 7;
    if (r < 0) r = 0; else if (r > 7) r = 7;
    return { r: r, c: c };
  };

  function distsWithWall(view, pv) {
    var wh = toSet(view.wh), wv = toSet(view.wv);
    var idx = pv.r * 8 + pv.c;
    if (pv.o === 'h') wh[idx] = 1; else wv[idx] = 1;
    return view.players.map(function (p) { return bfsDist(wh, wv, p.r, p.c, p.goal); });
  }

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return [128, 128, 128];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(hex, target, t) {
    var a = hexToRgb(hex), b = typeof target === 'string' ? hexToRgb(target) : target;
    var r = Math.round(a[0] + (b[0] - a[0]) * t), g = Math.round(a[1] + (b[1] - a[1]) * t), bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }

  /* 파스텔 나무 블록 벽 (입체: 윗면 하이라이트 + 옆면 두께 + 바닥 그림자) */
  function wall3D(o, r, c, kind, seat) {
    var W = WALLS[(seat || 0) % 4];
    var main = W.main, hi = mixHex(main, '#ffffff', 0.45), lo = W.dark, deep = mixHex(main, '#3a2418', 0.5);
    var s = '';
    var last = kind === 'last';
    if (o === 'h') {
      var x = c * 100 + 12, y = (r + 1) * 100 - 7;
      if (kind === 'ghost') {
        s += '<g class="q-ghost">';
        s += '<rect class="q-block-shadow" x="' + (x + 2) + '" y="' + (y + 9) + '" width="176" height="13" rx="6.5" fill="rgba(60,30,10,.22)"/>';
        s += '<rect x="' + x + '" y="' + (y + 4) + '" width="176" height="13" rx="6.5" fill="' + lo + '" fill-opacity=".62"/>';
        s += '<rect x="' + x + '" y="' + y + '" width="176" height="13" rx="6.5" fill="' + main + '" fill-opacity=".72" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="7 5"/>';
        s += '<rect x="' + (x + 8) + '" y="' + (y + 2) + '" width="160" height="3" rx="1.5" fill="rgba(255,255,255,.75)"/>';
        s += '</g>';
        return s;
      }
      if (last) s += '<rect class="q-last-glow" x="' + (x - 5) + '" y="' + (y - 6) + '" width="186" height="30" rx="15" fill="' + main + '" opacity=".28"/>';
      s += '<rect class="q-block-shadow" x="' + (x + 2) + '" y="' + (y + 7) + '" width="176" height="14" rx="7" fill="rgba(60,30,10,.26)"/>';
      s += '<rect x="' + x + '" y="' + (y + 4) + '" width="176" height="14" rx="7" fill="' + lo + '"/>';
      s += '<rect x="' + x + '" y="' + y + '" width="176" height="14" rx="7" fill="' + main + '"/>';
      s += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="174" height="11" rx="5.5" fill="url(#qgWallH)"/>';
      s += '<rect x="' + (x + 9) + '" y="' + (y + 2.4) + '" width="158" height="3" rx="1.5" fill="rgba(255,255,255,.7)"/>';
      s += '<rect x="' + (x + 9) + '" y="' + (y + 10) + '" width="158" height="2.2" rx="1.1" fill="' + deep + '" opacity=".35"/>';
      return s;
    }
    var vx = (c + 1) * 100 - 7, vy = r * 100 + 12;
    if (kind === 'ghost') {
      s += '<g class="q-ghost">';
      s += '<rect class="q-block-shadow" x="' + (vx + 9) + '" y="' + (vy + 2) + '" width="13" height="176" rx="6.5" fill="rgba(60,30,10,.22)"/>';
      s += '<rect x="' + (vx + 4) + '" y="' + vy + '" width="13" height="176" rx="6.5" fill="' + lo + '" fill-opacity=".62"/>';
      s += '<rect x="' + vx + '" y="' + vy + '" width="13" height="176" rx="6.5" fill="' + main + '" fill-opacity=".72" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="7 5"/>';
      s += '<rect x="' + (vx + 2) + '" y="' + (vy + 8) + '" width="3" height="160" rx="1.5" fill="rgba(255,255,255,.75)"/>';
      s += '</g>';
      return s;
    }
    if (last) s += '<rect class="q-last-glow" x="' + (vx - 6) + '" y="' + (vy - 5) + '" width="30" height="186" rx="15" fill="' + main + '" opacity=".28"/>';
    s += '<rect class="q-block-shadow" x="' + (vx + 7) + '" y="' + (vy + 2) + '" width="14" height="176" rx="7" fill="rgba(60,30,10,.26)"/>';
    s += '<rect x="' + (vx + 4) + '" y="' + vy + '" width="14" height="176" rx="7" fill="' + lo + '"/>';
    s += '<rect x="' + vx + '" y="' + vy + '" width="14" height="176" rx="7" fill="' + main + '"/>';
    s += '<rect x="' + (vx + 1) + '" y="' + (vy + 1) + '" width="11" height="174" rx="5.5" fill="url(#qgWallV)"/>';
    s += '<rect x="' + (vx + 2.4) + '" y="' + (vy + 9) + '" width="3" height="158" rx="1.5" fill="rgba(255,255,255,.7)"/>';
    s += '<rect x="' + (vx + 10) + '" y="' + (vy + 9) + '" width="2.2" height="158" rx="1.1" fill="' + deep + '" opacity=".35"/>';
    return s;
  }

  function goalBand(goal, seat) {
    var c = PAWNS[seat % 4].main;
    var s = '';
    if (goal === 'row0') {
      s += '<rect x="16" y="16" width="868" height="98" rx="20" fill="' + c + '" opacity=".14"/>';
      s += '<rect class="q-goal-line" x="26" y="20" width="848" height="12" rx="6" fill="' + c + '"/>';
    } else if (goal === 'row8') {
      s += '<rect x="16" y="786" width="868" height="98" rx="20" fill="' + c + '" opacity=".14"/>';
      s += '<rect class="q-goal-line" x="26" y="868" width="848" height="12" rx="6" fill="' + c + '"/>';
    } else if (goal === 'col8') {
      s += '<rect x="786" y="16" width="98" height="868" rx="20" fill="' + c + '" opacity=".14"/>';
      s += '<rect class="q-goal-line" x="868" y="26" width="12" height="848" rx="6" fill="' + c + '"/>';
    } else if (goal === 'col0') {
      s += '<rect x="16" y="16" width="98" height="868" rx="20" fill="' + c + '" opacity=".14"/>';
      s += '<rect class="q-goal-line" x="20" y="26" width="12" height="848" rx="6" fill="' + c + '"/>';
    }
    return s;
  }

  /* 상단 벽 수 아이콘 옆 미니 동물 얼굴 */
  function headSvg(seat) {
    var P = PAWNS[seat % 4];
    var ears = '';
    if (P.animal === 'bunny') {
      ears = '<ellipse cx="11" cy="6" rx="4" ry="9" fill="' + P.main + '"/><ellipse cx="29" cy="6" rx="4" ry="9" fill="' + P.main + '"/>';
    } else if (P.animal === 'cat') {
      ears = '<path d="M6 14 L8 2 L17 10 Z" fill="' + P.main + '"/><path d="M34 14 L32 2 L23 10 Z" fill="' + P.main + '"/>';
    } else if (P.animal === 'chick') {
      ears = '<path d="M17 6 Q20 0 24 5 Q21 6 22 9 Z" fill="' + P.dark + '"/>';
    } else {
      ears = '<circle cx="8" cy="11" r="6" fill="' + P.main + '"/><circle cx="32" cy="11" r="6" fill="' + P.main + '"/>';
    }
    return '<svg viewBox="0 0 40 40" class="hud-head" aria-hidden="true">' + ears +
      '<circle cx="20" cy="21" r="13" fill="' + P.main + '" stroke="' + P.dark + '" stroke-width="1.5"/>' +
      '<circle cx="15" cy="20" r="1.9" fill="#3B2A22"/><circle cx="25" cy="20" r="1.9" fill="#3B2A22"/>' +
      (P.animal === 'chick' ? '<path d="M17 24 L23 24 L20 28 Z" fill="#F0A33C"/>' : '<path d="M16.5 25 Q20 28 23.5 25" fill="none" stroke="' + P.ink + '" stroke-width="1.6" stroke-linecap="round"/>') +
      '</svg>';
  }

  /* 귀여운 토이 동물 피규어 말 SVG 조각 (cx, cy = 칸 중심 100단위 좌표) */
  function pawnGroup(seat, cx, cy, active, mv) {
    var P = PAWNS[seat % 4];
    var main = P.main, dark = P.dark, light = P.light, ink = P.ink;
    var g = '<g class="q-pawn-pos" transform="translate(' + cx + ',' + cy + ')">';
    g += '<g class="q-pawn-animal q-animal-' + P.animal + ' q-seat-' + seat + (active ? ' active' : '') + (mv ? ' q-moved' : '') + '"' +
      (mv ? ' style="--mx:' + mv.mx + 'px;--my:' + mv.my + 'px"' : '') + ' data-animal="' + P.animal + '">';
    g += '<ellipse cx="4" cy="31" rx="27" ry="10" fill="url(#qgSh)"/>';
    if (active) g += '<circle class="q-turn-ring" cx="0" cy="4" r="40" fill="none" stroke="' + main + '" stroke-width="4.5" stroke-dasharray="10 7" opacity=".9"/>';
    if (P.animal === 'bear') {
      g += '<circle cx="-17" cy="-20" r="10.5" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5"/>';
      g += '<circle cx="-17" cy="-20" r="5.4" fill="' + light + '"/>';
      g += '<circle cx="17" cy="-20" r="10.5" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5"/>';
      g += '<circle cx="17" cy="-20" r="5.4" fill="' + light + '"/>';
    } else if (P.animal === 'bunny') {
      g += '<ellipse cx="-11" cy="-33" rx="6.5" ry="17" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5" transform="rotate(-9 -11 -33)"/>';
      g += '<ellipse cx="-11" cy="-32" rx="3" ry="11" fill="' + light + '" transform="rotate(-9 -11 -32)"/>';
      g += '<ellipse cx="11" cy="-33" rx="6.5" ry="17" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5" transform="rotate(9 11 -33)"/>';
      g += '<ellipse cx="11" cy="-32" rx="3" ry="11" fill="' + light + '" transform="rotate(9 11 -32)"/>';
    } else if (P.animal === 'cat') {
      g += '<path d="M-22 -12 L-20 -34 Q-19 -37 -16 -34 L-4 -22 Z" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5" stroke-linejoin="round"/>';
      g += '<path d="M-17 -19 L-16 -30 L-8 -23 Z" fill="' + light + '"/>';
      g += '<path d="M22 -12 L20 -34 Q19 -37 16 -34 L4 -22 Z" fill="' + main + '" stroke="' + dark + '" stroke-width="1.5" stroke-linejoin="round"/>';
      g += '<path d="M17 -19 L16 -30 L8 -23 Z" fill="' + light + '"/>';
    } else {
      /* 병아리: 머리 위 깃털 + 노란 부리 */
      g += '<path d="M-3 -27 Q-6 -38 2 -35 Q0 -30 4 -28 Z" fill="' + dark + '"/>';
      g += '<path d="M-3 -27 Q4 -39 9 -32 Q4 -30 6 -25 Z" fill="' + main + '"/>';
    }
    /* 몸통 */
    g += '<ellipse cx="0" cy="21" rx="19" ry="13" fill="url(#qgPa' + (seat % 4) + ')" stroke="' + dark + '" stroke-width="1.6"/>';
    g += '<ellipse cx="0" cy="22" rx="10" ry="7" fill="' + light + '" opacity=".9"/>';
    /* 머리 */
    g += '<circle cx="0" cy="-3" r="23" fill="url(#qgPa' + (seat % 4) + ')" stroke="' + dark + '" stroke-width="1.8"/>';
    g += '<ellipse cx="-9" cy="-15" rx="7" ry="4" fill="rgba(255,255,255,.55)" transform="rotate(-24 -9 -15)"/>';
    /* 눈 */
    g += '<circle cx="-8.5" cy="-4" r="3" fill="#3B2A22"/><circle cx="-9.5" cy="-5.1" r="1" fill="#FFFFFF"/>';
    g += '<circle cx="8.5" cy="-4" r="3" fill="#3B2A22"/><circle cx="7.5" cy="-5.1" r="1" fill="#FFFFFF"/>';
    /* 볼 */
    g += '<ellipse cx="-14.5" cy="3.5" rx="4.2" ry="2.4" fill="#F58F9B" opacity=".5"/>';
    g += '<ellipse cx="14.5" cy="3.5" rx="4.2" ry="2.4" fill="#F58F9B" opacity=".5"/>';
    if (P.animal === 'chick') {
      g += '<path d="M-5 2 L5 2 L0 8 Z" fill="#F0A33C" stroke="#C97F22" stroke-width="1" stroke-linejoin="round"/>';
    } else if (P.animal === 'cat') {
      g += '<path d="M-4.5 3 Q0 7 4.5 3" fill="none" stroke="' + ink + '" stroke-width="1.8" stroke-linecap="round"/>';
      g += '<path d="M-20 2 L-27 0 M20 2 L27 0" stroke="' + ink + '" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>';
    } else {
      g += '<ellipse cx="0" cy="3.5" rx="4.6" ry="3.4" fill="' + light + '" stroke="' + dark + '" stroke-width="1"/>';
      g += '<path d="M-3.4 4.4 Q0 7.6 3.4 4.4" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-linecap="round"/>';
      g += '<circle cx="0" cy="2" r="1.5" fill="' + ink + '"/>';
    }
    g += '</g></g>';
    return g;
  }

  function buildSvg(view, ctx, ui, mePos) {
    var me = ctx.me;
    var rot = quorRotOf(view, me);
    var myTurn = view.turn === me && view.phase === 'playing';
    var meP = me !== null && me !== undefined ? view.players[me] : null;
    var W = WOOD[NB.mood] || WOOD.day;
    var ws = view.wallSeats || { h: {}, v: {} };
    var s = [];
    s.push('<svg viewBox="0 0 900 900" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + T.quoridor.boardAria + '">');
    s.push('<defs>');
    s.push('<linearGradient id="qgFrame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + W.frameHi + '"/><stop offset="0.5" stop-color="' + W.frame + '"/><stop offset="1" stop-color="' + W.frameLo + '"/></linearGradient>');
    s.push('<linearGradient id="qgCL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + mixHex(W.cellL, '#ffffff', 0.35) + '"/><stop offset="0.55" stop-color="' + W.cellL + '"/><stop offset="1" stop-color="' + mixHex(W.cellL, '#000000', 0.12) + '"/></linearGradient>');
    s.push('<linearGradient id="qgCD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + mixHex(W.cellD, '#ffffff', 0.22) + '"/><stop offset="0.55" stop-color="' + W.cellD + '"/><stop offset="1" stop-color="' + mixHex(W.cellD, '#000000', 0.16) + '"/></linearGradient>');
    s.push('<linearGradient id="qgWallH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.55)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></linearGradient>');
    s.push('<linearGradient id="qgWallV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgba(255,255,255,.55)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></linearGradient>');
    s.push('<radialGradient id="qgSh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset="0.62" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>');
    for (var di = 0; di < 4; di++) {
      var P = PAWNS[di];
      s.push('<radialGradient id="qgPa' + di + '" cx="34%" cy="26%" r="82%"><stop offset="0" stop-color="' + mixHex(P.main, '#ffffff', 0.55) + '"/><stop offset="0.55" stop-color="' + P.main + '"/><stop offset="1" stop-color="' + P.dark + '"/></radialGradient>');
    }
    s.push('</defs>');

    /* 원목 프레임 */
    s.push('<rect x="1" y="1" width="898" height="898" rx="36" fill="url(#qgFrame)"/>');
    s.push('<rect x="8" y="8" width="884" height="884" rx="30" fill="none" stroke="rgba(255,240,215,.45)" stroke-width="3"/>');
    s.push('<rect x="14" y="14" width="872" height="872" rx="24" fill="' + mixHex(W.frameLo, '#000000', 0.3) + '"/>');

    /* 9×9 체크 원목 타일 (메이플/월넛) — 음각 홈 + 베벨 */
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var lightCell = ((r + c) % 2 === 0);
        var x = c * 100, y = r * 100;
        s.push('<rect class="q-cell ' + (lightCell ? 'lc' : 'dc') + '" x="' + (x + 3) + '" y="' + (y + 3) + '" width="94" height="94" rx="12" fill="url(#' + (lightCell ? 'qgCL' : 'qgCD') + ')" stroke="' + W.groove + '" stroke-width="1.6" stroke-opacity=".45"/>');
        s.push('<rect x="' + (x + 9) + '" y="' + (y + 9) + '" width="82" height="82" rx="8" fill="none" stroke="' + W.groove + '" stroke-width="1.4" stroke-opacity=".22"/>');
        s.push('<path d="M' + (x + 16) + ' ' + (y + 15) + ' H' + (x + 84) + '" stroke="rgba(255,255,255,.42)" stroke-width="2.2" stroke-linecap="round"/>');
      }
    }

    /* 골 라인 (플레이어 색 나무 트림) */
    view.players.forEach(function (p, i) { s.push(goalBand(rotGoal(rot, p.goal), i)); });

    /* 직전 이동 표시: 부드러운 발자국 점선 (글 없음) */
    if (ui.lastMove) {
      var lm = ui.lastMove;
      var lf = rotCell(rot, lm.fr, lm.fc), lt = rotCell(rot, lm.tr, lm.tc);
      var lcol = PAWNS[lm.seat % 4].main;
      s.push('<line x1="' + (lf[1] * 100 + 50) + '" y1="' + (lf[0] * 100 + 50) + '" x2="' + (lt[1] * 100 + 50) + '" y2="' + (lt[0] * 100 + 50) + '" stroke="' + lcol + '" stroke-width="16" stroke-linecap="round" opacity=".18"/>');
      s.push('<circle cx="' + (lf[1] * 100 + 50) + '" cy="' + (lf[0] * 100 + 50) + '" r="15" fill="none" stroke="' + lcol + '" stroke-width="5" opacity=".45"/>');
    }

    /* 설치된 파스텔 나무 블록 벽 */
    (view.wh || []).forEach(function (v) {
      var r = Math.floor(v / 8), c = v % 8;
      var rw = rotWall(rot, 'h', r, c);
      var last = ui.lastWall && ui.lastWall.o === 'h' && ui.lastWall.r === r && ui.lastWall.c === c;
      var seat = (ws.h && ws.h[String(v)]) || 0;
      s.push(wall3D(rw.o, rw.r, rw.c, last ? 'last' : '', seat));
    });
    (view.wv || []).forEach(function (v) {
      var r = Math.floor(v / 8), c = v % 8;
      var rw = rotWall(rot, 'v', r, c);
      var last = ui.lastWall && ui.lastWall.o === 'v' && ui.lastWall.r === r && ui.lastWall.c === c;
      var seat = (ws.v && ws.v[String(v)]) || 1;
      s.push(wall3D(rw.o, rw.r, rw.c, last ? 'last' : '', seat));
    });

    /* 이동 가능한 칸: 나무 구슬 마커 (한 칸=원, 점프=링, 대각=마름모) */
    if (myTurn && ui.mode === 'move' && meP) {
      var mcol = PAWNS[me % 4].main;
      (view.legal || []).forEach(function (cell) {
        var vc2 = rotCell(rot, cell[0], cell[1]);
        var cx = vc2[1] * 100 + 50, cy = vc2[0] * 100 + 50;
        var dr = cell[0] - meP.r, dc = cell[1] - meP.c;
        var adr = Math.abs(dr), adc = Math.abs(dc);
        var kind = (adr + adc === 1) ? 'step' : ((dr === 0 || dc === 0) ? 'jump' : 'diag');
        s.push('<circle cx="' + cx + '" cy="' + cy + '" r="30" fill="' + mcol + '" opacity=".22"/>');
        if (kind === 'step') {
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="13" fill="' + mcol + '" stroke="#FFFDF8" stroke-width="3"/>');
        } else if (kind === 'jump') {
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="none" stroke="' + mcol + '" stroke-width="6"/>');
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="' + mcol + '"/>');
        } else {
          s.push('<rect x="' + (cx - 15) + '" y="' + (cy - 15) + '" width="30" height="30" rx="6" transform="rotate(45 ' + cx + ' ' + cy + ')" fill="none" stroke="' + mcol + '" stroke-width="6"/>');
          s.push('<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="' + mcol + '"/>');
        }
        s.push('<circle cx="' + cx + '" cy="' + cy + '" r="46" fill="rgba(0,0,0,0.001)" class="qlegal" data-act="cell" data-r="' + cell[0] + '" data-c="' + cell[1] + '"/>');
      });
    }

    /* v1.6 벽 놓기: 보드에 점·슬롯을 늘어놓지 않는다 — 반투명 나무 벽 미리보기 딱 1개만 보여 준다.
       (탭 영역은 말을 다 그린 뒤 맨 위에 깔아 둔다: 아래 '보드 탭 영역' 블록) */
    if (myTurn && ui.preview) {
      var gpv = rotWall(rot, ui.preview.o, ui.preview.r, ui.preview.c);
      s.push(wall3D(gpv.o, gpv.r, gpv.c, 'ghost', me));
    }

    /* 토이 동물 피규어 말 */
    view.players.forEach(function (p, i) {
      var pr = p.r, pc = p.c;
      if (i === me && mePos) { pr = mePos.r; pc = mePos.c; }
      var vp = rotCell(rot, pr, pc);
      var cx = vp[1] * 100 + 50, cy = vp[0] * 100 + 50;
      var mv = ui._moves && ui._moves[i] ? ui._moves[i] : null;
      s.push(pawnGroup(i, cx, cy, p.isTurn && view.phase === 'playing', mv));
    });

    /* 벽 놓기 모드: 보드 전체를 덮는 투명 탭 영역 64칸(안쪽 교차점 8×8에 1:1) — 화면에는 아무것도 그리지 않는다.
       미리보기 벽 위를 한 번 더 탭하면 같은 칸으로 잡혀 가로↔세로로 회전한다. */
    if (myTurn && (ui.mode === 'h' || ui.mode === 'v') && meP && meP.walls > 0) {
      for (var hr = 0; hr < 8; hr++) {
        for (var hc = 0; hc < 8; hc++) {
          var hx0 = hc === 0 ? 0 : hc * 100 + 50;
          var hy0 = hr === 0 ? 0 : hr * 100 + 50;
          var hw = (hc === 7 ? 900 : hc * 100 + 150) - hx0;
          var hh = (hr === 7 ? 900 : hr * 100 + 150) - hy0;
          /* 화면 교차점(hr,hc)을 서버 벽 슬롯으로 역변환해 data-r/data-c 에 싣는다 */
          var sv = invSlot(rot, hr, hc);
          s.push('<rect x="' + hx0 + '" y="' + hy0 + '" width="' + hw + '" height="' + hh +
            '" fill="rgba(0,0,0,0.001)" class="q-hit" data-act="gh" data-r="' + sv[0] + '" data-c="' + sv[1] + '"/>');
        }
      }
    }

    s.push('</svg>');
    return s.join('');
  }

  function findAct(node, box) {
    var t = node;
    while (t && t !== box && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
    if (!t || t === box) return null;
    return t;
  }

  /* v1.9.3 — 회전 변환 테스트/검증용 노출 */
  GAMES._quorRotOf = quorRotOf;
  GAMES._quorRotCell = rotCell;
  GAMES._quorInvCell = invCell;
  GAMES._quorRotWall = rotWall;
  GAMES._quorInvRotWall = invRotWall;
  GAMES._quorInvSlot = invSlot;
  GAMES._quorRotGoal = rotGoal;

  GAMES.quoridor = {
    /* 말 이동은 말풍선/피드 글을 띄우지 않는다 */
    actLabel: function () { return null; },

    init: function (ui) {
      ui.mode = 'move';
      ui.preview = null;
      ui.turnSeat = null;
      ui.lastMove = null;
      ui.lastWall = null;
      ui._prevPos = null;
      ui._prevWh = null;
      ui._prevWv = null;
      ui._optMove = null;
      ui._moves = {};
      ui._sentAt = 0;
    },

    stripExtra: function (st, p) {
      return '벽' + p.walls + ' · ' + p.dist + '칸';
    },

    render: function (view, ctx, board, controls) {
      var el = ctx.el;
      var clear = ctx.clear;
      clear(board);
      clear(controls);
      var ui = ctx.ui;
      var me = ctx.me;
      var rot = quorRotOf(view, me);
      var myTurn = view.turn === me && view.phase === 'playing';
      var meP = me !== null && me !== undefined ? view.players[me] : null;
      if (ui.turnSeat !== view.turn) {
        ui.turnSeat = view.turn;
        ui.mode = 'move';
        ui.preview = null;
      }
      if (!(ui.mode === 'h' || ui.mode === 'v')) ui.mode = 'move';
      if (ui.mode !== 'move' && (!meP || meP.walls <= 0)) { ui.mode = 'move'; ui.preview = null; }
      if (ui.mode === 'move') ui.preview = null;

      /* 서버가 알려 주는 직전 행동 */
      var la = view.lastAction || null;
      if (la) {
        if (la.type === 'move') {
          ui.lastMove = { seat: la.seat, fr: la.fr, fc: la.fc, tr: la.r, tc: la.c };
        } else if (la.type === 'wall') {
          ui.lastWall = { o: la.o, r: la.r, c: la.c };
        }
      }
      var prevPos = ui._prevPos;

      /* Optimistic 이동: 서버 응답 전에 내 말을 누른 칸으로 먼저 옮긴다 */
      var opt = ui._optMove;
      var mePos = null;
      if (opt) {
        var curMe = me !== null && me !== undefined ? view.players[me] : null;
        if (curMe && curMe.r === opt.r && curMe.c === opt.c) {
          ui._optMove = null;   /* 서버 상태가 따라잡음 */
          opt = null;
        } else if (curMe && curMe.r === opt.fr && curMe.c === opt.fc) {
          mePos = { r: opt.r, c: opt.c };
        } else {
          ui._optMove = null;
          opt = null;
        }
      }

      /* 말 이동 트윈: 이전 칸 → 새 칸 차이를 --mx/--my 로 넘겨 부드럽게 미끄러진다 */
      ui._moves = {};
      if (prevPos && prevPos.length === view.players.length) {
        view.players.forEach(function (p, i) {
          var pr = prevPos[i];
          var tr = p.r, tc = p.c;
          if (i === me && mePos) { tr = mePos.r; tc = mePos.c; }
          if (pr && (pr.r !== tr || pr.c !== tc)) {
            /* 트윈 이동량도 화면 좌표 기준으로 (회전해도 말이 화면에서 올바른 방향으로 미끄러진다) */
            var v0 = rotCell(rot, pr.r, pr.c), v1 = rotCell(rot, tr, tc);
            ui._moves[i] = { mx: (v0[1] - v1[1]) * 100, my: (v0[0] - v1[0]) * 100 };
          }
        });
      }
      ui._prevPos = view.players.map(function (p, i) {
        if (i === me && mePos) return { r: mePos.r, c: mePos.c };
        return { r: p.r, c: p.c };
      });

      /* 방금 놓인 벽 추적 (lastAction 이 없는 상태용 보조) */
      var prevWh = ui._prevWh, prevWv = ui._prevWv;
      if (!la && prevWh && prevWv) {
        (view.wh || []).forEach(function (v) {
          if (prevWh.indexOf(v) < 0) ui.lastWall = { o: 'h', r: Math.floor(v / 8), c: v % 8 };
        });
        (view.wv || []).forEach(function (v) {
          if (prevWv.indexOf(v) < 0) ui.lastWall = { o: 'v', r: Math.floor(v / 8), c: v % 8 };
        });
      }
      ui._prevWh = (view.wh || []).slice();
      ui._prevWv = (view.wv || []).slice();

      var wrap = el('div', 'quor-wrap' + (view.players.length === 2 ? ' is-2p' : ''));
      board.appendChild(wrap);

      var box = el('div', 'quor-board-box');
      box.innerHTML = buildSvg(view, ctx, ui, mePos);

      function handleAct(t) {
        if (!t) return;
        var act = t.getAttribute('data-act');
        if (act === 'cell') {
          var r = parseInt(t.getAttribute('data-r'), 10);
          var c = parseInt(t.getAttribute('data-c'), 10);
          if (ui._sentAt && (Date.now() - ui._sentAt) < 400) return;
          if (!myTurn || !meP) return;
          ui._sentAt = Date.now();
          /* Optimistic: 누르는 즉시 말 이동 사운드·진동 + 트윈 */
          try { ctx.sfx('move'); } catch (e0) {}
          try { NB.haptic(12); } catch (e1) {}
          ui._optMove = { fr: meP.r, fc: meP.c, r: r, c: c, at: Date.now() };
          ctx.send({ type: 'move', r: r, c: c });
          ctx.rerender();
        } else if (act === 'gh') {
          if (!myTurn || !meP) return;
          var gr = parseInt(t.getAttribute('data-r'), 10);
          var gc = parseInt(t.getAttribute('data-c'), 10);
          pickSlot(gr, gc);
        }
      }

      /* SVG viewBox(0~900) → 교차점 (r,c) 정확 매핑.
         H(r,c)·V(r,c) 벽의 중심은 모두 교차점 ((c+1)*100, (r+1)*100) 이다. */
      function slotFromPoint(ev) {
        var svg = box.querySelector ? box.querySelector('svg') : null;
        var rect = svg && svg.getBoundingClientRect ? svg.getBoundingClientRect() : null;
        if (!rect || !rect.width || !rect.height) return null;
        var x = (ev.clientX - rect.left) / rect.width * 900;
        var y = (ev.clientY - rect.top) / rect.height * 900;
        var vc = Math.round(x / 100) - 1;
        var vr = Math.round(y / 100) - 1;
        if (vc < 0) vc = 0; else if (vc > 7) vc = 7;
        if (vr < 0) vr = 0; else if (vr > 7) vr = 7;
        /* 화면에서 탭한 교차점 → 서버 벽 슬롯 (회전 역변환) */
        var sv = invSlot(rot, vr, vc);
        return { r: sv[0], c: sv[1] };
      }

      /* 탭한 교차점에 고른 방향(가로/세로)의 벽 미리보기를 '정확히 그 자리'에 놓는다.
         막힌 자리면 다른 곳으로 옮기지 않고 이유만 알려 준다(위치 어긋남 방지). */
      function pickSlot(r, c) {
        var o = ui.mode === 'v' ? 'v' : (ui.mode === 'h' ? 'h' : null);
        if (!o) return;
        var why = wallLegalWhy(view, o, r, c);
        if (why) {
          try { ctx.toast(why, '', 1500); } catch (e0) {}
          try { ctx.sfx('wrong'); } catch (e1) {}
          return;
        }
        ui.preview = { o: o, r: r, c: c };
        try { ctx.sfx('tap'); } catch (e2) {}
        ctx.rerender();
      }

      /* 한 번의 탭 이벤트만 처리한다 — 포인터 누름과 클릭을 함께 걸면 한 번 탭에 두 번 처리돼
         미리보기가 엉뚱한 자리로 튀는 문제가 있었다. */
      box.onclick = function (ev) {
        if (!ev) return;
        var t = findAct(ev.target, box);
        if (!t) {
          if ((ui.mode === 'h' || ui.mode === 'v') && myTurn && meP && typeof ev.clientX === 'number') {
            var sc = slotFromPoint(ev);
            if (sc) { pickSlot(sc.r, sc.c); return; }
          }
          return;
        }
        handleAct(t);
      };

      /* 상단: 남은 벽 수 아이콘 (동물 얼굴 + 🧱 숫자) — 보드 위에 */
      var hud = el('div', 'quor-hud');
      view.players.forEach(function (p, i) {
        var chip = el('span', 'hud-chip' + (p.isTurn ? ' turnc' : '') + (i === me ? ' mec' : ''));
        chip.style.setProperty('--pc', PAWNS[i % 4].main);
        chip.style.setProperty('--pcd', PAWNS[i % 4].dark);
        var hd = el('span', 'hud-head-box');
        hd.innerHTML = headSvg(i);
        chip.appendChild(hd);
        chip.appendChild(el('b', 'hud-walls', String(p.walls)));
        chip.appendChild(el('span', 'hud-brick', '🧱'));
        if (p.isTurn && view.phase === 'playing') chip.appendChild(el('span', 'hud-turn-dot'));
        hud.appendChild(chip);
      });
      wrap.appendChild(hud);
      wrap.appendChild(box);
      board.appendChild(wrap);

      /* 상대 차례 진행 인디케이터 (AI 생각 중 🤔 •••) */
      var turnP = view.turn !== null && view.turn !== undefined ? view.players[view.turn] : null;
      if (view.phase === 'playing' && turnP && view.turn !== me) {
        var th = NB.toy.thinking(el, (turnP.bot || turnP.auto) ? 'think' : 'wait');
        th.className += ' quor-think';
        box.appendChild(th);
      }

      /* controls */
      if (view.phase !== 'playing') return;
      if (!myTurn) return;

      var maxWalls = view.wallMax || (view.players.length === 2 ? 10 : 5);
      var mineWalls = meP ? meP.walls : 0;
      var wallsRow = el('div', 'quor-walls');
      wallsRow.appendChild(el('span', 'qw-label', T.quoridor.myWall));
      var pips = el('span', 'qw-pips');
      for (var wi = 0; wi < maxWalls; wi++) {
        pips.appendChild(el('i', 'qw-pip' + (wi < mineWalls ? ' on' : '')));
      }
      wallsRow.appendChild(pips);
      wallsRow.appendChild(el('b', 'qw-num', mineWalls + ' / ' + maxWalls));
      controls.appendChild(wallsRow);

      /* 하단 원목 토글 3칩: 이동 | 가로 벽 | 세로 벽 (회전 버튼 없음) */
      var modes = el('div', 'quor-modes wood-toggle');
      var modeDefs = [
        { m: 'move', label: T.quoridor.move },
        { m: 'h', label: T.quoridor.wallH },
        { m: 'v', label: T.quoridor.wallV }
      ];
      modeDefs.forEach(function (md) {
        var b = NB.btn.make(md.label, 'btn wood-tgl quor-tgl-' + md.m + (ui.mode === md.m ? ' on' : ''), {
          press: false,
          data: { mode: md.m },
          disabled: (md.m !== 'move' && (!meP || meP.walls <= 0)),
          onClick: function () {
            if (b.disabled || ui.mode === md.m) return;
            var prevMode = ui.mode;
            ui.mode = md.m;
            /* v1.9.1 — 미리보기 벽이 떠 있는 채로 가로↔세로를 바꾸면 사라지지 않고
               같은 교차점에서 즉시 회전한다. 회전한 방향에 놓을 수 없으면 지우고 이유를 알린다. */
            if (ui.preview && md.m !== 'move' && prevMode !== 'move' && prevMode !== md.m) {
              var rwhy = wallLegalWhy(view, md.m, ui.preview.r, ui.preview.c);
              if (!rwhy) {
                ui.preview = { o: md.m, r: ui.preview.r, c: ui.preview.c };
              } else {
                ui.preview = null;
                try { ctx.toast(rwhy, '', 1500); } catch (eR0) {}
              }
            } else if (md.m === 'move') {
              ui.preview = null;
            }
            try { ctx.sfx('tap'); } catch (e) {}
            ctx.rerender();
          },
        });
        b.setAttribute('aria-pressed', ui.mode === md.m ? 'true' : 'false');
        modes.appendChild(b);
      });
      controls.appendChild(modes);

      if (ui.preview) {
        var nd = distsWithWall(view, ui.preview);
        var info = el('div', 'quor-preview-info');
        /* v1.8.2 — 긴 안내 문장 대신 반투명 벽 미리보기 + 최단거리 변화 배지로만 보여 준다 */
        var badges = el('div', 'qp-badges');
        view.players.forEach(function (p, i) {
          var v = nd[i];
          var diff = (v >= 0 && p.dist >= 0) ? v - p.dist : 0;
          var badge = el('span', 'qp-badge' + (i === me ? ' me' : '') +
            (v < 0 ? ' blocked' : (diff > 0 ? ' worse' : (diff < 0 ? ' better' : ' same'))));
          var dot = el('span', 'qp-dot');
          dot.style.background = PAWNS[i % 4].main;
          badge.appendChild(dot);
          badge.appendChild(el('span', 'qp-name', PAWNS[i % 4].ko + ' ' + p.name + (i === me ? ' (나)' : '')));
          var nums = el('span', 'qp-nums');
          nums.appendChild(el('b', 'qp-before', String(p.dist)));
          nums.appendChild(el('span', 'qp-arrow', '→'));
          nums.appendChild(el('b', 'qp-after', v < 0 ? T.quoridor.cannot : String(v)));
          badge.appendChild(nums);
          if (v >= 0) badge.appendChild(el('span', 'qp-delta', diff === 0 ? T.quoridor.same : (diff > 0 ? '+' + diff + '칸' : diff + '칸')));
          badges.appendChild(badge);
        });
        info.appendChild(badges);
        controls.appendChild(info);

        /* 작고 깔끔한 바: [취소] · [놓기] */
        var bar = el('div', 'quor-wall-bar');
        var cancel = NB.btn.make(T.quoridor.cancel, 'btn ghost qw-act qw-cancel', {
          press: false,
          onClick: function () {
            ui.preview = null;
            try { ctx.sfx('tap'); } catch (e) {}
            ctx.rerender();
          },
        });
        var ok = NB.btn.make(T.quoridor.place, 'btn amber qw-act qw-ok', {
          press: false,
          aria: T.quoridor.placeAria,
          onClick: function () {
            if (ok.disabled) return;
            var pv = ui.preview;
            if (!pv) return;
            ui.preview = null;
            ok.disabled = true;
            try { ctx.sfx('wall'); } catch (e) {}
            try { NB.haptic(14); } catch (e2) {}
            ctx.send({ type: 'wall', o: pv.o, r: pv.r, c: pv.c });
          },
        });
        bar.appendChild(cancel);
        bar.appendChild(ok);
        controls.appendChild(bar);
      }
      /* v1.8.2 — 하단 긴 안내 문장(‘표시된 칸을 탭해…’) 제거: [이동 | 가로 벽 | 세로 벽] 토글과
         반투명 벽 미리보기만으로 조작을 보여 준다 */
    },
  };
})();
