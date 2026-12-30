import * as THREE from 'three';
import { solidOnes, paintOf, noted, KIT } from './placed.js';
import { assembled } from './solids.js';
import { carryAlong, PLAIN } from './owntail.js';
import { wave, layers } from './wave.js';
import { shapeOf, PART } from './shape.js';
const { abs, min, max, hypot, sin, cos, round, ceil, floor, sqrt, sign, PI, cbrt } = Math;
const TAU = PI * 2;
const RAD = PI / 180;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => {
	const t = cl((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => {
	const l = hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// what is saved

export const MAXSTRIPS = 24;
export const MAXPOINTS = 24;
const DARK = ['#3a3f50', '#5b6480', '#d4d8e4'];
const CLOTH = ['#d8dae4', '#a9b0c4', '#d4d8e4'];
const METAL = ['#c9ccd6', '#8a90a4', '#d4d8e4'];
// lim: width from and to
export const KINDS = {
	strap: { n: 'Strap', w: 240, lim: [60, 1500], t: 26, c: DARK, span: 0.045 },
	band: { n: 'Band', w: 600, lim: [80, 2500], t: 16, c: CLOTH, span: 0.022 },
	ribbon: { n: 'Ribbon', w: 300, lim: [40, 1500], t: 9, c: ['#c8283c', '#a3203a', '#d4d8e4'], span: 0.016 },
	cord: { n: 'Cord', w: 80, lim: [20, 800], t: 80, c: ['#c9a878', '#8a6a44', '#d4d8e4'], span: 0.03 },
	chain: { n: 'Chain', w: 110, lim: [40, 800], t: 20, c: METAL, span: 0.03 },
	lace: {
		n: 'Lace',
		w: 320,
		lim: [80, 1500],
		t: 8,
		c: ['#f4f1ea', '#e0dace', '#d4d8e4'],
		span: 0.016,
		side: 1,
	},
	ruffle: {
		n: 'Ruffle',
		w: 450,
		lim: [80, 2500],
		t: 10,
		c: ['#f4f1ea', '#e0dace', '#d4d8e4'],
		span: 0.016,
		side: 1,
	},
	pleats: {
		n: 'Pleats',
		w: 700,
		lim: [100, 3000],
		t: 10,
		c: ['#3a5ac8', '#28408a', '#d4d8e4'],
		span: 0.016,
		side: 1,
	},
	bare: { n: 'Only the row', w: 100, lim: [20, 500], t: 0, c: METAL, span: 0.02 },
};
export const ENDS = { knot: 'Knot', tassel: 'Tassel', ball: 'Ball', tip: 'Tip' }; // x: [start, end] what sits on an open end
export const ROWS = {
	stud: 'Studs',
	spike: 'Spikes',
	tooth: 'Teeth',
	button: 'Buttons',
	bead: 'Beads',
	ring: 'Rings',
	cross: 'Crosses',
	drop: 'Drops',
};
const HEX = /^#[0-9a-f]{6}$/i;
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? round(cl(v, a, b)) : d);
export function cleanStrips(list) {
	const out = [];
	for (const q of Array.isArray(list) ? list : []) {
		if (out.length >= MAXSTRIPS) break;
		if (!q || typeof q !== 'object' || !own(KINDS, q.k) || !Array.isArray(q.p)) continue;
		const K = KINDS[q.k];
		const p = q.p
			.slice(0, MAXPOINTS)
			.filter(a => Array.isArray(a) && a.length >= 6)
			.map(a => {
				const r = [0, 1, 2]
					.map(i => num(a[i], -25000, 25000, 0))
					.concat([3, 4, 5].map(i => num(a[i], -100, 100, 0)));
				if (!r[3] && !r[4] && !r[5]) r[5] = 100;
				r.push(typeof a[6] === 'string' && /^[a-z0-9]{1,16}$/i.test(a[6]) ? a[6] : 'body');
				return r;
			});
		if (p.length < 2) continue;
		const r = {
			k: q.k,
			p,
			w: num(q.w, ...K.lim, K.w),
			t: num(q.t, 0, 300, K.t),
			a: num(q.a, -90, 90, 0),
			c: K.c.map((c, i) => (HEX.test(q.c?.[i]) ? q.c[i].toLowerCase() : c)),
		};
		if (q.o && p.length > 2) r.o = 1;
		if (q.g) r.g = 1;
		if (q.m) r.m = 1;
		if (q.u) r.u = 1;
		if (typeof q.s === 'number') r.s = num(q.s, -100, 100, 0);
		if (Array.isArray(q.e) && !r.o) {
			const e = [0, 1].map(i => num(q.e[i], 0, 9000, 0));
			if (e[0] || e[1]) r.e = e;
		}
		if (Array.isArray(q.x) && !r.o && !K.side && q.k !== 'bare') {
			const x = [0, 1].map(i => (own(ENDS, q.x[i]) ? q.x[i] : 0));
			if (x[0] || x[1]) r.x = x;
		}
		if (num(q.n, 1, 999, 0)) r.n = num(q.n, 1, 999, 0);
		if (Array.isArray(q.j) && !r.o) {
			const j = [0, 1].map(i =>
				Array.isArray(q.j[i]) && num(q.j[i][0], 1, 999, 0)
					? [num(q.j[i][0], 1, 999, 0), num(q.j[i][1], 0, 1000, 0)]
					: 0,
			);
			if (j[0] || j[1]) r.j = j;
		}
		if (q.h && num(q.h.n, 1, 8, 1) > 1)
			r.h = { n: num(q.h.n, 1, 8, 1), d: num(q.h.d, -1500, 1500, 200) || 200, g: num(q.h.g, -30, 60, 0) };
		if (typeof q.f === 'number') r.f = num(q.f, 0, 100, 50);
		if (q.l > 1) r.l = num(q.l, 1, 3, 1);
		if (typeof q.b === 'number') r.b = num(q.b, 0, 100, 50);
		if (q.r && (own(ROWS, q.r.k) || q.r.k === 'own'))
			r.r = {
				k: q.r.k,
				...(q.r.k === 'own' ? { i: num(q.r.i, 0, 11, 0) } : {}),
				s: num(q.r.s, 20, 800, 90),
				g: num(q.r.g, 0, 1500, 90),
				d: num(q.r.d, -90, 90, 0),
				m: num(q.r.m, -100, 100, 0),
				c: HEX.test(q.r.c) ? q.r.c.toLowerCase() : '#d4d8e4',
			};
		if (r.r && num(q.r.n, 0, 60, 0)) {
			r.r.n = num(q.r.n, 1, 60, 1);
			r.r.x = num(q.r.x, 0, 100, 50);
		}
		if (r.r && num(q.r.y, -300, 300, 0)) r.r.y = num(q.r.y, -300, 300, 0);
		if (r.r && num(q.r.l, 1, 3, 1) > 1) r.r.l = num(q.r.l, 1, 3, 1);
		if (typeof q.z === 'number' && q.b !== undefined && num(q.z, 40, 160, 100) !== 100)
			r.z = num(q.z, 40, 160, 100);
		out.push(r);
	}
	return out;
}
const mirrored = q => ({ ...q, p: q.p.map(a => [-a[0], a[1], a[2], -a[3], a[4], a[5], a[6]]) });

// finding the surface Loose things carry a strip only when a point was put on them
const LOOSE = /^(hair|mane|headfur|cape|back|backpiece|clipped|wings|tail|floating)$/;
const CELL = 0.022;
class Grid {
	constructor(A, T) {
		let lo = [9, 9, 9];
		let hi = [-9, -9, -9];
		for (const { P, n } of A)
			for (let v = 0; v < n * 3; v++) {
				const k = v % 3;
				const x = P[v];
				if (x < lo[k]) lo[k] = x;
				if (x > hi[k]) hi[k] = x;
			}
		lo = lo.map(v => max(v, -3));
		hi = hi.map(v => min(v, 3));
		this.lo = lo;
		this.n = hi.map((v, k) => max(1, ceil((v - lo[k]) / CELL) + 1));
		this.head = new Int32Array(this.n[0] * this.n[1] * this.n[2]).fill(-1);
		this.next = new Int32Array(T * 3);
		this.tri = new Int32Array(T * 3);
		this.used = 0;
		this.stamp = new Int32Array(T);
		this.now = 0;
	}
	put(t, a, b) {
		const { lo, n, head } = this;
		const q = [0, 0, 0, 0, 0, 0];
		for (let k = 0; k < 3; k++) {
			q[k] = cl(floor((a[k] - lo[k]) / CELL), 0, n[k] - 1);
			q[k + 3] = cl(floor((b[k] - lo[k]) / CELL), 0, n[k] - 1);
		}
		for (let y = q[1]; y <= q[4]; y++)
			for (let z = q[2]; z <= q[5]; z++)
				for (let x = q[0]; x <= q[3]; x++) {
					const c = x + n[0] * (z + n[2] * y);
					if (this.used === this.tri.length) {
						const g = o => {
							const r = new Int32Array(o.length * 2);
							r.set(o);
							return r;
						};
						this.next = g(this.next);
						this.tri = g(this.tri);
					}
					this.tri[this.used] = t;
					this.next[this.used] = head[c];
					head[c] = this.used++;
				}
	}
	// every triangle in the cells of a box, each one once
	box(a, b, fn) {
		const { lo, n, head, next, tri, stamp } = this;
		const w = ++this.now;
		const q = [0, 0, 0, 0, 0, 0];
		for (let k = 0; k < 3; k++) {
			q[k] = max(0, floor((a[k] - lo[k]) / CELL));
			q[k + 3] = min(n[k] - 1, floor((b[k] - lo[k]) / CELL));
		}
		for (let y = q[1]; y <= q[4]; y++)
			for (let z = q[2]; z <= q[5]; z++)
				for (let x = q[0]; x <= q[3]; x++)
					for (let e = head[x + n[0] * (z + n[2] * y)]; e >= 0; e = next[e])
						if (stamp[tri[e]] !== w) {
							stamp[tri[e]] = w;
							fn(tri[e]);
						}
	}
}
// nearest point of a triangle: [distance squared, and its three shares]
const near3 = (p, a, b, c) => {
	const ab = sub(b, a);
	const ac = sub(c, a);
	const ap = sub(p, a);
	const d1 = dot(ab, ap);
	const d2 = dot(ac, ap);
	let v = 0;
	let w = 0;
	if (!(d1 <= 0 && d2 <= 0)) {
		const bp = sub(p, b);
		const d3 = dot(ab, bp);
		const d4 = dot(ac, bp);
		if (d3 >= 0 && d4 <= d3) v = 1;
		else {
			const cp = sub(p, c);
			const d5 = dot(ab, cp);
			const d6 = dot(ac, cp);
			const vc = d1 * d4 - d3 * d2;
			const vb = d5 * d2 - d1 * d6;
			const va = d3 * d6 - d5 * d4;
			if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3 || 1);
			else if (d6 >= 0 && d5 <= d6) w = 1;
			else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6 || 1);
			else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
				w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
				v = 1 - w;
			} else {
				const k = 1 / (va + vb + vc || 1);
				v = vb * k;
				w = vc * k;
			}
		}
	}
	const e = add(add(ap, ab, -v), ac, -w);
	return [dot(e, e), 1 - v - w, v, w];
};

const REFJ = {
	L_UpperLeg: [0.0769, 0.8698, 0.0023],
	L_LowerLeg: [0.0566, 0.5176, -0.004],
	L_Foot: [0.0463, 0.1029, -0.0252],
	L_UpperArm: [0.1084, 1.2731, -0.006],
	L_LowerArm: [0.3274, 1.2629, -0.0041],
	L_Hand: [0.541, 1.2625, 0.0135],
	L_Middle1: [0.6071, 1.2708, 0.0183],
	C_Neck: [0, 1.3154, -0.0173],
	C_Head: [0, 1.3876, -0.008],
};
const marks = J => {
	const g = n => J['J_Bip_' + n] || J[n];
	const [h, k, a, s, e, w, m, n, d] = [
		'L_UpperLeg',
		'L_LowerLeg',
		'L_Foot',
		'L_UpperArm',
		'L_LowerArm',
		'L_Hand',
		'L_Middle1',
		'C_Neck',
		'C_Head',
	].map(g);
	return {
		h,
		s,
		trunk: [h[1], s[1], n[1], d[1], d[1] + 0.25],
		wide: [h[0] / 0.0769, s[0] / 0.1084, lerp(1, s[0] / 0.1084, 0.4), 1, 1],
		deep: [h[2], lerp(h[2], n[2], 0.85), n[2], d[2], d[2]],
		leg: [[a[0], 0, a[2]], a, k, h],
		arm: [s, e, w, m],
	};
};
const REF = marks(REFJ);
const along = (v, L) => {
	let i = 0;
	while (i < L.length - 2 && v > L[i + 1]) i++;
	return [i, (v - L[i]) / (L[i + 1] - L[i] || 1)];
};
const carry = (p, A, B) => {
	const g = p[0] < 0 ? -1 : 1;
	const x = abs(p[0]);
	const y = p[1];
	const z = p[2];
	const pick = (L, [i, t]) => lerp(L[i], L[i + 1], t);
	const T = along(y, A.trunk);
	const c = [T[0], cl(T[1])];
	let r = [(x * pick(B.wide, c)) / pick(A.wide, c), pick(B.trunk, T), z - pick(A.deep, c) + pick(B.deep, c)];
	const wl = 1 - ss(A.h[1] - 0.08, A.h[1], y);
	if (wl > 0) {
		const K = along(
			y,
			A.leg.map(q => q[1]),
		);
		const a = mix(A.leg[K[0]], A.leg[K[0] + 1], K[1]);
		const b = mix(B.leg[K[0]], B.leg[K[0] + 1], K[1]);
		r = mix(r, [x - a[0] + b[0], b[1], z - a[2] + b[2]], wl);
	}
	const wa = ss(A.s[0] - 0.005, A.s[0] + 0.045, x) * ss(A.s[1] - 0.24, A.s[1] - 0.16, y);
	if (wa > 0) {
		const K = along(
			x,
			A.arm.map(q => q[0]),
		);
		const a = mix(A.arm[K[0]], A.arm[K[0] + 1], K[1]);
		const b = mix(B.arm[K[0]], B.arm[K[0] + 1], K[1]);
		r = mix(r, [b[0], y - a[1] + b[1], z - a[2] + b[2]], wa);
	}
	return [r[0] * g, r[1], r[2]];
};
// A place on an own tail is saved on the tail as nobody has bent it, under a name of its own
const OWNTAIL = 'owntail';
const worn = k => (k === OWNTAIL ? 'tail' : k);
export class Near {
	constructor(hero) {
		this.hero = hero;
		const mk = marks(hero.av.B.J);
		this.body = abs(mk.h[1] - REF.h[1]) + abs(mk.s[0] - REF.s[0]) < 0.002 ? null : mk;
		const L = (this.L = solidOnes(hero)
			.filter(m => m.userData.key !== 'strips' && !m.userData.sticker)
			.map(m => {
				const g = m.geometry.attributes;
				return {
					m,
					key: m.userData.key,
					P: g.position.array,
					N: g.normal.array,
					R: g.aRest.array,
					I: m.geometry.index.array,
					si: g.skinIndex,
					sw: g.skinWeight,
					n: g.position.count,
				};
			}));
		let T = 0;
		for (const q of L) {
			q.t0 = T;
			T += floor(q.I.length / 3);
		}
		this.of = new Uint8Array(T);
		L.forEach((q, i) => this.of.fill(i, q.t0, q.t0 + floor(q.I.length / 3)));
		this.T = T;
		this.spots = new Map();
	}
	grid(rest) {
		const k = rest ? 'gr' : 'gp';
		if (this[k]) return this[k];
		const G = (this[k] = new Grid(
			this.L.map(q => ({ P: rest ? q.R : q.P, n: q.n })),
			this.T,
		));
		const a = [0, 0, 0];
		const b = [0, 0, 0];
		for (const q of this.L) {
			const X = rest ? q.R : q.P;
			const I = q.I;
			for (let i = 0; i < I.length; i += 3) {
				for (let e = 0; e < 3; e++) {
					const x = X[I[i] * 3 + e];
					const y = X[I[i + 1] * 3 + e];
					const z = X[I[i + 2] * 3 + e];
					a[e] = min(x, y, z);
					b[e] = max(x, y, z);
				}
				if (b[0] - a[0] + b[1] - a[1] + b[2] - a[2] < 1.2) G.put(q.t0 + i / 3, a, b);
			}
		}
		return G;
	}
	at(t, u) {
		const q = this.L[this.of[t]];
		const i = (t - q.t0) * 3;
		const V = [q.I[i], q.I[i + 1], q.I[i + 2]];
		const m = X =>
			[0, 1, 2].map(k => X[V[0] * 3 + k] * u[0] + X[V[1] * 3 + k] * u[1] + X[V[2] * 3 + k] * u[2]);
		return { q, V, u, o: m(q.P), n: nrm(m(q.N)), rest: () => m(q.R) };
	}
	// which arm or leg a triangle belongs to: 1 left, -1 right, 0 neither
	side(t) {
		const c = (this.sides ||= new Int8Array(this.T).fill(9));
		if (c[t] !== 9) return c[t];
		const q = this.L[this.of[t]];
		const v = q.I[(t - q.t0) * 3];
		const B = q.m.skeleton?.bones;
		let b = 0;
		let w = -1;
		for (let j = 0; j < 4; j++) {
			const k = q.sw.getComponent(v, j);
			if (k > w) ((w = k), (b = q.si.getComponent(v, j)));
		}
		const m =
			/^J_Bip_([LR])_(UpperArm|LowerArm|Hand|UpperLeg|LowerLeg|Foot|Toe|Thumb|Index|Middle|Ring|Little)/.exec(
				B?.[b]?.name || '',
			);
		return (c[t] = m ? (m[1] === 'L' ? 1 : -1) : 0);
	}
	// straight down from S against n: the first thing within reach
	ray(S, n, reach, ok, fits) {
		const G = this.grid(0);
		const { lo, n: N, head, next, tri, stamp } = G;
		const w = ++G.now;
		let best = null;
		let d0 = reach;
		let last = -1;
		for (let s = 0; s <= min(reach, d0 + CELL); s += 0.007) {
			const x = floor((S[0] - n[0] * s - lo[0]) / CELL);
			const y = floor((S[1] - n[1] * s - lo[1]) / CELL);
			const z = floor((S[2] - n[2] * s - lo[2]) / CELL);
			if (x < 0 || y < 0 || z < 0 || x >= N[0] || y >= N[1] || z >= N[2]) continue;
			const c = x + N[0] * (z + N[2] * y);
			if (c === last) continue;
			last = c;
			for (let e = head[c]; e >= 0; e = next[e]) {
				const t = tri[e];
				if (stamp[t] === w) continue;
				stamp[t] = w;
				const q = this.L[this.of[t]];
				if (ok && !ok(q.key)) continue;
				const P = q.P;
				const i = (t - q.t0) * 3;
				const a = q.I[i] * 3;
				const b = q.I[i + 1] * 3;
				const k = q.I[i + 2] * 3;
				const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
				const e2 = [P[k] - P[a], P[k + 1] - P[a + 1], P[k + 2] - P[a + 2]];
				const h = crs(scl(n, -1), e2);
				const D = dot(e1, h);
				if (abs(D) < 1e-14) continue;
				const f = 1 / D;
				const r = [S[0] - P[a], S[1] - P[a + 1], S[2] - P[a + 2]];
				const u = f * dot(r, h);
				if (u < -1e-5 || u > 1.00001) continue;
				const g = crs(r, e1);
				const v = -f * dot(n, g);
				if (v < -1e-5 || u + v > 1.00001) continue;
				const d = f * dot(e2, g);
				if (d >= 0 && d < d0 && !(fits && !fits(q.key, d, t))) {
					d0 = d;
					best = [t, 1 - u - v, u, v];
				}
			}
		}
		if (!best) return null;
		const r = this.at(best[0], best.slice(1));
		r.d = d0;
		r.tri = best[0];
		if (dot(r.n, n) < 0) r.n = scl(r.n, -1);
		return r;
	}
	closest(p, n, wide, ok) {
		const G = this.grid(1);
		let best = null;
		let d0 = wide * wide;
		for (const r of [0.012, 0.035, 0.08, 0.16, 0.3]) {
			const R = min(r, wide);
			G.box(
				p.map(v => v - R),
				p.map(v => v + R),
				t => {
					const q = this.L[this.of[t]];
					if (!ok(q.key)) return;
					const X = q.R;
					const i = (t - q.t0) * 3;
					const a = q.I[i] * 3;
					const b = q.I[i + 1] * 3;
					const c = q.I[i + 2] * 3;
					const z = near3(
						p,
						[X[a], X[a + 1], X[a + 2]],
						[X[b], X[b + 1], X[b + 2]],
						[X[c], X[c + 1], X[c + 2]],
					);
					if (z[0] >= d0) return;
					const N = q.N;
					const f =
						n[0] * (N[a] + N[b] + N[c]) +
						n[1] * (N[a + 1] + N[b + 1] + N[c + 1]) +
						n[2] * (N[a + 2] + N[b + 2] + N[c + 2]);
					const e = z[0] + (f > 1.2 ? 0 : f > 0 ? 1e-4 : 6e-3);
					if (e < d0) {
						d0 = e;
						best = [t, z[1], z[2], z[3], sqrt(z[0])];
					}
				},
			);
			if ((best && d0 <= R * R) || R >= wide) break;
		}
		if (!best) return null;
		const r = this.at(best[0], best.slice(1, 4));
		r.far = best[4];
		r.tri = best[0];
		if (dot(r.n, n) < 0) r.n = scl(r.n, -1);
		return r;
	}
	// the place of a saved point: on what it lay on, otherwise on whatever is worn there now
	spot(a) {
		const id = a.join();
		let s = this.spots.get(id);
		if (s !== undefined) return s;
		const p0 = [a[0] / 1e4, a[1] / 1e4, a[2] / 1e4];
		const key = worn(a[6]);
		let n = nrm([a[3], a[4], a[5]]);
		let p = this.home(p0);
		if (a[6] === OWNTAIL && this.bent) {
			[p, n] = carryAlong(this.hero.av.B.J, PLAIN, this.bent, p, n);
			n = nrm(n);
		}
		const same = this.closest(p, n, 0.035, k => k === key);
		if (same && same.far < 0.008) s = same;
		else {
			const firm = k => !LOOSE.test(k);
			const any = this.closest(p, n, 0.3, firm) || this.closest(p, n, 0.3, () => true);
			s =
				same && !(any && any.far < same.far - 0.006)
					? same
					: any && (this.ray(add(any.o, any.n, 0.16), any.n, 0.2, firm) || any);
		}
		if (this.spots.size > 4000) this.spots.clear();
		this.spots.set(id, s || null);
		return s || null;
	}
	// a place found under a finger (Still in z/placed.js) as a place of ours
	from({ mesh, t, u, flip }) {
		const q = this.L.find(l => l.m === mesh);
		if (!q) return null;
		const mid = X =>
			[0, 1, 2].map(k => X[t[0] * 3 + k] * u[0] + X[t[1] * 3 + k] * u[1] + X[t[2] * 3 + k] * u[2]);
		const n = nrm(mid(q.N));
		return { q, V: [...t], u: [...u], o: mid(q.P), n: flip ? scl(n, -1) : n, rest: () => mid(q.R) };
	}

	onRef(p) {
		return this.body ? carry(p, this.body, REF) : p;
	}

	swell(s, reach = 0.035) {
		const { P, R, n } = s.q;
		const r0 = s.rest();
		const p0 = s.o;
		let a = 0;
		let b = 0;
		let c = 0;
		for (let i = 0; i < n; i++) {
			const x = R[i * 3] - r0[0];
			const y = R[i * 3 + 1] - r0[1];
			const z = R[i * 3 + 2] - r0[2];
			const d = x * x + y * y + z * z;
			if (d > reach * reach) continue;
			a += sqrt(d);
			b += hypot(P[i * 3] - p0[0], P[i * 3 + 1] - p0[1], P[i * 3 + 2] - p0[2]);
			c++;
		}
		return c > 5 && a > 1e-4 ? cl(b / a, 0.5, 2.5) : 1;
	}
	// how much larger a place is than on the reference body, 1 where nothing changed
	grown(p) {
		if (!this.body) return 1;
		const a = carry(p, REF, this.body);
		let k = 1;
		for (let i = 0; i < 3; i++) {
			const q = p.slice();
			q[i] += 0.01;
			const b = carry(q, REF, this.body);
			k *= max(0.2, hypot(...sub(b, a)) / 0.01);
		}
		return cl(cbrt(k), 0.5, 2.5);
	}
	// the settings of an own tail, or null
	get bent() {
		return this.hero.tailOwn || null;
	}
	// a place of the reference body on this one, before any tail is bent
	home(p0) {
		let p = p0;
		if (this.body) {
			p = carry(p0, REF, this.body);
			for (let r = 0; r < 6; r++) p = add(p, sub(p0, carry(p, this.body, REF)), 0.8);
		}
		return p;
	}
	note(s) {
		let r = s.rest();
		let n = s.n;
		let key = s.q.key;
		const o = key === 'tail' && this.bent;
		if (o) {
			[r, n] = carryAlong(this.hero.av.B.J, o, PLAIN, r, n);
			key = OWNTAIL;
		}
		return [
			...(this.body ? carry(r, this.body, REF) : r).map(v => round(v * 1e4)),
			...n.map(v => round(v * 100)),
			key,
		];
	}
	// does a place belong to an arm or a hand?
	arm(s) {
		const B = (this.bones ||= this.L.find(q => q.m.isSkinnedMesh).m.skeleton.bones);
		const e = [...this.joints(s)].sort((a, b) => b[1] - a[1])[0];
		return /_[LR]_(UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(B[e?.[0]]?.name || '');
	}
	joints(s) {
		const M = new Map();
		for (let e = 0; e < 3; e++)
			for (let j = 0; j < 4; j++) {
				const w = s.q.sw.getComponent(s.V[e], j) * s.u[e];
				if (w > 1e-4) {
					const b = s.q.si.getComponent(s.V[e], j);
					M.set(b, (M.get(b) || 0) + w);
				}
			}
		return M;
	}
}

KIT.near = h => (h.strips ? (h.strips.near ||= new Near(h)) : (h.lines ||= new Near(h)));

// the line, laid on what is worn
const blur = (A, closed, rounds, f) => {
	const n = A.length;
	for (let r = 0; r < rounds; r++) {
		const B = A.slice();
		for (let i = 0; i < n; i++)
			A[i] = f(
				B[closed ? (i + n - 1) % n : max(0, i - 1)],
				B[i],
				B[closed ? (i + 1) % n : min(n - 1, i + 1)],
			);
	}
	return A;
};
export function further(near, S, closed, step, on) {
	const N = S.length;
	const at = i => S[closed ? (i + N) % N : cl(i, 0, N - 1)];
	const ok = key => on.has(key) || !LOOSE.test(key);
	const out = S.map((s, i) => {
		const t = nrm(sub(at(i + 1).o, at(i - 1).o));
		const d = nrm(crs(s.n, t));
		const p = add(s.o, d, step);
		const h = near.ray(add(p, s.n, 0.035), s.n, 0.11, ok);
		return h ? h : { ...s, o: p };
	});
	const f = (a, b, c) => mix(b, mix(a, c, 0.5), 0.34);
	for (let r = 0; r < 2; r++) {
		const O = out.map(s => s.o);
		out.forEach((s, i) => {
			if (!closed && (!i || i === N - 1)) return;
			s.o = f(O[(i + N - 1) % N], O[i], O[(i + 1) % N]);
		});
	}
	return out;
}
export function layLine(near, q, half, shift, below = [], ends = null, given = null) {
	const spots = given ? given.slice() : q.p.map(a => near.spot(a)).filter(Boolean);
	if (!given)
		for (let r = 0; r < 3; r++)
			for (let i = spots.length - 1; i >= (q.o ? 0 : 1); i--) {
				const a = spots[(i + spots.length - 1) % spots.length];
				const b = spots[i];
				const gap = hypot(...sub(b.o, a.o));
				if (gap < 0.05 || dot(a.n, b.n) > 0.35 || spots.length > 60) continue;
				const m = mix(a.o, b.o, 0.5);
				const sum = add(a.n, b.n);
				const flat = hypot(...sum) < 0.5;
				const along = nrm(sub(b.o, a.o));
				const up = flat ? nrm(sub([0, 1, 0], scl(along, along[1]))) : nrm(sum);
				const keys = new Set([a.q.key, b.q.key]);
				const h = near.ray(add(m, up, 0.14), up, 0.24, key => keys.has(key));
				if (h) spots.splice(i, 0, h);
			}
	if (ends)
		for (const i of [0, 1])
			if (ends[i] && spots.length) {
				const e = ends[i];
				const k = i ? spots.length - 1 : 0;
				const h = near.ray(add(e.p, e.n, 0.05), e.n, 0.11, key => !LOOSE.test(key)) || spots[k];
				spots[k] = { ...h, o: e.p, n: e.n };
			}
	const closed = !!q.o && spots.length > 2;
	const m = spots.length;
	if (m < 2) return null;
	const O = spots.map(s => s.o);
	const Nn = spots.map(s => s.n);
	const g = i => (closed ? ((i % m) + m) % m : cl(i, 0, m - 1));
	const segs = closed ? m : m - 1;
	const F = [];
	const K = [0];
	// a round curve through the points
	for (let i = 0; i < segs; i++) {
		const [a, b, c, d] = [O[g(i - 1)], O[i], O[g(i + 1)], O[g(i + 2)]];
		const L = max(1e-5, hypot(...sub(c, b)));
		const s1 = min(1, L / max(1e-5, hypot(...sub(b, a))));
		const s2 = min(1, L / max(1e-5, hypot(...sub(d, c))));
		for (let j = 0; j < 10; j++) {
			const t = j / 10;
			const t2 = t * t;
			const t3 = t2 * t;
			const m1 = [0, 1, 2].map(k => ((b[k] - a[k]) * s1 + (c[k] - b[k])) * 0.5);
			const m2 = [0, 1, 2].map(k => (c[k] - b[k] + (d[k] - c[k]) * s2) * 0.5);
			F.push({
				p: [0, 1, 2].map(
					k =>
						(2 * t3 - 3 * t2 + 1) * b[k] +
						(t3 - 2 * t2 + t) * m1[k] +
						(3 * t2 - 2 * t3) * c[k] +
						(t3 - t2) * m2[k],
				),
				n: nrm(mix(Nn[i], Nn[g(i + 1)], t)),
			});
		}
	}
	F.push(closed ? F[0] : { p: O[m - 1], n: Nn[m - 1] });
	for (let i = 1; i < F.length; i++) K.push(K[i - 1] + hypot(...sub(F[i].p, F[i - 1].p)));
	const T0 = K[K.length - 1];
	if (T0 < 0.004) return null;
	const n = cl(ceil(T0 / 0.0075), 5, 280);
	const N = closed ? n : n + 1;
	const C = [];
	let k = 1;
	for (let i = 0; i < N; i++) {
		const d = (i / n) * T0;
		while (k < F.length - 1 && K[k] < d) k++;
		const f = cl((d - K[k - 1]) / (K[k] - K[k - 1] || 1));
		C.push({ p: mix(F[k - 1].p, F[k].p, f), n: nrm(mix(F[k - 1].n, F[k].n, f)) });
	}
	// sagging: an open line hangs through in the middle, a ring hangs down in front
	if (q.s < 0) {
		const e = -q.s / 100;
		const z = C.map(c => c.p[2]);
		const z0 = min(...z);
		const z1 = max(...z);
		C.forEach((c, i) => {
			const t = i / (N - 1);
			const k = closed ? ((c.p[2] - z0) / (z1 - z0 || 1)) ** 2 * T0 * 0.16 : 4 * t * (1 - t) * T0 * 0.3;
			c.p = add(c.p, [0, -1, 0], k * e);
		});
	}
	const on = new Set(q.p.map(a => worn(a[6])));
	const ok = q.u ? key => on.has(key) || key === 'body' : key => on.has(key) || !LOOSE.test(key);
	const R = 0.09;
	const yN = near.hero.av.J.J_Bip_C_Neck[1] - 0.012;
	const most = (key, p) =>
		on.has(key) ? 0.03 : key === 'body' ? 0.012 : p[1] > yN && abs(p[0]) < 0.11 ? 0.022 : 0.065;
	const limb = spots.map(s => near.side(s.tri));
	const one = limb.every(v => v === limb[0]) ? limb[0] : 0;
	const mine = t => !one || near.side(t) !== -one;
	const look = (p, n) => near.ray(add(p, n, R), n, R * 2, ok, (key, d, t) => R - d < most(key, p) && mine(t));
	const hit = C.map(c => {
		const h = look(c.p, c.n);
		return h && abs(R - h.d) < 0.066 ? h : null;
	});
	const raw = hit.map(h => (h ? R - h.d : NaN));
	const half1 = C.map((c, i) => {
		const e = C[closed ? (i + 1) % N : min(N - 1, i + 1)];
		const p = mix(c.p, e.p, 0.5);
		const n = nrm(mix(c.n, e.n, 0.5));
		const h = look(p, n);
		return h && abs(R - h.d) < 0.066 ? R - h.d : NaN;
	});
	const low = raw.map((v, i) => {
		const l = [v, half1[i], half1[closed ? (i + N - 1) % N : max(0, i - 1)]].filter(e => !Number.isNaN(e));
		return l.length ? max(...l) : NaN;
	});
	let x;
	for (const B of below)
		for (let i = 0; i < N; i++) {
			const c = C[i];
			let h = -1;
			for (const b of B) {
				const d = sub(add(c.p, c.n, Number.isNaN(low[i]) ? 0 : low[i]), b.p);
				const e = dot(d, b.n);
				if (
					e > 0.05 ||
					e < -0.06 ||
					dot(b.n, c.n) < 0.3 ||
					abs(dot(d, b.t)) > b.step + 0.001 ||
					dot(d, b.s) > b.y1 + half * 0.7 + 0.001 ||
					dot(d, b.s) < b.y0 - half * 0.7 - 0.001
				)
					continue;
				h = max(h, dot(sub(add(b.p, b.n, b.h), c.p), c.n));
			}
			if (h > -1) low[i] = Number.isNaN(low[i]) ? h : max(low[i], h);
		}
	x = low.slice();
	// where nothing lies below, it goes straight on from its neighbours
	for (let i = 0; i < N; i++)
		if (Number.isNaN(low[i])) {
			let a = i;
			let b = i;
			let s = 0;
			while (s++ < N && Number.isNaN(low[a])) a = closed ? (a + N - 1) % N : max(0, a - 1);
			s = 0;
			while (s++ < N && Number.isNaN(low[b])) b = closed ? (b + 1) % N : min(N - 1, b + 1);
			const A = low[a];
			const B = low[b];
			x[i] = Number.isNaN(A) ? (Number.isNaN(B) ? 0 : B) : Number.isNaN(B) ? A : (A + B) / 2;
		}
	// taut: it rests on the high places and runs straight between them, up to the reach of its kind
	const span = q.s === undefined ? KINDS[q.k].span : (max(0, q.s) / 100) * 0.11;
	for (let r = 0; r < 160; r++)
		for (let i = 0; i < N; i++) {
			if (!closed && (!i || i === N - 1)) continue;
			const a = closed ? (i + N - 1) % N : i - 1;
			const b = closed ? (i + 1) % N : i + 1;
			const A = C[a];
			const B = C[b];
			const c = C[i];
			const l = low[i];
			let v = 0;
			for (let k = 0; k < 3; k++)
				v += ((A.p[k] + A.n[k] * x[a] + B.p[k] + B.n[k] * x[b]) / 2 - c.p[k]) * c.n[k];
			x[i] = Number.isNaN(l) ? v : cl(v, l, l + span);
		}
	const B0 = near.L.find(q => q.m.isSkinnedMesh).m.skeleton.bones;
	const swings = hit.map(h =>
		h ? [...near.joints(h)].reduce((a, [b, w]) => a + (/^J_Bip_/.test(B0[b]?.name || '') ? 0 : w), 0) : 0,
	);
	const cloth = swings.reduce((a, b) => a + b, 0) / N > 0.35;
	const P = C.map((c, i) => add(c.p, c.n, x[i] + (cloth ? 0.0046 : 0.0017)));
	const n3 = (a, b, c) => nrm([a[0] + b[0] * 2 + c[0], a[1] + b[1] * 2 + c[1], a[2] + b[2] * 2 + c[2]]);
	const nn = blur(
		hit.map((h, i) => (h ? h.n : C[i].n)),
		closed,
		5,
		n3,
	);
	const S = [];
	const Tn = [];
	for (let i = 0; i < N; i++) {
		const t = nrm(
			sub(P[closed ? (i + 1) % N : min(N - 1, i + 1)], P[closed ? (i + N - 1) % N : max(0, i - 1)]),
		);
		const s = nrm(crs(nn[i], t));
		Tn.push(t);
		S.push(s);
		nn[i] = nrm(crs(t, s));
	}

	const nV = 2 * cl(ceil(half / 0.012), 2, 7);
	const mid = nV / 2;
	const ys = Array.from({ length: nV + 1 }, (_, j) => ((j / nV) * 2 - 1) * half + shift);
	const H = ys.map(() => new Array(N));
	const W = ys.map(() => new Array(N));
	const wide = half > 0.004;
	for (let i = 0; i < N; i++) {
		const c = hit[i];
		const M0 = c && near.joints(c);
		ys.forEach((y, j) => {
			const e = 0.05 + abs(y) * 0.5;
			const h = wide
				? near.ray(
						add(add(P[i], S[i], y), nn[i], e),
						nn[i],
						e * 2,
						ok,
						(key, d, t) => e - d < 0.012 + abs(y) * 0.55 && mine(t),
					)
				: c;
			H[j][i] = !wide ? 0 : h ? cl(e - h.d, -0.8 * abs(y) - 0.002, 0.55 * abs(y) + 0.002) : NaN;
			W[j][i] = h ? near.joints(h) : M0;
		});
	}
	for (let i = 0; i < N; i++) if (Number.isNaN(H[mid][i])) H[mid][i] = 0;
	for (const e of [-1, 1])
		for (let j = mid + e; j >= 0 && j <= nV; j += e)
			for (let i = 0; i < N; i++) if (Number.isNaN(H[j][i])) H[j][i] = H[j - e][i];
	for (let j = 0; j <= nV; j++)
		for (let i = 0; i < N; i++) {
			for (let d = 1; d < N && !W[j][i]; d++)
				W[j][i] =
					W[mid][closed ? (i + d) % N : min(N - 1, i + d)] ||
					W[mid][closed ? (i + N - d) % N : max(0, i - d)];
			if (!W[j][i]) W[j][i] = new Map([[0, 1]]);
		}
	for (let i = 0; i < N; i++)
		for (let r = 0; r < nV * 2; r++)
			for (let j = 1; j < nV; j++) H[j][i] = max(H[j][i], (H[j - 1][i] + H[j + 1][i]) / 2 - 0.0006);
	if (KINDS[q.k].side && half > 0.015)
		for (let j = 0; j <= nV; j++) {
			if (j === mid) continue;
			const h = H[j];
			const l = h.slice();
			for (let r = 0; r < 60; r++)
				for (let i = 0; i < N; i++)
					if (closed || (i && i < N - 1))
						h[i] = max(l[i], (h[closed ? (i + N - 1) % N : i - 1] + h[closed ? (i + 1) % N : i + 1]) / 2);
		}
	for (const h of H) {
		const top = h.map((v, i) =>
			max(v, h[closed ? (i + 1) % N : min(N - 1, i + 1)], h[closed ? (i + N - 1) % N : max(0, i - 1)]),
		);
		for (let r = 0; r < 3; r++) {
			blur(h, closed, 1, (a, b, c) => (a + 2 * b + c) / 4);
			for (let i = 0; i < N; i++) h[i] = max(h[i], top[i] - 0.0004);
		}
	}
	const foot = hit.map(h => h && near.joints(h));
	for (let i = 0; i < N; i++)
		for (let d = 1; d < N && !foot[i]; d++)
			foot[i] =
				foot[closed ? (i + d) % N : min(N - 1, i + d)] || foot[closed ? (i + N - d) % N : max(0, i - d)];
	const merge = L => {
		const M = new Map();
		for (const [m, k] of L) for (const [b, w] of m) M.set(b, (M.get(b) || 0) + w * k);
		return M;
	};
	const steps =
		KINDS[q.k].side && half > 0.01
			? [1, 2, 4, 8, ...(half > 0.03 ? [8] : [])]
			: cloth
				? [1, 2, 3, 2]
				: [1, 1];
	for (const w of W)
		for (const d of steps) {
			const B = w.slice();
			const g = i => (closed ? ((i % N) + N) % N : cl(i, 0, N - 1));
			for (let i = 0; i < N; i++)
				w[i] = merge([
					[B[g(i - d)], 0.25],
					[B[i], 0.5],
					[B[g(i + d)], 0.25],
				]);
		}
	const seams = foot.map((m, i) =>
		merge(
			[
				[foot[closed ? (i + N - 1) % N : max(0, i - 1)] || m, 0.25],
				[m || new Map([[0, 1]]), 0.5],
				[foot[closed ? (i + 1) % N : min(N - 1, i + 1)] || m, 0.25],
			].filter(e => e[0]),
		),
	);
	const top = M => {
		const l = [...M].sort((a, b) => b[1] - a[1]).slice(0, 4);
		const s = l.reduce((a, b) => a + b[1], 0) || 1;
		return l.map(([b, w]) => [b, w / s]);
	};
	const len = [0];
	for (let i = 1; i <= (closed ? N : N - 1); i++) len.push(len[i - 1] + hypot(...sub(P[i % N], P[i - 1])));
	const T = len[len.length - 1];
	// one place along the line, d in metres. y: across, in metres from the line
	const back = new Map();
	const tops = new Map();
	const frame = d => {
		const id = round(d * 1e5);
		let r = back.get(id);
		if (r) return r;
		d = closed ? ((d % T) + T) % T : cl(d, 0, T);
		let i = 1;
		let z = len.length - 1;
		while (i < z) {
			const c = (i + z) >> 1;
			if (len[c] < d) i = c + 1;
			else z = c;
		}
		const f = cl((d - len[i - 1]) / (len[i] - len[i - 1] || 1));
		const a = i - 1;
		const b = i % N;
		const t = nrm(mix(Tn[a], Tn[b], f));
		const n0 = mix(nn[a], nn[b], f);
		const s = nrm(crs(n0, t));
		r = {
			p: mix(P[a], P[b], f),
			t,
			s,
			n: crs(t, s),
			h: H.map(h => lerp(h[a], h[b], f)),
			near: f < 0.5 ? a : b,
		};
		back.set(id, r);
		return r;
	};
	const across = y => cl((y - ys[0]) / (ys[nV] - ys[0] || 1)) * nV;
	const height = (F, y) => {
		if (!wide) return 0;
		const v = across(y);
		const j = min(nV - 1, floor(v));
		const f = v - j;
		const h = F.h;
		const a = h[max(0, j - 1)];
		const b = h[j];
		const c = h[j + 1];
		const d = h[min(nV, j + 2)];
		return (
			0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f)
		);
	};
	const joints = (F, y) => {
		const j = wide ? round(across(y)) : mid;
		const id = F.near * 16 + j;
		let r = tops.get(id);
		if (!r) tops.set(id, (r = top(W[j][F.near])));
		return r;
	};
	const feet = [];
	const seam = F => (feet[F.near] ||= top(seams[F.near]));
	return { T, closed, frame, height, joints, seam, spots, half, shift, hits: hit.filter(Boolean).length / N };
}

// shapes Points with colour, material and joints. reg: 0 plain, 4 shiny, 5 metal
class Shape {
	constructor() {
		this.pos = [];
		this.nor = [];
		this.col = [];
		this.reg = [];
		this.si = [];
		this.sw = [];
		this.idx = [];
	}
	// fn(i, j): { p, w, c, r }
	grid(ni, nj, fn, ci = 0, cj = 0, flip = 0) {
		const b = this.pos.length / 3;
		const nc = ni + (ci ? 0 : 1);
		const mj = nj + (cj ? 0 : 1);
		const id = (i, j) => b + (ci ? i % ni : i) * mj + (cj ? j % nj : j);
		const N = new Float32Array(nc * mj * 3);
		for (let i = 0; i < nc; i++)
			for (let j = 0; j < mj; j++) {
				const q = fn(i, j);
				this.pos.push(q.p[0], q.p[1], q.p[2]);
				this.col.push(q.c[0], q.c[1], q.c[2]);
				this.reg.push(q.r || 0);
				for (let k = 0; k < 4; k++) {
					this.si.push(q.w[k]?.[0] || 0);
					this.sw.push(q.w[k]?.[1] || 0);
				}
			}
		const P = this.pos;
		const tri = (x, y, z) => {
			if (flip) [y, z] = [z, y];
			const A = x * 3;
			const B = y * 3;
			const C = z * 3;
			const n = crs(
				[P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2]],
				[P[C] - P[A], P[C + 1] - P[A + 1], P[C + 2] - P[A + 2]],
			);
			if (dot(n, n) < 1e-20) return;
			this.idx.push(x, y, z);
			for (const e of [x, y, z]) for (let k = 0; k < 3; k++) N[(e - b) * 3 + k] += n[k];
		};
		for (let i = 0; i < ni; i++)
			for (let j = 0; j < nj; j++) {
				const [x, y, z, w] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
				tri(x, y, z);
				tri(x, z, w);
			}
		for (let v = 0; v < nc * mj; v++) {
			const n = nrm([N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]);
			this.nor.push(n[0], n[1], n[2]);
		}
	}
}
const rgb = (() => {
	const c = new THREE.Color();
	return h => {
		c.set(h);
		return [c.r, c.g, c.b];
	};
})();
// round about an axis: rows of [radius, height] from the foot to the top
const lathe = (S, A, rows, nu, w, c, r) =>
	S.grid(
		nu,
		rows.length - 1,
		(i, j) => {
			const a = (i / nu) * TAU;
			const [q, h] = rows[j];
			return { p: add(add(add(A.p, A.x, q * cos(a)), A.y, q * sin(a)), A.z, h), w, c, r };
		},
		1,
		0,
	);
// a round bar along a path of { p, x: any way that is not along the path, w }
const tube = (S, path, closed, rad, nv, w, c, r) => {
	const n = path.length;
	const at = i => path[closed ? ((i % n) + n) % n : cl(i, 0, n - 1)];
	S.grid(
		closed ? n : n - 1,
		nv,
		(i, j) => {
			const q = at(i);
			const t = nrm(sub(at(i + 1).p, at(i - 1).p));
			const y = nrm(crs(t, q.x));
			const x = crs(y, t);
			const a = (j / nv) * TAU;
			return { p: add(add(q.p, x, rad * cos(a)), y, rad * sin(a)), w: q.w || w, c, r };
		},
		closed,
		1,
		1,
	);
};
const stations = (T, step, closed, ends) => {
	if (closed) {
		const n = max(6, ceil(T / step));
		return Array.from({ length: n }, (_, i) => (i / n) * T);
	}
	const e = ends.filter(v => v < T * 0.45);
	const a = e[e.length - 1] || 0;
	const n = max(1, ceil((T - a * 2) / step));
	const m = Array.from({ length: n + 1 }, (_, i) => a + ((T - a * 2) * i) / n);
	return [
		...e.slice(0, -1),
		...m,
		...e
			.slice(0, -1)
			.reverse()
			.map(v => T - v),
	];
};

const section = n => [
	[-1, 0.28],
	[-0.965, 0.78],
	[-0.9, 1],
	[-0.8, 1],
	...Array.from({ length: n + 1 }, (_, i) => {
		const v = ((i / n) * 2 - 1) * 0.79;
		return [v, 1.04 - v * v * 0.06];
	}),
	[0.8, 1],
	[0.9, 1],
	[0.965, 0.78],
	[1, 0.28],
	[1, -0.25],
	[0, -0.25],
	[-1, -0.25],
];
// Straps, bands and ribbons: a flat section with rounded edges
function flat(S, L, q, C, up) {
	const half = q.w / 2e4;
	const TOP = section(2 * cl(ceil(half / 0.01), 2, 10));
	const th = max(4, q.t) / 1e4;
	const A = q.a * RAD;
	const ca = cos(A);
	const sa = sin(A);
	const edge = q.k === 'strap' || (q.k === 'band' && q.t > 24);
	const D = stations(L.T, 0.0075, L.closed, [0, 0.0007, 0.0022, 0.005]);
	const rd = min(0.005, half * 0.8);
	S.grid(
		L.closed ? D.length : D.length - 1,
		TOP.length,
		(i, j) => {
			const d = D[i];
			const F = L.frame(d);
			const e = L.closed ? rd : min(d, L.T - d);
			const k = sqrt(max(0, 1 - (1 - min(1, e / rd)) ** 2));
			const [v, z] = TOP[j];
			const y = v * (half - rd * (1 - k)) + L.shift;
			const o = L.height(F, y) * ca * ca + z * th * (e < 1e-6 ? 0 : 1);
			return {
				p: add(add(F.p, F.s, y * ca - o * sa), F.n, y * sa + o * ca),
				w: L.joints(F, y),
				c: edge && abs(v) >= 0.8 ? C[1] : C[0],
				r: q.k === 'ribbon' ? 4 : 0,
			};
		},
		L.closed,
		1,
	);
	up.h = th;
}
// A cord of three strands, twisted
function cord(S, L, q, C, up) {
	const R = q.w / 2e4;
	const nr = R > 0.012 ? 24 : 12;
	const D = stations(L.T, max(0.0032, min(R * 0.45, 0.0075)), L.closed, [0, 0.0006, R * 0.5, R * 1.1]);
	const turns = L.closed ? max(1, round(L.T / (R * 7.5))) : L.T / (R * 7.5);
	const rib = ((q.f ?? 60) / 100) * 0.2;
	S.grid(
		L.closed ? D.length : D.length - 1,
		nr,
		(i, j) => {
			const d = D[i];
			const F = L.frame(d);
			const e = L.closed ? R : min(d, L.T - d, R);
			const k = sqrt(max(0, 1 - (1 - e / R) ** 2));
			const a = (j / nr) * TAU;
			const g = cos(3 * (a - (d / L.T) * turns * TAU));
			const r = R * k * (1 + rib * (g - 1) * 0.5);
			return {
				p: add(add(F.p, F.s, r * sin(a)), F.n, R * 0.88 + r * cos(a)),
				w: L.joints(F, 0),
				c: mix(C[1], C[0], ss(-0.95, -0.2, g)),
				r: 0,
			};
		},
		L.closed,
		1,
	);
	up.h = R * 1.8;
}
// A knot: a ball with the twist of the cord running round it. A: a frame with z along the cord
const ballOf = (S, A, R, w, c, r, twist = 0, c2 = c) =>
	S.grid(
		20,
		10,
		(i, j) => {
			const a = (i / 20) * TAU;
			const b = (j / 10) * PI;
			const g = twist ? cos(3 * a + 7 * (b - PI / 2)) : 1;
			const q = R * (1 + twist * (g - 1) * 0.5);
			const k = sin(b) * q;
			return {
				p: add(add(add(A.p, A.x, k * cos(a)), A.y, k * sin(a)), A.z, -cos(b) * q),
				w,
				c: twist ? mix(c2, c, ss(-0.95, -0.2, g)) : c,
				r,
			};
		},
		1,
		0,
	);
// What sits on an end. R: half the thickness of the strip. The frame looks away from the strip
function endOn(S, L, q, C, end, free) {
	const kind = q.x[end];
	const F = L.frame(end || free ? L.T : 0);
	const z = end ? F.t : scl(F.t, -1);
	const w = L.joints(F, L.shift);
	const cordy = q.k === 'cord' || q.k === 'chain';
	const R = max(0.0035, cordy ? (q.w / 2e4) * (q.k === 'chain' ? 0.7 : 1) : min(q.w / 2e4, 0.013));
	const out = { knot: 1.5, tassel: 1.3, ball: 1.7, tip: 1.1 }[kind];
	const A = {
		x: F.s,
		y: crs(z, F.s),
		z,
		p: add(add(F.p, F.s, L.shift), F.n, R * (cordy ? 0.88 : 0.2) + max(0, out - 1) * R * 0.8),
	};
	const up = h => ({ ...A, p: add(A.p, z, h * R) });
	if (kind === 'knot') {
		ballOf(S, up(0.9), R * 1.5, w, C[0], 0, 0.2, C[1]);
		lathe(
			S,
			up(1.9),
			[
				[0.55 * R, 0],
				[0.8 * R, R * 0.7],
				[0.92 * R, R * 1.7],
				[0.7 * R, R * 1.75],
				[0, R * 1.6],
			],
			14,
			w,
			C[1],
			0,
		);
	}
	if (kind === 'ball') {
		ballOf(S, up(1.2), R * 1.7, w, C[2], 4);
	}
	if (kind === 'tip')
		lathe(
			S,
			up(-0.5),
			[
				[1.02 * R, 0],
				[1.14 * R, R * 0.15],
				[1.14 * R, R * 2.2],
				[0.98 * R, R * 2.35],
				[0.62 * R, R * 3.7],
				[0.3 * R, R * 4],
				[0, R * 4.05],
			],
			16,
			w,
			C[2],
			5,
		);
	if (kind === 'tassel') {
		ballOf(S, up(0.7), R * 1.3, w, C[0], 0, 0.16, C[1]);
		lathe(
			S,
			up(1.6),
			[
				[0.7 * R, 0],
				[1.06 * R, R * 0.1],
				[1.14 * R, R * 0.32],
				[1.06 * R, R * 0.54],
				[0.8 * R, R * 0.62],
			],
			18,
			w,
			C[2],
			5,
		);
		const n = 36;
		const H = [
			[0.8, 0],
			[1.02, 0.35],
			[1.16, 1.2],
			[1.24, 2.4],
			[1.34, 3.8],
			[1.46, 5],
			[1.12, 5.02],
			[0, 4.4],
		];
		S.grid(
			n,
			H.length - 1,
			(i, j) => {
				const a = (i / n) * TAU;
				const g = 0.5 + 0.5 * cos(a * 12);
				const [r, h] = H[j];
				const low = j > 4 ? 0.16 * R * cos(a * 5 + 1) : 0;
				const q2 = r * R * (1 - 0.13 * (1 - g) * min(1, j / 2));
				const o = up(2.05);
				return {
					p: add(add(add(o.p, A.x, q2 * cos(a)), A.y, q2 * sin(a)), z, h * R + low),
					w,
					c: j > 5 ? C[1] : mix(C[1], C[0], 0.25 + 0.75 * g),
					r: 0,
				};
			},
			1,
			0,
		);
	}
}
function knotOn(S, L, q, C) {
	const R = q.w / 2e4;
	const k = (q.z || 100) / 100;
	const F = L.frame(cl(q.b / 100, 0.02, 0.98) * L.T);
	const w = L.joints(F, 0);
	const A = { x: F.s, y: crs(F.t, F.s), z: F.t, p: add(F.p, F.n, R * 0.95) };
	ballOf(S, A, R * 1.62 * k, w, C[0], 0, 0.24, C[1]);
	tube(
		S,
		Array.from({ length: 18 }, (_, i) => {
			const a = (i / 18) * TAU;
			return {
				p: add(
					add(add(A.p, F.s, cos(a) * R * 1.42 * k), F.n, sin(a) * R * 1.42 * k),
					F.t,
					sin(a) * R * 0.55 * k,
				),
				x: F.t,
			};
		}),
		1,
		R * 0.52 * k,
		8,
		w,
		C[0],
		0,
	);
}
// Links of a chain, each turned against the next
function chain(S, L, q, C, up) {
	const w = q.w / 1e4;
	const r = w * 0.155;
	const a = w * 0.86;
	const b = w * 0.5;
	const n = max(2, round(L.T / ((a - 2 * r) * 2.04)));
	const M = min(L.closed ? n + (n % 2) : n, 260);
	for (let i = 0; i < M; i++) {
		const F = L.frame(((i + (L.closed ? 0 : 0.5)) / M) * L.T);
		const k = (i % 2 ? 1 : -1) * 45 * RAD;
		const x = add(scl(F.s, cos(k)), F.n, sin(k));
		const z = crs(F.t, x);
		const c0 = add(F.p, F.n, w * 0.4);
		tube(
			S,
			Array.from({ length: 14 }, (_, j) => {
				const e = ((j + 0.5) / 14) * TAU;
				const u = cos(e);
				const v = sin(e);
				return { p: add(add(c0, F.t, (a - b) * sign(u) + (b - r) * u), x, (b - r) * v), x: z };
			}),
			1,
			r,
			6,
			L.joints(F, 0),
			C[0],
			5,
		);
	}
	up.h = w * 0.8;
}
// Lace: a narrow band and two rows of round loops along one edge
function lace(S, L, q, C, up) {
	const W = q.w / 1e4;
	const base = W * 0.42;
	const g = q.g ? -1 : 1;
	const A = q.a * RAD;
	const ca = cos(A);
	const sa = sin(A);
	const th = 0.0011;
	const D = stations(L.T, 0.0075, L.closed, [0, 0.0007, 0.003]);
	const put = (d, y, h) => {
		const F = L.frame(d);
		const Y = y * g;
		return {
			p: add(add(F.p, F.s, Y * ca), F.n, y * sa + L.height(F, Y) * ca * ca + h),
			w: L.joints(F, Y),
			F,
		};
	};
	const sec = [
		[0, 0.2],
		[0.04, 1],
		[0.96, 1],
		[1, 0.2],
		[1, -0.2],
		[0, -0.2],
	];
	S.grid(
		L.closed ? D.length : D.length - 1,
		sec.length,
		(i, j) => {
			const [v, z] = sec[j];
			const r = put(D[i], v * base, z * th);
			return { p: r.p, w: r.w, c: C[0], r: 0 };
		},
		L.closed,
		1,
		g < 0,
	);
	const n = max(2, round(L.T / (W * 0.62)));
	const w = L.T / n;
	const r = min(0.0011, W * 0.045);
	for (let i = 0; i < min(n, 300); i++)
		for (const [k, z] of [
			[1, 0],
			[0.52, 0.0004],
		])
			tube(
				S,
				Array.from({ length: 11 }, (_, j) => {
					const e = (PI * j) / 10;
					const u = put(
						(i + 0.5) * w - cos(e) * w * 0.5 * k,
						base * 0.96 + sin(e) * (W - base) * k,
						th * 0.5 + z,
					);
					return { p: u.p, x: u.F.n, w: u.w };
				}),
				0,
				r,
				5,
				null,
				k < 1 ? C[1] : C[0],
				0,
			);
	up.h = th;
	up.y = (base / 2) * g;
}
// Folds of the shared ruffle family (z/wave.js), along the line
function folds(S, L, q, C) {
	const W = q.w / 1e4;
	const g = q.g ? -1 : 1;
	const A = q.a * RAD;
	const ca = cos(A);
	const sa = sin(A);
	const full = (q.f ?? 50) / 100;
	const th = max(6, q.t) / 1e4;
	const pl = q.k === 'pleats';
	const at = (u, t) => {
		const F = L.frame(u * L.T);
		const y = W * t * g;
		return {
			p: add(
				add(F.p, add(scl(F.s, g * ca), F.n, sa), W * t),
				F.n,
				L.height(F, cl(y, -W, W)) * ca * ca + (q.a > 35 ? -0.0022 : 0.0012),
			),
			n: nrm(add(scl(F.n, ca), F.s, -g * sa)),
			d: nrm(add(scl(F.s, g * ca), F.n, sa)),
			w: q.a > 35 || t < 0.1 ? L.seam(F) : L.joints(F, y),
		};
	};
	const fold = cl(W * lerp(1.1, 0.52, full), 0.012, pl ? 0.026 : 0.06);
	const amp = min(fold * 0.36, W * 0.34) * lerp(0.5, 1.25, full);
	const o = {
		at,
		len: L.T,
		W,
		fold,
		closed: L.closed ? 1 : 0,
		free: 1,
		lift: t => 0.0015 + (pl ? 0 : amp * (0.3 + 0.75 * ss(0, 0.8, t)) * max(ca, 0.25)),
		...(pl ? { pleat: 1, over: lerp(0.25, 0.9, full) } : { amp, gather: 0.25 }),
	};
	for (const Q of layers(o, pl ? 1 : q.l || 1)) {
		const Z = wave(Q);
		const nu = Z.nu;
		const nv = Z.nv;
		const memo = new Map();
		const pt = (i, j) => {
			const k = i * 64 + j;
			let r = memo.get(k);
			if (!r) memo.set(k, (r = Z.P(i / nu, j / nv)));
			return r;
		};
		const cr = [...(Z.creases || [])]
			.map(v => round(v))
			.filter((v, i, a) => v > 0 && v < nu && a.indexOf(v) === i)
			.sort((a, b) => a - b);
		const cuts = cr.length ? [0, ...cr, nu] : null;
		const put = (i, j, back) => {
			const r = pt(L.closed ? i % nu : i, j);
			const k = (back ? 0.86 : 1) * lerp(0.76, 1, r.tone ?? 1);
			return {
				p: back ? add(r, at(L.closed ? (i % nu) / nu : i / nu, 0.5).n, -th) : [r[0], r[1], r[2]],
				w: r.w,
				c: scl(j >= nv - 1 ? C[1] : C[0], k),
				r: 0,
			};
		};
		for (const back of [0, 1]) {
			const flip = back ? g > 0 : g < 0;
			if (cuts)
				for (let e = 1; e < cuts.length; e++)
					S.grid(cuts[e] - cuts[e - 1], nv, (i, j) => put(cuts[e - 1] + i, j, back), 0, 0, flip);
			else S.grid(nu, nv, (i, j) => put(i, j, back), L.closed, 0, flip);
		}
	}
}

// a row of small shapes
const PROFILE = {
	stud: [
		[0.5, 0],
		[0.5, 0.07],
		[0.44, 0.2],
		[0.3, 0.32],
		[0.13, 0.385],
		[0, 0.4],
	],
	spike: [
		[0.42, 0],
		[0.42, 0.07],
		[0.34, 0.13],
		[0.27, 0.22],
		[0.15, 0.66],
		[0.06, 0.98],
		[0, 1.04],
	],
	button: [
		[0.5, 0],
		[0.5, 0.1],
		[0.46, 0.15],
		[0.39, 0.15],
		[0.35, 0.11],
		[0, 0.11],
	],
	bead: [
		[0, -0.02],
		[0.24, 0.03],
		[0.42, 0.2],
		[0.48, 0.42],
		[0.42, 0.66],
		[0.24, 0.84],
		[0, 0.9],
	],
	drop: [
		[0, 0],
		[0.06, 0.05],
		[0.1, 0.2],
		[0.25, 0.5],
		[0.36, 0.82],
		[0.34, 1.06],
		[0.2, 1.24],
		[0, 1.3],
	],
};
export const foot = (k, z) => (/^(spike|tooth|drop)$/.test(k) && z > 0.014 ? 0.014 + (z - 0.014) * 0.34 : z); // how wide a shape of size z is
function shape(S, k, A, z, w, c, r) {
	const b = foot(k, z);
	if (k === 'ring') {
		const R = z * 0.38;
		tube(
			S,
			Array.from({ length: 16 }, (_, j) => {
				const e = (j / 16) * TAU;
				return { p: add(add(add(A.p, A.x, R * cos(e)), A.y, R * sin(e)), A.z, z * 0.11), x: A.z };
			}),
			1,
			z * 0.11,
			7,
			w,
			c,
			r,
		);
		return;
	}
	if (k === 'cross') {
		const rows = [
			[1, 0],
			[1, 0.13],
			[0.8, 0.2],
			[0, 0.2],
		];
		for (const [x, y, a, b, o, h] of [
			[A.x, A.y, 0.5, 0.15, 0, 1],
			[A.y, A.x, 0.66, 0.15, -0.16, 1.04],
		])
			S.grid(
				16,
				3,
				(i, j) => {
					const e = (i / 16) * TAU;
					const u = sign(cos(e)) * abs(cos(e)) ** 0.35;
					const v = sign(sin(e)) * abs(sin(e)) ** 0.35;
					const [f, k2] = rows[j];
					return {
						p: add(add(add(A.p, x, z * (a * u * f + o)), y, z * b * v * f), A.z, z * k2 * h),
						w,
						c,
						r,
					};
				},
				1,
				0,
				x === A.y,
			);
		return;
	}
	if (k === 'tooth') {
		S.grid(
			10,
			7,
			(i, j) => {
				const t = j / 7;
				const a = (i / 10) * TAU;
				const R = b * 0.34 * (t < 1 ? (1 - t) ** 0.62 * (1 + 0.12 * sin(t * PI)) : 0);
				return {
					p: add(
						add(add(A.p, A.x, R * cos(a) + z * 0.42 * t * t), A.y, R * 0.8 * sin(a)),
						A.z,
						z * 1.05 * t * (1 - 0.12 * t),
					),
					w,
					c,
					r,
				};
			},
			1,
			0,
		);
		return;
	}
	lathe(
		S,
		A,
		PROFILE[k].map(([q, h]) => [q * b, h * z]),
		k === 'spike' ? 10 : 12,
		w,
		c,
		r,
	);
	if (k === 'button')
		for (const [x, y] of [
			[1, 1],
			[-1, 1],
			[1, -1],
			[-1, -1],
		])
			lathe(
				S,
				{ ...A, p: add(add(add(A.p, A.x, x * z * 0.11), A.y, y * z * 0.11), A.z, z * 0.112) },
				[
					[z * 0.055, 0],
					[z * 0.045, z * 0.004],
					[0, z * 0.004],
				],
				6,
				w,
				scl(c, 0.35),
				0,
			);
}
// an own part as one piece of a row: as it was built, sized to z, its wide side along the strip
function piece(S, W, A, z, w) {
	const k = z / max(W.size[0], W.size[1]);
	const b = S.pos.length / 3;
	const C = W.cols.map(rgb);
	for (let i = 0; i < W.n; i++) {
		const at = (V, m) =>
			[0, 1, 2].map(j => (A.x[j] * V[i * 3] + A.y[j] * V[i * 3 + 1] + A.z[j] * V[i * 3 + 2]) * m);
		const p = add(A.p, at(W.pos, k));
		const n = nrm(at(W.nor, 1));
		const c = C[W.dye[i]];
		S.pos.push(p[0], p[1], p[2]);
		S.nor.push(n[0], n[1], n[2]);
		S.col.push(c[0], c[1], c[2]);
		S.reg.push(W.reg[i]);
		for (let j = 0; j < 4; j++) {
			S.si.push(w[j]?.[0] || 0);
			S.sw.push(w[j]?.[1] || 0);
		}
	}
	for (const i of W.idx) S.idx.push(b + i);
}
// a few pieces round one place: on an open strip they stay between its ends
const somewhere = (L, x, off, half) =>
	L.closed
		? ((((x * L.T + off) / L.T) % 1) + 1) % 1
		: (max(min(half, L.T / 2), min(L.T - min(half, L.T / 2), x * L.T)) + off) / L.T;
function row(S, L, q, up) {
	const R = q.r;
	const s = R.s / 1e4;
	const W0 = R.k === 'own' ? assembled(R.part) : null;
	const W = W0 && assembled(R.part, s / max(W0.size[0], W0.size[1]));
	const s1 = W ? (s * W.size[0]) / max(W.size[0], W.size[1]) : foot(R.k, s);
	const gap = R.g / 1e4;
	const all = cl(floor((L.T + (L.closed ? 0 : gap)) / (s1 + gap)), 1, 160);
	const most = L.closed && R.k === 'bead' ? max(all, floor((L.T + PI * s) / (s1 + gap))) : all;
	const n = R.n ? min(R.n, most) : all;
	const few = R.n && !(L.closed && n * (s1 + gap) > L.T * 0.95);
	const c = rgb(R.c);
	const A = R.d * RAD * (q.side || 1);
	const reg = /^(stud|spike|ring|cross)$/.test(R.k) ? 5 : 4;
	const m = R.m / 100;
	for (let j = 0, lines = R.l || 1; j < lines; j++)
		for (let i = 0; i < n; i++) {
			const f = few
				? somewhere(L, R.x / 100, (i - (n - 1) / 2) * (s1 + gap), ((n - 1) / 2) * (s1 + gap) + s1 / 2)
				: L.closed
					? i / n
					: n > 1
						? (s1 / 2 + (i / (n - 1)) * (L.T - s1)) / L.T
						: 0.5;
			const F = L.frame(f * L.T);
			const k = few ? sin((PI * (i + 0.5)) / n) : L.closed ? (1 - cos(TAU * f)) / 2 : sin(PI * f);
			const z = s * (m >= 0 ? 1 - m * 0.7 * (1 - k) : 1 + m * 0.7 * k);
			const y =
				(up.y ?? L.shift) +
				(((R.y || 0) / 100) * q.w) / 2e4 +
				(((j - (lines - 1) / 2) * q.w) / 1e4) * (lines === 2 ? 0.5 : 0.31);
			const ax = nrm(add(scl(F.n, cos(A)), F.s, sin(A)));
			(W ? piece : shape)(
				S,
				W || R.k,
				{ p: add(add(F.p, F.s, y), F.n, L.height(F, y) + up.h * 0.92), x: F.t, y: nrm(crs(ax, F.t)), z: ax },
				z,
				L.joints(F, y),
				c,
				reg,
			);
		}
}
// A plain buckle round the strap: a frame and its pin
function buckle(S, L, q, C, up) {
	const F = L.frame((q.b / 100) * L.T);
	const h = ((q.w / 2e4 + 0.003) * (q.z || 100)) / 100;
	const a = cl(h * 0.78, 0.006, 0.016);
	const w = L.joints(F, L.shift);
	const o = add(add(F.p, F.s, L.shift), F.n, L.height(F, L.shift) + up.h + 0.0012);
	const r = cl(h * 0.13, 0.0011, 0.0024);
	const at = (x, y) => add(add(o, F.t, x), F.s, y);
	tube(
		S,
		Array.from({ length: 24 }, (_, i) => {
			const e = (i / 24) * TAU;
			const u = cos(e);
			const v = sin(e);
			return { p: at(a * sign(u) * abs(u) ** 0.42, h * sign(v) * abs(v) ** 0.42), x: F.n };
		}),
		1,
		r,
		8,
		w,
		C[2],
		5,
	);
	tube(
		S,
		[-1, -0.5, 0, 0.5, 1.05].map(x => ({ p: add(at(a * x, 0), F.n, r * 1.1), x: F.n })),
		0,
		r * 0.72,
		7,
		w,
		C[2],
		5,
	);
}

const AIR = { chain: 3, cord: 5, strap: 6, band: 8, ribbon: 10, lace: 10, ruffle: 10, pleats: 9 }; // how fast the air takes the speed out, per second
function hanging(near, L, end, len, loose, half, kind) {
	const F = L.frame(end ? L.T : 0);
	const m = cl(ceil(len / 0.032), 2, 12);
	const M = m * 4;
	const t0 = end ? F.t : scl(F.t, -1);
	const P = [F.p];
	const out = nrm([F.n[0], F.n[1] * 0.2, F.n[2]]);
	let p = F.p;
	for (let i = 1; i <= M; i++) {
		const k = ss(0, 1, ((i / M) * len) / min(0.05, len * 0.6));
		const d = nrm(add(scl(t0, 1 - k), [0, -1, 0], k + 0.001));
		p = add(p, d, len / M);
		const h = near.ray(add(p, out, 0.06), out, 0.12, key => !LOOSE.test(key));
		if (h && 0.06 - h.d > -0.003) p = add(p, out, 0.06 - h.d + 0.003);
		P.push(p);
	}
	const id = loose.length;
	const node = Array.from({ length: m + 1 }, (_, i) => P[i * 4]);
	const at = d => {
		const v = cl(d / len) * M;
		const i = min(M - 1, floor(v));
		return mix(P[i], P[i + 1], v - i);
	};
	loose.push({
		node,
		n: out,
		joints: L.joints(F, L.shift),
		len,
		air: AIR[kind] || 6,
		bend: kind === 'chain' ? 0.02 : 0.1,
	});
	return {
		T: len,
		closed: false,
		shift: L.shift,
		half: 0,
		height: () => 0,
		seam(F) {
			return this.joints(F);
		},
		frame: d => {
			const p = at(d);
			const t = nrm(sub(at(min(len, d + 0.008)), at(max(0, d - 0.008))));
			const s0 = nrm(crs(out, t));
			const s = end ? s0 : scl(s0, -1);
			return { p, t: end ? t : scl(t, -1), s, n: end ? crs(t, s) : crs(scl(t, -1), s), d };
		},
		joints: F => {
			const v = cl(F.d / len) * m;
			const i = min(m - 1, floor(v));
			const f = v - i;
			return [
				[-(id * 16 + i + 1), 1 - f],
				[-(id * 16 + i + 2), f],
			];
		},
	};
}
export function build(near, q, side = 1, below, ends, given) {
	const Q = side < 0 ? mirrored(q) : q;
	const K = KINDS[q.k];
	const half = /^(cord|chain|bare)$/.test(q.k) ? 0 : q.w / 2e4;
	const g = (q.g ? -1 : 1) * side;
	const a = K.side ? abs(q.a) : q.a * side;
	const shift = K.side ? half * g : half * ss(0, 25, abs(a)) * sign(a);
	const L = layLine(near, Q, half, shift, below, ends, given);
	if (!L) return null;
	const S = new Shape();
	const C = q.c.map(rgb);
	const up = { h: 0 };
	const Z = { ...Q, a, g: g < 0 ? 1 : 0, side };
	const make = (L, part) => {
		if (q.k === 'cord') cord(S, L, Z, C, up);
		else if (q.k === 'chain') chain(S, L, Z, C, up);
		else if (q.k === 'lace') lace(S, L, Z, C, up);
		else if (K.side) folds(S, L, Z, C);
		else if (q.k !== 'bare') flat(S, L, Z, C, up);
		if (q.r) row(S, L, part ? { ...Z, r: { ...Z.r, m: 0 } } : Z, up);
	};
	make(L);
	S.loose = [];
	if (q.k === 'cord' && q.b !== undefined) knotOn(S, L, Z, C);
	if (q.x && !L.closed)
		for (const i of [0, 1]) if (q.x[i] && !(q.j && q.j[i]) && !(q.e && q.e[i] > 40)) endOn(S, L, Z, C, i, 0);
	if (q.e && !L.closed)
		for (const i of [0, 1])
			if (q.e[i] > 40) {
				const A = hanging(near, L, i, q.e[i] / 1e4, S.loose, half, q.k);
				make(A, 1);
				if (q.x && q.x[i]) endOn(S, A, Z, C, i, 1);
			}
	if (q.b !== undefined && /^(strap|band|ribbon)$/.test(q.k)) buckle(S, L, Z, C, up);
	S.line = L;
	const m = max(4, ceil(L.T / 0.006));
	const th = up.h || (K.side ? 0.004 : q.k === 'bare' ? 0 : 0.002);
	const hw = half || (q.w / 2e4) * (q.k === 'bare' ? 0 : 1);
	S.top = Array.from({ length: m }, (_, i) => {
		const F = L.frame(((i + 0.5) / m) * L.T);
		return { p: F.p, n: F.n, t: F.t, s: F.s, h: th, y0: shift - hw, y1: shift + hw, step: (L.T / m) * 0.5 };
	});
	S.lo = [9, 9, 9];
	S.hi = [-9, -9, -9];
	for (const { p } of S.top)
		for (let k = 0; k < 3; k++) {
			S.lo[k] = min(S.lo[k], p[k] - hw * 2 - 0.02);
			S.hi[k] = max(S.hi[k], p[k] + hw * 2 + 0.02);
		}
	return S;
}

// free ends The figure's own bones and, behind them, one bone for every link of a free end
const DOWN = 9.8;
const STEP = 1 / 120;
class Ends extends THREE.Skeleton {
	constructor(like, n) {
		const more = Array.from({ length: n }, () => {
			const b = new THREE.Bone();
			b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
			return b;
		});
		super([...like.bones, ...more], [...like.boneInverses, ...more.map(() => new THREE.Matrix4())]);
		this.first = like.bones.length;
	}
}
export class Swing {
	constructor(mesh, like) {
		this.mesh = mesh;
		this.like = like;
		this.L = [];
		this.sk = null;
		this.left = 0;
	}
	// list: free ends of all strips, one after the other. Those that were there before go on swinging
	set(list) {
		const old = this.L;
		this.L = list.map(({ E, key }) => {
			const n = E.node.length;
			const was = old.find(o => o.key === key && o.n === n);
			const o = {
				key,
				E,
				n,
				up: 0,
				x: was?.x || null,
				v: was?.v || new Float64Array(n * 3),
				gap: E.node.slice(1).map((p, i) => hypot(...sub(p, E.node[i]))),
			};
			return o;
		});
		this.L.forEach((o, i) => {
			o.up = 0.0045 * this.L.slice(0, i).filter(b => hypot(...sub(b.E.node[0], o.E.node[0])) < 0.09).length;
		});
		let k = 0;
		for (const o of this.L) {
			o.at = k;
			k += o.n;
		}
		const room = ceil(k / 16) * 16;
		if (!k) {
			if (this.sk) {
				this.mesh.bind(this.like, this.mesh.bindMatrix);
				this.sk.dispose();
				this.sk = null;
			}
			return;
		}
		if (!this.sk || this.sk.room !== room) {
			this.sk?.dispose();
			this.sk = new Ends(this.like, room);
			this.sk.room = room;
			this.mesh.bind(this.sk, this.mesh.bindMatrix);
		}
		for (const o of this.L)
			o.E.node.forEach((p, i) => {
				const b = this.frame(o.E.node, i, o.E.n);
				this.sk.boneInverses[this.sk.first + o.at + i].copy(b).invert();
			});
		this.pose();
	}
	frame(N, i, out, M = new THREE.Matrix4(), k = 1) {
		const a = N[max(0, i - 1)];
		const b = N[min(N.length - 1, i + 1)];
		const y = nrm(sub(b, a));
		const x = nrm(crs(y, out));
		const z = crs(x, y);
		const p = N[i];
		return M.set(
			x[0] * k,
			y[0] * k,
			z[0] * k,
			p[0],
			x[1] * k,
			y[1] * k,
			z[1] * k,
			p[1],
			x[2] * k,
			y[2] * k,
			z[2] * k,
			p[2],
			0,
			0,
			0,
			1,
		);
	}
	// where the end of the strip is now: the place it hangs from, and the frame it has there
	root(o) {
		const e = new Float64Array(16);
		const { bones: G, boneInverses: N } = this.like;
		const A = (this.A ||= new THREE.Matrix4());
		for (const [b, w] of o.E.joints) {
			A.multiplyMatrices(G[b].matrixWorld, N[b]);
			for (let k = 0; k < 16; k++) e[k] += A.elements[k] * w;
		}
		const by = (v, w) => [
			e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12] * w,
			e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13] * w,
			e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14] * w,
		];
		return {
			by,
			k: Math.cbrt(
				abs(
					e[0] * (e[5] * e[10] - e[6] * e[9]) -
						e[4] * (e[1] * e[10] - e[2] * e[9]) +
						e[8] * (e[1] * e[6] - e[2] * e[5]),
				),
			),
		};
	}

	cloth(list, p) {
		let best = null;
		for (const s of list) {
			const { g, n } = s;
			const N = n;
			let d0 = 9;
			let q = -1;
			let cx = 0;
			let cz = 0;
			let k = 0;
			for (let i = 0; i < N; i++) {
				const a = i * 3;
				const dy = abs(g[a + 1] - p[1]);
				if (dy < 0.05) {
					cx += g[a];
					cz += g[a + 2];
					k++;
				}
			}
			if (k < 6) continue;
			cx /= k;
			cz /= k;
			const px = p[0] - cx;
			const pz = p[2] - cz;
			const pl = hypot(px, pz) || 1e-6;
			let sum = 0;
			let w = 0;
			for (let i = 0; i < N; i++) {
				const a = i * 3;
				const dy = g[a + 1] - p[1];
				if (abs(dy) > 0.06) continue;
				const x = g[a] - cx;
				const z = g[a + 2] - cz;
				const l = hypot(x, z) || 1e-6;
				const c = (x * px + z * pz) / (l * pl);
				if (c < 0.9) continue;
				const e = Math.exp((-dy * dy) / 0.0012 - (1 - c) / 0.012);
				sum += l * e;
				w += e;
			}
			if (w > 0.05 && (!best || sum / w > best[2])) best = [cx, cz, sum / w];
		}
		return best;
	}
	step(dt, av, still, sheets) {
		if (!this.L.length) return;
		const loose = (sheets || [])
			.filter(q => !q.cape)
			.map(q => {
				const m = q.av.root.matrixWorld.elements;
				const g = new Float64Array(q.n * 3);
				for (let i = 0; i < q.n * 3; i += 3) {
					const X = q.xs || q.x; /* as drawn, where the cloth says so */
					const x = X[i];
					const y = X[i + 1];
					const z = X[i + 2];
					g[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
					g[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
					g[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
				}
				return { g, n: q.n };
			});
		const S = shapeOf(av);
		S.update();
		this.left = min(0.05, this.left + dt);
		const out = [0, 0, 0];
		const n = floor(this.left / STEP);
		this.left -= n * STEP;
		for (const o of this.L) {
			const R = this.root(o);
			const W = o.E.node.map(p => R.by(p, 1));
			if (!o.x || hypot(...sub([o.x[0], o.x[1], o.x[2]], W[0])) > 0.5) {
				o.x = new Float64Array(W.flat());
				o.v.fill(0);
				o.from = W[0];
			}
			const X = o.x;
			const V = o.v;
			const from = o.from || W[0];
			{
				const d = sub(W[0], from);
				for (let i = 1; i < o.n; i++) for (let k = 0; k < 3; k++) X[i * 3 + k] += d[k] * 0.75;
			}
			for (let r = 1; r <= n; r++) {
				const root = mix(from, W[0], r / n);
				X[0] = root[0];
				X[1] = root[1];
				X[2] = root[2];
				const hold = Math.exp(-STEP * o.E.air);
				const old = X.slice();
				const N = new Float64Array(o.n * 3); /* where a link touches something: the way out */
				for (let i = 1; i < o.n; i++) {
					const q = i * 3;
					for (let k = 0; k < 3; k++) {
						const a = X[q + k];
						V[q + k] = V[q + k] * hold - (k === 1 ? DOWN * STEP : 0);
						X[q + k] = a + V[q + k] * STEP;
					}
				}
				/* the first link keeps the way the strip has there */ {
					const g = o.gap[0] * R.k;
					const t = sub(W[1], W[0]);
					const l = hypot(...t) || 1;
					for (let k = 0; k < 3; k++) X[3 + k] = lerp(X[3 + k], X[k] + (t[k] / l) * g, 0.06);
				}
				for (let i = 2; i < o.n - 1; i++) {
					const q = i * 3;
					for (let k = 0; k < 3; k++) X[q + k] = lerp(X[q + k], (X[q - 3 + k] + X[q + 3 + k]) / 2, o.E.bend);
				}
				for (let u = 0; u < 5; u++) {
					for (let i = 1; i < o.n; i++) {
						const a = i * 3 - 3;
						const b = i * 3;
						const g = o.gap[i - 1] * R.k;
						const dx = X[b] - X[a];
						const dy = X[b + 1] - X[a + 1];
						const dz = X[b + 2] - X[a + 2];
						const l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
						const f = (l - g) / l;
						const w = i === 1 ? 0 : 0.5;
						X[a] += dx * f * w;
						X[a + 1] += dy * f * w;
						X[a + 2] += dz * f * w;
						X[b] -= dx * f * (1 - w);
						X[b + 1] -= dy * f * (1 - w);
						X[b + 2] -= dz * f * (1 - w);
					}
					if (u % 2 === 0)
						for (let i = 1; i < o.n; i++) {
							const q = i * 3;
							const d = S.at(X[q], X[q + 1], X[q + 2], out, PART.ALL & ~PART.HANDS) - 0.005 - o.up;
							if (d < 0)
								for (let k = 0; k < 3; k++) {
									X[q + k] -= out[k] * d;
									N[q + k] = out[k];
								}
							if (loose.length) {
								const c = this.cloth(loose, [X[q], X[q + 1], X[q + 2]]);
								if (c) {
									const x = X[q] - c[0];
									const z = X[q + 2] - c[1];
									const l = hypot(x, z) || 1e-6;
									const w = c[2] + 0.007 + o.up - l;
									if (w > 0 && w < 0.12) {
										X[q] += (x / l) * w;
										X[q + 2] += (z / l) * w;
										N[q] = x / l;
										N[q + 1] = 0;
										N[q + 2] = z / l;
									}
								}
							}
						}
				}
				for (let i = 1; i < o.n; i++) {
					const a = i * 3 - 3;
					const b = i * 3;
					const g = o.gap[i - 1] * R.k;
					const dx = X[b] - X[a];
					const dy = X[b + 1] - X[a + 1];
					const dz = X[b + 2] - X[a + 2];
					const l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
					X[b] = X[a] + (dx / l) * g;
					X[b + 1] = X[a + 1] + (dy / l) * g;
					X[b + 2] = X[a + 2] + (dz / l) * g;
				}
				for (let i = 1; i < o.n; i++) {
					const q = i * 3;
					let e = 0;
					for (let k = 0; k < 3; k++) V[q + k] = (X[q + k] - old[q + k]) / STEP;
					if (N[q] || N[q + 1] || N[q + 2]) {
						const v = V[q] * N[q] + V[q + 1] * N[q + 1] + V[q + 2] * N[q + 2];
						const c = v - cl(v, 0, 0.12);
						for (let k = 0; k < 3; k++) V[q + k] = (V[q + k] - N[q + k] * c) * 0.96;
					}
					for (let k = 0; k < 3; k++) e += V[q + k] ** 2;
					e = sqrt(e);
					const m = e > 3.5 ? 3.5 / e : lerp(0.8, 1, ss(0.02, 0.22, e));
					/* slow movement dies away */ for (let k = 0; k < 3; k++) V[q + k] *= m;
				}
				if (still) V.fill(0);
			}
			o.from = W[0];
			o.R = R;
		}
		this.pose();
	}
	pose() {
		if (!this.sk) return;
		for (const o of this.L) {
			const R = (o.R = this.root(o));
			const N = o.x
				? Array.from({ length: o.n }, (_, i) => [o.x[i * 3], o.x[i * 3 + 1], o.x[i * 3 + 2]])
				: o.E.node.map(p => R.by(p, 1));
			let n = nrm(R.by(o.E.n, 0));
			for (let i = 0; i < o.n; i++) {
				const y = nrm(sub(N[min(o.n - 1, i + 1)], N[max(0, i - 1)]));
				const d = dot(n, y);
				n = nrm(add(n, y, -d));
				this.frame(N, i, n, this.sk.bones[this.sk.first + o.at + i].matrixWorld, R.k);
			}
		}
	}
}

// on the figure
export class Strips {
	constructor(hero) {
		this.hero = hero;
		this.list = [];
		this.units = [];
		this.room = 0;
		const g = (this.g = new THREE.BufferGeometry());
		const m = (this.mesh = new THREE.SkinnedMesh(g, paintOf(hero.headU)));
		this.grow(1);
		m.frustumCulled = false;
		m.name = 'strips_CLOTH';
		m.userData.key = 'strips';
		m.userData.fur = 0;
		m.castShadow = m.receiveShadow = true;
		const like = solidOnes(hero).find(q => q.isSkinnedMesh);
		m.bind(like.skeleton, like.bindMatrix);
		this.swing = new Swing(m, like.skeleton);
		hero.root.add(m);
		hero.meshes.push(m);
	}

	solid() {
		const B = this.near.L.find(q => q.m.isSkinnedMesh).m.skeleton.bones;
		const runs = [];
		for (const u of this.units) {
			const q = this.list[u.i];
			const r =
				q.k === 'cord'
					? q.w / 2e4
					: q.k === 'chain'
						? (q.w / 2e4) * 0.9
						: /^(strap|band)$/.test(q.k)
							? q.t / 2e4
							: 0;
			if (r * 2 < 0.015) continue;
			const L = u.S.line;
			runs.push({
				L,
				r,
				at: d => {
					const F = L.frame(d);
					const [b] = [...L.joints(F, L.shift)].sort((a, c) => c[1] - a[1]);
					const bone = B[b[0]]?.name || '';
					return { p: add(add(F.p, F.s, L.shift), F.n, r * 0.9), bone };
				},
			});
		}
		const all = runs.reduce((a, q) => a + q.L.T, 0);
		const step = max(0.04, all / 38);
		const out = [];
		for (const { L, r, at } of runs) {
			const n = max(1, round(L.T / step));
			for (let i = 0; i < n && out.length < 40; i++) {
				const a = at((i / n) * L.T);
				const b = at(((i + 1) / n) * L.T);
				const m = at(((i + 0.5) / n) * L.T);
				if (/^J_Bip_/.test(m.bone)) out.push({ a: a.p, b: b.p, r, bone: m.bone });
			}
		}
		return out;
	}
	// where a place at rest is now, in the world
	world(p, joints) {
		const sk = this.near.L.find(q => q.m.isSkinnedMesh).m.skeleton;
		const A = (this.A ||= new THREE.Matrix4());
		const o = [0, 0, 0];
		for (const [b, w] of joints) {
			A.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]);
			const e = A.elements;
			for (let k = 0; k < 3; k++) o[k] += w * (e[k] * p[0] + e[4 + k] * p[1] + e[8 + k] * p[2] + e[12 + k]);
		}
		return o;
	}
	// the points of a strip on the screen, from -1 to 1. back: it lies on the far side
	seen(i, cam, side = 1) {
		const q = this.list[i];
		if (!q || !this.units.some(u => u.i === i && u.side === side)) return null;
		const v = new THREE.Vector3();
		const c = cam.position;
		const L = this.units.find(u => u.i === i && u.side === side).S.line;
		const last = q.p.length - 1;
		return q.p.map((a, k) => {
			const on = q.j && (k === 0 && q.j[0] ? 0 : k === last && q.j[1] ? 1 : -1);
			if (on >= 0) {
				const F = L.frame(on * L.T);
				const J = L.joints(F, L.shift);
				const w = this.world(F.p, J);
				const t = this.world(add(F.p, F.n, 0.01), J);
				v.set(...w).project(cam);
				return { x: v.x, y: v.y, back: dot(sub(t, w), [c.x - w[0], c.y - w[1], c.z - w[2]]) < 0 };
			}
			const s = this.near.spot(side < 0 ? [-a[0], a[1], a[2], -a[3], a[4], a[5], a[6]] : a);
			if (!s) return null;
			const J = [...this.near.joints(s)];
			const w = this.world(s.o, J);
			const t = this.world(add(s.o, s.n, 0.01), J);
			v.set(...w).project(cam);
			return { x: v.x, y: v.y, back: dot(sub(t, w), [c.x - w[0], c.y - w[1], c.z - w[2]]) < 0 };
		});
	}
	// the strip nearest to a place on the screen
	pick(x, y, reach, cam, ratio, first = -1, not = -1) {
		let best = null;
		let d0 = reach;
		const v = new THREE.Vector3();
		const c = cam.position;
		for (const u of this.units) {
			if (u.i === not) continue;
			const L = u.S.line;
			const m = cl(ceil(L.T / 0.02), 4, 60);
			for (let i = 0; i <= m; i++) {
				const F = L.frame((i / m) * L.T);
				const J = L.joints(F, L.shift);
				const p = add(F.p, F.s, L.shift);
				const w = this.world(p, J);
				const t = this.world(add(p, F.n, 0.01), J);
				if (dot(sub(t, w), [c.x - w[0], c.y - w[1], c.z - w[2]]) < 0) continue;
				v.set(...w).project(cam);
				const d = hypot((v.x - x) * ratio, v.y - y) * (u.i === first ? 0.6 : 1);
				if (d < d0) ((d0 = d), (best = { i: u.i, side: u.side, at: i / m }));
			}
		}
		return best;
	}
	fixed() {
		const G = this.g;
		const n = this.points || 0;
		const g = new THREE.BufferGeometry();
		const cut = (k, c) => new THREE.BufferAttribute(G.attributes[k].array.slice(0, n * c), c);
		for (const [k, c] of [
			['position', 3],
			['normal', 3],
			['uv', 2],
			['color', 3],
			['skinIndex', 4],
			['skinWeight', 4],
		])
			g.setAttribute(k, cut(k, c));
		const sk = this.swing.sk;
		if (sk) {
			const I = g.attributes.skinIndex.array;
			const W = g.attributes.skinWeight.array;
			for (let v = 0; v < n; v++) {
				let k0 = -1;
				for (let k = 0; k < 4; k++) if (I[v * 4 + k] >= sk.first) k0 = k;
				if (k0 < 0) continue;
				const at = I[v * 4 + k0] - sk.first;
				const o = this.swing.L.find(q => at >= q.at && at < q.at + q.n);
				const J = o ? o.E.joints : [[0, 1]];
				for (let k = 0; k < 4; k++) {
					I[v * 4 + k] = J[k]?.[0] || 0;
					W[v * 4 + k] = J[k]?.[1] || 0;
				}
			}
		}
		g.setIndex(new THREE.BufferAttribute(G.index.array.slice(0, this.count || 0), 1));
		return g;
	}
	step(dt) {
		if (this.mesh.visible)
			this.swing.step(dt, this.hero.av, this.hero.springs?.still, this.hero.springs?.sheets?.list);
	}
	grow(n) {
		if (n <= this.room) return;
		this.room = ceil((n * 1.3) / 2000) * 2000;
		const g = this.g;
		const F = (k, c, B = Float32Array) => {
			const a = new THREE.BufferAttribute(new B(this.room * c), c);
			a.setUsage(THREE.DynamicDrawUsage);
			g.setAttribute(k, a);
		};
		if (g.attributes.position) g.dispose();
		F('position', 3);
		F('normal', 3);
		F('aRest', 3);
		F('uv', 2);
		F('color', 3);
		F('skinIndex', 4, Uint16Array);
		F('skinWeight', 4);
		g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.room * 6), 1));
	}
	// Only a strip that changed is made again; the others are taken over as they are
	set(list) {
		const old = new Map(this.units.map(u => [u.id, u]));
		this.near ||= new Near(this.hero);
		this.list = list;
		this.units = [];
		const names = new Map();
		const spotOn = (e, side) => {
			const u = e && (names.get(e[0] * side) || names.get(e[0]));
			if (!u) return null;
			const L = u.S.line;
			const F = L.frame((e[1] / 1000) * L.T);
			return { p: add(add(F.p, F.s, L.shift), F.n, u.S.top[0].h * 0.5), n: F.n };
		};
		list.forEach((q, i) => {
			for (const side of q.m ? [1, -1] : [1])
				for (let k = 0, S0 = null; k < (q.h?.n || 1); k++) {
					const me = k + JSON.stringify(q);
					const P = q.p
						.map(a => this.near.spot(side < 0 ? [-a[0], a[1], a[2], -a[3], a[4], a[5], a[6]] : a)?.o)
						.filter(Boolean);
					const hw = q.w / 1e4 + 0.02;
					const near = this.units.filter(
						u =>
							u.i !== i &&
							[0, 1, 2].every(
								k => min(...P.map(p => p[k])) - hw < u.S.hi[k] && max(...P.map(p => p[k])) + hw > u.S.lo[k],
							),
					);
					const ends = q.j && !k ? q.j.map(e => spotOn(e, side)) : null;
					const wide = k ? { ...q, w: round(q.w * (1 + ((q.h.g || 0) / 100) * k)) } : q;
					const id = side + me + near.map(u => u.no).join() + (ends ? JSON.stringify(ends) : '');
					const was = old.get(id);
					if (q.h) {
						if (!k)
							S0 = q.p
								.map(a => this.near.spot(side < 0 ? [-a[0], a[1], a[2], -a[3], a[4], a[5], a[6]] : a))
								.filter(Boolean);
						else {
							let e = 0;
							S0.forEach((s, j) => {
								const N = S0.length;
								const a = S0[q.o ? (j + N - 1) % N : max(0, j - 1)].o;
								const b = S0[q.o ? (j + 1) % N : min(N - 1, j + 1)].o;
								const d = nrm(crs(s.n, nrm(sub(b, a))));
								e += -d[1] + d[0] * sign(s.o[0]) * 0.25;
							});
							S0 = further(
								this.near,
								S0,
								!!q.o,
								(q.h.d / 1e4) * (e < 0 ? -1 : 1),
								new Set(q.p.map(a => a[6])),
							);
						}
						if (S0.length < 2) break;
					}
					const S = was
						? was.S
						: build(
								this.near,
								wide,
								side,
								near.map(u => u.S.top),
								ends,
								k ? S0 : null,
							);
					if (S && q.n && !k) names.set(q.n * side, { S });
					if (S)
						this.units.push({ id, no: was ? was.no : (this.count1 = (this.count1 || 0) + 1), i, side, S });
				}
		});
		let n = 0;
		let f = 0;
		for (const { S } of this.units) {
			n += S.pos.length / 3;
			f += S.idx.length;
		}
		this.grow(max(n, f / 6));
		const g = this.g;
		const a = k => g.attributes[k].array;
		const P = a('position');
		const N = a('normal');
		const C = a('color');
		const U = a('uv');
		const si = a('skinIndex');
		const sw = a('skinWeight');
		const X = g.index.array;
		let v = 0;
		let x = 0;
		const free = [];
		for (const u of this.units)
			(u.S.loose || []).forEach((E, e) => free.push({ E, key: u.i + ' ' + u.side + ' ' + e, u, e }));
		this.swing.set(free);
		const bone = (u, e) => {
			if (e >= 0) return e;
			const k = -e - 1;
			const w = free.findIndex(q => q.u === u && q.e === k >> 4);
			return this.swing.sk.first + this.swing.L[w].at + (k & 15);
		};
		for (const u of this.units) {
			const S = u.S;
			const k = S.pos.length / 3;
			P.set(S.pos, v * 3);
			N.set(S.nor, v * 3);
			C.set(S.col, v * 3);
			if (S.loose?.length)
				S.si.forEach((e, i) => {
					si[v * 4 + i] = bone(u, e);
				});
			else si.set(S.si, v * 4);
			sw.set(S.sw, v * 4);
			for (let i = 0; i < k; i++) {
				U[(v + i) * 2] = S.reg[i];
				U[(v + i) * 2 + 1] = 0.5;
			}
			u.from = x;
			for (const e of S.idx) X[x++] = e + v;
			u.to = x;
			v += k;
		}
		for (const k in g.attributes) g.attributes[k].needsUpdate = true;
		g.index.needsUpdate = true;
		X.fill(0, x);
		g.setDrawRange(0, x);
		this.count = x;
		this.points = v;
		this.mesh.visible = x > 0;
	}
}
// The one call for the page: puts a list of strips on a figure, or takes them all off again
export function prime(hero) {
	const S = (hero.strips ||= new Strips(hero));
	if (S.count) return;
	S.g.setDrawRange(0, 0);
	S.mesh.visible = true;
	setTimeout(() => {
		if (!S.count) S.mesh.visible = false;
	}, 400);
}
// moving: a finger is still pulling; the hands hear of it when it lets go
export function wearStrips(hero, list, moving) {
	noted(hero, 'strips', list);
	if (!list?.length && !hero.strips) return;
	const S = (hero.strips ||= new Strips(hero));
	S.set(
		(list || []).map(q =>
			q.r?.k !== 'own'
				? q
				: hero.ownParts?.[q.r.i]
					? { ...q, r: { ...q.r, part: hero.ownParts[q.r.i] } }
					: { ...q, r: undefined },
		),
	);
	if (!moving) shapeOf(hero.av).lay?.('strips', S.solid());
}

export function thin(near, S0, most = MAXPOINTS) {
	const runs = [[]];
	S0.forEach((s, i) => {
		const b = S0[i - 1];
		const on = i ? hypot(...sub(s.o, b.o)) : 0;
		if (
			i &&
			(s.w && b.w ? abs(s.deep - b.deep) > 0.05 || on > 0.03 + 2.2 * hypot(...sub(s.w, b.w)) : on > 0.035)
		)
			runs.push([]);
		runs[runs.length - 1].push(s);
	});
	const arm = runs.map(r => r.filter(s => near.arm(s)).length > r.length / 2);
	const sum = v => runs.reduce((a, r, i) => a + (arm[i] === v ? r.length : 0), 0);
	const mine = sum(true) > sum(false);
	const fits = i => arm[i] === mine;
	const big = runs.reduce((a, r, i) => (fits(i) && (a < 0 || r.length > runs[a].length) ? i : a), -1);
	const S = runs[big].slice();
	const far = (a, b) => hypot(...sub(a.o, b.o));
	const stray = max(2, S0.length * 0.08);
	for (let i = big - 1; i >= 0; i--)
		if (fits(i) && runs[i].length > stray && far(runs[i][runs[i].length - 1], S[0]) < (mine ? 0.1 : 0.28))
			S.unshift(...runs[i]);
	for (let i = big + 1; i < runs.length; i++)
		if (fits(i) && runs[i].length > stray && far(runs[i][0], S[S.length - 1]) < (mine ? 0.1 : 0.28))
			S.push(...runs[i]);
	if (!mine) {
		const out = (near.hero.av.J.J_Bip_L_UpperArm?.[0] || 9) + 0.035;
		const sleeve = s => abs(s.o[0]) > out && near.arm(s);
		const n0 = S.length;
		let a = 0;
		let b = n0;
		while (a < b && sleeve(S[a])) a++;
		while (b > a && sleeve(S[b - 1])) b--;
		if (b - a > n0 * 0.4) S.splice(0, n0, ...S.slice(a, b));
	}
	if (S.length < 2) return [];
	const P = S.map(s => s.o);
	const gap = (a, b) => hypot(...sub(P[a], P[b]));
	let tol = 0.007;
	let keep;
	do {
		keep = [0];
		const cut = (a, b) => {
			let k = -1;
			let d0 = tol;
			const e = sub(P[b], P[a]);
			const l = dot(e, e) || 1e-9;
			for (let i = a + 1; i < b; i++) {
				const d = hypot(...sub(P[i], add(P[a], e, cl(dot(sub(P[i], P[a]), e) / l))));
				if (d > d0) ((d0 = d), (k = i));
			}
			if (k < 0 && b - a > 1 && gap(a, b) > 0.1) k = (a + b) >> 1;
			if (k < 0) {
				keep.push(b);
				return;
			}
			cut(a, k);
			cut(k, b);
		};
		cut(0, P.length - 1);
		tol *= 1.5;
	} while (keep.length > most && tol < 0.1);
	return keep.slice(0, most).map(i => near.note(S[i]));
}

export function hangs(near, q) {
	const L = layLine(near, q, 0, 0);
	if (!L) return q;
	let e = 0;
	for (let i = 0; i < 24; i++) {
		const F = L.frame((i / 24) * L.T);
		e += -F.s[1] + F.s[0] * sign(F.p[0]) * 0.25;
	}
	const r = { ...q };
	if (e < 0) r.g = 1;
	else delete r.g;
	return r;
}

// rings

export function ringAt(near, spot, count = 16) {
	const sk = near.L.find(q => q.m.isSkinnedMesh).m.skeleton;
	const J = near.hero.av.J;
	const at = b => {
		const e = sk.boneInverses[sk.bones.indexOf(b)];
		if (!e) return null;
		const m = new THREE.Matrix4().copy(e).invert().elements;
		return [m[12], m[13], m[14]];
	};
	const best = [...near.joints(spot)].sort((a, b) => b[1] - a[1])[0];
	const bone = sk.bones[best?.[0] ?? 0];
	const name = bone?.name || '';
	const loose = LOOSE.test(spot.q.key);
	const limb = /(UpperArm|LowerArm|Hand|UpperLeg|LowerLeg|Foot)$/.test(name);
	const tail = !/^J_Bip/.test(name) && spot.q.key === 'tail';
	const long =
		spot.q.m.userData.skirt ||
		(/^(legs|top|outer|apron)$/.test(spot.q.key) && spot.o[1] < J.J_Bip_L_UpperLeg[1] && !limb);
	let c;
	let ax;
	const NEXT = { UpperArm: 'LowerArm', LowerArm: 'Hand', UpperLeg: 'LowerLeg', LowerLeg: 'Foot' };
	const kid = b => {
		const m = /^(J_Bip_[LR]_)(\w+)$/.exec(b.name);
		const n = m && NEXT[m[2]];
		return n ? sk.bones.find(k => k.name === m[1] + n) : b.children.find(k => k.isBone && at(k));
	};
	if ((limb || tail) && !long) {
		let a = bone;
		let b = kid(bone);
		if (/(Hand|Foot)$/.test(name) || !b) {
			b = bone;
			a = bone.parent;
		}
		const A = at(a);
		const B = at(b);
		ax = nrm(sub(B, A));
		c = add(A, ax, dot(sub(spot.o, A), ax));
	} else {
		ax = [0, 1, 0];
		const chain = ['C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest', 'C_Neck', 'C_Head']
			.map(n => J['J_Bip_' + n])
			.filter(Boolean);
		const y = spot.o[1];
		let i = 1;
		while (i < chain.length - 1 && chain[i][1] < y) i++;
		const t = cl((y - chain[i - 1][1]) / (chain[i][1] - chain[i - 1][1] || 1));
		c = mix(chain[i - 1], chain[i], t);
		c = [0, y, c[2]];
		if (/Head$/.test(name) || (loose && y > J.J_Bip_C_Head[1])) c[2] = J.J_Bip_C_Head[2] + 0.012;
	}
	const r0 = sub(spot.o, c);
	const x = nrm(sub(r0, scl(ax, dot(r0, ax))));
	const z = crs(ax, x);
	const d0 = hypot(...r0);
	const ok = loose || spot.q.key === 'tail' ? k => k === spot.q.key || !LOOSE.test(k) : k => !LOOSE.test(k);
	const out = [];
	for (let i = 0; i < count; i++) {
		const a = (i / count) * TAU;
		const dir = nrm(add(scl(x, cos(a)), z, sin(a)));
		const R0 = d0 * 1.75 + 0.02;
		const h = near.ray(add(c, dir, R0), dir, R0, k => ok(k));
		if (h && limb && !long) {
			const e = [...near.joints(h)].sort((a, b) => b[1] - a[1])[0];
			const w = sk.bones[e?.[0] ?? 0]?.name || '';
			if (/_[LR]_/.test(w) && /_[LR]_/.exec(w)[0] !== /_[LR]_/.exec(name)[0]) continue;
		}
		if (h) out.push(h);
	}
	if (out.length < 6) return null;
	if (!limb && !tail && !loose && abs(spot.o[1] - J.J_Bip_C_Neck[1]) < 0.075) {
		const rr = out.map(h => hypot(h.o[0] - c[0], h.o[2] - c[2]));
		const r1 = [...rr].sort((a, b) => a - b)[floor(rr.length / 4)] * 1.22 + 0.004;
		out.forEach((h, i) => {
			if (rr[i] <= r1) return;
			const k = r1 / rr[i];
			const x = c[0] + (h.o[0] - c[0]) * k;
			const z = c[2] + (h.o[2] - c[2]) * k;
			const d = near.ray([x, h.o[1] + 0.045, z], [0, 1, 0], 0.16, ok);
			if (d) out[i] = d;
		});
	}
	// a hand or the other leg that comes into the way of one ray stands far out: left out
	const rad = out.map(h => hypot(...sub(h.o, c)));
	const keep = out.filter((h, i) => {
		const n = out.length;
		const m = (rad[(i + 1) % n] + rad[(i + n - 1) % n]) / 2;
		return rad[i] < m * 1.45 + 0.006;
	});
	let ring = keep;
	if (/Head$/.test(name) && !tail && spot.o[1] > J.J_Bip_C_Head[1] + 0.06) {
		const n = keep.length;
		const rr = keep.map(h => hypot(...sub(h.o, c)));
		ring = keep.filter((h, i) => {
			const side = abs(h.o[0]) > abs(h.o[2] - c[2]) * 0.8;
			const m = min(rr[(i + 2) % n], rr[(i + n - 2) % n]);
			return !(side && rr[i] > m * 1.1);
		});
	}
	return ring.length < 6 ? null : ring.map(h => near.note(h));
}
