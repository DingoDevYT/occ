// Horns people measure out themselves: a line with three bends, a thickness, a cross-section, ridges
import * as THREE from 'three';
import { CREATURE, COATS, HC, piece, pair, one, curve } from './creature.js';
import { H, clamp, lerp, smooth } from './avatar.js';
const { sin, cos, PI, max, sqrt, hypot } = Math;
const V3 = THREE.Vector3;
const N = 6;
const BEND = 85;
const DEG = PI / 180;
const upto = (v, lo, mid, hi) => (v < 0 ? lerp(mid, lo, -v) : lerp(mid, hi, v));
export const HORNDOTS = [2, 4, 6];

export function hornLine(o) {
	const az = lerp(18, 96, clamp(one(o, 'at') * 0.5 + 0.5)) * DEG;
	const el = lerp(18, 68, clamp(one(o, 'up') * 0.5 + 0.5)) * DEG;
	const k = 1 + one(o, 'size') * 0.45;
	const L = (0.25 * k * (1 + one(o, 'len') * 0.7)) / N;
	let p = [sin(az) * cos(el) * 0.108, sin(el) * 0.118, cos(az) * cos(el) * 0.114];
	const P = [p];
	let up = 62;
	let side = 24;
	for (let i = 0; i < N; i++) {
		const j = (i >> 1) + 1;
		const a = (up + one(o, 'u' + j) * BEND * (j === 1 ? 0.8 : 1)) * DEG;
		const b = (side + one(o, 's' + j) * BEND) * DEG;
		p = [p[0] + sin(b) * cos(a) * L + (i ? 0 : 0.002), p[1] + sin(a) * L, p[2] + cos(b) * cos(a) * L * -0.55];
		P.push(p);
	}
	return P;
}
export function ownHorn(J, o = {}) {
	const c = HC(J);
	const k = (1 + one(o, 'size') * 0.45) * (1 + one(o, 'fat') * 0.5);
	const a = upto(one(o, 'base'), 0.008, 0.021, 0.046) * k;
	const m = upto(one(o, 'mid'), 0.004, 0.014, 0.034) * k;
	const e = upto(one(o, 'end'), 0.001, 0.005, 0.02) * k;
	const flat = clamp(o.flat ?? 0);
	const face = (one(o, 'turn') * PI) / 2;
	const deep = clamp(o.ridge ?? 0) * 0.22;
	const rings = Math.round(o.rings ?? 8);
	const kind = o.tipk || 'point';
	const side = Math.round(one(o, 'one'));
	const R = v =>
		(v < 0.5 ? lerp(a, m, smooth(0, 1, v * 2)) : lerp(m, e, smooth(0, 1, (v - 0.5) * 2))) *
		(kind === 'round'
			? sqrt(max(0.0004, 1 - max(0, (v - 0.92) / 0.08) ** 2))
			: kind === 'point'
				? max(0.02, 1 - max(0, (v - 0.72) / 0.28) ** 1.3)
				: 1);
	const wave = v => 1 - deep * (0.5 - 0.5 * cos(v * rings * PI * 2)) * smooth(0, 0.06, v) * smooth(1, 0.8, v);
	const cross = u => {
		const t = u * PI * 2 + face;
		return 1 / hypot(cos(t) / (1 + flat * 0.5), sin(t) / (1 - flat * 0.72));
	};
	return piece(
		'horns',
		[H('C_Head')],
		b =>
			b.skin(
				() => [0, 1],
				() =>
					pair(b, s => {
						if (side && side !== s) return;
						const P = hornLine(o).map(p => [c[0] + p[0], c[1] + p[1], c[2] + p[2]]);
						const draw = (Q, r, t0) =>
							b.tube(Q, r, {
								nu: 22,
								nv: 60,
								f: (u, v) => cross(u) * wave(t0 + v * (1 - t0)),
								hint: [0, 0, 1],
								col: (u, v) => [t0 + v * (1 - t0) > 0.66 ? 1 / 8 : 0, t0 + v * (1 - t0), 0],
							});
						draw(P, v => max(0.0005, R(v)), 0);
						if (kind === 'fork') {
							const cv = curve(P);
							const q = cv.getPointAt(0.68);
							const t = cv.getTangentAt(0.68).normalize();
							const out = new V3(1, 0.35, 0).addScaledVector(t, -t.dot(new V3(1, 0.35, 0))).normalize();
							const at = (x, y) => [
								q.x + t.x * x + out.x * y,
								q.y + t.y * x + out.y * y,
								q.z + t.z * x + out.z * y,
							];
							const l = 0.075 * (1 + one(o, 'len') * 0.5);
							draw(
								[at(-0.004, 0), at(l * 0.35, l * 0.22), at(l * 0.75, l * 0.58), at(l, l)],
								v => max(0.0005, R(0.68) * 0.8 * (1 - v ** 1.4)),
								0.68,
							);
						}
					}),
			),
		{ space: 'head' },
	);
}
CREATURE.horns.own = (J, o) => Object.assign(ownHorn(J, o), { along: 1 });
COATS.horns.own = 'horn';

export const bendHorn = (o, k, to) => bendLine(hornLine, HORNDOTS, o, k, to);
export function bendLine(line, dots, o, k, to) {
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
		const p = line(put(B))[dots[k]];
		return (p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2 + (p[2] - to[2]) ** 2;
	};
	let B = start.map(b => [...b]);
	for (let first = k; first >= 0; first--) {
		const cost = C =>
			far(C) +
			(first < k
				? C.reduce((a, b, j) => a + (j < k ? (b[0] - start[j][0]) ** 2 + (b[1] - start[j][1]) ** 2 : 0), 0) *
					2e-6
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
						if (m < best - 1e-12) {
							best = m;
							B = C;
							better = true;
						}
					}
				if (!better) break;
			}
		if (far(B) < 0.002 ** 2) break;
	}
	return put(B.map(b => b.map(v => Math.round(v * 1000) / 1000)));
}
