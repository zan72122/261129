/* ===== raster.js : ガラス片を Canvas2D で焼き付ける（色・筋・気泡・縁の陰／鉛線／ID） ===== */
'use strict';
var Raster = (function () {
  var RS = {};
  RS.REF_K = 2.7;   // 筋模様の密度の基準（デバイスpx / 設計単位）
  var TEX = 512;

  /* ---------- 吹きガラスの筋（タイル化できる） ---------- */
  RS.makeStreaks = function () {
    var out = [];
    for (var v = 0; v < 4; v++) {
      var c = document.createElement('canvas'); c.width = c.height = TEX;
      var x = c.getContext('2d'), rnd = U.rng(1234 + v * 77);
      x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, TEX, TEX);
      function stroke(fn) { for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) { x.save(); x.translate(ox * TEX, oy * TEX); fn(); x.restore(); } }
      x.lineCap = 'round';
      // 大きなムラ（厚みの差）
      var nb = v === 1 ? 26 : 14;
      for (var i = 0; i < nb; i++) {
        var px = rnd() * TEX, py = rnd() * TEX, r = 40 + rnd() * 120, light = rnd() < 0.5, a = 0.10 + rnd() * 0.14;
        stroke(function () {
          var g = x.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, light ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(128,128,128,0)');
          x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
        });
      }
      // 太い流れ
      var nw = v === 1 ? 40 : 90;
      for (var j = 0; j < nw; j++) {
        (function () {
          var sx = rnd() * TEX, sy = rnd() * TEX, len = 120 + rnd() * 300, bend = (rnd() - 0.5) * (v === 3 ? 120 : 50), drift = (rnd() - 0.5) * 40;
          var w = 6 + rnd() * 22, light = rnd() < 0.55, a = 0.05 + rnd() * 0.09;
          stroke(function () {
            x.strokeStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(20,10,30,' + a + ')'; x.lineWidth = w;
            x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + len / 2, sy + bend, sx + len, sy + drift); x.stroke();
          });
        })();
      }
      // 細い筆あと
      var nf = v === 1 ? 160 : 420;
      for (var k = 0; k < nf; k++) {
        (function () {
          var sx = rnd() * TEX, sy = rnd() * TEX, len = 40 + rnd() * 220, bend = (rnd() - 0.5) * (v === 3 ? 70 : 26), drift = (rnd() - 0.5) * 20;
          var w = 0.8 + rnd() * 4, light = rnd() < 0.6, a = 0.06 + rnd() * 0.2;
          stroke(function () {
            x.strokeStyle = light ? 'rgba(255,255,255,' + a + ')' : 'rgba(10,0,20,' + a * 0.8 + ')'; x.lineWidth = w;
            x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + len / 2, sy + bend, sx + len, sy + drift); x.stroke();
          });
        })();
      }
      // きらっと光る細線
      for (var m = 0; m < 70; m++) {
        (function () {
          var sx = rnd() * TEX, sy = rnd() * TEX, len = 30 + rnd() * 120, a = 0.18 + rnd() * 0.3;
          stroke(function () {
            x.strokeStyle = 'rgba(255,255,255,' + a + ')'; x.lineWidth = 0.6 + rnd() * 0.8;
            x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + len / 2, sy + (rnd() - 0.5) * 16, sx + len, sy + (rnd() - 0.5) * 10); x.stroke();
          });
        })();
      }
      // 平均が中間灰になるよう補正（ソフトライトで全体が明るく偏らないように）
      var id = x.getImageData(0, 0, TEX, TEX), dd = id.data, sum = 0;
      for (var q = 0; q < dd.length; q += 4) sum += dd[q];
      var shift = Math.round(sum / (dd.length / 4) - 128);
      for (var q2 = 0; q2 < dd.length; q2 += 4) { var v2 = dd[q2] - shift; dd[q2] = dd[q2 + 1] = dd[q2 + 2] = v2 < 0 ? 0 : v2 > 255 ? 255 : v2; dd[q2 + 3] = 255; }
      x.putImageData(id, 0, 0);
      out.push(c);
    }
    // 光の筋だけの透明テクスチャ（明るいハイライト用）
    RS.hi = [];
    for (var hv = 0; hv < 2; hv++) {
      var hc = document.createElement('canvas'); hc.width = hc.height = TEX;
      var hx = hc.getContext('2d'), hr = U.rng(999 + hv * 31);
      hx.lineCap = 'round';
      for (var q = 0; q < 150; q++) {
        (function () {
          var sx = hr() * TEX, sy = hr() * TEX, len = 60 + hr() * 260, bend = (hr() - 0.5) * 60, w = 1 + hr() * (q < 40 ? 16 : 5), a = 0.08 + hr() * (q < 40 ? 0.12 : 0.35);
          for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
            hx.strokeStyle = 'rgba(255,252,235,' + a + ')'; hx.lineWidth = w;
            hx.beginPath(); hx.moveTo(sx + ox * TEX, sy + oy * TEX); hx.quadraticCurveTo(sx + len / 2 + ox * TEX, sy + bend + oy * TEX, sx + len + ox * TEX, sy + (hr() - 0.5) * 30 + oy * TEX); hx.stroke();
          }
        })();
      }
      RS.hi.push(hc);
    }
    return out;
  };

  function p2d(o) { return o.p2d || (o.p2d = new Path2D(o.d)); }
  function applyClips(ctx, clips) { if (clips) for (var i = 0; i < clips.length; i++) ctx.clip(p2d(clips[i]), clips[i].rule || 'nonzero'); }

  function drawPiece(g, I, op, streaks, Lc) {
    var path = p2d(op);
    g.save();
    applyClips(g, op.clip);
    g.clip(path);
    var f = op.fill, bb = op.gbb || op.bb, cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, hw = (bb[2] - bb[0]) / 2 + 1, hh = (bb[3] - bb[1]) / 2 + 1;
    var grad;
    if (f.rad) { grad = g.createRadialGradient(f.rad[0], f.rad[1], f.rad[2], f.rad[0], f.rad[1], f.rad[3]); }
    else {
      var a = f.ang * U.deg, ca = Math.cos(a), sa = Math.sin(a), Lh = Math.abs(ca) * hw + Math.abs(sa) * hh;
      grad = g.createLinearGradient(cx - ca * Lh, cy - sa * Lh, cx + ca * Lh, cy + sa * Lh);
    }
    if (f.stops) f.stops.forEach(function (st) { grad.addColorStop(st[0], U.css(st[1])); });
    else { grad.addColorStop(0, U.css(f.c0)); grad.addColorStop(1, U.css(f.c1)); }
    g.fillStyle = grad;
    g.fill(path);
    var bx = op.bb, bcx = (bx[0] + bx[2]) / 2, bcy = (bx[1] + bx[3]) / 2, rad = Math.hypot(bx[2] - bx[0], bx[3] - bx[1]) / 2 + 2;
    if (op.tex && op.tex.k > 0 && rad > 0) {
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = Math.min(1, op.tex.k);
      var T = TEX / RS.REF_K * op.tex.s;
      g.save();
      g.translate(bcx, bcy); g.rotate(op.tex.a);
      var off = (op.rnd / 255) * T;
      var n = Math.ceil((rad + off) / T);
      for (var ix = -n; ix <= n; ix++) for (var iy = -n; iy <= n; iy++) {
        var X = ix * T - off, Y = iy * T - off * 0.7;
        if (X > rad || Y > rad || X + T < -rad || Y + T < -rad) continue;
        g.drawImage(streaks[op.tex.v || 0], X, Y, T, T);
      }
      g.restore();
      if (op.tex.h > 0 && RS.hi) {
        g.globalCompositeOperation = 'color-dodge'; g.globalAlpha = op.tex.h;
        g.save(); g.translate(bcx, bcy); g.rotate(op.tex.a + 0.15);
        for (var jx = -n; jx <= n; jx++) for (var jy = -n; jy <= n; jy++) {
          var X2 = jx * T - off * 0.6, Y2 = jy * T - off * 0.3;
          if (X2 > rad || Y2 > rad || X2 + T < -rad || Y2 + T < -rad) continue;
          g.drawImage(RS.hi[op.rnd % 2], X2, Y2, T, T);
        }
        g.restore();
      }
      if (op.tex.k > 1) { g.globalAlpha = op.tex.k - 1; g.save(); g.translate(bcx, bcy); g.rotate(op.tex.a + 0.4); g.drawImage(streaks[(op.tex.v + 1) % 4], -T / 2, -T / 2, T, T); g.restore(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    if (op.hot) {
      var h = op.hot, hg = g.createRadialGradient(h[0], h[1], 0, h[0], h[1], h[2]);
      hg.addColorStop(0, 'rgba(255,255,236,' + h[3] + ')'); hg.addColorStop(1, 'rgba(255,255,236,0)');
      g.fillStyle = hg; g.fillRect(h[0] - h[2], h[1] - h[2], h[2] * 2, h[2] * 2);
    }
    if (op.bub) {
      var rr = U.rng(op.rnd * 131 + 7);
      for (var b = 0; b < op.bub; b++) {
        var bxp = bx[0] + rr() * (bx[2] - bx[0]), byp = bx[1] + rr() * (bx[3] - bx[1]), br = 0.5 + rr() * 1.3;
        g.beginPath(); g.arc(bxp, byp, br, 0, 6.2832);
        g.fillStyle = 'rgba(255,255,250,0.32)'; g.fill();
        g.lineWidth = 0.35; g.strokeStyle = 'rgba(30,10,40,0.25)'; g.stroke();
        g.beginPath(); g.arc(bxp - br * 0.3, byp - br * 0.3, br * 0.35, 0, 6.2832); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
      }
    }
    if (op.rim > 0) {
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(25,10,35,' + (op.rim * 0.45) + ')'; g.lineWidth = 9; g.stroke(path);
      g.strokeStyle = 'rgba(25,10,35,' + op.rim + ')'; g.lineWidth = 4.2; g.stroke(path);
    }
    g.restore();
    if (I) {
      I.save(); applyClips(I, op.clip);
      I.fillStyle = 'rgb(0,' + op.id + ',' + op.rnd + ')';
      I.fill(path);
      I.restore();
    }
    if (Lc) { Lc.save(); applyClips(Lc, op.clip); Lc.fillStyle = '#000'; Lc.fill(path); Lc.restore(); }
  }
  function drawLead(g, I, op, Lc) {
    var path = p2d(op);
    g.save(); applyClips(g, op.clip);
    g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = op.w; g.strokeStyle = '#120b16'; g.stroke(path);
    g.restore();
    if (Lc) {
      Lc.save(); applyClips(Lc, op.clip);
      Lc.lineJoin = 'round'; Lc.lineCap = 'round'; Lc.lineWidth = op.w; Lc.strokeStyle = '#fff'; Lc.stroke(path);
      Lc.restore();
    }
  }

  /* ops を描く。xf = {k, ox, oy} */
  RS.paint = function (g, I, ops, xf, streaks, clipD, Lc) {
    [g, I, Lc].forEach(function (c) { if (!c) return; c.save(); c.setTransform(xf.k, 0, 0, xf.k, -xf.ox * xf.k, -xf.oy * xf.k); if (clipD) c.clip(new Path2D(clipD)); });
    var depth = 0;
    for (var i = 0; i < ops.length; i++) {
      var op = ops[i];
      if (op.t === 'p') drawPiece(g, I, op, streaks, Lc);
      else if (op.t === 'l') drawLead(g, I, op, Lc);
      else if (op.t === 'push') { depth++; [g, I, Lc].forEach(function (c) { if (c) { c.save(); c.clip(p2d(op)); } }); }
      else if (op.t === 'pop') { depth--; [g, I, Lc].forEach(function (c) { if (c) c.restore(); }); }
    }
    while (depth-- > 0) { [g, I, Lc].forEach(function (c) { if (c) c.restore(); }); }
    [g, I, Lc].forEach(function (c) { if (c) c.restore(); });
  };

  /* にじみ用の縮小ぼかし */
  RS.makeHalo = function (src, out) {
    var w = Math.max(8, Math.round(src.width / 8)), h = Math.max(8, Math.round(src.height / 8));
    if (!out) { out = document.createElement('canvas'); }
    out.width = w; out.height = h;
    var t = document.createElement('canvas'); t.width = Math.max(4, w >> 1); t.height = Math.max(4, h >> 1);
    var tx = t.getContext('2d'); tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'high';
    var ox = out.getContext('2d'); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
    ox.drawImage(src, 0, 0, w, h);
    tx.drawImage(out, 0, 0, t.width, t.height);
    ox.clearRect(0, 0, w, h);
    ox.globalAlpha = 1; ox.drawImage(t, 0, 0, w, h);
    ox.globalAlpha = 0.5;
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { ox.drawImage(t, d[0], d[1], w, h); });
    ox.globalAlpha = 1;
    return out;
  };

  return RS;
})();
