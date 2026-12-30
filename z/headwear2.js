// More things to wear on the head, in the same form as HEADWEAR in face.js: name: { n: label, slot, make(J, B, options), press, c: colours }
import * as THREE from 'three';
import { REGIONS } from './shade.js';
import { TAU, PI, spow, prof } from '../js/geo.js';
import { solid, R, both } from './gear.js';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import { layOnHair, frame, hatFit } from './face.js';
import { measure, eyeOf } from './fit.js';
import { wave } from './ruffle.js';
import { feather, blade, lock, chainAt } from './creature2.js';
const { sin, cos, abs, min, max, hypot, sqrt, atan2, asin, exp, floor, round } = Math;
const V = p => new THREE.Vector3(p[0], p[1], p[2]);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const mat = (p = [0, 0, 0], r = [0, 0, 0], s = 1) =>
	new THREE.Matrix4().compose(
		V(p),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
		V(Array.isArray(s) ? s : [s, s, s]),
	);
const one = (o, k) => o[k] || 0;
const S1 = { raw: 1, soft: 1 };

// fitting
const wrapA = a => atan2(sin(a), cos(a));
// Hats are drawn for a head of this size, then scaled to the hair or the bare skull
const DOME = { x: 0.121, y: 0.131, z: 0.131 };
const WIDE = { x: 0.1215, y: 0.3, z: 0.1315 };
const brimY = (f, k) => th => lerp(k, f, 0.5 + 0.5 * cos(th));
const fitOf = B => hatFit(ctx.list, frame(B)); // other head shapes are handled afterwards, in fit.js
const press = (y0, r = DOME, k = 0.955) => ({ y0, r: { ...DOME, ...r }, k });
const LIGHT = (y0, dip) => ({ ...press(y0, { x: 0.1205, y: 0.3, z: 0.1305 }, 0.97), dip });

// looks
const plainLook = (key, line) => ({
	key,
	design: `{ int ri = int(vG + .5); c = uC[ri]; me = ri == 5 ? 1. : 0.; gl = me * .4; em = uEmit * (ri == 4 ? 1. : 0.); ${line} }`,
});
const flatLook = (key, rib) => ({
	key,
	design: REGIONS({ gl: [0, 0, 0.4, 0], me: [0, 1], em: [1, 0], rib }),
});
const CLOTH = flatLook('hw2cloth', [0, 0, 0]);
const KNIT = flatLook('hw2knit', [9.2, 9.2, 0.15]);
const STRAW = plainLook(
	'hw2straw',
	'if (ri == 0 || ri == 3) { float d = length(vec2(R.x, R.z - uEye.z + .091)), k = abs(fract((d + abs(R.y - uEye.y) * .35) * 88.) - .5) * 2.; c *= 1. - .13 * smoothstep(.55, .95, k); }',
);
const glass = (alpha, key = 'hw2glass', streak = 1) => ({
	alpha: 'BLEND',
	key,
	kind: 'cloth',
	shadow: 0,
	headwear: 0,
	ghost: 1,
	dec: [alpha, 0, 1, 1],
	design:
		'{ c = uC[4]; float s = R.x * .8 + R.y, k = band(fract(s * 22.) - .30, .10) + band(fract(s * 22.) - .50, .035); c = mix(c, vec3(1.), k * .7); diffuseColor.a = mix(uDec.x, 1., k * ' +
		(0.35 * streak).toFixed(3) +
		'); }',
});
const SHEER = {
	alpha: 'BLEND',
	key: 'hw2sheer',
	kind: 'cloth',
	shadow: 0,
	headwear: 0,
	ghost: 1,
	dec: [0.15, 0, 1, 1],
	design: '{ int ri = int(vG + .5); c = uC[ri]; diffuseColor.a = ri == 0 ? uDec.x : 1.; }',
};

// pieces with joints fn(b, T): draw on the head as usual
function build(key, fn, more = {}) {
	const ids = [H('C_Head')];
	const addBones = [];
	const springs = [];
	const T = {
		hang(b, name, pts, o, draw) {
			const n = o.n || 2;
			const m = b.m;
			const P = pts.map(p => {
				const v = V(p);
				return m ? v.applyMatrix4(m) : v;
			});
			const c =
				P.length > 2 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : new THREE.LineCurve3(P[0], P[1]);
			const Q = Array.from({ length: 41 }, (_, i) => c.getPointAt(i / 40));
			const first = ids.length;
			const tag = `${key}:${name}`;
			for (let i = 0; i <= n; i++) {
				addBones.push({ id: tag + i, at: c.getPointAt(i / n).toArray(), parent: i ? tag + (i - 1) : ids[0] });
				if (i < n) ids.push(tag + i);
			}
			springs.push({
				bones: [tag + '0'],
				stiff: o.stiff ?? 0.5,
				drag: 0.3,
				grav: o.grav ?? 0,
				what: o.what || 'strap',
				...(o.what === 'wing'
					? {}
					: o.what === 'cape'
						? { damp: 0.75, bend: 0.4, ride: { carry: 0.35, follow: 0.7, firm: 2.6 } }
						: { damp: 0.45, bend: 0.6, ride: { carry: 0.3, follow: 0.6, firm: 2.2 } }),
			});
			b.skin(
				(x, y, z) => {
					let best = 9;
					let t = 0;
					for (let i = 0; i <= 40; i++) {
						const q = Q[i];
						const d = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2;
						if (d < best) {
							best = d;
							t = i / 40;
						}
					}
					return o.free ? [first + min(n - 1, floor(t * n * 0.999)), 1] : chainAt(t, n, 0, first);
				},
				() => draw(b),
			);
		},
	};
	return solid(
		key,
		'cloth',
		ids,
		b =>
			b.skin(
				() => [0, 1],
				() => fn(b, T),
			),
		{ space: 'head', addBones, springs, ...more },
	);
}
// A person's face as measure() would give it, for things that are fitted afterwards
const plainFace = B => {
	const F = frame(B);
	return {
		F,
		form: '',
		snout: null,
		S: null,
		eye: [F.ex, F.ey, F.ez],
		eyeW: 0.02,
		eyeH: 0.02,
		mouth: [0, F.my, F.az + 0.085],
		chin: [0, F.chin, F.az + 0.08],
		skin: F.skin,
		front: (x, y) => F.skin(atan2(x, 0.085), y)[2],
		hair: () => 0,
		tent: () => () => 0,
	};
};
const onBeak = m => !!m.snout && !!(m.snout.q?.beak || m.snout.trunk);
const piece =
	(key, fn, more) =>
	(J, B, o = {}) =>
		build(key, (b, T) => fn(b, measure(B), o, T, B), { cast: 0, seat: 'own', ...more });
// A hat: drawn at the standard size, then fitted. size makes it a little larger or smaller all over
const hat =
	(key, fn, look, more) =>
	(J, B, o = {}) => {
		const F = frame(B);
		const [k, ky] = fitOf(B);
		return build(
			key,
			(b, T) =>
				b.in(mat([0, F.c[1] * (1 - ky), (F.c[2] - 0.006) * (1 - k)], [0, 0, 0], [k, ky, k]), () =>
					fn(b, F, o, T, B),
				),
			{ look, ...more },
		);
	};
const rim = (th, F, yb, r = DOME, k = 1) => {
	const a = asin(clamp(yb / r.y, -1, 1));
	return [F.c[0] + sin(th) * cos(a) * r.x * k, F.c[1] + yb, F.c[2] + cos(th) * cos(a) * r.z * k - 0.006];
};
const dome = (b, F, o = {}) => {
	const r = { ...DOME, ...o.r };
	const y0 = o.y0;
	b.grid(
		(u, v) => {
			const th = TAU * u;
			const s = asin(clamp(y0(th) / r.y, -1, 1));
			const a = lerp(s, PI / 2, v);
			const k = o.f ? o.f(th, v) : 1;
			const y = sin(a) * r.y;
			return [
				F.c[0] + sin(th) * cos(a) * r.x * k,
				F.c[1] + (y > 0 ? y * (o.up || 1) : y),
				F.c[2] + cos(th) * cos(a) * r.z * k - 0.006,
			];
		},
		o.nu || 60,
		o.nv || 20,
		{ ...S1, col: o.col || R(0) },
	);
};
const band = (b, F, y0, h, t, col, o = {}) => {
	const r = { ...DOME, ...o.r };
	b.grid(
		(u, v) => {
			const th = TAU * u;
			const q = TAU * v;
			const p = rim(th, F, y0(th) + (o.lift ?? h * 0.5) + h * 0.5 * sin(q), r);
			const k = 1 + (t * (0.5 + 0.5 * cos(q))) / hypot(p[0] - F.c[0], p[2] - F.c[2]);
			return [F.c[0] + (p[0] - F.c[0]) * k, p[1], F.c[2] + (p[2] - F.c[2]) * k];
		},
		64,
		10,
		{ ...S1, col: typeof col === 'function' ? col : R(col) },
	);
};

const onDome = (F, th, el, out = 0, roll = 0, k = 1) => {
	const n = [sin(th) * cos(el), sin(el), cos(th) * cos(el)];
	const r = 1 / hypot(n[0] / DOME.x, n[1] / DOME.y, n[2] / DOME.z) + out;
	return new THREE.Matrix4()
		.makeTranslation(n[0] * r, F.c[1] + n[1] * r, F.c[2] - 0.006 + n[2] * r)
		.multiply(new THREE.Matrix4().makeRotationY(th))
		.multiply(new THREE.Matrix4().makeRotationX(-el))
		.multiply(new THREE.Matrix4().makeRotationZ(roll))
		.multiply(new THREE.Matrix4().makeScale(k, k, k));
};
// A brim all the way round: len(th) how far it goes, dy(th, v) how it rises or falls on the way
const brim = (b, F, y0, len, dy, o = {}) =>
	b.shell(
		(u, v) => {
			const th = TAU * u;
			const p = rim(th, F, y0(th) + 0.004);
			const x = p[0] - F.c[0];
			const z = p[2] - F.c[2];
			const k = 1 + (len(th) * v) / hypot(x, z);
			return [F.c[0] + x * k, p[1] + dy(th, v), F.c[2] + z * k];
		},
		72,
		o.nv || 9,
		o.th || 0.0042,
		{
			...S1,
			wrap: 1,
			col: (u, v, x, y, z, back) => R(back ? (o.under ?? 3) : v > (o.edge ?? 2) ? 1 : (o.col ?? 0)),
		},
	);
// The part above the brim: rows of [0..1, width against the head, height]
const tall = (b, F, y0, W, Y, o = {}) => {
	const w = prof(W);
	const y = prof(Y);
	b.grid(
		(u, v) => {
			const th = TAU * u;
			const p = rim(th, F, y0(th) + 0.002);
			const k = w(v) * (o.f ? o.f(th, v) : 1);
			const base = lerp(y0(th), o.level ?? 0.02, smooth(0, 0.4, v));
			return [
				F.c[0] + (p[0] - F.c[0]) * k + (o.dx ? o.dx(v) : 0),
				F.c[1] + base + y(v) + (o.rise ? o.rise(th, v) : 0),
				F.c[2] + (p[2] - F.c[2]) * k + (o.dz ? o.dz(v, th) : 0),
			];
		},
		o.nu || 60,
		o.nv || 34,
		{ ...S1, col: o.col || R(0) },
	);
};
const peak = (b, F, y0, o = {}) => {
	const A = o.a ?? 0.98;
	const L = o.len ?? 0.07;
	b.shell(
		(u, v) => {
			const th = lerp(-A, A, u);
			const t = u * 2 - 1;
			const e = sqrt(max(0, 1 - t * t));
			const p = rim(th, F, y0(th) + 0.006);
			const x = p[0] - F.c[0];
			const z = p[2] - F.c[2];
			const q = (L * v * e ** 0.55) / hypot(x, z);
			return [
				F.c[0] + x * (1 + q * 0.4),
				p[1] - (o.drop ?? 0.02) * v ** 1.3 - (o.bend ?? 0.02) * t * t * v,
				F.c[2] + z * (1 + q * 1.12),
			];
		},
		26,
		9,
		0.004,
		{ ...S1, col: (u, v, x, y, z, back) => R(back ? 3 : (o.col ?? 1)) },
	);
};
// A cord or strap round the head: over the skin in front, over the hair at the back
const strap = (b, m, y, h, t, col, o = {}) => {
	const F = m.F;
	const a = o.a || 0;
	b.grid(
		(u, v) => {
			const th = lerp(a, TAU - a, u);
			const q = TAU * v;
			const Y = y(th);
			const r = wrap(m, th, Y, o.off ?? 0.004);
			return [sin(th) * (r + t * cos(q)), Y + h * sin(q), F.az + cos(th) * (r + t * cos(q))];
		},
		90,
		8,
		{ ...S1, open: 0, col: R(col) },
	);
};

const wrap = (m, th, y, off = 0.004) => {
	const w = wrapA(th);
	const f = smooth(0.62, 1.0, abs(w));
	const g = d => {
		const p = m.skin(w + d, y);
		const s = hypot(p[0], p[2] - m.F.az);
		return max(s, f ? m.hair(w + d, y) + 0.001 : 0);
	};
	const s = hypot(m.skin(w, y)[0], m.skin(w, y)[2] - m.F.az);
	return lerp(s, max(g(0), (g(0) + g(0.12) + g(-0.12) + g(0.24) + g(-0.24)) / 5), f) + off;
};
const onSkin = (b, m, a, y0, y1, off, o = {}) =>
	b.grid(
		(u, v) => {
			const back = v > 0.5;
			const w = back ? 2 - v * 2 : v * 2;
			const t = u * 2 - 1;
			const th = t * a + (o.turn || 0);
			const y = lerp(y0(t), y1(t), w);
			return m.skin(th, y, back ? 0.0028 : off(t, w));
		},
		o.nu || 48,
		o.nv || 24,
		{ ...S1, open: 1, col: o.col || R(0) },
	);

// shapes used more than once
const star = (r, k = 0.46, n = 5) =>
	Array.from({ length: n * 2 }, (_, i) => {
		const a = PI / 2 + (i / n) * PI;
		const q = i % 2 ? r * k : r;
		return [cos(a) * q, sin(a) * q];
	});
const crescent = r => [
	...Array.from({ length: 15 }, (_, i) => {
		const a = lerp(0.75, TAU - 0.75, i / 14);
		return [cos(a) * r, sin(a) * r];
	}),
	...Array.from({ length: 13 }, (_, i) => {
		const a = lerp(TAU - 1.02, 1.02, (i + 0.5) / 13);
		return [r * 0.36 + cos(a) * r * 0.8, sin(a) * r * 0.8];
	}),
];
const bloom = (b, r, n, petal, mid, o = {}) => {
	for (let i = 0; i < n; i++) {
		const a = (i / n) * TAU + (o.a || 0);
		b.in(
			mat([cos(a) * r * 0.56, sin(a) * r * 0.56, 0], [0, 0, a]).multiply(mat([0, 0, 0], [0, -0.3, 0])),
			() =>
				b.blob([0, 0, 0], [r * 0.5, r * (o.w || 0.36), r * 0.13], { nu: 16, nv: 10, soft: 1, col: R(petal) }),
		);
	}
	b.blob([0, 0, r * 0.1], [r * 0.27, r * 0.27, r * 0.18], { nu: 14, nv: 9, soft: 1, col: R(mid) });
};
// A ribbon: two full loops and a knot. Loops are about 6 cm long at scale 1
const loops = (b, o = {}) => {
	both(b, () =>
		b.grid(
			(u, v) => {
				const a = TAU * u;
				const w = 0.008 + 0.026 * sin(min(1, v * 1.04) * PI * 0.64) ** 1.1;
				const e = v > 0.97 ? 0.35 : 1;
				const x = 0.005 + 0.058 * v;
				return [
					x,
					w * spow(sin(a), 0.85) * e + 0.011 * v * v,
					(0.0045 + 0.012 * sin(v * PI)) * spow(cos(a), 0.85) * e,
				];
			},
			28,
			18,
			{
				...S1,
				col: (u, v) => R(o.fold !== undefined && v < 0.3 && abs(u - 0) > 0.06 && u < 0.94 ? o.fold : 0),
			},
		),
	);
	b.blob([0, 0, 0.002], [0.0105, 0.013, 0.0105], { nu: 18, nv: 12, soft: 1, e: 0.8, col: R(o.knot ?? 1) });
};
// One ribbon end, cut to a point in the middle
const tailOf = (b, T, name, pts, w, o = {}) =>
	T.hang(b, name, pts, { n: o.n || 3, what: 'cape', stiff: o.stiff ?? 0.7, ...o.spring }, b => {
		const c = new THREE.CatmullRomCurve3(pts.map(V), false, 'centripetal');
		const S = o.across || [1, 0, 0];
		b.shell(
			(u, v) => {
				const p = c.getPointAt(clamp(v - 0.1 * (1 - abs(u - 0.5) * 2) * smooth(0.75, 1, v)));
				const k = w * (0.55 + 0.45 * smooth(0, 0.5, v)) * (u - 0.5) * 2;
				return [p.x + S[0] * k, p.y + S[1] * k, p.z + S[2] * k + 0.004 * sin(v * 7 + u * 2)];
			},
			6,
			20,
			0.0028,
			{ ...S1, col: R(o.col ?? 0) },
		);
	});
// A full tassel hanging from a bead
const threads = (b, at, r, L, col, cap) => {
	b.blob([at[0], at[1], at[2]], [r * 0.74, r * 0.8, r * 0.74], { nu: 16, nv: 10, soft: 1, col: R(cap) });
	b.grid(
		(u, v) => {
			const a = TAU * u;
			const k =
				r *
				(0.62 + 0.5 * smooth(0, 0.8, v)) *
				(1 + 0.09 * cos(a * 7) * smooth(0.1, 0.5, v)) *
				(v > 0.97 ? 0.2 : 1);
			return [at[0] + sin(a) * k, at[1] - r * 0.4 - L * min(1, v * 1.02), at[2] + cos(a) * k];
		},
		42,
		12,
		{ ...S1, col: R(col) },
	);
};
const tube = (b, pts, r, col, o = {}) =>
	b.tube(pts, r, { nu: 10, nv: 18, soft: 1, ...o, col: typeof col === 'function' ? col : R(col) });
const ring = (b, r, t, col, o = {}) =>
	b.grid(
		(u, v) => {
			const a = TAU * u;
			const q = TAU * v;
			return [(r + t * cos(q)) * cos(a), (r * (o.k || 1) + t * cos(q)) * sin(a), t * (o.z || 1) * sin(q)];
		},
		o.nu || 34,
		8,
		{ ...S1, col: R(col) },
	);

// hats
const Y1 = brimY(0.034, -0.03);
const Y2 = brimY(0.05, 0.0);
const YH = brimY(0.026, -0.072);
const T_ = (n, slot, make, c, more) => ({ n, slot, make, c, ...more });
const YC = th => Y1(th) + 0.05 * Math.sqrt(max(0, 1 - (wrapA(th - PI) / 0.46) ** 2)); // the edge, with the arch at the back

const ruffled = (b, arc) => {
	for (const [W, back, ph, amp] of [
		[0.072, -0.013, 0.7, 0.0098],
		[0.052, 0.0036, 0, 0.0092],
	]) {
		const F = wave({
			W,
			folds: 11,
			len: 0.36,
			amp,
			ph,
			free: 1,
			at: (u, t) => {
				const a = lerp(0.17, PI - 0.17, u);
				const f = 0.2 + 0.8 * sin(clamp((a - 0.1) / (PI - 0.2)) * PI) ** 0.85;
				const p = arc(a, 0, back);
				const out = [cos(a) * 0.97, sin(a) * 0.97, -0.24];
				const l = Math.hypot(...out);
				const d = out.map(v => v / l);
				return {
					p: [0, 1, 2].map(i => p[i] + d[i] * (W * f * t - 0.003)),
					n: [cos(a) * 0.24, sin(a) * 0.24, 0.97],
					d,
					k: f,
				};
			},
		});
		b.shell(F.P, F.nu, F.nv, 0.0026, { ...S1, col: (u, v) => R(v > 0.8 ? 3 : 0) });
	}
};
const hats = {
	cap: T_(
		'Cap',
		'hat',
		hat(
			'hatcap',
			(b, F, o) => {
				const seam = th => {
					const k = abs((((((th / TAU) * 6 + 1e-4) % 1) + 1) % 1) - 0.5) * 2;
					return exp(-(((1 - k) / 0.045) ** 2));
				};
				dome(b, F, {
					y0: YC,
					up: 0.99,
					nu: 144,
					nv: 26,
					f: (th, v) => 1 + 0.006 * (1 - v ** 6) - 0.01 * seam(th) * (1 - v ** 8),
					col: (u, v) => {
						const a = abs(wrapA(TAU * u));
						return R(a < (((PI / 6) * 1.99) / 2) * 2 && v < 0.985 ? 1 : 0);
					},
				});
				band(b, F, YC, 0.0075, 0.002, 0, { lift: 0.001 });
				const strapY = th => Y1(th) + 0.003;
				b.grid(
					(u, v) => {
						const th = PI + lerp(-0.5, 0.5, u);
						const q = TAU * v;
						const p = rim(th, F, strapY(th) + 0.0065 * sin(q), DOME, 1);
						return [p[0] + sin(th) * 0.0024 * cos(q), p[1], p[2] + cos(th) * 0.0024 * cos(q)];
					},
					24,
					8,
					{ ...S1, open: 0, col: R(3) },
				);
				for (const x of [-0.1, 0, 0.1])
					b.blob(rim(PI + x, F, strapY(PI), DOME, 1.022), [0.0032, 0.0032, 0.0022], {
						nu: 10,
						nv: 7,
						soft: 1,
						col: R(5),
					});
				peak(b, F, Y1, { len: 0.078, drop: 0.014, bend: 0.03 });
				for (const k of [0.55, 0.8])
					tube(
						b,
						Array.from({ length: 15 }, (_, i) => {
							const t = i / 7 - 1;
							const th = t * 0.98 * 0.9;
							const e = Math.sqrt(max(0, 1 - (t * 0.9) ** 2));
							const p = rim(th, F, Y1(th) + 0.006);
							const x = p[0];
							const z = p[2] - F.c[2];
							const q = (0.078 * k * e ** 0.55) / hypot(x, z);
							return [
								x * (1 + q * 0.4),
								p[1] - 0.014 * k ** 1.3 - 0.03 * (t * 0.9) ** 2 * k + 0.0022,
								F.c[2] + z * (1 + q * 1.12),
							];
						}),
						0.0009,
						0,
						{ nu: 6, nv: 40 },
					);
				b.blob([F.c[0], F.c[1] + 0.1305, F.c[2] - 0.006], [0.0085, 0.005, 0.0085], {
					nu: 16,
					nv: 9,
					soft: 1,
					col: R(1),
				});
			},
			CLOTH,
		),
		['#e8343c', '#f6f1e7', '#15161d', '#8e1f2f', '#ffc52e', '#d4d8e4'],
		{ press: press(Y1) },
	),
	gogglesup: T_(
		'Goggles on the hair',
		'hat',
		hat('hatgoggles', (b, F) => {
			const y0 = brimY(0.066, 0.012);
			band(b, F, y0, 0.02, 0.004, 1, { r: WIDE, lift: 0 });
			for (const s of [1, -1]) {
				const p = rim(s * 0.29, F, 0.07, WIDE, 1.05);
				b.in(mat(p, [-0.36, s * 0.29, 0]), () => cup(b, 0.034, 0.026, null));
			}
			const p = rim(0, F, 0.07, WIDE, 1.1);
			tube(
				b,
				[
					[-0.01, p[1], p[2] + 0.004],
					[0, p[1] + 0.002, p[2] + 0.006],
					[0.01, p[1], p[2] + 0.004],
				],
				0.005,
				3,
			);
		}),
		['#5a4636', '#2f2a2a', '#1c1a1e', '#3a3430', '#ffb03a', '#c9a35a'],
		{ press: LIGHT(brimY(0.066, 0.012), { h: 0.02 }) },
	),
	straw: T_(
		'Straw hat',
		'hat',
		hat(
			'hatstraw',
			(b, F) => {
				brim(
					b,
					F,
					Y2,
					th => 0.092 + 0.006 * sin(th * 2 + 0.5),
					(th, v) => -0.016 * v + 0.012 * sin(th * 3 + 0.4) * v * v,
				);
				tall(
					b,
					F,
					Y2,
					[
						[0, 1.02],
						[0.35, 0.99],
						[0.62, 0.9],
						[0.82, 0.66],
						[0.94, 0.34],
						[1, 0.002],
					],
					[
						[0, 0],
						[0.35, 0.042],
						[0.62, 0.074],
						[0.82, 0.092],
						[1, 0.098],
					],
				);
				band(b, F, Y2, 0.026, 0.0042, 1, { lift: 0.018, r: { x: 0.1245, y: 0.3, z: 0.1345 } });
				for (const [t, q, c] of [
					[0.78, 0.021, 4],
					[0.98, 0.015, 1],
				])
					b.in(mat(rim(t, F, Y2(t) + 0.032, { x: 0.129, y: 0.3, z: 0.139 }, 1.02), [0, t, t]), () =>
						bloom(b, q, 6, 4, c === 4 ? 1 : 2),
					);
			},
			STRAW,
		),
		['#ecd9a4', '#2f8f86', '#8a6a34', '#d9c284', '#fff2c0', '#d4d8e4'],
		{ press: press(Y2, { y: 0.118 }, 0.94) },
	),
	cone: T_(
		'Wide conical hat',
		'hat',
		hat(
			'hatcone',
			(b, F) => {
				const h = 0.205;
				const r = 0.245;
				b.shell(
					(u, v) => {
						const th = TAU * u;
						const q = v ** 0.94;
						return [
							sin(th) * r * q,
							F.c[1] + 0.012 + h * (1 - v) * (1 - 0.1 * sin(v * PI)) - 0.01 * v * v,
							F.c[2] - 0.006 + cos(th) * r * q,
						];
					},
					72,
					22,
					0.0045,
					{ ...S1, wrap: 1, col: (u, v, x, y, z, back) => R(back ? 3 : v > 0.955 ? 1 : 0) },
				);
				b.blob([0, F.c[1] + 0.012 + h, F.c[2] - 0.006], [0.011, 0.008, 0.011], {
					nu: 14,
					nv: 9,
					soft: 1,
					col: R(1),
				});
			},
			STRAW,
		),
		['#dcc088', '#7a4a2e', '#5a3a24', '#c2a468', '#ffc52e', '#d4d8e4'],
		{ press: press(brimY(0.046, 0.01), { x: 0.116, y: 0.108, z: 0.126 }, 0.94) },
	),
	officer: T_(
		'Peaked cap',
		'hat',
		hat(
			'hatofficer',
			(b, F) => {
				band(b, F, Y1, 0.04, 0.003, 1, { lift: 0.018, r: { x: 0.1235, y: 0.3, z: 0.1335 } });
				tall(
					b,
					F,
					th => Y1(th) + 0.036,
					[
						[0, 1.03],
						[0.28, 1.18],
						[0.4, 1.3],
						[0.48, 1.29],
						[0.72, 0.86],
						[1, 0.002],
					],
					[
						[0, 0],
						[0.28, 0.03],
						[0.4, 0.052],
						[0.48, 0.063],
						[0.75, 0.074],
						[1, 0.077],
					],
					{
						level: 0.054,
						rise: (th, v) =>
							0.024 * cos(th) * sin((min(1, v * 1.6) * PI) / 2) * (v > 0.5 ? 1 - smooth(0.5, 1, v) : 1),
					},
				);
				peak(b, F, Y1, { len: 0.066, drop: 0.034, bend: 0.026, a: 0.92, col: 2 });
				const c = lt =>
					[-0.95, -0.6, -0.2, 0.2, 0.6, 0.95].map(t => {
						const p = rim(t, F, Y1(t) + 0.016, { x: 0.1265, y: 0.3, z: 0.1365 }, 1.018);
						return p;
					});
				tube(b, c(), 0.003, 5, { nv: 30 });
				both(b, () =>
					b.blob(rim(0.98, F, Y1(0.98) + 0.016, { x: 0.1265, y: 0.3, z: 0.1365 }, 1.015), 0.0058, {
						nu: 14,
						nv: 9,
						soft: 1,
						col: R(5),
					}),
				);
				b.in(mat(rim(0, F, 0.09, { x: 0.13, y: 0.3, z: 0.15 }, 1.02), [0.22, 0, 0]), () => {
					b.plate(
						[
							[0, -0.02],
							[0.014, -0.008],
							[0.016, 0.01],
							[0, 0.017],
							[-0.016, 0.01],
							[-0.014, -0.008],
						],
						0.006,
						{ bevel: 0.002, col: R(5) },
					);
					b.blob([0, 0.001, 0.004], [0.006, 0.006, 0.0035], { nu: 14, nv: 9, soft: 1, col: R(4) });
				});
			},
			CLOTH,
		),
		['#2b3352', '#1b2036', '#14161f', '#1b2036', '#d8323c', '#e2b64a'],
		{ press: press(Y1) },
	),
	bucket: T_(
		'Bucket hat',
		'hat',
		hat(
			'hatbucket',
			(b, F) => {
				tall(
					b,
					F,
					Y2,
					[
						[0, 1.035],
						[0.4, 1.0],
						[0.66, 0.9],
						[0.72, 0.84],
						[0.86, 0.45],
						[1, 0.002],
					],
					[
						[0, 0],
						[0.4, 0.046],
						[0.66, 0.08],
						[0.72, 0.086],
						[0.86, 0.091],
						[1, 0.092],
					],
				);
				brim(
					b,
					F,
					Y2,
					() => 0.052,
					(th, v) => -0.034 * v - 0.004 * v * v,
					{ th: 0.0046, edge: 0.92 },
				);
				band(b, F, Y2, 0.006, 0.003, 1, { lift: 0.002, r: { x: 0.1265, y: 0.3, z: 0.1365 } });
			},
			CLOTH,
		),
		['#8fb04a', '#6a8a30', '#4a6020', '#7a9a3c', '#ffc52e', '#d4d8e4'],
		{ press: press(Y2, { y: 0.112 }, 0.94) },
	),
	tophat: T_(
		'Top hat',
		'hat',
		hat('hattop', (b, F) => topHat(b, F), CLOTH),
		['#26232e', '#b8283a', '#15141b', '#1c1a24', '#ffc52e', '#e2b64a'],
		{ press: press(Y2, { y: 0.118 }, 0.94) },
	),
	minitop: T_(
		'Mini top hat',
		'hat',
		hat(
			'hatmini',
			(b, F, o) => {
				const s = o.side < 0 ? -1 : 1;
				const k = 0.44 * (1 + one(o, 'size') * 0.3);
				const e = 0.62;
				b.in(
					mat([F.c[0] + s * sin(e) * 0.118, F.c[1] + cos(e) * 0.124, F.c[2] + 0.03], [0.22, 0, -s * e], k),
					() =>
						b.in(mat([0, -F.c[1] - 0.01, -F.c[2]]), () => {
							topHat(b, F);
							b.in(mat([0.0, F.c[1] + 0.046, F.c[2] + 0.15], [0, 0, 0], 0.95), () => loops(b, { knot: 5 }));
						}),
				);
			},
			CLOTH,
		),
		['#26232e', '#b8283a', '#15141b', '#1c1a24', '#ffc52e', '#e2b64a'],
	),
	hardhat: T_(
		'Hard hat',
		'hat',
		hat('hathard', (b, F) => {
			const r = { x: 0.13, y: 0.136, z: 0.14 };
			dome(b, F, {
				y0: Y1,
				r,
				nu: 72,
				f: (th, v) => 1 + 0.03 * exp(-(((sin(th) * (1 - v)) / 0.13) ** 2)) * smooth(0, 0.25, v),
			});
			for (const x of [0, 0.034, -0.034])
				tube(
					b,
					Array.from({ length: 9 }, (_, i) => {
						const a = lerp(0.42, PI - 0.52, i / 8);
						const c = sqrt(1 - (x / r.x) ** 2);
						return [x, F.c[1] + sin(a) * r.y * c + 0.001, F.c[2] - 0.006 + cos(a) * r.z * c];
					}),
					x ? 0.0062 : 0.0098,
					0,
					{ rb: x ? 0.0036 : 0.0056, hint: [1, 0, 0], nv: 26 },
				);
			brim(
				b,
				F,
				Y1,
				th => 0.016 + 0.034 * smooth(0.35, 1, 0.5 + 0.5 * cos(th)),
				(th, v) => -0.006 * v,
				{ th: 0.005 },
			);
			b.in(mat(rim(0, F, 0.076, r, 1.055), [-0.46, 0, 0]), () =>
				b.plate(
					[
						[-0.015, -0.01],
						[0.015, -0.01],
						[0.015, 0.01],
						[-0.015, 0.01],
					],
					0.004,
					{ bevel: 0.0014, col: R(1) },
				),
			);
		}),
		['#ffc21f', '#ffffff', '#23252f', '#c98f12', '#ff5a3c', '#d4d8e4'],
		{ press: press(Y1) },
	),
	helmet: T_(
		'Helmet with visor',
		'hat',
		(J, B, o = {}) => {
			const F = frame(B);
			const [k, ky] = fitOf(B);
			const m = measure(B);
			const M = mat([0, F.c[1] * (1 - ky), (F.c[2] - 0.006) * (1 - k)], [0, 0, 0], [k, ky, k]);
			const r = { x: 0.136, y: 0.142, z: 0.145 };
			const y0 = th => lerp(-0.082, 0.036, smooth(-0.1, 0.62, cos(th)));
			const more = max(0, m.tip[2] - F.ez - 0.03);
			const shellPart = build('hathelmet', b =>
				b.in(M, () => {
					dome(b, F, {
						y0,
						r,
						nu: 84,
						nv: 24,
						col: (u, v) => {
							const t = abs(wrapA(TAU * u));
							return R(v < 0.055 ? 3 : t < 0.16 && v < 0.94 ? 1 : 0);
						},
					});
					band(b, F, y0, 0.009, 0.004, 3, { lift: 0, r });
					for (const s of [1, -1])
						b.in(mat([s * 0.137, F.c[1] - 0.012, F.c[2] + 0.012], [0, 0, (-s * PI) / 2]), () =>
							b.lathe(
								[
									[0, 0.013],
									[0.014, 0.013],
									[0.019, 0.01],
									[0.021, 0.004],
									[0.021, -0.006],
								],
								{ nu: 30, col: (u, v) => R(v < 0.3 ? 5 : 1) },
							),
						);
				}),
			);
			const vis = build(
				'hathelmet',
				b =>
					b.in(M, () =>
						b.shell(
							(u, v) => {
								const t = u * 2 - 1;
								const th = t * 1.42;
								const y = lerp(0.044, lerp(-0.082, -0.048, t * t), v);
								const rr = 0.15 + 0.01 * sin(v * PI) + more * (1 - t * t) * smooth(0, 0.7, v);
								return [sin(th) * (rr - 0.01), F.c[1] + y, F.c[2] - 0.006 + cos(th) * rr];
							},
							40,
							14,
							0.0028,
							{ ...S1, col: R(4) },
						),
					),
				{ cast: 0 },
			);
			vis.look = glass(0.13, 'hw2visor', 0.3);
			return [shellPart, vis];
		},
		['#eef1f7', '#ff5a3c', '#23252f', '#3b3f4e', '#3a8fd8', '#c9ccd8'],
		{ press: press(YH, { x: 0.126, y: 0.134, z: 0.134 }, 0.95) },
	),
	flowercrown: T_(
		'Flower crown',
		'hat',
		hat(
			'hatflowers',
			(b, F, o) => {
				const y0 = brimY(0.062, 0.03);
				const at = (th, k = 1) => rim(th, F, y0(th), WIDE, k);
				for (const f of [0, PI])
					b.grid(
						(u, v) => {
							const th = TAU * u;
							const q = TAU * v;
							const a = th * 9 + f;
							const p = at(th, 1.02 + 0.022 * cos(a));
							return [
								p[0] + sin(th) * 0.0042 * cos(q),
								p[1] + 0.004 * sin(a) + 0.0042 * sin(q),
								p[2] + cos(th) * 0.0042 * cos(q),
							];
						},
						120,
						7,
						{ ...S1, col: R(3) },
					);
				const n = 11;
				for (let i = 0; i < n; i++) {
					const th = (i - (n - 1) / 2) * 0.5;
					const big = i % 2 === 0;
					const p = at(th, 1.075);
					const r = (big ? 0.024 : 0.0165) * (1 + one(o, 'size') * 0.3);
					b.in(mat(p, [-0.16, th, i * 0.7]), () => bloom(b, r, big ? 6 : 5, big ? 0 : 1, 4));
					for (const s of [1, -1]) {
						const d = [cos(th) * s * 0.7, 0.45 * (i % 2 ? 1 : -0.6), -sin(th) * s * 0.7];
						const q = at(th + s * 0.16, 1.05);
						blade(
							b,
							[0, 0.35, 0.7, 1].map(t => add(q, d, 0.03 * t)),
							[sin(th), 0.15, cos(th)],
							{
								w: v => 0.0085 * sin(clamp(0.06 + v * 0.94) * PI) ** 0.8 + 0.0003,
								cup: 0.25,
								th: 0.003,
								nu: 6,
								nv: 9,
								r: 3,
							},
						);
					}
				}
			},
			CLOTH,
		),
		['#ff8fae', '#fff2f5', '#c4506f', '#5a9a4a', '#ffd21f', '#e6c25a'],
		{ press: LIGHT(brimY(0.052, 0.02), { h: 0.022 }) },
	),
	tiara: T_(
		'Tiara',
		'hat',
		hat(
			'hattiara',
			(b, F) => {
				const at = (th, y, k = 1) => {
					const p = rim(th, F, 0.07 - 0.042 * (th / 1.5) ** 2 + y, WIDE, k);
					return p;
				};
				const A = 1.42;
				const hgt = t =>
					0.01 + 0.04 * max(0, 1 - abs(t) * 1.15) ** 1.3 * (0.62 + 0.38 * cos(t * PI * 5) ** 2);
				b.shell(
					(u, v) => {
						const t = u * 2 - 1;
						return at(t * A, hgt(t) * v, 1.02 + 0.035 * v);
					},
					72,
					6,
					0.0034,
					{ ...S1, col: R(5) },
				);
				tube(
					b,
					Array.from({ length: 15 }, (_, i) => at((i / 7 - 1) * A, 0.002, 1.025)),
					0.0038,
					5,
					{ nv: 60 },
				);
				[
					[0, 0.012, 0.0095],
					[0.42, 0.01, 0.0068],
					[-0.42, 0.01, 0.0068],
					[0.8, 0.006, 0.005],
					[-0.8, 0.006, 0.005],
				].forEach(([th, y, r], i) =>
					b.in(mat(at(th, y + 0.01, 1.055), [-0.1, th, 0]), () =>
						b.blob([0, 0, 0], [r * 0.78, r, r * 0.55], {
							nu: 16,
							nv: 10,
							soft: 1,
							e: 0.85,
							col: R(i ? 0 : 4),
						}),
					),
				);
				b.blob(at(0, 0.053, 1.06), 0.0052, { nu: 14, nv: 9, soft: 1, col: R(0) });
			},
			undefined,
			{ cast: 0 },
		),
		['#ffffff', '#dfe8ff', '#a9b4d8', '#c9d2ea', '#7ab8ff', '#e8ecf6'],
		{
			press: {
				y0: th => 0.064 - 0.042 * (min(abs(th), 1.5) / 1.5) ** 2,
				r: WIDE,
				k: 1,
				dip: { h: 0.014, on: 1 },
			},
		},
	),
	headscarf: T_(
		'Headscarf',
		'hat',
		hat(
			'hatscarf',
			(b, F, o, T) => {
				const y0 = brimY(0.062, -0.06);
				dome(b, F, {
					y0,
					r: { x: 0.1245, y: 0.134, z: 0.1355 },
					nu: 72,
					f: (th, v) => 1 + 0.01 * sin(th * 5 + v * 5) * (1 - v) * smooth(0.2, 0.9, 0.5 - 0.5 * cos(th)),
					col: (u, v) => R(v < 0.075 ? 1 : 0),
				});
				band(b, F, y0, 0.01, 0.0034, 1, { lift: 0.001, r: { x: 0.1245, y: 0.134, z: 0.1355 } });
				const p = rim(PI, F, -0.058, DOME, 1.06);
				b.blob(p, [0.018, 0.013, 0.012], { nu: 18, nv: 12, soft: 1, col: R(0) });
				for (const s of [1, -1])
					tailOf(
						b,
						T,
						s > 0 ? 'l' : 'r',
						[
							[p[0] + s * 0.006, p[1], p[2]],
							[p[0] + s * 0.02, p[1] - 0.034, p[2] - 0.012],
							[p[0] + s * 0.03, p[1] - 0.072, p[2] - 0.016],
							[p[0] + s * 0.036, p[1] - 0.112, p[2] - 0.012],
						],
						0.019,
						{ across: [0.92, 0.1 * s, 0] },
					);
			},
			CLOTH,
		),
		['#d8433a', '#fff2dc', '#8e2a26', '#a83230', '#ffc52e', '#d4d8e4'],
		{ press: press(brimY(0.06, -0.056)) },
	),
	maid: T_(
		'Maid headdress',
		'hat',
		hat(
			'hatmaid',
			(b, F, o, T) => {
				const arc = (a, y, z, k = 1) => [
					cos(a) * 0.1245 * k,
					F.c[1] + sin(a) * (0.134 * k + y) - 0.004,
					F.c[2] + 0.024 + z,
				];
				if (o.frill === 'full') ruffled(b, arc);
				else
					b.shell(
						(u, v) => {
							const a = lerp(0.2, PI - 0.2, u);
							const f = sin(clamp((a - 0.16) / (PI - 0.32)) * PI) ** 0.45;
							const w = sin(u * PI * 26) * 0.006 * v;
							return arc(a, 0.036 * v * f, w - 0.01 * v, 1 + 0.012 * v);
						},
						156,
						7,
						0.0028,
						{ ...S1, col: (u, v) => R(v > 0.9 ? 1 : 0) },
					);
				b.grid(
					(u, v) => {
						const a = lerp(0.06, PI - 0.06, u);
						const q = TAU * v;
						return arc(a, 0.005 * cos(q), 0.011 * sin(q));
					},
					48,
					8,
					{ ...S1, open: 1, col: R(1) },
				);
				both(b, s => {
					const p = arc(0.2, 0, -0.004, 1.03);
					b.in(mat(p, [0, PI / 2 - 0.3, 0.1], 0.34), () => loops(b, { knot: 1 }));
					tailOf(
						b,
						T,
						s > 0 ? 'l' : 'r',
						[
							p,
							add(p, [0.006, -0.04, -0.006]),
							add(p, [0.008, -0.08, -0.01]),
							add(p, [0.006, -0.118, -0.012]),
						],
						0.0075,
						{ across: [0, 0, 1], col: 1 },
					);
				});
			},
			CLOTH,
		),
		['#ffffff', '#2b2836', '#c9c6d4', '#e4e2ec', '#ffc52e', '#d4d8e4'],
		{ press: LIGHT(brimY(0.034, 0.034), { arch: [0.1245, 0.134, -0.004, 0.024], w: 0.011 }) },
	),
	sleepcap: T_(
		'Sleep cap',
		'hat',
		hat(
			'hatsleep',
			(b, F, o, T) => {
				const s = o.side < 0 ? -1 : 1;
				dome(b, F, {
					y0: Y1,
					r: { x: 0.1235, y: 0.14, z: 0.1335 },
					nu: 72,
					up: 1.02,
					col: (u, v) => R(floor(v * 5.5) % 2 ? 3 : 0),
				});
				band(b, F, Y1, 0.034, 0.012, 1, { lift: 0.012, r: { x: 0.1235, y: 0.3, z: 0.1335 } });
				const top = F.c[1] + 0.112;
				const z = F.c[2] - 0.01;
				const P = [
					[s * 0.012, top, z],
					[s * 0.062, top + 0.04, z - 0.012],
					[s * 0.124, top + 0.012, z - 0.02],
					[s * 0.16, top - 0.058, z - 0.018],
					[s * 0.168, top - 0.128, z - 0.01],
				];
				T.hang(b, 'tip', P, { n: 4, what: 'wing', stiff: 0.05 }, b => {
					tube(
						b,
						P,
						prof([
							[0, 0.064],
							[0.22, 0.056],
							[0.55, 0.034],
							[0.85, 0.016],
							[1, 0.009],
						]),
						(u, v) => R(floor(v * 7) % 2 ? 3 : 0),
						{ nu: 26, nv: 56 },
					);
					b.blob(add(P[4], [0, -0.014, 0]), 0.024, {
						nu: 26,
						nv: 18,
						soft: 1,
						f: (x, y, q, u, v) => {
							const k = 1 + 0.09 * sin(u * 57) * sin(v * 29);
							return [x * k, y * k, q * k];
						},
						col: R(1),
					});
				});
			},
			CLOTH,
		),
		['#5a78c8', '#ffffff', '#33467e', '#8fa8e4', '#ffd21f', '#d4d8e4'],
		{ press: press(Y1) },
	),
	chef: T_(
		'Chef hat',
		'hat',
		hat(
			'hatchef',
			(b, F) => {
				band(b, F, Y2, 0.054, 0.0045, 0, { lift: 0.028, r: { x: 0.1225, y: 0.3, z: 0.1325 } });
				tall(
					b,
					F,
					th => Y2(th) + 0.046,
					[
						[0, 0.99],
						[0.14, 1.1],
						[0.34, 1.3],
						[0.52, 1.34],
						[0.7, 1.16],
						[0.86, 0.72],
						[1, 0.002],
					],
					[
						[0, 0],
						[0.14, 0.014],
						[0.34, 0.044],
						[0.52, 0.078],
						[0.7, 0.106],
						[0.86, 0.122],
						[1, 0.124],
					],
					{
						level: 0.066,
						nu: 96,
						nv: 40,
						f: (th, v) => 1 + 0.038 * cos(th * 9) * sin(clamp(v * 1.15) * PI) ** 0.7,
						dx: v => 0.01 * v,
					},
				);
			},
			CLOTH,
		),
		['#ffffff', '#e4e2ec', '#c9c6d4', '#e4e2ec', '#ffc52e', '#d4d8e4'],
		{ press: press(Y2, { y: 0.118 }, 0.94) },
	),
	earmuffs: T_(
		'Ear muffs',
		'hat',
		hat(
			'hatmuffs',
			(b, F) => {
				const r = 0.129;
				b.grid(
					(u, v) => {
						const a = lerp(-0.1, PI + 0.1, u);
						const q = TAU * v;
						return [
							cos(a) * (r + 0.0042 * cos(q)),
							F.c[1] - 0.03 + sin(a) * (r + 0.04 + 0.0042 * cos(q)),
							F.c[2] + 0.002 + 0.0085 * sin(q),
						];
					},
					48,
					10,
					{ ...S1, open: 1, col: R(1) },
				);
				both(b, () =>
					b.blob([0.129, F.c[1] - 0.046, F.c[2] + 0.002], [0.025, 0.042, 0.042], {
						nu: 40,
						nv: 26,
						soft: 1,
						f: (x, y, z, u, v) => {
							const k = 1 + 0.06 * sin(u * TAU * 8) * sin(v * PI * 7);
							return [x * k, y * k, z * k];
						},
						col: R(0),
					}),
				);
			},
			CLOTH,
		),
		['#ffb3c4', '#f6f1f4', '#c46a80', '#e88fa4', '#ffc52e', '#d4d8e4'],
		{ press: LIGHT(brimY(0.034, 0.034), { arch: [0.129, 0.169, -0.03, 0.002], w: 0.0085 }) },
	),
};
function topHat(b, F) {
	brim(
		b,
		F,
		Y2,
		() => 0.044,
		(th, v) => 0.02 * sin(th) ** 2 * v * v - 0.004 * cos(th) ** 2 * v,
		{ th: 0.005, edge: 0.93 },
	);
	tall(
		b,
		F,
		Y2,
		[
			[0, 1.02],
			[0.3, 0.96],
			[0.7, 0.99],
			[0.86, 1.05],
			[0.9, 1.02],
			[0.95, 0.6],
			[1, 0.002],
		],
		[
			[0, 0],
			[0.3, 0.055],
			[0.7, 0.128],
			[0.86, 0.158],
			[0.9, 0.163],
			[0.95, 0.164],
			[1, 0.164],
		],
		{ nv: 44 },
	);
	band(b, F, Y2, 0.032, 0.004, 1, { lift: 0.022, r: { x: 0.1235, y: 0.3, z: 0.1335 } });
}
// One goggle cup, facing +z. seat(x, y) gives the depth of whatever its back edge rests on
function cup(b, w, h, seat) {
	const rows = [
		[1.02, -0.016, 2],
		[1.16, -0.012, 2],
		[1.17, 0.0, 0],
		[1.14, 0.009, 0],
		[1.02, 0.012, 0],
		[0.9, 0.009, 0],
		[0.88, 0.004, 5],
	];
	b.grid(
		(u, v) => {
			const [k, z] = rows[round(v * (rows.length - 1))];
			const a = TAU * u;
			const x = w * k * spow(cos(a), 0.72);
			const y = h * k * spow(sin(a), 0.72);
			return [x, y, v === 0 && seat ? seat(x, y) : z];
		},
		40,
		rows.length - 1,
		{ ...S1, open: 0, col: (u, v) => R(rows[min(rows.length - 1, round(v * (rows.length - 1)))][2]) },
	);
	b.grid(
		(u, v) => {
			const a = TAU * u;
			return [
				w * 0.92 * v * spow(cos(a), 0.72),
				h * 0.92 * v * spow(sin(a), 0.72),
				0.005 + 0.006 * (1 - v * v),
			];
		},
		40,
		7,
		{ ...S1, col: R(4) },
	);
}

const seatZ = (m, x, y, w, h) =>
	max(
		m.eye[2] + 0.0285,
		m.front(0, y + h * 0.3) + 0.003,
		...[-0.8, 0, 0.8].flatMap(i => [-0.8, 0.8].map(j => m.front(x + w * i, y + h * j) + 0.0055)),
	);
const arms = (b, m, x, y, z, t, col = 0) =>
	both(b, () => {
		const az = m.F.az;
		const beast = !m.S?.plain && !!(m.form || m.S);
		const S = [x, y, z - 0.006];
		const e = m.skin(1.5, y, beast ? -0.006 : 0.004);
		const E = [beast ? e[0] : max(e[0], 0.1005), y - 0.003, e[2]];
		const out = p => {
			const th = atan2(p[0], p[2] - az);
			const q = m.skin(th, p[1], 0.0035);
			const hug = hypot(q[0], q[2] - az);
			const r = beast ? hug + lerp(0.0025, -0.014, smooth(1.26, 1.38, th)) : max(hypot(p[0], p[2] - az), hug);
			return [sin(th) * r, p[1], az + cos(th) * r];
		};
		const P = [
			S,
			...[0.16, 0.32, 0.48, 0.64, 0.82].map(k => out(mix(S, E, k))),
			E,
			...(beast
				? [[E[0] - 0.006, y - 0.006, E[2] - 0.014]]
				: [
						[E[0] - 0.001, y - 0.006, E[2] - 0.03],
						[E[0] - 0.005, y - 0.02, E[2] - 0.044],
					]),
		];
		tube(b, P, u => t * lerp(1.05, 0.75, u), col, { rb: t * 0.6, hint: [1, 0, 0], nu: 8, nv: 40 });
	});
const grown = (m, B) => clamp((m.eyeH / eyeOf(B)[1] + m.eyeW / eyeOf(B)[0]) / 2, 1, 1.5);
// Frames that follow any closed outline P(angle)
const outlined =
	(key, P, q) =>
	(J, B, o = {}) => {
		const m = measure(B);
		const k = (1 + one(o, 'size') * 0.25) * grown(m, B);
		const x = m.eye[0] + (q.dx || 0.001);
		const y = m.eye[1] + (q.dy ?? -0.003);
		const w = q.w * k;
		const h = q.h * k;
		const t = q.t;
		const z = seatZ(m, x, y, w, h) + (q.dz || 0);
		const pt = a => P(a).map(v => v * k);
		const side = (b, fn) => both(b, () => b.in(mat([x, y, z], [0, 0.18, 0]), () => fn(b)));
		const fr = build(
			key,
			b => {
				side(b, b =>
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const s = TAU * v;
							const [px, py] = pt(a);
							const [x1, y1] = pt(a - 0.03);
							const [x2, y2] = pt(a + 0.03);
							const l = hypot(x2 - x1, y2 - y1) || 1;
							return [
								px + ((y2 - y1) / l) * cos(s) * t,
								py - ((x2 - x1) / l) * cos(s) * t,
								sin(s) * t * (q.deep || 1),
							];
						},
						60,
						8,
						{ ...S1, col: R(q.col || 0) },
					),
				);
				const yb = y + h * (q.by ?? 0.3);
				const e = x - w * (q.bx ?? 0.92);
				tube(
					b,
					[
						[-e, yb, z + 0.004],
						[-0.006, yb + h * 0.16, z + 0.0075],
						[0.006, yb + h * 0.16, z + 0.0075],
						[e, yb, z + 0.004],
					],
					t * 0.95,
					q.col || 0,
					{ hint: [0, 1, 0], nu: 8, nv: 14 },
				);
				arms(b, m, x + w * 0.97, y + h * (q.ay ?? 0.32), z, t, q.col || 0);
			},
			{ cast: 0, seat: 'own' },
		);
		const le = build(
			key,
			b =>
				side(b, b =>
					b.grid(
						(u, v) => {
							const [px, py] = pt(TAU * u);
							return [px * v * 0.97, py * v * 0.97, 0.003 * (1 - v * v)];
						},
						60,
						6,
						{ ...S1, col: R(4) },
					),
				),
			{ cast: 0, seat: 'own' },
		);
		le.look = glass(q.a);
		return [fr, le];
	};
const heartP = a => {
	const t = a - PI / 2;
	const s = sin(t);
	return [
		0.0325 * s * s * s,
		(0.0305 * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))) / 16 + 0.002,
	];
};
const starP = a => {
	const q = (((((a - PI / 2) / TAU) * 5) % 1) + 1) % 1;
	const r = 0.0365 * lerp(1, 0.56, smooth(0, 1, 1 - abs(q * 2 - 1)));
	return [cos(a) * r, sin(a) * r];
};
const ovalP = (w, h) => a => [w * cos(a), h * sin(a)];
const eyes = {
	goggles: T_(
		'Goggles',
		'eyes',
		piece('eyegoggles', (b, m, o, T, B) => {
			const k = (1 + one(o, 'size') * 0.2) * grown(m, B);
			const w = 0.0335 * k;
			const h = 0.0255 * k;
			const x = m.eye[0] + 0.002;
			const y = m.eye[1];
			const z = max(m.eye[2] + 0.03, m.front(x, y + h) + 0.01, m.front(x - w * 0.8, y) + 0.01);
			both(b, () =>
				b.in(mat([x, y, z]), () => cup(b, w, h, (px, py) => m.front(x + px, y + py) + 0.0008 - z)),
			);
			tube(
				b,
				[
					[-(x - w * 1.05), y + 0.003, z + 0.001],
					[0, y + 0.006, max(z + 0.003, m.front(0, y + 0.006) + 0.005)],
					[x - w * 1.05, y + 0.003, z + 0.001],
				],
				0.0052,
				2,
			);
			strap(b, m, th => y + 0.004 + 0.012 * smooth(0.6, 0, 0.5 + 0.5 * cos(th)), 0.0105, 0.002, 1, {
				a: atan2(x + w * 1.05, z - 0.012 - m.F.az),
				off: m.S && !m.S.plain ? 0.0005 : 0.005,
			});
		}),
		['#3b3f4e', '#23252f', '#15161d', '#3b3f4e', '#38c8e0', '#c9ccd8'],
	),
	onelens: T_(
		'One-lens visor',
		'eyes',
		(J, B, o = {}) => {
			const m = measure(B);
			const s = o.side < 0 ? -1 : 1;
			const x = m.eye[0] + 0.004;
			const y = m.eye[1];
			const g = grown(m, B);
			const w = 0.036 * g;
			const h = 0.023 * g;
			const z = seatZ(m, x, y, w, h) + 0.003;
			const M = mat([0, 0, 0], [0, 0, 0], [s, 1, 1]);
			const pane = (px, py) => [x + px, y + py, z - 3.2 * max(0, px + 0.012) ** 2];
			const fr = build(
				'eyelens',
				b =>
					b.in(M, () => {
						tube(
							b,
							Array.from({ length: 9 }, (_, i) => pane(lerp(-w, w * 1.05, i / 8), h + 0.001)),
							0.0034,
							0,
							{ rb: 0.0026, nv: 24 },
						);
						const e = pane(w * 1.05, h * 0.4);
						const sd = m.skin(1.5, y - 0.004, 0.01);
						const ex = max(sd[0], 0.106);
						tube(
							b,
							[pane(w * 1.0, h), e, [ex - 0.006, y + 0.002, lerp(e[2], sd[2], 0.6)], [ex, y - 0.004, sd[2]]],
							0.0042,
							0,
							{ nv: 22 },
						);
						b.in(mat([ex, y - 0.006, sd[2] - 0.004], [0, 0, -PI / 2]), () =>
							b.lathe(
								[
									[0, 0.014],
									[0.0105, 0.014],
									[0.0125, 0.012],
									[0.019, 0.01],
									[0.0215, 0.006],
									[0.0215, -0.008],
								],
								{ nu: 32, col: (u, v) => R(v < 0.28 ? 4 : v < 0.52 ? 1 : 0) },
							),
						);
					}),
				{ cast: 0 },
			);
			const le = build(
				'eyelens',
				b =>
					b.in(M, () =>
						b.shell(
							(u, v) => {
								const px = lerp(-w, w, u);
								const c = 1 - 0.26 * smooth(0.55, 1, abs(u * 2 - 1));
								return pane(px, lerp(-h * c, h, v));
							},
							18,
							8,
							0.0022,
							{ ...S1, col: R(4) },
						),
					),
				{ cast: 0 },
			);
			le.look = glass(0.52);
			return [fr, le];
		},
		['#eceaf2', '#ff5a3c', '#23252f', '#3b3f4e', '#4ae0a0', '#c9ccd8'],
	),
	wrapvisor: T_(
		'Full visor',
		'eyes',
		(J, B, o = {}) => {
			const m = measure(B);
			const A = 1.3;
			const k = (1 + one(o, 'size') * 0.3) * grown(m, B);
			const y0 = t => m.eye[1] - 0.025 * k - 0.004 * t * t + 0.01 * exp(-((t / 0.1) ** 2));
			const y1 = t => m.eye[1] + 0.03 * k - 0.006 * t * t;
			const at = (t, w) => {
				const y = lerp(y0(t), y1(t), w);
				const p = m.skin(t * A, y, 0.017);
				const z = m.eye[2] + 0.024 - 0.03 * t * t - 0.4 * max(0, abs(t) - 0.55) ** 2;
				return abs(t) < 0.62 ? [p[0], p[1], max(p[2], lerp(z, p[2], smooth(0.35, 0.62, abs(t))))] : p;
			};
			const fr = build(
				'eyevisor',
				b => {
					for (const w of [0, 1])
						tube(
							b,
							Array.from({ length: 25 }, (_, i) => at(i / 12 - 1, w)),
							0.0036,
							w ? 0 : 2,
							{ nv: 72, hint: [0, 1, 0] },
						);
					both(b, () => {
						const p = at(1, 0.5);
						const q = m.skin(1.62, m.eye[1] + 0.001, 0.008);
						tube(b, [add(p, [-0.002, 0, 0.006]), mix(p, q, 0.55), q], [0.026 * k, 0.02, 0.014], 0, {
							rb: [0.006, 0.0065, 0.005],
							hint: [1, 0, 0],
							nu: 16,
							nv: 16,
						});
						b.blob(add(mix(p, q, 0.5), [0.0062, 0.001, 0]), [0.0022, 0.0075, 0.0075], {
							nu: 14,
							nv: 9,
							soft: 1,
							col: R(1),
						});
					});
				},
				{ cast: 0, seat: 'own' },
			);
			const le = build(
				'eyevisor',
				b => b.shell((u, v) => at(u * 2 - 1, v), 56, 10, 0.0026, { ...S1, col: R(4) }),
				{ cast: 0 },
			);
			le.look = glass(0.86);
			return [fr, le];
		},
		['#eceaf2', '#ff5a3c', '#23252f', '#3b3f4e', '#2b3a68', '#c9ccd8'],
	),
	monocle: T_(
		'Monocle',
		'eyes',
		(J, B, o = {}) => {
			const m = measure(B);
			const s = o.side < 0 ? -1 : 1;
			const x = m.eye[0];
			const y = m.eye[1] - 0.002;
			const r = 0.0265 * grown(m, B);
			const z =
				m.snout || m.form
					? max(
							m.eye[2] + 0.0225,
							...[-0.4, 0.1, 0.8].flatMap(i =>
								[-0.35, 0.75].map(j => m.front(x + r * i, y + r * j) + 0.0045),
							),
						)
					: seatZ(m, x, y, r, r) - 0.004;
			const M = mat([0, 0, 0], [0, 0, 0], [s, 1, 1]);
			const fr = build(
				'eyemonocle',
				(b, T) =>
					b.in(M, () => {
						b.in(mat([x, y, z], [0, 0.2, 0]), () => ring(b, r, 0.0026, 5));
						const p0 = [x + r * 0.92, y - r * 0.42, z - 0.008];
						const q = m.skin(1.12, y - 0.055, 0.01);
						const P = [
							p0,
							add(mix(p0, q, 0.5), [0.006, -0.004, 0.004]),
							q,
							[q[0] + 0.002, q[1] - 0.03, q[2] - 0.004],
						];
						T.hang(b, 'chain', P, { n: 3, what: 'strap', stiff: 0.6 }, b => {
							const c = new THREE.CatmullRomCurve3(P.map(V), false, 'centripetal');
							for (let i = 0; i < 20; i++) {
								const p = c.getPointAt(i / 19);
								b.blob([p.x, p.y, p.z], [0.0021, 0.0026, 0.0021], { nu: 8, nv: 6, soft: 1, col: R(5) });
							}
							b.blob(add(P[3], [0, -0.006, 0]), 0.0058, { nu: 14, nv: 9, soft: 1, col: R(0) });
						});
					}),
				{ cast: 0 },
			);
			const le = build(
				'eyemonocle',
				b =>
					b.in(M, () =>
						b.in(mat([x, y, z], [0, 0.2, 0]), () =>
							b.grid(
								(u, v) => {
									const a = TAU * u;
									return [r * 0.98 * v * cos(a), r * 0.98 * v * sin(a), 0.003 * (1 - v * v)];
								},
								36,
								6,
								{ ...S1, col: R(4) },
							),
						),
					),
				{ cast: 0 },
			);
			le.look = glass(0.18);
			return [fr, le];
		},
		['#e8343c', '#c9a24a', '#8a6a2a', '#c9a24a', '#e4f2ff', '#e6c25a'],
	),
	hearts: T_(
		'Heart glasses',
		'eyes',
		outlined('eyehearts', heartP, { w: 0.0325, h: 0.029, t: 0.0034, a: 0.8, by: 0.15, bx: 0.95, ay: 0.45 }),
		['#ff4a7a', '#ff4a7a', '#8e1f3f', '#c4305a', '#ff9ac0', '#e6c25a'],
	),
	stars: T_(
		'Star glasses',
		'eyes',
		outlined('eyestars', starP, {
			w: 0.0345,
			h: 0.034,
			t: 0.0034,
			a: 0.82,
			by: 0.3,
			bx: 0.96,
			ay: 0.3,
			dx: 0.002,
		}),
		['#ffc52e', '#ffc52e', '#a87410', '#e0a020', '#ff7a4a', '#e6c25a'],
	),
	reading: T_(
		'Reading glasses',
		'eyes',
		outlined('eyereading', ovalP(0.0205, 0.0165), {
			w: 0.0205,
			h: 0.0165,
			t: 0.0017,
			a: 0.16,
			dy: -0.0215,
			dz: 0.003,
			dx: -0.004,
			by: 0.25,
			bx: 1.0,
			col: 5,
		}),
		['#c9a24a', '#c9a24a', '#8a6a2a', '#c9a24a', '#e8f4ff', '#d8b45a'],
	),
	blindfold: T_(
		'Blindfold',
		'eyes',
		piece(
			'eyeblind',
			(b, m, o, T, B) => {
				const F = m.F;
				const y = m.eye[1];
				const hh = 0.0225 * (1 + one(o, 'size') * 0.4) * grown(m, B) ** 1.4;
				const line = th => y + 0.01 * smooth(0.6, 0, 0.5 + 0.5 * cos(th));
				b.grid(
					(u, v) => {
						const th = TAU * u;
						const back = v > 0.5;
						const q = back ? 2 - v * 2 : v * 2;
						const f = smooth(0.28, 0.74, 0.5 + 0.5 * cos(th));
						const Y = line(th) + (q - 0.5) * 2 * lerp(0.015, hh, f);
						const r = wrap(
							m,
							th,
							Y,
							back ? 0.0036 : 0.0086 + 0.003 * sin(q * PI) + 0.0014 * sin(q * 16 + th * 2),
						);
						return [sin(th) * r, Y, F.az + cos(th) * r];
					},
					96,
					20,
					{ ...S1, col: R(0) },
				);
				const p = [0, line(PI), F.az - wrap(m, PI, line(PI), 0.012)];
				b.blob(p, [0.015, 0.012, 0.01], { nu: 18, nv: 12, soft: 1, col: R(0) });
				for (const s of [1, -1])
					tailOf(
						b,
						T,
						s > 0 ? 'l' : 'r',
						[
							[s * 0.006, p[1], p[2]],
							[s * 0.022, p[1] - 0.04, p[2] - 0.012],
							[s * 0.032, p[1] - 0.09, p[2] - 0.014],
							[s * 0.034, p[1] - 0.15, p[2] - 0.008],
						],
						0.013,
						{ n: 4, across: [0.95, 0, 0] },
					);
			},
			{ look: CLOTH },
		),
		['#23222c', '#3a3846', '#15141b', '#3a3846', '#ffc52e', '#d4d8e4'],
	),
	eyemask: T_(
		'Sleep mask',
		'eyes',
		piece(
			'eyemask2',
			(b, m, o, T, B) => {
				const y = m.eye[1];
				const g = grown(m, B) ** 1.3;
				const a = 0.86 * min(1.15, g);
				const e = t => abs(t) ** 2.6;
				onSkin(
					b,
					m,
					a,
					t => y + g * (-0.031 + 0.02 * exp(-(((t * a) / 0.15) ** 2)) + 0.022 * e(t)),
					t => y + g * (0.03 - 0.02 * e(t) - 0.004 * exp(-(((t * a) / 0.2) ** 2))),
					(t, w) => 0.0042 + 0.0105 * sin(clamp(w) * PI) ** 0.5 * (1 - e(t) * 0.8),
					{
						nu: 64,
						col: (u, v) => {
							const w = v > 0.5 ? 2 - v * 2 : v * 2;
							return R(w < 0.1 || w > 0.9 || u < 0.03 || u > 0.97 ? 1 : 0);
						},
					},
				);
				strap(b, m, th => y + 0.001 + 0.01 * smooth(0.6, 0, 0.5 + 0.5 * cos(th)), 0.007, 0.0018, 1, {
					a: a * 0.96,
					off: 0.005,
				});
			},
			{ look: CLOTH },
		),
		['#7a8fe0', '#f2f0fa', '#4a5aa0', '#a9b8f0', '#ffd21f', '#d4d8e4'],
	),
};

// on the face
const loopsOnEars = (b, m, y) =>
	both(b, () => {
		const e = m.skin(1.1, y, 0.006);
		const q = m.skin(1.62, y + 0.012, 0.003);
		const x = max(q[0], 0.099);
		tube(
			b,
			[
				e,
				[x, y + 0.01, lerp(e[2], q[2], 0.55)],
				[x + 0.004, y + 0.034, q[2] - 0.012],
				[x - 0.002, y + 0.05, q[2] - 0.016],
			],
			0.0017,
			1,
			{ nu: 6 },
		);
	});
const face = {
	foxmask: T_(
		'Fox mask',
		'mouth',
		(J, B, o = {}) => {
			const F = frame(B);
			const [k, ky] = fitOf(B);
			const s = o.side < 0 ? -1 : 1;
			const th = 0.92;
			const z = (x, y) => {
				const e = clamp(1 - (x / 0.06) ** 2 - ((y - 0.004) / 0.07) ** 2);
				return (
					0.03 * e ** 0.55 +
					0.034 * exp(-((x / 0.017) ** 2) - ((y + 0.02) / 0.024) ** 2) +
					0.004 * exp(-(((abs(x) - 0.024) / 0.013) ** 2) - ((y - 0.026) / 0.01) ** 2)
				);
			};
			const edge = a => {
				const x = sin(a);
				const y = cos(a);
				return [x * 0.058 * (y < 0 ? 1 - 0.42 * (-y) ** 1.6 : 1 - 0.1 * y), y > 0 ? y * 0.056 : y * 0.066];
			};
			const on = (x, y, d = 0.0012) => [x, y, z(x, y) + d];
			return build(
				'foxmask',
				b =>
					b.in(mat([0, F.c[1] * (1 - ky), (F.c[2] - 0.006) * (1 - k)], [0, 0, 0], [k * s, ky, k]), () => {
						b.in(onDome(F, th, 0.4, 0.006, -0.14, 0.92 * (1 + one(o, 'size') * 0.25)), () => {
							b.grid(
								(u, v) => {
									const [x, y] = edge(TAU * u);
									const q = v < 0.5 ? v * 2 : 2 - v * 2;
									const d = v < 0.5 ? 0 : -0.0045;
									return [x * q, y * q, z(x * q, y * q) + d];
								},
								56,
								28,
								{ ...S1, col: (u, v) => R(v > 0.54 ? 3 : 0) },
							);
							both(b, () => {
								const E = [
									[0.03, 0.036, 0.012],
									[0.04, 0.064, 0.01],
									[0.047, 0.092, 0.004],
								];
								tube(
									b,
									E,
									prof([
										[0, 0.02],
										[0.45, 0.0135],
										[0.85, 0.005],
										[1, 0.0006],
									]),
									0,
									{
										rb: prof([
											[0, 0.0085],
											[0.5, 0.006],
											[1, 0.0005],
										]),
										hint: [0, 0, 1],
										nu: 18,
										nv: 22,
									},
								);
								tube(
									b,
									E.map(([x, y, q], i) => [x - 0.0005, y - 0.002, q + 0.0072 - i * 0.0022]),
									prof([
										[0, 0.01],
										[0.45, 0.0075],
										[0.8, 0.003],
										[1, 0.0005],
									]),
									1,
									{ rb: 0.0016, hint: [0, 0, 1], nu: 12, nv: 16 },
								);
								tube(
									b,
									[
										[0.01, 0.0],
										[0.019, 0.007],
										[0.029, 0.013],
										[0.041, 0.021],
									].map(p => on(...p)),
									prof([
										[0, 0.0006],
										[0.35, 0.0048],
										[0.7, 0.0036],
										[1, 0.0004],
									]),
									2,
									{ rb: 0.0011, hint: [0, 0, 1], nv: 20 },
								);
								tube(
									b,
									[
										[0.012, -0.008],
										[0.022, 0.001],
										[0.032, 0.007],
										[0.044, 0.014],
									].map(p => on(...p, 0.0007)),
									prof([
										[0, 0.0004],
										[0.5, 0.0022],
										[1, 0.0004],
									]),
									1,
									{ rb: 0.0009, hint: [0, 0, 1], nv: 18 },
								);
								for (const [y, l] of [
									[-0.018, 0.018],
									[-0.028, 0.013],
								])
									tube(
										b,
										[
											[0.024, y],
											[0.024 + l * 0.5, y + 0.003],
											[0.024 + l, y + 0.008],
										].map(p => on(...p, 0.0009)),
										prof([
											[0, 0.003],
											[0.6, 0.0022],
											[1, 0.0004],
										]),
										1,
										{ rb: 0.0009, hint: [0, 0, 1], nv: 14 },
									);
							});
							b.blob([0, -0.019, z(0, -0.019) + 0.0005], [0.0068, 0.0048, 0.0042], {
								nu: 16,
								nv: 10,
								soft: 1,
								col: R(2),
							});
							tube(
								b,
								[
									[0, 0.046],
									[0, 0.036],
									[0, 0.024],
								].map(p => on(...p)),
								prof([
									[0, 0.0008],
									[0.55, 0.0062],
									[1, 0.0005],
								]),
								1,
								{ rb: 0.0011, hint: [0, 0, 1], nv: 16 },
							);
						});
						band(b, F, brimY(0.062, 0.012), 0.0045, 0.0024, 1, { lift: 0.002 });
					}),
				{ seat: 'hat', cast: 0 },
			);
		},
		['#fffaf2', '#d8323c', '#23202a', '#d9c9b4', '#ffc52e', '#e2b64a'],
	),
	halfmask: T_(
		'Half mask',
		'mouth',
		piece('halfmask', (b, m, o) => {
			const s = o.side < 0 ? -1 : 1;
			const ex = m.eye[0];
			const ey = m.eye[1];
			const hx = m.eyeW * 1.16 + 0.003;
			const hy = m.eyeH * 1.15 + 0.003;
			const dep = max(0.06, m.front(ex, ey) - m.F.az);
			const out = a => {
				const c = cos(a);
				const q = sin(a);
				const x = ex + c * (c > 0 ? 0.05 : ex - 0.0035);
				const y = ey - 0.01 + q * (q > 0 ? 0.058 : 0.058 - 0.014 * max(0, -c));
				return [x, y];
			};
			b.in(mat([0, 0, 0], [0, 0, 0], [s, 1, 1]), () => {
				b.grid(
					(u, v) => {
						const a = TAU * u;
						const w = v < 0.5 ? v * 2 : 2 - v * 2;
						const [ox, oy] = out(a);
						const ix = ex + 0.001 + cos(a) * hx;
						const iy = ey + sin(a) * hy;
						const x = lerp(ix, ox, w);
						const y = lerp(iy, oy, w);
						return m.skin(
							atan2(x, dep) * (1 + 0.1 * smooth(0.05, 0.1, x)),
							y,
							v < 0.5 ? 0.004 + 0.006 * sin(clamp(0.1 + w * 0.84) * PI) ** 0.6 : 0.0014,
						);
					},
					72,
					28,
					{ ...S1, col: (u, v) => R(v < 0.035 || (v > 0.44 && v < 0.56) ? 1 : 0) },
				);
			});
		}),
		['#f6f3ee', '#d9b45a', '#8a8494', '#cfc9c0', '#ffc52e', '#e2b64a'],
	),
	respirator: T_(
		'Respirator',
		'mouth',
		(J, B, o = {}) =>
			build(
				'respirator',
				(b, T) => {
					let m = measure(B);
					if (onBeak(m)) m = plainFace(B);
					const F = m.F;
					const my = m.mouth[1];
					const top = lerp(m.eye[1], my, 0.52);
					const low = (!m.form && ctx.list?.chin !== undefined ? ctx.list.chin : m.chin[1]) - 0.002;
					const more = m.form ? 0.006 : 0;
					if (!m.form && !m.S && !m.snout) {
						const m0 = m;
						const T = m0.tent();
						m = {
							...m0,
							skin: (th, y, off = 0) => {
								const p = m0.skin(th, y);
								const r = max(hypot(p[0], p[2] - F.az), T(wrapA(th), y)) + off;
								return [sin(th) * r, y, F.az + cos(th) * r];
							},
						};
					}
					onSkin(
						b,
						m,
						0.92,
						t => lerp(low, low + 0.034, t * t),
						t => lerp(top + 0.004, top - 0.016, t * t),
						(t, w) => 0.0075 + more + 0.0105 * bump(w, 0.46, 0.36) * bump(t, 0, 0.62),
						{
							col: (u, v) => {
								const w = v > 0.5 ? 2 - v * 2 : v * 2;
								return R(w < 0.09 || w > 0.91 || u < 0.04 || u > 0.96 ? 1 : 0);
							},
						},
					);
					b.in(mat(m.skin(0, my - 0.001, 0.018 + more), [PI / 2 - 0.06, 0, 0]), () =>
						b.lathe(
							[
								[0, 0.013],
								[0.0095, 0.013],
								[0.012, 0.0105],
								[0.0165, 0.0085],
								[0.0175, 0.002],
								[0.0175, -0.01],
							],
							{ nu: 32, col: (u, v) => R(v < 0.24 ? 4 : v < 0.62 ? 5 : 1) },
						),
					);
					both(b, () =>
						b.in(mat(m.skin(0.6, my - 0.01, 0.012 + more * 0.5), [PI / 2 + 0.3, 0, -0.78]), () => {
							b.lathe(
								[
									[0, 0.04],
									[0.016, 0.04],
									[0.0205, 0.0365],
									[0.0205, 0.024],
									[0.0185, 0.022],
									[0.0185, 0.018],
									[0.0205, 0.016],
									[0.0205, 0.005],
									[0.015, 0.001],
									[0.015, -0.01],
								],
								{ nu: 34, col: (u, v) => R(v < 0.23 ? 5 : v > 0.42 && v < 0.58 ? 4 : 2) },
							);
						}),
					);
					for (const [y, h] of [
						[top - 0.014, 0.03],
						[low + 0.036, -0.004],
					])
						strap(b, m, th => y + h * smooth(0.75, 0.1, 0.5 + 0.5 * cos(th)), 0.005, 0.0016, 1, {
							a: 0.84,
							off: 0.004,
						});
				},
				{ cast: 0, seat: onBeak(measure(B)) ? 'face' : 'own' },
			),
		['#4a5060', '#23252f', '#2b2e3a', '#3b3f4e', '#ffb02e', '#a9aebf'],
	),
	noseband: T_(
		'Nose bandage',
		'mouth',
		piece(
			'noseband',
			(b, m) => {
				const y = lerp(m.eye[1], m.mouth[1], m.form ? 0.3 : 0.4);
				const a = m.form ? 0.52 : 0.34;
				const e = t => sqrt(max(0, 1 - max(0, abs(t) - 0.8) ** 2 / 0.04));
				b.grid(
					(u, v) => {
						const back = v > 0.5;
						const w = back ? 2 - v * 2 : v * 2;
						const t = u * 2 - 1;
						const Y = y + (w - 0.5) * 0.0165 * e(t) - 0.002 * t * t;
						return m.skin(
							t * a,
							Y,
							back ? 0.0004 : 0.0024 + 0.0012 * bump(t, 0, 0.34) + 0.0008 * sin(w * PI),
						);
					},
					44,
					14,
					{ ...S1, open: 1, col: (u, v) => R(abs(u - 0.5) < 0.17 ? 1 : 0) },
				);
			},
			{ look: CLOTH },
		),
		['#e2a877', '#fffaf0', '#b9825a', '#d69a68', '#ffc52e', '#d4d8e4'],
	),
};

const lobe = m => {
	const F = m.F;
	const p = (ctx.list || []).find(q => q.key === 'body' && /Face_00_SKIN/.test(q.name) && q.n < 300);
	const on =
		p &&
		p.idx.length &&
		(() => {
			let x = 0;
			for (let i = 0; i < p.n; i++) x = max(x, p.pos[i * 3]);
			return x > 0.1;
		})();
	if (on) return [0.1045, F.ey - 0.034, F.az - 0.01];
	const q = m.skin(1.62, F.ey - 0.034, 0.002);
	return q;
};
const ears2 = (key, fn, more) =>
	piece(
		key,
		(b, m, o, T) => {
			const p = lobe(m);
			const z = 1 + one(o, 'size') * 0.4;
			for (const s of [1, -1]) {
				if (one(o, 'single') && one(o, 'single') !== s) continue;
				b.in(mat([0, 0, 0], [0, 0, 0], [s, 1, 1]), () => fn(b, p, z, T, s > 0 ? 'l' : 'r', m));
			}
		},
		more,
	);
const post = (b, p) => b.blob(p, 0.0042, { nu: 12, nv: 8, soft: 1, col: R(5) });
const rings = {
	tassels: T_(
		'Tassel earrings',
		'ears',
		ears2('lobetassel', (b, p, k, T, s) => {
			post(b, p);
			const e = add(p, [0.002, -0.026 * k, 0]);
			T.hang(b, s, [p, e, add(e, [0, -0.06 * k, 0])], { n: 2, stiff: 0.7 }, b => {
				tube(b, [p, e], 0.0012, 5, { nu: 6, nv: 6 });
				b.blob(mix(p, e, 0.55), 0.0052 * k, { nu: 12, nv: 8, soft: 1, col: R(4) });
				threads(b, e, 0.0098 * k, 0.05 * k, 0, 5);
			});
		}),
		['#d8323c', '#8e1f2f', '#8e1f2f', '#b8283a', '#3ac0a0', '#e2b64a'],
	),
	crosses: T_(
		'Cross earrings',
		'ears',
		ears2('lobecross', (b, p, k, T, s) => {
			post(b, p);
			const e = add(p, [0.0015, -0.012 * k, 0]);
			T.hang(b, s, [p, add(p, [0.002, -0.048 * k, 0])], { n: 1, stiff: 0.7 }, b => {
				b.in(mat(add(p, [0.001, -0.0085 * k, 0]), [0, PI / 2, 0]), () =>
					ring(b, 0.0052 * k, 0.0011, 5, { nu: 20 }),
				);
				b.in(mat(add(e, [0, -0.018 * k, 0]), [0, 0.5, 0], k), () => {
					const w = 0.0032;
					b.plate(
						[
							[-w, -0.02],
							[w, -0.02],
							[w, 0.002],
							[0.0105, 0.002],
							[0.0105, 0.0085],
							[w, 0.0085],
							[w, 0.016],
							[-w, 0.016],
							[-w, 0.0085],
							[-0.0105, 0.0085],
							[-0.0105, 0.002],
							[-w, 0.002],
						],
						0.0042,
						{ bevel: 0.0012, col: R(5) },
					);
				});
			});
		}),
		['#23252f', '#d4d8e4', '#15161d', '#3b3f4e', '#e8343c', '#d4d8e4'],
	),
	chains: T_(
		'Chain earrings',
		'ears',
		ears2('lobechain', (b, p, k, T, s) => {
			post(b, p);
			const L = 0.064 * k;
			const n = 6;
			const e = add(p, [0.002, -L, 0]);
			T.hang(b, s, [p, mix(p, e, 0.5), e, add(e, [0, -0.014, 0])], { n: 3, stiff: 0.6 }, b => {
				for (let i = 0; i < n; i++)
					b.in(mat(add(p, [0.0012, -0.007 - i * (L / n), 0]), [0, i % 2 ? 0.5 : 0.5 + PI / 2, 0]), () =>
						ring(b, 0.0044, 0.00115, 5, { k: 1.55, nu: 18 }),
					);
				b.blob(add(e, [0, -0.01, 0]), [0.0058 * k, 0.0088 * k, 0.0058 * k], {
					nu: 14,
					nv: 10,
					soft: 1,
					e: 0.85,
					col: R(4),
				});
			});
		}),
		['#23252f', '#d4d8e4', '#15161d', '#3b3f4e', '#7a5ae0', '#d4d8e4'],
	),
	cuffs: T_(
		'Ear cuffs',
		'ears',
		ears2('lobering', (b, p, k, T, s, m) => {
			[
				[0.001, 0.043, -0.0165, 0.0056],
				[0.0015, 0.031, -0.0195, 0.006],
			].forEach(([x, y, z, r], i) =>
				b.in(mat(add(p, [x, y, z]), [0.15, 0.55, -0.1]), () =>
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const q = TAU * v;
							return [
								(r * k + 0.0011 * cos(q)) * cos(a),
								(0.0036 - i * 0.0008) * sin(q),
								(r * k + 0.0011 * cos(q)) * sin(a),
							];
						},
						26,
						8,
						{ ...S1, col: R(5) },
					),
				),
			);
			post(b, p);
			const a = add(p, [0.0055, 0.03, -0.016]);
			const P = [a, add(p, [0.0085, 0.01, -0.012]), add(p, [0.003, -0.002, 0.001])];
			tube(b, P, 0.0011, 5, { nu: 6, nv: 16 });
		}),
		['#23252f', '#d4d8e4', '#15161d', '#3b3f4e', '#e8343c', '#e2b64a'],
	),
};

const clip =
	(key, fn, look, more) =>
	(J, B, o = {}) => {
		const F = frame(B);
		const [k, ky] = fitOf(B);
		const s = o.side < 0 ? -1 : 1;
		const z = 1 + one(o, 'size') * 0.45;
		return build(
			key,
			(b, T) =>
				b.in(mat([0, F.c[1] * (1 - ky), (F.c[2] - 0.006) * (1 - k)], [0, 0, 0], [k * s, ky, k]), () =>
					fn(
						b,
						(th, y, e = 0) => {
							const el = asin(clamp(y / 0.131, -1, 1));
							const n = [sin(th) * cos(el), sin(el), cos(th) * cos(el)];
							const r = 1 / hypot(n[0] / DOME.x, n[1] / DOME.y, n[2] / DOME.z) + e;
							return [n[0] * r, F.c[1] + n[1] * r, F.c[2] - 0.006 + n[2] * r];
						},
						z,
						T,
						F,
						o,
					),
				),
			{ cast: 0, look, seat: 'hat', pin: /ribbons|back|stars|moon|bell|feather/.test(key), ...more },
		);
	};
// Where hair is tied: middle, size and direction of every hair tie on this head
const ties = () => {
	const out = [];
	for (const p of ctx.list || []) {
		if (p.kind !== 'hair' || p.key !== 'mane') continue;
		const G = { l: [], r: [], c: [] };
		for (let i = 0; i < p.n; i++)
			if (floor(p.uv[i * 2] + 0.001) === 7) {
				const x = p.pos[i * 3];
				G[x > 0.025 ? 'l' : x < -0.025 ? 'r' : 'c'].push([x, p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
			}
		for (const L of Object.values(G)) {
			if (L.length < 24) continue;
			const c = [0, 1, 2].map(i => L.reduce((s, q) => s + q[i], 0) / L.length);
			const M = [0, 0, 0, 0, 0, 0];
			for (const q of L) {
				const d = q.map((v, i) => v - c[i]);
				M[0] += d[0] * d[0];
				M[1] += d[0] * d[1];
				M[2] += d[0] * d[2];
				M[3] += d[1] * d[1];
				M[4] += d[1] * d[2];
				M[5] += d[2] * d[2];
			}
			const tr = M[0] + M[3] + M[5];
			let v = [c[0] * 4, 0.3, c[2] < 0 ? -1 : 1];
			for (let i = 0; i < 60; i++) {
				const w = [
					tr * v[0] - M[0] * v[0] - M[1] * v[1] - M[2] * v[2],
					tr * v[1] - M[1] * v[0] - M[3] * v[1] - M[4] * v[2],
					tr * v[2] - M[2] * v[0] - M[4] * v[1] - M[5] * v[2],
				];
				const l = hypot(...w) || 1;
				v = w.map(q => q / l);
			}
			const r = sqrt(
				L.reduce((s, q) => {
					const d = q.map((a, i) => a - c[i]);
					const t = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
					return s + d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - t * t;
				}, 0) / L.length,
			);
			if (r > 0.008 && r < 0.06) out.push({ c, v, r });
		}
	}
	return out;
};
const pins = {
	ribbons: T_(
		'Side ribbons',
		'clip',
		clip(
			'clipribbons',
			(b, at, z, T, F) => {
				for (const s of [1, -1])
					b.in(mat([0, 0, 0], [0, 0, 0], [s, 1, 1]), () => {
						const p = at(1.18, 0.052, 0.008);
						b.in(onDome(F, 1.18, 0.41, 0.008, 0.3, 0.66 * z), () => loops(b, { fold: 3 }));
						for (const [i, d] of [
							[0, 0.01],
							[1, -0.012],
						])
							tailOf(
								b,
								T,
								(s > 0 ? 'l' : 'r') + i,
								[
									p,
									add(p, [0.01, -0.03 * z, d * 0.8]),
									add(p, [0.013, -0.062 * z, d * 1.6]),
									add(p, [0.011, -0.096 * z, d * 2]),
								],
								0.0085 * z,
								{ across: [-0.38, 0, 0.92], stiff: 0.6 },
							);
					});
			},
			CLOTH,
		),
		['#e8343c', '#c4202e', '#8e1f2f', '#a81a28', '#ffc52e', '#e6c25a'],
	),
	backribbon: T_(
		'Long back ribbon',
		'clip',
		clip(
			'clipback',
			(b, at, z, T, F) => {
				const p = at(PI, 0.058, 0.001);
				b.in(mat(p, [0.16, PI, 0], 1.55 * z), () => loops(b, { fold: 3 }));
				for (const s of [1, -1])
					tailOf(
						b,
						T,
						s > 0 ? 'l' : 'r',
						[
							[s * 0.008, p[1], p[2]],
							[s * 0.03, p[1] - 0.07 * z, p[2] - 0.008],
							[s * 0.044, p[1] - 0.16 * z, p[2] - 0.006],
							[s * 0.052, p[1] - 0.26 * z, p[2] + 0.004],
						],
						0.022 * z,
						{ n: 5, across: [0.96, 0, -0.1 * s], stiff: 0.5 },
					);
			},
			CLOTH,
		),
		['#3a4a9a', '#2c3878', '#1f2858', '#26316a', '#ffc52e', '#e6c25a'],
	),
	hairsticks: T_(
		'Hair sticks',
		'clip',
		clip('clipsticks', (b, at, z, T, F) => sticks(b, F, z), undefined),
		['#7a2f2a', '#d9a441', '#4a1a18', '#5a2420', '#ff7a5a', '#e2b64a'],
	),
	tasselsticks: T_(
		'Tasselled hair sticks',
		'clip',
		clip('cliptassel', (b, at, z, T, F) =>
			sticks(b, F, z).forEach((p, i) => {
				const e = add(p, [i ? -0.004 : 0.004, -0.034, -0.004]);
				T.hang(b, 's' + i, [p, e, add(e, [0, -0.056, 0])], { n: 2, stiff: 0.6 }, b => {
					tube(b, [p, e], 0.0012, 1, { nu: 6, nv: 6 });
					b.blob(mix(p, e, 0.6), 0.0056, { nu: 12, nv: 8, soft: 1, col: R(4) });
					threads(b, e, 0.0098, 0.046, 1, 5);
				});
			}),
		),
		['#2b2832', '#d8323c', '#15141b', '#23202a', '#3ac0a0', '#e2b64a'],
	),
	starpins: T_(
		'Star pins',
		'clip',
		clip(
			'clipstars',
			(b, at, z, T, F) =>
				[
					[0.74, 0.05, 0.0185, 0.2],
					[0.98, 0.03, 0.0125, -0.3],
					[0.56, 0.074, 0.01, 0.5],
				].forEach(([th, y, r, t], i) =>
					b.in(onDome(F, th, asin(y / 0.131), 0.003, t), () =>
						b.plate(star(r * z, 0.52), 0.0066, { bevel: 0.0022, col: R(i ? 1 : 0) }),
					),
				),
			undefined,
		),
		['#ffd23a', '#fff2b0', '#b98a10', '#e0a820', '#ffc52e', '#e6c25a'],
	),
	moonpin: T_(
		'Moon and star pin',
		'clip',
		clip(
			'clipmoon',
			(b, at, z, T, F) => {
				b.in(onDome(F, 0.84, 0.36, 0.003, 0.35), () => {
					b.plate(crescent(0.0225 * z), 0.0066, { bevel: 0.0018, col: R(0) });
					b.in(mat([0.011 * z, 0.001, 0.001]), () =>
						b.plate(star(0.0085 * z, 0.5), 0.006, { bevel: 0.0018, col: R(1) }),
					);
				});
			},
			undefined,
		),
		['#f3dc8a', '#ffffff', '#a8903a', '#d8bc5a', '#ffc52e', '#e6c25a'],
	),
	bell: T_(
		'Bell',
		'clip',
		clip(
			'clipbell',
			(b, at, z, T, F) => {
				const p = at(1.02, 0.058, 0.01);
				const r = 0.0165 * z;
				const c = add(p, [0.003, -0.024 * z, 0.003]);
				b.in(onDome(F, 1.02, 0.46, 0.01, 0.12, 0.62 * z), () => loops(b, { fold: 3 }));
				T.hang(b, 'bell', [p, add(c, [0, -r, 0])], { n: 1, stiff: 0.9 }, b => {
					b.blob(c, r, { nu: 26, nv: 18, soft: 1, col: R(5) });
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const q = TAU * v;
							return [
								c[0] + sin(a) * (r * 1.01 + 0.0014 * cos(q)),
								c[1] - r * 0.05 + 0.0018 * sin(q),
								c[2] + cos(a) * (r * 1.01 + 0.0014 * cos(q)),
							];
						},
						34,
						7,
						{ ...S1, col: R(5) },
					);
					const n = [sin(1.02), 0, cos(1.02)];
					const f = (x, y) => {
						const q = sqrt(max(0, r * r - x * x - y * y)) + 0.0004;
						return [c[0] + n[2] * x + n[0] * q, c[1] + y, c[2] - n[0] * x + n[2] * q];
					};
					tube(b, [f(0, -r * 0.28), f(0, -r * 0.55), f(0, -r * 0.8)], [0.003, 0.0016, 0.0012], 2, {
						rb: 0.0008,
						hint: n,
						nu: 10,
						nv: 8,
					});
				});
			},
			undefined,
		),
		['#e8343c', '#c4202e', '#2a1c14', '#a81a28', '#ffc52e', '#f0c04a'],
	),
	scrunchie: T_(
		'Big scrunchie',
		'clip',
		(J, B, o = {}) => {
			const F = frame(B);
			const [k] = fitOf(B);
			const z = 1 + one(o, 'size') * 0.35;
			const t = ties();
			const L = t.length
				? t
				: [
						{
							c: [(o.side < 0 ? -1 : 1) * 0.07 * k, F.c[1] + 0.098 * k, F.c[2] - 0.06 * k],
							v: [(o.side < 0 ? -1 : 1) * 0.52, 0.62, -0.58],
							r: 0.016,
							own: 1,
						},
					];
			return build(
				'clipscrunch',
				b => {
					for (const { c, v, r } of L) {
						const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), V(v).normalize());
						const M = new THREE.Matrix4().compose(V(c), q, V([1, 1, 1]));
						b.in(M, () =>
							b.grid(
								(u, w) => {
									const a = TAU * u;
									const s = TAU * w;
									const g = 0.5 + 0.5 * sin(a * 11);
									const t = (0.0135 + 0.005 * g) * z;
									const R0 = r + t * 0.62;
									return [
										cos(a) * (R0 + t * cos(s)),
										sin(a) * (R0 + t * cos(s)),
										t * 1.1 * sin(s) + 0.0025 * cos(a * 11 + 1),
									];
								},
								110,
								12,
								{ ...S1, col: R(0) },
							),
						);
					}
				},
				{ cast: 0, look: CLOTH, seat: L[0].own ? 'hat' : 'own' },
			);
		},
		['#ff8fb0', '#ffc2d4', '#c4506f', '#e0708f', '#ffc52e', '#e6c25a'],
	),
	veil: T_(
		'Veil',
		'clip',
		(J, B, o = {}) => {
			const F = frame(B);
			const [k, ky] = fitOf(B);
			const M = mat([0, F.c[1] * (1 - ky), (F.c[2] - 0.006) * (1 - k)], [0, 0, 0], [k, ky, k]);
			const key = 'clipveil';
			const ids = [H('C_Head')];
			const bones = [];
			const n = 4;
			const K = [-1, -0.34, 0.34, 1];
			const hem = -0.155 - 0.16 * (1 + one(o, 'size') * 0.6);
			const V0 = 0.42;
			const at = (f, v, out = 0) => {
				const a = PI / 2 - f * 1.2;
				const s = sin(a);
				const t = min(1, v / V0) * lerp(0.35, 1.45, s);
				const g = max(0, (v - V0) / (1 - V0));
				const fold = 0.009 * sin(f * 15) * smooth(0.15, 0.8, v);
				const y = sin(a) * (0.1345 + out) * cos(t);
				const z = -0.004 - (s * 0.14 + 0.012 + out) * sin(t) - 0.03 * g - fold;
				return [
					cos(a) * (0.1265 + out) * (1 + 0.1 * g) + fold * 0.4 * f,
					F.c[1] + lerp(y, hem + 0.012 * cos(f * 9), g),
					F.c[2] - 0.006 + z,
				];
			};
			K.forEach((f, c) => {
				for (let i = 0; i <= n; i++) {
					bones.push({
						id: `${key}:${c}${i}`,
						at: V(at(f, V0 + ((1 - V0) * i) / n))
							.applyMatrix4(M)
							.toArray(),
						parent: i ? `${key}:${c}${i - 1}` : ids[0],
					});
					if (i < n) ids.push(`${key}:${c}${i}`);
				}
			});
			// each point swings with the two nearest strings of joints
			const cloth = solid(
				key,
				'cloth',
				ids,
				b =>
					b.in(M, () =>
						b.shell((u, v) => at(u * 2 - 1, v), 64, 30, 0.0016, {
							...S1,
							w: (x, y, z) => {
								const q = V([x, y, z]).applyMatrix4(M.clone().invert());
								const fall = F.c[1] + 0.02 - q.y;
								const f = clamp(q.x / 0.135 / (1 + 0.1 * clamp(fall / 0.3)), -1, 1);
								const g = clamp((asin(clamp(f, -1, 1)) / 1.2 + 1) * 1.5, 0, 2.999);
								const c = floor(g);
								const e = g - c;
								const t = clamp(fall / (0.02 - hem));
								const W = [];
								if (fall <= 0) return [0, 1];
								const put = (i, s) => {
									const w = chainAt(t, n, 0, 1 + (c + i) * n);
									for (let p = 0; p < w.length; p += 2) W.push(w[p], w[p + 1] * s);
								};
								put(0, 1 - e);
								put(1, e);
								return W;
							},
							col: (u, v) => R(v > 0.965 || u < 0.012 || u > 0.988 ? 1 : 0),
						}),
					),
				{
					space: 'head',
					cast: 0,
					seat: 'hat',
					addBones: bones,
					springs: [
						{
							bones: K.map((_, c) => `${key}:${c}0`),
							stiff: 1,
							drag: 0.3,
							grav: 0,
							what: 'cape',
							damp: 0.95,
							bend: 0.2,
							ride: { carry: 0.55, follow: 0.8, firm: 3 },
						},
					],
				},
			);
			cloth.look = SHEER;
			const comb = build(
				key,
				b =>
					b.in(M, () => {
						tube(
							b,
							Array.from({ length: 17 }, (_, i) => at(i / 8 - 1, 0, 0.002)),
							0.0046,
							1,
							{ nv: 60, hint: [0, 0, 1] },
						);
						for (let i = 0; i < 9; i++) {
							const f = (i - 4) / 4.4;
							const a = PI / 2 - f * 1.2;
							const p = at(f, 0, 0.006);
							b.in(
								new THREE.Matrix4()
									.makeTranslation(...p)
									.multiply(new THREE.Matrix4().makeRotationZ(a - PI / 2))
									.multiply(new THREE.Matrix4().makeRotationX(-0.62))
									.multiply(new THREE.Matrix4().makeRotationZ(i)),
								() => bloom(b, i % 2 ? 0.0125 : 0.017, 5, i % 2 ? 3 : 1, 4),
							);
						}
					}),
				{ cast: 0, look: CLOTH, seat: 'hat' },
			);
			return [comb, cloth];
		},
		['#ffffff', '#ffffff', '#c9c6d4', '#ffdbe4', '#ffe27a', '#e6c25a'],
	),
	plume: T_(
		'Feather',
		'clip',
		clip(
			'clipfeather',
			(b, at, z) => {
				const p = at(1.36, 0.04, 0.004);
				const n = [sin(1.36), 0.12, cos(1.36)];
				b.blob(p, [0.0085, 0.011, 0.0085], { nu: 14, nv: 9, soft: 1, col: R(5) });
				[
					[0.2, 0.15, 0.02, 0, 0.0],
					[-0.12, 0.112, 0.017, 1, 0.004],
					[0.52, 0.086, 0.0135, 3, -0.003],
				].forEach(([a, L, w, r, d]) => {
					const dir = [0.18, cos(a), -sin(a) - 0.28];
					feather(b, add(p, n, d), dir, L * z, w * z, n, {
						r: (u, v) => (v > 0.8 && r === 0 ? 2 : r),
						sag: 0.04,
						bow: 0.1,
						cup: -0.18,
						nu: 8,
						nv: 20,
					});
				});
			},
			CLOTH,
		),
		['#2f9a8a', '#f0b83a', '#1c4a5a', '#d8503a', '#ffc52e', '#e2b64a'],
	),
};
// Two crossed sticks through the back of the hair; returns their ball ends
function sticks(b, F, z) {
	const out = [];
	for (const s of [1, -1]) {
		const c = [0, F.c[1] + 0.058, F.c[2] - 0.118];
		const d = [s * 0.72, 0.66, -0.1];
		const A = add(c, d, -0.07 * z);
		const E = add(c, d, 0.125 * z);
		tube(b, [A, c, E], [0.0022, 0.0042, 0.0048], 0, { nu: 10, nv: 12 });
		b.blob(E, 0.0092, { nu: 16, nv: 10, soft: 1, col: R(5) });
		b.blob(add(E, d, -0.016), [0.0066, 0.0066, 0.0066], { nu: 14, nv: 9, soft: 1, col: R(s > 0 ? 4 : 1) });
		out.push(add(E, d, 0.002));
	}
	return out;
}

export const HEADWEAR2 = { ...hats, ...eyes, ...face, ...rings, ...pins };
layOnHair(HEADWEAR2);

const nestle = (p, list) => {
	const NB = 40;
	const F = frame(p.src);
	const cy = F.c[1];
	const X = p.pos;
	const bin = (x, y) => clamp(Math.round((Math.atan2(y - cy, x) / PI) * NB), 0, NB);
	const far = (x, y) => Math.hypot(x, y - cy);
	let z0 = 9;
	let z1 = -9;
	for (let i = 0; i < p.n; i++)
		if (X[i * 3 + 1] > cy + 0.06) {
			z0 = min(z0, X[i * 3 + 2]);
			z1 = max(z1, X[i * 3 + 2]);
		}
	if (z1 < z0) return;
	const own = new Float32Array(NB + 1).fill(9);
	const top = new Float32Array(NB + 1);
	const hair = new Float32Array(NB + 1);
	const zf = new Float32Array(NB + 1).fill(-9);
	const zb = new Float32Array(NB + 1).fill(9);
	const mid = (z0 + z1) / 2;
	const even = (L, w) => {
		const o = L.slice();
		for (let i = 0; i <= NB; i++) {
			let s = 0;
			let t = 0;
			for (let e = -w; e <= w; e++) {
				const j = clamp(i + e, 0, NB);
				const k = w + 1 - abs(e);
				s += L[j] * k;
				t += k;
			}
			o[i] = s / t;
		}
		return o;
	};
	for (let i = 0; i < p.n; i++) {
		if (X[i * 3 + 1] < cy - 0.005) continue;
		const b = bin(X[i * 3], X[i * 3 + 1]);
		const r = far(X[i * 3], X[i * 3 + 1]);
		own[b] = min(own[b], r);
		top[b] = max(top[b], r);
	}
	for (const q of list) {
		const ear = /^(ears|horns)$/.test(q.part?.key || q.key) && q.space === 'head';
		const hr = q.kind === 'hair' || (q.key === 'body' && /_SKIN/.test(q.name));
		if ((!ear && !hr) || !q.idx.length) continue;
		const Y = q.pos;
		for (let i = 0; i < q.n; i++) {
			const y = Y[i * 3 + 1];
			const x = Y[i * 3];
			const z = Y[i * 3 + 2];
			if (y < cy - 0.004 || y > cy + 0.3) continue;
			const b = bin(x, y);
			const r = far(x, y);
			if (hr) {
				if (abs(z - mid) < 0.018 && r < 0.175) hair[b] = max(hair[b], r);
			} else if (r > own[b] - 0.015 && r < top[b] + 0.01) {
				zf[b] = max(zf[b], z);
				zb[b] = min(zb[b], z);
			}
		}
	}
	for (let i = 1; i <= NB; i++) {
		if (own[i] > 8) own[i] = own[i - 1];
	}
	for (let i = NB - 1; i >= 0; i--) {
		if (own[i] > 8) own[i] = own[i + 1];
	}
	let run = 0;
	for (let i = 0; i <= NB; i++) hair[i] ? (run = hair[i]) : (hair[i] = run);
	const move = even(
		Float32Array.from(own, (r, i) => (hair[i] && own[i] < 8 ? clamp(hair[i] + 0.0015 - r, -0.03, 0.004) : 0)),
		3,
	);
	let fw = 0;
	let bk = 0;
	for (let i = 0; i <= NB; i++)
		if (zf[i] > -8) {
			if (zb[i] > z1 || zf[i] < z0) continue;
			fw = max(fw, zf[i] - z0 + 0.004);
			bk = max(bk, z1 - zb[i] + 0.004);
		}
	const slide = !fw ? 0 : fw <= bk + 0.012 ? min(fw, 0.05) : -min(bk, 0.04);
	for (const q of list)
		if (q.part?.key === 'hat' && q.space === 'head' && q.frill) {
			const Y = q.pos;
			for (let i = 0; i < q.n; i++) {
				const x = Y[i * 3];
				const y = Y[i * 3 + 1];
				const a = Math.atan2(y - cy, x);
				const f = clamp(((a < -PI / 2 ? PI : max(0, a)) / PI) * NB, 0, NB - 0.001);
				const j = Math.floor(f);
				const m = lerp(move[j], move[j + 1], f - j);
				const low = smooth(cy - 0.02, cy + 0.05, y);
				const dx = y < cy ? (x > 0 ? 1 : -1) : Math.cos(a);
				const dy = y < cy ? 0 : Math.sin(a);
				Y[i * 3] += dx * m;
				Y[i * 3 + 1] += dy * m;
				Y[i * 3 + 2] += slide * lerp(0.55, 1, low);
			}
		}
};
{
	const q = HEADWEAR2.maid;
	const mk = q.make;
	q.make = (J, B, o = {}) => {
		const r = mk(J, B, o);
		if (o.frill === 'full') {
			const L = [].concat(r).filter(p => p?.pos);
			L.forEach((p, i) => {
				p.frill = 1;
				if (i) return;
				const f = p.settle;
				p.settle = (a, list, j) => {
					f?.(a, list, j);
					nestle(a, list);
				};
			});
		}
		return r;
	};
}
