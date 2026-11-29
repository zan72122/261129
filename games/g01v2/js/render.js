/* render.js — WebGL2 renderer: shadow map, MSAA scene pass, depth-of-field, bloom, sun glare, HUD */
(function () {
'use strict';
const V = window.V;
const M4 = V.M4;

const VS_MAIN = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNor;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aUV;
layout(location=4) in vec4 aMat;
layout(location=5) in vec4 iPos;
layout(location=6) in vec4 iRot;
layout(location=7) in vec4 iScl;
layout(location=8) in vec4 iCol;
uniform mat4 uModel;
uniform mat4 uVP;
uniform float uTime;
uniform vec4 uWind;
uniform vec4 uDeform;
uniform vec4 uDeform2;
uniform float uSwayAmt;
uniform vec4 uCurve;
uniform vec2 uCurveDir;
uniform float uCurveAmt;
out vec3 vWorld;
out vec3 vNor;
out vec4 vCol;
out vec4 vUV;
out vec4 vMat;
out vec3 vT;
out vec3 vB;
out vec4 vTint;
out vec3 vLocal;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 p = aPos;
  vec3 n = aNor.xyz;
  vLocal = aPos;
  if (uDeform2.z > 0.5) {
    float h = uDeform.z;
    float yy = clamp(p.y / h, 0.0, 1.0);
    float melt = uDeform.y;
    float ang = atan(p.z, p.x);
    float bul = 1.0 + melt*0.20*(1.0-yy)*(1.0-yy) + melt*0.06;
    p.xz *= bul;
    p.y *= (1.0 - melt*0.26);
    float lobe = pow(max(0.0, sin(ang*5.0 + uDeform2.x)), 6.0) + 0.7*pow(max(0.0, sin(ang*3.0 + uDeform2.x*1.7)), 10.0);
    float rim = 1.0 - smoothstep(0.0, 0.32, yy);
    p.y -= melt * lobe * rim * h * 0.5;
    float sq = uDeform.x;
    p.y *= sq;
    p.xz *= inversesqrt(max(sq, 0.2));
    p.x += uDeform.w * sin(p.y*16.0 + uDeform2.y) * yy;
    p.z += uDeform.w * cos(p.y*15.0 + uDeform2.y*1.3) * yy;
  }
  p = qrot(iRot, p * iScl.xyz) + iPos.xyz;
  n = qrot(iRot, n);
  vec4 w = uModel * vec4(p, 1.0);
  float sway = aNor.w * iScl.w * uSwayAmt;
  if (sway > 0.001) {
    float ph = dot(w.xz, vec2(0.23, 0.19)) + uWind.w;
    float osc = sin(ph) * 0.55 + sin(ph*2.7 + 1.3)*0.22 + uWind.y;
    vec2 dir = uWind.xz;
    w.xz += dir * osc * sway;
    w.y -= abs(osc) * sway * 0.12 * length(dir);
  }
  if (uCurveAmt > 0.0) {
    vec2 rel = w.xz - uCurve.xy;
    float cd = dot(rel, uCurveDir) + 0.35 * max(abs(dot(rel, vec2(-uCurveDir.y, uCurveDir.x))) - 9.0, 0.0);
    float dr = max(cd - uCurve.w, 0.0);
    w.y -= uCurve.z * dr * dr * uCurveAmt;
  }
  vWorld = w.xyz;
  mat3 nm = mat3(uModel);
  vNor = nm * n;
  vec3 an = abs(aNor.xyz);
  vec3 T = an.x > 0.5 ? vec3(0,1,0) : (an.y > 0.5 ? vec3(0,0,1) : vec3(1,0,0));
  vec3 B = an.x > 0.5 ? vec3(0,0,1) : (an.y > 0.5 ? vec3(1,0,0) : vec3(0,1,0));
  vT = nm * qrot(iRot, T);
  vB = nm * qrot(iRot, B);
  vCol = aCol;
  vUV = aUV;
  vMat = aMat;
  vTint = iCol;
  gl_Position = uVP * w;
}`;

const FS_MAIN = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vNor; in vec4 vCol; in vec4 vUV; in vec4 vMat; in vec3 vT; in vec3 vB; in vec4 vTint; in vec3 vLocal;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uGroundCol;
uniform mat4 uLightVP;
uniform sampler2DShadow uShadow;
uniform float uShadowOn;
uniform vec2 uShadowTexel;
uniform float uTime;
uniform vec4 uFog;
uniform vec3 uFogCol;
uniform vec4 uDof;
uniform vec4 uTint;
uniform float uAlpha;
uniform float uHud;
uniform vec4 uCloud;
uniform vec4 uStain;  /* rgb + amount: tint the bottom part (melt soaking) */
uniform vec2 uFogMul; /* x fog multiplier, y coc multiplier */
out vec4 outColor;
float hash(vec3 p){ p = fract(p*0.3183099+vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  float a=hash(vec3(i,0.)), b=hash(vec3(i+vec2(1,0),0.)), c=hash(vec3(i+vec2(0,1),0.)), d=hash(vec3(i+vec2(1,1),0.));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y); }
float shadowAt(vec3 wp, vec3 n){
  vec4 lp = uLightVP * vec4(wp + n*0.035, 1.0);
  vec3 c = lp.xyz / lp.w * 0.5 + 0.5;
  if (c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0) return 1.0;
  float z = c.z - 0.0012;
  float s = 0.0;
  vec2 t = uShadowTexel;
  s += texture(uShadow, vec3(c.xy + vec2(-1.5,-0.5)*t, z));
  s += texture(uShadow, vec3(c.xy + vec2( 0.5,-1.5)*t, z));
  s += texture(uShadow, vec3(c.xy + vec2( 1.5, 0.5)*t, z));
  s += texture(uShadow, vec3(c.xy + vec2(-0.5, 1.5)*t, z));
  s += texture(uShadow, vec3(c.xy, z))*2.0;
  s += texture(uShadow, vec3(c.xy + vec2(-2.5, 1.0)*t, z))*0.5;
  s += texture(uShadow, vec3(c.xy + vec2( 2.5,-1.0)*t, z))*0.5;
  return s/7.0;
}
vec3 softclip(vec3 c){ vec3 t = max(c - 0.82, 0.0); return min(c, 0.82 + t/(1.0 + t*5.5)); }
void main(){
  vec3 N = normalize(vNor);
  if (!gl_FrontFacing) N = -N;
  vec3 T = normalize(vT), B = normalize(vB);
  float W = vUV.z, H = vUV.w;
  float du0 = vUV.x*W, du1 = (1.0-vUV.x)*W, dv0 = vUV.y*H, dv1 = (1.0-vUV.y)*H;
  float bevel = vMat.x;
  float bw = min(0.085, 0.26*min(W,H));
  float eu = (1.0 - smoothstep(0.0, bw, du1)) - (1.0 - smoothstep(0.0, bw, du0));
  float ev = (1.0 - smoothstep(0.0, bw, dv1)) - (1.0 - smoothstep(0.0, bw, dv0));
  vec3 n = normalize(N + (T*eu + B*ev) * bevel * 1.25);
  float edge = min(min(du0,du1), min(dv0,dv1));
  float aa = fwidth(edge) + 1e-5;
  float groove = mix(1.0 - 0.30*bevel, 1.0, smoothstep(0.0, max(bw*0.20, aa*1.2), edge));

  vec3 albedo = vCol.rgb * vTint.rgb;
  albedo = mix(albedo, uTint.rgb, uTint.a);
  if (uStain.a > 0.0) {
    float st = uStain.a * (1.0 - smoothstep(0.0, 0.9, vLocal.y*2.2 + hash(floor(vLocal*22.0))*0.5));
    albedo = mix(albedo, uStain.rgb, clamp(st,0.0,0.85));
  }
  float nz = hash(floor(vWorld*15.0 + 0.5)) - 0.5;
  albedo *= 1.0 + nz * vMat.y * 0.18;

  float ao = vCol.a;
  vec3 Vd = normalize(uCamPos - vWorld);
  float ndl = dot(n, uSunDir);
  float sh = 1.0;
  if (uShadowOn > 0.5 && dot(N, uSunDir) > -0.05) sh = shadowAt(vWorld, N);
  else if (uShadowOn > 0.5) sh = 0.0;
  float cl = 1.0;
  if (uHud < 0.5) {
    vec2 cp = (vWorld.xz + uSunDir.xz / max(uSunDir.y, 0.25) * (22.0 - vWorld.y)) * uCloud.z + uCloud.xy;
    float cn = vnoise(cp) * 0.65 + vnoise(cp*2.3+3.1)*0.35;
    cl = 1.0 - uCloud.w * smoothstep(0.55, 0.75, cn);
  }
  float dif = max(ndl, 0.0) * sh * cl;
  vec3 hemi = mix(uGroundCol, uSkyCol, n.y*0.5+0.5);
  vec3 light = hemi * mix(0.35, 1.0, ao) + uSunCol * dif * mix(0.75, 1.0, ao);
  vec3 col = albedo * light * groove;
  vec3 Hh = normalize(uSunDir + Vd);
  float gloss = vMat.z;
  float spec = pow(max(dot(n, Hh), 0.0), mix(10.0, 80.0, gloss)) * gloss * (0.2 + 0.8*sh*cl);
  col += uSunCol * spec * 0.5;
  float fr = pow(1.0 - max(dot(n, Vd), 0.0), 4.0);
  col += uSkyCol * fr * 0.10 * ao;
  float emis = max(vTint.a, vMat.w);
  col = mix(col, albedo*1.1, emis);
  float dist = length(uCamPos - vWorld);
  if (uHud < 0.5) {
    float f = 1.0 - exp(-max(dist - uFog.x, 0.0) * uFog.y);
    col = mix(col, uFogCol, clamp(f * uFogMul.x, 0.0, uFog.z));
  }
  col = softclip(col);
  float coc = 0.5;
  if (uHud < 0.5) {
    float d = dist - uDof.x;
    coc = d > 0.0 ? 0.5 + 0.5*smoothstep(uDof.w, uDof.z, d) * uFogMul.y : 0.5 - 0.5*smoothstep(uDof.y*0.3, uDof.y, -d);
  }
  if (uAlpha < 0.999) {
    float fa = uAlpha + fr*0.45 + spec*0.6;
    outColor = vec4(col + vec3(0.12)*fr, clamp(fa,0.0,1.0));
  } else {
    outColor = vec4(col, coc);
  }
}`;

const FS_SHADOW = `#version 300 es
precision mediump float;
void main(){}`;

const VS_FULL = `#version 300 es
out vec2 vUv;
void main(){ vec2 p = vec2(gl_VertexID==1 ? 3.0 : -1.0, gl_VertexID==2 ? 3.0 : -1.0); vUv = p*0.5+0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS_SKY = `#version 300 es
precision highp float;
in vec2 vUv;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
out vec4 o;
void main(){
  vec4 p = uInvVP * vec4(vUv*2.0-1.0, 1.0, 1.0);
  vec3 d = normalize(p.xyz/p.w - uCamPos);
  float h = d.y;
  /* diorama sky: the gradient follows the screen as well as the true elevation */
  float t = clamp(max(h * 1.7 + 0.04, 0.0) + smoothstep(0.42, 1.0, vUv.y) * 0.85, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(t, 0.75));
  float s = max(dot(d, uSunDir), 0.0);
  c += vec3(1.0,0.97,0.9) * (pow(s, 8.0)*0.18 + pow(s, 64.0)*0.35);
  o = vec4(c, 1.0);
}`;

const FS_BLUR = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 o;
void main(){
  vec4 c = texture(uTex, vUv) * 0.2270270270;
  c += texture(uTex, vUv + uDir*1.3846153846) * 0.3162162162;
  c += texture(uTex, vUv - uDir*1.3846153846) * 0.3162162162;
  c += texture(uTex, vUv + uDir*3.2307692308) * 0.0702702703;
  c += texture(uTex, vUv - uDir*3.2307692308) * 0.0702702703;
  o = c;
}`;

const FS_COMP = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSharp;
uniform sampler2D uB1;
uniform sampler2D uB2;
uniform sampler2D uB3;
uniform vec2 uAspect;
uniform vec4 uGlare;   /* xy pos (uv), z strength, w time */
uniform vec4 uGrade;   /* x sat, y contrast, z warm, w vignette */
uniform vec4 uFlash;   /* rgb, a amount */
out vec4 o;
float far(float a){ return max(a - 0.5, 0.0)*2.0; }
float nearc(float a){ return max(0.5 - a, 0.0)*2.0; }
void main(){
  vec4 s = texture(uSharp, vUv);
  vec4 b1 = texture(uB1, vUv);
  vec4 b2 = texture(uB2, vUv);
  vec4 b3 = texture(uB3, vUv);
  float coc = max(far(s.a), max(nearc(s.a), nearc(b2.a)*1.15));
  coc = clamp(coc, 0.0, 1.0);
  vec3 c;
  if (coc < 0.33) c = mix(s.rgb, b1.rgb, coc*3.0);
  else if (coc < 0.66) c = mix(b1.rgb, b2.rgb, (coc-0.33)*3.0);
  else c = mix(b2.rgb, b3.rgb, (coc-0.66)*2.94);
  /* bloom */
  vec3 bl = max(b3.rgb - 0.78, 0.0) * 0.7 + max(b2.rgb - 0.86, 0.0)*0.4;
  c += bl;
  /* sun glare from the corner */
  vec2 g = (vUv - uGlare.xy) * uAspect;
  float gd = length(g);
  float ang = atan(g.y, g.x);
  float rays = 0.75 + 0.25*sin(ang*9.0 + uGlare.w*0.15) * sin(ang*5.0 - uGlare.w*0.11);
  float glare = exp(-gd*4.2) * 0.7 + exp(-gd*11.0)*0.6;
  glare *= mix(1.0, rays, 0.5);
  c = mix(c, vec3(1.0, 0.985, 0.95), clamp(glare * uGlare.z, 0.0, 1.0));
  /* grading */
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uGrade.x);
  c = (c - 0.5) * uGrade.y + 0.5;
  c *= vec3(1.0 + uGrade.z, 1.0 + uGrade.z*0.4, 1.0 - uGrade.z*0.6);
  vec2 vv = (vUv - 0.5) * uAspect;
  c *= 1.0 - uGrade.w * smoothstep(0.35, 1.0, length(vv) * (1.0 - 0.6*smoothstep(0.0, 1.0, vUv.x*vUv.y)));
  c = mix(c, uFlash.rgb, uFlash.a);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const FS_DECAL = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
void main(){ o = vec4(0.0); }`;

/* ---------------------------------------------------------------- */
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.progMain = this.program(VS_MAIN, FS_MAIN);
    this.progShadow = this.program(VS_MAIN, FS_SHADOW);
    this.progSky = this.program(VS_FULL, FS_SKY);
    this.progBlur = this.program(VS_FULL, FS_BLUR);
    this.progComp = this.program(VS_FULL, FS_COMP);
    this.emptyVao = gl.createVertexArray();
    this.maxSamples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    this.shadowSize = 2048;
    this._makeShadow();
    this.w = 0; this.h = 0;
    this.view = M4.create(); this.proj = M4.create(); this.vp = M4.create(); this.invVP = M4.create();
    this.lightVP = M4.create(); this.lightView = M4.create(); this.lightProj = M4.create();
    this.camPos = [0, 0, 10];
    this.ident = M4.create();
    // generic instance attribute defaults
    gl.vertexAttrib4f(5, 0, 0, 0, 1);
    gl.vertexAttrib4f(6, 0, 0, 0, 1);
    gl.vertexAttrib4f(7, 1, 1, 1, 1);
    gl.vertexAttrib4f(8, 1, 1, 1, 0);
    this.env = {
      sunDir: V.v3.norm([0.5, 0.82, 0.12]), sunCol: [0.62, 0.58, 0.50], skyCol: [0.66, 0.74, 0.80], groundCol: [0.55, 0.60, 0.42],
      fog: [26, 0.012, 0.5, 0], fogCol: [0.70, 0.85, 0.95], zenith: [0.27, 0.64, 0.93], horizon: [0.62, 0.83, 0.96],
      curve: [-1, 1, 0.028, 8.5], curveDir: [0.45, -0.89], dof: [16, 7, 30, 6], cloud: [0, 0, 0.045, 0.22], wind: [0.06, 0, 0.03, 0], time: 0,
      glare: [1.0, 1.0, 0.55, 0], grade: [1.2, 1.05, 0.02, 0.10], flash: [1, 1, 1, 0],
    };
  }
  program(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(s); console.error(e, src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n')); throw new Error(e); }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const e = gl.getProgramInfoLog(p); console.error(e); throw new Error(e); }
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  _makeShadow() {
    const gl = this.gl, S = this.shadowSize;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  _tex(w, h) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, fb, w, h };
  }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.w = w; this.h = h;
    this.canvas.width = w; this.canvas.height = h;
    const del = o => { if (!o) return; gl.deleteTexture(o.t); gl.deleteFramebuffer(o.fb); };
    if (this.msFB) { gl.deleteFramebuffer(this.msFB); gl.deleteRenderbuffer(this.msColor); gl.deleteRenderbuffer(this.msDepth); }
    [this.sceneT, this.hA, this.hB, this.qA, this.qB, this.eA, this.eB].forEach(del);
    this.msFB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFB);
    this.msColor = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msColor);
    if (this.maxSamples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.maxSamples, gl.RGBA8, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msColor);
    this.msDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.msDepth);
    if (this.maxSamples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.maxSamples, gl.DEPTH_COMPONENT24, w, h);
    else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msDepth);
    this.sceneT = this._tex(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.hA = this._tex(hw, hh); this.hB = this._tex(hw, hh);
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.qA = this._tex(qw, qh); this.qB = this._tex(qw, qh);
    const ew = Math.max(1, w >> 3), eh = Math.max(1, h >> 3);
    this.eA = this._tex(ew, eh); this.eB = this._tex(ew, eh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /* ---------- meshes ---------- */
  _bindVtx(vbo) {
    const gl = this.gl, S = V.STRIDE;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, S, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, S, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, S, 20);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, S, 36);
  }
  mesh(md, dynamic) {
    const gl = this.gl;
    if (md instanceof V.MeshBuilder) md = md.data();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, md.vtx, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    this._bindVtx(vbo);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, md.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, ibo, count: md.ni, min: md.min, max: md.max, inst: null };
  }
  updateMeshVerts(m, vtx) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vtx);
  }
  instanced(md, maxInst) {
    const gl = this.gl;
    const m = this.mesh(md);
    gl.bindVertexArray(m.vao);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    gl.bufferData(gl.ARRAY_BUFFER, maxInst * 64, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(5 + k);
      gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 64, k * 16);
      gl.vertexAttribDivisor(5 + k, 1);
    }
    gl.bindVertexArray(null);
    m.inst = { buf: ib, data: new Float32Array(maxInst * 16), n: 0, max: maxInst };
    return m;
  }
  uploadInstances(m) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.inst.data, 0, m.inst.n * 16);
  }

  /* ---------- camera ---------- */
  setCamera(eye, target, fovy, aspect, near, far) {
    M4.lookAt(this.view, eye, target, [0, 1, 0]);
    M4.perspective(this.proj, fovy, aspect, near || 0.5, far || 400);
    M4.mul(this.vp, this.proj, this.view);
    M4.invert(this.invVP, this.vp);
    this.camPos = eye.slice();
  }
  setLight(center, halfSize, depth) {
    const L = this.env.sunDir, S = this.shadowSize;
    const eye = [center[0] + L[0] * depth * 0.5, center[1] + L[1] * depth * 0.5, center[2] + L[2] * depth * 0.5];
    M4.lookAt(this.lightView, eye, center, Math.abs(L[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
    // snap to texel grid
    const texel = (halfSize * 2) / S;
    const lc = M4.xformPoint(this.lightView, center);
    const sx = Math.round(lc[0] / texel) * texel - lc[0], sy = Math.round(lc[1] / texel) * texel - lc[1];
    M4.ortho(this.lightProj, -halfSize - sx, halfSize - sx, -halfSize - sy, halfSize - sy, 0.1, depth);
    M4.mul(this.lightVP, this.lightProj, this.lightView);
  }

  /* ---------- frame ---------- */
  _setCommon(pr, vp, hud) {
    const gl = this.gl, u = pr.u, e = this.env;
    this._hud = hud;
    gl.uniformMatrix4fv(u.uVP, false, vp);
    if (u.uTime) gl.uniform1f(u.uTime, e.time);
    if (u.uWind) gl.uniform4fv(u.uWind, e.wind);
    if (u.uSwayAmt) gl.uniform1f(u.uSwayAmt, 1);
    if (u.uCurve) gl.uniform4fv(u.uCurve, hud ? [0, 0, 0, 1e9] : e.curve);
    if (u.uCurveAmt) gl.uniform1f(u.uCurveAmt, hud ? 0 : 1);
    if (u.uCurveDir) gl.uniform2fv(u.uCurveDir, e.curveDir);
    if (pr === this.progMain) {
      gl.uniform3fv(u.uCamPos, hud ? this.hudCamPos : this.camPos);
      gl.uniform3fv(u.uSunDir, hud ? this.hudSun : e.sunDir);
      gl.uniform3fv(u.uSunCol, e.sunCol);
      gl.uniform3fv(u.uSkyCol, e.skyCol);
      gl.uniform3fv(u.uGroundCol, e.groundCol);
      gl.uniformMatrix4fv(u.uLightVP, false, this.lightVP);
      gl.uniform1f(u.uShadowOn, hud ? 0 : 1);
      gl.uniform2f(u.uShadowTexel, 1 / this.shadowSize, 1 / this.shadowSize);
      gl.uniform4fv(u.uFog, e.fog);
      gl.uniform3fv(u.uFogCol, e.fogCol);
      gl.uniform4fv(u.uDof, e.dof);
      gl.uniform1f(u.uHud, hud ? 1 : 0);
      gl.uniform4fv(u.uCloud, e.cloud);
      gl.uniform1f(u.uAlpha, 1);
      gl.uniform4f(u.uStain, 0, 0, 0, 0);
      gl.uniform2f(u.uFogMul, 1, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(u.uShadow, 0);
    }
  }
  _drawItems(pr, items, shadowPass) {
    const gl = this.gl, u = pr.u;
    let lastStain = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (shadowPass && it.noShadow) continue;
      const m = it.mesh;
      if (!m || (m.inst && m.inst.n === 0)) continue;
      gl.uniformMatrix4fv(u.uModel, false, it.model || this.ident);
      if (it.deform) { gl.uniform4fv(u.uDeform, it.deform.subarray(0, 4)); gl.uniform4fv(u.uDeform2, it.deform.subarray(4, 8)); }
      else { gl.uniform4f(u.uDeform, 1, 0, 1, 0); gl.uniform4f(u.uDeform2, 0, 0, 0, 0); }
      if (!shadowPass) {
        if (it.tint) gl.uniform4fv(u.uTint, it.tint); else gl.uniform4f(u.uTint, 1, 1, 1, 0);
        if (it.stain) { gl.uniform4fv(u.uStain, it.stain); lastStain = true; } else if (lastStain) { gl.uniform4f(u.uStain, 0, 0, 0, 0); lastStain = false; }
      }
      if (it.sway !== undefined) gl.uniform1f(u.uSwayAmt, it.sway);
      if (it.fogMul && !shadowPass) gl.uniform2fv(u.uFogMul, it.fogMul);
      if (it.flat || it.curve !== undefined) gl.uniform1f(u.uCurveAmt, this._hud ? 0 : (it.flat ? 0 : it.curve));
      gl.bindVertexArray(m.vao);
      if (m.inst) gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.inst.n);
      else gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      if (it.sway !== undefined) gl.uniform1f(u.uSwayAmt, 1);
      if (it.fogMul && !shadowPass) gl.uniform2f(u.uFogMul, 1, 1);
      if (it.flat || it.curve !== undefined) gl.uniform1f(u.uCurveAmt, this._hud ? 0 : 1);
    }
    gl.bindVertexArray(null);
  }
  render(items, glassItems, hudItems, hudCam) {
    const gl = this.gl, e = this.env;
    // ---- shadow pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3.0);
    gl.useProgram(this.progShadow.p);
    this._setCommon(this.progShadow, this.lightVP, false);
    this._drawItems(this.progShadow, items, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // ---- main pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msFB);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.progSky.p);
    gl.uniformMatrix4fv(this.progSky.u.uInvVP, false, this.invVP);
    gl.uniform3fv(this.progSky.u.uCamPos, this.camPos);
    gl.uniform3fv(this.progSky.u.uZenith, e.zenith);
    gl.uniform3fv(this.progSky.u.uHorizon, e.horizon);
    gl.uniform3fv(this.progSky.u.uSunDir, e.sunDir);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(this.progMain.p);
    this._setCommon(this.progMain, this.vp, false);
    this._drawItems(this.progMain, items, false);
    if (glassItems && glassItems.length) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      for (const g of glassItems) {
        gl.uniform1f(this.progMain.u.uAlpha, g.alpha || 0.25);
        this._drawItems(this.progMain, [g], false);
      }
      gl.uniform1f(this.progMain.u.uAlpha, 1);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.disable(gl.CULL_FACE);
    // ---- resolve
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msFB);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneT.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // ---- blur chain
    gl.disable(gl.DEPTH_TEST);
    const blit = (src, dst) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
      gl.blitFramebuffer(0, 0, src.w, src.h, 0, 0, dst.w, dst.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    };
    const blur = (a, b, scale) => {
      gl.useProgram(this.progBlur.p);
      gl.bindVertexArray(this.emptyVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(this.progBlur.u.uTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h);
      gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(this.progBlur.u.uDir, scale / a.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); gl.viewport(0, 0, a.w, a.h);
      gl.bindTexture(gl.TEXTURE_2D, b.t); gl.uniform2f(this.progBlur.u.uDir, 0, scale / a.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    blit(this.sceneT, this.hA); blur(this.hA, this.hB, 1.0);
    blit(this.hA, this.qA); blur(this.qA, this.qB, 1.0); blur(this.qA, this.qB, 1.6);
    blit(this.qA, this.eA); blur(this.eA, this.eB, 1.0); blur(this.eA, this.eB, 1.8);
    // ---- composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.progComp.p);
    const cu = this.progComp.u;
    const bind = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };
    bind(0, this.sceneT.t, cu.uSharp); bind(1, this.hA.t, cu.uB1); bind(2, this.qA.t, cu.uB2); bind(3, this.eA.t, cu.uB3);
    gl.uniform2f(cu.uAspect, this.w / this.h, 1);
    gl.uniform4fv(cu.uGlare, e.glare);
    gl.uniform4fv(cu.uGrade, e.grade);
    gl.uniform4fv(cu.uFlash, e.flash);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // ---- HUD
    if (hudItems && hudItems.length) {
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(this.progMain.p);
      this.hudCamPos = hudCam.pos; this.hudSun = hudCam.sun;
      this._setCommon(this.progMain, hudCam.vp, true);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      this._drawItems(this.progMain, hudItems, false);
      gl.disable(gl.CULL_FACE);
    }
  }
}
V.Renderer = Renderer;
})();
