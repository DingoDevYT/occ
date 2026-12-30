// Everything a character can have. One place: add a style here and it shows up in the creator, in codes and in checks
import { HEX } from './colour.js';
import { DRAW, FONTS } from '../z/ink.js';
import { cleanLocks } from '../z/hair.js';
import { cleanStrands } from '../z/strands.js';
import { cleanPlaced } from '../z/placed.js';
import { cleanStrips } from '../z/strips.js';
import { cleanShapes, cleanParts } from '../z/solids.js';
import { cleanPanels } from '../z/panels.js';
import { cleanHoles } from '../z/holes.js';
import { cleanMakeup, cleanMarks, cleanSkin } from '../z/makeup.js';
import { cleanFx } from '../z/magic.js';
import { entry, tidy } from '../z/sides.js';
export const clone = o => JSON.parse(JSON.stringify(o));
export const rng = (k, n, d = 0, lo = -1) => ({ k, n, d, lo, t: 'rng' });
export const tog = (k, n, d = 0) => ({ k, n, d, t: 'tog' });
export const pick = (k, n, l, d = l[0][0]) => ({ k, n, l, d, t: 'pick' });
export const txt = (k, n, d = '', on) => ({ k, n, d, on, t: 'txt' }); // on: only shown when another option has one of these values
const word = v =>
	String(v)
		.replace(/[\u0000-\u001f]/g, '')
		.slice(0, 14); // only ever drawn on a canvas, so <3 may stay
export const PALETTE = [
	'#15161d',
	'#2f3340',
	'#5b6070',
	'#9aa0b0',
	'#d5d8e2',
	'#ffffff',
	'#5a2a1e',
	'#8a5a3a',
	'#c98a5a',
	'#f0c89a',
	'#7a1020',
	'#d92b3a',
	'#ff5a3c',
	'#ff8a2e',
	'#ffb42e',
	'#ffd21f',
	'#d9ff3a',
	'#7ed64a',
	'#2f8a4a',
	'#0f4a3a',
	'#1f9a96',
	'#3ce0d0',
	'#8fe8ff',
	'#3a8fff',
	'#2a4bd0',
	'#1a2050',
	'#5a3fd8',
	'#9a6bff',
	'#d0b0ff',
	'#a3247a',
	'#ff4fa8',
	'#ffb0d0',
];
export const SKINS = [
	'#ffe9de',
	'#fbdcc6',
	'#f2c4a0',
	'#e0a27a',
	'#c07e56',
	'#96593a',
	'#6e3f2a',
	'#472820',
	'#d5d8e2',
	'#8f96aa',
	'#8fd0ff',
	'#7fd6b0',
	'#b7e08a',
	'#c0a6ff',
	'#ffb0c8',
	'#ff8f6a',
];
export const TABS = [
	['body', 'Body'],
	['face', 'Face'],
	['hair', 'Hair'],
	['animal', 'Animal'],
	['head', 'Head'],
	['top', 'Top'],
	['legs', 'Legs'],
	['feet', 'Feet'],
	['vibe', 'Vibe'],
];
export const BODIES = [
	['base', 'Feminine'],
	['basem', 'Masculine'],
];
// Hair each build starts with, swapped only while it is still the untouched default
export const FIRSTHAIR = { base: 'pigtails', basem: 'crop' };
// [key, name, lowest, highest]
export const SHAPE = [
	['height', 'Height', -3, 5],
	['bulk', 'Heavy build', 0, 4],
	['head', 'Head size', -3, 6],
	['crown', 'Head above the eyes', -2.5, 4],
	['neck', 'Neck', -3, 4],
	['necklen', 'Neck length', -1.5, 4],
	['shoulders', 'Shoulders', -3, 4],
	['trunk', 'Torso width', -2.5, 5],
	['depth', 'Torso depth', -2.5, 5],
	['chest', 'Chest', -3, 2],
	['waist', 'Waist', -2.5, 4],
	['belly', 'Belly', 0, 4],
	['hips', 'Hips', -3, 4],
	['torso', 'Torso length', -3.5, 5],
	['legs', 'Leg length', -3, 4],
	['upleg', 'Thigh length', -3, 4],
	['loleg', 'Shin length', -3, 4],
	['thighs', 'Thighs', -2, 4],
	['calves', 'Calves', -2.5, 5],
	['arms', 'Arm length', -3.5, 5],
	['uparm', 'Upper arm length', -3, 4],
	['loarm', 'Forearm length', -3, 4],
	['biceps', 'Upper arms', -2, 5],
	['forearms', 'Forearms', -2.5, 6],
	['hands', 'Hands', -2, 6],
	['feet', 'Feet', -2, 6],
];
export const SIDED = ['arms', 'uparm', 'loarm', 'biceps', 'forearms', 'hands', 'thighs', 'calves', 'feet']; // these may differ left and right: shape.R holds the character's own right
export const FACE = [
	['eyeSize', 'Eye size'],
	['eyeWide', 'Eye width'],
	['eyeTall', 'Eye height'],
	['eyeTilt', 'Eye tilt'],
	['eyeGap', 'Eye spacing'],
	['eyeHigh', 'Eye position'],
	['cheeks', 'Cheeks'],
	['jaw', 'Jaw'],
	['chin', 'Chin'],
	['nose', 'Nose'],
	['mouthWide', 'Mouth width'],
	['mouthHigh', 'Mouth position'],
	['browHigh', 'Brow position'],
	['browTilt', 'Brow tilt'],
	['browGap', 'Brow spacing'],
	['mouthCorner', 'Mouth corners'],
	['mouthTilt', 'Slanted mouth'],
	['mouthSide', 'Mouth to one side'],
];
export const FACESIDED = [
	'eyeSize',
	'eyeWide',
	'eyeTall',
	'eyeTilt',
	'eyeGap',
	'eyeHigh',
	'browHigh',
	'browTilt',
	'browGap',
	'cheeks',
	'jaw',
	'mouthCorner',
]; // these may differ left and right: face.R, the character's own right
export const FRAMES = [
	['Balanced', {}],
	['Tall', { height: 0.7, legs: 0.7, head: -0.25, arms: 0.2 }],
	['Small', { height: -0.7, head: 0.7, legs: -0.3, hands: 0.2 }],
	['Broad', { height: 0.4, shoulders: 0.8, chest: 0.7, biceps: 0.8, forearms: 0.6, head: -0.15, hands: 0.3 }],
	['Slim', { waist: -0.4, shoulders: -0.3, thighs: -0.3, biceps: -0.3, legs: 0.4 }],
	['Heavy', { bulk: 0.8, belly: 0.5, neck: 0.5 }],
	['Soft', { belly: 0.7, waist: 0.6, hips: 0.5, thighs: 0.5, chest: 0.3, biceps: 0.4 }],
	[
		'Giant',
		{
			height: 1,
			shoulders: 1,
			chest: 1,
			waist: 0.4,
			biceps: 1,
			forearms: 1,
			hands: 0.8,
			feet: 0.6,
			head: -0.5,
		},
	],
	['Chibi', { height: -1, head: 1, legs: -0.8, torso: -0.6, hands: 0.5, feet: 0.6, arms: -0.4 }],
];
export const PUPILS = [
	['round', 'Round'],
	['slit', 'Slit'],
	['cross', 'Cross'],
	['ring', 'Ring'],
];
export const SCENES = [
	['Night shift', ['#1a1a21', '#2e2e3b', '#ffd41f']],
	['Arcade', ['#101430', '#28338a', '#b9ff4a']],
	['Bubblegum', ['#ff4fa8', '#ff8fc8', '#ffd21f']],
	['Rooftop', ['#0f4a5c', '#2f9aa0', '#ffb36b']],
	['Heatwave', ['#7a1530', '#ff5a3c', '#ffd98a']],
	['Paper', ['#c9ccd6', '#eceef4', '#ff4a3a']],
	['Static', ['#0c0c10', '#24242c', '#e8e8f0']],
	// the 1 asks for the calm stage: soft light from the middle and a floor line
	['Morning studio', ['#c9c2d6', '#f3ece4', '#ffd9a8', 1]],
	['Tea room', ['#8c6a5a', '#e2c3a0', '#ffe2b0', 1]],
	['Evening blue', ['#252c4a', '#5a6a9c', '#ffb98a', 1]],
	['Winter garden', ['#3f6a5e', '#b9d6bc', '#ffe9b0', 1]],
	['Plum stage', ['#3a2440', '#8a5a86', '#ffc0a0', 1]],
];
// Slots. styles: { key: [label, extra data for the builder] }
export const SLOTS = [];
export const slot = (id, tab, name, cols, styles, opts, def) => {
	const s = {
		id,
		tab,
		name,
		cols,
		styles: { none: ['None'], ...styles },
		opts,
		def: {
			s: def.s ?? 'none',
			c: def.c,
			...(def.d ? { d: [] } : {}),
			o: { ...Object.fromEntries(opts.map(o => [o.k, o.d])), ...(def.o || {}) },
		},
	};
	SLOTS.push(s);
	return s;
};
export const of = id => SLOTS.find(s => s.id === id);

slot(
	'hair',
	'hair',
	'Full styles',
	['Main', 'Tips', 'Streak or ties', 'Underneath', 'Second colour'],
	{
		pigtails: ['Pigtails', 'hair'],
		bob: ['Sharp bob', 'd'],
		long: ['Long and straight', 'shino'],
		messy: ['Messy', 'fumi'],
		buns: ['Bob with buns', 'e'],
		pixie: ['Fluffy pixie', 'f'],
		side: ['Side tail', 'g'],
		crop: ['Short and choppy', 'hairm'],
		buzz: ['Slicked back', 'back'],
	},
	[
		pick(
			'build',
			'Hair made of',
			[
				['lock', 'Round locks'],
				['chunk', 'Broad chunks'],
			],
			'lock',
		),
		rng('tips', 'Dip-dyed tips', 0, 0),
		pick('two', 'Second colour goes', [
			['none', 'Nowhere'],
			['half', 'Half and half'],
			['under', 'Underneath'],
			['fringe', 'Fringe only'],
			['tails', 'Tails and buns'],
		]),
		Object.assign(rng('at2', 'Where the halves meet'), { on: ['two', ['half']] }),
		tog('streak', 'Streak'),
		Object.assign(
			pick('streaks', 'How many streaks', [
				[1, 'One'],
				[2, 'Two'],
				[3, 'Many'],
			]),
			{ on: ['streak', [1]] },
		),
		rng('at', 'Streak position', 0.2),
		tog('inner', 'Colour underneath'),
		rng('len', 'Length'),
		rng('vol', 'Volume'),
	],
	{ s: 'pigtails', c: ['#2a3b55', '#ff5a3c', '#ff5a3c', '#ff5a3c', '#eceaf2'], o: { tips: 0.8, streak: 1 } },
);
export const base = () => {
	const c = {
		v: 3,
		kind: 'hoyo',
		species: '',
		name: 'New character',
		persona: 'cool',
		scene: 0,
		body: 'base',
		shape: {},
		face: {},
		skin: { c: ['#ffe9de'] },
		suit: '#3a3d4a',
		under: { cut: 'one', leg: 0 },
		light: 'drawn',
		blank: 0,
		eyes: {
			c: ['#f0482c', '#ffd27a'],
			c2: null,
			pupil: 'round',
			style: 'clear',
			shine: 'two',
			glow: 0,
			shsize: 0,
			shx: 0,
			shy: 0,
			sh2: 1,
			top: null,
		},
		sclera: '#ffffff',
		brow: '#2a2230',
		lash: '#1b0f1c',
		brows: 1,
		lashes: 1,
		fangs: 'none',
		hide: { eyes: 0, mouth: 0, nose: 0, ears: 0 },
		feat: {
			shape: '',
			eyes: '',
			lashes: '',
			brows: '',
			nose: '',
			mouth: '',
			ears: '',
			cheeks: '',
			beard: '',
		},
		lips: { on: 0, c: '#d9566a' },
		marks: { on: [], c: ['#4a3034', '#e8566a'], a: 1 },
		paint: [],
		locks: [],
		flow: 0,
		makeup: [],
		bodymarks: [],
		skinlook: cleanSkin({}),
	};
	for (const s of SLOTS) c[s.id] = clone(s.def);
	return c;
};
export let DEFAULT = null;
export let BLANK = null;
export const CAST = [];
export function ready() {
	// once every slot is registered
	DEFAULT = base();
	BLANK = base();
	for (const s of SLOTS) BLANK[s.id].s = 'none';
	BLANK.hair.o.tips = BLANK.hair.o.streak = 0;
	BLANK.hair.o.build = 'chunk';
	BLANK.light = 'game';
	Object.assign(BLANK, {
		skin: { c: ['#ead3c0'] },
		suit: '#8c86a6',
		blank: 1,
		persona: 'cool',
		eyes: { c: ['#4a86c0', '#bfe8ff'], c2: null, pupil: 'round', style: 'clear', shine: 'two', glow: 0 },
		brow: '#a08878',
		lash: '#6e5a58',
	});
}
const num = (v, a = -1, b = 1) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : 0);
const hx = (v, d) => (HEX.test(v) ? v.toLowerCase() : d);
const isO = v => v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => isO(o) && Object.prototype.hasOwnProperty.call(o, k);
export const X = {
	eyeKeys: ['dkt', 'lgb', 'ege', 'pupw', 'puph'],
	personas: [],
	marks: [],
	pupils: PUPILS,
	styles: [['clear', 'Clear']],
	shines: [['two', 'Two dots']],
};
export const FANGS = [
	['none', 'No fangs'],
	['up', 'Upper'],
	['low', 'Lower'],
	['both', 'Both'],
	['sharp', 'All sharp'],
];
// What a hand can do in idle; without a choice it does what the character likes
export const HANDS = [
	['relax', 'Relaxed'],
	['open', 'Open'],
	['fist', 'Fist'],
	['peace', 'Peace'],
	['thumb', 'Thumb'],
	['hip', 'Hip'],
];
export const cleanHands = q => {
	const r = {};
	for (const s of ['L', 'R']) if (isO(q) && HANDS.some(h => h[0] === q[s])) r[s] = q[s];
	return Object.keys(r).length ? r : null;
};
export const KINDS = [
	['hoyo', 'Normal'],
	['petit', 'Petit'],
];
// species: ready-made animals, { key: [label, choices to lay over a character] }
export const petit = { on: false, species: {} };
const ALIAS = { wholehead: { moon: 'ball', screen: 'box' } }; // styles that were renamed
const cleanSlot = (s, a, t) => {
	if (!isO(a)) return;
	const now = ALIAS[s.id]?.[a.s];
	if (now) a = { ...a, s: now };
	if (t.d) t.d = cleanInk(a.d, 4);
	if (own(s.styles, a.s)) t.s = a.s;
	t.c = t.c.map((c, i) => hx(a.c?.[i], c));
	for (const o of s.opts || []) {
		const v = a.o?.[o.k];
		if (v === undefined) continue;
		if (o.t === 'rng') t.o[o.k] = num(v, o.far?.[0] ?? o.lo ?? -1, o.far?.[1] ?? 1);
		else if (o.t === 'tog') t.o[o.k] = v ? 1 : 0;
		else if (o.t === 'txt') t.o[o.k] = word(v);
		else if (o.l.some(p => p[0] === v)) t.o[o.k] = v;
	}
	if (/^(top|legs|outer)$/.test(s.id)) {
		const p = cleanPull(a.o?.pull);
		const h = cleanHoles(a.o?.holes);
		if (p) t.o.pull = p;
		if (h.length) t.o.holes = h;
	}
};
// Pulled edges of a garment, read by z/wear.js: only known names, numbers from -1 to 1
export const PULLS = [
	'hem',
	'slant',
	'back',
	'edgeSize',
	'deep',
	'wide',
	'arm',
	'a1',
	'a2',
	'a3',
	'puff',
	'puffEnd',
	'waist',
	'flare',
	'slitTo',
	'rise',
	'low',
];
export const PULLPICK = {
	top: ['none', 'thin', 'wide', 'one', 'halter'],
	edge: ['zigzag', 'scallop', 'torn'],
	cut: ['v', 'square'],
	slit: ['left', 'right', 'front', 'back'],
};
export const cleanPull = p => {
	const r = {};
	if (isO(p)) {
		for (const k of PULLS) {
			const v = Math.max(-1, Math.min(1, +p[k]));
			if (v) r[k] = Math.round(v * 1000) / 1000;
		}
		for (const k in PULLPICK) if (PULLPICK[k].includes(p[k])) r[k] = p[k];
	}
	return Object.keys(r).length ? r : null;
};
// Drawings from outside: only known shapes, plain colours and numbers inside the page get through
export const cleanInk = (l, sides = 1) =>
	(Array.isArray(l) ? l : [])
		.slice(0, 300)
		.filter(
			s =>
				isO(s) &&
				HEX.test(s.c) &&
				Array.isArray(s.p) &&
				s.p.length >= 2 &&
				(s.k === undefined ||
					(typeof s.k === 'string' && (own(DRAW, s.k) || /^(seg|box|oval|fill)$/.test(s.k)))),
		)
		.map(s => {
			const r = {
				c: s.c.toLowerCase(),
				p: s.p.slice(0, s.k ? 4 : 1600).map(v => Math.round(num(v, -400, 1400))),
			};
			if (r.p.length % 2) r.p.pop();
			if (s.k) r.k = s.k;
			if (s.k !== 'fill') r.w = Math.round(num(s.w, 0, 1600));
			if (HEX.test(s.b)) r.b = s.b.toLowerCase();
			if (s.e) r.e = 1;
			if (s.m) r.m = 1;
			const sd = Math.round(num(s.s ?? 0, 0, sides - 1));
			if (sd) r.s = sd;
			if (s.r) r.r = Math.round(num(s.r, -360, 360));
			if (typeof s.t === 'string' && s.t) r.t = word(s.t);
			if (own(FONTS, s.f)) r.f = s.f;
			return r;
		})
		.filter(s => !/^(seg|box|oval)$/.test(s.k) || s.p.length === 4);
// Only known handles, numbers from -1 to 1 in steps of .02, nothing that is zero
const EYEPTS = { in: 2, top: 2, out: 2, low: 2, iris: 5 };
const LASHPTS = { up: 2, flick: 2, low: 2 };
const BROWPTS = { in: 2, top: 2, out: 2, w: 2 };
const MOUTHPTS = { out: 2, mid: 1, at: 2 };
const FACEPTS = { cheek: 2, jaw: 2, chin: 2, fwd: 1, o: 6 };
const cleanPts = (q, T) => {
	if (!isO(q)) return null;
	const r = {};
	for (const k in T) {
		if (!Array.isArray(q[k])) continue;
		const v = Array.from({ length: T[k] }, (_, i) => Math.round(num(q[k][i]) * 50) / 50);
		while (v.length && !v[v.length - 1]) v.pop();
		if (v.length) r[k] = v;
	}
	return Object.keys(r).length ? r : null;
};
const cleanEye = (q, T = EYEPTS) => {
	if (!isO(q)) return null;
	const r = cleanPts(q, T) || {};
	if (T === BROWPTS && num(q.over?.[0], 0, 1) > 0) r.over = [Math.round(num(q.over[0], 0, 1) * 50) / 50];
	if (T === MOUTHPTS && num(q.rest?.[0], 0, 1) > 0) r.rest = [Math.round(num(q.rest[0], 0, 1) * 50) / 50];
	if (isO(q.R)) r.R = cleanPts(q.R, T === MOUTHPTS ? { out: 2 } : T) || {};
	return Object.keys(r).length ? r : null;
};
export function clean(raw) {
	// anything from outside is checked field by field
	const q = isO(raw) ? raw : {};
	const r = clone(DEFAULT);
	if (typeof q.name === 'string') r.name = q.name.slice(0, 24) || 'Unnamed';
	if (X.personas.includes(q.persona)) r.persona = q.persona;
	r.scene = Math.round(num(q.scene ?? 0, 0, SCENES.length - 1));
	if (BODIES.some(b => b[0] === q.body)) r.body = q.body;
	for (const [k, , lo, hi] of SHAPE) if (own(q.shape, k)) r.shape[k] = num(q.shape[k], lo ?? -1, hi ?? 1);
	/* hi: the reach beyond the usual end */ if (isO(q.shape?.R)) {
		const R = {};
		for (const [k, , lo, hi] of SHAPE)
			if (
				SIDED.includes(k) &&
				own(q.shape.R, k) &&
				num(q.shape.R[k], lo ?? -1, hi ?? 1) !== (r.shape[k] || 0)
			)
				R[k] = num(q.shape.R[k], lo ?? -1, hi ?? 1);
		if (Object.keys(R).length) r.shape.R = R;
	}
	for (const [k] of FACE) if (own(q.face, k)) r.face[k] = num(q.face[k], -2, 2.5);
	if (isO(q.face?.R)) {
		const R = {};
		for (const k of FACESIDED)
			if (own(q.face.R, k) && num(q.face.R[k], -2, 2.5) !== (r.face[k] || 0))
				R[k] = num(q.face.R[k], -2, 2.5);
		if (Object.keys(R).length) r.face.R = R;
	}
	if (isO(q.skin)) r.skin.c = [hx(q.skin.c?.[0], r.skin.c[0])];
	r.suit = hx(q.suit, r.suit);
	if (isO(q.under))
		r.under = { cut: q.under.cut === 'two' ? 'two' : 'one', leg: num(q.under.leg || 0, -1, 1) };
	r.light = q.light === 'game' ? 'game' : 'drawn';
	r.blank = q.blank ? (q.blank & 14) | 1 : 0;
	r.brow = hx(q.brow, r.brow);
	r.lash = hx(q.lash, r.lash);
	if (isO(q.eyes)) {
		r.eyes.c = r.eyes.c.map((c, i) => hx(q.eyes.c?.[i], c));
		r.eyes.c2 = Array.isArray(q.eyes.c2) ? r.eyes.c.map((c, i) => hx(q.eyes.c2[i], c)) : null;
		for (const k in q.eyes)
			if (k !== 'c' && k !== 'c2') {
				if (k === 'pupil') {
					if (X.pupils.some(p => p[0] === q.eyes.pupil)) r.eyes.pupil = q.eyes.pupil;
				} else if (k === 'style' || k === 'shine') {
					if (X[k + 's'].some(p => p[0] === q.eyes[k])) r.eyes[k] = q.eyes[k];
				} else if (typeof r.eyes[k] === 'number' || X.eyeKeys?.includes(k)) {
					const v = num(q.eyes[k]);
					if (v || k in r.eyes) r.eyes[k] = v;
				}
			}
		r.eyes.sh2 = r.eyes.sh2 ? 1 : 0;
		r.eyes.top = hx(q.eyes.top, null);
		{
			const l = hx(q.eyes.low, null);
			if (l) r.eyes.low = l;
		}
	}
	if (isO(q.marks)) {
		r.marks.on = (Array.isArray(q.marks.on) ? q.marks.on : []).filter(m => X.marks.some(p => p[0] === m));
		r.marks.c = r.marks.c.map((c, i) => hx(q.marks.c?.[i], c));
		if (own(q.marks, 'a')) r.marks.a = num(q.marks.a, 0.1, 1);
	}
	r.sclera = hx(q.sclera, r.sclera);
	if (own(q, 'brows')) r.brows = q.brows ? 1 : 0;
	if (own(q, 'lashes')) r.lashes = q.lashes ? 1 : 0;
	if (FANGS.some(f => f[0] === q.fangs)) r.fangs = q.fangs;
	if (isO(q.feat))
		for (const k in r.feat)
			if (typeof q.feat[k] === 'string' && (q.feat[k] === '' || own(X.features?.[k] || {}, q.feat[k])))
				r.feat[k] = q.feat[k];
	if (r.feat.eyes === 'own' && isO(q.feat?.eye) && X.eyenum) {
		const one = (o, base) => {
			const e = {};
			for (const [k, , mid, , lo, hi] of X.eyenum)
				if (own(o, k) && typeof o[k] === 'number' && isFinite(o[k])) {
					const v = Math.round(Math.min(hi, Math.max(lo, o[k])) * 100) / 100;
					if (v !== (base ? (base[k] ?? mid) : mid)) e[k] = v;
				}
			return e;
		};
		const e = one(q.feat.eye);
		if (isO(q.feat.eye.R)) {
			const R = one(q.feat.eye.R, e);
			if (Object.keys(R).length) e.R = R;
		}
		if (typeof q.feat.eye.line === 'string' && X.features?.eyes?.[q.feat.eye.line]?.set)
			e.line = q.feat.eye.line;
		if (Object.keys(e).length) r.feat.eye = e;
	}
	if (isO(q.hide)) for (const k in r.hide) r.hide[k] = q.hide[k] ? 1 : 0;
	if (isO(q.lips)) r.lips = { on: q.lips.on ? 1 : 0, c: hx(q.lips.c, r.lips.c) };
	{
		const e = cleanEye(q.feat?.pts?.eye);
		const l = cleanPts(q.feat?.pts?.lash, LASHPTS);
		const b = cleanEye(q.feat?.pts?.brow, BROWPTS);
		const m = cleanEye(q.feat?.pts?.mouth, MOUTHPTS);
		const o = cleanPts(q.feat?.pts?.face, FACEPTS);
		if (e || l || b || m || o)
			r.feat.pts = {
				...(e && { eye: e }),
				...(l && { lash: l }),
				...(b && { brow: b }),
				...(m && { mouth: m }),
				...(o && { face: o }),
			};
	} // handles on the face, absent when nothing was pulled
	r.makeup = cleanMakeup(q.makeup);
	r.bodymarks = cleanMarks(q.bodymarks);
	r.skinlook = cleanSkin(q.skinlook);
	r.paint = cleanInk(q.paint);
	r.locks = cleanLocks(q.locks);
	{
		const t = q.strands && cleanStrands(q.strands);
		if (t) r.strands = t;
	}
	r.flow = num(q.flow);
	{
		const l = cleanPlaced(q.placed, d => cleanInk(d));
		if (l.length) r.placed = l;
		const z = cleanStrips(q.strips);
		if (z.length) r.strips = z;
		const y = cleanShapes(q.shapes);
		if (y.length) r.shapes = y;
		const pl = cleanPanels(q.panels);
		if (pl.length) r.panels = pl;
		const w = cleanParts(q.parts);
		if (w.length) r.parts = w;
		const h = cleanHands(q.hands);
		if (h) r.hands = h;
	} // absent when empty, so codes without placed items stay as they were
	if (q.kind === 'petit') r.kind = 'petit';
	if (own(petit.species, q.species)) r.species = q.species;
	for (const s of SLOTS) {
		cleanSlot(s, q[s.id], r[s.id]);
		if (s.pair && isO(q[s.id]?.R)) {
			const R = clone(s.def);
			cleanSlot(s, q[s.id].R, R);
			delete R.o.side;
			r[s.id].R = R;
		}
	}
	{
		const x = cleanFx(q.fx, id =>
			id === 'skin' ? 1 : SLOTS.some(s => s.id === id || s.id + 'R' === id) ? entry(r, id)?.c.length || 0 : 0,
		);
		if (x) r.fx = x;
		tidy(r, SLOTS);
	} // living materials, absent when there are none
	return r;
}

export const MADE = { eyes: 2, brows: 4, lashes: 8 };
export const madeNow = (c, k) => {
	if (c.blank && MADE[k]) c.blank |= MADE[k];
};
export const unmade = c => {
	if (!c.blank) return null;
	const e = c.eyes || {};
	const b = BLANK.eyes;
	const f = c.feat || {};
	const p = f.pts || {};
	const same =
		['pupil', 'style', 'shine'].every(k => e[k] === b[k]) &&
		String(e.c) === String(b.c) &&
		!e.c2 &&
		!e.top &&
		e.sh2 !== 0 &&
		!Object.keys(e).some(k => typeof e[k] === 'number' && k !== 'sh2' && e[k]);
	const r = {};
	if (!(c.blank & 2) && same && !f.eyes && !p.eye) r.eyes = 1;
	if (!(c.blank & 4) && c.brow === BLANK.brow && !f.brows && !p.brow) r.brows = 1;
	if (!(c.blank & 8) && c.lash === BLANK.lash && !f.lashes && !p.lash) r.lashes = 1;
	return r;
};
