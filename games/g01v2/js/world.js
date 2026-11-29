/* world.js — static voxel world: ground, paths, the ice-cream shop, trees, hills, clouds, props */
(function () {
'use strict';
const V = window.V;
const MAT = V.MAT;

const PAL = V.PAL = {
  grass: [0x7aa63a, 0x84ad3f, 0x8db447, 0x73a036, 0x7fa93d, 0x92b84c],
  grassSide: 0x86b23e,
  pathTan: [0xeec79c, 0xf3d2aa, 0xe2b98f, 0xf6d9b4],
  pathTerra: [0xd08a5c, 0xc77d50, 0xdb9a6a, 0xbf744a],
  brick: [0xa99be6, 0xd3a2dc, 0xf4a8c8, 0x9fd8b2, 0x86bde6, 0x92bdf0, 0xf2d27a, 0xb6d79a, 0xbcaaf0],
  pillar: [0xf5a9c2, 0xc8a6ea, 0xf6cf74, 0x9fd0ef, 0xa9e0c6],
  counter: [0x7fd4da, 0xa5e3e2, 0x63c3cc, 0xc2efea, 0x8edbe0, 0x9ad7f0],
  roof: [0xf2a656, 0xf6b464, 0xec9d4c, 0xf8bf6c, 0xe99448],
  roofCube: [0xf7a440, 0xffc15a, 0xf29a35],
  awnLight: 0xc4f0f4, awnCyan: 0x52c3d6, awnMid: 0x8fdcea,
  wood: [0xa4673b, 0x8e5631, 0xb57646],
  woodLight: [0xe5a659, 0xd99447, 0xeeb36a],
  leaf: [0x4f9d4f, 0x5aa957, 0x3f8c45, 0x66b35c, 0x478f47],
  leafLight: [0x8dbb47, 0x9cc552, 0x7eaf3f, 0xa9cd5d, 0x8ab544],
  trunk: [0x7a4426, 0x6b3b21, 0x87502e],
  hill: [0x7fcf9a, 0x6cc2a0, 0x8ed8b4, 0x9db8e8, 0xa999dd, 0x74b7d6, 0x93d48a],
};

function pick(arr, r) { return arr[Math.floor(r * arr.length) % arr.length]; }

V.buildWorld = function (R) {
  const rnd = V.rng(20261129);
  const occ = new V.Occupancy(0.5);
  const sets = {
    ground: new V.BoxSet(), shop: new V.BoxSet(), roof: new V.BoxSet(), foliage: new V.BoxSet(), far: new V.BoxSet(),
    glass: new V.BoxSet(), clouds: new V.BoxSet(), deco: new V.BoxSet(),
  };
  const W = {}; // returned info
  const g = sets.ground, sh = sets.shop, rf = sets.roof, fo = sets.foliage, far = sets.far, gl = sets.glass, de = sets.deco;

  /* ---------------- layout constants ---------------- */
  const SX0 = -4.3, SX1 = 3.9, SZ0 = -4.6, SZ1 = 0.0, EAVE = 4.0;
  W.shop = { x0: SX0, x1: SX1, z0: SZ0, z1: SZ1, eave: EAVE };

  /* ---------------- ground ---------------- */
  const tanPath = (x, z) => (z > 0.0 && z < 2.7 && x > -4.6 && x < 5.2);
  const terraPath = (x, z) => (x > -8.4 && x < -6.6 && z > -6 && z < 8.6) || (z > 7.0 && z < 8.6 && x > -8.4 && x < 1.5);
  W.isPath = (x, z) => tanPath(x, z) || terraPath(x, z);
  const T = 1.0;
  for (let ix = -28; ix < 26; ix++) for (let iz = -30; iz < 20; iz++) {
    const x = ix * T, z = iz * T, cx = x + T / 2, cz = z + T / 2;
    const r = V.hash3(ix, iz, 3), r2 = V.hash3(ix, iz, 9);
    if (W.isPath(cx, cz)) {
      const terra = !tanPath(cx, cz);
      const pal = terra ? PAL.pathTerra : PAL.pathTan;
      const top = -0.08;
      const horiz = (ix + iz) & 1;
      for (let k = 0; k < 2; k++) {
        const rr = V.hash3(ix, iz, 20 + k);
        const c = V.varyHex(pick(pal, rr), 0.05, V.hash3(ix, iz, 30 + k));
        const tt = top + (rr - 0.5) * 0.02;
        if (horiz) g.add(x + 0.03, -0.3, z + k * 0.5 + 0.03, x + T - 0.03, tt, z + k * 0.5 + 0.47, c, { mat: MAT.tile, skip: 8 });
        else g.add(x + k * 0.5 + 0.03, -0.3, z + 0.03, x + k * 0.5 + 0.47, tt, z + T - 0.03, c, { mat: MAT.tile, skip: 8 });
      }
      g.add(x, -0.5, z, x + T, -0.13, z + T, terra ? 0xa8714c : 0xc9a882, { mat: MAT.flat, aoScale: 0.4, skip: 8 });
      continue;
    }
    const c = V.varyHex(pick(PAL.grass, r2), 0.035, V.hash3(ix, iz, 11), V.hash3(ix, iz, 12));
    g.add(x, -0.5, z, x + T, 0, z + T, c, { mat: MAT.grass, skip: 8 });
  }
  // raised grass curbs along the terracotta path (like the concept's bordered lawn)
  for (let z = -6; z < 7; z += 1) {
    for (const x of [-8.62, -6.6]) g.add(x, -0.1, z + 0.02, x + 0.22, 0.12, z + 0.98, V.varyHex(0x86b43e, 0.05, rnd()), { mat: MAT.grass });
  }
  for (let x = -6.6; x < 1.5; x += 1) {
    g.add(x + 0.02, -0.1, 6.78, x + 0.98, 0.12, 7.0, V.varyHex(0x86b43e, 0.05, rnd()), { mat: MAT.grass });
    g.add(x + 0.02, -0.1, 8.6, x + 0.98, 0.12, 8.82, V.varyHex(0x86b43e, 0.05, rnd()), { mat: MAT.grass });
  }
  // far ground: big tiles out to the horizon (the vertex shader bends it down)
  for (let ix = -30; ix < 30; ix++) for (let iz = -30; iz < 10; iz++) {
    const x = ix * 3, z = iz * 3;
    if (x >= -28 && x < 26 && z >= -30 && z < 20) continue;
    const r = V.hash3(ix, iz, 5);
    g.add(x, -1, z, x + 3, 0, z + 3, V.varyHex(pick(PAL.grass, r), 0.05, V.hash3(ix, iz, 6)), { mat: MAT.grass, occ: false, aoScale: 0, skip: 59, sub: 9 });
  }
  W.groundH = () => 0;

  /* ---------------- shop: cross-gable facade ----------------
     left section: front-facing gable (pastel bricks, stepped verge)
     right section: opening + pillars under a big front roof slope + awning */
  const BH = 0.45, GAP = 0.035, WT = 0.5;
  let lastC = -1;
  const brickColor = (r) => { let c; let k = 0; do { c = pick(PAL.brick, (r + k * 0.37) % 1); k++; } while (c === lastC && k < 6); lastC = c; return V.varyHex(c, 0.035, (r * 7.3) % 1); };
  const LX0 = SX0, LX1 = -0.95;                 // left gable section
  const PEAKX = (LX0 + LX1) / 2, HALFW = (LX1 - LX0) / 2;
  const GABLE_H = 2.05;
  W.gable = { x0: LX0, x1: LX1, peakX: PEAKX, peakY: EAVE + GABLE_H };
  // front wall of the left section (with triangular gable top)
  for (let row = 0; ; row++) {
    const y0 = row * BH, y1 = y0 + BH - GAP;
    let xa = LX0, xb = LX1;
    if (y0 >= EAVE - 0.01) {
      const inset = (y0 + BH - EAVE) / GABLE_H * HALFW;
      xa = LX0 + inset; xb = LX1 - inset;
      if (xb - xa < 0.5) break;
    }
    const L = 0.94;
    let x = xa - (row & 1 ? L * 0.5 : 0);
    while (x < xb - 0.01) {
      const x0 = Math.max(x, xa), x1 = Math.min(x + L, xb);
      if (x1 - x0 > 0.14) sh.add(x0 + GAP / 2, y0, SZ1 - WT, x1 - GAP / 2, y1, SZ1, brickColor(rnd()), { mat: MAT.brick });
      x += L;
    }
  }
  // left side wall (barely visible, keeps the volume solid)
  for (let row = 0; row * BH < EAVE - 0.01; row++) {
    const y0 = row * BH, y1 = y0 + BH - GAP;
    for (let z = SZ0 - (row & 1) * 0.47; z < SZ1 - WT - 0.01; z += 0.94) {
      const z0 = Math.max(z, SZ0), z1 = Math.min(z + 0.94, SZ1 - WT);
      if (z1 - z0 > 0.14) sh.add(SX0, y0, z0 + GAP / 2, SX0 + WT, y1, z1 - GAP / 2, brickColor(rnd()), { mat: MAT.brick });
    }
  }
  // right section front: pillars + opening + bricks
  const OPEN_X0 = LX1 + 0.55, OPEN_X1 = 2.55, OPEN_Y0 = 1.0, OPEN_Y1 = 3.3;
  W.opening = { x0: OPEN_X0, x1: OPEN_X1, y0: OPEN_Y0, y1: OPEN_Y1 };
  const PL0 = LX1, PR1 = OPEN_X1 + 0.6;
  for (let row = 0; row * BH < EAVE - 0.01; row++) {
    const y0 = row * BH, y1 = y0 + BH - GAP;
    const L = 0.94;
    let x = PR1 - (row & 1 ? L * 0.5 : 0);
    while (x < SX1 - 0.01) {
      const x0 = Math.max(x, PR1), x1 = Math.min(x + L, SX1);
      if (x1 - x0 > 0.14) sh.add(x0 + GAP / 2, y0, SZ1 - WT, x1 - GAP / 2, y1, SZ1, brickColor(rnd()), { mat: MAT.brick });
      x += L;
    }
    // under the opening
    if (y1 <= OPEN_Y0) for (let xx = OPEN_X0 - (row & 1) * 0.47; xx < OPEN_X1 - 0.01; xx += 0.94) {
      const x0 = Math.max(xx, OPEN_X0), x1 = Math.min(xx + 0.94, OPEN_X1);
      if (x1 - x0 > 0.14) sh.add(x0 + GAP / 2, y0, SZ1 - WT, x1 - GAP / 2, y1, SZ1 - 0.04, brickColor(rnd()), { mat: MAT.brick });
    }
  }
  // lintel above the opening
  for (let x = OPEN_X0; x < OPEN_X1 - 0.01; x += 0.94) sh.add(x + GAP / 2, OPEN_Y1 + 0.02, SZ1 - WT, Math.min(x + 0.94, OPEN_X1) - GAP / 2, EAVE - GAP, SZ1 - 0.02, brickColor(rnd()), { mat: MAT.brick });
  // right side wall
  for (let row = 0; row * BH < EAVE - 0.01; row++) {
    const y0 = row * BH, y1 = y0 + BH - GAP;
    for (let z = SZ0 - (row & 1) * 0.47; z < SZ1 - WT - 0.01; z += 0.94) {
      const z0 = Math.max(z, SZ0), z1 = Math.min(z + 0.94, SZ1 - WT);
      if (z1 - z0 > 0.14) sh.add(SX1 - WT, y0, z0 + GAP / 2, SX1, y1, z1 - GAP / 2, brickColor(rnd()), { mat: MAT.brick });
    }
  }
  // pillars (stacked big blocks)
  const pillar = (x0, x1, cols) => {
    let y = 0, i = 0;
    while (y < EAVE - 0.01) {
      const h = Math.min(0.62, EAVE - y);
      sh.add(x0, y, SZ1 - WT - 0.02, x1, y + h - GAP, SZ1 + 0.1, V.varyHex(cols[i % cols.length], 0.025, rnd()), { mat: MAT.brick });
      y += h; i++;
    }
  };
  pillar(PL0, OPEN_X0, [0x9fd0ef, 0xc8a6ea, 0xf5a9c2, 0xc8a6ea, 0xf5a9c2, 0xf6cf74]);
  pillar(OPEN_X1, PR1, [0x9fd0ef, 0xa9e0c6, 0xf6cf74, 0xf6cf74, 0xf5a9c2, 0xf5a9c2]);
  // interior
  const IZ = -1.9;
  for (let x = OPEN_X0; x < OPEN_X1 - 0.01; x += 0.6) for (let y = OPEN_Y0 - 0.1; y < OPEN_Y1 + 0.1; y += 0.52) {
    sh.add(x, y, IZ - 0.3, Math.min(x + 0.58, OPEN_X1), y + 0.5, IZ, V.varyHex(0xd2ac84, 0.06, rnd()), { mat: MAT.wood });
  }
  sh.add(OPEN_X0 - 0.06, OPEN_Y0 - 0.1, IZ, OPEN_X0, OPEN_Y1, SZ1 - WT, 0xe0bd96, { mat: MAT.wood });
  sh.add(OPEN_X1, OPEN_Y0 - 0.1, IZ, OPEN_X1 + 0.06, OPEN_Y1, SZ1 - WT, 0xe0bd96, { mat: MAT.wood });
  sh.add(OPEN_X0, OPEN_Y1, IZ, OPEN_X1, OPEN_Y1 + 0.12, SZ1 - WT + 0.02, 0xf0dcc0, { mat: MAT.wood });
  sh.add(OPEN_X0 - 0.06, OPEN_Y0 - 0.14, IZ, OPEN_X1 + 0.06, OPEN_Y0, SZ1 + 0.38, 0xc89462, { mat: MAT.wood });
  W.ledgeY = OPEN_Y0; W.ledgeZ = [SZ1 - 0.35, SZ1 + 0.3];
  W.shelves = [];
  for (const sy of [1.62, 2.36]) {
    sh.add(OPEN_X0 + 0.06, sy - 0.08, IZ, OPEN_X1 - 0.06, sy, IZ + 0.5, V.varyHex(0x9a6038, 0.05, rnd()), { mat: MAT.wood });
    W.shelves.push({ y: sy, z: IZ + 0.25 });
  }
  sh.add(SX0 + WT, EAVE - 0.05, SZ0 + 0.2, SX1 - WT, EAVE + 0.05, SZ1 - WT, 0xd9b48b, { mat: MAT.wood, occ: false });

  /* ---------------- counter + glass case (in front of the gable/opening corner) ---------------- */
  const CX0 = -2.35, CX1 = 0.55, CZ0 = SZ1 + 0.1, CZ1 = 1.95, CH = 1.2;
  W.counter = { x0: CX0, x1: CX1, z0: CZ0, z1: CZ1, h: CH };
  const cblock = (x0, y0, z0, x1, y1, z1) => sh.add(x0, y0, z0, x1, y1, z1, V.varyHex(pick(PAL.counter, rnd()), 0.035, rnd()), { mat: MAT.brick });
  for (let row = 0; row < 2; row++) {
    const y0 = row * 0.53, y1 = y0 + 0.53 - GAP;
    const L = 0.6;
    for (let x = CX0 - (row & 1) * 0.3; x < CX1 - 0.01; x += L) {
      const x0 = Math.max(x, CX0), x1 = Math.min(x + L, CX1);
      if (x1 - x0 > 0.12) cblock(x0 + GAP / 2, y0, CZ1 - 0.5, x1 - GAP / 2, y1, CZ1);
    }
    for (let z = CZ0 + (row & 1) * 0.3; z < CZ1 - 0.5 - 0.01; z += 0.6) {
      const z1 = Math.min(z + 0.6, CZ1 - 0.5);
      if (z1 - z > 0.12) { cblock(CX0, y0, z + GAP / 2, CX0 + 0.5, y1, z1 - GAP / 2); cblock(CX1 - 0.5, y0, z + GAP / 2, CX1, y1, z1 - GAP / 2); }
    }
  }
  sh.add(CX0 + 0.45, 0, CZ0, CX1 - 0.45, CH - 0.16, CZ1 - 0.45, 0x6fc6cf, { mat: MAT.flat });
  for (let x = CX0 - 0.08; x < CX1 + 0.07; x += 0.56) {
    const x1 = Math.min(x + 0.56, CX1 + 0.08);
    sh.add(x + 0.015, CH - 0.15, CZ0, x1 - 0.015, CH, CZ1 + 0.1, V.varyHex(0xbdeeed, 0.03, rnd()), { mat: MAT.tile });
  }
  const GX0 = CX0 + 0.22, GX1 = CX1 - 0.22, GZ0 = 0.55, GZ1 = CZ1 - 0.08, GY0 = CH, GY1 = CH + 0.8;
  W.glass = { x0: GX0, x1: GX1, z0: GZ0, z1: GZ1, y0: GY0, y1: GY1 };
  sh.add(GX0, GY0, GZ0, GX1, GY0 + 0.07, GZ1, 0xf4fcfc, { mat: MAT.tile });
  sh.add(GX0 - 0.04, GY0, GZ0 - 0.06, GX1 + 0.04, GY1 + 0.04, GZ0 + 0.02, 0xe6f4f4, { mat: MAT.tile });
  for (const x of [GX0 - 0.05, GX1 - 0.01]) sh.add(x, GY0, GZ1 - 0.06, x + 0.06, GY1 - 0.22, GZ1 + 0.02, 0xe2f5f5, { mat: MAT.tile });
  sh.add(GX0 - 0.05, GY1 - 0.02, GZ0, GX1 + 0.05, GY1 + 0.04, GZ0 + 0.5, 0xe2f5f5, { mat: MAT.tile });
  gl.add(GX0, GY0 + 0.07, GZ1 - 0.035, GX1, GY1 - 0.22, GZ1, 0xd8f4ff, { mat: MAT.glass, occ: false });
  gl.add(GX0, GY1 - 0.22, GZ0 + 0.5, GX1, GY1 - 0.02, GZ1, 0xd8f4ff, { mat: MAT.glass, occ: false });
  gl.add(GX0 - 0.025, GY0 + 0.07, GZ0, GX0, GY1, GZ1, 0xd8f4ff, { mat: MAT.glass, occ: false });
  gl.add(GX1, GY0 + 0.07, GZ0, GX1 + 0.025, GY1, GZ1, 0xd8f4ff, { mat: MAT.glass, occ: false });

  /* ---------------- awning (big scalloped tiles) over the right section ---------------- */
  const AX0 = LX1 - 0.15, AX1 = SX1 + 0.2;
  const AROWS = 4;
  W.awning = { x0: AX0, x1: AX1, y: EAVE - 1.0, z: SZ1 + 1.7 };
  for (let r = 0; r < AROWS; r++) {
    const yTop = EAVE - 0.06 - r * 0.24;
    const z0 = SZ1 - 0.1 + r * 0.42, z1 = z0 + 0.55;
    const tw = 0.64;
    let i = 0;
    for (let x = AX0 - (r & 1) * tw * 0.5; x < AX1 - 0.05; x += tw, i++) {
      const x0 = Math.max(x, AX0), x1 = Math.min(x + tw, AX1);
      if (x1 - x0 < 0.2) continue;
      const light = ((i + r) & 1) === 0;
      const c = light ? V.varyHex(PAL.awnLight, 0.025, rnd()) : V.varyHex(r === AROWS - 1 ? PAL.awnCyan : PAL.awnMid, 0.035, rnd());
      rf.add(x0 + 0.02, yTop - 0.2, z0, x1 - 0.02, yTop, z1, c, { mat: MAT.tile });
      // rounded front lip of each shingle
      rf.add(x0 + 0.08, yTop - 0.27, z1 - 0.16, x1 - 0.08, yTop - 0.19, z1 - 0.02, c, { mat: MAT.tile });
      if (r === AROWS - 1) {
        rf.add(x0 + 0.05, yTop - 0.4, z1 - 0.2, x1 - 0.05, yTop - 0.26, z1 - 0.03, c, { mat: MAT.tile });
        rf.add(x0 + 0.13, yTop - 0.5, z1 - 0.18, x1 - 0.13, yTop - 0.39, z1 - 0.04, c, { mat: MAT.tile });
        rf.add(x0 + 0.22, yTop - 0.56, z1 - 0.15, x1 - 0.22, yTop - 0.49, z1 - 0.05, c, { mat: MAT.tile });
      }
    }
  }

  /* ---------------- roofs ---------------- */
  const roofTile = (x0, y0, z0, x1, y1, z1) => rf.add(x0, y0, z0, x1, y1, z1, V.varyHex(pick(PAL.roof, rnd()), 0.03, rnd()), { mat: MAT.tile, sub: 0.8 });
  const cube = (x, y, z, q) => rf.add(x, y, z, x + q * 1.6, y + q * 1.3, z + q * 1.5, pick(PAL.roofCube, rnd()), { mat: MAT.tile });
  // main roof over the right section: rows parallel to X stepping down toward the front
  const RIDGE = EAVE + 2.15, ROWS = 7;
  const zRidge = -2.1, zEave = SZ1 + 0.95;
  const MX0 = SX0 - 0.35, MX1 = SX1 + 0.4;
  W.roof = { ridge: RIDGE, zEave };
  const SLOPE = (RIDGE - EAVE) / (zEave - zRidge);
  for (let r = 0; r < ROWS; r++) {
    const za = zRidge + (zEave - zRidge) * r / ROWS - 0.06, zb = zRidge + (zEave - zRidge) * (r + 1) / ROWS + 0.04;
    const yTop = RIDGE - SLOPE * (za - zRidge) + 0.02;
    const rx0 = zb > -1.05 ? LX1 - 0.1 : MX0;
    const tw = 1.25, off = (r & 1) * 0.62 + (r % 3) * 0.1;
    for (let x = rx0 - off; x < MX1 - 0.05; x += tw) {
      const x0 = Math.max(x, rx0), x1 = Math.min(x + tw, MX1);
      if (x1 - x0 < 0.25) continue;
      rf.add(x0 + 0.035, yTop - 0.2, za, x1 - 0.035, yTop, zb, V.varyHex(pick(PAL.roof, rnd()), 0.035, rnd()), { mat: MAT.tile, sub: 0.7, shz: -SLOPE });
    }
    const yEnd = yTop - SLOPE * (zb - za);
    rf.add(MX1 - 0.22, yEnd - 0.3, za + 0.05, MX1 + 0.14, yTop + 0.06, zb, V.varyHex(0xf4a23c, 0.04, rnd()), { mat: MAT.tile });
    if (r > 0 && rnd() < 0.8) cube(rx0 + 1 + rnd() * (MX1 - rx0 - 2), yEnd + 0.02, zb - 0.3, 0.12 + rnd() * 0.06);
  }
  // eave row of little cubes (like the concept's crenellated eave)
  for (let x = LX1 + 0.1; x < MX1 - 0.2; x += 0.42 + rnd() * 0.3) cube(x, EAVE + 0.02 - 0.04, zEave - 0.28, 0.12 + rnd() * 0.05);
  for (let r = 0; r < 4; r++) {
    const yTop = RIDGE - 0.05 - r * 0.5;
    const z1 = zRidge - 0.1 - r * 0.62, z0 = z1 - 0.75;
    for (let x = MX0 + (r & 1) * 0.7; x < MX1 - 0.05; x += 1.4) roofTile(x + 0.03, yTop - 0.34, Math.max(z0, SZ0 - 0.6), Math.min(x + 1.4, MX1) - 0.03, yTop, z1);
    if (r === 0) roofTile(MX0, yTop - 0.34, z1, MX1, yTop, zRidge - 0.25);
  }
  rf.add(SX0 + 0.3, EAVE - 0.1, SZ0 + 0.3, SX1 - 0.3, RIDGE - 2.2, zRidge, 0xe39a40, { mat: MAT.flat, occ: false });
  // left gable roof: rows parallel to Z stepping down outward from the peak (front ends form the stepped verge)
  const GROWS = 6, zF = SZ1 + 0.75, zB = -1.6;
  for (let side = -1; side <= 1; side += 2) {
    for (let r = 0; r < GROWS; r++) {
      const yTop = W.gable.peakY + 0.45 - (GABLE_H + 0.4) * r / (GROWS - 1);
      const xa = PEAKX + side * (HALFW + 0.45) * r / GROWS, xb = PEAKX + side * (HALFW + 0.45) * (r + 1) / GROWS + side * 0.12;
      const x0 = Math.min(xa, xb) - (side < 0 ? 0 : 0.1), x1 = Math.max(xa, xb) + (side > 0 ? 0 : 0.1);
      const gslope = (GABLE_H + 0.4) / (GROWS - 1) / Math.abs(xb - xa);
      const tl = 1.2, off = (r & 1) * 0.6;
      for (let z = zB - off; z < zF - 0.05; z += tl) {
        const z0 = Math.max(z, zB), z1 = Math.min(z + tl, zF);
        if (z1 - z0 < 0.25) continue;
        // slope down outward: for side<0 (left) the tile rises toward +x
        const sh = side < 0 ? gslope : -gslope;
        const yb = side < 0 ? yTop - gslope * (x1 - x0) : yTop;
        rf.add(x0, yb - 0.22, z0 + 0.03, x1, yb, z1 - 0.03, V.varyHex(pick(PAL.roof, rnd()), 0.035, rnd()), { mat: MAT.tile, sub: 0.7, shx: sh });
      }
      // stepped verge block at the front end + little cubes
      rf.add(x0 - 0.04, yTop - 0.48, zF - 0.5, x1 + 0.04, yTop + 0.02, zF + 0.12, V.varyHex(0xf29d36, 0.05, rnd()), { mat: MAT.tile });
      if (r % 2 === 1) cube((x0 + x1) / 2 - 0.12, yTop + 0.02, zF - 0.32, 0.14);
    }
  }
  // crown on the gable peak
  rf.add(PEAKX - 0.34, W.gable.peakY + 0.4, zF - 0.6, PEAKX + 0.34, W.gable.peakY + 0.72, zF + 0.1, 0xffc15a, { mat: MAT.tile });
  cube(PEAKX - 0.15, W.gable.peakY + 0.72, zF - 0.35, 0.18);

  /* ---------------- trees ---------------- */
  W.trees = [];
  const tree = (x, z, s, light, seed) => {
    const r = V.rng(seed);
    const th = 2.6 * s;
    for (let y = 0; y < th; y += 0.5 * s) {
      const w = 0.42 * s * (y < 0.6 ? 1.25 : 1);
      fo.add(x - w, y, z - w, x + w, y + 0.5 * s, z + w, V.varyHex(pick(PAL.trunk, r()), 0.05, r()), { mat: MAT.wood });
    }
    const cy = th + 1.6 * s, R = 2.3 * s;
    const pal = light ? PAL.leafLight : PAL.leaf;
    const cs = 0.62 * s;
    const base = cy - R;
    for (let i = 0; i < 140; i++) {
      const a = r() * Math.PI * 2, u = r() * 2 - 1, rr = Math.cbrt(r()) * R;
      const px = x + Math.cos(a) * Math.sqrt(1 - u * u) * rr * 1.08, pz = z + Math.sin(a) * Math.sqrt(1 - u * u) * rr * 1.08, py = cy + u * rr * 0.85;
      const q = cs * (0.75 + r() * 0.6);
      const dd = Math.hypot(px - x, (py - cy) / 0.85, pz - z) / R;
      const bright = V.clamp((py - cy) / R * 0.5 + 0.5, 0, 1);
      const c = V.varyHex(V.mixHex(pick(pal, r()), light ? 0xb8d86a : 0x7cc06a, bright * 0.25), 0.07, r());
      const sw = (y) => V.clamp((y - base) / (2 * R), 0, 1) * 0.55 + 0.25;
      fo.add(px - q, py - q, pz - q, px + q, py + q, pz + q, c, { mat: MAT.leaf, sway: sw, aoScale: 0.8 });
    }
    W.trees.push({ x, z, cy, R, s });
  };
  tree(-8.6, -13.5, 1.3, false, 11);
  tree(8.6, 3.2, 1.12, true, 12);
  tree(9.5, -12.5, 0.95, false, 13);
  tree(3.3, -14.7, 0.85, true, 14);
  tree(17, -1.5, 1.0, false, 15);
  tree(-14, -14, 1.2, true, 16);
  tree(14, -16, 0.9, false, 17);
  tree(-2, -19, 0.9, true, 18);
  tree(-17, -4, 1.1, false, 19);
  tree(21, -9, 1.0, true, 20);

  /* ---------------- far hills (colourful block mounds) ---------------- */
  const mound = (x, z, R, H, seed, pal) => {
    const r = V.rng(seed);
    const cs = 1.1;
    for (let ix = -Math.ceil(R / cs); ix <= Math.ceil(R / cs); ix++) for (let iz = -Math.ceil(R / cs); iz <= Math.ceil(R / cs); iz++) {
      const px = x + ix * cs, pz = z + iz * cs;
      const d = Math.hypot(ix * cs, iz * cs) / R;
      if (d > 1) continue;
      const h = H * Math.sqrt(1 - d * d) * (0.92 + r() * 0.16);
      const layers = Math.max(1, Math.round(h / 0.9));
      for (let l = 0; l < layers; l++) {
        const y0 = l * h / layers, y1 = (l + 1) * h / layers;
        far.add(px, y0 - (l === 0 ? 6 : 0), pz, px + cs, y1, pz + cs, V.varyHex(pick(pal, r()), 0.06, r()), { mat: MAT.tile, aoScale: 0, skip: 8 });
      }
    }
  };
  mound(16.5, -8.5, 4.6, 4.8, 31, PAL.hill);
  mound(21, -19, 7, 6.5, 32, [0x86d18c, 0x9bd88f, 0x7cc785, 0xa6dd96, 0x9db8e8, 0xb4a6e6]);
  mound(31, -9, 7, 7, 33, [0x86d18c, 0x93cfa6, 0x9ab8e6, 0x7cc785, 0xa999dd]);
  mound(18, -31, 9, 6.5, 34, [0x7cc785, 0x8fd08a, 0xa0d898]);
  mound(7, -30, 8, 5.5, 35, [0x9fd6b0, 0xa8cdea, 0x9fd59a]);
  mound(-20, -22, 10, 7, 36, [0x9fd6b0, 0x98d39a, 0xb2dba6]);
  mound(-6, -34, 9, 6, 37, [0x8fd08a, 0x9fd6b0, 0xa6dd96]);

  // candy block pile in the meadow (background right)
  {
    const r = V.rng(41), cols = [0xf59ac6, 0xc49af0, 0xffd768, 0x9be3c4, 0xff9fb0, 0x9fd2f5];
    const px = 9.6, pz = 0.2;
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, rr = r() * 1.0, s = 0.32 + r() * 0.12;
      const lx = px + Math.cos(a) * rr * 1.4, lz = pz + Math.sin(a) * rr, ly = (1 - rr) * 0.6 * r();
      de.add(lx - s, ly, lz - s, lx + s, ly + s * 1.6, lz + s, pick(cols, r()), { mat: MAT.tile });
    }
  }

  /* ---------------- clouds ---------------- */
  W.cloudDefs = [];
  const cloud = (cx, cy, cz, R, seed) => {
    const set = new V.BoxSet();
    const r = V.rng(seed);
    const cs = 1.15;
    for (let i = 0; i < 90; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r());
      const lx = Math.cos(a) * rr * R * 1.6, lz = Math.sin(a) * rr * R * 0.6;
      const top = R * 0.9 * (1 - rr * rr) * (0.7 + r() * 0.5) + 0.6;
      const x0 = Math.round(lx / cs) * cs, z0 = Math.round(lz / cs) * cs;
      const ht = Math.round(top / cs) * cs;
      const c = V.mixHex(0xffffff, 0xf3f1ee, r());
      set.add(x0, 0, z0, x0 + cs, Math.max(cs, ht), z0 + cs, c, { mat: MAT.cloud, occ: false, aoScale: 0 });
    }
    W.cloudDefs.push({ set, x: cx, y: cy, z: cz, R });
  };
  cloud(23.8, -2.6, -29, 3.2, 51);
  cloud(33, -8.5, -27, 3.4, 52);
  cloud(1.5, -1.5, -43, 3.8, 53);
  cloud(24, -3.5, -48, 4.0, 54);
  cloud(-18, 1.5, -40, 4.2, 55);
  cloud(8, 9, -52, 4.6, 56);
  cloud(-6, 14, -60, 5.0, 57);
  cloud(30, 10, -55, 4.4, 58);

  /* ---------------- props: bushes, cactus pots, hedges ---------------- */
  const bush = (x, z, R, H, seed, pal, set) => {
    const r = V.rng(seed);
    const cs = 0.3;
    for (let ix = -Math.ceil(R / cs); ix <= Math.ceil(R / cs); ix++) for (let iz = -Math.ceil(R / cs); iz <= Math.ceil(R / cs); iz++) {
      const d = Math.hypot(ix, iz) * cs / R; if (d > 1) continue;
      const h = H * Math.sqrt(1 - d * d) * (0.85 + r() * 0.3);
      const px = x + ix * cs, pz = z + iz * cs;
      const c = V.varyHex(pick(pal, r()), 0.06, r());
      (set || fo).add(px, 0, pz, px + cs * 0.97, h, pz + cs * 0.97, c, { mat: MAT.leaf, sway: y => V.clamp(y / H, 0, 1) * 0.08 });
    }
  };
  const potPlant = (x, z, kind, seed) => {
    const r = V.rng(seed);
    // pot
    de.add(x - 0.32, 0, z - 0.32, x + 0.32, 0.42, z + 0.32, 0x9a5a3a, { mat: MAT.wood });
    de.add(x - 0.37, 0.36, z - 0.37, x + 0.37, 0.5, z + 0.37, 0xae6a44, { mat: MAT.wood });
    de.add(x - 0.27, 0.42, z - 0.27, x + 0.27, 0.48, z + 0.27, 0x5b3a26, { mat: MAT.flat });
    if (kind === 'cactus') {
      for (let y = 0.48; y < 1.45; y += 0.16) de.add(x - 0.2, y, z - 0.2, x + 0.2, y + 0.16, z + 0.2, V.varyHex(0x4fae4e, 0.08, r()), { mat: MAT.leaf });
      de.add(x + 0.2, 0.9, z - 0.1, x + 0.38, 1.05, z + 0.1, 0x4fae4e, { mat: MAT.leaf });
      de.add(x + 0.26, 1.05, z - 0.1, x + 0.42, 1.3, z + 0.1, 0x5bb956, { mat: MAT.leaf });
      de.add(x - 0.08, 1.45, z - 0.08, x + 0.08, 1.58, z + 0.08, 0xff8fb8, { mat: MAT.base });
    } else {
      bushPot(x, z, r);
    }
  };
  const bushPot = (x, z, r) => {
    for (let i = 0; i < 30; i++) {
      const a = r() * Math.PI * 2, u = r() * 2 - 1, rr = Math.cbrt(r()) * 0.42;
      const px = x + Math.cos(a) * Math.sqrt(1 - u * u) * rr, pz = z + Math.sin(a) * Math.sqrt(1 - u * u) * rr, py = 0.85 + u * rr * 0.9;
      const q = 0.12 + r() * 0.06;
      de.add(px - q, py - q, pz - q, px + q, py + q, pz + q, V.varyHex(pick(PAL.leaf, r()), 0.08, r()), { mat: MAT.leaf, sway: 0.05 });
    }
  };
  bush(-6.9, -4.7, 1.0, 1.7, 61, PAL.leaf);
  potPlant(-6.1, -2.4, 'cactus', 62);
  potPlant(-7.0, -2.9, 'bush', 63);
  bush(-9.2, -2.2, 0.9, 1.1, 64, PAL.leafLight);
  bush(5.3, -1.6, 0.75, 1.0, 65, PAL.leafLight);
  bush(-5.2, -7.4, 0.9, 1.3, 66, PAL.leaf);
  // foreground hedges (they will be blurred by depth of field)
  const hedge = (x, z, w, d, h, seed) => {
    const r = V.rng(seed);
    const cs = 0.5;
    for (let ix = 0; ix < w / cs; ix++) for (let iz = 0; iz < d / cs; iz++) {
      const ex = Math.min(ix, w / cs - 1 - ix), ez = Math.min(iz, d / cs - 1 - iz);
      const hh = h * (0.75 + r() * 0.35) * Math.min(1, 0.55 + 0.25 * Math.min(ex, ez));
      const px = x + ix * cs, pz = z + iz * cs;
      for (let y = 0; y < hh; y += cs) {
        const top = Math.min(y + cs, hh);
        fo.add(px + 0.01, y, pz + 0.01, px + cs - 0.01, top - 0.01, pz + cs - 0.01, V.varyHex(pick(PAL.leaf, r()), 0.08, r()), { mat: MAT.leaf, sway: 0.04 });
      }
    }
  };
  hedge(-12.5, 1.5, 3.5, 5.5, 1.7, 71);
  hedge(0.5, 8.6, 5.0, 3.0, 1.6, 72);

  /* ---------------- stools ---------------- */
  W.stools = [];
  const stool = (x, z) => {
    const r = V.rng(Math.round(x * 100 + z));
    const top = 0.72;
    for (const [dx, dz] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) {
      de.add(x + dx - 0.1, 0, z + dz - 0.1, x + dx + 0.1, top - 0.15, z + dz + 0.1, V.varyHex(0x9c5a2e, 0.06, r()), { mat: MAT.wood });
    }
    de.add(x - 0.37, 0.22, z - 0.06, x + 0.37, 0.33, z + 0.06, 0x8d5029, { mat: MAT.wood });
    de.add(x - 0.06, 0.22, z - 0.37, x + 0.06, 0.33, z + 0.37, 0x8d5029, { mat: MAT.wood });
    for (let i = 0; i < 3; i++) {
      de.add(x - 0.52, top - 0.15, z - 0.52 + i * 0.35, x + 0.52, top, z - 0.52 + i * 0.35 + 0.33, V.varyHex(pick(PAL.woodLight, r()), 0.05, r()), { mat: MAT.wood });
    }
    W.stools.push({ x, z, top });
  };
  stool(-1.0, 3.75);
  stool(0.35, 4.3);
  stool(1.7, 4.85);

  /* ---------------- bake ---------------- */
  const all = [g, sh, rf, fo, far, de];
  for (const s of all) for (const b of s.boxes) occ.insert(b);
  W.occ = occ;
  const meshes = {};
  for (const k of ['ground', 'shop', 'roof', 'foliage', 'far', 'deco']) meshes[k] = R.mesh(V.bakeBoxes(sets[k], occ));
  meshes.glass = R.mesh(V.bakeBoxes(sets.glass, null));
  W.clouds = W.cloudDefs.map(cd => { const o = new V.Occupancy(0.6); for (const b of cd.set.boxes) { b.opt.occ = true; o.insert(b); } return { mesh: R.mesh(V.bakeBoxes(cd.set, o)), x: cd.x, y: cd.y, z: cd.z, R: cd.R, model: V.M4.create(), vx: 0, puff: 0 }; });
  W.meshes = meshes;
  return W;
};
})();
