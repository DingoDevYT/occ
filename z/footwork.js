// Getting going, stopping, turning
import * as THREE from 'three';
import { KEYED } from './motion.js';
import { later, moves, curve, flow, REST, ready, defFor } from './keys.js';
const eu3 = new THREE.Quaternion();
const ax = new THREE.Vector3();
const ODD = /^(hips\.side|root\.side|.*\.(turn|tilt))$/;
const other = n =>
	n
		.replace(/L(?=\.|$)/, '#')
		.replace(/R(?=\.|$)/, 'L')
		.replace('#', 'R');
export const area = u => (u <= 0 ? 0 : u >= 1 ? u - 0.5 : u ** 3 - u ** 4 / 2);
export const V = n => moves[n].stride / moves[n].len;
export const reach = n => moves[n].ch['footL.fwd'].find(k => k[0] === 0)[1];
export const gap = n => moves[n].ch['footL.out'][0][1];
export const toes = n => moves[n].ch['rollL.yaw'][0][1];
export const pitch = n => curve(moves[n].ch['rollL.pitch'], moves[n].len, 1);
export const one = f => Array.from({ length: f }, (_, i) => i);

export const footOf = n => {
	const D = moves[n];
	const [, b] = D.plant.L[0];
	const v = V(n);
	const c = reach(n);
	const mid = k => (D.ch['footL.' + k] || []).filter(z => z[0] > b && z[0] < D.len);
	const o = D.ch['footL.out'][0][1];
	const F = flow([[b, c - v * b], ...mid('fwd'), [D.len, c]], -v, -v * (D.catch ?? 0.35));
	const O = flow([[b, o], ...mid('out'), [D.len, o]]);
	const U = flow([[b, 0], ...mid('lift'), [D.len, 0]]);
	return p => {
		p = ((p % D.len) + D.len) % D.len;
		return p <= b ? [o, 0, c - v * p] : [O(p), U(p), F(p)];
	};
};
export const join = (n, from, to, phase, step = 0.5) => {
	const f = footOf(n);
	const K = [];
	for (let t = from; t <= to + 1e-6; t += step) K.push([t, f(phase(t))]);
	return i => K.map(([t, z]) => [t, z[i]]);
}; // keys copied from the loop

export const STAND = {
	cool: [-2, -4, -3],
	cheerful: [-2, -5, 1],
	shy: [2, 9, 6],
	grumpy: [0, 5, 4],
	sleepy: [3, 11, -5],
	proud: [-5, -10, -3],
	chaotic: [2, 1, 0],
	elegant: [-2, -3, -3],
};
export const stance = who => {
	const [c, h, s] = STAND[who] || [0, 0, 0];
	return { 'chest.lean': c, 'head.lean': h, 'sh.up': s };
};

const mean = (D, n) => {
	const K = D.ch[n];
	if (!K || typeof K[0][1] !== 'number') return REST[n.replace(/[LR](?=\.|$)/, '')] ?? 0;
	const c = curve(K, D.len, 1);
	let s = 0;
	for (let i = 0; i < 24; i++) s += c((i / 24) * D.len);
	return s / 24;
};
const ARM = /^(arm|elb|hand|grip|fin|reach)(?!len)[LR]?(\.|$)/;

export function passage(
	loop,
	{ len, off = 0, show, over = {}, feet, plant, way, turn, mark, right, ...rest },
) {
	const D = moves[loop];
	const home = stance(loop.replace(/^\w+-?/, ''));
	const w = curve(show, len);
	const tracks = {};
	const starts = show[0][1] < 0.5;
	const held = x => starts || (/^walk/.test(loop) && mean(D, 'elb' + x + '.bend') > 55);
	if (right) {
		off += D.len / 2;
		over = Object.fromEntries(
			Object.entries(over).map(([n, K]) => [n, ODD.test(n) ? K.map(([f, v, ...e]) => [f, -v, ...e]) : K]),
		);
		feet = Object.fromEntries(Object.entries(feet).map(([n, K]) => [other(n), K]));
		plant = { L: plant.R, R: plant.L };
		turn = turn?.map(([f, v, ...e]) => [f, -v, ...e]);
	}
	for (const n in D.ch) {
		if (/^(foot|roll|root)/.test(n)) continue;
		const K = D.ch[n];
		const base = n.replace(/[LR](?=\.|$)/, '');
		const whole =
			ARM.test(n) &&
			(/L(?=\.|$)/.test(n) ? held('L') : /R(?=\.|$)/.test(n) ? held('R') : held('L') && held('R'));
		if (typeof K[0][1] !== 'number') {
			const a = whole || w(0) > 0.5;
			const b = whole || w(len) > 0.5;
			tracks[n] = [
				[0, a ? K[0][1] : REST[base]],
				[len * 0.3, a ? K[0][1] : REST[base]],
				[len * 0.7, b ? K[0][1] : REST[base]],
			];
			continue;
		}
		const c = curve(K, D.len, 1);
		const r = whole ? mean(D, n) : (REST[base] ?? 0) + (home[base] || 0);
		tracks[n] = one(len + 1).map(t => [
			t,
			r + (c(t + off) - r) * (/^(arm|elb|hand|sh|grip)/.test(n) ? w(t - 1.2) : w(t)),
		]);
	}
	for (const n in over) {
		const o = curve(over[n], len);
		const add = k => {
			const r = REST[k.replace(/[LR]\./, '.')] ?? 0;
			tracks[k] = (tracks[k] || one(len + 1).map(t => [t, r])).map(([t, v]) => [t, v + o(t)]);
		};
		if (/^(arm|elb|hand|sh|grip|armlen|leglen)\./.test(n)) {
			add(n.replace('.', 'L.'));
			add(n.replace('.', 'R.'));
		} else add(n);
	}
	if (way) tracks['root.fwd'] = one(len * 2 + 1).map(i => [i / 2, way(i / 2)]);
	if (turn) tracks['root.turn'] = turn;
	return {
		fps: D.fps,
		len,
		loop: 0,
		mode: 'action',
		hang: D.hang,
		borrow: { loop, off, show },
		versions: Object.fromEntries(
			Object.entries(D.versions).map(([k, v]) => [k, { scale: v.scale, add: v.add }]),
		),
		...rest,
		tracks: { ...tracks, ...feet },
		plant,
		mark,
	};
}
// The same move led by the other foot
const flip = d => {
	const T = {};
	for (const n in d.tracks)
		T[other(n)] = ODD.test(n) ? d.tracks[n].map(([f, v, ...e]) => [f, -v, ...e]) : d.tracks[n];
	return { ...d, tracks: T, plant: { L: d.plant.R, R: d.plant.L } };
};

const walkStart = n => {
	const v = V(n);
	const D = moves[n];
	const c = reach(n);
	const pit = pitch(n);
	const way = t => v * 10 * area((t - 1) / 10);
	const land = way(23) - way(11) + (c - v * 12);
	const on = join(n, 16, 22.5, t => t + 1);
	return passage(n, {
		len: 23,
		off: 1,
		show: [
			[0, 0],
			[4, 0.12],
			[11, 1],
			[23, 1],
		],
		way,
		mark: { 0: 'stand', 3: 'gather', 6: 'go', 11: 'contact', 23: 'walk' },
		over: {
			'hips.up': [
				[0, 0],
				[2.8, -2.4],
				[7, -0.2],
				[11, -1.5],
				[15, 0],
			],
			'hips.side': [
				[0, 0],
				[3.6, 3.2],
				[8, 1.2],
				[12, 0],
			],
			'hips.fwd': [
				[0, 0],
				[2.2, -1.6],
				[6, 3.4],
				[13, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[2.4, 3],
				[6, 4],
				[13, 0],
			],
			'chest.lean': [
				[0, 0],
				[2.4, 3],
				[5.4, 8],
				[11, 2],
				[16, 0],
			],
			'head.lean': [
				[0, 0],
				[2.6, 5],
				[6.4, -3],
				[12, 1],
				[17, 0],
			],
			'arm.swing': [
				[0, 0],
				[3, -5],
				[8, 0],
			],
			'elb.bend': [
				[0, 0],
				[3.4, 6],
				[9, 0],
			],
			'stretch.chest': [
				[0, 0],
				[3, -2.5],
				[7, 2],
				[11, 0],
			],
		},
		feet: {
			'footL.fwd': [[0, 0], ...on(2), [23, c]],
			'footL.out': [[0, 6.2], ...on(0), [23, gap(n)]],
			'footL.lift': on(1),
			'rollL.pitch': one(24).map(t => [t, t < 5 ? 0 : pit(t + 1)]),
			'rollL.yaw': D.ch['rollL.yaw'],
			'footR.fwd': [
				[0, 0],
				[6, 0],
				[8.4, 14],
				[11, land],
			],
			'footR.out': [
				[0, 6.2],
				[11, gap(n)],
			],
			'footR.lift': [
				[6.6, 4],
				[9, 4.6],
			],
			'rollR.pitch': [
				[0, 0],
				[2, 0],
				[4.4, 34],
				[6, 40],
				[8.4, 14],
				[10.2, -18],
				...one(13).map(i => [11 + i, pit(i)]),
			],
			'rollR.yaw': D.ch['rollL.yaw'],
		},
		plant: {
			L: [
				[0, 13.6],
				[23, 23.5],
			],
			R: [
				[0, 4.4],
				[11, 23.5],
			],
		},
	});
};

const walkStop = (n, right) => {
	const v = V(n);
	const D = moves[n];
	const c = reach(n);
	const pit = pitch(n);
	const T = (2 * (c - 1.5)) / v;
	const way = t => v * (Math.max(0, t) - T * area(t / T));
	return passage(n, {
		right,
		len: 30,
		show: [
			[0, 1],
			[3, 0.9],
			[12, 0.12],
			[17, 0],
			[30, 0],
		],
		way,
		mark: { 0: 'contact', 5: 'brake', 11: 'together', 14: 'over', 19: 'back', 30: 'stand' },
		over: {
			'hips.fwd': [
				[0, 0],
				[5, -2],
				[11, 2.6],
				[16.5, -0.8],
				[23, 0],
			],
			'hips.up': [
				[0, 0],
				[8, -0.5],
				[12.6, -1.8],
				[18, 0.3],
				[25, 0],
			],
			'hips.side': [
				[0, 0],
				[8, 1.6],
				[14, -0.6],
				[21, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[5, -4],
				[12, 3],
				[18, -1],
				[25, 0],
			],
			'chest.lean': [
				[0, 0],
				[5, -5],
				[12.6, 6],
				[18.6, -2],
				[26, 0],
			],
			'head.lean': [
				[0, 0],
				[5, 3],
				[14, 6],
				[20.4, -2],
				[28, 0],
			],
			'chest.turn': [
				[0, 0],
				[12, -4],
				[19, 1.4],
				[27, 0],
			],
			'arm.swing': [
				[0, 0],
				[9, 3],
				[14, 11],
				[20.4, -4],
				[27, 0],
			],
			'elb.bend': [
				[0, 0],
				[15, 10],
				[22, -2],
				[28, 0],
			],
			'hand.flex': [
				[0, 0],
				[12, -8],
				[17, 12],
				[24, 0],
			],
			'sh.up': [
				[0, 0],
				[12, -2],
				[17, 1],
				[24, 0],
			],
			'stretch.chest': [
				[0, 0],
				[12.6, -2.5],
				[18, 1],
				[24, 0],
			],
		},
		feet: {
			'footL.fwd': [[0, c]],
			'footL.out': [[0, gap(n)]],
			'rollL.pitch': [
				[0, pit(0)],
				[1.4, -10],
				[2.8, 0],
				[30, 0],
			],
			'rollL.yaw': D.ch['rollL.yaw'],
			'footR.fwd': [
				[0, c - v * 12],
				[2.6, -30],
				[7, -11],
				[11, -1],
			],
			'footR.out': [
				[0, gap(n)],
				[7, 7],
				[11, 12.2 - gap(n)],
			],
			'footR.lift': [
				[5, 3.4],
				[8.4, 3.4],
			],
			'rollR.pitch': [
				[0, pit(12)],
				[2.6, pit(14.6)],
				[4.6, 54],
				[8, 16],
				[10, -5],
				[11.4, 0],
				[30, 0],
			],
			'rollR.yaw': [
				[0, toes(n)],
				[11, 9],
			],
		},
		plant: {
			L: [[0, 30.5]],
			R: [
				[0, 2.6],
				[11, 30.5],
			],
		},
	});
};

const runStart = n => {
	const v = V(n);
	const D = moves[n];
	const c = reach(n);
	const pit = pitch(n);
	const way = t => v * 12 * area((t - 2) / 12);
	const land = way(14.7) - way(10) + (c - v * 4.7);
	const on = join(n, 15.2, 18, t => t - 10, 0.4);
	const in_ = join(n, 14.8, 17.6, t => t - 2, 0.4);
	return passage(n, {
		len: 18,
		off: -2,
		catch: D.catch,
		show: [
			[0, 0],
			[3, 0.15],
			[9, 1],
			[18, 1],
		],
		way,
		air: 1,
		mark: { 0: 'stand', 3: 'crouch', 7: 'push', 10: 'contact', 18: 'run' },
		over: {
			'hips.up': [
				[0, 0],
				[3, -7],
				[7.6, -1],
				[11, 0],
			],
			'hips.side': [
				[0, 0],
				[3, 2.4],
				[8, 0],
			],
			'hips.fwd': [
				[0, 0],
				[2.6, -3],
				[7, 5],
				[14, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[3, 10],
				[7, 10],
				[14, 0],
			],
			'chest.lean': [
				[0, 0],
				[3, 14],
				[7, 18],
				[12, 6],
				[18, 0],
			],
			'head.lean': [
				[0, 0],
				[3, 8],
				[7, -2],
				[13, 0],
			],
			'arm.swing': [
				[0, 0],
				[3, -18],
				[7, 0],
			],
			'elb.bend': [
				[0, 0],
				[3, 30],
				[8, 0],
			],
			'arm.out': [
				[0, 0],
				[3, 9],
				[8, 0],
			],
			'stretch.chest': [
				[0, 0],
				[3, -4],
				[7, 4],
				[10, 0],
			],
		},
		feet: {
			'footL.fwd': [[0, 0], [10.4, -40], [13, -14], ...in_(2), [18, c]],
			'footL.out': [[0, 6.2], [13, gap(n) + 1.5], ...in_(0), [18, gap(n)]],
			'footL.lift': [[10, 13], [12.8, 21], ...in_(1)],
			'rollL.pitch': [
				[0, 0],
				[3, 0],
				[5, 18],
				[8.2, 58],
				[10.4, 86],
				[12, 80],
				[14.2, 36],
				[16.2, 0],
				[17.4, -9],
				[18, pit(0)],
			],
			'rollL.yaw': D.ch['rollL.yaw'],
			'footR.fwd': [[0, 0], [6, 2], [8, 18], [10, land], ...on(2)],
			'footR.out': [[0, 6.2], [10, gap(n)], ...on(0)],
			'footR.lift': [[5.6, 9], [8, 11], ...on(1).map(([t, v]) => [t, v + 1.6 * Math.min(1, (t - 14.7) / 2)])],
			'rollR.pitch': [
				[0, 0],
				[2, 6],
				[3.4, 30],
				[5.4, 46],
				[7.8, 14],
				[9.4, -8],
				[10, pit(0)],
				...one(16).map(i => [10.5 + i / 2, pit(0.5 + i / 2)]),
			],
			'rollR.yaw': D.ch['rollL.yaw'],
		},
		plant: {
			L: [
				[0, 8.2],
				[18, 18.5],
			],
			R: [
				[0, 3.4],
				[10, 14.7],
			],
		},
	});
};

const runStop = (n, right) => {
	const v = V(n);
	const c = reach(n);
	const pit = pitch(n);
	const T = 14;
	const w1 = t => v * (Math.max(0, t) - T * area(t / T));
	const on = join(n, 0, 2, t => t + 8);
	const creep = u => {
		u = Math.min(1, Math.max(0, (u - 12) / 12));
		return u * u * (3 - 2 * u);
	};
	const rest = w1(7.4) + 29 - w1(40) - 1.5;
	const way = t => w1(t) + rest * creep(t);
	return passage(n, {
		right,
		len: 36,
		show: [
			[0, 1],
			[3, 0.8],
			[8, 0.15],
			[12, 0],
			[36, 0],
		],
		way,
		air: 1,
		catch: 1,
		mark: { 0: 'contact', 4: 'reach', 7: 'brake', 11: 'sink', 19: 'together', 25: 'back', 36: 'stand' },
		over: {
			'hips.up': [
				[0, 0],
				[4.7, -2.4],
				[7.4, -9.6],
				[12, -14.8],
				[18, -4],
				[21, -2.2],
				[26, 0.3],
				[32, 0],
			],
			'hips.fwd': [
				[0, 0],
				[7.6, -8],
				[12.4, -3],
				[19, 3],
				[25, -0.8],
				[32, 0],
			],
			'hips.side': [
				[0, 0],
				[9, -1.6],
				[15, -2.4],
				[21, 0.8],
				[28, 0],
			],
			'pelvis.lean': [
				[0, 0],
				[5.6, -15],
				[8.4, -14],
				[13, 9],
				[20, 4],
				[26, -1],
				[33, 0],
			],
			'chest.lean': [
				[0, 0],
				[5.6, -26],
				[8.6, -23],
				[14, 22],
				[21, 5],
				[27, -4],
				[34, 0],
			],
			'chest.turn': [
				[0, 0],
				[8, 10],
				[14, -8],
				[22, 3],
				[30, 0],
			],
			'head.lean': [
				[0, 0],
				[5, 6],
				[9, 7],
				[15.8, 14],
				[23, -4],
				[31, 0],
			],
			'head.turn': [
				[0, 0],
				[9, -5],
				[16, 3],
				[25, 0],
			],
			'arm.swing': [
				[0, 0],
				[7.4, 20],
				[14, -24],
				[21.4, 9],
				[28, -2],
				[34, 0],
			],
			'arm.out': [
				[0, 0],
				[8, 36],
				[15, 14],
				[23, 3],
				[30, 0],
			],
			'elb.bend': [
				[0, 0],
				[9, 28],
				[16, 34],
				[24, 2],
				[31, 0],
			],
			'hand.flex': [
				[0, 0],
				[9, -16],
				[16, 18],
				[24, -4],
				[31, 0],
			],
			'sh.up': [
				[0, 0],
				[8, 6],
				[14, -4],
				[22, 1],
				[30, 0],
			],
			'stretch.chest': [
				[0, 0],
				[7, 3],
				[12, -4],
				[20, 1.4],
				[28, 0],
			],
			'stretch.pelvis': [
				[0, 0],
				[12, -3],
				[20, 0],
			],
		},
		feet: {
			'footL.fwd': [
				[0, c],
				[7.6, -34],
				[10.6, -18],
				[13.4, -20],
				[16.6, -12],
				[19.4, -2],
			],
			'footL.out': [
				[0, gap(n)],
				[11, 9],
				[19.4, 7.6],
			],
			'footL.lift': [
				[7, 9],
				[10, 5],
				[15, 2.6],
				[16.8, 4.6],
			],
			'rollL.pitch': [
				[0, pit(0)],
				[1, 0],
				[2.4, 4],
				[4.7, 56],
				[7, 76],
				[10, 44],
				[11.6, 26],
				[13.6, 30],
				[15, 40],
				[17.6, 12],
				[19.4, 0],
				[36, 0],
			],
			'rollL.yaw': [
				[0, toes(n)],
				[11, 16],
				[19.4, 8],
			],
			'footR.fwd': [...on(2), [4.6, 11], [6.2, 26], [7.4, 29]],
			'footR.out': [...on(0), [7.4, 5.6]],
			'footR.lift': [...on(1), [4.4, 14], [6, 6], [7.4, 0]],
			'rollR.pitch': [
				[0, pit(8)],
				[1, pit(9)],
				[2, pit(10)],
				[4.2, 26],
				[6, -10],
				[7.4, -20],
				[8.8, -7],
				[10.2, 0],
				[36, 0],
			],
			'rollR.yaw': [
				[0, toes(n)],
				[7.4, 8],
			],
		},
		plant: {
			L: [
				[0, 4.7],
				[11.4, 13.8],
				[19.4, 36.5],
			],
			R: [[7.4, 36.5]],
		},
	});
};

for (const p of ['', '-cool', '-cheerful', '-shy', '-grumpy', '-sleepy', '-proud', '-chaotic', '-elegant']) {
	const w = 'walk' + p;
	const r = 'run' + p;
	const act = { loop: 0, mode: 'action' };
	const run = { ...act, air: 1, fade: 0.08 };
	later('start-walk' + p, { ...act, fade: 0.12 }, () => walkStart(w));
	later('start-run' + p, run, () => runStart(r));
	later(`stop-walk${p}-l`, { ...act, fade: 0.1 }, () => walkStop(w));
	later(`stop-walk${p}-r`, { ...act, fade: 0.1 }, () => walkStop(w, 1));
	later(`stop-run${p}-l`, run, () => runStop(r));
	later(`stop-run${p}-r`, run, () => runStop(r, 1));
}

// Where a foot has to land, seen from a body that still has d degrees to turn
const spot = (s, d, out, fwd, toe) => {
	const g = s === 'L' ? 1 : -1;
	const a = (d * Math.PI) / 180;
	const x = g * out * Math.cos(a) + fwd * Math.sin(a);
	const z = -g * out * Math.sin(a) + fwd * Math.cos(a);
	return [g * x, z, g * d + toe];
};
const turning = (end, len, turn, steps, over) => {
	const at = curve(turn, len);
	const T = { 'root.turn': turn, ...over };
	const plant = { L: [], R: [] };
	for (const s of ['L', 'R']) {
		const S = steps.filter(z => z[0] === s);
		const a = 'foot' + s;
		const r = 'roll' + s;
		T[a + '.out'] = [[0, 6.2]];
		T[a + '.fwd'] = [[0, 0]];
		T[r + '.yaw'] = [[0, 6]];
		T[a + '.lift'] = [[0, 0]];
		T[r + '.pitch'] = [[0, 0]];
		let t0 = 0;
		for (const [, up, dn, to, h] of S) {
			plant[s].push([t0, up]);
			const p = spot(s, to - at(dn), 6.2, 0, 6);
			const m = (up + dn) / 2;
			T[a + '.out'].push([dn, p[0]]);
			T[a + '.fwd'].push([dn, p[1]]);
			T[r + '.yaw'].push([dn, p[2]]);
			T[a + '.lift'].push([m, h]);
			T[r + '.pitch'].push([Math.max(t0 + 0.1, up - 2), 0], [up, 26], [m, 14], [dn, 3], [dn + 1, 0]);
			t0 = dn;
		}
		plant[s].push([t0, len + 0.5]);
	}
	return {
		fps: 24,
		len,
		loop: 0,
		mode: 'action',
		tracks: T,
		plant,
		versions: moves.walk.versions && {
			masc: { add: { 'arm.out': 4, 'roll.yaw': 4 } },
			heavy: { scale: { fps: 0.85 }, add: { 'arm.out': 12 } },
			petit: { scale: { fps: 1.12, 'head.tilt': 1.6 }, add: { 'arm.out': 12 } },
		},
	};
};
const quarter = () =>
	turning(
		90,
		24,
		[
			[0, 0],
			[2.6, 0],
			[5, 12],
			[10, 70],
			[15, 90],
			[24, 90],
		],
		[
			['L', 3.4, 8, 90, 3.4],
			['R', 7.6, 13, 90, 4],
		],
		{
			'head.turn': [
				[0, 0],
				[3.4, 30],
				[7, 32],
				[12, 6],
				[16, -4],
				[21, 0],
			],
			'head.lean': [
				[0, 0],
				[3, 3],
				[8, 4],
				[14.6, 3],
				[19, 0],
			],
			'head.tilt': [
				[0, 0],
				[5, -4],
				[13, 3],
				[19, 0],
			],
			'chest.turn': [
				[0, 0],
				[2, -3],
				[6, 14],
				[10, 12],
				[15, -7],
				[21, 0],
			],
			'chest.lean': [
				[0, 0],
				[4, 3],
				[9, 4],
				[14, 5],
				[19, -1],
				[24, 0],
			],
			'chest.tilt': [
				[0, 0],
				[6, -4],
				[13, 3],
				[19, 0],
			],
			'pelvis.turn': [
				[0, 0],
				[2, -2],
				[7, 8],
				[13, -4],
				[19, 0],
			],
			'pelvis.tilt': [
				[0, 0],
				[5.6, -3],
				[10.4, 3],
				[16, 0],
			],
			'hips.side': [
				[0, 0],
				[4.4, -2.8],
				[10, 2.4],
				[16.4, -0.4],
				[21, 0],
			],
			'hips.up': [
				[0, -0.6],
				[3, -2],
				[6, -1.4],
				[8.6, -2.6],
				[11, -1.6],
				[14, -3],
				[19, -0.4],
				[24, -0.6],
			],
			'armL.swing': [
				[0, 2],
				[6, -8],
				[12, 14],
				[18, -1],
				[24, 2],
			],
			'armR.swing': [
				[0, 2],
				[6, 14],
				[12, -12],
				[18, 5],
				[24, 2],
			],
			'arm.out': [
				[0, 12],
				[9, 24],
				[16, 13],
				[24, 12],
			],
			'elb.bend': [
				[0, 14],
				[11, 26],
				[18, 12],
				[24, 14],
			],
			'hand.side': [
				[0, 0],
				[8, -8],
				[15, 7],
				[22, 0],
			],
			'stretch.chest': [
				[0, 0],
				[8, 1.5],
				[14, -2],
				[20, 0],
			],
		},
	);
const about = () =>
	turning(
		180,
		30,
		[
			[0, 0],
			[2.6, 0],
			[5, 16],
			[10, 110],
			[14.6, 172],
			[18, 180],
			[30, 180],
		],
		[
			['L', 3.4, 7.4, 112, 4],
			['R', 7, 12.4, 176, 5],
			['L', 12, 16.6, 180, 4],
		],
		{
			'head.turn': [
				[0, 0],
				[3.4, 38],
				[8, 42],
				[14, 10],
				[19, -6],
				[25, 0],
			],
			'head.lean': [
				[0, 0],
				[3, 4],
				[9, 3],
				[17.4, 6],
				[23, -1],
				[29, 0],
			],
			'head.tilt': [
				[0, 0],
				[6, -6],
				[15, 4],
				[22, 0],
			],
			'chest.turn': [
				[0, 0],
				[2, -5],
				[6.4, 18],
				[12, 16],
				[18, -10],
				[24, 2],
				[30, 0],
			],
			'chest.lean': [
				[0, 0],
				[4, 5],
				[9, 5],
				[16.6, 8],
				[22, -2],
				[28, 0],
			],
			'chest.tilt': [
				[0, 0],
				[7, -7],
				[15, 5],
				[22, 0],
			],
			'pelvis.turn': [
				[0, 0],
				[2, -4],
				[7, 10],
				[15, -6],
				[21, 0],
			],
			'pelvis.tilt': [
				[0, 0],
				[5.6, -4],
				[10, 4],
				[14.6, -3],
				[20, 0],
			],
			'hips.side': [
				[0, 0],
				[4.4, -3],
				[9.6, 2.6],
				[14.4, -2.4],
				[20, 0.4],
				[25, 0],
			],
			'hips.up': [
				[0, -0.6],
				[3, -3],
				[6, -1.6],
				[8, -3],
				[10.4, -1.6],
				[13, -3],
				[17, -4],
				[22.6, -0.3],
				[30, -0.6],
			],
			'armL.swing': [
				[0, 2],
				[7, -14],
				[15, 20],
				[22, -4],
				[29, 2],
			],
			'armR.swing': [
				[0, 2],
				[7, 20],
				[15, -18],
				[22, 7],
				[29, 2],
			],
			'arm.out': [
				[0, 12],
				[10, 34],
				[19, 13],
				[30, 12],
			],
			'elb.bend': [
				[0, 14],
				[13, 36],
				[21, 11],
				[30, 14],
			],
			'hand.side': [
				[0, 0],
				[9, -12],
				[18, 10],
				[26, 0],
			],
			'stretch.chest': [
				[0, 0],
				[9, 2.5],
				[17, -3],
				[23, 0],
			],
			'knee.out': [
				[6, 0],
				[11.6, 26],
				[14, 20],
				[17.6, 0],
			],
		},
	); // the toes point at each other for a moment: the knees open, or they would meet
later('turn-l', { loop: 0, mode: 'action', fade: 0.1 }, quarter);
later('turn-r', { loop: 0, mode: 'action', fade: 0.1 }, () => flip(quarter()));
later('turn-back', { loop: 0, mode: 'action', fade: 0.1 }, about);
const ease = (K, d) => K?.map(([f, v]) => [f, v + d]); // softer knees
// On the move: the same walk or run on a curve
for (const p of ['', '-cool', '-cheerful', '-shy', '-grumpy', '-sleepy', '-proud', '-chaotic', '-elegant'])
	for (const [side, g] of [
		['left', 1],
		['right', -1],
	]) {
		later('walk' + p + '-' + side, { loop: 1, mode: 'walk', gaze: 0.1 }, () => ({
			from: 'walk' + p,
			arc: 70 * g,
			stand: ease(moves['walk' + p].stand, 5),
			push: ease(moves['walk' + p].push, 9),
			scale: { stride: 0.88, 'foot.fwd': 0.88 },
			add: {
				'head.turn': 17 * g,
				'head.tilt': -2 * g,
				'chest.turn': 8 * g,
				'chest.tilt': -4 * g,
				'pelvis.turn': 3 * g,
				'pelvis.tilt': -2 * g,
				'hips.side': 1.6 * g,
				'hips.up': -0.9,
			},
		}));
		later('run' + p + '-' + side, { loop: 1, mode: 'run', gaze: 0.1, air: 1 }, () => ({
			from: 'run' + p,
			arc: 74 * g,
			scale: { stride: 0.92, 'foot.fwd': 0.92 },
			add: {
				'hips.up': -0.6,
				'head.turn': 18 * g,
				'head.tilt': -4 * g,
				'chest.turn': 9 * g,
				'chest.tilt': -10 * g,
				'pelvis.turn': 3 * g,
				'pelvis.tilt': -6 * g,
				'hips.side': 6 * g,
			},
		}));
	}

const LOOPS = /^(walk|run)(-(cool|cheerful|shy|grumpy|sleepy|proud|chaotic|elegant))?(-(left|right))?$/;
export function via(life, mode) {
	const now = life.name || '';
	const to = life.p?.[mode]?.[0];
	const G = LOOPS.exec(now);
	const base = G && now.replace(/-(left|right)$/, '');
	if (life.reduced) return null;
	if (
		(mode === 'walk' || mode === 'run') &&
		(life.mode === 'idle' || (life.mode === 'action' && !life.U?.travels && !life.passing)) &&
		LOOPS.test(to || '')
	)
		return { clip: 'start-' + to, time: 0, fade: 0.12, then: mode };
	if (mode === 'idle' && G && life.a) {
		const beat = life.dur / (life.U?.cycles || 1);
		const u = (life.a.time / beat) % 1;
		const half = (u * 2) % 1;
		const late = half > (/^run/.test(base) ? 0.3 : 0.26);
		if (late && half < 0.96) return { wait: ((1 - half) * beat) / 2 };
		return {
			clip: `stop-${base}-${u < 0.25 || (half >= 0.96 && u > 0.5) ? 'l' : 'r'}`,
			time: late ? 0 : (half * beat) / 2,
			fade: Math.max(0.1 + 0.2 * (late ? 0 : half), (life.U?.cycles || 1) > 1 ? 0.36 : 0),
			then: 'idle',
		};
	}
	return null;
}

export const match = (from, to, u) => {
	from = /^run/.test(from);
	to = /^run/.test(to);
	if (from === to) return u;
	const DOWN = 2.6 / 12;
	const OFF = 4.7 / 8;
	const i = Math.floor(u * 2);
	const h = u * 2 - i;
	return (
		(to
			? (i + (h <= DOWN ? 0 : ((h - DOWN) / (1 - DOWN)) * OFF)) / 2
			: h <= OFF
				? (i + 0.27 + (0.68 * h) / OFF) / 2
				: (i + 1.27) / 2) % 1
	);
};

export const inStep = (life, name) => {
	if (!life.a || !life.loop || !LOOPS.test(life.name || '') || !LOOPS.test(name || '')) return undefined;
	const one = life.dur / (life.U?.cycles || 1);
	const D = ready(name) && defFor(name, life.h.av);
	return D ? (match(life.name, name, (life.a.time / one) % 1) * D.len) / D.fps : undefined;
};

export function door(life, name) {
	if (life.reduced) return null;
	let now = life.name || '';
	if (/-in$/.test(now) && life.a && life.a.time > life.dur * 0.5 && now.slice(0, -3) !== name)
		now = now.slice(0, -3);
	if (now && now !== name && KEYED[now + '-out'] && name !== now + '-out') return now + '-out';
	return KEYED[name + '-in'] && now !== name && now !== name + '-in' ? name + '-in' : null;
}

export function travelled(clip, t0, t1) {
	const U = clip?.userData;
	const T = U?.trail;
	if (!T || U.loop) return null;
	const at = t => {
		const x = Math.min(U.n, Math.max(0, t * 60));
		const i = Math.min(U.n - 1, Math.floor(x));
		const f = x - i;
		return [0, 1, 2].map(c => T[i * 3 + c] * (1 - f) + T[i * 3 + 3 + c] * f);
	};
	const a = at(t0);
	const b = at(t1);
	const c = Math.cos(a[2]);
	const s = Math.sin(a[2]);
	const x = b[0] - a[0];
	const z = b[1] - a[1];
	return [x * c - z * s, x * s + z * c, b[2] - a[2]];
}

export function lock(L, F, G, on, dt) {
	const r = L.root;
	const [x, z, a] = r.d;
	const c = Math.cos(a);
	const s = Math.sin(a);
	const q = F.q;
	const back = (X, Z, Y) => {
		F.o.x = X * c - Z * s;
		F.o.z = X * s + Z * c;
		F.o.y = Y;
	};
	const turn = h => {
		const y = Math.sin(h / 2);
		const w = Math.cos(h / 2);
		q.set(w * q.x + y * q.z, w * q.y + y * q.w, w * q.z - y * q.x, w * q.w - y * q.y);
	};
	const twin = F === L.feet.L ? L.feet.R : L.feet.L;
	if (F.free && Math.hypot(F.o.x, F.o.z) < 0.015 * L.k) F.free = 0;
	if (!on) F.free = 0;
	if (on && F.on && F.goal && !F.free) {
		if (F.U !== L.U) {
			back(F.goal.x - x, F.goal.z - z, F.goal.y);
			F.o.sub(G);
			turn(-a);
			const gone = Math.hypot(F.o.x, F.o.z);
			if (gone > 0.13 * L.k && !(twin.free > 0)) F.free = gone;
		} // another clip took over with the foot on the ground: it does not move
		else {
			const [ex, ez, ea] = r.e;
			const ec = Math.cos(ea);
			const es = Math.sin(ea);
			const A = F.g.x - ex;
			const B = F.g.z - ez;
			const y = F.o.y * Math.exp(-dt * 9);
			back(F.goal.x - x, F.goal.z - z, y);
			turn(ea - a);
			const rx = G.x - (A * ec - B * es);
			const rz = G.z - (A * es + B * ec);
			const w = 2 * Math.atan2(q.y, q.w);
			const rc = Math.cos(w);
			const rs = Math.sin(w);
			F.o.x += rx * rc + rz * rs - G.x;
			F.o.z += rz * rc - rx * rs - G.z;
		}
		const X = G.x + F.o.x;
		const Z = G.z + F.o.z;
		const far = Math.hypot(X, Z);
		const most = 0.6 * L.k;
		if (far > most) {
			F.o.x = (X * most) / far - G.x;
			F.o.z = (Z * most) / far - G.z;
		}
		F.ov?.set(0, 0, 0);
		F.melt = 0;
	} else {
		const om = 15;
		const v = (F.ov ||= F.o.clone().set(0, 0, 0));
		const k = 1 / (1 + om * dt) ** 2;
		if (F.on && !on) v.set(0, 0, 0);
		v.addScaledVector(F.o, -om * om * dt).multiplyScalar(k);
		F.o.addScaledVector(v, dt);
		F.melt = Math.min(1, (F.melt || 0) + dt / 0.1);
		const u = 1 - Math.exp(-dt * 13 * F.melt);
		if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
		q.set(q.x * (1 - u), q.y * (1 - u), q.z * (1 - u), q.w * (1 - u) + u).normalize();
	}
	if (F.free)
		F.o.y = Math.max(
			F.o.y,
			0.55 * Math.hypot(F.o.x, F.o.z) * Math.max(0, 1 - Math.hypot(F.o.x, F.o.z) / F.free) + 0.0,
		); // a foot that is far from where the new move wants it takes a quick step there
	F.on = on;
	F.U = L.U;
	F.step = 0;
	F.mt = 1;
	(F.g ||= G.clone()).copy(G);
	(F.goal ||= G.clone()).copy(G).add(F.o);
}
// Into a curve: the eyes and head go first, the shoulders follow, and the body leans in over the feet
export function bank(L) {
	const r = L.root;
	if (!r || !L.U?.keyed || (!r.steer && !r.bank && !r.push)) return;
	const B = n => L.human[L.at.get('J_Bip_' + n)];
	const q = eu3;
	const b = r.bank || 0;
	const s = r.steer || 0;
	const y = L.hipB.position.y;
	q.setFromAxisAngle(ax.set(0, 0, 1), -b);
	L.hipB.quaternion.premultiply(q);
	L.hipB.position.x += Math.sin(b) * y * 0.8;
	L.hipB.position.y -= (1 - Math.cos(b)) * y;
	const add = (n, yaw, roll) => {
		const o = B(n);
		if (!o) return;
		o.quaternion
			.premultiply(q.setFromAxisAngle(ax.set(0, 1, 0), yaw))
			.premultiply(q.setFromAxisAngle(ax.set(0, 0, 1), roll));
	};
	const p = r.push || 0;
	if (p) {
		const nod = (n, v) => {
			const o = B(n);
			if (o) o.quaternion.premultiply(q.setFromAxisAngle(ax.set(1, 0, 0), v));
		};
		nod('C_Hips', p * 0.4);
		L.hipB.position.z += Math.sin(p) * y * 0.1;
		L.hipB.position.y -= Math.abs(p) * y * 0.11;
		nod('C_Spine', p * 0.35);
		nod('C_Chest', p * 0.35);
		const e = r.late ?? p;
		nod('C_Neck', -e * 0.4);
		nod('C_Head', -e * 0.5);
	}
	/* the eyes stay on the way, a beat late */ add('C_Spine', s * 0.05, b * 0.15);
	add('C_Chest', s * 0.07, b * 0.15);
	add('C_Neck', s * 0.12, b * 0.3);
	add('C_Head', s * 0.18, b * 0.3);
}
