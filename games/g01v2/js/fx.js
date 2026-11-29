/* fx.js — particle simulation (cubes, hearts, stars), falling drops, ground puddles, instanced rendering */
(function () {
'use strict';
const V = window.V;

function eulerQuat(x, y, z, out) {
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  out[0] = sx * cy * cz - cx * sy * sz;
  out[1] = cx * sy * cz + sx * cy * sz;
  out[2] = cx * cy * sz - sx * sy * cz;
  out[3] = cx * cy * cz + sx * sy * sz;
  return out;
}
V.eulerQuat = eulerQuat;

class FX {
  constructor(R) {
    this.R = R;
    this.cubeMesh = R.instanced(V.buildUnitCube(), 6000);
    this.heartMesh = R.instanced(V.buildHeart(), 400);
    this.starMesh = R.instanced(V.buildStarShape(), 400);
    this.blobMesh = R.instanced(V.buildPuddleBlob(), 600);
    this.hudCube = R.instanced(V.buildUnitCube(), 800);
    this.hudStar = R.instanced(V.buildStarShape(), 200);
    this.parts = [];
    this.hudParts = [];
    this.drops = [];
    this.puddles = [];
    this.q = [0, 0, 0, 1];
    this.groundY = () => 0;
    this.onSplat = null;
  }
  /* --- emitters --- */
  spawn(o) {
    const p = Object.assign({ p: [0, 0, 0], v: [0, 0, 0], r: [Math.random() * 6, Math.random() * 6, Math.random() * 6], av: [(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10], s: 0.08, col: 0xffffff, life: 1, g: 9.8, drag: 0.6, kind: 'cube', emis: 0, bounce: 0.3, shrink: true, t: 0 }, o);
    p.max = p.life;
    (o.hud ? this.hudParts : this.parts).push(p);
    if (this.parts.length > 2500) this.parts.splice(0, this.parts.length - 2500);
    return p;
  }
  burst(pos, n, cols, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, el = (o.up === undefined ? 0.5 : o.up) + Math.random() * 0.8;
      const sp = (o.speed || 2.5) * (0.5 + Math.random() * 0.7);
      this.spawn({
        p: pos.slice(), v: [Math.cos(a) * sp * Math.cos(el * 0.8), Math.sin(el) * sp + (o.lift || 1), Math.sin(a) * sp * Math.cos(el * 0.8)],
        s: (o.size || 0.07) * (0.6 + Math.random() * 0.8), col: cols[i % cols.length], life: (o.life || 1.1) * (0.7 + Math.random() * 0.6),
        g: o.g === undefined ? 9.8 : o.g, drag: o.drag || 0.8, kind: o.kind || 'cube', emis: o.emis || 0, bounce: o.bounce === undefined ? 0.35 : o.bounce, hud: o.hud,
      });
    }
  }
  sparkle(pos, n, o) {
    o = o || {};
    this.burst(pos, n, o.cols || [0xffffff, 0xfff3a0, 0xffe066, 0xbff0ff], { speed: o.speed || 1.6, size: o.size || 0.06, life: 0.8, g: 0.6, drag: 2.4, kind: o.kind || 'star', emis: 0.8, up: 0, lift: 0.6, hud: o.hud });
  }
  hearts(pos, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn({ p: [pos[0] + (Math.random() - 0.5) * 0.3, pos[1], pos[2] + (Math.random() - 0.5) * 0.3], v: [Math.cos(a) * 0.6 * (o.spread || 1), 1.4 + Math.random() * 1.2, Math.sin(a) * 0.6 * (o.spread || 1)],
        r: [0, 0, 0], av: [0, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5], s: (o.size || 0.22) * (0.7 + Math.random() * 0.5), col: [0xff4d8d, 0xff7aa8, 0xff3d6e, 0xffa0c4][i % 4],
        life: 1.6 + Math.random() * 0.8, g: -0.4, drag: 1.2, kind: 'heart', emis: 0.25, bounce: 0, faceCam: true });
    }
  }
  confetti(center, n, w) {
    const cols = [0xff6fa8, 0xffd84d, 0x5fd9a8, 0x6cb8ff, 0xc49af0, 0xff9f43, 0xffffff];
    for (let i = 0; i < n; i++) {
      this.spawn({ p: [center[0] + (Math.random() - 0.5) * w, center[1] + Math.random() * 2, center[2] + (Math.random() - 0.5) * w * 0.7],
        v: [(Math.random() - 0.5) * 1.5, Math.random() * 2, (Math.random() - 0.5) * 1.5], s: 0.07 + Math.random() * 0.05, col: cols[i % cols.length],
        life: 3 + Math.random() * 2, g: 1.6, drag: 1.4, kind: 'cube', emis: 0.1, bounce: 0.1, flat: true, flutter: Math.random() * 6 });
    }
  }
  /* a falling liquid drop that makes a puddle */
  drop(pos, vel, col, size) {
    this.drops.push({ p: pos.slice(), v: vel.slice(), col, s: size, t: 0 });
  }
  splat(pos, col, size) {
    // find nearby puddle
    let best = null, bd = 1e9;
    for (const pd of this.puddles) { const d = Math.hypot(pd.x - pos[0], pd.z - pos[2]); if (d < bd) { bd = d; best = pd; } }
    if (best && bd < best.r + 0.15) {
      best.vol = Math.min(0.5, best.vol + 0.0035); best.col = V.mixHex(best.col, col, 0.12); best.wob = 1;
    } else {
      if (this.puddles.length > 70) this.puddles.shift();
      const blobs = [];
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, r = Math.random(); blobs.push([Math.cos(a) * r, Math.sin(a) * r, 0.45 + Math.random() * 0.45]); }
      this.puddles.push({ x: pos[0], z: pos[2], y: pos[1], vol: 0.004, r: 0.05, col, blobs, wob: 1, age: 0, rot: Math.random() * 6.28 });
    }
    this.burst([pos[0], pos[1] + 0.02, pos[2]], 5, [col, V.mixHex(col, 0xffffff, 0.4)], { speed: 0.9, size: 0.03, life: 0.45, g: 9, up: 0.9, lift: 0.4 });
    if (this.onSplat) this.onSplat(pos, col);
  }
  /* --- simulation --- */
  step(dt, time) {
    const G = this.groundY;
    for (const list of [this.parts, this.hudParts]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.t += dt; p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.v[1] -= p.g * dt;
        const dr = Math.exp(-p.drag * dt);
        p.v[0] *= dr; p.v[1] *= p.g < 0.5 ? dr : 1; p.v[2] *= dr;
        if (p.flutter !== undefined) { p.v[0] += Math.sin(p.t * 5 + p.flutter) * dt * 2.5; p.v[2] += Math.cos(p.t * 4 + p.flutter) * dt * 2.5; p.v[1] = Math.max(p.v[1], -0.9); }
        p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
        p.r[0] += p.av[0] * dt; p.r[1] += p.av[1] * dt; p.r[2] += p.av[2] * dt;
        if (!p.hud) {
          const gy = G(p.p[0], p.p[2]) + p.s * 0.5;
          if (p.p[1] < gy) {
            p.p[1] = gy;
            if (p.bounce > 0 && p.v[1] < -0.5) { p.v[1] *= -p.bounce; p.v[0] *= 0.6; p.v[2] *= 0.6; p.av[0] *= 0.5; p.av[2] *= 0.5; }
            else { p.v[1] = 0; p.v[0] *= 0.8; p.v[2] *= 0.8; p.av[0] *= 0.8; p.av[1] *= 0.8; p.av[2] *= 0.8; if (p.flat) { p.r[0] *= 0.9; p.r[2] *= 0.9; } }
          }
        }
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      d.v[1] -= 9.8 * dt;
      for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt;
      if (d.p[1] <= G(d.p[0], d.p[2]) + 0.01) { d.p[1] = G(d.p[0], d.p[2]); this.splat(d.p, d.col, d.s); this.drops.splice(i, 1); }
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pd = this.puddles[i];
      pd.age += dt;
      const target = Math.min(0.85, Math.sqrt(pd.vol) * 1.25);
      pd.r += (target - pd.r) * Math.min(1, dt * 1.5);
      pd.vol -= dt * 0.0005 * (1 + pd.age * 0.01);
      pd.wob *= Math.exp(-3 * dt);
      if (pd.vol <= 0.0003) this.puddles.splice(i, 1);
    }
  }
  /* --- instance writers --- */
  _write(mesh, x, y, z, q, sx, sy, sz, col, emis) {
    const I = mesh.inst; if (I.n >= I.max) return;
    const o = I.n * 16, d = I.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = 1;
    d[o + 4] = q[0]; d[o + 5] = q[1]; d[o + 6] = q[2]; d[o + 7] = q[3];
    d[o + 8] = sx; d[o + 9] = sy; d[o + 10] = sz; d[o + 11] = 0;
    d[o + 12] = ((col >> 16) & 255) / 255; d[o + 13] = ((col >> 8) & 255) / 255; d[o + 14] = (col & 255) / 255; d[o + 15] = emis;
    I.n++;
  }
  cube(x, y, z, sx, sy, sz, col, emis, ry) {
    eulerQuat(0, ry || 0, 0, this.q);
    this._write(this.cubeMesh, x, y, z, this.q, sx, sy, sz, col, emis || 0);
  }
  begin() { this.cubeMesh.inst.n = 0; this.heartMesh.inst.n = 0; this.starMesh.inst.n = 0; this.blobMesh.inst.n = 0; this.hudCube.inst.n = 0; this.hudStar.inst.n = 0; }
  writeParticles(camRight) {
    const q = this.q;
    for (const p of this.parts) {
      const k = p.shrink ? Math.min(1, p.life / Math.min(0.4, p.max * 0.5)) : 1;
      const s = p.s * k;
      if (p.kind === 'heart' || p.kind === 'star') {
        // face the camera (yaw only) with a little wobble
        eulerQuat(0, camRight + Math.sin(p.t * 6) * 0.3, p.r[2] * 0.3, q);
        this._write(p.kind === 'heart' ? this.heartMesh : this.starMesh, p.p[0], p.p[1], p.p[2], q, s, s, s, p.col, p.emis);
      } else {
        eulerQuat(p.r[0], p.r[1], p.r[2], q);
        this._write(this.cubeMesh, p.p[0], p.p[1], p.p[2], q, s, p.flat ? s * 0.3 : s, s, p.col, p.emis);
      }
    }
    for (const d of this.drops) {
      eulerQuat(0, 0, 0, q);
      this._write(this.cubeMesh, d.p[0], d.p[1], d.p[2], q, d.s, d.s * 1.6, d.s, d.col, 0.15);
    }
    for (const pd of this.puddles) {
      const fade = Math.min(1, pd.vol / 0.003);
      const col = V.mixHex(pd.col, V.mulHex(pd.col, 0.82), 0.5);
      for (const b of pd.blobs) {
        const r = pd.r * b[2] * (1 + pd.wob * 0.25 * Math.sin(pd.age * 20));
        const c = Math.cos(pd.rot), s = Math.sin(pd.rot);
        const bx = (b[0] * c - b[1] * s) * pd.r * 0.7, bz = (b[0] * s + b[1] * c) * pd.r * 0.7;
        eulerQuat(0, pd.rot + b[0], 0, q);
        this._write(this.blobMesh, pd.x + bx, pd.y + 0.004, pd.z + bz, q, r, 0.16 * fade + 0.03, r * 0.85, col, 0.06);
      }
      eulerQuat(0, pd.rot, 0, q);
      this._write(this.blobMesh, pd.x, pd.y + 0.006, pd.z, q, pd.r * 0.85, 0.2 * fade + 0.03, pd.r * 0.75, col, 0.06);
    }
  }
  writeHud() {
    const q = this.q;
    for (const p of this.hudParts) {
      const k = Math.min(1, p.life / Math.min(0.4, p.max * 0.5));
      eulerQuat(p.r[0], p.r[1], p.r[2], q);
      this._write(p.kind === 'star' ? this.hudStar : this.hudCube, p.p[0], p.p[1], p.p[2], q, p.s * k, p.s * k, p.s * k, p.col, p.emis);
    }
  }
  upload() { for (const m of [this.cubeMesh, this.heartMesh, this.starMesh, this.blobMesh, this.hudCube, this.hudStar]) if (m.inst.n) this.R.uploadInstances(m); }
  items(out) { out.push({ mesh: this.cubeMesh, noShadow: false }, { mesh: this.heartMesh, noShadow: true }, { mesh: this.starMesh, noShadow: true }, { mesh: this.blobMesh, noShadow: true }); }
  hudItems(out) { out.push({ mesh: this.hudCube }, { mesh: this.hudStar }); }
}
V.FX = FX;
})();
