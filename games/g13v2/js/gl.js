/* ===== gl.js : WebGL で「背後から光が透けるガラス」を毎フレーム計算する ===== */
'use strict';
var GLR = (function () {
  var M = {};
  var gl, cv, progMain, progSpr, progPart, triBuf, sprBuf, partBuf;
  var texGlass, texInfo, texHalo, texId, texAtlas;
  var idData = new Uint8Array(256 * 4);
  M.idData = idData;
  M.NWIN = 13;

  var NOISE = [
    'float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
    'float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x), u.y); }',
    'uniform float uTime; uniform vec4 uSun; uniform vec3 uTint; uniform vec4 uBeam; uniform vec4 uShaft;',
    'float cloudL(vec2 p){ float t=uTime; float n = vn(p*0.0055+vec2(t*0.011,t*0.0035))*0.62 + vn(p*0.014+vec2(-t*0.017,t*0.006))*0.38;',
    '  return mix(0.86, 1.07, smoothstep(0.18, 0.82, n)); }',
    'float sunL(vec2 p){ vec2 d=p-uSun.xy; return exp(-dot(d,d)/(2.*uSun.w*uSun.w))*uSun.z; }',
    'float beamL(vec2 p){ vec2 bd=vec2(cos(uBeam.y), sin(uBeam.y)); float bx=dot(p,bd)-uBeam.x; return exp(-bx*bx/(uBeam.w*uBeam.w))*uBeam.z; }'
  ].join('\n');

  var VS_MAIN = 'attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP*0.5+0.5; vUv.y = 1.0-vUv.y; gl_Position = vec4(aP,0.,1.); }';
  var FS_MAIN = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform sampler2D uGlass, uInfo, uHalo, uIdTex;',
    'uniform vec4 uView;',
    'uniform vec4 uWin[13]; uniform vec3 uWinC[13];',
    'uniform vec4 uRip[8]; uniform vec3 uRipC[8];',
    'uniform vec4 uSheen;',
    NOISE,
    'vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(0.57735); float ca=cos(a); return c*ca + cross(k,c)*sin(a) + k*dot(k,c)*(1.-ca); }',
    'void main(){',
    '  vec2 p = uView.xy + vUv*uView.zw;',
    '  vec3 alb = texture2D(uGlass, vUv).rgb;',
    '  vec3 inf = texture2D(uInfo, vUv).rgb;',
    '  float lead = inf.r; float id = floor(inf.g*255.+0.5); float rnd = inf.b;',
    '  vec4 idd = texture2D(uIdTex, vec2((id+0.5)/256., 0.5));',
    '  float t = uTime;',
    '  float cl = cloudL(p); float sn = sunL(p);',
    '  vec2 dv = p-uSun.xy; float r = length(dv); float an = atan(dv.y, dv.x);',
    '  float rays = vn(vec2(an*uShaft.z + uShaft.x, t*0.04 + r*0.0012));',
    '  rays = smoothstep(0.5, 0.95, rays) * smoothstep(20., 150., r) * exp(-r/560.);',
    '  float beam = beamL(p);',
    '  float flick = 1. + 0.05*sin(t*(0.33+rnd*0.8) + rnd*40.);',
    '  float shimmer = 1. + 0.08*(vn(p*vec2(0.07,0.11) + vec2(t*0.22, rnd*37.)) - 0.5);',
    '  float L = cl * (0.97 + 0.13*sn) * flick * shimmer * (1. + rays*uShaft.y*0.35 + beam*0.4);',
    '  vec3 col = alb * L * uTint;',
    '  vec3 spill = vec3(0.);',
    '  for (int i=0;i<13;i++){ vec4 w=uWin[i]; vec2 d=p-w.xy; spill += uWinC[i]*(w.w*exp(-dot(d,d)/(w.z*w.z))); }',
    '  spill = spill/(1.+max(max(spill.r,spill.g),spill.b)*0.9);',
    '  col += spill*(0.22+0.78*alb);',
    '  float rs=0.; vec3 rc=vec3(0.);',
    '  for (int i=0;i<8;i++){ vec4 rp=uRip[i]; if (rp.w>0.001){ float d=length(p-rp.xy); float rad=rp.z*330.; float wd=9.+rp.z*30.; float ring=exp(-(d-rad)*(d-rad)/(wd*wd))*rp.w; rs+=ring; rc+=uRipC[i]*ring; } }',
    '  if (rs>0.001){ float k=min(rs,0.55)/rs; col += (alb*0.85*rs + rc*0.4)*k; }',
    '  float sh = dot(p, vec2(0.8,0.6)) - uSheen.x; float sheen = exp(-sh*sh/(uSheen.y*uSheen.y))*uSheen.z;',
    '  col += (0.25+0.75*alb)*sheen*(0.6+0.4*vn(p*0.05+rnd*20.));',
    '  col += alb*idd.g*1.0 + (0.45+0.55*alb)*idd.r*0.9;',
    '  if (idd.b > 0.002) col = mix(col, hueRot(col, idd.b*6.2832 + p.x*0.012 - p.y*0.008 + t*1.7)*1.08, min(1., idd.b*20.));',
    '  float m = max(col.r, max(col.g, col.b));',
    '  col = min(col, vec3(1.)) + vec3(max(m-1., 0.)*0.5);',
    '  vec3 leadC = vec3(0.05,0.035,0.06) + vec3(1.,.95,.8)*(rays*uShaft.y*0.05 + beam*0.07 + sheen*0.08);',
    '  col = mix(col, leadC, smoothstep(0.12, 0.88, lead));',
    '  vec3 h = texture2D(uHalo, vUv).rgb;',
    '  col += h*h*(0.08+0.16*sn)*cl*uTint;',
    '  col += vec3(1.,.96,.86)*(rays*uShaft.w*0.6 + beam*0.045);',
    '  gl_FragColor = vec4(min(col, vec3(1.)), 1.);',
    '}'
  ].join('\n');

  var VS_SPR = [
    'attribute vec2 aPos; attribute vec2 aUv; attribute vec4 aCol;',
    'uniform vec4 uView; varying vec2 vUv; varying vec4 vCol; varying vec2 vP;',
    'void main(){ vUv=aUv; vCol=aCol; vP=aPos; vec2 n=(aPos-uView.xy)/uView.zw*2.-1.; gl_Position=vec4(n.x,-n.y,0.,1.); }'
  ].join('\n');
  var FS_SPR = [
    'precision highp float;',
    'uniform sampler2D uAtlas; varying vec2 vUv; varying vec4 vCol; varying vec2 vP;',
    NOISE,
    'void main(){',
    '  vec4 tx = texture2D(uAtlas, vUv);',
    '  float L = cloudL(vP)*(0.97+0.13*sunL(vP))*(1.+beamL(vP)*0.4);',
    '  vec3 c = tx.rgb*L*mix(vec3(1.), uTint, 0.4)*1.03 + vCol.rgb*tx.a;',
    '  gl_FragColor = vec4(min(c, vec3(tx.a)), tx.a)*vCol.a;',
    '}'
  ].join('\n');

  var VS_PART = [
    'attribute vec2 aPos; attribute vec2 aCorner; attribute vec2 aSR; attribute vec4 aCol; attribute float aShape;',
    'uniform vec4 uView; varying vec2 vC; varying vec4 vCol; varying float vShape;',
    'void main(){ float s=sin(aSR.y), c=cos(aSR.y); vec2 o=vec2(aCorner.x*c-aCorner.y*s, aCorner.x*s+aCorner.y*c)*aSR.x;',
    '  vec2 p=aPos+o; vec2 n=(p-uView.xy)/uView.zw*2.-1.; gl_Position=vec4(n.x,-n.y,0.,1.); vC=aCorner; vCol=aCol; vShape=aShape; }'
  ].join('\n');
  var FS_PART = [
    'precision highp float;',
    'varying vec2 vC; varying vec4 vCol; varying float vShape;',
    'void main(){',
    '  vec2 q=vC; float a=0.; vec3 col=vCol.rgb; float r=length(q);',
    '  if (vShape<0.5){ a = exp(-r*r*5.); }',
    '  else if (vShape<1.5){ float cr = max(exp(-abs(q.x)*16.)*exp(-abs(q.y)*1.9), exp(-abs(q.y)*16.)*exp(-abs(q.x)*1.9)); a = cr + exp(-r*r*14.)*0.9; col = mix(col, vec3(1.), exp(-r*r*30.)); }',
    '  else if (vShape<2.5){ float an=atan(q.y,q.x); float sr=0.48+0.3*(0.5+0.5*cos(5.*an+1.5708)); a=smoothstep(sr*0.95, sr*0.8, r*1.15); col = mix(col, vec3(1.), smoothstep(0.35,0.,r)*0.6); float rim=smoothstep(sr*0.8,sr*0.9,r*1.15)*a; col=mix(col, col*0.35, rim*0.7); }',
    '  else if (vShape<3.5){ vec2 h=vec2(q.x,-q.y)*1.25; h.y+=0.3; float v=h.x*h.x+pow(h.y-pow(abs(h.x),0.66)*0.78,2.); a=smoothstep(0.66,0.54,v); col=mix(col, vec3(1.), smoothstep(0.25,0.,length(q-vec2(-0.25,-0.2)))*0.7); col=mix(col, col*0.4, smoothstep(0.48,0.62,v)*0.8); }',
    '  else { float v = abs(q.x)*1.1 + abs(q.y)*0.8 + q.x*q.y*0.3; a = smoothstep(0.82, 0.74, v); col = mix(col*0.25, col, smoothstep(0.78,0.62,v)); col = mix(col, vec3(1.), smoothstep(0.3,0.,length(q-vec2(-0.2,-0.2)))*0.6); }',
    '  gl_FragColor = vec4(col*a*(vShape>3.5?1.:1.), vCol.a*a);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
    return s;
  }
  function prog(vs, fs, attrs) {
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    p.u = {};
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i), nm = info.name.replace(/\[0\]$/, ''); p.u[nm] = gl.getUniformLocation(p, info.name); }
    p.attrs = attrs;
    return p;
  }
  function mkTex(filter) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  M.init = function (canvas) {
    cv = canvas;
    var opt = { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl', opt) || canvas.getContext('experimental-webgl', opt);
    if (!gl) return false;
    progMain = prog(VS_MAIN, FS_MAIN, ['aP']);
    progSpr = prog(VS_SPR, FS_SPR, ['aPos', 'aUv', 'aCol']);
    progPart = prog(VS_PART, FS_PART, ['aPos', 'aCorner', 'aSR', 'aCol', 'aShape']);
    triBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    sprBuf = gl.createBuffer(); partBuf = gl.createBuffer();
    texGlass = mkTex(gl.LINEAR); texInfo = mkTex(gl.NEAREST); texHalo = mkTex(gl.LINEAR); texId = mkTex(gl.NEAREST); texAtlas = mkTex(gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, texId);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, idData);
    M.gl = gl;
    return true;
  };

  function up(tex, src, premul) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premul);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  M.uploadStatic = function (glass, info, halo) { up(texGlass, glass); up(texInfo, info); up(texHalo, halo); };
  M.uploadHalo = function (halo) { up(texHalo, halo); };
  M.uploadAtlas = function (atlas) { up(texAtlas, atlas, true); };
  M.subUpload = function (which, x, y, data) { // data: ImageData
    gl.bindTexture(gl.TEXTURE_2D, which === 'glass' ? texGlass : which === 'info' ? texInfo : texAtlas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, which === 'atlas');
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, data);
  };

  function bindAttrs(p, layout, stride) {
    var off = 0;
    for (var i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    layout.forEach(function (n, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
  }
  function common(p, S) {
    gl.uniform1f(p.u.uTime, S.time);
    gl.uniform4fv(p.u.uSun, S.sun);
    gl.uniform3fv(p.u.uTint, S.tint);
    gl.uniform4fv(p.u.uBeam, S.beam);
    gl.uniform4fv(p.u.uShaft, S.shaft);
    gl.uniform4fv(p.u.uView, S.view);
  }

  /* S: 描画状態 */
  M.render = function (S) {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    // ID テーブル
    gl.bindTexture(gl.TEXTURE_2D, texId);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, idData);
    // 背景ガラス
    gl.useProgram(progMain);
    common(progMain, S);
    gl.uniform4fv(progMain.u.uWin, S.win); gl.uniform3fv(progMain.u.uWinC, S.winC);
    gl.uniform4fv(progMain.u.uRip, S.rip); gl.uniform3fv(progMain.u.uRipC, S.ripC);
    gl.uniform4fv(progMain.u.uSheen, S.sheen);
    [[texGlass, 'uGlass'], [texInfo, 'uInfo'], [texHalo, 'uHalo'], [texId, 'uIdTex']].forEach(function (b, i) {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, b[0]); gl.uniform1i(progMain.u[b[1]], i);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    bindAttrs(progMain, [2], 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    // スプライト（ユニコーン・花・ちょう）
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (S.sprN) {
      gl.useProgram(progSpr); common(progSpr, S);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAtlas); gl.uniform1i(progSpr.u.uAtlas, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf); gl.bufferData(gl.ARRAY_BUFFER, S.sprData.subarray(0, S.sprN * 8), gl.DYNAMIC_DRAW);
      bindAttrs(progSpr, [2, 2, 4], 8);
      if (S.scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(S.scissor[0], S.scissor[1], S.scissor[2], S.scissor[3]); }
      gl.drawArrays(gl.TRIANGLES, 0, S.sprN - (S.topN || 0));
      gl.disable(gl.SCISSOR_TEST);
      if (S.topN) gl.drawArrays(gl.TRIANGLES, S.sprN - S.topN, S.topN);
    }
    // 粒子（きらきら・紙吹雪）
    if (S.partN) {
      gl.useProgram(progPart); gl.uniform4fv(progPart.u.uView, S.view);
      gl.bindBuffer(gl.ARRAY_BUFFER, partBuf); gl.bufferData(gl.ARRAY_BUFFER, S.partData.subarray(0, S.partN * 11), gl.DYNAMIC_DRAW);
      bindAttrs(progPart, [2, 2, 2, 4, 1], 11);
      gl.drawArrays(gl.TRIANGLES, 0, S.partN);
    }
  };

  return M;
})();
