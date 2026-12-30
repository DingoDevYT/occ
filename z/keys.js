// HAND-KEYED ANIMATION: the format and the solver
import * as THREE from 'three';
import { H, clamp, lerp } from './avatar.js';
import { keyed } from './motion.js';
import { outline } from './hull.js';
const Q = THREE.Quaternion;
const V = THREE.Vector3;
const DEG = Math.PI / 180;
const EU = new THREE.Euler();
const eu = (x, y = 0, z = 0) => new Q().setFromEuler(EU.set(x * DEG, y * DEG, z * DEG, 'YXZ'));
const rx = a => eu(a);
const ry = a => eu(0, a);
const rz = a => eu(0, 0, a);
const inv = q => q.clone().invert();
const mir = q => new Q(q.x, -q.y, -q.z, q.w);
const part = (q, t) => new Q().slerp(q, t);
const mul = (...q) => q.reduce((a, b) => a.multiply(b), new Q());

const MID = {
	hips: ['side', 'up', 'fwd'],
	pelvis: ['lean', 'turn', 'tilt'],
	chest: ['lean', 'turn', 'tilt'],
	head: ['lean', 'turn', 'tilt'],
	spine: ['arch', 'crane'],
	stretch: ['pelvis', 'chest', 'head'],
	root: ['side', 'fwd', 'turn'],
};
const SIDE = {
	sh: ['up', 'fwd'],
	arm: ['swing', 'out', 'twist'],
	elb: ['bend', 'roll'],
	hand: ['flex', 'side', 'roll'],
	grip: ['curl'],
	foot: ['out', 'lift', 'fwd'],
	roll: ['pitch', 'yaw', 'bank'],
	toe: ['bend'],
	knee: ['out', 'up'],
	armlen: ['upper', 'lower'],
	leglen: ['upper', 'lower'],
	fin: null,
	reach: null,
};
export const REST = {
	'hips.up': -0.6,
	'arm.swing': 2,
	'arm.out': 12,
	'arm.twist': 12,
	'elb.bend': 14,
	'elb.roll': 8,
	'hand.flex': 5,
	'foot.out': 6.2,
	'roll.yaw': 6,
	fin: 'relax',
	reach: null,
};
const ODD = /^(hips\.side|root\.side|.*\.(turn|tilt))$/; // these change sign in a mirror

export const FIN = {
	relax: [14, 20, 12, 20, 26, 16, 25, 31, 18, 29, 34, 20, 1, 8, 12, -8, 14, 12],
	open: [0, 2, 2, 2, 4, 3, 4, 6, 4, 6, 8, 5, 7, -4, -6, 2, 2, 0],
	flat: [2, 4, 2, 2, 4, 2, 2, 4, 2, 3, 5, 3, 0, 6, 10, -4, 4, 2],
	fist: [72, 92, 58, 76, 94, 60, 78, 94, 60, 80, 92, 58, 0, 34, 34, -14, 34, 40],
	point: [4, 6, 4, 72, 92, 58, 76, 94, 60, 80, 92, 58, 0, 34, 36, -14, 36, 40],
	peace: [2, 4, 3, 2, 4, 3, 76, 94, 60, 80, 92, 58, 9, 34, 40, -14, 36, 40],
	thumb: [74, 94, 60, 78, 96, 60, 80, 96, 60, 82, 94, 58, 0, -18, -26, 18, -6, -8],
	claw: [8, 48, 40, 10, 50, 42, 12, 52, 42, 16, 52, 40, 6, 6, 4, 0, 26, 30],
	pinch: [40, 46, 20, 30, 34, 18, 26, 30, 16, 22, 26, 14, 4, 26, 30, -10, 18, 20],
};
const fingers = f => {
	if (Array.isArray(f)) return f;
	if (typeof f === 'string') return FIN[f] || FIN.relax;
	const o = Array(18).fill(0);
	let w = 0;
	for (const k in f) w += f[k];
	for (const k in f) FIN[k].forEach((v, i) => (o[i] += (v * f[k]) / w));
	return o;
};
// Named places for a hand. Other files may add their own
export const REACH = {
	hip: {
		at: 'spine',
		p: [16.8, -1, 1],
		fingers: [-0.32, -0.46, 0.83],
		palm: [-0.92, -0.1, -0.38],
		elbow: [0.95, 0.05, -0.42],
	},
	pocket: {
		at: 'hips',
		p: [12.6, -2, 1.5],
		fingers: [-0.14, -0.98, 0.1],
		palm: [-1, 0.15, -0.1],
		elbow: [0.8, -0.1, -0.6],
	},
	clasp: {
		at: 'spine',
		p: [2.2, 3, 17],
		fingers: [-0.72, -0.55, 0.42],
		palm: [-0.45, -0.1, -0.88],
		elbow: [0.8, -0.5, -0.3],
		petit: { p: [2.2, 3, 19] },
	},
	claspR: {
		at: 'spine',
		p: [3.4, 1.2, 19],
		fingers: [-0.72, -0.55, 0.42],
		palm: [-0.45, -0.1, -0.88],
		elbow: [0.8, -0.5, -0.3],
		petit: { p: [3.4, 1.2, 21] },
	}, // hands held together in front
	claspUp: {
		at: 'spine',
		front: 9.8,
		p: [2, 7.4, 19.5],
		heavy: { p: [2, 10.6, 15.6] },
		fingers: [-0.8, -0.3, 0.52],
		palm: [-0.45, -0.1, -0.88],
		elbow: [0.86, -0.46, -0.2],
	},
	claspUpR: {
		at: 'spine',
		front: 9.8,
		p: [3, 5.4, 21.3],
		heavy: { p: [3, 8.6, 17.4] },
		fingers: [-0.8, -0.3, 0.52],
		palm: [-0.45, -0.1, -0.88],
		elbow: [0.86, -0.46, -0.2],
	}, // the same, a little higher and clear of the thighs
	clutch: {
		at: 'chest',
		front: 10.5,
		p: [3.2, -3, 15.5],
		fingers: [-0.66, 0.74, 0.1],
		palm: [-0.35, -0.2, -0.9],
		elbow: [0.55, -0.82, 0.05],
		petit: { p: [3.2, -4, 17] },
	},
	clutchR: {
		at: 'chest',
		front: 10.5,
		p: [4.2, -5.6, 16.5],
		fingers: [-0.66, 0.74, 0.1],
		palm: [-0.35, -0.2, -0.9],
		elbow: [0.55, -0.82, 0.05],
		petit: { p: [4.2, -6.6, 18] },
	},
	pockets: {
		at: 'hips',
		p: [14.2, -3, 1.5],
		fingers: [-0.1, -0.97, 0.2],
		palm: [-0.96, 0.05, -0.25],
		elbow: [0.74, -0.05, -0.66],
	}, // both hands in the trouser pockets, elbows back
	waist: {
		at: 'spine',
		front: 9.8,
		p: [2.5, 7.4, 16],
		fingers: [-0.86, 0.02, 0.46],
		palm: [-0.3, -0.62, -0.72],
		elbow: [0.86, -0.42, -0.28],
		masc: { p: [2.5, 9, 17] },
		petit: { p: [2.5, 7, 18] },
	}, // a forearm carried in front of the waist
	back: {
		at: 'hips',
		p: [6, 4.5, -15.5],
		fingers: [-0.86, -0.48, -0.12],
		palm: [0.1, -0.1, -1],
		elbow: [0.85, -0.1, -0.5],
	},
};

// curves
const EASE = {
	lin: u => u,
	hold: u => (u < 1 ? 0 : 1),
	soft: u => u * u * (3 - 2 * u),
	in: u => u ** 2.2,
	out: u => 1 - (1 - u) ** 2.6,
	snap: u => 1 - (1 - u) ** 5,
	slam: u => u ** 5,
	over: u => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
	settle: u => (1 - Math.exp(-4.2 * u)) / (1 - Math.exp(-4.2)),
};
const easing = e =>
	typeof e === 'function'
		? e
		: typeof e === 'number'
			? (
					b => u =>
						u / ((1 / b - 2) * (1 - u) + 1)
				)(clamp(e, 0.03, 0.97))
			: EASE[e];
// keys [[frame, value, ease]]; s0, s1: fixed slopes at the ends of an open curve
export function curve(keys, len, loop, s0, s1) {
	const K = keys.slice().sort((a, b) => a[0] - b[0]);
	const n = K.length;
	if (!n) return () => 0;
	if (n === 1) return () => K[0][1];
	const seg = loop ? n : n - 1;
	const h = [];
	const d = [];
	for (let i = 0; i < seg; i++) {
		const j = (i + 1) % n;
		h.push((j ? K[j][0] : K[0][0] + len) - K[i][0]);
		d.push((K[j][1] - K[i][1]) / (h[i] || 1));
	}
	const m = K.map((_, i) => {
		if (!loop && (i === 0 || i === n - 1)) return i ? (s1 ?? 0) : (s0 ?? 0);
		const p = (i + seg - 1) % seg;
		const a = d[p];
		const b = d[i];
		return a * b <= 0 ? 0 : (3 * (h[p] + h[i])) / ((2 * h[i] + h[p]) / a + (h[i] + 2 * h[p]) / b);
	});
	return t => {
		if (loop) t -= Math.floor((t - K[0][0]) / len) * len;
		else if (t <= K[0][0]) return K[0][1];
		else if (t >= K[n - 1][0]) return K[n - 1][1];
		let i = 0;
		while (i < seg - 1 && t >= K[i + 1][0]) i++;
		const j = (i + 1) % n;
		const u = clamp((t - K[i][0]) / (h[i] || 1));
		const a = K[i][1];
		const b = K[j][1];
		const e = K[i][2] !== undefined && easing(K[i][2]);
		if (e) return a + (b - a) * e(u);
		const u2 = u * u;
		const u3 = u2 * u;
		return (
			(2 * u3 - 3 * u2 + 1) * a +
			(u3 - 2 * u2 + u) * h[i] * m[i] +
			(3 * u2 - 2 * u3) * b +
			(u3 - u2) * h[i] * m[j]
		);
	};
}
// Open curve with even acceleration through its keys and given slopes at both ends: for swinging feet
export function flow(keys, s0 = 0, s1 = 0) {
	const K = keys.slice().sort((a, b) => a[0] - b[0]);
	const n = K.length;
	const h = [];
	const r = Array(n).fill(0);
	const a = Array(n).fill(0);
	const b = Array(n).fill(1);
	const c = Array(n).fill(0);
	const m = Array(n);
	if (n < 2) return () => K[0]?.[1] || 0;
	for (let i = 0; i < n - 1; i++) h.push(K[i + 1][0] - K[i][0]);
	r[0] = s0;
	r[n - 1] = s1;
	for (let i = 1; i < n - 1; i++) {
		a[i] = h[i];
		b[i] = 2 * (h[i - 1] + h[i]);
		c[i] = h[i - 1];
		r[i] = 3 * ((h[i] * (K[i][1] - K[i - 1][1])) / h[i - 1] + (h[i - 1] * (K[i + 1][1] - K[i][1])) / h[i]);
	}
	for (let i = 1; i < n; i++) {
		const w = a[i] / b[i - 1];
		b[i] -= w * c[i - 1];
		r[i] -= w * r[i - 1];
	}
	m[n - 1] = r[n - 1] / b[n - 1];
	for (let i = n - 2; i >= 0; i--) m[i] = (r[i] - c[i] * m[i + 1]) / b[i];
	return t => {
		t = clamp(t, K[0][0], K[n - 1][0]);
		let i = 0;
		while (i < n - 2 && t >= K[i + 1][0]) i++;
		const u = (t - K[i][0]) / h[i];
		const u2 = u * u;
		const u3 = u2 * u;
		return (
			(2 * u3 - 3 * u2 + 1) * K[i][1] +
			(u3 - 2 * u2 + u) * h[i] * m[i] +
			(3 * u2 - 2 * u3) * K[i + 1][1] +
			(u3 - u2) * h[i] * m[i + 1]
		);
	};
}
const soften = (f, w) => {
	if (!w) return f;
	const T = [-2, -1.33, -0.67, 0, 0.67, 1.33, 2];
	const G = T.map(x => Math.exp((-x * x) / 2));
	const s = G.reduce((a, b) => a + b);
	return t => {
		let v = 0;
		for (let i = 0; i < 7; i++) v += f(t + T[i] * w) * G[i];
		return v / s;
	};
};
// The same for things that are not numbers: which two keys, and how far between them
function between(keys, len, loop) {
	const K = keys.slice().sort((a, b) => a[0] - b[0]);
	const n = K.length;
	return t => {
		if (n === 1) return [K[0][1], K[0][1], 0];
		if (loop) t -= Math.floor((t - K[0][0]) / len) * len;
		else if (t <= K[0][0]) return [K[0][1], K[0][1], 0];
		else if (t >= K[n - 1][0]) return [K[n - 1][1], K[n - 1][1], 0];
		let i = 0;
		while (i < (loop ? n : n - 1) - 1 && t >= K[i + 1][0]) i++;
		const j = (i + 1) % n;
		const h = (j ? K[j][0] : K[0][0] + len) - K[i][0];
		const u = clamp((t - K[i][0]) / (h || 1));
		return [K[i][1], K[j][1], (easing(K[i][2]) || EASE.soft)(u)];
	};
}

const DEFS = {};
export const moves = DEFS;
const each = (name, fn) => {
	const m = /^([a-z]+?)([LR]?)(?:\.(\w+))?$/.exec(name) || [];
	const [, p, s, c] = m;
	if (!(p in MID) && !(p in SIDE)) throw new Error('keys.js: no control called ' + name);
	if (p in SIDE && !s) {
		fn(p + 'L' + (c ? '.' + c : ''), p, c, 'L');
		fn(p + 'R' + (c ? '.' + c : ''), p, c, 'R');
	} else fn(name, p, c, s);
};
function lay(base, def) {
	// put one definition on top of another
	const o = {
		...base,
		...def,
		ch: { ...(base?.ch || {}) },
		lag: { ...(base?.lag || {}), ...(def.lag || {}) },
		plant: def.plant || base?.plant,
	};
	const half = o.mirror ? o.len / 2 : 0;
	const own = {};
	const put = (n, k) => (own[n] ||= []).push(k);
	const flip = n =>
		n
			.replace(/L(?=\.|$)/, '#')
			.replace(/R(?=\.|$)/, 'L')
			.replace('#', 'R');
	for (const p of def.poses || [])
		for (const k in p) {
			if (k === 'f' || k === 'ease' || k === 'note') continue;
			each(k, (n, name, _, s) => {
				const list = MID[name] || SIDE[name];
				const e = typeof p.ease === 'object' && p.ease ? (p.ease[name + s] ?? p.ease[name]) : p.ease;
				const at = (id, v, f) => put(id, e === undefined ? [f, v] : [f, v, e]);
				if (!list) {
					at(n, p[k], p.f);
					if (half && k === name) at(flip(n), p[k], p.f + half);
					return;
				}
				[].concat(p[k]).forEach((v, i) => {
					if (v === undefined || v === null) return;
					const id = n + '.' + list[i];
					at(id, v, p.f);
					if (half) at(s ? flip(id) : id, ODD.test(id) ? -v : v, p.f + half);
				});
			});
		}
	const T = def.tracks || {};
	for (const k in T)
		each(k, (n, name, c, s) => {
			if (!c && (MID[name] || SIDE[name]))
				throw new Error('keys.js: tracks name one control, like ' + k + '.' + (MID[name] || SIDE[name])[0]);
			own[n] = T[k].map(z => z.slice());
			if (half && !s) own[n].push(...T[k].map(([f, v, ...e]) => [f + half, ODD.test(n) ? -v : v, ...e]));
			else if (half && s === 'L' && !T[flip(n)])
				own[flip(n)] = T[k].map(([f, v, ...e]) => [(f + half) % o.len, v, ...e]);
			else if (half && s === 'R' && !/[LR](\.|$)/.test(k))
				own[n] = T[k].map(([f, v, ...e]) => [(f + half) % o.len, v, ...e]);
		});
	Object.assign(o.ch, own);
	const ease = (tab, fn) => {
		for (const k in tab || {})
			if (k === 'stride' || k === 'fps') {
				if (tab === def.scale) {
					o[k] = (o[k] || 0) * tab[k];
					if (k === 'stride')
						for (const n of ['root.fwd', 'root.side'])
							if (o.ch[n]) o.ch[n] = o.ch[n].map(([f, v, ...e]) => [f, v * tab[k], ...e]);
				}
			} else
				each(k, n => {
					o.ch[n] = (o.ch[n] || [[0, REST[n.replace(/[LR]\./, '.')] ?? 0]]).map(([f, v, ...e]) => [
						f,
						fn(v, tab[k]),
						...e,
					]);
				});
	};
	ease(def.scale, (v, a) => v * a);
	ease(def.add, (v, a) => v + a);
	if (def.plant && half && def.plant.L && !def.plant.R)
		o.plant = { L: def.plant.L, R: def.plant.L.map(([a, b]) => [a + half, b + half]) };
	delete o.poses;
	delete o.tracks;
	delete o.add;
	delete o.scale;
	return o;
}
export function build(av) {
	const J = av.J;
	const n = J[H('C_Neck')][1];
	const hx = Math.abs(J[H('L_UpperLeg')][0]);
	const petit = av.kind ? av.kind === 'petit' : n < 1.17;
	const masc = !petit && J[H('L_UpperArm')][0] / n > 0.097;
	return { petit, masc, heavy: hx > 0.1 };
}
export const defFor = (name, av) => {
	const d = DEFS[name];
	const b = { ...build(av), cape: !!av.sheets?.some(s => s.cape) };
	let o = d;
	for (const k of ['masc', 'heavy', 'petit', 'cape']) if (b[k] && d.versions?.[k]) o = lay(o, d.versions[k]);
	return o;
};

// Registers a move under a name; the player finds it like any other clip
export function move(name, def) {
	const base = def.from ? DEFS[def.from] : null;
	if (def.from && !base)
		throw new Error('keys.js: ' + name + ' starts from ' + def.from + ', which is not there yet');
	const versions = {};
	for (const k of new Set([...Object.keys(base?.versions || {}), ...Object.keys(def.versions || {})]))
		versions[k] = def.versions?.[k] || base.versions[k];
	const D = (DEFS[name] = lay(base || { fps: 24, len: 24, loop: 0, mode: 'action' }, { ...def, versions }));
	D.name = name;
	keyed(name, av => bake(av, name), {
		loop: !!D.loop,
		mode: D.mode,
		fade: D.fade,
		gaze: D.gaze,
		face: D.face,
		air: !!D.air,
		pocket: D.pocket,
	});
	return D;
}

// A move that is only worked out when somebody plays it: fn returns the definition
const LATER = {};
export const later = (name, info, fn) => {
	LATER[name] = fn;
	keyed(
		name,
		av => {
			ready(name);
			return bake(av, name);
		},
		info,
	);
};
export const ready = name => {
	if (!DEFS[name] && LATER[name]) move(name, LATER[name]());
	return DEFS[name];
};
export const names = () => [...new Set([...Object.keys(DEFS), ...Object.keys(LATER)])];

// the solver: one moment of a move on one body

const before = (av, y, x) => {
	if (av.trunk === undefined) {
		try {
			av.trunk = av.list?.length ? outline(av, { keys: /^(body|top|outer|coat)$/ }) : null;
		} catch {
			av.trunk = null;
		}
	}
	const T = av.trunk;
	if (!T) return null;
	let out = 0;
	for (const dy of [-0.03, 0, 0.03])
		for (const dx of [-0.03, 0, 0.03]) {
			const X = x + dx;
			let z = 0.1;
			for (let i = 0; i < 4; i++) {
				const l = T.at(y + dy, Math.atan2(X, z));
				z = Math.sqrt(Math.max(1e-4, l * l - X * X));
			}
			out = Math.max(out, z + T.z0);
		}
	return out;
};

const headWide = av => {
	if (av.headWide === undefined) {
		let w = 0;
		const y = av.E?.world?.[1];
		const z = av.J[H('C_Head')][2] - 0.02;
		if (y)
			for (const p of av.list || [])
				if (p.key === 'headform')
					for (let i = 0; i < p.pos.length; i += 3)
						if (Math.abs(p.pos[i + 1] - y) < 0.015 && p.pos[i + 2] > z) w = Math.max(w, Math.abs(p.pos[i]));
		av.headWide = w;
	}
	return av.headWide;
};

const seatOf = av => {
	if (av.seatOf) return av.seatOf;
	const h = av.J[H('L_UpperLeg')];
	let r = 0.08;
	for (const p of av.list || [])
		if (p.key === 'body')
			for (const v of p.idx) {
				const y = p.pos[v * 3 + 1];
				if (Math.abs(p.pos[v * 3]) < Math.abs(h[0]) * 1.5 && y < h[1] + 0.03 && y > h[1] - 0.12)
					r = Math.max(r, h[2] - p.pos[v * 3 + 2]);
			}
	return (av.seatOf = r);
};
// How much of the kneeling with the knees on the floor an ordinary body gets, 0 to 1
export const kneesDown = (av, near) => {
	if (!av.kneesDown) {
		const h = av.J[H('L_UpperLeg')];
		const k = av.J[H('L_LowerLeg')];
		const soft = x => {
			x = clamp(x);
			return x * x * (3 - 2 * x);
		};
		const w = Math.abs(h[0]);
		const l = Math.hypot(h[0] - k[0], h[1] - k[1], h[2] - k[2]) / (av.J[H('C_Neck')][1] - h[1]);
		av.kneesDown = build(av).petit
			? [0, 0]
			: [
					soft((0.1 - w) / 0.015) * soft((l - 0.755) / 0.05),
					build(av).masc
						? 0
						: soft((0.0793 - w) / 0.0008) *
							soft((l - 0.81) / 0.0015) /* narrower than one step of a slider */,
				];
	}
	return av.kneesDown[near ? 1 : 0];
};
const kneesOf = av => {
	if (av.kneesOf) return av.kneesOf;
	const J = av.J;
	const h = J[H('L_UpperLeg')];
	const k = J[H('L_LowerLeg')];
	const hx = Math.abs(h[0]);
	const kx = Math.abs(k[0]);
	const mx = (hx + kx) / 2;
	const my = (h[1] + k[1]) / 2;
	const r = { front: 0.035, inner: 0.035, mid: 0.04 };
	for (const p of av.list || [])
		if (p.key === 'body')
			for (const v of p.idx) {
				const x = p.pos[v * 3];
				const y = p.pos[v * 3 + 1];
				const z = p.pos[v * 3 + 2];
				if (x < 0.004) continue;
				if (Math.abs(y - k[1]) < 0.02 && Math.abs(x - kx) < 0.16) {
					r.front = Math.max(r.front, z - k[2]);
					r.inner = Math.max(r.inner, kx - x);
				}
				if (Math.abs(y - my) < 0.02 && x < mx) r.mid = Math.max(r.mid, mx - x);
			}
	r.free = Math.max(r.inner, 2 * (r.mid - 0.012) - hx);
	r.gap = r.free * (hx > 0.1 ? (build(av).petit ? 0.66 : 0.85) : 1);
	/* thick thighs give a little */ return (av.kneesOf = r);
};

export const measured = av => {
	if (av.measured) return av.measured;
	const r = [Math.round(headWide(av) * 50)];
	const y0 = av.J[H('C_Hips')][1];
	const y1 = av.J[H('C_Neck')][1];
	const at = (T, y, a) => Math.round(T.at(y, a) * 100);
	for (let i = 1; i < 6; i++) r.push(Math.round((before(av, y0 + ((y1 - y0) * i) / 6, 0.04) ?? 0) * 100));
	if (build(av).heavy && av.list?.length) {
		const T = (av.dressed ||= outline(av, DRESSED));
		for (let i = -1; i < 7; i++)
			for (let a = -3; a < 5; a++) r.push(at(T, y0 + ((y1 - y0) * i) / 7, (a * Math.PI) / 4));
	}
	return (av.measured = r.join());
};
const DRESSED = { keys: /^(body|top|outer|coat|legs|legwear|tights|socks)$/ };

const swivel = (X, W, s, angle, off) => {
	const a = X[s + '_UpperArm'];
	const b = X[s + '_LowerArm'];
	const h0 = X[s + '_Hand'];
	const ax = h0.clone().sub(a);
	const l = ax.length();
	if (l < 0.09) return null;
	ax.multiplyScalar(1 / l);
	const e = b.clone().sub(a);
	const g = h0.clone().sub(b);
	const la = e.length();
	const lb = g.length();
	const flat = (v, n) => v.addScaledVector(n, -v.dot(n)).normalize();
	const up = new Q().setFromAxisAngle(ax, angle);
	e.applyQuaternion(up);
	g.applyQuaternion(up);
	if (!off || off.lengthSq() < 1e-7) return { up, fore: up, p: e.add(a), h: h0.clone() };
	const d = h0.clone().add(off).sub(a);
	const far = (la + lb) * (0.998 - 0.03 * Math.min(1, off.length() / 0.04));
	const dl = clamp(d.length(), Math.abs(la - lb) + 0.01, far);
	d.normalize();
	const pole = flat(flat(e.clone(), ax).applyQuaternion(new Q().setFromUnitVectors(ax, d)), d);
	const c = clamp((la * la + dl * dl - lb * lb) / (2 * la * dl), -1, 1);
	const p = d
		.clone()
		.multiplyScalar(c * la)
		.addScaledVector(pole, la * Math.sqrt(1 - c * c));
	const h = d.clone().multiplyScalar(dl);
	const q = (u, v) => new Q().setFromUnitVectors(u.clone().normalize(), v.clone().normalize());
	return { up: q(e, p).multiply(up), fore: q(g, h.clone().sub(p)).multiply(up), p: p.add(a), h: h.add(a) };
};
// The angle from where the elbow points now to straight out to its own side
const toSide = (X, W, s) => {
	const a = X[s + '_UpperArm'];
	const ax = X[s + '_Hand'].clone().sub(a).normalize();
	const flat = v => v.addScaledVector(ax, -v.dot(ax));
	const e = flat(X[s + '_LowerArm'].clone().sub(a));
	const o = flat(new V(s === 'L' ? 1 : -1, 0.12, 0.1).applyQuaternion(W.C_UpperChest));
	return Math.atan2(new V().crossVectors(e, o).dot(ax), e.dot(o));
};

const trunkAt = (av, { X, W }) => {
	const J = av.J;
	const one = id => {
		const m = new THREE.Matrix4().makeRotationFromQuaternion(inv(W[id])).elements;
		const x = X[id];
		const r = J[H(id)];
		return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10], x.x, x.y, x.z, r[0], r[1], r[2]];
	};
	return { T: (av.dressed ||= outline(av, DRESSED)), a: one('C_Hips'), b: one('C_UpperChest') };
};

const outside = ({ T, a, b }, px, py, pz, way) => {
	const g = (m, r) => {
		const x = px - m[9];
		const y = py - m[10];
		const z = pz - m[11];
		return m[r * 3] * x + m[r * 3 + 1] * y + m[r * 3 + 2] * z + m[12 + r];
	};
	const ya = g(a, 1);
	const yb = g(b, 1);
	const u = clamp(((ya + yb) / 2 - a[13]) / (b[13] - a[13]));
	const y = ya + (yb - ya) * u;
	const xa = g(a, 0);
	const x = xa + (g(b, 0) - xa) * u;
	const za = g(a, 2);
	const z = za + (g(b, 2) - za) * u - T.z0;
	const l = Math.hypot(x, z);
	if (way) way.set(x / (l || 1), 0, z / (l || 1));
	return y < a[13] - 0.05 ? 9 : l - T.at(y, Math.atan2(x, z));
};
// For every moment the smallest change that brings the arm out, then the same as one slow movement
function roundTheBelly(av, at, turn, whole, fps, loop, stay) {
	const n = Math.max(4, Math.min(120, Math.ceil((whole / fps) * 20)));
	const P = Array.from({ length: n + 1 }, (_, i) => at((i / n) * whole));
	const id = i => (loop ? ((i % n) + n) % n : clamp(i, 0, n));
	const body = P.map(q => trunkAt(av, q));
	const way = new V();
	const off = new V();
	const none = [0, 0, 0, 0];
	const size = v => Math.abs(v[0]) * 0.02 + Math.hypot(v[1], v[3]);
	let worst = 0;
	for (const s of ['L', 'R']) {
		const lack = (B, { p, h }) => {
			let d = 9;
			for (const [u, r] of ROOM)
				d = Math.min(d, outside(B, p.x + (h.x - p.x) * u, p.y + (h.y - p.y) * u, p.z + (h.z - p.z) * u) - r);
			return d;
		};
		const side = s === 'L' ? 1 : -1;
		const first = P.map(({ X, W }, k) => {
			const E = swivel(X, W, s, 0);
			return E ? lack(body[k], E) : 9;
		});
		if (!first.some(d => d < 0)) continue;
		const A = [];
		P.forEach(({ X, W }, i) => {
			let a = toSide(X, W, s);
			const l = i ? A[i - 1] : 0;
			if (i) {
				while (a - l > Math.PI) a -= 2 * Math.PI;
				while (l - a > Math.PI) a += 2 * Math.PI;
			}
			A.push(a);
		});
		let need = null;
		let price = 1e9;
		let rest = 0;
		for (const own of [0, 0.9, 3]) {
			let sum = 0;
			let left = 0;
			const N = P.map(({ X, W, tw }, k) => {
				if (first[k] >= 0) return none;
				const steps = !stay && (tw?.[s] || 0) < 1.5 ? 12 : 0;
				const el = X[s + '_LowerArm'];
				const hn = X[s + '_Hand'];
				outside(
					body[k],
					el.x + (hn.x - el.x) * 0.6,
					el.y + (hn.y - el.y) * 0.6,
					el.z + (hn.z - el.z) * 0.6,
					way,
				);
				way.x += own * side;
				way.normalize();
				let best = none;
				let most = first[k];
				for (let j = 0; j <= steps && most < 0; j++)
					for (let i = j ? 0 : 1; i <= 4; i++) {
						const x = way.x * j * 0.014;
						const z = way.z * j * 0.014;
						const E = swivel(X, W, s, (A[k] * i) / 4, off.set(x, 0, z).applyQuaternion(W.C_UpperChest));
						if (!E) break;
						const d = lack(body[k], E);
						if (d > most + 0.002) {
							most = d;
							best = [(A[k] * i) / 4, x, 0, z];
						}
						if (d >= 0) break;
					}
				left = Math.max(left, -most, size(best) - 0.04);
				sum += size(best) + Math.max(0, -most) * 15;
				return best;
			});
			if (sum < price) {
				price = sum;
				need = N;
				rest = left;
			}
			if (left <= 0) break;
		}
		worst = Math.max(worst, rest);
		let g = need.map((_, i) => {
			let m = need[i];
			for (let j = -2; j <= 2; j++) {
				const v = need[id(i + j)];
				if (size(v) > size(m)) m = v;
			}
			return m;
		});
		for (let r = 0; r < 3; r++)
			g = g.map((_, i) =>
				none.map(
					(_, c) =>
						(g[id(i - 2)][c] +
							2 * g[id(i - 1)][c] +
							3 * g[id(i)][c] +
							2 * g[id(i + 1)][c] +
							g[id(i + 2)][c]) /
						9,
				),
			);
		const fine = g => g.map((_, i) => (g[id(i - 1)] + 2 * g[id(i)] + g[id(i + 1)]) / 4);
		let much = g.map((v, i) => {
			if (size(v) < 0.002) return 1;
			const { X, W } = P[i];
			let best = 1;
			let most = -9;
			for (const m of [1, 0.66, 0.33, 0]) {
				const E = swivel(X, W, s, v[0] * m, off.set(v[1] * m, 0, v[3] * m).applyQuaternion(W.C_UpperChest));
				if (!E) return 1;
				const d = lack(body[i], E);
				if (d >= 0) return m;
				if (d > most + 0.003) {
					most = d;
					best = m;
				}
			}
			return best;
		});
		much = fine(fine(much));
		g = g.map((v, i) => v.map(x => x * much[i]));
		turn[s] = t => {
			const u = clamp(t / whole) * n;
			const i = Math.min(n - 1, Math.floor(u));
			const f = u - i;
			return none.map((_, k) => {
				const a = g[id(i - 1)][k];
				const b = g[id(i)][k];
				const c = g[id(i + 1)][k];
				const d = g[id(i + 2)][k];
				return (
					b +
					(f * (c - a)) / 2 +
					f * f * (a - 2.5 * b + 2 * c - d / 2) +
					f * f * f * (1.5 * (b - c) + (d - a) / 2)
				);
			});
		};
	}
	return worst;
}
const SINK = 0.6;
const DEEP = 0.19;
const letGo = av => {
	if (av.letGo === undefined) {
		const D = ready('sit-heels') && defFor('sit-heels', av);
		av.letGo = !!D && (solver(av, { ...D, askLeft: 1 }).left || 0) > 0.115;
	}
	return av.letGo;
};
const ROOM = [
	[0, 0.038],
	[0.35, 0.032],
	[0.7, 0.025],
];

export const kneelFails = av => {
	if (av.kneelFails === undefined) {
		const D = ready('sit-heels') && defFor('sit-heels', av);
		if (!D) return false;
		const q = solver(av, { ...D, plainKnees: 1, belly: 0, clear: 0 }).at(0);
		const l = q.X.L_LowerLeg;
		const r = q.X.R_LowerLeg;
		const K = kneesOf(av);
		const A = av.J[H('L_UpperLeg')];
		const B = av.J[H('L_LowerLeg')];
		const jd = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
		av.kneelInfo = [
			Math.max(l.y, r.y) - K.front,
			Math.min(l.y, r.y) - K.front,
			Math.hypot(l.x - r.x, l.z - r.z) / 2 - K.free,
			K.free,
			K.front,
		];
		av.kneelFails =
			Math.abs(A[0]) > 0.55 * jd ||
			av.kneelInfo[0] > (build(av).petit ? 0.45 : 0.62) * jd ||
			av.kneelInfo[1] < -0.03 ||
			av.kneelInfo[2] > 0.03;
	}
	return av.kneelFails;
};
export function solver(av, D) {
	if (D.stand || D.push || D.borrow) D = { ...D, ch: { ...D.ch } };
	const { len, loop } = D;
	const J = av.J;
	const jv = n => new V(...(J[H(n)] || [0, 0, 0]));
	const A = jv('L_Foot');
	const TB = jv('L_ToeBase');
	const HJ = jv('L_UpperLeg');
	const KN = jv('L_LowerLeg');
	const HR = jv('C_Hips');
	const l1 = HJ.distanceTo(KN);
	const l2 = KN.distanceTo(A);
	const uneven = Math.abs(jv('R_Foot').y - A.y) > 0.002; /* two different shoes */
	const leg = {
		L: [l1, l2],
		R: uneven
			? [jv('R_UpperLeg').distanceTo(jv('R_LowerLeg')), jv('R_LowerLeg').distanceTo(jv('R_Foot'))]
			: [l1, l2],
	};
	const high = { L: [A.y, TB.y], R: uneven ? [jv('R_Foot').y, jv('R_ToeBase').y] : [A.y, TB.y] };
	const L = l1 + l2;
	const k = L / 0.787;
	const kx = Math.abs(HJ.x) / 0.077;
	const cm = k / 100;
	const kt = jv('C_Neck').sub(HR).length() / 0.405;
	const a1 = jv('L_UpperArm').distanceTo(jv('L_LowerArm'));
	const a2 = jv('L_LowerArm').distanceTo(jv('L_Hand'));
	const kh = av.E?.world ? clamp((av.E.world[1] - J[H('C_Head')][1]) / 0.057, 0.7, 3.2) : 1;
	const chan = {};
	const get = n => {
		if (chan[n]) return chan[n];
		const base = n.replace(/[LR](?=\.|$)/, '');
		const K = D.ch[n];
		return (chan[n] = K
			? soften(curve(K, len, loop), /^(foot|root)/.test(n) ? 0 : (D.soften ?? 0.7))
			: () => REST[base] ?? 0);
	};
	const lagOf = (p, s) => D.lag?.[p + s] ?? D.lag?.[p] ?? 0;
	const rounds = D.cycles || 1;
	const slow = {};
	const val = (p, s, t) => {
		const u = t - lagOf(p, s || '');
		return (MID[p] || SIDE[p]).map(c => {
			const n = p + (s || '') + '.' + c;
			const v = get(n)(u);
			if (!D.slow) return v;
			const f = (slow[n] ??=
				D.slow[n] || D.slow[p + '.' + c]
					? soften(curve(D.slow[n] || D.slow[p + '.' + c], len * rounds, 1), 1)
					: 0);
			return f ? v + f(u) : v;
		});
	};
	const swap = {};
	const pick = (p, s, t) => {
		const n = p + s;
		const K = D.ch[n] || [[0, REST[p]]];
		return (swap[n] ||= between(K, len, loop))(t - lagOf(p, s));
	};
	// where the character is
	const S = (D.stride || 0) * cm;
	const arc = (D.arc || 0) * DEG;
	const root = t => {
		if (loop) {
			const u = t / len;
			const a = arc * u;
			return Math.abs(arc) < 1e-6
				? [0, S * u, 0]
				: [(S / arc) * (1 - Math.cos(a)), (S / arc) * Math.sin(a), a];
		}
		return [get('root.side')(t) * cm, get('root.fwd')(t) * cm, get('root.turn')(t) * DEG];
	};
	const toWorld = (p, t) => {
		const r = root(t);
		const c = Math.cos(r[2]);
		const s = Math.sin(r[2]);
		return [r[0] + p[0] * c + p[1] * s, r[1] - p[0] * s + p[1] * c, p[2] + r[2]];
	};
	const toRoot = (w, t) => {
		const r = root(t);
		const c = Math.cos(r[2]);
		const s = Math.sin(r[2]);
		const x = w[0] - r[0];
		const z = w[1] - r[1];
		return [x * c - z * s, x * s + z * c, w[2] - r[2]];
	};
	// feet: glued spans and the swings between them
	const foot = {};
	for (const s of ['L', 'R']) {
		const sg = s === 'L' ? 1 : -1;
		const raw = t => [
			(sg * get(`foot${s}.out`)(t) * kx) / 100,
			get(`foot${s}.fwd`)(t) * cm,
			sg * get(`roll${s}.yaw`)(t) * DEG,
		];
		const P = (D.plant?.[s] || []).slice().sort((a, b) => a[0] - b[0]);
		const pin = P.map(([a, b]) => ({ a, b, w: toWorld(raw(a), a) }));
		const on = (p, t) => toRoot(p.w, t);
		const swings = [];
		if (P.length)
			pin.forEach((p, i) => {
				const last = i === pin.length - 1;
				if (last && !loop) {
					if (len - p.b < 0.6) return;
					const a = p.b;
					const from = on(p, a);
					const v0 = on(p, a).map((v, c) => (v - on(p, a - 0.02)[c]) / 0.02);
					const mk = (id, m, f0, s0) => {
						const K = (D.ch[id] || []).filter(k => k[0] > a + 0.01).map(([f, v]) => [f, v * m]);
						if (!K.length) K.push([len, f0]);
						const z = K.length;
						const s1 = z > 1 ? (K[z - 1][1] - K[z - 2][1]) / (K[z - 1][0] - K[z - 2][0]) : 0;
						return flow([[a, f0], ...K], s0, s1);
					};
					swings.push({
						a,
						b: a + Math.max(len + 1 - a, 11),
						fn: [
							mk(`foot${s}.out`, (sg * kx) / 100, from[0], v0[0]),
							mk(`foot${s}.fwd`, cm, from[1], v0[1]),
							mk(`roll${s}.yaw`, sg * DEG, from[2], v0[2]),
							mk(`foot${s}.lift`, 1, 0, 0),
						],
					});
					return;
				}
				const nx = pin[(i + 1) % pin.length];
				const a = p.b;
				const b = nx.a + (last ? len : 0);
				if (b - a < 1e-6) return;
				const from = on(p, a);
				const to = last ? raw(nx.a) : raw(nx.a);
				const e = 0.02;
				const v0 = on(p, a).map((v, c) => (v - on(p, a - e)[c]) / e);
				const v1 = on(nx, nx.a + e).map((v, c) => ((v - on(nx, nx.a)[c]) / e) * (D.catch ?? 0.35));
				const fn = ['out', 'fwd', 'yaw'].map((c, ci) => {
					const id = ci === 2 ? `roll${s}.yaw` : `foot${s}.${c}`;
					const mulr = ci === 0 ? (sg * kx) / 100 : ci === 1 ? cm : sg * DEG;
					const mid = (D.ch[id] || []).flatMap(([f, v, ...z]) =>
						[f, f + len, f - len]
							.filter(g => (loop || g === f) && g > a + 0.01 && g < b - 0.01)
							.map(g => [g, v * mulr, ...z]),
					);
					return flow([[a, from[ci]], ...mid, [b, to[ci]]], v0[ci], v1[ci]);
				});
				const hi = (D.ch[`foot${s}.lift`] || []).flatMap(([f, v]) =>
					[f, f + len, f - len]
						.filter(g => (loop || g === f) && g > a + 0.01 && g < b - 0.01)
						.map(g => [g, v]),
				);
				fn.push(hi.length ? flow([[a, 0], ...hi, [b, 0]]) : () => 0);
				swings.push({ a, b, fn });
			});
		let lead = null;
		if (!loop && P.length && pin[0].a > 0.6) {
			const p = pin[0];
			const e = 0.02;
			const end = raw(p.a);
			const v1 = on(p, p.a + e).map((v, c) => ((v - on(p, p.a)[c]) / e) * (D.catch ?? 0.35));
			const mk = (id, m, z1, s1) => {
				const K = [...(D.ch[id] || []).filter(k => k[0] < p.a - 0.01).map(([f, v]) => [f, v * m]), [p.a, z1]];
				if (K.length < 2) return () => z1;
				return flow(
					K,
					K[0][0] === 0 && K.length > 2 && K[1][0] < 1 ? (K[1][1] - K[0][1]) / (K[1][0] - K[0][0]) : 0,
					s1,
				);
			};
			const F = [
				mk(`foot${s}.out`, (sg * kx) / 100, end[0], v1[0]),
				mk(`foot${s}.fwd`, cm, end[1], v1[1]),
				mk(`roll${s}.yaw`, sg * DEG, end[2], v1[2]),
				mk(`foot${s}.lift`, 1, 0, 0),
			];
			lead = t => F.map(f => f(t));
		} // already in the air when the move begins
		const up = get(`foot${s}.lift`);
		foot[s] = t => {
			if (loop && rounds > 1) t -= Math.floor(t / len) * len;
			let r = null;
			let down = 0;
			let sw = -1;
			if (P.length) {
				const T = loop ? [t, t + len, t - len] : [t];
				for (const u of T) {
					const i = pin.findIndex(p => u >= p.a - 1e-6 && u <= p.b + 1e-6);
					if (i >= 0) {
						r = on(pin[i], u);
						down = 1;
						break;
					}
				}
				if (!r)
					for (const u of T) {
						const w = swings.find(z => u > z.a && u < z.b);
						if (w) {
							r = w.fn.map(f => f(u));
							sw = (u - w.a) / (w.b - w.a);
							break;
						}
					}
			}
			if (!r) {
				r = lead && t < pin[0].a ? lead(t) : raw(t);
				if (!P.length) down = up(t) < 0.05 ? 1 : 0;
				else if (!loop && t < pin[0].a) sw = Math.max(0.45, 1 - (pin[0].a - t) / 11);
			}
			return {
				x: r[0],
				z: r[1],
				yaw: r[2],
				lift: Math.max(0, down && P.length ? 0 : r.length > 3 ? r[3] : up(t)) * cm,
				down,
				sw,
			};
		};
	}
	const zh = -0.038 * clamp((TB.z - A.z) / 0.11, 0.8, 1.5);
	const tip = 0.055 * clamp((TB.z - A.z) / 0.11, 0.8, 1.5);
	const knuckle = new V(0, TB.y - A.y, TB.z - A.z);
	const heel = new V(0, -A.y, zh);
	const tipv = new V(0, -A.y, TB.z - A.z + tip);
	const ankle = (s, t) => {
		const F = foot[s](t);
		const pt = get(`roll${s}.pitch`)(t);
		const bank = get(`roll${s}.bank`)(t);
		const sg = s === 'L' ? 1 : -1;
		const over = pt > 0 ? 7 * Math.log(1 + Math.exp((pt - 54) / 7)) : 0;
		const ball = pt > 0 ? pt - over : 0;
		let p = new V(0, high[s][0], 0);
		if (pt < 0) {
			const c = new V(0, 0, zh);
			p = c.clone().add(p.sub(c).applyQuaternion(rx(pt)));
		} else if (pt > 0) {
			const c = new V(0, high[s][1], knuckle.z);
			const e = new V(0, 0, knuckle.z + tip);
			p = c.clone().add(p.sub(c).applyQuaternion(rx(ball)));
			p = e.clone().add(p.sub(e).applyQuaternion(rx(over)));
		}
		const yq = new Q().setFromAxisAngle(new V(0, 1, 0), F.yaw);
		if (bank) {
			const c = new V(sg * bank > 0 ? -0.03 : 0.03, 0, 0);
			p = c.clone().add(p.sub(c).applyQuaternion(rz(sg * bank)));
		}
		p.applyQuaternion(yq);
		const q = mul(yq, rz(sg * bank), rx(pt));
		const fade =
			F.down || F.sw < 0
				? 1
				: Math.max(
						(z => z * z * (3 - 2 * z))(clamp(1 - F.sw / 0.42)),
						pt > 0 ? (z => z * z * (3 - 2 * z))(clamp((F.sw - 0.72) / 0.24)) : 0,
					);
		return {
			at: new V(F.x + p.x, F.lift + p.y, F.z + p.z),
			q,
			toe: -ball * fade + (pt < 0 ? pt * 0.3 : 0) + get(`toe${s}.bend`)(t),
			yaw: F.yaw,
			down: F.down,
			pitch: pt,
		};
	};

	const turn = {};
	const M = { open: 0 };
	const hipRel0 = { L: jv('L_UpperLeg').sub(HR), R: jv('R_UpperLeg').sub(HR) };
	const who = build(av);
	const amount = ((D.give ?? 1) * (who.petit ? 1.5 : who.heavy ? 0.6 : 1)) / 100;
	const axes = axesOf(J);
	const grow = (v, id, G) => {
		const p = PART[id];
		return p === undefined || !G[p] ? v : squash(v, axes[id], G[p]);
	};
	const give = t =>
		[
			...val('stretch', '', t),
			...val('armlen', 'L', t),
			...val('armlen', 'R', t),
			...val('leglen', 'L', t),
			...val('leglen', 'R', t),
		].map(v => v * amount);

	if (D.stand || D.push) {
		const sides = D.mirror
			? [
					['L', 0],
					['R', len / 2],
				]
			: [['L', 0]];
		const reach = (s, G, deg) => {
			const i = s === 'L' ? 7 : 9;
			const p = leg[s][0] * (1 + G[i]);
			const q = leg[s][1] * (1 + G[i + 1]);
			return Math.sqrt(p * p + q * q + 2 * p * q * Math.cos(deg * DEG));
		};
		const joint = (s, t) => {
			const G = give(t);
			return {
				G,
				h: val('hips', '', t),
				j: grow(hipRel0[s].clone(), 'C_Hips', G).applyQuaternion(eu(...val('pelvis', '', t))),
			};
		};
		const height = (s, t, deg) => {
			const { G, h, j } = joint(s, t);
			const g = ankle(s, t).at;
			const d = reach(s, G, deg);
			const dx = g.x - HR.x - h[0] * cm - j.x;
			const dz = g.z - HR.z - h[2] * cm - j.z;
			return (g.y + Math.sqrt(Math.max(0.02 * L * L, d * d - dx * dx - dz * dz)) - j.y - HR.y) / cm;
		};
		const heel = (s, t, deg) => {
			const { G, h, j } = joint(s, t);
			const d = reach(s, G, deg);
			const hp = HR.clone()
				.add(new V(...h).multiplyScalar(cm))
				.add(j);
			const n = `roll${s}.pitch`;
			let a = 0;
			let b = 60;
			for (let i = 0; i < 14; i++) {
				const m = (a + b) / 2;
				chan[n] = () => m;
				if (ankle(s, t).at.distanceTo(hp) > d) a = m;
				else b = m;
			}
			delete chan[n];
			return (a + b) / 2;
		};
		const was = { L: D.ch['rollL.pitch'], R: D.ch['rollR.pitch'] };
		const wrap = f => (loop ? ((f % len) + len) % len : f);
		const order = K => K.sort((a, b) => a[0] - b[0]);
		for (let n = 0; n < 3; n++) {
			if (D.stand) {
				D.ch['hips.up'] = order(
					sides.flatMap(([s, o]) =>
						D.stand.map(([f, deg, ...z]) => [wrap(f + o), height(s, wrap(f + o), deg), ...z]),
					),
				);
				if (D.rise) {
					const line = curve(
						D.ch['hips.up'].map(z => [z[0], z[1], 'lin']),
						len,
						loop,
					);
					D.ch['hips.up'] = order([
						...D.ch['hips.up'],
						...sides.flatMap(([, o]) => D.rise.map(([f, v]) => [wrap(f + o), line(wrap(f + o)) + v])),
					]);
				}
				delete chan['hips.up'];
			}
			if (D.push)
				for (const [s, o] of sides) {
					const P = D.push.map(([f, deg]) => [wrap(f + o), heel(s, wrap(f + o), deg)]);
					const lo = D.push[0][0] - 0.4;
					const hi = D.push[D.push.length - 1][0] + 0.4;
					D.ch[`roll${s}.pitch`] = order([
						...was[s].filter(k => {
							const f = wrap(k[0] - o);
							return f < lo || f > hi;
						}),
						...P,
					]);
					delete chan[`roll${s}.pitch`];
				}
		}
	}
	if (D.borrow) {
		const { loop: from, off, show } = D.borrow;
		const B = defFor(from, av);
		if (B.stand) {
			const Z = solver(av, { ...B, clear: 0, belly: 0 });
			const a = curve(Z.ch['hips.up'], B.len, 1);
			const b = curve(B.ch['hips.up'], B.len, 1);
			const w = curve(show, len);
			const own = curve(D.ch['hips.up'] || [[0, 0]], len, 0);
			D.ch['hips.up'] = Array.from({ length: Math.floor(len) + 1 }, (_, t) => [
				t,
				own(t) + (a(t + off) - b(t + off)) * w(t),
			]);
			delete chan['hips.up'];
		}
	} // starts and stops follow the loop they join, on every body
	const knees = D.kneel && !D.plainKnees;
	const short = knees && kneelFails(av);
	const much = knees && !short ? kneesDown(av, D.near) : 0;
	const share = K => {
		const c = curve(K, len, loop);
		return short ? c : t => clamp(c(t)) * much;
	};
	const onFloor = short || much ? share(short ? D.kneel : D.settle || D.kneel) : null;
	const over = much ? share(D.over || D.settle || D.kneel) : null;
	function at(t) {
		const loc = {};
		const W = {};
		const X = {};
		const pv = val('pelvis', '', t);
		const ch = val('chest', '', t);
		const hd = val('head', '', t);
		const hi = val('hips', '', t);
		const sp = val('spine', '', t);
		const tip = much ? onFloor(t) * 13 : 0;
		const PQ = eu(pv[0] + tip, pv[1], pv[2]);
		const CQ = eu(...ch);
		const HQ = eu(...hd);
		const G = give(t);
		const out = { loc, W, X, G, down: {}, ank: {}, rot: {} };
		const hipRel = { L: grow(hipRel0.L.clone(), 'C_Hips', G), R: grow(hipRel0.R.clone(), 'C_Hips', G) };
		const legOf = s => {
			const i = s === 'L' ? 7 : 9;
			return [leg[s][0] * (1 + G[i]), leg[s][1] * (1 + G[i + 1])];
		};
		const armOf = s => {
			const i = s === 'L' ? 3 : 5;
			return [a1 * (1 + G[i]), a2 * (1 + G[i + 1])];
		};

		let drift = null;
		const sitOn = (s, hj, hp, T) => {
			const [l1, l2] = legOf(s);
			const sg = s === 'L' ? 1 : -1;
			const K = kneesOf(av);
			const fx = Math.sin(T.yaw);
			const fz = Math.cos(T.yaw);
			const ox = hj.x - hp.x;
			const oz = hj.z - hp.z;
			const lat = ox * fz - oz * fx;
			const dx = sg * Math.max(K.gap, sg * lat - l1 * 0.55) - lat;
			const kr = hj.y - Math.sqrt(Math.max(0.01, l1 * l1 * 0.93 - dx * dx));
			const ky = K.front + 0.02 * Math.log(1 + Math.exp(clamp((kr - K.front) / 0.02, -40, 40)));
			const dy = hj.y - ky;
			const a = Math.sqrt(Math.max(0.0004, l1 * l1 - dy * dy - dx * dx));
			const ey = ky - T.at.y;
			const wd = short ? 0 : Math.abs(HJ.x) * 0.2;
			const b = Math.sqrt(Math.max(0.0004, l2 * l2 - ey * ey - wd * wd));
			const knee = new V(hj.x + fx * a + fz * dx, ky, hj.z + fz * a - fx * dx);
			return { knee, foot: new V(knee.x - fx * b + fz * sg * wd, T.at.y, knee.z - fz * b - fx * sg * wd) };
		};
		// hips, held down to what the planted legs can reach
		const hp = HR.clone().add(new V(hi[0], hi[1], hi[2]).multiplyScalar(cm));
		const F = { L: ankle('L', t), R: ankle('R', t) };
		const r0 = ((D.soft ?? 0.25) / 100) * k;
		{
			let sum = Math.exp(0);
			const y0 = hp.y;
			for (const s of ['L', 'R']) {
				const j = hipRel[s].clone().applyQuaternion(PQ);
				const g = F[s].at;
				const l3 = legOf(s);
				const reach = (l3[0] + l3[1]) * (D.lock || 0.9975);
				const dx = g.x - hp.x - j.x;
				const dz = g.z - hp.z - j.z;
				const lim = g.y + Math.sqrt(Math.max(0.02 * L * L, reach * reach - dx * dx - dz * dz)) - j.y;
				sum += Math.exp(clamp((y0 - lim) / r0, -60, 60));
			}
			const cut = r0 * Math.log(sum);
			hp.y -= cut;
			out.cut = cut / cm;
		}
		if (onFloor) {
			const w = clamp(onFloor(t));
			const y =
				hp.y +
				hipRel.L.clone().applyQuaternion(PQ).add(hipRel.R.clone().applyQuaternion(PQ)).y / 2 -
				kneesOf(av).front;
			const top = l1 * 0.8;
			if (!short) {
				hp.y -= w * Math.max(0, y + kneesOf(av).front - (F.L.at.y + F.R.at.y) / 2 - seatOf(av) - 0.04);
				/* down until the seat rests on the heels */ const go = over(t);
				if (w || go) {
					const e = new V();
					for (const s of ['L', 'R'])
						e.add(sitOn(s, hipRel[s].clone().applyQuaternion(PQ).add(hp), hp, F[s]).foot).sub(F[s].at);
					hp.x -= (e.x / 2) * go;
					hp.z -= (e.z / 2) * go;
					drift = e.multiplyScalar((1 - go) / 2);
				}
			} else if (w && y < top)
				hp.y -=
					w *
					Math.min(
						(top - y) * SINK,
						Math.max(
							0,
							y - l1 * (who.petit ? DEEP : lerp(DEEP, 0.25, clamp((Math.abs(HJ.x) / l1 - 0.38) / 0.08))),
						),
					);
		}
		out.hips = hp;
		loc.C_Hips = PQ;
		W.C_Hips = PQ.clone();
		X.C_Hips = hp;
		const go = (id, p, q) => {
			X[id] = grow(jv(id).sub(jv(p)), p, G)
				.applyQuaternion(W[p])
				.add(X[p]);
			loc[id] = q;
			W[id] = W[p].clone().multiply(q);
		};
		const third = part(mul(inv(PQ), CQ), 1 / 3);
		const toH = mul(inv(CQ), HQ);
		const nk = part(toH, 0.45);
		go('C_Spine', 'C_Hips', mul(third, rx(-sp[0])));
		go('C_Chest', 'C_Spine', mul(rx(sp[0]), third));
		go('C_UpperChest', 'C_Chest', third.clone());
		go('C_Neck', 'C_UpperChest', mul(nk, rx(sp[1])));
		go('C_Head', 'C_Neck', mul(rx(-sp[1]), inv(nk), toH));
		for (const s of ['L', 'R']) {
			const [l1, l2] = legOf(s);
			const [a1, a2] = armOf(s);
			const L = l1 + l2;
			const sg = s === 'L' ? 1 : -1;
			const m = sg > 0 ? q => q : mir;
			const mv = sg > 0 ? v => v : v => new V(-v.x, v.y, v.z);
			// arm, worked out as a left one and mirrored back
			const sh = val('sh', s, t);
			const ar = val('arm', s, t);
			const el = val('elb', s, t);
			const ha = val('hand', s, t);
			const gr = val('grip', s, t)[0];
			const C = m(CQ);
			const base = part(mul(inv(C), ry(sg * ch[1])), D.hang ?? 0.7);
			const clav = mul(ry(-sh[1]), rz(sh[0]));
			go(s + '_Shoulder', 'C_UpperChest', m(clav));
			const cw = mul(C, clav);
			let UA = mul(inv(cw), C, base, rx(-ar[0]), rz(-(90 - ar[1] - M.open)), rx(ar[2]));
			let LA = mul(ry(-Math.max(0, el[0])), rx(el[1] * 0.5));
			let HA = mul(rx(el[1] * 0.5 + ha[2]), rz(-ha[0]), ry(-ha[1]));
			const rc = D.ch['reach' + s];
			if (rc) {
				const [a, b, u] = pick('reach', s, t);
				const A0 = mv(
					jv(s + '_UpperArm')
						.sub(jv(s + '_Shoulder'))
						.applyQuaternion(W[s + '_Shoulder'])
						.add(X[s + '_Shoulder']),
				);
				const one = z => {
					if (typeof z === 'string') z = REACH[z];
					if (!z || z.w === 0) return null;
					for (const b of ['masc', 'heavy', 'petit']) if (who[b] && z[b]) z = { ...z, ...z[b] };
					if (z.floor && D.kneel && !D.plainKnees && !D.askLeft && kneelFails(av))
						z = { ...z, ...z.floor, petit: 0, p: (who.petit && z.floor.petit) || z.floor.p };
					if (z.down && much && who.masc) z = { ...z, p: z.p.map((v, i) => lerp(v, z.down[i], much)) };
					if (z.big && !D.askLeft && letGo(av)) z = { ...z, ...z.big };
					if (z.wide) {
						const g = clamp((headWide(av) - 0.24) / 0.1, 0, 1);
						const mix = k => z[k].map((v, i) => lerp(v, z.wide[k][i], g));
						if (g) z = { ...z, p: mix('p'), fingers: mix('fingers') };
					}
					const id = { hips: 'C_Hips', spine: 'C_Spine', chest: 'C_UpperChest', head: 'C_Head' }[
						z.at || 'chest'
					];
					const sq = id ? m(W[id]) : new Q();
					const so = id ? mv(X[id].clone()) : new V();
					const kk =
						z.at === 'head'
							? [kh, kh, kh]
							: z.at === 'root'
								? [k, k, k]
								: z.at === 'hips' || z.at === 'spine'
									? [kx, kt, Math.max(1, kx) * k]
									: [kt, kt, kt];
					const dir = v => v && new V(...v).normalize().applyQuaternion(sq);
					const J0 = z.front && id && J[H(id)];
					const x0 = z.p[0] * kt;
					const y0 = z.p[1] * kt;
					const far = J0 ? before(av, J0[1] + y0 / 100, x0 / 100) : null;
					if (far !== null)
						return {
							p: new V(x0, y0, z.p[2] + (far - J0[2]) * 100 - z.front)
								.multiplyScalar(0.01)
								.applyQuaternion(sq)
								.add(so),
							f: dir(z.fingers),
							n: dir(z.palm),
							e: dir(z.elbow) || new V(0.7, -0.5, -0.5),
							w: z.w ?? 1,
							h: z.at === 'head',
						};
					return {
						p: new V(z.p[0] * kk[0], z.p[1] * kk[1], z.p[2] * kk[2])
							.multiplyScalar(0.01)
							.applyQuaternion(sq)
							.add(so),
						f: dir(z.fingers),
						n: dir(z.palm),
						e: dir(z.elbow) || new V(0.7, -0.5, -0.5),
						w: z.w ?? 1,
						h: z.at === 'head',
					};
				};
				const za = one(a);
				const zb = one(b);
				if (za || zb) {
					const x = za || zb;
					const y = zb || za;
					const w = lerp(za ? za.w : 0, zb ? zb.w : 0, u);
					const tw = ((out.tw ||= {})[s] = w && w + ((u > 0.5 ? zb || za : za || zb).h ? 2 : 0));
					const mixv = (p, q) => (p && q ? p.clone().lerp(q, u) : p || q);
					const g = mixv(x.p, y.p);
					const pole = mixv(x.e, y.e);
					const d = g.sub(A0);
					const dl = clamp(d.length(), Math.abs(a1 - a2) + 0.01, (a1 + a2) * 0.998);
					d.normalize();
					pole.addScaledVector(d, -pole.dot(d)).normalize();
					const ca = clamp((a1 * a1 + dl * dl - a2 * a2) / (2 * a1 * dl), -1, 1);
					const ud = d
						.clone()
						.multiplyScalar(ca)
						.addScaledVector(pole, Math.sqrt(1 - ca * ca))
						.normalize();
					const fd = d.clone().multiplyScalar(dl).addScaledVector(ud, -a1).normalize();
					const N = new V().crossVectors(d, pole).normalize();
					const bas = (X0, Y0) => {
						const Y = Y0.clone().addScaledVector(X0, -Y0.dot(X0)).normalize();
						return new Q().setFromRotationMatrix(
							new THREE.Matrix4().makeBasis(X0, Y, new V().crossVectors(X0, Y)),
						);
					};
					const uw = bas(ud, N);
					let fw = bas(fd, N);
					let hq = null;
					const f = mixv(x.f, y.f);
					const nn = mixv(x.n, y.n);
					if (f && nn) {
						f.normalize();
						hq = bas(f, nn.clone().negate());
						const r = mul(inv(fw), hq);
						let tw = 2 * Math.atan2(r.x, r.w);
						tw = Math.atan2(Math.sin(tw), Math.cos(tw));
						fw = mul(fw, rx((tw / DEG) * 0.5));
					}
					const ua = mul(inv(cw), uw);
					const la = mul(inv(uw), fw);
					const hh = hq ? mul(inv(fw), hq) : HA;
					UA = UA.slerp(ua, w);
					LA = LA.slerp(la, w);
					HA = HA.slerp(hh, w);
				}
			}
			go(s + '_UpperArm', s + '_Shoulder', m(UA));
			go(s + '_LowerArm', s + '_UpperArm', m(LA));
			go(s + '_Hand', s + '_LowerArm', m(HA));
			const T0 = turn[s]?.(t);
			if (T0 && (Math.abs(T0[0]) > 0.002 || T0[1] || T0[2] || T0[3])) {
				const E = swivel(X, W, s, T0[0], new V(T0[1], T0[2], T0[3]).applyQuaternion(W.C_UpperChest));
				const ua = s + '_UpperArm';
				const la = s + '_LowerArm';
				const hn = s + '_Hand';
				if (E) {
					const near = a => Math.atan2(Math.sin(a), Math.cos(a));
					const roll = (a, b) => {
						const r = mul(inv(a), b);
						return near(2 * Math.atan2(r.x, r.w));
					};
					const w0 = roll(W[la], W[hn]);
					const U1 = mul(E.up, W[ua]);
					let L1 = mul(E.fore, W[la]);
					L1 = mul(L1, rx((near(roll(L1, W[hn]) - w0) / DEG) * 0.5));
					loc[ua] = mul(inv(W[s + '_Shoulder']), U1);
					loc[la] = mul(inv(U1), L1);
					loc[hn] = mul(inv(L1), W[hn]);
					W[ua] = U1;
					W[la] = L1;
					X[la] = E.p;
					X[hn] = E.h;
				}
			}
			['Index', 'Middle', 'Ring', 'Little'].forEach((n, i) => {
				const [a, b, u] = pick('fin', s, t - i * 0.35);
				const fa = fingers(a);
				const fb = fingers(b);
				const g = j => lerp(fa[j], fb[j], u);
				for (let j = 0; j < 3; j++)
					loc[`${s}_${n}${j + 1}`] = m(
						mul(
							j ? new Q() : ry(-(i - 1.4) * g(12)),
							rz(-(g(i * 3 + j) + gr * [0.5, 1, 0.7][j] * (0.8 + i * 0.12))),
						),
					);
			});
			{
				const [a, b, u] = pick('fin', s, t);
				const fa = fingers(a);
				const fb = fingers(b);
				const g = j => lerp(fa[j], fb[j], u);
				loc[s + '_Thumb1'] = m(eu(g(13), g(14), g(15)));
				loc[s + '_Thumb2'] = m(ry(g(16)));
				loc[s + '_Thumb3'] = m(ry(g(17)));
			}
			// leg
			const T = F[s];
			const th = s + '_UpperLeg';
			const sn = s + '_LowerLeg';
			const ft = s + '_Foot';
			const hj = hipRel[s].clone().applyQuaternion(PQ).add(hp);
			const kw = onFloor ? clamp(onFloor(t)) : 0;
			let kneeAt = null;
			if (kw > 0) {
				const q = sitOn(s, hj, hp, T);
				kneeAt = q.knee;
				T.at = T.at.clone().lerp(drift ? q.foot.sub(drift) : q.foot, kw);
			}
			const d = T.at.clone().sub(hj);
			const full = d.length();
			const dl = clamp(full, Math.abs(l1 - l2) + 0.01, L * 0.9992);
			out.over = Math.max(out.over || 0, full - L * 0.9992);
			const dir = d.normalize();
			const yaw = T.yaw * 0.75 + pv[1] * DEG * 0.25 + sg * get(`knee${s}.out`)(t) * DEG;
			const ku = get(`knee${s}.up`)(t) * DEG;
			const pole = new V(Math.sin(yaw) * Math.cos(ku), Math.sin(ku), Math.cos(yaw) * Math.cos(ku));
			if (kneeAt) pole.lerp(kneeAt.clone().sub(hj).normalize(), kw);
			pole.addScaledVector(dir, -pole.dot(dir));
			if (pole.lengthSq() < 1e-6) pole.set(0, 1, 0).addScaledVector(dir, -dir.y);
			pole.normalize();
			if (D.apart) {
				const c0 = clamp((l1 * l1 + dl * dl - l2 * l2) / (2 * l1 * dl), -1, 1);
				const r0 = l1 * Math.sqrt(1 - c0 * c0);
				const sd = new V().crossVectors(dir, pole);
				const base = hj.x + dir.x * l1 * c0;
				const want = hp.x + (sg * D.apart) / 200;
				const m = Math.hypot(pole.x, sd.x) * r0;
				if (m > 1e-4) {
					const t0 = Math.atan2(sd.x, pole.x);
					const e = Math.acos(clamp((want - base) / m, -1, 1));
					const a = [t0 + e, t0 - e]
						.map(q => Math.atan2(Math.sin(q), Math.cos(q)))
						.sort((p, q) => Math.abs(p) - Math.abs(q))[0];
					pole.multiplyScalar(Math.cos(a)).addScaledVector(sd, Math.sin(a)).normalize();
				}
			}
			const ca = clamp((l1 * l1 + dl * dl - l2 * l2) / (2 * l1 * dl), -1, 1);
			const u1 = dir
				.clone()
				.multiplyScalar(ca)
				.addScaledVector(pole, Math.sqrt(1 - ca * ca))
				.normalize();
			const kn = hj.clone().addScaledVector(u1, l1);
			const u2 = hj.clone().addScaledVector(dir, dl).sub(kn).normalize();
			const side = new V().crossVectors(pole, dir).normalize();
			if (side.x * Math.cos(yaw) - side.z * Math.sin(yaw) < 0) side.negate();
			const bas = (y, x) => {
				const X0 = x.clone().addScaledVector(y, -x.dot(y)).normalize();
				return new Q().setFromRotationMatrix(
					new THREE.Matrix4().makeBasis(X0, y, new V().crossVectors(X0, y)),
				);
			};
			const aim = (a, b, to) => mul(bas(to, side), inv(bas(jv(b).sub(jv(a)).normalize(), new V(1, 0, 0))));
			const TQ = aim(th, sn, u1);
			const SQ = aim(sn, ft, u2);
			X[th] = hj;
			X[sn] = kn;
			X[ft] = hj.clone().addScaledVector(dir, dl);
			W[th] = TQ;
			W[sn] = SQ;
			W[ft] = T.q;
			loc[th] = mul(inv(PQ), TQ);
			loc[sn] = mul(inv(TQ), SQ);
			loc[ft] = mul(inv(SQ), T.q);
			loc[s + '_ToeBase'] = rx(T.toe);
			out.down[s] = T.down;
			out.ank[s] = X[ft];
			out.rot[s] = T.q;
		}
		return out;
	}
	if (D.clear !== 0) {
		const far = (c, a, b, r) => {
			const ab = b.clone().sub(a);
			const t = clamp(c.clone().sub(a).dot(ab) / ab.lengthSq());
			return c.distanceTo(a.clone().addScaledVector(ab, t)) - r;
		};
		const hl = jv('L_Hand').distanceTo(jv('L_Middle1')) * 0.8;
		const N = 24;
		for (; M.open < 24; M.open += 1.5) {
			let m = 9;
			for (let i = 0; i < N; i++) {
				const P = at((i / N) * len);
				for (const s of ['L', 'R']) {
					if (D.ch['reach' + s]) continue;
					const c = new V(s === 'L' ? hl : -hl, 0, 0).applyQuaternion(P.W[s + '_Hand']).add(P.X[s + '_Hand']);
					m = Math.min(
						m,
						far(c, P.X.C_Hips, P.X.C_UpperChest, Math.max(0.094, Math.abs(HJ.x) * 1.24)),
						far(
							c,
							P.X[s + '_UpperLeg'],
							P.X[s + '_UpperLeg'].clone().lerp(P.X[s + '_LowerLeg'], 0.8),
							0.09 * Math.max(1, kx),
						),
					);
				}
			}
			if (m > 0) break;
		}
	}
	if (D.belly !== 0 && who.heavy && av.list?.length) {
		const stay = D.belly === 'turn';
		const left = roundTheBelly(av, at, turn, len * rounds, D.fps, loop, stay);
		if (D.askLeft) return { left };
		if (stay && !D.thighs && letGo(av)) {
			delete turn.L;
			delete turn.R;
			roundTheBelly(av, at, turn, len * rounds, D.fps, loop, false);
		}
	}
	return { at, root, M, k, L, ch: D.ch, speed: loop && S ? S / (len / D.fps) : 0 };
}

const PART = {
	C_Hips: 0,
	C_Spine: 1,
	C_Chest: 1,
	C_UpperChest: 1,
	C_Head: 2,
	L_UpperArm: 3,
	L_LowerArm: 4,
	R_UpperArm: 5,
	R_LowerArm: 6,
	L_UpperLeg: 7,
	L_LowerLeg: 8,
	R_UpperLeg: 9,
	R_LowerLeg: 10,
};
const NEXT = { UpperArm: 'LowerArm', LowerArm: 'Hand', UpperLeg: 'LowerLeg', LowerLeg: 'Foot' };
const axesOf = J =>
	Object.fromEntries(
		Object.keys(PART).map(id => {
			const [s, n] = id.split('_');
			return [
				id,
				s === 'C' ? new V(0, 1, 0) : new V(...J[H(s + '_' + NEXT[n])]).sub(new V(...J[H(id)])).normalize(),
			];
		}),
	);
const squash = (v, a, g) => {
	const w = 1 / Math.sqrt(1 + g);
	const d = v.dot(a);
	return v.multiplyScalar(w).addScaledVector(a, (1 + g - w) * d);
};
export class Stretch {
	constructor(av) {
		this.av = av;
		this.g = new Float32Array(11);
		this.off = new Float32Array(11);
		this.goal = new Float32Array(11);
		this.on = false;
		const J = av.J;
		const ax = axesOf(J);
		this.at = Object.keys(PART)
			.filter(id => av.bones[H(id)])
			.map(id => ({
				id,
				b: av.bones[H(id)],
				p: PART[id],
				a: ax[id],
				M: new THREE.Matrix4(),
				I: new THREE.Matrix4(),
			}));
		this.kids = [];
		for (const q of this.at)
			for (const k of q.b.children)
				if (/^J_Bip_/.test(k.name) && J[k.name]) this.kids.push({ b: k, q, r: k.position.clone() });
		this.len = { L: null, R: null };
		const skel = av.skel;
		const by = new Map(this.at.map(q => [q.b, q]));
		if (!skel) return;
		this.who = skel.bones.map(b => {
			let p = b;
			while (p && !/^J_Bip_/.test(p.name)) p = p.parent;
			return by.get(p) || null;
		});
		const plain = skel.update;
		const S = this;
		const T = new THREE.Matrix4();
		const X = new THREE.Matrix4();
		skel.update = function () {
			plain.call(this);
			if (!S.on) return;
			for (const q of S.at) {
				const g = S.g[q.p];
				const w = 1 / Math.sqrt(1 + g);
				const k = 1 + g - w;
				const { x, y, z } = q.a;
				X.set(
					w + k * x * x,
					k * x * y,
					k * x * z,
					0,
					k * x * y,
					w + k * y * y,
					k * y * z,
					0,
					k * x * z,
					k * y * z,
					w + k * z * z,
					0,
					0,
					0,
					0,
					1,
				);
				q.M.copy(q.b.matrixWorld).multiply(X).multiply(q.I.copy(q.b.matrixWorld).invert());
			}
			const m = this.boneMatrices;
			for (let i = 0; i < S.who.length; i++) {
				const q = S.who[i];
				if (!q || Math.abs(S.g[q.p]) < 1e-4) continue;
				T.fromArray(m, i * 16)
					.premultiply(q.M)
					.toArray(m, i * 16);
			}
		};
	}
	// eleven amounts, as shares of the length
	set(g) {
		let on = false;
		for (let i = 0; i < 11; i++) {
			this.g[i] = g[i];
			if (Math.abs(g[i]) > 1e-4) on = true;
		}
		if (!on && !this.on) return;
		this.on = on;
		for (const k of this.kids) {
			k.b.position.copy(k.r);
			if (on) squash(k.b.position, k.q.a, this.g[k.q.p]);
		}
	}

	follow(life, dt) {
		const U = life.U || {};
		const G = U.stretch;
		const g = this.goal;
		if (G) {
			const x = clamp(life.a.time * 60, 0, U.n);
			const i = Math.min(U.n - 1, Math.floor(x));
			const f = x - i;
			for (let k = 0; k < 11; k++) g[k] = lerp(G[i * 11 + k], G[(i + 1) * 11 + k], f);
		} else g.fill(0);
		if (this.U !== U) {
			for (let k = 0; k < 11; k++) this.off[k] = this.U ? this.g[k] - g[k] : 0;
			this.U = U;
		}
		const e = Math.exp(-dt * 14);
		for (let k = 0; k < 11; k++) g[k] += this.off[k] *= e;
		this.set(g);
		const l0 = (this.len0 ||= { L: life.len.L.slice(), R: life.len.R.slice() });
		for (const s of ['L', 'R']) {
			const o = s === 'L' ? 0 : 2;
			const a = l0[s];
			const b = life.len[s];
			b[0] = a[0] * (1 + this.g[7 + o]);
			b[1] = a[1] * (1 + this.g[8 + o]);
			b[2] = a[2] * (1 + this.g[3 + o]);
			b[3] = a[3] * (1 + this.g[4 + o]);
		}
	}
}
export const stretch = (life, dt) => (life.h.stretch ||= new Stretch(life.h.av)).follow(life, dt);

// to a clip
export function bake(av, name) {
	const D = defFor(name, av);
	const Z = solver(av, D);
	const rounds = (D.loop && D.cycles) || 1;
	const whole = D.len * rounds;
	const n = Math.max(2, 2 * rounds * Math.round((D.len / D.fps) * 30));
	const dur = n / 60;
	const J = av.J;
	const H0 = av.bones[H('C_Hips')].parent;
	const off = H0?.isBone ? J[H0.name] : [0, 0, 0];
	const T = Array.from({ length: n + 1 }, (_, i) => i / 60);
	const hips = [];
	const R = {};
	const ank = { L: [], R: [] };
	const rot = { L: [], R: [] };
	const down = { L: new Uint8Array(n + 1), R: new Uint8Array(n + 1) };
	const touch = { L: new Float32Array(n + 1), R: new Float32Array(n + 1) };
	const trail = [];
	const G = [];
	for (let i = 0; i <= n; i++) {
		const t = (D.loop && i === n ? 0 : i / n) * whole;
		const P = Z.at(t);
		hips.push(P.hips.x - off[0], P.hips.y - off[1], P.hips.z - off[2]);
		for (const id in P.loc) if (av.bones[H(id)]) (R[id] ||= []).push(P.loc[id]);
		for (const s of ['L', 'R']) {
			ank[s].push(...P.ank[s].toArray());
			rot[s].push(...P.rot[s].toArray());
			down[s][i] = P.down[s];
			touch[s][i] = P.tw?.[s] || 0;
		}
		trail.push(...Z.root((i / n) * whole));
		G.push(...P.G);
	}
	const tracks = [new THREE.VectorKeyframeTrack(H('C_Hips') + '.position', T, hips)];
	for (const id in R) {
		const q = [];
		let l = null;
		for (const a of R[id]) {
			a.normalize();
			if (l && l.dot(a) < 0) a.set(-a.x, -a.y, -a.z, -a.w);
			l = a;
			q.push(a.x, a.y, a.z, a.w);
		}
		tracks.push(new THREE.QuaternionKeyframeTrack(H(id) + '.quaternion', T, q));
	}
	const c = new THREE.AnimationClip(name, dur, tracks);
	const F = z => ({ L: Float32Array.from(z.L), R: Float32Array.from(z.R) });
	c.userData = {
		source: D.source,
		loop: !!D.loop,
		cycles: rounds,
		mode: D.mode,
		gait: /^(walk|run)$/.test(D.mode),
		speed: Z.speed,
		stand: false,
		free: false,
		air: !!D.air,
		down,
		n,
		ank: F(ank),
		rot: F(rot),
		trail: Float32Array.from(trail),
		touch: touch.L.some(Boolean) || touch.R.some(Boolean) ? touch : null,
		travels: trail.some(v => Math.abs(v) > 0.03),
		stretch: G.some(v => Math.abs(v) > 1e-4) ? Float32Array.from(G) : null,
		open: Z.M.open,
	};
	return c;
}
