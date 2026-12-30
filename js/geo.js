// Geometry toolkit: every body part, garment and prop is built from these few shapes
import * as THREE from 'three';

export const { sin, cos, abs, min, max, PI, sqrt, sign, pow, exp, floor } = Math;
export const TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
	x = clamp((x - a) / (b - a));
	return x * x * (3 - 2 * x);
};
export const bump = (x, c, w) => {
	const d = (x - c) / w;
	return exp(-d * d);
};
export const spow = (x, e) => sign(x) * pow(abs(x), e);
export const rng = seed => () => {
	seed |= 0;
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Smooth curve through [t, value] stops, without overshoot
export function prof(st) {
	const n = st.length;
	const d = [];
	const m = [];
	for (let i = 0; i < n - 1; i++) d.push((st[i + 1][1] - st[i][1]) / (st[i + 1][0] - st[i][0] || 1e-6));
	for (let i = 0; i < n; i++)
		m.push(
			i === 0
				? d[0]
				: i === n - 1
					? d[n - 2]
					: d[i - 1] * d[i] <= 0
						? 0
						: (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]),
		);
	return t => {
		if (t <= st[0][0]) return st[0][1];
		if (t >= st[n - 1][0]) return st[n - 1][1];
		let i = 0;
		while (t > st[i + 1][0]) i++;
		const h = st[i + 1][0] - st[i][0];
		const s = (t - st[i][0]) / h;
		const s2 = s * s;
		const s3 = s2 * s;
		return (
			(2 * s3 - 3 * s2 + 1) * st[i][1] +
			(s3 - 2 * s2 + s) * h * m[i] +
			(-2 * s3 + 3 * s2) * st[i + 1][1] +
			(s3 - s2) * h * m[i + 1]
		);
	};
}

// Colours are linear [r,g,b]
export const TILE = {
	skin: 1,
	fabric: 1.05,
	leather: 0.8,
	hair: 1,
	metal: 0.6,
	fur: 0.5,
	wood: 0.5,
	solid: 1,
	glow: 1,
	glass: 1,
	cloth: 1,
};
const T = new THREE.Color();
const hsl = {};
const memo = new Map();
export const rgb = h => shade(h, 0);
export function shade(hex, k) {
	if (k < 0 ? k > -0.3 : k < 0.2) k *= 0.3; // small painted steps stay subtle: the ink line does that job
	if (Array.isArray(hex)) return k ? mix(hex, k < 0 ? [0.02, 0.01, 0.05] : [1, 1, 0.9], abs(k)) : hex;
	const key = hex + k;
	let r = memo.get(key);
	if (r) return r;
	T.set(hex);
	T.getHSL(hsl, THREE.SRGBColorSpace);
	let { h, s, l } = hsl;
	if (k) {
		const goal = k < 0 ? 0.74 : 0.13;
		let dh = goal - h;
		if (dh > 0.5) dh -= 1;
		if (dh < -0.5) dh += 1;
		if (s > 0.04) h = (h + dh * min(0.32, abs(k) * 0.34) + 1) % 1;
		if (k < 0) {
			l *= 1 + k * 0.85;
			s = s < 0.04 ? s + 0.05 * -k : min(1, s * (1 - k * 0.15));
		} else l += (1 - l) * k * 0.7;
	}
	T.setHSL(h, s, l, THREE.SRGBColorSpace);
	r = [T.r, T.g, T.b];
	if (memo.size > 6000) memo.clear();
	memo.set(key, r);
	return r;
}
export const mix = (a, b, t) => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t,
];
export const FLAT = { k: 0.16 }; // drawn colour is flat: painted gradients are kept to a hint
export const ramp = (hex, a = 0.1, b = -0.3) => {
	const A = shade(hex, a * FLAT.k);
	const B = shade(hex, b * FLAT.k);
	return (u, v) => mix(A, B, v);
};
export const ramp2 = (h1, h2, p = 1) => {
	const A = rgb(h1);
	const B = rgb(h2);
	return (u, v) => mix(A, B, pow(clamp(v), p));
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const vec = a => V(a[0], a[1], a[2]);
export function mat(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
	const S = Array.isArray(s) ? V(...s) : V(s, s, s);
	return new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), S);
}

// House style: forms are cut from a few flat planes with crisp edges, not blown up like balloons
export const FORM = { on: true, crease: 0.5 };
export const SMOOTH = new Set(['skin', 'hair', 'fur', 'head']);
const even = n => Math.max(4, Math.round(n / 2) * 2);
export const qu = n =>
	!FORM.on ? n : n <= 6 ? n : n <= 12 ? 8 : n <= 20 ? 12 : n <= 60 ? Math.min(28, even(n * 0.7)) : n; // sides
export const qv = n => (!FORM.on ? n : n <= 3 ? n : Math.max(3, Math.min(20, Math.round(n * 0.7)))); // steps

export class Builder {
	constructor() {
		this.b = {};
		this.k = 'solid';
		this.m = null;
		this.st = [];
		this.w = () => [0, 1];
		this.side = 0;
	}
	buf(k = this.k) {
		return (this.b[k] ||= { pos: [], nor: [], on: [], col: [], uv: [], si: [], sw: [], idx: [] });
	}
	use(k, fn) {
		const o = this.k;
		this.k = k;
		fn();
		this.k = o;
		return this;
	}
	in(m, fn) {
		this.st.push(this.m);
		this.m = this.m ? this.m.clone().multiply(m) : m;
		fn();
		this.m = this.st.pop();
		return this;
	}
	skin(w, fn) {
		const o = this.w;
		this.w = w;
		fn();
		this.w = o;
		return this;
	}

	// Smooth surface from fn(u,v) -> [x,y,z]
	grid(fn, nu, nv, o = {}) {
		const soft = o.soft ?? SMOOTH.has(o.mat || this.k);
		if (!o.raw) {
			nu = soft ? Math.min(nu, Math.max(6, even(nu * 0.62))) : qu(nu);
			nv = soft ? Math.max(3, Math.round(nv * 0.7)) : qv(nv);
		}
		const B = this.buf(o.mat || this.k);
		const open = o.open;
		const W = nu + 1;
		const N = W * (nv + 1);
		const P = new Float32Array(N * 3);
		const n = new Float32Array(N * 3);
		const base = B.pos.length / 3;
		const e = this.m && this.m.elements;
		const w = o.w || this.w;
		const col = o.col;
		const isF = typeof col === 'function';
		const flat = isF ? null : Array.isArray(col) ? col : rgb(col || '#ffffff');
		let cx = 0;
		let cy = 0;
		let cz = 0;
		for (let j = 0, i3 = 0; j <= nv; j++)
			for (let i = 0; i <= nu; i++, i3 += 3) {
				let p = fn(!open && i === nu ? 0 : i / nu, j / nv);
				if (this.warp) p = this.warp(p);
				let [x, y, z] = p;
				if (e) {
					const X = e[0] * x + e[4] * y + e[8] * z + e[12];
					const Y = e[1] * x + e[5] * y + e[9] * z + e[13];
					z = e[2] * x + e[6] * y + e[10] * z + e[14];
					x = X;
					y = Y;
				}
				P[i3] = x;
				P[i3 + 1] = y;
				P[i3 + 2] = z;
				cx += x;
				cy += y;
				cz += z;
			}
		cx /= N;
		cy /= N;
		cz /= N;
		let vol = 0;
		const tri = [];
		const add = (a, b, c) => {
			a *= 3;
			b *= 3;
			c *= 3;
			const ax = P[b] - P[a];
			const ay = P[b + 1] - P[a + 1];
			const az = P[b + 2] - P[a + 2];
			const bx = P[c] - P[a];
			const by = P[c + 1] - P[a + 1];
			const bz = P[c + 2] - P[a + 2];
			const x = ay * bz - az * by;
			const y = az * bx - ax * bz;
			const z = ax * by - ay * bx;
			if (x * x + y * y + z * z < 1e-16) return;
			vol += x * (P[a] - cx) + y * (P[a + 1] - cy) + z * (P[a + 2] - cz);
			for (const q of [a, b, c]) {
				n[q] += x;
				n[q + 1] += y;
				n[q + 2] += z;
			}
			tri.push(a / 3, b / 3, c / 3);
		};
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = j * W + i;
				const b = a + 1;
				const c = a + W;
				const d = c + 1;
				add(a, b, d);
				add(a, d, c);
			}
		if (!open)
			for (let j = 0; j <= nv; j++) {
				const a = j * W * 3;
				const b = a + nu * 3;
				for (let q = 0; q < 3; q++) n[a + q] = n[b + q] = n[a + q] + n[b + q];
			}
		for (const j of [0, nv]) {
			// poles share one normal
			const a = j * W * 3;
			let same = true;
			for (let i = 1; i < nu && same; i++)
				same =
					abs(P[a + i * 3] - P[a]) + abs(P[a + i * 3 + 1] - P[a + 1]) + abs(P[a + i * 3 + 2] - P[a + 2]) <
					1e-5;
			if (same) {
				let x = 0;
				let y = 0;
				let z = 0;
				for (let i = 0; i < W; i++) {
					x += n[a + i * 3];
					y += n[a + i * 3 + 1];
					z += n[a + i * 3 + 2];
				}
				for (let i = 0; i < W; i++) {
					n[a + i * 3] = x;
					n[a + i * 3 + 1] = y;
					n[a + i * 3 + 2] = z;
				}
			}
		}
		const flip = o.flip !== undefined ? o.flip : vol < 0;
		const s = flip ? -1 : 1;
		// Texture scale follows the real size of the surface; narrow pieces mirror across so no seam shows
		const dist = (a, b) => Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
		const tl = TILE[o.mat || this.k] || 1;
		const jm = nv >> 1;
		let cu = 0;
		let lv = 0;
		for (let i = 0; i < nu; i++) cu += dist((jm * W + i) * 3, (jm * W + i + 1) * 3);
		for (const im of [0, nu >> 2, nu >> 1]) {
			let q = 0;
			for (let j = 0; j < nv; j++) q += dist((j * W + im) * 3, ((j + 1) * W + im) * 3);
			lv = max(lv, q);
		}
		const ru = cu / tl;
		const mir = !open && ru < 1.6;
		const nr = Math.max(1, Math.round(ru));
		const rv = lv / tl;
		const u0 = ((this.seq = (this.seq || 0) + 1) * 0.618) % 1;
		const v0 = (this.seq * 0.381) % 1;
		const swap = o.grain === 'u';
		const put = (i, j, x, y, z) => {
			const k = j * W + i;
			const q = k * 3;
			const l = sqrt(n[q] ** 2 + n[q + 1] ** 2 + n[q + 2] ** 2) * s || 1;
			const u = i / nu;
			const v = j / nv;
			const m = sqrt(x * x + y * y + z * z) || 1;
			B.pos.push(P[q], P[q + 1], P[q + 2]);
			{
				let X = x / m;
				let Y = y / m;
				let Z = z / m;
				const h = this.nb;
				if (h) {
					const a = P[q] - h.c[0];
					const b = P[q + 1] - h.c[1];
					const c = P[q + 2] - h.c[2];
					const d = sqrt(a * a + b * b + c * c) || 1;
					X = lerp(X, a / d, h.k);
					Y = lerp(Y, b / d, h.k);
					Z = lerp(Z, c / d, h.k);
					const e = sqrt(X * X + Y * Y + Z * Z) || 1;
					X /= e;
					Y /= e;
					Z /= e;
				}
				B.nor.push(X, Y, Z);
			}
			B.on.push(n[q] / l, n[q + 1] / l, n[q + 2] / l);
			const c = isF ? col(u, v, P[q], P[q + 1], P[q + 2]) : flat;
			B.col.push(c[0], c[1], c[2]);
			if (o.uv) {
				const t = o.uv(u, v);
				B.uv.push(t[0], t[1]);
			} else {
				const a = u0 + (open ? u * ru : mir ? (1 - abs(2 * u - 1)) * ru * 0.5 : u * nr);
				const c = v0 + v * rv;
				swap ? B.uv.push(c, a) : B.uv.push(a, c);
			}
			this.weigh(B, w, P[q], P[q + 1], P[q + 2]);
		};
		if (!FORM.on || soft) {
			for (let j = 0, k = 0; j <= nv; j++)
				for (let i = 0; i <= nu; i++, k++) {
					const q = k * 3;
					put(i, j, n[q] * s, n[q + 1] * s, n[q + 2] * s);
				}
			for (let i = 0; i < tri.length; i += 3)
				flip
					? B.idx.push(base + tri[i], base + tri[i + 2], base + tri[i + 1])
					: B.idx.push(base + tri[i], base + tri[i + 1], base + tri[i + 2]);
			return this;
		}

		const F = new Float32Array(nu * nv * 4);
		const f3 = (a, b, c) => {
			a *= 3;
			b *= 3;
			c *= 3;
			const ax = P[b] - P[a];
			const ay = P[b + 1] - P[a + 1];
			const az = P[b + 2] - P[a + 2];
			const bx = P[c] - P[a];
			const by = P[c + 1] - P[a + 1];
			const bz = P[c + 2] - P[a + 2];
			return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
		};
		for (let j = 0, q = 0; j < nv; j++)
			for (let i = 0; i < nu; i++, q += 4) {
				const k = j * W + i;
				const A = f3(k, k + 1, k + W + 1);
				const C = f3(k, k + W + 1, k + W);
				const x = (A[0] + C[0]) * s;
				const y = (A[1] + C[1]) * s;
				const z = (A[2] + C[2]) * s;
				F[q] = x;
				F[q + 1] = y;
				F[q + 2] = z;
				F[q + 3] = sqrt(x * x + y * y + z * z);
			}
		const cr = o.crease ?? FORM.crease;
		const pole = j => {
			const a = j * W * 3;
			return (
				abs(P[a] - P[a + 3 * (nu >> 1)]) +
					abs(P[a + 1] - P[a + 1 + 3 * (nu >> 1)]) +
					abs(P[a + 2] - P[a + 2 + 3 * (nu >> 1)]) <
				1e-5
			);
		};
		const p0 = pole(0);
		const p1 = pole(nv);
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const me = (j * nu + i) * 4;
				const L = F[me + 3];
				if (L < 1e-12) continue;
				const at = B.pos.length / 3;
				for (const [di, dj] of [
					[0, 0],
					[1, 0],
					[1, 1],
					[0, 1],
				]) {
					const vi = i + di;
					const vj = j + dj;
					let x = 0;
					let y = 0;
					let z = 0;
					const add = (a, b) => {
						if (b < 0 || b >= nv) return;
						if (open) {
							if (a < 0 || a >= nu) return;
						} else a = (a + nu) % nu;
						const q = (b * nu + a) * 4;
						const l = F[q + 3];
						if (l < 1e-12) return;
						if ((F[q] * F[me] + F[q + 1] * F[me + 1] + F[q + 2] * F[me + 2]) / (l * L) < cr) return;
						x += F[q];
						y += F[q + 1];
						z += F[q + 2];
					};
					if ((vj === 0 && p0) || (vj === nv && p1)) for (let a = 0; a < nu; a++) add(a, vj ? nv - 1 : 0);
					else for (const a of [vi - 1, vi]) for (const b of [vj - 1, vj]) add(a, b);
					put(vi, vj, x, y, z);
				}
				flip
					? B.idx.push(at, at + 2, at + 1, at, at + 3, at + 2)
					: B.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
			}
		return this;
	}
	weigh(B, w, x, y, z) {
		const r = w(x, y, z, this.side);
		let s = 0;
		for (let i = 0; i < 8; i += 2) s += r[i + 1] || 0;
		for (let i = 0; i < 8; i += 2) {
			B.si.push(r[i + 1] ? r[i] : 0);
			B.sw.push((r[i + 1] || 0) / s);
		}
	}

	// Rounded box / ellipsoid. e1,e2: 1 = round, .4 = boxy
	blob(c, r, o = {}) {
		if (!Array.isArray(r)) r = [r, r, r];
		const e1 = o.e1 ?? o.e ?? 1;
		const e2 = o.e2 ?? o.e ?? 1;
		const f = o.f;
		return this.grid(
			(u, v) => {
				const t = TAU * u;
				const p = PI * (v - 0.5);
				const a = spow(cos(p), e1);
				let x = r[0] * a * spow(sin(t), e2);
				let y = r[1] * spow(sin(p), e1);
				let z = r[2] * a * spow(cos(t), e2);
				if (f) [x, y, z] = f(x, y, z, u, v);
				return [c[0] + x, c[1] + y, c[2] + z];
			},
			o.nu || 20,
			o.nv || 14,
			{ ...o, col: o.col },
		);
	}

	// Swept tube along points
	tube(pts, r, o = {}) {
		const P = pts.map(vec);
		const c =
			P.length > 2 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : new THREE.LineCurve3(P[0], P[1]);
		const R = asF(r);
		const Rb = o.rb === undefined ? R : asF(o.rb);
		const sf = o.soft ?? SMOOTH.has(o.mat || this.k);
		const nv = o.f || sf ? o.nv || max(6, pts.length * 4) : qv(o.nv || max(6, pts.length * 4));
		const nu = sf ? even((o.nu || 10) * 0.8) : qu(o.nu || 10);
		const e = o.e ?? 1;
		const tw = o.twist || 0;
		const fr = [];
		const H = o.hint;
		const h = V(0, 0, 1);
		let last = null;
		for (let j = 0; j <= nv; j++) {
			const t = j / nv;
			const p = c.getPoint(t);
			const T = c.getTangent(t).normalize();
			if (H) h.set(...(typeof H === 'function' ? H(p, t) : H));
			else if (last) h.copy(last);
			else h.set(abs(T.y) > 0.9 ? 0 : 0, abs(T.y) > 0.9 ? 0 : 1, abs(T.y) > 0.9 ? 1 : 0);
			h.addScaledVector(T, -h.dot(T));
			if (h.lengthSq() < 1e-6) h.set(T.y, T.z, T.x).addScaledVector(T, -(T.y * T.x + T.z * T.y + T.x * T.z));
			const N = h.clone().normalize();
			const S = V(0, 0, 0).crossVectors(N, T);
			last = N;
			fr.push([p, S, N]);
		}
		const capA = R(0) > 1e-4 && o.cap !== false;
		const capB = R(1) > 1e-4 && o.cap !== false;
		const rows = nv + (capA ? 1 : 0) + (capB ? 1 : 0);
		const vv = j => clamp((j - (capA ? 1 : 0)) / nv);
		const col = o.col;
		const uv = o.uv;
		return this.grid(
			(u, v) => {
				const j = Math.round(v * rows);
				const t = vv(j);
				const [p, S, N] = fr[Math.round(t * nv)];
				const z = (capA && j === 0) || (capB && j === rows) ? 0 : 1;
				const a = TAU * (u + tw * t);
				const k = o.f ? o.f(u, t) : 1;
				const x = R(t) * z * k * spow(sin(a), e);
				const y = Rb(t) * z * k * spow(cos(a), e);
				return [p.x + S.x * x + N.x * y, p.y + S.y * x + N.y * y, p.z + S.z * x + N.z * y];
			},
			nu,
			rows,
			{
				...o,
				raw: 1,
				col: typeof col === 'function' ? (u, v, x, y, z) => col(u, vv(Math.round(v * rows)), x, y, z) : col,
				uv: uv && ((u, v) => uv(u, vv(Math.round(v * rows)))),
			},
		);
	}

	// Sheet with thickness: capes, coats, leaves, flaps
	shell(fn, nu, nv, th, o = {}) {
		if (!o.raw && !(o.soft ?? SMOOTH.has(o.mat || this.k))) {
			nu = nu > 60 ? nu : qu(nu);
			nv = qv(nv);
		}
		o = { ...o, raw: 1 };
		const t = asF2(th);
		const F = (u, v) => {
			const p = fn(u, v);
			const h = 0.004;
			const a = fn(min(1, u + h), v);
			const b = fn(max(0, u - h), v);
			const c = fn(u, min(1, v + h));
			const d = fn(u, max(0, v - h));
			const ux = a[0] - b[0];
			const uy = a[1] - b[1];
			const uz = a[2] - b[2];
			const vx = c[0] - d[0];
			const vy = c[1] - d[1];
			const vz = c[2] - d[2];
			const x = uy * vz - uz * vy;
			const y = uz * vx - ux * vz;
			const z = ux * vy - uy * vx;
			const l = sqrt(x * x + y * y + z * z) || 1;
			return [p, x / l, y / l, z / l];
		};
		if (o.wrap) {
			// closed all the way round: outside, over the hem, then back up the inside
			const N = 2 * nv + 4;
			const row = v => {
				const j = Math.round(v * N);
				return j <= nv + 2
					? [clamp((j - 1) / nv), 1, j === 0 || j === nv + 2 ? 0 : 1]
					: [clamp(1 - (j - nv - 3) / nv), -1, j === N ? 0 : 1];
			};
			const G = (u, v) => {
				const p = fn(u, v);
				const h = 0.004;
				const a = fn((u + h) % 1, v);
				const b = fn((u - h + 1) % 1, v);
				const c = fn(u, min(1, v + h));
				const d = fn(u, max(0, v - h));
				const ux = a[0] - b[0];
				const uy = a[1] - b[1];
				const uz = a[2] - b[2];
				const vx = c[0] - d[0];
				const vy = c[1] - d[1];
				const vz = c[2] - d[2];
				const x = uy * vz - uz * vy;
				const y = uz * vx - ux * vz;
				const z = ux * vy - uy * vx;
				const l = sqrt(x * x + y * y + z * z) || 1;
				return [p, x / l, y / l, z / l];
			};
			return this.grid(
				(u, v) => {
					const [a, s, k] = row(v);
					const [p, x, y, z] = G(u, a);
					const h = t(u, a) * 0.5 * s * k;
					return [p[0] + x * h, p[1] + y * h, p[2] + z * h];
				},
				nu,
				N,
				{
					...o,
					col:
						typeof o.col === 'function'
							? (u, v, x, y, z) => {
									const [a, s] = row(v);
									return o.col(u, a, x, y, z, s < 0);
								}
							: o.col,
					uv: o.uv && ((u, v) => o.uv(u, row(v)[0])),
				},
			);
		}
		const U = 2 * nu + 2;
		const R = nv + 2;
		const map = (u, v) => {
			const i = Math.round(u * U) % U;
			const j = Math.round(v * R);
			const front = i <= nu;
			return [
				front ? i / nu : 1 - (i - nu - 1) / nu,
				clamp((j - 1) / nv),
				front ? 1 : -1,
				j === 0 || j === R ? 0 : 1,
			];
		};
		const col = o.col;
		const uv = o.uv;
		return this.grid(
			(u, v) => {
				const [a, b, s, k] = map(u, v);
				const [p, x, y, z] = F(a, b);
				const h = t(a, b) * 0.5 * s * k;
				return [p[0] + x * h, p[1] + y * h, p[2] + z * h];
			},
			U,
			R,
			{
				...o,
				col:
					typeof col === 'function'
						? (u, v, x, y, z) => {
								const [a, b, s] = map(u, v);
								return col(a, b, x, y, z, s < 0);
							}
						: col,
				uv:
					uv &&
					((u, v) => {
						const [a, b] = map(u, v);
						return uv(a, b);
					}),
			},
		);
	}

	// Spun profile of [radius, y] points
	lathe(pts, o = {}) {
		const n = pts.length - 1;
		if (o.smooth) {
			const a = prof(pts.map((p, i) => [i / n, p[0]]));
			const b = prof(pts.map((p, i) => [i / n, p[1]]));
			const k = o.f;
			return this.grid(
				(u, v) => {
					const t = TAU * u;
					const r = a(v) * (k ? k(u, v) : 1);
					return [r * sin(t), b(v), r * cos(t)];
				},
				o.nu || 24,
				o.nv || n * 4,
				o,
			);
		}
		return this.grid(
			(u, v) => {
				const p = pts[Math.round(v * n)];
				const t = TAU * u;
				return [p[0] * sin(t), p[1], p[0] * cos(t)];
			},
			o.nu || 24,
			n,
			o,
		);
	}

	// Flat-shaded faces, for crystals, blades and leaves
	poly(vs, faces, o = {}) {
		const B = this.buf(o.mat || this.k);
		const w = o.w || this.w;
		const e = this.m;
		const p = vs.map(v => {
			const q = vec(this.warp ? this.warp(v) : v);
			return e ? q.applyMatrix4(e) : q;
		});
		const cen = V(0, 0, 0);
		p.forEach(v => cen.add(v));
		cen.divideScalar(p.length);
		const out = p.map(() => V(0, 0, 0));
		const list = [];
		const a = V(0, 0, 0);
		const b = V(0, 0, 0);
		let vol = 0;
		for (const f of faces)
			for (let i = 1; i < f.length - 1; i++) {
				const t = [f[0], f[i], f[i + 1]];
				const n = V(0, 0, 0).crossVectors(a.subVectors(p[t[1]], p[t[0]]), b.subVectors(p[t[2]], p[t[0]]));
				if (n.lengthSq() < 1e-18) continue;
				vol += n.dot(a.subVectors(p[t[0]], cen));
				list.push([t, n]);
			}
		const s = (o.flip !== undefined ? o.flip : vol < 0) ? -1 : 1;
		for (const [t, n] of list) {
			n.normalize().multiplyScalar(s);
			for (const i of t) out[i].add(n);
		}
		out.forEach(n => n.normalize());
		list.forEach(([t, n], fi) => {
			const k = B.pos.length / 3;
			for (const i of t) {
				const q = p[i];
				const c =
					typeof o.col === 'function'
						? o.col(i, fi, n, q)
						: Array.isArray(o.col)
							? o.col
							: rgb(o.col || '#ffffff');
				B.pos.push(q.x, q.y, q.z);
				B.nor.push(n.x, n.y, n.z);
				B.on.push(out[i].x, out[i].y, out[i].z);
				B.col.push(c[0], c[1], c[2]);
				{
					const tl = TILE[o.mat || this.k] || 1;
					const ax = abs(n.x);
					const ay = abs(n.y);
					const az = abs(n.z);
					ax > ay && ax > az
						? B.uv.push(q.z / tl, q.y / tl)
						: ay > az
							? B.uv.push(q.x / tl, q.z / tl)
							: B.uv.push(q.x / tl, q.y / tl);
				}
				this.weigh(B, w, q.x, q.y, q.z);
			}
			s > 0 ? B.idx.push(k, k + 1, k + 2) : B.idx.push(k, k + 2, k + 1);
		});
		return this;
	}
	// Extruded outline (x,y points) with a bevelled edge
	plate(pts, th, o = {}) {
		if (THREE.ShapeUtils.isClockWise(pts.map(p => new THREE.Vector2(p[0], p[1]))))
			pts = pts.slice().reverse();
		const n = pts.length;
		const bv = o.bevel ?? th * 0.5;
		const h = th / 2;
		const edge = o.edge ?? h * 0.45;
		const inn = pts.map((p, i) => {
			const a = pts[(i + n - 1) % n];
			const b = pts[(i + 1) % n];
			let x = -(b[1] - a[1]);
			let y = b[0] - a[0];
			const l = Math.hypot(x, y) || 1;
			return [p[0] + (x / l) * bv, p[1] + (y / l) * bv];
		});
		const vs = [
			...inn.map(p => [p[0], p[1], h]),
			...pts.map(p => [p[0], p[1], edge]),
			...pts.map(p => [p[0], p[1], -edge]),
			...inn.map(p => [p[0], p[1], -h]),
		];
		const f = [];
		const tri = THREE.ShapeUtils.triangulateShape(
			inn.map(p => new THREE.Vector2(p[0], p[1])),
			[],
		);
		for (const t of tri) {
			f.push([t[0], t[1], t[2]]);
			f.push([t[2] + 3 * n, t[1] + 3 * n, t[0] + 3 * n]);
		}
		for (let r = 0; r < 3; r++)
			for (let i = 0; i < n; i++) {
				const j = (i + 1) % n;
				f.push([r * n + i, (r + 1) * n + i, (r + 1) * n + j, r * n + j]);
			}
		let c = o.col;
		if (o.grad) {
			const [A, C] = o.grad.map(x => (typeof x === 'string' ? rgb(x) : x));
			const ys = pts.map(p => p[1]);
			const a = min(...ys);
			const b = max(...ys);
			c = i => mix(A, C, clamp((vs[i][1] - a) / (b - a)));
		}
		return this.poly(vs, f, { ...o, flip: !!this.m && this.m.determinant() < 0, col: c });
	}
	// Pointed crystal: base point, direction, length, radius
	crystal(p, d, len, r, c1, c2, o = {}) {
		const D = vec(d).normalize();
		const A = abs(D.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
		const S = V(0, 0, 0).crossVectors(A, D).normalize();
		const N = V(0, 0, 0).crossVectors(D, S);
		const n = o.n || 5;
		const vs = [];
		const f = [];
		const at = (t, q, a) => {
			const s = sin(a) * r * q;
			const c = cos(a) * r * q * (o.flat || 1);
			return [
				p[0] + D.x * len * t + S.x * s + N.x * c,
				p[1] + D.y * len * t + S.y * s + N.y * c,
				p[2] + D.z * len * t + S.z * s + N.z * c,
			];
		};
		const mid = o.mid ?? 0.45;
		vs.push(at(0, 0, 0));
		for (let i = 0; i < n; i++) vs.push(at(0, 0.72, (i / n) * TAU));
		for (let i = 0; i < n; i++) vs.push(at(mid, 1, (i / n) * TAU + 0.25));
		vs.push(at(1, 0, 0));
		for (let i = 0; i < n; i++) {
			const j = (i + 1) % n;
			f.push([0, 1 + j, 1 + i], [1 + i, 1 + j, 1 + n + j, 1 + n + i], [1 + n + i, 1 + n + j, 1 + 2 * n]);
		}
		const a = shade(c1, 0);
		const b = shade(c2, 0);
		return this.poly(vs, f, {
			...o,
			col: (i, fi) => {
				const t = i === 0 ? 0 : i <= n ? 0.05 : i <= 2 * n ? 0.5 : 1;
				const k = (((fi * 7) % 5) / 5) * 0.22;
				return mix(mix(a, b, t), [1, 1, 1], k);
			},
		});
	}
}
const asF = r =>
	typeof r === 'function'
		? r
		: Array.isArray(r)
			? prof(r.map((x, i) => (Array.isArray(x) ? x : [i / (r.length - 1), x])))
			: () => r;
const asF2 = r => (typeof r === 'function' ? r : () => r);
