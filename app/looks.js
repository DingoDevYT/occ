// Ready-made looks to start from, and colour sets that go well together. All are our own designs
import { BLANK, SLOTS, clean, clone, petit } from './catalog.js';
import { mix, light } from './colour.js';
import { firstFace } from './readyfaces.js';

// Four colours each: main, dark or light partner, accent, second accent
export const SETS = [
	['Chalk and ember', ['#eceaf2', '#23252f', '#ff5a3c', '#c8ff3a']],
	['Neon grape', ['#2b2748', '#7a5cff', '#b9ff4a', '#e6eefb']],
	['Candy sign', ['#ffd21f', '#ff4fa8', '#1f2440', '#ffffff']],
	['Harbour', ['#1f9a96', '#f4ead2', '#ff7a3c', '#143038']],
	['Theatre', ['#7a1020', '#1a1a21', '#ffb42e', '#f4ead2']],
	['Sports day', ['#3a8fff', '#ffffff', '#ff4a5a', '#1a2050']],
	['Moon base', ['#d5d8e2', '#5b6070', '#3ce0d0', '#15161d']],
	['Greenhouse', ['#2f8a4a', '#f0e0b0', '#d9ff3a', '#1a2a20']],
	['Clay', ['#c9744a', '#f2dcc0', '#4a2c28', '#7fa89a']],
	['Rose tea', ['#f2b8c4', '#7a3a4e', '#fff2ea', '#c9a05a']],
	['Ink', ['#1f222c', '#4a5068', '#d5d8e2', '#8f96aa']],
	['Blueberry', ['#3a4a9a', '#c8d4ff', '#ffb0d0', '#1a2050']],
	['Orchard rain', ['#3f6b5a', '#ece6d8', '#e8895a', '#27443c']],
	['Copper dusk', ['#8c4a32', '#f2e3d2', '#3f8f94', '#54291f']],
	['Plum lantern', ['#5b3560', '#efe2ea', '#f2a63c', '#371f3e']],
	['Sea glass', ['#4f9a9c', '#e9f0ec', '#f27d6b', '#2a5a66']],
	['Night market', ['#2c3358', '#d9dcef', '#f25f5c', '#191d36']],
	['Meadow post', ['#7d9a4e', '#f3efdf', '#d9593d', '#4c6233']],
	['Berry milk', ['#c75c7c', '#fbeeea', '#5fa8a0', '#7d3350']],
	['Rust and river', ['#b5532f', '#efe5d6', '#3d6f9e', '#6d2f22']],
	['Lilac workshop', ['#8f7cc4', '#efebf6', '#f0a04b', '#54478a']],
	['Honey slate', ['#4b5570', '#eee8dc', '#eab04a', '#2d3449']],
	['Fern and rose', ['#2f7a63', '#f0eee2', '#ef8fa0', '#1c4a40']],
	['Winter fig', ['#6d3b4c', '#ede4e4', '#7fb0c9', '#40222f']],
];
// Undersuit colours that sit well with every skin tone
export const SUITS = ['#3d4260', '#5a3f58', '#2f5a5c', '#8c86a6', '#6a4a42'];
// Spreads a set over the colours of one thing
export const spread = (set, n, from = 0) => {
	const q = i => set[(i + from) % 4];
	return n > 4
		? [q(0), q(1), mix(q(0), q(1), 0.45), q(from % 2 ? 3 : 0), q(2), '#c9ccd6'].slice(0, n)
		: Array.from({ length: n }, (_, i) => q(i));
};
export const shades = c => [
	c,
	light(c) > 0.5 ? mix(c, '#1a1626', 0.55) : mix(c, '#ffffff', 0.72),
	mix(c, '#ffffff', 0.4),
	mix(c, '#1a1626', 0.35),
];

const put = (c, id, [s, col, o]) => {
	const S = SLOTS.find(q => q.id === id);
	c[id].s = S.styles[s] ? s : 'none';
	if (col) c[id].c = c[id].c.map((q, i) => col[i] ?? q);
	Object.assign(c[id].o, o || {});
};
const lay = (c, more) => {
	for (const k in more || {}) {
		const v = clone(more[k]);
		c[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...c[k], ...v } : v;
	}
};
const look =
	(label, slots, { species, ...more } = {}) =>
	() => {
		const c = clone(BLANK);
		c.blank = 0;
		Object.assign(c, { skin: { c: ['#fbdcc6'] }, suit: '#3a3d4a', brow: '#2a2230', lash: '#1b0f1c' });
		c.eyes = { ...c.eyes, c: ['#3a8a7a', '#c8ffe8'], pupil: 'round', style: 'clear', shine: 'two' };
		const p = petit.species[species];
		if (p) {
			c.species = species;
			for (const id in p.slots) if (c[id]) put(c, id, p.slots[id]);
			lay(c, p.more);
		}
		for (const id in slots) if (c[id]) put(c, id, slots[id]);
		lay(c, more);
		if (c.body === 'basem' && c.kind !== 'petit' && !p) firstFace(c, 'basem');
		return { label, cfg: clean({ ...c, name: 'New character' }) };
	};
const hair = (a, b, c = b, o = {}) => ['none', [a, b, c, b], { tips: 0, streak: 0, ...o }];

const LOOKS = {
	hoyo: [
		look(
			'Night courier',
			{
				hair: hair('#2f6f74', '#f2b04a', '#f2b04a', { inner: 1 }),
				fringe: ['sidepart'],
				sidelocks: ['chin'],
				backhair: ['inverted'],
				clips: ['clips', ['#f2b04a', '#f2b04a']],
				top: ['tee', ['#f4ead2', '#2b2f3f', '#d9cfb4', '#f4ead2', '#e8663a', '#c9ccd6']],
				outer: ['hooded', ['#e8663a', '#2b2f3f', '#2b2f3f', '#e8663a', '#f4ead2', '#d4d8e4'], { open: 0.7 }],
				legs: ['cargo', ['#39405a', '#2b2f3f', '#2b2f3f', '#4a5270', '#e8663a', '#c9ccd6']],
				shoes: ['hightop', ['#f4ead2', '#ffffff', '#2f6f74', '#ffffff', '#e8663a', '#c9ccd6']],
				back: ['satchel', ['#2f6f74', '#1f3f46', '#f2b04a']],
				socks: ['crew', ['#f4ead2', '#e8663a'], { stripe: 1 }],
			},
			{
				persona: 'cheerful',
				skin: { c: ['#e0a27a'] },
				brow: '#23474a',
				eyes: { c: ['#b8741e', '#ffe08a'] },
				scene: 3,
			},
		),
		look(
			'Quarry engineer',
			{
				hair: hair('#c9ccd6', '#8a90a4'),
				fringe: ['back'],
				sidelocks: ['tucked'],
				backhair: ['up'],
				hx1: ['bun'],
				top: ['tank', ['#e9e4d8', '#4a4f60', '#c9c4b4', '#e9e4d8', '#d98a2a', '#c9ccd6']],
				mecharm: ['plate', ['#d98a2a', '#5a4a3a', '#3a3f50', '#8fe8c0', '#c9ccd6'], { side: 'left' }],
				gloves: ['fingerless', ['#3a3f50', '#d98a2a'], { side: 'right' }],
				legs: ['cargo', ['#5a5448', '#3a362e', '#3a362e', '#6a6454', '#d98a2a', '#c9ccd6']],
				belt: ['pouches', ['#3a2a20', '#d98a2a', '#e8c77a']],
				shoes: ['boot', ['#b8763a', '#3a2a20', '#5a3424', '#7a4a24', '#e9e4d8', '#d4d8e4']],
			},
			{
				body: 'basem',
				persona: 'grumpy',
				skin: { c: ['#96593a'] },
				brow: '#8a90a4',
				eyes: { c: ['#2f9a8a', '#d0ffe8'], style: 'flat' },
				marks: { on: ['scarcheek'], c: ['#5a3428', '#e8566a'], a: 0.9 },
				scene: 0,
			},
		),
		look(
			'Allotment keeper',
			{
				hair: hair('#7a4a2e', '#c98a5a'),
				fringe: ['curtain'],
				sidelocks: ['long'],
				backhair: ['wavy'],
				clips: ['flower', ['#f6c34a', '#fff2d0', '#7a4a2e']],
				top: [
					'longsleeve',
					['#f3e7c8', '#8a9a5a', '#d9cba4', '#f3e7c8', '#8a9a5a', '#c9ccd6'],
					{ pat: 'stripes' },
				],
				legs: ['dungarees', ['#5f7a4a', '#46603a', '#46603a', '#6f8c58', '#f6c34a', '#e8c77a']],
				shoes: ['rain', ['#c9563a', '#f3e7c8', '#8a3a2a', '#c9563a', '#3a2a24', '#c9ccd6']],
				gloves: ['gloves', ['#d9a860', '#8a5a3a']],
			},
			{
				persona: 'shy',
				skin: { c: ['#f2c4a0'] },
				brow: '#5a3424',
				eyes: { c: ['#4a8a3a', '#e4ff9a'], style: 'deep' },
				marks: { on: ['freckles'], c: ['#a8603a', '#e8566a'], a: 0.8 },
				scene: 5,
			},
		),
		look(
			'Hill shepherd',
			{
				hair: hair('#3a2c28', '#c9a87a'),
				fringe: ['spiky'],
				sidelocks: ['short'],
				backhair: ['wolf'],
				horns: ['ram', ['#d8c4a0', '#8a7454']],
				ears: ['goat', ['#6a5248', '#e8b8a8', '#e8d8c0', '#6a5248']],
				tail: ['bob', ['#6a5248', '#e8d8c0', '#6a5248']],
				top: [
					'sweater',
					['#e8dcc4', '#4a6a8a', '#cfc0a0', '#e8dcc4', '#4a6a8a', '#c9ccd6'],
					{ pat: 'argyle' },
				],
				cape: ['short', ['#3f5a74', '#e8dcc4', '#e8c77a']],
				legs: ['straight', ['#5a4a40', '#3a302a', '#3a302a', '#5a4a40', '#4a6a8a', '#c9ccd6']],
				shoes: ['combat', ['#4a3428', '#2a1e18', '#5a4438', '#3a281e', '#c9a87a', '#d4d8e4']],
			},
			{
				body: 'basem',
				persona: 'cool',
				skin: { c: ['#e0a27a'] },
				brow: '#3a2c28',
				eyes: { c: ['#4a7ac0', '#d8ecff'], pupil: 'goat' },
				scene: 3,
			},
		),
		look(
			'Tide singer',
			{
				hair: hair('#dff4f0', '#3aa8b8', '#ff8a7a', { tips: 0.7 }),
				fringe: ['wispy'],
				sidelocks: ['verylong'],
				backhair: ['verylong'],
				ears: ['fin', ['#3aa8b8', '#ff8a7a', '#ffc4b0', '#1f6a7a']],
				top: ['blouse', ['#ffffff', '#3aa8b8', '#dff4f0', '#ffffff', '#ff8a7a', '#ffd98a']],
				legs: ['hakama', ['#1f4a6a', '#3aa8b8', '#163248', '#1f4a6a', '#ff8a7a', '#ffd98a']],
				shoes: ['sandal', ['#5a3a34', '#c98a5a', '#3a2420', '#5a3a34', '#ff8a7a', '#ffd98a']],
				neck: ['choker', ['#1f4a6a', '#ff8a7a', '#ffd98a']],
			},
			{
				persona: 'elegant',
				skin: { c: ['#ffe9de'] },
				brow: '#8fc4c4',
				eyes: { c: ['#e8705a', '#ffe0c0'], style: 'ringed' },
				scene: 6,
			},
		),
		look(
			'Rink captain',
			{
				hair: hair('#e8e4f0', '#5a3fa8', '#5a3fa8'),
				fringe: ['sweptr'],
				sidelocks: ['short'],
				backhair: ['undercut'],
				hat: ['headband', ['#5a3fa8', '#f2c12e', '#f2c12e']],
				top: [
					'longsleeve',
					['#ffffff', '#5a3fa8', '#e0dcec', '#5a3fa8', '#f2c12e', '#c9ccd6'],
					{ g: 'number', w: '31' },
				],
				outer: [
					'puffvest',
					['#5a3fa8', '#2e2058', '#2e2058', '#ffffff', '#f2c12e', '#d4d8e4'],
					{ open: 0.8 },
				],
				legs: ['jogger', ['#2e2058', '#f2c12e', '#2e2058', '#3c2c70', '#f2c12e', '#c9ccd6']],
				shoes: ['trainer', ['#ffffff', '#f2c12e', '#5a3fa8', '#2e2058', '#5a3fa8', '#d4d8e4']],
			},
			{
				body: 'basem',
				persona: 'proud',
				skin: { c: ['#fbdcc6'] },
				brow: '#8a80b0',
				eyes: { c: ['#d0922a', '#fff0b0'] },
				marks: { on: ['bandaidcheek'], c: ['#d8a878', '#e8566a'], a: 1 },
				scene: 1,
			},
		),
		look(
			'Moth scholar',
			{
				hair: hair('#4a3a44', '#e8d0a8'),
				fringe: ['blunt'],
				sidelocks: ['curled'],
				backhair: ['layered'],
				horns: ['antennae', ['#e8d0a8', '#b8863a']],
				wings: ['fairy', ['#f0dcb8', '#b8863a', '#5a3a44']],
				glasses: ['round', ['#b8863a', '#b8863a', '#fff2d0', '#4a3a44', '#fff2d0', '#b8863a']],
				top: ['turtle', ['#efe2c8', '#8a6a5a', '#d4c4a4', '#efe2c8', '#b8863a', '#c9ccd6']],
				outer: ['vest', ['#6a4a58', '#4a3040', '#4a3040', '#efe2c8', '#b8863a', '#e8c77a']],
				legs: ['long', ['#4a3040', '#b8863a', '#3a2434', '#5a3a4c', '#b8863a', '#e8c77a']],
				shoes: ['heelboot', ['#5a3a34', '#2a1a1c', '#8a5a4a', '#4a2c28', '#e8d0a8', '#e8c77a']],
			},
			{
				persona: 'sleepy',
				skin: { c: ['#f2c4a0'] },
				brow: '#3a2a34',
				eyes: { c: ['#8a5ac0', '#ffd8f0'] },
				scene: 4,
			},
		),
	],
	petit: [
		look(
			'Corner shop kid',
			{
				hair: hair('#5a3424', '#8a5a3a'),
				fringe: ['choppy'],
				sidelocks: ['short'],
				backhair: ['bob'],
				hat: ['cap', ['#e8563a', '#fff6ea', '#e8563a', '#b03a24', '#fff6ea', '#d4d8e4']],
				top: ['tee', ['#fff6ea', '#e8563a', '#e8dcc4', '#fff6ea', '#2f6f86', '#c9ccd6'], { pat: 'stripes' }],
				legs: ['dungarees', ['#3f6a96', '#2f5074', '#2f5074', '#3f6a96', '#fff6ea', '#ffd98a']],
				shoes: ['hightop', ['#ffc83a', '#ffffff', '#e8563a', '#ffffff', '#ffffff', '#d4d8e4']],
			},
			{
				kind: 'petit',
				persona: 'cheerful',
				scene: 3,
				skin: { c: ['#f2c4a0'] },
				eyes: { c: ['#5a8a3a', '#e0ffb0'] },
				brow: '#5a3424',
			},
		),
		look(
			'Night bus dreamer',
			{
				hair: hair('#3a3f78', '#8a7ad8', '#8a7ad8', { tips: 0.5 }),
				fringe: ['wispy'],
				sidelocks: ['chin'],
				backhair: ['layered'],
				top: ['turtle', ['#eceef4', '#c9ccd6', '#c9ccd6', '#eceef4']],
				outer: [
					'coat',
					['#5a4a8a', '#2f2850', '#2f2850', '#5a4a8a', '#ffd98a', '#ffd98a'],
					{ open: 0.4, len: -0.4 },
				],
				neck: ['scarf', ['#ffb45a', '#e88a3a', '#ffd98a'], { size: 0.3 }],
				legs: ['slim', ['#2a2d3f', '#1f2230']],
				shoes: ['boot', ['#7a4a34', '#3a2a24', '#5a3424', '#7a4a34', '#ffd98a', '#d4d8e4']],
			},
			{
				kind: 'petit',
				persona: 'sleepy',
				scene: 1,
				skin: { c: ['#ffe9de'] },
				eyes: { c: ['#6a5ad0', '#d8c8ff'] },
				brow: '#3a3f78',
			},
		),
		look(
			'Skate park regular',
			{
				hair: hair('#1c1a1e', '#3a3338'),
				fringe: ['choppy', null, { vol: 0.3 }],
				sidelocks: ['short'],
				backhair: ['tapered'],
				top: ['hoodie', ['#2f8a6a', '#f4ead2', '#24684f', '#2f8a6a', '#f4ead2', '#d4d8e4']],
				legs: ['shorts', ['#c9b48a', '#8a7a5a', '#8a7a5a', '#c9b48a', '#23252f', '#c9ccd6']],
				socks: ['crew', ['#ffffff', '#2f8a6a'], { stripe: 1 }],
				shoes: ['sneakers', ['#23252f', '#ffffff', '#3a3f52', '#f4ead2', '#2f8a6a', '#ffffff']],
			},
			{
				kind: 'petit',
				body: 'basem',
				persona: 'cool',
				scene: 0,
				skin: { c: ['#8a5636'] },
				eyes: { c: ['#8a5a2a', '#ffd98a'] },
				brow: '#1c1a1e',
			},
		),
		look(
			'Mouse who bakes',
			{
				top: ['sweater', ['#8fb8d8', '#ffffff', '#7aa0c0', '#8fb8d8', '#ffffff', '#c9ccd6']],
				apron: ['bib', ['#fff6ea', '#e88a94']],
				legs: ['short', ['#6a5a6a', '#4a3c4a', '#4a3c4a', '#6a5a6a', '#fff6ea', '#c9ccd6']],
				shoes: ['slide', ['#e88a94', '#fff6ea', '#c96a74', '#e88a94', '#fff6ea', '#d4d8e4']],
			},
			{ kind: 'petit', species: 'mouse', persona: 'cheerful', scene: 2 },
		),
		look(
			'Rainy day duck',
			{
				outer: [
					'hooded',
					['#2f8f9a', '#ffffff', '#1f6a74', '#2f8f9a', '#ff8a5a', '#d4d8e4'],
					{ open: 0.35, size: 0.3 },
				],
				top: ['tee', ['#ffffff', '#2f8f9a', '#e0e8ec', '#ffffff', '#ff8a5a', '#c9ccd6'], { pat: 'stripes' }],
				legs: ['shorts', ['#3a4a6a', '#2a3650', '#2a3650', '#3a4a6a', '#ff8a5a', '#c9ccd6']],
				shoes: ['rain', ['#ff8a5a', '#ffffff', '#c9603a', '#ff8a5a', '#23252f', '#d4d8e4']],
			},
			{ kind: 'petit', species: 'duck', persona: 'chaotic', scene: 5 },
		),
		look(
			'Owl with a deadline',
			{
				top: ['shirt', ['#fff6e4', '#6a4a38', '#e0d4bc', '#fff6e4', '#3a6a5a', '#c9ccd6']],
				outer: ['vest', ['#3a6a5a', '#24443a', '#24443a', '#fff6e4', '#f0b04a', '#e8c77a']],
				neck: ['bow', ['#c9563a', '#8a3424', '#e8c77a']],
				glasses: ['round', ['#e8c77a', '#e8c77a', '#fff2d0', '#4a3a30', '#fff2d0', '#e8c77a']],
				legs: ['slim', ['#4a4038', '#2f2822', '#2f2822', '#4a4038', '#f0b04a', '#c9ccd6']],
			},
			{ kind: 'petit', species: 'owl', persona: 'grumpy', scene: 4 },
		),
		look(
			'Half-pipe leopard',
			{
				top: ['hoodie', ['#ff7a8a', '#3a3f5a', '#d85a6a', '#ff7a8a', '#ffffff', '#c9ccd6'], { g: 'bolt' }],
				legs: ['shorts', ['#3a3f5a', '#2a2e44', '#2a2e44', '#4a5070', '#ff7a8a', '#c9ccd6']],
				shoes: ['sneakers', ['#ffffff', '#ff7a8a', '#3a3f5a', '#ffffff', '#3a3f5a', '#3a3f5a']],
				socks: ['crew', ['#ffffff', '#ff7a8a'], { stripe: 1 }],
			},
			{ kind: 'petit', species: 'snowleopard', persona: 'cool', scene: 1 },
		),
	],
};
let done = null;
export const looks = kind =>
	(done ||= Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [k, l.map(f => f())])))[
		kind === 'petit' ? 'petit' : 'hoyo'
	];
