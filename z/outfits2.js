// Outfit pieces: armour in five styles, each in separate parts that mix freely
import { TAU, PI, spow } from '../js/geo.js';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import { R } from './gear.js';
import { KIT, TIER, cached } from './trim.js';
import { sway } from './wear.js';
const {
	snug,
	Kit,
	M,
	S,
	sideOf,
	add,
	sub,
	norm,
	based,
	LEGAT,
	ARMAT,
	TRUNK,
	NEAR,
	band,
	spot,
	pouchOn,
	slab,
	frameOf,
	barOf,
	stud,
	buckleOn,
	ribbon,
	shoulderPath,
	finish,
	it,
	many,
	OPT,
} = KIT;
const { sin, cos, abs, min, max, hypot, round, floor, sqrt, sign } = Math;
const LV = { chest: 5.72, waist: 5.76, arm: 5.64, shoulder: 5.8, shin: 3.72 };

// one plate A plate over a surface P
function plate(c, P, o) {
	const {
		a = 0,
		t,
		W,
		Hh,
		k = 0.008,
		dome = 0.006,
		ridge = 0,
		cut = () => 0,
		sq = 0.55,
		r = 0,
		re = 6,
		nu = 12,
		nv = 8,
		th = 0.0042,
		taper = 0,
		bow = 0,
	} = o;
	const G = [];
	const id = (u, v) => round(u * nu) * 99 + round(v * nv);
	const q = 0.48 * (1 - sq);
	c.sheet({
		nu,
		nv,
		inn: 'all',
		solid: 1,
		th,
		sg: 0,
		ri: 2,
		c: () => P.mid(t),
		r: (u, v) =>
			re !== null && (u < 1 / nu || u > 1 - 1 / nu || v < 1 / nv || v > 1 - 1 / nv)
				? re
				: typeof r === 'function'
					? r(u * 2 - 1, v * 2 - 1)
					: r,
		w: (p, u, v) => {
			if (o.w) return o.w;
			const b = G[id(u, v)];
			return (b.w ||= c.m.near(b[0], b[1], b[2], { ...NEAR[P.reg], s: o.s || 0.04 }));
		},
		P: (u, v) => {
			const x = u * 2 - 1;
			const y = v * 2 - 1;
			const X = x * sqrt(1 - y * y * q);
			const Y = y * sqrt(1 - x * x * q);
			const al = a + X * W * (1 - taper * (P.reg === 'arm' ? -Y : Y));
			const h = t + Y * Hh + cut(X, Y);
			const b = (G[id(u, v)] ||= P.at(al, h, 0));
			const rim = 1 - max(abs(x), abs(y)) ** 6;
			return based(
				P.at(
					al,
					h,
					k +
						dome * (1 - X * X * 0.7 - Y * Y * 0.3) * rim +
						0.0016 * rim +
						ridge * (1 - min(1, abs(X) * 2.6)) +
						bow * Y,
				),
				b,
			);
		},
	});
}
const tie = (c, P, a, t, o = {}) => {
	const Z = spot(c, P, a, t);
	Z.add(q => {
		slab(q, Z, {
			W: o.W || 0.0042,
			H: o.H || 0.0085,
			k0: o.k ?? 0.01,
			k1: (o.k ?? 0.01) + 0.0036,
			r: o.r ?? 4,
			nu: 10,
		});
	});
}; // a lacing knot
const rivet = (c, P, a, t, k, rr = 0.0042) => {
	const Z = spot(c, P, a, t);
	Z.add(q => stud(q, Z, 0, 0, k, rr, 5, 0.0022));
};
const spike = (q, Z, s, y, k, r, h, lean = 0, col = 6) =>
	q.grid(
		(u, v) => {
			const f = 1 - v ** 1.2;
			const e = TAU * u;
			return Z.map(s + r * f * sin(e), y + r * f * cos(e) + lean * v * v, k + h * v);
		},
		8,
		4,
		{ raw: 1, soft: 1, col: R(col) },
	);
// Short tufts of hide along a line. path(v) -> [angle, along]
const tufts = (c, P, path, n, len, r = 3) => {
	for (let i = 0; i < n; i++) {
		const [a, t] = path((i + 0.5) / n);
		const Z = spot(c, P, a, t);
		const l = len * (1 + 0.25 * sin(i * 2.3));
		const x = 0.0042 * sin(i * 1.7);
		Z.add(q =>
			q.grid(
				(u, v) => {
					const f = 1 - v ** 1.6;
					const e = TAU * u;
					return Z.map(
						x * v + 0.0095 * f * sin(e),
						0.004 - l * v,
						0.007 + 0.0085 * sin(v * PI * 0.9) + 0.0052 * f * cos(e),
					);
				},
				7,
				4,
				{ raw: 1, soft: 1, col: R(i % 3 ? r : 6) },
			),
		);
	}
};
const chestStraps = (c, m, y0, k, r = 3, w = 0.022) => {
	for (const sd of [1, -1]) {
		const q = ribbon(c, shoulderPath(m, sd * 0.08, y0, sd * 0.084, sd * 0.066, y0), {
			w,
			k,
			th: 0.004,
			r,
			nu: 26,
		});
		const Z = q.spot(0.026);
		Z.add(b => frameOf(b, Z, { W: 0.008, H: w / 2 + 0.0032, k: k + 0.0044, t: 0.0018, nu: 12, nv: 4 }));
	}
};

// chest
const span = (m, o) => {
	const len = S(o, 'len') * 0.035;
	const yT = m.sh[1] - 0.012;
	const yB = lerp(m.waist, m.uc[1], 0.2) - len;
	return { yT, yB, mid: (yT + yB) / 2, h: (yT - yB) / 2 };
};
// the neckline: deepest in the middle; and the arm holes: the plate narrows towards the top
const neck = (d, h) => (x, y) => (y > 0 ? -d * y * (1 - min(1, abs(x) * 1.5)) ** 0.8 : 0);
const both2 = (f, g) => (x, y) => f(x, y) + g(x, y);
const chest =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const { yT, yB, mid, h } = span(m, o);
		const back = o.back !== 0;
		if (kind === 'knight') {
			// one keeled breastplate over a second, lower plate, with a neck roll
			plate(c, P, { t: yB + 0.026, W: 1.12, Hh: 0.036, k: 0.008, dome: 0.004, r: 3, nu: 14, nv: 5, sq: 0.7 });
			plate(c, P, {
				t: mid + 0.012,
				W: 1.18,
				Hh: h,
				k: 0.012,
				dome: 0.009,
				ridge: 0.008,
				nu: 16,
				nv: 10,
				taper: 0.26,
				cut: both2(neck(0.038), (x, y) => (y < 0 ? 0.026 * y * (1 - abs(x)) : 0)),
			});
			{
				const Z = spot(c, P, 0, mid + h * 0.42);
				Z.add(q => {
					slab(q, Z, { W: 0.0105, H: 0.0165, k0: 0.026, k1: 0.0355, r: 4, e: 1, nu: 14, dome: 0.0016 });
					frameOf(q, Z, { W: 0.012, H: 0.018, k: 0.03, t: 0.0018, e: 1, nu: 16, nv: 4 });
				});
			}
			if (back)
				plate(c, P, {
					a: PI,
					t: mid + 0.01,
					W: 1.1,
					Hh: h,
					k: 0.01,
					dome: 0.006,
					nu: 14,
					nv: 8,
					taper: 0.24,
					cut: neck(0.02),
				});
			for (const sd of [1, -1]) for (const y of [yB + 0.02, mid + 0.01]) rivet(c, P, sd * 1.02, y, 0.0165);
		}
		if (kind === 'laced') {
			// five overlapping rows tied with cord
			const n = 5;
			for (let i = 0; i < n; i++) {
				const t = lerp(yB + 0.01, yT - 0.016, i / (n - 1));
				plate(c, P, {
					t,
					W: 1.3 - 0.44 * smooth(0.55, 1, i / (n - 1)),
					Hh: h / n + 0.0085,
					k: 0.0085 + 0.0016 * (n - i),
					dome: 0.003,
					sq: 0.92,
					r: i === n - 1 ? 3 : 0,
					re: i === n - 1 ? 6 : 0,
					nu: 14,
					nv: 3,
					bow: -0.0022,
					cut: i === n - 1 ? neck(0.022) : undefined,
				});
				if (i)
					for (const a of i > 3 ? [-0.6, 0, 0.6] : [-0.95, -0.48, 0, 0.48, 0.95])
						tie(c, P, a, t - h / n - 0.002, { k: 0.015, H: 0.0072 });
			}
			if (back)
				for (let i = 0; i < 4; i++)
					plate(c, P, {
						a: PI,
						t: lerp(yB + 0.012, yT - 0.022, i / 3),
						W: 1.16,
						Hh: h / 4 + 0.008,
						k: 0.008 + 0.0016 * (4 - i),
						dome: 0.002,
						sq: 0.92,
						re: 0,
						nu: 12,
						nv: 3,
					});
		}
		if (kind === 'scout') {
			// a light plate on the heart side over a leather half vest
			const sd = o.side === 'right' ? -1 : 1;
			plate(c, P, {
				t: mid - 0.004,
				W: 1.2,
				Hh: h * 0.96,
				k: 0.006,
				dome: 0.001,
				r: 3,
				re: 6,
				nu: 14,
				nv: 8,
				sq: 0.8,
				th: 0.0036,
				taper: 0.28,
				cut: neck(0.05),
			});
			plate(c, P, {
				a: sd * 0.46,
				t: mid + h * 0.66,
				W: 0.44,
				Hh: h * 0.27,
				k: 0.0125,
				dome: 0.005,
				nu: 10,
				nv: 7,
				sq: 0.5,
				taper: 0.1,
				cut: (x, y) => 0.016 * x * sd,
			});
			plate(c, P, {
				t: mid - h * 0.52,
				W: 0.78,
				Hh: h * 0.26,
				k: 0.011,
				dome: 0.004,
				nu: 14,
				nv: 6,
				sq: 0.6,
				cut: (x, y) => (y > 0 ? 0.01 * y * abs(x) : 0),
			});
			for (const e of [0.26, -0.26])
				rivet(c, P, sd * 0.46 + e, mid + h * 0.66 + e * sd * 0.036, 0.015, 0.0036);
			{
				const Z = spot(c, P, -sd * 0.5, mid + h * 0.62);
				Z.add(q => {
					for (const y of [0.012, 0, -0.012])
						barOf(q, Z, { s0: -0.022, s1: 0.022, y0: y, k: 0.01, t: 0.002, r: 4 });
				});
			}
			if (back)
				plate(c, P, {
					a: PI,
					t: mid - 0.004,
					W: 1.1,
					Hh: h * 0.96,
					k: 0.006,
					dome: 0.001,
					r: 3,
					nu: 12,
					nv: 7,
					sq: 0.8,
					th: 0.0036,
					taper: 0.24,
					cut: neck(0.022),
				});
		}
		if (kind === 'shell') {
			// hard panels with a lit seam between them
			plate(c, P, {
				t: mid + h * 0.43,
				W: 0.98,
				Hh: h * 0.47,
				k: 0.015,
				dome: 0.005,
				nu: 18,
				nv: 8,
				sq: 0.66,
				taper: 0.2,
				cut: both2(neck(0.034), (x, y) => (y < 0 ? 0.012 * y * (1 - abs(x)) : 0)),
			});
			for (let i = 0; i < 3; i++)
				plate(c, P, {
					t: mid - h * 0.36 - i * 0.036,
					W: 0.8 - i * 0.08,
					Hh: 0.0155,
					k: 0.012 - i * 0.0008,
					dome: 0.003,
					r: i === 1 ? 3 : 0,
					re: 3,
					nu: 10,
					nv: 3,
					sq: 0.85,
				});
			{
				const Z = spot(c, P, 0, mid - h * 0.165);
				Z.add(q => {
					slab(q, Z, { W: 0.048, H: 0.003, k0: 0.006, k1: 0.015, r: 4, e: 0.3, nu: 18 });
				});
			}
			plate(c, P, {
				t: mid,
				W: 1.24,
				Hh: h * 0.98,
				k: 0.0055,
				dome: 0,
				r: 2,
				re: 2,
				nu: 14,
				nv: 8,
				sq: 0.8,
				th: 0.0034,
				taper: 0.28,
				cut: neck(0.044),
			});
			if (back) {
				plate(c, P, {
					a: PI,
					t: mid + 0.01,
					W: 0.9,
					Hh: h * 0.9,
					taper: 0.2,
					k: 0.011,
					dome: 0.007,
					nu: 12,
					nv: 7,
					sq: 0.7,
					r: (x, y) => (abs(x) < 0.14 ? 3 : 0),
				});
				for (const y of [0.03, 0, -0.03]) {
					const Z = spot(c, P, PI, mid + 0.012 + y);
					Z.add(q => slab(q, Z, { W: 0.01, H: 0.0036, k0: 0.014, k1: 0.0215, r: 4, nu: 12 }));
				}
			}
		}
		if (kind === 'bone') {
			// curved bars from a breastbone, over a hide panel with a ragged edge
			plate(c, P, {
				t: mid - 0.006,
				W: 1.14,
				Hh: h * 0.98,
				k: 0.0058,
				dome: 0.001,
				r: 3,
				re: 3,
				nu: 14,
				nv: 8,
				sq: 0.5,
				th: 0.0038,
				taper: 0.26,
				cut: neck(0.052),
			});
			for (const sd of [1, -1])
				for (let i = 0; i < 4; i++) {
					const n = 9;
					const y0 = mid + h * 0.44 - i * 0.04;
					const Q = Array.from({ length: n + 1 }, (_, j) => {
						const v = j / n;
						const a = sd * lerp(0.1, 1.02 - i * 0.07, v);
						const y = y0 + 0.01 * sin(v * PI) - 0.024 * v * v;
						const b = P.at(a, y, 0);
						return { a, y, b, r: 0.0078 * (1 - 0.55 * v) };
					});
					c.sheet({
						nu: 8,
						nv: n,
						wrap: 1,
						inn: 0,
						bot: false,
						top: false,
						sg: 0,
						r: 0,
						c: v => P.at(Q[round(v * n)].a, Q[round(v * n)].y, 0.0145),
						w: (p, u, v) => c.wt(Q[round(v * n)].b, 'trunk'),
						P: (u, v) => {
							const q = Q[round(v * n)];
							const e = TAU * u;
							const f = v > 0.99 ? 0.08 : 1;
							return based(P.at(q.a, q.y + q.r * f * sin(e), 0.0145 + q.r * 0.8 * f * cos(e)), q.b);
						},
					});
				}
			{
				const Z = spot(c, P, 0, mid + 0.002);
				Z.add(q => {
					for (let i = 0; i < 5; i++)
						slab(q, Z, {
							y: 0.06 - i * 0.032,
							W: 0.0135 - i * 0.0012,
							H: 0.0125,
							k0: 0.008,
							k1: 0.022 - i * 0.0012,
							r: 0,
							e: 0.7,
							nu: 12,
							dome: 0.002,
						});
				});
			}
			tufts(c, P, v => [lerp(-1.1, 1.1, v), yB + 0.01 + 0.01 * cos(v * PI * 2)], 15, 0.034);
			if (back) {
				plate(c, P, {
					a: PI,
					t: mid - 0.006,
					W: 1.04,
					Hh: h * 0.98,
					k: 0.0058,
					dome: 0.001,
					r: 3,
					re: 3,
					nu: 12,
					nv: 7,
					sq: 0.5,
					th: 0.0038,
					taper: 0.22,
					cut: neck(0.022),
				});
				tufts(c, P, v => [PI + lerp(-1, 1, v), yB + 0.012], 11, 0.032);
			}
		}
		chestStraps(c, m, yT - 0.03, kind === 'knight' ? 0.01 : 0.0075);
		band(c, P, { t: yB + 0.03, w: 0.02, k: 0.0046, r: 3, nu: 40, cinch: 0 });
		return finish(c, 'chestplate', 'trunk', LV.chest, {}, { win: 0.012, hull: 1, crest: 1 });
	};

// shoulders A cap that rides on the upper arm
const cap = (c, m, o) => {
	const q = m.armC(m.sh[0] + 0.02);
	const {
		x0,
		L,
		R0,
		wide = 1.55,
		nu = 16,
		nv = 6,
		dome = 0,
		flare = 0.01,
		r = 0,
		re = 6,
		sq = 0,
		drop = 0,
	} = o;
	const W = m.near(m.sh[0] + 0.035, q[1] + 0.03, q[0], { no: /Hand|LowerArm/ });
	const B = [];
	c.sheet({
		nu,
		nv,
		inn: 'all',
		th: 0.0044,
		solid: 1,
		sg: 0,
		ri: 2,
		r: (u, v) =>
			v > 1 - 1 / nv || u < 1 / nu || u > 1 - 1 / nu ? re : typeof r === 'function' ? r(u, v) : r,
		c: () => [x0 + L * 0.4, q[1] - 0.03, q[0]],
		w: () => W,
		P: (u, v) => {
			const a = lerp(-wide, wide, u);
			const e = dome ? sqrt(1 - (1 - clamp(v / 0.8)) ** 2 * 0.94) : 1;
			const box = sq ? 1 / max(abs(sin(a)), abs(cos(a))) ** sq : 1;
			const r1 = (R0 + flare * v) * e * box;
			const x = x0 + L * v;
			const b = (B[round(u * nu) * 99 + round(v * nv)] ||= (() => {
				const bx = max(x, m.sh[0] + 0.045);
				const rb = m.arm.r(bx, a);
				return [bx, q[1] + rb * cos(a), q[0] + rb * sin(a)];
			})());
			return based([x, q[1] + r1 * cos(a) - drop * v * v, q[0] + r1 * sin(a)], b);
		},
	});
	return { q, W, map: (x, a, k) => [x, q[1] + (R0 + k) * cos(a), q[0] + (R0 + k) * sin(a)] };
};
const shoulders =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const z = 1 + S(o, 'size') * 0.28;
		const sx = m.sh[0];
		const Ra = m.arm.r(sx + 0.06, 0) + 0.01;
		c.half(c => {
			const put = (F, x, a, k, fn) => {
				const p = F.map(x, a, k);
				c.add(q => fn(q, p), F.W, p);
			};
			if (kind === 'knight') {
				for (let i = 2; i >= 1; i--)
					cap(c, m, {
						x0: sx + 0.01 + i * 0.026 * z,
						L: 0.04 * z,
						R0: Ra + 0.004 + (3 - i) * 0.003,
						wide: 1.4,
					});
				const F = cap(c, m, {
					x0: sx - 0.024,
					L: 0.066 * z,
					R0: Ra + 0.015,
					dome: 1,
					wide: 1.6,
					flare: 0.008,
				});
				put(F, sx + 0.016, 0, 0.006, (q, p) =>
					q.blob(p, [0.0085, 0.0055, 0.0085], { nu: 12, nv: 6, soft: 1, col: R(5) }),
				);
			}
			if (kind === 'laced') {
				const F = cap(c, m, {
					x0: sx - 0.018,
					L: 0.034 * z,
					R0: Ra + 0.012,
					wide: 1.05,
					dome: 1,
					r: 3,
					sq: 0.3,
				});
				for (let i = 0; i < 4; i++) {
					cap(c, m, {
						x0: sx + 0.012 + i * 0.0265 * z,
						L: 0.031 * z,
						R0: Ra + 0.0135 - i * 0.0004,
						wide: 0.98,
						sq: 0.45,
						flare: 0.0036,
						re: 0,
						r: 0,
						nu: 10,
						nv: 2,
					});
					for (const a of [-0.62, 0, 0.62])
						put(F, sx + 0.016 + i * 0.0265 * z, a, 0.0055, (q, p) =>
							q.blob(p, [0.0072, 0.0026, 0.0038], { nu: 8, nv: 5, soft: 1, col: R(4) }),
						);
				}
			}
			if (kind === 'scout') {
				const F = cap(c, m, {
					x0: sx - 0.01,
					L: 0.064 * z,
					R0: Ra + 0.009,
					dome: 1,
					wide: 1.22,
					flare: 0.004,
				});
				for (const a of [-0.7, 0.7])
					put(F, sx + 0.034, a, 0.008, (q, p) =>
						q.blob(p, [0.0042, 0.0036, 0.0042], { nu: 8, nv: 5, soft: 1, col: R(5) }),
					);
				band(c, ARMAT(m), { t: sx + 0.08, w: 0.016, k: 0.0044, r: 3, nu: 20, cinch: 0 });
			}
			if (kind === 'shell') {
				cap(c, m, {
					x0: sx + 0.034 * z,
					L: 0.05 * z,
					R0: Ra + 0.008,
					wide: 1.2,
					sq: 0.5,
					r: 3,
					re: 3,
					flare: 0.004,
				});
				const F = cap(c, m, {
					x0: sx - 0.024,
					L: 0.072 * z,
					R0: Ra + 0.016,
					dome: 1,
					wide: 1.36,
					sq: 0.55,
					flare: 0.006,
					r: (u, v) => (abs(u - 0.5) < 0.1 && v > 0.35 ? 3 : 0),
				});
				for (const a of [-0.62, 0.62])
					put(F, sx + 0.03, a, 0.0125, (q, p) =>
						q.blob(p, [0.017 * z, 0.003, 0.0036], { e: 0.5, nu: 10, nv: 6, soft: 1, col: R(4) }),
					);
			}
			if (kind === 'bone') {
				const F = cap(c, m, {
					x0: sx - 0.018,
					L: 0.07 * z,
					R0: Ra + 0.01,
					dome: 1,
					wide: 1.46,
					r: 3,
					re: 3,
					flare: 0.006,
				});
				const P = ARMAT(m);
				for (const [x, a, l] of [
					[0.004, -0.1, 0.052],
					[0.028, 0.42, 0.04],
					[0.03, -0.62, 0.036],
				]) {
					const p = F.map(sx + x, a, 0.004);
					const d = norm([0.3, cos(a), sin(a)]);
					const s = norm([-d[1], d[0], 0]);
					const e = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
					c.add(
						q =>
							q.grid(
								(u, v) => {
									const f = (1 - v ** 1.25) * 0.0125 * z;
									const t = TAU * u;
									return [0, 1, 2].map(
										i =>
											p[i] +
											d[i] * l * z * v +
											(i === 0 ? 0.016 * v * v : 0) +
											(s[i] * cos(t) + e[i] * sin(t)) * f,
									);
								},
								9,
								5,
								{ raw: 1, soft: 1, col: R(0) },
							),
						F.W,
						p,
					);
				}
				for (let i = 0; i < 9; i++) {
					const a = lerp(-1.36, 1.36, i / 8);
					const p = F.map(sx + 0.05 * z, a, 0.0045);
					c.add(
						q =>
							q.grid(
								(u, v) => {
									const f = 1 - v ** 1.6;
									const t = TAU * u;
									return [
										p[0] + 0.034 * v,
										p[1] + (0.005 * f * cos(t) - 0.006 * v * v) * cos(a) - 0.0095 * f * sin(t) * sin(a),
										p[2] + 0.005 * f * cos(t) * sin(a) + 0.0095 * f * sin(t) * cos(a),
									];
								},
								7,
								4,
								{ raw: 1, soft: 1, col: R(i % 3 ? 3 : 6) },
							),
						F.W,
						p,
					);
				}
			}
		});
		return finish(c, 'shoulderplate', 'arm', LV.shoulder, { side: o.side || 'both' }, { win: 0.01, hull: 1 });
	};

function limb(c, P, kind, t0, t1, face, dir, z) {
	const mid = (t0 + t1) / 2;
	const h = abs(t1 - t0) / 2;
	const up = dir > 0 ? t1 : t0;
	const lo = dir > 0 ? t0 : t1;
	const s = 0.03;
	const at = f => lerp(lo, up, f);
	const strap = f => {
		const w = 0.016;
		band(c, P, { t: at(f), w, k: 0.004, r: 3, nu: 22 });
		buckleOn(c, P, face + PI - 0.5, at(f), w, { k: 0.004, r: 3, lite: 1 });
	};
	if (kind === 'knight') {
		plate(c, P, { a: face, t: mid, W: 1.72, Hh: h, k: 0.0075, dome: 0.005, ridge: 0.005, nu: 14, nv: 7, s });
		plate(c, P, {
			a: face,
			t: at(0.94),
			W: 1.15,
			Hh: h * 0.26,
			k: 0.0135,
			dome: 0.008,
			nu: 10,
			nv: 5,
			s,
			sq: 0.3,
		});
		for (const f of [0.22, 0.6]) strap(f);
	}
	if (kind === 'laced') {
		for (const [a, W] of [
			[face, 0.36],
			[face - 0.86, 0.36],
			[face + 0.86, 0.36],
		])
			plate(c, P, {
				a,
				t: mid,
				W,
				Hh: h * (a === face ? 1 : 0.9),
				k: 0.0078,
				dome: 0.0026,
				sq: 0.8,
				nu: 5,
				nv: 6,
				re: 6,
				s,
			});
		for (const f of [0.16, 0.5, 0.84]) {
			band(c, P, { t: at(f), w: 0.0085, k: 0.0125, r: 4, nu: 22, cinch: 0 });
		}
		for (const f of [0.16, 0.84]) c.bands.push([[P.at(face, at(f), 0)], 0.012]);
	}
	if (kind === 'scout') {
		plate(c, P, { a: face, t: mid, W: 1.05, Hh: h * 0.94, k: 0.007, dome: 0.006, nu: 10, nv: 7, sq: 0.3, s });
		for (const f of [0.2, 0.52, 0.84]) strap(f);
	}
	if (kind === 'shell') {
		plate(c, P, {
			a: face,
			t: at(0.36),
			W: 1.36,
			Hh: h * 0.6,
			k: 0.0085,
			dome: 0.0055,
			nu: 11,
			nv: 6,
			sq: 0.75,
			s,
		});
		plate(c, P, {
			a: face,
			t: at(0.86),
			W: 1.18,
			Hh: h * 0.34,
			k: 0.013,
			dome: 0.007,
			nu: 10,
			nv: 5,
			sq: 0.7,
			r: 3,
			re: 0,
			s,
		});
		band(c, P, { t: at(0.68), w: 0.01, k: 0.007, r: 4, nu: 24 });
		band(c, P, { t: at(0.12), w: 0.022, k: 0.0055, r: 2, nu: 22 });
	}
	if (kind === 'bone') {
		band(c, P, { t: mid, w: h * 1.7, k: 0.0052, r: 3, nu: 22, nv: 5, th: 0.0034 });
		for (const a of [face - 0.62, face, face + 0.62]) {
			const Z = spot(c, P, a, mid);
			Z.add(q =>
				q.grid(
					(u, v) => {
						const e = TAU * u;
						const f = sin(PI * clamp(v, 0.04, 0.96)) ** 0.45;
						return P.at(
							a + (0.0092 * z * f * sin(e)) / (P.r(a, mid) + 0.01),
							lerp(t0, t1, 0.08 + 0.84 * v),
							0.0125 + 0.0062 * f * cos(e),
						);
					},
					8,
					7,
					{ raw: 1, soft: 1, col: R(0) },
				),
			);
		}
		for (const f of [0.24, 0.76]) band(c, P, { t: at(f), w: 0.0075, k: 0.018, r: 6, nu: 22, cinch: 0 });
	}
}
const arms =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const L = S(o, 'len');
		c.half(c => {
			limb(
				c,
				ARMAT(m),
				kind,
				lerp(m.sh[0], m.wr[0], 0.62 - L * 0.06),
				lerp(m.sh[0], m.wr[0], 0.955),
				0.2,
				-1,
				1,
			);
			if (kind === 'bone') {
				const P = ARMAT(m);
				const t = lerp(m.sh[0], m.wr[0], 0.64 - L * 0.06);
				for (let i = 0; i < 9; i++) {
					const a = (i / 9) * TAU;
					const b = P.at(a, t, 0);
					const Z = { map: (s, y, k) => P.at(a + s / (P.r(a, t) + 0.006), t - 0.004 + y, k) };
					c.add(
						q =>
							q.grid(
								(u, v) => {
									const f = 1 - v ** 1.6;
									const e = TAU * u;
									return Z.map(
										0.0085 * f * sin(e),
										-0.004 - 0.026 * v,
										0.008 + 0.007 * sin(v * PI * 0.9) + 0.0046 * f * cos(e),
									);
								},
								7,
								4,
								{ raw: 1, soft: 1, col: R(i % 3 ? 3 : 6) },
							),
						c.wt(b, 'arm'),
						b,
					);
				}
			}
		});
		return finish(
			c,
			'armplate',
			'arm',
			LV.arm,
			{ side: o.side || 'both' },
			{ win: 0.01, hull: 1, gap: 0.008 },
		);
	};
const shins =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = LEGAT(m);
		const y = f => lerp(m.an[1], m.kn[1], f);
		const L = S(o, 'len') * 0.08;
		c.half(c => {
			limb(c, P, kind, y(0.24), y(0.9 + L), 0, 1, 1.25);
			if (kind === 'bone') tufts(c, P, v => [v * TAU, y(0.93 + L)], 13, 0.04);
		});
		snug(c, (m.kn[1] - m.an[1]) * (kind === 'bone' ? 0.34 : 0.2));
		return finish(
			c,
			'shinplate',
			'leg',
			LV.shin,
			{ side: o.side || 'both' },
			{ win: 0.01, hull: 1, gap: 0.01 },
		);
	};

const waist =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const y0 = m.waist - 0.01 + S(o, 'height') * 0.03;
		const w = 0.034;
		const len = (m.crotch - m.kn[1]) * (0.62 + S(o, 'len') * 0.26);
		const leg = (sd, f) => [
			[H((sd > 0 ? 'L' : 'R') + '_UpperLeg'), f],
			[H('C_Hips'), 1 - f],
		];
		const skirt = (a, W, L, more = {}) => {
			const sd = sign(sin(a)) || 1;
			const mid = abs(sin(a)) < 0.2;
			const n = more.n || 1;
			const hh = L / n / 2;
			for (let i = n - 1; i >= 0; i--)
				plate(c, P, {
					a,
					t: y0 - 0.012 - hh * (2 * i + 1),
					W: W * (1 + 0.05 * i),
					Hh: hh * (n > 1 ? 1.2 : 1),
					k: 0.011 + 0.0052 * i + (more.k || 0),
					dome: more.dome ?? 0.005,
					sq: more.sq ?? 0.6,
					nu: more.nu || 8,
					nv: n > 1 ? 4 : 6,
					r: n > 1 ? (x, y) => (y < -0.5 ? (more.re ?? 6) : (more.r ?? 0)) : (more.r ?? 0),
					re: n > 1 ? null : (more.re ?? 6),
					ridge: more.ridge || 0,
					cut: more.cut,
					w: mid ? leg(1, 0) : leg(sd, lerp(0.3, 0.72, (i + 1) / n)),
				});
		};
		band(c, P, { t: y0, w, k: 0.0085, th: 0.005, r: 3, nu: 46, edge: 6, cinch: 0 });
		if (kind === 'knight') {
			for (const sd of [1, -1]) {
				skirt(sd * 0.56, 0.4, len, { n: 3 });
				skirt(sd * 1.5, 0.42, len * 0.86, { n: 3 });
			}
			const Z = spot(c, P, 0, y0);
			Z.add(q => {
				slab(q, Z, { W: 0.024, H: 0.021, k0: 0.01, k1: 0.021, r: 5, e: 0.6, nu: 16, dome: 0.002 });
				slab(q, Z, { W: 0.01, H: 0.01, k0: 0.02, k1: 0.0265, r: 4, e: 1, nu: 12 });
			});
		}
		if (kind === 'laced') {
			for (const a of [-1.62, -0.62, 0.62, 1.62, PI]) {
				skirt(a, 0.36, len * (a === PI ? 0.8 : 0.92), { n: 4, sq: 0.92, dome: 0.0024, re: 0, nu: 6 });
				for (let i = 1; i < 4; i++)
					for (const e of [-0.2, 0.2]) {
						const t = y0 - 0.012 - ((len * (a === PI ? 0.8 : 0.92)) / 4) * i;
						const sd = sign(sin(a)) || 1;
						const b = P.at(a + e, t, 0);
						const Z = { map: (s, y, k) => P.at(a + e + s / (P.r(a, t) + 0.01), t + y, k) };
						c.add(
							q =>
								slab(q, Z, {
									W: 0.004,
									H: 0.0075,
									k0: 0.014 + 0.005 * i,
									k1: 0.0195 + 0.005 * i,
									r: 4,
									nu: 8,
								}),
							a === PI ? leg(1, 0) : leg(sd, lerp(0.3, 0.72, i / 4)),
							b,
						);
					}
			}
			const Z = spot(c, P, 0, y0);
			Z.add(q => {
				for (const e of [1, -1])
					slab(q, Z, {
						s: e * 0.013,
						W: 0.0135,
						H: 0.0075,
						k0: 0.012,
						k1: 0.02,
						rot: e * 0.5,
						r: 4,
						e: 0.7,
						nu: 12,
					});
				slab(q, Z, { W: 0.007, H: 0.0085, k0: 0.014, k1: 0.0235, r: 4, e: 0.7, nu: 12 });
			});
		}
		if (kind === 'scout') {
			const sd = o.side === 'right' ? -1 : 1;
			skirt(sd * 1.45, 0.46, len * 0.95, { n: 2, sq: 0.35 });
			skirt(-sd * 1.45, 0.3, len * 0.55, { sq: 0.4, r: 3 });
			buckleOn(c, P, 0, y0, w, { k: 0.0085, r: 3 });
		}
		if (kind === 'shell') {
			for (const sd of [1, -1]) {
				skirt(sd * 1.42, 0.44, len * 0.92, {
					sq: 0.75,
					dome: 0.0085,
					k: 0.003,
					cut: (x, y) => (y < 0 ? 0.02 * y * -x * sd : 0),
				});
				skirt(sd * 0.62, 0.26, len * 0.62, { sq: 0.75, r: 3, re: 3 });
				const b = P.at(sd * 1.42, y0 - 0.075, 0);
				const Z = { map: (s, y, k) => P.at(sd * 1.42 + s / (P.r(sd * 1.42, y0) + 0.02), y0 - 0.075 + y, k) };
				c.add(q => slab(q, Z, { W: 0.023, H: 0.004, k0: 0.018, k1: 0.0275, r: 4, nu: 12 }), leg(sd, 0.72), b);
			}
			skirt(PI, 0.52, len * 0.5, { sq: 0.7, r: 3, re: 3 });
			const Z = spot(c, P, 0, y0);
			Z.add(q => {
				slab(q, Z, { W: 0.026, H: 0.019, k0: 0.01, k1: 0.022, r: 0, e: 0.35, nu: 14 });
				slab(q, Z, { W: 0.015, H: 0.006, k0: 0.02, k1: 0.0245, r: 4, e: 0.4, nu: 12 });
			});
		}
		if (kind === 'bone') {
			for (const [a, f] of [
				[-1.55, 1],
				[-0.72, 0.8],
				[0.72, 0.8],
				[1.55, 1],
				[PI - 0.6, 0.85],
				[PI + 0.6, 0.85],
			])
				skirt(a, 0.4, len * f, {
					sq: 0.3,
					r: 3,
					re: 3,
					dome: 0.002,
					cut: (x, y) => (y < 0 ? 0.018 * y * (1 - abs(x)) + 0.006 * sin(x * 9) : 0),
				});
			for (let i = 0; i < 7; i++) {
				const a = lerp(-1.25, 1.25, i / 6);
				const Z = spot(c, P, a, y0 - 0.012);
				Z.add(q =>
					q.grid(
						(u, v) => {
							const e = TAU * u;
							const f = 1 - v ** 1.8;
							return Z.map(
								0.0078 * f * sin(e),
								-0.04 * (1 - (0.25 * abs(i - 3)) / 3) * v,
								0.02 + 0.006 * f * cos(e),
							);
						},
						8,
						5,
						{ raw: 1, soft: 1, col: R(0) },
					),
				);
			}
		}
		return finish(
			c,
			'waistplate',
			'trunk',
			LV.waist,
			{},
			{ win: 0.012, hull: 1, fall: 0.1, loose: 1, ring: { k: 0.005, up: 1 }, cinch: [y0, w / 2] },
		);
	};

// folk, tech, work, floating
const near3 = (m, p, no = /Hand|LowerArm|Foot/, s = 0.034) => m.near(p[0], p[1], p[2], { no, s });
const flat = (c, P, a, t, w) => {
	const b = P.at(a, t, 0);
	const n = [sin(a), 0, cos(a)];
	const x = [cos(a), 0, -sin(a)];
	w ||= c.wt(b, P.reg);
	return {
		b,
		n,
		w,
		map: (s, y, k) => [b[0] + x[0] * s + n[0] * k, b[1] + y, b[2] + x[2] * s + n[2] * k],
		add: (fn, wt) => c.add(fn, wt || w, b),
	};
};
const disc = (q, Z, rr, k0, k1, r, o = {}) =>
	q.grid(
		(u, v) => {
			const [f, k] = [
				[0, k1 + (o.dome || 0)],
				[0.84, k1 + (o.dome || 0) * 0.3],
				[1, k1 - 0.001],
				[1, k0],
			][round(v * 3)];
			const a = TAU * u;
			return Z.map((o.s || 0) + rr * f * sin(a), (o.y || 0) + rr * f * cos(a), k);
		},
		o.nu || 16,
		3,
		{ raw: 1, soft: 1, col: R(r) },
	);
const turned = (q, Z, rows, o = {}) => {
	const n = rows.length - 1;
	const { s = 0, y = 0, k = 0, nu = 12, rot = 0 } = o;
	const cr = cos(rot);
	const sr = sin(rot);
	q.grid(
		(u, v) => {
			const [r, h] = rows[round(v * n)];
			const a = TAU * u;
			const x = r * sin(a);
			return Z.map(s + x * cr - h * sr, y + x * sr + h * cr, k + r * cos(a));
		},
		nu,
		n,
		{ raw: 1, soft: 1, col: (u, v) => R(rows[min(n, floor(v * n + 0.001))][2] ?? 0) },
	);
};
const joint1 = (id, parent, a, e, n, o = {}) => ({
	id,
	addBones: [
		{ id, at: a, parent },
		{ id: id + '_end', at: e, parent: id },
	],
	springs: [
		{
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: o.hz || 2.2,
			damp: 0.64,
			bend: o.bend ?? 0.28,
			ride: { follow: 0.96, firm: 2.4, carry: 0.35 },
			sag: 0,
			flare: 0,
			wall: [n, 0.003],
		},
	],
});
const joined = l => ({ addBones: l.flatMap(h => h.addBones), springs: l.flatMap(h => h.springs) });
// Things laid in a row round the body, each one stiff. fn(q, Z, i)
const row = (c, P, path, n, fn, w) => {
	for (let i = 0; i < n; i++) {
		const [a, t] = path((i + 0.5) / n, i);
		const Z = spot(c, P, a, t);
		if (w) c.add(q => fn(q, Z, i), w(P.at(a, t, 0)), P.at(a, t, 0));
		else Z.add(q => fn(q, Z, i));
	}
};

// folk
const ropeBelt = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = o.side === 'right' ? -1 : 1;
	const y0 = m.waist - 0.004 + S(o, 'height') * 0.03;
	const N = o.count === '2' ? 2 : 1;
	const rad = 0.0088;
	const hs = [];
	for (let k = 0; k < N; k++) {
		const n = 60;
		const y = y0 - k * 0.019;
		const B = [];
		c.sheet({
			nu: 8,
			nv: n,
			wrap: 1,
			inn: 0,
			bot: false,
			top: false,
			sg: 0,
			r: (u, v) => ((floor(u * 8) + round(v * n)) % 8 < 1 ? 7 : 0),
			c: v => P.at(TAU * v, y, 0.0105),
			w: (p, u, v) => c.wt(B[round(v * n) % n], 'trunk'),
			P: (u, v) => {
				const i = round(v * n) % n;
				const a = (TAU * i) / n;
				const b = (B[i] ||= P.at(a, y - 0.006 * sin(a * sd), 0));
				const e = TAU * u;
				const r = rad * (1 + 0.22 * cos(2 * e - a * 24));
				return based(P.at(a, y - 0.006 * sin(a * sd) + r * sin(e), 0.0105 + r * cos(e)), b);
			},
		});
	}
	const aK = sd * 0.62;
	const Z = flat(c, P, aK, y0 - 0.006);
	Z.add(q => {
		q.grid(
			(u, v) => {
				const e = PI * (v - 0.5);
				const a = TAU * u;
				return Z.map(0.0165 * cos(e) * sin(a), 0.017 * sin(e), 0.016 + 0.0125 * cos(e) * cos(a));
			},
			12,
			7,
			{ raw: 1, soft: 1, col: R(0) },
		);
	});
	for (const [i, L] of [
		[0, 0.2],
		[1, 0.165],
	]) {
		const l = L * (1 + S(o, 'len') * 0.5);
		const x = i ? 0.02 : -0.006;
		const h = joint1(
			'rope' + i,
			H((sd > 0 ? 'L' : 'R') + '_UpperLeg'),
			Z.map(x * 0.4, -0.01, 0.012),
			Z.map(x, -l, 0.014),
			Z.n,
			{ bend: 0.24 },
		);
		hs.push(h);
		Z.add(
			q => {
				q.grid(
					(u, v) => {
						const e = TAU * u;
						const r = 0.0062 * (1 + 0.2 * cos(2 * e - v * 40));
						return Z.map(x * (0.4 + 0.6 * v) + r * sin(e), -0.01 - (l - 0.034) * v, 0.0135 + r * cos(e));
					},
					7,
					22,
					{ raw: 1, soft: 1, col: R(0) },
				);
				turned(
					q,
					Z,
					[
						[0, 0, 4],
						[0.0085, -0.001, 4],
						[0.0085, -0.009, 4],
						[0.007, -0.011, 0],
						[0.0125, -0.034, 0],
						[0, -0.034, 0],
					],
					{ s: x, y: -(l - 0.038), k: 0.0135, nu: 9 },
				);
			},
			[[h.id, 1]],
		);
	}
	return finish(
		c,
		'folk',
		'trunk',
		LV.waist + 0.02,
		{},
		{
			win: 0.01,
			hull: 1,
			pinned: 1,
			loose: 1,
			ring: { k: 0.0095, th: 0.013, cord: 0.0085 },
			girth: [y0, 0.01],
			...joined(hs),
		},
	);
};
// Front and back panels over the shoulders, a shorter one on top of a longer one
const tabard = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const fl = 1 + S(o, 'size') * 0.4;
	const L = S(o, 'len');
	const yT = m.sh[1] - 0.016;
	const all = [];
	for (const [bk, tag] of [
		[0, 'f'],
		[PI, 'b'],
	]) {
		const at = f => lerp(m.crotch, m.kn[1], clamp(f + L * 0.3, 0, 1.25));
		const y1 = at(0.78);
		const yS = at(0.3);
		const y2 = lerp(m.waist, yT, 0.1);
		const W0 = 0.62 * fl;
		const sw = sway(m, 'tabard' + tag, {
			n: 3,
			y1,
			a0: bk - W0,
			a1: bk + W0,
			free: 0.5,
			mid: 0.13,
			rad: (a, y) => P.at(a, y, 0.012),
		});
		all.push(sw.more);
		// one cloth with a step in it: [height, lift, colour of the row above]
		const mid = (a, b, n, k, r) => Array.from({ length: n }, (_, e) => [lerp(a, b, (e + 1) / (n + 1)), k, r]);
		const rows = [
			[y1, 0.007, 6],
			[y1 + 0.016, 0.007, 0],
			...mid(y1 + 0.016, yS, 2, 0.007, 0),
			[yS + 0.003, 0.007, 6],
			[yS, 0.0165, 6],
			[yS + 0.014, 0.017, 3],
			[yS + 0.034, 0.0165, 4],
			[yS + 0.042, 0.0165, 3],
			...mid(yS + 0.042, y2, 3, 0.015, 3),
			[y2, 0.0135, 3],
			[y2 + 0.003, 0.007, 0],
			...mid(y2, yT, 3, 0.007, 0),
			[yT - 0.016, 0.007, 6],
			[yT, 0.007, 6],
		];
		const nv = rows.length - 1;
		const nu = 8;
		c.sheet({
			nu,
			nv,
			inn: 'all',
			solid: 1,
			th: 0.0028,
			sg: 0,
			ri: 2,
			r: (u, v) => (u < 1 / nu || u > 1 - 1 / nu ? 6 : rows[min(nv - 1, floor(v * nv))][2]),
			c: v => P.mid(rows[round(v * nv)][0]),
			w: p => (p[1] < m.waist + 0.02 ? sw.w(p) : null),
			P: (u, v) => {
				const cu = round(u * nu);
				const x = cu === 1 ? -0.93 : cu === nu - 1 ? 0.93 : u * 2 - 1;
				const q = rows[round(v * nv)];
				const dn = clamp((yT - q[0]) / (yT - y1));
				const low = smooth(m.waist, y1, q[0]);
				const y =
					q[0] -
					0.026 * (1 - abs(x)) * (q[0] < y2 - 0.02 ? low : 0) -
					(bk ? 0.022 : 0.052) * (1 - min(1, abs(x) * 1.7)) ** 0.8 * smooth(y2 + 0.05, yT, q[0]);
				const a = bk + x * min(1.2, (0.15 * fl) / P.r(bk, y));
				return based(P.at(a, y, q[1] + (0.004 + 0.012 * dn) * dn), P.at(a, y, 0));
			},
		});
	}
	for (const sd of [1, -1])
		ribbon(c, shoulderPath(m, sd * 0.092, yT - 0.02, sd * 0.094, sd * 0.086, yT - 0.02, 6), {
			w: 0.046,
			k: 0.0072,
			th: 0.003,
			r: 0,
			edge: 6,
			nu: 20,
		});
	return finish(
		c,
		'folk',
		'trunk',
		LV.chest + 0.1,
		{},
		{ win: 0.01, hull: 1, fall: 0.08, crest: 1, loose: 1, cinch: [m.waist, 0.01], ...joined(all) },
	);
};
// A collar of blades lying out over the shoulders, in two rows. kind: feather | leaf
const bladeCollar =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const z = 1 + S(o, 'size') * 0.35;
		const F = m.trunk;
		const root = a => {
			let r0 = 9;
			for (let y = m.nk[1]; y < m.nk[1] + 0.05; y += 0.004) r0 = min(r0, F.r(y, a));
			let y = m.nk[1] + 0.045;
			while (y > m.sh[1] - 0.03 && F.r(y, a) < r0 + 0.012) y -= 0.002;
			return y;
		};
		const rows =
			kind === 'feather'
				? [
						[22, 0.088, 0.0145, 0.004, 0],
						[18, 0.06, 0.013, 0.0095, 0.5],
					]
				: [
						[16, 0.078, 0.0185, 0.004, 0],
						[13, 0.052, 0.016, 0.009, 0.5],
					];
		for (const [n, L, wd, k0, off] of rows)
			for (let i = 0; i < n; i++) {
				const a = ((i + off) / n) * TAU;
				const y0 = root(a) - 0.004;
				const len = L * z * (1 + 0.1 * sin(i * 2.7));
				const G = [];
				const D = v => {
					let y = y0;
					let d = 0;
					let q = P.at(a, y, 0);
					while (d < len * v) {
						const e = P.at(a, y - 0.003, 0);
						const s = hypot(...sub(e, q));
						y -= 0.003;
						d += s;
						q = e;
						if (y < m.uc[1] - 0.1) break;
					}
					return y;
				};
				const nv = 6;
				const Y = Array.from({ length: nv + 1 }, (_, j) => D(j / nv));
				c.sheet({
					nu: 2,
					nv,
					inn: 0,
					solid: 1,
					th: 0.002,
					sg: 0,
					r: (u, v) => (v > 0.72 ? 6 : off ? 3 : 0),
					ri: 2,
					c: () => P.mid(y0 - 0.02),
					w: (p, u, v) => {
						const b = G[round(v * nv)];
						return (b.w ||= m.near(b[0], b[1], b[2], { no: /Hand|LowerArm|Hips|Leg/, s: 0.034 }));
					},
					P: (u, v) => {
						const x = u * 2 - 1;
						const j = round(v * nv);
						const y = Y[j];
						const b = (G[j] ||= P.at(a, y, 0));
						const w1 =
							wd *
							z *
							(kind === 'feather'
								? sin(PI * clamp(v * 0.86 + 0.13)) ** 0.55
								: sin(PI * clamp(v * 0.92 + 0.07)) ** 0.85);
						const s = (x * w1) / (P.r(a, y) + 0.012);
						return based(P.at(a + s, y, k0 + 0.003 * (1 - abs(x)) + 0.01 * v * v), b);
					},
				});
			}
		band(c, P, {
			t: m.nk[1] + 0.012,
			w: 0.016,
			k: 0.0062,
			r: 3,
			nu: 32,
			cinch: 0,
			tilt: a => -0.012 * cos(a),
		});
		{
			const Z = flat(c, P, 0, m.nk[1] - 0.006);
			Z.add(q => disc(q, Z, 0.0105, 0.006, 0.0165, 4, { dome: 0.002 }));
		}
		return finish(c, 'folk', 'trunk', LV.shoulder + 0.04, {}, { win: 0.008, least: 1 });
	};
// A string of small things hung in loops from the belt line. kind: bone | shell
const garland =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const y0 = m.waist - 0.012 + S(o, 'height') * 0.03;
		const sag = 0.04 * (1 + S(o, 'len') * 0.6);
		const loops = 5;
		const n = loops * 5;
		const at = v => {
			const f = v * loops;
			const u = f - floor(f);
			return [TAU * v + PI / loops, y0 - sag * 4 * u * (1 - u)];
		};
		const w = b => near3(m, b);
		{
			const B = [];
			const N = 90;
			c.sheet({
				nu: 4,
				nv: N,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				r: 3,
				c: v => {
					const [a, t] = at(v);
					return P.at(a, t, 0.0085);
				},
				w: (p, u, v) => {
					const b = B[round(v * N) % N];
					return (b.w ||= w(b));
				},
				P: (u, v) => {
					const i = round(v * N) % N;
					const [a, t] = at(i / N);
					const b = (B[i] ||= P.at(a, t, 0));
					const e = TAU * u;
					return based(P.at(a, t + 0.0018 * sin(e), 0.0085 + 0.0018 * cos(e)), b);
				},
			});
		}
		row(
			c,
			P,
			v => at(v),
			n,
			(q, Z, i) => {
				if (kind === 'shell') {
					if (i % 2) disc(q, Z, 0.0046, 0.004, 0.0125, 4, { nu: 8, dome: 0.001 });
					else
						q.grid(
							(u, v) => {
								const a = lerp(-1.25, 1.25, u);
								const r = 0.0185 * v * (1 + 0.07 * cos(u * 6 * TAU));
								return Z.map(
									r * sin(a),
									-0.002 - r * cos(a),
									0.0085 + 0.008 * sin(v * PI * 0.8) + 0.001 * cos(u * 6 * TAU) * v,
								);
							},
							18,
							4,
							{ raw: 1, soft: 1, open: 1, flip: true, col: (u, v) => R(v > 0.7 ? 6 : 0) },
						);
				} else if (i % 2)
					turned(
						q,
						Z,
						[
							[0, 0.006, 4],
							[0.005, 0.003, 4],
							[0.005, -0.003, 4],
							[0, -0.006, 4],
						],
						{ k: 0.0095, nu: 7 },
					);
				else
					turned(
						q,
						Z,
						[
							[0, 0.004, 0],
							[0.0062, 0, 0],
							[0.0036, -0.008, 0],
							[0.0034, -0.024, 0],
							[0.006, -0.031, 0],
							[0, -0.036, 0],
						],
						{ k: 0.0105, nu: 7, rot: 0.12 * sin(i * 3) },
					);
			},
			w,
		);
		band(c, P, { t: y0 + 0.004, w: 0.011, k: 0.0062, r: 3, nu: 40, cinch: 0 });
		return finish(
			c,
			'folk',
			'trunk',
			LV.waist + 0.01,
			{},
			{ win: 0.008, hull: 1, fall: 0.1, ring: { k: 0.005, cord: 0.007 }, cinch: [y0, 0.008] },
		);
	};
const wrapArms = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const t0 = lerp(m.sh[0], m.wr[0], 0.6 - S(o, 'len') * 0.08);
	const t1 = lerp(m.sh[0], m.wr[0], 0.97);
	const n = 5;
	c.half(c => {
		for (let i = 0; i < n; i++)
			band(c, P, {
				t: lerp(t0 + 0.014, t1 - 0.014, i / (n - 1)),
				w: ((t1 - t0) / n) * 1.32,
				k: 0.0046 + (i % 2) * 0.0014,
				th: 0.0026,
				r: i % 2 ? 7 : 0,
				nu: 22,
				tilt: a => (i % 2 ? 1 : -1) * 0.0045 * sin(a),
			});
		for (const d of [1, -1]) {
			const N = 40;
			const B = [];
			c.sheet({
				nu: 5,
				nv: N,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				r: 4,
				c: v => P.at(d * v * TAU * 2 + 0.4, lerp(t0 + 0.01, t1 - 0.01, v), 0.0095),
				w: (p, u, v) => c.wt(B[round(v * N)], 'arm'),
				P: (u, v) => {
					const i = round(v * N);
					const a = d * v * TAU * 2 + 0.4;
					const t = lerp(t0 + 0.01, t1 - 0.01, v);
					const b = (B[i] ||= P.at(a, t, 0));
					const e = TAU * u;
					return based(P.at(a, t + 0.0026 * sin(e), 0.01 + 0.002 * cos(e)), b);
				},
			});
		}
	});
	return finish(c, 'folk', 'arm', LV.arm, { side: o.side || 'both' }, { win: 0.01, hull: 1, gap: 0.008 });
};
const furCuffs =
	leg =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = leg ? LEGAT(m) : ARMAT(m);
		const z = 1 + S(o, 'size') * 0.35;
		const t = leg
			? lerp(m.an[1], m.kn[1], 0.2 + S(o, 'height') * 0.12)
			: lerp(m.sh[0], m.wr[0], 0.9 + S(o, 'height') * 0.06);
		const dir = leg ? -1 : 1;
		const wd = 0.052 * z;
		c.half(c => {
			band(c, P, {
				t,
				w: wd,
				k: 0.011 * z,
				th: 0.006,
				r: 0,
				nu: 22,
				nv: 5,
				fold: (a, e) => 0.007 * z * sin(clamp(e, 0.04, 0.96) * PI) ** 0.6,
			});
			for (const [ro, n] of [
				[0, 15],
				[1, 15],
			])
				for (let i = 0; i < n; i++) {
					const a = ((i + ro * 0.5) / n) * TAU;
					const t0 = t + dir * (ro ? -0.012 : 0.008) * z;
					const b = P.at(a, t0, 0);
					const Z = { map: (s, y, k) => P.at(a + s / (P.r(a, t0) + 0.014), t0 + y * dir, k) };
					c.add(
						q =>
							q.grid(
								(u, v) => {
									const f = 1 - v ** 1.7;
									const e = TAU * u;
									return Z.map(
										0.0098 * z * f * sin(e) + 0.003 * sin(i * 2.1) * v,
										0.034 * z * v,
										(0.0165 + 0.006 * sin(v * PI * 0.85)) * z + 0.005 * z * f * cos(e),
									);
								},
								6,
								4,
								{ raw: 1, soft: 1, col: R((i + ro) % 4 ? 0 : 6) },
							),
						c.wt(b, P.reg),
						b,
					);
				}
		});
		return finish(
			c,
			'folk',
			P.reg,
			leg ? LV.shin + 0.04 : LV.arm + 0.02,
			{ side: o.side || 'both' },
			{ win: 0.014, hull: 1, gap: 0.008 },
		);
	};

// tech
const chestCore = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.35;
	const y = m.uc[1] - 0.018 + S(o, 'height') * 0.03;
	const Z = flat(c, P, 0, y);
	Z.add(q => {
		disc(q, Z, 0.036 * z, 0.002, 0.012, 3, { nu: 20 });
		frameOf(q, Z, { W: 0.0285 * z, H: 0.0285 * z, k: 0.013, t: 0.004, e: 1, nu: 22, nv: 6 });
		disc(q, Z, 0.0205 * z, 0.01, 0.0165, 4, { nu: 18, dome: 0.004 });
		for (let i = 0; i < 3; i++) {
			const a = (i / 3) * TAU + PI;
			const s0 = sin(a);
			const c0 = cos(a);
			slab(q, Z, {
				s: s0 * 0.036 * z,
				y: c0 * 0.036 * z,
				W: 0.0062 * z,
				H: 0.0125 * z,
				rot: -a,
				k0: 0.004,
				k1: 0.0195,
				r: 0,
				nu: 10,
			});
		}
	});
	for (const sd of [1, -1])
		for (const e of [0.3, -0.55]) {
			const n = 8;
			c.sheet({
				nu: n,
				nv: 2,
				inn: 0,
				solid: 1,
				th: 0.0036,
				sg: 0,
				r: 3,
				ri: 3,
				c: () => P.mid(y),
				w: null,
				P: (u, v) => {
					const a = sd * lerp(0.24, 1.55, u);
					const t = y + e * 0.1 * u + (v - 0.5) * 0.015;
					return based(P.at(a, t, 0.0052), P.at(a, y + e * 0.1 * u, 0));
				},
			});
		}
	band(c, P, { t: y - 0.045, w: 0.015, k: 0.0046, r: 3, nu: 40, cinch: 0 });
	return finish(c, 'tech', 'trunk', LV.chest + 0.06, {}, { win: 0.012, hull: 1 });
};
const glowPanels = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const d = new Kit(m);
	const P = TRUNK(m);
	const A = ARMAT(m);
	for (const sd of [1, -1]) {
		plate(c, P, {
			a: sd * 0.62,
			t: m.uc[1] - 0.028,
			W: 0.26,
			Hh: 0.04,
			k: 0.006,
			dome: 0.002,
			r: 3,
			re: 0,
			nu: 6,
			nv: 5,
			sq: 0.8,
		});
		const Z = spot(c, P, sd * 0.62, m.uc[1] - 0.028);
		Z.add(q => {
			for (const [y, w] of [
				[0.018, 0.019],
				[0.004, 0.019],
				[-0.012, 0.011],
			])
				slab(q, Z, {
					s: w < 0.015 ? -sd * 0.008 : 0,
					y,
					W: w,
					H: 0.0036,
					k0: 0.006,
					k1: 0.0125,
					r: 4,
					nu: 12,
				});
		});
	}
	d.half(d => {
		const t = lerp(m.sh[0], m.wr[0], 0.3);
		plate(d, A, {
			a: 0.15,
			t,
			W: 0.95,
			Hh: 0.034,
			k: 0.0062,
			dome: 0.003,
			r: 3,
			re: 0,
			nu: 8,
			nv: 5,
			sq: 0.8,
		});
		const Z = spot(d, A, 0.15, t);
		Z.add(q => {
			slab(q, Z, { W: 0.0042, H: 0.022, k0: 0.008, k1: 0.0145, r: 4, nu: 12 });
			for (const e of [1, -1])
				slab(q, Z, { s: e * 0.0135, y: e * 0.006, W: 0.003, H: 0.012, k0: 0.008, k1: 0.0135, r: 4, nu: 10 });
		});
		band(d, A, { t, w: 0.014, k: 0.004, r: 3, nu: 20 });
	});
	return [
		finish(c, 'tech', 'trunk', LV.chest + 0.05, {}, { win: 0.01, hull: 1 }),
		finish(d, 'tech', 'arm', LV.arm, {}, { win: 0.01, hull: 1, gap: 0.009 }),
	];
};
const backOf = (c, P, m, dy = 0) => {
	const y = lerp(m.waist, m.uc[1], 0.78) + dy;
	const b = P.at(PI, y, 0);
	return flat(c, P, PI, y, m.near(b[0], b[1], b[2], { no: /Arm|Hand|Leg|Hips/, s: 0.05 }));
};
const packStraps = (J, m) => {
	const c = new Kit(m);
	const y = m.uc[1] - 0.095;
	for (const sd of [1, -1])
		ribbon(c, shoulderPath(m, sd * 0.08, y, sd * 0.08, sd * 0.06, m.uc[1] - 0.09), {
			w: 0.02,
			k: 0.0056,
			th: 0.004,
			r: 3,
			nu: 26,
		});
	band(c, TRUNK(m), { t: y, w: 0.018, k: 0.0046, r: 3, nu: 40, cinch: 0 });
	return finish(c, 'tech', 'trunk', TIER.chest + 0.03, {}, { win: 0.01, crest: 1 });
};
const antennaPack = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.25;
	const L = 1 + S(o, 'len') * 0.4;
	const Z = backOf(c, P, m);
	Z.add(q => {
		slab(q, Z, { W: 0.06 * z, H: 0.064 * z, k0: 0.003, k1: 0.04 * z, r: 0, e: 0.32, nu: 18 });
		slab(q, Z, {
			y: 0.012 * z,
			W: 0.04 * z,
			H: 0.026 * z,
			k0: 0.038 * z,
			k1: 0.046 * z,
			r: 3,
			e: 0.35,
			nu: 14,
		});
		for (const e of [-1, 0, 1])
			slab(q, Z, {
				s: e * 0.022 * z,
				y: 0.012 * z,
				W: 0.007 * z,
				H: 0.016 * z,
				k0: 0.044 * z,
				k1: 0.049 * z,
				r: 4,
				nu: 10,
			});
		for (const e of [-0.034, -0.044])
			slab(q, Z, { y: e * z, W: 0.036 * z, H: 0.0024, k0: 0.038 * z, k1: 0.043 * z, r: 2, nu: 10 });
		for (const [s, h, rot] of [
			[0.046, 0.185, -0.1],
			[-0.046, 0.125, 0.14],
		])
			turned(
				q,
				Z,
				[
					[0.0072, -0.03, 3],
					[0.0072, 0.012, 3],
					[0.003, 0.014, 5],
					[0.0022, h * L - 0.006, 5],
					[0.006, h * L - 0.004, 4],
					[0.006, h * L + 0.006, 4],
					[0, h * L + 0.009, 4],
				],
				{ s: s * z, y: 0.05 * z, k: 0.022 * z, rot, nu: 9 },
			);
	});
	return [finish(c, 'tech', 'trunk', LV.shoulder + 0.1, {}, { win: 0.06 }), packStraps(J, m)];
};
// Two flexible tubes from a small hub between the shoulders to a cuff on each upper arm
const tubes = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const A = ARMAT(m);
	const d = new Kit(m);
	const xE = lerp(m.sh[0], m.wr[0], 0.27);
	const y0 = m.uc[1] + 0.01;
	const n = 34;
	const rad = 0.0085 * (1 + S(o, 'size') * 0.35);
	c.half(c => {
		const B = [];
		const Q = Array.from({ length: n + 1 }, (_, i) => {
			const v = i / n;
			const f = smooth(0.3, 0.78, v);
			const a = PI - lerp(0.1, 1.05, min(1, v * 1.5));
			const p = P.at(a, y0 + 0.03 * sin(min(1, v * 1.4) * PI), 0);
			const x = lerp(0.04, xE, v);
			const q = A.at(-0.85, max(x, m.sh[0] + 0.045), 0);
			const b = p.map((e, k) => lerp(e, q[k], f));
			b[0] = lerp(p[0], x, f);
			B[i] = b;
			const out = norm([lerp(sin(a), 0, f), 0.25 + 0.35 * f, lerp(cos(a), -0.8, f)]);
			const h = 0.01 + 0.022 * sin(v * PI);
			return { p: b.map((e, k) => e + out[k] * h), n: out };
		});
		Q.forEach((q, i) => {
			const t = norm(sub(Q[min(n, i + 1)].p, Q[max(0, i - 1)].p));
			const s = norm([
				q.n[1] * t[2] - q.n[2] * t[1],
				q.n[2] * t[0] - q.n[0] * t[2],
				q.n[0] * t[1] - q.n[1] * t[0],
			]);
			q.s = s;
			q.e = norm([t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]]);
		});
		c.sheet({
			nu: 8,
			nv: n,
			wrap: 1,
			inn: 0,
			bot: false,
			top: false,
			sg: 0,
			r: (u, v) => (floor(v * n) % 6 === 2 ? 4 : 3),
			c: v => Q[round(v * n)].p,
			w: (p, u, v) => {
				const b = B[round(v * n)];
				return (b.w ||= m.near(b[0], b[1], b[2], { no: /Hand|Hips|Leg/, s: 0.034 }));
			},
			P: (u, v) => {
				const i = round(v * n);
				const q = Q[i];
				const e = TAU * u;
				const r = rad * (i % 2 ? 1.12 : 0.92);
				return based(
					[0, 1, 2].map(k => q.p[k] + (q.s[k] * cos(e) + q.e[k] * sin(e)) * r),
					B[i],
				);
			},
		});
	});
	const Z = flat(c, P, PI, y0);
	Z.add(q => {
		disc(q, Z, 0.034, 0.002, 0.02, 0, { nu: 20, dome: 0.003 });
		disc(q, Z, 0.016, 0.018, 0.0255, 4, { nu: 14, dome: 0.002 });
	});
	d.half(d => {
		band(d, A, { t: xE, w: 0.032, k: 0.0066, th: 0.005, r: 0, edge: 3, nu: 22 });
		const Z = spot(d, A, -0.85, xE);
		Z.add(q => disc(q, Z, 0.015, 0.006, 0.019, 3, { nu: 12 }));
	});
	return [
		finish(c, 'tech', 'trunk', LV.shoulder + 0.06, {}, { win: 0.01, least: 1 }),
		finish(d, 'tech', 'arm', LV.arm + 0.01, {}, { win: 0.014, hull: 1, gap: 0.009 }),
	];
};
const shoulderLights = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const z = 1 + S(o, 'size') * 0.35;
	for (const sd of o.side === 'left' ? [1] : o.side === 'right' ? [-1] : [1, -1]) {
		const r = ribbon(
			c,
			shoulderPath(m, sd * 0.094, m.uc[1] - 0.04, sd * 0.098, sd * 0.09, m.uc[1] - 0.04, 8),
			{ w: 0.024, k: 0.0056, th: 0.004, r: 3, nu: 20 },
		);
		const Z = r.spot(r.T * 0.46);
		Z.add(q => {
			slab(q, Z, { W: 0.019 * z, H: 0.015 * z, k0: 0.006, k1: 0.027 * z, r: 0, e: 0.35, nu: 14 });
		});
		const F = r.spot(r.T * 0.4);
		F.add(q => {
			const p = F.map(0, 0, 0.017 * z);
			q.grid(
				(u, v) => {
					const [f, d] = [
						[0, 0.019],
						[0.72, 0.018],
						[0.8, 0.0205],
						[1, 0.0195],
						[1, 0.004],
					][round(v * 4)];
					const a = TAU * u;
					return [p[0] + 0.014 * z * f * sin(a), p[1] + 0.012 * z * f * cos(a), p[2] + d * z];
				},
				14,
				4,
				{ raw: 1, soft: 1, col: (u, v) => R(v < 0.3 ? 4 : 5) },
			);
		});
	}
	return finish(c, 'tech', 'trunk', LV.shoulder + 0.02, {}, { win: 0.01, crest: 1 });
};
const jointModule =
	at =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const knee = at === 'knee';
		const P = knee ? LEGAT(m) : ARMAT(m);
		const t = knee ? m.kn[1] + 0.006 : m.el[0];
		const z = (knee ? 1.15 : 0.92) * (1 + S(o, 'size') * 0.25);
		const f = knee ? 0 : -PI / 2;
		const soft = { s: 0.04 };
		c.half(c => {
			for (const e of [0.052, -0.052]) band(c, P, { t: t + e * z, w: 0.018, k: 0.0048, r: 3, nu: 22 });
			plate(c, P, {
				a: f,
				t,
				W: 0.92,
				Hh: 0.046 * z,
				k: 0.011,
				dome: 0.008,
				nu: 9,
				nv: 7,
				sq: 0.45,
				re: 3,
				...soft,
			});
			for (const a of [f + PI / 2, f - PI / 2]) {
				const Z = spot(c, P, a, t);
				Z.add(q => {
					disc(q, Z, 0.0205 * z, 0.004, 0.0175, 3, { nu: 16 });
					disc(q, Z, 0.0125 * z, 0.016, 0.0215, 4, { nu: 14, dome: 0.001 });
					for (const e of [1, -1])
						slab(q, Z, { y: e * 0.036 * z, W: 0.007 * z, H: 0.02 * z, k0: 0.005, k1: 0.013, r: 5, nu: 10 });
				});
			}
		});
		if (knee) snug(c, 0.04 * z);
		return finish(
			c,
			'tech',
			P.reg,
			knee ? LV.shin + 0.05 : LV.arm + 0.03,
			{ side: o.side || 'both' },
			{ win: 0.012, gap: 0.009 },
		);
	};

// work and sport
const shinGuard = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const y = f => lerp(m.an[1], m.kn[1], f);
	const h = (m.kn[1] - m.an[1]) * 0.33 * (1 + S(o, 'len') * 0.15);
	c.half(c => {
		plate(c, P, { a: 0, t: y(0.52), W: 1.28, Hh: h, k: 0.007, dome: 0.006, nu: 12, nv: 9, sq: 0.15, re: 6 });
		plate(c, P, {
			a: 0,
			t: y(0.52),
			W: 0.42,
			Hh: h * 0.74,
			k: 0.015,
			dome: 0.003,
			r: 4,
			re: 4,
			nu: 5,
			nv: 6,
			sq: 0.2,
		});
		for (const f of [0.34, 0.74]) band(c, P, { t: y(f), w: 0.026, k: 0.0044, r: 3, nu: 22 });
	});
	snug(c, (m.kn[1] - m.an[1]) * 0.22);
	return finish(c, 'work', 'leg', LV.shin, { side: o.side || 'both' }, { win: 0.012, hull: 1, gap: 0.01 });
};
const elbowPad = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const t = m.el[0];
	const z = 1 + S(o, 'size') * 0.25;
	c.half(c => {
		band(c, P, { t, w: 0.112 * z, k: 0.0052, th: 0.0034, r: 3, nu: 22, nv: 7, edge: undefined });
		plate(c, P, {
			a: -PI / 2,
			t,
			W: 1.02,
			Hh: 0.041 * z,
			k: 0.0105,
			dome: 0.009,
			nu: 9,
			nv: 7,
			sq: 0.15,
			s: 0.04,
		});
	});
	return finish(
		c,
		'work',
		'arm',
		LV.arm + 0.02,
		{ side: o.side || 'both' },
		{ win: 0.014, hull: 1, gap: 0.008 },
	);
};
const vestPanels = (c, P, m, o) => {
	const yT = m.sh[1] - 0.014;
	const yB = lerp(m.waist, m.uc[1], 0.04);
	const mid = (yT + yB) / 2;
	const h = (yT - yB) / 2;
	for (const sd of [1, -1])
		plate(c, P, {
			a: sd * 0.74,
			t: mid,
			W: 0.6,
			Hh: h,
			k: 0.0072,
			dome: 0.0006,
			nu: 9,
			nv: 10,
			sq: 0.94,
			th: 0.0046,
			r: 0,
			re: 6,
			taper: 0.16,
			cut: (x, y) => (y > 0 ? -0.034 * y * smooth(0.2, 1, -x * sd) : 0),
		});
	plate(c, P, {
		a: PI,
		t: mid,
		W: 1.26,
		Hh: h,
		k: 0.0072,
		dome: 0.0006,
		nu: 14,
		nv: 10,
		sq: 0.94,
		th: 0.0046,
		r: 0,
		re: 6,
		taper: 0.26,
		cut: neck(0.016),
	});
	for (const sd of [1, -1]) {
		ribbon(c, shoulderPath(m, sd * 0.086, yT - 0.026, sd * 0.088, sd * 0.082, yT - 0.026, 6), {
			w: 0.04,
			k: 0.0075,
			th: 0.0046,
			r: 0,
			edge: 6,
			nu: 18,
		});
	}
	return { yT, yB, mid, h };
};
const toolVest = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.15;
	const { yB, mid, h } = vestPanels(c, P, m, o);
	for (const sd of [1, -1]) {
		pouchOn(spot(c, P, sd * 0.7, yB + 0.046), {
			W: 0.033 * z,
			H: 0.034 * z,
			D: 0.017 * z,
			k: 0.011,
			r: 3,
			rf: 3,
		});
		pouchOn(spot(c, P, sd * 0.7, mid + h * 0.3), {
			W: 0.025 * z,
			H: 0.026 * z,
			D: 0.012 * z,
			k: 0.011,
			r: 3,
			rf: 3,
		});
	}
	{
		const Z = spot(c, P, 0.7, mid + h * 0.3);
		Z.add(q => {
			for (const [s, r] of [
				[-0.01, 4],
				[0.004, 5],
			])
				turned(
					q,
					Z,
					[
						[0, 0.052, r],
						[0.0032, 0.05, r],
						[0.0036, 0.02, r],
					],
					{ s, k: 0.0165, nu: 7 },
				);
		});
	}
	for (const f of [0.24, 0.52]) {
		const y = lerp(yB, mid + h, f);
		const Z = spot(c, P, 0, y);
		Z.add(q => {
			slab(q, Z, { W: 0.022, H: 0.0075, k0: 0.008, k1: 0.0145, r: 3, nu: 12 });
			slab(q, Z, { W: 0.0085, H: 0.01, k0: 0.01, k1: 0.0185, r: 5, nu: 12 });
		});
	}
	{
		const Z = flat(c, P, PI, mid + h * 0.1);
		Z.add(q => {
			for (const e of [0.028, -0.028])
				slab(q, Z, { y: e, W: 0.074, H: 0.0085, k0: 0.006, k1: 0.015, r: 4, e: 0.25, nu: 14 });
		});
	}
	return finish(c, 'work', 'trunk', LV.chest + 0.02, {}, { win: 0.01, hull: 1, crest: 1 });
};
const toolApron = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const y0 = m.waist - 0.006;
	const y1 = lerp(m.crotch, m.kn[1], clamp(0.42 + S(o, 'len') * 0.32, 0.05, 0.85));
	const W0 = 1.02;
	const sw = sway(m, 'toolapron', {
		n: 5,
		y1,
		a0: -W0,
		a1: W0,
		free: 0.4,
		mid: 0.12,
		rad: (a, y) => P.at(a, y, 0.012),
	});
	const nu = 16;
	const nv = 11;
	c.sheet({
		nu,
		nv,
		inn: 'all',
		solid: 1,
		th: 0.0038,
		sg: 0,
		ri: 2,
		r: (u, v) => (v < 1 / nv || u < 1 / nu || u > 1 - 1 / nu ? 6 : 0),
		c: v => P.mid(lerp(y1, y0, v)),
		w: p => sw.w(p),
		P: (u, v) => {
			const x = u * 2 - 1;
			const j = round(v * nv);
			const a = x * W0;
			const t = lerp(y1 + 0.03 * abs(x) ** 3, y0, j === 1 ? 0.055 : v);
			return based(P.at(a, t, 0.0085 + 0.01 * (1 - v)), P.at(a, t, 0));
		},
	});
	const pocket = (a, y, W, Hh, tools) => {
		const b = P.at(a, y, 0);
		const Z = { map: (s, q, k) => P.at(a + s / (P.r(a, y) + 0.012), y + q, k + 0.004) };
		const w = sw.w(b);
		c.add(
			q => {
				slab(q, Z, { W, H: Hh, k0: 0.008, k1: 0.018, r: 3, e: 0.22, nu: 14 });
				slab(q, Z, { y: Hh * 0.82, W: W + 0.001, H: Hh * 0.1, k0: 0.014, k1: 0.0205, r: 6, e: 0.2, nu: 10 });
				for (const [s, h, r, kind] of tools) {
					turned(
						q,
						Z,
						[
							[0.0042, Hh * 0.5, r],
							[0.0046, Hh + h * 0.5, r],
							[0.0034, Hh + h, r],
							[0, Hh + h + 0.002, r],
						],
						{ s, k: 0.0125, nu: 7 },
					);
					if (kind === 'flat')
						slab(q, Z, { s, y: Hh + h, W: 0.0105, H: 0.005, k0: 0.009, k1: 0.0165, r: 5, nu: 10 });
				}
			},
			w,
			b,
		);
	};
	const yp = lerp(y0, y1, 0.46);
	pocket(-0.52, yp, 0.034, 0.03, [
		[-0.016, 0.026, 4],
		[0.002, 0.02, 5, 'flat'],
		[0.018, 0.03, 4],
	]);
	pocket(0.52, yp, 0.034, 0.03, [
		[-0.008, 0.024, 5, 'flat'],
		[0.014, 0.018, 4],
	]);
	band(c, P, { t: y0, w: 0.024, k: 0.01, r: 3, nu: 44, cinch: 0 });
	buckleOn(c, P, PI, y0, 0.024, { k: 0.01, r: 3, lite: 1 });
	return finish(
		c,
		'work',
		'trunk',
		LV.waist + 0.03,
		{},
		{ win: 0.01, hull: 1, fall: 0.1, loose: 1, cinch: [y0, 0.012], ...sw.more },
	);
};
const backGuard = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.15;
	const n = 5;
	const yT = m.sh[1] - 0.05;
	const yB = m.waist + 0.004;
	plate(c, P, {
		a: PI,
		t: (yT + yB) / 2,
		W: 0.86 * z,
		Hh: (yT - yB) / 2 + 0.014,
		k: 0.0055,
		dome: 0.001,
		r: 3,
		re: 3,
		nu: 12,
		nv: 7,
		sq: 0.35,
		th: 0.0038,
	});
	for (let i = 0; i < n; i++) {
		const f = i / (n - 1);
		const t = lerp(yB + 0.02, yT - 0.014, f);
		plate(c, P, {
			a: PI,
			t,
			W: lerp(0.42, 0.62, f ** 0.8) * z,
			Hh: ((yT - yB) / n) * 0.64,
			k: 0.0105 + 0.0016 * (n - i),
			dome: 0.007,
			ridge: 0.005,
			nu: 8,
			nv: 4,
			sq: 0.45,
			r: i === n - 1 ? 0 : 0,
			cut: (x, y) => (y < 0 ? 0.01 * y * (1 - abs(x)) : 0),
		});
	}
	{
		const Z = flat(c, P, PI, yT - 0.012);
		Z.add(q => slab(q, Z, { W: 0.017, H: 0.004, k0: 0.02, k1: 0.033, r: 4, nu: 12 }));
	}
	chestStraps(c, m, yT - 0.04, 0.0062);
	for (const y of [yB + 0.012, lerp(yB, yT, 0.52)])
		band(c, P, { t: y, w: 0.022, k: 0.0046, r: 3, nu: 40, cinch: 0 });
	return finish(c, 'work', 'trunk', LV.chest + 0.03, {}, { win: 0.012, hull: 1, crest: 1 });
};
const SEG = {
	0: 'abcdef',
	1: 'bc',
	2: 'abged',
	3: 'abgcd',
	4: 'fgbc',
	5: 'afgcd',
	6: 'afgedc',
	7: 'abc',
	8: 'abcdefg',
	9: 'abcdfg',
};
const numberBib = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const yT = m.sh[1] - 0.02;
	const yB = lerp(m.waist, m.uc[1], 0.16);
	const mid = (yT + yB) / 2;
	const h = (yT - yB) / 2;
	const num = [String(clamp(round(+(o.tens ?? 0)), 0, 9)), String(clamp(round(+(o.ones ?? 7)), 0, 9))].filter(
		(d, i) => i || d !== '0',
	);
	for (const bk of [0, PI]) {
		plate(c, P, {
			a: bk,
			t: mid,
			W: 0.96,
			Hh: h,
			k: 0.0064,
			dome: 0.0004,
			nu: 12,
			nv: 9,
			sq: 0.95,
			th: 0.0028,
			r: 0,
			re: 6,
			taper: 0.1,
			cut: neck(bk ? 0.014 : 0.034),
		});
		const Z = flat(c, P, bk, mid - h * 0.1);
		num.forEach((d, i) => {
			const x0 = (i - (num.length - 1) / 2) * 0.052;
			const a = 0.0155;
			const b = 0.019;
			const w = 0.0044;
			c.add(
				q => {
					for (const s of SEG[d]) {
						const [x, y, W, Hh] = {
							a: [0, b * 2, a, w],
							d: [0, -b * 2, a, w],
							g: [0, 0, a, w],
							b: [a, b, w, b],
							c: [a, -b, w, b],
							f: [-a, b, w, b],
							e: [-a, -b, w, b],
						}[s];
						q.grid(
							(u, v) => {
								const [f, k] = [
									[0, 0.0024],
									[0.94, 0.0022],
									[1, 0.0004],
								][round(v * 2)];
								const e = TAU * u;
								const X = x0 + x + spow(sin(e), 0.2) * (W + w * 0.5) * f;
								const Y = y + spow(cos(e), 0.2) * (Hh + w * 0.5) * f;
								const A = bk + X / (P.r(bk, mid) + 0.012);
								return P.at(A, mid - h * 0.1 + Y, 0.0098 + k);
							},
							12,
							2,
							{ raw: 1, soft: 1, col: R(4) },
						);
					}
				},
				null,
				p => {
					const q = P.mid(p[1]);
					return P.at(Math.atan2(p[0] - q[0], p[2] - q[2]), p[1], 0);
				},
			);
		});
	}
	for (const sd of [1, -1]) {
		ribbon(c, shoulderPath(m, sd * 0.078, yT - 0.02, sd * 0.08, sd * 0.076, yT - 0.02, 6), {
			w: 0.024,
			k: 0.0066,
			th: 0.0028,
			r: 0,
			edge: 6,
			nu: 18,
		});
		for (const y of [yB + 0.03])
			c.sheet({
				nu: 8,
				nv: 2,
				inn: 0,
				solid: 1,
				th: 0.0024,
				sg: 0,
				r: 3,
				ri: 3,
				c: () => P.mid(y),
				w: null,
				P: (u, v) => {
					const a = sd * lerp(0.86, PI - 0.86, u);
					return based(P.at(a, y + (v - 0.5) * 0.012, 0.0046), P.at(a, y, 0));
				},
			});
	}
	return finish(c, 'work', 'trunk', LV.chest + 0.04, {}, { win: 0.01, hull: 1, crest: 1 });
};

// spin: turns per second. axis 1: round the upright, 2: round the line from front to back
const orbit = (id, at, axis, spin) => ({
	id,
	addBones: [
		{ id, at, parent: H('C_UpperChest') },
		{
			id: id + '_end',
			at: axis === 1 ? [at[0], at[1] + 0.1, at[2]] : [at[0], at[1], at[2] - 0.1],
			parent: id,
		},
	],
	springs: [
		{
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 1.4,
			damp: 1,
			bend: 0.1,
			ride: { follow: 0.98, firm: 3, carry: 0.85 },
			sag: 0,
			flare: 0,
			wall: null,
			drive: (c, av, dt, amount = 1) => {
				c.turn = ((c.turn || 0) + dt * spin * TAU * clamp(amount, 0, 1.6)) % TAU;
				const s = sin(c.turn / 2);
				const k = cos(c.turn / 2);
				axis === 1 ? c.rest.set(0, s, 0, k) : c.rest.set(0, 0, s, k);
			},
		},
	],
});
const placeOf = (p, i) => [0, 1, 2].map(k => p.pos[i + k] - p.rest[i + k] + p.base[i + k]);
// Rings of things keep outside whatever is really there: hair, a big head, a padded coat
const clearRound = (p, list, J) => {
	const C = J[H('C_UpperChest')];
	const c0 = J[p.orbits[0]];
	let lo = 9;
	let hi = -9;
	let R0 = 9;
	const P0 = [];
	for (let i = 0; i < p.n * 3; i += 3) {
		const q = placeOf(p, i);
		P0.push(q);
		lo = min(lo, q[1]);
		hi = max(hi, q[1]);
		R0 = min(R0, hypot(q[0] - c0[0], q[2] - c0[2]));
	}
	let need = 0;
	for (const q of list) {
		if (q === p || (q.trim && q.float) || !q.idx.length) continue;
		for (let i = 0; i < q.n * 3; i += 3) {
			const y = q.pos[i + 1];
			if (y < lo - 0.03 || y > hi + 0.03 || abs(q.rest[i]) > 0.17) continue;
			need = max(need, hypot(q.pos[i] - c0[0], q.pos[i + 2] - c0[2]));
		}
	}
	const d = max(0, need + 0.055 - R0);
	if (d)
		P0.forEach((q, i) => {
			const x = q[0] - c0[0];
			const z = q[2] - c0[2];
			const l = hypot(x, z) || 1;
			p.pos[i * 3] += (x / l) * d;
			p.pos[i * 3 + 2] += (z / l) * d;
		});
};
const clearBehind = (p, list, J) => {
	let z0 = 9;
	let lo = 9;
	let hi = -9;
	let zp = -9;
	for (let i = 0; i < p.n * 3; i += 3) {
		lo = min(lo, p.pos[i + 1]);
		hi = max(hi, p.pos[i + 1]);
		zp = max(zp, p.pos[i + 2]);
	}
	for (const q of list) {
		if (q === p || !q.idx.length) continue;
		for (let i = 0; i < q.n * 3; i += 3)
			if (q.pos[i + 1] > lo && q.pos[i + 1] < hi && abs(q.rest[i]) < 0.16) z0 = min(z0, q.pos[i + 2]);
	}
	const d = min(0, z0 - 0.04 - zp);
	if (d) {
		for (let i = 0; i < p.n * 3; i += 3) p.pos[i + 2] += d;
		for (const b of p.addBones) if (J[b.id]) J[b.id] = [J[b.id][0], J[b.id][1], J[b.id][2] + d];
	}
};
const afloat = (c, orbits, settle) =>
	c.prim('floating', {
		layer: 8,
		cover: null,
		trim: 1,
		float: 1,
		reg: 'none',
		orbits: orbits.map(h => h.id),
		settle,
		...joined(orbits),
	});
const around = (J, o, fill) => {
	const m = M(J);
	const c = new Kit(m);
	const y = o.at === 'waist' ? m.waist + 0.02 : m.sh[1] - 0.015;
	const z = 1 + S(o, 'size') * 0.4;
	const C = [0, y, m.trunk.c(m.uc[1])[1]];
	const os = [orbit('orbitA', C, 1, 0.055), orbit('orbitB', C, 1, -0.04)];
	const R0 = o.at === 'waist' ? 0.3 : 0.275;
	const put = (k, a, dy, r, fn) => {
		const p = [C[0] + (R0 + r) * sin(a), y + dy, C[2] + (R0 + r) * cos(a)];
		const n = [sin(a), 0, cos(a)];
		const x = [cos(a), 0, -sin(a)];
		c.add(
			q => fn(q, (s, h, d) => [p[0] + x[0] * s + n[0] * d, p[1] + h, p[2] + x[2] * s + n[2] * d]),
			[[os[k].id, 1]],
			p,
		);
	};
	fill({ m, c, put, os, z, C, R0, y });
	return afloat(c, os, clearRound);
};
const stones = (J, o = {}) =>
	around(J, o, ({ put, z }) => {
		const n = clamp(round(+(o.count || 6)), 3, 9);
		for (let i = 0; i < n; i++) {
			const a = (i / n) * TAU;
			const h = (0.031 + 0.01 * sin(i * 2.4)) * z;
			const w = h * 0.52;
			const t = i * 1.3;
			put(i % 2, a, 0.028 * sin(i * 1.9), 0.012 * (i % 3), (q, map) => {
				q.grid(
					(u, v) => {
						const [f, y] = [
							[0, 1],
							[0.62, 0.52],
							[1, 0.05],
							[0.7, -0.45],
							[0, -1],
						][round(v * 4)];
						const e = TAU * u + t;
						return map(w * f * sin(e), h * y, w * f * cos(e));
					},
					6,
					4,
					{ raw: 1, soft: 1, col: (u, v) => R(v < 0.25 ? 6 : i % 2 ? 4 : 0) },
				);
			});
		}
	});
const petals = (J, o = {}) =>
	around(J, o, ({ put, z }) => {
		const n = clamp(round(+(o.count || 9)), 3, 9) + 5;
		for (let i = 0; i < n; i++) {
			const a = (i / n) * TAU + 0.3 * sin(i * 5);
			const t = i * 2.1;
			const l = (0.0195 + 0.0045 * sin(i * 3.1)) * z;
			put(i % 2, a, 0.055 * sin(i * 2.7), (0.035 * (i % 3)) / 2, (q, map) => {
				q.grid(
					(u, v) => {
						const x = u * 2 - 1;
						const w = l * 0.62 * sin(PI * clamp(v * 0.84 + 0.12)) ** 0.7;
						const y = l * (v * 2 - 1);
						const k = 0.3 * l * (x * x + (v - 0.5) ** 2 * 2);
						const X = x * w;
						const Y = y * cos(t) - k * sin(t);
						const Z = y * sin(t) + k * cos(t);
						return map(X * cos(t * 0.7) - Z * sin(t * 0.7), Y, X * sin(t * 0.7) + Z * cos(t * 0.7));
					},
					4,
					5,
					{ raw: 1, soft: 1, open: 1, flip: false, col: R(i % 3 ? 0 : 6) },
				);
				q.grid(
					(u, v) => {
						const x = 1 - u * 2;
						const w = l * 0.62 * sin(PI * clamp(v * 0.84 + 0.12)) ** 0.7;
						const y = l * (v * 2 - 1);
						const k = 0.3 * l * (x * x + (v - 0.5) ** 2 * 2) - 0.0006;
						const X = x * w;
						const Y = y * cos(t) - k * sin(t);
						const Z = y * sin(t) + k * cos(t);
						return map(X * cos(t * 0.7) - Z * sin(t * 0.7), Y, X * sin(t * 0.7) + Z * cos(t * 0.7));
					},
					4,
					5,
					{ raw: 1, soft: 1, open: 1, flip: false, col: R(i % 3 ? 0 : 6) },
				);
			});
		}
	});
const streamers = (J, o = {}) =>
	around(J, o, ({ c, os, z, C, R0, y }) => {
		for (const [k, a0, len, dy] of [
			[0, 0, 2.5, 0.015],
			[1, PI, 2.1, -0.03],
		]) {
			const n = 40;
			const B = [];
			c.sheet({
				nu: 3,
				nv: n,
				inn: 'all',
				solid: 1,
				th: 0.002,
				sg: 0,
				r: (u, v) => (v < 0.06 || v > 0.94 ? 6 : k ? 4 : 0),
				ri: k ? 4 : 0,
				c: () => C,
				w: () => [[os[k].id, 1]],
				P: (u, v) => {
					const i = round(v * n);
					const a = a0 + len * v;
					const r = R0 + 0.012 + 0.016 * sin(v * 9 + k);
					const h = y + dy + 0.03 * sin(v * 7 + k * 2);
					const w = 0.0125 * z * sin(PI * clamp(v * 0.96 + 0.02)) ** 0.45;
					const tw = 0.55 * sin(v * 8);
					const p = [C[0] + r * sin(a), h, C[2] + r * cos(a)];
					const b = (B[i] ||= [...p]);
					const e = (u - 0.5) * 2;
					return based(
						[p[0] + sin(a) * e * w * sin(tw), h + e * w * cos(tw), p[2] + cos(a) * e * w * sin(tw)],
						b,
					);
				},
			});
		}
	});
const behind =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const z = 1 + S(o, 'size') * 0.35;
		const head = (o.at || (kind === 'ring' ? 'head' : 'back')) === 'head';
		const C = [0, head ? m.hd[1] + 0.095 : m.uc[1] - 0.01, m.trunk.c(m.uc[1])[1] - 0.15];
		const hA = orbit('ringA', C, 2, kind === 'ring' ? 0.03 : 0.045);
		const hB = orbit('ringB', C, 2, -0.03);
		const r0 = (head ? 0.165 : 0.185) * z;
		const put = (h, fn) => c.add(fn, [[h.id, 1]], C);
		const tor = (q, R1, t, col, n = 40) =>
			q.grid(
				(u, v) => {
					const a = TAU * u;
					const e = TAU * v;
					return [C[0] + (R1 + t * cos(e)) * sin(a), C[1] + (R1 + t * cos(e)) * cos(a), C[2] - t * sin(e)];
				},
				n,
				6,
				{ raw: 1, soft: 1, col: R(col) },
			);
		const arc = (q, R1, w, a0, a1, d, col) =>
			q.grid(
				(u, v) => {
					const n = 10;
					const a = lerp(a0, a1, clamp(u * 1));
					const [f, k] = [
						[-1, 0],
						[-1, 1],
						[1, 1],
						[1, 0],
						[-1, 0],
					][round(v * 4)];
					return [C[0] + (R1 + w * f) * sin(a), C[1] + (R1 + w * f) * cos(a), C[2] + d * (k - 0.5)];
				},
				10,
				4,
				{ raw: 1, soft: 1, open: 1, col: R(col) },
			);
		if (kind === 'ring') {
			put(hA, q => {
				tor(q, r0, 0.0062 * z, 0, 48);
				for (let i = 0; i < 8; i++) {
					const a = (i / 8) * TAU;
					const L = (i % 2 ? 0.018 : 0.034) * z;
					q.grid(
						(u, v) => {
							const [f, h] = [
								[1, 0],
								[0.8, 0.4],
								[0, 1],
							][round(v * 2)];
							const e = TAU * u;
							const rr = r0 + 0.004 + L * h;
							return [
								C[0] + rr * sin(a) + 0.0058 * z * f * cos(e) * cos(a),
								C[1] + rr * cos(a) - 0.0058 * z * f * cos(e) * sin(a),
								C[2] + 0.004 * z * f * sin(e),
							];
						},
						6,
						2,
						{ raw: 1, soft: 1, col: R(i % 2 ? 6 : 4) },
					);
				}
			});
			put(hB, q => tor(q, r0 * 0.8, 0.003 * z, 4, 40));
		} else {
			put(hA, q => {
				for (let i = 0; i < 3; i++) {
					const a = (i / 3) * TAU;
					arc(q, r0, 0.0115 * z, a + 0.12, a + TAU / 3 - 0.12, 0.012, 0);
					arc(q, r0, 0.004 * z, a + 0.3, a + TAU / 3 - 0.3, 0.0165, 4);
				}
			});
			put(hB, q => {
				tor(q, r0 * 0.76, 0.0026, 4, 40);
				for (let i = 0; i < 12; i++) {
					const a = (i / 12) * TAU;
					arc(q, r0 * 0.84, 0.009, a, a + (i % 3 ? 0.04 : 0.11), 0.006, i % 3 ? 6 : 4);
				}
			});
		}
		return afloat(c, [hA, hB], clearBehind);
	};

// what the page offers
const NAMES = {
	knight: 'Keeled plate',
	laced: 'Laced rows',
	scout: 'Light scout',
	shell: 'Hard shell',
	bone: 'Bone and hide',
};
const COL = {
	knight: ['#a9b0c4', '#d8c08a', '#2a2d36', '#c8283c', '#d8c08a'],
	laced: ['#2a3a6a', '#e8d8b0', '#1a2038', '#c8283c', '#d8c08a'],
	scout: ['#7a8a5a', '#4a3828', '#2a241c', '#e8c86a', '#c9ccd6'],
	shell: ['#eceaf2', '#4a4f62', '#1c1e26', '#3ce0ff', '#c9ccd6'],
	bone: ['#f0e8d4', '#8a6a48', '#3a2a1c', '#c8283c', '#d8c08a'],
};
const C1 = {
	rope: ['#c9a66a', '#8a6a3a', '#5a4424', '#a3203a', '#d8c08a'],
	tabard: ['#7a1f34', '#e0c27a', '#3a0f1a', '#e0c27a', '#d8c08a'],
	feather: ['#3a4a6a', '#e8e2d4', '#1c2438', '#1f9a96', '#d8c08a'],
	leaf: ['#5a8a3a', '#c8d86a', '#2a4a1c', '#e8a03a', '#d8c08a'],
	bones: ['#f0e8d4', '#7a5a3a', '#3a2a1c', '#c8483a', '#d8c08a'],
	shells: ['#ffe0d0', '#ff9a8a', '#b86a5a', '#8fd8e0', '#d8c08a'],
	wraps: ['#c8b48a', '#7a5a3a', '#5a4428', '#a3403a', '#d8c08a'],
	fur: ['#e8e0d4', '#b8a890', '#8a7a64', '#e8e0d4', '#d8c08a'],
	tech: ['#eceaf2', '#3a3f50', '#1c1e26', '#3ce0ff', '#c9ccd6'],
	sport: ['#2a2d36', '#d9ff3a', '#15161d', '#d9ff3a', '#c9ccd6'],
	work: ['#ff8a2e', '#3a3f50', '#7a3a10', '#e8f060', '#c9ccd6'],
	leather: ['#8a5a34', '#4a3020', '#2a1c14', '#d8502e', '#c9ccd6'],
	bib: ['#ffffff', '#2a4bd0', '#c9c6d6', '#2a4bd0', '#d4d8e4'],
	stones: ['#6a5ad8', '#c8c0ff', '#2a2460', '#3ce0d0', '#d4d8e4'],
	petals: ['#ffb0c8', '#fff0f4', '#c86a8a', '#ff7a9a', '#d4d8e4'],
	ribbons: ['#8a3fd8', '#ffd98a', '#3a1a60', '#3ce0d0', '#d4d8e4'],
	halo: ['#f0c860', '#fff0c0', '#8a6a20', '#ffffff', '#f0c860'],
};
const D10 = Array.from({ length: 10 }, (_, i) => [String(i), String(i)]);
const AT = [
	'Where',
	[
		['shoulders', 'Round the shoulders'],
		['waist', 'Round the waist'],
	],
	'shoulders',
];
const of5 = (make, keys, more = () => ({})) =>
	Object.fromEntries(Object.keys(NAMES).map(k => [k, it(NAMES[k], make(k), keys, COL[k], more(k))]));
const BACK = { back: ['Back plate', 'toggle', 1] };
export const OUTFITS2 = cached({
	chestplate: of5(chest, 'len', k => ({ ...BACK, ...(k === 'scout' ? { side: OPT.hip } : {}) })),
	shoulderplate: of5(shoulders, 'side size'),
	armplate: of5(arms, 'side len'),
	shinplate: of5(shins, 'side len'),
	waistplate: of5(waist, 'height len', k => (k === 'scout' ? { side: OPT.hip } : {})),
	folk: {
		rope: it('Rope belt', ropeBelt, 'hip height len', C1.rope, { count: many(1, 2) }),
		tabard: it('Layered tabard', tabard, 'len flare', C1.tabard),
		feather: it('Feather collar', bladeCollar('feather'), 'size', C1.feather),
		leaf: it('Leaf collar', bladeCollar('leaf'), 'size', C1.leaf),
		bones: it('Bone string', garland('bone'), 'height len', C1.bones),
		shells: it('Shell string', garland('shell'), 'height len', C1.shells),
		wraps: it('Wrapped forearms', wrapArms, 'side len', C1.wraps),
		furwrist: it('Fur wrist cuffs', furCuffs(0), 'side height size', C1.fur),
		furankle: it('Fur ankle cuffs', furCuffs(1), 'side height size', C1.fur),
	},
	tech: {
		core: it('Chest core', chestCore, 'height size', C1.tech),
		panels: it('Glowing panels', glowPanels, '', C1.tech),
		tubes: it('Arm tubes', tubes, 'size', C1.tech),
		antenna: it('Antenna pack', antennaPack, 'size len', C1.tech),
		lights: it('Shoulder lights', shoulderLights, 'side size', C1.tech),
		knees: it('Knee modules', jointModule('knee'), 'side size', C1.tech),
		elbows: it('Elbow modules', jointModule('elbow'), 'side size', C1.tech),
		projector: it('Hovering projector', behind('projector'), 'size', C1.tech, {
			at: [
				'Where',
				[
					['back', 'Behind the back'],
					['head', 'Behind the head'],
				],
				'back',
			],
		}),
	},
	work: {
		shins: it('Shin guards', shinGuard, 'side len', C1.sport),
		elbows: it('Elbow pads', elbowPad, 'side size', C1.sport),
		vest: it('Tool vest', toolVest, 'size', C1.work),
		apron: it('Tool apron', toolApron, 'len', C1.leather),
		back: it('Back protector', backGuard, 'size', C1.sport),
		bib: it('Number bib', numberBib, '', C1.bib, {
			tens: ['First digit', D10, '0'],
			ones: ['Second digit', D10, '7'],
		}),
	},
	floating: {
		stones: it('Orbiting stones', stones, 'size', C1.stones, {
			at: AT,
			count: ['How many', ['3', '4', '5', '6', '7', '8', '9'].map(v => [v, v]), '6'],
		}),
		petals: it('Drifting petals', petals, 'size', C1.petals, {
			at: AT,
			count: [
				'How many',
				[
					['3', 'Few'],
					['6', 'Some'],
					['9', 'Many'],
				],
				'6',
			],
		}),
		ribbons: it('Floating ribbons', streamers, 'size', C1.ribbons, { at: AT }),
		ring: it('Hovering ring', behind('ring'), 'size', C1.halo, {
			at: [
				'Where',
				[
					['head', 'Behind the head'],
					['back', 'Behind the back'],
				],
				'head',
			],
		}),
	},
});
