/* models.js — procedural voxel models: girl, animals, ice cream, small props */
(function () {
'use strict';
const V = window.V;
const MAT = V.MAT;
const VS = 0.05;                // voxel size for characters and ice cream
V.VS = VS;
const MATS = [MAT.base, MAT.gloss, MAT.fur, MAT.cream, MAT.leaf, MAT.wood, MAT.cone, MAT.flat, MAT.glow];
const M_BASE = 0, M_GLOSS = 1, M_FUR = 2, M_CREAM = 3, M_LEAF = 4, M_WOOD = 5, M_CONE = 6, M_FLAT = 7, M_GLOW = 8;
V.MATS = MATS;

/* noise-varied colour painter */
function nz(base, amt, seed) {
  return (x, y, z) => V.varyHex(base, amt, V.hash3(x, y, z + (seed || 0) * 131), V.hash3(z, x, y + 7));
}
V.nzc = nz;

/* ---------- Rig: a set of part meshes with pivots ---------- */
class Rig {
  constructor() { this.parts = {}; this.order = []; }
  add(name, model, pivot, opt) {
    opt = opt || {};
    const mb = model.toMesh({ size: VS, pivot, mats: MATS, sway: opt.sway });
    this.parts[name] = { name, mb, pivot, parent: opt.parent || null, mesh: null, m: V.M4.create(), hidden: !!opt.hidden, flat: !!opt.flat, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: opt.flat ? 0.45 : 1, ox: 0, oy: 0, oz: 0 };
    this.order.push(name);
    return this.parts[name];
  }
  upload(R) { for (const n of this.order) { const p = this.parts[n]; p.mesh = R.mesh(p.mb); p.mb = null; } return this; }
}
V.Rig = Rig;

/* ==================================================================
   GIRL
   ================================================================== */
V.buildGirl = function (R) {
  const SKIN = 0xffd7bb, SKIN_D = 0xf6c3a2, HAIR = 0x8c4a2b, HAIR_D = 0x6e3720, HAIR_L = 0xa65e37;
  const DRESS = 0xf5a8c8, DRESS_D = 0xe58fb4, APRON = 0xfff2dc, TRIM = 0xf4c84e, SHOE = 0x7b3f20, BOW = 0xff74b0, PACK = 0xee8ab5;
  const rig = new Rig();
  // legs
  for (const s of [-1, 1]) {
    const leg = new V.VoxModel();
    const x0 = s < 0 ? -5 : 1, x1 = s < 0 ? -1 : 5;
    leg.box(x0, 0, -3, x1, 2, 4, nz(SHOE, 0.05, 1), M_BASE);          // shoe
    leg.box(x0, 0, 4, x1, 1, 5, nz(SHOE, 0.05, 1), M_BASE);           // toe
    leg.box(x0 + 1, 3, -2, x1 - 1, 4, 1, 0xffffff, M_BASE);           // sock
    leg.box(x0 + 1, 5, -2, x1 - 1, 10, 1, nz(SKIN, 0.02, 2), M_FUR);
    rig.add(s < 0 ? 'legR' : 'legL', leg, [s * 3, 11, 0]);
  }
  // body: skirt + bodice + apron + backpack
  const body = new V.VoxModel();
  body.lathe(0, 0, 9, 17, y => 6.2 + (17 - y) * 0.42, (x, y, z) => {
    if (y === 9) return DRESS_D;
    return V.varyHex(DRESS, 0.03, V.hash3(x, y, z));
  }, M_FUR);
  body.rbox(-6, 17, -4, 6, 25, 4, 1.5, nz(DRESS, 0.03, 3), M_FUR);
  // apron front panel
  body.recolor((x, y, z, c) => {
    if (z >= 3 && y >= 10 && y <= 17 && Math.abs(x) <= 5) return (y === 10 || Math.abs(x) === 5) ? TRIM : APRON;
    if (y === 17 || y === 18) return TRIM; // waistband
    return undefined;
  });
  // apron sits slightly proud
  for (let x = -5; x <= 5; x++) for (let y = 10; y <= 17; y++) { const zz = Math.ceil(6.2 + (17 - y) * 0.42 * 0.6); if (!body.has(x, y, zz)) body.set(x, y, zz, (y === 10 || Math.abs(x) === 5) ? TRIM : APRON, M_FUR); }
  // collar
  body.box(-4, 24, 2, 4, 25, 4, 0xffffff, M_BASE);
  // backpack
  body.rbox(-5, 13, -9, 5, 23, -5, 1.2, nz(PACK, 0.04, 4), M_BASE);
  body.box(-3, 15, -10, 3, 19, -10, 0xf6a6c8, M_BASE);
  for (const sx of [-4, 3]) body.box(sx, 18, -5, sx + 1, 25, 4, 0xe27aa8, M_BASE);
  rig.add('body', body, [0, 11, 0]);
  // arms (pivot at shoulder). Right arm is -x side
  for (const s of [-1, 1]) {
    const arm = new V.VoxModel();
    const cx = s * 8;
    arm.ellipsoid(cx, 22.5, 0, 3.2, 3.2, 3.4, nz(DRESS, 0.03, 5), M_FUR);       // puff sleeve
    arm.box(cx - 1, 9, -1, cx + 1, 20, 1, nz(SKIN, 0.02, 6), M_FUR);            // arm
    arm.rbox(cx - 2, 6, -2, cx + 1, 9, 2, 0.8, nz(SKIN, 0.02, 6), M_FUR);        // hand
    rig.add(s < 0 ? 'armR' : 'armL', arm, [cx, 22, 0]);
  }
  // head
  const head = new V.VoxModel();
  const HY = 24;
  head.rbox(-10, HY, -9, 9, HY + 17, 9, 4.2, nz(SKIN, 0.015, 7), M_FUR);
  // ears
  head.box(-11, HY + 6, -1, -10, HY + 9, 1, SKIN_D, M_FUR);
  head.box(9, HY + 6, -1, 10, HY + 9, 1, SKIN_D, M_FUR);
  // hair cap: everything above a curve and the back
  const hairC = (x, y, z) => { const r = V.hash3(x, y, z); return r < 0.2 ? HAIR_L : r > 0.85 ? HAIR_D : HAIR; };
  head.recolor((x, y, z) => {
    const ly = y - HY;
    if (z <= -2) return hairC(x, y, z);                       // back of head
    if (ly >= 12) return hairC(x, y, z);                      // top
    if (ly >= 9 && (Math.abs(x + 0.5) >= 6)) return hairC(x, y, z);   // sides upper
    if (Math.abs(x + 0.5) >= 9 && ly >= 3) return hairC(x, y, z);     // side locks
    // bangs: jagged fringe across the forehead
    if (z >= 6 && ly >= 10 - ((x * 7 + 3) % 3 === 0 ? 1 : 0) - (Math.abs(x) % 4 === 1 ? 1 : 0)) return hairC(x, y, z);
    return undefined;
  });
  // hair volume (extra layer on top/back)
  head.ellipsoid(-0.5, HY + 12.5, -1, 11.2, 6.5, 10.6, hairC, M_FUR, (x, y, z) => y >= HY + 11 || z <= -3);
  // fringe strands sticking forward
  for (let x = -9; x <= 8; x++) {
    const len = 2 + ((x * 5 + 11) % 4 === 0 ? 1 : 0);
    for (let k = 0; k < len; k++) head.set(x, HY + 14 - k - (Math.abs(x) % 3 === 0 ? 1 : 0), 9, hairC(x, HY, k), M_FUR);
  }
  // cheeks blush
  for (const cx of [-7, 5]) head.box(cx, HY + 4, 9, cx + 2, HY + 5, 9, 0xffa3b4, M_FUR);
  rig.add('head', head, [0, HY, 0]);
  // pigtails (separate, swing)
  for (const s of [-1, 1]) {
    const pt = new V.VoxModel();
    const ax = s * 11.5, ay = HY + 12, az = -3;
    // bow
    pt.box(ax - 1, ay - 1, az - 1, ax + 1, ay + 1, az + 1, BOW, M_BASE);
    pt.box(ax - 1, ay + 1, az - 3, ax + 1, ay + 3, az - 1, BOW, M_BASE);
    pt.box(ax - 1, ay + 1, az + 1, ax + 1, ay + 3, az + 3, BOW, M_BASE);
    pt.box(ax - 1, ay - 3, az - 2, ax + 1, ay - 2, az - 1, BOW, M_BASE);
    pt.box(ax - 1, ay - 3, az + 1, ax + 1, ay - 2, az + 2, BOW, M_BASE);
    // tail of hair hanging + curling outward
    for (let k = 0; k < 11; k++) {
      const cx = ax + s * (1.5 + Math.sin(k * 0.35) * 1.8), cy = ay - 1 - k * 1.05, r = 2.6 - Math.abs(k - 4) * 0.22;
      pt.ellipsoid(cx, cy, az - 0.5 - k * 0.15, Math.max(1.2, r), 1.3, Math.max(1.2, r), hairC, M_FUR);
    }
    rig.add(s < 0 ? 'tailR' : 'tailL', pt, [ax, ay, az], { parent: 'head' });
  }
  // face overlays painted on the head's front plane (voxel z = 10), squashed in z when drawn
  const FZ = 10;
  const eyes = (kind) => {
    const m = new V.VoxModel();
    for (const ex of [-5, 2]) {
      if (kind === 'open') {
        m.box(ex, HY + 5, FZ, ex + 2, HY + 9, FZ, 0x2a1a16, M_GLOSS);
        m.set(ex + 1, HY + 8, FZ + 1, 0xffffff, M_GLOW); m.set(ex, HY + 6, FZ + 1, 0x7a5a4a, M_GLOSS);
        m.box(ex - 1, HY + 11, FZ, ex + 2, HY + 11, FZ, 0x6e3720, M_BASE);
      } else if (kind === 'happy') {
        m.set(ex - 1, HY + 6, FZ, 0x2a1a16, M_GLOSS); m.set(ex, HY + 7, FZ, 0x2a1a16, M_GLOSS); m.set(ex + 1, HY + 7, FZ, 0x2a1a16, M_GLOSS); m.set(ex + 2, HY + 6, FZ, 0x2a1a16, M_GLOSS);
        m.box(ex - 1, HY + 11, FZ, ex + 2, HY + 11, FZ, 0x6e3720, M_BASE);
      } else {
        m.box(ex - 1, HY + 6, FZ, ex + 2, HY + 6, FZ, 0x2a1a16, M_GLOSS);
        m.box(ex - 1, HY + 11, FZ, ex + 2, HY + 11, FZ, 0x6e3720, M_BASE);
      }
    }
    return m;
  };
  const mouth = (kind) => {
    const m = new V.VoxModel();
    if (kind === 'open') {
      m.box(-3, HY + 1, FZ, 1, HY + 3, FZ, 0x8a2436, M_GLOSS);
      m.box(-2, HY + 1, FZ, 0, HY + 1, FZ, 0xff8fa8, M_BASE);
      m.box(-3, HY + 3, FZ, 1, HY + 3, FZ, 0xffffff, M_BASE);
    } else if (kind === 'o') {
      m.box(-2, HY + 1, FZ, 0, HY + 3, FZ, 0x8a2436, M_GLOSS);
    } else {
      m.set(-3, HY + 3, FZ, 0x8a2436, M_BASE); m.box(-2, HY + 2, FZ, 0, HY + 2, FZ, 0x8a2436, M_BASE); m.set(1, HY + 3, FZ, 0x8a2436, M_BASE);
    }
    return m;
  };
  for (const k of ['open', 'happy', 'closed']) rig.add('eyes_' + k, eyes(k), [0, HY, FZ], { parent: 'head', hidden: k !== 'open', flat: true });
  for (const k of ['open', 'o', 'smile']) rig.add('mouth_' + k, mouth(k), [0, HY, FZ], { parent: 'head', hidden: k !== 'open', flat: true });
  rig.upload(R);
  rig.kind = 'girl';
  rig.headY = HY; rig.height = 42 * VS;
  return rig;
};

/* ==================================================================
   ANIMALS (sitting template)
   ================================================================== */
V.ANIMALS = {
  bear:  { fur: 0xb57447, dark: 0x8e5532, light: 0xf0cfa0, nose: 0x3a2018, inner: 0xf4a6b6, scarf: 0x2f86d6, ears: 'round', tail: 'ball', pads: 0xf4a6b6, voice: 180 },
  bunny: { fur: 0xfbf7f4, dark: 0xe7dedd, light: 0xffffff, nose: 0xff8fae, inner: 0xffa6c2, scarf: 0x4cbf6c, ears: 'long', tail: 'puff', pads: 0xffb3c8, voice: 620, teeth: true },
  fox:   { fur: 0xf2852e, dark: 0xd4661c, light: 0xfff6ec, nose: 0x2a1a16, inner: 0xffd1b0, scarf: 0x9a5ad6, ears: 'pointy', tail: 'fox', pads: 0x6b3a22, voice: 420, earTip: 0x5a2e1a, whiteChest: true },
  cat:   { fur: 0xb9bdc8, dark: 0x8e93a2, light: 0xffffff, nose: 0xff8fae, inner: 0xffb6c8, scarf: 0xff6fa8, ears: 'pointy', tail: 'long', pads: 0xffb3c8, voice: 760, stripes: 0x8e93a2, whiskers: true },
  panda: { fur: 0xfafafa, dark: 0x2e2c33, light: 0xffffff, nose: 0x2a2a30, inner: 0x2e2c33, scarf: 0xff5a6a, ears: 'roundDark', tail: 'ball', pads: 0x2e2c33, voice: 300, panda: true },
  pig:   { fur: 0xffb8cb, dark: 0xf29ab3, light: 0xffd2df, nose: 0xff8fae, inner: 0xff9fbb, scarf: 0xf6c443, ears: 'flop', tail: 'curl', pads: 0xe87f9f, voice: 260, snout: true },
  dog:   { fur: 0xf1d2a2, dark: 0xb9824e, light: 0xfff5e6, nose: 0x2a1a16, inner: 0xb9824e, scarf: 0xe8453c, ears: 'dogflop', tail: 'wag', pads: 0x9a6a44, voice: 340 },
  chick: { fur: 0xffe066, dark: 0xf5c93a, light: 0xfff3a8, nose: 0xff9a3c, inner: 0xffd23a, scarf: 0x56b7f0, ears: 'tuft', tail: 'none', pads: 0xff9a3c, voice: 980, beak: true },
};
V.ANIMAL_KEYS = Object.keys(V.ANIMALS);

V.buildAnimal = function (R, key) {
  const A = V.ANIMALS[key];
  const rig = new Rig();
  const fur = (seed) => nz(A.fur, 0.04, seed);
  // --- body (sitting): hips/torso/legs/scarf
  const body = new V.VoxModel();
  body.ellipsoid(0, 10, 0, 8.6, 10.5, 7.4, fur(1), M_FUR);
  body.ellipsoid(0, 4, 0.5, 9.2, 5.5, 7.8, fur(2), M_FUR);
  // belly patch
  body.recolor((x, y, z, c) => {
    if (A.panda) { if (y >= 13) return A.dark; return undefined; }
    if (z >= 4 && Math.hypot(x / 6, (y - 8) / 8) < 1) return V.varyHex(A.light, 0.03, V.hash3(x, y, z));
    if (A.stripes && z < 2 && (y % 4 === 0)) return A.stripes;
    return undefined;
  });
  // thighs + feet (forward)
  for (const s of [-1, 1]) {
    const lx = s * 4.5;
    body.rbox(Math.round(lx - 3.5), 0, 0, Math.round(lx + 3.5), 6, 11, 2, A.panda ? A.dark : fur(3), M_FUR);
    // foot pad facing +z
    body.box(Math.round(lx - 2.5), 1, 12, Math.round(lx + 2.5), 5, 12, A.panda ? A.dark : V.mulHex(A.fur, 0.98), M_FUR);
    body.box(Math.round(lx - 1.5), 2, 13, Math.round(lx + 1.5), 4, 13, A.pads, M_BASE);
  }
  // scarf
  body.lathe(0, 0, 18, 20, () => 8.0, (x, y, z) => V.varyHex(A.scarf, 0.05, V.hash3(x, y, z)), M_FUR);
  body.box(-3, 14, 7, 1, 18, 8, nz(A.scarf, 0.05, 9), M_FUR);
  body.box(0, 13, 7, 3, 16, 8, nz(A.scarf, 0.05, 10), M_FUR);
  rig.add('body', body, [0, 0, 0]);
  // --- tail
  const tail = new V.VoxModel();
  if (A.tail === 'ball') tail.ellipsoid(0, 6, -8.5, 2.6, 2.6, 2.4, fur(11), M_FUR);
  else if (A.tail === 'puff') tail.ellipsoid(0, 6, -8.6, 3.4, 3.4, 3.0, 0xffffff, M_FUR);
  else if (A.tail === 'curl') { for (let k = 0; k < 10; k++) { const a = k * 0.7; tail.ellipsoid(Math.cos(a) * 2, 7 + Math.sin(a) * 2, -8.5 - k * 0.2, 1.2, 1.2, 1.2, A.dark, M_FUR); } }
  else if (A.tail === 'fox') {
    for (let k = 0; k < 14; k++) { const t = k / 13; tail.ellipsoid(4 + t * 7, 4 + t * 12 + Math.sin(t * 3) * 1.5, -8 - t * 3, 2.4 + Math.sin(t * Math.PI) * 2.4, 2.4 + Math.sin(t * Math.PI) * 2.4, 2.2 + Math.sin(t * Math.PI) * 1.6, t > 0.72 ? 0xffffff : fur(12), M_FUR); }
  } else if (A.tail === 'long') {
    for (let k = 0; k < 16; k++) { const t = k / 15; tail.ellipsoid(3 + t * 6, 3 + t * 12, -8 - Math.sin(t * 3) * 2, 1.3, 1.3, 1.3, (k % 3 === 0 && A.stripes) ? A.stripes : A.fur, M_FUR); }
  } else if (A.tail === 'wag') {
    for (let k = 0; k < 9; k++) { const t = k / 8; tail.ellipsoid(0, 5 + t * 7, -8 - t * 2, 1.5, 1.5, 1.5, t > 0.75 ? A.light : A.fur, M_FUR); }
  }
  if (A.tail !== 'none') rig.add('tail', tail, [0, 5, -7]);
  // --- arms
  for (const s of [-1, 1]) {
    const arm = new V.VoxModel();
    const cx = s * 9.5;
    const col = A.panda ? A.dark : fur(13 + s);
    arm.rbox(cx - 2, 7, -2, cx + 2, 17, 2, 1.2, col, M_FUR);
    arm.rbox(cx - 2.6, 4, -2.4, cx + 2.6, 8, 2.6, 1.5, col, M_FUR);
    arm.box(cx - 1, 5, 3, cx + 1, 6, 3, A.pads, M_BASE); // paw pad (front)
    if (A.beak) { arm.recolor(() => A.dark); }
    rig.add(s < 0 ? 'armR' : 'armL', arm, [cx, 16, 0]);
  }
  // --- head
  const head = new V.VoxModel();
  const HY = 18, HW = A.beak ? 10 : 11;
  head.rbox(-HW, HY, -9, HW - 1, HY + 18, 9, 4.6, fur(20), M_FUR);
  // muzzle
  if (A.beak) {
    head.box(-3, HY + 5, 9, 2, HY + 7, 11, A.nose, M_GLOSS);
    head.box(-2, HY + 4, 9, 1, HY + 4, 10, V.mulHex(A.nose, 0.85), M_GLOSS);
  } else if (A.snout) {
    head.rbox(-4, HY + 3, 8, 3, HY + 8, 11, 1.2, 0xff9fbb, M_FUR);
    head.box(-2, HY + 5, 12, -1, HY + 6, 12, 0xc85a7a, M_GLOSS);
    head.box(0, HY + 5, 12, 1, HY + 6, 12, 0xc85a7a, M_GLOSS);
  } else {
    head.rbox(-5, HY + 1, 7, 4, HY + 8, 11, 2.0, nz(A.light, 0.02, 21), M_FUR);
    head.rbox(-2, HY + 7, 11, 1, HY + 9, 12, 0.8, A.nose, M_GLOSS);
    head.set(-1, HY + 9, 12, 0xffffff, M_GLOW);
    if (A.teeth) head.box(-1, HY + 1, 10, 0, HY + 2, 10, 0xffffff, M_BASE);
  }
  if (A.whiteChest || key === 'fox') {
    // fox cheeks white
    head.recolor((x, y, z) => (z >= 3 && y < HY + 8 && Math.abs(x + 0.5) > 3) ? V.varyHex(A.light, 0.03, V.hash3(x, y, z)) : undefined);
  }
  if (A.panda) {
    // eye patches
    for (const ex of [-7, 3]) head.box(ex - 1, HY + 6, 9, ex + 3, HY + 11, 9, A.dark, M_FUR);
  }
  // blush
  for (const cx of [-10, 7]) head.box(cx, HY + 6, 9, cx + 2, HY + 7, 9, 0xff9fb2, M_FUR);
  if (A.whiskers) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) head.set(s < 0 ? -HW - 1 - k : HW + k, HY + 6 + (k % 2), 7, 0x6a6a72, M_BASE);
  rig.add('head', head, [0, HY, 0]);
  // --- ears
  for (const s of [-1, 1]) {
    const ear = new V.VoxModel();
    const ex = s < 0 ? -7 : 6, ey = HY + 17;
    if (A.ears === 'round' || A.ears === 'roundDark') {
      ear.ellipsoid(ex + 0.5, ey + 1.5, 0, 3.8, 3.8, 2.2, A.ears === 'roundDark' ? A.dark : fur(30), M_FUR);
      if (A.ears === 'round') ear.box(ex - 1, ey, 2, ex + 2, ey + 3, 2, A.inner, M_FUR);
    } else if (A.ears === 'long') {
      for (let y = 0; y < 22; y++) { const w = y < 3 ? 2 : y > 18 ? 1.2 : 2.6; ear.box(Math.round(ex - w + 0.5), ey + y, -1, Math.round(ex + w - 0.5), ey + y, 1, (x, yy, z) => (z === 1 && Math.abs(x - ex) < w - 1 && y > 2 && y < 19) ? A.inner : V.varyHex(A.fur, 0.02, V.hash3(x, yy, z)), M_FUR); }
    } else if (A.ears === 'pointy') {
      for (let y = 0; y < 8; y++) { const w = 4 - y * 0.5; ear.box(Math.round(ex - w + 0.5 + s * y * 0.25), ey + y - 1, -1, Math.round(ex + w - 0.5 + s * y * 0.25), ey + y - 1, 1, (x, yy, z) => (y >= 6 && A.earTip) ? A.earTip : (z === 1 && Math.abs(x - ex - s * y * 0.25) < w - 1) ? A.inner : V.varyHex(A.fur, 0.03, V.hash3(x, yy, z)), M_FUR); }
    } else if (A.ears === 'flop') {
      ear.box(ex - 2, ey - 2, -1, ex + 2, ey + 1, 2, A.dark, M_FUR);
      ear.box(ex - 2 + s, ey - 3, 2, ex + 2 + s, ey - 1, 3, A.dark, M_FUR);
    } else if (A.ears === 'dogflop') {
      ear.box(s < 0 ? -HW - 2 : HW - 1, HY + 6, -3, s < 0 ? -HW + 1 : HW + 2, HY + 17, 2, nz(A.dark, 0.05, 31), M_FUR);
    } else if (A.ears === 'tuft') {
      if (s > 0) { ear.box(-1, ey, -1, 0, ey + 3, 0, A.dark, M_FUR); ear.box(1, ey + 1, -1, 1, ey + 4, 0, A.dark, M_FUR); }
    }
    rig.add(s < 0 ? 'earR' : 'earL', ear, [ex, ey, 0], { parent: 'head' });
  }
  // --- face overlays (painted at the head front plane z=10)
  const FZ = 10;
  const eyeCol = 0x241712;
  const EY = HY + 9;
  const eyes = (kind) => {
    const m = new V.VoxModel();
    for (const ex of [-7, 5]) {
      if (kind === 'open') {
        m.box(ex - 1, EY - 1, FZ, ex + 1, EY + 3, FZ, eyeCol, M_GLOSS);
        m.set(ex - 2, EY, FZ, eyeCol, M_GLOSS); m.set(ex - 2, EY + 1, FZ, eyeCol, M_GLOSS); m.set(ex - 2, EY + 2, FZ, eyeCol, M_GLOSS);
        m.set(ex + 2, EY, FZ, eyeCol, M_GLOSS); m.set(ex + 2, EY + 1, FZ, eyeCol, M_GLOSS); m.set(ex + 2, EY + 2, FZ, eyeCol, M_GLOSS);
        m.set(ex, EY + 2, FZ + 1, 0xffffff, M_GLOW); m.set(ex + 1, EY + 2, FZ + 1, 0xffffff, M_GLOW); m.set(ex, EY + 1, FZ + 1, 0xffffff, M_GLOW);
        m.set(ex - 1, EY - 1, FZ + 1, 0x7a6058, M_GLOSS);
      } else if (kind === 'happy') {
        m.set(ex - 2, EY, FZ, eyeCol, M_GLOSS); m.set(ex - 1, EY + 1, FZ, eyeCol, M_GLOSS); m.box(ex - 1, EY + 2, FZ, ex + 1, EY + 2, FZ, eyeCol, M_GLOSS); m.set(ex + 1, EY + 1, FZ, eyeCol, M_GLOSS); m.set(ex + 2, EY, FZ, eyeCol, M_GLOSS);
      } else if (kind === 'heart') {
        const H = 0xff3d7f;
        m.box(ex - 2, EY + 2, FZ, ex - 1, EY + 3, FZ, H, M_GLOW); m.box(ex + 1, EY + 2, FZ, ex + 2, EY + 3, FZ, H, M_GLOW);
        m.box(ex - 2, EY + 1, FZ, ex + 2, EY + 1, FZ, H, M_GLOW); m.box(ex - 1, EY, FZ, ex + 1, EY, FZ, H, M_GLOW); m.set(ex, EY - 1, FZ, H, M_GLOW);
      } else {
        m.box(ex - 2, EY + 1, FZ, ex + 2, EY + 1, FZ, eyeCol, M_GLOSS);
      }
    }
    return m;
  };
  const mouthZ = (A.beak || A.snout) ? FZ : FZ + 2;
  const mouth = (kind) => {
    const m = new V.VoxModel();
    const my = A.beak ? HY + 3 : A.snout ? HY + 2 : HY + 5;
    const mz = mouthZ, DR = 0x7a1f2e, TG = 0xff7d9a;
    if (kind === 'open') {
      m.box(-4, my, mz, 3, my, mz, DR, M_GLOSS);
      m.box(-4, my - 1, mz, 3, my - 1, mz, DR, M_GLOSS);
      m.box(-3, my - 2, mz, 2, my - 2, mz, DR, M_GLOSS);
      m.box(-2, my - 3, mz, 1, my - 3, mz, DR, M_GLOSS);
      m.box(-2, my - 2, mz, 1, my - 2, mz, TG, M_BASE); m.box(-1, my - 3, mz, 0, my - 3, mz, TG, M_BASE);
      if (A.teeth) m.box(-1, my, mz + 1, 0, my, mz + 1, 0xffffff, M_BASE);
    } else if (kind === 'chomp') {
      m.box(-3, my - 2, mz, 2, my, mz, 0x6a1a2a, M_GLOSS);
      m.box(-2, my - 2, mz, 1, my - 2, mz, TG, M_BASE);
    } else {
      m.set(-4, my, mz, DR, M_BASE); m.box(-3, my - 1, mz, -2, my - 1, mz, DR, M_BASE); m.set(-1, my, mz, DR, M_BASE); m.set(0, my, mz, DR, M_BASE); m.box(1, my - 1, mz, 2, my - 1, mz, DR, M_BASE); m.set(3, my, mz, DR, M_BASE);
    }
    return m;
  };
  for (const k of ['open', 'happy', 'closed', 'heart']) rig.add('eyes_' + k, eyes(k), [0, HY, FZ], { parent: 'head', hidden: k !== 'open', flat: true });
  for (const k of ['open', 'chomp', 'smile']) rig.add('mouth_' + k, mouth(k), [0, HY, mouthZ], { parent: 'head', hidden: k !== 'smile', flat: true });
  rig.upload(R);
  rig.kind = key; rig.A = A; rig.headY = HY;
  return rig;
};

/* ==================================================================
   ICE CREAM
   ================================================================== */
V.FLAVORS = [
  { key: 'strawberry', col: 0xf79ab6, dark: 0xe2789a, bits: 0xd84a6e, name: 0 },
  { key: 'mint',       col: 0x92dcb0, dark: 0x6cc595, bits: 0x4a3226, name: 1 },
  { key: 'grape',      col: 0xc9a4f2, dark: 0xa985dc, bits: 0x8a5ccf, name: 2 },
  { key: 'lemon',      col: 0xffe27a, dark: 0xf2c94f, bits: 0xfff6c8, name: 3 },
  { key: 'choco',      col: 0xa86a45, dark: 0x8a5233, bits: 0x5a3220, name: 4 },
  { key: 'soda',       col: 0x9fd8f7, dark: 0x74bfe8, bits: 0xffffff, name: 5 },
];
const SPRINK = [0xff4d6d, 0x4dabf7, 0xffffff, 0x69db7c, 0xb197fc, 0xffd43b, 0xff922b];
/* scoop: radius ~8.5 voxels. local origin at bottom centre */
V.SCOOP_R = 8.5; V.SCOOP_H = 12;
V.buildScoop = function (R, fl, variant) {
  const m = new V.VoxModel();
  const Rr = 8.5;
  const seed = fl.name * 10 + variant;
  // lip (ruffled bottom ring)
  for (let y = 0; y <= 2; y++) {
    for (let x = -11; x <= 11; x++) for (let z = -11; z <= 11; z++) {
      const a = Math.atan2(z, x), d = Math.hypot(x + 0.5, z + 0.5);
      const rr = Rr + 0.9 + Math.sin(a * 7 + seed) * 0.8 - y * 0.25;
      if (d <= rr) m.set(x, y, z, V.varyHex(fl.dark, 0.05, V.hash3(x, y, z + seed)), M_CREAM);
    }
  }
  // dome
  m.ellipsoid(-0.0, 3.2, 0.0, Rr + 0.3, 9.2, Rr + 0.3, (x, y, z) => {
    const r = V.hash3(x, y, z + seed * 3);
    if (r < 0.06) return fl.bits;
    return V.varyHex(fl.col, 0.06, r, V.hash3(z, y, x));
  }, M_CREAM, (x, y, z) => y >= 3);
  // swirl highlight ridge
  for (let k = 0; k < 40; k++) {
    const t = k / 40, a = t * Math.PI * 5 + seed, rr = (1 - t) * 6.5, yy = 6 + t * 6;
    const x = Math.round(Math.cos(a) * rr), z = Math.round(Math.sin(a) * rr), y = Math.round(yy);
    if (m.has(x, y, z) && !m.has(x, y + 1, z)) m.set(x, y + 1, z, V.mulHex(fl.col, 1.04), M_CREAM);
  }
  if (variant === 1) {
    // sprinkles on top surface
    const r = V.rng(seed + 99);
    for (let i = 0; i < 46; i++) {
      const x = Math.round((r() * 2 - 1) * 7), z = Math.round((r() * 2 - 1) * 7);
      let top = -1; for (let y = 14; y >= 0; y--) if (m.has(x, y, z)) { top = y; break; }
      if (top > 4) m.set(x, top + 1, z, SPRINK[Math.floor(r() * SPRINK.length)], M_GLOSS);
    }
  }
  const mb = m.toMesh({ size: VS, pivot: [0, 0, 0], mats: MATS });
  return R ? R.mesh(mb) : mb;
};

/* cone: tip at y=0, rim at top. Built as a voxel model we can recolour (stains) */
V.CONE_H = 22; V.CONE_R = 7.6;
V.buildConeModel = function () {
  const m = new V.VoxModel();
  const H = V.CONE_H, Rt = V.CONE_R;
  for (let y = 0; y <= H; y++) {
    const r = 1.2 + (Rt - 1.2) * (y / H);
    for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
      const d = Math.hypot(x + 0.5, z + 0.5);
      if (d > r) continue;
      if (d < r - 2.2 && y < H - 1) continue; // hollow
      const a = Math.atan2(z + 0.5, x + 0.5);
      // waffle diamond pattern
      const u = a * 7 / Math.PI + y * 0.42, v = a * 7 / Math.PI - y * 0.42;
      const line = (Math.abs(u - Math.round(u)) < 0.14 || Math.abs(v - Math.round(v)) < 0.14);
      const base = line ? 0xd9893e : (V.hash3(x, y, z) < 0.5 ? 0xf4b45f : 0xf0aa52);
      m.set(x, y, z, V.varyHex(base, 0.04, V.hash3(x, y, z + 5)), M_CONE);
    }
  }
  // rim
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    const d = Math.hypot(x + 0.5, z + 0.5);
    if (d <= Rt + 0.9 && d >= Rt - 2.4) { m.set(x, H, z, V.varyHex(0xf7c071, 0.04, V.hash3(x, H, z)), M_CONE); m.set(x, H + 1, z, V.varyHex(0xf9c87d, 0.04, V.hash3(x, H + 1, z)), M_CONE); }
  }
  // filled top (ice cream sits)
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) if (Math.hypot(x + 0.5, z + 0.5) < Rt - 1.8) m.set(x, H, z, 0xfff3e0, M_CREAM);
  return m;
};
V.buildCone = function (R) {
  const model = V.buildConeModel();
  const mb = model.toMesh({ size: VS, pivot: [0, 0, 0], mats: MATS, keepMap: true });
  const mesh = R.mesh(mb.data(), true);
  return { model, mb, mesh, vmap: mb.vmap, stain: new Map(), dirty: false };
};
/* recolour voxels of a cone mesh in place (stain) */
V.stainCone = function (cone, vx, vy, vz, col, amt) {
  const k = V.VK(vx, vy, vz);
  const rng = cone.vmap.get(k);
  if (!rng) return false;
  const v = cone.model.map.get(k); if (v === undefined) return false;
  const cur = (cone.stain.get(k) || 0) + amt;
  cone.stain.set(k, cur);
  const orig = v & 0xffffff;
  const c = V.mixHex(orig, col, Math.min(0.85, cur));
  const u8 = cone.mb.u8;
  for (let i = rng[0]; i < rng[1]; i++) { const b = i * V.STRIDE; u8[b + 16] = (c >> 16) & 255; u8[b + 17] = (c >> 8) & 255; u8[b + 18] = c & 255; }
  cone.dirty = true;
  return true;
};

/* restore a cone's original colours so it can be reused */
V.resetCone = function (cone) {
  const u8 = cone.mb.u8;
  for (const [k] of cone.stain) {
    const rng = cone.vmap.get(k), v = cone.model.map.get(k);
    if (!rng || v === undefined) continue;
    const c = v & 0xffffff;
    for (let i = rng[0]; i < rng[1]; i++) { const b = i * V.STRIDE; u8[b + 16] = (c >> 16) & 255; u8[b + 17] = (c >> 8) & 255; u8[b + 18] = c & 255; }
  }
  cone.stain.clear();
  cone.dirty = true;
};
V.buildCherry = function (R) {
  const m = new V.VoxModel();
  m.ellipsoid(0, 3, 0, 3.4, 3.2, 3.4, (x, y, z) => V.varyHex(0xe8304a, 0.05, V.hash3(x, y, z)), M_GLOSS);
  m.set(-1, 5, 1, 0xff8a9a, M_GLOW);
  for (let k = 0; k < 6; k++) m.set(Math.round(k * 0.4), 6 + k, 0, 0x3f9a3a, M_BASE);
  m.box(2, 10, 0, 4, 11, 1, 0x5cc85a, M_LEAF);
  return R.mesh(m.toMesh({ size: VS, pivot: [0, 0, 0], mats: MATS }));
};

/* ==================================================================
   SMALL PROPS / PARTICLE SHAPES
   ================================================================== */
V.buildUnitCube = function () {
  const set = new V.BoxSet();
  set.add(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, 0xffffff, { mat: MAT.base, occ: false, aoScale: 0 });
  return V.bakeBoxes(set, null);
};
/* flat glossy liquid blob (unit radius ~1) for puddles */
V.buildPuddleBlob = function () {
  const m = new V.VoxModel();
  for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) {
    const d = Math.hypot(x + 0.5, z + 0.5);
    if (d <= 6) { m.set(x, 0, z, 0xffffff, M_GLOSS); if (d <= 3.6) m.set(x, 1, z, 0xffffff, M_GLOSS); }
  }
  return m.toMesh({ size: 1 / 6, pivot: [0, 0, 0], mats: MATS });
};
V.buildHeart = function () {
  const m = new V.VoxModel();
  const rows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'X') { m.set(i - 3, 5 - j, 0, 0xffffff, M_GLOSS); m.set(i - 3, 5 - j, 1, 0xffffff, M_GLOSS); } });
  m.set(-2, 4, 2, 0xffffff, M_GLOW);
  return m.toMesh({ size: 1 / 7, pivot: [0, 2.5, 0.5], mats: MATS });
};
V.buildStarShape = function () {
  const m = new V.VoxModel();
  const rows = ['....X....', '...XXX...', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '.XXX.XXX.', '.XX...XX.'];
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'X') { m.set(i - 4, 6 - j, 0, 0xffffff, M_GLOSS); m.set(i - 4, 6 - j, 1, 0xffffff, M_GLOSS); } });
  return m.toMesh({ size: 1 / 9, pivot: [0, 3.5, 0.5], mats: MATS });
};
/* big HUD star with a face */
V.buildBigStar = function (R) {
  const m = new V.VoxModel();
  const N = 5, Ro = 15, Ri = 6.8;
  const inside = (x, y) => {
    const a = Math.atan2(y, x) + Math.PI / 2, r = Math.hypot(x, y);
    const seg = (Math.PI * 2) / N;
    let t = ((a % seg) + seg) % seg; t = Math.abs(t - seg / 2) / (seg / 2);
    const lim = Ri + (Ro - Ri) * (1 - t) * 1.0;
    return r <= lim;
  };
  for (let x = -16; x <= 16; x++) for (let y = -16; y <= 16; y++) {
    if (!inside(x + 0.5, y + 0.5)) continue;
    const r = Math.hypot(x + 0.5, y + 0.5);
    const d = Math.max(1, Math.round(4 - r * 0.18));
    for (let z = -d; z <= d; z++) m.set(x, y, z, r < 7 ? V.varyHex(0xffe45c, 0.03, V.hash3(x, y, z)) : V.varyHex(0xffcf3a, 0.04, V.hash3(x, y, z)), M_GLOSS);
  }
  // face
  const fz = 4;
  for (const ex of [-4, 3]) { m.box(ex, 0, fz, ex + 1, 2, fz, 0x5a3a10, M_GLOSS); m.set(ex + 1, 2, fz + 1, 0xffffff, M_GLOW); }
  m.box(-2, -4, fz, 1, -4, fz, 0x5a3a10, M_BASE); m.set(-3, -3, fz, 0x5a3a10, M_BASE); m.set(2, -3, fz, 0x5a3a10, M_BASE);
  m.box(-7, -2, fz - 1, -6, -2, fz - 1, 0xff9f9f, M_BASE); m.box(5, -2, fz - 1, 6, -2, fz - 1, 0xff9f9f, M_BASE);
  return R.mesh(m.toMesh({ size: 1 / 32, pivot: [0, 0, 0], mats: MATS }));
};

/* flowers: returns mesh data with sway weights by height */
V.buildFlower = function (petal, center, seed) {
  const m = new V.VoxModel();
  const r = V.rng(seed);
  const h = 6 + Math.floor(r() * 3);
  for (let y = 0; y < h; y++) m.set(0, y, 0, 0x3f9f45, M_LEAF);
  m.box(1, 2, 0, 2, 2, 0, 0x55b84f, M_LEAF); m.box(-2, 3, 0, -1, 3, 0, 0x55b84f, M_LEAF);
  const cy = h;
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) m.set(dx, cy, dz, petal, M_BASE);
  for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) m.set(dx, cy, dz, petal, M_BASE);
  m.set(0, cy, 0, center, M_GLOSS); m.set(0, cy + 1, 0, center, M_GLOSS);
  return m.toMesh({ size: 0.055, pivot: [0, 0, 0], mats: MATS, sway: (x, y) => Math.min(1, y / 9) });
};
V.buildTuft = function (seed) {
  const m = new V.VoxModel();
  const r = V.rng(seed);
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * 3) - 1, z = Math.floor(r() * 3) - 1, h = 1 + Math.floor(r() * 3);
    for (let y = 0; y < h; y++) m.set(x, y, z, V.varyHex(0x6fae38, 0.1, r()), M_LEAF);
  }
  return m.toMesh({ size: 0.075, pivot: [0, 0, 0], mats: MATS, sway: (x, y) => Math.min(1, y / 3) });
};
V.buildButterfly = function (R, col) {
  const wing = new V.VoxModel();
  const rows = ['XX..', 'XXX.', 'XXXX', '.XXX', 'XXX.', 'XX..'];
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'X') wing.set(i + 1, 0, j - 3, (i + j) % 3 === 0 ? 0xffffff : col, M_GLOSS); });
  const body = new V.VoxModel(); body.box(0, 0, -3, 0, 0, 2, 0x3a2a2a, M_BASE);
  return { wing: R.mesh(wing.toMesh({ size: 0.045, pivot: [0, 0, 0], mats: MATS })), body: R.mesh(body.toMesh({ size: 0.045, pivot: [0, 0, 0], mats: MATS })) };
};
/* shop decorations: small cone stand, cupcake, flower pot, display tub */
V.buildCupcake = function (frost, seed) {
  const m = new V.VoxModel();
  m.lathe(0, 0, 0, 4, y => 3.2 + y * 0.25, (x, y, z) => ((x + z) & 1) ? 0xf7a6c4 : 0xffc0d6, M_BASE);
  m.lathe(0, 0, 5, 9, y => 4.6 - (y - 5) * 0.75, nz(frost, 0.05, seed), M_CREAM);
  const r = V.rng(seed);
  for (let i = 0; i < 12; i++) { const a = r() * 6.28, rr = r() * 3; const x = Math.round(Math.cos(a) * rr), z = Math.round(Math.sin(a) * rr); let t = 9; while (t > 4 && !m.has(x, t, z)) t--; m.set(x, t + 1, z, SPRINK[i % SPRINK.length], M_GLOSS); }
  m.ellipsoid(0, 10.5, 0, 1.3, 1.3, 1.3, 0xe8304a, M_GLOSS);
  return m.toMesh({ size: 0.06, pivot: [0, 0, 0], mats: MATS });
};
V.buildBigCone = function () {
  const m = new V.VoxModel();
  for (let y = 0; y <= 14; y++) {
    const r = 3.2 - y * 0.2;
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (Math.hypot(x + 0.5, z + 0.5) <= Math.max(0.6, r)) m.set(x, y, z, ((x + y + z) % 3 === 0) ? 0xd9893e : 0xf4b45f, M_CONE);
  }
  return m.toMesh({ size: 0.065, pivot: [0, 0, 0], mats: MATS });
};
V.buildFlowerPot = function (seed) {
  const m = new V.VoxModel();
  m.box(-3, 0, -3, 3, 4, 3, nz(0xb5683f, 0.05, seed), M_WOOD);
  m.box(-4, 4, -4, 4, 5, 4, nz(0xc77a4c, 0.05, seed), M_WOOD);
  const r = V.rng(seed);
  for (let i = 0; i < 26; i++) { const x = Math.floor(r() * 7) - 3, z = Math.floor(r() * 7) - 3, y = 6 + Math.floor(r() * 4); m.set(x, y, z, V.varyHex(0x55b84f, 0.1, r()), M_LEAF); }
  for (const [x, y, z] of [[-2, 10, -1], [1, 11, 1], [2, 9, -2], [-1, 9, 2]]) { m.ellipsoid(x, y, z, 1.4, 1.1, 1.4, 0xff86b8, M_BASE); m.set(x, y + 1, z, 0xffe066, M_GLOSS); }
  return m.toMesh({ size: 0.06, pivot: [0, 0, 0], mats: MATS, sway: (x, y) => y > 6 ? 0.3 : 0 });
};
V.buildTub = function (fl) {
  const m = new V.VoxModel();
  m.box(-5, 0, -5, 5, 0, 5, 0xeef7f7, M_BASE);
  m.ellipsoid(0, 3.6, 0, 5.4, 4.6, 5.4, (x, y, z) => { const r = V.hash3(x, y, z); return r < 0.07 ? fl.bits : V.varyHex(fl.col, 0.06, r); }, M_CREAM, (x, y) => y >= 1);
  // ruffled lip
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) { const d = Math.hypot(x + 0.5, z + 0.5); if (d <= 5.9 && d > 4.2 && ((x + z) & 1)) m.set(x, 1, z, fl.dark, M_CREAM); }
  return m.toMesh({ size: 0.058, pivot: [0, 0, 0], mats: MATS });
};
})();
