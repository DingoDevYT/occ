// Motion: hand-animated clips fitted to our skeleton
import * as THREE from 'three';
import { flow, flows, prepare, rested } from './flow.js';
import { shapeOf } from './shape.js';
import { H, clamp, lerp, smooth, BASE, bytes } from './avatar.js';
import { fitColliders } from './hull.js';
import * as HULL from './hull.js';
import { Sheets } from './cloth.js';
const Q = THREE.Quaternion;
const V = THREE.Vector3;
const F = ['index', 'middle', 'ring', 'pinky', 'thumb'];
const N = { index: 'Index', middle: 'Middle', ring: 'Ring', pinky: 'Little', thumb: 'Thumb' };
// ours: [theirs, how the rest poses are lined up, the next joint along]
export const MAP = {
	C_Hips: ['pelvis'],
	C_Spine: ['spine_01'],
	C_Chest: ['spine_02'],
	C_UpperChest: ['spine_03'],
	C_Neck: ['neck_01'],
	C_Head: ['head'],
};
for (const [S, s] of [
	['L', 'l'],
	['R', 'r'],
]) {
	Object.assign(MAP, {
		[S + '_Shoulder']: ['clavicle_' + s, 'upperarm_' + s, S + '_UpperArm'],
		[S + '_UpperArm']: ['upperarm_' + s, 'lowerarm_' + s, S + '_LowerArm'],
		[S + '_LowerArm']: ['lowerarm_' + s, 'hand_' + s, S + '_Hand'],
		[S + '_Hand']: ['hand_' + s, 'middle_01_' + s, S + '_Middle1'],
		[S + '_UpperLeg']: ['thigh_' + s, 'calf_' + s, S + '_LowerLeg'],
		[S + '_LowerLeg']: ['calf_' + s, 'foot_' + s, S + '_Foot'],
		[S + '_Foot']: ['foot_' + s],
		[S + '_ToeBase']: ['ball_' + s],
	});
	for (const f of F)
		for (let i = 1; i <= 3; i++)
			MAP[S + '_' + N[f] + i] = [
				`${f}_0${i}_${s}`,
				i < 3 ? `${f}_0${i + 1}_${s}` : `${f}_04_leaf_${s}`,
				i < 3 ? S + '_' + N[f] + (i + 1) : null,
			];
}
const NAMES = [
	...new Set(
		Object.values(MAP)
			.flatMap(v => v.slice(0, 2))
			.filter(Boolean),
	),
].filter(n => !/leaf/.test(n));
const PN = ['pelvis', 'foot_l', 'foot_r'];
// Hand-keyed clips
export const KEYED = {};
export const keyed = (name, make, info = {}) => {
	KEYED[name] = { ...info, make };
};
export const isLoop = n =>
	KEYED[n]
		? !!KEYED[n].loop
		: /^(idle|walk|run|jog|sprint|dance|moonwalk|drunk|texting|fighting-idle|sit|levitate|meditate|sleeping|singing|guitar|clapping|shiver|crouch|dizzy|tired)/.test(
				n,
			) && n !== 'idle-shakeoff';
export const isGait = n =>
	KEYED[n]
		? /^(walk|run)$/.test(KEYED[n].mode || '')
		: /^(walk|run|jog|sprint|moonwalk|drunk|texting)/.test(n);

export const CLIP = {
	greeting: { nudge: { R: [-0.1, 0.05, 0.02] } },
	'land-three-point': { land: 1 },
	moonwalk: { free: 1 },
	roll: { free: 1 },
	slide: { free: 1 },
	backflip: { air: 1, rise: 0.4 },
	victory: { rise: 0.55 },
	'jump-start': { air: 1 },
	'jump-air': { air: 1, free: 1 },
	'jump-land': { air: 1 },
	'jump-2': { air: 1 },
	'levitate-idle': { air: 1, free: 1 },
	meditate: { free: 1 },
	'sitting-idle': { free: 1 },
	'sitting-talking': { free: 1 },
	'sit-ground-idle': { free: 1 },
	'sit-ground-crying': { free: 1 },
	sleeping: { free: 1 },
	'tired-hunched': { free: 1 },
};
const world = (o, n) => {
	const q = new Q();
	const p = new V();
	const s = new V();
	o[n].matrixWorld.decompose(p, q, s);
	return [p, q];
};

export async function rawTrack(name, base) {
	const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
	const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
	const g = await new GLTFLoader()
		.setMeshoptDecoder(MeshoptDecoder)
		.loadAsync(base + (name === 'rest' ? 'rest-pose' : name) + '.glb');
	const o = {};
	g.scene.traverse(b => {
		o[b.name] = b;
	});
	const clip = g.animations[0];
	const mx = new THREE.AnimationMixer(g.scene);
	if (clip) mx.clipAction(clip).play();
	const all = [
		...new Set([
			...NAMES,
			...Object.keys(o).filter(n => /leaf_[lr]$/.test(n) && F.some(f => n.startsWith(f))),
		]),
	];
	if (name === 'rest') {
		mx.setTime(0);
		g.scene.updateMatrixWorld(true);
		const rest = {};
		for (const n of all)
			if (o[n]) {
				const [p, q] = world(o, n);
				rest[n] = [...p.toArray(), ...q.toArray()].map(v => +v.toFixed(6));
			}
		return { bones: NAMES, rest };
	}
	const rate = Math.max(...clip.tracks.map(t => t.times.length)) / clip.duration;
	const t0 = 0;
	const d = clip.duration;
	const n = Math.max(2, Math.round(d * (rate > 40 ? 30 : 24)));
	const q = [];
	const p = []; // everything was keyed on 24s; some keys were dropped when they were still
	for (let f = 0; f <= n; f++) {
		mx.setTime(Math.min(t0 + (f / n) * d, clip.duration - 1e-5));
		g.scene.updateMatrixWorld(true);
		for (const b of NAMES) q.push(...world(o, b)[1].toArray());
		for (const b of PN) p.push(...world(o, b)[0].toArray());
	}
	return { d, n, q, p };
}
let pack = null;
export const loadClips = base =>
	(pack ||= (async () => {
		const [j, b] = await Promise.all([
			fetch(base + 'clips.json').then(r => r.json()),
			bytes(base + 'clips.bin'),
		]);
		return { ...j, buf: b, at: Object.fromEntries(j.bones.map((n, i) => [n, i])) };
	})().catch(e => {
		pack = null;
		throw e;
	}));
const cr = (a, b, c, d, t) =>
	0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const WALK = {
	T: 1.1,
	step: 0.64,
	duty: 0.61,
	knee: 9,
	bob: 0.04,
	drop: 0.008,
	sway: 0.025,
	track: 0.62,
	toe: 6,
	heel: 20,
	push: 58,
	lift: 0.012,
	hy: 7,
	hr: 5,
	cy: 7,
	cr: 3,
	hp: 5,
	cp: -3,
	dp: 1,
	tilt: 0,
	nod: 1.4,
	loll: 0,
	head: 0.2,
	arm: 24,
	bias: 0,
	elbow: [12, 30],
	abd: 11,
	twist: 18,
	drag: 12,
	curl: 0.3,
	fist: 0,
	shrug: -4,
	lag: 0.035,
};

const RUN = {
	run: 1,
	T: 0.64,
	step: 1.42,
	duty: 0.31,
	land: 26,
	bob: 0.055,
	drop: 0.032,
	kick: 0.36,
	heel: 7,
	push: 64,
	sway: 0.01,
	track: 0.3,
	toe: 3,
	hy: 9,
	hr: 5,
	cy: 13,
	cr: 4,
	hp: 11,
	cp: 11,
	dp: 2,
	nod: 2.2,
	arm: 42,
	bias: -4,
	elbow: [82, 100],
	abd: 15,
	twist: 26,
	drag: 8,
	curl: 0.75,
	shrug: 0,
	lag: 0.025,
	head: 0.15,
};
export const STRIDE = {
	'run-cool': { ...RUN, step: 1.5, cp: 14, hp: 12, arm: 38, elbow: [72, 88], tilt: 2 },
	'run-cheerful': {
		...RUN,
		T: 0.62,
		step: 1.22,
		bob: 0.085,
		cp: 3,
		hp: 7,
		dp: -4,
		kick: 0.42,
		loll: 4,
		arm: 40,
		abd: 24,
		elbow: [70, 92],
		hr: 6,
	},
	'run-shy': {
		...RUN,
		T: 0.58,
		step: 0.92,
		bob: 0.04,
		drop: 0.022,
		kick: 0.26,
		cp: 7,
		hp: 8,
		dp: 6,
		track: 0.22,
		toe: -5,
		arm: 18,
		bias: 8,
		elbow: [88, 100],
		abd: 8,
		shrug: 5,
		cy: 8,
	},
	'run-grumpy': {
		...RUN,
		T: 0.6,
		step: 1.48,
		drop: 0.044,
		cp: 15,
		hp: 12,
		dp: 8,
		arm: 50,
		abd: 24,
		fist: 1,
		shrug: 6,
		track: 0.55,
		cy: 17,
		nod: 4,
		kick: 0.32,
	},
	'run-sleepy': {
		...RUN,
		T: 0.8,
		step: 0.9,
		duty: 0.36,
		bob: 0.034,
		drop: 0.026,
		kick: 0.18,
		land: 20,
		cp: 8,
		hp: 8,
		dp: 12,
		tilt: 5,
		loll: 7,
		head: 0.5,
		arm: 15,
		elbow: [30, 48],
		abd: 12,
		shrug: -7,
		curl: 0.3,
		lag: 0.08,
		drag: 20,
		cr: 7,
	},
	'run-proud': {
		...RUN,
		T: 0.64,
		step: 1.52,
		bob: 0.062,
		cp: 2,
		hp: 8,
		dp: -5,
		kick: 0.44,
		arm: 48,
		elbow: [80, 98],
		curl: 0.12,
		abd: 13,
	},
	'run-chaotic': {
		...RUN,
		T: 0.48,
		step: 1.36,
		cp: 24,
		hp: 15,
		dp: -2,
		kick: 0.4,
		loll: 6,
		nod: 5,
		bob: 0.045,
		arm: 20,
		hy: 13,
		cy: 10,
	},
	'run-elegant': {
		...RUN,
		T: 0.66,
		step: 1.26,
		bob: 0.06,
		cp: 3,
		hp: 8,
		dp: -2,
		tilt: 2,
		kick: 0.38,
		arm: 28,
		abd: 21,
		elbow: [62, 84],
		drag: 20,
		curl: 0.22,
		track: 0.08,
		hr: 8,
		hy: 11,
	},
	'walk-cool': {
		T: 1.16,
		step: 0.66,
		hy: 7,
		hr: 5,
		cy: 9,
		cr: 5,
		cp: -5,
		dp: -1,
		tilt: 4,
		toe: 10,
		sway: 0.03,
		arm: 18,
		elbow: [14, 24],
		nod: 2,
		loll: 2.5,
		head: 0.35,
		track: 0.7,
	},
	'walk-cheerful': {
		T: 0.94,
		step: 0.68,
		bob: 0.056,
		drop: 0.014,
		knee: 5,
		hy: 8,
		hr: 5,
		cy: 9,
		cr: 4,
		cp: -5,
		dp: -3,
		arm: 33,
		bias: 0,
		elbow: [18, 36],
		push: 68,
		lift: 0.03,
		nod: 2.6,
		loll: 5,
		drag: 22,
		abd: 18,
		twist: 10,
		curl: 0.42,
	},
	'walk-shy': {
		T: 1.02,
		step: 0.46,
		bob: 0.022,
		track: 0.34,
		toe: -7,
		heel: 12,
		push: 46,
		hy: 5,
		hr: 4,
		cy: 4,
		cr: 2,
		hp: 4,
		cp: 2,
		dp: 9,
		tilt: 5,
		arm: 9,
		bias: 12,
		elbow: [34, 44],
		abd: 7,
		shrug: 5,
		nod: 1,
		knee: 11,
	},
	'walk-grumpy': {
		T: 0.98,
		step: 0.66,
		bob: 0.034,
		drop: 0.02,
		track: 0.95,
		toe: 11,
		heel: 24,
		hy: 5,
		hr: 3,
		cy: 11,
		cr: 5,
		cp: 3,
		dp: 6,
		arm: 30,
		elbow: [22, 44],
		abd: 20,
		fist: 1,
		shrug: 5,
		nod: 3,
		drag: 4,
		lift: 0.02,
	},
	'walk-sleepy': {
		T: 1.42,
		step: 0.48,
		bob: 0.024,
		drop: 0.012,
		knee: 15,
		track: 0.75,
		heel: 9,
		push: 44,
		lift: 0.002,
		sway: 0.034,
		hy: 5,
		hr: 5,
		cy: 5,
		cr: 7,
		hp: 3,
		cp: 3,
		dp: 10,
		tilt: 5,
		loll: 7,
		nod: 3,
		arm: 13,
		elbow: [6, 12],
		abd: 9,
		shrug: -8,
		drag: 16,
		lag: 0.09,
		head: 0.6,
		curl: 0.22,
	},
	'walk-proud': {
		T: 1.14,
		step: 0.72,
		bob: 0.044,
		knee: 5,
		track: 0.72,
		toe: 9,
		heel: 25,
		hy: 6,
		hr: 3.5,
		cy: 8,
		cr: 3,
		cp: -7,
		dp: -5,
		arm: 30,
		elbow: [6, 22],
		abd: 15,
		shrug: -5,
		nod: 0.8,
		twist: 8,
	},
	'walk-chaotic': {
		T: 0.8,
		step: 0.7,
		bob: 0.06,
		drop: 0.018,
		knee: 6,
		track: 0.8,
		hy: 11,
		hr: 7,
		cy: 14,
		cr: 8,
		cp: -4,
		dp: 0,
		tilt: -7,
		loll: 9,
		nod: 4,
		arm: 38,
		bias: -4,
		elbow: [22, 48],
		abd: 32,
		twist: 4,
		push: 74,
		lift: 0.05,
		drag: 30,
		head: 0.5,
		curl: 0.5,
		shrug: 3,
	},
	'walk-elegant': {
		T: 1.14,
		step: 0.66,
		bob: 0.036,
		knee: 6,
		track: 0.02,
		toe: 5,
		heel: 16,
		push: 62,
		sway: 0.036,
		hy: 10,
		hr: 8.5,
		cy: 8,
		cr: 5,
		hp: 6,
		cp: -6,
		dp: -2,
		tilt: 3,
		arm: 20,
		bias: -3,
		elbow: [6, 18],
		abd: 15,
		drag: 24,
		twist: 24,
		curl: 0.18,
		nod: 0.8,
		lag: 0.055,
	},
};
// From poses to a clip
export function compile(av, name, o) {
	const J = av.J;
	const jv = n => new V(...J[H(n)]);
	const n = Math.max(2, Math.round(o.dur * 60));
	const dur = n / 60;
	const hr = jv('C_Hips');
	const ids = Object.keys(MAP).filter(b => av.bones[H(b)]);
	const R = {};
	const hips = [];
	const ank = { L: [], R: [] };
	const rot = { L: [], R: [] };
	const down = { L: new Uint8Array(n + 1), R: new Uint8Array(n + 1) };
	const quat = v =>
		!v
			? new Q()
			: v.isQuaternion
				? v.clone()
				: new Q().setFromEuler(new THREE.Euler(v[0] * DEG, (v[1] || 0) * DEG, (v[2] || 0) * DEG, 'YXZ'));
	const par = {};
	for (const id of ids) {
		let p = av.bones[H(id)].parent;
		while (p && !ids.some(i => H(i) === p.name)) p = p.parent;
		par[id] = p ? ids.find(i => H(i) === p.name) : null;
	}
	const basis = (y, x) => {
		const X = x.clone().addScaledVector(y, -x.dot(y)).normalize();
		return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, y, new V().crossVectors(X, y)));
	};
	for (let f = 0; f <= n; f++) {
		const P = o.pose(o.loop && f === n ? 0 : f / 60, o.loop && f === n ? 0 : f / n);
		const W = {};
		const X = {};
		const L = {};
		for (const id of ids) {
			const p = par[id];
			L[id] = quat(P.rot?.[id]);
			W[id] = p ? W[p].clone().multiply(L[id]) : L[id].clone();
			X[id] = p
				? jv(id).sub(jv(p)).applyQuaternion(W[p]).add(X[p])
				: hr.clone().add(new V(...(P.hips || [0, 0, 0])));
		}
		for (const s of ['L', 'R']) {
			const F = P.foot?.[s];
			const sg = s === 'L' ? 1 : -1;
			const th = s + '_UpperLeg';
			const sh = s + '_LowerLeg';
			const ft = s + '_Foot';
			if (F) {
				const l1 = jv(th).distanceTo(jv(sh));
				const l2 = jv(sh).distanceTo(jv(ft));
				const g = new V(...F.at);
				const fq = quat(F.rot);
				const d = g.clone().sub(X[th]);
				const D = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995);
				const dir = d.normalize();
				const yaw = (F.rot && !F.rot.isQuaternion ? (F.rot[1] || 0) * 0.8 : 0) + (F.knee || 0) * sg;
				const pole = new V(Math.sin(yaw * DEG), 0, Math.cos(yaw * DEG));
				pole.addScaledVector(dir, -pole.dot(dir));
				if (pole.lengthSq() < 1e-6) pole.set(0, 1, 0).addScaledVector(dir, -dir.y);
				pole.normalize();
				const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1);
				const u = dir
					.clone()
					.multiplyScalar(ca)
					.addScaledVector(pole, Math.sqrt(1 - ca * ca))
					.normalize();
				const kn = X[th].clone().addScaledVector(u, l1);
				const v = X[th].clone().addScaledVector(dir, D).sub(kn).normalize();
				const side = new V().crossVectors(pole, dir).normalize();
				if (side.dot(new V(1, 0, 0).applyQuaternion(W.C_Hips)) < 0) side.negate();
				const aim = (a, b, to) =>
					basis(to, side).multiply(basis(jv(b).sub(jv(a)).normalize(), new V(1, 0, 0)).invert());
				W[th] = aim(th, sh, u);
				L[th] = W.C_Hips.clone().invert().multiply(W[th]);
				W[sh] = aim(sh, ft, v);
				L[sh] = W[th].clone().invert().multiply(W[sh]);
				W[ft] = fq;
				L[ft] = W[sh].clone().invert().multiply(fq);
				X[ft] = X[th].clone().addScaledVector(dir, D);
				if (F.toe !== undefined && L[s + '_ToeBase']) L[s + '_ToeBase'] = quat([F.toe, 0, 0]);
				down[s][f] = F.down ? 1 : 0;
			} else {
				X[sh] = jv(sh).sub(jv(th)).applyQuaternion(W[th]).add(X[th]);
				W[sh] = W[th].clone().multiply(L[sh]);
				X[ft] = jv(ft).sub(jv(sh)).applyQuaternion(W[sh]).add(X[sh]);
				W[ft] = W[sh].clone().multiply(L[ft]);
			}
			ank[s].push(X[ft].x, X[ft].y, X[ft].z);
			rot[s].push(W[ft].x, W[ft].y, W[ft].z, W[ft].w);
		}
		hips.push(X.C_Hips);
		for (const id of ids) (R[id] ||= []).push(L[id].normalize());
	}
	const pr = av.bones[H('C_Hips')].parent;
	const off = pr?.isBone ? new V(...J[pr.name]) : new V();
	const T = Array.from({ length: n + 1 }, (_, f) => f / 60);
	const tracks = [
		new THREE.VectorKeyframeTrack(
			H('C_Hips') + '.position',
			T,
			hips.flatMap(p => [p.x - off.x, p.y - off.y, p.z - off.z]),
		),
	];
	for (const id of ids) {
		let l = null;
		tracks.push(
			new THREE.QuaternionKeyframeTrack(
				H(id) + '.quaternion',
				T,
				R[id].flatMap(q => {
					if (l && l.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
					l = q;
					return [q.x, q.y, q.z, q.w];
				}),
			),
		);
	}
	return sign(av, new THREE.AnimationClip(name, dur, tracks), name, {
		...o,
		down,
		n,
		ank: { L: Float32Array.from(ank.L), R: Float32Array.from(ank.R) },
		rot: { L: Float32Array.from(rot.L), R: Float32Array.from(rot.R) },
	});
}
const sign = (av, c, name, i) => {
	const { make, pose, ...info } = i;
	const gait = /^(walk|run)$/.test(info.mode || '');
	c.name = name;
	c.userData = {
		loop: false,
		gait,
		speed: 0,
		stand: false,
		free: !info.ank,
		air: false,
		made: true,
		keyed: true,
		...info,
		...(c.userData || {}),
		name,
	};
	return c;
};
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const EU = new THREE.Euler();
const eq = (x, y, z, o = 'YXZ') => new Q().setFromEuler(EU.set(x * DEG, y * DEG, z * DEG, o));
const wrap1 = u => u - Math.floor(u);
// A smooth loop through keys [phase, value] that never overshoots them
function cycle(keys) {
	const K = keys.map(z => z.slice()).sort((a, b) => a[0] - b[0]);
	const n = K.length;
	const h = K.map((z, i) => (i < n - 1 ? K[i + 1][0] : K[0][0] + 1) - z[0]);
	const d = K.map((z, i) => (K[(i + 1) % n][1] - z[1]) / h[i]);
	const m = K.map((_, i) => {
		const a = d[(i + n - 1) % n];
		const b = d[i];
		const ha = h[(i + n - 1) % n];
		const hb = h[i];
		return a * b <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
	});
	return p => {
		p = wrap1(p);
		let i = n - 1;
		while (i >= 0 && K[i][0] > p) i--;
		const j = (i + n) % n;
		const t = (i < 0 ? p + 1 - K[j][0] : p - K[j][0]) / h[j];
		const a = K[j][1];
		const b = K[(j + 1) % n][1];
		const t2 = t * t;
		const t3 = t2 * t;
		return (
			(2 * t3 - 3 * t2 + 1) * a +
			(t3 - 2 * t2 + t) * h[j] * m[j] +
			(3 * t2 - 2 * t3) * b +
			(t3 - t2) * h[j] * m[(j + 1) % n]
		);
	};
}
const quint = (p0, v0, p1, v1, u) => {
	const c3 = 10 * (p1 - p0) - 6 * v0 - 4 * v1;
	const c4 = -15 * (p1 - p0) + 8 * v0 + 7 * v1;
	const c5 = 6 * (p1 - p0) - 3 * (v0 + v1);
	return p0 + u * (v0 + u * u * (c3 + u * (c4 + u * c5)));
};
function stride(av, name, style) {
	const Y = { ...WALK, ...style };
	const J = av.J;
	const jv = n => new V(...J[H(n)]);
	const ids = Object.keys(MAP).filter(b => av.bones[H(b)]);
	const an = jv('L_Foot');
	const tb = jv('L_ToeBase');
	const hj = jv('L_UpperLeg');
	const kn = jv('L_LowerLeg');
	const l1 = hj.distanceTo(kn);
	const l2 = kn.distanceTo(an);
	const L = l1 + l2;
	const k = L / 0.75;
	const hr = jv('C_Hips');
	const step = Y.step * L;
	const S = step * 2;
	const n = Math.round(Y.T * FPS);
	const dur = n / FPS;
	const D = Y.duty;
	const sin = Math.sin;
	const cos = Math.cos;
	const ball = new V(0, -an.y, tb.z - an.z);
	const knuckle = new V(0, tb.y - an.y, tb.z - an.z);
	const heel = new V(0, -an.y, -0.038);
	const front = Y.run ? S * D * 0.4 : S * 0.255;
	const pitch = cycle(
		Y.run
			? [
					[0, -Y.heel],
					[0.03, 0],
					[D * 0.46, 0],
					[D, Y.push],
					[lerp(D, 1, 0.18), 92],
					[lerp(D, 1, 0.42), 78],
					[lerp(D, 1, 0.68), 16],
					[lerp(D, 1, 0.88), -Y.heel],
					[0.99, -Y.heel],
				]
			: [
					[0, -Y.heel],
					[0.045, -Y.heel * 0.28],
					[0.085, 0],
					[0.36, 0],
					[0.5, Y.push * 0.27],
					[D, Y.push],
					[D + 0.06, Y.push * 0.96],
					[lerp(D, 1, 0.56), 18],
					[lerp(D, 1, 0.84), -Y.heel * 0.9],
					[0.985, -Y.heel * 1.02],
				],
	);
	// one foot, seen from its own strike: ankle height and depth, pitch, toes
	const rx = (v, a) => [v.y * cos(a) - v.z * sin(a), v.y * sin(a) + v.z * cos(a)];
	const planted = p => {
		const a = pitch(p) * DEG;
		const z = front - S * p;
		const c = a > 0 ? knuckle : heel;
		const r = rx(c, a);
		return [(a > 0 ? tb.y : 0) - r[0], z + c.z - r[1]];
	};
	const e = 1e-3;
	const vel = p => {
		const a = planted(p - e);
		const b = planted(p + e);
		return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)];
	};
	const off = planted(D);
	const on = planted(0);
	const vo = vel(D - e);
	const w = 1 - D;
	const swing = (u, up) => [
		quint(off[0], vo[0] * w * 0.8, on[0], (Y.run ? -0.8 : -0.1) * k * w, u) +
			up * Math.sin(Math.PI * Math.pow(u, 0.8)) ** 2,
		quint(off[1], vo[1] * w, on[1], -S * 0.3 * w, u),
	];
	const toeUp = u => {
		const f = clamp(1 - u / 0.45);
		return f * f * (3 - 2 * f);
	};
	const sole = (y, a, u) => {
		const j = y + rx(knuckle, a)[0];
		const ta = a > 0 ? a * (1 - toeUp(u)) : a * 1.25;
		return Math.min(y + rx(ball, a)[0], y + rx(heel, a)[0], j + rx(new V(0, -tb.y, 0.055), ta)[0]);
	};
	let up = Y.run ? Y.kick * L : Y.lift;
	for (let i = 0; i < 40; i++) {
		let m = 1;
		for (let u = 0.1; u < 0.93; u += 0.02) m = Math.min(m, sole(swing(u, up)[0], pitch(D + u * w) * DEG, u));
		if (m >= 0.01 * k) break;
		up += 0.003;
	}
	const footAt = p => {
		p = wrap1(p);
		const a = pitch(p);
		return p <= D ? [...planted(p), a, 1] : [...swing((p - D) / w, up), a, 0];
	};
	const lag = Y.lag;
	const hipsQ = p =>
		eq(Y.hp + 1.0 * cos(2 * TAU * (p - 0.07)), -Y.hy * cos(TAU * (p - 0.015)), Y.hr * sin(TAU * (p + 0.07)));
	const hipX = p => Y.sway * k * sin(TAU * (p - 0.02));
	const jx = Math.abs(hj.x);
	const half = jx * Y.track;
	const hipRel = [hj.clone().sub(hr), jv('R_UpperLeg').sub(hr)];
	const reach = L * 0.9975;
	const limit = (p, i, reach2 = reach) => {
		const f = footAt(i ? p + 0.5 : p);
		const h = hipRel[i].clone().applyQuaternion(hipsQ(p));
		const dx = (i ? -1 : 1) * half - hipX(p) - h.x;
		const dz = f[1] - h.z;
		return f[0] + Math.sqrt(Math.max(0.01, reach2 * reach2 - dx * dx - dz * dz)) - h.y;
	};
	const strike = limit(0, 0, Y.run ? L * cos((Y.land * DEG) / 2) : reach);
	const pass = footAt(0.3)[0] + L * cos((Y.knee * DEG) / 2) - hipRel[0].y;
	const top = Math.min(pass, strike + Y.bob * k);
	const hc = cycle(
		Y.run
			? [
					[0, strike],
					[D * 0.95, strike - Y.drop * k],
					[D * 2, strike + Y.bob * k * 0.35],
					[D + 0.5, strike + Y.bob * k],
				]
			: [
					[0, strike],
					[0.075 * 2, strike - Y.drop * k],
					[0.31 * 2, top],
				],
	);
	const raw = [];
	for (let f = 0; f < n; f++) raw.push(hc(wrap1((f / n) * 2)));
	const cut = raw.map((y, f) => {
		const p = f / n;
		let m = 0;
		for (const i of [0, 1]) {
			const pp = wrap1(p + i * 0.5);
			if (pp < D - 0.03) m = Math.max(m, y - limit(p, i));
		}
		return Math.max(0, m);
	});
	const hy = raw.map((y, f) => {
		let a = 0;
		let b = 0;
		for (let i = -7; i <= 7; i++) {
			const g = Math.exp((-i * i) / 16);
			let m = 0;
			for (let j = -3; j <= 3; j++) m = Math.max(m, cut[(f + i + j + n * 2) % n]);
			a += m * g;
			b += g;
		}
		return y - a / b;
	});
	const R = {};
	const put = (id, q) => (R[id] ||= []).push(q.clone().normalize());
	const hips = [];
	const foot = { L: [], R: [] };
	const rot = { L: [], R: [] };
	const down = { L: new Uint8Array(n + 1), R: new Uint8Array(n + 1) };
	const mir = q => new Q(q.x, -q.y, -q.z, q.w);
	const I = new Q();
	const part = (q, t) => I.clone().slerp(q, t);
	const hipY = p => {
		const x = wrap1(p) * n;
		const i = Math.floor(x);
		return lerp(hy[i % n], hy[(i + 1) % n], x - i);
	};
	// spine: from the hips to where the chest wants to be, then the head, which stays calm on top
	const torso = p => {
		const HQ = hipsQ(p);
		const q1 = p - lag;
		const CQ = eq(
			Y.cp + 1.3 * cos(2 * TAU * (q1 - 0.09)),
			Y.cy * cos(TAU * (q1 - 0.015)),
			-Y.cr * sin(TAU * (q1 + 0.07)),
		);
		const q2 = p - lag * 2;
		const HD = eq(
			Y.dp + Y.nod * cos(2 * TAU * (q2 - 0.11)),
			Y.cy * Y.head * cos(TAU * q2),
			Y.tilt - Y.cr * Y.head * sin(TAU * (q2 + 0.07)) + Y.loll * sin(TAU * (q2 - 0.04)),
		);
		const toH = CQ.clone().invert().multiply(HD);
		const third = part(HQ.clone().invert().multiply(CQ), 1 / 3);
		const nk = part(toH, 0.45);
		return {
			HQ,
			CQ,
			hp: new V(hr.x + hipX(p), hipY(p), hr.z),
			C_Spine: third.clone().multiply(eq(-1.5, 0, 0)),
			C_Chest: eq(1.5, 0, 0)
				.multiply(third)
				.multiply(eq(-1.5, 0, 0)),
			C_UpperChest: eq(1.5, 0, 0).multiply(third),
			C_Neck: nk,
			C_Head: nk.clone().invert().multiply(toH),
		};
	};
	const arm = (t, p, open) => {
		const fw = u => -cos(TAU * (u - 0.02));
		const a = fw(t - lag);
		const v1 = sin(TAU * (t - lag - 0.06));
		const v2 = Y.bias + Y.arm * (a > 0 ? a * 0.92 : a);
		const bend = lerp(Y.elbow[0], Y.elbow[1], 0.5 + 0.5 * fw(t - lag - 0.07));
		const dip = cos(2 * TAU * (p - 0.1));
		return {
			Shoulder: eq(0, -4.5 * a, Y.shrug + dip * 1.2, 'ZYX'),
			UpperArm: eq(-v2, 0, 0)
				.multiply(eq(0, 0, -(90 - Y.abd - open + Y.shrug * 0.5)))
				.multiply(eq(Y.twist + 5 * a, 0, 0)),
			LowerArm: eq(0, -bend, 0).multiply(eq(10, 0, 0)),
			Hand: eq(6, Y.drag * v1, -8 - 3 * a, 'XYZ'),
		};
	};
	let open = 0;
	{
		const at = (p, q, id, up) => jv(id).sub(jv(up)).applyQuaternion(q).add(p);
		const far = (c, a, b, r) => {
			const ab = b.clone().sub(a);
			const t = clamp(c.clone().sub(a).dot(ab) / ab.lengthSq());
			return c.distanceTo(a.clone().addScaledVector(ab, t)) - r;
		};
		const len = jv('L_Hand').distanceTo(jv('L_Middle1')) * 0.8;
		for (; open < 26; open += 2) {
			let m = 9;
			for (let i = 0; i < 20; i++) {
				const p = i / 20;
				const T = torso(p);
				const q1 = T.HQ.clone().multiply(T.C_Spine);
				const q2 = q1.clone().multiply(T.C_Chest);
				const p1 = at(T.hp, T.HQ, 'C_Spine', 'C_Hips');
				const p2 = at(p1, q1, 'C_Chest', 'C_Spine');
				const p3 = at(p2, q2, 'C_UpperChest', 'C_Chest');
				const A = arm(p, p, open);
				const s1 = T.CQ.clone().multiply(A.Shoulder);
				const a1 = at(p3, T.CQ, 'L_Shoulder', 'C_UpperChest');
				const a2 = at(a1, s1, 'L_UpperArm', 'L_Shoulder');
				const s2 = s1.clone().multiply(A.UpperArm);
				const a3 = at(a2, s2, 'L_LowerArm', 'L_UpperArm');
				const s3 = s2.clone().multiply(A.LowerArm);
				const a4 = at(a3, s3, 'L_Hand', 'L_LowerArm');
				const hand = new V(len, 0, 0).applyQuaternion(s3.clone().multiply(A.Hand)).add(a4);
				const F1 = footAt(p);
				const hj2 = hipRel[0].clone().applyQuaternion(T.HQ).add(T.hp);
				const kn2 = hj2.clone().lerp(new V(half, F1[0], F1[1]), 0.5);
				kn2.z += 0.5 * Math.sqrt(Math.max(0, L * L - hj2.distanceToSquared(new V(half, F1[0], F1[1]))));
				m = Math.min(
					m,
					far(hand, T.hp, p3, Math.max(0.098, jx * 1.28) + 0.006),
					far(hand, hj2, hj2.clone().lerp(kn2, 0.8), 0.094),
				);
			}
			if (m > 0) break;
		}
	}
	for (let f = 0; f <= n; f++) {
		const p = f / n;
		const T = torso(p);
		const HQ = T.HQ;
		const hp = new V(T.hp.x, hy[f % n], hr.z);
		hips.push(hp);
		put('C_Hips', HQ);
		for (const id of ['C_Spine', 'C_Chest', 'C_UpperChest', 'C_Neck', 'C_Head']) put(id, T[id]);
		for (const [s, ph, sg] of [
			['L', 0, 1],
			['R', 0.5, -1],
		]) {
			const t = p + ph;
			const A = arm(t, p, open);
			const side = sg > 0 ? q => q : mir;
			for (const id in A) put(s + '_' + id, side(A[id]));
			[
				['Index', 0.8],
				['Middle', 1],
				['Ring', 1.15],
				['Little', 1.25],
			].forEach(([b, g], i) => {
				for (let j = 1; j <= 3; j++) {
					const c = Y.fist
						? [70, 88, 60][j - 1]
						: (Y.curl * g + 0.05 * sin(TAU * (t - lag - 0.12 - i * 0.02))) * 57.3 * [0.8, 1.1, 0.8][j - 1];
					put(s + '_' + b + j, side(eq(0, j === 1 && !Y.fist ? (i - 1.4) * -3 : 0, -c)));
				}
			});
			[
				[8, 14, -10],
				[0, 18, 0],
				[0, 16, 0],
			].forEach(([x, y, z], j) =>
				put(s + '_Thumb' + (j + 1), side(eq(x + (Y.fist ? 22 : 0), (Y.fist ? 1.5 : 1) * y, z))),
			);
			// legs
			const F1 = footAt(t);
			const yaw = Y.toe * sg * DEG;
			const g = new V(sg * half, F1[0], F1[1]);
			const out = p2 => {
				const u = (wrap1(p2) - D) / w;
				return u > 0 ? sin(Math.PI * u) * 0.01 * k : 0;
			};
			g.x += sg * out(t);
			const FQ = new Q().setFromAxisAngle(new V(0, 1, 0), yaw).multiply(eq(F1[2], 0, 0));
			foot[s].push(g);
			rot[s].push(FQ);
			down[s][f] = F1[3] && wrap1(t) < D - 0.012 ? 1 : 0;
			const hj2 = hipRel[sg > 0 ? 0 : 1].clone().applyQuaternion(HQ).add(hp);
			const d = g.clone().sub(hj2);
			const Dd = clamp(d.length(), 0.1, L * 0.9992);
			const dir = d.normalize();
			const pole = new V(sin(yaw * 0.8), 0, cos(yaw * 0.8)).applyAxisAngle(
				new V(0, 1, 0),
				-Y.hy * 0.3 * DEG * cos(TAU * p),
			);
			const ca = clamp((l1 * l1 + Dd * Dd - l2 * l2) / (2 * l1 * Dd), -1, 1);
			pole.addScaledVector(dir, -pole.dot(dir)).normalize();
			const u1 = dir
				.clone()
				.multiplyScalar(ca)
				.addScaledVector(pole, Math.sqrt(1 - ca * ca))
				.normalize();
			const knee = hj2.clone().addScaledVector(u1, l1);
			const u2 = hj2.clone().addScaledVector(dir, Dd).sub(knee).normalize();
			const aim = (id, nx, dr) => {
				const r = jv(nx).sub(jv(id)).normalize();
				const x0 = new V(1, 0, 0);
				const zr = new V().crossVectors(x0, r).normalize();
				const xr = new V().crossVectors(r, zr);
				const side2 = new V().crossVectors(pole, dir).multiplyScalar(1).normalize();
				const M = (y, x) => {
					const X = x.clone().addScaledVector(y, -x.dot(y)).normalize();
					return new Q().setFromRotationMatrix(
						new THREE.Matrix4().makeBasis(X, y, new V().crossVectors(X, y)),
					);
				};
				if (side2.x < 0) side2.negate();
				return M(dr, side2).multiply(M(r, xr.x < 0 ? xr.negate() : xr).invert());
			};
			const TQ = aim(s + '_UpperLeg', s + '_LowerLeg', u1);
			const CQ2 = aim(s + '_LowerLeg', s + '_Foot', u2);
			put(s + '_UpperLeg', HQ.clone().invert().multiply(TQ));
			put(s + '_LowerLeg', TQ.clone().invert().multiply(CQ2));
			put(s + '_Foot', CQ2.clone().invert().multiply(FQ));
			const fade = wrap1(t) <= D ? 1 : toeUp((wrap1(t) - D) / w);
			if (av.bones[H(s + '_ToeBase')])
				put(s + '_ToeBase', eq(-Math.max(0, F1[2]) * fade + Math.min(0, F1[2]) * 0.25, 0, 0));
		}
	}
	const pr = av.bones[H('C_Hips')].parent;
	const o = pr?.isBone ? new V(...J[pr.name]) : new V();
	const tt = hips.map((_, f) => (f / n) * dur);
	const tracks = [
		new THREE.VectorKeyframeTrack(
			H('C_Hips') + '.position',
			tt,
			hips.flatMap(p => [p.x - o.x, p.y - o.y, p.z - o.z]),
		),
	];
	for (const id of ids) {
		const a = R[id];
		if (!a) continue;
		const fin = /Index|Middle|Ring|Little|Thumb/.test(id);
		const t2 = [];
		const v = [];
		let l = null;
		a.forEach((q, f) => {
			if (fin && f % 3 && f !== n) return;
			if (l && l.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
			l = q;
			t2.push(tt[f]);
			v.push(q.x, q.y, q.z, q.w);
		});
		tracks.push(new THREE.QuaternionKeyframeTrack(H(id) + '.quaternion', t2, v));
	}
	const c = new THREE.AnimationClip(name, dur, tracks);
	c.userData = {
		name,
		loop: true,
		gait: true,
		speed: S / dur,
		stand: false,
		free: false,
		air: false,
		made: true,
		down,
		n,
		ank: {
			L: Float32Array.from(foot.L.flatMap(p => [p.x, p.y, p.z])),
			R: Float32Array.from(foot.R.flatMap(p => [p.x, p.y, p.z])),
		},
		rot: {
			L: Float32Array.from(rot.L.flatMap(q => [q.x, q.y, q.z, q.w])),
			R: Float32Array.from(rot.R.flatMap(q => [q.x, q.y, q.z, q.w])),
		},
	};
	return c;
}

const POISE =
	/^(idle|greeting|salute|insult|yes|reject|clapping|singing|head-nod|confused|chest-open|cheer|victory-fist|angry|dab)/;
const LINE = { C_Hips: 4, C_Spine: -4, C_Chest: -3, C_UpperChest: 0, C_Neck: 3, C_Head: -1 };
function stack(ids, up, W, n, amount, freeArms) {
	const old = {};
	const loc = {};
	for (const id of ids)
		loc[id] = W[id].map((q, f) => (up[id] ? W[up[id]][f].clone().invert().multiply(q) : q.clone()));
	for (const id of ids) old[id] = W[id].map(q => q.clone());
	const E = new THREE.Euler();
	for (const id in LINE) {
		if (!loc[id]) continue;
		const m = new Q(0, 0, 0, 0);
		const a = loc[id][0];
		for (const q of loc[id]) {
			const g = q.dot(a) < 0 ? -1 : 1;
			m.x += q.x * g;
			m.y += q.y * g;
			m.z += q.z * g;
			m.w += q.w * g;
		}
		m.normalize();
		E.setFromQuaternion(m, 'YXZ');
		const to = new Q().setFromEuler(
			E.set(lerp(E.x, LINE[id] * DEG, amount), E.y * (1 - 0.5 * amount), E.z * (1 - 0.5 * amount), 'YXZ'),
		);
		const inv = m.clone().invert();
		for (const q of loc[id]) q.copy(to.clone().multiply(inv).multiply(q));
	}
	for (const id of ids) {
		if (/Leg|Foot|Toe/.test(id)) continue;
		for (let f = 0; f <= n; f++) {
			if (up[id]) W[id][f].copy(W[up[id]][f]).multiply(loc[id][f]);
			else W[id][f].copy(loc[id][f]);
			if (freeArms && /_UpperArm$/.test(id))
				W[id][f].slerp(
					old[id][f].dot(W[id][f]) < 0
						? old[id][f].clone().set(-old[id][f].x, -old[id][f].y, -old[id][f].z, -old[id][f].w)
						: old[id][f],
					0.65,
				);
		}
	}
}
const FPS = 60;
const soft = (x, a, b) => {
	const s = Math.sign(x);
	const h = Math.abs(x);
	return h < a ? x : s * (a + (b - a) * (1 - Math.exp(-(h - a) / (b - a))));
}; // free up to a, never past b
export async function bake(av, name, o = {}) {
	// > AnimationClip on our bones
	if (KEYED[name]) {
		const { make, ...info } = KEYED[name];
		const r = await make(av, o);
		return r.isAnimationClip || r.tracks ? sign(av, r, name, info) : compile(av, name, { ...info, ...r });
	}
	if (STRIDE[name]) return stride(av, name, STRIDE[name]);
	const K = await loadClips(o.base || BASE.url);
	const C = K.clips[name];
	if (!C) throw new Error('No clip ' + name);
	const X = CLIP[name] || {};
	const loop = isLoop(name);
	const gait = isGait(name);
	const nb = K.bones.length;
	const qs = new Int16Array(K.buf, C.q[0], C.q[1]);
	const ps = new Int16Array(K.buf, C.p[0], C.p[1]);
	const Rq = {};
	const Rp = {};
	for (const n in K.rest) {
		const r = K.rest[n];
		Rp[n] = new V(r[0], r[1], r[2]);
		Rq[n] = new Q(r[3], r[4], r[5], r[6]).normalize();
	}
	const J = av.J;
	const jv = n => new V(...J[H(n)]);
	const ids = Object.keys(MAP).filter(k => av.bones[H(k)]);
	const up = {};
	for (const k of ids) {
		let p = av.bones[H(k)].parent;
		while (p && !ids.some(i => H(i) === p.name)) p = p.parent;
		up[k] = p ? ids.find(i => H(i) === p.name) : null;
	}

	let a0 = 0;
	let a1 = C.n;
	const sp = (f, i) =>
		new V(ps[(f * 3 + i) * 3], ps[(f * 3 + i) * 3 + 1], ps[(f * 3 + i) * 3 + 2]).multiplyScalar(4 / 32767);
	const step = C.d / C.n;
	if (X.land) {
		while (
			a0 < a1 - 4 &&
			(sp(a0, 0).y < -0.1 ||
				Math.min(sp(a0, 1).y, sp(a0, 2).y) > 0.9 ||
				Math.min(sp(a0, 1).y, sp(a0, 2).y) < -0.5)
		)
			a0++;
	}
	const keys = [];
	const used = ids.map(id => K.at[MAP[id][0]]);
	for (let f = a0; f <= a1; f++) {
		const k = {
			q: used.map(b => {
				const i = (f * nb + b) * 4;
				return new Q(qs[i], qs[i + 1], qs[i + 2], qs[i + 3]).normalize();
			}),
			p: [sp(f, 0), sp(f, 1), sp(f, 2)],
		};
		if (keys.length) {
			const l = keys[keys.length - 1];
			k.q.forEach((q, i) => {
				if (q.dot(l.q[i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
			});
		}
		keys.push(k);
	}
	let period = (keys.length - 1) * step;
	const T = keys.map((_, i) => i * step);
	if (loop && keys.length > 4) {
		// how far is the last key from the first, in frames of normal movement?
		const body = ids.map((id, i) => (/Index|Middle|Ring|Little|Thumb/.test(id) ? -1 : i)).filter(i => i >= 0);
		const dist = (a, b) =>
			body.reduce((s, i) => s + a.q[i].angleTo(b.q[i]), 0) + a.p[0].distanceTo(b.p[0]) * 4;
		const L = keys.length - 1;
		const gap = dist(keys[L], keys[0]);
		const v = (dist(keys[L - 1], keys[L]) + dist(keys[0], keys[1])) / 2 + 1e-6;
		const g = gap / v;
		if (gap < 0.02 || g < 0.35)
			(keys.pop(), T.pop()); // already closed: the last key is the first
		else if (g < 3.2)
			period += step * clamp(g, 0.8, 2); // the loop is one key short
		else {
			const m = Math.min(Math.floor(keys.length / 3), Math.round(0.3 / step));
			for (let i = 0; i < m; i++) {
				const f = L - m + 1 + i;
				const w = smooth(0, m, i + 1);
				const z = keys[f];
				const a = keys[0];
				z.q.forEach((q, j) => {
					const b = a.q[j].clone();
					if (q.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w);
					q.slerp(b, w);
				});
				z.p.forEach((p, j) => p.lerp(a.p[j], w));
			}
			keys.pop();
			T.pop();
		}
	}
	const nk = keys.length;
	const dur = loop ? period : (nk - 1) * step;
	const n = Math.max(2, Math.round(dur * FPS));
	const at = i => (loop ? keys[((i % nk) + nk) % nk] : keys[clamp(i, 0, nk - 1)]);
	// 2. splined up to 60 frames a second
	const Wq = ids.map(() => []);
	const P3 = [[], [], []];
	for (let f = 0; f <= n; f++) {
		const t = (f / n) * dur;
		let i = Math.min(nk - 1, Math.floor(t / step + 1e-6));
		let u;
		const end = loop && i === nk - 1;
		u = end ? (t - T[nk - 1]) / (period - T[nk - 1]) : t / step - i;
		if (!loop && i >= nk - 1) {
			i = nk - 1;
			u = 0;
		}
		u = clamp(u);
		const A = at(i - 1);
		const B = at(i);
		const D = at(i + 1);
		const E = at(i + 2);
		ids.forEach((id, j) => {
			const b = B.q[j];
			const fx = q => (q.dot(b) < 0 ? -1 : 1);
			const sa = fx(A.q[j]);
			const sd = fx(D.q[j]);
			const se = fx(E.q[j]);
			const r = new Q();
			for (const c of ['x', 'y', 'z', 'w'])
				r[c] = cr(A.q[j][c] * sa, b[c], D.q[j][c] * sd, E.q[j][c] * se, u);
			Wq[j].push(r.normalize());
		});
		for (let j = 0; j < 3; j++)
			P3[j].push(
				new V(
					cr(A.p[j].x, B.p[j].x, D.p[j].x, E.p[j].x, u),
					cr(A.p[j].y, B.p[j].y, D.p[j].y, E.p[j].y, u),
					cr(A.p[j].z, B.p[j].z, D.p[j].z, E.p[j].z, u),
				),
			);
	}
	// 3. turn it into our rest pose
	const al = {};
	for (const k of ids) {
		const [s, nx, tn] = MAP[k];
		al[k] = new Q();
		if (nx && tn && Rp[nx] && J[H(tn)])
			al[k].setFromUnitVectors(jv(tn).sub(jv(k)).normalize(), Rp[nx].clone().sub(Rp[s]).normalize());
		else if (nx && !tn) al[k].copy(al[k.slice(0, -1) + '2'] || al[k]);
	}
	const W = {};
	ids.forEach((id, j) => {
		const inv = Rq[MAP[id][0]].clone().invert();
		W[id] = Wq[j].map(q => q.multiply(inv));
	});
	const srcFoot = { L: W.L_Foot.map(q => q.clone()), R: W.R_Foot.map(q => q.clone()) };
	const srcToe = { L: W.L_ToeBase.map(q => q.clone()), R: W.R_ToeBase.map(q => q.clone()) };
	for (const id of ids) for (const q of W[id]) q.multiply(al[id]);
	const poise = POISE.test(name) ? (name.startsWith('idle') ? 1 : 0.8) : 0;
	if (poise)
		stack(
			ids,
			up,
			W,
			n,
			poise,
			!/foldarms|phone|clapping|listening|confused|singing|guitar|dab|shiver/.test(name),
		);
	// 4. hips and feet
	const k = (jv('L_UpperLeg').y - jv('L_Foot').y) / (Rp.thigh_l.y - Rp.foot_l.y);
	const hr = jv('C_Hips');
	const hips = P3[0].map(p => hr.clone().add(p.sub(Rp.pelvis).multiplyScalar(k)));
	const foot = {};
	const down = {};
	const q = new Q();
	const v = new V();
	let speed = 0;
	const G = {};
	for (const [si, s] of ['L', 'R'].entries()) {
		const l = s.toLowerCase();
		const sf = Rp['foot_' + l];
		const sb = Rp['ball_' + l];
		const tf = jv(s + '_Foot');
		const tb = jv(s + '_ToeBase');
		const so = [new V(0, -sf.y, -0.045 / k), new V(sb.x - sf.x, -sf.y, sb.z - sf.z)];
		const to = [new V(0, -tf.y, -0.04), new V(tb.x - tf.x, -tf.y, tb.z - tf.z)];
		const st = new V(0, -sb.y, 0.055 / k);
		const tt = new V(0, -tb.y, 0.055);
		const sBall = sb.clone().sub(sf);
		const tBall = tb.clone().sub(tf);
		const S = [[], [], []];
		const An = [[], [], []];
		for (let f = 0; f <= n; f++) {
			const R = srcFoot[s][f];
			const Rt = srcToe[s][f];
			const fp = P3[1 + si][f];
			const pt = [
				so[0].clone().applyQuaternion(R).add(fp),
				so[1].clone().applyQuaternion(R).add(fp),
				sBall.clone().applyQuaternion(R).add(fp).add(v.copy(st).applyQuaternion(Rt)),
			];
			const rs = [so[0].clone().add(sf), so[1].clone().add(sf), sb.clone().add(st)];
			const rt = [to[0].clone().add(tf), to[1].clone().add(tf), tb.clone().add(tt)];
			const off = [
				to[0].clone().applyQuaternion(R),
				to[1].clone().applyQuaternion(R),
				tBall.clone().applyQuaternion(R).add(v.copy(tt).applyQuaternion(Rt)),
			];
			for (let i = 0; i < 3; i++) {
				const w = pt[i].clone().sub(rs[i]).multiplyScalar(k).add(rt[i]);
				S[i].push(w);
				An[i].push(off[i]);
			}
		}
		G[s] = { S, An };
	}
	let floor = 1e9;
	for (const s of ['L', 'R']) for (const a of G[s].S) for (const p of a) floor = Math.min(floor, p.y);
	const bias = !X.air && !X.free && Math.abs(floor) < 0.06 ? floor : 0;
	if (gait) {
		let t = 0;
		let c = 0;
		for (const s of ['L', 'R']) {
			const top = Math.min(...G[s].S.map(a => Math.min(...a.map(p => p.y)))) + 0.016;
			for (let f = 1; f <= n; f++) {
				let b = 0;
				for (let i = 1; i < 3; i++) if (G[s].S[i][f].y < G[s].S[b][f].y) b = i;
				const vz = ((G[s].S[b][f].z - G[s].S[b][f - 1].z) * n) / dur;
				if (G[s].S[b][f].y < top && vz < 0) {
					t += vz;
					c++;
				}
			}
		}
		speed = c ? t / c : 0;
	}
	const tm = (speed * dur) / n; // ground speed is what the standing foot averages
	for (const s of ['L', 'R']) {
		const { S, An } = G[s];
		const An2 = [];
		const pt = [];
		const low = []; // the ankle follows whichever part of the sole is lowest
		for (let f = 0; f <= n; f++) {
			const y = S.map(a => a[f].y - bias);
			const m = Math.min(...y);
			const w = y.map(h => Math.exp(-(h - m) / 0.006));
			const t = w[0] + w[1] + w[2];
			const a = new V();
			let b = 0;
			for (let i = 0; i < 3; i++) {
				a.addScaledVector(
					v
						.copy(S[i][f])
						.setY(Math.max(y[i], X.air ? -9 : 0))
						.sub(An[i][f]),
					w[i] / t,
				);
				if (w[i] > w[b]) b = i;
			}
			An2.push(a);
			pt.push(b);
			low.push(m);
		}
		const sole = (f, i) => v.copy(An2[f]).add(An[i][f]).clone();
		const on = new Uint8Array(n + 1);
		if (!X.free) {
			for (let f = 0; f <= n; f++) {
				const g = loop ? (f + n - 1) % n : Math.max(0, f - 1);
				const h = loop ? (f + 1) % n : Math.min(n, f + 1);
				const i = pt[f];
				const d = sole(h, i).sub(sole(g, i));
				const sp2 = (Math.hypot(d.x, d.z - tm * 2) * n) / dur / 2;
				const vz = (d.z * n) / dur / (loop || (f && f < n) ? 2 : 1);
				on[f] =
					gait && !X.free
						? low[f] < 0.018 && vz < speed * 0.22
							? 1
							: 0
						: low[f] < 0.012 && sp2 < 0.55
							? 1
							: 0;
			} // drop flickers
			const runs = (val, min) => {
				let i = 0;
				while (i <= n) {
					if (on[i] !== val) {
						i++;
						continue;
					}
					let j = i;
					while (j <= n && on[j] === val) j++;
					if (j - i < min && !(loop && (i === 0 || j > n))) on.fill(1 - val, i, j);
					i = j;
				}
			};
			runs(0, 4);
			runs(1, 3);
			if (loop) on[n] = on[0];
		}
		const c = [new V()];
		for (let f = 1; f <= n; f++) {
			const e = c[f - 1].clone();
			if (on[f] && on[f - 1]) {
				const i = low[f] < low[f - 1] ? pt[f] : pt[f - 1];
				const a = sole(f, i);
				const b = sole(f - 1, i);
				e.x -= a.x - b.x;
				e.z -= a.z - b.z - tm;
			}
			c.push(e);
		}

		let first = on.indexOf(0);
		const cor = c.map(() => new V());
		if (first < 0) {
			const e = loop ? c[n] : new V();
			c.forEach((q, f) => cor[f].copy(q).addScaledVector(e, -f / n));
		} else {
			const seg = [];
			let f = 0;
			while (f <= n) {
				let j = f;
				while (j <= n && on[j] === on[f]) j++;
				seg.push([on[f], f, j - 1]);
				f = j;
			}
			const m = seg.length;
			seg.forEach(([o1, a, b], si) => {
				if (!o1) return;
				const wrap = loop && a === 0 && seg[m - 1][0] && m > 1;
				const back = loop && b === n && seg[0][0] && m > 1;
				const base = back
					? c[b].clone()
					: wrap
						? c[0].clone()
						: new V().addVectors(c[a], c[b]).multiplyScalar(0.5);
				for (let i = a; i <= b; i++) cor[i].copy(c[i]).sub(base);
			});
			seg.forEach(([o1, a, b], si) => {
				if (o1) return;
				const p = si ? cor[a - 1] : loop && seg[m - 1][0] ? cor[n] : new V();
				const e = si < m - 1 ? cor[b + 1] : loop && seg[0][0] ? cor[0] : new V();
				const L = b - a + 2;
				for (let i = a; i <= b; i++) {
					const u = (i - a + 1) / L;
					const w = u * u * (3 - 2 * u);
					cor[i].copy(p).lerp(e, w);
				}
				if (gait && L > 5) {
					let need = 0;
					for (let i = a; i <= b; i++) {
						const u = (i - a + 1) / L;
						if (u > 0.22 && u < 0.8) need = Math.max(need, 0.02 - low[i]);
					}
					if (need > 0) for (let i = a; i <= b; i++) cor[i].y += need * Math.sin((Math.PI * (i - a + 1)) / L);
				}
			});
		} // and swinging feet clear the floor
		foot[s] = An2.map((a, f) => a.add(cor[f]));
		if (!X.free) for (let f = 0; f <= n; f++) if (on[f]) foot[s][f].y -= Math.max(0, low[f]) * 0.9;
		down[s] = on;
		if (loop) foot[s][n].copy(foot[s][0]);
	}
	if (X.rise)
		for (let f = 0; f <= n; f++) {
			let m = 1e9;
			for (const s of ['L', 'R']) for (let i = 0; i < 3; i++) m = Math.min(m, foot[s][f].y + G[s].An[i][f].y);
			const u = Math.max(0, m) * (1 - X.rise);
			hips[f].y -= u;
			foot.L[f].y -= u;
			foot.R[f].y -= u;
		}
	if (poise) {
		let dz = 0;
		let dy = 0;
		for (let f = 0; f <= n; f++) {
			let best = 9;
			for (const s of ['L', 'R']) {
				const h = jv(s + '_UpperLeg')
					.sub(hr)
					.applyQuaternion(W.C_Hips[f])
					.add(hips[f]);
				const a = foot[s][f];
				const R0 =
					jv(s + '_UpperLeg').distanceTo(jv(s + '_LowerLeg')) +
					jv(s + '_LowerLeg').distanceTo(jv(s + '_Foot'));
				dz += (a.z + 0.012 - h.z) / 2;
				best = Math.min(
					best,
					a.y + Math.sqrt(Math.max(0.01, (R0 * 0.9965) ** 2 - (h.x - a.x) ** 2 - 0.0004)) - h.y,
				);
			}
			dy += best;
		}
		dz *= poise / (n + 1);
		dy *= poise / (n + 1);
		for (const p of hips) {
			p.z += dz;
			p.y += dy;
		}
	}
	const L1 = {};
	const L2 = {};
	for (const s of ['L', 'R']) {
		L1[s] = jv(s + '_UpperLeg').distanceTo(jv(s + '_LowerLeg'));
		L2[s] = jv(s + '_LowerLeg').distanceTo(jv(s + '_Foot'));
	}
	{
		const drop = new Float32Array(n + 1);
		if (!X.air)
			for (let f = 0; f <= n; f++)
				for (const s of ['L', 'R']) {
					if (!down[s][f]) continue;
					const hp = jv(s + '_UpperLeg')
						.sub(hr)
						.applyQuaternion(W.C_Hips[f])
						.add(hips[f]);
					const d = hp.distanceTo(foot[s][f]) - (L1[s] + L2[s]) * 0.996;
					if (d > 0) drop[f] = Math.max(drop[f], d * 1.08);
				}
		const wide = drop.map((_, f) => {
			let m = 0;
			for (let i = -5; i <= 5; i++) m = Math.max(m, drop[loop ? (f + i + n) % n : clamp(f + i, 0, n)]);
			return m;
		});
		hips.forEach((p, f) => {
			let s = 0;
			let w = 0;
			for (let i = -6; i <= 6; i++) {
				const g = Math.exp((-i * i) / 14);
				s += wide[loop ? (f + i + n) % n : clamp(f + i, 0, n)] * g;
				w += g;
			}
			p.y -= s / w;
		});
	}
	if (X.air && !X.land) {
		const lift = new Float32Array(n + 1);
		for (let f = 0; f <= n; f++) {
			let m = 1e9;
			for (const s of ['L', 'R']) for (let i = 0; i < 3; i++) m = Math.min(m, foot[s][f].y + G[s].An[i][f].y);
			lift[f] = Math.max(0, 0.004 - m);
		}
		for (let f = 0; f <= n; f++) {
			let t = 0;
			let w = 0;
			for (let i = -4; i <= 4; i++) {
				const g = Math.exp((-i * i) / 8);
				t += lift[loop ? (f + i + n) % n : clamp(f + i, 0, n)] * g;
				w += g;
			}
			const u = Math.max(t / w, lift[f] * 0.9);
			hips[f].y += u;
			foot.L[f].y += u;
			foot.R[f].y += u;
		}
	}
	const turn = (id, f, a, b, tn) => {
		const now = jv(tn).sub(jv(id)).normalize().applyQuaternion(W[id][f]);
		const want = b.clone().sub(a).normalize();
		W[id][f].premultiply(q.setFromUnitVectors(now, want).clone());
	};
	for (let f = 0; f <= n; f++)
		for (const s of ['L', 'R']) {
			const hp = jv(s + '_UpperLeg')
				.sub(hr)
				.applyQuaternion(W.C_Hips[f])
				.add(hips[f]);
			const d = foot[s][f].clone().sub(hp);
			const D = clamp(d.length(), 0.12, (L1[s] + L2[s]) * 0.9985);
			const dir = d.normalize();
			const bend = jv(s + '_LowerLeg')
				.sub(jv(s + '_UpperLeg'))
				.normalize()
				.applyQuaternion(W[s + '_UpperLeg'][f])
				.add(new V(0, 0, 0.22).applyQuaternion(W[s + '_UpperLeg'][f]));
			const pole = bend.addScaledVector(dir, -bend.dot(dir)).normalize();
			const ca = clamp((L1[s] ** 2 + D * D - L2[s] ** 2) / (2 * L1[s] * D), -1, 1);
			const sa = Math.sqrt(1 - ca * ca);
			const kn = hp
				.clone()
				.addScaledVector(dir, L1[s] * ca)
				.addScaledVector(pole, L1[s] * sa);
			const end = hp.clone().addScaledVector(dir, D);
			turn(s + '_UpperLeg', f, hp, kn, s + '_LowerLeg');
			turn(s + '_LowerLeg', f, kn, end, s + '_Foot');
		}

	const chain = ['C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest', 'C_Neck', 'C_Head'];
	const pos = f => {
		const o2 = { C_Hips: hips[f] };
		const put = (c, p) => {
			o2[c] = jv(c).sub(jv(p)).applyQuaternion(W[p][f]).add(o2[p]);
		};
		for (let i = 1; i < chain.length; i++) put(chain[i], chain[i - 1]);
		for (const s of ['L', 'R']) {
			put(s + '_Shoulder', 'C_UpperChest');
			put(s + '_UpperArm', s + '_Shoulder');
			put(s + '_LowerArm', s + '_UpperArm');
			put(s + '_Hand', s + '_LowerArm');
			put(s + '_UpperLeg', 'C_Hips');
			put(s + '_LowerLeg', s + '_UpperLeg');
		}
		return o2;
	};
	const hw = Math.abs(jv('L_UpperLeg').x);
	const hd = jv('C_Head');
	const rad = { torso: Math.max(0.098, hw * 1.28), thigh: 0.088, head: 0.108 };
	for (const s of ['L', 'R']) {
		const S = s === 'L' ? 1 : -1;
		const tw = [];
		const sw = [];
		const push = [];
		const len = jv(s + '_Hand').distanceTo(jv(s + '_Middle1'));
		for (let f = 0; f <= n; f++) {
			const o2 = pos(f);
			const c = new V(S * len * 0.8, 0, 0).applyQuaternion(W[s + '_Hand'][f]).add(o2[s + '_Hand']);
			const e = new V();
			const cap = (a, b, r) => {
				const ab = b.clone().sub(a);
				const t = clamp(c.clone().add(e).sub(a).dot(ab) / ab.lengthSq());
				const p = a.clone().addScaledVector(ab, t);
				const d = c.clone().add(e).sub(p);
				const l = d.length();
				if (l < r && l > 1e-4) e.addScaledVector(d.divideScalar(l), r - l);
			};
			if (!X.free) {
				cap(o2.C_Hips, o2.C_UpperChest, rad.torso);
				for (const z of ['L', 'R'])
					cap(o2[z + '_UpperLeg'], o2[z + '_UpperLeg'].clone().lerp(o2[z + '_LowerLeg'], 0.8), rad.thigh);
				const hc = new V(0, 0.085, 0.012).applyQuaternion(W.C_Head[f]).add(o2.C_Head);
				cap(hc, hc.clone().add(new V(0, 0.012, 0)), rad.head * (1 + 0));
			}
			if (X.nudge?.[s])
				e.addScaledVector(v.set(...X.nudge[s]), smooth(o2.C_UpperChest.y - 0.05, o2.C_Head.y, c.y));
			push.push(e);
		}
		const big = push.map((_, f) => {
			let b = push[f];
			for (let i = -5; i <= 5; i++) {
				const e = push[loop ? (f + i + n * 2) % n : clamp(f + i, 0, n)];
				if (e.lengthSq() > b.lengthSq()) b = e;
			}
			return b;
		});
		const sm = push.map((_, f) => {
			const e = new V();
			let w = 0;
			for (let i = -12; i <= 12; i++) {
				const g = Math.exp((-i * i) / 45);
				e.addScaledVector(big[loop ? (f + i + n * 2) % n : clamp(f + i, 0, n)], g);
				w += g;
			}
			return e.divideScalar(w);
		});
		const A1 = jv(s + '_UpperArm').distanceTo(jv(s + '_LowerArm'));
		const A2 = jv(s + '_LowerArm').distanceTo(jv(s + '_Hand'));
		for (let f = 0; f <= n; f++) {
			if (sm[f].lengthSq() > 1e-7) {
				const o2 = pos(f);
				const a = o2[s + '_UpperArm'];
				const g = o2[s + '_Hand'].clone().add(sm[f]);
				const d = g.sub(a);
				const D = clamp(d.length(), 0.06, (A1 + A2) * 0.998);
				const dir = d.normalize();
				const el = o2[s + '_LowerArm'].clone().sub(a);
				const pole = el.addScaledVector(dir, -el.dot(dir));
				if (pole.lengthSq() < 1e-6) pole.set(0, -0.3, -1).addScaledVector(dir, -dir.dot(new V(0, -0.3, -1)));
				pole.normalize();
				const ca = clamp((A1 * A1 + D * D - A2 * A2) / (2 * A1 * D), -1, 1);
				const e = a
					.clone()
					.addScaledVector(dir, A1 * ca)
					.addScaledVector(pole, A1 * Math.sqrt(1 - ca * ca));
				turn(s + '_UpperArm', f, a, e, s + '_LowerArm');
				turn(s + '_LowerArm', f, e, a.clone().addScaledVector(dir, D), s + '_Hand');
			}
			const r = W[s + '_LowerArm'][f]
				.clone()
				.invert()
				.multiply(W[s + '_Hand'][f]);
			const sure = smooth(0.25, 0.6, Math.hypot(r.x, r.w));
			let t = 2 * Math.atan2(r.x * S, r.w);
			const p = tw[f - 1] ?? 0;
			while (t - p > Math.PI) t -= Math.PI * 2;
			while (t - p < -Math.PI) t += Math.PI * 2;
			t = lerp(p, t, f ? sure : 1);
			tw[f] = t;
			sw[f] = r.multiply(q.setFromAxisAngle(v.set(S, 0, 0), -t)).clone();
		}
		if (loop && Math.abs(tw[n] - tw[0]) > 3)
			for (let f = 0; f <= n; f++) tw[f] = Math.atan2(Math.sin(tw[f]), Math.cos(tw[f]));
		const share = tw.map((_, f) => {
			let t = 0;
			let w = 0;
			for (let i = -9; i <= 9; i++) {
				const g = Math.exp((-i * i) / 26);
				t += soft(tw[loop ? (f + i + n) % n : clamp(f + i, 0, n)], 1.35, 2.1) * g;
				w += g;
			}
			return (t / w) * 0.58;
		}); // the forearm rolls smoothly, the wrist takes the rest
		for (let f = 0; f <= n; f++) {
			const t = soft(tw[f], 1.35, 2.1);
			const a = sw[f];
			if (a.w < 0) a.set(-a.x, -a.y, -a.z, -a.w);
			const g = 2 * Math.acos(clamp(a.w, -1, 1));
			const g2 = soft(g, 0.95, 1.4) * (1 - 0.6 * smooth(2.4, 3.1, g));
			if (g > 1e-4 && g2 < g) a.slerp(q.identity(), 1 - g2 / g);
			const L = W[s + '_LowerArm'][f];
			const was = W[s + '_Hand'][f].clone().invert();
			W[s + '_Hand'][f]
				.copy(L)
				.multiply(a)
				.multiply(q.setFromAxisAngle(v.set(S, 0, 0), t));
			L.multiply(q.setFromAxisAngle(v.set(S, 0, 0), share[f]));
			if (Math.abs(t - tw[f]) > 1e-4 || g2 < g) {
				const by = W[s + '_Hand'][f].clone().multiply(was);
				for (const id of ids)
					if (id[0] === s && /_(Index|Middle|Ring|Little|Thumb)\d/.test(id)) W[id][f].premultiply(by);
			}
		}
	}
	for (const s of ['L', 'R']) {
		const A = W[s + '_LowerArm'];
		const B = W[s + '_Hand'];
		const loc = A.map((a, f) => a.clone().invert().multiply(B[f]));
		let bad = [];
		for (let f = 1; f < n; f++) {
			const d1 = loc[f - 1].clone().invert().multiply(loc[f]);
			const d2 = loc[f]
				.clone()
				.invert()
				.multiply(loc[f + 1]);
			if (d1.angleTo(d2) > 0.42) bad.push(f);
		}
		if (!bad.length) continue;
		const w = loc.map((_, f) => {
			let m = 0;
			for (const b of bad) m = Math.max(m, 1 - smooth(4, 10, Math.abs(f - b)));
			return m;
		});
		const src = loc.map(z => z.clone());
		for (let f = 0; f <= n; f++) {
			if (!w[f]) continue;
			const a = new Q(0, 0, 0, 0);
			for (let i = -8; i <= 8; i++) {
				const z = src[loop ? (f + i + n) % n : clamp(f + i, 0, n)];
				const g = Math.exp((-i * i) / 20) * (z.dot(src[f]) < 0 ? -1 : 1);
				a.x += z.x * g;
				a.y += z.y * g;
				a.z += z.z * g;
				a.w += z.w * g;
			}
			a.normalize();
			loc[f].slerp(a, w[f]);
			const old = B[f].clone().invert();
			B[f].copy(A[f]).multiply(loc[f]);
			const by = B[f].clone().multiply(old);
			for (const id of ids)
				if (id[0] === s && /_(Index|Middle|Ring|Little|Thumb)\d/.test(id)) W[id][f].premultiply(by);
		}
	}
	// 6. write it out
	const tm2 = Array.from({ length: n + 1 }, (_, f) => (f / n) * dur);
	const pr = av.bones[H('C_Hips')].parent;
	const off = pr?.isBone ? new V(...J[pr.name]) : new V();
	const hp = [];
	if (loop) {
		hips[n].copy(hips[0]);
		for (const id of ids) W[id][n].copy(W[id][0]);
	}
	for (const p of hips) hp.push(p.x - off.x, p.y - off.y, p.z - off.z);
	const tracks = [new THREE.VectorKeyframeTrack(H('C_Hips') + '.position', tm2, hp)];
	for (const id of ids) {
		const fin = /Index|Middle|Ring|Little|Thumb/.test(id);
		const a = [];
		const tt = [];
		const p = up[id];
		const l = new Q();
		const last = new Q();
		let has = 0;
		for (let f = 0; f <= n; f += 1) {
			if (fin && f % 3 && f !== n) continue;
			if (p) l.copy(W[p][f]).invert().multiply(W[id][f]);
			else l.copy(W[id][f]);
			l.normalize();
			if (has && last.dot(l) < 0) l.set(-l.x, -l.y, -l.z, -l.w);
			last.copy(l);
			has = 1;
			a.push(l.x, l.y, l.z, l.w);
			tt.push(tm2[f]);
		}
		tracks.push(new THREE.QuaternionKeyframeTrack(H(id) + '.quaternion', tt, a));
	}
	const c = new THREE.AnimationClip(name, dur, tracks);
	const range = s => {
		let a = 0;
		for (const p of foot[s]) a = Math.max(a, Math.hypot(p.x - foot[s][0].x, p.z - foot[s][0].z));
		return a;
	};
	c.userData = {
		name,
		loop,
		gait,
		speed: -speed,
		stand: !X.free && !X.air && !gait && range('L') < 0.035 && range('R') < 0.035,
		free: !!X.free,
		air: !!X.air,
		down,
		n,
		ank: Object.fromEntries(
			['L', 'R'].map(s => [s, Float32Array.from(foot[s].flatMap(p => [p.x, p.y, p.z]))]),
		),
		rot: Object.fromEntries(
			['L', 'R'].map(s => [s, Float32Array.from(W[s + '_Foot'].flatMap(p => [p.x, p.y, p.z, p.w]))]),
		),
	};
	return c;
}
// Springs: every strand joint is a small weight on a spring
const KINDS = [
	// match, frequency (Hz), damping, gravity, widest bend, thickness, colliders
	[/tail/i, 2.3, 1, 0.6, 0.3, 0.03, 'legs'],
	[/cape|cloak|coat|scarf/i, 1.6, 0.82, 2.6, 0.6, 0.016, 'all'],
	[/skirt|dress|hem/i, 2.6, 0.85, 1.0, 0.36, 0.012, 'legs'],
	[/sleeve|cuff/i, 2.8, 0.85, 0.8, 0.32, 0.01, 'legs'],
	[/ear|wing/i, 4.4, 0.85, 0, 0.2, 0.008, 'none'],
	[/braid|rope|strap|string/i, 1.8, 0.72, 2.4, 0.55, 0.012, 'all'],
	[/./, 0, 0.68, 0.8, 0.5, 0.01, 'hair'],
];
// Joints made by sway.js for loose cloth and danglers bring all their own numbers
const SWAY = [/^$/, 2.2, 0.45, 0, 0.3, 0.01, 'none'];
// How much loose cloth is worth right now: 1 full, .5 every other frame, 0 at rest
export const PHYS = {
	level: 1,
	auto: 1,
	adapt: typeof location !== 'undefined' && !/\/dev\//.test(location.pathname),
};
const PACE = { last: 0, slow: 0, good: 0, wait: 4 };
export function pace(now = performance.now()) {
	const d = now - PACE.last;
	if (!PHYS.adapt || d < 4) return;
	PACE.last = now;
	if (d > 400) {
		PACE.slow = PACE.good = 0;
		return;
	}
	/* the tab was away, or something was being built */ if (d > 20) {
		PACE.slow += d;
		PACE.good = max0(PACE.good - d * 3);
	} else {
		PACE.good += d;
		PACE.slow = max0(PACE.slow - d * 2);
	}
	if (PACE.slow > 1000 && PHYS.auto > 0.5) {
		PHYS.auto = 0.5;
		PACE.slow = PACE.good = 0;
		PACE.wait = Math.min(60, PACE.wait * 2);
	} else if (PACE.good > PACE.wait * 1000 && PHYS.auto < 1) {
		PHYS.auto = 1;
		PACE.slow = PACE.good = 0;
	}
} // every time full turns out too much, it waits twice as long before the next try
const max0 = v => (v > 0 ? v : 0);
// Keeping it calm, whatever the phone does
const DAMP = 0.66;
const TURN = [0.14, 0.7];
const SLIDE = [0.3, 0.55];
const QUICK = 1.5;
const TOP = 2.2;
const dist3 = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z); // Math.hypot is many times slower
export class Springs {
	constructor(av) {
		this.av = av;
		const am = av.cfg?.flow || 0;
		this.amount = am < 0 ? 1 + am : 1 + am * 0.9;
		this.chains = [];
		this.wag = { a: 0, f: 1 };
		this.still = false;
		this.clock = 0;
		const J = av.J;
		const kids = {};
		for (const id in J) {
			const p = av.par[id];
			if (p) (kids[p] ||= []).push(id);
		}
		const b = n => av.bones[H(n)];
		const at = n => new V(...(J[H(n)] || [0, 0, 0]));
		const hw = Math.abs(J[H('L_UpperLeg')][0]);
		const hs = J[H('C_Head')][1] / 1.32;
		const C = (bn, a, e, r2, to) =>
			b(bn) && {
				b: b(bn),
				a: new V(...a),
				e: new V(...e),
				r: r2,
				to,
				ra: at(bn).add(new V(...a)),
				re: at(bn).add(new V(...e)),
				wa: new V(),
				we: new V(),
				na: new V(),
				ne: new V(),
				la: new V(),
				le: new V(),
				known: false,
			};
		const leg = s => {
			const k = at(s + '_LowerLeg').sub(at(s + '_UpperLeg'));
			return [k.x * 0.85, k.y * 0.85, k.z * 0.85];
		};
		const arm = s => {
			const k = at(s + '_LowerArm').sub(at(s + '_UpperArm'));
			return [k.x, k.y, k.z];
		};
		const up = at('C_UpperChest').sub(at('C_Hips'));
		this.balls = [
			C('C_Head', [0, 0.088 * hs, 0.008], [0, 0.1 * hs, -0.004], 0.096 * hs, 'hair cape'),
			C('C_Head', [0, 0.03, 0.03], [0, 0.034, 0.028], 0.062, 'hair cape'),
			C('C_Neck', [0, -0.01, 0], [0, 0.05, 0], 0.05, 'hair cape'),
			C('C_UpperChest', [-0.055, 0.035, -0.004], [0.055, 0.035, -0.004], 0.088, 'hair cape legs'),
			C('C_Hips', [0, 0.02, 0], [0, up.y * 0.75, 0], Math.max(0.095, hw * 1.2), 'hair cape legs'),
			...['L', 'R'].flatMap(s => [
				C(s + '_UpperArm', [0, 0, 0], arm(s), 0.046, 'hair cape'),
				C(s + '_UpperLeg', [0, -0.02, 0], leg(s), 0.082, 'legs cape hair'),
				C(s + '_LowerLeg', [0, 0, 0], [0, -0.28, 0], 0.062, 'legs cape'),
			]),
		].filter(Boolean);
		HULL.tailSizes?.(av);
		const seen = new Set();
		const roots = new Set(av.springs.flatMap(s => s.bones));
		for (const s of av.springs) {
			const what = (s.what || '') + ' ' + (s.key || '');
			const kind = s.sway ? SWAY : KINDS.find(k => k[0].test(what + ' ' + s.bones[0]));
			const go = (id, depth) => {
				if (seen.has(id) || !av.bones[id]) return;
				seen.add(id);
				const c = (kids[id] || [])[0];
				const tip = c ? new V(...J[c]).sub(new V(...J[id])) : new V(0, -0.05, 0);
				if (tip.lengthSq() < 1e-6) tip.set(0, -0.03, 0);
				const rest = new V(...J[id]).add(tip);
				const hair = kind === KINDS[KINDS.length - 1];
				const f = s.hz
					? s.hz
					: hair
						? lerp(1.9, 4.2, clamp(s.stiff ?? 0.5))
						: kind[1] * (s.stiff !== undefined && s.stiff !== 0.5 ? lerp(0.6, 1.6, clamp(s.stiff)) : 1);
				const hit = [];
				if (kind[6] !== 'none')
					for (const q of this.balls) {
						if (!q.to.includes(kind[6] === 'all' ? 'cape' : kind[6])) continue;
						const ab = q.re.clone().sub(q.ra);
						const t = clamp(rest.clone().sub(q.ra).dot(ab) / (ab.lengthSq() || 1));
						const d = rest.distanceTo(q.ra.clone().addScaledVector(ab, t));
						hit.push([q, Math.min(q.r + kind[5], d * 0.985)]);
					}
				this.chains.push({
					b: av.bones[id],
					id,
					len: tip.length(),
					dir: tip.clone().normalize(),
					rest: av.bones[id].quaternion.clone(),
					w: Math.PI * 2 * f * (1 + depth * (kind === KINDS[0] ? 0.2 : 0.04)),
					z: Math.max(DAMP, s.damp ?? kind[2]),
					g: kind[3] + (s.grav || 0) * 4,
					max: Math.cos(
						/scarf/.test(what) && av.list.some(p => p.key === 'neck' && p.layer > 7 && !p.rides)
							? 0.6
							: (s.bend ?? kind[4]),
					),
					tail: kind === KINDS[0],
					depth,
					hit,
					p: null,
					v: new V(),
					flat: kind === KINDS[1] || kind === KINDS[2],
					up: this.chains.find(c => c.id === av.par[id]) || null,
					s: 1,
					wp: new V(),
					wq: new Q(),
					np: new V(),
					nq: new Q(),
					lp: new V(),
					lq: new Q(),
					tp: new V(),
					known: false,
					drive: s.driveAll || !depth ? s.drive : null,
					wag: s.wag ?? 1,
					what,
					th: kind === KINDS[0] ? (s.thick?.[depth] ?? 0.03) : Math.max(0.008, s.thick?.[depth] ?? 0.012),
					sway: !!s.sway,
					hair: /hair|braid/i.test(what + ' ' + s.bones[0]),
					behind: /^hair:b\d/.test(id),
					lies: /scarf/.test(what) && av.list.some(p => p.key === 'neck' && p.layer > 7 && !p.rides),
					...ride(av.bones[id], kind),
					...(s.bend ? { wide: Math.max(0.05, s.bend) } : {}),
					...(s.ride || {}),
					light: !!s.light,
					flare: s.flare || 0,
					sag: s.sag || 0,
					wall: wallOf(s.walls?.[id] || s.wall),
					d0: tip.clone().normalize().applyQuaternion(av.bones[id].quaternion),
				}); // a piece may bring its own damp, bend, ride and wall
				(kids[id] || []).forEach(k => {
					if (!roots.has(k)) go(k, depth + 1);
				});
			};
			for (const r2 of s.bones) go(r2, 0);
		}
		this.t1 = new V();
		this.t2 = new V();
		this.t3 = new V();
		this.t4 = new V();
		this.t5 = new V();
		this.q1 = new Q();
		this.q2 = new Q();
		this.was = null;
		this.sheets = new Sheets(av);
		fitColliders(this, av); // sized from the skin and clothes really worn

		{
			const q = this.balls.find(b => b.b === av.bones[H('C_UpperChest')]);
			const r = 0.075 * hs;
			if (q && q.r > r + 0.012) {
				const bar = z => {
					const o = {
						...q,
						r,
						wa: new V(),
						we: new V(),
						na: new V(),
						ne: new V(),
						la: new V(),
						le: new V(),
						known: false,
					};
					for (const k of ['a', 'e', 'ra', 're']) {
						o[k] = q[k].clone();
						o[k].z += z;
					}
					return o;
				};
				const F = bar(q.r - r);
				const B2 = bar(r - q.r);
				this.balls.push(F, B2);
				for (const c of this.chains)
					if (c.hair) {
						const h = c.hit.find(z => z[0] === q);
						if (!h) continue;
						const th = Math.max(0.008, h[1] - q.r);
						c.hit = c.hit
							.filter(z => z !== h)
							.concat([
								[F, r + th],
								[B2, r + th],
							]);
					}
			}
		}

		for (const c of this.chains)
			if (c.hair && c.hit.length) {
				const rest = new V(...J[c.id]).addScaledVector(c.dir, c.len);
				for (const z of c.hit) {
					const [q, r] = z;
					const ab = q.re.clone().sub(q.ra);
					const t = clamp(rest.clone().sub(q.ra).dot(ab) / (ab.lengthSq() || 1));
					const d = rest.distanceTo(q.ra.clone().addScaledVector(ab, t));
					z[1] = /UpperArm/.test(q.b.name) ? Math.min(r, 0.036 * hs) : Math.min(r, d * 0.985 + c.len * 0.14);
				}
			}
		for (const c of this.chains)
			if (!c.tail && !c.hair) {
				const rest = new V(...J[c.id]).addScaledVector(c.dir, c.len);
				for (const z of c.hit) {
					const [q, r] = z;
					const ab = q.re.clone().sub(q.ra);
					const t = clamp(rest.clone().sub(q.ra).dot(ab) / (ab.lengthSq() || 1));
					z[1] = Math.min(r, rest.distanceTo(q.ra.clone().addScaledVector(ab, t)) * 0.985);
				}
			}
		this.lite = this.chains.filter(c => c.light);
		this.full = this.chains.filter(c => !c.light);
		this.held = new Map();
		for (const c of this.lite)
			if (!c.up) {
				const P = c.b.parent;
				c.held = this.held.get(P) || this.held.set(P, { p: new V(), q: new Q(), s: 1 }).get(P);
			}
		this.lod = 1;
		this.beat = 0;
		this.owed = 0;
		this.touch = this.lite.some(c => c.hit.length);
		this.world(J);
	}

	world(J) {
		const av = this.av;
		const hs = J[H('C_Head')][1] / 1.32;
		this.first = this.full.filter(c => c.tail || /wing/.test(c.what));
		this.last = this.full.filter(c => !this.first.includes(c));
		this.tails = this.first.filter(c => c.tail);
		this.stream = av.cfg?.oldhair ? [] : this.chains.filter(c => flows(c) && !this.first.includes(c));
		{
			const F = new Set(this.stream);
			this.last = this.last.filter(c => !F.has(c));
			this.lite = this.lite.filter(c => !F.has(c));
			prepare(this, this.stream);
		}
		for (const c of this.tails) c.cap = { A: new V(), E: new V(), A0: new V(), E0: new V() };
		for (const o of HULL.solids?.(av) || []) {
			const b = av.bones[o.bone];
			if (!b || !J[o.bone] || !/worn|wing|pack|hat/.test(o.group)) continue;
			const at = new V(...J[o.bone]);
			const a = new V(...o.a);
			const e = new V(...o.b);
			this.balls.push({
				b,
				a,
				e,
				r: Math.max(o.ra, o.rb),
				to: 'worn',
				group: o.group,
				onCape: !!av.list.find(p => p.key === o.of)?.onCape,
				ra: at.clone().add(a),
				re: at.clone().add(e),
				wa: new V(),
				we: new V(),
				na: new V(),
				ne: new V(),
				la: new V(),
				le: new V(),
				known: false,
			});
		}
		const gear = this.balls.filter(q => q.to === 'worn');
		const low = this.tails.length ? Math.max(...this.tails.map(c => J[c.id][1])) : -9;
		const root = c => (c.up ? root(c.up) : c);
		const size = new Map();
		let turn = 0;
		for (const c of this.last) {
			const r = root(c);
			size.set(r, (size.get(r) || 0) + 1);
		}
		for (const c of this.chains) {
			if (c.tail || (c.sway && !/cord|string|scarf/.test(c.what))) continue;
			const rest = new V(...J[c.id]).addScaledVector(c.dir, c.len);
			if (rest.y < low + 0.22 * hs) {
				const r = root(c);
				r.side ||= Math.abs(rest.x) > 0.015 * hs ? Math.sign(rest.x) : turn++ % 2 ? 1 : -1;
				c.side = r.side;
				c.meets = this.tails;
			} // which side of a tail it falls on is settled once, for the whole lock
			if (c.hair)
				for (const q of gear) {
					const ab = q.re.clone().sub(q.ra);
					const t = clamp(rest.clone().sub(q.ra).dot(ab) / (ab.lengthSq() || 1));
					const d = rest.distanceTo(q.ra.clone().addScaledVector(ab, t));
					if (d < q.r + 0.3 * hs) c.hit.push([q, Math.min(q.r + c.th, d * 0.985 + c.len * 0.14)]);
				}
		}
		// weight: how far towards straight down it hangs once the body tips over
		for (const c of this.chains)
			c.wt = c.tail
				? Math.min(0.45, 0.1 + 0.07 * c.depth)
				: c.hair && !/ear/.test(c.what)
					? (size.get(root(c)) || 1) <= 2
						? 0.12
						: Math.min(0.85, 0.2 + 0.2 * c.depth)
					: /cord|string|scarf|sway/.test(c.what)
						? 0.6
						: /ear/.test(c.what)
							? 0.15
							: 0;
	}
	// The modelled direction, turned towards the ground by as much as the part it hangs on has tipped
	hang(w, q, wt) {
		if (!wt) return;
		const ux = 2 * (q.x * q.y - q.w * q.z);
		const uy = 1 - 2 * (q.x * q.x + q.z * q.z);
		const uz = 2 * (q.y * q.z + q.w * q.x);
		w.x += ux * wt;
		w.y += (uy - 1) * wt;
		w.z += uz * wt;
		const l = dist3(w.x, w.y, w.z);
		if (l > 0.15) w.multiplyScalar(1 / l);
	}
	// Beside a tail, on its own side of it, never through it
	apart(c, f) {
		const p = c.p;
		const X = this.xx;
		for (const t of c.meets) {
			const k = t.cap;
			if (!k.known) continue;
			const ax = lerp(k.A0.x, k.A.x, f);
			const ay = lerp(k.A0.y, k.A.y, f);
			const az = lerp(k.A0.z, k.A.z, f);
			const ex = lerp(k.E0.x, k.E.x, f) - ax;
			const ey = lerp(k.E0.y, k.E.y, f) - ay;
			const ez = lerp(k.E0.z, k.E.z, f) - az;
			const R = (t.th + c.th) * t.s;
			const dx = p.x - ax;
			const dy = p.y - ay;
			const dz = p.z - az;
			const ll = ex * ex + ey * ey + ez * ez || 1;
			const u = clamp((dx * ex + dy * ey + dz * ez) / ll);
			const x = dx - ex * u;
			const y = dy - ey * u;
			const z = dz - ez * u;
			if (x * x + y * y + z * z > R * R * 2.25) continue;
			const de = (X.x * ex + X.y * ey + X.z * ez) / ll;
			let sx = (X.x - ex * de) * c.side;
			let sy = (X.y - ey * de) * c.side;
			let sz = (X.z - ez * de) * c.side;
			const sl = dist3(sx, sy, sz);
			if (sl < 0.2) continue;
			sx /= sl;
			sy /= sl;
			sz /= sl;
			const al = x * sx + y * sy + z * sz;
			const be = Math.sqrt(Math.max(0, x * x + y * y + z * z - al * al));
			if (al >= R || be >= R * 1.4) continue;
			const need = (be < R ? Math.sqrt(R * R - be * be) : 0) - al;
			if (need <= 0) continue;
			const w = (be < R ? 1 : 1 - (be - R) / (0.4 * R)) * 0.5;
			p.x += sx * need * w;
			p.y += sy * need * w;
			p.z += sz * need * w;
		}
	}

	along(dt) {
		const m = this.av.root.matrixWorld;
		const P = (this.p1 ||= new V());
		const R = (this.r1 ||= new Q());
		const S = (this.s1 ||= new V());
		m.decompose(P, R, S);
		if (!this.r0) {
			this.p0 = P.clone();
			this.r0 = R.clone();
			this.dq = new Q();
			this.dp = new V();
			this.piv = new V();
			return;
		}
		const dq = this.dq.copy(this.r0).invert().premultiply(R);
		const dp = this.dp.copy(P).sub(this.p0);
		const piv = this.piv.copy(this.p0);
		this.p0.copy(P);
		this.r0.copy(R);
		if (dq.w < 0) {
			dq.x *= -1;
			dq.y *= -1;
			dq.z *= -1;
			dq.w *= -1;
		}
		const an = 2 * Math.acos(Math.min(1, dq.w));
		const far = dp.length();
		if (an < 1e-6 && far < 1e-7) return;
		if (an > 1e-6) {
			const k = 1 - Math.min(TURN[0], (TURN[1] * dt) / an) * this.amount;
			this.q3 ||= new Q();
			dq.copy(this.q3.identity().slerp(dq, Math.max(0, k)));
		}
		if (far > 1e-7)
			dp.multiplyScalar(Math.max(0, 1 - Math.min(SLIDE[0], (SLIDE[1] * dt) / far) * this.amount));
		const go = v => v.sub(piv).applyQuaternion(dq).add(piv).add(dp);
		for (const c of this.chains) {
			if (c.p) {
				go(c.p);
				go(c.tp);
				c.v.applyQuaternion(dq);
			}
			if (c.known) {
				go(c.lp);
				c.lq.premultiply(dq);
			}
		}
		for (const b of this.balls)
			if (b.known) {
				go(b.la);
				go(b.le);
			}
	}

	backOut(o, ex, ey, ez, ll, dx, dy, dz, r) {
		const B = this.spine;
		const de = (B.x * ex + B.y * ey + B.z * ez) / ll;
		let sx = B.x - ex * de;
		let sy = B.y - ey * de;
		let sz = B.z - ez * de;
		const sl = dist3(sx, sy, sz);
		if (sl < 0.25) return 0;
		sx /= sl;
		sy /= sl;
		sz /= sl;
		const al = dx * sx + dy * sy + dz * sz;
		const k = clamp((al / r + 0.9) / 0.7) * clamp((sl - 0.25) / 0.25);
		if (k <= 0) return 0;
		const be = dx * dx + dy * dy + dz * dz - al * al;
		const d = Math.min(
			Math.max(0, Math.sqrt(Math.max(0, r * r - be)) - al),
			Math.max(0, r - Math.sqrt(dx * dx + dy * dy + dz * dz)) + 0.004,
		);
		o.set(sx * d, sy * d, sz * d);
		return k * k * (3 - 2 * k);
	} // how much of it counts: it slides over into the usual way, so nothing jumps
	// The ends of a scarf on a cape: carried forward by the front of the cape, never sideways
	carry(c) {
		const T = this.sheets;
		if (!T.inv) return;
		const p = (this.t6 ||= new V());
		p.copy(c.p).applyMatrix4(T.inv);
		let to = -9;
		for (const s of T.list) {
			if (!s.cape || s.fresh) continue;
			const { x, nrm, n } = s;
			for (let q = 0; q < n * 3; q += 3) {
				if (nrm[q + 2] < 0.1) continue;
				const d = dist3(x[q] - p.x, x[q + 1] - p.y);
				if (d < 0.13) to = Math.max(to, x[q + 2] + 0.016 - Math.max(0, d - 0.04) * 0.9);
			}
		}
		const go = to - p.z;
		if (go <= 0 || go > 0.11) return;
		p.z += go * 0.7 * clamp((0.11 - go) / 0.045);
		c.p.copy(p.applyMatrix4(T.mat));
	}
	// Where the floor is in the way, a tail or a long lock lies down along it, towards the back
	lie(want, y, len, c) {
		const low = this.floor + (c.tail ? c.th : 0.01) * c.s;
		const soft = 0.6;
		const on = Math.min(0.35, (low - y) / len);
		const near = soft - Math.abs(want.y - on);
		if (want.y - on >= soft) return;
		const up = clamp(Math.max(want.y, on) + (near > 0 ? (near * near) / (4 * soft) : 0), -1, 0.5);
		const lift = clamp((up - want.y) / 0.5);
		const B = this.back;
		let x = want.x + B.x * lift * 0.5;
		let z = want.z + B.z * lift * 0.5;
		let l = dist3(x, z);
		if (l < 1e-4) {
			x = B.x;
			z = B.z;
			l = 1;
		}
		const k = Math.sqrt(1 - up * up) / l;
		want.set(x * k, up, z * k);
	}
	// How much of a joint's own movement it simply goes along with: its share, more when the body is quick
	share(c, m, h) {
		const k = m / h / c.s;
		return 1 - Math.min(1, (1 - c.carry) * this.amount) * (k > QUICK ? QUICK / k : 1);
	}
	reset() {
		this.av.shape?.still();
		rested(this);
		for (const c of this.chains) {
			c.p = null;
			c.known = false;
			c.v.set(0, 0, 0);
		}
		for (const s of this.balls) s.known = false;
		this.was = null;
		this.r0 = null;
		this.sheets.reset();
	}
	step(dt) {
		pace();
		if (!(dt > 0)) return;
		const root = this.av.root;
		const o = this.t1.setFromMatrixPosition(root.matrixWorld);
		if ((this.was && this.was.distanceTo(o) > 0.6) || dt > 0.3) this.reset();
		(this.was ||= new V()).copy(o);
		this.sheetLevel = this.still ? 0 : Math.min(PHYS.level, PHYS.auto, this.lod);
		if (this.still) {
			this.sheets.step(dt, this);
			this.av.shape?.still();
			rested(this);
			for (const c of this.chains) c.b.quaternion.copy(c.rest);
			return;
		}
		for (const c of this.chains) if (c.drive) c.drive(c, this.av, dt, this.amount ?? 1); // e.g. wings that shut out of the arm's way
		this.along(dt);
		const real = dt;
		dt = Math.min(dt, 0.066);
		const E = root.matrixWorld.elements;
		const l1 = dist3(E[0], E[1], E[2]) || 1;
		this.floor = E[13];
		(this.xx ||= new V()).set(E[0] / l1, E[1] / l1, E[2] / l1);
		(this.back ||= new V()).set(-E[8] / l1, 0, -E[10] / l1);
		{
			const C = this.av.bones[H('C_UpperChest')].matrixWorld.elements;
			(this.spine ||= new V()).set(-C[8], -C[9], -C[10]).normalize();
		}

		for (const s of this.balls) {
			s.na.copy(s.a).applyMatrix4(s.b.matrixWorld);
			s.ne.copy(s.e).applyMatrix4(s.b.matrixWorld);
			if (!s.known) {
				s.la.copy(s.na);
				s.le.copy(s.ne);
				s.known = true;
			}
		}
		this.run(this.first, dt);
		for (const c of this.tails) {
			const k = c.cap;
			if (k.known) {
				k.A0.copy(k.A);
				k.E0.copy(k.E);
			}
			k.A.copy(c.wp);
			k.E.copy(c.p || c.wp);
			if (!k.known) {
				k.A0.copy(k.A);
				k.E0.copy(k.E);
				k.known = true;
			}
		}
		this.sheets.step(real, this);
		this.cloth(dt);
		this.run(this.last, dt);
		if (this.runs?.length) {
			const sh = shapeOf(this.av);
			sh.update((this.no = (this.no || 0) + 1));
			flow(this, dt);
		}
		this.clock += dt;
		for (const s of this.balls) {
			s.la.copy(s.na);
			s.le.copy(s.ne);
		}
	}
	run(list, dt) {
		if (!list.length) return;
		const n = Math.max(1, Math.ceil(dt * 119));
		const h = dt / n;
		const a = this.t1;
		const want = this.t2;
		const d = this.t3;
		const t4 = this.t4;
		const pq = this.q1;
		const q = this.q2;
		for (const c of list) {
			if (c.up) continue;
			c.b.parent.matrixWorld.decompose(c.np, c.nq, d);
			c.s = d.x;
			if (!c.known) {
				c.lp.copy(c.np);
				c.lq.copy(c.nq);
				c.known = true;
			}
		}
		for (let i = 0; i < n; i++) {
			const last = i === n - 1;
			const T = this.clock + h * (i + 1);
			const f = (i + 1) / n;
			for (const s of this.balls) {
				s.wa.lerpVectors(s.la, s.na, f);
				s.we.lerpVectors(s.le, s.ne, f);
			}
			for (const c of list) {
				const u = c.up;
				if (u) {
					c.s = u.s;
					pq.copy(u.wq);
					a.copy(c.b.position).multiplyScalar(c.s).applyQuaternion(pq).add(u.wp);
				} else {
					pq.slerpQuaternions(c.lq, c.nq, f);
					a.copy(c.b.position)
						.multiplyScalar(c.s)
						.applyQuaternion(pq)
						.add(t4.lerpVectors(c.lp, c.np, f));
				}
				const len = c.len * c.s;
				want.copy(c.dir).applyQuaternion(c.rest);
				this.t5.copy(want).applyQuaternion(pq);
				if (c.tail && this.wag.a) {
					const w =
						Math.sin(T * Math.PI * 2 * this.wag.f - c.depth * 0.75) *
						this.wag.a *
						c.wag *
						(0.22 + c.depth * 0.11);
					want.applyAxisAngle(UP, w);
				}
				want.applyQuaternion(pq);
				this.hang(want, pq, c.wt * this.amount);
				if (c.tail || c.hair) this.lie(want, a.y, len, c);
				const x0 = a.x + want.x * len;
				const y0 = a.y + want.y * len;
				const z0 = a.z + want.z * len;
				if (!c.p) {
					c.p = new V(x0, y0, z0);
					c.v.set(0, 0, 0);
					c.tp.copy(c.p);
				}
				const mx = x0 - c.tp.x;
				const my = y0 - c.tp.y;
				const mz = z0 - c.tp.z;
				c.tp.set(x0, y0, z0);
				const cr = this.share(c, dist3(mx, my, mz), h);
				c.p.x += mx * cr;
				c.p.y += my * cr;
				c.p.z += mz * cr; // part of the body's own movement is simply shared
				const px = c.p.x;
				const py = c.p.y;
				const pz = c.p.z;
				const bend =
					Math.acos(
						clamp(
							((px - a.x) * want.x + (py - a.y) * want.y + (pz - a.z) * want.z) /
								(dist3(px - a.x, py - a.y, pz - a.z) || 1),
							-1,
							1,
						),
					) / c.wide;
				const firm = 1 + c.firm * Math.min(bend, 1.4) ** 2;
				const k = c.w * c.w * firm;
				const z = 2 * c.z * c.w * Math.sqrt(firm) * h;
				const fo = (z * c.follow * (1 - cr)) / h;
				const iz = 1 / (1 + z + k * h * h);
				const am = this.amount;
				const air = Math.sin(T * 1.3 + a.x * 9 + a.y * 5) * 0.5 + Math.sin(T * 2.9 + a.y * 13) * 0.3; // stiffer the further it bends, so it never hits a wall
				c.v.x = (c.v.x + (k * (x0 - px) + air * 0.12 * am) * h + fo * mx) * iz;
				c.v.y = (c.v.y + (k * (y0 - py) - c.g) * h + fo * my) * iz;
				c.v.z = (c.v.z + (k * (z0 - pz) + air * 0.08 * am) * h + fo * mz) * iz;
				const v0 = c.v.length();
				c.p.addScaledVector(c.v, h); // solved for the end of the step, so no frame length can make it shake
				for (const [s, r2] of c.hit) {
					const x = s.we.x - s.wa.x;
					const y = s.we.y - s.wa.y;
					const w = s.we.z - s.wa.z;
					const L = x * x + y * y + w * w || 1;
					const t = clamp(((c.p.x - s.wa.x) * x + (c.p.y - s.wa.y) * y + (c.p.z - s.wa.z) * w) / L);
					const dx = c.p.x - s.wa.x - x * t;
					const dy = c.p.y - s.wa.y - y * t;
					const dz = c.p.z - s.wa.z - w * t;
					const l = dist3(dx, dy, dz);
					const r3 = c.hair && l < r2 * c.s ? easeIn(s, r2 * c.s, x0, y0, z0, len) : r2 * c.s;
					if (l < r3 && l > 1e-5) {
						const m = (r3 - l) / l;
						const o = (this.out ||= new V());
						const k2 = c.behind ? this.backOut(o, x, y, w, L, dx, dy, dz, r3) : 0;
						c.p.x += dx * m * (1 - k2) + o.x * k2;
						c.p.y += dy * m * (1 - k2) + o.y * k2;
						c.p.z += dz * m * (1 - k2) + o.z * k2;
					}
				}
				if (c.meets?.length) this.apart(c, f);
				if (c.hair) this.sheets.lift(c);
				{
					const lowest = this.floor + (c.tail ? c.th * 0.8 : 0.008) * c.s;
					if (c.p.y < lowest) c.p.y = lowest;
				}
				d.copy(c.p).sub(a);
				if (d.lengthSq() < 1e-10) d.copy(want);
				d.normalize();
				const cs = d.dot(want);
				if (cs < c.max) {
					d.addScaledVector(want, -cs);
					if (d.lengthSq() < 1e-8) d.set(want.y, -want.x, 0);
					d.normalize()
						.multiplyScalar(Math.sqrt(1 - c.max * c.max))
						.addScaledVector(want, c.max);
				}
				c.p.copy(a).addScaledVector(d, len);
				c.v.set((c.p.x - px) / h, (c.p.y - py) / h, (c.p.z - pz) / h);
				const sp = c.v.length();
				const tp = Math.min(TOP, Math.max(0.35, v0)) * c.s;
				if (sp > tp) c.v.multiplyScalar(tp / sp);
				if (!(sp >= 0)) {
					c.p = null;
					c.v.set(0, 0, 0);
					d.copy(want);
				}
				c.wp.copy(a);
				c.wq.setFromUnitVectors(this.t5, d).multiply(pq).multiply(c.rest);
				if (last) {
					c.b.quaternion.copy(q.copy(pq).invert()).multiply(c.wq).normalize();
					c.b.updateWorldMatrix(false, false);
				}
			}
		}
		for (const c of list)
			if (!c.up) {
				c.lp.copy(c.np);
				c.lq.copy(c.nq);
			}
	}
	// Loose cloth: one step a frame
	cloth(dt) {
		const L = this.lite;
		const lod = Math.min(PHYS.level, PHYS.auto, this.lod);
		if (!L.length) return;
		if (lod <= 0) {
			if (!this.asleep)
				for (const c of L) {
					c.b.quaternion.copy(c.rest);
					c.p = null;
				}
			this.asleep = true;
			return;
		}
		this.asleep = false;
		this.owed += dt;
		if (lod < 1 && (this.beat ^= 1)) return;
		const h = Math.min(this.owed, 0.066);
		this.owed = 0;
		const T = (this.clothT = (this.clothT || 0) + h);
		const v3 = this.t3;
		const a = this.t1;
		const nw = this.t4;
		const d = this.t5;
		const want = this.t2;
		const q = this.q2;
		for (const [b, o] of this.held) {
			b.matrixWorld.decompose(o.p, o.q, v3);
			o.s = v3.x;
		}
		if (this.touch)
			for (const s of this.balls) {
				s.wa.copy(s.a).applyMatrix4(s.b.matrixWorld);
				s.we.copy(s.e).applyMatrix4(s.b.matrixWorld);
			}
		for (const c of L) {
			const u = c.up;
			const P = u ? u.wp : c.held.p;
			const pq = u ? u.wq : c.held.q;
			const sc = (c.s = u ? u.s : c.held.s);
			const len = c.len * sc;
			a.copy(c.b.position).multiplyScalar(sc).applyQuaternion(pq).add(P);
			want.copy(c.d0).applyQuaternion(pq);
			this.hang(want, pq, c.wt * this.amount);
			const x0 = a.x + want.x * len;
			const y0 = a.y + want.y * len;
			const z0 = a.z + want.z * len;
			if (!c.p) {
				c.p = new V(x0, y0, z0);
				c.v.set(0, 0, 0);
				c.tp.copy(c.p);
			}
			const p = c.p;
			const v = c.v;
			const mx = x0 - c.tp.x;
			const my = y0 - c.tp.y;
			const mz = z0 - c.tp.z;
			c.tp.set(x0, y0, z0);
			const cr = this.share(c, dist3(mx, my, mz), h);
			p.x += mx * cr;
			p.y += my * cr;
			p.z += mz * cr;
			const px = p.x;
			const py = p.y;
			const pz = p.z;
			const bend = Math.min(1.4, dist3(px - x0, py - y0, pz - z0) / len / c.wide);
			const firm = 1 + c.firm * bend * bend;
			const k = c.w * c.w * firm;
			const z = 2 * c.z * c.w * Math.sqrt(firm) * h;
			const fo = (z * c.follow * (1 - cr)) / h;
			const iz = 1 / (1 + z + k * h * h);
			const am = this.amount;
			const pull = c.w * c.w * len * am;
			const i = a.x * 7 + a.y * 5;
			const br = pull * 0.016 * c.wide;
			let fx = Math.sin(T * 1.25 + i) * br;
			let fy = -pull * c.sag;
			let fz = Math.sin(T * 1.7 + i * 1.3) * br * 0.8;
			if (c.wall) {
				nw.copy(c.wall.n).applyQuaternion(pq);
				if (c.flare) {
					const f = pull * c.flare * c.wide * clamp(((-my / h) * 0.55) / sc, -0.35, 1.3);
					fx += nw.x * f;
					fy += nw.y * f + Math.max(0, f) * 0.35;
					fz += nw.z * f;
				}
			}
			v.x = (v.x + (k * (x0 - px) + fx) * h + fo * mx) * iz;
			v.y = (v.y + (k * (y0 - py) + fy) * h + fo * my) * iz;
			v.z = (v.z + (k * (z0 - pz) + fz) * h + fo * mz) * iz;
			const v0 = v.length();
			p.x += v.x * h;
			p.y += v.y * h;
			p.z += v.z * h;
			for (const [s, r2] of c.hit) {
				const x = s.we.x - s.wa.x;
				const y = s.we.y - s.wa.y;
				const w = s.we.z - s.wa.z;
				const t = clamp(
					((p.x - s.wa.x) * x + (p.y - s.wa.y) * y + (p.z - s.wa.z) * w) / (x * x + y * y + w * w || 1),
				);
				const dx = p.x - s.wa.x - x * t;
				const dy = p.y - s.wa.y - y * t;
				const dz = p.z - s.wa.z - w * t;
				const l = dist3(dx, dy, dz);
				const r3 = c.hair && l < r2 * sc ? easeIn(s, r2 * sc, x0, y0, z0, len) : r2 * sc;
				if (l < r3 && l > 1e-5) {
					const m = (r3 - l) / l;
					p.x += dx * m;
					p.y += dy * m;
					p.z += dz * m;
				}
			}
			if (c.meets?.length) this.apart(c, 1);
			if (c.lies) this.carry(c);
			if (c.wall) {
				const s = (p.x - x0) * nw.x + (p.y - y0) * nw.y + (p.z - z0) * nw.z;
				const r = -c.wall.room * sc;
				if (s < r) {
					p.x += nw.x * (r - s);
					p.y += nw.y * (r - s);
					p.z += nw.z * (r - s);
				}
			}
			d.set(p.x - a.x, p.y - a.y, p.z - a.z);
			if (d.lengthSq() < 1e-12) d.copy(want);
			d.normalize();
			const cs = d.dot(want);
			if (cs < c.max) {
				d.addScaledVector(want, -cs);
				if (d.lengthSq() < 1e-8) d.set(want.y, -want.x, 0);
				d.normalize()
					.multiplyScalar(Math.sqrt(1 - c.max * c.max))
					.addScaledVector(want, c.max);
			}
			p.copy(a).addScaledVector(d, len);
			v.set((p.x - px) / h, (p.y - py) / h, (p.z - pz) / h);
			const sp = v.length();
			const tp = Math.min(TOP, Math.max(0.35, v0)) * sc;
			if (sp > tp) v.multiplyScalar(tp / sp);
			if (!(sp >= 0)) {
				c.p = null;
				v.set(0, 0, 0);
				d.copy(want);
			}
			c.wp.copy(a);
			c.wq.setFromUnitVectors(want, d).multiply(pq).multiply(c.rest);
			c.b.quaternion.copy(q.copy(pq).invert()).multiply(c.wq).normalize();
			c.b.updateWorldMatrix(false, false);
		}
	}
}

const easeIn = (s, r, x0, y0, z0, len) => {
	const x = s.we.x - s.wa.x;
	const y = s.we.y - s.wa.y;
	const w = s.we.z - s.wa.z;
	const t = clamp(((x0 - s.wa.x) * x + (y0 - s.wa.y) * y + (z0 - s.wa.z) * w) / (x * x + y * y + w * w || 1));
	return Math.min(r, dist3(x0 - s.wa.x - x * t, y0 - s.wa.y - y * t, z0 - s.wa.z - w * t) + len * 0.17);
};
const wallOf = w => (w ? { n: new V(...w[0]).normalize(), room: w[1] } : null);

function ride(b, kind) {
	let leg = false;
	for (let p = b.parent; p; p = p.parent)
		if (/_(Upper|Lower)Leg$|_Foot$/.test(p.name)) {
			leg = true;
			break;
		}
	const w = Math.max(0.05, kind[4]);
	const tail = kind === KINDS[0];
	const stiff = kind === KINDS[4];
	return leg && stiff
		? { carry: 0.72, follow: 1, firm: 3, wide: w }
		: tail
			? { carry: 0.35, follow: 0.8, firm: 2.2, wide: w }
			: stiff
				? { carry: 0.5, follow: 0.9, firm: 3, wide: w }
				: { carry: 0.5, follow: 0.7, firm: 1.6, wide: w };
}
const UP = new V(0, 1, 0);
