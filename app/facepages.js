// Ready-made face markings: how they are grouped, and the picture on each button
import { MARKS, markings } from '../z/face.js';
import { mix } from './colour.js';
export const GROUPS = [
	[
		'Blush and spots',
		['freckles', 'blush', 'blushnose', 'blushlines', 'cheekdots', 'mole', 'molelip', 'bags'],
	],
	[
		'Scars and plasters',
		[
			'scareye',
			'scarcheek',
			'scarnose',
			'scarx',
			'bandaid',
			'bandaidcheek',
			'stitches',
			'stitcheye',
			'cracks',
			'claws',
		],
	],
	['Animal', ['whiskers', 'stripes', 'raccoon', 'muzzle', 'petnose', 'scales']],
	[
		'Paint',
		[
			'half',
			'halfother',
			'bandmask',
			'liner',
			'shadow',
			'undereye',
			'redeye',
			'teartrack',
			'teardrop',
			'warpaint',
			'warline',
			'clown',
			'swirl',
		],
	],
	['Shapes', ['hearts', 'stars', 'diamonds', 'moon', 'gem', 'circuit', 'barcode']],
];
const known = new Set(GROUPS.flatMap(g => g[1]));
export const groups = () => {
	const rest = Object.keys(MARKS).filter(k => !known.has(k));
	return [...GROUPS.map(([t, l]) => [t, l.filter(k => MARKS[k])]), ...(rest.length ? [['More', rest]] : [])];
};
// The small picture on each marking button: the marking alone on a plain face shape
const pics = new Map();
const FACE0 = { eye: [0.034, 1, 0.1], chin: 0.925 };
export function markPic(id, el, skin) {
	const k = id + skin;
	let c = pics.get(k);
	if (!c) {
		const m = markings({ on: [id], c: ['#4a3034', '#e8566a'] }, FACE0);
		c = document.createElement('canvas');
		c.width = c.height = 160;
		const g = c.getContext('2d');
		const w = 160;
		const X = x => 80 + x * 28;
		const Y = y => 74 + y * 58;
		g.fillStyle = skin;
		g.beginPath();
		g.moveTo(X(-1.95), Y(-0.9));
		g.bezierCurveTo(X(-2.1), Y(0.45), X(-0.9), Y(0.92), X(0), Y(1.04));
		g.bezierCurveTo(X(0.9), Y(0.92), X(2.1), Y(0.45), X(1.95), Y(-0.9));
		g.quadraticCurveTo(X(0), Y(-1.5), X(-1.95), Y(-0.9));
		g.fill();
		g.fillStyle = mix(skin, '#2a1820', 0.55);
		for (const s of [-1, 1]) {
			g.beginPath();
			g.ellipse(X(s), Y(0), 9, 12, 0, 0, 7);
			g.fill();
		}
		if (m) {
			const S = m.canvas.width;
			const kx = (S * FACE0.eye[0]) / m.dec[2];
			const h = m.dec[3];
			const ky = (S * (FACE0.eye[1] - FACE0.chin)) / h;
			const ey = (S * (m.dec[1] + h / 2 - FACE0.eye[1])) / h;
			g.drawImage(m.canvas, 80 - ((S / 2) * 28) / kx, 74 - (ey * 58) / ky, (S * 28) / kx, (S * 58) / ky);
			m.tex.dispose();
		}
		pics.set(k, c);
	}
	const o = el('canvas', { width: 160, height: 160, class: 'pic' });
	o.getContext('2d').drawImage(c, 0, 0);
	return o;
}
