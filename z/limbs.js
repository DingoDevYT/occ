// Paws, claws, hooves and digitigrade legs, on the same bones as a person's hands and feet, so every move and every planted step still works
import * as THREE from 'three';
import { TAU, PI, spow } from '../js/geo.js';
import { solid, R, both } from './gear.js';
import { H, clamp, lerp, smooth } from './avatar.js';
const { sin, cos, abs, min, max, hypot } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FUR = 7;
const FING = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'];
export const HANDS = [
	['human', 'Human'],
	['paw', 'Paws'],
	['claw', 'Clawed'],
];
export const FEET = [
	['human', 'Human'],
	['paw', 'Paws'],
	['digi', 'Animal legs'],
	['hoof', 'Hooves'],
	['bird', 'Bird feet'],
];

const limb = (b, P, o = {}) => {
	const c = new THREE.CatmullRomCurve3(
		P.map(p => V(p[0], p[1], p[2])),
		false,
		'centripetal',
	);
	const n = P.length - 1;
	const at = (k, t) => {
		const f = t * n;
		const i = min(n - 1, Math.floor(f));
		const u = f - i;
		const s = u * u * (3 - 2 * u);
		return lerp(P[i][k], P[i + 1][k], s);
	};
	const side = V(...(o.side || [1, 0, 0]));
	b.grid(
		(u, v) => {
			const T = c.getTangent(v).normalize();
			const X = side.clone().addScaledVector(T, -side.dot(T)).normalize();
			const Z = V().crossVectors(T, X);
			const p = c.getPoint(v);
			const end = o.cap ? spow(max(0, 1 - max(0, (v - (1 - o.cap)) / o.cap) ** 2), 0.5) : 1;
			const a = TAU * u;
			const w = at(3, v) * end;
			const d = at(4, v) * end;
			p.addScaledVector(X, cos(a) * w).addScaledVector(Z, sin(a) * d);
			return [p.x, p.y, p.z];
		},
		o.nu || 22,
		o.nv || 22,
		{ raw: 1, soft: 1, col: R(o.col ?? FUR) },
	);
};
const claw = (b, at, dir, len, w, down = 0.35) => {
	const d = V(...dir).normalize();
	const s = V()
		.crossVectors(d, V(0, 1, 0))
		.normalize();
	const n = V().crossVectors(s, d);
	b.grid(
		(u, v) => {
			const a = TAU * u;
			const r = w * (1 - v) ** 0.8 * (v < 0.02 ? 0.9 : 1);
			const p = V(...at)
				.addScaledVector(d, len * v)
				.addScaledVector(n, -len * down * v * v)
				.addScaledVector(s, cos(a) * r)
				.addScaledVector(n, sin(a) * r * 1.15);
			return [p.x, p.y, p.z];
		},
		10,
		7,
		{ raw: 1, soft: 1, col: R(0) },
	);
};
const tuft = (b, at, dir, out, len, w) => {
	const d = V(...dir).normalize();
	const n = V(...out)
		.addScaledVector(d, -V(...out).dot(d))
		.normalize();
	const s = V().crossVectors(d, n);
	b.grid(
		(u, v) => {
			const a = TAU * u;
			const f = v < 0.3 ? lerp(0.5, 1, v / 0.3) : 1 - ((v - 0.3) / 0.7) ** 1.5;
			const p = V(...at)
				.addScaledVector(d, len * v)
				.addScaledVector(n, len * 0.14 * v * v)
				.addScaledVector(s, cos(a) * w * f)
				.addScaledVector(n, sin(a) * w * f * 0.42);
			return [p.x, p.y, p.z];
		},
		12,
		8,
		{ raw: 1, soft: 1, col: R(FUR) },
	);
};
const cut = (list, gone) => {
	for (const p of list) {
		if (p.key !== 'body' || !/Body.*_SKIN/.test(p.name)) continue;
		const P = p.pos;
		const o = [];
		const out = i => gone(abs(P[i * 3]), P[i * 3 + 1], P[i * 3 + 2]);
		for (let i = 0; i < p.idx.length; i += 3)
			if (!(out(p.idx[i]) && out(p.idx[i + 1]) && out(p.idx[i + 2])))
				o.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
		p.idx = o;
	}
};
const bySide = (names, fn) => ({
	ids: ['L', 'R'].flatMap(s => names.map(n => H(s + '_' + n))),
	n: names.length,
	fn,
});
const split = p => {
	const a = [];
	const b = [];
	for (let i = 0; i < p.idx.length; i += 3)
		(p.uv[p.idx[i] * 2] === FUR ? a : b).push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
	return [
		a.length && { ...p, idx: a, key: 'limbfur', name: p.key + '_CLOTH', kind: 'skin' },
		b.length && { ...p, idx: b, key: 'limbs', name: p.key + 'hard_CLOTH' },
	].filter(Boolean);
};

// hands
function hands(J, list, kind, o) {
	const j = n => J[H('L_' + n)];
	const h = j('Hand');
	const k = (j('Middle1')[0] - h[0]) / 0.0661;
	const big = 1 + (o.size || 0) * 0.25;
	const paw = kind === 'paw';
	const names = ['LowerArm', 'Hand', ...FING.flatMap(f => [1, 2, 3].map(i => f + i))];
	const S = bySide(names);
	const at = (f, i) => 2 + FING.indexOf(f) * 3 + (i - 1);
	const mid = j('Middle1')[2] * 0.5 + j('Ring1')[2] * 0.5;
	if (paw) cut(list, x => x > h[0] - 0.004 * k);
	return split(
		solid('pawhands', 'cloth', S.ids, b =>
			both(b, s => {
				const q = s > 0 ? 0 : S.n;
				const on = (w, fn) => b.skin((x, y, z) => w(abs(x), y, z).map((v, i) => (i % 2 ? v : v + q)), fn);
				if (paw) {
					// palm, with a fuller wrist
					on(
						x => {
							const t = smooth(h[0] - 0.012 * k, h[0] + 0.014 * k, x);
							return [0, 1 - t, 1, t];
						},
						() =>
							limb(
								b,
								[
									[h[0] - 0.04 * k, h[1] + 0.0005, h[2] - 0.002, 0.0245 * k, 0.0265 * k],
									[h[0] - 0.008 * k, h[1] + 0.001, h[2], 0.025 * k, 0.029 * k],
									[
										h[0] + 0.03 * k,
										h[1] + 0.0035 * k,
										lerp(h[2], mid, 0.7),
										0.0255 * k * big,
										0.0375 * k * big,
									],
									[h[0] + 0.062 * k, h[1] + 0.0045 * k, mid, 0.0225 * k * big, 0.0385 * k * big],
									[h[0] + 0.084 * k, h[1] + 0.0045 * k, mid, 0.014 * k, 0.03 * k],
								],
								{ side: [0, 1, 0], cap: 0.22, nv: 26 },
							),
					);
					on(
						() => [1, 1],
						() =>
							b.blob(
								[h[0] + 0.046 * k, h[1] - 0.0165 * k * big, mid],
								[0.0225 * k * big, 0.0085 * k, 0.0225 * k * big],
								{ nu: 20, nv: 12, soft: 1, e: 0.9, col: R(1) },
							),
					);
					on(
						x => {
							const t = smooth(h[0] - 0.012 * k, h[0] + 0.014 * k, x);
							return [0, 1 - t, 1, t];
						},
						() => {
							for (let i = 0; i < 9; i++) {
								const a = (i / 9) * TAU;
								tuft(
									b,
									[h[0] - 0.006 * k, h[1] + cos(a) * 0.021 * k, h[2] + sin(a) * 0.025 * k],
									[-0.92, cos(a) * 0.3, sin(a) * 0.3],
									[0, cos(a), sin(a)],
									0.034 * k,
									0.0115 * k,
								);
							}
						},
					);
				}
				for (const f of FING) {
					const th = f === 'Thumb';
					const P = [1, 2, 3].map(i => j(f + i));
					const e = J[H('L_' + f + '3') + '_end'] || P[2].map((v, i) => v + (v - P[1][i]) * 1.1);
					const fan = p => (th ? p : [p[0], p[1], mid + (p[2] - mid) * (paw ? 1.24 : 1)]);
					const tip = P[2].map((v, i) => lerp(v, e[i], paw ? 0.62 : 1));
					const Q = [...P, tip].map(fan);
					const dir = Q[3].map((v, i) => v - Q[2][i]);
					const w = (x, y, z) => {
						const L = i => hypot(Q[i][0] - Q[0][0], Q[i][2] - Q[0][2]);
						const d = ((x - Q[0][0]) * (Q[3][0] - Q[0][0]) + (z - Q[0][2]) * (Q[3][2] - Q[0][2])) / L(3);
						const a = smooth(-0.009 * k, 0.007 * k, d);
						const b2 = smooth(L(1) - 0.006 * k, L(1) + 0.006 * k, d);
						const c = smooth(L(2) - 0.005 * k, L(2) + 0.005 * k, d);
						return [1, 1 - a, at(f, 1), a * (1 - b2), at(f, 2), a * b2 * (1 - c), at(f, 3), a * b2 * c];
					};
					if (paw) {
						const r = (th ? 0.013 : f === 'Little' ? 0.0118 : 0.0132) * k * big;
						const back = Q[0].map((v, i) => v - (Q[1][i] - v) * 0.45);
						on(w, () => {
							limb(
								b,
								[
									[...back, r * 0.92, r * 0.95],
									[...Q[0], r * 1.02, r * 1.05],
									[...Q[1], r * 0.98, r * 1.02],
									[...Q[2], r * 1.02, r * 1.05],
									[...Q[3], r * 0.92, r * 0.96],
								],
								{ side: [0, 1, 0], cap: 0.3, nu: 16, nv: 18 },
							);
							b.blob(
								[lerp(Q[2][0], Q[3][0], 0.45), Q[2][1] - r * 0.72, lerp(Q[2][2], Q[3][2], 0.45)],
								[r * 0.78, r * 0.46, r * 0.74],
								{ nu: 14, nv: 9, soft: 1, col: R(1) },
							);
							if (o.claws !== 0)
								claw(
									b,
									[Q[3][0] - dir[0] * 0.28, Q[3][1] + r * 0.1, Q[3][2] - dir[2] * 0.28],
									[dir[0], dir[1] - 0.002, dir[2]],
									0.0205 * k,
									0.0052 * k,
								);
						});
					} else
						on(
							() => [at(f, 3), 1],
							() =>
								claw(
									b,
									[lerp(P[2][0], e[0], 0.72), P[2][1] + 0.0022 * k, lerp(P[2][2], e[2], 0.72)],
									[e[0] - P[2][0], -0.002, e[2] - P[2][2]],
									0.0235 * k,
									0.0058 * k,
									0.3,
								),
						);
				}
			}),
		),
	);
}

// feet and legs
function feet(J, list, kind, o) {
	const kn = J[H('L_LowerLeg')];
	const an = J[H('L_Foot')];
	const tb = J[H('L_ToeBase')];
	const up = J[H('L_UpperLeg')];
	const k = an[1] / 0.1029;
	const L = kn[1] - an[1];
	const big = 1 + (o.size || 0) * 0.22;
	const S = bySide(['LowerLeg', 'Foot', 'ToeBase', 'UpperLeg']);
	const cx = an[0] + 0.004;
	const floor = 0.016 * k;
	const long = list.some(
		p =>
			p.key === 'legs' &&
			p.kind === 'cloth' &&
			(() => {
				let y = 9;
				for (const i of p.idx) y = min(y, p.pos[i * 3 + 1]);
				return y < an[1] + L * 0.45;
			})(),
	);
	const bend = long ? 0.25 : 1;
	const tall = kind !== 'paw';
	cut(list, (x, y) => y < (tall ? kn[1] - 0.03 * k : an[1] + 0.004) && x < 0.25);
	const yy = t => kn[1] - L * t;
	const zt = (z, f = 1) => lerp(kn[2], an[2], 0.5) + (z * k - lerp(kn[2], an[2], 0.5)) * f; // t down the shin
	return split(
		solid('pawfeet', 'cloth', S.ids, b =>
			both(b, s => {
				const q = s > 0 ? 0 : S.n;
				const on = (w, fn) => b.skin((x, y, z) => w(abs(x), y, z).map((v, i) => (i % 2 ? v : v + q)), fn);
				const leg = (x, y, z) => {
					const t = smooth(an[1] + 0.055 * k, an[1] - 0.01 * k, y);
					const top = smooth(kn[1] - 0.012 * k, kn[1] + 0.03 * k, y);
					return [0, (1 - t) * (1 - top * 0.5), 1, t, 3, (1 - t) * top * 0.5];
				};
				const foot = (x, y, z) => {
					const t = smooth(tb[2] - 0.024 * k, tb[2] + 0.012 * k, z);
					return [1, 1 - t, 2, t];
				};
				const paw = (z0, w, len) =>
					on(foot, () => {
						const y = floor + 0.03 * k * big;
						limb(
							b,
							[
								[cx, y + 0.016 * k, z0 - 0.012 * k, 0.024 * k, 0.026 * k],
								[cx, y + 0.008 * k, z0 + 0.012 * k, 0.034 * w, 0.036 * k * big],
								[cx, y + 0.001 * k, z0 + len * 0.48, 0.044 * w, 0.03 * k * big],
								[cx, y - 0.002 * k, z0 + len * 0.8, 0.043 * w, 0.0265 * k * big],
								[cx, y - 0.003 * k, z0 + len, 0.034 * w, 0.022 * k * big],
							],
							{ cap: 0.2, nu: 26, nv: 24 },
						);
						for (let i = 0; i < 4; i++) {
							const u = (i - 1.5) / 1.5;
							const m = 1 - abs(u) * 0.5;
							const r = 0.018 * w * (1 - abs(u) * 0.08);
							const x = cx + u * 0.0335 * w;
							const z = z0 + len * (0.93 + 0.16 * m);
							limb(
								b,
								[
									[lerp(cx, x, 0.85), y + 0.001 * k, z - 0.04 * k, r * 0.82, r * 1.02],
									[x, y + 0.002 * k, z - 0.016 * k, r, r * 1.16],
									[x, y - 0.002 * k, z + 0.008 * k, r * 0.98, r * 1.06],
									[x, y - 0.006 * k, z + 0.02 * k, r * 0.72, r * 0.76],
								],
								{ cap: 0.3, nu: 16, nv: 14 },
							);
							if (o.claws !== 0)
								claw(b, [x, y - 0.001 * k, z + 0.01 * k], [u * 0.1, -0.22, 1], 0.0255 * k, 0.006 * k, 0.3);
						}
					});
				if (kind === 'paw') {
					const w = k * big;
					on(leg, () =>
						limb(
							b,
							[
								[cx, an[1] + 0.05 * k, an[2] + 0.002, 0.028 * k, 0.034 * k],
								[cx, an[1] + 0.01 * k, an[2] + 0.004, 0.031 * k, 0.036 * k],
								[cx, an[1] - 0.03 * k, an[2] + 0.01 * k, 0.033 * k, 0.04 * k],
								[cx, floor + 0.032 * k, an[2] + 0.014 * k, 0.033 * k, 0.042 * k],
							],
							{ cap: 0.24 },
						),
					);
					on(leg, () => {
						for (let i = 0; i < 9; i++) {
							const a = (i / 9) * TAU;
							tuft(
								b,
								[cx + cos(a) * 0.0275 * k, an[1] + 0.02 * k, an[2] + 0.004 + sin(a) * 0.032 * k],
								[cos(a) * 0.3, 0.92, sin(a) * 0.3],
								[cos(a), 0, sin(a)],
								0.036 * k,
								0.0135 * k,
							);
						}
					});
					paw(an[2] + 0.01 * k, w * 1.08, 0.118 * k);
					return;
				}

				const thin = kind === 'bird' ? 0.52 : kind === 'hoof' ? 0.86 : 1;
				const hy = yy(0.57);
				const hz = kn[2] - 0.124 * k * bend;
				const bz = an[2] + 0.018 * k;
				const col = kind === 'bird' ? 2 : FUR;
				on(leg, () => {
					limb(
						b,
						[
							[kn[0], kn[1] + 0.036 * k, kn[2] - 0.004 * k, 0.04 * k, 0.05 * k],
							[kn[0], kn[1] - 0.01 * k, kn[2] + 0.006 * k * bend, 0.043 * k, 0.053 * k],
							[
								lerp(kn[0], cx, 0.3),
								yy(0.24),
								lerp(kn[2], hz, 0.26),
								0.044 * k * lerp(1, thin, 0.3),
								0.054 * k * lerp(1, thin, 0.3),
							],
							[lerp(kn[0], cx, 0.7), yy(0.46), lerp(kn[2], hz, 0.78), 0.029 * k * thin, 0.035 * k * thin],
							[cx, hy, hz, 0.0215 * k * thin, 0.027 * k * thin],
						],
						{ nv: 26, cap: 0.1 },
					);
					limb(
						b,
						[
							[cx, hy + 0.024 * k, hz - 0.006 * k * bend, 0.019 * k * thin, 0.023 * k * thin],
							[cx, hy - 0.01 * k, hz + 0.004 * k, 0.022 * k * thin, 0.0265 * k * thin],
							[cx, lerp(hy, floor, 0.45), lerp(hz, bz, 0.5), 0.0205 * k * thin, 0.0235 * k * thin],
							[cx, lerp(hy, floor, 0.8), lerp(hz, bz, 0.92), 0.0245 * k * thin, 0.028 * k * thin],
							[cx, floor + 0.03 * k, bz + 0.012 * k, 0.027 * k * thin, 0.029 * k * thin],
						],
						{ col, nv: 24, cap: 0.14 },
					);
					if (kind !== 'bird') {
						tuft(
							b,
							[cx, hy + 0.012 * k, hz - 0.014 * k],
							[0, 0.52, -0.85],
							[0, 0.8, 0.5],
							0.046 * k,
							0.016 * k,
						);
						tuft(
							b,
							[cx + 0.012 * k, hy + 0.04 * k, hz + 0.0 * k],
							[0.25, 0.62, -0.74],
							[0.6, 0.5, 0.3],
							0.044 * k,
							0.015 * k,
						);
						tuft(
							b,
							[cx - 0.012 * k, hy + 0.04 * k, hz + 0.0 * k],
							[-0.25, 0.62, -0.74],
							[-0.6, 0.5, 0.3],
							0.044 * k,
							0.015 * k,
						);
					} else
						for (let i = 0; i < 9; i++) {
							const a = (i / 9) * TAU;
							tuft(
								b,
								[cx + cos(a) * 0.02 * k, hy + 0.03 * k, lerp(hz, kn[2], 0.12) + sin(a) * 0.024 * k],
								[cos(a) * 0.2, -0.95, sin(a) * 0.2],
								[cos(a), 0, sin(a)],
								0.05 * k,
								0.015 * k,
							);
						}
				});
				if (kind === 'digi') paw(bz - 0.004 * k, k * big * 1.1, 0.108 * k);
				else if (kind === 'hoof')
					on(foot, () => {
						for (const u of [-1, 1])
							b.grid(
								(U, v) => {
									const a = TAU * U;
									const r = lerp(1, 0.7, v);
									const z = bz + 0.022 * k + 0.02 * k * (1 - v);
									const w = 0.0205 * k * big * r;
									return [
										cx + u * 0.0165 * k + cos(a) * w,
										floor + 0.058 * k * v,
										z + sin(a) * w * 1.75 + (sin(a) > 0 ? 0.006 * k * (1 - v) : 0),
									];
								},
								22,
								8,
								{ raw: 1, soft: 1, col: R(0) },
							);
						for (let i = 0; i < 9; i++) {
							const a = (i / 9) * TAU;
							tuft(
								b,
								[cx + cos(a) * 0.024 * k, floor + 0.066 * k, bz + 0.014 * k + sin(a) * 0.026 * k],
								[cos(a) * 0.45, -0.85, sin(a) * 0.45],
								[cos(a), 0.2, sin(a)],
								0.04 * k,
								0.0135 * k,
							);
						}
					});
				else
					on(foot, () => {
						const y = floor + 0.013 * k;
						const z0 = bz + 0.01 * k;
						for (const [u, l] of [
							[-0.42, 0.088],
							[0, 0.102],
							[0.42, 0.088],
							[PI, 0.046],
						]) {
							const dx = sin(u);
							const dz = cos(u);
							const len = l * k * big;
							limb(
								b,
								[
									[cx, y + 0.01 * k, z0, 0.0135 * k, 0.0135 * k],
									[cx + dx * len * 0.5, y + 0.004 * k, z0 + dz * len * 0.5, 0.0112 * k, 0.0125 * k],
									[cx + dx * len, y - 0.002 * k, z0 + dz * len, 0.0095 * k, 0.0105 * k],
								],
								{ side: [dz, 0, -dx], col: 2, cap: 0.18, nu: 14, nv: 12 },
							);
							claw(
								b,
								[cx + dx * len * 0.94, y, z0 + dz * len * 0.94],
								[dx, -0.1, dz],
								0.03 * k,
								0.0072 * k,
								0.4,
							);
						}
					});
			}),
		),
	);
}
// What the hero adds to the gear list. With shoes on, feet stay human so the shoe fits
export const limbGear = cfg => {
	const p = cfg.paws;
	if (!p || ((p.hands || 'human') === 'human' && (p.feet || 'human') === 'human')) return null;
	return {
		key: 'limbs',
		make: (J, B, list) => {
			const o = p.o || {};
			const shod = list.some(q => q.key === 'shoes');
			const out = [];
			if (p.hands && p.hands !== 'human') out.push(...hands(J, list, p.hands, o));
			if (p.feet && p.feet !== 'human' && !shod) out.push(...feet(J, list, p.feet, o));
			return out;
		},
	};
};
