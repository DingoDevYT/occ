// Trinkets: small things worn at the neck, wrist and hands, clipped to clothes, or carried on the back
import { TAU, PI, spow } from '../js/geo.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { R, WEARFN } from './gear.js';
import { Cloth, skinCut, hang } from './wear.js';
import { KIT, TIER, TRIM, cached, seat } from './trim.js';
import { rest } from './rest.js';
import { roundNeck, linkOf } from './neck.js';
import './neckwear.js';
const {
	Kit,
	M,
	S,
	sideOf,
	add,
	sub,
	norm,
	cross,
	based,
	ARMAT,
	TRUNK,
	band,
	spot,
	outline,
	slab,
	frameOf,
	barOf,
	stud,
	buckleOn,
	pouchOn,
	bowOn,
	ribbon,
	shoulderPath,
	finish,
	it,
	many,
	OPT,
} = KIT;
const { sin, cos, abs, min, max, hypot, round, floor, sqrt } = Math;
const LV = { neck: 5.85, wrist: 5.62, clip: 5.88, back: 7.2 };
const hipSide = o => (o.side === 'right' ? -1 : 1);

// shared parts A joint for something that hangs from a, with its lowest point at e
const hangs = (id, parent, a, e, n, o = {}) => {
	const L = hypot(...sub(e, a)) || 0.03;
	return {
		id,
		bones: [
			{ id, at: a, parent },
			{ id: id + '_end', at: e, parent: id },
		],
		spring: {
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: o.hz || clamp(0.55 / sqrt(L), 1.6, 3.2),
			damp: o.damp ?? 0.62,
			bend: o.bend ?? 0.3,
			ride: { follow: 0.96, firm: 2.4, carry: 0.35 },
			sag: 0,
			flare: 0,
			wall: [n, 0.003],
		},
	};
};
const pinned = l => ({ pinned: 1, addBones: l.flatMap(h => h.bones), springs: l.map(h => h.spring) });
// Flat measures at one place: s sideways, y up, k away from the body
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
// A flat shape cut from an outline of points [x, y] round its middle
const poly = (q, Z, pts, o) => {
	const { s = 0, y = 0, k0 = 0.004, k1 = 0.008, r = 0, z = 1, dome = 0.0006 } = o;
	const rows = [
		[0, k1 + dome],
		[0.8, k1 + dome * 0.4],
		[1, k1 - 0.0012],
		[1, k0],
		[0, k0],
	];
	q.grid(
		(u, v) => {
			const p = pts[round(u * pts.length) % pts.length];
			const [f, k] = rows[round(v * 4)];
			return Z.map(s + p[0] * f * z, y + p[1] * f * z, k);
		},
		pts.length,
		4,
		{ raw: 1, soft: 1, col: R(r) },
	);
};
const ring = (n, f) =>
	Array.from({ length: n }, (_, i) => {
		const a = (i / n) * TAU;
		const r = f(a, i);
		return [r * sin(a), r * cos(a)];
	});
const STAR = ring(10, (a, i) => (i % 2 ? 0.46 : 1));
const HEART = Array.from({ length: 18 }, (_, i) => {
	const a = (i / 18) * TAU;
	return [sin(a) ** 3, (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16 + 0.12];
});
const CROSS = [
	[0.24, 1],
	[0.24, 0.38],
	[0.72, 0.38],
	[0.72, -0.08],
	[0.24, -0.08],
	[0.24, -1],
	[-0.24, -1],
	[-0.24, -0.08],
	[-0.72, -0.08],
	[-0.72, 0.38],
	[-0.24, 0.38],
	[-0.24, 1],
];
const TAG = Array.from({ length: 16 }, (_, i) => outline(i / 16, 0.58, 1, 0.5));
const DISC = ring(18, () => 1);
const FLOWER = ring(30, a => 0.78 + 0.26 * cos(a * 5));
const SHIELD = [
	[0, 0.92],
	[0.8, 1],
	[0.86, 0.1],
	[0.56, -0.62],
	[0, -1],
	[-0.56, -0.62],
	[-0.86, 0.1],
	[-0.8, 1],
];
const BOLT = [
	[0.1, 1],
	[0.52, 1],
	[0.22, 0.22],
	[0.62, 0.22],
	[-0.28, -1],
	[-0.02, -0.1],
	[-0.5, -0.1],
];
const ball = (q, Z, s, y, k, a, b, d, r, nu = 12, nv = 8) =>
	q.grid(
		(u, v) => {
			const e = PI * (v - 0.5);
			const t = TAU * u;
			return Z.map(s + a * cos(e) * sin(t), y + b * sin(e), k + d * cos(e) * cos(t));
		},
		nu,
		nv,
		{ raw: 1, soft: 1, col: R(r) },
	);
// A turned shape about an upright axis: rows of [radius, height, region]
const turned = (q, Z, rows, o = {}) => {
	const { s = 0, y = 0, k = 0, rot = 0, nu = 14, squash = 1 } = o;
	const n = rows.length - 1;
	const c = cos(rot);
	const d = sin(rot);
	q.grid(
		(u, v) => {
			const [r, h] = rows[round(v * n)];
			const a = TAU * u;
			const x = r * sin(a);
			return Z.map(s + x * c - h * d, y + x * d + h * c, k + r * cos(a) * squash);
		},
		nu,
		n,
		{ raw: 1, soft: 1, col: (u, v) => R(rows[min(n, floor(v * n + 0.001))][2] ?? 0) },
	);
};
// Places along a path over a surface, with a frame at each. path(v) -> [angle, along, lift]
const track = (P, path, n) => {
	const Q = Array.from({ length: n + 1 }, (_, i) => {
		const [a, t, k = 0] = path(i / n);
		const b = P.at(a, t, 0);
		const p = P.at(a, t, k);
		return { b, p, n: norm(sub(P.at(a, t, 0.02), b)) };
	});
	Q.forEach((q, i) => {
		const d = norm(sub(Q[min(n, i + 1)].p, Q[max(0, i - 1)].p));
		q.t = d;
		q.s = norm(cross(q.n, d));
		q.n = norm(cross(d, q.s));
	});
	return Q;
};
// A cord, or a fine chain when bead is set. flatness squashes it into a ribbon
function rope(c, P, path, n, rad, o = {}) {
	const Q = track(P, path, n);
	const nu = o.nu || 5;
	c.sheet({
		nu,
		nv: n,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		r: o.r ?? 0,
		ri: 0,
		c: v => Q[round(v * n)].p,
		w: (p, u, v) => o.w || c.wt(Q[round(v * n)].b, P.reg),
		P: (u, v) => {
			const i = round(v * n);
			const q = Q[i];
			const a = TAU * u;
			const r = rad * (o.bead ? (i % 2 ? 1.25 : 0.62) : 1);
			return based(add(add(q.p, q.s, cos(a) * r * (o.wide || 1)), q.n, sin(a) * r), q.b);
		},
	});
	return Q;
}
function links(c, P, path, n, z, o = {}) {
	for (const [i, q] of track(P, path, n).entries()) {
		const e0 = i % 2;
		c.add(
			b =>
				b.grid(
					(u, v) => {
						const e = TAU * u;
						const f = TAU * v;
						const r = 0.2 * z;
						const X = (z + r * cos(f)) * cos(e);
						const Y = (z * 0.62 + r * cos(f)) * sin(e);
						const N = r * sin(f);
						const A = e0 ? N : Y;
						const B = e0 ? Y : N;
						return add(add(add(q.p, q.t, X), q.s, A), q.n, B);
					},
					7,
					4,
					{ raw: 1, soft: 1, col: R(o.r ?? 5) },
				),
			o.w || c.wt(q.b, P.reg),
			q.b,
		);
	}
}

// neck

const swing = (id, J, L, o) => {
	const q = J[H('C_Neck')];
	const a = [0, q[1] - 0.07, q[2] + 0.08];
	return hangs(id, H('C_UpperChest'), a, [a[0], a[1] - L, a[2]], [0, 0, 1], o);
};
const PENDANT = { star: STAR, heart: HEART, cross: CROSS, tag: TAG };
const charm = (q, Z, kind, y, z, r = 5) => {
	if (kind === 'gem')
		q.grid(
			(u, v) => {
				const [f, k] = [
					[0, 0.0088],
					[0.44, 0.0086],
					[0.8, 0.007],
					[1, 0.004],
					[0.7, 0.001],
					[0, 0],
				][round(v * 5)];
				const a = TAU * (u + 1 / 12);
				return Z.map(z * f * sin(a) * 0.78, y + z * f * cos(a), 0.002 + k);
			},
			6,
			5,
			{ raw: 1, soft: 1, col: R(4) },
		);
	else if (kind === 'tooth')
		turned(
			q,
			Z,
			[
				[0, 0.9 * z, r],
				[0.34 * z, 0.8 * z, r],
				[0.36 * z, 0.45 * z, 0],
				[0.27 * z, -0.1 * z, 0],
				[0.12 * z, -0.7 * z, 0],
				[0, -1 * z, 0],
			],
			{ y, k: 0.006, nu: 8, squash: 0.7 },
		);
	else {
		poly(q, Z, PENDANT[kind] || STAR, { y, z, k0: 0.002, k1: 0.0065, r });
		if (kind === 'tag')
			for (const e of [0.25, -0.1, -0.45])
				slab(q, Z, { y: y + e * z, W: z * 0.36, H: z * 0.06, k0: 0.006, k1: 0.0076, r: 2, nu: 8 });
	}
};
const necklace = (J, o = {}) => {
	const s = o.s || 'thin';
	const z = 1 + S(o, 'size') * 0.35;
	const drop = 0.062 * (1 + S(o, 'len') * 0.55);
	const kind = o.pendant ?? 'star';
	const h = kind !== 'none' && swing('pendant', J, 0.034 * z);
	return roundNeck('necklace', J, {
		on: 'chain',
		...(h ? { joints: [h] } : {}),
		draw(N) {
			const fine = d => {
				const C = N.hang({ drop: d, lift: 0.002 * z });
				N.beads(C, 0.0019 * z);
				return C;
			};
			const k = linkOf(0.0086 * z, 0.0018 * z);
			let C;
			if (s === 'chunky') N.links((C = N.hang({ drop, ...k })), k);
			else C = fine(drop);
			if (s === 'double') C = fine(drop * 1.75);
			if (h) {
				const Z = N.front(C, { L: 0.034 * z, W: 0.0135 * z });
				N.hinge(h.id, Z.map(0, 0, 0.004), Z.map(0, -0.034 * z, 0.006));
				Z.add(
					q => {
						frameOf(q, Z, { W: 0.003, H: 0.0036, y: -0.003, k: 0.0045, t: 0.0011, nu: 10, nv: 5 });
						charm(q, Z, kind, -0.02 * z, 0.0135 * z);
					},
					[[h.id, 1]],
				);
			}
		},
	});
};
const lanyard = (J, o = {}) => {
	const h = swing('lanyard', J, 0.094, { bend: 0.24 });
	return roundNeck('necklace', J, {
		on: 'chain',
		joints: [h],
		draw(N) {
			const C = N.loop({ drop: 0.18 * (1 + S(o, 'len') * 0.35), lift: 0.0008 });
			N.ribbon(C, 0.0115, 0.0018);
			const Z = N.front(C, { L: 0.09, W: 0.027 });
			N.hinge(h.id, Z.map(0, 0.004, 0.005), Z.map(0, -0.09, 0.008));
			Z.add(
				q => {
					slab(q, Z, { y: -0.006, W: 0.006, H: 0.008, k0: 0.001, k1: 0.0085, r: 5, nu: 12 });
					slab(q, Z, { y: -0.05, W: 0.027, H: 0.036, k0: 0.0025, k1: 0.0065, r: 6, e: 0.3 });
					slab(q, Z, { y: -0.053, W: 0.0225, H: 0.028, k0: 0.006, k1: 0.0074, r: 3, e: 0.25 });
					slab(q, Z, {
						s: -0.0085,
						y: -0.044,
						W: 0.0095,
						H: 0.012,
						k0: 0.007,
						k1: 0.0084,
						r: 4,
						e: 0.25,
						nu: 12,
					});
					for (const e of [-0.036, -0.043, -0.05])
						slab(q, Z, { s: 0.012, y: e, W: 0.007, H: 0.0014, k0: 0.007, k1: 0.0082, r: 2, nu: 8 });
					slab(q, Z, { y: -0.069, W: 0.017, H: 0.003, k0: 0.007, k1: 0.0082, r: 0, nu: 8 });
				},
				[[h.id, 1]],
			);
		},
	});
};
const bellCollar = (J, o = {}) => {
	const z = 1 + S(o, 'size') * 0.3;
	const w = 0.017;
	const h = swing('bell', J, 0.028 * z, { bend: 0.28 });
	return roundNeck('necklace', J, {
		on: 'band',
		joints: [h],
		draw(N) {
			const C = N.band({ w });
			N.ribbon(C, w, 0.0034, { nu: 64, edge: 6 });
			const Z = N.front(C, { L: 0.03 * z, W: 0.0128 * z });
			N.hinge(h.id, Z.map(0, -0.004, 0.005), Z.map(0, -0.03 * z, 0.012));
			Z.add(
				q => {
					const y = -w / 2;
					frameOf(q, Z, { W: 0.0034, H: 0.004, y, k: 0.005, t: 0.0012, nu: 10, nv: 4 });
					ball(q, Z, 0, y - 0.0155 * z, 0.0128 * z, 0.0128 * z, 0.0128 * z, 0.0118 * z, 5, 18, 11);
					slab(q, Z, {
						y: y - 0.0195 * z,
						W: 0.0078 * z,
						H: 0.0013,
						k0: 0.018 * z,
						k1: 0.0252 * z,
						r: 2,
						nu: 8,
					});
				},
				[[h.id, 1]],
			);
			buckleOn(N.kit, N.strap(C), PI, 0, w, { k: 0.003, lite: 1 });
		},
	});
};
const cone = (q, Z, r, h, k = 0.004) =>
	q.grid(
		(u, v) => {
			const [f, e] = [
				[0, h],
				[0.12, h * 0.97],
				[1, 0],
			][round(v * 2)];
			return Z.map(r * f * sin(TAU * u), r * f * cos(TAU * u), k + e);
		},
		9,
		2,
		{ raw: 1, soft: 1, col: R(5) },
	);
const spikeCollar = (J, o = {}) => {
	const w = 0.02;
	const n = 9;
	const z = 1 + S(o, 'size') * 0.4;
	return roundNeck('necklace', J, {
		on: 'band',
		draw(N) {
			const C = N.band({ w });
			const P = N.strap(C);
			N.ribbon(C, w, 0.0034, { nu: 64 });
			for (let i = 0; i < n; i++) {
				const Z = spot(N.kit, P, (i - (n - 1) / 2) * 0.46, 0);
				Z.add(q => cone(q, Z, 0.005, 0.015 * z, 0.003));
			}
			buckleOn(N.kit, P, PI, 0, w, { k: 0.003, lite: 1 });
		},
	});
};
// A square cloth folded to a triangle, point in front, knotted behind
const bandana = (J, o = {}) => {
	const len = 0.11 * (1 + S(o, 'len') * 0.4);
	const nu = 28;
	const nv = 16;
	return roundNeck('necklace', J, {
		on: 'chain',
		draw(N) {
			const C = N.full()
				? N.nest({ h: 0.013, w: 0.006, taut: 1 })[0]
				: N.loop({ drop: 0.014, lift: 0.0028, side: 0.004, slack: 0 });
			const rel = C.rel;
			const c = N.kit;
			const F = Array.from({ length: 65 }, (_, i) => C.at(i / 64));
			c.sheet({
				nu: 64,
				nv: 6,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				sg: 1,
				r: 0,
				w: (p, u) => F[round(u * 64)].w,
				P: (u, v) => {
					const f = F[round(u * 64)];
					const a = TAU * v;
					const k = 0.0052 + 0.0011 * sin(u * TAU * 5 + a * 2);
					return add(add(f.p, f.s, sin(a) * 0.0135), f.n, 0.005 - cos(a) * k);
				},
			});
			const y0 = C.turn(0).p[1];
			c.sheet({
				nu,
				nv,
				inn: 'all',
				solid: 1,
				th: 0.0026,
				sg: 0,
				ri: 2,
				r: (u, v) => (v < 1 / nv ? 6 : 0),
				c: v => [0, lerp(y0 - len, y0, v), rel.Q[2]],
				w: p => rel.bones(p),
				P: (u, v) => {
					const x = u * 2 - 1;
					const a = x * 1.04 * lerp(0.74, 1, v);
					const top = C.turn(a).p[1] - 0.004;
					const y = lerp(top - 0.008 - len * (1 - abs(x)) ** 0.95, top, round(v * nv) === 1 ? 0.05 : v);
					const p = rel.at(
						a,
						rel.high(a, y),
						0.0062 + 0.003 * sin(x * 7 + 1) * (1 - v) + 0.004 * sin(v * PI),
					);
					const f = C.turn(a);
					const g = smooth(0.55, 1, v);
					return p.map((q, k) => lerp(q, f.p[k] + f.n[k] * 0.0085, g));
				},
			});
			const Z = N.front(C, { u: 0 });
			const B = C.at(0);
			const X = norm(cross([0, 1, 0], B.n));
			Z.map = (s, y, k) => [0, 1, 2].map(i => B.p[i] + X[i] * s + (i === 1 ? y : 0) + B.n[i] * k);
			Z.add(q => {
				ball(q, Z, 0, 0, 0.012, 0.013, 0.011, 0.01, 0, 14, 9);
				for (const sd of [1, -1])
					slab(q, Z, {
						s: sd * 0.02,
						y: -0.014,
						W: 0.021,
						H: 0.0085,
						k0: 0.006,
						k1: 0.0105,
						rot: -sd * 0.7,
						r: 0,
						tip: 0.006,
						nu: 12,
					});
			});
		},
	});
};
const bolo = (J, o = {}) => {
	const L = 0.11 * (1 + S(o, 'len') * 0.4);
	const hs = [1, -1].map(sd => swing('bolo' + (sd > 0 ? 'a' : 'b'), J, sd > 0 ? L : L * 0.88, { bend: 0.2 }));
	return roundNeck('necklace', J, {
		on: 'chain',
		joints: hs,
		draw(N) {
			const C = N.loop({ drop: 0.052, lift: 0.0026 });
			N.cord(C, 0.0026);
			const Z = N.front(C, { L: L + 0.012, W: 0.012 });
			[1, -1].forEach((sd, i) => {
				const l = sd > 0 ? L : L * 0.88;
				N.hinge(hs[i].id, Z.map(sd * 0.004, -0.01, 0.004), Z.map(sd * 0.01, -l, 0.006));
				Z.add(
					q => {
						barOf(q, Z, { s0: sd * 0.0045, s1: sd * 0.01, y0: -0.006, y1: -l, k: 0.0045, t: 0.0026, r: 0 });
						turned(
							q,
							Z,
							[
								[0, 0.01, 5],
								[0.0034, 0.009, 5],
								[0.004, -0.004, 5],
								[0, -0.013, 5],
							],
							{ s: sd * 0.01, y: -l - 0.004, k: 0.0045, nu: 10 },
						);
					},
					[[hs[i].id, 1]],
				);
			});
			Z.add(q => {
				poly(
					q,
					Z,
					ring(20, () => 1).map(p => [p[0] * 0.78, p[1]]),
					{ z: 0.0185, k0: 0.001, k1: 0.0085, r: 5, dome: 0.002 },
				);
				poly(
					q,
					Z,
					ring(16, () => 1).map(p => [p[0] * 0.74, p[1]]),
					{ z: 0.0115, k0: 0.008, k1: 0.0122, r: 4, dome: 0.0022 },
				);
			});
		},
	});
};
const medal = (J, o = {}) => {
	const z = 1 + S(o, 'size') * 0.3;
	const h = swing('medal', J, 0.054 * z);
	return roundNeck('necklace', J, {
		on: 'chain',
		joints: [h],
		draw(N) {
			const C = N.loop({ drop: 0.135 * (1 + S(o, 'len') * 0.4), lift: 0.0008 });
			N.ribbon(C, 0.019, 0.0018, { r: 0, edge: 6 });
			const Z = N.front(C, { L: 0.05 * z, W: 0.0215 * z });
			N.hinge(h.id, Z.map(0, 0.004, 0.005), Z.map(0, -0.05 * z, 0.008));
			Z.add(
				q => {
					frameOf(q, Z, { W: 0.0095, H: 0.0048, y: -0.002, k: 0.003, t: 0.0015, nu: 14, nv: 5 });
					poly(q, Z, DISC, { y: -0.028 * z, z: 0.0215 * z, k0: 0.001, k1: 0.0065, r: 5 });
					poly(q, Z, DISC, { y: -0.028 * z, z: 0.0165 * z, k0: 0.006, k1: 0.0072, r: 4 });
					poly(q, Z, STAR, { y: -0.028 * z, z: 0.0125 * z, k0: 0.0065, k1: 0.009, r: 5 });
				},
				[[h.id, 1]],
			);
		},
	});
};
// Goggles pulled down round the neck
const goggles = (J, o = {}) => {
	const z = 1 + S(o, 'size') * 0.2;
	return roundNeck('necklace', J, {
		on: 'chain',
		draw(N) {
			const C = N.loop({ drop: 0.034, lift: 0.0008 });
			N.ribbon(C, 0.018, 0.0032, { r: 3 });
			const Z = N.front(C, { L: 0.03, W: 0.05, gap: 0.002 });
			Z.add(q => {
				for (const sd of [1, -1]) {
					const x = sd * 0.03 * z;
					const tip = (s, k) => k - (0.01 * abs(s)) / 0.03;
					const L = { map: (s, y, k) => Z.map(s, y - 0.1 * k, tip(s, k)) };
					q.grid(
						(u, v) => {
							const [f, k] = [
								[0.86, 0.02],
								[1, 0.029],
								[1.06, 0.026],
								[1.08, 0.01],
								[0.96, 0.004],
							][round(v * 4)];
							const [a, b] = outline(u, 0.0245 * z * f, 0.0205 * z * f, 0.7);
							return L.map(x + a, b, k + 0.012);
						},
						18,
						4,
						{ raw: 1, soft: 1, open: 1, flip: false, col: R(0) },
					);
					q.grid(
						(u, v) => {
							const f = v;
							const [a, b] = outline(u, 0.0215 * z * f, 0.0178 * z * f, 0.7);
							return L.map(x + a, b, 0.0345 + 0.0045 * (1 - f * f));
						},
						16,
						3,
						{ raw: 1, soft: 1, col: R(4) },
					);
					frameOf(q, L, { s: x, W: 0.0235 * z, H: 0.0196 * z, k: 0.0405, t: 0.0022, e: 0.7, nu: 18, nv: 5 });
				}
				slab(q, Z, { W: 0.007, H: 0.0052, k0: 0.012, k1: 0.026, y: -0.003, r: 5, nu: 12 });
			});
		},
	});
};

// wrist and arm
const wristX = (m, v, d = 0.925) => lerp(m.sh[0], m.wr[0], clamp(d + v * 0.06, 0.6, 0.985));
const wristed = (c, o, w = 0.01) =>
	finish(c, 'wrist', 'arm', LV.wrist, { side: o.side || 'left' }, { win: w, hull: 1, gap: 0.007 });
const round1 = (t, k) => v => [TAU * v, t, k];
const bracelet = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const t = wristX(m, S(o, 'height'));
	const z = 1 + S(o, 'size') * 0.4;
	c.half(c => {
		if (o.kind === 'links') links(c, P, round1(t, 0.0045), 17, 0.006 * z);
		else if (o.kind === 'charms') {
			rope(c, P, round1(t, 0.002), 34, 0.0019 * z, { bead: 1, r: 5 });
			[STAR, HEART, DISC].forEach((s, i) => {
				const Z = spot(c, P, 0.9 + i * 0.8, t);
				Z.add(q => poly(q, Z, s, { y: 0.0085, z: 0.0072 * z, k0: 0.002, k1: 0.0055, r: i === 1 ? 4 : 5 }));
			});
		} else
			for (let i = 0; i < 14; i++) {
				const Z = spot(c, P, (i / 14) * TAU, t);
				Z.add(q => ball(q, Z, 0, 0, 0.0052 * z, 0.006 * z, 0.006 * z, 0.006 * z, i % 7 ? 0 : 4, 8, 6));
			}
	});
	return wristed(c, o);
};
const bangles = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const n = clamp(round(o.count || 3), 1, 5);
	const t = wristX(m, S(o, 'height'), 0.915);
	const z = 1 + S(o, 'size') * 0.4;
	c.half(c => {
		for (let i = 0; i < n; i++)
			rope(
				c,
				P,
				v => [TAU * v, t + (i - (n - 1) / 2) * 0.0082 * z + 0.0016 * sin(TAU * v + i * 2), 0.005],
				24,
				0.0028 * z,
				{ nu: 6, r: i % 3 === 1 ? 0 : i % 3 ? 4 : 5 },
			);
	});
	return wristed(c, o, 0.012);
};
const watch = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const w = 0.017;
	const t = wristX(m, S(o, 'height'), 0.925);
	const z = 1 + S(o, 'size') * 0.3;
	const a = 0.25;
	c.half(c => {
		band(c, P, { t, w, nu: 24, k: 0.0044, th: 0.0032 });
		const Z = spot(c, P, a, t);
		Z.add(q => {
			const pts =
				o.kind === 'square' ? Array.from({ length: 16 }, (_, i) => outline(i / 16, 0.95, 1, 0.4)) : DISC;
			poly(q, Z, pts, { z: 0.0165 * z, k0: 0.003, k1: 0.0125, r: 5 });
			poly(q, Z, pts, { z: 0.0132 * z, k0: 0.0115, k1: 0.0134, r: 3 });
			barOf(q, Z, { s0: 0, s1: 0.006 * z, y0: 0, y1: 0.0045 * z, k: 0.0142, t: 0.0009, r: 4 });
			barOf(q, Z, { s0: 0, s1: -0.001, y0: 0, y1: 0.009 * z, k: 0.0142, t: 0.0007, r: 6 });
			slab(q, Z, { s: 0.018 * z, W: 0.0022, H: 0.0028, k0: 0.006, k1: 0.01, r: 5, nu: 8 });
		});
	});
	return wristed(c, o);
};
const cordWrap = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const n = clamp(round(o.count || 4), 2, 6);
	const t = wristX(m, S(o, 'height'), 0.9);
	c.half(c => {
		rope(c, P, v => [TAU * v * n, t + (v - 0.5) * n * 0.0072, 0.0032], n * 18, 0.0034, { nu: 5 });
		const Z = spot(c, P, 0.4, t);
		Z.add(q => {
			ball(q, Z, 0, 0, 0.008, 0.0062, 0.007, 0.0055, 4, 10, 6);
			for (const e of [1, -1])
				barOf(q, Z, {
					s0: 0.003,
					s1: 0.02,
					y0: e * 0.002,
					y1: e * 0.01,
					k: 0.007,
					k1: 0.0058,
					t: 0.0021,
					r: 0,
				});
		});
	});
	return wristed(c, o, 0.008);
};
const sweatband = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const w = 0.052 * (1 + S(o, 'width') * 0.4);
	const t = wristX(m, S(o, 'height'), 0.9);
	c.half(c =>
		band(c, ARMAT(m), {
			t,
			w,
			nu: 26,
			nv: 7,
			k: 0.005,
			th: 0.005,
			r: 0,
			edge: undefined,
			fold: (a, e) => 0.0052 * sin(clamp(e, 0.03, 0.97) * PI) ** 0.5 + 0.0005 * sin(a * 24),
		}),
	);
	const p = c;
	p.half;
	for (let i = 0; i < c.r.length; i++) {
		const v = c.t[i * 3];
		const x = abs(c.p[v][0]);
		if (abs(x - t) < w * 0.13) c.r[i] = 6;
	}
	return wristed(c, o, w * 0.5);
};
const friendship = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const n = clamp(round(o.count || 3), 1, 4);
	const t = wristX(m, S(o, 'height'), 0.91);
	const col = [0, 4, 3, 6];
	c.half(c => {
		for (let i = 0; i < n; i++) {
			const x = t + (i - (n - 1) / 2) * 0.0115;
			band(c, P, {
				t: x,
				w: 0.0092,
				nu: 24,
				k: 0.0034,
				th: 0.0022,
				r: col[i],
				edge: i % 2 ? undefined : col[(i + 1) % 4],
				cinch: 0,
			});
			const Z = spot(c, P, 0.5 + i * 0.35, x);
			Z.add(q => {
				ball(q, Z, 0, 0, 0.0055, 0.004, 0.0044, 0.0035, col[i], 8, 5);
				for (const e of [0.5, -0.4])
					barOf(q, Z, {
						s0: 0.002,
						s1: 0.017,
						y0: 0,
						y1: e * 0.012,
						k: 0.0052,
						k1: 0.0045,
						t: 0.0012,
						r: col[i],
					});
			});
		}
	});
	return wristed(c, o, 0.006);
};

// hands
const FING = ['Index', 'Middle', 'Ring', 'Little'];
const gloved = () => (ctx.list || []).some(p => p.key === 'gloves' && p.n);
// The real thickness of a finger half way along one of its bones, and the frame to build on
function finger(m, J, name, i, f = 0.5) {
	const A = J[H(`L_${name}${i}`)];
	const B = J[H(`L_${name}${i + 1}`)] || A.map((v, k) => v + (v - J[H(`L_${name}${i - 1}`)][k]) * 0.85);
	const d = norm(sub(B, A));
	const c = A.map((v, k) => lerp(v, B[k], f));
	const X = m.sk.pos;
	const l = [];
	for (let v = 0; v < m.sk.n * 3; v += 3) {
		const q = [X[v] - c[0], X[v + 1] - c[1], X[v + 2] - c[2]];
		const t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
		if (abs(t) > 0.005) continue;
		const r = sqrt(max(0, q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - t * t));
		if (r < 0.0102) l.push(r);
	}
	l.sort((a, b) => a - b);
	const n = norm(cross([0, 0, 1], d));
	const s = norm(cross(d, n));
	const up = n[1] < 0 ? -1 : 1;
	return {
		c,
		d,
		up: n.map(v => v * up),
		s,
		len: hypot(...sub(B, A)),
		r: (l[floor(l.length * 0.72)] || 0.0072) + (gloved() ? 0.0034 : 0),
		bone: [[H(`L_${name}${i}`), 1]],
		at(t, a, r) {
			return c.map((v, k) => v + d[k] * t + (this.up[k] * cos(a) + s[k] * sin(a)) * r);
		},
	};
}
const lathe = (c, F, rows, r, nu = 10) => {
	const n = rows.length - 1;
	c.add(
		q =>
			q.grid(
				(u, v) => {
					const [k, t] = rows[round(v * n)];
					return F.at(t, TAU * u, k);
				},
				nu,
				n,
				{ raw: 1, soft: 1, open: 1, col: typeof r === 'function' ? r : R(r) },
			),
		F.bone,
		F.c,
	);
};
const handed = (c, o, key = 'hands') => finish(c, key, 'none', LV.wrist, { side: o.side || 'both' });
const rings = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const n = clamp(round(o.count || 2), 1, 4);
	const z = 1 + S(o, 'size') * 0.4;
	c.half(c => {
		for (const k of [1, 3, 0, 2].slice(0, n)) {
			const F = finger(m, J, FING[k], 1, 0.55);
			const w = 0.0024 * z;
			const r = F.r + 0.0006;
			lathe(
				c,
				F,
				[
					[r - 0.0006, -w],
					[r + 0.0012 * z, -w * 0.8],
					[r + 0.0016 * z, 0],
					[r + 0.0012 * z, w * 0.8],
					[r - 0.0006, w],
				],
				5,
				14,
			);
			if (k === 1)
				c.add(
					q =>
						q.grid(
							(u, v) => {
								const [f, h] = [
									[0, 0.0046],
									[0.55, 0.0044],
									[1, 0.0022],
									[0.8, -0.0004],
								][round(v * 3)];
								const a = TAU * u;
								return F.at(0.0038 * z * f * cos(a), 0, r).map(
									(x, i) => x + F.s[i] * 0.0038 * z * f * sin(a) + F.up[i] * h * z,
								);
							},
							8,
							3,
							{ raw: 1, soft: 1, col: R(4) },
						),
					F.bone,
					F.c,
				);
		}
	});
	return handed(c, o);
};

const girth = (m, J, name, f) => {
	const F = finger(m, J, name, 1, f);
	const P = m.sk;
	const own = [1, 2].map(i => (P.bones || []).indexOf(H('L_' + name + i))).filter(i => i >= 0);
	const q = [[], []];
	const dt = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
	if (P.si)
		for (let v = 0; v < P.n; v++) {
			let w = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) if (own.includes(P.si[e])) w += P.sw[e];
			if (w < 0.55) continue;
			const e = [0, 1, 2].map(c => P.pos[v * 3 + c] - F.c[c]);
			if (abs(dt(e, F.d)) > 0.0065) continue;
			q[0].push(dt(e, F.s));
			q[1].push(dt(e, F.up));
		}
	if (q[0].length < 6) return { F, a: 0.0076, b: 0.0076, x: 0, y: 0 };
	const lo = q.map(l => min(...l));
	const hi = q.map(l => max(...l));
	return {
		F,
		a: ((hi[0] - lo[0]) / 2) * 0.94,
		b: (hi[1] - lo[1]) / 2,
		x: (hi[0] + lo[0]) / 2,
		y: (hi[1] + lo[1]) / 2,
	};
};
// Broad rings at the root of the fingers, each with a rounded plate on top
const knuckles = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const n = clamp(round(o.count || 4), 1, 4);
	const z = 1 + S(o, 'size') * 0.3;
	const lift = gloved() ? 0.0036 : 0.0005;
	c.half(c => {
		for (const k of [1, 2, 0, 3].slice(0, n)) {
			const E = girth(m, J, FING[k], 0.46);
			const F = E.F;
			const q1 = k === 3 ? 0.86 : 1;
			const w = 0.0036 * z * q1;
			const r = E.b + lift;
			const G = {
				...F,
				at: (t, a, k1) => {
					const h = k1 - E.b;
					return F.c.map(
						(v, i) =>
							v + F.d[i] * t + F.s[i] * (E.x + (E.a + h) * sin(a)) + F.up[i] * (E.y + (E.b + h) * cos(a)),
					);
				},
			};
			lathe(
				c,
				G,
				[
					[r - 0.0004, -w],
					[r + 0.0012 * z, -w * 0.92],
					[r + 0.0018 * z, -w * 0.55],
					[r + 0.0018 * z, w * 0.55],
					[r + 0.0012 * z, w * 0.92],
					[r - 0.0004, w],
				],
				5,
				18,
			);
			const pad = (W, H, rows, col, e) =>
				c.add(
					q =>
						q.grid(
							(u, v) => {
								const [f, h] = rows[round(v * (rows.length - 1))];
								const a = TAU * u;
								const x = W * f * spow(cos(a), e);
								const y = H * f * spow(sin(a), e);
								return G.at(x, 0, r).map((p, i) => p + F.s[i] * y + F.up[i] * h * z);
							},
							20,
							rows.length - 1,
							{ raw: 1, soft: 1, col: R(col) },
						),
					F.bone,
					F.c,
				);
			if (o.top !== 'plain')
				pad(
					0.005 * z * q1,
					0.0055 * z * q1,
					[
						[0, 0.004],
						[0.62, 0.0038],
						[0.86, 0.0032],
						[0.97, 0.0022],
						[1, 0.001],
						[0.96, -0.0014],
					],
					5,
					0.55,
				);
			if (o.top === 'stone')
				pad(
					0.003 * z * q1,
					0.0034 * z * q1,
					[
						[0, 0.0062],
						[0.55, 0.0058],
						[0.88, 0.0046],
						[1, 0.0034],
					],
					4,
					0.85,
				);
		}
	});
	return handed(c, o);
};
const claws = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const z = 1 + S(o, 'len') * 0.5;
	c.half(c => {
		for (const k of [...FING, 'Thumb']) {
			const F = finger(m, J, k, 3, 0.35);
			const r = F.r + 0.001;
			const L = 0.03 * z;
			lathe(
				c,
				F,
				[
					[r, -0.0085],
					[r + 0.0008, -0.007],
					[r * 0.98, 0.004],
					[r * 0.8, 0.014],
					[r * 0.42, 0.014 + L * 0.6],
					[0, 0.014 + L],
				],
				(u, v) => R(v < 0.25 ? 6 : 5),
				9,
			);
		}
	});
	return handed(c, o);
};
const fingerWraps = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const n = clamp(round(o.count || 3), 1, 4);
	c.half(c => {
		for (const k of FING.slice(0, n))
			for (const [i, f] of k === 'Middle'
				? [
						[1, 0.6],
						[2, 0.5],
					]
				: [[2, 0.4]]) {
				const F = finger(m, J, k, i, f);
				const r = F.r + 0.0008;
				const L = F.len * 0.62;
				lathe(
					c,
					F,
					Array.from({ length: 7 }, (_, j) => [
						r + (j % 2 ? 0.0009 : 0.0001) - (j % 6 ? 0 : 0.0006),
						lerp(-L / 2, L / 2, j / 6),
					]),
					(u, v) => R(floor(v * 6 + 0.001) % 4 > 1 ? 7 : 0),
					9,
				);
			}
	});
	return handed(c, o);
};
// Gloves cut from the real hand; bands and stitching are drawn per pixel
const f5 = v => v.toFixed(5);
const gloveCut =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Cloth(m);
		const sd = sideOf(o);
		const long = kind === 'long';
		const t0 = lerp(m.sh[0], m.wr[0], long ? clamp(0.42 - S(o, 'len') * 0.16, 0.2, 0.7) : 0.93);
		const f1 = J[H('L_Middle1')][0] + 0.008;
		const th = J[H('L_Thumb1')];
		const keep = (x, y, z) => {
			const a = abs(x);
			if (y < m.sh[1] - 0.2 || (sd && x * sd < 0)) return -1;
			let k = a - t0;
			if (!long)
				k = min(
					k,
					f1 - a,
					0.03 - max(0, (z - th[2]) * 2 - 0.012) - max(0, a - th[0] - 0.012) * (z > th[2] ? 2 : 0),
				);
			return k;
		};
		skinCut(m, c, {
			off: 0.0034,
			th: 0.003,
			nails: long ? undefined : 1,
			side: sd,
			keep,
			D: x => 0.002 * smooth(t0 + 0.022, t0 + 0.017, abs(x)),
		});
		const g = `{ float a = abs(R.x); vec3 k = uC[0]; k = mix(k, uC[1], aa(${f5(t0 + 0.018)} - a)); k = mix(k, uC[4], band(a - ${f5(t0 + 0.024)}, .0014)); ${long ? '' : `k = mix(k, uC[1], aa(a - ${f5(f1 - 0.006)}));`} c = k; gl = 0.; me = 0.; em = 0.; }`;
		return c.prim(
			'hands',
			{
				layer: 5.2,
				cover: keep,
				look: { key: 'glove' + kind + round(t0 * 1e4) + m.B.name, fn: WEARFN, design: g },
			},
			{ no: /Leg|Hips/, s: 0.016 },
		);
	};

// clipped to clothes Stiff things lie on what is really worn, tilted to it: see rest.js
const lies = (p, o) =>
	Object.assign(p, {
		reg: 'none',
		settle: (q, list, J) => {
			seat(q, list, J);
			rest(q, list, J, o);
		},
	});
const clipped = (c, more = {}) => {
	const p = finish(c, 'clipped', 'trunk', LV.clip, {}, { win: 0.01, ...more });
	return more.hull ? p : lies(p, {});
};
const chestAt = (m, o) => [hipSide(o) * 0.5, m.uc[1] - 0.012 + S(o, 'height') * 0.035];
const SHAPES = { round: DISC, star: STAR, heart: HEART, shield: SHIELD, bolt: BOLT };
const badge = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const [a, y] = chestAt(m, o);
	const z = 0.0165 * (1 + S(o, 'size') * 0.4);
	const Z = flat(c, P, a, y);
	const p = SHAPES[o.kind || 'round'];
	Z.add(q => {
		poly(q, Z, p, { z, k0: 0.001, k1: 0.006, r: 5 });
		poly(q, Z, p, { z: z * 0.8, k0: 0.0055, k1: 0.0072, r: 0 });
		poly(q, Z, o.kind === 'star' ? DISC : STAR, { z: z * 0.36, k0: 0.0065, k1: 0.0086, r: 4 });
	});
	return clipped(c);
};
const pins = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const [a, y] = chestAt(m, o);
	const z = 1 + S(o, 'size') * 0.35;
	const n = clamp(round(o.count || 3), 1, 5);
	const sd = hipSide(o);
	[
		[0, 0, DISC, 0, 0.0125],
		[0.19, -0.018, HEART, 4, 0.0098],
		[-0.1, -0.03, STAR, 5, 0.011],
		[0.12, 0.024, BOLT, 6, 0.011],
		[-0.17, 0.01, SHIELD, 3, 0.01],
	]
		.slice(0, n)
		.forEach(([da, dy, p, r, s]) => {
			const Z = flat(c, P, a + da * sd, y + dy * z);
			Z.add(q => {
				poly(q, Z, p, { z: s * z * 1.16, k0: 0.001, k1: 0.004, r: r === 5 ? 0 : 5 });
				poly(q, Z, p, { z: s * z, k0: 0.0035, k1: 0.0062, r });
			});
		});
	return clipped(c);
};
const patch = (J, o = {}) => {
	const m = M(J);
	const arm = (o.at || 'arm') === 'arm';
	const c = new Kit(m);
	const P = arm ? ARMAT(m) : TRUNK(m);
	const sd = hipSide(o);
	const z = 0.021 * (1 + S(o, 'size') * 0.35);
	const p = SHAPES[o.kind || 'shield'];
	const a = arm ? 0.25 : sd * 0.52;
	const t = arm ? lerp(m.sh[0], m.wr[0], 0.26) : m.uc[1] - 0.02;
	const Z = spot(c, P, a, t);
	const T = arm ? { map: (s, y, k) => Z.map(s, -y, k), add: Z.add } : Z;
	T.add(q => {
		poly(q, T, p, { z, k0: 0.0005, k1: 0.0034, r: 6 });
		poly(q, T, p, { z: z * 0.84, k0: 0.003, k1: 0.0043, r: 0 });
		poly(q, T, STAR, { z: z * 0.4, k0: 0.004, k1: 0.0056, r: 4 });
	});
	return arm
		? finish(c, 'clipped', 'arm', LV.wrist, { side: sd > 0 ? 'left' : 'right' }, { win: 0.01 })
		: clipped(c);
};
// Everything on the belt starts from a small hook at the hip
const beltHook = (c, P, m, o, a = 1.05) => {
	const sd = hipSide(o);
	const y = m.waist - 0.014 + S(o, 'height') * 0.03;
	const Z = flat(c, P, sd * a, y);
	Z.add(q => {
		slab(q, Z, { W: 0.007, H: 0.012, k0: 0.002, k1: 0.0085, r: 5, nu: 12 });
		frameOf(q, Z, { W: 0.0072, H: 0.0072, y: -0.0175, k: 0.0085, t: 0.0015, e: 1, nu: 14, nv: 5 });
	});
	return Z;
};
const keychain = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const Z = beltHook(c, P, m, o);
	const z = 1 + S(o, 'size') * 0.3;
	const h = hangs('keys', H('C_Hips'), Z.map(0, -0.022, 0.008), Z.map(0, -0.075, 0.012), Z.n, { bend: 0.34 });
	Z.add(
		q => {
			for (const [s, l, r] of [
				[-0.008, 0.034, 5],
				[0.007, 0.04, 0],
			]) {
				frameOf(q, Z, { s, y: -0.031, W: 0.0058, H: 0.0062, k: 0.01, t: 0.0016, e: 1, nu: 12, nv: 4, r });
				slab(q, Z, { s, y: -0.037 - l * 0.45, W: 0.0021, H: l * 0.42, k0: 0.0085, k1: 0.0115, r, nu: 8 });
				for (const e of [0.8, 0.62])
					slab(q, Z, {
						s: s + 0.0036,
						y: -0.037 - l * e,
						W: 0.003,
						H: 0.0018,
						k0: 0.0085,
						k1: 0.0113,
						r,
						nu: 8,
					});
			}
			poly(q, Z, STAR, { s: 0.001, y: -0.052, z: 0.0115 * z, k0: 0.0125, k1: 0.017, r: 4 });
		},
		[[h.id, 1]],
	);
	return clipped(c, pinned([h]));
};
// A little round plush of our own: leaf ears, a pale tummy, stitched eyes
const plush = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const Z = beltHook(c, P, m, o);
	const z = 1.05 * (1 + S(o, 'size') * 0.4);
	const y = -0.05 * z - 0.01;
	const k = 0.0235 * z;
	const h = hangs('plush', H('C_Hips'), Z.map(0, -0.022, 0.008), Z.map(0, y - 0.022 * z, k), Z.n, {
		bend: 0.3,
		hz: 2.0,
	});
	Z.add(
		q => {
			barOf(q, Z, { s0: 0, s1: 0, y0: -0.022, y1: y + 0.02 * z, k: 0.0085, k1: k, t: 0.0015, r: 5 });
			ball(q, Z, 0, y, k, 0.0235 * z, 0.0215 * z, 0.019 * z, 0, 16, 10);
			ball(q, Z, 0, y - 0.005 * z, k + 0.0065 * z, 0.015 * z, 0.013 * z, 0.014 * z, 6, 12, 8);
			for (const sd of [1, -1]) {
				q.grid(
					(u, v) => {
						const t = v;
						const a = TAU * u;
						const w = 0.0088 * z * sin(PI * clamp(t * 0.92 + 0.06)) ** 0.8;
						return Z.map(
							sd * (0.012 * z + 0.02 * z * t) + w * 0.55 * cos(a),
							y + 0.015 * z + 0.02 * z * t * (1 - t * 0.35) + w * 0.55 * -sd * cos(a) * 0.6,
							k + w * 0.45 * sin(a),
						);
					},
					9,
					6,
					{ raw: 1, soft: 1, col: R(0) },
				);
				ball(q, Z, sd * 0.0105 * z, y - 0.0195 * z, k + 0.008 * z, 0.007 * z, 0.005 * z, 0.008 * z, 0, 9, 6);
				for (const e of [1, -1])
					barOf(q, Z, {
						s0: sd * 0.0085 * z - 0.0026 * z,
						s1: sd * 0.0085 * z + 0.0026 * z,
						y0: y + 0.006 * z - e * 0.0026 * z,
						y1: y + 0.006 * z + e * 0.0026 * z,
						k: k + 0.0178 * z,
						t: 0.0009 * z,
						r: 2,
					});
			}
		},
		[[h.id, 1]],
	);
	return clipped(c, pinned([h]));
};
const walletChain = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = hipSide(o);
	const y = m.waist - 0.016;
	const sag = 0.075 * (1 + S(o, 'len') * 0.5);
	const z = 0.0068 * (1 + S(o, 'size') * 0.25);
	const path = v => [sd * lerp(0.62, 2.45, v), y - 0.012 - 0.02 * v - sag * 4 * v * (1 - v), 0.0085];
	const n = 32;
	for (const [i, q] of track(P, path, n).entries()) q.w = null;
	const w0 = q => m.near(q[0], q[1], q[2], { no: /Hand|Arm|Foot/, s: 0.034 });
	track(P, path, n).forEach((q, i) => {
		const e0 = i % 2;
		c.add(
			b =>
				b.grid(
					(u, v) => {
						const e = TAU * u;
						const f = TAU * v;
						const r = 0.2 * z;
						const X = (z + r * cos(f)) * cos(e);
						const Y = (z * 0.62 + r * cos(f)) * sin(e);
						const N = r * sin(f);
						return add(add(add(q.p, q.t, X), q.s, e0 ? N : Y), q.n, e0 ? Y : N);
					},
					8,
					4,
					{ raw: 1, soft: 1, col: R(5) },
				),
			w0(q.b),
			q.b,
		);
	});
	for (const v of [0, 1]) {
		const [a, t] = path(v);
		const Z = flat(c, P, a, t + 0.006);
		Z.add(q => slab(q, Z, { W: 0.006, H: 0.011, k0: 0.002, k1: 0.011, r: 5, nu: 12 }));
	}
	return clipped(c, { fall: 0.1, hull: 1 });
};
const radio = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = hipSide(o);
	const z = 1 + S(o, 'size') * 0.25;
	const chest = o.at === 'chest';
	const Z = chest ? flat(c, P, sd * 0.55, m.uc[1] + 0.005) : flat(c, P, sd * 1.25, m.waist - 0.03);
	Z.add(q => {
		slab(q, Z, { W: 0.019 * z, H: 0.034 * z, k0: 0.003, k1: 0.023, r: 0, e: 0.3, nu: 18 });
		slab(q, Z, { y: 0.012 * z, W: 0.014 * z, H: 0.0085 * z, k0: 0.022, k1: 0.0246, r: 4, e: 0.3, nu: 12 });
		for (const e of [-0.004, -0.011, -0.018])
			slab(q, Z, { y: e * z, W: 0.0125 * z, H: 0.0016, k0: 0.022, k1: 0.0243, r: 2, nu: 8 });
		turned(
			q,
			Z,
			[
				[0, 0.052 * z, 5],
				[0.0026, 0.05 * z, 5],
				[0.0026, 0.004, 2],
				[0.0044, 0, 2],
				[0.0044, -0.004, 2],
			],
			{ s: -0.0125 * z, y: 0.034 * z, k: 0.012, nu: 8 },
		);
		turned(
			q,
			Z,
			[
				[0, 0.009, 6],
				[0.005, 0.008, 6],
				[0.005, -0.002, 6],
			],
			{ s: 0.0095 * z, y: 0.034 * z, k: 0.012, nu: 10 },
		);
	});
	return clipped(c, { win: 0.03 });
};
const pocketCloth = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const [a, y] = chestAt(m, o);
	const z = 1 + S(o, 'size') * 0.3;
	const Z = spot(c, P, a, y);
	Z.add(q => {
		slab(q, Z, { y: -0.004, W: 0.0225 * z, H: 0.004, k0: 0.0008, k1: 0.0046, r: 6, e: 0.25, nu: 14 });
		for (const [s, h, r, k] of [
			[-0.0095, 0.018, 0, 0.003],
			[0.01, 0.02, 0, 0.0036],
			[0.0005, 0.026, 0, 0.0046],
		])
			poly(
				q,
				Z,
				[
					[0, 1],
					[0.34, 0.42],
					[0.62, -0.1],
					[0.62, -0.3],
					[0, -0.3],
					[-0.62, -0.3],
					[-0.62, -0.1],
					[-0.34, 0.42],
				],
				{ s: s * z, y: 0.002, z: h * z, k0: 0.001, k1: k, r },
			);
	});
	return clipped(c);
};
const idTag = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const [a, y] = chestAt(m, o);
	const z = 1 + S(o, 'size') * 0.3;
	const Z = flat(c, P, a, y);
	const h = hangs('idtag', H('C_UpperChest'), Z.map(0, -0.006, 0.005), Z.map(0, -0.052 * z, 0.008), Z.n, {
		bend: 0.22,
	});
	Z.add(q => slab(q, Z, { W: 0.0068, H: 0.009, k0: 0.001, k1: 0.0082, r: 5, nu: 12 }));
	Z.add(
		q => {
			slab(q, Z, { y: -0.032 * z, W: 0.03 * z, H: 0.0205 * z, k0: 0.002, k1: 0.0055, r: 6, e: 0.3 });
			slab(q, Z, {
				s: -0.0145 * z,
				y: -0.0345 * z,
				W: 0.01 * z,
				H: 0.012 * z,
				k0: 0.005,
				k1: 0.0068,
				r: 3,
				e: 0.25,
				nu: 12,
			});
			slab(q, Z, { y: -0.0165 * z, W: 0.03 * z, H: 0.0042 * z, k0: 0.005, k1: 0.0066, r: 0, e: 0.2, nu: 12 });
			for (const e of [-0.029, -0.036, -0.043])
				slab(q, Z, { s: 0.011 * z, y: e * z, W: 0.011 * z, H: 0.0014, k0: 0.005, k1: 0.0064, r: 2, nu: 8 });
		},
		[[h.id, 1]],
	);
	return clipped(c, pinned([h]));
};
const flower = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const [a, y] = chestAt(m, o);
	const z = 0.023 * (1 + S(o, 'size') * 0.4);
	const Z = flat(c, P, a, y);
	Z.add(q => {
		for (const r of [2.2, 3.7])
			poly(
				q,
				Z,
				[
					[0, 1],
					[0.34, 0.3],
					[0.26, -0.5],
					[0, -1],
					[-0.26, -0.5],
					[-0.34, 0.3],
				].map(([x, h]) => [x * cos(r) - (h + 0.9) * sin(r), x * sin(r) + (h + 0.9) * cos(r)]),
				{ z: z * 0.62, k0: 0.001, k1: 0.0045, r: 3 },
			);
		q.grid(
			(u, v) => {
				const e = TAU * u;
				const f = v;
				const r = z * f * (0.8 + 0.24 * cos(e * 5));
				return Z.map(r * sin(e), r * cos(e), 0.006 + 0.01 * f ** 1.5 - 0.003 * f * (1 - cos(e * 5)) + 0.001);
			},
			30,
			4,
			{ raw: 1, soft: 1, flip: false, col: R(0) },
		);
		poly(q, Z, FLOWER, { z: z * 0.98, k0: 0.002, k1: 0.0068, r: 0 });
		q.grid(
			(u, v) => {
				const e = TAU * u + 0.6;
				const f = v;
				const r = z * 0.6 * f * (0.8 + 0.24 * cos(e * 5));
				return Z.map(r * sin(TAU * u), r * cos(TAU * u), 0.0105 + 0.009 * f ** 1.4);
			},
			30,
			3,
			{ raw: 1, soft: 1, flip: false, col: R(6) },
		);
		ball(q, Z, 0, 0, 0.012, z * 0.22, z * 0.22, 0.006, 4, 10, 6);
	});
	return clipped(c);
};

// carried on the back
const backY = m => lerp(m.waist, m.uc[1], 0.74);
const backAt = (c, P, m, dy = 0) =>
	flat(c, P, PI, backY(m) + dy, m.near(...P.at(PI, backY(m), 0), { no: /Arm|Hand|Leg|Hips/, s: 0.05 }));
const carried = (c, win = 0.09) =>
	lies(finish(c, 'back', 'trunk', LV.back, {}, { win }), { back: 1, one: 1 });
const twoStraps = (J, m, lo) => {
	const c = new Kit(m);
	const y = m.uc[1] - 0.105;
	for (const sd of [1, -1]) {
		const r = ribbon(c, shoulderPath(m, sd * 0.08, y, sd * 0.08, sd * 0.062, lo), {
			w: 0.024,
			k: 0.0058,
			th: 0.0042,
			r: 3,
			nu: 28,
		});
		const Z = r.spot(0.03);
		Z.add(q => {
			frameOf(q, Z, { W: 0.0085, H: 0.0155, k: 0.01, t: 0.002, nu: 14, nv: 5 });
		});
		const side = [];
		for (let i = 0; i <= 10; i++) {
			const t = i / 10;
			const a = sd * lerp(0.66, PI - 0.62, t);
			const h = lerp(y, lo - 0.01, smooth(0, 1, t));
			const q = m.trunk.r(h, a);
			side.push({ p: [q * sin(a), h, m.trunk.c(h)[1] + q * cos(a)], n: [sin(a), 0, cos(a)] });
		}
		ribbon(c, side, { w: 0.014, k: 0.005, r: 3, nu: 14 });
	}
	return finish(c, 'back', 'trunk', TIER.chest + 0.03, {}, { win: 0.01, crest: 1 });
};
// two: [x, y] of the upper and the lower fixing on the item, one pair for both shoulders
const fixed = (T, x, y, k, sd) => {
	const p = T.map(x, y, k);
	return sd && p[0] * sd < 0 ? T.map(-x, y, k) : p;
};
const onTwo = (J, m, T, [x0, y0], [x1, y1], k = 0.01) => {
	const c = new Kit(m);
	for (const sd of [1, -1]) hang.loop(c, m, sd, fixed(T, x0, y0, k, sd), fixed(T, x1, y1, k, sd));
	return hang.strapped(c, 'back', TIER.chest + 0.03);
};
const onOne = (J, m, T, y0, y1, k = 0.012) => {
	const c = new Kit(m);
	hang.across(c, m, T.map(0, y0, k), T.map(0, y1, k));
	return hang.strapped(c, 'back', TIER.chest + 0.03);
};
const spun = (Z, rot) => ({
	map: (s, y, k) => Z.map(s * cos(rot) - y * sin(rot), s * sin(rot) + y * cos(rot), k),
});
const jetpack = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.22;
	const Z = backAt(c, P, m);
	Z.add(q => {
		slab(q, Z, { W: 0.058 * z, H: 0.078 * z, k0: 0.004, k1: 0.034, r: 3, e: 0.35, nu: 18 });
		slab(q, Z, { y: 0.03 * z, W: 0.024 * z, H: 0.02 * z, k0: 0.033, k1: 0.041, r: 4, e: 0.4, nu: 14 });
		for (const sd of [1, -1]) {
			turned(
				q,
				Z,
				[
					[0, 0.118 * z, 6],
					[0.018 * z, 0.112 * z, 6],
					[0.03 * z, 0.092 * z, 6],
					[0.034 * z, 0.066 * z, 0],
					[0.034 * z, -0.056 * z, 0],
					[0.031 * z, -0.066 * z, 5],
					[0.022 * z, -0.076 * z, 5],
					[0.024 * z, -0.084 * z, 2],
					[0.036 * z, -0.108 * z, 2],
					[0.03 * z, -0.108 * z, 4],
					[0, -0.092 * z, 4],
				],
				{ s: sd * 0.046 * z, k: 0.044 * z, nu: 16 },
			);
			turned(
				q,
				Z,
				[
					[0.0352 * z, 0.03 * z, 5],
					[0.0375 * z, 0.026 * z, 5],
					[0.0375 * z, 0.016 * z, 5],
					[0.0352 * z, 0.012 * z, 5],
				],
				{ s: sd * 0.046 * z, k: 0.044 * z, nu: 16 },
			);
			poly(
				q,
				Z,
				[
					[0, 0.9],
					[1, -0.5],
					[1, -1],
					[0, -0.7],
				],
				{ s: sd * 0.088 * z, y: -0.052 * z, z: sd * 0.03 * z, k0: 0.04, k1: 0.048, r: 6 },
			);
		}
	});
	return [carried(c, 0.07), onTwo(J, m, Z, [0.034 * z, 0.066 * z], [0.05 * z, -0.066 * z])];
};
const guitar = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.15;
	const sd = hipSide(o);
	const rot = -sd * 0.42;
	const Z = backAt(c, P, m, -0.02);
	const T = { map: (s, y, k) => Z.map(s * cos(rot) - y * sin(rot), s * sin(rot) + y * cos(rot), k) };
	const half = [
		[0.0, -0.236],
		[0.048, -0.231],
		[0.084, -0.208],
		[0.098, -0.17],
		[0.092, -0.124],
		[0.072, -0.082],
		[0.066, -0.056],
		[0.074, -0.024],
		[0.068, 0.01],
		[0.044, 0.038],
		[0.03, 0.08],
		[0.027, 0.15],
		[0.034, 0.186],
		[0.037, 0.222],
		[0.03, 0.252],
		[0.014, 0.266],
	];
	const pts = hang.round(
		[
			...half,
			[0, 0.268],
			...half
				.slice(1)
				.reverse()
				.map(([x, y]) => [-x, y]),
		],
		3,
	);
	const at = (s, y, k) => T.map(s * z, y * z, k);
	Z.add(q => {
		hang.shape(q, T, pts, { z, k0: 0.006, k1: 0.06, dome: 0.005, soft: 0.36, col: 0 });
		hang.shape(q, T, pts, {
			z: z * 1.022,
			k0: 0.03,
			k1: 0.0365,
			dome: 0,
			soft: 0.5,
			col: 6,
		}); /* the seam all round */
		hang.loftOn(
			q,
			T,
			[
				[-1, 0, 0],
				[-1, 0.7, 0.5],
				[-0.94, 0.9, 0.9],
				[-0.75, 1, 1],
				[0.7, 1, 1],
				[0.92, 0.92, 0.9],
				[1, 0.7, 0.5],
				[1, 0, 0],
			],
			{ y: -0.158 * z, k: 0.06, W: 0.054 * z, H: 0.046 * z, D: 0.0125, nu: 30, col: 3 },
		); /* the pocket, its zip and the pull */
		slab(q, T, { y: -0.132 * z, W: 0.045 * z, H: 0.0024, k0: 0.066, k1: 0.0742, r: 6, nu: 14 });
		slab(q, T, { s: 0.036 * z, y: -0.143 * z, W: 0.003, H: 0.0085, k0: 0.07, k1: 0.076, r: 5, nu: 12 });
		for (const y of [0.062, 0.128])
			slab(q, T, { y: y * z, W: 0.01, H: 0.007, k0: 0.058, k1: 0.069, r: 3, nu: 14 });
		q.tube([at(0, 0.062, 0.067), at(0, 0.074, 0.08), at(0, 0.116, 0.08), at(0, 0.128, 0.067)], 0.0056, {
			rb: 0.004,
			hint: [1, 0, 0],
			nu: 9,
			nv: 16,
			soft: 1,
			col: R(3),
		}); /* the handle */
		for (const [x, y] of [
			[0.098, -0.172],
			[0.072, -0.03],
			[0.034, 0.2],
		])
			slab(q, T, {
				s: -sd * x * z,
				y: y * z,
				W: 0.0062,
				H: 0.0095,
				k0: 0.024,
				k1: 0.0425,
				r: 5,
				nu: 12,
				e: 0.4,
			});
	});
	return [carried(c, 0.1), onOne(J, m, T, 0.15 * z, -0.185 * z, 0.02)];
};
const quiver = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.15;
	const sd = hipSide(o);
	const rot = sd * 0.4;
	const Z = backAt(c, P, m);
	const k = 0.044 * z;
	Z.add(q => {
		turned(
			q,
			Z,
			[
				[0, -0.162 * z, 6],
				[0.026 * z, -0.16 * z, 6],
				[0.03 * z, -0.14 * z, 6],
				[0.0305 * z, -0.12 * z, 0],
				[0.038 * z, 0.098 * z, 6],
				[0.0415 * z, 0.104 * z, 6],
				[0.0415 * z, 0.126 * z, 6],
				[0.036 * z, 0.128 * z, 2],
				[0.034 * z, 0.1 * z, 2],
				[0, 0.098 * z, 2],
			],
			{ k, rot, nu: 16 },
		);
		for (const h of [-0.06, 0.04])
			turned(
				q,
				Z,
				[
					[0.036 * z, h * z - 0.008, 3],
					[0.0395 * z, h * z - 0.006, 3],
					[0.0395 * z, h * z + 0.006, 3],
					[0.036 * z, h * z + 0.008, 3],
				],
				{ k, rot, nu: 14 },
			);
		for (const [s, d, h] of [
			[0.013, 0.004, 0.205],
			[-0.013, 0.009, 0.195],
			[0.002, -0.014, 0.212],
			[-0.004, 0.018, 0.188],
		]) {
			const x = s * z;
			const c0 = cos(rot);
			const s0 = sin(rot);
			const T = { map: (a, y, kk) => Z.map((x + a) * c0 - y * s0, (x + a) * s0 + y * c0, k + d * z + kk) };
			barOf(q, T, { s0: 0, s1: 0, y0: 0.095 * z, y1: h * z, k: 0, t: 0.0021, r: 3 });
			for (const e of [0, PI / 2])
				poly(
					q,
					{
						map: (a, y, kk) =>
							T.map(a * cos(e) - (kk - 0.003) * sin(e), y, a * sin(e) + (kk - 0.003) * cos(e)),
					},
					[
						[0, 1],
						[0.4, 0.55],
						[0.4, -0.75],
						[0, -1],
						[-0.4, -0.75],
						[-0.4, 0.55],
					],
					{ y: (h - 0.026) * z, z: 0.024 * z, k0: 0.0022, k1: 0.0038, r: 4 },
				);
		}
	});
	return [carried(c, 0.08), onOne(J, m, spun(Z, rot), 0.085 * z, -0.125 * z, 0.014)];
};
// A closed, empty sheath: it has a plain cap where a handle would go
const sheath = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'len') * 0.22;
	const sd = hipSide(o);
	const rot = sd * 0.52;
	const Z = backAt(c, P, m, -0.02);
	const T = { map: (s, y, k) => Z.map(s * cos(rot) - y * sin(rot), s * sin(rot) + y * cos(rot), k) };
	Z.add(q => {
		q.grid(
			(u, v) => {
				const [f, h, d] = [
					[0, -0.335, 0.3],
					[0.45, -0.325, 0.6],
					[0.8, -0.29, 1],
					[1, -0.18, 1],
					[1, 0.205, 1],
					[1.16, 0.208, 1.25],
					[1.16, 0.24, 1.25],
					[0.7, 0.252, 0.9],
					[0, 0.254, 0.4],
				][round(v * 8)];
				const [x, k] = outline(u, 0.0215 * f, 0.0095 * d, 0.7);
				return T.map(x, h * z, 0.024 + k);
			},
			14,
			8,
			{ raw: 1, soft: 1, col: (u, v) => R(v < 0.3 ? 5 : v > 0.6 ? 5 : 0) },
		);
		for (const h of [0.11, -0.06])
			q.grid(
				(u, v) => {
					const [f, e] = [
						[1.0, -0.01],
						[1.16, -0.008],
						[1.16, 0.008],
						[1.0, 0.01],
					][round(v * 3)];
					const [x, k] = outline(u, 0.0218 * f, 0.01 * f, 0.7);
					return T.map(x, h * z + e, 0.024 + k);
				},
				14,
				3,
				{ raw: 1, soft: 1, open: 1, flip: false, col: R(6) },
			);
		poly(
			q,
			T,
			[
				[0, 1],
				[0.5, 0],
				[0, -1],
				[-0.5, 0],
			],
			{ y: 0.16 * z, z: 0.02, k0: 0.031, k1: 0.036, r: 4 },
		);
	});
	return [carried(c, 0.08), onOne(J, m, T, 0.11 * z, -0.06 * z, 0.02)];
};
const tank = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.22;
	const Z = backAt(c, P, m);
	const k = 0.056 * z;
	Z.add(q => {
		slab(q, Z, { W: 0.044 * z, H: 0.088 * z, k0: 0.003, k1: 0.016, r: 3, e: 0.35, nu: 14 });
		turned(
			q,
			Z,
			[
				[0, -0.122 * z, 6],
				[0.03 * z, -0.118 * z, 6],
				[0.046 * z, -0.1 * z, 0],
				[0.048 * z, -0.08 * z, 0],
				[0.048 * z, 0.07 * z, 0],
				[0.044 * z, 0.092 * z, 0],
				[0.026 * z, 0.11 * z, 5],
				[0.012 * z, 0.114 * z, 5],
				[0.012 * z, 0.13 * z, 5],
				[0, 0.132 * z, 5],
			],
			{ k, nu: 18 },
		);
		for (const h of [-0.05, 0.044])
			turned(
				q,
				Z,
				[
					[0.047 * z, h * z - 0.009, 6],
					[0.0515 * z, h * z - 0.007, 6],
					[0.0515 * z, h * z + 0.007, 6],
					[0.047 * z, h * z + 0.009, 6],
				],
				{ k, nu: 18 },
			);
		barOf(q, Z, { s0: -0.026 * z, s1: 0.026 * z, y0: 0.124 * z, k, t: 0.0055 * z, r: 5 });
		poly(q, { map: (s, y, d) => Z.map(s, y, d) }, DISC, {
			s: 0,
			y: 0.01 * z,
			z: 0.02 * z,
			k0: k + 0.044 * z,
			k1: k + 0.052 * z,
			r: 5,
		});
		poly(q, Z, DISC, { y: 0.01 * z, z: 0.0155 * z, k0: k + 0.05 * z, k1: k + 0.0535 * z, r: 4 });
	});
	return [carried(c, 0.07), onTwo(J, m, Z, [0.03 * z, 0.078 * z], [0.036 * z, -0.076 * z], 0.008)];
};
const scroll = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.22;
	const sd = hipSide(o);
	const rot = PI / 2 - sd * 0.42;
	const Z = backAt(c, P, m, -0.005);
	const k = 0.046 * z;
	const W = 0.15 * z;
	Z.add(q => {
		turned(
			q,
			Z,
			[
				[0, -W - 0.03, 5],
				[0.016 * z, -W - 0.028, 5],
				[0.02 * z, -W - 0.01, 5],
				[0.012 * z, -W - 0.006, 3],
				[0.012 * z, -W, 3],
				[0.04 * z, -W, 6],
				[0.042 * z, -W + 0.004, 0],
				[0.042 * z, W - 0.004, 0],
				[0.04 * z, W, 3],
				[0.012 * z, W, 3],
				[0.012 * z, W + 0.006, 5],
				[0.02 * z, W + 0.01, 5],
				[0.016 * z, W + 0.028, 5],
				[0, W + 0.03, 5],
			],
			{ k, rot, nu: 16 },
		);
		turned(
			q,
			Z,
			[
				[0.0425 * z, -0.02, 4],
				[0.0455 * z, -0.018, 4],
				[0.0455 * z, 0.018, 4],
				[0.0425 * z, 0.02, 4],
			],
			{ k, rot, nu: 16 },
		);
		for (const e of [-0.11, 0.11])
			turned(
				q,
				Z,
				[
					[0.0422 * z, e * z - 0.01, 6],
					[0.044 * z, e * z - 0.009, 6],
					[0.044 * z, e * z + 0.009, 6],
					[0.0422 * z, e * z + 0.01, 6],
				],
				{ k, rot, nu: 14 },
			);
	});
	return [carried(c, 0.06), onOne(J, m, spun(Z, rot), 0.11 * z, -0.11 * z, 0.02)];
};
const wingBag = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.25;
	const Z = backAt(c, P, m, -0.01);
	const hs = [];
	const up = [
		[0.004, -0.016],
		[0.03, -0.024],
		[0.05, -0.018],
		[0.06, -0.026],
		[0.08, -0.016],
		[0.09, 0.0],
		[0.104, 0.002],
		[0.118, 0.02],
		[0.126, 0.046],
		[0.122, 0.066],
		[0.1, 0.058],
		[0.07, 0.044],
		[0.036, 0.034],
		[0.008, 0.022],
	];
	Z.add(q => {
		// a round little bag with a flap and a button
		hang.loftOn(
			q,
			Z,
			[
				[-1, 0, 0],
				[-1, 0.64, 0.6],
				[-0.95, 0.84, 0.82],
				[-0.8, 0.97, 0.97],
				[-0.45, 1, 1],
				[0.1, 0.985, 0.98],
				[0.5, 0.93, 0.92],
				[0.76, 0.82, 0.78],
				[0.92, 0.62, 0.56],
				[1, 0.36, 0.3],
				[1, 0, 0],
			],
			{ W: 0.066 * z, H: 0.074 * z, D: 0.026 * z, k: 0.03 * z, e: 0.55, nu: 36, col: 0 },
		);
		hang.shape(
			q,
			Z,
			hang.round(
				[
					[-0.066, 0.04],
					[-0.05, 0.062],
					[0, 0.07],
					[0.05, 0.062],
					[0.066, 0.04],
					[0.066, 0.006],
					[0.048, -0.016],
					[0, -0.03],
					[-0.048, -0.016],
					[-0.066, 0.006],
				],
				5,
			),
			{ z, y: 0.004 * z, k0: 0.036 * z, k1: 0.061 * z, dome: 0.003, soft: 0.3, col: 6 },
		);
		slab(q, Z, {
			y: -0.012 * z,
			W: 0.0085 * z,
			H: 0.0085 * z,
			k0: 0.058 * z,
			k1: 0.068 * z,
			r: 5,
			e: 1,
			nu: 18,
			dome: 0.0015,
		});
		q.tube(
			[
				Z.map(-0.014, 0.072 * z, 0.03 * z),
				Z.map(-0.011, 0.092 * z, 0.03 * z),
				Z.map(0.011, 0.092 * z, 0.03 * z),
				Z.map(0.014, 0.072 * z, 0.03 * z),
			],
			0.0042,
			{ nu: 8, nv: 14, soft: 1, col: R(3) },
		);
	});
	// two wings, each in one piece with three rounded feathers, and a small one in the second colour on it
	for (const sd of [1, -1]) {
		const h = hangs(
			'wingbag' + (sd > 0 ? 'a' : 'b'),
			H('C_UpperChest'),
			Z.map(sd * 0.058 * z, 0.012 * z, 0.03 * z),
			Z.map(sd * 0.15 * z, 0.046 * z, 0.04 * z),
			[0, 1, 0],
			{ bend: 0.2, hz: 3 },
		);
		hs.push(h);
		const cx = 0.056;
		const cy = 0.014;
		const W = f => {
			const Q = hang.round(up, 4).map(([x, y]) => [sd * (x - cx) * f, (y - cy) * f]);
			return sd > 0 ? Q : Q.reverse();
		};
		Z.add(
			q => {
				hang.shape(q, Z, W(1.16), {
					z,
					s: sd * (0.052 + cx * 1.16) * z,
					y: 0.014 * z,
					k0: 0.024 * z,
					k1: 0.033 * z,
					dome: 0.002,
					soft: 0.5,
					col: 6,
				});
				hang.shape(q, Z, W(0.66), {
					z,
					s: sd * (0.052 + cx * 0.66) * z,
					y: 0.018 * z,
					k0: 0.03 * z,
					k1: 0.04 * z,
					dome: 0.002,
					soft: 0.5,
					col: 4,
				});
			},
			[[h.id, 1]],
		);
	}
	return [
		lies(finish(c, 'back', 'trunk', LV.back, {}, { win: 0.06, ...pinned(hs) }), { back: 1, one: 1 }),
		onTwo(J, m, Z, [0.044 * z, 0.06 * z], [0.054 * z, -0.06 * z]),
	];
};
const tailBow = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 0.8 * (1 + S(o, 'size') * 0.45);
	const y = m.waist - 0.052 + S(o, 'height') * 0.03;
	const Z = flat(c, P, PI, y);
	const hs = [1, -1].map(sd => {
		const L = 0.105 * (1 + S(o, 'len') * 0.5) * (sd > 0 ? 1 : 0.86);
		const h = hangs(
			'tailbow' + (sd > 0 ? 'a' : 'b'),
			H('C_Hips'),
			Z.map(sd * 0.006, -0.012, 0.016),
			Z.map(sd * 0.046, -L, 0.026),
			Z.n,
			{ bend: 0.3, hz: 2 },
		);
		Z.add(
			q =>
				q.grid(
					(u, v) => {
						const e = [-1, 0, 1, 1, 0, -1][round(u * 6) % 6];
						const bk = round(u * 6) % 6 > 2 ? 0.003 : 0;
						const w = lerp(0.007, 0.024 * z, v ** 0.8);
						const low = v > 0.99 && !e ? 0.016 : 0;
						return Z.map(
							sd * lerp(0.004, 0.046, v) + e * w,
							-0.008 - L * v + low,
							0.018 + 0.012 * sin(v * PI * 0.9) - bk,
						);
					},
					6,
					7,
					{ raw: 1, soft: 1, col: (u, v) => R(v > 0.84 ? 6 : 0) },
				),
			[[h.id, 1]],
		);
		return h;
	});
	bowOn(Z, 0.105 * z, 0.052 * z, 0.01);
	return lies(finish(c, 'back', 'trunk', LV.back, {}, { win: 0.012, ...pinned(hs) }), {
		back: 1,
		one: 1,
		grow: 0,
		max: 0.14,
	});
};

// what the page offers
const pick = (n, l, d) => [n, l, d];
const one = {
	side: [
		'Which side',
		[
			['left', 'Left'],
			['right', 'Right'],
			['both', 'Both'],
		],
		'left',
	],
};
const PEND = {
	pendant: pick(
		'Pendant',
		[
			['star', 'Star'],
			['heart', 'Heart'],
			['cross', 'Cross'],
			['tag', 'Dog tag'],
			['tooth', 'Tooth'],
			['gem', 'Gem'],
			['none', 'None'],
		],
		'star',
	),
};
const SHAPE = d => ({
	kind: pick(
		'Shape',
		[
			['round', 'Round'],
			['star', 'Star'],
			['heart', 'Heart'],
			['shield', 'Shield'],
			['bolt', 'Bolt'],
		],
		d,
	),
});
const GOLD = ['#23252f', '#5b6070', '#15161d', '#ff5a7a', '#f0c860'];
const SILVER = ['#23252f', '#5b6070', '#15161d', '#3ce0d0', '#d4d8e4'];
const TAN = ['#8a5a3a', '#4a3024', '#2a1c16', '#ffb42e', '#d8c08a'];
const RED = ['#c8283c', '#ffffff', '#5a1020', '#ffd21f', '#d4d8e4'];
const TEAL = ['#2f7f86', '#eceaf2', '#1c4a50', '#ff5a3c', '#d4d8e4'];
const neckOf = s => (J, o) => necklace(J, { ...o, s });
export const TRINKETS = cached(
	{
		neck: {
			thin: it('Fine chain', neckOf('thin'), 'size len', SILVER, PEND),
			chunky: it('Chunky chain', neckOf('chunky'), 'size len', GOLD, {
				pendant: [...PEND.pendant.slice(0, 2), 'none'],
			}),
			double: it('Double chain', neckOf('double'), 'size len', GOLD, {
				pendant: [...PEND.pendant.slice(0, 2), 'gem'],
			}),
			lanyard: it('Lanyard and card', lanyard, 'len', [
				'#2a4bd0',
				'#ffffff',
				'#23252f',
				'#ffb42e',
				'#d4d8e4',
			]),
			bell: it('Bell collar', bellCollar, 'size', ['#c8283c', '#ffffff', '#23252f', '#ffd21f', '#f0c860']),
			spikes: it('Spiked collar', spikeCollar, 'size', SILVER),
			bandana: it('Bandana', bandana, 'len', RED),
			bolo: it('Bolo tie', bolo, 'len', ['#3a2a20', '#8a5a3a', '#1c1410', '#1f9a96', '#d4d8e4']),
			medal: it('Medal', medal, 'size len', ['#2a4bd0', '#ffffff', '#1a2050', '#c8283c', '#f0c860']),
			goggles: it('Goggles', goggles, 'size', ['#5b6070', '#23252f', '#15161d', '#ffb42e', '#d4d8e4']),
		},
		wrist: {
			bracelet: it('Bracelet', bracelet, 'height size', GOLD, {
				...one,
				kind: pick(
					'Style',
					[
						['beads', 'Beads'],
						['links', 'Links'],
						['charms', 'Charms'],
					],
					'beads',
				),
			}),
			bangles: it('Bangles', bangles, 'height size', GOLD, { ...one, count: many(3, 5) }),
			watch: it('Watch', watch, 'height size', ['#23252f', '#ffffff', '#15161d', '#ff5a3c', '#d4d8e4'], {
				...one,
				kind: pick(
					'Face',
					[
						['round', 'Round'],
						['square', 'Square'],
					],
					'round',
				),
			}),
			cord: it('Wrapped cord', cordWrap, 'height', TAN, { ...one, count: many(4, 6) }),
			sweat: it('Sweatband', sweatband, 'height width', RED, one),
			friends: it(
				'Friendship bands',
				friendship,
				'height',
				['#ff5a7a', '#3ce0d0', '#23252f', '#ffd21f', '#d4d8e4'],
				{ ...one, count: many(3, 4) },
			),
		},
		hands: {
			rings: it('Rings', rings, 'side size', GOLD, { count: many(2, 4) }),
			knuckle: it(
				'Knuckle rings',
				knuckles,
				'side size',
				['#e8b84a', '#5b6070', '#23252f', '#c8283c', '#e8b84a'],
				{
					count: many(4, 4),
					top: [
						'On top',
						[
							['plate', 'Flat plate'],
							['stone', 'Stone'],
							['plain', 'Plain'],
						],
						'plate',
					],
				},
			),
			half: it('Half gloves', gloveCut('half'), 'side', [
				'#2a2d36',
				'#5b6070',
				'#15161d',
				'#ff5a3c',
				'#d4d8e4',
			]),
			long: it('Long trimmed gloves', gloveCut('long'), 'side len', [
				'#eceaf2',
				'#c8a860',
				'#b9b6c6',
				'#c8283c',
				'#d8c08a',
			]),
			claws: it('Claw tips', claws, 'side len', SILVER),
			wraps: it(
				'Bandaged fingers',
				fingerWraps,
				'side',
				['#eceaf2', '#c9c6d6', '#b9b6c6', '#c9c6d6', '#d4d8e4'],
				{ count: many(3, 4) },
			),
		},
		clipped: {
			badge: it('Badge', badge, 'hip height size', TEAL, SHAPE('round')),
			pins: it('Pins', pins, 'hip height size', ['#ff5a7a', '#3ce0d0', '#23252f', '#ffd21f', '#d4d8e4'], {
				count: many(3, 5),
			}),
			patch: it('Patch', patch, 'hip size', TEAL, {
				...SHAPE('shield'),
				at: pick(
					'Where',
					[
						['arm', 'Sleeve'],
						['chest', 'Chest'],
					],
					'arm',
				),
			}),
			keys: it('Keychain', keychain, 'hip height size', GOLD),
			plush: it('Plush charm', plush, 'hip height size', [
				'#8fd0ff',
				'#ffffff',
				'#23252f',
				'#ffd21f',
				'#d4d8e4',
			]),
			wallet: it('Wallet chain', walletChain, 'hip len size', SILVER),
			radio: it('Radio', radio, 'hip size', ['#2a2d36', '#ff5a3c', '#15161d', '#d9ff3a', '#9aa0b0'], {
				at: pick(
					'Where',
					[
						['belt', 'Belt'],
						['chest', 'Chest'],
					],
					'belt',
				),
			}),
			cloth: it('Pocket cloth', pocketCloth, 'hip height size', [
				'#ffffff',
				'#23252f',
				'#c9c6d6',
				'#c8283c',
				'#d4d8e4',
			]),
			idtag: it('ID tag', idTag, 'hip height size', ['#2f7f86', '#ffffff', '#23252f', '#ffb42e', '#d4d8e4']),
			flower: it('Flower', flower, 'hip height size', [
				'#ff7a9a',
				'#ffd0dc',
				'#7a2040',
				'#ffd21f',
				'#d4d8e4',
			]),
		},
		back: {
			jet: it('Jet pack', jetpack, 'size', ['#eceaf2', '#ff5a3c', '#2a2d36', '#3ce0d0', '#d4d8e4']),
			guitar: it('Guitar case', guitar, 'hip size', ['#2a2d36', '#8a5a3a', '#15161d', '#ffb42e', '#d4d8e4']),
			quiver: it('Quiver', quiver, 'hip size', ['#8a5a3a', '#4a3024', '#2a1c16', '#c8283c', '#d8c08a']),
			sheath: it('Empty sheath', sheath, 'hip len', ['#1a2050', '#d8c08a', '#15161d', '#c8283c', '#f0c860']),
			tank: it('Air tank', tank, 'size', ['#ffb42e', '#2a2d36', '#15161d', '#eceaf2', '#d4d8e4']),
			scroll: it('Big scroll', scroll, 'hip size', ['#f0e4c8', '#a3203a', '#5a1020', '#c8283c', '#d8c08a']),
			wings: it('Winged bag', wingBag, 'size', ['#ff7a9a', '#ffffff', '#7a2040', '#ffc2d2', '#f0c860']),
			bow: it('Tail bow', tailBow, 'height len size', RED),
		},
	},
	(k, J) => (/rings|claws|wraps/.test(k) ? +gloved() : ''),
);
