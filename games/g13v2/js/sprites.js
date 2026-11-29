/* ===== sprites.js : 動くもの（ユニコーン・花・ちょう・ゆび）もガラス片で組む ===== */
'use strict';
var Sprites = (function () {
  var SP = {};
  var A = Scene.api;

  function glassD(d, c0, c1, ang, o) {
    o = o || {}; o.ta = o.ta === undefined ? ang + 90 : o.ta;
    return A.P(d, A.G(c0, c1, ang), o.id || 0, o);
  }
  /* 輪郭の内側をボロノイで割ったガラス */
  function faceted(d, spacing, colorFn, o) {
    o = o || {};
    var poly = U.samplePath(d, 10), pd = A.clipD(U.polyD(poly));
    var bb = U.bbox(poly), cells = o.seeds ? U.voronoi(o.seeds, U.rect(bb[0] - 3, bb[1] - 3, bb[2] + 3, bb[3] + 3)) : U.scatter(poly, spacing, A.rnd, 2, o.aniso || [1, 1]);
    var cv = o.curvy === undefined ? 0.08 : o.curvy;
    cells.forEach(function (cell) {
      var ct = U.centroid(cell), u = [(ct[0] - bb[0]) / (bb[2] - bb[0] + 1e-6), (ct[1] - bb[1]) / (bb[3] - bb[1] + 1e-6)];
      var c = colorFn(u, ct);
      A.P(cell, o.lav ? A.G(U.lighten(c, 0.3), U.mix(c, '#b4b8e6', o.lav), 75 + A.rnd() * 30) : A.G(U.lighten(c, 0.16), U.darken(c, 0.06), o.gang === undefined ? 70 + A.rnd() * 40 : o.gang), 0, { clip: [pd], curvy: cv, ta: o.ta === undefined ? A.rnd() * 180 : o.ta, tk: o.tk || 0.55, rim: o.rim === undefined ? 0.16 : o.rim, bub: 0, hot: o.hot ? [ct[0] - 3, ct[1] - 4, 10, o.hot] : null });
      A.L(U.curvyD(cell, cv), o.iw || 1.5, [pd]);
    });
    A.L(U.polyD(poly), o.lw || 2.6, null, true);
    return poly;
  }
  function simple(d, c, o) {
    o = o || {};
    var poly = U.samplePath(d, 10);
    A.P(poly, A.G(U.lighten(c, o.lt === undefined ? 0.25 : o.lt), U.darken(c, o.dk || 0.08), o.ang === undefined ? 90 : o.ang), 0, { ta: o.ta === undefined ? 90 : o.ta, tj: 20, tk: o.tk || 0.6, rim: o.rim === undefined ? 0.18 : o.rim, bub: 0, hot: o.hot });
    A.L(U.polyD(poly), o.lw || 2, null, true);
    return poly;
  }
  function ellipse(cx, cy, rx, ry, rot, c, o) {
    o = o || {};
    var p = []; for (var i = 0; i < 26; i++) { var a = i / 26 * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; p.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); }
    A.P(p, o.fill || A.G(U.lighten(c, o.lt === undefined ? 0.3 : o.lt), U.darken(c, 0.1), rot / U.deg + 90), 0, { ta: rot / U.deg, tj: 10, tk: o.tk || 0.55, rim: o.rim === undefined ? 0.2 : o.rim, bub: 0 });
    A.L(U.polyD(p), o.lw || 1.8, null, true);
    return p;
  }

  /* ---------- 花 ---------- */
  SP.FLOWERS = [
    [192, 463, 24, '#f68cac', '#ffd84a'], [137, 482, 18, '#ea6eb0', '#ffd84a'], [242, 462, 14, '#f9b898', '#ffcc40'], [238, 495, 22, '#5a96f0', '#ffb040'],
    [287, 487, 18, '#f46a8a', '#ffd84a'], [258, 430, 11, '#a8b4f4', '#ffd84a'], [280, 433, 8, '#f05070', '#ffe060'], [296, 437, 9, '#f480b4', '#ffe060'],
    [302, 419, 8, '#c494ec', '#ffe060'], [314, 435, 9, '#ec7cb4', '#ffe060'], [268, 446, 7, '#4a78e8', '#ffe060'], [331, 423, 11, '#f494c4', '#ffd84a'],
    [286, 418, 7, '#ffd050', '#f08a30'], [352, 428, 7, '#ffc040', '#f08a30'], [371, 422, 9, '#a4acf2', '#ffd84a'], [515, 415, 8, '#f084a4', '#ffe060'],
    [528, 423, 7, '#ffc848', '#f09030'], [553, 422, 11, '#f494cc', '#ffd84a'], [517, 450, 13, '#f27c9c', '#ffd84a'], [544, 482, 19, '#9c6ae2', '#ffd84a'],
    [606, 504, 19, '#4c92f2', '#ffd84a'], [675, 510, 18, '#f26282', '#ffd84a'], [734, 482, 20, '#ffc444', '#f070a0'], [780, 500, 12, '#e83050', '#ffd84a'],
    [566, 434, 9, '#f6a0c8', '#ffe060'], [592, 446, 7, '#ffd050', '#f08a30']
  ];
  SP.PETALS = ['#f68cac', '#ea6eb0', '#f9b898', '#5a96f0', '#f46a8a', '#a8b4f4', '#ffc444', '#9c6ae2', '#e83050', '#4cc0e8', '#ff9a40', '#ffffff'];
  SP.flowerOps = function (f, petal, seed) {
    Scene.begin(seed);
    var x = f[0], y = f[1], r = f[2] * 1.12, center = f[4];
    if (r >= 10) {
      var sx = x + (A.rnd() - 0.5) * r * 0.3, sb = y + r * 2.3;
      var stem = [[x - 1.6, y + r * 0.3], [x + 1.6, y + r * 0.3], [sx + 1.8, sb], [sx - 1.8, sb]];
      A.P(stem, A.G('#7cc050', '#3a8a36', 0), 0, { ta: 90, tk: 0.5, rim: 0.1, bub: 0 });
      A.L(U.polyD(stem), 1.6, null, true);
      var side = A.rnd() < 0.5 ? -1 : 1, lx = x + side * r * 0.55, ly = y + r * 1.5;
      ellipse(lx, ly, r * 0.55, r * 0.2, side * -0.6, '#5aaa40', { lt: 0.3 });
      A.L(A.seg(x, ly + 2, lx + side * r * 0.4, ly - side * 0 - r * 0.2), 1.1);
    }
    var n = 5, rot = A.rnd() * Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var a = rot + i / n * Math.PI * 2, px = x + Math.cos(a) * r * 0.52, py = y + Math.sin(a) * r * 0.52;
      var c = U.jitter(petal, A.rnd, 0.05);
      ellipse(px, py, r * 0.5, r * 0.37, a, c, { fill: A.G(U.darken(c, 0.06), U.lighten(c, 0.45), a / U.deg), lw: r > 12 ? 2.1 : 1.6 });
    }
    ellipse(x, y, r * 0.3, r * 0.3, 0, center, { fill: A.G(U.lighten(center, 0.4), U.darken(center, 0.12), 60), lw: r > 12 ? 2 : 1.5, tk: 0.5 });
    var ops = Scene.end(), pad = 4;
    return { ops: ops, bb: [x - r * 1.15 - pad, y - r * 1.15 - pad, x + r * 1.25 + pad, y + (r >= 10 ? r * 2.4 : r * 1.15) + pad], pivot: [x, y + (r >= 10 ? r * 2.3 : r)] };
  };

  /* ---------- ちょう ---------- */
  SP.butterflyOps = function (side, upC, loC, s, seed) {
    Scene.begin(seed);
    var k = side;
    function T(x, y) { return [x * k * s, y * s]; }
    function D(pts) { return U.polyD(pts.map(function (p) { return T(p[0], p[1]); })); }
    var up = U.samplePath('M1,-2 C5,-17 18,-22 21,-13 C23,-5 15,0 1.5,1 Z', 8).map(function (p) { return T(p[0], p[1]); });
    var lo = U.samplePath('M1.5,1 C10,1 17,7 14,14 C10,19 4,13 1,4 Z', 8).map(function (p) { return T(p[0], p[1]); });
    A.P(up, A.G(U.lighten(upC, 0.5), upC, 45 * k + 90), 0, { ta: 45, tk: 0.6, rim: 0.2, bub: 0 });
    A.L(U.polyD(up), 1.6, null, true);
    var spot = U.circlePoly(T(12, -11)[0], T(12, -11)[1], 3.2 * s, 10);
    A.P(spot, A.G('#ffffff', U.lighten(upC, 0.6), 90), 0, { tk: 0.3, rim: 0.1, bub: 0 }); A.L(U.polyD(spot), 1.1, null, true);
    A.P(lo, A.G(U.lighten(loC, 0.4), loC, 90), 0, { ta: 120, tk: 0.6, rim: 0.2, bub: 0 });
    A.L(U.polyD(lo), 1.6, null, true);
    A.L(D([[3, -3], [15, -12]]), 0.9);
    var ops = Scene.end();
    var allp = up.concat(lo), bb = U.bbox(allp);
    return { ops: ops, bb: [bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 2], pivot: [0, 0] };
  };
  SP.butterflyBody = function (s, seed) {
    Scene.begin(seed);
    ellipse(0, 1, 1.9 * s, 8.5 * s, 0, '#5a3a8a', { lt: 0.35, lw: 1.4 });
    ellipse(0, -8 * s, 2.2 * s, 2.2 * s, 0, '#4a3078', { lw: 1.3 });
    A.L(A.seg(-0.8 * s, -9.5 * s, -4.5 * s, -16 * s), 1.1); A.L(A.seg(0.8 * s, -9.5 * s, 4.5 * s, -16 * s), 1.1);
    var ops = Scene.end();
    return { ops: ops, bb: [-6 * s, -18 * s, 6 * s, 11 * s], pivot: [0, 0] };
  };

  /* ---------- ユニコーン（各パーツに回転の支点） ---------- */
  var WHITE = ['#fafaff', '#f0f2ff', '#eaeefc', '#f6f2fc'];
  var SHADE = ['#bcc4ee', '#b0bcea', '#c0b8ea', '#a8b2e4'];
  function uw(shade) { return function (u, ct) { return shade(u, ct) ? U.jitter(A.pick(SHADE), A.rnd, 0.03) : U.jitter(A.pick(WHITE), A.rnd, 0.02); }; }
  SP.unicorn = function () {
    var parts = {};
    function part(name, pivot, fn, seed) { Scene.begin(seed); fn(); var ops = Scene.end(); parts[name] = { ops: ops, pivot: pivot }; }
    var hoof = '#e8967a';
    part('tail', [686, 400], function () {
      simple('M684,396 C694,384 710,382 720,390 C730,400 733,418 728,436 C724,450 726,458 732,466 C720,464 714,452 714,440 C714,426 712,412 704,404 C698,399 690,399 684,400 Z', '#f4a2d2', { ang: 60, tk: 0.7, lw: 2.2 });
      simple('M688,402 C698,398 707,404 710,416 C713,430 710,446 704,458 C702,464 704,470 708,474 C698,472 694,462 696,450 C699,436 700,422 696,412 C694,407 691,404 688,404 Z', '#c48ae8', { ang: 80, tk: 0.7, lw: 2.2 });
      simple('M712,392 C722,400 726,414 724,428 C720,418 716,406 708,398 Z', '#ffd0ea', { ang: 70, lw: 1.6 });
      simple('M700,412 C706,424 706,440 701,454 C699,440 699,426 697,416 Z', '#a272d6', { ang: 80, lw: 1.6 });
    }, 31);
    part('farHind', [662, 428], function () {
      faceted('M657,425 C664,423 671,424 674,427 C672,440 668,450 666,460 C665,468 664,474 664,482 L657,482 C657,474 657,466 657,458 C656,446 655,434 657,425 Z', 10, function () { return A.pick(SHADE); }, { seeds: [[664, 438], [660, 470]], curvy: 0.1, lw: 2.0, iw: 1.0, lav: 0.5 });
      simple('M656,481 L665,481 L667,489 L654,489 Z', hoof, { lt: 0.3, lw: 1.8 });
    }, 32);
    part('farFront', [614, 424], function () {
      faceted('M608,421 C613,422 617,423 621,423 C619,436 618,448 618,460 L617,482 L610,482 L610,460 C609,447 608,434 608,421 Z', 10, uw(function (u) { return u[0] > 0.6; }), { seeds: [[614, 440], [614, 470]], curvy: 0.1, lw: 2.0, iw: 1.0, lav: 0.5 });
      simple('M609.5,481 L617.5,481 L619.5,489 L607.5,489 Z', hoof, { lt: 0.3, lw: 1.8 });
    }, 33);
    part('body', [645, 430], function () {
      faceted('M602,425 C596,420 593,412 595,402 C596,394 598,386 600,379 L604,368 C607,358 612,350 618,348 C624,350 627,360 629,372 C631,381 634,391 640,397 C656,398 676,397 688,399 C697,403 699,412 694,421 C690,428 682,431 672,431 C657,433 640,433 628,430 C615,429 606,427 602,424 Z', 20,
        function (u, ct) { var sh = (ct[1] > 424 && ct[0] > 625) || (ct[0] > 672 && ct[1] > 412); return sh ? U.jitter(A.pick(SHADE), A.rnd, 0.03) : U.jitter(A.pick(WHITE), A.rnd, 0.02); },
        { seeds: [[612, 368], [622, 395], [604, 413], [632, 419], [658, 414], [682, 414]], curvy: 0.22, lw: 2.3, iw: 1.05, hot: 0.25, lav: 0.55 });
    }, 34);
    part('nearHind', [682, 420], function () {
      faceted('M671,416 C680,413 690,413 696,417 C697,430 694,440 691,448 C689,456 690,470 690,482 L682,482 C682,470 681,460 682,452 C680,440 675,428 671,416 Z', 10, uw(function (u) { return u[0] > 0.7; }), { seeds: [[684, 428], [686, 448], [685, 470]], curvy: 0.12, lw: 2.0, iw: 1.0, lav: 0.5 });
      simple('M681.5,481 L690.5,481 L692.5,489 L679.5,489 Z', hoof, { lt: 0.3, lw: 1.8 });
    }, 35);
    part('raised', [602, 420], function () {
      faceted('M596,412 C603,414 609,418 614,423 C610,432 601,440 593,447 C589,446 585,444 582,441 C587,433 592,423 596,412 Z', 10, uw(function (u) { return u[1] > 0.6; }), { seeds: [[600, 425], [590, 440]], curvy: 0.1, lw: 2.0, iw: 1.0, lav: 0.5 });
      faceted('M582,441 C586,444 589,446 593,447 C595,452 599,455 603,458 L598,466 C591,461 585,454 582,441 Z', 10, uw(function () { return false; }), { seeds: [[592, 452]], lw: 2.3 });
      simple('M597,466.5 L603.5,458.5 L611,464 L604.5,472.5 Z', hoof, { lt: 0.3, lw: 1.8 });
    }, 36);
    part('mane', [604, 340], function () {
      simple('M599,338 C612,334 623,342 629,356 C634,368 637,381 643,396 C632,399 622,392 616,380 C611,368 606,356 599,346 Z', '#eea0d0', { ang: 60, tk: 0.7, lw: 2 });
      simple('M624,340 C633,344 638,352 640,362 C642,370 645,377 650,384 C642,382 638,374 636,366 C634,356 630,348 622,344 Z', '#e48ec6', { ang: 60, tk: 0.7, lw: 1.8 });
      simple('M600,335 C612,331 624,337 629,349 C633,359 636,372 643,384 C634,378 628,368 622,358 C617,350 609,344 600,341 Z', '#f8b2da', { ang: 50, tk: 0.7, hot: [612, 340, 8, 0.3], lw: 1.8 });
      simple('M607,350 C617,357 624,369 628,382 C631,391 636,397 642,404 C632,402 626,394 622,384 C618,372 613,362 605,355 Z', '#cc9ef0', { ang: 60, tk: 0.7, lw: 1.8 });
      simple('M603,352 C610,362 614,374 616,388 C611,380 606,370 601,361 Z', '#ffcaea', { ang: 70, lw: 1.5 });
    }, 37);
    part('head', [606, 372], function () {
      // 角
      var horn = U.samplePath('M583,346 L556,311 L590,340 Z', 2);
      A.P(horn, A.G('#fff6b8', '#e8a02a', 30), 0, { ta: 50, tk: 0.6, rim: 0.2, bub: 0, hot: [574, 330, 8, 0.45] });
      for (var i = 1; i < 6; i++) { var t = i / 6, ax = U.lerp(583, 556, t), ay = U.lerp(346, 311, t), bx = U.lerp(590, 556, t), by = U.lerp(340, 311, t); A.L(A.seg(ax, ay, bx - 1.2, by + 0.8), 1.2); }
      A.L(U.polyD(horn), 1.9, null, true);
      // 耳
      simple('M594,343 L596.5,326 L607,340 Z', '#ffffff', { lt: 0, lw: 1.9 });
      simple('M597,340 L598,331 L603.5,339 Z', '#f8b8d8', { lw: 1.2 });
      // 顔
      faceted('M583,345 C590,337 600,335 607,340 C613,346 614,356 610,364 C607,371 602,377 596,380 C590,384 582,385 575,383 C569,382 566,378 567,373 C569,365 576,355 583,345 Z', 14,
        function (u, ct) { return ct[0] > 600 ? U.jitter(A.pick(SHADE), A.rnd, 0.02) : U.jitter(A.pick(WHITE), A.rnd, 0.02); },
        { seeds: [[590, 352], [604, 360], [585, 370]], curvy: 0.14, lw: 2.2, iw: 0.9, lav: 0.18 });
      A.L('M570,374.5 Q572.5,372.6 574.2,375.2', 1.2);
      A.L('M570,381.5 Q574.5,383.4 578.5,381.6', 1.0);
      // 目
      var eye = U.samplePath('M587.5,360.5 Q593,355 598,360 Q593,364.5 587.5,360.5 Z', 6);
      A.P(eye, A.G('#5a4a8a', '#1c1438', 90), 0, { tk: 0, rim: 0, bub: 0 });
      A.L(U.polyD(eye), 1.4, null, true);
      ellipse(594.5, 358.8, 1.3, 1.3, 0, '#ffffff', { fill: A.G('#ffffff', '#f0f0ff', 90), lw: 0.01, rim: 0, tk: 0 });
      A.L('M587,359.6 Q592.6,353.6 598.6,359.2', 1.6);
      A.L(A.seg(588.4, 358.4, 585.8, 355.6), 1); A.L(A.seg(590.8, 356.6, 589.8, 353.4), 1); A.L(A.seg(587.4, 360.2, 584.6, 359), 1);
      // 前髪
      simple('M592,337 C587,339 583,344 584,350 C588,345 593,342 600,341 Z', '#f6a6d2', { ang: 60 });
      simple('M597,335 C593,332 588,333 586,337 C590,336 594,337 598,339 Z', '#d6a6f2', { ang: 60 });
    }, 38);
    part('blink', [606, 372], function () {
      var lid = U.samplePath('M586.6,360.8 Q593,354 599,360 Q593,364.4 586.6,360.8 Z', 6);
      A.P(lid, A.G('#f6f4ff', '#dcdcf4', 90), 0, { tk: 0, rim: 0.1, bub: 0 });
      A.L('M587.4,361 Q593,364.4 598.4,360.4', 1.6);
      A.L(A.seg(589, 362, 587, 364.4), 1); A.L(A.seg(591.4, 363, 590.6, 365.8), 1);
    }, 39);
    return parts;
  };

  /* ---------- パレットのボタン（すべて色ガラスの絵だけ） ---------- */
  function rrect(x0, y0, x1, y1, r) {
    var p = [], n = 5;
    [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]].forEach(function (c) {
      for (var i = 0; i <= n; i++) { var a = (c[2] + i * 90 / n) * U.deg; p.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
    });
    return p;
  }
  SP.RAINBOW = ['#ff4d5e', '#ff9a2e', '#ffd83a', '#5ad66f', '#3ec0f0', '#8a5cf0'];
  SP.buttonOps = function (kind, w, h, col, pat, seed) {
    Scene.begin(seed);
    var pane = rrect(1.5, 1.5, w - 1.5, h - 1.5, 5), pd = A.clipD(U.polyD(pane));
    var cx = w / 2, cy = h / 2, R0 = Math.min(w, h) * 0.34;
    function gem(r, c) {
      var g = U.circlePoly(cx, cy, r, 32);
      A.P(g, A.G(U.lighten(c, 0.45), U.darken(c, 0.12), 60), 0, { ta: 40, tk: 0.5, rim: 0.25, bub: 0, hot: [cx - r * 0.35, cy - r * 0.4, r * 0.55, 0.55] });
      A.L(U.polyD(g), 2.2, null, true);
    }
    if (kind === 'color') {
      var c = U.hex(col);
      A.P(pane, A.G(U.lighten(c, 0.12), U.darken(c, 0.28), 70), 0, { ta: 60, tk: 1.1, rim: 0.3, bub: 0 });
      gem(R0, c);
    } else if (kind === 'rainbow') {
      A.P(pane, A.G('#f4ecff', '#cfc4ee', 70), 0, { ta: 60, tk: 0.8, rim: 0.3, bub: 0 });
      for (var i = 0; i < 6; i++) {
        var a0 = -Math.PI / 2 + i * Math.PI / 3, a1 = a0 + Math.PI / 3;
        var wg = A.wedge(cx, cy, a0, a1, R0);
        A.P(wg, A.G(U.lighten(SP.RAINBOW[i], 0.3), SP.RAINBOW[i], 90), 0, { clip: [A.clipD(A.circD(cx, cy, R0))], ta: (a0 + a1) / 2 / U.deg, tk: 0.5, rim: 0.15, bub: 0 });
        A.L(A.seg(cx, cy, cx + Math.cos(a0) * R0, cy + Math.sin(a0) * R0), 1.6);
      }
      A.L(U.circleD(cx, cy, R0), 2.2);
      var sc = U.circlePoly(cx, cy, R0 * 0.28, 16); A.P(sc, A.G('#ffffff', '#fff2b0', 90), 0, { tk: 0.2, rim: 0.1, bub: 0 }); A.L(U.polyD(sc), 1.4, null, true);
    } else if (kind === 'pattern') {
      var base = col ? U.mix(col, [245, 240, 255], 0.72) : U.hex('#ece6fa');
      A.P(pane, A.G(U.lighten(base, 0.2), U.darken(base, 0.12), 70), 0, { ta: 60, tk: 0.7, rim: 0.28, bub: 0 });
      var mc = col ? U.hex(col) : U.hex('#9a7ce6'), mk = function (poly) { A.P(poly, A.G(U.lighten(mc, 0.35), U.darken(mc, 0.12), 70), 0, { tk: 0.4, rim: 0.2, bub: 0, hot: null }); A.L(U.polyD(poly), 1.8, null, true); };
      if (pat === 0) { gem(R0 * 0.95, mc); }
      else if (pat === 1) { [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { mk(U.circlePoly(cx + q[0] * R0 * 0.62, cy + q[1] * R0 * 0.55, R0 * 0.27, 16)); }); }
      else if (pat === 2) { var st = []; for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? R0 * 0.48 : R0 * 1.12; st.push([cx + Math.cos(a) * rr, cy + 2 + Math.sin(a) * rr]); } mk(st); }
      else if (pat === 3) { var hp = []; for (var q2 = 0; q2 <= 40; q2++) { var tq = q2 / 40 * Math.PI * 2; hp.push([cx + 16 * Math.pow(Math.sin(tq), 3) / 17 * R0 * 1.12, cy + 3 - (13 * Math.cos(tq) - 5 * Math.cos(2 * tq) - 2 * Math.cos(3 * tq) - Math.cos(4 * tq)) / 17 * R0 * 1.12]); } mk(hp); }
      else if (pat === 4) { for (var b = -1; b <= 1; b++) { var x0 = cx + b * R0 * 0.8 - R0 * 0.22; mk([[x0 - R0 * 0.5, cy + R0], [x0 + R0 * 0.0, cy + R0], [x0 + R0 * 0.94, cy - R0], [x0 + R0 * 0.44, cy - R0]]); } }
    } else if (kind === 'bubble') {
      A.P(pane, A.G('#d8f2ff', '#8ccaf0', 70), 0, { ta: 60, tk: 0.8, rim: 0.28, bub: 0 });
      [[cx - R0 * 0.35, cy + R0 * 0.25, R0 * 0.62], [cx + R0 * 0.55, cy - R0 * 0.35, R0 * 0.42], [cx + R0 * 0.62, cy + R0 * 0.62, R0 * 0.25]].forEach(function (b2) {
        var bp = U.circlePoly(b2[0], b2[1], b2[2], 24);
        A.P(bp, A.G('#ffffff', '#b8e4ff', 135), 0, { tk: 0.2, rim: 0.12, bub: 0, hot: [b2[0] - b2[2] * 0.35, b2[1] - b2[2] * 0.4, b2[2] * 0.5, 0.8] });
        A.L(U.polyD(bp), 1.6, null, true);
      });
    }
    A.L(U.polyD(pane), 3, null, true);
    var ops = Scene.end();
    return { ops: ops, bb: [0, 0, w, h], pivot: [w / 2, h] };
  };

  /* ---------- 青い小鳥（庭の住人） ---------- */
  SP.birdBody = function (seed) {
    Scene.begin(seed);
    simple('M-9,1 C-9,-5 -3,-8 3,-7 C8,-6 10,-3 10,0 C10,4 5,7 -1,7 C-5,7 -8,5 -9,1 Z', '#4a8ef0', { ang: 60, tk: 0.5, lw: 1.6 });
    simple('M-5,3 C-2,7 4,7 7,3 C4,5 -1,5 -5,3 Z', '#ffe9c0', { ang: 90, lw: 1.2 });
    simple('M-9,0 L-15,-3 L-14,3 Z', '#2f6ad0', { lw: 1.4 });
    simple('M10,-1 L15,0.5 L10,2 Z', '#ffb030', { lw: 1.1 });
    ellipse(5.5, -2.5, 1.3, 1.3, 0, '#1c1438', { lw: 0.01, rim: 0, tk: 0 });
    var ops = Scene.end();
    return { ops: ops, bb: [-17, -10, 17, 10], pivot: [0, 0] };
  };
  SP.birdWing = function (seed) {
    Scene.begin(seed);
    simple('M-4,-2 C-2,-12 6,-14 8,-9 C6,-5 2,-2 -4,-2 Z', '#6aa8ff', { ang: 60, lw: 1.4 });
    var ops = Scene.end();
    return { ops: ops, bb: [-6, -16, 10, 1], pivot: [0, -2] };
  };

  /* ---------- ヒントのゆび ---------- */
  SP.handOps = function () {
    Scene.begin(77);
    simple('M10,30 C5,27 2,23 4,20 C6,18 10,20 13,24 Z', '#ffffff', { lt: 0, lw: 2 });
    simple('M23,19 C23,14 29,14 29,19 L29,22 L23,22 Z', '#f2f0ff', { lt: 0, lw: 2 });
    simple('M29,20 C29,15.5 35,15.5 35,20 L35,24 L29,24 Z', '#eceaff', { lt: 0, lw: 2 });
    simple('M10,26 C10,21 13,19 17,19 L31,19 C35,19 37,22 37,26 L37,37 C37,43 32,47 26,47 L18,47 C13,47 10,43 10,37 Z', '#ffffff', { lt: 0, lw: 2.2 });
    simple('M16.5,21 L16.5,3 C16.5,-1.2 23.5,-1.2 23.5,3 L23.5,21 Z', '#ffffff', { lt: 0, lw: 2.2 });
    simple('M12,41 L35,41 L35,49 L12,49 Z', '#ffd65a', { lt: 0.3, lw: 2 });
    var ops = Scene.end();
    return { ops: ops, bb: [0, -3, 40, 51], pivot: [20, 0] };
  };

  return SP;
})();
