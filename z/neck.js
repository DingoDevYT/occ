// Everything worn round the neck is laid here, in one place and in one fixed order from the skin outwards
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { TAU, PI } from '../js/geo.js';
import { R, GEAR } from './gear.js';
import { measure } from './wear.js';
import { KIT } from './trim.js';
const { Kit, add, sub, norm, cross, frameOf } = KIT;
const { sin, cos, abs, min, max, hypot, atan2, floor, ceil, round } = Math;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const bodyP = p => p.kind === 'skin' && p.key === 'body';

// the order In words it stands in NECK in z/order.js, together with everything else a figure wears
export const NECK = {
	band: { rank: 1, keys: /^(headf\w+|top)$/, hood: false, fold: false, leaf: false }, // choker, bell, spikes: on the skin or on a close tall collar
	chain: {
		rank: 2,
		keys: /^(headf\w+|top|armour|chestplate|harness)$/,
		coat: 1,
		hood: false,
		fold: false,
		leaf: false,
	},
	tie: { rank: 2, keys: /^(headf\w+|top)$/, under: 1, hood: false, fold: false, leaf: false }, // tie and cravat: on the shirt, under its collar, always under the jacket
	phones: {
		rank: 4,
		keys: /^(headf\w+|top|outer|cape|armour|chestplate|harness)$/,
		hood: true,
		fold: true,
		leaf: true,
	}, // on the outermost collar
	collar: {
		rank: 4,
		keys: /^(headf\w+|top|outer|armour|chestplate|harness)$/,
		caped: 1,
		hood: true,
		fold: true,
		leaf: false,
	},
	roll: {
		rank: 5,
		hooded: 1,
		keys: /^(headf\w+|top|outer|cape|armour|chestplate|harness|necklace|folk)$/,
		hood: true,
		fold: true,
		leaf: true,
	}, // scarf and cowl: like fur, but a raised hood goes outside of them
	wrap: {
		rank: 5,
		keys: /^(headf\w+|top|outer|cape|armour|chestplate|harness|necklace|folk)$/,
		hood: true,
		fold: true,
		leaf: true,
	}, // scarf, cowl, fur collar and shawl: on all collars, the cape's too
	ruff: {
		rank: 3,
		hooded: 1,
		keys: /^(headf\w+|top|outer|cape|armour|chestplate|harness)$/,
		hood: true,
		fold: true,
		leaf: true,
	}, // on the neck, above every collar, so the collar of a cape closes below it
};
export const MARKS = [
	['hood', 'hold'],
	['fold', 'fold'],
	['leaf', 'leaf'],
];

// what is worn, as one surface

const NA = 96;
const NE = 78;
const E0 = -1.1;
const E1 = 1.46;
const DE = (E1 - E0) / (NE - 1);
const DIR = new Float32Array(NA * NE * 3);
for (let j = 0; j < NE; j++)
	for (let i = 0; i < NA; i++) {
		const a = (i / NA) * TAU;
		const e = E0 + j * DE;
		const k = (j * NA + i) * 3;
		DIR[k] = sin(a) * cos(e);
		DIR[k + 1] = sin(e);
		DIR[k + 2] = cos(a) * cos(e);
	}
// How far up the neck is a neck: to where it is slimmest
const TOPS = new WeakMap();
const neckTop = (list, nk) => {
	const p = list.find(q => bodyP(q) && /Body/.test(q.name)) || list.find(bodyP);
	let t = TOPS.get(p.pos);
	if (t !== undefined) return t;
	const X = p.pos;
	const I = p.idx;
	const n = 17;
	const r = new Float32Array(n);
	const Y = i => nk[1] - 0.004 + i * 0.004;
	for (let i = 0; i < I.length; i += 3)
		for (let k = 0; k < 3; k++) {
			const a = I[i + k] * 3;
			const b = I[i + ((k + 1) % 3)] * 3;
			if (abs(X[a]) > 0.13 || abs(X[b]) > 0.13) continue;
			const lo = min(X[a + 1], X[b + 1]);
			const hi = max(X[a + 1], X[b + 1]);
			if (hi < Y(0) || lo > Y(n - 1)) continue;
			for (let j = max(0, ceil((lo - Y(0)) / 0.004)); j < n && Y(j) <= hi; j++) {
				const f = (Y(j) - X[a + 1]) / (X[b + 1] - X[a + 1] || 1);
				r[j] = max(r[j], abs(lerp(X[a], X[b], f)));
			}
		}
	let b = n - 1;
	for (let j = 0; j < n; j++) if (r[j] && r[j] < (r[b] || 9) - 0.0008) b = j;
	t = Y(b) + 0.003;
	for (const q of list)
		if (/^headf/.test(q.key) && q.layer !== 99)
			for (let i = 1; i < q.n * 3; i += 3)
				if (q.pos[i] < nk[1]) {
					t = max(t, nk[1] + 0.048);
					break;
				}
	TOPS.set(p.pos, t);
	return t;
};
const lo3 = (a, b, c) => min(a, min(b, c));
const hi3 = (a, b, c) => max(a, max(b, c));
const near = p => p.space !== 'head' || (/^headf/.test(p.key) && p.layer !== 99);

const whole = (q, I, hid, touch) => {
	const up = new Int32Array(q.n).map((_, i) => i);
	const of = i => {
		while (up[i] !== i) i = up[i] = up[up[i]];
		return i;
	};
	const at = new Map();
	for (let t = 0; t < q.idx.length; t += 3) {
		up[of(q.idx[t + 1])] = of(q.idx[t]);
		up[of(q.idx[t + 2])] = of(q.idx[t]);
	}
	for (const i of new Set(q.idx)) {
		const k = of(i);
		const X = q.pos;
		let b = at.get(k);
		if (!b) at.set(k, (b = [9, -9, 9, -9, 9, -9, 0, 0]));
		for (let c = 0; c < 3; c++) {
			b[c * 2] = min(b[c * 2], X[i * 3 + c]);
			b[c * 2 + 1] = max(b[c * 2 + 1], X[i * 3 + c]);
		}
		b[6]++;
		if (hid(i)) b[7]++;
		if (touch?.(i)) b[8] = (b[8] || 0) + 1;
	}
	const go = new Set(
		[...at]
			.filter(([, b]) => {
				const big = max(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
				return (b[7] > b[6] * 0.15 && big < 0.06) || (b[8] && big < 0.14);
			})
			.map(q => q[0]),
	);
	return go.size ? I.filter((_, t) => !go.has(of(I[t - (t % 3)]))) : I;
};
export class Relief {
	constructor(list, J, take, skip = [], on = null, noBeak = false) {
		this.noBeak = noBeak;
		if (on) {
			this.Q = on.Q;
			this.top = on.top;
			this.wide = on.wide;
			this.r = on.raw.slice();
			this.part = on.part0.slice();
			this.vert = on.vert0.slice();
			const more = list.filter(p => p.idx.length && near(p) && take(p) && !bodyP(p));
			this.parts = [...on.parts, ...more];
			more.forEach((p, i) => this.cast(p, on.parts.length + i, skip.map(k => p[k]).filter(Boolean)));
			this.close();
			return;
		}
		const nk = J[H('C_Neck')];
		let z0 = 9;
		let z1 = -9;
		for (const p of list)
			if (bodyP(p))
				for (let i = 0; i < p.n * 3; i += 3)
					if (abs(p.pos[i + 1] - nk[1] - 0.022) < 0.012 && abs(p.pos[i]) < 0.05) {
						z0 = min(z0, p.pos[i + 2]);
						z1 = max(z1, p.pos[i + 2]);
					}
		this.Q = [0, nk[1] - 0.105, z1 > z0 ? (z0 + z1) / 2 : nk[2]];
		this.top = neckTop(list, nk);
		this.wide = J[H('L_UpperArm')][0] * 1.35 + 0.02;
		this.r = new Float32Array(NA * NE);
		this.part = new Int32Array(NA * NE).fill(-1);
		this.vert = new Int32Array(NA * NE);
		this.parts = list.filter(p => p.idx.length && near(p) && take(p));
		this.parts.forEach((p, i) => this.cast(p, i, skip.map(k => p[k]).filter(Boolean)));
		this.raw = this.r.slice();
		this.part0 = this.part.slice();
		this.vert0 = this.vert.slice();
		this.close();
	}
	cast(p, no, skip) {
		const beak = this.noBeak && /^headf/.test(p.key);
		const X = p.pos;
		const I = p.idx;
		const [qx, qy, qz] = this.Q;
		const lo = qy - 0.34;
		const top =
			p.kind === 'cloth' && !/^head/.test(p.key)
				? qy + 0.182
				: /^headf/.test(p.key)
					? max(this.top, qy + 0.16)
					: this.top;
		const hi = top + 0.02;
		const r = this.r;
		const da = TAU / NA;
		for (let t = 0; t < I.length; t += 3) {
			const v0 = I[t];
			const v1 = I[t + 1];
			const v2 = I[t + 2];
			if (skip.length && skip.some(f => f[v0] && f[v1] && f[v2])) continue;
			const A = v0 * 3;
			const B = v1 * 3;
			const C = v2 * 3;
			if (
				lo3(X[A + 1], X[B + 1], X[C + 1]) > hi ||
				hi3(X[A + 1], X[B + 1], X[C + 1]) < lo ||
				lo3(abs(X[A]), abs(X[B]), abs(X[C])) > this.wide
			)
				continue;
			const ax = X[A] - qx;
			const ay = X[A + 1] - qy;
			const az = X[A + 2] - qz;
			const bx = X[B] - qx;
			const by = X[B + 1] - qy;
			const bz = X[B + 2] - qz;
			const cx = X[C] - qx;
			const cy = X[C + 1] - qy;
			const cz = X[C + 2] - qz;
			let a0 = atan2(ax, az);
			let a1 = atan2(bx, bz);
			let a2 = atan2(cx, cz);
			const e0 = atan2(ay, hypot(ax, az));
			const e1 = atan2(by, hypot(bx, bz));
			const e2 = atan2(cy, hypot(cx, cz));
			if (hi3(a0, a1, a2) - lo3(a0, a1, a2) > PI) {
				if (a0 < 0) a0 += TAU;
				if (a1 < 0) a1 += TAU;
				if (a2 < 0) a2 += TAU;
			}
			const i0 = ceil(lo3(a0, a1, a2) / da - 0.02);
			const i1 = floor(hi3(a0, a1, a2) / da + 0.02);
			const j0 = max(0, ceil((lo3(e0, e1, e2) - E0) / DE - 0.25));
			const j1 = min(NE - 1, floor((hi3(e0, e1, e2) - E0) / DE + 0.25));
			if (i1 < i0 || j1 < j0) continue;
			const ux = bx - ax;
			const uy = by - ay;
			const uz = bz - az;
			const wx = cx - ax;
			const wy = cy - ay;
			const wz = cz - az;
			const nx = uy * wz - uz * wy;
			const ny = uz * wx - ux * wz;
			const nz = ux * wy - uy * wx;
			const k = nx * ax + ny * ay + nz * az;
			const nn = nx * nx + ny * ny + nz * nz;
			if (nn < 1e-18) continue;
			for (let j = j0; j <= j1; j++)
				for (let i = i0; i <= i1; i++) {
					const c = j * NA + (((i % NA) + NA) % NA);
					const d = c * 3;
					const dx = DIR[d];
					const dy = DIR[d + 1];
					const dz = DIR[d + 2];
					const den = nx * dx + ny * dy + nz * dz;
					if (abs(den) < 1e-12) continue;
					const s = k / den;
					if (s <= r[c]) continue;
					const px = dx * s - ax;
					const py = dy * s - ay;
					const pz = dz * s - az;
					const g = ((py * wz - pz * wy) * nx + (pz * wx - px * wz) * ny + (px * wy - py * wx) * nz) / nn;
					const h = ((uy * pz - uz * py) * nx + (uz * px - ux * pz) * ny + (ux * py - uy * px) * nz) / nn;
					if (
						g < -0.01 ||
						h < -0.01 ||
						g + h > 1.01 ||
						dy * s + qy > top ||
						abs(dx * s + qx) > this.wide ||
						(beak && hypot(dx, dz) * s > 0.21)
					)
						continue;
					r[c] = s;
					this.part[c] = no;
					this.vert[c] = g > 0.5 ? v1 : h > 0.5 ? v2 : v0;
				}
		}
	}

	close() {
		const r = this.r;
		const copy = (c, d, v) => {
			r[c] = v;
			this.part[c] = this.part[d];
			this.vert[c] = this.vert[d];
		};
		for (let j = 0; j < NE; j++) {
			const row = r.slice(j * NA, j * NA + NA);
			let n = 0;
			for (const v of row) if (v) n++;
			if (n > NA * 0.4 && n < NA)
				for (let i = 0; i < NA; i++)
					if (!row[i])
						for (let q = 1; q < 5; q++) {
							const A = (i + q) % NA;
							const B = (i - q + NA) % NA;
							if (row[A] || row[B]) {
								const d = row[A] ? A : B;
								copy(j * NA + i, j * NA + d, row[d]);
								break;
							}
						}
		}
		// seen: the last row with something real in it. Above it the neck only goes on in thought, see over()
		this.seen = new Int16Array(NA).fill(NE - 1);
		for (let i = 0; i < NA; i++) {
			let last = -1;
			for (let j = 0; j < NE; j++) {
				const c = j * NA + i;
				if (r[c]) {
					last = c;
					this.seen[i] = j;
				} else if (last >= 0) {
					const e = E0 + j * DE;
					const e1 = E0 + floor(last / NA) * DE;
					copy(c, last, e1 > 0.5 ? (r[last] * cos(e1)) / cos(e) : r[last]);
				}
			}
			for (let j = NE - 2; j >= 0; j--) {
				const c = j * NA + i;
				if (!r[c] && r[c + NA]) copy(c, c + NA, r[c + NA]);
			}
		}

		const fur = this.parts.map(p => /^headf/.test(p.key));
		if (fur.some(Boolean))
			for (let i = 0; i < NA; i++) {
				let last = -1;
				for (let j = 0; j < NE; j++) {
					const c = j * NA + i;
					if (this.part[c] >= 0 && fur[this.part[c]]) last = c;
					else if (last >= 0) {
						const v = (r[last] * cos(E0 + floor(last / NA) * DE)) / cos(E0 + j * DE);
						if (v > r[c]) {
							copy(c, last, v);
							this.seen[i] = min(this.seen[i], floor(last / NA));
						}
					}
				}
			}
		const N = (this.nor = new Float32Array(NA * NE * 3));
		const P = (i, j) => {
			const c = clamp(j, 0, NE - 1) * NA + ((i + NA) % NA);
			const s = r[c];
			return [DIR[c * 3] * s, DIR[c * 3 + 1] * s, DIR[c * 3 + 2] * s];
		};
		for (let j = 0; j < NE; j++)
			for (let i = 0; i < NA; i++) {
				let n = cross(sub(P(i + 1, j), P(i - 1, j)), sub(P(i, j + 1), P(i, j - 1)));
				const c = (j * NA + i) * 3;
				const d = [DIR[c], DIR[c + 1], DIR[c + 2]];
				n = hypot(...n) > 1e-12 ? norm(n) : d;
				if (dot(n, d) < 0) n = n.map(v => -v);
				N.set(n, c);
			}
	}
	look(a, e, A = this.r, w = 1) {
		const f = ((((a / TAU) % 1) + 1) % 1) * NA;
		const g = clamp((e - E0) / DE, 0, NE - 1.001);
		const i = floor(f) % NA;
		const i1 = (i + 1) % NA;
		const j = floor(g);
		const s = f - floor(f);
		const t = g - j;
		const q = k =>
			lerp(
				lerp(A[(j * NA + i) * w + k], A[(j * NA + i1) * w + k], s),
				lerp(A[(j * NA + NA + i) * w + k], A[(j * NA + NA + i1) * w + k], s),
				t,
			);
		return w === 1 ? q(0) : norm([q(0), q(1), q(2)]);
	}
	polar(p) {
		const x = p[0] - this.Q[0];
		const y = p[1] - this.Q[1];
		const z = p[2] - this.Q[2];
		const h = hypot(x, z);
		return [atan2(x, z), atan2(y, h), hypot(h, y)];
	}
	n(a, e) {
		return this.look(a, e, this.nor, 3);
	}
	at(a, e, k = 0) {
		const r = this.look(a, e);
		const p = [this.Q[0] + sin(a) * cos(e) * r, this.Q[1] + sin(e) * r, this.Q[2] + cos(a) * cos(e) * r];
		return k ? add(p, this.n(a, e), k) : p;
	}
	// how far a point is outside (below zero: inside) and which way is out
	off(p) {
		const [a, e, d] = this.polar(p);
		const n = this.n(a, e);
		const u = [sin(a) * cos(e), sin(e), cos(a) * cos(e)];
		return [(d - this.look(a, e)) * max(0.18, dot(n, u)), n, a, e];
	}
	// the same for the inner loops, without making anything: o = [distance, way out, how far to the side]
	fast(px, py, pz, o) {
		const x = px - this.Q[0];
		const y = py - this.Q[1];
		const z = pz - this.Q[2];
		const h = Math.sqrt(x * x + z * z) || 1e-9;
		const d = Math.sqrt(h * h + y * y);
		const f = ((atan2(x, z) / TAU + 1) % 1) * NA;
		const g = min(max((atan2(y, h) - E0) / DE, 0), NE - 1.001);
		const i = floor(f) % NA;
		const i1 = (i + 1) % NA;
		const j = floor(g);
		const s = f - floor(f);
		const t = g - j;
		const a = j * NA + i;
		const b = j * NA + i1;
		const w0 = (1 - s) * (1 - t);
		const w1 = s * (1 - t);
		const w2 = (1 - s) * t;
		const w3 = s * t;
		const r = this.r;
		const N = this.nor;
		const R1 = r[a] * w0 + r[b] * w1 + r[a + NA] * w2 + r[b + NA] * w3;
		let nx = N[a * 3] * w0 + N[b * 3] * w1 + N[(a + NA) * 3] * w2 + N[(b + NA) * 3] * w3;
		let ny = N[a * 3 + 1] * w0 + N[b * 3 + 1] * w1 + N[(a + NA) * 3 + 1] * w2 + N[(b + NA) * 3 + 1] * w3;
		let nz = N[a * 3 + 2] * w0 + N[b * 3 + 2] * w1 + N[(a + NA) * 3 + 2] * w2 + N[(b + NA) * 3 + 2] * w3;
		const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
		nx /= l;
		ny /= l;
		nz /= l;
		o[0] = (d - R1) * max(0.18, (nx * x + ny * y + nz * z) / d);
		o[1] = nx;
		o[2] = ny;
		o[3] = nz;
		o[4] = abs(x) / h;
	}

	down(test, j = NE - 1) {
		while (j > 0 && !test(E0 + j * DE)) j--;
		let lo = E0 + j * DE;
		let hi = lo + DE;
		for (let k = 0; k < 7; k++) {
			const e = (lo + hi) / 2;
			test(e) ? (lo = e) : (hi = e);
		}
		return lo;
	}
	high(a, y) {
		return this.down(e => this.Q[1] + sin(e) * this.look(a, e) <= y);
	} // where the surface is at height y
	// The highest row at this angle in which something was really seen
	top_(a) {
		const f = ((((a / TAU) % 1) + 1) % 1) * NA;
		const i = floor(f) % NA;
		return min(this.seen[i], this.seen[(i + 1) % NA]);
	}
	// seen: look only where something was seen
	over(a, r, seen) {
		const e = this.down(e => cos(e) * this.look(a, e) >= r, seen ? this.top_(a) : NE - 1);
		return this.Q[1] + sin(e) * this.look(a, e);
	} // how high it is at distance r from the middle line
	// where the neck turns into the shoulder: 17 mm wider than at its slimmest
	root(a, roll) {
		let slim = 9;
		const yN = this.Q[1] + 0.105;
		const small = roll && this.petit ? yN + 0.02 - 0.034 * max(0, cos(a)) : 0;
		for (let j = NE - 1; j > 0; j--) {
			const e = E0 + j * DE;
			const h = cos(e) * this.look(a, e);
			const y = this.Q[1] + sin(e) * this.look(a, e);
			if (small && y > this.top) continue;
			slim = min(slim, h);
			if (y < yN - 0.045) break;
			if (small && y > small) continue;
			if (
				h >
				slim +
					0.017 +
					(roll ? (this.heavy || 0) * (0.018 + (this.far || 0) * 0.014) : 0) +
					(this.far || 0) * 0.012 * (1 - max(0, cos(a)) ** 6)
			)
				return e;
		}
		return this.high(a, yN + 0.004);
	}
	// what moves this place: the joints of the cloth or skin that lies there
	bones(p) {
		const [a, e] = this.polar(p);
		const f = ((((a / TAU) % 1) + 1) % 1) * NA;
		const g = clamp((e - E0) / DE, 0, NE - 1);
		const W = {};
		for (let j = -2; j <= 2; j++)
			for (let i = -2; i <= 2; i++) {
				const c = clamp(round(g) + j, 0, NE - 1) * NA + ((((round(f) + i) % NA) + NA) % NA);
				const q = this.parts[this.part[c]];
				if (!q) continue;
				const w = Math.exp(-(i * i + j * j) / 3);
				const v = this.vert[c] * 4;
				for (let k = v; k < v + 4; k++)
					if (q.sw[k]) {
						let n = q.ids[q.si[k]];
						if (!/^J_Bip_/.test(n) || /Hips|Spine/.test(n)) n = H('C_UpperChest');
						W[n] = (W[n] || 0) + q.sw[k] * w;
					}
			}
		return top4(W);
	}
}
const top4 = W => {
	const l = Object.entries(W)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 4);
	const s = l.reduce((t, q) => t + q[1], 0);
	return s ? l.map(([n, w]) => [n, w / s]) : [[H('C_UpperChest'), 1]];
};

class Ring {
	constructor(P, rel, N) {
		const n = (this.n = P.length);
		const near = (A, w) =>
			A.map((_, i) => {
				const s = [0, 0, 0];
				for (let q = -w; q <= w; q++) {
					const b = A[(i + q + n) % n];
					const g = w + 1 - abs(q);
					for (let k = 0; k < 3; k++) s[k] += b[k] * g;
				}
				return norm(s);
			});
		this.rel = rel;
		this.P = P;
		this.L = 0;
		this.D = [0];
		for (let i = 0; i < n; i++) this.D.push((this.L += hypot(...sub(P[(i + 1) % n], P[i]))));
		this.T = near(
			P.map((_, i) => sub(P[(i + 1) % n], P[(i + n - 1) % n])),
			1,
		);
		this.N =
			N ||
			near(
				P.map(p => rel.n(...rel.polar(p).slice(0, 2))),
				4,
			);
		this.S = this.T.map((t, i) => norm(cross(t, this.N[i])));
		this.N = this.S.map((s, i) => norm(cross(s, this.T[i])));
		const W = P.map(p => Object.fromEntries(rel.bones(p)));
		this.W = W.map((_, i) => {
			const S = {};
			for (let q = -4; q <= 4; q++) {
				const b = W[(i + q + n) % n];
				for (const k in b) S[k] = (S[k] || 0) + b[k] * (5 - abs(q));
			}
			return top4(S);
		});
	}
	at(u) {
		const d = (((u % 1) + 1) % 1) * this.L;
		const n = this.n;
		let i = clamp(floor((d / this.L) * n), 0, n - 1);
		while (i > 0 && this.D[i] > d) i--;
		while (i < n - 1 && this.D[i + 1] < d) i++;
		const f = (d - this.D[i]) / (this.D[i + 1] - this.D[i] || 1);
		const j = (i + 1) % n;
		const m = A => [0, 1, 2].map(k => lerp(A[i][k], A[j][k], f));
		return {
			p: m(this.P),
			t: norm(m(this.T)),
			s: norm(m(this.S)),
			n: norm(m(this.N)),
			w: this.W[f < 0.5 ? i : j],
		};
	}
	near(x, dir) {
		let b = 0;
		let d0 = 9;
		this.P.forEach((p, i) => {
			const d = abs(p[0] - x);
			if ((p[2] - this.rel.Q[2]) * dir > 0 && d < d0) {
				d0 = d;
				b = i;
			}
		});
		return { p: this.P[b], w: this.W[b] };
	} // in front (dir 1) or behind (-1), by place across
	// another line beside this one, moved by the same joints. N: which way is out at point i
	like(P, N) {
		const C = new Ring(
			P,
			this.rel,
			P.map((_, i) => norm(N(i))),
		);
		C.W = this.W;
		return C;
	}
	turn(a) {
		const n = this.n;
		const A = (this.A ||= (() => {
			let was = PI;
			return this.P.map((p, i) => {
				let v = i ? atan2(p[0] - this.rel.Q[0], p[2] - this.rel.Q[2]) : PI;
				while (v > was + 0.5) v -= TAU;
				return (was = min(was, v));
			});
		})());
		a = atan2(sin(a), cos(a));
		if (a < A[n - 1]) a = max(a, -PI);
		let i = 0;
		while (i < n - 1 && A[i + 1] > a) i++;
		const j = (i + 1) % n;
		const b = j ? A[j] : -PI;
		const f = clamp((A[i] - a) / (A[i] - b || 1));
		const m = A => [0, 1, 2].map(k => lerp(A[i][k], A[j][k], f));
		return { p: m(this.P), s: norm(m(this.S)), n: norm(m(this.N)), w: this.W[i] };
	} // by angle
}

// one piece on one figure
const N0 = 80; // points on a loop
class Final extends Kit {
	wt(b) {
		return (b.w ||= this.rel.bones(b));
	}
}
class Neck {
	constructor(p, list, J) {
		this.p = p;
		this.list = list;
		this.far = list.neckX || 0;
		this.petit = list.petit;
		this.heavy = list.heavy || 0;
		this.J = J;
		this.rule = NECK[p.neckOn];
		this.m = measure(list.find(bodyP).src);
		this.skin = this.relief(bodyP);
		this.pit = this.skin.at(0, this.skin.root(0));
		this.nape = this.skin.at(PI, this.skin.root(PI));
		this.kit = new Final(this.m);
		this.kit.rel = this.skin;
	}
	relief(take, skip, on) {
		const r = new Relief(
			this.list.filter(q => q !== this.p),
			this.J,
			take,
			skip,
			on,
			this.p.neckOn !== 'chain',
		);
		r.far = this.far;
		r.petit = this.petit;
		r.heavy = this.heavy;
		return r;
	}
	// The surface this piece lies on
	ground(y = this.pit[1] - 0.05) {
		const cut = y === 1 && this.cut;
		const r = this.rule;
		if (cut) {
			const L = this.list;
			this.list = L.map(q => {
				const c = cut.find(k => k[0] === q.key + q.name);
				return c ? { ...q, idx: c[1] } : q;
			});
			const R = this.ground();
			this.list = L;
			return R;
		}
		/* y = 1: without what is left out */ if (r.coat || r.under)
			this.coats = this.list
				.filter(q => q.key === 'outer' && q.kind === 'cloth' && q.idx.length)
				.map(q => [q, !r.under && this.shut(q, y)]);
		const coat = (this.coats || []).filter(q => q[1]).map(q => q[0]);
		return this.relief(
			q =>
				bodyP(q) ||
				((q.kind === 'cloth' || /^head/.test(q.key)) &&
					r.keys.test(q.key) &&
					!(r.rank > 2 && r !== NECK.roll && /^headf/.test(q.key) && this.flared())) ||
				coat.includes(q),
			MARKS.filter(([k]) => !r[k] && !(k === 'leaf' && this.full())).map(q => q[1]),
			this.skin,
		);
	}
	// The wide neck hood of a snake spreads above what lies on the shoulders, it does not carry it
	flared() {
		return (this.isWide ??= this.list.some(
			q =>
				/^headf/.test(q.key) &&
				q.layer !== 99 &&
				q.idx.some(v => abs(q.pos[v * 3]) > 0.115 && abs(q.pos[v * 3 + 1] - this.skin.Q[1] - 0.165) < 0.02),
		));
	}
	// The thick neck of an animal fills a shirt collar: there a chain or a bandana lies on the collar
	full() {
		return this.rule.rank === 2 && !this.rule.under && this.filled();
	}
	filled() {
		return (this.isFull ??= this.list.some(q => q.leaf && q.key === 'top') && this.thick());
	}
	thick() {
		return (this.isThick ??= this.list.some(
			q => /^headf/.test(q.key) && q.layer !== 99 && q.idx.some(v => q.pos[v * 3 + 1] < this.nape[1] + 0.01),
		));
	}
	shut(q, y) {
		const X = q.pos;
		const z = this.pit[2] - 0.02;
		let l = 0;
		let r = 0;
		for (const v of q.idx)
			if (abs(X[v * 3]) < 0.014 && X[v * 3 + 2] > z && abs(X[v * 3 + 1] - y) < 0.02 && !q.hold?.[v])
				X[v * 3] < 0 ? l++ : r++;
		return l > 2 && r > 2;
	}
	// It starts round the corner of neck and shoulders, and from there straight down to the front
	start(rel, yF, lift, level) {
		const H1 = [];
		const a1 = 1.15;
		for (let i = 0; i <= 14; i++) {
			const a = lerp(PI, a1, i / 14);
			const e = this.skin.root(a);
			const p = rel.at(a, e, lift);
			H1.push(level && p[1] > rel.Q[1] + 0.205 ? rel.at(a, rel.high(a, this.skin.at(a, e)[1]), lift) : p);
		}
		const [x, y] = H1[14];
		for (let i = 1; i <= 22; i++) {
			const s = i / 22;
			const p = [x * (1 - s), lerp(y, yF, s), rel.Q[2] + 0.12];
			for (let k = 0; k < 8; k++) p[2] = rel.at(...rel.polar(p).slice(0, 2))[2];
			H1.push(add(p, rel.off(p)[1], lift));
		}
		const A = [
			...H1,
			...H1.slice(1, -1)
				.reverse()
				.map(p => [-p[0], p[1], p[2]]),
		];
		const D = [0];
		for (let i = 0; i < A.length; i++) D.push(D[i] + hypot(...sub(A[(i + 1) % A.length], A[i])));
		let i = 0;
		return Array.from({ length: N0 }, (_, q) => {
			const d = (q / N0) * D[A.length];
			while (i < A.length - 1 && D[i + 1] < d) i++;
			const f = (d - D[i]) / (D[i + 1] - D[i] || 1);
			return A[i].map((v, k) => lerp(v, A[(i + 1) % A.length][k], f));
		});
	}
	// A chain or cord: it hangs by its own weight
	loop(o) {
		const wrong = C =>
			C.P.some(p => p[1] > C.rel.Q[1] + 0.205) ||
			(this.p.neckOn !== 'chain' && C.P[N0 / 2][1] < this.pit[1] - o.drop - 0.2);
		let C = this.loopFrom(o, 0);
		if (wrong(C)) C = this.loopFrom(o, 1);
		if (wrong(C) && o.slack !== 0 && this.p.neckOn !== 'chain') return this.loopFrom({ ...o, slack: 0 }, 1);

		if (
			this.petit &&
			!o.on &&
			this.p.neckOn === 'chain' &&
			C.P.some(p => p[1] < this.pit[1] - o.drop - 0.035)
		) {
			const L = this.list;
			const Q = this.skin.Q;
			let fur = 9;
			for (const q of L)
				if (/^headf/.test(q.key) && q.layer !== 99)
					for (const v of q.idx) {
						const x = q.pos[v * 3];
						const z = q.pos[v * 3 + 2] - Q[2];
						if (abs(x) < 0.05 && z > 0.02 && hypot(x, z) < 0.21) fur = min(fur, q.pos[v * 3 + 1]);
					}
			const drop = fur < 9 ? max(o.drop, this.pit[1] - fur + 0.03) : o.drop;
			this.list = L.filter(q => !/^headf/.test(q.key));
			try {
				const on = this.ground(this.pit[1] - drop);
				C = this.loopFrom({ ...o, drop, on }, 0);
			} finally {
				this.list = L;
			}
		}
		return C;
	}
	loopFrom({ drop, lift = 0.002, pitch = 0, side = 0.012, slack = 0.03, on }, level) {
		const yF = this.pit[1] - drop;
		const rel = on || this.ground(yF);
		const yB = min(this.nape[1] + 0.004, rel.top - 0.012);
		const half = N0 / 2;
		const X = Float64Array.from(this.start(rel, yF, lift, level).flat());
		const V = new Float64Array(N0 * 3);
		const was = new Float64Array(N0 * 3);
		const o = new Float64Array(5);
		const keep = () => {
			for (let i = 0; i < N0 * 3; i += 3) {
				rel.fast(X[i], X[i + 1], X[i + 2], o);
				const l =
					lift +
					side * smooth(0.7, 0.3, o[2]) * smooth(0.45, 0.85, o[4]) * smooth(yB - 0.05, yB - 0.025, X[i + 1]);
				if (o[0] < l) {
					const g = l - o[0];
					X[i] += o[1] * g;
					X[i + 1] += o[2] * g;
					X[i + 2] += o[3] * g;
				}
			}
		};
		const long = () => {
			let t = 0;
			for (let i = 0; i < N0; i++) {
				const a = i * 3;
				const b = ((i + 1) % N0) * 3;
				t += hypot(X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]);
			}
			return t;
		};
		const run = (L, steps, taut) => {
			const l = L / N0;
			for (let t = 0; t < steps; t++) {
				was.set(X);
				for (let i = 0; i < N0 * 3; i += 3) {
					V[i + 1] -= 0.00036;
					X[i] += V[i];
					X[i + 1] += V[i + 1];
					X[i + 2] += V[i + 2];
				}
				for (let q = 0; q < 6; q++) {
					for (let e = 0; e < N0; e++) {
						const i = q % 2 ? N0 - 1 - e : e;
						const a = i * 3;
						const b = ((i + 1) % N0) * 3;
						const x = X[b] - X[a];
						const y = X[b + 1] - X[a + 1];
						const z = X[b + 2] - X[a + 2];
						const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
						const g = ((d - l) / d) * 0.5;
						X[a] += x * g;
						X[a + 1] += y * g;
						X[a + 2] += z * g;
						X[b] -= x * g;
						X[b + 1] -= y * g;
						X[b + 2] -= z * g;
					}
					X[0] = X[half * 3] = 0;
					X[1] = clamp(X[1], yB - 0.018, yB + 0.008);
					if (taut) X[half * 3 + 1] = yF;
					if (q % 3 === 2) keep();
				}
				for (let i = 0; i < N0 * 3; i++) V[i] = taut ? 0 : (X[i] - was[i]) * 0.9;
			}
		};
		// first pulled taut from the nape to the place it should reach, then given a little slack and let go
		run(long() * 0.8, 60, 1);
		let L = long() * (1 + slack);
		if (slack)
			for (let q = 0; q < 3; q++) {
				run(L, q ? 36 : 70);
				const miss = X[half * 3 + 1] - yF;
				if (abs(miss) < 0.004) break;
				L += clamp(miss * 1.6, -0.03, 0.03);
			}
		let links = 0;
		if (pitch) {
			links = max(12, 2 * round(L / pitch / 2));
			L = links * pitch;
		}
		if (slack) run(L, 30);
		for (let q = 0; q < 2; q++) {
			was.set(X);
			for (let i = 0; i < N0; i++)
				for (let k = 0; k < 3; k++)
					X[i * 3 + k] =
						(was[i * 3 + k] * 2 + was[((i + 1) % N0) * 3 + k] + was[((i + N0 - 1) % N0) * 3 + k]) / 4;
			keep();
		}
		return Object.assign(
			new Ring(
				Array.from({ length: N0 }, (_, i) => [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]),
				rel,
			),
			{ links },
		);
	}

	traces(C) {
		const E = [];
		for (const q of this.list)
			if (q.key === 'top' && q.rim)
				for (let v = 0; v < q.n; v++)
					if (
						q.rim[v] &&
						q.pos[v * 3 + 1] > this.pit[1] - 0.2 &&
						q.pos[v * 3 + 2] > C.rel.Q[2] &&
						abs(q.pos[v * 3]) < 0.12
					)
						E.push(v * 3, q);
		let n = 0;
		let m = 0;
		for (const p of C.P) {
			if (p[2] < C.rel.Q[2] + 0.02) continue;
			n++;
			for (let i = 0; i < E.length; i += 2) {
				const X = E[i + 1].pos;
				const v = E[i];
				if ((X[v] - p[0]) ** 2 + (X[v + 1] - p[1]) ** 2 + (X[v + 2] - p[2]) ** 2 < 0.00017) {
					m++;
					break;
				}
			}
		}
		return n && m / n > 0.45;
	}
	hang(o) {
		const C = this.loop(o);
		return this.traces(C) ? this.loop({ ...o, drop: o.drop * 1.42 }) : C;
	}
	// A band closed round the neck: level, a little lower in front, taut over hollows
	band({ y = 0.032, w = 0.016, lift = 0.0006, dip = 0.007, on }) {
		const rel = on || this.ground();
		const n = 64;
		const nk = this.J[H('C_Neck')][1];
		const mid = min(y, rel.top - nk - w / 2 - 0.002 - dip);
		const line = dy => {
			const r = Array.from({ length: n }, (_, i) => {
				const a = PI - (i / n) * TAU;
				const h = min(nk + mid + dy - dip * cos(a), rel.top - 0.001);
				const p = rel.at(a, rel.high(a, h));
				return { a, h, r: hypot(p[0] - rel.Q[0], p[2] - rel.Q[2]) };
			});
			const X = r.map(q => [sin(q.a) * q.r, cos(q.a) * q.r]);
			for (let b = 0; b < n; b++)
				for (let s = 2; s < n / 3; s++) {
					const A = X[b];
					const B = X[(b + s) % n];
					const ex = B[0] - A[0];
					const ez = B[1] - A[1];
					for (let k = 1; k < s; k++) {
						const q = r[(b + k) % n];
						const d = sin(q.a) * ez - cos(q.a) * ex;
						if (abs(d) > 1e-9) q.r = max(q.r, (A[0] * ez - A[1] * ex) / d);
					}
				}
			return r.map(q => [rel.Q[0] + sin(q.a) * (q.r + lift), q.h, rel.Q[2] + cos(q.a) * (q.r + lift)]);
		};
		const lo = line(-w / 2);
		const hi = line(w / 2);
		const P = lo.map((p, i) => p.map((v, k) => (v + hi[i][k]) / 2));
		return new Ring(
			P,
			rel,
			P.map((p, i) => norm(cross(sub(hi[i], lo[i]), sub(P[(i + 1) % n], P[(i + n - 1) % n])))),
		);
	}

	nest({ h, w, dip = 0.006, up = 1.25, on, taut = 0, chin = h * 2.1 }) {
		const rel = on || this.ground();
		const n = 64;
		const A = Array.from({ length: n }, (_, i) => PI - (i / n) * TAU);
		const even = (L, t) => {
			for (let q = 0; q < t; q++) L = L.map((v, i) => (L[(i + 1) % n] + v * 2 + L[(i + n - 1) % n]) / 4);
			return L;
		};
		const jaw = this.jaw();
		const roof = (a, r) => max(this.skin.top - 0.02, jaw(a, r) - chin); // never up into the head
		const spot = A.map(a => this.corner(a, rel, w * 0.55, (a, r) => roof(a, r) - h * 0.72 + dip * cos(a)));
		const Y = even(
			spot.map((q, i) => min(q.y + h * 0.72, roof(A[i], q.r)) - dip * cos(A[i])),
			6,
		);
		const R0 = spot.map(q => q.r);
		const wave = k => (Y.reduce((t, y, i) => t + y * cos(k * A[i]), 0) / n) * (k ? 2 : 1);
		if (taut) {
			const W = [wave(0), wave(1), wave(2)];
			A.forEach((a, i) => {
				Y[i] = W[0] + W[1] * cos(a) + W[2] * cos(a * 2);
			});
		}
		const side = (a, y, lim) => {
			let r = 0;
			for (const d of [-0.4, 0, 0.4]) {
				const e = rel.high(a, y + d * h);
				r = max(r, min(cos(e) * rel.look(a, e), lim + taut * 0.05 + w * 0.9 * max(0, cos(a)) ** 3));
			}
			return r;
		};
		const line = (Y, k, more) => {
			let r = A.map((a, i) => max(R0[i] * more, side(a, Y[i], R0[i] + w * 0.3) + w * k));
			const X = r.map((v, i) => [sin(A[i]) * v, cos(A[i]) * v]);
			for (let b = 0; b < n; b++)
				for (let s = 2; s < n / 3; s++) {
					const P = X[b];
					const Q = X[(b + s) % n];
					const ex = Q[0] - P[0];
					const ez = Q[1] - P[1];
					for (let k1 = 1; k1 < s; k1++) {
						const j = (b + k1) % n;
						const d = sin(A[j]) * ez - cos(A[j]) * ex;
						if (abs(d) > 1e-9) r[j] = max(r[j], (P[0] * ez - P[1] * ex) / d);
					}
				}
			r = even(r, 4);
			return A.map((a, i) => [rel.Q[0] + sin(a) * r[i], Y[i], rel.Q[2] + cos(a) * r[i]]);
		};
		const ring = (P, lean) =>
			new Ring(
				P,
				rel,
				A.map(a => norm([sin(a), lean, cos(a)])),
			);
		const one = ring(line(Y, 0.6, 1), 0.55);
		const two = ring(
			line(
				Y.map((y, i) => y + h * up * (1 + 0.2 * sin(A[i] + 0.6))),
				0.62,
				0,
			),
			0.2,
		);
		two.W = one.W;
		return [one, two];
	}

	tall(rel, h) {
		let n = 0;
		for (let i = 0; i < 9; i++) {
			const a = PI + (i - 4) * 0.42;
			const [x, y, z] = this.skin.at(a, this.skin.root(a));
			const r0 = hypot(x - rel.Q[0], z - rel.Q[2]);
			let top = -9;
			for (let k = 0; k <= 8; k++) top = max(top, rel.over(a, r0 + 0.006 + k * 0.005, this.petit));
			if (top - y > h * 2 + 0.008) n++;
		}
		if (n < 5) return 0; // otherwise: how much room there is between it and the neck
		const g = [];
		for (let i = 0; i < 9; i++) {
			const a = PI + (i - 4) * 0.42;
			const [x, y, z] = this.skin.at(a, this.skin.root(a));
			let r = 9;
			for (const q of this.list)
				if (q.key === 'outer' && q.kind === 'cloth')
					for (const v of q.idx) {
						const Y = q.pos[v * 3 + 1] - y;
						if (Y < 0.012 || Y > 0.042) continue;
						const X = q.pos[v * 3] - rel.Q[0];
						const Z = q.pos[v * 3 + 2] - rel.Q[2];
						const d = atan2(X, Z) - a;
						if (abs(atan2(sin(d), cos(d))) < 0.12) r = min(r, hypot(X, Z));
					}
			if (r < 9) g.push(r - hypot(x - rel.Q[0], z - rel.Q[2]) + 0.01);
		}
		g.sort((a, b) => a - b);
		return g.length ? max(0, g[floor(g.length / 2)]) : 0;
	}
	// Cloth that would show inside a ring: a collar that stands between its two rolls
	within(C, up, out, from = -9, lower = up) {
		if (this.rule.hooded && this.raised().length) return;
		const Q = C.rel.Q;
		const cut = [];
		for (const q of this.list) {
			if (
				q === this.p ||
				q.kind !== 'cloth' ||
				!/^(top|outer|cape)$/.test(q.key) ||
				q.space === 'head' ||
				(q.key === 'cape' && q.hold) ||
				!q.idx.length
			)
				continue;
			const X = q.pos;
			const on = new Map();
			const hid = v => {
				let b = on.get(v);
				if (b === undefined) {
					const x = X[v * 3] - Q[0];
					const y = X[v * 3 + 1];
					const z = X[v * 3 + 2] - Q[2];
					const r = hypot(x, z);
					b = false;
					if (r < 0.18 && y > Q[1] + 0.05) {
						const p = C.turn(atan2(x, z)).p;
						const R1 = hypot(p[0] - Q[0], p[2] - Q[2]);
						const c = q.key === 'cape' && lower !== up;
						b =
							y > p[1] + (c && r < R1 + out ? lower : up) &&
							r < R1 + out + (c ? 0.035 : 0) &&
							(r > R1 + from || !!(q.leaf?.[v] || q.fold?.[v] || q.hold?.[v]));
					}
					on.set(v, b);
				}
				return b;
			};
			const I = [];
			for (let t = 0; t < q.idx.length; t += 3)
				if (!(hid(q.idx[t]) && hid(q.idx[t + 1]) && hid(q.idx[t + 2])))
					I.push(q.idx[t], q.idx[t + 1], q.idx[t + 2]);
			const touch =
				q.key === 'cape'
					? v => {
							const x = X[v * 3] - Q[0];
							const y = X[v * 3 + 1];
							const z = X[v * 3 + 2] - Q[2];
							const r = hypot(x, z);
							if (r > 0.22 || z < 0) return false;
							const p = C.turn(atan2(x, z)).p;
							return abs(y - p[1]) < max(0.022, -up * 1.6) && r > hypot(p[0] - Q[0], p[2] - Q[2]) - 0.05;
						}
					: null;
			const L = whole(q, I, hid, touch);
			if (L.length < q.idx.length && L.length) cut.push([q.key + q.name, L]);
		}
		this.cut = cut;
	}

	jaw() {
		const Q = this.skin.Q;
		const top = this.skin.top + 0.004;
		const T = new Float32Array(16 * 14).fill(9);
		for (const p of this.list) {
			if (
				!(p.kind === 'face' || (p.key === 'body' && p.kind === 'skin') || p.key === 'headform') ||
				!p.idx.length
			)
				continue;
			const X = p.pos;
			for (let i = 0; i < p.n * 3; i += 3) {
				const y = X[i + 1];
				if (y < top || y > top + 0.2) continue;
				const x = X[i] - Q[0];
				const z = X[i + 2] - Q[2];
				const r = hypot(x, z);
				const j = floor(r / 0.012);
				if (j > 13) continue;
				const k = (floor((atan2(x, z) / TAU + 1) * 16) % 16) * 14 + j;
				if (y < T[k]) T[k] = y;
			}
		}
		return (a, r) => {
			const i = floor(((((a / TAU) % 1) + 1) % 1) * 16);
			const j = clamp(floor(r / 0.012), 0, 13);
			let y = 9;
			for (const d of [-1, 0, 1])
				y = min(y, T[((i + d + 16) % 16) * 14 + j], T[((i + d + 16) % 16) * 14 + min(13, j + 1)]);
			return y;
		};
	}

	depth(dir, take, { x0 = -0.16, x1 = 0.16, y0, y1, c = 0.008 }) {
		const W = max(1, ceil((x1 - x0) / c) + 1);
		const Hh = max(1, ceil((y1 - y0) / c) + 1);
		const Z = new Float32Array(W * Hh).fill(-9);
		const wide = this.J[H('L_UpperArm')][0] + 0.02;
		const high = this.J[H('L_UpperArm')][1] - 0.3;
		for (const p of this.list) {
			if (p === this.p || !p.idx.length || p.space === 'head' || !take(p)) continue;
			const X = p.pos;
			const I = this.cut?.find(q => q[0] === p.key + p.name)?.[1] || p.idx;
			for (let t = 0; t < I.length; t += 3) {
				const A = I[t] * 3;
				const B = I[t + 1] * 3;
				const C = I[t + 2] * 3;
				if (p.key !== 'cape' && X[A + 1] > high && (abs(X[A]) > wide || abs(X[B]) > wide || abs(X[C]) > wide))
					continue;
				const ax = (X[A] - x0) / c;
				const ay = (X[A + 1] - y0) / c;
				const bx = (X[B] - x0) / c;
				const by = (X[B + 1] - y0) / c;
				const cx = (X[C] - x0) / c;
				const cy = (X[C + 1] - y0) / c;
				const D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
				if (abs(D) < 4)
					for (const [x, y, z] of [
						[ax, ay, X[A + 2]],
						[bx, by, X[B + 2]],
						[cx, cy, X[C + 2]],
					]) {
						const i = round(x);
						const j = round(y);
						const k = j * W + i;
						if (i >= 0 && i < W && j >= 0 && j < Hh && z * dir > Z[k]) Z[k] = z * dir;
					}
				if (abs(D) < 1e-9) continue;
				for (let y = max(0, ceil(lo3(ay, by, cy))); y <= min(Hh - 1, floor(hi3(ay, by, cy))); y++)
					for (let x = max(0, ceil(lo3(ax, bx, cx))); x <= min(W - 1, floor(hi3(ax, bx, cx))); x++) {
						const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D;
						const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D;
						if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
						const z = (X[A + 2] * (1 - u - v) + X[B + 2] * u + X[C + 2] * v) * dir;
						const k = y * W + x;
						if (z > Z[k]) Z[k] = z;
					}
			}
		}
		return (x, y) => Z[clamp(round((y - y0) / c), 0, Hh - 1) * W + clamp(round((x - x0) / c), 0, W - 1)];
	}
	// The place where something hangs from a ring: s to its left, y up, k away from the body
	front(C, { L = 0.03, W = 0.012, u = 0.5, gap = 0.001 } = {}) {
		const { p, w } = C.at(u);
		const rel = C.rel;
		let t = 0;
		for (const s of [-W, 0, W])
			for (let i = 2; i <= 6; i++) {
				const h = (L * i) / 6;
				const a = atan2(p[0] + s - rel.Q[0], p[2] - rel.Q[2]);
				t = max(t, atan2(rel.at(a, rel.high(a, p[1] - h))[2] + gap - p[2], h));
			}
		t = min(t, 0.9);
		const c = cos(t);
		const d = sin(t);
		const Z = { p, n: [0, d, c], map: (s, y, k) => [p[0] + s, p[1] + y * c + k * d, p[2] - y * d + k * c] };
		Z.add = (fn, wt) => this.kit.add(fn, wt || w, p);
		return Z;
	}
	// one outline drawn along a ring
	sweep(C, sec, nu, nv, r = 0) {
		const F = Array.from({ length: nu + 1 }, (_, i) => C.at(i / nu));
		this.kit.sheet({
			nu,
			nv,
			wrap: 1,
			inn: 0,
			bot: false,
			top: false,
			sg: 1,
			r,
			ri: 0,
			w: (p, u) => F[round(u * nu)].w,
			P: (u, v) => {
				const f = F[round(u * nu)];
				const [s, n] = sec(v, u);
				return add(add(f.p, f.s, s), f.n, n);
			},
		});
	}
	// Links that hold each other: every second one leans the other way, as a real chain lies
	links(C, { a, b, r, reg = 5 }) {
		for (let i = 0; i < C.links; i++) {
			const f = C.at((i + 0.5) / C.links);
			const q = i % 2 ? LEAN : -LEAN;
			const A = add(
				f.s.map(v => v * cos(q)),
				f.n,
				sin(q),
			);
			const B = add(
				f.n.map(v => v * cos(q)),
				f.s,
				-sin(q),
			);
			this.kit.add(
				g =>
					g.grid(
						(u, v) => {
							const x = TAU * u;
							const y = TAU * v;
							const cx = cos(x);
							const cy = sin(x);
							const X = Math.sign(cx) * abs(cx) ** 0.8;
							const Y = Math.sign(cy) * abs(cy) ** 0.8;
							return [0, 1, 2].map(
								k =>
									f.p[k] +
									f.t[k] * (a * X + r * cos(y) * cx) +
									A[k] * (b * Y + r * cos(y) * cy) +
									B[k] * r * sin(y),
							);
						},
						14,
						6,
						{ raw: 1, soft: 1, col: R(reg) },
					),
				f.w,
				f.p,
			);
		}
	}
	// a fine chain: a row of small beads
	beads(C, r, reg = 5) {
		const n = 2 * round(C.L / (r * 1.9));
		this.sweep(
			C,
			(v, u) => {
				const k = r * (round(u * n) % 2 ? 1.2 : 0.62);
				const q = TAU * v - PI / 2;
				return [k * cos(q), k * sin(q)];
			},
			n,
			6,
			reg,
		);
	}
	// a flat ribbon with soft edges. w: its width, th: thickness
	ribbon(C, w, th, { nu = 72, r = 0, edge = r } = {}) {
		const n = FLAT.length - 1;
		this.sweep(
			C,
			v => {
				const [s, k] = FLAT[round(v * n)];
				return [s * w, k * th];
			},
			nu,
			n,
			(u, v) => {
				const i = min(n - 1, floor(v * n));
				return abs(FLAT[i][0] + FLAT[i + 1][0]) > 0.84 ? edge : r;
			},
		);
	}
	cord(C, r, reg = 0, nu = 96) {
		this.sweep(
			C,
			v => {
				const q = TAU * v - PI / 2;
				return [r * cos(q), r * sin(q)];
			},
			nu,
			7,
			reg,
		);
	}
	// The corner between neck and shoulder at one angle, out: that much away from the skin
	corner(a, rel, out, cap) {
		const [x, yS, z] = this.skin.at(a, this.skin.root(a, this.p.neckOn === 'roll'));
		const low = yS - 0.009 - 0.009 * cos(a);
		const r0 = hypot(x - rel.Q[0], z - rel.Q[2]) + out;
		let b = null;
		for (const seen of [0, 1]) {
			if (seen) {
				if (b.y < rel.Q[1] + 0.205) break;
				b = null;
			}
			for (let k = 0; k <= (cap ? 14 : 10); k++) {
				const r = r0 + k * 0.005;
				const y = max(low, rel.over(a, r, seen));
				const g = y + (r - r0) * 1.3 + (cap ? max(0, y - cap(a, r) - 0.004) * 6 : 0);
				if (!b || g < b.g - 0.0005) b = { g, r, y };
			}
		}
		return b;
	}

	seam({ out = 0.004, lift = 0.003, on, chin = 0 }) {
		const rel = on || this.ground();
		const n = 72;
		const A = Array.from({ length: n }, (_, i) => PI - (i / n) * TAU);
		const even = (L, t) => {
			for (let q = 0; q < t; q++) L = L.map((v, i) => (L[(i + 1) % n] + v * 2 + L[(i + n - 1) % n]) / 4);
			return L;
		};
		const jaw = chin && this.jaw();
		const c = A.map(a => this.corner(a, rel, out, chin && cos(a) > 0 ? (a, r) => jaw(a, r) - chin : null));
		const W = even(
			c.map(q => q.r),
			5,
		);
		const Y = even(
			c.map(q => q.y),
			4,
		);
		let P = A.map((a, i) => {
			const p = [rel.Q[0] + sin(a) * W[i], Y[i], rel.Q[2] + cos(a) * W[i]];
			const [d, k] = rel.off(p);
			return add(p, k, lift - d);
		});
		for (let q = 0; q < 6; q++) {
			P = P.map((p, i) => p.map((v, k) => (P[(i + 1) % n][k] + v * 2 + P[(i + n - 1) % n][k]) / 4));
			P = P.map(p => {
				const [d, k] = rel.off(p);
				return d < lift ? add(p, k, lift - d) : p;
			});
		}
		return new Ring(P, rel);
	}

	apron(C, rel, W, n = 8, m = 64) {
		const G = Array.from({ length: m }, (_, i) => {
			const f = C.at(i / m);
			const [a, e0] = rel.polar(f.p);
			const l = [];
			let e = e0;
			let was = rel.at(a, e);
			let L = 0;
			for (let j = 0; j <= n; j++) {
				while (L < (j * W) / n && e > E0 + 0.01) {
					e -= 0.006;
					const q = rel.at(a, e);
					L += hypot(...sub(q, was));
					was = q;
				}
				l.push({ p: was, n: rel.n(a, e), d: [0, 0, 0] });
			}
			l.forEach((q, j) => {
				q.d = norm(sub(l[min(n, j + 1)].p, l[max(0, j - 1)].p));
			});
			return { l, w: f.w };
		});
		for (let r = 0; r < 2; r++)
			for (let j = 1; j <= n; j++) {
				const was = G.map(g => g.l[j]);
				G.forEach((g, i) => {
					const a = was[(i + m - 1) % m];
					const b = was[(i + 1) % m];
					const e = was[i];
					const mix = k => e[k].map((v, q) => (v * 2 + a[k][q] + b[k][q]) / 4);
					let p = mix('p');
					const [q, o] = rel.off(p);
					if (q < 0) p = add(p, o, -q);
					g.l[j] = { p, n: norm(mix('n')), d: norm(mix('d')) };
				});
			}
		return (u, t) => {
			const g = (((u % 1) + 1) % 1) * m;
			const i = floor(g) % m;
			const f = g - floor(g);
			const h = clamp(t) * n;
			const j = min(n - 1, floor(h));
			const e = h - j;
			const A = G[i];
			const B = G[(i + 1) % m];
			const mix = k =>
				[0, 1, 2].map(q =>
					lerp(lerp(A.l[j][k][q], B.l[j][k][q], f), lerp(A.l[j + 1][k][q], B.l[j + 1][k][q], f), e),
				);
			return { p: mix('p'), n: norm(mix('n')), d: norm(mix('d')), w: f < 0.5 ? A.w : B.w };
		};
	}
	// a closed band as a surface for the tools of trim.js: angle, place across it, lift
	strap(C) {
		return {
			reg: 'trunk',
			r: a => {
				const { p } = C.turn(a);
				return hypot(p[0] - C.rel.Q[0], p[2] - C.rel.Q[2]);
			},
			at: (a, t, k = 0) => {
				const f = C.turn(a);
				return add(add(f.p, f.s, t), f.n, k);
			},
			mid: t => [0, C.P[0][1] + t, C.rel.Q[2]],
		};
	}

	raised() {
		return this.list.filter(
			q => q.space === 'head' && q.kind === 'cloth' && /^(top|outer|cape)$/.test(q.key) && q.idx.length,
		);
	}
	tuckIn(all) {
		if (!this.rule.hooded) return;
		const up = this.raised();
		if (!up.length) return;
		const seen = q => {
			const T = new Relief(this.list, this.J, () => false, [], {
				...this.skin,
				raw: new Float32Array(NA * NE),
				parts: [],
			});
			T.r.fill(0);
			T.parts = q;
			q.forEach((p, i) => T.cast(p, i, []));
			return T;
		};
		const A = seen(up);
		const B = seen(
			this.list.filter(
				q => q.space !== 'head' && q.kind === 'cloth' && up.some(h => h.key === q.key) && q.idx.length,
			),
		);
		const least = (T, a, e) => {
			const f = round(((((a / TAU) % 1) + 1) % 1) * NA);
			const g = clamp(round((e - E0) / DE), 0, NE - 1);
			let s = 9;
			for (let j = -2; j <= 2; j++)
				for (let i = -2; i <= 2; i++) {
					const v = T.r[clamp(g + j, 0, NE - 1) * NA + ((f + i + NA) % NA)];
					if (v) s = min(s, v);
				}
			return s;
		};
		const foot = Array.from({ length: NA }, (_, i) => {
			for (let j = 0; j < NE; j++) if (A.r[j * NA + i]) return E0 + j * DE;
			return 9;
		});
		const below = (a, e) => {
			const f = round(((((a / TAU) % 1) + 1) % 1) * NA);
			return [-1, 0, 1].some(i => foot[(f + i + NA) % NA] < 8 && e < foot[(f + i + NA) % NA] + 0.06);
		}; // right under the edge of the hood
		for (const p of this.kit.p) {
			const [a, e, d] = A.polar(p);
			const s =
				min(
					least(A, a, e),
					cos(a) < -0.05 || (all && (p[1] < this.pit[1] - 0.003 || below(a, e))) ? least(B, a, e) : 9,
				) - 0.009;
			if (d <= s || s > 8) continue;
			const k = (s - min(0.006, (d - s) * 0.12)) / d;
			for (let i = 0; i < 3; i++) p[i] = A.Q[i] + (p[i] - A.Q[i]) * k;
		}
	}

	hush() {
		const c = this.kit;
		const r = this.rule;
		const marks = MARKS.filter(([k]) => !r[k] && !(k === 'leaf' && this.full())).map(q => q[1]);
		const over = [
			...(this.coats || []).filter(q => !q[1]).map(q => [q[0], null]),
			...(r.caped || r.coat
				? this.list.filter(q => q.key === 'cape' && q.kind === 'cloth' && q.idx.length).map(q => [q, null])
				: []),
			...this.list
				.filter(q => q.kind === 'cloth' && /^(top|outer|cape)$/.test(q.key))
				.flatMap(q => marks.filter(k => q[k]).map(k => [q, k])),
		];
		if (!over.length) return;
		const T = new Relief(this.list, this.J, () => false, [], {
			...this.skin,
			raw: new Float32Array(NA * NE),
			parts: [],
		});
		T.r.fill(0);
		T.parts = over.map(q => q[0]);
		over.forEach(([q, k], i) => T.cast(k ? { ...q, idx: only(q, q[k]) } : q, i, []));
		const hid = new Uint8Array(c.p.length);
		const W = T.r;
		const need = 2;
		const deep = over.map(q => (q[1] ? 0.024 : q[0].key === 'cape' ? 0.085 : 0.055)); // a jacket with its collar may stand further off than a hood lies
		c.p.forEach((p, v) => {
			const [a, e, d] = T.polar(p);
			const f = round(((((a / TAU) % 1) + 1) % 1) * NA);
			const g = round((e - E0) / DE);
			if (g < need || g >= NE - need) return;
			let miss = 0;
			for (let j = -need; j <= need; j++)
				for (let i = -need; i <= need; i++) {
					const c = (g + j) * NA + ((f + i + NA) % NA);
					const s = W[c];
					if (!s || s < d - (over[T.part[c]][0].key === 'cape' ? 0.034 : 0.016) || s > d + deep[T.part[c]])
						miss++;
				}
			if (miss < 5) hid[v] = 1;
		});
		const t = [];
		const q = [];
		for (let i = 0; i < c.r.length; i++)
			if (!(hid[c.t[i * 3]] && hid[c.t[i * 3 + 1]] && hid[c.t[i * 3 + 2]])) {
				t.push(c.t[i * 3], c.t[i * 3 + 1], c.t[i * 3 + 2]);
				q.push(c.r[i]);
			}
		if (q.length) {
			c.t = t;
			c.r = q;
		}
	}
	// the joints of the shirt at a place, for what lies on it further down than the neck
	touch(p, keys = /^top$/) {
		let b = null;
		let d0 = 9;
		for (const q of this.list) {
			if (q.kind !== 'cloth' || !keys.test(q.key)) continue;
			const X = q.pos;
			for (let v = 0; v < q.n; v += 2) {
				const d = (X[v * 3] - p[0]) ** 2 + (X[v * 3 + 1] - p[1]) ** 2 + (X[v * 3 + 2] - p[2]) ** 2;
				if (d < d0) {
					d0 = d;
					b = [q, v];
				}
			}
		}
		if (!b) return this.skin.bones(p);
		const [q, v] = b;
		const W = {};
		for (let k = v * 4; k < v * 4 + 4; k++)
			if (q.sw[k]) {
				const n = /^J_Bip_/.test(q.ids[q.si[k]])
					? q.ids[q.si[k]]
					: H(p[1] < this.J[H('C_Spine')][1] ? 'C_Hips' : 'C_Chest');
				W[n] = (W[n] || 0) + q.sw[k];
			}
		return top4(W);
	}
	hinge(id, a, e) {
		this.J[id] = a;
		this.J[id + '_end'] = e;
	} // a joint of this piece goes to where it now hangs from
}
const FLAT = [
	[0, 0],
	[0.44, 0],
	[0.5, 0.3],
	[0.47, 0.9],
	[0.4, 1],
	[0, 1.06],
	[-0.4, 1],
	[-0.47, 0.9],
	[-0.5, 0.3],
	[-0.44, 0],
	[0, 0],
];
const LEAN = 0.74;
export const linkOf = (a, r, b = a * 0.64) => ({
	a,
	b,
	r,
	pitch: (a - r) * 2 - 0.0003,
	lift: (b + r) * sin(LEAN) * 0.85,
});

export function roundNeck(key, J, o) {
	if (!ctx.late) return { later: 1 };
	const q = J[H('C_Neck')];
	return {
		name: key + '_CLOTH',
		key,
		kind: 'cloth',
		n: 3,
		pos: Float32Array.from([...q, ...q, ...q]),
		nor: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]),
		uv: new Float32Array(6),
		idx: [0, 1, 2],
		si: new Uint16Array(12),
		sw: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
		ids: [H('C_UpperChest')],
		morphs: [],
		map: null,
		alpha: 'OPAQUE',
		gear: 1,
		cover: null,
		layer: 9,
		neckOn: o.on,
		...(/^(wrap|roll)$/.test(o.on) ? { rides: 1 } : {}),
		neckDraw: o.draw,
		settle: laid,
		...(o.joints
			? { addBones: o.joints.flatMap(h => h.bones), springs: o.joints.flatMap(h => h.spring) }
			: {}),
	};
}
const only = (p, f) => {
	const o = [];
	for (let i = 0; i < p.idx.length; i += 3)
		if (f[p.idx[i]] && f[p.idx[i + 1]] && f[p.idx[i + 2]]) o.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
	return o;
};
const rank = p => NECK[p.neckOn]?.rank ?? 0;
function laid(p, list, J) {
	if (p.neckDone) return;
	p.neckDone = 1;
	for (const q of list)
		if (
			q !== p &&
			q.settle &&
			!q.settled &&
			q.kind !== 'hair' &&
			q.space !== 'head' &&
			!/^(ears|horns|tail|wings)$/.test(q.key) &&
			(!q.neckOn || rank(q) < rank(p))
		) {
			const f = q.settle;
			q.settle = null;
			f(q, list, J);
			q.settled = 1;
		} // whatever it lies on comes first
	const was = KEPT.get(p.neckDraw) || KEPT.set(p.neckDraw, []).get(p.neckDraw);
	const sum = sumOf(p, list, J);
	let r = was.find(q => q.sum === sum);
	if (!r) {
		const N = new Neck(p, list, J);
		p.neckDraw(N);
		if (!N.kit.t.length) return;
		N.tuckIn();
		N.hush();
		const g = N.kit.prim(p.key);
		r = { sum, cut: N.cut || [], J: Object.fromEntries((p.addBones || []).map(b => [b.id, J[b.id]])) };
		for (const k of ['n', 'pos', 'nor', 'uv', 'idx', 'si', 'sw', 'ids', 'rim']) r[k] = g[k];
		was.unshift(r);
		was.length = min(was.length, 3);
	}
	for (const k of ['n', 'uv', 'idx', 'si', 'sw', 'ids', 'rim']) p[k] = r[k];
	p.pos = r.pos.slice();
	p.nor = r.nor.slice();
	p.rest = r.pos.slice();
	for (const id in r.J) if (r.J[id]) J[id] = r.J[id].slice();
	for (const [k, I] of r.cut) {
		const q = list.find(q => q.key + q.name === k);
		if (q) q.idx = I.slice();
	}
}
// A piece is only laid anew when something it could lie on has changed
const KEPT = new WeakMap();
const sumOf = (p, list, J) => {
	let h = 2166136261;
	const mix = v => {
		h = Math.imul(h ^ v, 16777619);
	};
	const low = J[H('L_LowerLeg')][1];
	for (const q of list) {
		if (
			q === p ||
			q.kind === 'hair' ||
			q.kind === 'flat' ||
			!q.idx.length ||
			/^(shoes|socks|gloves|wrist|hat|ears|horns|tail|wings|glasses|rings|clips)$/.test(q.key) ||
			(!/^(wrap|roll|tie)$/.test(p.neckOn) &&
				/^(legs|belt|legwear|legstrap|waistlay|waistplate|apron)$/.test(q.key))
		)
			continue;
		const X = new Int32Array(q.pos.buffer, q.pos.byteOffset, q.n * 3);
		mix(q.idx.length);
		mix((q.hold ? 1 : 0) + (q.leaf ? 2 : 0) + (q.fold ? 4 : 0) + q.key.length * 8);
		for (let i = 0; i < X.length; i += 3)
			if (q.pos[i + 1] > low) {
				mix(X[i]);
				mix(X[i + 1]);
				mix(X[i + 2]);
			}
	}
	return h;
};

// choker and headphones
const torus = (q, Z, y, k, a, r, reg = 5) =>
	q.grid(
		(u, v) => {
			const t = TAU * u;
			const e = TAU * v;
			return Z.map((a + r * cos(e)) * sin(t), y + (a + r * cos(e)) * cos(t), k + r * sin(e));
		},
		24,
		7,
		{ raw: 1, soft: 1, col: R(reg) },
	);
export const choker = J =>
	roundNeck('neck', J, {
		on: 'band',
		draw(N) {
			const C = N.band({ y: 0.034, w: 0.015 });
			N.ribbon(C, 0.015, 0.0026, { nu: 64 });
			const Z = N.front(C, { L: 0.018, W: 0.009 });
			Z.add(q => {
				frameOf(q, Z, { W: 0.0036, H: 0.0052, y: -0.003, k: 0.0036, t: 0.0011, nu: 12, nv: 5 });
				torus(q, Z, -0.0155, 0.0044, 0.0082, 0.0014);
			});
		},
	});

export const phones = J => {
	const p = roundNeck('phones', J, {
		on: 'phones',
		draw(N) {
			const rel = N.ground();
			const Q = rel.Q;
			const c = N.kit;
			const UC = [[H('C_UpperChest'), 1]];
			const hb = 0.01;
			const spow = (x, e) => Math.sign(x) * abs(x) ** e;
			const shape = (s, th, f) => {
				const z = cos(f) * (cos(f) > 0 ? 0.07 : 0.074 * s);
				return [sin(f) * 0.08 * s, -sin(th) * z, z * cos(th)];
			};
			const F = Array.from({ length: 25 }, (_, i) => lerp(1.05, TAU - 1.05, i / 24));
			let best = null;
			for (const seen of [0, 1]) {
				if (seen) {
					if (best.y < Q[1] + 0.205) break;
					best = null;
				}
				/* see corner() */ for (const s of [1, 1.08, 1.17, 1.28, 1.4, 1.55])
					for (let t = 0; t <= 12; t++) {
						const th = t * 0.055;
						const need = F.map(f => {
							const q = shape(s, th, f);
							return rel.over(atan2(q[0], q[2]), hypot(q[0], q[2]), seen) - q[1];
						}).sort((a, b) => b - a);
						const y = need[1];
						const w =
							need.reduce((v, n) => v + min(0.05, y - n), 0) / need.length + (s - 1) * 0.05 + th * 0.004;
						if (!best || w < best.w) best = { w, s, th, y };
					}
			}
			const at = f => add(shape(best.s, best.th, f), [Q[0], best.y + hb * 0.86, Q[2]]);
			const [CL, CR] = [1, -1].map(sd => {
				const e0 = at(sd * 0.92);
				const y0 = min(e0[1] - 0.03, N.pit[1] - 0.012);
				let a = sd * 0.5;
				for (let i = 0; i < 4; i++) {
					const q = rel.at(a, rel.high(a, y0));
					a = sd * Math.asin(clamp(0.058 / hypot(q[0] - Q[0], q[2] - Q[2]), 0.3, 0.9));
				}
				const e = rel.high(a, y0);
				const P = rel.at(a, e);
				const rc = 0.031;
				const sum = [0, 0, 0];
				for (const [i, j] of [
					[0, 0],
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1],
				]) {
					const n = rel.n(a + i * 0.2, e + j * 0.14);
					for (let k = 0; k < 3; k++) sum[k] += n[k];
				}
				const n = norm(add(sum, [sd * 0.5, 0, 0.9], 0.8));
				const u0 = sub(e0, P);
				const up = norm(add(u0, n, -dot(u0, n)));
				const x = cross(up, n);
				let h = -9;
				for (let i = 0; i < 12; i++) {
					const t = (i / 12) * TAU;
					h = max(h, -rel.off(add(add(P, x, sin(t) * rc), up, cos(t) * rc))[0]);
				}
				const O = add(P, n, clamp(h, 0, 0.022) * 0.85 + 0.001);
				return { n, rc, map: (u, v, k) => add(add(add(O, x, u), up, v), n, k) };
			});
			// the band, from the right cup round the nape to the left one
			const hook = C => C.map(0, C.rc + 0.0045, 0.0125);
			const knots = [hook(CR), ...F.slice(3, 22).reverse().map(at), hook(CL)];
			const M = knots.length - 1;
			for (let q = 0; q < 2; q++) {
				const K = knots.map(k => k.slice());
				for (const i of [1, 2, M - 2, M - 1])
					for (let k = 0; k < 3; k++) knots[i][k] = (K[i][k] * 2 + K[i - 1][k] + K[i + 1][k]) / 4;
			}
			for (let i = 1; i < M; i++)
				if (abs(i - M / 2) > M * 0.22) {
					const [d, n] = rel.off(knots[i]);
					const need = 0.0075 - d;
					if (need > 0) knots[i] = add(knots[i], n, min(need, 0.03));
				} // the arms run over the collar, not through it
			const line = t => {
				const g = clamp(t) * M;
				const i = min(M - 1, floor(g));
				const f = g - i;
				const [a, b, d, e] = [i - 1, i, i + 1, i + 2].map(j => knots[clamp(j, 0, M)]);
				return [0, 1, 2].map(
					k =>
						0.5 *
						(2 * b[k] +
							(d[k] - a[k]) * f +
							(2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * f * f +
							(3 * b[k] - a[k] - 3 * d[k] + e[k]) * f ** 3),
				);
			};
			const level = norm([0, cos(best.th), -sin(best.th)]);
			const nv = 60;
			const fr = Array.from({ length: nv + 1 }, (_, i) => {
				const t = i / nv;
				const d = norm(sub(line(min(1, t + 0.008)), line(max(0, t - 0.008))));
				const a = norm(add(level, d, -dot(level, d)));
				const b = norm(cross(d, (t < 0.5 ? CR : CL).n));
				const w = smooth(0.2, 0.03, min(t, 1 - t));
				const s = norm(a.map((v, k) => lerp(v, b[k], w)));
				return { p: line(t), s, o: cross(s, d) };
			});
			const bow = (h, t0, t1, reg, e0, e1, nu = 14) =>
				c.add(
					b => {
						const n = round((e1 - e0) * nv * 1.1);
						b.grid(
							(u, v) => {
								const j = round(v * n);
								const t = lerp(e0, e1, v);
								const i = t * nv;
								const a = fr[floor(i)];
								const g = fr[min(nv, floor(i) + 1)];
								const f = i - floor(i);
								const m = k => [0, 1, 2].map(q => lerp(a[k][q], g[k][q], f));
								const cap = j === 0 || j === n ? 0.02 : j === 1 || j === n - 1 ? 0.86 : 1;
								const mid = (t0 + t1) / 2;
								return add(
									add(m('p'), m('s'), spow(cos(TAU * u), 0.62) * h(t) * cap),
									m('o'),
									mid + ((t1 - t0) / 2) * spow(sin(TAU * u), 0.62) * cap,
								);
							},
							nu,
							n,
							{ raw: 1, soft: 1, col: R(reg) },
						);
					},
					UC,
					Q,
				);
			bow(t => lerp(0.007, 0.0092, smooth(0.05, 0.24, min(t, 1 - t))), -0.001, 0.0044, 0, 0, 1);
			bow(t => 0.001 + 0.007 * smooth(0.2, 0.27, min(t, 1 - t)), -0.0072, -0.0002, 2, 0.21, 0.79);
			for (const [a, b] of [
				[0.055, 0.155],
				[0.845, 0.945],
			])
				bow(() => 0.0082, -0.0018, 0.0056, 5, a, b, 12);
			// the cups: a soft ring, the shell, a coloured inlay and a metal cap; the hinge holds them at the top
			for (const { map, rc } of [CL, CR])
				c.add(
					b => {
						const turn = (rows, reg, nu = 32) =>
							b.grid(
								(u, v) => {
									const [r, k] = rows[round(v * (rows.length - 1))];
									const t = TAU * u;
									return map(r * rc * sin(t), r * rc * cos(t) * 1.1, k);
								},
								nu,
								rows.length - 1,
								{ raw: 1, soft: 1, col: R(reg) },
							);
						turn(
							[
								[0.55, 0.005],
								[0.62, 0.0008],
								[0.8, -0.001],
								[0.97, 0.0016],
								[1.02, 0.006],
								[0.97, 0.0104],
								[0.86, 0.0118],
							],
							2,
						);
						turn(
							[
								[0.86, 0.01],
								[0.99, 0.0112],
								[1.02, 0.015],
								[0.97, 0.0196],
								[0.84, 0.0222],
								[0.7, 0.0226],
								[0, 0.0226],
							],
							0,
						);
						turn(
							[
								[0.74, 0.0216],
								[0.735, 0.024],
								[0.66, 0.025],
								[0.56, 0.0246],
								[0.54, 0.0222],
							],
							4,
						);
						turn(
							[
								[0.5, 0.0218],
								[0.48, 0.0238],
								[0.3, 0.0246],
								[0, 0.0248],
							],
							5,
							24,
						);
						b.grid(
							(u, v) => {
								const t = TAU * u;
								const e = PI * (v - 0.5);
								return map(
									0.0085 * spow(cos(e), 0.6) * spow(sin(t), 0.6),
									rc * 1.08 + 0.008 * spow(sin(e), 0.7),
									0.0125 + 0.0064 * spow(cos(e), 0.6) * spow(cos(t), 0.6),
								);
							},
							16,
							8,
							{ raw: 1, soft: 1, col: R(0) },
						);
					},
					UC,
					Q,
				);
		},
	});
	if (p.name) p.name = 'phones_CLOTH';
	return p;
};
Object.assign(GEAR, { choker, phones });
