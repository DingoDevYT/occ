// One shape of the dressed body, shared by everything that touches it: loose hair, hanging cloth, tails and hands
import { H } from './avatar.js';
const { abs, min, max, ceil, floor, sqrt } = Math;
const FAR = 0.036;
const NAMES = [
	'HEAD',
	'NECK',
	'CHEST',
	'HIPS',
	'ARM_L',
	'ARM_R',
	'FORE_L',
	'FORE_R',
	'HAND_L',
	'HAND_R',
	'THIGH_L',
	'THIGH_R',
	'SHIN_L',
	'SHIN_R',
	'FOOT_L',
	'FOOT_R',
];
export const PART = Object.fromEntries(NAMES.map((n, i) => [n, 1 << i]));
PART.TORSO = PART.NECK | PART.CHEST | PART.HIPS;
PART.ARMS = PART.ARM_L | PART.ARM_R;
PART.FORES = PART.FORE_L | PART.FORE_R;
PART.HANDS = PART.HAND_L | PART.HAND_R;
PART.THIGHS = PART.THIGH_L | PART.THIGH_R;
PART.SHINS = PART.SHIN_L | PART.SHIN_R;
PART.FEET = PART.FOOT_L | PART.FOOT_R;
PART.LEGS = PART.THIGHS | PART.SHINS | PART.FEET;
PART.ALL = 0xffff;
const BONE = [
	'C_Head',
	'C_Neck',
	'C_UpperChest',
	'C_Hips',
	'L_UpperArm',
	'R_UpperArm',
	'L_LowerArm',
	'R_LowerArm',
	'L_Hand',
	'R_Hand',
	'L_UpperLeg',
	'R_UpperLeg',
	'L_LowerLeg',
	'R_LowerLeg',
	'L_Foot',
	'R_Foot',
];
const NEXT = {
	4: 'L_LowerArm',
	5: 'R_LowerArm',
	6: 'L_Hand',
	7: 'R_Hand',
	10: 'L_LowerLeg',
	11: 'R_LowerLeg',
	12: 'L_Foot',
	13: 'R_Foot',
};
const partOf = n => {
	const m = /^J_Bip_([LRC])_(.+)$/.exec(n);
	if (!m) return /^J_(Adj|Sec|Opt|Bip)/.test(n) && /(Eye|Face|Tongue)/.test(n) ? 0 : -1;
	const [, s, w] = m;
	const r = s === 'R' ? 1 : 0;
	return s === 'C'
		? /Head/.test(w)
			? 0
			: /Neck/.test(w)
				? 1
				: /Chest/.test(w)
					? 2
					: 3
		: /Shoulder/.test(w)
			? 2
			: /UpperArm/.test(w)
				? 4 + r
				: /LowerArm/.test(w)
					? 6 + r
					: /Hand|Thumb|Index|Middle|Ring|Little/.test(w)
						? 8 + r
						: /UpperLeg/.test(w)
							? 10 + r
							: /LowerLeg/.test(w)
								? 12 + r
								: /Foot|Toe/.test(w)
									? 14 + r
									: -1;
};
export const shapeOf = av => (av.shape ||= new Shape(av));
export class Shape {
	constructor(av) {
		this.av = av;
		this.f = BONE.map(() => null);
		this.want = 0;
		this.made = 0;
		this.work = this.build();
		this.done = false;
		this.frame = null;
		this.hands = new Float32Array(7 * 16);
		this.handsN = 0;
		this.k = av.J[H('C_Head')][1] / 1.4;
	}

	grow(ms = 2.5) {
		if (!(this.want & ~this.made)) return;
		const t = performance.now();
		do {
			if (this.work.next().done) {
				this.done = true;
				break;
			}
		} while (this.want & ~this.made && performance.now() - t < ms);
	}
	finish(mask = 0xffff) {
		this.want |= mask;
		for (let i = 0; i < 1e6 && (this.want & ~this.made) !== 0; i++) if (this.work.next().done) break;
		return this;
	}
	*build() {
		const av = this.av;
		const J = av.J;
		const k = this.k;
		const pts = BONE.map(() => []);
		const map = new Map();
		const step = 0.018 * k;
		const g = av.skel.bones.map(b => partOf(b.name));
		for (const p of av.list) {
			if (
				p.kind === 'hair' ||
				p.kind === 'flat' ||
				p.space === 'free' ||
				/^(cape|tail|wings|ears|horns|mane|hair)/.test(p.key) ||
				!p.idx?.length
			)
				continue;
			const n = p.n;
			const own = new Int8Array(n).fill(-1);
			const two = new Int8Array(n).fill(-1);
			for (let v = 0; v < n; v++) {
				const w = map;
				w.clear();
				let sum = 0;
				let loose = 0;
				for (let e = v * 4; e < v * 4 + 4; e++) {
					const s = p.sw[e];
					if (!s) continue;
					sum += s;
					const q = g[p.si[e]];
					if (q < 0) loose += s;
					else w.set(q, (w.get(q) || 0) + s);
				}
				if (!sum || loose > sum * 0.3) continue;
				let a = -1;
				let b = -1;
				let wa = 0;
				let wb = 0;
				for (const [q, s] of w)
					if (s > wa) {
						b = a;
						wb = wa;
						a = q;
						wa = s;
					} else if (s > wb) {
						b = q;
						wb = s;
					}
				own[v] = a;
				if (wb > sum * 0.25) two[v] = b;
			}
			// points along every triangle, close enough together
			const X = p.pos;
			const N = p.nor;
			const I = p.idx;
			for (let t = 0; t < I.length; t += 3) {
				if (t % 1200 === 0) yield;
				const a = I[t];
				const b = I[t + 1];
				const c = I[t + 2];
				if (own[a] < 0 || own[b] < 0 || own[c] < 0) continue;
				const A = a * 3;
				const B = b * 3;
				const C = c * 3;
				const l = max(sq(X, A, B), sq(X, B, C), sq(X, C, A));
				const m = min(8, max(1, ceil(sqrt(l) / step)));
				for (let i = 0; i < m; i++)
					for (let j = 0; j < m - i; j++) {
						const u = (i + 0.33) / m;
						const v = (j + 0.33) / m;
						const w = 1 - u - v;
						const nx = N[A] * w + N[B] * u + N[C] * v;
						const ny = N[A + 1] * w + N[B + 1] * u + N[C + 1] * v;
						const nz = N[A + 2] * w + N[B + 2] * u + N[C + 2] * v;
						const x = X[A] * w + X[B] * u + X[C] * v;
						const y = X[A + 1] * w + X[B + 1] * u + X[C + 1] * v;
						const z = X[A + 2] * w + X[B + 2] * u + X[C + 2] * v;
						const s1 = w > 0.5 ? a : u > v ? b : c;
						pts[own[s1]].push(x, y, z, nx, ny, nz);
						if (two[s1] >= 0) pts[two[s1]].push(x, y, z, nx, ny, nz);
					}
			}
		}
		const ORDER = [2, 1, 4, 5, 0, 3, 10, 11, 6, 7, 8, 9, 12, 13, 14, 15];
		while (this.made !== 0xffff) {
			const i = ORDER.find(i => (this.want >> i) & 1 && !((this.made >> i) & 1));
			if (i === undefined) {
				yield;
				continue;
			}
			const b = BONE[i];
			if (av.bones[H(b)] && J[H(b)] && pts[i].length > 60) {
				const q = yield* field(
					pts[i],
					J[H(b)],
					NEXT[i] && J[H(NEXT[i])],
					(i > 5 && i < 10 ? 0.012 : i === 0 || i > 3 ? 0.0155 : 0.018) * k,
					i,
					k,
				);
				if (q) {
					q.b = av.bones[H(b)];
					this.f[i] = q;
					if (this.laid) this.spread();
				}
			}
			pts[i] = null;
			this.made |= 1 << i;
			yield;
		}
	}
	// once a frame, after the pose. Between the last frame and this one: update.at(f) with f from 0 to 1
	update(id) {
		if (id !== undefined && id === this.frame) return;
		this.frame = id;
		for (const q of this.f) {
			if (!q) continue;
			const e = q.b.matrixWorld.elements;
			const N = q.now;
			const s = sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]) || 1;
			q.was.set(N);
			for (let i = 0; i < 3; i++) {
				N[i] = e[i] / s;
				N[3 + i] = e[4 + i] / s;
				N[6 + i] = e[8 + i] / s;
				N[9 + i] = e[12 + i];
			}
			N[12] = s;
			if (!q.known) {
				q.was.set(N);
				q.known = true;
			}
			q.m.set(N);
		}
	}
	still() {
		for (const q of this.f) if (q) q.known = false;
	}
	between(f) {
		for (const q of this.f) {
			if (!q) continue;
			const { was: a, now: b, m } = q;
			if (f >= 1) {
				m.set(b);
				continue;
			}
			for (let i = 0; i < 13; i++) m[i] = a[i] + (b[i] - a[i]) * f;
			for (let c = 0; c < 9; c += 3) {
				const l = sqrt(m[c] * m[c] + m[c + 1] * m[c + 1] + m[c + 2] * m[c + 2]) || 1;
				m[c] /= l;
				m[c + 1] /= l;
				m[c + 2] /= l;
			}
		}
	}

	lay(name, pieces = []) {
		(this.laid ||= {})[name] = pieces;
		this.spread();
	}
	spread() {
		const J = this.av.J;
		const all = Object.values(this.laid || {}).flat();
		this.f.forEach((q, i) => {
			if (!q) return;
			const l = [];
			for (const p of all) {
				if (!(p.r > 0) || partOf(p.bone) !== i) continue;
				const o = J[H(BONE[i])];
				const kid = J[H(BONE[i].replace(/Upper(Arm|Leg)$/, 'Lower$1'))];
				const end =
					kid && kid !== o ? kid : J[H(BONE[i].replace('LowerArm', 'Hand').replace('LowerLeg', 'Foot'))];
				const ax =
					/Arm|Leg/.test(BONE[i]) && end && end !== o ? [0, 1, 2].map(c => end[c] - o[c]) : [0, 1, 0];
				const al = Math.hypot(...ax) || 1;
				for (const e of [p.a, p.b]) for (let c = 0; c < 3; c++) l.push(e[c] - o[c]);
				l.push(p.r);
				const w = [0, 1, 2].map(c => (p.a[c] + p.b[c]) / 2 - o[c]);
				const t = (w[0] * ax[0] + w[1] * ax[1] + w[2] * ax[2]) / al / al;
				const u = w.map((v, c) => v - ax[c] * t);
				const ul = Math.hypot(...u) || 1;
				l.push(u[0] / ul, u[1] / ul, u[2] / ul);
			}
			q.more = l.length ? Float64Array.from(l) : null;
		});
	}
	// the closest of them, in the space of the bone; which way out is left in G2
	extra(q, x, y, z) {
		const L = q.more;
		let best = 9;
		for (let i = 0; i < L.length; i += 10) {
			const ex = L[i + 3] - L[i];
			const ey = L[i + 4] - L[i + 1];
			const ez = L[i + 5] - L[i + 2];
			const wx = x - L[i];
			const wy = y - L[i + 1];
			const wz = z - L[i + 2];
			const t = min(1, max(0, (wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1)));
			const gx = wx - ex * t;
			const gy = wy - ey * t;
			const gz = wz - ez * t;
			const l = sqrt(gx * gx + gy * gy + gz * gz);
			const r = L[i + 6];
			const nx = L[i + 7];
			const ny = L[i + 8];
			const nz = L[i + 9];
			const up = gx * nx + gy * ny + gz * nz;
			let d = l - r;
			if (d < 0 && up < 0) {
				d = up - sqrt(max(0, up * up - l * l + r * r));
				if (d < best) {
					best = d;
					G2[0] = nx;
					G2[1] = ny;
					G2[2] = nz;
				}
			} else if (d < best) {
				best = d;
				const k = 1 / (l || 1);
				G2[0] = gx * k;
				G2[1] = gy * k;
				G2[2] = gz * k;
			}
		}
		return best;
	}

	near(x, y, z, mask, pad) {
		this.want |= mask;
		let r = 0;
		for (let i = 0; i < 16; i++) {
			if (!((mask >> i) & 1)) continue;
			const q = this.f[i];
			if (!q) continue;
			const m = q.m;
			const dx = x - m[9];
			const dy = y - m[10];
			const dz = z - m[11];
			const s = m[12];
			const X = (m[0] * dx + m[1] * dy + m[2] * dz) / s - q.x0;
			const Y = (m[3] * dx + m[4] * dy + m[5] * dz) / s - q.y0;
			const Z = (m[6] * dx + m[7] * dy + m[8] * dz) / s - q.z0;
			if (
				(X > -pad &&
					Y > -pad &&
					Z > -pad &&
					X < q.a / q.ic + pad &&
					Y < q.b1 / q.ic + pad &&
					Z < q.c / q.ic + pad) ||
				(q.more && this.extra(q, X + q.x0, Y + q.y0, Z + q.z0) < pad)
			)
				r |= 1 << i;
		}
		return r;
	}
	// one part alone: distance (FAR where it has nothing) and the way out, length 1
	ask(q, x, y, z, o) {
		const d = this.ask1(q, x, y, z, o);
		if (!q.more) return d;
		const m = q.m;
		const s = m[12];
		const dx = x - m[9];
		const dy = y - m[10];
		const dz = z - m[11];
		const e =
			this.extra(
				q,
				(m[0] * dx + m[1] * dy + m[2] * dz) / s,
				(m[3] * dx + m[4] * dy + m[5] * dz) / s,
				(m[6] * dx + m[7] * dy + m[8] * dz) / s,
			) * s;
		if (e < d) {
			o[0] = m[0] * G2[0] + m[3] * G2[1] + m[6] * G2[2];
			o[1] = m[1] * G2[0] + m[4] * G2[1] + m[7] * G2[2];
			o[2] = m[2] * G2[0] + m[5] * G2[1] + m[8] * G2[2];
			return e;
		}
		return d;
	}
	ask1(q, x, y, z, o) {
		const m = q.m;
		const dx = x - m[9];
		const dy = y - m[10];
		const dz = z - m[11];
		const s = m[12];
		const u = ((m[0] * dx + m[1] * dy + m[2] * dz) / s - q.x0) * q.ic;
		const v = ((m[3] * dx + m[4] * dy + m[5] * dz) / s - q.y0) * q.ic;
		const w = ((m[6] * dx + m[7] * dy + m[8] * dz) / s - q.z0) * q.ic;
		if (!(u > 0 && v > 0 && w > 0 && u < q.a - 1 && v < q.b1 - 1 && w < q.c - 1)) {
			o[0] = o[1] = o[2] = 0;
			return FAR * s;
		}
		const d = q.read(u, v, w) * s;
		const gx = G[0];
		const gy = G[1];
		const gz = G[2];
		const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
		o[0] = (m[0] * gx + m[3] * gy + m[6] * gz) / l;
		o[1] = (m[1] * gx + m[4] * gy + m[7] * gz) / l;
		o[2] = (m[2] * gx + m[5] * gy + m[8] * gz) / l;
		return d;
	}
	// the same on the figure as it was built, before any pose
	atRest(x, y, z, mask = 0xffff) {
		this.want |= mask;
		let best = FAR;
		for (let i = 0; i < 16; i++) {
			if (!((mask >> i) & 1)) continue;
			const q = this.f[i];
			if (!q) continue;
			const u = (x - q.j[0] - q.x0) * q.ic;
			const v = (y - q.j[1] - q.y0) * q.ic;
			const w = (z - q.j[2] - q.z0) * q.ic;
			if (u > 0 && v > 0 && w > 0 && u < q.a - 1 && v < q.b1 - 1 && w < q.c - 1)
				best = min(best, q.read(u, v, w));
		}
		return best;
	}
	at(x, y, z, out, mask = 0xffff) {
		this.want |= mask;
		let best = 9;
		const c = this.f[2];
		const b = this.f[3];
		if ((mask & 12) === 12 && c && b) {
			const h = b.m;
			const u = c.m;
			const ex = u[9] - h[9];
			const ey = u[10] - h[10];
			const ez = u[11] - h[11];
			const t = ((x - h[9]) * ex + (y - h[10]) * ey + (z - h[11]) * ez) / (ex * ex + ey * ey + ez * ez || 1);
			let k = t < 0.35 ? 0 : t > 0.65 ? 1 : (t - 0.35) / 0.3;
			k = k * k * (3 - 2 * k);
			if (k > 0) {
				best = this.ask(c, x, y, z, T1);
			}
			if (k < 1) {
				const d = this.ask(b, x, y, z, T2);
				if (k > 0) {
					best = d + (best - d) * k;
					for (let e = 0; e < 3; e++) T1[e] = T2[e] + (T1[e] - T2[e]) * k;
				} else {
					best = d;
					T1[0] = T2[0];
					T1[1] = T2[1];
					T1[2] = T2[2];
				}
			}
			if (best > FAR) best = 9;
			else if (out) {
				out[0] = T1[0];
				out[1] = T1[1];
				out[2] = T1[2];
			}
			mask &= ~12;
		}
		for (let i = 0; i < 16; i++) {
			if (!((mask >> i) & 1)) continue;
			const q = this.f[i];
			if (!q) continue;
			const m = q.m;
			const dx = x - m[9];
			const dy = y - m[10];
			const dz = z - m[11];
			const s = m[12];
			const X = (m[0] * dx + m[1] * dy + m[2] * dz) / s - q.x0;
			const Y = (m[3] * dx + m[4] * dy + m[5] * dz) / s - q.y0;
			const Z = (m[6] * dx + m[7] * dy + m[8] * dz) / s - q.z0;
			const u = X * q.ic;
			const v = Y * q.ic;
			const w = Z * q.ic;
			if (q.more) {
				const d = this.extra(q, X + q.x0, Y + q.y0, Z + q.z0) * s;
				if (d < best && d < FAR) {
					best = d;
					if (out) {
						out[0] = m[0] * G2[0] + m[3] * G2[1] + m[6] * G2[2];
						out[1] = m[1] * G2[0] + m[4] * G2[1] + m[7] * G2[2];
						out[2] = m[2] * G2[0] + m[5] * G2[1] + m[8] * G2[2];
					}
				}
			}
			if (!(u > 0 && v > 0 && w > 0 && u < q.a - 1 && v < q.b1 - 1 && w < q.c - 1)) continue;
			const d = q.read(u, v, w) * s;
			if (d < best) {
				best = d;
				if (out) {
					const gx = G[0];
					const gy = G[1];
					const gz = G[2];
					out[0] = m[0] * gx + m[3] * gy + m[6] * gz;
					out[1] = m[1] * gx + m[4] * gy + m[7] * gz;
					out[2] = m[2] * gx + m[5] * gy + m[8] * gz;
				}
			}
		}
		if (out && best < 9) {
			const l = sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]) || 1;
			out[0] /= l;
			out[1] /= l;
			out[2] /= l;
		}
		return best === 9 ? FAR : best;
	}
}
const G = new Float64Array(3);
const G2 = [0, 1, 0];
const T1 = [0, 0, 0];
const T2 = [0, 0, 0];
const sq = (X, a, b) => (X[a] - X[b]) ** 2 + (X[a + 1] - X[b + 1]) ** 2 + (X[a + 2] - X[b + 2]) ** 2;
function* field(P, j, end, cell, part, k) {
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	const ax = end ? [end[0] - j[0], end[1] - j[1], end[2] - j[2]] : null;
	const t1 = ax ? sqrt(ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2) || 1 : 0;
	if (ax) for (let e = 0; e < 3; e++) ax[e] /= t1;
	let my = 0;
	let mz = 0;
	const all = P.length / 6;
	for (let i = 0; i < P.length; i += 6) {
		my += P[i + 1] / all;
		mz += P[i + 2] / all;
	}
	const trunk = part > 0 && part < 4;

	const px = new Float32Array(all);
	const py = new Float32Array(all);
	const pz = new Float32Array(all);
	const qx = new Float32Array(all);
	const qy = new Float32Array(all);
	const qz = new Float32Array(all);
	let n = 0;
	for (let i = 0; i < P.length; i += 6) {
		const x = P[i];
		const y = P[i + 1];
		const z = P[i + 2];
		let rx;
		let ry;
		let rz;
		if (ax) {
			const t = (x - j[0]) * ax[0] + (y - j[1]) * ax[1] + (z - j[2]) * ax[2];
			rx = x - j[0] - ax[0] * t;
			ry = y - j[1] - ax[1] * t;
			rz = z - j[2] - ax[2] * t;
		} else if (trunk) {
			rx = x;
			ry = 0;
			rz = z - mz;
		} else {
			rx = x - j[0];
			ry = y - my;
			rz = z - mz;
		}
		const l = sqrt(rx * rx + ry * ry + rz * rz) || 1;
		if ((P[i + 3] * rx + P[i + 4] * ry + P[i + 5] * rz) / l < (trunk ? -0.45 : -0.25)) continue;
		px[n] = x;
		py[n] = y;
		pz[n] = z;
		qx[n] = P[i + 3];
		qy[n] = P[i + 4];
		qz[n] = P[i + 5];
		n++;
		if (x < lo[0]) lo[0] = x;
		if (x > hi[0]) hi[0] = x;
		if (y < lo[1]) lo[1] = y;
		if (y > hi[1]) hi[1] = y;
		if (z < lo[2]) lo[2] = z;
		if (z > hi[2]) hi[2] = z;
	}
	if (n < 20) return null;
	const pad = FAR + cell * 0.5;
	const x0 = lo[0] - pad;
	const y0 = lo[1] - pad;
	const z0 = lo[2] - pad;
	const a = ceil((hi[0] + pad - x0) / cell) + 1;
	const b = ceil((hi[1] + pad - y0) / cell) + 1;
	const c = ceil((hi[2] + pad - z0) / cell) + 1;
	const size = a * b * c;
	const ab = a * b;
	const near = new Int32Array(size).fill(-1);
	const D2 = new Float32Array(size).fill(9);
	const ic = 1 / cell;
	for (let s = 0; s < n; s++) {
		const i = floor((px[s] - x0) * ic);
		const u = floor((py[s] - y0) * ic);
		const v = floor((pz[s] - z0) * ic);
		for (let e = 0; e < 8; e++) {
			const I = i + (e & 1);
			const U = u + ((e >> 1) & 1);
			const V = v + (e >> 2);
			const q = V * ab + U * a + I;
			const X = x0 + I * cell - px[s];
			const Y = y0 + U * cell - py[s];
			const Z = z0 + V * cell - pz[s];
			const d = X * X + Y * Y + Z * Z;
			if (d < D2[q]) {
				D2[q] = d;
				near[q] = s;
			}
		}
	}
	// every cell takes over the closest point of its neighbours, once forward, once back
	const DI = [1, 0, 0, 1, 1, 0, 1, -1, -1, 0];
	const DU = [0, 1, 0, 1, 0, 1, 1, 1, 0, -1];
	const DV = [0, 0, 1, 0, 1, 1, 1, 0, 1, 1];
	for (let pass = 0; pass < 2; pass++) {
		const f = pass ? -1 : 1;
		const O = DI.map((d, m) => -(DV[m] * ab + DU[m] * a + d) * f);
		for (let v0 = 1; v0 < c - 1; v0++) {
			yield;
			const v = pass ? c - 1 - v0 : v0;
			const Z = z0 + v * cell;
			for (let u0 = 1; u0 < b - 1; u0++) {
				const u = pass ? b - 1 - u0 : u0;
				const Y = y0 + u * cell;
				for (let i0 = 1; i0 < a - 1; i0++) {
					const i = pass ? a - 1 - i0 : i0;
					const q = v * ab + u * a + i;
					let own = near[q];
					let best = D2[q];
					for (let m = 0; m < 10; m++) {
						const s = near[q + O[m]];
						if (s < 0 || s === own) continue;
						const X = x0 + i * cell - px[s];
						const y = Y - py[s];
						const z = Z - pz[s];
						const d = X * X + y * y + z * z;
						if (d < best) {
							best = d;
							own = s;
						}
					}
					near[q] = own;
					D2[q] = best;
				}
			}
		}
	}
	const E = new Float32Array(size);
	const F = new Float32Array(size);
	for (let v = 0, q = 0; v < c; v++, yield)
		for (let u = 0; u < b; u++)
			for (let i = 0; i < a; i++, q++) {
				const s = near[q];
				if (s < 0) {
					E[q] = FAR;
					continue;
				}
				const X = x0 + i * cell;
				const Y = y0 + u * cell;
				const Z = z0 + v * cell;
				const dn = (X - px[s]) * qx[s] + (Y - py[s]) * qy[s] + (Z - pz[s]) * qz[s];
				const r = sqrt(D2[q]);
				let d = r < cell * 1.4 ? dn : (dn < 0 ? -1 : 1) * max(abs(dn), r * 0.85);
				if (ax) {
					const t = (X - j[0]) * ax[0] + (Y - j[1]) * ax[1] + (Z - j[2]) * ax[2];
					d = max(d, max(-t, t - t1) - 0.02 * k);
				} else if (d < 0) d = max(d, max(Y - hi[1], lo[1] - Y) - 0.022 * k);
				E[q] = d > FAR ? FAR : d;
			}
	F.set(E);
	for (let v = 1; v < c - 1; v++)
		for (let u = 1; u < b - 1; u++)
			for (let i = 1, q = v * ab + u * a + 1; i < a - 1; i++, q++)
				F[q] = E[q] * 0.4 + (E[q - 1] + E[q + 1] + E[q - a] + E[q + a] + E[q - ab] + E[q + ab]) * 0.1;
	return {
		j,
		x0: x0 - j[0],
		y0: y0 - j[1],
		z0: z0 - j[2],
		a,
		b1: b,
		c,
		ic,
		E: F,
		part,
		was: new Float64Array(13),
		now: new Float64Array(13),
		m: new Float64Array(13),
		known: false,
		points: n,
		read(u, v, w) {
			const i = floor(u);
			const j2 = floor(v);
			const k2 = floor(w);
			const fx = u - i;
			const fy = v - j2;
			const fz = w - k2;
			const q = k2 * ab + j2 * a + i;
			const e000 = F[q];
			const e100 = F[q + 1];
			const e010 = F[q + a];
			const e110 = F[q + a + 1];
			const e001 = F[q + ab];
			const e101 = F[q + ab + 1];
			const e011 = F[q + ab + a];
			const e111 = F[q + ab + a + 1];
			const x00 = e000 + (e100 - e000) * fx;
			const x10 = e010 + (e110 - e010) * fx;
			const x01 = e001 + (e101 - e001) * fx;
			const x11 = e011 + (e111 - e011) * fx;
			const y0b = x00 + (x10 - x00) * fy;
			const y1b = x01 + (x11 - x01) * fy;
			G[2] = y1b - y0b;
			G[1] = (x10 - x00) * (1 - fz) + (x11 - x01) * fz;
			G[0] =
				((e100 - e000) * (1 - fy) + (e110 - e010) * fy) * (1 - fz) +
				((e101 - e001) * (1 - fy) + (e111 - e011) * fy) * fz;
			return y0b + (y1b - y0b) * fz;
		},
	};
}
