// Living materials: a colour can be made of nebula, metal, water, fire, flowing magic or pearl
import * as THREE from 'three';
const C = h => new THREE.Color(h);

export const MAGIC = {
	nebula: {
		n: 'Nebula',
		cn: ['Space', 'Cloud 1', 'Cloud 2'],
		c: ['#0a0820', '#8a34d8', '#2f6cf0'],
		sets: {
			violet: ['#0a0820', '#8a34d8', '#2f6cf0'],
			rose: ['#140818', '#e83f8c', '#6a48e8'],
			teal: ['#04121c', '#18a89c', '#3a5cd8'],
			ember: ['#160810', '#e8542c', '#a02c9c'],
			mint: ['#06141a', '#3cd890', '#2a8ae0'],
			gold: ['#120c18', '#e0a030', '#b83a78'],
		},
	},
	metal: {
		n: 'Polished metal',
		cn: ['Shadow', 'Metal', 'Shine'],
		c: ['#3c465e', '#a9b5ca', '#ffffff'],
		sets: {
			chrome: ['#3c465e', '#a9b5ca', '#ffffff'],
			gold: ['#8a4a14', '#f0b030', '#fff6c0'],
			rose: ['#8a3c44', '#eba39a', '#fff0ea'],
			copper: ['#5a2418', '#d8743c', '#ffe0c0'],
			black: ['#08090e', '#30364a', '#b8c6e8'],
			blue: ['#142a5c', '#4a8ae0', '#e6f6ff'],
		},
	},
	water: {
		n: 'Water',
		cn: ['Deep', 'Water', 'Light'],
		c: ['#06345e', '#2a9ed8', '#dff8ff'],
		sets: {
			sea: ['#06345e', '#2a9ed8', '#dff8ff'],
			lagoon: ['#04423e', '#2cc4a8', '#e8fff2'],
			dusk: ['#20164e', '#7462dc', '#ffe4f6'],
			deep: ['#04122e', '#1f56b0', '#bfe2ff'],
			rose: ['#4a1236', '#e0609c', '#fff0f4'],
			amber: ['#4a1e06', '#e08a2a', '#fff4d0'],
		},
	},
	fire: {
		n: 'Fire',
		cn: ['Tips', 'Flame', 'Core'],
		c: ['#b01808', '#ff7414', '#fff0b0'],
		sets: {
			flame: ['#b01808', '#ff7414', '#fff0b0'],
			blue: ['#1420a0', '#2f8cff', '#e6fbff'],
			green: ['#0a5a2c', '#3fdc6a', '#f4ffc8'],
			violet: ['#48109a', '#a84aff', '#ffe6ff'],
			white: ['#5a6484', '#c4d0ea', '#ffffff'],
			rose: ['#90104c', '#ff4a94', '#ffe8f0'],
		},
	},
	lava: {
		n: 'Lava',
		cn: ['Crust', 'Glow', 'Core'],
		c: ['#8a1408', '#ff6a14', '#ffe88a'],
		sets: {
			lava: ['#8a1408', '#ff6a14', '#ffe88a'],
			blue: ['#141c8a', '#2f8cff', '#dcfbff'],
			acid: ['#1c4a0c', '#8ae02a', '#f6ffb0'],
			violet: ['#3a0c6a', '#b044f0', '#ffe0ff'],
			rose: ['#6a0c34', '#f04a80', '#ffe0d8'],
			gold: ['#5a3008', '#f0a820', '#fff8c8'],
		},
	},
	flow: {
		n: 'Flowing magic',
		cn: ['Ground', 'Bands', 'Sparks'],
		c: ['#241a4a', '#5af0e0', '#ffffff'],
		sets: {
			aqua: ['#241a4a', '#5af0e0', '#ffffff'],
			gold: ['#4a1c2a', '#ffc24a', '#fffbe0'],
			rose: ['#3a1440', '#ff7ac8', '#fff0fa'],
			leaf: ['#0e2c28', '#8af060', '#fbffe0'],
			sky: ['#142a5a', '#6ab8ff', '#ffffff'],
			ember: ['#2a1018', '#ff6a3a', '#fff0c0'],
		},
	},
	pearl: {
		n: 'Pearl foil',
		cn: ['Pearl', 'Sheen 1', 'Sheen 2'],
		c: ['#f4eef6', '#8fe6e0', '#ffa6d8'],
		sets: {
			pearl: ['#f4eef6', '#8fe6e0', '#ffa6d8'],
			dawn: ['#fff2e2', '#ffc07a', '#b69cff'],
			night: ['#2c2a4a', '#5ad0ff', '#d06aff'],
			mint: ['#eefaf2', '#8ae8b0', '#9ac0ff'],
			peach: ['#fff0ea', '#ff9c8a', '#ffd87a'],
			steel: ['#8a94aa', '#cfe6ff', '#e0c8ff'],
		},
	},
	ice: {
		n: 'Ice',
		cn: ['Deep', 'Ice', 'Glint'],
		c: ['#2a6ab0', '#a4dcf6', '#ffffff'],
		sets: {
			glacier: ['#2a6ab0', '#a4dcf6', '#ffffff'],
			mint: ['#1a7a78', '#9cf0dc', '#ffffff'],
			rose: ['#a8487c', '#f8c0dc', '#ffffff'],
			violet: ['#4a3aa8', '#c0b4fa', '#ffffff'],
			amber: ['#a85a14', '#fad48a', '#fffbe8'],
			night: ['#0c1838', '#4a72b8', '#e0f0ff'],
		},
	},
	lightning: {
		n: 'Lightning',
		cn: ['Storm', 'Glow', 'Bolt'],
		c: ['#141a3c', '#4a8aff', '#f4fbff'],
		sets: {
			storm: ['#141a3c', '#4a8aff', '#f4fbff'],
			violet: ['#1e1040', '#a050ff', '#fdf0ff'],
			gold: ['#2a1c10', '#ffb02a', '#fffbe0'],
			green: ['#0c241c', '#3af08a', '#f4fff0'],
			red: ['#2a0c14', '#ff4a4a', '#fff0e8'],
			rose: ['#2a1030', '#ff60c0', '#fff0fa'],
		},
	},
};
export const KNOBS = { size: 'Size', speed: 'Speed', power: 'Strength' };
// One block of noise for all effects, 48 points a side, repeating
let block;
const noise = () => {
	if (block) return block;
	const n = 48;
	const D = new Uint8Array(n ** 3 * 4);
	const H = (x, y, z, s) => {
		const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453;
		return v - Math.floor(v);
	};
	const sm = t => t * t * t * (t * (t * 6 - 15) + 10);
	const L = (a, b, t) => a + (b - a) * t;
	const soft = q => {
		const g = Array.from({ length: q ** 3 }, (_, i) => i);
		const at = s => {
			const v = g.map(i => H(i % q, ((i / q) | 0) % q, (i / q / q) | 0, s));
			return (x, y, z) => {
				const X = Math.floor(x);
				const Y = Math.floor(y);
				const Z = Math.floor(z);
				const a = sm(x - X);
				const b = sm(y - Y);
				const c = sm(z - Z);
				const V = (i, j, k) => v[((X + i) % q) + ((Y + j) % q) * q + ((Z + k) % q) * q * q];
				return L(
					L(L(V(0, 0, 0), V(1, 0, 0), a), L(V(0, 1, 0), V(1, 1, 0), a), b),
					L(L(V(0, 0, 1), V(1, 0, 1), a), L(V(0, 1, 1), V(1, 1, 1), a), b),
					c,
				);
			};
		};
		return at;
	};
	const A = soft(6);
	const B = soft(12);
	const a1 = A(1);
	const a2 = B(2);
	const g1 = A(5);
	const g2 = B(6);
	const d1 = A(8);
	const d2 = B(9);
	const q = 6;
	const P = Array.from({ length: q ** 3 }, (_, i) => [H(i, 1, 2, 3), H(i, 4, 5, 6), H(i, 7, 8, 9)]);
	for (let z = 0, o = 0; z < n; z++)
		for (let y = 0; y < n; y++)
			for (let x = 0; x < n; x++, o += 4) {
				const u = (x / n) * q;
				const v = (y / n) * q;
				const w = (z / n) * q;
				let f1 = 9;
				let f2 = 9;
				const X = Math.floor(u);
				const Y = Math.floor(v);
				const Z = Math.floor(w);
				for (let i = -1; i < 2; i++)
					for (let j = -1; j < 2; j++)
						for (let k = -1; k < 2; k++) {
							const p = P[((X + i + q) % q) + ((Y + j + q) % q) * q + ((Z + k + q) % q) * q * q];
							const d = Math.hypot(X + i + p[0] - u, Y + j + p[1] - v, Z + k + p[2] - w);
							if (d < f1) {
								f2 = f1;
								f1 = d;
							} else if (d < f2) f2 = d;
						}
				D[o] = 255 * (a1(u, v, w) * 0.68 + a2(u * 2, v * 2, w * 2) * 0.32);
				D[o + 1] = 255 * (g1(u, v, w) * 0.68 + g2(u * 2, v * 2, w * 2) * 0.32);
				D[o + 2] = 255 * Math.min(1, (f2 - f1) * 1.6);
				D[o + 3] = 255 * (d1(u, v, w) * 0.68 + d2(u * 2, v * 2, w * 2) * 0.32);
			}
	block = new THREE.Data3DTexture(D, n, n, n);
	block.format = THREE.RGBAFormat;
	block.minFilter = block.magFilter = THREE.LinearFilter;
	block.wrapS = block.wrapT = block.wrapR = THREE.RepeatWrapping;
	block.unpackAlignment = 1;
	block.needsUpdate = true;
	return block;
};

const HELP = `uniform highp sampler3D tMg; uniform vec3 uMC[9]; uniform vec4 uMP[3], uMJ; varying vec3 vRV, vUp;
vec4 mgNo(vec3 p){ return textureLod(tMg, p, 0.); }
float mgSt(float a, float x){ float w = max(fwidth(x), .004); return smoothstep(a - w, a + w, x); }
float mgHa(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
// stars hang at their own depth and are measured against the line of sight, so they slide behind the surface like something far away. x: disc, y: four-pointed sparkle
vec2 mgStar(vec3 p, vec3 rv, float f, float few, float T, float r0){ vec3 q = p * f, i = floor(q); float h = mgHa(i); if (h < few) return vec2(0.); vec3 s = i + .5 + (vec3(mgHa(i + 3.1), mgHa(i + 7.7), mgHa(i + 13.3)) - .5) * .44, d = s - q; float far = length(d); d -= rv * dot(d, rv); vec3 e = normalize(cross(rv, vec3(.01, 1., .02))), e2 = cross(e, rv); vec2 k = abs(vec2(dot(d, e), dot(d, e2))); float r = r0 * mix(.72, 1.25, mgHa(i + 21.)), tw = .72 + .28 * sin(T * 2.2 + h * 90.), on = smoothstep(.62, .40, far); float l = length(k); return vec2(smoothstep(r, r * .55, l) * tw, step(.86, h) * smoothstep(.050, .0, k.x * k.y * 22. + l * .11) * tw) * on; }
// where a place lies along the body: x runs down the trunk and out along the arms, y is the turn around it (0 to 1)
vec2 mgAl(vec3 R){ float ax = abs(R.x); bool ar = ax > uMJ.x && R.y > uMJ.y - .16; if (ar) return vec2(ax - uMJ.x + .10, atan(R.z - uMJ.z, R.y - uMJ.y) / 6.28319); bool lg = R.y < uMJ.y * .60; return vec2(uMJ.y - R.y, (lg ? atan(ax - uMJ.w, R.z) : atan(R.x, R.z)) / 6.28319); }
// for things that rise or run: x is the turn around the piece, y the way along it, z how far it is round, w fades where arm and trunk meet. Answers how much "along" points up
float mgRun(vec3 R, bool hd, out vec4 o){ float ax = abs(R.x); vec3 up = normalize(vUp); if (hd || R.y > uEye.y - .125) { vec3 q = R - vec3(0., 0., uEye.z - .075); o = vec4(atan(q.x, q.z) / 6.28319, R.y, .62, 1.); return up.y; } if (ax > uMJ.x && R.y > uMJ.y - .16) { o = vec4(atan(R.z - uMJ.z, R.y - uMJ.y) / 6.28319, ax - uMJ.x, .30, smoothstep(0., .035, ax - uMJ.x)); return up.x * sign(R.x); } o = vec4(atan(R.x, R.z) / 6.28319, R.y, .86, 1.); return up.y; }
// one row of flames: 0 outside, 1 in the middle of the core
float mgTg(float x, float y, float N, float L, float T, float sd){ float u = x * N, i = floor(u), fu = u - i, b = 0.; for (int j = -1; j < 2; j++) { float id = mod(i + float(j), N), h = n1(id * 1.7 + sd), Y = y / L - T * (.80 + .55 * h) + h * 5., n = floor(Y), k = Y - n, h2 = n1(id * 3.1 + mod(n, 61.) * 7.3 + sd), sw = sin(k * 4.6 - T * 5.5 + h * 6.3) * .34 * k * k + sin(k * 9. - T * 8. + h2 * 6.3) * .08 * k, w = (.36 + .26 * h2) * sqrt(smoothstep(-.02, .30, k)) * pow(1. - k, 1.15); float d = 1. - abs(float(j) + .5 + (h2 - .5) * .45 - fu + sw) / max(w, .001); b = max(b, d * (1.04 - k * .74)); } return b; }
// bubbles, x: the ring, y: its glint. C is how far it is round, so that they stay round
vec2 mgBub(float x, float y, float N, float L, float C, float T, float sd){ float u = x * N, i = mod(floor(u), N), h = n1(i * 2.3 + sd), Y = y / L - T * (.7 + .6 * h) + h * 9., n = floor(Y), h2 = n1(i * 5.1 + mod(n, 53.) * 3.7 + sd), r = mix(.0026, .0070, h2 * h2); vec2 d = vec2((fract(u) - .5 - (h2 - .5) * .4 - sin(Y * 3.) * .06) * C / N, (Y - n - .5) * L); float l = length(d), on = step(.52, n1(i * 7.7 + mod(n, 47.) + sd)); return vec2(smoothstep(r, r * .90, l) * smoothstep(r * .62, r * .78, l), smoothstep(r * .30, r * .20, length(d - vec2(-.34, .34) * r))) * on; }
// trickles, x: the thin run, y: the bright drop at its lower end
vec2 mgTri(float x, float y, float N, float L, float C, float T, float sd){ float u = x * N, i = mod(floor(u), N), h = n1(i * 2.9 + sd), Y = y / L + T * (.45 + .5 * h) + h * 7., n = floor(Y), k = Y - n, h2 = n1(i * 4.3 + mod(n, 59.) * 5.9 + sd), on = step(.50, h2); float cx = .5 + (h - .5) * .4 + sin(y * 34. + h * 6.) * .05 + sin(y * 13. + h * 9.) * .07, dx = abs(fract(u) - cx) * C / N; float body = smoothstep(.0021, .0012, dx) * smoothstep(.10, .13, k) * smoothstep(.80, .30, k), hd = smoothstep(.0040, .0030, length(vec2(dx, (k - .12) * L * .55))); return vec2(max(body, hd * .8), smoothstep(.0020, .0013, length(vec2(dx, (k - .118) * L * .6)))) * on; }
float mgTu(float t){ return min(fwidth(t), fwidth(fract(t + .5))); }
`;
export const FX = {
	// Two banks of cloud at different depths under the surface, in clear steps, and three depths of stars
	nebula: `float f = 1.30 / z; vec3 a = R - rv * .026, b = R - rv * .115; vec4 w = mgNo(b * f * .8 + sin(T * vec3(.050, .041, .033)) * .05 + .1), v = mgNo(a * f * 1.7 + (w.gba - .5) * .75 + sin(T * vec3(.037, .046, .055)) * .04); float far = mgNo(b * f * 1.1 + (w.rgb - .5) * .5 + .6).g, rid = 1. - abs(v.r - .5) * 7., d = v.g * .58 + far * .42 + (mgNo(a * f * 5.2 + (v.rga - .5) * .8).a - .5) * .10 - .030; float hu = smoothstep(.43, .57, mgNo((R - rv * .070) * f * .62 + .27).a + (v.r - .5) * .22); vec3 A = mix(c1, c2, hu), Lt = mix(A, vec3(1.), .30) + vec3(.10, .015, .08) * (1. - hu);
    col = c0 * mix(.55, 1.25, smoothstep(.40, .62, far)); col = mix(col, mix(c0, A, .20), smoothstep(.455, .490, d)); col = mix(col, mix(c0, A, .52), smoothstep(.510, .532, d)); col = mix(col, A * .96, smoothstep(.556, .574, d)); float wi = smoothstep(.10, .75, rid) * smoothstep(.485, .57, d); col = mix(col, mix(A, Lt, .55), wi * .55); col = mix(col, Lt, smoothstep(.612, .632, d) * .92); g += A * smoothstep(.55, .66, d) * .22 + Lt * smoothstep(.625, .70, d) * .20;
    vec2 s1 = mgStar(R - rv * .020, rv, 15. / z, .74, T, .075), s2 = mgStar(R - rv * .055 + 1.7, rv, 25. / z, .52, T, .072), s3 = mgStar(R - rv * .120 + 4.3, rv, 44. / z, .30, T, .070); float dk = smoothstep(.62, .50, d); vec3 S = vec3(1.) * (s1.x + s1.y * 1.2) + mix(vec3(1.), A, .25) * s2.x * mix(.35, .95, dk) + mix(vec3(1.), A, .45) * s3.x * mix(.05, .62, dk); col += S; g += vec3(1.) * (s1.x + s1.y) * .75 + S * .10;
    col = mix(col, col * .60, (1. - lit) * .60); col += A * mgSt(.82, 1. - NV) * .30 * mix(.4, 1., lit);`,
	// A room drawn in five flat tones and mirrored: floor, wall, dark horizon, bright window, ceiling
	metal: `vec3 vv = normalize((viewMatrix * vec4(V, 0.)).xyz), nn = nV; float bs = smoothstep(1.05, 1.8, z); nn = normalize(nn + (mgNo(vec3(R.x * 2.5, R.y * 26., R.z * 2.5)).rga - .5) * .55 * bs); vec3 r = reflect(-vv, nn); float e = r.y * .80 - r.x * .30, w = .020 + .05 * bs;
    col = mix(c0 * .40, c0 * .80, smoothstep(-.66 - w, -.66 + w, e)); col = mix(col, mix(c0, c1, .45), smoothstep(-.42 - w, -.42 + w, e)); col = mix(col, c1 * .86, smoothstep(-.20 - w, -.20 + w, e)); col = mix(col, c0 * .22, smoothstep(.030 - w, .030 + w, e) * smoothstep(.170 + w, .170 - w, e)); col = mix(col, c2, smoothstep(.170 - w, .170 + w, e)); col = mix(col, c1, smoothstep(.335 - w, .335 + w, e)); col = mix(col, mix(c0, c1, .72), smoothstep(.58 - w, .58 + w, e)); col = mix(col, mix(c0, c1, .40), smoothstep(.82 - w, .82 + w, e));
    float sp = smoothstep(.180, .200, e) * smoothstep(.325, .305, e); g += c2 * sp * .20 * lit * (1. - bs); col = mix(col, col * mix(vec3(.46), c0 + .22, .35), (1. - lit) * .80); col = mix(col, mix(c1, c2, .6), mgSt(.80, 1. - NV) * .55 * mix(.35, 1., lit)); float sw = fract((R.x * .35 + R.y + R.z * .2) * .55 - T * .16); sw = smoothstep(.955, .962, sw) * smoothstep(.992, .985, sw) + smoothstep(.930, .934, sw) * smoothstep(.945, .941, sw); col = mix(col, c2, sw * .55); g += c2 * sw * .28;`,

	water: `vec3 wb = mgNo(R * 2.4 / z + vec3(.0, sin(T * .30) * .05, .0)).rga - .5; vec3 Nw = normalize(N + wb * .42); float nv = saturate(dot(Nw, V)), fr = 1. - nv, thr = smoothstep(.15, .95, dot(Nw, -uSun) * .5 + .5); vec3 p = (R - rv * .060) * 2.5 / z, q = (mgNo(p * .55 + sin(T * vec3(.21, .17, .19)) * .05).rga - .5) * .22; float e1 = mgNo(p + q + sin(T * vec3(.13, .11, .09)) * .10).b, e2 = mgNo(p * .83 + q.zxy + .37 - sin(T * vec3(.10, .12, .14)) * .10).b, net = smoothstep(.150, .030, e1) * .62 + smoothstep(.150, .030, e2) * .50; net *= mix(.45, 1., smoothstep(.42, .58, mgNo(p * .30 + 5.3).a)) * smoothstep(.95, .55, fr);
    col = mix(c0 * .85, mix(c0, c1, .22), smoothstep(.04, .30, fr)); col = mix(col, mix(c0, c1, .55), smoothstep(.32, .38, fr)); col = mix(col, mix(c0, c1, .92), smoothstep(.52, .58, fr)); col += c1 * thr * .20; col = mix(col, c1, smoothstep(.18, .40, net) * .62); col = mix(col, mix(c1, c2, .50), smoothstep(.52, .78, net) * .85); g += c1 * smoothstep(.5, 1., net) * .30;
    vec4 rn; float ud = mgRun(R - rv * .030, HAIR, rn), dn = ud < 0. ? -1. : 1., y = rn.y * dn; vec2 bu = mgBub(rn.x, y, floor(rn.z / .050), .115, rn.z, T * .55, 5.3) + mgBub(rn.x + .37, y + .05, floor(rn.z / .034), .080, rn.z, T * .40, 11.9) * .8; col = mix(col, mix(c1, c2, .35), clamp(bu.x, 0., 1.) * .80); col = mix(col, c2, clamp(bu.y, 0., 1.)); ud = mgRun(R, HAIR, rn); dn = ud < 0. ? -1. : 1.; vec2 tr = mgTri(rn.x, rn.y * dn, floor(rn.z / .042), .34, rn.z, T * .50, 23.1); col = mix(col, mix(c1, c2, .30), tr.x * .70 * rn.w); col = mix(col, c2, tr.y * .85 * rn.w);
    float ln = smoothstep(.70, .74, fr) * smoothstep(.98, .90, fr); col = mix(col, mix(c1, c2, .55), ln * mix(.55, 1., lit)); col = mix(col, c2, mgSt(.88, fr) * .80); vec3 Hh = normalize(uSun + V); float sp = mgSt(.9975, dot(normalize(N + wb * .9), Hh)); col = mix(col, c2, sp * .80); g += c2 * ln * .05; col = mix(col, col * mix(vec3(.66, .74, .90), c0 + .3, .35), (1. - lit) * .40);`,

	lava: `float f = 5.4 / z, k0 = .27, axx = abs(R.x), u0 = max(axx - uMJ.x, 0.), t0 = min(u0 / .06, 1.), dy = R.y - uMJ.y, th = tanh(dy / .07); vec3 q = vec3(sign(R.x) * (axx - (1. - k0) * (.03 * t0 * t0 + max(u0 - .06, 0.))), k0 * dy + (1. - k0) * .07 * th, R.z), sc = vec3(mix(1., k0, t0), k0 + (1. - k0) * (1. - th * th), 1.), up = normalize(vUp) * sc; vec3 wv = (mgNo(q * f * .42 + vec3(0., sin(T * .9) * .03, .2)).rga - .5) * .10; float ph1 = fract(T * .95 + mgNo(q * 1.2).a * .6), ph2 = fract(ph1 + .5), bl = abs(ph1 - .5) * 2., a = 0., b = 0.; for (int i = 0; i < 4; i++) { float fi = float(i); vec3 o = up * fi * .030 * z; a = max(a, mgNo((q - o) * f + wv - up * (ph1 - .5) * .95).r - fi * .030); b = max(b, mgNo((q - o) * f + wv - up * (ph2 - .5) * .95 + .41).r - fi * .030); } float n = mix(a, b, bl), ht = n - .064 + (mgNo(q * 1.5 / z + .7).g - .5) * .16 + (NV - .70) * .09;
    col = mix(c0 * .14, c0 * .78, smoothstep(.440, .465, ht)); col = mix(col, mix(c0, c1, .60), smoothstep(.508, .518, ht)); col = mix(col, c1, smoothstep(.552, .562, ht)); col = mix(col, mix(c1, c2, .50), smoothstep(.606, .616, ht)); col = mix(col, mix(c1, c2, .94), smoothstep(.656, .666, ht)); g += c1 * smoothstep(.54, .66, ht) * .28 + c2 * smoothstep(.66, .74, ht) * .26; col *= mix(.74, 1., lit); float rim = mgSt(.76, 1. - NV); col = mix(col, c1, rim * .60); g += c1 * rim * .22;`,

	fire: `vec4 rn; float ud = mgRun(R, HAIR, rn), n0 = mgNo(R * 2.2 / z).r - .5, ht = 0.; { float y = ud > 0. ? rn.y : 1.9 - rn.y, Y = 1.5 * log(max(y, 0.) + .75) + n0 * .05, x = rn.x + n0 * .020, N1 = max(3., floor(rn.z / (.088 * z))), N2 = max(5., floor(rn.z / (.060 * z))); float a = mgTg(x, Y, N1, .180 * z, T * 1.05, 3.1), b = mgTg(x + .5 / N1 + .013, Y + .11, N2, .115 * z, T * 1.50, 17.7); ht = max(a, b * .66) - smoothstep(.16, .0, abs(ud)) * .9; } ht *= mix(.25, 1., rn.w); float em1 = mgNo(R * 2.7 / z + .2).a;
    col = mix(c0 * .09, c0 * .42, smoothstep(.42, .60, em1)); col = mix(col, c0 * 1.05, smoothstep(.0, .035, ht)); col = mix(col, mix(c0, c1, .55), smoothstep(.15, .185, ht)); col = mix(col, c1, smoothstep(.300, .335, ht)); col = mix(col, mix(c1, c2, .50), smoothstep(.540, .575, ht)); col = mix(col, mix(c1, c2, .96), smoothstep(.720, .755, ht)); g += c0 * smoothstep(.0, .2, ht) * .12 + c1 * smoothstep(.28, .60, ht) * .30 + c2 * smoothstep(.70, .90, ht) * .26; col *= mix(.80, 1., lit); float rim = mgSt(.80, 1. - NV) * smoothstep(.0, .1, ht + .05); col = mix(col, c1, rim * .55); g += c1 * rim * .18;`,

	flow: `vec2 s = mgAl(R); float wv = mgNo(R * 1.1 / z + sin(T * .05) * .1).r - .5, wt, x; if (HAIR) { vec3 q = R - vec3(0., uEye.y + .085, uEye.z - .075); float l = length(q); float tq = atan(q.x, q.z) / 6.28319; x = l * 3.4 / z + tq + wv * .30; wt = fwidth(l * 3.4 / z + wv * .30) + mgTu(tq); } else { x = s.x * 2.6 / z + s.y + wv * .42; wt = fwidth(s.x * 2.6 / z + wv * .42) + mgTu(s.y); } float p = x - T * .36, k = fract(p); wt = clamp(wt, .004, .2);
    float cut = smoothstep(1., 1. - wt * 2., k), t1 = smoothstep(.52 - wt, .52 + wt, k) * cut, t2 = smoothstep(.72 - wt, .72 + wt, k) * cut, core = smoothstep(.86 - wt, .86 + wt, k) * cut, ln = smoothstep(.305 - wt, .305 + wt, k) * smoothstep(.345 + wt, .345 - wt, k); col = mix(c0 * .60, c0, smoothstep(.40, .60, mgNo(R * 1.9 / z + .3).a)); col = mix(col, mix(c0, c1, .24), t1); col = mix(col, mix(c0, c1, .56), max(t2, ln)); col = mix(col, mix(c1, c2, .15), core); col = mix(col, mix(c1, c2, .80), smoothstep(.95 - wt, .95 + wt, k) * cut); g += c1 * (t2 * .12 + core * .50 + ln * .25) + c2 * smoothstep(.93, .99, k) * cut * .20;
    vec2 sp = mgStar(R - rv * .004, rv, 30. / z, .70, T * 1.6, .073); col += c2 * (sp.x + sp.y) * .8; g += c2 * (sp.x + sp.y) * .5; col = mix(col, col * .62, (1. - lit) * .70); col = mix(col, c1, mgSt(.82, 1. - NV) * .45);`,

	pearl: `float f = 17. / z; vec3 q = R + (mgNo(R * 1.2).rga - .5) * .05; vec3 id = floor(vec3(dot(q, vec3(.86, .50, .10)), dot(q, vec3(-.44, .83, .34)), dot(q, vec3(.18, -.40, .90))) * f); float h = mgHa(id), foil = smoothstep(1.02, 1.5, pw); float an = NV * 1.10 + dot(nV.xy, vec2(.55, .35)) + (mgNo(R * 1.1 / z).r - .5) * 1.3 + T * .05, t = fract(an * .85 + h * .55 * foil); float b1 = smoothstep(.06, .12, t) * smoothstep(.42, .36, t), b2 = smoothstep(.52, .58, t) * smoothstep(.90, .84, t), i1 = smoothstep(.16, .20, t) * smoothstep(.32, .28, t), i2 = smoothstep(.63, .67, t) * smoothstep(.79, .75, t), ln = smoothstep(.435, .450, t) * smoothstep(.485, .470, t);
    col = c0 * .88; col = mix(col, mix(c0, c1, .48), b1); col = mix(col, mix(c0, c1, .88) * .94, i1); col = mix(col, mix(c0, c2, .48), b2); col = mix(col, mix(c0, c2, .88) * .94, i2); col = mix(col, vec3(1.), ln * .85); float fl = step(.90, fract(h * 7. + an * .8)) * foil; col = mix(col, vec3(1.), fl * .9); g += (vec3(1.) * fl * .45 + mix(c1, c2, .5) * ln * .12); col = mix(col, col * mix(vec3(.60, .57, .80), mix(c1, c2, step(.5, t)), .28), (1. - lit) * .85); col = mix(col, mix(c1, c2, step(.5, fract(an * .6))), mgSt(.76, 1. - NV) * .55); vec3 Hh = normalize(uSun + V); float sp = mgSt(.975, dot(N, Hh)) * lit; col = mix(col, vec3(1.), sp); g += vec3(sp) * .15;`,
	ice: `float f = 13.5 / z; vec3 q = R + (mgNo(R * 1.1).rga - .5) * .060, id = floor(vec3(dot(q, vec3(.80, .55, .22)), dot(q, vec3(-.50, .78, .37)), dot(q, vec3(.16, -.36, .92))) * f), rd = vec3(mgHa(id), mgHa(id + 3.7), mgHa(id + 9.1)) - .5, Nf = normalize(N * .55 + rd * 1.9); float li = (dot(Nf, uSun) * .5 + .5) * .80 + (dot(N, uSun) * .5 + .5) * .20, fr = 1. - NV, dp = mgNo((R - rv * .060) * .9 / z).b; col = mix(c0 * .80, mix(c0, c1, .30), smoothstep(.29, .31, li)); col = mix(col, mix(c0, c1, .62), smoothstep(.45, .47, li)); col = mix(col, c1, smoothstep(.62, .64, li)); col = mix(col, mix(c1, c2, .50), smoothstep(.80, .82, li)); col = mix(col, mix(c1, c2, .35), smoothstep(.13, .05, dp) * .40); float gt = smoothstep(.925, .945, fract(mgHa(id + 5.3) + dot(nV.xy, vec2(.8, .6)) * .9 + NV * .7)); col = mix(col, c2, gt * .85); g += c2 * gt * .28; col = mix(col, mix(c1, c2, .75), smoothstep(.66, .72, fr) * .70); col = mix(col, c2, smoothstep(.86, .90, fr) * .85); col = mix(col, col * mix(vec3(.70, .78, .92), c0 + .35, .35), (1. - lit) * .55);`,
	lightning: `vec4 rn; mgRun(R, HAIR, rn); float cl = mgNo(R * 1.6 / z + vec3(0., 0., fract(T * .03))).r * .6 + mgNo(R * 3.0 / z + .4).g * .4, co = 0., ha = 0., fl = 0.; for (int i = 0; i < 2; i++) { float fi = float(i), n = max(2., floor(rn.z / ((.150 - .045 * fi) * z))), u = rn.x * n + fi * .37, id = mod(floor(u), n), tk = floor(T * (4.6 + fi * 1.7) + id * 1.7), on = step(.46, n1(tk * 1.31 + id * 7.7 + fi * 3.)), sd = tk * 3.17 + id * 11.3 + fi * 29., v = rn.y / (.050 * z), w = v * 3.3, of = (mix(n1(floor(v) + sd), n1(floor(v) + 1. + sd), fract(v)) - .5) * .78 + (mix(n1(floor(w) + sd + 5.), n1(floor(w) + 6. + sd), fract(w)) - .5) * .17, dx = abs(fract(u) - .5 - of) * rn.z / n, age = fract(T * (4.6 + fi * 1.7) + id * 1.7), k = on * mix(1., .35, age) * (fi > .5 ? step(.42, n1(floor(v * .5) + sd)) : 1.); co = max(co, smoothstep(.0036 - fi * .0010, .0018 - fi * .0006, dx) * k); ha = max(ha, smoothstep(.030, .0, dx) * k); fl = max(fl, on * (1. - age)); } col = mix(c0 * .45, c0, smoothstep(.42, .50, cl)); col = mix(col, mix(c0, c1, .28), smoothstep(.55, .60, cl)); col += c1 * fl * .10 * smoothstep(.45, .62, cl); col = mix(col, c1, ha * ha * .80); col = mix(col, c2, co); g += c1 * ha * ha * .45 + c2 * co * .60; float fr = 1. - NV; col = mix(col, col * .62, (1. - lit) * .60); col = mix(col, c1, smoothstep(.78, .84, fr) * .55); g *= rn.w; `,
};
// What a saved character may carry: { "hair.0": ["nebula", [three colours], { size, speed, power }] }
const isO = v => v && typeof v === 'object' && !Array.isArray(v);
const num = v => (Number.isFinite(+v) ? Math.round(Math.min(1, Math.max(-1, +v)) * 50) / 50 : 0);
// A recipe from outside: known names, whole numbers and sliders in range, a short plain name
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
export function cleanRecipe(r) {
	if (!isO(r)) return null;
	const b = has(BODIES, r.b) || has(MAGIC, r.b) ? r.b : null;
	if (!b) return null;
	const p = (Array.isArray(r.p) ? r.p : [])
		.filter(q => Array.isArray(q) && has(PATTERNS, q[0]))
		.slice(0, has(MAGIC, b) ? 1 : 2)
		.map(q => [q[0], [0, 1, 2].includes(q[1]) ? q[1] : 2, num(q[2]), num(q[3])]);
	const n = String(typeof r.n === 'string' ? r.n : '')
		.replace(/[\u0000-\u001f<>]/g, '')
		.trim()
		.slice(0, 16);
	return { b, p, m: has(MOVES, r.m) ? r.m : 'still', e: has(EDGES, r.e) ? r.e : 'none', ...(n ? { n } : {}) };
}
export const OWNC = ['#1a1430', '#8a5af0', '#ffd9f2'];
export function cleanFx(q, count) {
	if (!isO(q)) return null;
	const r = {};
	let n = 0;
	for (const key of Object.keys(q)) {
		const m = /^([a-z][a-z0-9]{0,15})\.(\d)$/i.exec(key);
		const v = q[key];
		if (n >= 16) break;
		if (!m || +m[2] >= count(m[1]) || !Array.isArray(v) || !(has(MAGIC, v[0]) || v[0] === 'my')) continue;
		const own = v[0] === 'my' ? cleanRecipe(v[3]) : null;
		if (v[0] === 'my' && !own) continue;
		const c = (own ? OWNC : MAGIC[v[0]].c).map((d, i) =>
			/^#[0-9a-f]{6}$/i.test(v[1]?.[i]) ? v[1][i].toLowerCase() : d,
		);
		const p = {};
		if (isO(v[2]))
			for (const k in KNOBS) {
				const x = num(v[2][k]);
				if (x) p[k] = x;
			}
		r[key] = own ? ['my', c, p, own] : Object.keys(p).length ? [v[0], c, p] : [v[0], c];
		n++;
	}
	return n ? r : null;
}

export const LITE = {
	nebula: `float er = 1. - NV; vec4 w = mgNo((R - rv * .070) * 2.0 / z + sin(T * .04) * .05); float d = w.r * .62 + w.g * .38; vec3 A = mix(c1, c2, smoothstep(.43, .57, w.a)); col = mix(c0 * .8, mix(c0, A, .30), smoothstep(.485, .515, d)); col = mix(col, mix(c0, A, .65), smoothstep(.530, .550, d)); col = mix(col, A * .96, smoothstep(.570, .590, d)); col = mix(col, mix(A, vec3(1.), .30), smoothstep(.635, .655, d)); vec2 s1 = mgStar(R - rv * .030, rv, 19. / z, .60, T, .075); col += s1.x + s1.y; g += vec3(s1.x) * .5 + A * smoothstep(.59, .68, d) * .20; col = mix(col, col * .60, (1. - lit) * .60);`,
	metal: `vec3 r = reflect(-normalize((viewMatrix * vec4(V, 0.)).xyz), nV); float e = r.y * .80 - r.x * .30; col = mix(c0 * .40, mix(c0, c1, .45), smoothstep(-.46, -.40, e)); col = mix(col, c1 * .86, smoothstep(-.22, -.18, e)); col = mix(col, c0 * .22, smoothstep(.01, .05, e) * smoothstep(.19, .15, e)); col = mix(col, c2, smoothstep(.15, .19, e)); col = mix(col, c1, smoothstep(.315, .355, e)); col = mix(col, mix(c0, c1, .60), smoothstep(.60, .66, e)); col = mix(col, col * .52, (1. - lit) * .80);`,
	water: `float er = 1. - NV; float e1 = mgNo((R - rv * .060) * 2.3 / z + sin(T * vec3(.13, .11, .09)) * .10).b, net = smoothstep(.150, .030, e1) * smoothstep(.95, .55, er); col = mix(c0 * .85, mix(c0, c1, .30), smoothstep(.04, .30, er)); col = mix(col, mix(c0, c1, .75), smoothstep(.40, .48, er)); col = mix(col, c1, net * .60); col = mix(col, mix(c1, c2, .60), smoothstep(.72, .80, er) * .85); g += c1 * net * .15; col = mix(col, col * .75, (1. - lit) * .40);`,
	lava: `float ht = mgNo(R * vec3(4.2, 1.4, 4.2) / z - vec3(0., fract(T * .12), 0.)).r; col = mix(c0 * .14, c0 * .78, smoothstep(.42, .46, ht)); col = mix(col, c1, smoothstep(.52, .55, ht)); col = mix(col, mix(c1, c2, .85), smoothstep(.62, .65, ht)); g += c1 * smoothstep(.52, .66, ht) * .28; col *= mix(.74, 1., lit);`,
	fire: `vec4 rn; float ud = mgRun(R, HAIR, rn), y = ud > 0. ? rn.y : 1.9 - rn.y, ht = mgTg(rn.x, 1.5 * log(max(y, 0.) + .75), max(3., floor(rn.z / (.080 * z))), .170 * z, T * 1.05, 3.1) - smoothstep(.16, .0, abs(ud)) * .9; ht *= mix(.25, 1., rn.w); col = mix(c0 * .22, c0 * 1.05, smoothstep(.0, .035, ht)); col = mix(col, c1, smoothstep(.22, .27, ht)); col = mix(col, mix(c1, c2, .85), smoothstep(.62, .68, ht)); g += c1 * smoothstep(.28, .60, ht) * .26 + c2 * smoothstep(.70, .90, ht) * .20; col *= mix(.80, 1., lit);`,
	flow: `vec2 s = mgAl(R); float x = s.x * 2.6 / z + s.y; if (HAIR) { vec3 q = R - vec3(0., uEye.y + .085, uEye.z - .075); x = length(q) * 3.4 / z + atan(q.x, q.z) / 6.28319; } float k = fract(x - T * .36), cut = smoothstep(1., .98, k); col = mix(c0 * .8, mix(c0, c1, .30), smoothstep(.51, .53, k) * cut); col = mix(col, mix(c0, c1, .60), smoothstep(.71, .73, k) * cut); col = mix(col, mix(c1, c2, .25), smoothstep(.85, .87, k) * cut); g += c1 * smoothstep(.85, .95, k) * cut * .40; col = mix(col, col * .62, (1. - lit) * .70);`,
	pearl: `float t = fract((NV * 1.10 + dot(nV.xy, vec2(.55, .35)) + (mgNo(R * 1.1 / z).r - .5) * 1.3 + T * .05) * .85); col = mix(c0 * .88, mix(c0, c1, .70), smoothstep(.06, .14, t) * smoothstep(.42, .34, t)); col = mix(col, mix(c0, c2, .70), smoothstep(.52, .60, t) * smoothstep(.90, .82, t)); col = mix(col, col * .68, (1. - lit) * .85);`,
	ice: `float er = 1. - NV; vec3 id = floor(vec3(dot(R, vec3(.80, .55, .22)), dot(R, vec3(-.50, .78, .37)), dot(R, vec3(.16, -.36, .92))) * 12. / z); float li = mgHa(id) * .62 + (dot(N, uSun) * .5 + .5) * .38; col = mix(c0, mix(c0, c1, .60), smoothstep(.34, .36, li)); col = mix(col, c1, smoothstep(.54, .56, li)); col = mix(col, mix(c1, c2, .55), smoothstep(.76, .78, li)); col = mix(col, mix(c1, c2, .75), smoothstep(.70, .78, er) * .75);`,
	lightning: `vec4 rn; mgRun(R, HAIR, rn); float n = max(2., floor(rn.z / (.150 * z))), u = rn.x * n, id = mod(floor(u), n), tk = floor(T * 4.6 + id * 1.7), sd = tk * 3.17 + id * 11.3, v = rn.y / (.050 * z), dx = abs(fract(u) - .5 - (mix(n1(floor(v) + sd), n1(floor(v) + 1. + sd), fract(v)) - .5) * .85) * rn.z / n, k = step(.46, n1(tk * 1.31 + id * 7.7)) * rn.w, ha = smoothstep(.030, .0, dx) * k; col = mix(c0 * .45, c0, smoothstep(.45, .55, mgNo(R * 1.6 / z).r)); col = mix(col, c1, ha * ha * .8); col = mix(col, c2, smoothstep(.0040, .0020, dx) * k); g += c1 * ha * ha * .40; col = mix(col, col * .62, (1. - lit) * .60);`,
};
export const fxOn = o => (o.fx || []).filter(q => FX[q.k] || q.k === 'my').slice(0, 3);

export const BODIES = { cloth: 'Cloth', metal: 'Metal', glass: 'Glass', liquid: 'Liquid', glow: 'Glow' };
export const MOVES = {
	still: 'Still',
	up: 'Up',
	down: 'Down',
	along: 'Along the piece',
	around: 'Around it',
	near: 'Towards you',
};
export const EDGES = { none: 'None', rim: 'Light rim', tint: 'Coloured rim', fade: 'Dissolving' };
export const PATTERNS = {
	clouds: 'Clouds',
	stars: 'Stars',
	flames: 'Flames',
	ribbons: 'Ribbons',
	cracks: 'Cracks',
	drops: 'Drops',
	scales: 'Scales',
	bolts: 'Bolts',
	sparkle: 'Sparkle',
};
// each writes m, how much of its colour lies here, and h, how much of that glows
const BLOCK = {
	clouds:
		'vec4 w_ = mgNo(q * .45 + .1), v_ = mgNo(q * .95 + (w_.gba - .5) * .75); float d_ = v_.g * .60 + w_.r * .40 + (mgNo(q * 2.9 + (v_.rga - .5) * .8).a - .5) * .10, i_ = (1. - abs(v_.r - .5) * 7.) * smoothstep(.46, .56, d_); m = smoothstep(.455, .500, d_) * .26 + smoothstep(.520, .550, d_) * .30 + smoothstep(.585, .610, d_) * .32 + smoothstep(.10, .75, i_) * .22; h = smoothstep(.57, .68, d_) * .28;',
	stars:
		'vec2 s1_ = mgStar(R - rv * .022, rv, 15. / zz, .70, t, .075), s2_ = mgStar(R - rv * .070 + 1.7, rv, 27. / zz, .45, t, .070), s3_ = mgStar(R - rv * .130 + 4.3, rv, 44. / zz, .30, t, .070); m = clamp(s1_.x + s1_.y * 1.2 + s2_.x * .85 + s3_.x * .55, 0., 1.); h = clamp(s1_.x + s1_.y, 0., 1.) * .75;',
	flames:
		'float y_ = 1.5 * log(max(a.y, 0.) + .75); vec2 p_ = mgFl(a.x, y_, max(4., floor(a.z / (.052 * zz))), .135 * zz, t * 1.15, 3.1), r_ = mgFl(a.x + .013, y_ + .09, max(6., floor(a.z / (.034 * zz))), .085 * zz, t * 1.55, 17.7); float a_ = (smoothstep(.0, .06, p_.x) * .45 + smoothstep(.26, .32, p_.x) * .30 + smoothstep(.52, .60, p_.x) * .25) * p_.y, b_ = (smoothstep(.0, .06, r_.x) * .45 + smoothstep(.34, .42, r_.x) * .25) * r_.y; m = max(a_, b_); h = smoothstep(.40, .95, a_) * .42;',
	ribbons:
		'float x_ = a.y * 5.2 / zz + a.x + (mgNo(R * 1.1).r - .5) * .55 + o, k_ = fract(x_), w_ = clamp(fwidth(a.y * 5.2 / zz) + mgTu(a.x), .004, .2), c_ = smoothstep(1., 1. - w_ * 2., k_), l_ = smoothstep(.36 - w_, .36 + w_, k_) * smoothstep(.41 + w_, .41 - w_, k_); m = (smoothstep(.64 - w_, .64 + w_, k_) * .35 + smoothstep(.76 - w_, .76 + w_, k_) * .30 + smoothstep(.88 - w_, .88 + w_, k_) * .35) * c_ + l_ * .7; h = (smoothstep(.86, .98, k_) * c_ + l_ * .3) * .40;',
	cracks:
		'vec2 c_ = mgCell(a.x, a.y, max(4., floor(a.z / (.062 * zz))), a.z); m = smoothstep(.075, .045, c_.x) + smoothstep(.20, .06, c_.x) * .10; h = smoothstep(.10, .0, c_.x) * (.45 + .20 * sin(t * 1.3 + c_.y * 6.3));',
	drops:
		'vec2 d_ = mgTri(a.x, a.y * dn, floor(a.z / (.036 * zz)), .26, a.z, t * .6, 23.1) + mgTri(a.x + .41, a.y * dn, floor(a.z / (.052 * zz)), .34, a.z, t * .45, 7.7); m = clamp(d_.x * .75 + d_.y, 0., 1.); h = clamp(d_.y, 0., 1.) * .25;',
	scales:
		'float n_ = max(6., floor(a.z / (.034 * zz))), sz_ = a.z / n_, v_ = a.y / (sz_ * .56) + o * 2., r_ = floor(v_), best_ = 9., tone_ = 0.; for (int i_ = 0; i_ < 2; i_++) { float rr_ = r_ + float(i_), cx_ = fract(a.x * n_ + mod(rr_, 2.) * .5) - .5, cy_ = (v_ - rr_ - 1.) * .56 + float(i_) * .0, l_ = length(vec2(cx_, cy_ + .0)); if (l_ < .56 && best_ > 8.) { best_ = l_; tone_ = clamp(-cy_ * 1.5, 0., 1.); } } float rim_ = smoothstep(.44, .52, best_) * step(best_, 8.); m = clamp(rim_ * .80 + (1. - rim_) * tone_ * .30, 0., 1.); h = rim_ * .06;',
	bolts:
		'float tk_ = floor(t * 5.), on_ = step(.35, n1(tk_ * 1.7)); vec3 j_ = vec3(n1(tk_), n1(tk_ + 3.), n1(tk_ + 7.)); float z_ = abs(mgNo(R * f * .62 + j_ + (mgNo(R * f * 2.6 + j_.zxy).rga - .5) * .20).r - .5), z2_ = abs(mgNo(R * f * .80 + j_.yzx + (mgNo(R * f * 3.4 + j_).gab - .5) * .16).g - .5); m = max(smoothstep(.016, .008, z_), smoothstep(.010, .005, z2_) * .7) * on_; h = (smoothstep(.045, .0, z_) * .55 + m * .6) * on_;',
	sparkle:
		'vec2 s_ = mgStar(R - rv * .003, rv, 17. / zz, .60, t * 2.4, .105), t_ = mgStar(R - rv * .003 + 2.2, rv, 30. / zz, .40, t * 3.1, .105), u_ = mgStar(R - rv * .003 + 5.1, rv, 48. / zz, .30, t * 1.7, .100); m = clamp(s_.x + s_.y * 1.8 + t_.x + t_.y + u_.x * .7, 0., 1.); h = clamp(s_.x + s_.y + t_.x * .6, 0., 1.) * .75;',
};
// helpers only own materials use
const HELP2 = `uniform vec4 uMX[6], uMY[3]; uniform vec3 uMD[3];
// upright flames: broad foot that fades out, a long point that sways. x: how deep inside, y: how much of the foot is there
vec2 mgFl(float x, float y, float N, float L, float T, float sd){ float u = x * N, i = floor(u), fu = u - i; vec2 b = vec2(0.); for (int j = -1; j < 2; j++) { float id = mod(i + float(j), N), h = n1(id * 1.7 + sd), Y = y / L - T * (.80 + .55 * h) + h * 5., n = floor(Y), k = Y - n, h2 = n1(id * 3.1 + mod(n, 61.) * 7.3 + sd), sw = sin(k * 4.2 - T * 5. + h * 6.3) * .36 * k * k, w = (.34 + .20 * h2) * pow(1. - k, 1.10), d = 1. - abs(float(j) + .5 + (h2 - .5) * .4 - fu + sw) / max(w, .001), ft = smoothstep(.02, .55, k); if (d > 0. && ft > b.y) b = vec2(d, ft); } return b; }
// plates with a closed net between them, x: how far to the next border, y: which plate. Counted round the piece, so the net has no seam
vec2 mgCell(float x, float y, float N, float C){ vec2 u = vec2(x * N, y * N / C), i = floor(u), fr_ = u - i; float a = 9., b = 9., id = 0.; for (int k = 0; k < 9; k++) { vec2 g = vec2(float(k % 3) - 1., float(k / 3) - 1.), c = i + g; c.x = mod(c.x, N); vec2 p = g + .12 + .76 * vec2(n1(c.x * 7.13 + c.y * 3.71), n1(c.x * 2.97 + c.y * 9.17 + 5.)) - fr_; float d = length(p); if (d < a) { b = a; a = d; id = n1(c.x * 5.3 + c.y * 1.9); } else if (d < b) b = d; } return vec2(b - a, id); }
`;
const OWN = (
	r,
	n,
	lite,
) => `vec4 rn; float ud = mgRun(R, HAIR, rn), dn = ud < 0. ? -1. : 1.; vec3 a = vec3(rn.x, dn > 0. ? rn.y : 1.9 - rn.y, rn.z); vec4 B = uMY[${n}]; float go = fract(T * .16), t = T, o = go * uMD[${n}].y + go * uMD[${n}].x; vec3 mv = vec3(uMD[${n}].x, uMD[${n}].y, uMD[${n}].x) * go, vv = normalize((viewMatrix * vec4(V, 0.)).xyz), rr = reflect(-vv, nV); float fr = 1. - NV, dp = .020 + uMD[${n}].z * .05 * (.5 - .5 * cos(T * .8)), e = rr.y * .80 - rr.x * .30;
${FX[r.b] ? '    { ' + ((lite && LITE[r.b]) || FX[r.b]) + ' }' : `    vec3 base = mix(c0, c1, .30); if (B.x < .5) { col = mix(base * .62, base, lit); } else if (B.x < 1.5) { col = mix(c0 * .40, c0, smoothstep(-.60, -.56, e)); col = mix(col, mix(c0, c1, .60), smoothstep(-.24, -.20, e)); col = mix(col, c0 * .22, smoothstep(.01, .05, e) * smoothstep(.19, .15, e)); col = mix(col, mix(c1, c2, .75), smoothstep(.15, .19, e)); col = mix(col, mix(c0, c1, .80), smoothstep(.32, .36, e)); col = mix(col, mix(c0, c1, .45), smoothstep(.62, .66, e)); col = mix(col * .52, col, lit); } else if (B.x < 2.5) { col = mix(c0 * .55, mix(c0, c1, .45), smoothstep(.10, .55, fr)); col = mix(col, mix(c1, c2, .55), smoothstep(.66, .72, fr) * .8); float gs = smoothstep(.20, .22, e) * smoothstep(.265, .245, e); col = mix(col, mix(c1, c2, .30), gs * .55 * mix(.4, 1., lit)); } else if (B.x < 3.5) { col = mix(c0 * .85, mix(c0, c1, .55), smoothstep(.30, .40, fr)); col = mix(col, mix(c0, c1, .92), smoothstep(.52, .58, fr)); col += c1 * .14 * smoothstep(.2, .9, dot(N, -uSun) * .5 + .5); } else if (B.x < 4.5) { col = mix(c1 * .80, c1, lit); g += c1 * .34; } else { col = mix(c0, c1, smoothstep(.15, .60, fr)); col = mix(col, mix(c1, c2, .5), smoothstep(.70, .76, fr) * .8) * mix(.86, 1., lit); mgal = .14 + .62 * smoothstep(.30, .80, fr); }`}
${(r.p || [])
	.slice(0, FX[r.b] ? 1 : 2)
	.map(
		(p, i) =>
			`    { vec4 X = uMX[${n * 2 + i}]; float zz = z * X.x, f = 2.3 / zz, m = 0., h = 0.; vec3 q = (R - rv * dp) * f + mv, pc = X.z < .5 ? c0 : X.z < 1.5 ? c1 : c2; ${BLOCK[p[0]]} m = clamp(m * X.y, 0., 1.) * rn.w; col = mix(col, pc * mix(.78, 1., lit), m); mgal = max(mgal, m * .94); g += pc * h * X.y * rn.w; }`,
	)
	.join('\n')}
    if (B.y > .5 && B.y < 1.5) col = mix(col, c2, mgSt(.80, fr) * .75); else if (B.y > 1.5 && B.y < 2.5) { col = mix(col, c1, smoothstep(.50, .86, fr) * .85); g += c1 * smoothstep(.70, .95, fr) * .40; } else if (B.y > 2.5) { float ds = smoothstep(.40, .95, fr + (mgNo(R * 3.2 + mv).r - .5) * .9); col = mix(col, c2, smoothstep(.35, .60, ds) * smoothstep(1., .60, ds)); col = mix(col, was * .25, smoothstep(.72, .78, ds)); g += c2 * smoothstep(.35, .60, ds) * smoothstep(.90, .60, ds) * .45; }`;
const textOf = (q, n) => (q.k === 'my' ? OWN(q.r || {}, n) : FX[q.k]);
const liteOf = (q, n) =>
	q.k === 'my' ? OWN({ ...q.r, p: (q.r?.p || []).slice(0, 1) }, n, true) : LITE[q.k] || FX[q.k];
const nr = (o, k) => Math.max(0, Object.keys(o).indexOf(k));
const DIR = {
	still: [0, 0, 0],
	up: [0, -1, 0],
	down: [0, 1, 0],
	along: [0, -1, 0],
	around: [1, 0, 0],
	near: [0, 0, 1],
};
// needs real transparency
export const fxSee = L =>
	L.some(q => /^(ghost|jelly)$/.test(q.k === 'my' ? q.r?.b : q.k) || (q.k === 'my' && q.r?.b === 'see'));
export const fxShape = v => fxKey([{ k: v[0], r: v[3] }]); // what decides which shader it needs
let ver;
const VER = () =>
	(ver ||= (t => {
		let h = 7;
		for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
		return (h >>> 0).toString(36);
	})(HELP + HELP2 + JSON.stringify([FX, LITE, BLOCK]) + OWN + STILL));
export const fxKey = L =>
	'.m' +
	VER() +
	'.' +
	L.map(q =>
		q.k === 'my'
			? 'my-' +
				(FX[q.r?.b] ? q.r.b + '-' : '') +
				(q.r?.p || [])
					.slice(0, FX[q.r?.b] ? 1 : 2)
					.map(p => p[0])
					.join('-')
			: q.k,
	).join('+');

export function fxUniforms(L, J) {
	const M = Array.from(
		{ length: 12 },
		(_, i) => new THREE.Vector3(...[0, 1, 2].map(n => (L[n]?.on.includes(i) ? 16 : 0))),
	);
	const c = [0, 1, 2].flatMap(n => {
		const q = L[n];
		const d = q ? MAGIC[q.k]?.c || OWNC : ['#000', '#000', '#000'];
		return d.map((h, i) => C(q?.c?.[i] || h));
	});
	return {
		tMg: { value: noise() },
		uW: { value: M },
		uMC: { value: c },
		uMP: {
			value: [0, 1, 2].map(
				n =>
					new THREE.Vector4(
						1.8 ** (L[n]?.size || 0),
						L[n]?.still ? 0 : L[n] ? (1 + (L[n].speed || 0)) ** 2 : 0,
						1 + (L[n]?.power || 0),
						0,
					),
			),
		},
		uMJ: { value: new THREE.Vector4(...(J || [0.13, 1.2, 0, 0.08])) },
		...(L.some(q => q.k === 'my')
			? {
					uMX: {
						value: Array.from({ length: 6 }, (_, i) => {
							const p = L[i >> 1]?.r?.p?.[i & 1];
							return new THREE.Vector4(1.8 ** (p?.[2] || 0), 1 + (p?.[3] || 0) * 0.8, p?.[1] ?? 2, 0);
						}),
					},
					uMY: {
						value: [0, 1, 2].map(n => new THREE.Vector4(nr(BODIES, L[n]?.r?.b), nr(EDGES, L[n]?.r?.e), 0, 0)),
					},
					uMD: { value: [0, 1, 2].map(n => new THREE.Vector3(...(DIR[L[n]?.r?.m] || DIR.still))) },
				}
			: {}),
	};
}
const once = (s, a, b) => {
	if (s.split(a).length !== 2) throw new Error('magic: text not found once: ' + a.slice(0, 50));
	return s.replace(a, () => b);
};
export const fxVertex = s =>
	once(
		once(s, 'varying vec3 vW, vWN, vR;', 'varying vec3 vW, vWN, vR, vRV, vUp;'),
		'vR = aRest;',
		`vR = aRest; { mat3 mT = mat3(modelMatrix);
#ifdef USE_SKINNING
mT = mT * mat3(skinMatrix);
#endif
vRV = (cameraPosition - vW) * mT; vUp = vec3(0., 1., 0.) * mT; }`,
	);
// design: the pattern text of the piece
const STILL = {
	ghost: '.70',
	ice: '.60',
	jelly: '.75',
	lightning: '.12',
	glitter: '.70',
	metal: '.85',
	water: '.60',
	fire: '.75',
	lava: '.65',
	nebula: '.45',
	flow: '.55',
	pearl: '.35',
};
export function fxFragment(s, L, design, hair, fn = '', skin = false, calm = skin) {
	let own = design || '';
	let twin = '';
	if (/\buC\[/.test(fn)) {
		twin = fn.replace(/(?:uniform|varying)\s[^;]*;/g, '');
		for (const m of fn.matchAll(/(?:^|[;}\n])\s*(?:void|bool|int|float|vec[234]|mat[234])\s+(\w+)\s*\(/g)) {
			const re = new RegExp('\\b' + m[1] + '\\s*\\(', 'g');
			twin = twin.replace(re, m[1] + '_w(');
			own = own.replace(re, m[1] + '_w(');
		}
		twin = twin.replace(/\buC\[/g, 'uW[');
	}
	own = own.replace('pn = (dt.b - .50196) * 2.04', 'pn = 0.'); // prints and numbers stay out under an effect, seams and stitches stay
	own = own
		.replace(/\buStitch\b/g, 'uW[11]')
		.replace(/\buC\[/g, 'uW[')
		.replace(/\bramp3\(/g, 'ramp3_w(');
	s = once(
		s,
		'\nvoid main() {',
		'\nuniform vec3 uW[12];\nvec3 ramp3_w(float l){ vec3 a = mix(uW[0], uW[1], smoothstep(.18, .62, l)); return mix(a, uW[2], smoothstep(.70, .98, l)); }\n' +
			twin +
			'\n' +
			HELP +
			(L.some(q => q.k === 'my') ? HELP2 : '') +
			'void main() { vec3 mgM = vec3(0.), mgE = vec3(0.);',
	);
	if (!skin)
		s = once(
			s,
			'fo = 0., sa = 0., wo = 0., pl = 0.;',
			`fo = 0., sa = 0., wo = 0., pl = 0.;\n{ float gl = 0., me = 0., em = 0., fo = 0., sa = 0., wo = 0., pl = 0., l = dot(toS(diffuseColor.rgb), vec3(.3, .55, .15)); vec3 c = uDye > 0. ? ramp3_w(l) * uDye : vec3(0.); ${own}\n mgM = smoothstep(vec3(.16), vec3(.42), c / 16.); }`,
		);
	s = once(
		s,
		' diffuseColor.rgb = c; }',
		' diffuseColor.rgb = c;' +
			(skin
				? ` { vec3 lw = vec3(.3, .55, .15); float ink = smoothstep(.22, .50, dot(c, lw) / max(dot(uC[1], lw), .004)); mgInk = ink; mgSk = aa(uSkinO.x - R.y)${/\bbareLeg\b/.test(design || '') ? ' * smoothstep(.015, .050, distance(c, bareLeg))' : ''}; mgM = clamp(uW[1] / 16., 0., 1.) * (1. - pl) * (1. - mgSk) * ink + clamp(uW[3] / 16., 0., 1.) * mgSk * (1. - smoothstep(.05, .14, distance(c, uC[3]))); }`
				: '') +
			L.map(
				(q, n) =>
					` { vec3 bc = mix(uMC[${n * 3}], uMC[${n * 3 + 1}], ${STILL[q.k === 'my' ? q.r?.b : q.k] || '.6'}); ${skin ? `float bl = dot(bc, vec3(.3, .55, .15)), mk = clamp(uW[1].${'xyz'[n]} / 16., 0., 1.) * (1. - pl) * (1. - mgSk), hue = smoothstep(.06, .22, distance(normalize(c + .002), normalize(uC[1] + .002))) * (1. - smoothstep(.055, .075, length(R.xy - vec2(0., uEye.y - .055)))); vec3 ln = mix(mix(bc, vec3(1.), .55), bc * .26, smoothstep(.05, .12, bl)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(ln, mix(bc, ln, hue * .38), mgInk), mk);` : `diffuseColor.rgb = mix(diffuseColor.rgb, bc, mgM.${'xyz'[n]});`} }`,
			).join('') +
			' }',
	);
	s = s.replace('mgE = vec3(0.);', 'mgE = vec3(0.); float mgSk = 0., mgInk = 1., mgA = 1.;');

	const soft = calm
		? '{ float s = uEye.x / .032; vec2 e = vec2(R.x / (.043 * s), (R.y - uEye.y + .034 * s) / (.050 * s)); float near = smoothstep(-.050 * s, -.026 * s, R.z - uEye.z) * smoothstep(-.112 * s, -.092 * s, R.y - uEye.y); mgM *= mix(1., smoothstep(.78, 1.28, length(e)), near); }\n'
		: '';
	const part = (q, n, text) =>
		`{ float mk = mgM.${'xyz'[n]}; if (mk > .01) { vec3 was = col, g = vec3(0.); float mgal = 1.; vec3 c0 = uMC[${n * 3}], c1 = uMC[${n * 3 + 1}], c2 = uMC[${n * 3 + 2}]; float z = uMP[${n}].x, T = uTime * uMP[${n}].y + 40., pw = uMP[${n}].z; vec3 rv = normalize(vRV); ${text.replace(/\bHAIR\b/g, hair ? 'true' : 'false')} col = mix(was, max(col, 0.), mk); em *= 1. - mk; mgE += max(g, 0.) * mk * pw * .8; ${calm ? 'mgal = mix(mgal, 1., smoothstep(uEye.y - .150, uEye.y - .110, R.y)); ' : ''}mgA = mix(mgA, mgal, mk); } }`;
	const run =
		soft +
		'if (uHQ > .5) {\n' +
		L.map((q, n) => part(q, n, textOf(q, n))).join('\n') +
		'\n} else {\n' +
		L.map((q, n) => part(q, n, liteOf(q, n))).join('\n') +
		'\n}';
	s = once(
		s,
		'col *= mix(uShC, uLitC, lit);',
		`lit = clamp(lit, 0., 1.);\n${run}\n    col *= mix(uShC, uLitC, lit);`,
	);
	return once(s, 'col += alb * em;', 'col += alb * em + mgE; diffuseColor.a *= mgA;');
}

export function tileMaterial(k, r) {
	const J = [0.13, 1.2, 0, 0.08];
	return new THREE.ShaderMaterial({
		transparent: true,
		depthTest: false,
		depthWrite: false,
		blending: THREE.NoBlending,
		uniforms: {
			uTime: { value: 20 },
			uSun: { value: new THREE.Vector3(-0.5, 0.62, 0.6).normalize() },
			uEye: { value: new THREE.Vector3(0, 1.45, 0.06) },
			...fxUniforms([{ k, r, on: [0], c: MAGIC[k]?.c || OWNC }], J),
		},
		vertexShader:
			'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
		fragmentShader: `varying vec2 vP; uniform float uTime; uniform vec3 uSun, uEye; float n1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
${HELP.replace('varying vec3 vRV, vUp;', 'vec3 vRV, vUp;')}
${k === 'my' ? HELP2 : ''}
#ifndef saturate
#define saturate(a) clamp(a, 0., 1.)
#endif
void main() { vec2 p = vP * 1.04; float e = pow(pow(abs(p.x), 3.2) + pow(abs(p.y), 3.2), 1. / 3.2), a = smoothstep(1., .965, e); if (a <= 0.) { gl_FragColor = vec4(0.); return; } float b = pow(min(e, 1.), 3.); vec3 N = normalize(vec3(p * b * 1.5 + p * .22, 1.04 - b * .80)), V = vec3(0., 0., 1.), nV = N, R = vec3(p.x * .088, uMJ.y - .20 + p.y * .088, .100 - b * .022); vRV = V; vUp = vec3(0., 1., 0.); float NV = saturate(N.z), lit = smoothstep(-.03, .03, dot(N, uSun) - .02);
  float mgal = 1.; vec3 col = vec3(0.), was = vec3(.06), g = vec3(0.), c0 = uMC[0], c1 = uMC[1], c2 = uMC[2], rv = V; float z = uMP[0].x, T = uTime + 40., pw = uMP[0].z; { ${textOf({ k, r }, 0).replace(/\bHAIR\b/g, 'false')} } col = clamp(col, 0., 1.02) * .95 + max(g, 0.) * pw * .55; col = pow(clamp(col, 0., 1.), vec3(1. / 2.2)); gl_FragColor = vec4(col, a * mgal); }`,
	});
}
