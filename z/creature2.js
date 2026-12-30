// More animal parts, in the same form as creature.js: CREATURE2 = { ears, tails, extras }, each name: (J, o) => piece or [pieces]
import { prof, TAU, PI } from '../js/geo.js';
import { H, V3, clamp, lerp, smooth } from './avatar.js';
import {
	livelyTails,
	tailbone,
	tailOut,
	piece,
	over as reach,
	pair,
	one,
	curve,
	blade,
	lock,
	nrm,
	crs,
	chainAt,
	earSet,
	droopy,
	tailSet,
	tipFrom,
	EDGE,
} from './creature.js';
const { sin, cos, abs, min, max, hypot, floor, round } = Math;
const v3 = a => new V3(a[0], a[1], a[2]);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const a3 = v => [v.x, v.y, v.z];
const C = (r, t = 1) => [r / 8 + 0.001, clamp(t), 0];
const over = (at, dir, r, far) => reach(at, dir, /./, r, far);

const FEATHER = prof([
	[0, 0.4],
	[0.18, 0.74],
	[0.5, 1],
	[0.8, 0.94],
	[0.93, 0.62],
	[0.985, 0.24],
	[1, 0.02],
]);
function feather(b, a, dir, len, w, hint, o = {}) {
	const d = nrm(dir);
	const n = nrm(hint);
	const P = t => {
		const p = add(add(a, d, len * t), n, len * (o.bow ?? 0.05) * sin(t * PI));
		return [p[0], p[1] - len * (o.sag ?? 0.1) * t * t, p[2]];
	};
	blade(b, [P(0), P(0.3), P(0.62), P(1)], n, {
		w: v => max(0.0006, FEATHER(v) * w),
		cup: o.cup ?? -0.3,
		th: w * 0.36,
		nu: o.nu || 8,
		nv: o.nv || 15,
		tip: 1.7,
		r: o.r || 0,
		t0: o.t0 || 0,
		t1: o.t1 ?? 1,
	});
}
export { blade, feather, lock, chainAt }; // also used by headwear2.js

// on the head The path of one ear: d.pts scaled by size and length, then leaned by droop
const pathOf = (o, d) => k => {
	const l = k * (1 + one(o, 'len') * 0.5);
	const up = nrm(d.pts[0]);
	const out = max(0, 1 - l) * 0.04;
	return droopy(
		d.pts.map(p => add(add(d.pts[0], up, out), add(p, d.pts[0], -1), l)),
		one(o, 'droop') * (d.bend ?? 1),
	);
};

const leafEar = (o, d) => J =>
	earSet(J, o, {
		fluffy: !!d.fluff,
		stiff: d.stiff ?? 0.7,
		joints: d.joints,
		s0: d.s0,
		path: pathOf(o, d),
		draw: (b, pts, k) => {
			const f = k * (1 + one(o, 'fat') * 0.4);
			const wi = prof(d.wi);
			const wo = prof(d.wo || d.wi);
			const m = d.edge ?? 0.17;
			const top = d.top ?? 0.88;
			const tip = d.tip ?? 2;
			const at = blade(b, pts, d.face, {
				side: d.side,
				w: [v => wi(v) * f, v => wo(v) * f],
				cup: v => lerp(d.deep ?? 1.4, d.cup ?? 0.45, smooth(0, 0.6, v)),
				th: d.th || 0.016,
				tip: d.gather,
				nu: d.nu || 20,
				nv: d.nv || 28,
				r: (a, v, back) => (!back && a > m && a < 1 - m && v < top ? 1 : v > tip ? 3 : 0),
			});
			const fl = one(o, 'fluff');
			for (const [a0, a1, v1, r0] of fl > -0.95 ? d.fluff || [] : []) {
				const r = r0 * (1 + fl * 0.5);
				const n = nrm(d.face);
				const P = v =>
					add(at(lerp(a0, a1, v), 0.06 + v * (v1 - 0.06)), n, 0.004 + 0.016 * sin(v * PI * 0.8) * k);
				lock(b, [P(0), P(0.35), P(0.7), P(1)], r * f, { flat: 0.34, hint: d.face, r: 2, t0: 0.6 });
			}
			if (d.rim) {
				const m2 = 13;
				const P = [];
				for (let i = 0; i <= m2; i++) P.push(at(0.985, 0.04 + (0.945 * i) / m2));
				for (let i = m2; i >= 0; i--) P.push(at(0.015, 0.04 + (0.945 * i) / m2));
				b.tube(P, t => d.rim * k * (0.35 + 0.65 * smooth(0, 0.16, min(t, 1 - t))), {
					nu: 10,
					nv: 64,
					col: () => C(0, 0.9),
				});
			} // a rolled edge
			d.more?.(b, pts, k, f);
		},
	});
// Round ears are dished discs, so the rim is a true ring
const discEar = (o, d) => J =>
	earSet(J, o, {
		stand: d.rag,
		stiff: d.stiff ?? 0.6,
		s0: 0.3,
		path: pathOf(o, d),
		draw: (b, pts, k) => {
			const f = 1 + one(o, 'fat') * 0.3;
			const n0 = nrm(d.face);
			const up = nrm(add(pts[3], pts[0], -1));
			const dt = up[0] * n0[0] + up[1] * n0[1] + up[2] * n0[2];
			const N = nrm(add(n0, up, -dt));
			const S = crs(up, N);
			const h = hypot(...add(pts[3], pts[0], -1)) * 0.62;
			const c = add(pts[0], up, h * 0.82);
			const w = d.w * k * f;
			const I = d.inn;
			const th = d.th * k;
			const row = [
				[0, 0, 1],
				[0.35, 0, 1],
				[I * 0.92, 0, 1],
				[I, 0, 1],
				[I, 0, 0],
				[lerp(I, 1, 0.35), 0.3, 0],
				[lerp(I, 1, 0.72), 0.3, 0],
				[1, -0.1, 0],
				[0.97, -0.75, 0],
				[0.8, -1.25, 0],
				[0.45, -1.5, 0],
				[0, -1.55, 0],
			];
			const D = EDGE?.torn || 0;
			const nip = t =>
				1 -
				D * (0.5 * max(0, 1 - abs(t - 1.0) / 0.13) + (D > 0.5 ? 0.26 * max(0, 1 - abs(t - 1.75) / 0.09) : 0));
			const dish = (x, y) => {
				const q = min(1, hypot(x, y));
				return add(add(add(c, S, x * w), up, y * h), N, d.cup * q * q * w * 0.55 + 0.001);
			};
			if (EDGE)
				EDGE.at = (a, v) => {
					const y = v * 2 - 1;
					return dish((a * 2 - 1) * Math.sqrt(max(0.02, 1 - y * y)), y);
				};
			// ragged fur standing out all round the rim
			if (d.rag)
				for (let i = 0; i < 12; i++) {
					const s = i < 6 ? 1 : -1;
					const n = i % 6;
					const a0 = s * (2.35 - n * 0.43);
					const L = [0.52, 0.4, 0.6, 0.44, 0.56, 0.36][n] * (1 + 0.4 * one(o, 'fluff'));
					const P = t => {
						const a = a0 - s * 0.42 * t;
						const m = 0.72 + t * (0.28 + L * 0.62) - 0.1 * t * t;
						const x = sin(a);
						const y = cos(a);
						return add(
							dish(x * min(1, m), y * min(1, m)),
							add(
								S.map(v => v * x * w),
								up,
								y * h,
							),
							max(0, m - 1),
						);
					};
					lock(b, [P(0), P(0.35), P(0.7), P(1)], 0.0225 * k, { flat: 0.4, hint: N, r: 0, t0: 0.8 });
				}
			b.grid(
				(u, v) => {
					const [q0, z] = row[round(v * (row.length - 1))];
					const t = u * TAU;
					const q = q0 * (q0 > 0.5 ? nip(t) : 1);
					const x = sin(t) * q * w;
					const y = cos(t) * q * h;
					const zz = d.cup * q * q * w * 0.55 + z * th * 0.55 - (q < I ? 0.1 * w * (1 - q / I) : 0);
					return add(add(add(c, S, x), up, y), N, zz);
				},
				D ? 120 : 44,
				row.length - 1,
				{
					raw: 1,
					col: (u, v) => {
						const g = row[min(row.length - 1, round(v * (row.length - 1)))];
						return C(g[2] ? 1 : g[1] > 0.1 || g[0] === I ? d.rim : 0, 0.9);
					},
				},
			);
		},
	});

const webFin = (J, o, d) =>
	earSet(J, o, {
		plain: 1,
		key: d.key,
		stiff: 0.7,
		s0: 0.25,
		path: pathOf(o, d),
		draw: (b, pts, k) => {
			const f = k * (1 + one(o, 'fat') * 0.35);
			const r = pts[0];
			const e = add(pts[pts.length - 1], r, -1);
			const h = hypot(e[0], e[2]);
			const L = hypot(...e);
			const S = d.spines.map(([l, a]) => {
				const an = Math.atan2(e[1], h) + a * (1 + one(o, 'fat') * 0.25);
				return [(e[0] / h) * cos(an) * L * l, sin(an) * L * l, (e[2] / h) * cos(an) * L * l];
			});
			const out = nrm(d.out);
			const n = S.length - 1;
			b.shell(
				(u, v) => {
					const q = u * n;
					const i = min(n - 1, floor(q));
					const t = q - i;
					const sc = 1 - 0.24 * sin(t * PI);
					const p = [0, 1, 2].map(c => lerp(S[i][c], S[i + 1][c], t) * v * sc * 0.97 + r[c]);
					return add(p, out, -0.01 * k * sin(t * PI) * v);
				},
				14 * n,
				14,
				0.0046,
				{ raw: 1, col: (u, v) => C(1, 0.3 + v * 0.7) },
			);
			S.forEach((s, i) =>
				b.tube([r, add(r, s, 0.5), add(r, s, 1.06)], t => max(0.0007, lerp(d.spines[i][2], 0.0007, t) * f), {
					nu: 10,
					nv: 14,
					col: (u, v) => C(0, v),
				}),
			);
		},
	});

export const CREATURE2 = {
	ears: {
		// Tall and rounded, standing on top of the head, dark inside with a tuft at the opening
		hyena: (J, o = {}) =>
			leafEar(o, {
				pts: [
					[0.04, 0.076, 0.002],
					[0.055, 0.122, 0.0],
					[0.068, 0.17, -0.005],
					[0.076, 0.218, -0.014],
				],
				face: [0.34, 0, 0.94],
				wi: [
					[0, 0.024],
					[0.22, 0.04],
					[0.52, 0.05],
					[0.76, 0.044],
					[0.92, 0.027],
					[0.985, 0.01],
					[1, 0.001],
				],
				gather: 1.7,
				cup: 0.42,
				deep: 1.4,
				th: 0.026,
				rim: 0.0062,
				edge: 0.15,
				top: 0.9,
				nv: 32,
				fluff: [
					[0.2, 0.3, 0.4, 0.014],
					[0.42, 0.44, 0.5, 0.016],
					[0.66, 0.58, 0.4, 0.013],
				],
			})(J),
		// Big round ears leaning outward, their rims all ragged fur
		ragged: (J, o = {}) =>
			discEar(o, {
				pts: [
					[0.066, 0.05, 0.0],
					[0.102, 0.08, -0.003],
					[0.136, 0.11, -0.008],
					[0.164, 0.134, -0.015],
				],
				face: [0.36, 0, 0.93],
				w: 0.066,
				cup: 0.44,
				th: 0.02,
				inn: 0.7,
				rim: 0,
				rag: 1,
				stiff: 0.5,
			})(J),
		mouse: (J, o = {}) =>
			discEar(o, {
				pts: [
					[0.058, 0.054, 0.0],
					[0.088, 0.098, -0.002],
					[0.116, 0.14, -0.006],
					[0.138, 0.176, -0.012],
				],
				face: [0.34, 0, 0.94],
				w: 0.074,
				cup: 0.34,
				th: 0.013,
				inn: 0.82,
				rim: 0,
			})(J),
		horse: (J, o = {}) =>
			leafEar(o, {
				pts: [
					[0.046, 0.07, 0.012],
					[0.06, 0.118, 0.01],
					[0.067, 0.168, 0.01],
					[0.06, 0.212, 0.02],
				],
				face: [0.36, 0, 0.93],
				wi: [
					[0, 0.017],
					[0.16, 0.021],
					[0.42, 0.031],
					[0.7, 0.023],
					[0.9, 0.009],
					[1, 0.0008],
				],
				cup: 0.75,
				deep: 1.7,
				th: 0.017,
				edge: 0.2,
				top: 0.84,
			})(J),
		lynx: (J, o = {}) =>
			leafEar(o, {
				pts: [
					[0.05, 0.062, 0.0],
					[0.07, 0.106, -0.003],
					[0.087, 0.15, -0.008],
					[0.099, 0.19, -0.015],
				],
				face: [0.34, -0.02, 0.94],
				wi: [
					[0, 0.03],
					[0.28, 0.046],
					[0.62, 0.029],
					[0.86, 0.012],
					[1, 0.0008],
				],
				wo: [
					[0, 0.03],
					[0.28, 0.05],
					[0.62, 0.031],
					[0.86, 0.013],
					[1, 0.0008],
				],
				cup: 0.46,
				th: 0.019,
				tip: 0.74,
				top: 0.72,
				fluff: [
					[0.24, 0.36, 0.54, 0.015],
					[0.5, 0.52, 0.62, 0.015],
					[0.76, 0.62, 0.44, 0.012],
				],
				more: (b, p, k, f) => {
					const t = nrm(add(p[3], p[2], -1));
					const s = add(p[3], t, -0.03 * k);
					for (const [l, r, x] of [
						[0.088, 0.0115, 0],
						[0.058, 0.0085, 0.1],
						[0.052, 0.008, -0.11],
					]) {
						const d = nrm(add(t, [1, 0, 0], x));
						const q = v => add(add(s, d, l * k * v), [0.5, 0, -1], 0.016 * k * v * v);
						lock(b, [q(0), q(0.35), q(0.7), q(1)], r * f, { flat: 0.7, hint: [0.34, 0, 0.94], r: 3, t0: 1 });
					}
				},
			})(J),
		goat: (J, o = {}) =>
			leafEar(o, {
				bend: 0.8,
				stiff: 0.4,
				joints: 2,
				pts: [
					[0.084, 0.026, -0.004],
					[0.13, 0.034, -0.014],
					[0.18, 0.018, -0.02],
					[0.226, -0.02, -0.016],
				],
				face: [0.1, -0.3, 0.95],
				wi: [
					[0, 0.013],
					[0.18, 0.021],
					[0.5, 0.035],
					[0.78, 0.024],
					[0.93, 0.01],
					[1, 0.0008],
				],
				cup: 0.6,
				deep: 1.5,
				th: 0.016,
				edge: 0.19,
				top: 0.86,
			})(J),
		lop: (J, o = {}) =>
			leafEar(o, {
				bend: 0.22,
				stiff: 0.2,
				joints: 4,
				s0: 0.24,
				pts: [
					[0.046, 0.076, 0.002],
					[0.092, 0.11, 0.008],
					[0.142, 0.088, 0.016],
					[0.166, 0.012, 0.026],
					[0.164, -0.086, 0.034],
					[0.152, -0.166, 0.038],
				],
				side: [0.1, 0, 1],
				face: [0.92, 0.3, 0.26],
				wi: [
					[0, 0.02],
					[0.24, 0.029],
					[0.55, 0.042],
					[0.8, 0.047],
					[0.94, 0.029],
					[1, 0.001],
				],
				cup: -0.26,
				deep: -0.3,
				th: 0.024,
				edge: 2,
				nv: 48,
			})(J),
		folded: (J, o = {}) =>
			leafEar(o, {
				bend: 0.5,
				joints: 2,
				stiff: 0.45,
				s0: 0.3,
				side: [0.93, -0.06, -0.34],
				face: [0.36, 0, 0.93],
				pts: [
					[0.052, 0.06, 0.0],
					[0.072, 0.108, -0.006],
					[0.089, 0.15, 0.0],
					[0.102, 0.16, 0.026],
					[0.111, 0.138, 0.054],
					[0.114, 0.1, 0.07],
				],
				wi: [
					[0, 0.03],
					[0.24, 0.045],
					[0.5, 0.042],
					[0.74, 0.028],
					[0.92, 0.012],
					[1, 0.001],
				],
				cup: 0.16,
				deep: 1.2,
				th: 0.017,
				top: 0.46,
				nv: 44,
			})(J),
		deer: (J, o = {}) =>
			leafEar(o, {
				bend: 0.9,
				stiff: 0.6,
				pts: [
					[0.072, 0.046, -0.002],
					[0.118, 0.082, -0.012],
					[0.168, 0.116, -0.026],
					[0.212, 0.138, -0.044],
				],
				face: [0.26, -0.12, 0.96],
				wi: [
					[0, 0.015],
					[0.18, 0.028],
					[0.48, 0.045],
					[0.76, 0.031],
					[0.92, 0.013],
					[1, 0.0008],
				],
				cup: 0.52,
				deep: 1.5,
				th: 0.017,
				edge: 0.18,
				top: 0.88,
				fluff: [
					[0.34, 0.42, 0.56, 0.012],
					[0.6, 0.54, 0.64, 0.012],
				],
			})(J),
		// A flat round housing over each ear with a short mast
		robot: (J, o = {}) =>
			earSet(J, o, {
				plain: 1,
				stiff: 0.95,
				s0: 0.42,
				path: k => {
					const l = k * (1 + one(o, 'len') * 0.5);
					return droopy(
						[
							[0.134, 0.01, -0.004],
							[0.15, 0.062, -0.018],
							[0.16, 0.128, -0.036],
							[0.166, 0.194, -0.054],
						].map((p, i, A) => add(A[0], add(p, A[0], -1), i ? l : 1)),
						one(o, 'droop') * 0.7,
					);
				},
				draw: (b, pts, k) => {
					const f = k * (1 + one(o, 'fat') * 0.3);
					const c = pts[0];
					const ax = nrm([1, 0.06, -0.1]);
					const U = nrm(add([0, 1, 0], ax, -ax[1]));
					const W = crs(ax, U);
					const row = [
						[0, -0.052, 0],
						[0.04, -0.052, 0],
						[0.046, -0.046, 0],
						[0.046, 0.01, 0],
						[0.042, 0.017, 0],
						[0.034, 0.019, 2],
						[0.03, 0.019, 2],
						[0.029, 0.013, 1],
						[0.012, 0.015, 1],
						[0, 0.016, 1],
					];
					b.grid(
						(u, v) => {
							const [r, x] = row[round(v * (row.length - 1))];
							const a = u * TAU;
							return add(add(add(c, ax, x * k), U, cos(a) * r * f), W, sin(a) * r * f);
						},
						40,
						row.length - 1,
						{ raw: 1, col: (u, v) => C(row[min(row.length - 1, round(v * (row.length - 1)))][2], 0.9) },
					);
					b.tube(pts, t => lerp(0.0125, 0.0066, t) * f, {
						rb: t => lerp(0.021, 0.0085, t) * f,
						hint: W,
						e: 0.7,
						nu: 16,
						nv: 30,
						col: (u, v) => C(0, 0.4 + v),
					});
					const e = pts[3];
					const t = nrm(add(e, pts[2], -1));
					b.tube(
						[add(e, t, -0.018 * k), e, add(e, t, 0.02 * k)],
						v =>
							max(
								0.0008,
								prof([
									[0, 0.0098],
									[0.2, 0.0125],
									[0.72, 0.0125],
									[0.93, 0.008],
									[1, 0.001],
								])(v) * f,
							),
						{ nu: 18, nv: 18, col: C(3, 1) },
					);
				},
			}),
	},
	tails: {},
	extras: {},
};

// tails: chains with springs
const SLIM = [
	[0.09, -12, 3],
	[0.12, -32, 10],
	[0.13, -30, 24],
	[0.14, -2, 44],
	[0.13, 38, 54],
	[0.12, 72, 40],
	[0.1, 104, 10],
];
// Several tails from one root: list of [turn left, lift, scale], each a lighter fox tail
const FOXY = [
	[0, 0.018],
	[0.12, 0.03],
	[0.34, 0.06],
	[0.58, 0.078],
	[0.79, 0.058],
	[0.92, 0.026],
	[1, 0.0005],
];
const foxes =
	(list, d = {}) =>
	(J, o = {}) => {
		const out = tailOut(J);
		return list.map(([y, e, s], i) =>
			Object.assign(
				tailSet(J, o, {
					tag: `tail:${'abcdefghi'[i]}`,
					k: s * (d.k || 1),
					out,
					cu: 0.5,
					joints: 5,
					soft: 1,
					seg: [
						[0.09, -4, y * 0.1],
						[0.11, lerp(-12, 26, e), y * 0.55],
						[0.14, lerp(-8, 48, e), y * 0.95],
						[0.15, lerp(6, 62, e), y * 1.12],
						[0.14, lerp(30, 72, e), y * 1.08],
						[0.12, lerp(56, 88, e), y * 0.95],
					],
					draw: (b, T) => {
						const cut = tipFrom(o, 0.66);
						const reg = v => (v > cut ? 1 : 0);
						const Rf = T.core(b, FOXY, (u, v) => reg(v), { nu: 18, nv: 40 });
						const L = { nu: 8, nv: 8 };
						for (const [s, n, len, w, li, ph, g] of d.rings || [
							[0.28, 4, 0.28, 0.066, 0.01, 0],
							[0.53, 4, 0.27, 0.068, 0.008, 0.5],
							[0.76, 4, 0.21, 0.048, 0.004, 0, 1],
						])
							T.ring(b, Rf, s, n, len, w, li, reg(s + 0.055), ph, L);
					},
				}),
				{ fan: (y * PI) / 180 },
			),
		);
	};
const TRAIL = [
	[0.09, -8, 3],
	[0.12, -24, 10],
	[0.14, -26, 22],
	[0.15, -8, 38],
	[0.15, 20, 48],
	[0.14, 44, 44],
	[0.12, 62, 32],
];
Object.assign(CREATURE2.tails, {
	// A plain brush whose second colour takes up almost half of it; the tip slider sets how much
	dipped: (J, o = {}) =>
		tailSet(J, o, {
			soft: 1,
			seg: TRAIL,
			draw: (b, T) => {
				const at = tipFrom(o, 0.54);
				const reg = v => (v > at ? 1 : 0);
				const Rf = T.core(
					b,
					[
						[0, 0.026],
						[0.12, 0.034],
						[0.34, 0.05],
						[0.58, 0.062],
						[0.78, 0.056],
						[0.92, 0.03],
						[1, 0.0005],
					],
					(u, v) => reg(v),
					{ nv: 100 },
				);
				for (const [s, n, L, w, li, ph] of [
					[0.22, 5, 0.25, 0.054, 0.01, 0],
					[0.44, 5, 0.26, 0.062, 0.01, 0.5],
					[0.66, 4, 0.24, 0.06, 0.008, 0],
					[0.85, 3, 0.17, 0.038, 0.003, 0.5],
				])
					T.ring(b, Rf, s, n, L, w, li, reg(s + 0.055), ph);
			},
		}),
	// Bushy and unkempt: clumps of every length, standing off at odd angles
	ragged: (J, o = {}) =>
		tailSet(J, o, {
			soft: 1,
			seg: TRAIL,
			stiff: 0.4,
			draw: (b, T) => {
				const at = tipFrom(o, 0.8);
				const reg = v => (v > at ? 1 : 0);
				const Rf = T.core(
					b,
					[
						[0, 0.028],
						[0.12, 0.042],
						[0.34, 0.062],
						[0.6, 0.066],
						[0.8, 0.048],
						[0.93, 0.022],
						[1, 0.0005],
					],
					(u, v) => reg(v),
				);
				for (const [s, n, L, w, li, ph] of [
					[0.18, 5, 0.22, 0.056, 0.026, 0],
					[0.38, 5, 0.25, 0.066, 0.032, 0.4],
					[0.58, 5, 0.25, 0.062, 0.028, 0.1],
					[0.78, 4, 0.23, 0.046, 0.016, 0.6],
				])
					T.ring(b, Rf, s, n, L, w, li, reg(s + 0.055), ph, { rag: 0.28, sw: 0.2, flat: 0.5 });
			},
		}),
	rat: (J, o = {}) =>
		tailSet(J, o, {
			seg: [
				[0.09, -18, 3],
				[0.13, -40, 12],
				[0.15, -36, 28],
				[0.16, -12, 48],
				[0.16, 16, 66],
				[0.15, 30, 88],
				[0.13, 14, 108],
			],
			stiff: 0.4,
			draw: (b, T) =>
				T.core(
					b,
					v =>
						prof([
							[0, 0.021],
							[0.12, 0.02],
							[0.5, 0.0135],
							[0.88, 0.0062],
							[1, 0.0006],
						])(v) *
						(1 + (v < 0.97 ? 0.055 * sin(v * 150) : 0)),
					0,
					{ nu: 18, nv: 190 },
				),
		}),
	horse: (J, o = {}) =>
		tailSet(J, o, {
			cu: 0.55,
			stiff: 0.6,
			seg: [
				[0.09, 10, 2],
				[0.12, -10, 6],
				[0.12, -46, 11],
				[0.14, -68, 15],
				[0.15, -74, 18],
				[0.13, -68, 22],
				[0.11, -52, 28],
			],
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.024],
						[0.1, 0.03],
						[0.26, 0.048],
						[0.55, 0.056],
						[0.78, 0.042],
						[0.92, 0.02],
						[1, 0.0005],
					],
					(u, v) => (v > tipFrom(o, 0.8) ? 1 : 0),
				);
				for (const [s, n, L, w, li, ph, g] of [
					[0.14, 5, 0.3, 0.03, 0.006, 0],
					[0.3, 6, 0.34, 0.034, 0.01, 0.5],
					[0.46, 6, 0.34, 0.034, 0.012, 0],
					[0.62, 5, 0.3, 0.032, 0.01, 0.5, 1],
					[0.76, 4, 0.26, 0.028, 0.004, 0, 1],
				])
					T.ring(b, Rf, s, n, L, w, li, s + 0.12 > tipFrom(o, 0.8) ? 1 : 0, ph, { sw: 0.35 });
			},
		}),
	bob: (J, o = {}) =>
		tailSet(J, o, {
			joints: 2,
			cu: 0.6,
			stiff: 0.9,
			seg: [
				[0.09, 8, 0],
				[0.05, 22, 5],
				[0.045, 38, 9],
				[0.04, 54, 12],
			],
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.03],
						[0.3, 0.04],
						[0.62, 0.044],
						[0.84, 0.036],
						[0.95, 0.02],
						[1, 0.0005],
					],
					(u, v) => (v > tipFrom(o, 0.7) ? 1 : 0),
					{ nv: 40 },
				);
				T.ring(b, Rf, 0.36, 6, 0.08, 0.032, 0.012, 0.5 > tipFrom(o, 0.7) ? 1 : 0, 0);
				T.ring(b, Rf, 0.6, 6, 0.085, 0.03, 0.01, 0.74 > tipFrom(o, 0.7) ? 1 : 0, 0.5);
				T.ring(b, Rf, 0.8, 4, 0.075, 0.024, 0.002, 1, 0);
			},
		}),
	tiger: (J, o = {}) => {
		const E = [0.2, 0.27, 0.36, 0.43, 0.52, 0.59, 0.68, 0.75, 0.85];
		const reg = v => E.filter(e => v > e).length % 2;
		return tailSet(J, o, {
			seg: SLIM,
			stiff: 0.5,
			draw: (b, T) =>
				T.core(
					b,
					[
						[0, 0.03],
						[0.12, 0.035],
						[0.5, 0.036],
						[0.86, 0.034],
						[0.95, 0.026],
						[0.985, 0.014],
						[1, 0.0005],
					],
					(u, v) => reg(v + 0.01 * cos(u * TAU)),
					{ nu: 32, nv: 150 },
				),
		});
	},
	squirrel: (J, o = {}) =>
		tailSet(J, o, {
			soft: 1,
			cu: 0.45,
			stiff: 0.7,
			seg: [
				[0.09, -4, 5],
				[0.17, 0, 9],
				[0.14, 30, 15],
				[0.13, 66, 20],
				[0.13, 84, 21],
				[0.12, 74, 24],
				[0.11, 26, 28],
				[0.1, -34, 30],
				[0.08, -80, 30],
			],
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.026],
						[0.1, 0.036],
						[0.26, 0.068],
						[0.45, 0.104],
						[0.64, 0.126],
						[0.8, 0.104],
						[0.92, 0.058],
						[1, 0.0005],
					],
					(u, v) => (v > tipFrom(o, 0.74) ? 1 : 0),
					{ nu: 30, nv: 90 },
				);
				for (const [s, n, L, w, li, ph, g] of [
					[0.18, 6, 0.25, 0.072, 0.016, 0],
					[0.39, 6, 0.25, 0.098, 0.016, 0.5],
					[0.61, 6, 0.22, 0.096, 0.012, 0, 1],
					[0.82, 5, 0.16, 0.062, 0.006, 0.5, 1],
				])
					T.ring(b, Rf, s, n, L, w, li, s + 0.065 > tipFrom(o, 0.74) ? 1 : 0, ph);
			},
		}),
	// A flat paddle: the cross-section goes from round to wide and thin
	beaver: (J, o = {}) =>
		tailSet(J, o, {
			joints: 4,
			cu: 0.7,
			stiff: 0.9,
			seg: [
				[0.09, -16, 0],
				[0.1, -44, 3],
				[0.12, -56, 6],
				[0.13, -56, 8],
				[0.12, -46, 10],
				[0.08, -32, 12],
			],
			draw: (b, T) => {
				const A = prof([
					[0, 0.04],
					[0.2, 0.042],
					[0.34, 0.058],
					[0.52, 0.092],
					[0.74, 0.1],
					[0.9, 0.074],
					[0.97, 0.038],
					[1, 0.0005],
				]);
				const B = prof([
					[0, 0.04],
					[0.2, 0.038],
					[0.34, 0.026],
					[0.55, 0.019],
					[0.9, 0.015],
					[1, 0.0005],
				]);
				T.r = B;
				b.grid(
					(u, v) => {
						const a = TAU * u;
						const x = sin(a);
						const y = cos(a);
						const r = hypot(x * A(v), y * B(v)) * T.f * T.neck(v);
						return T.at(v, Math.atan2(x * A(v), y * B(v)), r);
					},
					40,
					80,
					{ raw: 1, col: (u, v) => C(v > 0.3 ? 1 : 0, v * 4) },
				);
				T.ring(b, v => 0.04, 0.17, 8, 0.1, 0.026, 0.008, 0, 0);
				for (const s of [0.46, 0.58, 0.7, 0.82])
					for (const m of [1, -1])
						T.span(s - 0.1, s + 0.1, () => {
							const q = t => {
								const e = s - 0.05 * t * t;
								const w = A(e) * 0.84 * t;
								const y = B(e) * Math.sqrt(max(0, 1 - (w / A(e)) ** 2));
								const P = [m * w * T.f, (y + 0.001) * T.f];
								return T.at(e, Math.atan2(P[0], P[1]), hypot(...P));
							};
							b.tube([q(0), q(0.35), q(0.7), q(1)], t => lerp(0.0042, 0.0012, t) * T.f, {
								nu: 8,
								nv: 14,
								col: C(2, 1),
							});
						});
			},
		}),
	scorpion: (J, o = {}) =>
		tailSet(J, o, {
			cu: 0.35,
			stiff: 0.8,
			seg: [
				[0.09, -8, 2],
				[0.18, -6, 7],
				[0.15, 10, 12],
				[0.13, 42, 16],
				[0.13, 72, 17],
				[0.12, 94, 17],
				[0.09, 112, 17],
			],
			draw: (b, T) => {
				const n = 6;
				const e = 0.84;
				const big = prof([
					[0, 0.05],
					[0.5, 0.044],
					[1, 0.03],
				]);
				const Rf = v =>
					v < e
						? big(v / e) * (0.7 + 0.3 * Math.sqrt(max(0, sin((((v / e) * n) % 1) * PI))))
						: prof([
								[0, 0.02],
								[0.25, 0.04],
								[0.6, 0.046],
								[0.88, 0.028],
								[1, 0.012],
							])((v - e) / (1 - e));
				T.core(b, Rf, (u, v) => (v > e ? 1 : 0), { nu: 26, nv: 156 });
				const [, , U, D] = T.ax(1);
				const p = T.at(1, 0, 0);
				const q = t => add(add(p, a3(D), (0.115 * t - 0.02) * T.k), a3(U), 0.072 * t * t * T.k);
				T.span(0.94, 1, () =>
					b.tube([q(0), q(0.35), q(0.7), q(1)], t => max(0.0006, lerp(0.0205, 0.0006, t ** 0.85) * T.f), {
						nu: 14,
						nv: 22,
						col: C(2, 1),
					}),
				);
			},
		}),
	snake: (J, o = {}) =>
		tailSet(J, o, {
			cu: 0.6,
			stiff: 0.45,
			joints: 7,
			seg: [
				[0.09, -16, 0],
				[0.13, -38, 22],
				[0.14, -36, 58],
				[0.14, -20, 44],
				[0.14, -4, 2],
				[0.14, 14, -8],
				[0.13, 40, 30],
				[0.1, 66, 40],
			],
			draw: (b, T) => {
				const e = 0.8;
				const n = 5;
				const Rf = v =>
					v < e
						? prof([
								[0, 0.05],
								[0.14, 0.054],
								[0.5, 0.043],
								[0.9, 0.02],
								[1, 0.016],
							])(v / e)
						: lerp(0.032, 0.017, (v - e) / (1 - e)) *
							(0.62 + 0.38 * Math.sqrt(max(0, sin(((((v - e) / (1 - e)) * n) % 1) * PI)))) *
							(v > 0.995 ? 0.1 : 1);
				T.core(b, Rf, (u, v) => (v > e ? 2 : abs(u - 0.5) < 0.17 ? 1 : 0), { nu: 36, nv: 170 });
			},
		}),
	// Seven long feathers spread flat from the root with a short row over them
	bird: (J, o = {}) => {
		const h = J[H('C_Hips')];
		const k = 1 + one(o, 'size') * 0.4;
		const l = k * (1 + one(o, 'len') * 0.5);
		const f = k * (1 + one(o, 'fat') * 0.4);
		const r0 = tailbone(J);
		const out = max(0, tailOut(J) - 0.03);
		const r = [r0[0], r0[1], r0[2] - out];
		const pit = ((-36 + 26 * (one(o, 'curl') - one(o, 'droop'))) * PI) / 180;
		const D = (y, e = 0) => {
			const a = (y * PI) / 180;
			const q = pit + e;
			return [sin(a) * cos(q), sin(q), -cos(a) * cos(q)];
		};
		const U = nrm(crs(D(0), [1, 0, 0]).map(v => -v));
		const up = U[1] < 0 ? U.map(v => -v) : U;
		const J1 = [r, add(r, D(0), 0.2 * l), add(r, D(0), 0.42 * l)];
		return piece(
			'tail',
			[H('C_Hips'), 'tail:0', 'tail:1'],
			b =>
				b.skin(
					(x, y, z) => {
						const d = hypot(x - r[0], y - r[1], z - r[2]) / l;
						return d < 0.05
							? [0, 1 - d * 10, 1, d * 10]
							: d < 0.14
								? [1, 1]
								: [1, 1 - smooth(0.14, 0.28, d), 2, smooth(0.14, 0.28, d)];
					},
					() => {
						b.blob(add(r, D(0), 0.018), [0.042 * f, 0.034 * f, 0.062 * k], {
							nu: 22,
							nv: 14,
							col: C(2, 0.6),
						});
						[0, -1, 1, -2, 2, -3, 3].forEach((i, n) =>
							feather(
								b,
								add(add(r, D(i * 10), 0.02 * k), up, (0.004 - n * 0.003) * k),
								D(i * 15.5),
								(0.4 - abs(i) * 0.022) * l,
								0.044 * f,
								up,
								{
									r: (a, v) => (v > 0.76 ? 1 : 0),
									sag: 0.02,
									bow: -0.04,
									cup: -0.16,
									nu: 8,
									nv: 22,
									t0: 0.1,
								},
							),
						);
						[-1.5, -0.5, 0.5, 1.5].forEach((i, n) =>
							feather(
								b,
								add(add(r, D(i * 12), 0.01 * k), up, (0.016 + (n % 2) * 0.004) * k),
								D(i * 17),
								0.185 * l,
								0.034 * f,
								up,
								{ r: 2, sag: 0.03, bow: -0.03, cup: -0.2, t0: 0.3 },
							),
						);
					},
				),
			{
				space: 'free',
				from: r0,
				addBones: J1.map((p, i) => ({ id: 'tail:' + i, at: p, parent: i ? 'tail:' + (i - 1) : H('C_Hips') })),
				springs: [{ bones: ['tail:0'], stiff: 0.8, drag: 0.3, grav: 0, what: 'tail' }],
			},
		);
	},
	twotails: foxes(
		[
			[34, 0.3, 1],
			[-34, 0.3, 1],
		],
		{
			k: 1.12,
			rings: [
				[0.24, 5, 0.27, 0.064, 0.012, 0],
				[0.47, 5, 0.27, 0.07, 0.01, 0.5],
				[0.7, 4, 0.24, 0.058, 0.006, 0, 1],
				[0.86, 3, 0.16, 0.036, 0.002, 0.5, 1],
			],
		},
	),
	ninetails: foxes([
		[0, 1, 1],
		[26, 0.86, 0.98],
		[-26, 0.86, 0.98],
		[50, 0.62, 0.96],
		[-50, 0.62, 0.96],
		[70, 0.34, 0.92],
		[-70, 0.34, 0.92],
		[86, 0.06, 0.86],
		[-86, 0.06, 0.86],
	]),
});

livelyTails(CREATURE2.tails);

// extras Points round the hips on top of whatever is worn: az 0 front, 90 left, 180 back
const waist = (J, az, y = 0.01) => {
	const h = J[H('C_Hips')];
	const a = (az * PI) / 180;
	const d = [sin(a), 0, cos(a)];
	const c = [h[0], h[1] + y, h[2]];
	const r = 1 / hypot(d[0] / 0.125, d[2] / 0.092);
	return { p: add(c, d, max(r, over(c, d, 0.04, 0.24)) - 0.016), d };
};
Object.assign(CREATURE2.extras, {
	// Four to six arms from the hips: they reach out, hang, and curl up at the end
	tentacles: (J, o = {}) => {
		const n = 5 + clamp(round(one(o, 'count')), -1, 1);
		const A =
			n === 4
				? [128, -128, 162, -162]
				: n === 5
					? [122, -122, 152, -152, 180]
					: [118, -118, 143, -143, 168, -168];
		return A.map((az, i) => {
			const { p, d } = waist(J, az);
			const y = 180 - az;
			const w = i % 4 < 2 ? 1 : 0.92;
			const s = Math.sign(az) * (abs(az) > 175 ? 0 : 1);
			return tailSet(J, o, {
				key: 'extras',
				tag: `extras:${'abcdef'[i]}`,
				root: p,
				k: w,
				cu: 0.8,
				joints: 6,
				stiff: 0.55,
				up: [-d[0] * 0.2, 1, -d[2] * 0.2],
				seg: [
					[0.045, 6, y],
					[0.12, 2, y],
					[0.12, -30, y + s * 6],
					[0.12, -50, y + s * 12],
					[0.12, -26, y + s * 18],
					[0.1, 26, y + s * 24],
					[0.09, 84, y + s * 28],
					[0.07, 142, y + s * 28],
				],
				draw: (b, T) => {
					const Rf = T.core(
						b,
						[
							[0, 0.036],
							[0.14, 0.034],
							[0.45, 0.026],
							[0.8, 0.015],
							[0.95, 0.009],
							[1, 0.001],
						],
						(u, v) => (abs(u - 0.5) < 0.16 ? 1 : 0),
						{ nu: 28, nv: 72 },
					);
					for (let q = 0; q < 6; q++) {
						const s0 = 0.34 + q * 0.105;
						const r = Rf(s0) * T.f;
						const [, , U] = T.ax(s0);
						T.span(s0 - 0.04, s0 + 0.04, () => {
							const c = T.at(s0, PI, r * 0.86);
							b.blob(c, r * 0.46, { nu: 14, nv: 10, col: C(1, 1) });
						});
					}
				},
			});
		});
	},
	// One swept fin down the middle of the back. 0 fin, 1 its trailing tip
	backfin: (J, o = {}) => {
		const u = J[H('C_UpperChest')];
		const s = J[H('C_Chest')] || u;
		const k = 1.28 * (1 + one(o, 'size') * 0.45);
		const l = 1 + one(o, 'len') * 0.5;
		const f = 1 + one(o, 'fat') * 0.4;
		const c = [u[0], lerp(s[1], u[1], 0.8), u[2] - 0.05];
		const z = c[2] - max(0.03, over(c, [0, 0, -1], 0.06, 0.2)) + 0.022;
		const P = (y, q) => [c[0], c[1] + y * k, z - q * k];
		const w = prof([
			[0, 0.094],
			[0.25, 0.08],
			[0.55, 0.054],
			[0.82, 0.026],
			[0.95, 0.01],
			[1, 0.001],
		]);
		const id = ['extras:0', 'extras:1'];
		return piece(
			'extras',
			[H('C_UpperChest'), id[0]],
			b =>
				b.skin(
					(x, y, q) => {
						const t = smooth(0.03, 0.15, (z - q) / k);
						return t > 0 ? [0, 1 - t, 1, t] : [0, 1];
					},
					() =>
						blade(
							b,
							[P(0.02, -0.012), P(0.012, 0.055 * l), P(-0.022, 0.115 * l), P(-0.082, 0.165 * l)],
							[1, 0, 0],
							{ w: v => w(v) * k * f, cup: 0, th: 0.03 * k, nu: 18, nv: 34, r: (a, v) => (v > 0.72 ? 1 : 0) },
						),
				),
			{
				space: 'free',
				from: c,
				addBones: [
					{ id: id[0], at: P(0.01, 0.04 * l), parent: H('C_UpperChest') },
					{ id: id[1], at: P(-0.07, 0.155 * l), parent: id[0] },
				],
				springs: [{ bones: [id[0]], stiff: 1, drag: 0.4, grav: 0, what: 'wing' }],
			},
		);
	},
	// Little wings that hover just off the back without touching it. 0 long feathers, 1 short ones
	hover: (J, o = {}) => {
		const u = J[H('C_UpperChest')];
		const n = J[H('C_Neck')];
		const k = 1 + one(o, 'size') * 0.5;
		const l = k * (1 + one(o, 'len') * 0.5);
		const f = k * (1 + one(o, 'fat') * 0.4);
		const c = [0.06, lerp(u[1], n[1], 0.1), u[2] - 0.07];
		const mid = [0, c[1], c[2]];
		const r = [0.088, c[1], c[2] - max(0.05, over(c, [0, 0, -1], 0.06, 0.2)) - 0.058];
		const S = nrm([0.8, 0.0, -0.6]);
		const U = [0, 1, 0];
		const N = crs(S, U);
		const lean = -one(o, 'droop') * 34;
		const D = a => {
			const q = ((a + lean) * PI) / 180;
			return add(
				S.map(v => v * cos(q)),
				U,
				sin(q),
			);
		};
		const tip = add(r, D(24), 0.13 * l);
		return piece(
			'extras',
			[H('C_UpperChest'), 'extras:L0', 'extras:R0'],
			b =>
				pair(b, s =>
					b.skin(
						() => [s > 0 ? 1 : 2, 1],
						() => {
							[
								[46, 0.185, 0.034],
								[22, 0.205, 0.037],
								[-4, 0.175, 0.035],
								[-32, 0.13, 0.031],
							].forEach(([a, L, w], i) =>
								feather(b, add(r, N, (i % 2 ? 0.0035 : -0.0035) * k), D(a), L * l, w * f, N, {
									r: 0,
									sag: 0.04,
									bow: 0,
									cup: 0,
									nu: 8,
									nv: 18,
									t0: 0.3,
								}),
							);
							for (const z of [0.012, -0.012])
								[
									[38, 0.092],
									[6, 0.098],
									[-26, 0.08],
								].forEach(([a, L]) =>
									feather(b, add(r, N, z * k), D(a), L * l, 0.03 * f, N, {
										r: 1,
										sag: 0.02,
										bow: 0,
										cup: 0,
										nu: 6,
										nv: 13,
										t0: 0.4,
									}),
								);
							b.blob(r, [0.021 * f, 0.025 * f, 0.021 * f], { nu: 18, nv: 12, col: C(0, 1) });
						},
					),
				),
			{
				space: 'free',
				from: mid,
				addBones: ['L', 'R'].flatMap((q, i) => {
					const m = i ? -1 : 1;
					return [
						{ id: `extras:${q}0`, at: [r[0] * m, r[1], r[2]], parent: H('C_UpperChest') },
						{ id: `extras:${q}1`, at: [tip[0] * m, tip[1], tip[2]], parent: `extras:${q}0` },
					];
				}),
				springs: [{ bones: ['extras:L0', 'extras:R0'], stiff: 0.1, drag: 0.4, grav: 0, what: 'wing' }],
			},
		);
	},
	// Three soft fringed stalks behind each cheek. 0 stalk, 1 fringe
	gills: (J, o = {}) =>
		earSet(J, o, {
			key: 'extras',
			joints: 2,
			stiff: 0.3,
			s0: 0.2,
			path: pathOf(o, {
				pts: [
					[0.106, -0.022, -0.016],
					[0.15, -0.006, -0.034],
					[0.192, 0.006, -0.05],
					[0.232, 0.03, -0.064],
				],
			}),
			draw: (b, pts, k) => {
				const f = k * (1 + one(o, 'fat') * 0.4);
				const r = pts[0];
				const e = add(pts[3], r, -1);
				const N = nrm([0.34, 0.06, 0.94]);
				for (const [a, l, y, z] of [
					[0.52, 0.94, 0.026, 0],
					[0.02, 1, 0, -0.004],
					[-0.5, 0.86, -0.026, -0.002],
				]) {
					const d = [e[0] * cos(a) - e[1] * sin(a), e[0] * sin(a) + e[1] * cos(a), e[2]];
					const q = t =>
						add(add(r, [0, y * k, z]), [d[0] * t * l, d[1] * t * l + 0.018 * k * t * t, d[2] * t * l]);
					const S = nrm(crs(N, nrm(d)));
					b.tube([q(0), q(0.35), q(0.7), q(1)], t => max(0.001, lerp(0.0125, 0.0035, t) * f), {
						nu: 14,
						nv: 22,
						col: (u, v) => C(0, v),
					});
					for (let i = 0; i < 4; i++)
						for (const m of [1, -1]) {
							const t = 0.3 + i * 0.19;
							const L = 0.046 * sin(PI * (0.32 + i * 0.15)) * f;
							const p = q(t);
							const v = nrm(
								add(
									S.map(x => x * m),
									nrm(d),
									0.75,
								),
							);
							lock(
								b,
								[
									p,
									add(p, v, L * 0.4),
									add(add(p, v, L * 0.75), [0, 1, 0], 0.002),
									add(add(p, v, L * 1.1), [0, 1, 0], 0.005),
								],
								0.013 * f,
								{ flat: 0.5, hint: N, r: 1, t0: 0.8, nu: 10, nv: 11 },
							);
						}
				}
			},
		}),
	cheekfins: (J, o = {}) =>
		webFin(J, o, {
			key: 'extras',
			out: [0.62, 0.1, 0.78],
			pts: [
				[0.094, -0.05, 0.004],
				[0.126, -0.048, -0.022],
				[0.156, -0.044, -0.05],
				[0.184, -0.038, -0.08],
			],
			spines: [
				[1, 0.42, 0.009],
				[0.96, -0.02, 0.0085],
				[0.74, -0.5, 0.0075],
			],
		}),
});

// Which coat of creature.js suits each part, what to call it, and colours that suit it out of the box
export const COATS2 = {
	ears: {
		mouse: 'fur',
		horse: 'fur',
		lynx: 'fur',
		goat: 'fur',
		lop: 'fur',
		folded: 'fur',
		deer: 'fur',
		robot: 'horn',
		hyena: 'fur',
		ragged: 'fur',
	},
	tails: {
		rat: 'horn',
		horse: 'fur',
		bob: 'fur',
		tiger: 'fur',
		squirrel: 'fur',
		beaver: 'fur',
		scorpion: 'horn',
		snake: 'horn',
		bird: 'fur',
		twotails: 'fur',
		ninetails: 'fur',
		dipped: 'fur',
		ragged: 'fur',
	},
	extras: { tentacles: 'horn', backfin: 'horn', hover: 'fur', gills: 'horn', cheekfins: 'horn' },
};
export const NAMES2 = {
	ears: {
		hyena: 'Tall and rounded',
		ragged: 'Ragged round',
		mouse: 'Mouse',
		horse: 'Horse',
		lynx: 'Lynx',
		goat: 'Goat',
		lop: 'Lop rabbit',
		folded: 'Folded dog',
		deer: 'Deer',
		robot: 'Robot',
	},
	tails: {
		dipped: 'Dipped brush',
		ragged: 'Ragged brush',
		rat: 'Rat',
		horse: 'Horse',
		bob: 'Bobtail',
		tiger: 'Tiger',
		squirrel: 'Squirrel',
		beaver: 'Beaver',
		scorpion: 'Scorpion',
		snake: 'Rattlesnake',
		bird: 'Bird',
		twotails: 'Two fox tails',
		ninetails: 'Nine fox tails',
	},
	extras: {
		tentacles: 'Tentacles',
		backfin: 'Back fin',
		hover: 'Floating wings',
		gills: 'Gills',
		cheekfins: 'Cheek fins',
	},
};
export const NAMESH = { bull: 'Long level', spikes: 'Forehead spikes' };
export const COLOURSH = { bull: ['#3a3236', '#e8dcc4'], spikes: ['#d9cdb8', '#fff6e4'] }; // the two new horns live in creature.js
export const COLOURS2 = {
	ears: {
		hyena: ['#b08a5e', '#3a2a2c', '#f0e2c8', '#3a2a2c'],
		ragged: ['#6b4a3a', '#2e2226', '#c9a27e', '#3a2a26'],
		mouse: ['#8d8796', '#ffb9c2', '#ffffff', '#8d8796'],
		horse: ['#7a4a2e', '#e8b896', '#fff2e4', '#3a2418'],
		lynx: ['#c98f5a', '#ffe6d2', '#fffaf2', '#2a2226'],
		goat: ['#f1e9dc', '#f5b5ab', '#ffffff', '#cbbfae'],
		lop: ['#d9b48f', '#ffc9c2', '#fff6ec', '#b98a62'],
		folded: ['#b9743c', '#f6c6ae', '#fff2e2', '#7a4524'],
		deer: ['#b9774a', '#ffe9da', '#fffaf4', '#5a3626'],
		robot: ['#e8ebf2', '#2b3040', '#8f98ac', '#38e0d0'],
	},
	tails: {
		dipped: ['#5a4434', '#f4ead8', '#ffffff'],
		ragged: ['#6b4a3a', '#2e2226', '#a87c5c'],
		rat: ['#e79aa0', '#f4bfc0', '#e79aa0'],
		horse: ['#4a2c1e', '#6b4430', '#4a2c1e'],
		bob: ['#c98f5a', '#2a2226', '#fff2e4'],
		tiger: ['#f29a3a', '#2a2024', '#fff4e6'],
		squirrel: ['#b5602c', '#f0b070', '#fff0dc'],
		beaver: ['#7a4a2e', '#4a3a3c', '#2f2528'],
		scorpion: ['#7a2f3a', '#a8434a', '#2a1a22'],
		snake: ['#5f8f4a', '#eee2b0', '#c99a5a'],
		bird: ['#3f78c8', '#1f2f5a', '#8fc0f0'],
		twotails: ['#f0a23a', '#fff8ec', '#ffffff'],
		ninetails: ['#f6ead6', '#e0543a', '#ffffff'],
	},
	extras: {
		tentacles: ['#7a5ac8', '#f2b8e0'],
		backfin: ['#4f86b8', '#26486e'],
		hover: ['#ffffff', '#cfe4ff'],
		gills: ['#ffb3c4', '#e84a72'],
		cheekfins: ['#2aa89a', '#a8f0d8'],
	},
};
