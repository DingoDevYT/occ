// Resting mouth shapes, mixed from the model's own mouth poses with a gentle bend of the lip line
const { abs, min, max, sin, cos, PI, exp, sign } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
	const t = min(1, max(0, (v - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
// bake: mouth poses mixed in for good
export const MOUTHS = {
	plain: { n: 'Plain', bake: {} },
	smile: { n: 'Soft smile', bake: { mth_fun: 0.32 }, line: u => 1.5 * u ** 3 - 0.5 * (1 - u), wide: 1.08 },
	grin: { n: 'Big smile', bake: { mth_fun: 0.62 }, line: u => 2.2 * u ** 3 - 0.8 * (1 - u), wide: 1.2 },
	smirk: { n: 'Smirk', bake: { mth_fun: 0.4 }, side: 1, line: u => 2.4 * u ** 2, wide: 1.06 },
	cat: {
		n: 'Cat',
		bake: {},
		line: u => -2.6 * sin(PI * min(1, u)) + 2.0 * smooth(0.62, 1, u) + 0.7 * (1 - smooth(0, 0.28, u)),
		wide: 1.12,
	},
	pout: { n: 'Pout', bake: { mth_u: 0.16, mth_down: 0.16 }, line: u => -0.9 * u ** 2 + 0.5, wide: 0.74 },
	frown: { n: 'Frown', bake: { mth_down: 0.34 }, line: u => -1.9 * u ** 2 + 0.8 * (1 - u), wide: 1.02 },
	wavy: { n: 'Wobbly', bake: { mth_down: 0.1 }, line: u => 1.3 * cos(u * PI * 2.4) - 0.5, wide: 1.14 },
	small: { n: 'Small', bake: {}, line: () => 0, wide: 0.62 },
	wide: { n: 'Wide', bake: {}, line: u => 0.5 * u ** 2, wide: 1.42 },
	open: { n: 'Slightly open', bake: { mth_a: 0.16, mth_fun: 0.18 }, line: u => 0.8 * u ** 2, wide: 0.98 },
	fang: { n: 'Toothy', bake: { mth_i: 0.22, mth_fun: 0.42 }, line: u => 1.4 * u ** 2, wide: 1.1 },
};

export const mouthMove = h => [(h?.at?.[0] || 0) * 0.007, (h?.at?.[1] || 0) * 0.005];
const corner = (h, x) => {
	const o = x < 0 && h.R ? h.R.out : h.out;
	const v = o?.[0] || 0;
	return [1 + v * (v > 0 ? 0.6 : 0.72), (o?.[1] || 0) * 3.0];
};
export function mouthGear(b) {
	const q = typeof b.mouthShape === 'string' ? { s: b.mouthShape } : b.mouthShape;
	const S = q && MOUTHS[q.s];
	const H = q?.h;
	if (!S || (q.s === 'plain' && !H)) return null;
	const a = q.a ?? 1;
	return {
		key: 'mouth',
		make: (J, B, list) => {
			const male = B.prims[0].name[0] === 'M';
			const my = male ? 1.5359 : 1.3869;
			const slit = male ? 0.0199 : 0.0122;
			const reach = slit * 1.55;
			const ix = Object.fromEntries(B.names.map((n, i) => [n.replace(/^.*Fcl_/, '').toLowerCase(), i]));
			const bake = Object.entries(S.bake)
				.filter(([k]) => ix[k] !== undefined)
				.map(([k, v]) => [ix[k], v * a]);
			for (const p of list) {
				if (
					p.key !== 'body' ||
					!/FaceMouth|Face_00_SKIN/.test(p.name) ||
					(/Face_00_SKIN/.test(p.name) && p.n < 400)
				)
					continue;
				const P = p.pos;
				const Q = P.slice();
				const n = p.n;
				for (let i = 0; i < n; i++) {
					const e = i * 3;
					const x = Q[e];
					const y = Q[e + 1];
					const half = S.side ? smooth(-slit * 0.5, slit * 0.8, x) : 1;
					for (const [k, v] of bake) for (let c = 0; c < 3; c++) P[e + c] += p.morphs[k][e + c] * v * half;
					const [hw, hu] = H ? corner(H, x) : [1, 0];
					const W = H ? min(1.9, max(0.24, 1 + ((S.wide || 1) - 1) * a) * hw) : 1;
					const hk = H ? min(1, abs(hw - 1) * 5) : 0;
					const near =
						exp(-(((y - my) / 0.0085) ** 2)) *
						(1 - smooth(lerp(reach, slit * 1.05, hk), lerp(reach * 1.7, male ? 0.054 : 0.04, hk), abs(x))) *
						smooth(0.03, 0.055, Q[e + 2]);
					if (H?.at) {
						const [mx, mv] = mouthMove(H);
						const g = /FaceMouth/.test(p.name)
							? 1
							: exp(-((x / (male ? 0.034 : 0.029)) ** 2)) *
								exp(-(((y - my) / 0.016) ** 2)) *
								smooth(0.03, 0.055, Q[e + 2]);
						P[e] += mx * g;
						P[e + 1] += mv * g;
					}
					if (near < 0.004 || Q[e + 2] < 0.02) continue;
					const u = min(1.15, abs(x) / reach);
					if (H) {
						const t = min(1, abs(x) / slit) ** 2;
						const v = 1 - t;
						P[e] += x * (W - 1) * near;
						P[e + 1] += (hu * t + (H.mid?.[0] || 0) * 2.6 * v * v) * 0.001 * near * (male ? 1.15 : 1);
					} else P[e] += x * ((S.wide || 1) - 1) * near * a;
					P[e + 1] += (S.line?.(u) || 0) * 0.001 * near * half * a * (male ? 1.15 : 1);
				}
				if (H && (H.out?.[0] || H.R?.out?.[0])) {
					const K = new Float32Array(n).fill(1);
					for (let i = 0; i < n; i++) {
						const e = i * 3;
						const hw = corner(H, Q[e])[0];
						if (hw === 1 || Q[e + 2] < 0.02) continue;
						const inside = /FaceMouth/.test(p.name)
							? 1
							: exp(-(((Q[e + 1] - my) / 0.02) ** 2)) *
								(1 - smooth(slit * 1.6, male ? 0.054 : 0.04, abs(Q[e]))) *
								smooth(0.03, 0.055, Q[e + 2]);
						K[i] = lerp(1, hw < 1 ? hw ** 0.75 : hw ** 0.35, inside);
					}
					p.morphs = p.morphs.map((d, k) => {
						if (!d || !/mth_/i.test(B.names[k])) return d;
						const o = Float32Array.from(d);
						for (let i = 0; i < n; i++) if (K[i] !== 1) for (let c = 0; c < 3; c++) o[i * 3 + c] *= K[i];
						return o;
					});
				}
				if (bake.length)
					p.morphs = p.morphs.map((d, k) => {
						const w = bake.find(q => q[0] === k);
						if (!w) return d;
						const o = new Float32Array(d.length);
						const s = max(0.3, 1 - w[1]);
						for (let i = 0; i < d.length; i++) o[i] = d[i] * s;
						return o;
					});
			}
			return [];
		},
	};
}
