// Mix-and-match hair: a scalp cap plus separate layers (front, sides, back, extras) and custom locks that combine freely
import * as THREE from 'three';
import { H, clamp, lerp, smooth } from './avatar.js';
import { frame } from './face.js';
import { STYLES } from './hairstyles.js';
const { sin, cos, abs, min, max, hypot, sqrt, atan2, asin, PI } = Math;
const TAU = PI * 2;
const RAD = PI / 180;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => {
	const l = hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const dir = (az, el) => {
	const a = az * RAD;
	const e = el * RAD;
	return [sin(a) * cos(e), sin(e), cos(a) * cos(e)];
};
const dice = seed => () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// Fine tuning shared by several styles
const STREAKUP = 0.0045;
const STREAKCLEAR = 14;
const TEMPLEUP = 0.01;
const SIDEROOT = [0.25, 0.6, 0.9];
const SHOULDER = 0.012;
const wrap = a => (((a % 360) + 540) % 360) - 180; // 180..180

// what the hair lies on
const skulls = new WeakMap();
const NA = 72;
const NE = 37;

function skull(B) {
	let K = skulls.get(B);
	if (K) return K;
	const F = frame(B);
	const c = F.c;
	const T = new Float32Array(NA * NE);
	const base = (a, e) => {
		const d = dir(a, e);
		const p = 2.4;
		return (
			1 /
			(abs(d[0] / 0.0955) ** p + abs(d[1] / 0.1075) ** p + abs(d[2] / (d[2] > 0 ? 0.1115 : 0.105)) ** p) **
				(1 / p)
		);
	};
	for (let i = 0; i < NA; i++) for (let j = 0; j < NE; j++) T[j * NA + i] = base(i * 5, j * 5 - 90);
	for (const p of B.prims) {
		if (!/_SKIN/.test(p.name)) continue;
		const P = p.pos;
		const I = p.idx;
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const e = I[i + 2] * 3;
			if (P[a + 1] < F.chin - 0.01 || abs(P[a]) > 0.14) continue;
			for (const [f, g, h] of [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
				[0.34, 0.33, 0.33],
				[0.5, 0.5, 0],
				[0, 0.5, 0.5],
				[0.5, 0, 0.5],
			]) {
				const x = P[a] * f + P[b] * g + P[e] * h - c[0];
				const y = P[a + 1] * f + P[b + 1] * g + P[e + 1] * h - c[1];
				const z = P[a + 2] * f + P[b + 2] * g + P[e + 2] * h - c[2];
				const r = hypot(x, y, z);
				if (r > 0.17) continue;
				const k =
					clamp(Math.round((asin(y / r) / RAD + 90) / 5), 0, NE - 1) * NA +
					((Math.round(atan2(x, z) / RAD / 5) + NA) % NA);
				if (r > T[k]) T[k] = r;
			}
		}
	}
	for (let q = 0; q < 2; q++) {
		const C = T.slice();
		for (let j = 1; j < NE - 1; j++)
			for (let i = 0; i < NA; i++) {
				const l = (i + NA - 1) % NA;
				const r = (i + 1) % NA;
				T[j * NA + i] = max(
					C[j * NA + i] * 0.998,
					(C[j * NA + i] * 2 + C[j * NA + l] + C[j * NA + r] + C[(j - 1) * NA + i] + C[(j + 1) * NA + i]) / 6,
				);
			}
	}
	const R = d => {
		const e = clamp((asin(clamp(d[1], -1, 1)) / RAD + 90) / 5, 0, NE - 1.001);
		const a = (atan2(d[0], d[2]) / RAD / 5 + NA) % NA;
		const i = Math.floor(a) % NA;
		const j = Math.floor(e);
		const k = (i + 1) % NA;
		const u = a - Math.floor(a);
		const v = e - j;
		return lerp(lerp(T[j * NA + i], T[j * NA + k], u), lerp(T[(j + 1) * NA + i], T[(j + 1) * NA + k], u), v);
	};
	const J = B.J;
	const y0 = J[H('C_Hips')][1] - 0.3;
	const DY = 0.02;
	const DX = 0.015;
	const ny = 60;
	const nx = 13;
	const back = new Float32Array(nx * ny).fill(9);
	const front = new Float32Array(nx * ny).fill(-9);
	const xm = J[H('L_UpperArm')][0] + 0.045;
	for (const p of B.prims) {
		if (!/Body_00_SKIN/.test(p.name)) continue;
		for (let i = 0; i < p.n; i++) {
			const x = abs(p.pos[i * 3]);
			const y = p.pos[i * 3 + 1];
			const z = p.pos[i * 3 + 2];
			if (x > xm || y > F.chin - 0.015) continue;
			const v = Math.round((y - y0) / DY);
			if (v < 0 || v >= ny) continue;
			for (const u of [Math.floor(x / DX), Math.ceil(x / DX)]) {
				const k = v * nx + min(nx - 1, u);
				if (z < back[k]) back[k] = z;
				if (z > front[k]) front[k] = z;
			}
		}
	}
	for (let j = 0; j < ny; j++)
		if (y0 + j * DY < J[H('L_UpperArm')][1] + 0.03)
			for (let i = 0; i < nx; i++) back[j * nx + i] -= SHOULDER * smooth(0.05, 0.1, i * DX);
	// hair starts to lean away a little above the shoulder, so it drapes instead of folding
	for (let j = 1; j < ny; j++)
		for (let i = 0; i < nx; i++) {
			const k = j * nx + i;
			const d = (j - 1) * nx + i;
			back[k] = min(back[k], back[d] + DY * 0.42);
			front[k] = max(front[k], front[d] - DY * 0.9);
		}
	for (let j = ny - 2; j >= 0; j--)
		for (let i = 0; i < nx; i++) {
			const k = j * nx + i;
			const d = (j + 1) * nx + i;
			if (back[k] > 5) back[k] = back[d];
			if (front[k] < -5) front[k] = front[d];
			back[k] = min(back[k], back[d] + DY * 0.16);
			front[k] = max(front[k], front[d] - DY * 0.5);
		}
	const lim = (Q, x, y) => {
		x = abs(x);
		if (x > xm) return null;
		const u = clamp(x / DX, 0, nx - 1.001);
		const v = (y - y0) / DY;
		if (v < 0) return null;
		if (v >= ny - 1) return null;
		const i = Math.floor(u);
		const j = Math.floor(v);
		const a = u - i;
		const b = v - j;
		return lerp(
			lerp(Q[j * nx + i], Q[j * nx + i + 1], a),
			lerp(Q[(j + 1) * nx + i], Q[(j + 1) * nx + i + 1], a),
			b,
		);
	};
	K = {
		F,
		c,
		R,
		back: (x, y) => lim(back, x, y),
		front: (x, y) => lim(front, x, y),
		h: J[H('C_Head')],
		sh: J[H('L_UpperArm')],
		neck: J[H('C_Neck')],
	};
	skulls.set(B, K);
	return K;
}
// One build: the skull, the head's size against the body (o.scale), and the sliders
const CREST = dir(180, 70);
const dome = (R, k) => (k ? d => R(d) + 0.017 * k * smooth(0.3, 1, dot(d, CREST)) : R);
function ground(J, B, o = {}) {
	const K0 = o.surface ? { ...skull(B), c: o.surface.c, R: o.surface.R } : skull(B);
	const K = { ...K0, bare: K0.R, R: dome(K0.R, o.dome || 0) };
	const k = o.scale || 1;
	const h = K.h;
	const c = K.c;
	const V = 1 + (o.vol || 0) * (o.bell && (o.vol || 0) > 0 ? 0.22 : 0.75);
	const toB = p => [h[0] + (p[0] - h[0]) * k, h[1] + (p[1] - h[1]) * k, h[2] + (p[2] - h[2]) * k];
	return {
		K,
		c,
		k,
		V,
		L: 1 + (o.len || 0) * ((o.len || 0) > 0 ? 0.8 : 0.55),
		curl: o.curl || 0,
		spike: o.spike || 0,
		thick: 1 + (o.thick || 0) * 0.38,
		o,
		at: (az, el, lift) => {
			const d = dir(az, el);
			const r = K.R(d) + lift;
			return add(c, d, r);
		},
		// keeps a point off the skin of the head
		off(p, gap) {
			const v = sub(p, c);
			const r = hypot(...v);
			if (r > 0.2 || v[1] / r < -0.93) return p;
			const d = [v[0] / r, v[1] / r, v[2] / r];
			const q = K.R(d) + gap;
			if (r >= q) return p;
			if (d[1] > -0.3) return add(c, d, q);
			const l = hypot(v[0], v[2]) || 1;
			const w = sqrt(max(0, q * q - v[1] * v[1]));
			return [c[0] + (v[0] / l) * w, p[1], c[2] + (v[2] / l) * w];
		},
		// keeps it in front of (s 1) or behind (s -1) the torso
		clear(p, s, gap) {
			const b = toB(p);
			const z = s > 0 ? K.front(b[0], b[1]) : K.back(b[0], b[1]);
			if (z === null) return p;
			const q = h[2] + (z - h[2]) / k + s * gap;
			return s > 0 ? (p[2] < q ? [p[0], p[1], q] : p) : p[2] > q ? [p[0], p[1], q] : p;
		},
		// draws hair in to pass inside the shoulder joint
		narrow(p) {
			const S = this.sh;
			const d = p[1] - S[1];
			const m = lerp(min(S[0] * 0.8, 0.088 / k), 0.16, smooth(0.02, 0.16, d));
			const x = abs(p[0]);
			return x > m ? [Math.sign(p[0]) * lerp(x, m, 0.55), p[1], p[2]] : p;
		},
		y: v => h[1] + (v - h[1]) / k,
		sh: [K.sh[0] / k, h[1] + (K.sh[1] - h[1]) / k],
	};
}

// paths q.pts: [az, el, lift] stops over the skull
const crom = (A, B, C, D, t) =>
	0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t);

const armRoom = u => {
	const a = abs(atan2(u[0], u[2])) / RAD;
	const e = asin(clamp(u[1], -1, 1)) / RAD;
	return 0.0145 * smooth(38, 50, a) * smooth(122, 108, a) * smooth(-24, -14, e) * smooth(22, 10, e);
};
// Volume
const billow = (G, P) => {
	const c = G.c;
	const B = G.o.big;
	const [wv, tip, deep, points] = G.o.bell || [0.06, 0.2, 0.22];
	const id = (G.bells = (G.bells || 0) + 1);
	const own = ((id * 0.618) % 1) - 0.5;
	const n = P.length - 1;
	const hangs = smooth(-0.02, -0.1, P[n][1] - c[1]);
	const az0 = (atan2(P[n][0] - c[0], P[n][2] - c[2]) / RAD + 360) % 360;
	const q = points ? 165 / points : 0;
	const turn = points
		? clamp(97.5 + q * (clamp(Math.floor((az0 - 97.5) / q), 0, points - 1) + 0.5) - az0, -24, 24)
		: 0;
	return P.map((p, i) => {
		const v = sub(p, c);
		const r = hypot(...v) || 1;
		const d = hypot(v[0], v[2]) || 1;
		const y = v[1];
		const t = i / (n || 1);
		const x = v[0] / d;
		const low = smooth(0.12, -0.175, y);
		const wide = G.step ?? 1;
		const end = hangs * smooth(0.7, 0.97, t);
		const a =
			B *
				wide *
				(low * (1 - 0.42 * end) +
					wv * smooth(0.01, -0.23, y) * sin(((-y - 0.078) / 0.195) * TAU + x * 0.3) +
					low * deep * own * (1 - 0.5 * end) +
					hangs * tip * smooth(0.8, 1, t) ** 1.5 * (own > -0.22 ? 1 : 0.2)) +
			B * 0.07 * (1 - low);
		const up = B * 0.1 * smooth(0.35, 0.95, y / r);
		const X = v[0] + (v[0] / d) * a;
		const Z = v[2] + (v[2] / d) * a * (v[2] > 0 ? 0.3 : 0.62);
		if (!points || !hangs) return [c[0] + X, p[1] + up, c[2] + Z];
		const n2 = atan2(X, Z) + turn * RAD * 0.66 * hangs * smooth(0, 0.05, B) * smooth(0.2, 1, t);
		const l = hypot(X, Z);
		return [c[0] + sin(n2) * l, p[1] + up, c[2] + cos(n2) * l];
	});
};
function spine(G, q) {
	const { c, K } = G;
	const V = q.pts.map(([a, e, l]) => [...dir(a, e), l * (q.novol ? 1 : G.V)]);
	const n = V.length - 1;
	const m = q.m || n * 5;
	const P = [];
	for (let i = 0; i <= m; i++) {
		const f = (i / m) * n;
		const j = min(n - 1, Math.floor(f));
		const t = f - j;
		const a = V[max(0, j - 1)];
		const b = V[j];
		const d = V[j + 1];
		const e = V[min(n, j + 2)];
		const v = [0, 1, 2].map(k => crom(a[k], b[k], d[k], e[k], t));
		const l = crom(a[3], b[3], d[3], e[3], t);
		const u = nrm(v);
		P.push(add(c, u, K.R(u) + (G.o.arms ? max(l, armRoom(u)) : l)));
	}
	const x = P.length - 1;
	if (q.len > 0) {
		let p = P[x];
		let T = nrm(sub(P[x], P[x - 1]));
		const az = q.az ?? q.pts[n][0];
		const r = [sin(az * RAD), 0, cos(az * RAD)];
		const s = [cos(az * RAD), 0, -sin(az * RAD)];
		const N = max(4, Math.ceil(q.len / 0.02));
		const ds = q.len / N;
		const front = q.side ?? (cos(az * RAD) > 0.02 ? 1 : -1);
		const soft = q.soft || 0.05;
		const gap = q.gap ?? 0.005;
		const F = [];
		for (let i = 1; i <= N; i++) {
			const u = i / N;
			const a = (q.out || 0) * (1 - u) ** 1.4 + (q.end || 0) * u * u * u;
			const b = (q.drift || 0) * (q.driftEnd ? u : 1);
			const t = nrm([r[0] * a + s[0] * b, -1, r[2] * a + s[2] * b]);
			if (q.into) t[0] -= Math.sign(p[0]) * q.into * smooth(0.02, 0.08, abs(p[0]));
			if (q.wind) t[0] += q.wind * smooth(0, 0.4, u);
			if (q.up) t[1] = lerp(t[1], q.up, smooth(0.55, 1, u));
			T = nrm(mixv(T, t, min(1, ds / soft)));
			p = add(p, T, ds);
			if (front < 0) p = G.narrow(p);
			p = G.clear(G.off(p, gap), front, gap);
			F.push(p);
		}
		if (q.wave)
			for (let i = 0; i < N; i++) {
				const u = (i + 1) / N;
				const a = q.wave * smooth(0, 0.35, u);
				const w = ((u * q.len) / (q.wl || 0.15)) * TAU + (q.ph || 0);
				F[i] = G.clear(G.off(add(add(F[i], s, a * sin(w)), r, a * 0.55 * cos(w)), gap), front, gap);
			}
		for (let k = 0; k < 2; k++)
			for (let i = 0; i < N - 1; i++) {
				const a = i ? F[i - 1] : P[x];
				const b = F[i + 1];
				F[i] = [0, 1, 2].map(d => F[i][d] * 0.5 + (a[d] + b[d]) * 0.25);
			}
		P.push(...F);
	}
	const sp = finish(G, G.o.big ? billow(G, P) : P, x, q);
	sp.body = q.body ? 1 : 0;
	return sp;
}
// Adds lengths and outward directions
function finish(G, P, x, q = {}) {
	const S = [0];
	for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(...sub(P[i], P[i - 1])));
	const c = G.c;
	const N = P.map((p, i) => {
		if (q.hint) return nrm(q.hint(p, i / (P.length - 1)));
		const v = sub(p, c);
		const f = v[1] < 0 ? max(0, 1 + v[1] / 0.075) : 1;
		return nrm([v[0], v[1] * f, v[2]]);
	});
	return { P, S, N, x, sx: S[x], L: S[S.length - 1], az: q.az ?? (q.pts ? q.pts[q.pts.length - 1][0] : 0) };
}
function look(sp, t) {
	const s = t * sp.L;
	let lo = 0;
	let hi = sp.S.length - 1;
	while (hi - lo > 1) {
		const m = (lo + hi) >> 1;
		sp.S[m] <= s ? (lo = m) : (hi = m);
	}
	const f = (s - sp.S[lo]) / (sp.S[hi] - sp.S[lo] || 1);
	const P = sp.P;
	const g = sp.P.length - 1;
	const a = P[max(0, lo - 1)];
	const b = P[lo];
	const c = P[hi];
	const d = P[min(g, hi + 1)];
	const p = [0, 1, 2].map(k => crom(a[k], b[k], c[k], d[k], f));
	const T = nrm(mixv(sub(c, a), sub(d, b), f));
	let N = mixv(sp.N[lo], sp.N[hi], f);
	N = nrm(add(N, T, -dot(N, T)));
	return { p, T, N, S: crs(T, N), s };
}

// surfaces and joints

const CUTS = [28, 97, 151, 214, 286, 334];
const SCALP = (() => {
	const h = [];
	for (let a = 0; a < 180;) {
		h.push(a);
		a += a >= 45 && a < 120 ? 2.5 : 5;
	}
	return [
		...h,
		180,
		...h
			.slice(1)
			.reverse()
			.map(a => 360 - a),
		360,
	];
})();

let WATCH = null;
let DEEP = 0;
export function watch(w, fn) {
	const was = WATCH;
	const d = DEEP;
	WATCH = w;
	DEEP = 0;
	try {
		return fn();
	} finally {
		WATCH = was;
		DEEP = d;
	}
}
const NOLOCK = new Set(['cap', 'puff', 'knot', 'voxels', 'rows', 'bow', 'halo']);
const ARR = ['pos', 'nor', 'uv', 'si', 'sw', 'idx', 'locks'];
const seen = (M, as, sp, q, fn) => {
	if (!WATCH || DEEP) return fn();
	const at = ARR.map(k => M[k].length);
	const n = M.n;
	DEEP++;
	try {
		fn();
	} finally {
		DEEP--;
	}
	WATCH.rec?.(M, as, sp, q, M.last);
	if (WATCH.base) {
		ARR.forEach((k, i) => {
			M[k].length = at[i];
		});
		M.n = n;
	}
	return M;
};

const WEDGE = [
	[-0.2, 0.1, 0.5, 0.9, -0.5, -0.1, 0.3, 0.6, 0.1],
	[0.3, 0.7, 0, -0.6, -0.1, 0.4, 0.8, -0.3, -0.6],
	[-0.5, 0, 0.5, -0.4, 0.1, 0.5, 0.9, 0.4, -0.2],
];
const cutAt = (cut, a, no) => (cut === 1 ? a * 0.8 : WEDGE[Math.floor(no) % 3][Math.round((a + 1) * 4)]);
class Hair {
	constructor(G, reg = 0, seed = 1) {
		this.G = G;
		this.reg = reg;
		this.no = 1 + reg * 60;
		this.r = dice(seed);
		this.pos = [];
		this.nor = [];
		this.uv = [];
		this.si = [];
		this.sw = [];
		this.idx = [];
		this.ids = [H('C_Head')];
		this.bones = [];
		this.springs = [];
		this.n = 0;
		this.locks = [];
	}
	v(p, n, u, v, w) {
		this.pos.push(p[0], p[1], p[2]);
		this.nor.push(n[0], n[1], n[2]);
		this.uv.push(u, v);
		for (let i = 0; i < 4; i++) {
			this.si.push(w[i * 2] || 0);
			this.sw.push(w[i * 2 + 1] || 0);
		}
		return this.n++;
	}
	// A chain of joints along the loose part of a path. tag must be unique in the whole head of hair
	chain(tag, sp, n, o = {}) {
		const s0 = max(0, sp.sx - (o.back ?? 0.012));
		const L = sp.L - s0;
		if (o.what !== 'ear' && L > 0.12) n = max(n, Math.round(L / 0.07));
		const first = this.ids.length;
		const id = i => `hair:${tag}_${i}`;
		for (let i = 0; i <= n; i++) {
			this.bones.push({
				id: id(i),
				at: look(sp, clamp((s0 + (L * i) / n) / sp.L)).p,
				parent: i ? id(i - 1) : H('C_Head'),
			});
			if (i < n) this.ids.push(id(i));
		}
		this.springs.push({
			bones: [id(0)],
			stiff: o.stiff ?? 0.6,
			drag: 0.3,
			grav: o.grav ?? 0.3,
			what: o.what || 'hair',
			ride: { follow: o.follow ?? 0.75, firm: 2.2 },
			damp: o.damp ?? 0.75,
			bend: o.bend ?? 0.5,
			...(o.hz ? { hz: o.hz } : {}),
		});
		return { first, n, L, az: sp.az, back: sp.sx - s0 };
	}

	hold(C, d) {
		const x = clamp((d + C.back) / C.L) * C.n - 0.5;
		if (x <= -0.5) return [0, 1];
		if (x < 0) return [C.first, 0.5 + x, 0, 0.5 - x];
		const i = min(C.n - 1, Math.floor(x));
		const f = i >= C.n - 1 ? 0 : C.n > 5 ? x - i : smooth(0, 1, x - i);
		return f ? [C.first + i, 1 - f, C.first + i + 1, f] : [C.first + i, 1];
	}
	near(Cs, az) {
		if (!Cs?.length) return () => [0, 1];
		const l = Cs.map(c => [abs(wrap(c.az - az)), c]).sort((a, b) => a[0] - b[0]);
		const [da, a] = l[0];
		const [db, b] = l[1] || l[0];
		if (a === b || (da > db * 0.98 && !db)) return d => this.hold(a, d);
		const f =
			abs(a.az) > 90 &&
			abs(b.az) > 90 &&
			wrap(a.az) * wrap(b.az) < 0 &&
			abs(abs(wrap(a.az)) - 180) > 4 &&
			abs(abs(wrap(b.az)) - 180) > 4
				? 0
				: smooth(0.12, 0.88, da / (da + db || 1));
		return f < 0.02
			? d => this.hold(a, d)
			: d => {
					const p = this.hold(a, d);
					const q = this.hold(b, d);
					const o = [];
					for (let i = 0; i < p.length; i += 2) o.push(p[i], p[i + 1] * (1 - f));
					for (let i = 0; i < q.length; i += 2) o.push(q[i], q[i + 1] * f);
					return o;
				};
	}
	// One lock
	lock(sp, q) {
		return seen(this, 'lock', sp, q, () => this.lock0(sp, q));
	}
	lock0(sp, q) {
		const { G } = this;
		const nv = max(
			5,
			Math.round((q.nv || clamp(Math.round(4 + sp.L / 0.03), 7, 30)) * (1 - 0.09 * (G.o.lean || 0))),
		);
		const nu = q.cut === 2 ? 8 : min(q.nu || (q.w > 0.029 ? 6 : 4), G.o.lean ? 3 : 6);
		const ni = q.cut === 2 ? 8 : nu < 4 ? 1 : 2;
		const w0 = q.w * G.thick;
		const h0 = q.h ?? w0 * 0.46;
		const r0 = q.r0 ?? 0.35;
		const rise = q.riseM ? min(0.6, q.riseM / sp.L) : (q.rise ?? 0.35);
		const ts = (q.ts ?? 0.52) * (1 - 0.35 * max(0, G.spike)) + 0.12 * max(0, -G.spike);
		const tp = q.tp ?? 1.7;
		const e = q.e || 0;
		const reg = q.reg ?? this.reg;
		const inn = q.inn ?? reg;
		const no = q.id ?? this.no++;
		const noi = q.idi ?? no;
		const W = q.weigh || (() => [0, 1]);
		const nb = q.nb ?? 0.38;
		const c = G.c;
		const tw = q.twist || 0;
		const bend = q.bend ?? 1;
		const A = this.n;
		let B = 0;
		const rows = [];
		const hd = clamp((sp.sx + 0.035) / sp.L, 0, 1);
		const split = hd > 0.08 && hd < 0.46 ? hd : 0;
		const tOf = e0 =>
			split
				? e0 < 0.5
					? e0 * 2 * split
					: split + (1 - split) * (1 - (1 - (e0 - 0.5) * 2) ** 1.12)
				: 1 - (1 - e0) ** 1.12;
		let jAt = -1;
		if (q.rowAt > 0 && q.rowAt < 1) {
			let d = 9;
			for (let j = 1; j < nv; j++) {
				const x = abs(tOf(j / nv) - q.rowAt);
				if (x < d) {
					d = x;
					jAt = j;
				}
			}
		}
		/* one row moves exactly onto a colour edge */ for (let j = 0; j <= nv; j++) {
			const e0 = j / nv;
			const t = j === jAt ? q.rowAt : tOf(e0);
			const k = look(sp, t);
			const free = smooth(-0.01, 0.07, k.s - sp.sx);
			const x = clamp((t - ts) / (1 - ts));
			const wi = max(0.0004, w0 * lerp(r0, 1, smooth(0, rise, t)) * lerp(1, e, x ** tp));
			const h = h0 * lerp(0.55, 1, smooth(0, 0.25, t)) * (1 - x ** 2.6) + 0.0002;
			const cv = bend * lerp(1 / 0.118, 1 / 0.3, free) * 0.5;
			let { p, N, S, T } = k;
			if (tw) {
				const a = tw * (typeof q.tf === 'function' ? q.tf(t) : t);
				const C = cos(a);
				const Z = sin(a);
				const N2 = add([N[0] * C, N[1] * C, N[2] * C], S, Z);
				S = crs(T, N2);
				N = N2;
			}
			rows.push([t, p, N, S, wi, h, cv, W(k.s - sp.sx, t)]);
		}
		const mac =
			q.mac ||
			(p => {
				const v = sub(p, c);
				const f = v[1] < 0 ? max(0, 1 + v[1] / 0.09) : 1;
				return nrm([v[0], v[1] * f, v[2]]);
			});
		for (const [t, p, N, S, wi, h, cv, w] of rows) {
			const M = mac(p, t);
			const cu = q.cut ? smooth(0.62, 1, t) * w0 * 1.5 : 0;
			const Tn = cu ? crs(N, S) : null;
			for (let i = 0; i <= nu; i++) {
				const a = (i / nu) * 2 - 1;
				const u = cu ? cu * cutAt(q.cut, a, no) : 0;
				const x = a * wi;
				const z = h * (1 - abs(a) ** 1.8) - x * x * cv;
				const f = a * 1.15;
				const C = cos(f);
				const Z = sin(f);
				const n = nrm([
					lerp(N[0] * C + S[0] * Z, M[0], nb),
					lerp(N[1] * C + S[1] * Z, M[1], nb),
					lerp(N[2] * C + S[2] * Z, M[2], nb),
				]);
				this.v(
					u
						? [0, 1, 2].map(e => p[e] + S[e] * x + N[e] * z - Tn[e] * u)
						: [p[0] + S[0] * x + N[0] * z, p[1] + S[1] * x + N[1] * z, p[2] + S[2] * x + N[2] * z],
					n,
					reg + 0.02 + (0.96 * i) / nu,
					no + 0.005 + 0.99 * t,
					w,
				);
			}
		}
		B = this.n;
		for (const [t, p, N, S, wi, h, cv, w] of rows)
			for (let i = 0; i <= ni; i++) {
				const a = (i / ni) * 2 - 1;
				const u = q.cut ? smooth(0.62, 1, t) * w0 * 1.5 * cutAt(q.cut, a, no) : 0;
				const Tn = u ? crs(N, S) : null;
				const x = a * wi;
				const z = -h * (q.ih ?? 0.45) * (1 - a * a) - x * x * cv;
				const n = nrm([S[0] * a * 0.5 - N[0], S[1] * a * 0.5 - N[1], S[2] * a * 0.5 - N[2]]);
				this.v(
					u
						? [0, 1, 2].map(e => p[e] + S[e] * x + N[e] * z - Tn[e] * u)
						: [p[0] + S[0] * x + N[0] * z, p[1] + S[1] * x + N[1] * z, p[2] + S[2] * x + N[2] * z],
					n,
					inn + 0.02 + (0.96 * i) / ni,
					noi + 0.005 + 0.99 * t,
					w,
				);
			}
		const I = this.idx;
		for (let j = 0; j < nv; j++) {
			for (let i = 0; i < nu; i++) {
				const a = A + j * (nu + 1) + i;
				const b = a + 1;
				const d = a + nu + 1;
				const g = d + 1;
				I.push(a, b, g, a, g, d);
			}
			for (let i = 0; i < ni; i++) {
				const a = B + j * (ni + 1) + i;
				const b = a + 1;
				const d = a + ni + 1;
				const g = d + 1;
				I.push(a, g, b, a, d, g);
			}
		}
		this.locks.push([A, nv, nu, B, ni, q.edge]);
		return this;
	}

	chunked(fn, o = {}) {
		if (!this.G.o.slab || this.pool || WATCH) return fn();
		this.pool = [];
		try {
			fn();
		} finally {
			const L = this.pool;
			this.pool = null;
			this.weave(L, o);
		}
		return this;
	}
	weave(L, { round = 0, most = 4, fringe = 0 } = {}) {
		if (!L.length) return;
		const { G } = this;
		const slab = G.o.slab;
		const r = dice(L.length * 31 + this.reg * 7);
		const tip = l => l[0].P[l[0].P.length - 1];
		const mid = l => look(l[0], 0.5).p;
		const gap = (a, b) => hypot(...sub(mid(a), mid(b)));
		const sets = [];
		let set = [];
		let want = 0;
		L.forEach((l, i) => {
			const p = L[i - 1];
			const hi =
				i > 1 &&
				i < L.length - 1 &&
				fringe &&
				tip(p)[1] > tip(L[i - 2])[1] + 0.004 &&
				tip(p)[1] > tip(l)[1] + 0.004;
			if (
				!set.length ||
				hi ||
				set.length >= want ||
				gap(p, l) > 0.052 ||
				abs(p[0].L - l[0].L) > 0.06 ||
				hypot(...sub(tip(p), tip(l))) > 0.075 ||
				(p[1].reg ?? -1) !== (l[1].reg ?? -1)
			) {
				set = [];
				sets.push(set);
				want = 2 + Math.floor(r() * (most - 1) * (0.6 + 0.4 * slab) + 0.3);
			}
			set.push(l);
		});
		sets.forEach((s, k) => {
			const a = L.indexOf(s[0]);
			const near = i => {
				const n = L.length;
				const j = round ? (i + n) % n : i;
				const l = L[j];
				return l && n > 1 ? l : null;
			};
			this.sheet(s, near(a - 1), near(a + s.length), k);
		});
	}
	sheet(list, before, after, k) {
		{
			let f = 0;
			const all = [before, ...list, after].filter(Boolean);
			for (let i = 1; i < all.length; i++) {
				const m = look(all[i - 1][0], 0.5);
				const n = look(all[i][0], 0.5);
				f += Math.sign(dot(sub(n.p, m.p), m.S));
			}
			if (f < 0) {
				list = [...list].reverse();
				[before, after] = [after, before];
			}
		}
		const { G } = this;
		const c = G.c;
		const K = list.length;
		const nv = clamp(Math.round(5 + max(...list.map(l => l[0].L)) / 0.0125), 9, 44);
		const up = (k % 2) * 0.0026 + (k % 3 === 2 ? 0.0012 : 0);
		const A = this.n;
		const T = Array.from({ length: nv + 1 }, (_, j) => 1 - (1 - j / nv) ** 1.18);
		const cols = [-1, -0.45, 0, 0.45, 1];
		const macro = p => {
			const v = sub(p, c);
			const f = v[1] < 0 ? max(0, 1 + v[1] / 0.09) : 1;
			return nrm([v[0], v[1] * f, v[2]]);
		};
		const E = list.map(([sp, q]) => ({
			sp,
			q,
			w: q.w * G.thick,
			h: min(0.011, max(0.0035, (q.h ?? q.w * 0.42) * G.thick)),
			no: q.id ?? this.no++,
			blunt: (q.e || 0) > 0.3,
			W: q.weigh || (() => [0, 1]),
			mac: q.mac || macro,
			reg: q.reg ?? this.reg,
		}));
		const blend = (a, b) => {
			const m = new Map();
			for (const w of [a, b])
				for (let i = 0; i < w.length; i += 2) if (w[i + 1]) m.set(w[i], (m.get(w[i]) || 0) + w[i + 1] / 2);
			const l = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4);
			const s = l.reduce((x, y) => x + y[1], 0) || 1;
			return l.flatMap(([i, w]) => [i, w / s]);
		};
		const at = (l, t) => look(l[0], t);
		const cut = (e, a, inn) =>
			(inn ? (e.blunt ? 0.012 : 0.16) : e.blunt ? 0.1 : 0.34) * min(1, 0.055 / e.sp.L) * abs(a) ** 1.25;
		// the line between two locks (or the outer edge of the sheet), at the same share of both
		const line = (i, side, t) => {
			const e = E[i];
			const n = E[i + side];
			const me = at(list[i], t);
			if (n) {
				const o = at(list[i + side], t);
				const p = mixv(me.p, o.p, 0.5);
				if (!e.q.mac) {
					const v = sub(p, c);
					const l = hypot(...v) || 1;
					const want = (hypot(...sub(me.p, c)) + hypot(...sub(o.p, c))) / 2;
					if (p[1] > c[1] - 0.05) return add(c, v, want / l);
				}
				return p;
			}
			const o = side < 0 ? before : after;
			const x = clamp((t - (e.blunt ? 0.8 : 0.5)) / (e.blunt ? 0.2 : 0.5));
			const full = e.w * lerp(0.5, 1, smooth(0, 0.3, t)) * 1.35;
			const d = o ? hypot(...sub(at(o, t).p, me.p)) : 9;
			const wide = d < 0.058 ? max(full, d * 0.72) : full;
			const w = wide * lerp(1, e.blunt ? 0.5 : 0.06, x ** 1.5);
			return add(
				add(me.p, me.S, side * w),
				me.N,
				-w * w * (list.length > 1 ? 4.2 : 2.6) * (1 - 0.5 * x) - (d < 0.058 ? 0.0022 : 0),
			);
		};
		const row = (i, a, t0) => {
			const e = E[i];
			const t = t0 * (1 - cut(e, a, a && E[i + Math.sign(a)]) * smooth(0.3, 1, t0));
			const m = at(list[i], t);
			const end = 1 - smooth(0.8, 1, t0) * 0.9;
			const b = abs(a);
			const inner = a && E[i + Math.sign(a)];
			const h = e.h * end * lerp(0.6, 1, smooth(0, 0.25, t0));
			let p = m.p;
			if (a) p = b === 1 ? line(i, Math.sign(a), t) : mixv(m.p, line(i, Math.sign(a), t), b * 0.94);
			p = add(
				p,
				m.N,
				up * smooth(0.05, 0.3, t0) +
					h * (b === 1 ? (inner ? 0.52 : -0.05) : 1 - b * b * (inner ? 0.3 : 0.55)),
			);
			return { p, m, t, e, b, inner };
		};
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i < K; i++) {
				const wi = E[i].W(at(list[i], T[j]).s - E[i].sp.sx, T[j]);
				for (const a of cols) {
					const q = row(i, a, T[j]);
					const { e, m, inner, b } = q;
					const f = a * (b === 1 && !inner ? 1.0 : inner ? 0.3 : 0.5);
					const C = cos(f);
					const Z = sin(f);
					const M = e.mac(q.p, q.t);
					const nb = 0.5;
					const w =
						b === 1 && inner
							? blend(wi, inner.W(at(list[i + Math.sign(a)], T[j]).s - inner.sp.sx, T[j]))
							: wi;
					this.v(
						q.p,
						nrm([0, 1, 2].map(x => lerp(m.N[x] * C + m.S[x] * Z, M[x], nb))),
						e.reg + 0.02 + (0.96 * (i + (a + 1) / 2)) / K,
						E[0].no + 0.005 + 0.99 * T[j],
						w,
					);
				}
			}
		const nu = K * 5 - 1;
		const B = this.n;
		const ni = K * 2;
		for (let j = 0; j <= nv; j++)
			for (let x = 0; x <= ni; x++) {
				const i = min(K - 1, x >> 1);
				const a = x - i * 2 - 1;
				const q = row(i, a, T[j]);
				const e = q.e;
				const rim = x === 0 || x === ni;
				const wi = e.W(at(list[i], T[j]).s - e.sp.sx, T[j]);
				const w =
					!rim && a && E[i + a] ? blend(wi, E[i + a].W(at(list[i + a], T[j]).s - E[i + a].sp.sx, T[j])) : wi;
				const p = rim ? q.p : add(q.p, q.m.N, -(e.h * 0.9 + 0.0008) * (1 - smooth(0.8, 1, T[j]) * 0.95));
				this.v(
					p,
					nrm([0, 1, 2].map(d => q.m.S[d] * a * 0.3 - q.m.N[d])),
					(e.q.inn ?? 4) + 0.02 + 0.48 * (a + 1),
					e.no + 0.005 + 0.99 * T[j],
					w,
				);
			}
		const I = this.idx;
		for (let j = 0; j < nv; j++) {
			for (let i = 0; i < nu; i++) {
				if (i % 5 === 4) continue;
				const a = A + j * (nu + 1) + i;
				const b = a + 1;
				const d = a + nu + 1;
				const g = d + 1;
				I.push(a, b, g, a, g, d);
			}
			for (let i = 0; i < ni; i++) {
				const a = B + j * (ni + 1) + i;
				const b = a + 1;
				const d = a + ni + 1;
				const g = d + 1;
				I.push(a, g, b, a, d, g);
			}
		}
		this.locks.push([A, nv, nu, B, ni, list[0][1].edge]);
	}

	cap(o = {}) {
		const { G } = this;
		const AZ = SCALP;
		const nu = AZ.length - 1;
		const nv = 9;
		const lift = o.lift ?? 0.012;
		const edge = o.edge || hairline(0, smooth(1.3, 2, G.k));
		const reg = o.reg ?? 0;
		const no = o.no ?? 0;
		const A = this.n;
		const cr = o.crown || [180, 69];
		const top = dir(...cr);
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i <= nu; i++) {
				const az = AZ[i];
				const v = j / nv;
				const e = dir(az, edge(wrap(az)));
				const face = smooth(96, 70, abs(wrap(az)));
				const om = Math.acos(clamp(dot(top, e), -1, 1));
				const so = sin(om) || 1;
				const d = nrm(
					add(
						[
							(top[0] * sin((1 - v) * om)) / so,
							(top[1] * sin((1 - v) * om)) / so,
							(top[2] * sin((1 - v) * om)) / so,
						],
						e,
						sin(v * om) / so,
					),
				);
				const g = o.groove ?? 0.0011;
				const away = (v * om) / RAD;
				const l =
					(lift >= 0.01 && G.o.dome ? 0.007 * (1 - smooth(0.16, 0.5, v)) : 0) +
					(G.o.shell
						? 0.0125 * G.o.shell * (1 - smooth(26, 52, away)) -
							0.0045 *
								smooth(12, 26, away) *
								CUTS.reduce((m, c) => max(m, 1 - smooth(1.5, 6, abs(wrap(az - c - (52 - away) * 0.5)))), 0)
						: 0) +
					(v > 0.999
						? -0.004
						: lift *
							lerp(G.V, 1, face * smooth(0.5, 0.8, v)) *
							lerp(1, lerp(0.55, 0.3, face), smooth(lerp(0.72, 0.6, face), 0.94, v))) +
					g * cos(az * RAD * 18) * sin(PI * clamp(v * 1.05));
				const p = add(G.c, d, G.K.R(d) * (o.flat ? 1 : 1) + l);
				const tri = abs((i % 4) / 2 - 1);
				this.v(p, d, reg + 0.02 + 0.96 * tri, no + 0.005 + 0.99 * v, [0, 1]);
			}
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = A + j * (nu + 1) + i;
				const b = a + 1;
				const d = a + nu + 1;
				const g = d + 1;
				this.idx.push(a, d, g, a, g, b);
			}
		return this;
	}
	// Two things worked out per lock once all are placed
	halves() {
		const c = this.G.c;
		const at = (this.G.o.splitAt || 0) * 0.06;
		const own = new Uint32Array(this.n).fill(64 + 128 * 15 + 2048 * 7);
		const L = this.locks.map(([A, nv, nu]) => {
			const m = j => (A + j * (nu + 1) + (nu >> 1)) * 3;
			const a = m(0);
			const b = m(nv);
			const h = m(Math.round(nv * 0.45));
			return {
				y0: this.pos[a + 1],
				y1: this.pos[b + 1],
				az: atan2(this.pos[b] - c[0], this.pos[b + 2] - c[2]) / RAD,
				right: this.pos[h] < at,
			};
		});
		const top = max(...L.map(l => l.y0), c[1]);
		const least = min(...L.map((l, i) => (this.locks[i][5] === undefined ? l.y1 : 9)), top - 0.05);
		this.locks.forEach(([A, nv, nu, B, ni, edge, k = 1], i) => {
			const l = L[i];
			let near = 15;
			let span = 7.5;
			if (edge === 0) {
				near = 0;
				span = 0;
			} else if (edge !== 1) {
				let low = l.y1;
				L.forEach((o, j) => {
					if (this.locks[j][5] === undefined && o.y1 < low && abs(wrap(o.az - l.az)) < 38) low = o.y1;
				});
				const H = max(0.075, top - low);
				near = clamp(1 - (l.y1 - low) / H) * smooth(0.15, 0.45, (top - l.y1) / max(0.05, top - least)) * 15;
				span = clamp((max(0, l.y0 - l.y1) / H) * k, 0, 2) * 7.5;
			}
			const v = (l.right ? 32 : 0) + 128 * Math.round(near) + 2048 * Math.round(span);
			own.fill(v, A, A + (nv + 1) * (nu + 1));
			if (ni > 0) own.fill(v, B, B + (nv + 1) * (ni + 1));
		});
		for (let i = 0; i < this.n; i++) this.uv[i * 2] += own[i];
	}

	girths() {
		const at = new Map(this.bones.map((b, i) => [b.id, i]));
		const D = this.ids.map(() => []);
		const seg = this.ids.map(id => {
			const i = at.get(id);
			return i === undefined ? null : [this.bones[i].at, this.bones[i + 1].at];
		});
		const c = this.G.c;
		for (let v = 0; v < this.n; v++) {
			let k = 0;
			for (let j = 1; j < 4; j++) if (this.sw[v * 4 + j] > this.sw[v * 4 + k]) k = j;
			const g = seg[this.si[v * 4 + k]];
			if (!g || this.sw[v * 4 + k] < 0.5) continue;
			const p = [0, 1, 2].map(i => this.pos[v * 3 + i]);
			const d = sub(g[1], g[0]);
			const t = clamp(dot(sub(p, g[0]), d) / (dot(d, d) || 1));
			const q = add(g[0], d, t);
			const o = nrm([q[0] - c[0], 0, q[2] - c[2]]);
			D[this.si[v * 4 + k]].push(-dot(sub(p, q), o));
		}
		const T = D.map(l =>
			l.length ? clamp(l.sort((a, b) => a - b)[Math.floor(l.length * 0.85)], 0.004, 0.045) : 0.008,
		);
		for (const S of this.springs) {
			const i = this.ids.indexOf(S.bones[0]);
			if (i < 0) continue;
			const o = [];
			for (
				let k = i;
				k < this.ids.length && (k === i || this.bones[at.get(this.ids[k])].parent === this.ids[k - 1]);
				k++
			)
				o.push(+T[k].toFixed(4));
			S.thick = o;
		}
	}

	leash() {
		const { c, K } = this.G;
		const rim = this.G.o.rim;
		const side = p => atan2(p[0] / rim.r.x, (p[2] - c[2] + 0.006) / rim.r.z);
		const below = (p, d = 0) => rim.y0(side(p) + d) - 0.018 - (p[1] - c[1]);
		const held = p => !!rim && below(p) < 0;
		const away = p => {
			let m = 9;
			for (let d = -0.7; d < 0.71; d += 0.1) m = min(m, hypot(max(0, below(p, d)), d * 0.13));
			return m;
		};
		const free = p => (rim ? min(off(p), away(p) * 1.5) : off(p));
		const off = p => {
			const v = sub(p, c);
			const r = hypot(...v) || 1;
			return max(0, r - K.R(v.map(x => x / r)) - 0.02);
		};
		const reach = {};
		let id = '';
		let run = 0;
		let was = null;
		for (const b of this.bones) {
			const t = b.id.replace(/_\d+$/, '');
			run = held(b.at) ? 0 : t === id ? run + hypot(...sub(b.at, was)) : free(b.at);
			id = t;
			was = b.at;
			reach[b.id] = run;
		}
		for (const l of this.locks) {
			const k = (l[0] + (l[2] >> 1)) * 3;
			l[6] ??= 1;
			l[7] = free([this.pos[k], this.pos[k + 1], this.pos[k + 2]]);
			l[8] = -1;
			if (rim) this.tuck(l, held, rim);
		}
		if (rim && rim.r.y < 0.19) {
			this.free = new Float32Array(this.n);
			for (let v = 0; v < this.n; v++) {
				const p = [this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]];
				this.free[v] = held(p) ? 0 : smooth(0, 0.12, away(p));
			}
		}
		return reach;
	}
	// Under a hat: l[8] is the last slice the rim still covers
	tuck(l, held, rim) {
		const [A, nv, nu, B, ni] = l;
		const mid = j => {
			const v = (A + j * (nu + 1) + (nu >> 1)) * 3;
			return [this.pos[v], this.pos[v + 1], this.pos[v + 2]];
		};
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i <= nu; i++) {
				const v = (A + j * (nu + 1) + i) * 3;
				if (held([this.pos[v], this.pos[v + 1], this.pos[v + 2]])) {
					l[8] = j;
					break;
				}
			}
		if (l[8] < 0 || rim.r.y >= 0.19) return;
		let run = 0;
		let left = 0;
		for (let j = l[8] + 1; j <= nv; j++) left += hypot(...sub(mid(j), mid(j - 1)));
		const ease = clamp(left * 0.6, 0.04, 0.12);
		for (let j = 0; j <= nv; j++) {
			if (j > l[8]) run += hypot(...sub(mid(j), mid(j - 1)));
			const k = j <= l[8] ? 0 : smooth(0, max(ease, 0.059), run);
			const w = 1 - smooth(0.016, 0.058, run);
			if (k === 1) break;
			for (const [a, m] of ni > 0
				? [
						[A, nu],
						[B, ni],
					]
				: [[A, nu]])
				for (let i = 0; i <= m; i++) {
					const v = (a + j * (m + 1) + i) * 4;
					if (w && !this.G.o.surface) this.inside((a + j * (m + 1) + i) * 3, rim, w);
					let rest = 1;
					let h = -1;
					for (let q = 0; q < 4; q++) {
						if (this.si[v + q]) {
							this.sw[v + q] *= k;
							rest -= this.sw[v + q];
						} else h = q;
					}
					if (h < 0) {
						h = 0;
						for (let q = 1; q < 4; q++) if (this.sw[v + q] < this.sw[v + h]) h = q;
						rest += this.sw[v + h];
						this.si[v + h] = 0;
					}
					for (let q = 0; q < 4; q++) if (!this.si[v + q]) this.sw[v + q] = 0;
					this.sw[v + h] = rest;
				}
		}
	}

	inside(v, { y0, r, k }, w) {
		const { c, K } = this.G;
		const x = this.pos[v] - c[0];
		const z = this.pos[v + 2] - c[2] + 0.006;
		const y = max(this.pos[v + 1] - c[1], y0(atan2(x / r.x, z / r.z)) - 0.018);
		const most = (k - 0.07) * sqrt(max(0.05, 1 - (y / r.y) ** 2));
		const l = hypot(x / r.x, z / r.z);
		if (l <= most) return;
		let q = lerp(1, most / l, w);
		const h = this.pos[v + 1] - c[1];
		const far = q => {
			const X = x * q;
			const Z = z * q - 0.006;
			const r = hypot(X, h, Z) || 1;
			return r - K.R([X / r, h / r, Z / r]);
		};
		const full = far(1);
		const least = min(full, 0.004 + max(0, full) * 0.35);
		if (far(q) < least) {
			let lo = q;
			let hi = 1;
			for (let i = 0; i < 7; i++) {
				const m = (lo + hi) / 2;
				if (far(m) < least) lo = m;
				else hi = m;
			}
			q = hi;
		}
		this.pos[v] = c[0] + x * q;
		this.pos[v + 2] = c[2] - 0.006 + z * q;
	}
	// joints that nothing hangs on any more
	prune() {
		const on = new Set();
		for (let i = 0; i < this.si.length; i++)
			if (this.sw[i] > 0) on.add(this.ids[this.si[i]]?.replace(/_\d+$/, ''));
		this.springs = this.springs.filter(s => on.has(s.bones[0].replace(/_\d+$/, '')));
		this.bones = this.bones.filter(b => on.has(b.id.replace(/_\d+$/, '')));
		const keep = this.ids.map(id => id === H('C_Head') || on.has(id.replace(/_\d+$/, '')));
		const to = [];
		let n = 0;
		keep.forEach((k, i) => {
			to[i] = k ? n++ : 0;
		});
		this.ids = this.ids.filter((_, i) => keep[i]);
		this.si = this.si.map(i => to[i]);
	}
	piece(more = {}) {
		if (WATCH?.base) this.prune();
		this.halves();
		this.girths();
		const reach = this.leash();
		return {
			name: 'mane_HAIR',
			key: 'mane',
			kind: 'hair',
			n: this.n,
			pos: Float32Array.from(this.pos),
			nor: Float32Array.from(this.nor),
			uv: Float32Array.from(this.uv),
			idx: this.idx,
			si: Uint16Array.from(this.si),
			sw: Float32Array.from(this.sw),
			ids: this.ids,
			morphs: [],
			map: null,
			alpha: 'OPAQUE',
			gear: 1,
			layer: 99,
			space: 'head',
			addBones: this.bones,
			springs: this.springs,
			rows: this.locks,
			reach,
			free: this.free,
			settle: drape,
			keep: 0,
			look: { design: PAINT, key: 'mane', dyeing: false },
			...more,
		};
	}
}
// Height of the hairline by direction: forehead, temple, above the ear, behind it, nape
const LINE = [
	[0, 12.5],
	[10, 12.5],
	[20, 11],
	[30, 7.5],
	[40, 2],
	[50, -4],
	[57, -9],
	[65, -9],
	[72, -25],
	[77, -23],
	[83, -9],
	[90, -5],
	[99, -8],
	[107, -19],
	[115, -32],
	[130, -40],
	[152, -45],
	[180, -50],
];
const lineAt = a => {
	let i = 0;
	while (i < LINE.length - 2 && a > LINE[i + 1][0]) i++;
	return lerp(LINE[i][1], LINE[i + 1][1], clamp((a - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0])));
};
// hairline(0, 0)(angle) gives the height in degrees; both angles are seen from frame(B).c in face.js
export const hairline =
	(up = 0, low = 0) =>
	a => {
		a = abs(a);
		const m = (lineAt(abs(a - 2.5)) + lineAt(a) * 2 + lineAt(min(180, a + 2.5))) / 4;
		return m - 3 * low * smooth(62, 34, a) + up;
	};

const worn = new WeakMap();
const DR = { dy: 0.015, dx: 0.012, nx: 20, ny: 80 };
function figure(list, J) {
	let W = worn.get(list);
	if (W) return W;
	const { dy, dx, nx, ny } = DR;
	const neck = J[H('C_Neck')];
	const sh = J[H('L_UpperArm')];
	const ch = J[H('C_UpperChest')];
	const hip = J[H('C_Hips')];
	const y0 = neck[1] + 0.1 - dy * (ny - 1);
	const F = new Float32Array(nx * ny).fill(-9);
	const B = new Float32Array(nx * ny).fill(9);
	const put = (x, y, z0, z1) => {
		const i = Math.round(abs(x) / dx);
		const j = Math.round((y - y0) / dy);
		if (i >= nx || j < 0 || j >= ny) return;
		const k = j * nx + i;
		if (F1) {
			if (F1[k] < -5) return;
			z0 = max(z0, B1[k] - 0.04);
			z1 = min(z1, F1[k] + 0.04);
		}
		if (z0 < B[k]) B[k] = z0;
		if (z1 > F[k]) F[k] = z1;
	};

	const late = q => !!q.settle && !q.settled;
	let F1 = null;
	let B1 = null;
	for (const q of [...list.filter(q => !late(q)), ...list.filter(late)]) {
		if (
			q.space === 'head' ||
			!(q.kind === 'skin' || (q.kind === 'cloth' && /^(top|outer|neck|cape|body)$/.test(q.key)))
		)
			continue;
		if (late(q) && !F1) {
			F1 = F.slice();
			B1 = B.slice();
		}
		const X = q.pos;
		const I = q.idx;
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t] * 3;
			const b = I[t + 1] * 3;
			const c = I[t + 2] * 3;
			if (X[a + 1] < y0 || X[a + 1] > neck[1] + 0.11) continue;
			put(X[a], X[a + 1], X[a + 2], X[a + 2]);
			put(X[b], X[b + 1], X[b + 2], X[b + 2]);
			put(X[c], X[c + 1], X[c + 2], X[c + 2]);
			put(
				(X[a] + X[b] + X[c]) / 3,
				(X[a + 1] + X[b + 1] + X[c + 1]) / 3,
				(X[a + 2] + X[b + 2] + X[c + 2]) / 3,
				(X[a + 2] + X[b + 2] + X[c + 2]) / 3,
			);
		}
	}
	const span = (y, x1) => {
		let f = -9;
		let b = 9;
		for (let j = 0; j < ny; j++)
			if (abs(y0 + j * dy - y) < 0.03)
				for (let i = 0; i * dx < x1; i++) {
					f = max(f, F[j * nx + i]);
					b = min(b, B[j * nx + i]);
				}
		return f > -5 && b < 5 ? [f, b] : null;
	};

	const caps = [];
	const tube = (x0, x1, ya, yb, r, zc) => caps.push([x0, x1, ya, yb, r, zc]);
	const c = span(ch[1] + 0.035, 0.07);
	const n = span(neck[1] + 0.03, 0.05);
	const h = span((ch[1] + hip[1]) / 2, 0.07);
	if (c) tube(0, 0.055, ch[1] + 0.035, ch[1] + 0.035, (c[0] - c[1]) / 2, (c[0] + c[1]) / 2);
	if (n) tube(0, 0, neck[1] - 0.01, neck[1] + 0.05, min(0.085, (n[0] - n[1]) / 2), (n[0] + n[1]) / 2);
	if (h) tube(0, 0, hip[1] + 0.02, lerp(hip[1], ch[1], 0.75), (h[0] - h[1]) / 2, (h[0] + h[1]) / 2);
	const s = span(sh[1], sh[0] + 0.06);
	if (s) {
		let r = 0;
		for (let i = Math.ceil((sh[0] + 0.02) / dx); i < nx; i++)
			for (let j = 0; j < ny; j++)
				if (abs(y0 + j * dy - sh[1]) < 0.03 && F[j * nx + i] > -5)
					r = max(r, (F[j * nx + i] - B[j * nx + i]) / 2);
		r = clamp(r, 0.046, 0.085);
		tube(sh[0], sh[0] + 0.02, sh[1] - 0.24, sh[1], r, sh[2] - 0.014);
	}
	for (let j = 0; j < ny; j++)
		for (let i = 0; i < nx; i++) {
			const x = i * dx;
			const y = y0 + j * dy;
			const k = j * nx + i;
			for (const [x0, x1, ya, yb, r, zc] of caps) {
				const ex = max(0, x0 - x, x - x1);
				const ey = max(0, ya - y, y - yb);
				const q = r * r - ex * ex - ey * ey;
				if (q <= 0) continue;
				const d = sqrt(q);
				F[k] = max(F[k], zc + d);
				B[k] = min(B[k], zc - d);
			}
		}
	// hair starts to lean away well above, and returns slowly below
	const F2 = F.slice();
	for (let j = 1; j < ny; j++)
		for (let i = 0; i < nx; i++) {
			const k = j * nx + i;
			B[k] = min(B[k], B[k - nx] + dy * 0.55);
			for (let d = 1; d <= min(j, 26); d++)
				F[k] = max(F[k], F2[k - d * nx] - 0.34 * min(d * dy, 0.045) - 0.9 * max(0, d * dy - 0.045));
		}
	for (let j = ny - 2; j >= 0; j--)
		for (let i = 0; i < nx; i++) {
			const k = j * nx + i;
			B[k] = min(B[k], B[k + nx] + dy * 0.22);
			F[k] = max(F[k], F[k + nx] - dy * 0.4);
		}
	for (let q = 0; q < 2; q++)
		for (const T of [B, F]) {
			const C = T.slice();
			const m = T === B ? min : max;
			for (let j = 0; j < ny; j++)
				for (let i = 1; i < nx - 1; i++) {
					const k = j * nx + i;
					if (abs(C[k - 1]) < 5 && abs(C[k + 1]) < 5) T[k] = m(C[k], (C[k - 1] + C[k] * 2 + C[k + 1]) / 4);
				}
		}
	const at = (T, x, y) => {
		const u = min(nx - 1.001, abs(x) / dx);
		const v = (y - y0) / dy;
		if (v < 0 || v > ny - 1.001) return null;
		const i = Math.floor(u);
		const j = Math.floor(v);
		const k = j * nx + i;
		if (abs(T[k]) > 5 || abs(T[k + 1]) > 5 || abs(T[k + nx]) > 5 || abs(T[k + nx + 1]) > 5) return null;
		return lerp(lerp(T[k], T[k + 1], u - i), lerp(T[k + nx], T[k + nx + 1], u - i), v - j);
	};
	W = {
		back: (x, y) => at(B, x, y),
		front: (x, y) => at(F, x, y),
		z: (neck[2] + ch[2]) / 2,
		top: neck[1] + 0.09,
	};
	worn.set(list, W);
	return W;
}
function drape(p, list, J) {
	if (!p.rows || !J[H('C_Neck')]) return;
	const W = figure(list, J);
	const X = p.pos;
	const chains = new Map();
	const side = new Map();
	const need = (x, y, z, s, gap) => {
		if (y > W.top) return 0;
		const q = s > 0 ? W.front(x, y) : W.back(x, y);
		if (q === null) return 0;
		const d = q + s * gap - z;
		return d * s > 0 ? d : 0;
	};
	for (const b of p.addBones || []) {
		const t = b.id.replace(/_\d+$/, '');
		(chains.get(t) || chains.set(t, []).get(t)).push(b.id);
	}
	for (const [t, ids] of chains) {
		let z = 0;
		let n = 0;
		for (const id of ids)
			if (J[id][1] < W.top) {
				z += J[id][2];
				n++;
			}
		side.set(t, n ? (z / n > W.z + 0.005 ? 1 : -1) : 0);
	}
	// pushes run smoothly along a strand: a row never jumps away from its neighbours
	const even = (D, S) => {
		for (let i = D.length - 2; i >= 0; i--)
			D[i] = Math.sign(D[i + 1] || D[i]) * max(abs(D[i]), abs(D[i + 1]) - S[i] * 0.6);
		for (let i = 1; i < D.length; i++)
			D[i] = Math.sign(D[i - 1] || D[i]) * max(abs(D[i]), abs(D[i - 1]) - S[i - 1] * 0.3);
		for (let q = 0; q < 2; q++)
			for (let i = 1; i < D.length - 1; i++)
				D[i] =
					Math.sign(D[i] || D[i + 1] || D[i - 1]) *
					max(abs(D[i]) * 0.92, (abs(D[i - 1]) + abs(D[i]) * 2 + abs(D[i + 1])) / 4);
	};

	const most = s => s * (0.3 + 0.5 * smooth(0.08, 0.25, s));
	const hold = (d, s) => Math.sign(d) * min(abs(d), most(s));
	for (const [t, ids] of chains) {
		const s = side.get(t);
		if (!s) continue;
		const D = ids.map(id => need(J[id][0], J[id][1], J[id][2], s, s > 0 ? 0.02 : 0.018));
		if (!D.some(Boolean)) continue;
		even(
			D,
			ids.slice(1).map((id, i) => hypot(...sub(J[id], J[ids[i]]))),
		);
		D[0] *= 0.35;
		ids.forEach((id, i) => {
			D[i] = hold(D[i], p.reach?.[id] ?? 1);
			J[id] = [J[id][0], J[id][1], J[id][2] + D[i]];
		});
	}
	const tagOf = i => {
		let w = 0;
		let g = 0;
		for (let c = 0; c < 4; c++)
			if (p.sw[i * 4 + c] > w && p.si[i * 4 + c]) {
				w = p.sw[i * 4 + c];
				g = p.si[i * 4 + c];
			}
		return g ? p.ids[g].replace(/_\d+$/, '') : null;
	};
	for (const [A, nv, nu, B, ni, , , from = 0, cover = -1] of p.rows) {
		const end = A + nv * (nu + 1);
		const t = tagOf(end + (nu >> 1));
		if (X[end * 3 + 1] > W.top && X[A * 3 + 1] > W.top) continue;
		const s = side.get(t) || (X[end * 3 + 2] > W.z ? 1 : -1);
		const D = [];
		const S = [];
		for (let j = 0; j <= nv; j++) {
			let d = 0;
			for (let i = 0; i <= nu; i++) {
				const k = (A + j * (nu + 1) + i) * 3;
				const q = need(X[k], X[k + 1], X[k + 2], s, s > 0 ? 0.009 : 0.005);
				if (abs(q) > abs(d)) d = q;
			}
			D.push(d);
			if (j) {
				const a = (A + (j - 1) * (nu + 1)) * 3;
				const b = (A + j * (nu + 1)) * 3;
				S.push(hypot(X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]));
			}
		}
		if (!D.some(Boolean)) continue;
		even(D, S);
		for (let j = 0, run = from; j <= nv; j++) {
			if (j) run += S[j - 1] * (cover < 0 ? 1 : 1.5);
			if (j <= cover) run = 0;
			D[j] = hold(D[j], run);
		}
		for (let q = 0; q < 3; q++)
			for (let j = 1, a = D[0]; j < nv; j++) {
				const b = D[j];
				D[j] = j <= cover ? 0 : (a + b * 2 + D[j + 1]) / 4;
				a = b;
			}
		for (let j = 0; j <= nv; j++) {
			if (!D[j]) continue;
			for (let i = 0; i <= nu; i++) X[(A + j * (nu + 1) + i) * 3 + 2] += D[j];
			for (let i = 0; i <= ni; i++) X[(B + j * (ni + 1) + i) * 3 + 2] += D[j];
		}
	}
}

// colour uC: main, tips, streak and ties, inner, fringe, extras
export const PAINT = `{ float r0 = floor(vG + .001), fq = floor(r0 / 32.), flag = mod(fq, 4.), ri = r0 - fq * 32., near = mod(floor(r0 / 128.), 16.) / 15., span = floor(r0 / 2048.) / 7.5, sx = fract(vMapUv.x), yy = vMapUv.y, rope = step(9.5, ri) * step(ri, 12.5), id = floor(yy / mix(1., 64., rope)), sv = mix(fract(yy), 1. - (63. - mod(yy, 64.)) / 40., rope), rn = n1(id * 1.73 + .37), loose = step(.5, id), sp2 = step(.5, uDec.w), rightHalf = sp2 * (flag > 1.5 ? step(R.x, (fract(uDec.w) / .9 - .5) * .12) : flag), lay = ri > 8.5 && ri < 12.5 ? (id > 599.5 ? 0. : id > 179.5 ? 3. : id > 60.5 && id < 120.5 ? 1. : 0.) : ri; float b2 = floor(uDec.w) - 1.; vec3 second = toL(vec3(floor(b2 / 4096.), mod(floor(b2 / 64.), 64.), mod(b2, 64.)) / 63.), k = lay == 1. ? uC[4] : lay == 3. ? uC[5] : uC[0], dk = vec3(.70, .58, .72), R0 = R; k = mix(k, second, rightHalf);
  vec3 h0 = vec3(0., uEye.y + .028, uEye.z - .078), hq = R - h0; float hl = length(hq); R = h0 + hq * (min(hl, mix(.120, hl, smoothstep(.165, .190, hl))) / hl); { float own = step(.1, fract(uDec.y)) * loose * step(ri, 23.5) * (1. - rope), ex = abs(sx - .5) * 2.; R.y += loose * step(ri, 8.5) * ((rn - .5) * .015 + (ex - .5) * .0065) * (1. - own) + own * ((rn - .5) * .026 + ex * ex * .020 - .005); R.y -= own * step(.66, n1(id * 5.31 + 2.7)) * .060; } // own: opened hair, each lock has its own short arc of light, and every third none // the ring of light is looked up on the skull, so full hair keeps it whole
  float wild = step(23.5, ri); if (ri > 15.5 && wild < .5) { float b = id + (ri - 16.) * 32768.; k = toL(vec3(floor(b / 4096.), mod(floor(b / 64.), 64.), mod(b, 64.)) / 63.); loose = 1.; } else if (ri == 7. || ri == 5.) k = uC[2]; else if (ri == 13.) k = uC[1]; else if (ri == 4. && uDec.y > .5 || ri == 8. && uDec.y > 1.5) k = uC[3]; else k = mix(k, uC[1], loose * step(.001, uDec.x) * smoothstep(1. - uDec.x * .66, 1. - uDec.x * .30, near - (1. - sv) * span + (rn - .5) * .05));
  if (ri == 0. && loose < .5) { vec3 q0 = R0 - h0; k *= mix(vec3(1.), dk * .92, smoothstep(.035, .075, q0.z) * smoothstep(.088, .060, q0.y)); } vec3 up = min(k * 1.16 + .035, vec3(1.)), Vd = normalize(cameraPosition - vW), dull = h0 + normalize(vec3(-dot(Vd, uHR), .35, -dot(Vd, uHF))) * .10;
  if (wild > .5) { float ow = id > 599.5 ? 0. : id > 179.5 ? 3. : id > 60.5 && id < 120.5 ? 1. : 0.; vec3 m = mix(ow == 3. ? uC[5] : ow == 1. ? uC[4] : uC[0], second, rightHalf); float x = abs(sx - .5) * 2., fw = fwidth(sx); k = m * (1. + (rn - .5) * .12);
    if (ri == 24.) { k = mix(k, uC[1], smoothstep(.55, .92, sv + (rn - .5) * .10)); float ba = abs(fract((sv * 13. + x * 1.6) + rn) - .5); k *= mix(vec3(1.), dk, smoothstep(.10, .02, ba) * .55 * (1. - smoothstep(.10, .30, fw))); k = mix(k, min(k * 1.25 + .05, vec3(1.)), smoothstep(.10, .04, x)); k *= mix(dk, vec3(1.), smoothstep(0., .22, sv)); }
    else if (ri == 25.) { float ve = abs(fract(sv * 6. - x * .9) - .5); k = mix(k, uC[1], .55 * smoothstep(.30, 1., sv)); k = mix(k, min(k * 1.30 + .04, vec3(1.)), max(smoothstep(.09, .03, x), smoothstep(.07, .02, ve) * smoothstep(.95, .5, x) * .7 * (1. - smoothstep(.10, .30, fw)))); k *= mix(dk, vec3(1.), smoothstep(1., .86, x)); }
    else if (ri == 26.) { float un = smoothstep(.10, .22, abs(sx - .25)); k = mix(k, uC[1], smoothstep(.45, 1., sv) * .8); vec2 q = vec2((fract(sx * 2. + .5) - .5) * 1.5, fract(sv * 11.) - .5); float cup = smoothstep(.32, .26, length(q)) * smoothstep(.62, .68, sx) * smoothstep(.88, .82, sx) * smoothstep(.97, .85, sv); k = mix(k, min(uC[3] * 1.05 + .05, vec3(1.)), cup); k = mix(k, up, (1. - un) * .5); gl = max(gl, .5); }
    else if (ri == 27.) { float h = clamp(sv + (rn - .5) * .16, 0., 1.); k = mix(min(m * 1.5 + .12, vec3(1.)), m, smoothstep(.02, .38, h)); k = mix(k, uC[1], smoothstep(.40, .88, h)); k = mix(k, min(k * 1.35 + .10, vec3(1.)), smoothstep(.45, .10, x) * smoothstep(.9, .3, h) * .7); }
    else { k = mix(m, uC[1], step(1. - uDec.x * .55, rn) * step(.001, uDec.x)); k *= .92 + .16 * n1(id * 3.1); } if (ri != 27.) R = ri == 26. ? R : dull; }
  else if (ri == 6. || ri == 14.) { float g = n1(floor(R.x * 1500.) + floor(R.y * 1500.) * 57. + floor(R.z * 1500.) * 113.); k *= .90 + .16 * g; if (ri == 14.) k *= vec3(.60, .52, .64); R = dull; }
  else if (ri == 9.) { vec3 g = R0 * 78., i = floor(g), f = fract(g) - .5; float h = fract(sin(dot(i, vec3(12.99, 78.23, 37.72))) * 43758.5), an = h * 6.283, fd = 1. - smoothstep(.20, .60, length(fwidth(g))); vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * (f.xy + f.z * .7); R = dull; float d = length(q), sw = fract(d * 2.4 + atan(q.y, q.x) / 6.2832 + h), cu = smoothstep(.30, .18, abs(sw - .5)) * smoothstep(.60, .42, d);
    k = mix(k, up, smoothstep(.50, .95, sx) * .60); k *= mix(mix(dk, vec3(1.), .25), vec3(1.), smoothstep(.0, .34, sx)); k *= mix(vec3(1.), dk, cu * .42 * fd); k = mix(k, up, smoothstep(.36, .46, abs(sw - .5)) * smoothstep(.60, .42, d) * .30 * fd); } // puffs of tight curls: dark creases, small swirls
  else if (rope > .5) { float fw = fwidth(yy), u2 = fract(sx * 2.), y2 = yy + rn * 7., ph = ri < 10.5 ? fract(y2 + step(.5, u2) * .5 - abs(u2 - .5) * 1.1) : ri < 11.5 ? fract(y2 * .8 + sx * 2.) : fract(y2 * .55 + .9 * vn(yy * 1.3 + rn * 40.) + .5 * vn(yy * 3.1 + sx * 5.) + sx), ln = smoothstep(.24, .05, min(ph, 1. - ph)) * (1. - smoothstep(.30, .70, fw));
    k *= 1. + (rn - .5) * .12; k = mix(k, up, smoothstep(.20, .45, ph) * smoothstep(.95, .60, ph) * (ri > 11.5 ? .28 : .50) * (1. - smoothstep(.30, .70, fw))); k *= mix(vec3(1.), dk * dk, ln * (ri > 11.5 ? .22 : .88)); k *= mix(vec3(1.), dk, smoothstep(.30, .0, abs(u2 - .5) < .5 ? min(u2, 1. - u2) : 0.) * .5); }
  else if (ri != 7.) { float w = fwidth(sx), s1 = vn(sx * 3.6 + rn * 91.), s2 = vn(sx * 12. + rn * 57.), st = mix(s1, s2, .32 * (1. - smoothstep(.05, .14, w))), fine = 1. - smoothstep(.05, .16, w), mid = smoothstep(.02, .30, sv) * smoothstep(1., .70, sv), e = min(sx, 1. - sx);
    float tone = ri > 15.5 ? 1. : 1. + (rn - .5) * .17 * loose; k *= tone; up = min(k * 1.16 + .035, vec3(1.)); k = mix(k, up, smoothstep(.56, .74, st) * .36 * fine * mix(.35, 1., mid)); k *= mix(vec3(1.), dk, smoothstep(.36, .20, st) * .34 * fine);
    k *= mix(dk, vec3(1.), mix(1., smoothstep(.0, .34, sx) * mix(.55, 1., smoothstep(1., .80, sx)), .62 * loose)); k *= mix(dk * dk, vec3(1.), mix(1., smoothstep(.0, .045 + w * 1.5, e), .70 * loose)); k = mix(k, up, smoothstep(.16, .0, abs(sx - .62)) * .28 * mid * loose); k *= mix(dk, vec3(1.), mix(1., smoothstep(1.02, .74, sv), .40 * loose)); // edges and points
    float paleH = smoothstep(.40, .68, dot(k, vec3(.3, .55, .15))) * loose; if (paleH > 0.) { float rl = n1(id * 2.31 + 5.7 + floor(vG / 128.) * .37); k *= mix(vec3(1.), mix(dk, vec3(1.), .74), paleH * smoothstep(.52, .60, rl)); k *= mix(vec3(1.), dk, paleH * (smoothstep(.10, .02, abs(sx - .30 - .30 * rn)) * .26 * mid + smoothstep(.09, .0, e) * .40)); } // pale hair: every second lock a tone deeper, one drawn line in each, darker gaps
    k *= mix(mix(vec3(1.), dk, .75), vec3(1.), smoothstep(.985, .80, normalize(hq + vec3(0., 0., .030)).y + step(.165, hl) * -.5)); // the crown
    if (ri == 4.) k *= vec3(.86, .81, .89); if (ri == 8.) k *= vec3(.90, .86, .92); }
  c = k; gl = max(uDec.z, ri == 26. ? .5 : 0.); me = 0.; em = ri == 27. ? .22 : 0.; }`;

// strand types: what a lock is made of
Object.assign(Hair.prototype, {
	// as: lock (default), curl (a corkscrew), plait, twist, loc (ropes)
	lay(sp, q) {
		if (this.pool && !q.as && !WATCH) {
			if (q.nu === 2) {
				if (((this.wisp = (this.wisp || 0) + 1), this.wisp % 6)) return this;
				return this.lock(sp, { ...q, w: q.w * 1.5, h: q.w * 0.4 });
			}
			this.pool.push([sp, q]);
			return this;
		}
		return q.as === 'curl'
			? this.curl(sp, q)
			: q.as === 'plait' || q.as === 'twist' || q.as === 'loc'
				? this.rope(sp, q)
				: q.as === 'feather' || q.as === 'leaf' || q.as === 'flame'
					? this.wild(sp, q)
					: q.as === 'tentacle'
						? this.tentacle(sp, q)
						: q.as === 'block'
							? this.blocks(sp, q)
							: this.lock(sp, q);
	},

	wild(sp, q) {
		return seen(this, q.as, sp, q, () => this.wild0(sp, q));
	},
	wild0(sp, q) {
		const T = {
			feather: { reg: 24, h: 0.16, ts: 0.62, tp: 2.4, r0: 0.3, rise: 0.3, nb: 0.35, ih: 0.3 },
			leaf: { reg: 25, h: 0.2, ts: 0.34, tp: 1.35, r0: 0.16, rise: 0.34, nb: 0.3, ih: 0.3 },
			flame: { reg: 27, h: 0.55, ts: 0.22, tp: 1.15, r0: 0.7, rise: 0.16, nb: 0.45, ih: 0.8 },
		}[q.as];
		return this.lock(sp, {
			...q,
			...T,
			as: 0,
			h: q.w * T.h,
			inn: T.reg,
			nv: q.nv || clamp(Math.round(6 + sp.L / 0.022), 8, 20),
		});
	},
	tentacle(sp, q) {
		return seen(this, 'tentacle', sp, q, () => this.tentacle0(sp, q));
	},
	tentacle0(sp, q) {
		const { G } = this;
		const r0 = q.w * G.thick;
		const nu = 8;
		const nv = clamp(Math.round(6 + sp.L / 0.02), 8, 26);
		const A = this.n;
		const no = this.no++;
		const W = q.weigh || (() => [0, 1]);
		const cu = q.coil ?? 1;
		for (let j = 0; j <= nv; j++) {
			const t = j / nv;
			const k = look(sp, t);
			const r = max(0.0006, r0 * lerp(0.85, 1, smooth(0, 0.12, t)) * (1 - 0.93 * t ** 1.25));
			const c = cu * smooth(0.55, 1, t);
			const off = r0 * 2.2 * c;
			const a0 = c * 4.6;
			const w = W(k.s - sp.sx, t);
			const o = add(add(k.p, k.N, sin(a0) * off), k.S, (1 - cos(a0)) * off * 0.55);
			for (let i = 0; i <= nu; i++) {
				const a = (i / nu - 0.25) * TAU;
				const n = add(add([0, 0, 0], k.S, sin(a)), k.N, cos(a));
				this.v(
					add(add(o, k.S, sin(a) * r), k.N, cos(a) * r * 0.88),
					n,
					26 + 0.02 + (0.96 * i) / nu,
					no + 0.005 + 0.99 * t,
					w,
				);
			}
		}
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = A + j * (nu + 1) + i;
				const b = a + 1;
				const d = a + nu + 1;
				const g = d + 1;
				this.idx.push(a, b, g, a, g, d);
			}
		this.locks.push([A, nv, nu, 0, -1, q.edge]);
		return this;
	},
	blocks(sp, q) {
		return seen(this, 'block', sp, q, () => this.blocks0(sp, q));
	},
	blocks0(sp, q) {
		const w = q.w * this.G.thick;
		const n = max(1, Math.round(sp.L / (w * 2.05)));
		const W = q.weigh || (() => [0, 1]);
		const g = w * 2;
		for (let i = 0; i < n; i++) {
			const k = look(sp, (i + 0.5) / n);
			const at = k.p.map(v => Math.round(v / g) * g);
			this.cube(at, w * 1.0, W(k.s - sp.sx, (i + 0.5) / n));
		}
		return this;
	},
	cube(c, r, w) {
		const no = this.no++;
		const F = [
			[1, 0, 0],
			[-1, 0, 0],
			[0, 1, 0],
			[0, -1, 0],
			[0, 0, 1],
			[0, 0, -1],
		];
		for (const n of F) {
			const u = [n[1], n[2], n[0]];
			const v = crs(n, u);
			const A = this.n;
			for (const [a, b] of [
				[-1, -1],
				[1, -1],
				[1, 1],
				[-1, 1],
			])
				this.v(
					[0, 1, 2].map(i => c[i] + (n[i] + u[i] * a + v[i] * b) * r),
					n,
					28 + 0.02 + 0.48 * (a + 1),
					no + 0.005 + 0.495 * (b + 1),
					w,
				);
			this.idx.push(A, A + 1, A + 2, A, A + 2, A + 3);
		}
		return this;
	},
	// A corkscrew round the path
	curl(sp, q) {
		return seen(this, 'curl', sp, q, () => this.curl0(sp, q));
	},
	curl0(sp, q) {
		const { G } = this;
		const va = q.even ? 0 : 1;
		const fx = q.fix;
		const cr = fx
			? fx.cr
			: (q.cr ?? q.w) * G.thick * (1 + max(0, G.curl) * 0.3) * (1 + va * (this.r() - 0.5) * 0.44);
		const pitch = fx
			? fx.pitch
			: (q.pitch ?? cr * 3.4) * (1 - G.curl * 0.1) * (1 + va * (this.r() - 0.5) * 0.46);
		const from = fx
			? min(sp.L * 0.6, fx.from)
			: min(sp.L * 0.6, (q.from ?? sp.sx * 0.55) * (1 + va * (this.r() - 0.5) * 0.5));
		const turns = max(0.8, (sp.L - from) / pitch);
		const big = fx && cr > 0.016;
		const n = big
			? min(120, Math.ceil((turns * 16 * sp.L) / max(0.001, sp.L - from)) + 3)
			: Math.ceil(turns * 10) + 3;
		const ph = fx ? fx.ph : this.r() * TAU;
		const wd = q.hand ?? (this.r() < 0.5 ? -1 : 1);
		const P = [];
		const A = [];
		for (let i = 0; i <= n; i++) {
			const s = i / n;
			const m = s * sp.L;
			const k = look(sp, s);
			const u = max(0, m - from) / (sp.L - from);
			const a = ph + wd * u * turns * TAU;
			const r = cr * smooth(0, 0.12, u) * lerp(1, 0.55, u ** 3);
			A.push(k.p);
			P.push(this.G.off(add(add(add(k.p, k.N, r * 0.75), k.S, cos(a) * r), k.N, sin(a) * r), 0.004));
		}
		const soft = q.face === 'out';
		const per = soft ? 9 : cr > 0.012 ? 8.5 : 7.5;
		const rings = () => {
			const few = clamp(Math.round(turns * per) + 4, 8, 44);
			const need = big ? Math.PI / Math.acos(max(0, 1 - 0.0008 / cr)) : 0;
			return need > per
				? clamp(max(few, Math.ceil((c.L / hypot(TAU * cr * 0.85, pitch)) * need) + 2), 8, 72)
				: few;
		};
		const c = finish(G, P, 0, {
			hint: (p, t) => {
				const k = look(sp, t);
				if (soft) return add(k.N, nrm(sub(p, add(k.p, k.N, cr * 0.75))), 0.45);
				const v = sub(p, add(k.p, k.N, cr * 0.75));
				return smooth(from, from + pitch * 0.4, t * sp.L) > 0.5 ? v : add(k.N, v, 0.3);
			},
		});
		c.sx = 0;
		this.last = {
			cr,
			pitch,
			from,
			ph,
			wd,
			cw: (q.cw ?? min(pitch * 0.3, cr * 0.95)) * (1 + max(0, G.curl) * 0.25),
			ch: q.ch ?? cr * 0.55,
			ts: q.ts ?? (soft ? 0.55 : 0.72),
		};
		return this.lock(c, {
			...q,
			as: 0,
			...(soft ? { inn: q.inn ?? 4 } : {}),
			w: ((q.cw ?? min(pitch * 0.3, cr * 0.95)) * (1 + max(0, G.curl) * 0.25)) / G.thick,
			h: (q.ch ?? cr * 0.55) / G.thick,
			r0: 0.8,
			rise: 0.15,
			riseM: 0,
			ts: q.ts ?? (soft ? 0.55 : 0.72),
			tp: 1.5,
			e: 0,
			nv: q.nv || rings(),
			nu: q.nu || (soft ? 4 : 3),
			nb: q.nb ?? 0.42,
			bend: soft ? 0.5 : 0,
			ih: soft ? 0.5 : 0.8,
			weigh: (d, t) => (q.weigh ? q.weigh(t * sp.L - sp.sx, t) : [0, 1]),
		});
	},
	// A round rope with its plait or wrap painted on
	rope(sp, q) {
		return seen(this, q.as === 'plait' ? 'cord' : q.as, sp, q, () => this.rope0(sp, q));
	},
	rope0(sp, q) {
		const { G } = this;
		const r0 = q.w * G.thick;
		const nu = 6;
		const nv = max(
			5,
			Math.round((q.nv || clamp(Math.round(4 + sp.L / 0.026), 7, 26)) * (1 - 0.09 * (G.o.lean || 0))),
		);
		const reg = q.as === 'plait' ? 10 : q.as === 'twist' ? 11 : 12;
		const no = (this.no++ + (this.reg === 0 ? 600 : 0)) * 64;
		const steps = min(60, sp.L / (r0 * (q.as === 'loc' ? 2.4 : 1.9)));
		const A = this.n;
		const sd = this.r() * 9;
		const W = q.weigh || (() => [0, 1]);
		for (let j = 0; j <= nv; j++) {
			const t = 1 - (1 - j / nv) ** 1.1;
			const k = look(sp, t);
			const s = t * steps;
			const end =
				q.as === 'loc'
					? sqrt(max(0, 1 - clamp((t - 0.94) / 0.06) ** 2))
					: lerp(1, 0.45, smooth(0.9, 1, t)) * (t > 0.999 ? 0.02 : 1);
			const r = max(
				0.0003,
				r0 *
					lerp(q.r0 ?? 0.75, 1, smooth(0, 0.1, t)) *
					lerp(1, q.e ?? 0.86, t) *
					end *
					(q.as === 'loc' ? 1 + 0.1 * sin(s * 2.1 + sd) + 0.06 * sin(s * 5.3 + sd * 2) : 1),
			);
			const w = W(k.s - sp.sx, t);
			for (let i = 0; i <= nu; i++) {
				const a = (i / nu - 0.25) * TAU;
				const n = add(add([0, 0, 0], k.S, sin(a)), k.N, cos(a));
				this.v(
					add(add(k.p, k.S, sin(a) * r), k.N, cos(a) * r * (q.flat ?? 0.86)),
					n,
					reg + 0.02 + (0.96 * i) / nu,
					no + 63 - steps + s,
					w,
				);
			}
		}
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = A + j * (nu + 1) + i;
				const b = a + 1;
				const d = a + nu + 1;
				const g = d + 1;
				this.idx.push(a, b, g, a, g, d);
			}
		this.locks.push([A, nv, nu, 0, -1, q.edge, reg > 9 && reg < 13 ? 40 / steps : 1]);
		return this;
	},
});

// parts: what a style's records can ask for
const CROWN = [180, 69];
const WHORL = 0.019;
const both = fn => {
	fn(1);
	fn(-1);
};
const mir = (l, s) => l.map(([a, b, c, d, e, f, w, h, q]) => [a * s, b, c * s, d, e * s, f, w, h, q]);

const val = (x, b, i = 0) => {
	if (!Array.isArray(x)) return x;
	if (!Array.isArray(x[0])) return x[i % x.length];
	let j = 0;
	while (j < x.length - 2 && b > x[j + 1][0]) j++;
	return lerp(x[j][1], x[j + 1][1], smooth(x[j][0], x[j + 1][0], b));
};
// A fan of locks round the back of the head, from the crown (or from a row at el "from")
const SIZE = [1.32, 0.8, 1.18, 0.44, 1.28, 1.1, 0.74, 1.24, 0.48, 0.84];
const TURN = [0.1, 0.7, -0.3, 1.2, 0.2, -0.5, 0.5, 0, 1.0, -0.2];
function fan(M, L, C) {
	return M.chunked(() => fan0(M, L, C), { round: L.a[1] - L.a[0] > 350 ? 1 : 0, most: L.w > 0.03 ? 3 : 4 });
}
function fan0(M, L, C) {
	M.G.step = L.wide;
	const { G, r } = M;
	const n = max(3, Math.round(L.n));
	const reach = Array.isArray(L.len) ? max(...L.len.map(x => x[1] ?? x)) : L.len || 0;
	const flow = !L.as && !L.even && L.nu !== 2 && n > 5;
	const at = i => SIZE[(i + (L.ph2 ?? (n * 3) % 10)) % 10];
	const room = flow ? Array.from({ length: n }, (_, i) => at(i)) : null;
	const all = room?.reduce((a, b) => a + b, 0);
	let sum = 0;
	for (let i = 0; i < n; i++) {
		const big = flow ? room[i] : 1;
		const u = flow ? (sum + big / 2) / all : (i + (L.ph ?? 0.5)) / n;
		const az = lerp(L.a[0], L.a[1], u) + ((r() - 0.5) * (L.jit ?? 0.3) * (L.a[1] - L.a[0])) / n;
		const b = L.signed ? wrap(az - 180) : abs(wrap(az));
		const len =
			(val(L.len, b, i) * (L.more ?? 1) + (L.plus || 0)) *
			(1 + (r() - 0.5) * (L.vary ?? 0.24) * (flow ? 0.6 : 1)) *
			(flow ? (big < 0.6 ? 1.05 : big < 0.9 ? 0.86 : 1) : 1);
		const l = flow
			? L.lift * (big < 0.6 ? 1.42 : big < 0.9 ? 1.24 : 1 + (i % 2) * 0.08)
			: L.lift * (1 + (i % 2) * (L.step ?? 0.22));
		const sw = flow ? (L.swirl ?? 1) : 0;
		const el = val(L.el, b, i);
		const top = L.top ?? 1;
		const a1 = az + (L.sweep || 0) * (az > 180 ? -1 : 1);
		const slant = G.o.slant ? max(0.12, 1 + G.o.slant * 0.55 * sin(az * RAD)) : 1;
		sum += big;
		const pts = top
			? [
					CROWN,
					[az + (L.whorl ?? 11) + 16 * sw, 64, lerp(WHORL, l, 0.4)],
					[az + (L.whorl ?? 11) * 0.35 + 9 * sw, 38, l],
					[lerp(az, a1, 0.5) - 3 * sw, lerp(30, el, 0.55), l],
					[a1, el, l * (L.low ?? 0.85)],
				]
			: [
					[az + 7 * sw, L.from, L.root ?? 0.002],
					[az + 1.5 * sw, lerp(L.from, el, 0.5), l * 0.8],
					[a1, el, l * (L.low ?? 1)],
				];
		if (top) pts[0] = [...CROWN, WHORL];
		const ms = L.mess ? (r() - 0.5) * L.mess : 0;
		const sp = spine(G, {
			body: L.body,
			pts,
			az: a1,
			len: (len * slant * (L.fix ? 1 : G.L)) / (L.body ? G.k : 1),
			out: (L.out || 0) + G.spike * 0.1,
			end:
				(L.flicks && i % 4 === 1
					? 2.4
					: (L.end || 0) +
						(flow
							? TURN[(i * 3 + n) % 10] * (L.turn ?? 0.6) * (reach > 0.2 ? 0.4 : 1) * (big < 0.6 ? 0.5 : 1)
							: 0)) +
				(G.curl < 0 ? G.curl * 0.8 : 0) +
				max(0, G.spike) * 0.55 * (0.5 + r()) +
				ms,
			drift: (L.drift || 0) * (az > 180 ? -1 : 1) + (flow ? (r() - 0.5) * 0.22 : 0) + ms * 1.4,
			wind: L.wind,
			wave: (L.wave || 0) * (1 + (G.o.big || 0) * 12) + (L.as ? 0 : max(0, G.curl) * 0.016),
			wl: L.as ? L.wl : max(L.wl || 0.15, lerp(L.wl || 0.15, 0.19, max(0, G.curl))),
			ph: (L.wph ?? 0) + i * (L.wst ?? 0.5),
			gap: L.gap,
			soft: L.flicks && i % 4 === 1 ? 0.036 : L.soft,
			up: L.flicks && i % 4 === 1 ? 0.3 : L.up,
			side: L.side ?? -1,
			into: L.into ?? (L.body ? 0.1 : 0.16),
		});
		M.lay(sp, {
			as: L.as,
			cr: L.cr,
			pitch: L.pitch,
			cw: L.cw,
			ch: L.ch,
			from: L.start,
			face: L.face,
			w: flow
				? L.w * big * (1.06 + (r() - 0.5) * 0.1) * (1 + max(0, G.curl) * 0.32) * (1 + (G.o.big || 0) * 5)
				: L.w * (1 + (r() - 0.5) * (L.wvary ?? 0.55)) * (L.flicks && i % 4 === 1 ? 1.8 : 1),
			nu: L.nu,
			h: L.h,
			r0: L.r0 ?? (top ? 0.3 : 0.55),
			riseM: top ? 0.085 : 0,
			rise: L.rise ?? 0.3,
			ts: flow ? min(0.74, (L.ts ?? 0.52) * 0.84 + max(0, G.curl) * 0.2) : L.ts,
			tp: flow ? min(L.tp ?? 1.7, 1.55) : L.tp,
			e: flow ? 0 : L.e,
			inn: L.inn ?? 4,
			reg: L.reg,
			id: undefined,
			weigh: M.near(C, a1),
			nb: L.nb,
			nv: L.nv,
			...(G.o.streaks === 3 &&
			G.o.streak !== undefined &&
			!L.as &&
			L.nu !== 2 &&
			L.reg === undefined &&
			i % 4 === 2
				? { reg: 5, inn: 5 }
				: {}),
		});
	}
	if (L.thin && G.curl < 0.55)
		fan(
			M,
			{
				...L,
				as: 0,
				thin: 0,
				n: max(3, Math.round(L.thin * (1 - max(0, G.curl) * 0.9))),
				w: L.w * (L.w > 0.03 ? 0.34 : 0.36),
				h: L.w * 0.2,
				flicks: L.flicks ?? (reach && reach < 0.2 ? 1 : 0),
				lift: L.lift + 0.0055,
				step: min(L.step ?? 0.22, 0.22),
				ph: 0.2,
				jit: 0.9,
				vary: 0.42,
				wvary: 0.7,
				nu: 2,
				more: 1.06,
				plus: L.len ? 0.004 : 0,
				el: Array.isArray(L.el) ? L.el : L.el - 3,
				end: (L.end || 0) * 1.3 + 0.1,
				ts: 0.4,
				e: 0,
				inn: L.reg ?? 0,
			},
			C,
		);
	return M;
}
// The same path the fan would take at one angle: used for the joints
const guide = (G, L, az) => {
	const b = L.signed ? wrap(az - 180) : abs(wrap(az));
	const el = val(L.el, b);
	return spine(G, {
		pts: [CROWN.concat(WHORL), [az, 30, L.lift], [az, el, L.lift * 0.85]],
		az,
		len: (val(L.len, b) * G.L) / (L.body ? G.k : 1),
		out: L.out,
		end: L.end,
		gap: L.gap,
		side: L.side ?? -1,
		into: L.into ?? (L.body ? 0.1 : 0.16),
		wind: L.wind,
	});
};
// Broad chunks fan out from the parting instead of falling straight down
const swept = (G, [a0, e0, a1, e1, a2, ...r]) => {
	const p = (G.o.part || 0) * 40;
	const k = clamp(0.62 + (G.o.sweep || 0) * 0.38);
	return [lerp(a0, p, k), lerp(e0, 70, k), lerp(a1, lerp(p, a2, 0.58), k), e1, a2, ...r];
};
// Locks over the forehead. l: [root az, root el, middle az, el, tip az, el, half width, lift, more]
const strands = (M, list, more = {}) =>
	M.G.o.slab && !M.pool && !WATCH && !more.under
		? M.chunked(
				() =>
					strands0(
						M,
						[...list].sort((a, b) => a[2] - b[2]).map(l => swept(M.G, l)),
						more,
					),
				{ most: 5, fringe: 1 },
			)
		: strands0(M, list, more);
const strands0 = (M, list, more = {}) => {
	const { G } = M;
	const sa = (G.o.streak ?? 9) * 55;
	const pickAt = sa =>
		list.reduce((a, l) => {
			const c = q => abs(q[4] - sa) + (q[5] + 30) * 0.45;
			return l[6] > 0.014 && abs(l[4] - sa) < 22 && (!a || c(l) < c(a)) ? l : a;
		}, null);
	const on = more.q?.nu !== 2 && G.o.streak !== undefined;
	const near = on ? pickAt(sa) : null;
	const near2 = on && G.o.streaks === 2 ? pickAt(-sa) : null;
	const many = on && G.o.streaks === 3;
	list.forEach(([a0, e0, a1, e1, a2, e2, w, l0 = 0.017, q = {}], i) => {
		const hit =
			(near && near === list[i]) || (near2 && near2 === list[i]) || (many && i % 3 === 1 && w > 0.012);
		const l = l0 * 0.74 + (hit ? STREAKUP : 0);
		const tip = e2 - (G.L - 1) * 26 - (G.o.slant || 0) * 20 * clamp(a2 / 38, -1, 1);
		const sp = spine(G, {
			pts: [
				...(q.root === 0 ? [] : [[180, 70, more.q?.as ? -0.006 : G.o.tied ? -0.003 : WHORL]]),
				[a0, e0, more.q?.as ? l * 0.55 : G.o.tied ? l * 0.62 : lerp(WHORL, l, 0.5)],
				[lerp(a0, a1, 0.5), lerp(e0, e1, 0.45), l * 1.12],
				[a1, e1, l * lerp(1.5, 1.12, smooth(24, 52, abs(a1)))],
				[
					lerp(a1, a2, 0.55),
					lerp(e1, tip, 0.58),
					l * lerp(1.42, 1.0, smooth(24, 56, abs(lerp(a1, a2, 0.55)))),
				],
				[a2 + G.curl * 9 * Math.sign(a2 || 1), tip, l * 0.66 + max(0, G.spike) * 0.014],
			],
		});
		M.lay(sp, {
			w,
			r0: 0.3,
			riseM: 0.085,
			ts: 0.56,
			tp: 1.6,
			nv: 13,
			h: w * 0.36,
			inn: 4,
			weigh:
				more.C && q.sway !== 0
					? (d, t) => {
							const k = smooth(0.55, 1, t) * 0.8;
							return k ? [more.C(a2).first, k, 0, 1 - k] : [0, 1];
						}
					: undefined,
			...more.q,
			...q,
			...(hit ? { reg: 5, inn: 5 } : {}),
		});
	});
	if (!M.pool && !more.q?.nu && !more.q?.as && !more.under && more.q?.under !== 0) {
		const L = list.filter(l => l[6] > 0.0135 && l[8]?.under !== 0).sort((a, b) => a[4] - b[4]);
		const add = [];
		for (let i = 0; i + 1 < L.length; i++) {
			const a = L[i];
			const b = L[i + 1];
			const gap = b[4] - a[4];
			if (gap < 5 || gap > 34) continue;
			const m = k => (a[k] + b[k]) / 2;
			const tip = clamp(max(a[5], b[5]) + 7, -6, 3);
			add.push([
				m(0),
				m(1),
				m(2),
				m(3),
				m(4),
				tip,
				max(0.017, min(0.03, gap * RAD * 0.112 * 0.72)),
				min(a[7] ?? 0.017, b[7] ?? 0.017) - 0.0045,
			]);
		}
		if (add.length) strands(M, add, { under: 1, thin: 0, q: { ts: 0.74, tp: 1.7, sway: 0 } });
	}
	if (more.thin !== 0 && !more.q?.nu && !more.q?.as) {
		const { r } = M;
		strands(
			M,
			list
				.filter((_, i) => i % 2 === 0)
				.map(([a0, e0, a1, e1, a2, e2, w, l = 0.017]) => {
					const j = (r() - 0.5) * 13;
					return [a0, e0, a1 + j * 0.7, e1, a2 + j, e2 + (r() - 0.35) * 11, w * 0.34, l + 0.0045];
				})
				.filter(l => !near || abs(l[4] - near[4]) > STREAKCLEAR),
			{ ...more, q: { nu: 2, ts: 0.42, inn: 1 } },
		);
	}
	return M;
};
// A free-standing point of hair. lean bends it away from straight out
const spike = (M, az, el, L, w, lean = [0, 0, 0], q = {}) => {
	const { G } = M;
	const b = G.at(az, el, 0.001);
	const d = nrm(add(dir(az, el), lean, 0.5));
	const P = Array.from({ length: 8 }, (_, i) => {
		const t = i / 7;
		return add(add(b, d, L * G.L * t), lean, L * 0.55 * t * t);
	});
	const sp = finish(G, P, 0, { hint: () => q.hint || add([0, 0, 0], dir(az, el > 60 ? 20 : el - 60)) });
	return M.lock(sp, {
		w,
		h: w * 0.62,
		r0: 0.75,
		rise: 0.25,
		ts: 0.16,
		tp: 1.15,
		nv: 8,
		nb: 0.4,
		bend: 0.5,
		ih: 0.8,
		inn: M.reg,
		edge: M.reg === 3 ? 1 : 0,
		...q,
	});
};
// A band round the middle line, d metres down it
export function band(M, k, r, W, d, reg = 7) {
	const e = max(0.004, r * 0.5);
	return seen(
		M,
		'tie',
		finish(M.G, [add(k.p, k.T, -e), add(k.p, k.T, e)], 0, { hint: () => k.N }),
		{ w: r / M.G.thick, reg, weigh: W ? () => W(d) : undefined },
		() => band0(M, k, r, W, d, reg),
	);
}
function band0(M, k, r, W, d, reg) {
	const A = M.n;
	const nu = 14;
	const nv = 6;
	const no = M.no++;
	const w = W ? W(d) : [0, 1];
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const a = (i / nu) * TAU;
			const b = (j / nv) * TAU;
			const n = add(add([0, 0, 0], k.S, sin(a)), k.N, cos(a));
			const nn = nrm(add([n[0] * cos(b), n[1] * cos(b), n[2] * cos(b)], k.T, sin(b)));
			M.v(add(add(k.p, n, r * (1 + 0.34 * cos(b))), k.T, r * 0.52 * sin(b)), nn, reg + 0.5, no + 0.5, w);
		}
	for (let j = 0; j < nv; j++)
		for (let i = 0; i < nu; i++) {
			const a = A + j * (nu + 1) + i;
			const b = a + 1;
			const e = a + nu + 1;
			const g = e + 1;
			M.idx.push(a, g, b, a, e, g);
		}
}
// The middle line of anything that hangs from a tie, with its joints
function core(M, tag, q) {
	const { G } = M;
	const [az, el] = q.at;
	const base = q.base || G.at(az, el, 0.01);
	const d0 = nrm(add(dir(az, el), [0, q.rise ?? 0.35, 0]));
	const len = q.len * G.L;
	const N = max(8, Math.ceil(len / 0.022));
	const ds = len / N;
	const P = [base];
	const s = q.side ?? (cos(az * RAD) > 0.25 ? 1 : -1);
	const o = [sin(az * RAD), 0, cos(az * RAD)];
	let p = base;
	let T = d0;
	for (let i = 1; i <= N; i++) {
		const u = i / N;
		const a = (q.out ?? 0.25) * (1 - u) + (q.end || 0) * u * u;
		const t = nrm([
			o[0] * a - (q.into ? Math.sign(p[0]) * q.into * smooth(0.02, 0.08, abs(p[0])) : 0),
			-1,
			o[2] * a,
		]);
		T = nrm(mixv(T, t, min(1, ds / (q.soft ?? 0.075))));
		p = add(p, T, ds);
		const r = q.r * G.thick * 1.25 * sin(PI * clamp(u * 0.8 + 0.12)) + 0.008;
		p = G.clear(G.off(p, r), s, r);
		P.push(p);
	}
	for (let k = 0; k < 3; k++)
		for (let i = 1; i < N; i++) P[i] = P[i].map((v, c) => v * 0.5 + (P[i - 1][c] + P[i + 1][c]) * 0.25);
	const c = finish(G, P, 0, { hint: () => add(o, [0, 0.35, 0]), az });
	c.sx = 0.012;
	const C = M.chain(tag, c, q.joints || 4, {
		stiff: q.stiff ?? 0.62,
		grav: q.grav ?? 0.6,
		back: 0,
		follow: 0.88,
		damp: 0.85,
		...(q.free ? { what: 'ear', hz: 1.9, bend: 0.34 } : {}),
	});
	return { c, len, N, W: d => M.hold(C, d) };
}
// How a gathered tail ends
const ENDS = {
	layers: {
		keep: 0.5,
		rows: [
			[7, 0, 0.44, 0.86, 0.62, 0.55, 0.1],
			[7, 0.14, 0.64, 0.82, 0.6, 0.62, 0.12],
			[6, 0.3, 0.82, 0.78, 0.58, 0.6, 0.12],
			[6, 0.42, 1, 0.62, 0.56, 0.42, 0.16],
			[4, 0, 0.8, 0.4, 0.7, 0, 0.1, 8],
		],
	},
	spikes: {
		keep: 0.8,
		rows: [
			[7, 0, 0.8, 0.8, 0.74, 0.95, 0.22],
			[6, 0.1, 1, 0.62, 0.72, 0.7, 0.24],
			[5, 0.2, 0.66, 0.92, 0.5, 1.25, 0.2],
			[4, 0, 0.84, 0.34, 0.8, 0.1, 0.1, 8],
		],
	},
	fan: {
		keep: 1.5,
		rows: [
			[9, 0, 0.96, 0.84, 0.62, 0.55, 0.1],
			[8, 0, 1, 0.56, 0.6, 0.4, 0.12],
			[8, 0.3, 0.9, 0.98, 0.42, 0.7, 0.16],
			[5, 0, 0.9, 0.3, 0.8, 0.1, 0.08, 8],
		],
	},
	blunt: {
		keep: 0.92,
		cut: 1,
		rows: [
			[9, 0, 0.98, 0.8, 0.66, 0, 0.03],
			[6, 0, 1, 0.46, 0.7, 0, 0.02],
			[4, 0, 0.97, 0.2, 0.8, 0, 0.02, 8],
		],
	},
};
function ends(M, c, len, N, W, R0, Z, st, q) {
	const { G } = M;
	const full = 1 + (Z.keep - 1) * (Z.keep > 1 ? st : 1);
	const P = u => lerp(0.24, 1, smooth(0.03, 0.26, u)) * lerp(1, full, smooth(0.34, 1, u));
	const cu = max(0, G.curl);
	Z.rows.forEach(([n, a0, a1, rr, w, out, vary, reg], k) =>
		M.chunked(
			() => {
				for (let i = 0; i < n; i++) {
					const a = ((i + k * 0.37) / n) * TAU + (M.r() - 0.5) * 0.25;
					const u1 = min(1, a1 * (1 - vary * st * M.r() * 0.9));
					const u0 = min(a0, u1 * 0.5);
					const Q = [];
					const nn = max(8, Math.round(N * (u1 - u0) * 1.1));
					const tip = out * st * lerp(0.7, 1.25, M.r());
					for (let j = 0; j <= nn; j++) {
						const t = j / nn;
						const u = lerp(u0, u1, t);
						const g = look(c, u);
						const r =
							R0 * P(u) * rr * lerp(u0 > 0 ? 0.55 : 1, 1, smooth(0, 0.3, t)) +
							R0 * tip * smooth(0.45, 1, t) ** 1.6 * (0.4 + 0.6 * P(u));
						const b = a + (q.swirl || 0) * u + cu * 1.6 * u;
						const wv =
							((q.wave || 0) + cu * 0.01) *
							smooth(0.1, 0.4, u) *
							sin(((u * len) / (q.wl || 0.15)) * TAU + a * 0.5);
						Q.push(
							add(
								add(add(g.p, g.S, sin(b) * r + wv), g.N, cos(b) * r),
								g.T,
								-tip * R0 * 0.35 * smooth(0.6, 1, t),
							),
						);
					}
					const L = c.L;
					M.lay(finish(G, Q, 0, { hint: (x, t) => sub(x, look(c, lerp(u0, u1, t)).p) }), {
						w: R0 * w,
						h: R0 * w * 0.46,
						r0: 0.3,
						rise: 0.26,
						ts: Z.cut ? 0.9 : 0.34,
						tp: Z.cut ? 1 : 1.15,
						e: Z.cut ? 0.55 : 0,
						nb: 0.3,
						bend: 1.6,
						inn: 4,
						weigh: d => W(d + u0 * L),
						mac: (x, t) => nrm(sub(x, look(c, clamp(lerp(u0, u1, t))).p)),
						...(reg ? { reg } : {}),
					});
				}
			},
			{ round: 1, most: 3 },
		),
	);
}
// Fat leaf shapes laid left over right along a path c
export function leaves(M, c, W, r0, o = {}) {
	return seen(
		M,
		o.run ? 'fish' : 'plait',
		c,
		{ ...o.q, w: r0 / M.G.thick, slim: o.slim, end: o.end, weigh: W ? d => W(d + c.sx) : undefined },
		() => leaves0(M, c, W, r0, o),
	);
}
function leaves0(M, c, W, r0, o = {}) {
	const step = (r0 * (o.step ?? 1.2)) / c.L;
	const end = o.end ?? 0.86;
	const n = Math.floor(end / step);
	const rr = u => r0 * lerp(1, o.slim ?? 0.66, u) * lerp(0.7, 1, smooth(0, 0.08, u));
	for (let j = 0; j < n; j++) {
		const s = j % 2 ? 1 : -1;
		const u0 = j * step;
		for (const f of o.faces || [1, -1]) {
			const P = Array.from({ length: 5 }, (_, i) => {
				const t = i / 4;
				const u = clamp(u0 - step * 0.5 + t * step * (o.run ?? 2.7));
				const k = look(c, u);
				const r = rr(u);
				return add(
					add(k.p, k.S, s * r * lerp(0.92, -0.3, smooth(0.25, 1, t)) * lerp(0.55, 1, smooth(0, 0.3, t))),
					k.N,
					f * r * lerp(0.02, 0.3, sin(PI * t)),
				);
			});
			const k = look(c, u0);
			const sp = finish(M.G, P, 0, {
				hint: () => [
					k.N[0] * f + k.S[0] * s * 0.5,
					k.N[1] * f + k.S[1] * s * 0.5,
					k.N[2] * f + k.S[2] * s * 0.5,
				],
			});
			M.lock(sp, {
				w: rr(u0) * (o.lw ?? 0.7),
				h: rr(u0) * (o.lh ?? 0.56),
				ih: 0.7,
				r0: 0.35,
				rise: 0.42,
				ts: 0.52,
				tp: 1.7,
				nv: 6,
				nb: 0.15,
				bend: 0,
				inn: M.reg,
				weigh: () => (W ? W(clamp(u0 + step) * c.L) : [0, 1]),
				...o.q,
			});
		}
	}
}
export function drill(M, c, W, R0, turns) {
	return seen(M, 'drill', c, { w: R0 / M.G.thick, turns, weigh: d => W(d + c.sx) }, () => {
		const { G } = M;
		const pr = u => lerp(0.45, 1, smooth(0, 0.16, u)) * lerp(1, 0.16, u ** 1.3);
		const n = 2;
		for (let i = 0; i < n; i++) {
			const Q = [];
			for (let j = 0; j <= 64; j++) {
				const u = j / 64;
				const k = look(c, u);
				const b = (i / n + u * turns) * TAU;
				const r = R0 * pr(u);
				Q.push(add(add(k.p, k.S, sin(b) * r), k.N, cos(b) * r));
			}
			const sp = finish(G, Q, 0, { hint: (x, t) => sub(x, look(c, t).p) });
			const w = (c.L / turns / n) * 0.74;
			M.lock(sp, {
				w,
				h: w * 0.55,
				r0: 0.7,
				rise: 0.1,
				ts: 0.66,
				tp: 1.4,
				nv: 46,
				nb: 0.25,
				bend: 0,
				inn: 4,
				weigh: (d, t) => W(t * c.L),
				mac: (x, t) => nrm(sub(x, look(c, clamp(t)).p)),
			});
		}
	});
}
const PART = {
	cap: (M, p) =>
		M.cap({ ...p, edge: p.edge ? a => p.edge.up + (p.edge.front || 0) * cos(a * RAD) : undefined }),
	fan: (M, p, E) => fan(M, p, p.still ? null : E.C),
	temple: (M, p) => {
		for (const a of [
			[58, 88],
			[302, 272],
		])
			fan(M, {
				n: 3,
				a,
				el: -10,
				len: 0.03,
				lift: TEMPLEUP,
				w: 0.018,
				ts: 0.22,
				tp: 1.25,
				vary: 0.5,
				thin: 1,
				flicks: 0,
				whorl: 4,
				...p,
			});
	},
	strands: (M, p, E) => {
		const R = p.row;
		const list = R
			? Array.from({ length: R.n }, (_, i) => {
					const a = lerp(-R.a, R.a, i / (R.n - 1));
					return [a * 0.15, 78, a * 0.86, 40, a, val(R.el, a, i), R.w ?? 0.023, 0.017 + (i % 2) * 0.003];
				})
			: p.list;
		const m = { C: E.fringe, thin: p.thin, q: p.q };
		if (p.mirror) both(s => strands(M, mir(list, s), m));
		else strands(M, p.flip ? mir(list, -1) : list, m);
	},
	// sidelocks: [az high, az low, el, length, half width, lift, more]
	side: (M, p, E) =>
		M.chunked(
			() =>
				p.list.forEach(d =>
					M.lay(sidePath(M.G, d, E.s), {
						w: d[4],
						h: d[4] * 0.42,
						r0: 0.35,
						rise: 0.45,
						ts: 0.55,
						tp: 1.6,
						inn: 4,
						weigh: M.near(E.C, 0),
						...d[6]?.k,
						...(M.G.o.slab ? { w: d[4] * (p.list.length > 1 ? 1.5 : 1.2), h: 0.0065 } : {}),
					}),
				),
			{ most: 3 },
		),
	// any lock with its own stops over the skull: { pts: [[az, el, lift], ...], len, w, h, ... }
	path: (M, p, E) =>
		p.list.forEach(d => {
			const sp = spine(M.G, {
				...d,
				pts: d.pts.map(([a, e, l]) => [a * E.s, e, l]),
				az: (d.az ?? d.pts[d.pts.length - 1][0]) * E.s,
				len: ((d.len || 0) * (d.fix ? 1 : M.G.L)) / (d.body ? M.G.k : 1),
			});
			M.lay(sp, {
				h: d.w * 0.42,
				inn: 4,
				...d,
				len: 0,
				weigh: d.hang
					? M.near(E.C, 0)
					: d.sway && E.fringe
						? (m, t) => {
								const k = smooth(0.3, 1, t) * d.sway;
								return k ? [E.fringe(d.pts[d.pts.length - 1][0] * E.s).first, k, 0, 1 - k] : [0, 1];
							}
						: undefined,
			});
		}),
	spikes: (M, p, E) =>
		p.list.forEach(([a, e, L, w, lean = [0, 0, 0], q = {}]) =>
			spike(
				M,
				E.at[0] + a * E.s,
				E.at[1] + e,
				L * E.size,
				w * E.size,
				[lean[0] * E.s, lean[1], lean[2]],
				q.hint ? { ...q, hint: [q.hint[0] * E.s, q.hint[1], q.hint[2]] } : q,
			),
		),
	// tongues and quills that grow out of the head and turn up (or back): [az, el, length, half width]
	licks: (M, p) =>
		p.list.forEach(([a, e, L, w], i) => {
			const { G } = M;
			const b = G.at(a, e, -0.004);
			const d = dir(a, e);
			const up = nrm(p.to || [0, 1, 0]);
			const len = L * G.L;
			const N = 12;
			const sd = nrm(crs(d, add(up, [0.01, 0, 0.02])));
			const Q = [b];
			let x = b;
			let T = d;
			for (let j = 1; j <= N; j++) {
				const u = j / N;
				T = nrm(mixv(T, up, p.turn ?? 0.22));
				x = add(x, T, len / N);
				Q.push(add(x, sd, (p.wave || 0) * sin(u * 5.2 + i * 2.1) * u));
			}
			const sp = finish(G, Q, 0, {
				hint: p.flat ? () => [1, 0, 0] : (y, t) => add(sub(y, G.c), [0, -0.12 * t, 0]),
			});
			M.lay(sp, { as: p.as, w, h: w * 0.5, nb: 0.3, bend: 0, inn: M.reg, edge: 1 });
		}),
	// a strip of points over the top from front to back
	ridge: (M, p) => {
		for (let i = 0; i < p.n; i++) {
			const t = i / (p.n - 1);
			const th = lerp(p.from, p.to, t);
			const a = th > 90 ? 180 : 0;
			const e = th > 90 ? 180 - th : th;
			for (const x of [-1, 0, 1]) {
				const d = dir(a, e);
				const v = [d[0] + x * p.spread, d[1], d[2]];
				spike(
					M,
					atan2(v[0], v[2]) / RAD,
					asin(clamp(nrm(v)[1], -1, 1)) / RAD,
					(p.tall[0] + p.tall[1] * sin(PI * clamp(t * 0.8 + 0.15))) * (x ? (p.sides ?? 0.78) : 1),
					p.w,
					[x * p.lean[0], p.lean[1], p.lean[2]],
					{ hint: [x || 0.01, 0, 0], h: p.h, ts: p.ts, tp: p.tp, edge: 1 },
				);
			}
		}
	},
	// hair combed from the forehead over the top
	slick: (M, p) => {
		const { G } = M;
		const sa = (G.o.streak ?? 9) * 55;
		const edge = hairline(0, smooth(1.3, 2, G.k));
		for (const [n, A, k, w, no] of [
			[15, 60, 1, 0.017, 4],
			[7, 50, 1.16, 0.006, 2],
		])
			for (let i = 0; i < n; i++) {
				const a = lerp(-A, A, (i + 0.5) / n);
				const g = Math.sign(a || 1);
				const l = (p.high * (1 - (0.45 * abs(a)) / A) + (p.low ?? 0.006)) * k;
				const hit = no === 4 && G.o.streak !== undefined && abs(a - sa) < A / n;
				const pp = p.part;
				const s = pp ? Math.sign(pp) : 0;
				const over = pp && a * s < abs(pp);
				const e0 = edge(a) + [0, 4.5, 1.5, 7, 2.5, 5.5, 0.5][i % 7];
				const pts = over
					? [
							[a, e0 + 3, -0.004],
							[a - s * 6, e0 + 19, l],
							[a - s * 34, 60 - abs(a) * 0.3, max(l, 0.0205)],
							[a - s * 72, 44 - abs(a) * 0.15, max(l * 0.85, 0.018)],
							[a - s * 98, 14, 0.012],
						]
					: [
							[a, e0 + 3, -0.004],
							[a * 1.02, e0 + 17, l],
							[a * 1.15, max(e0 + 34, 64 - abs(a) * 0.28), max(l * 0.96, 0.0195)],
							[g * lerp(96, 150, 1 - abs(a) / A), 76 - abs(a) * 0.55, max(0.0205, lerp(l, 0.016, 0.5))],
							[g * lerp(118, 172, 1 - abs(a) / A), 54 - abs(a) * 0.55, 0.015],
						];
				M.lock(spine(G, { pts: hit ? pts.map(([x, y, z], i) => [x, y, z + (i ? STREAKUP : 0)]) : pts }), {
					w,
					h: w * 0.4,
					r0: 0.55,
					riseM: 0.05,
					ts: 0.62,
					tp: 1.5,
					nv: 14,
					nu: no,
					inn: 1,
					edge: 0,
					...(hit ? { reg: 5, inn: 5 } : {}),
				});
			}
	},
	// hair drawn from the hairline up to the nearest tie
	gather: (M, p, E) => {
		const { G, r } = M;
		const edge = hairline(0, smooth(1.3, 2, G.k));
		const n = p.n || 26;
		const ties = E.ties?.length ? E.ties : p.to;
		for (let i = 0; i < n; i++) {
			const az = -180 + ((i + 0.5) / n) * 360 + (r() - 0.5) * 5;
			const near = ties
				.map(t => [hypot(wrap(t[0] - az), 0) + (t[0] * az < 0 && ties.length > 1 ? 400 : 0), t])
				.sort((a, b) => a[0] - b[0])[0][1];
			const a = dir(az, edge(az) + 1);
			const b = dir(...near);
			const l = p.lift || 0.012;
			const P = [];
			const m = 12;
			for (let j = 0; j <= m; j++) {
				const t = j / m;
				const v = nrm(add(mixv(a, b, t), [0, 1, 0], (p.arch ?? 0.22) * sin(PI * t)));
				P.push(
					add(
						G.c,
						v,
						G.K.R(v) +
							l * G.V * lerp(-0.45, 1, smooth(0, 0.26, t)) * lerp(1, 0.62, smooth(0.8, 1, t)) +
							(i % 2) * 0.003 * smooth(0.05, 0.3, t),
					),
				);
			}
			const sp = finish(G, P, 0, {});
			sp.sx = sp.L;
			M.lock(sp, {
				w: p.w || 0.019,
				h: 0.0074,
				r0: 0.16,
				rise: 0.34,
				ts: 0.62,
				tp: 1.4,
				e: 0.3,
				nv: 14,
				inn: 0,
				edge: 0,
			});
		}
	},
	// a few locks drawn back to a tie: [az, el, half width]
	swags: (M, p, E) =>
		both(s =>
			p.list.forEach(([a, e, w]) => {
				const { G } = M;
				const A = dir(a * s, e);
				const B = dir(...E.at);
				const P = Array.from({ length: 11 }, (_, j) => {
					const t = j / 10;
					const v = nrm(add(mixv(A, B, t), [0, 1, 0], 0.1 * sin(PI * t)));
					return add(G.c, v, G.K.R(v) + G.V * 0.021 * smooth(0, 0.3, t));
				});
				M.lock(finish(G, P, 0, {}), { w, h: w * 0.42, r0: 0.5, ts: 0.7, e: 0.4, nv: 10, inn: 4, edge: 0 });
			}),
		),
	// a gathered tail: a tie, then locks that swell round their own middle line and close to points
	tail: (M, p, E) => {
		const { G } = M;
		const q = E.hang(p);
		const { c, len, N, W } = core(M, E.tag + (p.t || ''), q);
		const R0 = q.r * G.thick * G.V ** 0.5;
		const prof = u => lerp(0.24, 1, smooth(0.03, 0.28, u)) * (1 - 0.78 * smooth(0.34, 1, u));
		const ring = (n, rr, lo, hi, w, ph, more = {}) =>
			M.chunked(
				() => {
					for (let i = 0; i < n; i++) {
						const a = ((i + ph) / n) * TAU;
						const L = lerp(lo, hi, M.r());
						const Q = [];
						const nn = max(8, Math.round(N * L));
						for (let j = 0; j <= nn; j++) {
							const u = (j / nn) * L;
							const k = look(c, u);
							const r =
								R0 *
								prof(u) *
								rr *
								(1 - 0.4 * smooth(0.6, 1, j / nn) + (more.flick || 0) * smooth(0.7, 1, j / nn));
							const b = a + (q.swirl || 0) * u + max(0, G.curl) * 1.6 * u;
							const wv =
								((q.wave || 0) + max(0, G.curl) * 0.01) *
								smooth(0.1, 0.4, u) *
								sin(((u * len) / (q.wl || 0.15)) * TAU + a * 0.5);
							Q.push(add(add(k.p, k.S, sin(b) * r + wv), k.N, cos(b) * r));
						}
						const sp = finish(G, Q, 0, { hint: (x, t) => sub(x, look(c, t * L).p) });
						M.lay(sp, {
							w,
							h: w * 0.46,
							r0: 0.3,
							rise: 0.26,
							ts: 0.4,
							tp: 1.25,
							nb: 0.3,
							bend: 1.6,
							inn: 4,
							weigh: W,
							mac: (x, t) => nrm(sub(x, look(c, clamp(t * L)).p)),
							as: q.as,
							cr: q.cr,
							pitch: q.pitch,
							from: q.as ? 0.03 : undefined,
							...(q.as === 'curl'
								? { nu: 4, nb: 0.55, cw: (q.cr || 0.014) * 0.62, ch: (q.cr || 0.014) * 0.5 }
								: {}),
							...more,
						});
					}
				},
				{ round: 1, most: 3 },
			);
		const Z = q.as ? null : ENDS[E.o.ends];
		if (Z) {
			ends(M, c, len, N, W, R0, Z, 1 + (E.o.split || 0) * 0.75, q);
			if (q.tie !== 0) band(M, look(c, 0.012 / c.L + 0.02), R0 * 0.36, W, 0);
			return;
		}
		ring(q.n || 7, 0.74, 0.7, 1, q.as && q.as !== 'curl' ? q.w : R0 * (q.w || 0.6), 0);
		if (q.as) ring(q.n2 || 5, 0.34, 0.8, 1, q.as === 'curl' ? R0 * 0.5 : q.w, 0.5);
		else {
			ring(q.n2 || 3, 0.26, 0.86, 1, R0 * 0.56, 0.5, { reg: 8 });
			if (q.wisps !== 0) ring(5, 0.92, 0.5, 0.9, R0 * 0.2, 0.25, { nu: 2, flick: 0.5 + max(0, G.spike) });
		}
		if (q.tie !== 0) band(M, look(c, 0.012 / c.L + 0.02), R0 * 0.36, W, 0);
	},
	// two wide ribbons wound into a cone
	drill: (M, p, E) => {
		const q = E.hang(p);
		const { c, W } = core(M, E.tag, { ...q, stiff: 0.62 });
		const R0 = q.r * M.G.thick;
		drill(M, c, W, R0, q.turns || 4.5);
		band(M, look(c, 0.03), R0 * 0.4, W, 0);
	},
	// a hanging plait with a tie and a loose end. style 'fish': many thin leaves
	plait: (M, p, E) => {
		const { G } = M;
		const q = E.hang(p);
		const { c, W } = core(M, E.tag, { stiff: 0.34, grav: 1.4, ...q });
		const r0 = q.r * G.thick;
		const end = 0.86;
		leaves(M, c, W, r0, q.style === 'fish' ? { step: 0.56, lw: 0.36, lh: 0.4, run: 3.6 } : {});
		band(M, look(c, end), r0 * 0.52, W, end * c.L);
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * TAU;
			const P = Array.from({ length: 6 }, (_, j) => {
				const t = j / 5;
				const k = look(c, clamp(end + t * (1 - end)));
				const r = r0 * (0.24 + 0.5 * sin(PI * t * 0.8));
				const x = add(add(k.p, k.S, sin(a) * r), k.N, cos(a) * r);
				return add(x, k.T, t * r0 * 1.6 * (0.7 + 0.3 * M.r()));
			});
			const sp = finish(G, P, 0, { hint: x => sub(x, look(c, 1).p) });
			M.lock(sp, {
				w: r0 * 0.5,
				h: r0 * 0.26,
				r0: 0.5,
				ts: 0.35,
				nv: 6,
				inn: 4,
				bend: 1,
				weigh: () => W(c.L),
			});
		}
	},
	// a plait worn round the head like a band
	halo: (M, p) => {
		const { G } = M;
		const r = p.r * G.thick;
		const a0 = p.from ?? -180;
		const a1 = p.to ?? 180;
		const m = 48;
		const P = Array.from({ length: m + 1 }, (_, i) => {
			const a = lerp(a0, a1, i / m);
			return G.at(a, p.el + (p.tilt || 0) * cos(a * RAD), (p.lift ?? 0.012) * G.V + r * 0.35);
		});
		leaves(M, finish(G, P, 0, {}), null, r, { end: 1, slim: 1, faces: [1], step: 1.35, lw: 0.78, lh: 0.62 });
	},
	// plaits lying on the scalp from the forehead to the nape, with loose ends if len is given
	rows: (M, p, E) => {
		const { G } = M;
		const edge = hairline(0, smooth(1.3, 2, G.k));
		for (let i = 0; i < p.n; i++) {
			const lat = lerp(-p.wide, p.wide, i / (p.n - 1)) * RAD;
			const at = th => {
				const d = [sin(lat), cos(lat) * sin(th), cos(lat) * cos(th)];
				return [atan2(d[0], d[2]) / RAD, asin(clamp(d[1], -1, 1)) / RAD];
			};
			let t0 = 0.2;
			while (t0 < 1.5 && at(t0)[1] < edge(at(t0)[0]) + 1) t0 += 0.03;
			let t1 = PI + (p.nape ?? 28) * RAD;
			while (t1 > 2 && at(t1)[1] < edge(at(t1)[0]) + 3) t1 -= 0.03;
			const pts = Array.from({ length: 8 }, (_, j) => [...at(lerp(t0, t1, j / 7)), j ? p.r * 0.45 : 0]);
			const az = pts[7][0];
			const sp = spine(G, {
				pts,
				az,
				len: ((p.len || 0) * G.L) / G.k,
				out: 0.02,
				side: -1,
				novol: 1,
				gap: 0.01,
			});
			M.rope(sp, {
				as: p.as || 'plait',
				w: p.r,
				r0: 0.6,
				nv: p.len ? 34 : 26,
				weigh: p.len ? M.near(E.C, az) : undefined,
			});
		}
	},
	// a knot of hair: ribbons wound over a ball. as 'puff': a ball of tight curls
	knot: (M, p, E) => {
		if (p.as === 'puff') return puff(M, { ...p, r: p.r * E.size, at: E.at });
		knot(M, E.at, p.r * E.size, p);
	},
	puff: (M, p) => puff(M, p),
	// cubes on one even grid over the scalp
	voxels: (M, p) => {
		const { G } = M;
		const r = p.size * G.thick;
		const g = r * 2;
		const up = p.edge?.up || 0;
		const edge = hairline(up, smooth(1.3, 2, G.k));
		const deep = g * (p.rows || 1.3) * G.V;
		const n = Math.ceil(0.2 / g);
		const drop = ((p.drop || 0) * G.L) / G.k;
		for (let x = -n; x <= n; x++)
			for (let y = -Math.ceil((0.14 + drop) / g); y <= n; y++)
				for (let z = -n; z <= n; z++) {
					const q = [x * g, y * g, z * g];
					const l = hypot(...q);
					if (l < 0.05) continue;
					const d = nrm(q);
					const az = atan2(d[0], d[2]) / RAD;
					const el = asin(clamp(d[1], -1, 1)) / RAD;
					const k = G.K.R(d);
					const on = el > edge(az) - 1 && l > k - g * 0.55 && l < k + deep;
					const hang =
						drop &&
						abs(az) > 78 &&
						q[1] < 0 &&
						q[1] > -0.07 - drop &&
						abs(hypot(q[0] / 0.098, q[2] / 0.108) - 1) < (g / 0.105) * 0.62 &&
						q[2] < 0.02;
					if (on || hang) M.cube(add(G.c, q), r * 0.985, [0, 1]);
				}
	},
	loops: (M, p, E) => {
		const { G } = M;
		const ax = dir(...E.at);
		const b = G.at(E.at[0], E.at[1], 0.004);
		const up = nrm(add([0, 1, 0], ax, -ax[1]));
		const r = p.r * E.size;
		for (const [tw, k] of p.list || [
			[-0.35, 1],
			[0.45, 0.84],
		]) {
			const e = nrm(add(up, crs(ax, up), tw));
			const P = Array.from({ length: 17 }, (_, i) => {
				const a = (i / 16) * TAU;
				return add(add(b, ax, r * k * 0.95 * (1 - cos(a))), e, r * k * 0.78 * sin(a));
			});
			const m = add(b, ax, r * k * 0.95);
			const sp = finish(G, P, 0, { hint: x => sub(x, m) });
			M.lock(sp, {
				w: r * 0.34,
				h: r * 0.22,
				r0: 0.55,
				rise: 0.3,
				ts: 0.72,
				e: 0.5,
				tp: 2,
				nv: 16,
				bend: 0,
				nb: 0.2,
				ih: 0.9,
				inn: 4,
				edge: 0,
				mac: x => nrm(sub(x, m)),
			});
		}
		band(M, { p: b, T: ax, N: up, S: crs(ax, up) }, r * 0.32, null, 0);
	},
	// a ribbon bow at the tie, in the tie colour
	bow: (M, p, E) => {
		const { G } = M;
		const ax = dir(...E.at);
		const b = G.at(E.at[0], E.at[1], p.lift ?? 0.01);
		const up = nrm(add([0, 1, 0], ax, -ax[1]));
		const sd = crs(up, ax);
		const r = p.r * E.size;
		const Q = { reg: 7, inn: 7, nb: 0.1, bend: 0, ih: 0.6 };
		both(s => {
			const L = add(sd, up, 0.25 * s * s);
			const P = Array.from({ length: 13 }, (_, i) => {
				const a = (i / 12) * TAU;
				return add(
					add(add(b, sd, s * r * 0.62 * (1 - cos(a))), up, r * (0.34 * sin(a) + 0.16 * (1 - cos(a)))),
					ax,
					r * 0.1 * (1 - cos(a)),
				);
			});
			const m = add(add(b, sd, s * r * 0.62), up, r * 0.16);
			M.lock(finish(G, P, 0, { hint: x => sub(x, m) }), {
				...Q,
				w: r * 0.3,
				h: r * 0.08,
				r0: 0.5,
				rise: 0.3,
				ts: 0.7,
				e: 0.5,
				tp: 2,
				nv: 12,
			});
			const D = Array.from({ length: 6 }, (_, i) => {
				const t = i / 5;
				return add(
					add(add(b, sd, s * r * (0.1 + 0.55 * t)), up, -r * 1.5 * t),
					ax,
					r * (0.16 + 0.1 * sin(t * 4)),
				);
			});
			M.lock(finish(G, D, 0, { hint: () => ax }), {
				...Q,
				w: r * 0.2,
				h: r * 0.05,
				r0: 0.6,
				ts: 0.82,
				e: 0.7,
				tp: 2,
				nv: 7,
			});
		});
		band(M, { p: add(b, ax, r * 0.06), T: sd, N: ax, S: crs(sd, ax) }, r * 0.2, null, 0);
	},
	// one lock drawn point by point from where it is rooted
	free: (M, p, E) => {
		const { G } = M;
		const s = E.turn < 0 ? -1 : 1;
		const b = G.at(p.az ?? 6 * s, 80 + E.up * 0.3, 0.004);
		const k = E.size * G.L;
		const P = p.pts.map(v => add(b, [v[0] * s * k, v[1] * k, v[2] * k]));
		const sp = finish(G, P, 0, { hint: () => [p.hint[0] * s, p.hint[1], p.hint[2]] });
		sp.sx = 0.012;
		const C = M.chain(E.tag, sp, p.joints || 2, { stiff: p.stiff, back: 0 });
		M.lock(sp, { ...p, k: 0, pts: 0, hint: 0, edge: 1, w: p.w * E.size, weigh: d => M.hold(C, d) });
	},
};
const sidePath = (G, [a0, a1, el, len, w, l, q = {}], s) =>
	spine(G, {
		pts: [
			[26 * s, 74, l * SIDEROOT[0]],
			[a0 * s, 40, l * SIDEROOT[1]],
			[a1 * s, 10, l * SIDEROOT[2]],
			[a1 * s, el, l * 0.9],
		],
		az: a1 * s,
		len: (len * G.L) / (q.body ? G.k : 1),
		side: 1,
		gap: 0.012 + l * 0.2,
		out: 0.1,
		end: -0.12,
		...q,
		end: (q.end ?? -0.12) + G.curl * 0.5,
		wave: (q.wave || 0) + max(0, G.curl) * 0.01,
		...(G.o.slab && !q.drift
			? { drift: -min(0.15, 0.016 / max(0.05, len * G.L)) * s * (1 + (G.o.sweep || 0)), driftEnd: 1 }
			: {}),
	});
function knot(M, at, r, o = {}) {
	const { G } = M;
	const ax = dir(...at);
	const c = add(G.c, ax, G.K.R(ax) + r * 0.62);
	const u = nrm(crs(ax, [0, 0.3, 1]));
	const w = crs(ax, u);
	const n = 6;
	const ball = (f, t, k = 1) =>
		add(add(add(c, ax, cos(f) * r * 0.86 * k), u, sin(f) * cos(t) * r * k), w, sin(f) * sin(t) * r * k);
	const A = M.n;
	const no = M.no++;
	for (let j = 0; j <= 8; j++)
		for (let i = 0; i <= 14; i++) {
			const p = ball((j / 8) * PI, (i / 14) * TAU, 0.9);
			M.v(p, nrm(sub(p, c)), 8 + 0.02 + 0.96 * abs((i % 4) / 2 - 1), no + 0.5, [0, 1]);
		}
	for (let j = 0; j < 8; j++)
		for (let i = 0; i < 14; i++) {
			const a = A + j * 15 + i;
			const b = a + 1;
			const d = a + 15;
			const g = d + 1;
			M.idx.push(a, d, g, a, g, b);
		}
	for (let i = 0; i < n; i++) {
		const P = Array.from({ length: 12 }, (_, j) => {
			const t = j / 11;
			return ball(lerp(0.1, 0.8, t) * PI, (i / n) * TAU + t * 2.3, 1 - (i % 2) * 0.03);
		});
		const sp = finish(G, P, 0, { hint: p => sub(p, c) });
		M.lock(sp, {
			w: r * 0.5,
			h: r * 0.26,
			r0: 0.3,
			rise: 0.35,
			ts: 0.62,
			tp: 1.6,
			nv: 10,
			nb: 0.35,
			bend: (0.118 / r) * 0.8,
			inn: 4,
			edge: 0,
			mac: p => nrm(sub(p, c)),
		});
	}
	if (o.wisps !== 0)
		for (const a of o.messy ? [0.3, 1.2, 2.2, 3.1, 4.1, 5.2] : [0.6, 2.6, 4.4]) {
			const b = ball(1.9, a);
			const d = nrm(add(nrm(sub(b, c)), [0, 0.5, 0]));
			const sp = finish(
				G,
				[0, 0.33, 0.66, 1].map(t =>
					add(add(b, d, r * (o.messy ? 1.0 : 0.75) * t), [0, -1, 0], r * 0.45 * t * t),
				),
				0,
				{ hint: () => ax },
			);
			M.lock(sp, { w: r * 0.16, h: r * 0.09, ts: 0.3, nv: 7, nu: 2, inn: 4, bend: 0 });
		}
}
// A cloud of tight curls: one closed surface swollen into many small round puffs
function puff(M, p) {
	const { G } = M;
	const ball = !!p.at;
	const ax = ball ? dir(...p.at) : null;
	const r = (p.r || 0) * G.thick;
	const c = ball ? add(G.c, ax, G.K.R(ax) + r * 0.7) : G.c;
	const nu = ball ? 44 : 100;
	const nv = ball ? 22 : 40;
	const np = p.puffs || (ball ? 90 : 300);
	const size = p.size || 2.05 / sqrt(np);
	const amp = p.amp ?? (ball ? 0.16 * r : 0.0125);
	const edge = p.edge
		? a => p.edge.up + (p.edge.front || 0) * cos(a * RAD)
		: hairline(p.rise || 0, smooth(1.3, 2, G.k));
	const top = [0, 1, 0];
	const T = (p.thick || 0.05) * G.V * (1 + (G.L - 1) * 0.8);
	const F = new Float32Array(np * 3);
	const near = size * size * 0.55;
	const reach = Math.ceil((size * 1.35 * np) / 2) + 1;
	const A = M.n;
	const no = M.no++ + (M.reg === 0 ? 600 : 0);
	const P = [];
	const B = [];
	const D = [];
	for (let i = 0; i < np; i++) {
		const y = 1 - (2 * (i + 0.5)) / np;
		const a = i * 2.39996 + M.r() * 0.5;
		const q = sqrt(1 - y * y);
		const v = nrm([q * cos(a) + (M.r() - 0.5) * size * 0.5, y + (M.r() - 0.5) * size * 0.5, q * sin(a)]);
		F[i * 3] = v[0];
		F[i * 3 + 1] = v[1];
		F[i * 3 + 2] = v[2];
	}
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const az = (i / nu) * 360 - 180;
			const v = j / nv;
			let d;
			if (ball) d = dir(az, 90 - 180 * v);
			else {
				const e = dir(az, edge(az));
				const om = Math.acos(clamp(dot(top, e), -1, 1));
				const so = sin(om) || 1;
				d = nrm(
					add(
						[
							(top[0] * sin((1 - v) * om)) / so,
							(top[1] * sin((1 - v) * om)) / so,
							(top[2] * sin((1 - v) * om)) / so,
						],
						e,
						sin(v * om) / so,
					),
				);
			}
			let hi = -1;
			const at = Math.round(((1 - d[1]) / 2) * np - 0.5);
			const e1 = min(np - 1, at + reach);
			for (let q = max(0, at - reach); q <= e1; q++) {
				const x = F[q * 3] * d[0] + F[q * 3 + 1] * d[1] + F[q * 3 + 2] * d[2];
				if (x > hi) hi = x;
			}
			let b = hi < 1 - near ? 0 : 1 - (2 * (1 - hi)) / (size * size);
			b = sqrt(max(0, b));
			const pr = ball ? 1 : sqrt(max(0, 1 - v ** (p.round || 7)));
			const dep = ball
				? 0
				: T * (1 + (p.up || 0) * max(0, d[1]) + (p.side || 0) * abs(d[0]) + (p.back || 0) * max(0, -d[2]));
			const rad = ball
				? r * (1 - amp / r + (b * amp) / r)
				: G.K.R(d) + pr * (dep + (b - 0.5) * amp) - (1 - pr) * 0.004;
			P.push(add(c, d, rad));
			B.push(b * pr);
			D.push(d);
		}
	const N = P.map(() => [0, 0, 0]);
	const I = [];
	for (let j = 0; j < nv; j++)
		for (let i = 0; i < nu; i++) {
			const a = j * (nu + 1) + i;
			const b = a + 1;
			const d = a + nu + 1;
			const g = d + 1;
			for (const t of [
				[a, d, g],
				[a, g, b],
			]) {
				const n = crs(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
				for (const x of t) {
					N[x][0] += n[0];
					N[x][1] += n[1];
					N[x][2] += n[2];
				}
				I.push(...t);
			}
		}
	for (let j = 0; j <= nv; j++) {
		const a = j * (nu + 1);
		const b = a + nu;
		const n = add(N[a], N[b]);
		N[a] = n;
		N[b] = n;
	}
	P.forEach((q, i) => {
		const v = Math.floor(i / (nu + 1)) / nv;
		M.v(q, nrm(add(nrm(N[i]), D[i], 0.9)), 9.02 + 0.96 * B[i], no + 0.005 + 0.99 * v, [0, 1]);
	});
	for (const i of I) M.idx.push(A + i);
	return M;
}

// strands for other parts of the head list: records as in the guide
export function strandsOn(
	J,
	B,
	{ list, surface, scale, reg = 0, seed = 61, tag = 'st', name = 'strands_HAIR' },
) {
	const G = ground(J, B, { surface, scale });
	const M = new Hair(G, reg, seed);
	list.forEach((d, i) => {
		let sp;
		if (d.at === 'xyz') {
			const Q = d.pts;
			const n = Q.length - 1;
			const m = max(8, n * 6);
			const P = Array.from({ length: m + 1 }, (_, i) => {
				const f = (i / m) * n;
				const j = min(n - 1, Math.floor(f));
				const t = f - j;
				return [0, 1, 2].map(c => crom(Q[max(0, j - 1)][c], Q[j][c], Q[j + 1][c], Q[min(n, j + 2)][c], t));
			});
			sp = finish(G, P, 0, {
				hint: d.hint
					? () => d.hint
					: x => {
							const v = sub(x, G.c);
							return [v[0], v[1] * 0.25, v[2]];
						},
			});
		} else sp = spine(G, { ...d, len: d.len || 0 });
		if (d.loose) sp.sx = sp.L * (1 - d.loose);
		const C = d.loose
			? M.chain(tag + i, sp, d.joints || clamp(Math.round((sp.L * d.loose) / 0.07), 1, 5), {
					stiff: d.stiff ?? 0.5,
					grav: d.grav ?? 0.5,
					back: 0,
				})
			: null;
		const W = C ? x => M.hold(C, x) : undefined;
		if (d.as === 'braid') leaves(M, sp, C ? x => M.hold(C, x - sp.sx) : null, d.w, { end: d.end ?? 1 });
		else M.lay(sp, { h: d.w * 0.42, inn: reg, ...d, at: 0, pts: 0, len: 0, weigh: W });
	});
	return M.n ? M.piece({ name }) : null;
}
// The look that goes with PAINT, so anything hairy matches the hair and shares its shader
export const hairLook = (c, o = {}) => ({
	dye: [c[0], c[1] || c[0], c[2] || '#23252f', c[3] || c[0], c[0], c[0]],
	dyeing: false,
	dec: [o.tips || 0, o.inner ? 1 : 0, o.gloss || 0, 0],
	design: PAINT,
	key: 'mane',
});

const STANDS = {
	// [az, el, length, half width, from which share of the slider it is there]
	back: [
		[8, 82, 0.15, 0.03, 0],
		[-34, 72, 0.13, 0.03, 0],
		[40, 72, 0.13, 0.03, 0],
		[180, 78, 0.15, 0.032, 0],
		[96, 62, 0.12, 0.03, 0.2],
		[-98, 62, 0.12, 0.03, 0.2],
		[150, 58, 0.13, 0.031, 0.1],
		[-150, 58, 0.13, 0.031, 0.1],
		[180, 50, 0.12, 0.031, 0.3],
		[76, 42, 0.1, 0.027, 0.5],
		[-78, 42, 0.1, 0.027, 0.5],
		[118, 36, 0.1, 0.029, 0.45],
		[-118, 36, 0.1, 0.029, 0.45],
		[155, 28, 0.1, 0.029, 0.6],
		[-155, 28, 0.1, 0.029, 0.6],
		[92, 14, 0.08, 0.024, 0.8],
		[-92, 14, 0.08, 0.024, 0.8],
		[130, 8, 0.08, 0.026, 0.85],
		[-130, 8, 0.08, 0.026, 0.85],
		[180, 14, 0.09, 0.027, 0.8],
	],
	front: [
		[0, 58, 0.11, 0.026, 0],
		[-20, 56, 0.1, 0.025, 0],
		[21, 56, 0.1, 0.025, 0],
		[-42, 52, 0.09, 0.024, 0.3],
		[43, 52, 0.09, 0.024, 0.3],
		[10, 70, 0.12, 0.026, 0.5],
		[-12, 70, 0.12, 0.026, 0.5],
	],
};
function standing(M, L, E) {
	const s = E.o.stand || 0;
	if (!(s > 0)) return;
	const k = 0.45 + 0.55 * s;
	PART.licks(
		M,
		{
			turn: 0.13,
			list: L.filter(q => s >= q[4]).map(([a, e, l, w], i) => [
				a + ((i % 3) - 1) * 3,
				e,
				l * k * (1 + (i % 4) * 0.09),
				w * (0.8 + 0.2 * min(1.6, s)),
			]),
			wave: 0.003,
		},
		E,
	);
}
// from records to a hairstyle
const REG = { front: 1, sides: 2, back: 0, extra: 3 };
const SEED = { front: 3, sides: 11, back: 21, extra: 31 };

const under = (G, hat, [az, el]) => {
	if (!hat || hat.r.y >= 0.19) return null;
	const y = e => G.at(az, e, 0.008)[1] - G.c[1];
	const lim = hat.y0(az * RAD);
	if (y(el) < lim - 0.006) return null;
	let e = el;
	while (e > -40 && y(e) > lim - 0.026) e -= 2;
	return [az, e];
};
const loose = ch =>
	(ch.free ?? ch.n <= 2) ? { what: 'ear', hz: lerp(1.9, 3.6, clamp(ch.stiff ?? 0.6)), bend: 0.34 } : {};
const smoothTop = def => (def?.parts?.some(p => p.k === 'fan' && !p.as && p.top !== 0 && p.n > 5) ? 1 : 0);
export function style(group, def) {
	const tie =
		def.tie === 0
			? []
			: def.pair
				? [def.tie || def.pair].flatMap(([a, e]) => [
						[a, e],
						[-a, e],
					])
				: def.at
					? [def.tie || def.at]
					: [];
	return {
		n: def.n,
		at: tie,
		gather: def.parts.some(p => p.k === 'gather') ? 1 : undefined,
		heavy: def.heavy ?? (group === 'extra' && !def.light ? 1 : 0),
		light: def.light,
		gloss: def.gloss || 0,
		crown: def.crown,
		big: def.big,
		bell: def.bell,
		tags: def.tags,
		def,
		make: def.parts.length
			? (J, B, o = {}) => {
					const G = ground(J, B, o);
					const M = new Hair(
						G,
						REG[group],
						(def.seed ?? SEED[group]) + (group === 'extra' ? (o.slot || 0) * 7 : 0),
					);
					const ch = def.chain;
					const E = {
						s: 1,
						at: [0, 0],
						size: 1,
						turn: 0,
						up: 0,
						tag: 'x',
						o,
						C: null,
						ties: o.ties,
						hang: p => ({
							...p,
							at: p.at ? [p.at[0] * E.s, p.at[1]] : E.at,
							len: (p.len * lerp(1, E.size, 0.5)) / G.k,
							r: p.r * E.size,
							base: p.sink !== undefined ? G.at(...E.at, p.sink * G.V) : undefined,
						}),
					};
					const run = () => {
						for (const p of def.parts)
							if (!p.on || p.on === (E.s > 0 ? 'left' : 'right')) {
								const d = NOLOCK.has(p.k) ? 1 : 0;
								DEEP += d;
								PART[p.k]?.(M, p, E);
								DEEP -= d;
							}
					};
					if (group === 'front') {
						const C = [-38, 0, 38].map((a, i) => {
							const sp = spine(G, {
								pts: [
									[a * 0.4, 60, 0.012],
									[a, 24, 0.018],
									[a, -16, 0.012],
								],
							});
							sp.sx = sp.L * 0.55;
							sp.az = a;
							return M.chain('f' + i, sp, 1, { stiff: 0.8, back: 0, what: 'ear', bend: 0.22, grav: 0 });
						});
						E.fringe = a => C[a < -19 ? 0 : a > 19 ? 2 : 1];
						run();
						standing(M, STANDS.front, E);
					} else if (group === 'sides')
						both(s => {
							if ((o.side === 'left' && s < 0) || (o.side === 'right' && s > 0)) return;
							E.s = s;
							E.tag = 'sb' + (s > 0 ? 'L' : 'R');
							const lead = def.parts.find(
								p => p.k === 'side' && (!p.on || p.on === (s > 0 ? 'left' : 'right')),
							);
							E.C =
								ch && lead
									? [
											M.chain('s' + (s > 0 ? 'L' : 'R'), sidePath(G, lead.list[0], s), ch.n, {
												stiff: ch.stiff ?? 0.75,
												grav: ch.grav,
												...loose(ch),
											}),
										]
									: null;
							run();
						});
					else if (group === 'back') {
						if (ch) {
							const g = ch.lead || def.parts.find(p => p.k === 'fan');
							E.C = ch.at.map((a, i) =>
								M.chain('b' + i, guide(G, g, a), ch.n, {
									stiff: ch.stiff ?? 0.6,
									grav: ch.grav,
									...loose(ch),
								}),
							);
						}
						run();
						standing(M, STANDS.back, E);
					} else {
						const t = o.slot || 0;
						const hat = o.hat;
						const put = at => {
							const u = def.sink === 0 ? null : under(G, hat, at);
							if (u && def.light) return false;
							E.at = u || at;
							return true;
						};
						M.no = 180 + t * 120;
						E.size = 1 + (o.size || 0) * 0.5;
						E.up = (o.up || 0) * 24;
						E.turn = (o.turn || 0) * 34;
						if (def.pair)
							both(s => {
								if ((o.side === 'left' && s < 0) || (o.side === 'right' && s > 0)) return;
								E.s = s;
								E.tag = `x${t}${s > 0 ? 'L' : 'R'}`;
								if (put([(def.pair[0] + E.turn) * s, def.pair[1] + E.up])) run();
							});
						else {
							const s = def.one && o.side === 'right' ? -1 : 1;
							E.tag = 'x' + t;
							if (put([(def.at[0] + E.turn) * s, def.at[1] + E.up])) run();
						}
					}
					return M.n ? M.piece() : null;
				}
			: () => null,
	};
}
export { SETS } from './hairstyles.js';
export { Hair, ground, finish, look, dir, pack as ownColour, baryRest, from as wearer };
export const HAIR = { front: {}, sides: {}, back: {}, extra: {} };
export const addStyle = (group, key, def) => (HAIR[group][key] = style(group, def));
for (const g in HAIR) {
	addStyle(g, 'none', { n: 'None', parts: [] });
	for (const k in STYLES[g]) addStyle(g, k, STYLES[g][k]);
}

// custom locks name: [least, most, starting value]
export const LOCK = {
	az: [-180, 180, 0],
	el: [-60, 90, 50],
	len: [0.02, 0.9, 0.18],
	w: [0.003, 0.05, 0.016],
	thick: [0, 1, 0.4],
	curl: [-1, 1, 0],
	bend: [-1, 1, 0],
	lift: [0, 1, 0.15],
	twist: [-1, 1, 0],
	taper: [0, 1, 0.7],
	sway: [0, 1, 0.5],
};
export const MAXLOCKS = 24;
export const LOCKAS = ['lock', 'curl', 'plait'];
const num = (v, [a, b, d]) => (Number.isFinite(+v) && v !== null && v !== '' ? clamp(+v, a, b) : d);
const HEX = /^#[0-9a-f]{6}$/i;
// Anything from outside becomes a safe list of locks
export const cleanLocks = l =>
	(Array.isArray(l) ? l : [])
		.slice(0, MAXLOCKS)
		.filter(q => q && typeof q === 'object')
		.map(q => {
			const r = {};
			for (const k in LOCK) r[k] = Math.round(num(q[k], LOCK[k]) * 1e4) / 1e4;
			r.c = HEX.test(q.c) ? q.c.toLowerCase() : [0, 1, 2].includes(q.c) ? q.c : 0;
			if (LOCKAS.includes(q.as) && q.as !== 'lock') r.as = q.as;
			if (q.pair) r.pair = 1;
			return r;
		});

function lockPath(G, l, s = 1) {
	const az = l.az * s;
	const a = az * RAD;
	const e = l.el * RAD;
	const up = dir(az, l.el);
	const dn = [sin(a) * sin(e), -cos(e), cos(a) * sin(e)];
	const sd = crs(up, dn);
	const len = l.len < 0.12 ? l.len : 0.12 + (l.len - 0.12) / G.k;
	const N = clamp(Math.ceil(len / 0.018), 9, 44);
	const ds = len / N;
	const front = cos(a) > 0.35 ? 1 : -1;
	const gap = 0.006 + l.w * 0.35;
	const P = [G.at(az, l.el, -0.003)];
	let p = P[0];
	let T = nrm(
		add([dn[0] * (1 - l.lift), dn[1] * (1 - l.lift), dn[2] * (1 - l.lift)], up, l.lift * 1.2 + 0.1),
	);
	let O = nrm(add(up, T, -dot(up, T)));
	for (let i = 1; i <= N; i++) {
		const u = i / N;
		const h = nrm([p[0] - G.c[0] + up[0] * 0.02, 0, p[2] - G.c[2] + up[2] * 0.02]);
		const pull = min(1, ds / 0.055) * (1 - l.lift * 0.93) * (1 - abs(l.curl) * u * 0.85);
		T = nrm(mixv(T, nrm([h[0] * (0.05 + l.lift * 0.7), -1, h[2] * (0.05 + l.lift * 0.7)]), pull));
		T = nrm(add(T, sd, (l.bend * s * 1.7) / N));
		O = nrm(add(O, T, -dot(O, T)));
		const q = ((l.curl * 5.2 * u ** 1.5) / N) * 1.6;
		const C = cos(q);
		const Z = sin(q);
		const t = add([T[0] * C, T[1] * C, T[2] * C], O, Z);
		O = add([O[0] * C, O[1] * C, O[2] * C], T, -Z);
		T = t;
		p = add(p, T, ds);
		p = G.off(p, gap);
		if (l.lift < 0.7 && p[1] < G.c[1] - 0.1) p = G.clear(p, front, gap);
		P.push(p);
	}
	for (let j = 0; j < 2; j++)
		for (let i = 1; i < N; i++) P[i] = P[i].map((v, c) => v * 0.5 + (P[i - 1][c] + P[i + 1][c]) * 0.25);
	const sp = finish(G, P, 0, {
		hint: (x, t) => {
			const v = sub(x, G.c);
			const f = v[1] < 0 ? max(0, 1 + v[1] / 0.075) : 1;
			const n = nrm([v[0], v[1] * f, v[2]]);
			return l.lift > 0.5 ? add(n, dir(az, l.el - 80), 1) : n;
		},
	});
	sp.az = az;
	sp.sx = min(len * 0.35, 0.05);
	return sp;
}
// Colour of a lock packed into its place in the paint: 0 main, 1 tips, 2 streak, or its own
const pack = c => {
	if (!HEX.test(c)) return { reg: c === 1 ? 13 : c === 2 ? 5 : 0 };
	const v = [1, 3, 5].map(i => Math.round((parseInt(c.slice(i, i + 2), 16) / 255) * 63));
	const b = v[0] * 4096 + v[1] * 64 + v[2];
	return { reg: 16 + (b >> 15), no: b & 32767 };
};
const sided = list =>
	list.flatMap((l, i) =>
		l.pair && abs(l.az) > 1 && abs(l.az) < 179
			? [
					[l, 1, i],
					[l, -1, i],
				]
			: [[l, 1, i]],
	);
export function locks(list, J, B, o = {}) {
	const G = ground(J, B, {
		scale: o.scale,
		surface: o.surface,
		rim: o.rim,
		arms: o.arms,
		dome: o.dome,
		splitAt: o.splitAt,
	});
	const M = new Hair(G, 0, 51);
	M.no = 700;
	for (const [l, s, i] of sided(cleanLocks(list))) {
		const sp = lockPath(G, l, s);
		const n = !o.still && l.sway > 0.02 && l.len > 0.05 ? clamp(Math.round(l.len / 0.09), 1, 5) : 0;
		const C = n
			? M.chain(`c${i}${s > 0 ? 'a' : 'b'}`, sp, n, {
					stiff: lerp(1, 0.28, l.sway),
					grav: l.lift > 0.5 ? 0 : l.sway * 1.3,
				})
			: null;
		const W = C ? d => M.hold(C, d) : undefined;
		const k = pack(l.c);
		const q = { reg: k.reg, inn: k.reg, id: k.no, weigh: W, edge: 1 };
		if (l.as === 'plait') {
			leaves(M, sp, C ? d => M.hold(C, d - sp.sx) : null, l.w * 0.75, {
				end: 0.96,
				q: { reg: k.reg, inn: k.reg, id: k.no },
			});
			continue;
		}
		if (l.as === 'curl') {
			M.curl(sp, { ...q, w: l.w, cr: l.w * 1.15, ts: lerp(0.9, 0.5, l.taper), from: 0.02, hand: s });
			continue;
		}
		M.lock(sp, {
			...q,
			w: l.w,
			h: l.w * lerp(0.14, 0.95, l.thick),
			ih: lerp(0.35, 0.95, l.thick),
			r0: 0.38,
			rise: 0.24,
			ts: lerp(0.88, 0.12, l.taper),
			tp: lerp(2.6, 1.25, l.taper),
			e: l.taper < 0.5 ? lerp(0.85, 0, l.taper * 2) : 0,
			twist: l.twist * PI * 1.5 * s,
			nv: clamp(Math.round(6 + sp.L / 0.028), 8, 24),
			nb: 0.45,
		});
	}
	return M.n ? M.piece({ name: 'locks_HAIR' }) : null;
}
const baryRest = hit => {
	const R = hit.object?.geometry?.attributes?.aRest;
	const f = hit.face;
	if (!R || !f) return null;
	const b = hit.barycoord ? [hit.barycoord.x, hit.barycoord.y, hit.barycoord.z] : [1 / 3, 1 / 3, 1 / 3];
	return [0, 1, 2].map(c => [f.a, f.b, f.c].reduce((s, v, i) => s + R.getComponent(v, c) * b[i], 0));
};
const from = h =>
	h?.av ? { B: h.av.B, scale: 1 + (h.cfg?.shape?.head || 0) * 0.22, surface: h.cfg?.hairSurface } : h || {};
// Where a tap landed, as { az, el } for a new lock
export function pick(hit, who) {
	const { B, surface } = from(who);
	const p = baryRest(hit);
	if (!p || !(surface || B)) return null;
	const d = nrm(sub(p, surface?.c || skull(B).c));
	return {
		az: Math.round((atan2(d[0], d[2]) / RAD) * 10) / 10,
		el: Math.round(clamp(asin(clamp(d[1], -1, 1)) / RAD, -60, 90) * 10) / 10,
	};
}
// Which lock in the list was tapped, or -1
export function hitLock(hit, list, who) {
	const w = from(who);
	const p = baryRest(hit);
	if (!p || !w.B || (hit.object?.name && hit.object.name !== 'locks_HAIR')) return -1;
	const G = ground(w.B.J, w.B, { scale: w.scale, surface: w.surface });
	let best = 1;
	let at = -1;
	for (const [l, s, i] of sided(cleanLocks(list)))
		for (const q of lockPath(G, l, s).P) {
			const d = hypot(...sub(p, q)) / (l.w * (l.as === 'curl' ? 2.6 : 1.25) + 0.006);
			if (d < best) {
				best = d;
				at = i;
			}
		}
	return at;
}

// While a finger drags: swaps only the locks' own mesh, fixed to the head (no swing)
export function previewLocks(hero, list) {
	const m = hero.meshes?.find(q => q.name === 'locks_HAIR');
	if (!m) return false;
	const w = from(hero);
	const p = locks(list, w.B.J, w.B, { ...w, still: 1 });
	const g = m.geometry;
	const n = p ? p.n : 0;
	const hd = hero.av.skel.bones.indexOf(hero.av.bones[H('C_Head')]);
	const pos = new Float32Array(n * 3);
	const si = new Uint16Array(n * 4).fill(hd);
	const sw = new Float32Array(n * 4);
	for (let i = 0; i < n; i++) {
		pos.set(hero.av.W([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], 'hair'), i * 3);
		sw[i * 4] = 1;
	}
	const put = (k, a, c) => g.setAttribute(k, new THREE.BufferAttribute(a, c));
	g.dispose();
	put('position', pos, 3);
	put('normal', p ? p.nor : pos, 3);
	put('aRest', p ? p.pos : pos, 3);
	put('uv', p ? p.uv : new Float32Array(0), 2);
	put('skinIndex', si, 4);
	put('skinWeight', sw, 4);
	g.setIndex(new THREE.BufferAttribute(new Uint32Array(p ? p.idx : []), 1));
	m.boundingSphere = m.boundingBox = null;
	m.userData.preview = 1;
	return true;
}
// Root and tip of lock i in world space, for drawing handles on a live hero
export function lockEnds(list, i, hero, mirror) {
	const w = from(hero);
	const l = cleanLocks(list)[i];
	if (!l || !w.B) return null;
	const s = mirror ? -1 : 1;
	const sp = lockPath(ground(w.B.J, w.B, w), l, s);
	const bone = hero.av.bones[H('C_Head')];
	const jh = hero.av.J[H('C_Head')];
	const out = p => {
		const q = hero.av.W(p, 'hair');
		return new THREE.Vector3(q[0] - jh[0], q[1] - jh[1], q[2] - jh[2])
			.applyMatrix4(bone.matrixWorld)
			.toArray();
	};
	const m = hero.meshes?.find(q => q.name === 'locks_HAIR');
	let tip = out(sp.P[sp.P.length - 1]);
	if (m && !m.userData.preview) {
		let b = null;
		for (let k = 40; k > 0 && !b; k--) b = hero.av.bones[`hair:c${i}${s > 0 ? 'a' : 'b'}_${k}`];
		if (b) tip = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray();
	}
	return { root: out(sp.P[0]), tip };
}

// Everything for one head of hair
let OWN = null;
export const ownStrands = f => {
	OWN = f;
}; // z/strands.js puts its builder in here
export function mane(h, scale = 1, surface) {
	const ex = (h.extra || []).slice(0, 3);
	const of = (g, q) => HAIR[g][q?.s];
	const custom = cleanLocks(h.locks);
	const lean = max(
		0,
		ex.reduce((a, x) => a + (of('extra', x)?.heavy || 0), 0) +
			['front', 'sides', 'back'].reduce((a, g) => a + (of(g, h[g])?.heavy || 0), 0) +
			(custom.length > 12 ? 1 : 0) -
			1,
	);
	const hat = h.hat && h.hat.r?.y < 0.19 ? h.hat : null;
	const gear = [];
	const full = h.back && h.back.s !== 'none' ? (of('back', h.back)?.crown ?? 1) : 0.4;
	const opened = !!(h.strands && OWN);
	const put = (g, q, slot) => {
		const d = of(g, q);
		if (!d || q.s === 'none') return;
		gear.push({
			key: 'mane',
			make: (J, B) => {
				if (opened) {
					const p = watch({ base: 1 }, () => build(J, B));
					return OWN.scalp ? OWN.scalp(h.strands, p, J, B, { scale, surface, rim: h.hat }) : p;
				}
				return build(J, B);
			},
		});
		function build(J, B) {
			let ties = ex.flatMap(x => of('extra', x)?.at || []);
			if (hat && ties.length) {
				const G = ground(J, B, { surface, dome: full });
				ties = ties.map(t => under(G, hat, t) || t);
			}
			return d.make(J, B, {
				...q.o,
				scale,
				surface,
				lean,
				hat,
				rim: h.hat,
				arms: h.glasses ? 1 : 0,
				big:
					g === 'back' || g === 'sides'
						? max(0, q.o?.vol || 0) * (of('back', h.back)?.big ?? 0.028) * (g === 'sides' ? 0.6 : 1)
						: 0,
				bell: of('back', h.back)?.big ? of('back', h.back).bell || [0.06, 0.2, 0.22] : undefined,
				dome: full,
				shell: g === 'back' ? smoothTop(d) : 0,
				slab: h.build === 'chunk' ? 1 : 0,
				streak: h.streak ? h.at || 0 : undefined,
				tied: of('back', h.back)?.gather ? 1 : 0,
				streaks: h.streaks || 1,
				splitAt: h.two === 'half' ? h.at2 || 0 : 0,
				slot,
				ties,
			});
		}
	};
	put('back', h.back);
	put('sides', h.sides);
	if (h.sidesR) put('sides', h.sidesR);
	put('front', h.front);
	ex.forEach((x, i) => put('extra', x, i));
	if (opened)
		gear.push({
			key: 'mane',
			make: (J, B) =>
				OWN(h.strands, J, B, { scale, surface, rim: h.hat, splitAt: h.two === 'half' ? h.at2 || 0 : 0 }),
		});
	if (custom.length)
		gear.push({
			key: 'mane',
			make: (J, B) =>
				locks(custom, J, B, {
					scale,
					surface,
					rim: h.hat,
					arms: h.glasses ? 1 : 0,
					dome: full,
					splitAt: h.two === 'half' ? h.at2 || 0 : 0,
				}),
		});
	const c = [...h.c];
	const m = c[0];
	const two = h.two || 'none';
	const c2 = HEX.test(h.c2) ? h.c2 : '#ffffff';
	if (two === 'under') c[3] = c2;
	if (two === 'fringe') c[4] = c2;
	if (two === 'tails') c[5] = c2;
	const half =
		two === 'half'
			? 1 +
				[1, 3, 5].reduce((a, i) => a * 64 + Math.round((parseInt(c2.slice(i, i + 2), 16) / 255) * 63), 0) +
				(clamp(h.at2 || 0, -1, 1) * 0.5 + 0.5) * 0.9
			: 0;
	const gloss = max(...['front', 'sides', 'back'].map(g => of(g, h[g])?.gloss || 0));
	return {
		gear,
		look: {
			mane: {
				dye: [m, c[1] || m, c[2] || '#23252f', c[3] || m, c[4] || m, c[5] || m],
				dyeing: false,
				dec: [h.tips || 0, (two === 'under' ? 2 : h.inner ? 1 : 0) + (opened ? 0.25 : 0), gloss, half],
			},
		},
	};
}
