// The raised hood
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { frame } from './face.js';
import { Cloth, measure } from './wear.js';
import { headTop, openings, wearOver } from './fit.js';
import { furRoll } from './furtrim.js';
const { sin, cos, abs, min, max, hypot, sqrt, atan2, asin, floor, round, PI } = Math;
const TAU = PI * 2;
const wrapA = a => atan2(sin(a), cos(a));
const S1 = (o, k) => clamp(+o[k] || 0, -1, 1);
const VN = 0.27;
const VT = 0.8; // rows: up to VN the neck, up to VT the sides of the face, above it the closed cap
const edgeAt = v =>
	v < VN
		? lerp(0.16, 0.98, smooth(0, VN, v))
		: v < 0.5
			? lerp(0.98, 1.1, smooth(VN, 0.5, v))
			: v < VT
				? 1.1 * sqrt(max(0, 1 - ((v - 0.5) / (VT - 0.5)) ** 2))
				: 0;
const frontEl = v =>
	v < VT ? lerp(-0.66, 0.74, (v - VN) / (VT - VN)) : lerp(0.74, PI / 2, (v - VT) / (1 - VT));
const backEl = v =>
	v < VT ? lerp(-0.72, 0.8, (v - VN) / (VT - VN)) : lerp(0.8, PI / 2, (v - VT) / (1 - VT));

function collarOf(g, m) {
	const N = 48;
	const y0 = m.sh[1] - 0.01;
	const cz = m.trunk.c(m.nk[1])[1];
	const top = new Float32Array(N).fill(-9);
	const out = new Float32Array(N);
	const P = g.pos;
	const bin = i => (round((atan2(P[i * 3], P[i * 3 + 2] - cz) / TAU) * N) + N) % N;
	const ok = i => P[i * 3 + 1] > y0 && hypot(P[i * 3], P[i * 3 + 2] - cz) < 0.125;
	const live = new Set(g.idx);
	for (const i of live)
		if (ok(i)) {
			const k = bin(i);
			top[k] = max(top[k], P[i * 3 + 1]);
		}
	let gap = 0;
	for (let k = 0; k < N / 4 && top[k] < 0; k++) gap = ((k + 0.5) / N) * TAU;
	for (let q = 0; q < N; q++)
		for (let k = 0; k < N; k++)
			if (top[k] < 0) {
				const a = top[(k + 1) % N];
				const b = top[(k + N - 1) % N];
				if (max(a, b) > 0) top[k] = max(a, b);
			}
	for (const i of live)
		if (ok(i)) {
			const k = bin(i);
			if (P[i * 3 + 1] > top[k] - 0.056) out[k] = max(out[k], hypot(P[i * 3], P[i * 3 + 2] - cz));
		}
	const calm = A => {
		for (let n = 0; n < 5; n++) {
			const C = A.slice();
			for (let k = 0; k < N; k++) A[k] = (C[k] * 2 + C[(k + 1) % N] + C[(k + N - 1) % N]) / 4;
		}
		return A;
	};
	for (let k = 0; k < N; k++) if (!out[k]) out[k] = out[(k + 1) % N] || out[(k + N - 1) % N] || 0.075;
	calm(top);
	calm(out);
	const at = (A, a) => {
		const q = ((((a / TAU) % 1) + 1) % 1) * N;
		const i = floor(q);
		return lerp(A[i % N], A[(i + 1) % N], q - i);
	};
	return {
		gap,
		cz,
		ring: (a, k) => {
			const y = at(top, a) - 0.05 + k;
			const r = at(out, a) + 0.0042;
			return [sin(a) * r, y, cz + cos(a) * r];
		},
	};
}

const capOn = list => list.some(p => p.part?.key === 'hat' && /^(hat)?cap_/.test(p.name) && p.idx.length);
// The outside of the hood as a distance from the middle of the head, direction by direction
function shapeOf(list, F, o) {
	const skull = headTop(list, F, 1);
	const worn = headTop(list, F);
	const hair = list.some(p => p.kind === 'hair' && p.n > 30 && p.idx.length);
	const C = list.surface?.c || skull.c;
	const bare = list.surface ? d => list.surface.R(d) : skull.R;
	const room =
		(capOn(list) ? 0.0165 : 0.0105) + 0.012 * max(0, S1(o, 'size')) + 0.003 * min(0, S1(o, 'size'));
	const NA = 60;
	const NE = 31;
	const dir = (a, e) => [sin(a) * cos(e), sin(e), cos(a) * cos(e)];
	let T = new Float32Array(NA * NE);
	for (let j = 0; j < NE; j++)
		for (let i = 0; i < NA; i++) {
			const d = dir((i / NA) * TAU, (j / (NE - 1) - 0.5) * PI);
			const r = bare(d);
			T[j * NA + i] = r + (hair ? clamp(worn.R(d) - r, 0.004, 0.015) : 0.002);
		}
	for (let n = 0; n < 5; n++) {
		const Q = T.slice();
		for (let j = 0; j < NE; j++)
			for (let i = 0; i < NA; i++) {
				const g = (a, b) => Q[clamp(b, 0, NE - 1) * NA + ((a + NA) % NA)];
				T[j * NA + i] = max(
					Q[j * NA + i] * 0.999,
					(g(i, j) * 2 + g(i + 1, j) + g(i - 1, j) + g(i, j + 1) + g(i, j - 1)) / 6,
				);
			}
	}
	// stretched cloth: it spans hollows and spreads a bump, such as an ear, over what is around it
	{
		const Q = T.slice();
		const D = Array.from({ length: NA * NE }, (_, k) =>
			dir(((k % NA) / NA) * TAU, (floor(k / NA) / (NE - 1) - 0.5) * PI),
		);
		for (let j = 0; j < NE; j++)
			for (let i = 0; i < NA; i++) {
				const k = j * NA + i;
				const d = D[k];
				let best = Q[k];
				for (let q = max(0, j - 7); q <= min(NE - 1, j + 7); q++)
					for (let p = 0; p < NA; p++) {
						const f = q * NA + p;
						const c = d[0] * D[f][0] + d[1] * D[f][1] + d[2] * D[f][2];
						if (c > 0.72) best = max(best, Q[f] * (0.45 + 0.55 * c));
					}
				T[k] = best;
			}
	}
	const R = d => {
		const a = ((atan2(d[0], d[2]) / TAU) * NA + NA) % NA;
		const e = clamp((asin(clamp(d[1], -1, 1)) / PI + 0.5) * (NE - 1), 0, NE - 1.001);
		const i = floor(a);
		const j = floor(e);
		const g = (p, q) => T[q * NA + (p % NA)];
		return lerp(lerp(g(i, j), g(i + 1, j), a - i), lerp(g(i, j + 1), g(i + 1, j + 1), a - i), e - j);
	};
	const tip = dir(PI, 0.46);
	const big = 1 + S1(o, 'point') * 0.9;
	const off = d => Math.acos(clamp(d[0] * tip[0] + d[1] * tip[1] + d[2] * tip[2], -1, 1));
	return {
		C,
		dir,
		sag: d => big * 0.016 * Math.exp(-((off(d) / 0.34) ** 2)),
		R: d => {
			const q = off(d);
			return R(d) + room + big * (0.008 * Math.exp(-((q / 0.5) ** 2)) + 0.02 * Math.exp(-((q / 0.22) ** 2)));
		},
	};
}

function build(g, o) {
	const list = ctx.list;
	const m = measure(ctx.bodies.get(o.J));
	const F = frame(m.B);
	const K = collarOf(g, m);
	const Z = shapeOf(list, F, o);
	const { C, dir } = Z;
	const c = new Cloth(m);
	const e0 = max(0.16, K.gap);
	const edge = v => (v < VN ? max(edgeAt(v), lerp(e0, 0.98, smooth(0, VN, v))) : edgeAt(v));
	const head = (a, v) => {
		const w = smooth(-0.55, 0.85, cos(a));
		const el = lerp(backEl(v), frontEl(v), w);
		const d = dir(a, el);
		const r = Z.R(d);
		let h = r * cos(el);
		if (el < 0.12) {
			const hang = Z.R(dir(a, 0.12)) * cos(0.12) * (1 - 0.3 * smooth(0.12, -0.8, el) ** 1.25);
			h = lerp(max(h, hang), h, smooth(0.15, 0.75, cos(a)));
		}
		return [C[0] + sin(a) * h, C[1] + sin(el) * r - Z.sag(d), C[2] + cos(a) * h];
	};
	const P = (u, v) => {
		const e = edge(v);
		const a = lerp(e, TAU - e, u);
		if (v >= VN) return head(a, v);
		const t = v / VN;
		const eN = e0;
		const eJ = edge(VN);
		const N = K.ring(lerp(eN, TAU - eN, u), 0);
		const Q = head(lerp(eJ, TAU - eJ, u), VN);
		const s = smooth(0, 1, t) * 0.55 + t * 0.45;
		const back = 0.5 - 0.5 * cos(a);
		const side = abs(wrapA(a - PI));
		const f =
			(0.0062 * sin(t * PI * 2.6 - 0.5 + 1.3 * cos(side * 1.4)) + 0.0022 * sin(a * 5 + t * 3)) *
			sin(min(1, t * 1.15) * PI) ** 0.7 *
			smooth(0.1, 0.55, back);
		const sb = lerp(s, t ** 0.8, back * 0.7);
		const x = [lerp(N[0], Q[0], sb), lerp(N[1], Q[1], t), lerp(N[2], Q[2], sb)];
		const l = hypot(x[0], x[2] - C[2]) || 1;
		return [x[0] + (x[0] / l) * f, x[1], x[2] + ((x[2] - C[2]) / l) * f];
	};
	const yOf = a => [K.ring(a, 0)[1], head(a, VN)[1]];
	const up = p => {
		const [y0, y1] = yOf(atan2(p[0], p[2] - C[2]));
		return smooth(y0 + 0.004, max(y1, y0 + 0.05), p[1]);
	};
	const w = p => {
		const h = up(p);
		if (h > 0.999) return [[H('C_Head'), 1]];
		const W = new Map([[H('C_Head'), h]]);
		for (const [n, k] of m.near(...p)) W.set(n, (W.get(n) || 0) + k * (1 - h));
		const l = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4);
		const s = l.reduce((a, b) => a + b[1], 0);
		return l.map(([n, k]) => [n, k / s]);
	};
	c.sheet({
		nu: 56,
		nv: 44,
		wrap: 0,
		inn: 'all',
		th: 0.0042,
		top: false,
		sg: 0,
		r: 0,
		ri: 2,
		c: () => C,
		w,
		P,
	});
	// the seam from the forehead over the crown down to the collar
	{
		const mid = t =>
			t < 0.28
				? head(0, lerp(VT + 0.012, 0.9995, t / 0.28))
				: t < 0.5
					? head(PI, lerp(0.9995, VT, (t - 0.28) / 0.22))
					: P(0.5, lerp(VT, 0.004, (t - 0.5) / 0.5));
		c.sheet({
			nu: 4,
			nv: 76,
			wrap: 0,
			inn: 0,
			bot: false,
			top: false,
			sg: 0,
			r: 0,
			c: () => C,
			w,
			P: (u, v) => {
				const p = mid(v);
				const q = mid(min(1, v + 0.008));
				const b = mid(max(0, v - 0.008));
				const t = [0, q[1] - b[1], q[2] - b[2]];
				const l = hypot(...t) || 1;
				const N = [0, -t[2] / l, t[1] / l];
				const g = N[1] * (p[1] - C[1]) + N[2] * (p[2] - C[2]) < 0 ? -1 : 1;
				const x = u * 2 - 1;
				const h = 0.003 * sqrt(max(0, 1 - x ** 4)) - 0.0006;
				return [p[0] + x * 0.0062, p[1] + N[1] * g * h, p[2] + N[2] * g * h];
			},
		});
	}
	// the hem round the face
	const path = s => (s < 0.5 ? P(0, s * 2 * VT) : P(1, (1 - s) * 2 * VT));
	const hem = (s, q) => {
		const p = path(s);
		const a = path(max(0, s - 0.01));
		const b = path(min(1, s + 0.01));
		const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const l = hypot(...t) || 1;
		const T = t.map(v => v / l);
		const n0 = [p[0] - C[0], p[1] - C[1], p[2] - C[2]];
		const k = n0[0] * T[0] + n0[1] * T[1] + n0[2] * T[2];
		const n1 = n0.map((v, i) => v - T[i] * k);
		const ln = hypot(...n1) || 1;
		const N = n1.map(v => v / ln);
		const S = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]];
		const x = sin(q) * 0.0044 - 0.0018;
		const y = cos(q) * 0.0078;
		return p.map((v, i) => v + N[i] * x + S[i] * y);
	};
	c.sheet({
		nu: 10,
		nv: 84,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		r: 1,
		c: v => path(v),
		w,
		P: (u, v) => hem(v, TAU * u),
	});
	if (o.fur) {
		let len = 0;
		for (let i = 1; i <= 80; i++) {
			const a = path((i - 1) / 80);
			const b = path(i / 80);
			len += hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
		}
		furRoll(c, {
			closed: false,
			len,
			r: 0.012,
			tuft: 0.036,
			col: 1,
			path: u => {
				const e = path(u);
				const n = [e[0] - C[0], e[1] - C[1], (e[2] - C[2]) * 0.35];
				const l = hypot(...n) || 1;
				return { p: e, n: n.map(v => v / l), d: [0, 0.3, 1], w: w(e).map(([j, k]) => [j, max(k, 0.001)]) };
			},
		});
	}
	if (o.ears)
		for (const s of [1, -1]) {
			const E = {
				cat: [0.074, 0.036, 0.85, 0.95],
				bear: [0.05, 0.032, 1.0, 0.92],
				bunny: [0.165, 0.026, 0.62, 1.12],
			}[o.ears] || [0.074, 0.036, 0.85, 0.95];
			const d = dir(s * 1.42, E[3]);
			const r = Z.R(d) - 0.01;
			const b0 = d.map((v, i) => C[i] + v * r);
			const n = [d[0] * E[2], 1, d[2] - 0.1];
			const l = hypot(...n);
			const U = n.map(v => v / l);
			const X = [U[1], -U[0], 0];
			const lx = hypot(...X);
			const A = X.map(v => v / lx);
			const D = [A[1] * U[2] - A[2] * U[1], A[2] * U[0] - A[0] * U[2], A[0] * U[1] - A[1] * U[0]].map(v => v);
			const fz = D[2] < 0 ? -1 : 1;
			const wide = v =>
				o.ears === 'cat'
					? 1 - v ** 1.25
					: o.ears === 'bear'
						? sqrt(max(0, 1 - (max(0, v - 0.35) / 0.65) ** 2))
						: (0.7 + 0.42 * sin(v * PI * 0.9)) * sqrt(max(0, 1 - (max(0, v - 0.7) / 0.3) ** 2));
			c.sheet({
				nu: 24,
				nv: 14,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				c: v => b0.map((x, i) => x + U[i] * E[0] * v),
				w: () => [[H('C_Head'), 1]],
				r: (u, v) => {
					const q = TAU * u;
					return cos(q) > 0.3 && v > 0.12 && v < 0.86 ? 2 : 0;
				},
				P: (u, v) => {
					const q = TAU * u;
					const k = max(0.02, wide(v));
					const x = sin(q) * E[1] * k;
					const z = cos(q) * (0.011 * k + 0.002) - (cos(q) > 0 ? 0.008 * k * cos(q) * (1 - sin(q) ** 2) : 0);
					return b0.map((p, i) => p + U[i] * E[0] * v + A[i] * x + D[i] * z * fz);
				},
			});
		}
	const hood = c.prim(g.key, { layer: g.layer, space: 'head', name: 'hood_CLOTH', mix: up });
	hood.key = g.key;
	tuckHair(list, { C, Z, edge, K, head, yOf });
	wearOver(list, F, { c: C, R: capOn(list) ? d => Z.R(d) - 0.0165 : Z.R });
	return [hood, ...openings(list, F, [hood], g.key)];
}

function tuckHair(list, { C, Z, edge, yOf }) {
	const n = 40;
	const E = Array.from({ length: n + 1 }, (_, i) => {
		const v = lerp(VN, VT, i / n);
		return [frontEl(v), edge(v)];
	});
	const open = el => {
		if (el <= E[0][0]) return E[0][1];
		if (el >= E[n][0]) return 0;
		const t = ((el - E[0][0]) / (E[n][0] - E[0][0])) * n;
		const i = min(n - 1, floor(t));
		return lerp(E[i][1], E[i + 1][1], t - i);
	};
	const cap = capOn(list);
	const loose = [];
	const seed = [];
	const G = 0.015;
	const vox = (X, i) => floor(X[i * 3] / G) + ',' + floor(X[i * 3 + 1] / G) + ',' + floor(X[i * 3 + 2] / G);
	for (const p of list) {
		if (/^bit_(sideears|gills)$/.test(p.part?.key || '')) continue;
		const hair = p.kind === 'hair';
		const fur = p.key === 'headfur' || /^bit_/.test(p.part?.key || '');
		const under = cap && p.part?.key === 'hat' && /cap_/.test(p.name);
		if ((!hair && !fur && !under) || !p.idx.length) continue;
		const X = p.pos;
		const deep = new Float32Array(p.n);
		let any = 0;
		for (let i = 0; i < p.n; i++) {
			const d = [X[i * 3] - C[0], X[i * 3 + 1] - C[1], X[i * 3 + 2] - C[2]];
			const l = hypot(...d) || 1;
			const a = abs(atan2(d[0], d[2]));
			const el = asin(clamp(d[1] / l, -1, 1));
			const low = X[i * 3 + 1] < yOf(atan2(d[0], d[2]))[1];
			const side = low ? 1.02 : open(el);
			const q = a - side;
			deep[i] = q;
			if (hair && !low && q < 0.05) seed.push(vox(X, i));
			if (under) continue;
			if (q > -0.3 && !low) {
				const r = Z.R(d.map(v => v / l)) - (cap ? 0.019 : 0.0065);
				const k = lerp(r + 0.012, r, smooth(-0.3, 0.02, q));
				if (l > k) {
					any = 1;
					for (let c = 0; c < 3; c++) X[i * 3 + c] = C[c] + (d[c] / l) * k;
				}
			} else if (low && q > -0.1) {
				const [y0, y1] = yOf(atan2(d[0], d[2]));
				const t = clamp((X[i * 3 + 1] - y0) / max(0.01, y1 - y0));
				const h = hypot(d[0], d[2]) || 1;
				const most = lerp(0.058, 0.088, t);
				if (h > most && X[i * 3 + 1] > y0) {
					const k = lerp(h, most, smooth(-0.1, 0.05, q));
					X[i * 3] = C[0] + (d[0] / h) * k;
					X[i * 3 + 2] = C[2] + (d[2] / h) * k;
				}
			}
		}
		if (!hair && p.key === 'headfur' && !p.part?.key?.startsWith('bit_') && list.surface) continue;
		const keep = [];
		for (let t = 0; t < p.idx.length; t += 3)
			if (min(deep[p.idx[t]], deep[p.idx[t + 1]], deep[p.idx[t + 2]]) < 0.1)
				keep.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
		if (hair || under || p.part?.key?.startsWith('bit_')) p.idx = keep;
		if (hair) loose.push(p);
	}
	// a lock that no longer hangs together with the hair at the face would float: it is inside the hood
	const full = new Set();
	for (const p of loose) for (const i of p.idx) full.add(vox(p.pos, i));
	const seen = new Set(seed.filter(k => full.has(k)));
	const todo = [...seen];
	while (todo.length) {
		const [a, b, c] = todo.pop().split(',').map(Number);
		for (let i = -2; i <= 2; i++)
			for (let j = -2; j <= 2; j++)
				for (let k = -2; k <= 2; k++) {
					const q = a + i + ',' + (b + j) + ',' + (c + k);
					if (full.has(q) && !seen.has(q)) {
						seen.add(q);
						todo.push(q);
					}
				}
	}
	for (const p of loose) {
		const I = p.idx;
		const keep = [];
		for (let t = 0; t < I.length; t += 3)
			if (seen.has(vox(p.pos, I[t])) || seen.has(vox(p.pos, I[t + 1])) || seen.has(vox(p.pos, I[t + 2])))
				keep.push(I[t], I[t + 1], I[t + 2]);
		if (keep.length < I.length) p.idx = keep;
	}
}

export const raiseHood = (J, garment, o = {}) => ({ later: () => build(garment, { ...o, J }) });
