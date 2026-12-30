// Ears people measure out themselves: a line with three bends and a leaf along it
import { CREATURE, COATS, earSet, blade, lock, one } from './creature.js';
import { clamp, lerp, smooth } from './avatar.js';
import { bendLine } from './ownhorn.js';
const { sin, cos, PI, max, sqrt, abs } = Math;
const N = 6;
const BEND = 85;
const DEG = PI / 180;
const C = (r, t = 1) => [r / 8 + 0.001, clamp(t), 0];
const upto = (v, lo, mid, hi) => (v < 0 ? lerp(mid, lo, -v) : lerp(mid, hi, v));
export const EARDOTS = [2, 4, 6];
// the line of the left ear from the middle of the head, in metres: six equal pieces, two for each bend
export function earLine(o, k = 1 + one(o, 'size') * 0.42) {
	const az = lerp(12, 100, clamp(one(o, 'at') * 0.5 + 0.5)) * DEG;
	const el = lerp(4, 74, clamp(one(o, 'up') * 0.5 + 0.5)) * DEG;
	const fb = one(o, 'back') * -0.045;
	const L = (0.155 * k * (1 + one(o, 'len') * 0.8)) / N;
	let p = [sin(az) * cos(el) * 0.1, sin(el) * 0.112, 0.02 * cos(az) * cos(el) + fb];
	const P = [p];
	for (let i = 0; i < N; i++) {
		const j = (i >> 1) + 1;
		const a = (62 + one(o, 'u' + j) * BEND) * DEG;
		const b = one(o, 's' + j) * BEND * DEG;
		p = [p[0] + cos(a) * cos(b) * L, p[1] + sin(a) * L, p[2] - cos(a) * sin(b) * L - 0.0012 * i];
		P.push(p);
	}
	return P;
}
export const bendEar = (o, k, to) => bendLine(q => earLine(q), EARDOTS, o, k, to);
export function ownEar(J, o = {}) {
	const f = 1 + one(o, 'fat') * 0.5;
	const a = upto(one(o, 'base'), 0.01, 0.028, 0.052) * f;
	const m = upto(one(o, 'mid'), 0.008, 0.034, 0.07) * f;
	const e = upto(one(o, 'end'), 0.002, 0.014, 0.056) * f;
	const kind = o.tipk || 'point';
	const rim = lerp(0.72, 0.97, 1 - clamp(o.rim ?? 0.4));
	const turn = one(o, 'face') * 1.2;
	const W = v => {
		const w = v < 0.5 ? lerp(a, m, smooth(0, 1, v * 2)) : lerp(m, e, smooth(0, 1, (v - 0.5) * 2));
		const t = clamp((v - 0.62) / 0.38);
		return max(
			0.0008,
			w * (kind === 'round' ? sqrt(max(0.0006, 1 - max(0, (v - 0.8) / 0.2) ** 2)) : 1 - t ** 1.7),
		);
	};
	const notch = v => W(v) * (1 - 0.62 * max(0, 1 - abs(v - 0.66) / 0.085));
	return earSet(J, o, {
		joints: one(o, 'len') > 0.3 ? 2 : 1,
		stiff: 0.5,
		fluffy: 0,
		path: k => earLine(o, k),
		draw: (b, pts, k) => {
			const at = blade(b, pts, [sin(0.32 + turn), -0.02, cos(0.32 + turn)], {
				w: [v => W(v) * k, v => (kind === 'notch' ? notch(v) : W(v)) * k],
				cup: lerp(0.08, 0.62, clamp(o.cup ?? 0.5)),
				th: 0.011 * k,
				nu: 16,
				nv: 34,
				r: (x, v, back) =>
					!back && abs(x * 2 - 1) < rim * smooth(1.02, 0.72, v) && v > 0.05 ? 1 : v > 0.86 ? 3 : 0,
			});
		},
	});
}
CREATURE.ears.own = (J, o) => Object.assign(ownEar(J, o), { along: 1 });
COATS.ears.own = 'fur';
