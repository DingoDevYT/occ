// Animal and fantasy parts: ears, horns, tails, wings
import * as THREE from 'three';
import { Builder, FORM, prof, TAU, PI, rng } from '../js/geo.js';
import { R } from './gear.js';
import { REGIONS } from './shade.js';
import { H, V3, clamp, lerp, smooth, bump, ctx } from './avatar.js';
const { sin, cos, abs, min, max, hypot, sqrt, round } = Math;
const v3 = a => new V3(a[0], a[1], a[2]);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const M4 = THREE.Matrix4;
const arr = v => [v.x, v.y, v.z];

// How the parts are coloured
export const COAT = {
	fur: () => REGIONS({ root: [0.82, 0.845, 0.89], to: 0.22, gl: [0, 0.6, 0, 0], me: [1, 0], em: [0, 0] }),
	horn: () =>
		REGIONS({ root: [0.85, 0.87, 0.91], to: 0.18, gl: [0.55, 0.6, 0.55, 0.55], me: [1, 0], em: [0, 0] }),
	skin: () => REGIONS({ gl: [0, 0.6, 0, 0], me: [1, 0], em: [0, 0] }),
	glow: () => REGIONS({ gl: [0.3, 0.3, 0.3, 0.3], em: [0.35, 0.35] }),
};
// Region and root-to-tip position in one colour value
const C = (r, t = 1) => [r / 8 + 0.001, clamp(t), 0];
// Builds a piece. Joints are chains [{ id, at, parent }]; weights are worked out by the caller
function piece(key, ids, fn, more = {}) {
	const f = FORM.on;
	FORM.on = false;
	const b = new Builder();
	b.k = 'x';
	fn(b);
	FORM.on = f;
	const s = b.b.x;
	const m = new Map();
	const O = { pos: [], nor: [], uv: [], si: [], sw: [], idx: [] };
	let half;
	for (let i = 0; i < s.idx.length; i += 3) {
		if (half === undefined && b.cut !== undefined && i >= b.cut) half = O.uv.length / 2;
		const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]];
		const r = Math.round(s.col[min(...t) * 3] * 8);
		for (const v of t) {
			const k = v * 8 + r;
			let q = m.get(k);
			if (q === undefined) {
				q = O.uv.length / 2;
				m.set(k, q);
				O.uv.push(r, s.col[v * 3 + 1]);
				for (let c = 0; c < 3; c++) {
					O.pos.push(s.pos[v * 3 + c]);
					O.nor.push(s.nor[v * 3 + c]);
				}
				for (let c = 0; c < 4; c++) {
					O.si.push(s.si[v * 4 + c]);
					O.sw.push(s.sw[v * 4 + c]);
				}
			}
			O.idx.push(q);
		}
	}
	return {
		name: key + '_CLOTH',
		key,
		kind: 'creature',
		n: O.uv.length / 2,
		pos: Float32Array.from(O.pos),
		nor: Float32Array.from(O.nor),
		uv: Float32Array.from(O.uv),
		idx: O.idx,
		si: Uint16Array.from(O.si),
		sw: Float32Array.from(O.sw),
		ids,
		morphs: [],
		map: null,
		alpha: 'OPAQUE',
		gear: 1,
		layer: 99,
		half,
		...more,
	};
}

function over(...q) {
	const v = over0(...q);
	ctx.reads?.push([() => over0(...q), v]);
	return v;
}
function over0(at, dir, keys = /./, r = 0.045, far = 0.14) {
	const n = nrm(dir);
	let best = 0;
	for (const p of ctx.list || []) {
		if (p.kind !== 'cloth' || p.space === 'head' || !keys.test(p.key)) continue;
		const P = p.pos;
		for (let i = 0; i < p.n; i++) {
			const x = P[i * 3] - at[0];
			const y = P[i * 3 + 1] - at[1];
			const z = P[i * 3 + 2] - at[2];
			const d = x * n[0] + y * n[1] + z * n[2];
			if (d > best && d < far && x * x + y * y + z * z - d * d < r * r) best = d;
		}
	}
	return best;
}
// Left and right copies: fn(s) draws in left-hand coordinates
const pair = (b, fn) => {
	fn(1);
	if (b.cut === undefined) b.cut = b.b.x?.idx.length;
	b.in(new M4().makeScale(-1, 1, 1), () => fn(-1));
};
const SIZES = /^(size|len|fat|fluff)$/;
const one = (o, k) => {
	const v = o[k] || 0;
	return v < -1 && SIZES.test(k) ? -1 - 0.85 * (1 - Math.exp(v + 1)) : v;
};
const curve = p => new THREE.CatmullRomCurve3(p.map(v3), false, 'centripetal');
// A petal or ear: a sheet along a path, cupped across, thick in the middle, thin at the rim
let EDGE = null; // while an ear is drawn: { torn, at } so its first sheet can be torn and pierced
const tear = (v, d) =>
	1 - d * (0.78 * max(0, 1 - abs(v - 0.6) / 0.055) + (d > 0.5 ? 0.42 * max(0, 1 - abs(v - 0.4) / 0.035) : 0));
function blade(b, pts, hint, o) {
	const c = curve(pts);
	const hv = hint && v3(hint);
	const sv = o.side && v3(o.side);
	const wi = Array.isArray(o.w) ? o.w[0] : o.w;
	const wo0 = Array.isArray(o.w) ? o.w[1] : o.w;
	const E = EDGE && !EDGE.at ? EDGE : null;
	const wo = E?.torn ? v => wo0(v) * tear(v, E.torn) : wo0;
	const F = [];
	for (let i = 0; i <= 200; i++) {
		const t = i / 200;
		const p = c.getPointAt(t);
		const T = c.getTangentAt(t).normalize();
		if (sv) {
			const S = sv.clone().addScaledVector(T, -sv.dot(T)).normalize();
			F.push([p, S, new V3().crossVectors(S, T)]);
		} else {
			const N = hv.clone().addScaledVector(T, -hv.dot(T)).normalize();
			F.push([p, new V3().crossVectors(T, N), N]);
		}
	}
	const at = (a, v) => {
		const [p, S, N] = F[Math.round(clamp(v) * 200)];
		const q = a * 2 - 1;
		const w = q < 0 ? wi(v) : wo(v);
		const x = q * w;
		const z = (typeof o.cup === 'function' ? o.cup(v) : (o.cup ?? 0.3)) * q * q * w;
		return [p.x + S.x * x + N.x * z, p.y + S.y * x + N.y * z, p.z + S.z * x + N.z * z];
	};
	const vm = o.tip ? v => 1 - (1 - v) ** o.tip : v => v;
	b.shell(
		(a, v) => at(a, vm(v)),
		o.nu || 12,
		E?.torn ? 72 : o.nv || 22,
		(a, v) => (o.th || 0.01) * (1 - 0.82 * (a * 2 - 1) ** 2) * (1 - 0.97 * vm(v) ** 2.2) + 0.0009,
		{
			raw: 1,
			w: o.weigh,
			col: (a, v, x, y, z, back) =>
				C(typeof o.r === 'function' ? o.r(a, vm(v), back) : o.r || 0, (o.t0 || 0) + vm(v) * (o.t1 ?? 1)),
		},
	);
	if (E) E.at = (a, v) => at(a, vm(v));
	return at;
}
// A pointed lock of fur or a feathery clump. Flat-ish, fat in the first third, clean point
function lock(b, pts, r, o = {}) {
	const W = prof([
		[0, 0.5],
		[0.18, 0.88],
		[0.4, 1],
		[0.68, 0.66],
		[0.88, 0.26],
		[1, 0.004],
	]);
	b.tube(pts, t => max(0.0004, W(t) * r), {
		rb: t => max(0.0004, W(t) * r * (o.flat ?? 0.5)),
		hint: o.hint,
		nu: o.nu || 10,
		nv: o.nv || 14,
		w: o.w,
		col: (u, v) => C(typeof o.r === 'function' ? o.r(v) : o.r || 0, (o.t0 ?? 0.5) + v * 0.5),
	});
}

// on the head
const HC = J => {
	const h = J[H('C_Head')];
	return [h[0], h[1] + 0.1, h[2]];
};
const pol = (az, el) => {
	const a = (az * PI) / 180;
	const e = (el * PI) / 180;
	return [sin(a) * cos(e), sin(e), cos(a) * cos(e)];
};
const nrm = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Weight along a chain: v 0..1 from root, n joints; first index of each side given
const chainAt = (v, n, base, first) => {
	const x = clamp(v) * n - 0.5;
	if (x <= -0.5) return [first, 0.5, base, 0.5];
	if (x < 0) {
		const k = 0.5 + x;
		return [first, 0.5 + k, base, 0.5 - k];
	}
	const i = min(n - 1, Math.floor(x));
	const f = i >= n - 1 ? 0 : smooth(0, 1, x - i);
	return f ? [first + i, 1 - f, first + i + 1, f] : [first + i, 1];
};

function earSet(J, o, spec) {
	const c = HC(J);
	const k = 1 + one(o, 'size') * 0.42;
	const pts = spec.path(k).map(p => add(c, p));
	const cv = curve(pts);
	const n = spec.joints || 1;
	const key = spec.key || 'ears';
	const s0 = spec.s0 ?? 0.22;
	const spots =
		o.spots &&
		(() => {
			const f = (key === 'ears' && earPose(o, c, pts)) || (q => q);
			return [f(pts[0]), f(pts[pts.length - 1])];
		})();
	if (spots) return { spots };
	const bones = [];
	const ids = [H('C_Head')];
	const root = [];
	const Q = Array.from({ length: 61 }, (_, i) => cv.getPointAt(i / 60));
	const own = key === 'ears';
	for (const [s, S] of [
		[1, 'L'],
		[-1, 'R'],
	])
		for (let i = 0; i <= n; i++) {
			const p = cv.getPointAt(clamp(s0 + ((1 - s0) * i) / n));
			const id = `${key}:${S}${i}`;
			bones.push({ id, at: [p.x * s, p.y, p.z], parent: i ? `${key}:${S}${i - 1}` : H('C_Head') });
			if (!i) root.push(id);
			if (i < n) ids.push(id);
		}
	const near = (x, y, z) => {
		let best = 9;
		let t = 0;
		for (let i = 0; i <= 60; i++) {
			const q = Q[i];
			const d = (q.x - abs(x)) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2;
			if (d < best) {
				best = d;
				t = i / 60;
			}
		}
		return t;
	};
	const p = piece(
		key,
		ids,
		b =>
			pair(b, s =>
				b.skin(
					(x, y, z) => {
						const t = near(x, y, z);
						if (t <= s0 * 0.5) return [0, 1];
						const v = (t - s0) / (1 - s0);
						const f = s > 0 ? 1 : 1 + n;
						if (v < 0) {
							const q = smooth(s0 * 0.5, s0, t) * 0.5;
							return [0, 1 - q, f, q];
						}
						return chainAt(v, n, 0, f);
					},
					() => {
						const torn = one(o, 'torn') * s;
						EDGE = own && !spec.plain ? { torn: max(0, torn), at: null } : null;
						spec.draw(b, pts, k, s);
						const E = EDGE;
						EDGE = null;
						if (E?.at) dress(b, E.at, o, s, k, spec);
					},
				),
			),
		{
			space: 'head',
			kind: spec.kind || 'creature',
			addBones: bones,
			springs: [{ bones: root, stiff: spec.stiff ?? 0.5, drag: 0.3, grav: 0, what: 'ear' }],
		},
	);
	if (!own) return p;
	const pose = earPose(o, c, pts);
	const q = place(p, pose);
	if (pose || spec.stand) q.stand = pose ? pose(pts[0]) : pts[0];
	return q;
}

function dress(b, at, o, s, k, spec) {
	const N = (a, v) =>
		nrm(crs(add(at(min(1, a + 0.06), v), at(a - 0.06, v), -1), add(at(a, v + 0.05), at(a, v - 0.05), -1)));
	const fl = one(o, 'fluff');
	if (fl > 0 && !spec.fluffy)
		for (const [a0, a1, v1, r] of [
			[0.28, 0.36, 0.46, 0.014],
			[0.52, 0.5, 0.56, 0.015],
			[0.74, 0.62, 0.42, 0.012],
		]) {
			const P = v => {
				const a = lerp(a0, a1, v);
				const w = 0.05 + v * (v1 * (0.6 + 0.4 * fl) - 0.05);
				return add(at(a, w), N(a, w), 0.004 + 0.014 * sin(v * PI * 0.8) * k);
			};
			lock(b, [P(0), P(0.35), P(0.7), P(1)], r * k * (0.55 + 0.45 * fl), {
				flat: 0.36,
				hint: N(0.5, 0.3),
				r: 2,
				t0: 0.6,
			});
		}
	const g = Math.round(one(o, 'ring'));
	const count = g === 3 ? 2 : g === 2 || g === s ? 1 : 0;
	for (let i = 0; i < count; i++) {
		const v = 0.34 - i * 0.12;
		const E = at(0.99, v);
		const I = at(0.8, v);
		const e = nrm(add(E, I, -1));
		const n = N(0.9, v);
		const R0 = 0.014 * (0.7 + 0.3 * k);
		const m = add(E, e, -R0 * 0.3);
		b.grid(
			(u, w) => {
				const a = u * TAU;
				const q = w * TAU;
				const r = R0 + 0.0024 * cos(q);
				const T = crs(e, n);
				return add(add(add(m, e, cos(a) * r), n, sin(a) * r), T, 0.0024 * sin(q));
			},
			30,
			8,
			{ raw: 1, col: C(4, 1) },
		);
	}
}
// Moves both sides of a piece as rigid parts: f works on the left one
function place(p, f) {
	if (!f) return p;
	const X = p.pos;
	const N = p.nor;
	for (let i = 0; i < p.n * 3; i += 3) {
		const s = (p.half !== undefined ? i / 3 >= p.half : X[i] < 0) ? -1 : 1;
		const q = [X[i] * s, X[i + 1], X[i + 2]];
		const a = f(q);
		const b = f([q[0] + N[i] * s * 0.01, q[1] + N[i + 1] * 0.01, q[2] + N[i + 2] * 0.01]);
		const n = nrm(add(b, a, -1));
		X[i] = a[0] * s;
		X[i + 1] = a[1];
		X[i + 2] = a[2];
		N[i] = n[0] * s;
		N[i + 1] = n[1];
		N[i + 2] = n[2];
	}
	for (const q of p.addBones || []) {
		const s = q.at[0] < 0 ? -1 : 1;
		const a = f([q.at[0] * s, q.at[1], q.at[2]]);
		q.at = [a[0] * s, a[1], a[2]];
	}
	return p;
}
const spin = (v, ax, a) => {
	const c = cos(a);
	const s = sin(a);
	const d = (ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]) * (1 - c);
	const x = crs(ax, v);
	return [0, 1, 2].map(i => v[i] * c + x[i] * s + ax[i] * d);
};
// pos slides the ear over the skull, tilt leans it out or in, turn swivels it round its own length
function earPose(o, c, pts) {
	const P = one(o, 'pos');
	const ti = one(o, 'tilt');
	const tu = one(o, 'turn');
	const fo = one(o, 'fore');
	const li = one(o, 'lift');
	const pi = one(o, 'pitch');
	if (!P && !ti && !tu && !fo && !li && !pi) return null;
	const r = add(pts[0], c, -1);
	const a0 = Math.atan2(r[0], r[1]);
	const d = P > 0 ? P * max(0.35, 1.72 - a0) : max(P, -1) * max(0, a0 - 0.4) + min(0, P + 1) * 0.3;
	const el = a => 1 / hypot(sin(a) / 0.121, cos(a) / 0.131);
	const Z = [0, 0, -1];
	const lean = ti * (ti < 0 ? 0.34 : 0.75);
	const r1 = spin(r, Z, d);
	const k = el(a0 + d) / el(a0);
	const X = [1, 0, 0];
	const F = fo * 0.75;
	const r2 = spin([r1[0] * k, r1[1] * k, r1[2]], X, F);
	const root = add(c, r2, 1 + li * 0.22);
	const last = pts[pts.length - 1];
	const pose0 = v => spin(spin(spin(v, Z, d), Z, lean), X, F * 0.8 + pi * 0.75);
	const axis = nrm(pose0(add(last, pts[0], -1)));
	return q => add(root, spin(pose0(add(q, pts[0], -1)), axis, tu * 1.05));
}
// Lean an ear outward and down for droop, inward for perk
const droopy = (pts, d) => {
	if (!d) return pts;
	const r = pts[0];
	const a = d < 0 ? d * 0.26 : d * 1.15;
	return pts.map((p, i) => {
		const t = i / (pts.length - 1);
		const q = a * smooth(0, 0.6, t);
		const x = p[0] - r[0];
		const y = p[1] - r[1];
		return [r[0] + x * cos(q) + y * sin(q), r[1] - x * sin(q) + y * cos(q), p[2] + 0.02 * d * t];
	});
};
const longer = (pts, l) =>
	pts.map((p, i) => add(pts[0], [p[0] - pts[0][0], p[1] - pts[0][1], p[2] - pts[0][2]], 1 + (l || 0) * 0.5));
const pointedEar = (o, d) => J =>
	earSet(J, o, {
		stiff: 0.7,
		fluffy: !!d.fluff,
		path: k =>
			droopy(
				longer(
					d.pts.map((p, i) => (i ? add(d.pts[0], add(p, d.pts[0], -1), k) : p)),
					one(o, 'len'),
				),
				one(o, 'droop'),
			),
		draw: (b, pts, k) => {
			const f = k * (1 + one(o, 'fat') * 0.4);
			const wi = prof(d.wi);
			const wo = prof(d.wo);
			const at = blade(b, pts, d.face, {
				w: [v => wi(v) * f, v => wo(v) * f],
				cup: v => lerp(d.deep ?? 1.5, d.cup, smooth(0, 0.62, v)),
				th: d.th || 0.016,
				nu: 20,
				nv: 26,
				r: (a, v, back) =>
					v > (d.tip || 0.72)
						? !back && a > 0.2 && a < 0.8 && v < 0.88
							? 1
							: 3
						: !back && a > 0.16 && a < 0.84
							? 1
							: 0,
			});
			const fl = one(o, 'fluff');
			for (const [a0, a1, v1, r0] of fl > -0.95 ? d.fluff || [] : []) {
				const r = r0 * (1 + fl * 0.5);
				const n = nrm(d.face);
				const P = v =>
					add(at(lerp(a0, a1, v), 0.06 + v * (v1 - 0.06)), n, 0.004 + 0.016 * sin(v * PI * 0.8) * k);
				lock(b, [P(0), P(0.35), P(0.7), P(1)], r * f, { flat: 0.34, hint: d.face, r: 2, t0: 0.6 });
			}
		},
	});
const EAR = {
	cat: {
		pts: [
			[0.047, 0.066, 0.004],
			[0.064, 0.108, 0.002],
			[0.08, 0.15, -0.002],
			[0.092, 0.186, -0.008],
		],
		face: [0.3, -0.02, 0.95],
		wi: [
			[0, 0.03],
			[0.3, 0.037],
			[0.66, 0.021],
			[0.87, 0.009],
			[1, 0.0008],
		],
		wo: [
			[0, 0.03],
			[0.3, 0.042],
			[0.66, 0.023],
			[0.87, 0.01],
			[1, 0.0008],
		],
		cup: 0.42,
		fluff: [
			[0.3, 0.34, 0.52, 0.012],
			[0.52, 0.5, 0.6, 0.012],
		],
	},
	wolf: {
		pts: [
			[0.05, 0.06, 0.0],
			[0.07, 0.112, -0.004],
			[0.087, 0.164, -0.01],
			[0.098, 0.212, -0.02],
		],
		face: [0.36, -0.02, 0.93],
		wi: [
			[0, 0.034],
			[0.3, 0.047],
			[0.62, 0.031],
			[0.86, 0.013],
			[1, 0.0008],
		],
		wo: [
			[0, 0.032],
			[0.3, 0.052],
			[0.62, 0.034],
			[0.86, 0.014],
			[1, 0.0008],
		],
		cup: 0.46,
		th: 0.02,
		fluff: [
			[0.22, 0.36, 0.62, 0.016],
			[0.46, 0.52, 0.72, 0.016],
			[0.72, 0.62, 0.5, 0.013],
		],
	},
	fox: {
		pts: [
			[0.054, 0.058, 0.0],
			[0.082, 0.116, -0.004],
			[0.107, 0.176, -0.012],
			[0.122, 0.232, -0.026],
		],
		face: [0.4, 0, 0.92],
		wi: [
			[0, 0.032],
			[0.28, 0.05],
			[0.6, 0.034],
			[0.86, 0.014],
			[1, 0.0008],
		],
		wo: [
			[0, 0.03],
			[0.28, 0.056],
			[0.6, 0.036],
			[0.86, 0.014],
			[1, 0.0008],
		],
		cup: 0.5,
		tip: 0.64,
		th: 0.018,
		fluff: [
			[0.24, 0.38, 0.56, 0.015],
			[0.54, 0.54, 0.64, 0.015],
		],
	},
};
// Round ears are dished discs, so the rim is a true ring
const roundEar = (o, d) => J =>
	earSet(J, o, {
		stiff: 0.8,
		s0: 0.3,
		path: k =>
			droopy(
				d.pts.map((p, i) => (i ? add(d.pts[0], add(p, d.pts[0], -1), k) : p)),
				one(o, 'droop'),
			),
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
			const th = d.th * k;
			const D = EDGE?.torn || 0;
			const nip = t =>
				1 -
				D * (0.5 * max(0, 1 - abs(t - 1.0) / 0.13) + (D > 0.5 ? 0.26 * max(0, 1 - abs(t - 1.75) / 0.09) : 0));
			if (EDGE)
				EDGE.at = (a, v) => {
					const X = a * 2 - 1;
					const y = v * 2 - 1;
					const wd = sqrt(max(0.02, 1 - y * y));
					const x = X * wd;
					const q = min(1, hypot(x, y));
					return add(add(add(c, S, x * w), up, y * h), N, d.cup * q * q * w * 0.55 + 0.001);
				};
			b.grid(
				(u, v) => {
					const [q0, z, R0] = row[Math.round(v * (row.length - 1))];
					const t = u * TAU;
					const q = q0 * (q0 > 0.5 ? nip(t) : 1);
					const x = sin(t) * q * w;
					const y = cos(t) * q * h;
					const zz = d.cup * q * q * w * 0.55 + z * th * 0.55 - (q < I ? 0.1 * w * (1 - q / I) : 0);
					return add(add(add(c, S, x), up, y), N, zz);
				},
				D ? 120 : 40,
				row.length - 1,
				{
					raw: 1,
					col: (u, v) => {
						const g = row[Math.min(row.length - 1, Math.round(v * (row.length - 1)))];
						return C(g[2] ? 1 : g[1] > 0.1 || g[0] === I ? d.rim : 0, 0.9);
					},
				},
			);
		},
	});
export const CREATURE = {
	ears: {
		cat: (J, o = {}) => pointedEar(o, EAR.cat)(J),
		wolf: (J, o = {}) => pointedEar(o, EAR.wolf)(J),
		fox: (J, o = {}) => pointedEar(o, EAR.fox)(J),
		raccoon: (J, o = {}) =>
			roundEar(o, {
				pts: [
					[0.056, 0.058, 0.002],
					[0.077, 0.094, 0.001],
					[0.096, 0.128, -0.001],
					[0.11, 0.154, -0.005],
				],
				face: [0.38, 0, 0.92],
				w: 0.05,
				cup: 0.5,
				th: 0.02,
				inn: 0.7,
				rim: 2,
			})(J),
		bear: (J, o = {}) =>
			roundEar(o, {
				pts: [
					[0.058, 0.056, 0.0],
					[0.078, 0.088, -0.001],
					[0.095, 0.116, -0.003],
					[0.107, 0.138, -0.006],
				],
				face: [0.36, 0, 0.93],
				w: 0.047,
				cup: 0.46,
				th: 0.026,
				inn: 0.62,
				rim: 0,
			})(J),
		bunny: (J, o = {}) =>
			earSet(J, o, {
				joints: 4,
				stiff: 0.3,
				s0: 0.12,
				path: k => {
					const l = 1 + one(o, 'len') * 0.5;
					const d = one(o, 'droop');
					const P = [
						[0.036, 0.075, -0.004],
						[0.05, 0.15, -0.012],
						[0.068, 0.23, -0.03],
						[0.092, 0.3, -0.058],
						[0.122, 0.35, -0.096],
					].map((p, i) => add([0.036, 0.075, -0.004], add(p, [0.036, 0.075, -0.004], -1), k * l));
					if (d > 0) {
						const q = [
							[0.036, 0.075, -0.004],
							[0.06, 0.16, -0.004],
							[0.112, 0.196, 0.004],
							[0.156, 0.15, 0.014],
							[0.17, 0.066, 0.02],
						].map(p => add([0.036, 0.075, -0.004], add(p, [0.036, 0.075, -0.004], -1), k * l));
						return P.map((p, i) => p.map((v, c) => lerp(v, q[i][c], min(1, d))));
					}
					return droopy(P, d * 0.5);
				},
				draw: (b, pts, k) => {
					const f = k * (1 + one(o, 'fat') * 0.4);
					const w = prof([
						[0, 0.022],
						[0.25, 0.034],
						[0.55, 0.039],
						[0.82, 0.029],
						[0.95, 0.013],
						[1, 0.0008],
					]);
					blade(b, pts, [0.34, 0.06, 0.94], {
						w: v => w(v) * f,
						cup: 0.52,
						th: 0.02,
						nu: 20,
						nv: 44,
						r: (a, v, back) => (!back && a > 0.2 && a < 0.8 && v < 0.9 ? 1 : 0),
					});
				},
			}),
		floppy: (J, o = {}) =>
			earSet(J, o, {
				joints: 3,
				stiff: 0.12,
				s0: 0.2,
				path: k =>
					droopy(
						longer(
							[
								[0.062, 0.066, 0.004],
								[0.106, 0.092, 0.006],
								[0.144, 0.066, 0.012],
								[0.156, 0.01, 0.018],
								[0.15, -0.048, 0.022],
							].map((p, i) => (i ? add([0.062, 0.066, 0.004], add(p, [0.062, 0.066, 0.004], -1), k) : p)),
							one(o, 'len'),
						),
						one(o, 'droop') * (one(o, 'droop') < 0 ? 2.4 : 0.3),
					),
				draw: (b, pts, k) => {
					const f = k * (1 + one(o, 'fat') * 0.4);
					const w = prof([
						[0, 0.024],
						[0.28, 0.028],
						[0.62, 0.049],
						[0.85, 0.042],
						[0.96, 0.019],
						[1, 0.0008],
					]);
					blade(b, pts, [0.8, 0.44, 0.42], { w: v => w(v) * f, cup: -0.3, th: 0.026, nu: 20, nv: 40, r: 0 });
				},
			}),
		elf: (J, o = {}) =>
			earSet(J, o, {
				stiff: 0.9,
				s0: 0.4,
				kind: 'skin',
				path: k =>
					droopy(
						longer(
							[
								[0.07, -0.058, 0.0],
								[0.104, -0.04, -0.014],
								[0.142, -0.014, -0.036],
								[0.182, 0.018, -0.064],
							].map((p, i) => (i ? add([0.07, -0.058, 0.0], add(p, [0.07, -0.058, 0.0], -1), k) : p)),
							one(o, 'len'),
						),
						one(o, 'droop'),
					),
				draw: (b, pts, k) => {
					const f = k * (1 + one(o, 'fat') * 0.35);
					const wi = prof([
						[0, 0.03],
						[0.3, 0.029],
						[0.65, 0.015],
						[1, 0.0006],
					]);
					const wo = prof([
						[0, 0.034],
						[0.3, 0.027],
						[0.65, 0.012],
						[1, 0.0006],
					]);
					blade(b, pts, [0.42, -0.1, 0.9], {
						w: [v => wi(v) * f, v => wo(v) * f],
						cup: 0.55,
						th: 0.013,
						nu: 18,
						nv: 28,
						r: (a, v, back) => (!back && a > 0.22 && a < 0.8 && v < 0.72 ? 1 : 0),
					});
				},
			}),
		fin: (J, o = {}) => finEars(J, o),
		feather: (J, o = {}) => featherEars(J, o),
	},
	horns: {},
	tails: {},
	wings: {},
	extras: {},
};
function finEars(J, o) {
	return earSet(J, o, {
		plain: 1,
		stiff: 0.7,
		s0: 0.25,
		path: k =>
			droopy(
				longer(
					[
						[0.086, -0.02, -0.008],
						[0.128, 0.006, -0.04],
						[0.166, 0.036, -0.078],
						[0.2, 0.07, -0.118],
					].map((p, i) => (i ? add([0.086, -0.02, -0.008], add(p, [0.086, -0.02, -0.008], -1), k) : p)),
					one(o, 'len'),
				),
				one(o, 'droop'),
			),
		draw: (b, pts, k) => {
			const f = k * (1 + one(o, 'fat') * 0.35);
			const r = pts[0];
			const e = add(pts[3], r, -1);
			const S = [
				[1, 0.06, 0.012],
				[0.8, -0.42, 0.01],
				[0.56, -0.85, 0.009],
			].map(([l, a]) => {
				const x = e[0];
				const y = e[1];
				const z = e[2];
				const h = hypot(x, z);
				const L = hypot(x, y, z) * l;
				const an = Math.atan2(y, h) + a * f;
				return [(x / h) * cos(an) * L, sin(an) * L, (z / h) * cos(an) * L];
			});
			const out = nrm([0.62, 0.1, 0.78]);
			b.shell(
				(u, v) => {
					const q = u * 2;
					const i = min(1, Math.floor(q));
					const t = q - i;
					const A = S[i];
					const B = S[i + 1];
					const sc = 1 - 0.24 * sin(t * PI);
					const p = [0, 1, 2].map(c => lerp(A[c], B[c], t) * v * sc * 0.97 + r[c]);
					return add(p, out, -0.01 * sin(t * PI) * v);
				},
				28,
				16,
				0.005,
				{ raw: 1, col: (u, v) => C(1, 0.3 + v * 0.7) },
			);
			S.forEach((s, i) =>
				b.tube([r, add(r, s, 0.5), add(r, s, 1.06)], [0.0105 * f, 0.0075 * f, 0.0008], {
					nu: 10,
					nv: 14,
					col: (u, v) => C(0, v),
				}),
			);
		},
	});
}
// Feather wings growing from the sides of the head
function feather(b, a, dir, len, w, hint, o = {}) {
	const d = nrm(dir);
	const n = nrm(hint);
	const sag = o.sag ?? 0.1;
	const P = t => add(add(a, d, len * t), n, len * (o.bow ?? 0.05) * sin(t * PI) - 0);
	const pts = [0, 0.3, 0.62, 1].map(t => {
		const p = P(t);
		return [p[0], p[1] - len * sag * t * t, p[2]];
	});
	const W = prof([
		[0, 0.4],
		[0.18, 0.74],
		[0.5, 1],
		[0.8, 0.94],
		[0.93, 0.62],
		[0.985, 0.24],
		[1, 0.02],
	]);
	blade(b, pts, n, {
		w: v => max(0.0006, W(v) * w),
		cup: o.cup ?? -0.4,
		th: w * (o.fat || 0.34),
		nu: o.nu || 8,
		nv: o.nv || 15,
		tip: 1.7,
		r: o.r || 0,
		t0: o.t0 || 0,
		t1: o.t1 ?? 1,
	});
}
function featherEars(J, o) {
	return earSet(J, o, {
		plain: 1,
		stiff: 0.4,
		s0: 0.15,
		path: k =>
			droopy(
				longer(
					[
						[0.098, 0.022, -0.01],
						[0.15, 0.03, -0.022],
						[0.196, -0.004, -0.034],
						[0.226, -0.06, -0.044],
					].map((p, i) => (i ? add([0.098, 0.022, -0.01], add(p, [0.098, 0.022, -0.01], -1), k) : p)),
					one(o, 'len'),
				),
				one(o, 'droop'),
			),
		draw: (b, pts, k) => {
			const r = pts[0];
			const l = k * (1 + one(o, 'len') * 0.5);
			const f = k * (1 + one(o, 'fat') * 0.4);
			const n = [0.3, 0.1, 0.95];
			[
				[-66, 0.142, 0.023, -0.014, -0.004],
				[-50, 0.198, 0.026, -0.009, 0.004],
				[-32, 0.204, 0.026, -0.004, 0.012],
				[-12, 0.16, 0.0235, 0.001, 0.02],
				[14, 0.112, 0.02, 0.006, 0.026],
			].forEach(([a, L, w, z, up]) => {
				const t = ((a - one(o, 'droop') * 30) * PI) / 180;
				feather(b, add(r, [0, up, z]), [cos(t), sin(t), -0.22], L * l, w * f, n, {
					r: 0,
					sag: 0.17,
					bow: 0.04,
				});
			});
			[
				[-54, 0.092, 0.0205, 0.009],
				[-30, 0.096, 0.0205, 0.012],
				[-4, 0.08, 0.0185, 0.015],
				[-54, 0.092, 0.0205, -0.013],
				[-30, 0.096, 0.0205, -0.012],
				[-4, 0.08, 0.0185, -0.01],
			].forEach(([a, L, w, z]) => {
				const t = ((a - one(o, 'droop') * 30) * PI) / 180;
				feather(b, add(r, [-0.004, 0.012, z]), [cos(t), sin(t), -0.1], L * l, w * f, n, {
					r: 1,
					sag: 0.12,
					t0: 0.35,
					t1: 0.65,
				});
			});
		},
	});
}

function hornSet(J, o, fn, root, tip, stand) {
	const c = HC(J);
	const k = 1 + one(o, 'size') * 0.45;
	if (o.spots) {
		if (!root) return { spots: null };
		const f = hornPose(o, c, add(c, root), tip && add(c, tip)) || (q => q);
		const l = k * (1 + one(o, 'len') * 0.5);
		return {
			spots: [
				f(add(c, root)),
				f(add(c, tip ? add(root, add(tip, root, -1), l) : add(root, [0, 0.09 * l, 0]))),
			],
		};
	}
	const p = piece(
		'horns',
		[H('C_Head')],
		b =>
			b.skin(
				() => [0, 1],
				() => fn(b, c, k, 1 + one(o, 'len') * 0.5, 1 + one(o, 'fat') * 0.5),
			),
		{ space: 'head' },
	);
	if (!root) return p;
	const pose = hornPose(o, c, add(c, root), tip && add(c, tip));
	const q = place(p, pose);
	if (pose || stand) q.stand = pose ? pose(add(c, root)) : add(c, root);
	return q;
}

function hornPose(o, c, root, tip) {
	const P = one(o, 'pos');
	const sp = one(o, 'spread');
	const ti = one(o, 'tilt');
	const li = one(o, 'lift');
	const up = one(o, 'high');
	if (!P && !sp && !ti && !li && !up) return null;
	const r = add(root, c, -1);
	const mid = abs(r[0]) < 0.004;
	const X = [1, 0, 0];
	const Y = [0, 1, 0];
	const Z = [0, 0, -1];
	const D = tip ? nrm(add(tip, root, -1)) : Y;
	const F = abs(D[2]) > 0.9 ? X : nrm(crs(D, [0, 0, 1]));
	let to;
	let turn;
	if (mid) {
		const d = -P * (P < 0 ? 0.42 : 0.8);
		to = add(c, spin(r, X, d));
		turn = v => spin(v, X, d);
	} else {
		const a0 = Math.atan2(r[0], r[2]);
		const d = P > 0 ? P * max(0.25, 1.72 - a0) : P * max(0, a0 - 0.3);
		const el = a => 1 / hypot(sin(a) / 0.121, cos(a) / 0.131);
		const m = el(a0 + d) / el(a0);
		const q = spin(r, Y, d);
		to = add(c, [q[0] * m, q[1] - 0.02 * max(0, P), q[2] * m]);
		turn = v => spin(v, Y, d * 0.35);
	}
	{
		const g = add(to, c, -1);
		const q = spin(g, mid ? X : nrm([g[2], 0, -g[0]]), mid ? 0 : -up * 0.55);
		to = add(c, q, 1 + li * 0.22);
	}
	return q =>
		add(to, spin(spin(turn(add(q, root, -1)), Z, mid ? 0 : sp * (sp < 0 ? 0.4 : 0.75)), F, ti * 0.8));
}
const oneOf = (o, s) => !Math.round(one(o, 'one')) || Math.round(one(o, 'one')) === s;
const snapped = (o, s) => {
	const g = Math.round(one(o, 'snap'));
	return g === 2 || (g && g === s);
};
// A horn along a path. Snapped ones stop short in a rough, paler break
function hornTube(b, P, W, o = {}) {
	const cut = o.cut || 1;
	const cv = curve(P);
	const f = o.f;
	const tw = o.twist || 0;
	const w = t => max(0.0005, W(t));
	if (cut === 1) {
		b.tube(P, w, {
			nu: o.nu || 20,
			nv: o.nv || 40,
			twist: tw,
			f,
			col: (u, v) => C(v > (o.tip ?? 0.62) ? 1 : 0, (o.t0 || 0) + v * (1 - (o.t0 || 0))),
		});
		return;
	}
	const n = 24;
	const pts = Array.from({ length: n + 1 }, (_, i) => cv.getPoint((i / n) * cut).toArray());
	const e = pts[n];
	const T = nrm(add(e, pts[n - 1], -1));
	const S = nrm(crs(T, abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
	const B = crs(S, T);
	const r = w(cut);
	const jag = u =>
		r * (0.62 + 0.4 * sin(u * TAU + 0.6) + 0.2 * sin(u * TAU * 3 + 1) + 0.1 * sin(u * TAU * 7));
	b.tube(pts, t => w(t * cut), {
		nu: o.nu || 20,
		nv: o.nv || 40,
		twist: tw * cut,
		cap: false,
		f: f ? (u, t) => f(u, t * cut) : null,
		col: (u, v) => C(0, v * cut),
	});
	b.grid(
		(u, v) => {
			const j = Math.round(v * 4);
			const a = u * TAU;
			const k = [1.02, 0.97, 0.78, 0.4, 0][j];
			const z = j ? max(0.04 * r, jag(u)) * [0, 1, 0.72, 0.5, 0.42][j] : -r * 0.2;
			return add(add(add(e, S, cos(a) * r * k), B, sin(a) * r * k), T, z);
		},
		36,
		4,
		{ raw: 1, col: (u, v) => C(v > 0.3 ? 1 : 0, 1) },
	);
}
// Bends a path sideways, a little more at every step: above 0 the tips come together
const bendy = (P, q) => {
	if (!q) return P;
	const out = [P[0]];
	for (let i = 1; i < P.length; i++)
		out.push(add(out[i - 1], spin(add(P[i], P[i - 1], -1), [0, 0, 1], q * 0.3 * i)));
	return out;
};
const hornPair =
	(path, r, d = {}) =>
	(J, o = {}) => {
		const q = one(o, 'curl');
		const P0 = d.bend ? bendy(path(0), q) : path(q);
		return hornSet(
			J,
			o,
			(b, c, k, l, f) =>
				pair(b, s => {
					if (!oneOf(o, s)) return;
					const P = P0.map((p, i, A) => add(c, add(A[0], add(p, A[0], -1), k * l)));
					const W = prof(r);
					hornTube(b, P, t => W(t) * k * f, {
						nv: d.nv,
						tip: d.tip,
						f: d.ridge ? (u, t) => 1 + d.ridge * sin(t * d.n) * (1 - t) : null,
						cut: snapped(o, s) ? d.cut || 0.52 : 1,
					});
				}),
			P0[0],
			P0[P0.length - 1],
			d.stand,
		);
	};
Object.assign(CREATURE.horns, {
	small: hornPair(
		() => [
			[0.046, 0.074, 0.058],
			[0.056, 0.108, 0.066],
			[0.06, 0.14, 0.064],
			[0.058, 0.164, 0.056],
		],
		[
			[0, 0.021],
			[0.45, 0.015],
			[0.8, 0.007],
			[1, 0.0005],
		],
		{ tip: 0.58, bend: 1 },
	),
	curved: hornPair(
		q => [
			[0.052, 0.07, 0.044],
			[0.086, 0.108, 0.046],
			[0.108, 0.156, 0.038],
			[0.104 - 0.03 * q, 0.204, 0.024],
			[0.08 - 0.05 * q, 0.24, 0.012],
		],
		[
			[0, 0.026],
			[0.4, 0.02],
			[0.75, 0.011],
			[1, 0.0005],
		],
		{ tip: 0.6 },
	),
	ram: hornPair(
		q => [
			[0.06, 0.062, 0.03],
			[0.112, 0.092, 0.004],
			[0.156, 0.07, -0.04],
			[0.166, 0.008, -0.062],
			[0.15, -0.044, -0.03],
			[0.146, -0.056, 0.024],
			[0.164 + 0.02 * q, -0.022 + 0.02 * q, 0.058 + 0.01 * q],
			[0.19 + 0.02 * q, 0.012, 0.056],
		],
		[
			[0, 0.031],
			[0.3, 0.031],
			[0.6, 0.022],
			[0.85, 0.011],
			[1, 0.0005],
		],
		{ ridge: 0.075, n: 58, nv: 110, tip: 0.8 },
	),
	swept: hornPair(
		q => [
			[0.052, 0.07, 0.04],
			[0.08, 0.114, 0.02],
			[0.1, 0.146, -0.034],
			[0.112, 0.166 + 0.02 * q, -0.096],
			[0.116, 0.204 + 0.04 * q, -0.15],
		],
		[
			[0, 0.025],
			[0.35, 0.021],
			[0.7, 0.012],
			[1, 0.0005],
		],
		{ tip: 0.64 },
	),
	long: hornPair(
		q => [
			[0.044, 0.076, 0.05],
			[0.064, 0.136, 0.05],
			[0.074, 0.208, 0.036],
			[0.092 + 0.02 * q, 0.282, 0.022],
			[0.122 + 0.03 * q, 0.346, 0.018],
		],
		[
			[0, 0.022],
			[0.35, 0.017],
			[0.7, 0.01],
			[1, 0.0005],
		],
		{ ridge: 0.05, n: 64, nv: 90, tip: 0.7 },
	),
	unicorn: (J, o = {}) =>
		hornSet(
			J,
			o,
			(b, c, k, l, f) =>
				hornTube(
					b,
					[
						[0, 0.062, 0.086],
						[0, 0.118, 0.134],
						[0, 0.186 + 0.03 * one(o, 'curl'), 0.19 - 0.02 * one(o, 'curl')],
						[0, 0.25 + 0.05 * one(o, 'curl'), 0.24 - 0.06 * one(o, 'curl')],
					].map((p, i, A) => add(c, add(A[0], add(p, A[0], -1), k * l))),
					t => lerp(0.022, 0.0005, t) * k * f,
					{
						nu: 30,
						nv: 70,
						twist: 2.6,
						f: u => 1 + 0.12 * sin(u * TAU * 3),
						tip: 0.72,
						cut: Math.round(one(o, 'snap')) ? 0.5 : 1,
					},
				),
			[0, 0.062, 0.086],
		),
	antlers: (J, o = {}) =>
		hornSet(
			J,
			o,
			(b, c, k, l, f) =>
				pair(b, s => {
					if (!oneOf(o, s)) return;
					const br = snapped(o, s);
					const q = one(o, 'curl');
					const r0 = [0.044, 0.076, 0.034];
					const T = (p, r, v0, cut = 1) =>
						hornTube(
							b,
							p.map(q => add(c, add(r0, add(q, r0, -1), k * l))),
							t => prof(r)(t) * k * f,
							{ nu: 14, nv: 26, t0: v0, tip: (0.78 - v0) / (1 - v0), cut },
						);
					T(
						[
							r0,
							[0.074, 0.13, 0.02],
							[0.122, 0.178, 0.006],
							[0.15 - 0.03 * q, 0.24, 0.012],
							[0.142 - 0.07 * q, 0.3, 0.024],
						],
						[
							[0, 0.0165],
							[0.4, 0.013],
							[0.75, 0.0095],
							[1, 0.0008],
						],
						0,
						br ? 0.55 : 1,
					);
					T(
						[
							[0.082, 0.142, 0.016],
							[0.08, 0.18, 0.042],
							[0.086, 0.214, 0.068],
						],
						[
							[0, 0.0115],
							[0.6, 0.0075],
							[1, 0.0008],
						],
						0.35,
					);
					if (br) return;
					T(
						[
							[0.13, 0.194, 0.008],
							[0.168, 0.214, 0.0],
							[0.204, 0.252, 0.0],
						],
						[
							[0, 0.011],
							[0.6, 0.0072],
							[1, 0.0008],
						],
						0.45,
					);
					T(
						[
							[0.15 - 0.03 * q, 0.246, 0.012],
							[0.178 - 0.03 * q, 0.276, 0.016],
							[0.194 - 0.04 * q, 0.316, 0.024],
						],
						[
							[0, 0.0088],
							[0.6, 0.006],
							[1, 0.0008],
						],
						0.6,
					);
				}),
			[0.044, 0.076, 0.034],
			[0.142, 0.3, 0.024],
		),
	// Long, thick and nearly level from above the ears, turned up at the ends
	bull: hornPair(
		q => [
			[0.084, 0.05, 0.0],
			[0.14, 0.062, 0.004],
			[0.206, 0.06, 0.01],
			[0.268, 0.064 + 0.01 * q, 0.016],
			[0.316, 0.092 + 0.03 * q, 0.02],
			[0.338 - 0.02 * q, 0.14 + 0.04 * q, 0.02],
			[0.334 - 0.04 * q, 0.182 + 0.045 * q, 0.016],
		],
		[
			[0, 0.041],
			[0.22, 0.04],
			[0.5, 0.033],
			[0.76, 0.021],
			[0.92, 0.009],
			[1, 0.0006],
		],
		{ ridge: 0.012, n: 46, nv: 64, tip: 0.7, cut: 0.46, stand: 1 },
	),
	// Two short upright spikes a side on the forehead, the inner one taller
	spikes: (J, o = {}) =>
		hornSet(
			J,
			o,
			(b, c, k, l, f) =>
				pair(b, s => {
					if (!oneOf(o, s)) return;
					for (const [i, P, r] of [
						[
							0,
							[
								[0.022, 0.078, 0.08],
								[0.026, 0.126, 0.1],
								[0.029, 0.176, 0.106],
							],
							0.0165,
						],
						[
							1,
							[
								[0.054, 0.07, 0.068],
								[0.064, 0.112, 0.084],
								[0.07, 0.15, 0.088],
							],
							0.013,
						],
					])
						hornTube(
							b,
							bendy(P, one(o, 'curl')).map((p, j, A) => add(c, add(A[0], add(p, A[0], -1), k * l))),
							t => r * (1 - t) ** 0.8 * k * f,
							{ nu: 16, nv: 20, tip: 0.6, cut: !i && snapped(o, s) ? 0.55 : 1 },
						);
				}),
			[0.036, 0.078, 0.078],
		),
	crescent: (J, o = {}) =>
		hornSet(J, o, (b, c, k, l, f) => {
			const Rr = 0.15 * k * l;
			const y = 0.062;
			const z = -0.152;
			b.grid(
				(u, v) => {
					const a = lerp(-1.02, 1.02, v) * PI * (0.8 + one(o, 'curl') * 0.15) + PI;
					const w = sin(clamp(v) * PI) ** 0.8 * 0.034 * k * f + 0.0005;
					const t = TAU * u;
					const r = Rr - w * 0.3 + w * cos(t);
					return add(c, [sin(a) * r, y - cos(a) * r * -1, z + 0.01 * sin(t) * (0.3 + 0.7 * sin(v * PI))]);
				},
				18,
				72,
				{ raw: 1, col: (u, v) => C(0, 1) },
			);
		}),
});

Object.assign(CREATURE.extras, {
	halo: (J, o = {}) => {
		const c = HC(J);
		const k = 1 + one(o, 'size') * 0.4;
		const r = 0.092 * k;
		const t = 0.0085 * k * (1 + one(o, 'fat') * 0.5);
		return piece(
			'extras',
			[H('C_Head')],
			b =>
				b.skin(
					() => [0, 1],
					() =>
						b.grid(
							(u, v) => {
								const a = TAU * v;
								const q = TAU * u;
								const R0 = r + t * cos(q);
								const y = 0.168 + 0.05 * one(o, 'len');
								const z = cos(a) * R0;
								return add(c, [sin(a) * R0, y + t * sin(q) - z * 0.22, -0.012 + z]);
							},
							14,
							72,
							{ raw: 1, col: C(0, 1) },
						),
				),
			{ space: 'head' },
		);
	},
	antennae: (J, o = {}) =>
		earSet(J, o, {
			key: 'extras',
			joints: 3,
			stiff: 0.35,
			s0: 0.12,
			path: k =>
				droopy(
					longer(
						[
							[0.026, 0.088, 0.058],
							[0.04, 0.14, 0.076],
							[0.066, 0.188, 0.098],
							[0.098, 0.206, 0.13],
						].map((p, i) => (i ? add([0.026, 0.088, 0.058], add(p, [0.026, 0.088, 0.058], -1), k) : p)),
						one(o, 'len'),
					),
					one(o, 'droop'),
				),
			draw: (b, pts, k) => {
				const f = k * (1 + one(o, 'fat') * 0.6);
				b.tube(pts, t => lerp(0.006, 0.0036, t) * f, { nu: 12, nv: 30, col: (u, v) => C(0, v) });
				b.blob(pts[3], 0.0135 * f, { nu: 18, nv: 12, col: C(1, 1) });
			},
		}),
});

// seg: [length, pitch up, yaw to the left] walked from the base of the spine
const tailbone = J => {
	const h = J[H('C_Hips')];
	return [h[0], h[1] - 0.014, h[2] - 0.045];
};
const tailOut = J => over(tailbone(J), [0, -0.15, -1], /^(?!cape)/, 0.05, 0.18);
function tailSet(J, o, spec) {
	const h = J[H('C_Hips')];
	const k = (1 + one(o, 'size') * 0.4) * (spec.k || 1);
	const l = k * (1 + one(o, 'len') * 0.45);
	const f = k * (1 + one(o, 'fat') * 0.45);
	const cu = (one(o, 'curl') - one(o, 'droop')) * (spec.cu ?? 1);
	const N = spec.joints || (o._n > 3 ? 5 : 6);
	const tag = spec.tag || (o._n ? `tail:${'abcdefghi'[o._i]}` : 'tail:');
	const tuft = max(-1, one(o, 'tuft'));
	const aside = spec.root ? 0 : one(o, 'aside') * 42;
	const yaw = o._yaw || 0;
	const key = spec.key || 'tail';
	const M = 240;
	const root = spec.root || add(tailbone(J), [0, 1, 0], clamp(one(o, 'rise'), -2, 3) * 0.03);
	const out = spec.root ? 0 : max(0, (spec.out ?? tailOut(J)) - 0.05);
	const edge = spec.root ? 0 : max(0.03, spec.out ?? tailOut(J));
	const neck = v => {
		if (spec.root) return 1;
		const d = max(0, v * len - edge) / 0.016;
		return lerp(0.62, 1, smooth(0, 0.16, v)) * (1 + 0.42 * Math.exp(-(d ** 1.4)));
	};
	let len = 1;
	let p = root.slice();
	const pts = [p];
	spec.seg.forEach(([L0, pi, ya], i) => {
		const L = i ? L0 : L0 + out;
		const q = clamp(((pi + cu * 17 * i + (o._up || 0) * smooth(0, 3, i)) * PI) / 180, -1.45, 2.7);
		const y =
			(((o._n ? ya * (yaw < 0 ? -0.35 : 0.35) + yaw * smooth(-1, 3, i) : ya) + aside * smooth(-1, 4, i)) *
				PI) /
			180;
		p = add(p, [sin(y) * cos(q), sin(q), -cos(y) * cos(q)], L * (i ? l : 1));
		pts.push(p);
	});
	const cv = curve(pts);
	const F = [];
	len = cv.getLength();
	let n = v3(spec.up || [0, 1, 0]);
	for (let i = 0; i <= M; i++) {
		const t = i / M;
		const P = cv.getPointAt(t);
		const T = cv.getTangentAt(t).normalize();
		n = n.clone().addScaledVector(T, -n.dot(T)).normalize();
		F.push([P, new V3().crossVectors(n, T), n, T]);
	}
	const at = (s, a, r) => {
		const [P, S, U, T] = F[Math.round(clamp(s) * M)];
		const x = sin(a) * r;
		const y = cos(a) * r;
		const e = max(0, s - 1) * len;
		return [
			P.x + S.x * x + U.x * y + T.x * e,
			P.y + S.y * x + U.y * y + T.y * e,
			P.z + S.z * x + U.z * y + T.z * e,
		];
	};
	const s0 = 0.1;
	const bones = [];
	const base = spec.parent || H('C_Hips');
	const ids = [base];
	for (let i = 0; i <= N; i++) {
		bones.push({
			id: tag + i,
			at: arr(cv.getPointAt(clamp(s0 + ((1 - s0) * i) / N))),
			parent: i ? tag + (i - 1) : base,
		});
		if (i < N) ids.push(tag + i);
	}
	let win = [0, 1];
	const near = (x, y, z) => {
		let best = 1e9;
		let t = 0;
		for (let i = Math.floor(clamp(win[0]) * M); i <= Math.ceil(clamp(win[1]) * M); i += 2) {
			const q = F[i][0];
			const d = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2;
			if (d < best) {
				best = d;
				t = i / M;
			}
		}
		return t;
	};
	const W = (x, y, z) => {
		const t = near(x, y, z);
		return t < s0 ? [0, 1 - (t / s0) * 0.5, 1, (t / s0) * 0.5] : chainAt((t - s0) / (1 - s0), N, 0, 1);
	};
	const T = {
		at,
		len,
		f,
		l,
		k,
		F,
		neck,
		r: () => 0.02,
		ax: s => F[Math.round(clamp(s) * M)],
		span: (a, b, fn) => {
			const w = win;
			win = [a, b];
			fn();
			win = w;
		},
	};

	T.round = (b, from, k = 0.86) => {
		if (!spec.soft) return;
		const s = b.buf();
		const R0 = v => T.r(clamp(v)) * f;
		for (let i = from; i < s.pos.length; i += 3) {
			const x = s.pos[i];
			const y = s.pos[i + 1];
			const z = s.pos[i + 2];
			const t = near(x, y, z);
			const [P, , U, G] = F[Math.round(clamp(t) * M)];
			let a = x - P.x;
			let c = y - P.y;
			let e = z - P.z;
			const g = a * G.x + c * G.y + e * G.z;
			a -= G.x * g;
			c -= G.y * g;
			e -= G.z * g;
			const l = hypot(a, c, e);
			if (l < 1e-5) {
				a = U.x;
				c = U.y;
				e = U.z;
			} else {
				a /= l;
				c /= l;
				e /= l;
			}
			const sl = clamp((R0(t + 0.04) - R0(t - 0.04)) / (0.08 * len), -2.5, 0.8);
			const h = hypot(1, sl);
			const N = [(a - G.x * sl) / h, (c - G.y * sl) / h, (e - G.z * sl) / h];
			const q = [0, 1, 2].map(j => N[j] * k + s.nor[i + j] * (1 - k));
			const w = hypot(...q) || 1;
			for (let j = 0; j < 3; j++) s.nor[i + j] = q[j] / w;
		}
	};
	T.core = (b, r, reg = 0, d = {}) => {
		const from = b.buf().pos.length;
		const R0 = typeof r === 'function' ? r : prof(r);
		const Rf = (T.r = v => R0(v) * neck(v));
		b.grid(
			(u, v) => at(v, TAU * u, max(0.0004, Rf(v) * f * (d.f ? d.f(u, v) : 1))),
			o._n > 2 ? min(18, d.nu || 18) : d.nu || 26,
			o._n > 2 ? min(44, d.nv || 44) : d.nv || 72,
			{ raw: 1, col: (u, v) => C(typeof reg === 'function' ? reg(u, v) : reg, v * 4) },
		);
		T.round(b, from, 1);
		return Rf;
	};
	// One ring of clumps: s position, n around, L length, w half width, lift how far the points stand off
	T.ring = (b, Rf, s, n, L, w, lift, reg, ph = 0, d = {}) => {
		if (tuft && !spec.root) {
			const c = max(0, tuft);
			lift = lift * (1 + tuft * 1.3) + 0.012 * c;
			n += round(c * 1.6);
			w *= 1 - 0.16 * min(2, c);
			L *= 1 + 0.1 * c;
			d = { ...d, rag: (d.rag || 0.12) + 0.16 * c, sw: (d.sw || 0.1) + 0.06 * c };
		}
		if (o._n > 2) d = { ...d, nu: 8, nv: 8 };
		for (let i = 0; i < n; i++) {
			const a = ((i + ph) / n) * TAU;
			const j = 1 + (d.rag || 0.12) * sin(i * 2.4 + s * 9);
			const S = (L * j * k) / len;
			const q = t => {
				const e = s + S * t;
				const r = Rf(clamp(e)) * f;
				const r0 = Rf(s) * f;
				return at(
					e,
					a + (d.sw || 0.1) * t * t,
					lerp(
						r0 * 0.52,
						max(r, r0 * 0.42) + lift * f * (d.rag ? 1 + 0.8 * sin(i * 3.9 + s * 5) : 1),
						smooth(0, 0.75, t),
					) + (t > 0.85 ? lift * f * 0.25 : 0),
				);
			};
			T.span(s - 0.06, s + S + 0.04, () => {
				const from = b.buf().pos.length;
				lock(b, [q(0), q(0.3), q(0.62), q(1)], w * f, {
					flat: d.flat ?? 0.46,
					nu: d.nu,
					nv: d.nv,
					hint: () => {
						const e = T.ax(s + S * 0.4);
						return [
							e[1].x * sin(a) + e[2].x * cos(a),
							e[1].y * sin(a) + e[2].y * cos(a),
							e[1].z * sin(a) + e[2].z * cos(a),
						];
					},
					r: reg,
					t0: 1,
				});
				T.round(b, from);
			});
		}
	};
	const q = piece(key, ids, b => b.skin(W, () => spec.draw(b, T)), {
		space: 'free',
		from: spec.root || [h[0], h[1] + 0.03, h[2] - 0.07],
		addBones: bones,
		...(spec.soft ? { look: { shadow: 'cast' } } : {}),
	});
	q.springs = [
		{
			bones: [tag + 0],
			stiff: spec.stiff ?? 0.5,
			drag: 0.3,
			grav: 0,
			what: 'tail',
			thick: Array.from({ length: N }, (_, i) => T.r(clamp(s0 + ((1 - s0) * (i + 1)) / N)) * f * 0.9),
		},
	];
	q.along = Float32Array.from(F.filter((_, i) => i % 3 === 0).flatMap(r => r.flatMap(arr)));
	return q;
}
// Where the second colour starts: the tip slider moves it along the tail
const tipFrom = (o, at) => clamp(at - one(o, 'tip') * (one(o, 'tip') > 0 ? at - 0.22 : 1.1 - at), 0.16, 2);
const BUSHY = [
	[0.09, -4, 3],
	[0.12, -14, 10],
	[0.14, -16, 24],
	[0.15, 2, 42],
	[0.15, 34, 52],
	[0.13, 60, 46],
	[0.1, 80, 30],
];
const SLIM = [
	[0.09, -12, 3],
	[0.12, -32, 10],
	[0.13, -30, 24],
	[0.14, -2, 44],
	[0.13, 38, 54],
	[0.12, 72, 40],
	[0.1, 104, 10],
];
const HEAVY = [
	[0.09, -8, 3],
	[0.14, -24, 8],
	[0.15, -30, 20],
	[0.15, -18, 36],
	[0.14, 2, 50],
	[0.12, 26, 60],
	[0.09, 44, 68],
];
const bushy =
	(prof0, rings, tipAt, d) =>
	(J, o = {}) =>
		tailSet(J, o, {
			soft: 1,
			seg: BUSHY,
			draw: (b, T) => {
				const at = tipFrom(o, tipAt);
				const reg = v => (v > at ? 1 : 0);
				const Rf = T.core(b, prof0, (u, v) => reg(v));
				for (const [s, n, L, w, li, ph, g] of rings) T.ring(b, Rf, s, n, L, w, li, reg(s + 0.055), ph, d);
			},
		});
Object.assign(CREATURE.tails, {
	cat: (J, o = {}) =>
		tailSet(J, o, {
			seg: SLIM,
			stiff: 0.5,
			draw: (b, T) => {
				T.core(
					b,
					[
						[0, 0.022],
						[0.12, 0.025],
						[0.6, 0.024],
						[0.9, 0.023],
						[0.965, 0.017],
						[1, 0.0005],
					],
					(u, v) => (v > tipFrom(o, 0.8) ? 1 : 0),
				);
			},
		}),
	lion: (J, o = {}) =>
		tailSet(J, o, {
			seg: SLIM,
			stiff: 0.5,
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.024],
						[0.12, 0.023],
						[0.6, 0.019],
						[0.8, 0.018],
						[0.9, 0.026],
						[1, 0.0005],
					],
					(u, v) => (v > tipFrom(o, 0.8) ? 1 : 0),
				);
				T.ring(b, () => 0.022, 0.76, 6, 0.16, 0.03, 0.026, 1, 0);
				T.ring(b, () => 0.028, 0.85, 6, 0.19, 0.033, 0.018, 1, 0.5);
				T.ring(b, () => 0.014, 0.93, 3, 0.2, 0.03, 0.004, 1, 0.2);
			},
		}),
	wolf: bushy(
		[
			[0, 0.03],
			[0.12, 0.05],
			[0.34, 0.078],
			[0.6, 0.086],
			[0.82, 0.058],
			[0.94, 0.024],
			[1, 0.0005],
		],
		[
			[0.2, 5, 0.27, 0.074, 0.014, 0],
			[0.41, 5, 0.28, 0.082, 0.016, 0.5],
			[0.62, 5, 0.26, 0.076, 0.014, 0],
			[0.81, 4, 0.21, 0.054, 0.006, 0.5, 1],
		],
		0.72,
	),
	fox: bushy(
		[
			[0, 0.026],
			[0.12, 0.04],
			[0.32, 0.074],
			[0.56, 0.096],
			[0.78, 0.072],
			[0.92, 0.032],
			[1, 0.0005],
		],
		[
			[0.22, 5, 0.27, 0.076, 0.012, 0],
			[0.43, 5, 0.28, 0.09, 0.014, 0.5],
			[0.64, 5, 0.26, 0.084, 0.01, 0, 1],
			[0.83, 4, 0.2, 0.052, 0.004, 0.5, 1],
		],
		0.64,
	),
	raccoon: (J, o = {}) =>
		tailSet(J, o, {
			soft: 1,
			seg: BUSHY,
			draw: (b, T) => {
				const E = [0.18, 0.32, 0.46, 0.6, 0.74, 0.88];
				const reg = v => E.filter(e => v > e).length % 2;
				const Rf = T.core(
					b,
					[
						[0, 0.03],
						[0.12, 0.05],
						[0.32, 0.074],
						[0.62, 0.082],
						[0.84, 0.07],
						[0.95, 0.04],
						[1, 0.0005],
					],
					(u, v) => reg(v),
				);
				E.slice(0, 5).forEach((e, i) => T.ring(b, Rf, e - 0.08, 5, 0.13, 0.066, 0.008, i % 2, (i % 2) * 0.5));
				T.ring(b, Rf, 0.81, 5, 0.13, 0.054, 0.006, 1, 0.5);
				T.ring(b, Rf, 0.9, 3, 0.13, 0.04, 0.002, 0, 0);
			},
		}),
	dragon: (J, o = {}) =>
		tailSet(J, o, {
			seg: HEAVY,
			stiff: 0.6,
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.062],
						[0.12, 0.068],
						[0.35, 0.056],
						[0.65, 0.036],
						[0.88, 0.018],
						[1, 0.0005],
					],
					(u, v) => (abs(u - 0.5) < 0.15 && v < 0.95 ? 1 : 0),
					{ nu: 40 },
				);
				for (let i = 0; i < 9; i++) {
					const s = 0.14 + i * 0.092;
					const r = Rf(s) * T.f;
					const L = lerp(0.06, 0.024, i / 8) * T.k;
					const e = T.F[Math.round(s * 240)][1];
					T.span(s - 0.05, s + 0.1, () =>
						lock(
							b,
							[T.at(s, 0, r * 0.55), T.at(s + 0.01, 0, r + L * 0.45), T.at(s + 0.04, 0, r + L)],
							lerp(0.03, 0.013, i / 8) * T.k,
							{ flat: 0.34, hint: [e.x, e.y, e.z], r: 2, t0: 0.8 },
						),
					);
				}
			},
		}),
	devil: (J, o = {}) =>
		tailSet(J, o, {
			seg: SLIM,
			stiff: 0.5,
			draw: (b, T) => {
				T.core(
					b,
					[
						[0, 0.021],
						[0.12, 0.019],
						[0.6, 0.0135],
						[0.9, 0.011],
						[1, 0.01],
					],
					0,
				);
				const e = T.F[236];
				const w = prof([
					[0, 0.01],
					[0.1, 0.016],
					[0.2, 0.052],
					[0.32, 0.05],
					[0.62, 0.024],
					[1, 0.0006],
				]);
				const P = t => T.at(0.965 + (t * 0.16 * T.k) / T.len, 0, 0);
				T.span(0.9, 1, () =>
					blade(b, [P(0), P(0.35), P(0.7), P(1)], [e[1].x, e[1].y, e[1].z], {
						w: v => w(v) * T.f,
						cup: 0,
						th: 0.024 * T.f,
						nu: 14,
						nv: 34,
						r: 1,
						t0: 1,
					}),
				);
			},
		}),
	puff: (J, o = {}) => {
		const h = J[H('C_Hips')];
		const k = 1 + one(o, 'size') * 0.45;
		const c = [h[0], h[1] - 0.012, h[2] - 0.166];
		const r = 0.07 * k * (1 + one(o, 'fat') * 0.3);
		return piece(
			'tail',
			[H('C_Hips'), 'tail:0'],
			b =>
				b.skin(
					() => [0, 0.15, 1, 0.85],
					() => {
						b.blob(c, r, { nu: 24, nv: 16, col: C(0, 1) });
						[
							[0, 90, 1],
							...[0, 72, 144, 216, 288].map(a => [a, 42, 1]),
							...[36, 108, 180, 252, 324].map(a => [a, 6, 0.95]),
						].forEach(([a, e, m], i) => {
							const q = (a * PI) / 180;
							const el = (e * PI) / 180;
							const d = [cos(q) * cos(el), sin(q) * cos(el) + 0.12, -sin(el)];
							const n = nrm(d);
							const P = t => add(add(c, n, r * (0.35 + t * 1.0 * m)), [0, t * t * 0.012 * k, 0]);
							lock(b, [P(0), P(0.4), P(0.75), P(1.05)], r * 0.56, {
								flat: 0.85,
								hint: [n[1] + 0.01, n[2], n[0]],
								r: i % 11 === 0 ? 1 : 0,
								t0: 1,
							});
						});
					},
				),
			{
				space: 'free',
				from: [h[0], h[1] - 0.012, h[2] - 0.085],
				addBones: [
					{ id: 'tail:0', at: [h[0], h[1] - 0.012, h[2] - 0.085], parent: H('C_Hips') },
					{ id: 'tail:1', at: add(c, [0, 0, -0.03]), parent: 'tail:0' },
				],
				springs: [{ bones: ['tail:0'], stiff: 0.9, drag: 0.3, grav: 0, what: 'tail' }],
			},
		);
	},
	shark: (J, o = {}) =>
		tailSet(J, o, {
			seg: HEAVY,
			stiff: 0.6,
			draw: (b, T) => {
				const Rf = T.core(
					b,
					[
						[0, 0.066],
						[0.12, 0.074],
						[0.34, 0.062],
						[0.64, 0.038],
						[0.86, 0.022],
						[1, 0.012],
					],
					(u, v) => (abs(u - 0.5) < 0.19 ? 1 : 0),
					{ nu: 40 },
				);
				const e = T.F[238];
				const s = [e[1].x, e[1].y, e[1].z];
				const t = e[3];
				const n = e[2];
				const P = (a, q, L) => add(add(T.at(0.93, 0, 0), [t.x, t.y, t.z], a * T.k), [n.x, n.y, n.z], q * T.k);
				T.span(0.86, 1, () => {
					const w = prof([
						[0, 0.024],
						[0.25, 0.04],
						[0.6, 0.027],
						[1, 0.0006],
					]);
					blade(b, [P(0, 0), P(0.07, 0.055), P(0.12, 0.13), P(0.15, 0.215)], s, {
						w: v => w(v) * T.f,
						cup: 0,
						th: 0.02 * T.f,
						nu: 14,
						nv: 28,
						r: 0,
						t0: 1,
					});
					blade(b, [P(0, 0), P(0.055, -0.045), P(0.09, -0.1), P(0.11, -0.15)], s, {
						w: v => w(v) * 0.88 * T.f,
						cup: 0,
						th: 0.018 * T.f,
						nu: 14,
						nv: 28,
						r: 0,
						t0: 1,
					});
				});
				const q = 0.36;
				const r = Rf(q) * T.f;
				const E = T.F[Math.round(q * 240)][1];
				T.span(q - 0.1, q + 0.2, () => {
					const w = prof([
						[0, 0.046],
						[0.4, 0.034],
						[0.8, 0.013],
						[1, 0.0006],
					]);
					blade(
						b,
						[T.at(q, 0, r * 0.5), T.at(q + 0.04, 0, r + 0.035 * T.k), T.at(q + 0.13, 0, r + 0.085 * T.k)],
						[E.x, E.y, E.z],
						{ w: v => w(v) * T.f, cup: 0, th: 0.018 * T.f, nu: 12, nv: 20, r: 0, t0: 1 },
					);
				});
			},
		}),
});

// how each kind of tail moves hz, damp, bend, grav: its springs
const beat = (t, every, at = 0) => {
	const p = ((t + at) % every) / 0.55;
	return p > 0 && p < 1 ? sin(p * Math.PI * 2) * (1 - p) : 0;
};
const wavy = (t, hz, ph) => sin(Math.PI * 2 * t * hz - ph);
const MOVES = {
	float: {
		hz: 1.7,
		damp: 0.95,
		bend: 0.32,
		wag: 0.55,
		turn: (t, u, n) => [(0.62 / n) * wavy(t, 0.21, u * 3.2), (0.3 / n) * wavy(t, 0.13, u * 2.2)],
	},
	brush: { wag: 1, turn: (t, u, n) => [(0.22 / n) * wavy(t, 0.19, u * 2.6), 0] },
	curl: {
		hz: 2.5,
		damp: 1,
		wag: 0.35,
		turn: (t, u, n) => {
			const tip = smooth(0.25, 1, u) * 1.9;
			const slow = 0.5 + 0.5 * wavy(t, 0.075, 0);
			return [((tip * 0.85) / n) * (slow - 0.35), ((tip * 0.75) / n) * wavy(t, 0.17, u * 2.4)];
		},
	},
	drag: {
		hz: 1.35,
		damp: 1.1,
		bend: 0.26,
		grav: 0.3,
		wag: 0.5,
		turn: (t, u, n) => [-0.1 / n, (0.62 / n) * wavy(t, 0.15, u * 2.8)],
	},
	bob: {
		hz: 4.2,
		damp: 0.66,
		bend: 0.42,
		wag: 0.25,
		turn: (t, u, n) => [(0.5 / n) * beat(t, 3.7), (0.22 / n) * beat(t, 3.7, 0.2)],
	},
	swish: {
		hz: 1.9,
		damp: 0.9,
		bend: 0.4,
		grav: 0.25,
		wag: 0.3,
		turn: (t, u, n) => [0, (1.5 / n) * beat(t * 0.55, 2.4, -u * 0.16)],
	},
	flick: { hz: 3.2, damp: 0.8, wag: 0.3, turn: (t, u, n) => [(-0.45 / n) * beat(t, 4.3, -u * 0.1), 0] },
};
const LIKE = {
	fox: 'float',
	raccoon: 'float',
	dipped: 'float',
	twotails: 'float',
	ninetails: 'float',
	wolf: 'brush',
	ragged: 'brush',
	cat: 'curl',
	lion: 'curl',
	tiger: 'curl',
	rat: 'curl',
	devil: 'curl',
	dragon: 'drag',
	shark: 'drag',
	snake: 'drag',
	puff: 'bob',
	bob: 'bob',
	horse: 'swish',
	squirrel: 'flick',
	bird: 'flick',
};

const HIPS = new WeakMap();
const hipNote = (av, dt) => {
	let s = HIPS.get(av);
	if (!s) HIPS.set(av, (s = { t: 0, y: null, r: 0, L: [] }));
	s.t += dt;
	const e = av.bones[H('C_Hips')].matrixWorld.elements;
	const R = av.root.matrixWorld.elements;
	const k = 1 / ((hypot(e[0], e[1], e[2]) || 1) * (hypot(R[0], R[1], R[2]) || 1));
	const y = (e[0] * R[8] + e[1] * R[9] + e[2] * R[10]) * k;
	const r = (e[0] * R[4] + e[1] * R[5] + e[2] * R[6]) * k;
	const q = 1 - Math.exp(-dt / 0.9);
	if (s.y === null) {
		s.y = y;
		s.r = r;
	}
	s.y += (y - s.y) * q;
	s.r += (r - s.r) * q;
	s.L.push([s.t, y - s.y, r - s.r]);
	while (s.L.length > 2 && s.L[0][0] < s.t - 1) s.L.shift();
};
const hipAt = (av, ago) => {
	const s = HIPS.get(av);
	const L = s?.L;
	if (!L?.length) return 0;
	const t = s.t - ago;
	for (let i = L.length - 1; i > 0; i--)
		if (L[i - 1][0] <= t) {
			const a = L[i - 1];
			const b = L[i];
			const f = clamp((t - a[0]) / (b[0] - a[0] || 1));
			return lerp(a[1], b[1], f) + 1.2 * lerp(a[2], b[2], f);
		}
	return L[0][1] + 1.2 * L[0][2];
};
const LEAD = { float: 3.0, brush: 3.4, curl: 3.6, drag: 4.4, swish: 3.8, bob: 0, flick: 1.4 };
const TQ = new THREE.Quaternion();
const TS = new THREE.Quaternion();
const SIDE = new V3(1, 0, 0);
const UPW = new V3(0, 1, 0);
// How far both thighs are up: 1 on a seat, 0 standing, and one knee alone never counts
const LEGA = new V3();
const LEGB = new V3();
const seated = av => {
	let s = 1;
	for (const q of ['L', 'R']) {
		const a = av.bones[H(q + '_UpperLeg')];
		const b = av.bones[H(q + '_LowerLeg')];
		if (!a || !b) return 0;
		LEGA.setFromMatrixPosition(a.matrixWorld);
		LEGB.setFromMatrixPosition(b.matrixWorld).sub(LEGA);
		s = Math.min(s, 1 - smooth(0.35, 0.75, -LEGB.y / (LEGB.length() || 1)));
	}
	return s;
};
// Two to nine of one kind from the same root, spread like a fan: the outer ones lower, all mirrored
const ALONE = /^(puff|bird|twotails|ninetails)$/;
const several = (f, k) =>
	ALONE.test(k)
		? f
		: (J, o = {}) => {
				const n = clamp(round(+o.many || 1), 1, 9);
				if (n < 2) return f(J, o);
				const A = [0, 0, 32, 42, 52, 62, 68, 74, 78, 82][n] * (1 + max(-0.9, one(o, 'apart')) * 0.7);
				const R = [];
				for (let i = 0; i < n; i++) {
					const e = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
					const y = e * A;
					R.push(
						...[]
							.concat(f(J, { ...o, _n: n, _i: i, _yaw: y || 0.001, _up: n > 2 ? (1 - abs(e)) * 26 : 0 }))
							.map(p => Object.assign(p, { fan: (y * PI) / 180 })),
					);
				}
				return R;
			};
export function livelyTails(tails) {
	for (const k in tails) {
		const M = MOVES[LIKE[k]];
		const lead = LEAD[LIKE[k]];
		const f = several(tails[k], k);
		if (!M) continue;
		tails[k] = (J, o) => {
			const r = f(J, o);
			for (const [i, p] of [].concat(r).entries())
				for (const s of p.springs || []) {
					if (s.what !== 'tail') continue;
					const n = max(1, (p.addBones || []).length - 1);
					const at = i * 1.7;
					Object.assign(
						s,
						{
							wag: M.wag,
							driveAll: 1,
							drive: (c, av, dt, am = 1) => {
								const st = (c.lively ||= { t: at + 2.3, rest: c.rest.clone() });
								st.t += dt;
								if (!i && !c.depth) hipNote(av, dt);
								const hp = (clamp(hipAt(av, 0.02 + (0.3 * c.depth) / n), -0.25, 0.25) * lead) / n;
								const [a, b] = M.turn(st.t, n > 1 ? c.depth / (n - 1) : 1, n);
								const w = min(1.2, am);
								const fan =
									p.fan && !c.depth
										? p.fan * 0.48 * (st.sit = lerp(seated(av), st.sit ?? seated(av), Math.exp(-dt / 0.18)))
										: 0;
								c.rest
									.copy(TS.setFromAxisAngle(UPW, (b - hp) * w + fan))
									.multiply(TQ.setFromAxisAngle(SIDE, a * w))
									.multiply(st.rest);
							},
						},
						M.hz ? { hz: M.hz } : {},
						M.damp ? { damp: M.damp } : {},
						M.bend ? { bend: M.bend } : {},
						M.grav ? { grav: M.grav } : {},
					);
				}
			return r;
		};
	}
	return tails;
}
livelyTails(CREATURE.tails);

const bagSide0 = y => {
	let w = 0;
	for (const p of ctx.list || [])
		if (/^(back|backpiece)$/.test(p.key) && p.kind === 'cloth' && !p.addBones?.length && (p.layer || 0) > 7)
			for (let i = 0; i < p.n * 3; i += 3)
				if (abs(p.pos[i + 1] - y) < 0.06 && p.pos[i + 2] < -0.02) w = max(w, abs(p.pos[i]));
	return w;
};
const bagSide = y => {
	const v = bagSide0(y);
	ctx.reads?.push([() => bagSide0(y), v]);
	return v;
};
const PLACE = {
	// root, outward direction, up direction, scale, joint they hang from
	back: J => {
		const c = J[H('C_UpperChest')];
		const n = J[H('C_Neck')];
		const y = lerp(c[1], n[1], 0.3);
		const bag = bagSide(y);
		const x = bag > 0.05 ? min(0.142, bag + 0.014) : 0.07;
		return {
			r: [
				x,
				y,
				c[2] -
					max(bag > 0.05 ? 0.112 : 0.126, 0.07 + over([x, y, c[2] - 0.07], [0, 0, -1], /^(?!back)/) + 0.004),
			],
			s: nrm([0.72, 0.1, -0.68]),
			u: nrm([-0.04, 1, 0.24]),
			k: 1,
			L: H('C_UpperChest'),
			R: H('C_UpperChest'),
		};
	},
	hips: J => {
		const h = J[H('L_UpperLeg')];
		const c = [h[0] * 0.55, h[1] + 0.04, h[2]];
		const d = nrm([0.62, 0, -0.78]);
		const o = max(0.09, over(c, d, /./, 0.04, 0.2) + 0.003);
		return {
			r: add(c, d, o),
			s: nrm([0.5, -0.26, -0.83]),
			u: nrm([0.3, 0.94, -0.1]),
			k: 0.62,
			L: H('C_Hips'),
			R: H('C_Hips'),
		};
	},
	calves: J => {
		const a = J[H('L_LowerLeg')];
		const f = J[H('L_Foot')];
		const c = [0, 1, 2].map(i => lerp(a[i], f[i], 0.34));
		const d = nrm([0.88, 0, -0.47]);
		const o = max(0.044, over(c, d, /^(legs|warmers|shoes)$/, 0.035, 0.13) + 0.002);
		return {
			r: add(c, d, o),
			s: nrm([0.88, -0.24, -0.4]),
			u: nrm([0.32, 0.94, -0.08]),
			k: 0.48,
			L: H('L_LowerLeg'),
			R: H('R_LowerLeg'),
		};
	},
};

const DM = new M4();
const DP = new V3();
const UP3 = new V3(0, 1, 0);
const DQ = new THREE.Quaternion();
const DR = new THREE.Quaternion();
const FWD = new V3(0, 0, 1);
const DN = new V3();
const shut =
	(m, fold = 1, N = [0, 0, 1], close = 0) =>
	(c, av, dt) => {
		const st = (c.shut ||= { k: 0, rest: c.rest.clone() });
		const s = m > 0 ? 'L' : 'R';
		DM.copy(av.bones[H('C_UpperChest')].matrixWorld).invert();
		let b = 0;
		for (const [n, z0, z1] of [
			['_LowerArm', 0.05, 0.16],
			['_Hand', 0.12, 0.3],
		]) {
			const q = av.bones[H(s + n)];
			if (!q) continue;
			DP.setFromMatrixPosition(q.matrixWorld).applyMatrix4(DM);
			b = max(b, smooth(z0, z1, -DP.z) * smooth(-0.5, -0.36, DP.y));
		}
		st.k += (b - st.k) * (1 - Math.exp(-dt * (b > st.k ? 6 : 0.5)));

		const hips = av.bones[H('C_Hips')];
		const R = av.root.matrixWorld.elements;
		const s1 = hypot(R[4], R[5], R[6]) || 1;
		const y = (hips.matrixWorld.elements[13] - R[13]) / s1;
		const vy = st.y === undefined || !(dt > 0) ? 0 : abs(y - st.y) / dt;
		st.y = y;
		const open = max(smooth(0.05, 0.15, y - av.J[H('C_Hips')][1]), smooth(0.5, 1.25, vy));
		st.f =
			st.f === undefined ? 1 : st.f + (1 - open - st.f) * (1 - Math.exp(-dt * (1 - open < st.f ? 11 : 1.7)));
		const F = st.f * fold;
		if (c.depth) {
			if (c.depth === 1 && !close)
				c.rest.copy(DQ.setFromAxisAngle(DN.set(N[0], N[1] * m, N[2] * m), -1.25 * F)).multiply(st.rest);
			return;
		}
		c.rest
			.copy(DQ.setFromAxisAngle(UP3, m * (0.84 * st.k + (1 - st.k) * (close ? 0.6 * F : -0.42 * F))))
			.multiply(DR.setFromAxisAngle(FWD, -m * 0.1 * F))
			.multiply(st.rest);
	};
function wingSet(J, o, wrist, fn, more = {}) {
	const parts = (Array.isArray(o.at) ? o.at : [o.at || 'back']).map(at => {
		const q = (PLACE[at] || PLACE.back)(J);
		if (at === 'back' && o.caped) q.r[2] -= 0.022;
		/* room for the cape, which is not built yet */ const k = q.k * (1 + one(o, 'size') * 0.45);
		const dr = one(o, 'droop') * 0.9;
		const u0 = v3(q.u);
		const s0 = v3(q.s);
		u0.addScaledVector(s0, -u0.dot(s0)).normalize();
		const S = s0.clone().multiplyScalar(cos(dr)).addScaledVector(u0, -sin(dr));
		const U = u0.clone().multiplyScalar(cos(dr)).addScaledVector(s0, sin(dr));
		const N = new V3().crossVectors(S, U);
		const a3 = v => [v.x, v.y, v.z];
		const P = (x, y, z = 0) =>
			a3(
				v3(q.r)
					.addScaledVector(S, x * k)
					.addScaledVector(U, y * k)
					.addScaledVector(N, z * k),
			);
		const D = a =>
			a3(
				S.clone()
					.multiplyScalar(cos((a * PI) / 180))
					.addScaledVector(U, sin((a * PI) / 180)),
			);
		const key = 'wings';
		const tag = key + ':' + at;
		const js = [[0, 0], wrist, [wrist[0] * 2.1, wrist[1] * 1.5]];
		const bones = [];
		const ids = [q.L, q.R];
		for (const [m, T] of [
			[1, 'L'],
			[-1, 'R'],
		])
			js.forEach(([x, y], i) => {
				const p = P(x, y);
				const id = `${tag}${T}${i}`;
				bones.push({ id, at: [p[0] * m, p[1], p[2]], parent: i ? `${tag}${T}${i - 1}` : q[T] });
				if (i < 2) ids.push(id);
			});
		const w0 = hypot(...wrist) * k;
		return piece(
			key,
			ids,
			b =>
				pair(b, m =>
					b.skin(
						(x, y, z) => {
							const d = v3([abs(x) - q.r[0], y - q.r[1], z - q.r[2]]);
							const t = (d.dot(S) * wrist[0] + d.dot(U) * wrist[1]) / hypot(...wrist) / w0;
							const f = m > 0 ? 2 : 4;
							const g = smooth(0.45, 1.25, t);
							return g > 0 ? [f, 1 - g, f + 1, g] : [f, 1];
						},
						() =>
							fn(
								b,
								P,
								D,
								a3(N),
								k,
								1 + one(o, 'len') * 0.5,
								1 + one(o, 'fat') * 0.4,
								at === 'back' && o.caped ? 1 : 0,
							),
					),
				),
			{
				addBones: bones,
				springs:
					at === 'back'
						? [
								['L', 1],
								['R', -1],
							].map(([T, m]) => ({
								bones: [tag + T + '0'],
								stiff: more.stiff ?? 0.45,
								drag: 0.4,
								grav: 0,
								what: 'wing',
								driveAll: 1,
								drive: shut(m, more.fold, a3(N), more.close),
							}))
						: [{ bones: [tag + 'L1', tag + 'R1'], stiff: 1, drag: 0.4, grav: 0, what: 'wing' }],
			},
		);
	});
	return parts.length === 1 ? parts[0] : parts;
}
Object.assign(CREATURE.wings, {
	feather: (J, o = {}) =>
		wingSet(J, o, [0.175, 0.165], (b, P, D, N, k, l, f, cp) => {
			const arm = curve([
				[0, 0, 0],
				[0.085, 0.12, 0],
				[0.18, 0.168, 0],
				[0.262, 0.132, 0],
			]);
			const A = t => arm.getPointAt(clamp(t));
			const row = (n, a0, a1, L0, L1, w, z, r, t0, s0, s1) => {
				for (let i = 0; i < n; i++) {
					const t = i / (n - 1);
					const p = A(lerp(s0, s1, t));
					const a = lerp(a0, a1, t ** 0.9);
					const L = lerp(L0, L1, t ** 0.8) * (1 + 0.05 * sin(i * 2.1));
					feather(
						b,
						P(p.x, p.y, z + (i % 2 ? 0.0045 : -0.0045)),
						D(a),
						L * k * l,
						w * k * f * lerp(1, 1.1, t),
						N,
						{ r, sag: 0.06, bow: 0, cup: 0, fat: 0.44, t0, t1: 1 - t0, nu: 6, nv: 13 },
					);
				}
			};
			row(9, cp ? -50 : -84, 14, 0.205, 0.43, 0.037, 0, 0, 0, 0.1, 1);
			for (const z of [0.0135, -0.0135]) row(7, cp ? -52 : -86, 4, 0.13, 0.25, 0.037, z, 1, 0.12, 0.06, 0.98);
			for (const z of [0.0215, -0.0215])
				row(7, cp ? -54 : -88, 0, 0.092, 0.14, 0.036, z, 0, 0.35, 0.02, 0.97);
			b.tube(
				[
					P(-0.085, -0.055, 0),
					P(-0.015, -0.01, 0.003),
					P(0.045, 0.075, 0.006),
					P(0.11, 0.142, 0.006),
					P(0.185, 0.17, 0.004),
					P(0.262, 0.134, 0.002),
					P(0.292, 0.108, 0),
				],
				t =>
					max(
						0.0006,
						prof([
							[0, 0.014],
							[0.35, 0.028],
							[0.7, 0.026],
							[0.9, 0.016],
							[1, 0.001],
						])(t) *
							k *
							f,
					),
				{
					rb: t =>
						max(
							0.0006,
							prof([
								[0, 0.014],
								[0.35, 0.025],
								[0.7, 0.023],
								[0.9, 0.014],
								[1, 0.001],
							])(t) *
								k *
								f,
						),
					nu: 16,
					nv: 32,
					col: (u, v) => C(0, 1),
				},
			);
		}),
	bat: (J, o = {}) =>
		wingSet(
			J,
			o,
			[0.15, 0.185],
			(b, P, D, N, k, l, f) => {
				const E = [0.15, 0.185];
				const tips = [
					[0.5, 0.25],
					[0.485, 0.02],
					[0.35, -0.14],
					[0.185, -0.185],
					[0.012, -0.15],
				].map(([x, y]) => [E[0] + (x - E[0]) * l, E[1] + (y - E[1]) * l]);
				const bow = (T, v) => {
					const x = lerp(E[0], T[0], v);
					const y = lerp(E[1], T[1], v);
					const dx = T[0] - E[0];
					const dy = T[1] - E[1];
					const q = 0.1 * sin(v * PI);
					return [x - dy * q, y + dx * q];
				};
				const FR = tips.map(
					(T, i) => v => (i === 4 ? [lerp(E[0], T[0], v), lerp(E[1], T[1], v)] : bow(T, v)),
				);
				b.shell(
					(u, v) => {
						const g = u * 4;
						const i = min(3, Math.floor(g));
						const t = g - i;
						const sc = 1 - 0.2 * sin(t * PI) * v;
						const A = FR[i](v * sc);
						const B = FR[i + 1](v * sc);
						return P(lerp(A[0], B[0], t), lerp(A[1], B[1], t), 0.02 * sin(t * PI) * v);
					},
					48,
					22,
					0.0045 * k,
					{ raw: 1, col: (u, v) => C(1, 0.25 + v) },
				);
				b.tube(
					[P(-0.085, -0.05), P(-0.015, -0.012), P(0.03, 0.08), P(0.085, 0.15), P(E[0], E[1])],
					[0.016 * k * f, 0.021 * k * f, 0.018 * k * f, 0.016 * k * f, 0.015 * k * f],
					{ nu: 14, nv: 24, col: C(0, 1) },
				);
				tips.slice(0, 4).forEach((T, i) =>
					b.tube(
						[0, 0.33, 0.66, 1.03].map(v => P(...FR[i](v))),
						t => lerp(0.0125, 0.0012, t) * k * f,
						{ nu: 10, nv: 26, col: C(0, 1) },
					),
				);
				b.tube(
					[P(E[0] - 0.004, E[1] - 0.004), P(E[0] + 0.004, E[1] + 0.04), P(E[0] + 0.034, E[1] + 0.072)],
					t => max(0.0006, lerp(0.014, 0.0004, t) * k * f),
					{ nu: 12, nv: 16, col: C(2, 1) },
				);
			},
			{ fold: 0.62 },
		),
	fairy: (J, o = {}) =>
		wingSet(
			J,
			o,
			[0.18, 0.15],
			(b, P, D, N, k, l, f, cp) => {
				const w = (a, L, W, z) => {
					const d = D(a);
					const p = P(-0.03, -0.012, z);
					const W0 = prof([
						[0, 0.06],
						[0.2, 0.42],
						[0.55, 1],
						[0.82, 0.82],
						[0.95, 0.42],
						[1, 0.01],
					]);
					const at = t => add(add(p, d, L * k * l * t), N, 0.035 * k * sin(t * PI * 0.8));
					blade(b, [at(0), at(0.33), at(0.66), at(1)], N, {
						w: v => max(0.0006, W0(v) * W * k * f),
						cup: -0.12,
						th: 0.007 * k,
						nu: 22,
						nv: 40,
						r: (a, v) =>
							a < 0.09 || a > 0.91 || v > 0.95
								? 0
								: abs(a - 0.5) < 0.022 || (abs(abs(a - 0.5) - 0.22) < 0.018 && v > 0.25)
									? 2
									: 1,
					});
				};
				w(44, 0.46, 0.105, 0);
				w(4, 0.34, 0.08, -0.006);
				w(cp ? -14 : -36, 0.225, 0.06, -0.012);
			},
			{ stiff: 0.4, fold: 0.55, close: 1 },
		),
});
export {
	tailbone,
	tailOut,
	piece,
	over,
	pair,
	one,
	curve,
	blade,
	lock,
	nrm,
	crs,
	chainAt,
	HC,
	earSet,
	droopy,
	tailSet,
	tipFrom,
	EDGE,
};
// Colours that suit each part out of the box; the creator can swap any of them
export const COATS = {
	ears: {
		cat: 'fur',
		wolf: 'fur',
		fox: 'fur',
		raccoon: 'fur',
		bear: 'fur',
		bunny: 'fur',
		floppy: 'fur',
		elf: 'skin',
		fin: 'horn',
		feather: 'fur',
	},
	horns: {
		small: 'horn',
		curved: 'horn',
		ram: 'horn',
		swept: 'horn',
		long: 'horn',
		unicorn: 'horn',
		antlers: 'horn',
		crescent: 'glow',
		bull: 'horn',
		spikes: 'horn',
	},
	tails: {
		cat: 'fur',
		lion: 'fur',
		wolf: 'fur',
		fox: 'fur',
		raccoon: 'fur',
		dragon: 'horn',
		devil: 'horn',
		puff: 'fur',
		shark: 'horn',
	},
	wings: { feather: 'fur', bat: 'horn', fairy: 'glow' },
	extras: { halo: 'glow', antennae: 'horn' },
};
