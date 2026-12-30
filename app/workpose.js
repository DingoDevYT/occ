import * as THREE from 'three';
const ARMS = 35;
const CLOSE = 26;
const FEET = 4.5;
const RAD = Math.PI / 180;
const users = new Set();
const Q = () => new THREE.Quaternion();
const V = () => new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
// how far a joint is turned from the pose the figure was built in, in degrees
const turned = (n, arms) => {
	const m = /^J_Bip_([LR])_(UpperArm|UpperLeg|Foot)$/.exec(n);
	if (!m) return 0;
	const s = m[1] === 'L' ? 1 : -1;
	return m[2] === 'UpperArm' ? -s * (90 - arms) : m[2] === 'UpperLeg' ? s * FEET : -s * FEET;
};
// the joints as the pose wants them, relative to what carries them
function armsOf(hero, at) {
	const av = hero.av;
	const skin = av.list.filter(p => p.key === 'body' && p.sw);
	if (!av.list.some(p => p.key === 'cape') || !skin.length) return ARMS;
	const N = ['UpperArm', 'LowerArm', 'Hand', 'Middle3'].map(n => at('J_Bip_L_' + n));
	if (N.some(p => !p)) return ARMS;
	const [a, e, h, t] = N;
	const arm = av.skel.bones.map(b =>
		/_[LR]_(Shoulder|UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(b.name),
	);
	const wide = new Map();
	for (const body of skin)
		for (let v = 0; v < body.n; v++) {
			let w = 0;
			for (let j = v * 4; j < v * 4 + 4; j++) if (arm[body.si[j]]) w += body.sw[j];
			if (w > 0.3 || Math.abs(body.pos[v * 3 + 2] - h.z) > 0.07) continue;
			const y = Math.round(body.pos[v * 3 + 1] * 50);
			const x = body.pos[v * 3];
			if (x > (wide.get(y) || 0)) wide.set(y, x);
		}
	const clear = d => {
		const c = Math.cos((d - 90) * RAD);
		const s = Math.sin((d - 90) * RAD);
		for (const [p, q, r] of [
			[e, h, 0.045],
			[h, t, 0.035],
		])
			for (let k = 0; k <= 4; k++) {
				const x = p.x + ((q.x - p.x) * k) / 4 - a.x;
				const y = p.y + ((q.y - p.y) * k) / 4 - a.y;
				const X = a.x + x * c - y * s;
				const Y = Math.round((a.y + x * s + y * c) * 50);
				if (X - r < Math.max(wide.get(Y - 1) || 0, wide.get(Y) || 0, wide.get(Y + 1) || 0)) return false;
			}
		return true;
	};
	for (let d = CLOSE; d < ARMS; d++) if (clear(d)) return d;
	return ARMS;
}
function wanted(hero) {
	const sk = hero.av.skel;
	const W = new Map(sk.bones.map((b, i) => [b, sk.boneInverses[i].clone().invert()]));
	const L = [];
	const arms = armsOf(hero, n => {
		const b = sk.bones.find(b => b.name === n);
		return b && V().setFromMatrixPosition(W.get(b));
	});
	hero.workArms = arms;
	for (const b of sk.bones) {
		if (!/^J_Bip_/.test(b.name)) continue;
		const p = V();
		const q = Q();
		const up = Q();
		W.get(b).decompose(p, q, V());
		if (W.has(b.parent)) W.get(b.parent).decompose(V(), up, V());
		const a = turned(b.name, arms);
		const t = a
			? Q()
					.setFromAxisAngle(Z, a * RAD)
					.multiply(q)
			: q;
		L.push({ b, q: up.invert().multiply(t), at: b.name === 'J_Bip_C_Hips' ? p : null });
	}
	return L;
}
let share = 0; // 0: the figure moves as always, 1: it stands in the working pose
const STRAIGHT = new THREE.Quaternion(); // the eyes look straight ahead too, wherever the camera is
export function hold(hero, dt) {
	const to = users.size ? 1 : 0;
	share += (to - share) * (1 - Math.exp(-dt * 13));
	if (Math.abs(to - share) < 0.004) share = to;
	if (!share) return;
	const L = (hero.work ||= wanted(hero));
	const k = share * share * (3 - 2 * share);
	for (const { b, q, at } of L) {
		b.quaternion.slerp(q, k);
		if (at) b.position.lerp(at, k);
	}
	for (const n of ['L', 'R']) hero.av.bones['J_Adj_' + n + '_FaceEye']?.quaternion.slerp(STRAIGHT, k);
}
export const workPose = {
	on: n => {
		users.add(n);
	},
	off: n => {
		users.delete(n);
	},
	now() {
		if (users.size) share = 1;
	},
	get active() {
		return users.size > 0;
	},
	get share() {
		return share;
	},
};
