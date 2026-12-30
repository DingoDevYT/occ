// The anime shading pipeline. No outlines. Three passes: shapes (depth + what each pixel is), colour, then glow and grading
import { HOLEFN, HOLEEDGE, holeCode } from './holes.js';
import * as THREE from 'three';
import { fxOn, fxKey, fxUniforms, fxVertex, fxFragment } from './magic.js';
const V2 = THREE.Vector2;
const V3 = THREE.Vector3;
const C = h => new THREE.Color(h);
export const G = {
	uTime: { value: 0 },
	uPass: { value: 0 },
	tInfo: { value: null },
	tDep: { value: null },
	tOcc: { value: null },
	uRes: { value: new V2(1, 1) },
	uNF: { value: new V2(0.1, 40) },
	uSun: { value: new V3(-0.5, 0.62, 0.6).normalize() },
	uRimC: { value: C('#dfe8ff') },
	uRimS: { value: 1 },
	uLitC: { value: new V3(1, 1, 1) },
	uShC: { value: new V3(1, 1, 1) },
	uFeet: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
	uProj: { value: 1 },
	uHQ: { value: 1 },
};
export const headU = () => ({
	uBR: { value: new V3(1, 0, 0) },
	uBF: { value: new V3(0, 0, 1) },
	uHF: { value: new V3(0, 0, 1) },
	uHR: { value: new V3(1, 0, 0) },
	uHU: { value: new V3(0, 1, 0) },
	uEye: { value: new V3() },
	uFx: { value: new THREE.Vector4() },
	uGaze: { value: new V2() },
	uLive: { value: [new THREE.Vector4(), new THREE.Vector4()] },
	uLook: { value: 0 },
});
const PARS = `
uniform float uLook, uTime, uPass, uProj, uHQ, uHeadwear, uGhost, uPeek, uKind, uDye, uGloss, uMetal, uEmit, uRimS, uSoft; uniform sampler2D tInfo, tDep, tOcc, tDecal; uniform vec2 uRes, uNF, uGlassX; uniform vec3 uBR, uBF, uLitC, uShC, uSun, uRimC, uHF, uHR, uHU, uEye, uTintA, uTintB, uBleed; uniform vec3 uC[12], uS[3], uLine; uniform float uFur, uPlain; uniform vec4 uFx, uDec, uSkinO, uDet; uniform vec3 uStitch; uniform sampler2D tDetail; uniform vec2 uGaze; uniform vec4 uNose, uTrim, uSide, uTopE; uniform vec2 uGap; varying vec3 vW, vWN, vR; flat varying float vG;
vec3 toS(vec3 c){ return pow(max(c, 0.), vec3(1. / 2.2)); } vec3 toL(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
float n1(float x){ return fract(sin(x * 127.1) * 43758.5453); } float vn(float x){ float i = floor(x), f = fract(x); return mix(n1(i), n1(i + 1.), f * f * (3. - 2. * f)); }
float linZ(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
float aa(float d){ float w = fwidth(d) * .75; return smoothstep(-w, w, d); } // crisp edge at 0
float band(float d, float w){ return aa(w - abs(d)); }
vec3 ramp3(float l){ vec3 a = mix(uC[0], uC[1], smoothstep(.18, .62, l)); return mix(a, uC[2], smoothstep(.70, .98, l)); }`;
const DYE = (design, k, hole) => `#include <color_fragment>
${hole || ''}
if (uPass > .5) { if (uGhost > 5. ? (vR.y < uGhost - 10. || abs(vR.x) > uGlassX.x && vR.y > uGlassX.y) && int(vG + .5) != 1 && int(vG + .5) != 5 : uGhost + uPeek > .5) discard; gl_FragColor = vec4(uKind / 8., gl_FrontFacing ? 1. : 0., uHeadwear, 1.); return; }
if (uPeek > .5) { vec2 pu = gl_FragCoord.xy / uRes; float hr = texture2D(tInfo, pu).r, hz = linZ(texture2D(tDep, pu).r), pz = linZ(gl_FragCoord.z); if (hr < .18 || hr > .31 || pz - hz > .075) discard; } // eyes show through hair only, never through hands or hats
vec3 R = vR; float gl = uGloss, me = uMetal, em = uEmit, fo = 0., sa = 0., wo = 0., pl = 0.;
{ float l = dot(toS(diffuseColor.rgb), vec3(.3, .55, .15)); if (uDye > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, ramp3(l), uDye); vec3 c = diffuseColor.rgb; ${design || ''} gl = max(gl, uGloss * step(me, .5));${k === 1 ? ' if (sa == 0. && gl < .15 && me < .1) sa = .30;' : ''}${k === 1 ? '\n#ifdef USE_MAP\n if (vMapUv.y > 4.9 && vMapUv.y < 6.1) { int fr = int(vG + .5); vec3 fc = uC[fr > 5 ? 1 : fr]; float ft = vMapUv.y - 5.; c = mix(fc * mix(vec3(.70, .67, .71), vec3(.74, .72, .78), uLook), min(fc * mix(1.08, 1.03, uLook) + .010, vec3(1.)), smoothstep(mix(.22, .40, uLook), mix(.62, .49, uLook), ft)); gl = 0.; em = 0.; fo = 0.; sa = .001; }\n#endif\n' : ''}${k === 1 ? ' if (!gl_FrontFacing) { gl = 0.; em = 0.; fo = 0.; if (uTrim.w > 1.5 && vE.z > .5 && vE.x < max(0., vn(vE.y * 150.) * .9 + vn(vE.y * 38.) * .7 - .62) * .022 * smoothstep(.55, .25, vE.z - 1.)) discard; }' : ''} diffuseColor.rgb = c; }`;
const BODY = (k, fur) => `
{ const bool face = ${k === 3}, skin = ${k === 0 || k === 3}, hair = ${k === 2}, furry = ${!!fur}; vec3 N = normalize(vWN) * (gl_FrontFacing || skin ? 1. : -1.), V = normalize(cameraPosition - vW), L = uSun, alb = diffuseColor.rgb, col; vec3 nV = normalize((viewMatrix * vec4(N, 0.)).xyz); float NV = saturate(dot(N, V)), NL = dot(N, L); vec2 suv = gl_FragCoord.xy / uRes; float z = linZ(gl_FragCoord.z), asp = uRes.y / uRes.x;
  float drop = ${k > 2 ? '1.' : 'smoothstep(.2, .8, dot(sunlight(smoothstep(.42, .10, NL) * .0060) * alb, vec3(1.)) / (dot(alb, vec3(1.)) + 1e-4) * 1.9)'}; vec3 lV = normalize((viewMatrix * vec4(L, 0.)).xyz); float nose = 0.;
  if (${k > 3}) { col = alb; }
  else { float lum = dot(alb, vec3(.3, .55, .15)), nz = 0., nc = 1.;
    if (skin && !face && !furry) { float ny = R.y - uEye.y, nk = smoothstep(.076, .058, length(vec2(R.x, R.z - uEye.z + .075))) * smoothstep(-.175, -.150, ny) * mix(smoothstep(-.02, -.05, ny), smoothstep(.030, .005, ny), smoothstep(.014, -.016, R.z - uEye.z + .075)); float cv = smoothstep(-.0035, .0035, -.112 - R.x * R.x * 7. + dot(uHR, L) * R.x * .35 - ny); cv = mix(cv, smoothstep(-.062, -.140, ny), smoothstep(.014, -.016, R.z - uEye.z + .075)); nz = nk * (1. - pl); nc = cv; }
    if (face) { // the face is lit as one simple form that turns with the head
      vec3 q = vec3(R.x, (R.y - uEye.y) * .22, R.z - uEye.z + .085), P = normalize(uHR * q.x + uHU * q.y + uHF * q.z); vec3 Lf = normalize(vec3(L.x, L.y * .55, L.z)); NL = dot(P, Lf) * .95 + .17; if (furry) { vec3 M = normalize(N + P * .30); NL = dot(M, normalize(vec3(L.x, L.y * .85, L.z))) * .95 + .10; } if (!furry) { float side = dot(uHR, L), t = (R.y - uEye.y + uNose.z) / uNose.y, x = -R.x * sign(side) * 1000.; nose = smoothstep(-.3, .6, x) * smoothstep(.7, -.7, x - uNose.x * 820. * pow(clamp(1. - t, 0., 1.), 1.35) * sqrt(clamp(t / .32 + .8, 0., 1.))) * smoothstep(1., .40, t) * step(-.256, t) * smoothstep(-.004, .004, R.z - uEye.z) * smoothstep(.10, .34, abs(side)) * uNose.w; }
      // fringe and hats drop a shadow that stays joined to whatever casts it: walk towards the light instead of looking at one far point
      vec2 up2 = (viewMatrix * vec4(uHU, 0.)).xy; vec2 dl = normalize(normalize(up2 + 1e-4) * .9 + lV.xy * .42) * vec2(asp, 1.) * .0112 * uProj / z * mix(.55, 1., smoothstep(uEye.y - .045, uEye.y - .005, R.y)), o; float hs = 0.; int n = uHQ > .5 ? 7 : 4; for (int i = 1; i <= 7; i++) { if (i > n) break; o = dl * float(i) / float(n); vec2 oc = texture2D(tOcc, suv + o).rg; float hz = oc.g / max(oc.r, 1e-3); float t = float(i) / float(n); hs = max(hs, smoothstep(.30 + .22 * t, .56 + .26 * t, oc.r) * smoothstep(.0030, .0065, z - hz) * step(z - .16, hz)); } drop = 1. - smoothstep(.12, .62, hs * smoothstep(.080, .050, abs(R.x)) * smoothstep(-.046, -.028, R.z - uEye.z)); }
    if (furry && !face && R.y > uEye.y - .095 && abs(R.x) < .14) { vec3 q = vec3(R.x, (R.y - uEye.y) * .22, R.z - uEye.z + .085), P = normalize(uHR * q.x + uHU * q.y + uHF * q.z), M = normalize(N + P * .30); NL = mix(NL, dot(M, normalize(vec3(L.x, L.y * .85, L.z))) * .95 + .10, smoothstep(uEye.y - .095, uEye.y - .070, R.y)); drop = mix(drop, 1., smoothstep(uEye.y - .07, uEye.y - .03, R.y)); } // the back of a furry head is lit like its face
    if (hair) { vec3 q = R - vec3(0., uEye.y + .028, uEye.z - .078); drop = mix(drop, 1., smoothstep(.45, .78, normalize(q).y)); } // the crown never shades itself
    if (!skin && !hair) NL += fo;
    if (skin && !face && pl > 0.) { vec3 Nc = normalize(uBR * R.x / .15 + uBF * (R.z + .012) / .11); NL = mix(NL, dot(Nc, normalize(vec3(L.x, L.y * .30, L.z))) * .90 + .12, pl); drop = mix(drop, 1., pl); }
    float w = mix(face ? .058 : hair ? .038 : skin ? .050 : .024, .10, uSoft), k0 = NL - .06, lit = smoothstep(-mix(w, .20, pl), mix(w, .20, pl), k0) * drop, deep = smoothstep(.10, -.45, NL) * (1. - nz); lit = mix(lit, nc, nz);
    float hiC = max(alb.r, max(alb.g, alb.b)), sat = smoothstep(.10, .60, (hiC - min(alb.r, min(alb.g, alb.b))) / (hiC + .004)); vec3 cool = mix(vec3(.50, .545, .66), vec3(.60, .645, .755), smoothstep(.25, .8, lum)); float gold = smoothstep(.18, .60, (min(alb.r, alb.g) - alb.b) / (hiC + .004)); float own = smoothstep(.05, .17, (hiC - min(alb.r, min(alb.g, alb.b))) / (hiC + .004)); vec3 nm = alb / max(hiC, .004), sh = skin ? alb * uTintA : mix(alb * cool, alb * mix(vec3(1.), nm, .30) * mix(.50, .60, smoothstep(.25, .8, lum)) * vec3(1.03, .97, .95), own); sh = mix(sh, sh * (skin ? mix(vec3(.80, .82, .90), vec3(.80, .74, .90), sat) : mix(vec3(.80, .82, .90), vec3(.83, .785, .775), own)), deep * (skin ? .30 : .60));
    float edge = smoothstep(-w * 3.2, 0., k0) * (1. - smoothstep(0., w * 1.2, k0)) * drop * (1. - nz); if (!skin && !hair) edge = max(edge, lit * (1. - lit) * 3.2); float bk = skin && !furry ? 0. : 1. - smoothstep(.006, .050, lum); vec3 la = alb + mix(vec3(.0095, .0100, .0150), alb / max(hiC, .001) * .0140, sat) * bk; sh = mix(sh, la * vec3(.37, .35, .46), bk * .85); col = mix(sh, la, lit); col = mix(col, skin ? alb * uBleed : mix(alb * vec3(.88, .90, .97), max(mix(vec3(lum), alb, 1.32), 0.) * vec3(.93, .78, .80), sat), edge * (1. - pl) * (face ? .72 : skin ? .34 : hair ? .30 : .58)); if (face) { float dks = 1. - smoothstep(.06, .26, lum); col = mix(col, alb * mix(uTintA, uBleed, .45) * mix(1., .62, dks), nose * lit * mix(.62, .95, dks)); if (!furry) { float sg = sign(dot(uHR, L)), ty = (R.y - uEye.y + uNose.z) / uNose.y; col += alb * .55 * dks * lit * uNose.w * smoothstep(1., .35, length(vec2((R.x * sg * 1000. - 2.2) / 1.7, (ty - .62) / .20))) * smoothstep(-.004, .004, R.z - uEye.z); } } // colour bleeds at the shadow line
    float dark = 1. - smoothstep(.0, .10, lum); if ((!skin || furry) && !hair) col += vec3(.82, .88, 1.05) * dark * (.0105 * lit + .0230 * lit * smoothstep(.50, .56, NL) + .0070 * smoothstep(.2, .9, N.y) - .0030 * deep); // black cloth keeps its shape: two clear steps of light
    vec3 H = normalize(L + V); float NH = saturate(dot(N, H));
    if (hair) { // a drawn band of light round the crown: combed teeth on both edges, a thin echo below it, and a cooler tone where the hair is in shade
      vec3 q = R - vec3(0., uEye.y + .028, uEye.z - .078), P = normalize(uHR * q.x + uHU * q.y + uHF * q.z), ax = normalize(V * .62 + uHU * .80 + L * .10); float a = atan(q.x, q.z), h = dot(P, ax), cap = smoothstep(.155, .128, length(q)) * smoothstep(-.35, .05, dot(P, uHU));
      vec3 fl = normalize(P - ax * h), fv = normalize(V - ax * dot(V, ax) + 1e-4); float az = dot(fl, fv), at = a * 15., ci = floor(at), cf = fract(at) - .5, bt = a * 34. + 3.7, bi = floor(bt), bf = fract(bt) - .5; float tl = abs(dot(V, uHU)), calm = smoothstep(.72, .30, tl); float t1 = (1. - 2. * abs(cf)) * (.16 + .84 * step(.66, n1(ci + 11.))) * calm, t2 = (1. - 2. * abs(bf)) * (.10 + .60 * step(.70, n1(bi + 47.))) * calm;
      float wd = .043 * smoothstep(-.25, .72, az), d = h - .872, up = d - wd * (.30 + .55 * t2), lo = -d - wd * (.12 + 1.15 * t1 + .35 * t2), e1 = fwidth(d) + mix(.012, .0045, calm), band1 = smoothstep(e1, -e1, up) * smoothstep(e1, -e1, lo), gap = step(.10, n1(ci + 83.)); float d2 = d + .070, band2 = smoothstep(e1, -e1, abs(d2) - wd * (.03 + .24 * t1)) * step(.42, n1(ci + 29.)); float seen = cap * smoothstep(.12, .45, NV) * smoothstep(.88, .50, tl); band1 *= gap * seen; band2 *= seen;
      float loose = (1. - cap) * smoothstep(.965, .980, NH - (vn(R.x * 420. + R.z * 330.) - .5) * .02), pale = smoothstep(.30, .75, lum), dkh = 1. - smoothstep(.015, .16, lum); vec3 hi = mix(mix(alb * 1.75 + .055, alb * 2.3 + vec3(.030, .037, .050), dkh), vec3(1.02, 1.01, 1.03), pale), lowt = mix(sh * 1.42 + vec3(.012, .016, .028), alb * .93, pale); col *= mix(1., .93, pale);
      float am = mix(.86, .66, dkh); col = mix(col, mix(lowt, hi, lit), band1 * am); col = mix(col, mix(lowt, mix(alb * 1.28 + .010, vec3(1.), pale), lit), band2 * am * .55); col = mix(col, hi, loose * .45 * lit); col += vec3(.75, .85, 1.1) * dark * (.007 * lit + .006 * smoothstep(.45, .53, NL) * lit); }
    if (uLook > .5) {
      float hl = clamp((face || skin && !furry ? NL : NL) * .5 + .5, 0., 1.), T = face ? .53 : hair ? .50 : .52, s = face ? .022 : skin ? .035 : hair ? .060 : .040, a1 = mix(smoothstep(T - s, T + s, hl) * drop, nc, nz), a2 = mix(smoothstep(.16, .40, hl) * mix(.55, 1., drop), 1., nz), wm = 1. - uSkinO.y; vec3 vib = max(mix(vec3(lum), alb, 1.22), 0.), s1, s2, top;
      if (skin && !furry) { s1 = alb * mix(uTintA, vec3(.80, .585, .545), wm); s2 = s1 * vec3(.80, .70, .76); top = alb * mix(.975, 1.02, smoothstep(.55, .95, hl)); }
      else { float pale = smoothstep(.25, .75, lum); s1 = mix(alb * mix(vec3(.54, .53, .59), vec3(.69, .70, .765), pale), vib * mix(vec3(.50, .44, .52), vec3(.66, .58, .64), pale), own); if (hair) s1 = mix(s1, vib * mix(vec3(.60, .56, .66), vec3(.76, .68, .72), pale), .6 * own); s2 = s1 * vec3(.66, .64, .74); top = alb * (hair ? mix(.98, 1.08, smoothstep(.52, .96, hl)) : mix(.93, 1.05, smoothstep(.52, .96, hl))); }
      float form = smoothstep(-.7, .9, nV.y); s1 *= mix(.90, 1.08, form); col = mix(mix(s2, s1, a2), top, a1); float tm = a1 * (1. - a1) * 4. * step(.5, drop); if (skin && !furry) col = mix(col, alb * vec3(1.02, .70, .60), tm * .45 * wm);
      if (face) { col = mix(col, s1, nose * a1 * .55); }
      vec3 bx = normalize(vec3(sign(lV.x) * .50, .62, .62)); float mc = max(0., dot(nV, bx));
      if (!skin && !hair) { float bl = 1. - smoothstep(.01, .10, lum); col += (alb * .26 + vec3(.011, .011, .012) * bl) * smoothstep(.55, .98, mc) * mix(.35, 1., a1); col += vec3(.012, .011, .012) * bl * mix(.45, 1., form); col *= mix(1., .80, smoothstep(.50, 1., 1. - NV) * .55); }
      if (skin && !furry) col = mix(col, alb * mix(uTintA, vec3(.93, .70, .64), wm), smoothstep(.62, 1., 1. - NV) * .42 * a1);
      #ifdef USE_MAP
      if (hair) { vec3 q = R - vec3(0., uEye.y + .028, uEye.z - .078), P = normalize(uHR * q.x + uHU * q.y + uHF * q.z), ax = normalize(V * .58 + uHU * .82 + L * .16); float id = floor(vMapUv.y), rn = n1(id * 1.73 + .37), sx = fract(vMapUv.x), ar = abs(sx - .5) * 2., tl = abs(dot(V, uHU)), h = dot(P, ax) - .855 + (rn - .5) * .050 - ar * ar * .034, wd = mix(.012, .030, n1(id * 3.1 + 1.7)) * (1. - ar * ar * .85), cap = smoothstep(.170, .135, length(q)) * smoothstep(-.35, .05, dot(P, uHU)) * smoothstep(.10, .40, NV) * smoothstep(.90, .55, tl), e1 = fwidth(h) + .0035, cr = smoothstep(wd + e1, wd - e1, abs(h)) * step(.5, id) * cap; float dkh = 1. - smoothstep(.015, .16, lum);
        vec3 hi = mix(mix(alb * 1.32 + .030, alb * 1.8 + vec3(.020, .024, .034), dkh), min(alb * 1.10 + .10, vec3(1.02)), smoothstep(.35, .75, lum)); col = mix(col, mix(s1 * 1.22, hi, a1), cr * .62); col = mix(col, col * 1.10 + vec3(.004, .005, .008), smoothstep(.16, .0, abs(h)) * cap * .55); col += vec3(.010, .012, .017) * dkh * mix(.4, 1., a1); col *= mix(1., .84, smoothstep(.45, 1., 1. - NV) * .6); }
      #endif
      if (uHQ > .5 && gl_FrontFacing) { vec2 gz = vec2(dFdx(z), dFdy(z)), r0 = vec2(asp, 1.) * .0075 * uProj / z; float oc = 0.; if (length(gz * r0 * uRes) < .030) for (int i = 0; i < 8; i++) { float an = float(i) * .7854 + .3; vec2 o = vec2(cos(an), sin(an)) * r0 * (i / 2 * 2 == i ? 1. : .5); float dz = z + dot(gz, o * uRes) - linZ(texture2D(tDep, suv + o).r); oc += smoothstep(.0016, .0070, dz) * smoothstep(.050, .022, dz); } oc *= face ? .06 : .125; col *= mix(vec3(1.), skin ? vec3(.80, .60, .56) : vec3(.62, .60, .68), clamp(oc * 1.25, 0., 1.) * (skin ? .75 : .85)); }
      lit = a1; sa = 0.; sh = s1; }
    if (sa > .01) sa = min(1., sa + .22 * bk);
    if (sa > 0.) { float sw = dot(N, normalize(L * .8 + V)), s1 = smoothstep(.62, .96, sw), s2 = smoothstep(.10, .55, 1. - NV) * .35; col = mix(col, alb * 1.45 + vec3(.060, .058, .066), clamp(s1 * .72 + s2, 0., 1.) * mix(.40, 1., lit) * sa); col = mix(col, sh * .86, smoothstep(.40, .10, sw) * .35 * sa * lit); }
    if (wo > 0.) col = mix(col, alb * 1.22 + vec3(.030), smoothstep(.36, .86, 1. - NV) * .78 * wo * mix(.35, 1., lit));
    if (gl > .2 && gl < .75) { float sh2 = dot(N, normalize(V + normalize(L * .55 + vec3(0., .85, 0.)))), ln = smoothstep(.958, .966, sh2) * .78 + smoothstep(.82, .85, sh2) * .12; col = mix(col, min(alb * 1.9 + vec3(.170, .166, .168), vec3(1.)), ln * mix(.45, 1., lit)); }
    if (gl > 0.) { float crisp = smoothstep(.40, .80, gl), g1 = smoothstep(.0, .025, NH - mix(.985, .912, min(1.2, gl) * .6)), sheen = smoothstep(.66, .97, NH) * (1. - crisp * .45), st = smoothstep(.135, .100, abs(nV.x - sign(lV.x) * .50)) * smoothstep(.72, .40, abs(nV.y)) * crisp; float on = mix(.35, 1., lit), am = min(1., gl * 1.2); col = mix(col, alb * 1.32 + vec3(.034, .037, .045), sheen * min(1., gl * 2.4) * .80 * on); col = mix(col, min(alb * 1.55 + vec3(.115, .120, .135), vec3(1.02)), max(g1 * mix(.45, 1., crisp), st * .42) * am * on); }
    if (me > 0.) { float m = nV.y * .8 + nV.x * -.35; vec3 k = mix(alb * .22, alb * .85, smoothstep(-.35, .1, m)); k = mix(k, min(mix(alb * 1.7 + .06, alb * 2.0 + .30, step(.9, me)), vec3(1.7)), smoothstep(.36, .385, m) * (1. - smoothstep(.485, .51, m))); k = mix(k, alb * .55, smoothstep(.62, .65, m) * (1. - smoothstep(.80, .83, m))); k += (alb * .6 + .10) * smoothstep(.86, .89, m); k = mix(k, alb * vec3(.55, .62, 1.0) * .8, smoothstep(-.55, -.8, m)); col = mix(col, k * mix(.7, 1., lit), me); }
    if (uHQ > .5 && pl < .5 && NV < .90 && gl_FrontFacing && dot(nV.xy, lV.xy) > 0.) { vec2 d = normalize(nV.xy + 1e-4) * vec2(asp, 1.) * .0042 * uProj / z; float z2 = linZ(texture2D(tDep, suv + d).r), e = smoothstep(.03, .08, z2 - z) * smoothstep(.90, .50, NV) * smoothstep(.45, .85, dot(nV.xy, normalize(lV.xy + 1e-4))); float dk = 1. - smoothstep(.02, .30, lum); col += (alb * uRimC * .62 * (1. - .80 * smoothstep(.35, .80, lum)) + vec3(.150, .165, .205) * dk * (1. + .45 * bk)) * e * uRimS * mix(1., 1.5, uLook) * (face ? .3 : 1.) * mix(.35, 1., lit) * (gl_FrontFacing ? 1. : 0.); } // a lift on the lit side only, in the material's own colour: never a line
    if (uHQ > .5 && receiveShadow && !skin && !hair) { vec2 cd = normalize(lV.xy + vec2(0., .6)) * vec2(asp, 1.) * .0052 * uProj / z; float slope = dot(vec2(dFdx(z), dFdy(z)), cd * uRes); if (abs(slope) < .012) { float cz = z + slope - linZ(texture2D(tDep, suv + cd).r), ct = smoothstep(.0045, .0080, cz) * smoothstep(.060, .030, cz); col = mix(col, min(col, sh), ct * .62); } }
    if (skin && !furry) { float dp = (1. - smoothstep(.02, .14, lum)) * (1. - pl); col += (alb * .85 + vec3(.024, .013, .008)) * dp * smoothstep(.12, .75, NL) * lit * (1. - nose * .7); col += vec3(.095, .066, .056) * dp * smoothstep(.52, .92, 1. - NV) * mix(.35, 1., lit); }
    if (skin) col = mix(col, alb * mix(vec3(1.), uBleed, .55), smoothstep(.60, .98, 1. - NV) * .20 * lit * (1. - pl));
    if (!gl_FrontFacing && !skin) col = sh * mix(.80, 1.04, smoothstep(-.10, .10, NL)) * mix(vec3(.74, .755, .81), vec3(.77, .735, .73), own) + vec3(.004, .004, .005);
    col *= mix(uShC, uLitC, lit);
  }
  col = min(col, vec3(1.02)) * mix(.95, 1.03, uLook); col += alb * em; outgoingLight = col; }
#include <opaque_fragment>`;
// The whole fragment shader. three's light code is left out: one sun, its shadow, and our own shading
const FRAG = `uniform vec3 diffuse; uniform float opacity;
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphatest_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
vec3 sunlight(float up){
#if NUM_DIR_LIGHTS > 0
  float s = 1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) s = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias - up, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
  #endif
  return directionalLights[0].color * s * RECIPROCAL_PI;
#else
  return vec3(0.);
#endif
}
//PARS
void main() { vec4 diffuseColor = vec4(diffuse, opacity); vec3 outgoingLight = vec3(0.);
#include <map_fragment>
//COLOUR
#include <alphatest_fragment>
//BODY
#include <colorspace_fragment>
}`;

const NUM = /(^|[^\w.])(\d+\.\d{4,5})(?![\d.e])/g;

export const lift = (K, src) =>
	src
		? src.replace(NUM, (_, a, v, at, all) => {
				let sign = 1;
				if (a === '-') {
					let i = at - 1;
					while (all[i] === ' ' || all[i] === '\n') i--;
					if (i < 0 || '(,=+*/<>?:-&|{;['.includes(all[i])) {
						sign = -1;
						a = '';
					}
				}
				return a + 'uK[' + ((K.push(sign * v) - 1) >> 2) + '].' + 'xyzw'[(K.length - 1) & 3];
			})
		: '';

export const REGIONS = ({
	root = [1, 1, 1],
	to = 0.2,
	gl = [0, 0, 0, 0],
	me = [0, 0],
	em = [1, 1],
	rib = [0, 0, 0],
} = {}) => {
	const f = v => v.toFixed(4);
	return `{ int ri = int(vG + .5); c = uC[ri] * mix(vec3(${root.map(f).join(', ')}), vec3(1.), smoothstep(0., ${f(to)}, vMapUv.y)); gl = ri == 0 ? ${f(gl[0])} : ri == 4 ? ${f(gl[1])} : ri == 5 ? ${f(gl[2])} : ${f(gl[3])}; me = ri == 4 ? ${f(me[0])} : ri == 5 ? ${f(me[1])} : 0.; em = uEmit * (ri == 4 ? ${f(em[0])} : ${f(em[1])}); float rb = ri == 0 ? ${f(rib[0])} : ri == 1 ? ${f(rib[1])} : 0.; if (rb > 0.) { float a = atan(R.x, R.z - uEye.z + .091) * rb, k = abs(fract(a) - .5) * 2.; c *= 1. - ${f(rib[2])} * smoothstep(.62, .92, k); } }`;
};
const BLACK = (() => {
	const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
	t.needsUpdate = true;
	return t;
})();
const RAMP = (() => {
	const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255]), 2, 1);
	t.needsUpdate = true;
	return t;
})();
const WHITE = (() => {
	const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
	t.needsUpdate = true;
	return t;
})();
const LIGHT = (t => {
	let h = 7;
	for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
	return (h >>> 0).toString(36);
})(PARS + FRAG + DYE('', 1) + BODY(1, 0) + BODY(3, 0) + BODY(2, 0));
export const KIND = { skin: 0, cloth: 1, hair: 2, face: 3, flat: 4, iris: 5 };

export function furShade(hex) {
	const t = {};
	C(hex).getHSL(t, THREE.SRGBColorSpace);
	const w = clamp1(t.s * 1.6) * (t.h < 0.17 || t.h > 0.92 ? 1 : 0);
	return {
		shade: C('#000').setRGB(lerp1(0.59, 0.66, w), lerp1(0.635, 0.52, w), lerp1(0.75, 0.54, w)),
		bleed: new V3(lerp1(0.89, 1.0, w), lerp1(0.91, 0.84, w), lerp1(0.96, 0.8, w)),
	};
}

export function calmShade(c) {
	const lab = ([r, g, b]) => {
		const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
		const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
		const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
		return [
			0.2105 * l + 0.7936 * m - 0.0041 * s,
			1.978 * l - 2.4286 * m + 0.4506 * s,
			0.0259 * l + 0.7828 * m - 0.8087 * s,
		];
	};
	const rgb = ([L, a, b]) => {
		const l = (L + 0.3963 * a + 0.2158 * b) ** 3;
		const m = (L - 0.1056 * a - 0.0639 * b) ** 3;
		const s = (L - 0.0895 * a - 1.2915 * b) ** 3;
		return [
			4.0767 * l - 3.3077 * m + 0.231 * s,
			-1.2684 * l + 2.6098 * m - 0.3413 * s,
			-0.0042 * l - 0.7034 * m + 1.7076 * s,
		];
	};
	const [L, a, b] = lab(c);
	const ch = Math.hypot(a, b);
	const h = Math.atan2(b, a);
	const to = 0.7;
	const d = Math.atan2(Math.sin(to - h), Math.cos(to - h));
	const make = (k, more, turn) => {
		const n = h + Math.max(-turn, Math.min(turn, d)) * Math.min(1, ch / 0.03);
		const q = ch * more + 0.006;
		const t = rgb([L * k, Math.cos(n) * q, Math.sin(n) * q]);
		return t.map((v, i) => Math.max(0.05, Math.min(1.05, Math.max(0, v) / Math.max(c[i], 0.004))));
	};
	return [make(0.8, 1.12, 0.14), make(0.9, 1.1, 0.1)];
}
export function skinShade(hex) {
	const c = C(hex);
	const t = {};
	const L = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
	c.getHSL(t, THREE.SRGBColorSpace);
	const warm = t.h > 0.018 && t.h < 0.13 && t.s > 0.12;
	if (warm) {
		const k = clamp1((L - 0.06) / 0.35);
		return {
			warm: 1,
			shade: C('#000').setRGB(
				lerp1(0.7, 0.845, k),
				lerp1(0.5, 0.625, k),
				lerp1(0.5, lerp1(0.68, 0.585, clamp1(t.s * 1.6 - 0.2)), k),
			),
			bleed: new V3(lerp1(1.0, 1.02, k), lerp1(0.7, 0.78, k), lerp1(0.64, 0.705, k)),
		};
	}
	const [a, m] = calmShade([c.r, c.g, c.b]);
	return { shade: C('#000').setRGB(...a), bleed: new V3(...m) };
}
const clamp1 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp1 = (a, b, t) => a + (b - a) * t;
// See-through cloth: first only the depth of its nearest layer, then the colour of that layer alone
export const GLASS = ([y, a, x = 99, b = a, low = 0]) =>
	` { int gi = int(vG + .5); bool gy = R.y < ${y.toFixed(4)}; if ((gy || abs(R.x) > ${x.toFixed(4)} && R.y > ${low.toFixed(4)}) && gi != 1 && gi != 5) { float gv = 1. - abs(dot(normalize(vWN), normalize(cameraPosition - vW))); diffuseColor.a = mix(gy ? ${a.toFixed(4)} : ${b.toFixed(4)}, 1., .55 * gv * gv); } else diffuseColor.a = 1.; }`;
export function nearest(R, scene, cam, geo, mat) {
	const c = mat.colorWrite;
	const d = mat.depthWrite;
	this.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, this.matrixWorld);
	this.normalMatrix.getNormalMatrix(this.modelViewMatrix);
	mat.colorWrite = false;
	mat.depthWrite = true;
	R.renderBufferDirect(cam, scene, geo, mat, this, null);
	mat.colorWrite = c;
	mat.depthWrite = d;
}
export function material(o, head) {
	const k = KIND[o.kind] ?? 1;
	const blend = o.alpha === 'BLEND';
	const m = new THREE.MeshToonMaterial({
		map: o.map || null,
		transparent: blend,
		alphaTest: o.alpha === 'MASK' ? 0.5 : blend ? 0.02 : 0,
		side: o.side ?? THREE.DoubleSide,
		depthWrite: !blend || o.kind === 'hair',
		gradientMap: RAMP,
		vertexColors: !!o.vc,
	});
	if (k > 3 || o.glass) m.forceSinglePass = true;
	if (o.tint) m.color.setRGB(o.tint[0], o.tint[1], o.tint[2], THREE.SRGBColorSpace);
	const ss = skinShade(o.skin || '#ffe6da');
	const cs = [...(o.dye || [])];
	while (cs.length < 12) cs.push(cs[cs.length - 1] || '#ffffff');
	const u = (m.userData.u = {
		uKind: { value: k },
		uDye: { value: o.dye && o.dyeing !== false ? 1 : 0 },
		uC: { value: cs.map(C) },
		uGloss: { value: o.gloss || 0 },
		uMetal: { value: o.metal || 0 },
		uEmit: { value: o.emit || 0 },
		uSoft: { value: o.soft || 0 },
		uTintA: { value: o.fur ? furShade(o.skin).shade : o.shadeSkin ? C(o.shadeSkin) : ss.shade },
		uBleed: { value: o.fur ? furShade(o.skin).bleed : ss.bleed },
		uHeadwear: { value: o.headwear || 0 },
		uGhost: { value: o.glass ? 10 + o.glass[0] : o.ghost || 0 },
		uGlassX: { value: new V2(o.glass?.[2] ?? 99, o.glass?.[4] ?? 0) },
		uPeek: { value: o.peek || 0 },
		uFur: { value: o.fur || 0 },
		uPlain: { value: o.plain || 0 },
		uTrim: { value: new THREE.Vector4(...(o.trim || [0, 0, 0, 0])) },
		uSide: {
			value: new THREE.Vector4(...(o.edge ? [o.edge[0], o.edge[1], o.stripe || 0, o.edge[3]] : [0, 0, 0, 0])),
		},
		uNose: { value: new THREE.Vector4(...(o.nose || [0.0056, 0.013, 0.0385, 1])) },
		uTopE: { value: new THREE.Vector4(9, 9, 9, 0) },
		uGap: { value: new THREE.Vector2(...(o.gap || [9, 9])) },
		uS: { value: (o.suits || ['#3a3d4a', '#ffffff', '#ff4a4a']).map(C) },
		uLine: { value: C(o.line || '#2a2228') },
		uSkinO: { value: new THREE.Vector4(...(o.skinO || [-1, 0, 0, 0])) },
		tDetail: { value: o.detail || BLACK },
		uDet: { value: new THREE.Vector4(...(o.det || [0, 0, 0, 0])) },
		uStitch: { value: C(o.stitchC || '#000000') },
		uTintB: { value: C(o.shade || '#b7a6d6') },
		tDecal: { value: o.decal || WHITE },
		uDec: { value: new THREE.Vector4(...(o.dec || [0, 0, 1, 1])) },
	});
	if (o.mk)
		Object.assign(u, {
			uMk: { value: o.mk.data },
			uMkN: { value: o.mk.n },
			tMarks: { value: o.mk.tex || BLACK },
			uSkinL: { value: new THREE.Vector4(...o.skinL) },
			uDip: { value: C(o.dip) },
		}); // marks and finish of the skin, see makeup.js
	const K = [];
	const design = lift(K, (o.design || '') + (o.holes?.length ? HOLEEDGE : ''));
	const fn = lift(K, (o.fn || '') + (o.holes?.length ? HOLEFN : ''));
	const hole = o.holes?.length ? lift(K, holeCode(o.holes)) : '';
	const mapGLSL = lift(K, o.mapGLSL);
	const nK = Math.max(1, Math.ceil(K.length / 4));
	while (K.length < nK * 4) K.push(0);
	u.uK = { value: Float32Array.from(K) };
	const X = k < 4 ? fxOn(o) : [];
	if (X.length) Object.assign(u, fxUniforms(X, o.fxJ)); // living materials, see magic.js
	m.onBeforeCompile = s => {
		Object.assign(s.uniforms, G, u, head);
		s.vertexShader = s.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec3 aRest; varying vec3 vW, vWN, vR; flat varying float vG;' +
					(k === 1 ? ' attribute vec3 aEdge; varying vec3 vE;' : ''),
			)
			.replace(
				'#include <project_vertex>',
				'#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vR = aRest; vG = uv.x;' +
					(k === 1 ? ' vE = aEdge;' : ''),
			);
		s.fragmentShader = FRAG.replace(
			'//PARS',
			() => PARS + (k === 1 ? 'varying vec3 vE;\n' : '') + `uniform vec4 uK[${nK}];\n` + fn,
		)
			.replace('#include <map_fragment>', () => mapGLSL || '#include <map_fragment>')
			.replace('//COLOUR', () => DYE(design, k, hole))
			.replace('//BODY', () => BODY(k, o.fur));
		if (X.length) {
			s.vertexShader = fxVertex(s.vertexShader);
			s.fragmentShader = fxFragment(
				s.fragmentShader,
				X,
				design,
				k === 2,
				fn,
				(k === 0 || k === 3) && !o.fur,
				k === 0 || k === 3 || !!o.fur,
			);
		}
	};
	const src = design + fn + mapGLSL + hole;
	let h = 7;
	for (let i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) | 0;
	const key = 'z' + LIGHT + '.' + k + (o.fur ? 'f' : '') + h + '.' + src.length + (X.length ? fxKey(X) : '');
	m.customProgramCacheKey = () => key;
	return m;
}
// Iris: parallax, a lit lower half, a dark lid shadow and moving light
export const IRIS = `
{ vec3 vw = normalize(cameraPosition - vW); vec2 pv = vec2(dot(vw, uHR), dot(vw, uHU)); vec2 uvp = vMapUv + pv * vec2(-.010, .018); vec4 t = texture2D(map, uvp), t0 = texture2D(map, vMapUv); t.a = t0.a; vec2 cc = vec2(vMapUv.x < .5 ? .25 : .75, uDec.y), e = (vMapUv - cc) / uDec.zw; float r = length(e);
  float dn = 1. - uLook * .85; t.rgb *= mix(vec3(1.), vec3(.30, .33, .46), smoothstep(.12, -.92, e.y) * .66 * dn); t.rgb *= mix(1., .66, smoothstep(-.40, -.56, e.y - e.x * e.x * .12) * dn); t.rgb += (1. - uLook * .72) * t.rgb * smoothstep(-.15, .75, e.y) * smoothstep(1., .5, r) * (1.05 + .10 * sin(uTime * 1.7)) + vec3(.030, .034, .040) * smoothstep(.10, .70, e.y) * smoothstep(1., .6, r); vec4 sh = texture2D(tDecal, vMapUv + uGaze * .72 + vec2(sin(uTime * 8.3), cos(uTime * 6.7)) * .0022 * uFx.w); t.rgb = mix(t.rgb, sh.rgb, sh.a); diffuseColor *= t; }`; // reflections belong to the light, not to the eye: they hold still while it turns
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (fs, u) =>
	new THREE.ShaderMaterial({
		vertexShader: VS,
		fragmentShader: fs,
		uniforms: u,
		depthTest: false,
		depthWrite: false,
		transparent: true,
		blending: THREE.NoBlending,
	});
export const STAGE = { now: null }; // the page's stage, for small pictures drawn with the same renderer
export class Stage {
	constructor(R, o = {}) {
		this.R = R;
		STAGE.now ||= this;
		this.level = o.quality ?? 2;
		this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
		this.q.frustumCulled = false;
		this.qs = new THREE.Scene();
		this.qs.add(this.q);
		this.qc = new THREE.Camera();
		this.v = new V2();
		this.black = new THREE.Color(0);
		this.bright = quad(
			'uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec4 s = vec4(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture2D(t, vUv + vec2(float(i), float(j)) * p * 1.5); s /= 9.; float l = max(max(s.r, s.g), s.b); gl_FragColor = vec4(s.rgb * smoothstep(1.0, 1.30, l), 1.); }',
			{ t: { value: null }, p: { value: new V2() } },
		);
		this.blur = quad(
			'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 s = texture2D(t, vUv).rgb * .20; for (int i = 1; i < 6; i++) { float f = float(i), w = exp(-f * f / 9.) * .165; s += (texture2D(t, vUv + d * f).rgb + texture2D(t, vUv - d * f).rgb) * w; } gl_FragColor = vec4(s, 1.); }',
			{ t: { value: null }, d: { value: new V2() } },
		);

		this.occm = quad(
			'uniform sampler2D tI, tD; uniform float few; uniform vec2 p, nf; varying vec2 vUv; void main(){ vec2 s = vec2(0.); float w = 0.; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { if (few > .5 && (i == -1 || i == 1 || j == -1 || j == 1)) continue; vec2 u = vUv + vec2(float(i), float(j)) * p * 1.4; vec4 h = texture2D(tI, u); float k = exp(-float(i * i + j * j) * .28), f = max(step(.18, h.r) * step(h.r, .31), step(.5, h.b)), d = texture2D(tD, u).r; s += vec2(1., nf.x * nf.y / (nf.y - d * (nf.y - nf.x))) * f * k; w += k; } gl_FragColor = vec4(s / w, 0., 1.); }',
			{
				tI: { value: null },
				tD: { value: null },
				p: { value: new V2() },
				nf: { value: new V2() },
				few: { value: 0 },
			},
		);
		this.mixm = quad(
			`uniform sampler2D t, b1, b2; uniform vec2 res; uniform float time, amt, clear, fx, shp, calm, few, roll, deco; uniform vec3 g0, g1, g2; varying vec2 vUv;
vec3 toS(vec3 c){ return pow(max(c, 0.), vec3(1. / 2.2)); }
float box2(vec2 q, vec2 b, float r){ q = abs(q) - b + r; return length(max(q, 0.)) - r; }
// The coloured stripe runs like a strip of film: holes along both edges and big plain signs between them, moving slowly
vec3 film(vec3 c, vec2 q, float e){ float s = q.y - time * .018, h = min(box2(vec2(q.x - .017, mod(s, .042) - .021), vec2(.0065, .0115), .004), box2(vec2(q.x - .163, mod(s, .042) - .021), vec2(.0065, .0115), .004)); c = mix(c, g0, smoothstep(e, -e, h) * .85); float id = floor(s / .150), n = fract(sin(id * 91.7) * 4731.3); vec2 m = vec2(q.x - .090, mod(s, .150) - .075); float d = n < .25 ? abs(length(m) - .032) - .010 : n < .45 ? (abs(m.x) + abs(m.y)) - .044 : n < .65 ? min(box2(m, vec2(.042, .012), .002), box2(m, vec2(.012, .042), .002)) : n < .82 ? min(length(m - vec2(0., .024)) - .018, box2(m + vec2(0., .022), vec2(.030, .013), .003)) : max(box2(m, vec2(.040, .040), .004), -box2(m, vec2(.020, .020), .003)); return mix(c, mix(g2, g0, .82), smoothstep(e, -e, d) * .55); }
vec3 scene(vec2 u){ vec2 p = (u - .5) * vec2(res.x / res.y, 1.); if (deco > .5) { float cr = cos(roll), sr = sin(roll); p = mat2(cr, sr, -sr, cr) * p; } if (calm > .5) { vec3 q = mix(g0, g1, smoothstep(.95, .05, length(p * vec2(1.25, .92) - vec2(0., .06)))); float fl = smoothstep(-.330, -.400, p.y); q = mix(q, mix(g0, g1, .62) * .93, fl); q = mix(q, g2, .10 * smoothstep(.42, .0, length((p - vec2(0., -.36)) * vec2(1., 3.4)))); return q; } vec3 c = mix(g0, g1, smoothstep(-.6, .7, p.y + p.x * .25)); float d = p.x * .94 + p.y * .34, e = max(.002, 1.6 / res.y); { float on = smoothstep(-e, e, d - .161) * (1. - smoothstep(-e, e, d - .341)); vec3 st = g2; if (deco > .5) st = film(g2, vec2(d - .161, -p.x * .34 + p.y * .94), e); c = mix(c, st, on); } c = mix(c, g2 * .82, smoothstep(-e, e, d - .356) * (1. - smoothstep(-e, e, d - .366)));
  vec2 h = mat2(.94, .34, -.34, .94) * p * 46.; vec2 f = fract(h) - .5; float r = .42 * smoothstep(.45, -.55, p.y); c *= 1. - .16 * smoothstep(max(.05, 70. / res.y), 0., length(f) - r); float sc = .5 + .5 * sin(u.y * res.y * 1.2); return c * (1. - .025 * sc); }
// Edge smoothing for the levels with little or no multisampling: finds the edge direction from brightness and coverage, then blends along it.
float key(vec4 c){ return dot(toS(min(c.rgb, 1.2)), vec3(.35, .5, .15)) + c.a * .5; }
vec4 tap(vec2 u){ vec4 c = texture2D(t, u); return vec4(min(c.rgb, 4.), c.a); }
vec4 smoothed(vec2 u, vec4 m){ vec2 p = 1. / res; float a = key(tap(u + vec2(-1., -1.) * p)), b = key(tap(u + vec2(1., -1.) * p)), c = key(tap(u + vec2(-1., 1.) * p)), d = key(tap(u + p)), e = key(m), lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d))); if (hi - lo < max(.045, hi * .10)) return m;
  vec2 v = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float q = max((a + b + c + d) * .03, 1. / 128.); v = clamp(v / (min(abs(v.x), abs(v.y)) + q), -8., 8.) * p; vec4 A = .5 * (tap(u + v * (1. / 3. - .5)) + tap(u + v * (2. / 3. - .5))), B = A * .5 + .25 * (tap(u - v * .5) + tap(u + v * .5)); float l = key(B); return l < lo || l > hi ? A : B; }
void main(){ vec2 k = (vUv - .5), ca = k * dot(k, k) * .0030 * amt; vec4 a = texture2D(t, vUv); if (fx > .5) a = smoothed(vUv, a); if (a.a > .98) { vec2 p1 = 1. / res; vec4 n1 = tap(vUv + vec2(p1.x, 0.)), n2 = tap(vUv - vec2(p1.x, 0.)), n3 = tap(vUv + vec2(0., p1.y)), n4 = tap(vUv - vec2(0., p1.y)); if (min(min(n1.a, n2.a), min(n3.a, n4.a)) > .98) { vec3 av = (n1.rgb + n2.rgb + n3.rgb + n4.rgb) * .25; a.rgb = max(a.rgb + clamp((a.rgb - av) * shp, -.10, .10), 0.); } } float al = clamp(a.a, 0., 1.); vec3 c = a.rgb / max(al, 1e-3); if (fx < .5 && al > .98) { vec4 a1 = texture2D(t, vUv + ca), a2 = texture2D(t, vUv - ca); if (min(a1.a, a2.a) > .98) { c.r = a1.r; c.b = a2.b; } } vec3 s = min(toS(min(c, 1.6)), 1.), gl = (few > .5 ? texture2D(b1, vUv).rgb * 1.15 : texture2D(b1, vUv).rgb * .55 + texture2D(b2, vUv).rgb * .60) * amt, go = toS(gl) * min(gl * 1.1 + .30 * smoothstep(.004, .05, max(gl.r, max(gl.g, gl.b))), vec3(1.));
  if (clear > .5) { float l = dot(s, vec3(.3, .55, .15)); s = mix(vec3(l), s, 1.10); s = clamp(mix(s, s * s * (3. - 2. * s), .22), 0., 1.); vec3 o = s * al + go; gl_FragColor = vec4(min(o, 1.), clamp(max(al, max(go.r, max(go.g, go.b))), 0., 1.)); return; }
  vec3 o = (al < 1. ? mix(scene(vUv), s, al) : s) + go; float l = dot(o, vec3(.3, .55, .15)); o = mix(vec3(l), o, 1.10); o = clamp(o, 0., 1.); o = mix(o, o * o * (3. - 2. * o), .16); o *= 1. - .35 * dot(k, k); gl_FragColor = vec4(o, 1.); }`,
			{
				t: { value: null },
				b1: { value: null },
				b2: { value: null },
				res: { value: new V2() },
				time: { value: 0 },
				amt: { value: 1 },
				clear: { value: 0 },
				fx: { value: 0 },
				shp: { value: 0 },
				calm: { value: 0 },
				roll: { value: 0 },
				deco: { value: 0 },
				few: { value: 0 },
				g0: { value: new V3(0.1, 0.1, 0.13) },
				g1: { value: new V3(0.18, 0.18, 0.23) },
				g2: { value: new V3(1, 0.83, 0.12) },
			},
		);
		this.mixm.blending = THREE.NoBlending;
	}
	// The page's own shadow floor also gets a soft, close shadow under each foot
	feet(m) {
		if (m.userData.feet) return;
		m.userData.feet = 1;
		m.onBeforeCompile = s => {
			s.uniforms.uFeet = G.uFeet;
			s.vertexShader = s.vertexShader
				.replace('void main() {', 'varying vec3 vFloor;\nvoid main() {')
				.replace(
					'#include <fog_vertex>',
					'#include <fog_vertex>\n vFloor = (modelMatrix * vec4(position, 1.)).xyz;',
				);
			s.fragmentShader = s.fragmentShader
				.replace('void main() {', 'uniform vec4 uFeet[2]; varying vec3 vFloor;\nvoid main() {')
				.replace(
					'#include <tonemapping_fragment>',
					'float ft = 0.; for (int i = 0; i < 2; i++) { vec2 q = (vFloor.xz - uFeet[i].xy) / max(uFeet[i].z, .001); ft = max(ft, smoothstep(1., .18, length(q)) * uFeet[i].w); } gl_FragColor.a = max(gl_FragColor.a, ft * .82);\n#include <tonemapping_fragment>',
				);
		};
		m.customProgramCacheKey = () => 'floorfeet';
		m.needsUpdate = true;
	}
	// Light, shade and rim taken from the backdrop
	light(on) {
		if (!on || !this.bg) {
			G.uLitC.value.set(1, 1, 1);
			G.uShC.value.set(1, 1, 1);
			G.uRimC.value.set('#dfe8ff');
			return;
		}
		const hue = (h, k) => {
			const q = C(h);
			const l = Math.max(0.004, q.r * 0.3 + q.g * 0.55 + q.b * 0.15);
			const v = [q.r / l, q.g / l, q.b / l].map(x => 1 + (Math.min(2.4, x) - 1) * k);
			const m = v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15;
			return v.map(x => x / m);
		};
		const [a, b, c] = this.bg;
		G.uLitC.value.set(...hue(c, 0.045));
		G.uShC.value.set(...hue(b, 0.16));
		G.uRimC.value.set('#dfe8ff').lerp(C(c), 0.5);
		(this.floor ||= new THREE.Color()).copy(C(a)).lerp(C(b), 0.35).multiplyScalar(0.3);
	}
	back(a, b, c, calm = 0) {
		this.bg = [a, b, c];
		const u = this.mixm.uniforms;
		u.calm.value = calm ? 1 : 0;
		[a, b, c].forEach((h, i) => {
			const k = C(h).convertLinearToSRGB();
			u['g' + i].value.set(k.r, k.g, k.b);
		});
	}

	quality(n) {
		if (n === this.level) return;
		this.level = n;
		this.w = 0;
	}
	size(w, h) {
		if (this.w === w && this.h === h) return;
		this.w = w;
		this.h = h;
		for (const t of ['info', 'occ', 'col', 'a1', 'a2', 'c1', 'c2']) this[t]?.dispose();
		const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
		this.info = new THREE.WebGLRenderTarget(w, h, {
			minFilter: THREE.NearestFilter,
			magFilter: THREE.NearestFilter,
			depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
		});
		this.occ = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), o);
		this.col = new THREE.WebGLRenderTarget(w, h, { ...o, samples: [0, 2, 4][this.level] });
		const a = Math.max(2, w >> 2);
		const b = Math.max(2, h >> 2);
		this.a1 = new THREE.WebGLRenderTarget(a, b, o);
		this.a2 = new THREE.WebGLRenderTarget(a, b, o);
		this.c1 = new THREE.WebGLRenderTarget(a >> 1, b >> 1, o);
		this.c2 = new THREE.WebGLRenderTarget(a >> 1, b >> 1, o);
	}
	pass(m, to) {
		this.q.material = m;
		this.R.setRenderTarget(to);
		this.R.render(this.qs, this.qc);
	}
	// o.size and o.out: draw a picture of that size into a target instead of the screen
	render(scene, cam, o = {}) {
		const R = this.R;
		if (o.size) this.v.set(...o.size);
		else R.getDrawingBufferSize(this.v);
		const w = this.v.x | 0;
		const h = this.v.y | 0;
		this.size(w, h);
		G.uRes.value.set(w, h);
		G.uNF.value.set(cam.near, cam.far);
		G.uHQ.value = this.level > 0 ? 1 : 0;
		G.uProj.value = 1 / Math.tan((cam.fov * Math.PI) / 360);
		const au = R.autoClear;
		R.autoClear = true;
		R.setClearColor(0, 0);
		G.tInfo.value = G.tDep.value = G.tOcc.value = null;
		G.uPass.value = 1;
		const off = [];
		this.light(!o.clear);
		scene.traverse(q => {
			if (q.material?.isShadowMaterial) {
				this.feet(q.material);
				if (this.floor && !o.clear) q.material.color.copy(this.floor);
			}
			if (q.isMesh && q.visible && !q.material.userData?.u) {
				q.visible = false;
				off.push(q);
			}
		});
		R.setRenderTarget(this.info);
		R.render(scene, cam);
		for (const q of off) q.visible = true;
		G.uPass.value = 0;
		{
			const O = this.occm.uniforms;
			O.tI.value = this.info.texture;
			O.tD.value = this.info.depthTexture;
			O.p.value.set(Math.max(1, h / 1100) / w, Math.max(1, h / 1100) / h);
			O.nf.value.set(cam.near, cam.far);
			O.few.value = this.level > 0 ? 0 : 1;
			this.pass(this.occm, this.occ);
		}
		G.tOcc.value = this.occ.texture;
		G.tInfo.value = this.info.texture;
		G.tDep.value = this.info.depthTexture;
		R.shadowMap.autoUpdate = false;
		R.setRenderTarget(this.col);
		R.render(scene, cam);
		R.shadowMap.autoUpdate = true;
		const bloom = true;
		const wide = this.level > 0;
		this.mixm.uniforms.amt.value = wide ? 1 : 0.8;
		const B = this.bright.uniforms;
		const U = this.blur.uniforms;
		if (bloom) {
			B.t.value = this.col.texture;
			B.p.value.set(1 / w, 1 / h);
			this.pass(this.bright, this.a1);
			const go = (s, t, x, y) => {
				U.t.value = s.texture;
				U.d.value.set(x / t.width, y / t.height);
				this.pass(this.blur, t);
			};
			go(this.a1, this.a2, 1, 0);
			go(this.a2, this.a1, 0, 1);
			if (wide) {
				go(this.a1, this.c1, 1.6, 0);
				go(this.c1, this.c2, 0, 1.6);
				go(this.c2, this.c1, 2.4, 0);
				go(this.c1, this.c2, 0, 2.4);
			}
		}
		const X = this.mixm.uniforms;
		X.t.value = this.col.texture;
		X.b1.value = this.a1.texture;
		X.few.value = wide ? 0 : 1;
		X.b2.value = wide ? this.c2.texture : this.a1.texture;
		X.shp.value =
			(globalThis.devicePixelRatio || 1) / (o.size ? 1 : R.getPixelRatio()) > 1.15
				? 0.42
				: this.level < 2
					? 0.3
					: 0.12;
		X.res.value.set(w, h);
		X.time.value = G.uTime.value;
		X.roll.value = this.roll || 0;
		X.deco.value = this.deco && !o.clear ? 1 : 0;
		X.clear.value = o.clear ? 1 : 0;
		X.fx.value = this.level < 2 ? 1 : 0;
		this.pass(this.mixm, o.out || null);
		R.autoClear = au;
	}
	free() {
		for (const t of ['info', 'occ', 'col', 'a1', 'a2', 'c1', 'c2']) this[t]?.dispose();
		this.w = 0;
	}
}
