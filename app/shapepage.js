// "Shape it": a garment is changed by pulling round handles on the figure
import * as THREE from 'three';
import { makeLens } from './lens.js';
import { cleanPull } from './catalog.js';
import { SHAPES, MOST, each } from '../z/holes.js';
import { makeHints, faceBox } from './hints.js';
import { measure, suitLeg, flareKeep, upperEdge } from '../z/wear.js';
import { smooth as soft, bump } from '../z/avatar.js'; // the maker's own curves, so the preview lands where the build does

const TAU = Math.PI * 2;
const lim = (v, a = -1, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const DRESSY = /dress|pinafore|tunic/;
const NECKSIDE = 1.45;
const SLEEVE = 3;
const SIDE = { front: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2 };
const SLIT = { left: Math.PI / 2, right: -Math.PI / 2, front: 0.62, back: Math.PI };
// a value from -1 to 1 between "as made" and its two ends, in metres, and back
const span = (made, plus, minus) => ({
	made,
	at: v => (v > 0 ? mix(made, plus, v) : mix(made, minus, -v)),
	of: y => {
		const d = plus - made;
		const t = d ? (y - made) / d : 0;
		if (t > 0) return lim(t, 0, 0.97);
		const u = minus - made;
		return u ? -lim((y - made) / u, 0, 0.97) : 0;
	},
});
// "as made" worked out again from what is seen now and the pull that is already in it
const unmade = (now, p, ends) => {
	const v = lim(p || 0, -0.97, 0.97);
	const e = ends(now);
	return v ? (now - (v > 0 ? e[0] : e[1]) * Math.abs(v)) / (1 - Math.abs(v)) : now;
};

// a garment on the finished figure, opened for pulling
const SKIRTS = ['pleats', 'ruffle', 'long', 'slit', 'mermaid'];
// tops, dresses, jackets, coats and skirts; no trousers
export const canPull = (c, slot) => {
	if (!(slot in NAMES)) return false;
	const s = c[slot]?.s;
	return !!s && s !== 'none' && (slot !== 'legs' || SKIRTS.includes(s));
};
export function openGarment(hero, slot, pull = {}, style = '') {
	const mesh = hero.meshes?.find(q => q.name === slot + '_CLOTH');
	if (!mesh) return null;
	const m = measure(hero.av.B);
	const G = mesh.geometry;
	const P = G.attributes.position;
	const U = G.attributes.uv;
	const n = P.count;
	const worn = P.array.slice();
	const from = G.attributes.aRest.array;
	const dir = new Float32Array(n);
	const arm = new Uint8Array(n);
	const cz = y => m.trunk.c(y)[1];
	const old = { ...pull };
	let top = -9;
	for (let i = 0; i < n; i++) {
		const x = from[i * 3];
		const y = from[i * 3 + 1];
		const z = from[i * 3 + 2];
		arm[i] = Math.floor(U.getX(i)) === SLEEVE || (Math.abs(x) > m.ax + 0.05 && y > m.waist) ? 1 : 0;
		dir[i] = Math.atan2(x, z - cz(y));
		if (!arm[i]) top = Math.max(top, y);
	}

	const J0 = hero.av.B.J;
	const J1 = hero.av.J;
	const table = (L, e) =>
		L.map(k => 'J_Bip_' + k)
			.filter(k => J0[k] && J1[k])
			.map(k => [J0[k][e], J1[k][e]])
			.sort((a, b) => a[0] - b[0])
			.filter((v, i, A) => !i || v[0] - A[i - 1][0] > 0.02);
	const via = T => x => {
		let i = 1;
		while (i < T.length - 1 && x > T[i][0]) i++;
		const [a, b] = [T[i - 1], T[i]];
		return a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
	};
	const tall = via(
		table(['L_Foot', 'L_LowerLeg', 'C_Hips', 'C_Chest', 'C_UpperChest', 'C_Neck', 'C_Head'], 1),
	);
	const reach = via(table(['L_UpperArm', 'L_LowerArm', 'L_Hand'], 0));
	const across = 1;
	// lowest and highest point of the body part in 48 directions, and which point it is
	const N = 48;
	const ring = up => {
		const v = new Float32Array(N).fill(up ? -9 : 9);
		const who = new Int32Array(N).fill(-1);
		for (let i = 0; i < n; i++) {
			if (arm[i]) continue;
			const k = (Math.round((dir[i] / TAU) * N) + N) % N;
			const y = from[i * 3 + 1];
			if (up ? y > v[k] : y < v[k]) {
				v[k] = y;
				who[k] = i;
			}
		}
		const has = who.map(w => (w >= 0 ? 1 : 0));
		for (let k = 0; k < N; k++)
			if (!has[k])
				for (let d = 1; d < N; d++) {
					const a = (k + d) % N;
					const b = (k - d + N) % N;
					const c = has[a] ? a : has[b] ? b : -1;
					if (c >= 0) {
						v[k] = v[c];
						who[k] = who[c];
						break;
					}
				}
		return {
			who,
			at: a => {
				const x = ((((a / TAU) % 1) + 1) % 1) * N;
				const i = Math.floor(x) % N;
				return mix(v[i], v[(i + 1) % N], x - Math.floor(x));
			},
			max: Math.max(...v),
		};
	};
	const low = ring(0);
	const high = ring(1);
	const dressy = DRESSY.test(style); // tops that hang like a skirt; the maker calls them dress
	const now = low.at(0);
	const long = slot === 'legs' || now < m.crotch - 0.04;
	const leg = Math.min(suitLeg(m), m.crotch - 0.02);
	const hemEnds = h =>
		long
			? [
					Math.min(h, m.an[1] + 0.03),
					slot === 'legs' || dressy
						? h /* shorter is left to the Length option */
						: Math.max(h, slot === 'outer' ? m.ch[1] + 0.03 : leg),
				]
			: [Math.min(h, m.crotch - 0.13), Math.max(h, m.ch[1] + 0.015)];
	const hem0 = unmade(now, pull.hem, hemEnds);
	const hem = span(hem0, ...hemEnds(hem0));
	const hold = Math.min(top - 0.02, Math.max(m.waist, low.max + 0.1));
	// the sleeve: how far along the arm a point sits (0 shoulder, 1 end), and how far the end can go
	const sh = m.sh;
	const wr = m.wr;
	const x0 = sh[0] - 0.012;
	let x1 = 0;
	for (let i = 0; i < n; i++) if (arm[i]) x1 = Math.max(x1, Math.abs(from[i * 3]));
	const has = x1 > x0 + 0.05;
	const share = (x1 - sh[0]) / (wr[0] - sh[0]);
	const armEnds = v => [Math.max(v, 0.985), Math.min(v, 0.13)];
	const arm0 = has ? unmade(share, pull.arm, armEnds) : 0;
	const len = span(arm0, ...armEnds(arm0));
	const along = x => lim((Math.abs(x) - x0) / (x1 - x0), 0, 1);
	const axis = x => {
		const t = lim((Math.abs(x) - sh[0]) / (wr[0] - sh[0]), 0, 1);
		return [mix(sh[1], wr[1], t), mix(sh[2], wr[2], t)];
	};
	// widths in metres; the same sums as pullBody and pullArm in z/wear.js
	const puffTo = p => mix(0.17, 0.96, lim((p.puffEnd ?? 0) * 0.5 + 0.5, 0, 1));
	const keep = (p, a) =>
		slot === 'legs' || (slot === 'top' && dressy)
			? flareKeep(
					m,
					hem.at(p.hem || 0),
					hero.av.list.fat || 0,
					(p.flare || 0) * (slot === 'legs' ? 0.13 : 0.095),
					a,
				)
			: 1;
	const body = (p, y, a) => {
		const b = bodyAll(p, y);
		return b > 0 ? b * keep(p, a) : b;
	};
	const bodyAll = (p, y) => {
		if (slot === 'legs')
			return Math.max(-0.02, (p.flare || 0) * 0.13) * soft(m.crotch + 0.05, Math.min(now, m.crotch - 0.1), y);
		const w = p.waist || 0;
		const f = p.flare || 0;
		return (
			w * (w > 0 ? 0.045 : 0.012 * soft(now + 0.015, now + 0.075, y)) * bump(y, m.waist + 0.015, 0.1) +
			f * (f > 0 ? 0.095 : 0.01) * soft(m.waist + 0.09, now, y) ** 1.35
		);
	};
	const wide = (p, v, q) => {
		const g = (k, w) => (p[k] || 0) * ((p[k] || 0) > 0 ? w : 0.01);
		const e = puffTo(p);
		const pf = lim(p.puff || 0, 0, 1);
		const s = 1 - 0.62 * Math.max(0, -Math.cos(q));
		return (
			pf *
				mix(0.03, 0.115, pf) *
				Math.sin(Math.PI * lim(v / e, 0, 1)) ** 0.62 *
				soft(0, 0.09, v) *
				(v < e ? 1 : 0) *
				mix(1, s, 0.5) +
			g('a1', 0.05) * bump(v, 0.16, 0.3) +
			(g('a2', 0.065) * bump(v, 0.52, 0.34) + g('a3', 0.105) * soft(0.52, 1, v) ** 1.3) * s
		);
	};
	const stop = long && slot !== 'outer' ? Math.max(now, suitLeg(m)) + 0.004 : 9;
	const level = p => 1 - soft(0, 0.35, p.hem || 0);
	const line = (p, a) =>
		Math.min(
			stop,
			hem.at(p.hem || 0) +
				(low.at(a) - now) * (long && slot !== 'legs' ? level(p) - level(old) : 0) +
				(p.slant || 0) * 0.085 * Math.sin(a) -
				(p.back || 0) * 0.115 * soft(0.35, -0.8, Math.cos(a)),
		);
	const neck = (p, a) => {
		if (p.top) return upperEdge(m, p)(a);
		const e = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
		const d = p.deep || 0;
		const w =
			p.cut === 'v'
				? Math.max(0, 1 - e / 1.15)
				: p.cut === 'square'
					? soft(0.92, 0.74, e)
					: soft(1.35, 0.1, e);
		return (
			-d * (d > 0 ? 0.15 : 0.02) * w -
			Math.max(0, p.wide || 0) * 0.04 * soft(2.7, 1.5, e) * mix(0.8, 1, soft(0.1, 0.9, e))
		);
	};
	// the point on a sleeve nearest to a place along the arm, on its upper and on its lower side
	const spot = (v, up) => {
		let best = -1;
		let b = 9;
		for (let i = 0; i < n; i++) {
			if (!arm[i] || from[i * 3] < 0) continue;
			const c = axis(from[i * 3]);
			const d = Math.abs(along(from[i * 3]) - v) * 4 - (up ? 1 : -1) * (from[i * 3 + 1] - c[0]) * 3;
			if (d < b) {
				b = d;
				best = i;
			}
		}
		return best;
	};
	const V = new THREE.Vector3();
	const put = (i, out) => {
		mesh.getVertexPosition(i, V);
		return out.copy(V).applyMatrix4(mesh.matrixWorld);
	};
	const SPOTS = has
		? Object.fromEntries(
				[
					['cuff', 0.97],
					['elbow', 0.52],
					['puff', Math.max(0.12, puffTo(pull) * 0.45)],
				].map(([k, v]) => [k, [spot(v, 1), spot(v, 0)]]),
			)
		: {};
	const Y0 = m.ch[1] - 0.12;
	const DY = 0.012;
	const NY = Math.max(2, Math.ceil((top + 0.03 - Y0) / DY));
	const NA = 64;
	let RT = null;
	const bodyR = (y, a) => {
		if (!RT) {
			RT = new Float32Array((NY + 1) * NA);
			for (let j = 0; j <= NY; j++)
				for (let k = 0; k < NA; k++) RT[j * NA + k] = m.trunk.r(Y0 + j * DY, (k / NA) * TAU);
		}
		const f = lim((y - Y0) / DY, 0, NY - 0.001);
		const j = Math.floor(f);
		const q = ((((a / TAU) % 1) + 1) % 1) * NA;
		const k = Math.floor(q) % NA;
		const n = (k + 1) % NA;
		const s = q - Math.floor(q);
		return mix(
			mix(RT[j * NA + k], RT[j * NA + n], s),
			mix(RT[j * NA + NA + k], RT[j * NA + NA + n], s),
			f - j,
		);
	};
	const ringAt = (r, a) => r.who[(Math.round((a / TAU) * N) + N) % N];
	const waistAt = (() => {
		let best = -1;
		let b = 9;
		for (let i = 0; i < n; i++) {
			if (arm[i]) continue;
			const d = Math.abs(from[i * 3 + 1] - m.waist - 0.015) * 4 + near(dir[i], Math.PI / 2);
			if (d < b) {
				b = d;
				best = i;
			}
		}
		return best;
	})();
	const slitEnds = p => {
		const h = hem.at(p.hem || 0);
		const bare = slot === 'legs' || (slot === 'top' && dressy);
		const top = Math.max(h + (bare ? 0.03 : 0.06), bare ? leg : m.waist - 0.03);
		return [Math.min(h + 0.05, top - 0.006), top];
	};
	const slitAt = p => {
		const a = SLIT[p.slit] ?? 0;
		const [lo, hi] = slitEnds(p);
		const y = mix(lo, hi, (p.slitTo || 0) * 0.5 + 0.5);
		let best = -1;
		let b = 9;
		for (let i = 0; i < n; i++) {
			if (arm[i]) continue;
			const d = Math.abs(from[i * 3 + 1] - y) * 6 + near(dir[i], a);
			if (d < b) {
				b = d;
				best = i;
			}
		}
		return best;
	};
	// a finger's way in the world, in the measures of the unshaped garment
	const back = (k, d) => {
		d.divideScalar(hero.group.scale.y);
		if (SPOTS[k]) return d.divideScalar((reach(wr[0]) - reach(sh[0])) / (wr[0] - sh[0]));
		const y = k === 'neck' || k === 'neckside' || k === 'nape' ? high.at(0) : k === 'waist' ? m.waist : now;
		d.y /= (tall(y + 0.05) - tall(y - 0.05)) / 0.1;
		d.x /= across;
		d.z /= across;
		return d;
	};
	return {
		back,
		m,
		long,
		sleeves: has,
		hem,
		len,
		now,
		neckline: high.at(0) > m.ch[1] + 0.02 && slot !== 'legs',
		armSpan: wr[0] - sh[0],
		share,
		slitEnds,
		at(k, out, p) {
			const i =
				k in SIDE
					? ringAt(low, SIDE[k])
					: k === 'neck'
						? ringAt(high, 0)
						: k === 'neckside'
							? ringAt(high, NECKSIDE)
							: k === 'nape'
								? ringAt(high, Math.PI)
								: k === 'waist'
									? waistAt
									: k === 'slit'
										? slitAt(p || old)
										: SPOTS[k]?.[0];
			return i >= 0 ? put(i, out) : null;
		},
		// openings
		spotOf(c, out) {
			let best = -1;
			let b = 9;
			for (let i = 0; i < n; i++) {
				const d = Math.hypot(from[i * 3] - c[0], from[i * 3 + 1] - c[1], from[i * 3 + 2] - c[2]);
				if (d < b) {
					b = d;
					best = i;
				}
			}
			return best < 0 ? null : put(best, out);
		},
		seen(cam) {
			const N = G.attributes.normal;
			const L = [];
			const M = new THREE.Vector3();
			const A = new THREE.Vector3();
			const Q = new THREE.Vector3();
			for (let i = 0; i < n; i += 1) {
				if (low.at(dir[i]) > from[i * 3 + 1] - 0.002 && !arm[i]) continue;
				put(i, A);
				M.fromBufferAttribute(N, i);
				mesh.applyBoneTransform(i, Q.fromBufferAttribute(P, i).add(M));
				Q.applyMatrix4(mesh.matrixWorld).sub(A);
				if (Q.dot(M.copy(cam.position).sub(A)) <= 0) continue;
				A.project(cam);
				L.push([i, A.x, A.y, A.z]);
			}
			return L;
		},
		under(L, x, y, wide) {
			let T = [
				[-1, 9],
				[-1, 9],
				[-1, 9],
			];
			for (const q of L) {
				const d = Math.hypot((q[1] - x) * wide, q[2] - y) + (q[3] > 0.999 ? 9 : 0);
				if (d < T[2][1]) {
					T[2] = [q[0], d];
					T.sort((a, b) => a[1] - b[1]);
				}
			}
			if (T[0][0] < 0 || T[0][1] > 0.25) return null;
			T = T.filter(t => t[0] >= 0 && t[1] < T[0][1] + 0.05);
			let s = 0;
			const c = [0, 0, 0];
			for (const [i, d] of T) {
				const w = 1 / (d + 0.002);
				s += w;
				for (let e = 0; e < 3; e++) c[e] += from[i * 3 + e] * w;
			}
			const i = T[0][0];
			const v = c.map(e => e / s);
			let a = dir[i];
			if (arm[i]) {
				const q = axis(from[i * 3]);
				a = v[2] >= q[1] ? 0 : Math.PI;
			}
			return { p: v.map(e => Math.round(e * 1000)), a: Math.round((a * 180) / Math.PI) };
		},
		// which way "wider" and "longer" point in the world at a sleeve handle
		ways(k) {
			const [a, b] = SPOTS[k];
			const p = put(a, new THREE.Vector3());
			const q = put(b, new THREE.Vector3());
			const e = put(SPOTS.cuff[0], new THREE.Vector3());
			const s = put(SPOTS.puff[0], new THREE.Vector3());
			return { out: p.sub(q).normalize(), on: e.sub(s).normalize() };
		},
		// the points as they would be with this pull, without a build
		preview(p) {
			const A = P.array;
			const dl = len.at(p.arm || 0) - len.at(old.arm || 0);
			for (let i = 0; i < n; i++) {
				const x = from[i * 3];
				const y = from[i * 3 + 1];
				const z = from[i * 3 + 2];
				let X = x;
				let Y = y;
				let Z = z;
				if (arm[i]) {
					const v = along(x);
					const c = axis(x);
					const q = Math.atan2(z - c[1], y - c[0]);
					const w = wide(p, v, q) - wide(old, v, q);
					Y += Math.cos(q) * w;
					Z += Math.sin(q) * w;
					X += Math.sign(x) * dl * (wr[0] - sh[0]) * v;
				} else {
					const a = dir[i];
					const h = low.at(a);
					const t = lim((hold - y) / Math.max(0.02, hold - h), 0, 1.05);
					const o = body(p, y, a) - body(old, y, a);
					const k = high.at(a);
					X += Math.sin(a) * o;
					Z += Math.cos(a) * o;
					Y += (line(p, a) - line(old, a)) * t;
					const s = (neck(p, a) - neck(old, a)) * soft(m.ch[1] - 0.06, k, y);
					if (Math.abs(s) > 0.0004) {
						const y2 = Math.max(Math.min(y, m.ch[1] - 0.035), y + s);
						const R = Math.hypot(x, z - cz(y)) + bodyR(y2, a) - bodyR(y, a);
						X = Math.sin(a) * R;
						Z = cz(y2) + Math.cos(a) * R;
						Y += y2 - y;
					}
				}
				A[i * 3] =
					worn[i * 3] +
					(arm[i] ? Math.sign(x) * (reach(Math.abs(X)) - reach(Math.abs(x))) : (X - x) * across);
				A[i * 3 + 1] = worn[i * 3 + 1] + (arm[i] ? (Y - y) * across : tall(Y) - tall(y));
				A[i * 3 + 2] = worn[i * 3 + 2] + (Z - z) * across;
			}
			P.needsUpdate = true;
			mesh.boundingSphere = mesh.boundingBox = null;
		},
		reset() {
			P.array.set(worn);
			P.needsUpdate = true;
		},
	};
}

// The handles: which part they belong to, and what a finger does with them
const add = (f, k, v, a = -1, b = 1) => lim((f[k] || 0) + v, a, b);
const HANDLES = {
	front: ['hem', 'Pull the hem', (d, f, g) => ({ hem: g.hem.of(g.now + d.y) })],
	left: [
		'hem',
		'Pull the hem on one side',
		(d, f, g, q) =>
			q.both
				? { hem: g.hem.of(g.now + d.y), flare: add(f, 'flare', d.dot(q.out) / 0.095) }
				: { slant: add(f, 'slant', d.y / 0.085), flare: add(f, 'flare', d.dot(q.out) / 0.095) },
	],
	right: [
		'hem',
		'Pull the hem on the other side',
		(d, f, g, q) =>
			q.both
				? { hem: g.hem.of(g.now + d.y), flare: add(f, 'flare', d.dot(q.out) / 0.095) }
				: { slant: add(f, 'slant', -d.y / 0.085), flare: add(f, 'flare', d.dot(q.out) / 0.095) },
	],
	back: ['hem', 'Pull the hem at the back', (d, f) => ({ back: add(f, 'back', -d.y / 0.115) })],
	neck: [
		'neck',
		'Pull the neckline deeper',
		(d, f) =>
			f.top
				? { rise: add(f, 'rise', d.y / 0.035) }
				: { deep: add(f, 'deep', -d.y / ((f.deep || 0) - d.y > 0 ? 0.15 : 0.02)) },
	],
	neckside: [
		'neck',
		'Pull the neckline wider',
		(d, f, g, q) => ({ wide: add(f, 'wide', (d.dot(q.side) - d.y) / 0.09, 0) }),
	],
	nape: ['neck', 'Pull the edge at the back lower', (d, f) => ({ low: add(f, 'low', -d.y / 0.16, 0) })],
	cuff: [
		'sleeves',
		'Pull the end of the sleeve',
		(d, f, g, q) => ({
			arm: g.len.of(g.share + d.dot(q.on) / g.armSpan),
			a3: add(f, 'a3', d.dot(q.out) / 0.105),
		}),
	],
	elbow: [
		'sleeves',
		'Pull the sleeve at the elbow',
		(d, f, g, q) => ({ a2: add(f, 'a2', d.dot(q.out) / 0.065) }),
	],
	puff: [
		'sleeves',
		'Pull a puff at the shoulder',
		(d, f, g, q) => ({
			puff: add(f, 'puff', d.dot(q.out) / 0.1, 0),
			...(f.puff || d.dot(q.out) > 0.01 ? { puffEnd: add(f, 'puffEnd', d.dot(q.on) / 0.2) } : {}),
		}),
	],
	waist: ['waist', 'Pull the waist', (d, f, g, q) => ({ waist: add(f, 'waist', d.dot(q.out) / 0.045) })],
	hole: ['holes', 'Move the opening', () => ({})],
	holew: ['holes', 'Make the opening larger or smaller', () => ({})],
	slit: [
		'slit',
		'Pull the slit open further',
		(d, f, g) => {
			const [lo, hi] = g.slitEnds(f);
			return { slitTo: add(f, 'slitTo', (d.y * 2) / (hi - lo)) };
		},
	],
};
const NAMES = { top: 'Top', legs: 'Bottoms', outer: 'Jacket' };
const PARTS = {
	hem: 'Hem',
	neck: 'Neckline',
	sleeves: 'Sleeves',
	waist: 'Waist',
	slit: 'Slit',
	holes: 'Openings',
};
const EDGE = [
	['', 'Smooth'],
	['zigzag', 'Zigzag'],
	['scallop', 'Scalloped'],
	['torn', 'Torn'],
];
const CUT = [
	['', 'Round'],
	['v', 'V'],
	['square', 'Square'],
];
const HOLD = [
	['', 'As made'],
	['none', 'No straps'],
	['thin', 'Thin straps'],
	['wide', 'Wide straps'],
	['one', 'One shoulder'],
	['halter', 'Halter'],
];
const TOPPED = /^(tank|tee|longsleeve|crop|croptee|pinafore|dress|longdress|widedress)$/;
const SLITS = [
	['', 'None'],
	['left', 'Left'],
	['right', 'Right'],
	['front', 'Front'],
	['back', 'Back'],
];
const DRAW = {
	'': 'M4 4H44V20H4Z',
	zigzag: 'M4 4H44V20L39 26L34 20L29 26L24 20L19 26L14 20L9 26L4 20Z',
	scallop: 'M4 4H44V20Q39 29 34 20Q29 29 24 20Q19 29 14 20Q9 29 4 20Z',
	torn: 'M4 4H44V20L41 25L37 19L33 23L30 18L25 27L21 20L17 22L12 18L8 25L4 20Z',
	round: 'M4 4H12Q24 24 36 4H44V28H4Z',
	v: 'M4 4H12L24 22L36 4H44V28H4Z',
	square: 'M4 4H13V17H35V4H44V28H4Z',
	none: 'M8 2H40L44 28H4Z',
	made: 'M12 3L18 3Q24 10 30 3L36 3V28H12Z',
	nostrap: 'M12 13Q24 9 36 13V28H12Z',
	thin: 'M12 13L16 12.500V2H17.500V12.200Q24 10.500 30.500 12.200V2H32V12.500L36 13V28H12Z',
	wide: 'M12 13L14 12.500V2H19V12Q24 10.500 29 12V2H34V12.500L36 13V28H12Z',
	one: 'M12 13L27 11.300L30 2H36V28H12Z',
	halter: 'M12 14L22 2H26L36 14V28H12Z',
	left: 'M8 2H40L44 28H36L33 13L31 28H4Z',
	right: 'M8 2H40L44 28H17L15 13L12 28H4Z',
	front: 'M8 2H40L44 28H28L24 11L20 28H4Z',
	back: 'M8 2H40L44 28H27L24 7L21 28H4Z',
};

// what is worn over a garment and steps aside while that garment is shaped
const UPPER = [
	'cape',
	'armour',
	'chestplate',
	'shoulders',
	'shoulderplate',
	'armplate',
	'back',
	'backpiece',
	'harness',
	'apron',
	'clipped',
	'belt',
	'waistlay',
	'waistplate',
	'folk',
	'tech',
	'work',
	'neck',
	'necklace',
	'sleeves',
	'bracers',
];
const OVER = {
	top: ['outer', 'overskirt', 'overskirt2', ...UPPER],
	outer: UPPER,
	legs: [
		'outer',
		'cape',
		'apron',
		'belt',
		'waistlay',
		'waistplate',
		'overskirt',
		'overskirt2',
		'legstrap',
		'back',
		'folk',
		'tech',
		'work',
	],
};
const CALL = {
	hem: 'Hem',
	neck: 'Neckline',
	sleeves: 'Sleeve',
	waist: 'Waist',
	slit: 'Slit',
	holes: 'Opening',
};
export function shapePage(K, PN, { el, ib, note, page, h3, go, close, room, pose }) {
	const { $, S, show, commit, toast, view } = K;
	const box = $('handles');
	const stage = $('stage');
	const V = new THREE.Vector3();
	const T = new THREE.Vector3();
	let slot = 'top';
	let part = 'hem';
	let on = false;
	let G = null;
	let seen = null;
	let both = true;
	let drag = null;
	let body = null;
	let off = [];
	const tips = (K.tips ||= makeHints(stage));
	const free = () => faceBox(K.hero(), K.cam(), stage, THREE);
	const aside = () => {
		off = OVER[slot].filter(i => S.cfg[i] && S.cfg[i].s !== 'none' && !S.hidden.has(i));
		for (const i of off) S.hidden.add(i);
		S.bare = true;
		S.hidden.delete(slot);
		show();
	};
	const back2 = () => {
		for (const i of off) S.hidden.delete(i);
		off = [];
		S.bare = false;
		show();
	};
	const list = () => S.cfg[slot].o.pull || {};
	const put = d => {
		const o = { ...list(), ...d };
		for (const k in o) if (!o[k] || Math.abs(o[k]) < 0.015) delete o[k];
		const q = cleanPull(o);
		if (q) S.cfg[slot].o.pull = q;
		else delete S.cfg[slot].o.pull;
	};
	const upper = () => slot === 'top' && TOPPED.test(S.cfg.top.s) && list().top; // it ends below the arms
	const hangs = () => slot === 'legs' || (slot === 'top' && DRESSY.test(S.cfg.top.s)); // no slanted hems on skirts and dresses for now (z/wear.js)
	// openings of this garment, and the one in hand
	let pick = 0;
	const holes = () => S.cfg[slot].o.holes || [];
	const hole = () => holes()[pick];
	const setHoles = L => {
		if (L.length) S.cfg[slot].o.holes = L;
		else delete S.cfg[slot].o.holes;
		pick = Math.min(pick, Math.max(0, L.length - 1));
	};
	const corner = q => {
		const e = each([{ ...q, m: 0 }])[0];
		const u = e.w * e.t[0] + e.h * e.t[1];
		const v = e.w * e.t[1] - e.h * e.t[0];
		return [e.c[0] + u * e.n[1], e.c[1] + v, e.c[2] - u * e.n[0]];
	};
	const save = () => {
		show();
		commit();
		K.settled?.().then(() => {
			if (on) {
				K.calm?.(true);
				redraw();
			}
		});
	};
	const open = () => {
		const h = K.hero();
		if (h !== seen) {
			seen = h;
			G = h && canPull(h.made || S.cfg, slot) ? openGarment(h, slot, list(), S.cfg[slot].s) : null;
		}
		return G;
	};
	const fits = k =>
		!G ||
		(k === 'neck'
			? G.neckline || !!upper()
			: k === 'sleeves'
				? G.sleeves
				: k === 'waist'
					? slot !== 'legs'
					: k === 'slit'
						? G.long
						: true);

	const ZONES = {
		hem: () => (slot === 'legs' ? 'legs' : G && !G.long ? 'chest' : 'full'),
		neck: () => 'bust',
		sleeves: () => 'chest',
		waist: () => 'chest',
		slit: () => (slot === 'legs' ? 'legs' : 'full'),
		holes: () => (slot === 'legs' ? 'legs' : 'chest'),
	};
	const closer = () => {
		view.zone = ZONES[part]();
		view.gz = 1;
		view.py = 0;
		const s = list().slit;
		const a =
			part === 'slit' && s
				? { left: -1.1, right: 1.1, front: -0.3, back: Math.PI }[s]
				: part === 'neck' || part === 'sleeves' || part === 'waist'
					? 0
					: null;
		if (a !== null) view.gy = a + Math.round((view.yaw - a) / TAU) * TAU;
	};
	const lens = makeLens(stage, stage.querySelector('canvas'));

	// handles
	const css = document.createElement('style');
	css.textContent =
		'#handles .pullh::after{content:none}#handles .pullh i{position:absolute;inset:11px;border-radius:50%;background:var(--hot);box-shadow:0 0 0 3px #101116;pointer-events:none}#handles .pullh.held i{inset:6px;background:var(--ink)}.shapes svg{display:block;margin:0 auto 2px}.two2{grid-template-columns:repeat(auto-fit,minmax(0,1fr))}.two2 button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px}.shapes svg{width:48px;height:30px}.five{grid-template-columns:repeat(5,minmax(0,1fr))}';
	document.head.append(css);
	const H = Object.fromEntries(
		Object.keys(HANDLES).map(k => {
			const b = el('button', { 'aria-label': HANDLES[k][1], class: 'pullh' }, el('i'));
			b.style.display = 'none';
			b.dataset.k = k;
			box.append(b);
			tips.name(b, CALL[HANDLES[k][0]], free);
			return [k, b];
		}),
	);
	const px = v => {
		V.copy(v).project(K.cam());
		return [((V.x + 1) / 2) * stage.clientWidth, ((1 - V.y) / 2) * stage.clientHeight, V.z];
	};
	const under = (x, y, z) => {
		const r = stage.getBoundingClientRect();
		return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, z).unproject(
			K.cam(),
		);
	};
	// a handle at the front or back shows while that side faces the camera
	const faces = k => {
		const a =
			k in SIDE
				? SIDE[k]
				: k === 'nape'
					? Math.PI
					: k === 'neck'
						? 0
						: k === 'neckside'
							? NECKSIDE
							: k === 'slit'
								? SLIT[list().slit]
								: null;
		if (a === null || k === 'left' || k === 'right') return true;
		const c = K.cam().position;
		const h = K.hero().group;
		return (
			near(Math.atan2(c.x - h.position.x, c.z - h.position.z) - h.rotation.y, a) <
			(k === 'neckside' ? 1.9 : 1.35)
		);
	};
	const FINGER = 46;
	const moved = {};
	function apart(at) {
		if (drag) {
			const q = at[drag.k];
			const m = moved[drag.k];
			if (q && m) {
				q[0] += m[0];
				q[1] += m[1];
			}
			return;
		}
		for (const k in moved) delete moved[k];
		const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
		if (at.elbow && [at.cuff, at.puff].some(q => q && gap(q, at.elbow) < FINGER)) delete at.elbow;
		for (const [one, two] of [
			['cuff', 'puff'],
			['neck', 'neckside'],
		]) {
			const c = at[one];
			const p = at[two];
			if (!c || !p) continue;
			const d = gap(c, p);
			if (d >= FINGER) continue;
			const x = d > 2 ? (c[0] - p[0]) / d : 0;
			const y = d > 2 ? (c[1] - p[1]) / d : 1;
			const s = (FINGER - d) / 2;
			moved[one] = [x * s, y * s];
			moved[two] = [-x * s, -y * s];
			c[0] += x * s;
			c[1] += y * s;
			p[0] -= x * s;
			p[1] -= y * s;
		}
	}
	function handles() {
		if (on) for (const n of ['hroot', 'htip']) $(n).hidden = true;
		lens.draw();
		const g = on && K.hero() && open();
		const at = {};
		for (const k in H) {
			const s =
				g &&
				(drag
					? drag.k === k
					: HANDLES[k][0] === part &&
						(k !== 'slit' || list().slit) &&
						(k !== 'nape' || upper()) &&
						(k !== 'neckside' || !upper()) &&
						faces(k));
			const o = s && (k === 'hole' || k === 'holew') && hole();
			const p =
				s &&
				(k === 'hole' || k === 'holew'
					? o && (drag?.q ? drag.at : g.spotOf(k === 'hole' ? o.p.map(v => v / 1000) : corner(o), T))
					: g.at(k, T, drag?.now ? { ...drag.from, ...drag.now } : null));
			const q = p && px(p);
			if (q) at[k] = q;
		}
		apart(at);
		for (const k in H) {
			const q = at[k];
			H[k].style.display = q ? '' : 'none';
			if (q) H[k].style.translate = `${q[0].toFixed(1)}px ${q[1].toFixed(1)}px`;
		}
	}
	for (const k in H) {
		const b = H[k];
		if (k === 'hole' || k === 'holew') {
			const spot = e => {
				const r = stage.getBoundingClientRect();
				return G.under(
					drag.L,
					((e.clientX - r.left) / r.width) * 2 - 1,
					1 - ((e.clientY - r.top) / r.height) * 2,
					r.width / r.height,
				);
			};
			b.onpointerdown = e => {
				if (drag || !open() || !hole()) return;
				const p = G.spotOf(k === 'hole' ? hole().p.map(v => v / 1000) : corner(hole()), new THREE.Vector3());
				if (!p) return;
				e.preventDefault();
				b.setPointerCapture(e.pointerId);
				drag = {
					k,
					id: e.pointerId,
					q: { ...hole(), p: [...hole().p] },
					at: p,
					z: px(p)[2],
					L: G.seen(K.cam()),
					moved: 0,
				};
				b.classList.add('held');
				room?.drawing(true);
				if (e.pointerType === 'touch') lens.at(e.clientX, e.clientY);
			};
			b.onpointermove = e => {
				if (!drag || drag.id !== e.pointerId) return;
				if (e.pointerType === 'touch') lens.at(e.clientX, e.clientY);
				drag.at.copy(under(e.clientX, e.clientY, drag.z));
				const s = spot(e);
				if (!s) return;
				drag.moved = 1;
				if (k === 'hole') Object.assign(drag.q, s);
				else {
					const o = each([{ ...drag.q, m: 0 }])[0];
					const X = s.p[0] / 1000 - o.c[0];
					const Y = s.p[1] / 1000 - o.c[1];
					const Z = s.p[2] / 1000 - o.c[2];
					const u = X * o.n[1] - Z * o.n[0];
					drag.q.w = Math.round(Math.min(120, Math.max(8, Math.abs(u * o.t[0] + Y * o.t[1]) * 1000)));
					drag.q.h = Math.round(Math.min(140, Math.max(8, Math.abs(Y * o.t[0] - u * o.t[1]) * 1000)));
				}
			};
			b.onpointerup = b.onpointercancel = e => {
				if (!drag || drag.id !== e.pointerId) return;
				const q = drag;
				drag = null;
				lens.off();
				b.classList.remove('held');
				room?.drawing(false);
				if (!q.moved || e.type === 'pointercancel') return;
				setHoles(holes().map((o, i) => (i === pick ? q.q : o)));
				save();
			};
			continue;
		}
		b.onpointerdown = e => {
			if (drag || !open()) return;
			const p = G.at(k, new THREE.Vector3());
			if (!p) return;
			e.preventDefault();
			b.setPointerCapture(e.pointerId);
			const z = px(p)[2];
			const turn = K.hero().group.rotation.y;
			const a = turn + (SIDE[k] ?? Math.PI / 2);
			const w = k in { cuff: 1, elbow: 1, puff: 1 } ? G.ways(k) : null;
			drag = {
				k,
				id: e.pointerId,
				z,
				both: both || hangs(),
				p0: under(e.clientX, e.clientY, z),
				from: { ...list() },
				out: w?.out || new THREE.Vector3(Math.sin(a), 0, Math.cos(a)),
				on: w?.on,
				side: new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)),
				now: null,
				due: 0,
			};
			b.classList.add('held');
			room?.drawing(true);
			if (e.pointerType === 'touch') lens.at(e.clientX, e.clientY);
		};
		b.onpointermove = e => {
			if (!drag || drag.id !== e.pointerId) return;
			if (e.pointerType === 'touch') lens.at(e.clientX, e.clientY);
			const d = G.back(k, under(e.clientX, e.clientY, drag.z).sub(drag.p0));
			drag.now = HANDLES[k][2](d, drag.from, G, drag);
			drag.due ||= requestAnimationFrame(() => {
				if (!drag) return;
				drag.due = 0;
				G.preview({ ...drag.from, ...drag.now });
			});
		};
		b.onpointerup = b.onpointercancel = e => {
			if (!drag || drag.id !== e.pointerId) return;
			const q = drag;
			cancelAnimationFrame(q.due);
			drag = null;
			lens.off();
			b.classList.remove('held');
			room?.drawing(false);
			if (!q.now) return;
			tips.done('clothes');
			if (e.type === 'pointercancel') {
				G.reset();
				return;
			}
			put(q.now);
			save();
		};
	}

	// the page
	const pic = k => {
		const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		const l = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		s.setAttribute('viewBox', '0 0 48 30');
		s.setAttribute('width', 48);
		s.setAttribute('height', 30);
		l.setAttribute('d', DRAW[k]);
		l.setAttribute('fill', 'currentColor');
		s.append(l);
		return s;
	};
	const kinds = (key, L, cls, none = '') =>
		el(
			'div',
			{ class: cls + ' shapes' },
			L.map(([k, t]) => {
				const b = el(
					'button',
					{
						onclick: () => {
							put({ [key]: k });
							save();
							redraw();
							if (key === 'slit') closer();
						},
					},
					pic(key === 'top' ? { '': 'made', none: 'nostrap' }[k] || k : k || none),
					el('span', { textContent: t }),
				);
				b.setAttribute('aria-pressed', (list()[key] || '') === k);
				return b;
			}),
		);
	const SAY = {
		hem: 'Pull the dots at the hem: down for longer, outwards for wider. Turn the figure to reach the back.',
		neck: 'Pull the dot in the middle down for a deeper neckline, the one at the side outwards for a wider one.',
		sleeves:
			'Pull the end along the arm for length and away from it for width. The dot at the shoulder makes a puff.',
		waist: 'Pull outwards for loose, inwards for close.',
		slit: 'Pick a place, then pull the dot up or down.',
		holes:
			'Pick a shape. Pull the dot in the middle over the cloth, and the one at its corner for the size. What you wear below shows through.',
	};
	const HOLEPIC = {
		round: 'M24 5a10 10 0 1 0 .01 0Z',
		drop: 'M24 3Q35 17 24 27Q13 17 24 3Z',
		diamond: 'M24 3L34 15L24 27L14 15Z',
		heart: 'M24 26L12 13Q11 4 18 4Q23 4 24 9Q25 4 30 4Q37 4 36 13Z',
		square: 'M15 6H33V24H15Z',
		slit: 'M24 2Q31 15 24 28Q17 15 24 2Z',
		slits: 'M12 7Q24 1 36 7Q24 13 12 7ZM12 15Q24 9 36 15Q24 21 12 15ZM12 23Q24 17 36 23Q24 29 12 23Z',
	};

	const addHole = f => {
		const L = holes();
		if (L.length >= MOST) {
			toast('Four openings are the most for one garment.');
			return;
		}
		const g = open();
		if (!g) return;
		const y = slot === 'legs' ? g.m.crotch - 0.12 : g.m.waist + 0.1 - L.length * 0.06;
		const r = g.m.trunk.r(y, 0);
		const z = g.m.trunk.c(y)[1] + r;
		setHoles([
			...L,
			{
				f,
				p: [0, Math.round(y * 1000), Math.round(z * 1000)],
				a: 0,
				w: f === 'slit' ? 10 : 28,
				h: f === 'slit' ? 45 : f === 'slits' ? 36 : 28,
			},
		]);
		pick = L.length;
		save();
		redraw();
	};
	const holeSheet = () => {
		const L = holes();
		const q = hole();
		const btn = (t, on, fn) => {
			const b = el('button', { textContent: t, onclick: fn });
			if (on !== null) b.setAttribute('aria-pressed', on);
			return b;
		};
		const change = d => {
			setHoles(L.map((o, i) => (i === pick ? { ...o, ...d } : o)));
			save();
			redraw();
		};
		return [
			el(
				'div',
				{ class: 'three four shapes' },
				Object.entries(SHAPES).map(([k, t]) => {
					const p = pic('none');
					p.firstChild.setAttribute('d', HOLEPIC[k]);
					const b = el('button', { onclick: () => addHole(k) }, p, el('span', { textContent: t }));
					return b;
				}),
			),
			...(L.length
				? [
						h3('On this garment'),
						el(
							'div',
							{ class: 'chips' },
							L.map((o, i) =>
								btn(
									SHAPES[o.f] + (L.filter(z => z.f === o.f).length > 1 ? ' ' + (i + 1) : ''),
									i === pick,
									() => {
										pick = i;
										redraw();
										K.paint?.();
									},
								),
							),
						),
						el(
							'div',
							{ class: 'three two2' },
							btn('Both sides', !!q.m, () => {
								if (!q.m && Math.abs(q.p[0]) <= 12 && !q.r)
									toast('Pull it to one side first, then the other side gets one too.');
								change({ m: q.m ? 0 : 1 });
							}),
							btn('Tilt', null, () => change({ r: (((q.r || 0) + 45 + 180) % 360) - 180 })),
							btn('Delete', null, () => {
								setHoles(L.filter((o, i) => i !== pick));
								save();
								redraw();
							}),
						),
					]
				: []),
		];
	};
	function redraw() {
		if (!body) return;
		open();
		const p = list();
		const y = body.scrollTop;
		if (!fits(part)) part = 'hem';
		const parts = el(
			'div',
			{ class: 'chips' },
			Object.keys(PARTS)
				.filter(fits)
				.map(k => {
					const b = el('button', {
						textContent: PARTS[k],
						onclick: () => {
							part = k;
							redraw();
							closer();
						},
					});
					b.setAttribute('aria-pressed', part === k);
					return b;
				}),
		);
		const same = ib('flip', 'Both sides the same', () => {
			both = !both;
			redraw();
		});
		same.setAttribute('aria-pressed', both);
		const back = ib('undo', 'Back to how it was', () => {
			delete S.cfg[slot].o.pull;
			setHoles([]);
			save();
			redraw();
			toast('Back to how it was. Undo brings your changes back.');
		});
		back.disabled = !Object.keys(p).length && !holes().length;
		body.replaceChildren(
			page(
				parts,
				note(
					part === 'neck' && upper()
						? 'Pull the dot in front up or down a little. Turn the figure and pull the one at the back for a low back.'
						: SAY[part],
				),
				...(part === 'hem'
					? [kinds('edge', EDGE, 'three four')]
					: part === 'neck'
						? [
								...(slot === 'top' && TOPPED.test(S.cfg.top.s)
									? [h3('Held by'), kinds('top', HOLD, 'three')]
									: []),
								...(upper()
									? []
									: [
											...(slot === 'top' && TOPPED.test(S.cfg.top.s) ? [h3('Neckline')] : []),
											kinds('cut', CUT, 'three', 'round'),
										]),
							]
						: part === 'slit'
							? [kinds('slit', SLITS, 'three five', 'none')]
							: part === 'holes'
								? holeSheet()
								: []),
				el('div', { class: 'three two2' }, ...[part === 'hem' && !hangs() && same, back].filter(Boolean)),
			),
		);
		body.scrollTop = y;
	}
	function start(which) {
		if (!canPull(S.cfg, which)) {
			toast(which === 'legs' ? 'Trousers have no hem to pull. Pick a skirt.' : 'Nothing to pull here yet.');
			return;
		}
		slot = which;
		part = 'hem';
		on = true;
		seen = null;
		body = el('div', { class: 'sbody' });
		room?.on('shape');
		pose?.on('shape');
		redraw();
		go('shape', [
			el(
				'div',
				{},
				...(room ? [room.grip()] : []),
				el(
					'div',
					{ class: 'shead' },
					el('h2', { textContent: 'Shape it: ' + NAMES[slot] }),
					el('button', { class: 'hot', textContent: 'Done', onclick: () => close() }),
				),
			),
			body,
		]);
		K.calm?.(true);
		{
			const g = 0.32 + Math.round((view.gy - 0.32) / TAU) * TAU;
			if (Math.abs(view.gy - g) < 0.45) view.gy = g;
		}
		closer();
		aside();
		K.settled?.().then(() => {
			if (!on) return;
			K.calm?.(true);
			if (!tips.knows('clothes')) {
				pose?.now?.();
				requestAnimationFrame(() =>
					requestAnimationFrame(() => {
						if (on && !drag) {
							K.size();
							tips.drag('clothes', () => H.front, free);
						}
					}),
				);
			}
		});
	}
	function stop() {
		if (!on) return;
		on = false;
		tips.stop();
		back2();
		body = null;
		drag = null;
		lens.off();
		room?.off('shape');
		pose?.off('shape');
		K.calm?.(false);
		for (const k in H) H[k].style.display = 'none';
	}
	return {
		start,
		stop,
		handles,
		get on() {
			return on;
		},
		refresh: () => {
			seen = null;
			redraw();
		},
	};
}
