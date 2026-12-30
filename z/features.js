// Face features picked by picture
import * as THREE from 'three';
import { prof } from '../js/geo.js';
import { H, clamp, lerp, smooth, bump } from './avatar.js';
import { EYESHAPES, LASHES } from './eyes.js';
import { EYESET } from './eyeset.js';
import { BROWSET } from './browset.js';
import { MOUTHS, mouthMove, mouthGear } from './mouths.js';
import { strandsOn } from './hair.js';
import { take, give, lend } from './canvas.js';
import { formOf } from './heads.js';
const { abs, min, max, hypot, sqrt, exp, sign, PI, sin, cos } = Math;
const mm = 1e-3;

// the library

const S = (n, out, o = {}) => ({ n, out, ...o });
const shape = {
	round: S(
		'Round',
		[
			[-0.4, 3],
			[0, 5],
			[0.3, 7],
			[0.55, 9.5],
			[0.75, 12.5],
			[0.9, 12.5],
			[1, 7],
		],
		{ chin: -8, puff: 4, fwd: -1 },
	),
	oval: S(
		'Oval',
		[
			[-0.4, -5],
			[0, -6],
			[0.3, -4],
			[0.55, 1],
			[0.75, 7.5],
			[0.9, 12],
			[1, 10],
		],
		{ chin: 8, mouth: 2 },
	),
	heart: S(
		'Heart',
		[
			[-0.4, 7],
			[-0.1, 8],
			[0.15, 8],
			[0.35, 5],
			[0.55, -1],
			[0.75, -7],
			[0.9, -3.5],
			[1, 1],
		],
		{ chin: -2, fwd: 1, puff: 4 },
	),
	square: S(
		'Square',
		[
			[-0.4, 0.5],
			[0, 1],
			[0.3, 2.5],
			[0.55, 7],
			[0.75, 15],
			[0.9, 21],
			[1, 19],
		],
		{ chin: -3, corner: 9, fwd: 2 },
	),
	long: S(
		'Long',
		[
			[-0.4, -6],
			[0, -7.5],
			[0.3, -7.5],
			[0.55, -4],
			[0.75, 0],
			[0.9, 6],
			[1, 9],
		],
		{ chin: 18, mouth: 6, fwd: 1 },
	),
	diamond: S(
		'Diamond',
		[
			[-0.4, -11],
			[-0.12, -4],
			[0.12, 6],
			[0.28, 10],
			[0.45, 4.5],
			[0.7, -4],
			[0.9, -1],
			[1, 2],
		],
		{ chin: 6, puff: 0, fwd: 2, corner: 3 },
	),
	soft: S(
		'Soft',
		[
			[-0.4, -3],
			[0, -2],
			[0.25, 2],
			[0.5, 7.5],
			[0.7, 12],
			[0.85, 11.5],
			[1, 6],
		],
		{ chin: -3, puff: 4 },
	),
	sharp: S(
		'Sharp',
		[
			[-0.4, -2],
			[0, -3],
			[0.3, -5],
			[0.55, -8],
			[0.75, -5],
			[0.9, -1],
			[1, 3],
		],
		{ chin: 7, fwd: 4, puff: -4, corner: 3 },
	),
	widejaw: S(
		'Wide jaw',
		[
			[-0.4, -4],
			[0, -2],
			[0.3, 2],
			[0.55, 8],
			[0.72, 13],
			[0.84, 11],
			[0.93, 7],
			[1, 5],
		],
		{ chin: 2, corner: 7, fwd: 2 },
	),
	point: S(
		'Pointed chin',
		[
			[-0.4, 1],
			[0, 2],
			[0.3, 3.5],
			[0.5, 1],
			[0.65, -5],
			[0.8, -9],
			[0.92, -5],
			[1, 1],
		],
		{ chin: 11, fwd: 4 },
	),
	baby: S(
		'Baby face',
		[
			[-0.4, 3],
			[0, 5],
			[0.3, 7.5],
			[0.55, 9],
			[0.75, 8],
			[0.9, 5],
			[1, 2],
		],
		{ chin: -11, puff: 5, fwd: -2, mouth: -3 },
	),
	chisel: S(
		'Chiselled',
		[
			[-0.4, -2],
			[-0.1, 0],
			[0.16, 3],
			[0.4, 0.5],
			[0.58, 3],
			[0.72, 7.5],
			[0.82, 6.5],
			[0.92, 5],
			[1, 4.5],
		],
		{ chin: 8, corner: 7, fwd: 4, puff: -3, brow: 2.5 },
	),
	slim: S(
		'Slim',
		[
			[-0.4, -8],
			[0, -11],
			[0.3, -12],
			[0.55, -11],
			[0.75, -7],
			[0.9, -1],
			[1, 2],
		],
		{ chin: 3, puff: -3 },
	),
	jaw: S(
		'Strong jaw',
		[
			[-0.4, -4],
			[-0.1, -3.5],
			[0.2, -3.5],
			[0.45, -2],
			[0.6, 2.5],
			[0.72, 6.5],
			[0.82, 5.5],
			[0.92, 4],
			[1, 3.5],
		],
		{ chin: 8, mouth: 3, corner: 10, fwd: 3, puff: -3, brow: 1.5 },
	),
	elder: S(
		'Older',
		[
			[-0.4, -3],
			[-0.1, -1.5],
			[0.15, 2],
			[0.4, 0],
			[0.58, 4.5],
			[0.74, 10],
			[0.86, 11.5],
			[0.95, 8],
			[1, 5.5],
		],
		{ chin: 5, corner: 7, fwd: 3, puff: -1, mouth: 2, brow: 2 },
	),
	heavy: S(
		'Heavy',
		[
			[-0.4, 0],
			[0, 3],
			[0.3, 7],
			[0.55, 13],
			[0.75, 18],
			[0.9, 18.5],
			[1, 14],
		],
		{ chin: 2, corner: 8, puff: 3, fwd: 1 },
	),
};
// eyes, in mm around the middle of the opening
const Y = (n, w, i, o, up, lo, iris = [1], more = {}) => ({ n, w, in: i, out: o, up, lo, iris, ...more });
const OWN = (T, ...skip) =>
	Object.fromEntries(
		Object.entries(T)
			.filter(([k]) => !skip.includes(k))
			.map(([k, v]) => [k, { n: v.n || v, own: 1 }]),
	); // made in eyes.js and mouths.js, picked from here
const eyes = {
	...OWN(EYESHAPES, 'soft'), // these keep their keys, but are drawn below so that no two outlines look alike
	sharp: Y('Sharp', 41, -3.5, 3.5, [11, 0.74, 0.98, 0.42], [-9, 0.3, 0.45, 0.95], [0.98]),
	sleepy: Y('Sleepy', 37, 0, -4, [2.6, 0.34, 0.46, 0.6], [-12, 0.56, 0.5, 0.5], [1.1, 0, -1.5]),
	narrow: Y('Narrow', 46, -0.5, 1.5, [6, 0.5, 0.62, 0.66], [-5.4, 0.5, 0.6, 0.66], [0.88]),
	almond: Y('Almond', 44, -4, 3, [10.5, 0.5, 0.92, 0.95], [-8.5, 0.48, 0.9, 0.95], [1.02]),
	gentle: Y('Gentle smile', 38, -2.5, -6, [12.5, 0.44, 0.52, 0.6], [-7, 0.46, 0.46, 0.62], [1.1, 0, 1.5]),
	stern: Y('Stern', 38, -2.5, 4.5, [5.2, 0.84, 1.0, 0.4], [-9, 0.52, 0.46, 0.55], [0.92, 0, -0.5]),
	upturned: Y('Upturned', 38, -3.5, 6, [12, 0.62, 0.7, 0.55], [-12, 0.4, 0.5, 0.8], [1.04]),
	half: Y('Half-lidded', 38, 0.5, 1.5, [4.6, 0.56, 0.4, 0.36], [-13, 0.5, 0.5, 0.5], [1.04, 0, -1]),
	wide: Y('Wide open', 39, 0, 0, [16, 0.48, 0.45, 0.45], [-15, 0.5, 0.45, 0.45], [0.96]),
	puppy: Y('Puppy', 38, 2.5, -3.5, [15, 0.38, 0.5, 0.6], [-16.5, 0.6, 0.55, 0.45], [1.26, 0, -0.5]),
	fierce: Y('Fierce', 40, -4.5, 7, [9.5, 0.68, 0.85, 0.5], [-10.5, 0.42, 0.5, 0.85], [0.86]),
	fox: Y('Fox', 42, -4.5, 6, [8, 0.6, 0.72, 0.66], [-7, 0.44, 0.58, 0.72], [0.9]),
	level: Y('Level', 40, -1, 2, [6.6, 0.56, 0.4, 0.44], [-8.6, 0.5, 0.5, 0.56], [1.0, 0, -0.5]),
	smile: Y('Smiling', 38, -6, -5, [11, 0.5, 0.55, 0.52], [-2.6, 0.5, 0.55, 0.55], [1.04, 0, 2.5]),
	boxy: Y('Boxy', 36, 1, 1, [10.5, 0.5, 0.2, 0.2], [-11.5, 0.5, 0.24, 0.24], [1]),
	small: Y('Small', 28, -0.5, 0.5, [8, 0.46, 0.55, 0.6], [-8, 0.5, 0.55, 0.55], [0.8]),
	mono: Y('Smooth lid', 43, -4.5, 4, [7, 0.52, 0.62, 0.8], [-7, 0.5, 0.75, 0.8], [0.96], { bare: 1 }),
	hooded: Y('Hooded', 37, 1.5, -5.5, [7, 0.26, 0.34, 0.92], [-11, 0.5, 0.55, 0.6], [1.0], { fold: 0 }),
	deep: Y('Deep-set', 33, -0.5, 0.5, [6.6, 0.5, 0.46, 0.46], [-7.6, 0.5, 0.5, 0.5], [0.86], {
		y: 0.5,
		socket: 0.3,
	}),
	drop: Y('Teardrop', 37, -7, 2, [13.5, 0.6, 0.65, 0.5], [-11, 0.62, 0.9, 0.5], [1.06]),
	side: Y('Side-eye', 38, 0, 3, [8, 0.55, 0.5, 0.5], [-11, 0.5, 0.55, 0.6], [0.98, 7, 0]),
	// large and clear, the iris filling the eye from lid to lid
	bright: Y('Bright', 41, 0.4, 3.5, [12.8, 0.42, 0.4, 0.72], [-12.2, 0.68, 0.28, 0.66], [1.14, 0, 0, 1.12], {
		fill: 1,
		x: 1,
	}),
	keen: Y('Keen', 40, -1.5, 6, [9, 0.5, 0.5, 0.72], [-8.6, 0.72, 0.34, 0.82], [1.08, 0, 0, 0.98], {
		fill: 1,
		x: 1,
	}),
	cool: Y('Cool', 40, -2, 5.5, [6.6, 0.5, 0.46, 0.85], [-6.2, 0.72, 0.5, 0.9], [1.02, 0, 0, 0.86], {
		fill: 1,
	}),
	tender: Y('Tender', 41, 1, -4, [13.2, 0.4, 0.42, 0.68], [-12.8, 0.45, 0.26, 0.52], [1.14, 0, 0, 1.14], {
		fill: 1,
	}),
	bold: Y('Bold', 40, 0, 8.5, [12.2, 0.62, 0.4, 0.52], [-11.6, 0.64, 0.46, 0.58], [1.05, 0, 0, 1.12], {
		fill: 1,
		x: 2,
	}),
	flat: Y('Flat lid', 39.5, 6, 8.5, [11, 0.22, 0.25, 0.78], [-11.4, 0.56, 0.36, 0.6], [1.06, 0, 0, 1.06], {
		fill: 1,
		x: 1.5,
	}),
	hard: Y('Hard', 36, -2.4, 4.4, [5.4, 0.42, 0.42, 0.6], [-5.8, 0.74, 0.85, 0.85], [0.72, 0, 0, 1], {
		fill: 1,
	}),
	...Object.fromEntries(
		EYESET.map(([k, n, w, i, o, up, lo, iris, x, line, art]) => {
			const e = Y(n, w, i, o, up, lo, iris, { fill: 2, x, set: 1, lash: 'line-' + k });
			if (art?.U)
				e.art = {
					...art,
					k: art.k || 1,
					w: w * (art.k ? 0.98 : 1),
					of: { up: e.up, lo: e.lo, in: e.in, out: e.out },
				};
			return [k, e];
		}),
	),
	own: { n: 'Own', mine: 1 },
	joy: { n: 'Happy, closed', shut: 'eye_joy', sag: 0.5 },
	shut: { n: 'Flat, closed', shut: 'eye_close', sag: 1.6 },
	calm: { n: 'Resting, closed', shut: 'eye_close', sag: -4.2 },
	dot: { n: 'Dots', dot: [4.6, 6.2] },
	bead: { n: 'Beads', dot: [7.2, 9.6], shine: 1 },
	button: { n: 'Coloured dots', dot: [11, 13], iris: 1 },
};
// The own eye
export const EYENUM = [
	['w', 'Width', 40, 9, 12, 74],
	['x', 'Further apart', 0, 6, -16, 24],
	['y', 'Higher or lower', 0, 7, -22, 24],
	['top', 'Upper lid', 10.5, 6, -4, 34],
	['low', 'Lower lid', -10.5, 6, -34, 4],
	['in', 'Inner corner', 0, 6, -20, 20],
	['out', 'Outer corner', 3, 7, -22, 26],
	['ta', 'Highest point, inside to outside', 0.5, 0.3, 0.1, 0.9],
	['ti', 'Upper lid inside, boxy to straight', 0.5, 0.32, 0.12, 1.25],
	['to', 'Upper lid outside, boxy to straight', 0.6, 0.32, 0.12, 1.25],
	['la', 'Lowest point, inside to outside', 0.6, 0.3, 0.1, 0.9],
	['li', 'Lower lid inside, boxy to straight', 0.4, 0.3, 0.12, 1.25],
	['lo', 'Lower lid outside, boxy to straight', 0.65, 0.32, 0.12, 1.25],
	['iw', 'Iris width', 1.05, 0.35, 0.25, 2.4],
	['it', 'Iris height', 1.05, 0.35, 0.25, 2.4],
	['ix', 'Iris inside or outside', -1.5, 5, -16, 16],
	['iy', 'Iris up or down', 0, 5, -16, 16],
];
const OWN0 = Object.fromEntries(EYENUM.map(q => [q[0], q[2]]));
const ownEyes = new Map();
const eyeFrom = q => {
	const o = { ...OWN0, ...q };
	return Y(
		'Own',
		o.w,
		o.in,
		o.out,
		[o.top, o.ta, o.ti, o.to],
		[o.low, o.la, o.li, o.lo],
		[o.iw, o.ix, o.iy, o.it / o.iw],
		{ x: o.x, y: o.y, fill: 2 },
	);
};
const eyeOf = ft => {
	if (ft?.eyes !== 'own') return eyes[ft?.eyes];
	const id = JSON.stringify(ft.eye || 0);
	let E = ownEyes.get(id);
	if (!E) {
		if (ownEyes.size > 60) ownEyes.clear();
		const { R, ...L } = ft.eye || {};
		const art = eyes[L.line]?.art;
		E = eyeFrom(L);
		if (R) E.R = eyeFrom({ ...L, ...R });
		if (art) {
			E.art = art;
			if (E.R) E.R.art = art;
		}
		ownEyes.set(id, E);
	}
	return E;
};
// The numbers of a ready shape, to go on from
export const eyeNumbers = ft => {
	if (ft?.eyes === 'own') return { ...(ft.eye || {}) };
	const e = eyes[ft?.eyes];
	if (!e?.w) return {};
	const r = v => Math.round(v * 100) / 100;
	const k = e.iris[0] ?? 1;
	return {
		w: e.w,
		x: e.x || 0,
		y: e.y || 0,
		top: e.up[0],
		low: e.lo[0],
		in: e.in,
		out: e.out,
		ta: e.up[1],
		ti: e.up[2],
		to: e.up[3],
		la: e.lo[1],
		li: e.lo[2],
		lo: e.lo[3],
		iw: r(k),
		it: r(k * (e.iris[3] || 1)),
		...(e.set ? { line: ft.eyes } : {}),
		ix: e.fill > 1 ? e.iris[1] || 0 : 0,
		iy: e.fill > 1 ? e.iris[2] || 0 : r((e.up[0] + e.lo[0]) * 0.18 + (e.iris[2] || 0)),
	};
};
for (const k of ['joy', 'shut', 'calm', 'dot', 'bead']) eyes[k].noColour = 1; // no iris to see: colour, pupil and shine are kept but cannot show
const lashes = {
	...OWN(LASHES, 'full'),
	lid: { n: 'Heavy lid' },
	anime: { n: 'Heavy with points' },
	blade: { n: 'Heavy with one flick' },
};
// What is drawn on the lid strips for each of them, in mm
const LINES = {
	full: {
		up: [
			[0, 0.1],
			[6, 1.3],
			[14, 2.7],
			[24, 3.8],
			[32, 4.2],
			[37, 3.5],
			[40.5, 0.4],
		],
		wing: [
			[29, 1.8, 3.2],
			[35.5, 2.4, 3.4],
			[40, 3.7, 2.1],
			[43.2, 6.1, 0.1],
		],
		low: [
			[17, 0.05],
			[28, 0.55],
			[35, 0.95],
			[40, 0.1],
		],
		hair: [[30, 6.6, 4.6, 2.1]],
		crease: [6.5, 3, 37, 0.85, 0.42],
	},
	light: {
		up: [
			[0, 0.3],
			[12, 1.2],
			[28, 1.9],
			[36, 1.8],
			[40, 0.9],
		],
		low: [
			[26, 0.1],
			[35, 0.6],
		],
		crease: [5.4, 6, 35, 0.7, 0.34],
	},
	bold: {
		up: [
			[-1, 0.5],
			[6, 2.9],
			[16, 5],
			[28, 6.2],
			[36, 5.6],
			[41, 2.2],
		],
		wing: [
			[30, 2.6, 5],
			[38, 4.4, 4.6],
			[44.5, 7.4, 0.1],
		],
		low: [
			[8, 0.05],
			[24, 1.1],
			[35, 1.9],
			[41, 0.2],
		],
		crease: [9.0, 4, 37, 1, 0.48],
	},
	winged: {
		up: [
			[0, 0.4],
			[12, 2.1],
			[28, 3.4],
			[38, 3.8],
			[40.5, 2],
		],
		wing: [
			[26, 1.4, 2.6],
			[35, 2.6, 3.6],
			[41, 5.2, 2.5],
			[45.5, 9.4, 0.1],
		],
		low: [
			[18, 0.05],
			[30, 0.7],
			[37, 1.2],
			[41, 0.2],
		],
		crease: [7.2, 3, 36, 0.85, 0.42],
	},
	spiky: {
		up: [
			[0, 0.8],
			[12, 2.4],
			[30, 3.2],
			[40, 2],
		],
		low: [
			[20, 0.2],
			[36, 1.1],
			[40, 0.9],
		],
		hair: [
			[8, 7.4, -1.6, 2.6],
			[18, 9, 1.2, 3],
			[28, 10.4, 5, 3.2],
			[36, 11, 9, 3.2],
		],
		under: [
			[29, 4.4, 3, 1.9],
			[36, 5.2, 5.4, 2],
		],
		crease: [7.4, 4, 35, 0.8, 0.32],
	},
	doll: {
		up: [
			[0, 0.7],
			[12, 2.1],
			[30, 2.9],
			[38, 2.4],
			[40.5, 1.2],
		],
		low: [
			[6, 0.3],
			[20, 0.9],
			[36, 1.1],
		],
		hair: [
			[6, 6.2, -2.4, 1.8],
			[13, 7.2, -0.8, 1.9],
			[20, 8, 1.6, 2],
			[27, 8.8, 4.2, 2.1],
			[34, 9.4, 7.2, 2.2],
		],
		under: [
			[13, 3.4, -0.6, 1.4],
			[20, 4, 0.8, 1.5],
			[27, 4.5, 2.4, 1.6],
			[34, 5, 4.4, 1.7],
		],
		crease: [7.4, 4, 36, 0.85, 0.38],
	},
	down: {
		up: [
			[0, 0.4],
			[12, 1.7],
			[28, 2.6],
			[37, 2.8],
			[40.5, 1.6],
		],
		low: [
			[14, 0.05],
			[27, 1.2],
			[36, 2.2],
			[41, 0.3],
		],
		under: [
			[29, 4.6, 3.6, 1.8],
			[35.5, 6.4, 7, 2.2],
		],
		crease: [6.6, 3, 38, 0.85, 0.42],
	},
	lid: {
		up: [
			[0, 0.5],
			[7, 3.0],
			[18, 4.9],
			[30, 5.2],
			[37, 3.9],
			[41, 0.5],
		],
		low: [
			[24, 0.05],
			[34, 0.6],
			[40, 0.1],
		],
		crease: [8.0, 3, 38, 0.9, 0.46],
	},
	anime: {
		up: [
			[-2.5, 0.5],
			[2, 2.4],
			[9, 4.6],
			[19, 5.8],
			[29, 5.4],
			[36, 4],
			[41, 1.6],
		],
		wing: [
			[27, 2.2, 5],
			[35, 2.8, 4.2],
			[41, 3.6, 2.8],
			[46, 5, 1.3],
			[49.5, 6.8, 0.1],
		],
		low: [
			[10, 0.05],
			[24, 0.6],
			[33, 1.3],
			[38, 1.5],
			[41, 0.2],
		],
		hair: [
			[4, 6, -3, 2],
			[22, 8, 1.6, 2.2],
			[29, 8.6, 4, 2.3],
		],
		under: [
			[24, 2.6, 0.8, 1.5],
			[30, 3.4, 2, 1.7],
			[35, 4, 3.6, 1.8],
		],
		crease: [10.4, 3, 36, 1, 0.62],
	},
	blade: {
		up: [
			[-2, 0.5],
			[3, 2.4],
			[12, 4.8],
			[24, 5.6],
			[33, 4.8],
			[38, 3.2],
			[41.5, 1.4],
		],
		wing: [
			[28, 2.2, 5],
			[36, 3.4, 4.2],
			[42, 5.6, 2.4],
			[48, 9, 0.1],
		],
		low: [
			[16, 0.05],
			[28, 0.6],
			[36, 1.2],
			[41, 0.2],
		],
		crease: [10, 3, 37, 1, 0.55],
	},
	none: {
		up: [
			[3, 0.1],
			[16, 0.8],
			[30, 1],
			[38, 0.3],
		],
		low: [],
		crease: [5.0, 8, 33, 0.6, 0.26],
	},
};
for (const [k, , , , , , , , , line] of EYESET)
	LINES['line-' + k] = { ...line, crease: [10.6, 3, 36, 1, 0.5] }; // every one of these eyes brings its own lash line, unless other lashes are picked
// brows are drawn on the model's own brow patch, which already follows every expression
const brows = {
	...Object.fromEntries(
		BROWSET.map(([k, n, art]) => [
			k,
			{
				n,
				art,
				set: 1,
				l: Array.from({ length: Math.min(9, art.length / 3) }, (_, i, m = Math.min(9, art.length / 3)) => {
					const j = Math.round((i * (art.length / 3 - 1)) / (m - 1)) * 3;
					return [art[j] + 27, (art[j + 1] + art[j + 2]) / 2 - 18, Math.max(0.2, art[j + 2] - art[j + 1])];
				}),
			},
		]),
	),
	thin: {
		n: 'Thin',
		l: [
			[
				[7, 12.5, 1.1],
				[20, 16, 1.7],
				[34, 17, 1.4],
				[51, 12, 0.3],
			],
		],
	},
	thick: {
		n: 'Thick',
		l: [
			[
				[5, 10.4, 5.6],
				[18, 13.4, 8.2],
				[36, 15, 7.2],
				[55, 9.6, 0.8],
			],
		],
	},
	low: {
		n: 'Low and heavy',
		l: [
			[
				[4, 7.4, 4.4],
				[19, 9.2, 6.6],
				[38, 11, 5.6],
				[56, 8.6, 0.6],
			],
		],
	},
	straight: {
		n: 'Straight',
		l: [
			[
				[6, 14, 2.8],
				[28, 14.6, 3.2],
				[44, 14.2, 2.4],
				[53, 13.2, 0.5],
			],
		],
	},
	arched: {
		n: 'Arched',
		l: [
			[
				[6, 10, 1.8],
				[19, 14.8, 3],
				[33, 18.4, 2.7],
				[45, 15.8, 1.9],
				[56, 9.6, 0.3],
			],
		],
	},
	soft: {
		n: 'Soft and long',
		l: [
			[
				[4, 12.5, 1.2],
				[18, 15.4, 3.2],
				[36, 16.6, 2.7],
				[57, 9.5, 0.3],
			],
		],
	},
	sharp: {
		n: 'Sharp',
		p: [
			[5, 8.5],
			[36, 18.4],
			[54, 11],
			[36, 22.5],
			[7, 13],
		],
	},
	angry: {
		n: 'Angry',
		l: [
			[
				[5, 5.4, 5.2],
				[20, 10.6, 7],
				[39, 17.6, 5],
				[55, 19.6, 0.5],
			],
		],
	},
	worried: {
		n: 'Worried',
		l: [
			[
				[7, 21, 2.6],
				[20, 19.5, 3.4],
				[36, 13.5, 2.5],
				[50, 7.5, 0.4],
			],
		],
	},
	short: {
		n: 'Short',
		l: [
			[
				[13, 14.5, 3],
				[22, 16.6, 4.4],
				[32, 16, 2.6],
			],
		],
	},
	dots: { n: 'Dots', o: [[17, 19, 5.6, 4]] },
	block: {
		n: 'Blocky',
		p: [
			[6, 11],
			[42, 13.2],
			[45, 20],
			[6, 18],
		],
	},
	bushy: {
		n: 'Bushy',
		l: [
			[
				[6, 11.5, 6.4],
				[18, 14.6, 8.8],
				[34, 16, 7.4],
				[48, 12, 2.6],
				[54, 9.4, 0.4],
			],
		],
		tuft: 1,
	},
	split: {
		n: 'Split',
		l: [
			[
				[5, 10.8, 4.6],
				[19, 13.8, 6.4],
				[36, 15.4, 5.4],
				[55, 10, 0.5],
			],
		],
		cut: [[34, 6, 40, 25]],
	},
	wisp: {
		n: 'Forked',
		l: [
			[
				[7, 12, 2.4],
				[20, 14.6, 3.6],
				[36, 15, 2.6],
				[52, 9, 0.3],
			],
			[
				[24, 16, 1.6],
				[38, 19.6, 1.9],
				[54, 18.5, 0.3],
			],
		],
	},
	curl: {
		n: 'Curled',
		l: [
			[
				[8, 11, 2.2],
				[22, 15.5, 3],
				[36, 15.5, 2.4],
				[47, 11.5, 2],
				[54, 13.5, 1.8],
				[53, 18.5, 1.6],
				[48, 18, 1.2],
				[48.5, 15.4, 0.5],
			],
		],
	},
	joined: {
		n: 'Joined',
		join: 1,
		l: [
			[
				[-4, 12.6, 3.2],
				[12, 13.4, 4.6],
				[30, 16, 5],
				[52, 11, 0.6],
			],
		],
	},
	none: { n: 'None' },
};
// noses. s: how far the ridge stands out, as [height from the usual tip, mm out], top to bottom
const nose = {
	tick: {
		n: 'Small line',
		s: [
			[24, 0],
			[17, 1.6],
			[9.5, 7.2],
			[7, 7.6],
			[2, 2.6],
			[-4, 0],
		],
		w: [3.4, 6.6],
		shade: [4, 8, 0],
		tip: [0, 6.4, 6.4, 5.6, 0.15],
		ink: [
			[
				[0, 8.6, 0.15],
				[0.12, 6.2, 1.0],
				[0, 3.4, 0.15],
			],
		],
	},
	blush: {
		n: 'Blush only',
		s: [
			[24, 0],
			[17, 1.6],
			[9.5, 7.2],
			[7, 7.6],
			[2, 2.6],
			[-4, 0],
		],
		w: [3.4, 6.6],
		shade: [4, 8, 0],
		tip: [0, 6.8, 5.6, 5, 0.26],
	},
	none: {
		n: 'None',
		s: [
			[30, 0],
			[0, 0],
			[-10, 0],
		],
		w: [5, 5],
		shade: [5, 8, 0],
	},
	dot: {
		n: 'Dot',
		s: [
			[8, 0],
			[2, 2.4],
			[-1, 2.4],
			[-7, 0],
		],
		w: [5, 5],
		shade: [5, 8, 0],
		ink: [
			[
				[-2.3, -0.4, 0.2],
				[0, -1.5, 1.25],
				[2.3, -0.4, 0.2],
			],
		],
	},
	button: {
		n: 'Button',
		s: [
			[15, 0],
			[7, 2.8],
			[1, 8.4],
			[-3, 8],
			[-8, 1.6],
			[-11, 0],
		],
		w: [5, 9.5],
		shade: [5, 7, 0],
		tip: [0, -1.2, 9, 7.5, 0.22],
		ink: [
			[
				[-5, -3, 0.2],
				[0, -6, 1.5],
				[5, -3, 0.2],
			],
		],
	},
	small: {
		n: 'Small',
		s: [
			[21, 0],
			[9, 3.4],
			[1, 8.8],
			[-1.5, 8.4],
			[-7, 1.8],
			[-10, 0],
		],
		w: [4, 5.6],
		shade: [4.5, 9, 0.9],
		ink: [
			[
				[0.6, 4.5, 0.2],
				[1.8, -0.6, 1.3],
				[-0.4, -3, 0.3],
			],
		],
	},
	snub: {
		n: 'Snub',
		s: [
			[20, 0],
			[12, 2.4],
			[5, 10],
			[2, 10.4],
			[-5, 3],
			[-9, 0],
		],
		w: [4.5, 7.5],
		shade: [6, 10, 0],
		dots: [
			[3.3, -2.4, 1.55, 1.05],
			[-3.3, -2.4, 1.55, 1.05],
		],
		ink: [
			[
				[-2.6, 3.6, 0.2],
				[0, 4.8, 0.8],
				[2.6, 3.6, 0.2],
			],
		],
	},
	straight: {
		n: 'Straight',
		s: [
			[37, 0],
			[30, 3.2],
			[16, 8.2],
			[5, 12],
			[1, 13],
			[-2, 12.4],
			[-6, 6.2],
			[-10, 1.2],
			[-13, 0],
		],
		w: [5, 7.5],
		wing: [5, -4.5, 3, 1.4],
		shade: [6.4, 15, 0.9],
		ink: [
			[
				[1.6, 3, 0.2],
				[1.9, -0.8, 0.8],
				[0, -3, 0.3],
			],
		],
	},
	long: {
		n: 'Long',
		s: [
			[37, 0],
			[30, 2.8],
			[14, 8.6],
			[0, 13.4],
			[-4.5, 14.2],
			[-7.5, 13],
			[-11.5, 5.6],
			[-15, 0.8],
			[-17, 0],
		],
		w: [5, 8],
		wing: [5, -9.5, 3, 1.4],
		shade: [6.6, 15, 0.9],
		ink: [
			[
				[2.7, -3, 0.2],
				[2.4, -6.4, 0.9],
				[0, -8.6, 0.3],
			],
		],
	},
	strong: {
		n: 'Strong',
		s: [
			[42, 0.8],
			[33, 5.6],
			[18, 11],
			[5, 14.6],
			[0, 15.6],
			[-3.5, 14.6],
			[-8, 7.4],
			[-12, 1.6],
			[-14, 0],
		],
		w: [7.5, 10.5],
		wing: [7.5, -5, 4, 2.4],
		shade: [8.4, 16, 0.9],
		ink: [
			[
				[4, 1, 0.2],
				[3.5, -2.6, 0.8],
				[1.2, -4.2, 0.3],
			],
			[
				[-8, -3, 0.2],
				[-8.6, -5.6, 0.8],
				[-6.4, -7, 0.2],
			],
			[
				[8, -3, 0.2],
				[8.6, -5.6, 0.8],
				[6.4, -7, 0.2],
			],
		],
	},
	wide: {
		n: 'Wide',
		s: [
			[32, 0],
			[24, 2.4],
			[10, 6.6],
			[0, 11.4],
			[-3, 11],
			[-8, 3],
			[-12, 0],
		],
		w: [7, 11],
		wing: [8, -4.5, 4.4, 3.2],
		shade: [8, 16, 0.8],
		ink: [
			[
				[-8.6, -2.4, 0.2],
				[-9.2, -5.4, 0.9],
				[-6.6, -6.8, 0.2],
			],
			[
				[8.6, -2.4, 0.2],
				[9.2, -5.4, 0.9],
				[6.6, -6.8, 0.2],
			],
			[
				[-2.6, -6, 0.2],
				[0, -6.8, 0.7],
				[2.6, -6, 0.2],
			],
		],
	},
	broad: {
		n: 'Broad',
		s: [
			[36, 0],
			[27, 3.6],
			[12, 8.6],
			[0, 13],
			[-3.5, 12.4],
			[-9, 3.4],
			[-13, 0],
		],
		w: [10, 14.5],
		wing: [10.5, -4.5, 5.2, 4],
		shade: [11, 19, 0.9],
		ink: [
			[
				[-11.6, -1.6, 0.2],
				[-12.4, -5.4, 1.1],
				[-8.8, -7.4, 0.2],
			],
			[
				[11.6, -1.6, 0.2],
				[12.4, -5.4, 1.1],
				[8.8, -7.4, 0.2],
			],
			[
				[-3.6, -6.6, 0.2],
				[0, -7.8, 0.9],
				[3.6, -6.6, 0.2],
			],
		],
	},
	hooked: {
		n: 'Hooked',
		s: [
			[40, 0],
			[32, 5.6],
			[23, 11.6],
			[13, 14],
			[0, 15],
			[-5.5, 14.4],
			[-9.5, 7.6],
			[-13, 1.4],
			[-15, 0],
		],
		w: [5.5, 8],
		wing: [5.5, -5.5, 3.4, 2],
		shade: [7.4, 16, 0.9],
		ink: [
			[
				[2.6, -1, 0.2],
				[2.2, -6, 0.9],
				[0, -8.4, 0.3],
			],
		],
	},
	upturned: {
		n: 'Upturned',
		s: [
			[30, 0],
			[21, 2.6],
			[11, 7],
			[5.5, 14.6],
			[2.5, 15],
			[-6, 3.6],
			[-10, 0],
		],
		w: [4.6, 8],
		wing: [5.5, -3.5, 3.4, 1.8],
		shade: [6, 13, 0.8],
		dots: [
			[3, -1.8, 1.5, 1],
			[-3, -1.8, 1.5, 1],
		],
	},
	bridge: {
		n: 'Bridge only',
		s: [
			[40, 0],
			[31, 4.6],
			[16, 7],
			[4, 6],
			[-4, 2.4],
			[-9, 0],
		],
		w: [5, 6],
		shade: [6, 10, 0],
		ink: [
			[
				[3, 21, 0.2],
				[2.3, 14, 0.8],
				[2.6, 7, 0.2],
			],
		],
	},
};
// More resting mouths for the table in mouths.js, and what is drawn over them
Object.assign(MOUTHS, {
	fang: { ...MOUTHS.fang, bake: { mth_i: 0.85, mth_fun: 0.3 } },
	flat: { n: 'Flat line', bake: {}, line: () => 0, wide: 1.18 },
	thin: { n: 'Thin lips', bake: {}, line: u => 0.5 * u ** 2 - 0.3 * (1 - u), wide: 1.26 },
	full: { n: 'Full lips', bake: {}, line: u => 0.8 * u ** 2 - 0.5 * (1 - u), wide: 1.12 },
	lips: { n: 'Painted lips', bake: { mth_fun: 0.12 }, line: u => 1.2 * u ** 2 - 0.6 * (1 - u), wide: 1.1 },
	bow: { n: 'Heart lips', bake: {}, line: u => -0.7 * sin(PI * min(1, u)) + 0.5 * u, wide: 0.8 },
	oh: { n: 'Round, open', bake: { mth_o: 0.42 }, line: () => 0, wide: 0.86 },
	side: { n: 'To one side', bake: { mth_fun: 0.22 }, side: 1, line: u => 1.8 * u ** 2, wide: 0.82 },
	tongue: { n: 'Tongue out', bake: { mth_fun: 0.34 }, line: u => 1.7 * u ** 2, wide: 1.06 },
});
export const LIPS = {
	flat: { bar: 1.7 },
	thin: { lip: [1.5, 1.9, 0.34, 0.3] },
	full: { lip: [4.2, 5.4, 0.44, 0.8], pout: 2.6 },
	lips: { lip: [3.4, 4.4, 0.92, 0.9, '#c23a50'], pout: 1.8 },
	bow: { lip: [4.6, 4.0, 0.8, 1.7, '#d8566a'], pout: 2.2 },
	side: { shift: 6 },
	tongue: { tongue: 1 },
};
const mouth = OWN(MOUTHS, 'plain');

const ears = {
	round: { n: 'Round', size: 1.04, round: 1 },
	small: { n: 'Small', size: 0.66 },
	large: { n: 'Large', size: 1.42, turn: 4 },
	lobes: { n: 'Long lobes', size: 1.02, lobe: 13 },
	pointed: { n: 'Pointed', size: 1, point: 0.8, reach: [3, 15, 4] },
	elf: { n: 'Long elf', size: 1, point: 0.92, reach: [42, 16, 26] },
	droop: { n: 'Drooping elf', size: 1, point: 0.92, reach: [36, -14, 20] },
	out: { n: 'Sticking out', size: 1.1, turn: 17 },
	close: { n: 'Close to the head', size: 0.94, flat: 0.42 },
	none: { n: 'None' },
};
// cheeks
const CROW = [
	[
		[66, 5, 0.3],
		[70, 7.5, 0.9],
		[74, 8.6, 0.2],
	],
	[
		[67, 0, 0.3],
		[71, -0.4, 0.9],
		[75.5, -1.4, 0.2],
	],
	[
		[65.5, -5, 0.2],
		[69, -7.6, 0.8],
		[72.5, -11, 0.2],
	],
];
const FOLD = [
	[
		[15, -41.5, 0.1],
		[18.4, -45, 0.85],
		[20.4, -48.4, 0.65],
		[21, -51, 0.1],
	],
];
const BAG = [
	[
		[29, -17.5, 0.2],
		[38, -21.5, 1],
		[50, -21, 1],
		[59, -16, 0.2],
	],
];
const FROWN = [
	[
		[4.4, 26, 0.2],
		[3.8, 20, 1.1],
		[5, 14, 0.2],
	],
];
const BROWL = [
	[
		[0, 42, 1],
		[18, 43.5, 1],
		[38, 40, 0.2],
	],
	[
		[0, 50, 0.8],
		[16, 51, 0.8],
		[32, 48.5, 0.2],
	],
];
const cheeks = {
	full: { n: 'Full', b: [[48, 0.46, 22, 0.22, 4.5]] },
	chubby: {
		n: 'Chubby',
		b: [
			[50, 0.46, 24, 0.22, 6],
			[30, 0.94, 24, 0.12, 2],
		],
		soft: [[44, -36, 15, 7, 0.16, 'blush']],
	},
	high: {
		n: 'High cheekbones',
		b: [
			[60, 0.2, 15, 0.13, 4.5],
			[55, 0.6, 18, 0.17, -4],
		],
		soft: [[57, -40, 25, 9, 0.28, 0, 0.75]],
	},
	hollow: { n: 'Hollow', b: [[56, 0.55, 19, 0.2, -7]], soft: [[54, -45, 25, 12, 0.42, 0, 0.85]] },
	gaunt: {
		n: 'Gaunt',
		b: [
			[62, 0.18, 13, 0.12, 4],
			[55, 0.54, 20, 0.22, -10],
			[72, -0.35, 18, 0.2, -3],
		],
		soft: [
			[53, -46, 27, 14, 0.5, 0, 0.85],
			[44, -18, 16, 6, 0.34],
		],
		ink: [...BAG],
	},
	dimples: {
		n: 'Dimples',
		ink: [
			[
				[29, -49, 0.3],
				[31.5, -53, 1.4],
				[30.5, -57.5, 0.3],
			],
		],
	},
	cleft: { n: 'Cleft chin', chin: 1, b: [[0, 0.95, 9, 0.07, -1.4]] },
	smile: { n: 'Smile lines', ink: FOLD, b: [[30, 0.52, 14, 0.16, 2]] },
	crow: { n: 'Laugh lines', ink: CROW },
	tired: { n: 'Tired lines', ink: BAG, soft: [[44, -17, 14, 5, 0.26]] },
	stern: { n: 'Frown lines', ink: FROWN },
	aged: {
		n: 'Aged',
		ink: [...FOLD, ...CROW, ...BAG, ...BROWL],
		b: [
			[54, 0.56, 18, 0.18, -4],
			[42, 0.84, 16, 0.12, 3],
		],
		soft: [[54, -45, 24, 11, 0.34, 0, 0.85]],
	},
};
// facial hair
const MO = (w, l = 0) => [
	{
		up: 1,
		w,
		p: [
			[0.6, 9, 1],
			[8, 7.6, 2.4],
			[18, 1.5 - l, 2],
		],
	},
	{
		up: 1,
		w: w * 1.05,
		p: [
			[0.4, 6, 1.8],
			[6, 4.8, 3.2],
			[13.5, -0.8 - l, 2.6],
		],
	},
];
const D = (...p) => prof(p);
const T0 = d => TOP(min(85, d));
const beard = {
	stubble: { n: 'Stubble', shade: 0.42 },
	pencil: {
		n: 'Pencil moustache',
		make: {
			locks: [
				{
					up: 1,
					w: 1.0,
					h: 0.8,
					ts: 0.6,
					p: [
						[1.4, 5, 0.5],
						[8, 4.8, 0.8],
						[16, 1.6, 0.5],
					],
				},
			],
		},
	},
	moustache: {
		n: 'Moustache',
		make: {
			locks: [
				...MO(3.0, 1),
				{
					up: 1,
					one: 1,
					w: 2.4,
					p: [
						[0, 9, 1],
						[0, 5, 2.4],
						[0, 1.8, 2.2],
					],
				},
			],
		},
	},
	handlebar: {
		n: 'Handlebar',
		make: {
			locks: [
				{
					up: 1,
					w: 2.8,
					ts: 0.3,
					p: [
						[1, 7, 1.2],
						[9, 5, 3],
						[19, 1.5, 3],
						[27, 4.5, 3],
						[29, 11, 3],
						[25, 13, 3],
					],
				},
				{
					up: 1,
					w: 2.2,
					p: [
						[1, 4.6, 1.8],
						[8, 3, 3],
						[17, 0, 2.6],
					],
				},
			],
		},
	},
	walrus: {
		n: 'Walrus',
		make: {
			locks: [
				[0, 0],
				[4, 5.5],
				[8.5, 11.5],
				[13, 18],
			].map(([a, b], i) => ({
				up: 1,
				one: !a,
				w: 5.4,
				h: 3.2,
				ts: 0.62,
				p: [
					[a, 9.5 - i * 0.8, 1],
					[(a + b) / 2, 5 - i * 1.2, 3.8],
					[b, -6.5 - i * 1.6, 3.4],
				],
			})),
		},
	},
	soul: {
		n: 'Soul patch',
		make: {
			locks: [
				{
					one: 1,
					w: 2.4,
					p: [
						[0, -7.5, 0.4],
						[0, -11, 1.8],
						[0, -16.5, 1.4],
					],
				},
				{
					w: 2.0,
					p: [
						[2.8, -7.8, 0.4],
						[2.4, -11, 1.5],
						[1.4, -15, 1.2],
					],
				},
			],
		},
	},
	goatee: {
		n: 'Goatee',
		make: {
			rows: [
				{ n: 4, a: [0, 14], half: 1, top: d => T0(d) - 2, th: 2.6, drop: D([0, 9], [15, 5]), pull: 0.3 },
				{ n: 4, a: [0, 15], top: T0, th: 3.8, drop: D([0, 15], [15, 9]), pull: 0.45, fat: 1.5 },
			],
		},
	},
	vandyke: {
		n: 'Van Dyke',
		make: {
			rows: [
				{ n: 4, a: [0, 12], half: 1, top: d => T0(d) - 2, th: 2.6, drop: D([0, 14], [13, 8]), pull: 0.5 },
				{ n: 4, a: [0, 13], top: T0, th: 3.8, drop: D([0, 24], [13, 15]), pull: 0.72, fat: 1.5 },
			],
			locks: [
				{
					up: 1,
					w: 2.4,
					ts: 0.35,
					p: [
						[1.4, 7, 1],
						[9, 5, 2.6],
						[18, 1.2, 2.4],
						[25, 3.4, 2],
					],
				},
			],
		},
	},
	curtain: {
		n: 'Chin strap',
		make: {
			rows: [
				{ n: 11, a: [0, 82], half: 1, top: T0, strap: 9, th: 2.0, drop: D([0, 3], [40, 3], [83, 1]) },
				{ n: 12, a: [0, 83], top: T0, strap: 9, th: 2.8, drop: D([0, 6], [40, 4], [83, 1]) },
			],
		},
	},
	chops: {
		n: 'Mutton chops',
		make: {
			rows: [
				{ n: 7, a: [30, 83], top: T0, th: 4.6, drop: D([30, 6], [55, 7], [83, 2]), fat: 1.5, back: -0.2 },
				{
					n: 6,
					a: [34, 80],
					half: 1,
					top: d => T0(d) - 9,
					th: 5.4,
					drop: D([30, 4], [55, 5], [83, 1]),
					fat: 1.4,
					back: -0.2,
				},
			],
		},
	},
	short: {
		n: 'Short beard',
		shade: 0.34,
		make: {
			rows: [
				{
					n: 12,
					a: [0, 82],
					half: 1,
					top: d => T0(d) - 1.5,
					th: 1.8,
					drop: D([0, 4], [30, 3.4], [60, 2], [83, 1]),
				},
				{ n: 13, a: [0, 83], top: T0, th: 2.6, drop: D([0, 7], [30, 5], [60, 3], [83, 1]) },
			],
			locks: MO(2.4, 2),
		},
	},
	full: {
		n: 'Full beard',
		shade: 0.34,
		make: {
			rows: [
				{
					n: 12,
					a: [0, 82],
					half: 1,
					top: d => T0(d) - 7,
					th: 3.4,
					drop: D([0, 14], [25, 11], [50, 7], [83, 2]),
					pull: 0.1,
				},
				{
					n: 12,
					a: [0, 83],
					top: T0,
					th: 5,
					drop: D([0, 22], [20, 17], [45, 10], [70, 4], [83, 1]),
					pull: 0.18,
				},
			],
			locks: MO(3.0, 4),
		},
	},
	long: {
		n: 'Long beard',
		shade: 0.34,
		make: {
			rows: [
				{
					n: 11,
					a: [0, 80],
					half: 1,
					top: d => T0(d) - 7,
					th: 3.6,
					drop: D([0, 46], [16, 38], [35, 22], [55, 10], [83, 2]),
					pull: 0.3,
					back: 0.1,
				},
				{
					n: 12,
					a: [0, 83],
					top: T0,
					th: 5.4,
					drop: D([0, 66], [14, 54], [30, 32], [50, 14], [70, 5], [83, 1]),
					pull: 0.38,
					back: 0.1,
				},
			],
			locks: MO(3.2, 7),
		},
	},
	braid: {
		n: 'Braided beard',
		shade: 0.34,
		make: {
			braid: 0.085,
			rows: [
				{
					n: 13,
					a: [0, 83],
					top: T0,
					th: 4.4,
					drop: D([0, 13], [20, 11], [45, 7], [70, 3], [83, 1]),
					pull: 0.25,
				},
			],
			locks: MO(3.0, 4),
		},
	},
};
export const FEATURES = { shape, eyes, lashes, brows, nose, mouth, ears, cheeks, beard };
// Not built yet: the page leaves these out
const SOON = {};
for (const g in SOON)
	for (const k of SOON[g] === 1 ? Object.keys(FEATURES[g]) : SOON[g]) FEATURES[g][k].soon = 1;
export const GROUPNAMES = {
	shape: 'Face shape',
	eyes: 'Eyes',
	lashes: 'Lashes',
	brows: 'Brows',
	nose: 'Nose',
	mouth: 'Mouth',
	ears: 'Ears',
	cheeks: 'Cheeks and lines',
	beard: 'Beard',
};
// The one saved choice drives the shapes made in eyes.js and mouths.js too
export function featLook(cfg) {
	const ft = cfg.face?.feat;
	if (!ft || !chosen(ft)) return cfg;
	const b = { ...(cfg.look?.body || {}) };
	if (eyeOf(ft)?.own) b.eyeShape = { s: ft.eyes, a: 1.35 };
	if (lashes[ft.lashes])
		b.lashStyle = { ...(typeof b.lashStyle === 'object' ? b.lashStyle : null), s: ft.lashes };
	if (ft.pts?.mouth && !MOUTHS[ft.mouth]) {
		const o = b.mouthShape;
		b.mouthShape = {
			...(typeof o === 'object' ? o : null),
			s: (typeof o === 'object' ? o?.s : o) || 'plain',
			h: ft.pts.mouth,
		};
	}
	if (MOUTHS[ft.mouth]) {
		b.mouthShape = { s: ft.mouth, a: 1, ...(ft.pts?.mouth && { h: ft.pts.mouth }) };
		if (LIPS[ft.mouth]?.lip && b.lips) {
			b.lipLook = b.lips;
			b.lips = null;
		}
	}
	if (ft.ears === 'none') b.hide = { ...b.hide, ears: 1 };
	const c = { ...cfg, look: { ...cfg.look, body: b } };
	b.noseLook = noted(c)?.nose;
	return c;
}

// measuring a base face
const lowName = n => n.replace(/^.*Fcl_/, '').toLowerCase();
function solve(A, b) {
	const n = b.length;
	for (let i = 0; i < n; i++) {
		let p = i;
		for (let r = i + 1; r < n; r++) if (abs(A[r][i]) > abs(A[p][i])) p = r;
		[A[i], A[p]] = [A[p], A[i]];
		[b[i], b[p]] = [b[p], b[i]];
		const d = A[i][i] || 1e-12;
		for (let r = i + 1; r < n; r++) {
			const f = A[r][i] / d;
			if (!f) continue;
			for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
			b[r] -= f * b[i];
		}
	}
	for (let i = n - 1; i >= 0; i--) {
		for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
		b[i] /= A[i][i] || 1e-12;
	}
	return b;
}
// A smooth stand-in for the skin, z from (a, y), through chosen points
function plane(P, terms) {
	const n = terms(0, 0).length;
	const A = Array.from({ length: n }, () => new Float64Array(n));
	const b = new Float64Array(n);
	for (const [a, y, z, w = 1] of P) {
		const t = terms(a, y);
		for (let i = 0; i < n; i++) {
			b[i] += w * t[i] * z;
			for (let j = 0; j < n; j++) A[i][j] += w * t[i] * t[j];
		}
	}
	for (let i = 0; i < n; i++) A[i][i] += 1e-9;
	const k = solve(A, b);
	return (a, y) => {
		const t = terms(a, y);
		let s = 0;
		for (let i = 0; i < n; i++) s += k[i] * t[i];
		return s;
	};
}
// Open edges of a surface, as closed loops of points
function loops(p) {
	const at = new Map();
	const w = [];
	const X = [];
	for (let i = 0; i < p.n; i++) {
		const q = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
		const k = q.map(v => Math.round(v * 2e4)).join();
		let m = at.get(k);
		if (m === undefined) {
			at.set(k, (m = X.length));
			X.push(q);
		}
		w.push(m);
	}
	const dir = new Set();
	for (let i = 0; i < p.idx.length; i += 3)
		for (let c = 0; c < 3; c++) dir.add(w[p.idx[i + c]] * 65536 + w[p.idx[i + ((c + 1) % 3)]]);
	const next = new Map();
	for (const k of dir) {
		const a = Math.floor(k / 65536);
		const b = k % 65536;
		if (a !== b && !dir.has(b * 65536 + a)) next.set(a, b);
	}
	const L = [];
	while (next.size) {
		const s = next.keys().next().value;
		const l = [];
		let a = s;
		while (next.has(a)) {
			l.push(X[a]);
			const b = next.get(a);
			next.delete(a);
			a = b;
		}
		L.push(l);
	}
	return L;
}
const line = P => a => {
	if (a <= P[0][0]) return P[0][1];
	for (let i = 1; i < P.length; i++)
		if (a <= P[i][0]) return lerp(P[i - 1][1], P[i][1], (a - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1e-9));
	return P[P.length - 1][1];
};
const seen = new WeakMap();
export function measure(B) {
	let M = seen.get(B);
	if (M) return M;
	const find = (re, big) => B.prims.find(p => re.test(p.name) && (big === undefined || p.n > 300 === big));
	const skin = find(/Face_00_SKIN/, true);
	const ear = find(/Face_00_SKIN/, false);
	const iris = find(/Iris/);
	const cx = B.J[H('C_Head')][0];
	const c = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < iris.n; i++)
		if (iris.pos[i * 3] > 0) {
			for (let k = 0; k < 3; k++) c[k] += iris.pos[i * 3 + k];
			n++;
		}
	const [ex, ey, ez] = c.map(v => v / n);
	let chin = 9;
	const P = [];
	for (let i = 0; i < skin.n; i++) {
		const a = abs(skin.pos[i * 3] - cx);
		const y = skin.pos[i * 3 + 1];
		const z = skin.pos[i * 3 + 2];
		P.push([a, y, z]);
		if (a < 0.012 && z > ez - 0.03) chin = min(chin, y);
	}
	const L = loops(skin).filter(l => l.length > 8 && l.length < 60);
	const box = l => [0, 1].map(k => max(...l.map(q => q[k])) - min(...l.map(q => q[k])));
	const eye = L.find(l => l.every(q => q[0] > 0.015));
	const mouth = L.filter(l => box(l)[1] < 0.01 && l.every(q => q[1] < ey - 0.03)).sort(
		(a, b) => box(b)[0] - box(a)[0],
	)[0];
	// the eye opening: inner and outer corner, upper and lower lid
	const E = eye.map(q => [q[0] - cx, q[1], q[2]]);
	const iI = E.reduce((b, q, i) => (q[0] < E[b][0] ? i : b), 0);
	const iO = E.reduce((b, q, i) => (q[0] > E[b][0] ? i : b), 0);
	const walk = (a, b) => {
		const r = [];
		for (let i = a; ; i = (i + 1) % E.length) {
			r.push(E[i]);
			if (i === b) return r;
		}
	};
	const one = walk(iI, iO);
	const two = walk(iO, iI).reverse();
	const mid = r => r[r.length >> 1][1];
	const [U, D] = mid(one) > mid(two) ? [one, two] : [two, one];
	const I = E[iI];
	const O = E[iO];
	const yU = line(U);
	const yL = line(D);
	const hi = max(...U.map(q => q[1]));
	const lo = min(...D.map(q => q[1]));
	const t1 = (a, y) => {
		a = (a - 0.045) * 30;
		y = (y - ey) * 30;
		return [1, a, a * a, a ** 3, y, y * y, a * y, a * a * y, a * y * y];
	};
	const Zs = plane(
		P.filter(q => q[0] > 0.012 && q[0] < 0.08 && abs(q[1] - ey) < 0.036 && q[2] > ez - 0.055),
		t1,
	);
	// outline from the front, by height
	const k = ey - chin;
	const rows = [];
	for (let t = -0.5; t <= 1.001; t += 0.05) {
		const y = ey - t * k;
		let m = 0;
		for (let i = 0; i < skin.idx.length; i += 3)
			for (let e = 0; e < 3; e++) {
				const A = P[skin.idx[i + e]];
				const C = P[skin.idx[i + ((e + 1) % 3)]];
				if (A[2] < ez - 0.078 || (A[1] - y) * (C[1] - y) > 0 || A[1] === C[1]) continue;
				m = max(m, lerp(A[0], C[0], (y - A[1]) / (C[1] - A[1])));
			}
		rows.push([t, max(m, 0.004)]);
	}
	const under = loops(skin)
		.sort((a, b) => b.length - a.length)[0]
		.filter(q => q[1] < ey && q[2] > ez - 0.092);
	const ring = under.map(q => [q[2], q[1]]).sort((a, b) => a[0] - b[0]);
	const seam = line(ring); // where the jaw meets the neck
	const my = mouth.reduce((s, q) => s + q[1], 0) / mouth.length;
	const mw = max(...mouth.map(q => abs(q[0] - cx)));
	let tip = [0, 0, 0];
	for (const q of P) if (q[0] < 0.004 && q[1] < ey - 0.015 && q[1] > my + 0.006 && q[2] > tip[2]) tip = q;
	const ty = tip[1];
	const tn = (a, y) => {
		const A = (a / 0.03) ** 2;
		const v = (y - ty) / 0.03;
		return [1, A, A * A, v, v * v, v ** 3, A * v, A * v * v];
	};
	const Zn = plane(
		P.filter(
			q =>
				q[0] < 0.04 &&
				q[1] > my + 0.004 &&
				q[1] < ey + 0.012 &&
				q[2] > ez - 0.01 &&
				!(q[0] < 0.0125 && q[1] > ty - 0.0125 && q[1] < ey - 0.007) &&
				!(q[1] < ty - 0.017 && q[0] > 0.006),
		),
		tn,
	);
	const tf = (a, y) => {
		const A = (a / 0.05) ** 2;
		const v = (y - ey) / 0.04;
		return [1, A, A * A, A ** 3, v, v * v, A * v];
	};
	const Zf = plane(
		P.filter(q => q[0] < 0.085 && q[1] > ey + 0.012 && q[1] < ey + 0.068 && q[2] > ez - 0.075),
		tf,
	);
	const rimE = new Map();
	const rk = i => [0, 1, 2].map(c => Math.round(ear.pos[i * 3 + c] * 2e4)).join();
	const rim = [];
	for (let i = 0; i < ear.idx.length; i += 3)
		for (let c = 0; c < 3; c++) {
			const p = ear.idx[i + c];
			const q = ear.idx[i + ((c + 1) % 3)];
			const k = [rk(p), rk(q)].sort().join('|');
			const e = rimE.get(k);
			e ? e.n++ : rimE.set(k, { n: 1, p, q });
		}
	for (const { n, p, q } of rimE.values())
		if (n === 1 && ear.pos[p * 3] > cx)
			for (const f of [0, 0.5])
				rim.push([0, 1, 2].map(c => lerp(ear.pos[p * 3 + c], ear.pos[q * 3 + c], f) - (c ? 0 : cx)));
	const lipI = [];
	{
		const set = new Set(mouth.map(q => q.map(v => Math.round(v * 2e4)).join()));
		for (let i = 0; i < skin.n; i++)
			if (set.has([0, 1, 2].map(c => Math.round(skin.pos[i * 3 + c] * 2e4)).join())) lipI.push(i);
	}
	M = {
		Zn,
		Zf,
		rim,
		under,
		lipI,
		B,
		cx,
		ex: ex - cx,
		ey,
		ez,
		chin,
		k,
		my,
		mw,
		tip,
		skin,
		ear,
		U,
		D,
		I,
		O,
		yU,
		yL,
		hi,
		lo,
		Zs,
		out: line(rows),
		seam,
		masc: ey > 1.5 ? 1 : 0,
		names: B.names.map(lowName),
	};
	seen.set(B, M);
	return M;
}

const lidAt = (sp, up) => {
	const [pk, at, ri, ro] = up ? sp.up : sp.lo;
	const b = lerp(sp.in, sp.out, at);
	return t => {
		const q = clamp(t < at ? t / at : (1 - t) / (1 - at));
		const y = lerp(sp.in, sp.out, t);
		const f = (1 - (1 - q) * (1 - q)) ** (t < at ? ri : ro);
		return lerp(y, y + pk - b, f);
	};
};

const HAND = { in: [8, 8], top: [0.24, 14], out: [9, 11], low: [0.24, 12], iris: [0.6, 7, 9, 0.35, 0.45] };
const none2 = [0, 0, 0];
export const handOf = (p, far = 1) => {
	if (!p) return null;
	const one = q =>
		Object.fromEntries(
			Object.entries(HAND).map(([k, m]) => [
				k,
				m.map(
					(v, i) =>
						(q?.[k]?.[i] || 0) * v * (k === 'iris' || (i === 0 && k !== 'in' && k !== 'out') ? 1 : far),
				),
			]),
		);
	const L = one(p);
	const R = p.R ? one(p.R) : L;
	return [L, R].some(o => Object.values(o).some(v => v.some(Boolean))) ? s => (s < 0 ? R : L) : null;
};
const hump = (t, at) => {
	const q = clamp(t < at ? t / at : (1 - t) / (1 - at));
	return 1 - (1 - q) * (1 - q);
};
const slide = (t, d) => (d ? clamp(t - d * 4 * t * (1 - t)) : t);
// Lids given as short curves: [share of the width, height, ...]
const poly = P => t => {
	const n = P.length;
	if (t <= P[0]) return P[1];
	for (let i = 2; i < n; i += 2)
		if (t <= P[i]) return lerp(P[i - 1], P[i + 1], (t - P[i - 2]) / (P[i] - P[i - 2] || 1e-9));
	return P[n - 1];
};
const lidOf = (sp, up) => {
	const f = lidAt(sp, up);
	const a = sp.art;
	if (!a) return f;
	const g = lidAt(a.of, up);
	const c = poly(up ? a.U : a.L);
	return t => f(t) - g(t) + c(clamp(t)) / a.k;
};
function eyeField(M, sp0, hand) {
	if (sp0?.R) {
		const { R, ...L } = sp0;
		const l = eyeField(M, L, hand);
		const r = eyeField(M, R, hand);
		return p => (p[3] < 0 ? r : l)(p);
	}
	const sp = sp0 || { w: 0, in: 0, out: 0, up: [0, 0.5, 0.5, 0.5], lo: [0, 0.5, 0.5, 0.5] };
	const kh = M.masc ? 0.86 : 1;
	const kw = M.masc ? 0.98 : 1;
	const ac = (M.I[0] + M.O[0]) / 2 + (sp.x || 0) * mm;
	const yc = (M.hi + M.lo) / 2 + (sp.y || 0) * mm;
	const i0 = M.I[0];
	const o0 = M.O[0];
	const w = sp.w * mm * kw;
	const i1 = ac - w / 2 + 0.4 * mm;
	const o1 = i1 + w;
	const plain = !sp0;
	const up = lidOf(sp, 1);
	const lo = lidOf(sp, 0);
	const T = a => clamp((a - i0) / (o0 - i0));
	const sUp = 0.024;
	const sLo = 0.022;
	const fall = q => 1 - smooth(0, 1, q);
	return p => {
		const [a, y, z, s] = p;
		if (z < M.ez - 0.062 || y > M.ey + 0.055 || y < M.ey - 0.06) return p;
		const wz = smooth(M.ez - 0.062, M.ez - 0.03, z);
		const t = T(a);
		const side = a < i0 ? fall((i0 - a) / 0.02) : a > o0 ? fall((a - o0) / 0.024) : 1;
		if (!side) return p;
		const U0 = M.yU(clamp(a, i0, o0));
		const L0 = M.yL(clamp(a, i0, o0));
		const h = hand?.(s);
		const tu = h ? slide(t, h.top[0]) : t;
		const tl = h ? slide(t, h.low[0]) : t;
		const ends = h ? lerp(h.in[1], h.out[1], t) : 0;
		const U1 =
			(plain ? (tu === t ? U0 : M.yU(lerp(i0, o0, tu))) : yc + up(tu) * mm * kh) +
			(h ? (ends + h.top[1] * hump(t, clamp(0.5 + h.top[0], 0.2, 0.8))) * mm : 0);
		const L2 =
			(plain ? (tl === t ? L0 : M.yL(lerp(i0, o0, tl))) : yc + lo(tl) * mm * kh) +
			(h ? (ends + h.low[1] * hump(t, clamp(0.5 + h.low[0], 0.2, 0.8))) * mm : 0);
		const L1 = h ? min(U1 - 0.4 * mm, L2) : L2;
		let dy;
		let ky;
		if (y >= U0) {
			ky = fall((y - U0) / sUp);
			dy = U1 - U0;
		} else if (y <= L0) {
			ky = fall((L0 - y) / sLo);
			dy = L1 - L0;
		} else {
			ky = 1;
			dy = lerp(L1 - L0, U1 - U0, (y - L0) / (U0 - L0 || 1e-6));
		}
		const da = lerp(
			(plain ? 0 : i1 - i0) - (h ? h.in[0] * mm : 0),
			(plain ? 0 : o1 - o0) + (h ? h.out[0] * mm : 0),
			t,
		);
		const k = side * wz;
		const A = a + da * ky * k;
		const N = y + dy * ky * k;
		return [A, N, z + (M.Zs(A, N) - M.Zs(a, y)) * k * 0.92, s];
	};
}

function irisField(M, sp0, hand) {
	if (sp0?.R) {
		const { R, ...L } = sp0;
		const l = irisField(M, L, hand);
		const r = irisField(M, R, hand);
		return p => (p[3] < 0 ? r : l)(p);
	}
	if (sp0?.fill) {
		const [k = 1, dx = 0, dy = 0, tall = 1] = sp0.iris;
		const kh = M.masc ? 0.92 : 1;
		const cx = (M.I[0] + M.O[0]) / 2 + ((sp0.x || 0) + (sp0.fill > 1 ? dx : -2)) * mm;
		const cy =
			(M.hi + M.lo) / 2 + ((sp0.y || 0) + (sp0.fill > 1 ? dy : (sp0.up[0] + sp0.lo[0]) * 0.5 + dy)) * mm * kh;
		return ([a, y, z, s]) => {
			const h = hand?.(s)?.iris || [0, 0, 0, 0, 0];
			const g = 1 + h[0];
			const A = cx + h[1] * mm + (a - M.ex) * k * g * (1 + (h[3] || 0));
			const N = cy + h[2] * mm + (y - M.ey) * k * tall * kh * g * (1 + (h[4] || 0));
			return [A, N, z + M.Zs(A, N) - M.Zs(a, y), s];
		};
	}
	const sp = sp0 || { iris: [1], up: [0], lo: [0] };
	const [k = 1, dx = 0, dy = 0] = sp.iris;
	const kh = M.masc ? 0.92 : 1;
	const c = [(M.I[0] + M.O[0]) / 2 + (sp.x || 0) * mm, (M.hi + M.lo) / 2 + ((sp.y || 0) + dy) * mm * kh];
	const base = [M.ex, M.ey];
	const x0 = lerp(base[0], c[0], 0.8);
	const K = k * kh;
	const y0 = max(
		lerp(base[1] - (M.masc ? 2.5 : 0) * mm, c[1] + (sp.up[0] + sp.lo[0]) * 0.22 * mm, 0.8),
		(M.hi + M.lo) / 2 + ((sp.y || 0) + sp.up[0] * (M.masc ? 0.86 : 1) + 1.2 - 13.3 * K) * mm,
	);
	return ([a, y, z, s]) => {
		const h = hand?.(s);
		const g = h ? 1 + h.iris[0] : 1;
		const room = h
			? ((sp0 ? sp0.w * (M.masc ? 0.98 : 1) : (M.O[0] - M.I[0]) / mm) + h.in[0] + h.out[0]) /
				((M.O[0] - M.I[0]) / mm)
			: 1;
		const most = 1.28 * Math.max(0.6, room);
		const kl = M.masc ? 0.86 : 1;
		const U = h
			? (sp0 ? (sp.up[0] + (sp.y || 0)) * kl : (M.hi - (M.hi + M.lo) / 2) / mm) +
				h.top[1] +
				(h.in[1] + h.out[1]) / 2
			: 0;
		const D = h
			? (sp0 ? (sp.lo[0] + (sp.y || 0)) * kl : (M.lo - (M.hi + M.lo) / 2) / mm) +
				h.low[1] +
				(h.in[1] + h.out[1]) / 2
			: 0;
		const full = h ? Math.max(0.4, (U - D + 0.6) / (26.6 * (sp0 ? K : 1))) : 1;
		const ta = h ? Math.max(0, h.iris[4] / HAND.iris[4]) : 0;
		const gy = h
			? ta
				? lerp(Math.min(most * 1.32, g), Math.max(full, Math.min(most * 1.32, g)), ta)
				: Math.min(most * 1.32, g * (1 + h.iris[4]))
			: 1;
		const gx = h
			? Math.min(
					Math.max(most, gy * 0.94),
					Math.max(g, ta ? lerp(g, Math.min(gy * 0.84, most * 1.15), ta) : 0) * (1 + h.iris[3]),
				)
			: 1;
		const lift = ta ? lerp(0, (M.hi + M.lo) / 2 + ((U + D) / 2 + 0.5) * mm - (sp0 ? y0 : base[1]), ta) : 0;
		const bx = sp0 ? x0 : base[0];
		const by = (sp0 ? y0 : base[1]) + lift;
		const Kg = sp0 ? K : 1;
		const A = bx + s * dx * 0.5 * mm + (h ? h.iris[1] * mm : 0) + (a - base[0]) * (h ? Kg * gx : Kg);
		const N = by + (h ? h.iris[2] * mm : 0) + (y - base[1]) * (h ? Kg * gy : Kg);
		return [A, N, z + M.Zs(A, N) - M.Zs(a, y), s];
	};
}
const byEar = (v, zr) => (v < 0 ? v * lerp(0.38, 1, smooth(-0.08, -0.046, zr)) : v); // a head stays wide at the ears and narrows in front of them

const OUTLINE = { cheek: [7, 5], jaw: [11, 8], chin: [8, 11], fwd: [6] };
const STEPS = [-0.4, -0.2, 0, 0.12, 0.24, 0.34, 0.44, 0.54, 0.62, 0.7, 0.78, 0.85, 0.91, 0.96, 1];
export const shapeOf = ft => {
	const b = shape[ft?.shape];
	const p = ft?.pts?.face;
	if (!p) return b;
	const g = (k, i = 0) => (p[k]?.[i] || 0) * OUTLINE[k][i];
	const c = g('cheek');
	const j = g('jaw');
	const w = g('chin');
	const own = prof(
		b?.out || [
			[-0.4, 0],
			[1, 0],
		],
	);
	const add = prof([
		[-0.4, 0],
		[0, 0],
		[0.24, c * 0.5],
		[0.44, c],
		[0.62, c * 0.45 + j * 0.55],
		[0.78, j],
		[0.91, j * 0.42 + w * 0.6],
		[1, w],
	]);
	const rim = p.o
		? prof([
				[-0.4, 0],
				...[0.12, 0.3, 0.46, 0.62, 0.76, 0.88].map((t, i) => [t, (p.o[i] || 0) * 14]),
				[1, (p.o[5] || 0) * 5],
			])
		: () => 0;
	return {
		...b,
		out: STEPS.map(t => [t, own(t) + add(t) + rim(t)]),
		chin: (b?.chin || 0) - g('chin', 1),
		corner: (b?.corner || 0) + g('jaw', 1),
		puff: (b?.puff || 0) + g('cheek', 1),
		fwd: (b?.fwd || 0) + g('fwd'),
		hand: 1,
	};
};
function shapeField(M, sp, neck) {
	const out = prof(sp.out);
	const L = (sp.chin || 0) * mm;
	const F = (sp.fwd || 0) * mm;
	const C = (sp.corner || 0) * mm;
	const Q = (sp.puff || 0) * mm;
	const W = (sp.mouth || 0) * mm;
	const R = (sp.brow || 0) * mm;
	const km = M.masc ? 1.18 : 1;
	const kc = M.masc ? 1.3 : 1;
	return p => {
		const [a, y, z, s] = p;
		const t = (M.ey - y) / M.k;
		const zr = z - M.ez;
		if (t > 1.5 || t < -0.75 || zr < -0.1) return p;
		const back = smooth(-0.1, -0.068, zr);
		const down = 1 - smooth(1.02, 1.45, t);
		const top = smooth(-0.75, -0.35, t);
		const A0 = M.out(clamp(t, -0.5, 1));
		const q = a / A0;
		const g = lerp(smooth(0.22, 1, q), min(q, 1.25), smooth(0.72, 0.95, t));
		const front = smooth(-0.078, -0.03, zr);
		let A =
			a +
			byEar(out(clamp(t, -0.4, 1)), zr) *
				mm *
				km *
				g *
				back *
				down *
				top *
				(neck ? 1 - smooth(0, 0.016, M.seam(z) - y) : 1);
		let N = y;
		let Z = z;
		if (sp.hand && A < a * 0.38) A = a * 0.38;
		N -= (L * smooth(0.42, 1, t) + W * bump(t, 0.66, 0.3)) * kc * front * down;
		N -= C * bump(zr, -0.056, 0.024) * smooth(0.35, 0.75, t) * down * smooth(0.3, 0.8, q);
		Z += F * smooth(0.7, 0.97, t) * exp(-((a / 0.024) ** 2)) * smooth(-0.05, -0.01, zr) * down;
		Z -= C * 0.25 * bump(zr, -0.04, 0.022) * smooth(0.45, 0.8, t) * down * smooth(0.5, 1, q);
		if (Q) {
			const b = exp(-(((a - 0.047) / 0.024) ** 2) - ((t - 0.46) / 0.24) ** 2) * back;
			A += Q * 0.55 * b;
			Z += Q * 0.7 * b * front;
		}
		if (R)
			Z += R * exp(-(((t + 0.22) / 0.12) ** 2)) * smooth(-0.03, -0.01, zr) * (1 - smooth(0.03, 0.055, a));
		return [A, N, Z, s];
	};
}

// Closed lids: sag > 0 lifts the ends' middle into an arch, < 0 lets it hang
function sagField(M, k) {
	const ac = (M.I[0] + M.O[0]) / 2;
	const w = (M.O[0] - M.I[0]) / 2;
	const yc = M.lo + 0.004;
	return ([a, y, z, s]) => {
		const u = (a - ac) / w;
		const f = exp(-(((y - yc) / 0.013) ** 2)) * max(0, 1 - u * u * 0.72) * (z > M.ez - 0.05 ? 1 : 0);
		return [a, y + k * mm * f, z, s];
	};
}
// The ridge of the nose, set on the face as it would be without one
function noseField(M, sp) {
	const km = M.masc ? 1.14 : 1;
	const ty = M.tip[1];
	const R = prof(sp.s.map(([y, v]) => [-y, v]));
	const top = sp.s[0][0];
	const end = sp.s[sp.s.length - 1][0];
	const [w0, w1] = sp.w;
	const W = d => lerp(w1, w0, smooth(0, 22, d)) * km;
	const W2 = sp.wing;
	const N = (a, y) => {
		const d = (y - ty) / mm / km;
		const q = a / mm / W(d);
		let v = q < 1 && d < top && d > end ? R(-d) * (1 - 3 * q * q + 2 * q * q * q) : 0;
		if (W2) {
			const e = hypot((a / mm / km - W2[0]) / W2[2], (d - W2[1]) / (W2[2] * 1.1));
			v = max(v, v * 0.6 + W2[3] * exp(-e * e) * 1.5);
		}
		return v * km * mm;
	};
	return ([a, y, z, s]) => {
		if (z < M.ez + 0.002 || y > M.ey + 0.006 || y < ty - 0.022 || a > 0.024) return [a, y, z, s];
		const k =
			(1 - smooth(0.013, 0.021, a)) *
			smooth(ty - 0.021, ty - 0.0155, y) *
			(1 - smooth(M.ey - 0.008, M.ey + 0.004, y));
		return k ? [a, y, lerp(z, M.Zn(a, y) + N(a, y), k), s] : [a, y, z, s];
	};
}
function earField(M, sp) {
	const S = sp.size ?? 1;
	const yc = M.ey - 0.01;
	const H0 = 0.033;
	const zc = M.ez - 0.084;
	const ar = y => 0.0775 + (y - M.ey + 0.015) * 0.36;
	const [ro, ru, rb] = (sp.reach || [0, 0, 0]).map(v => v * mm);
	return ([a, y, z, s]) => {
		let o = a - ar(y);
		let h = (y - yc) / H0;
		let f = z - zc;
		let near = 9;
		for (const q of M.rim) near = min(near, hypot(a - q[0], y - q[1], z - q[2]));
		const hold = smooth(0.0005, 0.0135, near);
		const k = smooth(-0.001, 0.007, o);
		const df = clamp((M.ez - 0.071 - z) / 0.042);
		o *= lerp(1, (sp.flat ?? 1) * S, k);
		if (sp.turn) o += sp.turn * mm * df * k;
		h *= S;
		f *= lerp(1, S, 0.8);
		let N = yc + h * H0;
		const t = clamp((h / S - 0.02) / 0.98);
		const l = clamp((-h / S - 0.3) / 0.7);
		if (sp.point && t) {
			const q = t ** 1.55;
			f *= 1 - sp.point * t ** 1.2;
			N += ru * q;
			o = lerp(o, o * (1 - sp.point * 0.62 * t), 1) + ro * q;
			f -= rb * q;
		}
		if (sp.lobe && l) {
			N -= sp.lobe * mm * l ** 1.4;
			f *= 1 - 0.22 * l;
		}
		if (sp.round) {
			const r = hypot(h, f / 0.021);
			if (r > 1) {
				const c = lerp(1, 1 / r, 0.5);
				N = yc + h * c * H0;
				f *= c;
			}
		}
		return [
			lerp(a, ar(yc + clamp(h, -1.25, 1.1) * H0) + o, hold),
			lerp(y, N, hold),
			lerp(z, zc + f, hold),
			s,
		];
	};
}
// Lips that stand out, and a mouth that sits to one side
function lipField(M, o) {
	const w = M.mw * 1.7;
	return ([a, y, z, s]) => {
		const X = a * s;
		const k = exp(-((X / w) ** 2)) * exp(-(((y - M.my) / 0.0095) ** 2)) * (z > M.ez - 0.012 ? 1 : 0);
		if (k < 0.004) return [a, y, z, s];
		return [
			(X + (o.shift || 0) * mm * k) * s,
			y + (o.shift ? 0.0006 * k : 0),
			z + (o.pout || 0) * mm * k * exp(-((X / (M.mw * 1.05)) ** 2)),
			s,
		];
	};
}
const bumpField = (M, L) => p => {
	let [a, y, z, s] = p;
	const t = (M.ey - y) / M.k;
	const zr = z - M.ez;
	if (zr < -0.095 || t > 1.4 || t < -0.9) return p;
	const back = smooth(-0.095, -0.055, zr) * (zr < -0.012 ? smooth(0.001, 0.02, y - M.seam(z)) : 1);
	const down = 1 - smooth(1.0, 1.3, t);
	for (const [ca, ct, ra, rt, v] of L) {
		const e =
			exp(-(((p[0] / mm - ca) / ra) ** 2) - ((t - ct) / rt) ** 2) *
			back *
			down *
			v *
			mm *
			(v < 0 ? smooth(-0.08, -0.048, zr) : 1);
		const k = clamp(ca / 70);
		a += e * k * smooth(0, 0.02, p[0]);
		z += e * (1 - k * 0.55);
	}
	return [a, y, z, s];
};

// Hair keeps lying on the temples when they get wider or narrower
function hairField(M, sp) {
	const out = prof(sp.out);
	const km = M.masc ? 1.18 : 1;
	return ([a, y, z, s]) => {
		const t = (M.ey - y) / M.k;
		const zr = z - M.ez;
		const on = 1 - smooth(0.004, 0.014, a - M.out(clamp(t, -0.5, 1)));
		const k =
			smooth(-0.1, -0.068, zr) *
			smooth(-0.75, -0.35, t) *
			max(1 - smooth(0.05, 0.75, t), on * (1 - smooth(0.55, 1, t))) *
			smooth(0.03, 0.062, a);
		return [a + byEar(lerp(out(clamp(t, -0.4, 0.3)), out(clamp(t, -0.4, 1)), on), zr) * mm * km * k, y, z, s];
	};
}

// drawing
const spline = (P, n = 14) => {
	const o = [];
	for (let i = 0; i < P.length - 1; i++) {
		const A = P[max(0, i - 1)];
		const B = P[i];
		const C = P[i + 1];
		const D = P[min(P.length - 1, i + 2)];
		for (let j = 0; j < n; j++) {
			const t = j / n;
			const t2 = t * t;
			const t3 = t2 * t;
			o.push(
				B.map(
					(_, c) =>
						0.5 *
						(2 * B[c] +
							(C[c] - A[c]) * t +
							(2 * A[c] - 5 * B[c] + 4 * C[c] - D[c]) * t2 +
							(3 * B[c] - A[c] - 3 * C[c] + D[c]) * t3),
				),
			);
		}
	}
	o.push(P[P.length - 1]);
	return o;
};
// A brush stroke through [x, y, thickness], round at the ends
export const swell = (g, P, at = q => q) => {
	const L = spline(P);
	const l = [];
	const r = [];
	L.forEach((q, i) => {
		const a = L[max(0, i - 1)];
		const b = L[min(L.length - 1, i + 1)];
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const m = hypot(dx, dy) || 1;
		const w = max(0.05, q[2]) / 2;
		l.push(at([q[0] - (dy / m) * w, q[1] + (dx / m) * w]));
		r.push(at([q[0] + (dy / m) * w, q[1] - (dx / m) * w]));
	});
	g.beginPath();
	for (const q of l) g.lineTo(q[0], q[1]);
	for (const q of r.reverse()) g.lineTo(q[0], q[1]);
	g.closePath();
	g.fill();
};
let QUICK = 0;
const quick = [];
const pics = new Map();
const PATCH = { u0: 0.549, u1: 0.951, v0: 0.978, v1: 0.023, W: 58, H: 33 };
// The brow picture: white on nothing, coloured by the brow colour like the model's own
const strips = t => {
	t.flipY = false;
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 4;
};
const kept = (id, draw) => {
	if (QUICK) id = 'q|' + id;
	let t = pics.get(id);
	if (!t) {
		pics.set(id, (t = lend(draw, strips)));
		if (QUICK) {
			quick.push(id);
			while (quick.length > 9) {
				const o = quick.shift();
				pics.get(o)?.dispose();
				pics.delete(o);
			}
		}
	}
	return t;
};

const REST = {
	rest0: {
		l: [
			[
				[6, 12, 1.1],
				[17, 15.2, 2.9],
				[33, 16.6, 2.5],
				[54, 10.8, 0.2],
			],
		],
	},
	rest1: {
		l: [
			[
				[5, 12.4, 2.6],
				[20, 13.8, 3.6],
				[39, 14.6, 3.0],
				[56, 12.4, 0.2],
			],
		],
	},
};

const BROW = { in: [9, 11], top: [9, 11], out: [9, 11] };
const WIDE = [1.25, 1.35];
const MIDDLE = [29, 16.5];
export const browHand = p => {
	if (!p) return null;
	const one = q => {
		const g = k => [0, 1].map(i => (q?.[k]?.[i] || 0) * BROW[k][i]);
		const P = [g('in'), g('top'), g('out')];
		const m = [0, 1].map(i => (P[0][i] + P[1][i] + P[2][i]) / 3);
		return { m, d: P.map(v => [v[0] - m[0], v[1] - m[1]]), w: [q?.w?.[0] || 0, q?.w?.[1] || 0] };
	};
	const L = one(p);
	const R = p.R ? one(p.R) : L;
	if (![L, R].some(h => [...h.m, ...h.w, ...h.d.flat()].some(v => abs(v) > 1e-6))) return null;
	const h = s => (s < 0 ? R : L);
	h.id = JSON.stringify([L, R]);
	return h;
};

const BROWDOT = { in: [6, 12.4], top: [30, 16.5], out: [53, 11.5] };
export const browSpot = (p, s, k) => {
	const h = browHand(p)?.(s);
	const q = h ? browWarp(h)(BROWDOT[k]).map((v, i) => MIDDLE[i] + (v - MIDDLE[i]) / WIDE[i]) : BROWDOT[k];
	const u = PATCH.u0 + (q[0] / PATCH.W) * (PATCH.u1 - PATCH.u0);
	return [s > 0 ? u : 1 - u, PATCH.v0 - (q[1] / PATCH.H) * (PATCH.v0 - PATCH.v1)];
};
const browWarp = h => {
	const f = x => {
		const t = clamp((x - 6) / 46, -0.12, 1.12);
		return [(1 - t) * (1 - 2 * t), 4 * t * (1 - t), t * (2 * t - 1)];
	};
	return ([x, y]) => {
		const b = f(x);
		return [0, 1].map(i => [x, y][i] + b[0] * h.d[0][i] + b[1] * h.d[1][i] + b[2] * h.d[2][i]);
	};
};
const browThick = h => x =>
	max(0.12, (1 + h.w[0] * (h.w[0] > 0 ? 1.1 : 0.78)) * (1 + h.w[1] * 0.85 * (clamp((x - 6) / 46) * 2 - 1)));

const browShape = (P, k, th) => {
	const o = [];
	for (let i = 0; i < P.length; i++) {
		const a = P[i];
		const b = P[(i + 1) % P.length];
		for (let j = 0; j < 12; j++) o.push([lerp(a[0], b[0], j / 12), lerp(a[1], b[1], j / 12)]);
	}
	const mid = x => {
		let lo = 99;
		let hi = -99;
		for (let i = 0; i < P.length; i++) {
			const a = P[i];
			const b = P[(i + 1) % P.length];
			if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
			const y = lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
			lo = min(lo, y);
			hi = max(hi, y);
		}
		return lo > hi ? 14.5 : (lo + hi) / 2;
	};
	return o.map(([x, y]) => {
		const c = mid(x);
		return [x, 14.5 + (c + (y - c) * th(x) - 14.5) * k];
	});
};

const browPatch = (p, M, h) => {
	const T = (u, v) => [1, u, u * u, u ** 3, v, v * v, u * v, u * u * v, u * v * v];
	const n = p.n;
	const P = p.pos;
	const pos = P.slice();
	const uv = i => {
		const a = p.uv[i * 2];
		return [
			(((a < 0.5 ? 1 - a : a) - PATCH.u0) / (PATCH.u1 - PATCH.u0)) * 2 - 1,
			((PATCH.v0 - p.uv[i * 2 + 1]) / (PATCH.v0 - PATCH.v1)) * 2 - 1,
		];
	};
	const S = M.skin;
	const tri = [];
	for (let i = 0; i < S.idx.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map(k => S.idx[i + k] * 3);
		if (
			max(S.pos[a + 1], S.pos[b + 1], S.pos[c + 1]) < M.ey - 0.004 ||
			max(S.pos[a + 2], S.pos[b + 2], S.pos[c + 2]) < M.ez - 0.09
		)
			continue;
		tri.push([a, b, c]);
	}
	const zAt = (x, y) => {
		let z = -9;
		for (const [a, b, c] of tri) {
			const X = S.pos;
			const x1 = X[a] - x;
			const y1 = X[a + 1] - y;
			const x2 = X[b] - x;
			const y2 = X[b + 1] - y;
			const x3 = X[c] - x;
			const y3 = X[c + 1] - y;
			const u = x2 * y3 - x3 * y2;
			const v = x3 * y1 - x1 * y3;
			const w = x1 * y2 - x2 * y1;
			const t = u + v + w;
			if (!t || u * t < -1e-12 * abs(t) || v * t < -1e-12 * abs(t) || w * t < -1e-12 * abs(t)) continue;
			z = max(z, (u * X[a + 2] + v * X[b + 2] + w * X[c + 2]) / t);
		}
		return z;
	};
	for (const s of [-1, 1]) {
		const I = [];
		for (let i = 0; i < n; i++) if ((P[i * 3] - M.cx) * s > 0) I.push(i);
		if (!I.length) continue;
		const q = h(s);
		const fit = c =>
			plane(
				I.map(i => [...uv(i), c === 0 ? abs(P[i * 3] - M.cx) : P[i * 3 + c]]),
				T,
			);
		const F = [fit(0), fit(1)];
		const at = (K, u, v) => K(u, v);
		for (const i of I) {
			const [u, v] = uv(i);
			const g = (e, w, m, z) => ((m + (((e + 1) / 2) * w - m) * z) / w) * 2 - 1;
			const u2 = g(u, PATCH.W, MIDDLE[0], WIDE[0]);
			const v2 = g(v, PATCH.H, MIDDLE[1], WIDE[1]);
			const a0 = abs(P[i * 3] - M.cx);
			const y0 = P[i * 3 + 1];
			const a1 = max(0, a0 + at(F[0], u2, v2) - at(F[0], u, v) + q.m[0] * mm);
			const y1 = y0 + at(F[1], u2, v2) - at(F[1], u, v) + q.m[1] * mm;
			const zo = zAt(M.cx + s * a0, y0);
			const zn = zAt(M.cx + s * a1, y1);
			pos[i * 3] = M.cx + s * a1;
			pos[i * 3 + 1] = y1;
			pos[i * 3 + 2] =
				zo > -8 && zn > -8 ? P[i * 3 + 2] + zn - zo : P[i * 3 + 2] + M.Zf(a1, y1) - M.Zf(a0, y0);
		}
	}
	return { ...p, pos };
};
const browMap = (key, masc, hand) =>
	kept(key + masc + (hand ? hand.id : ''), () => {
		const sp = brows[key] || REST[key];
		const c = take(1024, 256);
		const g = c.getContext('2d');
		g.fillStyle = '#fff';
		const k = masc ? 1.22 : 1;
		for (const s of [0, 1]) {
			g.save();
			if (s) {
				g.translate(1024, 0);
				g.scale(-1, 1);
			}
			g.translate(PATCH.u0 * 1024, PATCH.v0 * 256);
			g.scale(((PATCH.u1 - PATCH.u0) * 1024) / PATCH.W, (-(PATCH.v0 - PATCH.v1) * 256) / PATCH.H);
			g.beginPath();
			g.rect(0, 0, PATCH.W, PATCH.H);
			g.clip();
			const h = hand && hand(s ? -1 : 1);
			const wp = h ? browWarp(h) : q => q;
			const th = h ? browThick(h) : () => 1;
			if (h) {
				g.translate(...MIDDLE);
				g.scale(1 / WIDE[0], 1 / WIDE[1]);
				g.translate(-MIDDLE[0], -MIDDLE[1]);
			}
			for (const l of sp.l || [])
				swell(
					g,
					l.map(([x, y, w]) => [x, y, w * k * th(x)]),
					wp,
				);
			if (sp.p) {
				g.beginPath();
				if (h) for (const q of browShape(sp.p, masc ? 1.1 : 1, th)) g.lineTo(...wp(q));
				else for (const [x, y] of sp.p) g.lineTo(x, 14.5 + (y - 14.5) * (masc ? 1.1 : 1));
				g.closePath();
				g.lineJoin = 'round';
				g.lineWidth = 1;
				g.strokeStyle = '#fff';
				g.fill();
				g.stroke();
			}
			for (const [x, y, a, b] of sp.o || []) {
				g.beginPath();
				const c = wp([x, y]);
				const t = th(x);
				g.ellipse(c[0], c[1], a * (h ? lerp(1, t, 0.6) : 1), b * t, 0.25, 0, PI * 2);
				g.fill();
			}
			if (sp.tuft)
				for (let i = 0; i < 6; i++) {
					const u = i / 5;
					const x = lerp(4, 38, u);
					const y = 12.5 + 3.8 * sin(PI * (0.12 + u * 0.72));
					const h = (4.6 - u * 1.2) * k;
					swell(
						g,
						[
							[x, y, 5],
							[x + 5, y + h * 0.72, 3.4],
							[x + 11, y + h * 1.06, 0.1],
						],
						wp,
					);
					if (i % 2)
						swell(
							g,
							[
								[x, y, 4],
								[x + 5, y - h * 0.66, 2.6],
								[x + 10, y - h * 0.92, 0.1],
							],
							wp,
						);
				}
			if (sp.cut) {
				g.globalCompositeOperation = 'destination-out';
				g.lineWidth = 3.4;
				for (const [a, b, d, e] of sp.cut) {
					g.beginPath();
					g.moveTo(...wp([a, b]));
					g.lineTo(...wp([d, e]));
					g.stroke();
				}
				g.globalCompositeOperation = 'source-over';
			}
			g.restore();
		}
		return c;
	});

const LID = 0.436;
const LAY = 0.0009;
const thinner = (p, names, skin, keep = 0.5) => {
	const E = [];
	for (let i = 0; i < p.n; i++) if (Math.abs(p.uv[i * 2 + 1] - LID) < 0.004) E.push(i);
	if (!E.length) return p.morphs;
	const mate = new Int32Array(p.n).fill(-1);
	const k = new Float32Array(p.n);
	for (let i = 0; i < p.n; i++) {
		const u = p.uv[i * 2];
		const v = p.uv[i * 2 + 1];
		if (v > LID - 0.006) continue;
		let best = 9;
		for (const e of E) {
			if (p.pos[e * 3] * p.pos[i * 3] < 0) continue;
			const d = Math.abs(p.uv[e * 2] - u);
			if (d < best) {
				best = d;
				mate[i] = e;
			}
		}
		const o = Math.abs(u - 0.5) * 2;
		k[i] = lerp(keep, 1, smooth(0.7, 0.84, o));
	}
	return p.morphs.map((d, n) => {
		if (!d || !/eye_(close|joy)(_[lr])?$/i.test(names[n] || '')) return d;
		const r = Float32Array.from(d);
		for (let i = 0; i < p.n; i++) {
			const e = mate[i];
			if (e < 0) continue;
			for (let c = 0; c < 3; c++) {
				const a = p.pos[e * 3 + c] + d[e * 3 + c];
				const b = p.pos[i * 3 + c] + d[i * 3 + c];
				r[i * 3 + c] = a + (b - a) * k[i] - p.pos[i * 3 + c];
			}
		}
		const g = skin?.morphs[n];
		if (!g) return r;
		const S = Float32Array.from(skin.pos, (v, i) => v + g[i]);
		const box = [9, -9, 9, -9];
		for (let i = 0; i < p.n; i++) {
			const x = p.pos[i * 3] + r[i * 3];
			const y = p.pos[i * 3 + 1] + r[i * 3 + 1];
			box[0] = min(box[0], x);
			box[1] = max(box[1], x);
			box[2] = min(box[2], y);
			box[3] = max(box[3], y);
		}
		const T = [];
		for (let i = 0; i < skin.idx.length; i += 3) {
			const [a, b, c] = [0, 1, 2].map(j => skin.idx[i + j] * 3);
			if (
				max(S[a], S[b], S[c]) < box[0] ||
				min(S[a], S[b], S[c]) > box[1] ||
				max(S[a + 1], S[b + 1], S[c + 1]) < box[2] ||
				min(S[a + 1], S[b + 1], S[c + 1]) > box[3]
			)
				continue;
			T.push([a, b, c]);
		}
		for (let i = 0; i < p.n; i++) {
			if (p.uv[i * 2 + 1] > LID + 0.006) continue;
			const x = p.pos[i * 3] + r[i * 3];
			const y = p.pos[i * 3 + 1] + r[i * 3 + 1];
			let z = -9;
			for (const [a, b, c] of T) {
				const x1 = S[a] - x;
				const y1 = S[a + 1] - y;
				const x2 = S[b] - x;
				const y2 = S[b + 1] - y;
				const x3 = S[c] - x;
				const y3 = S[c + 1] - y;
				const u = x2 * y3 - x3 * y2;
				const v = x3 * y1 - x1 * y3;
				const w = x1 * y2 - x2 * y1;
				const t = u + v + w;
				if (!t || u * t < 0 || v * t < 0 || w * t < 0) continue;
				z = max(z, (u * S[a + 2] + v * S[b + 2] + w * S[c + 2]) / t);
			}
			if (z > -8) r[i * 3 + 2] = max(r[i * 3 + 2], z + LAY - p.pos[i * 3 + 2]);
		}
		return r;
	});
};
// Which lines are drawn: the picked lashes, or else those the eye brings along
const lashKey = ft =>
	ft?.lashes && lashes[ft.lashes]
		? ft.lashes
		: eyeOf(ft)?.lash ||
			(ft?.eyes === 'own' && LINES['line-' + ft.eye?.line] ? 'line-' + ft.eye.line : ft?.lashes);
export const lashOf = (key, L, open = 0) => {
	if (!L) return null;
	const b = LINES[key] || LINES.full;
	const [th = 0, bias = 0] = L.up || [];
	const [len = 0, lift = 0] = L.flick || [];
	const [lo = 0, inn = 0] = L.low || [];
	const T = 2.3 ** th * (1 + 0.55 * Math.max(0, open));
	const r = v => Math.round(v * 100) / 100;
	const end = b.up[b.up.length - 1][0];
	const up = b.up.map(([x, w]) => {
		const u = clamp(x / end);
		return [x, r(Math.min(10.5, (u > 0.97 ? 0.2 : w) * T * (1 + bias * (u - 0.42) * 1.5)))];
	});
	const at = prof(up);
	const x0 = end * 0.8;
	const x1 = end * 0.93;
	const w0 = at(x0);
	const w1 = Math.max(1.1, at(x1));
	const tip = [
		r(clamp(end + 3.2 + 5.2 * len, end - 1, 48.5)),
		r(clamp(w1 * 0.55 + 2.6 + 6 * lift + 2.2 * Math.max(0, len), 0.3, 12.5)),
	];
	const wing =
		len <= -0.98
			? null
			: [
					[r(x0), r(w0 * 0.5), r(w0)],
					[r(x1), r(w1 * 0.52), r(w1 * 0.98)],
					[r(lerp(x1, tip[0], 0.55)), r(lerp(w1 * 0.54, tip[1], 0.42)), r(w1 * 0.62)],
					[tip[0], tip[1], 0.1],
				];
	const low =
		lo <= -0.98
			? []
			: (b.low.length ? b.low : LINES.full.low).map(([x, w], i, a) => [
					r(i === a.length - 1 ? x : Math.max(2, x - inn * 14 * (1 - i / (a.length - 1)))),
					r(Math.min(4, w * 2.6 ** lo)),
				]);
	return { ...b, up, low, wing: wing || undefined, hair: len <= -0.98 ? undefined : b.hair };
};
// Lid lines and lashes, drawn on the model's own strips so they follow every blink
const lashMap = (key, kind, masc, own) =>
	kept('lash' + key + kind + (masc ? 1 : 0) + (own ? JSON.stringify(own) : ''), () => {
		const sp = own || LINES[key];
		const c = take(1024, 256);
		const g = c.getContext('2d');
		const px = (0.362 * 1024) / 38;
		const k = masc ? (own ? 1.3 : 0.8) : 1;
		g.fillStyle = '#fff';
		for (const s of [0, 1]) {
			g.save();
			if (s) {
				g.translate(1024, 0);
				g.scale(-1, 1);
			}
			g.beginPath();
			g.rect(513, 0, 511, 256);
			g.clip();
			const part = (v, q, fn) => {
				g.save();
				g.translate(0.506 * 1024, v * 256);
				g.scale(px, q * 256);
				fn();
				g.restore();
			};
			// a solid line with a slightly softer rim, so it neither frays nor looks cut out
			const edge = (P, grow) => {
				if (P.length < 2) return;
				const f = prof(P);
				const a = P[0][0];
				const b = P[P.length - 1][0];
				g.beginPath();
				g.moveTo(a, 0);
				for (let i = 0; i <= 60; i++) {
					const x = lerp(a, b, i / 60);
					g.lineTo(x, f(x) * k + grow * min(1, f(x)));
				}
				g.lineTo(b, 0);
				g.closePath();
				g.fill();
			};
			const soft = fn => {
				g.globalAlpha = 0.38;
				fn(0.42);
				g.globalAlpha = 1;
				fn(0);
			};
			const lash = ([x, l, d, w]) => {
				const y = kind === 'lash' ? 1.4 : 0;
				g.beginPath();
				g.moveTo(x - w * 0.9, y);
				g.bezierCurveTo(x - w * 0.1, l * 0.22 + y, x + d * 0.55, l * 0.62, x + d, l);
				g.bezierCurveTo(x + d * 0.72 + w * 0.3, l * 0.6, x + w * 0.95, l * 0.26 + y, x + w, y);
				g.closePath();
				g.fill();
			};
			if (kind === 'line') {
				part(0.436, -0.0333, () => {
					g.beginPath();
					g.rect(-4, 0, 70, 14);
					g.clip();
					soft(q => {
						edge(sp.up, q);
						const W =
							sp.wing &&
							(masc && key === 'full'
								? sp.wing.slice(0, 3).map(([x, y, w], i) => [x, y - 0.3 * i, i === 2 ? 0.1 : w])
								: masc && !own
									? sp.wing.map(([x, y, w]) => [min(x, 35 + (x - 35) * 0.6), y * 0.85, w])
									: sp.wing);
						if (W)
							swell(
								g,
								W.map(([x, y, w]) => [x, y * k, w * k + q]),
							);
					});
					if (sp.crease) {
						const [h0, a, b, w, al] = sp.crease;
						const h = h0 * (masc ? 0.86 : 1);
						const at = t => lerp(a, b, t);
						g.globalAlpha = al;
						swell(g, [
							[at(0), h - 2.4, 0.1],
							[at(0.18), h - 0.7, w * 0.8],
							[at(0.45), h, w],
							[at(0.75), h, w],
							[at(1), h - 1.1, 0.1],
						]);
						g.globalAlpha = 1;
					}
				});
				part(0.482, 0.04, () => {
					g.beginPath();
					g.rect(-4, 0, 70, 12);
					g.clip();
					soft(q => edge(sp.low, q * 0.7));
					if (sp.under) sp.under.forEach(lash);
				});
			} else if (sp.hair && !(masc && key === 'full')) part(0.467, -0.028, () => sp.hair.forEach(lash));
			g.restore();
		}
		return c;
	});
// The base model's face picture has a smudge for the lid crease and a painted nose
const skins = new Map();
const plainSkin = base => {
	let t = skins.get(base);
	if (t) return t;
	const draw = () => {
		const W = 1024;
		const c = take(W);
		const g = c.getContext('2d');
		const q = take(256, 128);
		const h = q.getContext('2d');
		g.drawImage(base.image, 0, 0, W, W);
		for (const [x, y, rx, ry, dx, dy] of [
			[414, 498, 62, 34, -4, -52],
			[610, 498, 62, 34, 4, -52],
			[512, 684, 24, 42, -46, 0],
		]) {
			h.globalCompositeOperation = 'source-over';
			h.clearRect(0, 0, 256, 128);
			h.drawImage(
				base.image,
				((x + dx - rx) * base.image.width) / W,
				((y + dy - ry) * base.image.height) / W,
				(rx * 2 * base.image.width) / W,
				(ry * 2 * base.image.height) / W,
				0,
				0,
				256,
				128,
			);
			h.globalCompositeOperation = 'destination-in';
			h.save();
			h.translate(128, 64);
			h.scale(128, 64);
			const G = h.createRadialGradient(0, 0, 0, 0, 0, 1);
			G.addColorStop(0, '#000');
			G.addColorStop(0.62, '#000');
			G.addColorStop(1, 'rgba(0,0,0,0)');
			h.fillStyle = G;
			h.fillRect(-1, -1, 2, 2);
			h.restore();
			g.drawImage(q, x - rx, y - ry, rx * 2, ry * 2);
		}
		give(q);
		return c;
	};
	skins.set(
		base,
		(t = lend(draw, t => {
			t.flipY = false;
			t.colorSpace = THREE.SRGBColorSpace;
			t.wrapS = t.wrapT = THREE.RepeatWrapping;
			t.anisotropy = 4;
		})),
	);
	return t;
};
// The base model's lid strips came with brushed, frayed lines
const RESTFACE = [
	{
		nose: {
			s: [
				[27, 0],
				[17, 1.4],
				[10, 3.8],
				[5, 8.0],
				[2, 10.2],
				[-0.5, 10.6],
				[-3, 9.2],
				[-6.5, 4.2],
				[-10, 1.2],
				[-13, 0],
			],
			w: [4.4, 7.4],
		},
		fwd: [
			[46, 0],
			[57, 0.5],
			[65, 2.2],
			[73, 3.6],
			[80, 5.6],
			[87, 6.4],
			[92, 4],
		],
		wide: [22, 30],
	},
	{
		nose: {
			s: [
				[36, 0],
				[27, 2.4],
				[15, 7.0],
				[6, 11.4],
				[1.5, 13.2],
				[-1.5, 13.0],
				[-4.5, 10.6],
				[-8.5, 4.6],
				[-12.5, 1],
				[-15, 0],
			],
			w: [5.4, 8.6],
			wing: [5.2, -5, 3.2, 1.1],
		},
		fwd: [
			[44, 0],
			[52, 1],
			[58, 3.2],
			[66, 5],
			[74, 6],
			[84, 7.6],
			[93, 8.6],
			[100, 7.4],
			[105, 4],
			[109, 0.5],
		],
		wide: [28, 38],
		eye: Y('', 38.5, -1, 1, [10.4, 0.5, 0.42, 0.5], [-11, 0.5, 0.5, 0.5], [1], { y: -1.2 }),
	},
];
const fwdField = (M, T) => {
	const f = prof(T.fwd);
	return ([a, y, z, s]) => {
		const h = (M.ey - y) / mm;
		const zr = z - M.ez;
		if (h < T.fwd[0][0] || h > 125 || zr < -0.031) return [a, y, z, s]; // the edge towards the neck, 34 mm behind the eyes, stays where the neck is
		const w = lerp(T.wide[0], T.wide[1], smooth(60, 90, h)) * mm;
		return [a, y, z + f(h) * mm * smooth(-0.031, -0.006, zr) * exp(-((a / w) ** 2)), s];
	};
};
// Animal heads are shaped from the face as it was, so they keep that one
export const oldFace = {
	key: 'oldface',
	make: (J, B, list) => {
		for (const p of list)
			if (p.key === 'body') {
				const q = B.prims.find(q => q.name === p.name && q.n === p.n)?.old;
				if (q) Object.assign(p, q, { pos: q.pos.slice(), nor: q.nor.slice(), si: q.si.slice() });
			}
		return [];
	},
};

const teeth = (p, M) => {
	const pos = p.pos.slice();
	for (let i = 0; i < p.n; i++) {
		const u = p.uv[i * 2];
		const v = p.uv[i * 2 + 1];
		if (u > 0.37 || v > 0.49) continue;
		const e = i * 3 + 1;
		pos[e] = v < 0.247 ? max(pos[e], M.my + 1.6 * mm) : min(pos[e], M.my - 1.8 * mm);
		pos[e + 1] -= 2.2 * mm;
	}
	const back = p.pos.map((v, i) => v - pos[i]);
	return {
		...p,
		pos,
		morphs: p.morphs.map((d, k) =>
			/^mth_(a|i|u|e|o|joy|surprised)$/.test(M.names[k]) ? d.map((v, i) => v + back[i]) : d,
		),
	};
};
const cleaned = new WeakSet();
export function fineLines(B) {
	if (cleaned.has(B)) return B;
	cleaned.add(B);
	const M0 = measure(B);
	const masc = M0.masc;
	const T = RESTFACE[masc];
	const lids = T.eye && eyeField(M0, T.eye);
	const soft = T.eye && irisField(M0, T.eye);
	const fn = noseField(M0, T.nose);
	const fw = fwdField(M0, T);
	for (const p of B.prims) {
		if (!FACE.test(p.name) || /Body_00_SKIN/.test(p.name) || (p.n < 300 && /Face_00_SKIN/.test(p.name)))
			continue;
		const skin = /Face_00_SKIN/.test(p.name);
		const iris = IRISES.test(p.name);
		const pick = q => ({
			n: q.n,
			idx: q.idx,
			uv: q.uv,
			si: q.si,
			sw: q.sw,
			pos: q.pos,
			nor: q.nor,
			morphs: q.morphs,
		});
		if (iris) {
			if (soft) Object.assign(p, bend(p, M0, soft));
			continue;
		}
		const was = lids ? { ...pick(p), ...bend(p, M0, lids) } : pick(p);
		if (skin || /Mouth/.test(p.name)) {
			p.old = was;
			const q = skin ? refine(p, noseArea(M0), 1) : teeth(p, M0);
			Object.assign(p, pick(q), bend(q, M0, chain([lids, skin && fn, fw])));
		} else if (lids) Object.assign(p, bend(p, M0, lids, { keep: /Brow/.test(p.name) }));
	}
	{
		const arch = sagField(M0, 3.1);
		const cx = M0.cx;
		for (const p of B.prims) {
			if (!FACE.test(p.name) || IRISES.test(p.name) || /Body_00_SKIN|Brow|Mouth/.test(p.name)) continue;
			p.morphs = p.morphs.map((d, k) => {
				if (!/^eye_joy/.test(M0.names[k])) return d;
				const o = d.slice();
				const X = p.pos;
				for (let i = 0; i < p.n * 3; i += 3) {
					if (!d[i + 1]) continue;
					const q = arch([abs(X[i] + d[i] - cx), X[i + 1] + d[i + 1], X[i + 2] + d[i + 2], 1]);
					o[i + 1] = q[1] - X[i + 1];
				}
				return o;
			});
		}
	} // eyes closed in joy arch upwards
	seen.delete(B);
	B.fine = 1;
	for (const p of B.prims) {
		if (/Brow/.test(p.name)) p.map = browMap('rest' + masc, 0);
		if (/Face_00_SKIN/.test(p.name) && p.map?.image) p.map = plainSkin(p.map);
		if (/Eyeline/.test(p.name)) p.map = lashMap('full', 'line', masc);
		if (/Eyelash/.test(p.name)) p.map = lashMap('full', 'lash', masc);
	}
	return B;
}
// Splits the triangles in one area, so a bigger nose stays smooth
function refine(p, inside, times = 2) {
	let q = p;
	for (let r = 0; r < times; r++) {
		const I = q.idx;
		const on = Uint8Array.from({ length: q.n }, (_, i) =>
			inside(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]) ? 1 : 0,
		);
		const mid = new Map();
		const add = [];
		const o = [];
		const m = (a, b) => {
			if (!on[a] || !on[b]) return -1;
			const k = a < b ? a * 65536 + b : b * 65536 + a;
			let v = mid.get(k);
			if (v === undefined) {
				v = q.n + add.length;
				mid.set(k, v);
				add.push([a, b]);
			}
			return v;
		};
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, c] = [I[i], I[i + 1], I[i + 2]];
			const x = m(a, b);
			const y = m(b, c);
			const z = m(c, a);
			const n = (x >= 0) + (y >= 0) + (z >= 0);
			if (n === 3) o.push(a, x, z, x, b, y, z, y, c, x, y, z);
			else if (!n) o.push(a, b, c);
			else if (n === 1)
				x >= 0 ? o.push(a, x, c, x, b, c) : y >= 0 ? o.push(b, y, a, y, c, a) : o.push(c, z, b, z, a, b);
			else
				x < 0
					? o.push(c, z, y, z, a, b, z, b, y)
					: y < 0
						? o.push(a, x, z, x, b, c, x, c, z)
						: o.push(b, y, x, y, c, a, y, a, x);
		}
		const n = q.n + add.length;
		const grow = (A, s) => {
			const R = new A.constructor(n * s);
			R.set(A.subarray(0, q.n * s));
			add.forEach(([a, b], i) => {
				for (let c = 0; c < s; c++) R[(q.n + i) * s + c] = (A[a * s + c] + A[b * s + c]) / 2;
			});
			return R;
		};
		const copy = (A, s) => {
			const R = new A.constructor(n * s);
			R.set(A.subarray(0, q.n * s));
			add.forEach(([a], i) => {
				for (let c = 0; c < s; c++) R[(q.n + i) * s + c] = A[a * s + c];
			});
			return R;
		};
		q = {
			...q,
			n,
			idx: o,
			pos: grow(q.pos, 3),
			nor: grow(q.nor, 3),
			uv: grow(q.uv, 2),
			si: copy(q.si, 4),
			sw: copy(q.sw, 4),
			morphs: q.morphs.map(d => grow(d, 3)),
		};
	}
	return q;
}

const eyeArea = M => (x, y, z) => {
	const a = abs(x - M.cx);
	return a > M.I[0] - 0.01 && a < M.O[0] + 0.012 && y > M.lo - 0.01 && y < M.hi + 0.012 && z > M.ez - 0.045;
};
const artMap = () =>
	kept('eyeart', () => {
		const c = take(8, 64);
		const g = c.getContext('2d');
		const G = g.createLinearGradient(0, 64, 0, 0);
		G.addColorStop(0, '#ffffff');
		G.addColorStop(0.35, '#d8d0d4');
		G.addColorStop(1, '#a89ea6');
		g.fillStyle = G;
		g.fillRect(0, 0, 8, 64);
		return c;
	});
function eyeArt(M, sp0, on, F, hand, own, shade) {
	const zs = skinAt(M, F, M.ey - 0.035, M.ey + 0.05);
	const NA = 20;
	const pos = [];
	const uv = [];
	const idx = [];
	const tie = [];
	const [th = 0] = own?.up || [];
	const [len = 0, lift = 0] = own?.flick || [];
	const [lw = 0] = own?.low || [];
	const V = [[], []];
	for (let i = 0; i < F.n; i++) {
		const x = F.pos[i * 3] - M.cx;
		if (F.pos[i * 3 + 2] > M.ez - 0.05 && abs(F.pos[i * 3 + 1] - M.ey) < 0.06 && abs(x) > 0.004)
			V[x > 0 ? 0 : 1].push([F.pos[i * 3], F.pos[i * 3 + 1], F.pos[i * 3 + 2], i]);
	}
	const top = (L, x, y) => {
		let w = 1e-9;
		let q = 0;
		for (const v of L) {
			const d = (v[0] - x) ** 2 + (v[1] - y) ** 2;
			if (d > 0.0004) continue;
			const k = exp(-d / 0.000016 + (v[2] - M.ez) * 200);
			w += k;
			q += k * v[2];
		}
		return w > 2e-9 ? q / w : M.ez;
	};
	for (const s of [1, -1]) {
		const sp = s < 0 && sp0.R ? sp0.R : sp0;
		const art = sp.art;
		const L = V[s > 0 ? 0 : 1];
		const kh = M.masc ? 0.86 : 1;
		const kw = M.masc ? 0.98 : 1;
		const h = hand?.(s);
		const up = lidOf(sp, 1);
		const lo = lidOf(sp, 0);
		const w = sp.w * mm * kw;
		const ac = (M.I[0] + M.O[0]) / 2 + (sp.x || 0) * mm;
		const i1 = ac - w / 2 + 0.4 * mm;
		const yc = (M.hi + M.lo) / 2 + (sp.y || 0) * mm;
		const i2 = i1 - (h ? h.in[0] * mm : 0);
		const o2 = i1 + w + (h ? h.out[0] * mm : 0);
		const ends = t => (h ? lerp(h.in[1], h.out[1], t) : 0);
		const U1 = t =>
			yc +
			up(h ? slide(t, h.top[0]) : t) * mm * kh +
			(h ? (ends(t) + h.top[1] * hump(t, clamp(0.5 + h.top[0], 0.2, 0.8))) * mm : 0);
		const L1 = t =>
			min(
				U1(t) - 0.4 * mm,
				yc +
					lo(h ? slide(t, h.low[0]) : t) * mm * kh +
					(h ? (ends(t) + h.low[1] * hump(t, clamp(0.5 + h.low[0], 0.2, 0.8))) * mm : 0),
			);
		const u0 = poly(art.U);
		const l0 = poly(art.L);
		const W0 = art.w;
		const spot = (t, y) => {
			const a = lerp(i2, o2, t);
			const q = on([a, y, M.Zs(a, y), s]);
			return [M.cx + s * q[0], q[1]];
		};
		const near = f =>
			Array.from({ length: NA + 1 }, (_, i) => {
				const t = i / NA;
				const [x, y] = spot(t, f(t));
				const b = [];
				for (const v of L) {
					const d = (v[0] - x) ** 2 + (v[1] - y) ** 2;
					if (b.length < 4) {
						b.push([d, v[3]]);
						b.sort((m, n) => m[0] - n[0]);
					} else if (d < b[3][0]) {
						b[3] = [d, v[3]];
						b.sort((m, n) => m[0] - n[0]);
					}
				}
				let c = 0;
				for (const e of b) c += e[0] = 1 / (e[0] + 2e-7);
				for (const e of b) e[0] /= c;
				return b;
			});
		const hang = [near(U1), near(L1)];
		for (const [tag, P] of shade
			? [
					[
						's',
						Array.from({ length: 17 }, (_, i) => {
							const t = i / 16;
							const u = u0(t);
							const d = max(0, u - l0(t));
							return [(t - 0.5) * W0, u - d * 0.25 * smooth(0, 0.1, t) * smooth(1, 0.92, t) - 0.05, u + 0.3];
						}).flat(),
					],
				]
			: art.S) {
			const C = [];
			for (let i = 0; i < P.length; i += 3) {
				if (i) {
					const n = Math.ceil((P[i] - P[i - 3]) / 1.1);
					for (let j = 1; j < n; j++) C.push([0, 1, 2].map(c => lerp(P[i - 3 + c], P[i + c], j / n)));
				}
				C.push([P[i], P[i + 1], P[i + 2]]);
			}
			const o = pos.length / 3;
			C.forEach(([x, b, t]) => {
				const u = clamp(x / W0 + 0.5);
				const past = max(0, x - W0 / 2);
				const X = (x + past * len * 0.8) / W0 + 0.5;
				const mid = (b + t) / 2;
				const low =
					(tag === 'l' && abs(mid - l0(u)) < abs(mid - u0(u))) ||
					(tag !== 'f' && x > W0 / 2 && mid < (u0(1) + l0(1)) / 2 - 1);
				let B = b;
				let T = t;
				if (tag === 'u' && !low) {
					const g = u0(u);
					T = g + (t - g) * (t > g ? 2.3 ** th : 1);
					if (b > g + 0.6) B = g + (b - g) * 2.3 ** th;
					B -= 0.35;
				} else if (low) {
					const g = l0(u);
					B = g + (b - g) * 2.6 ** lw;
				}
				const add = past * lift * 0.5;
				for (const v of [0, 0.5, 1]) {
					const y0 = lerp(B, T, v) + add;
					const y = low ? L1(u) + ((y0 - l0(u)) / art.k) * kh * mm : U1(u) + ((y0 - u0(u)) / art.k) * kh * mm;
					const a = lerp(i2, o2, clamp(X)) + (X - clamp(X)) * w;
					const q = on([a, y, M.Zs(a, y), s]);
					const px = M.cx + s * q[0];
					const z1 = zs(px, q[1]);
					const z2 = top(L, px, q[1]);
					pos.push(
						px,
						q[1],
						(z1 > -8 && tag !== 's' ? max(z1, z2 - 0.0015) : z2) +
							(tag === 's' ? 0.3 : tag === 'f' ? 0.45 : 0.95) * mm,
					);
					uv.push(0.5, tag === 'f' ? 0.5 : v);
					tie.push([
						hang[low ? 1 : 0],
						clamp(u) * NA,
						tag === 'f' ? 0 : low ? 0 : tag === 's' ? min(0, y - U1(u)) : y - U1(u),
						U1(u) - L1(u),
						tag === 'f',
					]);
				}
			});
			for (let i = 0; i + 1 < C.length; i++)
				for (let v = 0; v < 2; v++) {
					const a = o + i * 3 + v;
					const b = a + 3;
					idx.push(...(s > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1]));
				}
		}
	}
	const n = pos.length / 3;
	const zero = new Float32Array(n * 3);
	const nor = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) nor[i * 3 + 2] = 1;
	const morphs = F.morphs.map((d, k) => {
		const shut = /^eye_(close|joy)(_[lr])?$/i.test(M.names[k] || '');
		const o = new Float32Array(n * 3);
		let any = 0;
		for (let i = 0; i < n; i++) {
			const [A, f, high, open] = tie[i];
			const j = min(NA - 1, Math.floor(f));
			const e = f - j;
			for (let c = 0; c < 3; c++) {
				let v = 0;
				for (const [w, q] of A[j]) v += d[q * 3 + c] * w * (1 - e);
				for (const [w, q] of A[j + 1]) v += d[q * 3 + c] * w * e;
				o[i * 3 + c] = v;
				if (v) any = 1;
			}
			if (shut && high)
				o[i * 3 + 1] -= high * (high < 0 ? 1.05 : 0.45) * clamp(-o[i * 3 + 1] / max(0.003, open * 0.6));
		}
		if (shut)
			for (let i = 0; i < n; i++)
				if (tie[i][4]) {
					const c = i - (i % 3) + 1;
					const k = clamp(-o[c * 3 + 1] / max(0.003, tie[i][3] * 0.5));
					if (i !== c) for (let x = 0; x < 3; x++) o[i * 3 + x] += (pos[c * 3 + x] - pos[i * 3 + x]) * k;
				}
		/* folds go when the lid closes */ return any ? o : zero;
	});
	return {
		name: shade ? 'feat_FaceEyeshade_FACE' : 'feat_FaceEyelineArt_FACE',
		key: 'body',
		kind: 'flat',
		alpha: shade ? 'BLEND' : 'OPAQUE',
		map: shade
			? kept('eyeshade', () => {
					const c = take(4, 4);
					const g = c.getContext('2d');
					g.fillStyle = 'rgba(70,60,84,.46)';
					g.fillRect(0, 0, 4, 4);
					return c;
				})
			: artMap(),
		n,
		pos: Float32Array.from(pos),
		nor,
		uv: Float32Array.from(uv),
		idx,
		si: new Uint16Array(n * 4),
		sw: Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)),
		ids: [H('C_Head')],
		morphs,
	};
}
// Height of the finished skin at a place seen from the front
const skinAt = (M, F, y0, y1) => {
	const T = [];
	const P = F.pos;
	const I = F.idx;
	for (let i = 0; i < I.length; i += 3) {
		const a = I[i] * 3;
		const b = I[i + 1] * 3;
		const c = I[i + 2] * 3;
		if (
			max(P[a + 1], P[b + 1], P[c + 1]) < y0 ||
			min(P[a + 1], P[b + 1], P[c + 1]) > y1 ||
			max(P[a + 2], P[b + 2], P[c + 2]) < M.ez - 0.06
		)
			continue;
		T.push([a, b, c, min(P[a], P[b], P[c]), max(P[a], P[b], P[c])]);
	}
	return (x, y) => {
		let z = -9;
		for (const [a, b, c, lo, hi] of T) {
			if (x < lo || x > hi) continue;
			const x1 = P[a] - x;
			const y1 = P[a + 1] - y;
			const x2 = P[b] - x;
			const y2 = P[b + 1] - y;
			const x3 = P[c] - x;
			const y3 = P[c + 1] - y;
			const u = x2 * y3 - x3 * y2;
			const v = x3 * y1 - x1 * y3;
			const w = x1 * y2 - x2 * y1;
			const t = u + v + w;
			if (!t || u * t < 0 || v * t < 0 || w * t < 0) continue;
			z = max(z, (u * P[a + 2] + v * P[b + 2] + w * P[c + 2]) / t);
		}
		return z;
	};
};
function browArt(M, art, sp, on, F, own, h2) {
	const zs = skinAt(M, F, M.ey + 0.005, M.ey + 0.09);
	const pos = [];
	const uv = [];
	const idx = [];
	const tie = [];
	const face = [];
	const C = [];
	const kh = M.masc ? 0.93 : 1;
	for (let i = 0; i < art.length; i += 3) {
		if (i) {
			const n = Math.ceil((art[i] - art[i - 3]) / 1.4);
			for (let j = 1; j < n; j++) C.push([0, 1, 2].map(c => lerp(art[i - 3 + c], art[i + c], j / n)));
		}
		C.push([art[i], art[i + 1], art[i + 2]]);
	}
	const x0 = art[0];
	const x1 = art[art.length - 3];
	for (const s of [1, -1]) {
		const e = s < 0 && sp?.R ? sp.R : sp;
		const hh = h2?.(s);
		const ac = (M.I[0] + M.O[0]) / 2 + ((e?.x || 0) + 0.4) * mm;
		const yc = (M.hi + M.lo) / 2 + (e?.y || 0) * mm;
		const V = [];
		const Q = [];
		const o = pos.length / 3;
		for (let i = 0; i < F.n; i++)
			if (
				F.pos[i * 3] > M.cx === s > 0 &&
				F.pos[i * 3 + 2] > M.ez - 0.055 &&
				F.pos[i * 3 + 1] > M.ey - 0.01 &&
				F.pos[i * 3 + 1] < M.ey + 0.085
			)
				V.push([F.pos[i * 3], F.pos[i * 3 + 1], F.pos[i * 3 + 2], i]);
		for (let i = 0; i < own.n; i++)
			if (own.pos[i * 3] > M.cx === s > 0) Q.push([own.pos[i * 3], own.pos[i * 3 + 1], i]);
		C.forEach(([x, b, t]) => {
			const u = (x - x0) / (x1 - x0);
			const w = hh ? [(1 - u) * (1 - 2 * u), 4 * u * (1 - u), u * (2 * u - 1)] : null;
			const dx = w ? hh.m[0] + w[0] * hh.d[0][0] + w[1] * hh.d[1][0] + w[2] * hh.d[2][0] : 0;
			const dy = w ? hh.m[1] + w[0] * hh.d[0][1] + w[1] * hh.d[1][1] + w[2] * hh.d[2][1] : 0;
			const th = hh
				? max(0.12, (1 + hh.w[0] * (hh.w[0] > 0 ? 1.1 : 0.78)) * (1 + hh.w[1] * 0.85 * (u * 2 - 1)))
				: 1;
			const c = (b + t) / 2;
			for (const v of [0, 0.5, 1]) {
				const a = max(0.001, ac + (x + dx) * mm);
				const y = yc + (c + (lerp(b, t, v) - c) * th + dy) * kh * mm;
				const q = on([a, y, M.Zf(a, y), s]);
				const px = M.cx + s * q[0];
				let k = 1e-12;
				let z = 0;
				for (const p of V) {
					const d = (p[0] - px) ** 2 + (p[1] - q[1]) ** 2;
					if (d > 0.0006) continue;
					const e = exp(-d / 0.00002 + (p[2] - M.ez) * 60);
					k += e;
					z += e * p[2];
				}
				pos.push(px, q[1], (zs(px, q[1]) > -8 ? zs(px, q[1]) : k > 2e-12 ? z / k : q[2]) + 2.0 * mm);
				uv.push(0.5, 0.35 + v * 0.3);
				let nb = 9;
				let ni = 0;
				for (const p of Q) {
					const d = (p[0] - px) ** 2 + (p[1] - q[1]) ** 2;
					if (d < nb) {
						nb = d;
						ni = p[2];
					}
				}
				const l = [];
				for (const p of Q) {
					const d = (p[0] - px) ** 2 + (p[1] - q[1]) ** 2;
					if (d < nb + 0.00012) l.push([1 / (d + 4e-6), p[2]]);
				}
				const m = l.reduce((g, e) => g + e[0], 0) || 1;
				{
					const b = [];
					for (const p of V) {
						const d = (p[0] - px) ** 2 + (p[1] - q[1]) ** 2;
						if (b.length < 3) {
							b.push([d, p[3]]);
							b.sort((a, c) => a[0] - c[0]);
						} else if (d < b[2][0]) {
							b[2] = [d, p[3]];
							b.sort((a, c) => a[0] - c[0]);
						}
					}
					let t = 0;
					for (const e of b) t += e[0] = 1 / (e[0] + 2e-7);
					face.push(b.map(([w, i]) => [w / t, i]));
				}
				tie.push(l.length ? l.map(([g, i]) => [g / m, i]) : [[1, ni]]);
			}
		});
		for (let i = 0; i + 1 < C.length; i++)
			for (let v = 0; v < 2; v++) {
				const a = o + i * 3 + v;
				const b = a + 3;
				idx.push(...(s > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1]));
			}
	}
	const n = pos.length / 3;
	const nor = new Float32Array(n * 3);
	const zero = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) nor[i * 3 + 2] = 1;
	const morphs = own.morphs.map((d, k) => {
		const sk = F.morphs[k];
		const o = new Float32Array(n * 3);
		let any = 0;
		for (let i = 0; i < n; i++)
			for (const [w, q] of tie[i])
				for (let c = 0; c < 3; c++) {
					const v = d[q * 3 + c] * w;
					if (v) {
						any = 1;
						o[i * 3 + c] += v;
					}
				}
		if (sk)
			for (let i = 0; i < n; i++) {
				let z = 0;
				for (const [w, q] of face[i]) z += sk[q * 3 + 2] * w;
				if (z > o[i * 3 + 2]) {
					o[i * 3 + 2] = z;
					any = 1;
				}
			}
		/* never under the skin when the forehead moves */ return any ? o : zero;
	});
	return {
		name: 'feat_FaceBrowArt_FACE',
		key: 'body',
		kind: 'flat',
		alpha: 'OPAQUE',
		map: artMap(),
		n,
		pos: Float32Array.from(pos),
		nor,
		uv: Float32Array.from(uv),
		idx,
		si: new Uint16Array(n * 4),
		sw: Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)),
		ids: [H('C_Head')],
		morphs,
	};
}
// Dot eyes sit on the shut lids and squash, arch or grow with the expressions
const POSE = {
	eye_close: (u, v) => [u * 1.12, v * 0.1 - 0.1],
	eye_joy: (u, v) => [u * 1.25, v * 0.16 + (0.5 - u * u) * 0.62],
	eye_fun: (u, v) => [u * 1.04, v * 0.84],
	eye_sorrow: (u, v) => [u, v * 0.84 - u * 0.16],
	eye_angry: (u, v) => [u, min(v, 0.62 + u * 0.3) * 0.92],
	eye_surprised: (u, v) => [u * 1.12, v * 1.14],
	eye_spread: (u, v) => [u * 1.1, v * 1.12],
};
function dotEyes(M, sp, f, F) {
	const V = [];
	for (let i = 0; i < F.n; i++)
		if (F.pos[i * 3] > M.cx && F.pos[i * 3 + 2] > M.ez - 0.035 && abs(F.pos[i * 3 + 1] - M.ey) < 0.045)
			V.push([F.pos[i * 3], F.pos[i * 3 + 1], F.pos[i * 3 + 2]]);
	const top = (x, y) => {
		x = M.cx + abs(x - M.cx);
		let w = 1e-9;
		let s = 0;
		for (const v of V) {
			const k = exp(-((v[0] - x) ** 2 + (v[1] - y) ** 2) / 0.00003 + (v[2] - M.ez) * 260);
			w += k;
			s += k * v[2];
		}
		return s / w;
	};
	const [rw, rh] = sp.dot;
	const km = M.masc ? 0.9 : 1;
	const ac = (M.I[0] + M.O[0]) / 2 - 0.003;
	const yc = (M.hi + M.lo) / 2 - 0.001;
	const R = 4;
	const S = 28;
	const out = [];
	const disc = (name, w, h, cx, cy, lift, iris) => {
		const pos = [];
		const uv = [];
		const idx = [];
		const UV = [];
		const si = [];
		const sw = [];
		const up = [];
		const side = [];
		for (const s of [1, -1]) {
			const o = pos.length / 3;
			const put = (u, v) => {
				UV.push([u, v]);
				side.push(s);
			};
			put(0, 0);
			for (let r = 1; r <= R; r++)
				for (let i = 0; i < S; i++) put((cos((i / S) * PI * 2) * r) / R, (sin((i / S) * PI * 2) * r) / R);
			const at = (r, i) => (r ? o + 1 + (r - 1) * S + ((i + S) % S) : o);
			for (let r = 0; r < R; r++)
				for (let i = 0; i < S; i++) {
					const a = at(r, i);
					const b = at(r + 1, i);
					const c = at(r + 1, i + 1);
					const d = at(r, i + 1);
					const t = r ? [a, b, c, a, c, d] : [a, b, c];
					if (s < 0) for (let k = 0; k < t.length; k += 3) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]];
					idx.push(...t);
				}
			for (let k = o; k < UV.length; k++) pos.push(0, 0, 0);
		}
		const n = UV.length;
		const place = (i, u, v) => {
			const s = side[i];
			const A = ac + (cx + u * w) * s * mm * km;
			const y = yc + (cy + v * h) * mm * km;
			const q = f([A, y, M.Zs(A, y), s]);
			const x = M.cx + s * q[0];
			return [x, q[1], top(x, q[1]) + (lift + 0.5 * (1 - u * u - v * v)) * mm];
		};
		const P = new Float32Array(n * 3);
		const N = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			P.set(place(i, ...UV[i]), i * 3);
			N[i * 3 + 2] = 1;
			const [u, v] = UV[i];
			if (iris) uv.push((side[i] > 0 ? 0.75 : 0.25) + u * 0.108, 0.5 - v * 0.242);
			else uv.push(0, 0);
			si.push(0, side[i] > 0 ? 1 : 2, 0, 0);
			sw.push(0.72, 0.28, 0, 0);
		}
		const morphs = M.names.map(nm => {
			const d = new Float32Array(n * 3);
			const m = /^(eye_\w+?)(_l|_r)?$/.exec(nm);
			const g = m && POSE[m[1]];
			if (!g) return d;
			for (let i = 0; i < n; i++) {
				if (m[2] && (m[2] === '_l') !== side[i] > 0) continue;
				const q = place(i, ...g(...UV[i]));
				for (let c = 0; c < 3; c++) d[i * 3 + c] = q[c] - P[i * 3 + c];
			}
			return d;
		});
		return {
			name,
			key: 'body',
			kind: 'flat',
			alpha: 'OPAQUE',
			map: null,
			n,
			pos: P,
			nor: N,
			uv: Float32Array.from(uv),
			idx,
			si: Uint16Array.from(si),
			sw: Float32Array.from(sw),
			ids: [H('C_Head'), 'J_Adj_L_FaceEye', 'J_Adj_R_FaceEye'],
			morphs,
		};
	};
	if (sp.iris) out.push(disc('feat_EyeIrisDot_EYE', rw, rh, 0, 0, 1.7, 1));
	else {
		out.push(disc('feat_FaceEyelineDot_FACE', rw, rh, 0, 0, 1.7));
		if (sp.shine) out.push(disc('feat_EyeWhiteDot_EYE', rw * 0.32, rh * 0.28, -rw * 0.3, rh * 0.4, 2.7));
	}
	return out;
}
// A small tongue on the lower lip
function tongue(list, O, M, F) {
	const p = list.find(q => q.key === 'body' && /FaceMouth/.test(q.name));
	if (!p) return;
	const id = p.name + p.n;
	const o = (O[id] ||= { pos: p.pos, nor: p.nor, morphs: p.morphs });
	const W = 6.2 * mm;
	const L = 10.5 * mm;
	const nu = 8;
	const nv = 7;
	const x0 = M.cx + 3 * mm;
	const X = [];
	const T = [];
	const I = [];
	let bi = 0;
	let bd = 9;
	for (const i of M.lipI) {
		const d = abs(F.pos[i * 3] - x0) + (F.pos[i * 3 + 1] > M.my + 0.5 * mm ? 0.001 : 0);
		if (d < bd) {
			bd = d;
			bi = i;
		}
	}
	const b = [F.pos[bi * 3], F.pos[bi * 3 + 1], F.pos[bi * 3 + 2]];
	const y0 = b[1] + 0.8 * mm;
	for (let j = 0; j <= nv; j++)
		for (let i = 0; i <= nu; i++) {
			const v = j / nv;
			const u = (i / nu) * 2 - 1;
			const w = W * sqrt(max(0, 1 - max(0, (v - 0.52) / 0.48) ** 2));
			const drop = v * L;
			X.push(
				x0 + u * w,
				y0 - drop,
				b[2] - 1.0 * mm + 5.6 * mm * smooth(0, 0.35, v) - 1.2 * mm * v - 1.2 * mm * u * u,
			);
			T.push(0.715 - (abs(u) < 0.13 ? 0.055 * (1 - v) : 0), 0.33);
		}
	for (let j = 0; j < nv; j++)
		for (let i = 0; i < nu; i++) {
			const a = p.n + j * (nu + 1) + i;
			const c = a + nu + 1;
			I.push(a, c, a + 1, a + 1, c, c + 1);
		}
	const m = X.length / 3;
	const n = p.n + m;
	const add = (A, s, fn) => {
		const R = new A.constructor(n * s);
		R.set(A.subarray(0, p.n * s));
		for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) R[(p.n + i) * s + c] = fn(i, c);
		return R;
	};
	Object.assign(o, {
		n,
		idx: [...p.idx, ...I],
		pos: add(o.pos, 3, (i, c) => X[i * 3 + c]),
		nor: add(o.nor, 3, (i, c) => (c === 2 ? 1 : 0)),
		uv: add(p.uv, 2, (i, c) => T[i * 2 + c]),
		si: add(p.si, 4, () => p.si[0]),
		sw: add(p.sw, 4, (i, c) => (c ? 0 : 1)),
		morphs: o.morphs.map((d, k) => add(d, 3, (i, c) => F.morphs[k][bi * 3 + c])),
	});
}

function ground(M, F) {
	const az = M.ez - 0.08;
	const V = [];
	const bins = [];
	for (let i = 0; i < F.n; i++) {
		const x = F.pos[i * 3] - M.cx;
		const y = F.pos[i * 3 + 1];
		const z = F.pos[i * 3 + 2] - az;
		if (z < -0.012 || y > M.ey + 0.03) continue;
		const t = Math.atan2(abs(x), z);
		const r = hypot(x, z);
		if (F.nor[i * 3 + 1] > -0.86) V.push([t, y, r]);
		if (F.nor[i * 3 + 1] > -0.8 && F.nor[i * 3 + 1] < 0.8) {
			const b = Math.round(t / 0.13);
			bins[b] = min(bins[b] ?? 9, y);
		}
	}
	let q = bins.length;
	while (q--) if (bins[q] === undefined) bins[q] = bins[q + 1] ?? M.ey - 0.05;
	for (let b = 1; b < bins.length; b++) bins[b] = max(bins[b], bins[b - 1] - 0.001);
	const S = bins.map((v, i) => (v * 2 + (bins[i - 1] ?? v) + (bins[i + 1] ?? v)) / 4);
	const jaw = t => {
		const f = clamp(abs(t) / 0.13, 0, S.length - 1.001);
		const i = Math.floor(f);
		return lerp(S[i], S[i + 1], f - i);
	};
	const R = (t, y) => {
		t = abs(t);
		let w = 1e-9;
		let s = 0;
		for (const v of V) {
			const d = ((v[0] - t) * 0.085) ** 2 + (v[1] - y) ** 2;
			if (d > 0.0009) continue;
			const k = exp(-d / 0.00005 + (v[2] - 0.085) * 90);
			w += k;
			s += k * v[2];
		}
		return w > 1e-8 ? s / w : 0.085;
	};
	const land = (t, y, lift) => {
		const q = R(t, max(y, jaw(t) + 0.003)) + lift + 0.0008;
		return [M.cx + sin(t) * q, y, az + cos(t) * q];
	};
	const front = (x, y, lift) => {
		let t = x / 0.1;
		for (let i = 0; i < 4; i++) t = Math.asin(clamp(x / R(t, y), -0.98, 0.98));
		return land(t, y, lift);
	};
	return { jaw, land, front, R, az };
}
// Hair pieces take the expression shapes of the skin they grow from. up: only from above the mouth
function follow(p, F, M, up, lite) {
	const X = F.pos;
	const Q = [];
	for (let i = 0; i < F.n; i++)
		if (X[i * 3 + 2] > M.ez - 0.085 && X[i * 3 + 1] < M.ey - 0.012 && (!up || X[i * 3 + 1] > up)) Q.push(i);
	const near = Array.from({ length: p.n }, (_, i) => {
		const a = i * 3;
		const b = [];
		for (const q of Q) {
			const d =
				(X[q * 3] - p.pos[a]) ** 2 + (X[q * 3 + 1] - p.pos[a + 1]) ** 2 + (X[q * 3 + 2] - p.pos[a + 2]) ** 2;
			if (b.length < 5) {
				b.push([d, q]);
				b.sort((m, n) => m[0] - n[0]);
			} else if (d < b[4][0]) {
				b[4] = [d, q];
				b.sort((m, n) => m[0] - n[0]);
			}
		}
		let s = 0;
		for (const e of b) s += e[0] = 1 / (e[0] + 4e-6);
		for (const e of b) e[0] /= s;
		return b;
	});
	const zero = new Float32Array(p.n * 3);
	return lite
		? []
		: F.morphs.map(d => {
				let any = 0;
				for (const q of Q)
					if (d[q * 3] || d[q * 3 + 1] || d[q * 3 + 2]) {
						any = 1;
						break;
					}
				if (!any) return zero;
				const o = new Float32Array(p.n * 3);
				for (let i = 0; i < p.n; i++)
					for (const [w, q] of near[i]) for (let c = 0; c < 3; c++) o[i * 3 + c] += d[q * 3 + c] * w;
				return o;
			});
}
const rad = PI / 180;
const TOP = prof([
	[0, -9.5],
	[9, -9.5],
	[15, -6],
	[22, 1],
	[36, 4],
	[54, 11],
	[68, 30],
	[77, 54],
	[85, 64],
]);
function growBeard(J, B, M, K, F, sp, lite) {
	const G = ground(M, F);
	const ky = M.k / 0.0921;
	const kx = M.masc ? 1.12 : 1;
	const my = K.mouth;
	const out = [];
	const at = ([x, y, l]) => G.front(M.cx * 0 + x * mm * kx, my + y * mm * ky, l * mm);
	const low = [];
	const up = [];
	const push = (T, r) => T.push({ at: 'xyz', ...r });

	for (const r of sp.make.rows || [])
		for (const s of [1, -1])
			for (let i = 0; i < r.n; i++) {
				const u = (i + (r.half ? 0.5 : 0)) / (r.n - (r.half ? 0 : 1));
				const t = lerp(r.a[0], r.a[1], u) * rad;
				const yt = my + (typeof r.top === 'function' ? r.top(t / rad) : r.top) * mm * ky;
				const jw = G.jaw(t);
				const y0 = r.strap ? jw + r.strap * mm * ky : max(yt, jw + 0.002);
				const L = r.drop(t / rad) * mm * ky * (i % 2 ? 0.86 : 1);
				const wide = ((r.a[1] - r.a[0]) / r.n) * rad * G.R(t, jw + 0.006) * 0.5;
				if (s < 0 && t < 0.02) continue;
				const tt = t * (1 - (r.pull || 0) * (1 - smooth(28, 58, t / rad)));
				const th = r.th * mm;
				const q = [0, 0.38, 0.74].map((v, k) => {
					const y = lerp(y0, jw + 0.0015, v);
					return G.land(t * s, y, [0.0002, th * 0.82, th][k]);
				});
				const e = G.land(tt * s, jw + 0.003, th * 0.55 - L * (r.back ?? 0.16));
				q.push([e[0], jw - L * 0.55, lerp(q[2][2], e[2], 0.5)], [e[0], jw - L, e[2]]);
				push(low, {
					pts: q,
					w: wide * (r.fat || 1.5) * (1 + 0.35 * smooth(45, 80, t / rad)),
					h: th * 0.8 + 0.0006,
					ts: r.ts ?? 0.56,
					e: 0.1,
					r0: r.r0 ?? lerp(0.94, 0.42, smooth(38, 70, t / rad)),
					rise: lerp(0.08, 0.3, smooth(38, 70, t / rad)),
					nv: 6,
					nu: 3,
					tp: 1.5,
				});
			}
	for (const l of sp.make.locks || [])
		for (const s of l.one ? [1] : [1, -1])
			push(l.up ? up : low, {
				pts: l.p.map(q => at([q[0] * s, q[1], q[2]])),
				w: l.w * mm,
				h: (l.h ?? l.w * 0.7) * mm,
				ts: l.ts ?? 0.45,
				e: l.e ?? 0.08,
				r0: l.r0 ?? 0.7,
				rise: 0.12,
				nv: l.nv || 7,
				nu: 3,
			});
	if (sp.make.braid) {
		const c = G.land(0, G.jaw(0) + 0.004, 0.003);
		const n = sp.make.braid;
		push(low, {
			as: 'braid',
			pts: [0, 0.33, 0.66, 1].map(v => [c[0], c[1] - 0.004 - v * n, c[2] - 0.006 - 0.01 * v]),
			w: 0.0085,
			loose: 0.85,
			joints: 3,
			stiff: 0.75,
		});
	}
	const make = (list, hi, tag) => {
		if (!list.length) return null;
		const p = strandsOn(J, B, { list, tag, name: 'beard_HAIR' });
		if (!p) return null;
		p.morphs = follow(p, F, M, hi, lite);
		return p;
	};
	const a = make(low, 0, 'bd');
	const b = make(up, K.mouth + 0.0002, 'ms');
	const join = (p, q) => {
		if (!p || !q) return p || q;
		const ids = [...p.ids];
		const m = q.ids.map(id => {
			let i = ids.indexOf(id);
			if (i < 0) {
				i = ids.length;
				ids.push(id);
			}
			return i;
		});
		const cat = (A, B2) => {
			const R = new A.constructor(A.length + B2.length);
			R.set(A);
			R.set(B2, A.length);
			return R;
		};
		return {
			...p,
			ids,
			n: p.n + q.n,
			pos: cat(p.pos, q.pos),
			nor: cat(p.nor, q.nor),
			uv: cat(p.uv, q.uv),
			si: cat(
				p.si,
				q.si.map(v => m[v]),
			),
			sw: cat(p.sw, q.sw),
			idx: [...p.idx, ...q.idx.map(v => v + p.n)],
			morphs: p.morphs.map((d, i) => cat(d, q.morphs[i])),
			addBones: [...(p.addBones || []), ...(q.addBones || [])],
			springs: [...(p.springs || []), ...(q.springs || [])],
		};
	};
	const all = join(a, b);
	if (all) {
		all.key = 'beard';
		all.sculpt = 1;
		all.kind = 'hair';
		all.settle = undefined;
		out.push(all);
	}
	return out;
}
// Stubble and the shadow under a short beard, drawn on the skin
function shadow(g, k, K, E, c) {
	const { M, at } = K;
	const ky = M.k / 0.0921;
	const kx = M.masc ? 1.12 : 1;
	const n = parseInt(c.slice(1), 16);
	const col = `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`;
	const my = (M.my - M.ey) / mm;
	const put = (x, y) => {
		const q = at(x * kx, my + y * ky);
		return [q[0] / mm, (q[1] - E.eye[1]) / mm];
	};
	const l = take(256);
	const h = l.getContext('2d');
	const bot = -M.k / mm - my * 1;
	h.translate(128, 128);
	h.fillStyle = col;
	const X = q => {
		const [x, y] = put(q[0], q[1]);
		return [x * 1.25, -y * 1.25 - 78];
	};
	for (let r = 0; r < 7; r++) {
		const d = r * 1.3;
		h.globalAlpha = 0.24;
		h.beginPath();
		for (const s of [1, -1]) {
			const edge = (h, inn) => [M.out((M.ey - M.my - h * ky * mm) / M.k) / mm / kx - inn, h - d];
			const P = [
				[0, 10 - d * 0.5],
				[9, 8.5 - d * 0.5],
				[18, 3 - d * 0.4],
				[30, 2 - d],
				[44, 5 - d],
				edge(12, 14),
				edge(22, 8),
				edge(34, 5),
				edge(46, 3.6),
				edge(46, 0.5),
				edge(20, 0.5),
				[78, 0],
				[78, -60],
				[0, -60],
			];
			const Q =
				s > 0
					? P
					: P.slice()
							.reverse()
							.map(q => [-q[0], q[1]]);
			for (const q of Q) h.lineTo(...X(q));
		}
		h.closePath();
		h.fill();
	}
	h.globalAlpha = 1;
	h.globalCompositeOperation = 'destination-out';
	for (let r = 0; r < 5; r++) {
		h.globalAlpha = 0.45;
		h.beginPath();
		const [x, y] = X([0, -1]);
		h.ellipse(x, y, 17 - r * 1.2, 7.5 - r * 0.8, 0, 0, PI * 2);
		h.fill();
	}
	h.globalCompositeOperation = 'source-over';
	g.save();
	g.globalAlpha = k;
	g.scale(1 / 1.25, -1 / 1.25);
	g.translate(0, 78);
	g.drawImage(l, -128, -128);
	g.restore();
	give(l);
}

// putting it on
const chain = F => {
	F = F.filter(Boolean);
	return p => {
		for (const f of F) p = f(p);
		return p;
	};
};
// Bends one surface and its expressions
function bend(p, M, f, { rest, off, keep } = {}) {
	const n = p.n;
	const P0 = p.pos;
	const cx = M.cx;
	const go = (x, y, z) => {
		const s = x < cx ? -1 : 1;
		const q = f([abs(x - cx), y, z, s]);
		return [cx + s * q[0], q[1], q[2]];
	};
	let P = P0;
	let D = p.morphs;
	if (rest) {
		P = P0.slice();
		for (let i = 0; i < P.length; i++) P[i] += rest[i];
	}
	const X = new Float32Array(n * 3);
	const N = p.nor.slice();
	const e = 4e-4;
	for (let i = 0; i < n * 3; i += 3) {
		const x = P[i];
		const y = P[i + 1];
		const z = P[i + 2];
		const q = go(x, y, z);
		X[i] = q[0];
		X[i + 1] = q[1];
		X[i + 2] = q[2];
		if (QUICK || abs(q[0] - x) + abs(q[1] - y) + abs(q[2] - z) < 1e-6) continue; // the normal turns with the surface
		const nx = N[i];
		const ny = N[i + 1];
		const nz = N[i + 2];
		const l = hypot(ny, nz) > 0.1 ? [0, nz, -ny] : [nz, 0, -nx];
		const m = hypot(...l) || 1;
		const u = l.map(v => v / m);
		const v = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
		const a = go(x + u[0] * e, y + u[1] * e, z + u[2] * e);
		const b = go(x + v[0] * e, y + v[1] * e, z + v[2] * e);
		const A = a.map((w, k) => w - q[k]);
		const C = b.map((w, k) => w - q[k]);
		const r = [A[1] * C[2] - A[2] * C[1], A[2] * C[0] - A[0] * C[2], A[0] * C[1] - A[1] * C[0]];
		const g = hypot(...r);
		if (g > 1e-12) {
			const k = (r[0] * nx + r[1] * ny + r[2] * nz < 0 ? -1 : 1) / g;
			N[i] = r[0] * k;
			N[i + 1] = r[1] * k;
			N[i + 2] = r[2] * k;
		}
	}
	if (QUICK) return { pos: X, nor: p.nor, morphs: p.morphs };
	const zero = new Float32Array(n * 3);
	if (!keep)
		D = D.map((d, k) => {
			if (off?.test(M.names[k])) return zero;
			let any = 0;
			for (let i = 0; i < d.length; i++)
				if (d[i]) {
					any = 1;
					break;
				}
			if (!any) return zero;
			const o = new Float32Array(n * 3);
			for (let i = 0; i < n * 3; i += 3) {
				if (!d[i] && !d[i + 1] && !d[i + 2]) continue;
				const q = go(P[i] + d[i], P[i + 1] + d[i + 1], P[i + 2] + d[i + 2]);
				o[i] = q[0] - X[i];
				o[i + 1] = q[1] - X[i + 1];
				o[i + 2] = q[2] - X[i + 2];
			}
			return o;
		});
	return { pos: X, nor: N, morphs: D };
}
// Where the face meets the neck both surfaces get one normal, the one that turned less
function weld(M, list, O) {
	const F = list.find(p => p.key === 'body' && p.n > 300 && /Face_00_SKIN/.test(p.name));
	const B = list.find(p => p.key === 'body' && /Body_00_SKIN/.test(p.name));
	const f = F && O[F.name + F.n];
	const b = B && O[B.name + B.n];
	if (!f || !B) return;
	if (!M.pairs) {
		const at = (p, i) => [0, 1, 2].map(k => Math.round(p.pos[i * 3 + k] * 5e3)).join();
		const T = new Map();
		for (let i = 0; i < B.n; i++) T.set(at(B, i), i);
		M.pairs = [];
		for (let i = 0; i < F.n; i++) {
			const j = T.get(at(F, i));
			if (j !== undefined) M.pairs.push([i * 3, j * 3]);
		}
	}
	const N = b ? b.nor : B.nor;
	const dot = (n, i, o, j) => n[i] * o[j] + n[i + 1] * o[j + 1] + n[i + 2] * o[j + 2];
	for (const [i, j] of M.pairs) {
		const own = dot(f.nor, i, F.nor, i) > dot(N, j, B.nor, j);
		for (let k = 0; k < 3; k++)
			if (!own) f.nor[i + k] = N[j + k];
			else if (b) N[j + k] = f.nor[i + k];
	}
}
const noseArea = M => (x, y, z) =>
	abs(x - M.cx) < 0.0165 && y < M.ey + 0.008 && y > M.tip[1] - 0.02 && z > M.ez + 0.003;
const FACE = /FACE$|EYE$|_SKIN/;
const IRISES = /Iris|Highlight/;
const made = new WeakMap();
const notes = new Map();
const keyOf = (ft, body, lite) =>
	JSON.stringify([
		ft,
		body?.eyeShape,
		body?.lashStyle,
		body?.irisSize,
		body?.mouthShape,
		body?.hide,
		lite ? 1 : 0,
	]);
const noted = cfg => notes.get(cfg.body + keyOf(cfg.face.feat, cfg.look?.body, cfg.lite));
// All the work for one set of choices on one body, kept for the next rebuild with the same choices
function build(J, B, list, ft, lite, body) {
	let C = made.get(B);
	if (!C) made.set(B, (C = new Map()));
	const key = (QUICK ? 'q' + QUICK : '') + keyOf(ft, body, lite);
	let K = C.get(key);
	if (K) return K;
	const M = measure(B);
	const sp = shapeOf(ft);
	const ey = body?.hide?.eyes ? null : eyeOf(ft);
	const ns = body?.hide?.nose ? null : nose[ft.nose];
	const ck = cheeks[ft.cheeks];
	const er = ft.ears !== 'none' && ears[ft.ears];
	const br = brows[ft.brows];
	const bh = browHand(ft.pts?.brow);
	const O = {};
	const fs = sp && shapeField(M, sp);
	const fn = ns && noseField(M, ns);
	const fc = ck?.b && bumpField(M, ck.b);
	const lp = !body?.hide?.mouth && LIPS[ft.mouth];
	const fl = lp && (lp.pout || lp.shift) && lipField(M, lp);
	const hand = body?.hide?.eyes || (ey && !ey.w && !ey.own) ? null : handOf(ft.pts?.eye, M.masc ? 1.2 : 1);
	const lids = ey?.w
		? eyeField(M, ey, hand)
		: hand
			? eyeField(M, null, hand)
			: ey?.sag && sagField(M, ey.sag);
	const soft = ey?.w ? irisField(M, ey, hand) : hand && irisField(M, null, hand);
	let browOwn = null;
	for (const p of list) {
		if (p.key !== 'body' || !FACE.test(p.name)) continue;
		const id = p.name + p.n;
		if (/Body_00_SKIN/.test(p.name)) {
			if (sp) O[id] = bend(p, M, shapeField(M, sp, 1));
			continue;
		}
		if (p.n < 300 && /Face_00_SKIN/.test(p.name)) {
			if (!fs && !er) continue;
			const o = [M.out(0.05), M.ey - 0.01, M.ez - 0.072];
			const r = fs ? fs([...o, 1]) : o;
			const d = o.map((v, i) => r[i] - v);
			const pull = v => {
				let near = 9;
				for (const q of M.rim) near = min(near, hypot(v[0] - q[0], v[1] - q[1], v[2] - q[2]));
				return near;
			};
			const shift =
				fs &&
				(v => {
					const k = smooth(0.001, 0.02, v[4]);
					const w = fs(v);
					return [0, 1, 2].map(i => lerp(w[i], v[i] + d[i], k)).concat(v[3]);
				});
			const own = er && earField(M, er);
			O[id] = bend(p, M, v => {
				const u = own ? own(v) : v;
				return shift ? shift([u[0], u[1], u[2], v[3], pull(v)]) : u;
			});
			continue;
		}
		const skin = /Face_00_SKIN/.test(p.name);
		const brow = /Brow/.test(p.name);
		let q = p;
		let rest = null;
		const shut = ey?.shut || (ey?.dot && 'eye_close');
		if (shut) {
			const src = M.B.prims.find(q => q.name === p.name && q.n === p.n);
			const d = src?.morphs[M.names.indexOf(shut)];
			if (d) q = { ...p, morphs: [...p.morphs, d] };
		}
		if (skin && ns && !QUICK) q = refine(q, noseArea(M), M.B.fine ? 1 : 2);
		if (ey?.art && !QUICK && (skin || /EyeWhite/.test(p.name))) q = refine(q, eyeArea(M), 1);
		if (q.morphs.length > p.morphs.length) {
			rest = q.morphs[q.morphs.length - 1];
			q = { ...q, morphs: q.morphs.slice(0, -1) };
		}
		const join =
			brow &&
			br?.join &&
			(([a, y, z, s]) => {
				const a0 = M.masc ? 0.0135 : 0.0212;
				const k = max(0, ((a - a0) * 0.0775) / (0.0775 - a0));
				return [k, y, z + M.Zf(k, y) - M.Zf(a, y) + 0.0006, s];
			});
		const f = chain([
			IRISES.test(p.name) ? soft : brow && ey?.sag ? null : lids,
			join,
			skin && fn,
			fl,
			fc,
			fs,
		]);
		if (brow && (br || bh)) {
			O[id] = bend(bh && ft.brows !== 'none' ? browPatch(q, M, bh) : q, M, f, { keep: 1 });
			if (br?.art && !QUICK) {
				O[id].idx = [];
				browOwn = { ...p, pos: O[id].pos, morphs: O[id].morphs };
			}
			if (ft.brows === 'none') O[id].idx = [];
			else O[id].map = br ? browMap(ft.brows, M.masc, bh) : browMap('rest' + (M.masc ? 1 : 0), 0, bh);
			continue;
		}
		if (!fs && !ey && !hand && !fc && !fl && !(skin && fn)) continue;
		O[id] = bend(q, M, f, shut ? { rest, off: /^eye_|eyeextra/ } : { keep: brow });
		if (q.n !== p.n) Object.assign(O[id], { n: q.n, idx: q.idx, uv: q.uv, si: q.si, sw: q.sw });
		if (ey?.dot && !skin && !brow && !/Mouth/.test(p.name)) O[id].idx = [];
		if (ey?.shut && /Iris|Highlight|EyeWhite/.test(p.name)) O[id].idx = [];
	}
	if (!QUICK) weld(M, list, O);
	const on = chain([fc, fs]);
	const depth = a => M.ez + 0.012 - (a > 0.03 ? ((a - 0.03) / 0.055) ** 2 * 0.055 : 0);
	const at = (x, y) => {
		const q = on([abs(x) * mm, M.ey + y * mm, depth(abs(x) * mm), 1]);
		return [(x < 0 ? -1 : 1) * q[0], q[1]];
	};
	const c = on([0, M.my + mouthMove(ft.pts?.mouth)[1], M.tip[2] - 0.015, 1]);
	const h = on([0.001, M.chin, M.ez + 0.01, 1]);
	const iy = chain([soft, fs])([M.ex, M.ey, M.ez, 1])[1];
	K = { M, O, at, ft, mouth: c[1], chin: h[1], parts: [] };
	const face = list.find(p => p.key === 'body' && p.n > 300 && /Face_00_SKIN/.test(p.name));
	const F = face && { ...face, ...(O[face.name + face.n] || {}), n: O[face.name + face.n]?.n || face.n };
	if (F) {
		const L = M.lipI.map(i => [F.pos[i * 3] - M.cx, F.pos[i * 3 + 1]]).sort((a, b) => a[0] - b[0]);
		const x0 = L[0][0];
		const x1 = L[L.length - 1][0];
		K.lip = Array.from({ length: 13 }, (_, i) => {
			const x = lerp(x0, x1, i / 12);
			let s = 0;
			let w = 0;
			for (const q of L) {
				const k = exp(-(((q[0] - x) / 0.0022) ** 2));
				s += q[1] * k;
				w += k;
			}
			return [x, w ? s / w : K.mouth];
		});
		if (browOwn) K.parts.push(browArt(M, br.art, ey?.w ? ey : null, on, F, browOwn, bh));
		if (ey?.art && !QUICK && !(ft.lashes && lashes[ft.lashes])) {
			K.art = 1;
			K.parts.push(eyeArt(M, ey, on, F, hand, ft.pts?.lash));
		}
		if (ey?.art && !QUICK) K.parts.push(eyeArt(M, ey, on, F, hand, null, 1));
		if (ey?.dot) K.parts.push(...dotEyes(M, ey, chain([fc, fs]), F));
		if (lp?.tongue) tongue(list, O, M, F);
		if (!QUICK && beard[ft.beard]?.make) K.parts.push(...growBeard(J, B, M, K, F, beard[ft.beard], lite));
	}
	if (ns) {
		const [w, hh, k] = ns.shade;
		const km = M.masc ? 1.14 : 1;
		const big = max(...ns.s.map(q => q[1]));
		const low = big ? min(...ns.s.filter(q => q[1] > big * 0.75).map(q => q[0])) : 0;
		const yc = at(0, (M.tip[1] - M.ey) / mm + (low - 1.5) * km)[1];
		K.nose = [w * mm * km, hh * mm * km, (iy - yc) / (iy - c[1]), k];
	}
	if (C.size > 8) C.delete(C.keys().next().value);
	C.set(key, K);
	return K;
}

export function earTop(list, c, ft) {
	if (!ears[ft?.ears] || ft.ears === 'none') return null;
	const p = list.find(q => q.key === 'body' && q.n < 300 && /Face_00_SKIN/.test(q.name));
	if (!p) return null;
	const T = new Float32Array(61).fill(-90);
	const D = 180 / PI;
	const put = (x, y, z) => {
		const i = Math.round((Math.atan2(abs(x), z) * D) / 3);
		T[i] = max(T[i], Math.atan2(y, hypot(x, z)) * D);
	};
	for (let i = 0; i < p.idx.length; i += 3)
		for (let e = 0; e < 3; e++) {
			const a = p.idx[i + e] * 3;
			const b = p.idx[i + ((e + 1) % 3)] * 3;
			if (p.pos[a] < c[0]) continue;
			for (let k = 0; k < 4; k++) put(...[0, 1, 2].map(j => lerp(p.pos[a + j], p.pos[b + j], k / 4) - c[j]));
		}
	return a => {
		const v = clamp(abs(a), 0, 180) / 3;
		const i = min(59, Math.floor(v));
		return lerp(T[i], T[i + 1], v - i);
	};
}
// The same face while a handle is being pulled: places only, no expressions and no light
export function quickFace(B, cfg, neck) {
	QUICK = neck ? 2 : 1;
	try {
		const ft = cfg.face.feat;
		const o = cfg.look?.body || {};
		const ms =
			o.mouthShape && typeof o.mouthShape === 'object' ? { ...o.mouthShape, h: undefined } : o.mouthShape;
		const body = featLook({ ...cfg, look: { ...cfg.look, body: { ...o, mouthShape: ms } } }).look?.body || o;
		const list = B.prims
			.filter(p => FACE.test(p.name) && (neck || !/Body_00_SKIN/.test(p.name)))
			.map(p => ({ ...p, key: 'body', pos: /FaceMouth|Face_00_SKIN/.test(p.name) ? p.pos.slice() : p.pos }));
		if (!body.hide?.mouth) mouthGear(body)?.make(null, B, list);
		const K = build(null, B, list, ft, 1, body);
		const out = {};
		const mine = !body.hide?.eyes && lashOf(lashKey(ft), ft.pts?.lash, ft.pts?.eye?.top?.[1]);
		const ln = LINES[lashKey(ft)] ? lashKey(ft) : 'full';
		for (const p of list) {
			const q = K.O[p.name + p.n];
			let map = q?.map;
			if (mine && /Eyeline/.test(p.name)) map = lashMap(ln, 'line', K.M.masc, mine);
			if (mine && mine.hair && /Eyelash/.test(p.name)) map = lashMap(ln, 'lash', K.M.masc, mine);
			out[p.name + '|' + (q?.n || p.n)] = {
				name: p.name,
				n: q?.n || p.n,
				pos: q?.pos || p.pos,
				uv: q?.uv || p.uv,
				map,
			};
		}
		return { M: K.M, P: out };
	} finally {
		QUICK = 0;
	}
}
export const chosen = ft =>
	!!ft && (!!ft.pts || Object.keys(FEATURES).some(k => ft[k] && FEATURES[k][ft[k]]));

export const featGear = cfg => ({
	key: 'feat',
	make: (J, B, list) => {
		const body = cfg.look?.body;
		const K = build(J, B, list, cfg.face.feat, cfg.lite, body);
		{
			const { M, at, ft, lip } = K;
			const k = cfg.body + keyOf(cfg.face.feat, body, cfg.lite);
			if (notes.size > 80) notes.delete(notes.keys().next().value);
			notes.set(k, { M, at, ft, lip, nose: K.nose });
		}
		if (body) body.noseLook = K.nose;
		for (const p of list) {
			if (p.key !== 'body') continue;
			const o = K.O[p.name + p.n];
			if (!o) continue;
			p.pos = o.pos.slice();
			p.nor = o.nor.slice();
			p.morphs = o.morphs;
			if (o.n) Object.assign(p, { n: o.n, uv: o.uv, si: o.si.slice(), sw: o.sw });
			if (o.idx) p.idx = o.idx;
			if (o.map) p.map = o.map;
		}
		const lk = lashKey(cfg.face.feat);
		const mine = lashOf(lk, cfg.face.feat.pts?.lash, cfg.face.feat.pts?.eye?.top?.[1]);
		const sl = mine || LINES[lk];
		const ln = LINES[lk] ? lk : 'full';
		if (K.art) {
			for (const p of list) if (p.key === 'body' && /Eyeline|Eyelash/.test(p.name)) p.idx = [];
		} else if (sl && !body?.hide?.eyes)
			for (const p of list)
				if (p.key === 'body') {
					if (/Eyeline/.test(p.name)) {
						p.map = lashMap(ln, 'line', K.M.masc, mine);
						if (mine)
							p.morphs = thinner(
								p,
								K.M.names,
								list
									.filter(q => q.key === 'body' && /Face_00_SKIN/.test(q.name))
									.sort((a, b) => b.n - a.n)[0],
							);
					}
					if (/Eyelash/.test(p.name)) {
						if (sl.hair) p.map = lashMap(ln, 'lash', K.M.masc, mine);
						else p.idx = [];
					}
				}
		list.mouth = K.mouth;
		list.chin = K.chin;
		const sp = shapeOf(cfg.face.feat);
		if (sp) {
			const f = shapeField(K.M, sp);
			list.low = max(0, ...K.M.under.map(q => q[1] - f([abs(q[0] - K.M.cx), q[1], q[2], 1])[1]));
		}
		list.broad =
			clamp(((sp ? max(...sp.out.map(q => q[1])) : 0) - 3) / 10) +
			(/full|chubby/.test(cfg.face.feat.cheeks) ? 0.25 : 0);
		const out = K.parts.map(q => ({ ...q, pos: q.pos.slice(), nor: q.nor.slice(), si: q.si.slice() }));
		if (sp && !cfg.lite)
			out.push({
				later: () => {
					const f = hairField(K.M, sp);
					const cx = K.M.cx;
					for (const p of list)
						if (p.kind === 'hair' && !p.sculpt && p.key !== 'beard') {
							const P = p.pos;
							for (let i = 0; i < p.n * 3; i += 3) {
								const x = P[i] - cx;
								const a = abs(x);
								if (a < 0.03) continue;
								P[i] = cx + (x < 0 ? -1 : 1) * f([a, P[i + 1], P[i + 2], 1])[0];
							}
						}
					return [];
				},
			});
		return out;
	},
});
// What is drawn on the skin under the markings: nose lines, face lines, soft shadows
const hexOf = v =>
	'#' +
	v
		.map(c =>
			clamp(Math.round(c * 255), 0, 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('');
export function featPaint(cfg, body = cfg.look?.body) {
	const game = cfg.light === 'game';
	if (!cfg.face?.feat || !chosen(cfg.face.feat) || formOf(cfg)) return null;
	const c = featLook({ ...cfg, look: { ...cfg.look, body } });
	const dy = c.look.body;
	const K = noted(c);
	if (!K) return null;
	const { M, ft, at } = K;
	const ns = nose[ft.nose];
	const ck = cheeks[ft.cheeks];
	const lp = LIPS[ft.mouth];
	const dots = eyeOf(ft)?.dot;
	const bd = beard[ft.beard];
	const ew = eyeOf(ft);
	if (!(
		ns?.ink ||
		ns?.dots ||
		ck?.ink ||
		ck?.soft ||
		ck?.chin ||
		lp?.lip ||
		lp?.bar ||
		dots ||
		bd?.shade ||
		ew?.bare ||
		ew?.fold ||
		ew?.socket ||
		game
	))
		return null;
	const sk = dy?.skin || '#ffe6da';
	const C = [1, 3, 5].map(i => parseInt(sk.slice(i, i + 2), 16) / 255);
	const warm = C[0] > C[2] && C[0] - C[2] > 0.08;
	const ink = hexOf(warm ? [C[0] * 0.6, C[1] * 0.4, C[2] * 0.38] : C.map(v => v * 0.52));
	const dim = hexOf(warm ? [C[0] * 0.8, C[1] * 0.52, C[2] * 0.46] : C.map(v => v * 0.68));
	const kx = M.masc ? 1.12 : 1;
	const ky = M.k / 0.0921;
	const kn = M.masc ? 1.14 : 1;
	const ty = (M.tip[1] - M.ey) / mm;
	return (g, E) => {
		g.save();
		g.scale(mm / E.eye[0], -mm / (E.eye[1] - E.chin));
		const put = (x, y) => {
			const q = at(x, y);
			return [q[0] / mm, (q[1] - E.eye[1]) / mm];
		};
		const sides = fn => {
			fn(1);
			fn(-1);
		};
		const lipAt = i => [K.lip[i][0] / mm, (K.lip[i][1] - E.eye[1]) / mm];
		const trace = (up, f) => {
			for (let i = up ? 0 : 12; up ? i <= 12 : i >= 0; i += up ? 1 : -1) {
				const [x, y] = lipAt(i);
				const u = i / 6 - 1;
				g.lineTo(x, y + f(u));
			}
		};
		if (dots) {
			g.fillStyle = sk;
			sides(s => {
				const [X, Y] = put((s * (M.I[0] + M.O[0])) / 2 / mm, ((M.hi + M.lo) / 2 - M.ey) / mm);
				for (let i = 0; i < 12; i++) {
					g.globalAlpha = i === 11 ? 1 : 0.18;
					g.beginPath();
					g.ellipse(X - s * i * 0.15, Y + 1, 37 - i * 1.35, 29 - i * 1.2, 0, 0, PI * 2);
					g.fill();
				}
			});
			g.globalAlpha = 1;
		}

		if (ew?.w) {
			const kh = M.masc ? 0.86 : 1;
			const w = ew.w * (M.masc ? 0.98 : 1);
			const mx = (M.I[0] + M.O[0]) / 2 / mm;
			const my0 = ((M.hi + M.lo) / 2 - M.ey) / mm + (ew.y || 0);
			const up = lidAt(ew, 1);
			const lid = (t, d) => [mx - w / 2 + t * w, my0 + up(t) * kh + d];
			const blur = (s, X, Y, rx, ry, c, k, tilt) => {
				const n = parseInt(c.slice(1), 16);
				const A = a => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
				const q = put(s * X, Y);
				g.save();
				g.translate(q[0], q[1]);
				g.rotate(s * tilt);
				g.scale(rx, ry);
				const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
				G.addColorStop(0, A(k));
				G.addColorStop(0.55, A(k * 0.75));
				G.addColorStop(1, A(0));
				g.fillStyle = G;
				g.fillRect(-1, -1, 2, 2);
				g.restore();
			};
			if (ew.bare)
				sides(s => {
					const q = lid(0.45, 9);
					blur(s, q[0] - 3, q[1], 27, 9, sk, 1, 0);
				});
			if (ew.socket)
				sides(s => {
					const q = lid(0.42, 5.5);
					blur(s, q[0] + 1, q[1] + 1.5, 27, 8.5, ink, ew.socket * 0.8, 0.05);
					blur(s, q[0] - 17, q[1] - 2, 8, 12, ink, ew.socket * 0.6, 0);
				});
			if (ew.fold) {
				g.fillStyle = ink;
				g.globalAlpha = 0.8;
				sides(s =>
					swell(
						g,
						[
							[0.02, 3, 0.3],
							[0.25, 5.6, ew.fold],
							[0.55, 5.4, ew.fold * 1.25],
							[0.85, 4.2, ew.fold * 1.3],
							[1.12, 0.2, 0.2],
						].map(([t, d, v]) => {
							const q = lid(min(t, 1), d);
							return [s * (q[0] + max(0, t - 1) * w), q[1], v];
						}),
						q => put(q[0], q[1]),
					),
				);
				g.globalAlpha = 1;
			}
		}
		if (bd?.shade) {
			const hc = cfg.hairc?.[0] || '#3a2a26';
			const H3 = [1, 3, 5].map(i => parseInt(hc.slice(i, i + 2), 16) / 255);
			shadow(g, bd.shade, K, E, hexOf(H3.map((v, i) => v * 0.45 + C[i] * [0.55, 0.36, 0.34][i] * 0.55)));
		}
		if (lp?.lip && K.lip) {
			const [u1, d1, k, notch, c0] = lp.lip;
			const lc = dy?.lipLook?.c || dy?.lips?.c;
			const c = lc || c0 || hexOf(warm ? [C[0] * 0.88, C[1] * 0.52, C[2] * 0.5] : C.map(v => v * 0.62));
			const ks = M.masc ? 1.2 : 1;
			const round = u => max(0, 1 - u * u) ** 0.62;
			g.fillStyle = c;
			g.globalAlpha = lc ? 0.9 : k;
			g.beginPath();
			trace(
				1,
				u =>
					(u1 * round(u) -
						notch * exp(-((u / 0.16) ** 2)) +
						notch * 0.35 * exp(-(((abs(u) - 0.3) / 0.2) ** 2))) *
					ks,
			);
			trace(0, () => -0.2);
			g.closePath();
			g.fill();
			g.globalAlpha *= 0.82;
			g.beginPath();
			trace(1, () => 0.2);
			trace(0, u => -d1 * round(u) * ks);
			g.closePath();
			g.fill();
			const [x, y] = lipAt(6);
			g.globalAlpha = 0.3;
			g.fillStyle = '#ffffff';
			g.beginPath();
			g.ellipse(x + 1.2, y - d1 * 0.5 * ks, d1 * 0.52 * ks, d1 * 0.15 * ks, 0, 0, PI * 2);
			g.fill();
			g.globalAlpha = 1;
		}
		if (game && !lp?.lip && !lp?.bar && K.lip && !dy?.hide?.mouth) {
			const sz = abs(lipAt(12)[0] - lipAt(0)[0]) / 2;
			const c = dy?.lipLook?.c || dy?.lips?.c;
			const up = 1;
			g.fillStyle = c || hexOf(warm ? [C[0] * 0.95, C[1] * 0.66, C[2] * 0.63] : C.map(v => v * 0.84));
			g.globalAlpha = c ? 0.75 : 0.5;
			g.beginPath();
			trace(1, () => 0.1);
			trace(0, u => -min(2.6, sz * 0.24) * max(0, 1 - (u / 0.62) ** 2) ** 0.7);
			g.closePath();
			g.fill();
			g.fillStyle = hexOf(warm ? [C[0] * 0.4, C[1] * 0.2, C[2] * 0.2] : C.map(v => v * 0.32));
			g.globalAlpha = 0.92;
			swell(
				g,
				Array.from({ length: 13 }, (_, i) => {
					const u = abs(i / 6 - 1);
					return [...lipAt(i), u > 0.97 ? 0.15 : 0.42 + 0.62 * smooth(0.35, 0.85, u)];
				}),
			);
			g.globalAlpha = 1;
		}
		if (lp?.bar) {
			g.fillStyle = ink;
			g.globalAlpha = 0.85;
			swell(
				g,
				[0, 3, 6, 9, 12].map(i => [...lipAt(i), lp.bar * (i % 12 ? 1 : 0.7)]),
			);
			g.globalAlpha = 1;
		}
		if (ck?.soft)
			for (const [x, y, rx, ry, k, kind, tilt = 0] of ck.soft)
				sides(s => {
					const [X, Y] = put(s * x * (kx > 1 ? 1.03 : 1), y * ky);
					const c =
						kind === 'blush'
							? '#e8604e'
							: hexOf(warm ? [C[0] * 0.87, C[1] * 0.68, C[2] * 0.6] : C.map(v => v * 0.74));
					const n = parseInt(c.slice(1), 16);
					const A = a => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
					g.save();
					g.translate(X, Y);
					g.rotate(s * tilt);
					g.scale(rx, ry);
					const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
					G.addColorStop(0, A(k));
					G.addColorStop(0.5, A(k * 0.62));
					G.addColorStop(1, A(0));
					g.fillStyle = G;
					g.fillRect(-1, -1, 2, 2);
					g.restore();
				});
		g.fillStyle = ink;
		g.globalAlpha = 0.54;
		if (ck?.ink)
			for (const l of ck.ink)
				sides(s =>
					swell(
						g,
						l.map(([x, y, w]) => [s * x * lerp(kx, 0.98, smooth(30, 55, x)), y * ky, w * 1.45]),
						q => put(q[0], q[1]),
					),
				);
		if (ck?.chin)
			swell(
				g,
				[
					[0, -M.k / mm + 16, 0.2],
					[0.4, -M.k / mm + 11.5, 1.5],
					[0, -M.k / mm + 7, 0.2],
				],
				q => put(q[0], q[1]),
			);
		if (ns?.tip) {
			const [x, y, rx, ry, k] = ns.tip;
			const q = put(x * kn, ty + y * kn);
			g.save();
			g.translate(q[0], q[1]);
			g.scale(rx * kn, ry * kn);
			const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
			G.addColorStop(0, 'rgba(226,84,70,' + k + ')');
			G.addColorStop(0.6, 'rgba(226,84,70,' + k * 0.5 + ')');
			G.addColorStop(1, 'rgba(226,84,70,0)');
			g.fillStyle = G;
			g.globalAlpha = 1;
			g.fillRect(-1, -1, 2, 2);
			g.restore();
			g.fillStyle = ink;
		}
		if (ns) {
			g.globalAlpha = 0.72;
			for (const l of ns.ink || [])
				swell(
					g,
					l.map(([x, y, w]) => [x * kn, ty + y * kn, w * 1.15]),
					q => put(q[0], q[1]),
				);
			for (const [x, y, a, b] of ns.dots || []) {
				const [X, Y] = put(x * kn, ty + y * kn);
				g.beginPath();
				g.ellipse(X, Y, a * kn, b * kn, 0, 0, PI * 2);
				g.fill();
			}
		}
		g.restore();
	};
}
