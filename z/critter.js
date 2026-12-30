// The small animal head: a wide, flat chibi face on a round furry skull, with pointed cheek tufts and a forelock
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { frame } from './face.js';
import { cheeks, crown, ruff, bones, scalp } from './headparts.js';
import { solid, R } from './gear.js';
const { sin, cos, abs, min, max, PI, hypot } = Math;
const TAU = PI * 2;
const head = H('C_Head');
export const HEADWIDE = 0.22;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const nrm = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const line = (T, x) => {
	let i = 0;
	while (i < T.length - 2 && x > T[i + 1][0]) i++;
	const [a, b] = [T[i], T[i + 1]];
	const t = clamp((x - a[0]) / (b[0] - a[0]));
	return lerp(a[1], b[1], t * t * (3 - 2 * t));
};

const VY = 2.65;

export const SKULLS = {
	soft: ['Soft', [1, 1, 1, 1, 1], 1, 1],
	wide: ['Wide and flat', [0.98, 1.1, 1.12, 1.07, 1.02], 0.82, 0.97],
	taper: ['Narrow chin', [0.5, 0.84, 1.12, 1.06, 0.96], 0.95, 1.05],
	big: ['Big and round', [1.04, 1.09, 1.11, 1.12, 1.12], 1.1, 1],
	long: ['Long', [0.76, 0.8, 0.86, 0.88, 0.88], 1.06, 1.12],
	chubby: ['Chubby cheeks', [1.22, 1.26, 1.12, 0.94, 0.84], 0.92, 1],
	egg: ['Egg', [0.94, 0.98, 0.98, 0.92, 0.8], 1.1, 1],
	low: ['Low and broad', [1.22, 1.24, 1.14, 1.0, 0.9], 0.68, 0.95],
	block: ['Square jaw', [1.1, 1.08, 1.0, 0.98, 0.98], 0.92, 1.02],
};
export function form(E, o = {}) {
	const K = SKULLS[o.skull] || SKULLS.soft;
	const m = K[1];
	const y0 = E.eye[1] + 0.022;
	const zc = E.eye[2] - 0.088;
	const up = 0.142 * K[2] * (1 + 0.12 * (o.crown || 0));
	const dn = 0.116 * K[3];
	const F = 0.098;
	const B = 0.126 * (1 + 0.1 * (o.deep || 0));
	const ck = 1 + 0.1 * (o.cheek || 0);
	const W = y =>
		line(
			[
				[-dn, 0.106 * ck * m[0]],
				[-0.055, 0.115 * ck * m[1]],
				[-0.015, 0.116 * ck * m[2]],
				[0.045, 0.114 * m[3]],
				[up, 0.11 * m[4]],
			],
			y - y0,
		);
	const q = y => {
		const t = y - y0;
		return min(1, abs(t) / (t > 0 ? up : dn));
	};
	const back = z => smooth(0.012, -0.055, z - zc);
	const G = (x, y, z) => {
		const t = z - zc;
		const b = back(z);
		const h = y - y0;
		const e = lerp(2.75, 2.15, b);
		const v = lerp(VY, 2.25, b);
		const low = smooth(-0.02, -dn, h);
		const w = W(y) * (1 - 0.3 * low * b);
		const D = t > 0 ? F : B * (1 - 0.42 * low) * (1 + 0.05 * smooth(-0.04, 0.04, h));
		return ((abs(x) / w) ** e + (abs(t) / D) ** e) ** (v / e) + q(y) ** v;
	};
	return {
		y0,
		zc,
		up,
		dn,
		W,
		F,
		B,
		g: G,
		z: (x, y, s = 1) => {
			if (s > 0) {
				const k = (1 - q(y) ** VY) ** (2.75 / VY) - (abs(x) / W(y)) ** 2.75;
				return k <= 0 ? null : zc + F * k ** (1 / 2.75);
			}
			let a = 0;
			let b = 0.2;
			if (G(x, y, zc - 0.0001) > 1) return null;
			for (let i = 0; i < 22; i++) {
				const m = (a + b) / 2;
				G(x, y, zc - m) < 1 ? (a = m) : (b = m);
			}
			return zc - a;
		},
	};
}
export const normalAt = (S, p) => {
	const h = 1e-4;
	const [x, y, z] = p;
	return nrm([
		S.g(x + h, y, z) - S.g(x - h, y, z),
		S.g(x, y + h, z) - S.g(x, y - h, z),
		S.g(x, y, z + h) - S.g(x, y, z - h),
	]);
};
export const ray = (S, d, k = 1) => {
	let a = 0.02;
	let b = 0.3;
	for (let i = 0; i < 26; i++) {
		const m = (a + b) / 2;
		S.g(d[0] * m, S.y0 + d[1] * m, S.zc + d[2] * m) < 1 ? (a = m) : (b = m);
	}
	return [d[0] * a * k, S.y0 + d[1] * a * k, S.zc + d[2] * a * k];
};
// the face mesh, moved
const maps = new WeakMap();
function heights(B) {
	// the original face surface as a small height map, without its nose
	let M = maps.get(B);
	if (M) return M;
	const S = B.prims.find(p => /Face_00_SKIN/.test(p.name) && p.n > 400);
	const V = [];
	for (let i = 0; i < S.n; i++) {
		const x = abs(S.pos[i * 3]);
		const y = S.pos[i * 3 + 1];
		const z = S.pos[i * 3 + 2];
		if (z < 0.02 || (x < 0.021 && y > 1.392 && y < 1.44)) continue;
		V.push([x, y, z]);
	}
	const NX = 22;
	const NY = 36;
	const x1 = 0.105;
	const ya = 1.34;
	const yb = 1.6;
	const D = new Float32Array(NX * NY);
	for (let j = 0; j < NY; j++)
		for (let i = 0; i < NX; i++) {
			const x = (i / (NX - 1)) * x1;
			const y = lerp(ya, yb, j / (NY - 1));
			let w = 1e-12;
			let s = 0;
			for (const p of V) {
				const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
				const k = Math.exp(-d / 0.00016) + 1e-9 / (d + 1e-6);
				w += k;
				s += k * p[2];
			}
			D[j * NX + i] = s / w;
		}
	M = (x, y) => {
		const u = clamp(abs(x) / x1) * (NX - 1.001);
		const v = clamp((y - ya) / (yb - ya)) * (NY - 1.001);
		const i = u | 0;
		const j = v | 0;
		const a = u - i;
		const b = v - j;
		return lerp(
			lerp(D[j * NX + i], D[j * NX + i + 1], a),
			lerp(D[(j + 1) * NX + i], D[(j + 1) * NX + i + 1], a),
			b,
		);
	};
	maps.set(B, M);
	return M;
}
// Below the eyes and beside the mouth the old jaw folds up; there the furry skull is the surface
const jaw = (a, h, bk) => (1 - smooth(-0.05, -0.034, h)) * (bk ? 1 : smooth(0.044, 0.062, a)); // a beak needs no soft mouth at all

const holes = new WeakMap();
export function opening(E, B) {
	let O = holes.get(B);
	if (O) return O;
	const p = B.prims.find(q => /Face_00_SKIN/.test(q.name) && q.n > 400);
	const P = p.pos;
	const at = new Map();
	const w = [];
	const C = new Map();
	const V = new Set();
	for (let i = 0; i < p.n; i++) {
		const k =
			Math.round(P[i * 3] * 2e4) +
			'_' +
			Math.round(P[i * 3 + 1] * 2e4) +
			'_' +
			Math.round(P[i * 3 + 2] * 2e4);
		if (!at.has(k)) at.set(k, i);
		w[i] = at.get(k);
	}
	for (let i = 0; i < p.idx.length; i += 3)
		for (let c = 0; c < 3; c++) {
			const a = w[p.idx[i + c]];
			const b = w[p.idx[i + ((c + 1) % 3)]];
			const k = min(a, b) * 65536 + max(a, b);
			C.set(k, (C.get(k) || 0) + 1);
		}
	for (const [k, c] of C)
		if (c === 1) {
			V.add(Math.floor(k / 65536));
			V.add(k % 65536);
		}
	const Q = [...V]
		.map(i => [P[i * 3], P[i * 3 + 1]])
		.filter(q => q[0] > 0.012 && abs(q[0] - E.eye[0]) < 0.026 && abs(q[1] - E.eye[1]) < 0.026)
		.sort((a, b) => a[0] - b[0]);
	const A = Q[0];
	const Z = Q[Q.length - 1];
	const mid = x => lerp(A[1], Z[1], (x - A[0]) / (Z[0] - A[0]));
	const up = [A, ...Q.filter(q => q !== A && q !== Z && q[1] > mid(q[0])), Z];
	const lo = [A, ...Q.filter(q => q !== A && q !== Z && q[1] <= mid(q[0])), Z];
	const on = (L, x) => {
		let i = 0;
		while (i < L.length - 2 && x > L[i + 1][0]) i++;
		const [a, b] = [L[i], L[i + 1]];
		return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1)));
	};
	const N = 24;
	const T = [];
	const D = [];
	for (let i = 0; i <= N; i++) {
		const x = lerp(A[0], Z[0], i / N);
		T.push(on(up, x));
		D.push(on(lo, x));
	}
	let hh = 0;
	let my = 0;
	for (let i = 6; i <= N - 6; i++) {
		hh = max(hh, (T[i] - D[i]) / 2);
		my += (T[i] + D[i]) / 2 / (N - 11);
	}
	const g = (L, u) => {
		const f = clamp((u + 1) / 2) * N;
		const i = min(N - 1, f | 0);
		return lerp(L[i], L[i + 1], f - i);
	};
	O = { x: (A[0] + Z[0]) / 2, hw: (Z[0] - A[0]) / 2, hh, y: my, top: u => g(T, u), bot: u => g(D, u) };
	holes.set(B, O);
	return O;
}
// Moves one eye as a whole into a new opening
export function eyeWarp(E, B, e) {
	const O = opening(E, B);
	const ks = e.hh / O.hh;
	return (a, y) => {
		const u = (a - O.x) / O.hw;
		const q = clamp(u, -1, 1);
		const T = O.top(q);
		const D = O.bot(q);
		const m = (T + D) / 2;
		const h0 = max((T - D) / 2, 0.002);
		const v = (y - m) / h0;
		const vq = clamp(v, -1, 1);
		const dx = max(0, abs(u) - 1) * O.hw;
		const dy = max(0, abs(v) - 1) * h0;
		const w = (1 - smooth(0.1, 1, hypot(dx / 0.046, dy / (v > 0 ? 0.05 : 0.072)))) * smooth(0.002, 0.013, a);
		const far = d => (d < 0.005 ? d * 1.6 : d + 0.003);
		if (w <= 0) return [a, y, 0];
		const He = e.hh * Math.sqrt(max(0, 1 - (q * 0.955) ** 2)) * (vq > 0 ? 1 - 0.55 * (e.droop || 0) : 1);
		const H1 = lerp(h0 * ks * (vq > 0 ? 1 - 0.55 * (e.droop || 0) : 1), He, e.round);
		const X = q * (1 + 0.26 * e.round * (1 - q * q)) * e.hw + Math.sign(u) * far(dx) * lerp(1, 0.7, e.round);
		const Y =
			lerp((m - O.y) * ks, 0, e.round) +
			vq * H1 +
			Math.sign(v) * far(dy) * (v > 0 ? (e.lash ?? 1) : 0.8) +
			(e.tilt || 0) * X;
		return [e.x + X, e.y + Y, w];
	};
}
const eyeOf = (E, o) => {
	const k = 1 + 0.2 * (o.eyes || 0);
	return {
		x: 0.053 + 0.0045 * (o.gap || 0) + 0.014 * (o.side || 0),
		y: E.eye[1] - 0.009 + 0.008 * (o.high || 0),
		hw: 0.0292 * k * (1 - 0.1 * (o.side || 0)),
		hh: 0.0338 * k * (1 + 0.18 * (o.tall || 0)),
		round: clamp(0.84 + 0.45 * (o.round || 0)),
		tilt: -0.085 + 0.26 * (o.tilt || 0),
		droop: max(0, o.droop || 0),
		lash: 0.8,
	};
};
function reshape(J, E, o, B) {
	const S = form(E, o);
	const Z0 = heights(B);
	const [ex, ey] = E.eye;
	const my = E.mouth[0];
	const e = eyeOf(E, o);
	const warp = eyeWarp(E, B, e);
	const MY = BEAKS[o.snout] || o.snout === 'kit' ? E.eye[1] - 0.0405 : my + 0.0035;
	const bk = !!BEAKS[o.snout] || o.snout === 'kit';
	const mk = bk ? 0.34 : 0.8 * (1 + 0.3 * (o.mouth || 0));
	const O = opening(E, B);
	const bend = ([x, y, z]) => {
		const s = x < 0 ? -1 : 1;
		const a = abs(x);
		const [xe, ye, we] = warp(a, y);
		const wm = bk
			? 1 - smooth(1, 1.7, hypot(a / 0.028, (y - my) / 0.021))
			: 1 - smooth(1, 2.1, hypot(a / 0.027, (y - my) / 0.011));
		// everything between the features stretches to fill the wide outline
		let X = a * lerp(1.12, 1.05, smooth(ey + 0.03, ey + 0.1, y));
		let Y = y;
		X = lerp(X, xe, we);
		Y = lerp(Y, ye, we);
		X = lerp(X, a * mk, wm * (1 - we));
		Y = lerp(Y, MY + (y - my) * (bk ? 0.05 : lerp(mk, 1, 0.3)), wm * (1 - we));
		const nose = Math.exp(-((a / 0.013) ** 2) - ((y - lerp(ey, my, 0.55)) / 0.021) ** 2);
		const res = z - Z0(a, y);
		const keep = lerp(lerp(0.3, 1.25, we), 0.85, wm * (1 - we)) * (1 - 0.92 * nose * (1 - we));
		const side = smooth(0.03, 0.058, z);
		const rho = X / S.W(Y);
		const out =
			lerp(0.0036, -0.005, smooth(0.82, 0.98, rho)) -
			0.01 * min(1, S.up / 0.142) * smooth(S.y0 + S.up * 0.535, S.y0 + S.up * 0.73, Y) -
			0.013 * jaw(X, Y - S.y0 + 0.022, bk);
		const calm = 1 - smooth(0.62, 0.84, rho) * (1 - we);
		// a low crown pushes the forehead down with it
		{
			const top = S.y0 + S.up * 0.93;
			const r = 0.03;
			if (Y > top - r) Y = top - r * Math.exp(-(Y - top + r) / r);
		}
		const zf = S.z(min(X, S.W(Y) * 0.955), clamp(Y, S.y0 - S.dn * 0.94, S.y0 + S.up * 0.94)) ?? S.zc;
		const front = zf + res * keep * calm + out;
		let Z = front;
		if (side < 1) {
			const d = nrm([X, Y - S.y0, max(0.001, z - S.zc) * 1.02]);
			const p = ray(S, d, 0.955);
			X = lerp(p[0], X, side);
			Y = lerp(p[1], Y, side);
			Z = lerp(p[2], front, side);
		}
		if (bk) Z -= 0.016 * wm * (1 - we);
		return [s * X, Y, Z];
	};
	// Expressions
	const under = X => {
		const t = clamp((X - e.x) / e.hw, -1.3, 1.3);
		return e.y - e.hh * (0.2 + 0.15 * max(0, 1 - t * t)) + e.tilt * 0.5 * (X - e.x);
	};
	const front = (X, Y) =>
		S.z(min(abs(X), S.W(Y) * 0.955), clamp(Y, S.y0 - S.dn * 0.94, S.y0 + S.up * 0.94)) ?? S.zc;
	const shutting = line =>
		Object.assign(
			([x, y, z], [X, Y, Z]) => {
				if (z < E.eye[2] - 0.045) return null;
				const a = abs(x);
				const u = (a - O.x) / O.hw;
				const q = clamp(u, -1, 1);
				const T = O.top(q);
				const D = O.bot(q);
				const side = 1 - smooth(1.02, 1.75, abs(u));
				if (side <= 0) return null;
				const Yt = warp(lerp(O.x + q * O.hw, a, 0), T)[1];
				const Yb = warp(O.x + q * O.hw, D)[1];
				const up = y >= (T + D) / 2;
				const L = under(abs(X));
				const far = up ? 1 - smooth(0.004, 0.046, Y - Yt) : 1 - smooth(0.003, 0.02, Yb - Y);
				const low = line && !up;
				const dy = low ? (L - 0.0012 + (Y - Yb) * 0.06 - Y) * side : (L - (up ? Yt : Yb)) * far * side;
				/* the lower line folds up behind the upper one */ if (abs(dy) < 1e-6) return null;
				return [X, Y + dy, Z + front(X, Y + dy) - front(X, Y) + (low ? -0.003 : 0.0012 * far) * side];
			},
			{ all: 1 },
		);

	const lids = (q, p) => {
		const d = e.y - e.hh - p[1];
		const k = 1 - smooth(0.002, 0.016, d) * smooth(E.eye[2] - 0.06, E.eye[2] - 0.03, p[2]);
		return q.map((v, i) => lerp(p[i], v, k));
	};
	bend.morph = (name, prim) => {
		const n = name.replace(/^.*Fcl_/, '').toLowerCase();
		const skin = /_SKIN/.test(prim);
		if (/^eye_close/.test(n) && /Iris|Highlight/.test(prim)) return 0;
		if (/^eye_(close|joy)/.test(n) && /White/.test(prim))
			return Object.assign(
				(r, p) =>
					(/_r$/.test(n) && r[0] > 0) || (/_l$/.test(n) && r[0] < 0) ? null : [p[0], p[1], p[2] - 0.022],
				{ all: 1 },
			);
		const shut = shutting(/Eyeline/.test(prim));
		if (/^eye_close/.test(n))
			return n === 'eye_close'
				? shut
				: Object.assign((r, p) => ((/_r$/.test(n) ? r[0] < 0 : r[0] > 0) ? shut(r, p) : null), { all: 1 });
		if (bk && skin && /^(mth|ha)_/.test(n)) return 0;
		if (skin && /^(eye|all)_/.test(n)) return lids;
		return null;
	};
	return bend;
}
// pieces
const FUR = 7;
export const make = (list, more = {}) => {
	let n = 0;
	let m = 0;
	for (const p of list) {
		n += p.pos.length / 3;
		m += p.idx.length;
	}
	const O = {
		pos: new Float32Array(n * 3),
		nor: new Float32Array(n * 3),
		uv: new Float32Array(n * 2),
		si: new Uint16Array(n * 4),
		sw: new Float32Array(n * 4),
		idx: new Array(m),
	};
	let a = 0;
	let b = 0;
	for (const p of list) {
		const k = p.pos.length / 3;
		O.pos.set(p.pos, a * 3);
		O.nor.set(p.nor, a * 3);
		for (let i = 0; i < k; i++) {
			O.uv[(a + i) * 2] = p.r;
			O.uv[(a + i) * 2 + 1] = p.t ? p.t[i] : 1;
			O.sw[(a + i) * 4] = 1;
		}
		for (let i = 0; i < p.idx.length; i++) O.idx[b + i] = p.idx[i] + a;
		a += k;
		b += p.idx.length;
	}
	return {
		name: 'critter_CLOTH',
		key: 'critter',
		kind: 'creature',
		n,
		...O,
		ids: [head],
		morphs: [],
		map: null,
		alpha: 'OPAQUE',
		gear: 1,
		layer: 99,
		space: 'head',
		...more,
	};
};
export const flip = p => {
	const pos = p.pos.slice();
	const nor = p.nor.slice();
	const idx = p.idx.slice();
	for (let i = 0; i < pos.length; i += 3) {
		pos[i] *= -1;
		nor[i] *= -1;
	}
	for (let i = 0; i < idx.length; i += 3) {
		const t = idx[i];
		idx[i] = idx[i + 1];
		idx[i + 1] = t;
	}
	return { ...p, pos, nor, idx };
};
export const spline = (P, t) => {
	const m = P.length - 1;
	const f = clamp(t) * m;
	const k = min(m - 1, f | 0);
	const u = f - k;
	const at = i => P[clamp(i, 0, m)];
	const a = at(k - 1);
	const b = at(k);
	const c = at(k + 1);
	const d = at(k + 2);
	return [0, 1, 2].map(
		j =>
			0.5 *
			(2 * b[j] +
				(c[j] - a[j]) * u +
				(2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u +
				(3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u),
	);
};
export const SHARP = [
	[0, 0.62],
	[0.2, 0.94],
	[0.38, 1],
	[0.64, 0.72],
	[0.85, 0.32],
	[1, 0.012],
];
export const CURL = [
	[0, 0.55],
	[0.25, 0.92],
	[0.5, 1],
	[0.75, 0.84],
	[0.9, 0.52],
	[1, 0.02],
];
// One lock of fur: fat, a little flat, ending in a clean point. face: the way its broad side looks
export function lock(P, r, face, o = {}) {
	const nu = o.nu || 10;
	const nv = o.nv || 13;
	const pos = [];
	const nor = [];
	const t = [];
	const idx = [];
	const fl = o.flat ?? 0.46;
	const prof = o.prof || SHARP;
	for (let j = 0; j <= nv; j++) {
		const v = 1 - (1 - j / nv) ** 1.25;
		const c = spline(P, v);
		const T = nrm(add(spline(P, min(1, v + 0.02)), spline(P, max(0, v - 0.02)), -1));
		const N = nrm(add(face, T, -dot(face, T)));
		const S = crs(T, N);
		const w = line(prof, v) * r;
		const dw = ((line(prof, min(1, v + 0.03)) - line(prof, max(0, v - 0.03))) * r) / 0.06 / (o.len || 0.06);
		for (let i = 0; i <= nu; i++) {
			const a = (i / nu) * TAU;
			const x = cos(a);
			const y = sin(a);
			pos.push(...add(add(c, S, x * w), N, y * w * fl));
			{
				const n = nrm(add(add(add([0, 0, 0], S, x * fl), N, y), T, -dw * 0.4 * fl));
				const q = o.root ? 1 - smooth(0.05, o.fade ?? 0.55, v) : 0;
				nor.push(
					...(q > 0
						? nrm(
								add(
									n.map(e => e * (1 - q)),
									o.root,
									q,
								),
							)
						: n),
				);
			}
			t.push((o.t0 ?? 0.35) + (1 - (o.t0 ?? 0.35)) * v);
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				idx.push(q, q + nu + 2, q + 1, q, q + nu + 1, q + nu + 2);
			}
		}
	}
	return { pos, nor, idx, t, r: o.r ?? FUR };
}
function skull(S, bk, nu = 56, nv = 34) {
	const pos = [];
	const nor = [];
	const idx = [];
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const a = (i / nu) * TAU;
			const b = (j / nv - 0.5) * PI * 0.998;
			const p = ray(S, [sin(a) * cos(b), sin(b), cos(a) * cos(b)]);
			const n = normalAt(S, p);
			if (p[2] > S.zc) {
				const f =
					(1 - smooth(0.66, 0.82, abs(p[0]) / S.W(p[1]))) *
					smooth(-S.dn * 0.92, -S.dn * 0.72, p[1] - S.y0) *
					(1 - smooth(S.up * 0.437, S.up * 0.66, p[1] - S.y0)) *
					(1 - jaw(abs(p[0]), p[1] - S.y0 + 0.022, bk));
				p[2] = max(S.zc + 0.01, p[2] - 0.034 * min(1, S.up / 0.142) ** 2.2 * f);
			}
			pos.push(...p);
			nor.push(...n);
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
			}
		}
	return { pos, nor, idx, r: FUR };
}
const both = p => [p, flip(p)];

const POINTS = {
	cheek: {
		side: [
			[0.022, 74, 0.056, 0.027, 0.3, 0.75],
			[-0.018, 70, 0.072, 0.031, 0.46, 0.62],
			[-0.054, 60, 0.062, 0.0285, 0.8, 0.45],
			[-0.08, 40, 0.036, 0.0215, 1.25, 0.2],
		],
		back: [
			[-0.02, 108, 0.05, 0.026, 0.8, 0.5],
			[-0.058, 128, 0.05, 0.027, 1.25, 0.3],
		],
	},
	small: {
		side: [
			[-0.012, 72, 0.046, 0.0255, 0.42, 0.62],
			[-0.05, 62, 0.046, 0.0255, 0.8, 0.45],
			[-0.078, 42, 0.028, 0.0195, 1.25, 0.2],
		],
		back: [[-0.052, 122, 0.036, 0.024, 1.25, 0.3]],
	},
	mane: {
		side: [
			[0.058, 78, 0.066, 0.029, 0.1, 0.85],
			[0.018, 74, 0.092, 0.035, 0.34, 0.72],
			[-0.028, 68, 0.098, 0.035, 0.58, 0.55],
			[-0.066, 54, 0.07, 0.03, 1.05, 0.32],
			[-0.086, 34, 0.036, 0.022, 1.35, 0.15],
		],
		back: [
			[0.04, 108, 0.074, 0.033, 0.5, 0.6],
			[-0.008, 116, 0.084, 0.035, 0.85, 0.5],
			[-0.05, 134, 0.08, 0.035, 1.25, 0.35],
		],
	},
	swept: {
		side: [
			[0.036, 80, 0.07, 0.026, -0.35, 1.1],
			[0.004, 76, 0.084, 0.03, -0.12, 1.0],
			[-0.03, 70, 0.08, 0.03, 0.1, 0.9],
			[-0.062, 58, 0.054, 0.025, 0.45, 0.7],
		],
		back: [
			[-0.01, 112, 0.058, 0.028, 0.1, 0.8],
			[-0.05, 130, 0.054, 0.028, 0.7, 0.5],
		],
	},
	spiky: {
		side: [
			[0.034, 80, 0.044, 0.018, 0.05, 0.9],
			[0.012, 77, 0.052, 0.019, 0.2, 0.85],
			[-0.01, 74, 0.056, 0.0195, 0.34, 0.75],
			[-0.032, 69, 0.054, 0.019, 0.5, 0.65],
			[-0.053, 61, 0.046, 0.018, 0.72, 0.5],
			[-0.072, 49, 0.034, 0.0165, 1.0, 0.3],
		],
		back: [
			[-0.014, 106, 0.046, 0.02, 0.5, 0.6],
			[-0.042, 118, 0.046, 0.02, 0.8, 0.45],
			[-0.066, 138, 0.04, 0.02, 1.2, 0.3],
		],
	},
	long: {
		side: [
			[-0.004, 73, 0.088, 0.033, 0.95, 0.45],
			[-0.042, 62, 0.098, 0.034, 1.35, 0.28],
			[-0.074, 45, 0.07, 0.027, 1.7, 0.14],
		],
		back: [
			[-0.03, 112, 0.072, 0.032, 1.2, 0.35],
			[-0.062, 134, 0.066, 0.032, 1.6, 0.2],
		],
	},
	puff: {
		side: [
			[-0.006, 71, 0.05, 0.04, 0.5, 0.55],
			[-0.048, 60, 0.056, 0.042, 0.85, 0.4],
			[-0.078, 40, 0.038, 0.03, 1.2, 0.2],
		],
		back: [[-0.044, 116, 0.046, 0.038, 1.0, 0.35]],
	},
	none: { side: [], back: [] },
};
const point = (S, E, [y, az, len, w, drop, sweep], s = 1, r = FUR) => {
	const a = (az * PI) / 180;
	const Y = E.eye[1] + y;
	const at = u => {
		const q = a + u;
		const d = nrm([sin(q), (Y - S.y0) / 0.105, cos(q)]);
		return ray(S, d);
	};
	const P = at(-0.17);
	const M = at(0);
	const n = normalAt(S, M);
	const t = nrm(add(at(0.12), M, -1));
	const out = nrm([n[0] + t[0] * sweep, n[1] * 0.4 - drop, n[2] + t[2] * sweep]);
	const A = add(P, normalAt(S, P), -w * 0.95);
	const B2 = add(M, n, -w * 0.3);
	const C = add(add(M, out, len * 0.52), n, w * 0.16);
	const D = add(M, nrm(add(out, [0, -0.35, 0])), len);
	return lock(
		[A, B2, C, D].map(p => [p[0] * s, p[1], p[2]]),
		w,
		[n[0] * s, n[1], n[2]],
		{ flat: 0.42, nu: 12, nv: 16, len: len * 1.4, root: [n[0] * s, n[1], n[2]], fade: 0.62, prof: FAN, r },
	);
};
const FAN = [
	[0, 0.5],
	[0.22, 0.92],
	[0.4, 1],
	[0.6, 0.8],
	[0.8, 0.43],
	[1, 0.01],
];
const furs = (S, E, kind, k, o = {}) => {
	const P = POINTS[kind] || POINTS.cheek;
	const f = 1 + 0.45 * k;
	const fl = 1 + 0.45 * (o.flen || 0);
	const fd = 0.55 * (o.fdrop || 0);
	const fw = 1 + 0.35 * (o.fwide || 0);
	const grow = p => [p[0], p[1], p[2] * f * fl, p[3] * lerp(1, f, 0.5) * fw, p[4] + fd, p[5]];
	const L = [];
	for (const p of [...P.side, ...P.back]) for (const s of [1, -1]) L.push(point(S, E, grow(p), s));
	if (kind !== 'none') {
		for (const [y, az, l, w, d, sw] of [
			[-0.07, 158, 0.046, 0.027, 1.5, 0.1],
			[-0.04, 180, 0.056, 0.032, 1.35, 0],
			[-0.078, 180, 0.05, 0.029, 1.6, 0],
		])
			for (const s of az === 180 ? [1] : [1, -1]) L.push(point(S, E, grow([y, az, l, w, d, sw]), s));
		for (const [x, z, l, w, tx, tz] of [
			[0.012, -0.02, 0.05, 0.022, 0.1, -0.85],
			[-0.022, -0.036, 0.044, 0.021, -0.35, -0.8],
			[0.03, -0.052, 0.038, 0.0195, 0.45, -0.85],
		]) {
			const b = [x, S.y0 + S.up * 0.96, S.zc + z];
			const n = [0, 1, 0];
			const o = nrm([tx, 0.62, tz]);
			L.push(
				lock(
					[
						add(b, [0, -0.014, 0.026]),
						add(b, [0, -0.002, 0.006]),
						add(add(b, o, l * 0.5), n, 0.004),
						add(b, nrm(add(o, [0, -0.35, 0])), l),
					],
					w,
					n,
					{ flat: 0.5, nu: 12, nv: 16, len: l * 1.3, root: n, prof: FAN },
				),
			);
		}
	}
	return L;
};
// Forelocks: a few fat tapered locks from one whorl, laid over each other and swept to a side
const LOCKS = {
	curl: {
		at: [0.01, -0.012, 0.01],
		L: [
			[[-0.012, 0.03, 0.036], [-0.044, 0.026, 0.07], [-0.062, -0.016, 0.078], 0.025],
			[[0.01, 0.036, 0.04], [0.0, 0.03, 0.084], [-0.026, -0.02, 0.098], 0.027],
			[[0.026, 0.028, 0.034], [0.04, 0.014, 0.074], [0.026, -0.026, 0.09], 0.023],
			[[-0.018, 0.024, 0.014], [-0.05, 0.024, 0.036], [-0.066, -0.004, 0.05], 0.019],
			[[0.02, 0.034, 0.004], [0.036, 0.05, 0.01], [0.06, 0.046, 0.026], 0.015],
		],
	},
	swirl: {
		at: [0.04, -0.012, -0.008],
		L: [
			[[0.02, 0.044, 0.03], [-0.036, 0.048, 0.076], [-0.076, -0.008, 0.086], 0.034],
			[[0.04, 0.046, 0.036], [0.004, 0.04, 0.094], [-0.044, -0.036, 0.106], 0.035],
			[[0.056, 0.034, 0.034], [0.046, 0.016, 0.092], [0.01, -0.05, 0.108], 0.031],
			[[0.066, 0.018, 0.024], [0.076, -0.004, 0.072], [0.056, -0.052, 0.092], 0.025],
			[[0.006, 0.036, 0.002], [-0.052, 0.044, 0.03], [-0.094, 0.01, 0.04], 0.028],
			[[0.026, 0.04, -0.01], [0.02, 0.066, -0.014], [-0.008, 0.08, -0.004], 0.017],
		],
	},
	spikes: {
		at: [0.004, -0.012, 0.006],
		L: [
			[[0.002, 0.028, 0.02], [-0.004, 0.052, 0.044], [-0.022, 0.06, 0.078], 0.022],
			[[0.018, 0.024, 0.016], [0.03, 0.044, 0.036], [0.034, 0.046, 0.068], 0.02],
			[[-0.018, 0.024, 0.014], [-0.04, 0.038, 0.03], [-0.062, 0.034, 0.054], 0.019],
		],
	},
	sweep: {
		at: [0.034, -0.012, 0.0],
		L: [
			[[0.03, 0.03, 0.036], [-0.006, 0.034, 0.084], [-0.06, -0.01, 0.092], 0.03],
			[[0.042, 0.026, 0.038], [0.02, 0.018, 0.092], [-0.034, -0.036, 0.104], 0.029],
			[[0.012, 0.03, 0.012], [-0.04, 0.034, 0.048], [-0.086, 0.0, 0.062], 0.026],
			[[0.054, 0.014, 0.028], [0.062, -0.004, 0.07], [0.046, -0.04, 0.088], 0.022],
		],
	},
	crest: {
		at: [0.0, -0.014, 0.02],
		L: [
			[[0.004, 0.03, 0.02], [0.004, 0.058, -0.02], [0.0, 0.078, -0.078], 0.023],
			[[0.022, 0.024, 0.012], [0.046, 0.046, -0.024], [0.06, 0.062, -0.076], 0.0215],
			[[-0.018, 0.024, 0.012], [-0.042, 0.048, -0.022], [-0.056, 0.066, -0.072], 0.0215],
			[[0.034, 0.012, 0.0], [0.076, 0.022, -0.034], [0.098, 0.026, -0.084], 0.02],
			[[-0.03, 0.012, 0.0], [-0.072, 0.024, -0.034], [-0.094, 0.03, -0.082], 0.02],
			[[0.01, 0.026, 0.036], [0.018, 0.044, 0.024], [0.022, 0.064, -0.012], 0.0165],
		],
	},
	wool: null,
	none: null,
};
const forelock = (S, E, kind, k, r) => {
	const K = LOCKS[kind];
	if (!K) return [];
	const top = S.y0 + S.up - 0.013;
	const w = p => [
		p[0] * k,
		top + p[1] * lerp(1, k, 0.8) - max(0, p[2] - 0.05) * 0.1,
		S.zc + 0.004 + p[2] * lerp(1, k, 0.35),
	];
	return K.L.map(([a, b, c, q], i) => {
		const P = [w(K.at), w(a), w(b), w(c)];
		const m = P[2];
		return lock(P, q * k, nrm([m[0] * 3, 0.75 - i * 0.05, 0.75]), {
			flat: 0.52,
			prof: [
				[0, 0.45],
				[0.2, 0.82],
				[0.42, 1],
				[0.64, 0.82],
				[0.84, 0.42],
				[1, 0.012],
			],
			nu: 12,
			nv: 22,
			len: 0.11,
			r,
		});
	});
};
function nose(S, E, k) {
	const y = E.eye[1] - 0.027;
	const z = S.z(0, y) + 0.0062;
	const pos = [];
	const nor = [];
	const idx = [];
	const nu = 16;
	const nv = 10;
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const a = (i / nu) * TAU;
			const b = (j / nv - 0.5) * PI;
			const x = sin(a) * cos(b);
			const w = sin(b);
			const d = cos(a) * cos(b);
			const n = nrm([x, w, d]);
			pos.push(
				x * 0.0092 * k * lerp(0.62, 1.08, smooth(-0.9, 0.5, w)),
				y + w * 0.0062 * k,
				z + d * 0.0046 * k,
			);
			nor.push(...n);
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
			}
		}
	return { pos, nor, idx, r: 0 };
}
// Ears and horns are made for a human skull
const seat = S => (p, key) => {
	if (!/^(ears|horns)$/.test(key) || p.space !== 'head') return;
	const X = p.pos;
	let hi = -9;
	for (let i = 1; i < p.n * 3; i += 3) hi = max(hi, X[i]);
	const low = key === 'ears' && hi < S.y0 + S.up * 1.12;
	const f = q => {
		const s = q[0] < 0 ? -1 : 1;
		const a = abs(q[0]);
		if (low) return [q[0] + s * 0.024, q[1] - 0.006, q[2] + 0.004];
		q = [s * (a - 0.008 * smooth(0, 0.03, a)), q[1] - 0.006, q[2]];
		const w = smooth(S.y0 + S.up * 0.98, S.y0 + S.up * 0.58, q[1]) * smooth(0.045, 0.085, abs(q[0]));
		if (!w || S.g(...q) <= 0.97) return q;
		const d = [q[0], q[1] - S.y0, q[2] - S.zc];
		const l = hypot(...d);
		const t = ray(
			S,
			d.map(v => v / l),
			0.985,
		);
		return q.map((v, i) => lerp(v, t[i], w));
	};
	for (let i = 0; i < p.n * 3; i += 3) X.set(f([X[i], X[i + 1], X[i + 2]]), i);
	for (const b of p.addBones || []) b.at = f(b.at);
};
// Small beaks: an upper and a lower half that part with the mouth shapes
const BEAKS = {
	beak: [0.036, 0.0165, 0.0155, 0.0075, 0.009, 1.5],
	long: [0.092, 0.0225, 0.0225, 0.01, 0.013, 1.25],
	bill: [0.06, 0.033, 0.0165, 0.0105, -0.007, 5.0],
};
const OPENS = {
	A: 1,
	E: 0.5,
	I: 0.28,
	O: 0.85,
	U: 0.45,
	Joy: 0.85,
	Fun: 0.3,
	Surprised: 0.85,
	Angry: 0.22,
	Large: 1,
};
function beak(S, E, kind, o, names) {
	const [L0, w0, h0, h1, hook, blunt] = BEAKS[kind];
	const k = 1 + 0.3 * (o.nose || 0);
	const L = L0 * k * (1 + 0.45 * (o.beak || 0));
	const y0 = E.eye[1] - 0.04;
	const z0 = S.z(0, y0) - 0.012;
	const wide = kind === 'bill';
	const wid = t =>
		w0 * k * (wide ? lerp(1, 1.1, sin(PI * t)) : 1) * max(0, 1 - t ** blunt) ** (wide ? 0.42 : 0.9);
	const mid = t => y0 - hook * k * t * t + (wide ? 0.0035 * (1 - t) : 0);
	const smile = (x, t) => 0.005 * k * (abs(x) / (w0 * k)) ** 2 * (1 - t * 0.6);
	const half = (up, t0, t1, r, nv = 10, nu = 20) => {
		const pos = [];
		const nor = [];
		const idx = [];
		const P = (u, v) => {
			const t = lerp(t0, t1, v);
			const a = u * TAU;
			const w = max(wid(t), 0.0004);
			const x = cos(a) * w;
			const sn = sin(a);
			const H =
				(up ? (sn > 0 ? h0 * lerp(1, 0.34, t ** 1.2) : 0.0012) : sn > 0 ? 0.001 : h1 * lerp(1, 0.3, t)) *
				k *
				min(1, w / (w0 * k * 0.35));
			return [x, mid(t) + sn * H + smile(x, t) + (up ? 0.0003 : -0.0004), z0 + (0.012 + L) * t];
		};
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i <= nu; i++) {
				const u = i / nu;
				const v = j / nv;
				const e = 1e-3;
				const p = P(u, v);
				const d1 = add(P(u + e, v), P(u - e, v), -1);
				const d2 = add(P(u, min(1, v + e)), P(u, max(0, v - e)), -1);
				pos.push(...p);
				nor.push(...nrm(crs(d1, d2)));
				if (i < nu && j < nv) {
					const q = j * (nu + 1) + i;
					idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
				}
			}
		return { pos, nor, idx, r };
	};
	const tip = kind === 'long' ? 0.7 : 1;
	const upper = [half(1, 0, tip, 0, 12), ...(tip < 1 ? [half(1, tip, 1, 3, 6)] : [])];
	const lower = [half(0, 0, tip * 0.94, 0, 10), ...(tip < 1 ? [half(0, tip * 0.94, 0.94, 3, 5)] : [])];
	const inner = half(0, 0.02, 0.9, 1, 6, 12);
	for (let i = 1; i < inner.pos.length; i += 3) inner.pos[i] += 0.0012;
	const low = make([...lower, inner], { name: 'beak_CLOTH', cast: 0 });
	const hz = z0 + 0.004;
	const hy = y0 - 0.002;
	low.morphs = names.map(n => {
		const d = new Float32Array(low.n * 3);
		const q = OPENS[n.replace(/^.*Fcl_(MTH|ALL)_/, '')];
		if (!q || !/Fcl_(MTH|ALL)_/.test(n)) return d;
		const a = q * (wide ? 0.42 : 0.4);
		const c = cos(a);
		const z = sin(a);
		for (let i = 0; i < low.n * 3; i += 3) {
			const y = low.pos[i + 1] - hy;
			const w = low.pos[i + 2] - hz;
			d[i + 1] = y * c - w * z - y;
			d[i + 2] = y * z + w * c - w;
		}
		return d;
	});
	const top = upper;
	if (wide)
		for (const s2 of [1, -1]) {
			const x = 0.0085 * k * s2;
			const z = z0 + 0.012 + L * 0.3;
			top.push({ ...dome([x, mid(0.35) + h0 * k * 0.8 + smile(x, 0.3), z], [0.002, 0.0012, 0.004]), r: 3 });
		}
	return [top, low];
}
export function dome(c, r, nu = 12, nv = 8) {
	const pos = [];
	const nor = [];
	const idx = [];
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const a = (i / nu) * TAU;
			const b = (j / nv - 0.5) * PI;
			const n = [sin(a) * cos(b), sin(b), cos(a) * cos(b)];
			pos.push(c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]);
			nor.push(...nrm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]));
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
			}
		}
	return { pos, nor, idx, r: FUR };
}

const CURLS = [
	[8, 86, 34],
	[-34, 52, 27],
	[30, 55, 30],
	[-92, 50, 31],
	[94, 47, 28],
	[-150, 49, 30],
	[152, 52, 32],
	[-72, 16, 24],
	[72, 14, 22],
	[-118, 13, 29],
	[116, 10, 31],
	[-168, 10, 30],
	[164, 13, 27],
	[-142, -22, 27],
	[140, -24, 28],
	[180, -26, 26],
].map(([a, e, s]) => [
	[sin((a * PI) / 180) * cos((e * PI) / 180), sin((e * PI) / 180), cos((a * PI) / 180) * cos((e * PI) / 180)],
	(s * PI) / 180,
]);
const HEM = a => {
	a = abs(a);
	return (
		lerp(lerp(lerp(40, 14, smooth(28, 66, a)), -22, smooth(66, 108, a)), -40, smooth(108, 160, a)) -
		4 * abs(sin((a * PI) / 52))
	);
};
export const fleece = (at, H1, r, nu = 72, nv = 34) => {
	const P = (az, v) => {
		const el = lerp(90, HEM(az), min(1, v));
		const q = (el * PI) / 180;
		const z = (az * PI) / 180;
		const d = [sin(z) * cos(q), sin(q), cos(z) * cos(q)];
		const { p, n } = at(az, el);
		let s = 0;
		for (const [c, w] of CURLS) {
			const t = Math.acos(clamp(dot(c, d), -1, 1)) / w;
			if (t < 1) s += (1 - t * t) ** 4;
		}
		const h = 0.1 + 0.9 * min(1.1, s ** 0.2);
		const e = v > 0.84 ? (v - 0.84) / 0.16 : 0;
		return [add(p, n, H1 * (e > 1 ? -0.25 : h * Math.sqrt(max(0, 1 - e * e)) - 0.25 * smooth(0.8, 1, e))), n];
	};
	const pos = [];
	const nor = [];
	const idx = [];
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const az = (i / nu) * 360 - 180;
			const v = j / nv;
			const [p, n] = P(az, v);
			const a = add(P(az + 0.8, max(0.02, v))[0], P(az - 0.8, max(0.02, v))[0], -1);
			const b = add(P(az, min(1, v + 0.006))[0], P(az, max(0, v - 0.006))[0], -1);
			let m = nrm(crs(b, a));
			if (dot(m, n) < 0) m = m.map(q => -q);
			if (v < 0.02) m = n;
			pos.push(...p);
			nor.push(...m);
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				idx.push(q, q + nu + 1, q + nu + 2, q, q + nu + 2, q + 1);
			}
		}
	return { pos, nor, idx, r };
};
const wool = (S, k, r) => [
	fleece(
		(az, el) => {
			const a = (az * PI) / 180;
			const e = (el * PI) / 180;
			const p = ray(S, [sin(a) * cos(e), sin(e), cos(a) * cos(e)], 0.995);
			return { p, n: normalAt(S, p) };
		},
		0.058 * lerp(1, k, 0.8),
		r,
	),
];
export const CRITTER = {
	critter: {
		n: 'Critter',
		cols: ['Nose', 'Mouth inside', 'Forelock', 'Detail'],
		ears: 0,
		wide: HEADWIDE,
		crease: 0,
		opts: {
			fluff: ['Cheek fluff', -1, 1, 0],
			flen: ['Fluff length', -1, 1, 0],
			fwide: ['Fluff width', -1, 1, 0],
			fdrop: ['Fluff up or down', -1, 1, 0],
			eyes: ['Eye size', -1, 1, 0],
			high: ['Eye position', -1, 1, 0],
			gap: ['Eye spacing', -1, 1, 0],
			round: ['Eye roundness', -1, 1, 0],
			tall: ['Eye height', -1, 1, 0],
			tilt: ['Eye tilt', -1, 1, 0],
			droop: ['Heavy lids', 0, 1, 0],
			side: ['Eyes to the side', 0, 1, 0],
			cheek: ['Cheek width', -1, 1, 0],
			skull: ['Head shape', Object.entries(SKULLS).map(([k, v]) => [k, v[0]]), 'soft'],
			crown: ['Head height', -1, 1, 0],
			lock: ['Forelock size', -1, 1, 0],
			nose: ['Nose size', -1, 1, 0],
			mouth: ['Mouth size', -1, 1, 0],
			tufts: ['Cheek style', Object.keys(POINTS), 'cheek'],
			front: ['Forelock', Object.keys(LOCKS), 'curl'],
			snout: ['Nose or beak', ['nose', 'beak', 'long', 'bill', 'none', 'kit'], 'nose'],
			beak: ['Beak length', -1, 1, 0],
		},
		reshape,
		eyes: (J, E, o) => {
			const e = eyeOf(E, o);
			return { ...E, eye: [e.x, e.y, E.eye[2]] };
		},

		normal(J, E, o) {
			const S = form(E, o);
			const e = eyeOf(E, o);
			const my = E.mouth[0];
			return (p, n) => {
				const a = abs(p[0]);
				const w =
					smooth(0.86, 1.22, hypot((a - e.x) / (e.hw * 1.32), (p[1] - e.y) / (e.hh * 1.28))) *
					smooth(1, 1.8, hypot(a / 0.02, (p[1] - my) / 0.01));
				if (w <= 0) return n;
				const m = normalAt(S, [
					clamp(p[0], -S.W(p[1]) * 0.97, S.W(p[1]) * 0.97),
					p[1],
					max(p[2], S.zc + 0.002),
				]);
				return nrm(n.map((v, i) => lerp(v, m[i], w)));
			};
		},
		pieces(J, E, o, B) {
			ctx.seat = seat(form(E, o));
			const S = form(E, o);
			const k = o.fluff || 0;

			if (ctx.list)
				scalp(ctx.list, E, p => {
					const w = smooth(E.eye[1] - 0.045, E.eye[1] + 0.005, p[1]);
					if (!w || S.g(...p) < 0.84) return p;
					const q = ray(S, nrm([p[0], p[1] - S.y0, p[2] - S.zc]), 0.93);
					return p.map((v, i) => lerp(v, q[i], w));
				});
			const kl = 1 + 0.35 * (o.lock || 0);
			const fr = o.front in LOCKS ? o.front : 'curl';
			const sn = o.snout || 'nose';
			const B1 = BEAKS[sn] ? beak(S, E, sn, o, B.names) : null;
			const top = fr === 'wool' ? wool(S, kl, 2) : forelock(S, E, fr, kl, 2);
			return [
				make(
					[
						skull(S, !!B1 || sn === 'kit'),
						...furs(S, E, POINTS[o.tufts] ? o.tufts : 'cheek', k, o),
						...(B1 ? B1[0] : sn === 'none' || sn === 'kit' ? [] : [nose(S, E, 1 + 0.4 * (o.nose || 0))]),
					],
					{ cast: 0 },
				),
				top.length && make(top, { name: 'forelock_CLOTH' }),
				B1?.[1],
			].filter(Boolean);
		},
	},
};

const hw = o => clamp(o.how ?? 0.8);
const broadened = (E, o) => {
	const [, ey, ez] = E.eye;
	const k = E.k;
	const h = smooth(0.2, 1, hw(o));
	const br = 0.075 * h * (1 + (o.broad || 0));
	const low = 0.008 * h * (1 + (o.flat || 0));
	const slope = 0.26 * h;
	const dm = (o.domes || 0) * h;
	const jaw = (o.jaw || 0) * h;
	const lg = (o.long || 0) * h;
	const sl = (o.sleek || 0) * h;
	/* what gives a smooth head an outline of its own */ return ([x, y, z]) => {
		const f = smooth(E.chin - 0.006, E.chin + 0.04 * k, y);
		if (!f) return [x, y, z];
		if (sl) {
			const u0 = max(0, y - ey - 0.008);
			const c0 = ez - 0.085;
			const w = smooth(0.01, 0.075, u0);
			const fr = smooth(c0, ez - 0.012, z);
			z +=
				sl *
				(0.016 *
					Math.exp(-((x / 0.026) ** 2) - ((y - ey - 0.01) / 0.03) ** 2) *
					smooth(ez - 0.05, ez - 0.008, z) -
					0.03 * w * fr);
			y -= u0 * smooth(0, 0.06, u0) * 0.47 * sl * lerp(1, 0.84, smooth(ez - 0.06, ez - 0.19, z));
		}
		const a = min(1.1, abs(x) / 0.092);
		const t = smooth(ey + 0.012, ey + 0.135 * k, y);
		const b = Math.exp(-(((y - ey + 0.012) / (0.07 * k)) ** 2));
		const c = ez - 0.085;
		const u = slope * smooth(ey + 0.014, ey + 0.105 * k, y) * f;
		const ex = E.eye[0];
		const up = dm
			? dm *
				(0.036 * Math.exp(-(((abs(x) - ex * (1.12 + 0.3 * (o.side || 0))) / 0.026) ** 2)) -
					0.012 * Math.exp(-((x / 0.022) ** 2))) *
				k *
				smooth(ey + 0.02, ey + 0.062 * k, y) *
				smooth(ez - 0.125, ez - 0.055, z)
			: 0;
		const jw = jaw
			? 1 + 0.22 * jaw * smooth(ey + 0.004, E.chin + 0.014, y) * smooth(0.018, 0.058, abs(x)) * f
			: 1;
		return [
			x * (1 + br * b * f * lerp(0.35, 1, smooth(0.2, 0.8, a))) * jw,
			y - (low * t + 0.012 * h * a * a * t) * f + up * f,
			z > c
				? c + (z - c) * (1 - (sl ? u * smooth(0, 0.045, z - c) : u))
				: c + (z - c) * (1 + 0.24 * lg * f * smooth(0, 0.085, c - z)),
		];
	};
};
const tallEye = (E, o, B) => {
	const O = opening(E, B);
	const h = smooth(0.2, 1, hw(o));
	const k = lerp(1, 0.84, h) * (1 + 0.25 * (o.eyes || 0)) * (1 + 0.2 * (o.sleek || 0) * h);
	return {
		x: O.x + 0.0045 * (o.sleek || 0) * h + 0.0035 * h + 0.005 * (o.gap || 0) + 0.013 * (o.side || 0),
		y: O.y + 0.003 * h + 0.006 * (o.high || 0),
		hw: O.hw * k * (1 - 0.1 * (o.side || 0)),
		hh: O.hh * k * lerp(1, E.k > 1.1 ? 1.62 : 1.3, h) * (1 + 0.22 * (o.tall || 0)),
		round: clamp(0.62 * h + 0.75 * (o.round || 0)),
		tilt: 0.1 * h + 0.24 * (o.tilt || 0),
		droop: max(0, o.droop || 0),
		lash: lerp(1, 0.85, h),
	};
};

const throat = (b, E, J, w, sl = 0, hd = 0, sk = null) => {
	const n = J[H('C_Neck')];
	const k = E.k;
	const y1 = E.chin + 0.03 * k;
	const y0 = n[1] - 0.034 * k;
	const whole = sk && w > 0.45 ? 1 : 0;
	const [cx, cy, cz] = E.ball.c;
	const [rx, ry, rz] = E.ball.r;
	const yT = cy - 0.003 * k;
	const hT = Math.sqrt(max(0.05, 1 - ((yT - cy) / ry) ** 2));

	b.grid(
		(u, v) => {
			const a = u * Math.PI * 2;
			const t = 1 - v;
			const f = 0.5 + 0.5 * Math.cos(a);
			const S = Math.sin(a);
			const K = Math.cos(a);
			const q = smooth(0, 1, t);
			const r =
				lerp(lerp(0.056, 0.08, w), lerp(0.05, 0.056, w), q ** 0.75) * k * lerp(0.74, 1, smooth(0, 0.17, t));
			const base = [
				S * r * 1.02,
				lerp(y1 + 0.022 * (1 - f) * k, y0 + 0.016 * (1 - f) * k, t),
				n[2] + 0.008 + K * r * lerp(0.98, 0.94, f) + 0.01 * w * f * (1 - q) * k,
			];
			let p = base;
			if (whole) {
				const B = smooth(0.86, 0.42, f);
				const T = sk([cx + S * rx * hT * 0.988, yT, cz + K * rz * hT * 0.988]);
				const e = [S * 0.058 * k, y0 + 0.016 * (1 - f) * k, n[2] + 0.008 + K * 0.055 * k];
				const c = t ** 1.25;
				const g = c * c * (3 - 2 * c);
				p = base.map((o, i) => lerp(o, i === 1 ? lerp(T[1], e[1], t) : lerp(T[i], e[i], g), B));
			}
			if (hd) {
				const m = hd * Math.sin(Math.PI * clamp((t - 0.1) / 0.86)) ** 0.9;
				p = [p[0] + Math.sign(S) * 0.08 * m * k * abs(S) ** 0.7, p[1], p[2] - 0.01 * m * k];
			}
			return p;
		},
		48,
		18,
		{ raw: 1, soft: 1, col: R(FUR) },
	);
};
const MIX = {
	n: 'Mix and match',
	cols: ['Nose', 'Mouth inside', 'Second fur', 'Detail'],
	ears: 0,
	crease: 0,
	opts: {
		how: ['How animal', 0, 1, 0.8],
		broad: ['Head width', -1, 1, 0],
		flat: ['Low crown', -1, 1, 0],
		eyes: ['Eye size', -1, 1, 0],
		high: ['Eye position', -1, 1, 0],
		gap: ['Eye spacing', -1, 1, 0],
		round: ['Eye roundness', -1, 1, 0],
		tall: ['Eye height', -1, 1, 0],
		tilt: ['Eye tilt', -1, 1, 0],
		droop: ['Heavy lids', 0, 1, 0],
		side: ['Eyes to the side', 0, 1, 0],
		cheek: ['Cheek fur', 0, 1, 0.6],
		neck: ['Neck fur', 0, 1, 0.4],
		top: ['Fur on top', 0, 1, 1],
		throat: ['Thick neck', 0, 1, 0],
		domes: ['Domes over the eyes', 0, 1, 0],
		jaw: ['Jaw width', -1, 1, 0],
		long: ['Head length', -1, 1, 0],
		sleek: ['Flat, sloping skull', 0, 1, 0],
		hood: ['Neck hood', 0, 1, 0],
	},
	scalp: (J, E, o) => broadened(E, o),
	shape: (E, o) => {
		const h = smooth(0.2, 1, hw(o));
		const k = lerp(1, 0.84, h) * (1 + 0.25 * (o.eyes || 0));
		const s = (0.0183 * k * (1 - 0.1 * (o.side || 0))) / 0.0205;
		const t =
			((E.k > 1.1 ? 0.0106 : 0.0129) * k * lerp(1, E.k > 1.1 ? 1.62 : 1.3, h) * (1 + 0.22 * (o.tall || 0))) /
			0.0134;
		return {
			ear: [0, 0, -0.016 * h],
			wide: o.snout === 'kit' ? 1e-5 : 0.03,
			eye: hw(o) > 0.35 ? { s, h: t / s, tilt: -0.1 * h - 0.24 * (o.tilt || 0) } : { s: 0.01, h: 1, tilt: 0 },
		};
	},
	reshape(J, E, o, B) {
		const sk = broadened(E, o);
		const e = tallEye(E, o, B);
		const warp = eyeWarp(E, B, e);
		const [, ey, ez] = E.eye;
		const my = E.mouth[0];
		const k = E.k;
		const ny = lerp(ey, my, 0.52);
		const n = smooth(0, 0.3, hw(o));
		const kit = o.snout === 'kit';
		return p => {
			let [x, y, z] = p;
			const s = x < 0 ? -1 : 1;
			const a = abs(x);
			const front = smooth(ez - 0.046, ez - 0.004, z);
			const [xe, ye, w0] = warp(a, y);
			const we = w0 * smooth(ez - 0.05, ez - 0.018, z);
			let X = lerp(a, xe, we);
			let Y = lerp(y, ye, we);
			let Z = z - 0.0108 * n * Math.exp(-((a / 0.012) ** 2) - ((y - ny) / 0.014) ** 2) * front;
			if (kit) {
				const m = (1 - smooth(1, 1.8, hypot(a / 0.03, (y - my) / (0.021 * k)))) * (1 - we) * front;
				X = lerp(X, a * 0.4, m);
				Y = lerp(Y, my + (y - my) * 0.05, m);
				Z -= 0.014 * m;
				const ch = smooth(my + 0.004, my - 0.03 * k, y) * smooth(ez - 0.075, ez - 0.03, z);
				Y += ch * 0.005 * k;
				Z -= ch * 0.006;
			}
			/* under a muzzle the human chin gives way */ return sk([s * X, Y, Z]);
		};
	},
	pieces(J, E, o = {}) {
		const h = smooth(0.3, 0.75, hw(o));
		const c = (o.cheek ?? 0.6) * h;
		const n = (o.neck ?? 0.4) * h;
		const top = o.crown === 0 ? 0 : (o.top ?? 1) * h;
		const th = (o.throat || 0) * h;
		if (!c && !n && !top && !th) return [];
		const nk = J[H('C_Neck')];
		const L = 0.5 + c * 0.8;
		const on = (x, y) => {
			const t = smooth(nk[1] + 0.045, nk[1] - 0.004, y);
			const q = smooth(nk[1] - 0.01, nk[1] - 0.07, y);
			return [0, 1 - t, 1, t * (1 - q), 2, t * q];
		};
		const N = {
			rows: 3,
			n: 12,
			len: 0.038 + 0.026 * n,
			r1: 0.06,
			r0: 0.08 + 0.014 * n,
			low: 0.02 + 0.022 * n,
			fwd: 0.01,
			high: 0.01,
		};
		const sides = n
			? {
					later: () =>
						solid(
							'headform',
							'cloth',
							bones(),
							b => b.skin(on, () => ruff(b, E, J, { ...N, part: 'locks' })),
							{ space: 'head', cast: 0 },
						),
				}
			: null;
		return [
			solid(
				'headform',
				'cloth',
				bones(),
				b =>
					b.skin(on, () => {
						if (th) throat(b, E, J, th, (o.sleek || 0) * h, (o.hood || 0) * h, broadened(E, o));
						if (c)
							cheeks(b, E, null, [
								[-0.006, 0.07, 0.06 * L, 0.019, [0.56, 0.12, -0.82]],
								[0.02, 0.06, 0.07 * L, 0.0225, [0.7, -0.22, -0.68], 0.002],
								[0.047, 0.05, 0.068 * L, 0.0225, [0.6, -0.58, -0.54], 0.003],
								[0.072, 0.042, 0.052 * L, 0.0195, [0.32, -0.9, -0.26], 0.004],
							]);
						if (top > 0.05)
							crown(b, E, broadened(E, o), [
								[44, 3, 0.42, 0.082 * top, 0.024, 0.026 * top],
								[70, 4, 0.86, 0.092 * top, 0.029, 0.034 * top],
								[100, 4, 0.95, 0.096 * top, 0.032, 0.036 * top],
								[132, 5, 1.1, 0.092 * top, 0.031, 0.034 * top],
								[160, 4, 0.95, 0.08 * top, 0.03, 0.03 * top],
							]);
						if (n) ruff(b, E, J, { ...N, part: 'ring' });
					}),
				{ space: 'head', cast: 0 },
			),
			sides,
		].filter(Boolean);
	},
}; // the locks come last: only then is it known which collar is in their way
// Fresh, welded normals for a surface that has been moved a long way
export function smoothNormals(p) {
	const id = new Map();
	const w = new Int32Array(p.n);
	const N = [];
	for (let i = 0; i < p.n; i++) {
		const k =
			Math.round(p.pos[i * 3] * 2e4) +
			'_' +
			Math.round(p.pos[i * 3 + 1] * 2e4) +
			'_' +
			Math.round(p.pos[i * 3 + 2] * 2e4);
		let v = id.get(k);
		if (v === undefined) {
			v = N.length / 3;
			id.set(k, v);
			N.push(0, 0, 0);
		}
		w[i] = v;
	}
	const P = p.pos;
	for (let i = 0; i < p.idx.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map(e => p.idx[i + e] * 3);
		const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
		const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
		const n = crs(u, v);
		for (const q of [a, b, c]) for (let e = 0; e < 3; e++) N[w[q / 3] * 3 + e] += n[e];
	}
	p.nor = p.nor.slice();
	for (let i = 0; i < p.n; i++) {
		const q = w[i] * 3;
		const l = hypot(N[q], N[q + 1], N[q + 2]);
		if (l > 1e-12) for (let e = 0; e < 3; e++) p.nor[i * 3 + e] = N[q + e] / l;
	}
}
// With a muzzle or beak from the kit in place of the soft mouth
CRITTER.critterkit = { ...CRITTER.critter, mouth: 'none', noMouth: 1, hidden: 1 };
CRITTER.mix = MIX;
CRITTER.mixkit = { ...MIX, mouth: 'none', noMouth: 1, hidden: 1 };

export const surfaceOf = (B, o = {}) => {
	const F = frame(B);
	const S = form({ eye: [F.ex, F.ey, F.ez] }, o);
	const c = [0, S.y0, S.zc];
	return { c, R: d => hypot(...add(ray(S, d), c, -1)) };
};
