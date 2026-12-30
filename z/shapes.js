// Plain shapes worn as a head: a blank surface to draw a face on. Each shape is a cross-section and a profile, or an outline with depth
import { Builder } from '../js/geo.js';
import { H } from './avatar.js';
import { R, solid } from './gear.js';
const { sin, cos, PI, hypot, atan2, abs, max, min } = Math;
const TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
// Middle of the head and its half size, worked out from the head joint so every tool agrees on it
export const headBox = J => {
	const h = J[H('C_Head')];
	return { c: [0, h[1] + 0.084, h[2] + 0.004], r: 0.13 };
};
// closed ring of points round the head: n sides with soft corners, or a circle for 0
const ring = (n, q) => {
	if (!n)
		return Array.from({ length: 56 }, (_, i) => {
			const a = (i / 56) * TAU;
			return [sin(a), cos(a)];
		});
	const out = [];
	const ap = cos(PI / n);
	const k = 6;
	const r = min(0.98, max(0.05, q)) * ap;
	for (let i = 0; i < n; i++) {
		const m = ((i + 0.5) / n) * TAU;
		const d = (1 - r) / ap;
		const cx = sin(m) * d;
		const cz = cos(m) * d;
		for (let j = 0; j <= k; j++) {
			const a = m - PI / n + ((j / k) * TAU) / n;
			out.push([cx + sin(a) * r, cz + cos(a) * r]);
		}
		const m2 = ((i + 1.5) / n) * TAU;
		const e = [sin(m + PI / n), cos(m + PI / n)];
		const p = out[out.length - 1];
		const c2 = [sin(m2) * d + e[0] * r, cos(m2) * d + e[1] * r];
		for (let j = 1; j < 4; j++) out.push([lerp(p[0], c2[0], j / 4), lerp(p[1], c2[1], j / 4)]);
	}
	return out;
};
const arc = (cx, cy, r, a0, a1, n = 7) =>
	Array.from({ length: n + 1 }, (_, i) => {
		const a = lerp(a0, a1, i / n);
		return [cx + cos(a) * r, cy + sin(a) * r];
	});
const fan = (y, r, n = 3) => Array.from({ length: n }, (_, i) => [(r * i) / n, y]);
// profiles, bottom to top: [distance from the middle, height], both about 1
const slab = q => {
	const r = max(0.05, q);
	return [
		...fan(-1, 1 - r),
		...arc(1 - r, -1 + r, r, -PI / 2, 0),
		...[0.25, 0.5, 0.75].map(t => [1, lerp(-1 + r, 1 - r, t)]),
		...arc(1 - r, 1 - r, r, 0, PI / 2),
		...fan(1, 1 - r).reverse(),
	];
};
const spire = q => {
	const b = max(0.05, q * 0.5);
	const t = max(0.04, q * 0.35);
	const top = [t, 1 - t * 1.2];
	return [
		...fan(-1, 1 - b),
		...arc(1 - b, -1 + b, b, -PI / 2, 0.3),
		...[0.2, 0.4, 0.6, 0.8].map(k => {
			const s = [1 - b + cos(0.3) * b, -1 + b + sin(0.3) * b];
			return [lerp(s[0], top[0], k), lerp(s[1], top[1], k)];
		}),
		...arc(0, 1 - t * 1.6, t * 1.05, 0.3, PI / 2, 6),
	];
};
const ball = f => Array.from({ length: 31 }, (_, i) => f(-PI / 2 + (i / 30) * PI));
// A smooth face: half width, front and back at each height, in metres from the head joint
const RX = [
	-0.052, -0.046, -0.034, -0.018, 0.004, 0.03, 0.055, 0.08, 0.105, 0.13, 0.155, 0.18, 0.198, 0.21, 0.214,
];
const RW = [
	0.004, 0.021, 0.037, 0.051, 0.064, 0.076, 0.086, 0.0925, 0.094, 0.093, 0.087, 0.073, 0.052, 0.026, 0.002,
];
const RF = [
	0.06, 0.077, 0.087, 0.094, 0.099, 0.102, 0.103, 0.105, 0.108, 0.107, 0.1, 0.083, 0.06, 0.03, 0.002,
];
const RB = [
	0.003, 0.012, 0.031, 0.05, 0.068, 0.084, 0.096, 0.104, 0.108, 0.107, 0.099, 0.082, 0.058, 0.029, 0.002,
];
const along = (T0, y) => {
	const T = T0.map(v => v * v);
	/* squares: a dome is round at the top, not pointed */ let i = 0;
	while (i < RX.length - 2 && y > RX[i + 1]) i++;
	const t = min(1, max(0, (y - RX[i]) / (RX[i + 1] - RX[i])));
	const m = j => {
		const p = max(0, j - 1);
		const q = min(T.length - 1, j + 1);
		return (T[q] - T[p]) / (RX[q] - RX[p]);
	};
	const h = RX[i + 1] - RX[i];
	const u = t * t;
	const w = u * t;
	const r =
		(2 * w - 3 * u + 1) * T[i] +
		(w - 2 * u + t) * h * m(i) +
		(3 * u - 2 * w) * T[i + 1] +
		(w - u) * h * m(i + 1);
	return Math.sqrt(max(1e-6, r));
};
const hill = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const step = (a, b, x) => {
	x = min(1, max(0, (x - a) / (b - a)));
	return x * x * (3 - 2 * x);
};
const faceAt = (yy, o, n = 80) => {
	const y = yy * 0.13 + 0.084;
	const low = step(0.035, -0.045, y);
	const w = max(
		0.001,
		(along(RW, y) + 0.01 * (o.cheeks || 0) * hill(y, 0.012, 0.028)) * (1 - 0.34 * (o.chin || 0) * low),
	);
	const f = along(RF, y) + 0.007 * (o.chin || 0) * low;
	const b = along(RB, y);
	const e = lerp(0.86, 1.12, max(low, step(0.15, 0.21, y)));
	return Array.from({ length: n }, (_, i) => {
		const a = (i / n) * TAU;
		const s = sin(a);
		const c = cos(a);
		const fr = c > 0 ? c : 0;
		const t = abs(a > PI ? a - TAU : a);
		let z = c > 0 ? f * c ** e : -b * (-c) ** 0.95;
		const x = (s < 0 ? -1 : 1) * w * abs(s) ** (c > 0 ? lerp(0.92, 1, low) : 1);
		z +=
			fr *
			fr *
			(0.011 * (o.brow ?? 0) * hill(y, 0.088, 0.015) +
				(0.0035 + 0.0125 * (o.ridge || 0)) * hill(t, 0, 0.2) * step(-0.012, 0.012, y) * step(0.105, 0.06, y) -
				0.005 * hill(y, 0.056, 0.017) * hill(t, 0.46, 0.24));
		return [x / 0.13, z / 0.13];
	});
};
export const SHAPES = {
	face: { n: 'Smooth face', at: faceAt, y: [-1.046, 1], fit: 1.03 },
	ball: { n: 'Ball', sides: 0, prof: () => ball(a => [cos(a), sin(a)]) },
	egg: { n: 'Egg', sides: 0, prof: () => ball(a => [cos(a) * (0.96 - 0.17 * sin(a)), sin(a) * 1.16]) },
	box: { n: 'Box', sides: 4, prof: slab, q: 0.22, fit: 0.92 },
	can: { n: 'Can', sides: 0, prof: slab, q: 0.16, fit: 0.96 },
	pill: {
		n: 'Pill',
		sides: 0,
		prof: () => [
			...ball(a => [cos(a), sin(a)])
				.slice(0, 16)
				.map(p => [p[0], p[1] - 0.42]),
			...ball(a => [cos(a), sin(a)])
				.slice(15)
				.map(p => [p[0], p[1] + 0.42]),
		],
		fit: 0.86,
	},
	cone: { n: 'Cone', sides: 0, prof: spire, q: 0.3, fit: 1.1 },
	pyramid: { n: 'Pyramid', sides: 4, prof: spire, q: 0.14, fit: 1.06 },
	prism: { n: 'Three sides', sides: 3, prof: slab, q: 0.2, fit: 0.92 },
	hex: { n: 'Six sides', sides: 6, prof: slab, q: 0.12, fit: 0.96 },
	gem: {
		n: 'Gem',
		sides: 8,
		q: 0.05,
		prof: () => {
			const P = [
				[0, -1.15],
				[1, 0.18],
				[1, 0.24],
				[0.62, 0.82],
				[0.58, 0.86],
				[0, 0.86],
			];
			const o = [];
			for (let i = 0; i < P.length - 1; i++)
				for (let j = 0; j < 4; j++)
					o.push([lerp(P[i][0], P[i + 1][0], j / 4), lerp(P[i][1], P[i + 1][1], j / 4)]);
			o.push(P[P.length - 1]);
			return o;
		},
		fit: 1.04,
	},
	drop: {
		n: 'Drop',
		sides: 0,
		prof: () => [
			...ball(a => [cos(a), sin(a) - 0.12]).slice(0, 20),
			...Array.from({ length: 12 }, (_, i) => {
				const t = (i + 1) / 12;
				const a0 = -PI / 2 + (19 / 30) * PI;
				const r0 = cos(a0);
				const y0 = sin(a0) - 0.12;
				return [r0 * (1 - t) ** 1.25 * (1 + 0.25 * t), lerp(y0, 1.62, t ** 0.9)];
			}),
		],
		fit: 0.94,
	},
	star: {
		n: 'Star',
		flat: q =>
			Array.from({ length: 10 }, (_, i) => {
				const a = (i / 10) * TAU;
				const r = i % 2 ? 0.6 : 1.22;
				return [sin(a) * r, cos(a) * r - 0.04];
			}),
		q: 0.3,
	},
	heart: {
		n: 'Heart',
		flat: () =>
			Array.from({ length: 44 }, (_, i) => {
				const t = (i / 44) * TAU;
				return [
					1.12 * sin(t) ** 3,
					(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 15.2 + 0.12,
				];
			}),
		q: 0.3,
	},
	cloud: {
		n: 'Cloud',
		flat: () =>
			Array.from({ length: 60 }, (_, i) => {
				const t = (i / 60) * TAU;
				const r = 0.92 + 0.15 * abs(sin(t * 3.5));
				return [sin(t) * r * 1.16, cos(t) * r * 0.84];
			}),
		q: 0.5,
	},
};
// Rounds the points of an outline
const soften = (P, q) => {
	if (P.length > 20) return P;
	const o = [];
	const n = P.length;
	for (let i = 0; i < n; i++) {
		const a = P[(i + n - 1) % n];
		const b = P[i];
		const c = P[(i + 1) % n];
		const k = min(0.48, 0.1 + q * 0.4);
		const s = [lerp(b[0], a[0], k), lerp(b[1], a[1], k)];
		const e = [lerp(b[0], c[0], k), lerp(b[1], c[1], k)];
		for (let j = 0; j <= 5; j++) {
			const t = j / 5;
			const u = 1 - t;
			o.push([
				u * u * s[0] + 2 * u * t * b[0] + t * t * e[0],
				u * u * s[1] + 2 * u * t * b[1] + t * t * e[1],
			]);
		}
	}
	return o;
};
// o: size, wide, tall, deep, round, taper: -1 to 1
export function measure(J, kind, o = {}) {
	const S = SHAPES[kind] || SHAPES.ball;
	const { c, r } = headBox(J);
	const k = r * (S.fit || 1) * (1 + (o.size || 0) * 0.35);
	const q = min(
		1,
		max(0, (S.q ?? 0.2) + (o.round || 0) * ((o.round || 0) > 0 ? 1 - (S.q ?? 0.2) : (S.q ?? 0.2))),
	);
	return {
		S,
		c,
		q,
		w: k * (1 + (o.wide || 0) * 0.45),
		h: k * (1 + (o.tall || 0) * 0.45),
		d: k * (1 + (o.deep || 0) * 0.45) * (S.flat ? 0.52 : 1),
		taper: o.taper || 0,
	};
}
const wide = (m, y) => 1 + m.taper * 0.34 * y; // y -1 bottom, 1 top
export function shapeHead(J, kind, o = {}) {
	const m = measure(J, kind, o);
	const { S, c, q } = m;
	const n = J[H('C_Neck')];
	let P;
	if (S.at)
		P = Array.from({ length: 49 }, (_, i) => {
			const t = i / 48;
			const y = lerp(S.y[0], S.y[1], 0.5 - 0.5 * cos(PI * t));
			return S.at(y, o).map(p => [
				c[0] + p[0] * m.w * wide(m, y),
				c[1] + y * m.h,
				c[2] + p[1] * m.d * wide(m, y),
			]);
		});
	else if (S.flat) {
		const L = soften(S.flat(q), q);
		const b = 0.1 + q * 0.34;
		const V = [
			[0, -1],
			[0.45, -1],
			[1 - b * 0.75, -1],
			[1 - b * 0.32, -1 + b * 0.28],
			[1, -1 + b],
			[1, -0.3],
			[1, 0.3],
			[1, 1 - b],
			[1 - b * 0.32, 1 - b * 0.28],
			[1 - b * 0.75, 1],
			[0.45, 1],
			[0, 1],
		];
		P = V.map(([s, z]) =>
			L.map(p => [c[0] + p[0] * s * m.w * wide(m, p[1] * s), c[1] + p[1] * s * m.h, c[2] + z * m.d]),
		);
	} else {
		const L = ring(S.sides, q);
		P = S.prof(q).map(([r, y]) =>
			L.map(p => [c[0] + p[0] * r * m.w * wide(m, y), c[1] + y * m.h, c[2] + p[1] * r * m.d * wide(m, y)]),
		);
	}
	const nv = P.length - 1;
	const nu = P[0].length;
	return solid(
		'wholehead',
		'cloth',
		[H('C_Head'), H('C_Neck')],
		b => {
			b.skin(
				() => [0, 1],
				() =>
					b.grid((u, v) => P[Math.round(v * nv)][Math.round(u * nu) % nu], nu, nv, {
						raw: 1,
						soft: 1,
						col: R(0),
					}),
			);
			b.skin(
				p => {
					const t = min(1, max(0, (p[1] - n[1]) / 0.05));
					return t > 0.5 ? [0, 1] : [1, 1];
				},
				() =>
					b.tube(
						[
							[0, n[1] - 0.014, n[2] + 0.004],
							[0, min(c[1] - m.h * 0.55, n[1] + 0.075), c[2] - 0.01],
						],
						[0.046, 0.04],
						{ nu: 24, nv: 8, soft: 1, col: R(1) },
					),
			);
		},
		{ space: 'head' },
	);
}
// How far the surface is from the middle in a direction: hair layers use this to lie on any shape
export function surfaceOf(J, kind, o = {}) {
	const m = measure(J, kind, o);
	const { S, c, q } = m;
	const rows = S.at && Array.from({ length: 41 }, (_, i) => S.at(lerp(S.y[0], S.y[1], i / 40), o));
	const L = S.at ? [] : S.flat ? soften(S.flat(q), q) : ring(S.sides, q);
	const polar = (P, a) => {
		let best = 0;
		for (let i = 0; i < P.length; i++) {
			const [x0, y0] = P[i];
			const [x1, y1] = P[(i + 1) % P.length];
			const dx = sin(a);
			const dy = cos(a);
			const ex = x1 - x0;
			const ey = y1 - y0;
			const D = dx * ey - dy * ex;
			if (abs(D) < 1e-9) continue;
			const t = (x0 * ey - y0 * ex) / D;
			const s = (x0 * dy - y0 * dx) / D;
			if (t > best && s >= -1e-3 && s <= 1.001) best = t;
		}
		return best || 1;
	};
	const tab = rows?.map(P => Array.from({ length: 64 }, (_, i) => polar(P, (i / 64) * TAU)));
	const V = S.flat || S.at ? null : S.prof(q);
	const at = y => {
		let r = 0;
		for (let i = 0; i < V.length - 1; i++) {
			const [r0, y0] = V[i];
			const [r1, y1] = V[i + 1];
			if (y >= min(y0, y1) && y <= max(y0, y1))
				r = max(r, lerp(r0, r1, y1 === y0 ? 0.5 : (y - y0) / (y1 - y0)));
		}
		return r;
	};
	const inside = (x, y, z) => {
		x /= m.w;
		y /= m.h;
		z /= m.d;
		if (S.at) {
			const v = ((y - S.y[0]) / (S.y[1] - S.y[0])) * 40;
			if (v <= 0 || v >= 40) return false;
			const a = ((((atan2(x, z) / TAU) % 1) + 1) % 1) * 64;
			const i = Math.floor(v);
			const j = Math.floor(a);
			const fv = v - i;
			const fa = a - j;
			const T = (r, k) => tab[r][k % 64];
			return (
				hypot(x, z) <
				lerp(lerp(T(i, j), T(i, j + 1), fa), lerp(T(i + 1, j), T(i + 1, j + 1), fa), fv) * wide(m, y)
			);
		}
		if (S.flat) return abs(z) < 1 && hypot(x, y) < polar(L, atan2(x, y));
		const r = at(y) * wide(m, y);
		return r > 0 && hypot(x, z) < polar(L, atan2(x, z)) * r;
	};
	return {
		c,
		R: d => {
			let a = 0;
			let b = 0.5;
			for (let i = 0; i < 16; i++) {
				const t = (a + b) / 2;
				inside(d[0] * t, d[1] * t, d[2] * t) ? (a = t) : (b = t);
			}
			return a;
		},
	};
}
