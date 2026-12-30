// Animal heads: finished sets of muzzle, eyes, nose and fur. The tools they are made with live in headparts.js
import { TAU, PI } from '../js/geo.js';
import * as THREE from 'three';
import { solid, R, both } from './gear.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { CRITTER } from './critter.js';
import {
	FUR,
	headE,
	skull,
	muzzle,
	scalp,
	pull,
	bones,
	lock,
	ruff,
	cheeks,
	crown,
	nose,
	hinge,
	beak,
	mane,
	nostrils,
	spines,
} from './headparts.js';
export {
	headE,
	muzzle,
	skull,
	hinge,
	headNow,
	lock,
	ruff,
	crown,
	cheeks,
	nose,
	beak,
	mane,
	nostrils,
	spines,
} from './headparts.js';
const { sin, cos, abs, min, max, hypot, sqrt, exp } = Math;
// the forms
const num = (o, k, d = 0) => o?.[k] ?? d;
const OPTS = {
	len: ['Muzzle length', -1, 1, 0],
	wide: ['Muzzle width', -1, 1, 0],
	nose: ['Nose size', -1, 1, 0],
	eyes: ['Eye size', -1, 1, 0],
	cheek: ['Cheek fur', 0, 1, 0.6],
	neck: ['Neck fur', 0, 1, 0.6],
};
const form = (n, spec, pieces, more = {}) => ({
	n,
	cols: ['Nose', 'Mouth inside', 'Second fur', 'Detail'],
	opts: OPTS,
	ears: 0,
	spec,
	shape(E, o) {
		const q = { ...spec, eye: { ...spec.eye }, plain: !!o?.hide?.nose };
		if (o?.hide?.eyes) q.eye = { s: 1, h: 1, out: 0, up: 0, tilt: 0, in: 0 };
		q.len *= 1 + num(o, 'len') * 0.45;
		q.wide *= 1 + num(o, 'wide') * 0.22;
		q.bridge *= 1 + num(o, 'wide') * 0.12;
		q.eye.s *= 1 + num(o, 'eyes') * 0.25;
		if (!o?.hide?.eyes) q.eye.h = min(1.42, ((q.eye.h ?? 1) * 0.017) / E.eyeH);
		return q;
	}, // animals look at you with open eyes on either body
	reshape(J, E, o) {
		const q = this.shape(E, o);
		const m = muzzle(E, q);
		const k = skull(E, q.skull);
		return p => k(m(p));
	},
	scalp(J, E, o) {
		return skull(E, this.shape(E, o).skull);
	},
	pieces(J, E, o = {}, B) {
		const g = this.reshape(J, E, o);
		g.hide = o.hide || {};
		const nk = J[H('C_Neck')];
		const extra = more.extra?.call(this, E, g, o, B) || [];
		return [
			...extra,
			solid(
				'headform',
				'cloth',
				bones(),
				b =>
					b.skin(
						(x, y) => {
							const t = smooth(nk[1] + 0.045, nk[1] - 0.004, y);
							const c = smooth(nk[1] - 0.01, nk[1] - 0.07, y);
							return [0, 1 - t, 1, t * (1 - c), 2, t * c];
						},
						() => pieces(b, E, g, o, J, this.scalp(J, E, o)),
					),
				{ space: 'head', cast: 0 },
			),
		].filter(Boolean);
	},
	...more,
});
const rigid = (key, fn) =>
	solid(
		key,
		'cloth',
		[H('C_Head')],
		b =>
			b.skin(
				() => [0, 1],
				() => fn(b),
			),
		{ space: 'head', cast: 0 },
	);
const tufty = (b, E, g, c, L) => {
	if (c)
		cheeks(
			b,
			E,
			g,
			L.map(([y, z, len, w, d, l]) => [y, z, len * (0.5 + c * 0.8), w, d, l]),
		);
};
// Birds: the face stays round, a hinged beak takes the place of nose and mouth
const bird = (n, q, more = {}) =>
	form(
		n,
		{
			skull: { broad: 0.1, low: 0.01, dome: 0.02, slope: 0.12 },
			ear: [0, 0, -0.02],
			len: 0.012,
			top: -0.012,
			tip: 0.034,
			dip: 0.7,
			jaw: 0.9,
			bridge: 0.016,
			wide: 0.03,
			chin: 0.9,
			round: 0.006,
			flare: 0,
			mouth: 1,
			lip: 0,
			cheek: 0.1,
			jowl: 0.2,
			brow: 0.005,
			deep: 0,
			eye: { s: 1.02, h: 0.94, out: 0.006, up: 0.001, tilt: 0.12, in: 0, ...q.eye },
		},
		(b, E, g, o, J, sk) => {
			const n2 = num(o, 'neck', 0.5);
			if (o.crown !== 0)
				crown(
					b,
					E,
					sk,
					q.crest || [
						[58, 3, 0.4, 0.06, 0.019, 0.016],
						[86, 4, 0.8, 0.066, 0.023, 0.018],
						[116, 5, 1.05, 0.068, 0.025, 0.016],
						[146, 5, 1.1, 0.064, 0.025, 0.014],
					],
				);
			if (n2)
				ruff(b, E, J, {
					rows: 3,
					n: 13,
					len: 0.026 + 0.022 * n2,
					r1: 0.056,
					r0: 0.072 + 0.012 * n2,
					low: 0.014 + 0.02 * n2,
					fwd: 0.006,
					high: 0.01,
				});
		},
		{
			mouth: 'none',
			noMouth: 1,
			cols: ['Beak', 'Mouth inside', 'Beak underside', 'Eye rim'],
			opts: {
				len: ['Beak length', -1, 1, 0],
				wide: ['Beak width', -1, 1, 0],
				eyes: ['Eye size', -1, 1, 0],
				neck: ['Neck feathers', 0, 1, 0.5],
			},
			extra(E, g, o, B) {
				if (g.hide.nose && g.hide.mouth) return [];
				const y = E.eye[1] - q.y * E.k;
				const z = g([0, y, E.zAt(0, y)])[2] - 0.016;
				const L = {
					...q,
					len: q.len * E.k * (1 + num(o, 'len') * 0.4),
					w: q.w * E.k * (1 + num(o, 'wide') * 0.25),
					h: q.h * E.k,
					y,
					z,
				};
				const at = [0, y, z - 0.004];
				return [
					rigid('beaktop', b => {
						beak(b, L, 0, R(0));
						if (q.nostril !== 0)
							both(b, () =>
								b.blob([L.w * 0.44, y + L.h * 0.62, z + L.len * 0.3], [0.0016, 0.0018, 0.005], {
									nu: 10,
									nv: 8,
									soft: 1,
									col: R(3),
								}),
							);
					}),
					hinge(
						rigid('beaklow', b => {
							beak(b, L, 1, R(2));
							b.blob([0, y - 0.0008, z + L.len * 0.34], [L.w * 0.62, 0.0022, L.len * 0.34], {
								nu: 18,
								nv: 8,
								soft: 1,
								col: R(1),
							});
						}),
						B,
						at,
						g.hide.mouth ? 0 : 0.46,
					),
				];
			},
			...more,
		},
	);
export const HEADFORMS = {
	human: { n: 'Human', cols: [], opts: {} },
	...CRITTER,
	wolf: form(
		'Wolf',
		{
			skull: { broad: 0.08, low: 0.006, dome: 0.014, slope: 0.3 },
			ear: [0.004, -0.004, -0.03],
			len: 0.056,
			top: 0.004,
			tip: 0.03,
			dip: 0.66,
			jaw: 0.86,
			bridge: 0.015,
			wide: 0.034,
			chin: 0.92,
			round: 0.011,
			flare: 0.04,
			mouth: 2.2,
			lip: 0.0035,
			cheek: 0.12,
			jowl: 0.34,
			brow: 0.0085,
			deep: 0.006,
			eye: { s: 0.98, h: 0.88, out: 0.006, up: 0.002, tilt: 0.2, in: 0.001 },
		},
		(b, E, g, o, J, sk) => {
			const c = num(o, 'cheek', 0.6);
			const n = num(o, 'neck', 0.6);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.03, 0.013 * z, 0.0092 * z, 0.0125 * z, { tilt: -0.3 });
			if (c)
				cheeks(b, E, g, [
					[-0.006, 0.07, 0.06 * (0.5 + c * 0.8), 0.019, [0.56, 0.12, -0.82]],
					[0.02, 0.06, 0.07 * (0.5 + c * 0.8), 0.0225, [0.7, -0.22, -0.68], 0.002],
					[0.047, 0.05, 0.068 * (0.5 + c * 0.8), 0.0225, [0.6, -0.58, -0.54], 0.003],
					[0.072, 0.042, 0.052 * (0.5 + c * 0.8), 0.0195, [0.32, -0.9, -0.26], 0.004],
				]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[44, 3, 0.42, 0.082, 0.024, 0.026],
					[70, 4, 0.86, 0.092, 0.029, 0.034],
					[100, 4, 0.95, 0.096, 0.032, 0.036],
					[132, 5, 1.1, 0.092, 0.031, 0.034],
					[160, 4, 0.95, 0.08, 0.03, 0.03],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					n: 12,
					len: 0.038 + 0.026 * n,
					r1: 0.06,
					r0: 0.08 + 0.014 * n,
					low: 0.02 + 0.022 * n,
					fwd: 0.01,
					high: 0.01,
				});
		},
	),
	bear: form(
		'Bear',
		{
			skull: { broad: 0.36, low: 0.016, dome: 0.018, slope: 0.1 },
			ear: [0.012, -0.004, -0.016],
			len: 0.056,
			top: 0.003,
			tip: 0.025,
			dip: 0.5,
			jaw: 0.93,
			bridge: 0.0225,
			wide: 0.0465,
			chin: 0.98,
			round: 0.021,
			flare: 0.02,
			mouth: 2.05,
			lip: 0.0015,
			cheek: 0.14,
			jowl: 0.85,
			brow: 0.011,
			deep: 0.013,
			eye: { s: 0.9, h: 1.0, out: 0.006, up: 0.003, tilt: 0.03, in: -0.001 },
		},
		(b, E, g, o, J, sk) => {
			const c = num(o, 'cheek', 0.6);
			const n = num(o, 'neck', 0.6);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.0275, 0.0185 * z, 0.0125 * z, 0.013 * z, { tilt: -0.26, heart: 0.04 });
			if (c)
				cheeks(b, E, g, [
					[-0.004, 0.082, 0.04 * (0.5 + c * 0.8), 0.024, [0.78, -0.1, -0.62]],
					[0.024, 0.072, 0.05 * (0.5 + c * 0.8), 0.026, [0.8, -0.4, -0.45], 0.002],
					[0.052, 0.06, 0.052 * (0.5 + c * 0.8), 0.026, [0.66, -0.7, -0.28], 0.003],
					[0.078, 0.046, 0.05 * (0.5 + c * 0.8), 0.025, [0.4, -0.9, -0.12], 0.004],
				]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[64, 3, 0.46, 0.058, 0.029, 0.012],
					[88, 4, 0.95, 0.062, 0.032, 0.02],
					[120, 5, 1.1, 0.066, 0.033, 0.02],
					[152, 5, 1.1, 0.066, 0.033, 0.02],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 4,
					n: 11,
					len: 0.05 + 0.034 * n,
					r1: 0.082,
					r0: 0.108 + 0.018 * n,
					low: 0.04 + 0.03 * n,
					bib: 0.05 * n,
					fwd: 0.012,
					high: 0.016,
				});
		},
	),
	cat: form(
		'Cat',
		{
			skull: { broad: 0.12, low: 0.012, dome: 0.018, slope: 0.1 },
			ear: [0.002, -0.004, -0.018],
			len: 0.022,
			top: -0.002,
			tip: 0.031,
			dip: 0.62,
			jaw: 0.78,
			bridge: 0.013,
			wide: 0.03,
			chin: 0.8,
			round: 0.009,
			flare: 0.05,
			mouth: 1.75,
			lip: 0.005,
			cheek: 0.1,
			jowl: 0.2,
			brow: 0.004,
			deep: 0.002,
			eye: { s: 1.14, h: 0.92, out: 0.005, up: 0.001, tilt: 0.22, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const c = num(o, 'cheek', 0.4);
			const n = num(o, 'neck', 0);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.035, 0.0076 * z, 0.0052 * z, 0.0064 * z, { tilt: -0.22 });
			if (c)
				cheeks(b, E, g, [
					[0.016, 0.062, 0.038 * (0.5 + c * 0.8), 0.014, [0.72, -0.1, -0.7]],
					[0.038, 0.054, 0.044 * (0.5 + c * 0.8), 0.0155, [0.7, -0.42, -0.58], 0.001],
					[0.06, 0.047, 0.036 * (0.5 + c * 0.8), 0.014, [0.46, -0.8, -0.38], 0.002],
				]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[52, 3, 0.3, 0.054, 0.0165, 0.016],
					[80, 2, 0.28, 0.056, 0.019, 0.016],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					len: 0.03 + 0.022 * n,
					r1: 0.05,
					r0: 0.066 + 0.012 * n,
					low: 0.016 + 0.018 * n,
					fwd: 0.004,
				});
		},
		{ opts: { ...OPTS, cheek: ['Cheek fur', 0, 1, 0.4], neck: ['Neck fur', 0, 1, 0] } },
	),
	bigcat: form(
		'Big cat',
		{
			skull: { broad: 0.27, low: 0.012, dome: 0.018, slope: 0.14 },
			ear: [0.01, -0.006, -0.022],
			len: 0.033,
			top: 0.002,
			tip: 0.026,
			dip: 0.46,
			jaw: 0.96,
			bridge: 0.0235,
			wide: 0.046,
			chin: 1.0,
			round: 0.016,
			flare: 0.06,
			mouth: 2.1,
			lip: 0.0035,
			cheek: 0.12,
			jowl: 0.46,
			brow: 0.0075,
			deep: 0.006,
			eye: { s: 0.96, h: 0.86, out: 0.006, up: 0.002, tilt: 0.2, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.3);
			const z = 1 + num(o, 'nose') * 0.35;
			const m = num(o, 'mane', 0);
			nose(b, E, g, 0.029, 0.0185 * z, 0.0098 * z, 0.0105 * z, { tilt: -0.24 });
			tufty(b, E, g, num(o, 'cheek', 0.5), [
				[0.01, 0.068, 0.044, 0.019, [0.7, -0.04, -0.72]],
				[0.036, 0.058, 0.052, 0.0215, [0.72, -0.4, -0.56], 0.002],
				[0.064, 0.048, 0.046, 0.02, [0.48, -0.8, -0.34], 0.003],
			]);
			if (o.crown !== 0 && !m)
				crown(b, E, sk, [
					[56, 3, 0.38, 0.056, 0.02, 0.014],
					[86, 3, 0.6, 0.06, 0.023, 0.014],
				]);
			if (m) mane(b, E, sk, 0.55 + 0.65 * m);
			if (n || m)
				ruff(b, E, J, {
					rows: 3,
					n: 12,
					len: 0.036 + 0.026 * max(n, m),
					r1: 0.062 + 0.014 * m,
					r0: 0.08 + 0.026 * m,
					low: 0.018 + 0.034 * max(n, m),
					fwd: 0.008,
					high: 0.01,
				});
		},
		{
			opts: {
				...OPTS,
				cheek: ['Cheek fur', 0, 1, 0.5],
				neck: ['Neck fur', 0, 1, 0.3],
				mane: ['Mane', 0, 1, 0],
			},
		},
	),
	fox: form(
		'Fox',
		{
			skull: { broad: 0.1, low: 0.01, dome: 0.016, slope: 0.28 },
			ear: [0.004, -0.004, -0.028],
			len: 0.058,
			top: 0.002,
			tip: 0.034,
			dip: 0.74,
			jaw: 0.74,
			bridge: 0.0115,
			wide: 0.0255,
			chin: 0.78,
			round: 0.009,
			flare: -0.06,
			mouth: 1.9,
			lip: 0.0055,
			cheek: 0.16,
			jowl: 0.24,
			brow: 0.005,
			deep: 0.002,
			eye: { s: 1.02, h: 0.84, out: 0.0055, up: 0.002, tilt: 0.27, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.5);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.0345, 0.0096 * z, 0.0072 * z, 0.01 * z, { tilt: -0.3 });
			tufty(b, E, g, num(o, 'cheek', 0.7), [
				[0.002, 0.068, 0.058, 0.019, [0.7, 0.04, -0.72]],
				[0.026, 0.058, 0.07, 0.022, [0.8, -0.26, -0.54], 0.002],
				[0.052, 0.048, 0.062, 0.021, [0.62, -0.64, -0.44], 0.003],
				[0.074, 0.04, 0.044, 0.0175, [0.3, -0.92, -0.22], 0.004],
			]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[50, 3, 0.36, 0.066, 0.0195, 0.018],
					[78, 3, 0.6, 0.074, 0.023, 0.022],
					[108, 4, 0.85, 0.074, 0.025, 0.022],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					n: 12,
					len: 0.036 + 0.026 * n,
					r1: 0.054,
					r0: 0.07 + 0.014 * n,
					low: 0.018 + 0.022 * n,
					fwd: 0.01,
					high: 0.008,
				});
		},
		{ opts: { ...OPTS, cheek: ['Cheek fur', 0, 1, 0.7], neck: ['Neck fur', 0, 1, 0.5] } },
	),
	dog: form(
		'Dog',
		{
			skull: { broad: 0.1, low: 0.008, dome: 0.016, slope: 0.16 },
			ear: [0.004, -0.004, -0.024],
			len: 0.046,
			top: 0.001,
			tip: 0.028,
			dip: 0.58,
			jaw: 0.88,
			bridge: 0.0165,
			wide: 0.036,
			chin: 0.92,
			round: 0.014,
			flare: 0.06,
			mouth: 2.15,
			lip: 0.005,
			cheek: 0.1,
			jowl: 0.38,
			brow: 0.0045,
			deep: 0.006,
			eye: { s: 1.04, h: 0.96, out: 0.0045, up: 0.001, tilt: 0.05, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.3);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.029, 0.015 * z, 0.0105 * z, 0.0125 * z, { tilt: -0.28 });
			tufty(b, E, g, num(o, 'cheek', 0.35), [
				[0.02, 0.064, 0.04, 0.017, [0.66, -0.18, -0.72]],
				[0.044, 0.054, 0.046, 0.019, [0.62, -0.54, -0.56], 0.002],
				[0.068, 0.044, 0.04, 0.0175, [0.36, -0.88, -0.28], 0.003],
			]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[54, 3, 0.36, 0.05, 0.02, 0.013],
					[84, 3, 0.6, 0.052, 0.0225, 0.013],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					len: 0.03 + 0.026 * n,
					r1: 0.056,
					r0: 0.07 + 0.014 * n,
					low: 0.016 + 0.022 * n,
					fwd: 0.008,
					high: 0.008,
				});
		},
		{ opts: { ...OPTS, cheek: ['Cheek fur', 0, 1, 0.35], neck: ['Neck fur', 0, 1, 0.3] } },
	),
	panda: form(
		'Panda',
		{
			skull: { broad: 0.4, low: 0.014, dome: 0.02, slope: 0.06 },
			ear: [0.014, -0.004, -0.016],
			len: 0.03,
			top: -0.004,
			tip: 0.028,
			dip: 0.48,
			jaw: 0.94,
			bridge: 0.022,
			wide: 0.043,
			chin: 0.98,
			round: 0.017,
			flare: 0.04,
			mouth: 2.05,
			lip: 0.002,
			cheek: 0.16,
			jowl: 0.95,
			brow: 0.006,
			deep: 0.006,
			eye: { s: 0.96, h: 1.02, out: 0.0065, up: 0.001, tilt: -0.06, in: -0.001 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.7);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.031, 0.015 * z, 0.01 * z, 0.0105 * z, { tilt: -0.24, heart: 0.05 });
			tufty(b, E, g, num(o, 'cheek', 0.7), [
				[-0.002, 0.084, 0.04, 0.024, [0.8, -0.06, -0.6]],
				[0.026, 0.074, 0.052, 0.0265, [0.84, -0.38, -0.4], 0.002],
				[0.054, 0.062, 0.054, 0.0265, [0.7, -0.68, -0.22], 0.003],
				[0.08, 0.048, 0.052, 0.0255, [0.42, -0.9, -0.08], 0.004],
			]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[70, 3, 0.44, 0.046, 0.027, 0.01],
					[100, 5, 1.0, 0.052, 0.03, 0.013],
					[136, 5, 1.1, 0.056, 0.031, 0.014],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 4,
					n: 12,
					len: 0.046 + 0.036 * n,
					r1: 0.086,
					r0: 0.112 + 0.02 * n,
					low: 0.034 + 0.034 * n,
					bib: 0.04 * n,
					fwd: 0.01,
					high: 0.018,
				});
		},
		{ opts: { ...OPTS, cheek: ['Cheek fur', 0, 1, 0.7], neck: ['Neck fur', 0, 1, 0.7] } },
	),
	bull: form(
		'Bull',
		{
			skull: { broad: 0.18, low: 0.004, dome: 0.012, slope: 0.2 },
			ear: [0.012, -0.018, -0.012],
			len: 0.06,
			top: 0.006,
			tip: 0.036,
			dip: 0.8,
			jaw: 0.92,
			bridge: 0.023,
			wide: 0.039,
			chin: 0.98,
			round: 0.014,
			flare: 0.16,
			mouth: 2.4,
			lip: -0.003,
			cheek: 0.1,
			jowl: 0.6,
			brow: 0.0105,
			deep: 0.01,
			eye: { s: 0.92, h: 0.92, out: 0.0085, up: 0.003, tilt: 0.08, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.4);
			const z = 1 + num(o, 'nose') * 0.25;
			nose(b, E, g, 0.037, 0.0265 * z, 0.0125 * z, 0.0095 * z, { tilt: -0.12, heart: 0, sink: 0.55 });
			if (!g.hide.nose) {
				const Y = E.eye[1] - 0.0385 * E.k;
				const p = g([0, Y, E.zAt(0, Y)]);
				both(b, () =>
					b.blob([0.0135 * z, p[1], p[2] + 0.0045], [0.0052, 0.0044, 0.004], {
						nu: 14,
						nv: 10,
						soft: 1,
						col: R(3),
					}),
				);
				if (o.ring)
					b.in(new THREE.Matrix4().makeTranslation(0, p[1] - 0.011, p[2] + 0.004), () =>
						b.grid(
							(u, v) => {
								const a = lerp(-0.4, PI + 0.4, u) + PI;
								const q = TAU * v;
								return [
									cos(a) * (0.0115 + 0.0017 * cos(q)),
									sin(a) * (0.0125 + 0.0017 * cos(q)),
									0.0017 * sin(q),
								];
							},
							26,
							8,
							{ raw: 1, soft: 1, open: 1, col: R(4) },
						),
					);
			}
			if (o.crown !== 0)
				crown(b, E, sk, [
					[50, 4, 0.5, 0.044, 0.023, 0.016],
					[76, 5, 0.85, 0.05, 0.026, 0.018],
					[108, 5, 1.0, 0.056, 0.028, 0.016],
					[142, 5, 1.05, 0.06, 0.028, 0.014],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					n: 11,
					len: 0.032 + 0.026 * n,
					r1: 0.08,
					r0: 0.1 + 0.016 * n,
					low: 0.026 + 0.028 * n,
					fwd: 0.01,
					high: 0.016,
				});
		},
		{ opts: { ...OPTS, cheek: undefined, neck: ['Neck fur', 0, 1, 0.4], ring: ['Nose ring', 'toggle', 0] } },
	),
	goat: form(
		'Goat',
		{
			skull: { broad: 0.04, low: 0.004, dome: 0.016, slope: 0.26 },
			ear: [0.01, -0.02, -0.014],
			len: 0.054,
			top: 0.006,
			tip: 0.038,
			dip: 0.92,
			jaw: 0.82,
			bridge: 0.0165,
			wide: 0.0265,
			chin: 0.86,
			round: 0.01,
			flare: 0.08,
			mouth: 1.8,
			lip: 0.003,
			cheek: 0.02,
			jowl: 0.14,
			brow: 0.005,
			deep: 0.006,
			eye: { s: 0.96, h: 0.86, out: 0.009, up: 0.003, tilt: 0.02, in: 0.001 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.3);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.0385, 0.012 * z, 0.007 * z, 0.007 * z, { tilt: -0.2, heart: 0.22 });
			if (o.beard !== 0) {
				const c = g([0, E.chin + 0.004, E.zAt(0, E.chin + 0.004)]);
				for (const [x, l, w] of [
					[0, 0.07, 0.015],
					[0.01, 0.052, 0.0125],
					[-0.01, 0.052, 0.0125],
				])
					lock(b, [x, c[1] + 0.008, c[2] - 0.01], [x * 6, -1, 0.1], [0, 0.05, 1], l * E.k, w * E.k, {
						bend: -0.1,
						th: 0.6,
						col: 2,
					});
			}
			if (o.crown !== 0)
				crown(b, E, sk, [
					[46, 3, 0.4, 0.058, 0.0195, 0.02],
					[74, 4, 0.74, 0.062, 0.0225, 0.018],
					[106, 4, 0.9, 0.064, 0.024, 0.014],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					len: 0.028 + 0.024 * n,
					r1: 0.052,
					r0: 0.066 + 0.012 * n,
					low: 0.014 + 0.022 * n,
					fwd: 0.006,
					high: 0.006,
				});
		},
		{ opts: { ...OPTS, cheek: undefined, neck: ['Neck fur', 0, 1, 0.3], beard: ['Beard', 'toggle', 1] } },
	),
	rabbit: form(
		'Rabbit',
		{
			skull: { broad: 0.16, low: 0.008, dome: 0.02, slope: 0.12 },
			ear: [-0.004, -0.004, -0.026],
			len: 0.02,
			top: -0.008,
			tip: 0.03,
			dip: 0.6,
			jaw: 0.72,
			bridge: 0.014,
			wide: 0.0285,
			chin: 0.78,
			round: 0.01,
			flare: 0.1,
			mouth: 1.25,
			lip: 0.004,
			cheek: 0.22,
			jowl: 0.4,
			brow: 0.0015,
			deep: 0,
			eye: { s: 1.12, h: 1.0, out: 0.008, up: 0, tilt: 0.06, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			const n = num(o, 'neck', 0.4);
			const z = 1 + num(o, 'nose') * 0.35;
			nose(b, E, g, 0.035, 0.0072 * z, 0.0046 * z, 0.0056 * z, { tilt: -0.18, heart: 0.18 });
			if (o.teeth !== 0 && !g.hide.mouth) {
				const p = g([0, E.mouth[0] - 0.001, E.zAt(0, E.mouth[0] - 0.001)]);
				both(b, () =>
					b.blob([0.003, p[1] - 0.0036, p[2] - 0.0006], [0.0029, 0.0046, 0.0014], {
						nu: 12,
						nv: 10,
						soft: 1,
						e: 0.5,
						col: R(2),
					}),
				);
			}
			tufty(b, E, g, num(o, 'cheek', 0.5), [
				[0.022, 0.064, 0.036, 0.018, [0.8, -0.12, -0.58]],
				[0.044, 0.054, 0.042, 0.0195, [0.76, -0.48, -0.44], 0.002],
				[0.066, 0.046, 0.036, 0.018, [0.5, -0.82, -0.24], 0.003],
			]);
			if (o.crown !== 0)
				crown(b, E, sk, [
					[54, 3, 0.34, 0.05, 0.019, 0.016],
					[84, 3, 0.5, 0.052, 0.0215, 0.014],
				]);
			if (n)
				ruff(b, E, J, {
					rows: 3,
					len: 0.03 + 0.028 * n,
					r1: 0.058,
					r0: 0.076 + 0.016 * n,
					low: 0.014 + 0.02 * n,
					fwd: 0.01,
					high: 0.008,
				});
		},
		{
			opts: {
				...OPTS,
				cheek: ['Cheek fur', 0, 1, 0.5],
				neck: ['Neck fur', 0, 1, 0.4],
				teeth: ['Front teeth', 'toggle', 1],
			},
			cols: ['Nose', 'Mouth inside', 'Teeth', 'Detail'],
		},
	),
	duck: bird('Duck', {
		y: 0.05,
		len: 0.086,
		w: 0.0415,
		h: 0.026,
		up: 0.014,
		flat: 0.96,
		under: 0.94,
		eye: { s: 1.08, h: 1.0, tilt: 0.02 },
		crest: [
			[64, 3, 0.34, 0.046, 0.019, 0.014],
			[94, 3, 0.5, 0.046, 0.02, 0.012],
		],
	}),
	crow: bird('Crow', {
		y: 0.046,
		len: 0.1,
		w: 0.0265,
		h: 0.03,
		drop: 0.012,
		under: 0.92,
		eye: { s: 0.98, h: 0.84, tilt: 0.22 },
	}),
	eagle: bird('Eagle', {
		y: 0.042,
		len: 0.076,
		w: 0.029,
		h: 0.035,
		drop: 0.034,
		under: 0.72,
		eye: { s: 0.94, h: 0.76, tilt: 0.26 },
		crest: [
			[48, 3, 0.42, 0.066, 0.0205, 0.018],
			[74, 4, 0.82, 0.076, 0.025, 0.024],
			[104, 5, 1.05, 0.08, 0.027, 0.026],
			[136, 5, 1.1, 0.078, 0.027, 0.026],
		],
	}),
	lizard: form(
		'Lizard',
		{
			skull: { broad: 0.08, low: 0.022, dome: 0.014, slope: 0.4 },
			ear: [0, -0.01, -0.03],
			len: 0.058,
			top: 0.008,
			tip: 0.032,
			dip: 0.72,
			jaw: 0.9,
			bridge: 0.022,
			wide: 0.035,
			chin: 0.94,
			round: 0.012,
			flare: 0.02,
			mouth: 2.9,
			lip: 0.006,
			cheek: 0.12,
			jowl: 0.36,
			brow: 0.0085,
			deep: 0.004,
			eye: { s: 1.0, h: 0.84, out: 0.008, up: 0.005, tilt: 0.22, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			nostrils(b, E, g, 0.0345, 0.01);
			if (o.crown !== 0 && o.spikes !== 0) spines(b, E, sk, 7, 0.026, 0.011);
		},
		{
			crease: 0,
			cols: ['Nostrils', 'Mouth inside', 'Spines', 'Eye rim'],
			opts: { len: OPTS.len, wide: OPTS.wide, eyes: OPTS.eyes, spikes: ['Spines', 'toggle', 1] },
		},
	),
	dragon: form(
		'Dragon',
		{
			skull: { broad: 0.1, low: 0.014, dome: 0.012, slope: 0.38 },
			ear: [0.004, -0.01, -0.034],
			len: 0.068,
			top: 0.007,
			tip: 0.028,
			dip: 0.6,
			jaw: 0.82,
			bridge: 0.019,
			wide: 0.033,
			chin: 0.88,
			round: 0.01,
			flare: 0.1,
			mouth: 2.6,
			lip: 0.0045,
			cheek: 0.16,
			jowl: 0.5,
			brow: 0.013,
			deep: 0.008,
			eye: { s: 0.98, h: 0.78, out: 0.007, up: 0.003, tilt: 0.28, in: 0.001 },
		},
		(b, E, g, o, J, sk) => {
			nostrils(b, E, g, 0.029, 0.0125);
			if (o.spikes !== 0) {
				if (o.crown !== 0) spines(b, E, sk, 8, 0.044, 0.015);
				both(b, () => {
					for (const [y, z, l, w, d] of [
						[0.006, 0.07, 0.05, 0.011, [0.62, 0.1, -0.78]],
						[0.034, 0.062, 0.044, 0.0105, [0.72, -0.24, -0.65]],
						[0.06, 0.052, 0.036, 0.0095, [0.62, -0.56, -0.55]],
					])
						lock(
							b,
							[0.078 - 0.012 * smooth(0.02, 0.06, y), E.eye[1] - y * E.k, E.eye[2] - z],
							d,
							[1, 0.1, 0.3],
							l * E.k,
							w * E.k,
							{ bend: 0.16, th: 0.8, col: 2 },
						);
				});
			}
		},
		{
			crease: 0,
			cols: ['Nostrils', 'Mouth inside', 'Spines', 'Eye rim'],
			opts: { len: OPTS.len, wide: OPTS.wide, eyes: OPTS.eyes, spikes: ['Spines', 'toggle', 1] },
		},
	),
	shark: form(
		'Shark',
		{
			skull: { broad: 0.1, low: 0.02, dome: 0.02, slope: 0.44 },
			ear: [0, 0, -0.02],
			len: 0.066,
			top: 0.018,
			tip: 0.016,
			dip: 0.62,
			jaw: 0.52,
			bridge: 0.03,
			wide: 0.037,
			chin: 0.92,
			round: 0.02,
			flare: -0.1,
			mouth: 2.7,
			lip: -0.006,
			cheek: 0.08,
			jowl: 0.3,
			brow: 0.004,
			deep: 0.002,
			eye: { s: 0.94, h: 0.82, out: 0.011, up: -0.002, tilt: 0.2, in: 0 },
		},
		(b, E, g, o, J, sk) => {
			nostrils(b, E, g, 0.023, 0.012);
			if (o.crown !== 0 && o.fin !== 0) {
				const p = sk([0, E.ball.c[1] + E.ball.r[1] * 0.97, E.ball.c[2]]);
				b.grid(
					(u, v) => {
						const a = TAU * u;
						const w = lerp(1, 0.06, v ** 0.8);
						const h = 0.078 * E.k * v;
						return [
							cos(a) * 0.0085 * w * (1 - v * 0.5),
							p[1] - 0.012 + h,
							p[2] + 0.006 + sin(a) * 0.036 * w - 0.04 * v ** 1.5,
						];
					},
					20,
					14,
					{ raw: 1, soft: 1, col: R(FUR) },
				);
			}
		},
		{
			crease: 0,
			cols: ['Nostrils', 'Mouth inside', 'Belly', 'Eye rim'],
			opts: { len: OPTS.len, wide: OPTS.wide, eyes: OPTS.eyes, fin: ['Fin', 'toggle', 1] },
		},
	),
};
for (const f of Object.values(HEADFORMS))
	if (f.opts) f.opts = Object.fromEntries(Object.entries(f.opts).filter(e => e[1]));
export const formOf = cfg => {
	const f = cfg.headform && HEADFORMS[cfg.headform.s];
	return f && f.reshape ? f : null;
};

export const headGear = cfg => {
	const f = formOf(cfg);
	if (!f) return null;
	const o = cfg.headform.o || {};
	return {
		key: 'headform',
		form: f,
		make: (J, B, list) => {
			const E = headE(B);
			const g = f.reshape(J, E, o, B);
			pull(list, B, g, cfg.headform.s + JSON.stringify(o) + B.prims[0].name, f.normal?.(J, E, o, B));
			f.scalp && scalp(list, E, f.scalp(J, E, o));
			if (f.noMouth) for (const p of list) if (p.key === 'body' && /FaceMouth/.test(p.name)) p.idx = [];
			if (f.ears === 0) hideEars(list, E);
			return [].concat(f.pieces?.(J, E, o, B) || []).flatMap(sort);
		},
	};
};

export const earsOn = (cfg, make) => {
	const f = formOf(cfg);
	if (!f?.scalp) return make;
	return (J, B, list) => {
		const E = headE(B);
		const o = cfg.headform.o || {};
		const q = f.shape(E, o);
		const b0 = [0.066, E.eye[1] + 0.102 * E.k, E.eye[2] - 0.085];
		const b1 = f.scalp(J, E, o)(b0);
		const d = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]].map((v, i) => v + (q.ear?.[i] || 0));
		const out = make(J, B, list);
		for (const p of [].concat(out || [])) {
			if (!p?.pos) continue;
			for (let i = 0; i < p.n; i++) {
				const a = i * 3;
				p.pos[a] += Math.sign(p.pos[a]) * d[0];
				p.pos[a + 1] += d[1];
				p.pos[a + 2] += d[2];
			}
			if (p.addBones)
				p.addBones = p.addBones.map(q => ({
					...q,
					at: [q.at[0] + Math.sign(q.at[0]) * d[0], q.at[1] + d[1], q.at[2] + d[2]],
				}));
		}
		return out;
	};
};
const sort = p => {
	if (typeof p.later === 'function') return [{ later: () => [].concat(p.later() || []).flatMap(sort) }];
	const a = [];
	const b = [];
	for (let i = 0; i < p.idx.length; i += 3)
		(p.uv[p.idx[i] * 2] === FUR ? a : b).push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
	return [
		a.length && { ...p, idx: a, key: 'headfur', name: 'headfur_CLOTH', kind: 'skin' },
		b.length && { ...p, idx: b, key: 'headform' },
	].filter(Boolean);
};

export function hideEars(list, E) {
	flatEars(list);
	if (!E) return;
	const [, ey, ez] = E.eye;
	const { c, r } = E.ball;
	for (const p of list) {
		if (p.key !== 'body' || !/_SKIN/.test(p.name)) continue;
		const P = p.pos;
		const N = (p.nor = p.nor.slice());
		for (let i = 0; i < p.n; i++) {
			const a = i * 3;
			const x = P[a];
			const y = P[a + 1];
			const z = P[a + 2];
			const d = hypot(abs(x) - 0.078, y - ey + 0.014, z - ez + 0.086);
			const k = 1 - smooth(0.044, 0.07, d);
			if (!k) continue;
			const e = [x / r[0] ** 2, ((y - c[1]) / r[1] ** 2) * 0.45, (z - c[2]) / r[2] ** 2];
			const l = hypot(...e) || 1;
			const n = [0, 1, 2].map(j => lerp(N[a + j], e[j] / l, k));
			const m = hypot(...n) || 1;
			for (let j = 0; j < 3; j++) N[a + j] = n[j] / m;
		}
	}
} // light falls on that spot as on the round head it now is
function flatEars(list) {
	for (const p of list) {
		if (p.key !== 'body' || !/Face_00_SKIN/.test(p.name) || (p.n > 300 && !p.earless)) continue;
		if (p.n > 300) continue;
		const P = p.pos;
		const I = p.idx;
		const at = new Map();
		const w = new Int32Array(p.n);
		let m = 0;
		for (let i = 0; i < p.n; i++) {
			const k = [0, 1, 2].map(c => Math.round(P[i * 3 + c] * 2e4)).join();
			let q = at.get(k);
			if (q === undefined) at.set(k, (q = m++));
			w[i] = q;
		}
		const E = new Map();
		const N = Array.from({ length: m }, () => new Set());
		const X = Array.from({ length: m }, () => [0, 0, 0]);
		for (let i = 0; i < p.n; i++) X[w[i]] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
		for (let i = 0; i < I.length; i += 3)
			for (let c = 0; c < 3; c++) {
				const a = w[I[i + c]];
				const b = w[I[i + ((c + 1) % 3)]];
				if (a === b) continue;
				N[a].add(b);
				N[b].add(a);
				const k = min(a, b) * 4096 + max(a, b);
				E.set(k, (E.get(k) || 0) + 1);
			}
		const rim = new Set();
		for (const [k, n] of E)
			if (n === 1) {
				rim.add(Math.floor(k / 4096));
				rim.add(k % 4096);
			}
		if (rim.size < 6) {
			p.idx = [];
			continue;
		}
		const P0 = P.slice();
		for (let t = 0; t < 160; t++)
			for (let v = 0; v < m; v++) {
				if (rim.has(v)) continue;
				const q = [0, 0, 0];
				for (const u of N[v]) for (let c = 0; c < 3; c++) q[c] += X[u][c];
				for (let c = 0; c < 3; c++) X[v][c] = q[c] / N[v].size;
			}
		for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = X[w[i]][c];
		p.morphs = [];
		p.kind = 'skin';
		const nor = p.nor;
		p.nor = nor.slice();
		for (let i = 0; i < p.n; i++) {
			const x = P[i * 3];
			const z = P[i * 3 + 2] + 0.008;
			const l = hypot(x, z * 0.75) || 1;
			p.nor[i * 3] = x / l;
			p.nor[i * 3 + 1] = 0;
			p.nor[i * 3 + 2] = (z * 0.75) / l;
		}
		const keep = [];
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
			const ny = P[b + 1] - P[a + 1];
			const nz = P[b + 2] - P[a + 2];
			const my = P[c + 1] - P[a + 1];
			const mz = P[c + 2] - P[a + 2];
			if ((ny * mz - nz * my) * Math.sign(P[a]) > 0) keep.push(I[i], I[i + 1], I[i + 2]);
		}
		if (keep.length > I.length * 0.5) p.idx = keep;

		const S = [];
		for (const g of [1, -1]) {
			const L = [...rim].filter(v => X[v][0] * g > 0);
			if (L.length < 5) continue;
			const c = [0, 1, 2].map(k => L.reduce((t, v) => t + X[v][k], 0) / L.length);
			L.sort(
				(a, b) => Math.atan2(X[a][1] - c[1], X[a][2] - c[2]) - Math.atan2(X[b][1] - c[1], X[b][2] - c[2]),
			);
			const at0 = p.n + S.length;
			S.push([c[0] - g * 0.0022, c[1], c[2]]);
			for (const v of L)
				S.push([X[v][0] - g * 0.0022, c[1] + (X[v][1] - c[1]) * 1.32, c[2] + (X[v][2] - c[2]) * 1.32]);
			const add = [];
			for (let i = 0; i < L.length; i++) add.push(at0, at0 + 1 + i, at0 + 1 + ((i + 1) % L.length));
			p.idx = [...p.idx, ...add];
		}
		if (S.length) {
			const v0 = I[0];
			const n0 = p.n;
			const n1 = n0 + S.length;
			const more = (A, s, f) => {
				const O = new A.constructor(n1 * s);
				O.set(A.slice(0, n0 * s));
				for (let i = 0; i < S.length; i++) O.set(f ? f(S[i]) : A.slice(v0 * s, v0 * s + s), (n0 + i) * s);
				return O;
			};
			p.pos = more(p.pos, 3, q => q);
			p.nor = more(p.nor, 3, q => {
				const l = hypot(q[0], (q[2] + 0.008) * 0.75) || 1;
				return [q[0] / l, 0, ((q[2] + 0.008) * 0.75) / l];
			});
			p.uv = more(p.uv, 2);
			p.si = more(p.si, 4);
			p.sw = more(p.sw, 4);
			p.n = n1;
		}
	}
} // slivers that folded over are dropped

export function lines(f, J, E, o, B) {
	const g = f.reshape(J, E, o, B);
	const my = E.mouth[0];
	const P = [0, 0.5, 1].map(t => g([E.slit * t + 1e-5, my, E.zAt(E.slit * t, my)]));
	const b = (P[2][1] - P[0][1]) / max(1e-6, P[2][0] ** 2);
	const n = g([0, E.eye[1] - 0.044 * E.k, E.zAt(0, E.eye[1] - 0.044 * E.k)]);
	const q = f.shape?.(E, o);
	return {
		y: P[0][1],
		b,
		w: P[2][0],
		z: P[2][2] - 0.02,
		ny: f.crease === 0 || o.hide?.nose ? 0 : n[1],
		eye: q && { s: q.eye.s, h: q.eye.s * (q.eye.h ?? 1), tilt: q.eye.tilt },
		snout: q && { w: q.wide * 1.3, y: E.eye[1] - 0.06 * E.k, h: 0.046 * E.k },
	};
}
