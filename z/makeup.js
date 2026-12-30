// Makeup, marks that can be placed anywhere, skin finish and nails
import * as THREE from 'three';
import { measure, swell, LIPS } from './features.js';
import { DESIGN, R as REG } from './gear.js';
import { H, clamp, lerp, smooth } from './avatar.js';
import { take, lend } from './canvas.js';
const { abs, min, max, hypot, exp, PI, sin, cos, round, floor } = Math;
const mm = 1e-3;
const TAU = PI * 2;

// what there is to pick
const n = (l, more) => ({ n: l, ...more });
export const MAKEUP = {
	shadow: {
		n: 'Eyeshadow',
		cols: ['Colour', 'Second colour'],
		c: ['#b05a7a', '#f0b8c8'],
		a: 0.7,
		styles: {
			soft: n('Soft'),
			cut: n('Cut crease'),
			smoky: n('Smoky'),
			wing: n('Winged'),
			under: n('Under the eye'),
			block: n('Graphic'),
		},
	},
	liner: {
		n: 'Eyeliner',
		cols: ['Colour'],
		c: ['#1a1218', '#1a1218'],
		a: 0.95,
		styles: {
			thick: n('Thick'),
			wing: n('Wing'),
			twin: n('Double wing'),
			float: n('Floating line'),
			under: n('Lower line'),
			dots: n('Dotted'),
		},
	},
	lips: {
		n: 'Lipstick',
		cols: ['Colour', 'Second colour'],
		c: ['#c23a50', '#5a1020'],
		a: 0.9,
		styles: { matte: n('Matte'), gloss: n('Gloss'), two: n('Two colours'), dark: n('Dark centre') },
	},
	blush: {
		n: 'Blush',
		cols: ['Colour'],
		c: ['#f0705e', '#f0705e'],
		a: 0.5,
		styles: {
			apples: n('Cheeks'),
			high: n('Cheekbones'),
			bridge: n('Across the nose'),
			under: n('Under the eyes'),
			drape: n('Temples'),
		},
	},
	glow: {
		n: 'Highlighter',
		cols: ['Colour'],
		c: ['#fff4e2', '#fff4e2'],
		a: 0.7,
		styles: { soft: n('Soft'), wet: n('Wet look'), glitter: n('Glitter') },
	},
	freckles: {
		n: 'Freckles',
		cols: ['Colour'],
		c: ['#8a4a36', '#8a4a36'],
		a: 0.6,
		styles: { nose: n('Nose'), cheeks: n('Cheeks'), full: n('Whole face'), stars: n('Little stars') },
	},
	mole: {
		n: 'Beauty mark',
		cols: ['Colour'],
		c: ['#3a2024', '#3a2024'],
		a: 0.95,
		many: 1,
		move: 1,
		styles: { dot: n('Dot'), heart: n('Heart'), star: n('Star') },
	},
	gems: {
		n: 'Face gems',
		cols: ['Colour'],
		c: ['#8fe8ff', '#8fe8ff'],
		a: 1,
		many: 1,
		styles: {
			tears: n('Under the eyes'),
			corner: n('Eye corners'),
			brow: n('Along the brows'),
			third: n('Forehead'),
			cheek: n('Cheeks'),
			stud: n('Nose stud'),
		},
	},
	nails: {
		n: 'Nails',
		cols: ['Colour', 'Tips'],
		c: ['#d92b5a', '#d92b5a'],
		a: 1,
		styles: {
			short: n('Short'),
			round: n('Round'),
			long: n('Long'),
			point: n('Pointed'),
			square: n('Square'),
		},
	},
};
// Handy spots for a beauty mark, in the same x and y
export const MOLES = [
	['Under the eye', 0.56, 0.14],
	['Cheek', 0.62, -0.12],
	['Above the lip', 0.25, -0.36],
	['Below the lip', 0.19, -0.68],
	['Chin', 0.04, -0.92],
	['Beside the eye', 0.98, 0.4],
];
export const PLACES = {
	face: n('Face'),
	neck: n('Neck'),
	nape: n('Back of the neck'),
	shoulderL: n('Left shoulder'),
	shoulderR: n('Right shoulder'),
	upperarmL: n('Left upper arm'),
	upperarmR: n('Right upper arm'),
	forearmL: n('Left forearm'),
	forearmR: n('Right forearm'),
	handL: n('Left hand'),
	handR: n('Right hand'),
	thighL: n('Left thigh'),
	thighR: n('Right thigh'),
	shinL: n('Left shin'),
	shinR: n('Right shin'),
};

// shapes: drawn in a box from -1 to 1, y down
const poly = (g, P) => {
	g.beginPath();
	for (const [x, y] of P) g.lineTo(x, y);
	g.closePath();
	g.fill();
};
const disc = (g, x, y, r, q = r, t = 0) => {
	g.beginPath();
	g.ellipse(x, y, r, q, t, 0, TAU);
	g.fill();
};
const ring = (g, x, y, r, w, a0 = 0, a1 = TAU) => {
	g.lineWidth = w;
	g.beginPath();
	g.arc(x, y, r, a0, a1);
	g.stroke();
};
const star = (g, x, y, r, k = 0.42, p = 5, t = 0) =>
	poly(
		g,
		Array.from({ length: p * 2 }, (_, i) => {
			const a = -PI / 2 + t + (i / p) * PI;
			const q = i % 2 ? r * k : r;
			return [x + cos(a) * q, y + sin(a) * q];
		}),
	);
const heart = (g, x, y, s) => {
	g.beginPath();
	g.moveTo(x, y + s);
	g.bezierCurveTo(x - s * 1.6, y - s * 0.05, x - s * 0.85, y - s * 1.15, x, y - s * 0.38);
	g.bezierCurveTo(x + s * 0.85, y - s * 1.15, x + s * 1.6, y - s * 0.05, x, y + s);
	g.fill();
};
const rnd = s => () => {
	s = (s * 16807) % 2147483647;
	return s / 2147483647;
};
const blob = (g, x, y, r, seed, k = 0.35, q = 1) => {
	const R = rnd(seed + 7);
	const N = 9;
	const P = Array.from({ length: N }, (_, i) => {
		const a = (i / N) * TAU;
		const d = r * (1 - k + R() * k * 2);
		return [x + cos(a) * d, y + sin(a) * d * q];
	});
	g.beginPath();
	for (let i = 0; i < N; i++) {
		const A = P[i];
		const B = P[(i + 1) % N];
		const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
		i
			? g.quadraticCurveTo(A[0], A[1], m[0], m[1])
			: g.moveTo((P[N - 1][0] + A[0]) / 2, (P[N - 1][1] + A[1]) / 2) ||
				g.quadraticCurveTo(A[0], A[1], m[0], m[1]);
	}
	g.closePath();
	g.fill();
};
const M = (l, group, draw, more = {}) => ({ n: l, group, draw, ...more });
const line = (g, w, ...P) => {
	g.lineWidth = w;
	g.lineCap = g.lineJoin = 'round';
	g.beginPath();
	for (const [x, y] of P) g.lineTo(x, y);
	g.stroke();
};
export const MARKSHAPES = {
	// scars
	slash: M(
		'Slash',
		'Scars',
		(g, a, b) => {
			g.fillStyle = b;
			swell(g, [
				[-0.86, 0.22, 0.03],
				[-0.2, 0.02, 0.24],
				[0.4, -0.12, 0.2],
				[0.9, -0.24, 0.03],
			]);
			g.fillStyle = a;
			swell(g, [
				[-0.8, 0.21, 0.02],
				[-0.2, 0.02, 0.11],
				[0.4, -0.12, 0.09],
				[0.84, -0.23, 0.02],
			]);
		},
		{ c: ['#b06058', '#e0a898'], w: 0.55 },
	),
	stitched: M(
		'Stitched',
		'Scars',
		(g, a, b) => {
			g.fillStyle = b;
			swell(g, [
				[-0.9, 0.05, 0.04],
				[0, -0.03, 0.17],
				[0.9, 0.05, 0.04],
			]);
			g.strokeStyle = a;
			line(g, 0.055, [-0.86, 0.05], [0, -0.03], [0.86, 0.05]);
			for (let i = -3; i <= 3; i++) line(g, 0.055, [i * 0.24 - 0.04, -0.24], [i * 0.24 + 0.04, 0.22]);
		},
		{ c: ['#5a3034', '#d8a094'], w: 0.55 },
	),
	crossed: M(
		'Crossed',
		'Scars',
		(g, a) => {
			g.fillStyle = a;
			swell(g, [
				[-0.7, -0.7, 0.03],
				[0, 0, 0.17],
				[0.7, 0.7, 0.03],
			]);
			swell(g, [
				[0.62, -0.74, 0.03],
				[0.02, 0.02, 0.15],
				[-0.66, 0.66, 0.03],
			]);
		},
		{ c: ['#b06058', '#b06058'], w: 0.4 },
	),
	claws: M(
		'Claw marks',
		'Scars',
		(g, a) => {
			g.fillStyle = a;
			for (const [i, l] of [
				[-1, 0.8],
				[0, 1],
				[1, 0.86],
			])
				swell(g, [
					[i * 0.5 + 0.22, -0.9 * l, 0.02],
					[i * 0.5 + 0.05, -0.1, 0.19],
					[i * 0.5 - 0.2, 0.88 * l, 0.02],
				]);
		},
		{ c: ['#b04a48', '#b04a48'], w: 0.7 },
	),
	burn: M(
		'Burn',
		'Scars',
		(g, a, b) => {
			g.fillStyle = b;
			blob(g, 0, 0, 0.84, 3, 0.2, 0.8);
			g.fillStyle = a;
			g.globalAlpha *= 0.5;
			blob(g, -0.2, 0.06, 0.42, 5, 0.35);
			blob(g, 0.36, -0.14, 0.26, 9, 0.35);
			blob(g, 0.1, 0.42, 0.2, 4, 0.3);
		},
		{ c: ['#b8584e', '#dc9484'], w: 0.7 },
	),
	// tattoos
	bands: M(
		'Bands',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			g.fillRect(-1, -0.46, 2, 0.34);
			g.fillRect(-1, 0.06, 2, 0.1);
			g.fillStyle = b;
			g.fillRect(-1, 0.3, 2, 0.1);
		},
		{ c: ['#1f2430', '#1f2430'], w: 1, wrap: 1 },
	),
	waves: M(
		'Waves',
		'Tattoos',
		(g, a, b) => {
			[-0.42, 0, 0.42].forEach((y, k) => {
				g.strokeStyle = k === 1 ? b : a;
				g.lineWidth = 0.15;
				g.beginPath();
				for (let i = 0; i <= 60; i++) {
					const x = -1 + i / 30;
					g.lineTo(x, y + 0.13 * sin(x * PI * 4 + k * 1.4));
				}
				g.stroke();
			});
		},
		{ c: ['#24507a', '#3aa0c0'], w: 1, wrap: 1 },
	),
	peaks: M(
		'Peaks',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			for (let i = 0; i < 8; i++)
				poly(g, [
					[-1 + i / 4, 0.4],
					[-0.875 + i / 4, -0.42],
					[-0.75 + i / 4, 0.4],
				]);
			g.fillStyle = b;
			g.fillRect(-1, 0.5, 2, 0.1);
		},
		{ c: ['#1f2430', '#1f2430'], w: 1, wrap: 1 },
	),
	vine: M(
		'Vine',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			swell(g, [
				[-0.2, 0.95, 0.05],
				[0.18, 0.5, 0.1],
				[-0.2, 0.05, 0.1],
				[0.2, -0.45, 0.09],
				[0, -0.92, 0.03],
			]);
			for (const [x, y, t] of [
				[0.42, 0.56, -0.6],
				[-0.46, 0.18, 0.5],
				[0.46, -0.3, -0.5],
				[-0.26, -0.62, 0.7],
			]) {
				g.fillStyle = b;
				g.save();
				g.translate(x, y);
				g.rotate(t);
				poly(g, [
					[-0.24, 0],
					[-0.06, -0.13],
					[0.24, 0],
					[-0.06, 0.13],
				]);
				g.restore();
			}
		},
		{ c: ['#2a4a3a', '#3f7a54'], w: 0.8 },
	),
	flame: M(
		'Flame',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			g.beginPath();
			g.moveTo(0, 0.92);
			g.bezierCurveTo(-0.9, 0.8, -0.72, 0.02, -0.32, -0.24);
			g.bezierCurveTo(-0.34, 0.06, -0.14, 0.1, -0.1, -0.06);
			g.bezierCurveTo(-0.2, -0.46, 0.06, -0.74, 0.26, -0.94);
			g.bezierCurveTo(0.2, -0.5, 0.78, -0.16, 0.66, 0.34);
			g.bezierCurveTo(0.6, 0.72, 0.32, 0.9, 0, 0.92);
			g.fill();
			g.fillStyle = b;
			g.beginPath();
			g.moveTo(0.02, 0.8);
			g.bezierCurveTo(-0.42, 0.66, -0.26, 0.3, 0.06, 0.02);
			g.bezierCurveTo(0.06, 0.3, 0.42, 0.36, 0.34, 0.58);
			g.bezierCurveTo(0.28, 0.74, 0.16, 0.8, 0.02, 0.8);
			g.fill();
		},
		{ c: ['#c0392b', '#ffb347'], w: 0.55 },
	),
	bolt: M(
		'Lightning',
		'Tattoos',
		(g, a) => {
			g.fillStyle = a;
			poly(g, [
				[0.16, -0.94],
				[-0.52, 0.14],
				[-0.08, 0.14],
				[-0.26, 0.94],
				[0.54, -0.24],
				[0.08, -0.24],
				[0.36, -0.94],
			]);
		},
		{ c: ['#f0b52a', '#f0b52a'], w: 0.5 },
	),
	moons: M(
		'Moon phases',
		'Tattoos',
		(g, a) => {
			g.fillStyle = g.strokeStyle = a;
			const cres = (x, r, s) => {
				g.save();
				g.translate(x, 0);
				g.scale(s, 1);
				g.beginPath();
				g.arc(0, 0, r, -PI / 2, PI / 2);
				g.ellipse(0, 0, r * 0.42, r, 0, PI / 2, -PI / 2, true);
				g.closePath();
				g.fill();
				g.restore();
			};
			disc(g, 0, 0, 0.27);
			cres(-0.52, 0.2, -1);
			cres(0.52, 0.2, 1);
			cres(-0.86, 0.13, -1);
			cres(0.86, 0.13, 1);
		},
		{ c: ['#2a2f4a', '#2a2f4a'], w: 0.8 },
	),
	sun: M(
		'Sun',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			for (let i = 0; i < 12; i++) {
				const t = (i / 12) * TAU;
				const r = i % 2 ? 0.7 : 0.94;
				poly(g, [
					[cos(t) * r, sin(t) * r],
					[cos(t + 0.16) * 0.5, sin(t + 0.16) * 0.5],
					[cos(t - 0.16) * 0.5, sin(t - 0.16) * 0.5],
				]);
			}
			disc(g, 0, 0, 0.4);
			g.fillStyle = b;
			disc(g, 0, 0, 0.22);
		},
		{ c: ['#c98a2a', '#fbe3b0'], w: 0.6 },
	),
	stars: M(
		'Stars',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			star(g, -0.32, 0.26, 0.46);
			star(g, 0.42, -0.3, 0.32, 0.42, 5, 0.3);
			g.fillStyle = b;
			star(g, 0.48, 0.46, 0.18);
			star(g, -0.4, -0.56, 0.16);
		},
		{ c: ['#2a2f4a', '#6a6fa0'], w: 0.6 },
	),
	blossom: M(
		'Blossom',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			for (let i = 0; i < 5; i++) {
				const t = (i / 5) * TAU - PI / 2;
				g.save();
				g.rotate(t);
				g.beginPath();
				g.moveTo(0.1, 0);
				g.bezierCurveTo(0.3, -0.46, 0.86, -0.4, 0.84, -0.06);
				g.lineTo(0.72, 0);
				g.lineTo(0.84, 0.06);
				g.bezierCurveTo(0.86, 0.4, 0.3, 0.46, 0.1, 0);
				g.fill();
				g.restore();
			}
			g.fillStyle = b;
			disc(g, 0, 0, 0.15);
		},
		{ c: ['#d8648a', '#fbe08a'], w: 0.6 },
	),
	feather: M(
		'Feather',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			g.beginPath();
			g.moveTo(-0.12, 0.62);
			g.bezierCurveTo(-0.5, 0.1, -0.22, -0.66, 0.16, -0.94);
			g.bezierCurveTo(0.5, -0.4, 0.34, 0.24, -0.02, 0.62);
			g.fill();
			g.strokeStyle = b;
			line(g, 0.05, [-0.2, 0.95], [-0.02, 0.3], [0.12, -0.74]);
			for (const y of [0.3, 0.02, -0.26]) {
				line(g, 0.04, [0.0, y], [0.24, y - 0.22]);
				line(g, 0.04, [0.0, y + 0.06], [-0.24, y - 0.12]);
			}
		},
		{ c: ['#2a3550', '#d8def0'], w: 0.7 },
	),
	arrow: M(
		'Arrow',
		'Tattoos',
		(g, a) => {
			g.strokeStyle = g.fillStyle = a;
			line(g, 0.08, [0, 0.7], [0, -0.6]);
			poly(g, [
				[0, -0.96],
				[-0.24, -0.52],
				[0.24, -0.52],
			]);
			for (const y of [0.52, 0.68, 0.84]) {
				line(g, 0.07, [0, y - 0.1], [-0.22, y + 0.06]);
				line(g, 0.07, [0, y - 0.1], [0.22, y + 0.06]);
			}
		},
		{ c: ['#1f2430', '#1f2430'], w: 0.7 },
	),
	prism: M(
		'Triangles',
		'Tattoos',
		(g, a, b) => {
			g.strokeStyle = a;
			g.lineJoin = 'miter';
			g.lineWidth = 0.09;
			g.beginPath();
			g.moveTo(0, -0.86);
			g.lineTo(0.8, 0.56);
			g.lineTo(-0.8, 0.56);
			g.closePath();
			g.stroke();
			g.fillStyle = b;
			poly(g, [
				[0, 0.3],
				[0.34, -0.24],
				[-0.34, -0.24],
			]);
			g.strokeStyle = a;
			line(g, 0.06, [-0.5, 0.8], [0.5, 0.8]);
		},
		{ c: ['#1f2430', '#3a8fa0'], w: 0.6 },
	),
	thorns: M(
		'Thorns',
		'Tattoos',
		(g, a) => {
			g.fillStyle = a;
			swell(g, [
				[-0.94, 0.24, 0.04],
				[-0.46, -0.14, 0.17],
				[0.04, 0.16, 0.2],
				[0.52, -0.16, 0.17],
				[0.95, 0.2, 0.03],
			]);
			for (const [x, y, d] of [
				[-0.6, -0.08, -1],
				[-0.2, 0.1, 1],
				[0.18, 0.1, -1],
				[0.62, -0.14, 1],
			])
				poly(g, [
					[x - 0.12, y],
					[x + 0.12, y],
					[x + 0.1 * d, y - 0.48 * d],
				]);
		},
		{ c: ['#1f2430', '#1f2430'], w: 0.8 },
	),
	rune: M(
		'Runes',
		'Tattoos',
		(g, a) => {
			g.strokeStyle = a;
			const w = 0.1;
			line(g, w, [-0.62, 0.64], [-0.62, -0.64], [-0.3, -0.3]);
			line(g, w, [-0.62, 0.06], [-0.3, 0.38]);
			line(g, w, [0, -0.64], [0, 0.64]);
			line(g, w, [-0.18, -0.18], [0.18, -0.42]);
			line(g, w, [0.36, 0.64], [0.62, -0.64], [0.86, 0.64]);
			line(g, w, [0.44, 0.2], [0.8, 0.2]);
		},
		{ c: ['#3a6a8a', '#3a6a8a'], w: 0.7 },
	),
	heart: M(
		'Heart',
		'Tattoos',
		(g, a, b) => {
			g.fillStyle = a;
			heart(g, 0, 0, 0.74);
			g.fillStyle = b;
			g.globalAlpha *= 0.8;
			disc(g, -0.34, -0.28, 0.13, 0.09, -0.6);
		},
		{ c: ['#c8304a', '#ffd0d8'], w: 0.4 },
	),
	// patterns
	stripes: M(
		'Stripes',
		'Patterns',
		(g, a) => {
			g.fillStyle = a;
			for (const [y, s, l] of [
				[-0.68, 1, 0.9],
				[-0.34, -1, 0.8],
				[0, 1, 1],
				[0.34, -1, 0.85],
				[0.68, 1, 0.8],
			]) {
				swell(g, [
					[s, y - 0.04, 0.24],
					[s * (1 - l * 0.6), y + 0.05, 0.16],
					[s * (1 - l * 1.15), y - 0.02, 0.02],
				]);
			}
		},
		{ c: ['#3a2a2c', '#3a2a2c'], w: 1.1 },
	),
	spots: M(
		'Spots',
		'Patterns',
		(g, a, b) => {
			[
				[-0.6, -0.6, 0.24],
				[0.1, -0.7, 0.18],
				[0.62, -0.44, 0.25],
				[-0.18, -0.12, 0.27],
				[0.5, 0.16, 0.2],
				[-0.7, 0.22, 0.2],
				[-0.2, 0.58, 0.24],
				[0.42, 0.7, 0.2],
				[0.86, 0.56, 0.13],
				[-0.76, 0.78, 0.13],
			].forEach(([x, y, r], i) => {
				g.fillStyle = a;
				blob(g, x, y, r, i + 3, 0.16);
				g.fillStyle = b;
				blob(g, x, y, r * 0.48, i + 8, 0.2);
			});
		},
		{ c: ['#5a3a2a', '#b07a4a'], w: 1 },
	),
	scales: M(
		'Scales',
		'Patterns',
		(g, a, b) => {
			for (let j = 5; j >= -5; j--)
				for (let i = -4; i <= 4; i++) {
					const x = i * 0.23 + (j & 1 ? 0.115 : 0);
					const y = j * 0.17;
					const d = hypot(x * 1.05, y * 0.95);
					if (d > 0.92) continue;
					const r = 0.135 * (1 - smooth(0.55, 0.95, d) * 0.55);
					g.fillStyle = a;
					disc(g, x, y, r, r * 0.92);
					g.fillStyle = b;
					disc(g, x, y + r * 0.22, r * 0.72, r * 0.62);
				}
		},
		{ c: ['#1f6a6a', '#4ab8a8'], w: 0.9 },
	),
	circuit: M(
		'Circuit',
		'Patterns',
		(g, a, b) => {
			g.strokeStyle = a;
			g.fillStyle = b;
			const w = 0.075;
			for (const P of [
				[
					[-0.8, -0.9],
					[-0.8, -0.3],
					[-0.4, 0.1],
					[-0.4, 0.9],
				],
				[
					[-0.1, -0.9],
					[-0.1, -0.2],
					[0.25, 0.15],
					[0.25, 0.62],
				],
				[
					[0.75, -0.72],
					[0.75, -0.1],
					[0.52, 0.13],
					[0.52, 0.9],
				],
				[
					[-0.8, 0.3],
					[-0.8, 0.82],
				],
				[
					[0.2, -0.62],
					[0.44, -0.38],
					[0.44, -0.12],
				],
			])
				line(g, w, ...P);
			for (const [x, y] of [
				[0.25, 0.7],
				[0.75, -0.8],
				[-0.8, 0.22],
				[0.2, -0.7],
				[0.44, -0.05],
				[-0.4, 0.92],
			])
				disc(g, x, min(y, 0.9), 0.09);
		},
		{ c: ['#2ad8e0', '#c8fbff'], w: 0.9 },
	),
	hexes: M(
		'Hexagons',
		'Patterns',
		(g, a, b) => {
			for (let j = -2; j <= 2; j++)
				for (let i = -2; i <= 2; i++) {
					const x = i * 0.42 + (j & 1 ? 0.21 : 0);
					const y = j * 0.365;
					const d = hypot(x, y);
					if (d > 0.86) continue;
					const P = Array.from({ length: 6 }, (_, k) => [
						x + cos((k * PI) / 3 + PI / 6) * 0.2,
						y + sin((k * PI) / 3 + PI / 6) * 0.2,
					]);
					if ((i * 3 + j * 5) % 4 === 0) {
						g.fillStyle = b;
						poly(g, P);
					} else {
						g.strokeStyle = a;
						g.lineWidth = 0.05;
						g.beginPath();
						for (const q of P) g.lineTo(...q);
						g.closePath();
						g.stroke();
					}
				}
		},
		{ c: ['#7a5af0', '#b8a8ff'], w: 0.9 },
	),
	cracks: M(
		'Cracks',
		'Patterns',
		(g, a) => {
			g.strokeStyle = a;
			line(g, 0.085, [-0.1, -0.96], [0.08, -0.55], [-0.16, -0.2], [0.1, 0.2], [-0.06, 0.55], [0.12, 0.95]);
			line(g, 0.06, [0.08, -0.55], [0.45, -0.36], [0.62, -0.05]);
			line(g, 0.06, [-0.16, -0.2], [-0.52, -0.05], [-0.66, 0.28]);
			line(g, 0.055, [0.1, 0.2], [0.44, 0.4], [0.52, 0.74]);
			line(g, 0.045, [-0.52, -0.05], [-0.84, -0.2]);
		},
		{ c: ['#e0b040', '#e0b040'], w: 0.8 },
	),
	// natural
	vitiligo: M(
		'Vitiligo',
		'Natural',
		(g, a) => {
			g.fillStyle = a;
			blob(g, -0.26, -0.18, 0.56, 11, 0.28);
			blob(g, 0.46, 0.3, 0.38, 4, 0.32);
			blob(g, -0.46, 0.62, 0.22, 6, 0.3);
			blob(g, 0.52, -0.52, 0.2, 9, 0.3);
			blob(g, 0.06, 0.74, 0.13, 2, 0.3);
		},
		{ c: ['#fbe6da', '#fbe6da'], w: 1 },
	),
	birthmark: M(
		'Birthmark',
		'Natural',
		(g, a) => {
			g.fillStyle = a;
			blob(g, 0, 0, 0.66, 21, 0.34, 0.8);
			blob(g, 0.62, 0.42, 0.14, 3, 0.3);
		},
		{ c: ['#9a5a48', '#9a5a48'], w: 0.4 },
	),
	speckles: M(
		'Freckles',
		'Natural',
		(g, a) => {
			const R = rnd(77);
			g.fillStyle = a;
			for (let i = 0; i < 46; i++) {
				const t = R() * TAU;
				const d = R() ** 0.6 * 0.92;
				disc(g, cos(t) * d, sin(t) * d, 0.022 + R() * 0.032);
			}
		},
		{ c: ['#9a5a40', '#9a5a40'], w: 0.9 },
	),
	// everyday
	bandage: M(
		'Bandage',
		'Everyday',
		(g, a, b) => {
			g.fillStyle = a;
			g.fillRect(-1, -0.62, 2, 1.24);
			g.strokeStyle = b;
			for (const y of [-0.4, -0.12, 0.16, 0.42]) line(g, 0.035, [-1, y - 0.07], [1, y + 0.07]);
			g.fillStyle = b;
			g.fillRect(-1, -0.64, 2, 0.045);
			g.fillRect(-1, 0.595, 2, 0.045);
		},
		{ c: ['#f4efe6', '#cfc4b4'], w: 1, wrap: 1 },
	),
	plaster: M(
		'Plaster',
		'Everyday',
		(g, a, b) => {
			g.fillStyle = a;
			g.beginPath();
			g.roundRect(-0.92, -0.3, 1.84, 0.6, 0.28);
			g.fill();
			g.fillStyle = b;
			g.beginPath();
			g.roundRect(-0.32, -0.24, 0.64, 0.48, 0.06);
			g.fill();
			for (const x of [-0.72, -0.54, 0.54, 0.72]) for (const y of [-0.12, 0.12]) disc(g, x, y, 0.03);
		},
		{ c: ['#e8b48c', '#c98a62'], w: 0.35 },
	),
	dirt: M(
		'Dirt',
		'Everyday',
		(g, a) => {
			g.fillStyle = a;
			const A = g.globalAlpha;
			g.globalAlpha = A * 0.42;
			swell(g, [
				[-0.92, 0.02, 0.04],
				[-0.35, -0.1, 0.42],
				[0.25, 0.04, 0.34],
				[0.9, -0.14, 0.04],
			]);
			g.globalAlpha = A * 0.55;
			swell(g, [
				[-0.62, 0.2, 0.03],
				[-0.05, 0.1, 0.2],
				[0.62, 0.16, 0.03],
			]);
			g.globalAlpha = A * 0.75;
			for (const [x, y, r] of [
				[0.62, 0.34, 0.06],
				[-0.58, 0.42, 0.05],
				[0.34, -0.4, 0.045],
				[-0.7, -0.34, 0.04],
				[0.1, 0.46, 0.035],
			])
				disc(g, x, y, r);
		},
		{ c: ['#6a5040', '#6a5040'], w: 0.6 },
	),
	strokes: M(
		'War paint',
		'Everyday',
		(g, a, b) => {
			[
				[-0.42, a],
				[0, b],
				[0.42, a],
			].forEach(([y, c], i) => {
				g.fillStyle = c;
				swell(g, [
					[-0.86 + i * 0.06, y + 0.05, 0.2],
					[-0.2, y - 0.03, 0.3],
					[0.5, y + 0.02, 0.26],
					[0.9 - i * 0.08, y - 0.02, 0.1],
				]);
			});
		},
		{ c: ['#b0302a', '#f2e8dc'], w: 0.6 },
	),
	hand: M(
		'Handprint',
		'Everyday',
		(g, a) => {
			g.fillStyle = a;
			blob(g, 0.02, 0.42, 0.4, 5, 0.1);
			for (const [x, y, t, l] of [
				[-0.36, -0.16, -0.24, 0.34],
				[-0.12, -0.36, -0.07, 0.4],
				[0.14, -0.36, 0.08, 0.39],
				[0.38, -0.18, 0.26, 0.32],
				[-0.6, 0.3, -0.95, 0.26],
			]) {
				g.save();
				g.translate(x, y);
				g.rotate(t);
				g.beginPath();
				g.roundRect(-0.095, -l, 0.19, l * 1.55, 0.095);
				g.fill();
				g.restore();
			}
		},
		{ c: ['#b0302a', '#b0302a'], w: 0.7 },
	),
	paw: M(
		'Paw print',
		'Everyday',
		(g, a) => {
			g.fillStyle = a;
			g.beginPath();
			g.moveTo(0, 0.02);
			g.bezierCurveTo(0.4, 0.04, 0.66, 0.5, 0.46, 0.7);
			g.bezierCurveTo(0.28, 0.84, 0.14, 0.68, 0, 0.68);
			g.bezierCurveTo(-0.14, 0.68, -0.28, 0.84, -0.46, 0.7);
			g.bezierCurveTo(-0.66, 0.5, -0.4, 0.04, 0, 0.02);
			g.fill();
			disc(g, -0.6, -0.1, 0.15, 0.21, -0.35);
			disc(g, -0.23, -0.46, 0.16, 0.23, -0.1);
			disc(g, 0.23, -0.46, 0.16, 0.23, 0.1);
			disc(g, 0.6, -0.1, 0.15, 0.21, 0.35);
		},
		{ c: ['#2f3340', '#2f3340'], w: 0.4 },
	),
};

// anything from outside is checked
const HEX = /^#[0-9a-f]{6}$/i;
const num = (v, a, b, d) =>
	v !== null && v !== '' && Number.isFinite(+v) ? round(clamp(+v, a, b) * 1000) / 1000 : d;
const hex = (v, d) => (HEX.test(v) ? v.toLowerCase() : d);
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const obj = v => v && typeof v === 'object' && !Array.isArray(v);

const suits = (k, skin) => {
	if (!HEX.test(skin)) return null;
	const [r, g, b] = rgb(skin);
	const l = (r * 0.3 + g * 0.55 + b * 0.15) / 255;
	const dark = 1 - smooth(0.22, 0.62, l);
	const t = (h, q) => mixc(skin, h, q);
	return (
		{
			freckles: () => [t('#4a1408', 0.42 + dark * 0.14)],
			mole: () => [t('#1c0a0c', 0.8)],
			glow: () => [t('#fff6e6', 0.92 - dark * 0.42)],
			blush: () => (dark > 0.5 ? [t('#d8505c', 0.46)] : null),
			speckles: () => [t('#4a1408', 0.42 + dark * 0.14)],
			birthmark: () => [t('#5a1420', 0.4)],
			slash: () => [t('#a03a3c', 0.52), t('#ffd6c8', 0.34)],
			stitched: () => [t('#2a0c14', 0.66), t('#ffd6c8', 0.3)],
			crossed: () => [t('#a03a3c', 0.52)],
			claws: () => [t('#a8302c', 0.58)],
			burn: () => [t('#a02a28', 0.5), t('#ffb0a0', 0.3)],
			vitiligo: () => [t('#fff3ea', 0.55 + dark * 0.27)],
			dirt: () => [t('#3a2618', 0.62)],
		}[k]?.() || null
	);
};
export const newMakeup = (k, s, skin) => {
	const K = MAKEUP[k];
	const c = suits(k, skin) || K.c;
	return {
		k,
		s: s || Object.keys(K.styles)[0],
		c: c[0],
		c2: c[1] || c[0],
		a: K.a,
		...(K.move ? { x: 0.56, y: 0.14 } : {}),
	};
};

export const START = {
	forearm: [0.4, 0],
	upperarm: [0.4, -0.1],
	shoulder: [0.3, 0],
	thigh: [0, -0.5],
	face: [0.5, -0.1],
};
// Ink that would disappear on this skin is made lighter or darker
const seen = (h, skin) => {
	if (!HEX.test(skin)) return h;
	const a = rgb(h);
	const b = rgb(skin);
	return hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 78
		? h
		: b[0] * 0.3 + b[1] * 0.55 + b[2] * 0.15 < 115
			? mixc(h, '#f0e2c8', 0.62)
			: mixc(h, '#5a6070', 0.35);
};
export const newMark = (s, z = 'forearmL', skin) => {
	const S = MARKSHAPES[s];
	const c = suits(s, skin) || S.c.map(h => seen(h, skin));
	return {
		s,
		z,
		x: START[z.replace(/[LR]$/, '')]?.[0] || 0,
		y: START[z.replace(/[LR]$/, '')]?.[1] || 0,
		r: 0,
		w: S.w,
		m: 0,
		c: c[0],
		c2: c[1] || c[0],
		a: 1,
	};
};
export function cleanMakeup(l) {
	const seen = new Set();
	const out = [];
	for (const q of (Array.isArray(l) ? l : []).slice(0, 40)) {
		if (!obj(q) || !own(MAKEUP, q.k)) continue;
		const K = MAKEUP[q.k];
		if (!own(K.styles, q.s) || (!K.many && seen.has(q.k)) || out.length >= 24) continue;
		seen.add(q.k);
		const d = newMakeup(q.k, q.s);
		const r = { k: q.k, s: q.s, c: hex(q.c, d.c), c2: hex(q.c2, d.c2), a: num(q.a, 0, 1, d.a) };
		if (K.move) {
			r.x = num(q.x, -1, 1, d.x);
			r.y = num(q.y, -1, 1, d.y);
		}
		out.push(r);
	}
	return out;
}
export const cleanMarks = l =>
	(Array.isArray(l) ? l : [])
		.filter(q => obj(q) && own(MARKSHAPES, q.s) && own(PLACES, q.z))
		.slice(0, 10)
		.map(q => {
			const d = newMark(q.s, q.z);
			return {
				s: q.s,
				z: q.z,
				x: num(q.x, -1, 1, 0),
				y: num(q.y, -1, 1, 0),
				r: num(q.r, -180, 180, 0),
				w: num(q.w, 0.1, 1.5, d.w),
				m: q.m ? 1 : 0,
				c: hex(q.c, d.c),
				c2: hex(q.c2, d.c2),
				a: num(q.a, 0, 1, 1),
			};
		});
export const cleanSkin = q => {
	q = obj(q) ? q : {};
	return {
		under: num(q.under, -1, 1, 0),
		sheen: num(q.sheen, 0, 1, 0),
		flush: num(q.flush, 0, 1, 0),
		dip: num(q.dip, 0, 1, 0),
		dipc: hex(q.dipc, '#5a3fd8'),
	};
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = v => '#' + v.map(c => clamp(round(c), 0, 255).toString(16).padStart(2, '0')).join('');
// A little of it for Random: one small idea at a time, in colours that suit the character
export function dabble(c, r = Math.random) {
	const any = l => l[floor(r() * l.length)];
	const sk = c.skin?.c?.[0];
	const mk = (k, s, more) => ({ ...newMakeup(k, s, sk), ...more });
	const eye = c.eyes?.c?.[0] || '#b05a7a';
	const pink = any(['#e8788a', '#f0705e', '#d8607a']);
	const spot = any(MOLES);
	const mark = (s, z, more) => ({ ...newMark(s, z, sk), m: 1, ...more });
	const face = [
		() => [
			mk('blush', any(['apples', 'high', 'bridge']), { a: 0.4 }),
			mk('lips', 'gloss', { c: pink, a: 0.6 }),
		],
		() => [mk('freckles', any(['nose', 'cheeks']), { a: 0.5 })],
		() => [mk('mole', 'dot', { x: spot[1] * (r() < 0.5 ? 1 : -1), y: spot[2] })],
		() => [mk('shadow', 'soft', { c: eye, c2: mixc(eye, '#ffffff', 0.5), a: 0.45 }), mk('liner', 'wing')],
		() => [mk('nails', any(['short', 'round']), { c: eye, c2: eye })],
	];
	const body = [
		() => [mark(any(['bands', 'waves', 'peaks']), any(['upperarmL', 'forearmL']), { m: 0 })],
		() => [
			mark(
				any(['star', 'stars', 'moons', 'bolt', 'blossom'].filter(k => MARKSHAPES[k])),
				any(['shoulderL', 'forearmR', 'thighL']),
				{ m: 0 },
			),
		],
		() => [mark(any(['slash', 'plaster']), any(['forearmR', 'shinL']), { m: 0 })],
	];
	if (r() < 0.7) c.makeup = any(face)();
	else c.bodymarks = any(body)();
	return c;
}
// Undertone: cooler towards rose, warmer towards gold, at the same brightness
export const toned = (h, u) => {
	if (!u) return h;
	const [r, g, b] = rgb(h);
	const k = (u * (r + g + b)) / 765;
	const q = u > 0 ? [r, g + k, b - k * 10] : [r, g + k * 5, b - k * 3];
	const l = (r * 0.3 + g * 0.55 + b * 0.15) / max(1, q[0] * 0.3 + q[1] * 0.55 + q[2] * 0.15);
	return toHex(q.map(v => v * l));
};
const mixc = (a, b, t) => {
	const A = rgb(a);
	const B = rgb(b);
	return toHex(A.map((v, i) => lerp(v, B[i], t)));
};
const rgba = (h, a) => {
	const [r, g, b] = rgb(h);
	return `rgba(${r},${g},${b},${a})`;
};

const near = new WeakMap();
function lidPoints(Q) {
	let L = near.get(Q);
	if (L) return L;
	const P = Q.skin.pos;
	const find = q => {
		let b = 0;
		let d = 9;
		for (let i = 0; i < Q.skin.n; i++) {
			const e = hypot(P[i * 3] - Q.cx - q[0], P[i * 3 + 1] - q[1], P[i * 3 + 2] - q[2]);
			if (e < d) {
				d = e;
				b = i;
			}
		}
		return b;
	};
	near.set(Q, (L = { U: Q.U.map(find), D: Q.D.map(find) }));
	return L;
}
const along = P => t => {
	t = clamp(t) * (P.length - 1);
	const i = min(P.length - 2, floor(t));
	const f = t - i;
	return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)];
};
function faceMap(hero, E) {
	const Q = measure(hero.av.B);
	const p = hero.av.list.find(p => p.key === 'body' && p.n > 300 && /Face_00_SKIN/.test(p.name));
	const X = p?.rest;
	if (!X) return null;
	const L = lidPoints(Q);
	const at = i => [(X[i * 3] - Q.cx) / mm, (X[i * 3 + 1] - E.eye[1]) / mm];
	const even = l => {
		const P = l.map(at);
		const S = [0];
		for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
		const T = S[S.length - 1] || 1;
		return Array.from({ length: 17 }, (_, k) => {
			const s = (k / 16) * T;
			let i = 1;
			while (i < S.length - 1 && S[i] < s) i++;
			const f = (s - S[i - 1]) / (S[i] - S[i - 1] || 1);
			return [lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][1], P[i][1], f)];
		});
	};
	const lp = Q.lipI.map(at).sort((a, b) => a[0] - b[0]);
	const x0 = lp[0][0];
	const x1 = lp[lp.length - 1][0];
	const lip = Array.from({ length: 13 }, (_, i) => {
		const x = lerp(x0, x1, i / 12);
		let s = 0;
		let w = 1e-9;
		for (const q of lp) {
			const k = exp(-(((q[0] - x) / 2.2) ** 2));
			s += q[1] * k;
			w += k;
		}
		return [x, s / w];
	});
	return {
		U: along(even(L.U)),
		D: along(even(L.D)),
		lip,
		ky: (E.eye[1] - E.chin) / 0.0921,
		chin: (E.chin - E.eye[1]) / mm,
		masc: Q.masc,
	};
}
const soft = (g, x, y, rx, ry, c, a, t = 0) => {
	g.save();
	g.translate(x, y);
	g.rotate(t);
	g.scale(rx, ry);
	const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
	G.addColorStop(0, rgba(c, a));
	G.addColorStop(0.5, rgba(c, a * 0.62));
	G.addColorStop(1, rgba(c, 0));
	g.fillStyle = G;
	g.fillRect(-1, -1, 2, 2);
	g.restore();
};
// A band that starts at the lid and reaches h(t) further, up or down
const band = (g, f, h, up, ext = 0) => {
	g.beginPath();
	for (let i = 0; i <= 24; i++) {
		const q = f(i / 24);
		g.lineTo(q[0], q[1] - up * 0.6);
	}
	if (ext) {
		const q = f(1);
		g.lineTo(q[0] + ext, q[1] + up * h(1) * 0.7);
	}
	for (let i = 24; i >= 0; i--) {
		const t = i / 24;
		const q = f(t);
		const o = (t - 0.5) * 2;
		g.lineTo(q[0] + o * abs(o) * h(t) * 0.35, q[1] + up * h(t));
	}
	g.closePath();
	g.fill();
};
const gem = (g, x, y, r, c) => {
	r *= 1.5;
	g.fillStyle = mixc(c, '#101020', 0.45);
	disc(g, x, y, r);
	g.fillStyle = c;
	disc(g, x, y, r * 0.82);
	g.fillStyle = mixc(c, '#ffffff', 0.55);
	g.beginPath();
	g.moveTo(x, y + r * 0.7);
	g.lineTo(x - r * 0.6, y + r * 0.05);
	g.lineTo(x, y - r * 0.15);
	g.lineTo(x + r * 0.3, y + r * 0.35);
	g.fill();
	g.fillStyle = '#ffffff';
	disc(g, x - r * 0.28, y + r * 0.34, r * 0.2);
};
const DRAWN = {
	blush(g, F, o) {
		const y = v => v * F.ky;
		const P = {
			apples: [[40, -27, 14, 10, 0]],
			high: [[57, -21, 22, 8, 0.62]],
			bridge: [
				[22, -23, 26, 8, 0],
				[42, -25, 13, 9, 0],
			],
			under: [[41, -18, 19, 6.5, 0]],
			drape: [
				[66, -4, 24, 11, 1.05],
				[56, -22, 15, 9, 0.6],
			],
		}[o.s];
		for (const s of [1, -1])
			for (const [a, b, rx, ry, t] of P)
				soft(g, s * a, y(b), rx, ry, o.c, o.a * (o.s === 'bridge' ? 0.58 : 0.85), s * t);
	},
	freckles(g, F, o) {
		const R = rnd({ nose: 5, cheeks: 13, full: 29, stars: 41 }[o.s]);
		const N = { nose: 26, cheeks: 44, full: 96, stars: 20 }[o.s];
		g.fillStyle = o.c;
		for (let i = 0; i < N; i++) {
			const s = R() < 0.5 ? -1 : 1;
			let x;
			let y;
			if (o.s === 'nose') {
				x = (R() * 2 - 1) * 21;
				y = -27 + (R() * 2 - 1) * 9 * (1 - abs(x) / 30);
			} else if (o.s === 'full') {
				x = (R() * 2 - 1) * 62;
				y = 26 - R() * 88;
				if (abs(abs(x) - 44) < 23 && y > -15 && y < 15) continue;
				if (abs(x) < 24 && y < -48) continue;
			} else {
				x = s * (17 + R() * 40);
				y = -20 - R() * 19;
			}
			const r = o.s === 'stars' ? 1.5 + R() * 1.3 : 0.55 + R() * 0.75;
			g.globalAlpha = o.a * (0.65 + R() * 0.35);
			o.s === 'stars' ? star(g, x, y * F.ky, r, 0.4, 4, R()) : disc(g, x, y * F.ky, r * 1.15, r);
		}
		g.globalAlpha = 1;
	},
	shadow(g, F, o) {
		const { U, D } = F;
		const arc = t => sin(PI * clamp(0.1 + t * 0.82));
		const fill = (c, a) => {
			g.fillStyle = rgba(c, a);
		};
		for (const s of [1, -1]) {
			g.save();
			g.scale(s, 1);
			if (o.s === 'soft' || o.s === 'smoky') {
				for (let i = 0; i < 9; i++) {
					fill(i > 5 ? o.c2 : o.c, o.a * (o.s === 'smoky' ? 0.3 : 0.24));
					band(
						g,
						U,
						t => (19 - i * 1.5) * (0.42 + 0.58 * arc(t)) + (o.s === 'smoky' ? 2 : 0),
						1,
						(9 - i) * (o.s === 'smoky' ? 1.2 : 0.7),
					);
				}
				if (o.s === 'smoky')
					for (let i = 0; i < 7; i++) {
						fill(o.c, o.a * 0.26);
						band(g, D, t => (11 - i * 1.2) * (0.35 + 0.65 * smooth(0.0, 0.8, t)), -1, (7 - i) * 1.1);
					}
			}
			if (o.s === 'cut') {
				fill(o.c2, o.a);
				band(g, U, t => 11.5 * (0.3 + 0.7 * arc(t)), 1, 5);
				for (let i = 0; i < 5; i++) {
					g.fillStyle = rgba(o.c, o.a * 0.34);
					swell(
						g,
						[0.02, 0.25, 0.5, 0.75, 1].map(t => {
							const q = U(t);
							const k = 12.6 * (0.3 + 0.7 * arc(t)) + i * 0.7;
							return [
								q[0] + (t - 0.5) * 6 + (t === 1 ? 8 : 0),
								q[1] + k + (t === 1 ? 5 : 0),
								(6.6 - i) * (0.25 + 0.75 * arc(t)),
							];
						}),
					);
				}
			}
			if (o.s === 'wing')
				for (let i = 0; i < 6; i++) {
					fill(i > 3 ? o.c2 : o.c, o.a * 0.36);
					const q = U(1);
					const e = 1 - i * 0.12;
					g.beginPath();
					for (let k = 2; k <= 24; k++) {
						const p = U(k / 24);
						g.lineTo(p[0], p[1] - 0.6);
					}
					g.lineTo(q[0] + 4 * e, q[1] + 1);
					g.quadraticCurveTo(q[0] + 9 * e, q[1] + 6 * e, q[0] + 19 * e, q[1] + 19 * e);
					g.quadraticCurveTo(q[0] + 2, q[1] + 18 * e + 4, U(0.5)[0] + 4, U(0.5)[1] + 13 * e);
					g.quadraticCurveTo(U(0.2)[0], U(0.2)[1] + 9 * e, U(0.05)[0], U(0.05)[1]);
					g.closePath();
					g.fill();
				}
			if (o.s === 'under')
				for (let i = 0; i < 8; i++) {
					fill(i > 5 ? o.c2 : o.c, o.a * 0.2);
					band(g, D, t => (10 - i * 1.1) * (0.4 + 0.6 * arc(t)), -1, 0);
				}
			if (o.s === 'block') {
				const q = U(1);
				const p = U(0.04);
				const m = U(0.45);
				fill(o.c, o.a);
				g.beginPath();
				g.moveTo(p[0] - 1, p[1] + 1);
				for (let k = 2; k <= 24; k++) {
					const w = U(k / 24);
					g.lineTo(w[0], w[1] - 0.6);
				}
				g.lineTo(q[0] + 13, q[1] + 6);
				g.lineTo(q[0] + 9, q[1] + 17);
				g.lineTo(m[0] - 2, m[1] + 13);
				g.closePath();
				g.fill();
				fill(o.c2, o.a);
				g.beginPath();
				g.moveTo(q[0] + 13, q[1] + 6);
				g.lineTo(q[0] + 9, q[1] + 17);
				g.lineTo(q[0] + 2, q[1] + 16.2);
				g.lineTo(q[0] + 6, q[1] + 3);
				g.closePath();
				g.fill();
			}
			g.restore();
		}
	},
	liner(g, F, o) {
		const { U, D } = F;
		for (const s of [1, -1]) {
			g.save();
			g.scale(s, 1);
			g.fillStyle = o.c;
			g.globalAlpha = o.a;
			const q = U(1);
			const run = (f, a, b, d, w) =>
				[0, 0.25, 0.5, 0.75, 1].map(k => {
					const t = lerp(a, b, k);
					const p = f(t);
					return [p[0] + (t - 0.5) * d * 0.5, p[1] + d, w(k)];
				});
			if (o.s === 'thick')
				swell(g, [
					...run(U, 0.02, 1, 5, k => 3 + 7.5 * sin(PI * min(0.72, 0.08 + k * 0.7))),
					[q[0] + 8, q[1] + 6, 0.2],
				]);
			if (o.s === 'wing' || o.s === 'twin') {
				swell(g, [
					...run(U, 0.15, 0.95, 1.6, k => 0.6 + 3.2 * k),
					[q[0] + 6.5, q[1] + 5.5, 4.2],
					[q[0] + 16, q[1] + 14, 0.1],
				]);
			}
			if (o.s === 'twin')
				swell(g, [
					[D(0.72)[0], D(0.72)[1] - 1.2, 0.4],
					[q[0] - 1, q[1] - 5, 2.6],
					[q[0] + 7, q[1] - 2.6, 2.6],
					[q[0] + 17, q[1] + 3.5, 0.1],
				]);
			if (o.s === 'float')
				swell(g, [
					...run(U, 0.08, 0.95, 11.5, k => 0.6 + 2.2 * sin(PI * (0.15 + k * 0.6))),
					[q[0] + 11, q[1] + 13, 0.1],
				]);
			if (o.s === 'under') {
				swell(g, [...run(D, 0.25, 0.95, -1.6, k => 0.6 + 2.8 * k), [q[0] + 4, q[1] - 3, 0.3]]);
				for (const t of [0.35, 0.52, 0.69]) {
					const p = D(t);
					swell(g, [
						[p[0], p[1] - 2, 2.2],
						[p[0] + 1.8, p[1] - 8.5, 0.1],
					]);
				}
			}
			if (o.s === 'dots') {
				[0.12, 0.3, 0.5, 0.7, 0.88].forEach((t, i) => {
					const p = D(t);
					disc(g, p[0] + (t - 0.5) * 4, p[1] - 5.4, 1.5 + (i === 2 ? 0.7 : 0));
				});
				disc(g, q[0] + 8, q[1] + 1, 1.7);
			}
			g.restore();
		}
		g.globalAlpha = 1;
	},
	lips(g, F, o, hero) {
		const sz = LIPS[hero.cfg.face?.feat?.mouth]?.lip;
		const k = F.masc ? 1.2 : 1;
		const u1 = max(3, sz?.[0] || 0) * k;
		const d1 = max(3.9, sz?.[1] || 0) * k;
		const notch = (sz?.[3] ?? 0.7) * k;
		const L = F.lip;
		const rd = u => max(0, 1 - u * u) ** 0.62;
		const trace = (up, f) => {
			for (let i = up ? 0 : 12; up ? i <= 12 : i >= 0; i += up ? 1 : -1)
				g.lineTo(L[i][0], L[i][1] + f(i / 6 - 1));
		};
		const upper = () => {
			g.beginPath();
			trace(
				1,
				u =>
					u1 * rd(u) - notch * exp(-((u / 0.16) ** 2)) + notch * 0.35 * exp(-(((abs(u) - 0.3) / 0.2) ** 2)),
			);
			trace(0, () => -0.15);
			g.closePath();
			g.fill();
		};
		const lower = () => {
			g.beginPath();
			trace(1, () => 0.15);
			trace(0, u => -d1 * rd(u));
			g.closePath();
			g.fill();
		};
		g.globalAlpha = o.a;
		g.fillStyle = mixc(o.c, '#20060c', 0.12);
		upper();
		g.fillStyle = o.s === 'two' ? o.c2 : o.c;
		lower();
		const [mx, my] = L[6];
		if (o.s === 'dark') {
			g.save();
			g.beginPath();
			trace(1, u => u1 * rd(u));
			trace(0, u => -d1 * rd(u));
			g.closePath();
			g.clip();
			soft(g, mx, my, (L[12][0] - L[0][0]) * 0.42, d1 * 1.3, o.c2, 1);
			soft(g, mx, my, (L[12][0] - L[0][0]) * 0.3, d1, o.c2, 0.9);
			g.restore();
		}
		if (o.s === 'gloss') {
			g.fillStyle = '#ffffff';
			g.globalAlpha = o.a * 0.78;
			disc(g, mx - d1 * 0.75, my - d1 * 0.46, d1 * 0.62, d1 * 0.15, 0.05);
			disc(g, mx + d1 * 0.8, my - d1 * 0.48, d1 * 0.22, d1 * 0.12);
			g.globalAlpha = o.a * 0.5;
			disc(g, mx - d1 * 0.6, my + u1 * 0.45, d1 * 0.3, d1 * 0.09, 0.25);
			disc(g, mx + d1 * 0.6, my + u1 * 0.45, d1 * 0.3, d1 * 0.09, -0.25);
		} else if (o.s === 'matte')
			soft(g, mx, my - d1 * 0.5, d1 * 1.5, d1 * 0.45, mixc(o.c, '#ffffff', 0.4), 0.35);
		g.globalAlpha = o.a;
		g.fillStyle = mixc(o.c, '#18040a', 0.62);
		swell(
			g,
			[0, 3, 6, 9, 12].map(i => [L[i][0], L[i][1], i % 12 ? 0.85 : 0.5]),
		);
		g.globalAlpha = 1;
	},
	glow(g, F, o) {
		const y = v => v * F.ky;
		const k = o.s === 'wet' ? 1.6 : 1.35;
		const W = o.s === 'wet' ? 0.62 : 1;
		const m = F.lip[6];
		for (const s of [1, -1]) {
			soft(g, s * 57, y(-13), 16, 4.6 * W, o.c, o.a * k * 0.9, s * 0.55);
			soft(g, s * 55, y(19), 11, 3 * W, o.c, o.a * k * 0.55, -s * 0.15);
			soft(g, s * 21, y(-3), 4, 4, o.c, o.a * 0.5);
		}
		soft(g, 0, y(-15), 2.4 * W + 0.6, 13, o.c, o.a * k * 0.6);
		soft(g, 0, y(-32), 3.4, 3.2, o.c, o.a * k);
		soft(g, m[0], m[1] + 6, 4, 2, o.c, o.a * 0.7);
		if (o.s === 'wet') {
			g.fillStyle = o.c;
			g.globalAlpha = o.a * 0.85;
			for (const s of [1, -1]) disc(g, s * 57, y(-13), 9, 1.7, s * 0.55);
			disc(g, 0.8, y(-31), 1.9, 2.6);
			g.globalAlpha = 1;
		}
		if (o.s === 'glitter') {
			const R = rnd(91);
			g.fillStyle = o.c;
			for (let i = 0; i < 40; i++) {
				const s = i % 2 ? 1 : -1;
				const x = 34 + R() * 34;
				const yy = -10 - R() * 17 + (x - 50) * 0.3;
				g.globalAlpha = o.a * (0.5 + R() * 0.5);
				star(g, s * x, y(yy), 1.1 + R() * 2.5, 0.28, 4);
			}
			g.globalAlpha = 1;
		}
	},
	mole(g, F, o) {
		const x = o.x * 72;
		const y = (-30 + o.y * 56) * F.ky;
		g.fillStyle = o.c;
		g.globalAlpha = o.a;
		if (o.s === 'heart') {
			g.save();
			g.translate(x, y);
			g.scale(1, -1);
			heart(g, 0, 0, 3.2);
			g.restore();
		} else if (o.s === 'star') {
			g.save();
			g.translate(x, y);
			g.scale(1, -1);
			star(g, 0, 0, 4.2);
			g.restore();
		} else disc(g, x, y, 1.9, 1.75);
		g.globalAlpha = 1;
	},
	gems(g, F, o) {
		const { U, D } = F;
		g.globalAlpha = o.a;
		if (o.s === 'third') {
			gem(g, 0, 32 * F.ky, 3.2, o.c);
			gem(g, 0, 25 * F.ky, 1.7, o.c);
			gem(g, 0, 39.5 * F.ky, 1.7, o.c);
		} else if (o.s === 'stud') gem(g, 7.6, -35 * F.ky, 1.6, o.c);
		else
			for (const s of [1, -1]) {
				const P =
					o.s === 'tears'
						? [
								[D(0.28), -1, -7, 1.5],
								[D(0.5), 0, -9, 2.2],
								[D(0.72), 1, -7.4, 1.5],
							]
						: o.s === 'corner'
							? [
									[U(1), 11, -3, 1.9],
									[U(1), 15, 3, 1.6],
									[U(1), 16.5, 9, 1.2],
								]
							: o.s === 'brow'
								? [
										[U(0.1), -1, 26, 1.3],
										[U(0.35), 0, 24.5, 1.7],
										[U(0.6), 1, 22.5, 1.7],
										[U(0.85), 4, 21, 1.3],
									]
								: [
										[D(0.6), 5, -17, 2.2],
										[D(0.6), 9.5, -21, 1.5],
										[D(0.6), 1, -21.5, 1.5],
									];
				for (const [q, dx, dy, r] of P) gem(g, s * (q[0] + dx), q[1] + dy, r, o.c);
			}
		g.globalAlpha = 1;
	},
};
const ORDER = ['blush', 'freckles', 'shadow', 'liner', 'lips', 'glow', 'mole', 'gems'];
const SIZE = 0.056; // half the width of a mark at w 1, in metres
const stamp = (g, q, half) => {
	const T = MARKSHAPES[q.s];
	g.save();
	g.rotate((-(q.r || 0) * PI) / 180);
	g.scale(half, -half);
	g.globalAlpha = q.a;
	T.draw(g, q.c, q.c2);
	g.restore();
};

const PLAINFACE = (() => {
	const U = along([
		[23, -1],
		[30, 8],
		[42, 12],
		[54, 9],
		[62, 1],
	]);
	const D = along([
		[24, -4],
		[32, -11],
		[43, -13],
		[54, -10],
		[61, -2],
	]);
	return {
		U,
		D,
		lip: Array.from({ length: 13 }, (_, i) => [(i - 6) * 2, -62 + abs(i - 6) * 0.15]),
		ky: 1,
		chin: -92,
	};
})();
const LOOKAT = {
	shadow: [45, 6, 36],
	liner: [45, 2, 34],
	lips: [0, 0, 27],
	blush: [0, -20, 84],
	glow: [0, -10, 84],
	freckles: [0, -26, 62],
	mole: [0, -30, 66],
	gems: [0, -6, 78],
};
export function makeupPic(hero, o, g, W, skin = '#f2cdb4') {
	g.fillStyle = '#3a3f52';
	g.fillRect(0, 0, W, W);
	g.save();
	if (o.k === 'nails') {
		nailPic(o, g, W, skin);
		g.restore();
		return;
	}
	let F = null;
	try {
		F = hero && !hero.form && faceMap(hero, hero.av.E);
	} catch {}
	F ||= PLAINFACE;
	const [x, y, h] = LOOKAT[o.k];
	const m = F.lip[6];
	const cy = o.k === 'lips' ? m[1] : y * F.ky;
	const low = F.chin || -92;
	const dark = mixc(skin, '#2a1420', 0.62);
	g.scale(W / 2 / h, -W / 2 / h);
	g.translate(h - x, -h - cy);
	g.fillStyle = skin;
	g.beginPath();
	g.moveTo(-76, 90);
	g.bezierCurveTo(-82, 0, -74, low * 0.72, -16, low - 1);
	g.quadraticCurveTo(0, low - 4, 16, low - 1);
	g.bezierCurveTo(74, low * 0.72, 82, 0, 76, 90);
	g.fill();
	g.lineCap = g.lineJoin = 'round';
	g.fillStyle = mixc(skin, '#a0402a', 0.28);
	disc(g, 0, -33 * F.ky, 2.4, 1.6);
	g.strokeStyle = dark;
	g.lineWidth = 1.5;
	g.beginPath();
	for (const q of F.lip) g.lineTo(q[0], q[1]);
	g.stroke();
	for (const s of [1, -1]) {
		g.save();
		g.scale(s, 1);
		const lid = () => {
			g.beginPath();
			for (let i = 0; i <= 16; i++) g.lineTo(...F.U(i / 16));
			for (let i = 16; i >= 0; i--) g.lineTo(...F.D(i / 16));
			g.closePath();
		};
		lid();
		g.fillStyle = '#ffffff';
		g.fill();
		g.save();
		lid();
		g.clip();
		const a = F.U(0.5);
		const b = F.D(0.5);
		const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		const r = max(8, min(12, (a[1] - b[1]) * 0.48));
		g.fillStyle = '#5b6a90';
		disc(g, c[0], c[1], r * 0.9, r);
		g.fillStyle = '#20263a';
		disc(g, c[0], c[1], r * 0.42, r * 0.46);
		g.fillStyle = '#ffffff';
		disc(g, c[0] - 3, c[1] + 4, 2.4);
		g.restore();
		g.strokeStyle = '#2a1a22';
		g.lineWidth = 3;
		g.beginPath();
		for (let i = 0; i <= 16; i++) g.lineTo(...F.U(i / 16));
		g.stroke();
		const w = F.U(0);
		const v = F.U(1);
		const t = F.U(0.5);
		g.lineWidth = 2.4;
		g.strokeStyle = dark;
		g.beginPath();
		g.moveTo(w[0], t[1] + 13);
		g.quadraticCurveTo(t[0] + 2, t[1] + 20, v[0] + 1, t[1] + 12);
		g.stroke();
		g.restore();
	}
	if (DRAWN[o.k]) DRAWN[o.k](g, F, o, hero || { cfg: {} });
	g.restore();
}
function nailPic(o, g, W, skin) {
	g.scale(W / 2, W / 2);
	g.translate(1, 1);
	const shade = mixc(skin, '#a0402a', 0.22);
	g.fillStyle = shade;
	g.beginPath();
	g.roundRect(-0.5, -0.42, 1, 2, 0.5);
	g.fill();
	g.fillStyle = skin;
	g.beginPath();
	g.roundRect(-0.46, -0.42, 0.88, 2, 0.44);
	g.fill();
	const L = { short: -0.4, round: -0.56, long: -0.82, point: -0.9, square: -0.74 }[o.s];
	const w = 0.33;
	const shape = () => {
		g.beginPath();
		g.moveTo(-w, 0.3);
		g.quadraticCurveTo(0, 0.52, w, 0.3);
		if (o.s === 'point') {
			g.lineTo(w, -0.2);
			g.quadraticCurveTo(w * 0.7, -0.6, 0, L);
			g.quadraticCurveTo(-w * 0.7, -0.6, -w, -0.2);
		} else if (o.s === 'square') {
			g.lineTo(w * 0.92, L);
			g.lineTo(-w * 0.92, L);
		} else {
			g.lineTo(w, L + 0.24);
			g.quadraticCurveTo(w * 0.9, L, 0, L);
			g.quadraticCurveTo(-w * 0.9, L, -w, L + 0.24);
		}
		g.closePath();
	};
	shape();
	g.fillStyle = o.c;
	g.fill();
	g.save();
	shape();
	g.clip();
	g.fillStyle = o.c2;
	g.fillRect(-1, -1, 2, 1 + L + 0.26);
	g.restore();
	g.fillStyle = 'rgba(255,255,255,.5)';
	g.beginPath();
	g.roundRect(-0.2, L + 0.34, 0.08, 0.34, 0.04);
	g.fill();
}
// What an animal head can wear: things that sit beside the eyes, not on human lids or lips
export const BEASTLY = o =>
	/^(blush|freckles|mole)$/.test(o.k) || (o.k === 'gems' && /third|cheek|tears/.test(o.s));
// Goes under the ready-made markings
export function makeupPaint(hero, dy) {
	const L = (dy.makeup || []).filter(o => DRAWN[o.k]);
	const S = (dy.bodymarks || []).filter(q => q.z === 'face' && MARKSHAPES[q.s]);
	const beast = !!hero.form;
	if (beast) L.splice(0, L.length, ...L.filter(o => BEASTLY(o)));
	if (!L.length && !S.length) return null;
	const skip = { shadow: dy.hide?.eyes, liner: dy.hide?.eyes, lips: dy.hide?.mouth };
	return (g, E) => {
		const F = beast ? PLAINFACE : faceMap(hero, E);
		if (!F) return;
		g.save();
		beast ? g.scale(1 / 37.5, -1 / 92.1) : g.scale(mm / E.eye[0], -mm / (E.eye[1] - E.chin));
		const marks = () => {
			for (const q of S)
				for (const m of q.m && q.x ? [1, -1] : [1]) {
					g.save();
					g.scale(m, 1);
					g.translate(q.x * 72, (-14 + q.y * 62) * F.ky);
					stamp(g, q, ((q.w * SIZE) / mm) * (F.masc ? 1.1 : 1));
					g.restore();
				}
		};
		let put = 0;
		for (const k of ORDER) {
			if (k === 'shadow' && !put++) marks();
			for (const o of L)
				if (o.k === k && !skip[k]) {
					g.save();
					DRAWN[k](g, F, o, hero);
					g.restore();
				}
		}
		g.restore();
	};
}

const sub = (p, q) => p.map((v, i) => v - q[i]);
const nrm = v => {
	const l = hypot(...v) || 1;
	return v.map(q => q / l);
};
const crs = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const mix3 = (p, q, t) => p.map((v, i) => lerp(v, q[i], t));
const comb = (p, s, q, t) => p.map((v, i) => v * s + q[i] * t);

export function seat(J, masc, z, x = 0, y = 0) {
	const j = k => J[H(k)];
	const right = /R$/.test(z);
	const k = z.replace(/[LR]$/, '');
	const limb = (lo, hi, t, R, out, fwd) => {
		const U = nrm(sub(hi, lo));
		const f = x * PI;
		const flat = v => nrm(comb(v, 1, U, -(v[0] * U[0] + v[1] * U[1] + v[2] * U[2])));
		return { o: mix3(lo, hi, t), U, Z: comb(flat(out), cos(f), flat(fwd), sin(f)), R };
	};
	let q;
	if (k === 'upperarm')
		q = limb(j('L_LowerArm'), j('L_UpperArm'), 0.48 + y * 0.4, masc ? 0.04 : 0.029, [0, 1, 0], [0, 0, 1]);
	else if (k === 'forearm')
		q = limb(j('L_Hand'), j('L_LowerArm'), 0.5 + y * 0.42, masc ? 0.037 : 0.027, [0, 1, 0], [0, 0, 1]);
	else if (k === 'thigh')
		q = limb(j('L_LowerLeg'), j('L_UpperLeg'), 0.2 + y * 0.16, masc ? 0.066 : 0.058, [0, 0, 1], [1, 0, 0]);
	else if (k === 'shin')
		q = limb(j('L_Foot'), j('L_LowerLeg'), 0.55 + y * 0.38, masc ? 0.052 : 0.042, [0, 0, 1], [1, 0, 0]);
	else if (k === 'neck' || k === 'nape') {
		const n = j('C_Neck');
		const h = j('C_Head');
		const o = [0, lerp(n[1] + 0.004, h[1] - 0.004, 0.5 + y * 0.5), lerp(n[2], h[2], 0.5) + 0.005];
		q = {
			o,
			U: [0, 1, 0],
			Z: [sin(x * PI) * (k === 'nape' ? -1 : 1), 0, cos(x * PI) * (k === 'nape' ? -1 : 1)],
			R: masc ? 0.058 : 0.046,
		};
	} else if (k === 'hand') {
		const h = j('L_Hand');
		const m = mix3(j('L_Index1'), j('L_Little1') || j('L_Index1'), 0.5);
		const R = 0.1;
		const c = mix3(h, m, 0.55 - y * 0.5);
		q = { o: [c[0], c[1] + (masc ? 0.015 : 0.012) - R, c[2] - x * 0.034], U: [-1, 0, 0], Z: [0, 1, 0], R };
	} else {
		const s = j('L_UpperArm');
		const Z0 = nrm([0.52, 0.84, 0.1]);
		const U = nrm(crs(crs(Z0, [-1, 0, 0]), Z0).map(v => -v));
		const V = crs(U, Z0);
		const f = x * 1.1;
		const Z = comb(Z0, cos(f), V, sin(f));
		const R = 0.055;
		const up = nrm(U[1] < 0 && U[0] > 0 ? U.map(v => -v) : U);
		q = { o: comb(comb(s, 1, Z, (masc ? 0.046 : 0.034) - R), 1, up, y * 0.045), U: up, Z, R };
	}
	if (right) for (const v of [q.o, q.U, q.Z]) v[0] = -v[0];
	q.X = crs(q.U, q.Z);
	return q;
}
// The other way round: which place is under this point of the resting body? Null where no mark can go
const LIMBS = ['neck', 'nape', 'shoulder', 'upperarm', 'forearm', 'hand', 'thigh', 'shin'];
export function spotAt(hero, p) {
	const J = hero.av.B.J;
	const masc = J[H('C_Head')][1] > 1.45 ? 1 : 0;
	const side = p[0] < 0 ? 'R' : 'L';
	let best = null;
	let err = 0.024;
	const test = (z, x, y) => {
		const q = seat(J, masc, z, x, y);
		const d = sub(p, q.o);
		const a = d[0] * q.U[0] + d[1] * q.U[1] + d[2] * q.U[2];
		const r = comb(d, 1, q.U, -a);
		const l = hypot(...r) || 1e-6;
		const c = (r[0] * q.Z[0] + r[1] * q.Z[1] + r[2] * q.Z[2]) / l;
		if (l > q.R * 1.9 + 0.02 || l < q.R * 0.22) return;
		const e = abs(a) + l * Math.acos(clamp(c, -1, 1));
		if (e < err) {
			err = e;
			best = { z, x, y };
		}
	};
	for (const k of LIMBS) {
		const z = /neck|nape/.test(k) ? k : k + side;
		for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) test(z, x / 10, y / 10);
	}
	if (!best) return null;
	for (const s of [0.05, 0.02, 0.01]) {
		const b = best;
		for (let i = -3; i <= 3; i++)
			for (let j = -3; j <= 3; j++) test(b.z, clamp(b.x + i * s, -1, 1), clamp(b.y + j * s, -1, 1));
	}
	return { z: best.z, x: round(best.x * 100) / 100, y: round(best.y * 100) / 100 };
}
// The same for the face, as the x and y of a mark or of a beauty mark
export function faceSpot(hero, p, mole) {
	const E = hero.av.E;
	const x = p[0] / (hero.form ? E.eye[0] / 37.5 : mm) / 72;
	const y = ((p[1] - E.eye[1]) / (E.eye[1] - E.chin)) * 92.1;
	const k = v => round(clamp(v, -1, 1) * 100) / 100;
	return mole ? { x: k(x), y: k((y + 30) / 56) } : { z: 'face', x: k(x), y: k((y + 14) / 62) };
}

export const drawMark = (g, s, c, c2) => {
	const T = MARKSHAPES[s];
	if (T) T.draw(g, c || T.c[0], c2 || T.c[1]);
};
const NONE = { tex: null, data: new Float32Array(160), n: 0 };
export function bodyMarks(hero, dy) {
	const L = (dy.bodymarks || []).filter(q => q.z !== 'face' && MARKSHAPES[q.s] && PLACES[q.z]).slice(0, 10);
	if (!L.length) return NONE;
	const J = hero.av.B.J;
	const masc = J[H('C_Head')][1] > 1.45 ? 1 : 0;
	const N = L.length > 4 ? (L.length > 9 ? 4 : 3) : 2;
	const S = 1024;
	const cell = S / N;
	const data = new Float32Array(160);
	const wraps = q => MARKSHAPES[q.s].wrap && !/hand|shoulder/.test(q.z);
	L.forEach((q, i) => {
		const cx = i % N;
		const cy = floor(i / N);
		const at = seat(J, masc, q.z, q.x, q.y);
		const half = q.w * SIZE * (masc ? 1.12 : 1);
		const wrap = wraps(q);
		const t = ((q.r || 0) * PI) / 180;
		const h = half / 0.94;
		data.set(
			[
				...at.o,
				wrap ? -at.R : at.R,
				...at.X,
				wrap ? 1 / h : cos(t) / h,
				...at.Z,
				wrap ? max(1, round((PI * at.R) / half)) : sin(t) / h,
				cx / N,
				1 - (cy + 1) / N,
				(q.m && !/neck|nape/.test(q.z) ? -1 : 1) / N,
				q.a,
			],
			i * 16,
		);
	}); // where they sit is needed at once, the picture only when it is shown
	const draw = () => {
		const c = take(S);
		const g = c.getContext('2d');
		L.forEach((q, i) => {
			const T = MARKSHAPES[q.s];
			const cx = i % N;
			const cy = floor(i / N);
			const wrap = wraps(q);
			g.save();
			g.beginPath();
			g.rect(cx * cell, cy * cell, cell, cell);
			g.clip();
			g.translate((cx + 0.5) * cell, (cy + 0.5) * cell);
			g.scale((cell / 2) * (wrap ? 1 : 0.94), (cell / 2) * 0.94);
			g.globalAlpha = 1;
			T.draw(g, q.c, q.c2);
			g.restore();
		});
		return c;
	};
	const tex = lend(draw, t => {
		t.colorSpace = THREE.NoColorSpace;
		t.premultiplyAlpha = true;
		t.anisotropy = 4;
	});
	return { tex, data, n: L.length };
}
// Shader side. Only skin reads these, so clothes and hair never carry them
export const MARKFN = `uniform vec4 uMk[40]; uniform float uMkN; uniform sampler2D tMarks; uniform vec4 uSkinL; uniform vec3 uDip;
vec3 marksOn(vec3 c, vec3 r){ if (uMkN < .5) return c; float pw = max(length(dFdx(r)), length(dFdy(r))); for (int i = 0; i < 10; i++) { if (float(i) >= uMkN) break; vec4 a = uMk[i * 4], b = uMk[i * 4 + 1], e = uMk[i * 4 + 2], d = uMk[i * 4 + 3]; vec3 p = r; if (d.z < 0. && p.x * a.x < 0.) p.x = -p.x; vec3 q = p - a.xyz; float rx = dot(q, b.xyz), rz = dot(q, e.xyz), ly = dot(q, cross(e.xyz, b.xyz)), R0 = abs(a.w), rr = length(vec2(rx, rz)), an = atan(rx, rz); vec2 m = a.w < 0. ? vec2(fract((an / 6.2832 + .5) * e.w) * 2. - 1., ly * b.w) : vec2(an * R0 * b.w - ly * e.w, an * R0 * e.w + ly * b.w); float sc = a.w < 0. ? b.w : length(vec2(b.w, e.w)); if (max(abs(m.x), abs(m.y)) < 1. && rr > R0 * (R0 > .085 ? .86 : .22) && rr < R0 * 1.9 + .02) { vec4 k = textureLod(tMarks, d.xy + (m * .5 + .5) * abs(d.z), clamp(log2(max(pw * sc * abs(d.z) * 512., 1e-3)), 0., 4.)) * d.w; c = toL(toS(c) * (1. - k.a) + k.rgb); } } return c; }
vec3 flushOn(vec3 c, float k){ k = clamp(k, 0., 1.) * uSkinL.y; float dq = 1. - smoothstep(.05, .28, dot(uC[1], vec3(.3, .55, .15))); return c * mix(vec3(1.), mix(mix(vec3(1., .70, .68), vec3(1.42, .92, .92), dq), vec3(.84, .82, .98), uSkinO.y), k); }`;
// The joints: elbows, knees, knuckles, fingertips, shoulders, toes
export const SKINFIN = J => {
	const f = v => v.toFixed(4);
	const j = k => J[H(k)];
	const e = j('L_LowerArm');
	const k = j('L_LowerLeg');
	const h = j('L_Hand');
	const i1 = j('L_Index1');
	const i3 = j('L_Index3');
	const s = j('L_UpperArm');
	const t = j('L_ToeBase');
	const a = j('L_Foot');
	return ` { float ax = abs(R.x), fl = max(exp(-dot(vec2(ax - ${f(e[0])}, R.y - ${f(e[1] + 0.012)}), vec2(ax - ${f(e[0])}, R.y - ${f(e[1] + 0.012)})) / .0011) * step(R.z, ${f(e[2] + 0.02)}), exp(-dot(vec2(ax - ${f(k[0])}, R.y - ${f(k[1])}), vec2(ax - ${f(k[0])}, R.y - ${f(k[1])})) / .0017) * smoothstep(-.02, .03, R.z - ${f(k[2])})), arm = step(${f(s[0])}, ax) * step(${f(s[1] - 0.2)}, R.y); fl = max(fl, arm * max(smoothstep(${f(i3[0] - 0.012)}, ${f(i3[0] + 0.02)}, ax), exp(-pow((ax - ${f(i1[0])}) / .010, 2.)) * smoothstep(-.002, .008, R.y - ${f(i1[1])}))); fl = max(fl, exp(-dot(vec2(ax - ${f(s[0])}, R.y - ${f(s[1] + 0.035)}), vec2(ax - ${f(s[0])}, R.y - ${f(s[1] + 0.035)})) / .0014) * .8); fl = max(fl, smoothstep(${f(t[2] + 0.01)}, ${f(t[2] + 0.05)}, R.z) * step(R.y, .10)); c = flushOn(c, fl); float dp = max(arm * smoothstep(${f(e[0] - 0.02)}, ${f(h[0] - 0.01)}, ax), (1. - arm) * smoothstep(${f(k[1] + 0.03)}, ${f(a[1] + 0.06)}, R.y)); c = mix(c, uDip * toL(rt), dp * uSkinL.z); c = marksOn(c, R); gl = uSkinL.x * .32; }`;
};
export const FACEFIN = ` { float fl = max(exp(-pow(length(vec2(R.x / .012, (R.y - mix(uEye.y, mouthY, .60)) / .011)), 2.)) * step(uEye.z, R.z), smoothstep(.088, .100, abs(R.x)) * .9); fl = max(fl, exp(-pow(length(vec2(R.x / .014, (R.y - mix(uEye.y, mouthY, 1.42)) / .010)), 2.)) * .5); c = flushOn(c, fl); gl = uSkinL.x * .20; }`;
export const finish = (hero, dy, face) => {
	const q = dy.skinlook || {};
	return {
		mk: face ? NONE : (hero.markB ||= bodyMarks(hero, dy)),
		skinL: [q.sheen || 0, q.flush || 0, q.dip || 0, 0],
		dip: q.dipc || '#5a3fd8',
	};
};
// New marks or finish without a rebuild
export function refinish(hero, dy) {
	const old = hero.markB?.tex;
	hero.markB = null;
	const col = new THREE.Color();
	for (const m of hero.meshes) {
		const u = m.material.userData.u;
		if (!u?.uMk || !/_SKIN/.test(m.name)) continue;
		const o = finish(hero, dy, m.material.userData.face || /_Face_/.test(m.name));
		u.uMk.value = o.mk.data;
		u.uMkN.value = o.mk.n;
		if (o.mk.tex) u.tMarks.value = o.mk.tex;
		u.uSkinL.value.set(...o.skinL);
		u.uDip.value.copy(col.set(o.dip));
	}
	if (hero.markB?.tex) hero.own.push(hero.markB.tex);
	if (old) {
		old.dispose();
		hero.own = hero.own.filter(t => t !== old);
	}
}

// nails: thin plates laid on the fingertips
const NAIL = {
	short: { ext: -0.0008, w: P => 0.92 },
	round: { ext: 0.0016, w: v => (v > 0.72 ? Math.sqrt(max(0, 1 - ((v - 0.72) / 0.28) ** 2)) : 0.95) },
	long: {
		ext: 0.0075,
		w: v =>
			v > 0.8 ? Math.sqrt(max(0, 1 - ((v - 0.8) / 0.2) ** 2)) * 0.86 + 0.02 : lerp(0.95, 0.86, v / 0.8),
	},
	point: { ext: 0.0095, w: v => (v > 0.42 ? max(0.1, (1 - (v - 0.42) / 0.58) ** 0.8) * 0.95 : 0.95) },
	square: { ext: 0.006, w: v => lerp(0.95, 0.8, v) },
};
const nailed = new WeakMap();
function nailPiece(B, s) {
	let C = nailed.get(B);
	if (!C) nailed.set(B, (C = {}));
	if (C[s]) return C[s];
	const p = B.prims.find(p => /Body_00_SKIN/.test(p.name));
	const P = p.pos;
	const I = p.idx;
	const J = B.J;
	const hx = J[H('L_Hand')][0];
	const T = [];
	for (let i = 0; i < I.length; i += 3)
		if (P[I[i] * 3] > hx && P[I[i + 1] * 3] > hx && P[I[i + 2] * 3] > hx)
			T.push([0, 1, 2].map(k => [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]));
	const top = (x, z, y0) => {
		let y = -9;
		for (const [a, b, c] of T) {
			const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
			if (abs(d) < 1e-12) continue;
			const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
			const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
			const w = 1 - u - v;
			if (u < -0.02 || v < -0.02 || w < -0.02) continue;
			const h = a[1] * u + b[1] * v + c[1] * w;
			if (h > y && abs(h - y0) < 0.014) y = h;
		}
		return y;
	};
	const S = NAIL[s];
	const pos = [];
	const nor = [];
	const uv = [];
	const idx = [];
	const si = [];
	const sw = [];
	const ids = [];
	const nu = 6;
	const nv = 9;
	for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
		const id = H('L_' + f + '3');
		const jt = J[id];
		const bi = p.bones.indexOf(id);
		const V = [];
		for (let i = 0; i < p.n; i++) {
			let w = 0;
			for (let c = 0; c < 4; c++) if (p.si[i * 4 + c] === bi) w += p.sw[i * 4 + c];
			if (w > 0.5) V.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
		}
		const mid = [0, 1, 2].map(c => V.reduce((t, q) => t + q[c], 0) / V.length);
		const d = nrm([mid[0] - jt[0], 0, mid[2] - jt[2]]);
		const side = [-d[2], 0, d[0]];
		const reach = max(...V.map(q => (q[0] - jt[0]) * d[0] + (q[2] - jt[2]) * d[2]));
		const ax = V.map(q => (q[0] - mid[0]) * side[0] + (q[2] - mid[2]) * side[2]);
		const hw = ((max(...ax) - min(...ax)) / 2) * (f === 'Thumb' ? 0.66 : 0.74);
		const off = (max(...ax) + min(...ax)) / 2;
		const L0 = f === 'Thumb' ? 0.0125 : 0.0108;
		const len = L0 + S.ext;
		const tip = [
			mid[0] - ((mid[0] - jt[0]) * d[0] + (mid[2] - jt[2]) * d[2]) * d[0] + d[0] * (reach - 0.0006),
			0,
			mid[2] - ((mid[0] - jt[0]) * d[0] + (mid[2] - jt[2]) * d[2]) * d[2] + d[2] * (reach - 0.0006),
		];
		const ridge = [];
		for (let v = 0; v <= nv; v++) {
			const back = L0 - (v / nv) * len;
			const x = tip[0] + side[0] * off - d[0] * max(back, 0.0026);
			const z = tip[2] + side[2] * off - d[2] * max(back, 0.0026);
			let y = top(x, z, mid[1] + 0.003);
			if (y < 0) y = ridge[v - 1] ?? mid[1] + 0.005;
			ridge.push(back < 0.0026 ? (ridge[v - 1] ?? y) - (v ? (len / nv) * 0.1 : 0) : y);
		}
		for (const m of [1, -1]) {
			const b0 = pos.length / 3;
			const bone = ids.push(H((m > 0 ? 'L_' : 'R_') + f + '3')) - 1;
			for (const layer of [0, 1])
				for (let v = 0; v <= nv; v++)
					for (let u = 0; u <= nu; u++) {
						const t = v / nv;
						const w = hw * S.w(t) * (t < 0.16 ? Math.sqrt(0.35 + 0.65 * (t / 0.16)) : 1);
						const a = (u / nu) * 2 - 1;
						const back = L0 - t * len;
						const x = tip[0] + side[0] * (off + a * w) - d[0] * back;
						const z = tip[2] + side[2] * (off + a * w) - d[2] * back;
						const y =
							ridge[v] +
							0.0009 -
							a * a * hw * 0.42 * (w / hw) ** 2 -
							layer * 0.0011 +
							(t < 0.06 ? -0.0007 : 0);
						pos.push(m * x, y, z);
						const nn = nrm([side[0] * a * 0.55, layer ? -1 : 1, side[2] * a * 0.55]);
						nor.push(m * nn[0], nn[1], nn[2]);
						uv.push(...[t > 0.76 ? 3 / 8 + 0.001 : 0.001, 0]);
						si.push(bone, 0, 0, 0);
						sw.push(1, 0, 0, 0);
					}
			const W = nu + 1;
			for (let v = 0; v < nv; v++)
				for (let u = 0; u < nu; u++) {
					const q = b0 + v * W + u;
					const t = [q, q + 1, q + W + 1, q, q + W + 1, q + W];
					for (let k = 0; k < 6; k += 3)
						idx.push(...(m > 0 ? [t[k], t[k + 1], t[k + 2]] : [t[k], t[k + 2], t[k + 1]]));
				}
		}
	}
	for (let i = 0; i < uv.length; i += 2) uv[i] = uv[i] > 0.1 ? 1 : 0;
	return (C[s] = {
		name: 'nails_CLOTH',
		key: 'nails',
		kind: 'cloth',
		n: pos.length / 3,
		pos: Float32Array.from(pos),
		nor: Float32Array.from(nor),
		uv: Float32Array.from(uv),
		idx,
		si: Uint16Array.from(si),
		sw: Float32Array.from(sw),
		ids,
		morphs: [],
		map: null,
		alpha: 'OPAQUE',
		gear: 1,
		layer: 9,
		bare: 1,
	});
}
export const nailOf = dy => (dy?.makeup || []).find(o => o.k === 'nails' && NAIL[o.s]);
export const nailLook = o => ({ dye: [o.c, o.c2, o.c2, o.c2, o.c, o.c], design: DESIGN.gear(), key: 'gear' });
export const nailGear = cfg => {
	const o = nailOf(cfg.look?.body);
	return (
		o && {
			key: 'nails',
			make: (J, B) => {
				const q = nailPiece(B, o.s);
				return [{ ...q, pos: q.pos.slice(), nor: q.nor.slice(), si: q.si.slice(), look: nailLook(o) }];
			},
		}
	);
};
