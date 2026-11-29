/* mesh.js — CPU mesh building: boxes (bricks, tiles…) and voxel models (characters, scoops…)
   Vertex layout (40 bytes):
     0  pos   float32 x3
     12 nor   int8 x4   (nx,ny,nz, sway)
     16 col   uint8 x4  (r,g,b, ao)
     20 uv    float32 x4 (u,v in [0,1] across the face, W,H face size in world units)
     36 mat   uint8 x4  (bevel, noise, gloss, flags)                                       */
(function () {
'use strict';
const V = window.V;
const STRIDE = 40;
V.STRIDE = STRIDE;
const UA = [1, 2, 0], VA = [2, 0, 1];
V.UA = UA; V.VA = VA;

/* material table: [bevel, noise, gloss, flags] in 0..1 */
V.MAT = {
  base:   [0.55, 0.22, 0.10, 0],
  gloss:  [0.30, 0.00, 0.95, 0],
  fur:    [0.20, 0.22, 0.03, 0],
  cream:  [0.50, 0.38, 0.40, 0],
  leaf:   [0.65, 0.35, 0.05, 0],
  wood:   [0.55, 0.35, 0.05, 0],
  brick:  [0.75, 0.20, 0.12, 0],
  tile:   [0.80, 0.18, 0.18, 0],
  glow:   [0.20, 0.00, 0.50, 1],
  cloud:  [0.60, 0.06, 0.00, 0.5],
  grass:  [0.28, 0.25, 0.02, 0],
  cone:   [0.45, 0.30, 0.10, 0],
  flat:   [0.15, 0.10, 0.10, 0],
  glass:  [0.10, 0.00, 1.00, 0],
};

class MeshBuilder {
  constructor(cap) {
    cap = cap || 4096;
    this.cap = cap; this.nv = 0; this.ni = 0;
    this.buf = new ArrayBuffer(cap * STRIDE);
    this._views();
    this.idx = new Uint32Array(cap * 2);
    this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9];
  }
  _views() { this.f32 = new Float32Array(this.buf); this.u8 = new Uint8Array(this.buf); this.i8 = new Int8Array(this.buf); }
  ensure(nv, ni) {
    if (this.nv + nv > this.cap) {
      let c = this.cap; while (this.nv + nv > c) c *= 2;
      const nb = new ArrayBuffer(c * STRIDE); new Uint8Array(nb).set(this.u8); this.buf = nb; this.cap = c; this._views();
    }
    if (this.ni + ni > this.idx.length) {
      let c = this.idx.length; while (this.ni + ni > c) c *= 2;
      const ni2 = new Uint32Array(c); ni2.set(this.idx); this.idx = ni2;
    }
  }
  vert(x, y, z, n, sway, col, ao, u, v, W, H, mat) {
    const i = this.nv++, o = i * 10, b = i * STRIDE;
    const f = this.f32, u8 = this.u8, i8 = this.i8;
    f[o] = x; f[o + 1] = y; f[o + 2] = z;
    i8[b + 12] = n[0] * 127; i8[b + 13] = n[1] * 127; i8[b + 14] = n[2] * 127; i8[b + 15] = Math.round(V.clamp(sway, 0, 1) * 127);
    u8[b + 16] = col[0]; u8[b + 17] = col[1]; u8[b + 18] = col[2]; u8[b + 19] = Math.round(V.clamp(ao, 0, 1) * 255);
    f[o + 5] = u; f[o + 6] = v; f[o + 7] = W; f[o + 8] = H;
    u8[b + 36] = mat[0] * 255; u8[b + 37] = mat[1] * 255; u8[b + 38] = mat[2] * 255; u8[b + 39] = mat[3] * 255;
    if (x < this.min[0]) this.min[0] = x; if (y < this.min[1]) this.min[1] = y; if (z < this.min[2]) this.min[2] = z;
    if (x > this.max[0]) this.max[0] = x; if (y > this.max[1]) this.max[1] = y; if (z > this.max[2]) this.max[2] = z;
    return i;
  }
  /* corners in (u,v) order (0,0)(1,0)(1,1)(0,1); s = +1/-1 for winding */
  quadIdx(i0, s, ao) {
    const I = this.idx; let k = this.ni;
    const flip = ao && (ao[0] + ao[2] < ao[1] + ao[3]);
    if (s > 0) {
      if (!flip) { I[k++] = i0; I[k++] = i0 + 1; I[k++] = i0 + 2; I[k++] = i0; I[k++] = i0 + 2; I[k++] = i0 + 3; }
      else { I[k++] = i0; I[k++] = i0 + 1; I[k++] = i0 + 3; I[k++] = i0 + 1; I[k++] = i0 + 2; I[k++] = i0 + 3; }
    } else {
      if (!flip) { I[k++] = i0; I[k++] = i0 + 2; I[k++] = i0 + 1; I[k++] = i0; I[k++] = i0 + 3; I[k++] = i0 + 2; }
      else { I[k++] = i0; I[k++] = i0 + 3; I[k++] = i0 + 1; I[k++] = i0 + 1; I[k++] = i0 + 3; I[k++] = i0 + 2; }
    }
    this.ni = k;
  }
  append(other, dx, dy, dz) {
    this.ensure(other.nv, other.ni);
    const base = this.nv;
    new Uint8Array(this.buf, base * STRIDE, other.nv * STRIDE).set(new Uint8Array(other.buf, 0, other.nv * STRIDE));
    if (dx || dy || dz) {
      for (let i = 0; i < other.nv; i++) { const o = (base + i) * 10; this.f32[o] += dx; this.f32[o + 1] += dy; this.f32[o + 2] += dz; }
    }
    for (let i = 0; i < other.ni; i++) this.idx[this.ni + i] = other.idx[i] + base;
    this.nv += other.nv; this.ni += other.ni;
    for (let k = 0; k < 3; k++) {
      const d = k === 0 ? dx : k === 1 ? dy : dz;
      this.min[k] = Math.min(this.min[k], other.min[k] + (d || 0)); this.max[k] = Math.max(this.max[k], other.max[k] + (d || 0));
    }
  }
  data() { return { vtx: new Uint8Array(this.buf, 0, this.nv * STRIDE), idx: this.idx.subarray(0, this.ni), nv: this.nv, ni: this.ni, min: this.min.slice(), max: this.max.slice() }; }
}
V.MeshBuilder = MeshBuilder;

const NORMALS = [];
for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const n = [0, 0, 0]; n[a] = s; NORMALS.push({ a, s, n }); }
V.NORMALS = NORMALS;

/* ============================================================
   BoxSet — collect boxes, bake with hemisphere AO against all boxes
   ============================================================ */
const AO_KERNEL = (function () {
  // fixed hemisphere directions in a local frame (t, b, n)
  const out = [], r = V.rng(77);
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.3, z = 0.25 + 0.75 * ((i * 0.618) % 1);
    const s = Math.sqrt(1 - z * z);
    out.push([Math.cos(a) * s, Math.sin(a) * s, z]);
  }
  out.push([0, 0, 1]);
  return out;
})();

class BoxSet {
  constructor() { this.boxes = []; }
  /* add box [x0,y0,z0]-[x1,y1,z1]; opt: {mat, sway (number | function(y)), occ (default true), sub (max seg), skip (bitmask of faces), aoScale} */
  add(x0, y0, z0, x1, y1, z1, color, opt) {
    const b = { mn: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], mx: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], color, opt: opt || {} };
    this.boxes.push(b); return b;
  }
  /* box from center + half sizes */
  addC(cx, cy, cz, hx, hy, hz, color, opt) { return this.add(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, color, opt); }
}
V.BoxSet = BoxSet;

/* occupancy hash shared by several BoxSets (so AO sees across sets) */
class Occupancy {
  constructor(cell) { this.cell = cell || 0.5; this.map = new Map(); }
  key(ix, iy, iz) { return (ix + 600) + (iy + 600) * 1200 + (iz + 600) * 1440000; }
  insert(b) {
    if (b.opt.occ === false) return;
    const c = this.cell;
    const x0 = Math.floor(b.mn[0] / c), x1 = Math.floor((b.mx[0] - 1e-6) / c);
    const y0 = Math.floor(b.mn[1] / c), y1 = Math.floor((b.mx[1] - 1e-6) / c);
    const z0 = Math.floor(b.mn[2] / c), z1 = Math.floor((b.mx[2] - 1e-6) / c);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4000) return; // giant boxes are ignored for AO
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const k = this.key(x, y, z); let l = this.map.get(k); if (!l) { l = []; this.map.set(k, l); } l.push(b);
    }
  }
  solid(x, y, z, except) {
    const c = this.cell;
    const l = this.map.get(this.key(Math.floor(x / c), Math.floor(y / c), Math.floor(z / c)));
    if (!l) return false;
    for (let i = 0; i < l.length; i++) {
      const b = l[i];
      if (b === except) continue;
      if (x > b.mn[0] && x < b.mx[0] && y > b.mn[1] && y < b.mx[1] && z > b.mn[2] && z < b.mx[2]) return true;
    }
    return false;
  }
}
V.Occupancy = Occupancy;

function aoAt(occ, p, n, a, self) {
  // local frame
  const ua = UA[a], va = VA[a];
  let occl = 0, wsum = 0;
  const radii = [0.13, 0.42];
  const wts = [1.0, 0.55];
  for (let ri = 0; ri < radii.length; ri++) {
    const R = radii[ri];
    for (let k = 0; k < AO_KERNEL.length; k++) {
      const d = AO_KERNEL[k];
      const q = [p[0] + n[0] * 0.025, p[1] + n[1] * 0.025, p[2] + n[2] * 0.025];
      q[ua] += d[0] * R; q[va] += d[1] * R; q[a] += n[a] * d[2] * R;
      if (occ.solid(q[0], q[1], q[2], null)) occl += wts[ri];
      wsum += wts[ri];
    }
  }
  return 1 - occl / wsum;
}

/* bake a BoxSet into a MeshBuilder. occ: Occupancy containing all boxes for AO */
V.bakeBoxes = function (set, occ, mb) {
  mb = mb || new MeshBuilder(set.boxes.length * 16 + 64);
  const col = [0, 0, 0];
  for (const b of set.boxes) {
    const o = b.opt, mat = o.mat || V.MAT.base;
    const C = V.rgb(b.color); col[0] = C[0] * 255; col[1] = C[1] * 255; col[2] = C[2] * 255;
    const sub = o.sub || 1.25;
    const aoScale = o.aoScale === undefined ? 1 : o.aoScale;
    for (let f = 0; f < 6; f++) {
      if (o.skip && (o.skip & (1 << f))) continue;
      const { a, s, n } = NORMALS[f];
      const ua = UA[a], va = VA[a];
      const plane = s > 0 ? b.mx[a] : b.mn[a];
      const W = b.mx[ua] - b.mn[ua], H = b.mx[va] - b.mn[va];
      if (W <= 0 || H <= 0) continue;
      // cull: face fully covered by other boxes? test 5 points just outside
      if (o.occ !== false && occ) {
        let covered = true;
        const pts = [[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.92, 0.92], [0.08, 0.92]];
        for (const [pu, pv] of pts) {
          const q = [0, 0, 0]; q[a] = plane + s * 0.012; q[ua] = b.mn[ua] + W * pu; q[va] = b.mn[va] + H * pv;
          if (!occ.solid(q[0], q[1], q[2], b)) { covered = false; break; }
        }
        if (covered) continue;
      }
      const nu = Math.max(1, Math.ceil(W / sub)), nvv = Math.max(1, Math.ceil(H / sub));
      // optional shear: y += shz*(z - z0) + shx*(x - x0)  (sloped roof tiles)
      const shz = o.shz || 0, shx = o.shx || 0;
      const shear = (shz || shx) ? (p) => { p[1] += shz * (p[2] - b.mn[2]) + shx * (p[0] - b.mn[0]); return p; } : null;
      let fn = n;
      if (shear) {
        const c0 = [0, 0, 0], c1 = [0, 0, 0], c3 = [0, 0, 0];
        c0[a] = plane; c0[ua] = b.mn[ua]; c0[va] = b.mn[va];
        c1[a] = plane; c1[ua] = b.mn[ua] + W; c1[va] = b.mn[va];
        c3[a] = plane; c3[ua] = b.mn[ua]; c3[va] = b.mn[va] + H;
        shear(c0); shear(c1); shear(c3);
        const e1 = V.v3.sub(c1, c0), e2 = V.v3.sub(c3, c0);
        fn = V.v3.norm(V.v3.scale(V.v3.cross(e1, e2), s));
      }
      // compute AO grid
      const aoG = [];
      for (let j = 0; j <= nvv; j++) for (let i = 0; i <= nu; i++) {
        const p = [0, 0, 0]; p[a] = plane; p[ua] = b.mn[ua] + W * i / nu; p[va] = b.mn[va] + H * j / nvv;
        let ao = occ && aoScale > 0 ? aoAt(occ, p, n, a, b) : 1;
        ao = 1 - (1 - ao) * aoScale;
        aoG.push(ao);
      }
      mb.ensure((nu * nvv) * 4, (nu * nvv) * 6);
      for (let j = 0; j < nvv; j++) for (let i = 0; i < nu; i++) {
        const i0 = mb.nv;
        const aos = [aoG[j * (nu + 1) + i], aoG[j * (nu + 1) + i + 1], aoG[(j + 1) * (nu + 1) + i + 1], aoG[(j + 1) * (nu + 1) + i]];
        const cu = [i / nu, (i + 1) / nu, (i + 1) / nu, i / nu], cv = [j / nvv, j / nvv, (j + 1) / nvv, (j + 1) / nvv];
        for (let k = 0; k < 4; k++) {
          const p = [0, 0, 0]; p[a] = plane; p[ua] = b.mn[ua] + W * cu[k]; p[va] = b.mn[va] + H * cv[k];
          const sw = typeof o.sway === 'function' ? o.sway(p[1], p) : (o.sway || 0);
          if (shear) shear(p);
          mb.vert(p[0], p[1], p[2], fn, sw, col, aos[k], cu[k], cv[k], W, H, mat);
        }
        mb.quadIdx(i0, s, aos);
      }
    }
  }
  return mb;
};

/* ============================================================
   VoxModel — sparse voxel grid painted with shapes
   ============================================================ */
const VK = (x, y, z) => (x + 512) + (y + 512) * 1024 + (z + 512) * 1048576;
V.VK = VK;
class VoxModel {
  constructor() { this.map = new Map(); }
  set(x, y, z, c, m) { this.map.set(VK(x, y, z), (c & 0xffffff) + (m || 0) * 16777216); }
  get(x, y, z) { return this.map.get(VK(x, y, z)); }
  has(x, y, z) { return this.map.has(VK(x, y, z)); }
  del(x, y, z) { this.map.delete(VK(x, y, z)); }
  /* paint existing voxel only */
  paint(x, y, z, c, m) { const k = VK(x, y, z); if (this.map.has(k)) this.map.set(k, (c & 0xffffff) + (m === undefined ? Math.floor(this.map.get(k) / 16777216) : m) * 16777216); }
  /* color can be number or function(x,y,z)->number|null */
  _c(c, x, y, z) { return typeof c === 'function' ? c(x, y, z) : c; }
  box(x0, y0, z0, x1, y1, z1, c, m) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const cc = this._c(c, x, y, z); if (cc === null || cc === undefined) continue; this.set(x, y, z, cc, m);
    }
  }
  /* rounded box: removes corners whose distance outside an inner box exceeds r */
  rbox(x0, y0, z0, x1, y1, z1, r, c, m) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r)), dz = Math.max(z0 + r - z, 0, z - (z1 - r));
      if (dx * dx + dy * dy + dz * dz > r * r + 0.5) continue;
      const cc = this._c(c, x, y, z); if (cc === null || cc === undefined) continue; this.set(x, y, z, cc, m);
    }
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, c, m, cond) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, dz = (z + 0.5 - cz) / rz;
          if (dx * dx + dy * dy + dz * dz > 1) continue;
          if (cond && !cond(x, y, z)) continue;
          const cc = this._c(c, x, y, z); if (cc === null || cc === undefined) continue; this.set(x, y, z, cc, m);
        }
  }
  /* vertical cylinder (axis y) with radius function r(y) */
  lathe(cx, cz, y0, y1, rf, c, m) {
    for (let y = y0; y <= y1; y++) {
      const r = rf(y); if (r <= 0) continue;
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++)
        for (let z = Math.floor(cz - r - 1); z <= Math.ceil(cz + r + 1); z++) {
          const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
          if (dx * dx + dz * dz > r * r) continue;
          const cc = this._c(c, x, y, z); if (cc === null || cc === undefined) continue; this.set(x, y, z, cc, m);
        }
    }
  }
  /* recolor every existing voxel by function(x,y,z,c,m) -> new color or undefined */
  recolor(fn) {
    for (const [k, v] of this.map) {
      const x = (k % 1024) - 512, y = (Math.floor(k / 1024) % 1024) - 512, z = Math.floor(k / 1048576) - 512;
      const c = v & 0xffffff, m = Math.floor(v / 16777216);
      const r = fn(x, y, z, c, m);
      if (r !== undefined && r !== null) this.map.set(k, (r & 0xffffff) + m * 16777216);
    }
  }
  forEach(fn) {
    for (const [k, v] of this.map) {
      fn((k % 1024) - 512, (Math.floor(k / 1024) % 1024) - 512, Math.floor(k / 1048576) - 512, v & 0xffffff, Math.floor(v / 16777216));
    }
  }
  /* is surface voxel (has an empty neighbour) */
  surface(x, y, z) {
    return !this.has(x + 1, y, z) || !this.has(x - 1, y, z) || !this.has(x, y + 1, z) || !this.has(x, y - 1, z) || !this.has(x, y, z + 1) || !this.has(x, y, z - 1);
  }
  bounds() {
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    this.forEach((x, y, z) => { mn[0] = Math.min(mn[0], x); mn[1] = Math.min(mn[1], y); mn[2] = Math.min(mn[2], z); mx[0] = Math.max(mx[0], x + 1); mx[1] = Math.max(mx[1], y + 1); mx[2] = Math.max(mx[2], z + 1); });
    return { mn, mx };
  }
  /* emit faces. opt: {size, pivot:[x,y,z] voxel units, mats: array of material arrays by id, sway: fn(x,y,z)->0..1, aoMin, keepMap (record vertex ranges per voxel)} */
  toMesh(opt) {
    const s = opt.size, pv = opt.pivot || [0, 0, 0];
    const mats = opt.mats || [V.MAT.base];
    const mb = opt.mb || new MeshBuilder(this.map.size * 6 + 64);
    const AOL = opt.aoLevels || [0.42, 0.64, 0.84, 1.0];
    const col = [0, 0, 0];
    const vmap = opt.keepMap ? new Map() : null;
    const has = (x, y, z) => this.map.has(VK(x, y, z));
    for (const [k, v] of this.map) {
      const x = (k % 1024) - 512, y = (Math.floor(k / 1024) % 1024) - 512, z = Math.floor(k / 1048576) - 512;
      const c = v & 0xffffff, m = Math.floor(v / 16777216);
      const mat = mats[m] || mats[0];
      col[0] = (c >> 16) & 255; col[1] = (c >> 8) & 255; col[2] = c & 255;
      const p = [x, y, z];
      let first = -1;
      for (let f = 0; f < 6; f++) {
        const { a, s: sg, n } = NORMALS[f];
        const q = [x, y, z]; q[a] += sg;
        if (has(q[0], q[1], q[2])) continue;
        const ua = UA[a], va = VA[a];
        // AO
        const aos = [0, 0, 0, 0];
        const cu = [0, 1, 1, 0], cvv = [0, 0, 1, 1];
        for (let kk = 0; kk < 4; kk++) {
          const du = cu[kk] ? 1 : -1, dv = cvv[kk] ? 1 : -1;
          const s1 = q.slice(); s1[ua] += du;
          const s2 = q.slice(); s2[va] += dv;
          const cc = q.slice(); cc[ua] += du; cc[va] += dv;
          const A = has(s1[0], s1[1], s1[2]) ? 1 : 0, B = has(s2[0], s2[1], s2[2]) ? 1 : 0, C = has(cc[0], cc[1], cc[2]) ? 1 : 0;
          aos[kk] = AOL[(A && B) ? 0 : 3 - (A + B + C)];
        }
        mb.ensure(4, 6);
        const i0 = mb.nv; if (first < 0) first = i0;
        for (let kk = 0; kk < 4; kk++) {
          const P = [x, y, z]; P[a] += sg > 0 ? 1 : 0; P[ua] += cu[kk]; P[va] += cvv[kk];
          const sw = opt.sway ? opt.sway(P[0], P[1], P[2]) : 0;
          mb.vert((P[0] - pv[0]) * s, (P[1] - pv[1]) * s, (P[2] - pv[2]) * s, n, sw, col, aos[kk], cu[kk], cvv[kk], s, s, mat);
        }
        mb.quadIdx(i0, sg, aos);
      }
      if (vmap && first >= 0) vmap.set(k, [first, mb.nv]);
    }
    if (vmap) mb.vmap = vmap;
    return mb;
  }
}
V.VoxModel = VoxModel;

})();
