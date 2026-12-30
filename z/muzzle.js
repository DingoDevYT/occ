// A kit of separate face parts: muzzles, beaks, noses and everything round them
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { REGIONS } from './shade.js';
import { headNow, headE } from './headparts.js';
import { make, spline, lock, form, ray, normalAt, fleece } from './critter.js';
import { FURMARKS } from './fur.js';
const { sin, cos, abs, min, max, PI, hypot, sqrt, sign } = Math;
const TAU = PI * 2;
const FUR = 7;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const nrm = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const row = (A, t) => {
	const f = clamp(t) * (A.length - 1);
	const i = min(A.length - 2, f | 0);
	const u = f - i;
	const a = A[max(0, i - 1)];
	const b = A[i];
	const c = A[i + 1];
	const d = A[min(A.length - 1, i + 2)];
	return (
		0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
	);
};
// A surface from a function: f(u, v) gives points, r the colour region
export function sheet(f, nu, nv, r, o = {}) {
	const pos = [];
	const nor = [];
	const idx = [];
	const t = [];
	const e = 1e-3;
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const u = i / nu;
			const v = j / nv;
			const d1 = add(f(u + e, v), f(u - e, v), -1);
			const d2 = add(f(u, min(1, v + e)), f(u, max(0, v - e)), -1);
			let n = crs(d1, d2);
			if (hypot(...n) < 1e-13) {
				const w = v < 0.5 ? v + 0.02 : v - 0.02;
				n = crs(add(f(u + e, w), f(u - e, w), -1), add(f(u, w + e), f(u, w - e), -1));
			}
			n = nrm(n);
			if (o.flip) n = n.map(q => -q);
			pos.push(...f(u, v));
			nor.push(...n);
			t.push(o.t ? o.t(u, v) : v);
			if (i < nu && j < nv) {
				const q = j * (nu + 1) + i;
				o.flip
					? idx.push(q, q + nu + 2, q + 1, q, q + nu + 1, q + nu + 2)
					: idx.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1);
			}
		}
	return { pos, nor, idx, t, r };
}
// A thin round line along points; w: thickness along it
export function wire(P, w, r, o = {}) {
	const N = o.n || P.length * 2;
	const nu = o.nu || 6;
	const W = typeof w === 'function' ? w : () => w;
	const up = o.up || [0, 0, 1];
	return sheet(
		(u, v) => {
			const c = spline(P, v);
			const T = nrm(add(spline(P, min(1, v + 0.01)), spline(P, max(0, v - 0.01)), -1));
			const S = nrm(crs(T, up));
			const B = crs(S, T);
			const a = u * TAU;
			const q = max(1e-5, W(v));
			return add(add(c, S, cos(a) * q * (o.thin ?? 1)), B, sin(a) * q * (o.flat ?? 1));
		},
		nu,
		N,
		r,
		{ flip: !o.flip },
	);
}
// the head a part sits on
export function seatOf(J, B, list) {
	const E = headE(B);
	const N = headNow(B, list);
	const petit = /critter/.test(N.form);
	const k = E.k;
	const U = 0.092 * k;
	let z;
	if (petit) {
		const F = form(E, ctx.formO || {});
		z = (x, y) =>
			(F.z(clamp(x, -F.W(y) * 0.97, F.W(y) * 0.97), clamp(y, F.y0 - F.dn * 0.95, F.y0 + F.up * 0.95)) ??
				F.zc) + 0.0036;
	} else
		z = (x, y) => {
			const q = N.z(x, y);
			if (q !== null) return q;
			const cy = N.eye[1] - 0.4 * U;
			let a = 0;
			let b = 1;
			for (let i = 0; i < 11; i++) {
				const m = (a + b) / 2;
				N.z(x * m, lerp(cy, y, m)) !== null ? (a = m) : (b = m);
			}
			return (N.z(x * a, lerp(cy, y, a)) ?? N.eye[2]) - (1 - a) * hypot(x, y - cy) * 1.3;
		}; // past the edge of the face the surface runs on backwards without a step
	return {
		E,
		N,
		petit,
		U,
		z,
		eye: N.eye,
		y0: E.eye[1],
		kw: petit ? 0.82 : 1,
		kh: petit ? 0.78 : 1,
		kl: petit ? 0.62 : 1,
		dy: petit ? -0.015 : 0,
		n(x, y) {
			const e = 0.002;
			const a = z(x + e, y) - z(x - e, y);
			const b = z(x, y + e) - z(x, y - e);
			return nrm([-a / (2 * e), -b / (2 * e), 1]);
		},
	};
}
// muzzles

const M = (n, q, more = {}) => ({
	n,
	q: { e: 2.15, t1: 0.72, tc: 0.3, jl: 0.93, jw: 0.97, pads: 0, flare: 0.34, y: 0.62, line: 1, ...q },
	...more,
});
const SHAPE = {
	cat: M(
		'Small cat',
		{
			L: 0.3,
			W: [0.42, 0.41, 0.39, 0.37, 0.34],
			T: [0.32, 0.3, 0.28, 0.26, 0.24],
			D: [0.24, 0.22, 0.19, 0.16, 0.13],
			C: [-0.02, -0.02, -0.02, -0.02, -0.02],
			pads: 0.46,
			tc: 0.3,
			t1: 0.3,
			phil: 1,
		},
		{ nose: 'cat', ns: 0.9 },
	),
	flat: M(
		'Flat',
		{
			L: 0.2,
			y: 0.52,
			W: [0.58, 0.58, 0.57, 0.55, 0.5],
			T: [0.34, 0.33, 0.32, 0.3, 0.28],
			D: [0.36, 0.35, 0.32, 0.28, 0.22],
			C: [-0.04, -0.04, -0.04, -0.04, -0.04],
			sag: 0.22,
			pads: 0.55,
			tc: 0.06,
			t1: 0.25,
			jl: 1.04,
			jw: 1,
			phil: 1,
			fold: 1,
		},
		{ nose: 'wide', ns: 0.85 },
	),
	short: M(
		'Short dog',
		{
			L: 0.48,
			W: [0.46, 0.41, 0.385, 0.37, 0.34],
			T: [0.44, 0.34, 0.3, 0.295, 0.28],
			D: [0.3, 0.26, 0.23, 0.2, 0.17],
			C: [-0.02, -0.02, -0.03, -0.04, -0.04],
			pads: 0.22,
			t1: 0.52,
			phil: 1,
		},
		{ nose: 'dog', ns: 1.15 },
	),
	long: M(
		'Long dog',
		{
			L: 0.92,
			y: 0.58,
			W: [0.4, 0.32, 0.27, 0.24, 0.21],
			T: [0.46, 0.3, 0.235, 0.215, 0.2],
			D: [0.28, 0.22, 0.185, 0.16, 0.13],
			C: [-0.01, -0.03, -0.05, -0.07, -0.08],
			tc: 0.32,
			t1: 0.74,
			phil: 1,
		},
		{ nose: 'dog', ns: 1 },
	),
	wolf: M(
		'Wolf',
		{
			L: 0.74,
			y: 0.58,
			W: [0.5, 0.41, 0.345, 0.315, 0.27],
			T: [0.52, 0.37, 0.295, 0.275, 0.25],
			D: [0.34, 0.27, 0.225, 0.19, 0.15],
			C: [-0.01, -0.02, -0.03, -0.04, -0.05],
			tc: 0.22,
			t1: 0.66,
			phil: 1,
			pads: 0.1,
		},
		{ nose: 'dog', ns: 1.15 },
	),
	fox: M(
		'Fox',
		{
			L: 0.74,
			y: 0.58,
			W: [0.44, 0.31, 0.215, 0.16, 0.12],
			T: [0.46, 0.29, 0.195, 0.155, 0.13],
			D: [0.27, 0.19, 0.135, 0.105, 0.08],
			C: [0, -0.02, -0.05, -0.08, -0.1],
			tc: 0.28,
			t1: 0.82,
		},
		{ nose: 'dog', ns: 0.72 },
	),
	bear: M(
		'Bear',
		{
			L: 0.5,
			y: 0.58,
			W: [0.54, 0.47, 0.43, 0.41, 0.38],
			T: [0.5, 0.41, 0.375, 0.365, 0.35],
			D: [0.34, 0.3, 0.26, 0.23, 0.19],
			C: [-0.05, -0.06, -0.07, -0.08, -0.08],
			e: 2.4,
			tc: 0.34,
			t1: 0.56,
			phil: 1,
		},
		{ nose: 'wide', ns: 1.1 },
	),
	broad: M(
		'Broad',
		{
			L: 0.46,
			y: 0.6,
			W: [0.66, 0.62, 0.58, 0.55, 0.5],
			T: [0.54, 0.46, 0.41, 0.385, 0.36],
			D: [0.4, 0.36, 0.32, 0.29, 0.24],
			C: [-0.1, -0.1, -0.1, -0.1, -0.1],
			e: 2.7,
			tc: 0.24,
			t1: 0.46,
			jl: 1.0,
			jw: 1,
			phil: 1,
		},
		{ nose: 'dog', ns: 1.85 },
	),
	bigcat: M(
		'Big cat',
		{
			L: 0.54,
			y: 0.56,
			W: [0.58, 0.53, 0.5, 0.475, 0.44],
			T: [0.56, 0.46, 0.41, 0.385, 0.36],
			D: [0.4, 0.36, 0.33, 0.3, 0.26],
			C: [-0.08, -0.09, -0.1, -0.11, -0.11],
			e: 2.5,
			pads: 0.34,
			tc: 0.24,
			t1: 0.5,
			jl: 0.94,
			phil: 1,
		},
		{ nose: 'cat', ns: 1.55 },
	),
	rabbit: M(
		'Rabbit',
		{
			L: 0.27,
			y: 0.6,
			W: [0.33, 0.33, 0.325, 0.31, 0.28],
			T: [0.32, 0.31, 0.3, 0.28, 0.26],
			D: [0.2, 0.18, 0.15, 0.12, 0.1],
			C: [-0.05, -0.05, -0.05, -0.05, -0.05],
			pads: 0.75,
			tc: 0.5,
			t1: 0.2,
			jl: 0.74,
			jw: 0.66,
			phil: 1,
		},
		{ nose: 'heart', ns: 0.72, nc: ['#f08a96', '#a84a58'] },
	),
	rodent: M(
		'Rodent',
		{
			L: 0.66,
			y: 0.58,
			W: [0.42, 0.28, 0.19, 0.14, 0.105],
			T: [0.42, 0.27, 0.185, 0.14, 0.115],
			D: [0.25, 0.16, 0.105, 0.075, 0.05],
			C: [-0.01, -0.02, -0.04, -0.06, -0.06],
			jl: 0.62,
			tc: 0.4,
			t1: 0.84,
		},
		{ nose: 'button', ns: 0.8, nc: ['#f08a96', '#a84a58'] },
	),
	otter: M(
		'Otter',
		{
			L: 0.34,
			y: 0.56,
			W: [0.72, 0.71, 0.68, 0.63, 0.56],
			T: [0.33, 0.32, 0.305, 0.285, 0.26],
			D: [0.26, 0.24, 0.21, 0.18, 0.15],
			C: [-0.06, -0.06, -0.06, -0.06, -0.06],
			pads: 0.6,
			tc: 0.18,
			t1: 0.28,
			jl: 0.86,
			phil: 1,
		},
		{ nose: 'wide', ns: 1 },
	),
	pig: M(
		'Pig',
		{
			L: 0.5,
			y: 0.54,
			W: [0.46, 0.4, 0.36, 0.345, 0.345],
			T: [0.46, 0.37, 0.325, 0.31, 0.31],
			D: [0.3, 0.25, 0.2, 0.16, 0.12],
			C: [-0.13, -0.13, -0.13, -0.13, -0.13],
			t1: 0.94,
			te: 6,
			tc: 0.34,
			jl: 0.66,
			jw: 0.85,
		},
		{ nose: 'pig', ns: 1.22, nc: ['#f0a0a4', '#a85a64'] },
	),
	boar: M(
		'Boar',
		{
			L: 0.84,
			y: 0.5,
			W: [0.52, 0.42, 0.345, 0.315, 0.315],
			T: [0.54, 0.41, 0.32, 0.285, 0.285],
			D: [0.36, 0.29, 0.23, 0.18, 0.13],
			C: [-0.12, -0.14, -0.16, -0.17, -0.17],
			t1: 0.955,
			te: 6,
			tc: 0.2,
			jl: 0.76,
			jw: 0.9,
		},
		{ nose: 'pig', ns: 1.14, nc: ['#8a5a50', '#4a2a28'] },
	),
	cow: M(
		'Cow',
		{
			L: 0.68,
			y: 0.52,
			W: [0.52, 0.465, 0.47, 0.5, 0.49],
			T: [0.54, 0.43, 0.375, 0.365, 0.335],
			D: [0.34, 0.32, 0.3, 0.28, 0.23],
			C: [-0.1, -0.12, -0.14, -0.15, -0.15],
			e: 2.8,
			t1: 0.58,
			te: 3.2,
			tc: 0.42,
			jl: 0.92,
		},
		{ nose: 'wide', ns: 1.65 },
	),
	horse: M(
		'Horse',
		{
			L: 1.08,
			y: 0.44,
			W: [0.54, 0.47, 0.41, 0.41, 0.38],
			T: [0.66, 0.56, 0.48, 0.45, 0.39],
			D: [0.58, 0.5, 0.41, 0.36, 0.29],
			C: [-0.04, -0.1, -0.17, -0.24, -0.27],
			e: 2.6,
			t1: 0.74,
			tc: 0.54,
			jl: 0.95,
		},
		{ nose: 'nostrils', ns: 1.35 },
	),
	deer: M(
		'Deer',
		{
			L: 0.76,
			y: 0.55,
			W: [0.44, 0.34, 0.275, 0.245, 0.215],
			T: [0.48, 0.355, 0.275, 0.24, 0.21],
			D: [0.3, 0.235, 0.185, 0.155, 0.125],
			C: [-0.02, -0.05, -0.09, -0.12, -0.13],
			tc: 0.5,
			t1: 0.7,
			jl: 0.9,
		},
		{ nose: 'dog', ns: 0.95 },
	),
	goat: M(
		'Goat',
		{
			L: 0.74,
			y: 0.5,
			W: [0.43, 0.34, 0.285, 0.265, 0.235],
			T: [0.48, 0.39, 0.325, 0.28, 0.225],
			D: [0.35, 0.29, 0.24, 0.205, 0.17],
			C: [-0.05, -0.1, -0.16, -0.21, -0.23],
			tc: 0.5,
			t1: 0.68,
			jl: 0.94,
			e: 2.4,
		},
		{ nose: 'cat', ns: 1.2 },
	),
	sheep: M(
		'Sheep',
		{
			L: 0.62,
			y: 0.52,
			W: [0.47, 0.405, 0.355, 0.32, 0.27],
			T: [0.56, 0.51, 0.44, 0.345, 0.24],
			D: [0.3, 0.26, 0.215, 0.18, 0.14],
			C: [-0.08, -0.12, -0.16, -0.18, -0.18],
			tc: 0.48,
			t1: 0.6,
			jl: 0.92,
			e: 2.4,
		},
		{ nose: 'cat', ns: 1.0 },
	),
	anteater: M(
		'Anteater',
		{
			L: 1.6,
			y: 0.55,
			W: [0.42, 0.28, 0.2, 0.15, 0.115],
			T: [0.46, 0.29, 0.2, 0.155, 0.12],
			D: [0.3, 0.21, 0.155, 0.12, 0.09],
			C: [-0.01, -0.08, -0.22, -0.42, -0.64],
			tc: 0.88,
			t1: 0.9,
			jl: 0.97,
			jw: 0.98,
		},
		{ nose: 'button', ns: 0.8 },
	),
	bat: M(
		'Bat',
		{
			L: 0.24,
			y: 0.56,
			W: [0.4, 0.4, 0.39, 0.37, 0.34],
			T: [0.35, 0.35, 0.34, 0.33, 0.31],
			D: [0.23, 0.21, 0.18, 0.15, 0.12],
			C: [-0.06, -0.06, -0.06, -0.05, -0.05],
			t1: 0.3,
			tc: 0.14,
			jl: 0.86,
		},
		{ nose: 'leaf', ns: 1.15 },
	),
	seal: M(
		'Seal',
		{
			L: 0.4,
			y: 0.54,
			W: [0.7, 0.68, 0.64, 0.58, 0.5],
			T: [0.42, 0.4, 0.37, 0.33, 0.28],
			D: [0.28, 0.24, 0.19, 0.15, 0.11],
			C: [-0.12, -0.12, -0.12, -0.12, -0.12],
			pads: 0.8,
			tc: 0.36,
			t1: 0.3,
			jl: 0.76,
			jw: 0.68,
			phil: 1,
		},
		{ nose: 'heart', ns: 1 },
	),
	croc: M(
		'Crocodile',
		{
			L: 1.6,
			y: 0.5,
			W: [0.64, 0.49, 0.375, 0.315, 0.295, 0.33, 0.3],
			T: [0.54, 0.37, 0.26, 0.205, 0.19, 0.22, 0.17],
			D: [0.5, 0.36, 0.25, 0.19, 0.165, 0.155, 0.11],
			C: [-0.02, -0.05, -0.05, -0.07, -0.06, -0.07, -0.07],
			e: 2.8,
			t1: 0.86,
			te: 3,
			tc: 0.04,
			jl: 0.96,
			jw: 0.94,
			flare: 0.36,
		},
		{ nose: 'bumps', ns: 1.2 },
	),
	lizard: M(
		'Lizard',
		{
			L: 0.6,
			y: 0.54,
			W: [0.86, 0.78, 0.66, 0.52, 0.36],
			T: [0.5, 0.41, 0.33, 0.25, 0.18],
			D: [0.44, 0.36, 0.27, 0.2, 0.14],
			C: [-0.05, -0.06, -0.07, -0.08, -0.08],
			e: 2.5,
			t1: 0.7,
			tc: 0.03,
			jl: 0.97,
			jw: 0.97,
			flare: 0.34,
		},
		{ nose: 'slits', ns: 1 },
	),
	snake: M(
		'Snake',
		{
			L: 0.6,
			y: 0.54,
			W: [0.88, 0.82, 0.7, 0.54, 0.37],
			T: [0.42, 0.36, 0.3, 0.245, 0.185],
			D: [0.38, 0.32, 0.25, 0.19, 0.13],
			C: [-0.04, -0.05, -0.06, -0.06, -0.06],
			e: 2.2,
			t1: 0.56,
			tc: 0,
			jl: 0.97,
			jw: 0.98,
			flare: 0.3,
		},
		{ nose: 'slits', ns: 0.85 },
	),
	dragon: M(
		'Dragon',
		{
			L: 1.0,
			y: 0.5,
			W: [0.56, 0.435, 0.35, 0.34, 0.285],
			T: [0.54, 0.385, 0.295, 0.31, 0.245],
			D: [0.52, 0.42, 0.32, 0.25, 0.19],
			C: [-0.02, -0.05, -0.08, -0.1, -0.1],
			e: 2.7,
			t1: 0.76,
			tc: 0.1,
			jl: 0.9,
			flare: 0.34,
		},
		{ nose: 'bumps', ns: 1.5 },
	),
	shark: M(
		'Shark',
		{
			L: 1.0,
			y: 0.46,
			W: [0.72, 0.62, 0.5, 0.355, 0.19],
			T: [0.62, 0.5, 0.385, 0.26, 0.13],
			D: [0.46, 0.38, 0.28, 0.18, 0.09],
			C: [-0.26, -0.24, -0.18, -0.1, -0.04],
			e: 2.2,
			t1: 0.84,
			tc: 0.02,
			jl: 0.6,
			jw: 0.86,
			flare: 0.36,
		},
		{ nose: 'none', ns: 0.8 },
	),
	frog: M(
		'Frog',
		{
			L: 0.22,
			y: 0.54,
			W: [0.98, 0.97, 0.93, 0.86, 0.74],
			T: [0.32, 0.3, 0.28, 0.25, 0.21],
			D: [0.34, 0.31, 0.27, 0.22, 0.16],
			C: [-0.04, -0.04, -0.04, -0.04, -0.04],
			grin: 0.16,
			e: 2.3,
			t1: 0.1,
			te: 2.2,
			tc: 0,
			jl: 0.99,
			jw: 0.99,
			flare: 0.1,
		},
		{ nose: 'dots', ns: 0.9 },
	),
	fish: M(
		'Fish',
		{
			L: 0.5,
			y: 0.5,
			W: [0.52, 0.42, 0.34, 0.3, 0.29],
			T: [0.5, 0.375, 0.285, 0.245, 0.225],
			D: [0.42, 0.32, 0.245, 0.21, 0.185],
			C: [0, 0, 0, 0, 0],
			t1: 0.88,
			te: 3,
			tc: 0.62,
			jl: 0.97,
			jw: 1,
			lips: 1,
		},
		{ nose: 'none', ns: 0.7 },
	),
};
const OPTS = {
	size: ['Size', -1, 1, 0],
	len: ['Length', -1, 1, 0],
	wide: ['Width', -1, 1, 0],
	tall: ['Height', -1, 1, 0],
	high: ['Position', -1, 1, 0],
	smile: ['Smile', -1, 1, 0.2],
};
const MOUTH = {
	mouth: [
		'Mouth',
		[
			['closed', 'Closed'],
			['grin', 'Grin'],
			['snarl', 'Snarl'],
		],
		'closed',
	],
};

const SAY = {
	A: [1, 0.05, 0, 0],
	I: [0.24, 0.1, -0.1, 0.1],
	U: [0.34, 0, 0.35, 0],
	E: [0.48, 0.1, 0, 0],
	O: [0.8, 0, 0.3, 0],
	Joy: [0.78, 0.75, 0, 0],
	Fun: [0.1, 0.85, 0, 0],
	Angry: [0.18, -0.5, 0, 0.8],
	Sorrow: [0.1, -0.8, 0, 0],
	Surprised: [0.85, 0, 0.2, 0],
	Up: [0, 0.4, 0, 0],
	Down: [0, -0.6, 0, 0],
	Large: [0.9, 0.2, -0.1, 0],
	Small: [0.06, 0, 0.3, 0],
};
const said = n => {
	const m = /Fcl_(MTH|ALL)_(\w+)/.exec(n);
	return m ? SAY[m[2]] || null : null;
};

export const snoutNow = () => ctx.snout || null;

export function snout(q, S, o = {}, names = [], c = {}) {
	const { U, eye } = S;
	const g = k => clamp(+o[k] || 0, -1, 1);
	const sz = 1 + 0.28 * g('size');
	const kw = U * S.kw * sz * (1 + 0.3 * g('wide'));
	const kh = U * S.kh * sz * (1 + 0.28 * g('tall'));
	const L = q.L * U * S.kl * sz * (o.k ?? 1) * (1 + 0.48 * g('len')) * (S.petit && q.L > 0.7 ? 0.82 : 1);
	const y0 = S.y0 - (q.y + S.dy - 0.12 * g('high')) * U;
	const zp = S.z(0, y0);
	const Lf = min(L * 0.5, 0.085 * U * (S.petit ? 0.8 : 1.3));
	const fl = q.flare * (S.petit ? 0.45 : 1);
	const smile = o.smile ?? 0.2;
	const deep = S.petit || q.beak ? 0 : smooth(0.26, 0.66, q.L) * (q.deep ?? 1);
	const hang = q.beak ? q.hook + (q.hook ? 0.22 * g('hook') : 0) : 0;
	const UP = q.beak ? 0 : FUR;
	const LOW = q.beak ? 3 : FUR;
	const te = q.te || 2.6;
	const cap = (t, t1) => (t < t1 ? 1 : max(0, 1 - ((t - t1) / (1 - t1)) ** te) ** (1 / te));
	const corner = t => smooth(q.tc + 0.42, q.tc, t) * smooth(q.tc - 0.22, q.tc - 0.02, t);
	// the mouth line: height at depth t and side x (-1..1)
	const seam = (t, x, up) =>
		y0 +
		row(q.C, t) * kh -
		(q.sag || 0) * kh * abs(x) ** 2.2 +
		(q.grin || 0) * kh * abs(x) ** 3 +
		(0.1 * smile + 0.16 * up) * kh * corner(t);

	const mood = q.beak ? 'closed' : o.mouth || 'closed';
	const grin = mood === 'grin' ? 1 : mood === 'snarl' ? 1.15 : 0;
	const ajar = mood === 'snarl' ? 0.2 : 0;
	const c0 = max(q.tc, 0.1);
	const bare = t => grin * smooth(c0 - 0.02, c0 + 0.16, t) * (1 - 0.45 * smooth(0.78, 1, t));
	const fold = t =>
		mood === 'snarl' ? [0.2, 0.33, 0.46].reduce((s, a) => s + Math.exp(-(((t - a) / 0.036) ** 2)), 0) : 0;
	// v: 0 at the outer edge on the face, vf where the muzzle proper begins, 1 the tip
	const vf = 0.26;
	const side = (low, jaw) => (th, v, say) => {
		const [op0, up, nar, snarl] = say || [0, 0, 0, 0];
		const op = min(1, op0 + ajar);
		const tau = clamp(v / vf);
		const main = v > vf;
		const ll = low ? q.jl : 1;
		const d = main ? lerp(Lf, L * ll, 1 - (1 - (v - vf) / (1 - vf)) ** 1.5) : Lf * (1 - cos((tau * PI) / 2));
		const t = d / L;
		const tl = t / ll;
		const sc = main ? 1 : 1 + fl * (1 - sin((tau * PI) / 2));
		const ct = cap(low ? tl : t, q.t1);
		const jr = low ? lerp(1, q.jw, smooth(q.tc - 0.05, q.tc + 0.25, t)) : 1;
		const n = 1 - nar * 0.45 * smooth(0.3, 1, t);
		const cs = cos(th);
		const sn = sin(th);
		const p = 2 / q.e;
		const X = sign(cs) * abs(cs) ** p;
		const Y = abs(sn) ** p;
		const w =
			row(q.W, t) * kw * sc * ct * jr * n * (S.petit && !q.beak ? lerp(0.74, 1.04, smooth(0, 0.4, t)) : 1);
		let h =
			row(low ? q.D : q.T, t) *
			kh *
			sc *
			(q.beak
				? S.petit
					? lerp(0.62, 1, smooth(0, 0.4, t))
					: 1
				: S.petit
					? lerp(low ? 0.9 : 0.6, 1.08, smooth(0, 0.45, t))
					: low
						? 1.12
						: 1.1) *
			(low ? lerp(1, ct, 0.9) : ct) *
			(low ? 1 : 1);
		if (deep) h += kh * sc * deep * (low ? 0.17 * (1 - smooth(0, 0.52, t)) : 0.26 * (1 - smooth(0, 0.46, t)));
		let x = X * w * (low ? 1 : 1 - 0.5 * deep * smooth(0.3, 0.85, Y) * (1 - smooth(0.05, 0.6, t)));
		let y =
			seam(t, X, up) +
			(low ? -Y : Y) * h -
			(low ? 0 : hang * kh * smooth(0.52, 1, t) ** 1.7) +
			(grin
				? (low ? -0.105 : 0.125) * kh * bare(t) * (1 - 0.55 * Y) + (low ? 0 : 0.05 * kh * fold(t) * Y * Y)
				: 0);
		let z = 0;
		if (!low && snarl) y += snarl * 0.05 * kh * (1 - Y) * smooth(0.35, 0.8, t);
		if (low && !S.petit && !q.beak) {
			const lim = S.y0 - U * lerp(0.99, 1.22, smooth(0.15, 0.65, t));
			if (y < lim) y = lim + (y - lim) * 0.12;
		}
		const b = q.beak ? 1 : smooth(0.02, 0.34, t);
		const zs = S.z(x, y);
		z =
			lerp(zs, zp, b) +
			d * (1 + (low ? 0 : q.pads * (abs(cs) ** 1.4 * 0.5 - 0.16) * smooth(0.45, 1, t))) -
			(q.beak ? 0.1 * U : 0.002) * (1 - tau);
		if (q.pads && !low) x += sign(X) * q.pads * 0.05 * kw * smooth(0.5, 0.9, t) * sin(PI * abs(X)) * ct;
		if (low && op) {
			const a = op * 0.46 * smooth(q.tc - 0.12, q.tc + 0.1, t) * (q.L > 0.9 ? 0.72 : 1);
			const hy = y0 + row(q.C, q.tc) * kh;
			const hz = zp + L * q.tc;
			const ca = cos(a);
			const sa = sin(a);
			const dy = y - hy;
			const dz = z - hz;
			y = hy + dy * ca - dz * sa;
			z = hz + dy * sa + dz * ca;
		}
		return [x, y, z];
	};
	const up = side(0);
	const lo = side(1);
	const nu = 26;
	const nv = 24;
	const P = { fur: [], own: [] };
	const upF = (u, v, s) => up(PI * u, v, s);
	const loF = (u, v, s) => lo(PI + PI * u, v, s);
	const vOf = (t, ll = 1) => {
		const d = t * L;
		if (d <= Lf) return (vf * Math.acos(clamp(1 - d / Lf, -1, 1))) / (PI / 2);
		return vf + (1 - vf) * (1 - (1 - clamp((d - Lf) / (L * ll - Lf))) ** (1 / 1.5));
	};
	// inside of the mouth: a roof, a floor and a tongue
	const back0 = q.beak ? max(0, q.tc - 0.1) : max(q.L < 0.25 ? 0.34 : 0.08, q.tc - 0.1);
	const v0 = vOf(back0);
	const v0l = vOf(back0, q.jl);
	const flatS = (f, low, v1, s) => (u, v) => {
		const w = lerp(v1, low && !q.beak ? 0.9 : 0.985, v);
		const a = f(low ? 0 : 1, w, s);
		const b = f(low ? 1 : 0, w, s);
		const m = f(0.5, w, s);
		const x = low ? 1 - u : u;
		const e = 1 - (2 * x - 1) ** 2;
		const p = add(a, add(b, a, -1), low ? u : u);
		return [
			p[0] * 0.965,
			p[1] + (low ? -1 : 1) * (0.0009 + 0.3 * e * abs(m[1] - (a[1] + b[1]) / 2)),
			p[2] - 0.001 - (low && !q.beak ? 0.035 * U * v : 0),
		];
	};
	const lineR = 0.0105 * U * (S.petit ? 1.12 : 1) * (q.line || 1);
	const lip = (sd, v, s) => {
		const p = upF(sd > 0 ? 0 : 1, v, s);
		const n = nrm([sd * 0.8, -0.1, 0.6]);
		return add(p, n, lineR * 0.1);
	};
	const shell = [];
	const list = s => {
		const T0 = [];
		const vs = vOf(max(q.tc, 0.09));
		const path = [];
		for (let i = 0; i <= 9; i++) path.push(lip(1, lerp(vs, 0.992, (i / 9) ** 0.8), s));
		for (let i = 9; i >= 0; i--) path.push(lip(-1, lerp(vs, 0.992, (i / 9) ** 0.8), s));
		path[9] = path[10] = [0, (path[9][1] + path[10][1]) / 2, max(path[9][2], path[10][2])];
		path.splice(10, 1);
		const pale = low => (u, v) => {
			const tau = clamp(v / vf);
			const d = v > vf ? lerp(Lf, L, 1 - (1 - (v - vf) / (1 - vf)) ** 1.5) : Lf * tau;
			const w = low ? 0.5 : abs(u - 0.5) * 2;
			const p = abs(((w * 2.0 + 0.5) % 1) - 0.5) * 2;
			const mid = low ? 0.3 : lerp(q.top ?? 0.46, 0.1, smooth(0, 0.55, w));
			return 2.5 + clamp((d / L - mid - 0.11 * (p - 0.5)) * 1.6, -0.45, 0.45);
		};
		const tipAt = q.tip ? vOf(q.tip) : 1;
		const cut = (f, a, b) => (u, v) => f(u, lerp(a, b, v), s);
		const fur = q.beak
			? []
			: [
					sheet((u, v) => upF(u, v, s), nu + 10, nv + 4, FUR, { t: pale(0) }),
					sheet((u, v) => loF(u, v, s), nu, nv - 4, FUR, { t: pale(1) }),
				];
		{
			const roof = flatS((u, v, z) => upF(u, v, z), 0, v0, s);
			const slim = v => (q.beak ? 1 : lerp(0.8, 1, smooth(0, 0.45, v)));
			(q.beak ? shell : fur).push(
				sheet(
					(u, v) => {
						const p = roof(u, v);
						return [p[0] * slim(v), p[1], p[2]];
					},
					10,
					9,
					UP,
					{ flip: 1, t: (u, v) => (v < 0.4 ? 2.05 : 3) },
				),
			);
		}
		// a fur wall across the open back, so nobody looks into the mouth from behind the cheek
		if (!q.beak) {
			const mid = [0, y0, zp - 0.012];
			const edge = u => (u < 0.5 ? upF(u * 2, 0.02, null) : loF(u * 2 - 1, 0.02, null));
			fur.push(
				sheet(
					(u, v) => {
						const p = edge(((u % 1) + 1) % 1);
						return [lerp(p[0], mid[0], v), lerp(p[1], mid[1], v), lerp(p[2], mid[2], v) - 0.0012];
					},
					40,
					4,
					FUR,
					{ flip: 1, t: () => 2.05 },
				),
			);
		}
		const own = [
			sheet(
				(u, v) => {
					const f = flatS((a, b, z) => upF(a, b, z), 0, v0, s);
					const p = f(0.5 + (u - 0.5) * 0.84, v * 0.84);
					return [p[0], p[1] - 0.0012, p[2]];
				},
				10,
				9,
				1,
				{ flip: 1 },
			),
			sheet(
				flatS((u, v, z) => loF(u, v, z), 1, v0l, s),
				10,
				9,
				1,
				{ flip: 1 },
			),
		];
		if (q.line)
			own.push(
				wire(path, v => lineR * (q.lips ? 3 : 1) * (0.35 + 0.65 * smooth(0, 0.16, min(v, 1 - v))), 0, {
					n: 34,
					up: [0, 1, 0],
				}),
			);
		{
			const a = q.tc * L + 0.16 * (1 - q.tc) * L;
			const len = q.jl * (q.beak ? 0.9 : q.L < 0.25 ? 0.4 : q.L < 0.35 ? 0.66 : 0.76) * L - a;
			const w = q.L < 0.25 ? 0.3 : q.L < 0.35 ? 0.46 : 0.62;
			own.push(
				sheet(
					(u, v) => {
						const t = (a + len * v) / L;
						const vv = vOf(t, q.jl);
						const A = loF(0, vv, s);
						const B2 = loF(1, vv, s);
						const M2 = [(A[0] + B2[0]) / 2, (A[1] + B2[1]) / 2, (A[2] + B2[2]) / 2];
						const hw = (abs(B2[0] - A[0]) / 2) * w * sqrt(max(0, 1 - max(0, (v - 0.55) / 0.45) ** 2));
						const th = PI * u * 2;
						const y = sin(th);
						const dp = max(0, M2[1] - loF(0.5, vv, s)[1] - (q.sag || 0) * kh * 0.2) * (q.L < 0.25 ? 0.35 : 1);
						return [cos(th) * hw, M2[1] - (0.44 - 0.2 * y) * dp, M2[2] - 0.0015];
					},
					12,
					8,
					2,
					{ flip: 0 },
				),
			);
		}
		if (grin) {
			const walk = low => {
				const Q = [];
				const D = [0];
				for (let i = 0; i <= 60; i++) {
					const tt = lerp(c0 - 0.03, 0.995, 1 - (1 - i / 60) ** 1.6);
					const p = low ? loF(1, vOf(tt, q.jl), null) : upF(0, vOf(tt), null);
					Q.push([tt, p]);
					if (i)
						D.push(D[i - 1] + hypot(p[0] - Q[i - 1][1][0], p[1] - Q[i - 1][1][1], p[2] - Q[i - 1][1][2]));
				}
				return {
					all: D[60],
					at: f => {
						const w = clamp(f) * D[60];
						let i = 1;
						while (i < 60 && D[i] < w) i++;
						const k = (w - D[i - 1]) / (D[i] - D[i - 1] || 1);
						return lerp(Q[i - 1][0], Q[i][0], k);
					},
				};
			};
			const W0 = walk(0);
			const W1 = walk(1);
			const F0 =
				(low, from = 0) =>
				(u, v) => {
					const sd = u < 0.5 ? 1 : -1;
					const e = 1 - abs(u - 0.5) * 2;
					const tt = (low ? W1 : W0).at(lerp(from, 1, e));
					const vv = vOf(tt, low ? q.jl : 1);
					const p = low ? loF(sd > 0 ? 1 : 0, vv, s) : upF(sd > 0 ? 0 : 1, vv, s);
					const inn = 1 - 0.085 * (1 + 0.5 * v);
					return [p, tt, sd, inn];
				};
			const N = Math.round(clamp((W0.all / U) * 6.5, 4, 11));
			const strip = low => (u, v) => {
				const [p, tt, , inn] = F0(low, 0.17)(u, v);
				const g = (1 - abs(u - 0.5) * 2) * N;
				const saw = 1 - abs(2 * (g - Math.floor(g)) - 1);
				const dog = Math.exp(-(((tt - (low ? 0.78 : 0.84)) / 0.045) ** 2));
				const l =
					(0.018 + 0.058 * saw ** 0.8 * lerp(1, 0.72, smooth(0.88, 0.97, tt)) + 0.085 * dog) *
					(low ? 0.8 : 1) *
					kh *
					bare(tt) *
					1.15 *
					smooth(0, 0.1, 1 - abs(u - 0.5) * 2);
				return [
					p[0] * inn,
					p[1] + (low ? 1 : -1) * (l * v - 0.012 * kh * (1 - v)),
					p[2] - (0.026 + 0.012 * v) * U,
				];
			};
			const dim = (u, v) => smooth(-0.1, 0.75, v) * smooth(0.02, 0.45, 1 - abs(u - 0.5) * 2);
			/* darker under the lip and towards the corner */ own.push(
				...[0, 1].flatMap(low => [0, 1].map(flip => sheet(strip(low), N * 16, 3, 4, { flip, t: dim }))),
			);
			const wall = (u, v) => {
				const a = F0(0)(u, 0);
				const b = F0(1)(u, 0);
				const k2 = 0.8;
				return [
					lerp(a[0][0], b[0][0], v) * k2,
					lerp(a[0][1] + 0.04 * kh, b[0][1] - 0.04 * kh, v),
					lerp(a[0][2], b[0][2], v) - 0.055 * U,
				];
			};
			own.push(...[0, 1].map(flip => sheet(wall, 48, 3, 1, { flip, t: () => 0.06 })));
		}
		if (q.phil) {
			const A = c.nv ?? 0.86;
			const pts = [0, 0.33, 0.66, 1].map(i => {
				const v = lerp(vOf(A), 1, i);
				const p = upF(0.5, v, s);
				return [0, p[1], p[2] + lineR * 0.3];
			});
			own.push(wire(pts, lineR * 0.72, 0, { n: 8, up: [1, 0, 0] }));
		}
		if (q.beak) {
			own.push(
				...shell.splice(0),
				sheet(cut(upF, 0, tipAt), nu, nv, 0),
				sheet(cut(loF, 0, 1), nu, nv - 4, 3),
			);
			if (q.tip) own.push(sheet(cut(upF, tipAt, 1), nu, 8, 4));
			const hv = vOf(0.3);
			for (const sd of [0.24, 0.76]) {
				const p = upF(sd, hv, s);
				const p2 = upF(sd, vOf(0.42), s);
				const n = nrm(crs(add(upF(sd + 0.02, hv, s), upF(sd - 0.02, hv, s), -1), add(p2, p, -1)));
				own.push(
					wire(
						[add(p, n, -0.002 * U), add(p, add(p2, p, -1), 0.5), add(p2, n, -0.002 * U)].map(e =>
							add(e, n, 0.004 * U),
						),
						v => 0.02 * U * sin(PI * clamp(v, 0.03, 0.97)),
						1,
						{ n: 6 },
					),
				);
			}
		}
		return [fur, own];
	};
	const [fur, own] = list(null);
	const F = fur.length
		? make(fur, { key: 'headfur', name: 'headfur_CLOTH', kind: 'skin', cast: 0, look: { snout: 1 } })
		: null;
	const O = make(own, { key: c.key || 'muzzle', name: 'muzzle_CLOTH', cast: 0 });
	// one shifted copy for each mouth shape that does something; shapes that share values share the work
	if (names.length) {
		const memo = new Map();
		const none = [F && new Float32Array(F.n * 3), new Float32Array(O.n * 3)];
		const diff = (A, p) => {
			const d = new Float32Array(A.n * 3);
			let a = 0;
			for (const q2 of p) {
				for (let i = 0; i < q2.pos.length; i++) d[a + i] = q2.pos[i] - A.pos[a + i];
				a += q2.pos.length;
			}
			return d;
		};
		const sets = names.map(n => {
			const s = said(n);
			if (!s) return none;
			const k = s.join();
			if (!memo.has(k)) {
				const [f, w] = list(s);
				memo.set(k, [F && diff(F, f), diff(O, w)]);
			}
			return memo.get(k);
		});
		if (F) F.morphs = sets.map(s => s[0]);
		O.morphs = sets.map(s => s[1]);
	}
	const tip = upF(0.5, vOf(0.93));
	const at = z => vOf(clamp((z - zp) / L));
	ctx.snout = {
		key: c.style,
		tip: [0, seam(1, 0, 0), zp + L],
		root: { y: y0, w: q.W[0] * kw, h: q.T[0] * kh, z: zp },
		top: z => upF(0.5, at(z))[1],
		half: z => abs(upF(0, at(z))[0]),
		under: z => loF(0.5, vOf(clamp((z - zp) / L), q.jl))[1],
		lip: (sd, t) => upF(sd > 0 ? 0 : 1, vOf(t)),
		low: (sd, t) => loF(sd > 0 ? 1 : 0, vOf(t, q.jl)),
		skin: (u, t) => upF(u, vOf(t)),
		jaw: (u, t) => loF(u, vOf(t, q.jl)),
		nose: {
			p: tip,
			n: nrm(
				crs(
					add(upF(0.52, vOf(0.93)), upF(0.48, vOf(0.93)), -1),
					add(upF(0.5, vOf(0.96)), upF(0.5, vOf(0.9)), -1),
				),
			),
		},
		L,
		U,
		q,
		bare: grin,
		seam: t => seam(t, 0, 0),
		// moves a piece that hangs on the lower jaw together with it
		follow: p => {
			if (!names.length) return p;
			const hy = y0 + row(q.C, q.tc) * kh;
			const hz = zp + L * q.tc;
			const memo = new Map();
			const none = new Float32Array(p.n * 3);
			p.morphs = names.map(n => {
				const s = said(n);
				if (!s || !s[0]) return none;
				if (!memo.has(s[0])) {
					const a = s[0] * 0.46 * (q.L > 0.9 ? 0.72 : 1);
					const ca = cos(a);
					const sa = sin(a);
					const d = new Float32Array(p.n * 3);
					for (let i = 0; i < p.n * 3; i += 3) {
						const y = p.pos[i + 1] - hy;
						const z = p.pos[i + 2] - hz;
						d[i + 1] = y * ca - z * sa - y;
						d[i + 2] = y * sa + z * ca - z;
					}
					memo.set(s[0], d);
				}
				return memo.get(s[0]);
			});
			return p;
		},
	};
	return [F, O].filter(Boolean);
}
// noses

const blob3 = (c, r, reg, f, nu = 18, nv = 12) =>
	sheet(
		(u, v) => {
			const a = u * TAU;
			const b = (v - 0.5) * PI;
			const n = [sin(a) * cos(b), sin(b), cos(a) * cos(b)];
			const q = f ? f(n) : n;
			return [c[0] + q[0] * r[0], c[1] + q[1] * r[1], c[2] + q[2] * r[2]];
		},
		nu,
		nv,
		reg,
	);
const hole = (x, y, z, r = [0.13, 0.1, 0.05], a = 0) =>
	[1, -1]
		.map(s =>
			blob3(
				[0, 0, 0],
				r,
				1,
				n => {
					const X = n[0];
					const Y = n[1];
					const c = cos(a * s);
					const w = sin(a * s);
					return [X * c - (Y * w * r[1]) / r[0], (X * w * r[0]) / r[1] + Y * c, n[2]];
				},
				10,
				6,
			),
		)
		.map((p, i) => {
			const s = i ? -1 : 1;
			const q = p.pos.slice();
			for (let k = 0; k < q.length; k += 3) {
				q[k] += x * s;
				q[k + 1] += y;
				q[k + 2] += z;
			}
			return { ...p, pos: q };
		});
const wedge = low => n => {
	const t = smooth(0.35, -1, n[1]);
	return [n[0] * lerp(1, low, t), n[1], n[2] * lerp(1, 0.82, t)];
};
const NOSES = {
	cat: ['Cat', 0.15, () => [blob3([0, 0, 0], [0.5, 0.33, 0.26], 0, wedge(0.22))]],
	dog: [
		'Dog',
		0.185,
		() => [
			blob3([0, 0.02, 0], [0.5, 0.37, 0.4], 0, n => {
				const w = wedge(0.46)(n);
				const g = Math.exp(-((n[0] / 0.3) ** 2)) * smooth(0, 1, n[1]);
				return [w[0], w[1] - g * 0.1, w[2]];
			}),
			...hole(0.24, -0.06, 0.34, [0.11, 0.085, 0.07], -0.5),
		],
	],
	heart: [
		'Heart',
		0.16,
		() => [
			blob3([0, 0, 0], [0.5, 0.4, 0.26], 0, n => {
				const t = smooth(0.4, -1, n[1]);
				return [
					n[0] * lerp(1, 0.1, t ** 1.3),
					n[1] - 0.34 * Math.exp(-((n[0] / 0.26) ** 2)) * smooth(-0.2, 0.9, n[1]),
					n[2] * lerp(1, 0.8, t),
				];
			}),
		],
	],
	button: ['Button', 0.13, () => [blob3([0, 0, 0.06], [0.5, 0.44, 0.44], 0)]],
	oval: [
		'Big oval',
		0.235,
		() => [
			blob3([0, 0.1, 0], [0.5, 0.82, 0.34], 0, n => [n[0] * lerp(1, 0.82, smooth(0, 1, n[1])), n[1], n[2]]),
		],
	],
	wide: [
		'Wide',
		0.225,
		() => [
			blob3([0, 0, 0], [0.52, 0.3, 0.3], 0, n => {
				const t = smooth(0.2, -1, n[1]);
				return [
					sign(n[0]) * abs(n[0]) ** 0.8 * lerp(1, 0.5, t),
					n[1] - 0.12 * Math.exp(-((n[0] / 0.22) ** 2)) * smooth(0, 1, n[1]),
					n[2],
				];
			}),
			...hole(0.3, -0.02, 0.23, [0.13, 0.085, 0.07], -0.6),
		],
	],
	pig: [
		'Pig snout',
		0.33,
		() => [
			sheet(
				(u, v) => {
					const a = u * TAU;
					const k = [
						[0, 0.16],
						[0.72, 0.16],
						[0.9, 0.15],
						[1, 0.08],
						[1, -0.1],
						[0.93, -0.2],
					];
					const f = v * 5;
					const i = min(4, f | 0);
					const t = f - i;
					const r = lerp(k[i][0], k[i + 1][0], t);
					const z = lerp(k[i][1], k[i + 1][1], t);
					return [cos(a) * r * 0.5, sin(a) * r * 0.41, z];
				},
				28,
				15,
				0,
				{ flip: 0 },
			),
			...hole(0.17, 0.02, 0.155, [0.075, 0.125, 0.045], 0.15),
		],
		1,
	],
	nostrils: ['Big nostrils', 0.3, () => hole(0.34, 0.1, 0.02, [0.095, 0.165, 0.09], 0.55)],
	slits: ['Slits', 0.17, () => hole(0.3, 0.06, 0.04, [0.075, 0.2, 0.1], 0.75)],
	bumps: [
		'Nostril bumps',
		0.24,
		() =>
			[1, -1]
				.map(s => blob3([0.24 * s, 0.12, -0.04], [0.17, 0.17, 0.24], FUR))
				.concat(hole(0.27, 0.17, 0.16, [0.07, 0.09, 0.07], 0.2)),
	],
	dots: ['Dots', 0.16, () => hole(0.26, 0.16, 0.02, [0.075, 0.075, 0.07])],
	leaf: [
		'Leaf',
		0.2,
		() => [
			blob3([0, -0.02, 0], [0.5, 0.3, 0.26], 0, wedge(0.6)),
			blob3([0, 0.34, 0.02], [0.22, 0.42, 0.13], 0, n => [
				n[0] * lerp(1, 0.12, smooth(-0.1, 1, n[1])),
				n[1],
				n[2],
			]),
			...hole(0.2, -0.04, 0.22, [0.1, 0.085, 0.07]),
		],
	],
};
const place = (parts, p, n, w, h = w) => {
	const up = nrm(add([0, 1, 0], n, -n[1]));
	const R = crs(up, n);
	return parts.map(q => {
		const P = q.pos.slice();
		const N = q.nor.slice();
		for (let i = 0; i < P.length; i += 3) {
			const a = [P[i] * w, P[i + 1] * h, P[i + 2] * w];
			const b = [N[i], N[i + 1], N[i + 2]];
			for (let c = 0; c < 3; c++) {
				P[i + c] = p[c] + R[c] * a[0] + up[c] * a[1] + n[c] * a[2];
				N[i + c] = R[c] * b[0] + up[c] * b[1] + n[c] * b[2];
			}
		}
		return { ...q, pos: P, nor: N };
	});
};
// Fur pieces and coloured pieces leave as separate surfaces: fur is painted by the coat
export const out = (parts, key, more = {}) => {
	const f = parts.filter(p => p.r === FUR);
	const c = parts.filter(p => p.r !== FUR);
	return [
		f.length && make(f, { key: 'headfur', name: 'headfur_CLOTH', kind: 'skin', cast: 0, ...more }),
		c.length && make(c, { key, name: key + '_CLOTH', cast: 0, ...more }),
	].filter(Boolean);
};
export const NOSE = Object.fromEntries(
	Object.entries(NOSES).map(([k, [n, w, f, flatOn]]) => [
		k,
		{
			n,
			cols: ['Nose', 'Nostrils'],
			c: ['#3a2a2c', '#1c1214'],
			wet: 0.75,
			opts: {
				size: ['Size', -1, 1, 0],
				wide: ['Width', -1, 1, 0],
				tall: ['Height', -1, 1, 0],
				high: ['Position', -1, 1, 0],
			},
			make(J, B, list, o = {}, key = 'nose') {
				const S = seatOf(J, B, list);
				const Q = snoutNow();
				const sz = 1 + 0.45 * (o.size || 0);
				const W = w * 1.42 * S.U * (S.petit ? 0.82 : 1) * sz * (o.ns || 1);
				let p;
				let nn;
				if (Q) {
					const end = flatOn || Q.q.te >= 5;
					p = end
						? add(Q.tip, [0, (Q.q.T[4] - Q.q.D[4]) * 0.5 * Q.U * S.kh * 0.9 + 0.02 * S.U, 0.001])
						: add(Q.nose.p, [0, 0.02 * S.U * (o.high || 0), 0]);
					nn = end ? [0, 0.05, 1] : nrm(add(Q.nose.n, [0, 0.1, 0.55]));
					if (k === 'nostrils' || k === 'dots' || k === 'slits' || k === 'bumps') {
						p = Q.skin(0.5, k === 'nostrils' ? 0.9 : 0.84);
						nn = nrm(add(Q.nose.n, [0, 0.2, 0.1]));
					}
				} else {
					const y = S.y0 - (S.petit ? 0.3 : 0.47) * S.U + 0.06 * S.U * (o.high || 0);
					p = [0, y, S.z(0, y) + 0.02 * W];
					nn = nrm(add(S.n(0, y), [0, 0.1, 0.4]));
				}
				return out(place(f(), p, nrm(nn), W * (1 + 0.3 * (o.wide || 0)), W * (1 + 0.3 * (o.tall || 0))), key);
			},
		},
	]),
);
const MCOL = ['Mouth line', 'Inside', 'Tongue', 'Dark parts', 'Teeth'];
const DEF = ['#3a2a2c', '#8a2f3e', '#ff8f9a', '#2a1c1e', '#fbf6ea'];
export const MUZZLE = Object.fromEntries(
	Object.entries(SHAPE).map(([k, s]) => [
		k,
		{
			n: s.n,
			cols: MCOL,
			c: DEF,
			opts: k === 'fish' ? OPTS : { ...OPTS, ...MOUTH },
			nose: s.nose,
			ns: s.ns,
			nc: s.nc,
			make: (J, B, list, o = {}, key = 'muzzle') =>
				snout(s.q, seatOf(J, B, list), o, B.names, { key, style: k }),
		},
	]),
);

const onHead = (S, az, el) => {
	const a = (az * PI) / 180;
	const e = (el * PI) / 180;
	const d = [sin(a) * cos(e), sin(e), cos(a) * cos(e)];
	if (S.petit) {
		const F = form(S.E, ctx.formO || {});
		const p = ray(F, d);
		return { p, n: normalAt(F, p) };
	}
	const { c, r } = S.N.skull;
	return { p: d.map((v, i) => c[i] + v * r[i]), n: nrm(d.map((v, i) => v / r[i])) };
};
// One pointed lock standing on the head
const tuft = (S, az, el, way, L, w, out = 0.35, r = FUR, more = {}) => {
	const { p, n } = onHead(S, az, el);
	const d = nrm(add(way, n, -dot(way, n) * (1 - out)));
	const A = add(p, n, -w * 0.8);
	const bow = L * out * 0.42 * (1 - abs(dot(d, n)));
	const M = add(add(p, d, L * 0.3), n, bow);
	const C = add(add(p, d, L * 0.68), n, bow * 0.95);
	const D = add(p, d, L);
	return lock([A, M, C, D], w, more.face || n, {
		flat: 0.5,
		nu: 12,
		nv: 18,
		len: L,
		r,
		prof: POINTY,
		...(r === FUR ? { root: n, fade: 0.5 } : {}),
		...more,
	});
};
const POINTY = [
	[0, 0.6],
	[0.18, 0.9],
	[0.38, 1],
	[0.62, 0.8],
	[0.82, 0.42],
	[1, 0.012],
];
const both = f => [1, -1].flatMap(f);
const BO = {
	size: ['Size', -1, 1, 0],
	len: ['Length', -1, 1, 0],
	wide: ['Width', -1, 1, 0],
	high: ['Position', -1, 1, 0],
};
const on01 = o => ({
	s: 1 + 0.4 * (o.size || 0),
	l: 1 + 0.5 * (o.len || 0),
	w: 1 + 0.4 * (o.wide || 0),
	h: o.high || 0,
});
const lipAt = (S, Q, sd, t, low) => {
	if (Q) return low ? Q.low(sd, t) : Q.lip(sd, t);
	const y = S.y0 - (S.petit ? 0.4 : 0.6) * S.U;
	const x = sd * (0.24 - 0.2 * t) * S.U;
	return [x, y, S.z(x, y)];
};
const cone = (P, r, reg, flat = 1) => ({
	...wire(P, v => r * (1 - v ** 1.5) ** 0.8, reg, { n: 9, nu: 10, flat }),
});
const jawed = (parts, key, Q) => {
	const L = out(parts, key);
	if (Q) L.forEach(p => Q.follow(p));
	return L;
};
const bit = (group, n, cols, c, make, more = {}) => ({
	n,
	group,
	cols,
	c,
	opts: BO,
	...more,
	make: (J, B, list, o = {}, key = 'bit') => {
		const S = seatOf(J, B, list);
		const Q = snoutNow();
		const q = on01(o);
		if (group === 'teeth' && o.size < 0) q.s = lerp(1, 0.2, min(1, -o.size));
		q.l *= q.s;
		q.w *= group === 'teeth' && o.size < 0 ? lerp(1, 0.45, min(1, -o.size)) : q.s;
		return make(S, Q, q, key, o);
	},
});
const hair1 = ['Fur', 'Tips'];
const ivory = ['#fbf6ea'];
const whisk = (S, Q, q, key, n, L, droop, th = 0.0085) =>
	out(
		both(sd =>
			Array.from({ length: n }, (_, i) => {
				const f = n > 1 ? i / (n - 1) - 0.5 : 0;
				const t = 0.74 - 0.05 * abs(f);
				const p = Q
					? Q.skin(sd > 0 ? 0.16 + 0.07 * f : 0.84 - 0.07 * f, t)
					: [sd * 0.2 * S.U, S.y0 - (0.44 + 0.07 * f - 0.05 * q.h) * S.U, 0];
				if (!Q) p[2] = S.z(p[0], p[1]);
				const l = L * S.U * q.l;
				const d = nrm([sd, -f * 0.42, 0.1]);
				return wire(
					[
						add(p, d, -0.03 * S.U),
						add(p, d, l * 0.4),
						add(add(p, d, l * 0.75), [0, -1, -0.4], l * droop * 0.5),
						add(add(p, d, l), [0, -1, -0.7], l * droop),
					],
					v => th * S.U * q.w * (1 - 0.8 * v),
					0,
					{ n: 9, nu: 5 },
				);
			}),
		),
		key,
	);
const crestRow = (S, q, list, r) =>
	list.map(([el, L, w, lean]) =>
		tuft(
			S,
			0,
			el,
			nrm([0, sin((el * PI) / 180) + 0.2, cos((el * PI) / 180) + lean]),
			L * S.U * q.l,
			w * S.U * q.w * 1.15,
			0.9,
			r,
			{ face: [1, 0, 0], flat: 0.42 },
		),
	);
export const FACEBITS = {
	whiskers: bit('whiskers', 'Whiskers', ['Whiskers'], ['#ffffff'], (S, Q, q, key) =>
		whisk(S, Q, q, key, 3, 0.8, 0.16),
	),
	walrus: bit('whiskers', 'Bristle moustache', ['Bristles'], ['#e8dcc8'], (S, Q, q, key) =>
		out(
			both(sd =>
				Array.from({ length: 7 }, (_, i) => {
					const p = Q
						? Q.skin(sd > 0 ? 0.3 - 0.03 * i : 0.7 + 0.03 * i, 0.86 - 0.03 * i)
						: [sd * (0.05 + 0.035 * i) * S.U, S.y0 - 0.46 * S.U, 0];
					if (!Q) p[2] = S.z(p[0], p[1]);
					const l = 0.34 * S.U * q.l;
					return cone(
						[p, add(p, [sd * 0.22, -0.7, 0.35], l * 0.5), add(p, [sd * 0.3, -1.5, 0.3], l)],
						0.028 * S.U * q.w,
						0,
					);
				}),
			),
			key,
		),
	),
	barbels: bit('whiskers', 'Long barbels', ['Barbels'], ['#e8a050'], (S, Q, q, key) =>
		out(
			both(sd => {
				const p = Q ? Q.skin(sd > 0 ? 0.2 : 0.8, 0.8) : [sd * 0.2 * S.U, S.y0 - 0.42 * S.U, 0];
				if (!Q) p[2] = S.z(p[0], p[1]);
				const l = 1.3 * S.U * q.l;
				return [
					wire(
						[
							add(p, [-sd, 0, 0], 0.03 * S.U),
							add(p, [sd * 0.28, 0.1, 0.1], l),
							add(p, [sd * 0.55, -0.1, 0.02], l),
							add(p, [sd * 0.62, -0.55, -0.05], l),
						],
						v => 0.036 * S.U * q.w * (1 - 0.75 * v),
						0,
						{ n: 18, nu: 8 },
					),
				];
			}),
			key,
		),
	),
	fangs: bit(
		'teeth',
		'Fangs',
		['Teeth'],
		ivory,
		(S, Q, q, key) =>
			out(
				both(sd => {
					const p = lipAt(S, Q, sd, 0.84);
					const l = 0.2 * S.U * q.l * (S.petit ? 0.8 : 1);
					return [
						cone(
							[add(p, [0, 0.25, -0.05], l), add(p, [0, -0.4, 0.02], l), add(p, [0, -1, -0.05], l)],
							0.05 * S.U * q.w,
							0,
						),
					];
				}),
				key,
			),
		{ wet: 0.5 },
	),
	sabre: bit(
		'teeth',
		'Sabre teeth',
		['Teeth'],
		ivory,
		(S, Q, q, key) =>
			out(
				both(sd => {
					const p = lipAt(S, Q, sd, 0.8);
					const l = 0.58 * S.U * q.l * (S.petit ? 0.8 : 1);
					return [
						cone(
							[add(p, [0, 0.12, 0], l), add(p, [sd * 0.02, -0.5, 0.08], l), add(p, [0, -1, -0.12], l)],
							0.062 * S.U * q.w,
							0,
						),
					];
				}),
				key,
			),
		{ wet: 0.5 },
	),
	buck: bit(
		'teeth',
		'Buck teeth',
		['Teeth'],
		ivory,
		(S, Q, q, key) =>
			out(
				both(sd => {
					const p = Q ? Q.tip : lipAt(S, null, 0, 1);
					const w = 0.06 * S.U * q.w;
					const h = 0.085 * S.U * q.l;
					return [
						blob3(
							[sd * w * 0.98, p[1] - h * 0.75, p[2] - 0.03 * S.U],
							[w, h, 0.028 * S.U],
							0,
							n => [sign(n[0]) * abs(n[0]) ** 0.55, sign(n[1]) * abs(n[1]) ** 0.55, n[2]],
							14,
							10,
						),
					];
				}),
				key,
			),
		{ wet: 0.5 },
	),
	under: bit(
		'teeth',
		'Underbite',
		['Teeth'],
		ivory,
		(S, Q, q, key) =>
			jawed(
				both(sd => {
					const p = lipAt(S, Q, sd, 0.76, 1);
					const l = 0.24 * S.U * q.l * (S.petit ? 0.8 : 1);
					return [
						cone(
							[add(p, [0, -0.25, 0], l), add(p, [sd * 0.1, 0.4, 0.1], l), add(p, [sd * 0.06, 1, 0.02], l)],
							0.056 * S.U * q.w,
							0,
						),
					];
				}),
				key,
				Q,
			),
		{ wet: 0.5 },
	),
	tusks: bit(
		'teeth',
		'Tusks',
		['Tusks'],
		ivory,
		(S, Q, q, key) =>
			jawed(
				both(sd => {
					const p = lipAt(S, Q, sd, 0.6, 1);
					const l = 0.52 * S.U * q.l * (S.petit ? 0.75 : 1);
					return [
						cone(
							[
								add(p, [-sd * 0.1, -0.12, 0], l),
								add(p, [sd * 0.42, 0.1, 0.22], l),
								add(p, [sd * 0.55, 0.55, 0.3], l),
								add(p, [sd * 0.38, 0.95, 0.22], l),
							],
							0.075 * S.U * q.w,
							0,
						),
					];
				}),
				key,
				Q,
			),
		{ wet: 0.4 },
	),
	doubletusks: bit(
		'teeth',
		'Two pairs of tusks',
		['Tusks'],
		ivory,
		(S, Q, q, key) =>
			jawed(
				both(sd =>
					[
						[0.7, 0.3, 0.066],
						[0.86, 0.17, 0.044],
					].map(([t, L, r]) => {
						const p = lipAt(S, Q, sd, t, 1);
						const l = L * S.U * q.l * (S.petit ? 0.8 : 1);
						return cone(
							[
								add(p, [sd * 0.02, -0.3, 0.02], l),
								add(p, [sd * 0.12, 0.3, 0.12], l),
								add(p, [sd * 0.08, 1, 0.06], l),
							],
							r * S.U * q.w,
							0,
						);
					}),
				),
				key,
				Q,
			),
		{ wet: 0.4 },
	),
	ivorytusks: bit(
		'teeth',
		'Elephant tusks',
		['Tusks'],
		ivory,
		(S, Q, q, key) => {
			const x = (Q?.trunk ? 0.36 : 0.24) * S.U;
			const y = S.y0 - 0.78 * S.U;
			return out(
				both(sd => {
					const p = [sd * x, y, S.z(sd * x, y)];
					const l = 1.0 * S.U * q.l * (S.petit ? 0.6 : 1);
					return [
						cone(
							[
								add(p, [0, 0.05, -0.12], l),
								add(p, [sd * 0.14, -0.28, 0.35], l),
								add(p, [sd * 0.16, -0.25, 0.8], l),
								add(p, [sd * 0.06, 0.05, 1.1], l),
							],
							0.092 * S.U * q.w,
							0,
						),
					];
				}),
				key,
			);
		},
		{ wet: 0.4 },
	),
	rows: bit(
		'teeth',
		'Rows of teeth',
		['Teeth'],
		ivory,
		(S, Q, q, key) => {
			if (Q?.bare) return [];
			/* a grin or snarl brings its own */ const n = Q ? Math.round(clamp((Q.L / S.U) * 6, 4, 10)) : 3;
			const U = S.U;
			const strip = (low, back) => (u, v) => {
				const sd = u < 0.5 ? 1 : -1;
				const e = 1 - abs(u - 0.5) * 2;
				const t = lerp(0.26, 0.96, e ** 0.8);
				const g = e ** 0.8 * n + (low ? 0.5 : 0);
				const saw = 1 - abs(2 * (g - Math.floor(g)) - 1);
				const dog = Math.exp(-(((t - 0.8) / 0.05) ** 2));
				const l =
					(low ? 0.62 : 1) *
					q.l *
					(0.1 + 0.9 * saw ** 0.85) *
					(1 + 0.7 * (low ? 0 : dog)) *
					smooth(0, 0.12, e);
				if (!Q) {
					const p = lipAt(S, Q, sd, t, low);
					return [p[0] * 1.012, p[1] + (low ? 1 : -1) * 0.085 * U * l * v, p[2] + 0.01 * U];
				}
				const at = a => (low ? Q.skin(sd > 0 ? a : 1 - a, t) : Q.jaw(sd > 0 ? 1 - a : a, t));
				const p0 = Q.lip(sd, t);
				let a = 0.02;
				let p = at(a);
				for (let i = 0; i < 9 && abs(p[1] - p0[1]) < 0.08 * U * l * v; i++) p = at((a += 0.028));
				const w = smooth(0.8, 1, e);
				const o1 = (back ? 0.004 : 0.011) * U;
				return [
					p[0] + sd * o1 * sqrt(1 - w * w),
					p0[1] + (low ? 1 : -1) * 0.08 * U * l * v,
					max(p[2], p0[2] - 0.02 * U) + o1 * w,
				];
			};
			const two = low => [
				sheet(strip(low, 0), n * 16, 3, 0, { flip: low ? 0 : 1, t: (u, v) => 0.35 + 0.65 * v }),
				sheet(strip(low, 1), n * 16, 3, 0, { flip: low ? 1 : 0 }),
			];
			return [...out(two(0), key), ...jawed(two(1), key, Q)];
		},
		{ wet: 0.5 },
	),
	tongue: bit(
		'tongue',
		'Tongue out',
		['Tongue'],
		['#ff8f9a'],
		(S, Q, q, key) => {
			const p = Q ? [Q.tip[0], Q.low(1, 0.92)[1], Q.low(1, 0.92)[2]] : lipAt(S, null, 0, 1);
			const l = 0.42 * S.U * q.l * (S.petit ? 0.75 : 1);
			const P = [
				add(p, [0, 0.02, -0.35], l),
				add(p, [0, 0.06, 0.06], l),
				add(p, [0, -0.45, 0.2], l),
				add(p, [0, -0.95, 0.06], l),
			];
			return jawed(
				[
					wire(P, v => 0.105 * S.U * q.w * (v > 0.7 ? sqrt(max(0, 1 - ((v - 0.7) / 0.3) ** 2)) : 1), 0, {
						n: 16,
						nu: 14,
						thin: 0.28,
						up: [1, 0, 0],
					}),
				],
				key,
				Q,
			);
		},
		{ wet: 0.5 },
	),
	forked: bit('tongue', 'Forked tongue', ['Tongue'], ['#d83a5a'], (S, Q, q, key) => {
		const p = Q ? [0, Q.seam(1), Q.tip[2] - 0.02 * S.U] : lipAt(S, null, 0, 1);
		const l = 0.6 * S.U * q.l;
		const w = 0.026 * S.U * q.w;
		const F = add(p, [0, -0.1, 0.55], l);
		return jawed(
			[
				wire([add(p, [0, 0, -0.2], l), add(p, [0, 0.02, 0.25], l), F], () => w, 0, { n: 8 }),
				...both(sd => [
					wire(
						[F, add(p, [sd * 0.1, -0.14, 0.78], l), add(p, [sd * 0.22, -0.1, 1], l)],
						v => w * (1 - 0.8 * v),
						0,
						{ n: 8 },
					),
				]),
			],
			key,
			Q,
		);
	}),
	tuftchin: bit('chin', 'Chin tuft', hair1, ['#fff4e6', '#fff4e6'], (S, Q, q, key) =>
		chin(S, Q, q, key, 0.34, 3, 0.1),
	),
	goatee: bit('chin', 'Goat beard', hair1, ['#f4efe4', '#f4efe4'], (S, Q, q, key) =>
		chin(S, Q, q, key, 0.78, 3, 0.085),
	),
	beard: bit('chin', 'Full beard', hair1, ['#c8a070', '#c8a070'], (S, Q, q, key) =>
		chin(S, Q, q, key, 0.72, 7, 0.17),
	),
	jowls: bit('jowls', 'Jowls', [], [], (S, Q, q, key) =>
		out(
			both(sd => {
				const p = Q ? Q.skin(sd > 0 ? 0.1 : 0.9, 0.42) : lipAt(S, null, sd * 1.5, 0);
				const r = 0.2 * S.U * q.s;
				return [
					blob3(add(p, [sd * 0.02 * S.U, -r * 0.35, -0.04 * S.U]), [r * 0.62 * q.w, r * q.l, r * 1.05], FUR),
				].map(p => ({ ...p, t: p.t.map(() => 3) }));
			}),
			key,
		),
	),
	pouches: bit('cheeks', 'Cheek pouches', [], [], (S, Q, q, key) =>
		out(
			both(sd => {
				const { p, n } = onHead(S, sd * (S.petit ? 48 : 58), S.petit ? -47 : -46);
				const r = (S.petit ? 0.44 : 0.33) * S.U * q.s;
				return [blob3(add(p, n, -r * 0.35), [r * q.w, r * 0.86 * q.l, r * 0.95], FUR, null, 22, 16)];
			}),
			key,
		),
	),
	sideburns: bit('cheeks', 'Long side tufts', hair1, ['#fff4e6', '#fff4e6'], (S, Q, q, key) =>
		out(
			both(sd =>
				[
					[62, -14, 0.62, 0.2],
					[54, -26, 0.74, 0.2],
					[44, -38, 0.6, 0.17],
				].map(([az, el, L, w]) =>
					tuft(S, sd * az, el, [sd * 0.55, -1, -0.1], L * S.U * q.l, w * S.U * q.w, 0.55, 0),
				),
			),
			key,
		),
	),
	ridge: bit('brow', 'Brow ridge', [], [], (S, Q, q, key) =>
		out(
			both(sd => {
				const e = S.eye;
				const at = (dx, dy) => {
					const x = sd * (e[0] + dx * S.U);
					const y = e[1] + (dy + 0.06 * q.h) * S.U;
					return [x, y, S.z(x, y) + 0.012 * S.U];
				};
				const g = S.petit ? 1.35 : 1;
				return [
					wire(
						[at(-0.3 * g, 0.16 * g), at(-0.08 * g, 0.3 * g), at(0.16 * g, 0.33 * g), at(0.36 * g, 0.22 * g)],
						v => 0.085 * S.U * q.w * sin(PI * clamp(v, 0.04, 0.96)) ** 0.6,
						FUR,
						{ n: 14, nu: 10 },
					),
				];
			}),
			key,
		),
	),
	hood: bit('brow', 'Stern brow', hair1, ['#4a3a32', '#4a3a32'], (S, Q, q, key) =>
		out(
			both(sd => {
				const e = S.eye;
				const at = (dx, dy, dz = 0.02) => {
					const x = sd * (e[0] + dx * S.U);
					const y = e[1] + (dy + 0.06 * q.h) * S.U;
					return [x, y, S.z(x, y) + dz * S.U];
				};
				const g = S.petit ? 1.4 : 1;
				return [
					wire(
						[
							at(-0.32 * g, 0.06 * g),
							at(-0.05 * g, 0.24 * g, 0.05),
							at(0.16 * g, 0.33 * g, 0.05),
							at(0.38 * g, 0.38 * g, 0.02),
						],
						v => 0.07 * S.U * q.w * (1 - v) ** 0.5 * smooth(-0.05, 0.16, v),
						0,
						{ n: 14, nu: 10 },
					),
				];
			}),
			key,
		),
	),
	browpuffs: bit('brow', 'Soft brow puffs', hair1, ['#fff4e6', '#fff4e6'], (S, Q, q, key) =>
		out(
			both(sd => {
				const e = S.eye;
				const g = S.petit ? 1.45 : 1;
				const x = sd * (e[0] - 0.04 * S.U);
				const y = e[1] + (0.34 * g + 0.1 * q.h) * S.U;
				const p = [x, y, S.z(x, y)];
				const r = 0.085 * S.U * q.s * g;
				return [blob3(add(p, S.n(x, y), -r * 0.15), [r * 1.25 * q.w, r * 0.78 * q.l, r * 0.5], 0)];
			}),
			key,
		),
	),
	browlong: bit('brow', 'Long brows', hair1, ['#fff4e6', '#fff4e6'], (S, Q, q, key) =>
		out(
			both(sd => {
				const e = S.eye;
				const g = S.petit ? 1.45 : 1;
				const at = (dx, dy, dz) => {
					const x = sd * (e[0] + dx * S.U * g);
					const y = e[1] + (dy * g + 0.08 * q.h) * S.U;
					return [x, y, S.z(x, y) + dz * S.U];
				};
				return [
					lock(
						[
							at(-0.2, 0.27, 0),
							at(0.02, 0.36, 0.06),
							at(0.26, 0.33, 0.1),
							at(0.44 + 0.1 * (q.l - 1), 0.16 - 0.2 * (q.l - 1), 0.1),
						],
						0.075 * S.U * q.w * g,
						S.n(sd * e[0], e[1] + 0.3 * S.U),
						{ flat: 0.5, r: 0, len: 0.4 * S.U, prof: POINTY },
					),
				];
			}),
			key,
		),
	),
	browtufts: bit('brow', 'Brow tufts', hair1, ['#8a5a3a', '#8a5a3a'], (S, Q, q, key) =>
		out(
			both(sd =>
				[
					[20, 34, 0.62, 0.13],
					[30, 30, 0.46, 0.11],
				].map(([az, el, L, w]) =>
					tuft(S, sd * az, el, [sd * 0.9, 0.75, -0.1], L * S.U * q.l, w * S.U * q.w, 0.6, 0),
				),
			),
			key,
		),
	),
	mohawk: bit('crest', 'Mohawk', hair1, ['#ff5a6a', '#ff5a6a'], (S, Q, q, key) =>
		out(
			crestRow(
				S,
				q,
				[
					[50, 0.6, 0.17, 0.1],
					[68, 0.74, 0.19, -0.2],
					[88, 0.78, 0.19, -0.5],
					[108, 0.72, 0.19, -0.7],
					[128, 0.62, 0.18, -0.8],
					[150, 0.5, 0.16, -0.8],
				],
				0,
			),
			key,
		),
	),
	cockatoo: bit('crest', 'Cockatoo crest', hair1, ['#f8d84a', '#f8d84a'], (S, Q, q, key) =>
		out(
			[
				[52, 0.7],
				[66, 0.98],
				[80, 1.1],
				[94, 1.0],
			].flatMap(([el, L], i) =>
				[0, 1, -1].slice(0, i ? 3 : 1).map(sd => {
					const { p } = onHead(S, sd * 14, el);
					const l = L * S.U * q.l;
					const w = 0.12 * S.U * q.w;
					return lock(
						[
							add(p, [0, -0.1, 0], l),
							add(p, [sd * 0.08, 0.42, -0.06], l),
							add(p, [sd * 0.12, 0.78, -0.22], l),
							add(p, [sd * 0.1, 1, 0.02], l),
						],
						w,
						[sd * 0.3, 0.2, 1],
						{
							flat: 0.34,
							len: l,
							r: 0,
							nu: 12,
							nv: 18,
							prof: [
								[0, 0.34],
								[0.4, 0.7],
								[0.68, 1],
								[0.86, 0.72],
								[1, 0.02],
							],
						},
					);
				}),
			),
			key,
		),
	),
	comb: bit(
		'crest',
		'Rooster comb',
		['Comb'],
		['#e8404a'],
		(S, Q, q, key) =>
			out(
				[
					[42, 0.2],
					[58, 0.27],
					[75, 0.3],
					[92, 0.27],
					[108, 0.2],
				].map(([el, r]) => {
					const { p, n } = onHead(S, 0, el);
					const R = r * S.U * q.s;
					return blob3(add(p, n, R * 0.55), [R * 0.3 * q.w, R * 1.15 * q.l, R * 0.8], 0);
				}),
				key,
			),
		{ wet: 0.2 },
	),
	wattle: bit(
		'chin',
		'Wattle',
		['Wattle'],
		['#e8404a'],
		(S, Q, q, key) => {
			const j = Q ? Q.jaw(0.5, 0.3) : [0, S.y0 - 0.7 * S.U, S.z(0, S.y0 - 0.7 * S.U)];
			return jawed(
				both(sd => {
					const r = (S.petit ? 0.15 : 0.19) * S.U * q.s;
					const x = sd * r * 0.6;
					return [
						blob3([x, j[1] - r * 0.7, j[2] + r * 0.35], [r * 0.55 * q.w, r * 1.35 * q.l, r * 0.5], 0, n => [
							n[0] * lerp(1.1, 0.6, smooth(-1, 1, n[1])),
							n[1],
							n[2],
						]),
					];
				}),
				key,
				Q,
			);
		},
		{ wet: 0.2 },
	),
	spikes: bit(
		'crest',
		'Back spikes',
		['Spikes'],
		['#f4f1ea'],
		(S, Q, q, key) =>
			out(
				[
					[56, 0.3],
					[76, 0.42],
					[96, 0.5],
					[116, 0.5],
					[136, 0.44],
					[156, 0.34],
				].map(([el, L]) => {
					const { p, n } = onHead(S, 0, el);
					const l = L * S.U * q.l;
					return cone(
						[
							add(p, n, -0.2 * l),
							add(add(p, n, 0.5 * l), [0, 0, -1], 0.1 * l),
							add(add(p, n, l), [0, 0, -1], 0.35 * l),
						],
						0.13 * S.U * q.w,
						0,
						0.8,
					);
				}),
				key,
			),
		{ wet: 0.3 },
	),
	woolcap: bit('crest', 'Wool', ['Wool'], ['#fffaf2'], (S, Q, q, key) =>
		out([fleece((az, el) => onHead(S, az, el), 0.52 * S.U * q.s * (0.6 + 0.4 * q.l), 0)], key),
	),
	fin: bit('crest', 'Fin', ['Fin'], ['#5a7a9a'], (S, Q, q, key) => {
		const at = (el, h) => {
			const { p, n } = onHead(S, 0, el);
			return add(p, n, h * S.U * q.l);
		};
		const f = sd => (u, v) => {
			const el = lerp(62, 142, u);
			const h = sin(PI * u) ** 0.7 * (0.95 - 0.3 * u) * v - 0.04;
			const c = at(el, h);
			return [
				c[0] + sd * 0.055 * S.U * q.w * sin(PI * clamp(u, 0, 1)) ** 0.5 * (1 - v ** 2),
				c[1],
				c[2] - v * v * 0.22 * S.U,
			];
		};
		return out([sheet(f(1), 18, 8, 0), sheet(f(-1), 18, 8, 0, { flip: 1 })], key);
	}),
	quills: bit('crest', 'Quills', ['Quills'], ['#7a5a46'], (S, Q, q, key) => {
		const L = [];
		for (const [el, n, sp, l] of [
			[84, 5, 150, 0.5],
			[66, 9, 118, 0.58],
			[46, 10, 106, 0.62],
			[26, 10, 100, 0.62],
			[6, 10, 96, 0.6],
			[-14, 9, 90, 0.54],
		])
			for (let i = 0; i < n; i++) {
				const u = ((i + (n % 2 ? 0 : 0.0)) / (n - 1)) * 2 - 1;
				const az = 180 + u * sp;
				const a = (az * PI) / 180;
				L.push(
					tuft(
						S,
						az,
						el,
						nrm([sin(a) * 0.9, (el / 90) * 0.9 - 0.1, cos(a) * 0.4 - 0.55]),
						l * S.U * q.l,
						0.2 * S.U * q.w,
						0.74,
						0,
						{
							nu: 7,
							nv: 6,
							flat: 0.62,
							prof: [
								[0, 1],
								[0.35, 0.86],
								[0.7, 0.46],
								[1, 0.02],
							],
						},
					),
				);
			}
		return out(L, key);
	}),
	forelock: bit('forelock', 'Forelock', hair1, ['#5a3a2a', '#5a3a2a'], (S, Q, q, key) =>
		out(
			[
				[-4, 0.7, 0.16, 0.1],
				[7, 0.82, 0.18, -0.05],
				[18, 0.6, 0.14, -0.25],
			].map(([az, L, w, x]) => {
				const { p, n } = onHead(S, az, 72);
				const F = onHead(S, az * 0.6 - x * 40, 36).p;
				const l = L * q.l;
				const d = add(F, p, -1);
				return lock(
					[
						add(p, n, -0.05 * S.U),
						add(add(p, d, 0.35 * l), [0, 0.16, 0.2], S.U),
						add(add(p, d, 0.85 * l), [0, 0.05, 0.22], S.U),
						add(add(p, d, 1.25 * l), [x, -0.12, 0.16], S.U),
					],
					w * S.U * q.w,
					[0, 0.4, 1],
					{ flat: 0.5, r: 0, len: S.U * L, nu: 12, nv: 18, prof: POINTY },
				);
			}),
			key,
		),
	),
	lionmane: bit('mane', 'Lion mane', hair1, ['#8a4a24', '#8a4a24'], (S, Q, q, key) => {
		const L = [];
		for (const [back, n, l, w, of] of [
			...(S.petit ? [] : [[84, 14, 0.46, 0.3, 0.5]]),
			[S.petit ? 100 : 112, 13, 0.92, 0.36, 0.5],
			[S.petit ? 78 : 88, 13, 0.74, 0.33, 0],
			[124, 12, 0.74, 0.38, 0],
			[144, 9, 0.7, 0.42, 0.5],
			[161, 6, 0.66, 0.44, 0],
			[176, 3, 0.6, 0.46, 0.5],
		])
			for (let i = 0; i < n; i++) {
				const a = ((i + of) / n) * TAU;
				const x = sin(a);
				const y = cos(a);
				if (back === 84 && y < 0.55 && y > -0.72) continue;
				const el = (Math.asin(clamp(y * sin((back * PI) / 180))) * 180) / PI;
				const az = (Math.atan2(x * sin((back * PI) / 180), cos((back * PI) / 180)) * 180) / PI;
				L.push(
					tuft(
						S,
						az,
						el,
						nrm([x, y - 0.22, -0.55]),
						l * S.U * q.l * (y < -0.2 ? 1.15 : 1),
						w * S.U * q.w,
						0.62,
						0,
						{ flat: 0.4, face: [x * 0.4, y * 0.4, 1] },
					),
				);
			}
		return out(L, key);
	}),
	horsemane: bit('mane', 'Horse mane', hair1, ['#5a3a2a', '#5a3a2a'], (S, Q, q, key) =>
		out(
			[
				[84, 0.6],
				[102, 0.72],
				[120, 0.8],
				[138, 0.86],
				[156, 0.88],
				[174, 0.84],
				[192, 0.74],
			].flatMap(([el, L], i) =>
				[1, -1].map(sd =>
					tuft(
						S,
						sd * 3,
						el,
						nrm([sd * 0.8, -1, -0.15]),
						L * S.U * q.l * (sd > 0 ? 1.1 : 0.55),
						0.25 * S.U * q.w,
						0.4,
						0,
						{ flat: 0.42 },
					),
				),
			),
			key,
		),
	),
	ruffmane: bit('mane', 'Thick ruff', [], [], (S, Q, q, key) =>
		out(
			both(sd =>
				[
					[86, -6, 0.62],
					[80, -22, 0.74],
					[70, -38, 0.74],
					[52, -52, 0.6],
				].map(([az, el, L]) =>
					tuft(S, sd * az, el, [sd * 0.8, -0.7, -0.35], L * S.U * q.l, 0.26 * S.U * q.w, 0.6),
				),
			),
			key,
		),
	),
	fanears: bit('sideears', 'Fan ears', ['Inside'], ['#e8b8c0'], (S, Q, q, key) =>
		out(
			both(sd => {
				const { p } = onHead(S, sd * 88, S.petit ? 6 : 10);
				const R = 1.12 * S.U * q.s * (S.petit ? 0.92 : 1);
				const f = d => (u, v) => {
					const a = lerp(-2.45, 1.75, u);
					const r =
						R *
						v *
						(1 - 0.2 * smooth(0.8, 1.75, a) - 0.1 * smooth(-1.4, -2.45, a)) *
						(0.94 + 0.06 * cos(a * 5));
					const x = cos(a * 0.5) * r * 0.92 * q.w;
					const y = sin(a) * r * 0.95 * q.l + (a < 0 ? -0.1 : 0.04) * r;
					return [
						p[0] + sd * (x - 0.1 * S.U),
						p[1] + y,
						p[2] - x * 0.42 + d * 0.03 * S.U * (1 - v * v) + 0.1 * S.U * sin(v * 2.6 + a),
					];
				};
				return [
					{ ...sheet(f(-1), 26, 8, FUR, { flip: sd > 0 }) },
					sheet(
						(u, v) => {
							const c = f(1)(lerp(0.06, 0.94, u), v * 0.84);
							return [c[0], c[1], c[2] + 0.004 * S.U];
						},
						26,
						8,
						0,
						{ flip: sd < 0 },
					),
					sheet(f(1), 26, 8, FUR, { flip: sd < 0 }),
				].map(e => ({ ...e, t: e.t.map(() => 4) }));
			}),
			key,
		),
	),
	gills: bit(
		'gills',
		'Feathery gills',
		['Stalks', 'Feathers'],
		['#ffb8c4', '#f0587a'],
		(S, Q, q, key) =>
			out(
				both(sd =>
					[
						[26, 0.84],
						[2, 0.94],
						[-22, 0.8],
					].flatMap(([el, L], i) => {
						const { p } = onHead(S, sd * 82, el);
						const l = L * S.U * q.l;
						const dir = [sd, 0.55 - i * 0.55, -0.12];
						const P = [
							add(p, dir, -0.1 * l),
							add(p, dir, 0.4 * l),
							add(add(p, dir, 0.78 * l), [0, 0.1, 0], l),
							add(add(p, dir, 0.95 * l), [0, 0.26, 0], l),
						];
						const S1 = wire(P, v => 0.085 * S.U * q.w * (1 - 0.6 * v), 0, { n: 12, nu: 9 });
						const F = [];
						for (let j = 0; j < 6; j++) {
							const c = spline(P, 0.32 + j * 0.125);
							const w = 0.26 * S.U * q.w * (1 - j * 0.09);
							for (const k of [1, -1])
								F.push(
									cone(
										[c, add(c, [sd * 0.45, k * 0.8, 0.05], w * 0.6), add(c, [sd * 0.9, k, 0.02], w)],
										0.04 * S.U * q.w,
										1,
									),
								);
						}
						return [S1, ...F];
					}),
				),
				key,
			),
		{ wet: 0.2 },
	),
	slits: bit('gills', 'Gill slits', ['Slits'], ['#3a4a5e'], (S, Q, q, key) =>
		out(
			both(sd =>
				[0, 1, 2].map(i => {
					const at = el => {
						const { p, n } = onHead(S, sd * (50 + i * 10), el);
						return add(p, n, 0.055 * S.U);
					};
					return wire(
						[at(-8), at(-20), at(-34)],
						v => 0.034 * S.U * q.w * sin(PI * clamp(v, 0.04, 0.96)),
						0,
						{ n: 10, nu: 6 },
					);
				}),
			),
			key,
		),
	),
};
const chin = (S, Q, q, key, L, n, w) => {
	const p = Q ? Q.jaw(0.5, 0.72) : [0, S.y0 - 0.72 * S.U, S.z(0, S.y0 - 0.72 * S.U)];
	const l = L * S.U * q.l * (S.petit ? 0.72 : 1);
	return jawed(
		Array.from({ length: n }, (_, i) => {
			const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
			const a = add(p, [u * w * S.U * 1.1, 0.05 * S.U + abs(u) * 0.06 * S.U, -abs(u) * 0.1 * S.U]);
			const e = 1 - 0.35 * abs(u);
			return lock(
				[
					add(a, [0, 0.1, 0], S.U),
					add(a, [u * 0.1, -0.35 * e, 0.06], l),
					add(a, [u * 0.12, -0.7 * e, 0.05], l),
					add(a, [u * 0.05, -e, -0.04], l),
				],
				0.13 * S.U * q.w,
				[u * 0.5, 0, 1],
				{ flat: 0.55, r: 0, len: l, prof: POINTY, nv: 18 },
			);
		}),
		key,
		Q,
	);
};
for (const [k, n, c] of [
	['tear', 'Tear lines', '#2a2228'],
	['ring', 'Eye rings', '#ffffff'],
	['patch', 'Eye patches', '#2a2228'],
	['band', 'Mask band', '#33343e'],
	['wing', 'Winged corners', '#2a2228'],
	['brow', 'Brow spots', '#fff4e6'],
	['stripe', 'Stripe through the eyes', '#2a2228'],
	['dots', 'Dots under the eyes', '#2a2228'],
])
	FACEBITS['mark_' + k] = {
		n,
		group: 'marks',
		cols: ['Mark'],
		c: [c],
		opts: { size: BO.size },
		mark: k,
		make: () => [],
	};
export const GROUPS = {
	whiskers: 'Whiskers',
	teeth: 'Teeth and tusks',
	tongue: 'Tongue',
	chin: 'Chin and beard',
	jowls: 'Jowls',
	cheeks: 'Cheeks',
	brow: 'Brow',
	forelock: 'Forelock',
	crest: 'Crest',
	mane: 'Mane',
	sideears: 'Fan ears',
	gills: 'Gills',
	marks: 'Eye marks',
};
// beaks

const K1 = (n, q, more = {}) => ({
	n,
	q: {
		e: 2.1,
		t1: 0.55,
		te: 2,
		tc: 0,
		jl: 0.86,
		jw: 0.92,
		pads: 0,
		flare: 0.1,
		y: 0.46,
		line: 0.8,
		beak: 1,
		hook: 0,
		...q,
	},
	...more,
});
const BEAKQ = {
	hawk: K1(
		'Hawk',
		{
			L: 0.56,
			W: [0.32, 0.29, 0.24, 0.17, 0.09],
			T: [0.36, 0.35, 0.29, 0.2, 0.1],
			D: [0.17, 0.14, 0.11, 0.08, 0.05],
			C: [0, 0, 0, -0.01, -0.02],
			hook: 0.22,
			jl: 0.74,
		},
		{ c: ['#f2b23a', '#8a3a44', '#ff8f9a', '#e09a28', '#3a2c28'], tip: 0.8 },
	),
	owl: K1(
		'Owl',
		{
			L: 0.34,
			W: [0.24, 0.22, 0.19, 0.14, 0.08],
			T: [0.44, 0.36, 0.28, 0.19, 0.09],
			D: [0.14, 0.12, 0.09, 0.06, 0.04],
			C: [-0.02, -0.03, -0.04, -0.05, -0.06],
			hook: 0.26,
			jl: 0.66,
			y: 0.4,
		},
		{ c: ['#e8a83c', '#8a3a44', '#ff8f9a', '#c98a2c', '#e8a83c'] },
	),
	crow: K1(
		'Crow',
		{
			L: 0.92,
			W: [0.29, 0.25, 0.2, 0.14, 0.06],
			T: [0.32, 0.29, 0.23, 0.15, 0.06],
			D: [0.2, 0.17, 0.13, 0.09, 0.04],
			C: [0, 0, 0, -0.01, -0.02],
			hook: 0.1,
			jl: 0.92,
		},
		{ c: ['#3a3844', '#6a2a3a', '#e87a8a', '#2e2c38', '#3a3844'] },
	),
	songbird: K1(
		'Songbird',
		{
			L: 0.4,
			W: [0.23, 0.18, 0.13, 0.08, 0.035],
			T: [0.22, 0.18, 0.13, 0.08, 0.035],
			D: [0.16, 0.13, 0.09, 0.06, 0.025],
			C: [0, 0, 0, 0, 0],
			jl: 0.95,
		},
		{ c: ['#f2a02e', '#8a3a44', '#ff8f9a', '#d9862a', '#f2a02e'] },
	),
	parrot: K1(
		'Parrot',
		{
			L: 0.56,
			W: [0.36, 0.36, 0.32, 0.24, 0.12],
			T: [0.52, 0.52, 0.44, 0.3, 0.13],
			D: [0.32, 0.29, 0.22, 0.14, 0.07],
			C: [-0.06, -0.05, -0.04, -0.03, -0.02],
			hook: 0.4,
			jl: 0.6,
			y: 0.42,
		},
		{ c: ['#4a4450', '#6a2a3a', '#c06a7a', '#3a3440', '#4a4450'] },
	),
	duck: K1(
		'Duck',
		{
			L: 0.88,
			e: 2.7,
			t1: 0.66,
			te: 2.4,
			W: [0.36, 0.34, 0.36, 0.42, 0.4],
			T: [0.32, 0.2, 0.135, 0.11, 0.09],
			D: [0.15, 0.12, 0.1, 0.08, 0.06],
			C: [0, -0.05, -0.06, -0.02, 0.03],
			jl: 0.95,
			jw: 0.92,
		},
		{ c: ['#f2a02e', '#c86a4a', '#ff9a8a', '#d9862a', '#f2a02e'] },
	),
	goose: K1(
		'Goose',
		{
			L: 0.78,
			e: 2.4,
			t1: 0.62,
			te: 2.2,
			W: [0.36, 0.32, 0.29, 0.27, 0.23],
			T: [0.44, 0.31, 0.2, 0.135, 0.1],
			D: [0.2, 0.16, 0.12, 0.09, 0.06],
			C: [0, -0.02, -0.03, -0.02, -0.01],
			jl: 0.94,
		},
		{ c: ['#f08a2a', '#c86a4a', '#ff9a8a', '#d9762a', '#f6d8b0'], tip: 0.84 },
	),
	penguin: K1(
		'Penguin',
		{
			L: 0.66,
			W: [0.22, 0.18, 0.14, 0.1, 0.05],
			T: [0.23, 0.18, 0.14, 0.1, 0.05],
			D: [0.17, 0.14, 0.1, 0.07, 0.03],
			C: [0, 0, 0, -0.02, -0.05],
			hook: 0.06,
			jl: 0.92,
		},
		{ c: ['#2e2c38', '#8a3a44', '#ff8f9a', '#f08a2a', '#2e2c38'] },
	),
	toucan: K1(
		'Toucan',
		{
			L: 1.65,
			e: 2.3,
			t1: 0.74,
			te: 2.2,
			W: [0.36, 0.36, 0.33, 0.27, 0.15],
			T: [0.5, 0.54, 0.49, 0.36, 0.16],
			D: [0.28, 0.29, 0.25, 0.18, 0.08],
			C: [0, 0, -0.04, -0.14, -0.32],
			hook: 0.18,
			jl: 0.9,
		},
		{ c: ['#f6a02a', '#a83a44', '#ff8f9a', '#f2c23a', '#2a262c'], tip: 0.74 },
	),
	pelican: K1(
		'Pelican',
		{
			L: 1.75,
			e: 2.4,
			t1: 0.82,
			W: [0.3, 0.27, 0.25, 0.25, 0.16],
			T: [0.24, 0.16, 0.12, 0.095, 0.06],
			D: [0.62, 0.72, 0.62, 0.36, 0.06],
			C: [0, -0.02, -0.05, -0.08, -0.1],
			hook: 0.12,
			jl: 0.95,
			jw: 0.96,
			line: 0.7,
		},
		{ c: ['#f2b86a', '#c86a4a', '#ff9a8a', '#f29a4a', '#e8703a'], tip: 0.92 },
	),
	flamingo: K1(
		'Flamingo',
		{
			L: 1.05,
			e: 2.3,
			t1: 0.72,
			W: [0.28, 0.26, 0.25, 0.22, 0.13],
			T: [0.32, 0.29, 0.27, 0.22, 0.11],
			D: [0.18, 0.2, 0.22, 0.18, 0.08],
			C: [0, -0.02, -0.12, -0.4, -0.78],
			hook: 0.08,
			jl: 0.95,
		},
		{ c: ['#f6d8c8', '#a83a44', '#ff8f9a', '#f2c8b8', '#2a262c'], tip: 0.62 },
	),
	chicken: K1(
		'Chicken',
		{
			L: 0.46,
			W: [0.25, 0.21, 0.16, 0.11, 0.05],
			T: [0.28, 0.24, 0.18, 0.12, 0.05],
			D: [0.19, 0.15, 0.11, 0.07, 0.03],
			C: [0, 0, 0, 0, -0.01],
			hook: 0.1,
			jl: 0.9,
		},
		{ c: ['#f2b23a', '#a83a44', '#ff8f9a', '#e09a28', '#f2b23a'], bits: ['comb', 'wattle'] },
	),
};
const BCOL = ['Beak', 'Mouth inside', 'Tongue', 'Lower beak', 'Tip'];
export const BEAK = Object.fromEntries(
	Object.entries(BEAKQ).map(([k, s]) => [
		k,
		{
			n: s.n,
			cols: BCOL,
			c: s.c,
			bits: s.bits || [],
			opts: {
				...OPTS,
				hook: ['Hook', -1, 1, 0],
				...(s.bits ? { comb: ['Comb and wattle', 'toggle', 1] } : {}),
			},
			make: (J, B, list, o = {}, key = 'beak') =>
				snout({ ...s.q, tip: s.tip }, seatOf(J, B, list), o, B.names, { key, style: k }),
		},
	]),
);
// the trunk A short lower mouth like the other muzzles, with a long nose hanging over it
const trunk = (J, B, list, o, key) => {
	const S = seatOf(J, B, list);
	const g = k => clamp(+o[k] || 0, -1, 1);
	const sz = 1 + 0.28 * g('size');
	const U = S.U;
	const L = 1.5 * U * (S.petit ? 0.92 : 1) * sz * (1 + 0.45 * g('len'));
	const r = 0.235 * U * (S.petit ? 0.86 : 1) * sz * (1 + 0.3 * g('wide'));
	const parts = snout(
		{
			...SHAPE.short.q,
			L: 0.2,
			y: 0.8,
			W: [0.4, 0.38, 0.36, 0.32, 0.26],
			T: [0.2, 0.18, 0.16, 0.14, 0.12],
			D: [0.24, 0.2, 0.17, 0.14, 0.1],
			phil: 0,
		},
		S,
		{ smile: o.smile },
		B.names,
		{ key, style: 'trunk' },
	);
	const y = S.y0 - (0.4 - 0.1 * g('high')) * U;
	const z = S.z(0, y);
	const P = [
		[0, y, z - 0.1 * U],
		[0, y - 0.06 * L, z + 0.24 * L],
		[0, y - 0.42 * L, z + 0.36 * L],
		[0, y - 0.74 * L, z + 0.34 * L],
		[0, y - 0.86 * L, z + 0.52 * L],
		[0, y - 0.78 * L, z + 0.64 * L],
	];
	const w = v =>
		r *
		lerp(1.28, 0.56, smooth(0, 0.75, v)) *
		(v > 0.97 ? sqrt(max(0, 1 - ((v - 0.97) / 0.03) ** 2)) * 0.4 + 0.6 : 1);
	const body = { ...wire(P, w, FUR, { n: 40, nu: 18, up: [1, 0, 0] }) };
	body.t = body.t.map(() => 4);
	const own = [];
	const e = spline(P, 1);
	const eT = nrm(add(e, spline(P, 0.96), -1));
	own.push(
		...place(
			[-1, 1].map(s => blob3([0.2 * s, 0, 0.02], [0.13, 0.17, 0.06], 1)),
			e,
			nrm(add(eT, [0, 0.15, 0])),
			r * 0.9,
		),
	);
	const Q = ctx.snout;
	const zt = z + 0.36 * L;
	ctx.snout = { ...Q, tip: [0, y - 0.3 * L, zt], root: { y, w: r * 1.28, h: r * 1.28, z }, trunk: 1 };
	return [...parts, ...out([body, ...own], key)];
};
MUZZLE.trunk = {
	n: 'Elephant trunk',
	cols: MCOL,
	c: DEF,
	opts: OPTS,
	nose: 'none',
	make: (J, B, list, o = {}, key = 'muzzle') => trunk(J, B, list, o, key),
};

const inGroup = g => Object.fromEntries(Object.entries(FACEBITS).filter(([, b]) => b.group === g));
export const KITSLOTS = [
	['muzzle', 'Muzzle', MUZZLE],
	['beak', 'Beak', BEAK],
	['nosetip', 'Nose', NOSE],
	...Object.entries({
		whiskers: 'whiskers',
		teeth: 'teeth',
		tongue: 'tongue',
		chinfur: 'chin',
		jowls: 'jowls',
		cheekfur: 'cheeks',
		browfur: 'brow',
		forelock: 'forelock',
		crest: 'crest',
		mane: 'mane',
		sideears: 'sideears',
		gills: 'gills',
		eyemark: 'marks',
	}).map(([id, g]) => [id, GROUPS[g], inGroup(g)]),
	...[1, 2, 3].map(i => ['furmark' + i, 'Marking ' + i, FURMARKS]),
].map(([id, n, map]) => ({ id, n, map }));
// C holds one { s, c, o } for each slot id. Returns cfg.kit, or null when nothing is worn
export function kitOf(C) {
	const q = id => (C[id]?.s && C[id].s !== 'none' ? C[id] : null);
	const bits = KITSLOTS.slice(3, -3)
		.map(s => q(s.id))
		.filter(Boolean);
	const marks = [1, 2, 3].map(i => q('furmark' + i)).filter(Boolean);
	const kit = { marks, muzzle: q('muzzle'), beak: q('beak'), nose: q('nosetip'), bits };
	return kit.muzzle || kit.beak || kit.nose || bits.length || marks.length ? kit : null;
}
// wearing the kit The colours of a part's own surfaces
export const kitLook = (c, wet = 0, deep = 0) => ({
	dye: c,
	dyeing: false,
	design: REGIONS({ gl: [wet, 0, 0, 0], ...(deep ? { root: [0.6, 0.5, 0.6], to: 0.9 } : {}) }),
	key: 'kit' + wet + (deep ? 'deep' : ''),
});
// Turns cfg.kit = { muzzle: { s, c, o }, beak, nose, bits: [{ s, c, o }] } into gear on the right head
export function applyKit(cfg) {
	const K = cfg.kit;
	if (!K) return cfg;
	if (K.marks?.length && (cfg.coat || /^(critter|mix)/.test(cfg.headform?.s || '')))
		cfg = {
			...cfg,
			coat: {
				s: 'plain',
				c: [cfg.look?.body?.skin || '#b98860'],
				...(cfg.coat || {}),
				o: { ...(cfg.coat?.o || {}), marks: K.marks, markK: cfg.kind === 'petit' ? 1.5 : 1 },
			},
		};
	if (!(K.muzzle || K.beak || K.nose || K.bits?.length)) return cfg;
	const on = p => p && p.s && p.s !== 'none';
	const bk = on(K.beak) && BEAK[K.beak.s];
	const hf =
		cfg.headform?.s && cfg.headform.s !== 'none' && cfg.headform.s !== 'human'
			? cfg.headform
			: {
					s: cfg.kind === 'petit' ? 'critter' : 'mix',
					c: ['#3a2a2c', '#8a2f3e', '#f4f1ea', '#2a262c'],
					o: { how: 0.8 },
				};
	if (!/^(critter|mix)(kit)?$/.test(hf.s)) return cfg;
	const base = hf.s.replace('kit', '');
	const how = base === 'mix' ? clamp(hf.o?.how ?? 0.8) : 1;
	const grow = lerp(0.45, 1, smooth(0.25, 0.75, how));
	const part = bk ? K.beak : on(K.muzzle) && how >= 0.25 ? K.muzzle : null;
	const mz = bk || (part && MUZZLE[part.s]);
	const full = !!mz;
	const o = { ...hf.o, ...(full ? { snout: 'kit' } : {}) };
	const gear = [];
	const look = {};
	const add1 = (key, P, p, extra) => {
		gear.push({
			key,
			make: (J, B, list) => {
				ctx.formO = o;
				return P.make(J, B, list, { ...extra, ...p.o }, key);
			},
		});
		look[key] = kitLook(p.c || P.c, P.wet || 0, key === 'muzzle' && !bk);
	};
	gear.push({
		key: 'kit0',
		make: () => {
			ctx.snout = null;
			return [];
		},
	});
	if (mz) add1(bk ? 'beak' : 'muzzle', bk ? { ...mz, wet: 0.45 } : mz, part, { k: grow });
	const ns =
		bk || part?.s === 'trunk'
			? null
			: on(K.nose)
				? K.nose
				: mz && !K.nose?.s
					? { s: mz.nose, o: { ns: mz.ns }, c: mz.nc }
					: null;
	if (ns && NOSE[ns.s]) {
		const N0 = NOSE[ns.s];
		const oo = { ...(mz ? { ns: mz.ns } : {}), ...ns.o };
		o.snout ||= 'none';
		add1('nose', N0, { ...ns, o: oo });
	}
	const bits = [...(K.bits || []).filter(on)];
	if (bk)
		for (const s of mz.bits)
			if (part.o?.comb !== 0 && !bits.some(b => FACEBITS[b.s]?.group === FACEBITS[s].group)) bits.push({ s });
	let coat = cfg.coat;
	const lay = q => {
		coat = {
			s: 'plain',
			c: [cfg.look?.body?.skin || '#b98860'],
			...(coat || {}),
			o: { ...(coat?.o || {}), ...q },
		};
	};
	for (const b of bits) {
		const P = FACEBITS[b.s];
		if (!P) continue;
		if (P.mark)
			lay({
				mark: P.mark,
				markC: b.c?.[0] || P.c[0],
				markK: (base === 'critter' ? 1.5 : 1) * (1 + 0.4 * (b.o?.size || 0)),
			});
		else add1('bit_' + P.group, P, b);
	}
	if (mz && coat) lay({ kit: 1 });
	if (base === 'mix' && how < 0.6)
		lay({ human: [cfg.look?.body?.face || '#ffe6da', 1 - smooth(0.0, 0.6, how)] });
	return {
		...cfg,
		coat,
		headform: { ...hf, s: full ? base + 'kit' : base, o },
		gear: [...gear, ...(cfg.gear || [])],
		look: { ...cfg.look, ...look },
	};
}
