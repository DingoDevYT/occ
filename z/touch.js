// Hands respect what they touch
import * as THREE from 'three';
import { H } from './avatar.js';
import { shapeOf, PART } from './shape.js';
const V = THREE.Vector3;
const Q = THREE.Quaternion;
const { min, max, abs, sqrt, atan2, asin, sin, cos, exp, hypot, floor, ceil, PI } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
	x = clamp((x - a) / (b - a));
	return x * x * (3 - 2 * x);
};
const NA = 120;
const NE = 61;
const SA = NA / (2 * PI);
const SE = (NE - 1) / PI;
const FEEL = 0.1;
const GAP = 0.002; // the table: 3 degrees a step
const HEADY = /^(eye|chin|cheek|mouth|hair|nape|ear|think|head)/; // the poses of handwork() in z/life.js that lie on the head
const FINGERS = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'];

// the head, once per character
export const headOf = av => (av.headShape ||= measureHead(av));
function measureHead(av) {
	const J = av.J[H('C_Head')];
	const k = J[1] / 1.4;
	const isHead = n => n === H('C_Head') || /^J_(Bip|Adj|Opt)_.*(Eye|Face|Tongue|Jaw|Muzzle|Ear)/.test(n);
	const on = av.skel.bones.map(b => isHead(b.name));
	const tris = [];
	let lo = [9, 9, 9];
	let hi = [-9, -9, -9];
	for (const p of av.list) {
		if (p.space === 'free' || /^(cape|tail|wings)/.test(p.key) || !p.idx?.length) continue;
		const own = new Uint8Array(p.n);
		let any = 0;
		for (let v = 0; v < p.n; v++) {
			let a = 0;
			let sum = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) {
				const s = p.sw[e];
				sum += s;
				if (s && on[p.si[e]]) a += s;
			}
			if (sum && a > sum * 0.6) {
				own[v] = 1;
				any = 1;
			}
		}
		if (!any) continue;
		const skin = p.kind !== 'hair' && p.kind !== 'flat';
		for (let t = 0; t < p.idx.length; t += 3) {
			const a = p.idx[t];
			const b = p.idx[t + 1];
			const c = p.idx[t + 2];
			if (own[a] && own[b] && own[c]) {
				tris.push(p.pos, a * 3, b * 3, c * 3, /fur/.test(p.key) ? 0.012 * k : 0);
				if (skin)
					for (let e = 0; e < 3; e++) {
						lo[e] = min(lo[e], p.pos[a * 3 + e]);
						hi[e] = max(hi[e], p.pos[a * 3 + e]);
					}
			}
		}
	}
	const c =
		lo[0] > 8
			? [0, 0.08 * k, 0]
			: [0, lo[1] * 0.45 + hi[1] * 0.55 - J[1], clamp((lo[2] + hi[2]) / 2 - J[2], -0.02 * k, 0.03 * k)];
	const T = new Float32Array(NA * NE);
	const X = J[0] + c[0];
	const Y = J[1] + c[1];
	const Z = J[2] + c[2];
	const step = 0.005 * k;
	for (let t = 0; t < tris.length; t += 5) {
		const P = tris[t];
		const a = tris[t + 1];
		const b = tris[t + 2];
		const d = tris[t + 3];
		const fur = tris[t + 4];
		const l = sqrt(
			max(
				(P[a] - P[b]) ** 2 + (P[a + 1] - P[b + 1]) ** 2 + (P[a + 2] - P[b + 2]) ** 2,
				(P[b] - P[d]) ** 2 + (P[b + 1] - P[d + 1]) ** 2 + (P[b + 2] - P[d + 2]) ** 2,
				(P[d] - P[a]) ** 2 + (P[d + 1] - P[a + 1]) ** 2 + (P[d + 2] - P[a + 2]) ** 2,
			),
		);
		const m = min(12, max(1, ceil(l / (fur ? 0.0035 * k : step))));
		for (let i = 0; i <= m; i++)
			for (let j = 0; j <= m - i; j++) {
				const u = i / m;
				const v = j / m;
				const w = 1 - u - v;
				const x = P[a] * w + P[b] * u + P[d] * v - X;
				const y = P[a + 1] * w + P[b + 1] * u + P[d + 1] * v - Y;
				const z = P[a + 2] * w + P[b + 2] * u + P[d + 2] * v - Z;
				const r0 = sqrt(x * x + y * y + z * z);
				const r = r0 - fur;
				if (r < 1e-5) continue;
				const q =
					min(NE - 1, floor((asin(y / r0) + PI / 2) * SE + 0.5)) * NA +
					(floor(atan2(x, z) * SA + NA + 0.5) % NA);
				if (r > T[q]) T[q] = r;
			}
	}
	// directions nothing was seen in (the neck, a gap between two locks) take over what is around them
	for (let n = 0; n < 40; n++) {
		let open = 0;
		const O = T.slice();
		for (let e = 0; e < NE; e++)
			for (let a = 0; a < NA; a++) {
				if (O[e * NA + a]) continue;
				let s = 0;
				let m = 0;
				for (const [da, de] of [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1],
				]) {
					const E = e + de;
					if (E < 0 || E >= NE) continue;
					const r = O[E * NA + ((a + da + NA) % NA)];
					if (r) {
						s += r;
						m++;
					}
				}
				if (m) T[e * NA + a] = s / m;
				else open = 1;
			}
		if (!open) break;
	}

	for (let n = 0; n < 2; n++) {
		const O = T.slice();
		for (let e = 0; e < NE; e++)
			for (let a = 0; a < NA; a++) {
				let s = 0;
				let m = 0;
				for (let de = -1; de < 2; de++)
					for (let da = -1; da < 2; da++) {
						const E = clamp(e + de, 0, NE - 1);
						s += O[E * NA + ((a + da + NA) % NA)];
						m++;
					}
				T[e * NA + a] = max(s / m, O[e * NA + a] - 0.0015 * k);
			}
	}
	let far = 0;
	for (const r of T) far = max(far, r);
	return { c, T, far, k };
}

function headAt(S, x, y, z, out) {
	x -= S.c[0];
	y -= S.c[1];
	z -= S.c[2];
	const r = sqrt(x * x + y * y + z * z);
	if (r > S.far + 0.16) return r - S.far;
	if (r < 0.004) {
		out[0] = 0;
		out[1] = 0;
		out[2] = 1;
		return r - S.far;
	}
	const h = max(1e-4, hypot(x, z));
	const u = (atan2(x, z) * SA + NA) % NA;
	const v = clamp((asin(clamp(y / r, -1, 1)) + PI / 2) * SE, 0, NE - 1.001);
	const i = floor(u) % NA;
	const j = floor(v);
	const f = u - floor(u);
	const g = v - j;
	const i1 = (i + 1) % NA;
	const T = S.T;
	const a = T[j * NA + i];
	const b = T[j * NA + i1];
	const c = T[(j + 1) * NA + i];
	const d = T[(j + 1) * NA + i1];
	const R = (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g;
	const da = (((b - a) * (1 - g) + (d - c) * g) * SA) / max(h, r * 0.25);
	const de = (((c - a) * (1 - f) + (d - b) * f) * SE) / r;
	const n = sqrt(1 + da * da + de * de);
	const l = min(n, 2);
	const ex = x / r;
	const ey = y / r;
	const ez = z / r;
	const ax = z / h;
	const az = -x / h;
	const ux = (-ey * x) / h;
	const uy = h / r;
	const uz = (-ey * z) / h;
	out[0] = (ex - da * ax - de * ux) / n;
	out[1] = (ey - de * uy) / n;
	out[2] = (ez - da * az - de * uz) / n;
	return (r - R) / l;
}

// the hands
const A = new V();
const B = new V();
const C = new V();
const D = new V();
const E = new V();
const F = new V();
const X = new V();
const Z = new V();
const QA = new Q();
const QB = new Q();
const QC = new Q();
const N = [0, 0, 0];
const N2 = [0, 0, 0];
const N3 = [0, 0, 0];
const TRUNK = PART.CHEST | PART.HIPS;
const AHEAD = 0.09;
const damp = (x, v, to, om, dt) => {
	const e = x - to;
	const t = (v + om * e) * dt;
	const k = exp(-om * dt);
	return [to + (e + t) * k, (v - om * t) * k];
};
const dampV = (x, v, to, om, dt) => {
	const k = exp(-om * dt);
	for (const c of ['x', 'y', 'z']) {
		const e = x[c] - to[c];
		const t = (v[c] + om * e) * dt;
		x[c] = to[c] + (e + t) * k;
		v[c] = (v[c] - om * t) * k;
	}
};
const spin = (q, v) => {
	const a = v.length();
	return a < 1e-7 ? q.identity() : q.setFromAxisAngle(F.copy(v).divideScalar(a), a);
};
const CURL = [0.8, 1, 0.75];
const CURLT = [0.4, 0.8, 0.8];
const SWING = 0.26;
export class Touch {
	constructor(life) {
		const av = life.h.av;
		const at = n => life.at.get(H(n));
		this.life = life;
		this.av = av;
		this.S = shapeOf(av);
		this.head = headOf(av);
		this.hi = at('C_Head');
		this.j0 = at('C_Hips');
		this.j1 = at('C_UpperChest');
		this.spine = new V(0, 1, 0);
		this.joint = this.S.f.map(() => -1);
		this.k = this.head.k;
		this.on = true;
		this.tick = 0;
		this.hq = new Q();
		this.far = this.S.at(1e3, 1e3, 1e3, N2, 0); // what the shape answers when nothing is near
		this.side = Object.fromEntries(
			['L', 'R'].map(s => {
				const sg = s === 'L' ? 1 : -1;
				const u = at(s + '_UpperArm');
				const l = at(s + '_LowerArm');
				const h = at(s + '_Hand');
				const J = n => new V(...av.J[H(s + '_' + n)]);
				const jh = J('Hand');
				const kids = life.human
					.map((b, i) => i)
					.filter(i => {
						let p = i;
						while (p >= 0) {
							if (p === u) return true;
							p = life.par[p];
						}
						return false;
					});
				const fing = FINGERS.map(n => {
					const id = [1, 2, 3].map(j => at(`${s}_${n}${j}`));
					if (id.some(i => i === undefined)) return null;
					const a = J(n + 2);
					const b = J(n + 3);
					return {
						id,
						thumb: n === 'Thumb',
						share: n === 'Thumb' ? CURLT : CURL,
						tip: b.clone().sub(a).multiplyScalar(0.82),
						r: 0.0075,
						g: 0,
						c: 0,
						v: 0,
						deep: 0,
						q0: [new Q(), new Q(), new Q()],
						axis: n === 'Thumb' ? new V(0, 1, 0) : new V(0, 0, 1),
					};
				}).filter(Boolean);
				const R = girth(av, s, jh, J('LowerArm'), fing);
				const kn = n => J(n + 1).sub(jh);
				const mid = kn('Middle');
				const P = [
					mid.clone().multiplyScalar(0.12),
					mid.clone().multiplyScalar(0.58),
					kn('Index'),
					mid,
					kn('Little'),
				].map((o, i) => ({ o, r: i ? R.palm : R.palm * 0.92 }));
				const v = n => Object.fromEntries(n.map(k => [k, new V()]));
				const ur = R.palm * 0.7;
				const un = (o, t) => {
					const q = o.clone().multiplyScalar(t);
					q.y = min(q.y, ur - R.low);
					return [q, ur];
				};
				const side = mid.clone().lerp(kn('Little'), 0.5);
				const heel = R.heel && [new V(R.heel[0], R.heel[1] + ur, R.heel[2]).sub(J('Thumb1')).add(jh), ur];
				const under = [un(kn('Index'), 0.8), un(mid, 0.55), un(side, 0.6), un(side, 0.9)];
				return [
					s,
					{
						s,
						sg,
						u,
						l,
						h,
						kids,
						fing,
						P,
						R,
						under,
						heel,
						len: mid.length(),
						wide: kn('Index').distanceTo(kn('Little')),
						...v(['d', 'dv', 'gd', 'r', 'rv', 'gr', 'poke', 'at0', 'vel', 'base', 'e0', 'w0']),
						rot: new Q(),
						w: 0,
						sw: 0,
						swv: 0,
						po: 0,
						pov: 0,
						gt: 0,
						g: 1,
						near: false,
						still: true,
						seen: false,
						mask: 0,
						parts:
							PART.ALL &
							~(PART.HEAD | PART[`ARM_${s}`] | PART[`FORE_${s}`] | (s === 'L' ? PART.HANDS : PART.HAND_R)),
					},
				];
			}),
		);
	}
	// the shared shape follows the pose that has just been set
	place() {
		const f = this.S.f;
		for (let j = 1; j < f.length; j++) if (f[j]) this.one(j);
		const p = this.life.fp;
		this.spine.copy(p[this.j1]).sub(p[this.j0]);
		this.spine.multiplyScalar(1 / (this.spine.lengthSq() || 1));
		this.hs = this.life.human[this.hi].scale.x;
	} // Petit has a bigger head on the same bones: the bone is scaled
	one(j) {
		const q = this.S.f[j];
		const L = this.life;
		if (this.joint[j] < 0) this.joint[j] = L.at.get(q.b.name) ?? -2;
		const i = this.joint[j];
		if (i < 0) return;
		const m = q.m;
		const p = L.fp[i];
		const { x, y, z, w } = L.fq[i];
		m[0] = 1 - 2 * (y * y + z * z);
		m[1] = 2 * (x * y + z * w);
		m[2] = 2 * (x * z - y * w);
		m[3] = 2 * (x * y - z * w);
		m[4] = 1 - 2 * (x * x + z * z);
		m[5] = 2 * (y * z + x * w);
		m[6] = 2 * (x * z + y * w);
		m[7] = 2 * (y * z - x * w);
		m[8] = 1 - 2 * (x * x + y * y);
		m[9] = p.x;
		m[10] = p.y;
		m[11] = p.z;
		m[12] = q.b.scale.x;
	}

	about(M, palm, fore) {
		const f = this.S.f;
		let m = 0;
		for (let j = 1; j < f.length; j++) {
			const q = f[j];
			if (!((M.parts >> j) & 1) || (j === 8 && M.s === 'R' && this.pair > 0.3)) continue;
			if (!q) {
				m |= 1 << j;
				continue;
			}
			const e = q.m;
			const w = e[12];
			for (let i = 0; i < 2; i++) {
				const p = i ? fore : palm;
				const r = i ? 0.09 : 0.13;
				const x = p.x - e[9];
				const y = p.y - e[10];
				const z = p.z - e[11];
				const X = (e[0] * x + e[1] * y + e[2] * z) / w - q.x0;
				const Y = (e[3] * x + e[4] * y + e[5] * z) / w - q.y0;
				const Z = (e[6] * x + e[7] * y + e[8] * z) / w - q.z0;
				if (X > -r && Y > -r && Z > -r && X < q.a / q.ic + r && Y < q.b1 / q.ic + r && Z < q.c / q.ic + r) {
					m |= 1 << j;
					break;
				}
			}
		}
		return (M.mask = m);
	}

	body(x, y, z, mask) {
		const S = this.S;
		if (!(mask & TRUNK)) return S.at(x, y, z, N2, mask);
		const p = this.life.fp[this.j0];
		const a = this.spine;
		const u = (x - p.x) * a.x + (y - p.y) * a.y + (z - p.z) * a.z;
		if (u <= 0.35) return S.at(x, y, z, N2, mask & ~PART.CHEST);
		if (u >= 0.65) return S.at(x, y, z, N2, mask & ~PART.HIPS);
		let d = S.at(x, y, z, N3, PART.HIPS);
		const e = S.at(x, y, z, N2, PART.CHEST);
		const t = smooth(0.35, 0.65, u);
		if (d >= this.far - 1e-6) {
			N3[0] = N2[0];
			N3[1] = N2[1];
			N3[2] = N2[2];
		}
		if (e >= this.far - 1e-6) {
			N2[0] = N3[0];
			N2[1] = N3[1];
			N2[2] = N3[2];
		}
		d += (e - d) * t;
		const nx = N3[0] + (N2[0] - N3[0]) * t;
		const ny = N3[1] + (N2[1] - N3[1]) * t;
		const nz = N3[2] + (N2[2] - N3[2]) * t;
		const l = Math.hypot(nx, ny, nz) || 1;
		const rest = mask & ~TRUNK;
		if (rest) {
			const b = S.at(x, y, z, N2, rest);
			if (b < d) return b;
		}
		N2[0] = nx / l;
		N2[1] = ny / l;
		N2[2] = nz / l;
		return d;
	}
	at(x, y, z, mask) {
		const L = this.life;
		const h = this.hi;
		let d = FEEL;
		this.what = 0;
		A.set(x, y, z).sub(L.fp[h]);
		if (A.lengthSq() < this.reach2) {
			A.applyQuaternion(this.hq);
			const c = this.hs;
			const e = headAt(this.head, A.x / c, A.y / c, A.z / c, N2) * c;
			if (e < d) {
				d = e;
				A.set(N2[0], N2[1], N2[2]).applyQuaternion(L.fq[h]);
				N[0] = A.x;
				N[1] = A.y;
				N[2] = A.z;
				this.what = 1;
			}
		}
		if (mask) {
			const b = this.body(x, y, z, mask);
			if (b < this.far - 1e-6 && b < d) {
				d = b;
				N[0] = N2[0];
				N[1] = N2[1];
				N[2] = N2[2];
				this.what = 2;
			}
		}
		if (y < 0.05 && y < d && !this.air) {
			d = y;
			N[0] = 0;
			N[1] = 1;
			N[2] = 0;
			this.what = 3;
		}
		return d;
	}

	ball(M, R) {
		const p = this.life.fp;
		const t = M.fing.find(f => f.thumb);
		const x = M.fing[0];
		if (!this.rope || !t || !x || x.thumb) return (M.T = null);
		QB.copy(R).invert();
		const at = i => p[i].clone().sub(p[M.h]).applyQuaternion(QB);
		const [a, b, c] = t.id.map(at);
		const r = M.R.palm * 0.85;
		return (M.T = [
			[a, r],
			[a.clone().lerp(b, 0.5), r],
			[b, r],
			[b.clone().lerp(at(x.id[0]), 0.5), r * 0.8],
			[c, r * 0.7],
			...(M.heel
				? [
						[
							M.heel[0]
								.clone()
								.applyQuaternion(this.life.fq[t.id[0]])
								.add(p[t.id[0]])
								.sub(p[M.h])
								.applyQuaternion(QB),
							M.heel[1],
						],
					]
				: []),
			...M.under,
		]);
	}
	// distance to the nearest laid piece, N: the way out
	laid(x, y, z) {
		let best = 9;
		this.what = 0;
		for (const q of this.S.f) {
			const L = q?.more;
			if (!L) continue;
			const m = q.m;
			const s = m[12];
			const dx = x - m[9];
			const dy = y - m[10];
			const dz = z - m[11];
			const X0 = (m[0] * dx + m[1] * dy + m[2] * dz) / s;
			const Y0 = (m[3] * dx + m[4] * dy + m[5] * dz) / s;
			const Z0 = (m[6] * dx + m[7] * dy + m[8] * dz) / s;
			for (let i = 0; i < L.length; i += 10) {
				const ex = L[i + 3] - L[i];
				const ey = L[i + 4] - L[i + 1];
				const ez = L[i + 5] - L[i + 2];
				const wx = X0 - L[i];
				const wy = Y0 - L[i + 1];
				const wz = Z0 - L[i + 2];
				const t = clamp((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1));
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
				let a = gx / (l || 1);
				let b = gy / (l || 1);
				let c = gz / (l || 1);
				if (up < 0 && d < 0.02) {
					d = up - sqrt(max(0, up * up - l * l + r * r));
					a = nx;
					b = ny;
					c = nz;
				}
				if (d * s < best) {
					best = d * s;
					this.what = 2;
					N[0] = m[0] * a + m[3] * b + m[6] * c;
					N[1] = m[1] * a + m[4] * b + m[7] * c;
					N[2] = m[2] * a + m[5] * b + m[8] * c;
				}
			}
		}
		return best;
	}

	out(M, base, rot, d, rounds, mask) {
		const soft = M.top && M.w > 0.3 ? -0.01 : GAP;
		const S = this.life.fp[M.u];
		let most = 0;
		let v = 0;
		for (let i = 0; i < (M.T && mask ? 14 : 4); i++) {
			for (let n = 0; n < rounds; n++) {
				v = 0;
				for (const { o, r } of M.P) {
					B.copy(o).applyQuaternion(rot).add(base).add(d);
					const e = this.at(B.x, B.y, B.z, mask);
					const p = (this.what === 2 ? soft : GAP) + r - e;
					if (p > 0 && this.what) {
						d.x += N[0] * p;
						d.y += N[1] * p;
						d.z += N[2] * p;
						v = max(v, p);
					}
				}
				if (M.T && mask)
					for (const [o, r] of M.T) {
						B.copy(o).applyQuaternion(rot).add(base).add(d);
						const p = GAP + r - this.laid(B.x, B.y, B.z);
						if (p > 0) {
							d.x += N[0] * p;
							d.y += N[1] * p;
							d.z += N[2] * p;
							v = max(v, p);
						}
					}
				most = max(most, v);
				if (v < 5e-4) break;
			}
			D.copy(base).add(d).sub(S);
			const l = D.length();
			if (l <= M.long) break;
			d.addScaledVector(D, (M.long - 0.002) / l - 1);
		}
		if (v > 0.004 && mask) this.out(M, base, rot, d, 2, 0);
		return most;
	}
	step(dt) {
		if (!this.on) return;
		const L = this.life;
		const U = L.U || {};
		const t = L.a ? L.a.time * 60 : 0;
		const caps = this.S.hands;
		const one = L.fresh;
		this.calm = 0.55 + 0.45 * smooth(0.15, 0.7, L.offT ?? 9);
		let n = 0;
		this.tick++;
		this.rope = this.S.f.some(q => q?.more);
		this.S.grow?.();
		L.fk();
		this.place();
		this.hq.copy(L.fq[this.hi]).invert();
		this.reach2 = ((this.head.far + 0.1) * this.hs + 0.16) ** 2;
		this.air = U.air || U.free || !!L.root;
		{
			const [l, r] = [this.side.L, this.side.R];
			B.copy(l.P[1].o).applyQuaternion(L.fq[l.h]).add(L.fp[l.h]);
			D.copy(r.P[1].o).applyQuaternion(L.fq[r.h]).add(L.fp[r.h]);
			this.pair = 1 - smooth(0.06, 0.13, B.distanceTo(D) / this.k);
		} // hands that lie in each other move together
		for (const s of ['L', 'R']) {
			const M = this.side[s];
			const W = U.touch?.[s];
			const G = L.hands[s];
			const raw = W ? W[min(W.length - 1, Math.round(t))] : 0;
			const held = G.k && G.k !== 'pocket' ? G.w : 0;
			const want = max(raw >= 2 ? raw - 2 : raw, held);
			if (want > 0.01) M.top = held > 0.5 ? HEADY.test(G.k) : raw >= 2;
			M.g = 1 - smooth(0.02, 0.8, max(G.pk || 0, G.k === 'pocket' ? G.w : 0));
			if (one) {
				M.w = want;
				for (const v of [M.d, M.dv, M.r, M.rv, M.poke, M.vel]) v.set(0, 0, 0);
				M.sw = M.swv = M.po = M.pov = 0;
				M.seen = false;
				for (const f of M.fing) f.c = f.v = f.deep = 0;
				const q = M.kids.map(i => L.human[i].quaternion.clone());
				for (let i = 0; i < 6; i++) {
					this.hand(M, 0.1, true);
					M.kids.forEach((i, j) => L.human[i].quaternion.copy(q[j]));
					this.chain(M);
				}
			} else M.w += (want - M.w) * (1 - exp(-dt * 12));
			this.hand(M, dt, one || (this.tick & 1) === (s === 'L' ? 1 : 0));
			// what hair and cloth have to give way to: the forearm, the palm, the fingers
			const p = L.fp;
			const put = (a, b, r) => {
				const o = n++ * 7;
				caps[o] = a.x;
				caps[o + 1] = a.y;
				caps[o + 2] = a.z;
				caps[o + 3] = b.x;
				caps[o + 4] = b.y;
				caps[o + 5] = b.z;
				caps[o + 6] = r;
			};
			put(p[M.l], p[M.h], M.R.fore[2]);
			B.copy(M.P[3].o).applyQuaternion(L.fq[M.h]).add(p[M.h]);
			put(p[M.h], B, M.R.palm * 1.15);
			for (const f of M.fing)
				if (!f.thumb) {
					B.copy(f.tip).applyQuaternion(L.fq[f.id[2]]).add(p[f.id[2]]);
					put(p[f.id[0]], B, f.r);
				}
			for (let j = 4; j < 10; j++)
				if (this.S.f[j] && (this.joint[j] === M.u || this.joint[j] === M.l || this.joint[j] === M.h))
					this.one(j);
		} // the second hand meets the first one where it is now
		this.av.root.updateWorldMatrix(true, false);
		const m = this.av.root.matrixWorld.elements;
		const k = hypot(m[0], m[1], m[2]);
		for (let c = 0; c < n * 7; c += 7) {
			for (let o = c; o < c + 6; o += 3) {
				const x = caps[o];
				const y = caps[o + 1];
				const z = caps[o + 2];
				caps[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
				caps[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
				caps[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
			}
			caps[c + 6] *= k;
		}
		this.S.handsN = n;
	}
	// one hand
	hand(M, dt, think) {
		const L = this.life;
		const { fp, fq } = L;
		const R = M.rot.copy(fq[M.h]);
		M.base.copy(fp[M.h]);
		M.e0.copy(fp[M.l]).sub(fp[M.u]);
		M.w0.copy(fp[M.h]).sub(fp[M.l]);
		B.copy(M.base).sub(fp[this.hi]);
		if (M.seen && !L.fresh)
			M.vel.lerp(D.copy(B).sub(M.at0).divideScalar(dt).clampLength(0, 3), 1 - exp(-dt * 30));
		else M.vel.set(0, 0, 0);
		M.at0.copy(B);
		M.seen = true;
		if (think) M.near = this.sense(M, R);
		if (!M.near && M.still) return;
		const f = L.fresh;
		C.copy(M.gd).add(M.poke).multiplyScalar(M.g);
		if (f) M.d.copy(C);
		else dampV(M.d, M.dv, C, 26 * this.calm, dt);
		C.copy(M.gr).multiplyScalar(M.g);
		if (f) M.r.copy(C);
		else dampV(M.r, M.rv, C, 20 * this.calm, dt);
		// it gets there on damped springs: nothing is ever forced, so nothing can jump
		spin(QC, M.r);
		C.copy(M.P[1].o).applyQuaternion(R);
		const g = M.base.clone().add(M.d).add(C);
		g.sub(C.applyQuaternion(QC));
		QC.multiply(R);
		const rot = QC.clone();
		if (g.distanceToSquared(M.base) > 1e-10 || M.r.lengthSq() > 1e-8 || abs(M.sw) > 1e-4) {
			this.bend(M, g, dt);
			L.setWorld(M.h, rot);
			this.chain(M);
		}
		this.elbow(M, rot, dt, think);
		this.curl(M, dt, think);
		M.still =
			M.d.lengthSq() < 1e-8 &&
			M.dv.lengthSq() < 1e-6 &&
			M.r.lengthSq() < 1e-6 &&
			abs(M.sw) < 1e-3 &&
			M.poke.lengthSq() < 1e-8 &&
			M.fing.every(f => abs(f.c) < 2e-3 && abs(f.v) < 0.02);
	}
	// where the hand has to go, from the clip's own pose a moment ahead: M.gd how far, M.gr how to turn
	sense(M, R) {
		const L = this.life;
		const { fp, fq } = L;
		const w = M.w;
		const d = M.gd.set(0, 0, 0);
		const rho = M.gr.set(0, 0, 0);
		const base = M.base.clone().addScaledVector(M.vel, AHEAD);
		const pc = M.P[1].o.clone().applyQuaternion(R);
		const palm = E.copy(base).add(pc).clone();
		const fore = D.copy(fp[M.l]).lerp(base, 0.45).clone();
		this.about(M, palm, fore);
		M.close = 9;
		const tip = f => B.copy(f.tip).applyQuaternion(fq[f.id[2]]).add(fp[f.id[2]]); // of the pose the clip gave
		{
			let near =
				this.at(palm.x, palm.y, palm.z, M.mask) < 0.06 || this.at(fore.x, fore.y, fore.z, M.mask) < 0.07;
			if (!near) {
				const f = M.fing[1] || M.fing[0];
				if (f) {
					tip(f).addScaledVector(M.vel, AHEAD);
					near = this.at(B.x, B.y, B.z, M.mask) < (w > 0.01 ? 0.08 : 0.012);
				}
			}
			if (!near) return false;
		}
		if (M.s === 'R' && this.pair > 0.01) d.copy(this.side.L.d).multiplyScalar(this.pair);
		M.long = (M.e0.length() + M.w0.length()) * 0.9985;
		if (this.ball(M, R)) {
			d.add(M.poke);
			if (w > 0.01) d.lerp(M.was || d, 0.8);
		}
		const hit = this.out(M, base, R, d, 3, M.mask);
		const rot = R.clone();
		const from = base.clone(); // from: the wrist once the hand has turned about its palm
		const feel = (i, mk) => {
			const { o, r } = M.P[i];
			B.copy(o).applyQuaternion(rot).add(from).add(d);
			return this.at(B.x, B.y, B.z, mk) - r;
		};
		let g = feel(1, M.top && w > 0.5 ? 0 : M.mask);
		M.close = g;
		if (this.what && (w > 0.01 || hit > 0.001)) {
			const n = [...N];
			const head = this.what === 1;
			const facing = F.set(0, 1, 0)
				.applyQuaternion(R)
				.dot(E.set(...n));
			const tilt = max(
				w * smooth(0.35, 0.75, facing) * (1 - smooth(0.035, 0.07, g)),
				0.55 * smooth(0, 0.015, hit),
			);
			if (tilt > 0.01) {
				const mk = head ? 0 : M.mask;
				const a = [0, 3, 2, 4].map(i => feel(i, mk));
				if (max(...a) < (head ? FEEL : this.far) - M.R.palm - 0.001) {
					E.set(-n[0], -n[1], -n[2]);
					X.set(M.sg, 0, 0).applyQuaternion(R).cross(E);
					Z.set(0, 0, 1).applyQuaternion(R).cross(E);
					if (X.lengthSq() > 0.02) rho.addScaledVector(X.normalize(), atan2(a[1] - a[0], M.len * 0.88));
					if (Z.lengthSq() > 0.02) rho.addScaledVector(Z.normalize(), atan2(a[2] - a[3], M.wide));
					rho.multiplyScalar(tilt).clampLength(0, 0.75);
					spin(QA, rho);
					rot.premultiply(QA);
					from.add(pc).sub(B.copy(pc).applyQuaternion(QA));
					this.out(M, from, rot, d, 2, M.mask);
				}
			}
			if (w > 0.01) {
				let q = 9;
				let wh = 0;
				const mk = M.top ? 0 : M.mask;
				const n1 = [0, 0, 0];
				const see = e => {
					if (e < q) {
						q = e;
						wh = this.what;
						n1[0] = N[0];
						n1[1] = N[1];
						n1[2] = N[2];
					}
				};
				for (let i = 0; i < 5; i++) see(feel(i, mk));
				QB.copy(R).invert();
				for (const f of M.fing) {
					tip(f).sub(M.base).applyQuaternion(QB).applyQuaternion(rot).add(from).add(d);
					see(this.at(B.x, B.y, B.z, mk) - f.r);
				}
				if (M.T && mk)
					for (const [o, r] of M.T) {
						B.copy(o).applyQuaternion(rot).add(from).add(d);
						see(this.laid(B.x, B.y, B.z) - r);
					}
				const lim = wh === 1 ? [0.045, 0.085] : [(this.far - M.R.palm) * 0.55, (this.far - M.R.palm) * 0.97];
				if (wh && q > GAP) {
					E.set(...n1);
					d.addScaledVector(E, -(q - GAP) * w * (1 - smooth(lim[0], lim[1], q)));
					this.out(M, from, rot, d, 2, M.mask);
				}
			}
		}
		M.close = feel(1, M.mask);
		M.was = M.T ? (M.was || new V()).copy(d) : null;
		if (M.T) d.sub(M.poke);
		return true;
	}
	chain(M) {
		const { human: b, fp, fq, par } = this.life;
		for (const i of M.kids) {
			const p = par[i];
			fp[i].copy(b[i].position).applyQuaternion(fq[p]).add(fp[p]);
			fq[i].multiplyQuaternions(fq[p], b[i].quaternion);
		}
	}

	bend(M, g, dt) {
		const L = this.life;
		const { fp, fq } = L;
		const S = fp[M.u];
		const e0 = M.e0.clone();
		const w0 = M.w0.clone();
		const a1 = e0.length();
		const a2 = w0.length();
		const dir = g.sub(S);
		const l = clamp(dir.length(), abs(a1 - a2) + 0.01, (a1 + a2) * 0.9985);
		dir.normalize();
		const was = E.copy(e0).add(w0).normalize().clone();
		const pole = e0.clone().addScaledVector(was, -e0.dot(was));
		if (pole.lengthSq() < 1e-6) pole.set(0, -0.3, -1).addScaledVector(was, 0.3 * was.y + was.z);
		pole.normalize().applyQuaternion(QA.setFromUnitVectors(was, dir)); // carried along with the turn of the arm: always there, never tips over
		D.copy(e0).addScaledVector(dir, -e0.dot(dir));
		{
			const c0 = smooth(0.35, 0.7, D.length() / a1);
			const to = c0 > 0 ? atan2(F.copy(pole).cross(D).dot(dir), pole.dot(D)) * c0 : 0;
			if (this.life.fresh) M.po = to;
			else [M.po, M.pov] = damp(M.po, M.pov, to, 14 * this.calm, dt);
			pole.applyQuaternion(QA.setFromAxisAngle(dir, M.po));
		} // and from there to the closest place to the old one, wherever that is clear
		const c = clamp((a1 * a1 + l * l - a2 * a2) / (2 * a1 * l), -1, 1);
		const e1 = dir
			.clone()
			.multiplyScalar(c)
			.addScaledVector(pole, sqrt(1 - c * c));
		const w1 = dir.multiplyScalar(l).addScaledVector(e1, -a1).normalize();
		QB.copy(fq[M.u]);
		QA.setFromUnitVectors(e0.normalize(), e1).multiply(QB);
		QB.copy(fq[M.l]);
		L.setWorld(M.u, QA);
		QA.setFromUnitVectors(w0.normalize(), w1).multiply(QB);
		L.setWorld(M.l, QA);
	}

	elbow(M, rot, dt, think) {
		const L = this.life;
		const { fp, fq } = L;
		const S = fp[M.u];
		const ax = X.copy(fp[M.h]).sub(S);
		const near = smooth(0.1, 0.24, ax.length() / this.k);
		if (ax.lengthSq() < 1e-6) return;
		ax.normalize();
		if (think) {
			M.gt = 0;
			if (M.near)
				for (let n = 0; n < 2; n++) {
					let v = 0;
					let a = 0;
					C.copy(fp[M.l]).sub(S).applyQuaternion(QA.setFromAxisAngle(ax, M.gt)).add(S);
					for (let j = 0; j < 3; j++) {
						B.copy(C).lerp(fp[M.h], 0.12 + j * 0.3);
						const q = M.R.fore[j] * 0.72 - this.at(B.x, B.y, B.z, M.mask);
						if (q > 0 && q > v && this.what) {
							F.copy(ax).cross(E.copy(B).sub(S));
							const k = F.x * N[0] + F.y * N[1] + F.z * N[2];
							if (abs(k) > 0.006) {
								v = q;
								a = clamp(q / k, -0.3, 0.3);
							}
						}
					}
					if (!v) break;
					M.gt = clamp(M.gt + a, -SWING, SWING);
				}
		}
		const to = M.gt * near * M.g;
		if (L.fresh) M.sw = to;
		else [M.sw, M.swv] = damp(M.sw, M.swv, to, 13 * this.calm, dt);
		const s = M.sw * near;
		if (abs(s) < 1e-4) return;
		QB.setFromAxisAngle(ax, s);
		QA.copy(QB).multiply(fq[M.u]);
		C.set(0, 0, 0);
		const l = QB.multiply(fq[M.l]).clone();
		L.setWorld(M.u, QA);
		L.setWorld(M.l, l);
		L.setWorld(M.h, rot);
		this.chain(M);
	}
	// each finger opens until it is outside; on a touch it also closes until it lies on the surface
	curl(M, dt, think) {
		const L = this.life;
		const { fp, fq, human, par } = L;
		const back = exp(-dt * 20);
		const search = M.near && (M.close < 0.03 || M.w > 0.01);
		let rest = 0;
		let any = false;
		for (const f of M.fing) if (search || abs(f.c) > 1e-4 || abs(f.v) > 1e-3) any = true;
		if (!any) {
			M.poke.multiplyScalar(exp(-dt * 12));
			return;
		}
		for (const f of M.fing) {
			const [a, b, c] = f.id;
			const q0 = f.q0;
			for (let j = 0; j < 3; j++) q0[j].copy(human[f.id[j]].quaternion);
			const set = x => {
				for (let j = 0; j < 3; j++) {
					const i = f.id[j];
					const p = par[i];
					human[i].quaternion.copy(q0[j]).multiply(QA.setFromAxisAngle(f.axis, -M.sg * x * f.share[j]));
					fp[i].copy(human[i].position).applyQuaternion(fq[p]).add(fp[p]);
					fq[i].multiplyQuaternions(fq[p], human[i].quaternion);
				}
			};
			if (think) {
				let x = f.c * back;
				let last = 9;
				let ox = 0;
				let oy = 0;
				let oz = 0;
				if (search) {
					if (abs(x) > 1e-4) set(x);
					for (let n = 0; n < 3; n++) {
						let best = 9;
						let slope = 0;
						let wh = 0;
						B.copy(f.tip).applyQuaternion(fq[c]).add(fp[c]);
						for (let j = 0; j < 3; j++) {
							const p = j === 0 ? B : j === 1 ? fp[c] : fp[b];
							const e = this.at(p.x, p.y, p.z, M.mask) - f.r;
							if (j === 0 && e > 0.05) break;
							if (e < best) {
								best = e;
								wh = this.what;
								ox = N[0];
								oy = N[1];
								oz = N[2];
								slope = 0;
								for (let m = 0; m < 3 - j; m++) {
									const i = f.id[m];
									E.copy(f.axis)
										.applyQuaternion(fq[i])
										.multiplyScalar(-M.sg * f.share[m]);
									F.copy(p).sub(fp[i]);
									E.cross(F);
									slope += E.x * ox + E.y * oy + E.z * oz;
								}
							}
						}
						last = wh ? best : 9;
						if (!wh) break;
						const pull =
							best > GAP ? M.w * (f.thumb ? 0.5 : 1) * (1 - smooth(this.far * 0.5, this.far * 0.8, best)) : 1;
						if (abs(best - GAP) < 1e-3 || pull < 0.01 || abs(slope) < 0.008) break;
						const y = clamp(
							x + clamp((GAP - best) / slope, -0.35, 0.35) * pull * (best > GAP ? 0.5 : 1),
							-0.55,
							0.75,
						);
						if (abs(y - x) < 2e-3) break;
						x = y;
						set(x);
					}
					if (last < -0.003 && -last > rest) {
						rest = -last;
						Z.set(ox, oy, oz);
					}
				}
				if (last < -0.02) {
					f.deep = min(1, f.deep + dt * 12);
					x *= 1 - f.deep;
				} else f.deep = max(0, f.deep - dt * 12);
				f.g = x;
			}
			const to = f.g * M.g;
			if (L.fresh) f.c = to;
			else [f.c, f.v] = damp(f.c, f.v, to, 24, dt);
			set(abs(f.c) > 1e-4 ? f.c : 0);
		}
		if (think) {
			if (rest) M.poke.addScaledVector(Z, rest * min(1, dt * 24)).clampLength(0, 0.06);
			else M.poke.multiplyScalar(exp(-dt * (M.near && M.w > 0.5 ? 3 : 24)));
		}
	} // tips that no finger can take out (a fist at a cheek): the hand backs off
}

function girth(av, s, jh, jl, fing) {
	const k = av.J[H('C_Head')][1] / 1.4;
	const palm = [];
	const sole = [];
	const ball = [];
	const fore = [[], [], []];
	const F1 = fing.map(() => []);
	const hand = H(s + '_Hand');
	const low = H(s + '_LowerArm');
	const ax = jh.clone().sub(jl);
	const al = ax.length();
	const sg = s === 'L' ? 1 : -1;
	const len = abs(av.J[H(s + '_Middle1')][0] - jh.x);
	ax.normalize();
	const names = av.skel.bones.map(b => b.name);
	const fid = new Map();
	fing.forEach((f, i) => f.id.forEach((b, j) => fid.set(H(`${s}_${FINGERS[i]}${j + 1}`), [i, j])));
	for (const p of av.list) {
		if (
			p.kind === 'hair' ||
			p.kind === 'flat' ||
			p.space === 'free' ||
			/^(cape|tail|wings)/.test(p.key) ||
			!p.idx?.length
		)
			continue;
		const on = names.map(n => (n === hand ? 1 : n === low ? 2 : fid.has(n) ? 3 : 0));
		const used = new Uint8Array(p.n);
		for (const i of p.idx) used[i] = 1;
		for (let v = 0; v < p.n; v++) {
			if (!used[v]) continue;
			let b = -1;
			let m = 0.5;
			for (let e = v * 4; e < v * 4 + 4; e++)
				if (p.sw[e] > m && on[p.si[e]]) {
					b = p.si[e];
					m = p.sw[e];
				}
			if (b < 0) continue;
			const x = p.pos[v * 3];
			const y = p.pos[v * 3 + 1];
			const z = p.pos[v * 3 + 2];
			if (on[b] === 1) {
				ball.push([x - jh.x, y - jh.y, z - jh.z]);
				const t = ((x - jh.x) * sg) / len;
				if (t > 0.3 && t < 0.95 && abs(z - jh.z) < 0.03 * k) {
					palm.push(abs(y - jh.y));
					sole.push(jh.y - y);
				}
			} else if (on[b] === 2) {
				A.set(x, y, z).sub(jl);
				const t = A.dot(ax) / al;
				const j = t < 0.3 ? 0 : t < 0.6 ? 1 : 2;
				if (t > 0 && t < 0.95) fore[j].push(A.addScaledVector(ax, -t * al).length());
			} else {
				const [i, j] = fid.get(names[b]);
				const J = av.J[names[b]];
				if (j === 2) F1[i].push(hypot(y - J[1], z - J[2]));
				if (j === 0 && fing[i].thumb) ball.push([x - jh.x, y - jh.y, z - jh.z]);
			}
		}
	}
	const at = (l, q, d) => (l.length < 4 ? d : l.sort((a, b) => a - b)[floor((l.length - 1) * q)]);
	fing.forEach((f, i) => {
		f.r = clamp(at(F1[i], 0.9, 0.0075 * k), 0.0055 * k, 0.016 * k);
	});
	const lim = v => min(v, 0.055 * k);
	ball.sort((a, b) => a[1] - b[1]);
	const few = ball.slice(0, max(3, ceil(ball.length * 0.03)));
	const heel = ball.length > 20 ? [0, 1, 2].map(e => few.reduce((a, q) => a + q[e], 0) / few.length) : null;
	return {
		heel,
		low: clamp(at(sole, 0.97, 0.018 * k), 0.008 * k, 0.035 * k),
		palm: clamp(at(palm, 0.75, 0.012 * k), 0.008 * k, 0.03 * k),
		fore: [
			lim(at(fore[0], 0.8, 0.036 * k)),
			lim(at(fore[1], 0.8, 0.031 * k)),
			lim(at(fore[2], 0.8, 0.024 * k)),
		],
	};
}
