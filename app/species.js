// Ready-made Petit animals: plain data that fills the ordinary slots
import { petit, of } from './catalog.js';
import { KITSLOTS } from '../z/muzzle.js';
// The page renames a slider when two styles use one name for different things (cheek, cheek2)
export const pageKey = (id, s, k) =>
	of(id)?.opts.find(q => (!q.for || q.for.includes(s)) && q.k.replace(/\d+$/, '') === k)?.k || k;
export const named = (id, s, o = {}) =>
	Object.fromEntries(Object.entries(o).map(([k, v]) => [pageKey(id, s, k), v]));
// main fur, pale fur, marks, socks and gloves, ear inside, nose
const pet = (n, coat, [m, p, k, e, inn = '#ffd9c8', ns = '#4a3230'], ears, tail, head, eyes, more = {}) => ({
	n,
	slots: {
		ears: ears ? [ears[0], ears[2] || [m, inn, p, m], ears[1] || {}] : ['none'],
		tail: tail ? [tail[0], tail[2] || [m, p, p], tail[1] || {}] : ['none'],
		horns: more.horns || ['none'],
		...(more.slots || {}),
	},
	more: {
		skin: { c: [m] },
		brows: 0,
		lash: more.lash || '#2a1c1e',
		lashes: more.lashes ?? 1,
		eyes: { c: eyes, c2: null, pupil: more.pupil || 'round', style: more.style || 'deep', shine: 'two' },
		coat: { s: coat, c: [m, p, k, e], o: more.coat || {} },
		headform: {
			s: 'critter',
			c: [ns, '#8a2f3e', head.c || m, more.detail || k],
			o: { front: head.f || 'curl', tufts: head.t || 'cheek', ...(head.o || {}) },
		},
	},
});
export const SPECIES = {
	shiba: pet(
		'Shiba',
		'shiba',
		['#f0ad50', '#fff3df', '#d98a34', '#fff3df', '#fff0dc'],
		['wolf', { len: -0.3, fat: 0.25 }],
		['wolf', { len: -0.55, curl: 1, fat: 0.7 }],
		{ c: '#e8923a' },
		['#1d6b58', '#8be0a0'],
		{ lashes: 0 },
	),
	wolf: pet(
		'Wolf',
		'wolf',
		['#c9ccd8', '#ffffff', '#8a8ea0', '#f2f3f8', '#aab0c6', '#33343c'],
		['wolf', { size: 0.35 }],
		['wolf', {}, ['#a4a8b8', '#5a5e70', '#ffffff']],
		{ f: 'swirl', t: 'mane', c: '#e6e8f0' },
		['#2fb0b8', '#e4ff7a'],
		{ style: 'clear', lash: '#17181f' },
	),
	caracal: pet(
		'Caracal',
		'caracal',
		['#d2aa80', '#fff2e0', '#2a2630', '#8a6448', '#f0dcc0'],
		['lynx', { size: 0.35, len: 0.7, tilt: 0.25 }, ['#2a2630', '#f0dcc0', '#fff4e2', '#17151c']],
		['cat', {}, ['#d2aa80', '#2a2630', '#2a2630']],
		{ c: '#b98c62' },
		['#c9a01e', '#e8f07a'],
		{ style: 'ringed', lash: '#17151c' },
	),
	fox: pet(
		'Fox',
		'fox',
		['#f0823a', '#fff4e6', '#c9581e', '#4a2c2c', '#fff0dc'],
		['fox', {}, ['#f0823a', '#fff0dc', '#ffffff', '#4a2c2c']],
		['fox', { fat: 0.3 }],
		{ f: 'sweep', c: '#e06a26' },
		['#b8641c', '#ffe08a'],
	),
	redpanda: pet(
		'Red panda',
		'redpanda',
		['#dc6a34', '#fff0de', '#a8502c', '#4a2420', '#5a2a24'],
		['raccoon', { size: 0.3 }, ['#dc6a34', '#5a2a24', '#fff0de', '#fff0de']],
		['raccoon', { fat: 0.4 }, ['#dc6a34', '#fff0de', '#8a3020']],
		{ f: 'swirl', c: '#e67a3e' },
		['#7a3a28', '#ffb48a'],
	),
	cat: pet(
		'Tabby cat',
		'tiger',
		['#a8a29c', '#fbf7f0', '#6a625e', '#fbf7f0', '#ffc8c4', '#e88a8a'],
		['cat', { size: 0.2 }],
		['cat', {}, ['#a8a29c', '#6a625e', '#6a625e']],
		{ f: 'sweep', t: 'small', c: '#a8a29c' },
		['#4a9a5a', '#d8f08a'],
		{ pupil: 'slit' },
	),
	siamese: pet(
		'Siamese cat',
		'siamese',
		['#f6e9d8', '#fffaf2', '#6a4a42', '#6a4a42', '#c9a090', '#3a2826'],
		['cat', { size: 0.2, len: 0.1 }, ['#6a4a42', '#c9a090', '#f6e9d8', '#5a3c36']],
		['cat', {}, ['#6a4a42', '#5a3c36', '#5a3c36']],
		{ f: 'sweep', t: 'small', c: '#f6e9d8' },
		['#3a8fd0', '#c0f0ff'],
	),
	tiger: pet(
		'Tiger',
		'tiger',
		['#f39a35', '#fff4e4', '#3a2426', '#fff4e4', '#fff0dc', '#d9707a'],
		['bear', { size: -0.15, pos: 0.45 }, ['#f39a35', '#fff0dc', '#fff4e4', '#3a2426']],
		['cat', { fat: 0.8 }, ['#f39a35', '#3a2426', '#3a2426']],
		{ f: 'spikes', c: '#f39a35' },
		['#2a8a9a', '#b8ffe8'],
	),
	snowleopard: pet(
		'Snow leopard',
		'leopard',
		['#e9edf4', '#ffffff', '#4a5068', '#ffffff', '#ffd0d4', '#c9808a'],
		['bear', { size: -0.35, pos: 0.6 }, ['#e9edf4', '#ffd0d4', '#ffffff', '#4a5068']],
		['cat', { fat: 1, len: 0.4 }, ['#e9edf4', '#4a5068', '#4a5068']],
		{ f: 'swirl', c: '#f4f6fa' },
		['#3a7ad0', '#c8f0ff'],
		{ style: 'clear' },
	),
	raccoon: pet(
		'Raccoon',
		'raccoon',
		['#8c8f9c', '#f3f3f5', '#33343e', '#33343e', '#d8d9e0', '#22232a'],
		['raccoon', {}, ['#8c8f9c', '#4a4c58', '#f3f3f5', '#f3f3f5']],
		['raccoon', { fat: 0.3 }, ['#8c8f9c', '#33343e', '#33343e']],
		{ f: 'spikes', c: '#7c7f8c' },
		['#6a4a2a', '#ffcf8a'],
	),
	badger: pet(
		'Badger',
		'badger',
		['#6d7080', '#f6f5f2', '#2a2a32', '#2a2a32', '#d8d4d0', '#22222a'],
		['bear', { size: -0.3 }, ['#2a2a32', '#d8d4d0', '#f6f5f2', '#f6f5f2']],
		['wolf', { len: -0.6, size: -0.15, fat: -0.1 }, ['#6d7080', '#6d7080', '#6d7080']],
		{ f: 'none', c: '#f6f5f2' },
		['#3a5a8a', '#a8d0ff'],
	),
	bear: pet(
		'Bear',
		'snout',
		['#a8714a', '#f3d9b4', '#6a4430', '#6a4430', '#e8c098'],
		['bear', { size: -0.1, pos: 0.4, fat: 0.3 }],
		['puff', {}, ['#a8714a', '#a8714a', '#a8714a']],
		{ f: 'curl', t: 'small', c: '#8f5c3a' },
		['#5a3420', '#e8b070'],
	),
	panda: pet(
		'Panda',
		'panda',
		['#fbfaf6', '#ffffff', '#2a2a30', '#2a2a30', '#4a4a54', '#22222a'],
		['bear', { size: 0, pos: 0.4, fat: 0.3 }, ['#2a2a30', '#3a3a42', '#2a2a30', '#2a2a30']],
		['puff', {}, ['#fbfaf6', '#fbfaf6', '#fbfaf6']],
		{ f: 'curl', t: 'small', c: '#fbfaf6' },
		['#3a8a5a', '#c8f0a0'],
	),
	rabbit: pet(
		'Rabbit',
		'pale',
		['#fbeee2', '#ffffff', '#f0c8b8', '#ffffff', '#ffb8bc', '#e88a94'],
		['bunny', {}],
		['puff', { size: 0.3 }, ['#ffffff', '#ffffff', '#ffffff']],
		{ f: 'sweep', c: '#fbe2d0' },
		['#c84a6a', '#ffc0cc'],
		{ coat: { cap: 0 } },
	),
	sheep: pet(
		'Sheep',
		'plain',
		['#f7e2cf', '#ffffff', '#c9a088', '#6a4a40', '#ffc8b8', '#a86a5a'],
		['floppy', { size: -0.2, len: -0.3 }],
		['puff', { size: 0.4 }, ['#fffaf2', '#fffaf2', '#fffaf2']],
		{ f: 'wool', t: 'none', c: '#fffaf2' },
		['#5a78b8', '#d0e8ff'],
		{ horns: ['ram', ['#d8b88a', '#a88a5a'], { size: -0.2 }] },
	),
	cow: pet(
		'Cow',
		'cow',
		['#fbf6ee', '#ffc6c0', '#3a3034', '#5a4238', '#ffc6c0', '#c9807a'],
		['floppy', { size: -0.1, len: -0.3 }],
		['lion', {}, ['#fbf6ee', '#3a3034', '#3a3034']],
		{ f: 'none', c: '#3a3034' },
		['#5a3a2a', '#f0c090'],
		{ horns: ['small', ['#f0e2c4', '#a88a5a'], {}] },
	),
	deer: pet(
		'Deer',
		'spots',
		['#c98a5c', '#fff2e0', '#fff2e0', '#6a4234', '#ffdcc8', '#4a302a'],
		['floppy', { size: -0.1, len: -0.4, droop: -0.6 }],
		['puff', { size: -0.2 }, ['#c98a5c', '#fff2e0', '#fff2e0']],
		{ f: 'curl', t: 'small', c: '#a86a42' },
		['#6a3f2a', '#ffc98a'],
		{ horns: ['antlers', ['#8a5a3c', '#e8d0a8'], { size: -0.1 }] },
	),
	mouse: pet(
		'Mouse',
		'pale',
		['#b8aeb6', '#fff6f2', '#8a7e88', '#ffc4c8', '#ffc0c8', '#f08a94'],
		['bear', { size: 1, fat: 0.5 }],
		['cat', { fat: -0.6 }, ['#ffc4c8', '#ffc4c8', '#ffc4c8']],
		{ f: 'spikes', t: 'small', c: '#a89ea6' },
		['#5a3446', '#ff9fb8'],
	),
	duck: pet(
		'Duck',
		'plain',
		['#ffd95a', '#fff2b0', '#f0b030', '#ff9a3c', '#fff2b0', '#ff9a3c'],
		null,
		['puff', { size: 0.1 }, ['#ffd95a', '#ffd95a', '#ffd95a']],
		{ f: 'curl', t: 'small', c: '#ffc93a', o: { snout: 'bill' } },
		['#4a3a8a', '#b8a0ff'],
		{ detail: '#c9661e' },
	),
	eagle: pet(
		'Eagle',
		'bird',
		['#4a5064', '#fbfaf6', '#262a36', '#f0a93c', '#fbfaf6', '#f0b04a'],
		null,
		['wolf', { fat: -0.2 }, ['#4a5064', '#262a36', '#262a36']],
		{ f: 'crest', t: 'cheek', c: '#262a36', o: { snout: 'beak' } },
		['#5a6a8a', '#d0e0ff'],
		{ detail: '#262a36', lash: '#17181f' },
	),
	owl: pet(
		'Owl',
		'bird',
		['#a07a5c', '#fff0d8', '#6a4a38', '#f0b04a', '#fff0d8', '#f0a93c'],
		['cat', { size: -0.1, fat: -0.3 }, ['#8a6448', '#8a6448', '#a07a5c', '#6a4a38']],
		['puff', {}, ['#a07a5c', '#6a4a38', '#6a4a38']],
		{ f: 'sweep', t: 'small', c: '#8a6448', o: { snout: 'beak', eyes: 0.35, beak: -0.4 } },
		['#d98a1e', '#fff0a0'],
		{ style: 'ringed', detail: '#6a4a38' },
	),
	dragon: pet(
		'Dragon',
		'scales',
		['#4fb39c', '#fff0c4', '#1f6a66', '#2f8a80', '#ffcf9a', '#1f6a66'],
		['fin', {}, ['#ff9a6a', '#ffcf9a', '#ffcf9a', '#e8703a']],
		['dragon', {}, ['#4fb39c', '#fff0c4', '#ff9a6a']],
		{ f: 'none', t: 'none', c: '#4fb39c' },
		['#e06a2a', '#ffe88a'],
		{ pupil: 'slit', horns: ['swept', ['#fff0c8', '#e8c88a'], {}] },
	),
};
const NEW = {
	hyena: pet(
		'Hyena',
		'spots',
		['#cdab7e', '#6e5542', '#5a4636', '#4a3a30', '#e8c8a8', '#221a1a'],
		['hyena', { size: 0.1 }],
		['lion', { len: -0.4 }, ['#c2a27c', '#4a3a30', '#4a3a30']],
		{ f: 'none', t: 'small', c: '#5a4636' },
		['#8a5a1e', '#ffe08a'],
	),
	lion: pet(
		'Lion',
		'snout',
		['#e8b05c', '#fff0d2', '#8a4a24', '#e8b05c', '#fff0d2', '#6a3a30'],
		['bear', { size: -0.1 }],
		['lion', {}, ['#e8b05c', '#8a4a24', '#8a4a24']],
		{ f: 'none', t: 'none', c: '#8a4a24' },
		['#b0701a', '#ffe49a'],
	),
	lynx: pet(
		'Lynx',
		'spots',
		['#cdb394', '#fbf4e8', '#7a5c44', '#fbf4e8', '#f0dcc8', '#a86a60'],
		['lynx', { size: 0.1 }, ['#cdb394', '#f0dcc8', '#fbf4e8', '#2a2428']],
		['bob', {}, ['#cdb394', '#2a2428', '#2a2428']],
		{ f: 'none', t: 'none', c: '#cdb394' },
		['#7a9a3a', '#f0ffa8'],
		{ pupil: 'slit' },
	),
	cheetah: pet(
		'Cheetah',
		'leopard',
		['#f0bc68', '#fff6e4', '#3a2c28', '#fff6e4', '#fff0dc', '#2a2024'],
		['bear', { size: -0.55, pos: 0.7 }],
		['cat', { fat: 0.2, len: 0.3 }, ['#f0bc68', '#3a2c28', '#3a2c28']],
		{ f: 'none', t: 'small', c: '#f0bc68' },
		['#c07a1a', '#ffe28a'],
	),
	otter: pet(
		'Otter',
		'pale',
		['#7a523c', '#f4e4cc', '#5a3e30', '#5a3e30', '#c9a088', '#33262a'],
		['bear', { size: -0.85, pos: 1, tilt: 0.4 }],
		['beaver', { fat: -0.6, len: 0.3 }, ['#8a6248', '#8a6248', '#5a3e30']],
		{ f: 'none', t: 'small', c: '#8a6248' },
		['#3a2a28', '#c08a6a'],
	),
	beaver: pet(
		'Beaver',
		'pale',
		['#9a6038', '#e8c49a', '#5a3826', '#5a3826', '#d8a880', '#33241e'],
		['bear', { size: -0.8, pos: 0.8 }],
		['beaver', { fat: 0.4 }, ['#5a3a2a', '#4a2e22', '#4a2e22']],
		{ f: 'none', t: 'cheek', c: '#9a6038' },
		['#4a2e20', '#d8a070'],
	),
	squirrel: pet(
		'Squirrel',
		'pale',
		['#d0703a', '#fff0dc', '#a04a24', '#a04a24', '#ffd8bc', '#4a2a24'],
		['lynx', { size: -0.1, fat: -0.2 }, ['#d0703a', '#ffd8bc', '#fff0dc', '#a04a24']],
		['squirrel', { fat: 0.3 }, ['#d0703a', '#e89a5c', '#a04a24']],
		{ f: 'none', t: 'none', c: '#d0703a' },
		['#3a2620', '#d08a5a'],
	),
	hamster: pet(
		'Hamster',
		'snout',
		['#f2b872', '#fffaf0', '#c98844', '#ffffff', '#ffc8c0', '#e88a90'],
		['mouse', { size: -0.75, pos: 0.35 }],
		['puff', { size: -0.5 }, ['#fffaf0', '#fffaf0', '#fffaf0']],
		{ f: 'none', t: 'none', c: '#f2b872' },
		['#2e2028', '#a8708a'],
	),
	bat: pet(
		'Bat',
		'pale',
		['#5c4a66', '#cbb0c8', '#33283e', '#33283e', '#e8a8b4', '#33283e'],
		['fox', { size: 0.8, fat: 0.4 }, ['#5c4a66', '#e8a8b4', '#cbb0c8', '#33283e']],
		null,
		{ f: 'none', t: 'mane', c: '#5c4a66' },
		['#a8284a', '#ff9aa8'],
		{ slots: { wings: ['bat', ['#4a3a56', '#7a5a80', '#33283e'], {}] } },
	),
	pig: pet(
		'Pig',
		'plain',
		['#f8b4b4', '#ffd8d0', '#e88a92', '#c9707a', '#ffd0cc', '#f08a94'],
		['folded', { size: -0.1 }],
		['cat', { curl: 1, fat: -0.7, len: -0.5 }, ['#f8b4b4', '#f8b4b4', '#f8b4b4']],
		{ f: 'none', t: 'none', c: '#f8b4b4' },
		['#4a3a6a', '#c0b0f0'],
	),
	boar: pet(
		'Boar',
		'pale',
		['#6a5248', '#a88a74', '#3a2c2a', '#3a2c2a', '#a88a74', '#8a5a50'],
		['wolf', { size: -0.3 }],
		['lion', { len: -0.5 }, ['#6a5248', '#3a2c2a', '#3a2c2a']],
		{ f: 'none', t: 'mane', c: '#3a2c2a' },
		['#a84a1e', '#ffc07a'],
	),
	horse: pet(
		'Horse',
		'pale',
		['#a86a42', '#f4e2cc', '#5a3626', '#4a2e24', '#e0b898', '#4a302a'],
		['horse', {}],
		['horse', {}, ['#4a2c20', '#4a2c20', '#4a2c20']],
		{ f: 'none', t: 'none', c: '#4a2c20' },
		['#4a2c1e', '#d8a070'],
		{ slots: { pawfeet: ['hoof', ['#4a302a', '#4a302a', '#4a302a'], {}] } },
	),
	goat: pet(
		'Goat',
		'pale',
		['#e8e0d4', '#ffffff', '#a8988a', '#6a5a52', '#f4c8b8', '#8a5a58'],
		['goat', {}],
		['bob', {}, ['#ffffff', '#ffffff', '#ffffff']],
		{ f: 'none', t: 'none', c: '#f8f4ec' },
		['#c0963a', '#fff0b0'],
		{ pupil: 'goat', horns: ['curved', ['#8a7a6a', '#5a4e46'], {}] },
	),
	elephant: pet(
		'Elephant',
		'plain',
		['#9aa4b8', '#c8d0de', '#6a7488', '#7a8498', '#e8b8c0', '#6a7488'],
		null,
		['rat', { len: -0.4 }, ['#9aa4b8', '#5a6274', '#5a6274']],
		{ f: 'none', t: 'none', c: '#6a7488' },
		['#4a4a7a', '#b8b8f0'],
	),
	hippo: pet(
		'Hippo',
		'snout',
		['#a894a8', '#e8b8bc', '#7a6880', '#7a6880', '#e8b8bc', '#6a5468'],
		['bear', { size: -0.7 }],
		['cat', { len: -0.8, fat: 0.3 }, ['#a894a8', '#a894a8', '#a894a8']],
		{ f: 'none', t: 'none', c: '#a894a8' },
		['#4a3a4a', '#c8a0c0'],
	),
	frog: pet(
		'Frog',
		'pale',
		['#7cc25a', '#f0f4b8', '#3f8a44', '#f0a83c', '#f0f4b8', '#3f7a3a'],
		null,
		null,
		{ f: 'none', t: 'none', c: '#7cc25a' },
		['#e09a1e', '#fff08a'],
		{ pupil: 'goat' },
	),
	crocodile: pet(
		'Crocodile',
		'scales',
		['#5f8f56', '#e8e4b0', '#34603e', '#4a7a4a', '#e8e4b0', '#34603e'],
		null,
		['dragon', {}, ['#5f8f56', '#e8e4b0', '#34603e']],
		{ f: 'none', t: 'none', c: '#34603e' },
		['#d8a01e', '#fff08a'],
		{ pupil: 'slit' },
	),
	snake: pet(
		'Snake',
		'scales',
		['#e8c04a', '#fff4d0', '#b0502a', '#e8c04a', '#fff4d0', '#8a3a24'],
		null,
		['snake', {}, ['#e8c04a', '#b0502a', '#b0502a']],
		{ f: 'none', t: 'none', c: '#b0502a' },
		['#c03a2a', '#ffb070'],
		{ pupil: 'slit' },
	),
	gecko: pet(
		'Gecko',
		'spots',
		['#f0a850', '#fff2dc', '#ffe08a', '#d87838', '#fff2dc', '#8a4a2a'],
		null,
		['dragon', { fat: 0.4, len: -0.3 }, ['#f0a850', '#fff2dc', '#f0a850']],
		{ f: 'none', t: 'none', c: '#f0a850' },
		['#5a3a8a', '#d0b0ff'],
		{ pupil: 'slit' },
	),
	shark: pet(
		'Shark',
		'pale',
		['#7490ae', '#f4f8fa', '#4a6484', '#4a6484', '#f4f8fa', '#4a6484'],
		null,
		['shark', {}, ['#7490ae', '#f4f8fa', '#4a6484']],
		{ f: 'none', t: 'none', c: '#7490ae' },
		['#1e2a3a', '#6a8ab0'],
	),
	axolotl: pet(
		'Axolotl',
		'pale',
		['#ffc4d0', '#fff0f2', '#f08aa0', '#ffa8ba', '#fff0f2', '#e87a92'],
		null,
		['shark', { len: -0.2, fat: -0.3 }, ['#ffc4d0', '#f08aa0', '#f08aa0']],
		{ f: 'none', t: 'none', c: '#ffc4d0' },
		['#3a2438', '#c880a8'],
		{ style: 'clear' },
	),
	parrot: pet(
		'Parrot',
		'bird',
		['#e84a3a', '#fff4ea', '#2a6ad0', '#f8c83a', '#fff4ea', '#3a3440'],
		null,
		['bird', { len: 0.4 }, ['#e84a3a', '#2a6ad0', '#f8c83a']],
		{ f: 'none', t: 'small', c: '#e84a3a' },
		['#d8a81e', '#fff4b0'],
		{ coat: { cap: 0 }, slots: { pawfeet: ['bird', ['#3a3440', '#8a8494', '#8a8494'], {}] } },
	),
	crow: pet(
		'Crow',
		'plain',
		['#3a3c50', '#565a74', '#22242f', '#22242f', '#565a74', '#22242f'],
		null,
		['bird', {}, ['#3a3c50', '#22242f', '#22242f']],
		{ f: 'none', t: 'cheek', c: '#22242f' },
		['#7a5ac0', '#e0d0ff'],
		{ style: 'clear', slots: { pawfeet: ['bird', ['#22242f', '#3a3c50', '#3a3c50'], {}] } },
	),
	chicken: pet(
		'Chicken',
		'plain',
		['#fff6ea', '#ffffff', '#f0c890', '#f2a83a', '#ffffff', '#f2b23a'],
		null,
		['bird', { size: 0.1 }, ['#fff6ea', '#c8643a', '#c8643a']],
		{ f: 'none', t: 'cheek', c: '#fff6ea' },
		['#a83a1e', '#ffb07a'],
		{ slots: { pawfeet: ['bird', ['#d98a2a', '#f2b23a', '#f2b23a'], {}] } },
	),
	penguin: pet(
		'Penguin',
		'pale',
		['#3a4260', '#ffffff', '#f8c04a', '#2a3048', '#ffffff', '#2a3048'],
		null,
		['bird', { size: -0.6 }, ['#3a4260', '#3a4260', '#3a4260']],
		{ f: 'none', t: 'none', c: '#3a4260' },
		['#2a2a3a', '#8a90c0'],
	),
	toucan: pet(
		'Toucan',
		'pale',
		['#2e2c3a', '#fffbe8', '#f0503a', '#3a7ad0', '#fffbe8', '#2e2c3a'],
		null,
		['bird', {}, ['#2e2c3a', '#f0503a', '#fffbe8']],
		{ f: 'none', t: 'none', c: '#2e2c3a' },
		['#2a8ac0', '#b0f0ff'],
	),
	flamingo: pet(
		'Flamingo',
		'plain',
		['#ff9aa8', '#ffd0d4', '#f0607a', '#f0607a', '#ffd0d4', '#f0607a'],
		null,
		['bird', { size: -0.3 }, ['#ff9aa8', '#f0607a', '#f0607a']],
		{ f: 'none', t: 'small', c: '#ff9aa8' },
		['#d8b020', '#fff4a0'],
	),
	koala: pet(
		'Koala',
		'snout',
		['#a4a8b4', '#f2f2f4', '#6a6e7c', '#7a7e8c', '#f0d4d8', '#2e2c34'],
		['bear', { size: 0.75, fat: 0.8, pos: 0.55, fluff: 1 }, ['#a4a8b4', '#f0d4d8', '#ffffff', '#ffffff']],
		null,
		{ f: 'none', t: 'none', c: '#a4a8b4' },
		['#5a3a24', '#d8a878'],
	),
	sloth: pet(
		'Sloth',
		'pale',
		['#a48a6c', '#f0e0c4', '#6a5240', '#7a6450', '#f0e0c4', '#3a2c28'],
		null,
		['puff', { size: -0.6 }, ['#a48a6c', '#a48a6c', '#a48a6c']],
		{ f: 'none', t: 'cheek', c: '#8a7054' },
		['#3a2a22', '#a8805a'],
		{ slots: { pawhands: ['claw', ['#e8dcc8', '#6a5240', '#6a5240'], {}] } },
	),
	skunk: pet(
		'Skunk',
		'skunk',
		['#2e2c36', '#ffffff', '#ffffff', '#2e2c36', '#c8a8b0', '#1c1a22'],
		['bear', { size: -0.4 }],
		['squirrel', { fat: 0.7 }, ['#2e2c36', '#ffffff', '#ffffff']],
		{ f: 'none', t: 'cheek', c: '#ffffff' },
		['#6a3a8a', '#e0b0ff'],
	),
	hedgehog: pet(
		'Hedgehog',
		'snout',
		['#d8b490', '#fff4e2', '#7a5a46', '#a87e5e', '#f8d8c0', '#33262a'],
		['mouse', { size: -0.6 }],
		null,
		{ f: 'none', t: 'none', c: '#7a5a46' },
		['#2e2028', '#a07080'],
	),
	possum: pet(
		'Possum',
		'pale',
		['#a8a4a8', '#ffffff', '#5a5660', '#4a4650', '#f0b8bc', '#f08a96'],
		['mouse', { size: 0.1 }, ['#33303a', '#5a5660', '#ffffff', '#f0b8bc']],
		['rat', { len: 0.3 }, ['#f0b8bc', '#f0b8bc', '#f0b8bc']],
		{ f: 'none', t: 'small', c: '#a8a4a8' },
		['#22202a', '#7a7488'],
	),
	seal: pet(
		'Seal',
		'spots',
		['#c4ccd8', '#f6f8fa', '#8a94a8', '#a4aec0', '#f6f8fa', '#33343e'],
		null,
		['shark', { size: -0.4 }, ['#c4ccd8', '#8a94a8', '#8a94a8']],
		{ f: 'none', t: 'none', c: '#c4ccd8' },
		['#1e1e28', '#6a6a88'],
	),
};
Object.assign(SPECIES, NEW);

const BARE = { cheek: 0, neck: 0, top: 0, throat: 1 };
const FACES = {
	shiba: [{ tilt: 0.2 }, { muzzle: ['short'] }],
	wolf: [
		{ skull: 'block', tilt: 0.45, eyes: -0.2 },
		{ muzzle: ['wolf', 0, { len: 0.2 }], teeth: ['fangs'] },
		{ tilt: 0.5, top: 1, long: 0.3 },
	],
	caracal: [
		{ skull: 'wide', tilt: 0.5, gap: 0.3 },
		{ muzzle: ['cat'], nosetip: ['cat', ['#a8606a', '#5a3036']] },
		{ tilt: 0.5, broad: -0.4, flat: 0.6, cheek: 0, neck: 0, throat: 0.55 },
	],
	fox: [{ skull: 'taper', tilt: 0.6 }, { muzzle: ['fox'] }, { tilt: 0.7, broad: -0.3 }],
	redpanda: [
		{ skull: 'chubby', round: 0.3 },
		{ muzzle: ['short', 0, { size: -0.3, len: -0.4 }] },
		{ broad: 0.8, jaw: 0.7, cheek: 1, neck: 0.3 },
		{ tall: { cheekfur: ['sideburns', ['#fff0de', '#fff0de'], { size: 0.3 }] } },
	],
	cat: [
		{ skull: 'wide', gap: 0.4 },
		{ muzzle: ['cat'], nosetip: ['cat', ['#e88a8a', '#a84a58']], whiskers: ['whiskers'] },
	],
	siamese: [
		{ skull: 'taper', tilt: 0.5, gap: 0.3 },
		{ muzzle: ['cat'], whiskers: ['whiskers'] },
		{ tilt: 0.6, broad: -0.4 },
	],
	tiger: [
		{ skull: 'block', eyes: -0.3, gap: 0.3 },
		{
			muzzle: ['bigcat'],
			nosetip: ['cat', ['#e08a90', '#8a3a48']],
			cheekfur: ['sideburns', ['#fff4e4', '#fff4e4']],
			teeth: ['fangs'],
		},
		{ broad: 0.8, flat: 0.9, jaw: 0.8, throat: 0.9, cheek: 0.3 },
	],
	snowleopard: [
		{ skull: 'big', eyes: -0.1, gap: 0.3 },
		{
			muzzle: ['bigcat', 0, { size: -0.3 }],
			nosetip: ['cat', ['#c9808a', '#7a3a48']],
			whiskers: ['whiskers'],
		},
		{ broad: 0.6, flat: 1, jaw: 0.6, throat: 0.9, cheek: 0.4 },
	],
	raccoon: [
		{ skull: 'chubby', tilt: 0.2 },
		{ muzzle: ['fox', 0, { len: -0.35, wide: 0.3 }] },
		{ broad: 0.8, flat: 0.4, jaw: 0.5, cheek: 1, neck: 0.3 },
		{ tall: { cheekfur: ['sideburns', ['#f3f3f5', '#f3f3f5'], { size: 0.6, len: 0.3, high: 1 }] } },
	],
	badger: [
		{ skull: 'low', eyes: -0.5 },
		{ muzzle: ['wolf', 0, { size: -0.1 }], nosetip: ['wide'] },
		{ flat: 0.5 },
	],
	bear: [
		{ skull: 'big', eyes: -0.6, round: 0.6 },
		{ muzzle: ['bear'] },
		{ broad: 1, eyes: -0.4, round: 0.4, jaw: 0.9, flat: 0.3, throat: 1, neck: 0.7 },
	],
	panda: [
		{ skull: 'chubby', eyes: -0.5, round: 0.6, tufts: 'puff', fluff: 0.3, front: 'none', crown: 0.3 },
		{ muzzle: ['bear', 0, { size: -0.35, len: -0.4 }] },
		{ broad: 1, eyes: -0.3, round: 0.5, jaw: 1, throat: 1, neck: 0.6 },
	],
	rabbit: [
		{ skull: 'egg', gap: 0.6, tall: 0.5 },
		{ muzzle: ['rabbit'], teeth: ['buck'] },
		{ side: 0.3, round: 0.4 },
	],
	sheep: [
		{ skull: 'long', side: 0.4, droop: 0.25 },
		{ muzzle: ['sheep'], nosetip: ['cat', ['#a86a5a', '#6a3a34']] },
		{ side: 0.5, droop: 0.3 },
		{ tall: { crest: ['woolcap', ['#fffaf2']] } },
	],
	cow: [
		{ skull: 'long', side: 0.5, eyes: 0.1 },
		{ muzzle: ['cow'], nosetip: ['wide', ['#f0a8a4', '#8a4a4e']] },
		{ side: 0.6 },
	],
	deer: [
		{ skull: 'taper', side: 0.4, eyes: 0.3 },
		{ muzzle: ['deer'] },
		{ side: 0.5, eyes: 0.4, broad: -0.4 },
	],
	mouse: [
		{ skull: 'taper', round: 0.6, eyes: 0.1 },
		{ muzzle: ['rodent'], whiskers: ['whiskers'] },
		{ round: 0.7, broad: -0.2 },
	],
	duck: [{ skull: 'egg', round: 0.4, side: 0.2 }, { beak: ['duck'] }, { round: 0.5, top: 0.3 }],
	eagle: [
		{ skull: 'low', tilt: 0.5, eyes: -0.3 },
		{ beak: ['hawk'], browfur: ['hood', ['#262a36', '#262a36']] },
		{ tilt: 0.5, flat: 0.5, top: 0.7 },
	],
	owl: [
		{ skull: 'big', eyes: 0.9, round: 1, gap: -0.1 },
		{
			beak: ['owl'],
			browfur: ['browtufts', ['#6a4a38', '#6a4a38']],
			eyemark: ['mark_ring', ['#fff0d8'], { size: 0.4 }],
		},
		{ eyes: 1, round: 1, broad: 0.8, top: 0.3 },
	],
	dragon: [
		{ skull: 'block', tilt: 0.5 },
		{ muzzle: ['dragon'], crest: ['spikes', ['#ff9a6a']], teeth: ['fangs'] },
		{ tilt: 0.6, ...BARE },
	],
	hyena: [
		{ skull: 'taper', tilt: 0.35, eyes: -0.25, tufts: 'none' },
		{
			muzzle: ['wolf', 0, { wide: 0.45, len: 0.1, tall: 0.15 }],
			nosetip: ['wide'],
			crest: ['mohawk', ['#4a3a30', '#4a3a30'], { size: 0.25, len: 0.35 }],
			teeth: ['rows'],
		},
		{ broad: 0.1, tilt: 0.4, cheek: 0, neck: 0.8 },
	],
	lion: [
		{ skull: 'block', eyes: -0.3 },
		{
			muzzle: ['bigcat'],
			nosetip: ['cat', ['#8a4a44', '#4a2426']],
			mane: ['lionmane', ['#8a4a24', '#8a4a24']],
			chinfur: ['tuftchin', ['#fff0d2', '#fff0d2']],
		},
		{ broad: 0.5, ...BARE },
	],
	lynx: [
		{ skull: 'wide', tilt: 0.4 },
		{
			muzzle: ['cat', 0, { wide: 0.2 }],
			nosetip: ['cat', ['#a86a60', '#5a3030']],
			cheekfur: ['sideburns', ['#fbf4e8', '#fbf4e8'], { len: 0.8, size: 0.4 }],
			whiskers: ['whiskers'],
		},
		{ tilt: 0.4, cheek: 0, flat: 0.5, neck: 0.2 },
	],
	cheetah: [
		{ skull: 'egg', tilt: 0.3 },
		{ muzzle: ['cat', 0, { size: 0.2 }], eyemark: ['mark_tear', ['#3a2c28']] },
		{ broad: -0.7, flat: 0.8, long: 0.5, tilt: 0.3, cheek: 0, neck: 0, throat: 0.5, jaw: -0.3 },
	],
	otter: [
		{ skull: 'low', eyes: -0.45, gap: 0.7, round: 0.8, tufts: 'none', front: 'none' },
		{
			muzzle: ['otter', 0, { size: 0.35, wide: 0.35, smile: 0.7 }],
			nosetip: ['wide', ['#3a2a2c', '#1c1214'], { size: 0.35 }],
			whiskers: ['whiskers', 0, { len: 0.25 }],
		},
		{
			broad: 0.9,
			flat: 1,
			eyes: 0.35,
			round: 1,
			tall: 0.6,
			tilt: -0.5,
			gap: 0.5,
			side: 0.5,
			jaw: 0.7,
			long: 0.5,
			sleek: 0.6,
			...BARE,
		},
	],
	beaver: [
		{ skull: 'chubby', eyes: -0.5, round: 0.7, tufts: 'small' },
		{
			muzzle: ['otter', 0, { wide: -0.25, tall: 0.6, len: 0.4 }],
			nosetip: ['oval', ['#33241e', '#1a1210'], { size: -0.1 }],
			teeth: ['buck', ['#f7a94a'], { size: 1, len: 0.8, wide: 0.5 }],
			cheekfur: ['pouches', 0, { size: 0.35 }],
		},
		{ broad: 0.8, eyes: -0.4, round: 0.6, neck: 0.7, cheek: 0 },
	],
	squirrel: [
		{ skull: 'taper', side: 0.4, round: 0.5, eyes: 0.2 },
		{
			muzzle: ['rabbit', 0, { len: 0.5, size: -0.1 }],
			nosetip: ['button', ['#4a2a24', '#2a1614']],
			cheekfur: ['pouches', 0, { size: -0.3 }],
		},
		{ side: 0.4, round: 0.6 },
	],
	hamster: [
		{ skull: 'chubby', round: 0.8, eyes: -0.2, gap: 0.4 },
		{ muzzle: ['rabbit', 0, { size: -0.3 }], cheekfur: ['pouches', 0, { size: 0.9, wide: 0.4 }] },
		{ broad: 1, round: 0.8, jaw: 1, throat: 0.9, cheek: 0, neck: 0.3 },
	],
	bat: [{ skull: 'big', round: 0.4, eyes: -0.1 }, { muzzle: ['bat'], teeth: ['fangs'] }, { broad: 0.2 }],
	pig: [{ skull: 'chubby', eyes: -0.4, round: 0.4 }, { muzzle: ['pig'] }, { broad: 0.5, ...BARE }],
	boar: [
		{ skull: 'long', eyes: -0.6, tilt: 0.4 },
		{ muzzle: ['boar'], teeth: ['tusks'], crest: ['mohawk', ['#3a2c2a', '#3a2c2a'], { len: -0.3 }] },
		{ eyes: -0.4, tilt: 0.4 },
	],
	horse: [
		{ skull: 'long', side: 0.6 },
		{
			muzzle: ['horse'],
			forelock: ['forelock', ['#4a2c20', '#4a2c20']],
			mane: ['horsemane', ['#4a2c20', '#4a2c20']],
		},
		{ side: 0.7, broad: -0.5, long: 0.5, jaw: 0.35, ...BARE },
		{
			petit: {
				muzzle: ['horse', 0, { len: 0.8, size: 0.45, tall: 0.2 }],
				forelock: ['forelock', ['#4a2c20', '#4a2c20'], { size: 0.7, len: 0.5 }],
				mane: ['horsemane', ['#4a2c20', '#4a2c20'], { size: 0.6, len: 0.4 }],
			},
		},
	],
	goat: [
		{ skull: 'long', side: 0.7, droop: 0.15 },
		{
			muzzle: ['goat'],
			nosetip: ['cat', ['#8a5a58', '#4a2a2c']],
			chinfur: ['goatee', ['#ffffff', '#ffffff']],
		},
		{ side: 0.7, broad: -0.4, cheek: 0 },
	],
	elephant: [
		{ skull: 'big', eyes: -0.6, side: 0.5 },
		{ muzzle: ['trunk'], sideears: ['fanears', ['#e8b8c0']], teeth: ['ivorytusks'] },
		{ broad: 0.9, eyes: -0.5, ...BARE },
		{
			petit: {
				muzzle: ['trunk', 0, { len: 0.5, size: 0.5, high: 0.3 }],
				sideears: ['fanears', ['#e8b8c0'], { size: 0.8 }],
				teeth: ['none'],
			},
			tall: { sideears: ['fanears', ['#e8b8c0'], { size: 0.5 }] },
		},
	],
	hippo: [
		{ skull: 'low', eyes: -0.6, high: 0.7, side: 0.4 },
		{
			muzzle: ['cow', 0, { size: 0.5, wide: 0.7, tall: 0.5 }],
			nosetip: ['nostrils', ['#6a5468', '#4a3a4a']],
			teeth: ['under', 0, { size: 0.5 }],
		},
		{
			broad: 1,
			flat: 1,
			eyes: 0.1,
			round: 1,
			tall: 0.4,
			tilt: -0.4,
			high: 0.6,
			side: 0.7,
			domes: 0.8,
			jaw: 1,
			sleek: 0.35,
			...BARE,
		},
	],
	frog: [
		{ skull: 'low', eyes: 0.7, high: 1, side: 1, gap: 0.5, round: 1 },
		{ muzzle: ['frog', 0, { smile: 0.7 }] },
		{
			flat: 1,
			broad: 1,
			eyes: 1,
			high: 1,
			gap: 0.6,
			side: 0.9,
			round: 1,
			tall: 0.6,
			tilt: -0.5,
			domes: 1,
			jaw: 1,
			sleek: 0.75,
			...BARE,
		},
	],
	crocodile: [
		{ skull: 'low', eyes: -0.4, high: 0.8, side: 0.5, tilt: 0.4 },
		{
			muzzle: ['croc', 0, { smile: 0.9, wide: 0.2 }],
			teeth: ['rows'],
			crest: ['spikes', ['#34603e'], { size: 0.1 }],
			browfur: ['ridge', 0, { size: 0.5 }],
		},
		{
			flat: 1,
			high: 0.8,
			side: 1,
			eyes: 0.6,
			tilt: 0.45,
			domes: 1,
			jaw: 0.7,
			long: 0.7,
			broad: 0.3,
			sleek: 0.9,
			...BARE,
		},
	],
	snake: [
		{ skull: 'low', tilt: 0.75, side: 0.6, crown: -0.15, cheek: -0.3, eyes: -0.1, gap: 0.4 },
		{
			muzzle: ['snake', 0, { size: 0.3, wide: 0.3, smile: 0.9 }],
			tongue: ['forked', 0, { size: 0.5 }],
			teeth: ['fangs'],
			browfur: ['ridge', 0, { size: -0.1 }],
		},
		{ flat: 1, side: 1, tilt: 0.8, broad: 0.9, eyes: 0.5, jaw: 0.9, long: 0.8, sleek: 1, hood: 1, ...BARE },
	],
	gecko: [
		{ skull: 'egg', eyes: 0.9, round: 1, side: 0.7, gap: 0.5 },
		{ muzzle: ['lizard', 0, { len: -0.4 }], crest: ['spikes', ['#d87838'], { size: -0.6, len: -0.4 }] },
		{
			flat: 0.7,
			eyes: 1,
			round: 1,
			tall: 0.4,
			tilt: -0.25,
			side: 1,
			gap: 0.4,
			domes: 0.7,
			jaw: 0.6,
			broad: 0.5,
			long: 0.4,
			sleek: 0.85,
			...BARE,
		},
	],
	shark: [
		{ skull: 'taper', eyes: -0.6, round: 0.8, side: 0.7 },
		{
			muzzle: ['shark', 0, { smile: -0.6 }],
			teeth: ['rows'],
			crest: ['fin', ['#5f7a98'], { size: 0.3, len: 0.4 }],
			gills: ['slits'],
			browfur: ['ridge'],
		},
		{
			eyes: 0.1,
			round: 0.5,
			tilt: 0.35,
			side: 1,
			broad: -0.1,
			long: 1,
			jaw: 0.3,
			flat: 0.5,
			sleek: 0.8,
			...BARE,
		},
	],
	axolotl: [
		{ skull: 'low', eyes: -0.5, gap: 1, side: 0.5, round: 1 },
		{ muzzle: ['frog', 0, { size: -0.35, smile: 0.9 }], gills: ['gills', 0, { size: 0.5, len: 0.4 }] },
		{
			flat: 1,
			broad: 1,
			eyes: 0.2,
			gap: 1,
			side: 1,
			round: 1,
			tall: 0.6,
			tilt: -0.55,
			jaw: 1,
			sleek: 0.55,
			...BARE,
		},
	],
	parrot: [
		{ skull: 'egg', eyes: -0.2, round: 0.8, side: 0.4 },
		{ beak: ['parrot'], eyemark: ['mark_ring', ['#fff4ea']] },
		{ round: 0.8, side: 0.4, top: 0 },
	],
	crow: [
		{ tilt: 0.3, eyes: -0.2 },
		{
			beak: ['crow', ['#cdbf9f', '#6a2a3a', '#e87a8a', '#ab9d7f', '#4a4654'], { len: 0.55, size: 0.2 }],
			crest: ['mohawk', ['#22242f', '#22242f'], { len: -0.4 }],
		},
		{ tilt: 0.3, top: 0.5 },
	],
	chicken: [
		{ skull: 'egg', eyes: -0.3, round: 0.9, side: 0.5 },
		{ beak: ['chicken'] },
		{ round: 0.9, side: 0.5, broad: -0.5, top: 0 },
	],
	penguin: [
		{ skull: 'egg', eyes: -0.35, round: 0.9, crown: -0.2, gap: 0.3 },
		{
			beak: ['penguin', ['#f29a3c', '#8a3a44', '#ff8f9a', '#e0802a', '#f29a3c'], { size: 0.5, wide: 0.4 }],
			eyemark: ['mark_patch', ['#ffffff'], { size: 0.7 }],
		},
		{ round: 0.8, eyes: -0.1, jaw: 0.5, broad: 0.3, ...BARE },
	],
	toucan: [
		{ eyes: -0.4, round: 0.9, side: 0.5 },
		{ beak: ['toucan'], eyemark: ['mark_ring', ['#3a9ad8']] },
		{ round: 0.8, side: 0.5, cheek: 0, top: 0.3 },
	],
	flamingo: [
		{ skull: 'egg', eyes: -0.5, side: 0.5, crown: 0.3 },
		{ beak: ['flamingo'] },
		{
			side: 0.5,
			broad: -0.8,
			cheek: 0,
			top: 0,
			neck: 0,
			long: 0.5,
			jaw: -0.7,
			flat: 0.6,
			sleek: 0.55,
			throat: 0.55,
		},
	],
	koala: [
		{ skull: 'big', eyes: -0.8, round: 0.9, gap: 0.7, high: 0.2, tufts: 'puff', front: 'none' },
		{
			muzzle: ['rabbit', 0, { size: -0.45 }],
			nosetip: ['oval', ['#2e2c34', '#17161b'], { size: 0.95, tall: 0.35 }],
			cheekfur: ['pouches', 0, { size: 0.1 }],
		},
		{ broad: 1, eyes: -0.55, round: 0.9, gap: 0.5, high: 0.2 },
	],
	sloth: [
		{ skull: 'wide', eyes: -0.6, droop: 0.4, tilt: -0.5 },
		{ muzzle: ['short', 0, { size: -0.2, wide: 0.4 }], eyemark: ['mark_wing', ['#6a5240'], { size: 1 }] },
		{ droop: 0.4, tilt: -0.5, broad: 0.4 },
	],
	skunk: [
		{ skull: 'taper', eyes: -0.1, tilt: 0.2 },
		{ muzzle: ['fox', 0, { len: -0.6, size: -0.1 }] },
		{ broad: -0.1 },
	],
	hedgehog: [
		{ eyes: -0.4, round: 0.8 },
		{
			muzzle: ['rodent', 0, { len: -0.2 }],
			nosetip: ['button', ['#33262a', '#1a1214']],
			crest: ['quills', ['#7a5a46']],
		},
		{ eyes: -0.3, round: 0.7, top: 0 },
	],
	possum: [
		{ skull: 'long', eyes: -0.5, round: 0.8 },
		{ muzzle: ['rodent', 0, { len: 0.5, wide: 0.2 }], teeth: ['rows'], eyemark: ['mark_wing', ['#5a5660']] },
		{ eyes: -0.4, round: 0.7, broad: -0.5 },
	],
	seal: [
		{ skull: 'big', eyes: 0.3, round: 1, gap: 0.3 },
		{
			muzzle: ['seal', 0, { size: 0.25, smile: 0.6 }],
			whiskers: ['whiskers', 0, { len: 0.4 }],
			eyemark: ['mark_brow', ['#8a94a8']],
		},
		{
			eyes: 1,
			round: 1,
			tall: 0.7,
			tilt: -0.55,
			gap: 0.5,
			side: 0.5,
			broad: 0.6,
			flat: 0.8,
			jaw: 1,
			long: 0.5,
			sleek: 0.5,
			...BARE,
		},
	],
};
for (const k in SPECIES) {
	const p = SPECIES[k];
	const [small = {}, kit = {}, tall = {}, own = {}] = FACES[k] || [];
	const h = p.more.headform;
	p.own = own;
	/* parts that only one of the two figures has */ p.more.lashes = 0;
	Object.assign(h.o, small);
	p.more.coat.o = {
		cap: { fox: 0.35, wolf: 0.8, caracal: 0.3, redpanda: 0.25, bird: 0.35, shiba: 0.6 }[p.more.coat.s] ?? 0,
		...p.more.coat.o,
	};
	p.kit = kit;
	const smoothSkin = tall.throat && /^(pale|scales|spots)$/.test(p.more.coat.s);
	p.tall = {
		...(smoothSkin ? { coat: { ...p.more.coat, o: { ...p.more.coat.o, sweep: 1 } } } : {}),
		brows: 0,
		lashes: 0,
		headform: { s: 'mix', c: h.c, o: { how: 0.9, throat: 0.5, top: 0, ...tall } },
	};
}
// Everything about a face that an animal brings, for either figure type
export function layFace(c, k, ids) {
	const p = SPECIES[k];
	if (!p) return c;
	const kit = { ...p.kit, ...(c.kind === 'petit' ? p.own?.petit : p.own?.tall) };
	for (const id of ids) {
		const q = kit[id];
		const t = c[id];
		if (!t) continue;
		t.s = q ? q[0] : 'none';
		const col = q && (q[1] || KITSLOTS.find(s => s.id === id)?.map[q[0]]?.c);
		if (col) t.c = t.c.map((v, i) => col[i] ?? v);
		if (q?.[2]) Object.assign(t.o, named(id, q[0], q[2]));
	}
	if (c.kind !== 'petit')
		for (const q in p.tall)
			c[q] =
				typeof p.tall[q] === 'object' ? { ...c[q], ...JSON.parse(JSON.stringify(p.tall[q])) } : p.tall[q];
	c.headform.o = named('headform', c.headform.s, c.headform.o);
	return c;
}
// The body that goes with the face: figure sliders, paws or hooves, and wings
const BUILDS = {
	round: { belly: 0.8, bulk: 0.55, waist: 0.6, thighs: 0.5, hips: 0.3, feet: 0.25 },
	slim: { waist: -0.35, thighs: -0.25, bulk: -0.25, legs: 0.15 },
	small: { height: -0.65, hands: -0.15, bulk: -0.1 },
	tiny: { height: -1, belly: 0.35, waist: 0.3 },
	tall: { height: 0.5, legs: 0.45, waist: -0.15 },
	broad: { height: 0.35, shoulders: 0.6, chest: 0.5, biceps: 0.4, hands: 0.3, feet: 0.3 },
	long: { torso: 0.5, legs: -0.3, waist: -0.2 },
};
const BODY = {
	round: 'bear panda hippo elephant koala seal penguin owl beaver pig chicken',
	slim: 'cat siamese caracal cheetah lynx fox crow parrot gecko',
	small: 'raccoon redpanda squirrel skunk rabbit duck frog axolotl bat possum toucan',
	tiny: 'mouse hamster hedgehog',
	tall: 'horse deer goat flamingo hyena',
	broad: 'lion tiger boar wolf badger shark crocodile dragon cow',
	long: 'otter snake',
};
const FEET = {
	paw: 'shiba wolf caracal fox redpanda cat siamese tiger snowleopard raccoon badger bear panda rabbit mouse hyena lion lynx cheetah otter beaver squirrel hamster bat koala skunk hedgehog possum sloth',
	hoof: 'sheep cow deer pig boar horse goat',
	bird: 'duck eagle owl parrot crow chicken penguin toucan flamingo',
};
const has = (map, k) => Object.keys(map).find(n => map[n].split(' ').includes(k));
for (const k in SPECIES) {
	const p = SPECIES[k];
	const [m, , mark, e] = p.more.coat.c;
	const ns = p.more.headform.c[0];
	const f = has(FEET, k);
	const pad = p.slots.ears[1]?.[1] || '#f0b0a8';
	p.build = BUILDS[has(BODY, k)] || {};
	if (f && !p.slots.pawfeet)
		p.slots.pawfeet =
			f === 'bird'
				? ['bird', [mark, e, e], {}]
				: f === 'hoof'
					? ['hoof', [ns, ns, ns], {}]
					: ['paw', [ns, pad, pad], {}];
	if (f === 'paw' && !p.slots.pawhands) p.slots.pawhands = ['paw', [ns, pad, pad], {}];
	if (/^(eagle|owl|parrot|crow|toucan|flamingo)$/.test(k))
		p.slots.wings = ['feather', [m, p.more.coat.c[2], p.more.coat.c[2]], { size: -0.35 }];
	for (const id of ['wings', 'pawhands', 'pawfeet']) p.slots[id] ||= ['none'];
}
// Gives c the build of its animal, unless the person has already changed the figure themselves
export function layBuild(c, k, was) {
	const own = q =>
		JSON.stringify(
			Object.entries(q || {})
				.filter(e => e[1])
				.sort(),
		);
	if (own(c.shape) === own({}) || own(c.shape) === own(SPECIES[was]?.build))
		c.shape = { ...(SPECIES[k]?.build || {}) };
	return c;
}

export function vary(c, r = Math.random) {
	const n = (o, k, by, lo = -1, hi = 1) => {
		if (o) o[k] = Math.max(lo, Math.min(hi, Math.round(((+o[k] || 0) + (r() * 2 - 1) * by) * 100) / 100));
	};
	const any = L => L[Math.floor(r() * L.length)];
	const h = c.headform.o;
	const on = id => (c[id] && c[id].s !== 'none' ? c[id].o : null);
	for (const [k, by] of [
		['eyes', 0.3],
		['high', 0.35],
		['gap', 0.3],
		['round', 0.35],
		['tall', 0.3],
		['tilt', 0.3],
	])
		n(h, k, by);
	if (r() < 0.2) h.droop = Math.round(r() * 35) / 100;
	if (c.headform.s === 'critter') {
		for (const [k, by] of [
			['crown', 0.35],
			['cheek', 0.4],
			['fluff', 0.4],
			['flen', 0.5],
			['fwide', 0.5],
			['fdrop', 0.5],
			['lock', 0.4],
		])
			n(h, pageKey('headform', 'critter', k), by);
		if (h.tufts !== 'none' && r() < 0.6)
			h.tufts = any(['cheek', 'small', 'mane', 'swept', 'spiky', 'long', 'puff']);
		if (h.front !== 'none' && h.front !== 'wool' && r() < 0.7)
			h.front = any(['curl', 'swirl', 'spikes', 'sweep']);
	} else {
		for (const k of ['broad', 'flat']) n(h, k, 0.35);
		for (const k of ['cheek', 'neck'].map(k => pageKey('headform', c.headform.s, k)))
			if (h[k]) n(h, k, 0.4, 0.1, 1);
	}
	for (const k of ['size', 'len', 'wide', 'tall', 'high']) {
		n(on('muzzle'), k, 0.35);
		n(on('beak'), k, 0.3);
	}
	for (const id of ['nosetip', 'whiskers', 'teeth', 'browfur', 'crest', 'mane', 'cheekfur'])
		n(on(id), 'size', 0.4);
	for (const k of ['size', 'len', 'fat']) {
		n(on('ears'), k, 0.3);
		n(on('tail'), k, 0.3);
	}
	n(on('coat'), 'sock', 0.5);
	if (c.browfur && c.browfur.s === 'none' && r() < 0.3) {
		c.browfur.s = any(['browpuffs', 'browlong']);
		c.browfur.c = c.browfur.c.map(() => c.coat.c[1]);
	}
	return c;
}
Object.assign(petit.species, SPECIES);
