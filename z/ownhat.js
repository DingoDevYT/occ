// Hats people measure out themselves: a crown, a brim, a band
import { solid } from './gear.js';
import { REGIONS } from './shade.js';
import { frame, hatFit } from './face.js';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import * as THREE from 'three';
const { sin, cos, abs, max, min, hypot, sqrt, atan2, PI } = Math;
const TAU = PI * 2;
const DOME = { x: 0.121, y: 0.131, z: 0.131 };
const one = (o, k) => +o[k] || 0;
const R = i => [i, 0, 0];
const wrapA = a => atan2(sin(a), cos(a));
// What a new hat starts from. Whatever is not named is at rest
export const REST = {
	hgt: 0,
	top: 0,
	wide: 0,
	puff: 0,
	dent: 0,
	flop: 0,
	lean: 0,
	back: 0,
	low: 0,
	face: 0,
	tilt: 0,
	nod: 0,
	bf: 0,
	bs: 0,
	bb: 0,
	uf: 0,
	us: 0,
	ub: 0,
	folds: 0,
	fold: 0,
	cut: 0,
	band: 0,
};
export const STARTS = {
	cap: ['Cap', { hgt: 0.02, bf: 0.42, uf: -0.12, band: 0.12 }],
	round: ['Round', { hgt: 0.04, puff: 0.1, bf: 0.14, bs: 0.14, bb: 0.14, uf: 1, us: 1, ub: 1 }],
	tall: ['Tall', { hgt: 0.42, top: 0.9, wide: 0.05, bf: 0.24, bs: 0.26, bb: 0.24, us: 0.22, band: 0.4 }],
	wide: [
		'Wide brim',
		{ hgt: 0.16, top: 0.45, wide: -0.12, bf: 0.72, bs: 0.72, bb: 0.72, uf: -0.1, ub: -0.1, band: 0.3 },
	],
	folded: ['Folded in three', { hgt: 0.06, bf: 0.55, bs: 0.55, bb: 0.55, folds: 3, fold: 0.8, band: 0.15 }],
	hood: ['Hood', { hgt: 0.06, low: 0.85, puff: 0.06, back: 0.25, flop: 0.15 }],
};
const val = o => {
	const q = {};
	for (const k in REST) q[k] = k === 'folds' ? Math.round(one(o, k)) : one(o, k);
	return q;
};
// Height of the lower edge over the middle of the skull, th 0 = front
export function edgeOf(o) {
	const q = val(o);
	const a0 = lerp(0.86, 1.42, clamp(q.face * 0.5 + 0.5));
	const low = clamp(q.low, 0, 1);
	return th => {
		const a = abs(wrapA(th));
		const y = lerp(
			lerp(-0.036, 0.026, 0.5 + 0.5 * cos(th)),
			lerp(0.072, -0.108, smooth(a0 - 0.16, a0 + 0.16, a)),
			low,
		);
		return clamp(y + q.tilt * 0.045 * sin(th) - q.nod * 0.04 * cos(th), -0.11, 0.078);
	};
}
export const pressOf = o => ({ y0: edgeOf(o), r: { x: DOME.x, y: DOME.y, z: DOME.z }, k: 0.955 });

export function hatShape(o) {
	const q = val(o);
	const edge = edgeOf(o);
	const Ht = 0.146 + 0.3 * clamp(q.hgt, 0, 1);
	const e = q.top < 0 ? lerp(2.3, 1.02, -q.top) : lerp(2.3, 16, q.top ** 1.6);
	const wide = q.wide < 0 ? lerp(1, 0.42, -q.wide) : lerp(1, 1.75, q.wide);
	const dl = hypot(q.lean, q.back);
	const dir = dl > 0.02 ? [q.lean / dl, -q.back / dl] : [0, -1];
	const fall = clamp(q.flop, 0, 1) * 2.75;
	// the middle line of the crown: upright to a third of its height, then it bends over
	const N = 40;
	const line = [[0, 0, 0]];
	for (let i = 1; i <= N; i++) {
		const t = (i - 0.5) / N;
		const a = fall * smooth(0.18, 1, t);
		const s = Ht / N;
		const p = line[i - 1];
		line.push([p[0] + sin(a) * s, p[1] + cos(a) * s, fall * smooth(0.18, 1, i / N)]);
	}
	const mid = t => {
		const x = clamp(t) * N;
		const i = min(N - 1, Math.floor(x));
		const f = x - i;
		return [0, 1, 2].map(c => lerp(line[i][c], line[i + 1][c], f));
	};
	const clear = (p, room) => {
		const r = [DOME.x + room, DOME.y + room, DOME.z + room];
		const l = hypot(p[0] / r[0], max(0, p[1]) / r[1], p[2] / r[2]);
		return l >= 1
			? p
			: l < 0.02
				? [p[0], r[1], p[2]]
				: p[1] > 0
					? p.map(v => v / l)
					: [p[0] / l, p[1], p[2] / l];
	}; // nothing of the hat goes into the head
	const skirt = y => (y < 0 ? 1 + 0.1 * smooth(0, -0.1, y) * clamp(q.low, 0, 1) : 1);
	const crown = (th, v, off = 0) => {
		const y0 = edge(th);
		const w = v ** (y0 < -0.02 ? 0.82 : 1);
		const y = lerp(y0, Ht, w);
		if (y <= 0.004) {
			const k = skirt(y);
			return clear([sin(th) * (DOME.x * k + off), y, cos(th) * (DOME.z * k + off)], 0.003 + off);
		}
		const t = clamp(y / Ht);
		const cap = max(0, 1 - t ** e) ** (1 / e);
		const k = lerp(1, wide, smooth(0.02, 0.92, t)) * cap * (1 + q.puff * 0.75 * bump(t, 0.46, 0.34));
		const m = mid(t);
		const x = sin(th) * (DOME.x * k + off);
		const z = cos(th) * (DOME.z * k + off);
		const s = x * dir[0] + z * dir[1];
		const c = cos(m[2]);
		const n = sin(m[2]); // the ring at this height, turned with the middle line
		let p = [
			x + dir[0] * (m[0] + s * (c - 1)),
			m[1] - s * n + off * smooth(0.8, 1, t),
			z + dir[1] * (m[0] + s * (c - 1)),
		];
		if (q.dent > 0) {
			const d = q.dent * smooth(0.55, 0.95, t);
			p[1] -= d * 0.062 * Math.exp(-((x / 0.03) ** 2)) * (1 - 0.35 * smooth(0, 0.1, abs(z)));
			p[0] *= 1 - d * 0.3 * smooth(0.02, 0.1, z) * smooth(0.4, 0.8, t);
		}
		return clear(p, 0.003 + off);
	};
	const mixed = (f, s, b) => th => {
		const c = cos(th);
		return (c > 0 ? f : b) * c * c + s * (1 - c * c);
	};
	const W = mixed(q.bf, q.bs, q.bb);
	const U = mixed(q.uf, q.us, q.ub);
	const len = th => 0.215 * max(0, W(th)) * (1 - clamp(q.cut, 0, 1) * bump(wrapA(th), 0, 0.3) * 0.85);
	const up = th => {
		const a = U(th) * 2.75;
		if (!q.folds || !q.fold) return a;
		const corner = abs(cos((q.folds * th) / 2)) ** 1.6;
		return lerp(a + clamp(q.fold, 0, 1) * 1.75, a, corner);
	};
	const hasBrim = max(q.bf, q.bs, q.bb) > 0.02;
	const brim = (th, v) => {
		const p = crown(th, 0.004);
		const L = len(th) * v;
		const A = up(th);
		const S = 12;
		const r0 = hypot(p[0], p[2]) || 1;
		let x = 0;
		let y = 0;
		const roll = abs(A) > 1.9 ? 1 : 0;
		for (let i = 0; i < S; i++) {
			const s = ((i + 0.5) / S) * v;
			const a = A * (roll ? s : smooth(0, 0.42, s));
			x += (cos(a) * L) / S;
			y += (sin(a) * L) / S;
		}
		const k = 1 + (0.004 + max(x, -0.001 + 0 * y)) / r0;
		return clear([p[0] * k, p[1] + 0.003 + y, p[2] * k], 0.006);
	};
	return { q, Ht, edge, crown, brim, hasBrim, len, up };
}
const SEAM = u => TAU * u + PI; /* the seam of every ring lies at the back */
// Four places to pull: the tip of the crown, and the brim in front, at the right side and behind
export const HATDOTS = [0, 1, 2, 3];
export const HATNAMES = [
	'Pull the top of the hat',
	'Pull the hat in front',
	'Pull the side of the hat',
	'Pull the hat behind',
];
const PULL = [
	['hgt', 'flop', 'lean', 'back'],
	['bf', 'uf'],
	['bs', 'us'],
	['bb', 'ub'],
];
const AT = [0, 0, -PI / 2, PI];
const spot = (S, k) => (k ? (S.hasBrim ? S.brim(AT[k], 1) : S.crown(AT[k], 0.03, 0.004)) : S.crown(0, 1));
const ground = (o, h) => {
	const F = frame(h.av.B);
	const [k, ky] = h.av.list.find(p => p.hatFit)?.hatFit || [1, 1];
	const g = 1 + one(o, 'size') * 0.1;
	const a = [k * g, ky * g, k * g];
	const z = F.c[2] - 0.006;
	return {
		a,
		out: p => [p[0] * a[0], F.c[1] + p[1] * a[1], z + p[2] * a[2]],
		into: q => [q[0] / a[0], (q[1] - F.c[1]) / a[1], (q[2] - z) / a[2]],
	};
};
export const hatLine = (o, h) => {
	const S = hatShape(o);
	const G = ground(o, h);
	return HATDOTS.map(k => G.out(spot(S, k)));
};
// what is drawn while a finger pulls: over the crown from side to side, and round the brim
export const hatOutline = (o, h) => {
	const S = hatShape(o);
	const G = ground(o, h);
	const P = [];
	for (let i = 0; i <= 12; i++) P.push(S.crown(-PI / 2, i / 12));
	for (let i = 12; i >= 0; i--) P.push(S.crown(PI / 2, i / 12));
	if (S.hasBrim) for (let i = 0; i <= 48; i++) P.push(S.brim(PI / 2 + (i / 48) * TAU, 1));
	return P.map(G.out);
};
// seen: where a point is on the screen, because a finger only says that much
export function bendHat(o, k, to, h, seen) {
	const G = ground(o, h);
	const T = seen(to);
	const keys = PULL[k];
	const lo = n => (/^(hgt|flop|bf|bs|bb)$/.test(n) ? 0 : -1);
	const start = keys.map(n => one(o, n));
	let B = [...start];
	const cost = C => {
		const q = { ...o };
		keys.forEach((n, i) => {
			q[n] = C[i];
		});
		const p = seen(G.out(spot(hatShape(q), k)));
		return (
			(p[0] - T[0]) ** 2 +
			(p[1] - T[1]) ** 2 +
			C.reduce((a, v, i) => a + (v - start[i]) ** 2, 0) * (k ? 4 : 25)
		);
	};
	let best = cost(B);
	if (k)
		for (let u = 0; u <= 10; u++)
			for (let v = -5; v <= 5; v++) {
				const C = [u / 10, v / 5];
				const m = cost(C);
				if (m < best) {
					best = m;
					B = C;
				}
			}
	else
		for (const f of [0, 0.3, 0.6, 1])
			for (const l of [-1, 0, 1])
				for (const b of [-1, 0, 1])
					for (const g of [0, 0.3, 0.6, 1]) {
						const C = [g, f, l, b];
						const m = cost(C);
						if (m < best) {
							best = m;
							B = C;
						}
					}
	for (let step = 0.2; step > 0.004; step *= 0.6)
		for (let turn = 0; turn < 6; turn++) {
			let better = false;
			for (let i = 0; i < keys.length; i++)
				for (const d of [1, -1]) {
					const C = [...B];
					C[i] = clamp(B[i] + d * step, lo(keys[i]), 1);
					const m = cost(C);
					if (m < best - 1e-12) {
						best = m;
						B = C;
						better = true;
					}
				}
			if (!better) break;
		}
	const r = { ...o, from: '' };
	keys.forEach((n, i) => {
		r[n] = Math.round(B[i] * 1000) / 1000;
	});
	return r;
}
export function makeOwnHat(J, B, o = {}) {
	const F = frame(B);
	const [k, ky] = hatFit(ctx.list, F);
	const size = 1 + one(o, 'size') * 0.1;
	const S = hatShape(o);
	const put = p => [F.c[0] + p[0], F.c[1] + p[1], F.c[2] - 0.006 + p[2]];
	const m = new THREE.Matrix4().compose(
		new THREE.Vector3(0, F.c[1] * (1 - ky * size), (F.c[2] - 0.006) * (1 - k * size)),
		new THREE.Quaternion(),
		new THREE.Vector3(k * size, ky * size, k * size),
	);
	const tallN = 20 + Math.round(S.q.hgt * 26 + S.q.flop * 10 + S.q.low * 12);
	const S1 = { raw: 1, soft: 1 };
	const p = solid(
		'hatown',
		'cloth',
		[H('C_Head')],
		b =>
			b.in(m, () => {
				b.shell((u, v) => put(S.crown(SEAM(u), v)), 64, tallN, 0.0034, {
					...S1,
					wrap: 1,
					col: (u, v, x, y, z, back) => R(back ? 3 : 0),
				});
				if (S.hasBrim)
					b.shell((u, v) => put(S.brim(SEAM(u), v)), 84, 12, 0.004, {
						...S1,
						wrap: 1,
						col: (u, v, x, y, z, back) => R(back ? 3 : v > 0.95 ? 1 : 0),
					});
				if (S.q.band > 0.02) {
					const hb = S.q.band * 0.075;
					const y1 = v => clamp((v * hb + 0.004) / (S.Ht - S.edge(0)));
					b.grid(
						(u, v) => {
							const q = TAU * v;
							const w = 0.5 - 0.5 * cos(q);
							return put(
								S.crown(
									SEAM(u),
									y1(v < 0.5 ? v * 2 : 2 - v * 2),
									v < 0.5 ? 0.0052 * smooth(0, 0.12, min(v * 2, 1 - v * 2)) + 0.0006 : 0.0006 * w,
								),
							);
						},
						64,
						14,
						{ ...S1, col: R(1) },
					);
				}
			}),
		{
			space: 'head',
			look: {
				key: 'hatown',
				design: REGIONS({ gl: [0, 0, 0.4, 0], me: [0, 1], em: [1, 0], rib: [0, 0, 0] }),
			},
		},
	);
	p.hatFit = [k, ky];
	return p;
}
