/* chars.js — rig posing + character behaviour (girl, animal customers, meadow residents) */
(function () {
'use strict';
const V = window.V;
const M4 = V.M4;
const VS = V.VS;
const T1 = M4.create(), T2 = M4.create();

/* compute part matrices. root: matrix of character origin */
V.poseRig = function (rig, root) {
  for (const n of rig.order) {
    const p = rig.parts[n];
    const par = p.parent ? rig.parts[p.parent] : null;
    const pp = par ? par.pivot : [0, 0, 0];
    M4.compose(T1, (p.pivot[0] - pp[0]) * VS + p.ox, (p.pivot[1] - pp[1]) * VS + p.oy, (p.pivot[2] - pp[2]) * VS + p.oz, p.rx, p.ry, p.rz, p.sx, p.sy, p.sz);
    M4.mul(p.m, par ? par.m : root, T1);
  }
};
V.rigItems = function (rig, out, opt) {
  for (const n of rig.order) {
    const p = rig.parts[n];
    if (p.hidden) continue;
    out.push({ mesh: p.mesh, model: p.m, noShadow: p.flat || (opt && opt.noShadow) });
  }
};
V.setFace = function (rig, eyes, mouth) {
  for (const n of rig.order) {
    if (n.startsWith('eyes_')) rig.parts[n].hidden = n !== 'eyes_' + eyes;
    else if (n.startsWith('mouth_')) rig.parts[n].hidden = n !== 'mouth_' + mouth;
  }
};
/* world position of a point given in rig voxel coords relative to a part */
V.partPoint = function (rig, part, vx, vy, vz) {
  const p = rig.parts[part];
  return M4.xformPoint(p.m, [(vx - p.pivot[0]) * VS, (vy - p.pivot[1]) * VS, (vz - p.pivot[2]) * VS]);
};

/* simple damped spring helper */
class Spring {
  constructor(k, c, x) { this.k = k; this.c = c; this.x = x || 0; this.v = 0; this.t = x || 0; }
  step(dt) { const a = -this.k * (this.x - this.t) - this.c * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }
  kick(v) { this.v += v; }
}
V.Spring = Spring;

})();
