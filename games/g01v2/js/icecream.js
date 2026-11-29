/* icecream.js — the stacked ice-cream tower: tilt-chain physics, squash/jiggle, melting, drips, cone stains, puddles */
(function () {
'use strict';
const V = window.V;
const M4 = V.M4;
const VS = V.VS;
const UP = [0, 1, 0];

const SCOOP_R = V.SCOOP_R * VS, SCOOP_H = V.SCOOP_H * VS, CONE_H = (V.CONE_H + 1) * VS;
V.SCOOP_STEP = 0.74; // fraction of scoop height before the next one sits

/* scale taper so the tower can grow forever but stays on screen */
V.scoopScale = i => 1 / (1 + Math.max(0, i - 12) * 0.07);

class Tower {
  constructor(game) {
    this.g = game;
    this.cone = game.takeCone();
    this.nodes = [];     // scoops
    this.base = { pos: [0, 0, 0], vel: [0, 0, 0], prevVel: [0, 0, 0], tilt: [0, 0], tv: [0, 0], free: false, spin: 0 };
    this.coneM = M4.create();
    this.coneSq = new V.Spring(160, 9, 1);
    this.coneScale = 0.01; this.coneScaleV = 0;
    this.drips = [];
    this.trails = [];
    this.cherry = { pos: [0, 0, 0], vel: [0, 0, 0], on: false, m: M4.create(), spin: 0 };
    this.age = 0;
    this.holder = null;
    this.grab = null; // {node, target:[x,y,z]}
    this.stainCol = null;
  }
  get n() { return this.nodes.length; }
  /* height of node i (scaled, squashed) */
  nodeH(nd) { return SCOOP_H * nd.scale * nd.sq; }
  topInfo() {
    if (!this.nodes.length) return this._coneTop();
    const nd = this.nodes[this.nodes.length - 1];
    const h = this.nodeH(nd) * (1 - nd.melt * 0.26);
    return { pos: V.v3.add(nd.pos, V.v3.scale(nd.up, h * 0.95)), up: nd.up, idx: this.nodes.length };
  }
  _coneTop() {
    const b = this.base, up = this.baseUp();
    return { pos: V.v3.add(b.pos, V.v3.scale(up, CONE_H * 0.92 * this.coneScale)), up, idx: 0 };
  }
  baseUp() { const t = this.base.tilt; return V.v3.norm([t[0], 1, t[1]]); }
  /* attach position for the next scoop (predicted) */
  nextSeat(k) {
    const t = this.topInfo();
    const sc = V.scoopScale(this.nodes.length + (k || 0));
    return V.v3.add(t.pos, V.v3.scale(t.up, (k || 0) * SCOOP_H * sc * V.SCOOP_STEP));
  }
  addScoop(fl, variant, impactVel) {
    const i = this.nodes.length;
    const top = this.topInfo();
    const prev = i ? this.nodes[i - 1] : null;
    const nd = {
      fl, variant, scale: V.scoopScale(i),
      pos: top.pos.slice(), up: top.up.slice(),
      tilt: prev ? prev.tilt.slice() : this.base.tilt.slice(), tv: [0, 0],
      sq: 0.55, sqv: 0, wob: 0.035, melt: 0, seed: Math.random() * 6.28, spin: Math.random() * 6.28,
      m: M4.create(), deform: new Float32Array(8), age: 0, dripT: 2 + Math.random() * 4,
    };
    if (impactVel) { const w = 0.6 / (1 + i * 0.05); nd.tv[0] += impactVel[0] * w; nd.tv[1] += impactVel[2] * w; }
    this.nodes.push(nd);
    // impulse down the stack
    for (let k = i - 1; k >= 0 && k >= i - 6; k--) { this.nodes[k].sqv -= 2.6 / (1 + (i - k)); this.nodes[k].wob += 0.012 / (1 + (i - k)); }
    this.coneSq.kick(-1.2);
    // cherry hops
    if (this.cherry.on) { this.cherry.vel[1] += 2.6; this.cherry.air = true; }
    else { this.cherry.on = true; this.cherry.pos = V.v3.add(top.pos, [0, 1.2, 0]); this.cherry.vel = [0, 0, 0]; this.cherry.air = true; }
    return nd;
  }
  removeTop() {
    const nd = this.nodes.pop();
    if (!nd) return null;
    // drips on this node vanish, trails on it too
    this.drips = this.drips.filter(d => d.node < this.nodes.length);
    this.trails = this.trails.filter(t => t.node < this.nodes.length);
    if (this.cherry.on) { this.cherry.vel[1] += 1.5; this.cherry.air = true; }
    for (let k = this.nodes.length - 1; k >= 0 && k >= this.nodes.length - 4; k--) this.nodes[k].sqv += 1.5;
    return nd;
  }
  /* world position on the surface of node idx (-1 = cone) at local height y and angle a */
  surfacePoint(idx, y, a, out) {
    let pos, up, mx, mz, r;
    if (idx < 0) {
      pos = this.base.pos; up = this.baseUp();
      mx = [this.coneM[0], this.coneM[1], this.coneM[2]]; mz = [this.coneM[8], this.coneM[9], this.coneM[10]];
      const lx = Math.hypot(mx[0], mx[1], mx[2]) || 1, lz = Math.hypot(mz[0], mz[1], mz[2]) || 1;
      mx = V.v3.scale(mx, 1 / lx); mz = V.v3.scale(mz, 1 / lz);
      r = (1.2 + (V.CONE_R - 1.2) * (y / CONE_H)) * VS * this.coneScale + 0.012;
    } else {
      const nd = this.nodes[idx];
      pos = nd.pos; up = nd.up;
      const m = nd.m;
      const lx = Math.hypot(m[0], m[1], m[2]) || 1, lz = Math.hypot(m[8], m[9], m[10]) || 1;
      mx = [m[0] / lx, m[1] / lx, m[2] / lx]; mz = [m[8] / lz, m[9] / lz, m[10] / lz];
      const h = this.nodeH(nd) * (1 - nd.melt * 0.26);
      const R = SCOOP_R * nd.scale / Math.sqrt(Math.max(nd.sq, 0.3));
      const yy = V.clamp(y / h, 0, 1);
      if (yy < 0.22) r = R * 1.08;
      else r = R * Math.sqrt(Math.max(0, 1 - ((yy - 0.22) / 0.78) ** 2)) * 1.02;
      r *= 1 + nd.melt * 0.2 * (1 - yy) * (1 - yy) + nd.melt * 0.06;
      r += 0.012;
    }
    const c = Math.cos(a), s = Math.sin(a);
    out = out || [0, 0, 0];
    out[0] = pos[0] + up[0] * y + (mx[0] * c + mz[0] * s) * r;
    out[1] = pos[1] + up[1] * y + (mx[1] * c + mz[1] * s) * r;
    out[2] = pos[2] + up[2] * y + (mx[2] * c + mz[2] * s) * r;
    return out;
  }

  /* ---------------- simulation ---------------- */
  step(dt, env) {
    this.age += dt;
    const b = this.base;
    // base acceleration (from holder motion) -> inertia on the stack
    const acc = [(b.vel[0] - b.prevVel[0]) / Math.max(dt, 1e-3), 0, (b.vel[2] - b.prevVel[2]) / Math.max(dt, 1e-3)];
    b.prevVel = b.vel.slice();
    acc[0] = V.clamp(acc[0], -40, 40); acc[2] = V.clamp(acc[2], -40, 40);
    // cone scale pop-in
    const ka = 220 * (1 - this.coneScale) - 14 * this.coneScaleV;
    this.coneScaleV += ka * dt; this.coneScale += this.coneScaleV * dt;
    this.coneSq.step(dt);
    const n = this.nodes.length;
    const SUB = 3, h = dt / SUB;
    const wind = env.windVec;
    for (let s = 0; s < SUB; s++) {
      // base tilt: held fairly firmly
      for (let ax = 0; ax < 2; ax++) {
        const a = -60 * b.tilt[ax] - 7 * b.tv[ax] - acc[ax === 0 ? 0 : 2] * 0.05 * (b.free ? 0 : 1);
        b.tv[ax] += a * h; b.tilt[ax] += b.tv[ax] * h;
        b.tilt[ax] = V.clamp(b.tilt[ax], -0.6, 0.6);
      }
      for (let i = 0; i < n; i++) {
        const nd = this.nodes[i];
        const parT = i ? this.nodes[i - 1].tilt : b.tilt;
        const parV = i ? this.nodes[i - 1].tv : b.tv;
        const height = (i + 1);
        const k = 95 / (1 + n * 0.015), c = 1.25 * Math.sqrt(k);
        for (let ax = 0; ax < 2; ax++) {
          let a = -k * (nd.tilt[ax] - parT[ax]) - c * (nd.tv[ax] - parV[ax]) - (2.6 + Math.min(4, n * 0.12)) * nd.tilt[ax] - (1.6 + Math.min(4, n * 0.04)) * nd.tv[ax];
          a += -(ax === 0 ? acc[0] : acc[2]) * 0.022 * Math.min(height, 12) / (1 + i * 0.05);
          a += (ax === 0 ? wind[0] : wind[2]) * 0.9 * Math.min(height, 20) * 0.08;
          a += nd.tilt[ax] * 1.4 * Math.min(1, n / 25);     // tall towers are floppier
          nd.tv[ax] += a * h;
        }
      }
      // grab force
      if (this.grab && this.grab.node < n) {
        const gi = this.grab.node, nd = this.nodes[gi];
        const d = V.v3.sub(this.grab.target, nd.pos);
        const hgt = Math.max(0.5, V.v3.dist(nd.pos, b.pos));
        for (let j = 0; j <= gi; j++) {
          const w = (j + 1) / (gi + 1);
          this.nodes[j].tv[0] += d[0] / hgt * 30 * w * h;
          this.nodes[j].tv[1] += d[2] / hgt * 30 * w * h;
        }
      }
      for (let i = 0; i < n; i++) {
        const nd = this.nodes[i];
        nd.tilt[0] += nd.tv[0] * h; nd.tilt[1] += nd.tv[1] * h;
        nd.tilt[0] = V.clamp(nd.tilt[0], -0.7, 0.7); nd.tilt[1] = V.clamp(nd.tilt[1], -0.7, 0.7);
      }
    }
    // squash springs, wobble, melt
    const meltRate = env.meltRate;
    for (let i = 0; i < n; i++) {
      const nd = this.nodes[i];
      const rest = 1 - Math.min(0.12, (n - 1 - i) * 0.008);
      const a = -150 * (nd.sq - rest) - 8.5 * nd.sqv;
      nd.sqv += a * dt; nd.sq += nd.sqv * dt;
      nd.sq = V.clamp(nd.sq, 0.4, 1.6);
      nd.wob *= Math.exp(-2.4 * dt);
      nd.wob = Math.min(nd.wob + Math.abs(nd.sqv) * 0.0006, 0.05);
      nd.age += dt;
      nd.melt = Math.min(0.86, nd.melt + dt * meltRate * (0.7 + 0.3 * Math.sin(nd.seed)));
    }
    this._layout();
    this._cherry(dt);
    this._drips(dt, env);
  }
  _layout() {
    const b = this.base;
    const up0 = this.baseUp();
    const cs = this.coneScale;
    const sq = this.coneSq.x;
    M4.alignY(this.coneM, b.pos[0], b.pos[1], b.pos[2], up0, b.spin, cs / Math.sqrt(Math.max(sq, 0.4)), cs * sq, cs / Math.sqrt(Math.max(sq, 0.4)));
    let pos = V.v3.add(b.pos, V.v3.scale(up0, CONE_H * 0.92 * cs * sq));
    let up = up0;
    for (let i = 0; i < this.nodes.length; i++) {
      const nd = this.nodes[i];
      nd.up = V.v3.norm([nd.tilt[0], 1, nd.tilt[1]]);
      nd.pos = pos;
      const sc = nd.scale;
      M4.alignY(nd.m, pos[0], pos[1], pos[2], nd.up, nd.spin, sc, sc, sc);
      const d = nd.deform;
      d[0] = nd.sq; d[1] = nd.melt; d[2] = SCOOP_H; d[3] = nd.wob * 0.9;
      d[4] = nd.seed; d[5] = this.age * 18 + nd.seed; d[6] = 1; d[7] = 0;
      const hh = this.nodeH(nd) * (1 - nd.melt * 0.26) * V.SCOOP_STEP;
      pos = V.v3.add(pos, V.v3.scale(nd.up, hh));
      up = nd.up;
    }
  }
  _cherry(dt) {
    const c = this.cherry;
    if (!c.on) return;
    const t = this.topInfo();
    const seat = t.pos;
    if (c.air) {
      c.vel[1] -= 14 * dt;
      // gentle homing in x/z
      c.vel[0] += (seat[0] - c.pos[0]) * 30 * dt; c.vel[2] += (seat[2] - c.pos[2]) * 30 * dt;
      c.vel[0] *= Math.exp(-6 * dt); c.vel[2] *= Math.exp(-6 * dt);
      for (let k = 0; k < 3; k++) c.pos[k] += c.vel[k] * dt;
      c.spin += dt * 9;
      if (c.pos[1] <= seat[1] && c.vel[1] < 0) {
        if (c.vel[1] < -2.2) { c.vel[1] *= -0.35; c.pos[1] = seat[1]; this.g.sfx('tick', 0.4); }
        else { c.air = false; c.vel = [0, 0, 0]; }
      }
    } else {
      c.pos = seat.slice();
      c.spin *= Math.exp(-3 * dt);
    }
    M4.alignY(c.m, c.pos[0], c.pos[1] - 0.03, c.pos[2], t.up, c.spin, 1, 1, 1);
  }
  _drips(dt, env) {
    const n = this.nodes.length;
    // spawn
    for (let i = 0; i < n; i++) {
      const nd = this.nodes[i];
      if (nd.melt < 0.1) continue;
      nd.dripT -= dt * (0.4 + nd.melt * 2.2) * env.dripRate;
      if (nd.dripT <= 0 && this.drips.length < 40) {
        nd.dripT = 2.5 + Math.random() * 4;
        const h = this.nodeH(nd) * (1 - nd.melt * 0.26);
        this.drips.push({ node: i, y: h * 0.12, a: Math.random() * Math.PI * 2, v: 0, mass: 0.6 + Math.random() * 0.5 + nd.melt * 0.4, col: nd.fl.col, dark: nd.fl.dark, t: 0, lastTrail: 0, pause: 0 });
      }
    }
    // move
    const P = [0, 0, 0];
    for (let k = this.drips.length - 1; k >= 0; k--) {
      const d = this.drips[k];
      d.t += dt;
      if (d.pause > 0) { d.pause -= dt; continue; }
      const vmax = 0.05 + d.mass * 0.12;
      d.v = Math.min(vmax, d.v + dt * 0.25);
      if (Math.random() < dt * 0.4) d.pause = 0.2 + Math.random() * 0.8;
      d.y -= d.v * dt;
      d.lastTrail += d.v * dt;
      if (d.lastTrail > 0.03 && d.mass > 0.15) {
        d.lastTrail = 0;
        if (d.node >= 0) {
          this.trails.push({ node: d.node, y: d.y, a: d.a, col: d.col, s: 0.035 + d.mass * 0.03, life: 40 + Math.random() * 30 });
          d.mass -= 0.0055;
        } else {
          // stain the cone voxel under the drip
          this._stainAt(d, d.col, 0.25);
          d.mass -= 0.009;
        }
      }
      if (d.y < 0) {
        if (d.node > 0) {
          const below = this.nodes[d.node - 1];
          d.node -= 1;
          d.y = this.nodeH(below) * (1 - below.melt * 0.26) * 0.62;
          d.v *= 0.5;
        } else if (d.node === 0) {
          d.node = -1; d.y = CONE_H * this.coneScale * 0.98; d.v *= 0.5;
        } else {
          d.y = 0;
        }
      }
      if (d.node === -1 && (d.y < CONE_H * 0.38 || d.mass <= 0.1)) {
        // drop off and fall to the ground
        if (d.mass > 0.12) {
          this.surfacePoint(-1, Math.max(d.y, 0), d.a, P);
          this.g.fx.drop(P, [this.base.vel[0] * 0.5, -0.3, this.base.vel[2] * 0.5], d.col, 0.05 + d.mass * 0.04);
        }
        this.drips.splice(k, 1);
        continue;
      }
      if (d.mass <= 0.05) this.drips.splice(k, 1);
    }
    for (let k = this.trails.length - 1; k >= 0; k--) { const t = this.trails[k]; t.life -= dt; if (t.life <= 0 || t.node >= n) this.trails.splice(k, 1); }
    if (this.trails.length > 260) this.trails.splice(0, this.trails.length - 260);
  }
  _stainAt(d, col, amt) {
    // convert drip local (cone) position into cone voxel coords
    const yv = Math.round(d.y / (VS * this.coneScale));
    const rr = 1.2 + (V.CONE_R - 1.2) * (yv / V.CONE_H);
    const x = Math.floor(Math.cos(d.a) * rr), z = Math.floor(Math.sin(d.a) * rr);
    for (const [dx, dz, w] of [[0, 0, 1], [1, 0, 0.4], [0, 1, 0.4], [-1, 0, 0.3]]) {
      if (V.stainCone(this.cone, x + dx, yv, z + dz, col, amt * w)) { /* ok */ }
      else V.stainCone(this.cone, Math.round(Math.cos(d.a) * (rr - 1)) + dx, yv, Math.round(Math.sin(d.a) * (rr - 1)) + dz, col, amt * w);
    }
    this.stainCol = col;
  }
  /* soak: cone gets a general tint at the top from melting scoops */
  /* ---------------- drawing ---------------- */
  items(out, game, opt) {
    if (this.cone.dirty && (game.time - (this.cone.upT || 0)) > 0.15) { game.R.updateMeshVerts(this.cone.mesh, this.cone.mb.data().vtx); this.cone.dirty = false; this.cone.upT = game.time; }
    out.push({ mesh: this.cone.mesh, model: this.coneM });
    for (const nd of this.nodes) out.push({ mesh: game.scoopMesh[nd.fl.name][nd.variant], model: nd.m, deform: nd.deform });
    if (this.cherry.on) out.push({ mesh: game.cherryMesh, model: this.cherry.m });
  }
  /* drips/trails as instanced cubes */
  cubes(fx) {
    const P = [0, 0, 0];
    for (const t of this.trails) {
      this.surfacePoint(t.node, t.y, t.a, P);
      const a = Math.min(1, t.life / 8);
      fx.cube(P[0], P[1], P[2], t.s * a, t.s * 1.3 * a, t.s * a, t.col, 0.1, t.a);
    }
    for (const d of this.drips) {
      this.surfacePoint(d.node, Math.max(0, d.y), d.a, P);
      const s = 0.04 + d.mass * 0.045;
      fx.cube(P[0], P[1] - s * 0.4, P[2], s, s * 1.5, s, d.col, 0.15, d.a);
    }
  }
  dispose(game) { game.returnCone(this.cone); }
}
V.Tower = Tower;
})();
