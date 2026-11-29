/* ===== game.js : あそび（ぬりえ）・連続シミュレーション・音・描画ループ ===== */
'use strict';
(function () {
  var cv = document.getElementById('gl');
  var W = 0, H = 0, dpr = 1, F, K, VIEW;
  var built, glassC, infoC, leadC, haloC, gctx, ictx, lctx, infoData, streaks;
  var atlasC, actx, AW = 2048, AH = 0;
  var ready = false;
  var T0 = performance.now(), now = 0, last = 0;

  /* ---------- 状態 ---------- */
  var NW = Scene.WINDOWS.length;
  var wins = Scene.WINDOWS.map(function (w) { return { w: w, st: null, fresh: false, flash: 0, pulse: 0, seed: 0 }; });
  var brush = -1;            // -1 = にじ色（おまかせ）
  var tiles = [];
  var RAINBOW_PAINTS = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#5ad66f', '#3ec9e8', '#4f7bff', '#9d5cf0', '#ff70c8', '#ff6a3d', '#2fd3a6', '#c86bff', '#f9e04b'].map(U.hex);
  var party = 0, partyT = 0, partyOn = false;
  var lastAct = 0, idleHintT = 0;
  var idTab = GLR.idData;
  var segFx = {};           // 虹の欠片ごとの光
  var tileFx = {};
  var doorGlow = 0, castleGlow = 0, skyGlow = 0, gardenGlow = 0;
  var ripples = [];
  var sheen = { x: -2000, v: 0, w: 60, s: 0, next: 6 };
  var beam = { pos: -900, ang: 0.95, s: 0, w: 70, next: 3 };

  /* ---------- 画面サイズと設計座標 ---------- */
  function layout() {
    var cw = window.innerWidth, ch = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var maxPx = 4.4e6; if (cw * ch * dpr * dpr > maxPx) dpr = Math.sqrt(maxPx / (cw * ch));
    W = Math.max(64, Math.round(cw * dpr)); H = Math.max(64, Math.round(ch * dpr));
    cv.width = W; cv.height = H; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    F = Scene.frameFor(W / H);
    K = W / (F.x1 - F.x0);
    VIEW = [F.x0, F.y0, F.x1 - F.x0, H / K];
  }
  function toDesign(cx, cy) { return [F.x0 + cx / window.innerWidth * (F.x1 - F.x0), F.y0 + cy / window.innerHeight * VIEW[3]]; }
  function canvas(w, h, rf) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.ctx = c.getContext('2d', rf ? { willReadFrequently: true } : undefined); return c; }

  /* ---------- 静止ガラスを焼く ---------- */
  function buildStatic() {
    built = Scene.build(F);
    tiles = built.tiles;
    glassC = canvas(W, H); infoC = canvas(W, H, true); leadC = canvas(W, H, true);
    gctx = glassC.ctx; ictx = infoC.ctx; lctx = leadC.ctx;
    ictx.fillStyle = '#000'; ictx.fillRect(0, 0, W, H);
    lctx.fillStyle = '#000'; lctx.fillRect(0, 0, W, H);
    Raster.paint(gctx, ictx, built.ops, { k: K, ox: F.x0, oy: F.y0 }, streaks, null, lctx);
    wins.forEach(function (o, i) { if (o.st) paintWindowRaster(i, true); });
    haloC = Raster.makeHalo(glassC, haloC);
    var img = mergeLead(0, 0, W, H);
    infoData = img.data;
    GLR.uploadStatic(glassC, img, haloC);
  }
  function devRect(bb, pad) {
    var x0 = Math.max(0, Math.floor((bb[0] - pad - F.x0) * K)), y0 = Math.max(0, Math.floor((bb[1] - pad - F.y0) * K));
    var x1 = Math.min(W, Math.ceil((bb[2] + pad - F.x0) * K)), y1 = Math.min(H, Math.ceil((bb[3] + pad - F.y0) * K));
    return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  }
  /* 鉛線マスク（別キャンバス）を情報テクスチャの R に合成 */
  function mergeLead(x, y, w, h) {
    var img = ictx.getImageData(x, y, w, h), d = img.data, ld = lctx.getImageData(x, y, w, h).data;
    for (var i = 0; i < d.length; i += 4) { d[i] = ld[i]; d[i + 3] = 255; }
    ictx.putImageData(img, x, y);
    return img;
  }
  var haloDirty = 0;
  function paintWindowRaster(i, noUpload) {
    var o = wins[i], w = o.w;
    var ops = Scene.windowOps(w, o.st);
    Raster.paint(gctx, ictx, ops, { k: K, ox: F.x0, oy: F.y0 }, streaks, w.d, lctx);
    if (noUpload) return;
    var r = devRect([w.x0, w.y0, w.x1, w.y1], 3);
    GLR.subUpload('glass', r[0], r[1], gctx.getImageData(r[0], r[1], r[2], r[3]));
    var idImg = mergeLead(r[0], r[1], r[2], r[3]);
    GLR.subUpload('info', r[0], r[1], idImg);
    for (var y = 0; y < r[3]; y++) infoData.set(idImg.data.subarray(y * r[2] * 4, (y + 1) * r[2] * 4), ((r[1] + y) * W + r[0]) * 4);
    haloDirty = 0.25;
  }
  function regionAt(x, y) {
    var px = Math.round((x - F.x0) * K), py = Math.round((y - F.y0) * K);
    if (px < 0 || py < 0 || px >= W || py >= H) return { id: 0, lead: 0 };
    var o = (py * W + px) * 4;
    if (infoData[o] > 100) {
      var rr = Math.ceil(4 * K);
      for (var r2 = 1; r2 <= rr; r2++) for (var a2 = 0; a2 < 8; a2++) {
        var qx = px + Math.round(Math.cos(a2 * 0.785) * r2), qy = py + Math.round(Math.sin(a2 * 0.785) * r2);
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
        var q = (qy * W + qx) * 4;
        if (infoData[q] < 40) return { id: infoData[q + 1], lead: infoData[o] };
      }
    }
    return { id: infoData[o + 1], lead: infoData[o] };
  }

  /* ---------- スプライト・アトラス ---------- */
  var SPR = {};      // name -> {bb, uv, ops, cell}
  var flowers = [], butterflies = [], uni = null, uniParts;
  function opsBB(ops) {
    var b = [1e9, 1e9, -1e9, -1e9];
    ops.forEach(function (o) { if (o.t === 'p') { var bb = o.bb; b[0] = Math.min(b[0], bb[0]); b[1] = Math.min(b[1], bb[1]); b[2] = Math.max(b[2], bb[2]); b[3] = Math.max(b[3], bb[3]); } });
    return [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3];
  }
  function buildAtlas() {
    var defs = [];
    flowers = Sprites.FLOWERS.map(function (f, i) {
      var d = Sprites.flowerOps(f, f[3], 1000 + i);
      defs.push({ name: 'f' + i, ops: d.ops, bb: d.bb });
      return flowers[i] && flowers[i].f ? Object.assign(flowers[i], { pivot: d.pivot }) : { f: f, i: i, pivot: d.pivot, petal: f[3], pi: Sprites.PETALS.indexOf(f[3]), rot: 0, rv: 0, sc: 0, sv: 0, ph: Math.random() * 6 };
    });
    var bcol = [['#7cc0fa', '#f4a4c8', 1.0], ['#f6bcd8', '#e2b6f2', 0.78], ['#ffd76a', '#ff9ec4', 0.7]];
    bcol.forEach(function (c, i) {
      var l = Sprites.butterflyOps(-1, c[0], c[1], c[2], 2000 + i * 3), r = Sprites.butterflyOps(1, c[0], c[1], c[2], 2001 + i * 3), b = Sprites.butterflyBody(c[2], 2002 + i * 3);
      defs.push({ name: 'bl' + i, ops: l.ops, bb: l.bb }, { name: 'br' + i, ops: r.ops, bb: r.bb }, { name: 'bb' + i, ops: b.ops, bb: b.bb });
    });
    uniParts = Sprites.unicorn();
    for (var n in uniParts) defs.push({ name: 'u_' + n, ops: uniParts[n].ops, bb: opsBB(uniParts[n].ops) });
    var hd = Sprites.handOps(); defs.push({ name: 'hand', ops: hd.ops, bb: hd.bb }); SPR.handPivot = hd.pivot;
    // 棚詰め
    var maxT = GLR.gl.getParameter(GLR.gl.MAX_TEXTURE_SIZE);
    AW = Math.min(maxT, 2048);
    var x = 2, y = 2, rowH = 0;
    defs.forEach(function (d) {
      var w = Math.ceil((d.bb[2] - d.bb[0]) * K) + 2, h = Math.ceil((d.bb[3] - d.bb[1]) * K) + 2;
      if (x + w > AW - 2) { x = 2; y += rowH + 3; rowH = 0; }
      d.cell = [x, y, w, h]; x += w + 3; rowH = Math.max(rowH, h);
    });
    AH = Math.min(maxT, y + rowH + 4);
    atlasC = canvas(AW, AH); actx = atlasC.ctx;
    defs.forEach(function (d) { drawDef(d); SPR[d.name] = d; });
    GLR.uploadAtlas(atlasC);
  }
  function drawDef(d) {
    var c = d.cell;
    actx.clearRect(c[0] - 1, c[1] - 1, c[2] + 2, c[3] + 2);
    var ox = d.bb[0] - (c[0] + 1) / K, oy = d.bb[1] - (c[1] + 1) / K;
    Raster.paint(actx, null, d.ops, { k: K, ox: ox, oy: oy }, streaks, U.polyD(U.rect(d.bb[0], d.bb[1], d.bb[2], d.bb[3])));
    d.uv = [(c[0] + 1) / AW, (c[1] + 1) / AH, (c[0] + 1 + (d.bb[2] - d.bb[0]) * K) / AW, (c[1] + 1 + (d.bb[3] - d.bb[1]) * K) / AH];
  }
  function recolorFlower(fl) {
    fl.pi = (fl.pi + 1 + ((Math.random() * 3) | 0)) % Sprites.PETALS.length;
    fl.petal = Sprites.PETALS[fl.pi];
    var d = SPR['f' + fl.i], nd = Sprites.flowerOps(fl.f, fl.petal, 1000 + fl.i);
    d.ops = nd.ops; drawDef(d);
    var c = d.cell;
    GLR.subUpload('atlas', c[0] - 1, c[1] - 1, actx.getImageData(c[0] - 1, c[1] - 1, c[2] + 2, c[3] + 2));
  }

  /* ---------- 行列 ---------- */
  function mMul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function mAbout(px, py, a, sx, sy, tx, ty) {
    var c = Math.cos(a), s = Math.sin(a); sx = sx === undefined ? 1 : sx; sy = sy === undefined ? 1 : sy;
    var A = c * sx, B = s * sx, C = -s * sy, D = c * sy;
    return [A, B, C, D, px - (A * px + C * py) + (tx || 0), py - (B * px + D * py) + (ty || 0)];
  }
  var I3 = [1, 0, 0, 1, 0, 0];
  var sprData = new Float32Array(8 * 6 * 160), sprN = 0, topN = 0;
  function pushSpr(d, m, alpha, fr, fg, fb) {
    if (!d || sprN + 6 > sprData.length / 8) return;
    var b = d.bb, u = d.uv;
    var P = [b[0], b[1], b[2], b[1], b[2], b[3], b[0], b[3]], T = [u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]];
    var idx = [0, 1, 2, 0, 2, 3];
    for (var i = 0; i < 6; i++) {
      var j = idx[i], x = P[j * 2], y = P[j * 2 + 1], o = sprN * 8;
      sprData[o] = m[0] * x + m[2] * y + m[4]; sprData[o + 1] = m[1] * x + m[3] * y + m[5];
      sprData[o + 2] = T[j * 2]; sprData[o + 3] = T[j * 2 + 1];
      sprData[o + 4] = fr || 0; sprData[o + 5] = fg || 0; sprData[o + 6] = fb || 0; sprData[o + 7] = alpha === undefined ? 1 : alpha;
      sprN++;
    }
  }

  /* ---------- 粒子 ---------- */
  var parts = [], partData = new Float32Array(11 * 6 * 1400), partN = 0;
  function spawn(o) { if (parts.length < 1300) { o.life = o.max; parts.push(o); } return o; }
  function sparkle(x, y, s, col, life, o) {
    o = o || {};
    return spawn({ x: x, y: y, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, drag: o.drag || 0, s: s, rot: o.rot || Math.random() * 0.8, vr: o.vr || 0, c: col, a: o.a === undefined ? 0 : o.a, shape: o.shape === undefined ? 1 : o.shape, max: life, env: o.env || 'tw', k: o.k || 1 });
  }
  function burst(x, y, col, n, sp, o) {
    o = o || {};
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = sp * (0.35 + Math.random() * 0.8);
      var c = i % 3 === 0 ? [1, 1, 0.92] : col;
      sparkle(x, y, (o.s || 5) * (0.6 + Math.random() * 0.8), c, 0.6 + Math.random() * 0.6, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g: o.g === undefined ? 160 : o.g, drag: 1.2, shape: o.shape === undefined ? (i % 2 ? 2 : 1) : o.shape, a: 0, vr: (Math.random() - 0.5) * 6, env: 'fade' });
    }
  }
  function shards(x, y, col, n, sp) {
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = sp * (0.4 + Math.random() * 0.8);
      spawn({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260, drag: 0.6, s: 3 + Math.random() * 3.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, c: U.jitter(col, Math.random, 0.15).map(function (v) { return U.clamp(v / 255, 0, 1); }), a: 1, shape: 4, max: 0.9 + Math.random() * 0.7, env: 'fade', k: 1 });
    }
  }
  function c01(c) { c = U.hex(c); return [c[0] / 255, c[1] / 255, c[2] / 255]; }
  // ほこり（光の中を漂う）
  var motes = [];
  function initMotes() {
    motes = [];
    for (var i = 0; i < 46; i++) motes.push({ x: 80 + Math.random() * 720, y: 40 + Math.random() * 470, s: 0.9 + Math.random() * 1.8, ph: Math.random() * 100, sp: 0.4 + Math.random() * 0.8 });
  }

  /* ---------- 音 ---------- */
  var ac = null, master = null;
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  function initAudio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
        master = ac.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ac.destination);
      } catch (e) { ac = null; }
    }
    if (ac && ac.state === 'suspended') ac.resume();
  }
  function tone(f, t, v, dur, type, partials) {
    if (!ac) return;
    var T = ac.currentTime + (t || 0);
    (partials || [[1, 1]]).forEach(function (p) {
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * p[1]), T + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, T + dur * (p[2] || 1));
      o.connect(g); g.connect(master); o.start(T); o.stop(T + dur + 0.05);
    });
  }
  function bell(f, t, v) { tone(f, t, v || 0.07, 1.3, 'sine', [[1, 1], [2.01, 0.35, 0.5], [3.01, 0.12, 0.3]]); }
  function tink(f, t, v) { tone(f, t, v || 0.05, 0.5, 'sine', [[1, 1], [2.76, 0.4, 0.5], [5.4, 0.18, 0.3]]); }
  function harp(f, t, v) { tone(f, t, v || 0.07, 1.1, 'triangle', [[1, 1], [2, 0.25, 0.6]]); }
  function pop(t) {
    if (!ac) return; var T = ac.currentTime + (t || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(380, T); o.frequency.exponentialRampToValueAtTime(900, T + 0.12);
    g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.06, T + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, T + 0.22);
    o.connect(g); g.connect(master); o.start(T); o.stop(T + 0.25);
  }
  function neigh() {
    if (!ac) return; var T = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain(), fl = ac.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(620, T); o.frequency.exponentialRampToValueAtTime(980, T + 0.18); o.frequency.exponentialRampToValueAtTime(520, T + 0.75);
    lf.frequency.value = 22; lg.gain.value = 55; lf.connect(lg); lg.connect(o.frequency);
    fl.type = 'lowpass'; fl.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.05, T + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, T + 0.8);
    o.connect(fl); fl.connect(g); g.connect(master); o.start(T); lf.start(T); o.stop(T + 0.85); lf.stop(T + 0.85);
    [0, 2, 4, 7].forEach(function (k, i) { tink(SCALE[k] * 2, 0.3 + i * 0.07, 0.03); });
  }

  /* ---------- 窓をぬる ---------- */
  function colDist(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
  function paintColor() {
    if (brush >= 0 && tiles[brush]) return tiles[brush].paint.slice();
    return RAINBOW_PAINTS[(Math.random() * RAINBOW_PAINTS.length) | 0].slice();
  }
  function paintWindow(i, fromDrag) {
    var o = wins[i], c = paintColor();
    if (brush < 0 && o.st) { var tries = 0; while (colDist(c, o.st.c) < 60 && tries++ < 8) c = paintColor(); }
    o.seed++;
    if (o.st && colDist(o.st.c, c) < 30) { o.st = { c: o.st.c, prev: o.st.prev, p: (o.st.p + 1) % Scene.PATTERNS, seed: o.seed }; }
    else {
      var np = (Math.random() * Scene.PATTERNS) | 0;
      if (o.st && np === o.st.p) np = (np + 1 + ((Math.random() * (Scene.PATTERNS - 1)) | 0)) % Scene.PATTERNS;
      o.st = { c: c, prev: o.st ? o.st.c : null, p: np, seed: o.seed };
    }
    paintWindowRaster(i);
    o.flash = 1; o.pulse = 1; o.fresh = true;
    var w = o.w, cc = c01(o.st.c);
    burst(w.cx, w.cy, cc, 14, 120, { s: 5 });
    shards(w.cx, w.cy, o.st.c, 6, 120);
    addRipple(w.cx, w.cy, cc, 0.9);
    bell(SCALE[i % SCALE.length], 0, 0.07); tink(SCALE[(i + 4) % SCALE.length] * 2, 0.08, 0.025);
    if (brush >= 0 && tiles[brush]) orb(tiles[brush], w, cc);
    if (Math.random() < 0.5) uniCheer(0.4);
    lastAct = now;
    if (!partyOn && wins.every(function (q) { return q.fresh; })) setTimeout(celebrate, 650);
  }
  function orb(tile, w, cc) {
    var x0 = tile.cx, y0 = tile.cy, x1 = w.cx, y1 = w.cy, n = 10;
    for (var i = 0; i < n; i++) {
      var t = i / n;
      sparkle(U.lerp(x0, x1, t) + Math.sin(t * 3.14) * -30, U.lerp(y0, y1, t) - Math.sin(t * 3.14) * 60, 5 + t * 3, cc, 0.25 + t * 0.35, { shape: 0, a: 0, env: 'fade', k: 1.4 });
    }
  }
  function addRipple(x, y, c, s) {
    ripples.push({ x: x, y: y, age: 0, s: s, c: c });
    if (ripples.length > 8) ripples.shift();
  }

  /* ---------- お祝い ---------- */
  function celebrate() {
    if (partyOn) return;
    partyOn = true; partyT = 0;
    [0, 2, 4, 5, 7, 9].forEach(function (k, i) { bell(SCALE[k], i * 0.13, 0.07); });
    [0, 4, 7].forEach(function (k) { bell(SCALE[k] / 2, 0.85, 0.05); bell(SCALE[k], 0.85, 0.04); });
    uniCheer(1); uni.rear = 1;
    butterflies.forEach(function (b) { b.mode = 'dance'; b.t = 0; });
    flowers.forEach(function (f, i) { f.sv += 3 + Math.random() * 2; });
    hint.on = false;
  }
  function endParty() {
    partyOn = false; party = 0;
    wins.forEach(function (o) { o.fresh = false; });
    butterflies.forEach(function (b) { b.mode = 'fly'; });
    [9, 7, 5, 4, 2, 0].forEach(function (k, i) { tink(SCALE[k], i * 0.09, 0.03); });
  }

  /* ---------- ユニコーン ---------- */
  function spring(o, k, d, dt) { o.v += (-k * o.x - d * o.v) * dt; o.x += o.v * dt; }
  function initUni() {
    uni = { head: { x: 0, v: 0 }, tail: { x: 0, v: 0 }, leg: { x: 0, v: 0 }, mane: { x: 0, v: 0 }, body: { x: 0, v: 0 }, jump: { x: 0, v: 0 }, rear: 0, blink: 0, nextBlink: 2, nextAct: 5, hearts: 0 };
  }
  function uniCheer(s) {
    uni.head.v -= 2.2 * s; uni.tail.v += 4 * s; uni.leg.v -= 3 * s; uni.jump.v -= 60 * s;
  }
  function tapUnicorn(x, y) {
    uniCheer(1.2); uni.rear = Math.min(1, uni.rear + 0.8);
    neigh();
    for (var i = 0; i < 6; i++) sparkle(x + (Math.random() - 0.5) * 30, y - 10, 7 + Math.random() * 5, c01(['#ff7ab6', '#ff9ccf', '#ffd1e8'][i % 3]), 1.4, { vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 40, shape: 3, a: 1, env: 'fade', drag: 0.4 });
    hornSparkles(28);
    addRipple(x, y, [1, 0.8, 0.95], 0.7);
  }
  function hornTip() { var m = uniMat('head'); return [m[0] * 556 + m[2] * 311.5 + m[4], m[1] * 556 + m[3] * 311.5 + m[5]]; }
  function hornSparkles(n) {
    var tp = hornTip();
    for (var i = 0; i < n; i++) {
      var a = -2.4 + Math.random() * 1.6, v = 60 + Math.random() * 120, c = c01(RAINBOW_PAINTS[i % 8]);
      sparkle(tp[0], tp[1], 4 + Math.random() * 4, c, 0.9 + Math.random() * 0.6, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, drag: 1, shape: i % 2 ? 2 : 1, env: 'fade' });
    }
  }
  var uniRoot = I3;
  function uniMat(name) {
    var u = uni, t = now;
    var m;
    if (name === 'head') m = mAbout(607, 374, u.head.x * 0.35 + Math.sin(t * 0.7) * 0.03 + Math.sin(t * 1.6) * 0.008, 0.9, 0.9, 1, 2);
    else if (name === 'mane') m = mAbout(606, 342, u.head.x * 0.25 + Math.sin(t * 1.1 + 0.5) * 0.04, 0.95, 0.95, 1, 3);
    else if (name === 'tail') m = mAbout(689, 400, u.tail.x * 0.4 + Math.sin(t * 0.9) * 0.07 + Math.sin(t * 2.3) * 0.025);
    else if (name === 'raised') m = mAbout(602, 420, u.leg.x * 0.4 + Math.sin(t * 0.8) * 0.05);
    else if (name === 'body') { var b = Math.sin(t * 1.55); m = mAbout(645, 433, 0, 1 + b * 0.006, 1 + b * 0.014); }
    else m = I3;
    return mMul(uniRoot, m);
  }

  /* ---------- ちょう ---------- */
  function initButterflies() {
    butterflies = [
      { x: 357, y: 486, vx: 0, vy: 0, ph: 0, rest: 3, mode: 'fly', tgt: null, i: 0, tilt: 0, seed: 1 },
      { x: 767, y: 457, vx: 0, vy: 0, ph: 1, rest: 5, mode: 'fly', tgt: null, i: 1, tilt: 0, seed: 2 },
      { x: 200, y: 300, vx: 0, vy: 0, ph: 2, rest: 0, mode: 'away', tgt: null, i: 2, tilt: 0, seed: 3, hidden: true, wait: 20 }
    ];
    butterflies[0].landed = true; butterflies[1].landed = true;
  }
  function pickTarget(b) {
    var f = flowers[(Math.random() * flowers.length) | 0];
    return [f.f[0], f.f[1] - f.f[2] * 0.4];
  }
  function updateButterflies(dt) {
    butterflies.forEach(function (b) {
      if (b.hidden) { b.wait -= dt; if (b.wait <= 0) { b.hidden = false; b.x = Math.random() < 0.5 ? 70 : 810; b.y = 260 + Math.random() * 120; b.mode = 'fly'; b.landed = false; b.tgt = pickTarget(b); } return; }
      var t = now;
      if (b.mode === 'dance') {
        var a = t * 1.4 + b.i * 2.1, rx = 220, ry = 120;
        var tx = 440 + Math.cos(a) * rx, ty = 270 + Math.sin(a * 1.3) * ry;
        b.vx += (tx - b.x) * 3 * dt; b.vy += (ty - b.y) * 3 * dt; b.vx *= 1 - 1.5 * dt; b.vy *= 1 - 1.5 * dt; b.landed = false;
        if (Math.random() < dt * 14) sparkle(b.x, b.y + 4, 3 + Math.random() * 3, c01(RAINBOW_PAINTS[(Math.random() * 12) | 0]), 0.8, { vy: 20, shape: 1, env: 'fade' });
      } else if (b.landed) {
        b.vx = 0; b.vy = 0; b.rest -= dt;
        if (b.rest <= 0) { b.landed = false; b.tgt = pickTarget(b); b.vy = -40; }
      } else {
        if (!b.tgt) b.tgt = pickTarget(b);
        var dx = b.tgt[0] - b.x, dy = b.tgt[1] - b.y, d = Math.hypot(dx, dy) + 1e-6;
        var wob = U.noise(t * 0.9 + b.seed * 10, b.seed) - 0.5, wob2 = U.noise(b.seed * 7, t * 1.1) - 0.5;
        b.vx += (dx / d * 70 + wob * 260) * dt; b.vy += (dy / d * 70 + wob2 * 260 - 20) * dt;
        var sp = Math.hypot(b.vx, b.vy), mx = 85; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
        if (d < 10) { b.landed = true; b.rest = 3 + Math.random() * 6; b.x = b.tgt[0]; b.y = b.tgt[1]; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.x = U.clamp(b.x, 75, 805); b.y = U.clamp(b.y, 120, 525);
      var fr = b.landed ? 0.9 + 0.6 * Math.sin(t * 1.3 + b.i) : 13;
      b.ph += fr * dt * (b.landed ? 1 : 1);
      b.tilt += ((b.landed ? 0 : U.clamp(b.vx / 150, -0.5, 0.5)) - b.tilt) * Math.min(1, dt * 4);
    });
  }
  function tapButterfly(b) {
    b.landed = false; b.mode = 'fly'; b.vx = (Math.random() - 0.5) * 160; b.vy = -140; b.tgt = pickTarget(b);
    for (var i = 0; i < 10; i++) sparkle(b.x, b.y, 3 + Math.random() * 3, c01(['#9fd8ff', '#ffc4e4', '#fff3a0'][i % 3]), 0.9, { vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, shape: 1, env: 'fade' });
    [7, 8, 9].forEach(function (k, i) { tink(SCALE[k], i * 0.05, 0.025); });
  }

  /* ---------- ヒントのゆび ---------- */
  var hint = { on: false, a: 0, x: 0, y: 0, tgt: null, t: 0 };

  /* ---------- 光の連続シミュレーション ---------- */
  var L = { sunX: 440, sunY: 292, sunI: 1, temp: 0, shaftPh: 0, shaftS: 0.5, haze: 0.02, tint: [1, 1, 1] };
  function updateLight(dt) {
    var t = now;
    L.sunX = 440 + 30 * (U.noise(t * 0.021, 1.3) - 0.5) * 2 + 8 * Math.sin(t * 0.13);
    L.sunY = 292 + 22 * (U.noise(t * 0.017, 7.1) - 0.5) * 2;
    L.sunI = 0.95 + 0.25 * U.fbm(t * 0.05, 3.3) + party * 0.25;
    // 色温度：あたたかい金色 → ばら色 → すこし青い昼 → … とゆっくり移る
    var ph = t / 75 * Math.PI * 2;
    var warm = [1.05, 0.99, 0.88], rose = [1.04, 0.95, 0.99], cool = [0.95, 1.0, 1.06], neu = [1.0, 1.0, 1.0];
    var w1 = Math.max(0, Math.cos(ph)), w2 = Math.max(0, Math.cos(ph - 2.1)), w3 = Math.max(0, Math.cos(ph - 4.2));
    var sum = w1 + w2 + w3 + 0.6;
    for (var i = 0; i < 3; i++) L.tint[i] = (warm[i] * w1 + rose[i] * w2 + cool[i] * w3 + neu[i] * 0.6) / sum;
    L.shaftPh = t * 0.06 + party * t * 0.6;
    L.shaftS = 0.35 + 0.65 * U.smooth(0.3, 0.75, U.noise(t * 0.04, 9.7)) + party * 0.5;
    L.haze = 0.012 + 0.03 * L.shaftS;
    // 斜めの光の帯
    beam.next -= dt;
    if (beam.next <= 0 && beam.s <= 0.001) { beam.pos = -1100; beam.ang = 0.75 + Math.random() * 0.5; beam.w = 50 + Math.random() * 60; beam.s = 0.0001; beam.next = 14 + Math.random() * 12; }
    if (beam.s > 0) { beam.pos += dt * 95; beam.s = Math.min(0.55, 0.55 * U.smooth(-1100, -700, beam.pos) * (1 - U.smooth(900, 1300, beam.pos))); if (beam.pos > 1300) beam.s = 0; }
    // つやの反射
    sheen.next -= dt;
    if (sheen.next <= 0) { sheen.x = -600; sheen.v = 520 + Math.random() * 200; sheen.s = 0.12 + Math.random() * 0.08; sheen.w = 40 + Math.random() * 40; sheen.next = 10 + Math.random() * 10; }
    sheen.x += sheen.v * dt; if (sheen.x > 1600) sheen.s = 0;
  }

  /* ---------- 入力 ---------- */
  var downs = {};
  function nearestWindow(x, y, maxD) {
    var best = -1, bd = maxD;
    wins.forEach(function (o, i) {
      var w = o.w, dx = Math.max(w.x0 - x, 0, x - w.x1), dy = Math.max(w.y0 - y, 0, y - w.y1), d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function hitUnicorn(x, y) {
    function el(cx, cy, rx, ry) { var dx = (x - cx) / rx, dy = (y - cy) / ry; return dx * dx + dy * dy < 1; }
    return el(588, 362, 24, 26) || el(646, 414, 56, 24) || (x > 588 && x < 700 && y > 420 && y < 492) || el(712, 425, 22, 44) || el(622, 372, 18, 28);
  }
  function exactWindow(x, y) { for (var i = 0; i < wins.length; i++) { var w = wins[i].w; if (x > w.x0 - 3 && x < w.x1 + 3 && y > w.y0 - 3 && y < w.y1 + 3) return i; } return -1; }
  function hitButterfly(x, y) { for (var i = 0; i < butterflies.length; i++) { var b = butterflies[i]; if (!b.hidden && Math.hypot(b.x - x, b.y - y) < 26) return b; } return null; }
  function hitFlower(x, y) {
    var best = null, bd = 1e9;
    flowers.forEach(function (f) { var d = Math.hypot(f.f[0] - x, f.f[1] - y); if (d < Math.max(14, f.f[2] * 1.25) && d < bd) { bd = d; best = f; } });
    return best;
  }
  function segAt(x, y) {
    var C = Scene.C, dx = x - C[0], dy = y - C[1], r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (r < Scene.RR[4] - 2 || r > Scene.RR[0] + 2) return null;
    var segs = Scene.rainbowSegs;
    for (var i = 0; i < segs.length; i++) { var s = segs[i]; if (r >= s.rI - 1.5 && r <= s.rO + 1.5 && a >= s.a0 && a <= s.a1) return s; }
    return null;
  }
  function tileByID(id) { for (var i = 0; i < tiles.length; i++) if (tiles[i].id === id) return i; return -1; }
  function selectTile(ti) {
    brush = ti; var t = tiles[ti];
    tileFx[t.id] = 1;
    burst(t.cx, t.cy, c01(t.paint), 12, 110, { s: 5, g: 60 });
    var hsl = U.rgb2hsl(t.paint); tink(SCALE[(hsl[0] * 10 | 0) % 10] * 2, 0, 0.05); bell(SCALE[(hsl[0] * 10 | 0) % 10], 0.02, 0.03);
    addRipple(t.cx, t.cy, c01(t.paint), 0.5);
  }
  function selectRainbow(seg) {
    brush = -1;
    var segs = Scene.rainbowSegs;
    segs.forEach(function (s, i) { segFx[s.id] = Math.max(segFx[s.id] || 0, 0.9 * Math.max(0, 1 - Math.abs(i - seg.idx) / 18)); });
  }
  function pluck(seg) {
    segFx[seg.id] = 1;
    var frac = 1 - (seg.a0 + seg.a1) / 2 / -Math.PI; // 左→右
    var note = SCALE[U.clamp(Math.round(frac * 9), 0, 9)] * (seg.ring < 2 ? 1 : 0.5) * (seg.ring % 2 ? 1.122 : 1);
    harp(note, 0, 0.06);
    var C = Scene.C, am = (seg.a0 + seg.a1) / 2, rm = (seg.rI + seg.rO) / 2;
    var x = C[0] + Math.cos(am) * rm, y = C[1] + Math.sin(am) * rm;
    var col = [[1, 0.35, 0.2], [1, 0.9, 0.3], [0.35, 0.85, 0.8], [0.7, 0.5, 1]][seg.ring];
    for (var i = 0; i < 4; i++) sparkle(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 14, 4 + Math.random() * 4, col, 0.8, { vy: -20, shape: 1, env: 'fade' });
  }
  function tapAt(x, y, first, pid) {
    lastAct = now;
    hint.on = false;
    var st = downs[pid];
    if (first) {
      var b = hitButterfly(x, y); if (b) { tapButterfly(b); st.mode = 'other'; return; }
      if (exactWindow(x, y) < 0 && hitUnicorn(x, y)) { tapUnicorn(x, y); st.mode = 'other'; return; }
    }
    var reg = regionAt(x, y), id = reg.id;
    // 窓
    var wi = -1;
    if (id >= 1 && id <= NW) wi = id - 1;
    else { var castle = id === 40 || id === 41 || id === 42 || id === 30; wi = nearestWindow(x, y, castle ? 34 : 20); }
    if (wi >= 0) { if (st.lastWin !== wi) { st.lastWin = wi; paintWindow(wi, !first); } st.mode = 'paint'; return; }
    if (!first && st.mode === 'paint') { trail(x, y); return; }
    var seg = segAt(x, y);
    if (seg) { if (st.lastSeg !== seg.idx) { st.lastSeg = seg.idx; pluck(seg); if (first) selectRainbow(seg); } return; }
    if (!first) { trail(x, y); return; }
    var fl = hitFlower(x, y);
    if (fl) { fl.sv += 6; recolorFlower(fl); burst(fl.f[0], fl.f[1], c01(fl.petal), 10, 90, { s: 4, g: 80 }); pop(); tink(SCALE[(fl.i % 5) + 5], 0.05, 0.03); return; }
    if (id >= 100 && id < 160) { var ti = tileByID(id); if (ti >= 0) { selectTile(ti); return; } }
    if (id === 30) { doorGlow = 1; for (var i = 0; i < 24; i++) sparkle(438 + (Math.random() - 0.5) * 40, 380 + (Math.random() - 0.5) * 40, 3 + Math.random() * 4, [1, 0.92, 0.6], 1.2, { vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 80, shape: i % 2 ? 1 : 0, env: 'fade', drag: 0.5 }); [0, 4, 7, 9].forEach(function (k, j) { bell(SCALE[k], j * 0.08, 0.04); }); return; }
    if (id === 40 || id === 41 || id === 42) { castleGlow = 0.6; addRipple(x, y, [0.75, 0.7, 1], 0.8); bell(SCALE[(Math.random() * 5) | 0] / 2, 0, 0.05); burst(x, y, [0.8, 0.75, 1], 8, 70, { s: 4 }); return; }
    if (id === 60 || id === 0) { skyGlow = 0.4; shootingStar(x, y); return; }
    gardenGlow = 0.3; addRipple(x, y, [0.6, 1, 0.5], 0.6); shards(x, y, '#6ab848', 5, 90); pop();
  }
  function trail(x, y) { if (Math.random() < 0.6) sparkle(x, y, 3 + Math.random() * 3, c01(brush >= 0 && tiles[brush] ? tiles[brush].paint : RAINBOW_PAINTS[(Math.random() * 12) | 0]), 0.6, { vy: -15, shape: 1, env: 'fade' }); }
  function shootingStar(x, y) {
    var vx = (Math.random() < 0.5 ? -1 : 1) * (160 + Math.random() * 80), vy = 60 + Math.random() * 40;
    var s = sparkle(x, y, 9, [1, 0.97, 0.85], 1.4, { vx: vx, vy: vy, shape: 1, env: 'fade' });
    s.trail = true;
    [7, 9, 8].forEach(function (k, i) { tink(SCALE[k], i * 0.06, 0.03); });
  }

  function onDown(e) {
    e.preventDefault(); initAudio();
    if (!ready) return;
    var p = toDesign(e.clientX, e.clientY);
    downs[e.pointerId] = { lastWin: -1, lastSeg: -1, mode: '' };
    tapAt(p[0], p[1], true, e.pointerId);
  }
  function onMove(e) {
    if (!downs[e.pointerId] || !ready) return;
    e.preventDefault();
    var p = toDesign(e.clientX, e.clientY);
    tapAt(p[0], p[1], false, e.pointerId);
  }
  function onUp(e) { delete downs[e.pointerId]; initAudio(); }
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', initAudio, { passive: true });
  // iOS でタブを離れたあとなどに WebGL が失われたら作り直す
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ready = false; }, false);
  cv.addEventListener('webglcontextrestored', function () {
    if (!GLR.init(cv)) return;
    var img = ictx.getImageData(0, 0, W, H);
    GLR.uploadStatic(glassC, img, haloC); GLR.uploadAtlas(atlasC); ready = true;
  }, false);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} } });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- 1フレーム ---------- */
  var winU = new Float32Array(13 * 4), winC = new Float32Array(13 * 3), ripU = new Float32Array(32), ripC = new Float32Array(24);
  var glintT = 0, starT = 0, fwT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!ready) return;
    now = (ts - T0) / 1000;
    var dt = Math.min(0.05, Math.max(0.001, now - last)); last = now;

    updateLight(dt);
    // パーティ
    if (partyOn) {
      partyT += dt; party = Math.min(1, party + dt * 2) * (partyT > 8.5 ? Math.max(0, 1 - (partyT - 8.5) / 1.5) : 1);
      fwT -= dt;
      if (fwT <= 0 && partyT < 8.2) {
        fwT = 0.3 + Math.random() * 0.25;
        var fx = 150 + Math.random() * 580, fy = 80 + Math.random() * 190, fc = c01(RAINBOW_PAINTS[(Math.random() * 12) | 0]);
        for (var q = 0; q < 26; q++) { var fa = q / 26 * 6.283, fv = 90 + Math.random() * 50; sparkle(fx, fy, 4 + Math.random() * 3, q % 3 ? fc : [1, 1, 1], 1.1 + Math.random() * 0.4, { vx: Math.cos(fa) * fv, vy: Math.sin(fa) * fv, g: 50, drag: 1.1, shape: q % 2 ? 1 : 2, env: 'fade' }); }
        bell(SCALE[(Math.random() * 10) | 0] * 2, 0, 0.02);
        for (var c = 0; c < 3; c++) spawn({ x: 80 + Math.random() * 720, y: -20 + F.y0, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 40, g: 25, drag: 0.3, s: 4 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, c: c01(RAINBOW_PAINTS[(Math.random() * 12) | 0]), a: 1, shape: 4, max: 6, env: 'fade', k: 1, flutter: Math.random() * 6 });
        if (Math.random() < 0.4) hornSparkles(8);
        if (Math.random() < 0.3) uniCheer(0.5);
      }
      if (partyT > 10) endParty();
    }

    // 窓
    wins.forEach(function (o, i) {
      o.flash = Math.max(0, o.flash - dt * 2.2); o.pulse = Math.max(0, o.pulse - dt * 0.6);
      var w = o.w, fl = 0.85 + 0.3 * U.noise(now * 1.7 + i * 3.1, i);
      var base = o.st ? 0.14 : 0.07;
      var c = o.st ? c01(o.st.c) : [1, 0.82, 0.42];
      if (party > 0) { var h = U.hsl2rgb((now * 0.4 + i * 0.08) % 1, 0.9, 0.62); c = U.mix(c, [h[0] / 255, h[1] / 255, h[2] / 255], party * 0.7); }
      winU[i * 4] = w.cx; winU[i * 4 + 1] = w.cy; winU[i * 4 + 2] = (w.big ? 42 : 27) * (1 + o.pulse * 0.8 + party * 0.3);
      winU[i * 4 + 3] = (base * fl + o.flash * 0.45 + o.pulse * 0.15 + party * 0.1);
      winC[i * 3] = c[0]; winC[i * 3 + 1] = c[1]; winC[i * 3 + 2] = c[2];
      var id = w.id * 4;
      idTab[id] = U.clamp(o.flash * 200, 0, 255) | 0;
      idTab[id + 1] = U.clamp((o.st ? 0.2 : 0.12) * fl * 255 + o.pulse * 60 + party * 60, 0, 255) | 0;
      idTab[id + 2] = party > 0 ? U.clamp(party * 12, 0, 255) | 0 : 0;
    });
    // 城・扉・空・庭
    doorGlow = Math.max(0, doorGlow - dt * 0.5); castleGlow = Math.max(0, castleGlow - dt * 1.2); skyGlow = Math.max(0, skyGlow - dt); gardenGlow = Math.max(0, gardenGlow - dt);
    idTab[30 * 4 + 1] = U.clamp(doorGlow * 220 + party * 120, 0, 255) | 0; idTab[30 * 4] = U.clamp(doorGlow * 80, 0, 255) | 0;
    [40, 41, 42].forEach(function (id) { idTab[id * 4 + 1] = U.clamp(castleGlow * 60 + party * 18, 0, 255) | 0; idTab[id * 4 + 2] = party > 0 ? U.clamp(party * 10, 0, 255) | 0 : 0; });
    idTab[60 * 4 + 1] = U.clamp(skyGlow * 50 + party * 12, 0, 255) | 0;
    [70, 71, 72].forEach(function (id) { idTab[id * 4 + 1] = U.clamp(gardenGlow * 50 + party * 10, 0, 255) | 0; });
    // 虹
    Scene.rainbowSegs.forEach(function (s, i) {
      var v = segFx[s.id] || 0; v = Math.max(0, v - dt * 1.4); segFx[s.id] = v;
      var wave = 0;
      if (party > 0) wave = party * Math.pow(Math.max(0, Math.sin(now * 5 - i * 0.45)), 3) * 0.55;
      if (brush < 0) wave = Math.max(wave, 0.05 + 0.05 * Math.sin(now * 2 - i * 0.3));
      idTab[s.id * 4 + 1] = U.clamp((v * 0.9 + wave) * 255, 0, 255) | 0;
      idTab[s.id * 4] = U.clamp(v * 140, 0, 255) | 0;
    });
    // タイル
    tiles.forEach(function (t, i) {
      var v = tileFx[t.id] || 0; v = Math.max(0, v - dt * 1.6); tileFx[t.id] = v;
      var sel = brush === i ? 0.3 + 0.18 * Math.sin(now * 4.2) : 0;
      idTab[t.id * 4 + 1] = U.clamp((sel + v * 0.6 + party * 0.06) * 255, 0, 255) | 0;
      idTab[t.id * 4] = U.clamp(v * 160 + (brush === i ? 30 : 0), 0, 255) | 0;
    });
    if (brush >= 0 && tiles[brush] && Math.random() < dt * 9) {
      var tb = tiles[brush], r = tb.rect, side = Math.random() * 4 | 0, u = Math.random();
      var sx = side === 0 ? U.lerp(r[0], r[2], u) : side === 1 ? r[2] : side === 2 ? U.lerp(r[0], r[2], u) : r[0];
      var sy = side === 0 ? r[1] : side === 1 ? U.lerp(r[1], r[3], u) : side === 2 ? r[3] : U.lerp(r[1], r[3], u);
      sparkle(sx, sy, 4 + Math.random() * 4, [1, 1, 0.9], 0.7, { shape: 1, env: 'tw' });
    }
    if (haloDirty > 0) { haloDirty -= dt; if (haloDirty <= 0) { Raster.makeHalo(glassC, haloC); GLR.uploadHalo(haloC); } }

    // 波紋
    for (var ri = 0; ri < 8; ri++) {
      var rp = ripples[ri];
      if (rp) { rp.age += dt / 1.7; if (rp.age > 1.2) { ripples.splice(ri, 1); ri--; continue; } }
    }
    for (var rj = 0; rj < 8; rj++) {
      var rr = ripples[rj];
      if (rr) { ripU[rj * 4] = rr.x; ripU[rj * 4 + 1] = rr.y; ripU[rj * 4 + 2] = rr.age; ripU[rj * 4 + 3] = rr.s * Math.max(0, 1 - rr.age) * 0.7; ripC[rj * 3] = rr.c[0]; ripC[rj * 3 + 1] = rr.c[1]; ripC[rj * 3 + 2] = rr.c[2]; }
      else { ripU[rj * 4 + 3] = 0; }
    }

    // ユニコーン
    var u = uni;
    spring(u.head, 18, 4, dt); spring(u.tail, 14, 2.5, dt); spring(u.leg, 16, 3, dt); spring(u.jump, 40, 7, dt);
    u.rear = Math.max(0, u.rear - dt * 0.9);
    u.nextBlink -= dt;
    if (u.nextBlink <= 0) { u.blink = 0.16; u.nextBlink = 2 + Math.random() * 4.5; if (Math.random() < 0.2) u.nextBlink = 0.25; }
    u.blink = Math.max(0, u.blink - dt);
    u.nextAct -= dt;
    if (u.nextAct <= 0) {
      u.nextAct = 4 + Math.random() * 7;
      var act = Math.random();
      if (act < 0.35) u.tail.v += 5 * (Math.random() < 0.5 ? -1 : 1);
      else if (act < 0.65) u.head.v += (Math.random() - 0.5) * 3;
      else if (act < 0.85) u.leg.v -= 3.5;
      else { u.jump.v -= 40; hornSparkles(6); }
    }
    var rearA = -Math.sin(Math.min(1, u.rear) * Math.PI) * 0.12;
    uniRoot = mAbout(688, 489, rearA, 1, 1, 0, Math.min(0, u.jump.x * 0.25));
    if (party > 0 && Math.random() < dt * 3) hornSparkles(2);

    // 花
    flowers.forEach(function (f) {
      var gust = (U.noise(f.f[0] * 0.006 - now * 0.35, now * 0.05) - 0.5) * 0.16;
      var o = { x: f.rot, v: f.rv }; o.v += (-12 * o.x - 2.2 * o.v) * dt; o.x += o.v * dt; f.rot = o.x; f.rv = o.v;
      var s2 = { x: f.sc, v: f.sv }; s2.v += (-60 * s2.x - 5 * s2.v) * dt; s2.x += s2.v * dt; f.sc = s2.x; f.sv = s2.v;
      f.ang = f.rot + gust + Math.sin(now * (0.9 + f.i * 0.031) + f.ph) * 0.045 + (party > 0 ? Math.sin(now * 6 + f.i) * 0.12 * party : 0);
    });
    updateButterflies(dt);

    // 環境のきらめき
    glintT -= dt;
    while (glintT <= 0) {
      glintT += 0.12 + Math.random() * 0.18 - party * 0.08;
      var gx, gy, pick = Math.random();
      if (pick < 0.42) { var sg = Scene.rainbowSegs[(Math.random() * Scene.rainbowSegs.length) | 0], ga = U.lerp(sg.a0, sg.a1, Math.random()), gr = U.lerp(sg.rI + 3, sg.rO - 3, Math.random()); gx = Scene.C[0] + Math.cos(ga) * gr; gy = Scene.C[1] + Math.sin(ga) * gr; if (gy > 430) continue; }
      else if (pick < 0.68) { var wo = wins[(Math.random() * NW) | 0].w; gx = U.lerp(wo.x0, wo.x1, Math.random()); gy = U.lerp(wo.y0 + 4, wo.y1, Math.random()); }
      else if (pick < 0.82) { gx = 90 + Math.random() * 700; gy = 30 + Math.random() * 480; }
      else { var tt = tiles[(Math.random() * tiles.length) | 0]; gx = U.lerp(tt.rect[0], tt.rect[2], Math.random()); gy = U.lerp(tt.rect[1], tt.rect[3], Math.random()); }
      sparkle(gx, gy, 3 + Math.random() * 5, [1, 0.98, 0.9], 0.5 + Math.random() * 0.9, { shape: 1, env: 'tw', k: 0.9 });
    }
    starT -= dt;
    if (starT <= 0) { starT = 14 + Math.random() * 14; if (!partyOn) { var s = sparkle(200 + Math.random() * 480, 110 + Math.random() * 60, 8, [1, 0.97, 0.85], 1.5, { vx: (Math.random() < 0.5 ? -1 : 1) * 190, vy: 70, shape: 1, env: 'fade' }); s.trail = true; } }

    // ヒント
    if (!partyOn && now - lastAct > 9 && !hint.on && now > 4) {
      var todo = wins.filter(function (o) { return !o.st; });
      if (!todo.length) todo = wins.filter(function (o) { return !o.fresh; });
      if (todo.length) { var tw = todo[(Math.random() * todo.length) | 0].w; hint.on = true; hint.tgt = [tw.cx, tw.cy + 4]; hint.t = 0; }
    }
    hint.a += ((hint.on ? 1 : 0) - hint.a) * Math.min(1, dt * 4);
    if (hint.on) { hint.t += dt; if (hint.t > 7) { hint.on = false; lastAct = now - 3; } }

    // スプライト組み立て
    sprN = 0; topN = 0;
    var list = [];
    flowers.forEach(function (f) { list.push({ y: f.pivot[1], f: f }); });
    list.push({ y: 489, uni: true });
    list.sort(function (a, b) { return a.y - b.y; });
    list.forEach(function (it) {
      if (it.uni) {
        var fl = party * 0.12;
        ['farHind', 'farFront', 'tail', 'body', 'nearHind', 'raised', 'mane', 'head'].forEach(function (n) { pushSpr(SPR['u_' + n], uniMat(n), 1, fl, fl * 0.8, fl); });
        if (u.blink > 0) pushSpr(SPR.u_blink, uniMat('head'), 1);
      } else {
        var f = it.f, sc = 1 + f.sc * 0.08;
        pushSpr(SPR['f' + f.i], mAbout(f.pivot[0], f.pivot[1], f.ang, sc, sc), 1, 0, 0, 0);
      }
    });
    butterflies.forEach(function (b) {
      if (b.hidden) return;
      var flap = 0.18 + 0.82 * Math.abs(Math.cos(b.ph)), bi = b.i;
      var base = mMul([1, 0, 0, 1, b.x, b.y], mAbout(0, 0, b.tilt, 1, 1));
      pushSpr(SPR['bl' + bi], mMul(base, [flap, 0, 0, 1, 0, 0]), 1);
      pushSpr(SPR['br' + bi], mMul(base, [flap, 0, 0, 1, 0, 0]), 1);
      pushSpr(SPR['bb' + bi], base, 1);
    });
    var preTop = sprN;
    if (hint.a > 0.02 && hint.tgt) {
      var press = Math.max(0, Math.sin(hint.t * 4.5)), hp = SPR.handPivot;
      var hm = mMul([1, 0, 0, 1, hint.tgt[0] - hp[0], hint.tgt[1] - hp[1] + 5 + press * 9], mAbout(hp[0], hp[1], -0.35, 1.15, 1.15));
      pushSpr(SPR.hand, hm, hint.a);
      if (press > 0.985 && !hint.pressed) { hint.pressed = true; addRipple(hint.tgt[0], hint.tgt[1] - 4, [1, 0.95, 0.7], 0.35); for (var hq = 0; hq < 5; hq++) sparkle(hint.tgt[0], hint.tgt[1] - 4, 5, [1, 1, 0.85], 0.5, { vx: Math.cos(hq * 1.26) * 50, vy: Math.sin(hq * 1.26) * 50, shape: 1, env: 'fade' }); }
      if (press < 0.5) hint.pressed = false;
    }
    topN = sprN - preTop;

    // 粒子の更新と頂点
    partN = 0;
    var pd = partData;
    function emitP(x, y, s, rot, cr, cg, cb, ca, shape) {
      if (partN + 6 > pd.length / 11) return;
      var cs = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
      for (var i = 0; i < 6; i++) {
        var o = partN * 11;
        pd[o] = x; pd[o + 1] = y; pd[o + 2] = cs[i * 2]; pd[o + 3] = cs[i * 2 + 1]; pd[o + 4] = s; pd[o + 5] = rot;
        pd[o + 6] = cr; pd[o + 7] = cg; pd[o + 8] = cb; pd[o + 9] = ca; pd[o + 10] = shape; partN++;
      }
    }
    // ほこり
    motes.forEach(function (m) {
      m.ph += dt * m.sp;
      m.x += (U.noise(m.ph * 0.3, m.y * 0.01) - 0.5) * 18 * dt + 3 * dt; m.y += (U.noise(m.x * 0.01, m.ph * 0.3) - 0.5) * 18 * dt - 2 * dt;
      if (m.x > 810) m.x = 70; if (m.y < 20) m.y = 520; if (m.x < 70) m.x = 810; if (m.y > 525) m.y = 25;
      var dxs = m.x - L.sunX, dys = m.y - L.sunY, light = Math.exp(-(dxs * dxs + dys * dys) / (2 * 260 * 260));
      var bx = (m.x * Math.cos(beam.ang) + m.y * Math.sin(beam.ang)) - beam.pos, bl = Math.exp(-bx * bx / (beam.w * beam.w)) * beam.s * 3;
      var a = (0.12 + light * 0.35 * L.shaftS + bl) * (0.6 + 0.4 * Math.sin(m.ph * 3));
      emitP(m.x, m.y, m.s * 2.2, 0, a, a * 0.95, a * 0.8, 0, 0);
    });
    // 選んでいる色タイルのまわりを光の粒がまわる
    if (brush >= 0 && tiles[brush]) {
      var tr = tiles[brush].rect, ins = 4.5, ax0 = tr[0] + ins, ay0 = tr[1] + ins, ax1 = tr[2] - ins, ay1 = tr[3] - ins;
      var pw = ax1 - ax0, ph = ay1 - ay0, per = 2 * (pw + ph), nq = Math.max(10, Math.round(per / 14));
      for (var qi = 0; qi < nq; qi++) {
        var dd = ((qi / nq + now * 0.08) % 1) * per, qx, qy;
        if (dd < pw) { qx = ax0 + dd; qy = ay0; } else if (dd < pw + ph) { qx = ax1; qy = ay0 + dd - pw; } else if (dd < 2 * pw + ph) { qx = ax1 - (dd - pw - ph); qy = ay1; } else { qx = ax0; qy = ay1 - (dd - 2 * pw - ph); }
        var qa = 0.55 + 0.45 * Math.sin(now * 6 + qi * 0.9);
        emitP(qx, qy, 6, 0, qa * 1.2, qa * 1.1, qa * 0.8, 0, 0);
      }
    }
    for (var pi = parts.length - 1; pi >= 0; pi--) {
      var p = parts[pi];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(pi, 1); continue; }
      p.vy += (p.g || 0) * dt;
      if (p.drag) { p.vx *= 1 - Math.min(1, p.drag * dt); p.vy *= 1 - Math.min(1, p.drag * dt); }
      if (p.flutter !== undefined) { p.flutter += dt * 3; p.vx += Math.sin(p.flutter) * 60 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      var tl = 1 - p.life / p.max, env = p.env === 'tw' ? Math.sin(Math.PI * tl) : Math.min(1, p.life / p.max * 1.8) * Math.min(1, tl * 12 + 0.2);
      if (p.trail && Math.random() < 0.8) sparkle(p.x, p.y, p.s * 0.45, p.c, 0.5, { shape: 0, env: 'fade' });
      var k = p.k || 1, sz = p.s * (p.env === 'tw' ? 0.4 + 0.6 * env : 1);
      if (p.a > 0.5) emitP(p.x, p.y, sz, p.rot, p.c[0], p.c[1], p.c[2], env, p.shape);
      else emitP(p.x, p.y, sz * 1.7, p.rot, p.c[0] * env * k, p.c[1] * env * k, p.c[2] * env * k, 0, p.shape);
    }

    // 描画
    var ip = Scene.INNER;
    var sx0 = Math.round((ip.x0 - F.x0) * K), sx1 = Math.round((ip.x1 - F.x0) * K), sy1 = Math.round((ip.y1 - F.y0) * K);
    GLR.render({
      time: now, view: VIEW,
      sun: [L.sunX, L.sunY, L.sunI, 175 + party * 40], tint: L.tint, beam: [beam.pos, beam.ang, beam.s, beam.w],
      shaft: [L.shaftPh, L.shaftS, 7, L.haze], win: winU, winC: winC, rip: ripU, ripC: ripC, sheen: [sheen.x, sheen.w, sheen.s, 0],
      sprData: sprData, sprN: sprN, topN: topN, scissor: [sx0, H - sy1, sx1 - sx0, sy1],
      partData: partData, partN: partN
    });
  }

  /* ---------- 起動 ---------- */
  function start() {
    layout();
    if (!GLR.init(cv)) { document.body.style.background = '#1b1030'; return; }
    streaks = Raster.makeStreaks();
    buildStatic();
    buildAtlas();
    initUni(); initButterflies(); initMotes();
    ready = true;
    last = (performance.now() - T0) / 1000;
    cv.style.opacity = 1;
    window.__g13 = {
      paint: function (i, ti, p) { if (ti !== undefined) brush = ti; paintWindow(i); if (p !== undefined) { wins[i].st.p = p; paintWindowRaster(i); } },
      celebrate: celebrate, wins: wins, tiles: function () { return tiles; }, select: selectTile, tapAt: function (x, y) { downs.t = { lastWin: -1, lastSeg: -1 }; tapAt(x, y, true, 't'); },
      state: function () { return { now: now, party: party, brush: brush, parts: parts.length, painted: wins.map(function (o) { return o.st ? o.st.p : -1; }).join(','), AW: AW, AH: AH }; },
      region: function (x, y) { return regionAt(x, y); }
    };
  }
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      if (!ready) return;
      var cw = window.innerWidth, ch = window.innerHeight;
      if (Math.abs(cw * dpr - W) < 2 && Math.abs(ch * dpr - H) < 2) return;
      ready = false; layout(); buildStatic(); buildAtlas(); ready = true;
    }, 350);
  });
  requestAnimationFrame(frame);
  setTimeout(start, 30);
})();
