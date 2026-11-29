/* game.js — main loop, camera, characters, gameplay, input, HUD */
(function () {
'use strict';
const V = window.V, M4 = V.M4, v3 = V.v3;
const canvas = document.getElementById('c');
const fade = document.getElementById('fade');
const QS = new URLSearchParams(location.search);
let R;
try { R = new V.Renderer(canvas); } catch (e) { console.error(e); fade.style.background = 'linear-gradient(#5cb6ea,#bfe5f6 55%,#9cc84c 56%)'; return; }
const rnd = Math.random, rr = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/* ============================== game state ============================== */
const G = window.G = {
  R, time: 0, dt: 0, frame: 0,
  audio: new V.Audio(), fx: null,
  idle: 0, served: 0, total: 0,
};
G.sfx = (n, p) => G.audio.play(n, p);
G.fx = new V.FX(R);
const FX = G.fx;
const W = G.W = V.buildWorld(R);
G.scoopMesh = V.FLAVORS.map(f => [V.buildScoop(R, f, 0), V.buildScoop(R, f, 1)]);
G.cherryMesh = V.buildCherry(R);
const conePool = [V.buildCone(R), V.buildCone(R)];
G.takeCone = () => conePool.pop() || V.buildCone(R);
G.returnCone = c => { V.resetCone(c); conePool.push(c); };
const CHAR_S = 1.1, GIRL_S = 1.22;
const GIRL_POS = [-5.2, 0, 1.9];
const T0 = M4.create();

/* ---------- static instanced decorations: flowers + grass tufts ---------- */
const FLOWER_TYPES = [[0xff8fc0, 0xffe066], [0xffffff, 0xffd43b], [0xffd43b, 0xff9f43], [0xc49af0, 0xfff3a0], [0xff7a7a, 0xffe066], [0x8fd3ff, 0xffffff]];
const flowerMeshes = FLOWER_TYPES.map((c, i) => R.instanced(V.buildFlower(c[0], c[1], 300 + i), 400));
const tuftMeshes = [0, 1, 2].map(i => R.instanced(V.buildTuft(500 + i), 900));
const flowers = [];
function okSpot(x, z) {
  if (W.isPath(x, z)) return false;
  if (x > W.shop.x0 - 0.6 && x < W.shop.x1 + 0.6 && z > W.shop.z0 - 0.6 && z < 2.1) return false;
  for (const st of W.stools) if (Math.hypot(x - st.x, z - st.z) < 0.9) return false;
  if (Math.hypot(x - GIRL_POS[0], z - GIRL_POS[2]) < 1.1) return false;
  return true;
}
function addFlower(x, z, type, grow) {
  flowers.push({ type, x, z, s: grow ? 0.01 : 1, target: 0.9 + rnd() * 0.35, rot: rnd() * TAU, wig: 0, sv: 0 });
  if (flowers.length > 380) flowers.shift();
}
{
  const r = V.rng(77);
  let tries = 0;
  while (flowers.length < 150 && tries++ < 5000) {
    const front = flowers.length < 60;
    const x = front ? -9 + r() * 15 : -16 + r() * 30, z = front ? 3 + r() * 7 : -12 + r() * 22;
    if (!okSpot(x, z)) continue;
    const t = Math.floor(r() * FLOWER_TYPES.length);
    addFlower(x, z, t, false);
    if (r() < 0.5) addFlower(x + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6, t, false);
  }
  for (const tm of tuftMeshes) {
    const I = tm.inst; I.n = 0;
    let k = 0;
    while (I.n < 380 && k++ < 6000) {
      const x = -20 + r() * 38, z = -16 + r() * 28;
      if (W.isPath(x, z) || (x > W.shop.x0 - 0.2 && x < W.shop.x1 + 0.2 && z > W.shop.z0 - 0.2 && z < 2.0)) continue;
      const o = I.n * 16, d = I.data, q = V.eulerQuat(0, r() * TAU, 0, [0, 0, 0, 1]);
      const s = 0.8 + r() * 0.7;
      d.set([x, 0.0, z, 1, q[0], q[1], q[2], q[3], s, s * (0.8 + r() * 0.6), s, 0.06, 0.9 + r() * 0.25, 0.95 + r() * 0.15, 0.85 + r() * 0.2, 0], o);
      I.n++;
    }
    R.uploadInstances(tm);
  }
}
function writeFlowers() {
  for (const m of flowerMeshes) m.inst.n = 0;
  const q = [0, 0, 0, 1];
  for (const f of flowers) {
    const m = flowerMeshes[f.type], I = m.inst; if (I.n >= I.max) continue;
    V.eulerQuat(f.wig * 0.4 * Math.sin(G.time * 18), f.rot + f.wig * Math.sin(G.time * 12), 0, q);
    const s = f.s;
    I.data.set([f.x, 0, f.z, 1, q[0], q[1], q[2], q[3], s, s, s, 0.22, 1, 1, 1, 0], I.n * 16);
    I.n++;
  }
  for (const m of flowerMeshes) if (m.inst.n) R.uploadInstances(m);
}

/* ---------- shop props: display tubs, ledge goodies ---------- */
const props = [];
const tubMeshes = V.FLAVORS.map(f => R.mesh(V.buildTub(f)));
G.tubs = [];
{
  const g = W.glass;
  for (let i = 0; i < 6; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = g.x0 + 0.38 + col * ((g.x1 - g.x0 - 0.76) / 2), z = g.z0 + 0.3 + row * 0.42;
    const m = M4.create(); M4.compose(m, x, g.y0 + 0.07, z, 0, rr(-0.3, 0.3), 0, 1, 1, 1);
    props.push({ mesh: tubMeshes[i], model: m });
    G.tubs.push({ fl: i, pos: [x, g.y0 + 0.35, z] });
  }
  const cup = [V.buildCupcake(0xf7a8d8, 1), V.buildCupcake(0xc9a4f2, 2), V.buildCupcake(0x9fe3d0, 3)].map(mb => R.mesh(mb));
  const bigCone = R.mesh(V.buildBigCone());
  const pots = [R.mesh(V.buildFlowerPot(5)), R.mesh(V.buildFlowerPot(6))];
  const ly = W.ledgeY, lz = 0.05;
  const place = (mesh, x, y, z, ry, s) => { const m = M4.create(); M4.compose(m, x, y, z, 0, ry || 0, 0, s || 1, s || 1, s || 1); props.push({ mesh, model: m }); };
  const ox = W.opening.x0;
  place(pots[0], ox + 0.55, ly, lz + 0.05, 0.3, 1.2);
  place(bigCone, ox + 1.1, ly, lz - 0.05, 0, 1.5);
  place(cup[0], ox + 1.6, ly, lz + 0.1, 0.4, 1.35);
  place(bigCone, ox + 2.1, ly, lz - 0.1, 0.5, 1.25);
  place(cup[1], ox + 2.6, ly, lz + 0.12, -0.3, 1.3);
  place(cup[2], ox + 3.05, ly, lz + 0.05, 0.2, 1.2);
  place(pots[1], W.counter.x1 - 0.3, W.counter.h, W.counter.z1 - 0.3, 0, 1.0);
  for (const sh of W.shelves) {
    for (let x = W.opening.x0 + 0.3; x < W.opening.x1 - 0.2; x += 0.55) {
      const r = rnd();
      if (r < 0.4) place(cup[Math.floor(rnd() * 3)], x, sh.y, sh.z, rnd() * 6, 0.7);
      else if (r < 0.7) place(bigCone, x, sh.y, sh.z, rnd(), 0.6);
      else place(tubMeshes[Math.floor(rnd() * 6)], x, sh.y, sh.z, rnd(), 0.8);
    }
  }
}

/* ============================== characters ============================== */
function instRig(proto) {
  const r = { order: proto.order, parts: {}, kind: proto.kind, A: proto.A, headY: proto.headY };
  for (const n of proto.order) { const p = proto.parts[n]; r.parts[n] = Object.assign({}, p, { m: M4.create() }); }
  return r;
}
const girlRig = V.buildGirl(R);
const protoAnimals = {};
const getAnimal = k => instRig(protoAnimals[k] || (protoAnimals[k] = V.buildAnimal(R, k)));

/* ---------------- girl ---------------- */
const girl = {
  rig: girlRig, pos: GIRL_POS.slice(), yaw: 1.15, y: 0, vy: 0, lean: [0, 0], blinkT: 2, blink: 0, mood: 0,
  lookS: [new V.Spring(30, 9), new V.Spring(30, 9)], armR: new V.Spring(90, 11, -1.15), armL: new V.Spring(60, 9, 0.1),
  tails: [[0, 0, 0, 0], [0, 0, 0, 0]], m: M4.create(), throwT: 0, cheerT: 0, prevHead: null, squash: new V.Spring(160, 10, 1), faceT: 0, face: null,
};
G.girl = girl;
function girlHand() { return V.partPoint(girl.rig, 'armR', -8, 4.5, 0); }

/* ---------------- customers ---------------- */
const SEATS = W.stools.map((st, i) => ({ st, i, a: null, emptyT: i * 0.9 + 0.4 }));
let typeBag = [];
function nextType() {
  if (G.total < 3) return ['bear', 'bunny', 'fox'][G.total];
  if (!typeBag.length) { typeBag = V.ANIMAL_KEYS.slice(); for (let i = typeBag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [typeBag[i], typeBag[j]] = [typeBag[j], typeBag[i]]; } }
  const seated = SEATS.map(s => s.a && s.a.kind);
  for (let k = 0; k < typeBag.length; k++) if (!seated.includes(typeBag[typeBag.length - 1 - k])) return typeBag.splice(typeBag.length - 1 - k, 1)[0];
  return typeBag.pop();
}
function makeAnimal(kind) {
  const rig = getAnimal(kind);
  return {
    kind, rig, A: V.ANIMALS[kind], pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, yawT: 0, state: 'arrive', t: 0, onGround: true, floorY: 0,
    blinkT: 1 + rnd() * 3, blink: 0, mood: 0, excite: 0, fav: Math.floor(rnd() * 6), m: M4.create(), seat: null,
    head: [new V.Spring(40, 10), new V.Spring(40, 10)], armL: new V.Spring(70, 9, 0.2), armR: new V.Spring(70, 9, 0.2),
    earL: new V.Spring(120, 6), earR: new V.Spring(120, 6), tail: new V.Spring(50, 4), squash: new V.Spring(180, 11, 1),
    stains: [], hopT: 0, faceT: 0, face: null, petT: 0, eatT: 0, tower: null, phase: rnd() * 10, spin: 0, spinV: 0, bubble: 0,
  };
}
const residents = [];

/* ============================== tower & scoops ============================== */
let tower = null;
const deliveries = [];
const flying = [];
function newTower() {
  tower = new V.Tower(G);
  tower.holder = girl;
  const h = girlHand();
  tower.base.pos = [h[0], h[1] - 0.42, h[2]];
  tower.base.prevVel = [0, 0, 0];
  FX.sparkle(h, 8);
}
function launchScoop(fi, from) {
  if (!tower) return;
  const fl = V.FLAVORS[fi];
  const start = from ? from.slice() : [G.tubs[fi].pos[0], G.tubs[fi].pos[1] + 0.2, G.tubs[fi].pos[2]];
  const k = flying.filter(f => f.tower === tower).length;
  const tgt = tower.nextSeat(k);
  const T = 0.5 + Math.min(0.3, v3.dist(start, tgt) * 0.04);
  const g = 14;
  const vel = [(tgt[0] - start[0]) / T, (tgt[1] - start[1]) / T + 0.5 * g * T, (tgt[2] - start[2]) / T];
  flying.push({ fl, variant: rnd() < 0.5 ? 1 : 0, p: start, v: vel, t: 0, T, g, tower, k, m: M4.create(), spin: rnd() * TAU, sv: rr(-8, 8), kind: 'toTower' });
  FX.burst(start, 6, [fl.col, 0xffffff], { speed: 1.2, size: 0.05, life: 0.5 });
  G.sfx('whoosh');
}
function mouthPos(a) { return V.partPoint(a.rig, 'head', -0.5, a.rig.headY + 4, 13); }
function stepFlying(dt) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.t += dt;
    f.v[1] -= f.g * dt;
    let tgt = null;
    if (f.kind === 'toTower') {
      if (f.tower !== tower && !deliveries.includes(f.tower)) { flying.splice(i, 1); continue; }
      const ahead = flying.filter(o => o.tower === f.tower && o.kind === 'toTower' && o.t > f.t).length;
      tgt = f.tower.nextSeat(ahead);
    } else if (f.kind === 'toMouth') {
      tgt = mouthPos(f.animal);
    }
    const left = Math.max(0.0001, f.T - f.t);
    if (tgt) {
      const want = [(tgt[0] - f.p[0]) / left, 0, (tgt[2] - f.p[2]) / left];
      const blend = Math.min(1, dt * (f.t / f.T > 0.5 ? 14 : 3));
      f.v[0] += (want[0] - f.v[0]) * blend; f.v[2] += (want[2] - f.v[2]) * blend;
      if (f.t / f.T > 0.7 || f.kind === 'toMouth') { const wy = (tgt[1] - f.p[1]) / left; f.v[1] += (wy - f.v[1]) * blend; }
    }
    for (let k = 0; k < 3; k++) f.p[k] += f.v[k] * dt;
    f.spin += f.sv * dt;
    const s = (f.scale || 1) * (f.kind === 'toMouth' ? Math.max(0.2, 1 - f.t / f.T * 0.7) : 1);
    M4.compose(f.m, f.p[0], f.p[1] - 0.1 * s, f.p[2], Math.sin(f.t * 9) * 0.25, f.spin, Math.cos(f.t * 7) * 0.25, s, s, s);
    if (f.t >= f.T) {
      flying.splice(i, 1);
      if (f.kind === 'toTower') landScoop(f);
      else chomp(f);
    }
  }
}
function landScoop(f) {
  const tw = f.tower;
  tw.addScoop(f.fl, f.variant, f.v.map(x => x * 0.02));
  const n = tw.n;
  const top = tw.topInfo().pos;
  FX.burst(top, 10, [f.fl.col, f.fl.dark, 0xffffff], { speed: 2.2, size: 0.06, life: 0.8 });
  FX.sparkle(top, 4 + Math.min(10, n));
  G.sfx('pop', Math.min(10, n - 1));
  if (tw === tower) {
    girl.squash.kick(-1.2);
    girl.faceT = 0.8; girl.face = ['happy', 'open'];
    for (const s of SEATS) if (s.a && s.a.state === 'wait') reactScoop(s.a, f.fl, n);
    for (const a of residents) if (rnd() < 0.35 && a.onGround) { a.squash.kick(-1.5); a.vel[1] = 2.2; a.onGround = false; }
    if (n % 5 === 0) { FX.confetti(v3.add(top, [0, 1.5, 0]), 30, 3); G.sfx('tada'); }
    if (n === 10 || n === 20 || n === 30 || n === 50) bigRainbow();
  }
}

/* ============================== delivery ============================== */
function target() {
  for (const s of SEATS) if (s.a && s.a.state === 'wait') return s;
  return null;
}
function pawPos(a) {
  // held up in the left paw, off to the side so the face stays visible
  return V.partPoint(a.rig, 'armL', 10.5, 4, 4);
}
function deliver() {
  if (!tower) return;
  const seat = target();
  if (!seat || tower.n === 0) {
    girl.vy = 2.2; girl.squash.kick(-1.5);
    FX.sparkle(girlHand(), 8);
    G.sfx('boing');
    if (tower.n === 0) for (const s of SEATS) if (s.a && s.a.state === 'wait') { s.a.squash.kick(-1.2); s.a.bubble = 1.5; }
    return;
  }
  const a = seat.a;
  const tw = tower;
  tw.holder = null; tw.base.free = true;
  const dest = pawPos(a);
  const start = tw.base.pos.slice();
  const T = 0.85 + Math.min(0.5, tw.n * 0.02);
  const g = 9;
  tw.base.vel = [(dest[0] - start[0]) / T, (dest[1] - start[1]) / T + 0.5 * g * T, (dest[2] - start[2]) / T];
  tw.flight = { t: 0, T, g, a };
  a.state = 'catch'; a.t = 0; a.tower = tw;
  deliveries.push(tw);
  girl.throwT = 0.6; girl.armR.kick(-14);
  G.sfx('throw');
  FX.sparkle(start, 14);
  tower = null;
  newTower();
  G.served++;
}
function stepDeliveries(dt) {
  for (let i = deliveries.length - 1; i >= 0; i--) {
    const tw = deliveries[i];
    const b = tw.base;
    if (tw.flight) {
      const f = tw.flight;
      f.t += dt;
      b.vel[1] -= f.g * dt;
      const dest = pawPos(f.a);
      const left = Math.max(0.001, f.T - f.t);
      if (f.t / f.T > 0.6) for (let k = 0; k < 3; k++) { const want = (dest[k] - b.pos[k]) / left; b.vel[k] += (want - b.vel[k]) * Math.min(1, dt * 10); }
      for (let k = 0; k < 3; k++) b.pos[k] += b.vel[k] * dt;
      b.spin += dt * 2;
      if (f.t >= f.T) {
        tw.flight = null; b.free = false; tw.holder = f.a; b.vel = [0, 0, 0];
        f.a.state = 'hold'; f.a.t = 0;
        G.sfx('catch');
        FX.sparkle(dest, 12);
        f.a.squash.kick(-2);
      }
    } else if (tw.holder) {
      const p = pawPos(tw.holder);
      const np = [p[0], p[1] - 0.2 * tw.coneScale, p[2]];
      b.vel = [(np[0] - b.pos[0]) / Math.max(dt, 1e-3), 0, (np[2] - b.pos[2]) / Math.max(dt, 1e-3)];
      b.pos = np;
    }
    tw.step(dt, envSim);
    if (tw.done) { deliveries.splice(i, 1); tw.dispose(G); }
  }
}

/* ---------------- eating ---------------- */
function chomp(f) {
  const a = f.animal;
  const mp = mouthPos(a);
  const col = f.fl ? f.fl.col : 0xf4b45f;
  FX.burst(mp, 12, [col, V.mixHex(col, 0xffffff, 0.4), 0xffffff], { speed: 1.8, size: 0.05, life: 0.7 });
  G.sfx(f.fl ? 'chomp' : 'crunch');
  a.face = ['happy', 'chomp']; a.faceT = 0.18;
  a.squash.kick(-1.4);
  if (f.fl) {
    if (a.stains.length < 40) {
      const hy = a.rig.headY;
      for (let k = 0; k < 2; k++) a.stains.push({ x: rr(-6, 5), y: hy + rr(0, 4), z: rr(11.2, 12.2), col, s: rr(0.6, 1.1) });
    }
    if (f.fl.name === a.fav) { FX.hearts(v3.add(mp, [0, 0.5, 0]), 3); a.face = ['heart', 'chomp']; a.faceT = 0.5; a.mood = 1; }
    a.excite = Math.min(1, a.excite + 0.08);
  }
}
function stepEating(a, dt) {
  const tw = a.tower;
  if (!tw) return;
  a.eatT -= dt;
  const busy = flying.some(f => f.animal === a);
  if (a.eatT <= 0 && !busy) {
    const n = tw.n;
    if (n > 0) {
      const nd = tw.removeTop();
      a.eatT = Math.max(0.09, Math.min(0.45, 3.2 / (n + 4)));
      flying.push({ kind: 'toMouth', animal: a, fl: nd.fl, variant: nd.variant, p: nd.pos.slice(), v: [0, 1.2, 0], t: 0, T: 0.22, g: 0, m: M4.create(), spin: nd.spin, sv: 4, scale: nd.scale * 0.9 });
      if (n === 1 && tw.cherry.on) { tw.cherry.on = false; FX.burst(mouthPos(a), 6, [0xe8304a, 0xffffff], { speed: 1.2, size: 0.05 }); }
    } else if (!tw.coneEaten) {
      tw.coneBites = (tw.coneBites || 0) + 1;
      a.eatT = 0.28;
      tw.coneScale *= 0.72; tw.coneScaleV = 0;
      chomp({ animal: a, fl: null });
      FX.burst(mouthPos(a), 8, [0xf4b45f, 0xd9893e], { speed: 1.4, size: 0.05 });
      if (tw.coneBites >= 3) { tw.coneEaten = true; tw.done = true; a.tower = null; startCelebrate(a, tw); }
    }
  }
}
function startCelebrate(a, tw) {
  a.state = 'party'; a.t = 0;
  const n = tw.maxN || 1;
  const hp = V.partPoint(a.rig, 'head', 0, a.rig.headY + 10, 0);
  FX.hearts(hp, Math.min(14, 4 + n));
  FX.confetti(v3.add(hp, [0, 2.2, 0]), Math.min(140, 30 + n * 6), 4 + Math.min(6, n * 0.2));
  G.sfx('fanfare'); G.sfx('yay', a.A.voice);
  if (n >= 6) bigRainbow();
  for (let i = 0; i < Math.min(12, 2 + Math.floor(n / 2)); i++) {
    for (let k = 0; k < 20; k++) {
      const x = a.pos[0] + rr(-4, 4), z = a.pos[2] + rr(-3, 3);
      if (okSpot(x, z)) { setTimeout(() => { addFlower(x, z, Math.floor(rnd() * FLOWER_TYPES.length), true); FX.sparkle([x, 0.3, z], 3); }, 300 + i * 160); break; }
    }
  }
  for (const r of residents) { r.squash.kick(-1.6); if (r.onGround) { r.vel[1] = 2.8; r.onGround = false; } r.cheer = 1.5; }
  girl.cheerT = 1.6; girl.vy = 2.6;
}
function bigRainbow() {
  const cols = [0xff6b8b, 0xffa94d, 0xffe066, 0x69db7c, 0x4dabf7, 0xb197fc];
  const c = [-1.5, 0, -7];
  for (let band = 0; band < 6; band++) {
    const R0 = 9.5 - band * 0.55;
    for (let k = 0; k <= 40; k++) {
      const a = Math.PI * k / 40;
      setTimeout(() => {
        FX.spawn({ p: [c[0] + Math.cos(a) * R0, c[1] + Math.sin(a) * R0 * 0.9 + 1, c[2] - Math.cos(a) * 1.5], v: [0, 0, 0], r: [0, 0, 0], av: [0, 0, 0], s: 0.5, col: cols[band], life: 2.6 + rnd() * 0.6, g: 0, drag: 0, emis: 0.55, bounce: 0, shrink: true });
      }, k * 18 + band * 30);
    }
  }
}
function reactScoop(a, fl, n) {
  a.excite = Math.min(1, 0.15 + n * 0.08);
  a.squash.kick(-1.2 - Math.min(2, n * 0.1));
  if (fl.name === a.fav) {
    a.face = ['heart', 'open']; a.faceT = 1.1;
    FX.hearts(V.partPoint(a.rig, 'head', 0, a.rig.headY + 12, 0), 2);
    if (a.onGround) { a.vel[1] = 2.6; a.onGround = false; }
    a.armL.kick(-12); a.armR.kick(-12);
    G.sfx('yay', a.A.voice * 1.2);
  } else {
    a.face = ['happy', 'open']; a.faceT = 0.6;
    if (rnd() < 0.5) G.sfx('voice', a.A.voice);
  }
}

/* ============================== ambient life ============================== */
const butterflies = [0xff9fd0, 0xffd43b, 0x9fd8ff, 0xc49af0].map(c => ({ mesh: V.buildButterfly(R, c), p: [rr(-8, 6), 1.5, rr(-4, 6)], v: [0, 0, 0], t: rnd() * 10, home: [rr(-9, 7), rr(0.6, 2.2), rr(-5, 7)], m: M4.create(), mw: [M4.create(), M4.create()], scared: 0 }));
const birdMesh = (() => {
  const body = new V.VoxModel(); body.box(-1, 0, -3, 1, 2, 3, 0x5aa9e6, 1); body.box(-1, 1, 3, 1, 2, 4, 0xffffff, 0); body.set(0, 1, 5, 0xffa94d, 1); body.set(-1, 2, 3, 0x222222, 1); body.set(1, 2, 3, 0x222222, 1);
  const wing = new V.VoxModel(); wing.box(0, 0, -2, 5, 0, 1, 0x7cc0f0, 0);
  return { body: R.mesh(body.toMesh({ size: 0.07, pivot: [0, 1, 0], mats: V.MATS })), wing: R.mesh(wing.toMesh({ size: 0.07, pivot: [0, 0, 0], mats: V.MATS })) };
})();
const birds = [];
function spawnBird(from) {
  const dir = rnd() < 0.5 ? 1 : -1;
  const p = from ? from.slice() : [dir > 0 ? -25 : 20, rr(7, 11), rr(-14, -6)];
  birds.push({ p, v: [dir * rr(3, 4.5), from ? 2.5 : 0, rr(-0.5, 0.5)], t: 0, m: M4.create(), mw: [M4.create(), M4.create()], life: 14 });
}
let birdT = 6;

/* ============================== environment ============================== */
const envSim = { windVec: [0, 0, 0], meltRate: 1 / 110, dripRate: 1 };
let gust = 0, gustT = 8, gustDir = [1, 0, 0.35];
const cloudOff = [0, 0];
function stepEnv(dt) {
  const t = G.time;
  gustT -= dt;
  if (gustT <= 0) { gustT = rr(9, 18); gust = 1; const a = rr(-0.5, 0.7); gustDir = [Math.cos(a), 0, Math.sin(a)]; G.sfx('leaf'); }
  gust = Math.max(0, gust - dt * 0.25);
  const base = 0.35 + 0.25 * V.noise1(t * 0.13, 3);
  const gs = Math.sin(Math.min(1, gust) * Math.PI) * 1.2;
  const strength = base + gs;
  envSim.windVec = [gustDir[0] * strength * 0.12, 0, gustDir[2] * strength * 0.12];
  const e = R.env;
  e.wind[0] = gustDir[0] * (0.05 + strength * 0.06); e.wind[2] = gustDir[2] * (0.05 + strength * 0.06);
  e.wind[1] = gs * 0.6; e.wind[3] = t * (1.6 + strength);
  G.audio.setWind(Math.min(1, gs * 0.6));
  if (gs > 0.4 && rnd() < dt * 12 * gs) {
    const tr = W.trees[Math.floor(rnd() * 2)];
    FX.spawn({ p: [tr.x + rr(-2, 2), tr.cy + rr(-1, 1.5), tr.z + rr(-2, 2)], v: [gustDir[0] * 3, rr(-0.3, 0.6), gustDir[2] * 3], s: 0.1, col: rnd() < 0.5 ? 0x6cb85c : 0x9cc552, life: 5, g: 0.5, drag: 0.7, flat: true, flutter: rnd() * 6 });
  }
  const az = 0.86 + Math.sin(t * 0.021) * 0.12, elv = 0.98 + Math.sin(t * 0.017 + 1) * 0.05;
  e.sunDir = v3.norm([Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)]);
  cloudOff[0] += (e.wind[0] * 0.6 + 0.01) * dt * 0.5; cloudOff[1] += (e.wind[2] * 0.6 + 0.004) * dt * 0.5;
  e.cloud[0] = cloudOff[0]; e.cloud[1] = cloudOff[1];
  const warm = 0.5 + 0.5 * Math.sin(t * 0.03);
  e.sunCol = [0.60 + warm * 0.03, 0.57 + warm * 0.01, 0.50 - warm * 0.02];
  e.glare[3] = t;
  for (const c of W.clouds) {
    c.x += (0.25 + e.wind[0] * 4) * dt + c.vx * dt;
    c.vx *= Math.exp(-dt);
    if (c.x > 95) c.x -= 160;
    c.puff = Math.max(0, c.puff - dt * 1.5);
  }
}

/* ============================== camera ============================== */
const CAM = { az: 20, el: 25, dist: 17.2, fov: 30, tx: -0.9, ty: 3.15, tz: 1.6 };
R.env.curve = [-1, 1, 0.1, 6];
if (QS.get('cam')) { const c = QS.get('cam').split(',').map(Number); ['az', 'el', 'dist', 'fov', 'tx', 'ty', 'tz'].forEach((k, i) => { if (!isNaN(c[i])) CAM[k] = c[i]; }); }
if (QS.get('curve')) { const c = QS.get('curve').split(',').map(Number); R.env.curve = [c[0], c[1], c[2], c[3]]; }
const cam = { zoom: 1, zv: 0, eye: [0, 0, 0], tgt: [0, 0, 0] };
function camSetup(zoom, w, h) {
  const az = CAM.az * Math.PI / 180 + Math.sin(G.time * 0.05) * 0.012, el = CAM.el * Math.PI / 180;
  const z = zoom;
  const tgt = [CAM.tx + (z - 1) * 0.6, CAM.ty + (z - 1) * 3.6, CAM.tz - (z - 1) * 0.4];
  const d = CAM.dist * (1 + (z - 1) * 0.92);
  const eye = [tgt[0] - Math.sin(az) * Math.cos(el) * d, tgt[1] + Math.sin(el) * d, tgt[2] + Math.cos(az) * Math.cos(el) * d];
  const aspect = w / h;
  const fovy = 2 * Math.atan(Math.tan(CAM.fov * Math.PI / 360) * 1.5 / Math.max(1.25, Math.min(aspect, 2.1)));
  return { eye, tgt, fovy, aspect };
}
function towerTops() {
  const out = [];
  if (tower) out.push(tower.topInfo().pos);
  for (const tw of deliveries) out.push(tw.topInfo().pos);
  for (const f of flying) if (f.kind === 'toTower') out.push(f.p);
  return out;
}
const zvp = M4.create(), zpr = M4.create(), zvw = M4.create();
function desiredZoom(w, h) {
  const tops = towerTops();
  if (!tops.length) return 1;
  const fits = z => {
    const c = camSetup(z, w, h);
    M4.lookAt(zvw, c.eye, c.tgt, [0, 1, 0]); M4.perspective(zpr, c.fovy, c.aspect, 0.5, 400); M4.mul(zvp, zpr, zvw);
    for (const p of tops) { const q = M4.project(zvp, [p[0], p[1] + 0.8, p[2]]); if (q[1] > 0.84) return false; }
    return true;
  };
  if (fits(1)) return 1;
  let lo = 1, hi = 4.5;
  for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return hi;
}

/* ============================== HUD ============================== */
const hud = { btns: [], star: null, vp: M4.create(), W: 1, H: 1, pos: [0, 0, 0], sun: v3.norm([0.35, 0.7, 0.62]) };
const miniCone = (() => {
  const m = new V.VoxModel();
  for (let y = 0; y <= 14; y++) { const r = 1 + y * 0.36; for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) { const d = Math.hypot(x + 0.5, z + 0.5); if (d <= r && d > r - 2.2) m.set(x, y, z, ((x + y * 2 + z) % 4 === 0) ? 0xd9893e : 0xf4b45f, 6); } }
  return R.mesh(m.toMesh({ size: V.VS, pivot: [0, 14, 0], mats: V.MATS }));
})();
const plateMesh = (() => {
  const m = new V.VoxModel();
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) { const d = Math.hypot(x + 0.5, z + 0.5); if (d <= 6.1) { m.set(x, 0, z, d > 5.2 ? 0xf2e6d8 : 0xfffaf2, 7); if (d <= 5.3) m.set(x, 1, z, 0xffffff, 7); } }
  return R.mesh(m.toMesh({ size: 0.1, pivot: [0, 0, 0], mats: V.MATS }));
})();
const bigStar = V.buildBigStar(R);
for (let i = 0; i < 6; i++) hud.btns.push({ i, x: 0, y: 0, r: 50, sq: new V.Spring(220, 12, 1), tilt: new V.Spring(120, 9, 0), m: M4.create(), mc: M4.create(), mp: M4.create(), pulse: 0 });
hud.star = { x: 0, y: 0, r: 70, sq: new V.Spring(220, 10, 1), spin: new V.Spring(30, 4, 0), m: M4.create(), mp: M4.create(), pulse: 0, glow: 0 };
function layoutHud(Wc, Hc) {
  hud.W = Wc; hud.H = Hc;
  // flavour buttons: a column along the left edge (the concept's least important strip)
  const B = V.clamp(Math.min(Hc * 0.128, Wc * 0.09), 52, 118);
  const top = Hc * 0.13, span = Hc * 0.86 - top;
  for (const b of hud.btns) { b.r = B * 0.52; b.x = B * 0.72; b.y = top + span * (b.i / 5); }
  const s = hud.star; s.r = B * 0.85; s.x = Wc - B * 1.0; s.y = Hc - B * 1.0;
  M4.ortho(hud.vp, 0, Wc, 0, Hc, -4000, 4000);
  hud.pos = [Wc / 2, Hc / 2, 4000];
}
function hudItems(out) {
  const t = G.time;
  for (const b of hud.btns) {
    const sq = b.sq.x, R0 = b.r;
    const bob = Math.sin(t * 2.2 + b.i * 0.9) * R0 * 0.05 + b.pulse * Math.abs(Math.sin(t * 7)) * R0 * 0.25;
    const yUp = hud.H - b.y;
    const s = R0 / 0.42 * 0.5;
    M4.compose(b.mp, b.x, yUp - R0 * 0.02, -R0 * 3, Math.PI / 2 - 0.12, 0, 0, s * 1.02, s, s * 1.02);
    const fc = V.rgb(V.mixHex(V.FLAVORS[b.i].col, 0xffffff, 0.45));
    out.push({ mesh: plateMesh, model: b.mp, tint: [fc[0], fc[1], fc[2], 0.55] });
    const ry = Math.sin(t * 0.9 + b.i) * 0.5 + b.tilt.x;
    const ss = s * 0.78 * (0.92 + b.pulse * 0.1);
    const yy = yUp + bob - R0 * 0.02 + (1 - sq) * -R0 * 0.3;
    M4.compose(b.m, b.x, yy, 0, 0.32, ry, Math.sin(t * 1.7 + b.i) * 0.08, ss / Math.sqrt(sq), ss * sq, ss / Math.sqrt(sq));
    out.push({ mesh: G.scoopMesh[b.i][1], model: b.m });
    M4.compose(b.mc, b.x, yy, 0, 0.32, ry, 0, ss * 0.75, ss * 0.75 * sq, ss * 0.75);
    out.push({ mesh: miniCone, model: b.mc });
  }
  const s = hud.star, yUp = hud.H - s.y;
  const ready = tower && tower.n > 0 && target();
  s.glow += ((ready ? 1 : 0) - s.glow) * Math.min(1, G.dt * 4);
  const sc = s.r * 1.55 * s.sq.x * (1 + s.glow * 0.06 * Math.sin(t * 6) + s.pulse * 0.12 * Math.abs(Math.sin(t * 7)));
  M4.compose(s.mp, s.x, yUp, -s.r * 3, Math.PI / 2 - 0.12, 0, 0, s.r / 0.6 * 1.05, s.r / 0.6, s.r / 0.6 * 1.05);
  out.push({ mesh: plateMesh, model: s.mp, tint: [1.0, 0.95, 0.75, 0.5] });
  M4.compose(s.m, s.x, yUp + Math.sin(t * 2.6) * s.r * 0.05, 0, 0.12, Math.sin(t * 1.3) * 0.35 + s.spin.x, Math.sin(t * 1.1) * 0.12, sc, sc, sc * 1.3);
  out.push({ mesh: bigStar, model: s.m, tint: ready ? [1, 1, 1, 0] : [0.95, 0.93, 0.86, 0.3] });
  if (ready && rnd() < G.dt * 6) FX.spawn({ hud: true, p: [s.x + rr(-s.r, s.r), yUp + rr(-s.r, s.r), 50], v: [rr(-40, 40), rr(30, 90), 0], s: rr(8, 14), col: rnd() < 0.5 ? 0xfff3a0 : 0xffffff, life: 0.8, g: 0, drag: 1, kind: 'star', emis: 0.9 });
}

/* ============================== input ============================== */
const ptr = { down: false, x: 0, y: 0, mode: null, id: null, lastSpark: 0, obj: null };
function projInv(x, y, z) {
  const m = R.invVP;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
}
function toWorldRay(px, py) {
  const nx = (px / hud.W) * 2 - 1, ny = 1 - (py / hud.H) * 2;
  const p0 = projInv(nx, ny, -1), p1 = projInv(nx, ny, 1);
  return { o: p0, d: v3.norm(v3.sub(p1, p0)) };
}
function toScreen(p) { const q = M4.project(R.vp, p); return [(q[0] * 0.5 + 0.5) * hud.W, (0.5 - q[1] * 0.5) * hud.H, q[3]]; }
function pixelsPerUnit(p) { const a = toScreen(p), b = toScreen([p[0], p[1] + 1, p[2]]); return Math.abs(a[1] - b[1]); }
function rayPlaneY(ray, y) { const t = (y - ray.o[1]) / ray.d[1]; return t > 0 ? v3.add(ray.o, v3.scale(ray.d, t)) : null; }
function rayPlaneFacing(ray, p) {
  const n = v3.norm(v3.sub(R.camPos, p));
  const t = v3.dot(v3.sub(p, ray.o), n) / v3.dot(ray.d, n);
  return v3.add(ray.o, v3.scale(ray.d, t));
}
function hitTest(x, y) {
  for (const b of hud.btns) if (Math.hypot(x - b.x, y - b.y) < b.r * 1.25) return { kind: 'flavor', b };
  const s = hud.star; if (Math.hypot(x - s.x, y - s.y) < s.r * 1.25) return { kind: 'star' };
  const cands = [];
  const add = (kind, p, rad, o) => { const q = toScreen(p); if (q[2] <= 0) return; const d = Math.hypot(q[0] - x, q[1] - y); const rpx = rad * pixelsPerUnit(p); if (d < rpx) cands.push(Object.assign({ kind, d: d / rpx, depth: q[2] }, o)); };
  if (tower) {
    tower.nodes.forEach((nd, i) => add('tower', v3.add(nd.pos, v3.scale(nd.up, 0.22 * nd.scale)), 0.55 * nd.scale + 0.15, { node: i, tw: tower }));
    add('tower', [tower.base.pos[0], tower.base.pos[1] + 0.6, tower.base.pos[2]], 0.5, { node: -1, tw: tower });
  }
  for (const s2 of SEATS) if (s2.a) add('animal', V.partPoint(s2.a.rig, 'head', 0, s2.a.rig.headY + 8, 0), 1.0, { a: s2.a });
  for (const a of residents) add('animal', V.partPoint(a.rig, 'head', 0, a.rig.headY + 8, 0), 1.0, { a });
  add('girl', V.partPoint(girl.rig, 'head', 0, girl.rig.headY + 8, 0), 0.75, {});
  add('girl', V.partPoint(girl.rig, 'body', 0, 16, 0), 0.6, {});
  for (const t of G.tubs) add('tub', t.pos, 0.32, { fl: t.fl });
  for (const c of W.clouds) add('cloud', [c.x + 1, c.y + 2, c.z], c.R * 1.6, { c });
  W.trees.forEach((t, i) => { if (i < 2) add('tree', [t.x, t.cy, t.z], t.R * 1.1, { t }); });
  for (const b of butterflies) add('butterfly', b.p, 0.6, { b });
  if (!cands.length) return null;
  const strong = cands.filter(c => c.d < 0.7);
  if (strong.length) { strong.sort((a, b) => a.depth - b.depth); return strong[0]; }
  cands.sort((a, b) => a.d - b.d);
  return cands[0];
}
function onDown(e) {
  e.preventDefault();
  G.audio.unlock();
  G.idle = 0;
  const x = e.clientX, y = e.clientY;
  ptr.down = true; ptr.x = x; ptr.y = y; ptr.id = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
  const h = hitTest(x, y);
  ptr.mode = h ? h.kind : 'world';
  ptr.obj = h;
  switch (ptr.mode) {
    case 'flavor': {
      const b = h.b; b.sq.kick(-6); b.tilt.kick(rr(-6, 6));
      launchScoop(b.i);
      G.sfx('press', b.i);
      FX.burst([b.x, hud.H - b.y, 100], 8, [V.FLAVORS[b.i].col, 0xffffff], { hud: true, speed: 260, size: 10, life: 0.6, g: 600, up: 0.6, lift: 120 });
      break;
    }
    case 'star':
      hud.star.sq.kick(-6); hud.star.spin.kick(30);
      FX.sparkle([hud.star.x, hud.H - hud.star.y, 100], 14, { hud: true, speed: 300, size: 14 });
      G.sfx('sparkle');
      deliver();
      break;
    case 'tower': {
      const tw = h.tw;
      if (tw.n) {
        const ni = Math.min(Math.max(0, h.node), tw.n - 1);
        tw.grab = { node: ni, target: tw.nodes[ni].pos.slice() };
        for (const n2 of tw.nodes) { n2.sqv -= 1.5; n2.wob += 0.02; }
      }
      tw.coneSq.kick(-1.5);
      G.sfx('boing');
      break;
    }
    case 'animal': pokeAnimal(h.a); break;
    case 'girl': pokeGirl(); break;
    case 'tub': launchScoop(h.fl); G.sfx('press', h.fl); break;
    case 'cloud': h.c.vx += rr(-6, 6); h.c.puff = 1; FX.sparkle([h.c.x, h.c.y + 2, h.c.z], 10, { size: 0.6, speed: 6 }); G.sfx('boing'); break;
    case 'tree': shakeTree(h.t); break;
    case 'butterfly': h.b.scared = 2; G.sfx('sparkle'); break;
    default: {
      const ray = toWorldRay(x, y);
      const gp = rayPlaneY(ray, 0);
      if (gp && v3.dist(gp, R.camPos) < 60) groundTap(gp);
      else {
        const sp = v3.add(ray.o, v3.scale(ray.d, 30));
        FX.sparkle(sp, 12, { size: 0.5, speed: 6 });
        G.sfx('sparkle');
        if (rnd() < 0.5) spawnBird([sp[0] - 10, sp[1], sp[2]]);
      }
    }
  }
}
function onMove(e) {
  if (!ptr.down || e.pointerId !== ptr.id) return;
  e.preventDefault();
  const x = e.clientX, y = e.clientY;
  ptr.x = x; ptr.y = y;
  G.idle = 0;
  const ray = toWorldRay(x, y);
  if (ptr.mode === 'tower' && ptr.obj.tw.grab) {
    const tw = ptr.obj.tw, nd = tw.nodes[tw.grab.node];
    if (nd) tw.grab.target = rayPlaneFacing(ray, nd.pos);
  } else if (ptr.mode === 'animal') {
    const a = ptr.obj.a;
    a.petT = 0.5;
    if (G.time - (a.lastPet || 0) > 0.25) { a.lastPet = G.time; FX.hearts(V.partPoint(a.rig, 'head', 0, a.rig.headY + 14, 0), 1, { size: 0.16 }); if (rnd() < 0.3) G.sfx('voice', a.A.voice * 1.1); }
  } else if (ptr.mode === 'flavor' || ptr.mode === 'star') {
    if (G.time - ptr.lastSpark > 0.04) { ptr.lastSpark = G.time; FX.sparkle([x, hud.H - y, 120], 2, { hud: true, speed: 80, size: 10 }); }
  } else if (G.time - ptr.lastSpark > 0.035) {
    ptr.lastSpark = G.time;
    const gp = rayPlaneY(ray, 0.3);
    const p = gp && v3.dist(gp, R.camPos) < 40 ? gp : v3.add(ray.o, v3.scale(ray.d, 20));
    FX.sparkle(p, 2, { size: 0.08, speed: 1.0, cols: [0xffffff, 0xffe066, 0xff9fd0, 0x9fe3ff] });
    if (gp) for (const f of flowers) if (Math.hypot(f.x - gp[0], f.z - gp[2]) < 0.7) { if (f.wig < 0.3) G.sfx('tick'); f.wig = 1; }
  }
}
function onUp(e) {
  if (e.pointerId !== ptr.id) return;
  ptr.down = false;
  if (ptr.mode === 'tower' && ptr.obj && ptr.obj.tw && ptr.obj.tw.grab) { const tw = ptr.obj.tw; tw.grab = null; G.sfx('boing'); for (const n2 of tw.nodes) n2.wob += 0.02; }
  ptr.mode = null; ptr.obj = null;
}
canvas.addEventListener('pointerdown', onDown, { passive: false });
['touchend', 'click'].forEach(t => window.addEventListener(t, () => G.audio.unlock(), { passive: true }));
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', onUp);
['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

function pokeGirl() {
  girl.vy = 3.0; girl.squash.kick(-2); girl.face = ['happy', 'open']; girl.faceT = 1.0; girl.cheerT = 0.9;
  G.sfx('giggle');
  FX.hearts(V.partPoint(girl.rig, 'head', 0, girl.rig.headY + 16, 0), 2, { size: 0.18 });
  if (tower) for (const nd of tower.nodes) { nd.sqv -= 2; nd.wob += 0.02; }
}
function pokeAnimal(a) {
  a.squash.kick(-2.2); a.face = ['happy', 'open']; a.faceT = 0.9;
  if (a.onGround) { a.vel[1] = 2.4; a.onGround = false; }
  a.earL.kick(rr(8, 14)); a.earR.kick(-rr(8, 14)); a.tail.kick(rr(-10, 10));
  a.armL.kick(-8); a.armR.kick(-8);
  if (a.state === 'roam') a.spinV += (rnd() < 0.5 ? -1 : 1) * 8;
  G.sfx('voice', a.A.voice);
  FX.hearts(V.partPoint(a.rig, 'head', 0, a.rig.headY + 14, 0), 2, { size: 0.18 });
  a.bubble = 2.0;
}
function shakeTree(t) {
  t.shake = 1;
  G.sfx('leaf');
  for (let i = 0; i < 18; i++) FX.spawn({ p: [t.x + rr(-t.R, t.R), t.cy + rr(-t.R * 0.5, t.R * 0.6), t.z + rr(-t.R, t.R)], v: [rr(-1, 1), rr(0, 1), rr(-1, 1)], s: 0.12, col: rnd() < 0.5 ? 0x5aa957 : 0x8dbb47, life: 4, g: 1.2, drag: 1, flat: true, flutter: rnd() * 6 });
  if (rnd() < 0.6) {
    FX.spawn({ p: [t.x + rr(-1, 1), t.cy - 0.5, t.z + rr(0, 1.5)], v: [rr(-0.5, 0.5), 0, rr(0, 1)], s: 0.22, col: 0xff4a5a, life: 6, g: 9.8, drag: 0.2, emis: 0.05, bounce: 0.55 });
    setTimeout(() => G.sfx('boing'), 500);
  }
  if (rnd() < 0.5) spawnBird([t.x, t.cy + 1, t.z]);
}
function groundTap(p) {
  FX.burst([p[0], 0.05, p[2]], 6, [0x9fd65a, 0xc6ea7a, 0xffffff], { speed: 1.4, size: 0.06, life: 0.6 });
  if (okSpot(p[0], p[2])) { addFlower(p[0], p[2], Math.floor(rnd() * FLOWER_TYPES.length), true); G.sfx('bloom'); }
  else { FX.sparkle([p[0], 0.2, p[2]], 6); G.sfx('tick'); }
  for (const f of flowers) if (Math.hypot(f.x - p[0], f.z - p[2]) < 1.2) f.wig = 1;
  for (const b of butterflies) if (Math.hypot(b.p[0] - p[0], b.p[2] - p[2]) < 2) b.scared = 1.5;
}

/* ============================== character updates ============================== */
function updateGirl(dt) {
  const g = girl, r = g.rig, P = r.parts, t = G.time;
  g.vy -= 14 * dt; g.y += g.vy * dt;
  if (g.y <= 0) { if (g.vy < -2) { g.squash.kick(-2.5); FX.burst([g.pos[0], 0.05, g.pos[2]], 5, [0xe9d7b8], { speed: 1, size: 0.06, life: 0.5 }); } g.y = 0; g.vy = 0; }
  g.squash.step(dt);
  const sq = V.clamp(g.squash.x, 0.6, 1.4);
  let tl = [0, 0];
  if (tower && tower.n) tl = tower.nodes[tower.n - 1].tilt;
  g.lean[0] += (-tl[0] * 0.25 - g.lean[0]) * Math.min(1, dt * 3);
  g.lean[1] += (-tl[1] * 0.25 - g.lean[1]) * Math.min(1, dt * 3);
  const breath = Math.sin(t * 2.1) * 0.5 + 0.5;
  const yawT = g.cheerT > 0 ? 0.35 : 1.15;
  g.yaw += (yawT - g.yaw) * Math.min(1, dt * 3);
  M4.compose(g.m, g.pos[0], g.pos[1] + g.y, g.pos[2], 0, g.yaw, 0, GIRL_S / Math.sqrt(sq), GIRL_S * sq, GIRL_S / Math.sqrt(sq));
  P.body.rz = g.lean[0] * 0.6 + Math.sin(t * 1.3) * 0.02; P.body.rx = g.lean[1] * 0.6;
  P.body.sy = 1 + breath * 0.015; P.body.sx = 1 - breath * 0.008;
  // she mostly smiles at the player, glancing at the tower and the customers now and then
  g.lookT = (g.lookT || 0) - dt;
  if (g.lookT <= 0) { g.lookMode = rnd() < 0.78 ? 'cam' : (rnd() < 0.6 ? 'tower' : 'cust'); g.lookT = g.lookMode === 'cam' ? rr(2.5, 5) : rr(0.8, 1.6); }
  let lookP = R.camPos;
  if (g.lookMode === 'tower' && tower && tower.n > 1) lookP = tower.topInfo().pos;
  else if (g.lookMode === 'cust') { const s = target(); if (s && s.a) lookP = V.partPoint(s.a.rig, 'head', 0, s.a.rig.headY + 6, 0); }
  const hp = V.partPoint(r, 'head', 0, r.headY + 6, 0);
  const d = v3.sub(lookP, hp);
  const yawL = Math.atan2(d[0], d[2]) - g.yaw, pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2]));
  g.lookS[0].t = V.clamp(Math.atan2(Math.sin(yawL), Math.cos(yawL)), -1.05, 1.05); g.lookS[1].t = V.clamp(pitch, -0.6, 0.3);
  if (g.cheerT > 0) { g.lookS[1].t = -0.15; }
  g.lookS[0].step(dt); g.lookS[1].step(dt);
  P.head.ry = g.lookS[0].x * 0.85; P.head.rx = g.lookS[1].x * 0.8 + Math.sin(t * 2.1) * 0.02; P.head.rz = Math.sin(t * 0.9) * 0.05 + g.lean[0] * 0.3;
  g.throwT = Math.max(0, g.throwT - dt); g.cheerT = Math.max(0, g.cheerT - dt);
  g.armR.t = g.throwT > 0 ? -2.6 : (g.cheerT > 0 && !tower ? -2.8 : -1.2 + breath * 0.04 + (tower ? -Math.min(0.25, tower.n * 0.012) : 0));
  g.armL.t = g.cheerT > 0 ? -2.7 + Math.sin(t * 14) * 0.25 : 0.12 + Math.sin(t * 1.7) * 0.05;
  g.armR.step(dt); g.armL.step(dt);
  P.armR.rx = g.armR.x; P.armR.rz = 0.15; P.armR.ry = 0.25;
  P.armL.rx = g.armL.x * 0.9; P.armL.rz = g.cheerT > 0 ? 0.6 : -0.12;
  P.legL.rx = Math.sin(t * 1.4) * 0.03; P.legR.rx = -Math.sin(t * 1.4) * 0.03;
  V.poseRig(r, g.m);
  const headNow = V.partPoint(r, 'head', 0, r.headY + 12, 0);
  const hv = g.prevHead ? v3.scale(v3.sub(headNow, g.prevHead), 1 / Math.max(dt, 1e-3)) : [0, 0, 0];
  g.prevHead = headNow;
  for (let k = 0; k < 2; k++) {
    const s = g.tails[k];
    const side = k === 0 ? -1 : 1;
    const fx = -hv[0] * 0.5 + envSim.windVec[0] * 6, fz = -hv[2] * 0.5 + envSim.windVec[2] * 6, fy = -hv[1] * 0.4;
    s[1] += (-60 * s[0] - 5 * s[1] + fz * 6 + fy * 4) * dt; s[0] += s[1] * dt;
    s[3] += (-60 * s[2] - 5 * s[3] + fx * 6 * side) * dt; s[2] += s[3] * dt;
    s[0] = V.clamp(s[0], -0.9, 0.9); s[2] = V.clamp(s[2], -0.9, 0.9);
    const p = P[k === 0 ? 'tailR' : 'tailL'];
    p.rx = s[0] + Math.sin(t * 2.3 + k) * 0.04; p.rz = side * (0.1 + s[2]);
  }
  g.blinkT -= dt; if (g.blinkT <= 0) { g.blink = 0.13; g.blinkT = rr(2, 5); }
  g.blink -= dt;
  g.faceT -= dt;
  let eyes = 'open', mouth = 'open';
  if (g.faceT > 0 && g.face) { eyes = g.face[0]; mouth = g.face[1]; }
  else if (tower && tower.n >= 6) { eyes = Math.sin(t * 0.7) > 0.6 ? 'happy' : 'open'; }
  else mouth = Math.sin(t * 0.5) > 0.3 ? 'smile' : 'open';
  if (g.blink > 0 && eyes === 'open') eyes = 'closed';
  V.setFace(r, eyes, mouth);
  V.poseRig(r, g.m);
  if (tower) {
    const h = girlHand();
    const np = [h[0], h[1] - 0.42 * tower.coneScale, h[2]];
    const b = tower.base;
    b.vel = v3.scale(v3.sub(np, b.pos), 1 / Math.max(dt, 1e-3));
    b.pos = np;
  }
}

function updateAnimal(a, dt, isResident) {
  const r = a.rig, P = r.parts, t = G.time + a.phase;
  a.t += dt;
  a.vel[1] -= 13 * dt;
  for (let k = 0; k < 3; k++) a.pos[k] += a.vel[k] * dt;
  const floorY = a.floorY || 0;
  if (a.pos[1] <= floorY) {
    if (!a.onGround && a.vel[1] < -1.5) { a.squash.kick(-2.4); FX.burst([a.pos[0], floorY + 0.03, a.pos[2]], 4, [0xeadbc0, 0xffffff], { speed: 0.8, size: 0.05, life: 0.4 }); }
    a.pos[1] = floorY; a.vel[1] = 0; a.onGround = true;
    a.vel[0] *= Math.exp(-12 * dt); a.vel[2] *= Math.exp(-12 * dt);
  }
  a.squash.step(dt);
  a.spinV *= Math.exp(-2 * dt); a.spin += a.spinV * dt;
  if (Math.abs(a.spinV) < 0.5) a.spin += (Math.round(a.spin / TAU) * TAU - a.spin) * Math.min(1, dt * 4);
  const seat = a.seat;
  switch (a.state) {
    case 'arrive': {
      const st = seat.st;
      const dx = st.x - a.pos[0], dz = st.z - a.pos[2], dist = Math.hypot(dx, dz);
      a.yawT = Math.atan2(dx, dz);
      if (a.onGround) {
        a.hopT -= dt;
        if (a.hopT <= 0) {
          if (dist < 1.4) {
            const T = 0.55;
            a.vel = [dx / T, (st.top + 0.02 - a.pos[1]) / T + 0.5 * 13 * T, dz / T];
            a.onGround = false; a.floorY = st.top + 0.02; a.state = 'climb'; a.t = 0;
          } else {
            const step = Math.min(1.2, dist), T = 0.42;
            a.vel = [dx / dist * step / T, 3.0, dz / dist * step / T];
            a.onGround = false; a.hopT = 0.12;
            if (rnd() < 0.3) G.sfx('voice', a.A.voice);
          }
        }
      }
      break;
    }
    case 'climb':
      if (a.onGround) { a.state = 'wait'; a.t = 0; a.pos = [seat.st.x, seat.st.top + 0.02, seat.st.z]; a.vel = [0, 0, 0]; G.sfx('voice', a.A.voice); a.bubble = 3; }
      break;
    case 'wait':
      a.yawT = -0.5;
      if (tower && tower.n) a.excite += (Math.min(1, tower.n * 0.09) - a.excite) * Math.min(1, dt);
      else a.excite *= Math.exp(-dt * 0.5);
      if (a.onGround && a.excite > 0.35 && rnd() < dt * a.excite * 1.5) { a.vel[1] = 1.2 + a.excite * 1.4; a.onGround = false; }
      break;
    case 'catch': a.yawT = -0.65; break;
    case 'hold':
      a.yawT = -0.5;
      if (a.t > 0.5) { a.state = 'eat'; a.t = 0; a.eatT = 0.2; a.tower.maxN = a.tower.n; }
      break;
    case 'eat': stepEating(a, dt); break;
    case 'party':
      a.yawT = -0.4;
      if (a.onGround && a.t < 2.6) { a.vel[1] = 3.2; a.onGround = false; a.spinV = (rnd() < 0.5 ? -1 : 1) * 9; G.sfx('voice', a.A.voice * 1.3); }
      if (a.t > 3.0) {
        a.state = 'leave'; a.t = 0; a.hopT = 0.2; a.floorY = 0;
        const dir = v3.norm([rr(-0.2, 1), 0, rr(-1, 0.3)]);
        a.vel = [dir[0] * 1.8, 3.6, dir[2] * 1.8]; a.onGround = false;
        seat.a = null; seat.emptyT = 1.4; a.seat = null; makeResident(a);
      }
      break;
  }
  if (isResident) stepResident(a, dt);
  let dy = a.yawT - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  a.yaw += dy * Math.min(1, dt * 6);
  const sq = V.clamp(a.squash.x, 0.55, 1.5);
  M4.compose(a.m, a.pos[0], a.pos[1], a.pos[2], 0, a.yaw + a.spin, 0, CHAR_S / Math.sqrt(sq), CHAR_S * sq, CHAR_S / Math.sqrt(sq));
  const breath = Math.sin(t * 2.4) * 0.5 + 0.5;
  P.body.sy = 1 + breath * 0.02; P.body.sx = 1 - breath * 0.01; P.body.sz = 1 - breath * 0.01;
  let lookP;
  if ((a.state === 'eat' || a.state === 'hold') && a.tower) lookP = a.state === 'hold' ? a.tower.topInfo().pos : v3.lerp(R.camPos, a.tower.topInfo().pos, 0.25);
  else if (a.state === 'party' || a.state === 'roam') lookP = R.camPos;
  else {
    // mostly smile at the player; glance at the tower when something happens
    a.lookT = (a.lookT || 0) - dt;
    if (a.lookT <= 0) { a.lookMode = rnd() < 0.7 ? 'cam' : (rnd() < 0.5 ? 'tower' : 'girl'); a.lookT = a.lookMode === 'cam' ? rr(2, 5) : rr(0.7, 1.5); }
    if (a.faceT > 0.3 && tower && tower.n) a.lookMode = 'tower';
    if (a.lookMode === 'tower' && tower && tower.n) lookP = tower.topInfo().pos;
    else if (a.lookMode === 'girl') lookP = V.partPoint(girl.rig, 'head', 0, girl.rig.headY + 8, 0);
    else lookP = R.camPos;
  }
  const hp = V.partPoint(r, 'head', 0, r.headY + 8, 0);
  const d = v3.sub(lookP, hp);
  const yawL = Math.atan2(d[0], d[2]) - (a.yaw + a.spin);
  a.head[0].t = V.clamp(Math.atan2(Math.sin(yawL), Math.cos(yawL)), -0.7, 0.7);
  a.head[1].t = V.clamp(-Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.55, 0.35);
  a.head[0].step(dt); a.head[1].step(dt);
  const tilt = Math.sin(t * 0.8) * 0.08 + (a.excite > 0.5 ? Math.sin(t * 6) * 0.08 : 0);
  P.head.ry = a.head[0].x * 0.8; P.head.rx = a.head[1].x * 0.8 + breath * 0.02; P.head.rz = tilt;
  const holding = a.state === 'hold' || a.state === 'eat' || a.state === 'catch';
  const tg = target();
  if (holding) { a.armL.t = -1.25; a.armR.t = -0.5 + Math.sin(t * 5) * 0.2; }
  else if (a.state === 'party' || (a.cheer || 0) > 0) { a.armL.t = -2.6 + Math.sin(t * 12) * 0.3; a.armR.t = -2.6 + Math.cos(t * 12) * 0.3; }
  else if (a.excite > 0.6) { a.armL.t = -1.6 + Math.sin(t * 9) * 0.5; a.armR.t = -1.6 + Math.cos(t * 9) * 0.5; }
  else if (a.state === 'wait' && tg && tg.a === a) { a.armL.t = -0.4; a.armR.t = -2.5 + Math.sin(t * 7) * 0.35; }
  else { a.armL.t = 0.1 + Math.sin(t * 1.3) * 0.05; a.armR.t = 0.1 + Math.cos(t * 1.2) * 0.05; }
  a.cheer = Math.max(0, (a.cheer || 0) - dt);
  a.armL.step(dt); a.armR.step(dt);
  P.armL.rx = a.armL.x; P.armR.rx = a.armR.x;
  const waving = a.state === 'wait' && tg && tg.a === a && a.excite < 0.6;
  P.armL.rz = 0.1 + (holding ? 0.55 : 0); P.armR.rz = -0.1 - (holding ? 0.2 : 0) - (waving ? 0.45 + Math.sin(t * 7) * 0.25 : 0);
  if (rnd() < dt * 0.4) (rnd() < 0.5 ? a.earL : a.earR).kick(rr(-6, 6));
  a.earL.t = envSim.windVec[0] * 2; a.earR.t = -envSim.windVec[0] * 2;
  a.earL.step(dt); a.earR.step(dt);
  const longE = a.A.ears === 'long';
  if (P.earL) { P.earL.rz = a.earL.x * 0.3; P.earL.rx = -Math.abs(a.earL.x) * 0.1 + (longE ? Math.sin(t * 1.7) * 0.06 : 0); }
  if (P.earR) { P.earR.rz = a.earR.x * 0.3; P.earR.rx = -Math.abs(a.earR.x) * 0.1 + (longE ? Math.sin(t * 1.9) * 0.06 : 0); }
  const wag = 2 + a.excite * 10 + (a.state === 'party' ? 10 : 0);
  a.tail.t = Math.sin(t * wag) * (0.2 + a.excite * 0.4);
  a.tail.step(dt);
  if (P.tail) { P.tail.ry = a.tail.x; P.tail.rz = a.tail.x * 0.3; }
  a.blinkT -= dt; if (a.blinkT <= 0) { a.blink = 0.12; a.blinkT = rr(1.8, 5); }
  a.blink -= dt; a.faceT -= dt; a.petT = Math.max(0, a.petT - dt);
  let eyes = 'open', mouth = 'smile';
  if (a.state === 'eat') eyes = 'happy';
  if (a.excite > 0.5 || a.state === 'party') { eyes = 'happy'; mouth = 'open'; }
  if (a.state === 'wait' && tower && tower.n && a.excite > 0.2) mouth = 'open';
  if (a.petT > 0) { eyes = 'happy'; mouth = 'open'; }
  if (a.faceT > 0 && a.face) { eyes = a.face[0]; mouth = a.face[1]; }
  if (a.blink > 0 && eyes === 'open') eyes = 'closed';
  V.setFace(r, eyes, mouth);
  a.bubble = Math.max(0, a.bubble - dt);
  V.poseRig(r, a.m);
}
const RES_AREAS = [[5.5, 9.5, -3.0, 1.5], [-10, -7.6, 1.8, 5.0], [6.2, 9.5, 2.0, 4.5], [-10.2, -8.4, -4.5, 0.5]];
function makeResident(a) {
  a.home = RES_AREAS[residents.length % RES_AREAS.length];
  a.wanderT = 1; a.goal = null;
  residents.push(a);
  const staying = residents.filter(r => !r.leaving);
  for (let i = 0; i < staying.length - 6; i++) { staying[i].leaving = true; staying[i].goal = null; }
}
function stepResident(a, dt) {
  if (a.state !== 'leave' && a.state !== 'roam') return;
  a.state = 'roam';
  a.wanderT -= dt;
  if (!a.goal || a.wanderT <= 0) {
    const h = a.home;
    a.goal = a.leaving ? [a.pos[0] > 0 ? 22 : -22, 0, -14] : [rr(h[0], h[1]), 0, rr(h[2], h[3])];
    a.wanderT = rr(3, 8);
  }
  const dx = a.goal[0] - a.pos[0], dz = a.goal[2] - a.pos[2], dist = Math.hypot(dx, dz);
  if (dist > 0.4) {
    a.yawT = Math.atan2(dx, dz);
    if (a.onGround) { a.hopT -= dt; if (a.hopT <= 0) { const T = 0.4, step = Math.min(a.leaving ? 1.4 : 0.9, dist); a.vel = [dx / dist * step / T, 2.6, dz / dist * step / T]; a.onGround = false; a.hopT = a.leaving ? 0.02 : rr(0.05, 0.4); } }
  } else {
    a.yawT = -0.6;
    if (a.onGround && (a.cheer || 0) > 0 && rnd() < dt * 3) { a.vel[1] = 2.5; a.onGround = false; }
  }
  if (Math.hypot(a.pos[0] + 1, a.pos[2]) > (a.leaving ? 20 : 38)) { const i = residents.indexOf(a); if (i >= 0) residents.splice(i, 1); a.gone = true; }
}
function updateSeats(dt) {
  for (const s of SEATS) {
    if (s.a) continue;
    s.emptyT -= dt;
    if (s.emptyT <= 0 || G.frame < 3) {
      const a = makeAnimal(nextType());
      G.total++;
      a.seat = s; s.a = a;
      a.pos = [rr(9.5, 11), 0, rr(0.5, 2.5)];
      a.yaw = a.yawT = Math.atan2(s.st.x - a.pos[0], s.st.z - a.pos[2]);
      a.hopT = rr(0, 0.3);
      if (G.frame < 3) { a.pos = [s.st.x, s.st.top + 0.02, s.st.z]; a.floorY = s.st.top + 0.02; a.state = 'wait'; a.yaw = a.yawT = -0.5; }
    }
  }
}
function stepButterflies(dt) {
  for (const b of butterflies) {
    b.t += dt;
    b.scared = Math.max(0, b.scared - dt);
    if (rnd() < dt * 0.2 || v3.dist(b.p, b.home) < 0.3) {
      const f = flowers[Math.floor(rnd() * flowers.length)];
      b.home = f && rnd() < 0.7 ? [f.x, 0.55, f.z] : [rr(-9, 7), rr(0.6, 2.4), rr(-5, 7)];
    }
    const want = v3.sub(b.home, b.p);
    const l = v3.len(want) || 1;
    const sp = b.scared > 0 ? 3.5 : 1.0;
    for (let k = 0; k < 3; k++) b.v[k] += (want[k] / l * sp - b.v[k]) * Math.min(1, dt * 2);
    b.v[1] += Math.sin(b.t * 9) * dt * 6 + (b.scared > 0 ? dt * 8 : 0);
    b.v[0] += envSim.windVec[0] * dt * 20; b.v[2] += envSim.windVec[2] * dt * 20;
    for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt;
    b.p[1] = Math.max(0.25, b.p[1]);
    const yaw = Math.atan2(b.v[0], b.v[2]);
    const flap = Math.sin(b.t * (b.scared > 0 ? 40 : 24)) * 1.1;
    M4.compose(b.m, b.p[0], b.p[1], b.p[2], 0, yaw, 0, 1, 1, 1);
    M4.compose(T0, 0, 0, 0, 0, 0, flap, 1, 1, 1); M4.mul(b.mw[0], b.m, T0);
    M4.compose(T0, 0, 0, 0, 0, Math.PI, -flap, 1, 1, 1); M4.mul(b.mw[1], b.m, T0);
  }
  birdT -= dt;
  if (birdT <= 0) { birdT = rr(8, 16); spawnBird(); }
  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i];
    b.t += dt; b.life -= dt;
    b.v[1] += (Math.sin(b.t * 1.3) * 0.6 - b.v[1] * 0.5) * dt;
    for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt;
    const yaw = Math.atan2(b.v[0], b.v[2]);
    M4.compose(b.m, b.p[0], b.p[1], b.p[2], 0, yaw, 0, 1.3, 1.3, 1.3);
    const flap = Math.sin(b.t * 16) * 0.9;
    M4.compose(T0, 0.07, 0.05, 0, 0, 0, flap, 1, 1, 1); M4.mul(b.mw[0], b.m, T0);
    M4.compose(T0, -0.07, 0.05, 0, 0, Math.PI, -flap, 1, 1, 1); M4.mul(b.mw[1], b.m, T0);
    if (b.life <= 0) birds.splice(i, 1);
  }
}

/* ============================== bubbles (favourite flavour) ============================== */
const bubbleMesh = (() => {
  const m = new V.VoxModel();
  m.ellipsoid(0, 0, 0, 9, 7.5, 2.4, 0xffffff, 0);
  m.ellipsoid(-6, -8, 0, 2.2, 2.2, 1.6, 0xffffff, 0);
  m.ellipsoid(-9, -11.5, 0, 1.3, 1.3, 1.2, 0xffffff, 0);
  return R.mesh(m.toMesh({ size: 0.045, pivot: [0, 0, 0], mats: V.MATS }));
})();

/* ============================== render list ============================== */
const items = [], glass = [], hudList = [];
const statics = ['ground', 'shop', 'roof', 'foliage', 'far', 'deco'].map(k => ({ mesh: W.meshes[k], noShadow: k === 'ground' || k === 'far', sway: k === 'foliage' ? 1 : undefined, curve: k === 'far' ? 0.35 : undefined }));
function buildItems() {
  items.length = 0; glass.length = 0; hudList.length = 0;
  for (const s of statics) items.push(s);
  for (const c of W.clouds) {
    const p = 1 + c.puff * 0.15 * Math.sin(G.time * 20);
    M4.compose(c.model, c.x, c.y + Math.sin(G.time * 0.1 + c.R) * 0.3, c.z, 0, 0, 0, p, p, p);
    items.push({ mesh: c.mesh, model: c.model, noShadow: true, flat: true, fogMul: [0.15, 0.45] });
  }
  for (const m of tuftMeshes) items.push({ mesh: m, noShadow: true });
  for (const m of flowerMeshes) items.push({ mesh: m });
  for (const p of props) items.push(p);
  V.rigItems(girl.rig, items);
  for (const s of SEATS) if (s.a) V.rigItems(s.a.rig, items);
  for (const a of residents) if (!a.gone) V.rigItems(a.rig, items);
  if (tower) tower.items(items, G);
  for (const tw of deliveries) tw.items(items, G);
  for (const f of flying) if (f.fl) items.push({ mesh: G.scoopMesh[f.fl.name][f.variant], model: f.m });
  for (const b of butterflies) items.push({ mesh: b.mesh.body, model: b.m, noShadow: true }, { mesh: b.mesh.wing, model: b.mw[0], noShadow: true }, { mesh: b.mesh.wing, model: b.mw[1], noShadow: true });
  for (const b of birds) items.push({ mesh: birdMesh.body, model: b.m, noShadow: true }, { mesh: birdMesh.wing, model: b.mw[0], noShadow: true }, { mesh: birdMesh.wing, model: b.mw[1], noShadow: true });
  const tg = target();
  for (const s of SEATS) {
    const a = s.a; if (!a) continue;
    const show = a.state === 'wait' && ((tg === s) || a.bubble > 0);
    a.bubS = (a.bubS || 0) + ((show ? 1 : 0) - (a.bubS || 0)) * Math.min(1, G.dt * 6);
    if (a.bubS < 0.05) continue;
    const hp = V.partPoint(a.rig, 'head', 8, a.rig.headY + 24, 0);
    const bm = a.bubM || (a.bubM = M4.create()), sm = a.bubSM || (a.bubSM = M4.create());
    const k = a.bubS * (1 + Math.sin(G.time * 3) * 0.04);
    const yaw = Math.atan2(R.camPos[0] - hp[0], R.camPos[2] - hp[2]);
    M4.compose(bm, hp[0] + 0.25, hp[1] + 0.3 + Math.sin(G.time * 2) * 0.05, hp[2], 0, yaw, 0, k, k, k);
    items.push({ mesh: bubbleMesh, model: bm, noShadow: true });
    M4.compose(sm, hp[0] + 0.25, hp[1] + 0.18 + Math.sin(G.time * 2) * 0.05, hp[2], 0.3, yaw + G.time, 0, k * 0.55, k * 0.55, k * 0.55);
    items.push({ mesh: G.scoopMesh[a.fav][1], model: sm, noShadow: true });
  }
  FX.begin();
  if (tower) tower.cubes(FX);
  for (const tw of deliveries) tw.cubes(FX);
  const all = SEATS.map(s => s.a).filter(Boolean).concat(residents);
  for (const a of all) for (const st of a.stains) { const p = V.partPoint(a.rig, 'head', st.x, st.y, st.z); FX.cube(p[0], p[1], p[2], 0.05 * st.s * CHAR_S, 0.05 * st.s * CHAR_S, 0.03, st.col, 0.1, a.yaw + a.spin); }
  const camYaw = Math.atan2(R.camPos[0] - cam.tgt[0], R.camPos[2] - cam.tgt[2]);
  FX.writeParticles(camYaw);
  hudItems(hudList);
  FX.writeHud();
  FX.upload();
  FX.items(items);
  FX.hudItems(hudList);
  glass.push({ mesh: W.meshes.glass, alpha: 0.2, noShadow: true });
}

/* ============================== main loop ============================== */
let last = performance.now(), renderScale = Math.min(1, +(QS.get('rs') || 0.75)), ftAvg = 16, scaleT = 0;
const FIXED = QS.has('fixed');
let started = false;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const Wc = Math.max(320, window.innerWidth), Hc = Math.max(240, window.innerHeight);
  layoutHud(Wc, Hc);
  R.resize(Math.round(Wc * dpr * renderScale), Math.round(Hc * dpr * renderScale));
}
window.addEventListener('resize', resize);
function simulate(dt) {
  G.dt = dt; G.time += dt; G.frame++;
  G.idle += dt;
  stepEnv(dt);
  updateSeats(dt);
  updateGirl(dt);
  for (const s of SEATS) if (s.a) updateAnimal(s.a, dt, false);
  for (let i = residents.length - 1; i >= 0; i--) updateAnimal(residents[i], dt, true);
  if (tower) tower.step(dt, envSim);
  stepDeliveries(dt);
  stepFlying(dt);
  stepButterflies(dt);
  for (const f of flowers) { const k = 120 * (f.target - f.s) - 10 * f.sv; f.sv += k * dt; f.s += f.sv * dt; f.wig *= Math.exp(-3 * dt); }
  for (const b of hud.btns) { b.sq.step(dt); b.tilt.step(dt); }
  hud.star.sq.step(dt); hud.star.spin.step(dt);
  const hintOn = G.idle > 6;
  for (const b of hud.btns) b.pulse += (((hintOn && !(tower && tower.n >= 3)) ? 1 : 0) - b.pulse) * Math.min(1, dt * 3);
  hud.star.pulse += (((hintOn && tower && tower.n >= 3) ? 1 : 0) - hud.star.pulse) * Math.min(1, dt * 3);
  FX.step(dt, G.time);
  G.audio.ambient(dt);
  const zd = desiredZoom(R.w, R.h);
  const za = 30 * (zd - cam.zoom) - 9 * cam.zv;
  cam.zv += za * dt; cam.zoom += cam.zv * dt;
  cam.zoom = Math.max(0.95, cam.zoom);
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (FIXED) dt = 1 / 60;
  dt = V.clamp(dt, 0.001, 1 / 20);
  ftAvg = ftAvg * 0.95 + dt * 1000 * 0.05; scaleT += dt;
  if (!FIXED && scaleT > 3 && G.frame > 120) {
    scaleT = 0;
    if (ftAvg > 24 && renderScale > 0.5) { renderScale = Math.max(0.5, renderScale - 0.1); resize(); }
    else if (ftAvg < 15 && renderScale < 1) { renderScale = Math.min(1, renderScale + 0.05); resize(); }
  }
  if (!started) { resize(); started = true; newTower(); }
  simulate(dt);
  const c = camSetup(cam.zoom, R.w, R.h);
  if (G.camOverride) { c.eye = G.camOverride.eye; c.tgt = G.camOverride.tgt; c.fovy = G.camOverride.fovy || c.fovy; }
  cam.eye = c.eye; cam.tgt = c.tgt;
  R.setCamera(c.eye, c.tgt, c.fovy, c.aspect, 0.5, 500);
  { const fx = c.tgt[0] - c.eye[0], fz = c.tgt[2] - c.eye[2], l = Math.hypot(fx, fz); R.env.curveDir = [fx / l, fz / l]; }
  const focus = v3.dist(c.eye, [-0.8, 1.4, 3.0]);
  R.env.dof = [focus, 7.5 * cam.zoom, 70 * cam.zoom, 12 * cam.zoom];
  R.env.fog[0] = 22 * cam.zoom;
  const lc = [-0.8 + (cam.zoom - 1) * 0.5, 1.5 + (cam.zoom - 1) * 4, 1.5];
  R.setLight(lc, 13 * Math.max(1, cam.zoom * 0.9), 90);
  R.env.time = G.time;
  buildItems();
  writeFlowers();
  R.render(items, glass, hudList, { vp: hud.vp, pos: hud.pos, sun: hud.sun });
  if (G.frame === 2) fade.classList.add('off');
  window.__frames = G.frame;
}
requestAnimationFrame(frame);

/* debug hooks for automated screenshots */
G.debug = {
  stack(list) { for (const i of list) launchScoop(i); },
  deliver, pokeGirl,
  run(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) simulate(1 / 60); },
  chaos(sec, seed) {
    const r = V.rng(seed || 1); const n = Math.round(sec * 60); let bad = 0;
    for (let i = 0; i < n; i++) {
      const k = r();
      if (k < 0.03) launchScoop(Math.floor(r() * 6));
      else if (k < 0.034) deliver();
      else if (k < 0.036) pokeGirl();
      else if (k < 0.038) { const s = SEATS[Math.floor(r() * 3)]; if (s.a) pokeAnimal(s.a); }
      else if (k < 0.039) shakeTree(W.trees[Math.floor(r() * 2)]);
      else if (k < 0.041) groundTap([r() * 16 - 9, 0, r() * 10 - 3]);
      else if (k < 0.043 && tower && tower.n) { tower.grab = { node: Math.floor(r() * tower.n), target: [r() * 6 - 6, 3, r() * 4] }; }
      else if (k < 0.046 && tower) tower.grab = null;
      simulate(1 / 60);
      if (i % 60 === 0) { buildItems(); writeFlowers(); }
      if (tower) for (const nd of tower.nodes) if (!isFinite(nd.pos[0] + nd.pos[1] + nd.pos[2])) bad++;
    }
    return { bad, n: tower ? tower.n : -1, del: deliveries.length, fly: flying.length, res: residents.length, flowers: flowers.length, parts: FX.parts.length, puddles: FX.puddles.length, served: G.served, zoom: cam.zoom, pool: conePool.length };
  },
  get tower() { return tower; }, residents, SEATS, flowers, FX, deliveries,
  stats() { let tri = 0, n = 0; for (const it of items) { const m = it.mesh; if (!m) continue; n++; tri += m.count / 3 * (m.inst ? m.inst.n : 1); } return { draws: n, tris: Math.round(tri), w: R.w, h: R.h }; },
};
})();
