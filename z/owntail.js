// A tail people measure out themselves
import { CREATURE, COATS, tailSet, livelyTails, blade, one, tailbone, tailOut, curve } from './creature.js';
import { clamp, lerp, smooth } from './avatar.js';
const { sin, cos, abs, PI, max, min, round, sqrt } = Math;
const ROWS = { top: [0], sides: [90, -90], all: [0, 90, -90], below: [180] };
export const PATH = [
	[0.09, -8, 3],
	[0.14, -24, 8],
	[0.15, -30, 18],
	[0.15, -20, 32],
	[0.14, 0, 44],
	[0.12, 22, 52],
	[0.09, 38, 58],
];
export const BEND = 75;

export const share = i => (i < 3 ? [i ? 1 : 0.5, 0, 0] : i < 5 ? [0, 1, 0] : [0, 0, 1]);
export const pathOf = o =>
	PATH.map(([l, up, side], i) => {
		const k = share(i);
		const a = [0, 1, 2].reduce((n, j) => n + one(o, 'u' + (j + 1)) * k[j], 0);
		const b = [0, 1, 2].reduce((n, j) => n + one(o, 's' + (j + 1)) * k[j], 0);
		return [l, up + a * BEND, side + b * BEND];
	});
const upto = (v, lo, mid, hi) => (v < 0 ? lerp(mid, lo, -v) : lerp(mid, hi, v));
export function ownTail(J, o = {}) {
	const a = upto(one(o, 'root'), 0.02, 0.058, 0.15);
	const m = upto(one(o, 'mid'), 0.012, 0.044, 0.11);
	const e = upto(one(o, 'end'), 0.003, 0.018, 0.06);
	const kind = o.tipk || 'round';
	const lobes = /^lobes/.test(kind);
	const TS = 1 + one(o, 'tips') * 0.6;

	const body = v =>
		(v < 0.5 ? lerp(a, m, smooth(0, 1, v * 2)) : v < 0.8 ? lerp(m, e, smooth(0, 1, (v - 0.5) / 0.3)) : e) *
		lerp(min(1, 0.072 / a), 1, smooth(0.02, 0.15 + max(0, a - 0.058) * 1.5, v));
	const R = v => {
		const t = clamp((v - 0.8) / 0.2);
		if (kind === 'club') {
			const r = max(e, 0.03) * 1.9 * TS;
			const q = clamp((v - 0.78) / 0.22);
			return v < 0.78
				? body(v)
				: max(body(v) * (1 - smooth(0, 0.5, q)) * 0.9, r * sqrt(max(0.0004, 1 - (q * 2 - 1) ** 2)));
		}
		return (
			body(v) *
			(kind === 'point' || kind === 'tuft'
				? max(0.02, 1 - t ** 1.25)
				: lobes
					? lerp(1, 0.42, t) * (v > 0.985 ? sqrt(max(0.0004, 1 - ((v - 0.985) / 0.015) ** 2)) : 1)
					: sqrt(max(0.0004, 1 - t * t)))
		);
	};
	const fl = clamp(one(o, 'flat'), -1, 1);
	const under = clamp(o.under ?? 0.4) * 0.34;
	const n = clamp(round(o.fins ?? 0), 0, 12);
	const rows = ROWS[o.finat] || ROWS.top;
	const H = 0.04 + 0.12 * clamp(o.finh ?? 0.4);
	const WD = 0.016 + 0.05 * clamp(o.finw ?? 0.4);
	const lean = clamp(o.lean ?? 0.5);
	const f = (u, v) => {
		const k = fl * smooth(0.12, 0.75, v) * (kind === 'club' ? 1 - smooth(0.7, 0.82, v) : 1);
		const c = cos(u * PI * 2);
		const s = sin(u * PI * 2);
		return (
			1 /
			Math.hypot(
				c / (1 + max(0, k) * 0.55 - max(0, -k) * 0.52),
				s / (1 - max(0, k) * 0.48 + max(0, -k) * 0.55),
			)
		);
	};
	return tailSet(J, o, {
		seg: pathOf(o),
		stiff: 0.6,
		draw: (b, T) => {
			const thick = smooth(0.045, 0.085, a);
			const soft = v => lerp(0.8, 1, smooth(0, 0.22, v));
			const Rf = T.core(
				b,
				v => R(v) * lerp(1, soft(v) / T.neck(v), thick),
				(u, v) => (abs(u - 0.5) < under ? 1 : 0),
				{ nu: 40, nv: 96, f },
			);
			const edge = (s, an) => Rf(clamp(s)) * T.f * f((an / (2 * PI) + 1) % 1, clamp(s));
			const across = (s, an) => {
				const ax = T.ax(clamp(s));
				return ['x', 'y', 'z'].map(k => ax[1][k] * cos(an) - ax[2][k] * sin(an));
			};

			const fin = (s, an, L, W, back, shape = 0.22) => {
				const r = edge(s, an);
				const d = (L * back) / T.len;
				T.span(s - 0.08, min(1.3, s + d + 0.1), () =>
					blade(
						b,
						[
							T.at(s, an, r * 0.7),
							T.at(s + d * 0.28, an, r + L * 0.42),
							T.at(s + d * 0.68, an, r + L * 0.82),
							T.at(s + d, an, r + L),
						],
						across(s, an),
						{
							w: v => W * sin(PI * clamp(shape + v * (1 - shape))) ** 0.7,
							cup: 0.06,
							th: 0.008,
							tip: 1.3,
							nv: 26,
							r: (x, v) => (abs(x - 0.5) < 0.05 ? 0 : 2),
							t0: 0.5,
							t1: 0.5,
						},
					),
				);
			};
			for (const deg of n ? rows : [])
				for (let i = 0; i < n; i++) {
					const x = n > 1 ? i / (n - 1) : 0.5;
					const big = sin(PI * lerp(0.22, 0.86, x));
					fin(
						lerp(0.17, lobes || kind === 'club' ? 0.76 : 0.9, n > 1 ? x : 0.4),
						(deg * PI) / 180,
						H * big * T.k,
						WD * T.k * big,
						lerp(0.2, 1.25, lean),
					);
				}
			const bigs = { top: [0], sides: [90, -90], below: [180] }[o.big] || [];
			for (const deg of bigs)
				fin(
					lerp(0.16, 0.84, clamp(o.bigat ?? 0.4)),
					(deg * PI) / 180,
					lerp(0.05, 0.24, clamp(o.bigh ?? 0.4)) * T.k,
					lerp(0.025, 0.1, clamp(o.bigw ?? 0.4)) * T.k,
					lerp(0.15, 1.2, lean),
					0.34,
				);
			if (lobes) {
				const un = one(o, 'tipu');
				const L = 0.15 * TS * T.k;
				for (const [an, k] of kind === 'lobesup'
					? [
							[0, 1 + un * 0.55],
							[PI, 1 - un * 0.55],
						]
					: [
							[PI / 2, 1],
							[-PI / 2, 1],
						])
					fin(0.945, an, L * k, L * 0.34 * sqrt(k), 0.85, 0.3);
			}
			if (kind === 'tuft') {
				const w = max(0.012, e * 1.1) * TS;
				for (const [s, c, L, li, ph] of [
					[0.8, 7, 0.17, 0.02, 0],
					[0.87, 6, 0.19, 0.012, 0.5],
					[0.93, 5, 0.18, 0.004, 0.2],
				])
					T.ring(b, () => max(0.006, e * 0.8), s, c, L * TS, w, li, 1, ph);
			}
		},
	});
}
const LIKE = { drag: 'dragon', float: 'fox', curl: 'cat', swish: 'horse' };
const WAYS = Object.fromEntries(
	Object.entries(LIKE).map(([k, id]) => {
		const t = { [id]: ownTail };
		livelyTails(t);
		return [k, t[id]];
	}),
);
CREATURE.tails.own = (J, o = {}) => (WAYS[o.way] || WAYS.drag)(J, o);
COATS.tails.own = 'horn';
// three dots on the curve
export function walk(J, o, out = Math.max(0, tailOut(J) - 0.05)) {
	const l = (1 + one(o, 'size') * 0.4) * (1 + one(o, 'len') * 0.45);
	const cu = one(o, 'curl') - one(o, 'droop');
	let p = tailbone(J).slice();
	const P = [p];
	pathOf(o).forEach(([L0, up, side], i) => {
		const q = clamp(((up + cu * 17 * i) * PI) / 180, -1.45, 2.7);
		const y = (side * PI) / 180;
		const L = i ? L0 * l : L0 + out;
		p = [p[0] + sin(y) * cos(q) * L, p[1] + sin(q) * L, p[2] - cos(y) * cos(q) * L];
		P.push(p);
	});
	return P;
}
export const DOTS = [3, 5, 7]; // the corners that carry a dot: after the root, in the middle, at the tip
// The bends that bring dot k (0, 1, 2) to a place
export function bendTo(J, o, k, to) {
	const out = Math.max(0, tailOut(J) - 0.05);
	const key = j => ['u' + (j + 1), 's' + (j + 1)];
	const start = [0, 1, 2].map(j => key(j).map(n => one(o, n)));
	const put = B => {
		const r = { ...o };
		B.forEach((b, j) =>
			key(j).forEach((n, e) => {
				r[n] = b[e];
			}),
		);
		return r;
	};
	const far = B => {
		const p = walk(J, put(B), out)[DOTS[k]];
		return (p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2 + (p[2] - to[2]) ** 2;
	};
	let B = start.map(b => [...b]);
	for (let first = k; first >= 0; first--) {
		const cost = C =>
			far(C) +
			(first < k
				? C.reduce((a, b, j) => a + (j < k ? (b[0] - start[j][0]) ** 2 + (b[1] - start[j][1]) ** 2 : 0), 0) *
					2e-5
				: 0);
		let best = cost(B);
		for (let step = 0.4; step > 0.003; step *= 0.62)
			for (let turn = 0; turn < 8; turn++) {
				let better = false;
				for (let j = k; j >= first; j--)
					for (const [x, y] of [
						[1, 0],
						[-1, 0],
						[0, 1],
						[0, -1],
						[0.7, 0.7],
						[-0.7, 0.7],
						[0.7, -0.7],
						[-0.7, -0.7],
					]) {
						const C = B.map(b => [...b]);
						C[j] = [clamp(B[j][0] + x * step, -1, 1), clamp(B[j][1] + y * step, -1, 1)];
						const m = cost(C);
						if (m < best - 1e-10) {
							best = m;
							B = C;
							better = true;
						}
					}
				if (!better) break;
			}
		if (far(B) < 0.006 ** 2) break;
	}
	return put(B.map(b => b.map(v => Math.round(v * 1000) / 1000)));
}
// a place on the tail, told by the tail itself: how far along it lies and on which side
const FR = new Map();
const M = 160;
function frames(J, o) {
	const out = Math.max(0, tailOut(J) - 0.05);
	const W = walk(J, o, out);
	const id = W.map(p => p.map(v => v.toFixed(4)).join()).join(';');
	let F = FR.get(id);
	if (F) return F;
	const c = curve(W);
	let n = [0, 1, 0];
	F = Array.from({ length: M + 1 }, (_, i) => {
		const p = c.getPointAt(i / M);
		const t = c.getTangentAt(i / M).normalize();
		const T = [t.x, t.y, t.z];
		const d = n[0] * T[0] + n[1] * T[1] + n[2] * T[2];
		const u = n.map((v, e) => v - T[e] * d);
		const l = Math.hypot(...u) || 1;
		n = u.map(v => v / l);
		return {
			p: [p.x, p.y, p.z],
			t: T,
			u: n,
			s: [n[1] * T[2] - n[2] * T[1], n[2] * T[0] - n[0] * T[2], n[0] * T[1] - n[1] * T[0]],
		};
	});
	F.len = c.getLength();
	if (FR.size > 12) FR.delete(FR.keys().next().value);
	FR.set(id, F);
	return F;
}
export const PLAIN = {}; // the tail nobody has bent: places are saved on this one
// from, to: the options of the tail before and after; p: a place at rest, n: which way it faces
export function carryAlong(J, from, to, p, n = [0, 1, 0]) {
	const A = frames(J, from);
	const B = frames(J, to);
	const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	let best = 9;
	let k = 0;
	for (let i = 0; i <= M; i++) {
		const d = Math.hypot(p[0] - A[i].p[0], p[1] - A[i].p[1], p[2] - A[i].p[2]);
		if (d < best) {
			best = d;
			k = i;
		}
	}
	const a = A[k];
	const b = B[k];
	const d = p.map((v, e) => v - a.p[e]);
	const x = dot(d, a.s);
	const y = dot(d, a.u);
	const z = dot(d, a.t) * (k > 0 && k < M ? B.len / A.len : 1);
	const m = [dot(n, a.s), dot(n, a.u), dot(n, a.t)];
	return [
		[0, 1, 2].map(e => b.p[e] + b.s[e] * x + b.u[e] * y + b.t[e] * z),
		[0, 1, 2].map(e => b.s[e] * m[0] + b.u[e] * m[1] + b.t[e] * m[2]),
	];
}
