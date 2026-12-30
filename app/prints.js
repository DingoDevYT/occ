import * as THREE from 'three';
import { areaCanvas, inkGLSL, area } from '../z/ink.js';
import { take, lend, shelf } from '../z/canvas.js';
import { DETAIL } from '../z/detail.js';
import { rng, pick, txt } from './catalog.js';
export const PRINTS = [
	['none', 'No print'],
	['text', 'Your words'],
	['number', 'Your number'],
	['star', 'Star'],
	['heart', 'Heart'],
	['bolt', 'Bolt'],
	['flame', 'Flame'],
	['skull', 'Skull'],
	['moon', 'Moon'],
	['flower', 'Flower'],
	['smile', 'Smiley'],
	['paw', 'Paw'],
	['cat', 'Cat face'],
	['eye', 'Eye'],
	['cross', 'Cross'],
	['check', 'Checks'],
	['signal', 'No signal'],
];
export const tex = cv => {
	const t = new THREE.CanvasTexture(cv);
	t.colorSpace = THREE.NoColorSpace;
	t.premultiplyAlpha = true;
	t.generateMipmaps = false;
	t.minFilter = THREE.LinearFilter;
	return t;
};
export const CLEAR = (() => {
	const c = document.createElement('canvas');
	c.width = c.height = 2;
	return tex(c);
})();
export const printOpts = [
	pick('g', 'Print', PRINTS, 'none'),
	txt('w', 'Your words', 'OC', ['g', ['text', 'number']]),
	pick(
		'gs',
		'Print goes on',
		[
			['front', 'Front'],
			['back', 'Back'],
		],
		'front',
	),
	rng('gz', 'Print size'),
	rng('gy', 'Print height'),
];
export const layers = (c, a, b) => {
	const o = c.o;
	const L = [];
	if (o.g && o.g !== 'none')
		L.push({
			k: o.g,
			c: a,
			b,
			t: o.w,
			w: 330 * (1 + o.gz * 0.7),
			p: [500, 330 - o.gy * 230],
			...(o.gs === 'back' ? { s: 1 } : {}),
		});
	return [...L, ...(c.d || [])];
};
// 1024 across for the four sides of a garment
const inks = shelf(6);
const flatInk = t => {
	t.colorSpace = THREE.NoColorSpace;
	t.premultiplyAlpha = true;
	t.generateMipmaps = false;
	t.minFilter = THREE.LinearFilter;
};
const inkTex = L => {
	const draw = () => areaCanvas(L, 512, take(1024));
	return lend(draw, flatInk);
};
// Adds the drawing to a garment's colours. look: { dye, design, key, ... }
export const inked = (slot, c, J, look, a, b) => {
	const L = layers(c, a, b);
	const A = area(slot, J, c);
	return {
		...look,
		...(A.roll ? { roll: 1 } : {}),
		design: look.design + inkGLSL(A, look.detail ? DETAIL : ''),
		key: look.key + '-ink-' + slot + (A.roll ? 'roll' : Math.round(A.y * 1e4)),
		dec: [0, 0, 0, 0],
		decal: L.length ? inks(JSON.stringify(L), () => inkTex(L)) : CLEAR,
	};
};
