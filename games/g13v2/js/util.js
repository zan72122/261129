/* ===== util.js : 乱数・ノイズ・色・幾何（ボロノイ／多角形）・パス生成 ===== */
'use strict';
var U = (function () {
  var U = {};

  /* ---------- 乱数 ---------- */
  U.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.hash = function (x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };

  /* ---------- 値ノイズ（CPU側：光のゆらぎ・群れの動き） ---------- */
  function hh(i, j) { var h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
  U.noise = function (x, y) {
    var i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var a = hh(i, j), b = hh(i + 1, j), c = hh(i, j + 1), d = hh(i + 1, j + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  U.fbm = function (x, y) {
    return U.noise(x, y) * 0.55 + U.noise(x * 2.03 + 7.1, y * 2.03 - 3.3) * 0.3 + U.noise(x * 4.1 - 2.7, y * 4.1 + 9.2) * 0.15;
  };

  /* ---------- 数学 ---------- */
  U.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.smooth = function (a, b, x) { var t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  U.deg = Math.PI / 180;

  /* ---------- 色 ---------- */
  U.hex = function (h) {
    if (Array.isArray(h)) return h.slice();
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  };
  U.css = function (c, a) {
    var r = U.clamp(Math.round(c[0]), 0, 255), g = U.clamp(Math.round(c[1]), 0, 255), b = U.clamp(Math.round(c[2]), 0, 255);
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  };
  U.mix = function (a, b, t) { a = U.hex(a); b = U.hex(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  U.scale = function (a, k) { a = U.hex(a); return [a[0] * k, a[1] * k, a[2] * k]; };
  U.lighten = function (a, t) { return U.mix(a, [255, 255, 255], t); };
  U.darken = function (a, t) { return U.mix(a, [0, 0, 0], t); };
  U.rgb2hsl = function (c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  };
  U.hsl2rgb = function (h, s, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    var r, g, b; h = ((h % 1) + 1) % 1;
    if (s === 0) { r = g = b = l; } else { var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3); }
    return [r * 255, g * 255, b * 255];
  };
  /* 色を少しゆらす（ガラスの個体差） */
  U.jitter = function (c, rnd, amt) {
    c = U.hex(c); var k = 1 + (rnd() - 0.5) * amt;
    return [c[0] * k + (rnd() - 0.5) * amt * 40, c[1] * k + (rnd() - 0.5) * amt * 40, c[2] * k + (rnd() - 0.5) * amt * 40];
  };
  /* 塗り用：色相を保ったまま光るガラス色へ */
  U.vivid = function (c) {
    var hsl = U.rgb2hsl(U.hex(c));
    var s = Math.max(hsl[1], 0.62), l = U.clamp(hsl[2] < 0.5 ? 0.5 + (hsl[2] - 0.3) * 0.25 : hsl[2], 0.46, 0.7);
    if (hsl[1] < 0.12) { s = hsl[1]; }
    return U.hsl2rgb(hsl[0], s, l);
  };
  /* ガラスを重ねたときの透過色（減法混色寄り） */
  U.layer = function (a, b) {
    a = U.hex(a); b = U.hex(b);
    var m = [Math.sqrt(a[0] * b[0]), Math.sqrt(a[1] * b[1]), Math.sqrt(a[2] * b[2])];
    var p = [a[0] * b[0] / 255, a[1] * b[1] / 255, a[2] * b[2] / 255];
    return U.mix(p, m, 0.72);
  };

  /* ---------- 多角形 ---------- */
  U.clipHalf = function (poly, nx, ny, d) { // nx*x+ny*y <= d を残す
    var out = [], n = poly.length;
    for (var i = 0; i < n; i++) {
      var A = poly[i], B = poly[(i + 1) % n];
      var da = nx * A[0] + ny * A[1] - d, db = nx * B[0] + ny * B[1] - d;
      if (da <= 0) out.push(A);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        var t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
      }
    }
    return out;
  };
  U.centroid = function (p) {
    var a = 0, cx = 0, cy = 0, n = p.length;
    for (var i = 0; i < n; i++) {
      var x0 = p[i][0], y0 = p[i][1], x1 = p[(i + 1) % n][0], y1 = p[(i + 1) % n][1], f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    if (Math.abs(a) < 1e-9) { var sx = 0, sy = 0; p.forEach(function (q) { sx += q[0]; sy += q[1]; }); return [sx / n, sy / n]; }
    return [cx / (3 * a), cy / (3 * a)];
  };
  U.area = function (p) { var a = 0, n = p.length; for (var i = 0; i < n; i++) a += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1]; return Math.abs(a) / 2; };
  U.bbox = function (p) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    p.forEach(function (q) { if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; });
    return [x0, y0, x1, y1];
  };
  U.inPoly = function (pt, poly) {
    var x = pt[0], y = pt[1], c = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
    }
    return c;
  };
  U.rect = function (x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };
  U.circlePoly = function (cx, cy, r, n, a0, a1) {
    n = n || 48; a0 = a0 === undefined ? 0 : a0; a1 = a1 === undefined ? Math.PI * 2 : a1;
    var out = [], full = Math.abs(a1 - a0) >= Math.PI * 2 - 1e-6, m = full ? n : n + 1;
    for (var i = 0; i < m; i++) { var a = a0 + (a1 - a0) * i / n; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  };

  /* ボロノイ（領域 bbox 多角形の中でサイトごとのセル） */
  U.voronoi = function (sites, bound) {
    var cells = [];
    for (var i = 0; i < sites.length; i++) {
      var pi = sites[i], cell = bound.slice();
      var near = [];
      for (var j = 0; j < sites.length; j++) if (j !== i) { var dx = sites[j][0] - pi[0], dy = sites[j][1] - pi[1]; near.push([dx * dx + dy * dy, j]); }
      near.sort(function (a, b) { return a[0] - b[0]; });
      for (var k = 0; k < Math.min(near.length, 24) && cell.length > 2; k++) {
        var pj = sites[near[k][1]];
        var nx = pj[0] - pi[0], ny = pj[1] - pi[1], d = (pj[0] * pj[0] + pj[1] * pj[1] - pi[0] * pi[0] - pi[1] * pi[1]) / 2;
        cell = U.clipHalf(cell, nx, ny, d);
      }
      cells.push(cell);
    }
    return cells;
  };
  /* 領域内にサイトをばらまいてロイド緩和 */
  U.scatter = function (poly, spacing, rnd, iters, aniso) {
    var bb = U.bbox(poly), sites = [], ax = aniso ? aniso[0] : 1, ay = aniso ? aniso[1] : 1;
    var n = Math.max(1, Math.round(U.area(poly) / (spacing * spacing)));
    var tries = 0;
    while (sites.length < n && tries < n * 60) {
      tries++;
      var p = [bb[0] + rnd() * (bb[2] - bb[0]), bb[1] + rnd() * (bb[3] - bb[1])];
      if (U.inPoly(p, poly)) sites.push(p);
    }
    if (!sites.length) sites.push(U.centroid(poly));
    var bound = U.rect(bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 2);
    for (var it = 0; it < (iters === undefined ? 2 : iters); it++) {
      // 異方性：座標を伸縮してボロノイ→戻す
      var s2 = sites.map(function (q) { return [q[0] / ax, q[1] / ay]; });
      var b2 = bound.map(function (q) { return [q[0] / ax, q[1] / ay]; });
      var cells = U.voronoi(s2, b2);
      sites = cells.map(function (c, i) {
        if (c.length < 3) return sites[i];
        var ct = U.centroid(c); ct = [ct[0] * ax, ct[1] * ay];
        return U.inPoly(ct, poly) ? ct : sites[i];
      });
    }
    var s3 = sites.map(function (q) { return [q[0] / ax, q[1] / ay]; });
    var b3 = bound.map(function (q) { return [q[0] / ax, q[1] / ay]; });
    return U.voronoi(s3, b3).map(function (c) { return c.map(function (q) { return [q[0] * ax, q[1] * ay]; }); }).filter(function (c) { return c.length > 2; });
  };

  /* ---------- パス文字列 ---------- */
  function f1(v) { return (Math.round(v * 100) / 100).toString(); }
  U.f1 = f1;
  U.polyD = function (p, open) {
    var s = 'M' + f1(p[0][0]) + ',' + f1(p[0][1]);
    for (var i = 1; i < p.length; i++) s += 'L' + f1(p[i][0]) + ',' + f1(p[i][1]);
    return open ? s : s + 'Z';
  };
  /* 辺をゆるく曲げた多角形（隣り合うセルで同じ曲がり方になるよう辺のキーで決定） */
  U.curvyD = function (p, amt) {
    var n = p.length, s = 'M' + f1(p[0][0]) + ',' + f1(p[0][1]);
    for (var i = 0; i < n; i++) {
      var A = p[i], B = p[(i + 1) % n];
      var ka = Math.round(A[0] * 4) * 7919 + Math.round(A[1] * 4), kb = Math.round(B[0] * 4) * 7919 + Math.round(B[1] * 4);
      var P = ka < kb ? A : B, Q = ka < kb ? B : A;
      var dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy) || 1;
      var h = U.hash(Math.round(P[0] * 4) + Math.round(Q[0] * 4) * 0.37, Math.round(P[1] * 4) + Math.round(Q[1] * 4) * 0.61);
      var off = (h - 0.5) * 2 * amt * Math.min(L, 60);
      var cx = (P[0] + Q[0]) / 2 - dy / L * off, cy = (P[1] + Q[1]) / 2 + dx / L * off;
      s += 'Q' + f1(cx) + ',' + f1(cy) + ' ' + f1(B[0]) + ',' + f1(B[1]);
    }
    return s + 'Z';
  };
  U.circleD = function (cx, cy, r) {
    return 'M' + f1(cx - r) + ',' + f1(cy) + 'A' + f1(r) + ',' + f1(r) + ' 0 1 0 ' + f1(cx + r) + ',' + f1(cy) + 'A' + f1(r) + ',' + f1(r) + ' 0 1 0 ' + f1(cx - r) + ',' + f1(cy) + 'Z';
  };
  U.ellipseD = function (cx, cy, rx, ry, rot) {
    var p = [], n = 28, c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; p.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return U.polyD(p);
  };
  /* アーチ窓 */
  U.archPoly = function (x0, y0, x1, y1) {
    var w = x1 - x0, r = w / 2, cx = (x0 + x1) / 2, out = [[x0, y1]], n = 16;
    for (var k = 0; k <= n; k++) { var b = Math.PI + k / n * Math.PI; out.push([cx + Math.cos(b) * r, y0 + r + Math.sin(b) * r]); }
    out.push([x1, y1]);
    return out;
  };
  /* 尖塔（ふくらみのある円錐屋根） */
  U.spirePoly = function (ax, ay, x0, x1, yb, bulge) {
    var out = [], n = 10, b = bulge === undefined ? -0.12 : bulge;
    for (var i = 0; i <= n; i++) { var t = i / n; var x = U.lerp(x0, ax, t), y = U.lerp(yb, ay, t); x += (ax - x0) * b * Math.sin(t * Math.PI); out.push([x, y]); }
    for (var j = 1; j <= n; j++) { var t2 = j / n; var x2 = U.lerp(ax, x1, t2), y2 = U.lerp(ay, yb, t2); x2 += (x1 - ax) * -b * Math.sin(t2 * Math.PI); out.push([x2, y2]); }
    return out;
  };
  /* 胸壁（凸凹の帯） */
  U.crenelPoly = function (x0, x1, ytop, ybot, mh, n) {
    var out = [[x0, ybot]], w = (x1 - x0) / (2 * n - 1);
    for (var i = 0; i < 2 * n - 1; i++) {
      var xa = x0 + i * w, xb = xa + w, up = i % 2 === 0;
      var y = up ? ytop : ytop + mh;
      out.push([xa, y]); out.push([xb, y]);
    }
    out.push([x1, ybot]);
    return out;
  };
  U.merlonXs = function (x0, x1, n) { var w = (x1 - x0) / (2 * n - 1), r = []; for (var i = 1; i < 2 * n - 1; i++) r.push(x0 + i * w); return r; };


  /* 絶対座標の M/L/C/Q/Z パスを折れ線へ */
  U.samplePath = function (d, steps) {
    steps = steps || 8;
    var tk = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g), i = 0, cur = [0, 0], out = [], cmd = 'M';
    function num() { return parseFloat(tk[i++]); }
    while (i < tk.length) {
      if (/[MLCQZ]/.test(tk[i])) cmd = tk[i++];
      if (cmd === 'Z') { continue; }
      if (cmd === 'M' || cmd === 'L') { cur = [num(), num()]; out.push(cur); }
      else if (cmd === 'Q') { var q1 = [num(), num()], q2 = [num(), num()]; for (var a = 1; a <= steps; a++) { var t = a / steps, u = 1 - t; out.push([u * u * cur[0] + 2 * u * t * q1[0] + t * t * q2[0], u * u * cur[1] + 2 * u * t * q1[1] + t * t * q2[1]]); } cur = q2; }
      else if (cmd === 'C') { var c1 = [num(), num()], c2 = [num(), num()], c3 = [num(), num()]; for (var b = 1; b <= steps; b++) { var s = b / steps, v = 1 - s; out.push([v * v * v * cur[0] + 3 * v * v * s * c1[0] + 3 * v * s * s * c2[0] + s * s * s * c3[0], v * v * v * cur[1] + 3 * v * v * s * c1[1] + 3 * v * s * s * c2[1] + s * s * s * c3[1]]); } cur = c3; }
    }
    return out;
  };

  return U;
})();
