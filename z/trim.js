// Trimmings: straps, buckles, pouches, waist layers, leg wear and things worn on the chest
import { TAU, PI, spow } from '../js/geo.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { underSkirt } from './rest.js';
import { R, WEARFN } from './gear.js';
import { measure, Cloth, sway, hang, skinCut } from './wear.js';
const { sin, cos, abs, min, max, hypot, atan2, sign, floor, round, ceil, sqrt } = Math;
const S = (o, k, d = 0) => clamp(o[k] ?? d, -1, 1);
const M = J => measure(ctx.bodies.get(J));
const wrapA = a => atan2(sin(a), cos(a));
const sideOf = o => (o.side === 'left' ? 1 : o.side === 'right' ? -1 : 0);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = a => {
	const l = hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const based = (p, b) => {
	p.b = b.b || b;
	return p;
};
export const TIER = { leg: 3.6, arm: 5.55, waist: 5.6, over: 5.7, chest: 5.5 };

// the three places a piece can sit at(angle, along, lift): a point over the skin
const LEGAT = m => ({
	reg: 'leg',
	r: (a, t) => m.leg.r(t, a),
	mid: t => {
		const c = m.legC(t);
		return [c[0], t, c[1]];
	},
	at: (a, t, k = 0) => {
		const c = m.legC(t);
		const r = m.leg.r(t, a) + k;
		return [c[0] + r * sin(a), t, c[1] + r * cos(a)];
	},
});
const ARMAT = m => ({
	reg: 'arm',
	r: (a, t) => m.arm.r(t, a),
	mid: t => {
		const c = m.armC(t);
		return [t, c[1], c[0]];
	},
	at: (a, t, k = 0) => {
		const c = m.armC(t);
		const r = m.arm.r(t, a) + k;
		return [t, c[1] + r * cos(a), c[0] + r * sin(a)];
	},
});
const TRUNK = m => ({
	reg: 'trunk',
	r: (a, t) => m.trunk.r(t, a),
	mid: t => [0, t, m.trunk.c(t)[1]],
	at: (a, t, k = 0) => {
		const r = m.trunk.r(t, a) + k;
		return [r * sin(a), t, m.trunk.c(t)[1] + r * cos(a)];
	},
});
const NEAR = {
	leg: { no: /Hand|Arm|Foot|Toe/, s: 0.024 },
	arm: { no: /Leg|Hips|Foot/, s: 0.022 },
	trunk: { no: /Hand|Arm|Foot|Toe/, s: 0.03, legs: 0.85 },
};

// seating: lifting pieces onto what is worn
const lay3 = (A, B, C, y) =>
	y >= A[1]
		? A
		: y >= B[1]
			? A.map((v, i) => lerp(B[i], v, (y - B[1]) / (A[1] - B[1])))
			: B.map((v, i) => lerp(C[i], v, clamp((y - C[1]) / (B[1] - C[1]))));
const lay1 = (A, B, C, y, i) =>
	y >= A[1]
		? A[i]
		: y >= B[1]
			? lerp(B[i], A[i], (y - B[1]) / (A[1] - B[1]))
			: lerp(C[i], B[i], clamp((y - C[1]) / (B[1] - C[1]))); // one of the three, without making a list
// Polar coordinates in the shaped body: [along, angle, radius], and the direction outwards
function axes(J) {
	const j = n => J[H(n)];
	const up = [j('L_UpperLeg'), j('L_LowerLeg'), j('L_Foot')];
	const [A, B, C] = [j('L_UpperArm'), j('L_LowerArm'), j('L_Hand')];
	const tr = [j('C_UpperChest'), j('C_Spine'), j('C_Hips')];
	const arC = x => {
		const [P, Q] = x < B[0] ? [A, B] : [B, C];
		const f = clamp((x - P[0]) / (Q[0] - P[0]));
		return [lerp(P[1], Q[1], f), lerp(P[2], Q[2], f)];
	};
	return {
		leg: {
			to: (x, y, z) => {
				const X = abs(x) - lay1(up[0], up[1], up[2], y, 0);
				const Z = z - lay1(up[0], up[1], up[2], y, 2);
				return [y, atan2(X, Z), hypot(X, Z)];
			},
			out: (a, s) => [sin(a) * s, 0, cos(a)],
		},
		arm: {
			to: (x, y, z) => {
				const c = arC(abs(x));
				const Y = y - c[0];
				const Z = z - c[1];
				return [abs(x), atan2(Z, Y), hypot(Y, Z)];
			},
			out: a => [0, cos(a), sin(a)],
		},
		trunk: {
			to: (x, y, z) => {
				const Z = z - lay1(tr[0], tr[1], tr[2], y, 2);
				return [y, atan2(x, Z), hypot(x, Z)];
			},
			out: a => [sin(a), 0, cos(a)],
		},
	};
}
const bodyP = p => p.kind === 'skin' && p.key === 'body';
const trousers = p => p.key === 'legs' && !p.skirt && !p.addBones?.length;
const UNDER = {
	leg: p =>
		bodyP(p) ||
		(p.kind === 'cloth' &&
			(/^(socks|tights|warmers|bracers|greaves|shoes)$/.test(p.key) ||
				trousers(p) ||
				p.under ||
				(p.trim && p.reg === 'leg'))),
	arm: p =>
		bodyP(p) ||
		(p.kind === 'cloth' && (/^(top|outer|gloves|bracers)$/.test(p.key) || (p.trim && p.reg === 'arm'))),
	trunk: p =>
		bodyP(p) ||
		(p.kind === 'cloth' &&
			(/^(top|outer|legs|belt|braces|apron|armour|socks|tights)$/.test(p.key) ||
				(p.trim && p.reg !== 'arm'))),
};
const SLEEVE = new WeakMap();
const sleeved = p => {
	let S1 = SLEEVE.get(p.si);
	if (S1) return S1;
	const arm = p.ids.map(n => /_(UpperArm|LowerArm|Hand|Index|Middle|Ring|Little|Thumb)/.test(n));
	S1 = new Uint8Array(p.n);
	for (let v = 0; v < p.n; v++) {
		let a = 0;
		let t = 0;
		for (let e = v * 4; e < v * 4 + 4; e++) {
			t += p.sw[e];
			if (arm[p.si[e]]) a += p.sw[e];
		}
		if (a > t * 0.5) S1[v] = 1;
	}
	SLEEVE.set(p.si, S1);
	return S1;
};
// The outside of everything in L between lo and hi, by height and angle
function outside(L, ax, reg, m, lo, hi, side, { win = 0, hull = 0, fall = 0, high = 0, climb = 0.5 } = {}) {
	const h = 0.009;
	const n = reg === 'trunk' ? 60 : 40;
	const N = ceil((hi - lo) / h) + 1;
	const T = Array.from({ length: N }, () => new Float32Array(n));
	const to = ax[reg].to;
	const c = reg === 'arm' ? 0 : 1;
	const put = (x, y, z) => {
		if (c) {
			const j = round((y - lo) / h);
			if (j < 0 || j >= N) return;
		}
		const [t, a, r] = to(x, y, z);
		const i = round((t - lo) / h);
		if (i < 0 || i >= N) return;
		const b = round((a / TAU + 1) * n) % n;
		if (r > T[i][b]) T[i][b] = r;
	};
	for (const p of L) {
		const X = p.pos;
		const Q = p.rest;
		const I = p.idx;
		const SL = reg === 'arm' ? null : sleeved(p);
		const ok = i => {
			if (SL && SL[i / 3]) return false;
			const x = Q[i];
			const y = Q[i + 1];
			const arm = abs(x) > m.ax + 0.002 && y > m.sh[1] - 0.17;
			return reg === 'arm'
				? arm && x * side > 0
				: !arm && (reg === 'trunk' || (x * side > -0.002 && y < (high ? m.waist + 0.05 : m.crotch + 0.06)));
		};
		const v = i => (c ? X[i + 1] : abs(X[i]));
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const d = I[i + 2] * 3;
			const va = v(a);
			const vb = v(b);
			const vd = v(d);
			if (max(va, vb, vd) < lo - h || min(va, vb, vd) > hi + h || !ok(a) || !ok(b) || !ok(d)) continue;
			const e = max(
				abs(X[a] - X[b]) + abs(X[a + 1] - X[b + 1]) + abs(X[a + 2] - X[b + 2]),
				abs(X[a] - X[d]) + abs(X[a + 1] - X[d + 1]) + abs(X[a + 2] - X[d + 2]),
			);
			const k = reg === 'leg' ? min(24, ceil(e / 0.008)) : e > 0.04 ? 4 : e > 0.016 ? 2 : 1;
			for (let u = 0; u <= k; u++)
				for (let w = 0; w <= k - u; w++) {
					const f = u / k;
					const g = w / k;
					const q = 1 - f - g;
					put(
						X[a] * q + X[b] * f + X[d] * g,
						X[a + 1] * q + X[b + 1] * f + X[d + 1] * g,
						X[a + 2] * q + X[b + 2] * f + X[d + 2] * g,
					);
				}
		}
	}
	for (const r of T) {
		const r0 = r.slice();
		for (let b = 0; b < n; b++)
			if (!r0[b])
				for (let k = 1; k <= n / 2; k++) {
					const A = r0[(b + k) % n];
					const B = r0[(b - k + n) % n];
					if (A || B) {
						r[b] = A && B ? (A + B) / 2 : A || B;
						break;
					}
				}
	}
	for (let i = 1; i < N; i++) if (!T[i].some(v => v)) T[i].set(T[i - 1]);
	for (let i = N - 2; i >= 0; i--) if (!T[i].some(v => v)) T[i].set(T[i + 1]);
	if (hull)
		for (const r of T) {
			const P = Array.from(r, (v, b) => [v * sin((b / n) * TAU), v * cos((b / n) * TAU)]);
			for (let b = 0; b < n; b++)
				for (let s = 2; s < n / 3; s++) {
					const A = P[b];
					const B = P[(b + s) % n];
					const ex = B[0] - A[0];
					const ez = B[1] - A[1];
					for (let k = 1; k < s; k++) {
						const e = (b + k) % n;
						const a = (e / n) * TAU;
						const d = sin(a) * ez - cos(a) * ex;
						if (abs(d) < 1e-9) continue;
						const t = (A[0] * ez - A[1] * ex) / d;
						if (t > r[e]) r[e] = t;
					}
				}
		}
	if (fall) {
		for (let i = 1; i < N; i++) for (let b = 0; b < n; b++) T[i][b] = max(T[i][b], T[i - 1][b] - h * climb);
		for (let i = N - 2; i >= 0; i--)
			for (let b = 0; b < n; b++) T[i][b] = max(T[i][b], T[i + 1][b] - h * fall);
	}
	const w = ceil(win / h - 0.25);
	if (w > 0) {
		const C = T.map(r => r.slice());
		for (let i = 0; i < N; i++)
			for (let b = 0; b < n; b++)
				for (let e = -w; e <= w; e++) {
					const q = C[i + e];
					if (q && q[b] > T[i][b]) T[i][b] = q[b];
				}
	}
	{
		const C = T.map(r => r.slice());
		for (let i = 0; i < N; i++)
			for (let b = 0; b < n; b++)
				T[i][b] = max(C[i][b] - 0.0008, (C[i][b] * 2 + C[i][(b + 1) % n] + C[i][(b + n - 1) % n]) / 4);
	}
	return (t, a) => {
		const f = clamp((t - lo) / h, 0, N - 1.001);
		const i = floor(f);
		const q = ((((a / TAU) % 1) + 1) % 1) * n;
		const b = floor(q) % n;
		const d = (b + 1) % n;
		const u = q - floor(q);
		return lerp(lerp(T[i][b], T[i][d], u), lerp(T[i + 1][b], T[i + 1][d], u), f - i);
	};
}
// A strap draws loose cloth in towards the body
function squeeze(L, ax, reg, m, side, bands, gap) {
	const { to, out } = ax[reg];
	const c = reg === 'arm' ? 0 : 1;
	const layers = L.filter(
		p =>
			p.kind === 'cloth' &&
			!p.trim &&
			(p.squeeze === 1 || !/^(shoes|bracers|greaves|gloves|socks|tights)$/.test(p.key)),
	).sort((a, b) => (a.layer || 0) - (b.layer || 0));
	if (!layers.length) return;
	for (const [t0, hw] of bands) {
		const lo = t0 - hw - 0.06;
		const hi = t0 + hw + 0.06;
		const inner = L.filter(p => !layers.includes(p));
		for (const p of layers) {
			const skin = outside(inner, ax, reg, m, lo, hi, side);
			const X = p.pos;
			const Q = p.rest;
			const N = p.nor;
			const pull = (t, a, r) => {
				const d = max(0, abs(t - t0) - hw);
				const s = skin(t, a) + gap;
				return r > s ? (s - r) * Math.exp(-((d / 0.024) ** 2)) : 0;
			};
			for (let i = 0; i < p.n * 3; i += 3) {
				const v = c ? X[i + 1] : abs(X[i]);
				if (v < lo || v > hi || X[i] * side < -0.004) continue;
				const arm = abs(Q[i]) > m.ax + 0.002 && Q[i + 1] > m.sh[1] - 0.17;
				if (reg === 'arm' ? !arm : arm || Q[i + 1] > m.crotch + 0.02) continue;
				const [t, a, r] = to(X[i], X[i + 1], X[i + 2]);
				const d = pull(t, a, r);
				if (d > -1e-5) continue;
				const o = out(a, side);
				const dt = (pull(t + 0.004, a, r) - pull(t - 0.004, a, r)) / 0.008;
				const nr = N[i] * o[0] + N[i + 1] * o[1] + N[i + 2] * o[2];
				X[i] += o[0] * d;
				X[i + 1] += o[1] * d;
				X[i + 2] += o[2] * d;
				N[i + c] -= nr * dt * (c ? 1 : side);
				const l = hypot(N[i], N[i + 1], N[i + 2]) || 1;
				N[i] /= l;
				N[i + 1] /= l;
				N[i + 2] /= l;
			}
			inner.push(p);
		}
	}
}
// Where a point of the pattern ended up after shaping, without the ease added to it
const footOf = (p, i) => [0, 1, 2].map(k => p.pos[i + k] - p.rest[i + k] + p.base[i + k]);
function seatOne(p, list, ax, m, J) {
	if (!p.idx.length) {
		p.seated = 1;
		return;
	}
	const L = list.filter(
		q =>
			q !== p &&
			q.idx.length &&
			UNDER[p.reg](q) &&
			!(p.ring?.soft && q.key === 'belt') &&
			(q.trim ? q.seated : (q.layer ?? 0) < p.layer),
	);
	const nb = p.baseU.length / 3;
	const first = new Int32Array(nb).fill(-1);
	for (let i = 0; i < p.n; i++) if (first[p.baseI[i]] < 0) first[p.baseI[i]] = i * 3;
	const F = Array.from(first, i => (i < 0 ? null : footOf(p, i)));
	const { to, out } = ax[p.reg];
	const D = new Float32Array(nb * 3);
	const top = p.crest || p.least ? crown(L, F) : null;
	for (const side of p.reg === 'trunk' ? [1] : [1, -1]) {
		const mine = q => q && (p.reg === 'trunk' || q[0] * side > 0);
		if (p.squeeze) {
			const at = q => {
				for (let i = 0; i < nb; i++)
					if (
						F[i] &&
						abs(p.baseU[i * 3] - q[0] * side) +
							abs(p.baseU[i * 3 + 1] - q[1]) +
							abs(p.baseU[i * 3 + 2] - q[2]) <
							1e-6
					)
						return to(...F[i])[0];
				return null;
			};
			const bands = p.squeeze
				.map(([b, hw]) => {
					const k = b.map(at).filter(v => v !== null);
					return k.length ? [k.reduce((s, v) => s + v, 0) / k.length, hw] : null;
				})
				.filter(Boolean);
			squeeze(L, ax, p.reg, m, side, bands, p.gap ?? 0.01);
		}
		let lo = 9;
		let hi = -9;
		for (const q of F)
			if (mine(q)) {
				const t = to(...q)[0];
				lo = min(lo, t);
				hi = max(hi, t);
			}
		if (hi < lo) continue;
		const w = p.win || 0;
		const T = outside(L, ax, p.reg, m, lo - w - 0.02, hi + w + 0.02, side, p);
		for (let i = 0; i < nb; i++) {
			const q = F[i];
			if (!mine(q)) continue;
			const [t, a, r] = to(...q);
			const o = out(a, side);
			if (p.straight) {
				const B = p.baseU;
				const a1 = to(B[i * 3], B[i * 3 + 1], B[i * 3 + 2])[1];
				const R1 = T(t, a1);
				const o1 = out(a1, 1);
				D[i * 3] = o1[0] * R1 - o[0] * r;
				D[i * 3 + 2] = o1[2] * R1 - o[2] * r;
				continue;
			}
			let d = min(p.most ?? 9, T(t, a) + (p.room || 0) - r);
			if (p.outward && d < 0) d = 0;
			if (p.least) {
				const Y = top.at(q[0], q[2]);
				const up = Y === undefined ? 9 : max(0, Y + 0.001 - q[1]);
				const ys = J[H('L_UpperArm')][1];
				const side = smooth(0.35, 0.8, abs(sin(a)));
				const k = up > 0.036 ? 0 : side * smooth(ys - 0.045, ys + 0.01, q[1]) * smooth(0.036, 0.018, up);
				const e = min(d, lerp(0.08, 0.014, side)) * (1 - k);
				D[i * 3] = o[0] * e;
				D[i * 3 + 1] = k ? up * k : 0;
				D[i * 3 + 2] = o[2] * e;
				continue;
			}
			if (top && p.lies) {
				const Y = top.at(q[0], q[2]);
				const ys = J[H('L_UpperArm')][1];
				top.n[i] = [0, 1, 0];
				top.e[i] =
					Y === undefined
						? 0
						: clamp(Y + 0.009 - q[1], 0, 0.04) * smooth(ys - 0.1, ys - 0.03, q[1]) * smooth(0.06, 0.085, r);
				continue;
			}
			if (top) {
				const k = top.w(q);
				const n = norm([o[0] * (1 - k), k, o[2] * (1 - k)]);
				let e = 0;
				for (; e < 0.15; e += 0.0015) {
					const x = q[0] + n[0] * e;
					const y = q[1] + n[1] * e;
					const z = q[2] + n[2] * e;
					const [u, b, R1] = to(x, y, z);
					const Y = top.at(x, z);
					if (R1 >= T(u, b) || (k > 0.02 && (Y === undefined || y >= Y))) break;
				}
				top.n[i] = n;
				top.e[i] = e;
				continue;
			}
			D[i * 3] += o[0] * d;
			D[i * 3 + 1] += o[1] * d;
			D[i * 3 + 2] += o[2] * d;
		}
	}
	if (p.least)
		for (let e = 0; e < 2; e++) {
			const C = D.slice();
			for (let i = 0; i < nb; i++) {
				const a = F[i];
				if (!a) continue;
				let w = 0;
				const s = [0, 0, 0];
				for (let j = 0; j < nb; j++) {
					const b = F[j];
					if (!b) continue;
					const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
					if (d > 0.0009) continue;
					const g = Math.exp(-d / 0.00022);
					w += g;
					for (let k = 0; k < 3; k++) s[k] += C[j * 3 + k] * g;
				}
				for (let k = 0; k < 3; k++) D[i * 3 + k] = s[k] / w;
			}
		}
	if (top && !p.least) {
		let E = top.e;
		const near = F.map((a, i) => {
			const l = [];
			if (a)
				F.forEach((b, j) => {
					if (!b) return;
					const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
					if (d < 0.003) l.push([j, Math.exp(-d / 0.0009), d]);
				});
			return l;
		});
		E = near.map(l => l.reduce((v, [j, , d]) => (d < 0.00022 ? max(v, top.e[j]) : v), 0));
		for (let q = 0; q < 2; q++)
			E = near.map((l, i) => {
				let w = 0;
				let v = 0;
				for (const [j, g] of l) {
					w += g;
					v += E[j] * g;
				}
				return max(top.e[i], v / (w || 1));
			});
		for (let i = 0; i < nb; i++) if (F[i]) for (let k = 0; k < 3; k++) D[i * 3 + k] = top.n[i][k] * E[i];
	} // evened out along the strap, never less than each place needs
	for (let v = 0; v < p.n; v++) {
		const k = p.baseI[v] * 3;
		p.pos[v * 3] += D[k];
		p.pos[v * 3 + 1] += D[k + 1];
		p.pos[v * 3 + 2] += D[k + 2];
	}
	if (p.inside) pressUnder(p, list, ax, m);
	if (p.pinned)
		for (const b of p.addBones) {
			let k = -1;
			let d0 = 9;
			for (let i = 0; i < nb; i++) {
				if (!F[i]) continue;
				const d =
					abs(p.baseU[i * 3] - b.at[0]) +
					abs(p.baseU[i * 3 + 1] - b.at[1]) +
					abs(p.baseU[i * 3 + 2] - b.at[2]);
				if (d < d0) {
					d0 = d;
					k = i;
				}
			}
			if (k >= 0 && J[b.id]) J[b.id] = J[b.id].map((v, c) => v + D[k * 3 + c]);
		}
	if ((p.loose || p.cling) && p.reg === 'trunk' && !p.flat) followBelow(p, list, F, D, nb);
	p.seated = 1;
}

function underBelt(p, list, ax, m) {
	const { to, out } = ax[p.reg];
	const X = p.pos;
	for (const q of list) {
		if (q.key !== 'belt' || !q.idx.length || (q.layer ?? 4.5) <= p.layer) continue;
		let lo = 9;
		let hi = -9;
		for (const v of q.idx) {
			lo = min(lo, q.pos[v * 3 + 1]);
			hi = max(hi, q.pos[v * 3 + 1]);
		}
		if (hi - lo > 0.16) {
			const Y = Array.from(q.idx, v => q.pos[v * 3 + 1]).sort((a, b) => a - b);
			lo = Y[floor(Y.length * 0.08)];
			hi = Y[floor(Y.length * 0.92)];
		}
		const T = outside([q], ax, p.reg, m, lo, hi, 1, {});
		for (let i = 0; i < p.n * 3; i += 3) {
			const w = smooth(lo - 0.022, lo - 0.004, X[i + 1]) * smooth(hi + 0.022, hi + 0.004, X[i + 1]);
			if (w <= 0) continue;
			const [t, a, r] = to(X[i], X[i + 1], X[i + 2]);
			const e = hypot(p.rest[i] - p.base[i], p.rest[i + 1] - p.base[i + 1], p.rest[i + 2] - p.base[i + 2]);
			const lim = T(clamp(t, lo, hi), a) - 0.0062 - 0.003 * (1 - clamp(e / 0.012));
			if (r <= lim) continue;
			const o = out(a, 1);
			const d = (lim - r) * w;
			X[i] += o[0] * d;
			X[i + 2] += o[2] * d;
		}
	}
}
function pressUnder(p, list, ax, m) {
	underBelt(p, list, ax, m);
	const C = list.filter(q => q.key === 'outer' && q.cover && (q.layer ?? 5) > p.layer);
	if (!C.length) return;
	const { to, out } = ax[p.reg];
	const X = p.pos;
	const B = p.base;
	const Q = p.rest;
	let lo = 9;
	let hi = -9;
	for (const v of p.idx) {
		lo = min(lo, X[v * 3 + 1]);
		hi = max(hi, X[v * 3 + 1]);
	}
	const T = outside(C, ax, p.reg, m, lo - 0.02, hi + 0.02, 1, {});
	for (let i = 0; i < p.n * 3; i += 3) {
		let c = -9;
		for (const q of C) c = max(c, q.cover(B[i], B[i + 1], B[i + 2], false));
		const w = smooth(-0.03, -0.006, c);
		if (w <= 0) continue;
		const [t, a, r] = to(X[i], X[i + 1], X[i + 2]);
		const e = hypot(Q[i] - B[i], Q[i + 1] - B[i + 1], Q[i + 2] - B[i + 2]);
		const lim = T(t, a) - 0.006 - 0.006 * (1 - clamp(e / 0.014));
		if (r <= lim) continue;
		const o = out(a, 1);
		const d = (lim - r) * w;
		X[i] += o[0] * d;
		X[i + 2] += o[2] * d;
	}
}

const hangsOut = (q, p) => {
	if (!p.cinch) return false;
	const SL = sleeved(q);
	const y0 = p.cinch[0] - 0.035;
	let n = 0;
	for (const v of q.idx) if (!SL[v] && q.pos[v * 3 + 1] < y0 && ++n > 60) return true;
	return false;
};
function followBelow(p, list, F, D, nb) {
	const U = list.filter(
		q =>
			q !== p &&
			!q.trim &&
			q.kind === 'cloth' &&
			q.idx.length &&
			(q.layer ?? 0) < p.layer &&
			/^(top|outer|legs)$/.test(q.key) &&
			(q.addBones?.length ||
				(p.cling && q.key === 'legs') ||
				p.cling > 1 ||
				(p.cling && q.key === 'top' && hangsOut(q, p))),
	);
	if (!U.length) return;
	const times = Array.isArray(p.even) ? p.even[U.some(q => q.addBones?.length) ? 0 : 1] : (p.even ?? 4);
	const c = 0.03;
	const grid = () => {
		const G = new Map();
		const key = (x, y, z) => (floor(x / c) + 64) * 65536 + (floor(y / c) + 64) * 256 + floor(z / c) + 64;
		return {
			put: (x, y, z, v) => {
				const k = key(x, y, z);
				(G.get(k) || G.set(k, []).get(k)).push(v);
			},
			near: (x, y, z, f) => {
				for (let a = -1; a <= 1; a++)
					for (let b = -1; b <= 1; b++)
						for (let e = -1; e <= 1; e++) {
							const l = G.get(key(x + a * c, y + b * c, z + e * c));
							if (l) l.forEach(f);
						}
			},
		};
	};
	const G = grid();
	for (const q of U) {
		const SL = sleeved(q);
		const seen = new Uint8Array(q.n);
		const X = q.pos;
		for (const v of q.idx) {
			if (seen[v] || SL[v]) continue;
			seen[v] = 1;
			G.put(X[v * 3], X[v * 3 + 1], X[v * 3 + 2], [q, v]);
		}
	}
	const Q = F.map((f, i) => f && [f[0] + D[i * 3], f[1] + D[i * 3 + 1], f[2] + D[i * 3 + 2]]);
	const own = new Int32Array(nb).fill(-1);
	const S0 = [];
	const add = (m, q, v, g) => {
		let t = 0;
		for (let e = v * 4; e < v * 4 + 4; e++) t += q.sw[e];
		for (let e = v * 4; e < v * 4 + 4; e++)
			if (q.sw[e]) {
				const n = q.ids[q.si[e]];
				m[n] = (m[n] || 0) + (q.sw[e] / (t || 1)) * g;
			}
	};
	for (let v = 0; v < p.n; v++) if (own[p.baseI[v]] < 0) own[p.baseI[v]] = v;
	let any = 0;
	for (let i = 0; i < nb; i++) {
		const m = (S0[i] = {});
		const a = Q[i];
		if (!a) continue;
		const l = [];
		G.near(...a, h => {
			const Y = h[0].pos;
			const v = h[1] * 3;
			const d = (Y[v] - a[0]) ** 2 + (Y[v + 1] - a[1]) ** 2 + (Y[v + 2] - a[2]) ** 2;
			if (d < 0.0009 && !(p.split && a[1] < p.split && a[0] * Y[v] < 0)) l.push([d, h]);
		});
		l.sort((x, y) => x[0] - y[0]);
		const f = l.length ? 1 - smooth(0.018, 0.03, sqrt(l[0][0])) : 0;
		if (f > 0) {
			any = 1;
			let t = 0;
			const w = l.slice(0, 6).map(([d]) => {
				const g = 1 / (d + 6e-5);
				t += g;
				return g;
			});
			w.forEach((g, k) => add(m, ...l[k][1], (g / t) * f));
		}
		if (f < 1) add(m, p, own[i], 1 - f);
	}
	if (!any) return;
	const names = [...new Set(S0.flatMap(m => Object.keys(m)))];
	const K = names.length;
	const no = new Map(names.map((n, i) => [n, i]));
	const R2 = 0.0025;
	let A = new Float32Array(nb * K);
	let B = new Float32Array(nb * K);
	S0.forEach((m, i) => {
		for (const n in m) A[i * K + no.get(n)] = m[n];
	});
	const live = [];
	Q.forEach((a, i) => {
		if (a) live.push(i);
	});
	const nr = live.map(i => {
		const a = Q[i];
		const l = [];
		let t = 0;
		for (const j of live) {
			const b = Q[j];
			const y = a[1] - b[1];
			if (y > 0.05 || y < -0.05) continue;
			const part = p.split && a[0] * b[0] < 0 ? lerp(1, 0.3, smooth(p.split, p.split - 0.16, a[1])) : 1;
			const d = (a[0] - b[0]) ** 2 + y * y + (a[2] - b[2]) ** 2;
			if (d < R2) {
				const g = Math.exp(-d / 0.0008) * part;
				t += g;
				l.push(j, g);
			}
		}
		for (let e = 1; e < l.length; e += 2) l[e] /= t;
		return l;
	});
	for (let r = 0; r < times; r++) {
		live.forEach((i, q) => {
			const l = nr[q];
			const o = i * K;
			if (r > 1 && p.split && Q[i][1] > p.split - 0.03) {
				for (let k = 0; k < K; k++) B[o + k] = A[o + k];
				return;
			}
			for (let k = 0; k < K; k++) B[o + k] = 0;
			for (let e = 0; e < l.length; e += 2) {
				const f = l[e] * K;
				const g = l[e + 1];
				for (let k = 0; k < K; k++) B[o + k] += A[f + k] * g;
			}
		});
		[A, B] = [B, A];
	}
	if (p.lap && !U.some(q => q.addBones?.length)) lapOn(p, Q, live, names, K, A);
	const ids = p.ids.slice();
	const at = new Map(ids.map((n, i) => [n, i]));
	const slot = names.map(n => {
		let i = at.get(n);
		if (i === undefined) {
			i = ids.push(n) - 1;
			at.set(n, i);
		}
		return i;
	});
	const top = new Array(nb);
	for (const i of live) {
		const l = [];
		for (let k = 0; k < K; k++) if (A[i * K + k] > 0.004) l.push([k, A[i * K + k]]);
		l.sort((a, b) => b[1] - a[1]);
		l.length = min(4, l.length);
		const t = l.reduce((a, b) => a + b[1], 0) || 1;
		top[i] = l.map(([k, w]) => [slot[k], w / t]);
	}
	const si = Uint16Array.from(p.si);
	const W = Float32Array.from(p.sw);
	for (let v = 0; v < p.n; v++) {
		const l = top[p.baseI[v]];
		if (l?.length)
			for (let e = 0; e < 4; e++) {
				si[v * 4 + e] = l[e] ? l[e][0] : 0;
				W[v * 4 + e] = l[e] ? l[e][1] : 0;
			}
	}
	p.ids = ids;
	p.si = si;
	p.sw = W;
}
// Cloth on the lap (aprons): below the crease of the hip its front hangs on the thighs alone
function lapOn(p, Q, live, names, K, A) {
	const hp = p.lap.hip;
	const T = ['L', 'R'].map(t => names.indexOf(H(t + '_UpperLeg')));
	const N = ['L', 'R'].map(t => 'lap_' + p.lap.key + t);
	if (T[0] < 0 || T[1] < 0) return;
	const to = T.slice();
	for (const i of live) {
		const a = Q[i];
		const o = i * K;
		const f =
			smooth(0.02, 0.09, min(hp[1], p.lap.top) - p.baseU[i * 3 + 1]) *
			smooth(-0.01, 0.03, p.baseU[i * 3 + 2] - hp[2]);
		if (f <= 0) continue;
		const l = A[o + T[0]];
		const r = A[o + T[1]];
		const x = smooth(-0.075, 0.075, a[0]);
		const t = l + r > 0.05 ? lerp(l / (l + r), x, 0.6) : x;
		const all = lerp(l + r, 1, f);
		const n = lerp(l + r > 0 ? l / (l + r) : x, t, f);
		const rest = 1 - l - r;
		const k = rest > 1e-6 ? (1 - all) / rest : 0;
		for (let e = 0; e < K; e++) if (e !== T[0] && e !== T[1]) A[o + e] *= k;
		A[o + T[0]] = all * n;
		A[o + T[1]] = all * (1 - n);
		(p.lap.f ||= new Map()).set(i, f);
	}
	p.lap.N = N;
	return to;
}
function lapSwap(p, J) {
	for (const [T, id] of [
		['L', 'lap_' + p.lap.key + 'L'],
		['R', 'lap_' + p.lap.key + 'R'],
	]) {
		const a = J[H(T + '_UpperLeg')];
		const k = J[H(T + '_LowerLeg')];
		J[id] = a.slice();
		J[id + '_end'] = a.map((v, c) => lerp(v, k[c], 0.3));
	}
	if (!p.lap.f) return;
	const ids = p.ids.slice();
	const si = Uint16Array.from(p.si);
	const W = Float32Array.from(p.sw);
	const S = ['L', 'R'].map(T => [ids.indexOf(H(T + '_UpperLeg')), ids.push('lap_' + p.lap.key + T) - 1]);
	for (let v = 0; v < p.n; v++) {
		const f = p.lap.f.get(p.baseI[v]);
		if (!(f > 0.5)) continue;
		for (let e = v * 4; e < v * 4 + 4; e++) for (const [a, b] of S) if (si[e] === a && W[e] > 0) si[e] = b;
	}
	p.ids = ids;
	p.si = si;
	p.sw = W;
}
const lapJoints = key => {
	const B = [];
	const G = [];
	for (const T of ['L', 'R']) {
		const id = 'lap_' + key + T;
		const O = T === 'L' ? 'R' : 'L';
		const sd = T === 'L' ? 1 : -1;
		B.push(
			{ id, at: [sd * 0.08, 0.85, 0], parent: H(T + '_UpperLeg') },
			{ id: id + '_end', at: [sd * 0.08, 0.75, 0], parent: id },
		);
		G.push({
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 4,
			damp: 1,
			bend: 0.0001,
			ride: { follow: 1, firm: 3, carry: 1 },
			sag: 0,
			flare: 0,
			wall: null,
			drive: (c, av) => {
				const d =
					pitch(av.bones[H(O + '_UpperLeg')].quaternion) - pitch(av.bones[H(T + '_UpperLeg')].quaternion);
				const t = (0.6 * clamp(d, 0, 0.9) * (1 - sitting(av))) / 2;
				c.rest.set(-sin(t), 0, 0, cos(t));
			},
		});
	}
	return { addBones: B, springs: G };
};
// Over the shoulders a piece is lifted straight up instead of outwards
const SEVEN = [
	[1, 0, 0],
	[0, 1, 0],
	[0, 0, 1],
	[0.5, 0.5, 0],
	[0.5, 0, 0.5],
	[0, 0.5, 0.5],
	[0.34, 0.33, 0.33],
];
function crown(L, F) {
	const c = 0.012;
	const T = new Map();
	const key = (x, z) => floor(x / c) * 4096 + floor(z / c);
	let y1 = -9;
	for (const q of F) if (q) y1 = max(y1, q[1]);
	const y0 = y1 - 0.17;
	for (const q of L) {
		const X = q.pos;
		const I = q.idx;
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const d = I[i + 2] * 3;
			if (X[a + 1] < y0 || X[a + 1] > y1 + 0.09) continue;
			for (const [f, g, e] of SEVEN) {
				const x = X[a] * f + X[b] * g + X[d] * e;
				const y = X[a + 1] * f + X[b + 1] * g + X[d + 1] * e;
				const z = X[a + 2] * f + X[b + 2] * g + X[d + 2] * e;
				const k = key(x, z);
				if (!(T.get(k) >= y)) T.set(k, y);
			}
		}
	}
	return {
		n: [],
		e: [],
		w: q => smooth(y1 - 0.075, y1 - 0.008, q[1]),
		at: (x, z) => {
			const own = T.get(key(x, z));
			if (own !== undefined) return own;
			let y;
			for (const a of [0, -c, c])
				for (const b of [0, -c, c]) {
					const q = T.get(key(x + a, z + b));
					if (q !== undefined && !(y <= q)) y = q;
				}
			return y;
		},
	};
}
const SEATED = new WeakSet();

function shorten(p, list, J) {
	const knee = J[H('L_LowerLeg')][1];
	const leg = knee - J[H('L_Foot')][1];
	const z0 = J[H('C_Hips')][2];
	let hem = 9;
	for (const q of list)
		if (/^(top|legs)$/.test(q.key) && q.kind === 'cloth' && q.addBones?.length)
			for (const v of q.idx) if (q.pos[v * 3 + 2] < z0) hem = min(hem, q.pos[v * 3 + 1]);
	if (hem > 8) return;
	const at = v => p.pos[v * 3 + 1] - p.rest[v * 3 + 1] + p.base[v * 3 + 1];
	let lo = 9;
	let hi = -9;
	for (const v of p.idx) {
		const y = at(v);
		lo = min(lo, y);
		hi = max(hi, y);
	}
	const most = lerp(0.25, 0.03, smooth(0.4, 0.34, leg) * smooth(0.07, 0.02, hem - knee));
	const k = (hi - (hem - most)) / (hi - lo);
	if (k >= 1 || !(k > 0.2)) return;
	for (let v = 0; v < p.n; v++) p.pos[v * 3 + 1] += (hi - at(v)) * (1 - k);
}

function tuckUnder(p, list, ax) {
	const { to } = ax.trunk;
	const h = 0.012;
	const N = 60;
	const T = new Map();
	const hem = new Float32Array(N).fill(9);
	const key = (y, b) => round(y / h) * 100 + (((b % N) + N) % N);
	const bin = a => ((round((a / TAU) * N) % N) + N) % N;
	for (const q of list) {
		if (q.kind !== 'cloth' || q.trim || !/^(top|outer)$/.test(q.key) || !q.idx.length) continue;
		const SL = sleeved(q);
		const X = q.pos;
		for (let i = 0; i < q.idx.length; i += 3) {
			const [a, b, c] = [q.idx[i], q.idx[i + 1], q.idx[i + 2]];
			if (SL[a] || SL[b] || SL[c]) continue;
			for (let u = 0; u <= 3; u++)
				for (let w = 0; w <= 3 - u; w++) {
					const f = u / 3;
					const g = w / 3;
					const e = 1 - f - g;
					const [y, an, r] = to(
						X[a * 3] * e + X[b * 3] * f + X[c * 3] * g,
						X[a * 3 + 1] * e + X[b * 3 + 1] * f + X[c * 3 + 1] * g,
						X[a * 3 + 2] * e + X[b * 3 + 2] * f + X[c * 3 + 2] * g,
					);
					const B = bin(an);
					const k = key(y, B);
					if (!(T.get(k) >= r)) T.set(k, r);
					hem[B] = min(hem[B], y);
				}
		}
	}
	if (!T.size) return;
	const under = v => {
		const [y, a, r] = to(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
		const b = bin(a);
		if (y < min(hem[b], hem[(b + 1) % N], hem[(b + N - 1) % N]) + 0.003) return 0;
		let R1 = 0;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++) R1 = max(R1, T.get(key(y + i * h, b + j)) || 0);
		return R1 > r - 0.012 ? R1 : 0;
	};
	const I = [];
	for (let i = 0; i < p.idx.length; i += 3)
		if (!(under(p.idx[i]) && under(p.idx[i + 1]) && under(p.idx[i + 2])))
			I.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
	if (I.length === p.idx.length) return;
	p.idx = I;
	for (const v of new Set(I)) {
		const R1 = under(v);
		if (!R1) continue;
		const [, a, r] = to(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
		const d = min(0, R1 - 0.012 - r);
		p.pos[v * 3] += sin(a) * d;
		p.pos[v * 3 + 2] += cos(a) * d;
	}
}

const PRESS = 0.14;
const level = (av, T) => {
	const a = av.bones[H(T + '_UpperLeg')].matrixWorld.elements;
	const b = av.bones[H(T + '_LowerLeg')].matrixWorld.elements;
	const x = b[12] - a[12];
	const y = b[13] - a[13];
	const z = b[14] - a[14];
	return y / (hypot(x, y, z) || 1);
};
const /* 1 hanging, 0 level */ sitting = av =>
		min(
			smooth(-0.42, -0.14, min(level(av, 'L'), level(av, 'R'))),
			smooth(
				1.1,
				1.4,
				min(pitch(av.bones[H('L_UpperLeg')].quaternion), pitch(av.bones[H('R_UpperLeg')].quaternion)),
			),
		);
const pitch = q => {
	const y = 1 - 2 * (q.x * q.x + q.z * q.z);
	const z = 2 * (q.y * q.z + q.w * q.x);
	return atan2(-z, y);
}; // how far a thigh is lifted forward, from its own turn against the hips
const sitJoints = (key, lay) => {
	const B = [
		{ id: 'sit_' + key + 'C', at: [0, 0.85, 0], parent: H('C_Hips') },
		{ id: 'sit_' + key + 'C_end', at: [0, 0.75, 0], parent: 'sit_' + key + 'C' },
	];
	const G = [
		{
			bones: ['sit_' + key + 'C'],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 4,
			damp: 1,
			bend: 0.0001,
			ride: { follow: 1, firm: 3, carry: 1 },
			sag: 0,
			flare: 0,
			wall: null,
			drive: (c, av) => {
				const k = sitting(av);
				const t = k
					? ((k *
							(pitch(av.bones[H('L_UpperLeg')].quaternion) + pitch(av.bones[H('R_UpperLeg')].quaternion))) /
							4) *
						(c.turn ??= lay ? lay(av.J) : 1)
					: 0;
				c.rest.set(-sin(t), 0, 0, cos(t));
			},
		},
	];
	for (const T of ['L', 'R']) {
		const id = 'sit_' + key + T;
		const sd = T === 'L' ? 1 : -1;
		B.push(
			{ id, at: [sd * 0.08, 0.85, 0], parent: H(T + '_UpperLeg') },
			{ id: id + '_end', at: [sd * 0.08, 0.75, 0], parent: id },
		);
		G.push({
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 4,
			damp: 1,
			bend: 0.0001,
			ride: { follow: 1, firm: 3, carry: 1 },
			sag: 0,
			flare: 0,
			wall: null,
			drive: (c, av) => {
				c.z0 ??= c.b.position.z;
				c.b.position.z = c.z0 + PRESS * sitting(av);
			},
		});
	}
	return { addBones: B, springs: G };
};
function sitPress(p, list, m, J) {
	const ids = ['L', 'R'].map(T => 'sit_' + p.press + T);
	if (!p.idx.length || !J[ids[0]]) return;
	for (const [i, T] of ['L', 'R'].entries()) {
		const a = J[H(T + '_UpperLeg')];
		const k = J[H(T + '_LowerLeg')];
		J[ids[i]] = a.slice();
		J[ids[i] + '_end'] = a.map((v, c) => lerp(v, k[c], 0.3));
	}
	const mid = 'sit_' + p.press + 'C';
	const hipJ = J[H('L_UpperLeg')];
	J[mid] = [0, hipJ[1], hipJ[2]];
	J[mid + '_end'] = [0, hipJ[1] - 0.1, hipJ[2]];
	const h = 0.012;
	const top = J[H('L_UpperLeg')][1] + 0.02;
	const low = J[H('L_LowerLeg')][1] - 0.02;
	const NX = 41;
	const NY = ceil((top - low) / h) + 2;
	const Z = Array.from({ length: NY }, () => new Float32Array(NX).fill(9));
	for (const q of list) {
		if (
			q === p ||
			!q.idx.length ||
			q.trim ||
			!(
				bodyP(q) ||
				(q.kind === 'cloth' && /^(legs|top|outer|socks|tights)$/.test(q.key) && (q.layer ?? 0) < p.layer)
			)
		)
			continue;
		const SL = sleeved(q);
		const X = q.pos;
		for (const v of q.idx) {
			if (SL[v]) continue;
			const j = round((X[v * 3 + 1] - low) / h);
			const i = round(X[v * 3] / h) + 20;
			if (j >= 0 && j < NY && i >= 0 && i < NX) Z[j][i] = min(Z[j][i], X[v * 3 + 2]);
		}
	}
	for (const r of Z) {
		const r0 = r.slice();
		for (let i = 0; i < NX; i++)
			for (let k = 0; k <= 8 && r[i] > 8; k++) r[i] = min(r0[i - k] ?? 9, r0[i + k] ?? 9);
	}
	const Z1 = Z.map((r, j) =>
		r.map((v, i) => {
			let t = 0;
			let n = 0;
			for (let a = -1; a <= 1; a++)
				for (let b = -1; b <= 1; b++) {
					const q = Z[j + a]?.[i + b];
					if (q < 8) {
						t += q;
						n++;
					}
				}
			return n ? t / n : 9;
		}),
	);
	let deep = 0;
	if (p.deep) {
		let d = 0;
		for (const r of Z1) for (const i of [12, 13, 14, 26, 27, 28]) if (r[i] < 8) d = max(d, hipJ[2] - r[i]);
		deep = smooth(0.105, 0.135, d);
	}
	const from = lerp(-0.01, p.deep || 0, deep);
	const nb = p.baseU.length / 3;
	const need = new Float32Array(nb).fill(9);
	const X = p.pos;
	for (let v = 0; v < p.n; v++) {
		const j = round((X[v * 3 + 1] - low) / h);
		const i = clamp(round(X[v * 3] / h) + 20, 0, NX - 1);
		const z = j >= 0 && j < NY ? Z1[j][i] : 9;
		const d =
			z < 8
				? (z - X[v * 3 + 2] - 0.003) *
					smooth(top - from, top - from - 0.07 - 0.01 * deep, X[v * 3 + 1]) *
					smooth(low - 0.02, low + 0.05, X[v * 3 + 1])
				: 0;
		need[p.baseI[v]] = min(need[p.baseI[v]], d);
	}
	{
		const at = new Array(nb);
		for (let v = 0; v < p.n; v++) at[p.baseI[v]] ||= v * 3;
		const C = need.slice();
		for (let a = 0; a < nb; a++) {
			if (at[a] === undefined || C[a] > 8) continue;
			let t = 0;
			let w = 0;
			const i = at[a];
			for (let b = 0; b < nb; b++) {
				const j = at[b];
				if (j === undefined || C[b] > 8) continue;
				const y = X[i + 1] - X[j + 1];
				if (y > 0.05 || y < -0.05) continue;
				const d = (X[i] - X[j]) ** 2 + y * y;
				if (d > 0.0025) continue;
				const g = Math.exp(-d / 0.0007);
				t += max(0, C[b]) * g;
				w += g;
			}
			need[a] = max(C[a], t / (w || 1));
		}
	}
	const names = p.ids.slice();
	const hipAt = names.indexOf(H('C_Hips'));
	const midAt = names.push(mid) - 1;
	const cr = J[H('L_UpperLeg')][1] - 0.05;
	const slot = ids.map(n => {
		let i = names.indexOf(n);
		if (i < 0) i = names.push(n) - 1;
		return i;
	});
	const si = Uint16Array.from(p.si);
	const W = Float32Array.from(p.sw);
	let any = 0;
	for (let v = 0; v < p.n; v++) {
		const f = clamp(need[p.baseI[v]] / PRESS, 0, 0.92);
		const g = !p.ribbon
			? 0
			: smooth(cr + 0.03, cr - 0.05, X[v * 3 + 1]) * smooth(0.02, -0.03, X[v * 3 + 2] - J[mid][2]);
		if (f < 0.02 && g < 0.02) continue;
		any = 1;
		const l = [];
		for (let e = v * 4; e < v * 4 + 4; e++)
			if (W[e] > 0) {
				const w = W[e] * (1 - f);
				if (si[e] === hipAt && g > 0) {
					l.push([midAt, w * g]);
					if (g < 1) l.push([hipAt, w * (1 - g)]);
				} else l.push([si[e], w]);
			}
		const t = smooth(-0.03, 0.03, X[v * 3]);
		if (t > 0.02) l.push([slot[0], f * t]);
		if (t < 0.98) l.push([slot[1], f * (1 - t)]);
		l.sort((a, b) => b[1] - a[1]);
		l.length = min(4, l.length);
		const T = l.reduce((a, b) => a + b[1], 0);
		for (let e = 0; e < 4; e++) {
			si[v * 4 + e] = l[e] ? l[e][0] : 0;
			W[v * 4 + e] = l[e] ? l[e][1] / T : 0;
		}
	}

	if (p.ribbon) {
		const f = Array.from({ length: p.n }, (_, i) => i);
		const F = i => {
			while (f[i] !== i) i = f[i] = f[f[i]];
			return i;
		};
		const seen = new Map();
		const end = new Map();
		const legs = [0, 1].map(k => ['UpperLeg', 'LowerLeg'].map(n => names.indexOf(H('LR'[k] + '_' + n))));
		for (let v = 0; v < p.n; v++) {
			const b = p.baseI[v];
			seen.has(b) ? (f[F(v)] = F(seen.get(b))) : seen.set(b, v);
		}
		for (let i = 0; i < p.idx.length; i += 3) {
			f[F(p.idx[i + 1])] = F(p.idx[i]);
			f[F(p.idx[i + 2])] = F(p.idx[i]);
		}
		for (let v = 0; v < p.n; v++)
			for (let e = v * 4; e < v * 4 + 4; e++)
				if (W[e] > 0.02) {
					const m = /^(?:bow|apron|ribbon)([ab])\d/.exec(names[si[e]] || '');
					if (m) end.set(F(v), m[1]);
				}
		for (let v = 0; v < p.n; v++) {
			const k = end.get(F(v));
			if (!k) continue;
			const l = new Map();
			for (let e = v * 4; e < v * 4 + 4; e++) if (W[e] > 0) l.set(si[e], (l.get(si[e]) || 0) + W[e]);
			let t = 0;
			for (const i of [slot[0], slot[1], ...legs[0], ...legs[1]])
				if (i >= 0 && l.has(i)) {
					t += l.get(i);
					l.delete(i);
				}
			if (!t) continue;
			any = 1;
			l.set(slot[0], t * (k === 'a' ? 0.65 : 0.35));
			l.set(slot[1], t * (k === 'a' ? 0.35 : 0.65));
			const o = [...l].sort((a, b) => b[1] - a[1]).slice(0, 4);
			const T = o.reduce((a, b) => a + b[1], 0);
			for (let e = 0; e < 4; e++) {
				si[v * 4 + e] = o[e] ? o[e][0] : 0;
				W[v * 4 + e] = o[e] ? o[e][1] / T : 0;
			}
		}
	}
	if (any) {
		p.ids = names;
		p.si = si;
		p.sw = W;
	}
}

function hugWaist(p, list) {
	const X = p.pos;
	const h = 0.01;
	const V = [...new Set(p.idx)];
	let lo = 9;
	let hi = -9;
	for (const v of V) {
		lo = min(lo, X[v * 3 + 1]);
		hi = max(hi, X[v * 3 + 1]);
	}
	const n = ceil((hi - lo) / h) + 1;
	const W = new Float32Array(n);
	for (const q of list) {
		if (q === p || q.trim || !q.idx.length || !(bodyP(q) || (q.kind === 'cloth' && q.key === 'top')))
			continue;
		const SL = sleeved(q);
		for (const v of q.idx) {
			const i = round((q.pos[v * 3 + 1] - lo) / h);
			if (i >= 0 && i < n && !SL[v]) W[i] = max(W[i], abs(q.pos[v * 3]));
		}
	}
	let k = 0;
	for (let i = 0; i < n; i++) {
		if (!W[i]) W[i] = i ? W[i - 1] : 9;
		if (W[i] < W[k]) k = i;
	}
	let i = k;
	while (i > 0 && W[i - 1] <= W[k] * p.hug) i--;
	const low = lo + (min(lo + i * h, hi - (hi - lo) * 0.52) - lo) * smooth(1.52, 1.68, W[0] / W[k]);
	/* a normal hip keeps it as it is */ if (!(low > lo + 0.004)) return;
	const up = hi + min(0.025, (low - lo) * 0.4);
	const f = (up - low) / (hi - lo);
	for (let v = 0; v < p.n; v++) X[v * 3 + 1] = up - (hi - X[v * 3 + 1]) * f;
	if (p.cinch) p.cinch = [up - (hi - p.cinch[0]) * f, p.cinch[1] * f];
}
// A flat panel that hangs behind the legs (coat tails)
function hangFlat(p, list, J) {
	const V = [...new Set(p.idx)];
	const X = p.pos;
	const A = p.pre;
	const h = 0.015;
	const at = v => p.base[v * 3 + 1];
	const sheet = V.filter(v => at(v) < p.flat.y0 - 0.024);
	const top = V.filter(v => abs(at(v) - p.flat.y0) < 0.02);
	if (!sheet.length || !top.length) return;
	let lo = 9;
	let hi = -9;
	let wd = 0;
	for (const v of sheet) {
		lo = min(lo, A[v * 3 + 1]);
		hi = max(hi, A[v * 3 + 1]);
		wd = max(wd, abs(A[v * 3]));
	}
	const n = ceil((hi - lo) / h) + 2;
	const row = y => clamp(round((hi - y) / h), 0, n - 1);
	const B = new Float32Array(n).fill(9);
	const C = new Float32Array(n);
	const K = new Float32Array(n);
	const half = new Float32Array(n);
	for (const v of sheet) {
		const i = row(A[v * 3 + 1]);
		C[i] += A[v * 3 + 2];
		K[i]++;
		half[i] = max(half[i], abs(A[v * 3]));
	}
	for (let i = 0; i < n; i++) {
		if (K[i]) C[i] /= K[i];
		else C[i] = i ? C[i - 1] : 0;
		if (!half[i]) half[i] = i ? half[i - 1] : wd;
	}
	for (const q of list) {
		if (
			q === p ||
			!q.idx.length ||
			q.trim ||
			!(
				bodyP(q) ||
				(q.kind === 'cloth' && /^(legs|top|outer|socks|tights)$/.test(q.key) && (q.layer ?? 0) < p.layer)
			)
		)
			continue;
		const SL = sleeved(q);
		for (const v of q.idx) {
			if (SL[v]) continue;
			const y = q.pos[v * 3 + 1];
			if (y > hi + h || y < lo - h) continue;
			const i = row(y);
			if (abs(q.pos[v * 3]) < half[i] + 0.01) B[i] = min(B[i], q.pos[v * 3 + 2]);
		}
	}
	const Z = new Float32Array(n);
	let z = 9;
	for (const b of B)
		if (b < 8) {
			z = b;
			break;
		}
	if (z > 8) return;
	for (let i = 0; i < n; i++) {
		z = min(z, B[i]);
		Z[i] = z - lerp(0.006, 0.022, smooth(0.12, 0.55, i / (n - 1)));
	}
	for (let r = 0; r < 6; r++) for (let i = 1; i < n - 1; i++) Z[i] = min(Z[i], (Z[i - 1] + Z[i + 1]) / 2);
	const line = y => {
		const f = clamp((hi - y) / h, 0, n - 1.001);
		const i = floor(f);
		return [lerp(Z[i], Z[i + 1], f - i), lerp(C[i], C[i + 1], f - i)];
	};
	const right = p.ids.map(b => /^tailsR/.test(b));
	const under = v => {
		for (let e = v * 4; e < v * 4 + 4; e++)
			if (p.sw[e] && right[p.si[e]])
				return 0.0085 * smooth(0.05, 0.004, -A[v * 3]) * smooth(hi, hi - 0.02, A[v * 3 + 1]);
		return 0;
	};
	for (const v of sheet) {
		const y = A[v * 3 + 1];
		const [z1, c1] = line(y);
		const k = smooth(hi + 0.002, hi - 0.055, y);
		X[v * 3] = lerp(X[v * 3], A[v * 3], k);
		X[v * 3 + 1] = lerp(X[v * 3 + 1], y, k);
		X[v * 3 + 2] = lerp(X[v * 3 + 2], z1 + A[v * 3 + 2] - c1, k) + under(v);
	}
	for (const b of p.addBones || [])
		if (J[b.id] && p.flat.ids.some(q => b.id.replace(/^(.*)$/, '$1').includes(q.slice(0, 5))))
			J[b.id] = [J[b.id][0], J[b.id][1], line(J[b.id][1])[0]];
}
// Everything at the waist shares one ring close to the clothes
function ringUp(list, ax, m, J) {
	for (const p of list) if (p.girth) p.cinch ||= p.girth;
	const { to, out } = ax.trunk;
	const NB = 60;
	const W = list.filter(p => p.trim && p.ring && p.cinch && p.idx.length).sort((a, b) => a.layer - b.layer);
	if (!W.length) return;
	const soft = W.filter(p => p.ring.soft);
	const over = W.filter(p => !p.ring.soft);
	const belts = soft.length
		? list.filter(q => q.key === 'belt' && q.kind === 'cloth' && !q.trim && q.idx.length)
		: [];
	const bin = a => ((round((a / TAU) * NB) % NB) + NB) % NB;
	const info = new Map(
		W.map(p => {
			const [y, hw] = p.cinch;
			const w = new Float32Array(p.n);
			const e = new Float32Array(p.n);
			const Q = p.rest;
			for (let i = 0; i < p.n; i++) {
				const [t, a, r] = to(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]);
				const c = m.trunk.c(t)[1];
				const x = Q[i * 3];
				const z = Q[i * 3 + 2] - c;
				w[i] = smooth(hw + 0.062, hw + 0.016, abs(t - y));
				e[i] = hypot(x, z) - m.trunk.r(t, atan2(x, z));
			}
			return [p, { w, e }];
		}),
	);
	const line = q => {
		const S1 = new Float32Array(NB);
		const N1 = new Float32Array(NB);
		const I = info.get(q);
		const X = q.pos;
		let hw = I ? q.cinch[1] : 0;
		const lo = new Float32Array(NB).fill(9);
		const hi = new Float32Array(NB).fill(-9);
		for (let i = 0; i < q.n; i++) {
			if (I && abs(q.rest[i * 3 + 1] - q.cinch[0]) > hw + 0.012) continue;
			const [t, a] = to(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
			const b = bin(a);
			S1[b] += t;
			N1[b]++;
			lo[b] = min(lo[b], t);
			hi[b] = max(hi[b], t);
		}
		const C = Array.from(S1, (v, b) => (N1[b] ? v / N1[b] : null));
		for (let b = 0; b < NB; b++)
			if (C[b] === null)
				for (let k = 1; k < NB; k++) {
					const v = N1[(b + k) % NB] ? C[(b + k) % NB] : N1[(b - k + NB) % NB] ? C[(b - k + NB) % NB] : null;
					if (v !== null) {
						C[b] = v;
						break;
					}
				}
		if (!I) {
			const D = Array.from(hi, (v, b) => v - lo[b])
				.filter(v => v > 0)
				.sort((a, b) => a - b);
			hw = clamp((D[floor(D.length * 0.3)] || 0.03) / 2, 0.008, 0.06);
			const U = Array.from(hi, (v, b) => (v > -9 ? v : C[b] + hw));
			for (let b = 0; b < NB; b++)
				C[b] = [-2, -1, 0, 1, 2].map(k => U[(b + k + NB) % NB]).sort((a, b) => a - b)[2] - hw;
		}
		return { at: a => C[bin(a)] ?? -9, hw };
	};
	let lo = 9;
	let hi = -9;
	for (const p of [...W, ...belts]) {
		const I = info.get(p);
		for (let i = 0; i < p.n; i++)
			if (!I || I.w[i] > 0) {
				lo = min(lo, p.pos[i * 3 + 1]);
				hi = max(hi, p.pos[i * 3 + 1]);
			}
	}
	if (hi < lo) return;
	lo -= 0.03;
	hi += 0.03;
	const clothes = p =>
		list.filter(
			q =>
				q !== p &&
				q.idx.length &&
				UNDER.trunk(q) &&
				q.key !== 'belt' &&
				!info.has(q) &&
				(q.trim ? q.seated && q.layer < p.layer : (q.layer ?? 0) < p.layer),
		);
	const table = L => outside(L, ax, 'trunk', m, lo, hi, 1, { win: 0.004, hull: 0.5, fall: 2.2, climb: 2.2 });
	const put = (p, S1, press) => {
		const { w, e } = info.get(p);
		const X = p.pos;
		for (let i = 0; i < p.n; i++) {
			if (w[i] <= 0) continue;
			const k = i * 3;
			const [t, a, r] = to(X[k], X[k + 1], X[k + 2]);
			let g = 0;
			for (const q of press) g = max(g, smooth(q.hw + 0.02, q.hw + 0.003, abs(t - q.at(a))));
			const d =
				(S1(t, a) +
					0.0012 +
					max(0, e[i] - p.ring.k) * (p.ring.soft ? lerp(0.88, 0.28, g) : lerp(1, p.ring.press || 1, g)) -
					r) *
				w[i];
			const o = out(a, 1);
			X[k] += o[0] * d;
			X[k + 2] += o[2] * d;
		}
	};
	const done = [];
	const top = [...belts, ...over].map(line);
	for (const p of soft) {
		put(p, table([...clothes(p), ...done]), top);
		done.push(p);
	}

	const base = table([...new Set([...W.flatMap(clothes), ...done])]);
	const added = [];
	const on = (t, a) =>
		base(t, a) + added.reduce((v, q) => v + q.th * smooth(q.hw + 0.012, q.hw + 0.002, abs(t - q.at(a))), 0);
	for (const q of belts) {
		const l = line(q);
		const X = q.pos;
		const seen = new Float32Array(NB).fill(9);
		for (let i = 0; i < q.n; i++) {
			const [t, a, r] = to(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
			if (abs(t - l.at(a)) < l.hw + 0.004) seen[bin(a)] = min(seen[bin(a)], r - on(t, a));
		}
		const need = Array.from(seen, v => (v < 9 ? clamp(0.0006 - v, -0.03, 0.03) : null));
		for (let b = 0; b < NB; b++)
			if (need[b] === null) {
				let v = 0;
				for (let k = 1; k < NB; k++) {
					v = need[(b + k) % NB] ?? need[(b - k + NB) % NB] ?? null;
					if (v !== null) break;
				}
				need[b] = v || 0;
			}
		const even = need.map((v, b) => max(v, (v * 2 + need[(b + 1) % NB] + need[(b + NB - 1) % NB]) / 4));
		for (let i = 0; i < q.n; i++) {
			const k = i * 3;
			const [, a] = to(X[k], X[k + 1], X[k + 2]);
			const f = ((((a / TAU) % 1) + 1) % 1) * NB;
			const b = floor(f) % NB;
			const d = lerp(even[b], even[(b + 1) % NB], f - floor(f));
			const o = out(a, 1);
			X[k] += o[0] * d;
			X[k + 2] += o[2] * d;
		}
		added.push({ ...l, th: 0.0055 });
	}
	const mean = l => {
		let v = 0;
		for (let b = 0; b < NB; b++) v += l.at((b / NB) * TAU);
		return v / NB;
	};
	for (const p of over) {
		if (!p.ring.cord) continue;
		for (const q of [...belts, ...over.filter(e => !e.ring.cord)]) {
			const A1 = line(q);
			const B1 = line(p);
			const dir = q.ring?.up || mean(B1) > mean(A1) + A1.hw * 0.8 ? 1 : -1;
			const gap = A1.hw + p.ring.cord;
			const raw = Array.from({ length: NB }, (_, b) => {
				const a = (b / NB) * TAU;
				const d = B1.at(a) - A1.at(a);
				return dir * d >= gap ? 0 : dir * gap - d;
			});
			const dy = raw.map((v, b) => {
				let t = 0;
				for (let k = -3; k <= 3; k++) t += raw[(b + k + NB) % NB];
				return t / 7;
			});
			if (!raw.some(v => abs(v) > 0.001) || raw.some(v => abs(v) > 0.075)) continue;
			const move = a => {
				const f = ((((a / TAU) % 1) + 1) % 1) * NB;
				const b = floor(f) % NB;
				return lerp(dy[b], dy[(b + 1) % NB], f - floor(f));
			};
			for (let i = 0; i < p.n; i++) {
				const k = i * 3;
				p.pos[k + 1] += move(to(p.pos[k], p.pos[k + 1], p.pos[k + 2])[1]);
			}
			for (const b of p.addBones || [])
				if (J[b.id]) J[b.id] = [J[b.id][0], J[b.id][1] + move(to(...J[b.id])[1]), J[b.id][2]];
		}
	}
	const solid = [];
	for (const [i, p] of over.entries()) {
		const low = p.ring.over ? over.slice(0, i).filter(q => !q.ring.cord) : [];
		const T2 = solid.length || low.length ? table([...new Set([...clothes(p), ...solid, ...low])]) : null;
		put(p, T2 ? (t, a) => max(on(t, a), T2(t, a)) : on, over.slice(i + 1).map(line));
		if (p.ring.real) {
			const e = info.get(p).e;
			const I = [];
			for (let k = 0; k < p.idx.length; k += 3)
				if (max(e[p.idx[k]], e[p.idx[k + 1]], e[p.idx[k + 2]]) < p.ring.real)
					I.push(p.idx[k], p.idx[k + 1], p.idx[k + 2]);
			solid.push({ ...p, idx: I });
		} else added.push({ ...line(p), th: p.ring.th || 0.005 });
	}
}
export function seat(p, list, J) {
	if (SEATED.has(list)) return;
	SEATED.add(list);
	const m = measure(list.find(bodyP).src);
	const ax = axes(J);
	const L = list.filter(q => q.trim && q.n).sort((a, b) => a.layer - b.layer);
	for (const q of list) if (q.kind === 'cloth') q.nor = q.nor.slice();
	for (const q of L)
		if (ax[q.reg]) {
			if (q.hug) hugWaist(q, list);
			if (
				q.key === 'apron' &&
				q.lap &&
				list.some(t => t.key === 'top' && t.kind === 'cloth' && t.idx.length && hangsOut(t, q))
			)
				q.room = (q.room || 0) + 0.004;
			if (q.split) shorten(q, list, J);
			if (q.flat) q.pre = q.pos.slice();
			if (q.before) q.before(q, J);
			seatOne(q, q.sees ? q.sees(list) : list, ax, m, J);
			if (q.after) q.after(q, list, J);
		}
	ringUp(list, ax, m, J);
	for (const q of L) {
		if (q.flat) hangFlat(q, list, J);
		if (q.tapes && q.reg !== 'tape') hang.tie(q, list, J);
		if (q.lap) lapSwap(q, J);
		if (q.press) sitPress(q, list, m, J);
		if (q.tuck) tuckUnder(q, list, ax);
	}
}

const seatLeg = (p, list, J) => {
	seat(p, list, J);
	underSkirt(p, list, J);
}; // what a long skirt hides is left out, so it cannot poke through

// parts everything is made of
class Kit extends Cloth {
	constructor(m) {
		super(m);
		this.bands = [];
	}
	mirror(from = 0, tf = 0) {
		const n = this.p.length;
		super.mirror(from, tf);
		for (let i = n; i < this.w.length; i++)
			if (this.w[i]) this.w[i] = this.w[i].map(([b, w]) => [b.replace(/^tails/, 'tailsR'), w]);
		return this;
	} // coat tails have joints of their own on each side
	wt(b, reg) {
		return (b.w ||= this.m.near(b[0], b[1], b[2], NEAR[reg]));
	}
} // skin weights, looked up once for each place on the body
const TV = [0, 0.14, 0.86, 1];
// A strap round a leg, an arm or the waist: real thickness, soft edges
function band(c, P, o) {
	const full = o.a0 === undefined;
	const nu = o.nu || 28;
	const w = o.w;
	const k = o.k ?? 0.0052;
	const r = o.r ?? 0;
	const nv = o.nv || 3;
	const B = [];
	const V = v => (nv === 3 ? TV[round(v * 3)] : v);
	const col = u => {
		const i = round(u * nu) % (full ? nu : 1e9);
		if (!B[i]) {
			const a = full ? (TAU * i) / nu : lerp(o.a0, o.a1, i / nu);
			const t = o.t + (o.tilt ? o.tilt(a) : 0);
			const b = (B[i] = P.at(a, t, 0));
			b.a = a;
			b.t = t;
		}
		return B[i];
	};
	c.sheet({
		nu,
		nv,
		wrap: full,
		inn: full ? 0 : 'all',
		solid: 1,
		th: o.th ?? 0.0038,
		sg: 0,
		r: (u, v) => (o.edge !== undefined && (v < 0.3 || v > 0.7) ? o.edge : r),
		ri: r,
		c: () => P.mid(o.t),
		w: (p, u) => c.wt(col(u), P.reg),
		P: (u, v) => {
			const b = col(u);
			const e = V(v);
			const f = o.fold ? o.fold(b.a, e) : v < 0.01 || v > 0.99 ? -0.0009 : 0;
			return based(P.at(b.a, b.t + (e - 0.5) * w, k + f), b);
		},
	});
	if (o.cinch !== 0) c.bands.push([[B[0], B[floor(nu / 3)], B[floor((nu * 2) / 3)]], w / 2]);
}
// Local measures on a surface: s metres round, y metres along, k off the skin
const spot = (c, P, a, t) => {
	const b = P.at(a, t, 0);
	const r0 = P.r(a, t) + 0.006;
	const w = c.wt(b, P.reg);
	return { map: (s, y, k) => P.at(a + s / r0, t + y, k), add: fn => c.add(fn, w, b) };
};
const outline = (u, W, Hh, e = 0.42) => [spow(sin(TAU * u), e) * W, spow(cos(TAU * u), e) * Hh];
// A flat plate with rounded corners and a soft edge
function slab(q, Z, o) {
	const {
		s = 0,
		y = 0,
		W,
		H: Hh,
		k0 = 0.004,
		k1 = 0.008,
		rot = 0,
		r = 0,
		e = 0.42,
		nu = 16,
		dome = 0,
		tip = 0,
	} = o;
	const bev = min(0.0016, (k1 - k0) * 0.5, W * 0.4, Hh * 0.4);
	const rows = [
		[0, k1],
		[1 - (bev * 1.6) / min(W, Hh), k1],
		[1, k1 - bev],
		[1, k0],
	];
	const cr = cos(rot);
	const sr = sin(rot);
	q.grid(
		(u, v) => {
			const [f, k] = rows[round(v * 3)];
			let [x, z] = outline(u, W * f, Hh * f, e);
			if (tip && x > 0) x += tip * (1 - abs(z) / Hh) * f;
			return Z.map(s + x * cr - z * sr, y + x * sr + z * cr, k + dome * (1 - f * f));
		},
		nu,
		3,
		{ raw: 1, soft: 1, col: R(r) },
	);
}
// An open frame, square or round in outline: buckles, rings, slides
function frameOf(q, Z, o) {
	const { s = 0, y = 0, W, H: Hh, k = 0.01, t = 0.0024, e = 0.38, r = 5, nu = 18, nv = 6 } = o;
	q.grid(
		(u, v) => {
			const b = TAU * v;
			const [x, z] = outline(u, W + t * cos(b), Hh + t * cos(b), e);
			return Z.map(s + x, y + z, k + t * 0.85 * sin(b));
		},
		nu,
		nv,
		{ raw: 1, soft: 1, col: R(r) },
	);
}
const barOf = (q, Z, o) => {
	const { s0, s1, y0 = 0, y1 = y0, k = 0.012, k1 = k, t = 0.002, r = 5 } = o;
	const d = norm([s1 - s0, y1 - y0, 0]);
	q.grid(
		(u, v) => {
			const b = TAU * u;
			const j = round(v * 3);
			const f = j > 1 ? 1 : 0;
			const g = j % 3 ? 1 : 0.01;
			const x = lerp(s0, s1, f);
			const y = lerp(y0, y1, f);
			return Z.map(x - d[1] * cos(b) * t * g, y + d[0] * cos(b) * t * g, lerp(k, k1, f) + sin(b) * t * g);
		},
		7,
		3,
		{ raw: 1, soft: 1, col: R(r) },
	);
};
const stud = (q, Z, s, y, k, rr = 0.004, r = 5, hi = 0.0022) =>
	q.grid(
		(u, v) => {
			const [f, h] = [
				[0, 1],
				[0.62, 0.82],
				[1, 0.2],
				[1, -0.8],
			][round(v * 3)];
			return Z.map(s + rr * f * sin(TAU * u), y + rr * f * cos(TAU * u), k + hi * h);
		},
		10,
		3,
		{ raw: 1, soft: 1, col: R(r) },
	);
// The strap's own buckle: frame, prong, keeper loop and the loose end that comes out past it
function buckleOn(c, P, a, t, w, o = {}) {
	const L = o.lite;
	const Z0 = spot(c, P, a, t);
	const d = o.flip ? -1 : 1;
	const Z = { map: (s, y, k) => Z0.map(s * d, y, k) };
	const h = w / 2;
	const k = o.k ?? 0.0052;
	const W = max(0.0125, w * 0.52);
	const r = o.r ?? 0;
	Z0.add(q => {
		slab(q, Z, {
			s: 0.026,
			y: -0.001,
			W: 0.028,
			H: h * 0.9,
			k0: k - 0.002,
			k1: k + 0.0036,
			r,
			e: 0.3,
			tip: 0.007,
			nu: L ? 10 : 16,
		});
		frameOf(q, Z, { W, H: h + 0.0042, k: k + 0.0052, nu: L ? 14 : 18, nv: L ? 5 : 6 });
		barOf(q, Z, { s0: -W, s1: W + 0.0012, k: k + 0.0062, k1: k + 0.0078, t: 0.0017 });
		slab(q, Z, {
			s: W + 0.014,
			W: 0.0036,
			H: h + 0.0026,
			k0: k,
			k1: k + 0.0062,
			r: o.kr ?? r,
			e: 0.3,
			nu: L ? 8 : 12,
		});
		if (!L)
			for (const e of [0.0265, 0.0355]) stud(q, Z, e + W * 0.55, -0.0008, k + 0.0037, 0.0017, 5, 0.0006);
	});
}
// A quick-release clip: two halves with a waist between them
function clipOn(c, P, a, t, w, o = {}) {
	const Z = spot(c, P, a, t);
	const h = w / 2;
	const k = o.k ?? 0.0052;
	const r = o.r ?? 5;
	const r2 = o.r2 ?? 6;
	Z.add(q => {
		slab(q, Z, { s: -0.01, W: 0.0095, H: h + 0.0036, k0: k - 0.001, k1: k + 0.0074, r });
		slab(q, Z, { s: 0.0105, W: 0.0078, H: h + 0.0016, k0: k - 0.001, k1: k + 0.0062, r: r2 });
		slab(q, Z, { s: 0.0005, W: 0.005, H: h * 0.55, k0: k, k1: k + 0.0056, r: r2, e: 0.5, nu: 12 });
	});
}
// A pouch: rounded body, a flap wrapped over the top, a tab and a snap
function pouchOn(Z, o) {
	const { s = 0, y = 0, W, H: Hh, D, k = 0.006, r = 3, rf = 0, re = 6 } = o;
	Z.add(q => {
		const box = (yc, w, h, d, z0, col) =>
			q.grid(
				(u, v) => {
					const [f, z] = [
						[0, 1],
						[0.8, 1],
						[0.95, 0.93],
						[1, 0.8],
						[1, 0.12],
						[0.94, 0],
					][round(v * 5)];
					const [x, b] = outline(u, w * f, h * f, 0.36);
					return Z.map(s + x, y + yc + b, z0 + d * z);
				},
				16,
				5,
				{ raw: 1, soft: 1, col: R(col) },
			);
		box(-Hh * 0.06, W, Hh * 0.94, D, k, r);
		box(Hh * 0.42, W + 0.0028, Hh * 0.6, D + 0.0036, k - 0.001, rf);
		slab(q, Z, {
			s,
			y: y - Hh * 0.14,
			W: max(0.006, W * 0.24),
			H: Hh * 0.3,
			k0: k + D * 0.7,
			k1: k + D + 0.0062,
			r: re,
			nu: 12,
		});
		stud(q, Z, s, y - Hh * 0.28, k + D + 0.0062, 0.0042, 5, 0.0024);
	});
}
const snug = (c, hw) => {
	c.bands = c.bands.map(([b, h]) => [b, max(h, hw)]);
};
const finish = (c, key, reg, layer, o = {}, more = {}) => {
	const sd = sideOf(o);
	if (sd) c.keep(sd);
	if (more.press) {
		const h = sitJoints(more.press);
		more = {
			...more,
			addBones: [
				...(more.addBones || []).map(b =>
					more.ribbon && b.parent === H('C_Hips') ? { ...b, parent: 'sit_' + more.press + 'C' } : b,
				),
				...h.addBones,
			],
			springs: [...(more.springs || []), ...h.springs],
		};
	}
	const p = c.prim(
		key,
		{ layer, cover: null, trim: 1, reg, settle: reg === 'leg' ? seatLeg : seat, ...more },
		NEAR[reg],
	);
	if (c.bands.length) p.squeeze = c.bands;
	return p;
};
// Height on the thigh from a -1..1 slider, kept clear of the crotch and the knee
const thighY = (m, v, d) => lerp(m.kn[1], m.crotch, clamp(d + v * 0.28, 0.26, 0.88));

// straps
const thighStrap =
	(n, d) =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = LEGAT(m);
		const w = 0.026 * (1 + S(o, 'width') * 0.38);
		const N = clamp(round(o.count || n), 1, 3);
		const t = thighY(m, S(o, 'height'), d);
		const tilt = a => -0.007 * sin(a);
		c.half(c => {
			for (let i = 0; i < N; i++) {
				const y = t + ((N - 1) / 2 - i) * (w + 0.02);
				band(c, P, { t: y, w, tilt, nu: N > 1 ? 24 : 28, edge: o.edge ? 6 : undefined });
				(o.clip ? clipOn : buckleOn)(c, P, 0.42, y + tilt(0.42), w);
			}
		});
		return finish(c, 'straps', 'leg', TIER.leg, o, { win: w * 0.5, hull: 1, gap: 0.012 });
	};
// A domed plate with rounded corners, centred at angle a0 and place y0
function shell(c, P, a0, y0, W, Hs, k0, dome, r, re, nu, nv, th) {
	const G = [];
	const id = (u, v) => round(u * nu) * 99 + round(v * nv);
	c.sheet({
		nu,
		nv,
		inn: 'all',
		solid: 1,
		th,
		sg: 0,
		ri: 2,
		r: (u, v) => (u < 1 / nu || u > 1 - 1 / nu || v < 1 / nv || v > 1 - 1 / nv ? re : r),
		c: () => P.mid(y0),
		w: (p, u, v) => {
			const b = G[id(u, v)];
			return (b.w ||= c.m.near(b[0], b[1], b[2], { ...NEAR[P.reg], s: 0.036 }));
		},
		P: (u, v) => {
			const x = u * 2 - 1;
			const y = v * 2 - 1;
			const X = x * sqrt(1 - y * y * 0.42);
			const Y = y * sqrt(1 - x * x * 0.42);
			const q = 1 - max(abs(x), abs(y)) ** 4;
			const b = (G[id(u, v)] ||= P.at(a0 + X * W, y0 + Y * Hs, 0));
			return based(P.at(a0 + X * W, y0 + Y * Hs, k0 + (dome * (1 - (X * X + Y * Y) * 0.62) + 0.0045) * q), b);
		},
	});
}
// A hard shell over the knee with a raised plate, held by two straps behind it
const kneePads = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const z = 1 + S(o, 'size') * 0.22;
	const y0 = m.kn[1] + 0.01;
	c.half(c => {
		for (const e of [0.05, -0.046]) band(c, P, { t: y0 + e * z, w: 0.017, k: 0.0044, r: 3, nu: 22 });
		shell(c, P, 0, y0, 1.16, 0.07 * z, 0.0075, 0.012, 0, 6, 12, 10, 0.006);
		shell(c, P, 0, y0, 0.65, 0.039 * z, 0.0245, 0.005, 4, 6, 6, 6, 0.005);
		const Z = spot(c, P, 0, y0);
		Z.add(q => {
			for (const sd of [1, -1]) stud(q, Z, sd * 0.05, 0, 0.0165, 0.004);
		});
	});
	snug(c, 0.04 * z);
	return finish(c, 'pads', 'leg', TIER.leg + 0.1, o, { win: 0.012, gap: 0.012 });
};

// A closed holster on the outside of the thigh, held by two straps and a drop strap from the belt
const holster = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const z = 1 + S(o, 'size') * 0.25;
	const w = 0.022;
	const t = thighY(m, S(o, 'height'), 0.62);
	const a = 1.36;
	const y0 = t + 0.06 * z;
	const y1 = min(m.crotch + 0.04, t + 0.15);
	const G = [];
	c.half(c => {
		for (const e of [0.03, -0.034]) {
			band(c, P, { t: t + e * z, w, nu: 22 });
			buckleOn(c, P, 0.1, t + e * z, w, { lite: 1 });
		}
		const Z = spot(c, P, a, t);
		Z.add(q => {
			const box = (yt, yb, w0, w1, d, r) =>
				q.grid(
					(u, v) => {
						const [f, h] = [
							[0, 1],
							[0.82, 1],
							[0.96, 0.9],
							[1, 0.72],
							[1, 0.05],
						][round(v * 4)];
						const [x, y] = outline(u, f, f, 0.4);
						const g = (y + 1) / 2;
						return Z.map(x * lerp(w1, w0, g) - 0.01 * (1 - g), lerp(yb, yt, g) * z, 0.009 + d * h);
					},
					18,
					4,
					{ raw: 1, soft: 1, col: R(r) },
				);
			box(0.058, -0.092, 0.034 * z, 0.021 * z, 0.021, 0);
			box(0.07, 0.018, 0.037 * z, 0.035 * z, 0.0245, 3);
			slab(q, Z, { s: 0.002, y: 0.012 * z, W: 0.007, H: 0.026 * z, k0: 0.026, k1: 0.0365, r: 6 });
			stud(q, Z, 0.002, 0, 0.0365, 0.0044);
			slab(q, Z, { s: -0.012, y: -0.066 * z, W: 0.017 * z, H: 0.0045, k0: 0.026, k1: 0.0325, r: 6, nu: 12 });
		});
		c.sheet({
			nu: 7,
			nv: 3,
			inn: 0,
			solid: 1,
			th: 0.0036,
			sg: 0,
			r: 0,
			ri: 0,
			c: () => P.mid(t),
			w: (p, u) => c.wt(G[round(u * 7)], 'leg'),
			P: (u, v) => {
				const y = lerp(y0, y1, u);
				const b = (G[round(u * 7)] ||= P.at(a, y, 0));
				return based(P.at(a + ((TV[round(v * 3)] - 0.5) * 0.024) / (P.r(a, y) + 0.01), y, 0.0085), b);
			},
		});
	});
	return finish(c, 'straps', 'leg', TIER.leg, o, { win: 0.013, hull: 1, gap: 0.012, high: 1 });
};
const thighPouch = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const z = 1 + S(o, 'size') * 0.25;
	const w = 0.024 * (1 + S(o, 'width') * 0.3);
	const t = thighY(m, S(o, 'height'), 0.62);
	c.half(c => {
		band(c, P, { t, w });
		buckleOn(c, P, -0.05, t, w);
		pouchOn(spot(c, P, 1.38, t), { y: -0.008 * z, W: 0.036 * z, H: 0.046 * z, D: 0.026 * z, k: 0.0085 });
	});
	return finish(c, 'straps', 'leg', TIER.leg, o, { win: 0.013, hull: 1, gap: 0.012 });
};
// Two straps that drop from the belt line to a band round the thigh, over whatever is worn on the legs
const dropStraps = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const d = new Kit(m);
	const P = LEGAT(m);
	const T = TRUNK(m);
	const w = 0.024 * (1 + S(o, 'width') * 0.3);
	const t = thighY(m, S(o, 'height'), 0.58);
	const y0 = t + w / 2 + 0.012;
	const y1 = m.waist - 0.012;
	const nu = 14;
	c.half(c => {
		band(c, P, { t, w });
		c.bands[0][1] += 0.022;
		for (const a of [0.3, 1.45]) {
			const Z = spot(c, P, a, t);
			Z.add(q => {
				frameOf(q, Z, { W: 0.01, H: 0.01, y: w / 2 + 0.01, k: 0.01, t: 0.002, nu: 16 });
				slab(q, Z, { W: 0.0062, H: w / 2 + 0.006, y: 0.004, k0: 0.006, k1: 0.0102, r: 6, nu: 12 });
			});
		}
	});
	d.half(d => {
		for (const a of [0.3, 1.45]) {
			const C = [];
			const at = i => {
				if (!C[i]) {
					const y = lerp(y0, y1, i / nu);
					const k = smooth(m.crotch - 0.02, m.crotch + 0.07, y);
					const L = P.at(a, min(y, m.crotch - 0.004), 0);
					const al = lerp(atan2(L[0], L[2] - T.mid(y)[2]), a < 1 ? 0.62 : 1.42, k);
					const B = T.at(al, y, 0);
					const b = (C[i] = [lerp(L[0], B[0], k), y, lerp(L[2], B[2], k)]);
					b.al = al;
					b.w = m.near(b[0], b[1], b[2], { no: /Hand|Arm|Foot/, s: 0.024 });
				}
				return C[i];
			};
			const put = (b, s, y, k) => [
				b[0] + sin(b.al) * k + cos(b.al) * s,
				b[1] + y,
				b[2] + cos(b.al) * k - sin(b.al) * s,
			];
			d.sheet({
				nu,
				nv: 3,
				inn: 0,
				solid: 1,
				th: 0.0034,
				sg: 0,
				r: 0,
				ri: 0,
				c: () => [0, y0, 0],
				w: (p, u) => at(round(u * nu)).w,
				P: (u, v) => {
					const b = at(round(u * nu));
					return based(put(b, (TV[round(v * 3)] - 0.5) * 0.016, 0, 0.0058), b);
				},
			});
			const B = at(nu - 5);
			d.add(
				q =>
					frameOf(
						q,
						{ map: (s, y, k) => put(B, s, y, k) },
						{ W: 0.01, H: 0.0075, k: 0.0098, t: 0.0018, nu: 14 },
					),
				B.w,
				B,
			);
		}
	});
	return [
		finish(c, 'straps', 'leg', TIER.leg, o, { win: 0.013, hull: 1, gap: 0.012 }),
		finish(d, 'straps', 'leg', TIER.leg + 0.05, o, { win: 0.006, high: 1, tuck: 1 }),
	];
};
const shinStraps = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const w = 0.02 * (1 + S(o, 'width') * 0.35);
	const N = clamp(round(o.count || 3), 1, 4);
	const mid = lerp(m.an[1], m.kn[1], 0.56 + S(o, 'height') * 0.12);
	c.half(c => {
		for (let i = 0; i < N; i++) {
			const t = clamp(mid + ((N - 1) / 2 - i) * 0.062, m.an[1] + 0.075, m.kn[1] - 0.035);
			band(c, P, { t, w, nu: 20, edge: o.edge ? 6 : undefined });
			buckleOn(c, P, 0.85, t, w, { lite: 1 });
		}
	});
	return finish(c, 'straps', 'leg', TIER.leg, o, { win: 0.004, hull: 1, gap: 0.008 });
};

// arms
const armX = (m, f) => lerp(m.sh[0], m.wr[0], f);
const armBand = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const w = 0.056 * (1 + S(o, 'width') * 0.4);
	c.half(c =>
		band(c, ARMAT(m), {
			t: armX(m, clamp(0.29 + S(o, 'height') * 0.1, 0.2, 0.42)),
			w,
			nu: 26,
			nv: 5,
			th: 0.003,
			edge: 6,
			fold: (a, e) => 0.001 * sin(a * 3 + e * 8),
		}),
	);
	return finish(c, 'straps', 'arm', TIER.arm, o, { win: w * 0.5, hull: 1, gap: 0.009 });
};
const armStrap = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = ARMAT(m);
	const w = 0.022 * (1 + S(o, 'width') * 0.4);
	const N = clamp(round(o.count || 1), 1, 3);
	const x = armX(m, clamp(0.3 + S(o, 'height') * 0.1, 0.2, 0.42));
	c.half(c => {
		for (let i = 0; i < N; i++) {
			const t = x + (i - (N - 1) / 2) * (w + 0.016);
			band(c, P, { t, w, nu: 24, edge: o.edge ? 6 : undefined });
			buckleOn(c, P, 0.55, t, w);
		}
	});
	return finish(c, 'straps', 'arm', TIER.arm, o, { win: w * 0.5, hull: 1, gap: 0.009 });
};
const cuffs =
	spikes =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const P = ARMAT(m);
		const w = (spikes ? 0.036 : 0.042) * (1 + S(o, 'width') * 0.4);
		const t = armX(m, clamp(0.9 + S(o, 'height') * 0.07, 0.7, 0.95)) - w * 0.2;
		c.half(c => {
			band(c, P, { t, w, nu: 26, k: 0.0068, th: 0.005, edge: spikes ? undefined : 6 });
			if (spikes)
				for (let i = 0; i < 7; i++) {
					const Z = spot(c, P, (i / 7) * TAU, t);
					Z.add(q =>
						q.grid(
							(u, v) => {
								const [f, k] = [
									[0, 0.02],
									[0.1, 0.0195],
									[1, 0.0068],
								][round(v * 2)];
								return Z.map(0.0052 * f * sin(TAU * u), 0.0052 * f * cos(TAU * u), k);
							},
							10,
							2,
							{ raw: 1, soft: 1, col: R(5) },
						),
					);
				}
			else {
				const Z = spot(c, P, 0.5, t);
				Z.add(q => {
					slab(q, Z, { s: 0.012, W: 0.017, H: w * 0.26, k0: 0.006, k1: 0.0112, r: 6, tip: 0.004 });
					stud(q, Z, 0.004, 0, 0.0112, 0.004);
				});
			}
		});
		return finish(c, 'straps', 'arm', TIER.arm, o, { win: w * 0.5, hull: 1, gap: 0.009 });
	};
// A wound bandage with a loose end. at: arm | thigh | shin
const bandage = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const arm = !o.at || o.at === 'arm';
	const P = arm ? ARMAT(m) : LEGAT(m);
	const h = S(o, 'height');
	const mid = arm
		? armX(m, 0.74 + h * 0.08)
		: o.at === 'thigh'
			? thighY(m, h, 0.58)
			: lerp(m.an[1], m.kn[1], 0.55 + h * 0.1);
	const len = (arm ? 0.11 : 0.1) * (1 + S(o, 'width') * 0.45);
	const wd = 0.024;
	const turns = max(2, round(len / 0.0165));
	const nu = turns * 20;
	c.half(c => {
		const B = [];
		const col = i => {
			if (!B[i]) {
				const u = i / nu;
				const a = u * turns * TAU;
				const t = mid + (u - 0.5) * (len - wd);
				B[i] = P.at(a, t, 0);
				B[i].a = a;
				B[i].t = t;
			}
			return B[i];
		};
		c.sheet({
			nu,
			nv: 2,
			inn: 0,
			solid: 1,
			th: 0.0022,
			sg: 1,
			c: null,
			r: u => (floor(u * turns) % 2 ? 7 : 0),
			ri: 0,
			w: (p, u) => c.wt(col(round(u * nu)), P.reg),
			P: (u, v) => {
				const b = col(round(u * nu));
				return based(P.at(b.a, b.t + (v - 0.5) * wd, 0.0048 + 0.0026 * (1 - v)), b);
			},
		});
		const Z = spot(c, P, 1.0, mid + len * 0.2);
		Z.add(q => {
			slab(q, Z, {
				s: 0.01,
				y: -0.014,
				W: 0.022,
				H: 0.007,
				k0: 0.006,
				k1: 0.0092,
				rot: -0.75,
				e: 0.25,
				nu: 12,
			});
			slab(q, Z, { s: 0.002, y: 0.004, W: 0.009, H: 0.008, k0: 0.006, k1: 0.0118, rot: 0.3, e: 0.6, nu: 12 });
		});
	});
	return finish(c, 'straps', arm ? 'arm' : 'leg', (arm ? TIER.arm : TIER.leg) - 0.1, o, {
		win: 0.012,
		hull: 1,
	});
};

// waist layers
const TIGHT = new WeakMap();
const onLegs = () => {
	const l = ctx.list;
	if (!l) return false;
	let v = TIGHT.get(l);
	if (v?.n !== l.length)
		TIGHT.set(
			l,
			(v = {
				n: l.length,
				on:
					l.some(q => q.key === 'legs' && !q.skirt && !q.addBones?.length) &&
					!l.some(q => /^(top|outer)$/.test(q.key) && q.addBones?.length),
			}),
		);
	return v.on;
};
const hides = (m, inside) => {
	const f = (x, y, z, skin) =>
		skin !== false || (y < m.crotch + 0.07 && onLegs()) || (abs(x) > m.ax && y > m.sh[1] - 0.17)
			? -1
			: inside(atan2(x, z - m.trunk.c(y)[1]), y);
	return { cover: f, hide: f };
};
const within = (a, y, a0, a1, lo, hi, split = 0.045, first = 0.045) =>
	min((a - a0) * 0.13 - first, (a1 - a) * 0.13 - split, y - lo - 0.02, hi - y - 0.012);
const turn1 = a => (a + TAU) % TAU;

const folds = (a0, a1, n, w, wild = 1, rim = 0.045) => {
	const A = [
		[a0, 0, 0, 0],
		[a0 + rim, 0, 0, 0],
	];
	const b0 = a0 + rim;
	const step = (a1 - a0 - rim * 2) / n;
	for (let i = 0; i < n; i++) {
		const c = b0 + step * (i + 0.5 + wild * 0.16 * sin(i * 2.4 + 1));
		const h = w * (1 + wild * 0.25 * sin(i * 1.7));
		const d = 1 - wild * 0.3 * (i % 2);
		if (wild && i) A.push([(A[A.length - 2][0] + c) / 2, 0, 0, 0]);
		A.push([c, -h, 0, 1], [c, 0, d, 0], [c, h, 0, 0]);
	}
	A.push([a1 - rim, 0, 0, 0], [a1, 0, 0, 0]);
	return A;
};
const foldAt = (F, i, q) => [F[i][0] + F[i][1] * lerp(0.12, 1, q), F[i][2]];
const painted = (F, u) => F[floor(u * (F.length - 1))][3];
const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const mir = n => n.replace(/_(L|R)_/, (q, e) => (e === 'L' ? '_R_' : '_L_')).replace(/^tails/, 'tailsR');
const waistY = m => m.waist - 0.01;
const swing = (m, key, P, o) =>
	sway(m, key, { n: 2, free: 0.55, mid: 0.06, ...o, rad: (a, y) => P.at(a, y, 0.02) });
// A cloth tube along a path over the trunk. path(v) -> { a, t, k, w half width, d half depth }
function sleeve(c, P, path, o) {
	const nv = o.nv;
	const nu = 10;
	const Q = Array.from({ length: nv + 1 }, (_, j) => {
		const q = path(j / nv);
		return { ...q, b: P.at(q.a, q.t, 0), p: P.at(q.a, q.t, q.k), n: [sin(q.a), 0, cos(q.a)] };
	});
	Q.forEach((q, j) => {
		const d = norm(sub(Q[min(nv, j + 1)].p, Q[max(0, j - 1)].p));
		q.s = norm(cross(q.n, d));
		q.n = norm(cross(d, q.s));
	});
	const f0 = 0.1;
	c.sheet({
		nu,
		nv,
		wrap: 1,
		inn: o.open ? 3 : 0,
		th: 0.0035,
		bot: !!o.open,
		top: false,
		sg: 0,
		r: o.r || 0,
		ri: 2,
		c: v => Q[round(v * nv)].p,
		w: o.w ? p => o.w(p) : (p, u, v) => c.wt(Q[round(v * nv)].b, P.reg),
		P: (u, v) => {
			const q = Q[round(v * nv)];
			const a = TAU * u;
			const f = 1 + f0 * sin(v * 23 + a * 2 + o.ph) + f0 * 0.6 * sin(v * 11 - a * 3);
			return based(add(add(q.p, q.s, spow(cos(a), 0.8) * q.w * f), q.n, spow(sin(a), 0.8) * q.d * f), q.b);
		},
	});
}
// A cloth knot in local measures: a soft lump with one turn of cloth across it
const knot = (q, Z, W, Hh, k, d) => {
	q.grid(
		(u, v) => {
			const e = PI * (v - 0.5);
			const a = TAU * u;
			const f = 1 + 0.07 * sin(a * 3 + v * 9);
			return Z.map(W * spow(cos(e), 0.72) * sin(a) * f, Hh * sin(e), k + d * spow(cos(e), 0.72) * cos(a) * f);
		},
		14,
		8,
		{ raw: 1, soft: 1, col: R(0) },
	);
	q.grid(
		(u, v) => {
			const e = TAU * u;
			const f = v * 2 - 1;
			return Z.map(
				0.0085 * f + 0.004 * sin(e),
				(Hh + 0.0026) * sin(e),
				k + (d + 0.003) * cos(e) + 0.0018 * (1 - f * f),
			);
		},
		14,
		4,
		{ raw: 1, soft: 1, open: 1, col: R(0) },
	);
};

const tied = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const at = P.at;
	const y0 = waistY(m) + 0.012 + S(o, 'height') * 0.035;
	const y1 = lerp(m.crotch + 0.02, m.kn[1], 0.62 + S(o, 'len') * 0.3);
	const a0 = 0.98 - S(o, 'size') * 0.16;
	const full = 1 + S(o, 'size') * 0.5;
	const bones = [];
	const springs = [];
	const hold = h => {
		bones.push(...h.more.addBones);
		springs.push(...h.more.springs);
		return h;
	};
	const sw = hold(
		sway(m, 'tiedback', {
			n: 9,
			y1,
			a0,
			a1: TAU - a0,
			free: 0.5,
			mid: 0.21,
			rad: (a, y) => at(a, y, 0.02 + 0.03 * smooth(y0, y1, y)),
		}),
	);
	const hem = a => y1 + 0.02 * smooth(1.6, a0, abs(wrapA(a)));
	const rib = 0.04;
	const FO = folds(a0, TAU - a0, 6, 0.08, 1, 0.055);
	const nu = FO.length - 1;
	const nv = 11;
	c.sheet({
		nu,
		nv,
		pat: 0.84,
		inn: 'all',
		th: 0.0042,
		sg: 0,
		ri: 2,
		r: (u, v) => (v < 2 / nv ? 6 : u < 1 / nu || u > 1 - 1 / nu ? 5 : painted(FO, u) && v < 0.78 ? 7 : 0),
		c: v => P.mid(lerp(y1, y0, v)),
		w: p => sw.w(p),
		P: (u, v) => {
			const j = round(v * nv);
			const [a, fo] = foldAt(FO, round(u * nu), smooth(1, 0.15, v));
			const t = j <= 2 ? hem(a) + (rib * j) / 2 : lerp(hem(a) + rib, y0 + 0.01, (j - 2) / (nv - 2));
			const dn = smooth(y0, y1, t);
			const k =
				0.0052 +
				full * 0.004 * dn ** 0.8 * (j <= 1 ? 0.8 : 1) +
				(0.0014 * sin(a * 2.3 + t * 17) - 0.0052 * fo * smooth(-0.25, 0.55, dn)) *
					(j <= 1 ? 0.35 : 1) *
					full +
				0.004 * (1 - dn);
			return based(at(a, t, k), at(a, t, 0));
		},
	});
	{
		const A0 = a0 - 0.05;
		const nu = 30;
		const B = [];
		c.sheet({
			nu,
			nv: 8,
			inn: 0,
			top: false,
			bot: false,
			sg: 1,
			c: null,
			r: (u, v) => (v > 0.18 && v < 0.52 ? 6 : 0),
			w: (p, u) => c.wt(B[round(u * nu)], 'trunk'),
			P: (u, v) => {
				const a = lerp(A0, TAU - A0, u);
				const e = TAU * v;
				const bk = 0.5 - 0.5 * cos(a);
				const f = 1 + 0.13 * sin(a * 7 + e) + 0.08 * sin(a * 11 - e * 2 + 1);
				const en = lerp(0.7, 1, smooth(0, 0.05, u) * smooth(1, 0.95, u));
				const b = (B[round(u * nu)] ||= at(a, y0, 0));
				return based(
					at(
						a,
						y0 + 0.003 + (0.015 + 0.0035 * bk) * f * sin(e) * en,
						0.0115 + (0.0095 + 0.002 * bk) * f * cos(e),
					),
					b,
				);
			},
		});
	}
	const yK = y0 - 0.012;
	for (const sd of [1, -1])
		sleeve(
			c,
			P,
			v => ({
				a: sd * lerp(0.05, a0 + 0.28, v),
				t: lerp(yK, y0 + 0.002, smooth(0, 0.8, v)) + sd * 0.003 * (1 - v),
				k: 0.0165 - 0.002 * v,
				w: lerp(0.0135, 0.0215, smooth(0, 0.4, v)),
				d: lerp(0.0095, 0.012, smooth(0, 0.4, v)),
			}),
			{ nv: 12, ph: sd },
		);
	for (const sd of [1, -1]) {
		const L = (sd > 0 ? 0.205 : 0.17) * (1 + S(o, 'len') * 0.25);
		const A1 = sd * 0.4;
		const h = hold(
			swing(m, 'tied' + (sd > 0 ? 'a' : 'b'), P, { y0: yK - 0.03, y1: yK - L, a0: A1 - 0.22, a1: A1 + 0.22 }),
		);
		sleeve(
			c,
			P,
			v => {
				const t = 1 - v;
				const cf = v < 0.16 ? 1 : 0;
				return {
					a: sd * lerp(0.06, 0.46, smooth(0, 0.9, t)),
					t: yK - L * t,
					k: 0.022 + 0.01 * sin(t * PI) + 0.006 * t,
					w: lerp(0.0125, 0.027, smooth(0, 0.45, t)) * (cf ? 0.82 : 1),
					d: lerp(0.0095, 0.0105, t) * (cf ? 0.85 : 1),
				};
			},
			{ nv: 14, open: 1, r: (u, v) => (v < 2 / 14 ? 6 : 0), w: h.w, ph: sd * 2 },
		);
	}
	const Z = spot(c, P, 0, yK);
	Z.add(q => knot(q, Z, 0.0235, 0.0205, 0.024, 0.015));
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist,
		{},
		{
			win: 0.003,
			hull: 1,
			fall: 0.1,
			climb: 1.6,
			straight: 1,
			press: 'tied',
			loose: 1,
			ring: { k: 0.002, soft: 1, back: 1 },
			cinch: [y0, 0.012],
			addBones: bones,
			springs,
			...hides(m, (a, y) => within(turn1(a), y, a0, TAU - a0, hem(turn1(a)), y0)),
		},
	);
};
// A skirt panel open at the front, on its own belt. pleat: 1 for pleats
const halfSkirt = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const y0 = waistY(m) + S(o, 'height') * 0.03;
	const y1 = m.crotch - (m.crotch - m.an[1]) * clamp(0.3 + S(o, 'len') * 0.26, 0.06, 0.8);
	const op = clamp(0.52 + S(o, 'open') * 0.42, 0.1, 1.2);
	const fl = 0.03 * (1 + S(o, 'size') * 1.2);
	const pl = o.pleat;
	const sw = sway(m, 'half', {
		n: 11,
		y1,
		a0: op,
		a1: TAU - op,
		free: 0.45,
		mid: 0.18,
		rad: (a, y) => P.at(a, y, 0.012 + fl * smooth(y0, y1, y)),
	});
	const FO = pl ? folds(op, TAU - op, 15, 0.055, 0) : folds(op, TAU - op, 7, 0.075);
	const nu = FO.length - 1;
	const nv = 10;
	const w = 0.03;
	const hem = a => y1 + (m.crotch - y1) * 0.34 * smooth(op + 0.85, op, abs(wrapA(a))) ** 1.3;
	c.sheet({
		nu,
		nv,
		pat: 0.84,
		inn: 'all',
		th: 0.004,
		sg: 0,
		ri: 2,
		r: (u, v) =>
			v < 1 / nv || u < 1 / nu || u > 1 - 1 / nu ? 6 : painted(FO, u) && (pl || v < 0.72) ? 7 : 0,
		c: v => P.mid(lerp(y1, y0, v)),
		w: p => sw.w(p),
		P: (u, v) => {
			const j = round(v * nv);
			const [a, fo] = foldAt(FO, round(u * nu), pl ? 1 : smooth(1, 0.1, v));
			const t = lerp(hem(a), y0, j === 1 ? 0.045 : v);
			const q = 1 - v;
			const z = pl ? -0.017 * fo : 0.004 * sin(a * 2.6 + 1) - 0.012 * fo;
			return based(P.at(a, t, 0.0105 + (fl + 0.004) * q ** 0.85 + z * smooth(-0.1, 0.6, q)), P.at(a, t, 0));
		},
	});
	band(c, P, { t: y0, w, k: 0.0098, th: 0.0045, r: 2, nu: 44, cinch: 0 });
	buckleOn(c, P, 0, y0, w, { k: 0.0098, r: 2 });
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist,
		{},
		{
			win: 0.01,
			hull: 1,
			fall: 0.2,
			press: 'half',
			deep: 0.06,
			loose: 1,
			ring: { k: 0.006, soft: 1, back: 1 },
			cinch: [y0, w / 2],
			...hides(m, (a, y) => within(turn1(a), y, op, TAU - op, hem(turn1(a)), y0)),
			...sw.more,
		},
	);
};
// A soft folded sash, knotted on one hip, its two ends hanging
const sash = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = o.side === 'right' ? -1 : 1;
	const y0 = m.waist + 0.012 + S(o, 'height') * 0.035;
	const wd = 1 + S(o, 'width') * 0.3;
	const w = 0.066 * wd;
	const aK = sd * 0.8;
	const bones = [];
	const springs = [];
	const tilt = a => 0.004 - 0.014 * cos(a - aK);
	band(c, P, {
		t: y0,
		w,
		tilt,
		k: 0.0085,
		th: 0.004,
		nu: 44,
		nv: 8,
		cinch: 0,
		fold: (a, e) => {
			const f = 0.5 + 0.5 * cos(a - aK);
			return (
				0.007 * abs(sin((e * 3 + 0.1 * sin(a * 2 + 1)) * PI)) ** 0.7 * lerp(1, 0.8, f) -
				0.0034 +
				0.0014 * sin(a * 9 + e * 5) * f
			);
		},
	});
	const yK = y0 + tilt(aK);
	for (const [da, len, i] of [
		[0.13, 0.3, 1],
		[-0.17, 0.235, 0],
	]) {
		const L = len * (1 + S(o, 'len') * 0.5);
		const a1 = aK + da * sd;
		const y1 = yK - L;
		const nv = 14;
		const h = swing(m, 'sash' + i, P, { y0: yK - 0.035, y1, a0: a1 - 0.22, a1: a1 + 0.22, free: 0.6 });
		bones.push(...h.more.addBones);
		springs.push(...h.more.springs);
		c.sheet({
			nu: 6,
			nv,
			inn: 'all',
			solid: 1,
			th: 0.0034,
			sg: 0,
			ri: 0,
			r: (u, v) => (v < 1 / nv ? 6 : v > 2 / nv && v < 3 / nv ? 4 : 0),
			c: v => P.mid(lerp(y1, yK, v)),
			w: p => h.w(p),
			P: (u, v) => {
				const e = u * 2 - 1;
				const q = 1 - v;
				const t = yK - 0.004 - L * q - 0.022 * e * (i ? 1 : -1) * sd * smooth(0.6, 1, q);
				const a =
					lerp(aK, a1, smooth(0, 0.6, q)) +
					(e * lerp(0.0095, 0.037, smooth(0, 0.75, q)) * wd) / (P.r(a1, t) + 0.02);
				return based(
					P.at(
						a,
						t,
						(i ? 0.0215 : 0.0165) +
							0.006 * sin(q * PI) +
							0.0048 * cos(e * 4.2 + i + q * 2.4) * smooth(0, 0.3, q),
					),
					P.at(a, t, 0),
				);
			},
		});
	}
	const Z = spot(c, P, aK, yK);
	Z.add(q => knot(q, Z, 0.0235, 0.027, 0.0135, 0.017));
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist + 0.02,
		{},
		{
			win: 0.014,
			hull: 1,
			fall: 0.1,
			press: 'sash',
			ribbon: 1,
			loose: 1,
			ring: { k: 0.0035, real: 0.0165, press: 0.55 },
			cinch: [y0, w / 2],
			addBones: bones,
			springs,
		},
	);
};
// A broad belt with a clip and a row of pouches. count: 1..5
const PLACES = [
	[1.12, 0],
	[-1.12, 0],
	[1.86, 1],
	[-1.86, 1],
	[PI, 2],
];
const POUCH = [
	[0.0265, 0.036, 0.022],
	[0.033, 0.03, 0.02],
	[0.038, 0.029, 0.021],
];
const utility = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const y0 = waistY(m) - 0.004 + S(o, 'height') * 0.045;
	const w = 0.036 * (1 + S(o, 'width') * 0.25);
	const n = clamp(round(o.count || 4), 1, 5);
	const sz = 1 + S(o, 'size') * 0.28;
	const tilt = a => -0.006 * sin(a);
	band(c, P, { t: y0, w, tilt, k: 0.007, th: 0.0046, edge: 6, nu: 48, cinch: 0 });
	clipOn(c, P, 0, y0, w, { k: 0.007 });
	for (let i = 0; i < n; i++) {
		const [a, kd] = PLACES[i];
		const [W, Hh, D] = POUCH[kd].map(v => v * sz);
		pouchOn(spot(c, P, a, y0 + tilt(a)), {
			y: -0.013 * sz,
			W,
			H: Hh,
			D,
			k: 0.01,
			r: i % 4 > 1 ? 0 : 3,
			rf: i % 4 > 1 ? 3 : 0,
		});
	}
	for (const a of [0.52, -0.52]) {
		const Z = spot(c, P, a, y0 + tilt(a));
		Z.add(q => slab(q, Z, { W: 0.005, H: w / 2 + 0.0034, k0: 0.006, k1: 0.0132, r: 6, e: 0.3, nu: 12 }));
	}
	return finish(
		c,
		'waist',
		'trunk',
		TIER.over,
		{},
		{ win: 0.016, hull: 1, ring: { k: 0.006 }, cinch: [y0, w / 2] },
	);
};

// Two tails from the back of a coat, split in the middle
const tailTurn = T => (c, av) => {
	const O = T === 'L' ? 'R' : 'L';
	const back = q => max(0, -pitch(av.bones[H(q + '_UpperLeg')].quaternion));
	const hip = av.bones[H('C_Hips')];
	const lean = clamp(pitch(hip.quaternion), -0.3, 1.2);
	const y = hip.matrixWorld.elements[13] - av.root.matrixWorld.elements[13];
	const s =
		hypot(
			av.root.matrixWorld.elements[4],
			av.root.matrixWorld.elements[5],
			av.root.matrixWorld.elements[6],
		) || 1;
	const down = smooth(0.52, 0.34, y / s / (av.J[H('C_Hips')][1] || 1));
	const r = c.depth;
	const free = (c.free ??= av.list.some(
		q =>
			q.key === 'cape' &&
			q.kind === 'cloth' &&
			q.idx.length &&
			q.pos.some(
				(v, i) => i % 3 === 1 && v < av.J[H('C_Hips')][1] && q.pos[i + 1] < av.J[H('C_Hips')][2] - 0.04,
			),
	)
		? 0
		: 1);
	const t =
		(r === 0
			? (free ? max(lean, back(T), back(O) * 0.55) : lean + 0.06 * back(T)) * (1 - down) +
				down * (lean + 0.25)
			: r === 1
				? down * 1.25
				: 0) / 2;
	c.rest.set(sin(t), 0, 0, cos(t));
};
const coatTails = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const y0 = waistY(m) + S(o, 'height') * 0.03;
	const y1 = lerp(m.kn[1], m.an[1], clamp(0.04 + S(o, 'len') * 0.45, -0.2, 0.72));
	const wide = 1 + S(o, 'size') * 0.3;
	const w = 0.03;
	const A = 1.72;
	const ys = m.crotch + 0.055;
	const nu = 12;
	const nv = 14;
	const lapOver = 0.0175;
	// the back line: down to the seat it lies on the body, from there it hangs straight, clear of the legs
	const seatZ = (() => {
		let z = 9;
		for (let y = y0; y > m.crotch - 0.02; y -= 0.012)
			for (const a of [PI, PI - 0.35, PI - 0.7]) z = min(z, P.at(a, y, 0)[2]);
		return z;
	})();
	const hangZ = t => seatZ - 0.016 - 0.02 * smooth(ys, y1, t);
	const x0 = abs(P.at(A, y0, 0)[0]) * 0.98;
	const x1 = clamp(abs(P.at(PI / 2, ys, 0)[0]) * 0.86, 0.115, 0.175) * wide;
	const xo = t => lerp(x0, x1, clamp((y0 - t) / (y0 - ys)) ** 0.8);
	const hem = e => y1 + 0.125 * (1 - Math.sqrt(max(0, 1 - clamp(e) ** 2.6)));
	// the angle at which the body is x wide at height t
	const place = (x, t) => {
		let lo = 1.6;
		let hi = PI;
		for (let i = 0; i < 11; i++) {
			const q = (lo + hi) / 2;
			if (abs(P.at(q, t, 0)[0]) > x) lo = q;
			else hi = q;
		}
		return (lo + hi) / 2;
	};
	// e: 0 at the middle of the back, 1 at the outer edge
	const at = (e, t, k) => {
		const x = lerp(-lapOver * smooth(y0 - 0.02, y0 - 0.09, t), xo(t), e);
		const a = place(abs(x), t);
		const b = P.at(x < 0 ? TAU - a : a, t, 0);
		const f = smooth(y0 - 0.03, ys - 0.03, t);
		const z = lerp(b[2], hangZ(t) + 0.01 * e * e, f);
		return [x, t, z - k];
	};
	c.half(c =>
		c.sheet({
			nu,
			nv,
			pat: 0.84,
			inn: 'all',
			th: 0.0042,
			sg: 0,
			ri: 2,
			r: (u, v) => (v < 1 / nv || u < 1 / nu || u > 1 - 1 / nu ? 6 : 0),
			c: v => {
				const t = lerp(y1, y0, v);
				return [0, t, P.mid(t)[2]];
			},
			w: (p, u, v) => {
				const t = p[1];
				const e = clamp((p[0] + lapOver) / 0.16);
				const k = smooth(y0 - 0.02, y0 - 0.1, t);
				const f = clamp((y0 - 0.06 - t) / (y0 - 0.06 - y1)) * 3;
				const r = min(2, floor(f));
				const g = f - r;
				const col = e < 0.5 ? 0 : 1;
				const W = [[H('C_Hips'), 1 - k]];
				const q = (n, v) => v > 0.001 && W.push([n, v * k]);
				for (const [n, h] of [
					[0, 1 - e],
					[1, e],
				]) {
					q('tails' + n + ':0:' + r, h * (1 - g));
					q('tails' + n + ':0:' + min(2, r + 1), h * g);
				}
				W.sort((a, b) => b[1] - a[1]);
				W.length = min(4, W.length);
				const T = W.reduce((a, b) => a + b[1], 0);
				return W.map(([n, v]) => [n, v / T]);
			},
			P: (u, v) => {
				const e = sin((u * PI) / 2);
				const t = lerp(hem(e), y0, round(v * nv) === 1 ? 0.03 : v);
				const p = at(e, t, 0.006 + 0.0016 * sin(u * PI * 3) * smooth(ys, y1, t));
				return based(p, at(e, t, 0));
			},
		}),
	);
	// two strands for each panel: one near the middle, one at the outer edge
	const L = [];
	const G = [];
	for (const [n, e] of [
		[0, 0.22],
		[1, 0.8],
	]) {
		for (let r = 0; r < 3; r++)
			L.push({
				id: 'tails' + n + ':0:' + r,
				at: at(e, lerp(y0 - 0.06, y1, r / 3), 0),
				parent: r ? 'tails' + n + ':0:' + (r - 1) : H('C_Hips'),
			});
		L.push({ id: 'tails' + n + ':0:3_end', at: at(e, y1, 0), parent: 'tails' + n + ':0:2' });
		G.push({
			bones: ['tails' + n + ':0:0'],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 2.6,
			damp: 0.9,
			bend: 0.22,
			ride: { follow: 0.55, firm: 2, carry: 0.5 },
			sag: 0,
			flare: 0,
			wall: null,
			driveAll: 1,
			drive: tailTurn('L'),
		});
	}
	band(c, P, { t: y0, w, k: 0.0098, th: 0.0045, r: 2, nu: 44, cinch: 0 });
	buckleOn(c, P, 0, y0, w, { k: 0.0098, r: 2 });
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist,
		{},
		{
			win: 0.003,
			hull: 1,
			fall: 0.1,
			climb: 1.6,
			ring: { k: 0.0028, soft: 1, back: 1 },
			cinch: [y0, w / 2],
			outward: 1,
			loose: 1,
			even: 2,
			flat: { y0, ids: ['tails0:0:', 'tails1:0:'] },
			addBones: [
				...L,
				...L.map(b => ({ id: mir(b.id), at: [-b.at[0], b.at[1], b.at[2]], parent: mir(b.parent) })),
			],
			springs: [...G, ...G.map(q => ({ ...q, bones: q.bones.map(mir), drive: tailTurn('R') }))],
		},
	);
};
// Cloth over one hip, cut on a slant
const sideDrape = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = o.side === 'right' ? -1 : 1;
	const y0 = waistY(m) + S(o, 'height') * 0.03;
	const y1 = lerp(m.kn[1], m.crotch, clamp(0.3 - S(o, 'len') * 0.45, -0.3, 0.85));
	const A = 0.02;
	const B = 2.6;
	const fl = 0.005 * (1 + S(o, 'size') * 2.4);
	const w = 0.026;
	const h = sway(m, 'drape', {
		n: 7,
		y1,
		a0: sd > 0 ? A : -B,
		a1: sd > 0 ? B : -A,
		free: 0.5,
		mid: 0.1,
		rad: (a, y) => P.at(a, y, 0.012 + fl * smooth(y0, y1, y)),
	});
	const FO = folds(A, B, 4, 0.075, 1, 0.045);
	const nu = FO.length - 1;
	const nv = 10;
	const hem = a => y1 + (y0 - y1) * (0.52 * smooth(0.95, 0, (a - A) / 1.5) + 0.3 * smooth(1.6, B, a));
	c.sheet({
		nu,
		nv,
		pat: 0.84,
		inn: 'all',
		th: 0.004,
		sg: 0,
		ri: 2,
		r: (u, v) => (v < 1 / nv ? 6 : v < 2 / nv ? 4 : painted(FO, u) && v < 0.72 ? 7 : 0),
		c: v => P.mid(lerp(y1, y0, v)),
		w: p => h.w(p),
		P: (u, v) => {
			const [a, fo] = foldAt(FO, round(u * nu), smooth(1, 0.1, v));
			const j = round(v * nv);
			const t = lerp(hem(a), y0, j === 1 ? 0.055 : j === 2 ? 0.085 : v);
			const q = 1 - v;
			return based(
				P.at(a * sd, t, 0.007 + fl * q ** 0.85 - 0.006 * fo * smooth(-0.1, 0.6, q)),
				P.at(a * sd, t, 0),
			);
		},
	});
	band(c, P, { t: y0, w, k: 0.0098, th: 0.0045, r: 2, nu: 44, cinch: 0 });
	const Z = spot(c, P, sd * 0.4, y0);
	Z.add(q => {
		frameOf(q, Z, { W: 0.017, H: 0.017, k: 0.0163, t: 0.0032, e: 1, nu: 20 });
		slab(q, Z, { W: 0.006, H: 0.017, k0: 0.0088, k1: 0.0213, r: 2, nu: 12 });
	});
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist,
		{},
		{
			win: 0.003,
			hull: 1,
			fall: 0.42,
			climb: 1.6,
			straight: 1,
			press: 'drape',
			loose: 1,
			cling: 1,
			even: [1, 2],
			ring: { k: 0.003, soft: 1 },
			cinch: [y0, w / 2],
			...hides(m, (a, y) => within(a * sd, y, A, B, hem(a * sd), y0)),
			...h.more,
		},
	);
};
// A bow in local measures: two full loops that stand off the back and a knot between them
const bowOn = (Z, W, Hh, k, r = 0) =>
	Z.add(q => {
		for (const sd of [1, -1])
			q.grid(
				(u, v) => {
					const a = TAU * u;
					const h = lerp(0.16, 1, smooth(0, 0.7, v)) * (1 - 0.12 * smooth(0.8, 1, v));
					const z = v > 0.99 ? 0.04 : 1;
					const d = 0.02 * (0.45 + sin(v * PI * 0.88)) * (1 - 0.35 * smooth(0.9, 1, v)) * z;
					return Z.map(
						sd * (0.006 + W * (v > 0.99 ? 0.93 : v)),
						Hh * h * z * cos(a) + W * (0.16 * v - 0.12 * v * v),
						k + 0.006 + 0.1 * W * v + d * sin(a) + 0.016 * sin(v * PI),
					);
				},
				20,
				9,
				{ raw: 1, soft: 1, open: 1, flip: sd < 0, col: (u, v) => R(v > 0.88 ? 6 : r) },
			);
		q.grid(
			(u, v) => {
				const e = PI * (v - 0.5);
				const a = TAU * u;
				return Z.map(
					0.018 * spow(cos(e), 0.6) * sin(a),
					Hh * 0.46 * sin(e),
					k + 0.01 + 0.022 * spow(cos(e), 0.6) * cos(a),
				);
			},
			14,
			8,
			{ raw: 1, soft: 1, col: R(r) },
		);
	});
// One hanging ribbon end with a notched tip
const ribbonEnd = (m, c, P, key, { a, y, L, w, da, k, free, r = 0 }) => {
	const sd = da < 0 ? 1 : -1;
	if (sd < 0) k += 0.0075;
	const y1 = y - L;
	const a1 = a + da;
	const nv = 14;
	const h = free
		? hang(m, key, {
				n: 1,
				js: 4,
				y0: y - 0.02,
				y1,
				a0: a1,
				a1,
				rad: (q, yy) => P.at(a1, yy, 0.03),
				parent: H('C_UpperChest'),
				what: 'scarf',
				stiff: 0.45,
				soft: 0.02,
				ramp: 0.06,
				near: { no: /Arm|Hand|Leg/ },
			})
		: swing(m, key, P, { y0: min(y - 0.03, m.crotch + 0.05), y1, a0: a1 - 0.2, a1: a1 + 0.2, free: 0.6 });
	const NS = 18;
	const back = Array.from(
		{ length: NS + 1 },
		(_, i) => -P.at(lerp(a, a1, smooth(0, 0.7, i / NS)), y - (L * i) / NS, 0)[2],
	);
	const span = back.map((z, i) => {
		let b = z;
		for (let j = 0; j < i; j++)
			for (let n = i + 1; n <= NS; n++) b = max(b, lerp(back[j], back[n], (i - j) / (n - j)));
		return free ? 0 : b - z;
	});
	const rise = q => {
		const x = clamp(q) * NS;
		const i = min(NS - 1, floor(x));
		return lerp(span[i], span[i + 1], x - i);
	};
	c.sheet({
		nu: 6,
		nv,
		inn: 'all',
		solid: 1,
		th: 0.003,
		sg: 0,
		ri: r,
		r: (u, v) => (v < 1 / nv ? 6 : r),
		c: v => P.mid(lerp(y1, y, v)),
		w: p => (free ? h.w(p, a1) : h.w(p)),
		P: (u, v) => {
			const e = u * 2 - 1;
			const j = round(v * nv);
			const q = j === 1 ? 1 - 0.035 : 1 - v;
			const t = y - L * q + 0.024 * (1 - abs(e)) * (j < 2 ? 1 : smooth(0.7, 1, q));
			const al =
				lerp(a, a1, smooth(0, 0.7, q)) + (e * lerp(0.01, w, smooth(0, 0.8, q))) / (P.r(a1, t) + 0.02);
			return based(
				P.at(
					al,
					t,
					k + rise(q) + 0.01 * sin(q * PI) + 0.0055 * cos(sd * e * 2.6 + q * 5) * smooth(0, 0.3, q),
				),
				P.at(al, t, 0),
			);
		},
	});
	return h.more;
};
const backBow = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1.05 * (1 + S(o, 'size') * 0.4);
	const y0 = waistY(m) + 0.012 + S(o, 'height') * 0.035;
	const w = 0.04;
	const E = [1, -1].map(sd =>
		ribbonEnd(m, c, P, 'bow' + (sd > 0 ? 'a' : 'b'), {
			a: PI - sd * 0.06,
			y: y0,
			L: 0.36 * (1 + S(o, 'len') * 0.5) * (sd > 0 ? 1 : 0.88),
			w: 0.04 * z,
			da: -sd * 0.22,
			k: 0.018,
		}),
	);
	band(c, P, { t: y0, w, k: 0.0085, edge: 6, nu: 44, cinch: 0 });
	bowOn(spot(c, P, PI, y0 + 0.004), 0.135 * z, 0.066 * z, 0.012);
	return finish(
		c,
		'waist',
		'trunk',
		TIER.waist + 0.165,
		{},
		{
			win: 0.012,
			hull: 1,
			fall: 0.1,
			press: 'bow',
			ribbon: 1,
			loose: 1,
			ring: { k: 0.007, over: 1 },
			cinch: [y0, w / 2],
			addBones: E.flatMap(e => e.addBones),
			springs: E.flatMap(e => e.springs),
		},
	);
};
const crossBelts = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const w = 0.025 * (1 + S(o, 'width') * 0.35);
	const y0 = waistY(m) - 0.022 + S(o, 'height') * 0.035;
	for (const sd of [1, -1]) {
		const tilt = a => sd * 0.026 * sin(a) + 0.004 * cos(a);
		const k = sd > 0 ? 0.011 : 0.0062;
		const r = sd > 0 ? 0 : 3;
		band(c, P, { t: y0, w, tilt, k, nu: 46, cinch: 0, r, edge: o.edge ? 6 : undefined });
		buckleOn(c, P, sd * 0.34, y0 + tilt(sd * 0.34), w, { k, r, flip: sd < 0 });
		for (const b of [1.25, 2.35]) {
			const Z = spot(c, P, b * sd, y0 + tilt(b * sd));
			Z.add(q => stud(q, Z, 0, 0, k, 0.005));
		}
	}
	return finish(
		c,
		'waist',
		'trunk',
		TIER.over,
		{},
		{ win: 0.012, hull: 1, ring: { k: 0.005 }, cinch: [y0, 0.014] },
	);
};
// Chains hung in loops from a belt, on one side
const chains = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = o.side === 'right' ? -1 : 1;
	const w = 0.026;
	const y0 = waistY(m) + S(o, 'height') * 0.035;
	const N = clamp(round(o.count || 2), 1, 3);
	const z = 1 + S(o, 'size') * 0.25;
	band(c, P, { t: y0, w, nu: 44, cinch: 0 });
	buckleOn(c, P, 0, y0, w);
	for (let i = 0; i < N; i++) {
		const sag = (0.05 + 0.036 * i) * (1 + S(o, 'len') * 0.5);
		const a0 = sd * 0.42;
		const a1 = sd * (1.55 + i * 0.22);
		const at = t => [lerp(a0, a1, t), y0 - 0.012 - sag * 4 * t * (1 - t)];
		const R0 = P.r(a0, y0) + 0.015;
		let T = 0;
		for (let k = 0; k < 40; k++) {
			const [a, y] = at(k / 40);
			const [b, x] = at((k + 1) / 40);
			T += hypot((b - a) * R0, x - y);
		}
		const n = round(T / (0.0145 * z));
		for (let k = 0; k < n; k++) {
			const t = (k + 0.5) / n;
			const [a, y] = at(t);
			const [b, x] = at(t + 0.01);
			const d = norm([(b - a) * R0, x - y, 0]);
			const base = P.at(a, y, 0);
			const wt = m.near(base[0], base[1], base[2], { no: /Hand|Arm|Foot/, s: 0.03 });
			const flat = k % 2;
			c.add(
				q =>
					q.grid(
						(u, v) => {
							const e = TAU * u;
							const f = TAU * v;
							const r = 0.0017 * z;
							const X = (0.0098 * z + r * cos(f)) * cos(e);
							const Y = (0.006 * z + r * cos(f)) * sin(e);
							const n1 = r * sin(f);
							const A = flat ? Y : n1;
							const B = flat ? n1 : Y;
							return P.at(a + (d[0] * X - d[1] * A) / R0, y + d[1] * X + d[0] * A, 0.0165 + B);
						},
						8,
						4,
						{ raw: 1, soft: 1, col: R(5) },
					),
				wt,
				base,
			);
		}
	}
	return finish(
		c,
		'waist',
		'trunk',
		TIER.over,
		{},
		{ win: 0.012, hull: 1, fall: 0.1, ring: { k: 0.004 }, cinch: [y0, w / 2] },
	);
};
// A slung belt with one roomy bag on the hip
const toolBag = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const sd = o.side === 'right' ? -1 : 1;
	const z = 1 + S(o, 'size') * 0.25;
	const w = 0.03;
	const y0 = waistY(m) - 0.008 + S(o, 'height') * 0.04;
	const tilt = a => -sd * 0.016 * sin(a);
	const a = sd * 1.5;
	const Z = spot(c, P, a, y0 + tilt(a));
	band(c, P, { t: y0, w, tilt, k: 0.007, nu: 46, cinch: 0 });
	buckleOn(c, P, 0, y0, w, { k: 0.007 });
	Z.add(q => {
		const y1 = -0.062 * z;
		const open = o =>
			hang.loftOn(
				q,
				Z,
				[
					[-1, 0, 0],
					[-1, 0.62, 0.5],
					[-0.95, 0.84, 0.8],
					[-0.8, 0.97, 0.97],
					[0.4, 1, 1],
					[0.96, 1.02, 1.04],
					[1, 1.03, 1.05],
					[1.01, 0.97, 0.96],
					[0.9, 0.9, 0.84],
					[0.86, 0, 0],
				],
				{ nu: 32, ...o },
			);
		const rim = (W, H, D, y, k) =>
			hang.loftOn(
				q,
				Z,
				[
					[-1, 1.0, 1.0],
					[-0.9, 1.05, 1.07],
					[0.9, 1.06, 1.08],
					[1, 1.0, 1.0],
				],
				{ W, H: 0.0042 * z, D, y: y + H, k, nu: 32, col: 6 },
			);
		// the big pocket, a small one in front, a loop at the side
		open({ W: 0.044 * z, H: 0.047 * z, D: 0.017 * z, y: y1, k: 0.024 * z });
		rim(0.044 * z, 0.043 * z, 0.017 * z, y1, 0.024 * z);
		open({ W: 0.03 * z, H: 0.027 * z, D: 0.01 * z, y: y1 - 0.015 * z, k: 0.044 * z });
		rim(0.03 * z, 0.023 * z, 0.01 * z, y1 - 0.015 * z, 0.044 * z);
		slab(q, Z, {
			y: y1 - 0.012 * z,
			W: 0.0065 * z,
			H: 0.0065 * z,
			k0: 0.052 * z,
			k1: 0.058 * z,
			r: 5,
			e: 1,
			nu: 14,
		});
		// three plain handles look out
		for (const [x, h, r, col] of [
			[-0.024, 0.03, 0.0068, 4],
			[0.0, 0.038, 0.0056, 6],
			[0.023, 0.026, 0.0076, 5],
		])
			hang.loftOn(
				q,
				Z,
				[
					[0, 0.9, 0.9],
					[0.55, 1, 1],
					[0.8, 1.12, 1.12],
					[0.94, 0.92, 0.92],
					[1, 0.5, 0.5],
					[1, 0, 0],
				],
				{ s: x * z, y: y1 + 0.038 * z, k: 0.022 * z, W: r * z, D: r * z, H: h * z, e: 1, nu: 14, col },
			);
		// two loops round the belt
		for (const x of [1, -1])
			slab(q, Z, { s: x * 0.028 * z, y: -0.004, W: 0.008, H: 0.027, k0: 0.006, k1: 0.015, r: 6, nu: 14 });
	});
	return finish(
		c,
		'waist',
		'trunk',
		TIER.over,
		{},
		{ win: 0.014, hull: 1, ring: { k: 0.006 }, cinch: [y0, w / 2] },
	);
};

// leg wear Cut from the real leg, so it fits like a second skin
const f5 = v => v.toFixed(5);
const legGLSL = (m, top, o) => {
	const { an, hip } = m;
	return `{ float ax = abs(R.x), h = clamp((R.y - ${f5(an[1])}) / ${f5(hip[1] - an[1])}, 0., 1.); vec2 ce = mix(vec2(${f5(an[0])}, ${f5(an[2])}), vec2(${f5(hip[0])}, ${f5(hip[2])}), h); float t = atan(ax - ce.x, R.z - ce.y) / 6.28319, ft = min(fwidth(t), fwidth(fract(t + .5))), tb = R.y - ${f5(top - 0.03)}; vec3 k = uC[0];
  ${o.split === 'legs' ? 'if (R.x < 0.) k = uC[3];' : o.split === 'panel' ? 'k = mix(k, uC[3], aa(ax - ce.x - .004)); k = mix(k, uC[4], band(ax - ce.x - .004, .0016));' : ''}
  ${o.net ? 'vec2 g = vec2(t * 14., R.y * 27.); float w = ft * 14. + fwidth(R.y) * 27., l = min(abs(fract(g.x + g.y) - .5), abs(fract(g.x - g.y) - .5)); if (tb < 0. && (l > max(.085, w * .55) || !gl_FrontFacing)) discard;' : ''}
  ${o.torn ? ` float tear = 9.; vec2 tq; ${o.torn.map(([sd, a, y, ra, ry]) => `tq = vec2((fract(t - ${f5(a)} + .5) - .5) / ${f5(ra)}, (R.y - ${f5(y)}) / ${f5(ry)}); tear = min(tear, length(tq) + .16 * sin(R.y * 260. + tq.x * 7.) + 9. * step(R.x * ${f5(sd)}, 0.));`).join(' ')} float thr = abs(fract(R.y * 105. + sin(t * 30.) * .25) - .5); k *= 1. - .22 * (1. - smoothstep(1.06, 1.18, tear)); if (!gl_FrontFacing || (tear < 1. && thr > .11)) discard;` : ''}
  ${o.band ? 'k = mix(k, uC[1], aa(tb)); k = mix(k, uC[4], band(tb + .006, .0016));' : ''} c = k; gl = 0.; me = 0.; em = 0.; }`;
};
const legwear =
	(d = {}) =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Cloth(m);
		const sd = d.full ? 0 : sideOf(o);
		const K = m.kn[1];
		const low = f => lerp(m.an[1], K, f);
		const top = d.full ? m.waist + 0.002 : lerp(K + 0.02, m.crotch - 0.035, clamp(0.74 + S(o, 'len') * 0.26));
		const keep = (x, y) => (abs(x) > 0.35 || (sd && x * sd < 0) ? -1 : top - y);
		const q = {
			split: d.split && (o.split || d.split),
			net: d.net,
			band: !d.full,
			torn:
				d.torn &&
				[
					[1, 0.02, K + 0.015, 0.115, 0.034],
					[-1, -0.06, lerp(K, m.crotch, 0.3), 0.1, 0.026],
					[1, 0.17, low(0.56), 0.085, 0.03],
					[-1, 0.05, low(0.72), 0.1, 0.024],
					[-1, 0.3, K - 0.01, 0.07, 0.02],
				].filter(e => !sideOf(o) || e[0] === sideOf(o)),
		};
		skinCut(m, c, {
			off: 0.0026,
			side: sd,
			keep,
			D: (x, y) =>
				(d.full ? 0 : 0.0018 * smooth(top - 0.034, top - 0.029, y)) -
				0.0017 *
					smooth(m.an[1] + 0.03, m.an[1] - 0.01, y) /* thin on the foot, so it stays inside the shoe */,
		});
		return c.prim(
			'legwear',
			{
				layer: 1,
				under: 1,
				cover: d.net || d.torn ? null : keep,
				look: {
					key: 'leg' + JSON.stringify(q) + round(top * 1e4) + m.B.name,
					fn: WEARFN,
					design: legGLSL(m, top, q),
				},
			},
			NEAR.leg,
		);
	};
// Thick knitted tubes that bunch up on the shin, worn over anything
const warmers = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const y0 = m.an[1] - 0.012;
	const y1 = lerp(m.an[1], m.crotch, clamp(0.5 + S(o, 'len') * 0.24, 0.2, 0.8));
	const sl = 1 + S(o, 'size') * 0.6;
	const nu = 26;
	const nv = 18;
	c.half(c => {
		const B = [];
		const at = (i, j) =>
			(B[(i % nu) * 99 + j] ||= P.at((TAU * i) / nu, max(m.an[1] + 0.004, lerp(y0, y1, j / nv)), 0));
		c.sheet({
			nu,
			nv,
			wrap: 1,
			inn: 1,
			th: 0.0055,
			sg: 0,
			ri: 2,
			r: (u, v) => (v > 1 - 2 / nv ? 6 : 0),
			c: v => P.mid(max(m.an[1], lerp(y0, y1, v))),
			w: (p, u, v) => {
				const b = at(round(u * nu), round(v * nv));
				return (b.w ||= m.near(b[0], b[1], b[2], { no: /Hand|Arm|Toe/, s: 0.028 }));
			},
			P: (u, v) => {
				const a = TAU * u;
				const j = round(v * nv);
				const t = lerp(y0 + 0.012 * max(0, cos(a)), y1, v);
				const q = 1 - v;
				const k =
					j > nv - 3
						? 0.0085
						: 0.01 + 0.015 * sl * q + sl * (j % 2 ? 0.0052 : -0.003) * (1 + 0.5 * sin(a * 2 + j));
				return based(P.at(a, max(t, m.an[1] - 0.02), k), at(round(u * nu), j));
			},
		});
		for (const f of [0.15, 0.4, 0.65, 0.92])
			c.bands.push([[at(0, round(f * nv)), at(9, round(f * nv)), at(18, round(f * nv))], (y1 - y0) * 0.13]);
	});
	return finish(c, 'legwear', 'leg', TIER.leg - 0.2, o, { win: 0.008, hull: 1, gap: 0.008 });
};
// Buttoned cloth over the shoe and the lower shin
const spats = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const y0 = m.an[1] - 0.02;
	const y1 = lerp(m.an[1], m.kn[1], clamp(0.42 + S(o, 'len') * 0.35, 0.2, 0.9));
	c.half(c => {
		const nu = 28;
		const nv = 9;
		const B = [];
		c.sheet({
			nu,
			nv,
			wrap: 1,
			inn: 2,
			th: 0.0038,
			sg: 0,
			r: (u, v) => (v < 1 / nv || v > 1 - 1 / nv ? 6 : 0),
			ri: 2,
			c: v => P.mid(lerp(y0, y1, v)),
			w: (p, u, v) => {
				const b = B[(round(u * nu) % nu) * 99 + round(v * nv)];
				return (b.w ||= m.near(b[0], max(b[1], m.an[1] + 0.01), b[2], { no: /Hand|Arm|UpperLeg/, s: 0.026 }));
			},
			P: (u, v) => {
				const a = TAU * u;
				const j = round(v * nv);
				const t = lerp(y0 - 0.01 * max(0, cos(a)), y1, j === 1 ? 0.055 : j === nv - 1 ? 0.945 : v);
				const b = (B[(round(u * nu) % nu) * 99 + j] ||= P.at(a, max(t, m.an[1] - 0.015), 0));
				return based(P.at(a, t, 0.0058 + 0.01 * smooth(0.4, 0, v)), b);
			},
		});
		for (let i = 0; i < 5; i++) {
			const Z = spot(c, P, 1.25, lerp(m.an[1] + 0.018, y1 - 0.022, i / 4));
			Z.add(q => stud(q, Z, 0, 0, 0.0062, 0.0052));
		}
	});
	return finish(c, 'legwear', 'leg', TIER.leg - 0.05, o, { win: 0.006, hull: 1 });
};
// Plates over the boot: shin and a flared knee guard, strapped behind
const greaves = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = LEGAT(m);
	const z = 1 + S(o, 'size') * 0.15;
	const H1 = m.kn[1] - m.an[1];
	const y = f => m.an[1] + H1 * f;
	c.half(c => {
		for (const f of [0.34, 0.72]) {
			band(c, P, { t: y(f), w: 0.02, r: 3, nu: 18 });
			buckleOn(c, P, 2.35, y(f), 0.02, { r: 3, lite: 1 });
		}
		shell(c, P, 0, y(0.52), 1.62, H1 * 0.33, 0.0085, 0.008, 0, 6, 10, 6, 0.005);
		shell(c, P, 0, y(0.5), 0.34, H1 * 0.22, 0.0215, 0.0035, 4, 5, 4, 4, 0.004);
		shell(c, P, 0, y(0.91), 1.1 * z, 0.052 * z, 0.019, 0.011, 0, 6, 7, 5, 0.0055);
	});
	snug(c, H1 * 0.22);
	return finish(c, 'legwear', 'leg', TIER.leg + 0.05, o, { win: 0.012, gap: 0.01 });
};

// chest and back
const FACE = m => {
	const F = m.trunk;
	return (x, y, back) => {
		const s = sign(x) || 1;
		const g = a => (back ? PI - s * a : s * a);
		let lo = 0;
		let hi = PI / 2;
		for (let i = 0; i < 16; i++) {
			const a = (lo + hi) / 2;
			F.r(y, g(a)) * sin(a) < abs(x) ? (lo = a) : (hi = a);
		}
		const a = g(lo);
		const r = F.r(y, a);
		const z = F.c(y)[1];
		return { p: [r * sin(a), y, z + r * cos(a)], n: [sin(a), 0, cos(a)] };
	};
};
const topAt = (m, x, z) => {
	const F = m.trunk;
	let y = m.nk[1] + 0.05;
	while (y > m.sh[1] - 0.06) {
		const c = F.c(y)[1];
		if (F.r(y, atan2(x, z - c)) >= hypot(x, z - c)) break;
		y -= 0.002;
	}
	return y;
};
// The way over one shoulder: up the front at x0, across at x1, down the back to x2
function shoulderPath(m, x0, yF, x1, x2, yB, n = 13) {
	const face = FACE(m);
	const yT = m.sh[1] - 0.014;
	const zf = face(x1, yT, 0).p[2];
	const zb = face(x1, yT, 1).p[2];
	const P = [];
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		P.push(face(lerp(x0, x1, t), lerp(yF, yT, t), 0));
	}
	for (let i = 1; i < 9; i++) {
		const t = i / 9;
		const z = lerp(zf, zb, t);
		P.push({ p: [x1, max(yT, topAt(m, x1, z)), z], n: norm([0, sin(t * PI) + 0.25, cos(t * PI)]) });
	}
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		P.push(face(lerp(x1, x2, t), lerp(yT, yB, t), 1));
	}
	for (let q = 0; q < 5; q++) {
		const C = P.map(e => e.p);
		const N = P.map(e => e.n);
		for (let i = 1; i < P.length - 1; i++) {
			P[i].p = C[i].map((v, k) => (C[i - 1][k] + v * 2 + C[i + 1][k]) / 4);
			P[i].n = norm(N[i].map((v, k) => N[i - 1][k] + v * 2 + N[i + 1][k]));
		}
	}
	return P;
}
// A strap of even width along such a path
const laid = (m, W, pin = 2, x = 0.45) =>
	W.map((q, i) => ({ ...q, x: q.p[1] > m.sh[1] - 0.04 ? 1 : x, ...(i && i < W.length - 1 ? {} : { pin }) }));
const low = (Z, h) => ({ ...Z, map: (s, y, k) => Z.map(s, y, k - h) });
function ribbon(c, pts, o) {
	const L = [0];
	for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hypot(...sub(pts[i].p, pts[i - 1].p)));
	const T = L[L.length - 1];
	const find = d => {
		let i = 1;
		while (i < pts.length - 1 && L[i] < d) i++;
		const f = clamp((d - L[i - 1]) / (L[i] - L[i - 1] || 1));
		const A = pts[i - 1];
		const B = pts[i];
		return { p: A.p.map((v, k) => lerp(v, B.p[k], f)), n: norm(A.n.map((v, k) => lerp(v, B.n[k], f))) };
	};
	const C = [];
	const nu = o.nu || max(10, round(T / 0.017));
	const k = o.k ?? 0.0052;
	const fr = d => {
		const q = find(clamp(d, 0, T));
		const t = norm(sub(find(min(T, d + 0.012)).p, find(max(0, d - 0.012)).p));
		const s = norm(cross(q.n, t));
		const F1 = { b: q.p, t, s, n: norm(cross(t, s)) };
		o.note?.(F1, clamp(d / T));
		return F1;
	};
	const at = i => (C[i] ||= fr((i / nu) * T));
	if (!o.bare)
		c.sheet({
			nu,
			nv: 3,
			inn: 0,
			solid: 1,
			th: o.th ?? 0.0036,
			sg: 1,
			c: null,
			r: (u, v) => (o.edge !== undefined && (v < 0.3 || v > 0.7) ? o.edge : (o.r ?? 0)),
			ri: o.r ?? 0,
			w: (p, u) => c.wt(at(round(u * nu)).b, 'trunk'),
			P: (u, v) => {
				const q = at(round(u * nu));
				const e = (TV[round(v * 3)] - 0.5) * o.w * (o.wide ? o.wide(round(u * nu) / nu) : 1);
				return based(
					add(
						add(q.b, q.s, e),
						q.n,
						k +
							(o.pad ? o.pad(round(u * nu) / nu) * (v > 0.1 && v < 0.9 ? 1 : 0.55) : 0) +
							(v < 0.01 || v > 0.99 ? -0.0009 : 0),
					),
					q.b,
				);
			},
		});
	return {
		T,
		spot: d => {
			const q = fr(d);
			const w = c.wt(q.b, 'trunk');
			return { map: (s, y, h) => add(add(add(q.b, q.t, s), q.s, y), q.n, h), add: fn => c.add(fn, w, q.b) };
		},
	};
}
// Braces that clip to the waistband. back: x | y | h
const suspenders = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const face = FACE(m);
	const w = 0.021 * (1 + S(o, 'width') * 0.4);
	const h = w / 2;
	const y = m.waist - 0.016;
	const kind = o.back || 'x';
	const yC = m.ch[1] + 0.01;
	for (const sd of [1, -1]) {
		const r = hang.tape(
			c,
			laid(
				m,
				shoulderPath(
					m,
					sd * 0.07,
					y,
					sd * 0.076,
					kind === 'x' ? -sd * 0.052 : kind === 'y' ? sd * 0.01 : sd * 0.062,
					kind === 'y' ? yC - 0.005 : y,
				),
			),
			{ w, k: sd > 0 ? 0.0024 : 0.001, th: 0.0024, gap: 0.0012, edge: o.edge ? 6 : undefined },
		);
		for (const [d, e] of kind === 'y'
			? [[0, 1]]
			: [
					[0, 1],
					[r.T, -1],
				]) {
			const Z = low(r.spot(d + e * 0.016), 0.0036);
			Z.add(q => {
				slab(q, Z, { s: -e * 0.01, W: 0.0125, H: h + 0.003, k0: 0.004, k1: 0.0118, r: 5 });
				slab(q, Z, { s: -e * 0.0085, W: 0.0065, H: h * 0.62, k0: 0.01, k1: 0.014, r: 6, e: 0.5, nu: 12 });
				frameOf(q, Z, { s: e * 0.0065, W: 0.0042, H: h + 0.0016, k: 0.0072, t: 0.0017, nu: 14 });
			});
		}
		const A = low(r.spot(0.135), 0.004);
		A.add(q => {
			frameOf(q, A, { W: 0.0085, H: h + 0.0036, k: 0.0092, t: 0.002, nu: 16 });
			barOf(q, A, { s0: 0, s1: 0, y0: -h - 0.003, y1: h + 0.003, k: 0.0102, t: 0.0017 });
		});
	}
	if (kind === 'y') {
		const r = hang.tape(
			c,
			laid(
				m,
				Array.from({ length: 9 }, (_, i) => face(0, lerp(yC, y, i / 8), 1)),
				2,
				1,
			),
			{ w: w * 1.15, k: 0.0016, th: 0.0024, gap: 0.0012 },
		);
		const Z = low(r.spot(0.006), 0.0034);
		const E = low(r.spot(r.T - 0.006), 0.0034);
		Z.add(q => slab(q, Z, { W: 0.02, H: 0.021, k0: 0.004, k1: 0.0125, r: 6, e: 0.55 }));
		E.add(q => slab(q, E, { W: 0.0125, H: h + 0.0035, k0: 0.004, k1: 0.0118, r: 5 }));
	}
	if (kind === 'h')
		for (const b of [0, 1])
			ribbon(
				c,
				Array.from({ length: 11 }, (_, i) => face(lerp(-0.074, 0.074, i / 10), m.uc[1] - 0.015, b)),
				{ w: w * 0.85, k: 0.005 },
			);
	return finish(c, 'chest', 'trunk', 4.4, {}, { reg: 'tape', settle: hang.tie, tapes: c.tapes, below: 1 });
};

// One strap across the body. side: the hip it runs to
const crossStrap = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const sd = o.side === 'right' ? -1 : 1;
	const w = 0.032 * (1 + S(o, 'width') * 0.4);
	const h = w / 2;
	const face = FACE(m);
	const yb = m.waist + 0.03;
	const yT = m.sh[1] - 0.014;
	const xs = -sd * 0.078;
	const zf = face(xs, yT, 0).p[2];
	const zb = face(xs, yT, 1).p[2];
	const P = [];
	const T = TRUNK(m);
	const side = i => {
		const f = face(xs, yT, i).p;
		const a1 = atan2(f[0], f[2] - T.mid(yT)[2]);
		const a0 = (sd * PI) / 2;
		const d = i ? wrapA(a1 - a0 - sd * PI) + sd * PI : wrapA(a1 - a0);
		return t => {
			const a = a0 + d * t;
			const e = 0.016;
			const y = lerp(yb, yT, (sqrt(t * t + e) - sqrt(e)) / (sqrt(1 + e) - sqrt(e)));
			return { p: T.at(a, y), n: [sin(a), 0, cos(a)], y: smooth(0.42, 0.12, t) };
		};
	};
	const fr = side(0);
	const bk = side(1);
	for (let i = 0; i <= 18; i++) P.push(fr(i / 18));
	for (let i = 1; i < 9; i++) {
		const t = i / 9;
		const z = lerp(zf, zb, t);
		P.push({ p: [xs, max(yT, topAt(m, xs, z)), z], n: norm([0, sin(t * PI) + 0.25, cos(t * PI)]) });
	}
	for (let i = 0; i <= 18; i++) P.push(bk(1 - i / 18));
	for (let q = 0; q < 5; q++) {
		const C = P.map(e => e.p);
		for (let i = 1; i < P.length - 1; i++)
			P[i].p = C[i].map((v, k) => (C[i - 1][k] + v * 2 + C[i + 1][k]) / 4);
	}
	const cut = P.length - 9;
	const W = [...P.slice(cut), ...P.slice(1, cut + 1)];
	const d0 = W.slice(1, 9).reduce((a, q, i) => a + hypot(...sub(q.p, W[i].p)), 0);
	const r = hang.tape(c, laid(m, W, 2, 0.25), {
		w,
		k: 0.0014,
		th: 0.0032,
		edge: o.edge === 0 ? undefined : 6,
	});
	const Z = low(r.spot(d0 + r.T * 0.3), 0.005);
	Z.add(q => {
		frameOf(q, Z, { W: 0.015, H: h + 0.0045, k: 0.0125, t: 0.0026 });
		barOf(q, Z, { s0: -0.015, s1: 0.016, k: 0.0135, k1: 0.015, t: 0.0018 });
		slab(q, Z, { s: 0.03, W: 0.004, H: h + 0.003, k0: 0.006, k1: 0.0128, nu: 12 });
	});
	if (o.pouch !== 0)
		for (const f of [0.15, 0.225])
			pouchOn(low(r.spot(d0 + r.T * f), 0.006), { W: 0.0215, H: 0.025, D: 0.017, k: 0.0085 });
	return finish(
		c,
		'chest',
		'trunk',
		TIER.chest + 0.02,
		{},
		{ reg: 'tape', settle: hang.tie, tapes: c.tapes },
	);
};
// A flat front panel with three pouches on two shoulder straps and a back band
const chestRig = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 1 + S(o, 'size') * 0.15;
	const yT = m.uc[1] - 0.02;
	const yB = yT - 0.118 * z;
	const yM = (yT + yB) / 2;
	const w = 0.026;
	const nu = 16;
	const nv = 8;
	const G = [];
	const id = (u, v) => round(u * nu) * 99 + round(v * nv);
	band(c, P, { t: yB + 0.03, w: 0.028, k: 0.006, nu: 44, r: 3, cinch: 0 });
	c.sheet({
		nu,
		nv,
		inn: 0,
		th: 0.006,
		solid: 1,
		sg: 0,
		ri: 0,
		r: (u, v) => (v < 1 / nv || v > 1 - 1 / nv || u < 1 / nu || u > 1 - 1 / nu ? 6 : 0),
		c: () => P.mid(yM),
		w: (p, u, v) => c.wt(G[id(u, v)], 'trunk'),
		P: (u, v) => {
			const x = u * 2 - 1;
			const y = v * 2 - 1;
			const a = x * sqrt(1 - y * y * 0.22) * 1.02;
			const t = yM + (y * sqrt(1 - x * x * 0.22) * (yT - yB)) / 2;
			const b = (G[id(u, v)] ||= P.at(a, t, 0));
			return based(P.at(a, t, 0.011), b);
		},
	});
	for (const [a, W] of [
		[0, 0.032],
		[0.46, 0.025],
		[-0.46, 0.025],
	])
		pouchOn(spot(c, P, a, yB + 0.046 * z), { W: W * z, H: 0.04 * z, D: 0.021 * z, k: 0.011 });
	for (const sd of [1, -1]) {
		const r = hang.tape(
			c,
			laid(m, shoulderPath(m, sd * 0.072, yT - 0.02, sd * 0.08, sd * 0.055, yB + 0.03), 1, 0.6),
			{ w, k: 0.0014, th: 0.0032, nu: 26 },
		);
		const Z = low(r.spot(0.03), 0.0105);
		Z.add(q => {
			slab(q, Z, { s: -0.006, W: 0.0085, H: w / 2 + 0.0032, k0: 0.012, k1: 0.0205, r: 5 });
			slab(q, Z, { s: 0.01, W: 0.007, H: w / 2 + 0.0014, k0: 0.012, k1: 0.019, r: 6 });
		});
	}
	return finish(c, 'chest', 'trunk', TIER.chest + 0.05, {}, { win: 0.01, hull: 1, crest: 1, tapes: c.tapes });
};
// A firm band round the waist, laced at the front. Worn over a shirt or dress
const cincher = (J, o = {}) => {
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const y0 = m.waist + 0.004;
	const y1 = lerp(m.waist, m.uc[1], clamp(0.5 + S(o, 'len') * 0.16, 0.28, 0.62));
	const nu = 48;
	const nv = 6;
	const B = [];
	const id = (u, v) => (round(u * nu) % nu) * 99 + round(v * nv);
	const top = a => y1 - 0.012 * cos(a) + 0.014 * bell(wrapA(a), 0, 0.3);
	const bot = a => y0 - 0.02 * bell(wrapA(a), 0, 0.34);
	const n = 5;
	const st = (y1 - y0 - 0.02) / (n - 1);
	c.sheet({
		nu,
		nv,
		wrap: 1,
		inn: 0,
		solid: 1,
		th: 0.0055,
		sg: 0,
		ri: 2,
		c: v => P.mid(lerp(y0, y1, v)),
		r: (u, v) => {
			const i = floor(u * nu);
			return v < 1 / nv || v > 1 - 1 / nv ? 6 : i < 1 || i > nu - 2 ? 3 : i % 6 === 1 || i % 6 === 4 ? 7 : 0;
		},
		w: (p, u, v) => c.wt(B[id(u, v)], 'trunk'),
		P: (u, v) => {
			const j = round(v * nv);
			const a = TAU * u;
			const t = lerp(bot(a), top(a), j === 1 ? 0.055 : j === nv - 1 ? 0.945 : v);
			const b = (B[id(u, v)] ||= P.at(a, t, 0));
			return based(P.at(a, t, 0.0095), b);
		},
	});
	for (let i = 0; i < n; i++) {
		const Z = spot(c, P, 0, y0 + 0.008 + st * i);
		Z.add(q => {
			for (const sd of [1, -1]) {
				stud(q, Z, sd * 0.0205, 0, 0.0098, 0.004);
				if (i < n - 1)
					barOf(q, Z, {
						s0: sd * 0.0205,
						s1: -sd * 0.0205,
						y0: 0,
						y1: st,
						k: 0.0115 + (sd > 0 ? 0.0016 : 0),
						t: 0.0017,
						r: 4,
					});
			}
		});
	}
	const Z = spot(c, P, 0, y1 - 0.012);
	Z.add(q => {
		for (const sd of [1, -1])
			q.grid(
				(u, v) => {
					const e = TAU * u;
					const f = TAU * v;
					return Z.map(
						sd * (0.012 + (0.011 + 0.0016 * cos(f)) * cos(e)),
						(0.0062 + 0.0016 * cos(f)) * sin(e),
						0.0145 + 0.0016 * sin(f),
					);
				},
				12,
				5,
				{ raw: 1, soft: 1, col: R(4) },
			);
	});
	return finish(
		c,
		'chest',
		'trunk',
		TIER.chest,
		{},
		{ win: 0.012, hull: 1, hug: 1.08, cinch: [(y0 + y1) / 2, (y1 - y0) / 2] },
	);
};

const sleeveGap = m => {
	let g = 0;
	for (const p of ctx.list || []) {
		if (p.kind !== 'cloth' || !/^(top|outer)$/.test(p.key)) continue;
		const X = p.pos;
		for (let i = 0; i < p.n * 3; i += 3) {
			const x = abs(X[i]);
			if (x < m.sh[0] + 0.045 || x > m.sh[0] + 0.15 || X[i + 1] < m.sh[1] - 0.16) continue;
			const c = m.armC(x);
			const dy = X[i + 1] - c[1];
			const dz = X[i + 2] - c[0];
			g = max(g, hypot(dy, dz) - m.arm.r(x, atan2(dz, dy)));
		}
	}
	return ceil(clamp(g + 0.016, 0.012, 0.085) * 250) / 250;
};
// A short cape over one shoulder, held by a strap across the chest
const sideCape = (J, o = {}) => {
	const own = x => (typeof x === 'string' ? x.replace(/^cape:/, 'mantle:') : x);
	const r = CLOTHKIT.oneShoulder(J, { ...o, len: S(o, 'len') - 0.45, trim: 'band' });
	const done = l =>
		[].concat(l).map(p => ({
			...p,
			ids: p.ids?.map(own),
			addBones: p.addBones?.map(b => ({ ...b, id: own(b.id), parent: own(b.parent) })),
			springs: p.springs?.map(g => ({ ...g, bones: g.bones.map(own) })),
		}));
	return Array.isArray(r) ? done(r) : r;
};
// A bow between the shoulder blades with two long ends
const hoodLow = () => {
	let y = 9;
	for (const p of ctx.list || [])
		if (/^(top|outer)$/.test(p.key) && p.hold && p.idx.length)
			for (const v of p.idx)
				if (p.hold[v] && p.pos[v * 3 + 2] < -0.02 && abs(p.pos[v * 3]) < 0.07) y = min(y, p.pos[v * 3 + 1]);
	return y;
};

const backRibbon = (J, o = {}) => {
	if (!ctx.late && ctx.list) return { later: 1 };
	const m = M(J);
	const c = new Kit(m);
	const P = TRUNK(m);
	const z = 0.62 * (1 + S(o, 'size') * 0.5);
	const y = min(m.uc[1] - 0.01 + S(o, 'height') * 0.05, hoodLow() - 0.062);
	const E = [1, -1].map(sd =>
		ribbonEnd(m, c, P, 'ribbon' + (sd > 0 ? 'a' : 'b'), {
			a: PI - sd * 0.05,
			y,
			L: 0.4 * (1 + S(o, 'len') * 0.6) * (sd > 0 ? 1 : 0.86),
			w: 0.026 * (1 + S(o, 'size') * 0.3),
			da: -sd * 0.3,
			k: 0.02,
			free: 1,
		}),
	);
	hang.belt(c, m, a => y - 0.012 * (1 - cos(a - PI)), { w: 0.018, r: 0 });
	bowOn(spot(c, P, PI, y), 0.135 * z, 0.06 * z, 0.01);
	return finish(
		c,
		'chest',
		'trunk',
		TIER.chest + 0.1,
		{},
		{
			win: 0.004,
			fall: 0.9,
			tapes: c.tapes,
			addBones: E.flatMap(e => e.addBones),
			springs: E.flatMap(e => e.springs),
		},
	);
};

// what the page offers make(J, options) -> pieces
const sl = n => [n, -1, 1, 0];
const many = (n, top) => [
	'How many',
	Array.from({ length: top }, (_, i) => [String(i + 1), String(i + 1)]),
	String(n),
];
const OPT = {
	side: [
		'Which side',
		[
			['both', 'Both'],
			['left', 'Left'],
			['right', 'Right'],
		],
		'both',
	],
	hip: [
		'Which side',
		[
			['left', 'Left'],
			['right', 'Right'],
		],
		'left',
	],
	height: sl('Height'),
	width: sl('Width'),
	size: sl('Size'),
	len: sl('Length'),
	flare: sl('Fullness'),
	open: sl('Opening'),
	edge: ['Edging', 'toggle', 0],
	edged: ['Edging', 'toggle', 1],
	clip: ['Clip instead of buckle', 'toggle', 0],
	pleat: ['Pleats', 'toggle', 0],
	pouch: ['Pouches', 'toggle', 1],
	back: [
		'Back',
		[
			['x', 'Crossed'],
			['y', 'Y shape'],
			['h', 'Straight'],
		],
		'x',
	],
	at: [
		'Where',
		[
			['arm', 'Forearms'],
			['thigh', 'Thighs'],
			['shin', 'Shins'],
		],
		'arm',
	],
	split: [
		'Second colour',
		[
			['panel', 'Outer side'],
			['legs', 'One leg'],
		],
		'panel',
	],
};
const REAL = { hip: 'side', flare: 'size', edged: 'edge' };
const DARK = ['#2a2d36', '#5b6070', '#1c1e26', '#ff5a3c', '#d4d8e4'];
const TAN = ['#8a5a3a', '#4a3024', '#2a1c16', '#ffb42e', '#d8c08a'];
const BRIGHT = ['#2f7f86', '#ffd21f', '#1c4a50', '#ff5a3c', '#d4d8e4'];
const RED = ['#a3203a', '#eceaf2', '#4a1020', '#ffb42e', '#d4d8e4'];
const INK = ['#23252f', '#eceaf2', '#15161d', '#ff5a3c', '#d4d8e4'];
const it = (n, make, keys, c = DARK, more = {}) => ({
	n,
	make,
	opts: {
		...Object.fromEntries(
			keys
				.split(' ')
				.filter(Boolean)
				.map(k => [REAL[k] || k, OPT[k]]),
		),
		...more,
	},
	c,
});

const OVER = 6;
const onHip = (m, a, y) => {
	const t = max(y, m.crotch + 0.03);
	const r = m.trunk.r(t, a);
	const z = m.trunk.c(t)[1];
	return { p: [r * sin(a), y, z + r * cos(a)], n: [sin(a), 0, cos(a)] };
};
const pinned2 = W => W.map((q, i) => (i && i < W.length - 1 ? q : { ...q, pin: 2 }));
const overDone = c => hang.strapped(c, 'waist', OVER);
// a clip that holds on to the waistband: a small plate and a ring below it
const clipAt = (r, d, z = 1) => {
	const Z = r.spot(d);
	Z.add(q => {
		slab(q, Z, { W: 0.0085 * z, H: 0.011 * z, k0: 0.0005, k1: 0.0078, r: 1, nu: 16, e: 0.5 });
		slab(q, Z, { W: 0.004 * z, H: 0.004 * z, k0: 0.007, k1: 0.0098, r: 5, nu: 12, e: 1 });
	});
};
const linkRow = (r, z, k = 0.0075) => {
	const n = max(6, round(r.T / (0.0172 * z)));
	for (let i = 0; i < n; i++) {
		const Z = r.spot(((i + 0.5) / n) * r.T);
		const flat = i % 2;
		Z.add(q =>
			q.grid(
				(u, v) => {
					const e = TAU * u;
					const f = TAU * v;
					const w = 0.003 * z;
					const A = (0.0118 * z + w * cos(f)) * cos(e);
					const B = (0.0076 * z + w * cos(f)) * sin(e);
					const C = w * sin(f);
					return Z.map(A, flat ? B : C, k * z + (flat ? C : B));
				},
				12,
				6,
				{ raw: 1, soft: 1, col: R(5) },
			),
		);
	}
};
const chainId = (o, i) => 'over' + (o.slot === 'overskirt2' ? 'B' : 'A') + i;
const overChains = (J, o = {}) => {
	const m = M(J);
	const c = hang.kit(m);
	const N = clamp(round(o.count || 2), 1, 3);
	const z = 1.32 * (1 + S(o, 'size') * 0.3);
	const y0 = waistY(m) - 0.01 + S(o, 'height') * 0.03;
	const mid = { front: 0, back: PI, left: PI / 2, right: -PI / 2 }[o.at || 'front'] ?? 0;
	const wide = /left|right/.test(o.at || '') ? 0.8 : 1.22;
	for (let i = 0; i < N; i++) {
		const h = wide - i * 0.1;
		const sag = (0.066 + 0.05 * i) * (1 + S(o, 'len') * 0.6);
		const W = Array.from({ length: 21 }, (_, j) => {
			const t = j / 20;
			return onHip(m, mid + lerp(-h, h, t), y0 - sag * 4 * t * (1 - t));
		});
		const r = hang.tape(c, pinned2(W), {
			w: 0.01,
			k: 0,
			bare: 1,
			slack: 1,
			gap: 0.0018,
			sway: [chainId(o, i), [0.22, 0.46, 0.66][i + 3 - N]],
		});
		linkRow(r, z);
		clipAt(r, 0.004, z);
		clipAt(r, r.T - 0.004, z);
	}
	// each chain has a joint of its own at the waistband, and the lowest one swings most
	const q0 = onHip(m, mid, y0);
	const out = overDone(c);
	out.addBones = [...(out.addBones || [])];
	out.springs = [...(out.springs || [])];
	for (let i = 0; i < N; i++) {
		const id = chainId(o, i);
		out.addBones.push(
			{ id, at: q0.p, parent: H('C_Hips') },
			{ id: id + '_end', at: [q0.p[0], y0 - 0.1 - i * 0.05, q0.p[2]], parent: id },
		);
		out.springs.push({
			bones: [id],
			what: 'sway',
			sway: 1,
			light: 1,
			hz: 1.9 - i * 0.15,
			damp: 0.52,
			bend: 0.26,
			ride: { follow: 0.8, firm: 1.6, carry: 0.3 },
			sag: 0.3,
			flare: 0,
			wall: [q0.n, 0.002],
		});
	}
	return out;
};
const overStrap = (J, o = {}) => {
	const m = M(J);
	const c = hang.kit(m);
	const sd = o.side === 'right' ? -1 : 1;
	const w = 0.03 * (1 + S(o, 'width') * 0.35);
	const y0 = waistY(m) - 0.004;
	const L = 0.235 * (1 + S(o, 'len') * 0.45);
	const a = sd * 1.28;
	const W = Array.from({ length: 15 }, (_, j) => onHip(m, a + (sd * 0.05 * j) / 14, y0 - (L * j) / 14));
	const r = hang.tape(c, pinned2(W), {
		w,
		k: 0.0012,
		th: 0.0034,
		r: 0,
		slack: 1,
		edge: o.edge === 0 ? undefined : 6,
	});
	clipAt(r, 0.01, 1.15);
	hang.buckle(c, r, 0.34, w * 0.5, 5);
	for (const d of [0.52, 0.6, 0.68]) {
		const Z = r.spot(d * r.T);
		Z.add(q => stud(q, Z, 0, 0, 0.0046, 0.0024, 5, 0.0014));
	}
	const E = r.spot(r.T - 0.006);
	E.add(q => {
		slab(q, E, { W: 0.009, H: w * 0.5 + 0.0014, k0: 0.0002, k1: 0.0078, r: 1, nu: 16, e: 0.4 });
		frameOf(q, E, { s: 0.0225, W: 0.015, H: 0.015, k: 0.0052, t: 0.0024, e: 1, nu: 24, r: 5 });
	});
	return overDone(c);
};
const overCross = (J, o = {}) => {
	const m = M(J);
	const c = hang.kit(m);
	const w = 0.022 * (1 + S(o, 'width') * 0.4);
	const y0 = waistY(m) - 0.004;
	const y1 = m.crotch - 0.05 - S(o, 'len') * 0.06;
	const b = o.at === 'back' ? PI : 0;
	let ring = null;
	for (const s of [1, -1]) {
		const W = Array.from({ length: 17 }, (_, j) => {
			const t = j / 16;
			return onHip(m, b + s * lerp(1.02, -0.66, t), lerp(y0, y1, t));
		});
		const r = hang.tape(c, pinned2(W), {
			w,
			k: s > 0 ? 0.0036 : 0.001,
			th: 0.003,
			r: 0,
			slack: 1,
			edge: o.edge ? 6 : undefined,
		});
		clipAt(r, 0.008);
		const E = r.spot(r.T - 0.008);
		E.add(q => {
			slab(q, E, { W: 0.008, H: w * 0.5 + 0.0018, k0: 0.0002, k1: 0.0088, r: 5, nu: 16, e: 0.5 });
			slab(q, E, { W: 0.0042, H: w * 0.3, k0: 0.008, k1: 0.0108, r: 1, nu: 12, e: 0.6 });
		});
		if (s > 0) ring = r.spot(r.T * 0.592);
	}
	ring.add(q => frameOf(q, ring, { W: w * 0.92, H: w * 0.92, k: 0.009, t: 0.0026, e: 1, nu: 28, r: 5 }));
	return overDone(c);
};
const overPouch = (J, o = {}) => {
	const m = M(J);
	const c = hang.kit(m);
	const sd = o.side === 'right' ? -1 : 1;
	const z = 1 + S(o, 'size') * 0.28;
	const w = 0.026;
	const y0 = waistY(m) - 0.04 + S(o, 'height') * 0.03;
	const r = hang.belt(c, m, a => y0 - 0.034 * cos(a - (sd * PI) / 2), {
		w,
		r: 0,
		k: 0.0014,
		th: 0.0034,
		a0: (-sd * PI) / 2,
	});
	const at = a => (((a + (sd * PI) / 2 + TAU * 2) % TAU) / TAU) * r.T;
	const Z = r.spot(at(sd * 1.42));
	Z.add(q => {
		hang.loftOn(
			q,
			Z,
			[
				[-1, 0, 0],
				[-1, 0.7, 0.62],
				[-0.96, 0.88, 0.86],
				[-0.8, 0.98, 0.98],
				[0, 1, 1],
				[0.72, 0.97, 0.95],
				[0.9, 0.88, 0.82],
				[0.97, 0.66, 0.56],
				[0.97, 0, 0],
			],
			{ y: -0.034 * z, k: 0.0165 * z, W: 0.043 * z, H: 0.042 * z, D: 0.0145 * z, nu: 32, col: 0 },
		);
		hang.shape(
			q,
			Z,
			hang.round(
				[
					[-0.046, 0.012],
					[-0.034, 0.026],
					[0, 0.03],
					[0.034, 0.026],
					[0.046, 0.012],
					[0.046, -0.016],
					[0.034, -0.03],
					[0, -0.036],
					[-0.034, -0.03],
					[-0.046, -0.016],
				],
				4,
			),
			{ z, y: -0.018 * z, k0: 0.02 * z, k1: 0.035 * z, dome: 0.0024, soft: 0.34, col: 6 },
		);
		slab(q, Z, {
			y: -0.04 * z,
			W: 0.0062 * z,
			H: 0.0062 * z,
			k0: 0.033 * z,
			k1: 0.0405 * z,
			r: 5,
			e: 1,
			nu: 16,
			dome: 0.001,
		});
		for (const x of [1, -1])
			slab(q, Z, {
				s: x * 0.027 * z,
				y: 0.001,
				W: 0.007,
				H: w * 0.5 + 0.006,
				k0: 0.0008,
				k1: 0.0115,
				r: 6,
				nu: 12,
			});
	});
	hang.buckle(c, r, at(sd * 0.1) / r.T, w * 0.5, 5);
	return overDone(c);
};
const overKeys = (J, o = {}) => {
	const m = M(J);
	const c = hang.kit(m);
	const sd = o.side === 'right' ? -1 : 1;
	const z = 1.55 * (1 + S(o, 'size') * 0.3);
	const a = sd * 1.16;
	const y0 = waistY(m) - 0.002;
	const W = Array.from({ length: 11 }, (_, j) => onHip(m, a, y0 - (0.15 * z * j) / 10));
	const r = hang.tape(c, pinned2(W), { w: 0.01, k: 0, bare: 1, slack: 1, gap: 0.001 });
	const at = d => r.spot(d * z);
	const H1 = at(0.006);
	const K1 = at(0.04);
	const R1 = at(0.068);
	H1.add(q => slab(q, H1, { W: 0.014, H: 0.009, k0: 0.0002, k1: 0.0062, r: 0, nu: 16, e: 0.4 }));
	K1.add(q => {
		frameOf(q, K1, { W: 0.0215 * z, H: 0.0115 * z, k: 0.0062, t: 0.0025 * z, e: 0.62, nu: 28, r: 5 });
		slab(q, K1, {
			s: 0.002 * z,
			y: 0.0118 * z,
			W: 0.0085 * z,
			H: 0.0036 * z,
			k0: 0.003,
			k1: 0.01,
			r: 4,
			nu: 14,
		});
	});
	R1.add(q => frameOf(q, R1, { W: 0.0125 * z, H: 0.0125 * z, k: 0.006, t: 0.0017 * z, e: 1, nu: 22, r: 5 }));
	[
		[-0.42, 0.05, 0],
		[0.02, 0.058, 1],
		[0.44, 0.046, 2],
	].forEach(([t, L, i]) => {
		const Z = r.spot(0.078 * z);
		const ct = cos(t);
		const st = sin(t);
		const Y = { map: (s, y, k) => Z.map((s * ct - y * st) * z, (s * st + y * ct) * z, k) };
		const k0 = 0.0036 + i * 0.0022;
		const col = [5, 4, 5][i];
		Z.add(q => {
			frameOf(q, Y, { s: 0.01, W: 0.0088, H: 0.0088, k: k0 + 0.001, t: 0.0022, e: 1, nu: 18, r: col });
			slab(q, Y, { s: 0.018 + L * 0.3, W: L * 0.32, H: 0.0026, k0, k1: k0 + 0.0024, r: col, nu: 14, e: 0.3 });
			for (const x of [0.44, 0.54])
				slab(q, Y, {
					s: 0.018 + L * x,
					y: 0.0046,
					W: 0.0024,
					H: 0.0036,
					k0,
					k1: k0 + 0.0024,
					r: col,
					nu: 10,
					e: 0.3,
				});
		});
	});
	return overDone(c);
};
const PLACE4 = [
	'Where',
	[
		['front', 'Front'],
		['back', 'Back'],
		['left', 'Left side'],
		['right', 'Right side'],
	],
	'front',
];
const PLACE2 = [
	'Where',
	[
		['front', 'Front'],
		['back', 'Back'],
	],
	'front',
];
// round the tail Cut as rings round an axis of their own (TA), one behind the other
const TA = [0, 0.9, -0.3];
const TR = 0.04;
const TSTEP = 0.2;
const onTail = o => (p, list, J) => {
	if (p.laid) return;
	p.laid = 1;
	p.pos = p.pos.slice();
	p.nor = p.nor.slice();
	const tails = list.filter(q => q.key === 'tail' && q.idx.length);
	const hide = i => {
		p.idx = p.idx.filter((_, k) => {
			const t = k - (k % 3);
			return round(-(p.rest[p.idx[t] * 3 + 2] - TA[2]) / TSTEP) !== i;
		});
	};
	const F = [];
	const ids = p.ids.slice();
	const si = Uint16Array.from(p.si);
	const sw = Float32Array.from(p.sw);
	const one1 = [
		...new Set(tails.flatMap(q => q.ids.map(String).filter(k => /^tail:[ab]?\d+$/.test(k) && J[k]))),
	];
	const groups = [...new Set(one1.map(k => k.replace(/\d+$/, '')))]
		.map(g =>
			one1.filter(k => k.replace(/\d+$/, '') === g).sort((a, b) => +a.match(/\d+$/)[0] - +b.match(/\d+$/)[0]),
		)
		.filter(g => g.length > 1);
	for (let i = 0; i < o.n; i++) {
		const g = groups[i % (groups.length || 1)];
		if (!g) {
			hide(i);
			continue;
		}
		const q = tails.find(t => t.ids.some(k => String(k) === g[1]));
		const W = g.map(k => J[k]);
		const cum = [0];
		for (let k = 1; k < W.length; k++) cum.push(cum[k - 1] + hypot(...sub(W[k], W[k - 1])));
		const L = cum[cum.length - 1];
		const s = clamp(0.3 + o.at * 0.22 + (groups.length > 1 ? 0 : i * 0.17), 0.08, 0.92) * L;
		let k = 1;
		while (k < W.length - 1 && cum[k] < s) k++;
		const f = clamp((s - cum[k - 1]) / (cum[k] - cum[k - 1] || 1));
		const d = norm(add(sub(W[k], W[k - 1]), sub(W[min(W.length - 1, k + 1)], W[max(0, k - 2)]), 0.5));
		let C = W[k - 1].map((v, c) => lerp(v, W[k][c], f));
		const up = norm(
			sub(
				[0, 1, 0],
				d.map(v => v * d[1]),
			),
		);
		const rt = cross(up, d);
		const NB = 48;
		const near = [];
		for (const v of new Set(q.idx)) {
			const e = [q.pos[v * 3] - C[0], q.pos[v * 3 + 1] - C[1], q.pos[v * 3 + 2] - C[2]];
			const a = e[0] * d[0] + e[1] * d[1] + e[2] * d[2];
			if (abs(a) < 0.022 && hypot(...e) < 0.17)
				near.push([
					v,
					e[0] * rt[0] + e[1] * rt[1] + e[2] * rt[2],
					e[0] * up[0] + e[1] * up[1] + e[2] * up[2],
				]);
		}
		if (near.length < 8) {
			hide(i);
			continue;
		}
		const mid = c => {
			const l = near.map(e => e[c]).sort((a, b) => a - b);
			return (l[0] + l[l.length - 1]) / 2;
		};
		const cx = mid(1);
		const cy = mid(2);
		C = add(add(C, rt, cx), up, cy);
		const bins = Array.from({ length: NB }, () => []);
		for (const e of near) {
			const x = e[1] - cx;
			const y = e[2] - cy;
			bins[((round((atan2(x, y) / TAU) * NB) % NB) + NB) % NB].push(hypot(x, y));
		}
		let R1 = bins.map((_, b) => {
			const l = [];
			for (let j = -2; j <= 2; j++) l.push(...bins[(b + j + NB) % NB]);
			l.sort((a, b) => a - b);
			return l.length ? l[floor((l.length - 1) * 0.8)] : 0;
		});
		for (let r = 0; r < NB; r++) R1 = R1.map((v, b) => v || max(R1[(b + 1) % NB], R1[(b + NB - 1) % NB]));
		for (let r = 0; r < 3; r++) R1 = R1.map((v, b) => (R1[(b + 1) % NB] + v * 2 + R1[(b + NB - 1) % NB]) / 4);
		const jw = {};
		let t0 = 0;
		for (const [v] of near)
			for (let e = v * 4; e < v * 4 + 4; e++)
				if (q.sw[e]) {
					const n = q.ids[q.si[e]];
					jw[n] = (jw[n] || 0) + q.sw[e];
					t0 += q.sw[e];
				}
		const l = Object.entries(jw)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 4);
		const t1 = l.reduce((a, b) => a + b[1], 0) || 1;
		const slot = l.map(([n]) => {
			let c = ids.findIndex(x => String(x) === n);
			if (c < 0) c = ids.push(n) - 1;
			return c;
		});
		F[i] = {
			C,
			d,
			up,
			rt,
			R1,
			NB,
			l,
			t1,
			slot,
			big: clamp((R1.reduce((a, b) => a + b, 0) / NB / 0.042) ** 0.6, 0.85, 1.55),
		};
	}
	const slack = o.slack;
	for (let v = 0; v < p.n; v++) {
		const z = -(p.rest[v * 3 + 2] - TA[2]);
		const i = round(z / TSTEP);
		const G = F[i];
		if (!G) continue;
		const x = p.rest[v * 3] - TA[0];
		const y = p.rest[v * 3 + 1] - TA[1];
		const th = atan2(x, y);
		const h = (hypot(x, y) - TR) * G.big;
		const b = ((((th / TAU) * G.NB) % G.NB) + G.NB) % G.NB;
		const b0 = floor(b) % G.NB;
		const r = lerp(G.R1[b0], G.R1[(b0 + 1) % G.NB], b - floor(b));
		const c = cos(th);
		const n = sin(th);
		const low = (1 - c) / 2;
		const R = r + 0.0012 + slack * (0.004 + 0.02 * low) + h;
		const a = (z - i * TSTEP) * G.big + slack * 0.022 * c;
		/* a thick tail gets a wider belt: G.big */ for (let k = 0; k < 3; k++)
			p.pos[v * 3 + k] = G.C[k] + G.up[k] * c * R + G.rt[k] * n * R + G.d[k] * a;
		const N = [p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]];
		for (let k = 0; k < 3; k++) p.nor[v * 3 + k] = G.rt[k] * N[0] + G.up[k] * N[1] - G.d[k] * N[2];
		for (let e = 0; e < 4; e++) {
			si[v * 4 + e] = G.l[e] ? G.slot[e] : 0;
			sw[v * 4 + e] = G.l[e] ? G.l[e][1] / G.t1 : 0;
		}
	}
	p.ids = ids;
	p.si = si;
	p.sw = sw;
	p.seated = 1;
};
const tailBelt =
	kind =>
	(J, o = {}) => {
		const m = M(J);
		const c = new Kit(m);
		const n = clamp(round(o.count || 1), 1, 2);
		const w = (kind === 'cuff' ? 0.016 : 0.026) * (1 + S(o, 'width') * 0.4);
		const wt = [[H('C_Hips'), 1]];
		for (let i = 0; i < n; i++) {
			const z0 = TA[2] - i * TSTEP;
			const at = (a, s, k) => [TA[0] + (TR + k) * sin(a), TA[1] + (TR + k) * cos(a), z0 - s];
			const b0 = [TA[0], TA[1], z0];
			const spotT = a => ({ map: (s, y, k) => at(a + s / TR, y, k), add: fn => c.add(fn, wt, b0) });
			const rim =
				kind === 'cuff'
					? [
							[-0.5, 0.001],
							[-0.5, 0.0046],
							[-0.36, 0.0066],
							[0.36, 0.0066],
							[0.5, 0.0046],
							[0.5, 0.001],
						]
					: [
							[-0.5, 0.0004],
							[-0.5, 0.0026],
							[-0.43, 0.0036],
							[0.43, 0.0036],
							[0.5, 0.0026],
							[0.5, 0.0004],
						];
			c.sheet({
				nu: 56,
				nv: 5,
				wrap: 1,
				inn: 0,
				top: false,
				bot: false,
				sg: 1,
				c: null,
				r: (u, v) => (kind === 'cuff' ? 5 : 0),
				w: () => wt,
				P: (u, v) => {
					const [s, k] = rim[round(v * 5)];
					return based(at(TAU * u, s * w, k), b0);
				},
			});
			if (kind === 'cuff') {
				const Z = spotT(PI);
				Z.add(q => {
					slab(q, Z, { W: 0.006, H: 0.0042, k0: 0.005, k1: 0.01, r: 5, nu: 14 });
					frameOf(q, Z, { W: 0.012, H: 0.012, k: 0.015, t: 0.0019, e: 1, nu: 22, r: 5 });
				});
				continue;
			}
			const a0 = 0.62;
			const Z = spotT(a0);
			Z.add(q => {
				frameOf(q, Z, { W: 0.0125, H: w / 2 + 0.0042, k: 0.0062, t: 0.0022, nu: 18, r: 5 });
				barOf(q, Z, { s0: -0.0115, s1: 0.0125, y0: 0, y1: 0, k: 0.0074, t: 0.0015, r: 5 });
			});
			const Y = spotT(a0 + 0.62);
			Y.add(q => slab(q, Y, { W: 0.0042, H: w / 2 + 0.0022, k0: 0.003, k1: 0.0066, r: 1, nu: 14, e: 0.4 }));
			if (kind === 'studs')
				for (let k = 0; k < 9; k++) {
					const a = a0 + 1.05 + k * 0.56;
					const Q = spotT(a);
					Q.add(q => stud(q, Q, 0, 0, 0.0036, 0.0052, 5, 0.0044));
				}
			else
				for (const k of [1, 2, 3]) {
					const Q = spotT(a0 - 0.28 - k * 0.2);
					Q.add(q => stud(q, Q, 0, 0, 0.003, 0.0017, 2, 0.0008));
				}
		}
		return finish(
			c,
			'tail',
			'trunk',
			99,
			{},
			{
				reg: 'tape',
				settle: onTail({ n, at: S(o, 'at'), slack: kind === 'cuff' ? 0 : clamp(o.slack ?? 0.45) }),
			},
		);
	};
const TAILO = { count: many(1, 2), at: ['Along the tail', -1, 1, 0] };
export const TRIM = {
	tail: {
		belt: it('Belt', tailBelt('belt'), 'width', TAN, { ...TAILO, slack: ['Loose', 0, 1, 0.45] }),
		studs: it('Studded belt', tailBelt('studs'), 'width', DARK, { ...TAILO, slack: ['Loose', 0, 1, 0.45] }),
		cuff: it(
			'Metal ring',
			tailBelt('cuff'),
			'width',
			['#e8b84a', '#e8b84a', '#8a6a20', '#ffffff', '#e8b84a'],
			TAILO,
		),
	},
	over: {
		chains: it(
			'Hanging chains',
			overChains,
			'height len size',
			['#2a2d36', '#5b6070', '#15161d', '#ff5a3c', '#d4d8e4'],
			{ count: many(2, 3), at: PLACE4 },
		),
		strap: it('Strap with a ring', overStrap, 'hip len width edge', TAN),
		cross: it('Crossed garters', overCross, 'len width edge', DARK, { at: PLACE2 }),
		pouch: it('Pouch strap', overPouch, 'hip height size', TAN),
		keys: it('Keys on a clip', overKeys, 'hip size', ['#a3203a', '#5b6070', '#15161d', '#ffd98a', '#d4d8e4']),
	},
	straps: {
		thigh: it('Thigh strap', thighStrap(1, 0.6), 'side height width edge clip'),
		double: it('Double thigh strap', thighStrap(2, 0.56), 'side height width edge clip', DARK, {
			count: many(2, 3),
		}),
		pouch: it('Thigh pouch', thighPouch, 'side height width size', TAN),
		holster: it('Thigh holster', holster, 'side height size', TAN),
		drop: it('Drop straps', dropStraps, 'side height width'),
		shin: it('Shin straps', shinStraps, 'side height width edge', DARK, { count: many(3, 4) }),
		knees: it('Knee pads', kneePads, 'side size', ['#2a2d36', '#5b6070', '#1c1e26', '#ffd21f', '#d4d8e4']),
		band: it('Arm band', armBand, 'side height width', RED),
		arm: it('Upper-arm strap', armStrap, 'side height width edge', DARK, { count: many(1, 3) }),
		cuffs: it('Wrist cuffs', cuffs(0), 'side height width', TAN),
		spikes: it('Spiked cuffs', cuffs(1), 'side height width'),
		bandage: it('Bandage', bandage, 'at side height width', [
			'#eceaf2',
			'#c9c6d6',
			'#b9b6c6',
			'#c9c6d6',
			'#d4d8e4',
		]),
	},
	waist: {
		tied: it('Tied jacket', tied, 'height len flare', BRIGHT),
		half: it('Half skirt', halfSkirt, 'height len flare open pleat', BRIGHT),
		tails: it('Coat tails', coatTails, 'height len flare', [
			'#2a2d36',
			'#d8c08a',
			'#a3203a',
			'#ffb42e',
			'#d8c08a',
		]),
		drape: it('Side drape', sideDrape, 'hip height len flare', RED),
		sash: it('Sash', sash, 'hip height len width', RED),
		bow: it('Big back bow', backBow, 'height len size', RED),
		belts: it('Crossed belts', crossBelts, 'height width edge', TAN),
		chains: it('Chain loops', chains, 'hip height len size', DARK, { count: many(2, 3) }),
		utility: it('Utility belt', utility, 'height width size', TAN, { count: many(4, 5) }),
		tools: it('Tool bag', toolBag, 'hip height size', TAN),
	},
	legs: {
		stockings: it('Long socks', legwear(), 'side len', INK),
		twotone: it('Two-tone socks', legwear({ split: 'panel' }), 'side split len', [
			'#23252f',
			'#a3203a',
			'#15161d',
			'#ffd98a',
			'#d4d8e4',
		]),
		torn: it('Torn tights', legwear({ full: 1, torn: 1 }), 'side', [
			'#2f3340',
			'#2f3340',
			'#23252f',
			'#5b6070',
			'#d4d8e4',
		]),
		net: it('Net stockings', legwear({ net: 1 }), 'side len', [
			'#23252f',
			'#23252f',
			'#15161d',
			'#5b6070',
			'#d4d8e4',
		]),
		warmers: it('Leg warmers', warmers, 'side len flare', [
			'#eceaf2',
			'#ff5a3c',
			'#b9b6c6',
			'#ff5a3c',
			'#d4d8e4',
		]),
		spats: it('Spats', spats, 'side len', ['#eceaf2', '#2a2d36', '#b9b6c6', '#ffb42e', '#d8c08a']),
		greaves: it('Boot plates', greaves, 'side size', ['#5b6480', '#a9b0c4', '#2a2d36', '#3ce0d0', '#d4d8e4']),
	},
	chest: {
		braces: it('Suspenders', suspenders, 'back width edge'),
		cross: it('Cross-body strap', crossStrap, 'hip width pouch edged', TAN),
		rig: it('Chest rig', chestRig, 'size'),
		cincher: it('Waist cincher', cincher, 'len', TAN),
		cape: it('One-shoulder cape', sideCape, 'hip len flare', RED),
		ribbon: it('Back ribbon', backRibbon, 'height len size', RED),
	},
};
// The same choice on the same body is only cut once
const CUT = new Map();
export const cached = (T, extra = () => '') => {
	for (const g in T)
		for (const k in T[g]) {
			const e = T[g][k];
			const f = e.make;
			e.make = (J, o = {}) => {
				const key = [g, k, JSON.stringify(o), ctx.bodies.get(J)?.name, extra(k, J)].join('|');
				let r = CUT.get(key);
				if (r) CUT.delete(key);
				else {
					r = f(J, o);
					if (r?.later)
						return [
							{
								later: () =>
									e
										.make(J, o)
										.filter(p =>
											p.later ? console.error(g + '.' + k + ' still waits in the late round, left out') : 1,
										)
										.map(p => ({ ...p, key: undefined })),
							},
						];
					r = [].concat(r);
				}
				CUT.set(key, r);
				if (CUT.size > 90) CUT.delete(CUT.keys().next().value);
				return r.map(p => ({ ...p }));
			};
		}
	return T;
}; // cut once everything else is on; without a key of its own it takes the slot's
cached(TRIM, (k, J) =>
	k === 'cape' ? sleeveGap(M(J)) : k === 'ribbon' ? (ctx.late || 0) + ' ' + hoodLow().toFixed(3) : '',
);
// for z/trinkets.js
export const KIT = {
	snug,
	Kit,
	M,
	S,
	sideOf,
	wrapA,
	add,
	sub,
	norm,
	cross,
	based,
	LEGAT,
	ARMAT,
	TRUNK,
	NEAR,
	band,
	spot,
	outline,
	slab,
	frameOf,
	barOf,
	stud,
	buckleOn,
	clipOn,
	pouchOn,
	bowOn,
	ribbon,
	shoulderPath,
	FACE,
	finish,
	it,
	sl,
	many,
	OPT,
};
export const CLOTHKIT = {
	sitJoints,
	lapJoints,
	folds,
	foldAt,
	painted,
	hides,
	within,
	turn1,
	ribbonEnd,
	waistY,
	swing,
	sleeveGap,
};

const flatOnly = (q, y0) => {
	const X = q.pos;
	const I = [];
	for (let t = 0; t < q.idx.length; t += 3) {
		const a = q.idx[t] * 3;
		const b = q.idx[t + 1] * 3;
		const c = q.idx[t + 2] * 3;
		if (max(X[a + 1], X[b + 1], X[c + 1]) > y0) {
			if (q.nor[a + 1] + q.nor[b + 1] + q.nor[c + 1] < 1.35) continue;
		}
		I.push(q.idx[t], q.idx[t + 1], q.idx[t + 2]);
	}
	return { ...q, idx: I };
};
export function figure(p, list, J, lo, hi) {
	const m = measure(list.find(bodyP).src);
	const ax = axes(J);
	const j = n => J[H(n)];
	const S0 = j('L_UpperArm');
	const E = j('L_LowerArm');
	const tr = [j('C_UpperChest'), j('C_Spine'), j('C_Hips')];
	const L = list
		.filter(
			q =>
				q !== p &&
				q.key !== p.key &&
				q.idx.length &&
				q.space !== 'head' &&
				(UNDER.trunk(q) || (q.key === 'neck' && q.kind === 'cloth')) &&
				(q.layer ?? 0) < p.layer,
		)
		.map(q => {
			if (!q.hold) return q;
			const I = [];
			for (let i = 0; i < q.idx.length; i += 3)
				if (!(q.hold[q.idx[i]] && q.hold[q.idx[i + 1]] && q.hold[q.idx[i + 2]]))
					I.push(q.idx[i], q.idx[i + 1], q.idx[i + 2]);
			return { ...q, idx: I };
		});
	const T = outside(L, ax, 'trunk', m, lo - 0.02, hi + 0.02, 1, { hull: 1 });
	const D = [];
	for (const q of list)
		if (bodyP(q) || (q.kind === 'cloth' && /^(top|outer)$/.test(q.key)))
			for (let i = 0; i < q.n * 3; i += 9) {
				const f = (q.pos[i] - S0[0]) / (E[0] - S0[0]);
				if (f < 0.1 || f > 0.92) continue;
				const d = hypot(q.pos[i + 1] - lerp(S0[1], E[1], f), q.pos[i + 2] - lerp(S0[2], E[2], f));
				if (d < 0.17) D.push(d);
			}
	D.sort((a, b) => a - b);
	const top = crown(
		L.filter(q => q.key !== 'legs').map(q => flatOnly(q, j('C_Neck')[1] - 0.02)),
		[[0, j('C_Neck')[1] + 0.02, 0]],
	);
	const PB = new Map();
	const pk = (y, a) => round(y / 0.02) * 64 + (round((a / TAU + 1) * 48) % 48);
	for (const q of list)
		if (/^(back|backpiece)$/.test(q.key) && q.kind === 'cloth' && (q.layer ?? 0) <= p.layer)
			for (const v of q.idx) {
				const [y, a, r] = ax.trunk.to(q.pos[v * 3], q.pos[v * 3 + 1], q.pos[v * 3 + 2]);
				for (const e of [-1, 0, 1]) {
					const k = pk(y, a) + e;
					if (!(PB.get(k) >= r)) PB.set(k, r);
				}
			}
	return {
		nk: j('C_Neck'),
		sh: S0,
		kn: j('L_LowerLeg'),
		an: j('L_Foot'),
		hip: j('C_Hips'),
		up: j('L_UpperLeg'),
		arm: D.length ? D[floor(D.length * 0.97)] : 0.05,
		z: y => lay3(...tr, y)[2],
		r: (a, y) => T(y, a),
		top: (x, z) => top.at(x, z),
		pack: (a, y) => PB.get(pk(y, a)) || 0,
		m,
	};
}
// The lower edge of a raised hood lies on the outside of the cape it belongs to
export function layOutside(p, on, J, list) {
	if (!on.length) return;
	const m = measure(list.find(bodyP).src);
	const ax = axes(J);
	const { to, out } = ax.trunk;
	const nk = J[H('C_Neck')][1];
	const X = p.pos;
	const lo = nk - 0.14;
	const hi = nk + 0.06;
	const T = outside(on, ax, 'trunk', m, lo, hi, 1, {});
	let top = -9;
	for (const q of on) for (const v of q.idx) top = max(top, q.pos[v * 3 + 1]);
	const NB = 36;
	const HB = 0.012;
	const NR = 18;
	const y0 = lo - 0.02;
	const near = new Float32Array(NB * NR).fill(9);
	const far = new Float32Array(NB * NR).fill(-9);
	const low = new Float32Array(NB).fill(9);
	const bin = a => (round((a / TAU) * NB) + NB) % NB;
	const row = y => clamp(round((y - y0) / HB), 0, NR - 1);
	for (const v of p.idx) {
		const [y, a, r] = to(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]);
		const b = bin(a);
		if (y < low[b]) low[b] = y;
		if (y > top + 0.03) continue;
		const k = row(y) * NB + b;
		if (r < near[k]) near[k] = r;
		if (r > far[k]) far[k] = r;
	}
	const D = new Float32Array(NB * NR);
	for (let j = 0; j < NR; j++)
		for (let b = 0; b < NB; b++) {
			const k = j * NB + b;
			if (far[k] < 0) continue;
			const y = y0 + j * HB;
			const a = (b / NB) * TAU;
			const t = T(clamp(y, lo, hi), a);
			const edge = min(low[b], low[(b + 1) % NB], low[(b + NB - 1) % NB]);
			const dip = smooth(edge + 0.018, edge + 0.004, y);
			D[k] = lerp(max(0, t + 0.005 - near[k]), t - 0.006 - far[k], dip) * smooth(top + 0.015, top - 0.015, y);
		}
	for (let q = 0; q < 2; q++) {
		const C = D.slice();
		for (let j = 0; j < NR; j++)
			for (let b = 0; b < NB; b++) {
				const k = j * NB + b;
				if (far[k] < 0) continue;
				let w = 2;
				let v = C[k] * 2;
				for (const n of [j * NB + ((b + 1) % NB), j * NB + ((b + NB - 1) % NB), k + NB, k - NB])
					if (n >= 0 && n < C.length && far[n] > 0) {
						w++;
						v += C[n];
					}
				D[k] = v / w;
			}
	}
	const at = (y, a) => {
		const f = clamp((y - y0) / HB, 0, NR - 1.001);
		const g = ((((a / TAU) % 1) + 1) % 1) * NB;
		const j = floor(f);
		const b = floor(g) % NB;
		const u = g - floor(g);
		const t = f - j;
		const d = (r, c) => {
			const k = r * NB + (c % NB);
			return far[k] > 0 ? D[k] : far[j * NB + b] > 0 ? D[j * NB + b] : 0;
		};
		return lerp(lerp(d(j, b), d(j, b + 1), u), lerp(d(j + 1, b), d(j + 1, b + 1), u), t);
	};
	for (let i = 0; i < p.n * 3; i += 3) {
		const [y, a] = to(X[i], X[i + 1], X[i + 2]);
		if (y > top + 0.015) continue;
		const o = out(a, 1);
		const d = clamp(at(y, a), -0.05, 0.05);
		X[i] += o[0] * d;
		X[i + 2] += o[2] * d;
	}
}

hang.sit = {
	joints: key =>
		sitJoints(key, J => {
			const a = J[key + ':0:0'];
			const e = J[key + ':0:4_end'] || J[key + ':0:3'];
			const L = a && e ? a[1] - e[1] : 0;
			return L > 0.05 ? Math.acos(clamp((a[1] - J[H('L_UpperLeg')][1]) / L, 0.1, 0.95)) / (PI / 2) : 0.8;
		}),
	settle: (p, list, J) => {
		const k = 'sit_' + p.press;
		const id = new RegExp('^' + p.press + ':');
		const a = J[p.press + ':0:0'];
		if (!a || !J[k + 'C']) return;
		const m = measure(list.find(bodyP).src);
		const ax = axes(J);
		const { to, out } = ax.trunk;
		const mine = p.ids.map(n => id.test(n));
		const V = [];
		for (let v = 0; v < p.n; v++) {
			let t = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) if (mine[p.si[e]]) t += p.sw[e];
			if (t > 0.3) V.push(v);
		}
		if (V.length) {
			let lo = 9;
			let hi = -9;
			for (const v of V) {
				lo = min(lo, p.pos[v * 3 + 1]);
				hi = max(hi, p.pos[v * 3 + 1]);
			}
			const [, a0] = to(...a);
			const o = out(a0, 1);
			const T = outside(
				list.filter(
					q =>
						q !== p &&
						q.idx.length &&
						!q.trim &&
						UNDER.trunk(q) &&
						q.key !== 'belt' &&
						(q.layer ?? 0) < p.layer,
				),
				ax,
				'trunk',
				m,
				lo - 0.03,
				hi + 0.03,
				1,
				{ win: 0.012, fall: 0.35, climb: 9 },
			);
			const inner = new Map();
			for (const v of V) {
				const y = round(p.pos[v * 3 + 1] / 0.01);
				const r = to(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2])[2];
				inner.set(y, min(inner.get(y) ?? 9, r));
			}
			const r0 = min(...inner.values());
			const by = y => max(0, T(y, a0) + 0.003 - r0) * smooth(hi + 0.002, hi - 0.035, y);
			for (const v of V) {
				const d = by(p.pos[v * 3 + 1]);
				p.pos[v * 3] += o[0] * d;
				p.pos[v * 3 + 2] += o[2] * d;
			}
			for (const n in J)
				if (id.test(n)) {
					const d = by(J[n][1]);
					J[n] = [J[n][0] + o[0] * d, J[n][1], J[n][2] + o[2] * d];
				}
		}
		const b = J[p.press + ':0:0'];
		J[k + 'C'] = b.slice();
		J[k + 'C_end'] = [b[0], b[1] - 0.1, b[2]];
		for (const T of ['L', 'R']) {
			const u = J[H(T + '_UpperLeg')];
			J[k + T] = u.slice();
			J[k + T + '_end'] = [u[0], u[1] - 0.1, u[2]];
		}
	},
};

hang.lay = (p, list, J) => {
	if (!p.idx.length || p.laid) return;
	p.laid = 1;
	const m = measure(list.find(bodyP).src);
	Object.assign(p, { reg: 'trunk', win: 0.014, hull: 1, crest: 1 });
	p.nor = p.nor.slice();
	seatOne(p, list, axes(J), m, J);
};

hang.ends = (p, list, J) => {
	if (!p.idx.length || p.laid) return;
	p.laid = 1;
	for (const q of list) if (q.key === 'back' && q.settle === hang.lay) hang.lay(q, list, J);
	const m = measure(list.find(bodyP).src);
	Object.assign(p, { reg: 'trunk', win: 0.012, hull: 1, fall: 0.35, climb: 1.6, room: 0.01, pinned: 1 });
	p.nor = p.nor.slice();
	seatOne(p, list, axes(J), m, J);
};

// way: points of the line as cut, { p, n, pin, x }
const fr32 = Math.fround;
const tkey = b => round(fr32(b[0]) * 2e4) + ',' + round(fr32(b[1]) * 2e4) + ',' + round(fr32(b[2]) * 2e4);
hang.kit = m => new Kit(m);
hang.tape = (c, way, o) => {
	const notes = new Map();
	const r = ribbon(c, way, { th: 0.0032, ...o, note: (f, d) => notes.set(tkey(f.b), { ...f, d }) });
	(c.tapes ||= []).push({
		way,
		notes,
		w: o.w,
		wide: o.wide,
		gap: o.gap ?? 0.0026,
		slack: o.slack,
		sway: o.sway,
		stretch: o.bare && o.slack ? r.T : 0,
	});
	return r;
};
// a plain buckle at the share d of the way, h: half the width of the strap there
hang.buckle = (c, r, d, h, col = 5) => {
	const Z = r.spot(d * r.T);
	Z.add(q => {
		frameOf(q, Z, { W: 0.0085, H: h + 0.003, k: 0.0062, t: 0.0019, nu: 16, r: col });
		barOf(q, Z, { s0: 0, s1: 0, y0: -h - 0.002, y1: h + 0.002, k: 0.007, t: 0.0015, r: col });
	});
};
// the worn surface as points with the way they face, in a grid of cells with plain number arrays
function wornGrid(p, list, y0, y1) {
	const C = 0.018;
	const xm = 0.46;
	const zm = 0.4;
	const z00 = J0z(list);
	const nx = ceil((2 * xm) / C);
	const nz = ceil((2 * zm) / C);
	const ny = ceil((y1 - y0) / C) + 1;
	const head = new Int32Array(nx * ny * nz).fill(-1);
	const next = [];
	const D = [];
	const Q = [];
	const own = [];
	for (const q of list) {
		if (
			q === p ||
			q.key === p.key ||
			!q.idx.length ||
			!UNDER.trunk(q) ||
			!(q.trim ? q.seated && q.layer <= p.layer : (q.layer ?? 0) < p.layer)
		)
			continue;
		const SL = sleeved(q);
		const X = q.pos;
		const N = q.nor;
		const qi = Q.push(q) - 1;
		const step = bodyP(q) ? 0.011 : 0.009;
		const I = q.idx;
		for (let t = 0; t < I.length; t += 3) {
			const va = I[t];
			const vb = I[t + 1];
			const vd = I[t + 2];
			if ((SL[va] && SL[vb] && SL[vd]) || (q.hold && q.hold[va] && q.hold[vb]) /* under a lowered hood */)
				continue;
			const a = va * 3;
			const b = vb * 3;
			const d = vd * 3;
			const ya = X[a + 1];
			const yb = X[b + 1];
			const yd = X[d + 1];
			if ((ya < y0 && yb < y0 && yd < y0) || (ya > y1 && yb > y1 && yd > y1)) continue;
			const e2 = max(
				(X[a] - X[b]) ** 2 + (ya - yb) ** 2 + (X[a + 2] - X[b + 2]) ** 2,
				(X[a] - X[d]) ** 2 + (ya - yd) ** 2 + (X[a + 2] - X[d + 2]) ** 2,
				(X[b] - X[d]) ** 2 + (yb - yd) ** 2 + (X[b + 2] - X[d + 2]) ** 2,
			);
			const n = clamp(ceil(sqrt(e2) / step), 1, 12);
			for (let u = 0; u <= n; u++)
				for (let r = 0; r <= n - u; r++) {
					const f = u / n;
					const g = r / n;
					const h = 1 - f - g;
					const y = ya * h + yb * f + yd * g;
					const cy = floor((y - y0) / C);
					if (cy < 0 || cy >= ny) continue;
					const x = X[a] * h + X[b] * f + X[d] * g;
					const z = X[a + 2] * h + X[b + 2] * f + X[d + 2] * g;
					const cx = floor((x + xm) / C);
					const cz = floor((z - z00 + zm) / C);
					if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) continue;
					let m0 = N[a] * h + N[b] * f + N[d] * g;
					let m1 = N[a + 1] * h + N[b + 1] * f + N[d + 1] * g;
					let m2 = N[a + 2] * h + N[b + 2] * f + N[d + 2] * g;
					const l = sqrt(m0 * m0 + m1 * m1 + m2 * m2) || 1;
					const k = (cx * ny + cy) * nz + cz;
					next.push(head[k]);
					head[k] = next.length - 1;
					D.push(x, y, z, m0 / l, m1 / l, m2 / l);
					own.push(qi, h >= f && h >= g ? va : f >= g ? vb : vd);
				}
		}
	}
	const cell = (x, y, z, w, fn) => {
		const cx = floor((x + xm) / C);
		const cy = floor((y - y0) / C);
		const cz = floor((z - z00 + zm) / C);
		for (let a = max(0, cx - w); a <= min(nx - 1, cx + w); a++)
			for (let b = max(0, cy - w); b <= min(ny - 1, cy + w); b++)
				for (let e = max(0, cz - w); e <= min(nz - 1, cz + w); e++)
					for (let k = head[(a * ny + b) * nz + e]; k >= 0; k = next[k]) fn(k);
	};
	return { D, Q, own, cell };
}
const J0z = list => {
	const b = list.find(bodyP);
	let z = 0;
	let n = 0;
	for (let v = 0; v < b.pos.length; v += 48) {
		z += b.pos[v + 2];
		n++;
	}
	return z / (n || 1);
};
function layTape(tape, W0, near, J, held, others = []) {
	let { D, Q, own, cell } = near;
	const cum = [0];
	for (let i = 1; i < W0.length; i++) cum.push(cum[i - 1] + hypot(...sub(W0[i].p, W0[i - 1].p)));
	const T = cum[cum.length - 1];
	const N1 = clamp(round(T / 0.014 / 4), 5, 23) * 4;
	const hp = J[H('C_Hips')];
	const uc = J[H('C_UpperChest')];
	const ys = J[H('L_UpperArm')][1];
	const zc = y => hp[2] + (uc[2] - hp[2]) * clamp((y - hp[1]) / (uc[1] - hp[1]));
	// an end that lies on whatever is worn: the outermost cloth in its own direction
	const onto = b => {
		const o = norm([b[0], 0, b[2] - zc(b[1])]);
		let h = -9;
		for (const e of [-0.03, 0, 0.03])
			cell(b[0] + o[0] * e, b[1], b[2] + o[2] * e, 1, k => {
				k *= 6;
				const x = D[k] - b[0];
				const y = D[k + 1] - b[1];
				const z = D[k + 2] - b[2];
				const t = x * o[0] + z * o[2];
				if (D[k + 3] * o[0] + D[k + 5] * o[2] > 0.2 && x * x + y * y + z * z - t * t < 0.0001) h = max(h, t);
			});
		return h > -8 ? add(b, o, h + tape.gap) : b;
	};
	const way = t => {
		const d = t * T;
		let k = 1;
		while (k < W0.length - 1 && cum[k] < d) k++;
		const f = clamp((d - cum[k - 1]) / (cum[k] - cum[k - 1] || 1));
		const A = W0[k - 1];
		const B = W0[k];
		return [
			A.p[0] + (B.p[0] - A.p[0]) * f,
			A.p[1] + (B.p[1] - A.p[1]) * f,
			A.p[2] + (B.p[2] - A.p[2]) * f,
			lerp(A.x || 0, B.x || 0, f),
			lerp(A.y || 0, B.y || 0, f),
		];
	};
	const pin0 = W0[0].pin;
	const pin1 = W0[W0.length - 1].pin;
	const hw = tape.w / 2;
	let n = N1 / 4;
	let P = [];
	let left = 0;
	const first = pin0 === 2 ? onto(W0[0].p) : W0[0].p;
	const last = pin1 === 2 ? onto(W0[W0.length - 1].p) : W0[W0.length - 1].p;
	let NN = [];
	let G = [];

	const xs = J[H('L_UpperArm')][0];
	const run = others.map(o =>
		o.P.map((_, j) => norm(sub(o.P[min(o.P.length - 1, j + 1)], o.P[max(0, j - 1)]))),
	);
	let way1 = 0;
	const aside = (q, M, t, u, sd, k) => {
		let b = -1;
		let bj = 0;
		let d0 = 0.0049;
		for (let a = 0; a < others.length; a++) {
			const O = others[a].P;
			for (let j = 0; j < O.length; j++) {
				const e = (q[0] - O[j][0]) ** 2 + (q[1] - O[j][1]) ** 2 + (q[2] - O[j][2]) ** 2;
				if (e < d0) {
					d0 = e;
					b = a;
					bj = j;
				}
			}
		}
		if (b < 0) return 0;
		const T1 = run[b][bj];
		if (abs(T1[0] * t[0] + T1[1] * t[1] + T1[2] * t[2]) < 0.75) return 0;
		const c = norm(cross(M, t));
		const O = others[b].P[bj];
		const d = (q[0] - O[0]) * c[0] + (q[1] - O[1]) * c[1] + (q[2] - O[2]) * c[2];
		const need = hw * (tape.wide ? tape.wide(u) : 1) + others[b].hw[bj] + 0.003;
		const f = (pin0 === 1 ? smooth(0, 0.1, u) : 1) * (pin1 === 1 ? smooth(1, 0.9, u) : 1);
		if (sd * d >= need) return 0;
		return c.map(v => v * (sd * need - d) * k * f);
	};
	const guide = () => {
		G = Array.from({ length: n + 1 }, (_, i) => way(i / n));
		if (!others.length) return;
		const move = sd =>
			G.map((g, i) =>
				aside(
					g,
					norm([g[0], max(0, g[1] - ys + 0.05) * 3, g[2] - zc(g[1])]),
					norm(sub(G[min(n, i + 1)], G[max(0, i - 1)])),
					i / n,
					sd,
					1,
				),
			);
		const cost = l =>
			l.reduce((a, m, i) => {
				if (!m) return a;
				const x = abs(G[i][0] + m[0]);
				return (
					a + hypot(...m) + (G[i][1] > ys - 0.08 ? max(0, x - xs + 0.004) * 20 + max(0, 0.05 - x) * 20 : 0)
				);
			}, 0);
		let l;
		if (!way1) {
			const A = move(1);
			const B = move(-1);
			const a = cost(A);
			const b = cost(B);
			way1 = a <= b ? 1 : -1;
			l = way1 > 0 ? A : B;
		} else l = move(way1);
		G = G.map((g, i) => (l[i] ? [g[0] + l[i][0], g[1] + l[i][1], g[2] + l[i][2], g[3], g[4]] : g));
	};
	guide();
	for (let i = 0; i <= n; i++) {
		const b = G[i];
		P.push(
			i === 0 && pin0
				? first.slice()
				: i === n && pin1
					? last.slice()
					: add(b, norm([b[0], max(0, b[1] - ys + 0.05) * 3, b[2] - zc(b[1])]), 0.04),
		);
	}
	const face = () => {
		NN = P.map(q => {
			const t = smooth(ys - 0.07, ys + 0.01, q[1]);
			return norm([q[0] * (1 - t * 0.8), 0.02 + t * 0.14, q[2] - zc(q[1])]);
		});
	};
	face();
	const dir = i => norm(sub(P[min(n, i + 1)], P[max(0, i - 1)]));
	const push = (i, soft, edges, turn) => {
		if ((i === 0 && pin0) || (i === n && pin1)) return 0;
		const M = NN[i];
		const q0 = P[i];
		const s = edges ? norm(cross(M, dir(i))) : null;
		const wd = edges ? hw * (tape.wide ? tape.wide(i / n) : 1) : 0;
		let best = 0;
		let b0 = 0;
		let b1 = 0;
		let b2 = 0;
		let s0 = 0;
		let s1 = 0;
		let s2 = 0;
		let w = 0;
		for (let e = edges ? -1 : 0; e <= (edges ? 1 : 0); e++) {
			const x = q0[0] + (s ? s[0] * wd * e : 0);
			const y = q0[1] + (s ? s[1] * wd * e : 0);
			const z = q0[2] + (s ? s[2] * wd * e : 0);
			cell(x, y, z, 1, k => {
				k *= 6;
				const n0 = D[k + 3];
				const n1 = D[k + 4];
				const n2 = D[k + 5];
				if (n0 * M[0] + n1 * M[1] + n2 * M[2] < 0.45) return;
				if (n0 * D[k] + max(0, n1) * 0.03 + n2 * (D[k + 2] - zc(D[k + 1])) <= 0) return;
				const dx = x - D[k];
				const dy = y - D[k + 1];
				const dz = z - D[k + 2];
				const h = dx * n0 + dy * n1 + dz * n2;
				const l2 = dx * dx + dy * dy + dz * dz - h * h;
				if (turn && l2 < 0.0004 && h < 0.03 && h > -0.03) {
					const g = Math.exp(-l2 / 0.00016);
					s0 += n0 * g;
					s1 += n1 * g;
					s2 += n2 * g;
					w += g;
				}
				if (l2 > 0.0001 || h < -0.035) return;
				const d = tape.gap - h;
				if (d > best) {
					best = d;
					b0 = n0;
					b1 = n1;
					b2 = n2;
				}
			});
		}
		if (w > 0.01) {
			const l = sqrt(s0 * s0 + s1 * s1 + s2 * s2) || 1;
			NN[i] = norm([M[0] * 0.5 + (s0 / l) * 0.5, M[1] * 0.5 + (s1 / l) * 0.5, M[2] * 0.5 + (s2 / l) * 0.5]);
		}
		const fr = (i / n) * N1;
		const fe = N1 - fr;
		const free = pin0 === 1 && fr < 3 ? fr / 3 : pin1 === 1 && fe < 3 ? fe / 3 : 1;
		/* between body and item the strap hangs free */ if (best > 0) {
			const m = norm([b0 + NN[i][0] * 0.6, b1 + NN[i][1] * 0.6, b2 + NN[i][2] * 0.6]);
			P[i] = add(q0, m, best * soft * free);
		}
		return free < 1 ? 0 : best;
	};
	// slack: it is not pulled tight
	if (tape.slack) {
		n = N1;
		guide();
		const O = G.map(b => norm([b[0], 0, b[2] - zc(b[1])]));
		const H1 = G.map((b, i) => {
			const o = O[i];
			let h = -9;
			for (let e = -0.03; e < 0.25; e += 0.03)
				cell(b[0] + o[0] * e, b[1], b[2] + o[2] * e, 1, k => {
					k *= 6;
					const x = D[k] - b[0];
					const y = D[k + 1] - b[1];
					const z = D[k + 2] - b[2];
					const t = x * o[0] + z * o[2];
					if (D[k + 3] * o[0] + D[k + 5] * o[2] > 0.1 && x * x + y * y + z * z - t * t < 0.00014)
						h = max(h, t);
				});
			return h;
		});
		let near1 = 0;
		for (let i = 0; i <= n; i++) {
			if (H1[i] > -8) near1 = H1[i];
			else H1[i] = i ? near1 : (H1.find(h => h > -8) ?? 0);
		}
		const M1 = H1.map((_, i) => {
			let v = -9;
			for (let j = -3; j <= 3; j++) v = max(v, H1[clamp(i + j, 0, n)] - 0.0006 * j * j);
			return v;
		});
		const H2 = M1.map((_, i) => {
			let t = 0;
			for (let j = -3; j <= 3; j++) t += M1[clamp(i + j, 0, n)];
			return max(t / 7, H1[i]);
		});
		P = G.map((b, i) => add([b[0], b[1], b[2]], O[i], H2[i] + tape.gap));
		NN = O;
	}
	const ROUNDS = [34, 22, 16];
	for (let lv = tape.slack ? 3 : 0; lv < 3; lv++) {
		if (lv) {
			const O = P;
			n *= 2;
			P = Array.from({ length: n + 1 }, (_, i) =>
				i % 2 ? O[i >> 1].map((v, c) => (v + O[(i >> 1) + 1][c]) / 2) : O[i >> 1],
			);
			guide();
			face();
		}
		const R = ROUNDS[lv];
		for (let r = 0; r < R; r++) {
			const O = P;
			P = O.map((q, i) => {
				if (i === 0 || i === n) return q;
				const g = G[i];
				const x = q[0] + ((O[i - 1][0] + O[i + 1][0]) / 2 - q[0]) * 0.82;
				const y = q[1] + ((O[i - 1][1] + O[i + 1][1]) / 2 - q[1]) * 0.82;
				const z = q[2] + ((O[i - 1][2] + O[i + 1][2]) / 2 - q[2]) * 0.82;
				return [x + (g[0] - x) * g[3] * 0.35, y + (g[1] - y) * g[4] * 0.5, z];
			});
			if (others.length && lv && r % 2 === 0)
				for (let i = 1; i < n; i++) {
					const m = aside(P[i], NN[i], dir(i), i / n, way1, 0.7);
					if (m) P[i] = add(P[i], m);
				}
			const late = lv === 2 && r > R - 8;
			for (let i = 1; i < n; i++) push(i, 0.95, late, r % 4 === 0 || late);
		}
	}
	// a strap that slid off the shoulder is laid once more with a firmer hold
	if (!tape.firm && !tape.slack) {
		let a = -9;
		let b = -9;
		for (const q of W0) a = max(a, q.p[1]);
		for (const q of P) b = max(b, q[1]);
		if (b < a - 0.045)
			return layTape(
				{ ...tape, firm: 1 },
				W0.map(q => ({
					...q,
					x: min(1, (q.x || 0) * 2 + 0.35),
					y: max(q.y || 0, q.p[1] > ys - 0.03 ? 0.6 : 0),
				})),
				near,
				J,
				held,
				others,
			);
	}
	for (let r = 0; r < 4; r++) {
		const O = NN;
		NN = O.map((q, i) => norm([0, 1, 2].map(c => O[max(0, i - 1)][c] + q[c] * 2 + O[min(n, i + 1)][c])));
	}
	for (let i = 1; i < n; i++) left = max(left, push(i, 1, true, false));
	// at the item the strap lies the way the item does, so its corners stay inside
	for (const [e, q] of [
		[0, W0[0]],
		[n, W0[W0.length - 1]],
	])
		if (q.pin)
			for (let j = 0; j < 5; j++) {
				const i = e ? n - j : j;
				const g = smooth(5, 1, j);
				NN[i] = norm(NN[i].map((v, c) => lerp(v, q.n[c], g)));
			}
	const L = [0];
	for (let i = 1; i <= n; i++) L.push(L[i - 1] + hypot(...sub(P[i], P[i - 1])));
	const at = d => {
		d *= L[n];
		let k = 1;
		while (k < n && L[k] < d) k++;
		const f = clamp((d - L[k - 1]) / (L[k] - L[k - 1] || 1));
		const mix3 = (a, b) => a.map((v, c) => lerp(v, b[c], f));
		const t = norm(mix3(dir(k - 1), dir(k)));
		const s = norm(cross(mix3(NN[k - 1], NN[k]), t));
		return { b: mix3(P[k - 1], P[k]), t, s, n: norm(cross(t, s)), i: k - 1 + f };
	};

	const lane = e => {
		let JW = P.map((q0, i) => {
			const q = e ? add(q0, norm(cross(NN[i], dir(i))), e * hw * (tape.wide ? tape.wide(i / n) : 1)) : q0;
			const m = {};
			let t = 0;
			let top0 = -1;
			let d0 = 9;
			const d2 = k => (D[k * 6] - q[0]) ** 2 + (D[k * 6 + 1] - q[1]) ** 2 + (D[k * 6 + 2] - q[2]) ** 2;
			cell(...q, 1, k => {
				const d = d2(k);
				if (
					d < d0 &&
					D[k * 6 + 3] * D[k * 6] +
						max(0, D[k * 6 + 4]) * 0.03 +
						D[k * 6 + 5] * (D[k * 6 + 2] - zc(D[k * 6 + 1])) >
						0
				) {
					d0 = d;
					top0 = own[k * 2];
				}
			});
			if (top0 < 0) return null;
			cell(...q, 1, k => {
				const d = d2(k);
				if (own[k * 2] !== top0 || d > d0 + 0.0004) return;
				const g = Math.exp(-(d - d0) / 0.00006);
				const A = Q[top0];
				const v = own[k * 2 + 1] * 4;
				for (let c = v; c < v + 4; c++)
					if (A.sw[c]) {
						const id = A.ids[A.si[c]];
						m[id] = (m[id] || 0) + g * A.sw[c];
					}
				t += g;
			});
			for (const k in m) m[k] /= t;
			return t ? m : null;
		});
		const some = JW.findIndex(m => m);
		if (some < 0) return null;
		for (let i = 0; i <= n; i++) JW[i] ||= i ? JW[i - 1] : JW[some];
		{
			const O = JW;
			JW = O.map((_, i) => {
				const m = {};
				for (const [c, g] of [
					[max(0, i - 1), 0.25],
					[i, 0.5],
					[min(n, i + 1), 0.25],
				])
					for (const k in O[c]) m[k] = (m[k] || 0) + O[c][k] * g;
				return m;
			});
		}
		// the last 6 cm at the item move with the item, so no gap opens there
		for (const [c, w] of [
			[0, held[0]],
			[n, held[1]],
		])
			if (w)
				for (let i = 0; i < 5; i++) {
					const g = smooth(5, 1, i);
					const k = c ? n - i : i;
					const m = {};
					for (const b in JW[k]) m[b] = JW[k][b] * (1 - g);
					for (const b in w) m[b] = (m[b] || 0) + w[b] * g;
					JW[k] = m;
				}
		return JW;
	};
	const L3 = [lane(-1), lane(0), lane(1)];
	const JW =
		L3[1] &&
		((i, e) => {
			const k = floor(i);
			const f = i - k;
			const o = {};
			for (const [l, g] of [
				[L3[1], 1 - abs(e)],
				[e < 0 ? L3[0] : L3[2], abs(e)],
			])
				if (g > 0.001)
					for (const [c, h] of [
						[k, 1 - f],
						[min(n, k + 1), f],
					])
						for (const b in (l || L3[1])[c]) o[b] = (o[b] || 0) + (l || L3[1])[c][b] * g * h;
			return o;
		});
	near = D = Q = own = cell = null;
	return { left, at, JW, P, NN, len: L[n] };
}

const LINES = new WeakMap();
const f32 = new Float32Array(1);
const i32 = new Int32Array(f32.buffer);
function wornSum(p, list, y0, y1, J) {
	let a = 2166136261;
	let b = 5381;
	const put = v => {
		a = Math.imul(a ^ v, 16777619);
		b = (Math.imul(b, 33) + v) | 0;
	};
	const num = v => {
		f32[0] = v;
		put(i32[0]);
	};
	const nums = A => {
		put(A.length);
		if (A instanceof Float32Array) {
			const I = new Int32Array(A.buffer, A.byteOffset, A.length);
			for (let i = 0; i < I.length; i++) put(I[i]);
		} else for (let i = 0; i < A.length; i++) num(A[i]);
	};
	for (const k of ['C_Hips', 'C_UpperChest', 'L_UpperArm']) J[H(k)].forEach(num);
	for (const q of list) {
		if (
			q === p ||
			q.key === p.key ||
			!q.idx.length ||
			!UNDER.trunk(q) ||
			!(q.trim ? q.seated && q.layer <= p.layer : (q.layer ?? 0) < p.layer)
		)
			continue;
		nums(q.pos);
		nums(q.nor);
		nums(q.sw);
		for (const I of [q.idx, q.si]) {
			put(I.length);
			for (let i = 0; i < I.length; i++) put(I[i]);
		}
		for (const n of q.ids) for (let i = 0; i < n.length; i++) put(n.charCodeAt(i));
		if (q.hold) for (let i = 0; i < q.n; i++) put(q.hold[i] ? 1 : 0);
	}
	return [a, b, y0, y1].join('|');
}
const KEEP_LINES = 1; // 0 lays every strap anew at each change
const lineOf = (tape, key, make) => {
	if (!KEEP_LINES) return make();
	let l = LINES.get(tape);
	if (!l) LINES.set(tape, (l = []));
	let e = l.find(q => q.key === key);
	if (e) l.splice(l.indexOf(e), 1);
	else e = { key, r: make() };
	l.unshift(e);
	if (l.length > 3) l.pop();
	return e.r;
};
const hung = (m, s, d) => {
	if (!s) return m;
	const w = s[1] * 4 * d * (1 - d);
	const o = {};
	for (const k in m) o[k] = m[k] * (1 - w);
	o[s[0]] = w;
	return o;
}; // a share of a chain hangs on its own joint, most in the middle
hang.tie = (p, list, J) => {
	if (!p.idx.length || p.laid) return;
	p.laid = 1;
	seat(p, list, J);
	/* everything that is pinned on lies in place first */ const item = list.find(
		q => q !== p && q.key === p.key && q.part === p.part && q.idx.length,
	);
	if (item?.settle && !item.settled) {
		const f = item.settle;
		item.settle = null;
		f(item, list, J);
	}
	let y0 = 9;
	let y1 = -9;
	for (const v of p.idx) {
		y0 = min(y0, p.pos[v * 3 + 1]);
		y1 = max(y1, p.pos[v * 3 + 1]);
	}
	let grid = null;
	const sum = !KEEP_LINES ? '' : wornSum(p, list, y0 - 0.08, y1 + 0.08, J);
	const ids = p.ids.slice();
	const slot = new Map(ids.map((k, i) => [String(k), i]));
	const si = Uint16Array.from(p.si);
	const sw = Float32Array.from(p.sw);
	const own = Array.from({ length: p.n }, (_, v) =>
		tkey([p.base[v * 3], p.base[v * 3 + 1], p.base[v * 3 + 2]]),
	);
	p.nor = p.nor.slice();
	p.strap = new Uint8Array(p.n);
	p.taut = [];
	for (const tape of p.tapes || []) {
		const W = tape.way;
		const foot = [];
		const seen = new Set();
		const line = [...tape.notes.values()].sort((a, b) => a.d - b.d);

		const found = new Map();
		const noteOf = v => {
			const k = own[v];
			if (found.has(k)) return found.get(k);
			let f = tape.notes.get(k);
			if (!f) {
				const q = [p.base[v * 3], p.base[v * 3 + 1], p.base[v * 3 + 2]];
				let best = 0.000009;
				for (let i = 1; i < line.length; i++) {
					const A = line[i - 1];
					const B = line[i];
					const e = sub(B.b, A.b);
					const l = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
					if (l < 1e-12) continue;
					const g = clamp(((q[0] - A.b[0]) * e[0] + (q[1] - A.b[1]) * e[1] + (q[2] - A.b[2]) * e[2]) / l);
					const h = add(A.b, e, g);
					const d = (h[0] - q[0]) ** 2 + (h[1] - q[1]) ** 2 + (h[2] - q[2]) ** 2;
					if (d < best) {
						best = d;
						const m = c => A[c].map((x, i) => lerp(x, B[c][i], g));
						f = { b: q, d: lerp(A.d, B.d, g), t: norm(m('t')), s: norm(m('s')), n: norm(m('n')) };
					}
				}
			}
			found.set(k, f);
			return f;
		};
		for (let v = 0; v < p.n; v++) {
			const f = noteOf(v);
			if (!f) continue;
			p.strap[v] = 1;
			if (seen.has(own[v])) continue;
			seen.add(own[v]);
			foot.push([f.d, footOf(p, v * 3)]);
		}
		if (foot.length < 2) continue;
		foot.sort((a, b) => a[0] - b[0]);

		const cum = [0];
		for (let i = 1; i < W.length; i++) cum.push(cum[i - 1] + hypot(...sub(W[i].p, W[i - 1].p)));
		const held = [null, null];
		const T = cum[cum.length - 1];
		const W0 = W.map((q, i) => {
			const d = cum[i] / T;
			let k = 1;
			while (k < foot.length - 1 && foot[k][0] < d) k++;
			const f = clamp((d - foot[k - 1][0]) / (foot[k][0] - foot[k - 1][0] || 1));
			let P = foot[k - 1][1].map((v, c) => lerp(v, foot[k][1][c], f));
			if (q.pin === 1 && item) {
				let b = -1;
				let d0 = 9;
				for (const v of item.idx) {
					const e = [0, 1, 2].reduce((s, c) => s + (item.base[v * 3 + c] - q.p[c]) ** 2, 0);
					if (e < d0) {
						d0 = e;
						b = v;
					}
				}
				const w = (held[i ? 1 : 0] = {});
				for (let e = b * 4; e < b * 4 + 4; e++)
					if (item.sw[e]) w[item.ids[item.si[e]]] = (w[item.ids[item.si[e]]] || 0) + item.sw[e];
				P = q.p.map((v, c) => v + item.pos[b * 3 + c] - item.rest[b * 3 + c]);
				if (item.turned) return { ...q, p: item.turned(q.p), n: item.turned(q.n, 1) };
			}
			return { ...q, p: P };
		});
		const others = list.filter(q => q.taut?.length && q.idx.length && q.laid).flatMap(q => q.taut);
		const R0 = lineOf(tape, sum + JSON.stringify([W0, held]) + others.map(o => o.sum).join(), () =>
			layTape(tape, W0, (grid ||= wornGrid(p, list, y0 - 0.08, y1 + 0.08)), J, held, others),
		);
		const last = R0.P.length - 1;
		p.taut.push({
			left: R0.left,
			P: R0.P,
			NN: R0.NN,
			hw: R0.P.map((_, i) => (tape.w / 2) * (tape.wide ? tape.wide(i / last) : 1)),
			sum: R0.P.reduce((a, q) => (a * 31 + q[0] * 7 + q[1] * 11 + q[2] * 13) % 1e6, 1).toFixed(6),
		});
		for (let v = 0; v < p.n; v++) {
			const f = noteOf(v);
			if (!f) continue;
			const g = R0.at(f.d);
			const turn = (d, B) => {
				const a = [f.t, f.s, f.n].map(e => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]);
				if (tape.stretch) a[0] *= clamp(R0.len / tape.stretch, 0.85, 1.45);
				return [0, 1, 2].map(k => B[k] + g.t[k] * a[0] + g.s[k] * a[1] + g.n[k] * a[2]);
			};
			const i = v * 3;
			p.pos.set(
				turn(
					[0, 1, 2].map(k => p.rest[i + k] - p.base[i + k]),
					g.b,
				),
				i,
			);
			p.nor.set(turn([p.nor[i], p.nor[i + 1], p.nor[i + 2]], [0, 0, 0]), i);
			if (!R0.JW) continue;
			const e0 = clamp(
				[0, 1, 2].reduce((s, k) => s + (p.rest[i + k] - p.base[i + k]) * f.s[k], 0) /
					((tape.w / 2) * (tape.wide ? tape.wide(f.d) : 1)),
				-1,
				1,
			);
			const l = Object.entries(hung(R0.JW(clamp(g.i, 0, R0.P.length - 1), e0), tape.sway, f.d))
				.sort((a, b) => b[1] - a[1])
				.slice(0, 4);
			const t = l.reduce((a, b) => a + b[1], 0) || 1;
			for (let e = 0; e < 4; e++) {
				let k = 0;
				if (l[e]) {
					k = slot.get(l[e][0]);
					if (k === undefined) {
						k = ids.push(l[e][0]) - 1;
						slot.set(l[e][0], k);
					}
				}
				si[v * 4 + e] = k;
				sw[v * 4 + e] = l[e] ? l[e][1] / t : 0;
			}
		}
	}
	p.ids = ids;
	p.si = si;
	p.sw = sw;
	p.seated = 1;
	// what a jacket covers by more than a finger's breadth is left out, so nothing pokes through it
	if (p.below) {
		const C = list.filter(q => q.key === 'outer' && q.cover);
		if (C.length) {
			const B = p.base;
			const D = v => C.reduce((m, q) => max(m, q.cover(B[v * 3], B[v * 3 + 1], B[v * 3 + 2], false)), -9);
			const I = [];
			for (let i = 0; i < p.idx.length; i += 3)
				if (min(D(p.idx[i]), D(p.idx[i + 1]), D(p.idx[i + 2])) < 0.014)
					I.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
			p.idx = I;
		}
	}
};
// what is worn, without the item itself and without sleeves
const wornBy = (p, list) =>
	list.filter(
		q =>
			q !== p &&
			q.key !== p.key &&
			q.idx.length &&
			UNDER.trunk(q) &&
			(q.trim ? q.seated : (q.layer ?? 0) < p.layer),
	);
// Bags and packs are firm things: the shaping of the body must not stretch them
hang.firm = p => {
	const V = [...new Set(p.idx)];
	const X = (p.pos = p.pos.slice());
	const N = (p.nor = p.nor.slice());
	const box = A => {
		const lo = [9, 9, 9];
		const hi = [-9, -9, -9];
		for (const v of V)
			for (let k = 0; k < 3; k++) {
				lo[k] = min(lo[k], A[v * 3 + k]);
				hi[k] = max(hi[k], A[v * 3 + k]);
			}
		return [lo.map((a, k) => (a + hi[k]) / 2), hi.map((a, k) => a - lo[k] || 1e-6)];
	};
	const [c0, s0] = box(p.rest);
	const [c1, s1] = box(X);
	const z = clamp(s1[1] / s0[1], 0.6, 1.05);
	p.firm = { c0, z };
	if (!V.length || max(...s0.map((a, k) => abs(s1[k] / a / z - 1))) < 0.02) return;
	for (const v of V) for (let k = 0; k < 3; k++) X[v * 3 + k] = c1[k] + (p.rest[v * 3 + k] - c0[k]) * z;
};

const loft = (b, at, rows, { e = 0.42, nu = 40, col = 0 } = {}) =>
	b.grid(
		(u, v) => {
			const [y, w, d, k = 0] = rows[round(v * (rows.length - 1))];
			const a = TAU * u;
			return at(w * spow(sin(a), e), y, k + d * spow(cos(a), e));
		},
		nu,
		rows.length - 1,
		{ soft: 1, col: R(col) },
	);

const lidOn = (b, at, { top, w, d, k = 0, low, th = 0.035, e = 0.42, col = 3, nu = 48 }) =>
	b.grid(
		(u, v) => {
			const j = round(v * 9);
			const a = TAU * u;
			const sx = spow(sin(a), e);
			const cx = spow(cos(a), e);
			const L = low(cx, sx);
			const f = [0, 0.55, 0.86, 0.97, 1, 1, 1, 1, 1 - th * 0.4, 1 - th * 2.2][j];
			const y =
				j < 4
					? top - [0, 0, 0.012, 0.045][j]
					: j < 8
						? lerp(top - 0.1, L, (j - 4) / 3)
						: j === 8
							? L - th * 0.35
							: L + th * 0.3;
			return at(w * f * sx, y, k + d * f * cx);
		},
		nu,
		9,
		{ soft: 1, col: R(col) },
	);
const flat3 = (b, p, r, col, e = 0.4, nu = 16) => b.blob(p, r, { e, nu, nv: 10, soft: 1, col: R(col) });
hang.loftOn = (q, Z, rows, { s = 0, y = 0, k = 0, W = 1, H = 1, D = 1, e = 0.42, nu = 30, col = 0 } = {}) =>
	q.grid(
		(u, v) => {
			const [t, w, d, k1 = 0] = rows[rows.length - 1 - round(v * (rows.length - 1))];
			const a = TAU * u;
			return Z.map(s + W * w * spow(sin(a), e), y + H * t, k + D * (k1 + d * spow(cos(a), e)));
		},
		nu,
		rows.length - 1,
		{ raw: 1, soft: 1, col: R(col) },
	);
// a soft flat shape from an outline round (0, 0): rounded edge, thickness k0 to k1
hang.shape = (
	q,
	Z,
	pts,
	{ s = 0, y = 0, k0 = 0, k1 = 0.006, dome = 0.002, col = 0, z = 1, soft = 0.3 } = {},
) => {
	const t = k1 - k0;
	const rows = [
		[0, k1 + dome],
		[0.45, k1 + dome * 0.8],
		[0.78, k1 + dome * 0.3],
		[0.9, k1 - t * soft * 0.15],
		[0.97, k1 - t * soft * 0.5],
		[1, k1 - t * soft],
		[1, k0 + t * soft],
		[0.97, k0 + t * soft * 0.3],
		[0.9, k0],
		[0, k0],
	];
	const n = pts.length;
	q.grid(
		(u, v) => {
			const p = pts[round(u * n) % n];
			const [f, k] = rows[round(v * 9)];
			return Z.map(s + p[0] * f * z, y + p[1] * f * z, k);
		},
		n,
		9,
		{ raw: 1, soft: 1, col: R(col) },
	);
};
// rounds a closed outline: m points between each two
hang.round = (P, m = 4) =>
	P.flatMap((_, i) => {
		const g = k => P[(i + k + P.length) % P.length];
		const [a, b, c, d] = [g(-1), g(0), g(1), g(2)];
		return Array.from({ length: m }, (_, j) => {
			const t = j / m;
			return [0, 1].map(
				k =>
					0.5 *
					(2 * b[k] +
						(c[k] - a[k]) * t +
						(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
						(3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
			);
		});
	});
hang.body = (b, kind, { W, Hh, D, yc, zc, sz }) => {
	const at = (s, y, k) => [s * W, yc + y * Hh, zc - k * D];
	const mm = 0.001 * sz;
	const bar = (x, y0, y1, k, w = 9, col = 1) =>
		flat3(b, at(x, (y0 + y1) / 2, k), [w * mm, (abs(y1 - y0) / 2) * Hh, 2.6 * mm], col, 0.3);
	const buckle = (x, y, k, w = 12) => {
		flat3(b, at(x, y, k), [w * mm, 8 * mm, 3.4 * mm], 5, 0.35);
		flat3(b, at(x, y, k + (3.0 * mm) / D), [w * 0.55 * mm, 4.2 * mm, 2.2 * mm], 1, 0.35);
	};
	const line = (P, r, col) => b.tube(P, r * mm, { nu: 8, nv: max(8, P.length * 2), soft: 1, col: R(col) });
	const handle = (y, k = -0.3) =>
		b.tube([at(-0.21, y, k), at(-0.17, y + 0.16, k), at(0.17, y + 0.16, k), at(0.21, y, k)], 5.0 * mm, {
			rb: 3.4 * mm,
			hint: [0, 0, 1],
			nu: 8,
			nv: 14,
			soft: 1,
			col: R(1),
		});
	if (kind === 'mini') {
		// round at the top, one arched zip, one small round pocket
		const arch = y => (y < 0.1 ? 1 : Math.sqrt(max(0, 1 - ((y - 0.1) / 0.92) ** 2.6)));
		const Y = [-1, -1, -0.97, -0.9, -0.74, -0.4, 0, 0.25, 0.45, 0.62, 0.76, 0.87, 0.95, 1, 1.02];
		const w = y => arch(y) * lerp(0.95, 1, smooth(-1, -0.6, y));
		loft(
			b,
			at,
			Y.map((y, i) =>
				i === 0
					? [y, 0, 0]
					: i === 1
						? [y, 0.74, 0.72]
						: i === 2
							? [y, 0.88, 0.86]
							: [y, w(y), 0.55 + 0.45 * arch(y)],
			),
			{ e: 0.5, nu: 40, col: 0 },
		);
		const zip = [];
		for (let i = 0; i <= 18; i++) {
			const a = lerp(-1.52, 1.52, i / 18);
			const y = 0.1 + 0.74 * cos(a);
			const x = 0.84 * sin(a);
			zip.push(
				at(x, y, 0.52 + 0.42 * Math.sqrt(max(0, 1 - Math.abs(x) ** 3)) * (0.55 + 0.45 * arch(y)) + 0.03),
			);
		}
		line(zip, 2.6, 1);
		flat3(
			b,
			zip[4].map((v, c) => v + [0, -0.006 * sz, -0.0025][c]),
			[3.4 * mm, 9 * mm, 2.4 * mm],
			5,
			0.5,
		);
		b.blob(at(0, -0.44, 0.92), [W * 0.6, Hh * 0.34, D * 0.34], {
			e: 0.62,
			nu: 34,
			nv: 18,
			soft: 1,
			col: R(0),
		});
		b.blob(at(0, -0.27, 0.98), [W * 0.61, Hh * 0.19, D * 0.34], {
			e: 0.55,
			nu: 34,
			nv: 16,
			soft: 1,
			col: R(3),
		});
		flat3(b, at(0, -0.4, 1.33), [6.5 * mm, 6.5 * mm, 3 * mm], 5, 1);
		handle(0.93, -0.1);
		return;
	}
	const big = kind === 'hiking';
	const Y = [
		[-1, 0, 0],
		[-1, 0.78, 0.74],
		[-0.985, 0.88, 0.85],
		[-0.94, 0.96, 0.94],
		[-0.84, 1, 1],
		[-0.4, 1, 1],
		[0.1, 0.985, 0.98],
		[0.5, 0.955, 0.93],
		[0.78, 0.92, 0.87],
		[0.9, 0.86, 0.78],
		[0.96, 0.76, 0.66],
		[0.99, 0.55, 0.45],
		[0.99, 0, 0],
	];
	loft(b, at, Y, { col: 0 });
	// a firm base
	loft(
		b,
		at,
		[
			[-1.012, 0, 0],
			[-1.012, 0.8, 0.76],
			[-0.998, 0.9, 0.87],
			[-0.95, 0.985, 0.965],
			[-0.84, 1.025, 1.03],
			[-0.7, 1.027, 1.035],
			[-0.675, 1.022, 1.028],
			[-0.665, 0.99, 0.99],
		],
		{ col: 1 },
	);
	// the lid, with a tongue in the middle
	lidOn(b, at, {
		top: 1.05,
		w: 1.0,
		d: 0.985,
		low: (c, x) =>
			lerp(0.8, big ? 0.42 : 0.38, smooth(-1.1, 1, c)) - 0.1 * smooth(0.6, 1, c) * smooth(0.95, 0.1, abs(x)),
	});
	// the pocket in front with its zip
	const pk = big ? -0.17 : -0.24;
	const ph = big ? 0.37 : 0.33;
	b.blob(at(0, pk, 0.9), [W * 0.7, Hh * ph, D * 0.44], { e: 0.4, nu: 36, nv: 18, soft: 1, col: R(0) });
	const zy = pk + ph * 0.52;
	const Q = [];
	for (let i = 0; i <= 10; i++) {
		const x = lerp(-0.52, 0.52, i / 10);
		Q.push(at(x, zy, 0.9 + 0.44 * (1 - Math.abs(x / 0.7) ** 4.6) ** 0.22 * 0.93));
	}
	line(Q, 2.7, 1);
	flat3(b, at(0.44, zy - 0.045, 1.33), [3.2 * mm, 9 * mm, 2.4 * mm], 5, 0.5);
	// two straps from the lid to the pocket, with buckles
	for (const x of [0.4, -0.4]) {
		bar(x, 0.56, 0.17, 1.045);
		buckle(x, 0.185, 1.09);
	}
	// open pockets at the sides
	for (const sd of [1, -1]) {
		const at2 = (s, y, k) => [sd * (W * 0.93 + k * 0.024 * sz), yc + y * Hh, zc - s * D * 0.7 * sd];
		const q = big ? 0.1 : -0.18;
		loft(
			b,
			at2,
			[
				[-0.9, 0, 0],
				[-0.9, 0.72, 0.5],
				[-0.86, 0.92, 0.85],
				[-0.74, 1, 1],
				[-0.35, 1, 1.05],
				[q - 0.05, 1, 1.1],
				[q, 1.03, 1.18],
				[q + 0.012, 0.98, 1.02],
				[q - 0.03, 0.9, 0.8],
				[q - 0.06, 0, 0],
			],
			{ e: 0.5, nu: 26, col: 0 },
		);
		b.tube(
			Array.from({ length: 17 }, (_, i) => {
				const a = -PI / 2 + (PI * i) / 16;
				return at2(1.03 * spow(sin(a), 0.5), q, 1.16 * spow(max(0, cos(a)), 0.5));
			}),
			2.4 * mm,
			{ nu: 7, nv: 20, soft: 1, col: R(1) },
		);
	}
	handle(1.02);
	if (big) {
		// the bedroll lies on the lid and two straps go round it
		const y = 1.05 + (0.04 * sz) / Hh;
		const r = 0.04 * sz;
		b.tube([at(-1.1, y, 0.02), at(-0.4, y, 0.02), at(0.4, y, 0.02), at(1.1, y, 0.02)], r, {
			nu: 22,
			nv: 8,
			soft: 1,
			cap: 1,
			col: R(4),
		});
		for (const sd of [1, -1])
			b.blob(at(sd * 1.1, y, 0.02), [0.004 * sz, r * 0.62, r * 0.62], { nu: 18, nv: 10, soft: 1, col: R(3) });
		for (const x of [0.46, -0.46]) {
			const C = at(x, y, 0.02);
			b.tube(
				Array.from({ length: 19 }, (_, i) => {
					const a = (TAU * i) / 18;
					return [C[0], C[1] + (r + 1.6 * mm) * cos(a), C[2] + (r + 1.6 * mm) * sin(a)];
				}),
				2.4 * mm,
				{ rb: 8.5 * mm, hint: [1, 0, 0], nu: 8, nv: 26, soft: 1, col: R(0) },
			);
			buckle(x, y - 0.1, 0.02 + (r + 3 * mm) / D, 10);
		}
	}
};
hang.purse = (b, { x0, yb, z, W, Hh, D, sd, sz }) => {
	const at = (s, y, k) => [x0 + sd * k * D, yb + y * Hh, z + sd * s * W];
	const mm = 0.001 * sz;
	loft(
		b,
		at,
		[
			[-1, 0, 0],
			[-1, 0.72, 0.66],
			[-0.98, 0.86, 0.84],
			[-0.9, 0.96, 0.96],
			[-0.74, 1, 1],
			[0, 0.985, 1],
			[0.7, 0.95, 0.92],
			[0.88, 0.9, 0.8],
			[0.96, 0.78, 0.6],
			[0.97, 0, 0],
		],
		{ e: 0.4, col: 0 },
	);
	lidOn(b, at, {
		top: 1.05,
		w: 1.03,
		d: 1.1,
		e: 0.4,
		low: (c, x) => lerp(0.7, -0.36, smooth(0.2, 1, c)) + 0.2 * smooth(0.6, 1, c) * smooth(0.7, 1.0, abs(x)),
		col: 3,
	});
	flat3(b, at(0, -0.24, 1.2), [2.4 * mm, 15 * mm, 8 * mm], 1, 0.3);
	flat3(b, at(0, -0.4, 1.28), [3.0 * mm, 8 * mm, 11 * mm], 5, 0.35);
	flat3(b, at(0, -0.4, 1.42), [2.0 * mm, 4.2 * mm, 6 * mm], 1, 0.35);
};

const GIVE = 0.4; /* how much a pack bends with the back */
hang.pack = (p, list, J) => {
	const V = [...new Set(p.idx)];
	const X = (p.pos = p.pos.slice());
	let y0 = 9;
	let y1 = -9;
	let w = 0;
	for (const v of V) {
		y0 = min(y0, X[v * 3 + 1]);
		y1 = max(y1, X[v * 3 + 1]);
		w = max(w, abs(X[v * 3]));
	}
	const h = 0.015;
	const n = ceil((y1 - y0) / h) + 1;
	const B = new Float32Array(n).fill(9);
	const F = new Float32Array(n).fill(-9);
	const row = y => clamp(round((y - y0) / h), 0, n - 1);
	for (const q of wornBy(p, list)) {
		const SL = sleeved(q);
		for (const v of q.idx) {
			const y = q.pos[v * 3 + 1];
			if (SL[v] || q.hold?.[v] || y < y0 - 0.01 || y > y1 + 0.01 || abs(q.pos[v * 3]) > w * 0.8) continue;
			const i = row(y);
			B[i] = min(B[i], q.pos[v * 3 + 2]);
		}
	}
	for (const v of V) {
		const i = row(X[v * 3 + 1]);
		F[i] = max(F[i], X[v * 3 + 2]);
	}
	const mid = [];
	for (let i = round(n * 0.18); i < n * 0.82; i++) if (B[i] < 8 && F[i] > -8) mid.push([i, F[i]]);
	if (mid.length < 4) return;
	const mx = mid.reduce((s, e) => s + e[0], 0) / mid.length;
	const my = mid.reduce((s, e) => s + e[1], 0) / mid.length;
	const k =
		mid.reduce((s, e) => s + (e[0] - mx) * (e[1] - my), 0) /
		(mid.reduce((s, e) => s + (e[0] - mx) ** 2, 0) || 1);
	let D = Array.from({ length: n }, (_, i) => (B[i] < 8 ? B[i] - 0.002 - (my + k * (i - mx)) : null));
	for (let i = 1; i < n; i++) D[i] ??= D[i - 1];
	for (let i = n - 2; i >= 0; i--) D[i] ??= D[i + 1];
	const D0 = D.slice();
	for (let r = 0; r < 14; r++) D = D.map((d, i) => (D[max(0, i - 1)] + d * 2 + D[min(n - 1, i + 1)]) / 4);
	{
		const mi = (n - 1) / 2;
		const md = D.reduce((a, d) => a + d, 0) / n;
		const sl =
			D.reduce((a, d, i) => a + (i - mi) * (d - md), 0) / (D.reduce((a, _, i) => a + (i - mi) ** 2, 0) || 1);
		const e = D.map((d, i) => d - md - sl * (i - mi));
		const much = max(...e) - min(...e);
		const keep = lerp(1, 0.25, smooth(0.012, 0.03, much));
		D = D.map((d, i) => d - e[i] * (1 - keep));
	}
	let in1 = 0;
	for (let i = round(n * 0.1); i < n * 0.9; i++) in1 = max(in1, D[i] - D0[i]);
	const back = max(0, in1 - 0.006);
	const at = y => {
		const f = clamp((y - y0) / h, 0, n - 1.001);
		const i = floor(f);
		return lerp(D[i], D[i + 1], f - i) - back;
	};
	for (const v of V) X[v * 3 + 2] += at(X[v * 3 + 1]);
	const S = ['C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest']
		.filter(b => J[H(b)])
		.map(b => [H(b), J[H(b)][1]]);
	const ids = p.ids.slice();
	const slot = S.map(([b]) => {
		let i = ids.indexOf(b);
		if (i < 0) i = ids.push(b) - 1;
		return i;
	});
	const si = Uint16Array.from(p.si);
	const sw = Float32Array.from(p.sw);
	const yc = (y0 + y1) / 2;
	let i = 0;
	while (i < S.length - 2 && S[i + 1][1] < yc) i++;
	const e = min(S.length - 1, i + 1);
	const fc = e === i ? 0 : smooth(S[i][1], S[e][1], yc);
	for (const v of V) {
		const f = clamp(fc + ((X[v * 3 + 1] - yc) / max(0.1, y1 - y0)) * GIVE);
		for (let q = 0; q < 4; q++) {
			si[v * 4 + q] = q === 0 ? slot[i] : q === 1 ? slot[e] : 0;
			sw[v * 4 + q] = q === 0 ? 1 - f : q === 1 ? f : 0;
		}
	}
	p.ids = ids;
	p.si = si;
	p.sw = sw;
};
// A bag on the hip: laid flat against the hip or the top of the thigh and turned with it. sd: side
hang.bag = (p, list, J, sd) => {
	const V = [...new Set(p.idx)];
	const X = (p.pos = p.pos.slice());
	const N = (p.nor = p.nor.slice());
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	for (const v of V)
		for (let k = 0; k < 3; k++) {
			lo[k] = min(lo[k], X[v * 3 + k]);
			hi[k] = max(hi[k], X[v * 3 + k]);
		}
	const C = lo.map((v, k) => (v + hi[k]) / 2);
	const c = 0.012;
	const T = new Map();
	const key = (y, z) => round(y / c) * 1000 + round(z / c);
	for (const q of wornBy(p, list)) {
		const SL = sleeved(q);
		for (let i = 0; i < q.idx.length; i += 3) {
			const t = [q.idx[i], q.idx[i + 1], q.idx[i + 2]];
			if (SL[t[0]]) continue;
			for (const [f, g] of [
				[0, 0],
				[1, 0],
				[0, 1],
				[0.5, 0],
				[0, 0.5],
				[0.5, 0.5],
				[0.33, 0.33],
			]) {
				const e = 1 - f - g;
				const P = [0, 1, 2].map(
					k => q.pos[t[0] * 3 + k] * e + q.pos[t[1] * 3 + k] * f + q.pos[t[2] * 3 + k] * g,
				);
				if (P[0] * sd < 0 || abs(P[1] - C[1]) > hi[1] - C[1] + 0.01 || abs(P[2] - C[2]) > hi[2] - C[2] + 0.01)
					continue;
				const o = key(P[1], P[2]);
				if (!(T.get(o)?.[0] >= P[0] * sd)) T.set(o, [P[0] * sd, P[1] - C[1], P[2] - C[2]]);
			}
		}
	}
	const L = [...T.values()];
	if (L.length < 12) return;
	const M1 = [0, 1, 2].map(k => L.reduce((s, e) => s + e[k], 0) / L.length);
	let yy = 0;
	let zz = 0;
	let yz = 0;
	let xy = 0;
	let xz = 0;
	for (const e of L) {
		const x = e[0] - M1[0];
		const y = e[1] - M1[1];
		const z = e[2] - M1[2];
		yy += y * y;
		zz += z * z;
		yz += y * z;
		xy += x * y;
		xz += x * z;
	}
	const det = yy * zz - yz * yz || 1;
	const b = clamp((xy * zz - xz * yz) / det, -0.75, 0.75);
	const g = clamp((xz * yy - xy * yz) / det, -0.75, 0.75);
	const n0 = norm([1, -b, -g]);
	const u0 = norm([b, 1, 0]);
	const f0 = norm(cross(n0, u0));
	const turn = d => [0, 1, 2].map(k => n0[k] * d[0] + u0[k] * d[1] + f0[k] * d[2]);
	for (const v of V) {
		const d = turn([(X[v * 3] - C[0]) * sd, X[v * 3 + 1] - C[1], X[v * 3 + 2] - C[2]]);
		const m = turn([N[v * 3] * sd, N[v * 3 + 1], N[v * 3 + 2]]);
		X[v * 3] = d[0];
		X[v * 3 + 1] = d[1];
		X[v * 3 + 2] = d[2];
		N.set([m[0] * sd, m[1], m[2]], v * 3);
	}
	const inner = new Map();
	for (const v of V) {
		const o = key(X[v * 3 + 1] + C[1], X[v * 3 + 2] + C[2]);
		if (!(inner.get(o) <= X[v * 3])) inner.set(o, X[v * 3]);
	}
	const need = [];
	for (const [o, x] of inner) if (T.has(o)) need.push(T.get(o)[0] - x);
	need.sort((a, e) => a - e);
	const x0 = (need.length ? need[floor((need.length - 1) * 0.88)] : C[0] * sd) + 0.001;
	for (const v of V) {
		X[v * 3] = (X[v * 3] + x0) * sd;
		X[v * 3 + 1] += C[1];
		X[v * 3 + 2] += C[2];
	}
	if (p.firm) {
		const { c0, z } = p.firm;
		p.turned = (q, way) => {
			const d = turn(
				way ? [q[0] * sd, q[1], q[2]] : [(q[0] - c0[0]) * sd * z, (q[1] - c0[1]) * z, (q[2] - c0[2]) * z],
			);
			return way ? [d[0] * sd, d[1], d[2]] : [(d[0] + x0) * sd, d[1] + C[1], d[2] + C[2]];
		};
	}
	for (const q of p.addBones || [])
		if (J[q.id]) J[q.id] = [J[q.id][0] + (x0 * sd - C[0]), J[q.id][1], J[q.id][2]];
};
// a: where the strap leaves the item, b: where it comes back, as points on the item
const pinAt = q => ({ p: q, n: [0, 0, -1], pin: 1 });
const sideArc = (m, a0, a1, y0, y1, n) =>
	Array.from({ length: n }, (_, i) => {
		const t = (i + 0.5) / n;
		const a = lerp(a0, a1, t);
		const y = lerp(y0, y1, t);
		const r = m.trunk.r(y, a);
		const z = m.trunk.c(y)[1];
		return { p: [r * sin(a), y, z + r * cos(a)], n: norm([sin(a), 0, cos(a)]) };
	});
// one shoulder: item, shoulder, chest, under the arm, item
hang.loop = (c, m, sd, a, b, { w = 0.034, r = 3, col = 5 } = {}) => {
	const yF = m.uc[1] - 0.055;
	const up = shoulderPath(m, sd * 0.084, yF, sd * 0.08, sd * 0.068, m.sh[1] - 0.036, 7)
		.reverse()
		.map(q => ({ ...q, x: q.p[1] > m.sh[1] - 0.03 ? 1 : 0.7 }));
	const t = hang.tape(c, [pinAt(a), ...up, ...sideArc(m, sd * 1.0, sd * 2.4, yF - 0.05, b[1], 4), pinAt(b)], {
		w,
		wide: u => lerp(1, 0.5, smooth(0.5, 0.535, u)) * lerp(0.72, 1, smooth(0, 0.05, u)),
		pad: u => 0.0014 * (1 - smooth(0.5, 0.535, u)),
		k: 0.0014,
		th: 0.0032,
		r,
	});
	hang.buckle(c, t, 0.527, w * 0.31, col);
	return t;
};

hang.across = (c, m, a, b, { w = 0.026, r = 3, col = 5, at = 0.4 } = {}) => {
	const [hi, lo] = a[1] >= b[1] ? [a, b] : [b, a];
	const sd = sign(hi[0]) || 1;
	const face = FACE(m);
	const yT = m.sh[1] - 0.014;
	const yE = clamp(lo[1] + 0.03, m.waist + 0.02, m.uc[1] - 0.1);
	const top = shoulderPath(m, sd * 0.07, yT - 0.02, sd * 0.076, sd * 0.07, yT - 0.022, 3)
		.reverse()
		.map(q => ({ ...q, x: 1 }));
	const xE = m.trunk.r(yE, PI / 2) * 0.86;
	const front = Array.from({ length: 9 }, (_, i) => {
		const t = (i + 1) / 10;
		const y = lerp(yT - 0.02, yE, t);
		return face(lerp(sd * 0.07, -sd * xE, t), y, 0);
	});
	const t = hang.tape(
		c,
		[pinAt(hi), ...top, ...front, ...sideArc(m, -sd * 1.45, -sd * 2.5, yE, lo[1], 3), pinAt(lo)],
		{ w, wide: u => lerp(0.66, 1, smooth(0, 0.06, min(u, 1 - u))), k: 0.0014, th: 0.0032, r },
	);
	hang.buckle(c, t, at, w * 0.5, col);
	return t;
};
hang.strapped = (c, key, layer) =>
	finish(c, key, 'trunk', layer, {}, { reg: 'tape', settle: hang.tie, tapes: c.tapes });

const bent = av => {
	const c = av.bones[H('C_UpperChest')].matrixWorld.elements;
	const h = av.bones[H('C_Hips')].matrixWorld.elements;
	const d = (a, i, b, j) => a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2];
	return atan2(d(c, 4, h, 8), d(c, 4, h, 4));
};
hang.fold = (G, B, hip, m) => {
	const part = 0.42 + 0.3 * smooth(0.005, 0.055, m.trunk.r(m.waist, 0.35) - m.trunk.r(m.ch[1], 0.35));
	/* a belly that stands out needs more */ const P = new Map(B.map(b => [b.id, b.at]));
	const out = [];
	for (const g of G) {
		const id = g.bones[0];
		const S = P.get(id)[0] > 0 ? 'L' : 'R';
		const at = k => id.replace(/:0$/, ':' + k);
		out.push({
			...g,
			drive: (c, av) => {
				const t = (part * clamp(bent(av), 0, 0.7)) / 2;
				c.rest.set(-sin(t), 0, 0, cos(t));
			},
		});
		let k = 0;
		while (P.has(at(k + 1)) && P.get(at(k + 1))[1] > hip + 0.1) k++;
		if (k)
			out.push({
				...g,
				bones: [at(k)],
				drive: (c, av) => {
					const t = (sitting(av) * clamp(pitch(av.bones[H(S + '_UpperLeg')].quaternion) - 0.1, 0, 1.9)) / 2;
					c.rest.set(-sin(t), 0, 0, cos(t));
				},
			});
	}
	return out;
};
// a band once round the body at the height y(a), a: 0 in front, PI behind
hang.belt = (
	c,
	m,
	y,
	{ w = 0.024, r = 3, a0 = PI, /* where its ends meet */ k = 0.0014, th = 0.003, n = 24, gap } = {},
) => {
	const h = typeof y === 'function' ? y : () => y;
	return hang.tape(
		c,
		Array.from({ length: n + 1 }, (_, i) => {
			const a = a0 + (i / n) * TAU;
			const t = h(a);
			const q = m.trunk.r(t, a);
			const z = m.trunk.c(t)[1];
			return {
				p: [q * sin(a), t, z + q * cos(a)],
				n: [sin(a), 0, cos(a)],
				y: 1,
				...(i && i < n ? {} : { pin: 2 }),
			};
		}),
		{ w, k, th, r, nu: 48, gap },
	);
};
// from a point in front over the shoulder to a point behind, both ends on whatever is worn there
hang.over = (c, m, sd, front, back, o = {}) =>
	hang.tape(
		c,
		laid(m, shoulderPath(m, front[0], front[1], sd * (o.x ?? 0.08), back[0], back[1]), o.pin ?? 2, 0.5),
		{ w: o.w ?? 0.028, k: 0.0014, th: 0.0032, r: o.r ?? 3, wide: o.wide, gap: o.gap },
	);

hang.shell =
	(reg, more = {}) =>
	(p, list, J) => {
		if (!p.idx.length || p.laid) return;
		seat(p, list, J);
		p.reg = reg;
		Object.assign(p, { win: 0.012, hull: 1, ...more });
		if (reg === 'arm') p.most = list.some(q => q.key === 'outer' && q.idx.length) ? 0.036 : 0.018;
		p.pos = p.pos.slice();
		p.nor = p.nor.slice();
		seatOne(p, list, axes(J), measure(list.find(bodyP).src), J);
		if (p.tapes) hang.tie(p, list, J);
		p.laid = 1;
	};
