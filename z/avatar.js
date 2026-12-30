// Builds one character out of parts taken from different models
import { each, outside } from './holes.js';
import * as THREE from 'three';
import { swayParts } from './sway.js';
import { drape } from './hull.js';
import { walk, inLine, breathe } from './memo.js';
export const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
	x = clamp((x - a) / (b - a));
	return x * x * (3 - 2 * x);
};
export const bump = (x, c, w) => {
	const d = (x - c) / w;
	return Math.exp(-d * d);
};
const JOINT = {};
export const H = n => JOINT[n] || (JOINT[n] = 'J_Bip_' + n);
export const HUM = /^J_(Bip|Adj)_/;
export const ctx = { bodies: new WeakMap(), list: null };
export const BASE = { url: 'assets/', ext: '.bin' };

export const bytes = async u => {
	const r = await fetch(u.replace(/\.bin$/, '.b64.json'));
	if (!r.ok) throw new Error('Could not load ' + u);
	const t = (await r.json()).b;
	if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t).buffer;
	const s = atob(t);
	const o = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
	return o.buffer;
};
const src = {};
let man = null;
// One source model, unpacked: joints in rest pose and every surface as plain arrays, facing +Z
export function source(name, base) {
	return (src[name] ||= (base ? original(name, base) : packed(name)).catch(e => {
		delete src[name];
		throw e;
	}));
}
const texs = {};
const tex = (key, buf, [at, len]) =>
	(texs[key + at] ||= new Promise((ok, no) => {
		const url = URL.createObjectURL(new Blob([new Uint8Array(buf, at, len)], { type: 'image/webp' }));
		new THREE.TextureLoader().load(
			url,
			t => {
				URL.revokeObjectURL(url);
				t.flipY = false;
				t.colorSpace = THREE.SRGBColorSpace;
				t.wrapS = t.wrapT = THREE.RepeatWrapping;
				t.anisotropy = 4;
				ok(t);
			},
			undefined,
			no,
		);
	}));
async function packed(name) {
	man ||= fetch(BASE.url + 'models.json')
		.then(r => r.json())
		.catch(e => {
			man = null;
			throw e;
		});
	const [all, b] = await Promise.all([man, bytes(BASE.url + name + BASE.ext)]);
	const M = all[name];
	const un = ([o, n, lo, hi]) => {
		const a = new Uint16Array(b, o, n);
		const s = lo.length;
		const r = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			const c = i % s;
			r[i] = lo[c] + (a[i] / 65535) * (hi[c] - lo[c]);
		}
		return r;
	};
	const prims = await Promise.all(
		M.prims.map(async p => {
			const nor = Float32Array.from(new Int8Array(b, p.nor[0], p.nor[1]), v => v / 127);
			return {
				name: p.name,
				alpha: p.alpha,
				n: p.n,
				bones: p.bones,
				map: p.map ? await tex(name, b, p.map) : null,
				pos: un(p.pos),
				nor,
				uv: un(p.uv),
				si: Uint16Array.from(new Uint8Array(b, p.si[0], p.si[1])),
				sw: Float32Array.from(new Uint8Array(b, p.sw[0], p.sw[1]), v => v / 255),
				idx: Array.from(
					p.wide ? new Uint32Array(b, p.idx[0], p.idx[1]) : new Uint16Array(b, p.idx[0], p.idx[1]),
				),
				morphs: p.morphs.map(m => {
					const d = new Float32Array(p.n * 3);
					if (!m) return d;
					const ix = new Uint16Array(b, m[0][0], m[0][1]);
					const v = new Int16Array(b, m[1][0], m[1][1]);
					for (let i = 0; i < ix.length; i++)
						for (let c = 0; c < 3; c++) d[ix[i] * 3 + c] = (v[i * 3 + c] / 32767) * m[2];
					return d;
				}),
			};
		}),
	);
	return { name, J: M.J, par: M.par, names: M.names, spring: M.spring, tint: M.tint, prims };
}
async function original(name, base) {
	const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
	const g = await new GLTFLoader().loadAsync(base + name + '.vrm');
	const J = {};
	const par = {};
	const prims = [];
	const info = g.parser.json;
	const X = info.extensions.VRM;
	g.scene.updateMatrixWorld(true);
	const v = new V3();
	g.scene.traverse(b => {
		if (b.isBone) {
			v.setFromMatrixPosition(b.matrixWorld);
			J[b.name] = [-v.x, v.y, -v.z];
			par[b.name] = b.parent?.isBone ? b.parent.name : null;
		}
	});
	g.scene.traverse(m => {
		if (!m.isSkinnedMesh) return;
		const a = m.geometry.attributes;
		const n = a.position.count;
		const pos = new Float32Array(n * 3);
		const nor = new Float32Array(n * 3);
		const M = m.matrixWorld;
		const N = new THREE.Matrix3().getNormalMatrix(M);
		for (let i = 0; i < n; i++) {
			v.fromBufferAttribute(a.position, i).applyMatrix4(M);
			pos.set([-v.x, v.y, -v.z], i * 3);
			v.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize();
			nor.set([-v.x, v.y, -v.z], i * 3);
		}
		const morphs = (m.geometry.morphAttributes.position || []).map(t => {
			const d = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) d.set([-t.getX(i), t.getY(i), -t.getZ(i)], i * 3);
			return d;
		});
		prims.push({
			name: m.material.name,
			map: m.material.map,
			alpha: m.material.transparent ? 'BLEND' : m.material.alphaTest ? 'MASK' : 'OPAQUE',
			n,
			pos,
			nor,
			uv: a.uv.array.slice(),
			idx: Array.from(m.geometry.index.array),
			si: a.skinIndex.array.slice(),
			sw: a.skinWeight.array.slice(),
			bones: m.skeleton.bones.map(b => b.name),
			morphs,
			mesh: m.parent?.name || m.name,
		});
	});
	// compact each surface to the points it really uses
	for (const p of prims) {
		const map = new Map();
		const use = [];
		p.idx = p.idx.map(i => {
			let k = map.get(i);
			if (k === undefined) {
				k = use.length;
				map.set(i, k);
				use.push(i);
			}
			return k;
		});
		const pick = (a, s) => {
			const o = new a.constructor(use.length * s);
			use.forEach((i, k) => {
				for (let c = 0; c < s; c++) o[k * s + c] = a[i * s + c];
			});
			return o;
		};
		p.pos = pick(p.pos, 3);
		p.nor = pick(p.nor, 3);
		p.uv = pick(p.uv, 2);
		p.si = pick(p.si, 4);
		p.sw = pick(p.sw, 4);
		p.morphs = p.morphs.map(d => pick(d, 3));
		p.n = use.length;
	}
	const names =
		info.meshes.find(m => /Face/.test(m.name)).primitives[0].extras?.targetNames ||
		info.meshes.find(m => /Face/.test(m.name)).extras?.targetNames ||
		[];
	const spring = X.secondaryAnimation.boneGroups.map(q => ({
		stiff: q.stiffiness,
		drag: q.dragForce,
		grav: q.gravityPower,
		r: q.hitRadius,
		bones: q.bones.map(i => info.nodes[i].name),
		what: q.comment,
	}));
	const groups = Object.fromEntries(
		X.blendShapeMaster.blendShapeGroups.map(q => [q.name, q.binds.map(b => [b.index, b.weight / 100])]),
	);
	const tint = Object.fromEntries(X.materialProperties.map(q => [q.name, q.vectorProperties?._Color]));
	return { name, J, par, prims, names, spring, groups, tint };
}

const MASC = [
	[1.12, 0, 0, 0, 0, 0],
	[1.03, 0.0, 0.003, 0.009, 0.005, 0],
	[0.927, 0.002, 0.006, 0.009, 0.004, 0.001],
	[0.826, 0.006, 0.01, 0.012, 0.006, 0.003],
	[0.745, 0.006, 0.01, 0.013, 0.008, 0.004],
	[0.665, 0.0, 0.006, 0.012, 0.005, 0.006],
	[0.585, -0.012, -0.007, 0.0, 0.002, 0.01],
	[0.524, -0.017, -0.012, -0.005, 0.003, 0.014],
	[0.474, -0.017, -0.013, -0.003, 0.005, 0.016],
	[0.373, -0.017, -0.014, -0.001, 0.004, 0.009],
	[0.222, -0.012, -0.009, -0.002, -0.003, 0.001],
	[0.08, 0, 0, 0, 0, -0.003],
	[-0.2, 0, 0, 0, 0, 0],
];
function masc(v, a) {
	let i = 0;
	while (i < MASC.length - 2 && v < MASC[i + 1][0]) i++;
	const A = MASC[i];
	const B = MASC[i + 1];
	const t0 = clamp((A[0] - v) / (A[0] - B[0]));
	const t = t0 * t0 * (3 - 2 * t0);
	const X = [0, 0.04, 0.08, 0.11, 0.15];
	const row = R => {
		let j = 0;
		while (j < 3 && a > X[j + 1]) j++;
		const u = clamp((a - X[j]) / (X[j + 1] - X[j]));
		const s = u * u * (3 - 2 * u);
		const q = k => (k > 3 ? 0 : R[k + 1]);
		return lerp(q(j), q(j + 1), s);
	};
	return [lerp(row(A), row(B), t), lerp(A[5], B[5], t)];
}
// Body shape
const PLANE = [
	[-0.03, 0],
	[0.01, 0.005],
	[0.04, 0.009],
	[0.07, 0.002],
	[0.1, -0.007],
	[0.13, -0.013],
	[0.16, -0.01],
	[0.19, -0.003],
	[0.23, 0],
];
const plane = d => {
	if (d <= PLANE[0][0] || d >= PLANE[8][0]) return 0;
	let i = 0;
	while (d > PLANE[i + 1][0]) i++;
	const P = PLANE;
	const g = j => (j < 1 || j > 7 ? 0 : (P[j + 1][1] - P[j - 1][1]) / (P[j + 1][0] - P[j - 1][0]));
	const w = P[i + 1][0] - P[i][0];
	const t = (d - P[i][0]) / w;
	const u = t * t;
	const v = u * t;
	return (
		P[i][1] * (2 * v - 3 * u + 1) +
		P[i + 1][1] * (3 * u - 2 * v) +
		w * (g(i) * (v - 2 * u + t) + g(i + 1) * (v - u))
	);
}; // runs through the points without stopping at them, or hard plates show ripples

export function shaper(J, s = {}) {
	if (s.R) {
		const { R, ...L } = s;
		const A = shaper(J, L);
		const B = shaper(J, { ...L, ...R });
		return (p, kind, w) => {
			const x = p[0];
			if (x > 0.02) return A(p, kind, w);
			if (x < -0.02) return B(p, kind, w);
			const a = A(p, kind, w);
			const b = B(p, kind, w);
			const t = smooth(-0.02, 0.02, x);
			return a.map((v, i) => lerp(b[i], v, t));
		};
	}
	const grow = (v, k, lo = 0.22) => Math.max(lo, 1 + v * k); // a factor that never turns a part inside out
	const g = (k, d = 0) => s[k] ?? d;
	const j = n => J[H(n)];
	const hip = j('L_UpperLeg');
	const knee = j('L_LowerLeg');
	const ank = j('L_Foot');
	const sh = j('L_UpperArm');
	const wr = j('L_Hand');
	const neck = j('C_Neck');
	const head = j('C_Head');
	const spine = j('C_Spine');
	const chest = j('C_UpperChest');
	const kL = grow(g('legs'), 0.22);
	const kT = grow(g('torso'), 0.16);
	const kA = grow(g('arms'), 0.16);
	const kH = grow(g('head'), 0.22);
	const kW = kH * (1 + g('headWide') + Math.max(0, g('bulk')) * 0.1);
	const kHand = grow(g('hands'), 0.35);
	const kF = grow(g('feet'), 0.35);
	const y0 = hip[1];
	const elb = j('L_LowerArm');
	const kUp = kL * grow(g('upleg'), 0.25);
	const kLo = kL * grow(g('loleg'), 0.25);
	const kNk = grow(g('necklen'), 0.55);
	const kUA = kA * grow(g('uparm'), 0.25);
	const kLA = kA * grow(g('loarm'), 0.25);
	const Y0 = knee[1] * kLo + (y0 - knee[1]) * kUp;
	const wideT = grow(g('trunk'), 0.22);
	const deepT = grow(g('depth'), 0.22);
	const Y = y =>
		(y < knee[1]
			? y * kLo
			: y < y0
				? knee[1] * kLo + (y - knee[1]) * kUp
				: Y0 + (y - y0) * (y < neck[1] ? kT : 1) + (y >= neck[1] ? (neck[1] - y0) * (kT - 1) : 0)) +
		(y > neck[1] ? (Math.min(y, head[1]) - neck[1]) * (kNk - 1) : 0);
	const along = a => (a < elb[0] ? (a - sh[0]) * kUA : (elb[0] - sh[0]) * kUA + (a - elb[0]) * kLA);
	const _cr = Math.max(-2.5, g('crown')) * 0.2;
	const eyeL = head[1] + 0.062;
	const crownY = y => {
		if (!_cr || y <= eyeL) return y;
		const d = y - eyeL;
		return y + ((d * d) / (d + 0.022)) * _cr;
	}; // the head above the eyes, higher or lower: face, hair, ears and hats alike
	const man = smooth(0.116, 0.136, sh[0]);
	const hc = [0, Y(head[1]), head[2]];
	const bulk = clamp(g('bulk'), -0.9, 4);
	const more = k => {
		const v = Math.max(0, g(k));
		return v > 1 ? 2 * v - 1 : v * v;
	};
	const big = Math.max(0, g('belly')) * 0.5 + more('belly') * 0.45 + bulk * 0.95;
	const top = 1.15 + Math.max(0, g('belly') - 1) * 0.55 + Math.max(0, bulk - 1.3) * 0.35;
	const tum = big > 0 ? top * (1 - Math.exp(-big / top)) : big;
	const dome = y => {
		const t = (y - spine[1] + 0.03) / (y > spine[1] - 0.03 ? 0.225 : 0.15);
		const q = 1 - t * t;
		return q > 0 ? tum * q ** 0.8 * smooth(0, 0.22, q) : 0;
	};
	const _rise = g('rise');
	const _heel = g('heel');
	const _shoulders = g('shoulders');
	const _waist = g('waist');
	const _hips = g('hips');
	const _chest = g('chest');
	const _flat = g('flat');
	const _belly = g('belly');
	const _masc = g('masc');
	const _thighs = g('thighs');
	const _calves = g('calves');
	const _biceps = g('biceps');
	const _forearms = g('forearms');
	const _neck = g('neck');
	const _neckX = Math.max(0, g('neckX'));
	const nkB = smooth(0, 0.3, Math.abs(bulk) + Math.abs(_neck));
	const _waist2 = more('waist');
	const _belly2 = more('belly');
	const _thighs2 = more('thighs');
	const bmp = (k, x, c, w) => (k ? bump(x, c, w) : 0);

	const pair = s.pair;
	const mean = pair && (pair[0][0] + pair[0][1] + pair[1][0] + pair[1][1]) / 2;
	const zBall = pair && j('L_ToeBase')[2];
	const lift = (x, y, z, wide) => {
		if (wide) return mean;
		const a = Math.abs(x);
		const one = ([h, r]) => {
			const foot = clamp((zBall - z) / (zBall - ank[2]), 0, 1.42);
			return (
				r + h * (a < 0.3 && y < ank[1] + 0.05 ? lerp(foot, 1, smooth(ank[1] - 0.015, ank[1] + 0.045, y)) : 1)
			);
		};
		const own = one(pair[x < 0 ? 1 : 0]);
		return lerp(own, mean, clamp((y - ank[1] - 0.05) / (hip[1] - 0.1 - ank[1] - 0.05)));
	};
	return (p, kind, wideCloth) => {
		let [x, y, z] = p;
		const S = x < 0 ? -1 : 1;
		const a = Math.abs(x);
		if (kind === 'hair' || kind === 'face')
			return [
				x * kW,
				hc[1] + (pair ? mean : _heel + _rise) + (crownY(y) - head[1]) * kH,
				head[2] + (z - head[2]) * kH,
			];
		// rim: how high the edge of the face hangs here, lowest under the chin
		const rim =
			head[1] -
			0.47 * (head[1] - neck[1]) +
			Math.max(0, 0.046 - z + head[2]) * 0.8 -
			(s.low || 0) * smooth(0, 0.03, z - head[2]);
		const hw =
			Math.max(
				smooth(neck[1] + 0.01, head[1] + 0.02, y),
				kind === 'skin' ? smooth(rim - 0.013, rim - 0.003, y) : 0,
			) * (a < sh[0] ? 1 : 0);
		let X = a;
		let Z = z;
		let W = y;
		const arm = smooth(sh[0] - 0.035, sh[0] + 0.03, a) * smooth(sh[1] - 0.22, sh[1] - 0.12, y);
		// torso
		const t = (1 - arm) * smooth(hip[1] - 0.2, hip[1] - 0.04, y) * (1 - hw);
		let wide = 1;
		let deep = 1;
		if (t > 0) {
			const all = smooth(hip[1] - 0.1, hip[1] + 0.02, y);
			wide =
				1 +
				_shoulders * 0.22 * smooth(spine[1], chest[1] + 0.04, y) +
				_waist * 0.24 * bmp(_waist, y, spine[1] + 0.02, 0.075) +
				_hips * 0.2 * bmp(_hips, y, hip[1] - 0.01, 0.1) +
				_chest * 0.14 * bmp(_chest, y, chest[1], 0.1) +
				_waist2 * 0.16 * bmp(_waist2, y, spine[1] + 0.02, 0.1) +
				_belly2 * 0.16 * bmp(_belly2, y, spine[1], 0.11) +
				(bulk
					? bulk *
						(0.46 * bump(y, spine[1] + 0.02, 0.18) +
							0.24 * bump(y, chest[1] + 0.02, 0.11) +
							0.46 * bump(y, hip[1] - 0.02, 0.13))
					: 0);
			deep =
				1 +
				_waist * 0.16 * bmp(_waist, y, spine[1] + 0.02, 0.08) +
				_hips * 0.14 * bmp(_hips, y, hip[1] - 0.01, 0.1) +
				_chest * lerp(0.16, 0.07, man) * (1 - 0.8 * _flat) * bump(y, chest[1] + man * 0.035, 0.1) +
				(_belly < 0 ? _belly * 0.5 * bmp(_belly, y, spine[1] - 0.01, 0.09) : 0) * smooth(-0.03, 0.03, z) +
				dome(y) * smooth(-0.03, 0.03, z) * (1 - 0.42 * man * smooth(sh[1] - 0.27, sh[1] - 0.1, y)) +
				(bulk
					? bulk *
						(0.34 * bump(y, spine[1] + 0.03, 0.22) +
							0.24 * (1 - 0.75 * man) * bump(y, chest[1], 0.13) +
							0.2 * bump(y, hip[1], 0.11))
					: 0);
			wide = Math.max(0.3, wide) * lerp(1, wideT, all);
			deep = Math.max(0.35, deep) * lerp(1, deepT, all);
		}
		const sx = sh[0] * grow(_shoulders, 0.22) * wideT + bulk * 0.034;
		X = lerp(X, X * wide, t);
		Z = lerp(Z, Z * deep, t);
		if (man && t > 0 && z > chest[2])
			Z +=
				man * t * plane(sh[1] - y) * smooth(0.005, 0.045, z - chest[2]) * (1 - 0.6 * smooth(0.085, 0.135, a));
		if (_masc && t > 0) {
			const [dz, dx] = masc((y - hip[1]) / (sh[1] - hip[1]), a);
			const k = _masc * t;
			Z += dz * k * smooth(0.005, 0.045, z - chest[2]);
			X += dx * k * Math.min(1.3, a / 0.11);
		}
		if (_flat && z > chest[2]) {
			const cz = chest[2];
			const b = bump(y, chest[1] - 0.035, 0.105) * smooth(0, 0.05, z - cz);
			Z -= t * _flat * b * Math.max(0, Z - cz - 0.062) * 0.75;
		}
		// legs: thickness about their own axis, feet about the ankle
		const lg = 1 - smooth(hip[1] - 0.16, hip[1] - 0.04, y);
		if (lg > 0 && !arm) {
			const f = Math.max(
				0.3,
				1 +
					(_thighs * 0.3 + _thighs2 * 0.12 + bulk * 0.6) * smooth(knee[1], hip[1] - 0.1, y) +
					Math.min(1.75, _calves) * 0.25 * bmp(_calves, y, knee[1] * 0.72, 0.16) +
					Math.max(0, _calves - 1.75) * 0.26 * smooth(knee[1] + 0.06, knee[1] - 0.08, y) +
					bulk * 0.44 * (1 - smooth(knee[1] + 0.02, hip[1] - 0.1, y)),
			);
			const cx = lerp(ank[0], hip[0], clamp((y - ank[1]) / (hip[1] - ank[1])));
			const cz = lerp(ank[2], hip[2], clamp((y - ank[1]) / (hip[1] - ank[1])));
			const ft = 1 - smooth(ank[1] - 0.005, ank[1] + 0.07, y);
			const out = (X, a) => {
				X = lerp(X, cx + (X - cx) * f, lg);
				if (X < a * 0.3) X = a * 0.3;
				return lerp(X + bulk * 0.046 * lg, ank[0] + bulk * 0.046 + (a - ank[0]) * (kF + bulk * 0.12), ft);
			};
			Z = lerp(Z, cz + (Z - cz) * f, lg);
			{
				const k2 = kF + bulk * 0.12;

				X =
					kind === 'span' && bulk > 0 && a < cx
						? lerp(out(X, a), (a / cx) * out(a > 1e-6 ? (X / a) * cx : cx, cx), smooth(0, 0.3, bulk))
						: out(X, a);
				Z = lerp(Z, ank[2] + ((z - ank[2]) * k2) / kF, ft);
			}
			Z = lerp(Z, ank[2] + (Z - ank[2]) * kF, ft);
		}
		// arms
		if (arm > 0) {
			const f = Math.max(
				0.3,
				1 +
					(_biceps * 0.35 + bulk * 0.72) * (1 - smooth(sh[0] + 0.1, wr[0] - 0.06, a)) +
					bulk * 0.5 * smooth(sh[0] + 0.1, wr[0] - 0.1, a) * (1 - smooth(wr[0] - 0.05, wr[0] - 0.005, a)) +
					Math.min(1.7, _forearms) * 0.3 * bmp(_forearms, a, lerp(sh[0], wr[0], 0.68), 0.1) +
					Math.max(0, _forearms - 1.7) *
						0.28 *
						smooth(elb[0] - 0.06, elb[0] + 0.07, a) *
						(1 - 0.55 * smooth(wr[0] - 0.07, wr[0] + 0.01, a)) +
					Math.max(0, _biceps - 1.68) * 0.22 * smooth(elb[0] + 0.09, elb[0] - 0.03, a),
			);
			const fy =
				man && bulk > 0 && y < sh[1]
					? 1 + (f - 1) * lerp(1, lerp(0.2, 1, smooth(sh[0] + 0.0, sh[0] + 0.07, a)), man)
					: f;
			let ax = sx + along(a);
			let ay = sh[1] + (y - sh[1]) * fy;
			let az = sh[2] + (z - sh[2]) * f;
			const hd = smooth(wr[0] - 0.03, wr[0] + 0.02, a);
			if (hd > 0) {
				const q = sx + along(wr[0]);
				ax = lerp(ax, q + (a - wr[0]) * kHand, hd);
				ay = lerp(ay, wr[1] + (y - wr[1]) * kHand, hd);
				az = lerp(az, wr[2] + (z - wr[2]) * kHand, hd);
			}
			X = lerp(X, ax, arm);
			W = lerp(W, ay, arm);
			Z = lerp(Z, az, arm);
		}
		let nk =
			(_neck + bulk * 3.2) *
			(a < sh[0] * 0.8 ? 1 : 0) *
			smooth(neck[1] - 0.055, neck[1] + 0.005, y) *
			(1 - smooth(head[1] - 0.012, head[1] + 0.022, y)) *
			(1 - smooth(lerp(0.05, 0.015, nkB), lerp(0.1, sh[0] * 0.8, nkB), a));
		if (_neckX)
			nk +=
				_neckX *
				(1.6 + 0.6 * Math.max(0, bulk)) *
				smooth(neck[1] - 0.055, neck[1] + 0.005, y) *
				(1 - smooth(head[1] - 0.012, head[1] + 0.022, y)) *
				(1 - smooth(0.015, sh[0] * 0.98, a));
		if (nk < 0 && kind === 'skin') nk *= 1 - smooth(rim - 0.034, rim - 0.004, y);
		if (nk) {
			X *= Math.max(0.45, 1 + nk * 0.2);
			Z = neck[2] + (Z - neck[2]) * Math.max(0.5, 1 + nk * 0.14);
		}
		let Yy = Y(W);
		if (pair) Yy += lift(x, y, z, wideCloth);
		else if (_heel) {
			const zb = j('L_ToeBase')[2];
			const foot = clamp((zb - z) / (zb - ank[2]), 0, 1.42);
			Yy +=
				_heel * (a < 0.3 && y < ank[1] + 0.05 ? lerp(foot, 1, smooth(ank[1] - 0.015, ank[1] + 0.045, y)) : 1);
		}
		if (hw > 0) {
			X = lerp(X, a * kW, hw);
			Yy = lerp(Yy, hc[1] + (pair ? mean : _heel) + (crownY(y) - head[1]) * kH, hw);
			Z = lerp(Z, head[2] + (z - head[2]) * kH, hw);
		}
		return [X * S, pair ? Yy : Yy + _rise, Z]; // rise: thick soles lift everything evenly
	};
}

export function sculptor(E, s = {}, fat = 0) {
	const R = s.R && Object.keys(s.R).length ? s.R : null;
	const more = { cheeks: fat * 2.4, jaw: fat * 1.5 };
	const ex = E.eye[0];
	const ey = E.eye[1];
	const my = E.mouth[0];
	const cy = E.chin;
	// Left and right pass into each other over the bridge of the nose, so nothing breaks in the middle
	const at = x => {
		const t = R ? smooth(-0.012, 0.012, x) : 1;
		const g = k => (R && k in R ? lerp(R[k], s[k] || 0, t) : s[k] || 0) + (more[k] || 0);
		const k0 = 1 + g('eyeSize') * 0.42;
		return {
			g,
			k0,
			kx: k0 * (1 + g('eyeWide') * 0.25),
			ky: k0 * (1 + g('eyeTall') * 0.3),
			tilt: g('eyeTilt') * 0.38,
		};
	};
	const same = R ? null : at(1);
	const of = x => same || at(x);
	// Irises are moved and resized as a whole
	const eye = ([x, y, z]) => {
		const { g, k0 } = of(x < 0 ? -1 : 1);
		const S = x < 0 ? -1 : 1;
		const a = Math.abs(x);
		const A = ex + g('eyeGap') * 0.009 + (a - ex) * k0;
		const q = Math.max(0, A - 0.03);
		const p = Math.max(0, a - 0.03);
		return [
			S * A,
			ey + g('eyeHigh') * 0.009 + (y - ey) * k0,
			z + g('eyeSize') * 0.0015 - 12 * (q * q - p * p),
		];
	};
	return Object.assign(
		([x, y, z]) => {
			const { g, kx, ky, tilt } = of(x);
			const S = x < 0 ? -1 : 1;
			let a = Math.abs(x);
			let Y = y;
			let Z = z;
			if (z < E.eye[2] - 0.075) return [x, y, z];
			const front = smooth(E.eye[2] - 0.075, E.eye[2] - 0.035, z);
			const dx = a - ex;
			const dy = y - ey;
			const w = Math.exp(-((dx / 0.03) ** 4) - (dy / 0.03) ** 4) * front;
			const c = Math.cos(tilt);
			const n = Math.sin(tilt);
			let nx = dx * kx;
			let ny = dy * ky;
			const rx = nx * c - ny * n;
			const ry = nx * n + ny * c;
			a += (rx - dx + g('eyeGap') * 0.01) * w;
			Y += (ry - dy + g('eyeHigh') * 0.01) * w;
			Z += g('eyeSize') * 0.0015 * w;
			{
				if (a > 0.07) a = Math.max(Math.abs(x), 0.07 + (a - 0.07) * 0.4);
				const q = Math.max(0, a - 0.03);
				const p = Math.max(0, Math.abs(x) - 0.03);
				Z -= 12 * (q * q - p * p) * w;
			} // eyes that reach further round the head follow its curve
			const bh = g('browHigh');
			const bt = g('browTilt');
			const bg = g('browGap');
			if (bh || bt || bg) {
				const o = Math.abs(x);
				const b =
					smooth(ey + 0.008, ey + 0.021, y) *
					(1 - smooth(ey + 0.058, ey + 0.088, y)) *
					Math.exp(-(((o - 0.048) / 0.046) ** 4)) *
					front;
				Y += (bh * 0.008 + bt * 0.24 * (o - 0.046)) * b;
				a += bg * 0.007 * b;
			} // the brows, with the skin they lie on
			const edge = lerp(
				smooth(0, 0.016, y - cy - 0.01 - Math.max(0, E.eye[2] - 0.034 - z) * 0.8),
				1,
				smooth(E.eye[2] - 0.03, E.eye[2] - 0.012, z),
			);
			const jaw = front * edge * smooth(ey - 0.012, cy, y) * smooth(0.004, 0.03, a);
			a *= 1 + g('jaw') * 0.22 * jaw;
			Y +=
				-g('chin') *
				0.012 *
				smooth(E.eye[2] - 0.032, E.eye[2] - 0.008, z) *
				smooth(my + 0.006, cy, y) *
				Math.exp(-((a / 0.03) ** 2));
			a *= 1 + g('cheeks') * 0.1 * front * bump(y, ey - 0.03, 0.02) * smooth(0.02, 0.05, a);
			const nz = Math.exp(-((a / 0.01) ** 2) - ((y - lerp(ey, my, 0.52)) / 0.014) ** 2) * front;
			Z += g('nose') * 0.006 * nz;
			const m = Math.exp(-((a / 0.022) ** 4) - ((y - my) / 0.012) ** 4) * front;
			a *= 1 + g('mouthWide') * 0.4 * m;
			Y +=
				g('mouthHigh') *
				0.007 *
				Math.exp(-((a / 0.038) ** 4) - ((y - my) / 0.014) ** 4) *
				smooth(E.eye[2] - 0.034, E.eye[2] - 0.012, z);
			const mc = g('mouthCorner');
			const mt = g('mouthTilt');
			const ms = g('mouthSide');
			let X = S * a;
			if (mc || mt || ms) {
				const q =
					Math.exp(-((x / 0.04) ** 4) - ((y - my) / 0.017) ** 4) *
					smooth(E.eye[2] - 0.034, E.eye[2] - 0.012, z);
				Y += (mc * 0.0055 * smooth(0.003, 0.024, Math.abs(x)) - mt * 0.2 * x) * q;
				X += ms * 0.009 * q;
			} // corners up or down, the whole mouth slanting or off to one side
			return [X, Y, Z];
		},
		{ iris: eye },
	);
}
const FACEP = /FACE$|EYE$|Face_00_SKIN/;
export const kindOf = n =>
	/Face_00_SKIN/.test(n)
		? 'face'
		: /_SKIN/.test(n)
			? 'skin'
			: /HAIR/.test(n)
				? 'hair'
				: /CLOTH/.test(n)
					? 'cloth'
					: 'flat';

const thighOf = (list, J) => {
	const A = J[H('L_UpperLeg')];
	const K = J[H('L_LowerLeg')];
	const r = [];
	if (!A || !K) return 0;
	const d = K.map((v, c) => v - A[c]);
	const L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
	for (const p of list) {
		if (p.kind !== 'skin' || p.key !== 'body') continue;
		const at = p.ids.indexOf(H('L_UpperLeg'));
		if (at < 0) continue;
		for (let i = 0; i < p.n; i++) {
			let w = 0;
			let b = -1;
			for (let e = i * 4; e < i * 4 + 4; e++)
				if (p.sw[e] > w) {
					w = p.sw[e];
					b = p.si[e];
				}
			if (b !== at) continue;
			const q = [0, 1, 2].map(c => p.pos[i * 3 + c] - A[c]);
			const t = (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L;
			if (t >= 0.16 && t <= 0.5) r.push(Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t));
		}
	}
	if (r.length < 8) return 0;
	r.sort((a, b) => a - b);
	return r[Math.floor((r.length - 1) * 0.96)];
};
const working = [];
const shaped = new Map();
export const assemble = cfg => inLine(() => assembleNow(cfg));
async function assembleNow(cfg) {
	const B = await source(cfg.body);
	const S = Object.fromEntries(
		await Promise.all([...new Set(cfg.parts.map(p => p.from))].map(async n => [n, await source(n)])),
	);
	const st = { list: working };
	const base = () => {
		const J0 = (st.J0 = { ...B.J });
		const par = (st.par = { ...B.par });
		const list = st.list;
		const springs = (st.springs = []);
		st.inHead = new Set();
		st.free = new Map();
		st.wait = [];
		st.shod = false;
		const parts = [{ from: cfg.body, pick: /FACE$|EYE$|_SKIN/, key: 'body', B: 1 }, ...cfg.parts];
		for (const q of parts) {
			const s = q.B ? B : S[q.from];
			const off = {}; // where each of this model's joints sits on the shared body
			const place = n => {
				if (B.J[n] && HUM.test(n))
					return (off[n] = [B.J[n][0] - s.J[n][0], B.J[n][1] - s.J[n][1], B.J[n][2] - s.J[n][2]]);
				if (off[n]) return off[n];
				const p = s.par[n];
				const o = p ? place(p) : [0, 0, 0];
				const id = HUM.test(n) || q.B ? n : q.key + ':' + n;
				if (!J0[id]) {
					J0[id] = s.J[n].map((v, i) => v + o[i]);
					par[id] = p && (HUM.test(p) ? p : q.key + ':' + p);
				}
				return (off[n] = o);
			};
			const idOf = n => (HUM.test(n) && B.J[n] ? n : q.B ? n : q.key + ':' + n);
			for (const p of s.prims) {
				if (!q.pick.test(p.name) || q.not?.test(p.name)) continue;
				for (const b of p.bones) place(b);
				const O = p.bones.map(b => off[b] || [0, 0, 0]);
				const pos = new Float32Array(p.pos.length);
				for (let i = 0; i < p.n; i++)
					for (let c = 0; c < 3; c++) {
						let d = 0;
						for (let k = 0; k < 4; k++) d += p.sw[i * 4 + k] * O[p.si[i * 4 + k]][c];
						pos[i * 3 + c] = p.pos[i * 3 + c] + d;
					}
				list.push({
					...p,
					pos,
					nor: p.nor.slice(),
					morphs: cfg.lite ? [] : p.morphs,
					key: q.key,
					part: q,
					src: s,
					kind: kindOf(p.name),
					ids: p.bones.map(idOf),
				});
			}
			if (!q.B)
				for (const g of s.spring) {
					const l = g.bones.filter(n => s.J[n] && off[n]).map(idOf);
					if (l.length && !/Bust/.test(g.what)) springs.push({ ...g, bones: l, key: q.key });
				}
		}
		if (list.every(p => !p.part.edit || p.kind === 'hair')) tailor();
	}; // hair edits look at nothing else, so they belong to the first step

	ctx.bodies.set(B.J, B);
	ctx.list = working;
	const TURN = {
		shoes: 0,
		legs: 1,
		belt: 2,
		top: 3,
		outer: 5,
		neck: 6,
		cape: 7,
		ears: 8,
		horns: 8,
		tail: 8,
		wings: 8,
	};
	const turn = q => TURN[q.key] ?? 4;
	const later = [...(cfg.gear || [])].sort((a, b) => turn(a) - turn(b));
	const tailor = () => {
		if (st.shod) return;
		st.shod = true;
		for (const p of st.list) if (p.part.edit) p.part.edit(p, B.J);
	};
	const one = (q, fn) => {
		const { list, J0, par, springs, inHead, free, wait } = st;
		if (q.key !== 'shoes') tailor();
		const made = fn ? fn() : q.make(B.J, B, list);
		if (!ctx.late && [].concat(made || []).some(p => p?.later === 1)) {
			wait.push({ q });
			return;
		}
		for (const p of [].concat(made || [])) {
			if (typeof p?.later === 'function') {
				const n = (fn?.n || 0) + 1;
				if (n > 4) {
					console.error(q.key + ' keeps waiting for another part, left out');
					continue;
				}
				p.later.n = n;
				wait.push({ q, fn: p.later });
				continue;
			}
			if (!p || !p.n) continue;
			ctx.seat?.(p, q.key);
			for (const b of p.addBones || []) {
				J0[b.id] = b.at;
				par[b.id] = b.parent;
				if (p.space === 'head') inHead.add(b.id);
				if (p.space === 'free') free.set(b.id, p.from);
			}
			for (const g of p.springs || [])
				springs.push({ stiff: 0.5, drag: 0.3, grav: 0, what: '', ...g, key: q.key });
			list.push({ ...p, key: p.key || q.key, part: q, src: B, ids: p.ids });
		}
	};
	const kept = await walk({ cfg, gear: later, parts: cfg.parts, st, ctx, base, one });
	const whose = new Map(kept && st.shod ? working.map(p => [p, kept.get(p)?.pos]) : []);
	tailor();
	// from here on the character has its own copy of everything that still changes
	const { J0, par, inHead, free } = st;
	const springs = st.springs.map(g => ({ ...g }));
	const list = Object.assign(
		working.map(p => {
			const nor = p.nor.slice();
			const w = WELD.get(p.nor);
			if (w) WELD.set(nor, w);
			return { ...p, nor, asKept: whose.get(p) || null };
		}),
		Object.fromEntries(
			Object.keys(working)
				.filter(k => !/^\d+$/.test(k))
				.map(k => [k, working[k]]),
		),
	);
	ctx.list = list;
	list.neckX = Math.max(0, cfg.shape?.neckX || 0);
	list.petit = cfg.kind === 'petit';
	list.heavy = list.petit ? 0 : Math.max(0, cfg.shape?.bulk || 0);
	/* neck.js asks for them */ await breathe();
	// measure the face once, then sculpt and shape everything
	const iris = list.find(p => /Iris/.test(p.name));
	const skin = list.find(p => p.kind === 'face');
	const mouth = list.find(p => /FaceMouth/.test(p.name));
	const c = [0, 0, 0];
	let n = 0;
	for (let i = 0; i < iris.n; i++)
		if (iris.pos[i * 3] > 0) {
			for (let k = 0; k < 3; k++) c[k] += iris.pos[i * 3 + k];
			n++;
		}
	const chin = (() => {
		let y = 9;
		for (let i = 0; i < skin.n; i++)
			if (Math.abs(skin.pos[i * 3]) < 0.012 && skin.pos[i * 3 + 2] > c[2] / n - 0.03)
				y = Math.min(y, skin.pos[i * 3 + 1]);
		return y;
	})();
	const E = {
		eye: c.map(v => v / n),
		chin: list.chin ?? chin,
		mouth: [list.mouth ?? lerp(c[1] / n, chin, 0.66)],
	};
	const fat = Math.max(0, cfg.shape?.bulk || 0) * (1 - 0.8 * Math.min(1, list.broad || 0));
	const sc = sculptor(E, cfg.face, fat);
	const lifted = list.reduce((v, p) => Math.max(v, p.heel || 0), 0);
	const risen = list.reduce((v, p) => Math.max(v, p.rise || 0), 0);
	const feet = list.some(p => p.one && p.key === 'shoes')
		? [1, -1].map(sd =>
				list.reduce(
					(v, p) =>
						p.key !== 'shoes' || (p.one && p.one !== sd)
							? v
							: [Math.max(v[0], p.heel || 0), Math.max(v[1], p.rise || 0)],
					[0, 0],
				),
			)
		: null;
	const pair = feet && (feet[0][0] !== feet[1][0] || feet[0][1] !== feet[1][1]) ? feet : undefined;
	const W = shaper(
		B.J,
		lifted || risen || list.low
			? { ...cfg.shape, heel: lifted, rise: risen, low: list.low, pair }
			: cfg.shape,
	);
	const whole = r => {
		const q = W(r, '');
		return v => [q[0] + v[0] - r[0], q[1] + v[1] - r[1], q[2] + v[2] - r[2]];
	};
	const J = {};
	for (const id in J0)
		J[id] = free.has(id)
			? whole(free.get(id))(J0[id])
			: W(J0[id], /Hair/.test(id) || inHead.has(id) ? 'hair' : /Eye|C_Head$/.test(id) ? 'face' : '');
	E.world = W(E.eye, 'face');
	// A piece that is exactly as remembered, on the same figure, keeps the shape worked out last time
	const figure = JSON.stringify([cfg.body, cfg.shape, lifted, risen, list.low, pair]);
	const looks = figure + JSON.stringify([cfg.face, E.eye, E.chin, E.mouth, fat]);
	for (const p of list) {
		const face = p.sculpt || (FACEP.test(p.name) && p.key === 'body');
		const from = p.asKept && [
			face ? looks : figure,
			p.n,
			p.name,
			p.key,
			p.kind,
			p.space,
			p.skirt,
			p.sculpt,
			p.mix,
			p.from,
			p.mark,
			p.base,
			p.baseU,
			p.baseI,
			p.morphs,
			p.ids,
			p.si,
			p.sw,
		];
		const had = from && shaped.get(p.asKept);
		if (had && had.from.every((v, i) => v === from[i])) {
			p.rest = p.pos.slice();
			if (p.mark) for (const i of p.mark) p.rest[i * 3] += 10;
			shaped.delete(p.asKept);
			shaped.set(p.asKept, had);
			/* used last */ p.pos = had.pos.slice();
			p.morphs = had.morphs;
			if (had.baseS) p.baseS = had.baseS.slice();
			continue;
		}
		const k =
			!p.sculpt && (p.kind === 'hair' || p.space === 'head')
				? 'hair'
				: face
					? 'face'
					: p.kind === 'cloth' && (p.skirt || /^(top|apron|waistlay|overskirt)$/.test(p.key))
						? 'span'
						: p.kind === 'skin'
							? 'skin'
							: '';
		const f =
			p.space === 'free'
				? whole(p.from)
				: p.mix
					? v => {
							const a = W(v, '');
							const b = W(v, 'hair');
							const t = p.mix(v);
							return a.map((x, i) => lerp(x, b[i], t));
						}
					: face
						? /Iris|Highlight/.test(p.name)
							? v => W(sc.iris(v), 'face')
							: v => W(sc(v), 'face')
						: pair &&
							  (p.skirt ||
									(p.kind === 'cloth' &&
										!/^(shoes|socks|legs|legwear|legstrap|shinplate|mechleg|bracers)$/.test(p.key)))
							? v => W(v, k, 1)
							: v => W(v, k);
		const P = p.pos;
		const out = new Float32Array(P.length);
		p.rest = P.slice();
		if (p.mark) for (const i of p.mark) p.rest[i * 3] += 10;
		const at = p.base;
		if (at && p.key === 'shoes')
			for (let i = 0; i < p.n; i++) {
				const q = own(p, i, f, at);
				for (let k = 0; k < 3; k++) out[i * 3 + k] = q[k] + P[i * 3 + k] - at[i * 3 + k];
			}
		else if (at) {
			const U = p.baseU || at;
			const ix = p.baseI;
			const S = new Float32Array(U.length);
			for (let i = 0; i < U.length; i += 3) S.set(f([U[i], U[i + 1], U[i + 2]]), i);
			for (let i = 0; i < p.n * 3; i += 3) {
				const j = ix ? ix[i / 3] * 3 : i;
				out[i] = S[j] + P[i] - at[i];
				out[i + 1] = S[j + 1] + P[i + 1] - at[i + 1];
				out[i + 2] = S[j + 2] + P[i + 2] - at[i + 2];
			}
		} else
			for (let i = 0; i < p.n; i++)
				out.set(p.key === 'shoes' ? own(p, i, f) : f([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), i * 3);
		if (at) {
			p.baseS = new Float32Array(p.n * 3);
			for (let i = 0; i < p.n * 3; i++) p.baseS[i] = out[i] - P[i] + at[i];
		}
		if (p.morphs.length)
			p.morphs = p.morphs.map(d => {
				const o = new Float32Array(d.length);
				for (let i = 0; i < p.n; i++) {
					const a = i * 3;
					if (!d[a] && !d[a + 1] && !d[a + 2]) continue;
					const q = f([P[a] + d[a], P[a + 1] + d[a + 1], P[a + 2] + d[a + 2]]);
					o[a] = q[0] - out[a];
					o[a + 1] = q[1] - out[a + 1];
					o[a + 2] = q[2] - out[a + 2];
				}
				return o;
			});
		p.pos = out;
		if (from) {
			shaped.set(p.asKept, { from, pos: out.slice(), morphs: p.morphs, baseS: p.baseS?.slice() });
			if (shaped.size > 48) shaped.delete(shaped.keys().next().value);
		}
	}
	const thigh = thighOf(list, J);
	await breathe();
	list.fat = fat;
	const under = fitCloth(list, J, J0, W, fat);
	await breathe(); // rest points: whoever is on screen keeps moving while this one is built
	for (const p of list)
		if (
			p.kind !== 'hair' &&
			p.kind !== 'face' &&
			p.kind !== 'flat' &&
			p.space !== 'head' &&
			p.kind !== 'creature'
		)
			turnNormals(p);
	{
		const D = list.filter(p => p.drape).sort((a, b) => (a.layer || 0) - (b.layer || 0));
		for (const p of list)
			if (p.ride) {
				const l = D.map((q, i) => [q, under[i]]).filter(([q, u]) => u && (q.layer || 4) < (p.layer || 9));
				if (l.length)
					rideOn(
						p,
						(y, q) => {
							let v = 0;
							for (const [, u] of l)
								for (const e of [-0.1, 0, 0.1]) v = Math.max(v, u(y, q + e) - Math.abs(e) * 0.02);
							return v;
						},
						J,
						Math.max(0, (l[l.length - 1][0].off || 0.0085) - 0.007),
					);
			}
		for (const belt of list)
			if (belt.cinch)
				for (const p of D) if (p.base) cinch(p, belt.cinch, W, (p.layer || 4) > 4.5 ? 0.013 : 0.006);
	}
	await breathe();
	for (const hair of [false, true])
		for (const p of list)
			if (p.settle && (p.kind === 'hair') === hair) {
				p.settle(p, list, J);
				p.settled = 1;
				await breathe();
			}
	drape(list, J); // long hair lies over a bag on the back
	const loose = await swayParts({ list, J, par, springs, cfg }); // loose cloth and danglers get joints of their own
	// one skeleton for everything
	await breathe();
	const ids = Object.keys(J).filter(i => !/_end$|Bust/.test(i));
	const known = new Set(ids);
	const bones = {};
	const order = [];
	const add = id => {
		if (bones[id]) return bones[id];
		const b = new THREE.Bone();
		b.name = id;
		let p = par[id];
		while (p && !known.has(p)) p = par[p];
		const P = p && add(p);
		if (P) {
			P.add(b);
			b.position.set(J[id][0] - J[p][0], J[id][1] - J[p][1], J[id][2] - J[p][2]);
		} else b.position.set(...J[id]);
		bones[id] = b;
		order.push(b);
		return b;
	};
	ids.forEach(add);
	const root = order.find(b => !b.parent);
	const at = Object.fromEntries(order.map((b, i) => [b.name, i]));
	const up = id => {
		while (id && at[id] === undefined) id = par[id];
		return at[id] ?? 0;
	};
	const inv = order.map(b =>
		new THREE.Matrix4().makeTranslation(-J[b.name][0], -J[b.name][1], -J[b.name][2]),
	);
	const skel = new THREE.Skeleton(order, inv);
	for (const p of list) {
		const m = p.ids.map(up);
		const si = new Uint16Array(p.si.length);
		for (let i = 0; i < si.length; i++) si[i] = p.sw[i] ? m[p.si[i]] : 0;
		p.si = si;
	}
	const len = Object.fromEntries(Object.keys(J).map(id => [id, J[id]]));
	return { list, J: len, thigh, par, bones, skel, root, springs, sheets: loose?.sheets || [], E, B, W };
}

const WELD = new WeakMap();
function turnNormals(p) {
	const n = p.n;
	const Q = p.rest;
	const X = p.pos;
	const I = p.idx;
	let W0 = WELD.get(p.nor);
	if (!W0) {
		const map = new Map();
		const w = new Int32Array(n);
		const z = v => Math.round(v * 5e3) + 16384;
		let m = 0;
		for (let i = 0; i < n; i++) {
			const k =
				((z(Q[i * 3]) * 32768 + z(Q[i * 3 + 1])) * 32768 + z(Q[i * 3 + 2])) * 2 +
				(p.nor[i * 3] * Q[i * 3] + p.nor[i * 3 + 2] * Q[i * 3 + 2] < 0 ? 1 : 0);
			let q = map.get(k);
			if (q === undefined) map.set(k, (q = m++));
			w[i] = q;
		}
		WELD.set(p.nor, (W0 = { w, m }));
	}
	const { w, m } = W0;
	const A = new Float32Array(m * 3);
	const B = new Float32Array(m * 3);
	const face = (P, O, a, b, c) => {
		const ux = P[b] - P[a];
		const uy = P[b + 1] - P[a + 1];
		const uz = P[b + 2] - P[a + 2];
		const vx = P[c] - P[a];
		const vy = P[c + 1] - P[a + 1];
		const vz = P[c + 2] - P[a + 2];
		const x = uy * vz - uz * vy;
		const y = uz * vx - ux * vz;
		const z = ux * vy - uy * vx;
		for (const q of [a, b, c]) {
			const j = w[q / 3] * 3;
			O[j] += x;
			O[j + 1] += y;
			O[j + 2] += z;
		}
	};
	for (let i = 0; i < I.length; i += 3) {
		const a = I[i] * 3;
		const b = I[i + 1] * 3;
		const c = I[i + 2] * 3;
		face(Q, A, a, b, c);
		face(X, B, a, b, c);
	}
	const u = new V3();
	const v = new V3();
	const q = new THREE.Quaternion();
	const N = (p.nor = p.nor.slice());
	for (let i = 0; i < n; i++) {
		const j = w[i] * 3;
		u.set(A[j], A[j + 1], A[j + 2]);
		v.set(B[j], B[j + 1], B[j + 2]);
		if (u.lengthSq() < 1e-16 || v.lengthSq() < 1e-16) continue;
		q.setFromUnitVectors(u.normalize(), v.normalize());
		u.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(q);
		N[i * 3] = u.x;
		N[i * 3 + 1] = u.y;
		N[i * 3 + 2] = u.z;
	}
}
function rideOn(p, u, J, more) {
	const z0 = (J[H('C_Chest')][2] + J[H('C_Hips')][2]) / 2;
	const top = J[H('L_UpperArm')][1] - 0.05;
	const X = p.pos;
	const B = p.base;
	const Q = p.rest;
	for (let i = 0; i < p.n * 3; i += 3) {
		const y = X[i + 1];
		const w = smooth(top - 0.02, top - 0.07, y);
		if (w < 1 && more) {
			const a = Q[i] - B[i];
			const b = Q[i + 1] - B[i + 1];
			const c = Q[i + 2] - B[i + 2];
			const l = Math.hypot(a, b, c) || 1;
			const k = (more * (1 - w)) / l;
			X[i] += a * k;
			X[i + 1] += b * k;
			X[i + 2] += c * k;
		}
		if (w <= 0) continue;
		const x = X[i];
		const z = X[i + 2] - z0;
		const R = Math.hypot(x, z) || 1e-6;
		const a = Math.atan2(x, z);
		const t = u(y, a);
		if (!t) continue;
		const e = Math.hypot(Q[i] - B[i], Q[i + 1] - B[i + 1], Q[i + 2] - B[i + 2]) - 0.0095;
		const k = lerp(R, Math.max(R, t + e), w) / R;
		X[i] = x * k;
		X[i + 2] = z * k + z0;
	}
}
function cinch(p, [y0, hw], W, gap) {
	const X = p.pos;
	const B = p.base;
	for (let i = 0; i < p.n * 3; i += 3) {
		const d = Math.max(0, Math.abs(p.rest[i + 1] - y0) - hw);
		const k = Math.exp(-((d / 0.026) ** 2));
		if (k < 0.01 || Math.abs(p.rest[i]) > 0.24) continue;
		const b = W([B[i], B[i + 1], B[i + 2]], '');
		const ex = X[i] - b[0];
		const ez = X[i + 2] - b[2];
		const l = Math.hypot(ex, ez);
		if (l > gap) {
			const f = lerp(1, gap / l, k);
			X[i] = b[0] + ex * f;
			X[i + 2] = b[2] + ez * f;
		}
	}
}
// Fitting
const FN = 48;
const FH = 0.01;
const same = (a, b) => {
	if (a === b) return true;
	const n = a.length;
	if (n !== b.length) return false;
	for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false;
	return true;
};
const RINGS = [];
const TAUTS = [];
const COVERS = new WeakMap();
// ring() for a list of parts; ok(p, i) says which points count
function ringOf(ps, ok, y0, rows, z0, mode) {
	const F = ps.map(p => {
		const f = new Uint8Array(p.n);
		for (let v = 0; v < p.n; v++) f[v] = ok(p, v * 3) ? 1 : 0;
		return f;
	});
	for (let e = RINGS.length - 1; e >= 0; e--) {
		const R = RINGS[e];
		if (
			R.y0 === y0 &&
			R.rows === rows &&
			R.z0 === z0 &&
			R.mode === mode &&
			R.F.length === F.length &&
			ps.every((p, i) => same(R.I[i], p.idx) && same(R.F[i], F[i]) && same(R.X[i], p.pos))
		) {
			RINGS.splice(e, 1);
			RINGS.push(R);
			return R.S;
		}
	}
	const S = ring(
		put => {
			for (let q = 0; q < ps.length; q++) {
				const p = ps[q];
				const f = F[q];
				const I = p.idx;
				const X = p.pos;
				for (let i = 0; i < I.length; i += 3) {
					if (!f[I[i]] || !f[I[i + 1]] || !f[I[i + 2]]) continue;
					const a = I[i] * 3;
					const b = I[i + 1] * 3;
					const c = I[i + 2] * 3;
					const ax = X[a];
					const ay = X[a + 1];
					const az = X[a + 2];
					const bx = X[b];
					const by = X[b + 1];
					const bz = X[b + 2];
					const cx = X[c];
					const cy = X[c + 1];
					const cz = X[c + 2];
					put(ax, ay, az);
					put(bx, by, bz);
					put(cx, cy, cz);
					put(ax * 0.5 + bx * 0.5, ay * 0.5 + by * 0.5, az * 0.5 + bz * 0.5);
					put(ax * 0.5 + bx * 0 + cx * 0.5, ay * 0.5 + by * 0 + cy * 0.5, az * 0.5 + bz * 0 + cz * 0.5);
					put(ax * 0 + bx * 0.5 + cx * 0.5, ay * 0 + by * 0.5 + cy * 0.5, az * 0 + bz * 0.5 + cz * 0.5);
					put(
						ax * 0.34 + bx * 0.33 + cx * 0.33,
						ay * 0.34 + by * 0.33 + cy * 0.33,
						az * 0.34 + bz * 0.33 + cz * 0.33,
					);
				}
			}
		},
		y0,
		rows,
		z0,
		mode,
	);
	RINGS.push({ y0, rows, z0, mode, F, I: ps.map(p => p.idx.slice()), X: ps.map(p => p.pos.slice()), S });
	if (RINGS.length > 14) RINGS.shift();
	return S;
}
function tautOf(S, rows) {
	for (let e = TAUTS.length - 1; e >= 0; e--)
		if (TAUTS[e].rows === rows && same(TAUTS[e].S, S)) return TAUTS[e].O;
	const O = taut(S, rows);
	TAUTS.push({ rows, S: S.slice(), O });
	if (TAUTS.length > 10) TAUTS.shift();
	return O;
}

const COPIES = new WeakMap();
const copyOf = Q => {
	let c = COPIES.get(Q);
	if (!c || !same(c, Q)) COPIES.set(Q, (c = Q.slice()));
	return c;
};
// Below an opening in a garment everything stays, a little further than the opening goes
function open(q, V, Q) {
	if (!q.holes?.length) return V;
	const far = outside(each(q.holes));
	const r = V.slice();
	for (let i = 0; i < r.length; i++)
		if (r[i] > -9 && far(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]) < 0.04) r[i] = -9;
	return r;
}
function covers(fn, Q, n, skin) {
	let l = COVERS.get(fn);
	if (!l) COVERS.set(fn, (l = []));
	for (const e of l) if (e.n === n && e.skin === skin && same(e.Q, Q)) return e.V;
	const V = new Float64Array(n);
	for (let i = 0; i < n; i++) V[i] = fn(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2], skin);
	l.push({ n, skin, Q: copyOf(Q), V });
	if (l.length > 6) l.shift();
	return V;
}
function ring(tris, y0, rows, z0, mode) {
	// mean and widest radius in boxes of height and angle
	const S = new Float32Array(rows * FN);
	const C = new Uint16Array(rows * FN);
	const M = new Float32Array(rows * FN);
	const TAU = Math.PI * 2;
	tris((x, y, z) => {
		const j = Math.round((y - y0) / FH);
		if (j < 0 || j >= rows) return;
		const k = j * FN + (Math.round((Math.atan2(x, z - z0) / TAU + 1) * FN) % FN);
		const R = Math.hypot(x, z - z0);
		S[k] += R;
		C[k]++;
		if (R > M[k]) M[k] = R;
	});
	for (let k = 0; k < S.length; k++)
		S[k] = C[k] ? Math.max(S[k] / C[k], mode ? M[k] - (mode === 2 ? 0.001 : 0.004) : 0) : 0;
	const T = S.slice();
	for (let j = 0; j < rows; j++)
		for (let b = 0; b < FN; b++) {
			const k = j * FN + b;
			if (T[k]) continue;
			const l = T[j * FN + ((b + FN - 1) % FN)];
			const r = T[j * FN + ((b + 1) % FN)];
			const u = j < rows - 1 ? T[k + FN] : 0;
			const d = j ? T[k - FN] : 0;
			S[k] = l && r ? (l + r) / 2 : u && d ? (u + d) / 2 : 0;
		}
	if (!mode)
		for (let j = 1; j < rows; j++) {
			let c = 0;
			for (let b = 0; b < FN; b++) if (S[j * FN + b]) c++;
			if (c < FN * 0.8)
				for (let b = 0; b < FN; b++)
					if (!S[j * FN + b] || j > rows * 0.6) S[j * FN + b] = S[(j - 1) * FN + b];
		}
	if (!mode)
		for (let j = 0; j < rows; j++) {
			const e = S.slice(j * FN, j * FN + FN);
			for (let b = 0; b < FN; b++)
				if (!e[b])
					for (let q = 1; q < FN / 2; q++) {
						const v = Math.max(e[(b + q) % FN], e[(b - q + FN) % FN]);
						if (v) {
							S[j * FN + b] = v;
							break;
						}
					}
		}
	return S;
}
function taut(S, rows) {
	// cloth spans hollows: the outline of every slice is convex
	const TAU = Math.PI * 2;
	const sn = Array.from({ length: 24 }, (_, i) => Math.sin((i / FN) * TAU));
	const O = S.slice();
	for (let j = 0; j < rows; j++)
		for (let b = 0; b < FN; b++) {
			let v = S[j * FN + b];
			for (let p = 1; p < 11; p++) {
				const A = S[j * FN + ((b - p + FN) % FN)];
				for (let q = 1; q < 11; q++) {
					const B = S[j * FN + ((b + q) % FN)];
					const d = A * sn[p] + B * sn[q];
					if (d > 0) {
						const c = (A * B * sn[p + q]) / d;
						if (c > v) v = c;
					}
				}
			}
			O[j * FN + b] = v;
		}
	return O;
}
const ringAt = (S, rows, y0, y, a) => {
	const f = clamp((y - y0) / FH, 0, rows - 1.001);
	const j = Math.floor(f);
	const q = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * FN;
	const b = Math.floor(q) % FN;
	const c = (b + 1) % FN;
	const t = q - Math.floor(q);
	return lerp(lerp(S[j * FN + b], S[j * FN + c], t), lerp(S[j * FN + FN + b], S[j * FN + FN + c], t), f - j);
};
const own = (p, i, f, B = p.pos) => {
	const x = B[i * 3];
	const y = B[i * 3 + 1];
	const z = B[i * 3 + 2];
	let e = 0;
	for (let k = 1; k < 4; k++) if (p.sw[i * 4 + k] > p.sw[i * 4 + e]) e = k;
	const b = p.ids?.[p.si[i * 4 + e]] || '';
	const s = /_L_|^L_/.test(b) ? 1 : /_R_|^R_/.test(b) ? -1 : 0;
	if (!s || x * s > 0) return f([x, y, z]);
	const q = f([s * 1e-5, y, z]);
	return [q[0] + x, q[1], q[2]];
};
export const underCoat = l => (l > 0.016 ? 0.016 + 0.13 * (l - 0.016) : l); // metres
// points of a lining that lie on a point of the outer cloth: there the two are sewn together
const sewnOn = p => {
	const X = p.pos;
	const at = new Set();
	const id = i =>
		Math.round(X[i * 3] * 5e3) + ',' + Math.round(X[i * 3 + 1] * 5e3) + ',' + Math.round(X[i * 3 + 2] * 5e3);
	const lin = i => Math.round(p.uv[i * 2]) === 2;
	const out = new Uint8Array(p.n);
	for (let i = 0; i < p.n; i++) if (!lin(i)) at.add(id(i));
	for (let i = 0; i < p.n; i++) if (lin(i) && at.has(id(i))) out[i] = 1;
	return out;
};
function fitCloth(list, J, J0, W, fat = 0) {
	const s0 = J0[H('L_UpperArm')];
	const sh = J[H('L_UpperArm')];
	const body = list.filter(p => p.kind === 'skin' && p.key === 'body');
	const worn = list
		.filter(
			p => p.kind === 'cloth' && (p.layer >= 2 || p.key === 'sleeves') && p.layer < 7 && p.key !== 'shoes',
		)
		.sort((a, b) => a.layer - b.layer);
	const D = worn.filter(p => p.drape);
	const z0 = (J[H('C_Chest')][2] + J[H('C_Hips')][2]) / 2;
	const z00 = (J0[H('C_Chest')][2] + J0[H('C_Hips')][2]) / 2;
	const cr0 = worn.find(p => p.crotch)?.crotch ?? J0[H('L_UpperLeg')][1] - 0.06;
	const cr = W([0, cr0, 0], '')[1];
	const y0 = cr - 0.05;
	const rows = Math.ceil((sh[1] - 0.02 - y0) / FH) + 1;
	const TAU = Math.PI * 2;
	const legs = K => K[H('L_UpperLeg')][1] - K[H('L_LowerLeg')][1];
	const small = clamp((0.94 - legs(J) / legs(J0)) / 0.16, 0, 1);
	const limb = n => n.map(k => [J0[H(k)], J[H(k)]]);
	const ARM = limb(['L_UpperArm', 'L_LowerArm', 'L_Hand']);
	const LEG = limb(['L_UpperLeg', 'L_LowerLeg', 'L_Foot']);
	const ratio = (B0, B1, i, leg) => {
		const x = Math.abs(B0[i]);
		const y = B0[i + 1];
		const z = B0[i + 2];
		const X = Math.abs(B1[i]);
		const Y = B1[i + 1];
		const Z = B1[i + 2];
		const arm = y > s0[1] - 0.06 && x > s0[0] - 0.01;
		if (!arm && !(leg && y < cr0 + 0.02)) {
			const r = Math.hypot(x, z - z00);
			return r > 0.02 ? clamp(Math.hypot(X, Z - z0) / r, 0.62, 1.12) : 1;
		}
		const L = arm ? ARM : LEG;
		const c = arm ? 0 : 1;
		const v = arm ? x : y;
		const s = arm ? 1 : -1;
		const o1 = (v - L[1][0][c]) * s > 0 ? 1 : 0;
		const A = L[o1];
		const M = L[o1 + 1];
		const f = clamp((v - A[0][c]) / (M[0][c] - A[0][c]), 0, 1);
		const d = c ? 0 : 1;
		const p0 = lerp(A[0][d], M[0][d], f);
		const q0 = lerp(A[0][2], M[0][2], f);
		const p1 = lerp(A[1][d], M[1][d], f);
		const q1 = lerp(A[1][2], M[1][2], f);
		const r0 = Math.hypot((c ? x : y) - p0, z - q0);
		const r1 = Math.hypot((c ? X : Y) - p1, Z - q1);
		const t = r0 > 0.012 ? clamp(r1 / r0, 0.6, 1.12) : 1;
		return c ? lerp(1, t, smooth(L[2][0][1] + 0.03, L[2][0][1] + 0.16, y)) : t;
	};
	const trunk = (p, i) => {
		const Q = p.base || p.rest;
		const y = Q[i + 1];
		return (
			!p.hold?.[i / 3] &&
			!p.leaf?.[i / 3] &&
			y < s0[1] - 0.035 &&
			!(Math.abs(Q[i]) > s0[0] + 0.014 && y > s0[1] - 0.16) &&
			(p.kind === 'skin' || p.nor[i] * p.rest[i] + p.nor[i + 2] * (p.rest[i + 2] - z00) > 0)
		);
	};
	for (const p of worn)
		if (p.baseS && !p.ride && p.key !== 'belt') {
			const X = p.pos;
			const B = p.baseS;
			const B0 = p.base;
			const Q = p.rest;
			const above = worn.filter(q => q.cover && q !== p && q.layer > p.layer);
			const leg = p.key === 'legs' && !p.skirt;
			const press = above.length && (!p.skirt || above.some(q => q.long));
			const CV = press ? above.map(q => covers(q.full || q.cover, Q, p.n, false)) : null;
			let sewn = null;
			for (let i = 0; i < p.n; i++) {
				const i3 = i * 3;
				const a = X[i3] - B[i3];
				const b = X[i3 + 1] - B[i3 + 1];
				const c = X[i3 + 2] - B[i3 + 2];
				const l1 = Math.hypot(a, b, c);
				if (l1 < 1e-6) continue;
				const xt = p.extra ? Math.min(l1 * 0.92, p.extra(Q[i3 + 1])) : 0;
				const l = l1 - xt;
				let k = 1;
				if (small && p.long && p.layer >= 5 && l > 0.016 && Q[i3 + 1] < cr0 + 0.03)
					k = lerp(1, (0.016 + 0.45 * (l - 0.016)) / l, small * smooth(cr0 + 0.03, cr0 - 0.05, Q[i3 + 1]));
				const k0 = k;
				if (l < 0.1) {
					k = lerp(ratio(B0, B, i3, leg), 1, smooth(0.03, 0.1, l));
					if (l * k < 0.004) k = Math.min(1, 0.004 / l);
				}
				if (fat > 0 && l > 0.02 && Q[i3 + 1] < cr0 + 0.03 && (p.skirt || p.key === 'top')) {
					const take = 0.5 * Math.min(1, fat);
					const g = Math.round(p.uv[i * 2]) === 2 && !(sewn ||= sewnOn(p))[i] ? 0.005 : 0;
					k *= g
						? Math.max(0.2, 1 - ((l + g) * take * smooth(0.02, 0.055, l + g)) / l)
						: 1 - take * smooth(0.02, 0.055, l);
				} else if (fat > 0 && leg && l > 0.035)
					k *=
						1 -
						0.42 *
							Math.min(1, fat) *
							smooth(0.035, 0.08, l) *
							smooth(LEG[2][0][1] + 0.07, LEG[2][0][1] + 0.24, Q[i3 + 1]);
				if (xt) k = (l * k + xt * p.keep(fat, Math.atan2(Q[i3], Q[i3 + 2] - z00))) / l1;
				if (
					press &&
					l > 0.005 &&
					B0[i3 + 1] > s0[1] - 0.1 &&
					Math.abs(B0[i3]) > s0[0] - 0.055 &&
					!p.leaf?.[i] &&
					!p.hold?.[i]
				) {
					const ax = Math.abs(B0[i3]);
					const low = lerp(0.0042, 0.013, smooth(s0[0] + 0.01, s0[0] + 0.07, ax));
					let n = -9;
					for (const q of above)
						if (q.layer >= 5 && q.cover) n = Math.max(n, q.cover(Q[i3], s0[1], s0[2], false));
					if (n > -0.14)
						k = Math.min(
							k,
							lerp(
								k,
								Math.min(1, low / l),
								smooth(-0.14, -0.015, n) * smooth(s0[0] - 0.055, s0[0] - 0.02, ax),
							),
						);
				}
				const wide = k;
				if (press && !p.hold?.[i]) {
					let d = 0;
					let near = -9;
					let room = 9;
					for (let j = 0; j < above.length; j++) {
						const q = above[j];
						const e = CV[j][i];
						if (e > near) near = e;
						if (q.off && e > (leg ? -0.11 : -0.03)) room = Math.min(room, q.off * 0.5);
						d = Math.max(d, p.leaf?.[i] ? Math.max(e, 0.045 * smooth(-0.022, 0.012, e)) : e);
					}
					if (room < 9 && l > room)
						k = Math.min(
							k,
							lerp(k, room / l, leg ? smooth(-0.11, -0.002, near) : smooth(-0.028, -0.002, near)),
						);
					if (d > 0.004) k = Math.min(k, lerp(k, (0.003 + 0.1 * l) / l, smooth(0.004, 0.045, d)));
					if (Q[i3 + 1] < cr0 + 0.04 && l > 0.016) {
						let n = -9;
						for (const q of above) if (q.long) n = Math.max(n, Q[i3 + 1] - q.long);
						if (n > -0.34) k = Math.min(k, lerp(k, underCoat(l) / l, smooth(-0.34, -0.015, n)));
					}
					if (p.skirt) k = Math.max(k, wide * 0.92 * smooth(cr0 - 0.09, cr0 - 0.24, Q[i3 + 1]));
				}
				k = Math.min(k, k0);
				X[i3] = B[i3] + a * k;
				X[i3 + 1] = B[i3 + 1] + b * k;
				X[i3 + 2] = B[i3 + 2] + c * k;
			}
			if (small && p.space !== 'head' && (p.layer >= 5 || p.key === 'top')) {
				const nk = J[H('C_Neck')];
				const y1 = nk[1] + 0.02;
				for (let i = 0; i < p.n; i++) {
					const i3 = i * 3;
					if (X[i3 + 1] <= y1 || Math.abs(X[i3]) > 0.1 || p.hold?.[i]) continue;
					X[i3 + 1] =
						y1 +
						(X[i3 + 1] - y1) *
							(1 -
								0.55 *
									small *
									smooth(nk[2] + 0.03, nk[2] - 0.03, B[i3 + 2]) *
									smooth(0.085, 0.06, Math.abs(B[i3])));
				}
			}
		}
	if (!D.length) return [];
	const skin = tautOf(ringOf(body, trunk, y0, rows, z0, 0), rows);
	const avg = { y0: cr0 - 0.05 };
	let flat = null;
	const plain = () =>
		(flat ||= (() => {
			const n = Math.ceil((s0[1] - 0.02 - avg.y0) / FH) + 1;
			const b = body.map(p => ({ ...p, pos: p.rest }));
			avg.rows = n;
			return ringOf(b, trunk, avg.y0, n, z00, 0);
		})());
	const out = [];
	const below = worn.filter(p => !p.drape && p.key !== 'belt');
	const made = new Map();
	for (const p of D) {
		const tuck = p.drape.tuck;
		const S = skin.slice();
		const use = [
			...below.filter(q => q.layer < p.layer && !(tuck && q.key === 'legs')),
			...D.filter(q => q.layer < p.layer && !(tuck && q.key === 'legs')),
		];
		for (const q of use) {
			let U = made.get(q);
			if (!U) made.set(q, (U = ringOf([q], trunk, y0, rows, z0, q.skirt ? 2 : 1)));
			for (let k = 0; k < S.length; k++) if (U[k] > S[k]) S[k] = U[k];
		}
		const B0 = tautOf(S, rows);
		const B = B0.slice();
		const ft = p.drape.fit || 0;
		const side =
			(p.drape.side ?? 1) *
			(ft > 0 ? 1 + 2 * ft : 1 + 0.88 * ft) *
			(D.some(q => q !== p && q.layer > p.layer && q.cover) ? 3 : 1);
		const room = 1;
		const hem = W([0, p.drape.hem, 0], '')[1];
		const tk = tuck ? W([0, tuck, 0], '')[1] : 0;
		for (let b = 0; b < FN; b++) {
			const cs = Math.cos((b / FN) * TAU);
			const K = side * lerp(1, 0.5, smooth(0.1, 0.75, Math.abs(cs)));
			let cur = 0;
			for (let j = rows - 1; j >= 0; j--) {
				const y = y0 + j * FH;
				const g = Math.min(
					p.drape.rib ? 1 - 0.9 * smooth(hem + 0.1, hem + 0.025, y) : 1,
					tuck ? smooth(tk + 0.01, tk + 0.085, y) : 1,
				);
				const k = j * FN + b;
				cur = Math.max(B0[k], cur - K * FH);
				B[k] = lerp(B0[k], cur, g);
			}
		}
		if (p.long && p.drape.side < 0.5)
			for (let j = 1; j < rows; j++)
				for (let b = 0; b < FN; b++) {
					const k = j * FN + b;
					B[k] = Math.max(B[k], B[k - FN] - 0.28 * FH);
				}
		for (let q = 0; q < 2; q++) {
			const C = B.slice();
			for (let j = 0; j < rows; j++)
				for (let b = 0; b < FN; b++) {
					const k = j * FN + b;
					B[k] = Math.max(
						B0[k] - 0.0005,
						(C[k] * 2 +
							C[j * FN + ((b + 1) % FN)] +
							C[j * FN + ((b + FN - 1) % FN)] +
							C[Math.max(0, j - 1) * FN + b] +
							C[Math.min(rows - 1, j + 1) * FN + b]) /
							6,
					);
				}
		}
		const X = p.pos;
		const Bs = p.baseS;
		const P0 = p.base;
		const Q = p.rest;
		for (let i = 0; i < p.n * 3; i += 3) {
			const yb = P0[i + 1];
			const w =
				smooth(s0[1] - 0.045, s0[1] - 0.09, yb) *
				smooth(cr0 - 0.015, cr0 + 0.05, yb) *
				(1 - smooth(s0[0] * 0.74, s0[0] * 0.92, Math.abs(P0[i])) * smooth(s0[1] - 0.2, s0[1] - 0.12, yb));
			if (w <= 0 || (Math.abs(P0[i]) > s0[0] + 0.014 && yb > s0[1] - 0.16)) continue;
			const x = X[i];
			const z = X[i + 2] - z0;
			const r = Math.hypot(x, z) || 1e-6;
			const a = Math.atan2(x, z);
			const own =
				Math.abs(Q[i] - P0[i]) + Math.abs(Q[i + 2] - P0[i + 2]) > 1e-5
					? r - Math.hypot(Bs[i], Bs[i + 2] - z0)
					: Math.hypot(Q[i], Q[i + 2] - z00) -
						ringAt(plain(), avg.rows, avg.y0, Q[i + 1], Math.atan2(Q[i], Q[i + 2] - z00));
			const cap =
				(p.long && p.layer >= 5 ? (p.off || 0.012) * 1.1 + 0.006 : (p.off || 0.012) * 1.6 + 0.012) *
					(p.layer >= 5 ? (1 - 0.32 * Math.min(1, fat)) * (1 - 0.3 * small) : 1) +
				(p.extra ? p.extra(Q[i + 1]) * p.keep(fat, Math.atan2(Q[i], Q[i + 2] - z00)) : 0);
			const own1 = yb < cr0 + 0.16 && own > cap ? lerp(cap, own, smooth(cr0 + 0.09, cr0 + 0.16, yb)) : own;
			const t =
				ringAt(B, rows, y0, Bs[i + 1], a) +
				(p.layer >= 5 ? Math.max(own1, Math.round(p.uv[(i / 3) * 2]) === 2 ? 0.0022 : 0.0062) : own1) *
					room; /* the lining stays behind the cloth */
			const k = lerp(r, t, w) / r;
			X[i] = x * k;
			X[i + 2] = z * k + z0;
		}
		const U = ringOf([p], trunk, y0, rows, z0, 1);
		made.set(p, U);
		if (p.long) {
			const hemY = W([0, p.long, 0], '')[1];
			const yL = hemY - 0.06;
			const early = p.drape.side < 0.5 ? 0.055 : 0;
			const nL = Math.ceil((cr + 0.02 + early - yL) / FH) + 1;
			if (nL > 6) {
				const low = (q, i) => {
					const y = q.base[i + 1];
					return (
						y < cr0 + 0.06 + early &&
						Math.abs(q.base[i]) < s0[0] + 0.16 &&
						q.nor[i] * q.rest[i] + q.nor[i + 2] * (q.rest[i + 2] - z00) > 0
					);
				};
				const V = ringOf([p], low, yL, nL, z0, 1);
				const top = new Float32Array(FN);
				const G = new Float32Array(nL * FN);
				const xt = (y, b) =>
					p.extra
						? p.extra(p.long + ((y - hemY) * (cr0 - p.long)) / Math.max(0.05, cr - hemY)) *
							p.keep(fat, (b / FN) * TAU)
						: 0;
				for (let b = 0; b < FN; b++)
					for (let j = 0; j < 12; j++) top[b] = Math.max(top[b], U[j * FN + b] - xt(y0 + j * FH, b));
				for (let j = 0; j < nL; j++)
					for (let b = 0; b < FN; b++) {
						const v = V[j * FN + b];
						G[j * FN + b] = v && top[b] ? Math.max(0, top[b] + xt(yL + j * FH, b) - v) : -1;
					}
				for (let q = 0; q < 3; q++) {
					const C = G.slice();
					for (let j = 0; j < nL; j++)
						for (let b = 0; b < FN; b++) {
							let s = 0;
							let n = 0;
							for (const k of [
								j * FN + b,
								j * FN + ((b + 1) % FN),
								j * FN + ((b + FN - 1) % FN),
								Math.max(0, j - 1) * FN + b,
								Math.min(nL - 1, j + 1) * FN + b,
							])
								if (C[k] >= 0) {
									s += C[k];
									n++;
								}
							if (n) G[j * FN + b] = s / n;
						}
				}
				for (let k = 0; k < G.length; k++) if (G[k] < 0) G[k] = 0;
				for (let i = 0; i < p.n * 3; i += 3) {
					if (P0[i + 1] > cr0 + early || Math.abs(P0[i]) > s0[0] + 0.16) continue;
					const x = X[i];
					const z = X[i + 2] - z0;
					const l = Math.hypot(x, z) || 1e-6;
					const d =
						ringAt(G, nL, yL, Bs[i + 1], Math.atan2(x, z)) *
						(early ? smooth(cr0 + 0.055, cr0 - 0.01, P0[i + 1]) : smooth(cr0 + 0.005, cr0 - 0.07, P0[i + 1]));
					if (d > 1e-5) {
						X[i] = x * (1 + d / l);
						X[i + 2] = z * (1 + d / l) + z0;
					}
				}
			}
		}
		out.push((y, a) => {
			if (y > sh[1] - 0.035 || y < y0 + 0.01) return 0;
			const f = Math.round((y - y0) / FH) * FN;
			const b = Math.round((a / TAU + 1) * FN) % FN;
			return U[f + b] ? ringAt(U, rows, y0, y, a) || U[f + b] : 0;
		});
	}
	return out;
}
// Which points sit on an open edge
const rims = new WeakMap();
function rimOf(p) {
	let R = rims.get(p.idx);
	if (R) return R;
	const P = p.rest || p.pos;
	const w = new Int32Array(p.n);
	const id = new Map();
	const q = v => Math.round(v * 2e4) + 65536;
	for (let i = 0; i < p.n; i++) {
		const k = (q(P[i * 3]) * 131072 + q(P[i * 3 + 1])) * 131072 + q(P[i * 3 + 2]);
		const v = id.get(k);
		if (v === undefined) {
			id.set(k, i);
			w[i] = i;
		} else w[i] = v;
	}
	const E = new Map();
	const I = p.idx;
	for (let i = 0; i < I.length; i += 3)
		for (let e = 0; e < 3; e++) {
			const a = w[I[i + e]];
			const b = w[I[i + ((e + 1) % 3)]];
			const k = a < b ? a * 65536 + b : b * 65536 + a;
			E.set(k, (E.get(k) || 0) + 1);
		}
	const on = new Uint8Array(p.n);
	for (const [k, c] of E)
		if (c === 1) {
			on[Math.floor(k / 65536)] = 1;
			on[k % 65536] = 1;
		}
	R = new Uint8Array(p.n);
	const live = new Uint8Array(p.n);
	for (const v of I) live[v] = 1;
	for (let i = 0; i < p.n; i++) R[i] = live[i] ? 1 + on[w[i]] : 0;
	rims.set(p.idx, R);
	return R;
} // 0 unused, 1 inside, 2 edge
// Points of one garment sorted into boxes
const CELL = 0.03;
function boxes(q) {
	const R = rimOf(q);
	const P = q.pos;
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	for (let i = 0; i < q.n; i++)
		if (R[i])
			for (let c = 0; c < 3; c++) {
				const v = P[i * 3 + c];
				if (v < lo[c]) lo[c] = v;
				if (v > hi[c]) hi[c] = v;
			}
	const n = lo.map((v, c) => Math.floor((hi[c] - v) / CELL) + 1);
	const start = new Int32Array(n[0] * n[1] * n[2] + 1);
	const at = i =>
		(Math.floor((P[i * 3] - lo[0]) / CELL) * n[1] + Math.floor((P[i * 3 + 1] - lo[1]) / CELL)) * n[2] +
		Math.floor((P[i * 3 + 2] - lo[2]) / CELL);
	for (let i = 0; i < q.n; i++) if (R[i]) start[at(i) + 1]++;
	for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
	const fill = start.slice();
	const pts = new Float32Array(start[start.length - 1] * 4);
	for (let i = 0; i < q.n; i++)
		if (R[i]) {
			const k = fill[at(i)]++ * 4;
			pts[k] = P[i * 3];
			pts[k + 1] = P[i * 3 + 1];
			pts[k + 2] = P[i * 3 + 2];
			pts[k + 3] = R[i] - 1;
		}
	return { lo, hi, n, start, pts };
}

export function tuck(list, order) {
	// order: keys from inside to outside; anything else ranks by its own layer
	const rank = p => p.layer ?? order.indexOf(p.key);
	const made = new Map();
	const grid = q => made.get(q) || made.set(q, boxes(q)).get(q);
	for (const p of list) {
		if (p.kind === 'hair' || p.kind === 'flat' || p.kind === 'face') continue;
		const r = rank(p);
		const under = p.key === 'shoes' && !p.boot;
		const over = under
			? list.filter(q => q.key === 'legs' && q.cover && !q.skirt)
			: list.filter(
					q =>
						q !== p &&
						q.kind === 'cloth' &&
						rank(q) > r &&
						(q.key !== 'shoes' || p.kind === 'skin' || (q.boot && !p.skirt)),
				);
		const skin = p.kind === 'skin' || (p.kind === 'cloth' && (p.layer ?? 9) <= 1.2);
		const foot = skin && list.foot !== undefined && !list.some(q => q.bare) ? list.foot : -9;
		const soles =
			skin && list.foot !== undefined && list.some(q => q.one && q.key === 'shoes')
				? [1, -1].map(sd => {
						const l = list.filter(q => q.key === 'shoes' && (!q.one || q.one === sd));
						return l.length && !l.some(q => q.bare) ? list.foot : -9;
					})
				: null;
		if (!over.length && foot < 0 && !soles) continue;
		const known = over.filter(q => q.cover);
		const Gs = over
			.filter(q => !q.cover && !q.bare && (!q.gear || q.key === 'shoes'))
			.map(q =>
				q.glassY === undefined
					? grid(q)
					: { ...grid(q), glassY: q.glassY, glassX: q.glassX, glassL: q.glassL },
			);
		const hid = new Uint8Array(p.n);
		const X = p.pos;
		const N = p.nor;
		const Q = p.rest;
		const back = skin ? -0.045 : -0.012;
		const reach = skin ? 0.12 : 0.075;
		const gap = skin ? 0.022 : 0.055;
		const hemAt = p.key === 'top' && !p.long && p.drape ? p.drape.hem : null;
		const seat =
			!skin && ((p.key === 'legs' && !p.skirt) || hemAt !== null)
				? known.filter(q => q.seat && q.full).map(q => covers(q.full, Q, p.n, false))
				: [];
		const midZ = seat.length
			? (() => {
					let s = 0;
					let n = 0;
					for (let i = 0; i < p.n; i++)
						if (hemAt === null || (Q[i * 3 + 1] < hemAt + 0.16 && Math.abs(Q[i * 3]) < 0.2)) {
							s += Q[i * 3 + 2];
							n++;
						}
					return s / (n || 1);
				})()
			: 0;
		const KC = known.map(q => open(q, covers(q.cover, Q, p.n, skin), Q));
		const KH = known.map((q, j) => (q.hide ? open(q, covers(q.hide, Q, p.n, skin), Q) : KC[j]));
		for (let i = 0; i < p.n; i++) {
			const i3 = i * 3;
			const x = X[i3];
			const y = X[i3 + 1];
			const z = X[i3 + 2];
			if (Q[i3 + 1] < (soles ? soles[Q[i3] < 0 ? 1 : 0] : foot)) {
				hid[i] = 1;
				continue;
			}
			const nx = N[i3];
			const ny = N[i3 + 1];
			const nz = N[i3 + 2];
			let deep = -9;
			let gone = -9;
			for (let j = 0; j < known.length; j++) {
				const q = known[j];
				const d = KC[j][i];
				if (d > deep) deep = d;
				const e = KH[j][i];
				if (
					e > gone &&
					!(
						q.glassY > Q[i3 + 1] ||
						(Math.abs(Q[i3]) > q.glassX && Q[i3 + 1] > q.glassL)
					) /* seen through it */ &&
					!(p.skirt && p.hemY && q.layer > p.layer && Q[i3 + 1] < p.hemY + 0.16)
				)
					gone = e;
			}
			if (p.hold?.[i]) continue;
			let hit = gone > (under ? 0.034 : skin ? 0.014 : 0.02);
			let close = 9;
			if (!hit)
				for (const G of Gs) {
					const { lo, hi, n, start, pts } = G;
					if (G.glassY > Q[i3 + 1] || (Math.abs(Q[i3]) > G.glassX && Q[i3 + 1] > G.glassL)) continue;
					if (
						x < lo[0] - reach ||
						x > hi[0] + reach ||
						y < lo[1] - reach ||
						y > hi[1] + reach ||
						z < lo[2] - reach ||
						z > hi[2] + reach
					)
						continue;
					let rim = 9;
					let best = 9;
					const scan = (px, py, pz, first) => {
						const cx = Math.floor((px - lo[0]) / CELL);
						const cy = Math.floor((py - lo[1]) / CELL);
						const cz = Math.floor((pz - lo[2]) / CELL);
						for (let a = Math.max(0, cx - 1); a <= cx + 1 && a < n[0]; a++)
							for (let b = Math.max(0, cy - 1); b <= cy + 1 && b < n[1]; b++) {
								const row = (a * n[1] + b) * n[2];
								const c0 = Math.max(0, cz - 1);
								const c1 = Math.min(n[2] - 1, cz + 1);
								if (c1 < c0) continue;
								for (let k = start[row + c0] * 4, e = start[row + c1 + 1] * 4; k < e; k += 4) {
									const dx = pts[k] - x;
									const dy = pts[k + 1] - y;
									const dz = pts[k + 2] - z;
									const dd = dx * dx + dy * dy + dz * dz;
									if (first && pts[k + 3] && dd < rim * rim) rim = Math.sqrt(dd);
									if (dd >= best * best) continue;
									const h = dx * nx + dy * ny + dz * nz;
									if (h > back && dd - h * h < 0.001156) best = Math.sqrt(dd);
								}
							}
					};
					scan(x, y, z, true);
					if (best < close) close = best;
					if (rim <= gap) continue;
					for (let h = 0.045; best >= reach && h < reach + 0.01; h += 0.045)
						scan(x + nx * h, y + ny * h, z + nz * h, false);
					if (best < reach) {
						hit = true;
						if (close < 0.035) break;
					}
				}
			if (skin && (close < 0.035 || deep > -0.012)) {
				const k =
					(close < 0.035 ? 0.0065 : 0.0065 * smooth(-0.012, 0.006, deep)) +
					(Math.abs(Q[i3]) < 0.17 ? 0.012 * smooth(0.012, 0.07, deep) : 0);
				X[i3] -= nx * k;
				X[i3 + 1] -= ny * k;
				X[i3 + 2] -= nz * k;
			} else if (
				seat.length &&
				Q[i3 + 2] < midZ - 0.012 &&
				(hemAt === null || (Q[i3 + 1] < hemAt + 0.16 && Math.abs(Q[i3]) < 0.2))
			) {
				let d = -9;
				for (const c of seat) if (c[i] > d) d = c[i];
				const k =
					(hemAt === null ? 0.019 : 0.015 * smooth(hemAt + 0.16, hemAt + 0.08, Q[i3 + 1])) *
					smooth(0.0, 0.03, d) *
					smooth(0.05, 0.45, Math.abs(nz)) *
					smooth(midZ - 0.012, midZ - 0.045, Q[i3 + 2]) *
					(nz < 0 ? 1 : -1);
				if (k) {
					X[i3] -= nx * k;
					X[i3 + 1] -= ny * k;
					X[i3 + 2] -= nz * k;
				}
			}
			hid[i] = hit ? 1 : 0;
		}
		if (hemAt !== null)
			for (const q of known) {
				const h = q.layer >= 5 && !q.long && q.drape?.hem;
				if (!h || hemAt > h + 0.014 || hemAt < h - 0.035) continue;
				const up = h + 0.014 - hemAt;
				const CV = covers((x, y, z, s) => (q.full || q.cover)(x, Math.max(y, h + 0.05), z, s), Q, p.n, false);
				for (let i = 0; i < p.n; i++) {
					const i3 = i * 3;
					if (Math.abs(Q[i3]) > 0.24 || Q[i3 + 1] > h + 0.17) continue;
					const w = smooth(0.004, 0.026, CV[i]);
					if (!w) continue;
					X[i3 + 1] += up * w * smooth(h + 0.07, hemAt + 0.01, Q[i3 + 1]);
					const dx = X[i3];
					const dz = X[i3 + 2] - 0.004;
					const l = Math.hypot(dx, dz) || 1;
					const k = 0.012 * w * smooth(h + 0.17, h + 0.1, Q[i3 + 1]);
					X[i3] -= (dx / l) * k;
					X[i3 + 2] -= (dz / l) * k;
				}
				break;
			}
		const I = p.idx;
		const o = [];
		for (let i = 0; i < I.length; i += 3)
			if (!(hid[I[i]] && hid[I[i + 1]] && hid[I[i + 2]])) o.push(I[i], I[i + 1], I[i + 2]);
		p.idx = o;
	}
}
export function geometry(ps) {
	// join surfaces that share a material
	let n = 0;
	let m = 0;
	for (const p of ps) {
		n += p.n;
		m += p.idx.length;
	}
	const g = new THREE.BufferGeometry();
	const A = {
		pos: new Float32Array(n * 3),
		nor: new Float32Array(n * 3),
		rest: new Float32Array(n * 3),
		uv: new Float32Array(n * 2),
		si: new Float32Array(n * 4),
		sw: new Float32Array(n * 4),
	};
	const idx = new Uint32Array(m);
	let a = 0;
	let b = 0;
	for (const p of ps) {
		A.pos.set(p.pos, a * 3);
		A.nor.set(p.nor, a * 3);
		A.rest.set(p.rest || p.pos, a * 3);
		A.uv.set(p.uv, a * 2);
		A.si.set(p.si, a * 4);
		A.sw.set(p.sw, a * 4);
		for (let i = 0; i < p.idx.length; i++) idx[b + i] = p.idx[i] + a;
		a += p.n;
		b += p.idx.length;
	}
	g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3));
	g.setAttribute('normal', new THREE.BufferAttribute(A.nor, 3));
	g.setAttribute('aRest', new THREE.BufferAttribute(A.rest, 3));
	g.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2));
	g.setAttribute('skinIndex', new THREE.BufferAttribute(A.si, 4));
	g.setAttribute('skinWeight', new THREE.BufferAttribute(A.sw, 4));
	g.setIndex(new THREE.BufferAttribute(idx, 1));
	if (ps.length === 1 && ps[0].morphs.length) {
		const M = ps[0].morphs;
		const none = new Float32Array(n * 3);
		g.morphAttributes.position = Array.from(
			{ length: Math.ceil(M.length / 20) * 20 },
			(_, i) => new THREE.BufferAttribute(M[i] || none, 3),
		);
		g.morphTargetsRelative = true;
	}
	return g;
}
