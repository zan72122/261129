/* ===== scene.js : ステンドグラスの構造（すべてコードで生成する形と色） =====
   座標系：コンセプトの構図に合わせた 880×587 の設計単位（画面比に応じて外枠だけ伸びる） */
'use strict';
var Scene = (function () {
  var S = {};
  S.CW = 880; S.CH = 587;
  S.C = [440, 418];               // 虹の中心
  S.RR = [377, 356, 335, 310, 287]; // 虹の鉛線の半径（外→内）
  S.SUN = [440, 292];              // 後光の中心（お城の奥）
  S.INNER = { x0: 65, x1: 815, y1: 532 };

  /* ---------- 窓（ぬりえ対象） ---------- */
  S.WINDOWS = [
    { x0: 479.5, y0: 170, x1: 492.5, y1: 193 },  // 右奥の高い塔
    { x0: 384.5, y0: 205, x1: 397, y1: 226 },    // 左奥の塔
    { x0: 320.5, y0: 239, x1: 333.5, y1: 261 },  // 左中の塔
    { x0: 533, y0: 254, x1: 546, y1: 276 },      // 右中の塔
    { x0: 424, y0: 260, x1: 451, y1: 301, big: true }, // 天守の大窓
    { x0: 258.5, y0: 313, x1: 271.5, y1: 335 },  // 左はしの塔
    { x0: 593, y0: 311, x1: 606, y1: 333 },      // 右はしの塔
    { x0: 381.5, y0: 316, x1: 393.5, y1: 336 },  // 左小塔 上
    { x0: 381.5, y0: 343, x1: 393.5, y1: 363 },  // 左小塔 下
    { x0: 483, y0: 316, x1: 495, y1: 336 },      // 右小塔 上
    { x0: 483, y0: 343, x1: 495, y1: 363 },      // 右小塔 下
    { x0: 332.5, y0: 341, x1: 345.5, y1: 363 },  // 城壁 左
    { x0: 523.5, y0: 341, x1: 536.5, y1: 363 }   // 城壁 右
  ];
  S.WINDOWS.forEach(function (w, i) {
    w.i = i; w.id = i + 1; w.cx = (w.x0 + w.x1) / 2; w.cy = (w.y0 + w.y1) / 2;
    w.poly = U.archPoly(w.x0, w.y0, w.x1, w.y1); w.d = U.polyD(w.poly);
  });

  /* ---------- 外枠タイル色（コンセプトから採った色：c0→c1 の向き） ---------- */
  function T(m, a, b, ang) { return { m: m, a: a, b: b, ang: ang }; }
  var TC = {
    L1: T('#763026', '#83362c', '#692a20', -154), L2: T('#124974', '#155383', '#0e3e65', -161), L3: T('#5a2254', '#6a2759', '#4a1e50', -171),
    L4: T('#466a39', '#5b7a3e', '#315a34', 160), L5: T('#173472', '#194784', '#152161', 139),
    T2: T('#224589', '#274b9c', '#1e3f76', -141), T3: T('#dd8a63', '#b8534d', '#ffc079', 66), T4: T('#803e78', '#5c285d', '#a35593', 76),
    T5: T('#4093ca', '#3381bc', '#4da5d8', 86), T6: T('#f9d576', '#f6ba53', '#fcf09a', 89), T7: T('#e88d9f', '#d16b89', '#ffafb5', 103),
    T8: T('#acbb58', '#5f8339', '#faf377', 116), T9a: T('#6b3a69', '#471a4a', '#945f8d', 120), T9b: T('#8f3e53', '#6e3550', '#ae4855', 54),
    M2: T('#7e9545', '#b9c253', '#426836', -148), M3: T('#f299b6', '#ffbfcd', '#e376a2', -155), M2b: T('#ed8d71', '#fdab78', '#de726c', -169),
    R1: T('#6e315e', '#602551', '#7d3c6a', 120), R2: T('#2a2a7a', '#1f1a62', '#3a3c98', 147), R3: T('#7f8030', '#5e651e', '#9f9b41', 163),
    R4: T('#c35f63', '#a04b53', '#e57472', 179), R5: T('#4c2d7b', '#341f67', '#633b8f', 159), R6: T('#600923', '#4a0624', '#770c21', -158),
    Q1: T('#955493', '#6e3a7b', '#c072ae', 175), Q2: T('#f8895f', '#f26d52', '#ffa66c', 140), DOME: T('#419b83', '#00646d', '#8ad99c', 153),
    B1: T('#7a3456', '#8a4260', '#6a2a52', 62), B2: T('#5e1438', '#6e1a42', '#4a0f2f', 109), B3: T('#3f7036', '#4f8540', '#2c582c', 103),
    B4: T('#4a2a7a', '#5c3a94', '#371a5c', 92), B5: T('#1668ae', '#2080c6', '#0a5394', 119), B6: T('#dca636', '#fdd050', '#b87a1a', 84),
    B7: T('#d46e5e', '#f2886a', '#b25453', 61), B8: T('#8c0c1c', '#a8121e', '#6f0518', 78), B9: T('#1a2c72', '#22407f', '#121b5c', 59),
    B10: T('#7e5a1a', '#704c0f', '#8c6822', -170),
    H1: T('#d88aa8', '#e9a0b8', '#b86a8e', 120), H2: T('#4c7a3c', '#5e8a44', '#335c30', 90), H3: T('#f0a884', '#f8bc90', '#e08872', 100),
    H4: T('#5a8a4a', '#6c9a52', '#3e6e3a', 90)
  };
  S.TC = TC;

  S.frameFor = function (aspect) {
    var cw = S.CW, ch = S.CH, a0 = cw / ch;
    if (aspect >= a0) { var w = ch * aspect, ex = (w - cw) / 2; return { x0: -ex, y0: 0, x1: cw + ex, y1: ch }; }
    var h = cw / aspect, ey = h - ch; return { x0: 0, y0: -ey * 0.4, x1: cw, y1: ch + ey * 0.6 };
  };

  /* ---------- 構築用のヘルパ ---------- */
  var ops, R;
  function G(c0, c1, ang, extra) { var g = { c0: U.hex(c0), c1: U.hex(c1 === undefined ? c0 : c1), ang: ang === undefined ? 90 : ang }; if (extra) for (var k in extra) g[k] = extra[k]; return g; }
  function bbFromD(d) {
    var n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); }
    return [x0, y0, x1, y1];
  }
  S.bbFromD = bbFromD;
  function P(shape, fill, id, o) {
    o = o || {};
    var d, bb;
    if (typeof shape === 'string') { d = shape; bb = o.bb || bbFromD(d); }
    else { d = o.curvy ? U.curvyD(shape, o.curvy) : U.polyD(shape); bb = o.bb || U.bbox(shape); }
    var gbb = bb;
    (o.clip || []).forEach(function (c) { if (c.rule !== 'evenodd') bb = [Math.max(bb[0], c.bb[0]), Math.max(bb[1], c.bb[1]), Math.min(bb[2], c.bb[2]), Math.min(bb[3], c.bb[3])]; });
    if (!o.bb) gbb = bb;
    var op = {
      t: 'p', d: d, bb: bb, gbb: gbb, fill: fill, id: id || 0,
      tex: { a: (o.ta !== undefined ? o.ta + (R() - 0.5) * (o.tj === undefined ? 30 : o.tj) : R() * 180) * U.deg, s: o.ts || (0.7 + R() * 0.8), k: o.tk !== undefined ? o.tk : 0.85, v: (R() * 4) | 0, h: o.th || 0 },
      rim: o.rim !== undefined ? o.rim : 0.2, clip: o.clip, hot: o.hot, rnd: (R() * 255) | 0, bub: o.bub !== undefined ? o.bub : (R() < 0.25 ? 1 + ((R() * 3) | 0) : 0)
    };
    ops.push(op); return op;
  }
  function L(shape, w, clip, closed) {
    var d = typeof shape === 'string' ? shape : U.polyD(shape, !closed);
    ops.push({ t: 'l', d: d, w: w, clip: clip });
  }
  function clipD(d, rule) { return { d: d, rule: rule || 'nonzero', bb: rule === 'evenodd' ? null : bbFromD(d) }; }
  function circD(cx, cy, r) { return U.polyD(U.circlePoly(cx, cy, r, Math.max(24, Math.min(160, Math.round(r * 0.9))))); }
  function outsideCircle(cx, cy, r) { return clipD('M-2000,-2000L3000,-2000L3000,3000L-2000,3000Z' + circD(cx, cy, r), 'evenodd'); }
  function pick(a) { return a[(R() * a.length) | 0]; }
  function wedge(ox, oy, a0, a1, rad) {
    var p = [[ox, oy]], n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (4 * U.deg)));
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; p.push([ox + Math.cos(a) * rad, oy + Math.sin(a) * rad]); }
    return p;
  }
  function sector(cx, cy, r0, r1, a0, a1) {
    var p = [], n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / (2 * U.deg)));
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); }
    for (var j = n; j >= 0; j--) { var b = a0 + (a1 - a0) * j / n; p.push([cx + Math.cos(b) * r0, cy + Math.sin(b) * r0]); }
    return p;
  }
  function arcD(cx, cy, r, a0, a1) { // 開いた円弧（折れ線）
    var p = [], n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / (2 * U.deg)));
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return U.polyD(p, true);
  }
  function seg(x0, y0, x1, y1) { return 'M' + U.f1(x0) + ',' + U.f1(y0) + 'L' + U.f1(x1) + ',' + U.f1(y1); }

  function sat(c, k) { var h = U.rgb2hsl(U.hex(c)); return U.hsl2rgb(h[0], U.clamp(h[1] * k, 0, 1), h[2]); }
  function hueShift(c, dh, dl) { var h = U.rgb2hsl(U.hex(c)); return U.hsl2rgb(h[0] + dh, U.clamp(h[1] * 1.08, 0, 1), U.clamp(h[2] + dl, 0, 1)); }
  /* ---------- 1. 外枠・背景タイル ---------- */
  var tiles;
  function tile(rect, key, isFrame, extra) {
    var t = TC[key], id = 100 + tiles.length;
    var m = U.hex(t.m), a = sat(U.mix(m, t.a, 1.5), 1.1), b = sat(U.mix(m, t.b, 1.5), 1.1);
    var poly = U.rect(rect[0], rect[1], rect[2], rect[3]);
    var tcx = (rect[0] + rect[2]) / 2, tcy = (rect[1] + rect[3]) / 2, rad = Math.atan2(tcy - 300, tcx - 440);
    var m1 = hueShift(U.mix(a, b, 0.33), 0.02 * (R() < 0.5 ? 1 : -1), 0.025), m2 = hueShift(U.mix(a, b, 0.68), -0.018, -0.03);
    // 光源側の角をすこし明るく（逆光がにじむ）
    var hx = U.clamp(440, rect[0], rect[2]), hy = U.clamp(300, rect[1], rect[3]);
    P(poly, G(a, b, t.ang, { stops: [[0, a], [0.33, m1], [0.68, m2], [1, b]] }), id,
      { ta: rad / U.deg + (R() - 0.5) * 20, tj: 16, tk: 1.3, th: 0.1, ts: 1.0 + R() * 0.5, rim: 0.32, hot: [hx, hy, Math.max(rect[2] - rect[0], rect[3] - rect[1]) * 0.8, 0.07] });
    if (extra) extra(id);
    L(poly, 6.6, null, true);
    tiles.push({ id: id, rect: rect, key: key, frame: !!isFrame, col: m, paint: U.vivid(U.mix(m, t.b, 0.3)), cx: (rect[0] + rect[2]) / 2, cy: (rect[1] + rect[3]) / 2 });
    return id;
  }

  function gridBack(F) {
    var Ft = F.y0 + 2.5;
    var xs = [65, 156, 238.5, 330, 436, 537.5, 620.5, 690.5, 815];
    var ysL = [Ft, 87, 184.5, 300.5, 442, 532], ysR = [Ft, 155.5, 236.5, 347.5, 424, 532];
    var colKeys = [
      ['T2', 'M2', 'M2b', 'H1', 'H2'],
      ['T3', 'M3', 'H3', 'H1', 'H2'],
      ['T4', 'H3', 'H1', 'H4', 'H2'],
      ['T5', 'H1', 'H3', 'H4', 'H2'],
      ['T6', 'H3', 'H1', 'H4', 'H2'],
      ['T7', 'H1', 'H3', 'H4', 'H2'],
      ['T8', 'H3', 'H1', 'H4', 'H2']
    ];
    for (var c = 0; c < 7; c++) {
      var ys = c < 6 ? ysL : ysR;
      for (var r = 0; r < 5; r++) {
        if (c === 6 && r > 0) continue;
        tile([xs[c], ys[r], xs[c + 1], ys[r + 1]], colKeys[c][r], false);
      }
    }
    // 右上：ドームと斜めの鉛線
    var cx0 = 690.5, cx1 = 815, top = Ft;
    var cellD = U.polyD(U.rect(cx0, top, cx1, 155.5));
    tile([cx0, top, cx1, 155.5], 'T9a', false, function (id) {
      var yb = 140, t0 = (yb - top) / (67 - top), xb = 782 + (757 - 782) * t0;
      P([[782, top], [cx1, top], [cx1, yb], [xb, yb]], G(U.mix(TC.T9b.m, TC.T9b.a, 1.4), U.mix(TC.T9b.m, TC.T9b.b, 1.4), 54), 0, { clip: [clipD(cellD)], ta: 140, tk: 0.95, rim: 0.25 });
      var dm = U.hex(TC.DOME.m);
      P(U.circlePoly(880, 330, 279, 120), G('#13887e', '#9ae0a0', 153), 0,
        { clip: [clipD(cellD)], bb: [cx0, 40, cx1, 155.5], ta: 30, tk: 1, ts: 2, rim: 0.3, hot: [740, 120, 70, 0.18] });
      L(seg(782, top, xb, yb), 4.2, [clipD(cellD), outsideCircle(880, 330, 279)]);
      L(U.circleD(880, 330, 279), 5, [clipD(cellD)]);
    });
    tile([cx0, 155.5, cx1, 236.5], 'Q1', false);
    tile([cx0, 236.5, cx1, 347.5], 'Q2', false);
    tile([cx0, 347.5, cx1, 424], 'H4', false);
    tile([cx0, 424, cx1, 532], 'H2', false);
  }

  function gridFrame(F) {
    var Fl = F.x0 + 3.5, Fr = F.x1 - 3.5, Ft = F.y0 + 2.5, Fb = F.y1 - 3.5;
    var ysL = [Ft, 87, 184.5, 300.5, 442, 532];
    ['L1', 'L2', 'L3', 'L4', 'L5'].forEach(function (k, r) { tile([Fl, ysL[r], 65, ysL[r + 1]], k, true); });
    var ysR = [Ft, 155.5, 236.5, 347.5, 424, 532];
    // 右列のいちばん上：ドームの弧で上下に分かれる
    var cellD = U.polyD(U.rect(815, Ft, Fr, 155.5));
    tile([815, Ft, Fr, 155.5], 'R1', true, function () {
      var t = TC.R2, m = U.hex(t.m);
      P(U.circlePoly(880, 330, 279, 120), G(U.mix(m, t.a, 1.5), U.mix(m, t.b, 1.5), t.ang), 0, { clip: [clipD(cellD)], bb: [815, 40, Fr, 155.5], ta: 120, tk: 1, rim: 0.3 });
      L(U.circleD(880, 330, 279), 5, [clipD(cellD)]);
    });
    ['R3', 'R4', 'R5', 'R6'].forEach(function (k, r) { tile([815, ysR[r + 1], Fr, ysR[r + 2]], k, true); });
    var xb = [Fl, 65.5, 154, 255.5, 347.5, 439.5, 537.5, 619.5, 719, 814.5, Fr];
    for (var i = 0; i < 10; i++) tile([xb[i], 532, xb[i + 1], Fb], 'B' + (i + 1), true);
  }

  /* ---------- 2. 虹 ---------- */
  var RING_PAL = [
    { top: ['#ff8c34', '#ff9a3c', '#ff7e2e'], side: ['#f8401e', '#ff5626', '#f4482a', '#ff6a2c', '#ee3a20'] },
    { top: ['#fff46e', '#fff97c', '#ffee62'], side: ['#ffe24e', '#ffd848', '#ffe95a', '#fff070', '#ffdc40'] },
    { out: ['#62d47a', '#7cdc84', '#54cc70', '#8ee296', '#6ad880'], inn: ['#2e9cf0', '#2488e6', '#48b4f6', '#1c96dc', '#3aa4f2'] },
    { top: ['#b88cf2', '#c39af5', '#ae84ee'], side: ['#9a68e0', '#8a56d8', '#a874ea', '#7e52d6', '#a070e6'] }
  ];
  S.rainbowSegs = [];
  function rainbow() {
    var C = S.C, RR = S.RR;
    var a0 = -197 * U.deg, a1 = 17 * U.deg; // 画面座標の角度（上が -90°）
    for (var ring = 0; ring < 4; ring++) {
      var rO = RR[ring], rI = RR[ring + 1], rm = (rO + rI) / 2, pal = RING_PAL[ring];
      var bounds = [a0], a = a0 + (R() * 0.8 + 0.2) * (70 / rm);
      while (a < a1) { bounds.push(a); a += (88 + R() * 34) / rm; }
      bounds.push(a1);
      for (var s = 0; s + 1 < bounds.length; s++) {
        var b0 = bounds[s], b1 = bounds[s + 1], am = (b0 + b1) / 2, deg = am / U.deg; // -90 が真上
        var poly = sector(C[0], C[1], rI, rO, b0, b1);
        var fill, topness = 1 - Math.min(1, Math.abs(deg + 90) / 35);
        if (ring === 2) {
          var co = U.jitter(pick(pal.out), R, 0.08), ci = U.jitter(pick(pal.inn), R, 0.08);
          if (deg < -150 || deg > -20) ci = U.mix(ci, '#14b4b8', 0.45);
          fill = G(ci, co, 0, { rad: [C[0], C[1], rI, rO], stops: [[0, U.darken(ci, 0.05)], [0.4, ci], [0.56, U.mix(co, ci, 0.25)], [0.7, co], [1, U.lighten(co, 0.15)]] });
        } else {
          var c = topness > 0.3 && R() < 0.75 ? pick(pal.top) : pick(pal.side);
          c = U.jitter(c, R, 0.07);
          var cc = ring === 0 ? U.mix(c, '#ff9e50', 0.12) : U.lighten(c, 0.1);
          fill = G(U.darken(c, 0.04), cc, (am / U.deg) + 90 + (R() - 0.5) * 50);
        }
        var tang = am / U.deg + 90;
        var segId = 160 + S.rainbowSegs.length;
        var op = P(poly, fill, segId, { ta: tang, tj: 14, tk: 0.9, ts: 1.0 + R() * 0.5, rim: 0.2, hot: R() < 0.35 ? [C[0] + Math.cos(am) * rm, C[1] + Math.sin(am) * rm, 26, 0.16] : null });
        op.seg = { ring: ring, a0: b0, a1: b1 };
        S.rainbowSegs.push({ ring: ring, a0: b0, a1: b1, id: segId, idx: S.rainbowSegs.length, rI: rI, rO: rO });
        if (s > 0) L(seg(C[0] + Math.cos(b0) * rI, C[1] + Math.sin(b0) * rI, C[0] + Math.cos(b0) * rO, C[1] + Math.sin(b0) * rO), 3.4);
      }
    }
    L(U.circleD(C[0], C[1], RR[0]), 5.6);
    L(U.circleD(C[0], C[1], RR[1]), 3.4);
    L(U.circleD(C[0], C[1], RR[2]), 3.4);
    L(U.circleD(C[0], C[1], RR[3]), 3.8);
    L(U.circleD(C[0], C[1], RR[4]), 5.8);
  }

  /* ---------- 3. 空（後光の放射） ---------- */
  var SPIRE_TIPS = [[486, 100], [390, 152], [327, 160], [540, 180], [267, 226], [598, 226], [436, 172]];
  function skyColor(px, py, r) {
    var s = S.SUN, dx = px - s[0], dy = py - s[1], d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) / U.deg; // -90 = 上
    var cen = U.hex('#ffefb4'), mid = U.hex(pick(['#ffeaa6', '#ffe9ae', '#ffe4a0', '#fdeab4'])), outer;
    if (ang < -140 || ang > 150) outer = pick(['#fcc874', '#fbbe72', '#fdc880', '#f9b87a', '#fbcc8e']);
    else if (ang > -40 && ang < 40) outer = pick(['#fcc690', '#fbbe88', '#fdcc9c', '#f8bc96']);
    else if (ang < -60 && ang > -120) outer = pick(['#ffeaa8', '#ffe49c', '#fff0b8']);
    else outer = pick(['#fed79a', '#ffdca4', '#fdd294', '#ffdaa8']);
    var t = U.smooth(40, 250, d), c = t < 0.5 ? U.mix(cen, mid, t * 2) : U.mix(mid, outer, (t - 0.5) * 2);
    if (r < 0.12) c = U.mix(c, '#fbd0c8', 0.35); else if (r > 0.9) c = U.mix(c, '#fff2a8', 0.4);
    return U.jitter(c, R, 0.035);
  }
  function sky() {
    var C = S.C, s = S.SUN, disc = clipD(circD(C[0], C[1], S.RR[4] + 1));
    var rays = [], a = -192;
    while (a < 12) { rays.push(a * U.deg); a += 16 + R() * 6; }
    rays.push(14 * U.deg);
    var spireXs = SPIRE_TIPS.map(function (p) { return p; });
    for (var i = 0; i + 1 < rays.length; i++) {
      var w0 = rays[i], w1 = rays[i + 1], am = (w0 + w1) / 2;
      var poly = wedge(s[0], s[1], w0, w1, 700);
      var rs = 150 + R() * 60, rs2 = R() < 0.7 ? 900 : rs + 70 + R() * 40;
      var bands = [
        { clip: [disc, clipD(circD(s[0], s[1], rs))], r: rs * 0.6 },
        { clip: [disc, outsideCircle(s[0], s[1], rs), clipD(circD(s[0], s[1], rs2))], r: (rs + rs2) / 2 },
        { clip: [disc, outsideCircle(s[0], s[1], rs2)], r: rs2 + 50 }
      ];
      bands.forEach(function (b) {
        var px = s[0] + Math.cos(am) * b.r, py = s[1] + Math.sin(am) * b.r;
        // 尖塔の垂直線が横切るなら左右で色を変える
        var cut = null;
        spireXs.forEach(function (tip) {
          var ang = Math.atan2(-200, tip[0] - s[0]);
          if (tip[1] < py + 60 && Math.abs(tip[0] - px) < 70 && cut === null) {
            var ta = Math.atan2(tip[1] - 60 - s[1], tip[0] - s[0]);
            if (ta > Math.min(w0, w1) - 0.3 && ta < Math.max(w0, w1) + 0.3) cut = tip;
          }
        });
        var c = skyColor(px, py, R());
        var gdir = am / U.deg;
        var bb = [Math.max(px - b.r * 0.6 - 60, C[0] - 290), Math.max(py - 110, C[1] - 290), Math.min(px + b.r * 0.6 + 60, C[0] + 290), Math.min(py + 110, C[1] + 290)];
        if (cut) {
          var left = clipD(U.polyD(U.rect(-500, -500, cut[0], cut[1] + 400))), right = clipD(U.polyD(U.rect(cut[0], -500, 1500, cut[1] + 400)));
          var c2 = skyColor(px + 20, py, R());
          P(poly, G(U.lighten(c, 0.18), c, gdir), 60, { clip: b.clip.concat([left]), bb: bb, ta: gdir + 90, tk: 0.7, rim: 0.12, ts: 1.3 });
          P(poly, G(U.lighten(c2, 0.18), c2, gdir), 60, { clip: b.clip.concat([right]), bb: bb, ta: gdir + 90, tk: 0.7, rim: 0.12, ts: 1.3 });
        } else {
          P(poly, G(U.lighten(c, 0.2), c, gdir), 60, { clip: b.clip, bb: bb, ta: gdir + 90, tk: 0.7, rim: 0.12, ts: 1.3 });
        }
      });
      // 帯の境界線
      L(arcD(s[0], s[1], rs, w0, w1), 2.6, [disc]);
      L(arcD(s[0], s[1], rs2, w0, w1), 2.6, [disc]);
    }
    rays.forEach(function (w) { L(seg(s[0], s[1], s[0] + Math.cos(w) * 700, s[1] + Math.sin(w) * 700), 2.8, [disc]); });
    SPIRE_TIPS.forEach(function (p) { L(seg(p[0], p[1], p[0], p[1] - 400), 2.6, [disc]); });
  }

  /* ---------- 4. 木立・しげみ（ほたて貝のような扇形の葉） ---------- */
  var PAL = {
    YG: ['#aec25a', '#7c9c3a', '#4e7232'], G: ['#7ab662', '#527e3a', '#2f5a30'], TEAL: ['#4ca48a', '#2f796c', '#1d5a50'],
    BT: ['#42a2ba', '#26809a', '#18586c'], DG: ['#62904a', '#41703a', '#284c2c'], LG: ['#aad262', '#6ca242', '#3f7a34'],
    FYG: ['#c0d866', '#8cb844', '#56862e'], FG: ['#80c260', '#4e9a3c', '#2d7440']
  };
  function bump(cx, cy, r, pal, id, o) {
    o = o || {};
    var cp = U.circlePoly(cx, cy, r, 44), cd = U.polyD(cp), cclip = clipD(cd);
    var n = Math.max(3, Math.round(r * r / 150 + 1 + R())), seeds = [];
    for (var i = 0; i < n; i++) { var a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.85; seeds.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9]); }
    var cells = U.voronoi(seeds, U.rect(cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3));
    cells.forEach(function (cell) {
      if (cell.length < 3) return;
      var ct = U.centroid(cell), u = ((ct[0] - cx) / r * 0.55 + (ct[1] - cy) / r * 0.75) * 0.5 + 0.5 + (R() - 0.5) * 0.35; // 0=左上(明) 1=右下(暗)
      u = U.clamp(u, 0, 1);
      var c = u < 0.5 ? U.mix(pal[0], pal[1], u * 2) : U.mix(pal[1], pal[2], (u - 0.5) * 2);
      c = U.jitter(c, R, 0.06);
      var ang = Math.atan2(ct[1] - (cy + r), ct[0] - cx) / U.deg;
      P(cell, G(U.lighten(c, 0.14), U.darken(c, 0.1), ang + 180), id, { clip: [cclip], curvy: 0.2, ta: ang, tj: 30, tk: 0.9, rim: 0.24 });
      L(U.curvyD(cell, 0.2), 1.9, [cclip]);
    });
    L(cd, o.lw || 3, null, true);
  }

  /* 円を合体させた茂み：外周だけ太い鉛、内側は葉の小片 */
  function cluster(circles, id, o) {
    o = o || {};
    var ud = circles.map(function (c) { return U.polyD(U.circlePoly(c[0], c[1], c[2], 40)); }).join('');
    var uclip = { d: ud, rule: 'nonzero', bb: bbFromD(ud) };
    var lw = o.lw || 3;
    circles.forEach(function (c) { L(U.circleD(c[0], c[1], c[2]), lw * 2); });
    var seeds = [];
    circles.forEach(function (c, ci) {
      var n = Math.max(2, Math.round(c[2] * c[2] / 170 + R()));
      for (var i = 0; i < n; i++) { var a = R() * Math.PI * 2, d = Math.sqrt(R()) * c[2] * 0.85; seeds.push([c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d * 0.9, ci]); }
    });
    var bb = uclip.bb, cells = U.voronoi(seeds.map(function (q) { return [q[0], q[1]]; }), U.rect(bb[0] - 3, bb[1] - 3, bb[2] + 3, bb[3] + 3));
    cells.forEach(function (cell, k) {
      if (cell.length < 3) return;
      var c0 = circles[seeds[k][2]], pal = c0[3], ct = U.centroid(cell);
      var u = U.clamp(((ct[0] - c0[0]) / c0[2] * 0.55 + (ct[1] - c0[1]) / c0[2] * 0.75) * 0.5 + 0.5 + (R() - 0.5) * 0.35, 0, 1);
      var c = u < 0.5 ? U.mix(pal[0], pal[1], u * 2) : U.mix(pal[1], pal[2], (u - 0.5) * 2);
      c = U.jitter(c, R, 0.06);
      var ang = Math.atan2(ct[1] - (c0[1] + c0[2]), ct[0] - c0[0]) / U.deg;
      P(cell, G(U.lighten(c, 0.14), U.darken(c, 0.1), ang + 180), id, { clip: [uclip], curvy: 0.2, ta: ang, tj: 30, tk: 0.9, rim: 0.22 });
      L(U.curvyD(cell, 0.2), 1.7, [uclip]);
    });
    // 重なった丸みの上側だけ、うすく線を入れる
    circles.forEach(function (c, i) { if (i > 0 && R() < 0.8) L(arcD(c[0], c[1], c[2], -Math.PI * 0.95, -Math.PI * 0.05), 1.9, [uclip]); });
  }
  function backTrees() {
    var G0 = PAL.G, YG = PAL.YG, TE = PAL.TEAL, BT = PAL.BT, DG = PAL.DG;
    cluster([[196, 302, 15, YG], [214, 308, 15, YG], [186, 322, 17, G0], [210, 328, 19, G0], [234, 338, 17, YG], [196, 348, 19, G0], [250, 362, 14, G0]], 70);
    cluster([[160, 383, 20, BT], [186, 376, 21, TE], [212, 384, 19, TE], [238, 393, 17, DG]], 70);
    cluster([[655, 302, 19, YG], [676, 296, 15, YG], [636, 334, 20, G0], [664, 326, 22, G0], [694, 340, 20, G0]], 70);
    cluster([[640, 372, 26, TE], [686, 366, 28, TE], [724, 376, 26, TE], [706, 396, 24, DG], [650, 398, 22, DG], [760, 404, 24, DG]], 70);
    cluster([[788, 342, 20, YG], [798, 368, 24, YG], [784, 396, 26, G0], [804, 424, 26, YG]], 70);
  }

  /* ---------- 5. お城 ---------- */
  var CASTLE = {
    light: ['#a0b0f6', '#b0bcfa', '#91a9ef', '#a898ee', '#9cc0f8', '#94a0ee'],
    mid: ['#7280e6', '#586dd6', '#7c78dc', '#8466c8', '#6c88e6', '#9c7ae0', '#6566d6'],
    dark: ['#5848c0', '#5d58e1', '#4c3e90', '#5444a8', '#4b60d0', '#58389a'],
    pink: ['#c89ae8', '#d4a6ee', '#b88ee2', '#e0a8d8'],
    cap: ['#b97cd4', '#d8b5ed', '#8e82d4', '#c890e0', '#a070c8', '#d4a2e6'],
    gold: ['#fff09a', '#ffd04a', '#ffda60', '#f4a628']
  };
  function stonePieces(poly, spacing, id, o) {
    o = o || {};
    var bb = U.bbox(poly), cx = (bb[0] + bb[2]) / 2, w = bb[2] - bb[0];
    var cells = U.scatter(poly, spacing, R, 2, o.aniso || [1.1, 1]);
    var pd = clipD(U.polyD(poly));
    cells.forEach(function (cell) {
      var ct = U.centroid(cell), side = (ct[0] - cx) / (w / 2 + 1e-6); // -1 左 … 1 右
      var u = R() + (o.bias || 0) - side * 0.22;
      var c = u > 0.74 ? pick(CASTLE.light) : u > 0.3 ? pick(CASTLE.mid) : pick(CASTLE.dark);
      if (R() < (o.pinkP === undefined ? 0.06 : o.pinkP)) c = pick(CASTLE.pink);
      c = U.jitter(c, R, 0.05);
      P(cell, G(U.lighten(c, 0.16), U.darken(c, 0.04), 60 + R() * 60), id, { clip: [pd], curvy: 0.07, ta: R() * 180, tk: 0.85, rim: 0.16, hot: R() < 0.18 ? [ct[0] - 3, ct[1] - 3, spacing * 0.6, 0.22] : null });
      L(U.curvyD(cell, 0.07), 1.8, [pd]);
    });
    L(U.polyD(poly), o.lw || 2.8, null, true);
  }
  function capBand(x0, x1, ytop, ybot, n, mh) {
    var xs = U.merlonXs(x0, x1, n);
    var cuts = [x0];
    for (var i = 1; i < xs.length; i += 2) if (R() < 0.6) cuts.push((xs[i - 1] + xs[i]) / 2 + (R() - 0.5) * 3);
    cuts.push(x1);
    var band = U.crenelPoly(x0, x1, ytop, ybot, mh, n), bd = clipD(U.polyD(band));
    for (var k = 0; k + 1 < cuts.length; k++) {
      var c = U.jitter(pick(CASTLE.cap), R, 0.05);
      P(U.rect(cuts[k], ytop - 1, cuts[k + 1], ybot), G(U.lighten(c, 0.2), U.darken(c, 0.06), 90), 42, { clip: [bd], ta: 0, tk: 0.8, rim: 0.18 });
      if (k > 0) L(seg(cuts[k], ytop + mh, cuts[k], ybot), 1.8);
    }
    if (ybot - ytop - mh > 7) L(seg(x0, ytop + mh + (ybot - ytop - mh) * 0.45, x1, ytop + mh + (ybot - ytop - mh) * 0.45), 1.6);
    L(U.polyD(band), 2.6, null, true);
  }
  function spire(ax, ay, x0, x1, yb) {
    var poly = U.spirePoly(ax, ay, x0, x1, yb, 0.13);
    // すそを少し広げる
    poly[0] = [x0 - 2, yb]; poly[poly.length - 1] = [x1 + 2, yb];
    var pd = clipD(U.polyD(poly));
    var ym = ay + (yb - ay) * 0.58, g = CASTLE.gold;
    var parts = [
      [U.rect(x0 - 5, ay - 5, ax, ym), g[0], g[2]], [U.rect(ax, ay - 5, x1 + 5, ym), g[1], g[3]],
      [U.rect(x0 - 5, ym, ax, yb + 2), g[2], '#f2b236'], [U.rect(ax, ym, x1 + 5, yb + 2), g[3], '#dc8418']
    ];
    parts.forEach(function (p, i) {
      var c0 = U.jitter(p[1], R, 0.04), c1 = U.jitter(p[2], R, 0.04);
      P(p[0], G(U.lighten(c0, 0.18), c1, i % 2 ? 60 : 120), 41, { clip: [pd], ta: i % 2 ? 70 : 110, tk: 0.85, rim: 0.16, hot: i === 0 ? [ax - (ax - x0) * 0.3, ym - 3, 8, 0.4] : null });
    });
    L(seg(ax, ay, ax, yb), 1.8, [pd]);
    L(seg(x0, ym, x1, ym), 1.8, [pd]);
    L(U.polyD(poly), 2.6, null, true);
  }
  function tower(t) {
    stonePieces(U.rect(t.bx0, t.by0, t.bx1, t.by1), t.sp || 18, 40, { lw: 2.8 });
    (t.rings || []).forEach(function (rg) {
      var c = pick(CASTLE.cap);
      P(U.rect(t.bx0 - 1.5, rg[0], t.bx1 + 1.5, rg[1]), G(U.lighten(c, 0.2), c, 90), 42, { ta: 0, tk: 0.75 });
      var xm = (t.bx0 + t.bx1) / 2 + (R() - 0.5) * 6;
      L(seg(xm, rg[0], xm, rg[1]), 1.8);
      L(U.rect(t.bx0 - 1.5, rg[0], t.bx1 + 1.5, rg[1]), 2.4, null, true);
    });
    spire(t.ax, t.ay, t.rx0, t.rx1, t.ryb);
    capBand(t.cx0, t.cx1, t.cy0, t.cy1, t.n || 4, t.mh || 4.5);
  }
  S.towerDefs = {};
  function castle() {
    var TW = {
      CR: { bx0: 471, bx1: 502, by0: 158, by1: 332, rings: [[194, 207]], cx0: 466, cx1: 507, cy0: 149, cy1: 161, n: 4, mh: 4, ax: 486, ay: 100, rx0: 463, rx1: 509, ryb: 150 },
      LI: { bx0: 380, bx1: 404, by0: 200, by1: 332, cx0: 376, cx1: 408, cy0: 191, cy1: 202, n: 3, mh: 4, ax: 390.5, ay: 155, rx0: 375, rx1: 407, ryb: 192 },
      LM: { bx0: 310, bx1: 346, by0: 234, by1: 332, cx0: 303, cx1: 353, cy0: 220, cy1: 236, n: 4, mh: 4, ax: 327.5, ay: 157, rx0: 301, rx1: 354, ryb: 221 },
      RM: { bx0: 524, bx1: 555, by0: 241, by1: 332, rings: [[276, 285]], cx0: 518, cx1: 561, cy0: 231, cy1: 243, n: 4, mh: 4, ax: 540, ay: 180, rx0: 516, rx1: 563, ryb: 232 },
      LO: { bx0: 245, bx1: 289, by0: 297, by1: 408, cx0: 240, cx1: 292, cy0: 282, cy1: 299, n: 4, mh: 5, ax: 266, ay: 226, rx0: 240, rx1: 293, ryb: 283, sp: 19 },
      RO: { bx0: 576, bx1: 621, by0: 297, by1: 408, cx0: 571, cx1: 626, cy0: 281, cy1: 299, n: 4, mh: 5, ax: 599, ay: 226, rx0: 571, rx1: 627, ryb: 282, sp: 19 },
      LS: { bx0: 375, bx1: 405, by0: 303, by1: 409, cx0: 370, cx1: 409, cy0: 290, cy1: 305, n: 3, mh: 4, ax: 387.5, ay: 252, rx0: 371, rx1: 405, ryb: 291, sp: 16 },
      RS: { bx0: 474, bx1: 504, by0: 301, by1: 409, cx0: 470, cx1: 507, cy0: 290, cy1: 302, n: 3, mh: 4, ax: 488, ay: 255, rx0: 472, rx1: 505, ryb: 291, sp: 16 }
    };
    S.towerDefs = TW;
    var W = S.WINDOWS;
    function win(i) { ops.push({ t: 'w', i: i }); S.windowOps(W[i], null).forEach(function (o) { ops.push(o); }); }

    tower(TW.CR); win(0);
    tower(TW.LI); win(1);
    // 上の城壁（左右）
    stonePieces(U.rect(346, 262, 381, 332), 18, 40, { lw: 2.6 }); capBand(345, 381, 254, 266, 3, 4.5);
    stonePieces(U.rect(502, 262, 525, 332), 18, 40, { lw: 2.6 }); capBand(501, 525, 254, 266, 3, 4.5);
    tower(TW.LM); win(2);
    tower(TW.RM); win(3);
    // 天守：屋根（そりのある台形）・胸壁・本体
    var roof = U.samplePath('M401,240 Q416,218 421.5,172 L450.5,172 Q456,218 476,240 Z', 12);
    stonePieces(roof, 17, 40, { lw: 2.8, bias: 0.05, pinkP: 0.06, aniso: [1, 1.3] });
    [421.5, 450.5].forEach(function (fx) {
      L(seg(fx, 173, fx, 165), 2.2);
      var ball = U.circlePoly(fx, 163.5, 2.6, 12);
      P(ball, G('#fff2a0', '#e8a028', 60), 41, { tk: 0.3, rim: 0.1, bub: 0 }); L(U.polyD(ball), 1.5, null, true);
    });
    stonePieces(U.rect(404, 248, 472, 409), 19, 40, { lw: 2.8 });
    capBand(399, 478, 236, 251, 5, 4.5);
    win(4);
    capBand(403, 473, 301, 311, 5, 3.5);
    // 下の城壁（小塔のあいだ）
    stonePieces(U.rect(289, 321, 377, 409), 21, 40, { lw: 2.8 });
    stonePieces(U.rect(503, 321, 578, 409), 21, 40, { lw: 2.8 });
    capBand(287, 377, 311, 324, 5, 4.5);
    capBand(503, 579, 311, 324, 4, 4.5);
    win(11); win(12);
    // 外側の塔・手前の小塔
    tower(TW.LO); win(5);
    tower(TW.RO); win(6);
    tower(TW.LS); win(7); win(8);
    tower(TW.RS); win(9); win(10);
    // 門
    var archO = U.archPoly(412, 336, 466, 407), archI = U.archPoly(419, 344, 459, 407);
    var od = clipD(U.polyD(archO));
    var stones = ['#f6e6b6', '#ecd494', '#faeec8', '#e6ca8c', '#f2dea8'];
    for (var s = 0; s < 8; s++) {
      var a0 = Math.PI + s / 8 * Math.PI, a1 = Math.PI + (s + 1) / 8 * Math.PI;
      var c = pick(stones);
      P(wedge(439, 363, a0, a1, 60), G(U.lighten(c, 0.15), c, 90), 30, { clip: [od], ta: (a0 + a1) / 2 / U.deg, tk: 0.7 });
    }
    P(U.rect(412, 363, 419, 407), G('#f4e0ac', '#dcc084', 90), 30, { ta: 90 });
    P(U.rect(459, 363, 466, 407), G('#f0dca8', '#d8bc80', 90), 30, { ta: 90 });
    for (var s2 = 1; s2 < 8; s2++) { var aa = Math.PI + s2 / 8 * Math.PI; L(seg(439 + Math.cos(aa) * 19, 363 + Math.sin(aa) * 19, 439 + Math.cos(aa) * 30, 363 + Math.sin(aa) * 30), 1.8, [od]); }
    var idd = clipD(U.polyD(archI)), planks = ['#d9a24a', '#bf8438', '#e8b85a', '#cc923e', '#e2ae52', '#b87c34'];
    var px = [419, 425.5, 432, 439, 446, 452.5, 459];
    for (var p = 0; p + 1 < px.length; p++) {
      var pc = planks[p % planks.length];
      P(U.rect(px[p], 340, px[p + 1], 407), G(U.lighten(pc, 0.25), U.darken(pc, 0.12), 90), 30, { clip: [idd], ta: 90, tj: 6, tk: 1, ts: 0.6, hot: p === 2 ? [437, 372, 13, 0.3] : null });
      if (p > 0) L(seg(px[p], 340, px[p], 407), 1.6, [idd]);
    }
    L(U.polyD(archI), 2.4, null, true);
    L(U.polyD(archO), 2.8, null, true);
  }

  /* ---------- 6. 庭 ---------- */
  var LAWN = ['#5cb040', '#3f9a3a', '#7cc850', '#2e8a48', '#55a83c', '#8ad05a', '#3a8a38', '#6cbc48'];
  function lawn() {
    var top = [[65, 452], [100, 440], [140, 420], [200, 410], [240, 405], [300, 403], [580, 403], [640, 405], [700, 410], [760, 418], [815, 426]];
    var poly = top.concat([[815, 540], [65, 540]]);
    var pd = clipD(U.polyD(poly));
    var cells = U.scatter(poly, 30, R, 2, [2.1, 1]);
    cells.forEach(function (cell) {
      var ct = U.centroid(cell), dc = Math.abs(ct[0] - 450) / 380, dy = (ct[1] - 400) / 140;
      var c = pick(LAWN);
      c = U.mix(c, '#2a6a30', U.clamp(dy * 0.35 + dc * 0.2, 0, 0.5));
      if (dc < 0.35 && dy < 0.5) c = U.mix(c, '#a8d860', 0.25);
      c = U.jitter(c, R, 0.06);
      P(cell, G(U.lighten(c, 0.16), U.darken(c, 0.06), 80 + R() * 20), 71, { clip: [pd], curvy: 0.14, ta: R() < 0.5 ? 0 : 160, tj: 40, tk: 0.9, rim: 0.15 });
      L(U.curvyD(cell, 0.14), 2.2, [pd]);
    });
  }
  function pathTiles() {
    var poly = [[404, 421], [474, 421], [490, 436], [498, 460], [504, 500], [512, 540], [322, 540], [334, 500], [356, 466], [382, 438]];
    var pd = clipD(U.polyD(poly));
    var as = [], bs = [], v = 150, st = 15;
    while (v < 420) { as.push(v); v += st; st *= 1.1; }
    v = 590; st = 15;
    while (v < 900) { bs.push(v); v += st; st *= 1.1; }
    var lightC = ['#9ed468', '#a8da70', '#94cc60', '#a2d66a'], darkC = ['#78bc50', '#6cb44a', '#82c256', '#72b84c'];
    for (var i = 0; i + 1 < as.length; i++) {
      for (var j = 0; j + 1 < bs.length; j++) {
        var q = [[as[i], bs[j]], [as[i + 1], bs[j]], [as[i + 1], bs[j + 1]], [as[i], bs[j + 1]]].map(function (ab) { var x = ab[1] - ab[0]; return [x, 0.5 * x + ab[0]]; });
        var bb = U.bbox(q);
        if (bb[2] < 280 || bb[0] > 650 || bb[3] < 410 || bb[1] > 545) continue;
        var c = (i + j) % 2 ? pick(lightC) : pick(darkC);
        c = U.jitter(c, R, 0.05);
        P(q, G(U.lighten(c, 0.15), U.darken(c, 0.05), 90), 72, { clip: [pd], ta: 20, tj: 40, tk: 0.85, rim: 0.18 });
      }
    }
    as.forEach(function (a) { L(seg(0, a, 900, 450 + a), 2.2, [pd]); });
    bs.forEach(function (b) { L(seg(0, b, 900, b - 450), 2.2, [pd]); });
    L(U.polyD(poly), 3, null, true);
  }
  function hedges() {
    [[284, 404, 397], [478, 404, 590]].forEach(function (h, k) {
      var y = 393, x1 = h[2];
      var poly = [[h[0], 416]];
      for (var x = h[0]; x <= x1; x += 6) poly.push([x, y + Math.sin(x * 0.4 + k) * 1.2]);
      poly.push([x1, 416]);
      var pd = clipD(U.polyD(poly));
      var xs = [h[0]], xx = h[0];
      while (xx < x1 - 12) { xx += 12 + R() * 10; xs.push(Math.min(xx, x1)); }
      xs.push(x1);
      for (var i = 0; i + 1 < xs.length; i++) {
        var c = U.jitter(pick(['#b4dc5c', '#a8d454', '#c0e26a', '#98cc4c']), R, 0.06);
        P(U.rect(xs[i], 380, xs[i + 1], 401), G(U.lighten(c, 0.2), c, 90), 70, { clip: [pd], ta: 0, tk: 0.8 });
        var c2 = U.jitter(pick(['#5aa83e', '#4a9a38', '#66b046']), R, 0.06);
        P(U.rect(xs[i], 401, xs[i + 1], 420), G(c2, U.darken(c2, 0.15), 90), 70, { clip: [pd], ta: 90, tk: 0.8 });
        if (i > 0) L(seg(xs[i], 380, xs[i], 420), 2, [pd]);
      }
      L(seg(h[0], 401, x1, 401), 2, [pd]);
      L(U.polyD(poly), 2.8, null, true);
    });
  }
  function steps() {
    var cols = ['#eec6ae', '#e2b49c', '#f4d4bc'];
    [[404, 472, 405, 411], [400, 476, 411, 417], [396, 480, 417, 423]].forEach(function (s, i) {
      var p = U.rect(s[0], s[2], s[1], s[3]);
      P(p, G(U.lighten(cols[i], 0.15), cols[i], 90), 30, { ta: 0, tj: 10, tk: 0.7 });
      L(U.polyD(p), 2.4, null, true);
      L(seg((s[0] + s[1]) / 2 + (i - 1) * 9, s[2], (s[0] + s[1]) / 2 + (i - 1) * 9, s[3]), 1.8);
    });
  }
  function blade(x, h, lean, w, c, id) {
    var yb = 545, tip = [x + lean, yb - h], p = [];
    for (var i = 0; i <= 10; i++) { var t = i / 10, bul = Math.sin(Math.pow(t, 0.8) * Math.PI) * w * 0.32; p.push([U.lerp(x - w / 2, tip[0], t) - bul + Math.sin(t * Math.PI) * lean * -0.1, U.lerp(yb, tip[1], t)]); }
    for (var j = 1; j <= 10; j++) { var t2 = j / 10, bul2 = Math.sin(Math.pow(1 - t2, 0.8) * Math.PI) * w * 0.32; p.push([U.lerp(tip[0], x + w / 2, t2) + bul2 + Math.sin(t2 * Math.PI) * lean * 0.08, U.lerp(tip[1], yb, t2)]); }
    var ang = Math.atan2(-h, lean) / U.deg;
    P(p, G(U.lighten(c, 0.24), U.darken(c, 0.14), ang + 90), id || 71, { ta: ang, tj: 8, tk: 0.9, rim: 0.2 });
    L('M' + U.f1(x) + ',' + U.f1(yb) + 'Q' + U.f1(x + lean * 0.3) + ',' + U.f1(yb - h * 0.5) + ' ' + U.f1(x + lean * 0.8) + ',' + U.f1(yb - h * 0.8), 1.3);
    L(U.polyD(p), 2.2, null, true);
  }
  function grass() {
    var cols = ['#3e9a3a', '#2e8434', '#58b044', '#7cc850', '#2a7a36', '#4aa040', '#96d060', '#36903e', '#62b84a'];
    var n = 0;
    for (var layer = 0; layer < 2; layer++) {
      var x = 62 + R() * 10;
      while (x < 820) {
        var inPath = x > 330 && x < 600;
        var h = layer === 0 ? 45 + R() * 40 : 28 + R() * 36;
        if (inPath) h *= 0.55;
        if (x > 560 && x < 700) h *= 0.8;
        var lean = (R() - 0.5) * h * 0.9, w = 13 + R() * 11;
        var c = pick(cols);
        if (layer === 0) c = U.darken(c, 0.12);
        blade(x, h, lean, w, c);
        x += (layer === 0 ? 13 : 17) + R() * 12;
        n++;
      }
    }
  }
  function frontBushes() {
    [[118, 446, 50, PAL.FYG], [200, 430, 44, PAL.FG], [272, 406, 24, PAL.FG], [370, 400, 26, PAL.LG], [508, 398, 25, PAL.LG],
      [790, 440, 30, PAL.FG], [770, 480, 22, PAL.FYG]].forEach(function (b) { bump(b[0], b[1], b[2], b[3], 70, { lw: 3.2 }); });
  }

  /* ---------- 窓の中身（模様つき） ---------- */
  S.PATTERNS = 9;
  S.windowOps = function (w, st) {
    var save = ops, saveR = R; ops = []; R = U.rng((w.id * 7919 + (st ? st.seed : 0)) >>> 0);
    var wd = clipD(w.d), x0 = w.x0, x1 = w.x1, y0 = w.y0, y1 = w.y1, ww = x1 - x0, hh = y1 - y0, cx = w.cx, r = ww / 2;
    var lw = w.big ? 2 : 1.6;
    function gl(c, k) { c = U.hex(c); return G(U.lighten(c, 0.28 * (k || 1)), U.darken(c, 0.1), 80 + R() * 20); }
    function piece(shape, c, o) { o = o || {}; o.clip = [wd].concat(o.clip || []); if (!o.bb) o.bb = [x0, y0, x1, y1]; if (o.ta === undefined) o.ta = 90; o.tk = o.tk || 0.75; o.ts = o.ts || 0.5; o.rim = o.rim === undefined ? 0.22 : o.rim; return P(shape, gl(c, o.k), w.id, o); }
    if (!st) {
      // コンセプトどおりの、光る金色の窓
      var cg = G('#fff6b4', '#eea42c', 0, { rad: [cx, y0 + hh * 0.55, 1, Math.max(ww, hh) * 0.6] });
      if (w.big) {
        P(U.rect(x0, y0, cx, y1), cg, w.id, { clip: [wd], bb: [x0, y0, x1, y1], ta: 90, tk: 0.5, ts: 0.5, rim: 0.3 });
        P(U.rect(cx, y0, x1, y1), cg, w.id, { clip: [wd], bb: [x0, y0, x1, y1], ta: 90, tk: 0.5, ts: 0.5, rim: 0.3 });
        L(seg(cx, y0, cx, y1), 2, [wd]);
      } else {
        P(w.poly, cg, w.id, { bb: [x0, y0, x1, y1], ta: 90, tk: 0.45, ts: 0.5, rim: 0.3, bub: 0 });
      }
    } else {
      var cA = st.c, cB = st.prev || U.hex('#fff2b0'), cO = U.layer(cA, cB), gold = U.hex('#ffe680');
      var p = st.p, ym = y0 + r + (hh - r) * 0.32, cyC = y0 + hh * 0.5;
      if (p === 0) {
        piece(U.rect(x0, y0, cx, y1), U.lighten(cA, 0.12)); piece(U.rect(cx, y0, x1, y1), cA);
        piece(U.circlePoly(cx, y0 + r, r * 0.55, 18), cO, { clip: [] });
        L(seg(cx, y0 + r * 1.55, cx, y1), lw, [wd]); L(U.circleD(cx, y0 + r, r * 0.55), lw, [wd]);
      } else if (p === 1) {
        piece(U.rect(x0, y0, cx, ym), cA); piece(U.rect(cx, y0, x1, ym), cB);
        piece(U.rect(x0, ym, cx, y1), cB); piece(U.rect(cx, ym, x1, y1), cA);
        piece(U.rect(cx - ww * 0.14, ym - ww * 0.14, cx + ww * 0.14, ym + ww * 0.14), cO);
        L(seg(cx, y0, cx, y1), lw, [wd]); L(seg(x0, ym, x1, ym), lw, [wd]);
        L(U.polyD(U.rect(cx - ww * 0.14, ym - ww * 0.14, cx + ww * 0.14, ym + ww * 0.14)), lw, [wd]);
      } else if (p === 2) {
        var sp = ww * 0.5, k = 0.62, as = [], bs = [];
        for (var a = -6; a <= 6; a++) as.push(cx - cyC * k + a * sp + sp / 2);
        for (var b = -6; b <= 6; b++) bs.push(cx + cyC * k + b * sp + sp / 2);
        for (var i = 0; i + 1 < as.length; i++) for (var j = 0; j + 1 < bs.length; j++) {
          // x - k*y = a,  x + k*y = b  →  x=(a+b)/2, y=(b-a)/(2k)
          var q = [[as[i], bs[j]], [as[i + 1], bs[j]], [as[i + 1], bs[j + 1]], [as[i], bs[j + 1]]].map(function (ab) { return [(ab[0] + ab[1]) / 2, (ab[1] - ab[0]) / (2 * k)]; });
          var bq = U.bbox(q); if (bq[2] < x0 || bq[0] > x1 || bq[3] < y0 || bq[1] > y1) continue;
          var ctq = U.centroid(q), c = (i + j) % 2 ? cA : (Math.abs(ctq[0] - cx) < sp * 0.3 && Math.abs(ctq[1] - cyC) < sp * 0.6 ? cO : cB);
          piece(q, c, { ta: 45 });
        }
        for (var a2 = 0; a2 < as.length; a2++) { var A = as[a2]; L(seg(A + k * (y0 - 20), y0 - 20, A + k * (y1 + 20), y1 + 20), lw, [wd]); }
        for (var b2 = 0; b2 < bs.length; b2++) { var B = bs[b2]; L(seg(B - k * (y0 - 20), y0 - 20, B - k * (y1 + 20), y1 + 20), lw, [wd]); }
      } else if (p === 3) {
        piece(U.rect(x0, y0, x1, y1), cA, { k: 1.2 });
        var fcy = y0 + hh * 0.46, pr = ww * 0.27;
        for (var f = 0; f < 6; f++) {
          var fa = f / 6 * Math.PI * 2 - Math.PI / 2, ex = cx + Math.cos(fa) * pr, ey = fcy + Math.sin(fa) * pr;
          var ed = U.ellipseD(ex, ey, ww * 0.2, ww * 0.13, fa);
          piece(ed, cB, { bb: [ex - 8, ey - 8, ex + 8, ey + 8], ta: fa / U.deg, k: 1.4 }); L(ed, lw, [wd]);
        }
        var fd = circD(cx, fcy, ww * 0.14); piece(fd, gold, { bb: [cx - 5, fcy - 5, cx + 5, fcy + 5] }); L(fd, lw, [wd]);
        piece(U.rect(x0, y1 - hh * 0.18, x1, y1), cO); L(seg(x0, y1 - hh * 0.18, x1, y1 - hh * 0.18), lw, [wd]);
      } else if (p === 4) {
        piece(U.rect(x0, y0, cx, y1), cA); piece(U.rect(cx, y0, x1, y1), U.darken(cA, 0.12)); L(seg(cx, y0, cx, y1), lw, [wd]);
        var sr = ww * 0.46, scy = y0 + hh * 0.48, star = [];
        for (var si = 0; si < 10; si++) { var sa = -Math.PI / 2 + si * Math.PI / 5, rr = si % 2 ? sr * 0.44 : sr; star.push([cx + Math.cos(sa) * rr, scy + Math.sin(sa) * rr]); }
        piece(star, U.mix(cB, '#fff6c0', 0.45), { k: 1.3 }); L(U.polyD(star), lw, [wd]);
        piece(U.circlePoly(cx, scy, sr * 0.2, 12), cO); L(U.polyD(U.circlePoly(cx, scy, sr * 0.2, 12)), lw * 0.8, [wd]);
      } else if (p === 5) {
        piece(U.rect(x0, y0, x1, y1), cA, { k: 1.1 });
        var hs = ww * 0.46, hcx = cx, hcy = y0 + hh * 0.5, hp = [];
        for (var hi = 0; hi <= 40; hi++) { var ht = hi / 40 * Math.PI * 2, hx = 16 * Math.pow(Math.sin(ht), 3), hy = -(13 * Math.cos(ht) - 5 * Math.cos(2 * ht) - 2 * Math.cos(3 * ht) - Math.cos(4 * ht)); hp.push([hcx + hx / 17 * hs, hcy + hy / 17 * hs]); }
        piece(hp, cB, { k: 1.4 }); L(U.polyD(hp), lw, [wd]);
        var hl = U.circlePoly(hcx - hs * 0.42, hcy - hs * 0.28, hs * 0.16, 10); piece(hl, U.lighten(cO, 0.35)); L(U.polyD(hl), lw * 0.8, [wd]);
      } else if (p === 6) {
        var n = 6;
        for (var ri = 0; ri < n; ri++) {
          var ra0 = Math.PI + ri / n * Math.PI, ra1 = Math.PI + (ri + 1) / n * Math.PI;
          piece(wedge(cx, y1, ra0, ra1, hh * 1.4), ri % 2 ? cA : cB, { ta: (ra0 + ra1) / 2 / U.deg });
        }
        for (var rj = 1; rj < n; rj++) { var ra = Math.PI + rj / n * Math.PI; L(seg(cx, y1, cx + Math.cos(ra) * hh * 1.4, y1 + Math.sin(ra) * hh * 1.4), lw, [wd]); }
        var sd = circD(cx, y1, ww * 0.32); piece(sd, U.mix(cO, gold, 0.4), { bb: [cx - 10, y1 - 10, cx + 10, y1] }); L(sd, lw, [wd]);
      } else if (p === 7) {
        piece(U.rect(x0, y0, x1, y1), cA);
        var i1 = ww * 0.2, i2 = ww * 0.38;
        var a1p = U.archPoly(x0 + i1, y0 + i1, x1 - i1, y1 + 2), a2p = U.archPoly(x0 + i2, y0 + i2, x1 - i2, y1 + 2);
        piece(a1p, cO); piece(a2p, cB, { k: 1.4 });
        L(U.polyD(a1p), lw, [wd]); L(U.polyD(a2p), lw, [wd]);
      } else {
        piece(U.rect(x0, y0, x1, y1), cA, { k: 1.1 });
        [[cx, y0 + r * 0.95, ww * 0.24, cB], [cx - ww * 0.2, y0 + hh * 0.62, ww * 0.18, cO], [cx + ww * 0.21, y0 + hh * 0.8, ww * 0.17, cB], [cx - ww * 0.12, y1 - ww * 0.12, ww * 0.1, U.lighten(cB, 0.4)]].forEach(function (d) {
          var cp = U.circlePoly(d[0], d[1], d[2], 14); piece(cp, d[3], { k: 1.5 }); L(U.polyD(cp), lw, [wd]);
        });
      }
    }
    L(w.d, w.big ? 3.2 : 2.8, null, true);
    var out = ops; ops = save; R = saveR;
    return out;
  };

  /* ---------- スプライト等の外部生成用 API ---------- */
  S.begin = function (seed) { S._save = [ops, R]; ops = []; R = U.rng(seed); };
  S.end = function () { var o = ops; ops = S._save[0]; R = S._save[1]; return o; };
  S.api = { P: function () { return P.apply(null, arguments); }, L: function () { return L.apply(null, arguments); }, G: G, clipD: clipD, circD: circD, seg: seg, wedge: wedge,
    pick: function (a) { return pick(a); }, rnd: function () { return R(); }, outsideCircle: outsideCircle, CASTLE: CASTLE };

  /* ---------- 全体の組み立て ---------- */
  S.build = function (F) {
    ops = []; tiles = []; R = U.rng(20261129); S.rainbowSegs = [];
    // 下地（鉛）
    P(U.rect(F.x0 - 5, F.y0 - 5, F.x1 + 5, F.y1 + 5), G('#100a14'), 0, { tk: 0, rim: 0, bub: 0 });
    gridBack(F);
    ops.push({ t: 'push', d: U.polyD(U.rect(S.INNER.x0, F.y0 - 10, S.INNER.x1, S.INNER.y1)) });
    sky();
    rainbow();
    backTrees();
    castle();
    lawn();
    pathTiles();
    hedges();
    steps();
    frontBushes();
    grass();
    ops.push({ t: 'pop' });
    gridFrame(F);
    L(U.polyD(U.rect(F.x0 + 3.5, F.y0 + 2.5, F.x1 - 3.5, F.y1 - 3.5)), 7.5, null, true);
    return { ops: ops, tiles: tiles, frame: F };
  };

  return S;
})();
