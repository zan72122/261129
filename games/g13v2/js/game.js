/* ===== game.js : ステンドグラスのぬりえ・光の連続シミュレーション・住人・音・描画ループ =====
   あそび：
   - 下のパレットで「色」と「模様」を選び、ガラスの片をタップ（なぞる）すると、その片に色と模様が入る（ずっと残る）
   - はじめは世界の色が淡い。お城（9つの窓＝区画）を塗るほど世界の色が戻り、塗った色の光が庭と手前に差す
   - お城を塗りきるとお祝い。あわあわボタンで最初からやり直せる */
'use strict';
(function () {
  var cv = document.getElementById('gl');
  var W = 0, H = 0, dpr = 1, F, K, VIEW;
  var built, glassC, infoC, leadC, haloC, gctx, ictx, lctx, infoData, streaks;
  var atlasC, actx, AW = 2048, AH = 0;
  var ready = false;
  var T0 = performance.now(), now = 0, last = 0;

  /* ---------- パレット ---------- */
  var COLORS = ['#ff4a5a', '#ff9a2e', '#ffd83a', '#4cd068', '#3cc4f0', '#4a6cf0', '#a05cf0', '#ff70c0'].map(U.hex);
  var brush = { color: 7, pat: 1 };    // はじめはピンクの水玉（color -1 = にじ＝お話どおりの色）
  var buttons = [];
  var everPicked = false;

  /* ---------- ガラス片の状態 ---------- */
  var pieces = [], sections = [], NP = 0;
  var pTarget, pShow, pFlash, pArea;     // 塗った(0/1)・表示中の塗り度合い・光る瞬間
  var castleIdx = [], castleN = 1;
  var progress = 0, castleFrac = 0, otherFrac = 0;
  var roomCol = [1, 0.9, 0.7], roomI = 0;
  var repaintQ = [];
  var party = 0, partyT = 0, partyOn = false, canCelebrate = true;
  var resetWave = null;
  var lastAct = -10;
  var ripples = [];
  var sheen = { x: -2000, v: 0, w: 60, s: 0, next: 4 };
  var beam = { pos: -900, ang: 0.95, s: 0, w: 70, next: 2 };
  var stats = { paints: 0, taps: 0 };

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
  function xf() { return { k: K, ox: F.x0, oy: F.y0 }; }

  /* ---------- 静止ガラスを焼く ---------- */
  function buildStatic() {
    var oldPaint = pieces.map(function (o) { return o.paint; });
    built = Scene.build(F);
    pieces = built.pieces; sections = built.sections; NP = pieces.length;
    if (oldPaint.length === NP) pieces.forEach(function (o, i) { o.paint = oldPaint[i]; });
    if (!pTarget || pTarget.length !== NP) { pTarget = new Float32Array(NP); pShow = new Float32Array(NP); pFlash = new Float32Array(NP); }
    castleIdx = []; pieces.forEach(function (o) { if (o.cls === 1) castleIdx.push(o.idx); });
    castleN = castleIdx.length;
    linkTiny();
    glassC = canvas(W, H); infoC = canvas(W, H, true); leadC = canvas(W, H, true);
    gctx = glassC.ctx; ictx = infoC.ctx; lctx = leadC.ctx;
    ictx.fillStyle = '#000'; ictx.fillRect(0, 0, W, H);
    lctx.fillStyle = '#000'; lctx.fillRect(0, 0, W, H);
    Raster.paint(gctx, ictx, built.ops, xf(), streaks, null, lctx);
    haloC = Raster.makeHalo(glassC, haloC);
    var img = mergeLead(0, 0, W, H);
    infoData = img.data;
    // 画面に見えている面積（塗りの進みぐあいは面積で数える）
    pArea = new Float32Array(NP);
    // ユニコーンの体でかくれている所は数えない（さわれないので）
    var ux0 = Math.max(0, Math.floor((555 - F.x0) * K)), ux1 = Math.min(W, Math.ceil((740 - F.x0) * K)), uy0 = Math.max(0, Math.floor((310 - F.y0) * K)), uy1 = Math.min(H, Math.ceil((495 - F.y0) * K));
    for (var q = 0; q < infoData.length; q += 4) if (infoData[q] < 128) {
      var ix = infoData[q + 1] * 256 + infoData[q + 2]; if (ix >= NP) continue;
      var pxl = (q >> 2) % W, pyl = ((q >> 2) / W) | 0;
      if (pxl >= ux0 && pxl < ux1 && pyl >= uy0 && pyl < uy1 && hitUnicorn(F.x0 + pxl / K, F.y0 + pyl / K)) continue;
      pArea[ix]++;
    }
    GLR.uploadStatic(glassC, img, haloC);
    GLR.setPieces(NP);
    layoutPalette();
    updateSections();
  }
  /* 小さすぎる片（胸壁の凸など）は、となりの大きい片といっしょに塗れるようにする */
  function linkTiny() {
    pieces.forEach(function (o) { o.links = null; });
    castleIdx.forEach(function (i) {
      var o = pieces[i], a = (o.bb[2] - o.bb[0]) * (o.bb[3] - o.bb[1]);
      if (a > 70) return;
      var cx = (o.bb[0] + o.bb[2]) / 2, cy = (o.bb[1] + o.bb[3]) / 2, best = -1, bd = 1e9;
      castleIdx.forEach(function (j) {
        var q = pieces[j]; if (q.sec !== o.sec || j === i) return;
        var qa = (q.bb[2] - q.bb[0]) * (q.bb[3] - q.bb[1]); if (qa <= 70) return;
        var d = Math.hypot((q.bb[0] + q.bb[2]) / 2 - cx, (q.bb[1] + q.bb[3]) / 2 - cy);
        if (d < bd) { bd = d; best = j; }
      });
      if (best >= 0) { var b = pieces[best]; (b.links || (b.links = [])).push(i); }
    });
  }
  function devRect(bb, pad) {
    var x0 = Math.max(0, Math.floor((bb[0] - pad - F.x0) * K)), y0 = Math.max(0, Math.floor((bb[1] - pad - F.y0) * K));
    var x1 = Math.min(W, Math.ceil((bb[2] + pad - F.x0) * K)), y1 = Math.min(H, Math.ceil((bb[3] + pad - F.y0) * K));
    return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  }
  function mergeLead(x, y, w, h) {
    var img = ictx.getImageData(x, y, w, h), d = img.data, ld = lctx.getImageData(x, y, w, h).data;
    for (var i = 0; i < d.length; i += 4) { d[i] = ld[i]; d[i + 3] = 255; }
    ictx.putImageData(img, x, y);
    return img;
  }
  var haloDirty = 0;
  function repaintPiece(o) {
    Raster.repaint(gctx, built.ops, o.oi, xf(), streaks);
    var r = devRect(o.bb, 5);
    GLR.subUpload('glass', r[0], r[1], gctx.getImageData(r[0], r[1], r[2], r[3]));
    haloDirty = 0.3;
  }
  function pieceAt(x, y) {
    var px = Math.round((x - F.x0) * K), py = Math.round((y - F.y0) * K);
    if (px < 0 || py < 0 || px >= W || py >= H) return 0;
    // 片の境目は色がまざって別の番号に見えることがあるので、その片の枠の中にあるか確かめる
    function ok(q, ix) { var pc = pieces[ix]; return ix > 0 && pc && x >= pc.bb[0] - 3 && x <= pc.bb[2] + 3 && y >= pc.bb[1] - 3 && y <= pc.bb[3] + 3 && infoData[q] < 60; }
    var o = (py * W + px) * 4, i0 = infoData[o + 1] * 256 + infoData[o + 2];
    if (ok(o, i0)) return i0;
    var rr = Math.ceil(5 * K);
    for (var r2 = 1; r2 <= rr; r2++) for (var a2 = 0; a2 < 12; a2++) {
      var qx = px + Math.round(Math.cos(a2 * 0.5236) * r2), qy = py + Math.round(Math.sin(a2 * 0.5236) * r2);
      if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
      var q = (qy * W + qx) * 4, iq = infoData[q + 1] * 256 + infoData[q + 2];
      if (ok(q, iq)) return iq;
    }
    return 0;
  }

  /* ---------- スプライト・アトラス ---------- */
  var SPR = {};
  var flowers = [], butterflies = [], birds = [], uni = null, uniParts;
  function opsBB(ops) {
    var b = [1e9, 1e9, -1e9, -1e9];
    ops.forEach(function (o) { if (o.t === 'p') { var bb = o.bb; b[0] = Math.min(b[0], bb[0]); b[1] = Math.min(b[1], bb[1]); b[2] = Math.max(b[2], bb[2]); b[3] = Math.max(b[3], bb[3]); } });
    return [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3];
  }
  function buildAtlas() {
    var defs = [];
    flowers = Sprites.FLOWERS.map(function (f, i) {
      var old = flowers[i] && flowers[i].f ? flowers[i] : null;
      var d = Sprites.flowerOps(f, old ? old.petal : f[3], 1000 + i);
      defs.push({ name: 'f' + i, ops: d.ops, bb: d.bb });
      return old ? Object.assign(old, { pivot: d.pivot }) : { f: f, i: i, pivot: d.pivot, petal: f[3], pi: Sprites.PETALS.indexOf(f[3]), rot: 0, rv: 0, sc: 0, sv: 0, ph: Math.random() * 6 };
    });
    var bcol = [['#7cc0fa', '#f4a4c8', 1.0], ['#f6bcd8', '#e2b6f2', 0.78], ['#ffd76a', '#ff9ec4', 0.72]];
    bcol.forEach(function (c, i) {
      var l = Sprites.butterflyOps(-1, c[0], c[1], c[2], 2000 + i * 3), r = Sprites.butterflyOps(1, c[0], c[1], c[2], 2001 + i * 3), b = Sprites.butterflyBody(c[2], 2002 + i * 3);
      defs.push({ name: 'bl' + i, ops: l.ops, bb: l.bb }, { name: 'br' + i, ops: r.ops, bb: r.bb }, { name: 'bb' + i, ops: b.ops, bb: b.bb });
    });
    var bb = Sprites.birdBody(3001), bw = Sprites.birdWing(3002);
    defs.push({ name: 'bird', ops: bb.ops, bb: bb.bb }, { name: 'wing', ops: bw.ops, bb: bw.bb });
    uniParts = Sprites.unicorn();
    for (var n in uniParts) defs.push({ name: 'u_' + n, ops: uniParts[n].ops, bb: opsBB(uniParts[n].ops) });
    var hd = Sprites.handOps(); defs.push({ name: 'hand', ops: hd.ops, bb: hd.bb }); SPR.handPivot = hd.pivot;
    buttons.forEach(function (b, i) { var d = buttonDef(b, i); d.name = 'btn' + i; defs.push(d); });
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
  function buttonDef(b, i) {
    var w = b.x1 - b.x0, h = b.y1 - b.y0, col = null;
    if (b.kind === 'color') col = COLORS[b.val];
    if (b.kind === 'pattern') col = brush.color >= 0 ? COLORS[brush.color] : null;
    var d = Sprites.buttonOps(b.kind, w, h, col, b.val, 4000 + i);
    return { ops: d.ops, bb: d.bb };
  }
  function drawDef(d) {
    var c = d.cell;
    actx.clearRect(c[0] - 1, c[1] - 1, c[2] + 2, c[3] + 2);
    var ox = d.bb[0] - (c[0] + 1) / K, oy = d.bb[1] - (c[1] + 1) / K;
    Raster.paint(actx, null, d.ops, { k: K, ox: ox, oy: oy }, streaks, U.polyD(U.rect(d.bb[0], d.bb[1], d.bb[2], d.bb[3])));
    d.uv = [(c[0] + 1) / AW, (c[1] + 1) / AH, (c[0] + 1 + (d.bb[2] - d.bb[0]) * K) / AW, (c[1] + 1 + (d.bb[3] - d.bb[1]) * K) / AH];
  }
  function redrawSprite(name, ops) {
    var d = SPR[name]; if (!d) return;
    d.ops = ops; drawDef(d);
    var c = d.cell;
    GLR.subUpload('atlas', c[0] - 1, c[1] - 1, actx.getImageData(c[0] - 1, c[1] - 1, c[2] + 2, c[3] + 2));
  }
  function recolorFlower(fl) {
    fl.pi = (fl.pi + 1 + ((Math.random() * 3) | 0)) % Sprites.PETALS.length;
    fl.petal = brush.color >= 0 ? COLORS[brush.color].slice() : Sprites.PETALS[fl.pi];
    redrawSprite('f' + fl.i, Sprites.flowerOps(fl.f, fl.petal, 1000 + fl.i).ops);
  }

  /* ---------- パレットの配置（画面下の帯） ---------- */
  function layoutPalette() {
    var x0 = F.x0 + 8, x1 = F.x1 - 8, y0 = 537, y1 = F.y1 - 7.5;
    var n = 15, gap = 10, sp = 3;
    var bw = (x1 - x0 - 2 * (gap - sp) - (n - 1) * sp) / n, x = x0;
    var old = buttons; buttons = [];
    function add(kind, val) { buttons.push({ kind: kind, val: val, x0: x, x1: x + bw, y0: y0, y1: y1, cx: x + bw / 2, cy: (y0 + y1) / 2, lift: 0, sel: 0, pop: 0 }); x += bw + sp; }
    add('bubble', 0); x += gap - sp;
    add('rainbow', -1); for (var i = 0; i < 8; i++) add('color', i); x += gap - sp;
    for (var p = 0; p < 5; p++) add('pattern', p);
    if (old.length === buttons.length) buttons.forEach(function (b, i) { b.lift = old[i].lift; b.sel = old[i].sel; });
  }
  function buttonAt(x, y) {
    for (var i = 0; i < buttons.length; i++) { var b = buttons[i]; if (x >= b.x0 - 2 && x <= b.x1 + 2 && y >= b.y0 - 6 && y <= b.y1 + 4) return b; }
    var best = null, bd = 1e9;
    buttons.forEach(function (b) { var d = Math.abs(b.cx - x); if (d < bd) { bd = d; best = b; } });
    return y > 532 ? best : null;
  }
  function pressButton(b) {
    b.pop = 1;
    var i = buttons.indexOf(b);
    if (b.kind === 'bubble') { startReset(b); return; }
    everPicked = true;
    if (b.kind === 'rainbow' || b.kind === 'color') {
      brush.color = b.kind === 'rainbow' ? -1 : b.val;
      var c = brush.color >= 0 ? c01(COLORS[brush.color]) : [1, 1, 1];
      burst(b.cx, b.y0 + 6, c, 14, 110, { s: 5, g: 40 });
      tink(SCALE[(i + 1) % 10] * 2, 0, 0.05); bell(SCALE[(i + 1) % 10], 0.03, 0.035);
      // 模様ボタンを今の色で描き直す
      buttons.forEach(function (q, k) { if (q.kind === 'pattern') redrawSprite('btn' + k, buttonDef(q, k).ops); });
    } else if (b.kind === 'pattern') {
      brush.pat = b.val;
      burst(b.cx, b.y0 + 6, brush.color >= 0 ? c01(COLORS[brush.color]) : [1, 0.95, 0.8], 12, 100, { s: 5, g: 40, shape: [0, 0, 2, 3, 1][b.val] });
      tink(SCALE[5 + b.val] * 2, 0, 0.05);
    }
  }

  /* ---------- 行列とスプライトの頂点 ---------- */
  function mMul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function mAbout(px, py, a, sx, sy, tx, ty) {
    var c = Math.cos(a), s = Math.sin(a); sx = sx === undefined ? 1 : sx; sy = sy === undefined ? 1 : sy;
    var A = c * sx, B = s * sx, C = -s * sy, D = c * sy;
    return [A, B, C, D, px - (A * px + C * py) + (tx || 0), py - (B * px + D * py) + (ty || 0)];
  }
  var I3 = [1, 0, 0, 1, 0, 0];
  var sprData = new Float32Array(8 * 6 * 200), sprN = 0;
  function pushSpr(d, m, alpha, fr, fg, fb) {
    if (!d || !d.uv || sprN + 6 > sprData.length / 8) return;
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
  var parts = [], partData = new Float32Array(11 * 6 * 1500), partN = 0;
  function spawn(o) { if (parts.length < 1400) { o.life = o.max; parts.push(o); } return o; }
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
  var RAINBOW = ['#ff4d6d', '#ff9f1c', '#ffd60a', '#5ad66f', '#3ec9e8', '#4f7bff', '#9d5cf0', '#ff70c8'].map(c01);
  var motes = [];
  function initMotes() {
    motes = [];
    for (var i = 0; i < 60; i++) motes.push({ x: 80 + Math.random() * 720, y: 40 + Math.random() * 470, s: 0.9 + Math.random() * 1.8, ph: Math.random() * 100, sp: 0.4 + Math.random() * 0.8 });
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
    if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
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
  function pop(t, f) {
    if (!ac) return; var T = ac.currentTime + (t || 0), o = ac.createOscillator(), g = ac.createGain(), f0 = f || 380;
    o.type = 'sine'; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f0 * 2.4, T + 0.12);
    g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.05, T + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, T + 0.22);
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
  function chirp(t) { if (!ac) return; [0, 0.09, 0.2].forEach(function (d, i) { var T = ac.currentTime + (t || 0) + d, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(2600 + i * 300, T); o.frequency.exponentialRampToValueAtTime(3600, T + 0.06); g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.02, T + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, T + 0.08); o.connect(g); g.connect(master); o.start(T); o.stop(T + 0.1); }); }

  /* ---------- ぬる ---------- */
  function pieceColor(o) {
    if (o.paint && o.paint.c) return o.paint.c;
    var f = o.fill; return f.stops ? f.stops[Math.floor(f.stops.length / 2)][1] : U.mix(f.c0, f.c1, 0.5);
  }
  /* その片を抜ける光の色：にじ（お話どおり）で塗った片は、コンセプトのような金色の逆光 */
  var GOLD = [255, 226, 170];
  function lightColor(o) { return o.paint && o.paint.c ? o.paint.c : GOLD; }
  var lastNoteT = 0;
  function paintPiece(idx, fromDrag) {
    var o = pieces[idx]; if (!o || idx === 0) return false;
    var c = brush.color < 0 ? null : COLORS[brush.color].slice(), p = brush.pat, cur = o.paint;
    var same = pTarget[idx] > 0.5 && cur && (cur.c === c || (cur.c && c && cur.c[0] === c[0] && cur.c[1] === c[1] && cur.c[2] === c[2])) && cur.p === p;
    if (same && fromDrag) return false;
    if (same) p = (p % 4) + 1;          // 同じ色・模様でもう一度 → 模様がかわる
    var group = [idx].concat(o.links || []);
    group.forEach(function (j) {
      var q = pieces[j], was = q.paint;
      q.paint = { c: c, p: p };
      var plainOrig = !c && p === 0, wasPlainOrig = !was || (!was.c && was.p === 0);
      if (!(plainOrig && wasPlainOrig)) repaintPiece(q);
      pTarget[j] = 1; pFlash[j] = 1;
    });
    stats.paints++;
    var cx = (o.bb[0] + o.bb[2]) / 2, cy = (o.bb[1] + o.bb[3]) / 2, col = c ? c01(c) : RAINBOW[(Math.random() * 8) | 0];
    burst(cx, cy, col, fromDrag ? 5 : 14, fromDrag ? 70 : 120, { s: 5, shape: p === 2 ? 2 : p === 3 ? 3 : undefined });
    if (!fromDrag) { shards(cx, cy, c || U.hex('#ffd0f0'), 5, 110); addRipple(cx, cy, col, 0.8); }
    var note = SCALE[U.clamp(Math.round((cx - 80) / 720 * 9), 0, 9)];
    if (now - lastNoteT > 0.06) { bell(note, 0, fromDrag ? 0.035 : 0.065); lastNoteT = now; }
    if (!fromDrag && brush.color >= 0) orbFrom(cx, cy, col);
    if (o.cls === 1 && Math.random() < 0.35) uniCheer(0.35);
    updateSections();
    return true;
  }
  function orbFrom(x1, y1, cc) {
    var b = null; buttons.forEach(function (q) { if (q.kind === 'color' && q.val === brush.color) b = q; });
    if (!b) return;
    for (var i = 0; i < 10; i++) {
      var t = i / 10;
      sparkle(U.lerp(b.cx, x1, t) + Math.sin(t * 3.14) * -30, U.lerp(b.y0, y1, t) - Math.sin(t * 3.14) * 70, 5 + t * 3, cc, 0.25 + t * 0.35, { shape: 0, a: 0, env: 'fade', k: 1.4 });
    }
  }
  function addRipple(x, y, c, s) { ripples.push({ x: x, y: y, age: 0, s: s, c: c }); if (ripples.length > 8) ripples.shift(); }

  /* ---------- 城の区画（窓）ごとの塗れぐあいと、そこを通る光 ---------- */
  var DONE = 0.62;   // 区画（窓）は 6 割ほど塗れば「できた」
  function updateSections() {
    var totA = 0, totP = 0, sum = [0, 0, 0], n = 0, allDone = true;
    sections.forEach(function (sc) {
      var a = 0, pa = 0, ca = 0, s = [0, 0, 0];
      sc.pieces.forEach(function (i) {
        var ar = pArea[i]; a += ar;
        if (pTarget[i] > 0.5) { pa += ar; var o = pieces[i], c = lightColor(o); if (o.paint && o.paint.c) ca += ar; s[0] += c[0] * ar; s[1] += c[1] * ar; s[2] += c[2] * ar; }
      });
      sc.colorShare = pa ? ca / pa : 0;   // 自分で選んだ色で塗った割合（お話どおりの色は、やわらかい金色の光）
      sc.frac = a ? pa / a : 0;
      sc.done = sc.frac >= DONE;
      if (!sc.done) allDone = false;
      if (pa) { sc.col = [s[0] / pa / 255, s[1] / pa / 255, s[2] / pa / 255]; sum[0] += s[0]; sum[1] += s[1]; sum[2] += s[2]; n += pa; }
      totA += a; totP += pa;
    });
    castleFrac = totA ? totP / totA : 0;
    var oa = 0, op = 0; for (var i = 1; i < NP; i++) if (pieces[i].cls !== 1) { oa += pArea[i]; if (pTarget[i] > 0.5) op += pArea[i]; }
    otherFrac = oa ? op / oa : 0;
    var secProg = 0; sections.forEach(function (sc) { secProg += Math.min(1, sc.frac / DONE); });
    progress = U.clamp(secProg / sections.length * 0.85 + otherFrac * 0.35, 0, 1);
    if (n) { var m = [sum[0] / n / 255, sum[1] / n / 255, sum[2] / n / 255], mx = Math.max(m[0], m[1], m[2], 0.01); roomCol = [m[0] / mx, m[1] / mx, m[2] / mx]; }
    if (allDone && canCelebrate && !partyOn) { canCelebrate = false; setTimeout(celebrate, 600); }
    if (!allDone && !partyOn && castleFrac < 0.3) canCelebrate = true;
  }
  function vividLight(c) { var mx = Math.max(c[0], c[1], c[2], 0.01); return [Math.pow(c[0] / mx, 1.3), Math.pow(c[1] / mx, 1.3), Math.pow(c[2] / mx, 1.3)]; }

  /* ---------- お祝い ---------- */
  function celebrate() {
    if (partyOn) return;
    partyOn = true; partyT = 0;
    [0, 2, 4, 5, 7, 9].forEach(function (k, i) { bell(SCALE[k], i * 0.13, 0.07); });
    [0, 4, 7].forEach(function (k) { bell(SCALE[k] / 2, 0.85, 0.05); bell(SCALE[k], 0.85, 0.04); });
    uniCheer(1.4); uni.rear = 1;
    butterflies.forEach(function (b) { b.mode = 'dance'; b.landed = false; });
    birds.forEach(function (b) { b.mode = 'circle'; b.t = 0; });
    flowers.forEach(function (f) { f.sv += 3 + Math.random() * 2; });
    hint.on = false;
  }
  function endParty() {
    partyOn = false; party = 0;
    butterflies.forEach(function (b) { b.mode = 'fly'; });
    birds.forEach(function (b) { b.mode = 'fly'; b.tgt = pickPerch(b); });
    [9, 7, 5, 4, 2, 0].forEach(function (k, i) { tink(SCALE[k], i * 0.09, 0.03); });
  }

  /* ---------- あわあわ（ぜんぶ最初から） ---------- */
  function startReset(b) {
    resetWave = { x: b.cx, y: b.y0, r: 0 };
    for (var i = 0; i < 70; i++) spawn({ x: F.x0 + Math.random() * (F.x1 - F.x0), y: 520 + Math.random() * 60, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 120, g: -10, drag: 0.2, s: 5 + Math.random() * 10, rot: 0, vr: 0, c: [0.85, 0.95, 1], a: 0, shape: 5, max: 2.5 + Math.random() * 2, env: 'fade', k: 1 });
    [9, 7, 5, 4, 2, 0].forEach(function (k, i) { tink(SCALE[k], i * 0.08, 0.04); });
    for (var j = 0; j < 8; j++) pop(0.1 + j * 0.12, 300 + Math.random() * 300);
    if (partyOn) endParty();
  }
  function updateReset(dt) {
    if (!resetWave) return;
    resetWave.r += 560 * dt;
    var r = resetWave.r, changed = false;
    for (var i = 1; i < NP; i++) {
      if (pTarget[i] < 0.5 && !pieces[i].paint) continue;
      var o = pieces[i], cx = (o.bb[0] + o.bb[2]) / 2, cy = (o.bb[1] + o.bb[3]) / 2;
      if (Math.hypot(cx - resetWave.x, cy - resetWave.y) < r) {
        pTarget[i] = 0;
        var pt = o.paint; o.paint = null;
        if (pt && (pt.c || pt.p)) repaintQ.push(i);
        if (Math.random() < 0.08) spawn({ x: cx, y: cy, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 40, g: -5, drag: 0.3, s: 4 + Math.random() * 6, rot: 0, vr: 0, c: [0.85, 0.95, 1], a: 0, shape: 5, max: 1.5, env: 'fade', k: 1 });
        changed = true;
      }
    }
    if (changed) updateSections();
    if (r > 1300) { resetWave = null; canCelebrate = true; updateSections(); }
  }

  /* ---------- ユニコーン ---------- */
  function spring(o, k, d, dt) { o.v += (-k * o.x - d * o.v) * dt; o.x += o.v * dt; }
  function initUni() {
    uni = { head: { x: 0, v: 0 }, tail: { x: 0, v: 0 }, leg: { x: 0, v: 0 }, jump: { x: 0, v: 0 }, look: 0, lookT: 0, rear: 0, blink: 0, nextBlink: 1.5, nextAct: 2.5 };
  }
  function uniCheer(s) { uni.head.v -= 2.4 * s; uni.tail.v += 5 * s; uni.leg.v -= 3.5 * s; uni.jump.v -= 70 * s; }
  function tapUnicorn(x, y) {
    uniCheer(1.3); uni.rear = Math.min(1, uni.rear + 0.9);
    neigh();
    for (var i = 0; i < 7; i++) sparkle(x + (Math.random() - 0.5) * 30, y - 10, 7 + Math.random() * 5, c01(['#ff7ab6', '#ff9ccf', '#ffd1e8'][i % 3]), 1.4, { vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 40, shape: 3, a: 1, env: 'fade', drag: 0.4 });
    hornSparkles(28);
    addRipple(x, y, [1, 0.8, 0.95], 0.7);
  }
  function hornTip() { var m = uniMat('head'); return [m[0] * 556 + m[2] * 311.5 + m[4], m[1] * 556 + m[3] * 311.5 + m[5]]; }
  function hornSparkles(n) {
    var tp = hornTip();
    for (var i = 0; i < n; i++) {
      var a = -2.4 + Math.random() * 1.6, v = 60 + Math.random() * 120;
      sparkle(tp[0], tp[1], 4 + Math.random() * 4, RAINBOW[i % 8], 0.9 + Math.random() * 0.6, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, drag: 1, shape: i % 2 ? 2 : 1, env: 'fade' });
    }
  }
  var uniRoot = I3;
  function uniMat(name) {
    var u = uni, t = now, m;
    if (name === 'head') m = mAbout(607, 374, u.head.x * 0.35 + Math.sin(t * 0.9) * 0.06 + u.look * 0.12, 0.9, 0.9, 1, 2);
    else if (name === 'mane') m = mAbout(606, 342, u.head.x * 0.25 + Math.sin(t * 1.3 + 0.5) * 0.07 + u.look * 0.06, 0.95, 0.95, 1, 3);
    else if (name === 'tail') m = mAbout(689, 400, u.tail.x * 0.4 + Math.sin(t * 1.25) * 0.15 + Math.sin(t * 3.1) * 0.05);
    else if (name === 'raised') m = mAbout(602, 420, u.leg.x * 0.4 + Math.sin(t * 1.1) * 0.11);
    else if (name === 'body') { var b = Math.sin(t * 1.7); m = mAbout(645, 433, 0, 1 + b * 0.012, 1 + b * 0.03); }
    else m = I3;
    return mMul(uniRoot, m);
  }
  function hitUnicorn(x, y) {
    function el(cx, cy, rx, ry) { var dx = (x - cx) / rx, dy = (y - cy) / ry; return dx * dx + dy * dy < 1; }
    return el(588, 362, 24, 26) || el(646, 414, 56, 24) || (x > 588 && x < 700 && y > 420 && y < 492) || el(712, 425, 22, 44) || el(622, 372, 18, 28);
  }

  /* ---------- ちょう ---------- */
  function initButterflies() {
    butterflies = [
      { x: 357, y: 486, vx: 0, vy: 0, ph: 0, rest: 1.2, mode: 'fly', tgt: null, i: 0, tilt: 0, seed: 1, landed: true },
      { x: 767, y: 457, vx: 0, vy: 0, ph: 1, rest: 2.2, mode: 'fly', tgt: null, i: 1, tilt: 0, seed: 2, landed: true },
      { x: 220, y: 330, vx: 20, vy: 0, ph: 2, rest: 0, mode: 'fly', tgt: null, i: 2, tilt: 0, seed: 3, landed: false }
    ];
  }
  function pickTarget() { var f = flowers[(Math.random() * flowers.length) | 0]; return [f.f[0], f.f[1] - f.f[2] * 0.4]; }
  function updateButterflies(dt) {
    butterflies.forEach(function (b) {
      var t = now;
      if (b.mode === 'dance') {
        var a = t * 1.4 + b.i * 2.1, tx = 440 + Math.cos(a) * 220, ty = 270 + Math.sin(a * 1.3) * 120;
        b.vx += (tx - b.x) * 3 * dt; b.vy += (ty - b.y) * 3 * dt; b.vx *= 1 - 1.5 * dt; b.vy *= 1 - 1.5 * dt; b.landed = false;
        if (Math.random() < dt * 14) sparkle(b.x, b.y + 4, 3 + Math.random() * 3, RAINBOW[(Math.random() * 8) | 0], 0.8, { vy: 20, shape: 1, env: 'fade' });
      } else if (b.landed) {
        b.vx = 0; b.vy = 0; b.rest -= dt;
        if (b.rest <= 0) { b.landed = false; b.tgt = pickTarget(); b.vy = -40; }
      } else {
        if (!b.tgt) b.tgt = pickTarget();
        var dx = b.tgt[0] - b.x, dy = b.tgt[1] - b.y, d = Math.hypot(dx, dy) + 1e-6;
        var wob = U.noise(t * 0.9 + b.seed * 10, b.seed) - 0.5, wob2 = U.noise(b.seed * 7, t * 1.1) - 0.5;
        b.vx += (dx / d * 80 + wob * 280) * dt; b.vy += (dy / d * 80 + wob2 * 280 - 20) * dt;
        var sp = Math.hypot(b.vx, b.vy), mx = 95; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
        if (d < 10) { b.landed = true; b.rest = 1.2 + Math.random() * 2.5; b.x = b.tgt[0]; b.y = b.tgt[1]; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.x = U.clamp(b.x, 75, 805); b.y = U.clamp(b.y, 110, 525);
      var fr = b.landed ? 1.2 + 0.8 * Math.sin(t * 1.3 + b.i) : 14;
      b.ph += fr * dt;
      b.tilt += ((b.landed ? 0 : U.clamp(b.vx / 150, -0.5, 0.5)) - b.tilt) * Math.min(1, dt * 4);
    });
  }
  function hitButterfly(x, y) { for (var i = 0; i < butterflies.length; i++) { var b = butterflies[i]; if (Math.hypot(b.x - x, b.y - y) < 17) return b; } return null; }
  function tapButterfly(b) {
    b.landed = false; b.mode = 'fly'; b.vx = (Math.random() - 0.5) * 160; b.vy = -140; b.tgt = pickTarget();
    for (var i = 0; i < 10; i++) sparkle(b.x, b.y, 3 + Math.random() * 3, c01(['#9fd8ff', '#ffc4e4', '#fff3a0'][i % 3]), 0.9, { vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, shape: 1, env: 'fade' });
    [7, 8, 9].forEach(function (k, i) { tink(SCALE[k], i * 0.05, 0.025); });
  }

  /* ---------- 小鳥（塔のてっぺんを渡り歩く） ---------- */
  var PERCH = [[486, 98], [390, 150], [327, 155], [540, 178], [266, 224], [599, 224], [421.5, 159], [450.5, 159], [388, 250], [488, 253]];
  function pickPerch(b) { var p; do { p = PERCH[(Math.random() * PERCH.length) | 0]; } while (b.at && p === b.at); return p; }
  function initBirds() {
    birds = [
      { x: 486, y: 98, vx: 0, vy: 0, mode: 'perch', at: PERCH[0], t: 2.5, ph: 0, face: 1, hop: 0, i: 0 },
      { x: 266, y: 224, vx: 0, vy: 0, mode: 'perch', at: PERCH[4], t: 5, ph: 1, face: -1, hop: 0, i: 1 }
    ];
  }
  function updateBirds(dt) {
    birds.forEach(function (b) {
      b.ph += dt * (b.mode === 'perch' ? 2 : 22);
      if (b.mode === 'perch') {
        b.t -= dt; b.hop = Math.max(0, b.hop - dt * 4);
        if (Math.random() < dt * 0.9) { b.hop = 1; if (Math.random() < 0.4) b.face *= -1; }
        b.x = b.at[0]; b.y = b.at[1] - Math.sin(b.hop * Math.PI) * 4;
        if (b.t <= 0) { b.mode = 'fly'; b.tgt = pickPerch(b); }
      } else if (b.mode === 'circle') {
        var a = now * 1.6 + b.i * 3.1, tx = 440 + Math.cos(a) * 160, ty = 200 + Math.sin(a) * 70;
        b.vx += (tx - b.x) * 4 * dt; b.vy += (ty - b.y) * 4 * dt; b.vx *= 1 - 1.4 * dt; b.vy *= 1 - 1.4 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.face = b.vx >= 0 ? 1 : -1;
      } else {
        var dx = b.tgt[0] - b.x, dy = b.tgt[1] - b.y, d = Math.hypot(dx, dy);
        var sp = 150, ux = dx / (d + 1e-6), uy = dy / (d + 1e-6);
        b.vx += (ux * sp - b.vx) * Math.min(1, dt * 3); b.vy += (uy * sp - b.vy + Math.sin(now * 5 + b.i) * 40) * Math.min(1, dt * 3);
        b.x += b.vx * dt; b.y += b.vy * dt; b.face = b.vx >= 0 ? 1 : -1;
        if (d < 6) { b.mode = 'perch'; b.at = b.tgt; b.t = 3 + Math.random() * 5; chirp(0); }
      }
    });
  }
  function hitBird(x, y) { for (var i = 0; i < birds.length; i++) if (Math.hypot(birds[i].x - x, birds[i].y - y) < 14) return birds[i]; return null; }

  /* ---------- ヒント ---------- */
  var hint = { on: false, a: 0, tgt: null, t: 0, pressed: false };

  /* ---------- 光の連続シミュレーション（無操作でもゆっくり巡る） ---------- */
  var Lg = { sunX: 440, sunY: 292, sunI: 1, shaftPh: 0, shaftS: 0.5, haze: 0.02, tint: [1, 1, 1] };
  function updateLight(dt) {
    var t = now;
    Lg.sunX = 440 + 34 * (U.noise(t * 0.03, 1.3) - 0.5) * 2 + 10 * Math.sin(t * 0.17);
    Lg.sunY = 292 + 26 * (U.noise(t * 0.025, 7.1) - 0.5) * 2;
    Lg.sunI = 0.85 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.21)) * (0.7 + 0.6 * U.fbm(t * 0.06, 3.3)) + party * 0.2 + progress * 0.1;
    // 色温度：金色の朝 → ばら色の夕方 → 青みの昼 … と約40秒で巡る
    var ph = t / 40 * Math.PI * 2;
    var warm = [1.09, 0.98, 0.82], rose = [1.07, 0.92, 0.98], cool = [0.9, 0.99, 1.1], neu = [1.0, 1.0, 1.0];
    var w1 = Math.max(0, Math.cos(ph)), w2 = Math.max(0, Math.cos(ph - 2.1)), w3 = Math.max(0, Math.cos(ph - 4.2));
    var sum = w1 + w2 + w3 + 0.35;
    for (var i = 0; i < 3; i++) Lg.tint[i] = (warm[i] * w1 + rose[i] * w2 + cool[i] * w3 + neu[i] * 0.35) / sum * (1 - 0.12 * progress) + roomCol[i] * 0.12 * progress;
    Lg.shaftPh = t * 0.12 + party * t * 0.6;
    Lg.shaftS = 0.45 + 0.75 * U.smooth(0.25, 0.75, U.noise(t * 0.07, 9.7)) + party * 0.5;
    Lg.haze = 0.016 + 0.035 * Lg.shaftS;
    beam.next -= dt;
    if (beam.next <= 0 && beam.s <= 0.001) { beam.pos = -1100; beam.ang = 0.75 + Math.random() * 0.5; beam.w = 55 + Math.random() * 60; beam.s = 0.0001; beam.next = 7 + Math.random() * 5; }
    if (beam.s > 0) { beam.pos += dt * 150; beam.s = Math.min(0.6, 0.6 * U.smooth(-1100, -700, beam.pos) * (1 - U.smooth(900, 1300, beam.pos))); if (beam.pos > 1300) beam.s = 0; }
    sheen.next -= dt;
    if (sheen.next <= 0) { sheen.x = -600; sheen.v = 560 + Math.random() * 200; sheen.s = 0.14 + Math.random() * 0.08; sheen.w = 40 + Math.random() * 40; sheen.next = 6 + Math.random() * 5; }
    sheen.x += sheen.v * dt; if (sheen.x > 1600) sheen.s = 0;
  }

  /* ---------- 入力 ---------- */
  var downs = {};
  function hitFlower(x, y) {
    var best = null, bd = 1e9;
    flowers.forEach(function (f) { var d = Math.hypot(f.f[0] - x, f.f[1] - y); if (d < Math.max(12, f.f[2] * 1.15) && d < bd) { bd = d; best = f; } });
    return best;
  }
  function tapAt(x, y, first, pid) {
    lastAct = now; hint.on = false;
    var st = downs[pid] || (downs[pid] = { last: -1, mode: '' });
    stats.taps += first ? 1 : 0;
    if (first && y > 533) { var b = buttonAt(x, y); if (b) pressButton(b); st.mode = 'palette'; return; }
    if (st.mode === 'palette') return;
    if (first) { st.sx = x; st.sy = y; }
    // 生きもの・花から始めても、指を動かしていけばそのまま塗りはじめる
    if (!first && st.mode === 'other' && Math.hypot(x - st.sx, y - st.sy) > 14) st.mode = 'paint';
    if (first) {
      var bf = hitButterfly(x, y); if (bf) { tapButterfly(bf); st.mode = 'other'; return; }
      var bd = hitBird(x, y); if (bd) { bd.mode = 'fly'; bd.tgt = pickPerch(bd); chirp(0); burst(bd.x, bd.y, [0.6, 0.8, 1], 8, 60, { s: 4 }); st.mode = 'other'; return; }
      if (hitUnicorn(x, y)) { tapUnicorn(x, y); st.mode = 'other'; return; }
      var fl = hitFlower(x, y);
      if (fl) { fl.sv += 6; recolorFlower(fl); burst(fl.f[0], fl.f[1], c01(fl.petal), 10, 90, { s: 4, g: 80 }); pop(); st.mode = 'other'; return; }
      st.mode = 'paint';
    }
    if (st.mode !== 'paint') return;
    if (y > 533) return;
    var idx = pieceAt(x, y);
    if (idx > 0 && idx !== st.last) { st.last = idx; paintPiece(idx, !first); }
    if (!first && Math.random() < 0.5) sparkle(x, y, 3 + Math.random() * 3, brush.color >= 0 ? c01(COLORS[brush.color]) : RAINBOW[(Math.random() * 8) | 0], 0.6, { vy: -15, shape: 1, env: 'fade' });
  }
  function onDown(e) {
    e.preventDefault(); initAudio();
    if (!ready) return;
    var p = toDesign(e.clientX, e.clientY);
    downs[e.pointerId] = { last: -1, mode: '' };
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
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ready = false; }, false);
  cv.addEventListener('webglcontextrestored', function () {
    if (!GLR.init(cv)) return;
    GLR.uploadStatic(glassC, ictx.getImageData(0, 0, W, H), haloC); GLR.setPieces(NP); GLR.uploadAtlas(atlasC); ready = true;
  }, false);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} } });

  /* ---------- 1フレーム ---------- */
  var secU = new Float32Array(9 * 4), secC = new Float32Array(9 * 3), secO = new Float32Array(9 * 4), ripU = new Float32Array(32), ripC = new Float32Array(24);
  var glintT = 0, starT = 0, fwT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!ready) return;
    now = (ts - T0) / 1000;
    var dt = Math.min(0.05, Math.max(0.001, now - last)); last = now;

    updateLight(dt);
    updateReset(dt);
    var tb = performance.now();
    while (repaintQ.length && performance.now() - tb < 10) { var ri0 = repaintQ.shift(); if (!pieces[ri0].paint) repaintPiece(pieces[ri0]); }

    // お祝い
    if (partyOn) {
      partyT += dt; party = Math.min(1, party + dt * 2) * (partyT > 8.5 ? Math.max(0, 1 - (partyT - 8.5) / 1.5) : 1);
      fwT -= dt;
      if (fwT <= 0 && partyT < 8.2) {
        fwT = 0.3 + Math.random() * 0.25;
        var fx = 150 + Math.random() * 580, fy = 80 + Math.random() * 190, fc = RAINBOW[(Math.random() * 8) | 0];
        for (var k = 0; k < 26; k++) { var fa = k / 26 * 6.283, fv = 90 + Math.random() * 50; sparkle(fx, fy, 4 + Math.random() * 3, k % 3 ? fc : [1, 1, 1], 1.1 + Math.random() * 0.4, { vx: Math.cos(fa) * fv, vy: Math.sin(fa) * fv, g: 50, drag: 1.1, shape: k % 2 ? 1 : 2, env: 'fade' }); }
        bell(SCALE[(Math.random() * 10) | 0] * 2, 0, 0.02);
        for (var cI = 0; cI < 3; cI++) spawn({ x: 80 + Math.random() * 720, y: F.y0 - 20, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 40, g: 25, drag: 0.3, s: 4 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, c: RAINBOW[(Math.random() * 8) | 0], a: 1, shape: 4, max: 6, env: 'fade', k: 1, flutter: Math.random() * 6 });
        if (Math.random() < 0.5) hornSparkles(8);
        if (Math.random() < 0.45) uniCheer(0.6);
      }
      if (partyT > 10) endParty();
    }

    // ガラス片データ（光る瞬間・塗った度合い・種類）
    var pd = GLR.pieceData;
    for (var i = 0; i < NP; i++) {
      var o = pieces[i], tg = pTarget[i];
      pShow[i] += (tg - pShow[i]) * Math.min(1, dt * 5);
      pFlash[i] = Math.max(0, pFlash[i] - dt * 2.2);
      var glow = 0;
      if (o.win >= 0) glow = (pShow[i] > 0.5 ? 0.1 : 0.16) * (0.7 + 0.6 * U.noise(now * 2.2 + o.win * 3.1, o.win));   // ろうそくのような窓の明かり
      else if (o.cls === 1 && pShow[i] > 0.5) glow = 0.02 + 0.03 * Math.sin(now * 2 + o.sec);
      if (party > 0 && o.cls === 1) glow += party * (0.03 + 0.05 * Math.sin(now * 6 - (o.bb[0] + o.bb[1]) * 0.03));
      if (party > 0 && o.cls === 2) glow += party * 0.4 * Math.pow(Math.max(0, Math.sin(now * 5 - (o.bb[0]) * 0.02)), 3);
      var b4 = i * 4;
      pd[b4] = U.clamp(pFlash[i] * 230, 0, 255) | 0;
      pd[b4 + 1] = U.clamp(glow * 255, 0, 255) | 0;
      pd[b4 + 2] = o.cls * 32;
      pd[b4 + 3] = U.clamp(pShow[i] * 255, 0, 255) | 0;
    }
    if (haloDirty > 0) { haloDirty -= dt; if (haloDirty <= 0) { Raster.makeHalo(glassC, haloC); GLR.uploadHalo(haloC); } }

    // 区画（窓）を抜ける色の光：庭の光だまり・手前への光の筋
    sections.forEach(function (sc, si) {
      var f = sc.frac || 0, col = sc.col ? vividLight(sc.col) : [1, 0.9, 0.6];
      if (party > 0) { var h = U.hsl2rgb((now * 0.35 + si * 0.11) % 1, 0.9, 0.62); col = U.mix(col, [h[0] / 255, h[1] / 255, h[2] / 255], party * 0.8); }
      var w = sc.bb[2] - sc.bb[0];
      var pulse = 0.85 + 0.15 * Math.sin(now * 1.1 + si * 1.3);
      secU[si * 4] = sc.cx + (sc.cx - 440) * 0.45; secU[si * 4 + 1] = 470 + (sc.cy - 300) * 0.12 + Math.sin(now * 0.5 + si) * 4;
      var lsat = sc.col ? U.rgb2hsl([sc.col[0] * 255, sc.col[1] * 255, sc.col[2] * 255])[1] : 0;
      var lw = 0.3 + (sc.colorShare || 0) * (0.1 + 0.85 * lsat);
      secU[si * 4 + 2] = 50 + w * 0.5; secU[si * 4 + 3] = (0.6 * Math.pow(f, 0.7) * lw + party * 0.1) * pulse;
      secC[si * 3] = col[0]; secC[si * 3 + 1] = col[1]; secC[si * 3 + 2] = col[2];
      secO[si * 4] = sc.cx; secO[si * 4 + 1] = sc.cy + 8; secO[si * 4 + 2] = 8 + w * 0.18; secO[si * 4 + 3] = (0.2 * Math.pow(f, 0.8) * (0.5 + 0.5 * lw) + party * 0.1) * (0.8 + 0.2 * Math.sin(now * 0.7 + si));
    });
    roomI = 0.5 * progress + party * 0.15;

    // 波紋
    for (var r1 = 0; r1 < ripples.length; r1++) { ripples[r1].age += dt / 1.7; if (ripples[r1].age > 1.2) { ripples.splice(r1, 1); r1--; } }
    for (var r2 = 0; r2 < 8; r2++) {
      var rr = ripples[r2];
      if (rr) { ripU[r2 * 4] = rr.x; ripU[r2 * 4 + 1] = rr.y; ripU[r2 * 4 + 2] = rr.age; ripU[r2 * 4 + 3] = rr.s * Math.max(0, 1 - rr.age) * 0.7; ripC[r2 * 3] = rr.c[0]; ripC[r2 * 3 + 1] = rr.c[1]; ripC[r2 * 3 + 2] = rr.c[2]; }
      else ripU[r2 * 4 + 3] = 0;
    }

    // ユニコーン（呼吸・瞬き・しっぽ・前足・まわりを見る）
    var u = uni;
    spring(u.head, 18, 4, dt); spring(u.tail, 14, 2.5, dt); spring(u.leg, 16, 3, dt); spring(u.jump, 40, 7, dt);
    u.rear = Math.max(0, u.rear - dt * 0.9);
    u.nextBlink -= dt;
    if (u.nextBlink <= 0) { u.blink = 0.17; u.nextBlink = 1.6 + Math.random() * 2.6; if (Math.random() < 0.25) u.nextBlink = 0.28; }
    u.blink = Math.max(0, u.blink - dt);
    u.lookT -= dt; if (u.lookT <= 0) { u.lookT = 2 + Math.random() * 3; u.lookTo = (Math.random() - 0.5) * 2; }
    u.look += ((u.lookTo || 0) - u.look) * Math.min(1, dt * 2);
    u.nextAct -= dt;
    if (u.nextAct <= 0) {
      u.nextAct = 2.5 + Math.random() * 3.5;
      var act = Math.random();
      if (act < 0.3) u.tail.v += 6 * (Math.random() < 0.5 ? -1 : 1);
      else if (act < 0.55) u.head.v += (Math.random() - 0.5) * 4;
      else if (act < 0.8) u.leg.v -= 4;
      else { u.jump.v -= 55; hornSparkles(8); }
    }
    uniRoot = mAbout(688, 489, -Math.sin(Math.min(1, u.rear) * Math.PI) * 0.12, 1, 1, 0, Math.min(0, u.jump.x * 0.25));
    if (Math.random() < dt * (0.5 + party * 3)) hornSparkles(2);

    // 花
    flowers.forEach(function (f) {
      var gust = (U.noise(f.f[0] * 0.006 - now * 0.45, now * 0.07) - 0.5) * 0.3;
      f.rv += (-12 * f.rot - 2.2 * f.rv) * dt; f.rot += f.rv * dt;
      f.sv += (-60 * f.sc - 5 * f.sv) * dt; f.sc += f.sv * dt;
      f.ang = f.rot + gust + Math.sin(now * (1.0 + f.i * 0.031) + f.ph) * 0.08 + (party > 0 ? Math.sin(now * 6 + f.i) * 0.15 * party : 0);
    });
    updateButterflies(dt);
    updateBirds(dt);

    // 環境のきらめき
    glintT -= dt;
    while (glintT <= 0) {
      glintT += 0.1 + Math.random() * 0.15 - party * 0.06;
      var gx, gy, pk = Math.random();
      if (pk < 0.5) { var gi = (1 + Math.random() * (NP - 1)) | 0, go = pieces[gi]; if (pShow[gi] < 0.5 && Math.random() < 0.6) continue; gx = U.lerp(go.bb[0], go.bb[2], Math.random()); gy = U.lerp(go.bb[1], go.bb[3], Math.random()); }
      else { gx = 90 + Math.random() * 700; gy = 30 + Math.random() * 480; }
      sparkle(gx, gy, 3 + Math.random() * 5, [1, 0.98, 0.9], 0.5 + Math.random() * 0.9, { shape: 1, env: 'tw', k: 0.9 });
    }
    starT -= dt;
    if (starT <= 0) { starT = 9 + Math.random() * 8; if (!partyOn) { var ss = sparkle(200 + Math.random() * 480, 110 + Math.random() * 60, 8, [1, 0.97, 0.85], 1.5, { vx: (Math.random() < 0.5 ? -1 : 1) * 190, vy: 70, shape: 1, env: 'fade' }); ss.trail = true; } }

    // ヒント（まず色ボタン、それから塗っていない窓）
    if (!partyOn && now - lastAct > (everPicked ? 8 : 5) && !hint.on && now > 3) {
      if (!everPicked) { var cb = buttons[2 + ((Math.random() * 8) | 0)]; hint.tgt = [cb.cx, cb.y0 + 10]; }
      else {
        var cand = sections.filter(function (sc) { return (sc.frac || 0) < 0.85; });
        if (!cand.length) cand = sections;
        var sc0 = cand[(Math.random() * cand.length) | 0], todo = sc0.pieces.filter(function (j) { return pTarget[j] < 0.5; });
        var pj = pieces[todo.length ? todo[(Math.random() * todo.length) | 0] : sc0.pieces[0]];
        hint.tgt = [(pj.bb[0] + pj.bb[2]) / 2, (pj.bb[1] + pj.bb[3]) / 2];
      }
      hint.on = true; hint.t = 0;
    }
    hint.a += ((hint.on ? 1 : 0) - hint.a) * Math.min(1, dt * 4);
    if (hint.on) { hint.t += dt; if (hint.t > 6) { hint.on = false; lastAct = now - 3; } }

    // パレットのボタン（選んでいるものは持ち上がって光る）
    buttons.forEach(function (b) {
      var sel = (b.kind === 'rainbow' && brush.color < 0) || (b.kind === 'color' && brush.color === b.val) || (b.kind === 'pattern' && brush.pat === b.val);
      b.sel += ((sel ? 1 : 0) - b.sel) * Math.min(1, dt * 8);
      b.pop = Math.max(0, b.pop - dt * 3);
    });

    // スプライト組み立て
    sprN = 0;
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
        pushSpr(SPR['f' + f.i], mAbout(f.pivot[0], f.pivot[1], f.ang, sc, sc), 1);
      }
    });
    butterflies.forEach(function (b) {
      var flap = 0.18 + 0.82 * Math.abs(Math.cos(b.ph)), base = mMul([1, 0, 0, 1, b.x, b.y], mAbout(0, 0, b.tilt, 1, 1));
      pushSpr(SPR['bl' + b.i], mMul(base, [flap, 0, 0, 1, 0, 0]), 1);
      pushSpr(SPR['br' + b.i], mMul(base, [flap, 0, 0, 1, 0, 0]), 1);
      pushSpr(SPR['bb' + b.i], base, 1);
    });
    birds.forEach(function (b) {
      var s = 0.95, base = mMul([1, 0, 0, 1, b.x, b.y - 6 * s], [b.face * s, 0, 0, s, 0, 0]);
      var wf = b.mode === 'perch' ? 0.35 + 0.1 * Math.sin(b.ph) : Math.cos(b.ph);
      pushSpr(SPR.bird, base, 1);
      pushSpr(SPR.wing, mMul(base, [1, 0, 0, wf, 0, -2 * (1 - wf)]), 1);
    });
    var topStart = sprN;
    buttons.forEach(function (b, i) {
      var lift = b.sel * 5 + Math.sin(b.pop * Math.PI) * 6, sc = 1 + b.sel * 0.05 + b.pop * 0.06 + (b.sel > 0.5 ? Math.sin(now * 4) * 0.015 : 0);
      var w = b.x1 - b.x0, h = b.y1 - b.y0;
      var m = mMul([1, 0, 0, 1, b.x0, b.y0 - lift], mAbout(w / 2, h, 0, sc, sc));
      var fl = b.sel * 0.1 * (0.6 + 0.4 * Math.sin(now * 5));
      pushSpr(SPR['btn' + i], m, 1, fl, fl, fl);
    });
    if (hint.a > 0.02 && hint.tgt) {
      var press = Math.max(0, Math.sin(hint.t * 4.5)), hp = SPR.handPivot;
      var hm = mMul([1, 0, 0, 1, hint.tgt[0] - hp[0], hint.tgt[1] - hp[1] + 5 + press * 9], mAbout(hp[0], hp[1], -0.35, 1.2, 1.2));
      pushSpr(SPR.hand, hm, hint.a);
      if (press > 0.985 && !hint.pressed) { hint.pressed = true; addRipple(hint.tgt[0], hint.tgt[1] - 4, [1, 0.95, 0.7], 0.35); for (var hq = 0; hq < 5; hq++) sparkle(hint.tgt[0], hint.tgt[1] - 4, 5, [1, 1, 0.85], 0.5, { vx: Math.cos(hq * 1.26) * 50, vy: Math.sin(hq * 1.26) * 50, shape: 1, env: 'fade' }); }
      if (press < 0.5) hint.pressed = false;
    }
    var topN = sprN - topStart;

    // 粒子
    partN = 0;
    var pdv = partData;
    function emitP(x, y, s, rot, cr, cg, cb, ca, shape) {
      if (partN + 6 > pdv.length / 11) return;
      var cs = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
      for (var e = 0; e < 6; e++) {
        var o2 = partN * 11;
        pdv[o2] = x; pdv[o2 + 1] = y; pdv[o2 + 2] = cs[e * 2]; pdv[o2 + 3] = cs[e * 2 + 1]; pdv[o2 + 4] = s; pdv[o2 + 5] = rot;
        pdv[o2 + 6] = cr; pdv[o2 + 7] = cg; pdv[o2 + 8] = cb; pdv[o2 + 9] = ca; pdv[o2 + 10] = shape; partN++;
      }
    }
    motes.forEach(function (m) {
      m.ph += dt * m.sp;
      m.x += (U.noise(m.ph * 0.3, m.y * 0.01) - 0.5) * 24 * dt + 4 * dt; m.y += (U.noise(m.x * 0.01, m.ph * 0.3) - 0.5) * 24 * dt - 3 * dt;
      if (m.x > 810) m.x = 70; if (m.y < 20) m.y = 520; if (m.x < 70) m.x = 810; if (m.y > 525) m.y = 25;
      var dxs = m.x - Lg.sunX, dys = m.y - Lg.sunY, light = Math.exp(-(dxs * dxs + dys * dys) / (2 * 260 * 260));
      var bx = (m.x * Math.cos(beam.ang) + m.y * Math.sin(beam.ang)) - beam.pos, bl = Math.exp(-bx * bx / (beam.w * beam.w)) * beam.s * 3;
      var a = (0.14 + light * 0.38 * Lg.shaftS + bl) * (0.6 + 0.4 * Math.sin(m.ph * 3));
      var tc = progress > 0 ? U.mix([1, 0.95, 0.8], roomCol, progress * 0.5) : [1, 0.95, 0.8];
      emitP(m.x, m.y, m.s * 2.2, 0, a * tc[0], a * tc[1], a * tc[2], 0, 0);
    });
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
      var kk = p.k || 1, sz = p.s * (p.env === 'tw' ? 0.4 + 0.6 * env : 1);
      if (p.a > 0.5) emitP(p.x, p.y, sz, p.rot, p.c[0], p.c[1], p.c[2], env, p.shape);
      else emitP(p.x, p.y, sz * 1.7, p.rot, p.c[0] * env * kk, p.c[1] * env * kk, p.c[2] * env * kk, 0, p.shape);
    }

    var ip = Scene.INNER;
    var sx0 = Math.round((ip.x0 - F.x0) * K), sx1 = Math.round((ip.x1 - F.x0) * K), sy1 = Math.round((ip.y1 - F.y0) * K);
    GLR.render({
      time: now, view: VIEW,
      sun: [Lg.sunX, Lg.sunY, Lg.sunI, 175 + party * 40], tint: Lg.tint, beam: [beam.pos, beam.ang, beam.s, beam.w],
      shaft: [Lg.shaftPh, Lg.shaftS, 7, Lg.haze], sec: secU, secC: secC, secO: secO, rip: ripU, ripC: ripC, sheen: [sheen.x, sheen.w, sheen.s, 0],
      prog: [progress, party, 0.52 + 0.48 * Math.pow(progress, 0.8), 0.14 * (1 - progress)], room: [roomCol[0], roomCol[1], roomCol[2], roomI],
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
    initUni(); initButterflies(); initBirds(); initMotes();
    ready = true;
    last = (performance.now() - T0) / 1000;
    cv.style.opacity = 1;
    /* 自動テスト用の入口（画面には何も出ない） */
    window.__g13 = {
      ready: function () { return ready; },
      state: function () {
        var painted = 0; for (var i = 1; i < NP; i++) if (pTarget[i] > 0.5) painted++;
        return { now: now, ready: ready, party: party, partyOn: partyOn, brush: brush.color, pattern: brush.pat, progress: progress, castleFrac: castleFrac, painted: painted, pieces: NP, castlePieces: castleN, sections: sections.map(function (s) { return Math.round((s.frac || 0) * 100); }), paints: stats.paints, resetting: !!resetWave || repaintQ.length > 0 };
      },
      toScreen: function (x, y) { return [(x - F.x0) / (F.x1 - F.x0) * window.innerWidth, (y - F.y0) / VIEW[3] * window.innerHeight]; },
      pieceAt: function (x, y) { var i = pieceAt(x, y), o = pieces[i]; return o ? { idx: i, cls: o.cls, sec: o.sec, painted: pTarget[i] > 0.5, paint: o.paint } : null; },
      sectionPieces: function (s) { return sections[s].pieces.filter(function (i) { return pArea[i] > 30; }).map(function (i) { var o = pieces[i]; return [(o.bb[0] + o.bb[2]) / 2, (o.bb[1] + o.bb[3]) / 2, i]; }); },
      /* 片の中で鉛線から一番はなれた点（＝指でさわりやすい点）を返す */
      critterNear: function (x, y, r) { return butterflies.concat(birds).some(function (b) { return Math.hypot(b.x - x, b.y - y) < r; }) || hitUnicorn(x, y) || !!hitFlower(x, y); },
      pieceSpot: function (i) {
        var o = pieces[i], r = devRect(o.bb, 0), best = null, bd = -1;
        for (var y = r[1]; y < r[1] + r[3]; y += 2) for (var x = r[0]; x < r[0] + r[2]; x += 2) {
          var q = (y * W + x) * 4; if (infoData[q] > 40 || infoData[q + 1] * 256 + infoData[q + 2] !== i) continue;
          var ok = 0; for (var d = 2; d < 40; d += 2) { var a = ((y) * W + Math.min(W - 1, x + d)) * 4, b = ((y) * W + Math.max(0, x - d)) * 4, c = (Math.min(H - 1, y + d) * W + x) * 4, e = (Math.max(0, y - d) * W + x) * 4; if (infoData[a + 2] + infoData[a + 1] * 256 !== i || infoData[b + 2] + infoData[b + 1] * 256 !== i || infoData[c + 2] + infoData[c + 1] * 256 !== i || infoData[e + 2] + infoData[e + 1] * 256 !== i) break; ok = d; }
          if (ok > bd) { bd = ok; best = [x, y]; }
        }
        return best ? [F.x0 + best[0] / K, F.y0 + best[1] / K] : null;
      },
      buttons: function () { return buttons.map(function (b) { return { kind: b.kind, val: b.val, cx: b.cx, cy: b.cy }; }); }
    };
  }
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      if (!ready) return;
      var cw = window.innerWidth, ch = window.innerHeight;
      if (Math.abs(cw * dpr - W) < 2 && Math.abs(ch * dpr - H) < 2) return;
      ready = false; layout(); buildStatic();
      // 塗ってある片を新しい解像度で塗り直す
      pieces.forEach(function (o) { if (o.paint && (o.paint.c || o.paint.p)) Raster.repaint(gctx, built.ops, o.oi, xf(), streaks); });
      GLR.uploadStatic(glassC, ictx.getImageData(0, 0, W, H), Raster.makeHalo(glassC, haloC));
      buildAtlas(); ready = true;
    }, 350);
  });
  requestAnimationFrame(frame);
  setTimeout(start, 30);
})();
