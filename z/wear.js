// The wardrobe
import * as THREE from 'three';
import { Builder, FORM, prof, TAU, PI, spow, rng } from '../js/geo.js';
import { underCoat, H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import { solid, both, R } from './gear.js';
import { raiseHood } from './hood.js';
import { rest, follow } from './rest.js';
const { sin, cos, abs, min, max, hypot, atan2, sign, floor, round, sqrt } = Math;
const exp = Math.exp;
export const LAYER = { skin: 1, legs: 2, shoes: 3, top: 4, belt: 4.5, outer: 5, neck: 6, cape: 7 };
const swapLR = n => n.replace(/_(L|R)_/, (m, s) => (s === 'L' ? '_R_' : '_L_'));

// measuring the body
const MEAS = new WeakMap();
const hull2 = pts => {
	const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
	const half = l => {
		const h = [];
		for (const p of l) {
			while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
			h.push(p);
		}
		h.pop();
		return h;
	};
	return [...half(P), ...half(P.reverse())];
};
const polar = (segs, cx, cz, n) => {
	const r = new Float32Array(n);
	for (let k = 0; k < n; k++) {
		const a = (k / n) * TAU;
		const dx = sin(a);
		const dz = cos(a);
		let best = 0;
		for (const [x0, z0, x1, z1] of segs) {
			const ax = x0 - cx;
			const az = z0 - cz;
			const ex = x1 - x0;
			const ez = z1 - z0;
			const d = dx * ez - dz * ex;
			if (abs(d) < 1e-9) continue;
			const t = (ax * ez - az * ex) / d;
			const s = (ax * dz - az * dx) / d;
			if (t > best && s >= -1e-4 && s <= 1.0001) best = t;
		}
		r[k] = best;
	}
	for (let k = 0; k < n; k++)
		if (!r[k]) {
			let a = 1;
			while (a < n && !r[(k + a) % n] && !r[(k - a + n) % n]) a++;
			r[k] = r[(k + a) % n] || r[(k - a + n) % n];
		}
	return r;
};
class Field {
	// radius by height and angle, about a moving centre
	constructor(ys, rows, cs) {
		this.ys = ys;
		this.rows = rows;
		this.cs = cs;
		this.n = rows[0].length;
	}
	at(y) {
		const Y = this.ys;
		const up = Y[1] > Y[0];
		let lo = 0;
		let hi = Y.length - 1;
		if (up ? y <= Y[0] : y >= Y[0]) return [0, 0, 0];
		if (up ? y >= Y[hi] : y <= Y[hi]) return [hi, hi, 0];
		while (hi - lo > 1) {
			const m = (lo + hi) >> 1;
			(up ? Y[m] <= y : Y[m] >= y) ? (lo = m) : (hi = m);
		}
		return [lo, hi, (y - Y[lo]) / (Y[hi] - Y[lo])];
	}
	r(y, a) {
		const [i, j, f] = this.at(y);
		const q = ((((a / TAU) % 1) + 1) % 1) * this.n;
		const k = floor(q) % this.n;
		const l = (k + 1) % this.n;
		const t = q - floor(q);
		const A = this.rows[i];
		const B = this.rows[j];
		return lerp(lerp(A[k], A[l], t), lerp(B[k], B[l], t), f);
	}
	c(y) {
		const [i, j, f] = this.at(y);
		return [lerp(this.cs[i][0], this.cs[j][0], f), lerp(this.cs[i][1], this.cs[j][1], f)];
	}
	smooth(times = 1) {
		for (let q = 0; q < times; q++)
			this.rows = this.rows.map((r, i) =>
				r.map((v, k) => {
					const n = this.n;
					const A = this.rows[max(0, i - 1)];
					const B = this.rows[min(this.rows.length - 1, i + 1)];
					return (v * 2 + r[(k + 1) % n] + r[(k - 1 + n) % n] + A[k] + B[k]) / 6;
				}),
			);
		return this;
	}
}
export function measure(B) {
	// B: a source body
	let m = MEAS.get(B);
	if (m) return m;
	const J = B.J;
	const j = n => J[H(n)];
	const sk = B.prims.find(p => /Body_00_SKIN/.test(p.name));
	const P = sk.pos;
	const I = sk.idx;
	const sh = j('L_UpperArm');
	const el = j('L_LowerArm');
	const wr = j('L_Hand');
	const hip = j('L_UpperLeg');
	const kn = j('L_LowerLeg');
	const an = j('L_Foot');
	const nk = j('C_Neck');
	const hd = j('C_Head');
	const sp = j('C_Spine');
	const ch = j('C_Chest');
	const uc = j('C_UpperChest');
	const ax = sh[0] + 0.014;
	const slice = (c, v, a, b) => {
		const S = [];
		for (let i = 0; i < I.length; i += 3) {
			const s0 = P[I[i] * 3 + c] > v;
			if (s0 === P[I[i + 1] * 3 + c] > v && s0 === P[I[i + 2] * 3 + c] > v) continue;
			const p = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
			const d = p.map(q => P[q + c] - v);
			const q = [];
			for (let e = 0; e < 3; e++) {
				const f = (e + 1) % 3;
				if (d[e] > 0 !== d[f] > 0) {
					const t = d[e] / (d[e] - d[f]);
					q.push(lerp(P[p[e] + a], P[p[f] + a], t), lerp(P[p[e] + b], P[p[f] + b], t));
				}
			}
			S.push(q);
		}
		return S;
	};
	let crotch = hip[1];
	for (let y = hip[1]; y > hip[1] - 0.2; y -= 0.004) {
		if (!slice(1, y, 0, 2).some(s => s[0] * s[2] <= 0)) break;
		crotch = y;
	}
	const legC = y => {
		const f = y > kn[1] ? clamp((y - kn[1]) / (hip[1] - kn[1])) : clamp((y - an[1]) / (kn[1] - an[1]));
		const A = y > kn[1] ? kn : an;
		const Z = y > kn[1] ? hip : kn;
		return [lerp(A[0], Z[0], f), lerp(A[2], Z[2], f)];
	};
	// trunk, from the ankles (both legs wrapped together) up to the neck
	const ys = [];
	for (let y = an[1] + 0.01; y < sh[1] + 0.015; y += 0.012) ys.push(y);
	for (let y = sh[1] + 0.015; y < hd[1] - 0.012; y += 0.003) ys.push(y);
	const rows = [];
	const tight = [];
	const cs = [];
	for (const y of ys) {
		let S = slice(1, y, 0, 2);
		const lim = y > sh[1] - 0.17 ? ax : 0.4;
		const Q = [];
		let z0 = 9;
		let z1 = -9;
		for (let s of S) {
			if (abs(s[0]) > lim && abs(s[2]) > lim) continue;
			s = s.slice();
			for (const [a, b] of [
				[0, 2],
				[2, 0],
			])
				if (abs(s[a]) > lim) {
					const t = (sign(s[a]) * lim - s[b]) / (s[a] - s[b]);
					s[a + 1] = lerp(s[b + 1], s[a + 1], t);
					s[a] = sign(s[a]) * lim;
				}
			for (const a of [0, 2])
				if (abs(abs(s[a]) - lim) < 1e-5) {
					z0 = min(z0, s[a + 1]);
					z1 = max(z1, s[a + 1]);
				}
			Q.push(s);
		}
		if (z1 > z0) for (const w of [-lim, lim]) Q.push([w, z0, w, z1]);
		const pts = Q.flatMap(s => [
			[s[0], s[1]],
			[s[2], s[3]],
		]);
		let a = 9;
		let b = -9;
		for (const p of pts) {
			a = min(a, p[1]);
			b = max(b, p[1]);
		}
		const c = [0, (a + b) / 2];
		const h = hull2(pts);
		const hs = h.map((p, i) => [...p, ...h[(i + 1) % h.length]]);
		cs.push(c);
		rows.push(polar(hs, 0, c[1], 72));
		tight.push(polar(Q, 0, c[1], 72));
	}
	const zs = cs.map((c, i) => {
		let s = 0;
		let n = 0;
		for (let k = -4; k <= 4; k++)
			if (cs[i + k]) {
				s += cs[i + k][1];
				n++;
			}
		return [0, s / n];
	});
	rows.forEach((r, i) => {
		const d = cs[i][1] - zs[i][1];
		if (abs(d) > 1e-4)
			for (let k = 0; k < r.length; k++) {
				r[k] += d * cos((k / 72) * TAU);
				tight[i][k] += d * cos((k / 72) * TAU);
			}
	});
	const trunk = new Field(ys, rows, zs).smooth(1);
	const skin = new Field(ys, tight, zs).smooth(1);
	const ly = [];
	for (let y = crotch - 0.004; y > an[1] - 0.03; y -= 0.012) ly.push(y);
	const leg = new Field(
		ly,
		ly.map(y => {
			const c = legC(y);
			return polar(
				slice(1, y, 0, 2).filter(s => s[0] > 0 || s[2] > 0),
				c[0],
				c[1],
				48,
			);
		}),
		ly.map(legC),
	).smooth(2);
	const xs = [];
	for (let x = sh[0] + 0.04; x < wr[0] + 0.02; x += 0.012) xs.push(x);
	const armC = x => {
		const f = clamp((x - sh[0]) / (el[0] - sh[0]));
		const g = clamp((x - el[0]) / (wr[0] - el[0]));
		return [lerp(lerp(sh[2], el[2], f), wr[2], g), lerp(lerp(sh[1], el[1], f), wr[1], g)];
	}; // (z, y)
	const arm = new Field(
		xs,
		xs.map(x => {
			const c = armC(x);
			return polar(
				slice(0, x, 2, 1).filter(s => s[1] > c[1] - 0.11),
				c[0],
				c[1],
				40,
			);
		}),
		xs.map(armC),
	).smooth(2);
	// skin weights: the average of the body around a point, so cloth bends exactly like what is under it
	const cell = 0.04;
	const lo = [-0.72, -0.06, -0.24];
	const dim = [36, 48, 14];
	const cellAt = (v, c) => clamp(floor((v - lo[c]) / cell), 0, dim[c] - 1);
	const at3 = i =>
		(cellAt(P[i * 3], 0) * dim[1] + cellAt(P[i * 3 + 1], 1)) * dim[2] + cellAt(P[i * 3 + 2], 2);
	const first = new Int32Array(dim[0] * dim[1] * dim[2] + 1);
	for (let i = 0; i < sk.n; i++) first[at3(i) + 1]++;
	for (let i = 1; i < first.length; i++) first[i] += first[i - 1];
	const put = first.slice();
	const items = new Int32Array(sk.n);
	for (let i = 0; i < sk.n; i++) items[put[at3(i)]++] = i;
	const drop = n =>
		/Bust/.test(n)
			? H('C_UpperChest')
			: /Skirt/.test(n)
				? n.replace(/J_Sec_(L|R)_Skirt.*/, 'J_Bip_$1_UpperLeg')
				: n;
	const bn = sk.bones.map(drop);
	const bname = [...new Set(bn)];
	const bix = Uint16Array.from(bn, n => bname.indexOf(n));
	const skips = new Map();
	const acc = new Float64Array(bname.length);
	const skipOf = re => {
		let s = skips.get(re.source);
		if (!s) {
			s = new Uint8Array(sk.n);
			for (let i = 0; i < sk.n; i++)
				for (let e = 0; e < 4; e++) if (sk.sw[i * 4 + e] > 0.3 && re.test(bn[sk.si[i * 4 + e]])) s[i] = 1;
			skips.set(re.source, s);
		}
		return s;
	};
	const near = (x, y, z, o = {}) => {
		const s2 = 2 * (o.s || 0.02) ** 2;
		const no = o.no ? skipOf(o.no) : null;
		const mid = y < crotch + 0.03;
		const side = mid ? smooth(crotch - 0.035, crotch + 0.03, y) : 1;
		const cx = cellAt(x, 0);
		const cy = cellAt(y, 1);
		const cz = cellAt(z, 2);
		let tot = 0;
		for (let rr = 1; rr < 9 && tot < 1e-5; rr++) {
			tot = 0;
			acc.fill(0);
			const f = 1 / (s2 * (rr > 1 ? rr * rr : 1));
			const far = 15 / f;
			for (let a = max(0, cx - rr); a <= min(dim[0] - 1, cx + rr); a++)
				for (let b = max(0, cy - rr); b <= min(dim[1] - 1, cy + rr); b++) {
					const row = (a * dim[1] + b) * dim[2];
					for (
						let k = first[row + max(0, cz - rr)], end = first[row + min(dim[2] - 1, cz + rr) + 1];
						k < end;
						k++
					) {
						const i = items[k];
						if (no && no[i]) continue;
						const px = P[i * 3];
						const dx = px - x;
						const dy = P[i * 3 + 1] - y;
						const dz = P[i * 3 + 2] - z;
						const d = dx * dx + dy * dy + dz * dz;
						if (d > far) continue;
						let w = exp(-d * f);
						if (mid && px * x < 0) w *= side;
						tot += w;
						for (let e = i * 4; e < i * 4 + 4; e++) {
							const v = sk.sw[e];
							if (v) acc[bix[sk.si[e]]] += v * w;
						}
					}
				}
		}
		const W = {};
		for (let i = 0; i < acc.length; i++) if (acc[i] > 0) W[bname[i]] = acc[i];
		const lg = typeof o.legs === 'function' ? o.legs(y) : o.legs;
		if (lg !== undefined)
			for (const n in W)
				if (/_(Upper|Lower)Leg|_Foot/.test(n)) {
					const v = W[n] * (1 - lg);
					W[n] -= v;
					W[H('C_Hips')] = (W[H('C_Hips')] || 0) + v;
				}
		const l = Object.entries(W)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 4);
		const s = l.reduce((a, b) => a + b[1], 0) || 1;
		return l.map(([n, w]) => [n, w / s]);
	};
	m = {
		J,
		B,
		sk,
		sh,
		el,
		wr,
		hip,
		kn,
		an,
		nk,
		hd,
		sp,
		ch,
		uc,
		ax,
		crotch,
		trunk,
		skin,
		leg,
		arm,
		legC,
		armC,
		near,
		waist: sp[1] + (B.name === 'basem' ? -0.06 : 0.025),
	};
	MEAS.set(B, m);
	return m;
}

// the sheet: cloth with thickness
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => {
	const l = hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const limbC = (m, p) =>
	abs(p[0]) > m.ax && p[1] > m.sh[1] - 0.15
		? [p[0], m.armC(abs(p[0]))[1], m.armC(abs(p[0]))[0]]
		: p[1] < m.crotch
			? [sign(p[0]) * m.legC(p[1])[0], p[1], m.legC(p[1])[1]]
			: [0, p[1], m.trunk.c(p[1])[1]];
const on = (b, q) => {
	q.b = b.b || b;
	return q;
};
const ease = (s, a, b, c) => (s < 0 ? lerp(b, a, -s) : lerp(b, c, s)); // a at -1 (shrink-wrap), b at 0, c at +1 (oversized)
let FINE = 1;
export const detail = k => {
	FINE = k;
}; // 0: plain meshes for slow phones, 1: fine where cloth bends or hangs free
function finer(O, m, key, more) {
	const loose = more.springs?.length || more.skirt;
	const cape = /cape|scarf/.test(key);
	const pin = cape ? m.sh[1] : m.crotch - 0.02;
	const want = (x, y) => {
		const a = abs(x);
		const up = y > m.sh[1] - 0.13;
		if (up && !cape) return abs(a - m.el[0]) < 0.06 || (a > m.ax - 0.02 && a < m.sh[0] + 0.05) ? 0.018 : 0.03;
		if (loose && y < pin + 0.04) return y > pin - 0.06 ? 0.017 : 0.023;
		return abs(y - m.kn[1]) < 0.075 || abs(y - m.crotch) < 0.06 ? 0.018 : 0.03;
	};
	for (let pass = 0; pass < 2; pass++) {
		const E = new Map();
		const P = O.pos;
		const N = O.nor;
		const T = O.idx;
		const out = [];
		const mid = (i, j) => {
			const k = i < j ? i * 1048576 + j : j * 1048576 + i;
			let q = E.get(k);
			if (q !== undefined) return q;
			const a = i * 3;
			const b = j * 3;
			const dx = P[a] - P[b];
			const dy = P[a + 1] - P[b + 1];
			const dz = P[a + 2] - P[b + 2];
			const mx = (P[a] + P[b]) / 2;
			const my = (P[a + 1] + P[b + 1]) / 2;
			const mz = (P[a + 2] + P[b + 2]) / 2;
			const L = want(mx, my) * (loose && (O.rim[i] || O.rim[j]) ? 0.68 : 1);
			if (dx * dx + dy * dy + dz * dz <= L * L) {
				E.set(k, -1);
				return -1;
			}
			q = O.rim.length;
			E.set(k, q);
			const da = -(dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) / 2;
			const db = (dx * N[b] + dy * N[b + 1] + dz * N[b + 2]) / 2;
			for (let c = 0; c < 3; c++) {
				P.push((c ? (c === 1 ? my : mz) : mx) - (da * N[a + c] + db * N[b + c]) * 0.3);
				O.base.push((O.base[a + c] + O.base[b + c]) / 2);
			}
			const n = norm([N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]]);
			N.push(...n);
			O.uv.push((O.uv[i * 2] + O.uv[j * 2]) / 2, (O.uv[i * 2 + 1] + O.uv[j * 2 + 1]) / 2);
			O.rim.push(O.rim[i] && O.rim[j] ? 1 : 0);
			if (O.hold.length) O.hold.push(O.hold[i] & O.hold[j]);
			if (O.leaf.length) O.leaf.push(O.leaf[i] & O.leaf[j]);
			O.bi.push(O.bu.length / 3);
			O.bu.push(...O.base.slice(-3));
			const W = new Map();
			for (const v of [i, j])
				for (let e = 0; e < 4; e++) {
					const s = O.sw[v * 4 + e];
					if (s) W.set(O.si[v * 4 + e], (W.get(O.si[v * 4 + e]) || 0) + s / 2);
				}
			const l = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4);
			const s = l.reduce((n, x) => n + x[1], 0) || 1;
			for (let e = 0; e < 4; e++) {
				O.si.push(l[e] ? l[e][0] : 0);
				O.sw.push(l[e] ? l[e][1] / s : 0);
			}
			return q;
		};
		for (let t = 0; t < T.length; t += 3) {
			const a = T[t];
			const b = T[t + 1];
			const c = T[t + 2];
			const x = mid(a, b);
			const y = mid(b, c);
			const z = mid(c, a);
			const n = (x >= 0) + (y >= 0) + (z >= 0);
			if (!n) out.push(a, b, c);
			else if (n === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z);
			else if (n === 1)
				x >= 0
					? out.push(a, x, c, x, b, c)
					: y >= 0
						? out.push(a, b, y, a, y, c)
						: out.push(a, b, z, z, b, c);
			else
				x < 0
					? out.push(c, z, y, z, a, b, z, b, y)
					: y < 0
						? out.push(a, x, z, x, b, c, x, c, z)
						: out.push(b, y, x, a, x, y, a, y, c);
		}
		const grew = out.length > T.length;
		O.idx = out;
		if (!grew) break;
	}
}
export class Cloth {
	constructor(m) {
		this.m = m;
		this.p = [];
		this.n = [];
		this.rim = [];
		this.w = [];
		this.t = [];
		this.r = [];
		this.b = [];
		this.pv = [];
	}
	v(p, n, rim = 0, w = null, b = p.b || p) {
		this.p.push(p);
		this.n.push(n);
		this.rim.push(rim);
		this.w.push(w);
		this.b.push(b);
		this.pv.push(this.now || 0);
		return this.p.length - 1;
	}
	f(a, b, c, r) {
		this.t.push(a, b, c);
		this.r.push(r);
	}
	q(a, b, c, d, r, fl) {
		fl ? (this.f(a, c, b, r), this.f(a, d, c, r)) : (this.f(a, b, c, r), this.f(a, c, d, r));
	}
	// P(u, v) is the surface; D(u, v) pushes it out along its own normal
	sheet(o) {
		const { nu, nv, wrap } = o;
		const W = nu + 1;
		const G = [];
		const at = (i, j) => G[j * W + i];
		const N = [];
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i <= nu; i++) G.push(o.P(wrap && i === nu ? 0 : i / nu, j / nv));
		const BB = G.map(p => p.b || p);
		let sg = o.sg;
		const nor = () => {
			N.length = 0;
			for (let j = 0; j <= nv; j++)
				for (let i = 0; i <= nu; i++) {
					const l = wrap ? (i - 1 + nu) % nu : max(0, i - 1);
					const r = wrap ? (i + 1) % nu : min(nu, i + 1);
					let a = sub(at(r, j), at(l, j));
					let b = sub(at(i % (wrap ? nu : W), min(nv, j + 1)), at(i % (wrap ? nu : W), max(0, j - 1)));
					let n = cross(a, b);
					if (hypot(...n) < 1e-12) n = j ? N[(j - 1) * W + i] || [0, 1, 0] : [0, 1, 0];
					N.push(norm(n));
				}
			if (!sg) {
				let s = 0;
				for (let j = 0; j <= nv; j++) {
					const c = [0, 0, 0];
					for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) c[k] += at(i, j)[k] / nu;
					for (let i = 0; i < nu; i++)
						s += dot(
							N[j * W + i],
							sub(at(i, j), o.c ? o.c(j / nv) : o.c === null ? limbC(this.m, at(i, j)) : c),
						);
				}
				sg = s < 0 ? -1 : 1;
			}
			if (sg < 0) for (let i = 0; i < N.length; i++) N[i] = N[i].map(v => -v);
		};
		const blur = (X, q, un) => {
			for (; q > 0; q--) {
				const B = X.slice();
				for (let j = 0; j <= nv; j++)
					for (let i = 0; i <= nu; i++) {
						const l = wrap ? (i - 1 + nu) % nu : max(0, i - 1);
						const e = wrap ? (i + 1) % nu : min(nu, i + 1);
						const k = [
							B[j * W + i],
							B[j * W + i],
							B[j * W + l],
							B[j * W + e],
							B[max(0, j - 1) * W + i],
							B[min(nv, j + 1) * W + i],
						];
						X[j * W + i] = un
							? norm([0, 1, 2].map(c => k.reduce((s, v) => s + v[c], 0)))
							: k.reduce((s, v) => s + v, 0) / 6;
					}
			}
			return X;
		};
		nor();
		if (o.D) {
			const N0 = blur(N.slice(), o.calm ?? 2, 1);
			const DD = [];
			for (let j = 0; j <= nv; j++)
				for (let i = 0; i <= nu; i++) DD.push(o.D(wrap && i === nu ? 0 : i / nu, j / nv));
			blur(DD, o.ds || 0);
			for (let j = 0; j <= nv; j++)
				for (let i = 0; i <= nu; i++) {
					const k = j * W + i;
					G[k] = add(G[k], N0[k], DD[k]);
				}
			nor();
		}
		if (o.post) {
			for (let j = 0; j <= nv; j++)
				for (let i = 0; i <= nu; i++) {
					const k = j * W + i;
					G[k] = o.post(G[k], wrap && i === nu ? 0 : i / nu, j / nv);
				}
			nor();
		}
		if (o.D && o.soft !== 0) blur(N, o.soft ?? 4, 1);
		this.last = { G, N, W, nu, nv, B: BB };
		const th = typeof o.th === 'function' ? o.th : () => o.th ?? 0.0045;
		const bot = o.bot !== false;
		const top = o.top !== false;
		const R0 = o.r ?? 0;
		const rg = typeof R0 === 'function' ? R0 : () => R0;
		const ri = o.ri ?? 2;
		const fl = sg < 0;
		const we = o.w ? (p, i, j) => o.w(p, i / nu, j / nv) : () => null;
		const edge = !wrap;
		let V = null;
		if (o.pat) {
			const C = [];
			for (let j = 0; j <= nv; j++) {
				let L = 0;
				for (let i = 0; i < nu; i++) L += hypot(...sub(at(i + 1, j), at(i, j)));
				if (!wrap) L += hypot(...sub(at(0, j), at(nu, j)));
				C.push(max(L, 0.02));
			}
			V = new Float32Array(G.length);
			for (let i = 0; i <= nu; i++) {
				V[i] = (o.pat < 0.35 ? abs(at(i, 0)[0]) : at(i, 0)[1]) + 1e-3;
				for (let j = 1; j <= nv; j++)
					V[j * W + i] =
						V[(j - 1) * W + i] + (hypot(...sub(at(i, j), at(i, j - 1))) * o.pat * 2) / (C[j] + C[j - 1]);
			}
		}
		const O = G.map((p, k) => {
			this.now = V ? V[k] : 0;
			const i = k % W;
			const j = floor(k / W);
			return this.v(
				p,
				N[k],
				(bot && !j) || (top && j === nv) || (edge && (i === 0 || i === nu)) ? 1 : 0,
				we(p, i, j),
				BB[k],
			);
		});
		this.now = 0;
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = j * W + i;
				this.q(O[a], O[a + 1], O[a + W + 1], O[a + W], rg((i + 0.5) / nu, (j + 0.5) / nv), fl);
			}
		const solid = o.solid;
		const near1 = (i, j) =>
			solid || (bot && j < 1) || (top && j >= nv - 1) || (edge && (i < 1 || i >= nu - 1));
		const k = o.inn === 'all' ? nv : min(o.inn ?? 4, solid ? 99 : 1);
		const on = new Set();
		if (o.inn === 'all') for (let j = 0; j <= nv; j++) on.add(j);
		else {
			if (bot) for (let j = 0; j <= min(nv, k); j++) on.add(j);
			if (top) for (let j = max(0, nv - k); j <= nv; j++) on.add(j);
		}
		const I = {};
		for (const j of on)
			for (let i = 0; i <= nu; i++) {
				const a = j * W + i;
				const d = th(i / nu, j / nv);
				const p = add(G[a], N[a], -d);
				if (near1(i, j) || near1(i - 1, j) || near1(i, j - 1) || near1(i - 1, j - 1))
					I[a] = this.v(
						p,
						N[a].map(v => -v),
						0,
						we(p, i, j),
						BB[a],
					);
			}
		for (const j of on)
			if (on.has(j + 1))
				for (let i = 0; i < nu; i++) {
					const a = j * W + i;
					if (!near1(i, j)) continue;
					this.q(
						I[a],
						I[a + 1],
						I[a + W + 1],
						I[a + W],
						typeof ri === 'function' ? ri((i + 0.5) / nu, (j + 0.5) / nv) : ri,
						!fl,
					);
				}
		const lip = (a, b, c, d, r, f) => {
			const s = [a, b, c, d].map(k => this.v(this.p[k], this.n[k], 1, this.w[k], this.b[k]));
			s.forEach((q, e) => {
				this.pv[q] = this.pv[[a, b, c, d][e]];
			});
			this.q(...s, r, f);
		};
		if (bot && on.has(0))
			for (let i = 0; i < nu; i++) lip(I[i], I[i + 1], O[i + 1], O[i], rg((i + 0.5) / nu, 0), fl);
		if (top && on.has(nv))
			for (let i = 0; i < nu; i++) {
				const a = nv * W + i;
				lip(O[a], O[a + 1], I[a + 1], I[a], rg((i + 0.5) / nu, 1), fl);
			}
		if (edge)
			for (let j = 0; j < nv; j++)
				if (on.has(j) && on.has(j + 1)) {
					const a = j * W;
					const b = a + nu;
					lip(I[a], O[a], O[a + W], I[a + W], rg(0, (j + 0.5) / nv), fl);
					lip(O[b], I[b], I[b + W], O[b + W], rg(1, (j + 0.5) / nv), fl);
				}
		return this;
	}
	// Anything from the old shape toolkit, dropped in with its own region numbers
	add(fn, w, base) {
		const F = FORM.on;
		FORM.on = false;
		const b = new Builder();
		b.k = 'x';
		b.skin(
			() => [0, 1],
			() => fn(b),
		);
		FORM.on = F;
		const s = b.b.x;
		if (!s) return this;
		const o = this.p.length;
		for (let i = 0; i < s.pos.length; i += 3)
			this.v(
				[s.pos[i], s.pos[i + 1], s.pos[i + 2]],
				[s.nor[i], s.nor[i + 1], s.nor[i + 2]],
				0,
				typeof w === 'function' ? w([s.pos[i], s.pos[i + 1], s.pos[i + 2]]) : w,
				typeof base === 'function'
					? base([s.pos[i], s.pos[i + 1], s.pos[i + 2]])
					: base
						? base.b || base
						: undefined,
			);
		for (let i = 0; i < s.idx.length; i += 3) {
			const t = [s.idx[i], s.idx[i + 1], s.idx[i + 2]];
			this.f(t[0] + o, t[1] + o, t[2] + o, round(s.col[min(...t) * 3] * 8));
		}
		return this;
	}
	mirror(from = 0, tf = 0) {
		const o = this.p.length;
		const n = o;
		for (let i = from; i < n; i++)
			(this.v(
				[-this.p[i][0], this.p[i][1], this.p[i][2]],
				[-this.n[i][0], this.n[i][1], this.n[i][2]],
				this.rim[i],
				this.w[i] && this.w[i].map(([b, w]) => [swapLR(b), w]),
				[-this.b[i][0], this.b[i][1], this.b[i][2]],
			),
				(this.pv[this.pv.length - 1] = this.pv[i]));
		const T = this.t.length;
		for (let i = tf * 3; i < T; i += 3)
			this.f(this.t[i] - from + o, this.t[i + 2] - from + o, this.t[i + 1] - from + o, this.r[i / 3]);
		return this;
	}
	keep(sd) {
		const T = [];
		const Q = [];
		for (let i = 0; i < this.r.length; i++)
			if ((this.p[this.t[i * 3]][0] + this.p[this.t[i * 3 + 1]][0] + this.p[this.t[i * 3 + 2]][0]) * sd > 0) {
				T.push(this.t[i * 3], this.t[i * 3 + 1], this.t[i * 3 + 2]);
				Q.push(this.r[i]);
			}
		this.t = T;
		this.r = Q;
		return this;
	}
	one(fn, sd) {
		const a = this.p.length;
		const t = this.r.length;
		fn(this);
		if (sd < 0) {
			const e = this.r.length;
			this.mirror(a, t);
			this.t.splice(t * 3, (e - t) * 3);
			this.r.splice(t, e - t);
		}
		return this;
	}
	half(fn) {
		const a = this.p.length;
		const t = this.r.length;
		fn(this);
		for (let i = a; i < this.p.length; i++)
			if (this.p[i][0] < 0.0008 && this.p[i][1] < this.m.crotch)
				this.p[i] = [0.0008, this.p[i][1], this.p[i][2]];
		return this.mirror(a, t);
	} // build the left side, get the right side free
	prim(key, more = {}, near = {}) {
		if (this.hangs) more = { ...more, ...this.hangs };
		const at = new Map();
		const ids = [];
		const id = n => {
			let i = at.get(n);
			if (i === undefined) {
				i = ids.length;
				ids.push(n);
				at.set(n, i);
			}
			return i;
		};
		const O = {
			pos: [],
			nor: [],
			uv: [],
			si: [],
			sw: [],
			idx: [],
			rim: [],
			base: [],
			hold: [],
			leaf: [],
			bu: [],
			bi: [],
		};
		const bu = new Map();
		const map = new Map();
		const wc = new Map();
		for (let i = 0; i < this.t.length; i++) {
			const v = this.t[i];
			const r = this.r[floor(i / 3)];
			const k = v * 8 + r;
			let q = map.get(k);
			if (q === undefined) {
				q = O.rim.length;
				map.set(k, q);
				const p = this.p[v];
				O.pos.push(...p);
				{
					const ref = this.b[v];
					let u = bu.get(ref);
					if (u === undefined) {
						u = bu.size;
						bu.set(ref, u);
						O.bu.push(ref[0], ref[1], ref[2]);
					}
					O.bi.push(u);
					O.base.push(ref[0], ref[1], ref[2]);
				}
				O.nor.push(...this.n[v]);
				O.uv.push(r, this.pv[v]);
				O.rim.push(this.rim[v]);
				if (this.hold !== undefined) O.hold.push(v >= this.hold && v < (this.holdEnd ?? 1e9) ? 1 : 0);
				if (this.leaf) O.leaf.push(v >= this.leaf[0] && v < this.leaf[1] ? 1 : 0);
				let w = this.w[v];
				if (!w) {
					const c = p.map(x => round(x * 2500)).join();
					w = wc.get(c);
					if (!w) wc.set(c, (w = this.m.near(...p, near)));
				}
				for (let e = 0; e < 4; e++) {
					O.si.push(w[e] ? id(w[e][0]) : 0);
					O.sw.push(w[e] ? w[e][1] : 0);
				}
			}
			O.idx.push(q);
		}
		if (FINE && !/^shoes|gloves/.test(key)) finer(O, this.m, key, more);
		return {
			name: key + '_CLOTH',
			key,
			kind: 'cloth',
			n: O.rim.length,
			pos: Float32Array.from(O.pos),
			nor: Float32Array.from(O.nor),
			uv: Float32Array.from(O.uv),
			idx: O.idx,
			si: Uint16Array.from(O.si),
			sw: Float32Array.from(O.sw),
			rim: Uint8Array.from(O.rim),
			hold: O.hold.length ? Uint8Array.from(O.hold) : null,
			leaf: O.leaf.length ? Uint8Array.from(O.leaf) : null,
			base: Float32Array.from(O.base),
			baseU: Float32Array.from(O.bu),
			baseI: Uint32Array.from(O.bi),
			ids,
			morphs: [],
			map: null,
			alpha: 'OPAQUE',
			gear: 1,
			...more,
		};
	}
}
// A profile of the trunk at one angle, walked by distance, so rows stay even over the shoulder
const walk = (m, a, y0, y1, F = m.trunk) => {
	const Y = [y0, ...F.ys.filter(y => y > y0 + 0.002 && y < y1 - 0.002), y1];
	const n = Y.length - 1;
	const P = Y.map(y => {
		const r = F.r(y, a);
		const c = F.c(y);
		return [r * sin(a), y, c[1] + r * cos(a)];
	});
	const L = [0];
	for (let i = 1; i <= n; i++) L.push(L[i - 1] + hypot(...sub(P[i], P[i - 1])));
	return t => {
		const d = t * L[n];
		let i = 1;
		while (i < n && L[i] < d) i++;
		const f = (d - L[i - 1]) / (L[i] - L[i - 1] || 1);
		return [0, 1, 2].map(k => lerp(P[i - 1][k], P[i][k], f));
	};
};
const wob = (a, y, k = 1) =>
	sin(a * 3 + y * 21) * 0.5 + sin(a * 5 - y * 34 + 1.3) * 0.32 + sin(a * 2 + y * 55 + 2.1) * 0.18; // a calm, repeatable crumple
// [how far out from the neck, front dip, back dip]
export const NECK = {
	crew: [0.0075, 0.008, 0.0],
	wide: [0.034, 0.02, 0.008],
	v: [0.013, 0.056, 0.0],
	high: [0.002, 0.0, 0.0],
	scoop: [0.026, 0.062, 0.016],
	open: [0.014, 0.07, 0.0],
	lapel: [0.016, 0.165, 0.0],
	blazer: [0.016, 0.235, 0.0],
	waistcoat: [0.017, 0.19, 0.0],
};
const roundNeck = q => (/^(crew|high)$/.test(q.neck || 'crew') ? 1 : 0);
const napeUp = (t, n = 72) => {
	const s = (t[n / 4] + t[(n * 3) / 4]) / 2 - 0.008;
	return t.map((y, i) => {
		const q = abs(atan2(sin((i / n) * TAU), cos((i / n) * TAU)));
		return lerp(y, max(y, s), smooth(1.45, 2.25, q));
	});
};
const /* An upper edge below the arms, all the way round */
	upperEdge = (m, p, ends) => {
		const F = m.trunk;
		const u = (m.nk[1] - m.waist) / 0.4;
		const side = m.sh[1] - 0.135 * u;
		let full = m.ch[1];
		let most = 0;
		for (let y = m.waist + 0.05; y < m.sh[1] - 0.05; y += 0.004)
			for (const a of [0.25, 0.4, 0.55, 0.7]) {
				const r = F.r(y, a) * cos(a) + F.c(y)[1];
				if (r > most) {
					most = r;
					full = y;
				}
			}
		const top = m.sh[1] - 0.04 * u;
		const decent = min(top - 0.01, max(side, full + 0.07 * u));
		const usual = min(top, decent + 0.018 * u);
		const k = clamp(p.rise ?? 0, -1, 1);
		const front = k > 0 ? lerp(usual, top, k) : lerp(usual, decent, -k);
		const back = lerp(side, m.waist + 0.03, clamp(p.low ?? 0));
		if (ends) return [front, side, back, m.sh[1] - 0.2 * u];
		return th => {
			const e = abs(atan2(sin(th), cos(th)));
			return e < PI / 2 ? lerp(front, side, smooth(0.75, 1.45, e)) : lerp(side, back, smooth(1.75, 2.75, e));
		};
	};
const neckOf = (m, o) => {
	if (o.pl?.top) return upperEdge(m, o.pl);
	const f = neckAt(m, o.nape ? (o.neck || 'crew') + '^' : o.neck);
	return o.pl ? pullNeck(m, o.pl, f) : f;
};
const neckAt = (m, k0) => {
	const up = /\^$/.test(k0 || '');
	const k = up ? k0.slice(0, -1) : k0;
	if (up) {
		const T = (m.necks ||= {});
		if (!T[k0]) {
			neckAt(m, k);
			T[k0] = napeUp(T[k || 'crew']);
		}
		const t = T[k0];
		return a => {
			const q = ((((a / TAU) % 1) + 1) % 1) * 72;
			const i = floor(q);
			return lerp(t[i % 72], t[(i + 1) % 72], q - i);
		};
	}
	const T = (m.necks ||= {});
	const key = k || 'crew';
	let t = T[key];
	if (!t) {
		const [out, f, b] = NECK[key] || NECK.crew;
		const F = m.trunk;
		const top = m.nk[1] + 0.055;
		const n = 72;
		const slim = i => {
			let r = 9;
			for (let y = m.nk[1]; y < top; y += 0.003) r = min(r, F.r(y, (i / n) * TAU));
			return r;
		};
		const Y = Array.from({ length: n }, (_, i) => {
			const a = (i / n) * TAU;
			const lim = slim(i) + out;
			let y = top - 0.012;
			while (y > m.sh[1] - 0.03 && F.r(y, a) < lim) y -= 0.0015;
			return y;
		});
		let S = Y;
		for (let q = 0; q < 6; q++) S = S.map((v, i) => (v * 2 + S[(i + 1) % n] + S[(i + n - 1) % n]) / 4);
		t = T[key] = S.map((y, i) => {
			const q = abs(atan2(sin((i / n) * TAU), cos((i / n) * TAU)));
			const w =
				key === 'v' || key === 'open' || key === 'lapel' || key === 'blazer' || key === 'waistcoat'
					? max(0, 1 - q / 1.12)
					: smooth(1.35, 0.1, q);
			return y - f * w - b * smooth(1.8, 2.9, q);
		});
	}
	return a => {
		const q = ((((a / TAU) % 1) + 1) % 1) * 72;
		const i = floor(q);
		return lerp(t[i % 72], t[(i + 1) % 72], q - i);
	};
};

// tops
// One pattern for everything worn on the chest
export const EDGES = {
	zigzag: [18, t => abs(t - 0.5) * 2],
	scallop: [11, t => 1 - sqrt(max(0, 1 - (t * 2 - 1) ** 2))],
	torn: [
		21,
		(t, i) => {
			const h = k => {
				const x = sin(k * 91.7 + 3.1) * 4375.5;
				return x - floor(x);
			};
			return lerp(h(i), h(i + 1), t) * 0.55 + (h(i + 40) > 0.62 ? 1.15 * (1 - abs(t - 0.5) * 2) : 0);
		},
	],
};
let PULL = null;
const pl = (p, k, d = 0) => clamp(p[k] ?? d, -1, 1);

export const pullLine = p => {
	const s = pl(p, 'slant');
	const b = pl(p, 'back');
	const E = EDGES[p.edge];
	const sz = E
		? (p.edge === 'scallop' ? 0.03 : 0.018) + (p.edge === 'scallop' ? 0.022 : 0.018) * pl(p, 'edgeSize')
		: 0;
	return Object.assign(
		q => {
			let y = s * 0.085 * sin(q) - b * 0.115 * smooth(0.35, -0.8, cos(q));
			if (E) {
				const x = ((((q / TAU) % 1) + 1) % 1) * E[0];
				const i = floor(x);
				y += sz * E[1](x - i, i);
			}
			return y;
		},
		{ n: E ? E[0] : 0 },
	);
};

export const SLITS = { left: PI / 2, right: -PI / 2, front: 0.62, back: PI };
const gape = h => 0.26 * lerp(0.42, 1, smooth(0.04, 0.18, h)); // half the opening at the hem, in radians, by the height of the slit
const slitTop = (m, p, hem, bare) => {
	const top = max(hem + (bare ? 0.03 : 0.06), bare ? min(suitLeg(m), m.crotch - 0.02) : m.waist - 0.03);
	return lerp(min(hem + 0.05, top - 0.006), top, clamp((p.slitTo ?? 0) * 0.5 + 0.5));
};

export const flareKeep = (m, hem, fat = 0, width = 0, a = 0) =>
	min(
		1,
		lerp(0.14, 0.03 * smooth(0.6, 0.95, abs(sin(a))), smooth(m.kn[1] - 0.04, m.kn[1] + 0.07, hem)) /
			max(width, 1e-4),
	);
export const suitLeg = m => lerp(m.kn[1], m.hip[1], 0.37);
// the hem of whatever the jacket maker builds; a dress stops at the leg of the undersuit
const pulledHem = (m, h, dress) => {
	if (!PULL) return h;
	const up = pl(PULL, 'hem');
	const top = dress ? max(h, min(suitLeg(m), m.crotch - 0.02)) : max(h, m.ch[1] + 0.03);
	return up > 0 ? lerp(h, min(h, m.an[1] + 0.03), up) : up < 0 && !dress ? lerp(h, top, -up) : h;
};
function pullEdges(m, o, c) {
	const p = (o.pl = PULL);
	const P = k => pl(p, k);
	const up = o.hemDone ? 0 : P('hem');
	const t0 = o.tail;
	const L = pullLine(p);
	if (up)
		o.hem =
			up > 0 ? lerp(o.hem, min(o.hem, m.crotch - 0.13), up) : lerp(o.hem, max(o.hem, m.ch[1] + 0.015), -up);
	const cap = o.hang ? max(o.hem, min(suitLeg(m), m.crotch - 0.02)) - o.hem : 9;
	if (P('slant') || P('back') || L.n) o.tail = q => min(cap, (t0 ? t0(q) : 0) + L(q));
	if (L.n) o.nu = L.n * (p.edge === 'scallop' ? 9 : 6);
	if (!o.onlyArms && !o.w && !o.tuckin && o.hem < m.crotch - 0.04) {
		const hg = sway(m, o.flap || 'flap', {
			n: 12,
			js: 4,
			y0: m.crotch - 0.012,
			y1: o.hem - 0.02 - 0.085 * abs(P('slant')) - 0.115 * max(0, P('back')),
			a0: 0,
			a1: TAU,
			legs: 1,
			free: 0.45,
			mid: 0.105,
			rad: (q, y) => {
				const R0 = m.trunk.r(y, q) + (o.off || 0.008) + max(0, pullBody(m, o, y)) + 0.01;
				return [R0 * sin(q), y, m.trunk.c(y)[1] + R0 * cos(q)];
			},
			what: 'coat',
			stiff: 0.5,
			near: SKIRTW,
		});
		o.w = hg.w;
		o.wy = m.waist;
		c.hangs = { ...hg.more, long: o.hem };
	}
	if (P('arm')) {
		const g = v =>
			v ? (P('arm') > 0 ? lerp(v, max(v, 0.985), P('arm')) : lerp(v, min(v, 0.13), -P('arm'))) : v;
		o.arm = Array.isArray(o.arm) ? Object.assign(o.arm.map(g), { puff: o.arm.puff }) : g(o.arm);
	}
}
const pullNeck = (m, p, f) => {
	const deep = pl(p, 'deep');
	const wide = pl(p, 'wide');
	if (!deep && !wide) return f;
	return q => {
		const e = abs(atan2(sin(q), cos(q)));
		const w =
			p.cut === 'v'
				? max(0, 1 - e / 1.15)
				: p.cut === 'square'
					? smooth(0.92, 0.74, e)
					: smooth(1.35, 0.1, e);
		return max(
			m.ch[1] - 0.035,
			f(q) -
				deep * (deep > 0 ? 0.15 : 0.02) * w -
				max(0, wide) * 0.04 * smooth(2.7, 1.5, e) * lerp(0.8, 1, smooth(0.1, 0.9, e)),
		);
	};
};
const pullBody = (m, o, y) => {
	const p = o.pl;
	const w = pl(p, 'waist');
	const fl = pl(p, 'flare');
	return (
		w * (w > 0 ? 0.045 : 0.012 * smooth(o.hem + 0.015, o.hem + 0.075, y)) * bump(y, m.waist + 0.015, 0.1) +
		fl * (fl > 0 ? 0.095 : 0.01) * smooth(m.waist + 0.09, o.hem, y) ** 1.35
	);
};
const puffTo = p => lerp(0.17, 0.96, clamp((p.puffEnd ?? 0) * 0.5 + 0.5));
const pullArm = (p, v, q) => {
	const g = (k, w) => pl(p, k) * (pl(p, k) > 0 ? w : 0.01);
	const e = puffTo(p);
	const pf = clamp(p.puff ?? 0);
	const side = 1 - 0.62 * max(0, -cos(q));
	return (
		pf *
			lerp(0.03, 0.115, pf) *
			sin(PI * clamp(v / e)) ** 0.62 *
			smooth(0, 0.09, v) *
			(v < e ? 1 : 0) *
			lerp(1, side, 0.5) +
		g('a1', 0.05) * bump(v, 0.16, 0.3) +
		(g('a2', 0.065) * bump(v, 0.52, 0.34) + g('a3', 0.105) * smooth(0.52, 1, v) ** 1.3) * side
	);
};

const STRAPS = {
	thin: { w: 0.0045, x: 0.28, s: 0.62, r: 1 },
	wide: { w: 0.015, x: 0.28, s: 0.55, r: 0 },
	one: { w: 0.019, x: 0.28, s: 0.57, r: 0, only: 1 },
	halter: { w: 0.0075, x: 0.22, r: 0, neck: 1 },
};
function upperStraps(m, c, kind, ny) {
	const K = STRAPS[kind];
	if (!K) return;
	const F = m.trunk;
	const at = (a, y) => {
		const r = F.r(y, a);
		const z = F.c(y)[1];
		return [r * sin(a), y, z + r * cos(a)];
	};
	const w = K.w * (m.sh[0] / 0.125);
	const xs = m.sh[0] * (K.s || 0.6);
	const roof = (x, z) => {
		for (let y = m.nk[1] + 0.05; y > m.uc[1]; y -= 0.0025) {
			const c0 = F.c(y)[1];
			const a = atan2(x, z - c0);
			if (F.r(y, a) >= hypot(x, z - c0)) return y;
		}
		return m.uc[1];
	};
	const path = e => {
		let P = [];
		let N = [];
		const dx = e * w;
		if (K.neck) {
			const a0 = 0.46 + dx * 6;
			const y0 = ny(a0) - 0.008;
			const yN = m.nk[1] + 0.006;
			for (let i = 0; i <= 16; i++) {
				const t = i / 16;
				const a = lerp(a0, 1.05, smooth(0.25, 1, t));
				const y = lerp(y0, yN, t);
				P.push(at(a, y));
				N.push([sin(a), 0.55 * smooth(0.35, 0.8, t), cos(a)]);
			}
			for (let i = 1; i <= 12; i++) {
				const a = lerp(1.05, PI, i / 12);
				const y = yN + 0.004 * smooth(0, 1, i / 12);
				P.push(at(a, y));
				N.push([sin(a), 0.15, cos(a)]);
			}
		} else {
			const xf = K.x * 0.3 + dx;
			const X1 = xs + dx;
			const ang = (x, y, back) => {
				let a = 0;
				let b = PI / 2;
				const g = q => (back ? PI - q : q);
				for (let i = 0; i < 18; i++) {
					const k = (a + b) / 2;
					F.r(y, g(k)) * sin(g(k)) < x ? (a = k) : (b = k);
				}
				return g(a);
			};
			const side = back => {
				const L = [];
				let y0 = ny(ang(xf, m.uc[1], back)) - 0.008;
				const yR = roof(X1, F.c(m.sh[1])[1] + (back ? -0.02 : 0.02)) - 0.014;
				for (let i = 0; i <= 12; i++) {
					const t = i / 12;
					const y = lerp(y0, yR, t);
					const x = lerp(xf, X1, smooth(0, 0.9, t));
					const a = ang(x, y, back);
					const p = at(a, y);
					L.push([
						[p[0], y, p[2]],
						[sin(a), 0.9 * smooth(0.7, 1, t), cos(a)],
					]);
				}
				return L;
			};
			const f = side(0);
			const b = side(1);
			const z0 = f[12][0][2];
			const z1 = b[12][0][2];
			const top = [];
			for (let i = 1; i < 8; i++) {
				const z = lerp(z0, z1, i / 8);
				const x = X1;
				top.push([
					[x, max(roof(x, z), lerp(f[12][0][1], b[12][0][1], i / 8)), z],
					[0.25, 1, lerp(0.45, -0.45, i / 8)],
				]);
			}
			const all = [...f, ...top, ...b.reverse()];
			P = all.map(q => q[0]);
			N = all.map(q => q[1]);
		}
		const calm = L =>
			L.map((v, i) => (i && i < L.length - 1 ? v.map((e, k) => (L[i - 1][k] + 2 * e + L[i + 1][k]) / 4) : v));
		for (let i = 0; i < 3; i++) {
			const q = calm(P);
			P = q.map((v, k) => [v[0], max(v[1], P[k][1] - 0.001), v[2]]);
			N = calm(N);
		}
		return P.map((p, i) => [p, norm(N[i])]);
	};
	const nv = K.neck || w < 0.008 ? 2 : 6;
	const R = Array.from({ length: nv + 1 }, (_, i) => path((i / nv) * 2 - 1));
	const n = R[0].length - 1;
	for (const s of K.only ? [1] : [1, -1])
		c.sheet({
			nu: 44,
			nv,
			inn: 'all',
			solid: 1,
			th: 0.0022,
			sg: 1,
			r: K.r,
			ri: K.r,
			c: null,
			P: (u, v) => {
				const x = clamp(s > 0 ? u : 1 - u) * n;
				const i = min(n - 1, floor(x));
				const f = x - i;
				const L = R[round(clamp(v) * nv)];
				const p = [0, 1, 2].map(k => lerp(L[i][0][k], L[i + 1][0][k], f));
				const q = norm([0, 1, 2].map(k => lerp(L[i][1][k], L[i + 1][1][k], f)));
				const g = [0, 1, 2].map(
					k => p[k] + q[k] * (w > 0.012 ? lerp(0.005, 0.0085, bump(u, 0.5, 0.4)) : 0.0045),
				);
				return on([p[0] * s, p[1], p[2]], [g[0] * s, g[1], g[2]]);
			},
		});
}
export function torsoGarment(m, c, o) {
	if (PULL && !o.pl) pullEdges(m, o, c);
	if (o.over === LEG && (ctx.list || []).some(p => p.bib)) o.tuckin = 1;
	const tw = tuckY(m);
	if (o.tuckin) o.hem = max(o.hem, tw - 0.018);
	if (o.pl?.top) o.arm = 0;
	const { sh, wr, ax, nk } = m;
	const off = o.off;
	const hem = o.hem;
	const ny = neckOf(m, o);
	const nu = o.nu || 56;
	const nv = o.nv || 26;
	const op = o.open || 0;
	const wide = o.wide || 0;
	const F = m.trunk;
	const hk = o.hip || 0;
	let SE = null;
	const opv = v => op * (o.opv ? o.opv(v) : 1);
	const sl = !op && o.pl && !o.onlyArms && o.pl.slit in SLITS ? SLITS[o.pl.slit] : null;
	const slT = sl === null ? 0 : slitTop(m, o.pl, hem, o.hang);
	const slG = v => {
		const y = lerp(hem, nk[1], v);
		return y > slT ? -0.022 : gape(slT - hem) * smooth(slT, hem, y) - 0.022 * smooth(slT - 0.03, slT, y);
	};
	const A = (u, v = 0) =>
		SE ? SE[0] + lerp(SE[2] * slG(v), TAU - SE[1] * slG(v), u) : op ? lerp(opv(v), TAU - opv(v), u) : TAU * u;
	const W = {};
	const wk = a => {
		const k = a.toFixed(5);
		return (W[k] ||= walk(m, a, hem + (o.tail ? o.tail(a) : 0), ny(a), F));
	};
	const HP = {};
	const hold = (a, y) => {
		if (y > m.crotch + 0.02) return 0;
		const k = a.toFixed(3);
		let h = HP[k];
		if (h === undefined) {
			h = 0;
			for (let q = m.crotch - 0.02; q < m.crotch + 0.11; q += 0.01) h = max(h, F.r(q, a));
			HP[k] = h;
		}
		return max(0, h - F.r(y, a)) * smooth(m.crotch + 0.02, m.crotch - 0.07, y);
	};
	const D = (u, v) => {
		const a = A(u, v);
		const p = wk(a)(v);
		const y = p[1];
		const low = smooth(m.uc[1] + 0.03, m.waist, y);
		let d =
			off +
			wide * 0.05 * low +
			(o.hang
				? hold(a, y) + (o.flare || 0) * clamp((m.crotch + 0.02 - y) / max(0.08, m.crotch + 0.02 - hem)) ** 1.1
				: (o.flare || 0) *
						(o.fitted
							? smooth(m.crotch + 0.055, min(hem, m.crotch - 0.12), y) ** 1.25
							: smooth(m.waist + 0.05, hem, y) ** 1.2) +
					(o.fitted ? hold(a, y) : 0));
		d += (o.fold ?? 0.5) * 0.01 * wob(a, y) * smooth(m.uc[1] + 0.02, m.waist + 0.05, y) * (o.puff ? 0.4 : 1);
		if (o.puff)
			d += o.puff * abs(sin(((y - (o.rollY ?? hem)) * PI) / 0.062)) ** 0.6 * smooth(ny(a), ny(a) - 0.07, y);
		if (o.blouse) d += o.blouse * bump(y, hem + 0.055, 0.045);
		if (o.nip) d -= o.nip * bump(y, m.waist + 0.03, 0.06);
		if (o.D) d += o.D(a, y, v);
		if (o.pl) d = max(0.0045, d + pullBody(m, o, y));
		if (o.over && y < m.crotch + 0.06)
			d = max(
				d,
				lerp(
					d,
					(o.ds
						? (() => {
								let s = 0;
								for (const e of [-0.06, -0.03, 0, 0.03, 0.06])
									for (const q of [-0.3, -0.15, 0, 0.15, 0.3]) s += max(0, bulge(m, o.over, y + e, a + q));
								return underCoat(s / 25) + 0.006;
							})()
						: bulge(m, o.over, y, a)) + (o.clear ?? 0.006),
					smooth(m.crotch + 0.06, m.crotch - 0.01, y),
				) + (o.w ? (o.hang ? 0.003 : 0.005) * smooth(m.hip[1] + 0.02, m.crotch - 0.06, y) : 0),
			);
		if (o.neckIn) d = lerp(0.0062, d, smooth(ny(a) - 0.001, ny(a) - 0.034, y));
		if (o.tuckin) d = lerp(0.0015, d, smooth(tw - 0.004, tw + 0.05, y));
		return d;
	};

	if (sl !== null) {
		const at = a => {
			const p = wk(a)(0);
			const l = wk(a - 0.03)(0);
			const r = wk(a + 0.03)(0);
			const x = r[0] - l[0];
			const z = r[2] - l[2];
			const n = hypot(x, z) || 1;
			const d = D((((a % TAU) + TAU) % TAU) / TAU, 0);
			return atan2(p[0] - (z / n) * d, p[2] + (x / n) * d - F.c(p[1])[1]);
		};
		const off1 = (a, q) => {
			const r = at(a) - q;
			return atan2(sin(r), cos(r));
		};
		const dirOf = q => {
			let a = q;
			for (let i = 0; i < 6; i++) {
				const e = off1(a, q);
				const s = clamp((off1(a + 0.05, q) - e) / 0.05, 0.25, 4);
				a -= clamp(e / s, -0.4, 0.4);
			}
			return a;
		};
		const c0 = dirOf(sl);
		SE = [
			c0,
			clamp((c0 - dirOf(sl - 0.26)) / 0.26, 0.3, 3.2),
			clamp((dirOf(sl + 0.26) - c0) / 0.26, 0.3, 3.2),
		];
	}
	const a0 = c.p.length;
	if (!o.onlyArms)
		c.sheet({
			nu,
			nv,
			pat: 0.84,
			wrap: !op && sl === null,
			w: o.w ? p => (p[1] < o.wy ? o.w(p) : null) : null,
			P: (u, v) => wk(A(u, v))(v),
			D,
			ds: o.ds || 0,
			th: o.th ?? ((u, v) => 0.0012 + 0.0038 * smooth(0.99, 0.8, v)),
			r: o.r || 0,
			post: p => {
				if (o.draped || armOn(o, p[0])) return p;
				const l = m.ax + 0.014 + 0.5 * smooth(m.sh[1] - 0.13, m.sh[1] - 0.17, p[1]);
				return abs(p[0]) > l ? [sign(p[0]) * l, p[1], p[2]] : p;
			},
			ri: o.ri ?? 2,
			inn: op || sl !== null ? 'all' : 4,
			sg: 0,
			c: v => {
				const y = lerp(hem, nk[1], v);
				return [0, y, F.c(y)[1]];
			},
		});
	if (sl !== null) c.hangs = { ...c.hangs, slit: sl, slitTop: slT, slitCut: 1 };
	if (o.pl && !o.onlyArms && (pl(o.pl, 'flare') > 0 || pl(o.pl, 'waist') > 0))
		c.hangs = {
			...c.hangs,
			extra: y => max(0, pullBody(m, o, y)),
			keep: (fat, a) => (o.hang ? flareKeep(m, hem, fat, pl(o.pl, 'flare') * 0.095, a) : 1),
		};
	const Q = c.last;
	c.surf = (a, v) => {
		a = ((a % TAU) + TAU) % TAU;
		v = clamp(v);
		const u = clamp(
			SE
				? (((((a - SE[0]) % TAU) + TAU) % TAU) - SE[2] * slG(v)) / (TAU - (SE[1] + SE[2]) * slG(v))
				: op
					? (a - opv(v)) / (TAU - 2 * opv(v))
					: a / TAU,
		);
		const x = u * nu;
		const y = v * nv;
		const i = min(nu - 1, floor(x));
		const j = min(nv - 1, floor(y));
		const s = x - i;
		const t = y - j;
		const mix = X =>
			[0, 1, 2].map(k =>
				lerp(
					lerp(X[j * Q.W + i][k], X[j * Q.W + i + 1][k], s),
					lerp(X[(j + 1) * Q.W + i][k], X[(j + 1) * Q.W + i + 1][k], s),
					t,
				),
			);
		return [on(mix(Q.B), mix(Q.G)), norm(mix(Q.N))];
	}; // the finished surface, for trims
	c.vAt = (a, y) => {
		let y0 = c.surf(a, 0)[0][1];
		if (y <= y0) return 0;
		for (let j = 1; j <= nv; j++) {
			const y1 = c.surf(a, j / nv)[0][1];
			if (y1 >= y) return (j - 1 + (y - y0) / (y1 - y0 || 1)) / nv;
			y0 = y1;
		}
		return 1;
	};
	if (o.pl?.top && !o.onlyArms) {
		const e = upperEdge(m, o.pl, 1);
		c.topEdge = [e[0] - 0.01, e[1] - 0.01, max(e[2] - 0.01, e[3]), F.c(e[1])[1]];
		const q = c.last;
		upperStraps(m, c, o.pl.top, ny);
		c.last = q;
	}
	for (const [s1, sd] of Array.isArray(o.arm)
		? [
				[o.arm[0], 1],
				[o.arm[1], -1],
			]
		: [[o.arm, 0]])
		if (s1) {
			const x0 = sh[0] - 0.012;
			const x1 = lerp(sh[0], wr[0], s1);
			const full = o.sleeve || 0;
			const ns = o.ns || max(8, round(26 * s1));
			const cs = o.cuffIn || 0;
			const cap = c => {
				const g = c.last;
				const ring = g.G.slice(0, g.W);
				const mid = [0, 1, 2].map(k => ring.slice(0, -1).reduce((s, p) => s + p[k], 0) / (g.W - 1));
				const wt = ring.map(p => m.near(...p, { legs: SEAT(m) }));
				c.sheet({
					nu: g.nu,
					nv: 5,
					wrap: 1,
					inn: 0,
					bot: false,
					top: false,
					sg: 0,
					r: typeof o.rs === 'function' ? o.rs(0.5, 0.3, ns) : (o.rs ?? 0),
					c: () => [mid[0] + 0.03, mid[1], mid[2]],
					w: (p, u) => wt[round(u * g.nu)],
					P: (u, v) => {
						const p = ring[round(u * g.nu)];
						const t = sin((v * PI) / 2);
						const q = mid.map((x, k) => lerp(x, p[k], t));
						q[0] = lerp(mid[0], p[0], t) - 0.014 * cos((v * PI) / 2);
						return q;
					},
				});
			};
			const put = fn => (sd ? c.one(fn, sd) : c.half(fn));
			const armP = (u, v) => {
				const x = lerp(x0, x1, v);
				const a = TAU * u;
				const r = m.arm.r(max(x, sh[0] + 0.045), a) * lerp(1.02, 1, smooth(0, 0.2, v));
				const q = m.armC(x);
				return [x, q[1] + r * cos(a), q[0] + r * sin(a)];
			};
			put(c => {
				c.sheet({
					nu: 28,
					nv: ns,
					w: o.pl?.puff > 0 ? (p, u, v) => m.near(...armP(u % 1, v), { legs: SEAT(m) }) : null,
					pat: 0.3,
					wrap: 1,
					inn: 3,
					top: true,
					bot: false,
					th: 0.0045,
					r: typeof o.rs === 'function' ? (u, v) => o.rs(u, v, ns) : () => o.rs ?? 0,
					ri: o.ri ?? 2,
					c: v => {
						const x = lerp(x0, x1, v);
						const q = m.armC(x);
						return [x, q[1], q[0]];
					},
					P: (u, v) => {
						const x = lerp(x0, x1, v);
						const a = TAU * u;
						const r = m.arm.r(max(x, sh[0] + 0.045), a) * lerp(1.02, 1, smooth(0, 0.2, v));
						const q = m.armC(x);
						return [x, q[1] + r * cos(a), q[0] + r * sin(a)];
					},
					D: (u, v) => {
						const a = TAU * u;
						const x = lerp(x0, x1, v);
						const t = v * s1;
						let d =
							off * lerp(0.35, 1, smooth(ax - 0.006, ax + 0.03, x)) * (o.tightArm ? 0.7 : 1) +
							full * 0.045 * smooth(0.02, 0.45, v) * (1 - 0.3 * smooth(0.8, 1, v));
						if (o.kim)
							d +=
								o.kim *
								(0.022 * smooth(0.1, 0.6, v) + 0.082 * max(0, -cos(a)) ** 2.2 * smooth(0.42, 0.98, v)) *
								(1 - 0.45 * abs(sin(a)));
						if (o.bell) d += o.bell * 0.1 * smooth(0.42, 1, v) ** 1.4;
						if (o.balloon)
							d +=
								o.balloon *
								(o.balloonAt
									? 0.058 * bump(v, o.balloonAt, 0.3) * smooth(1, 0.86, v)
									: 0.052 * sin(PI * clamp(v * 1.04)) ** 0.65);
						d += full * 0.012 * max(0, -cos(a)) * smooth(0.1, 0.5, v);
						const el = (m.el[0] - sh[0]) / (wr[0] - sh[0]);
						d +=
							(o.foldArm ?? 0.5) *
							(0.0075 * sin(t * 62 + a * 2) * bump(t, el, 0.13) +
								0.006 * wob(a, x * 1.5) * smooth(0.05, 0.3, v)) *
							(s1 > 0.3 ? 1 : 0.4);
						if (o.puff) d += o.puff * 0.85 * abs(sin(v * PI * (s1 / 0.115))) ** 0.6 * smooth(0, 0.12, v);
						if (cs)
							d = lerp(
								d,
								max(off * 0.3 + 0.004, o.over ? wornArm(m, x, a) - m.arm.r(x, a) + 0.003 : 0),
								smooth(1 - 0.15 / s1, 1 - 0.085 / s1, v) * cs,
							);
						if (o.pl) {
							const pe = puffTo(o.pl);
							if (o.pl.puff > 0)
								d = lerp(
									d,
									0.0045,
									clamp(o.pl.puff * 3) * smooth(pe - 0.05, pe + 0.01, v) * smooth(pe + 0.16, pe + 0.07, v),
								);
							d = max(0.003, d + pullArm(o.pl, v, a));
						}
						return d;
					},
				});
				cap(c);
			});
		}
	return c;
}
const coverTop = (m, o, hide) => {
	const seen = hide && !(ctx.list || []).some(p => p.key === 'legs' && !p.skirt) ? m.waist - 0.03 : -9;
	const ny = neckOf(m, o);
	const op = o.open || 0;
	return (x, y, z, skin) => {
		const a = abs(x);
		const arm = armOn(o, x);
		const x1 = lerp(m.sh[0], m.wr[0], arm);
		const lift =
			(hide ? (skin === false ? 0.08 : 0.046) : 0) * lerp(0.35, 1, smooth(m.ch[1], m.waist - 0.02, o.hem));
		if ((skin !== false && y < seen) || (hide && o.low && y < m.waist - 0.03)) return -1;
		if ((o.bell || o.kim || o.sleeve > 0.3) && a > m.el[0] - 0.02 && y > m.sh[1] - 0.2) return -1;
		if (arm && a > m.ax + 0.004 && y > m.sh[1] - 0.14)
			return min(x1 - a - (hide && arm < 0.9 ? 0.026 : 0), 0.2);
		const side =
			!arm && y > m.sh[1] - 0.15 ? m.ax + 0.018 + 0.013 * smooth(m.sh[1] - 0.025, m.sh[1] - 0.065, y) - a : 9;
		if (side < 0) return -0.01;
		const th = atan2(x, z - m.trunk.c(y)[1]);
		let d = min(
			y -
				(o.low ? max(o.low, o.hem) : o.tuckin ? max(o.hem, tuckY(m) + 0.022) : o.hem) -
				(o.low ? 0 : lift) -
				(o.tail ? o.tail(th) : 0),
			ny(th) - y - (hide && skin !== false ? 0.031 : 0),
		);
		d = min(d, side);
		if (op) d = min(d, (abs(th) - op) * 0.11);
		return d;
	};
};
// A knitted band: hem, cuff or collar
export const ribs = (c, P, o) =>
	c.sheet({
		nu: o.nu || 56,
		nv: 4,
		wrap: o.wrap !== false,
		inn: 'all',
		th: o.th || 0.006,
		r: o.r ?? 1,
		ri: o.r ?? 1,
		P,
		D: (u, v) => (o.d || 0) + 0.0045 * sin(v * PI),
		c: o.c,
		w: o.w,
	});
const lenY = (m, k) =>
	k >= 0 ? lerp(m.waist - 0.075, m.crotch - 0.06, k) : lerp(m.waist - 0.075, m.ch[1] + 0.075, -k); // hem height from a -1..1 slider

// joints of its own for anything that hangs free
// Skirts and coat skirts
const kneeShare = (m, y) => {
	let T = m.kneeT;
	if (!T) {
		T = m.kneeT = [];
		const sk = m.sk;
		const a = [];
		const b = [];
		for (let i = 0; i < sk.n; i++) {
			const Y = sk.pos[i * 3 + 1];
			if (Y > m.crotch || Y < m.an[1] || sk.pos[i * 3] < 0) continue;
			const k = round(Y / 0.02);
			for (let e = 0; e < 4; e++) {
				const v = sk.sw[i * 4 + e];
				const n = sk.bones[sk.si[i * 4 + e]] || '';
				b[k] = (b[k] || 0) + v;
				if (/LowerLeg|Foot/.test(n)) a[k] = (a[k] || 0) + v;
			}
		}
		for (let k = 0; k < 60; k++) T[k] = b[k] ? (a[k] || 0) / b[k] : k * 0.02 < m.kn[1] ? 1 : 0;
	}
	const f = y / 0.02;
	const k = floor(f);
	return lerp(T[k] ?? 0, T[k + 1] ?? 0, f - k);
};
export function sway(m, key, o) {
	const { n = 12, y1, a0 = 0, a1 = TAU, rad } = o;
	const y0 = max(o.y0 ?? m.crotch - 0.02, y1 + 0.06);
	const full = a1 - a0 > TAU - 0.01;
	const kn = m.kn[1];
	const runs =
		y1 > kn - 0.07
			? [[y0, y1, 'Upper']]
			: [
					[y0, kn + 0.02, 'Upper'],
					[kn - 0.03, y1, 'Lower'],
				];
	const A = i => (full ? ((i + 0.5) / n) * TAU : lerp(a0, a1, i / (n - 1)));
	const bones = [];
	const roots = [];
	const id = (r, i, j) => key + r + ':' + i + ':' + j;
	runs.forEach(([a, b, lim], r) => {
		for (let i = 0; i < n; i++) {
			const q = A(i);
			const pr = !full && min(i, n - 1 - i) < 1 ? H('C_Hips') : H((sin(q) > 0 ? 'L_' : 'R_') + lim + 'Leg');
			for (let j = 0; j < 2; j++)
				bones.push({ id: id(r, i, j), at: rad(q, lerp(a, b, j / 2)), parent: j ? id(r, i, 0) : pr });
			bones.push({ id: id(r, i, 2) + '_end', at: rad(q, b), parent: id(r, i, 1) });
			roots.push(id(r, i, 0));
		}
	});
	const w = p => {
		const W = {};
		const addw = (k, v) => {
			if (v > 0.002) W[k] = (W[k] || 0) + v;
		};
		const y = p[1];
		const x = abs(p[0]);
		const mw = lerp(0.032, o.mid ?? 0.07, smooth(m.crotch, m.crotch - 0.24, y));
		const t = smooth(-mw, mw, p[0]);
		const fr = smooth(-0.01, 0.06, p[2] - m.trunk.c(max(y, m.crotch))[1]);
		const low = smooth(m.crotch + 0.02 - 0.055 * fr, m.crotch - 0.05 - 0.055 * fr, y);
		const ks =
			kneeShare(m, y) *
			lerp(0.95, 0.55, smooth(-0.3, 0.6, (p[2] - m.legC(max(y, m.an[1]))[1]) / (hypot(p[0], p[2]) + 0.02)));
		let own = 0;
		let R = 0;
		runs.forEach(([a, b], r) => {
			const last = r === runs.length - 1;
			const e = smooth(a, lerp(a, b, 0.7), y) * (last ? 1 : smooth(b - 0.01, b + 0.06, y));
			if (e > own) {
				own = e;
				R = r;
			}
		});
		const edge = full
			? 0
			: smooth(0.95, 0.3, abs(atan2(p[0], p[2] - m.trunk.c(max(y, m.crotch))[1]))) *
				smooth(m.crotch + 0.1, m.crotch, y);
		own *= (o.free ?? 0.8) * (1 - 0.75 * edge);
		const base0 = 1 - own;
		const keep = edge * 0.55;
		const base = base0 * (1 - keep);
		if (keep > 0) addw(H('C_Hips'), base0 * keep);
		if (low < 1) {
			const SW = { ...SKIRTW, legs: lerp(1, 0.92 * smooth(m.hip[1] + 0.09, m.crotch - 0.03, y), fr) };
			const sd = (s, k) => {
				if (k > 0)
					for (const [b, v] of m.near(s * max(x, 0.012), y, p[2], SW)) addw(b, v * k * base * (1 - low));
			};
			const u = smooth(-0.05, 0.05, p[0]);
			if (y > m.crotch + 0.05) for (const [b, v] of m.near(...p, SW)) addw(b, v * base * (1 - low));
			else {
				sd(1, u);
				sd(-1, 1 - u);
			}
		}
		if (low > 0)
			for (const [s, k] of [
				['L', t],
				['R', 1 - t],
			]) {
				addw(H(s + '_UpperLeg'), k * (1 - ks * (1 - edge)) * base * low);
				addw(H(s + '_LowerLeg'), k * ks * (1 - edge) * base * low);
			}
		if (own > 0) {
			const a = atan2(p[0], p[2] - m.trunk.c(max(y, m.crotch))[1]);
			const [ya, yb] = runs[R];
			const j = smooth(lerp(ya, yb, 0.35), lerp(ya, yb, 0.75), y);
			let q = (((a - a0) % TAU) + TAU) % TAU;
			if (!full && q > a1 - a0 + (TAU - (a1 - a0)) / 2) q = 0;
			q = full ? ((q / TAU) * n - 0.5 + n) % n : min((q / (a1 - a0)) * (n - 1), n - 1);
			const i = floor(q);
			const u = q - i;
			for (const [ci, cw] of [
				[i % n, 1 - u],
				[full ? (i + 1) % n : min(n - 1, i + 1), u],
			]) {
				addw(id(R, ci, 0), own * cw * (1 - j));
				addw(id(R, ci, 1), own * cw * j);
			}
		}
		const l = Object.entries(W)
			.sort((x, y) => y[1] - x[1])
			.slice(0, 4);
		const s = l.reduce((x, y) => x + y[1], 0) || 1;
		return l.map(([k, v]) => [k, v / s]);
	};
	return {
		w,
		more: {
			addBones: bones,
			springs: [{ bones: roots, stiff: o.stiff ?? 0.1, drag: 0.35, grav: 0, what: 'wing ' + key }],
		},
	};
} // 'wing': springy, no colliders, no sag
// n columns of joints from y0 down to y1, spread over the angles a0..a1
const SKIRTW = { no: /Hand|Arm|Foot|Toe/ }; // above the first joint a skirt or coat moves exactly like the skin under it
export function hang(m, key, o) {
	const { n, y0, y1, js = 3, a0 = 0, a1 = TAU, rad, up } = o;
	const full = a1 - a0 > TAU - 0.01;
	const F = m.trunk;
	const bones = [];
	const cols = [];
	const id = (i, j) => key + ':' + i + ':' + j;
	const A = i => (full ? ((i + 0.5) / n) * TAU : lerp(a0, a1, n > 1 ? i / (n - 1) : 0.5));
	const Y = j => lerp(y0, y1, j / js);
	for (let i = 0; i < n; i++) {
		const a = A(i);
		const x = sin(a);
		let p =
			o.parent ||
			(o.legs ? (abs(x) < 0.06 ? H('C_Hips') : H((x > 0 ? 'L' : 'R') + '_UpperLeg')) : H('C_Hips'));
		for (let j = 0; j < js; j++) {
			const q = rad(a, Y(j));
			bones.push({ id: id(i, j), at: q, parent: p });
			p = id(i, j);
		}
		bones.push({ id: id(i, js) + '_end', at: rad(a, Y(js)), parent: p });
		cols.push(id(i, 0));
	}
	const w = (p, a = atan2(p[0], p[2] - F.c(clamp(p[1], y1, y0))[1])) => {
		const f = clamp((y0 - p[1]) / (y0 - y1)) * js;
		const own = smooth(y0 + (o.soft ?? 0.02), y0 - (o.ramp ?? 0.06), p[1]) * (o.free ?? 1);
		const W = {};
		const addw = (k, v) => {
			if (v > 0.002) W[k] = (W[k] || 0) + v;
		};
		if (own < 1) {
			const nr = o.near || SKIRTW;
			const t = o.legs && p[1] < m.crotch + 0.05 ? smooth(-0.055, 0.055, p[0]) : p[0] > 0 ? 1 : 0;
			const x = abs(p[0]);
			if (t > 0)
				for (const [b, v] of m.near(t < 1 ? max(x, 0.02) : p[0], p[1], p[2], nr))
					addw(b, v * (1 - own) * (t < 1 ? t : 1));
			if (t < 1)
				for (const [b, v] of m.near(t > 0 ? -max(x, 0.02) : p[0], p[1], p[2], nr))
					addw(b, v * (1 - own) * (t > 0 ? 1 - t : 1));
		}
		if (own > 0) {
			let q = (((a - a0) % TAU) + TAU) % TAU;
			if (!full && q > a1 - a0 + (TAU - (a1 - a0)) / 2) q = 0;
			q = full ? ((q / TAU) * n - 0.5 + n) % n : n < 2 ? 0 : min((q / (a1 - a0)) * (n - 1), n - 1);
			const i = floor(q);
			const t = smooth(0, 1, q - i);
			const g = f - 0.5;
			const j = clamp(floor(g), 0, js - 1);
			const e = min(js - 1, j + 1);
			const s = clamp(g - j);
			for (const [ci, cw] of [
				[i % n, 1 - t],
				[full ? (i + 1) % n : min(n - 1, i + 1), t],
			]) {
				addw(id(ci, j), own * cw * (1 - s));
				addw(id(ci, e), own * cw * s);
			}
		}
		const l = Object.entries(W)
			.sort((x, y) => y[1] - x[1])
			.slice(0, 4);
		const s = l.reduce((x, y) => x + y[1], 0) || 1;
		return l.map(([k, v]) => [k, v / s]);
	};
	return {
		w,
		more: {
			addBones: bones,
			springs: [
				{
					bones: cols,
					stiff: o.stiff ?? 0.35,
					drag: o.drag ?? 0.35,
					grav: o.grav ?? 0.3,
					what: o.what || 'Skirt ' + key,
				},
			],
		},
	};
}

const M = J => measure(ctx.bodies.get(J));
const done = (c, key, layer, cover, more = {}, near) =>
	c.prim(
		key,
		{ layer, cover, crotch: c.m.crotch, ...(c.topEdge ? { topEdge: c.topEdge } : {}), ...more },
		near,
	);
const SEAT = m => (m.seat ||= y => lerp(0.92, 0.3, smooth(m.crotch - 0.01, m.waist - 0.02, y)));
const tuckY = m => (ctx.list || []).find(p => p.key === 'legs' && p.topY)?.topY ?? m.waist;
// left and right may differ: 'none', 'short', 'long' or a number from -1 to 1
const sideLen = (v, a) =>
	v === undefined
		? a
		: v === 'none'
			? 0
			: v === 'short'
				? 0.4
				: v === 'long'
					? 0.965
					: clamp(0.68 + v * 0.29, 0.16, 0.985);
const armsOf = (o, a) =>
	o.left === undefined && o.right === undefined ? a : [sideLen(o.left, a), sideLen(o.right, a)];
const armOn = (o, x) => (Array.isArray(o.arm) ? o.arm[x > 0 ? 0 : 1] : o.arm || 0);
const LEG = /^(legs|belt)$/;
const S = (o, k, d = 0) => clamp(o[k] ?? d, -1, 1);

// Outer radius of the parts already placed, around the trunk or around one leg
let TABS = new WeakMap();
function wornTab(m, key, leg) {
	const l = ctx.list;
	if (!l) return null;
	let t = TABS.get(l);
	if (!t) TABS.set(l, (t = {}));
	const k = key.source + (leg ? 'L' : 'T') + l.length;
	if (t[k]) return t[k];
	const T = { h: 0.012, n: 36, rows: {} };
	for (const p of l) {
		if (!key.test(p.key) || p.kind !== 'cloth') continue;
		const add1 = (x, y, z) => {
			if (leg && x <= 0) return;
			const c = leg ? m.legC(max(y, m.an[1])) : m.trunk.c(y);
			const a = atan2(x - (leg ? c[0] : 0), z - c[1]);
			const R = hypot(x - (leg ? c[0] : 0), z - c[1]);
			if (!leg && abs(x) > m.ax && y > m.sh[1] - 0.17) return;
			const i = floor(y / T.h);
			const b = round(((a / TAU + 1) % 1) * T.n) % T.n;
			const q = (T.rows[i] ||= new Float32Array(T.n));
			if (R > q[b]) q[b] = R;
		};
		const P = p.pos;
		const I = p.idx;
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const c = I[i + 2] * 3;
			for (const [f, g, h] of [
				[1, 0, 0],
				[0.5, 0.5, 0],
				[0.5, 0, 0.5],
				[0, 0.5, 0.5],
				[0.34, 0.33, 0.33],
			])
				add1(
					P[a] * f + P[b] * g + P[c] * h,
					P[a + 1] * f + P[b + 1] * g + P[c + 1] * h,
					P[a + 2] * f + P[b + 2] * g + P[c + 2] * h,
				);
		}
	}
	return (t[k] = T);
}
const worn = (m, key, y, a, leg = 0, up = 1, dn = 1) => {
	const T = wornTab(m, key, leg);
	if (!T) return 0;
	const k = floor(y / T.h);
	const b = round(((a / TAU + 2) % 1) * T.n);
	let r = 0;
	for (let i = -dn; i <= up; i++) {
		const q = T.rows[k + i];
		if (q) for (let e = -1; e <= 1; e++) r = max(r, q[(b + e + T.n) % T.n]);
	}
	return r;
};

let ARMS = new WeakMap();
function wornArm(m, x, a) {
	const l = ctx.list;
	if (!l) return 0;
	let t = ARMS.get(l);
	if (!t || t.n !== l.length) {
		t = { n: l.length, rows: {}, any: 0 };
		ARMS.set(l, t);
		for (const p of l) {
			if (p.key !== 'top' || p.kind !== 'cloth') continue;
			for (let i = 0; i < p.n; i++) {
				const X = p.pos[i * 3];
				const Y = p.pos[i * 3 + 1];
				if (X < m.sh[0] + 0.02 || Y < m.sh[1] - 0.2) continue;
				const c = m.armC(X);
				const z = p.pos[i * 3 + 2] - c[0];
				const y = Y - c[1];
				const k = floor(X / 0.016);
				const b = round(((atan2(z, y) / TAU + 1) % 1) * 20) % 20;
				(t.rows[k] ||= new Float32Array(20))[b] = max(t.rows[k][b], hypot(z, y));
				t.any = 1;
			}
		}
	}
	if (!t.any) return 0;
	const k = floor(x / 0.016);
	const b = round(((a / TAU + 2) % 1) * 20);
	let r = 0;
	for (let i = -2; i <= 2; i++)
		for (let e = -1; e <= 1; e++) r = max(r, (t.rows[k + i]?.[(b + e + 20) % 20] || 0) - abs(i) * 0.003);
	return r;
}
// How far the layers underneath push a loose garment out
let BULGE = new WeakMap();
function bulge(m, key, y, a) {
	const l = ctx.list;
	if (!l) return -1;
	let t = BULGE.get(l);
	if (!t) BULGE.set(l, (t = {}));
	const k = key.source + l.length;
	let T = t[k];
	if (!T) {
		const n = 36;
		const h = 0.012;
		const y0 = m.an[1];
		const y1 = m.sh[1] - 0.055;
		const R = round((y1 - y0) / h);
		const E = Array.from({ length: R + 1 }, (_, i) =>
			Float32Array.from({ length: n }, (_, b) => {
				const yy = y0 + i * h;
				const q = worn(m, key, yy, (b / n) * TAU, 0, 1, 1);
				return q ? q - m.trunk.r(yy, (b / n) * TAU) : -1;
			}),
		);
		let any = 0;
		for (const e of E) for (const v of e) if (v > -1) any = 1;
		if (any) {
			for (let p = 0; p < 2; p++)
				for (let i = 0; i <= R; i++) {
					const c = E[i].slice();
					for (let b = 0; b < n; b++) E[i][b] = max(c[b], c[(b + 1) % n] - 0.004, c[(b + n - 1) % n] - 0.004);
				}
			for (let i = 1; i <= R; i++) for (let b = 0; b < n; b++) E[i][b] = max(E[i][b], E[i - 1][b] - h * 0.34);
			for (let i = R - 1; i >= 0; i--)
				for (let b = 0; b < n; b++) E[i][b] = max(E[i][b], E[i + 1][b] - h * 0.06);
			for (let p = 0; p < 2; p++) {
				const C = E.map(e => e.slice());
				for (let i = 0; i <= R; i++)
					for (let b = 0; b < n; b++)
						E[i][b] =
							(C[i][b] * 2 +
								C[i][(b + 1) % n] +
								C[i][(b + n - 1) % n] +
								C[max(0, i - 1)][b] +
								C[min(R, i + 1)][b]) /
							6;
			}
		}
		T = t[k] = { n, h, y0, R, E, any };
	}
	if (!T.any) return -1;
	const hi = y > T.y0 + T.R * T.h ? 1 - 0.35 * smooth(0, 0.06, y - T.y0 - T.R * T.h) : 1;
	const f = clamp((y - T.y0) / T.h, 0, T.R - 0.001);
	const i = floor(f);
	const q = ((((a / TAU) % 1) + 1) % 1) * T.n;
	const b = floor(q) % T.n;
	const c = (b + 1) % T.n;
	const s = f - i;
	const u = q - floor(q);
	const e = lerp(lerp(T.E[i][b], T.E[i][c], u), lerp(T.E[i + 1][b], T.E[i + 1][c], u), s);
	return e > 0 ? (hi < 1 ? min(e, 0.024) * hi : e) : e;
}

// legs
export const LEGS = {
	harem: {
		off: 0.01,
		d: [
			[0, 0.012],
			[0.28, 0.05],
			[0.62, 0.078],
			[0.88, 0.066],
			[1, 0.03],
		],
		cuff: 1,
		wrap: 1,
	},
	hotpants: {
		off: 0.0056,
		d: [
			[0, 0],
			[1, 0.0025],
		],
		end: 0.135,
	},
	swim: {
		off: 0.007,
		d: [
			[0, 0.002],
			[0.4, 0.007],
			[1, 0.012],
		],
		end: 0.34,
	},
	hakama: {
		off: 0.012,
		d: [
			[0, 0.02],
			[0.25, 0.06],
			[0.6, 0.095],
			[1, 0.12],
		],
		pleat: 0.016,
	},
	straight: {
		off: 0.007,
		d: [
			[0, 0],
			[0.45, 0.002],
			[0.62, 0.005],
			[1, 0.007],
		],
	},
	slim: {
		off: 0.0048,
		d: [
			[0, 0],
			[1, 0.001],
		],
	},
	baggy: {
		off: 0.012,
		d: [
			[0, 0.008],
			[0.35, 0.028],
			[0.7, 0.038],
			[1, 0.034],
		],
	},
	jogger: {
		off: 0.009,
		d: [
			[0, 0.002],
			[0.45, 0.011],
			[0.8, 0.017],
			[1, 0.01],
		],
		cuff: 1,
	},
	pyjama: {
		off: 0.01,
		d: [
			[0, 0.004],
			[0.5, 0.013],
			[1, 0.022],
		],
	},
	flare: {
		off: 0.006,
		d: [
			[0, 0],
			[0.5, 0.003],
			[1, 0.07],
		],
	},
	shorts: {
		off: 0.007,
		d: [
			[0, 0.002],
			[0.4, 0.006],
			[1, 0.011],
		],
		end: 0.52,
	},
	short: {
		off: 0.007,
		d: [
			[0, 0.002],
			[0.3, 0.005],
			[1, 0.01],
		],
		end: 0.26,
	},
	capri: {
		off: 0.006,
		d: [
			[0, 0],
			[1, 0.006],
		],
		end: 0.74,
	},
};
const shod = (p, sd) => p.key === 'shoes' && (!sd || !p.one || p.one === sd); // sd: only what the foot of this side wears, see z/sides.js
const bootTop = (m, sd) => max(...ctx.list.filter(p => shod(p, sd) && p.boot).map(p => p.boot));
const shoeTop = (m, sd) => {
	const l = ctx.list;
	let y = 0;
	for (const p of l || []) if (shod(p, sd)) for (let i = 0; i < p.n; i++) y = max(y, p.pos[i * 3 + 1]);
	return min(y, lerp(m.an[1], m.kn[1], 0.5));
};
const shoeR = (m, y, a) => {
	const r = worn(m, /^shoes$/, y, a, 1, 4, 0);
	return r ? min(r, 0.068 + 0.014 * abs(cos(a))) : 0;
};
function legPoint(m, a, y) {
	const s = sin(a);
	const co = cos(a);
	const k = smooth(m.crotch + 0.05, m.crotch - 0.03, y);
	const c = m.legC(min(y, m.crotch));
	const rl = m.leg.r(min(y, m.crotch - 0.006), a);
	const zc = m.trunk.c(y)[1];
	let X;
	let Z;
	if (s >= 0) {
		const r = m.trunk.r(y, a);
		X = r * s;
		Z = zc + r * co;
	} else {
		X = 0;
		Z = zc + co * m.trunk.r(y, co > 0 ? 0 : PI) * (1 - 0.1 * -s);
	}
	return [lerp(X, c[0] + rl * s, k), y, lerp(Z, c[1] + rl * co, k)];
}
export function legsGarment(m, c, o) {
	const L = o.L || LEGS[o.s] || LEGS.straight;
	const W = m.waist + (o.rise || 0) * 0.062;
	const half = fn => (o.only ? c.one(fn, o.only) : c.half(fn));
	const end = clamp(
		(L.end ?? 1) * (1 + S(o, 'len') * (L.end ? 0.55 : 0.0)) + (L.end ? 0 : min(0, S(o, 'len')) * 0.55),
		0.1,
		1,
	);
	const booted = (ctx.list || []).some(p => shod(p, o.only) && p.boot) ? bootTop(m, o.only) : 0;
	const cuff = (o.cuff ?? L.cuff) && !booted;
	const top = o.s === 'slim' || o.s === 'jogger' ? shoeTop(m, o.only) : 0;
	const yE = lerp(m.crotch, o.s === 'slim' && top ? top + 0.003 : m.an[1] + (cuff ? 0.062 : -0.012), end);
	const bag = S(o, 'bag');
	const loose = L.d[L.d.length - 1][1] > 0.009 || bag > 0.2 ? 1 : 0;
	const P = prof(L.d.map(([a, b]) => [a, b]));
	const long = end > 0.97 && !cuff;
	const nv = max(12, round(40 * lerp(0.35, 1, end)));
	const tv = 1.0;
	const gather = o.gather || 0;
	const fl = o.flare || 0;
	const hemUp = long && !booted && o.s !== 'slim' ? 0.034 : 0;
	const YE = a => yE + hemUp * max(0, cos(a)) ** 2; // the front breaks on the instep
	const D = (u, v) => {
		const a = TAU * u;
		const y = lerp(YE(a), W, v);
		const q = clamp((m.crotch - y) / (m.crotch - m.an[1]));
		const dn = clamp((W - y) / (W - yE));
		const inn = max(0, -sin(a));
		const hipk = smooth(W, m.crotch - 0.02, y);
		let d =
			lerp(L.off + P(clamp(q * (L.end ? 1 / end : 1))) * (1 + max(0, bag) * 0.9), 0.0055, max(0, -bag)) +
			max(0, bag) * (0.012 + 0.022 * hipk * q) +
			fl * 0.06 * smooth(0.45, 1, q) ** 1.4;
		d = lerp(0.0058, d, smooth(W + 0.001, W - 0.06, y));
		d *= 1 - inn * 0.55 * smooth(m.crotch - 0.28, m.crotch - 0.02, y);
		const lo = smooth(0.55, 1, dn) * (long ? 1 : 0.25);
		const k = loose
			? 0.35 + max(0, bag) * 0.6 + (L.d[L.d.length - 1][1] > 0.03 ? 0.35 : 0)
			: 0.1 * (1 + min(0, bag));
		d +=
			(o.fold ?? 0.6) *
			(k * 0.009 * sin(y * 118 + sin(a * 2 + 0.6) * 1.7) * lo +
				0.006 * wob(a, y * 1.3) * hipk * k +
				(loose ? 0.005 : 0.0018) * sin(y * 92 + a) * bump(y, m.kn[1] - 0.01, 0.045));
		if (L.pleat)
			d += L.pleat * (abs((((a * 7) / TAU) % 1) - 0.5) * 2 - 0.5) * smooth(W - 0.02, m.crotch - 0.12, y);
		d = lerp(
			d,
			0.006 + max(0, d) * 0.3,
			max(cuff ? smooth(yE + 0.045, yE + 0.004, y) : 0, gather * smooth(yE + 0.06, yE, y)),
		);
		if (long && !booted && o.s !== 'slim' && y < m.kn[1]) {
			const h = shoeR(m, YE(a) + 0.012, a);
			if (h) {
				const t = clamp((m.kn[1] + 0.02 - y) / (m.kn[1] - YE(a) - 0.02));
				const rk = m.leg.r(m.kn[1] + 0.02, a) + L.off + 0.004;
				d = lerp(d, max(d, lerp(rk, h + 0.006, t) - m.leg.r(y, a)), smooth(m.kn[1], m.kn[1] - 0.13, y));
			}
		} // a straight line from knee to hem
		if (booted) return max(0.0045, lerp(0.0055, d, smooth(booted - 0.006, booted + 0.055, y)));
		{
			const r = shoeR(m, y, a);
			if (r && !cuff) d = max(d, (r + 0.006 - m.leg.r(min(y, m.crotch - 0.006), a)) * 1.12);
		}
		return max(0.0045, d);
	};
	const post = p => {
		const lim =
			p[1] > m.crotch
				? 0
				: 0.0025 * smooth(m.crotch, m.crotch - 0.03, p[1]) +
					0.0055 * smooth(m.crotch - 0.1, m.crotch - 0.24, p[1]);
		return p[0] < lim ? [lim, p[1], p[2]] : p;
	};
	half(c =>
		c.sheet({
			nu: 48,
			nv,
			pat: 0.42,
			soft: 7,
			wrap: 1,
			inn: 4,
			top: true,
			bot: true,
			ds: loose ? 4 : 2,
			th: 0.005,
			r: o.r || ((u, v) => 0),
			ri: 2,
			c: v => {
				const y = lerp(yE, W, v);
				const q = m.legC(min(y, m.crotch));
				return [y > m.crotch ? 0.05 : q[0], y, q[1]];
			},
			P: (u, v) => legPoint(m, TAU * u, lerp(YE(TAU * u), W, v)),
			D,
			post,
		}),
	);
	const at = (a, y, k = 0) => {
		a = ((a % TAU) + TAU) % TAU;
		const p = legPoint(m, a, y);
		const q = m.legC(min(y, m.crotch));
		const n = norm([p[0] - q[0], 0, p[2] - q[1]]);
		return on(p, post(add(p, n, D(a / TAU, clamp((y - YE(a)) / (W - YE(a)))) + k)));
	};
	if (cuff)
		half(c =>
			ribs(
				c,
				(u, v) => {
					const a = TAU * u;
					const y = yE + 0.01 - lerp(0.044, 0, v);
					const k = m.legC(max(y, m.an[1]));
					const r = m.leg.r(max(y, m.an[1] + 0.01), a);
					return [k[0] + r * sin(a), y, k[1] + r * cos(a)];
				},
				{ nu: 32, d: 0.007, r: 1 },
			),
		);
	if (o.hem === 'fray')
		half(c =>
			c.sheet({
				nu: 96,
				nv: 2,
				wrap: 1,
				inn: 'all',
				solid: 1,
				th: 0.0015,
				r: 6,
				ri: 6,
				sg: 0,
				c: () => [m.legC(yE)[0], yE, m.legC(yE)[1]],
				P: (u, v) => {
					const j = round(u * 96);
					return at(
						TAU * u,
						YE(TAU * u) + lerp(-0.004 - (j % 2 ? 0.011 : 0.003) - 0.006 * abs(sin(j * 2.3)), 0.005, v),
						0.0012,
					);
				},
			}),
		);
	if (o.hem === 'fur')
		half(c =>
			c.sheet({
				nu: 60,
				nv: 8,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				r: 6,
				sg: 0,
				c: () => [m.legC(yE)[0], yE, m.legC(yE)[1]],
				P: (u, v) => {
					const t = PI * v;
					const k = 1 + 0.22 * sin(u * TAU * 13 + v * 5) + 0.12 * sin(u * TAU * 7 - v * 9);
					return at(TAU * u, YE(TAU * u) + 0.01 - 0.018 * cos(t), 0.001 + 0.013 * sin(t) * k);
				},
			}),
		);
	if (o.roll || o.hem === 'cuff')
		half(c =>
			c.sheet({
				nu: 36,
				nv: 4,
				wrap: 1,
				inn: 'all',
				th: 0.005,
				r: 2,
				ri: 2,
				c: () => [m.legC(yE)[0], yE, m.legC(yE)[1]],
				P: (u, v) =>
					at(
						TAU * u,
						YE(TAU * u) + lerp(-0.004, o.s === 'hotpants' ? 0.026 : 0.046, v),
						(o.s === 'hotpants' ? 0.0035 : 0.006) + 0.003 * sin(v * PI),
					),
			}),
		);
	const OUT = new Map();
	const outer = (a, y) => {
		const j = round(min(y, W) / 0.006);
		let T = OUT.get(j);
		if (!T) {
			T = new Float32Array(48);
			const zc = m.trunk.c(j * 0.006)[1];
			for (let i = 0; i < 96; i++) {
				const p = at((i / 96) * TAU, min(j * 0.006, W));
				const r = hypot(p[0], p[2] - zc);
				const b = round((atan2(p[0], p[2] - zc) / TAU) * 48);
				for (const e of [b, -b]) {
					const n = ((e % 48) + 48) % 48;
					T[n] = max(T[n], r);
				}
			}
			OUT.set(j, T);
		}
		const f = ((((a / TAU) % 1) + 1) % 1) * 48;
		const i = floor(f);
		return max(T[i % 48], T[(i + 1) % 48], T[(i + 47) % 48] * 0.985);
	}; // the real outside of the trousers, seen from the waist
	if (L.wrap && o.only !== -1)
		for (const [y0, y1, k, tilt] of [
			[-0.085, -0.02, 0.01, 0.01],
			[-0.045, 0.022, 0.0135, -0.012],
		])
			c.sheet({
				nu: 64,
				nv: 6,
				wrap: 1,
				inn: 'all',
				solid: 1,
				th: 0.003,
				r: 4,
				ri: 4,
				sg: 0,
				c: () => [0, W, m.trunk.c(W)[1]],
				P: (u, v) => {
					const a = TAU * u;
					const y = W + lerp(y0, y1, v) + tilt * sin(a);
					const f = m.trunk.r(y, a);
					const z = m.trunk.c(y)[1];
					const q =
						max(f + k, max(outer(a, y - 0.008), outer(a, y), outer(a, y + 0.008)) + k - 0.0055) +
						0.004 +
						0.0022 * sin(v * PI * 3 + a * 2);
					return on([f * sin(a), y, z + f * cos(a)], [q * sin(a), y, z + q * cos(a)]);
				},
			});
	if (o.band !== false && !L.wrap && o.only !== -1)
		ribs(
			c,
			(u, v) => {
				const a = TAU * u;
				const y = W + lerp(-0.03, 0.006, v);
				const r = m.trunk.r(y, a);
				const q = m.trunk.c(y);
				return [r * sin(a), y, q[1] + r * cos(a)];
			},
			{ nu: 60, d: 0.0078, r: 1 },
		);
	return { c, yE, W, D, at };
}
const legCover =
	(m, y0, y1, up = 0) =>
	(x, y, z) =>
		abs(x) > 0.3 && y > m.sh[1] - 0.2 ? -1 : min(y - y0, y1 - up - y);
const NOFOOT = { no: /Foot|Toe|Hand|Lower_?Arm/, s: 0.024 };

// second skin: cut from the real body surface

export function skinCut(m, c, o) {
	const sk = m.sk;
	const P = sk.pos;
	const N = sk.nor;
	const I = sk.idx;
	const off = o.off ?? 0.003;
	const th = o.th ?? 0.003;
	const side = o.side || 0;
	const V = [];
	const bn = sk.bones.map(n =>
		/Bust/.test(n) ? H('C_UpperChest') : /Skirt/.test(n) ? H((/_L_/.test(n) ? 'L' : 'R') + '_UpperLeg') : n,
	);
	const memo = new Map();
	const get = i => {
		let v = memo.get(i);
		if (!v) {
			const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
			const w = {};
			for (let e = 0; e < 4; e++)
				if (sk.sw[i * 4 + e]) {
					const b = bn[sk.si[i * 4 + e]];
					w[b] = (w[b] || 0) + sk.sw[i * 4 + e];
				}
			v = { p, n: norm([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]), w, k: o.keep(...p) };
			memo.set(i, v);
		}
		return v;
	};
	const cut = (a, b) => ({ ...mid(a, b, a.k / (a.k - b.k)), k: 0 });
	const mid = (a, b, t) => {
		const w = {};
		for (const [q, f] of [
			[a, 1 - t],
			[b, t],
		])
			for (const n in q.w) w[n] = (w[n] || 0) + q.w[n] * f;
		return {
			p: a.p.map((x, i) => lerp(x, b.p[i], t)),
			n: norm(a.n.map((x, i) => lerp(x, b.n[i], t))),
			w,
			k: lerp(a.k, b.k, t),
		};
	}; // o.rk: above 0 is the second colour, cut along the line, so the edge has no teeth
	const key = v => v.p.map(x => round(x * 2e4)).join();
	const idx = new Map();
	const D = o.D || (() => 0);
	const put = v => {
		const k = key(v);
		let i = idx.get(k);
		if (i === undefined) {
			const n = v.n;
			const l = Object.entries(v.w)
				.sort((a, b) => b[1] - a[1])
				.slice(0, 4);
			const s = l.reduce((a, b) => a + b[1], 0);
			i = c.v(
				add(v.p, n, off + D(...v.p)),
				n,
				v.k < 0.004 ? 1 : 0,
				l.map(([b, w]) => [b, w / s]),
				v.p,
			);
			idx.set(k, i);
		}
		return i;
	};
	const edges = new Map();
	const small = o.nails ? null : nailTris(m);
	const r = o.r || (() => 0);
	for (let i = 0; i < I.length; i += 3) {
		if (small?.has(i)) continue;
		const t = [get(I[i]), get(I[i + 1]), get(I[i + 2])];
		if (side && (t[0].p[0] + t[1].p[0] + t[2].p[0]) * side < 0) continue;
		if (t.every(v => v.k <= 0)) continue;
		let poly = [];
		for (let e = 0; e < 3; e++) {
			const a = t[e];
			const b = t[(e + 1) % 3];
			if (a.k > 0) poly.push(a);
			if (a.k > 0 !== b.k > 0) poly.push(cut(a, b));
		}
		const parts = !o.rk
			? [[poly, null]]
			: [
					[1, 1],
					[-1, 0],
				]
					.map(([sg, rg]) => {
						const out = [];
						for (let e = 0; e < poly.length; e++) {
							const a = poly[e];
							const b = poly[(e + 1) % poly.length];
							const x = o.rk(...a.p) * sg;
							const y = o.rk(...b.p) * sg;
							if (x >= 0) out.push(a);
							if (x * y < 0) out.push(mid(a, b, x / (x - y)));
						}
						return [out, rg];
					})
					.filter(e => e[0].length > 2);
		for (const [poly, rk] of parts) {
			const q = poly.map(put);
			const cen = [0, 1, 2].map(k => poly.reduce((s, v) => s + v.p[k], 0) / poly.length);
			const rg = rk ?? r(...cen);
			for (let e = 1; e < q.length - 1; e++) {
				if (q[0] === q[e] || q[e] === q[e + 1] || q[0] === q[e + 1]) continue;
				c.f(q[0], q[e], q[e + 1], rg);
				for (const [x, y] of [
					[q[0], q[e]],
					[q[e], q[e + 1]],
					[q[e + 1], q[0]],
				]) {
					const k = min(x, y) + '_' + max(x, y);
					const g = edges.get(k);
					g ? g.n++ : edges.set(k, { n: 1, x, y, rg });
				}
			}
		}
	}
	for (const { n, x, y, rg } of edges.values())
		if (n === 1) {
			const inn = k => c.v(add(c.p[k], c.n[k], -th), c.n[k], 1, c.w[k], c.b[k]);
			const a = inn(x);
			const b = inn(y);
			c.rim[x] = c.rim[y] = 1;
			c.q(y, x, a, b, o.rr ?? rg);
		}
	return c;
}
function nailTris(m) {
	if (m.nails) return m.nails;
	const sk = m.sk;
	const w = [];
	const id = new Map();
	for (let i = 0; i < sk.n; i++) {
		const k = [0, 1, 2].map(c => round(sk.pos[i * 3 + c] * 2e4)).join();
		if (!id.has(k)) id.set(k, i);
		w.push(id.get(k));
	}
	const f = i => {
		while (w[i] !== i) i = w[i] = w[w[i]];
		return i;
	};
	for (let i = 0; i < sk.idx.length; i += 3) for (const e of [1, 2]) w[f(sk.idx[i + e])] = f(sk.idx[i]);
	const c = {};
	for (let i = 0; i < sk.idx.length; i += 3) c[f(sk.idx[i])] = (c[f(sk.idx[i])] || 0) + 1;
	const s = new Set();
	for (let i = 0; i < sk.idx.length; i += 3) if (c[f(sk.idx[i])] < 60) s.add(i);
	return (m.nails = s);
}
const armT = (m, x) => (abs(x) - m.sh[0]) / (m.wr[0] - m.sh[0]);
const isArm = (m, x, y) => abs(x) > m.ax + 0.004 && y > m.sh[1] - 0.15;
const legT = (m, y) => (y - m.an[1]) / (m.crotch - m.an[1]); // 0 ankle, 1 crotch
const second = (m, key, o, layer = LAYER.skin) => {
	const c = new Cloth(m);
	skinCut(m, c, o);
	return done(c, key, layer, (x, y, z) => {
		const k = o.keep(x, y, z);
		return o.side && x * o.side < 0 ? -1 : k;
	});
};
const pickSide = o => (o.side === 'left' ? 1 : o.side === 'right' ? -1 : 0);

export const WEAR = {
	// second skin
	gloves(J, o = {}) {
		const m = M(J);
		const t0 = lerp(m.sh[0], m.wr[0], clamp(0.93 - (S(o, 'len') + (o.long ? 0.55 : 0)) * 0.55, 0.3, 0.99));
		const f1 = J[H('L_Middle2')][0] - 0.004;
		const cut = o.fingerless;
		return second(m, 'gloves', {
			side: pickSide(o),
			off: 0.0032,
			rr: 1,
			nails: !cut ? undefined : 1,
			keep: (x, y, z) => {
				const a = abs(x);
				if (y < m.sh[1] - 0.2) return -1;
				let k = a - t0;
				if (cut) {
					const th = z > J[H('L_Thumb2')][2] - 0.004 && a < J[H('L_Index1')][0] + 0.02;
					k = min(k, th ? J[H('L_Thumb3')][0] - 0.012 - a : f1 - a);
				}
				return k;
			},
			rk: x => t0 + 0.02 - abs(x),
			D: x => 0.0022 * smooth(t0 + 0.022, t0 + 0.016, abs(x)),
		});
	},
	wraps(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const leg = o.at === 'shin';
		const L = S(o, 'len');
		const x0 = leg ? lerp(m.an[1], m.kn[1], 0.1) : lerp(m.sh[0], m.wr[0], 0.975);
		const x1 = leg ? lerp(m.an[1], m.kn[1], 0.72 + L * 0.24) : lerp(m.sh[0], m.wr[0], 0.62 - L * 0.22);
		const len = abs(x1 - x0);
		const wd = 0.023;
		const turns = max(2, round(len / 0.0155));
		const sd = pickSide(o);
		const w1 = 1 + (turns * 0.0155 - len) / len;
		const strip = c =>
			c.sheet({
				nu: turns * 20,
				nv: 2,
				wrap: 0,
				inn: 0,
				top: true,
				bot: true,
				th: 0.002,
				r: (u, v) => (floor(u * turns) % 3 === 1 ? 1 : 0),
				sg: 0,
				c: null,
				P: (u, v) => {
					const a = u * turns * TAU;
					const t = lerp(x0, x1, clamp(u * (1 - wd / len) + (v * wd) / len));
					const f = leg ? m.leg : m.arm;
					const r0 = f.r(t, a);
					const q = f.c(t);
					const at = r =>
						leg ? [q[0] + r * sin(a), t, q[1] + r * cos(a)] : [t, q[1] + r * cos(a), q[0] + r * sin(a)];
					return on(at(r0), at(r0 + 0.0045 + 0.0028 * (1 - v)));
				},
			});
		c.half(strip);
		if (sd) c.keep(sd);
		return done(c, 'wraps', LAYER.skin, (x, y, z) => {
			if (sd && x * sd < 0) return -1;
			return leg
				? abs(x) > 0.3
					? -1
					: min(y - x0, x1 - y)
				: y < m.sh[1] - 0.2
					? -1
					: min(abs(x) - x1, x0 - abs(x));
		});
	},
	tights(J, o = {}) {
		const m = M(J);
		const top = o.stocking
			? lerp(m.kn[1] + 0.02, m.crotch - 0.03, clamp(0.72 + S(o, 'len') * 0.28))
			: m.waist + 0.004;
		const bot = o.foot === false || o.legging ? m.an[1] + 0.02 : -1;
		return second(m, 'tights', {
			off: 0.0026,
			D: (x, y) => -0.0017 * smooth(m.an[1] + 0.03, m.an[1] - 0.01, y),
			rr: 1,
			side: pickSide(o),
			keep: (x, y) => (abs(x) > 0.35 ? -1 : min(top - y, y - bot)),
			rk: (x, y) => y - top + 0.022,
		});
	},
	tank(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const sz = S(o, 'size');
		const ah = m.ax + 0.012;
		const q = {
			nape: !o.turtle,
			hem: lenY(m, S(o, 'len', 0.12)),
			off: ease(sz, 0.0045, 0.0058, 0.018),
			wide: ease(sz, 0, 0.01, 0.45),
			neck: o.neck || 'scoop',
			over: LEG,
			tuckin: o.tuckin,
			r: (u, v) => (v > 1 - 1.05 / 26 ? 1 : 0),
			fold: ease(sz, 0.05, 0.2, 0.6),
		};
		torsoGarment(m, c, q);
		return done(
			c,
			'top',
			LAYER.top,
			coverTop(m, q),
			{
				round: roundNeck(q),
				hide: coverTop(m, q, 1),
				off: q.off,
				drape: { hem: q.hem, side: ease(sz, 3.4, 2.0, 0.25), tuck: q.tuckin && tuckY(m), fit: S(o, 'fit') },
			},
			{ legs: SEAT(m) },
		);
	},
	// tops
	tee(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const a = clamp((o.crop ? 0.34 : 0.4) + S(o, 'slv') * 0.3, 0.12, 0.97);
		const sz = S(o, 'size');
		const q = {
			nape: !o.turtle,
			hem: lenY(m, o.crop ? clamp(-0.58 + S(o, 'len') * 0.4, -1, 0) : S(o, 'len', 0.18)),
			off: ease(sz, 0.0045, 0.0062, o.crop ? 0.0095 : 0.02),
			wide: ease(sz, 0, 0.02, o.crop ? 0.22 : 0.5),
			over: LEG,
			tuckin: o.tuckin,
			neck: o.neck || 'crew',
			arm: armsOf(o, a),
			balloon: o.puff && o.puff !== 'bell' ? 1 : 0,
			balloonAt: o.puff === 'bishop' ? 0.8 : 0,
			bell: o.puff === 'bell' ? 1 : 0,
			sleeve: ease(sz, 0, 0.03, 0.24),
			rs: (u, v, n) => (v > 1 - 1.05 / n ? 1 : 3),
			r: (u, v) => (v > 1 - 1.05 / 26 || (v < 1.05 / 26 && o.trim !== false) ? 1 : 0),
			fold: ease(sz, 0.05, 0.28, 0.6),
			foldArm: ease(sz, 0.05, 0.25, 0.6),
		};
		torsoGarment(m, c, q);
		return done(
			c,
			'top',
			LAYER.top,
			coverTop(m, q),
			{
				round: roundNeck(q),
				hide: coverTop(m, q, 1),
				off: q.off,
				drape: { hem: q.hem, side: ease(sz, 3.4, 2.0, 0.25), tuck: q.tuckin && tuckY(m), fit: S(o, 'fit') },
			},
			{ legs: SEAT(m) },
		);
	},
	longsleeve(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const sz = S(o, 'size');
		const a = clamp(0.965 + min(0, S(o, 'slv')) * 0.5, 0.3, 0.985);
		const q = {
			nape: !o.turtle,
			hem: lenY(m, S(o, 'len', 0.1)),
			off: ease(sz, 0.0045, 0.006, 0.018),
			wide: ease(sz, 0, 0.02, 0.45),
			over: LEG,
			tuckin: o.tuckin,
			neckIn: o.turtle,
			ri: o.turtle ? 0 : 2,
			neck: o.turtle ? 'high' : o.neck || 'crew',
			arm: armsOf(o, a),
			balloon: o.puff && o.puff !== 'bell' ? 1 : 0,
			balloonAt: o.puff === 'bishop' ? 0.8 : 0,
			bell: o.puff === 'bell' ? 1 : 0,
			sleeve: ease(sz, 0, 0.02, 0.32),
			cuffIn: o.puff === 'bell' ? 0 : 0.9,
			foldArm: ease(sz, 0.05, 0.28, 0.6),
			rs: (u, v, n) => (v > 1 - 1.6 / 25 ? 1 : 3),
			r: (u, v) => ((v > 1 - 1.05 / 26 && !o.turtle) || v < 1.05 / 26 ? 1 : 0),
			fold: ease(sz, 0.05, 0.25, 0.6),
		};
		torsoGarment(m, c, q);
		if (o.turtle) turtle(m, c, o);
		return done(
			c,
			'top',
			LAYER.top,
			coverTop(m, q),
			{
				round: roundNeck(q),
				hide: coverTop(m, q, 1),
				off: q.off,
				drape: { hem: q.hem, side: ease(sz, 3.4, 2.0, 0.25), tuck: q.tuckin && tuckY(m), fit: S(o, 'fit') },
			},
			{ legs: SEAT(m) },
		);
	},
	sweater(J, o = {}) {
		if (o.turtle) return WEAR.longsleeve(J, o);
		/* a turtleneck is a close top */ const m = M(J);
		const c = new Cloth(m);
		const sz = S(o, 'size');
		const a = clamp(0.955 + min(0, S(o, 'slv')) * 0.5, 0.3, 0.98);
		const q = {
			nape: !o.turtle,
			hem: lenY(m, S(o, 'len', 0.05)),
			off: ease(sz, 0.0055, 0.0092, 0.024),
			wide: ease(sz, 0, 0.04, 0.6),
			blouse: ease(sz, 0, 0.002, 0.012),
			over: LEG,
			tuckin: o.tuckin,
			neckIn: o.turtle,
			neck: o.turtle ? 'high' : o.neck || 'crew',
			arm: armsOf(o, a),
			balloon: o.puff && o.puff !== 'bell' ? 1 : 0,
			balloonAt: o.puff === 'bishop' ? 0.8 : 0,
			bell: o.puff === 'bell' ? 1 : 0,
			sleeve: ease(sz, 0.005, 0.05, 0.48),
			cuffIn: o.puff === 'bell' ? 0 : 1,
			foldArm: ease(sz, 0.1, 0.4, 0.8),
			rs: (u, v, n) => (v > 1 - 2.1 / 25 ? 1 : 3),
			r: (u, v) => ((v > 1 - 1.05 / 26 && !o.turtle) || v < 2.05 / 26 ? 1 : 0),
			fold: ease(sz, 0.1, 0.35, 0.8),
		};
		torsoGarment(m, c, q);
		if (o.turtle) turtle(m, c, { ...o, fat: 1 });
		return done(
			c,
			'top',
			LAYER.top,
			coverTop(m, q),
			{
				round: roundNeck(q),
				hide: coverTop(m, q, 1),
				off: q.off,
				drape: {
					hem: q.hem,
					side: ease(sz, 3, 0.8, 0.25),
					rib: 1,
					tuck: q.tuckin && tuckY(m),
					fit: S(o, 'fit'),
				},
			},
			{ legs: SEAT(m) },
		);
	},
	// legs
	trousers(J, o = {}) {
		const openHem = /^(slim|jogger)$/.test(o.s) ? 0.045 : o.s === 'hotpants' ? 0.04 : 0.13;
		const m = M(J);
		const c = new Cloth(m);
		const two =
			o.lenL !== undefined || o.lenR !== undefined || (ctx.list || []).some(p => p.key === 'shoes' && p.one);
		const base = {
			...o,
			s: o.s || 'straight',
			...(o.s === 'harem' ? { L: { ...LEGS.harem, end: { knee: 0.56, calf: 0.78 }[o.tie] } } : {}),
		};
		const g = legsGarment(m, c, two ? { ...base, len: o.lenL ?? o.len, only: 1 } : base);
		const g2 = two ? legsGarment(m, c, { ...base, len: o.lenR ?? o.len, only: -1 }) : g;
		if (o.pocket) pockets(m, c, g, o);
		if (o.knee) kneePads(m, c, g, o);
		return done(
			c,
			'legs',
			LAYER.legs,
			(x, y, z) => legCover(m, x > 0 ? g.yE : g2.yE, g.W)(x, y, z),
			{
				hide: (x, y, z) => legCover(m, (x > 0 ? g.yE : g2.yE) + openHem, g.W, 0.035)(x, y, z),
				topY: g.W,
				bib: o.bib,
			},
			NOFOOT,
		);
	},
	skirt(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const k = o.s || 'pleats';
		const W = m.waist + (o.high ? 0.05 : 0);
		const L =
			{ pleats: 0.36, ruffle: 0.35, long: 0.7, mini: 0.32, mermaid: 0.74, slit: 0.72 }[k] *
			(1 + S(o, 'len') * 0.45);
		const pq = PULL;
		const y0 = W - L;
		const up = pq ? max(0, pl(pq, 'hem')) : 0; /* shorter is left to the Length option */
		const stop = pq ? max(y0, suitLeg(m)) : 0;
		const y1 =
			up > 0
				? lerp(y0, min(y0, m.an[1] + 0.025), up)
				: up < 0
					? lerp(y0, min(max(y0, m.crotch - 0.02), stop), -up)
					: y0;
		const LN = pq ? pullLine(pq) : null;
		const YB = LN ? q => min(y1 + LN(q), stop) : null;
		const fl =
			(pq ? max(-0.02, pl(pq, 'flare') * 0.13) : 0) +
			{ pleats: 0.055, ruffle: 0.07, long: 0.12, mini: 0.035, mermaid: 0.13, slit: 0.05 }[k] *
				(1 + S(o, 'size') * 0.7);
		const n = { pleats: 22, ruffle: 11, long: 9, mini: 7, mermaid: 10, slit: 6 }[k];
		const slitAt =
			PULL && PULL.slit in SLITS
				? SLITS[PULL.slit]
				: o.slit === 'left'
					? PI / 2
					: o.slit === 'right'
						? -PI / 2
						: k === 'slit'
							? PI / 2
							: null;
		const under = o.over ? new Map() : null;
		const base = (a, y) => m.trunk.r(y, a) + (under ? max(0, bulge(m, /^legs$/, y, a)) : 0);
		const H1 = sway(m, o.over ? 'overpleat' : 'pleat', {
			y1: pq ? max(m.an[1] - 0.01, y1 - 0.085 * abs(pl(pq, 'slant')) - 0.115 * max(0, pl(pq, 'back'))) : y1,
			mid: k === 'mini' ? 0.06 : 0.105,
			rad: (a, y) => {
				const r = base(a, y) + 0.007 + fl * smooth(m.crotch + 0.05, min(y1, m.crotch - 0.1), y);
				return [r * sin(a), y, m.trunk.c(y)[1] + r * cos(a)];
			},
			stiff: k === 'long' ? 0 : 0.15,
		});
		const open = y => smooth(m.crotch + 0.045, min(y1, m.crotch - 0.09), y);
		const tier = (ya, yb, f0, f1, amp, r, nn, ph) =>
			c.sheet({
				nu: LN?.n && yb === y1 ? LN.n * (pq.edge === 'scallop' ? 9 : 6) : k === 'pleats' ? nn * 4 : nn * 8,
				nv: k === 'mermaid' || slitAt !== null || LN ? 22 : 10,
				pat: 0.84,
				wrap: slitAt === null,
				inn: 'all',
				th: 0.004,
				r,
				ri: 2,
				c: v => {
					const y = lerp(yb, ya, v);
					return [0, y, m.trunk.c(y)[1]];
				},
				w: p => H1.w(p),
				P: (u, v) => {
					let y = lerp(yb, ya, v);
					const g =
						slitAt === null
							? 0
							: pq && pq.slit in SLITS
								? gape(slitTop(m, pq, y1, 1) - y1) * smooth(slitTop(m, pq, y1, 1), y1, y) -
									0.02 * smooth(slitTop(m, pq, y1, 1) - 0.03, slitTop(m, pq, y1, 1), y)
								: 0.3 * smooth(m.crotch - 0.1, y1, y) + 0.012;
					const a = slitAt === null ? TAU * u : slitAt + g + u * (TAU - 2 * g);
					const q = 1 - v;
					if (YB && yb === y1) y = lerp(YB(a), ya, v);
					const w =
						k === 'pleats'
							? ((u * nn) % 1 < 0.5 ? ((u * nn) % 1) * 2 : 2 - ((u * nn) % 1) * 2) * 2 - 1
							: sin(a * nn + ph);
					const rr =
						k === 'mermaid'
							? max(
									base(a, y) + 0.011 + (f1 - 0.014) * smooth(m.kn[1] + 0.1, y1, y) ** 1.3,
									base(a, min(W, y + 0.02)) * 0,
								) +
								amp * 1.6 * w * smooth(m.kn[1] + 0.06, y1, y)
							: base(a, y) +
								0.0055 +
								(lerp(f0, f1, q ** 0.9) - 0.0055) * lerp(0.12, 1, open(y)) +
								amp * w * smooth(0, 0.5, q) * (k === 'pleats' ? 1 : q) * lerp(0.3, 1, open(y));
					const body = m.trunk.r(y, a);
					const zc = m.trunk.c(y)[1];
					return on(
						[body * sin(a), y, zc + body * cos(a)],
						[rr * sin(a), y + (k === 'ruffle' ? 0.006 * cos(a * nn + ph) * q : 0), zc + rr * cos(a)],
					);
				},
			});
		if (o.buttons)
			for (const sd of o.buttons === 2 ? [1, -1] : [0])
				for (let i = 0; i < 4; i++) {
					const y = W - 0.03 - i * (o.high ? 0.03 : 0.045);
					const a = sd * 0.34;
					const z = m.trunk.c(y)[1];
					const f = base(a, y);
					const rr = f + lerp(0.014, 0.014 + fl, clamp((W - y) / L) ** 0.9) + (k === 'pleats' ? 0.01 : 0.008);
					const q = [rr * sin(a), y, z + rr * cos(a)];
					c.add(
						b => b.blob(q, [0.0085, 0.0085, 0.0042], { nu: 14, nv: 8, soft: 1, col: R(5) }),
						p => H1.w(p),
					);
				}
		if (k === 'ruffle') {
			const h = L / 3;
			tier(W - 0.004, W - h * 1.18, 0.014, 0.036 + fl * 0.4, 0.006, 0, 9, 0);
			tier(W - h * 0.7, W - h * 2.12, 0.012 + fl * 0.2, 0.034 + fl * 0.72, 0.0075, 0, 11, 1);
			tier(W - h * 1.6, y1, 0.012 + fl * 0.48, 0.032 + fl, 0.009, 0, 12, 2.2);
		} else
			tier(
				W - (o.high ? 0.046 : 0.004),
				y1,
				0.011,
				0.014 + fl,
				k === 'pleats' ? 0.0085 : k === 'long' || k === 'mermaid' ? 0.014 : 0.006,
				0,
				n,
				0.6,
			);
		ribs(
			c,
			(u, v) => {
				const a = TAU * u;
				const y = W + lerp(o.high ? -0.05 : -0.026, 0.008, v);
				const r = base(a, y);
				return [r * sin(a), y, m.trunk.c(y)[1] + r * cos(a)];
			},
			{ d: 0.007, r: 1 },
		);
		return done(
			c,
			o.over ? 'overskirt' : 'legs',
			o.over ? LAYER.legs + 0.6 : LAYER.legs,
			(x, y) => (abs(x) > 0.35 ? -1 : min(W - y, y - m.crotch)),
			{
				...H1.more,
				skirt: 1,
				...(pq && pl(pq, 'flare') > 0
					? {
							extra: y => pl(pq, 'flare') * 0.13 * smooth(m.crotch + 0.05, min(y1, m.crotch - 0.1), y),
							keep: (fat, a) => flareKeep(m, y1, fat, pl(pq, 'flare') * 0.13, a),
						}
					: {}),
				slit: slitAt,
				...(pq && pq.slit in SLITS ? { slitCut: 1 } : {}),
				slitTop: slitAt === null ? null : pq && pq.slit in SLITS ? slitTop(m, pq, y1, 1) : m.crotch - 0.1,
				topY: W,
				hemY: y1,
				off: 0.007,
				drape: { hem: y1, side: ease(S(o, 'size'), 3.4, 2.8, 0.5) },
				hide: (x, y) => (abs(x) > 0.35 ? -1 : min(W - y, y - (W - 0.034))),
			},
		);
	},
};
// coats and jackets
export const COATS = {
	// off: gap in metres at normal size; tight and loose come from the size slider
	shirt: {
		off: 0.0065,
		len: 0.26,
		wide: 0.02,
		sleeve: 0.03,
		cuffs: 1,
		collar: 'shirt',
		neck: 'crew',
		buttons: 4,
		fold: 0.22,
		pull: 1,
		shirt: 1,
	},
	blouse: {
		off: 0.0065,
		len: 0.12,
		wide: 0.02,
		sleeve: 0.03,
		collar: 'round',
		neck: 'crew',
		buttons: 4,
		fold: 0.25,
		pull: 1,
		shirt: 1,
	},
	waistcoat: {
		off: 0.0058,
		len: 0.12,
		wide: 0,
		collar: 'none',
		neck: 'waistcoat',
		buttons: 5,
		nip: 0.003,
		fold: 0.06,
		arm: 0,
		points: 1,
	},
	peplum: {
		off: 0.006,
		len: 0.62,
		wide: 0,
		collar: 'none',
		neck: 'waistcoat',
		buttons: 5,
		nip: 0.004,
		flare: 0.038,
		fold: 0.05,
		arm: 0,
		frill: 1,
	},
	dbvest: {
		off: 0.006,
		len: 0.14,
		wide: 0,
		collar: 'lapel',
		neck: 'lapel',
		buttons: 3,
		nip: 0.003,
		fold: 0.06,
		arm: 0,
		points: 1,
	},
	polo: {
		off: 0.0065,
		len: 0.18,
		wide: 0.02,
		sleeve: 0.03,
		collar: 'shirt',
		neck: 'crew',
		buttons: 4,
		nb: 2,
		fold: 0.25,
		pull: 1,
		shirt: 1,
		short: 1,
	},
	tunic: {
		off: 0.0062,
		y: 0.84,
		wide: 0.01,
		sleeve: 0.05,
		collar: 'none',
		neck: 'scoop',
		flare: 0.03,
		fold: 0.15,
		pull: 1,
		dress: 1,
	},
	cardigan: {
		off: 0.01,
		len: 0.34,
		wide: 0.05,
		sleeve: 0.05,
		cuffIn: 1,
		rib: 2,
		collar: 'edge',
		neck: 'waistcoat',
		buttons: 5,
		fold: 0.35,
	},
	kimono: {
		off: 0.011,
		y: 0.07,
		wide: 0.01,
		sleeve: 0.12,
		collar: 'cross',
		neck: 'open',
		flare: 0.015,
		fold: 0.3,
		kimono: 1,
	},
	yukata: {
		off: 0.0095,
		y: 0.2,
		wide: 0.01,
		sleeve: 0.1,
		collar: 'cross',
		neck: 'open',
		flare: 0.01,
		fold: 0.25,
		kimono: 0.75,
	},
	lab: {
		off: 0.011,
		y: 0.4,
		wide: 0.02,
		sleeve: 0.045,
		collar: 'lapel',
		neck: 'lapel',
		buttons: 2,
		flare: 0.025,
		fold: 0.25,
		patch: 1,
	},
	officer: {
		off: 0.011,
		y: 0.34,
		wide: 0,
		sleeve: 0.035,
		cuffs: 1,
		collar: 'stand',
		buttons: 3,
		nip: 0.004,
		flare: 0.055,
		fold: 0.15,
		epaulettes: 1,
	},
	suit: {
		off: 0.01,
		len: 0.25,
		wide: 0.04,
		sleeve: 0.05,
		cuffIn: 0.9,
		rib: 1,
		collar: 'stand',
		zip: 1,
		fold: 0.35,
	},
	skisuit: {
		off: 0.014,
		len: 0.25,
		wide: 0.04,
		sleeve: 0.08,
		cuffIn: 0.9,
		rib: 1,
		collar: 'puff',
		zip: 1,
		puff: 0.0085,
		fold: 0,
	},
	poncho: { len: 0.3, collar: 'none', arm: 0, closed: 1, point: 0.1 },
	dress: {
		off: 0.0052,
		y: 0.62,
		wide: 0,
		sleeve: 0.03,
		collar: 'none',
		neck: 'scoop',
		flare: 0.045,
		nip: 0.002,
		fold: 0.15,
		pull: 1,
		dress: 1,
	},
	hoodie: {
		off: 0.0088,
		len: 0.16,
		blouse: 0.0025,
		wide: 0.04,
		sleeve: 0.065,
		cuffIn: 1,
		rib: 2,
		collar: 'hood',
		fold: 0.4,
		pull: 1,
		roo: 1,
		cords: 1,
	},
	bomber: {
		off: 0.0095,
		len: 0.02,
		blouse: 0.003,
		wide: 0.04,
		sleeve: 0.06,
		cuffIn: 1,
		rib: 2,
		collar: 'rib',
		zip: 1,
		fold: 0.4,
	},
	varsity: {
		off: 0.0095,
		len: 0.1,
		blouse: 0.0025,
		wide: 0.04,
		sleeve: 0.06,
		cuffIn: 1,
		rib: 2,
		collar: 'rib',
		buttons: 1,
		fold: 0.35,
	},
	track: {
		off: 0.008,
		len: 0.08,
		wide: 0.02,
		sleeve: 0.035,
		cuffIn: 0.9,
		rib: 1,
		collar: 'pop',
		zip: 1,
		fold: 0.3,
	},
	hooded: {
		off: 0.01,
		len: 0.12,
		blouse: 0.0025,
		wide: 0.04,
		sleeve: 0.065,
		cuffIn: 1,
		rib: 2,
		collar: 'hood',
		zip: 1,
		fold: 0.4,
	},
	puffer: {
		off: 0.005,
		len: 0.04,
		wide: 0.02,
		sleeve: 0.05,
		cuffIn: 0.8,
		rib: 1,
		collar: 'puff',
		zip: 1,
		puff: 0.0135,
		fold: 0,
	},
	denim: {
		off: 0.0088,
		len: -0.08,
		wide: 0.02,
		sleeve: 0.035,
		cuffIn: 0.5,
		rib: 1,
		collar: 'fold',
		buttons: 1,
		fold: 0.25,
	},
	blazer: {
		off: 0.008,
		len: 0.52,
		wide: 0,
		sleeve: 0.03,
		collar: 'lapel',
		neck: 'blazer',
		buttons: 2,
		nip: 0.003,
		fold: 0.05,
	},
	military: {
		off: 0.0088,
		len: 0.3,
		wide: 0,
		sleeve: 0.035,
		cuffs: 1,
		collar: 'stand',
		buttons: 3,
		nip: 0.003,
		flare: 0.012,
		fold: 0.12,
	},
	coat: {
		off: 0.0115,
		y: 0.52,
		wide: 0.02,
		sleeve: 0.045,
		collar: 'lapel',
		neck: 'lapel',
		buttons: 2,
		flare: 0.045,
		fold: 0.25,
	},
	trench: {
		off: 0.0125,
		y: 0.3,
		wide: 0.02,
		sleeve: 0.055,
		collar: 'pop',
		flare: 0.07,
		buttons: 2,
		fold: 0.25,
	},
	robe: {
		off: 0.011,
		y: 0.22,
		wide: 0.03,
		sleeve: 0.16,
		kimono: 0.42,
		collar: 'band',
		flare: 0.05,
		neck: 'open',
		fold: 0.3,
		op: 0.06,
	},
	vest: { off: 0.0062, len: 0.06, wide: 0.01, collar: 'none', neck: 'v', fold: 0.2, zip: 1, arm: 0 },
	puffvest: {
		off: 0.005,
		len: 0.04,
		wide: 0.02,
		collar: 'puff',
		zip: 1,
		puff: 0.0135,
		fold: 0,
		arm: 0,
		rib: 1,
	},
};
Object.assign(WEAR, {
	hoodie(J, o = {}) {
		return WEAR.jacket(J, { ...o, s: 'hoodie' });
	},
	// collar: point | open | round | band | none. sleeves: long | short | none. puff: short | bishop
	shirt(J, o = {}) {
		return WEAR.jacket(J, { ...o, s: 'shirt' });
	},
	blouse(J, o = {}) {
		return WEAR.jacket(J, { puff: 'short', ...o, s: 'blouse' });
	},
	waistcoat(J, o = {}) {
		return WEAR.jacket(J, {
			...o,
			s: o.style === 'double' ? 'dbvest' : o.style === 'peplum' ? 'peplum' : 'waistcoat',
		});
	},
	polo(J, o = {}) {
		return WEAR.jacket(J, { ...o, s: 'polo' });
	},
	tunic(J, o = {}) {
		return WEAR.jacket(J, { sleeves: 'long', ...o, s: 'tunic' });
	},
	// over everything, arms inside
	poncho(J, o = {}) {
		return slung(J, { ...o, s: 'poncho', wear: 'draped' });
	},
	// one piece: s: work | ski. Give it the slot of the trousers
	overalls(J, o = {}) {
		const ski = o.s === 'ski';
		return [
			WEAR.trousers(J, { s: ski ? 'pyjama' : 'straight', len: o.len, bag: o.size, pocket: o.pocket }),
			{
				later: () =>
					WEAR.jacket(J, {
						s: ski ? 'skisuit' : 'suit',
						size: o.size,
						slv: o.slv,
						open: o.open,
						tuckin: 1,
						collar: o.collar,
					}),
			},
		];
	},
	// one piece: a fitted top that opens into a skirt. sleeves: long | short | none
	dress(J, o = {}) {
		return WEAR.jacket(J, { ...o, s: 'dress' });
	},
	jacket(J, o = {}) {
		if (/^(draped|off|one)$/.test(o.wear)) return slung(J, o);
		const m = M(J);
		const c = new Cloth(m);
		const k = o.s || 'bomber';
		const C0 = o.zip && COATS[o.s]?.pull ? { ...COATS[o.s], zip: 1 } : COATS[k];
		const C =
			o.rows && C0.buttons && C0.buttons !== 4
				? { ...C0, buttons: +o.rows === 2 ? 3 : C0.buttons === 3 ? 2 : C0.buttons }
				: C0;
		const top = C.pull;
		const masc = /basem/.test(ctx.bodies.get(J)?.name || '');
		const sz = S(o, 'size');
		const Lh = m.crotch - m.an[1];
		const over = C.pull && !C.dress && !o.tuckin && (ctx.list || []).some(p => p.key === 'legs' && p.skirt);
		const hem = pulledHem(
			m,
			C.y !== undefined
				? lerp(m.an[1], m.crotch, clamp(C.y - S(o, 'len') * 0.38, 0.06, 0.95))
				: lenY(m, clamp((over ? min(C.len, C.shirt ? 0.02 : -0.02) : C.len) + S(o, 'len') * 0.6, -1, 1)),
			C.dress,
		);
		const op = C.zip || C.buttons || !top ? clamp(o.open ?? 0, 0, 1) : 0;
		const long = hem < m.crotch - 0.015 || o.tails;
		const a =
			C.arm === 0 || ((C.dress || C.shirt) && o.sleeves === 'none')
				? 0
				: (C.dress && o.sleeves !== 'long') ||
					  (C.shirt && (o.sleeves === 'short' || o.puff === 'short' || (C.short && o.sleeves !== 'long')))
					? clamp(0.36 + S(o, 'slv') * 0.2, 0.16, 0.6)
					: clamp(0.965 + min(0, S(o, 'slv')) * 0.62, 0.25, 0.985);
		const nv = long ? 34 : 26;
		const ns = max(8, round(26 * a));
		const OP = C.shirt && o.collar === 'open' ? 0 : op > 0.02 || C.op ? op * 0.7 + (C.op || 0) * (1 - op) : 0;
		const tl = o.tails ? 0.3 + S(o, 'tails') * 0.12 : 0;
		const tail = C.frill
			? q => 0.04 * smooth(OP + 0.75, OP + 0.02, abs(atan2(sin(q), cos(q)))) ** 1.6
			: C.points
				? q =>
						-0.03 * bump(abs(atan2(sin(q), cos(q))), 0.2, 0.22) +
						0.01 * smooth(0.6, 1.6, abs(atan2(sin(q), cos(q))))
				: C.shirt && !o.tuckin && !over
					? q => {
							const d = abs(atan2(sin(q), cos(q)));
							return 0.026 * bump(d, 1.57, 0.55);
						}
					: tl
						? q => {
								const d = abs(atan2(sin(q), cos(q)));
								return -tl * smooth(1.25, 2.35, d);
							}
						: null;
		const y0 = o.tails ? m.hip[1] + 0.02 : C.frill ? hem + 0.095 : m.crotch - 0.012;
		const lowest = PULL
			? max(m.an[1] - 0.01, hem - tl - 0.085 * abs(pl(PULL, 'slant')) - 0.115 * max(0, pl(PULL, 'back')))
			: hem - tl;
		const hg =
			long || (C.frill && y0 - hem > 0.08)
				? (o.tails ? hang : sway)(m, o.tails ? 'coat' : top ? 'flap' : 'oflap', {
						n: 12,
						js: 4,
						y0,
						y1: lowest,
						a0: OP,
						a1: OP ? TAU - OP : TAU,
						legs: o.tails ? 0 : 1,
						free: 0.45,
						mid: C.dress ? 0.105 : 0.07,
						rad: (q, y) => {
							const R0 = m.trunk.r(y, q) + C.off + (C.flare || 0) * smooth(m.waist, hem, y);
							return [R0 * sin(q), y, m.trunk.c(y)[1] + R0 * cos(q)];
						},
						what: 'coat',
						stiff: 0.5,
						near: o.tails ? { no: /Hand|LowerArm|Foot/, legs: 0.3 } : SKIRTW,
					})
				: null;
		const q = {
			nape: top && !OP && /^(none|edge|undefined)$/.test(String(o.collar || C.collar)),
			hemDone: 1,
			hem,
			tail,
			open: OP,
			opv: op > 0.02 ? v => lerp(1.12, 0.62, smooth(0.35, 1, v)) : null,
			off: ease(sz, max(0.0045, C.off * 0.6), C.off, C.off + 0.018),
			wide: ease(sz, 0, C.wide || 0, (C.wide || 0) + 0.5),
			blouse: (C.blouse || 0) * ease(sz, 0.2, 1, 2),
			fitted: C.dress || C.y !== undefined,
			hang: C.dress ? 1 : 0,
			flare:
				(C.dress && o.skirt === 'straight'
					? 0.024
					: (C.flare || 0) *
						(C.y !== undefined && !C.dress ? (masc ? 0.15 : 0.55) : C.frill ? 1 - 0.55 * max(0, sz) : 1)) *
				(1 + S(o, 'flare')),
			puff: C.puff,
			rollY: C.puff ? J[H('C_Hips')][1] : undefined,
			nip: masc && C.y !== undefined ? 0 : C.nip,
			neck: C.shirt
				? o.collar === 'open'
					? 'open'
					: 'crew'
				: o.neck ||
					(o.collar === 'lapel' ? 'lapel' : o.collar && /^(lapel|blazer)$/.test(C.neck) ? 'crew' : C.neck) ||
					'crew',
			arm: armsOf(o, a),
			bell: o.puff === 'bell' ? 1 + S(o, 'size') * 0.5 : o.sleeves === 'wide' ? 0.26 : 0,
			sleeve: ease(sz, 0, C.sleeve || 0, (C.sleeve || 0) + 0.38),
			kim: (C.kimono || 0) * (1 + S(o, 'sleeve') * 0.5),
			ds: long ? 4 : 0,
			cuffIn: o.puff === 'bell' || C.kimono ? 0 : o.puff ? 1 : C.shirt && a > 0.7 ? 0.7 : C.cuffIn,
			over: top ? LEG : /^(legs|belt|top)$/,
			clear: top ? 0.008 : 0.0105,
			tuckin: o.tuckin,
			balloon: o.puff && o.puff !== 'bell' ? 1 + S(o, 'size') * 0.4 : 0,
			balloonAt: o.puff === 'bishop' ? 0.8 : 0,
			fold: C.fold,
			D:
				C.dress && o.skirt === 'straight'
					? (q, y) => {
							const t = clamp((m.waist - y) / (m.waist - hem));
							let d = 0;
							for (const [q0, s] of [
								[0.95, 1],
								[0.95, 0.62],
							])
								d +=
									0.013 *
									bump(atan2(sin(q - q0 + 1.5 * s * t), cos(q - q0 + 1.5 * s * t)), 0, 0.16) *
									smooth(0, 0.12, t) *
									smooth(1.02, 0.55, t);
							return d;
						}
					: C.frill
						? (q, y) => 0.009 * sin(q * 9 + 0.4) * smooth(m.waist, hem, y)
						: C.dress && long
							? (q, y) =>
									0.012 *
									(sin(q * 7 + 0.5) * 0.7 + sin(q * 11 + 1.2) * 0.4) *
									smooth(m.crotch - 0.03, lerp(m.crotch, hem, 0.95), y)
							: null,
			nv: C.puff ? 48 : nv,
			nu: C.dress ? 72 : 60,
			foldArm: C.fold,
			w: hg?.w,
			wy: o.tails ? y0 + 0.03 : m.waist,
			r: (u, v) =>
				C.rib > 1 && v < 2.05 / nv
					? 1
					: /^(band|edge)$/.test(C.collar) && (u < 2 / 60 || u > 1 - 2 / 60)
						? 1
						: 0,
			rs: (u, v, n = ns) =>
				o.puff === 'bell'
					? v > 1 - 1.05 / n
						? 1
						: 3
					: (C.cuffs || C.shirt) && v > 1 - (n < 18 ? 1.05 : 3.05) / n
						? o.trim === 0
							? 3
							: 1
						: C.rib && v > 1 - 2.05 / n
							? 1
							: 3,
		};
		if (!top) q.flap = 'oflap';
		torsoGarment(m, c, q);
		const hw = hg ? p => (p[1] < (o.tails ? y0 + 0.03 : m.waist) ? hg.w(p) : null) : null;
		const vis = v => (op > 0.02 ? OP * lerp(1.12, 0.62, smooth(0.35, 1, v)) : OP);
		const at = (ang, y, k = 0) => {
			const [p, n] = c.surf(ang, c.vAt(ang, y));
			return on(p.b || p, add(p, n, k));
		};
		const yN = neckAt(m, q.neck)(OP) - 0.006;
		const strip = (a0, w0, y1, y2, k, r, nu = 1) =>
			c.sheet({
				nu,
				nv: 44,
				inn: 0,
				th: 0.003,
				r,
				sg: 0,
				w: hw,
				c: () => [0, y1, -0.3],
				P: (u, v) => {
					const y = lerp(y1, y2, v);
					const V = c.vAt(a0 < 0 ? TAU - OP : OP, y);
					const s = sign(a0) || 1;
					const b = a0 === 0 ? 0 : vis(V) * s;
					return at(b + (a0 === 0 ? (u - 0.5) * w0 : s * u * w0), y, k);
				},
			});
		if (C.zip) {
			if (op <= 0.02) {
				strip(0, 0.11, hem + 0.004, yN, 0.0048, 1, 4);
				strip(0, 0.042, hem + 0.006, yN - 0.002, 0.0078, 5, 2);
			} else for (const s of [1, -1]) strip(s, 0.045, hem + 0.004, yN, 0.005, 5);
			{
				const q = at(op <= 0.02 ? 0 : OP * 0.8, yN - 0.03, 0.01);
				c.add(b => b.blob(q, [0.005, 0.011, 0.004], { nu: 10, nv: 8, soft: 1, col: R(5) }), null, q);
			}
		}
		if (C.buttons) {
			if (op <= 0.02)
				c.sheet({
					nu: 1,
					nv: 44,
					inn: 0,
					th: 0.003,
					r: 7,
					sg: 0,
					w: hw,
					c: () => [0, hem, -0.3],
					P: (u, v) => {
						const y = lerp(hem + 0.004, yN - 0.004, v);
						const l = C.buttons === 3 ? 0.24 : 0.085;
						return at(l + (u - 0.5) * 0.045, y, 0.0032);
					},
				});
			if (C.buttons === 4) {
				const n = C.nb || 6;
				const y1 = neckAt(m, q.neck)(0) - 0.02;
				const y2 = C.nb ? y1 - 0.045 : max(hem + 0.035, m.crotch + 0.01);
				if (C.nb)
					c.sheet({
						nu: 3,
						nv: 8,
						inn: 0,
						th: 0.002,
						r: 7,
						sg: 0,
						c: () => [0, y1, -0.3],
						P: (u, v) => at((u - 0.5) * 0.16, lerp(y2 - 0.022, y1 + 0.012, v), 0.0016),
					});
				for (let i = 0; i < n; i++) {
					const [p, nn] = c.surf(
						op > 0.02 ? vis(0.5) + 0.05 : 0.0,
						c.vAt(op > 0.02 ? vis(0.5) + 0.05 : 0.0, lerp(y1, y2, i / (n - 1))),
					);
					const qn = add(p, nn, 0.003);
					c.add(b => b.blob(qn, [0.005, 0.005, 0.002], { nu: 12, nv: 6, soft: 1, col: R(4) }), hw, p);
				}
			} else {
				const low = C.neck === 'blazer' ? min(m.waist + 0.03, neckAt(m, q.neck)(0) - 0.018) : 0;
				const n = C.y !== undefined ? 5 : low ? 2 : 5;
				const yb = low ? low - 0.06 : max(hem + 0.05, m.crotch + 0.02);
				const yt = low || (C.buttons === 2 ? yN - 0.022 : yN - 0.02);
				for (let i = 0; i < n; i++)
					for (const s of C.buttons === 3 ? [1, -1] : [1]) {
						const y = lerp(yb, yt, i / (n - 1));
						const ang =
							C.buttons === 3
								? s * (op > 0.02 ? vis(0.5) + 0.16 : 0.3 + (0.1 * i) / n)
								: op > 0.02
									? vis(0.5) + 0.1
									: 0.035;
						const [p, nn] = c.surf(ang, c.vAt((ang + TAU) % TAU, y));
						const qn = add(p, nn, 0.0085);
						c.add(b => b.blob(qn, [0.0085, 0.0085, 0.0045], { nu: 14, nv: 8, soft: 1, col: R(5) }), hw, p);
					}
			}
		}
		collar(
			m,
			c,
			C.collar === 'hood' && (o.hood === 'off' || o.hood === 'up')
				? 'rib'
				: C.shirt
					? { band: 'stand', round: 'round', none: 'none' }[o.collar] || (o.collar ? 'shirt' : C.collar)
					: o.collar || C.collar,
			q,
			OP * (op > 0.02 ? 0.62 : 1),
			C.shirt ? { ...o, collarTrim: 0 } : o,
			at,
		);
		if (C.roo && o.pocket !== 0) roo(m, c, at, hem, op > 0.02 || C.zip ? max(OP, 0.05) : 0);
		if (C.cords && o.cords !== 0) cords(m, c, at, yN, op > 0.02 ? vis(0.96) + 0.06 : 0.3, o);
		if (C.epaulettes || o.epaulettes)
			for (const sd of [1, -1]) {
				const x0 = 0.072;
				const x1 = m.sh[0] + 0.01;
				const P = Array.from({ length: 9 }, (_, i) => crest(m, sd * lerp(x0, x1, i / 8), m.sh[2] + 0.002));
				strap(c, P, {
					w: 0.019,
					r: 1,
					off: q.off + 0.002,
					th: 0.005,
					taper: u => (u < 0.12 ? 0.7 + u * 2.5 : 1),
				});
				const b0 = crest(m, sd * lerp(x0, x1, 0.16), m.sh[2]).p;
				const b1 = add(b0, [0, 1, 0], q.off + OVER + 0.008);
				c.add(b => b.blob(b1, [0.006, 0.0032, 0.006], { nu: 12, nv: 8, soft: 1, col: R(5) }), null, b0);
				strap(c, P.slice(6), { w: 0.0205, r: 5, off: q.off + 0.0045, th: 0.003 });
			}
		if (o.chest)
			for (const sd of [1, -1])
				for (const [h, k, rr] of [
					[0.052, 0.003, 0],
					[0.017, 0.0052, 7],
				])
					c.sheet({
						nu: 8,
						nv: 6,
						inn: 0,
						r: rr,
						sg: 0,
						th: 0.002,
						w: hw,
						c: () => [0, m.uc[1], -0.4],
						P: (u, v) => {
							const e = min(1, min(u, 1 - u) * 8) * min(1, min(v, 1 - v) * 6);
							const y = m.ch[1] + 0.075;
							return at(
								sd * (0.62 + (u - 0.5) * 0.46),
								y - h * (1 - v) + (rr ? 0.002 - 0.006 * (1 - v) * (1 - abs(u - 0.5) * 2) : 0),
								0.0006 + k * e,
							);
						},
					});
		if (C.patch)
			for (const sd of [1, -1])
				c.sheet({
					nu: 8,
					nv: 8,
					inn: 0,
					r: (u, v) => (v > 0.86 ? 7 : 0),
					sg: 0,
					th: 0.003,
					w: hw,
					c: () => [0, m.hip[1], -0.4],
					P: (u, v) => {
						const e = min(1, min(u, 1 - u) * 8) * min(1, min(v, 1 - v) * 8);
						return at(sd * (0.92 + (u - 0.5) * 0.62), m.crotch + 0.015 + v * 0.115, 0.0006 + 0.0045 * e);
					},
				});
		if (C.shirt && o.pocket)
			c.sheet({
				nu: 6,
				nv: 7,
				inn: 0,
				r: (u, v) => (v > 0.82 ? 7 : 0),
				sg: 0,
				th: 0.002,
				c: () => [0, m.uc[1], -0.4],
				P: (u, v) => {
					const e = min(1, min(u, 1 - u) * 8) * min(1, min(v, 1 - v) * 8);
					return at(
						0.5 + (u - 0.5) * 0.42,
						m.uc[1] - 0.055 + v * 0.072 - 0.006 * (1 - abs(u - 0.5) * 2) * (1 - v),
						0.0004 + 0.0028 * e,
					);
				},
			});
		if (
			!C.roo &&
			!C.puff &&
			!C.dress &&
			!C.shirt &&
			!C.points &&
			!C.kimono &&
			!C.patch &&
			k !== 'robe' &&
			o.pocket !== 0
		)
			for (const s of [1, -1])
				c.sheet({
					nu: 1,
					nv: 6,
					inn: 0,
					r: C.rib ? 1 : 7,
					sg: 0,
					th: 0.003,
					c: () => [0, m.waist, -0.4],
					P: (u, v) => {
						const y = max(hem + 0.035, m.waist - 0.055) + v * 0.085;
						const b = s * (1.0 - v * 0.24 + (u - 0.5) * 0.1);
						return at(b, y, 0.0045 * sin(PI * clamp(v * 0.8 + 0.1)));
					},
				});
		let cv;
		const out = done(
			c,
			top ? 'top' : 'outer',
			top ? LAYER.top : LAYER.outer,
			coverTop(
				m,
				(cv = {
					...q,
					low: hg ? (o.tails ? y0 : OP ? m.crotch : max(hem + 0.1, m.crotch - 0.1)) : 0,
					open: OP ? OP * 1.15 : 0,
				}),
			),
			{
				...hg?.more,
				long: C.y !== undefined ? hem : 0,
				round: top && !C.dress && !OP ? roundNeck(q) : 0,
				seat: !top && (C.y !== undefined || C.frill) ? 1 : 0,
				full: coverTop(m, q),
				hide: coverTop(m, cv, 1),
				off: q.off,
				drape: {
					hem,
					tuck: q.tuckin && tuckY(m),
					fit: S(o, 'fit'),
					rib: C.rib > 1 || C.blouse ? 1 : 0,
					side:
						masc && C.y !== undefined && !C.dress
							? ease(sz, 0.8, 0.08, 0.03)
							: C.y !== undefined && !C.dress && !C.kimono
								? ease(sz, 2, 0.42, 0.12)
								: ease(sz, 3.4, C.dress ? 2.8 : C.arm === 0 || C.nip ? 2.6 : top ? 2.0 : 1.4, 0.2),
				},
			},
			{ legs: SEAT(m) },
		);
		return C.collar === 'hood' && o.hood === 'up'
			? [out, raiseHood(J, out, { size: o.room, ears: o.ears, point: o.point, fur: o.fur })]
			: out;
	},
});
// The front pouch: one slanted patch, or two halves beside a zip
function roo(m, c, at, hem, gap) {
	const y0 = hem + 0.034;
	const y1 = min(hem + 0.15, m.uc[1] - 0.06);
	const part = (a, b) =>
		c.sheet({
			nu: 14,
			nv: 8,
			inn: 0,
			th: 0.003,
			sg: 0,
			r: (u, v) => (v > 0.3 && ((a <= 0 && u < 0.08) || (b >= 0 && u > 0.92)) ? 7 : 0),
			c: () => [0, y0, -0.4],
			P: (u, v) => {
				const y = lerp(y0, y1, v);
				const k = 1 - 0.36 * smooth(0.25, 1, v);
				const q = lerp(a, b, u) * (gap ? 1 : k);
				const qq = gap ? (abs(q) > gap * 1.5 ? sign(q) * lerp(gap, abs(q), k) : q) : q;
				const e = min(1, min(v, 1 - v) * 9) * (gap && abs(abs(q) - gap) < 0.01 ? 0.6 : 1);
				return at(qq, y, 0.0015 + 0.0085 * smooth(0, 1, e));
			},
		});
	if (gap) {
		part(gap + 0.03, 0.78);
		part(-0.78, -gap - 0.03);
	} else part(-0.78, 0.78);
}
function cords(m, c, at, yN, a, o) {
	const L = 0.125 * (1 + S(o, 'cord') * 0.5);
	for (const s of [1, -1]) {
		const p = [0, 0.3, 0.65, 1].map((t, i) =>
			at(s * (a + 0.05 * t), yN - 0.004 - L * t - (s > 0 ? 0.012 * t : 0), i ? 0.0062 : 0.01),
		);
		c.add(
			b => b.tube(p, [0.0036, 0.0036, 0.0036, 0.0036], { nu: 8, nv: 16, soft: 1, col: R(4) }),
			null,
			q => {
				const f = clamp((p[0][1] - q[1]) / (p[0][1] - p[3][1])) * 3;
				const i = min(2, floor(f));
				const t = f - i;
				return [0, 1, 2].map(k => lerp(p[i].b[k], p[i + 1].b[k], t));
			},
		);
		const e = p[3];
		c.add(
			b =>
				b.blob([e[0], e[1] - 0.004, e[2]], [0.0052, 0.0095, 0.0052], { nu: 10, nv: 8, soft: 1, col: R(5) }),
			null,
			e,
		);
	}
}
// A hood worn up: a shell that scales with the head
function hoodUp(m, key, layer, o = {}) {
	const h = new Cloth(m);
	const hc = [0, m.hd[1] + 0.095, m.hd[2] + 0.006];
	const k = 1 + S(o, 'room') * 0.2;
	const rx = 0.15 * k;
	const ry = 0.158 * k;
	const rz = 0.158 * k;
	h.sheet({
		nu: 40,
		nv: 24,
		wrap: 0,
		inn: 'all',
		th: 0.005,
		r: (u, v) => (u < 0.035 || u > 0.965 ? 1 : 0),
		ri: 2,
		sg: 0,
		c: () => hc,
		w: () => [[H('C_Head'), 1]],
		P: (u, v) => {
			const e = lerp(0.62, 0.98, v ** 0.8) * (1 - 0.45 * smooth(0.86, 1, v));
			const a = lerp(e, TAU - e, u);
			const t = v * 0.985;
			const ph = lerp(-1.02, PI / 2, t);
			const cr = cos(ph) ** 0.85;
			const bk = max(0, -cos(a));
			return [
				hc[0] + rx * cr * sin(a) * (1 - 0.12 * smooth(0.35, 0, v)),
				hc[1] + ry * sin(ph) * (1 + 0.05 * bk) + 0.01 * smooth(0.7, 1, v),
				hc[2] + rz * cr * cos(a) * (1 + 0.1 * bk) + 0.03 * max(0, cos(a)) * smooth(0.4, 0.9, v),
			];
		},
	});
	return h.prim(key, { layer, space: 'head', name: 'hood_CLOTH' });
}
function shirtCollar(m, c, k, q, op, o) {
	const ny = neckAt(m, q.neck);
	const F = m.trunk;
	const open = q.neck === 'open';
	const a0 = max(open ? 0.16 : 0.035, op);
	const hi = (0.03 + S(o, 'high') * 0.008) * (k === 'round' ? 0.8 : 1);
	const pt = (a, y, k2) => {
		const f0 = F.r(y, a);
		const z = F.c(y)[1];
		const q1 = max(f0, 0.046) + k2;
		return on([f0 * sin(a), y, z + f0 * cos(a)], [q1 * sin(a), y, z + q1 * cos(a)]);
	};
	const A = u => lerp(a0, TAU - a0, u);
	const dist = a => abs(atan2(sin(a), cos(a)));
	c.sheet({
		nu: 44,
		nv: 4,
		inn: 'all',
		solid: 1,
		th: 0.0025,
		r: 0,
		ri: 0,
		sg: 0,
		c: () => [0, m.nk[1] + 0.02, F.c(m.nk[1])[1]],
		P: (u, v) => {
			const a = A(u);
			const y = ny(a) - 0.004 + (hi + 0.006) * v;
			return pt(a, y, q.off * lerp(1.0, 0.75, v) - 0.001);
		},
	});
	c.sheet({
		nu: 60,
		nv: 7,
		inn: 'all',
		solid: 1,
		th: 0.0028,
		r: (u, v) => (v > 0.85 || u < 0.018 || u > 0.982 ? (o.edge ? 6 : 7) : 0),
		ri: 7,
		sg: 0,
		c: () => [0, m.nk[1] + 0.02, F.c(m.nk[1])[1]],
		P: (u, v) => {
			const a = A(u);
			const d = dist(a);
			const front = smooth(1.15, a0 + 0.02, d);
			const tip = k === 'round' ? 0.01 * front : (0.03 + 0.01 * S(o, 'tips')) * front ** 1.6;
			const L = lerp(0.036, 0.03, front) + tip - (k === 'round' ? 0.02 * smooth(a0 + 0.16, a0, d) ** 2 : 0);
			const top = ny(a) + hi + 0.002;
			const y = top - L * v + 0.004 * sin(v * PI);
			const out = q.off * 0.75 + 0.0035 + 0.0125 * smooth(0, 0.35, v) + 0.008 * v * (1 - front * 0.4);
			const a2 = k === 'round' ? a : a + sign(sin(a)) * 0.1 * front * v;
			return pt(a2, y, out + (y < ny(a) ? 0.001 : 0));
		},
	});
}
function crossCollar(m, c, q, at, hem) {
	const ny = neckAt(m, q.neck);
	const yW = m.waist + 0.02; // two bands that cross over the chest, left over right, and run down to the hem
	for (const [sd, k] of [
		[-1, 0.0035],
		[1, 0.0062],
	])
		c.sheet({
			nu: 3,
			nv: 40,
			inn: 'all',
			solid: 1,
			th: 0.003,
			r: 1,
			ri: 1,
			sg: 0,
			c: () => [0, m.uc[1], -0.4],
			P: (u, v) => {
				const t = clamp(v / 0.62);
				const a1 = lerp(2.4, 0.42, smooth(0, 0.62, t));
				const a =
					v < 0.62 ? sd * lerp(a1, -0.26, smooth(0.55, 1, t)) : -sd * lerp(0.26, 0.34, (v - 0.62) / 0.38);
				const y =
					v < 0.62
						? lerp(ny(abs(a1)) + 0.004, yW, smooth(0.35, 1, t))
						: lerp(yW, hem + 0.008, (v - 0.62) / 0.38);
				return at(
					a - sd * u * 0.0 + (v < 0.62 ? 0 : -sd * u * 0.1),
					y - (v < 0.62 ? u * 0.034 : 0),
					k + 0.002 * sin(u * PI),
				);
			},
		});
}
let LOW = 8000;
let FUR = null;
const furAt = ang => {
	const q = (abs(atan2(sin(ang), cos(ang))) / PI) * 12 - 0.5;
	const i = max(0, min(11, floor(q)));
	const j = min(11, i + 1);
	return lerp(FUR[i], FUR[j], clamp(q - i));
};
function collar(m, c, k, q, op, o, at) {
	if (k === 'none' || k === 'edge') return;
	if (k === 'cross') return crossCollar(m, c, q, at, q.hem);
	if (k === 'shirt' || k === 'round') {
		const i0 = c.p.length;
		shirtCollar(m, c, k, q, op, o);
		c.leaf = [i0, c.p.length];
		return;
	}
	let a0 = max(0.05, op);
	const ny = neckAt(m, q.neck);
	const F = m.trunk;
	const lift = 1 + S(o, 'high') * 0.5;
	const prof2 = {
		rib: [
			[0, -0.004, -0.004],
			[0.35, 0.012, 0.001],
			[0.7, 0.026, 0.0],
			[1, 0.034, 0.003],
		],
		pop: [
			[0, -0.006, -0.004],
			[0.4, 0.026, 0.004],
			[0.75, 0.052, 0.013],
			[1, 0.072, 0.024],
		],
		stand: [
			[0, -0.006, -0.004],
			[0.4, 0.018, 0.0],
			[1, 0.044, 0.002],
		],
		puff: [
			[0, -0.008, 0.0],
			[0.3, 0.016, 0.018],
			[0.7, 0.044, 0.016],
			[1, 0.058, 0.004],
		],
		fold: [
			[0, -0.006, -0.004],
			[0.28, 0.022, -0.001],
			[0.45, 0.029, 0.008],
			[0.7, 0.008, 0.026],
			[1, -0.03, 0.04],
		],
		band: [
			[0, -0.012, 0.0],
			[1, 0.01, 0.0],
		],
		lapel: [
			[0, -0.006, -0.003],
			[0.25, 0.022, 0.0],
			[0.42, 0.028, 0.008],
			[1, -0.022, 0.032],
		],
	}[k === 'hood' ? 'stand' : k];
	const hs = i => prof(prof2.map(p => [p[0], p[i]]));
	if (k === 'hood') return hoodDown(m, c, q, op);
	const H1 = hs(1);
	const O1 = hs(2);
	const tall = k === 'pop' || k === 'puff' || k === 'stand';
	const ruff = LOW % 2;
	const roof = tall ? max(min(m.hd[1] - 0.03, (LOW - ruff) / 2000 - 0.01), m.nk[1] + 0.016) : 9;
	const dip = (ang, y) =>
		tall && FUR
			? clamp(
					(lerp(roof, m.nk[1] + 0.034, smooth(1.3, 2.4, abs(atan2(sin(ang), cos(ang))))) - y) /
						(H1(1) * lift),
					0.12,
					1,
				)
			: tall
				? lerp(
						1,
						clamp((roof - y) / (H1(1) * lift), 0.25, 1),
						smooth(ruff ? 2.3 : 1.7, ruff ? 1.25 : 0.6, abs(atan2(sin(ang), cos(ang)))),
					)
				: 1;
	if (k === 'lapel') a0 = 0;
	const b0 = k === 'lapel' ? 0.86 : a0;
	c.sheet({
		nu: 44,
		nv: 9,
		inn: 'all',
		solid: 1,
		th: k === 'puff' ? 0.012 : 0.005,
		sg: 0,
		r: k === 'lapel' ? 0 : k === 'fold' || k === 'puff' || k === 'pop' ? (o.collarTrim ? 1 : 0) : 1,
		ri: k === 'pop' || k === 'puff' ? 2 : 0,
		c: () => [0, m.nk[1] + 0.02, F.c(m.nk[1])[1]],
		P: (u, v) => {
			const ang = lerp(b0, TAU - b0, u);
			const E = c.surf(ang, 1)[0];
			const y = E[1] - 0.002;
			const hi = H1(v) * lift * (H1(v) > 0 ? dip(ang, y) : 1);
			const yy = min(y + max(0, hi), m.hd[1] - 0.016);
			const up1 = smooth(0, 0.5, v);
			const Er = hypot(E[0], E[2] - F.c(E[1])[1]) - 0.002;
			const f1 = F.r(yy, ang);
			const rr = lerp(Er, max(f1, 0.046) + q.off * 0.55, up1);
			const f = max(0, 1 - abs(atan2(sin(ang), cos(ang))) / 1.1);
			const tip = k === 'fold' || k === 'lapel' ? f * smooth(0.5, 1, v) : 0;
			const R0 = rr + O1(v) + tip * 0.012;
			const R1 =
				tall && FUR && furAt(ang) > f1 + 0.016
					? lerp(R0, min(R0, f1 + (k === 'puff' ? 0.012 : 0.006)), smooth(0, 0.25, v))
					: R0;
			const zc = lerp(F.c(y)[1], F.c(yy)[1], up1);
			const nb = [f1 * sin(ang), yy, F.c(yy)[1] + f1 * cos(ang)];
			return on(
				[0, 1, 2].map(k => lerp(E.b[k], nb[k], up1)),
				[
					R1 * sin(ang),
					y +
						hi -
						tip * 0.026 +
						0.01 * smooth(1.6, 2.8, abs(atan2(sin(ang), cos(ang)))) * v * (k === 'pop' ? 1.6 : 0.4),
					zc + R1 * cos(ang),
				],
			);
		},
	});
	if (k === 'lapel') {
		// a flat lapel with a notch where the collar joins it
		const sw = o.lapel === 'shawl';
		const pk = o.lapel === 'peak';
		const W1 = v =>
			sw
				? lerp(0.04, 0.92, smooth(-0.05, 0.55, v)) * lerp(1, 0.72, smooth(0.7, 1, v))
				: pk
					? v < 0.775
						? lerp(0.04, 1.18, smooth(-0.05, 0.8, v))
						: v < 0.8
							? lerp(1.18, 0.5, (v - 0.775) / 0.025)
							: lerp(0.58, 0.8, (v - 0.8) / 0.2)
					: v < 0.72
						? lerp(0.04, 1.0, smooth(-0.05, 0.72, v))
						: v < 0.775
							? 1.0 - (v - 0.72) * 3.2
							: v < 0.8
								? lerp(0.82, 0.52, (v - 0.775) / 0.025)
								: lerp(0.6, 0.84, (v - 0.8) / 0.2);
		for (const s of [1, -1])
			c.sheet({
				nu: 6,
				nv: 40,
				inn: 'all',
				solid: 1,
				th: 0.0025,
				r: (u, v) => (u > 0.84 || (!sw && v > 0.775 && v < 0.8) ? 7 : 0),
				ri: 0,
				sg: 0,
				c: () => [0, m.uc[1], -0.4],
				P: (u, v) => {
					const q = lerp(op > 0.05 ? op : 0.02, 0.9, v ** 0.85);
					const b = q + u * 0.42 * W1(v);
					const y =
						ny(q) +
						0.003 * (1 - u) -
						u * W1(v) * (0.004 + 0.024 * v) +
						(pk ? u * u * 0.026 * bump(v, 0.765, 0.05) : 0);
					const [p, n] = c.surf(s * b, c.vAt(s * b, y));
					return on(p, add(p, n, 0.0045 + 0.004 * sin(u * PI * 0.8)));
				},
			});
	}
}
function hoodDown(m, c, q, op) {
	c.hold = c.p.length;
	const y0 = m.nk[1] + 0.004;
	const F = m.trunk;
	c.sheet({
		nu: 60,
		nv: 22,
		wrap: !op,
		inn: 0,
		top: false,
		bot: false,
		r: (u, v) => (v > 0.3 && v < 0.62 ? 2 : 0),
		sg: 1,
		c: null,
		P: (u, v) => {
			const a = op ? lerp(op, TAU - op, u) : TAU * u;
			const t = TAU * v;
			const an = abs(atan2(sin(a), cos(a)));
			const bk = 0.5 - 0.5 * cos(a);
			const k = bk ** 1.5;
			const tip = bump(an, PI, 0.62);
			const rx = lerp(0.016, 0.05, k);
			const ry = lerp(0.024, 0.06, k) + 0.016 * tip;
			const R0 = max(0.06, F.r(y0, a)) + q.off + 0.009 + rx * 0.6;
			const yy = y0 - 0.01 - 0.034 * k - 0.022 * tip - 0.03 * smooth(1.0, 0, an);
			const low = max(0, -sin(t));
			const f = 1 + (0.05 * sin(a * 5 + t * 2) + 0.04 * sin(a * 3 - t * 3 + 1)) * bk;
			const X = R0 + rx * f * cos(t) + 0.012 * tip * low;
			return [
				X * sin(a) * (1 + 0.1 * bk),
				yy + ry * f * sin(t) + 0.014 * bk * max(0, sin(t)),
				F.c(y0)[1] + X * cos(a) - 0.01 * bk,
			];
		},
	});
	c.holdEnd = c.p.length;
}

function turtle(m, c, o) {
	const y0 = m.nk[1] - 0.004;
	const h = 0.052 + S(o, 'high') * 0.012;
	const F = m.trunk;
	const P = [
		[-0.0012, 0.02],
		[0.0004, 0.14],
		[0.003, 0.34],
		[0.0062, 0.6],
		[0.006, 1],
		[0.01, 1.1],
		[0.016, 1.05],
		[0.0175, 0.75],
		[0.017, 0.34],
		[0.013, 0.26],
	].map(([d, t]) => [d * (o.fat ? 1.2 : 1) + 0.002, t]);
	const n = P.length - 1;
	c.sheet({
		nu: 48,
		nv: 21,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		r: 0,
		c: v => [0, y0 + h * 0.5, F.c(y0 + h * 0.5)[1]],
		sg: 0,
		P: (u, v) => {
			const a = TAU * u;
			const f = v * n;
			const i = min(n - 1, floor(f));
			const t = smooth(0, 1, f - i);
			const d = lerp(P[i][0], P[i + 1][0], t);
			const q = lerp(P[i][1], P[i + 1][1], t);
			const y = y0 + h * q - 0.01 * cos(a) * (1 - q * 0.5);
			const r0 = F.r(clamp(y, 0, m.hd[1] - 0.014), a);
			const r = r0 + d;
			const z = F.c(y)[1];
			return on([r0 * sin(a), y, z + r0 * cos(a)], [r * sin(a), y, z + r * cos(a)]);
		},
	});
}
const patch = (c, g, o) =>
	c.half(c =>
		c.sheet({
			nu: o.nu || 8,
			nv: o.nv || 6,
			inn: 0,
			r: o.r,
			sg: 0,
			th: 0.004,
			c: () => [0.05, o.y, 0],
			P: (u, v) => {
				const e = min(1, min(u, 1 - u) * 6) * min(1, min(v, 1 - v) * 5);
				return g.at(
					o.a + (u - 0.5) * o.w,
					o.y + (v - 0.5) * o.h,
					-0.004 + ((o.out ?? 0.012) + 0.004) * smooth(0, 1, e),
				);
			},
		}),
	);
function pockets(m, c, g, o) {
	const y = lerp(m.crotch, m.kn[1], 0.56);
	patch(c, g, { a: PI / 2, y, w: 1.05, h: 0.125, out: 0.015, r: 0 });
	patch(c, g, { a: PI / 2, y: y + 0.058, w: 1.12, h: 0.036, out: 0.02, r: 1 });
}
function kneePads(m, c, g, o) {
	patch(c, g, { a: 0.12, y: m.kn[1] + 0.012, w: 1.7, h: 0.135, out: 0.008, r: 4, nu: 12, nv: 8 });
}
// Older saved outfits describe trousers as an edit of a model part
const GREY = (() => {
	const t = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255]), 1, 1);
	t.colorSpace = THREE.SRGBColorSpace;
	t.needsUpdate = true;
	return t;
})();
export function reLegs(p, J, o = {}) {
	const m = M(J);
	const c = new Cloth(m);
	const b = o.bag ?? 0.5;
	const L = {
		off: 0.011,
		d: [
			[0, 0.004 + b * 0.012],
			[0.35, b * 0.044],
			[0.7, b * 0.056],
			[1, b * 0.046 + (o.flare || 0) * 0.05],
		],
		end: o.cut ? 1 - o.cut : undefined,
	};
	const g = legsGarment(m, c, { L, gather: o.gather || 0, fold: 0.5 });
	const q = c.prim(p.key, {}, NOFOOT);
	Object.assign(p, {
		n: q.n,
		pos: q.pos,
		nor: q.nor,
		uv: new Float32Array(q.n * 2),
		idx: q.idx,
		si: q.si,
		sw: q.sw,
		ids: q.ids,
		morphs: [],
		map: GREY,
		alpha: 'OPAQUE',
		cover: legCover(m, g.yE, g.W),
		layer: LAYER.legs,
	});
}

export const SURF = {};
// The narrowest height between hips and ribs, where a belt settles
const natural = m => {
	if (m.nat) return m.nat;
	let b = 9;
	let y0 = m.waist;
	for (let y = m.waist; y < m.uc[1] - 0.05; y += 0.004) {
		const q = m.trunk.r(y, PI / 2) + m.trunk.r(y, 0) * 0.5;
		if (q < b) {
			b = q;
			y0 = y;
		}
	}
	return (m.nat = y0);
};
export function beltOn(J, o = {}) {
	if (o.over && !ctx.late) return { later: 1 };
	const m = M(J);
	const c = new Cloth(m);
	const has = k => (ctx.list || []).some(p => p.key === k && p.kind === 'cloth');
	const shirt = (ctx.list || []).find(p => p.key === 'top' && p.kind === 'cloth' && p.drape);
	const inBand =
		has('legs') && !has('outer') && shirt && (shirt.drape.tuck || shirt.drape.hem > m.waist - 0.01);
	const over = o.over && !inBand && (has('outer') || has('top')) ? (has('outer') ? 0.0185 : 0.0105) : 0;
	const y = (over ? natural(m) : m.waist - 0.016) + S(o, 'y') * 0.05;
	const tilt = o.slouch ? 0.03 : 0.004;
	const hw = o.obi ? 0.058 : o.big ? 0.029 : o.studs ? 0.0185 : 0.0145;
	const F = m.trunk;
	const rad = (a, yy) =>
		over ? F.r(yy, a) + over : max(F.r(yy, a) + 0.01, worn(m, /^(legs|top)$/, yy, a, 0, 1, 1) + 0.003);
	const Rr = Array.from({ length: 48 }, (_, i) => {
		const a = (i / 48) * TAU;
		const yy = y - tilt * sin(a);
		return max(rad(a, yy), rad(a, yy + hw * 0.7), rad(a, yy - hw * 0.7));
	});
	const sm = Rr.map((v, i) => (v * 2 + Rr[(i + 1) % 48] + Rr[(i + 47) % 48]) / 4 + 0.002);
	const RR = a => {
		const q = ((((a / TAU) % 1) + 1) % 1) * 48;
		const i = floor(q);
		return lerp(sm[i % 48], sm[(i + 1) % 48], q - i);
	};
	const at = (a, dy, k = 0) => {
		const r = RR(a) + k;
		const yy = y - tilt * sin(a) + dy;
		const z = F.c(y)[1];
		const f = F.r(yy, a);
		return on([f * sin(a), yy, z + f * cos(a)], [r * sin(a), yy, z + r * cos(a)]);
	};
	c.sheet({
		nu: 64,
		nv: 4,
		wrap: 1,
		inn: 'all',
		th: 0.0035,
		r: 0,
		ri: 0,
		P: (u, v) => at(TAU * u, (v - 0.5) * 2 * hw, 0.0035),
	});
	const plate = (a, dy, W, Hh, k, r, th = 0.004) =>
		c.sheet({
			nu: 6,
			nv: 4,
			inn: 'all',
			th,
			r,
			ri: r,
			sg: 0,
			c: () => [0, y, F.c(y)[1]],
			P: (u, v) => at(a + ((u - 0.5) * W) / RR(a), dy + (v - 0.5) * Hh, k),
		});
	if (o.obi) {
		c.sheet({
			nu: 60,
			nv: 2,
			wrap: 1,
			inn: 'all',
			solid: 1,
			th: 0.003,
			sg: 0,
			r: 4,
			ri: 4,
			P: (u, v) => at(TAU * u, (v - 0.5) * 0.016, 0.0065),
		});
		return done(c, 'belt', LAYER.outer + 0.4, null, { cinch: over ? [y, hw] : 0 }, { no: /Leg/, s: 0.03 });
	}
	const B = hw * 2 + 0.012;
	const frame = (dy, w, h, tongue = 1) => {
		for (const [a, d, W, Hh] of [
			[-w / 2 / RR(0), 0, 0.007, h],
			[w / 2 / RR(0), 0, 0.007, h],
			[0, h / 2 - 0.003, w, 0.007],
			[0, -h / 2 + 0.003, w, 0.007],
			...(tongue ? [[0.006 / RR(0), 0, w * 0.66, 0.005]] : []),
		])
			plate(a, dy + d, W, Hh, 0.0095, 5);
	};
	const loops = (L, r) => {
		for (const a of L) plate(a, 0, 0.011, B - 0.004, 0.0068, r, 0.003);
	};
	const end = (dy, h, a0, a1, r) =>
		c.sheet({
			nu: 14,
			nv: 4,
			inn: 'all',
			th: 0.003,
			r,
			ri: r,
			sg: 0,
			c: () => [0, y, F.c(y)[1]],
			P: (u, v) =>
				at(lerp(a0, a1, u), dy + (v - 0.5) * h * (1 - smooth(0.86, 1, u) * 0.75) - 0.004 * u, 0.0072),
		});
	if (o.big) {
		c.sheet({
			nu: 64,
			nv: 3,
			wrap: 1,
			inn: 'all',
			th: 0.003,
			r: 4,
			ri: 4,
			P: (u, v) => at(TAU * u, (v - 0.5) * 0.021, 0.0068),
		});
		for (const s of [1, -1])
			c.sheet({
				nu: 64,
				nv: 2,
				wrap: 1,
				inn: 'all',
				th: 0.002,
				r: 1,
				ri: 1,
				P: (u, v) => at(TAU * u, s * (hw - 0.003) + (v - 0.5) * 0.005, 0.005),
			});
		frame(0, 0.044, 0.036);
		end(0, 0.019, 0.03 / RR(0), 0.3, 4);
		loops([0.95, 2.2, -0.95, -2.2], 1);
	} else if (o.studs) {
		frame(0, 0.04, B);
		const n = 26;
		for (let i = 0; i < n; i++)
			for (const s of [1, -1]) {
				const q = lerp(0.26, TAU - 0.26, (i + (s > 0 ? 0.5 : 0)) / (n - 0.5));
				c.sheet({
					nu: 2,
					nv: 2,
					inn: 0,
					th: 0.001,
					r: 5,
					sg: 0,
					c: () => [0, y, F.c(y)[1]],
					P: (u, v) =>
						at(
							q + ((u - 0.5) * 0.0115) / RR(q),
							s * hw * 0.48 + (v - 0.5) * 0.0115,
							0.0042 + 0.0062 * (1 - max(abs(u * 2 - 1), abs(v * 2 - 1))),
						),
				});
			}
	} else {
		frame(0, 0.036, B);
		if (!o.pouch && !o.strap) end(0, hw * 1.8, 0.02 / RR(0), 0.42, 0);
		loops([0.55, 1.5, 2.6, -0.55, -1.5, -2.6], 1);
	}
	if (o.pouch)
		for (const a of o.pouch === 2 ? [1.25, -1.25] : [1.25]) {
			const W = 0.068;
			const Hh = 0.07;
			const n = [sin(a), 0, cos(a)];
			const tx = [cos(a), 0, -sin(a)];
			const p0 = at(a, -0.018, 0.004);
			c.add(
				b => {
					b.in(
						new THREE.Matrix4()
							.makeBasis(new THREE.Vector3(...tx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n))
							.setPosition(p0[0] + n[0] * 0.014, p0[1] - 0.01, p0[2] + n[2] * 0.014),
						() => {
							b.blob([0, -0.012, 0], [W / 2, Hh / 2, 0.018], { e: 0.35, nu: 28, nv: 18, soft: 1, col: R(3) });
							b.blob([0, 0.012, 0.0035], [W / 2 + 0.003, 0.02, 0.0185], {
								e: 0.35,
								nu: 28,
								nv: 14,
								soft: 1,
								col: R(0),
							});
							b.blob([0, -0.004, 0.022], [0.006, 0.006, 0.003], { nu: 12, nv: 8, soft: 1, col: R(5) });
						},
					);
				},
				[[H('C_Hips'), 1]],
			);
		}
	if (o.strap) {
		const a = -1.75;
		const sit = hang.sit?.joints('belt');
		const H1 = hang(m, 'belt', {
			...(sit ? { parent: 'sit_beltC' } : {}),
			n: 1,
			js: 4,
			y0: y - 0.02,
			y1: y - 0.02 - 0.3 * (1 + S(o, 'len') * 0.5),
			a0: a,
			a1: a,
			rad: (q, yy) => {
				const p = at(a, 0, 0.012);
				return [p[0], yy, p[2]];
			},
			stiff: 0.15,
			grav: 0.5,
			soft: 0.004,
			ramp: 0.02,
		});
		c.sheet({
			nu: 2,
			nv: 20,
			inn: 'all',
			solid: 1,
			th: 0.003,
			sg: 0,
			r: (u, v) => (v < 0.1 ? 5 : floor(v * 16) % 2 ? 4 : 0),
			ri: 0,
			c: () => [0, y, 0],
			w: p => H1.w(p, a),
			P: (u, v) => {
				const p = at(a, 0, 0.01);
				const l = 0.3 * (1 + S(o, 'len') * 0.5) * (1 - v);
				const e = (u - 0.5) * 0.026;
				return [p[0] + cos(a) * e, p[1] - l, p[2] - sin(a) * e];
			},
		});
		return done(
			c,
			'belt',
			over ? LAYER.outer + 0.4 : LAYER.belt,
			null,
			{
				...H1.more,
				...(sit
					? {
							press: 'belt',
							settle: hang.sit.settle,
							addBones: [...sit.addBones, ...H1.more.addBones],
							springs: [...sit.springs, ...H1.more.springs],
						}
					: {}),
				cinch: over ? [y, hw] : 0,
			},
			{ no: /Leg/ },
		);
	}
	return done(
		c,
		'belt',
		over ? LAYER.outer + 0.4 : LAYER.belt,
		null,
		{ cinch: over ? [y, hw] : 0 },
		{ no: /Leg/, s: 0.03 },
	);
}

const shoulderR = (m, y, a) => {
	const s2 = sin(a) ** 2;
	return (
		max(m.trunk.r(y, a), 0.058) +
		0.03 +
		0.03 * s2 * smooth(m.sh[1] + 0.03, m.sh[1] - 0.06, y) +
		max(0, bulge(m, /^(top|outer|legs|belt)$/, y, a)) * 0.9
	);
};
const memo2 = f => {
	const T = new Map();
	return (a, y) => {
		const k = round(a * 40) * 4096 + round(y * 200);
		let v = T.get(k);
		if (v === undefined) T.set(k, (v = f(a, y)));
		return v;
	};
};
const torn = (a, k) =>
	k
		? k *
			(0.05 * abs(((((a * 3.7 + sin(a * 2.3)) % 1) + 1) % 1) - 0.5) * 2 +
				0.028 * sin(a * 11) +
				0.02 * sin(a * 23 + 1))
		: 0;
Object.assign(WEAR, {
	// a cape behind the shoulders
	cape(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const s = o.s || 'long';
		const yT = m.nk[1] + 0.012;
		const L = clamp({ long: 0.8, short: 0.36, torn: 0.74, half: 0.55 }[s] + S(o, 'len') * 0.22, 0.15, 0.97);
		const y1 = lerp(yT, m.an[1] + 0.03, L);
		const fl = S(o, 'size');
		const y0 = y1 < m.waist - 0.12 ? m.waist + 0.02 : lerp(m.sh[1] - 0.085, y1, 0.4);
		const tr = s === 'torn' ? 1 : 0;
		const zc = m.trunk.c(m.uc[1])[1];
		const wx = m.sh[0];
		const back = (() => {
			let z = 0;
			for (let y = m.crotch - 0.05; y < m.sh[1]; y += 0.012)
				z = max(z, m.trunk.r(y, PI) - m.trunk.c(y)[1] + max(0, bulge(m, /^(top|outer|legs|belt)$/, y, PI)));
			return max(z + 0.018, 0.098);
		})();
		const pt = (u, y) => {
			const k = u * 2 - 1;
			const e = lerp(0.8, 1.95, smooth(m.sh[1] + 0.035, m.sh[1] - 0.04, y));
			const a = lerp(e, TAU - e, u);
			const r = shoulderR(m, y, a) + 0.01;
			const q = m.trunk.c(y);
			const A = [r * sin(a), y, q[1] + r * cos(a)];
			const f = smooth(m.sh[1] + 0.02, m.sh[1] - 0.105, y);
			const dn = clamp((m.sh[1] - y) / (m.sh[1] - y1));
			const W1 = (wx + 0.045) * (0.95 + 0.8 * dn ** 1.3 * (1 + fl * 0.8));
			const B = [-k * W1, y, -back - 0.055 * dn * (1 + fl * 0.5) + 0.022 * abs(k) ** 3];
			return A.map((v, i) => lerp(v, B[i], f));
		};
		const hg = hang(m, 'cape', {
			n: 9,
			js: s === 'short' ? 3 : 5,
			y0,
			y1,
			a0: 1,
			a1: TAU - 1,
			rad: (a, y) => pt((a - 1) / (TAU - 2), y),
			parent: H(y1 < m.waist - 0.12 ? 'C_Hips' : 'C_UpperChest'),
			what: 'cape',
			stiff: 0.5,
			grav: 0,
			near: { no: /Arm|Hand|Leg/, s: 0.05 },
			ramp: 0.14,
		});
		c.sheet({
			nu: 44,
			nv: 36,
			inn: 'all',
			th: 0.004,
			r: (u, v) => (o.trim !== false && !tr && (v < 0.035 || u < 0.03 || u > 0.97) ? 1 : 0),
			ri: 2,
			sg: 0,
			c: v => [0, lerp(y1, yT, v), zc + 0.03],
			w: (p, u) => hg.w(p, lerp(1, TAU - 1, u)),
			P: (u, v) => {
				const y = lerp(y1 + torn(u * 5, tr), yT, 1 - (1 - v) ** 1.12);
				const q = smooth(m.uc[1], y1, y);
				const p = pt(u, y);
				return [p[0], p[1], p[2] + (0.013 * sin(u * 34) + 0.006 * sin(u * 61 + 1)) * q];
			},
		});
		ribs(
			c,
			(u, v) => {
				const a = lerp(0.1, TAU - 0.1, u);
				const y = yT + lerp(-0.02, 0.012, v) - 0.012 * max(0, cos(a));
				const r = max(m.trunk.r(y, a), 0.055) + 0.026;
				return [r * sin(a), y, m.trunk.c(y)[1] + r * cos(a)];
			},
			{ wrap: false, nu: 40, d: 0.002, r: 1, c: () => [0, yT, m.trunk.c(yT)[1]] },
		);
		for (const sd of [1, -1]) {
			const p = [sd * 0.04, yT - 0.018, m.trunk.c(yT)[1] + max(m.trunk.r(yT - 0.018, 0.6), 0.05) + 0.024];
			c.add(b => b.blob(p, [0.012, 0.012, 0.006], { nu: 18, nv: 10, soft: 1, col: R(5) }));
		}
		return done(c, 'cape', LAYER.cape, null, hg.more, { no: /LowerArm|Hand|Leg/ });
	},
	cloak(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const F = m.trunk;
		const yT = m.nk[1] + 0.01;
		const y1 = lerp(m.kn[1], lerp(m.an[1], m.kn[1], 0.35), clamp(0.35 + S(o, 'len') * 0.65, -0.6, 1));
		const fl = S(o, 'size');
		const rag = o.trim === 'ragged' ? 0.8 : 0;
		const fur = o.trim === 'fur';
		const plates = [
			...new Set(
				(ctx.list || [])
					.filter(p => p.trim && p.reg !== 'leg' && (p.layer ?? 9) < 7)
					.map(p => p.key.replace(/[^\w-]/g, '.')),
			),
		];
		const keys = new RegExp('^(top|outer|legs|belt' + plates.map(k => '|' + k).join('') + ')$');
		const under = memo2((a, y) => max(0, bulge(m, keys, y, a)) + (plates.length ? 0.01 : 0));
		const op = (sd, y) => {
			const t = smooth(m.nk[1], m.ch[1], y);
			const open = lerp(0.26, 0.46, t) + 0.1 * smooth(m.waist, y1, y);
			return (o.back === 'left' && sd > 0) || (o.back === 'right' && sd < 0)
				? lerp(0.4, 1.95, smooth(m.nk[1] - 0.01, m.sh[1] - 0.06, y))
				: open;
		};
		const pt = (a, y, k = 0) => {
			const dn = clamp((m.sh[1] - y) / (m.sh[1] - y1));
			const Wd =
				m.sh[0] + 0.078 + 0.092 * smooth(m.sh[1] + 0.02, m.sh[1] - 0.22, y) + (0.03 + 0.05 * fl) * dn;
			const front = cos(a) > 0;
			const dz =
				F.r(max(y, m.crotch), front ? 0 : PI) +
				(front
					? 0.054
					: 0.066 +
						0.05 * smooth(m.sh[1], m.sh[1] - 0.16, y) +
						0.062 *
							smooth(m.sh[1] + 0.01, m.sh[1] - 0.12, y) *
							lerp(0.35, 1, smooth(m.crotch - 0.1, m.waist, y)) *
							smooth(0.1, 0.45, abs(sin(a)))) +
				under(front ? 0 : PI, y) +
				(0.03 + 0.04 * fl) * dn;
			const pw = front ? 2.7 : 3.8;
			const out = 1 / ((abs(sin(a)) / Wd) ** pw + (abs(cos(a)) / dz) ** pw) ** (1 / pw);
			const r1 = max(F.r(y, a), 0.052) + 0.024 + under(a, y) * 0.8;
			const t = clamp((m.sh[1] + 0.046 - y) / 0.06) ** 0.75;
			const R0 = lerp(r1, max(r1, out), t) + 0.012 * sin(a * 8 + 0.7) * smooth(0.25, 1, dn) + k;
			const yb = clamp(y, m.crotch, m.sh[1] - 0.02);
			const fb = F.r(yb, a);
			const zb = F.c(yb)[1];
			return on([fb * sin(a), y, zb + fb * cos(a)], [R0 * sin(a), y, F.c(max(y, m.crotch))[1] + R0 * cos(a)]);
		};
		const A = (u, y) => lerp(op(1, y), TAU - op(-1, y), u);
		const hg = hang(m, 'cape', {
			n: 16,
			js: 5,
			y0: m.sh[1] - 0.05,
			y1,
			a0: 0.4,
			a1: TAU - 0.4,
			rad: (a, y) => pt(a, y),
			parent: H('C_UpperChest'),
			what: 'cloak',
			stiff: 0.6,
			grav: 0,
			near: { no: /Arm|Hand|Leg/, s: 0.05 },
			ramp: 0.16,
		});
		const Y = (u, v) => lerp(y1 + torn(u * 7, rag), yT, 1 - (1 - v) ** 1.1);
		c.sheet({
			nu: 72,
			nv: 40,
			inn: 'all',
			th: 0.006,
			sg: 0,
			r: (u, v) => (!fur && o.trim !== 'none' && !rag && (v < 0.035 || u < 0.022 || u > 0.978) ? 1 : 0),
			ri: 2,
			c: v => [0, lerp(y1, yT, v), F.c(m.uc[1])[1]],
			w: p => hg.w(p),
			P: (u, v) => {
				const y = Y(u, v);
				return pt(A(u, y), y);
			},
		});
		if (fur) {
			const E = [
				...Array.from({ length: 30 }, (_, i) => [0, i / 30]),
				...Array.from({ length: 26 }, (_, i) => [i / 26, 1]),
				...Array.from({ length: 31 }, (_, i) => [1, 1 - i / 30]),
			];
			const n = E.length - 1;
			c.sheet({
				nu: 10,
				nv: n * 2,
				wrap: 1,
				inn: 0,
				top: false,
				bot: false,
				r: 6,
				sg: 0,
				c: v => {
					const [u, q] = E[round(v * n)];
					const y = Y(u, q);
					return pt(A(u, y), y);
				},
				w: p => hg.w(p),
				P: (u, v) => {
					const f = v * n;
					const i = min(n - 1, floor(f));
					const t = f - i;
					const P1 = ([u1, q]) => {
						const y = Y(u1, q);
						return pt(A(u1, y), y, 0.006);
					};
					const p = P1(E[i]).map((x, k) => lerp(x, P1(E[i + 1])[k], t));
					const R1 = 0.021 * (1 + 0.2 * sin(f * 2.3 + u * TAU * 2) + 0.12 * sin(f * 4.1 - u * TAU));
					const an = atan2(p[0], p[2] - F.c(m.uc[1])[1]);
					return [
						p[0] + R1 * (cos(TAU * u) * cos(an) + sin(TAU * u) * sin(an) * 0.8),
						p[1] + R1 * 0.25 * sin(TAU * u),
						p[2] + R1 * (sin(TAU * u) * cos(an) * 0.8 - cos(TAU * u) * sin(an)),
					];
				},
			});
		}
		// room for the arms as they really are on this figure: skin, shirt and coat sleeve together
		const settle = (p, list, JS) => {
			const sh = JS[H('L_UpperArm')];
			const el = JS[H('L_LowerArm')];
			const hip = JS[H('C_Hips')];
			const z0 = JS[H('C_UpperChest')][2];
			const X = p.pos;
			let T = 0;
			for (const q of list) {
				if (
					q === p ||
					(q.kind !== 'skin' && q.kind !== 'cloth') ||
					q.space === 'head' ||
					(q.layer || 0) >= LAYER.cape
				)
					continue;
				for (let i = 0; i < q.n * 3; i += 3) {
					const x = q.pos[i];
					const f = (x - sh[0]) / (el[0] - sh[0]);
					if (f < 0.25 || f > 0.95) continue;
					const d = hypot(q.pos[i + 1] - lerp(sh[1], el[1], f), q.pos[i + 2] - lerp(sh[2], el[2], f));
					if (d < 0.16 && d > T) T = d;
				}
			}
			const more = clamp(T - 0.038, 0, 0.1);
			for (let i = 0; i < p.n * 3; i += 3) {
				const x = X[i];
				const z = X[i + 2] - z0;
				const l = hypot(x, z) || 1e-6;
				const sd = abs(x) / l;
				const back = smooth(0.25, -0.35, z / l);
				const k =
					more *
					smooth(sh[1] + 0.035, sh[1] - 0.035, X[i + 1]) *
					lerp(0.3, 1, smooth(hip[1] - 0.25, hip[1] + 0.05, X[i + 1])) *
					max(back * smooth(0.05, 0.4, sd), 0.55 * smooth(0.55, 0.95, sd));
				X[i] += (x / l) * k;
				X[i + 2] += (z / l) * k;
			}
		};
		return done(c, 'cape', LAYER.cape, null, { ...hg.more, settle }, { no: /Arm|Hand|Leg/ });
	},
	// a short cape right round the shoulders, hood up or down. s: closed | open; hood: '' | down | up
	capelet(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const yT = m.nk[1] + 0.014;
		const y1 = m.sh[1] - 0.13 - S(o, 'len') * (S(o, 'len') > 0 ? 0.13 : 0.05);
		const op = o.s === 'open' ? 0.42 : 0;
		const y0 = m.sh[1] + 0.005;
		const spread = 1 + S(o, 'size') * 0.35;
		const tr = o.torn ? 0.7 : 0;
		const pt = (a, y) => {
			const s2 = sin(a) ** 2;
			const t = clamp((yT - y) / (yT - y1));
			const r = max(m.trunk.r(y, a), 0.056) + 0.02 + max(0, bulge(m, /^(top|outer)$/, y, a)) * 0.7;
			const w = 0.066 + (0.062 + 0.094 * s2) * spread * t ** 0.62;
			const q = m.trunk.c(y);
			const R0 = max(r, w);
			return [R0 * sin(a), y, q[1] + R0 * cos(a)];
		};
		const hg = hang(m, 'cape', {
			n: 12,
			js: 2,
			y0,
			y1,
			a0: op,
			a1: op ? TAU - op : TAU,
			rad: pt,
			parent: H('C_UpperChest'),
			what: 'cape',
			stiff: 0.75,
			free: 0.5,
			near: { no: /LowerArm|Hand|Leg|Hips/ },
			ramp: 0.05,
		});
		c.sheet({
			nu: 60,
			nv: 16,
			wrap: !op,
			inn: 'all',
			th: 0.004,
			r: (u, v) => (o.trim !== false && !tr && v < 0.07 ? 1 : 0),
			ri: 2,
			c: v => [0, lerp(y1, yT, v), m.trunk.c(m.uc[1])[1]],
			w: p => hg.w(p),
			D: () =>
				ctx.list?.some(p => p.key === 'outer') ? 0.036 : ctx.list?.some(p => p.key === 'top') ? 0.013 : 0.003,
			calm: 4,
			P: (u, v) => {
				const a = op ? lerp(op, TAU - op, u) : TAU * u;
				const y = lerp(y1 + torn(a, tr), yT, v);
				const p = pt(a, y);
				const q = 1 - v;
				const k = 1 + 0.035 * sin(a * 7 + 0.5) * q;
				return [p[0] * k, p[1], m.trunk.c(y)[1] + (p[2] - m.trunk.c(y)[1]) * k];
			},
		});
		const base = (n = 'cape') => done(c, n, LAYER.cape, null, hg.more, { no: /Arm|Hand|Leg/ });
		if (o.hood === 'up') {
			const g = base();
			return [g, raiseHood(J, g, { size: o.room, ears: o.ears, point: o.point, fur: o.fur })];
		}
		if (o.hood === 'down') hoodDown(m, c, { off: 0.022 }, op);
		else
			ribs(
				c,
				(u, v) => {
					const a = op ? lerp(op * 0.4, TAU - op * 0.4, u) : TAU * u;
					const y = yT + lerp(-0.014, 0.014, v);
					const r = max(m.trunk.r(y, a), 0.056) + 0.012;
					return [r * sin(a), y, m.trunk.c(y)[1] + r * cos(a)];
				},
				{ wrap: !op, d: 0.004, r: 1, c: () => [0, yT, m.trunk.c(yT)[1]] },
			);
		return base();
	},
	// a big soft wrap round the neck. high pulls it up over the mouth; tails: 0, 1 or 2 hanging ends
	cowl(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const hi = S(o, 'high');
		const sz = 1 + S(o, 'size') * 0.35;
		const F = m.trunk;
		const y0 = m.nk[1] + 0.008;
		const lay = (dy, rr, h, w, ph) =>
			c.sheet({
				nu: 60,
				nv: 18,
				wrap: 1,
				inn: 0,
				top: false,
				bot: false,
				r: 0,
				sg: 1,
				c: null,
				P: (u, v) => {
					const a = TAU * u;
					const t = TAU * v;
					const f = max(0, cos(a));
					const b = max(0, -cos(a));
					const tw = 0.2 * sin(a * 2 + ph);
					const cx =
						max(F.r(clamp(y0 + dy, 0, m.hd[1] - 0.015), a), 0.05) + rr + 0.006 * sin(a * 3 + ph) + 0.01 * f;
					const H1 = h * (1 + 0.2 * sin(a * 2 + ph + 1));
					const wr = 1 + 0.085 * sin(t * 3 + a * 4 + ph) + 0.05 * sin(t * 5 - a * 3);
					const X = cx + w * cos(t + tw) * wr;
					const Y =
						y0 +
						dy +
						H1 * sin(t + tw) * wr +
						hi * 0.028 * (1 + f * 0.5) * smooth(-1, 1, sin(t)) -
						0.014 * f +
						0.008 * b;
					return [X * sin(a), Y, F.c(y0)[1] + 0.004 + X * cos(a)];
				},
			});
		lay(-0.01, 0.034 * sz, 0.03 * sz, 0.024 * sz, 0);
		lay(0.022, 0.022 * sz, 0.032 * sz * (1 + max(0, hi) * 0.5), 0.02 * sz, 2.1);
		let more = {};
		const n = o.tails ?? 0;
		const c2 = o.front && n && hang.ends ? new Cloth(m) : c;
		if (n) {
			const B = [];
			const G2 = [];
			for (let i = 0; i < n; i++) {
				const e = tailStrip(m, c2, 'scarf' + i, {
					fringe: o.fringe,
					stripes: o.stripes,
					a: i ? (o.front ? -0.42 : -2.55) : o.front ? 0.38 : 2.65,
					y: y0 - 0.022,
					r: 0.07 * sz + 0.02,
					L: (0.42 + S(o, 'len') * 0.22) * (i ? 0.82 : 1),
					w: 0.105 * sz,
					torn: o.torn,
				});
				B.push(...e.addBones);
				G2.push(...e.springs);
			}
			more = {
				addBones: B,
				springs: c2 !== c && hang.fold ? hang.fold(G2, B, J[H('L_UpperLeg')][1], m) : G2,
			};
		}
		const NO = { no: /Arm|Hand|Hips|Leg/, s: 0.03 };
		return c2 === c
			? done(c, 'neck', LAYER.neck, null, more, NO)
			: [
					done(c, 'neck', LAYER.neck, null, {}, NO),
					done(c2, 'neck', LAYER.neck, null, { ...more, settle: hang.ends }, NO),
				];
	},
	scarf(J, o = {}) {
		return WEAR.cowl(J, { size: -0.35, ...o, tails: +(o.ends ?? o.tails ?? 2) });
	},
	// fur: rows of soft locks laid over a padded ring. s: collar | shawl | ruff
	fur(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const F = m.trunk;
		const big = o.s === 'shawl' ? 1 : 0;
		const ruff = o.s === 'ruff' ? 1 : 0;
		const sz = 1 + S(o, 'size') * 0.35;
		const op = o.open ? 0.3 : 0;
		const G = rng(11);
		const ny = neckAt(m, 'crew');
		const has = k => (ctx.list || []).some(p => p.key === k && p.kind === 'cloth');
		const under = has('outer') ? 0.024 : has('top') ? 0.012 : 0.002;
		const W = (big ? 0.112 : ruff ? 0.04 : 0.06) * sz;
		const pad = (big ? 0.016 : ruff ? 0.024 : 0.018) * sz;
		const memo = new Map();
		const path = a => {
			const k = a.toFixed(3);
			let p = memo.get(k);
			if (p) return p;
			const y0 = ny(a) + 0.012;
			const P = [];
			let L = 0;
			for (let y = y0; y > y0 - 0.3 && L < W * 1.5; y -= 0.003) {
				const R1 = max(F.r(y, a), 0.04);
				const z = F.c(y)[1];
				const q = [R1 * sin(a), y, z + R1 * cos(a)];
				if (P.length) L += hypot(...sub(q, P[P.length - 1].q));
				P.push({ q, L });
			}
			memo.set(k, P);
			return P;
		}; // down the neck and out over the shoulder
		const base = (a, t) => {
			const P = path(a);
			const s = clamp(t, 0, 1.4) * W;
			let i = 1;
			while (i < P.length - 1 && P[i].L < s) i++;
			const A = P[i - 1];
			const B = P[i];
			const f = clamp((s - A.L) / (B.L - A.L || 1), 0, 3);
			const q = [0, 1, 2].map(e => lerp(A.q[e], B.q[e], f));
			const A2 = P[max(0, i - 8)].q;
			const B2 = P[min(P.length - 1, i + 8)].q;
			const dr = hypot(B2[0], B2[2]) - hypot(A2[0], A2[2]);
			const dy = B2[1] - A2[1];
			const n = norm([-dy * sin(a), max(0, dr), -dy * cos(a)]);
			const h = under + pad * sin(clamp(t * 0.86 + 0.1) * PI) ** 0.7;
			return on(q, add(q, n, h));
		};
		c.sheet({
			nu: 44,
			nv: 9,
			wrap: !op,
			inn: 1,
			th: 0.008,
			r: 0,
			ri: 2,
			c: v => [0, m.uc[1], F.c(m.uc[1])[1]],
			P: (u, v) => base(op ? lerp(op, TAU - op, u) : TAU * u, 1 - v),
		});
		const rows = big ? 6 : 4;
		const n = big ? 34 : 28;
		for (let j = 0; j < rows; j++)
			for (let i = 0; i < n; i++) {
				const u = (i + (j % 2) * 0.5 + (G() - 0.5) * 0.3) / n;
				const a = op ? lerp(op, TAU - op, u) : TAU * u;
				const t = lerp(0.02, 0.86, j / (rows - 1));
				const p = base(a, t);
				const q = base(a + (G() - 0.5) * 0.16, t + 0.32);
				const nn = norm(add(sub(p, p.b), [sin(a), 0.4, cos(a)], 0.006));
				const l = (0.026 + G() * 0.01) * sz * (big ? 1.2 : 1);
				const d = norm(sub(q, p));
				const f = (0.0165 + G() * 0.003) * sz;
				const e = add(add(p, d, l * 1.15), nn, l * 0.22);
				const mid = add(add(p, d, l * 0.55), nn, l * 0.22);
				const rg = j === rows - 1 ? 6 : 0;
				lock(c, [add(p, nn, -0.008), mid, e], [f * 0.9, f, 0.0012], [0.01, 0.011, 0.0012], nn, rg, p);
			}
		return done(c, 'neck', LAYER.neck, null, {}, { no: /Arm|Hand|Hips|Leg/, s: 0.035 });
	},
	// legs: big slouchy warmers
	warmers(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const T = lerp(m.an[1], m.crotch, clamp(0.52 + S(o, 'len') * 0.24));
		const B = m.an[1] - 0.028;
		const sz = S(o, 'size');
		const sl = o.slouch ?? 0.6;
		c.half(c =>
			c.sheet({
				nu: 36,
				nv: 40,
				wrap: 1,
				inn: 4,
				th: 0.006,
				ds: 2,
				r: (u, v) => (v > 0.9 ? 1 : 0),
				ri: 2,
				c: v => {
					const q = m.legC(lerp(B, T, v));
					return [q[0], lerp(B, T, v), q[1]];
				},
				P: (u, v) => {
					const a = TAU * u;
					const y = lerp(B + 0.02 * max(0, cos(a)), T, v);
					const q = m.legC(max(y, m.an[1]));
					const r = m.leg.r(max(y, m.an[1] - 0.01), a);
					return [q[0] + r * sin(a), y, q[1] + r * cos(a)];
				},
				D: (u, v) => {
					const a = TAU * u;
					const y = lerp(B, T, v);
					const low = 1 - v;
					const inn = max(0, -sin(a));
					let d =
						0.01 +
						max(0, worn(m, /^legs$/, y, a, 1, 1, 1) - m.leg.r(max(y, m.an[1]), a)) +
						(0.012 + 0.038 * (1 + sz * 0.7) * low ** 0.8) * smooth(1, 0.84, v);
					d +=
						sl *
						(0.0085 * sin(y * 128 + sin(a * 2 + 1) * 1.6) + 0.005 * sin(y * 71 - a)) *
						smooth(0.88, 0.6, v);
					d *= 1 - 0.35 * inn;
					const s = shoeR(m, y, a);
					if (s) d = max(d, s + 0.008 - m.leg.r(max(y, m.an[1] - 0.01), a));
					return v > 0.9
						? 0.014 + max(0, worn(m, /^legs$/, y, a, 1, 1, 1) - m.leg.r(y, a)) + 0.002 * sin(v * 60)
						: d;
				},
				post: p => (p[0] < 0.0012 ? [0.0012, p[1], p[2]] : p),
			}),
		);
		return done(
			c,
			'warmers',
			3.5,
			(x, y) => (abs(x) > 0.3 ? -1 : min(y - B + 0.022, T - y)),
			{ squeeze: 1 },
			NOFOOT,
		);
	},
});
// One soft lock of fur: a flat tapered tube that shades like the mass it lies on
function lock(c, [a, b, e], wd, th, nn, rg, base) {
	const nu = 6;
	const nv = 4;
	const id = [];
	for (let j = 0; j <= nv; j++) {
		const t = j / nv;
		const u = 1 - t;
		const q = [0, 1, 2].map(k => u * u * a[k] + 2 * u * t * b[k] + t * t * e[k]);
		const d = norm([0, 1, 2].map(k => u * (b[k] - a[k]) + t * (e[k] - b[k])));
		const s = norm(cross(d, nn));
		const n = cross(s, d);
		const k = t * 2;
		const i = min(1, floor(k));
		const W1 = lerp(wd[i], wd[i + 1], k - i);
		const T1 = lerp(th[i], th[i + 1], k - i);
		for (let h = 0; h <= nu; h++) {
			const A = (h / nu) * TAU;
			const x = cos(A);
			const y = sin(A);
			const o = [0, 1, 2].map(v => s[v] * x * W1 + n[v] * y * T1);
			id.push(
				c.v(
					[q[0] + o[0], q[1] + o[1], q[2] + o[2]],
					norm(
						add(
							[0, 1, 2].map(v => (s[v] * x * 0.5 + n[v] * y) * 0.3),
							nn,
							0.8,
						),
					),
					0,
					null,
					base.b || base,
				),
			);
		}
	}
	for (let j = 0; j < nv; j++)
		for (let h = 0; h < nu; h++) {
			const o = j * (nu + 1) + h;
			c.q(id[o], id[o + 1], id[o + nu + 2], id[o + nu + 1], rg);
		}
}
function tailStrip(m, c, key, o) {
	const { a, y, r, L, w } = o;
	const F = m.trunk;
	const z = F.c(y)[1];
	const lay = (yy, e, k) => {
		const q = max(yy, m.crotch);
		const wide = b => {
			let v = 0;
			for (const h of [-0.4, -0.2, 0, 0.2, 0.4])
				for (const u of [0, 0.05, 0.1]) v = max(v, F.r(min(q + u, m.uc[1]), b + h) - u * 0.12);
			return v;
		};
		let R1 = max(r, wide(a) + 0.046);
		let b = a;
		for (let i = 0; i < 3; i++) {
			b = a + e / R1;
			R1 = max(r, wide(b) + 0.046);
		}
		return [(R1 + k) * sin(b), yy, z + (R1 + k) * cos(b)];
	};
	const hg = hang(m, key, {
		n: 1,
		js: 5,
		y0: y - 0.01,
		y1: y - L,
		a0: a,
		a1: a,
		rad: (q, yy) => {
			const R1 = max(r, F.r(max(yy, m.crotch), a) + 0.04);
			return [R1 * sin(a), yy, z + R1 * cos(a)];
		},
		parent: H('C_UpperChest'),
		what: 'scarf',
		stiff: 0.5,
		soft: 0.03,
		ramp: 0.05,
		near: { no: /Arm|Hand|Leg|Hips/ },
	});
	c.sheet({
		nu: 6,
		nv: 30,
		inn: 'all',
		solid: 1,
		th: 0.006,
		sg: 0,
		r: (u, v) => (o.stripes ? (v > 0.06 && v < 0.3 && floor(v * 30) % 2 ? 4 : 0) : v < 0.1 ? 1 : 0),
		ri: 0,
		c: () => [0, y, z],
		w: p => hg.w(p, a),
		P: (u, v) => {
			const yy = y - L * (1 - v) + (o.torn ? torn(u * 5 + a, 0.8) * (1 - v) : 0);
			const e = (u - 0.5) * w * (1 + 0.12 * sin(v * 7)) * smooth(1.06, 0.8, v) + (u - 0.5) * 0.03;
			const q = lay(yy, e, 0.004 * sin(u * PI * 2 + v * 5));
			return q;
		},
	});
	if (o.fringe)
		for (let i = 0; i < 9; i++)
			c.sheet({
				nu: 1,
				nv: 4,
				inn: 'all',
				solid: 1,
				th: 0.003,
				sg: 0,
				r: o.stripes ? 4 : 1,
				ri: o.stripes ? 4 : 1,
				c: () => [0, y, z],
				w: p => hg.w(p, a),
				P: (u, v) => {
					const yy = y - L + 0.006 - 0.045 * (1 - v);
					const e =
						((i + 0.5) / 9 - 0.5) * (w * 1.05 + 0.03) + (u - 0.5) * 0.0065 + 0.003 * sin(i * 2.1) * (1 - v);
					return lay(yy, e, 0);
				},
			});
	return hg.more;
}

// footwear

export const SHOES = {
	hightop: { so: 0.026, layers: 'flat', toe: 0.04, vamp: 0.072, shaft: 0.075, cap: 1, laces: 6, foxing: 1 },
	trainer: { so: 0.03, layers: 'run', toe: 0.04, vamp: 0.064, shaft: 0.004, laces: 4, bar: 1 },
	loafer: {
		so: 0.014,
		heel: 0.022,
		layers: 'thin',
		toe: 0.038,
		vamp: 0.046,
		shaft: 0.004,
		slip: 1,
		strap: 1,
	},
	boot: { so: 0.046, layers: 'lug', toe: 0.056, vamp: 0.086, shaft: 0.092, laces: 5, roll: 1, wide: 1.1 },
	combat: {
		so: 0.036,
		heel: 0.014,
		layers: 'lug',
		toe: 0.05,
		vamp: 0.08,
		shaft: 0.185,
		laces: 9,
		tall: 1,
		wide: 1.04,
	},
	tall: { so: 0.022, heel: 0.018, layers: 'thin', toe: 0.042, vamp: 0.072, shaft: 0.285, tall: 1, band: 1 },
	rain: {
		so: 0.024,
		layers: 'flat',
		toe: 0.054,
		vamp: 0.08,
		shaft: 0.215,
		tall: 1,
		wide: 1.08,
		band: 1,
		foxing: 1,
	},
	heelboot: { so: 0.012, layers: 'thin', toe: 0.036, vamp: 0.066, shaft: 0.085, high: 0.055, wide: 0.96 },
	heeltall: {
		so: 0.012,
		layers: 'thin',
		toe: 0.036,
		vamp: 0.066,
		shaft: 0.285,
		tall: 1,
		high: 0.062,
		wide: 0.96,
		band: 1,
	},
	pump: { so: 0.01, layers: 'thin', toe: 0.034, vamp: 0.04, shaft: 0.004, slip: 1, high: 0.062, wide: 0.94 },
	slide: { so: 0.018, layers: 'bed', open: 1, band1: 1 },
	sandal: { so: 0.018, layers: 'bed', open: 1, straps: 1 },
};
WEAR.shoes = (J, o = {}) => {
	const m = M(J);
	const C = SHOES[o.s] || SHOES.trainer;
	const an = m.an;
	const tb = J[H('L_ToeBase')];
	const ids = [H('L_Foot'), H('L_ToeBase'), H('R_Foot'), H('R_ToeBase'), H('L_LowerLeg'), H('R_LowerLeg')];
	const z0 = an[2] - 0.07;
	const L = max(
		0.246,
		(m.toeZ ||= (() => {
			let z = 0;
			const P = m.sk.pos;
			for (let i = 0; i < m.sk.n; i++) if (P[i * 3 + 1] < an[1]) z = max(z, P[i * 3 + 2]);
			return z - z0 + 0.01;
		})()),
	);
	const wd = C.wide || 1;
	const so = C.so * (1 + S(o, 'sole') * 0.8 * (C.open ? 0.3 : 1));
	const X = an[0] + 0.01;
	const side = { v: 1 };
	const P1 = prof([
		[0, 0.024],
		[0.06, 0.035],
		[0.25, 0.036],
		[0.45, 0.038],
		[0.68, 0.047],
		[0.86, 0.043],
		[0.96, 0.026],
		[1, 0.006],
	]);
	const P2 = prof([
		[0, 0.024],
		[0.06, 0.033],
		[0.28, 0.029],
		[0.45, 0.028],
		[0.7, 0.036],
		[0.88, 0.036],
		[0.96, 0.023],
		[1, 0.006],
	]);
	const w = (x, y, z) => {
		const t = smooth(tb[2] - 0.02, tb[2] + 0.03, z);
		const k = smooth(an[1] + 0.01, an[1] + 0.055, y);
		const l = side.v > 0;
		return [l ? 0 : 2, (1 - t) * (1 - k), l ? 1 : 3, t * (1 - k), l ? 4 : 5, k];
	};
	const FT = (m.foot3 ||= (() => {
		// the real foot in slices: how far it reaches at each angle
		const n = 28;
		const K = 34;
		let T = Array.from({ length: K }, () => new Float32Array(n));
		const P = m.sk.pos;
		const I = m.sk.idx;
		for (let i = 0; i < I.length; i += 3) {
			const t = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
			if (t.some(k => P[k] < 0 || P[k + 1] > an[1] + 0.03)) continue;
			for (let e = 0; e <= 6; e++)
				for (let f = 0; f <= 6 - e; f++) {
					const A = e / 6;
					const B = f / 6;
					const C1 = 1 - A - B;
					const v = [0, 1, 2].map(k => P[t[0] + k] * A + P[t[1] + k] * B + P[t[2] + k] * C1);
					const z = (v[2] - z0) / L;
					if (z < 0 || z > 1 || v[1] > an[1] + 0.01) continue;
					const x = v[0] - X;
					const yy = max(0, v[1]);
					const a = round((atan2(yy, -x) / PI) * (n - 1));
					const k = round(z * (K - 1));
					T[k][a] = max(T[k][a], hypot(x, yy));
				}
		}
		for (let q = 0; q < 12; q++) {
			const O = T.map(e => e.slice());
			for (let k = 0; k < K; k++)
				for (let a = 0; a < n; a++) {
					const N = [
						O[max(0, k - 1)][a],
						O[min(K - 1, k + 1)][a],
						O[k][max(0, a - 1)],
						O[k][min(n - 1, a + 1)],
					];
					const live = N.filter(v => v > 0);
					const mean = live.length ? live.reduce((s, v) => s + v, 0) / live.length : 0;
					T[k][a] = O[k][a] ? (q < 1 ? max(O[k][a], mean) : O[k][a] * 0.4 + mean * 0.6) : mean;
				}
		}
		return (t, u) => {
			const f = clamp(t) * (K - 1);
			const i = min(K - 2, floor(f));
			const g = clamp(u) * (n - 1);
			const j = min(n - 2, floor(g));
			const s = f - i;
			const v = g - j;
			return lerp(lerp(T[i][j], T[i][j + 1], v), lerp(T[i + 1][j], T[i + 1][j + 1], v), s);
		};
	})());
	const end = t => Math.sqrt(clamp((1 - t) / 0.1)) * Math.sqrt(clamp(t / 0.05));
	const calm = f => {
		let A = Array.from({ length: 41 }, (_, i) => f(i / 40));
		for (let q = 0; q < 14; q++)
			A = A.map((v, i) => (i < 3 || i > 37 ? v : (A[i - 1] + v * 2 + A[i + 1]) / 4));
		return t => {
			const x = clamp(t) * 40;
			const i = min(39, floor(x));
			return lerp(A[i], A[i + 1], x - i);
		};
	};
	const W1 = calm(t => max(P1(t), (max(FT(t, 1), FT(t, 0.92)) + 0.0055) * end(t)));
	const W2 = calm(t => max(P2(t), (max(FT(t, 0), FT(t, 0.08)) + 0.0055) * end(t)));
	const rim = u => {
		const a = u * TAU;
		const t = 0.5 - 0.5 * cos(a);
		const s = sin(a) >= 0 ? 1 : -1;
		return [X + s * (s > 0 ? W1(t) : W2(t)) * wd * (abs(sin(a)) < 1e-6 ? 0 : 1), z0 + t * L, t];
	};
	const he = C.heel || 0;
	const lift = t => 0.012 * smooth(0.74, 1, t) ** 2 + 0.003 * smooth(0.12, 0, t);
	const up = t => he * smooth(0.62, 0.3, t);
	const top0 = t => so + up(t) + lift(t);
	const len = S(o, 'len');
	const H0 = an[1] + max(0.004, C.shaft * (1 + len * 0.35) || 0);
	const p0 = C.layers;
	const LAY = {
		flat: [
			[0, 0, 3],
			[0.98, 0, 3],
			[1.05, 0.003, 3],
			[1.07, 0.2, 6],
			[1.07, 0.7, 6],
			[1.065, 0.72, 4],
			[1.065, 0.84, 4],
			[1.05, 0.86, 6],
			[1.02, 1, 6],
			[0.4, 1, 6],
		],
		run: [
			[0, 0, 3],
			[0.9, 0, 3],
			[1.04, 0.08, 3],
			[1.12, 0.24, 6],
			[1.13, 0.66, 6],
			[1.1, 0.74, 4],
			[1.08, 0.86, 6],
			[0.99, 1, 6],
			[0.4, 1, 6],
		],
		thin: [
			[0, 0, 3],
			[0.96, 0, 3],
			[1.045, 0.1, 6],
			[1.05, 0.8, 6],
			[1.0, 1, 6],
			[0.4, 1, 6],
		],
		lug: [
			[0, 0, 3],
			[0.94, 0, 3],
			[1.09, 0.02, 3],
			[1.11, 0.3, 3],
			[1.05, 0.36, 3],
			[1.1, 0.42, 6],
			[1.12, 0.8, 6],
			[1.05, 0.92, 6],
			[1.0, 1, 6],
			[0.4, 1, 6],
		],
		bed: [
			[0, -0.3, 3],
			[0.96, -0.3, 3],
			[1.1, -0.1, 3],
			[1.13, 0.45, 6],
			[1.11, 0.8, 6],
			[1.02, 0.7, 3],
			[0.4, 0.55, 3],
		],
	}[p0];
	const N = LAY.length - 1;
	const rimY = t =>
		so +
		up(0.2) +
		(C.slip ? 0.036 : 0.046) +
		0.01 * smooth(0.16, 0, t) +
		0.2 * smooth(C.slip ? 0.5 : 0.44, C.slip ? 0.62 : 0.56, t); // where the opening of a low shoe runs
	const high = clamp((C.high || 0) + (C.high ? S(o, 'heel') * 0.034 : max(0, S(o, 'heel')) * 0.07), 0, 0.1);
	const p = solid(
		'shoes',
		'cloth',
		ids,
		b => {
			b.skin(w, () => {
				const both1 = fn => {
					side.v = 1;
					fn(1);
					side.v = -1;
					b.in(new THREE.Matrix4().makeScale(-1, 1, 1), () => fn(-1));
					side.v = 1;
				};
				both1(sd => {
					b.grid(
						(u, v) => {
							const q = LAY[Math.round(v * N)];
							const [x, z, t] = rim(u);
							const cx = X;
							const cz = z0 + 0.5 * L;
							const g = p0 === 'lug' && q[1] < 0.35 && q[0] > 0.9 && Math.round(u * 72) % 4 < 2 ? 0.0035 : 0;
							const under = he && q[1] < 0.5 ? 0 : up(t) + 0;
							const hh =
								q[1] * so +
								(q[1] > 0.5
									? up(t)
									: t > 0.42 && he
										? up(0.3) * 0 + he * smooth(0.36, 0.46, t) * smooth(0.9, 0.6, t) * 0.55
										: 0);
							return [
								cx + (x - cx) * (q[0] - g * 6),
								hh + lift(t) * (q[1] < 0 ? 0.6 : 1),
								cz + (z - cz) * (1 + (q[0] - 1) * 0.42 - g * 3),
							];
						},
						72,
						N,
						{ raw: 1, soft: 1, col: (u, v) => R(LAY[Math.round(v * N)][2]) },
					);
					if (C.open) {
						const band = (t0, t1, col, nv = 6, th = 0.0045) => {
							for (const [k, f] of [
								[th, sd > 0],
								[0, sd < 0],
							])
								b.grid(
									(u, v) => {
										const t = lerp(t0, t1, v);
										const a = PI * u;
										const rr = max(FT(t, u) + 0.0015, 0) + k * sin(clamp(v, 0.08, 0.92) * PI) ** 0.35;
										return [X - rr * cos(a), max(so * 0.55, rr * sin(a)), z0 + t * L];
									},
									24,
									nv,
									{ raw: 1, soft: 1, open: 1, flip: f, col: (u, v) => R(k ? col : 2) },
								);
						};
						if (C.band1) band(0.6, 0.84, 0, 10, 0.007);
						if (C.straps) {
							band(0.76, 0.84, 0);
							band(0.57, 0.64, 0);
							const y = an[1] + 0.012;
							b.grid(
								(u, v) => {
									const a = TAU * u;
									const q = m.legC(y);
									const rr = m.leg.r(y, a) + 0.0035;
									const e = TAU * v;
									return [
										q[0] + (rr + 0.0022 * cos(e)) * sin(a),
										y - 0.006 * cos(a) + 0.006 * sin(e),
										q[1] + (rr + 0.0022 * cos(e)) * cos(a),
									];
								},
								28,
								8,
								{ raw: 1, soft: 1, open: 1, flip: sd < 0, col: R(0) },
							);
						}
						return;
					}
					const vamp = prof([
						[0, C.shaft > 0.06 ? 0.046 : 0.058],
						[0.12, C.shaft > 0.06 ? 0.058 : 0.062],
						[0.3, C.vamp],
						[0.48, lerp(C.toe, C.vamp, 0.72)],
						[0.64, lerp(C.toe, C.vamp, 0.3)],
						[0.8, C.toe],
						[0.93, C.toe * 0.78],
						[1, 0.012],
					]);
					const sh = C.slip
						? prof([
								[0, 0.05],
								[0.1, 0.054],
								[0.3, 0.04],
								[0.44, 0.038],
								[0.6, 0.046],
								[0.78, C.toe],
								[0.93, 0.028],
								[1, 0.01],
							])
						: vamp;
					// the upper; low shoes are open where the leg comes out
					b.grid(
						(u, v) => {
							const t = v;
							const a = PI * u;
							const wi =
								lerp(W2(t), W1(t), smooth(0.2, 0.8, u)) *
								wd *
								(1.0 + 0.04 * bump(t, 0.8, 0.16)) *
								Math.sqrt(clamp(t / 0.05));
							const h = sh(t);
							let x = -spow(cos(a), 0.74) * wi;
							let y = top0(t) - 0.005 + spow(sin(a), 0.82) * h;
							if (y > so * 0.5) {
								const ang = atan2(y, -x) / PI;
								const need = FT(t, ang) + 0.0045;
								const R1 = hypot(x, y);
								if (need > R1) {
									const k = need / R1;
									const up1 = smooth(so + 0.004, so + 0.034, y);
									x *= lerp(1, k, end(t) * up1);
									y *= lerp(1, k, up1);
								}
							}
							if (v > 0.999) return [X, so * 0.9 + lift(1), z0 + L * 0.985 + 0.006];
							return [X + x, C.shaft > 0.01 ? y : min(y, rimY(t)), z0 + t * L * 0.985 + 0.003];
						},
						28,
						40,
						{
							raw: 1,
							soft: 1,
							open: 1,
							flip: sd > 0,
							col: (u, v) => {
								const s = abs(u - 0.5) * 2;
								return R(
									C.cap && v > 0.8
										? 6
										: C.bar && s > 0.5 && abs(v - 0.42 - (s - 0.5) * 0.22) < 0.04
											? 4
											: C.bar && v < 0.14
												? 3
												: 0,
								);
							},
						},
					);
					const yA = so + up(0.2) + 0.03;
					const leg = (y, a) => {
						const q = m.legC(max(y, an[1]));
						const rr = m.leg.r(max(y, an[1] + 0.006), a);
						return [q[0], q[1], rr];
					};
					const ring = (y, a, k) => {
						const [cx, cz, rr] = leg(y, a);
						const f = smooth(an[1] + 0.035, an[1] - 0.03, y);
						const ax = X;
						const az = an[2] + 0.002;
						const R0 = lerp(rr + 0.0085, 0.046 + 0.012 * max(0, cos(a)), f) + k;
						return [lerp(cx, ax, f) + R0 * sin(a), y, lerp(cz, az, f) + R0 * cos(a)];
					};
					if (C.shaft > 0.01) {
						const wv = C.tall ? 28 : 16;
						const T2 = v => lerp(yA, H0, v);
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const n = C.roll && v > 0.86 ? 0.004 : 0;
								const y = T2(min(1, v / 0.94)) - (v > 0.94 ? ((v - 0.94) / 0.06) * 0.01 : 0);
								const fold =
									C.tall && !C.band ? 0.0016 * sin(y * 150 + sin(a * 2)) * bump(y, an[1] + 0.03, 0.05) : 0;
								return ring(y + 0.006 * max(0, -cos(a)) * v, a, n + fold - (v > 0.94 ? 0.0065 : 0) + 0.002);
							},
							32,
							wv,
							{
								raw: 1,
								soft: 1,
								open: 1,
								flip: sd < 0,
								col: (u, v) => R(v > 0.94 ? 2 : C.band && v > 0.86 ? 6 : C.roll && v > 0.84 ? 3 : 0),
							},
						);
						if (C.roll)
							b.grid(
								(u, v) => {
									const a = TAU * u;
									const q = TAU * v;
									return ring(H0 - 0.004 + 0.011 * sin(q), a, 0.005 + 0.008 * cos(q));
								},
								28,
								12,
								{ raw: 1, soft: 1, open: 1, flip: sd < 0, col: R(3) },
							);
					} else if (!C.slip)
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const q = TAU * v;
								const f = max(0, cos(a));
								const y = C.slip ? so + up(0.2) + 0.044 - 0.01 * f : so + 0.062 - 0.008 * f;
								return [
									X + (0.0335 + 0.0055 * cos(q)) * sin(a),
									y + 0.0055 * sin(q),
									z0 + 0.062 + (0.046 + 0.0055 * cos(q) + 0.014 * f) * cos(a),
								];
							},
							28,
							10,
							{ raw: 1, soft: 1, open: 1, flip: sd < 0, col: R(C.slip ? 6 : 3) },
						);
					if (C.laces) {
						const n = C.laces;
						const zt = t => [so + vamp(t) + lift(t) + 0.002 + up(t), z0 + t * L];
						for (let i = 0; i < n; i++) {
							const f = i / (n - 1);
							const low = 0.6;
							const cross = (p1, w2) =>
								b.tube(
									[
										[p1[0] - w2, p1[1] - 0.01, p1[2] - 0.005],
										[p1[0] - w2 * 0.4, p1[1], p1[2]],
										[p1[0] + w2 * 0.4, p1[1], p1[2]],
										[p1[0] + w2, p1[1] - 0.01, p1[2] - 0.005],
									],
									0.003,
									{ rb: 0.0022, hint: [0, 1, 0.6], nu: 8, nv: 8, soft: 1, col: R(4) },
								);
							const reach = C.shaft > 0.06 ? f * (C.shaft + 0.09) : f * 0.055;
							if (reach < 0.06) {
								const t = low - (reach / L) * 1.05;
								const [y, z] = zt(t);
								cross([X, y, z], 0.02);
							} else {
								const y = lerp(so + vamp(0.36) + 0.012, H0 - 0.022, (reach - 0.06) / (C.shaft + 0.03));
								const q = ring(y, 0, 0.0035);
								cross([q[0], y, q[2]], 0.017);
							}
						}
					}
					if (C.strap) {
						b.grid(
							(u, v) => {
								const t = lerp(0.5, 0.6, v);
								const a = PI * u;
								const wi = lerp(W2(t), W1(t), smooth(0.2, 0.8, u)) * 1.045;
								return [
									X - spow(cos(a), 0.74) * wi,
									top0(t) - 0.004 + spow(sin(a), 0.82) * (sh(t) + 0.0035),
									z0 + t * L,
								];
							},
							24,
							4,
							{ raw: 1, soft: 1, open: 1, flip: sd > 0, col: R(3) },
						);
						b.blob([X, top0(0.55) + sh(0.55) + 0.001, z0 + 0.55 * L], [0.01, 0.0035, 0.005], {
							nu: 12,
							nv: 8,
							soft: 1,
							col: R(5),
						});
					}
				});
			});
		},
		{ layer: LAYER.shoes },
	);
	p.bare = 1;
	if (C.tall) p.boot = H0;
	if (!C.open) {
		const near1 = (x, y, z) => {
			if (y < an[1] + 0.02) return 0.06;
			const q = m.legC(y);
			const dx = abs(x) - q[0];
			const dz = z - q[1];
			return m.leg.r(y, atan2(dx, dz)) + 0.034 - hypot(dx, dz);
		};
		const deep = (x, y, z) =>
			abs(x) > 0.3
				? -1
				: min(
						near1(x, y, z),
						C.shaft > 0.01 ? H0 - y - 0.012 * smooth(0, 0.06, z - an[2]) : rimY((z - z0) / L) - y,
					);
		p.cover = deep;
		p.hide = (x, y, z) => deep(x, y, z) - 0.004;
	}
	if (!high) return p;
	p.heel = high; // the block reaches from the lifted heel back down to the floor
	const c = new Cloth(m);
	const thin = C.high ? (o.block ? 0.85 : 0.42) : 1;
	const zh = z0 + 0.034;
	const ball = tb[2];
	const y1 = so * 0.8 + he;
	const foot = () => [[H('L_Foot'), 1]];
	const ring = (a, k) => [
		X + spow(sin(a), 0.8) * 0.031 * k,
		zh + spow(cos(a), 0.8) * 0.033 * k - 0.006 * (1 - k),
	];
	c.half(c => {
		c.sheet({
			nu: 22,
			nv: 7,
			wrap: 1,
			inn: 0,
			sg: 0,
			bot: false,
			top: false,
			r: 3,
			c: v => [X, v * y1, zh],
			w: foot,
			P: (u, v) => {
				const [x, z] = ring(TAU * u, lerp(thin, 1, v ** 1.8));
				const y = y1 * v;
				return on([x, y, lerp(ball, z, v)], [x, y, z]);
			},
		});
		c.sheet({
			nu: 22,
			nv: 2,
			wrap: 1,
			inn: 0,
			sg: 0,
			bot: false,
			top: false,
			r: 3,
			c: () => [X, 0.05, zh],
			w: foot,
			P: (u, v) => {
				const [x, z] = ring(TAU * u, thin * max(0.02, v));
				return on([x, 0.0005, ball], [x, 0.0005, z]);
			},
		});
	});
	return [p, c.prim('shoes', { layer: LAYER.shoes, bare: 1 })];
};

// armour
// Plates are cut from the body like everything else, held clear of the clothes under them, and edged
const overAll = m => {
	const has = k => (ctx.list || []).some(p => p.key === k && p.kind === 'cloth');
	return has('outer') ? 0.034 : has('top') ? 0.019 : 0.007;
};
const smoothTop = (m, y, a) => {
	let r = 0;
	for (let e = -2; e <= 2; e++) r = max(r, m.trunk.r(y + e * 0.012, a));
	return r;
};
Object.assign(WEAR, {
	// chest: front (and back) plate. s: plate | leather | harness
	plate(J, o = {}) {
		const m = M(J);
		const c = hang.kit ? hang.kit(m) : new Cloth(m);
		const s = o.s || 'plate';
		const F = m.trunk;
		const gap = hang.shell ? 0.005 : overAll(m);
		const yT = m.sh[1] + 0.004;
		const yB = lerp(m.sp[1] + 0.075, m.waist + 0.02, 0.5 - S(o, 'len') * 0.5);
		const at = (a, y, k = 0) => {
			const z = F.c(y)[1];
			const r0 = F.r(y, a);
			const hi = F.r(clamp(m.uc[1], yB, yT), a);
			const rr =
				max(smoothTop(m, y, a), y < m.uc[1] ? hi - (m.uc[1] - y) * 0.1 * smooth(-0.1, 0.6, cos(a)) : 0) +
				gap +
				k;
			return on([r0 * sin(a), y, z + r0 * cos(a)], [rr * sin(a), y, z + rr * cos(a)]);
		};
		if (s === 'harness' && hang.belt) {
			const yH = lerp(m.waist, m.uc[1], 0.62);
			const b1 = hang.belt(c, m, yH, { w: 0.028 });
			const Z = b1.spot(b1.T * 0.5);
			for (const sd of [1, -1]) {
				const t = hang.over(c, m, sd, [sd * 0.012, yH + 0.016], [sd * 0.058, yH], { w: 0.026 });
				hang.buckle(c, t, 0.2, 0.013, 5);
			}
			Z.add(b =>
				b.grid(
					(u, v) => {
						const t = TAU * u;
						const e = TAU * v;
						const f = 0.0185 + 0.0036 * cos(e);
						return Z.map(f * sin(t), 0.008 + f * cos(t), 0.0064 + 0.0036 * sin(e));
					},
					24,
					8,
					{ raw: 1, soft: 1, col: R(5) },
				),
			);
			return done(
				c,
				'armour',
				LAYER.outer + 0.3,
				null,
				{ settle: hang.tie, tapes: c.tapes },
				{ legs: SEAT(m) },
			);
		}
		if (s === 'harness') {
			const w2 = 0.016;
			const band = (P0, n = 40) =>
				c.sheet({
					nu: n,
					nv: 2,
					inn: 'all',
					solid: 1,
					th: 0.003,
					sg: 0,
					r: 3,
					ri: 3,
					c: () => [0, m.ch[1], F.c(m.ch[1])[1]],
					P: (u, v) => P0(u, (v - 0.5) * 2 * w2),
				});
			for (const sd of [1, -1])
				band((u, e) => {
					const a = sd * lerp(-0.3, 1.15, u);
					const y = lerp(yB + 0.05, yT - 0.012, u);
					return at(a, y + e * 0.8, 0.003 * u);
				});
			c.sheet({
				nu: 56,
				nv: 2,
				wrap: 1,
				inn: 'all',
				solid: 1,
				th: 0.003,
				sg: 0,
				r: 3,
				ri: 3,
				P: (u, v) => at(TAU * u, yB + 0.05 + (v - 0.5) * 2 * w2, 0.001),
			});
			const q = at(0, yB + 0.085, 0.006);
			c.add(
				b =>
					b.grid(
						(u, v) => {
							const t = TAU * u;
							const e = TAU * v;
							return [
								q[0] + (0.019 + 0.004 * cos(e)) * sin(t),
								q[1] + (0.019 + 0.004 * cos(e)) * cos(t),
								q[2] + 0.004 * sin(e),
							];
						},
						24,
						8,
						{ raw: 1, soft: 1, col: R(5) },
					),
				null,
				q,
			);
			return done(c, 'armour', LAYER.outer + 0.3, null, {}, { legs: SEAT(m) });
		}
		const half = s === 'leather' ? 1.32 : 1.12;
		const edge = (u, v) => {
			const x = abs(u - 0.5) * 2;
			return v > 0.9 || v < 0.08 || x > 0.93 ? 6 : 0;
		};
		const shape = sd =>
			c.sheet({
				nu: 30,
				nv: 22,
				inn: 'all',
				th: 0.006,
				sg: 0,
				calm: 3,
				r: edge,
				ri: 2,
				c: () => [0, m.uc[1], F.c(m.uc[1])[1]],
				P: (u, v) => {
					const x = (u - 0.5) * 2;
					const arm = smooth(0.46, 0.96, v);
					const top = lerp(yT - 0.05, yT - 0.012, smooth(0.25, 0.85, abs(x)));
					const bot = yB + (s === 'plate' ? -0.026 * (1 - abs(x)) + 0.012 * abs(x) : 0);
					const y = lerp(bot, top, v);
					const a = x * half * (1 - 0.36 * arm);
					return at(
						sd > 0 ? a : PI + a,
						y,
						(s === 'plate' && sd > 0 ? 0.007 * (1 - min(1, abs(x) * 3.2)) : 0) -
							0.004 * smooth(0.88, 1, abs(x)),
					);
				},
			});
		shape(1);
		if (o.back !== 0) shape(-1);
		for (const sd of [1, -1]) {
			if (hang.over) {
				const t = hang.over(c, m, sd, [sd * 0.07, yT - 0.052], [sd * 0.066, yT - 0.052], {
					w: 0.034,
					x: 0.076,
					pin: 1,
				});
				hang.buckle(c, t, 0.13, 0.017, 5);
			} else
				c.sheet({
					nu: 22,
					nv: 2,
					inn: 'all',
					solid: 1,
					th: 0.003,
					sg: 0,
					r: 3,
					ri: 3,
					c: () => [sd * 0.06, m.uc[1], F.c(m.uc[1])[1]],
					P: (u, v) => {
						const a = sd * lerp(0.72, PI - 0.72, u);
						const k = sin(u * PI);
						const y = yT - 0.03 + 0.046 * k ** 0.6 + 0;
						const q = F.c(y)[1];
						const r0 = min(F.r(yT - 0.03, a), 0.115);
						const w3 = (v - 0.5) * 0.03;
						const x = sd * (0.074 + w3);
						const z = q + lerp(0.105, -0.1, u) * 0.95;
						const yy = (() => {
							let Y = yT + 0.05;
							while (Y > yT - 0.12 && F.r(Y, atan2(x, z - F.c(Y)[1])) < hypot(x, z - F.c(Y)[1])) Y -= 0.003;
							return Y;
						})();
						return on([x, yy, z], [x, yy + gap * 0.8, z + sign(z - q) * gap * 0.5]);
					},
				});
			for (const f of [1, -1])
				c.sheet({
					nu: 10,
					nv: 2,
					inn: 'all',
					solid: 1,
					th: 0.003,
					sg: 0,
					r: 3,
					ri: 3,
					c: () => [0, yB, F.c(yB)[1]],
					P: (u, v) =>
						at(
							sd * lerp(half - 0.1, PI - half + 0.1, u),
							yB + (f > 0 ? 0.04 : 0.085) + (v - 0.5) * 0.02,
							-0.003,
						),
				});
		}
		if (o.inlay !== 0 && s === 'plate') {
			const q = at(0, lerp(yB, yT, 0.6), 0.009);
			c.add(b => b.blob(q, [0.014, 0.019, 0.006], { e: 0.8, nu: 16, nv: 10, soft: 1, col: R(4) }), null, q);
		}
		return done(
			c,
			'armour',
			LAYER.outer + 0.3,
			null,
			hang.shell ? { settle: hang.shell('trunk'), tapes: c.tapes } : {},
			{ legs: SEAT(m), s: 0.04 },
		);
	},
	// shoulder guards, two or three lames that ride on the upper arm. side: left | right for one
	pauldrons(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const gap = hang.shell ? 0.0045 : overAll(m);
		const n = o.n || 3;
		const sz = 1 + S(o, 'size') * 0.3;
		const sd = pickSide(o);
		const q = m.armC(m.sh[0] + 0.02);
		const withArm = x => {
			const k = lerp(0.45, 0.94, smooth(m.sh[0] - 0.025, m.sh[0] + 0.03, x));
			return [
				[H('L_UpperArm'), k],
				[H('L_Shoulder'), 1 - k],
			];
		};
		c.half(c => {
			for (let i = n - 1; i >= 0; i--) {
				const x0 = m.sh[0] - 0.02 + i * 0.032 * sz;
				const L = 0.052 * sz;
				const R0 = 0.052 + gap + 0.0035 * (n - i) + 0.004 * sz;
				c.sheet({
					nu: 24,
					nv: 8,
					inn: 'all',
					th: 0.005,
					sg: 0,
					r: (u, v) => (v > 0.84 || u < 0.05 || u > 0.95 ? 6 : 0),
					ri: 2,
					c: () => [x0, q[1] - 0.03, q[0]],
					w: p => withArm(p[0]),
					P: (u, v) => {
						const a = lerp(-1.75, 1.75, u);
						const dome = i ? 1 : Math.sqrt(1 - (1 - clamp(v / 0.75)) ** 2 * 0.92);
						const r1 = (R0 + (hang.shell ? -0.0065 - 0.003 * v : 0.01 * sz * v)) * dome;
						const x = x0 + L * v + (i ? 0 : -0.012 * (1 - v));
						const b = m.arm.r(max(x, m.sh[0] + 0.045), a);
						return on(
							[x, q[1] + b * cos(a), q[0] + b * sin(a)],
							[x, q[1] + r1 * cos(a) * 1.02, q[0] + r1 * sin(a)],
						);
					},
				});
			}
			const s = [m.sh[0] + 0.012, q[1] + 0.052 + gap + (hang.shell ? 0.0035 * n - 0.002 : 0.02), q[0]];
			c.add(
				b => b.blob(s, [0.009, 0.006, 0.009], { nu: 14, nv: 8, soft: 1, col: R(5) }),
				withArm(m.sh[0] + 0.012),
				on([m.sh[0] + 0.012, q[1] + 0.05, q[0]], s),
			);
		});
		if (hang.shell)
			c.half(c => {
				const xa = m.sh[0] + 0.062;
				const qa = m.armC(xa);
				const at = (a, x, k) => {
					const r = m.arm.r(x, a);
					return on(
						[x, qa[1] + r * cos(a), qa[0] + r * sin(a)],
						[x, qa[1] + (r + k) * cos(a), qa[0] + (r + k) * sin(a)],
					);
				};
				c.sheet({
					nu: 26,
					nv: 2,
					wrap: 1,
					inn: 'all',
					solid: 1,
					th: 0.0026,
					sg: 0,
					r: 6,
					ri: 6,
					c: () => [xa, qa[1], qa[0]],
					w: () => m.near(xa, qa[1] + 0.03, qa[0], { no: /Hand|LowerArm/ }),
					P: (u, v) => at(TAU * u, xa + (v - 0.5) * 0.02, 0.0034),
				});
			});
		if (sd) c.keep(sd);
		return done(
			c,
			'shoulders',
			LAYER.outer + 0.35,
			null,
			hang.shell ? { settle: hang.shell('arm', { win: 0.01 }) } : {},
		);
	},
	// forearm guards; at: shin for greaves
	bracers(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const leg = o.at === 'shin';
		const sd = pickSide(o);
		const L = S(o, 'len');
		const cy = leg ? lerp(m.an[1], m.kn[1], 0.14) : 0;
		const t0 = leg ? cy : lerp(m.sh[0], m.wr[0], 0.965);
		const t1 = leg ? lerp(m.an[1], m.kn[1], 0.86 + L * 0.12) : lerp(m.sh[0], m.wr[0], 0.66 - L * 0.1);
		const under = leg ? 0 : wornArm(m, lerp(t0, t1, 0.4), 0) ? 1 : 0;
		c.half(c => {
			const at = (a, t, k) => {
				const f = leg ? m.leg : m.arm;
				const r0 = f.r(t, a);
				const q = f.c(t);
				const over1 = leg ? 0 : max(0, wornArm(m, t, a) - r0);
				const r1 = r0 + over1 + 0.0055 + k;
				const P = r =>
					leg ? [q[0] + r * sin(a), t, q[1] + r * cos(a)] : [t, q[1] + r * cos(a), q[0] + r * sin(a)];
				return on(P(r0), P(r1));
			};
			c.sheet({
				nu: 30,
				nv: 12,
				wrap: 1,
				inn: 'all',
				th: 0.004,
				r: (u, v) => (v > 0.86 || v < 0.12 ? 6 : 0),
				ri: 2,
				c: v => {
					const t = lerp(t0, t1, v);
					const q = (leg ? m.leg : m.arm).c(t);
					return leg ? [q[0], t, q[1]] : [t, q[1], q[0]];
				},
				P: (u, v) =>
					at(
						TAU * u,
						lerp(t0, t1, v),
						0.003 * sin(v * PI) + (leg ? 0.01 * smooth(0.6, 1, v) * max(0, cos(TAU * u)) : 0),
					),
			});
			if (o.laces !== 0)
				for (const f of [0.3, 0.62])
					c.sheet({
						nu: 30,
						nv: 2,
						wrap: 1,
						inn: 'all',
						solid: 1,
						th: 0.002,
						r: 3,
						ri: 3,
						c: v => {
							const t = lerp(t0, t1, f);
							const q = (leg ? m.leg : m.arm).c(t);
							return leg ? [q[0], t, q[1]] : [t, q[1], q[0]];
						},
						P: (u, v) => at(TAU * u, lerp(t0, t1, f + (v - 0.5) * 0.09), 0.0062),
					});
		});
		if (sd) c.keep(sd);
		return done(
			c,
			leg ? 'greaves' : 'bracers',
			leg ? LAYER.shoes + 0.2 : LAYER.outer + 0.2,
			null,
			leg
				? {
						settle: (p, list) => {
							for (const q of list)
								if (q.key === 'legs' && !q.skirt && q.baseS)
									for (let i = 0; i < q.n * 3; i += 3) {
										if (sd && q.rest[i] * sd < 0) continue;
										const y = q.rest[i + 1];
										const k = smooth(t0 - 0.035, t0 + 0.004, y) * smooth(t1 + 0.045, t1 - 0.004, y);
										if (k <= 0) continue;
										const e = [0, 1, 2].map(n => q.pos[i + n] - q.baseS[i + n]);
										const l = hypot(...e);
										const f = l > 0.0035 ? lerp(1, 0.0035 / l, k) : 1;
										for (let n = 0; n < 3; n++) q.pos[i + n] = q.baseS[i + n] + e[n] * f;
									}
						},
					}
				: {},
			leg ? NOFOOT : {},
		);
	},
});

// worn over the clothes

const OVER = 0.0095;
const facing = (m, x, y, back) => {
	const F = m.trunk;
	const s = sign(x) || 1;
	let a0 = 0;
	let a1 = PI / 2;
	const ang = a => (back ? PI - s * a : s * a);
	for (let i = 0; i < 16; i++) {
		const a = (a0 + a1) / 2;
		F.r(y, ang(a)) * sin(a) < abs(x) ? (a0 = a) : (a1 = a);
	}
	const a = ang(a0);
	const r = F.r(y, a);
	const z = F.c(y)[1];
	return { p: [r * sin(a), y, z + r * cos(a)], n: norm([sin(a), 0, cos(a)]) };
};
const crest = (m, x, z) => {
	const F = m.trunk;
	let y = m.nk[1] + 0.05;
	while (y > m.sh[1] - 0.06) {
		const c = F.c(y)[1];
		const dx = x;
		const dz = z - c;
		if (F.r(y, atan2(dx, dz)) >= hypot(dx, dz)) break;
		y -= 0.002;
	}
	return { p: [x, y, z], n: [0, 1, 0] };
};
// A strap along a list of { p, n } points: even width, flat on the cloth
function strap(c, pts, o) {
	const L = [0];
	for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hypot(...sub(pts[i].p, pts[i - 1].p)));
	const T = L[L.length - 1];
	const S1 = d => {
		let i = 1;
		while (i < pts.length - 1 && L[i] < d) i++;
		const f = clamp((d - L[i - 1]) / (L[i] - L[i - 1] || 1));
		return {
			p: [0, 1, 2].map(k => lerp(pts[i - 1].p[k], pts[i].p[k], f)),
			n: norm([0, 1, 2].map(k => lerp(pts[i - 1].n[k], pts[i].n[k], f))),
		};
	};
	const nu = o.nu || max(8, round(T / 0.012));
	const off = (o.off ?? 0.0035) + OVER;
	const wd = o.w || 0.012;
	const th = o.th || 0.0025;
	c.sheet({
		nu,
		nv: 2,
		inn: 'all',
		solid: 1,
		th,
		sg: 1,
		r: o.r ?? 3,
		ri: o.r ?? 3,
		c: null,
		w: o.wt,
		P: (u, v) => {
			const d = u * T;
			const q = S1(d);
			const a = S1(max(0, d - 0.01)).p;
			const b = S1(min(T, d + 0.01)).p;
			const t = norm(sub(b, a));
			const s = norm(cross(q.n, t));
			const n = norm(cross(t, s));
			const w1 = wd * (typeof o.taper === 'function' ? o.taper(u) : 1);
			const e = (v - 0.5) * 2;
			const bs = q.p;
			return on(
				bs,
				[0, 1, 2].map(k => q.p[k] + s[k] * e * w1 + n[k] * (off + 0.0012 * (1 - e * e))),
			);
		},
	});
	return { at: u => S1(u * T), T };
}
const over3 = (m, x, yF, yB, n = 14, x1 = x, xB = x) => {
	const P = [];
	const yT = m.sh[1] - 0.012;
	const f0 = facing(m, x1, yT, 0);
	const b0 = facing(m, x1, yT, 1);
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		P.push(facing(m, lerp(x, x1, smooth(0, 1, t)), lerp(yF, yT, t), 0));
	}
	for (let i = 1; i < 10; i++) {
		const t = i / 10;
		const q = crest(m, x1, lerp(f0.p[2], b0.p[2], t));
		q.n = norm([0, sin(t * PI) + 0.25, cos(t * PI)]);
		if (q.p[1] < yT) q.p[1] = yT;
		P.push(q);
	}
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		P.push(facing(m, lerp(x1, xB, smooth(0, 1, t)), lerp(yT, yB, t), 1));
	}
	return P;
};
const buckle = (c, m, q, s = 1, w = null) =>
	c.add(
		b =>
			b.grid(
				(u, v) => {
					const t = TAU * u;
					const e = TAU * v;
					const x = [-q.n[2], 0, q.n[0]];
					const sx = spow(sin(t), 0.5) * (0.013 + 0.0022 * cos(e)) * s;
					const sy = spow(cos(t), 0.5) * (0.011 + 0.0022 * cos(e)) * s;
					const d = OVER + 0.0065 + 0.002 * sin(e);
					return [q.p[0] + x[0] * sx + q.n[0] * d, q.p[1] + sy, q.p[2] + x[2] * sx + q.n[2] * d];
				},
				20,
				6,
				{ raw: 1, soft: 1, col: R(5) },
			),
		w,
		q.p,
	);
Object.assign(WEAR, {
	// neckwear for a shirt collar. s: tie | loose | bow | ribbon | cravat
	tie(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const s = o.s || 'tie';
		const F = m.trunk;
		const y0 = neckAt(m, 'crew')(0) + 0.004;
		const loose = s === 'loose' ? 1 : 0;
		const kn = facing(m, 0, y0 - loose * 0.034, 0);
		const top = add(kn.p, kn.n, OVER + (s === 'bow' || s === 'ribbon' ? 0.019 : 0.0115));
		const yE = lerp(m.waist + 0.045, m.waist - 0.02, 0.5 + S(o, 'len') * 0.5);
		const blade = (yA, yB, w0, w1, x0, x1, k, r, pt = 1, n = 20) =>
			c.sheet({
				nu: 6,
				nv: n,
				inn: 'all',
				solid: 1,
				th: 0.0022,
				sg: 0,
				r,
				ri: r,
				c: () => [0, yB, -0.4],
				P: (u, v) => {
					const e = (u - 0.5) * 2;
					const wv = lerp(w1, w0, v) * (pt ? 1 : 1);
					const y = lerp(yB - (pt ? 0.022 * (1 - abs(e)) : 0) * smooth(0.12, 0, v), yA, v);
					const q = facing(m, lerp(x1, x0, v) + e * wv, min(y, y0), 0);
					return on(q.p, add(q.p, q.n, OVER + k + 0.0016 * (1 - e * e)));
				},
			});
		if (s === 'tie' || s === 'loose') {
			const ya = y0 - 0.012 - loose * 0.034;
			blade(ya, yE + 0.05, 0.007, 0.012, 0, 0.006, 0.004, 7);
			blade(ya, yE, 0.0085, 0.026 + S(o, 'size') * 0.008, 0, loose * -0.008, 0.0062, 0);
			c.add(
				b =>
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const t = v;
							const w1 = lerp(0.0125, 0.0085, t);
							const d = 0.0075 * sin(PI * clamp(t * 0.8 + 0.12));
							return [top[0] + w1 * cos(a), top[1] + 0.012 - 0.03 * t, top[2] + d * sin(a) - 0.004 * t];
						},
						20,
						8,
						{ raw: 1, soft: 1, col: R(0) },
					),
				null,
				kn.p,
			);
			if (loose)
				for (const sd of [1, -1])
					strap(
						c,
						Array.from({ length: 10 }, (_, i) => {
							const t = i / 9;
							const a = lerp(0.0, 1.3, t);
							const y = lerp(kn.p[1] + 0.01, neckAt(m, 'crew')(a * sd) + 0.01, t ** 0.7);
							const q = facing(m, sd * F.r(y, a) * sin(a), y, 0);
							return q;
						}),
						{ w: 0.0075, off: 0.003, r: 0 },
					);
		}
		if (s === 'bow' || s === 'ribbon') {
			const W1 = (s === 'bow' ? 0.046 : 0.052) * (1 + S(o, 'size') * 0.4);
			const H1 = (s === 'bow' ? 0.018 : 0.024) * (1 + S(o, 'size') * 0.3);
			for (const sd of [1, -1])
				c.add(
					b =>
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const t = v;
								const h =
									lerp(0.006, H1, smooth(0, 0.75, t)) * (s === 'ribbon' ? 1 - 0.25 * smooth(0.8, 1, t) : 1);
								const d = 0.0065 * (1 + 0.5 * sin(t * PI)) * (1 - 0.55 * smooth(0.85, 1, t));
								return [
									top[0] + sd * (0.004 + W1 * t),
									top[1] + h * cos(a) - (s === 'ribbon' ? 0.01 * t * t : 0) + 0.002 * sin(t * 9 + a * 2),
									top[2] - 0.001 + d * sin(a) - 0.009 * t * t,
								];
							},
							20,
							12,
							{
								raw: 1,
								soft: 1,
								flip: sd < 0,
								open: 1,
								col: (u, v) => R(v > 0.95 && s === 'ribbon' ? 6 : 0),
							},
						),
					null,
					kn.p,
				);
			c.add(
				b =>
					b.blob([top[0], top[1], top[2] + 0.003], [0.0085, 0.0105, 0.0075], {
						e: 0.8,
						nu: 16,
						nv: 10,
						soft: 1,
						col: R(o.gem ? 4 : 7),
					}),
				null,
				kn.p,
			);
			if (s === 'ribbon')
				for (const sd of [1, -1])
					blade(
						y0 - 0.006,
						y0 - 0.125 * (1 + S(o, 'len') * 0.5),
						0.007,
						0.015,
						sd * 0.004,
						sd * 0.03,
						0.0035,
						0,
						1,
						12,
					);
		}
		if (s === 'cravat') {
			for (let i = 0; i < 3; i++) {
				const L = 0.055 + i * 0.026;
				const wd = 0.034 - i * 0.004;
				c.sheet({
					nu: 22,
					nv: 9,
					inn: 'all',
					solid: 1,
					th: 0.002,
					sg: 0,
					r: (u, v) => (v < 0.1 ? 6 : 0),
					ri: 0,
					c: () => [0, y0 - 0.05, -0.4],
					P: (u, v) => {
						const e = (u - 0.5) * 2;
						const t = 1 - v;
						const y = y0 - 0.002 - L * t;
						const f = 0.0045 * sin(u * 24 + i) * t;
						const q = facing(m, e * lerp(0.012, wd, t ** 0.7), y, 0);
						return on(q.p, add(q.p, q.n, OVER + 0.02 - i * 0.004 + f * 0.7 + 0.004 * sin(t * PI)));
					},
				});
			}
			c.add(
				b =>
					b.blob([top[0], top[1], top[2] + 0.005], [0.009, 0.009, 0.006], {
						nu: 16,
						nv: 10,
						soft: 1,
						col: R(4),
					}),
				null,
				kn.p,
			);
		}
		return done(c, 'neck', LAYER.top + 0.35, null, { ride: 1 }, { no: /Arm|Hand|Leg/, s: 0.03 });
	},
	// trouser braces: x crosses them at the back
	braces(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const w1 = 0.0115 * (1 + S(o, 'size') * 0.4);
		const y = m.waist - 0.004;
		for (const sd of [1, -1]) {
			const P = over3(m, sd * 0.072, y, y, 14, sd * 0.074, o.x === 0 ? sd * 0.06 : sd * -0.052);
			strap(c, P, { w: w1, r: 0 });
			buckle(c, m, facing(m, sd * 0.072, y + 0.022, 0), 0.9);
			buckle(c, m, facing(m, o.x === 0 ? sd * 0.06 : sd * -0.052, y + 0.022, 1), 0.9);
		}
		return done(c, 'braces', LAYER.top + 0.4, null, { ride: 1 }, { legs: SEAT(m), no: /Arm|Hand/, s: 0.03 });
	},
	// bib for dungarees and aprons
	bib(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const F = m.trunk;
		const y0 = m.waist - 0.012;
		const y1 = m.uc[1] - 0.03 + S(o, 'high') * 0.03;
		const wT = 0.074;
		const wB = 0.118;
		const P = (u, v, k = 0) => {
			const e = (u - 0.5) * 2;
			const y = lerp(y0, y1, v);
			const q = facing(m, e * lerp(wB, wT, smooth(0, 0.8, v)), y, 0);
			return on(q.p, add(q.p, q.n, OVER + 0.0045 + k));
		};
		c.sheet({
			nu: 18,
			nv: 14,
			inn: 'all',
			solid: 1,
			th: 0.0032,
			sg: 0,
			r: (u, v) => (v > 0.9 ? 7 : 0),
			ri: 0,
			c: () => [0, m.ch[1], -0.4],
			P,
		});
		if (o.pocket !== 0)
			c.sheet({
				nu: 10,
				nv: 8,
				inn: 0,
				th: 0.003,
				sg: 0,
				r: (u, v) => (v > 0.84 ? 7 : 0),
				c: () => [0, m.ch[1], -0.4],
				P: (u, v) => {
					const e = min(1, min(u, 1 - u) * 7) * min(1, min(v, 1 - v) * 7);
					return P(0.5 + (u - 0.5) * 0.56, 0.34 + v * 0.4, 0.0004 + 0.0045 * e);
				},
			});
		for (const sd of [1, -1]) {
			strap(
				c,
				over3(m, sd * 0.062, y1 - 0.012, m.waist - 0.002, 8, sd * 0.072, o.x ? sd * -0.05 : sd * 0.05),
				{ w: 0.0125, r: 0, off: 0.0065 },
			);
			const q = facing(m, sd * 0.062, y1 - 0.012, 0);
			buckle(c, m, { p: q.p, n: q.n }, 1.05);
		}
		if (o.back !== 0)
			c.sheet({
				nu: 16,
				nv: 5,
				inn: 'all',
				solid: 1,
				th: 0.003,
				sg: 0,
				r: 0,
				ri: 0,
				c: () => [0, m.waist, 0.4],
				P: (u, v) => {
					const e = (u - 0.5) * 2;
					const q = facing(
						m,
						e * 0.112,
						lerp(y0 - 0.004, m.waist + 0.012 + 0.05 * (1 - abs(e)) ** 0.8, v),
						1,
					);
					return on(q.p, add(q.p, q.n, OVER + 0.003));
				},
			});
		return done(
			c,
			o.key || 'legs',
			LAYER.top + 0.4,
			null,
			{ ride: 1 },
			{ legs: SEAT(m), no: /Arm|Hand/, s: 0.03 },
		);
	},
	// trousers or shorts with a bib and straps over the shirt
	dungarees(J, o = {}) {
		return [
			WEAR.trousers(J, { s: 'straight', pocket: 0, ...o, bib: 1 }),
			{ later: () => WEAR.bib(J, { high: o.high, x: o.x, pocket: o.pocket }) },
		];
	},
	// s: waist | bib | maid. Hangs in front, over trousers or a skirt
	apron(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const s = o.s || 'bib';
		const maid = s === 'maid';
		const F = m.trunk;
		const W = m.waist + 0.004;
		const y1 = lerp(m.crotch - 0.02, m.kn[1] + 0.02, clamp((maid ? 0.3 : 0.52) + S(o, 'len') * 0.45));
		const half = maid ? 1.02 : 1.2;
		const R1 = (a, y) => {
			const f = F.r(y, a);
			return max(
				f + 0.012,
				worn(m, /^legs$/, y, a, 0, 2, 2) + 0.007,
				f + bulge(m, /^(legs|top)$/, y, a) + 0.009,
				f + OVER + 0.006,
			);
		};
		const pt = (a, y, k = 0) => {
			const f = F.r(y, a);
			const z = F.c(y)[1];
			const q = R1(a, y) + k;
			return on([f * sin(a), y, z + f * cos(a)], [q * sin(a), y, z + q * cos(a)]);
		};
		const sw = sway(m, 'flap', {
			n: 6,
			y1,
			a0: -half,
			a1: half,
			free: 0.45,
			mid: 0.105,
			rad: (a, y) => pt(a, y).slice(),
		});
		const hemY = a =>
			y1 + (maid ? 0.075 * smooth(0.35, 1, abs(a) / half) ** 1.4 : 0.012 * smooth(0.6, 1, abs(a) / half));
		c.sheet({
			nu: 32,
			nv: 26,
			pat: 0.84,
			inn: 'all',
			th: 0.003,
			sg: 0,
			r: (u, v) => (!maid && (v < 0.05 || u < 0.03 || u > 0.97) ? 7 : 0),
			ri: 2,
			w: p => sw.w(p),
			c: v => {
				const y = lerp(y1, W, v);
				return [0, y, F.c(y)[1]];
			},
			P: (u, v) => {
				const a = lerp(-half, half, u);
				return pt(a * lerp(1, 0.92, v), lerp(hemY(a), W, v), 0.0065 * sin(a * 8 + 0.6) * (1 - v) ** 1.2);
			},
		});
		if (maid)
			c.sheet({
				nu: 96,
				nv: 5,
				inn: 'all',
				th: 0.0025,
				sg: 0,
				r: 6,
				ri: 6,
				w: p => sw.w(p),
				c: () => [0, y1, F.c(y1)[1]],
				P: (u, v) => {
					const a = lerp(-half, half, u);
					const y = hemY(a) + 0.01 - 0.04 * (1 - v);
					const k = 1 - v;
					return pt(a * (1 + 0.02 * k), y, 0.002 + 0.012 * k + 0.0065 * sin(u * 118) * k);
				},
			});
		ribs(
			c,
			(u, v) => {
				const a = TAU * u;
				const y = W + lerp(-0.016, 0.016, v);
				const f = F.r(y, a);
				return on(
					[f * sin(a), y, F.c(y)[1] + f * cos(a)],
					[(f + OVER) * sin(a), y, F.c(y)[1] + (f + OVER) * cos(a)],
				);
			},
			{ nu: 60, d: 0.0045, r: maid ? 6 : 3 },
		);
		if (o.bow !== 0) {
			const q = facing(m, 0, W, 1);
			const z = q.p[2] - OVER - 0.01;
			const k = maid ? 1.5 : 0.9;
			for (const sd of [1, -1]) {
				c.add(
					b =>
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const t = v;
								const h = lerp(0.006, 0.03 * k, smooth(0, 0.8, t));
								const d = 0.007 * (1 + 0.4 * sin(t * PI));
								return [
									sd * (0.004 + 0.056 * k * t),
									W + h * cos(a) - 0.01 * k * t * t,
									z - d * sin(a) - 0.01 * sin(t * PI),
								];
							},
							20,
							10,
							{ raw: 1, soft: 1, open: 1, flip: sd > 0, col: R(maid ? 6 : 3) },
						),
					null,
					q.p,
				);
				c.sheet({
					nu: 4,
					nv: 12,
					inn: 'all',
					solid: 1,
					th: 0.002,
					sg: 0,
					r: maid ? 6 : 3,
					ri: maid ? 6 : 3,
					c: () => [0, W, 0.4],
					P: (u, v) => {
						const e = (u - 0.5) * 2;
						const y = W - 0.005 - 0.13 * k * (1 - v);
						const Q = facing(
							m,
							sd * lerp(0.036 * k, 0.006, v) + e * lerp(0.015, 0.007, v) * k,
							max(y, m.crotch),
							1,
						);
						const a = atan2(Q.p[0], Q.p[2] - F.c(Q.p[1])[1]);
						const f = hypot(Q.p[0], Q.p[2] - F.c(Q.p[1])[1]);
						const over = R1(a, y) + 0.008 + 0.006 * (1 - v);
						return on(Q.p, [Q.p[0], y, F.c(Q.p[1])[1] + ((Q.p[2] - F.c(Q.p[1])[1]) * over) / f]);
					},
				});
			}
			c.add(
				b =>
					b.blob([0, W, z - 0.004], [0.012, 0.013, 0.009], { nu: 14, nv: 8, soft: 1, col: R(maid ? 6 : 3) }),
				null,
				q.p,
			);
		}
		const out = done(
			c,
			'apron',
			LAYER.top + 0.45,
			null,
			{ ...sw.more, ride: 1 },
			{ legs: SEAT(m), no: /Arm|Hand/ },
		);
		return s === 'waist'
			? out
			: maid
				? [out, WEAR.maidBib(J, {})]
				: [out, WEAR.bib(J, { key: 'apron', high: o.high, back: 0, x: 1, pocket: o.pocket })];
	},
	maidBib(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const y0 = m.waist;
		const y1 = m.uc[1] - 0.015;
		const P = (u, v, k = 0) => {
			const e = (u - 0.5) * 2;
			const q = facing(m, e * lerp(0.07, 0.084, v), lerp(y0, y1, v), 0);
			return on(q.p, add(q.p, q.n, OVER + 0.004 + k));
		};
		c.sheet({
			nu: 16,
			nv: 12,
			inn: 'all',
			solid: 1,
			th: 0.0028,
			sg: 0,
			r: 0,
			ri: 0,
			c: () => [0, m.ch[1], -0.4],
			P,
		});
		for (const sd of [1, -1]) {
			const Q = over3(m, sd * 0.082, y0 + 0.01, y0 + 0.01, 14, sd * 0.088, sd * 0.046);
			strap(c, Q, { w: 0.01, r: 0, off: 0.0055 });
			c.sheet({
				nu: 150,
				nv: 4,
				inn: 'all',
				solid: 1,
				th: 0.002,
				sg: 1,
				r: 6,
				ri: 6,
				c: null,
				P: (u, v) => {
					const n = Q.length - 1;
					const f = u * n;
					const i = min(n - 1, floor(f));
					const t = f - i;
					const p = [0, 1, 2].map(k => lerp(Q[i].p[k], Q[i + 1].p[k], t));
					const nn = norm([0, 1, 2].map(k => lerp(Q[i].n[k], Q[i + 1].n[k], t)));
					const big = sin(clamp(u) * PI) ** 0.6;
					const k = 1 - v;
					return on(p, [
						p[0] + sd * (0.006 + 0.04 * k * big) + nn[0] * OVER,
						p[1] + nn[1] * (OVER + 0.008) - 0.01 * k * k * big + 0.006 * sin(u * 150) * k * big,
						p[2] + nn[2] * (OVER + 0.006) + 0.004 * cos(u * 150) * k * big,
					]);
				},
			});
		}
		return done(c, 'apron', LAYER.top + 0.42, null, { ride: 1 }, { no: /Hand|LowerArm|Leg/, s: 0.03 });
	},
});

Object.assign(WEAR, {
	// s: backpack | mini | hiking. The bag rests on whatever is worn on the back
	backpack(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const s = o.s || 'backpack';
		const sz = (s === 'mini' ? 0.78 : s === 'hiking' ? 1.22 : 1) * (1 + S(o, 'size') * 0.25);
		const W = 0.112 * sz;
		const Hh = 0.15 * sz * (s === 'hiking' ? 1.15 : 1);
		const D = 0.062 * sz;
		const yc = m.uc[1] - 0.01 - Hh * 0.72 + 0.05;
		const zb = facing(m, 0, m.uc[1] - 0.03, 1).p[2] - OVER;
		const zc = zb - D * 0.92;
		const wt = m.near(0, m.ch[1], zb, { no: /Arm|Leg/ });
		c.add(
			b => {
				if (hang.body) {
					hang.body(b, s, { W, Hh, D, yc, zc, sz });
					return;
				}
				b.blob([0, yc, zc], [W, Hh, D], { e: 0.42, nu: 36, nv: 26, soft: 1, col: R(0) });
				b.blob([0, yc + Hh * 0.52, zc - D * 0.1], [W * 1.03, Hh * 0.4, D * 1.05], {
					e: 0.45,
					nu: 36,
					nv: 18,
					soft: 1,
					col: R(3),
				});
				b.blob([0, yc - Hh * 0.42, zc - D * 0.72], [W * 0.74, Hh * 0.42, D * 0.55], {
					e: 0.42,
					nu: 30,
					nv: 18,
					soft: 1,
					col: R(3),
				});
				for (const sd of [1, -1]) {
					b.blob([sd * W * 0.42, yc + Hh * 0.02, zc - D * 1.06], [0.0085 * sz, 0.04 * sz, 0.004], {
						e: 0.6,
						nu: 12,
						nv: 10,
						soft: 1,
						col: R(1),
					});
					b.blob([sd * W * 0.42, yc - 0.002, zc - D * 1.12], [0.0125 * sz, 0.0085, 0.004], {
						e: 0.4,
						nu: 12,
						nv: 8,
						soft: 1,
						col: R(5),
					});
					if (s !== 'mini')
						b.blob([sd * W * 1.02, yc - Hh * 0.35, zc], [0.024 * sz, Hh * 0.42, D * 0.62], {
							e: 0.5,
							nu: 20,
							nv: 14,
							soft: 1,
							col: R(3),
						});
				}
				b.tube(
					[
						[-0.022, yc + Hh * 0.93, zc + D * 0.3],
						[-0.016, yc + Hh * 1.12, zc + D * 0.3],
						[0.016, yc + Hh * 1.12, zc + D * 0.3],
						[0.022, yc + Hh * 0.93, zc + D * 0.3],
					],
					0.0052,
					{ rb: 0.0036, hint: [0, 0, 1], nu: 8, nv: 14, soft: 1, col: R(1) },
				);
				if (s === 'hiking')
					b.tube(
						[
							[-W * 1.05, yc + Hh * 1.05, zc],
							[W * 1.05, yc + Hh * 1.05, zc],
						],
						0.042 * sz,
						{ nu: 18, nv: 6, soft: 1, cap: 1, col: R(4) },
					);
			},
			wt,
			[0, m.uc[1] - 0.06, zb],
		);
		const bag = done(c, 'back', LAYER.cape + 0.2, null, {
			settle: hang.pack
				? (p, l, K) => {
						hang.firm(p);
						seatBack(p, l, K);
						hang.pack(p, l, K);
					}
				: seatBack,
		});
		const c2 = hang.kit ? hang.kit(m) : new Cloth(m);
		const x0 = 0.07;
		if (hang.tape)
			for (const sd of [1, -1]) {
				const yA = yc + Hh * 0.8;
				const yB = yc - Hh * 0.62;
				const zp = zb - 0.01;
				const yT = m.sh[1] - 0.012;
				const cr = crest(m, sd * 0.078, m.uc[2]);
				const tp = hang.tape(
					c2,
					[
						{ p: [sd * min(W * 0.55, 0.062), yA, zp], n: [0, 0.2, -1], pin: 1 },
						{ ...facing(m, sd * 0.07, yT - 0.02, 1), x: 0.3 },
						{ p: [cr.p[0], max(cr.p[1], yT), cr.p[2]], n: [0, 1, 0], x: 1 },
						{ ...facing(m, sd * 0.08, yT - 0.02, 0), x: 0.8 },
						{ ...facing(m, sd * 0.084, m.uc[1] - 0.055, 0), x: 0.8 },
						...[1.05, 1.45, 1.85, 2.3].map((a, i) => {
							const y = lerp(m.uc[1] - 0.115, yB, (i + 1) / 5);
							const q = m.trunk.r(y, sd * a);
							const z = m.trunk.c(y)[1];
							return { p: [q * sin(sd * a), y, z + q * cos(a)], n: norm([sin(sd * a), 0, cos(a)]) };
						}),
						{ p: [sd * W * 0.86, yB, zp], n: [sd * 0.3, 0, -1], pin: 1 },
					],
					{
						w: 0.039 * sz ** 0.5,
						wide: u => lerp(1, 0.47, smooth(0.5, 0.535, u)) * lerp(0.72, 1, smooth(0, 0.05, u)),
						pad: u => 0.0016 * (1 - smooth(0.5, 0.535, u)),
						k: 0.0014,
						th: 0.0032,
						r: 1,
					},
				);
				hang.buckle(c2, tp, 0.527, 0.0195 * sz ** 0.5 * 0.62, 5);
			}
		else
			for (const sd of [1, -1]) {
				const Q = over3(m, sd * x0, m.uc[1] - 0.1, m.uc[1] - 0.06, 12, sd * 0.076, sd * 0.066);
				strap(c2, Q, { w: 0.0135 * sz, r: 1, off: 0.005, th: 0.006 });
				const lo = [];
				for (let i = 0; i <= 12; i++) {
					const t = i / 12;
					const a = lerp(0.62, PI - 0.62, t) * sd;
					const y = lerp(m.uc[1] - 0.1, m.ch[1] - 0.035, smooth(0, 0.8, t));
					const q = m.trunk.r(y, a);
					const z = m.trunk.c(y)[1];
					lo.push({ p: [q * sin(a), y, z + q * cos(a)], n: norm([sin(a), 0, cos(a)]) });
				}
				strap(c2, lo, { w: 0.0075, r: 1, off: 0.004 });
			}
		return [
			bag,
			done(
				c2,
				'back',
				LAYER.outer + 0.45,
				null,
				{
					ride: 1,
					...(c2.tapes ? { settle: hang.tie, tapes: c2.tapes } : hang.lay ? { settle: hang.lay } : {}),
				},
				{ no: /Hand|LowerArm|Leg/, s: 0.03 },
			),
		];
	},
	// a small bag on a strap across the body. side: left | right hip
	satchel(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const c2 = hang.kit ? hang.kit(m) : new Cloth(m);
		const sd = o.side === 'right' ? -1 : 1;
		const sz = (hang.bag ? 1.25 : 1) * (1 + S(o, 'size') * 0.35);
		const yb = m.crotch + (hang.bag ? 0.012 : 0.03);
		const F = m.trunk;
		const at = (a, y) => {
			const f = F.r(y, a);
			const z = F.c(y)[1];
			return { p: [f * sin(a), y, z + f * cos(a)], n: norm([sin(a), 0, cos(a)]) };
		};
		const xs = -sd * 0.072;
		const yT = m.sh[1] - 0.012;
		const P = [];
		const front = facing(m, xs, yT, 0);
		const back = facing(m, xs, yT, 1);
		for (let i = 0; i <= 20; i++) {
			const t = i / 20;
			const q0 = F.r(yb + 0.06, (sd * PI) / 2);
			const x = lerp(sd * q0 * 0.985, xs, t);
			const y = lerp(yb + 0.055, yT, t);
			P.push(facing(m, x, y, 0));
		}
		for (let i = 1; i < 10; i++) {
			const t = i / 10;
			const q = crest(m, xs, lerp(front.p[2], back.p[2], t));
			q.n = norm([0, sin(t * PI) + 0.25, cos(t * PI)]);
			if (q.p[1] < yT) q.p[1] = yT;
			P.push(q);
		}
		for (let i = 0; i <= 20; i++) {
			const t = i / 20;
			const q0 = F.r(yb + 0.06, (sd * PI) / 2);
			const x = lerp(xs, sd * q0 * 0.985, t);
			const y = lerp(yT, yb + 0.055, t);
			P.push(facing(m, x, y, 1));
		}
		if (!hang.tape) strap(c2, P, { w: 0.0085 * sz, r: 3, off: 0.008, th: 0.004 });
		const W = 0.07 * sz;
		const Hh = 0.052 * sz;
		const D = 0.024 * sz;
		const q = at((sd * PI) / 2, yb);
		const x0 = q.p[0] + sd * (OVER + D + 0.012);
		const z = q.p[2] + 0.006;
		const wt = m.near(q.p[0], m.hip[1], q.p[2], { no: /Hand|Arm|LowerLeg/, legs: 0.25 });
		if (hang.tape) {
			const pin = f => ({ p: [x0, yb + Hh * 0.55, z + f * W * 0.8], n: [sd, 0, 0], pin: 1 });
			const tp = hang.tape(
				c2,
				[
					pin(1),
					...P.slice(6, -6).map((e, i, L) => ({
						...e,
						x: smooth(0.16, 0.06, abs(i / (L.length - 1) - 0.5)),
					})),
					pin(-1),
				],
				{
					w: 0.027 * sz ** 0.5,
					wide: u => lerp(0.62, 1, smooth(0, 0.07, min(u, 1 - u))),
					k: 0.0014,
					th: 0.0032,
					r: 3,
				},
			);
			hang.buckle(c2, tp, 0.27, 0.0135 * sz ** 0.5, 5);
		}
		const swing = hang.bag
			? {
					addBones: [
						{ id: 'satchel', at: [x0, yb + Hh * 0.55, z], parent: H('C_Hips') },
						{ id: 'satchel_end', at: [x0, yb - Hh, z], parent: 'satchel' },
					],
					springs: [
						{
							bones: ['satchel'],
							what: 'sway',
							sway: 1,
							light: 1,
							hz: 1.7,
							damp: 0.72,
							bend: 0.1,
							ride: { follow: 0.9, firm: 1.6, carry: 1 },
							sag: 0,
							flare: 0,
							wall: null,
						},
					],
				}
			: {};
		const wb = hang.bag ? [...wt.map(([k, v]) => [k, v * 0.55]), ['satchel', 0.45]] : wt;
		c.add(b => {
			if (hang.purse) {
				hang.purse(b, { x0, yb, z, W, Hh, D, sd, sz });
				return;
			}
			b.blob([x0, yb, z], [D, Hh, W], { e: 0.38, nu: 30, nv: 20, soft: 1, col: R(0) });
			b.blob([x0 + sd * D * 0.12, yb + Hh * 0.32, z], [D * 1.06, Hh * 0.74, W * 1.03], {
				e: 0.38,
				nu: 30,
				nv: 18,
				soft: 1,
				col: R(3),
			});
			b.blob([x0 + sd * D * 1.12, yb - Hh * 0.28, z], [0.0045, 0.012, 0.011], {
				e: 0.5,
				nu: 12,
				nv: 10,
				soft: 1,
				col: R(5),
			});
			if (o.charm)
				b.blob([x0 + sd * D * 0.9, yb - Hh * 0.2, z + W * 0.72], [0.008, 0.012, 0.012], {
					nu: 14,
					nv: 10,
					soft: 1,
					col: R(4),
				});
		}, wb);
		return [
			done(c, 'back', LAYER.outer + 0.5, null, {
				...swing,
				settle: hang.bag
					? (p, l, K) => {
							hang.firm(p);
							seatSide(sd)(p, l, K);
							hang.bag(p, l, K, sd);
						}
					: seatSide(sd),
			}),
			done(
				c2,
				'back',
				LAYER.outer + 0.45,
				null,
				{
					ride: 1,
					...(c2.tapes ? { settle: hang.tie, tapes: c2.tapes } : hang.lay ? { settle: hang.lay } : {}),
				},
				{ no: /Hand|LowerArm/, legs: SEAT(m), s: 0.03 },
			),
		];
	},
	// a big bow. at: waist (behind) | nape
	bow(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const high = o.at === 'nape';
		const y = high ? m.uc[1] + 0.015 : m.waist + 0.02;
		const sz = (high ? 0.85 : 1.15) * (1 + S(o, 'size') * 0.45);
		const q = facing(m, 0, y, 1);
		const z = q.p[2] - OVER - (high ? 0.002 : 0.008);
		const wt = m.near(0, y, q.p[2], { no: /Arm|Leg/ });
		const W1 = 0.125 * sz;
		const H1 = 0.062 * sz;
		c.add(
			b => {
				for (const sd of [1, -1]) {
					b.grid(
						(u, v) => {
							const a = TAU * u;
							const t = v;
							const h = lerp(0.012, H1, smooth(0, 0.72, t)) * (1 - 0.16 * smooth(0.8, 1, t));
							const d = 0.017 * sz * (0.5 + sin(t * PI * 0.86)) * (1 - 0.3 * smooth(0.9, 1, t));
							return [
								sd * (0.006 + W1 * t),
								y + h * cos(a) + 0.02 * sz * t - 0.012 * t * t + 0.005 * sin(a * 3 + t * 4) * t,
								z - 0.01 - d * sin(a) - 0.018 * sin(t * PI),
							];
						},
						28,
						14,
						{ raw: 1, soft: 1, open: 1, flip: sd > 0, col: (u, v) => R(v > 0.93 ? 6 : 0) },
					);
				}
				b.blob([0, y + 0.002, z - 0.016], [0.02 * sz, 0.025 * sz, 0.019 * sz], {
					e: 0.75,
					nu: 20,
					nv: 14,
					soft: 1,
					col: R(3),
				});
			},
			wt,
			[0, y, q.p[2]],
		);
		const main = done(c, 'back', LAYER.cape + 0.2, null, { settle: seatBack, soft: 1 });
		const sash = [];
		if (hang.belt && !high) {
			/* something has to hold it */ const k = hang.kit(m);
			hang.belt(k, m, y, { w: 0.03 * sz ** 0.5, r: 3 });
			sash.push(hang.strapped(k, 'back', LAYER.outer + 0.45));
		}
		if (o.tails === 0) return [main, ...sash];
		const c2 = new Cloth(m);
		const more = { addBones: [], springs: [] };
		for (const sd of [1, -1]) {
			const L = 0.3 * sz * (1 + S(o, 'len') * 0.6);
			const hg = hang(m, 'ribbon' + (sd > 0 ? 'a' : 'b'), {
				n: 1,
				js: 4,
				y0: y - 0.02,
				y1: y - L,
				a0: PI,
				a1: PI,
				rad: (a, yy) => [sd * lerp(0.012, 0.06 * sz, (y - yy) / L), yy, z - 0.012 - (0.02 * (y - yy)) / L],
				parent: H(high ? 'C_UpperChest' : 'C_Hips'),
				what: 'scarf',
				stiff: 0.4,
				soft: 0.02,
				ramp: 0.04,
				near: { no: /Arm|Hand|Leg/ },
			});
			if (high && hang.belt)
				for (const g of hg.more.springs)
					Object.assign(g, {
						what: 'sway',
						sway: 1,
						light: 1,
						hz: 1.7,
						damp: 0.74,
						bend: 0.34,
						ride: { follow: 0.85, firm: 1.6, carry: 0.4 },
						sag: 0.45,
						flare: 0,
						wall: [[0, 0, -1], 0.004],
					});
			more.addBones.push(...hg.more.addBones);
			more.springs.push(...hg.more.springs);
			c2.sheet({
				nu: 6,
				nv: 22,
				inn: 'all',
				solid: 1,
				th: 0.003,
				sg: 0,
				r: (u, v) => (v < 0.07 ? 6 : 0),
				ri: 0,
				c: () => [0, y, 1],
				w: p => hg.w(p, PI),
				P: (u, v) => {
					const e = (u - 0.5) * 2;
					const t = 1 - v;
					return [
						sd * lerp(0.012, 0.06 * sz, t) + e * lerp(0.012, 0.034 * sz, t),
						y - L * t - 0.018 * abs(e) * smooth(0.8, 1, t),
						z - 0.012 - 0.02 * t - 0.004 * cos(e * 2 + t * 5),
					];
				},
			});
		}
		return [main, ...sash, done(c2, 'back', LAYER.cape + 0.25, null, { ...more, settle: seatBack })];
	},
});
// Bags and bows are slid straight out until they just touch what is worn under them
function seatBack(p, list, J) {
	if (p.addBones?.length) {
		rest(p, list, J, { back: 1, one: 1, same: 'bag' });
		return follow(p, list, J);
	}
	rest(
		p,
		list,
		J,
		p.addBones?.length
			? { back: 1, one: 1, same: 'bag' }
			: { back: 1, one: 1, name: 'bag', ...(p.soft ? { max: 0.1, grow: 0 } : {}) },
	);
}
const seatSide = sd => (p, list, J) => slide(p, list, 0, sd);
function slide(p, list, ax, dir) {
	const X = p.pos;
	const c = 0.016;
	const T = new Map();
	const o = ax === 2 ? 0 : 2;
	const key = (a, y) => floor(a / c) * 4096 + floor(y / c);
	const near1 = new Map();
	for (let i = 0; i < p.n * 3; i += 3) {
		const k = key(X[i + o], X[i + 1]);
		const v = X[i + ax] * dir;
		if (!(near1.get(k) <= v)) near1.set(k, v);
	}
	for (const q of list) {
		if (
			q === p ||
			q.key === p.key ||
			(q.key === 'cape' && (q.layer ?? 7) > p.layer) /* that one goes over the bag */ ||
			!/^(body|top|outer|cape|legs|braces|apron|armour)$/.test(q.key) ||
			!(q.kind === 'skin' || q.kind === 'cloth')
		)
			continue;
		for (const i0 of q.idx) {
			const i = i0 * 3;
			const k = key(q.pos[i + o], q.pos[i + 1]);
			if (!near1.has(k)) continue;
			const v = q.pos[i + ax] * dir;
			if (!(T.get(k) >= v)) T.set(k, v);
		}
	}
	const need = [];
	for (const [k, v] of T) need.push(v - near1.get(k));
	need.sort((a, b) => a - b);
	const d = need.length ? need[floor((need.length - 1) * 0.93)] : 0;
	for (let i = 0; i < p.n * 3; i += 3) X[i + ax] += dir * (d + 0.001);
}

Object.assign(WEAR, {
	// sleeves on their own, held by a band on the upper arm
	sleeves(J, o = {}) {
		const m = M(J);
		const c = new Cloth(m);
		const s = o.s || 'plain';
		const sd = pickSide(o);
		const sz = S(o, 'size');
		const x0 = lerp(m.sh[0], m.wr[0], clamp(0.2 - S(o, 'top') * 0.14, 0.1, 0.6));
		const x1 = lerp(m.sh[0], m.wr[0], clamp(0.97 + min(0, S(o, 'len')) * 0.4, 0.4, 1));
		const P0 = (x, a) => {
			const q = m.armC(x);
			const r1 = m.arm.r(max(x, m.sh[0] + 0.045), a);
			return [x, q[1] + r1 * cos(a), q[0] + r1 * sin(a)];
		};
		const D = (v, a) =>
			({
				plain: 0.007 + 0.01 * (1 + sz) * smooth(0.1, 0.5, v),
				bell: 0.007 + 0.095 * (1 + sz * 0.5) * smooth(0.18, 1, v) ** 1.5,
				puff: 0.008 + 0.052 * (1 + sz * 0.5) * sin(PI * clamp(v * 1.02)) ** 0.7,
				kimono: 0.01 + (0.06 + 0.1 * max(0, -cos(a)) ** 1.5) * (1 + sz * 0.4) * smooth(0.05, 0.75, v),
			})[s] +
			0.0035 * wob(a, v * 0.4) * smooth(0.1, 0.4, v);
		const put = fn => (sd ? c.one(fn, sd) : c.half(fn));
		const xm = lerp(m.sh[0], m.wr[0], 0.72);
		const over = [0, 1, 2, 3].some(i => wornArm(m, xm, (i * PI) / 2) > 0);
		const lie = (x, a, d) =>
			over ? max(d, wornArm(m, x, a) - m.arm.r(max(x, m.sh[0] + 0.045), a) + 0.005) : d;
		put(c => {
			c.sheet({
				nu: 32,
				nv: 24,
				pat: 0.3,
				wrap: 1,
				inn: 1,
				top: true,
				bot: true,
				th: 0.004,
				r: (u, v) => (v > 0.955 ? 1 : 3),
				ri: 2,
				c: v => {
					const x = lerp(x0, x1, v);
					const q = m.armC(x);
					return [x, q[1], q[0]];
				},
				P: (u, v) => P0(lerp(x0, x1, v), TAU * u),
				D: (u, v) => lie(lerp(x0, x1, v), TAU * u, D(v, TAU * u)),
			});
			c.sheet({
				nu: 28,
				nv: 4,
				wrap: 1,
				inn: 'all',
				th: 0.003,
				r: 1,
				ri: 1,
				c: () => [x0, m.armC(x0)[1], m.armC(x0)[0]],
				P: (u, v) => P0(x0 + lerp(-0.006, 0.018, v), TAU * u),
				D: (u, v) => lie(x0, TAU * u, 0.0085) + 0.0025 * sin(v * PI),
			});
			if (s === 'puff')
				c.sheet({
					nu: 28,
					nv: 4,
					wrap: 1,
					inn: 'all',
					th: 0.003,
					r: 1,
					ri: 1,
					c: () => [x1, m.armC(x1)[1], m.armC(x1)[0]],
					P: (u, v) => P0(x1 + lerp(-0.028, 0.002, v), TAU * u),
					D: (u, v) => 0.008 + 0.002 * sin(v * PI),
				});
		});
		const cov = (x, y) =>
			y < m.sh[1] - 0.16 || (sd && x * sd < 0)
				? -1
				: min(abs(x) - x0, x1 - abs(x) - (s === 'bell' || s === 'kimono' ? 0.1 : 0));
		return done(c, 'sleeves', over ? LAYER.top + 0.3 : LAYER.skin + 0.5, cov);
	},
});

// a jacket that is not put on
// draped: over the shoulders like a cape, sleeves empty. off: slid down, held at the elbows
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function armsDown(m, q, k) {
	if (k <= 0) return q;
	const s = sign(q[0]) || 1;
	const t = -1.24 * s;
	const S0 = [s * m.sh[0], m.sh[1]];
	const c = cos(t);
	const n = sin(t);
	const A = 1 - k + k * c;
	const B = -k * n;
	const tx = k * (S0[0] - (c * S0[0] - n * S0[1]));
	const ty = k * (S0[1] - (n * S0[0] + c * S0[1]));
	const x = q[0] - tx;
	const y = q[1] - ty;
	const D = A * A + B * B;
	return [(A * x - B * y) / D, (B * x + A * y) / D, q[2]];
}

export function hungJacket(J, o) {
	const m = M(J);
	const C = COATS[o.s] || COATS.bomber;
	const hem =
		C.y !== undefined
			? lerp(m.an[1], m.crotch, clamp(C.y - S(o, 'len') * 0.38, 0.06, 0.95))
			: lenY(m, clamp(C.len + S(o, 'len') * 0.6, -1, 1));
	const top = m.nk[1] + 0.01;
	const arm = v =>
		v === 'none' ? 0 : v === 'short' ? 0.42 : v === 'long' ? 1 : clamp(1 + S(o, 'slv') * 0.3, 0.3, 1);
	return {
		part: clamp((top - hem) / (top - m.an[1] - 0.03), 0.2, 0.97),
		sleeves: [arm(o.left), arm(o.right)],
		collar: /^(none|edge|cross)$/.test(o.collar && o.collar !== 'as' ? o.collar : C.collar)
			? 'none'
			: C.collar,
	};
}
function slung(J, o) {
	const m = M(J);
	const c = new Cloth(m);
	const C = COATS[o.s || 'bomber'];
	const F = m.trunk;
	const sz = S(o, 'size');
	const one = o.wear === 'one';
	const off1 = one || o.wear === 'off';
	const hem =
		(C.y !== undefined
			? lerp(m.an[1], m.crotch, clamp(C.y - S(o, 'len') * 0.38, 0.06, 0.95))
			: lenY(m, clamp(C.len + S(o, 'len') * 0.6, -1, 1))) -
		(off1 ? (C.y !== undefined ? 0.07 : 0.025) : 0.01);
	const mat = (u, v, rib) => (rib && C.rib > 1 ? 1 : 0);
	if (!off1) {
		const yT = m.nk[1] + 0.006;
		const op = C.closed ? 0 : 0.4;
		const wr1 = !op;
		const yEl = m.sh[1] - 0.23;
		const js = max(1, round((yEl - hem) / 0.13));
		const chain = yEl - hem > 0.07;
		const ny = neckAt(m, 'crew');
		const arm = (a, y) =>
			0.84 *
			smooth(cos(a) > 0 ? 0.5 : 0.4, 0.94, abs(sin(a))) *
			smooth(m.nk[1] - 0.004, m.sh[1] - 0.035, y) *
			1;
		const rD = (a, y) => {
			const dn = clamp((m.sh[1] - y) / 0.24);
			const Wd = m.sh[0] + 0.066 + sz * 0.012 + 0.074 * dn;
			const dz =
				F.r(y, cos(a) > 0 ? 0 : PI) +
				0.02 * bump(abs(sin(a)), 0.7, 0.22) +
				(cos(a) > 0
					? lerp(0.04, 0.066, smooth(m.sh[1], m.ch[1], y))
					: lerp(0.034, 0.07, smooth(m.sh[1], m.ch[1], y)));
			const out = 1 / ((abs(sin(a)) / Wd) ** 2.9 + (abs(cos(a)) / dz) ** 2.9) ** (1 / 2.9);
			const r1 =
				F.r(y, a) + 0.02 + 0.014 * smooth(m.nk[1] + 0.01, m.sh[1], y) + max(0, bulge(m, /^(top)$/, y, a));
			const t = clamp((m.sh[1] + 0.05 - y) / 0.058) ** 0.75;
			return lerp(r1, max(r1, out), t);
		};
		const Q = (a, y, k = 0) => {
			const R1 = rD(a, y) + k;
			return [R1 * sin(a), y, F.c(y)[1] + R1 * cos(a)];
		};
		const A = (u, v) => {
			const q = op * lerp(1.15, 0.75, v);
			return op ? lerp(q, TAU - q, u) : TAU * u;
		};
		const hemA = a => hem - (C.point || 0) * abs(cos(a)) ** 1.6;
		const Yv = (a, v) => lerp(hemA(a), ny(a), 1 - (1 - v) ** 1.15);
		const wt = (a, y, q) => {
			const k = arm(a, y);
			const W = m.near(...q, { no: /Arm|Hand|Leg/, s: 0.05 }).map(([b, v]) => [b, v * (1 - k)]);
			if (k > 0.01) {
				const s = q[0] > 0 ? 'L' : 'R';
				if (!chain || y > yEl) W.push([H(s + '_UpperArm'), k]);
				else {
					const f = clamp((yEl - y) / (yEl - hem)) * js;
					const i = min(js - 1, floor(f));
					const t = smooth(0, 0.5, f);
					W.push([H(s + '_UpperArm'), k * (1 - t)], ['slung' + s + ':' + i, k * t]);
				}
			}
			W.sort((x, y) => y[1] - x[1]);
			const l = W.slice(0, 4);
			const s = l.reduce((n, x) => n + x[1], 0);
			return l.map(([b, v]) => [b, v / s]);
		};
		// cut in the hanging pose, then carried back to the rest pose point by point
		const back0 = (from, f) => {
			for (let i = from; i < c.p.length; i++) {
				const { a, y } = f(i);
				const k = arm(a, y);
				const n = c.n[i];
				const p = c.p[i];
				const P1 = armsDown(m, p, k);
				const P2 = armsDown(m, add(p, n, 0.004), k);
				c.w[i] = wt(a, y, p);
				c.p[i] = P1;
				c.b[i] = P1;
				c.n[i] = norm(sub(P2, P1));
			}
		};
		const polar1 = i => {
			const p = c.p[i];
			return { a: atan2(p[0], p[2] - F.c(p[1])[1]), y: p[1] };
		};
		c.sheet({
			nu: 68,
			nv: 34,
			wrap: wr1,
			pat: 0.84,
			inn: 'all',
			th: 0.005,
			sg: 0,
			soft: 3,
			r: (u, v) => mat(u, v, v < 0.062),
			ri: 2,
			c: v => {
				const y = lerp(hem, yT, v);
				return [0, y, F.c(y)[1]];
			},
			P: (u, v) => {
				const a = A(u, v);
				return Q(a, Yv(a, v));
			},
			D: (u, v) => 0.004 * wob(A(u, v) * 1.3, v * 0.6) * smooth(0.95, 0.5, v),
		});
		const G = c.last;
		c.surf = a => {
			const q = op * 0.75;
			const i = clamp((a - q) / (TAU - 2 * q)) * G.nu;
			const i0 = min(G.nu - 1, floor(i));
			const t = i - i0;
			const R0 = G.nv * G.W;
			const p = [0, 1, 2].map(k => lerp(G.G[R0 + i0][k], G.G[R0 + i0 + 1][k], t));
			return [on(p, p.slice()), [sin(a), 0, cos(a)]];
		};
		c.vAt = () => 1;
		collar(
			m,
			c,
			C.collar === 'hood' ? 'hood' : /lapel|shirt|round|none/.test(C.collar) ? 'fold' : C.collar,
			{ neck: 'crew', off: 0.02 },
			op * 0.75,
			o,
			() => [0, 0, 0],
		);
		if (C.zip || C.buttons)
			for (const sd of [1, -1])
				c.sheet({
					nu: 1,
					nv: 34,
					inn: 'all',
					solid: 1,
					th: 0.002,
					sg: 0,
					r: C.zip ? 5 : 7,
					ri: 5,
					c: () => [0, m.ch[1], -0.4],
					P: (u, v) => {
						const a = sd * (op * lerp(1.15, 0.75, v) + u * 0.035);
						return Q(a, Yv(a, v), 0.0045);
					},
				});
		back0(0, polar1);
		const more = { addBones: [], springs: [] };
		if (chain)
			for (const sd of [1, -1]) {
				const s = sd > 0 ? 'L' : 'R';
				const at = i => armsDown(m, Q((sd * PI) / 2, lerp(yEl, hem, i / js)), 1);
				for (let i = 0; i <= js; i++)
					more.addBones.push({
						id: 'slung' + s + ':' + (i < js ? i : i + '_end'),
						at: at(i),
						parent: i ? 'slung' + s + ':' + (i - 1) : H(s + '_UpperArm'),
					});
				more.springs.push({ bones: ['slung' + s + ':0'], stiff: 0.75, drag: 0.5, grav: 0, what: 'cape' });
			}
		const L = C.arm === 0 ? 0 : (0.5 * (m.wr[0] - m.sh[0])) / 0.43;
		const from = c.p.length;
		if (L)
			for (const sd of [1, -1])
				c.sheet({
					nu: 24,
					nv: 22,
					wrap: 1,
					inn: 1,
					bot: true,
					top: true,
					th: 0.004,
					soft: 2,
					r: (u, v) => (C.rib && v < 0.1 ? 1 : 3),
					ri: 2,
					c: v => {
						const y = m.sh[1] - 0.045 - L * (1 - v);
						const q = Q((sd * PI) / 2, max(y, hem));
						return [q[0] + sd * 0.006, y, q[2] - 0.012];
					},
					P: (u, v) => {
						const a = TAU * u;
						const t = 1 - v;
						const y = m.sh[1] - 0.045 - L * t;
						const q = Q((sd * PI) / 2, max(y, hem + 0.02));
						const wd = lerp(0.052, 0.037, t) * (C.rib && t > 0.9 ? 0.8 : 1);
						const th = lerp(0.022, 0.013, smooth(0, 0.3, t));
						return [
							q[0] +
								sd * (0.004 + th * 0.35) +
								th * sin(a) +
								0.003 * sin(t * 13 + cos(a) * 2) * smooth(0, 0.3, t) -
								sd * 0.02 * smooth(0.1, 0, t),
							y + 0.012 * smooth(0.15, 0, t),
							q[2] - 0.012 + wd * cos(a),
						];
					},
				});
		back0(from, i => ({ a: (sign(c.p[i][0]) * PI) / 2, y: max(hem, c.p[i][1]) }));
		return done(
			c,
			'outer',
			LAYER.outer,
			(x, y, z) =>
				abs(x) > m.ax - 0.03 && y > m.sh[1] - 0.13
					? -1
					: min(y - hem, ny(atan2(x, z - F.c(y)[1])) - y, (abs(atan2(x, z - F.c(y)[1])) - op * 1.2) * 0.11),
			{
				...more,
				hide: (x, y, z, skin) =>
					skin || (abs(x) > m.ax - 0.02 && y > m.sh[1] - 0.15)
						? -1
						: min(
								y - hem - 0.07,
								m.sh[1] - 0.02 - y,
								(abs(atan2(x, z - F.c(y)[1])) - max(0.75, op * 1.9)) * 0.11,
							),
				slung: 1,
			},
		);
	}
	// off the shoulders: the back hangs between the arms, the sleeves start above the elbow
	const xe = lerp(m.sh[0], m.el[0], 0.5);
	const armP = (x, a, k) => {
		const q = m.armC(x);
		const r1 = m.arm.r(max(x, m.sh[0] + 0.045), a);
		return on(
			[x, q[1] + r1 * cos(a), q[0] + r1 * sin(a)],
			[x, q[1] + (r1 + k) * cos(a), q[0] + (r1 + k) * sin(a)],
		);
	};
	const a0 = 1.02;
	const a1 = one ? 0.42 : a0;
	const kA = a => (one ? smooth(PI + 1.15, PI - 0.55, a) : 1);
	const nyN = neckAt(m, 'crew');
	const WK = {};
	const wkN = a => (WK[a.toFixed(5)] ||= walk(m, a, hem, nyN(a), F));
	const yB = m.uc[1] - 0.07;
	const topY = a => {
		const s = abs(sin(a));
		return lerp(yB, m.sh[1] - 0.04, smooth(0.2, 0.98, s) ** 1.3);
	};
	const long = C.y !== undefined && hem < m.crotch - 0.06;
	const sagAt = (a, y) => {
		const k = clamp((topY(a) - y) / max(0.12, topY(a) - hem));
		return 0.034 * smooth(0.25, 0.85, -cos(a)) * sin(PI * k ** 0.75);
	};
	const reach = (a, y) => {
		const s = abs(sin(a));
		const f =
			F.r(y, a) +
			0.02 +
			sagAt(a, y) +
			(long
				? 0.055 * smooth(m.hip[1] + 0.03, lerp(m.crotch, hem, 0.8), y) * smooth(-0.25, 0.65, -cos(a))
				: 0) +
			max(0, bulge(m, /^(top|legs|belt)$/, y, a));
		const t = smooth(m.ch[1] + 0.005, m.sh[1] - 0.05, y) * smooth(0.52, 0.97, s);
		return [f, t];
	};
	const armZ = m.armC(xe)[0];
	const A = u => lerp(a0, TAU - a1, u);
	const hg = long
		? sway(m, 'oflap', {
				n: 12,
				js: 4,
				y0: m.crotch - 0.012,
				y1: hem,
				a0,
				a1: TAU - a1,
				legs: 1,
				free: 0.45,
				mid: 0.07,
				rad: (q, y) => {
					const R0 = reach(q, y)[0];
					return [R0 * sin(q), y, F.c(y)[1] + R0 * cos(q)];
				},
				what: 'coat',
				stiff: 0.5,
				near: SKIRTW,
			})
		: null;
	const hangW = (p, u, v) => {
		if (hg && p[1] < m.waist) return hg.w(p);
		const a = A(u);
		const kk = kA(a);
		const t = kk * reach(a, lerp(hem, topY(a), v))[1] ** 0.8;
		const W = m
			.near(...p, { no: kk < 0.5 ? /Hand/ : /Arm|Hand/, legs: SEAT(m), s: 0.04 })
			.map(([b, k]) => [b, k * (1 - t)]);
		if (t > 0.01) W.push([H((sin(a) > 0 ? 'L' : 'R') + '_UpperArm'), t]);
		W.sort((x, y) => y[1] - x[1]);
		const l = W.slice(0, 4);
		const s = l.reduce((n, x) => n + x[1], 0);
		return l.map(([b, k]) => [b, k / s]);
	};
	c.sheet({
		nu: 56,
		nv: 26,
		pat: 0.84,
		inn: 'all',
		th: 0.005,
		sg: 0,
		soft: 3,
		w: hangW,
		r: (u, v) => mat(u, v, v < 0.075),
		ri: (u, v) => (v < 0.34 ? mat(u, v, v < 0.075) : 2),
		c: v => {
			const y = lerp(hem, yB, v);
			return [0, y, F.c(y)[1]];
		},
		P: (u, v) => {
			const a = A(u);
			const kk = kA(a);
			const y = lerp(hem, topY(a), v);
			const f = F.r(y, a);
			const z = F.c(y)[1];
			const [R1, t] = reach(a, y);
			const sd = sign(sin(a));
			const fall = on(
				lerp3([f * sin(a), y, z + f * cos(a)], [sd * xe, m.armC(xe)[1], armZ], t * 0.8),
				lerp3([R1 * sin(a), y, z + R1 * cos(a)], [sd * xe, y, armZ + clamp(cos(a) * 0.16, -0.062, 0.058)], t),
			);
			if (kk >= 1) return fall;
			const up = wkN(a)(v);
			return on(lerp3(up, fall.b || fall, kk), lerp3(up, fall, kk));
		},
		D: (u, v) => {
			const kk = kA(A(u));
			return (
				kk * 0.006 * wob(A(u), v * 0.7) +
				(1 - kk) *
					(0.0115 +
						(long
							? 0.055 *
								smooth(m.hip[1] + 0.03, lerp(m.crotch, hem, 0.8), lerp(hem, nyN(A(u)), v)) *
								smooth(-0.25, 0.65, -cos(A(u)))
							: 0) +
						max(0, bulge(m, /^(top|legs|belt)$/, lerp(hem, nyN(A(u)), v), A(u))))
			);
		},
	});
	const back = c.last;
	const topW = u => {
		const x = u * back.nu;
		const i = round(x);
		return hangW(back.G[back.nv * back.W + i], i / back.nu, 1);
	};
	const x1 = lerp(m.sh[0], m.wr[0], 0.985);
	const el = (m.el[0] - xe) / (x1 - xe);
	const side1 = fn => (one ? c.one(fn, 1) : c.half(fn));
	if (C.arm !== 0)
		side1(c =>
			c.sheet({
				nu: 30,
				nv: 26,
				pat: 0.3,
				wrap: 1,
				inn: 1,
				th: 0.0045,
				bot: true,
				top: true,
				r: (u, v) => (C.rib && v > 1 - 2.05 / 26 ? 1 : 3),
				ri: 3,
				c: v => {
					const x = lerp(xe - 0.02, x1, v);
					const q = m.armC(x);
					return [x, q[1], q[0]];
				},
				P: (u, v) => {
					const x = lerp(xe - 0.02, x1, v);
					return armP(x, TAU * u, 0);
				},
				D: (u, v) => {
					const a = TAU * u;
					const x = lerp(xe - 0.02, x1, v);
					let d =
						0.018 +
						0.02 * smooth(0.9, 0.2, v) +
						0.012 * max(0, -cos(a)) +
						0.0045 * sin(v * 30 + a) * bump(v, el, 0.2);
					d = max(d, wornArm(m, x, a) - m.arm.r(max(x, m.sh[0] + 0.045), a) + 0.007);
					return C.rib ? lerp(d, 0.01, smooth(0.86, 0.95, v)) : d;
				},
			}),
		);

	if (one && C.arm !== 0)
		torsoGarment(m, c, {
			onlyArms: 1,
			hem,
			neck: 'crew',
			off: C.off || 0.01,
			arm: [0, 0.965],
			sleeve: C.sleeve || 0,
			cuffIn: C.kimono ? 0 : C.cuffIn,
			kim: C.kimono || 0,
			over: /^top$/,
			clear: 0.0105,
			fold: C.fold,
			foldArm: C.fold,
			puff: C.puff,
			rs: (u, v, n) => (C.rib && v > 1 - 2.05 / n ? 1 : 3),
		});
	if (C.arm !== 0)
		side1(c => {
			const yS = m.ch[1] - 0.06;
			const arm = H('L_UpperArm');
			const side = u => {
				const a = lerp(a0 + 0.06, PI / 2 + 1.25, u);
				const R0 = F.r(yS, a);
				const R1 = R0 + 0.016 + max(0, bulge(m, /^(top|legs|belt)$/, yS, a));
				const z = F.c(yS)[1];
				return on([R0 * sin(a), yS, z + R0 * cos(a)], [R1 * sin(a), yS, z + R1 * cos(a)]);
			};
			const slv = u => armP(xe + 0.055, lerp(PI / 2 - 0.1, (3 * PI) / 2 + 0.55, u), 0.013);
			c.sheet({
				nu: 14,
				nv: 10,
				inn: 'all',
				th: 0.003,
				soft: 2,
				r: 0,
				ri: 0,
				sg: 0,
				c: v => [lerp(0.02, xe, v), lerp(yS, m.armC(xe)[1] + 0.05, v), F.c(yS)[1]],
				w: (p, u, v) => {
					const k = smooth(0.15, 0.95, v);
					const L = m
						.near(...p, { no: /Arm|Hand/, legs: SEAT(m), s: 0.04 })
						.map(([b, q]) => [b, q * (1 - k)]);
					L.push([arm, k]);
					L.sort((x, y) => y[1] - x[1]);
					const l = L.slice(0, 4);
					const t = l.reduce((n, x) => n + x[1], 0);
					return l.map(([b, q]) => [b, q / t]);
				},
				P: (u, v) => {
					const A0 = side(u);
					const B0 = slv(u);
					const q = lerp3(A0, B0, smooth(0, 1, v));
					return on(lerp3(A0.b || A0, B0.b || B0, smooth(0, 1, v)), [
						q[0] + 0.012 * sin(PI * v),
						q[1] - 0.01 * sin(PI * v),
						q[2],
					]);
				},
			});
		});
	// the collar: a soft roll along the upper edge, wider for coats with a real collar
	const band = C.collar === 'rib' || C.collar === 'none' || C.collar === 'edge';
	const roll = band
		? [
				[-0.002, -0.012],
				[0.004, 0.004],
				[0.0065, 0.016],
				[0.006, 0.026],
			]
		: [
				[-0.002, -0.012],
				[0.005, 0.01],
				[0.015, 0.019],
				[0.027, 0.011],
				[0.033, -0.012],
				[0.035, -0.046],
			];
	const n = roll.length - 1;
	const G0 = back.G;
	const R0 = back.nv * back.W;
	const top = u => {
		const x = u * back.nu;
		const i = min(back.nu - 1, floor(x));
		const t = x - i;
		return [0, 1, 2].map(k => lerp(G0[R0 + i][k], G0[R0 + i + 1][k], t));
	};
	c.sheet({
		nu: 56,
		nv: 8,
		inn: 'all',
		solid: 1,
		th: 0.004,
		r: band ? 1 : 7,
		ri: 2,
		sg: 0,
		c: () => [0, yB, F.c(yB)[1]],
		w: (p, u) => topW(u),
		P: (u, v) => {
			const q = top(u);
			const e0 = top(max(0, u - 0.01));
			const e1 = top(min(1, u + 0.01));
			const d = norm(cross(sub(e1, e0), [0, 1, 0]));
			const s = d[0] * q[0] + d[2] * (q[2] - F.c(yB)[1]) < 0 ? -1 : 1;
			const x = v * n;
			const i = min(n - 1, floor(x));
			const t = smooth(0, 1, x - i);
			const out = lerp(roll[i][0], roll[i + 1][0], t);
			const up = lerp(roll[i][1], roll[i + 1][1], t);
			return on(q, [q[0] + d[0] * s * out, q[1] + up, q[2] + d[2] * s * out]);
		},
	});
	return done(
		c,
		'outer',
		LAYER.outer,
		(x, y, z) =>
			one && x < 0
				? abs(x) > m.ax + 0.004 && y > m.sh[1] - 0.14
					? min(m.wr[0] - 0.02 - abs(x), 0.2)
					: (th =>
							min(
								y - max(hem + 0.03, long ? m.crotch + 0.02 : -9),
								nyN(th) - y - 0.03,
								(abs(th) - 0.85) * 0.11,
								(2.5 - abs(th)) * 0.11,
							))(atan2(x, z - F.c(y)[1]))
				: abs(x) > xe && y > m.sh[1] - 0.15
					? min(abs(x) - xe - 0.02, x1 - abs(x))
					: -1,
		{ ...hg?.more, off: 0.026, slung: 1 },
		{ legs: SEAT(m), no: /Hand/ },
	);
}

// reuse

const LOWS = new WeakMap();
const headLow = J => {
	let y = 4;
	let fur = 0;
	const z0 = J[H('C_Neck')][2] + 0.058;
	for (const p of ctx.list || []) {
		if (!/^(muzzle|headform|beak|headfur)$/.test(p.key)) continue;
		if (/^head/.test(p.key)) fur = 1;
		let v = LOWS.get(p.pos);
		if (v === undefined) {
			v = 4;
			for (let i = 0; i < p.n * 3; i += 3)
				if (abs(p.pos[i]) < 0.045 && p.pos[i + 2] > z0 && p.pos[i + 1] < v) v = p.pos[i + 1];
			LOWS.set(p.pos, v);
		}
		y = min(y, v);
	}
	return round(y * 1000) * 2 + fur;
};
const REACH = new WeakMap();
const furReach = J => {
	const nk = J[H('C_Neck')];
	const T = Array(12).fill(0);
	for (const p of ctx.list || []) {
		if (p.key !== 'headfur') continue;
		let t = REACH.get(p.pos);
		if (!t) {
			const B = Array.from({ length: 12 }, () => [0, 0]);
			for (let i = 0; i < p.n * 3; i += 3) {
				const x = p.pos[i];
				const h = p.pos[i + 1] - nk[1];
				const z = p.pos[i + 2] - nk[2];
				if (h < 0 || h > 0.04) continue;
				const b = min(11, floor((abs(atan2(x, z)) / PI) * 12));
				const k = h < 0.02 ? 0 : 1;
				B[b][k] = max(B[b][k], hypot(x, z));
			}
			REACH.set(p.pos, (t = B.map(q => min(q[0], q[1]))));
		}
		for (let b = 0; b < 12; b++) T[b] = max(T[b], t[b]);
	}
	return T.map(v => round(v * 1000)).join(',');
};
const CUT = new Map();
let cuts = 0;
let lastUnder = null;
const layersOf = () =>
	(ctx.list || [])
		.filter(p => p.kind === 'cloth')
		.map(p => p.sig || p.key + p.name + p.n)
		.join('/');
for (const k in WEAR) {
	const f = WEAR[k];
	WEAR[k] = (J, o = {}) => {
		const low = headLow(J);
		const fur = low % 2 ? furReach(J) : '';
		LOW = low;
		FUR = fur ? fur.split(',').map(v => v / 1000) : null;
		ctx.reads?.push([() => headLow(J), low], [() => (headLow(J) % 2 ? furReach(J) : ''), fur]);
		const under0 = layersOf();
		if (under0 !== lastUnder) {
			lastUnder = under0;
			TABS = new WeakMap();
			ARMS = new WeakMap();
			BULGE = new WeakMap();
		}
		if (o?.pull?.slant && /^(skirt|dress|tunic)$/.test(k)) o = { ...o, pull: { ...o.pull, slant: 0 } };
		const id = [
			FINE,
			k,
			JSON.stringify(o),
			ctx.bodies.get(J)?.name,
			ctx.late || 0,
			low,
			fur,
			layersOf(),
		].join('|');
		let r = CUT.get(id);
		if (r) {
			CUT.delete(id);
			CUT.set(id, r);
		} else {
			const was = PULL;
			PULL = o?.pull || null;
			try {
				r = f(J, o);
			} finally {
				PULL = was;
			}
			for (const p of [].concat(r)) if (p && p.pos && !p.sig) p.sig = 'c' + ++cuts;
			CUT.set(id, r);
			if (CUT.size > 90) CUT.delete(CUT.keys().next().value);
		}
		return Array.isArray(r) ? r.map(p => ({ ...p })) : { ...r };
	};
}
export const warm = J => {
	M(J);
}; // measure a body ahead of time

export { upperEdge };
