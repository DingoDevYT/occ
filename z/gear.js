// Streetwear: reshapes real garments, colour-blocks them, and models hard gear (sneakers, headphones, straps, gloves)
import * as THREE from 'three';
import { REGIONS } from './shade.js';
import { Builder, FORM, prof, TAU, PI, spow } from '../js/geo.js';
import { H, V3, clamp, lerp, smooth, bump } from './avatar.js';
import { reLegs, beltOn, SURF } from './wear.js';
const { sin, cos, abs, min, max, hypot } = Math;
export function renormal(p) {
	// smooth normals across seams
	const id = new Map();
	const w = new Int32Array(p.n);
	const N = [];
	for (let i = 0; i < p.n; i++) {
		const k =
			((p.pos[i * 3] * 2e4) | 0) +
			'_' +
			((p.pos[i * 3 + 1] * 2e4) | 0) +
			'_' +
			((p.pos[i * 3 + 2] * 2e4) | 0);
		let v = id.get(k);
		if (v === undefined) {
			v = N.length / 3;
			id.set(k, v);
			N.push(0, 0, 0);
		}
		w[i] = v;
	}
	const P = p.pos;
	for (let i = 0; i < p.idx.length; i += 3) {
		const a = p.idx[i] * 3;
		const b = p.idx[i + 1] * 3;
		const c = p.idx[i + 2] * 3;
		const ux = P[b] - P[a];
		const uy = P[b + 1] - P[a + 1];
		const uz = P[b + 2] - P[a + 2];
		const vx = P[c] - P[a];
		const vy = P[c + 1] - P[a + 1];
		const vz = P[c + 2] - P[a + 2];
		const x = uy * vz - uz * vy;
		const y = uz * vx - ux * vz;
		const z = ux * vy - uy * vx;
		for (const k of [a, b, c]) {
			const q = w[k / 3] * 3;
			N[q] += x;
			N[q + 1] += y;
			N[q + 2] += z;
		}
	}
	for (let i = 0; i < p.n; i++) {
		const q = w[i] * 3;
		const l = hypot(N[q], N[q + 1], N[q + 2]) || 1;
		let s = 1;
		if (N[q] * p.nor[i * 3] + N[q + 1] * p.nor[i * 3 + 1] + N[q + 2] * p.nor[i * 3 + 2] < 0 && 0) s = -1;
		p.nor[i * 3] = (N[q] / l) * s;
		p.nor[i * 3 + 1] = (N[q + 1] / l) * s;
		p.nor[i * 3 + 2] = (N[q + 2] / l) * s;
	}
}
// Hood cords: the two small loose pieces at the front
function cords(p) {
	const w = new Int32Array(p.n).map((_, i) => i);
	const f = i => {
		while (w[i] !== i) i = w[i] = w[w[i]];
		return i;
	};
	const id = new Map();
	const n = {};
	for (let i = 0; i < p.n; i++) {
		const k =
			Math.round(p.pos[i * 3] * 2e4) +
			'_' +
			Math.round(p.pos[i * 3 + 1] * 2e4) +
			'_' +
			Math.round(p.pos[i * 3 + 2] * 2e4);
		if (id.has(k)) w[f(i)] = f(id.get(k));
		else id.set(k, i);
	}
	for (let i = 0; i < p.idx.length; i += 3) for (const e of [1, 2]) w[f(p.idx[i + e])] = f(p.idx[i]);
	for (let i = 0; i < p.idx.length; i += 3) {
		const k = f(p.idx[i]);
		n[k] = (n[k] || 0) + 1;
	}
	const o = [];
	for (let i = 0; i < p.n; i++) if ((n[f(i)] || 0) < 60) o.push(i);
	return o;
}
// Real tops, longer or cropped, with fuller sleeves and body
export const topEdit =
	(o = {}) =>
	(p, J) => {
		const sh = J[H('L_UpperArm')];
		const wr = J[H('L_Hand')];
		const ch = J[H('C_UpperChest')];
		const hip = J[H('L_UpperLeg')];
		const P = p.pos;
		for (let i = 0; i < p.n; i++) {
			const S = P[i * 3] < 0 ? -1 : 1;
			let a = abs(P[i * 3]);
			let y = P[i * 3 + 1];
			let z = P[i * 3 + 2];
			const arm = smooth(sh[0] + 0.03, sh[0] + 0.13, a) * smooth(sh[1] - 0.2, sh[1] - 0.1, y);
			const t = clamp((a - sh[0]) / (wr[0] - sh[0]));
			if (arm < 0.5 || y < sh[1] - 0.16) {
				const y1 = ch[1] - 0.02;
				if (y < y1) y = y1 - (y1 - y) * (1 + (o.len || 0));
				const f = 1 + (o.wide || 0) * smooth(ch[1] + 0.05, ch[1] - 0.08, y);
				a = lerp(a * f, a, arm);
				z = lerp(z * f, z, arm);
			}
			if (arm) {
				const f = 1 + (o.sleeve || 0) * 1.15 * smooth(0.04, 0.4, t) * (1 - 0.35 * smooth(0.75, 1, t));
				const slim = o.cuff ? lerp(1, 1 - o.cuff, smooth(0.93, 1, t)) : 1;
				y = lerp(y, sh[1] + (y - sh[1]) * f * slim - (o.sleeve || 0) * 0.02 * sin(t * PI), arm);
				z = lerp(z, sh[2] + (z - sh[2]) * f * slim, arm);
				if (o.sleeveLen !== undefined) a = lerp(a, sh[0] + (a - sh[0]) * o.sleeveLen, arm);
			}
			P[i * 3] = S * a;
			P[i * 3 + 1] = y;
			P[i * 3 + 2] = z;
		}
		renormal(p);
		p.mark = cords(p);
	};
// Trousers: from slim to huge, with folds that stack above the shoe
export const legEdit =
	(o = {}) =>
	(p, J) =>
		reLegs(p, J, o);
// Hard gear is modelled in the body's rest pose
export const R = i => [i / 8 + 0.001, 0, 0];
export function solid(key, kind, ids, fn, more = {}) {
	const f = FORM.on;
	FORM.on = false;
	const b = new Builder();
	b.k = 'x';
	fn(b);
	FORM.on = f;
	const s = b.b.x;
	if (!s) return null;
	const n = s.pos.length / 3;
	const uv = new Float32Array(n * 2);
	for (let i = 0; i < n; i++) uv[i * 2] = Math.round(s.col[i * 3] * 8);
	const m = new Map();
	const O = { pos: [], nor: [], uv: [], si: [], sw: [], idx: [] };
	for (let i = 0; i < s.idx.length; i += 3) {
		const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]];
		const r = uv[Math.min(...t) * 2];
		for (const v of t) {
			const k = v * 8 + r;
			let q = m.get(k);
			if (q === undefined) {
				q = O.uv.length / 2;
				m.set(k, q);
				O.uv.push(r, s.col[v * 3 + 2] === 0 && s.col[v * 3 + 1] > 0.002 ? 5 + s.col[v * 3 + 1] : 0);
				for (let c = 0; c < 3; c++) {
					O.pos.push(s.pos[v * 3 + c]);
					O.nor.push(s.nor[v * 3 + c]);
				}
				for (let c = 0; c < 4; c++) {
					O.si.push(s.si[v * 4 + c]);
					O.sw.push(s.sw[v * 4 + c]);
				}
			}
			O.idx.push(q);
		}
	}
	return {
		name: key + '_CLOTH',
		key,
		kind,
		n: O.uv.length / 2,
		pos: Float32Array.from(O.pos),
		nor: Float32Array.from(O.nor),
		uv: Float32Array.from(O.uv),
		idx: O.idx,
		si: Uint16Array.from(O.si),
		sw: Float32Array.from(O.sw),
		ids,
		morphs: [],
		map: null,
		alpha: 'OPAQUE',
		gear: 1,
		...more,
	};
}
let sideNow = 1;
export const both = (b, fn) => {
	sideNow = 1;
	fn(1);
	sideNow = -1;
	b.in(new THREE.Matrix4().makeScale(-1, 1, 1), () => fn(-1));
	sideNow = 1;
};
// Rests a finished piece on whatever is under it once everything is shaped: skin, shirt or collar
function settle(p, list, J) {
	const c = 0.012;
	const n = J[H('C_Neck')];
	const T = new Map();
	const key = (x, z) => Math.floor(x / c) * 4096 + Math.floor(z / c);
	for (const q of list) {
		if (q === p || !/^(body|top|outer|neck|cape)$/.test(q.key) || !(q.kind === 'skin' || q.kind === 'cloth'))
			continue;
		const I = q.idx;
		const X = q.pos;
		for (let i = 0; i < I.length; i++) {
			const k = I[i] * 3;
			const x = X[k];
			const y = X[k + 1];
			const z = X[k + 2];
			if (y < n[1] - 0.2 || y > n[1] + 0.09 || Math.abs(x) > 0.24 || Math.hypot(x, z - n[2]) < 0.058)
				continue;
			const h = key(x, z);
			if (!(T.get(h) >= y)) T.set(h, y);
		}
	}
	const X = p.pos;
	const z0 = n[2];
	const miss = [[], []];
	for (let i = 0; i < p.n * 3; i += 3) {
		const h = T.get(key(X[i], X[i + 2]));
		if (h !== undefined) miss[X[i + 2] > z0 + 0.01 ? 1 : 0].push(h - X[i + 1]);
	}
	const at = (l, q) => {
		l.sort((a, b) => a - b);
		return l.length ? clamp(l[Math.floor((l.length - 1) * q)], 0, 0.09) : 0;
	};
	const back = at(miss[0], 0.9);
	const front = at(miss[1], 0.62);
	for (let i = 0; i < p.n * 3; i += 3) X[i + 1] += lerp(back, front, clamp((X[i + 2] - z0 + 0.07) / 0.14));
}
function phonesAt(J, o = {}) {
	const n = J[H('C_Neck')];
	const ids = [H('C_UpperChest')];
	const w = () => [0, 1];
	const F = 1 + (o.fit ?? 0.34);
	const y = n[1] + 0.012 - (F - 1) * 0.085;
	const z = n[2] + 0.026;
	return solid('phones', 'cloth', ids, b =>
		b.skin(w, () => {
			b.tube(
				[
					[-0.074, y + 0.004, z + 0.036],
					[-0.088, y + 0.014, z - 0.012],
					[-0.062, y + 0.034, z - 0.066],
					[0, y + 0.044, z - 0.088],
					[0.062, y + 0.034, z - 0.066],
					[0.088, y + 0.014, z - 0.012],
					[0.074, y + 0.004, z + 0.036],
				].map(p => [p[0] * F, p[1], z + (p[2] - z) * F]),
				0.0095,
				{
					rb: 0.0145,
					hint: p => [0, 1, 0.15],
					nu: 14,
					nv: 40,
					soft: 1,
					col: (u, v) => R(abs(v - 0.5) < 0.27 ? 0 : 3),
				},
			);
			both(b, () => {
				const m = new THREE.Matrix4()
					.makeRotationFromEuler(new THREE.Euler(-0.18, 0.55, -0.24))
					.setPosition(0.074 * F, y - 0.022, z + 0.056 * F);
				b.in(m, () => {
					const c = (r0, r1, a, z, g) =>
						b.grid(
							(u, v) => {
								const t = TAU * u;
								const pf = [
									[0, a],
									[r1 * 0.8, a],
									[r1, a - 0.003],
									[r0, a - (a - z) * 0.5],
									[r0 * 0.96, z],
									[0, z],
								][Math.round(v * 5)];
								return [pf[0] * sin(t), pf[0] * cos(t) * 1.14, pf[1]];
							},
							36,
							5,
							{ raw: 1, col: (u, v) => R(typeof g === 'function' ? g(v) : g) },
						);
					c(0.035, 0.032, 0.019, 0.003, 0);
					c(0.026, 0.024, 0.0225, 0.015, 4);
					c(0.015, 0.013, 0.0245, 0.018, 5);
					b.grid(
						(u, v) => {
							const t = TAU * u;
							const q = TAU * v;
							return [
								(0.025 + 0.0095 * cos(q)) * sin(t),
								(0.029 + 0.0095 * cos(q)) * cos(t),
								-0.006 + 0.0085 * sin(q),
							];
						},
						32,
						12,
						{ raw: 1, soft: 1, col: R(2) },
					);
				});
			});
		}),
	);
}
export const GEAR = {
	sneakers(J, o = {}) {
		const an = J[H('L_Foot')];
		const ids = [H('L_Foot'), H('L_ToeBase'), H('R_Foot'), H('R_ToeBase'), H('L_LowerLeg'), H('R_LowerLeg')];
		const tb = J[H('L_ToeBase')];
		const z0 = an[2] - 0.072;
		const L = 0.252 * (1 + (o.long || 0) * 0.1);
		const so = 0.046 * (1 + (o.sole ?? 0.2));
		const X = an[0] + 0.01;
		const W = prof([
			[0, 0.026],
			[0.06, 0.036],
			[0.25, 0.037],
			[0.45, 0.038],
			[0.68, 0.048],
			[0.86, 0.044],
			[0.96, 0.026],
			[1, 0.004],
		]);
		const Wi = prof([
			[0, 0.026],
			[0.06, 0.034],
			[0.28, 0.029],
			[0.45, 0.028],
			[0.7, 0.037],
			[0.88, 0.037],
			[0.96, 0.024],
			[1, 0.004],
		]);
		const w = (x, y, z) => {
			const L = sideNow > 0;
			const t = smooth(tb[2] - 0.02, tb[2] + 0.03, z);
			const k = smooth(an[1] + 0.012, an[1] + 0.05, y);
			return [L ? 0 : 2, (1 - t) * (1 - k), L ? 1 : 3, t * (1 - k), L ? 4 : 5, k];
		};
		const rim = u => {
			const a = u * TAU;
			const t = 0.5 - 0.5 * cos(a);
			const s = sin(a) >= 0 ? 1 : -1;
			return [X + s * (s > 0 ? W(t) : Wi(t)) * (abs(sin(a)) < 1e-6 ? 0 : 1), z0 + t * L, t];
		};
		const lift = t => 0.014 * smooth(0.72, 1, t) ** 2 + 0.004 * smooth(0.14, 0, t);
		return solid('shoes', 'cloth', ids, b => {
			b.skin(w, () =>
				both(b, () => {
					const pf = [
						[0, 0, 5],
						[0.9, 0, 5],
						[1.06, 0.004, 5],
						[1.11, 0.012, 5],
						[1.07, 0.017, 5],
						[1.16, 0.02, 1],
						[1.2, 0.6 * so, 1],
						[1.14, 0.68 * so, 1],
						[1.13, 0.74 * so, 4],
						[1.13, 0.84 * so, 4],
						[1.12, 0.9 * so, 1],
						[1.05, so, 1],
						[0.96, so + 0.003, 1],
						[0.4, so + 0.004, 1],
					];
					const N = pf.length - 1;
					b.grid(
						(u, v) => {
							const q = pf[Math.round(v * N)];
							const [x, z, t] = rim(u);
							const cx = X;
							const cz = z0 + 0.5 * L;
							const tr = q[1] < 0.02 && q[0] > 0.8 ? 0.0022 * (Math.round(u * 72) % 2) : 0;
							return [
								cx + (x - cx) * q[0],
								q[1] * (1 + 0.12 * smooth(0.3, 0, t)) + lift(t) + tr,
								cz + (z - cz) * (1 + (q[0] - 1) * 0.42),
							];
						},
						72,
						N,
						{ raw: 1, soft: 1, col: (u, v) => R(pf[Math.round(v * N)][2]) },
					); // sole in layers with a tread
					const top = prof([
						[0, 0.07],
						[0.1, 0.082],
						[0.28, 0.084],
						[0.44, 0.068],
						[0.6, 0.046],
						[0.78, 0.036],
						[0.92, 0.03],
						[1, 0.012],
					]);
					const puff = t => 1.01 + 0.05 * bump(t, 0.8, 0.16);
					b.grid(
						(u, v) => {
							const t = v;
							const a = PI * u;
							const wi = lerp(Wi(t), W(t), smooth(0.2, 0.8, u)) * puff(t) * Math.sqrt(clamp(t / 0.055));
							const h = top(t);
							const e = 0.74;
							return [
								X + -spow(cos(a), e) * wi,
								so - 0.006 + lift(t) + spow(sin(a), 0.82) * h,
								z0 + t * L * 0.985 + 0.003,
							];
						},
						28,
						40,
						{
							raw: 1,
							soft: 1,
							open: 1,
							flip: sideNow > 0,
							col: (u, v) => {
								const s = abs(u - 0.5) * 2;
								const bar =
									(s > 0.5 && abs(v - 0.36 - (s - 0.5) * 0.22) < 0.035) ||
									(s > 0.5 && abs(v - 0.47 - (s - 0.5) * 0.22) < 0.018);
								return R(v > 0.82 ? 3 : v < 0.15 ? 3 : bar ? 4 : 0);
							},
						},
					);
					b.tube(
						[
							[X, so + 0.058, z0 + 0.148],
							[X, so + 0.08, z0 + 0.116],
							[X, so + 0.102, z0 + 0.1],
							[X, so + 0.114, z0 + 0.098],
						],
						[0.016, 0.023, 0.025, 0.02],
						{ rb: 0.0075, hint: [0, 0.5, 1], nu: 14, nv: 12, soft: 1, col: R(3) },
					); // tongue
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const q = TAU * v;
							const r = 0.0135;
							return [
								X + (0.034 + r * cos(q)) * sin(a),
								so + 0.092 - 0.014 * cos(a) + r * sin(q) * 1.25 + 0.012 * (1 - cos(a)) * 0.5,
								z0 + 0.058 + (0.045 + r * cos(q)) * cos(a),
							];
						},
						28,
						12,
						{ raw: 1, soft: 1, col: R(3) },
					); // padded collar
					for (let i = 0; i < 4; i++) {
						const t = 0.37 + i * 0.085;
						const y = so + top(t) + 0.004 + lift(t);
						const z = z0 + t * L;
						b.tube(
							[
								[X - 0.022, y - 0.01, z + 0.006],
								[X - 0.008, y + 0.002, z],
								[X + 0.008, y + 0.002, z],
								[X + 0.022, y - 0.01, z + 0.006],
							],
							0.0034,
							{ rb: 0.0024, hint: [0, 1, 0], nu: 8, nv: 10, soft: 1, col: R(1) },
						);
					}
					b.tube(
						[
							[X, so + 0.06, z0 - 0.001],
							[X, so + 0.098, z0 - 0.01],
							[X, so + 0.118, z0 + 0.002],
						],
						0.0075,
						{ rb: 0.003, hint: [0, 0, 1], nu: 8, nv: 8, soft: 1, col: R(4) },
					);
				}),
			);
		});
	},
	phones(J, o = {}) {
		const p = phonesAt(J, o);
		p.settle = settle;
		return p;
	},
	choker(J) {
		const n = J[H('C_Neck')];
		const ids = [H('C_Neck')];
		return solid('choker', 'cloth', ids, b =>
			b.skin(
				() => [0, 1],
				() => {
					b.grid(
						(u, v) => {
							const t = TAU * u;
							const q = TAU * v;
							return [
								(0.0465 + 0.0026 * cos(q)) * sin(t),
								n[1] + 0.04 + 0.0085 * sin(q) - 0.006 * cos(t),
								n[2] + 0.006 + (0.0475 + 0.0026 * cos(q)) * cos(t),
							];
						},
						40,
						8,
						{ raw: 1, col: R(0) },
					);
					b.grid(
						(u, v) => {
							const t = TAU * u;
							const q = TAU * v;
							return [
								(0.0085 + 0.0018 * cos(q)) * sin(t),
								n[1] + 0.022 + (0.0085 + 0.0018 * cos(q)) * cos(t),
								n[2] + 0.0565 + 0.0018 * sin(q),
							];
						},
						22,
						8,
						{ raw: 1, soft: 1, col: R(5) },
					);
				},
			),
		);
	},
	belt(J, o = {}) {
		return beltOn(J, o);
	},
	gloves(J) {
		return null;
	},
	goggles(J, o = {}) {
		const h = J[H('C_Head')];
		const ids = [H('C_Head')];
		const y = h[1] + 0.15;
		const cz = h[2] + 0.012;
		return solid(
			'goggles',
			'cloth',
			ids,
			b =>
				b.skin(
					() => [0, 1],
					() => {
						b.grid(
							(u, v) => {
								const t = TAU * u;
								const q = TAU * v;
								return [
									(0.108 + 0.003 * cos(q)) * sin(t),
									y + 0.012 * sin(q) + 0.018 * -cos(t) * -1,
									cz + (0.112 + 0.003 * cos(q)) * cos(t),
								];
							},
							60,
							8,
							{ raw: 1, col: R(0) },
						);
						both(b, () => {
							const m = new THREE.Matrix4()
								.makeRotationFromEuler(new THREE.Euler(-0.38, 0.36, 0))
								.setPosition(0.04, y + 0.022, cz + 0.108);
							b.in(m, () => {
								b.grid(
									(u, v) => {
										const t = TAU * u;
										const q = TAU * v;
										return [
											(0.031 + 0.0075 * cos(q)) * spow(sin(t), 0.8),
											(0.026 + 0.0075 * cos(q)) * spow(cos(t), 0.8),
											0.0085 * sin(q),
										];
									},
									32,
									10,
									{ raw: 1, soft: 1, col: R(5) },
								);
								b.blob([0, 0, -0.001], [0.03, 0.025, 0.009], { nu: 24, nv: 12, soft: 1, col: R(4) });
							});
						});
					},
				),
			{ space: 'head' },
		);
	},
};
// Flat graphics printed on clothes. All original
export function graphic(kind, a = '#ffffff', b = '#ff4a2e') {
	const c = document.createElement('canvas');
	c.width = c.height = 512;
	const g = c.getContext('2d');
	g.clearRect(0, 0, 512, 512);
	g.fillStyle = a;
	g.textAlign = 'center';
	g.lineJoin = 'round';
	if (kind === 'signal') {
		g.font = '900 150px "Arial Black", Impact, sans-serif';
		g.save();
		g.translate(256, 190);
		g.transform(1, -0.06, -0.12, 1, 0, 0);
		g.fillText('NO', 0, 0);
		g.scale(0.86, 1);
		g.fillText('SIGNAL', 0, 135);
		g.restore();
		g.fillStyle = b;
		g.fillRect(40, 372, 432, 20);
		for (let i = 0; i < 26; i++) g.fillRect(44 + i * 17, 404, i % 3 ? 5 : 11, 44);
	}
	if (kind === 'cat') {
		g.lineWidth = 26;
		g.strokeStyle = a;
		g.beginPath();
		g.moveTo(96, 300);
		g.lineTo(96, 110);
		g.lineTo(186, 190);
		g.lineTo(326, 190);
		g.lineTo(416, 110);
		g.lineTo(416, 300);
		g.quadraticCurveTo(416, 420, 256, 420);
		g.quadraticCurveTo(96, 420, 96, 300);
		g.stroke();
		g.fillStyle = b;
		g.fillRect(170, 262, 34, 62);
		g.fillRect(308, 262, 34, 62);
		g.fillStyle = a;
		g.fillRect(238, 340, 36, 18);
	}
	if (kind === 'number') {
		g.font = '900 330px "Arial Black", Impact, sans-serif';
		g.save();
		g.transform(1, 0, -0.14, 1, 40, 0);
		g.fillText('09', 256, 340);
		g.restore();
		g.fillStyle = b;
		for (let i = 0; i < 9; i++) {
			g.beginPath();
			g.moveTo(40 + i * 50, 400);
			g.lineTo(66 + i * 50, 400);
			g.lineTo(46 + i * 50, 446);
			g.lineTo(20 + i * 50, 446);
			g.fill();
		}
	}
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}
const f = v => Number(v).toFixed(4);
// fn for materials that use DESIGN.wear: pass it as look.fn
export const WEARFN = 'float st(float d, float w){ return smoothstep(-w, w, d); }';
// Colour blocking, worked out per pixel so every edge stays sharp
export const PATTERNS = {
	plain: 'Plain',
	stripes: 'Stripes',
	pin: 'Pinstripe',
	checks: 'Checks',
	dots: 'Dots',
	plaid: 'Plaid',
	lattice: 'Lattice',
	argyle: 'Argyle',
	camo: 'Camo',
	zigzag: 'Zigzag',
	stars: 'Stars',
	flowers: 'Flowers',
	leaves: 'Leaves',
	hearts: 'Hearts',
};

const PAT = {
	// each gives p: 0..1 how much of the pattern colour shows
	plain: '',
	stripes: 'p = st(.25 - abs(fract(q.y / S) - .5), w / S);',
	pin: 'p = st(.055 - abs(fract(q.x / S) - .5), w / S);',
	checks: 'vec2 g = floor(q / S * 2.); p = mod(g.x + g.y, 2.);',
	dots: 'vec2 g = q / S; g.x += .5 * mod(floor(g.y), 2.); p = st(.24 - length(fract(g) - .5), w / S);',
	plaid:
		'vec2 g = abs(fract(q / S * .55) - .5); p = .42 * st(.17 - g.x, w / S * .55) + .42 * st(.17 - g.y, w / S * .55); vec2 h = abs(fract(q / S * .55 + .5) - .5); p = max(p, .9 * max(st(.022 - h.x, w / S * .55), st(.022 - h.y, w / S * .55)));',
	lattice:
		'vec2 g = fract(q / S * .8); float a0 = 9., a1 = 9.; for (int i = 0; i < 4; i++) { float d = length(g - vec2(float(i % 2), float(i / 2))); if (d < a0) { a1 = a0; a0 = d; } else a1 = min(a1, d); } p = st(.685 - a1, w / S * .8);',
	argyle:
		'vec2 g = q / S * vec2(.8, .5); vec2 f = abs(fract(g) - .5); float d = f.x + f.y; p = .55 * st(.5 - d, w / S); vec2 f2 = abs(fract(g + .5) - .5); p = max(p, st(.018 - abs(f2.x + f2.y - .5), w / S));',
	camo: 'vec2 g = q / S; float n = sin(g.x * 1.9 + sin(g.y * 1.3 + 1.) * 1.6) + sin(g.y * 2.3 + sin(g.x * 1.1) * 1.9), n2 = sin(g.x * 1.5 + 4. + sin(g.y * 2.1) * 1.4) + sin(g.y * 1.7 + 2. + sin(g.x * 2.4) * 1.3); p = max(.38 * st(n - .25, .05), .85 * st(n2 - .55, .05));',
	zigzag: 'float z = abs(fract(q.x / S) - .5) * S * .9; p = st(.25 - abs(fract((q.y + z) / S) - .5), w / S);',
	stars:
		'vec2 g = q / S * .8; g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g) - .5; float an = atan(f.x, f.y), rr = length(f); float sk = cos(floor(.5 + an / 1.2566) * 1.2566 - an); p = st(.15 / max(.35, sk * sk * sk) * .72 - rr, w / S);',
	flowers:
		'vec2 g = q / S * .52; g.x += .5 * mod(floor(g.y), 2.); float h = fract(sin(dot(floor(g), vec2(12.9, 78.2))) * 43758.5), an = h * 6.2832; vec2 f = fract(g) - .5; f = vec2(f.x * cos(an) - f.y * sin(an), f.x * sin(an) + f.y * cos(an)); float rr = length(f), pe = .17 + .11 * abs(cos(2.5 * atan(f.x, f.y))) + .03 * h; p = st(pe - rr, w / S * .52) * (1. - .8 * st(.055 - rr, w / S * .52));',
	leaves:
		'vec2 g = q / S * .60; g.x += .5 * mod(floor(g.y), 2.); float h = fract(sin(dot(floor(g), vec2(12.9, 78.2))) * 43758.5), an = h * 6.2832; vec2 f = fract(g) - .5; f = vec2(f.x * cos(an) - f.y * sin(an), f.x * sin(an) + f.y * cos(an)); float yy = f.y / .40, d = .135 * (1. - yy * yy) * (1. - .35 * yy) - abs(f.x); p = st(d, w / S * .6) * (1. - .7 * st(.011 - abs(f.x), w / S * .6)); p = max(p, .8 * st(.012 - abs(f.x), w / S * .6) * step(-.48, f.y) * step(f.y, -.30));',
	hearts:
		'vec2 g = q / S * .62; g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g) - .5; p = st(.23 - length(vec2(f.x, f.y * 1.05 - sqrt(abs(f.x)) * .40 + .06)), w / S * .62);',
};
const PATN = Object.keys(PAT);
const PATS = PATN.slice(1)
	.map((k, i) => `${i ? 'else ' : ''}if (pn < ${i + 1}.5) { ${PAT[k]} }`)
	.join(' ');
export const DESIGN = {
	wear: (J, o = {}) => {
		const on = v => f(v ? 1 : 0);
		const pat = o.pat !== undefined;
		const s = J[H('L_UpperArm')];
		const w = J[H('L_Hand')];
		const h = J[H('L_UpperLeg')];
		const k = J[H('L_LowerLeg')];
		const n = J[H('C_Neck')];
		const S = 0.034 * 1.9 ** (o.size || 0);
		const y1 = n[1] - 0.02;
		const y0 = h[1] + 0.02;
		return `{ int ri = gl_FrontFacing ? int(vG + .5) : 2; float ax = abs(R.x), S = ${f(S)}; bool ar = ax - ${f(s[0] + 0.05)} + (R.y - ${f(s[1])}) * .22 > 0. && R.y > ${f(s[1] - 0.2)}; if (${on(!(o.leg || o.arms === 0))} > .5 && ri == 3 && !ar) ri = 0; vec3 k = ri == 7 ? uC[0] * .80 : uC[ri > 5 ? 1 : ri]; bool lg = ${on(o.leg)} > .5, odd = ${on(o.split)} > .5; float t = ar ? atan(R.z - ${f(s[2])}, R.y - ${f(s[1])}) / 6.28319 : lg ? atan(ax - ${f((h[0] + k[0]) / 2)}, R.z - ${f(h[2])}) / 6.28319 : (atan(R.x, R.z - .012) + atan(R.x * .70, R.z - .012)) * .5 / 6.28319; float ci = ar ? .30 : lg ? .42 : .84, wt = min(fwidth(t), fwidth(fract(t + .5))) * ci, v = abs(vMapUv.y) > 1e-4 ? vMapUv.y : ar ? ax : R.y; float NN = max(1., floor(ci / S + .5)); vec2 q = vec2(t * NN * S, v); float w = max(wt, fwidth(v)) * .8, p = 0.;
    if (odd && ri == 3 && R.x < 0.) k = uC[4]; if (ri == 0 || ri == 3) k = mix(k, uC[2], ${f(o.fade || 0)} * smoothstep(${f(y1)}, ${f(y0)}, R.y));
    ${pat ? `float pn = ${f(Math.max(0, PATN.indexOf(o.pat)))}; if (pn > .5 && (ri == 0 || ri == 3 && ${on(o.sleeves !== false)} > .5)) { ${PATS} k = mix(k, odd ? uC[1] : uC[4], clamp(p, 0., 1.)); }` : ''}
    if (ri == 1 && ${on(o.knit !== false)} > .5) { float r = abs(fract(t * (lg ? 44. : ci * 105.)) - .5); k *= 1. - .16 * st(r - .25, wt / ci * 60.) * (1. - smoothstep(.15, .5, wt / ci * 60.)); }
    c = k; gl = ri == 5 ? 0. : ${f(max(0, o.gloss || 0))}; me = ri == 5 ? 1. : 0.; em = uEmit * (ri == 4 ? 1. : 0.); }`;
	},
	street: J => {
		const s = J[H('L_UpperArm')];
		const w = J[H('L_Hand')];
		const c = J[H('C_UpperChest')];
		const h = J[H('L_UpperLeg')];
		return `{ float a = abs(R.x), arm = aa(a - ${f(s[0] + 0.028)} - max(0., ${f(s[1] + 0.05)} - R.y) * .36); float l0 = dot(toS(diffuseColor.rgb), vec3(.33)); vec3 sl = uC[3] * mix(.72, 1.08, smoothstep(.45, .98, l0)); c = mix(c, sl, arm);
    float yoke = aa(R.y - (uDec.y + uDec.w * .50) - a * .22) * (1. - arm); c = mix(c, sl, yoke); c = mix(c, uC[4], band(R.y - (uDec.y + uDec.w * .50) - a * .22, .0035) * (1. - arm)); // shoulder panel with piping
    float t = (a - ${f(s[0])}) / ${f(w[0] - s[0])}; c = mix(c, uC[4], arm * band(t - .46, .030)); c = mix(c, uC[5], arm * band(t - .56, .012)); c = mix(c, uC[5], arm * band(t - .985, .010)); c = mix(c, sl * .8, arm * aa(t - 1.0));
    vec2 q = (vec2(R.x, R.y) - uDec.xy) / uDec.zw + .5; if (R.z > ${f(c[2])} && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 d = texture2D(tDecal, q); c = mix(c, d.rgb * mix(.80, 1.02, smoothstep(.45, .98, l0)), d.a); }
    vec2 k = (vec2(-R.x, R.y) - vec2(0., uDec.y - .035)) / (uDec.zw * 1.75) + .5; if (R.z < ${f(c[2] - 0.02)} && k.x > 0. && k.x < 1. && k.y > 0. && k.y < 1.) { vec4 d = texture2D(tDecal, k); c = mix(c, d.rgb, d.a); } if (vR.x > 5.) c = uC[5]; }`;
	},
	cargo: J => {
		const h = J[H('L_UpperLeg')];
		const k = J[H('L_LowerLeg')];
		const n = J[H('L_Foot')];
		return `{ float a = abs(R.x), out1 = R.x * sign(R.x) - ${f(h[0])}; float l0 = dot(toS(c), vec3(.33)); float kn = band(R.y - ${f(k[1] + 0.02)}, .055) * step(${f(h[2] - 0.01)}, R.z); c = mix(c, uC[3], kn * .9); c = mix(c, uC[4], band(abs(R.y - ${f(k[1] + 0.02)}) - .055, .0022) * step(${f(h[2] - 0.01)}, R.z));
    float side = band(R.z - ${f(h[2] + 0.004)}, .0085) * step(.02, out1); c = mix(c, uC[4], side * step(R.y, ${f(h[1] - 0.03)})); c = mix(c, uC[5], band(R.y - ${f(n[1] + 0.045)}, .003)); }`;
	},
	gear: () => REGIONS({ gl: [0.8, 0.8, 0.25, 0.25], me: [0, 1], em: [1, 0] }),
	hair: J => {
		const h = J[H('C_Head')];
		return `{ float l = dot(toS(c), vec3(.33)); vec3 un = mix(uC[3] * .55, uC[3] * 1.12, smoothstep(.25, .85, dot(toS(diffuseColor.rgb), vec3(.33)))); float low = smoothstep(${f(h[1] + 0.045)}, ${f(h[1] - 0.05)}, R.y + vn(R.x * 160.) * .02); c = mix(c, un, low * uDec.x); float sy = clamp((R.y - ${f(h[1] + 0.02)}) / .20, 0., 1.), hx = R.x - uDec.y - .010 * sin(sy * 2.6) + (vn(vMapUv.x * 210.) - .5) * .007 + (vn(vMapUv.x * 70. + 9.) - .5) * .005, st = smoothstep(.0016, -.0016, abs(hx) - (.0105 * smoothstep(0., .35, sy) + .001)) * smoothstep(0., .10, sy + (vn(vMapUv.x * 120.) - .5) * .2) * step(${f(h[2] + 0.02)}, R.z); c = mix(c, uC[4] * mix(.8, 1.1, l), st * uDec.z); }`;
	},
};
// Eyes: strong rim, clear colour, a lit crescent, and graphic light marks
export function iris(o = {}) {
	const c = document.createElement('canvas');
	c.width = 1024;
	c.height = 512;
	const g = c.getContext('2d');
	for (const s of [0, 1]) {
		const col = (s && o.c2) || o.c || ['#2a0d1a', '#e0452e', '#ffc46a'];
		const x = 256 + s * 512;
		const y = 256;
		const rx = 118;
		const ry = 130;
		const E = (kx, ky, dx = 0, dy = 0) => {
			g.beginPath();
			g.ellipse(x + dx, y + dy, rx * kx, ry * ky, 0, 0, TAU);
		};
		g.save();
		E(1, 1);
		g.clip();
		let q = g.createLinearGradient(0, y - ry, 0, y + ry);
		q.addColorStop(0, col[0]);
		q.addColorStop(0.38, col[1]);
		q.addColorStop(0.75, col[1]);
		q.addColorStop(1, col[2]);
		g.fillStyle = q;
		g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
		for (let i = 0; i < 46; i++) {
			const a = (i / 46) * TAU;
			const r0 = 0.42 + ((i * 7) % 5) * 0.02;
			const r1 = 0.8 + ((i * 5) % 7) * 0.02;
			g.strokeStyle = i % 3 ? col[2] + '55' : col[0] + '66';
			g.lineWidth = i % 2 ? 3 : 5;
			g.beginPath();
			g.moveTo(x + cos(a) * rx * r0, y + sin(a) * ry * r0);
			g.lineTo(x + cos(a) * rx * r1, y + sin(a) * ry * r1);
			g.stroke();
		}
		q = g.createRadialGradient(x, y + ry * 0.62, 4, x, y + ry * 0.55, rx * 0.95);
		q.addColorStop(0, col[2]);
		q.addColorStop(0.55, col[2] + '88');
		q.addColorStop(1, col[2] + '00');
		g.fillStyle = q;
		g.fillRect(x - rx, y, rx * 2, ry);
		g.lineWidth = 26;
		g.strokeStyle = col[0];
		E(0.95, 0.95);
		g.stroke();
		g.fillStyle = '#12060c';
		if (o.pupil === 'slit') {
			g.beginPath();
			g.ellipse(x, y, rx * 0.14, ry * 0.52, 0, 0, TAU);
			g.fill();
		} else if (o.pupil === 'cross') {
			g.fillRect(x - 12, y - 58, 24, 116);
			g.fillRect(x - 52, y - 12, 104, 24);
		} else if (o.pupil === 'ring') {
			g.lineWidth = 16;
			g.strokeStyle = '#12060c';
			E(0.4, 0.4);
			g.stroke();
			E(0.12, 0.12);
			g.fill();
		} else {
			E(0.36, 0.4, 0, -4);
			g.fill();
		}
		g.fillStyle = col[0];
		g.globalAlpha = 0.55;
		E(1.1, 0.62, 0, -ry * 0.78);
		g.fill();
		g.globalAlpha = 1;
		g.restore();
		g.fillStyle = '#ffffff';
		g.save();
		g.translate(x - 40, y - 52);
		g.rotate(-0.35);
		g.beginPath();
		g.ellipse(0, 0, 27, 36, 0, 0, TAU);
		g.fill();
		g.restore();
		g.beginPath();
		g.ellipse(x + 42, y + 62, 13, 17, 0, 0, TAU);
		g.fill();
	}
	const t = new THREE.CanvasTexture(c);
	t.flipY = false;
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}
