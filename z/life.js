// Personality and performance
import { Touch } from './touch.js';
import * as THREE from 'three';
import { H, clamp, lerp, smooth } from './avatar.js';
import { isLoop, isGait, KEYED } from './motion.js';
import { clearArms } from './hull.js';
import { stretch, FIN } from './keys.js';
import * as MOVES from './moves.js';
import { via, door, lock, bank, inStep } from './footwork.js';
import * as EMOTES from './emotes.js';
const Q = THREE.Quaternion;
const V = THREE.Vector3;
const E = new THREE.Euler();
const R = Math.random;
const rnd = (a, b) => a + R() * (b - a);
const pick = a => a[Math.floor(R() * a.length)];
const PI = Math.PI;
const sin = Math.sin;
const exp = Math.exp;

// idle: [clip, left hand, right hand, weight]
export const PERSONA = {
	cool: {
		n: 'Cool',
		about: 'Hands in pockets, unbothered, half a smile.',
		idle: [
			['idle-subtle', 'pocket', 'pocket', 3],
			['idle-subtle', 'pocket', 'hang', 2],
			['idle-foldarms', '', '', 1],
		],
		fid: ['idle-shakeoff', 'head-nod', 'yes'],
		walk: ['walk-cool', 1],
		run: ['run-cool', 1],
		st: { w: 0.74, toe: 0.16, side: 0.04, roll: 0.1, bend: 0 },
		face: { brw_angry: 0.12, eye_fun: 0.3, mth_fun: 0.38 },
		move: { mth_fun: 0.45 },
		runf: { brw_angry: 0.5, eye_angry: 0.35, mth_fun: 0.35 },
		spark: { brw_fun: 0.5, eye_fun: 0.7, mth_fun: 0.95 },
		blink: [2.6, 5.5],
		gaze: 0.55,
		head: 0.38,
		breath: 0.8,
		sway: 0.7,
		lag: 1.15,
		shift: [5, 10],
		wag: [0.16, 0.55],
		bob: 0.9,
		lean: [
			['C_Head', -0.04, 0, 0.07],
			['C_Chest', -0.03, 0.06, 0],
			['S_Shoulder', 0, 0, -0.05],
		],
		poke: {
			f: { brw_surprised: 0.6, eye_spread: 0.35, mth_neutral: 0.4 },
			k: 0.5,
			clip: 'head-nod',
			wait: 0.9,
		},
		spin: { f: { eye_close: 1, brw_sorrow: 0.4, mth_neutral: 0.4 }, clip: null },
	},
	cheerful: {
		n: 'Cheerful',
		about: 'Bounces on the spot and waves at everyone.',
		idle: [
			['idle-a', 'loose', 'loose', 2],
			['idle-a', 'hip', 'hip', 2],
			['idle-a', 'back', 'back', 1],
		],
		fid: ['greeting', 'cheer-one-arms', 'dance-simple', 'clapping', 'yes'],
		walk: ['walk-cheerful', 1],
		run: ['run-cheerful', 1, 'wing', 'wing'],
		st: { w: 0.62, toe: 0.1, side: 0.026, roll: 0.06, bend: 0, bounce: 0.008 },
		face: { brw_joy: 0.55, eye_fun: 0.4, mth_fun: 0.95 },
		move: { eye_fun: 0.5, mth_fun: 1 },
		runf: { brw_joy: 0.8, eye_fun: 0.6, mth_fun: 1 },
		spark: { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 },
		blink: [2, 4.4],
		gaze: 1,
		head: 0.55,
		breath: 1.25,
		sway: 1.5,
		lag: 1,
		shift: [2.4, 4.5],
		wag: [0.34, 1.7],
		bob: 1.25,
		lean: [
			['C_Head', -0.04, 0, -0.09],
			['C_Chest', -0.04, 0, 0],
			['S_Shoulder', 0, 0, 0.02],
		],
		poke: { f: { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 }, k: 0.8, clip: 'cheer-one-arms', wait: 0.25 },
		spin: { f: { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 }, clip: 'clapping' },
	},
	shy: {
		n: 'Shy',
		about: 'Folds in small, toes in, looks away.',
		idle: [
			['idle-subtle', 'clasp', 'clasp', 3],
			['idle-subtle', 'elbow', 'hang', 2],
			['idle-subtle', 'back', 'back', 1],
		],
		fid: ['confused', 'shiver'],
		walk: ['walk-shy', 1],
		run: ['run-shy', 1, 'clutch', 'clutch'],
		st: { w: 0.46, toe: -0.17, side: 0.012, roll: 0.03, bend: 0.001, knee: 9 },
		face: { brw_sorrow: 0.65, eye_sorrow: 0.22, mth_neutral: 0.35 },
		move: { brw_sorrow: 0.7 },
		runf: { brw_sorrow: 0.9, eye_sorrow: 0.3, mth_neutral: 0.4 },
		spark: { brw_sorrow: 0.5, eye_fun: 0.55, mth_fun: 0.7 },
		blink: [1.9, 4],
		gaze: 0.35,
		avoid: 1,
		head: 0.28,
		breath: 1.35,
		sway: 0.6,
		lag: 0.85,
		shift: [3, 6],
		wag: [0.1, 0.8],
		bob: 0.7,
		lean: [
			['C_Head', 0.11, 0.14, 0.07],
			['C_Chest', 0.04, 0, 0],
			['S_Shoulder', 0, -0.12, 0.1],
			['S_UpperArm', 0, 0, -0.1],
		],
		poke: { f: { eye_spread: 0.7, brw_sorrow: 0.9, mth_o: 0.55 }, k: 1.3, clip: 'shiver', wait: 0.15 },
		spin: { f: { eye_close: 1, brw_sorrow: 1, mth_down: 0.4 }, clip: 'dizzy' },
	},
	grumpy: {
		n: 'Grumpy',
		about: 'Arms crossed, foot tapping, done with this.',
		idle: [
			['idle-foldarms', '', '', 4],
			['idle-a', 'hip', 'hang', 1],
		],
		fid: ['angry', 'reject', 'insult'],
		walk: ['walk-grumpy', 1],
		run: ['run-grumpy', 1],
		st: { w: 0.86, toe: 0.22, side: 0.018, roll: 0.035, bend: 0 },
		face: { brw_angry: 0.9, eye_angry: 0.6, mth_down: 0.7 },
		move: { brw_angry: 1 },
		runf: { brw_angry: 1, eye_angry: 0.8, mth_down: 0.5 },
		spark: { eye_close: 1, brw_angry: 0.8, mth_down: 0.9 },
		blink: [3, 6],
		gaze: 0.75,
		head: 0.5,
		breath: 1.1,
		sway: 0.5,
		lag: 0.8,
		shift: [6, 12],
		wag: [0.22, 2.6],
		bob: 1.1,
		tap: 1,
		lean: [
			['C_Head', 0.08, 0, 0.03],
			['S_Shoulder', 0, 0, 0.07],
		],
		poke: { f: { brw_angry: 1, eye_angry: 1, mth_down: 1 }, k: 0.6, clip: 'reject', wait: 0.2 },
		spin: { f: { brw_angry: 1, eye_angry: 1, mth_down: 0.9 }, clip: 'angry' },
	},
	sleepy: {
		n: 'Sleepy',
		about: 'Nodding off on their feet.',
		idle: [
			['idle-subtle', 'hang', 'hang', 3],
			['idle-subtle', 'pocket', 'hang', 1],
			['idle-subtle', 'hang', 'eye', 1],
		],
		fid: ['chest-open', 'idle-shakeoff'],
		walk: ['walk-sleepy', 1],
		run: ['run-sleepy', 1],
		st: { w: 0.6, toe: 0.08, side: 0.04, roll: 0.07, bend: 0.002, slow: 1, knee: 12 },
		face: { eye_sorrow: 0.85, brw_sorrow: 0.4, mth_neutral: 0.3 },
		move: { eye_sorrow: 0.85 },
		runf: { eye_sorrow: 0.7, brw_sorrow: 0.8, mth_neutral: 0.4 },
		spark: { eye_close: 1, brw_sorrow: 0.6, mth_a: 0.75 },
		blink: [2.2, 4.4],
		slow: 2.4,
		gaze: 0.25,
		head: 0.2,
		breath: 0.55,
		sway: 2.0,
		lag: 1.6,
		shift: [4, 8],
		wag: [0.08, 0.32],
		bob: 0.7,
		nod: 1,
		lean: [
			['C_Head', 0.14, 0.06, 0.14],
			['C_Chest', 0.06, 0, 0],
			['S_Shoulder', 0, 0, -0.09],
		],
		poke: { f: { eye_spread: 0.6, brw_surprised: 0.8, mth_o: 0.5 }, k: 1.1, clip: 'chest-open', wait: 0.8 },
		spin: { f: { eye_close: 1, brw_sorrow: 0.7, mth_neutral: 0.4 }, clip: 'dizzy' },
	},
	proud: {
		n: 'Proud',
		about: 'Hands on hips, chest out, chin up.',
		idle: [
			['idle-a', 'hip', 'hip', 3],
			['idle-foldarms', '', '', 1],
			['idle-a', 'hip', 'hang', 1],
		],
		fid: ['victory-fist-pump', 'salute', 'yes'],
		walk: ['walk-proud', 1],
		run: ['run-proud', 1],
		st: { w: 0.98, toe: 0.24, side: 0.01, roll: 0.02, bend: 0 },
		face: { brw_fun: 0.55, eye_fun: 0.35, mth_fun: 0.85 },
		move: { mth_fun: 0.9 },
		runf: { brw_angry: 0.35, eye_fun: 0.3, mth_fun: 0.7 },
		spark: { eye_close: 1, brw_fun: 0.7, mth_fun: 1 },
		blink: [2.4, 5],
		gaze: 0.8,
		head: 0.45,
		breath: 1.05,
		sway: 0.4,
		lag: 1,
		shift: [7, 13],
		wag: [0.14, 0.8],
		bob: 1.1,
		lean: [
			['C_Head', -0.08, 0, 0.03],
			['C_Chest', -0.07, 0, 0],
			['C_UpperChest', -0.02, 0, 0],
			['S_Shoulder', 0, 0.1, -0.05],
		],
		poke: { f: { brw_surprised: 0.7, eye_spread: 0.3, mth_neutral: 0.4 }, k: 0.5, clip: 'salute', wait: 0.4 },
		spin: { f: { brw_surprised: 1, eye_spread: 0.5, mth_o: 0.55 }, clip: 'victory-fist-pump' },
	},
	chaotic: {
		n: 'Chaotic',
		about: 'Cannot stand still, might backflip.',
		idle: [
			['idle-a', 'nape', 'nape', 3],
			['idle-a', 'hip', 'loose', 2],
			['fighting-idle', '', '', 1],
		],
		fid: ['dab', 'dance-body-roll', 'dance-charleston', 'backflip', 'kick-spin'],
		walk: ['walk-chaotic', 1],
		run: ['run-chaotic', 1, 'trail', 'trail'],
		st: { w: 0.92, toe: 0.2, side: 0.05, roll: 0.1, bend: 0.003, bounce: 0.012 },
		face: { brw_fun: 0.7, eye_spread: 0.3, mth_fun: 1 },
		move: { mth_fun: 1 },
		runf: { brw_fun: 0.9, eye_fun: 0.4, mth_fun: 1 },
		spark: { eye_joy: 1, brw_joy: 0.9, mth_joy: 1, ha_fung1_up: 1 },
		blink: [1.7, 3.8],
		gaze: 1.5,
		head: 0.6,
		breath: 1.7,
		sway: 2.2,
		lag: 0.85,
		shift: [1.1, 2.4],
		wag: [0.42, 2.6],
		bob: 1.4,
		twitch: 1,
		lean: [
			['C_Head', -0.02, 0.08, -0.24],
			['C_Chest', 0.03, 0, 0.05],
		],
		poke: {
			f: { eye_joy: 1, brw_joy: 0.9, mth_joy: 1, ha_fung1_up: 1 },
			k: 1.5,
			clip: 'backflip',
			wait: 0.12,
		},
		spin: { f: { eye_joy: 1, brw_joy: 0.9, mth_joy: 1, ha_fung1_up: 1 }, clip: 'dance-charleston' },
	},
	elegant: {
		n: 'Elegant',
		about: 'One hip out, slow and poised.',
		idle: [
			['idle-subtle', 'hip', 'hang', 3],
			['idle-subtle', 'back', 'back', 2],
			['idle-subtle', 'elbow', 'chin', 2],
		],
		fid: ['idle-talking', 'greeting'],
		walk: ['walk-elegant', 1],
		run: ['run-elegant', 1],
		st: { w: 0.4, toe: 0.12, side: 0.046, roll: 0.125, bend: 0, cross: 0.035, knee: 4 },
		face: { brw_joy: 0.35, eye_fun: 0.45, mth_fun: 0.55 },
		move: { mth_fun: 0.6 },
		runf: { brw_joy: 0.3, eye_fun: 0.3, mth_fun: 0.4 },
		spark: { eye_close: 1, brw_joy: 0.4, mth_fun: 0.75 },
		blink: [2.2, 4.5],
		gaze: 0.6,
		head: 0.4,
		breath: 0.8,
		sway: 0.8,
		lag: 1.3,
		shift: [6, 11],
		wag: [0.16, 0.45],
		bob: 0.8,
		lean: [
			['C_Head', -0.02, -0.07, 0.08],
			['C_Chest', -0.03, 0.05, 0],
			['S_Shoulder', 0, 0.04, -0.05],
		],
		poke: { f: { brw_surprised: 0.6, eye_spread: 0.3, mth_neutral: 0.4 }, k: 0.4, clip: 'reject', wait: 0.5 },
		spin: { f: { eye_close: 1, brw_sorrow: 0.4, mth_neutral: 0.4 }, clip: null },
	},
};

export const direct = (who, parts) => {
	const p = PERSONA[who];
	for (const k in parts) p[k] = k === 'poke' || k === 'spin' ? { ...p[k], ...parts[k] } : parts[k];
	return p;
};
for (const T of [MOVES.WHO, EMOTES.WHO]) for (const who in T || {}) if (PERSONA[who]) direct(who, T[who]); // the animators' own walks and runs
// The face that goes with each clip
export const MOOD = {
	greeting: { brw_joy: 0.8, eye_fun: 0.7, mth_joy: 0.8 },
	'cheer-one-arms': { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 },
	'cheer-two-arms': { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 },
	clapping: { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 },
	victory: { eye_joy: 1, brw_joy: 0.9, mth_joy: 0.9 },
	'victory-fist-pump': { brw_joy: 0.8, eye_fun: 0.7, mth_joy: 0.85 },
	'dance-simple': { brw_joy: 0.6, eye_fun: 0.6, mth_fun: 1 },
	'dance-arm-pump': { brw_fun: 0.7, eye_fun: 0.6, mth_fun: 1 },
	'dance-body-roll': { brw_fun: 0.4, eye_fun: 0.7, mth_fun: 0.8 },
	'dance-charleston': { brw_joy: 0.8, eye_fun: 0.7, mth_fun: 1 },
	'dance-reach-hip': { brw_fun: 0.5, eye_fun: 0.6, mth_fun: 0.9 },
	moonwalk: { brw_fun: 0.6, eye_fun: 0.6, mth_fun: 0.9 },
	angry: { brw_angry: 1, eye_angry: 0.9, mth_down: 0.9 },
	insult: { brw_angry: 0.4, eye_fun: 0.5, mth_fun: 0.8 },
	reject: { brw_angry: 0.6, eye_angry: 0.5, mth_down: 0.7 },
	confused: { brw_sorrow: 0.8, eye_spread: 0.2, mth_neutral: 0.5 },
	shiver: { brw_sorrow: 1, eye_sorrow: 0.5, mth_down: 0.4 },
	'tired-hunched': { eye_sorrow: 0.9, brw_sorrow: 0.8, mth_neutral: 0.4 },
	dab: { brw_fun: 0.5, eye_fun: 0.6, mth_fun: 0.9 },
	backflip: { brw_fun: 0.6, eye_fun: 0.4, mth_fun: 1 },
	roll: { brw_angry: 0.6, eye_angry: 0.4, mth_neutral: 0.4 },
	'kick-spin': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'kick-roundhouse': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'kick-front': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'punch-cross': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'punch-jab': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'fighting-left-jab': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'fighting-right-jab': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'fighting-idle': { brw_angry: 0.85, eye_angry: 0.5, mth_neutral: 0.4 },
	'hit-head': { eye_close: 1, brw_sorrow: 1, mth_down: 0.5 },
	'hit-chest': { eye_close: 1, brw_sorrow: 1, mth_o: 0.55 },
	dizzy: { eye_close: 1, brw_sorrow: 0.8, mth_neutral: 0.4 },
	'sit-ground-crying': { eye_close: 1, brw_sorrow: 1, mth_down: 0.6 },
	sleeping: { eye_close: 1, mth_neutral: 0.4 },
	meditate: { eye_close: 1, mth_fun: 0.35 },
	'chest-open': { eye_close: 1, brw_sorrow: 0.5, mth_a: 0.8 },
	salute: { brw_angry: 0.2, eye_fun: 0.2, mth_fun: 0.5 },
	'power-up': { brw_angry: 1, eye_angry: 0.8, mth_neutral: 0.4 },
	yes: { brw_joy: 0.5, eye_fun: 0.6, mth_fun: 0.95 },
	singing: { brw_joy: 0.5, eye_fun: 0.5, mth_fun: 0.3 },
};
const TALK = /talking|singing|greeting|insult|reject/;
export function settle(f) {
	if (f.eye_joy) f.eye_close = (f.eye_close || 0) * (1 - f.eye_joy);
	for (const g of ['eye_', 'mth_', 'brw_']) {
		let s = 0;
		for (const z in f) if (z.startsWith(g)) s += f[z];
		if (s > 1) for (const z in f) if (z.startsWith(g)) f[z] /= s;
	}
	if ((f.mth_joy || 0) + (f.mth_a || 0) + (f.mth_i || 0) + (f.mth_e || 0) < 0.2) delete f.ha_fung1_up;
	return f;
}
export const SPEED = { 'kick-spin': 1.12, 'dance-body-roll': 1.05, greeting: 1.1, angry: 0.85 };

const HAND = {
	hang: {
		a: 'C_Chest',
		r: 0.978,
		d: [0.2, -0.975, 0.09],
		f: [-0.05, -0.985, 0.17],
		n: [-0.95, 0.02, -0.3],
		e: [0.35, 0.05, -0.94],
		c: 0.34,
	},
	loose: {
		a: 'C_Chest',
		r: 0.95,
		d: [0.34, -0.93, 0.1],
		f: [0.02, -0.96, 0.28],
		n: [-0.95, 0.02, -0.25],
		e: [0.45, 0.05, -0.89],
		c: 0.28,
	},
	pocket: {
		a: 'C_Hips',
		p: [0.112, -0.036, 0.012],
		f: [-0.14, -0.98, 0.06],
		n: [-1, 0.15, -0.1],
		e: [0.75, -0.1, -0.65],
		c: 0.7,
	},
	hip: {
		a: 'C_Spine',
		p: [0.172, 0.0, 0.012],
		f: [-0.32, -0.46, 0.83],
		n: [-0.92, -0.1, -0.38],
		e: [0.95, 0.05, -0.42],
		c: 0.2,
	},
	clasp: {
		a: 'C_Hips',
		p: [0.052, 0.0, 0.168],
		f: [-0.62, -0.76, 0.12],
		n: [-0.2, -0.02, -0.98],
		e: [0.75, -0.55, -0.35],
		c: 0.45,
	},
	back: {
		a: 'C_Hips',
		p: [0.07, 0.04, -0.158],
		f: [-0.86, -0.48, -0.12],
		n: [0.1, -0.1, -1],
		e: [0.85, -0.1, -0.5],
		c: 0.4,
	},
	nape: {
		a: 'C_Head',
		p: [0.112, 0.055, -0.088],
		f: [-0.78, 0.36, -0.5],
		n: [-0.3, -0.1, 0.95],
		e: [0.95, 0.42, -0.1],
		c: 0.3,
	},
	chin: {
		a: 'C_Head',
		p: [0.036, -0.104, 0.122],
		f: [-0.38, 0.88, -0.28],
		n: [-0.35, -0.05, -0.94],
		e: [0.25, -0.95, 0.15],
		c: 0.75,
	},
	eye: {
		a: 'C_Head',
		p: [0.092, 0.0, 0.122],
		f: [-0.72, 0.62, -0.3],
		n: [-0.1, -0.35, -0.93],
		e: [0.55, -0.85, 0.15],
		c: 0.7,
	},
	trail: {
		a: 'C_Chest',
		p: [0.205, -0.085, -0.39],
		f: [0.1, -0.22, -0.97],
		n: [-0.92, 0.3, -0.1],
		e: [0.55, 0.35, -0.55],
		c: 0.15,
		g: 0.03,
	},
	wing: {
		a: 'C_UpperChest',
		p: [0.485, 0.07, -0.04],
		f: [0.93, 0.2, -0.1],
		n: [0, -0.95, 0.25],
		e: [0.1, -0.55, -0.8],
		c: 0.1,
		g: 0.05,
	},
	clutch: {
		a: 'C_Chest',
		p: [0.048, 0.06, 0.165],
		f: [-0.72, 0.68, -0.12],
		n: [-0.45, -0.3, -0.84],
		e: [0.55, -0.8, 0.05],
		c: 0.85,
		g: 0.012,
	},
	elbow: {
		a: 'C_Chest',
		p: [-0.058, -0.01, 0.15],
		f: [-0.97, 0.1, -0.14],
		n: [0.05, 0.35, -0.93],
		e: [0.7, -0.7, -0.05],
		c: 0.45,
	},

	peace: {
		a: 'C_UpperChest',
		p: [0.17, 0.045, 0.15],
		q: [0.215, -0.03, 0.19],
		f: [0.06, 0.98, 0.18],
		n: [0.1, -0.16, 0.98],
		e: [0.5, -0.85, -0.1],
		s: 'peace',
	},
	thumb: {
		a: 'C_UpperChest',
		p: [0.135, -0.075, 0.225],
		q: [0.15, -0.11, 0.27],
		f: [-0.34, 0.1, 0.93],
		n: [-0.93, 0.05, -0.35],
		e: [0.72, -0.62, -0.3],
		s: 'thumb',
	},
};
const POSED = Object.keys(HAND);
const LAGB = [
	['C_Spine', 11, 0.9],
	['C_Chest', 9, 0.74],
	['C_UpperChest', 8.2, 0.68],
	['C_Neck', 7.6, 0.64],
	['C_Head', 6.6, 0.58],
	['L_Shoulder', 9.5, 0.75],
	['R_Shoulder', 9.5, 0.75],
	['L_UpperArm', 8.8, 0.66],
	['R_UpperArm', 8.8, 0.66],
	['L_LowerArm', 8.2, 0.6],
	['R_LowerArm', 8.2, 0.6],
	['L_Hand', 6.8, 0.54],
	['R_Hand', 6.8, 0.54],
];
const wrapA = a => Math.atan2(sin(a), Math.cos(a));

const fadeX = u => (u >= 1 ? 0 : 1 - u * u * u * (10 - u * (15 - 6 * u)));
const fadeV = u => (u >= 1 ? 0 : u - u * u * u * (6 - u * (8 - 3 * u)));
// Turn one direction towards another by the share t
const toward = (a, b, t, M, key) => {
	const ax = new V().crossVectors(a, b);
	const s = ax.length();
	const g = Math.atan2(s, a.dot(b));
	const p = M[key];
	if (s < 1e-4) {
		if (g < 1) {
			M[key] = null;
			return b.clone();
		}
		if (p) ax.copy(p).normalize();
		else ax.set(0, 1, 0);
		ax.addScaledVector(a, -ax.dot(a)).normalize();
	} else ax.divideScalar(s);
	const r1 = ax.clone().multiplyScalar(g);
	const r2 = ax.clone().multiplyScalar(g - PI * 2);
	const r = p && r2.distanceTo(p) < r1.distanceTo(p) ? r2 : r1;
	M[key] = r;
	const n = r.length();
	return n < 1e-6
		? a.clone()
		: a
				.clone()
				.applyAxisAngle(ax.copy(r).divideScalar(n), n * t)
				.normalize();
};
// Bring a direction along while the line it belongs to swings from one heading to another
const along = (v, from, to) => v.clone().applyQuaternion(new Q().setFromUnitVectors(from, to));
// The same around a fixed axis: a single angle that never jumps
const spinTo = (a, b, axis, t, M, key) => {
	const x = a.clone().addScaledVector(axis, -a.dot(axis));
	const y = b.clone().addScaledVector(axis, -b.dot(axis));
	if (x.lengthSq() < 1e-8) return y.normalize();
	x.normalize();
	if (y.lengthSq() < 1e-8) return x;
	y.normalize();
	let g = Math.atan2(new V().crossVectors(x, y).dot(axis), x.dot(y));
	const p = M[key];
	if (p !== undefined) {
		while (g - p > PI) g -= PI * 2;
		while (g - p < -PI) g += PI * 2;
	}
	M[key] = g;
	return x.applyAxisAngle(axis, g * t).normalize();
};
// slerp that keeps to the side it started on
const steady = (a, b, t, o) => {
	const d = clamp(a.dot(b), -1, 1);
	if (d > 0.9995)
		return o.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t), lerp(a.w, b.w, t)).normalize();
	const h = Math.acos(d);
	const n = Math.max(sin(h), 1e-4);
	const p = sin((1 - t) * h) / n;
	const q = sin(t * h) / n;
	return o.set(a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q).normalize();
};
const logq = (q, out) => {
	const s = q.w < 0 ? -1 : 1;
	const w = clamp(q.w * s, -1, 1);
	const a = 2 * Math.acos(w);
	const n = Math.sqrt(1 - w * w);
	return out.set(q.x, q.y, q.z).multiplyScalar(s * (n > 1e-5 ? a / n : 2));
};

export class Life {
	constructor(hero, persona = 'cool') {
		this.h = hero;
		hero.life = this;
		this.t = 0; // one Life drives a character at a time: a newer one takes over
		this.state = 'idle';
		this.mode = 'idle';
		this.auto = false;
		this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
		const av = hero.av;
		const B = av.bones;
		this.J = av.J;
		this.k = av.J[H('L_UpperLeg')][1] / 0.8;
		this.kh = av.J[H('C_Head')][1] / 1.32;
		this.human = av.skel.bones.filter(b => /^J_(Bip|Adj)/.test(b.name));
		this.at = new Map(this.human.map((b, i) => [b.name, i]));
		this.keep = this.human.map(b => b.quaternion.clone());
		this.shown = this.keep.map(q => q.clone());
		this.shown1 = this.keep.map(q => q.clone());
		this.hipB = B[H('C_Hips')];
		this.hipKeep = this.hipB.position.clone();
		this.hipShown = this.hipKeep.clone();
		this.hipShown1 = this.hipKeep.clone();
		this.off = this.human.map(() => ({ d: new V(), v: new V() }));
		this.hipOff = { d: new V(), v: new V() };
		this.offT = 9;
		this.offD = 0.3;
		this.fp = this.human.map(() => new V());
		this.fq = this.human.map(() => new Q());
		this.par = this.human.map(b => this.at.get(b.parent?.name) ?? -1);
		this.base = this.human.map(b => {
			const o = new V();
			let p = b.parent;
			while (p && p.isBone && !this.at.has(p.name)) {
				o.add(p.position);
				p = p.parent;
			}
			return o;
		});
		const jl = (a, b) => new V(...av.J[H(a)]).distanceTo(new V(...av.J[H(b)]));
		this.len = {
			L: [
				jl('L_UpperLeg', 'L_LowerLeg'),
				jl('L_LowerLeg', 'L_Foot'),
				jl('L_UpperArm', 'L_LowerArm'),
				jl('L_LowerArm', 'L_Hand'),
			],
			R: [
				jl('R_UpperLeg', 'R_LowerLeg'),
				jl('R_LowerLeg', 'R_Foot'),
				jl('R_UpperArm', 'R_LowerArm'),
				jl('R_LowerArm', 'R_Hand'),
			],
		};
		this.feet = { L: this.newFoot(), R: this.newFoot() };
		this.hands = { L: { w: 0, k: '', want: '' }, R: { w: 0, k: '', want: '' } };
		this.grips = { L: '', R: '' };
		this.sw = { x: 0, v: 0, g: R() < 0.5 ? -1 : 1, t: 2 };
		this.lag = LAGB.map(([n, f, d]) => ({
			i: this.at.get(H(n)),
			b: B[H(n)],
			f,
			d,
			q: null,
			w: new V(),
		})).filter(q => q.b);
		this.kick = new V();
		this.ex = 0;
		this.stK = 0;
		this.idleK = 1;
		this.next = 1.2;
		this.bl = 0;
		this.look = new V();
		this.goal = new V();
		this.lookT = 0;
		this.e = new THREE.Vector2();
		this.eg = new THREE.Vector2();
		this.eT = 0;
		this.jit = [0, 0];
		this.vis = { t: 0, k: '', a: 0 };
		this.re = null;
		this.sp = { a: null, w: 0, on: 0 };
		this.fresh = true;
		this.fidT = 4;
		this.setPersona(persona);
	}

	taking() {
		const B = this.human;
		const T = this.offD * 1.35;
		const slow = T > 0.02 && /^(start|stop|turn|about|walk|run)-?/.test(this.name) ? 0.3 : 0;
		const at = (s, get) => {
			const p = new V();
			const q = new Q();
			const o = [];
			for (const n of ['Shoulder', 'UpperArm', 'LowerArm', 'Hand']) {
				const i = this.at.get(H(s + '_' + n));
				if (i === undefined) return null;
				p.add(T1.copy(B[i].position).applyQuaternion(q));
				q.multiply(get(i));
				o.push(p.clone());
			}
			return o;
		};
		const arm = s => {
			const a = at(s, i => this.shown[i]);
			const b = at(s, i => this.n0[i]);
			if (!a) return T;
			const d = Math.max(a[3].distanceTo(b[3]), a[2].distanceTo(b[2]) * 1.2);
			return Math.max(T, slow, Math.min(0.52, Math.sqrt(d * 0.26)));
		};
		this.part ||= B.map(b =>
			/_L_(Shoulder|UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(b.name)
				? 2
				: /_R_(Shoulder|UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(b.name)
					? 3
					: /Spine|Chest|Neck|Head/.test(b.name)
						? 1
						: 0,
		);
		this.take = T < 0.02 ? [T, T, T, T] : [T, Math.max(T, 0.26), arm('L'), arm('R')];
	}
	newFoot() {
		return {
			o: new V(),
			q: new Q(),
			at: new V(),
			rot: new Q(),
			tgt: null,
			was: null,
			step: 0,
			from: new V(),
			fq: new Q(),
			dur: 0.25,
			h: 0,
			seen: false,
		};
	}
	setPersona(name) {
		const p = PERSONA[name] || PERSONA.cool;
		if (this.p === p) return;
		this.aloneT = 0;
		this.p = p;
		this.persona = name;
		this.rounds = 0;
		this.fidgeted = 0;
		this.fidT = rnd(3, 5);
		this.poseT = rnd(5, 9);
		this.sw.t = rnd(0.4, 1);
		const w = this.h.springs?.wag;
		if (w) {
			w.a = p.wag[0];
			w.f = p.wag[1];
		}
		if (this.name && this.mode !== 'action') this.go(this.mode);
		return p;
	}
	// 'idle', 'walk' or 'run', done this character's way. Returns how long one pass lasts
	async go(mode, o = {}) {
		if (!o.direct) this.aloneT = 0;
		if (this.due && mode === this.mode) {
			this.due = null;
			this.passing = false;
			return this.dur;
		}
		this.due = null;
		const v = o.direct || o.fade === 0 ? null : via(this, mode);
		if (v?.wait) {
			this.due = { t: v.wait, mode };
			this.passing = true;
			return v.wait;
		}
		if (v) {
			this.mode = mode;
			const d = await this.play(v.clip, { loop: false, time: v.time, fade: v.fade, keep: 1 });
			if (d) {
				this.after = { go: v.then };
				this.passing = true;
			}
			return d;
		} // a start or a stop on the way there
		const p = this.p;
		const was = this.mode;
		this.mode = mode;
		if (mode === 'walk' || mode === 'run') {
			const g = p[mode];
			const d = await this.play(g[0], {
				...o,
				time: o.time ?? inStep(this, g[0]),
				speed: g[1] * (o.speed || 1),
				fade: o.fade ?? (was === 'idle' ? 0.28 : 0.24),
				keep: 1,
			});
			if (d) {
				this.hands.L.want = g[2] || '';
				this.hands.R.want = g[3] || '';
			}
			return d;
		}
		return this.rest(o);
	}
	async rest(o = {}) {
		const p = this.p;
		const bag = p.idle.flatMap(q => Array(q[3]).fill(q));
		const stay = this.rounds > 0 && p.idle.includes(this.lastIdle);
		const q = stay
			? this.lastIdle
			: pick(bag.length > 1 ? bag.filter(z => z !== this.lastIdle) : bag) || p.idle[0];
		if (!stay) this.rounds = R() < 0.5 ? 2 : 3;
		this.lastIdle = q;
		this.mode = 'idle';
		this.poseT = rnd(6, 11);
		const d = await this.play(q[0], { fade: o.fade ?? 0.38, speed: o.speed, keep: 1 });
		if (d) {
			this.hands.L.want = q[1];
			this.hands.R.want = q[2];
		}
		return d;
	}
	// One of this character's own little habits, now
	fidget() {
		const l = this.p.fid;
		const f = pick(l.length > 1 ? l.filter(z => z !== this.lastFid) : l);
		this.lastFid = f;
		this.fidT = rnd(7, 13);
		return this.play(f, { fade: 0.26, loop: false });
	}
	// clip: a name, or a personality's spec [name, left hand, right hand]
	async play(clip, o = {}) {
		clip =
			typeof clip === 'string'
				? this.mine(clip)
				: Array.isArray(clip) && this.skirt()
					? [closed(clip[0], this.persona, this.h.cfg, this.h.av), ...clip.slice(1)]
					: clip;
		if (o.then !== undefined) this.aloneT = 0;
		const spec = Array.isArray(clip) ? clip : null;
		const name = spec ? spec[0] : clip;
		const by = o.direct || o.fade === 0 ? null : door(this, name);
		if (by) {
			const d = await this.play(by, { loop: false, fade: o.fade, keep: o.keep, direct: 1 });
			if (d) {
				this.after = { play: [clip, o] };
				this.passing = true;
			}
			return d;
		} // sitting down before sitting, getting up before leaving
		const tok = (this.tok = (this.tok || 0) + 1);
		const c = await this.h.clip(name);
		if (tok !== this.tok || this.h.life !== this) return 0;
		this.passing = false;
		this.due = null;
		const m = this.h.mixer;
		const a = m.clipAction(c);
		const loop = o.loop ?? isLoop(name);
		const U = c.userData || {};
		if (!o.keep)
			this.mode =
				U.keyed && U.mode
					? U.mode
					: isGait(name)
						? /run|jog|sprint/.test(name)
							? 'run'
							: 'walk'
						: /^(idle|fighting-idle|crouch-idle)/.test(name) && loop
							? 'idle'
							: 'action';
		const hand = z => (typeof z === 'string' ? z : '');
		this.hands.L.want = spec ? hand(spec[spec.length > 3 && typeof spec[1] === 'number' ? 2 : 1]) : '';
		this.hands.R.want = spec ? hand(spec[spec.length > 3 && typeof spec[1] === 'number' ? 3 : 2]) : '';
		if (this.a !== a) for (const f of ['L', 'R']) this.feet[f].was = null;
		const held = this.human.map(b => b.quaternion.clone());
		const hp = this.hipB.position.clone();
		m.stopAllAction();
		this.human.forEach((b, i) => b.quaternion.copy(held[i]));
		this.hipB.position.copy(hp); // never show the bind pose while clips change hands
		a.reset();
		a.enabled = true;
		a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
		a.clampWhenFinished = true;
		a.timeScale =
			(U.keyed ? 1 : SPEED[name] || 1) * (o.speed || (spec && typeof spec[1] === 'number' ? spec[1] : 1));
		a.setEffectiveWeight(1);
		a.play();
		if (loop && this.mode === 'idle' && !U.keyed) a.time = R() * c.duration * 0.5;
		if (o.time !== undefined) a.time = o.time % c.duration;
		m.update(0);
		this.n0 = this.human.map((b, i) => {
			this.keep[i].copy(b.quaternion);
			return b.quaternion.clone();
		});
		this.n0h = this.hipKeep.copy(this.hipB.position).clone();
		this.human.forEach((b, i) => b.quaternion.copy(held[i]));
		this.hipB.position.copy(hp);
		this.a = a;
		this.rate = a.timeScale;
		this.name = name;
		this.loop = loop;
		this.U = U;
		this.dur = c.duration;
		this.after = loop ? null : !o.then || o.then === 'idle' ? 'rest' : o.then;
		this.mood = o.face || (Array.isArray(U.face) ? null : U.face || MOOD[name]) || null;
		this.newClip = o.fade ?? U.fade ?? (loop ? 0.3 : 0.22);
		this.state = this.mode;
		this.speed = (U.speed || 0) * this.rate;
		this.swapT = 0;
		this.turnT = a.time - 0.001;
		return c.duration / a.timeScale;
	}

	async adopt(o) {
		if (!o || o === this) return this;
		const B = this.human;
		const OB = o.human;
		const near = new Map(OB.map((b, i) => [b.name, i]));
		for (const k of [
			't',
			'mode',
			'state',
			'auto',
			'reduced',
			'fidT',
			'poseT',
			'lastIdle',
			'lastFid',
			'rounds',
			'fidgeted',
			'ex',
			'stK',
			'idleK',
			'brP',
			'next',
			'bl',
			'lookT',
			'eT',
			'fr',
			'hd',
			'dozy',
			'pend',
			're',
			'wearT',
		])
			this[k] = o[k];
		this.alone = o.alone;
		this.wake = o.away?.() ? 1 : 0;
		this.p = o.p;
		this.persona = o.persona;
		Object.assign(this.sw, o.sw);
		this.look.copy(o.look);
		this.goal.copy(o.goal);
		this.e.copy(o.e);
		this.eg.copy(o.eg);
		this.sp = { ...o.sp };
		for (const s of ['L', 'R']) this.hands[s] = { ...o.hands[s] };
		this.grips = { ...o.grips };
		if (o.push) this.push = o.push.map(c => ({ x: c.x.clone(), v: c.v.clone() }));
		Object.assign(this.h.w, o.h.w);
		this.h.want = { ...o.h.want };
		const lift = this.J[H('C_Hips')][1] / o.J[H('C_Hips')][1];
		B.forEach((b, i) => {
			const k = near.get(b.name);
			if (k === undefined) return;
			b.quaternion.copy(OB[k].quaternion);
			b.scale.copy(OB[k].scale);
			this.keep[i].copy(o.keep[k]);
			this.shown[i].copy(o.shown[k]);
			this.shown1[i].copy(o.shown1[k]);
			this.off[i] = { d: o.off[k].d.clone(), v: o.off[k].v.clone() };
		});
		for (const [x, y] of [
			[this.hipB.position, o.hipB.position],
			[this.hipKeep, o.hipKeep],
			[this.hipShown, o.hipShown],
			[this.hipShown1, o.hipShown1],
		])
			x.copy(y).multiplyScalar(lift);
		this.lag.forEach(l => {
			const k = o.lag.find(z => z.b.name === l.b.name);
			if (k?.q) {
				l.q = k.q.clone();
				l.w.copy(k.w);
			}
		});
		const wag = this.h.springs?.wag;
		if (wag) {
			wag.a = this.p.wag[0];
			wag.f = this.p.wag[1];
		}
		this.h.springs?.sheets?.adopt(o.h.springs?.sheets);
		const was = new Map((o.h.springs?.chains || []).map(c => [c.id, c]));
		for (const c of this.h.springs?.chains || []) {
			const k = was.get(c.id);
			if (k?.p) {
				c.p = k.p.clone();
				c.v.copy(k.v);
			}
		}
		for (const s of ['L', 'R']) {
			const a = this.feet[s];
			const b = o.feet[s];
			if (!b.tgt) continue;
			a.o.copy(b.o).multiplyScalar(lift);
			a.q.copy(b.q);
			a.tgt = b.tgt.clone().multiplyScalar(lift);
			a.tq = b.tq.clone();
			a.seen = b.seen;
			a.from.copy(b.from).multiplyScalar(lift);
			a.fq.copy(b.fq);
			for (const k of ['step', 'dur', 'h', 'mt']) a[k] = b[k];
		}
		this.tall = o.tall;
		this.vy = o.vy; // a step in progress carries on
		this.fresh = false;
		this.pd = o.pd;
		if (!o.name) return this;
		const hands = [o.hands.L.want, o.hands.R.want];
		const time = o.a.time;
		const scale = o.a.timeScale;
		const after = o.after;
		const mood = o.mood;
		const left = o.offT < 1;
		await this.play(o.name, {
			loop: o.loop,
			keep: 1,
			fade: /heels/.test(o.name) ? 0.33 : 0.12,
			time,
			direct: 1 /* it sits or lies already: no way down first */,
		});
		if (this.name === o.name) {
			for (const s of ['L', 'R']) {
				this.feet[s].sync = true;
				this.feet[s].was = 1;
			}
			this.a.timeScale = scale;
			this.rate = o.rate;
			this.speed = o.speed;
			this.after = after;
			this.passing = !!(after?.go || after?.play);
			this.mood = mood;
			this.hands.L.want = hands[0];
			this.hands.R.want = hands[1];
			this.swapT = Math.max(0.2, o.swapT);
		}
		return this;
	}
	// Off on its own (sitting down, dozing, dancing) because nobody touched it for a while
	away() {
		return !!this.alone && (this.name === this.alone || this.name === this.alone + '-in');
	}
	// Something new was put on: a look at it
	wear(zone) {
		const c = EMOTES.REACT?.wear?.[zone];
		this.aloneT = 0;
		if (this.away()) return this.go('idle');
		if (!c || this.reduced || this.mode !== 'idle' || !this.loop || this.wearT > 0) return;
		this.wearT = 2.6;
		const more = zone === 'full' ? ['twirl', this.mine('cheer')] : [c, c, 'twirl', this.mine('cheer')];
		const n = more.filter(q => q !== this.lastWear);
		const q = (this.lastWear = pick(n.length ? n : more));
		return this.play(q, { fade: 0.18, loop: false });
	}
	// The pose for a picture. Wide squats have another version for skirts and dresses
	photo() {
		return this.pose(this.persona);
	}
	skirt() {
		return skirted(this.h);
	}
	// Somebody's own way of doing it: 'wave' is 'shy-wave' for the shy one
	mine(n) {
		const R_ = EMOTES.REACT || {};
		if (this.skirt()) {
			const c = closed(n, this.persona, this.h.cfg, this.h.av);
			if (c !== n) return c;
		}
		return n === 'sit'
			? R_.sit?.[this.persona] || 'sit'
			: R_.mine?.[n]?.includes(this.persona)
				? this.persona + '-' + n
				: n;
	}
	pose(who) {
		const P = EMOTES.REACT || {};
		const c = (this.skirt() && P.photoSkirt?.[who]) || P.photo?.[who];
		return c ? this.play(c, { fade: 0.3 }) : this.go('idle');
	}
	// A tap: an instant flinch, then this character's own answer. poke('head') answers a tap on the head
	poke(where) {
		const RC = EMOTES.REACT || {};
		const tap = where === 'head' && this.mode === 'idle' && !this.reduced && RC.head?.[this.persona];
		this.aloneT = 0;
		if (this.away()) return this.go('idle');
		if (tap) {
			if (this.tapT > 0) return;
			this.tapT = 0.5;
			this.lookT = 1.2;
			this.goal.set(0, 0, 0);
			return this.play(tap, { fade: 0.08, loop: false });
		}
		const p = this.p.poke;
		if (this.re && this.re.t < 0.5) return;
		this.re = { f: p.f, t: 0, d: 1.6, p };
		this.kick.set(rnd(-0.4, -0.2) * p.k, rnd(-0.5, 0.5) * p.k, rnd(-0.35, 0.35) * p.k);
		for (const s of this.lag)
			if (/Chest|Head|Neck/.test(s.b.name))
				s.w.add(this.kick.clone().multiplyScalar(/Head/.test(s.b.name) ? 11 : 6));
		this.lookT = 1.2;
		this.goal.set(0, 0, 0);
		this.state = 'poke';
		this.pend = { t: p.wait, clip: this.mode === 'idle' ? p.clip : null };
		this.bl = 0;
		this.next = 0.12;
	}
	fk(from = 0) {
		const { human: B, fp, fq, par } = this;
		for (let i = from; i < B.length; i++) {
			const b = B[i];
			const p = par[i];
			if (p < 0) {
				fp[i].copy(b.position).add(this.base[i]);
				fq[i].copy(b.quaternion);
			} else {
				fp[i].copy(b.position).applyQuaternion(fq[p]).add(fp[p]);
				fq[i].multiplyQuaternions(fq[p], b.quaternion);
			}
		}
	}
	setWorld(i, q) {
		const p = this.par[i];
		const b = this.human[i];
		if (p < 0) b.quaternion.copy(q);
		else b.quaternion.copy(this.fq[p]).invert().multiply(q);
		this.fq[i].copy(q);
	}
	limb(a, b, c, g, pole, l1, l2, w = 1) {
		// bend a two-bone limb so its end reaches g; pole is where the middle joint points
		const { fp, fq } = this;
		const A = fp[a];
		const d = T1.copy(g).sub(A);
		const D = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9985);
		d.normalize();
		const P = T2.copy(pole).addScaledVector(d, -pole.dot(d));
		if (P.lengthSq() < 1e-8) P.set(0, 0, 1).addScaledVector(d, -d.z);
		P.normalize();
		const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1);
		const m = T3.copy(A)
			.addScaledVector(d, l1 * ca)
			.addScaledVector(P, l1 * Math.sqrt(1 - ca * ca));
		const end = T4.copy(A).addScaledVector(d, D);
		const turn = (i, j, from, to) => {
			const now = T5.copy(fp[j]).sub(fp[i]).normalize();
			const want = T6.copy(to).sub(from).normalize();
			const q = QA.setFromUnitVectors(now, want).multiply(fq[i]);
			if (w < 1) (QB.copy(fq[i]).slerp(q, w), q.copy(QB));
			this.setWorld(i, q);
		};
		turn(a, b, A, m);
		fp[b].copy(this.human[b].position).applyQuaternion(fq[a]).add(fp[a]);
		fq[b].multiplyQuaternions(fq[a], this.human[b].quaternion);
		fp[c].copy(this.human[c].position).applyQuaternion(fq[b]).add(fp[b]);
		turn(b, c, fp[b], w < 1 ? T7.copy(fp[c]).lerp(end, w) : end);
		fp[c].copy(this.human[c].position).applyQuaternion(fq[b]).add(fp[b]);
	}
	update(dt, cam) {
		const h = this.h;
		const p = this.p;
		const B = this.human;
		const act = this.a;
		if (!(dt > 0)) dt = 1e-4;
		if (dt > 0.25) {
			h.springs.reset?.();
			this.fresh = true;
		}
		dt = Math.min(dt, 0.05);
		this.t += dt;
		const t = this.t;
		const calm = this.reduced;
		h.springs.still = calm;
		if (!act) {
			h.frame(dt);
			return;
		}
		const I = n => this.at.get(H(n));
		const idle = this.mode === 'idle';
		const gait = this.mode === 'walk' || this.mode === 'run';
		const U = this.U || {};
		this.swapT += dt;
		if (this.due && (this.due.t -= dt * act.timeScale) <= 0)
			this.go(this.due.mode === 'idle' ? 'idle' : this.due.mode, { now: 1 }); // the step is finished first, then she stops

		if (!this.loop) {
			const u = clamp(act.time / this.dur);
			act.timeScale = this.rate * (U.keyed ? 1 : lerp(0.82, 1.24, sin(clamp(u * 1.12) * PI)));
			if (
				(this.after?.go || this.after?.play ? this.dur - act.time <= dt * act.timeScale * 1.02 : u > 0.985) &&
				this.after
			) {
				const n = this.after;
				this.after = null;
				n.go
					? this.go(n.go, { direct: 1, fade: n.go === 'idle' ? 0.42 : 0.1 })
					: n.play
						? this.play(n.play[0], { ...n.play[1], fade: /-out$/.test(this.name) ? 0.42 : 0.12 })
						: n === 'rest'
							? this.rest()
							: this.play(n, { fade: 0.3 });
			}
		} else if (calm) act.timeScale = this.rate * (idle ? 0.5 : 1);
		this.hipB.position.copy(this.hipKeep);
		B.forEach((b, i) => b.quaternion.copy(this.keep[i]));
		h.mixer.update(dt);
		B.forEach((b, i) => this.keep[i].copy(b.quaternion));
		this.hipKeep.copy(this.hipB.position);
		stretch(this, dt); // squash and stretch, for clips that ask for it

		if (this.fresh) {
			this.offT = 9;
			B.forEach((b, i) => {
				this.shown[i].copy(b.quaternion);
				this.shown1[i].copy(b.quaternion);
			});
			this.hipShown.copy(this.hipB.position);
			this.hipShown1.copy(this.hipShown);
			for (const s of this.lag) s.q = null;
		}
		if (this.newClip !== undefined) {
			this.offT = this.fresh ? 9 : dt;
			this.offD = this.newClip;
			this.newClip = undefined;
			if (!this.fresh && this.n0) {
				this.taking();
				const pd = this.pd || dt;
				B.forEach((b, i) => {
					const o = this.off[i];
					const N = this.n0[i];
					logq(QA.copy(this.shown[i]).multiply(QB.copy(N).invert()), o.d);
					QC.copy(N).multiply(QB.copy(b.quaternion).invert()).multiply(N);
					logq(QA.copy(this.shown1[i]).multiply(QC.invert()), T1);
					if (T1.dot(o.d) < 0 && T1.distanceTo(o.d) > PI)
						T1.multiplyScalar(1 - (2 * PI) / Math.max(T1.length(), 0.01));
					o.v = (o.v?.isVector3 ? o.v : new V()).copy(o.d).sub(T1).divideScalar(pd).clampLength(0, 24);
				});
				const o = this.hipOff;
				o.d.copy(this.hipShown).sub(this.n0h);
				o.v = (o.v?.isVector3 ? o.v : new V())
					.copy(this.hipShown)
					.sub(this.hipShown1)
					.sub(
						T1.copy(this.hipB.position)
							.sub(this.n0h)
							.multiplyScalar(pd / dt),
					)
					.divideScalar(pd)
					.clampLength(0, 5);
			}
		}
		if (this.offT < 1) {
			const W = (this.take ||= [0, 0, 0, 0]);
			const T = W[0];
			const u = this.offT / T;
			const x = fadeX(u);
			const v = fadeV(u) * T;
			const X = W.map(t => (this.offT < t ? fadeX(this.offT / t) : 0));
			const Y = W.map(t => (this.offT < t ? fadeV(this.offT / t) * t : 0));
			if (W.some(t => this.offT < t)) {
				B.forEach((b, i) => {
					const g = this.part[i];
					const x = X[g];
					const v = Y[g];
					if (!x && !v) return;
					const o = this.off[i];
					T1.copy(o.d).multiplyScalar(x).addScaledVector(o.v, v);
					const n = T1.length();
					if (n > 1e-6) b.quaternion.premultiply(QA.setFromAxisAngle(T1.divideScalar(n), n));
				});
				if (u < 1) this.hipB.position.addScaledVector(this.hipOff.d, x).addScaledVector(this.hipOff.v, v);
			}
			this.offT += dt;
		}
		B.forEach((b, i) => {
			this.shown1[i].copy(this.shown[i]);
			this.shown[i].copy(b.quaternion);
		});
		this.hipShown1.copy(this.hipShown);
		this.hipShown.copy(this.hipB.position);
		this.pd = dt;
		// 3. how this character holds themself
		const st = p.st;
		const ease = (a, b, r) => a + (b - a) * (1 - exp(-dt * r));
		this.stK = ease(this.stK, idle && U.stand ? 1 : 0, 5);
		this.idleK = ease(this.idleK, U.keyed ? (U.layers ?? 0) : idle ? 1 : U.made ? 0 : gait ? 0.55 : 0.18, 5);
		const K = this.idleK;
		const S = this.stK;
		const add = (n, x, y, z) => {
			const i = I(n);
			if (i !== undefined) B[i].quaternion.multiply(QA.setFromEuler(E.set(x, y, z)));
		};
		this.ex = ease(
			this.ex,
			this.mode === 'run' ? 1 : this.mode === 'action' ? 0.5 : 0,
			this.mode === 'run' ? 0.5 : 0.22,
		);
		const bs = p.breath * (1 + this.ex * 1.3);
		const ba = (1 + this.ex * 1.5) * (this.own ?? 1);
		this.brP = (this.brP || 0) + dt * 1.55 * bs;
		const br = sin(this.brP);
		const b2 = sin(this.brP - 0.7);
		if (!calm) {
			const w = this.sw;
			w.t -= dt;
			if (w.t < 0) {
				w.g = w.g > 0 ? -rnd(0.75, 1) : rnd(0.75, 1);
				w.t = rnd(...p.shift);
			}
			const om = st.slow ? 1.7 : 2.9;
			w.v += (om * om * (w.g - w.x) - 2 * om * w.v) * dt;
			w.x += w.v * dt;
		}
		this.own = ease(this.own ?? 1, U.keyed ? (U.layers ?? 0) : 1, 6);
		const Ow = this.own;
		const X = this.sw.x * S;
		const travel = Math.abs(this.sw.v) * S;
		for (const [n, x, y, z] of p.lean)
			if (n[1] === '_' && n[0] === 'S') {
				add('L' + n.slice(1), x * K, y * K, z * K);
				add('R' + n.slice(1), x * K, -y * K, -z * K);
			} else add(n, x * K, y * K, z * K);
		const bounce = st.bounce && S > 0.01 ? Math.abs(sin(t * PI * 1.35)) * st.bounce * S : 0;
		const hipP = this.hipB.position;
		hipP.x += X * st.side * this.k;
		this.sag = ((st.bend || 0) * S + bounce) * this.k;
		add('C_Hips', 0, X * 0.05, X * st.roll);
		add('C_Spine', 0, -X * 0.03, -X * st.roll * 0.75);
		add('C_Chest', 0, -X * 0.05, -X * st.roll * 0.65);
		add('C_Head', 0, X * 0.03, X * st.roll * 0.35);
		if (S > 0.01) {
			add('L_Shoulder', 0, 0, X * st.roll * 0.35);
			add('R_Shoulder', 0, 0, X * st.roll * 0.35);
		}
		add('C_Spine', -0.006 * br * ba, 0, 0);
		add('C_Chest', -0.016 * br * ba, 0, 0);
		add('C_UpperChest', -0.013 * b2 * ba, 0, 0);
		add('L_Shoulder', 0, 0, 0.015 * b2 * ba);
		add('R_Shoulder', 0, 0, -0.015 * b2 * ba);
		add('C_Head', 0.013 * b2 * ba, 0, 0.01 * sin(t * 0.61) * p.sway * Ow);
		if (!calm && idle && Ow > 0.5) {
			const s = sin(t * 0.47) * 0.7 + sin(t * 0.21 + 1) * 0.3;
			add('C_Spine', 0.01 * sin(t * 0.33) * p.sway, 0.016 * s * p.sway, 0.012 * s * p.sway);
			add('C_Head', 0, -0.02 * s * p.sway, -0.014 * s * p.sway);
		}
		if (gait && !U.made && p.bob !== 1 && !calm) {
			const u = (act.time / this.dur) * PI * 4;
			hipP.y += sin(u) * 0.006 * (p.bob - 1) * this.k;
			add('C_Chest', 0, sin(u / 2) * 0.16 * (p.bob - 1), 0);
			add('C_Head', sin(u + 0.6) * 0.05 * (p.bob - 1), 0, 0);
		}
		if (p.nod && idle && !calm && !U.keyed) {
			const u = (t * 0.16) % 1;
			const n = u < 0.62 ? smooth(0, 0.62, u) : u < 0.67 ? 1 - smooth(0.62, 0.67, u) : 0;
			add('C_Neck', n * 0.12, 0, 0);
			add('C_Head', n * 0.2, 0, n * 0.05);
			this.dozy = n;
		} else this.dozy = 0;
		if (p.twitch && idle && !calm && !U.keyed) {
			this.tw ||= { t: 1, a: 0, g: 0 };
			const w = this.tw;
			w.t -= dt;
			if (w.t < 0) {
				w.t = rnd(0.25, 1.6);
				w.g = rnd(-0.28, 0.28);
			}
			w.a = ease(w.a, w.g, 18);
			add('C_Head', 0, w.a * 0.5, w.a);
		}

		if (!calm && !U.keyed) {
			const f0 = this.mode === 'action' ? 1.9 : this.mode === 'run' ? 1.55 : gait ? 1.3 : 1.05;
			for (const s of this.lag) {
				const T = s.b.quaternion;
				if (!s.q) {
					s.q = T.clone();
					s.w.set(0, 0, 0);
					continue;
				}
				const om = (PI * 2 * s.f * 0.53 * f0) / p.lag;
				const n = 4;
				const dd = dt / n;
				for (let i = 0; i < n; i++) {
					logq(QA.copy(s.q).invert().premultiply(T), T1);
					s.w.addScaledVector(T1, om * om * dd).multiplyScalar(exp(-2 * s.d * om * dd));
					const w = s.w.length() * dd;
					if (w > 1e-7) s.q.premultiply(QB.setFromAxisAngle(T2.copy(s.w).normalize(), w)).normalize();
				}
				T.copy(s.q);
			}
		} else for (const s of this.lag) s.q = null;

		bank(this);
		this.fk();
		if (U.ank && !U.free) this.footwork(dt, S, U, act, gait || (!this.loop && U.travels));
		else {
			for (const s of ['L', 'R']) this.feet[s].seen = false;
		}
		// 6. eyes lead, the head follows a beat later
		this.gaze(dt, cam, idle, gait, calm);

		for (const n of ['C_Neck', 'C_Head']) {
			const i = I(n);
			const q = this.par[i];
			this.fp[i].copy(B[i].position).applyQuaternion(this.fq[q]).add(this.fp[q]);
			this.fq[i].multiplyQuaternions(this.fq[q], B[i].quaternion);
		}
		if (!U.free && !U.keyed) this.clear();
		this.handwork(dt, ((idle && !this.re) || gait) && this.swapT > 0.12, calm);
		this.touch ||= new Touch(this);
		this.touch.step(dt);
		this.face(dt, idle, gait);
		this.spinning(dt);
		this.fresh = false;
		h.frame(dt);
		if (this.lid > 0.01)
			for (const m of h.face) {
				const i = h.ix.eye_close;
				if (i === undefined) continue;
				const T = m.morphTargetInfluences;
				const k = this.lid * (1 - (h.w.eye_joy || 0));
				for (const e of ['eye_fun', 'eye_sorrow', 'eye_angry', 'eye_spread', 'eye_surprised'])
					if (h.ix[e] !== undefined) T[h.ix[e]] *= 1 - k;
				T[i] = lerp(T[i], 1, k);
			}
		if (this.pend) {
			this.pend.t -= dt;
			if (this.pend.t < 0) {
				const c = this.pend.clip;
				this.pend = null;
				if (c && this.mode === 'idle') this.play(c, { fade: 0.2, loop: false });
				else this.state = this.mode;
			}
		}
		const round = this.swapT > dt && act.time < this.wasT;
		this.wasT = act.time;
		if (this.tapT > 0) this.tapT -= dt;
		if (this.wearT > 0) this.wearT -= dt;
		if (this.wake) {
			this.wake = 0;
			this.go('idle');
		}
		if (this.auto && !calm && !this.away()) {
			this.aloneT = (this.aloneT || 0) + dt;
			const c = EMOTES.REACT?.alone?.[this.persona];
			if (this.aloneT > 20 && c && idle && this.loop && !this.re && (round || !U.keyed)) {
				this.aloneT = 0;
				this.alone = this.mine(c);
				this.play(this.alone, { fade: 0.3 });
				return;
			}
		}
		if (this.auto && idle && this.loop && !this.re && !calm && !this.away() && U.keyed) {
			if (round) {
				this.rounds--;
				if (this.rounds > 0 && !this.fidgeted) {
					this.fidgeted = 1;
					this.fidget();
				} else {
					this.fidgeted = 0;
					if (this.rounds <= 0) this.rest({ fade: 0.5 });
				}
			}
		} else if (this.auto && idle && this.loop && !this.re && !calm && !this.away()) {
			this.fidT -= dt;
			this.poseT -= dt;
			if (this.fidT < 0) this.fidget();
			else if (this.poseT < 0) this.rest({ fade: 0.5 });
		}
	}
	footwork(dt, S, U, act, gait) {
		const p = this.p;
		const st = p.st;
		const n = U.n;
		const u = clamp(act.time / this.dur) * n;
		const i = Math.min(n - 1, Math.floor(u));
		const f = u - i;
		const mid = (this.fp[this.at.get(H('L_UpperLeg'))].x + this.fp[this.at.get(H('R_UpperLeg'))].x) / 2;
		const busy = this.feet.L.step > 0 || this.feet.R.step > 0;
		const base = U.stand ? S : 0;
		let hipDrop = 0;
		const out = {};
		const mz = U.stand ? (U.ank.L[i * 3 + 2] + U.ank.R[i * 3 + 2]) / 2 : 0;
		for (const s of ['L', 'R']) {
			const F = this.feet[s];
			const sg = s === 'L' ? 1 : -1;
			const a = U.ank[s];
			const r = U.rot[s];
			const G = T8.set(
				lerp(a[i * 3], a[i * 3 + 3], f),
				lerp(a[i * 3 + 1], a[i * 3 + 4], f),
				lerp(a[i * 3 + 2], a[i * 3 + 5], f),
			).clone();
			const q = new Q(r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]).slerp(
				QA.set(r[i * 4 + 4], r[i * 4 + 5], r[i * 4 + 6], r[i * 4 + 7]),
				f,
			);
			const on = U.down[s][Math.round(u)]; // where the clip wants this foot
			if (U.stand) {
				const free = clamp(-this.sw.x * sg * 1.2) * base;
				const w = lerp(1, st.w, base);
				const min = Math.abs(this.J[H('L_UpperLeg')][0]) * 0.62;
				G.x = sg * Math.max(min - (st.cross || 0) * free * 3, Math.abs(G.x) * w);
				G.z = lerp(G.z, mz + (G.z - mz) * 0.38, base) + free * 0.035 * this.k * (st.cross ? 1.5 : 1);
				q.premultiply(QA.setFromAxisAngle(T1.set(0, 1, 0), sg * (st.toe * base + free * 0.1)));
			}
			if (!F.seen || this.fresh) {
				F.o.set(0, 0, 0);
				F.q.identity();
				F.step = 0;
				if (F.seen === false && !this.fresh) {
					const k = this.at.get(H(s + '_Foot'));
					F.o.copy(this.fp[k]).sub(G);
					F.q.copy(this.fq[k]).multiply(QA.copy(q).invert());
				}
				F.seen = true;
				F.tgt = G.clone();
				F.tq = q.clone();
			} else if (F.sync) F.sync = false;
			else if (
				F.was === null ||
				(U.stand && on && !(F.step > 0)) ||
				F.tgt.distanceTo(G) > (gait || !on ? 1e9 : 0.03 * this.k)
			) {
				F.o.add(T1.copy(F.tgt).sub(G));
				F.q.multiply(QA.copy(F.tq).multiply(QB.copy(q).invert()));
				if (F.was === null && F.tv) {
					F.o.add(F.tv);
					F.q.premultiply(F.tr);
				}
				if (F.was === null) {
					F.from.copy(F.o);
					F.fq.copy(F.q);
					F.mt = 0;
					if (gait) F.step = 0;
				}
				if (F.step > 0) {
					F.from.copy(F.o);
					F.fq.copy(F.q);
					F.step = 1e-3;
				}
			}
			if (F.tv && F.was !== null) {
				F.tv.copy(G).sub(F.tgt);
				F.tr.copy(q).multiply(QA.copy(F.tq).invert());
			} else {
				F.tv ||= new V();
				F.tr ||= new Q();
			}
			F.was = 1;
			F.tgt.copy(G);
			F.tq.copy(q);
			const far = Math.hypot(F.o.x, F.o.z);
			const turn = 2 * Math.acos(clamp(Math.abs(F.q.w), 0, 1));
			if (this.root && U.keyed && (gait || !this.loop)) lock(this, F, G, on, dt);
			else if (F.step > 0) {
				F.step += dt / F.dur;
				const v = clamp(F.step);
				const e = v * v * v * (v * (v * 6 - 15) + 10);
				F.o.copy(F.from).multiplyScalar(1 - e);
				F.q.copy(F.fq).slerp(QA.identity(), e);
				F.o.y += F.h * sin(PI * v) ** 2;
				if (F.step >= 1) {
					F.step = 0;
					F.mt = 1;
					F.o.set(0, 0, 0);
					F.q.identity();
				}
			} else if (on && !gait) {
				const other = this.feet[s === 'L' ? 'R' : 'L'];
				if ((far > 0.022 * this.k || turn > 0.16) && !busy && !(other.step > 0)) {
					F.step = 1e-3;
					F.mt = 1;
					F.from.copy(F.o);
					F.fq.copy(F.q);
					F.dur = lerp(0.27, 0.42, clamp(far / 0.3));
					F.h = (0.022 + far * 0.18) * this.k;
				} else {
					const m = Math.min(1, (dt * 0.012) / Math.max(far, 0.001));
					F.o.multiplyScalar(1 - Math.max(m, dt * 0.25));
					F.q.slerp(QA.identity(), dt * 0.5);
				}
			} else if (F.mt < 1) {
				F.mt = Math.min(1, F.mt + dt / 0.34);
				const v = F.mt;
				const e = v * v * v * (v * (v * 6 - 15) + 10);
				F.o.copy(F.from).multiplyScalar(1 - e);
				F.q.copy(F.fq).slerp(QA.identity(), e);
			} else if (!on) {
				const k = 1 - exp(-dt * 11);
				F.o.multiplyScalar(1 - k);
				F.q.slerp(QA.identity(), k);
			} else {
				const k = 1 - exp(-dt * 2.2);
				F.o.multiplyScalar(1 - k);
				F.q.slerp(QA.identity(), k);
			}
			const goal = G.clone().add(F.o);
			const rot = F.q.clone().multiply(q);
			if (this.root) {
				(F.goal ||= new V()).copy(goal);
				(F.g ||= new V()).copy(G);
				F.on = on;
				F.U = U;
			}
			if (p.tap && s === 'R' && U.stand && base > 0.9 && !F.step && this.name === 'idle-foldarms') {
				const b =
					(t => (t < 0.5 ? Math.max(0, sin(t * PI * 4)) : 0))((this.t * 0.5) % 1) *
					smooth(0, 0.3, Math.max(0, sin(this.t * 0.35)));
				rot.premultiply(QA.setFromAxisAngle(T1.set(1, 0, 0).applyQuaternion(rot), -b * 0.16));
				goal.y += 0;
			}
			if (!U.air) {
				const A = this.J[H(s + '_Foot')];
				const Tb = this.J[H(s + '_ToeBase')];
				let lo = 9;
				for (const v of [
					[0, -0.038],
					[Tb[0] - A[0], Tb[2] - A[2]],
				])
					lo = Math.min(lo, goal.y + T1.set(v[0], -A[1], v[1]).applyQuaternion(rot).y);
				if (lo < 0) goal.y -= lo;
			}
			const L = this.len[s];
			const hp = this.fp[this.at.get(H(s + '_UpperLeg'))];
			const d = hp.distanceTo(goal);
			const mx = (L[0] + L[1]) * 0.996;
			if (d > mx) hipDrop = Math.max(hipDrop, Math.min(0.12, (d - mx) * 1.1));
			out[s] = [goal, rot];
		}
		if (U.stand && S > 0.001) {
			const need = (s, c) => {
				const h = this.fp[this.at.get(H(s + '_UpperLeg'))];
				const g = out[s][0];
				const R2 = (this.len[s][0] + this.len[s][1]) * c;
				return g.y + Math.sqrt(Math.max(0.01, R2 * R2 - (g.x - h.x) ** 2 - (g.z - h.z) ** 2)) - h.y;
			};
			const c = Math.cos(((st.knee ?? 7) * PI) / 360);
			const a = this.sw.x > 0 ? 'L' : 'R';
			const b = a === 'L' ? 'R' : 'L';
			const w = smooth(0.1, 0.7, Math.abs(this.sw.x));
			const up = this.feet[a].step > 0;
			const dn = this.feet[b].step > 0;
			const both = up ? need(b, c) : dn ? need(a, c) : Math.min(need(a, c), need(b, c));
			const one = up ? both : Math.min(need(a, c), dn ? 9 : need(b, 0.9955));
			this.tall =
				this.fresh || this.tall === undefined
					? lerp(both, one, w)
					: lerp(this.tall, lerp(both, one, w), 1 - exp(-dt * 12));
			const v = (this.vy = this.tall * S - this.sag);
			this.hipB.position.y += v;
			for (const z of this.fp) z.y += v;
			hipDrop = 0;
			for (const s of ['L', 'R']) {
				const d = this.fp[this.at.get(H(s + '_UpperLeg'))].distanceTo(out[s][0]);
				const mx = (this.len[s][0] + this.len[s][1]) * 0.9985;
				if (d > mx) hipDrop = Math.max(hipDrop, Math.min(0.12, (d - mx) * 1.05));
			}
		} else {
			this.tall = undefined;
			if (Math.abs(this.vy || 0) > 1e-5) {
				this.vy *= exp(-dt * 8);
				this.hipB.position.y += this.vy;
				for (const z of this.fp) z.y += this.vy;
			}
		}
		this.hd = hipDrop > (this.hd || 0) ? hipDrop : lerp(this.hd || 0, hipDrop, 1 - exp(-dt * 7));
		if (this.hd > 1e-5) {
			this.hipB.position.y -= this.hd;
			for (const v of this.fp) v.y -= this.hd;
		}
		for (const s of ['L', 'R']) {
			const a = this.at.get(H(s + '_UpperLeg'));
			const b = this.at.get(H(s + '_LowerLeg'));
			const c = this.at.get(H(s + '_Foot'));
			const [goal, rot] = out[s];
			const pole = T9.copy(this.fp[b])
				.sub(this.fp[a])
				.normalize()
				.add(T1.set(0, 0, 0.3).applyQuaternion(this.fq[a]))
				.clone();
			if (S > 0.01 && U.stand) pole.x += (s === 'L' ? 1 : -1) * (st.toe * 0.55) * S;
			this.limb(a, b, c, goal, pole, this.len[s][0], this.len[s][1]);
			this.setWorld(c, rot);
		}
	}

	hold(side, what = '') {
		this.grips[side] = what;
	}
	fingers(s, name, w) {
		const F = FIN[name];
		if (!F) return;
		const D = PI / 180;
		const r = s === 'L' ? 1 : -1;
		const set = (n, x, y, z) => {
			const i = this.at.get(H(s + '_' + n));
			if (i !== undefined)
				this.human[i].quaternion.slerp(QA.setFromEuler(E.set(x * D, y * D * r, z * D * r, 'YXZ')), w);
		};
		['Index', 'Middle', 'Ring', 'Little'].forEach((n, i) => {
			set(n + 1, 0, -(i - 1.4) * F[12], -F[i * 3]);
			set(n + 2, 0, 0, -F[i * 3 + 1]);
			set(n + 3, 0, 0, -F[i * 3 + 2]);
		});
		set('Thumb1', F[13], F[14], F[15]);
		set('Thumb2', 0, F[16], 0);
		set('Thumb3', 0, F[17], 0);
	}
	handwork(dt, idle, calm) {
		const k = this.kh;
		const ph = this.a ? (this.a.time / this.dur) * PI * 2 : 0;
		for (const s of ['L', 'R']) {
			const M = this.hands[s];
			const sg = s === 'L' ? 1 : -1;
			const mine = this.grips[s];
			const ask = idle ? (HAND[mine] ? mine : M.want) : '';
			const want =
				ask === 'back' && this.h.springs?.chains.some(z => z.tail) ? 'hip' : ask; /* a tail needs that room */
			if (M.k !== want && M.w < 0.012) {
				M.k = want;
				M.w = 0;
				M.v = 0;
				M.tw = M.ax = M.ay = M.by = M.hx = M.hy = undefined;
			}
			{
				const to = M.k && M.k === want ? 1 : 0;
				const om = to ? 9 : 11;
				M.v = (M.v || 0) + (om * om * (to - M.w) - 2 * om * (M.v || 0)) * dt;
				M.w = clamp(M.w + M.v * dt);
			} // the pose has momentum, so it can change its mind without a jerk
			const hb = this.human[this.at.get(H(s + '_Hand'))];
			M.pk =
				(M.pk || 0) +
				((this.U?.pocket?.includes(s) && !(idle && HAND[mine]) ? 1 : 0) - (M.pk || 0)) * (1 - exp(-dt * 20));
			if (hb)
				hb.scale.setScalar(
					lerp(1, 0.3, Math.max(M.k === 'pocket' ? smooth(0.5, 0.92, M.w) : 0, smooth(0.05, 0.95, M.pk))),
				); // a hand in a pocket shrinks out of sight, so no finger can poke through

			if (!M.k || M.w < 0.001) {
				M.tw = M.ax = M.ay = M.by = M.hx = M.hy = undefined;
				continue;
			}
			const P = HAND[M.k];
			if (!P) continue;
			const e = M.w;
			const an = this.at.get(H(P.a));
			const a = this.at.get(H(s + '_UpperArm'));
			const b = this.at.get(H(s + '_LowerArm'));
			const c = this.at.get(H(s + '_Hand'));
			this.refresh(s);
			const yaw = QC.copy(this.fq[an]);
			const wide =
				P.a === 'C_Hips' || P.a === 'C_Spine'
					? Math.max(0.85, Math.abs(this.J[H('L_UpperLeg')][0]) / 0.082)
					: 1;
			const hs = P.a === 'C_Head' ? this.kh : k;
			const mv = M.k === 'eye' && !calm ? Math.sin(this.t * 9) * 0.008 * Math.max(0, sin(this.t * 1.1)) : 0;
			if (P.r) P.p = [0, 0, 0];
			const pp = (this.k < 0.8 && P.q) || P.p;
			const g = T8.set(
				pp[0] * sg * (P.a === 'C_Hips' && P.p[0] < 0.1 ? 1 : wide) * hs + mv,
				pp[1] * hs + (P.g ? sin(ph * 2) * P.g * hs : 0),
				pp[2] * hs +
					(P.g ? sin(ph + (sg > 0 ? 0 : PI)) * P.g * hs : 0) +
					(s === 'R' && M.k === 'clasp' ? 0.022 : s === 'R' && M.k === 'back' ? -0.022 : 0),
			)
				.applyQuaternion(yaw)
				.add(this.fp[an])
				.clone();
			if (P.r)
				g.set(P.d[0] * sg, P.d[1], P.d[2])
					.normalize()
					.multiplyScalar((this.len[s][2] + this.len[s][3]) * P.r)
					.applyQuaternion(yaw)
					.add(this.fp[a]);
			const pole = T9.set(P.e[0] * sg, P.e[1], P.e[2])
				.applyQuaternion(yaw)
				.clone();
			const x0 = new V(sg, 0, 0).applyQuaternion(this.fq[c]);
			const y0 = new V(0, -1, 0).applyQuaternion(this.fq[c]);
			this.arm(a, b, c, g, pole, this.len[s][2], this.len[s][3], e, sg, M);
			const F1 = T1.set(P.f[0] * sg, P.f[1], P.f[2]).normalize();
			const N1 = T2.set(P.n[0] * sg, P.n[1], P.n[2]);
			N1.addScaledVector(F1, -N1.dot(F1)).normalize();
			const fd = toward(x0, F1.clone().applyQuaternion(yaw), e, M, 'hx');
			const f1 = F1.clone().applyQuaternion(yaw);
			const nd = spinTo(along(y0, x0, fd), along(N1.clone().applyQuaternion(yaw), f1, fd), fd, e, M, 'hy');
			const X = fd.clone().multiplyScalar(sg);
			const Y = nd.negate();
			this.setWorld(c, new Q().setFromRotationMatrix(M4.makeBasis(X, Y, new V().crossVectors(X, Y))));
			this.roll(s, a, b, c, sg, M, e);
			if (!P.s)
				for (const n of ['Index', 'Middle', 'Ring', 'Little'])
					for (let j = 1; j <= 3; j++) {
						const z = this.at.get(H(`${s}_${n}${j}`));
						if (z === undefined) continue;
						this.human[z].quaternion.slerp(
							QA.setFromEuler(E.set(0, 0, -sg * P.c * (j === 1 ? 1.0 : 1.35))),
							e,
						);
					}
		}
		for (const s of ['L', 'R']) {
			const M = this.hands[s];
			const mine = idle ? this.grips[s] : '';
			const f = mine === 'hip' ? 'relax' : mine;
			if (f) M.fs = f;
			M.fw = lerp(M.fw || 0, f ? 1 : 0, 1 - exp(-dt * 9));
			if (M.fw > 0.004) this.fingers(s, M.fs, M.fw);
		}
		this.underCape();
		if (this.wearClear !== false) this.sleeves(dt);
	}
	// Keep arms outside whatever is worn
	underCape() {
		const C = this.h.springs?.sheets?.list?.find(s => s.cape);
		if (!C || this.U?.free) return;
		const cover = (C.covers ||= Object.fromEntries(
			['L', 'R'].map(s => {
				const sg = s === 'L' ? 1 : -1;
				const x = Math.abs(this.J[H('L_UpperArm')][0]) * 0.8;
				return [s, C.pos.slice(0, C.N).some(p => p[0] * sg > x)];
			}),
		));
		const ch = this.at.get(H('C_UpperChest'));
		const soft = (v, lim, k) => (v > lim ? lim + (v - lim) * k : v);
		if (ch === undefined) return;
		for (const s of ['L', 'R']) {
			if (!cover[s]) continue;
			const u = this.at.get(H(s + '_UpperArm'));
			const l = this.at.get(H(s + '_LowerArm'));
			const h = this.at.get(H(s + '_Hand'));
			if (h === undefined) continue;
			for (const [a, b, back] of [
				[u, l, 0.26],
				[l, h, 0.34],
			]) {
				this.refresh(s);
				const v = new V().copy(this.fp[b]).sub(this.fp[a]).normalize();
				const q = this.fq[ch].clone().invert();
				const c = v.clone().applyQuaternion(q);
				const z = -soft(-c.z, back, 0.15);
				if (Math.abs(z - c.z) < 1e-4) continue;
				c.z = z;
				if (c.lengthSq() < 1e-4) continue;
				c.normalize().applyQuaternion(this.fq[ch]);
				this.setWorld(a, new Q().setFromUnitVectors(v, c).multiply(this.fq[a]));
			}
			this.refresh(s);
		}
	}
	sleeves(dt) {
		const N = ['L', 'R'].flatMap(s => ['UpperArm', 'LowerArm', 'Hand'].map(n => this.at.get(H(s + '_' + n))));
		const S = (this.push ||= N.map(() => ({ x: new V(), v: new V() })));
		const was = N.map(i => this.human[i]?.quaternion.clone());
		const om = 15;
		clearArms(this);
		N.forEach((i, k) => {
			const b = this.human[i];
			const c = S[k];
			if (!b) return;
			logq(QA.copy(b.quaternion).multiply(QB.copy(was[k]).invert()), T1);
			if (this.fresh) {
				c.x.copy(T1);
				c.v.set(0, 0, 0);
			} else {
				c.v.addScaledVector(T1.sub(c.x), om * om * dt).divideScalar(1 + 2 * om * dt + om * om * dt * dt);
				c.x.addScaledVector(c.v, dt);
			}
			const a = c.x.length();
			b.quaternion.copy(was[k]);
			if (a > 1e-6) b.quaternion.premultiply(QA.setFromAxisAngle(T2.copy(c.x).divideScalar(a), a));
		});
	}
	clear() {
		const a = this.fp[this.at.get(H('C_Hips'))];
		const b = this.fp[this.at.get(H('C_UpperChest'))];
		const R = Math.max(0.105, Math.abs(this.J[H('L_UpperLeg')][0]) * 1.3) * (this.k > 0.8 ? 1 : 1.1);
		for (const s of ['L', 'R']) {
			if (this.hands[s].w > 0.98) continue;
			const sg = s === 'L' ? 1 : -1;
			const i = this.at.get(H(s + '_Hand'));
			const u = this.at.get(H(s + '_UpperArm'));
			const l = this.at.get(H(s + '_LowerArm'));
			if (i === undefined) continue;
			this.refresh(s);
			const c = T8.set(sg * 0.05 * this.k, 0, 0)
				.applyQuaternion(this.fq[i])
				.add(this.fp[i]);
			const ab = T9.copy(b).sub(a);
			const t = clamp(T1.copy(c).sub(a).dot(ab) / ab.lengthSq(), 0, 1.05);
			const d = T2.copy(c).sub(T3.copy(a).addScaledVector(ab, t));
			const n = d.length();
			if (n >= R || n < 1e-4) continue;
			d.divideScalar(n);
			const e = Math.min(R - n, 0.035) * smooth(0.01, 0.06, n);
			const // deep inside, front and back are ambiguous, so only small overlaps are pushed out
				goal = this.fp[i].clone().addScaledVector(d, e);
			const line = goal.clone().sub(this.fp[u]).normalize();
			const pole = this.fp[l].clone().sub(this.fp[u]);
			const keep = this.fq[i].clone();
			pole.addScaledVector(line, -pole.dot(line));
			if (pole.length() < 0.004) continue;
			this.limb(u, l, i, goal, pole, this.len[s][2], this.len[s][3]);
			this.setWorld(i, keep);
		}
	}
	arm(a, b, c, g, pole, l1, l2, e, sg, M) {
		// reach for g with the elbow towards pole; e fades from the clip's arm to this one
		const { fp, fq } = this;
		const A = fp[a].clone();
		const ya = new V(0, 1, 0).applyQuaternion(fq[a]);
		const yb = new V(0, 1, 0).applyQuaternion(fq[b]);
		const was = fp[b].clone().sub(A);
		const goal = fp[c].clone().lerp(g, e);
		goal.addScaledVector(
			T1.set(sg, 0, 0).applyQuaternion(fq[this.at.get(H('C_Hips'))]),
			0.05 * this.k * sin(PI * e),
		);
		const d = goal.sub(A);
		const D = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9985);
		d.normalize();
		const d0 = fp[c].clone().sub(A).normalize();
		const d1 = g.clone().sub(A).normalize();
		const x0 = was.clone().normalize();
		const z0 = fp[c].clone().sub(fp[b]).normalize();
		const flat = (v, d2) => v.addScaledVector(d2, -v.dot(d2));
		const p0 = flat(was.clone(), d0);
		const bent = p0.length();
		const p1 = flat(pole.clone(), d1);
		if (p1.lengthSq() < 1e-8) flat(p1.set(0, -1, 0), d1);
		const P0 = along(p0.normalize(), d0, d);
		const P1 = along(p1.normalize(), d1, d);
		const P = spinTo(bent < 1e-4 ? P1.clone() : P0, P1, d, lerp(1, e, smooth(0.004, 0.03, bent)), M, 'ax');
		const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1);
		const u = d
			.clone()
			.multiplyScalar(ca)
			.addScaledVector(P, Math.sqrt(1 - ca * ca))
			.normalize();
		const l = d.clone().multiplyScalar(D).addScaledVector(u, -l1).normalize();
		const N = new V().crossVectors(d, P).multiplyScalar(sg);
		const put = (i, dir, y0, key) => {
			const X = dir.clone().multiplyScalar(sg);
			const y = spinTo(y0, N, X, e, M, key);
			this.setWorld(i, new Q().setFromRotationMatrix(M4.makeBasis(X, y, new V().crossVectors(X, y))));
		};
		put(a, u, along(ya, x0, u), 'ay');
		fp[b].copy(this.human[b].position).applyQuaternion(fq[a]).add(A);
		put(b, l, along(yb, z0, l), 'by');
		fp[c].copy(this.human[c].position).applyQuaternion(fq[b]).add(fp[b]);
	}
	refresh(s) {
		// recompute one arm after the body above it moved
		for (const n of ['Shoulder', 'UpperArm', 'LowerArm', 'Hand']) {
			const i = this.at.get(H(s + '_' + n));
			const p = this.par[i];
			const b = this.human[i];
			this.fp[i].copy(b.position).applyQuaternion(this.fq[p]).add(this.fp[p]);
			this.fq[i].multiplyQuaternions(this.fq[p], b.quaternion);
		}
	}
	roll(s, a, b, c, sg, M, e) {
		// the forearm carries half of the wrist's roll, never flipping round the long way
		const r = QA.copy(this.fq[b]).invert().multiply(this.fq[c]);
		let t = wrapA(2 * Math.atan2(r.x * sg, r.w));
		if (M.tw !== undefined) {
			while (t - M.tw > PI) t -= PI * 2;
			while (t - M.tw < -PI) t += PI * 2;
		}
		M.tw = t;
		t = clamp(t, -2.4, 2.4) * 0.55 * e;
		if (Math.abs(t) < 1e-4) return;
		const w = QC.copy(this.fq[c]).clone();
		this.setWorld(
			b,
			QB.copy(this.fq[b])
				.multiply(QD.setFromAxisAngle(T1.set(sg, 0, 0), t))
				.clone(),
		);
		this.setWorld(c, w);
	}

	heading(c) {
		const U = c.userData;
		if (U.head !== undefined) return U.head;
		U.head = null;
		if (!U.keyed || (U.gait && !(U.cycles > 1)) || /-photo/.test(c.name)) return null;
		const n = Math.round(c.duration * 60);
		const T = ['C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest', 'C_Neck', 'C_Head']
			.map(k => c.tracks.find(t => t.name === H(k) + '.quaternion'))
			.filter(Boolean);
		const q = new THREE.Quaternion();
		const r = new THREE.Quaternion();
		const v = new V();
		const A = new Float32Array(n * 2 + 2);
		const at = T.map(t => t.createInterpolant());
		const turns = [];
		if (!T.length) return null;
		for (let i = 0; i <= n; i++) {
			q.identity();
			for (const t of at) q.multiply(r.fromArray(t.evaluate(Math.min(i / 60, c.duration))));
			v.set(0, 0, 1).applyQuaternion(q);
			A[i * 2] = Math.atan2(v.x, v.z);
			A[i * 2 + 1] = -Math.asin(clamp(v.y, -1, 1));
		}
		for (let i = 3, s = -1; i <= n; i++) {
			const w = Math.hypot(wrapA(A[i * 2] - A[i * 2 - 6]), A[i * 2 + 1] - A[i * 2 - 5]) * 20;
			const on = w > 0.6 && i < n;
			if (on && s < 0) s = i - 3;
			else if (!on && s >= 0) {
				if (Math.hypot(wrapA(A[i * 2] - A[s * 2]), A[i * 2 + 1] - A[s * 2 + 1]) > 0.26) turns.push(s / 60);
				s = -1;
			}
		}
		U.turns = turns;
		return (U.head = A);
	}
	gaze(dt, cam, idle, gait, calm) {
		const h = this.h;
		const p = this.p;
		const B = this.human;
		h.group.updateMatrixWorld(true);
		const hd = h.av.bones[H('C_Head')];
		const nk = h.av.bones[H('C_Neck')];
		const hp = T8.setFromMatrixPosition(hd.matrixWorld).clone();
		this.lookT -= dt;
		if (this.lookT < 0 && !calm) {
			const back = R() < (p.avoid ? 0.28 : 0.48);
			this.goal
				.set(back ? 0 : rnd(-0.9, 0.9), back ? 0 : rnd(-0.32, 0.28) - (p.avoid ? 0.28 : 0), 0)
				.multiplyScalar(p.gaze);
			this.lookT = back ? rnd(1.4, 2.8) : rnd(0.9, 2.2);
			if (Math.abs(this.goal.x) > 0.45 && R() < 0.6) this.next = Math.min(this.next, 0.05);
		}
		this.eT -= dt;
		if (this.eT < 0) {
			this.eT = rnd(0.25, 1.1);
			this.jit = calm ? [0, 0] : [rnd(-0.045, 0.045), rnd(-0.025, 0.025)];
		}
		this.look.lerp(this.goal, 1 - exp(-dt * 4));
		this.fr = lerp(
			this.fr ?? 1,
			this.U?.keyed ? (this.U.gaze ?? (idle ? 0.45 : gait ? 0.25 : 0.1)) : idle ? 1 : gait ? 0.35 : 0.15,
			1 - exp(-dt * 5),
		);
		if (!cam) return;
		const to = T9.copy(cam.position).sub(hp).normalize().clone();
		const aim = (b, max, part) => {
			const inv = b.parent.getWorldQuaternion(QA).invert();
			const v = T1.copy(to).applyQuaternion(inv);
			const yaw = clamp(Math.atan2(v.x, v.z), -max, max);
			const pit = clamp(-Math.asin(clamp(v.y, -1, 1)), -0.4, 0.4);
			const c = E.setFromQuaternion(b.quaternion, 'YXZ');
			const cy = c.y;
			const cx = c.x;
			const cz = c.z;
			const f = this.fr * part;
			b.quaternion.setFromEuler(
				E.set(
					lerp(cx, pit - this.look.y * 0.5 + cx * 0.35, f * 0.8),
					lerp(cy, yaw + this.look.x * 0.5, f),
					cz,
					'YXZ',
				),
			);
			b.updateMatrixWorld(true);
		};
		const seen = T1.copy(to).applyQuaternion(QA.copy(nk.parent.getWorldQuaternion(QB)).invert()).z;
		const facing = smooth(-0.35, 0.35, seen);
		aim(nk, 0.45, p.head * 0.35 * facing);
		aim(hd, 0.8, p.head * facing);
		const inv = hd.getWorldQuaternion(QA).invert();
		const v = T1.copy(to).applyQuaternion(inv);
		const ff = smooth(-0.1, 0.3, v.z);
		const eye = {
			x: Math.atan2(v.x, Math.max(0.05, v.z)) * (p.avoid ? 0.3 : 1) * ff + this.goal.x * 0.5 + this.jit[0],
			y: -Math.asin(clamp(v.y, -1, 1)) * ff - this.goal.y * 0.4 + this.jit[1],
		};
		const HD = this.heading(this.a.getClip());
		const now = this.a.time;
		if (HD) {
			const n = HD.length / 2 - 1;
			const g = t => {
				let i = Math.round(t * 60);
				i = this.loop ? i % n : Math.min(i, n);
				return [HD[i * 2], HD[i * 2 + 1]];
			};
			const a = g(now);
			const b = g(now + 0.15);
			const far = smooth(
				0.2,
				0.36,
				Math.max(Math.abs(a[0]), Math.abs(b[0]), Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.6),
			);
			this.lead = lerp(this.lead || 0, far, 1 - exp(-dt * 14));
			eye.x = lerp(eye.x, clamp(b[0] - a[0], -0.4, 0.4) * 1.1 + b[0] * 0.22, this.lead);
			eye.y = lerp(eye.y, clamp(b[1] - a[1], -0.3, 0.3) * 0.9 + b[1] * 0.1, this.lead);
			const w = this.turnT ?? now;
			if (!calm && this.bl <= 0)
				for (const t of this.a.getClip().userData.turns)
					if (now >= w ? t > w && t <= now : t > w || t <= now) {
						this.next = -1;
						break;
					}
			this.turnT = now;
		} else {
			this.lead = 0;
			this.turnT = undefined;
		}
		this.eg.set(clamp(eye.x, -0.25, 0.25), clamp(eye.y, -0.12, 0.12));
		this.e.lerp(this.eg, 1 - exp(-dt * 34));
		for (const s of ['L', 'R']) {
			const b = h.av.bones['J_Adj_' + s + '_FaceEye'];
			if (b) b.rotation.set(this.e.y * 0.8, this.e.x * 0.8, 0);
		}
	}
	face(dt, idle, gait) {
		const h = this.h;
		const p = this.p;
		const f = { ...p.face };
		const put = (o, k = 1) => {
			for (const z in o) f[z] = lerp(f[z] || 0, o[z], k);
		};
		const take = (o, k = 1) => {
			const g = new Set(Object.keys(o).map(z => z.slice(0, 3)));
			for (const z in f) if (g.has(z.slice(0, 3)) && !(z in o)) f[z] *= 1 - k;
			put(o, k);
		};
		if (this.mode === 'walk') take(p.move || {}, 0.8);
		if (this.mode === 'run') take(p.runf || {}, 1);
		if (h.still) for (const z in f) if (/^mth_/.test(z)) f[z] *= 1 - h.still;
		if (this.mood) {
			const u = this.loop
				? 1
				: smooth(0, 0.12, this.a.time / this.dur) * (1 - smooth(0.86, 1, this.a.time / this.dur));
			take(this.mood, u);
		}
		if (this.dozy) take({ eye_close: 1 }, smooth(0.7, 0.84, this.dozy));
		if (!this.mood && !this.re) {
			const w = (this.sk ||= { t: rnd(2.5, 5), a: 9 });
			w.t -= dt;
			w.a += dt;
			const len = p.nod ? 2.0 : 1.25;
			if (w.t < 0) {
				w.t = p.twitch ? rnd(4, 7) : rnd(6, 11);
				w.a = 0;
			}
			if (w.a < len) {
				take(p.spark, smooth(0, 0.12, w.a) * (1 - smooth(len - 0.22, len, w.a)));
				if (h.still) for (const z in f) if (/^mth_/.test(z)) f[z] *= 1 - h.still;
			}
		} // now and then a short, full expression, then back to calm
		if (TALK.test(this.name || '')) {
			const v = this.vis;
			v.t -= dt;
			if (v.t < 0) {
				v.t = rnd(0.07, 0.15);
				v.k = R() < 0.18 ? '' : pick(['mth_a', 'mth_a', 'mth_o', 'mth_u']);
				v.a = rnd(0.4, 0.7);
			}
			if (v.k) {
				for (const z in f) if (z.startsWith('mth_')) f[z] *= 0.45;
				f[v.k] = Math.max(f[v.k] || 0, v.a);
			}
		}
		if (this.re) {
			const r = this.re;
			r.t += dt;
			const k = smooth(0, 0.07, r.t) * (1 - smooth(r.d * 0.55, r.d, r.t));
			take(r.f, k);
			if (r.t > r.d) {
				this.re = null;
				if (this.state === 'poke' && !this.pend) this.state = this.mode;
			}
		}
		if (this.sp.k > 0.01) take(p.spin.f, this.sp.k);
		settle(f);
		h.want = f;
		if (h.faceTrack) {
			const tl = this.U?.face;
			if (h.shows) {
				// the page is showing a face, see app/show.js
			} else if (Array.isArray(tl)) h.faceTrack(tl, this.a.time, this.dur, this.loop);
			else if (this.wasTrack) h.express(null);
			this.wasTrack = Array.isArray(tl);
		}
		// blinks: shut in two frames, open in five, now and then a double
		this.next -= dt;
		const sl = p.slow || 1;
		if (this.next < 0) {
			this.bl = 0.19 * sl;
			this.next = R() < 0.16 ? 0.3 * sl : rnd(...p.blink);
		}
		this.lid = 0;
		if (this.bl > 0) {
			this.bl -= dt;
			const u = clamp(1 - this.bl / (0.19 * sl));
			this.lid = u < 0.28 ? smooth(0, 0.28, u) : 1 - smooth(0.36, 1, u);
		}
	}
	spinning(dt) {
		const s = this.sp;
		const y = this.h.group.rotation.y;
		if (s.a !== null) {
			const w = wrapA(y - s.a) / dt;
			s.w = lerp(s.w, Math.abs(w) < 60 ? w : 0, 1 - exp(-dt * 8));
		}
		s.a = y;
		if (Math.abs(s.w) > 0.4) this.aloneT = 0;
		const fast = Math.abs(s.w) > 6.5;
		s.on = fast ? s.on + dt : Math.max(0, s.on - dt * 2);
		s.k = lerp(s.k || 0, s.on > 0.25 ? 1 : 0, 1 - exp(-dt * (s.on > 0.25 ? 9 : 2.2)));
		if (s.on > 0.7) {
			s.dizzy = 1;
			this.state = 'spin';
		}
		if (s.dizzy && Math.abs(s.w) < 1.2) {
			s.dizzy = 0;
			s.on = 0;
			this.state = this.mode;
			const c = EMOTES.REACT?.spin || this.p.spin.clip;
			if (this.mode === 'idle' && c && !this.away()) this.play(c, { fade: 0.3, loop: false });
		}
		if (s.k > 0.02 && !this.reduced)
			for (const l of this.lag) {
				if (/UpperArm/.test(l.b.name))
					l.w.z += (l.b.name.includes('_L_') ? 1 : -1) * Math.min(1, Math.abs(s.w) / 12) * s.k * 34 * dt;
			}
	}
}
const T1 = new V();
const T2 = new V();
const T3 = new V();
const T4 = new V();
const T5 = new V();
const T6 = new V();
const T7 = new V();
const T8 = new V();
const T9 = new V();
const QA = new Q();
const QB = new Q();
const QC = new Q();
const QD = new Q();
const M4 = new THREE.Matrix4();
export const HANDS = POSED;
// Every clip a personality uses, as plain names (for exporting a model with its own moves)
export const skirted = h => {
	const av = h.av;
	const k = q => q.key === 'legs' || q.key === 'top';
	return (
		h.trousers === false ||
		(av.sheets || []).some(k) ||
		(av.springs || []).some(q => k(q) && !q.sway && /flap|pleat|skirt|ruffle|dress/i.test(q.what || ''))
	);
};
const kneesMeet = av => {
	const J = av?.J;
	const h = J?.[H('L_UpperLeg')];
	const k = J?.[H('L_LowerLeg')];
	return !h || (Math.abs(h[0]) - 0.065) / Math.hypot(h[0] - k[0], h[1] - k[1], h[2] - k[2]) < 0.058;
};
const hemHigh = av => {
	if (!av?.list) return false;
	if (av.hemHigh === undefined) {
		const hip = av.J[H('L_UpperLeg')][1];
		const knee = av.J[H('L_LowerLeg')][1];
		let low = 9;
		for (const p of av.list)
			if (/^(top|legs)$/.test(p.key) && (av.sheets || []).some(q => q.key === p.key))
				for (const v of p.idx) low = Math.min(low, p.pos[v * 3 + 1]);
		av.hemHigh = hip - low < 0.45 * (hip - knee);
	}
	return av.hemHigh;
};
export const closed = (n, who, cfg, av) =>
	/^sitting-(idle|talking)$/.test(n)
		? cfg &&
			cfg.kind !== 'petit' &&
			(kneesMeet(av) ? cfg.body === 'basem' && hemHigh(av) : cfg.body === 'basem' || cfg.shape?.bellyX > 0)
			? 'sitting-hem'
			: n
		: /^sit(-ground-idle|-hug|-side)?$/.test(n)
			? EMOTES.REACT?.heels?.[who] || 'sit-heels'
			: n === 'doze'
				? 'doze-heels'
				: (/-photo$/.test(n) && EMOTES.REACT?.photoSkirt?.[n.slice(0, -6)]) || n;
export const clipsOf = key => {
	const p = PERSONA[key] || PERSONA.cool;
	return [
		...new Set(
			[
				...p.idle.map(q => q[0]),
				p.walk[0],
				p.run[0],
				...p.fid,
				p.poke.clip,
				EMOTES.REACT?.spin || p.spin.clip,
				EMOTES.REACT?.head?.[key],
			].filter(Boolean),
		),
	];
};
