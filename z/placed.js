// Things the player puts on the figure by hand: any item, any place, any size, any angle
import * as THREE from 'three';
import { material } from './shade.js';
import { pushAt, pushNow } from './hull.js';
import { ITEMS as THINGS, GROUPS as KINDS } from './placeitems.js';
import { STICKERS, Stickers } from './stickers.js';
import { sideCanvas } from './ink.js';
import { carryAlong, PLAIN } from './owntail.js';
import { take, give, lend } from './canvas.js';
export const ITEMS = { ...STICKERS, ...THINGS };
export const GROUPS = ['Stickers', ...KINDS];
export { picture } from './stickers.js';
const { abs, min, max, hypot, sin, cos, round, sqrt, cbrt, PI } = Math;
const V3 = THREE.Vector3;
const RAD = PI / 180;
export const MAXPLACED = 12;
export const SIZE = [0.3, 4];
export const LIFT = [-0.03, 0.06];
const HEX = /^#[0-9a-f]{6}$/i;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => {
	const l = hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// what is saved

const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? cl(v, a, b) : d);
const turn = r => ((((r + 180) % 360) + 360) % 360) - 180;
export function cleanPlaced(list, ink) {
	const out = [];
	for (const q of Array.isArray(list) ? list : []) {
		if (out.length >= MAXPLACED) break;
		if (
			!q ||
			typeof q !== 'object' ||
			typeof q.k !== 'string' ||
			!Object.prototype.hasOwnProperty.call(ITEMS, q.k) ||
			!Array.isArray(q.p) ||
			q.p.length < 3
		)
			continue;
		const I = ITEMS[q.k];
		const p = [0, 1, 2].map(i => round(num(q.p[i], -25000, 25000, 0)));
		const n = [0, 1, 2].map(i => round(num(q.n?.[i], -100, 100, 0)));
		if (!n[0] && !n[1] && !n[2]) n[2] = 100;
		const r = {
			k: q.k,
			p,
			n,
			on: typeof q.on === 'string' && /^[a-z0-9]{1,16}$/i.test(q.on) ? q.on : 'body',
			r: round(turn(num(q.r, -36000, 36000, 0))),
			s: round(num(q.s, ...SIZE, 1) * 100) / 100,
			l: round(num(q.l, LIFT[0] * 1e4, LIFT[1] * 1e4, 0)),
			c: I.c.map((c, i) => (HEX.test(q.c?.[i]) ? q.c[i].toLowerCase() : c)),
		};
		if (q.m) r.m = 1;
		if (I.ink && ink) {
			const d = ink(q.d);
			if (d.length) r.d = d;
		}
		if (I.words && word(q.t)) r.t = word(q.t);
		out.push(r);
	}
	return out;
}
// what can be typed on a plate: a few letters, numbers and simple signs
export const word = t =>
	typeof t === 'string'
		? t
				.toUpperCase()
				.replace(/[^\p{L}\p{N} .!?+-]/gu, '')
				.slice(0, 6)
		: '';
export const twinOf = q => ({ ...q, p: [-q.p[0], q.p[1], q.p[2]], n: [-q.n[0], q.n[1], q.n[2]], r: -q.r });

// surfaces an item can lie on
const SKIP = /Iris|Highlight|Eyelash|Eyeline|Brow|EyeExtra|FaceMouth/;
export const solidOnes = hero =>
	hero.meshes.filter(
		m =>
			m.visible !== false &&
			m.renderOrder !== 9 &&
			m.userData.key !== 'placed' &&
			m.userData.key !== 'strips' &&
			m.userData.key !== 'shapes' &&
			!SKIP.test(m.name) &&
			m.geometry.index &&
			m.geometry.attributes.aRest,
	);
const put = (a, i, o) => {
	o[0] = a[i * 3];
	o[1] = a[i * 3 + 1];
	o[2] = a[i * 3 + 2];
	return o;
};
// nearest point of a triangle to a point: [distance squared, u, v, w]
const NEAR = [0, 0, 0, 0];
function nearest(p, a, b, c) {
	const abx = b[0] - a[0];
	const aby = b[1] - a[1];
	const abz = b[2] - a[2];
	const acx = c[0] - a[0];
	const acy = c[1] - a[1];
	const acz = c[2] - a[2];
	const apx = p[0] - a[0];
	const apy = p[1] - a[1];
	const apz = p[2] - a[2];
	const d1 = abx * apx + aby * apy + abz * apz;
	const d2 = acx * apx + acy * apy + acz * apz;
	let v = 0;
	let w = 0;
	if (!(d1 <= 0 && d2 <= 0)) {
		const bx = p[0] - b[0];
		const by = p[1] - b[1];
		const bz = p[2] - b[2];
		const d3 = abx * bx + aby * by + abz * bz;
		const d4 = acx * bx + acy * by + acz * bz;
		if (d3 >= 0 && d4 <= d3) v = 1;
		else {
			const cx = p[0] - c[0];
			const cy = p[1] - c[1];
			const cz = p[2] - c[2];
			const d5 = abx * cx + aby * cy + abz * cz;
			const d6 = acx * cx + acy * cy + acz * cz;
			const vc = d1 * d4 - d3 * d2;
			const vb = d5 * d2 - d1 * d6;
			const va = d3 * d6 - d5 * d4;
			if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3 || 1);
			else if (d6 >= 0 && d5 <= d6) w = 1;
			else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6 || 1);
			else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
				w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
				v = 1 - w;
			} else {
				const k = 1 / (va + vb + vc || 1);
				v = vb * k;
				w = vc * k;
			}
		}
	}
	const x = apx - abx * v - acx * w;
	const y = apy - aby * v - acy * w;
	const z = apz - abz * v - acz * w;
	NEAR[0] = x * x + y * y + z * z;
	NEAR[1] = 1 - v - w;
	NEAR[2] = v;
	NEAR[3] = w;
	return NEAR;
}

export function find(hero, q) {
	if (q.on === 'owntail' && KIT.near) {
		const s = KIT.near(hero).spot([...q.p, ...q.n, q.on]);
		if (s) {
			const m = mid(s.q.N, s.V, s.u);
			return { mesh: s.q.m, t: s.V, u: s.u, flip: dot(m, s.n) < 0, far: 0 };
		}
	}
	const p = q.p.map(v => v / 1e4);
	const n = nrm(q.n);
	const A = [0, 0, 0];
	const B = [0, 0, 0];
	const C = [0, 0, 0];
	const all = solidOnes(hero);
	const look = (L, wide) => {
		let best = null;
		let d0 = wide * wide;
		for (const m of L) {
			const R = m.geometry.attributes.aRest.array;
			const N = m.geometry.attributes.normal.array;
			const I = m.geometry.index.array;
			for (let i = 0; i < I.length; i += 3) {
				const a = I[i];
				const b = I[i + 1];
				const c = I[i + 2];
				const w = sqrt(d0);
				if (
					min(R[a * 3], R[b * 3], R[c * 3]) > p[0] + w ||
					max(R[a * 3], R[b * 3], R[c * 3]) < p[0] - w ||
					min(R[a * 3 + 1], R[b * 3 + 1], R[c * 3 + 1]) > p[1] + w ||
					max(R[a * 3 + 1], R[b * 3 + 1], R[c * 3 + 1]) < p[1] - w
				)
					continue;
				const t = nearest(p, put(R, a, A), put(R, b, B), put(R, c, C));
				if (t[0] >= d0) continue;
				const f =
					n[0] * (N[a * 3] + N[b * 3] + N[c * 3]) +
					n[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) +
					n[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
				const e = t[0] + (f > 1.2 ? 0 : f > 0 ? 1e-4 : 6e-3);
				if (e < d0) {
					d0 = e;
					best = { mesh: m, t: [a, b, c], u: [t[1], t[2], t[3]], far: Math.sqrt(t[0]) };
				}
			}
		}
		return best;
	};
	const same = look(
		all.filter(m => m.userData.key === q.on),
		0.035,
	);
	if (same && same.far < 0.008) return same;
	const firm = all.filter(
		m => !/^(hair|mane|headfur|cape|back|backpiece|clipped|wings|tail|floating)$/.test(m.userData.key),
	);
	const near = look(firm, 0.3);
	const any = near || look(all, 0.3);
	if (same && !(any && any.far < same.far - 0.006)) return same;
	return any && (outermost(hero, any, near ? firm : all) || any);
}
// The outside of everything worn at a spot, seen from straight above it
export function outermost(hero, s, all) {
	const { o, n } = lies(s);
	return down(
		hero,
		[0, 1, 2].map(i => o[i] + n[i] * 0.16),
		n,
		0.2,
		all,
	);
}
// The first thing straight below a point S, looking against n
export function down(hero, S, n, reach, all = solidOnes(hero)) {
	let best = null;
	let d0 = reach;
	for (const m of all) {
		const P = m.geometry.attributes.position.array;
		const I = m.geometry.index.array;
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const c = I[i + 2] * 3;
			const ax = P[a] - S[0];
			const ay = P[a + 1] - S[1];
			const az = P[a + 2] - S[2];
			if (
				abs(ax * n[1] - ay * n[0]) > 0.16 ||
				abs(ay * n[2] - az * n[1]) > 0.16 ||
				abs(az * n[0] - ax * n[2]) > 0.16
			)
				continue;
			const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
			const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
			const g = crs(e1, e2);
			const D = -dot(g, n);
			if (abs(D) < 1e-12) continue;
			const t = dot(g, [ax, ay, az]) / D;
			if (t < 0 || t >= d0) continue;
			const h = [-n[0] * t - ax, -n[1] * t - ay, -n[2] * t - az];
			const L = dot(g, g);
			const u = dot(crs(h, e2), g) / L;
			const v = dot(crs(e1, h), g) / L;
			if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
			d0 = t;
			best = { mesh: m, t: [I[i], I[i + 1], I[i + 2]], u: [1 - u - v, u, v] };
		}
	}
	return best;
}
const mid = (A, t, u) =>
	[0, 1, 2].map(k => A[t[0] * 3 + k] * u[0] + A[t[1] * 3 + k] * u[1] + A[t[2] * 3 + k] * u[2]);
// Place and direction of a spot in the pose the figure is built in
export const lies = ({ mesh, t, u, flip }) => {
	const P = mesh.geometry.attributes.position.array;
	const n = nrm(mid(mesh.geometry.attributes.normal.array, t, u));
	return { o: mid(P, t, u), n: flip ? n.map(v => -v) : n };
};
// What to save for a spot
export const KIT = {};
export function noteOf(s, hero) {
	const g = s.mesh.geometry.attributes;
	const { n } = lies(s);
	if (hero?.tailOwn && KIT.near && s.mesh.userData.key === 'tail') {
		const m = KIT.near(hero).note({ rest: () => mid(g.aRest.array, s.t, s.u), n, q: { key: 'tail' } });
		return { p: m.slice(0, 3), n: m.slice(3, 6), on: m[6] };
	}
	return {
		p: mid(g.aRest.array, s.t, s.u).map(v => round(v * 1e4)),
		n: n.map(v => round(v * 100)),
		on: s.mesh.userData.key,
	};
}
// "Up" on a surface: up the figure, and over the crown towards the back
const upOn = n => {
	const r = [0, 1, -0.6 * n[1]];
	const d = dot(r, n);
	return nrm([r[0] - n[0] * d, r[1] - n[1] * d, r[2] - n[2] * d]);
};

export const upAt = (hero, q, n) => {
	const o = q?.on === 'owntail' && KIT.near && hero?.tailOwn;
	if (!o) return upOn(n);
	const n0 = nrm(q.n);
	const J = hero.av.B.J;
	const p = KIT.near(hero).home(q.p.map(v => v / 1e4));
	const a = nrm(carryAlong(J, PLAIN, o, p, n0)[1]);
	const u = carryAlong(J, PLAIN, o, p, upOn(n0))[1];
	const k = crs(a, n);
	const c = dot(a, n);
	const x = crs(k, u);
	const t = c > -0.9 ? dot(k, u) / (1 + c) : 0;
	const w = [0, 1, 2].map(i => u[i] * c + x[i] + k[i] * t);
	const d = dot(w, n);
	return nrm([0, 1, 2].map(i => w[i] - n[i] * d));
};
const spun = (y, n, r) => {
	const x = crs(y, n);
	const c = cos(r);
	const s = sin(r);
	return nrm([y[0] * c - x[0] * s, y[1] * c - x[1] * s, y[2] * c - x[2] * s]);
};

// lying flat

function curve(s, x, y, n, o, R) {
	const g = s.mesh.geometry;
	const P = g.attributes.position.array;
	const N = g.attributes.normal.array;
	const I = g.index.array;
	const f = s.flip ? -1 : 1;
	const M = Array.from({ length: 5 }, () => new Float64Array(6));
	const r = max(0.008, R * 1.15);
	const step = r / 2.5;
	const seen = [];
	let got = 0;
	const add = (px, py, pz, w) => {
		const X = px * x[0] + py * x[1] + pz * x[2];
		const Y = px * y[0] + py * y[1] + pz * y[2];
		const Z = px * n[0] + py * n[1] + pz * n[2];
		const d = hypot(X, Y);
		if (d > r || abs(Z) > r * 1.1 + 0.004) return;
		const k = w * (1 - (d / r) ** 2 * 0.6);
		const e = 1 + (Z * Z) / (d * d + 1e-9);
		const q = [X * X * e, X * Y * e, Y * Y * e, X, Y];
		seen.push(q, Z);
		for (let i = 0; i < 5; i++) {
			for (let j = 0; j < 5; j++) M[i][j] += q[i] * q[j] * k;
			M[i][5] += q[i] * Z * k;
		}
		got++;
	};
	for (let i = 0; i < I.length; i += 3) {
		const a = I[i] * 3;
		const b = I[i + 1] * 3;
		const c = I[i + 2] * 3;
		const ax = P[a] - o[0];
		const ay = P[a + 1] - o[1];
		const az = P[a + 2] - o[2];
		const bx = P[b] - o[0];
		const by = P[b + 1] - o[1];
		const bz = P[b + 2] - o[2];
		const cx = P[c] - o[0];
		const cy = P[c + 1] - o[1];
		const cz = P[c + 2] - o[2];
		if (
			min(ax, bx, cx) > r ||
			max(ax, bx, cx) < -r ||
			min(ay, by, cy) > r ||
			max(ay, by, cy) < -r ||
			min(az, bz, cz) > r ||
			max(az, bz, cz) < -r
		)
			continue;
		if (
			((N[a] + N[b] + N[c]) * n[0] +
				(N[a + 1] + N[b + 1] + N[c + 1]) * n[1] +
				(N[a + 2] + N[b + 2] + N[c + 2]) * n[2]) *
				f <
			0.75
		)
			continue;
		const e = max(
			hypot(ax - bx, ay - by, az - bz),
			hypot(ax - cx, ay - cy, az - cz),
			hypot(bx - cx, by - cy, bz - cz),
		);
		const k = min(10, max(1, Math.ceil(e / step)));
		const w = (e * e) / (k * k + k);
		for (let u = 0; u <= k; u++)
			for (let v = 0; v <= k - u; v++) {
				const p = u / k;
				const q = v / k;
				const t = 1 - p - q;
				add(ax * t + bx * p + cx * q, ay * t + by * p + cy * q, az * t + bz * p + cz * q, w);
			}
	}
	if (got < 6) return [0, 0, 0, 0, 0, 0];
	const w = (M[3][3] + M[4][4]) * 0.5;
	const soft = [w * r * r, w * r * r, w * r * r, w, w].map(v => v * 0.004 + 1e-18);
	for (let i = 0; i < 5; i++) M[i][i] += soft[i];
	for (let i = 0; i < 5; i++) {
		let p = i;
		for (let j = i + 1; j < 5; j++) if (abs(M[j][i]) > abs(M[p][i])) p = j;
		[M[i], M[p]] = [M[p], M[i]];
		const d = M[i][i] || 1e-20;
		for (let j = i + 1; j < 5; j++) {
			const k = M[j][i] / d;
			for (let c = i; c < 6; c++) M[j][c] -= M[i][c] * k;
		}
	}
	const S = [0, 0, 0, 0, 0];
	for (let i = 4; i >= 0; i--) {
		let v = M[i][5];
		for (let j = i + 1; j < 5; j++) v -= M[i][j] * S[j];
		S[i] = v / (M[i][i] || 1e-20);
	}
	const over = [];
	for (let i = 0; i < seen.length; i += 2) {
		let z = seen[i + 1];
		for (let j = 0; j < 5; j++) z -= seen[i][j] * S[j];
		over.push(z);
	}
	over.sort((a, b) => a - b);
	const top = 1 / 0.044;
	return [
		cl(S[0], -top, top),
		cl(S[1], -top, top),
		cl(S[2], -top, top),
		cl(S[3], -0.8, 0.8),
		cl(S[4], -0.8, 0.8),
		cl(over[Math.floor((over.length - 1) * 0.93)], 0, 0.005),
	];
} // the last one: how far folds stand out above the curve

export function settle(s, q, I, hero) {
	let { o, n } = lies(s);
	const R = I.r * q.s;
	const up = v => upAt(hero, q, v);
	let y = up(n);
	let x = crs(y, n);
	let K = curve(s, x, y, n, o, R);
	n = nrm([0, 1, 2].map(i => n[i] - x[i] * K[3] - y[i] * K[4]));
	y = spun(up(n), n, q.r * RAD);
	x = crs(y, n);
	K = curve(s, x, y, n, o, R);
	const b = I.stiff ? 0 : 1;
	const w = Math.atan2(K[1], K[0] - K[2]) / 2;
	const c = cos(w);
	const q0 = sin(w);
	const k1 = 2 * (K[0] * c * c + K[1] * c * q0 + K[2] * q0 * q0) * b;
	const k2 = 2 * (K[0] * q0 * q0 - K[1] * c * q0 + K[2] * c * c) * b;
	return { o, x, y, n, K: [c, q0, k1, k2, b ? K[5] : 0] };
}

// on the figure
const A = new THREE.Matrix4();
const T = new THREE.Matrix4();
const col = new THREE.Color();
const white = (() => {
	const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
	t.needsUpdate = true;
	return t;
})();
const clear = (() => {
	const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
	t.needsUpdate = true;
	return t;
})();
// Colours come with the points: 0 to 3 plain, 4 shiny, 5 metal, 6 glows, 7 own picture
const PAINT = `{ int ri = int(vG + .5); c = vColor; if (ri == 7) { vec4 pt = texture2D(tDecal, R.xy); c = mix(c, pt.rgb, pt.a); } gl = ri == 4 ? .85 : ri == 5 ? .8 : ri == 7 ? 0. : .12; me = ri == 5 ? 1. : 0.; em = ri == 6 ? .22 : 0.; }`;
export const paintOf = (U, pic) =>
	material(
		{
			map: white,
			kind: 'cloth',
			alpha: 'OPAQUE',
			vc: 1,
			dyeing: false,
			gloss: 0.85,
			metal: 1,
			emit: 0,
			design: PAINT,
			decal: pic || clear,
		},
		U,
	);
const inks = q => (q.d ? { d: q.d } : { t: q.t, c: q.c[2] }); // what is on a patch or a plate
export const inkOf = (P, n = 1, s = 256) =>
	lend(
		() => {
			const c = take(n * s);
			const g = c.getContext('2d');
			const one = take(512);
			P.forEach((q, k) => {
				const x = (k % n) * s;
				const y = Math.floor(k / n) * s;
				if (q.d) {
					sideCanvas(q.d, 0, 512, one);
					g.drawImage(one, x, y, s, s);
				} else {
					g.fillStyle = q.c;
					g.font = '700 132px "Barlow Condensed", "Arial Narrow", sans-serif';
					g.textAlign = 'center';
					g.textBaseline = 'middle';
					g.fillText(q.t, x + s / 2, y + s / 2 + 8, s * 0.84);
				}
			});
			give(one);
			return c;
		},
		t => {
			t.colorSpace = THREE.SRGBColorSpace;
			t.anisotropy = 4;
		},
	);
export const inkFor = q => (q?.d?.length || q?.t ? inkOf([inks(q)]) : null);
// The bones of the items are worked out from the figure's own bones, right before they are drawn
class Pegs extends THREE.Skeleton {
	constructor(hero, most = MAXPLACED) {
		super(
			Array.from({ length: most * 2 }, () => {
				const b = new THREE.Bone();
				b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
				return b;
			}),
			Array.from({ length: most * 2 }, () => new THREE.Matrix4()),
		);
		this.hero = hero;
		this.units = [];
	}

	same() {
		const { bones: G } = this.hero.av.skel;
		const U = this.units;
		const g = this.hero.group.scale.y;
		let still = this.was === U && this.size === g;
		if (!still) {
			this.was = U;
			this.size = g;
			this.pushed = U.some(u => u.s.mesh.geometry.attributes.pushP && u.s.mesh.material.userData.push);
			this.used = [
				...new Set([
					...U.flatMap(u => u.hang.map(h => h[0])),
					...(this.pushed
						? this.hero.av.skel.bones.flatMap((b, i) =>
								/_(Upper|Lower)Leg$|_Foot$|_C_/.test(b.name) ? [i] : [],
							)
						: []),
				]),
			];
			this.old = new Float64Array(this.used.length * 16);
			this.turned = new Map(this.used.map(b => [b, new Float64Array(16)]));
		}
		const O = this.old;
		this.used.forEach((b, i) => {
			const e = G[b].matrixWorld.elements;
			for (let k = 0, o = i * 16; k < 16; k++, o++)
				if (O[o] !== e[k]) {
					O[o] = e[k];
					still = false;
				}
		});
		return still;
	}
	// cloth over the legs is pushed off them while it is drawn: the thing on it goes the same way
	onCloth(u, p) {
		const { mesh, t, u: w } = u.s;
		if (!mesh.geometry.attributes.pushP || !mesh.material.userData.push) return p;
		const out = p.slice();
		for (let c = 0; c < 3; c++) {
			const d = this.moved(mesh, t[c]);
			for (let i = 0; i < 3; i++) out[i] += d[i] * w[c];
		}
		return out;
	}
	// how far a point of the cloth is pushed now, worked out once per frame however many things ask for it
	moved(mesh, v) {
		const C = this.once;
		const U = mesh.material.userData.push;
		const G = mesh.geometry.attributes;
		const S = mesh.skeleton;
		const now = C.get(U) || C.set(U, pushNow(U)).get(U);
		const M = C.get(S) || C.set(S, []).get(S);
		const K = C.get(mesh) || C.set(mesh, new Map()).get(mesh);
		let q = K.get(v);
		if (q) return q;
		const e = new Float64Array(16);
		for (let j = 0; j < 4; j++) {
			const k = G.skinWeight.getComponent(v, j);
			if (!k) continue;
			const b = G.skinIndex.getComponent(v, j);
			const m = (M[b] ||= A.multiplyMatrices(S.bones[b].matrixWorld, S.boneInverses[b]).elements.slice());
			for (let i = 0; i < 16; i++) e[i] += m[i] * k;
		}
		const P = [G.position.getX(v), G.position.getY(v), G.position.getZ(v)];
		const N = [G.normal.getX(v), G.normal.getY(v), G.normal.getZ(v)];
		const to = (q, k) => [0, 1, 2].map(i => e[i] * q[0] + e[4 + i] * q[1] + e[8 + i] * q[2] + e[12 + i] * k);
		q = pushAt(now, to(P, 1), nrm(to(N, 0)), P, N, G.pushP.getX(v));
		K.set(v, q);
		return q;
	}
	update() {
		const still = this.same();
		if (this.pushed) this.once = new Map();
		if (still && !this.loose) return;
		const { bones: G, boneInverses: N } = this.hero.av.skel;
		const U = this.units;
		for (const b of this.used) {
			A.multiplyMatrices(G[b].matrixWorld, N[b]);
			this.turned.get(b).set(A.elements);
		}
		for (let i = 0; i < U.length; i++) {
			const u = U[i];
			const L = u.hang;
			const e = T.elements;
			e.fill(0);
			for (const [b, w] of L) {
				const m = this.turned.get(b);
				for (let k = 0; k < 16; k++) e[k] += m[k] * w;
			}
			const { o, x, y, n } = u.at;
			const by = (v, w) => [
				e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + (w ? e[12] : 0),
				e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + (w ? e[13] : 0),
				e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + (w ? e[14] : 0),
			];
			const X = by(x);
			const Y0 = by(y);
			const Z = nrm(crs(X, Y0));
			const d = dot(Y0, Z);
			const Y = nrm([Y0[0] - Z[0] * d, Y0[1] - Z[1] * d, Y0[2] - Z[2] * d]);
			const Q = crs(Y, Z);
			const p = this.pushed ? this.onCloth(u, by(o, 1)) : by(o, 1);
			const g = this.hero.group.scale.y;
			const s = cl(cbrt(abs(T.determinant())), g * 0.85, g * 1.15);
			this.bones[i].matrixWorld.set(
				Q[0] * s,
				Y[0] * s,
				Z[0] * s,
				p[0],
				Q[1] * s,
				Y[1] * s,
				Z[1] * s,
				p[1],
				Q[2] * s,
				Y[2] * s,
				Z[2] * s,
				p[2],
				0,
				0,
				0,
				1,
			);
			u.swings?.(this.bones[i].matrixWorld);
		}
		super.update();
	}
}
// which bones carry a spot, and how much
const hangOf = ({ mesh, t, u }) => {
	const si = mesh.geometry.attributes.skinIndex;
	const sw = mesh.geometry.attributes.skinWeight;
	const m = new Map();
	for (let k = 0; k < 3; k++)
		for (let j = 0; j < 4; j++) {
			const w = sw.getComponent(t[k], j) * u[k];
			if (w > 1e-4) {
				const b = si.getComponent(t[k], j);
				m.set(b, (m.get(b) || 0) + w);
			}
		}
	let s = 0;
	for (const w of m.values()) s += w;
	return [...m].map(([b, w]) => [b, w / (s || 1)]);
};

export class Placed {
	// name, most: another list with the same way of holding on, see z/solids.js
	constructor(hero, name = 'placed', most = MAXPLACED) {
		this.hero = hero;
		this.list = [];
		this.units = [];
		const g = (this.g = new THREE.BufferGeometry());
		const m = (this.mesh = new THREE.SkinnedMesh(g, paintOf(hero.headU)));
		this.room = 0;
		this.grow(1);
		m.frustumCulled = false;
		m.name = name + '_CLOTH';
		m.userData.key = name;
		m.userData.fur = 0;
		m.castShadow = m.receiveShadow = true;
		this.pegs = new Pegs(hero, most);
		m.bind(this.pegs, new THREE.Matrix4());
		g.addEventListener('dispose', () => {
			if (this.growing) return;
			this.pegs.dispose();
			this.pic?.dispose();
		});
		hero.root.add(m);
		hero.meshes.push(m);
	}
	grow(n) {
		if (n <= this.room) return;
		this.room = Math.ceil((n * 1.4) / 1500) * 1500;
		const g = this.g;
		const F = (k, c, B = Float32Array) => {
			const a = new THREE.BufferAttribute(new B(this.room * c), c);
			a.setUsage(THREE.DynamicDrawUsage);
			g.setAttribute(k, a);
		};
		if (g.attributes.position) {
			this.growing = 1;
			g.dispose();
			this.growing = 0;
		}
		F('position', 3);
		F('normal', 3);
		F('aRest', 3);
		F('uv', 2);
		F('color', 3);
		F('skinIndex', 4);
		F('skinWeight', 4);
		g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.room * 4), 1));
	}
	thing(q) {
		return ITEMS[q.k];
	}
	look(q) {
		return find(this.hero, q);
	}
	same(q) {
		return JSON.stringify([q.k, q.r, q.s]);
	}
	// Puts the whole list on. fixed: spots that are known already, such as the one under the finger
	set(list, fixed = {}) {
		const old = new Map(this.units.map(u => [u.id, u]));
		this.list = list;
		this.units = [];
		list.forEach((q, i) => {
			for (const side of q.m ? [1, -1] : [1]) {
				const w = side < 0 ? twinOf(q) : q;
				const I = this.thing(q);
				const id = JSON.stringify([w.p, w.n, w.on]);
				const was = old.get(id);
				const s = (side > 0 && fixed[i]) || was?.s || this.look(w);
				if (!s) continue;
				const key = this.same(w);
				this.units.push({
					id,
					key,
					i,
					side,
					q: w,
					I,
					s,
					at: was?.key === key && was.s === s ? was.at : settle(s, w, I, this.hero),
					hang: hangOf(s),
				});
			}
		});
		this.pegs.units = this.units;
		this.draw();
		if (this.stick || this.units.some(u => u.I.decal))
			(this.stick ||= new Stickers(this.hero)).set(this.units);
	}
	// All points of all items, bent and laid out next to each other
	draw() {
		let n = 0;
		let f = 0;
		this.pictures();
		const shapes = this.units.map(u => {
			const S = u.I.shape(!!(u.q.d || u.q.t));
			n += S.n;
			f += S.idx.length;
			return S;
		});
		this.grow(max(n, f / 4));
		const g = this.g;
		const a = k => g.attributes[k].array;
		const P = a('position');
		const N = a('normal');
		const Q = a('aRest');
		const U = a('uv');
		const C = a('color');
		const si = a('skinIndex');
		const sw = a('skinWeight');
		const X = g.index.array;
		let v = 0;
		let x = 0;
		this.units.forEach((u, b) => {
			const S = shapes[b];
			const { s, l, c } = u.q;
			const m = u.side;
			const [cw, sw0, k1, k2, up] = u.at.K;
			const roll = (p, h, k) => {
				if (abs(k) < 0.02) return [p, h, 1, 0];
				const a = cl(p * k, -2.4, 2.4);
				const S1 = sin(a);
				const C1 = cos(a);
				return [S1 / k + (p - a / k) * C1 - h * S1, (1 - C1) / k + (p - a / k) * S1 + h * C1, C1, S1];
			};
			const dye = c.map(h => {
				col.set(h);
				return [col.r, col.g, col.b];
			});
			const base = v;
			u.from = x;
			for (let i = 0; i < S.n; i++, v++) {
				const px = S.pos[i * 3] * s * m;
				const py = S.pos[i * 3 + 1] * s;
				const pz = S.pos[i * 3 + 2] * s;
				const nx = S.nor[i * 3] * m;
				const ny = S.nor[i * 3 + 1];
				const nz = S.nor[i * 3 + 2];
				const e1 = px * cw + py * sw0;
				const e2 = py * cw - px * sw0;
				const n1 = nx * cw + ny * sw0;
				const n2 = ny * cw - nx * sw0;
				const A1 = roll(e1, pz, k1);
				const A2 = roll(e2, A1[1], k2);
				const m1 = n1 * A1[2] - nz * A1[3];
				const z1 = n1 * A1[3] + nz * A1[2];
				const m2 = n2 * A2[2] - z1 * A2[3];
				const az = n2 * A2[3] + z1 * A2[2];
				const ax = m1 * cw - m2 * sw0;
				const ay = m2 * cw + m1 * sw0;
				const L = hypot(ax, ay, az) || 1;
				const d = dye[S.dye[i]] || dye[0];
				P[v * 3] = A1[0] * cw - A2[0] * sw0;
				P[v * 3 + 1] = A2[0] * cw + A1[0] * sw0;
				P[v * 3 + 2] = A2[1] + up + l / 1e4;
				N[v * 3] = ax / L;
				N[v * 3 + 1] = ay / L;
				N[v * 3 + 2] = az / L;
				{
					const e = S.reg[i] === 7 && u.cell;
					Q[v * 3] = e ? e[0] + (((S.pos[i * 3] * m) / u.I.ink) * 0.5 + 0.5) * e[2] : 0;
					Q[v * 3 + 1] = e ? 1 - e[1] - (0.5 - (S.pos[i * 3 + 1] / u.I.ink) * 0.5) * e[2] : 0;
					Q[v * 3 + 2] = 0;
				}
				U[v * 2] = S.reg[i];
				U[v * 2 + 1] = 0.5;
				C[v * 3] = d[0];
				C[v * 3 + 1] = d[1];
				C[v * 3 + 2] = d[2];
				si[v * 4] = b;
				si[v * 4 + 1] = si[v * 4 + 2] = si[v * 4 + 3] = 0;
				sw[v * 4] = 1;
				sw[v * 4 + 1] = sw[v * 4 + 2] = sw[v * 4 + 3] = 0;
			}
			for (let i = 0; i < S.idx.length; i += 3, x += 3) {
				X[x] = base + S.idx[i];
				X[x + 1] = base + S.idx[i + (m > 0 ? 1 : 2)];
				X[x + 2] = base + S.idx[i + (m > 0 ? 2 : 1)];
			}
			u.to = x;
		});
		for (const k in g.attributes) g.attributes[k].needsUpdate = true;
		g.index.needsUpdate = true;
		X.fill(0, x);
		g.setDrawRange(0, x);
		this.count = x;
		this.mesh.visible = x > 0;
	}

	pictures() {
		const L = [...new Set(this.units.filter(u => (u.q.d || u.q.t) && !u.I.decal).map(u => u.i))];
		const P = L.map(i => inks(this.list[i]));
		const key = JSON.stringify(P);
		const n = L.length > 4 ? 4 : L.length > 1 ? 2 : 1;
		const s = 256;
		for (const q of this.units) {
			const i = L.indexOf(q.i);
			q.cell = i < 0 ? null : [(i % n) / n, Math.floor(i / n) / n, 1 / n];
		}
		if (key === this.inked) return;
		this.inked = key;
		this.pic?.dispose();
		this.pic = L.length ? inkOf(P, n) : null;
		this.mesh.material.userData.u.tDecal.value = this.pic || clear;
	}
	// The same items hung on the figure's own bones, for the 3D file
	fixed() {
		const G = this.g;
		const n = this.units.length ? G.attributes.position.count : 0;
		const g = new THREE.BufferGeometry();
		const P = new Float32Array(n * 3);
		const N = new Float32Array(n * 3);
		const I = new Uint16Array(n * 4);
		const W = new Float32Array(n * 4);
		const p = G.attributes.position.array;
		const q = G.attributes.normal.array;
		const on = G.attributes.skinIndex.array;
		for (let v = 0; v < n; v++) {
			const u = this.units[on[v * 4]] || this.units[0];
			const { o, x, y, n: z } = u.at;
			const h = (u.top ||= (() => {
				const l = [...u.hang].sort((a, b) => b[1] - a[1]).slice(0, 4);
				const s = l.reduce((a, b) => a + b[1], 0);
				return l.map(([b, w]) => [b, w / s]);
			})());
			for (let k = 0; k < 3; k++) {
				P[v * 3 + k] = o[k] + x[k] * p[v * 3] + y[k] * p[v * 3 + 1] + z[k] * p[v * 3 + 2];
				N[v * 3 + k] = x[k] * q[v * 3] + y[k] * q[v * 3 + 1] + z[k] * q[v * 3 + 2];
			}
			h.forEach(([b, w], k) => {
				I[v * 4 + k] = b;
				W[v * 4 + k] = w;
			});
		}
		g.setAttribute('position', new THREE.BufferAttribute(P, 3));
		g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
		g.setAttribute('uv', G.attributes.uv.clone());
		g.setAttribute('color', G.attributes.color.clone());
		g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
		g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
		g.setIndex(new THREE.BufferAttribute(G.index.array.slice(0, this.count), 1));
		return g;
	}
	// Where an item is on screen: middle, and how far it reaches, both from -1 to 1
	seen(i, cam, side = 1) {
		const k = this.units.findIndex(u => u.i === i && u.side === side);
		if (k < 0) return null;
		if (!this.mesh.visible) this.pegs.update();
		const M = this.pegs.bones[k].matrixWorld;
		const u = this.units[k];
		const c = new V3(0, 0, u.q.l / 1e4 + (u.I.high || 0) * 0.5 * u.q.s).applyMatrix4(M);
		const r = u.I.r * u.q.s * this.hero.group.scale.y;
		const facing = new V3()
			.setFromMatrixColumn(M, 2)
			.normalize()
			.dot(cam.position.clone().sub(c).normalize());
		const d = cam.position.distanceTo(c);
		const p = c.clone().project(cam);
		return { x: p.x, y: p.y, r: r / (d * Math.tan((cam.fov * PI) / 360)), facing, world: c };
	}
}
// The one call for the page: puts a list on a figure, or takes everything off again
export const noted = (hero, key, list) => {
	if (hero.made) {
		if (list?.length) hero.made[key] = structuredClone(list);
		else delete hero.made[key];
	}
};
export function wearPlaced(hero, list, fixed) {
	noted(hero, 'placed', list);
	if (!list?.length && !hero.placed) return;
	(hero.placed ||= new Placed(hero)).set(list || [], fixed);
}

// finding the spot under a finger The figure as it stands, flattened to the screen once
export class Still {
	constructor(hero, cam) {
		hero.group.updateMatrixWorld(true);
		hero.av.skel.update();
		this.hero = hero;
		this.cam = cam;
		this.from = hero.group.matrixWorld.clone().invert();
		this.L = solidOnes(hero).map(m => {
			const g = m.geometry;
			const p = g.attributes.position.array;
			const si = g.attributes.skinIndex.array;
			const sw = g.attributes.skinWeight.array;
			const B = m.skeleton.boneMatrices;
			const n = g.attributes.position.count;
			const W = new Float32Array(n * 3);
			for (let v = 0; v < n; v++) {
				let X = 0;
				let Y = 0;
				let Z = 0;
				const a = p[v * 3];
				const b = p[v * 3 + 1];
				const c = p[v * 3 + 2];
				for (let j = v * 4; j < v * 4 + 4; j++) {
					const w = sw[j];
					if (!w) continue;
					const o = si[j] * 16;
					X += w * (B[o] * a + B[o + 4] * b + B[o + 8] * c + B[o + 12]);
					Y += w * (B[o + 1] * a + B[o + 5] * b + B[o + 9] * c + B[o + 13]);
					Z += w * (B[o + 2] * a + B[o + 6] * b + B[o + 10] * c + B[o + 14]);
				}
				W[v * 3] = X;
				W[v * 3 + 1] = Y;
				W[v * 3 + 2] = Z;
			}
			return { m, W, S: new Float32Array(n * 3), I: g.index.array };
		});
		this.lay();
	}
	// where every point is on the screen now
	lay() {
		const { cam, hero } = this;
		this.key = this.now();
		this.move = new THREE.Matrix4().multiplyMatrices(hero.group.matrixWorld, this.from);
		const e = new THREE.Matrix4()
			.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
			.multiply(this.move).elements;
		for (const { W, S } of this.L)
			for (let v = 0; v < W.length; v += 3) {
				const X = W[v];
				const Y = W[v + 1];
				const Z = W[v + 2];
				const w = e[3] * X + e[7] * Y + e[11] * Z + e[15];
				S[v] = (e[0] * X + e[4] * Y + e[8] * Z + e[12]) / w;
				S[v + 1] = (e[1] * X + e[5] * Y + e[9] * Z + e[13]) / w;
				S[v + 2] = w;
			}
	}
	now() {
		return [
			...this.cam.matrixWorld.elements,
			...this.cam.projectionMatrix.elements,
			...this.hero.group.matrixWorld.elements,
		]
			.map(v => v.toFixed(4))
			.join();
	}
	get stale() {
		return this.now() !== this.key;
	}
	// x and y from -1 to 1. Answers the spot, and the way it faces as it stands now
	at(x, y) {
		let best = null;
		let depth = 1e9;
		for (const { m, S, W, I } of this.L)
			for (let i = 0; i < I.length; i += 3) {
				const a = I[i] * 3;
				const b = I[i + 1] * 3;
				const c = I[i + 2] * 3;
				const ax = S[a] - x;
				const bx = S[b] - x;
				const cx = S[c] - x;
				if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
				const ay = S[a + 1] - y;
				const by = S[b + 1] - y;
				const cy = S[c + 1] - y;
				if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0)) continue;
				const u = bx * cy - by * cx;
				const v = cx * ay - cy * ax;
				const w = ax * by - ay * bx;
				if (!((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0))) continue;
				const s = u + v + w;
				if (!s) continue;
				const z = (u * S[a + 2] + v * S[b + 2] + w * S[c + 2]) / s;
				if (z > 0 && z < depth) {
					depth = z;
					best = { mesh: m, t: [I[i], I[i + 1], I[i + 2]], u: [u / s, v / s, w / s], W };
				}
			}
		if (!best) return null;
		const { t, W } = best;
		const N = best.mesh.geometry.attributes.normal.array;
		const q = i => [W[t[i] * 3], W[t[i] * 3 + 1], W[t[i] * 3 + 2]];
		const a = q(0);
		const b = q(1);
		const c = q(2);
		const g = crs([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
		const P = best.mesh.geometry.attributes.position.array;
		const r = i => [P[t[i] * 3], P[t[i] * 3 + 1], P[t[i] * 3 + 2]];
		const A0 = r(0);
		const B0 = r(1);
		const C0 = r(2);
		const g0 = crs(
			[B0[0] - A0[0], B0[1] - A0[1], B0[2] - A0[2]],
			[C0[0] - A0[0], C0[1] - A0[1], C0[2] - A0[2]],
		);
		const eye = this.cam.position.clone().applyMatrix4(this.move.clone().invert());
		const to = [eye.x - a[0], eye.y - a[1], eye.z - a[2]];
		const out = dot(g0, mid(N, t, best.u)) > 0 ? 1 : -1;
		if (dot(g, to) * out < 0) best.flip = 1;
		delete best.W;
		return best;
	}
}

Still.prototype.open = function (p, turn = 0) {
	const c = cos(-turn);
	const s = sin(-turn);
	const e = this.cam.position;
	const E = [e.x * c + e.z * s, e.y, -e.x * s + e.z * c];
	const d0 = [E[0] - p.x, E[1] - p.y, E[2] - p.z];
	const l = hypot(...d0);
	const d = d0.map(v => v / l);
	const o = [p.x + d[0] * 0.014, p.y + d[1] * 0.014, p.z + d[2] * 0.014];
	for (const { W, I } of this.L)
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const q = I[i + 2] * 3;
			const ux = W[b] - W[a];
			const uy = W[b + 1] - W[a + 1];
			const uz = W[b + 2] - W[a + 2];
			const vx = W[q] - W[a];
			const vy = W[q + 1] - W[a + 1];
			const vz = W[q + 2] - W[a + 2];
			const hx = d[1] * vz - d[2] * vy;
			const hy = d[2] * vx - d[0] * vz;
			const hz = d[0] * vy - d[1] * vx;
			const D = ux * hx + uy * hy + uz * hz;
			if (abs(D) < 1e-12) continue;
			const f = 1 / D;
			const sx = o[0] - W[a];
			const sy = o[1] - W[a + 1];
			const sz = o[2] - W[a + 2];
			const u = f * (sx * hx + sy * hy + sz * hz);
			if (u < 0 || u > 1) continue;
			const gx = sy * uz - sz * uy;
			const gy = sz * ux - sx * uz;
			const gz = sx * uy - sy * ux;
			const v = f * (d[0] * gx + d[1] * gy + d[2] * gz);
			if (v < 0 || u + v > 1) continue;
			if (f * (vx * gx + vy * gy + vz * gz) > 0) return false;
		}
	return true;
};

function posed(hero, s, q) {
	const L = hangOf(s);
	const e = T.elements;
	const { bones: G, boneInverses: N } = hero.av.skel;
	const { n } = lies(s);
	e.fill(0);
	for (const [b, w] of L) {
		A.multiplyMatrices(G[b].matrixWorld, N[b]);
		for (let k = 0; k < 16; k++) e[k] += A.elements[k] * w;
	}
	const by = v => [
		e[0] * v[0] + e[4] * v[1] + e[8] * v[2],
		e[1] * v[0] + e[5] * v[1] + e[9] * v[2],
		e[2] * v[0] + e[6] * v[1] + e[10] * v[2],
	];
	const y = upAt(hero, q, n);
	const x = crs(y, n);
	const Z = nrm(crs(by(x), by(y)));
	const g = hero.group;
	const back = v => new V3(...v).applyQuaternion(g.quaternion.clone().invert()).toArray();
	const z = back(Z);
	const U = upOn(z);
	const Yb = back(by(y));
	const d = dot(Yb, z);
	const Y = nrm([Yb[0] - z[0] * d, Yb[1] - z[1] * d, Yb[2] - z[2] * d]);
	return Math.atan2(dot(crs(U, Y), z), dot(U, Y)) / RAD;
}
// q: the item, or its new place
export const angleOn = (hero, s, r, q) => turn(r + posed(hero, s, q));
export const angleFor = (hero, s, a, q) => round(turn(a - posed(hero, s, q)));
// The item under a point of the screen
export function pickPlaced(hero, cam, x, y, slack, first = -1, P = hero.placed) {
	if (!P?.count) return null;
	const asp = cam.aspect;
	let best = null;
	let d0 = 1e9;
	P.units.forEach(u => {
		const q = P.seen(u.i, cam, u.side);
		if (!q || q.facing < -0.25) return;
		const d = hypot((q.x - x) * asp, q.y - y) - q.r * 0.9;
		const k = d - (u.i === first ? slack * 0.5 : 0);
		if (d < slack && k < d0) {
			d0 = k;
			best = { i: u.i, side: u.side };
		}
	});
	return best;
}
// A free spot for a new item: on the chest, from the front, not on top of another one
export function chest(hero, list) {
	const J = hero.av.J;
	const c = J['J_Bip_C_UpperChest'];
	const h = J['J_Bip_C_Hips'];
	const u = (c[1] - h[1]) / 5;
	const w = J['J_Bip_L_UpperArm'][0];
	const all = solidOnes(hero).filter(m => !/^(hair|mane|headfur|cape)$/.test(m.userData.key));
	let first = null;
	const every = solidOnes(hero);
	const under = s => {
		const o = lies(s).o;
		let n = 0;
		for (const [dx, dy] of [
			[0, 0],
			[0.022, 0],
			[-0.022, 0],
			[0, 0.018],
			[0, -0.018],
		]) {
			const t = down(hero, [o[0] + dx, o[1] + dy, o[2] + 0.3], [0, 0, 1], 0.6, every);
			if (t && t.mesh !== s.mesh && lies(t).o[2] > o[2] + 0.004) n++;
		}
		return n > 1;
	};
	/* hair or a strap over it */ for (const [x, y] of [
		[0.55, 0.3],
		[-0.55, 0.3],
		[0, -0.6],
		[0.6, -1.1],
		[-0.6, -1.1],
		[0, -2.1],
		[0.6, -2.7],
		[-0.6, -2.7],
		[0, -3.6],
		[0.6, -4.3],
		[-0.6, -4.3],
		[0, 1],
	]) {
		const s = down(hero, [x * w, c[1] + y * u, c[2] + 0.35], [0, 0, 1], 0.6, all);
		if (!s) continue;
		const q = noteOf(s);
		first ||= s;
		if (under(s)) continue;
		if (
			!list.some(
				l =>
					hypot(l.p[0] - q.p[0], l.p[1] - q.p[1], l.p[2] - q.p[2]) < 350 ||
					(l.m && hypot(l.p[0] + q.p[0], l.p[1] - q.p[1], l.p[2] - q.p[2]) < 350),
			)
		)
			return s;
	}
	return first;
}
// Good places for an item nobody dragged there, used by Random
export const SPOTS = {
	chest: { p: [587, 12184, 1090], n: [15, 59, 80], on: 'outer' },
	arm: { p: [2070, 12899, 242], n: [6, 72, 70], on: 'outer' },
	thigh: { p: [1389, 7113, 488], n: [76, -7, 65], on: 'legs' },
	hip: { p: [1342, 8898, 592], n: [77, 11, 63], on: 'legs' },
	shoe: { p: [437, 945, 305], n: [-26, 31, 92], on: 'shoes' },
};
