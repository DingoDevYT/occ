// Own strands: a head of hair as a list of locks that a person can take apart and reshape
import { H, clamp, lerp, smooth } from './avatar.js';
import {
	Hair,
	ground,
	finish,
	look,
	leaves,
	drill,
	band,
	watch,
	dir,
	mane,
	ownStrands,
	ownColour,
	baryRest,
	wearer,
} from './hair.js';
import * as THREE from 'three';
const { sin, cos, abs, min, max, hypot, sqrt, atan2, round, PI } = Math;
const RAD = PI / 180;
const REF = 0.11;
const LOW = -0.03;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => {
	const l = hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const KINDS = [
	'lock',
	'curl',
	'plait',
	'fish',
	'twist',
	'loc',
	'feather',
	'leaf',
	'flame',
	'tentacle',
	'block',
	'cord',
	'drill',
	'tie',
];
export const MAXSTRANDS = 96;
export const MAXPTS = 12;

// G.k: how much bigger the head is against the body
const short = (k, y, b) => (y >= LOW ? y : lerp(y, LOW + (y - LOW) / k, b));
const long = (k, y, b) => (y >= LOW ? y : LOW + (y - LOW) / (1 - b + b / k));
const polar = (G, p) => {
	const v = sub(p, G.c);
	const r = hypot(...v) || 1e-6;
	const d = v.map(x => x / r);
	return d.map(x => x * max(0.002, r - G.skin(d) + REF));
};
const toRef = (G, p, body) => {
	const q = polar(G, p);
	return [q[0], body ? long(G.k, q[1], 1) : q[1], q[2]];
};
const toHead = (G, p, body) => {
	const q = [p[0], body ? short(G.k, p[1], 1) : p[1], p[2]];
	const r = hypot(...q) || 1e-6;
	const d = q.map(x => x / r);
	return add(G.c, d, max(0.002, r - REF + G.skin(d)));
};
// A smooth line through the points, evenly spaced along its length
function line(pts, n) {
	const m = pts.length - 1;
	const D = [];
	const V = [];
	const S = [];
	const Q = [];
	const dim = pts[0].length;
	for (let i = 0; i < m; i++) {
		D.push(hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) || 1e-5);
		V.push(pts[i].map((v, k) => (pts[i + 1][k] - v) / D[i]));
	}
	for (let i = 0; i <= m; i++)
		S.push(
			i === 0
				? V[0]
				: i === m
					? V[m - 1]
					: V[i].map((v, k) => (V[i - 1][k] * D[i] + v * D[i - 1]) / (D[i - 1] + D[i])),
		);
	if (m > 1) {
		S[0] = V[0].map((v, k) => 1.5 * v - 0.5 * S[1][k]);
		S[m] = V[m - 1].map((v, k) => 1.5 * v - 0.5 * S[m - 1][k]);
	}
	for (let i = 0; i < m; i++)
		for (let j = 0; j < 10; j++) {
			const t = j / 10;
			const a = 2 * t ** 3 - 3 * t * t + 1;
			const b = t ** 3 - 2 * t * t + t;
			const c = 3 * t * t - 2 * t ** 3;
			const d = t ** 3 - t * t;
			Q.push(pts[i].map((v, k) => v * a + S[i][k] * D[i] * b + pts[i + 1][k] * c + S[i + 1][k] * D[i] * d));
		}
	Q.push([...pts[m]]);
	const L = [0];
	for (let i = 1; i < Q.length; i++)
		L.push(L[i - 1] + hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2]));
	const all = L[L.length - 1] || 1e-6;
	const out = [];
	for (let i = 0, k = 0; i <= n; i++) {
		const s = (all * i) / n;
		while (k < Q.length - 2 && L[k + 1] < s) k++;
		const f = clamp((s - L[k]) / (L[k + 1] - L[k] || 1));
		out.push(Array.from({ length: dim }, (_, e) => lerp(Q[k][e], Q[k + 1][e], f)));
	}
	return { P: out, L: all };
}
const flat = (N, T) => nrm(add(N, T, -dot(N, T)));
const plainN = (G, p) => {
	const v = sub(p, G.c);
	const f = v[1] < 0 ? max(0, 1 + v[1] / 0.075) : 1;
	return nrm([v[0], v[1] * f, v[2]]);
};

// one strand on a head
export function pathOf(G, s, side = 1) {
	const m = s.pts.map(p => [...toHead(G, [p[0] * side, p[1], p[2]], s.body), p[3] * side]);
	const n0 = max(12, s.pts.length * 6);
	const { P: Q } = line(m, n0);
	const P = Q.map(q => [q[0], q[1], q[2]]);
	if (G.k > 1.02) {
		const f = P[n0][2] > G.c[2] ? 1 : -1;
		P.forEach((p, i) => {
			if (p[1] >= G.c[1] - 0.08) return;
			const q = G.clear(p, f, 0.006);
			const d = q[2] - p[2];
			P[i] = [p[0], p[1], p[2] + Math.sign(d) * min(abs(d), 0.035)];
		});
		for (let i = 1; i < n0; i++) P[i] = P[i].map((v, e) => v * 0.5 + (P[i - 1][e] + P[i + 1][e]) * 0.25);
	}
	const sp = finish(G, P, 0, {});
	if (Q.some(q => abs(q[3]) > 0.5))
		sp.N = P.map((p, i) => {
			const T = nrm(sub(P[min(n0, i + 1)], P[max(0, i - 1)]));
			const N = flat(sp.N[i], T);
			const S = crs(T, N);
			const a = Q[i][3] * RAD;
			return add([N[0] * cos(a), N[1] * cos(a), N[2] * cos(a)], S, sin(a));
		});
	sp.sx = sp.L * s.sx;
	const e = sub(P[n0], G.c);
	sp.az = atan2(e[0], e[2]) / RAD;
	return sp;
}
const groundOf = (J, B, o) => {
	const G = ground(J, B, { scale: o.scale, surface: o.surface, rim: o.rim, arms: 0, splitAt: o.splitAt });
	G.skin = G.K.bare;
	return G;
};

export const TIES = ['Nothing', 'Ring', 'Ribbon', 'Cord'];
export const MAXTIES = 12;
export const tiesOf = list => {
	const m = new Map();
	list.forEach((s, i) =>
		s.ties?.forEach(t => {
			(m.get(t.id) || m.set(t.id, { t, of: [] }).get(t.id)).of.push(i);
		}),
	);
	return [...m.values()];
};
export const tie = (list, picked, more = {}) => {
	const id = 1 + max(0, ...tiesOf(list).map(q => q.t.id));
	const I = [...picked].filter(i => list[i] && list[i].as !== 'tie');
	const far = I.reduce((a, i) => a + abs(list[i].pts[list[i].pts.length - 1][0]) / I.length, 0);
	const t = {
		id,
		at: 0.5,
		r: 1,
		k: 1,
		c: '#e2b64a',
		two: I.every(i => list[i].pair) && far > 0.035 ? 1 : 0,
		...more,
	};
	return [list.map((s, i) => (I.includes(i) ? { ...s, ties: [...(s.ties || []), t] } : s)), t];
};
export const retie = (list, id, more) => {
	let n = null;
	return list.map(s =>
		s.ties?.some(t => t.id === id)
			? { ...s, ties: s.ties.map(t => (t.id === id ? (n ||= { ...t, ...more }) : t)) }
			: s,
	);
};
export const untie = (list, id) =>
	list.map(s => {
		if (!s.ties?.some(t => t.id === id)) return s;
		const { ties, ...r } = s;
		const l = ties.filter(t => t.id !== id);
		return l.length ? { ...r, ties: l } : r;
	});
// The place at a distance from the root, and how much it counts beyond the end of a lock
const along = (sp, x) => look(sp, clamp(x / sp.L));

const longOnes = L => {
	const m = max(...L.map(q => q.sp.L));
	return L.filter(q => q.sp.L > m * 0.72);
};
const middleAt = (L, x) => {
	const m = [0, 0, 0];
	for (const q of L)
		along(q.sp, x).p.forEach((v, e) => {
			m[e] += v / L.length;
		});
	return m;
};
const passes = (sp, c) => {
	let best = 9;
	let k = 0;
	sp.P.forEach((p, i) => {
		if (sp.S[i] < sp.L * 0.12) return;
		const d = hypot(p[1] - c[1], (p[0] - c[0]) * 0.35, (p[2] - c[2]) * 0.35);
		if (d < best) {
			best = d;
			k = i;
		}
	});
	const P = sp.P;
	const n = P.length - 1;
	if (k > 0 && k < n) {
		const a = P[k - 1][1];
		const z = P[k + 1][1];
		const f = abs(z - a) > 1e-4 ? clamp((c[1] - a) / (z - a)) : 0.5;
		return [lerp(sp.S[k - 1], sp.S[k + 1], f), 0];
	}
	return [sp.S[k], k === n ? max(0, P[n][1] - c[1]) : 0];
};
// all: the drawn locks with their paths
function gather(G, all) {
	const sets = new Map();
	for (const q of all)
		for (const t of q.s.ties || []) {
			const k = t.id + (t.two && q.s.pair ? (q.side > 0 ? 'a' : 'b') : '');
			(sets.get(k) || sets.set(k, { t, of: [] }).get(k)).of.push(q);
		}
	const up = new Map();
	const root = q => {
		while (up.get(q) !== q) q = up.get(q);
		return q;
	};
	for (const { of } of sets.values())
		for (const q of of) {
			if (!up.has(q)) up.set(q, q);
			up.set(root(q), root(of[0]));
		} // locks that share a tie swing as one
	const bunches = new Map();
	for (const [k, { t, of }] of sets) {
		const r = root(of[0]);
		(bunches.get(r) || bunches.set(r, { key: 't' + k, of: new Set(), rings: [] }).get(r)).rings.push({
			t,
			of,
		});
		of.forEach(q => bunches.get(r).of.add(q));
	}
	for (const b of bunches.values()) {
		b.of = [...b.of];
		b.far = max(...b.of.map(q => q.sp.L));
		b.rings.sort((p, q) => p.t.at - q.t.at);
		b.rings.forEach((g, n) => {
			g.x = b.far * clamp(g.t.at, 0.06, 0.97);
			const c0 = middleAt(longOnes(g.of), g.x);
			g.on = new Map(g.of.map(q => [q, passes(q.sp, c0)]));
			const hold = g.of.filter(q => {
				const [x, short] = g.on.get(q);
				return short < 0.004 && q.sp.L > x + 0.008;
			});
			g.hold = hold;
			g.r =
				(clamp(sqrt(hold.reduce((a, q) => a + q.s.w * max(q.s.h, 0.004), 0) * 0.5), 0.006, 0.042) *
					clamp(g.t.r, 0.4, 2.5)) /
				sqrt(max(1, G.k));
			/* hair packs together in a tie */ g.above = min(
				0.34,
				n ? (g.x - b.far * b.rings[n - 1].t.at) * 0.55 : g.x * 0.8,
			);
			const next = b.rings[n + 1];
			g.below = min(0.26, next ? (b.far * next.t.at - g.x) * 0.55 : 9);
			g.last = !next;
		});
		if (!b.rings.some(g => g.hold.length)) continue;
		const was = new Map(b.of.map(q => [q, q.sp]));
		const mid = (g, d) => {
			let W = 0;
			const m = [0, 0, 0];
			for (const q of g.hold) {
				const sp = was.get(q);
				const x = g.on.get(q)[0] + d;
				const w = smooth(sp.L + 0.02, sp.L - 0.05, x) * smooth(-0.05, 0.02, x) + 1e-4;
				const p = along(sp, max(0, x)).p;
				/* d: how far above (less than 0) or below the tie */ W += w;
				for (let e = 0; e < 3; e++) m[e] += p[e] * w;
			}
			return m.map(v => v / W);
		};
		// the middle line of the bunch, kept out of head and body, smooth
		for (const g of b.rings) {
			if (!g.hold.length) continue;
			const back = mid(g, 0)[2] > G.c[2] ? 1 : -1;
			const keep = p => {
				let v = G.off(p, g.r + 0.006);
				if (v[1] < G.c[1] - 0.06) {
					const c = G.clear(v, back, g.r + 0.01);
					v = [v[0], v[1], c[2]];
				}
				return v;
			};
			g.c = keep(mid(g, 0));
			const a = mid(g, -0.03);
			const z = mid(g, 0.03);
			g.T = nrm(sub(z, a));
			g.N = flat(plainN(G, g.c), g.T);
			g.S = crs(g.T, g.N);
		}
		for (const q of b.of) {
			const sp = was.get(q);
			const n = max(26, sp.P.length - 1);
			const rings = b.rings.filter(g => g.hold.includes(q));
			const P = [];
			const N = [];
			const g0 = b.rings.find(g => g.hold.length);
			if (!g0.hold.includes(q)) {
				const [x, short] = g0.on.get(q) || [g0.x, 0];
				q.at0 = x + short;
				if (!rings.length) continue;
			}
			for (const g of rings) {
				const v = sub(along(sp, g.on.get(q)[0]).p, mid(g, 0));
				const a = dot(v, g.S);
				const d = dot(v, g.N);
				const l = hypot(a, d) || 1;
				g.dir ||= new Map();
				g.dir.set(
					q,
					g.hold.length > 1
						? add(
								[0, 0, 0].map((_, e) => (g.S[e] * a) / l),
								g.N,
								d / l,
							)
						: g.N,
				);
			}
			for (let i = 0; i <= n; i++) {
				const x = (sp.L * i) / n;
				const k0 = along(sp, x);
				let p = k0.p;
				let nn = k0.N;
				for (const g of rings) {
					const x0 = g.on.get(q)[0];
					const d = x - x0;
					const k = d < 0 ? smooth(-min(g.above, x0 * 0.8), 0, d) : 1 - smooth(0, g.below, d);
					const rest = d > 0 && g.last ? 0.45 * smooth(0, 0.05, d) : 0;
					if (k <= 0 && !rest) continue;
					const m = mid(g, d);
					const goal = add(
						d < 0 ? add(m, sub(g.c, mid(g, 0)), k) : add(m, sub(g.c, mid(g, 0)), max(k, rest / 0.45)),
						g.dir.get(q),
						g.r * (g.hold.length > 1 ? 0.52 : 0),
					);
					const f = max(k, rest);
					p = [0, 1, 2].map(e => lerp(p[e], goal[e], f));
					nn = nrm(add(nn, g.dir.get(q), k * 1.6));
				}
				P.push(p);
				N.push(nn);
			}
			const s2 = finish(G, P, 0, {});
			s2.N = N;
			s2.sx = s2.L * q.s.sx;
			s2.az = sp.az;
			q.sp = s2;
			q.pinch = rings.map(g => ({
				i: (g.on.get(q)[0] / sp.L) * n,
				to: clamp((g.r * 0.8) / (q.s.w * 1.0), 0.12, 1),
			}));
			q.at0 = (g0.on.get(q)[0] / sp.L) * s2.L;
		}
	}
	return [...bunches.values()].filter(b => b.rings.some(g => g.hold.length));
}
// The locks get slim where they run through a tie. from: the first corner of this lock
function slim(M, from, sp, pinch) {
	const n = sp.P.length - 1;
	for (let v = from; v < M.n; v++) {
		const p = [M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]];
		let near = 9;
		let at = 0;
		for (let i = 0; i <= n; i++) {
			const d = hypot(sp.P[i][0] - p[0], sp.P[i][1] - p[1], sp.P[i][2] - p[2]);
			if (d < near) {
				near = d;
				at = i;
			}
		}
		let k = 1;
		for (const q of pinch) {
			const d = abs(sp.S[at] - sp.S[clamp(round(q.i), 0, n)]);
			k = min(k, lerp(q.to, 1, smooth(0.004, 0.075, d)));
		}
		if (k < 0.995) for (let e = 0; e < 3; e++) M.pos[v * 3 + e] = sp.P[at][e] + (p[e] - sp.P[at][e]) * k;
	}
}
// What is seen of a tie. W: the joints it hangs on
function knot(M, g, W) {
	const { t, r } = g;
	if (!t.k) return;
	const k = ownColour(t.c);
	const f = { p: g.c, T: g.T, N: g.N, S: g.S };
	const at = d => ({ ...f, p: add(g.c, g.T, d) });
	const from = M.n;
	const own = () => {
		for (let v = from; v < M.n; v++) M.uv[v * 2 + 1] = k.no + 0.5;
	};
	if (t.k === 1) band(M, f, r * 1.02, () => W, 0, k.reg);
	else if (t.k === 3) for (const d of [-1, 0, 1]) band(M, at(d * r * 0.62), r * 0.86, () => W, 0, k.reg);
	else {
		band(M, at(-r * 0.34), r * 0.94, () => W, 0, k.reg);
		band(M, at(r * 0.34), r * 0.94, () => W, 0, k.reg);
		for (const s of [1, -1]) {
			const A = M.n;
			const L = r * 5.5 + 0.02;
			const n = 7;
			for (let i = 0; i <= n; i++) {
				const u = i / n;
				const p = add(
					add(add(g.c, g.N, r * (1.45 + 0.3 * sin(u * 5))), g.T, L * u),
					g.S,
					s * r * (0.35 + 1.5 * u),
				);
				const w = r * lerp(0.42, 0.75, u);
				for (const e of [-1, 1]) M.v(add(p, g.S, e * w), g.N, k.reg + 0.5, k.no + 0.5, W);
			}
			for (let i = 0; i < n; i++) {
				const a = A + i * 2;
				M.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); /* once: the material shows both sides */
			}
		}
	}
	own();
}

// a whole list o: scale, surface, rim (a hat), splitAt, still (no joints, while a finger drags)
export function strands(list, J, B, o = {}) {
	const G = groundOf(J, B, o);
	const M = new Hair(G, 0, 77);
	const all = list.flatMap((s, i) =>
		[1, -1].slice(0, s.pair ? 2 : 1).map(side => ({ s, i, side, sp: pathOf(G, s, side) })),
	);
	const sets = new Map();
	const used = [0, 0, 0, 0];
	const tied = gather(G, all);
	// bundles: strands that swing together share one chain of joints along their middle
	const mids = new Map();
	for (const s of list)
		if (s.pair && s.b) {
			const k = s.g + '_' + s.b;
			const x = min(...s.pts.map(p => abs(p[0])));
			mids.set(k, max(mids.get(k) ?? 0, x));
		}
	const twin = new Set([...mids].filter(e => e[1] > 0.022).map(e => e[0]));
	for (const b of tied) for (const q of b.of) q.bunch = b;
	if (!o.still)
		for (const q of all)
			if (q.bunch) {
				const k = q.bunch.key;
				(sets.get(k) || sets.set(k, []).get(k)).push(q);
				q.k = k;
			} else if (q.s.b) {
				const k = q.s.hold
					? 'h' + q.s.b + (q.s.pair ? (q.side > 0 ? 'a' : 'b') : '')
					: q.s.g +
						'_' +
						q.s.b +
						(twin.has(q.s.g + '_' + q.s.b) ? (q.sp.P[q.sp.P.length - 1][0] - G.c[0] >= 0 ? 'a' : 'b') : '');
				(sets.get(k) || sets.set(k, []).get(k)).push(q);
				q.k = k;
			}
	const chains = new Map();
	for (const [k, l] of sets) {
		const knit = l[0].bunch;
		const held = !!l[0].s.hold || !!knit;
		const from = s => (s.g === 1 && !held ? min(s.sx, 0.55) : s.sx);
		const free = l.map(q => q.sp.L * (1 - from(q.s)));
		const top = max(...free);
		const g = held ? 2 : l[0].s.g;
		if (top < 0.012) continue;
		const lead = l.filter((q, i) => free[i] > top * 0.72);
		const n = 20;
		const P = Array.from({ length: n + 1 }, () => [0, 0, 0]);
		for (const q of lead)
			for (let i = 0; i <= n; i++) {
				const p = look(q.sp, lerp(from(q.s), 1, i / n)).p;
				for (let e = 0; e < 3; e++) P[i][e] += p[e] / lead.length;
			}
		const c = finish(G, P, 0, {});
		c.sx = 0;
		const v = sub(P[n], G.c);
		c.az = atan2(v[0], v[2]) / RAD;
		const { P: Z } = c;
		const C =
			g === 1
				? M.chain('f' + k, c, 1, { stiff: 0.8, back: 0, what: 'ear', bend: 0.22, grav: 0 })
				: M.chain((g === 0 ? 'b' : g === 2 ? 's' : 'x') + k, c, max(1, round(c.L / 0.1)), {
						stiff: lerp(0.8, 0.4, clamp(c.L / 0.5)),
						grav: 1,
						back: 0,
						...(c.L < 0.2 ? { what: 'ear', hz: 2.8, bend: 0.34 } : {}),
					});
		C.az = c.az;
		C.g = knit ? 2 : g;
		C.from = p => {
			let m = 9;
			let at = 0;
			Z.forEach((z, i) => {
				const d = hypot(z[0] - p[0], z[1] - p[1], z[2] - p[2]);
				if (d < m) {
					m = d;
					at = i;
				}
			});
			return c.S[at];
		};
		chains.set(k, C);
	}
	const backs = [...chains.values()].filter(c => c.g === 0);
	for (const b of tied) {
		const C = chains.get(b.key);
		const g = b.rings.find(g => g.hold.length);
		b.C = C;
		if (C) b.x0 = C.from(g.c);
	}
	const low = [];
	for (const q of all) {
		if (o.only && !o.only(q.i)) continue;
		const { s, sp } = q;
		const C = chains.get(q.k);
		const from = M.n;
		const weigh = !C
			? undefined
			: q.bunch
				? d => {
						const x = d + sp.sx - (q.at0 ?? q.bunch.rings[0].x) + q.bunch.x0;
						const h = M.hold(C, x);
						const k = smooth(0, min(0.26, q.bunch.x0 * 0.75), x);
						if (k >= 1) return h;
						const l = [0, 1 - k];
						for (let e = 0; e < h.length; e += 2)
							if (h[e]) l.push(h[e], h[e + 1] * k);
							else l[1] += h[e + 1] * k;
						return l;
					}
				: s.hold
					? (
							off => d =>
								M.hold(C, d + off)
						)(C.from(look(sp, s.sx).p))
					: s.g === 1
						? (d, t) => {
								const k = smooth(0.55, 1, t) * 0.8;
								return k ? [C.first, k, 0, 1 - k] : [0, 1];
							}
						: s.g === 0 && backs.length > 1
							? M.near(backs, sp.az)
							: (
									off => d =>
										M.hold(C, d + off)
								)(C.from(look(sp, s.sx).p));
		M.no = [1, 61, 121, 181][s.g] + (used[s.g]++ % 58);
		draw(M, s, sp, weigh, q.side);
		if (q.pinch) slim(M, from, sp, q.pinch);
		if (onNeck(G, sp)) low.push([from, M.n]);
	}
	for (const b of tied) {
		const first = b.rings.find(g => g.hold.length);
		for (const g of b.rings)
			if (g.hold.length && (!o.only || g.hold.some(q => o.only(q.i)))) {
				M.no = 240;
				knot(M, g, b.C ? M.hold(b.C, b.x0 + g.x - first.x) : [0, 1]);
			}
	}
	const whole = M.n ? M.piece({ name: 'strands_HAIR' }) : null;
	if (whole && low.length) Object.assign(whole, { low, mix: asSkin });
	return whole;
}

const onNeck = (G, sp) =>
	sp.P.every(p => {
		const v = sub(p, G.c);
		return v[1] < -0.08 && v[1] > -0.2 && hypot(v[0], v[2]) < 0.092;
	});
// z/avatar.js asks a piece for each of its places: 1 carried like hair, 0 like the body
function asSkin(v) {
	if (this.lowOf !== this.pos) {
		this.lowOf = this.pos;
		this.lowAt = new Set();
		for (const [a, b] of this.low)
			for (let i = a; i < b; i++)
				this.lowAt.add(spotKey(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]));
	}
	return this.lowAt.has(spotKey(v[0], v[1], v[2])) ? 0 : 1;
}
const spotKey = (x, y, z) => round(x * 2e4) + ',' + round(y * 2e4) + ',' + round(z * 2e4);
function draw(M, s, sp, weigh, side) {
	const q = {
		w: s.w,
		h: s.h,
		r0: s.r0,
		rise: s.rise,
		ts: s.ts,
		tp: s.tp,
		e: s.e,
		nb: s.nb,
		bend: s.bend,
		ih: s.ih,
		nu: s.nu,
		reg: s.reg,
		inn: s.inn,
		weigh,
		edge: s.edge,
		cut: s.cut || 0,
		...(s.c
			? (k => ({ reg: k.reg, id: k.no, idi: k.no, ...(s.ci || s.inn !== s.reg ? {} : { inn: k.reg }) }))(
					ownColour(s.c),
				)
			: {}),
		...(s.ci ? (k => ({ inn: k.reg, idi: k.no }))(ownColour(s.ci)) : {}),
		...(s.mac ? { mac: (p, t) => look(sp, clamp(t)).N } : {}),
	};
	if (s.as === 'curl')
		return M.curl(sp, {
			...q,
			face: s.bend > 0.2 ? 'out' : undefined,
			cw: s.w,
			ch: s.h,
			hand: (s.hand || 1) * side,
			fix: { cr: s.cr, pitch: s.pitch, from: s.from, ph: s.ph * side },
		});
	if (s.as === 'plait' || s.as === 'fish')
		return leaves(M, sp, weigh ? d => weigh(d - sp.sx, d / sp.L) : null, s.w, {
			end: s.ts || 0.86,
			slim: s.e || 0.66,
			...(s.as === 'fish' ? { step: 0.56, lw: 0.36, lh: 0.4, run: 3.6 } : {}),
			q: { reg: s.reg, inn: s.reg },
		});
	if (s.as === 'twist' || s.as === 'loc' || s.as === 'cord')
		return M.rope(sp, { ...q, as: s.as === 'cord' ? 'plait' : s.as });
	if (s.as === 'tie') return band(M, look(sp, 0.5), s.w, weigh ? () => weigh(0, 0.5) : null, 0, s.reg);
	if (s.as === 'drill')
		return drill(M, sp, weigh ? d => weigh(d - sp.sx, d / sp.L) : () => [0, 1], s.w, s.cr || 4.5);
	if (s.as === 'tentacle') return M.tentacle(sp, { ...q, coil: s.cr || 0 });
	if (s.as === 'block') return M.blocks(sp, q);
	if (s.as !== 'lock') return M.wild(sp, { ...q, as: s.as });
	if (!s.ct && isClose(s)) {
		const from = M.n;
		M.lock(sp, q);
		for (let v = from; v < M.n; v++) M.uv[v * 2] = Math.floor(M.uv[v * 2]) + 0.5;
		return M;
	}
	if (!s.ct) return M.lock(sp, q);
	const from = M.idx.length;
	M.lock(sp, { ...q, rowAt: s.at ?? 0.5 });
	return tipColour(M, from, ownColour(s.ct), s.at ?? 0.5);
}
// The rows from the edge on get corners of their own with the second colour: a hard line along one row
function tipColour(M, from, k, at) {
	const twin = new Map();
	const t = v => {
		const y = M.uv[v * 2 + 1];
		return (y - Math.floor(y) - 0.005) / 0.99;
	};
	const copy = v => {
		let q = twin.get(v);
		if (q === undefined) {
			const u = M.uv[v * 2];
			const y = M.uv[v * 2 + 1];
			const p = v * 3;
			const w = v * 4;
			q = M.v(
				[M.pos[p], M.pos[p + 1], M.pos[p + 2]],
				[M.nor[p], M.nor[p + 1], M.nor[p + 2]],
				k.reg + u - Math.floor(u),
				k.no + y - Math.floor(y),
				[0, 1, 2, 3].flatMap(i => [M.si[w + i], M.sw[w + i]]),
			);
			twin.set(v, q);
		}
		return q;
	};
	for (let i = from; i < M.idx.length; i += 3) {
		const l = [M.idx[i], M.idx[i + 1], M.idx[i + 2]];
		if (min(...l.map(t)) >= at - 0.004)
			l.forEach((v, e) => {
				M.idx[i + e] = copy(v);
			});
	}
	return M;
}

// opening a ready style layers: what mane() built, as functions (J, B) => piece
export function open(layers, J, B, o = {}) {
	const G = groundOf(J, B, o);
	const raw = [];
	const tags = new Map();
	for (const make of layers)
		watch(
			{
				rec: (M, as, sp, q, last) => {
					const r = record(G, M, as, sp, q, last, tags);
					if (r) raw.push(r);
				},
			},
			() => make(J, B),
		);
	return tidy(raw, o.max || MAXSTRANDS);
}
const nuCode = [2, 3, 4, 6];
function record(G, M, as, sp, q, last, tags) {
	const g = { 0: 0, 1: 1, 2: 2, 3: 3 }[M.reg] ?? 0;
	const mg = M.G;
	const th = mg.thick;
	const n = clamp(round(sp.L / 0.012), 24, 64);
	const base = [];
	const at = t => look(sp, t);
	if (sp.L < 0.004) return null;
	const rope = as === 'cord' || as === 'twist' || as === 'loc';
	const w = as === 'curl' ? last.cw : (q.w || 0.01) * th;
	const lockish = as === 'lock' || as === 'curl';
	const s = {
		as,
		g,
		w,
		h: as === 'curl' ? last.ch : (q.h ?? w * 0.46),
		r0: q.r0 ?? (rope ? 0.75 : 0.35),
		rise: q.riseM ? min(0.6, q.riseM / sp.L) : (q.rise ?? 0.35),
		ts:
			lockish && as !== 'curl'
				? clamp((q.ts ?? 0.52) * (1 - 0.35 * max(0, mg.spike)) + 0.12 * max(0, -mg.spike))
				: (q.ts ?? (as === 'curl' ? last.ts : 0.52)),
		tp: q.tp ?? 1.7,
		e: q.e ?? (rope ? 0.86 : 0),
		nb: q.nb ?? (as === 'curl' ? 0.42 : 0.38),
		bend: q.bend ?? 1,
		ih: q.ih ?? 0.45,
		nu: q.nu || (w > 0.029 ? 6 : 4),
		edge: q.edge,
		mac: q.mac ? 1 : 0,
		reg: q.reg ?? M.reg,
		inn: q.inn ?? q.reg ?? M.reg,
		sx: clamp(sp.sx / sp.L),
		b: 0,
		body: sp.body || (g === 3 && q.weigh) ? 1 : 0,
		cut: 0,
		pts: [],
	};
	if (as === 'curl')
		Object.assign(s, {
			cr: last.cr,
			pitch: last.pitch,
			from: last.from,
			ph: last.ph,
			hand: last.wd,
			inn: q.inn ?? (q.face === 'out' ? 4 : s.reg),
			nu: q.nu || (q.face === 'out' ? 4 : 3),
			bend: q.face === 'out' ? 0.5 : 0,
			ih: q.face === 'out' ? 0.5 : 0.8,
			r0: 0.8,
			rise: 0.15,
			tp: 1.5,
			e: 0,
		});
	if (as === 'tentacle') s.cr = q.coil ?? 1;
	if (as === 'plait' || as === 'fish') {
		s.e = q.slim ?? 0.66;
		s.ts = min(1, q.end ?? 0.86);
	}
	if (as === 'drill') {
		s.cr = q.turns;
		s.h = s.w;
	}
	// which joints it hangs on: the strongest at its tip
	if (q.weigh) {
		const l = q.weigh(sp.L - sp.sx, 1);
		let k = 0;
		let best = 0.05;
		for (let i = 0; i < l.length; i += 2)
			if (l[i] && l[i + 1] > best) {
				best = l[i + 1];
				k = l[i];
			}
		if (k) {
			const t = g + M.ids[k].replace(/_\d+$/, '');
			if (!tags.has(t)) tags.set(t, 1 + [...tags.keys()].filter(x => x[0] === t[0]).length);
			s.b = min(63, tags.get(t));
		}
	}
	// as few points as keep its line
	const L = sp.L;
	const K = [0, 1];
	const all = Array.from({ length: n + 1 }, (_, i) => {
		const k = at(i / n);
		const N0 = flat(plainN(G, k.p), k.T);
		const S0 = crs(k.T, N0);
		return { p: k.p, roll: atan2(dot(k.N, S0), dot(k.N, N0)) / RAD };
	});
	for (let i = 1; i <= n; i++) {
		while (all[i].roll - all[i - 1].roll > 180) all[i].roll -= 360;
		while (all[i].roll - all[i - 1].roll < -180) all[i].roll += 360;
	}
	const rollAt = t => {
		const f = clamp(t) * n;
		const i = min(n - 1, Math.floor(f));
		return lerp(all[i].roll, all[i + 1].roll, f - i);
	};
	const tol = as === 'curl' || w < 0.009 ? 0.0026 : 0.0014 + 0.05 * min(w, 0.04);
	for (;;) {
		K.sort((a, b) => a - b);
		const pts = K.map(t => [...at(t).p, rollAt(t)]);
		const { P: Q } = line(pts, n);
		let bad = 0;
		let where = 0;
		for (let i = 1; i < n; i++) {
			let d = 9;
			for (let j = max(0, i - 3); j <= min(n, i + 3); j++)
				d = min(d, hypot(...sub([Q[j][0], Q[j][1], Q[j][2]], all[i].p)));
			d += max(0, abs(Q[i][3] - all[i].roll) - 12) * RAD * w;
			if (d > bad) {
				bad = d;
				where = i / n;
			}
		}
		if (bad < tol || K.length >= MAXPTS) {
			s.pts = pts.map(p => [...toRef(G, p, s.body), clamp(round(p[3]), -178, 178)]);
			break;
		}
		let j = 0;
		while (K[j + 1] < where) j++;
		const a = K[j];
		const b = K[j + 1];
		K.push(clamp(where, a + (b - a) * 0.3, b - (b - a) * 0.3));
	}
	return s;
}
// Two strands that mirror each other become one pair; if there are still too many, the finest go first
function tidy(raw, most) {
	const key = s => [s.as, s.g, s.reg, s.inn, s.nu, s.pts.length, round(s.w * 5e3)].join();
	const out = [];
	const join = new Map();
	const left = new Map();
	for (const s of raw) {
		const l = left.get(key(s)) || [];
		const i =
			s.pts[0] &&
			l.findIndex(
				q =>
					!q.pair &&
					q.pts.every((p, k) => hypot(p[0] + s.pts[k][0], p[1] - s.pts[k][1], p[2] - s.pts[k][2]) < 0.0022),
			);
		if (i >= 0 && abs(s.pts[s.pts.length - 1][0]) > 0.004) {
			l[i].pair = 1;
			if (l[i].pts[l[i].pts.length - 1][0] < 0) {
				l[i].pts = l[i].pts.map(p => [-p[0], p[1], p[2], -p[3]]);
			}
			if (s.b && l[i].b && s.b !== l[i].b) join.set(s.g + '|' + s.b, l[i].b);
			l.splice(i, 1);
			continue;
		}
		l.push(s);
		left.set(key(s), l);
		out.push(s);
	}
	for (const s of out) if (!s.pair && s.b) s.b = join.get(s.g + '|' + s.b) ?? s.b;
	if (out.length > most) {
		const len = s =>
			s.pts.reduce((a, p, i) => (i ? a + hypot(...sub(p.slice(0, 3), s.pts[i - 1].slice(0, 3))) : 0), 0);
		const rank = out
			.map((s, i) => [s.w * sqrt(len(s)) * (s.pair ? 1.4 : 1), i])
			.sort((a, b) => b[0] - a[0])
			.slice(0, most)
			.map(r => r[1])
			.sort((a, b) => a - b);
		return rank.map(i => out[i]);
	}
	return out;
}

// as text

const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const NO = new Map([...AB].map((c, i) => [c, i]));
const W0 = 0.001;
const W1 = 0.16;
const LW = Math.log(W1 / W0);
const EDGE = [undefined, 0, 1];
const HEX = /^#[0-9a-f]{6}$/i;
const put = (v, a, b) => AB[clamp(round(((v - a) / (b - a)) * 63), 0, 63)];
const get = (n, a, b) => a + (n / 63) * (b - a);
const big = v => {
	const n = clamp(round(v / 0.0005) + 2048, 0, 4095);
	return AB[n >> 6] + AB[n & 63];
};
const rgb = c => [1, 3, 5].map(i => AB[round((parseInt(c.slice(i, i + 2), 16) / 255) * 63)]).join('');
const hex = l =>
	'#' +
	l
		.map(n =>
			round((n / 63) * 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('');
// a step: fine near zero, coarse far away, 8 bits each way
const FAR = 0.5;
const POW = 2.1;
const q8 = v => clamp(round(Math.sign(v) * min(1, abs(v) / FAR) ** (1 / POW) * 127), -127, 127);
const u8 = n => Math.sign(n) * (abs(n) / 127) ** POW * FAR;
const profile = s =>
	AB[(s.ct ? 15 : KINDS.indexOf(s.as)) + (s.mac ? 16 : 0) + (s.pair ? 32 : 0)] +
	AB[(s.body ? 1 : 0) + (s.cut & 3) * 2 + (s.c ? 8 : 0) + (s.ci ? 16 : 0) + (s.hold ? 32 : 0)] +
	(s.c ? rgb(s.c) : '') +
	(s.ci ? rgb(s.ci) : '') +
	(s.ct ? rgb(s.ct) + put(s.at ?? 0.5, 0, 1) : '') +
	AB[s.g * 16 + max(0, nuCode.indexOf(s.nu)) * 4 + max(0, EDGE.indexOf(s.edge))] +
	AB[clamp(s.reg, 0, 63)] +
	AB[clamp(s.inn, 0, 63)] +
	put(round((s.h / s.w) * 25) / 25, 0, 1.26) +
	put(round(s.r0 * 16) / 16, 0, 1) +
	put(round(s.rise * 12) / 12, 0, 1) +
	put(round(s.ts * 20) / 20, 0, 1) +
	put(round(s.tp * 5) / 5, 0.8, 3.95) +
	put(s.e, 0, 1) +
	put(s.nb, 0, 1) +
	put(s.bend, 0, 1) +
	put(s.ih, 0, 1);
export function pack(list) {
	const pro = new Map();
	const body = list.slice(0, MAXSTRANDS).map(s => {
		const k = profile(s);
		if (!pro.has(k)) pro.set(k, pro.size);
		const roll = s.pts.some(p => abs(p[3]) > 5);
		const P = s.pts;
		const at = P[0].slice(0, 3).map(v => clamp(round(v / 0.0005), -2048, 2047) * 0.0005);
		let way = [0, 0, 0];
		let t =
			AB[pro.get(k)] +
			put(Math.log(clamp(s.w, W0, W1) / W0), 0, LW) +
			put(s.sx, 0, 1) +
			AB[clamp(s.b, 0, 63)] +
			(s.as === 'curl'
				? put(s.cr, 0, 0.063) +
					put(s.pitch, 0, 0.189) +
					put(s.from, 0, 0.189) +
					put(((s.ph % (2 * PI)) + 2 * PI) % (2 * PI), 0, 2 * PI) +
					AB[s.hand > 0 ? 1 : 0]
				: s.as === 'tentacle'
					? put(s.cr || 0, 0, 2)
					: s.as === 'drill'
						? put(s.cr || 4.5, 0, 12.6)
						: '') +
			AB[P.length + (roll ? 32 : 0)] +
			big(at[0]) +
			big(at[1]) +
			big(at[2]) +
			(roll ? put(P[0][3], -180, 180) : '');
		for (let i = 1; i < P.length; i++) {
			const c = [0, 1, 2].map(e => q8(P[i][e] - at[e] - way[e]));
			const n = c.reduce((a, v) => a * 256 + v + 128, 0);
			t +=
				AB[(n >> 18) & 63] +
				AB[(n >> 12) & 63] +
				AB[(n >> 6) & 63] +
				AB[n & 63] +
				(roll ? put(P[i][3], -180, 180) : '');
			const step = c.map((v, e) => way[e] + u8(v));
			for (let e = 0; e < 3; e++) at[e] += step[e];
			const l = hypot(...step);
			const far = i + 1 < P.length ? 1 : 0;
			way = step.map(v => v * far);
		}
		return t;
	});
	return (
		'2' +
		AB[min(63, pro.size)] +
		[...pro.keys()].join('') +
		body.join('') +
		tieText(list.slice(0, MAXSTRANDS))
	);
}
const tieText = list => {
	const l = tiesOf(list).slice(0, MAXTIES);
	return l.length
		? '_' +
				l
					.map(({ t, of }) => {
						const n = clamp(round(t.at * 4095), 0, 4095);
						return (
							AB[clamp(of.length, 1, 63)] +
							of
								.slice(0, 63)
								.map(i => AB[i >> 6] + AB[i & 63])
								.join('') +
							AB[n >> 6] +
							AB[n & 63] +
							put(t.r, 0.4, 2.5) +
							AB[(t.k & 3) + (t.two ? 4 : 0)] +
							rgb(HEX.test(t.c) ? t.c : '#e2b64a')
						);
					})
					.join('')
		: '';
};
// Anything from outside becomes a safe list; a damaged text gives what could be read
export function unpack(t) {
	const out = [];
	const pro = [];
	if (typeof t !== 'string' || t[0] !== '2' || t.length > 9000 || /[^A-Za-z0-9_-]/.test(t)) return out;
	let i = 1;
	const n = () => {
		const v = NO.get(t[i++]);
		if (v === undefined) throw 0;
		return v;
	};
	const two = () => (((n() << 6) | n()) - 2048) * 0.0005;
	try {
		for (let k = n(); k > 0; k--) {
			const a = n();
			const x = n();
			const c1 = x & 8 ? hex([n(), n(), n()]) : '';
			const c2 = x & 16 ? hex([n(), n(), n()]) : '';
			const c3 = (a & 15) === 15 ? hex([n(), n(), n()]) : '';
			const a3 = c3 ? get(n(), 0, 1) : 0;
			const f = n();
			const s = { as: KINDS[a & 15] || 'lock', g: (f >> 4) & 3, reg: n(), inn: n() };
			if (a & 16) s.mac = 1;
			if (a & 32) s.pair = 1;
			s.body = x & 1;
			if (x & 32) s.hold = 1;
			s.cut = min(2, (x >> 1) & 3);
			if (c1) s.c = c1;
			if (c2) s.ci = c2;
			if (c3) {
				s.ct = c3;
				s.at = a3;
			}
			s.nu = nuCode[(f >> 2) & 3];
			s.edge = EDGE[f & 3];
			s.hw = get(n(), 0, 1.26);
			s.r0 = get(n(), 0, 1);
			s.rise = get(n(), 0, 1);
			s.ts = get(n(), 0, 1);
			s.tp = get(n(), 0.8, 3.95);
			s.e = get(n(), 0, 1);
			s.nb = get(n(), 0, 1);
			s.bend = get(n(), 0, 1);
			s.ih = get(n(), 0, 1);
			if (s.reg > 31) s.reg = 0;
			if (s.inn > 31) s.inn = s.reg;
			pro.push(s);
		}
		while (i < t.length && out.length < MAXSTRANDS && t[i] !== '_') {
			const { hw, ...p } = pro[n()] || {};
			if (!p.as) break;
			const s = p;
			s.w = W0 * Math.exp(get(n(), 0, LW));
			s.h = hw * s.w;
			s.sx = get(n(), 0, 1);
			s.b = n();
			if (s.as === 'curl') {
				s.cr = max(0.001, get(n(), 0, 0.063));
				s.pitch = max(0.006, get(n(), 0, 0.189));
				s.from = get(n(), 0, 0.189);
				s.ph = get(n(), 0, 2 * PI);
				s.hand = n() ? 1 : -1;
			} else if (s.as === 'tentacle') s.cr = get(n(), 0, 2);
			else if (s.as === 'drill') s.cr = max(0.5, get(n(), 0, 12.6));
			const m0 = n();
			const roll = m0 & 32;
			const m = m0 & 31;
			if (m < 2 || m > MAXPTS) break;
			const at = [two(), two(), two()];
			let way = [0, 0, 0];
			s.pts = [[...at, roll ? get(n(), -180, 180) : 0]];
			for (let k = 1; k < m; k++) {
				const v = n() * 262144 + n() * 4096 + n() * 64 + n();
				const c = [Math.floor(v / 65536) - 128, ((v >> 8) & 255) - 128, (v & 255) - 128];
				const step = c.map((q, e) => way[e] + u8(q));
				for (let e = 0; e < 3; e++) at[e] = clamp(at[e] + step[e], -1.6, 1.6);
				way = k + 1 < m ? step : [0, 0, 0];
				s.pts.push([...at, roll ? get(n(), -180, 180) : 0]);
			}
			out.push(s);
		}
		for (let id = 1; (t[i] === '_' && id === 1) || (id > 1 && id <= MAXTIES && i < t.length); id++) {
			if (id === 1) i++;
			const of = Array.from({ length: n() }, () => (n() << 6) | n());
			const q = { id, at: ((n() << 6) | n()) / 4095, r: get(n(), 0.4, 2.5) };
			const x = n();
			q.k = x & 3;
			q.two = x & 4 ? 1 : 0;
			q.c = hex([n(), n(), n()]);
			for (const j of new Set(of)) if (out[j] && out[j].as !== 'tie') (out[j].ties ||= []).push(q);
		}
	} catch {}
	return out;
}
export const cleanStrands = t => {
	const l = unpack(t);
	return l.length ? pack(l) : '';
};
ownStrands(
	Object.assign((t, J, B, o) => strands(unpack(t), J, B, o), {
		scalp: (t, piece, J, B, o) => sinkScalp(unpack(t), piece, J, B, o),
	}),
);
// Opens a whole head of hair: h as for mane()
export function openHead(h, J, B, scale = 1, surface) {
	const { gear } = mane({ ...h, strands: '', locks: [], hat: undefined, glasses: 0 }, scale, surface);
	const l = open(
		gear.map(g => g.make),
		J,
		B,
		{ scale, surface },
	);
	return l.length ? pack(l) : '';
}

const seat = hero => {
	const w = wearer(hero);
	const G = groundOf(w.B.J, w.B, w);
	const bone = hero.av.bones[H('C_Head')];
	const jh = hero.av.J[H('C_Head')];
	const o = hero.av.W([0, 0, 0], 'hair');
	const k = [0, 1, 2].map(
		e =>
			hero.av.W(
				[0, 1, 2].map(i => (i === e ? 1 : 0)),
				'hair',
			)[e] - o[e],
	);
	const skin = p =>
		new THREE.Vector3(...hero.av.W(p, '').map((v, e) => v - jh[e])).applyMatrix4(bone.matrixWorld);
	return {
		w,
		G,
		o,
		k,
		skin,
		/* and back: the place at rest whose skin is there */ under: v => {
			const t = v.clone().applyMatrix4(bone.matrixWorld.clone().invert());
			const T = [t.x + jh[0], t.y + jh[1], t.z + jh[2]];
			let p = T.map((x, e) => (x - o[e]) / k[e]);
			for (let i = 0; i < 60; i++) {
				const q = hero.av.W(p, '');
				p = p.map((x, e) => x + (T[e] - q[e]) * 0.4);
			}
			return p;
		},
		out: p => new THREE.Vector3(...p.map((v, e) => o[e] + v * k[e] - jh[e])).applyMatrix4(bone.matrixWorld),
		into: v => {
			const q = v.clone().applyMatrix4(bone.matrixWorld.clone().invert());
			return [q.x, q.y, q.z].map((x, e) => (x + jh[e] - o[e]) / k[e]);
		},
	};
};
// Which strand was tapped, as [number, side], or null. hit: a raycast result on the hair
export function hitStrand(hit, list, hero) {
	if (hit.object?.name && hit.object.name !== 'strands_HAIR') return null;
	const p = baryRest(hit);
	if (!p) return null;
	const { G } = seat(hero);
	let best = 1.6;
	let at = null;
	list.forEach((s, i) => {
		for (const side of s.pair ? [1, -1] : [1])
			for (const q of seenPath(hero, G, list, s, side).P) {
				const d = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / (s.w * 1.1 + 0.004);
				if (d < best) {
					best = d;
					at = [i, side];
				}
			}
	});
	return at;
}
const drawnPaths = (G, list) =>
	list.flatMap((s, i) => (s.pair ? [1, -1] : [1]).map(side => ({ s, i, side, sp: pathOf(G, s, side) })));

let knitLast = null;
function knitted(hero, G, list) {
	const on = list.filter(s => s.ties);
	if (knitLast?.hero === hero && knitLast.on.length === on.length && on.every((s, k) => s === knitLast.on[k]))
		return knitLast;
	const all = drawnPaths(G, on);
	return (knitLast = { hero, on, all, bunches: gather(G, all) });
}
const seenPath = (hero, G, list, s, side) =>
	(s.ties && list && knitted(hero, G, list).all.find(q => q.s === s && q.side === side)?.sp) ||
	pathOf(G, s, side);
// A tap that wants to tie: { at, ids }
export function tieSpot(hit, list, hero, picked) {
	const p = baryRest(hit);
	if (!p) return null;
	const { G } = seat(hero);
	const all = drawnPaths(G, list).filter(
		q => q.s.as !== 'tie' && (picked?.size ? picked.has(q.i) : q.s.g !== 1 && !isClose(q.s) && q.s.sx < 0.97),
	);
	let near = 9;
	for (const { sp } of all)
		sp.P.forEach(v => {
			near = min(near, hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]));
		});
	if (!all.length || near > 0.09) return null;
	/* picked: all of them */ const low = all.filter(
		q => picked?.size || q.sp.P[q.sp.P.length - 1][1] < G.c[1] - 0.05,
	);
	const L = longOnes(low.length ? low : all);
	const far = max(...L.map(q => q.sp.L));
	let best = 9;
	let at = 0.5;
	for (let i = 6; i <= 95; i++) {
		const d = abs(middleAt(L, (far * i) / 100)[1] - p[1]);
		if (d < best) {
			best = d;
			at = i / 100;
		}
	}
	const ids = [...new Set((low.length ? low : all).map(q => q.i))];
	return ids.length ? { at, ids } : null;
}
// Where the ties are now, in the world: [{ id, side, p, r }]
export function tiePlaces(list, hero) {
	if (!tiesOf(list).length) return [];
	const { G, out, k } = seat(hero);
	const size = hero.group.scale.x * abs(k[1]);
	return knitted(hero, G, list).bunches.flatMap(b =>
		b.rings
			.filter(g => g.hold.length)
			.map(g => ({
				id: g.t.id,
				side: g.hold.some(q => q.side > 0) && !g.hold.every(q => q.side < 0) ? 1 : -1,
				p: out(g.c),
				r: g.r * size,
			})),
	);
}
// Slides a tie along its hair to the place that is nearest to the finger on the screen
export function slideTo(list, hero, id, side, x, y, px) {
	const { G, out } = seat(hero);
	const t = tiesOf(list).find(q => q.t.id === id);
	if (!t) return null;
	const L = drawnPaths(G, list).filter(q => t.of.includes(q.i) && (!t.t.two || !q.s.pair || q.side === side));
	const far = max(...L.map(q => q.sp.L));
	const lead = longOnes(L);
	let best = 1e9;
	let at = t.t.at;
	for (let i = 6; i <= 95; i++) {
		const s = px(out(middleAt(lead, (far * i) / 100)));
		const c = hypot(s[0] - x, s[1] - y);
		if (c < best) {
			best = c;
			at = i / 100;
		}
	}
	return at;
}
// Places along a strand in the world: n + 1 of them from root to tip
export function placesOf(s, hero, side = 1, n = 2, list) {
	const { G, out, skin } = seat(hero);
	const sp = seenPath(hero, G, list, s, side);
	const put = onNeck(G, sp) ? skin : out;
	return Array.from({ length: n + 1 }, (_, i) => put(look(sp, i / n).p));
}
// A handle was dragged to a place in the world
export function pull(s, which, to, hero, side = 1, eye) {
	const { G, into } = seat(hero);
	const H0 = s.pts.map(p => toHead(G, [p[0] * side, p[1], p[2]], s.body));
	const L = [0];
	for (let i = 1; i < H0.length; i++) L.push(L[i - 1] + hypot(...sub(H0[i], H0[i - 1])));
	const sp = pathOf(G, s, side);
	const was = look(sp, which / 2).p;
	let goal = onNeck(G, sp) ? seat(hero).under(to) : into(to);
	const gap = 0.0035 + s.w * 0.12;
	const inside = p => {
		const v = sub(p, G.c);
		const r = hypot(...v) || 1e-6;
		return r < G.skin(v.map(x => x / r)) + gap;
	};
	if (which && eye && inside(goal)) {
		const E = into(eye);
		const on = t => [0, 1, 2].map(e => lerp(E[e], goal[e], t));
		let hi = 1;
		for (let i = 0; i <= 160; i++)
			if (inside(on(i / 160))) {
				hi = i / 160;
				break;
			}
		let lo = max(0, hi - 1 / 160);
		for (let i = 0; i < 12; i++) {
			const m = (lo + hi) / 2;
			inside(on(m)) ? (hi = m) : (lo = m);
		}
		goal = on(lo);
	}
	if (which === 0) {
		const v = sub(goal, G.c);
		const r = hypot(...v) || 1;
		const d = v.map(x => x / r);
		const u = sub(was, G.c);
		goal = add(G.c, d, G.skin(d) + clamp(hypot(...u) - G.skin(nrm(u)), -0.003, 0.02));
	}
	const d = sub(goal, was);
	const all = L[L.length - 1] || 1;
	return H0.map((p, i) => {
		const t = L[i] / all;
		const k = which === 0 ? (1 - t) ** 1.6 : which === 2 ? t ** 1.6 : sin(PI * t) ** 1.2;
		let q = add(p, d, k);
		if (i) q = G.off(q, 0.003 + s.w * 0.12);
		const r = toRef(G, q, s.body);
		return [r[0] * side, r[1], r[2], s.pts[i][3]];
	});
}
// made of, and locks drawn with a finger What a lock can be made of on the page
export const MADE = { lock: 'Lock', plait: 'Braid', twist: 'Rope', curl: 'Curl' };
const LOOKS = {
	lock: { r0: 0.4, rise: 0.25, ts: 0.5, tp: 1.6, e: 0, nb: 0.42, bend: 1, ih: 0.45, nu: 4, cut: 0, k: 0.42 },
	plait: { r0: 0.8, rise: 0.2, ts: 0.9, tp: 1.8, e: 0.7, nb: 0.4, bend: 1, ih: 0.45, nu: 4, cut: 0, k: 0.5 },
	twist: { r0: 0.8, rise: 0.2, ts: 0.9, tp: 1.8, e: 0.8, nb: 0.4, bend: 1, ih: 0.45, nu: 4, cut: 0, k: 0.5 },
	curl: {
		r0: 0.8,
		rise: 0.18,
		ts: 0.7,
		tp: 1.6,
		e: 0.2,
		nb: 0.42,
		bend: 0.5,
		ih: 0.5,
		nu: 4,
		cut: 0,
		k: 0.45,
	},
};
export const madeOf = s =>
	s.as in MADE ? s.as : s.as === 'fish' ? 'plait' : s.as === 'loc' || s.as === 'cord' ? 'twist' : '';
export function remake(s, as) {
	if (s.as === as || !(as in MADE) || s.as === 'tie') return s;
	const { was = {}, ct, at, cr, pitch, from, ph, hand, mac, ...r } = s;
	const { pts, pair, g, w, h, reg, inn, c, ci, b, body, sx, hold, ties, ...look } = r;
	const keep = { ...was, [s.as]: { ...look, h: h / w, ct, at, cr, pitch, from, ph, hand, mac } };
	const old = keep[as];
	const { k, ...fresh } = LOOKS[as];
	const n = { ...r, ...(old || fresh), as, was: keep };
	n.h = w * (old ? old.h : k);
	if (as === 'curl' && !old?.cr) {
		n.cr = clamp(w * 1.05, 0.008, 0.06);
		n.pitch = clamp(n.cr * 3.8, 0.03, 0.18);
		n.from = 0.03;
		n.ph = 0;
		n.hand = 1;
	}
	for (const q of ['ct', 'at', 'cr', 'pitch', 'from', 'ph', 'hand', 'mac'])
		if (n[q] === undefined) delete n[q];
	return n;
}
// Pieces of one drawn line: each begins where the one before it ends
export function wholeOf(list, i) {
	const near = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.007;
	const like = (a, b) => a.as === b.as && abs(a.w - b.w) < a.w * 0.12 && !!a.pair === !!b.pair;
	const one = (k, way) =>
		list.findIndex(
			(s, j) =>
				j !== k &&
				like(s, list[k]) &&
				(way > 0
					? near(s.pts[0], list[k].pts[list[k].pts.length - 1])
					: near(s.pts[s.pts.length - 1], list[k].pts[0])),
		);
	const out = [i];
	for (let k = one(i, 1); k >= 0 && !out.includes(k); k = one(k, 1)) out.push(k);
	for (let k = one(i, -1); k >= 0 && !out.includes(k); k = one(k, -1)) out.unshift(k);
	return out;
}
// The place under a finger in the space of the head, for drawn()
export const drawnAt = (hit, hero) => {
	const p = baryRest(hit);
	return p ? [...p] : null;
};

export function drawn(way, hero, like = {}) {
	const { G } = seat(hero);
	const as = like.as in MADE ? like.as : 'lock';
	const w = like.w || 0.022;
	const { k, ...look0 } = LOOKS[as];
	const h = w * k;
	const lift =
		as === 'plait'
			? w * 0.46 + 0.002
			: as === 'twist'
				? w * 0.82 + 0.001
				: as === 'curl'
					? 0.004
					: h * 0.5 + 0.002;
	const step = 0.006;
	const even = (Q, d) => {
		const L = [0];
		for (let i = 1; i < Q.length; i++) L.push(L[i - 1] + hypot(...sub(Q[i], Q[i - 1])));
		const all = L[L.length - 1];
		const n = max(2, round(all / d));
		let j = 0;
		return Array.from({ length: n + 1 }, (_, i) => {
			const s = (all * i) / n;
			while (j < Q.length - 2 && L[j + 1] < s) j++;
			const f = clamp((s - L[j]) / (L[j + 1] - L[j] || 1));
			return Q[j].map((v, e) => lerp(v, Q[j + 1][e], f));
		});
	};
	if (way.length < 2) return [];
	let P = even(way, step);
	if ((P.length - 1) * step < 0.03) return [];
	const calm = (Q, r) =>
		Q.map((p, i) => {
			const m = min(r, i, Q.length - 1 - i);
			if (!m) return p;
			const o = [0, 0, 0];
			let W = 0;
			for (let j = -m; j <= m; j++) {
				const f = m + 1 - abs(j);
				W += f;
				for (let e = 0; e < 3; e++) o[e] += Q[i + j][e] * f;
			}
			return o.map(v => v / W);
		});
	// a finger that goes on often runs back a little first
	{
		const same = min(0.024, w * 1.1);
		const most = round(0.36 / step);
		for (let i = 0; i < P.length - 9; i++)
			for (let j = min(P.length - 1, i + most); j >= i + 8; j--) {
				let k = 0;
				const m = (j - i) >> 1;
				while (k <= m && hypot(...sub(P[i + k], P[j - k])) < same) k++;
				if (k > m) {
					P = [...P.slice(0, i + 1), ...P.slice(j)];
					break;
				}
			}
		P = even(P, step);
	}
	const ring = P.map(p => {
		const v = sub(p, G.c);
		return v[1] < -0.08 && v[1] > -0.2 && hypot(v[0], v[2]) < 0.08 ? hypot(v[0], v[2]) : 0;
	});
	const wide = ring.map((r, i) => {
		if (!r) return 0;
		let a = 0;
		let W = 0;
		for (let j = max(0, i - 5); j <= min(ring.length - 1, i + 5); j++)
			if (ring[j]) {
				const f = 6 - abs(j - i);
				a += ring[j] * f;
				W += f;
			}
		return a / W;
	});
	P = calm(P, 5);
	const out = P.map(p => sub(p, G.c));
	const head = out.map(
		v => v[1] > (hypot(v[0], v[2]) < 0.075 ? -0.088 : -0.115) && hypot(...v) < G.K.R(nrm(v)) + 0.075,
	);
	const far = out.map((v, i) => (head[i] ? hypot(...v) - G.K.R(nrm(v)) : 0));
	const high = far.map((_, i) => {
		let m = 0;
		for (let j = max(0, i - 3); j <= min(far.length - 1, i + 3); j++) if (head[j]) m = max(m, far[j]);
		return m;
	});
	const flat1 = high.map((_, i) => {
		let a = 0;
		let W = 0;
		for (let j = max(0, i - 9); j <= min(high.length - 1, i + 9); j++)
			if (head[j]) {
				const f = 10 - abs(j - i);
				a += high[j] * f;
				W += f;
			}
		return W ? a / W : 0;
	});
	P = P.map((p, i) => {
		const v = out[i];
		const d = nrm(v);
		if (head[i]) return add(G.c, d, G.K.R(d) + max(flat1[i], 0.002) + lift);
		const o = nrm([v[0], 0, v[2]]);
		return add(p, o, lift + 0.002);
	});
	P = calm(P, 6);
	P = P.map((p, i) => {
		if (!wide[i] || head[i]) return p;
		const x = p[0] - G.c[0];
		const z = p[2] - G.c[2];
		const r = hypot(x, z) || 1e-6;
		const f = max(1, (wide[i] + lift + 0.002) / r);
		return [G.c[0] + x * f, p[1], G.c[2] + z * f];
	});
	// where it leaves the head: from there on it swings, and that part is never cut in two
	let leave = P.length - 1;
	for (let i = P.length - 1; i > 0 && P[i][1] - G.c[1] < -0.022; i--) leave = i;
	const hangs = leave < P.length - 4;
	const body = P[P.length - 1][1] - G.c[1] < -0.17 ? 1 : 0;
	const fit = (a, b, n) => {
		const Q = P.slice(a, b + 1);
		const K = Array.from({ length: n + 1 }, (_, i) => Q[round(((Q.length - 1) * i) / n)]);
		const { P: R } = line(K, Q.length - 1);
		return [
			K,
			max(
				...R.map((r, i) => {
					let d = 9;
					for (let j = max(0, i - 3); j <= min(Q.length - 1, i + 3); j++) d = min(d, hypot(...sub(r, Q[j])));
					return d;
				}),
			),
		];
	};
	const best = (a, b, most) => {
		let r = null;
		for (let n = 1; n <= most; n++) {
			r = fit(a, b, n);
			if (r[1] < 0.0025) break;
		}
		return r;
	};
	let cuts = [0, P.length - 1];
	for (let n = 1; n < 6; n++) {
		const last = hangs
			? min(leave - 2, round(((P.length - 1) * (n - 1)) / n))
			: round(((P.length - 1) * (n - 1)) / n);
		cuts =
			n === 1
				? [0, P.length - 1]
				: [...Array.from({ length: n - 1 }, (_, i) => round((last * i) / (n - 1))), last, P.length - 1];
		if (cuts.slice(1).every((b, i) => b - cuts[i] > 1 && best(cuts[i], b, MAXPTS - 1)[1] < 0.0075)) break;
	}
	const N = cuts.length - 1;
	const bundle = like.b || 0;
	return cuts.slice(1).map((b, i) => {
		const a = cuts[i];
		const end = i === N - 1;
		const [K] = best(a, b, MAXPTS - 1);
		const free = end && hangs;
		const on = end && body;
		const pts = K.map(p => [...toRef(G, p, on), 0]);
		return {
			as,
			g: 3,
			reg: like.reg ?? 0,
			inn: like.inn ?? 4,
			edge: 1,
			...look0,
			...(as === 'curl'
				? { cr: clamp(w * 1.05, 0.008, 0.06), pitch: clamp(w * 4, 0.03, 0.18), from: 0.03, ph: 0, hand: 1 }
				: {}),
			w,
			h,
			...(like.c ? { c: like.c } : {}),
			...(like.ci ? { ci: like.ci } : {}),
			...(i ? { r0: 1, rise: 0 } : {}),
			...(end ? {} : { ts: 1, e: 1, tp: 4 }),
			sx: free ? clamp((leave - a) / (b - a), 0.02, 0.98) : 1,
			b: free ? bundle || 1 : 0,
			body: on,
			pts,
		};
	});
}
// The strand up to a share t of its length: what a cut leaves
export function trim(s, t) {
	t = clamp(t, 0.06, 1);
	if (t > 0.995) return s;
	const n = clamp(Math.ceil(s.pts.length * t) + 1, 2, MAXPTS);
	const { P } = line(s.pts, 60);
	const last = 60 * t;
	const at = f => {
		const i = min(59, Math.floor(f));
		return P[i].map((v, e) => lerp(v, P[i + 1][e], f - i));
	};
	return { ...s, sx: min(1, s.sx / t), pts: Array.from({ length: n }, (_, i) => at((last * i) / (n - 1))) };
}
// Moves, turns and scales several strands together round the middle of their roots
export function shift(list, { move = [0, 0, 0], turn = 0, size = 1 } = {}) {
	const c = [0, 1, 2].map(e => list.reduce((a, s) => a + s.pts[0][e], 0) / (list.length || 1));
	const axis = nrm(c);
	const a = turn * RAD;
	const C = cos(a);
	const Z = sin(a);
	const own = size === 1 ? null : list.map((_, i) => list[wholeOf(list, i)[0]].pts[0]);
	return list.map((s, i) => ({
		...s,
		w: clamp(s.w * size, W0, W1),
		h: s.h * size,
		pts: s.pts.map(p => {
			let v = [0, 1, 2].map(e => p[e]);
			if (own) {
				const o = own[i];
				const far = hypot(...v);
				v = v.map((x, e) => o[e] + (x - o[e]) * size);
				const r = hypot(...v) || 1;
				const low = Math.min(far, REF + 0.004);
				if (r < low) v = v.map(x => (x / r) * low);
			}
			v = v.map((x, e) => x - c[e]);
			if (turn) {
				const k = crs(axis, v);
				const g = dot(axis, v) * (1 - C);
				v = v.map((x, e) => x * C + k[e] * Z + axis[e] * g);
			}
			return [...v.map((x, e) => c[e] + x + move[e]), p[3]];
		}),
	}));
}
// A new lock at a tapped place, shaped like another one if given
export function plant(hit, hero, like) {
	const p = baryRest(hit);
	if (!p) return null;
	const { G } = seat(hero);
	const v = nrm(sub(p, G.c));
	const out = nrm([v[0], 0, v[2] || 0.01]);
	const pts = [
		[0, 0],
		[0.03, 0.01],
		[0.07, 0.014],
		[0.12, 0.012],
	].map(([down, lift]) => {
		const q = [v[0] * REF + out[0] * down * 0.25, v[1] * REF - down, v[2] * REF + out[2] * down * 0.25];
		const r = hypot(...q) || 1;
		const m = max(r, REF + lift);
		return [...q.map(x => (x / r) * m), 0];
	});
	return {
		as: 'lock',
		w: 0.016,
		h: 0.0065,
		r0: 0.5,
		rise: 0.25,
		ts: 0.5,
		tp: 1.6,
		e: 0,
		nb: 0.42,
		bend: 1,
		ih: 0.45,
		nu: 4,
		edge: 1,
		reg: 0,
		inn: 4,
		sx: 0.35,
		cut: 0,
		...(like || {}),
		g: 0,
		b: 0,
		body: 0,
		pair: undefined,
		pts,
	};
}
// While a finger drags: only the picked strands are built again, the rest is kept
export function previewStrands(hero, list, sel) {
	const m = hero.meshes?.find(q => q.name === 'strands_HAIR');
	if (!m) return false;
	const { w, o, k } = seat(hero);
	const opt = { scale: w.scale, surface: w.surface, still: 1 };
	const knit = tiesOf(list).filter(q => q.of.some(i => !sel.has(i)));
	const some = f =>
		tiesOf(list).length
			? strands(list, w.B.J, w.B, { ...opt, only: f })
			: strands(
					list.filter((_, i) => f(i)),
					w.B.J,
					w.B,
					opt,
				);
	const key =
		[...sel].join() +
		'/' +
		list.length +
		knit.map(q => [q.t.id, q.t.at, q.t.r, q.t.k, q.t.c, q.t.two]).join();
	let keep = m.userData.rest;
	if (!keep || keep.key !== key) keep = m.userData.rest = { key, p: some(i => !sel.has(i)) };
	const parts = [keep.p, some(i => sel.has(i))].filter(Boolean);
	const n = parts.reduce((a, p) => a + p.n, 0);
	const hd = hero.av.skel.bones.indexOf(hero.av.bones[H('C_Head')]);
	const F = c => new Float32Array(n * c);
	const pos = F(3);
	const nor = F(3);
	const rest = F(3);
	const uv = F(2);
	const si = new Uint16Array(n * 4).fill(hd);
	const sw = F(4);
	const idx = [];
	let at = 0;
	const flat = [];
	for (const p of parts) {
		if (p.low) for (const [a, b] of p.low) for (let i = a; i < b; i++) flat.push(i + at);
		rest.set(p.pos, at * 3);
		nor.set(p.nor, at * 3);
		uv.set(p.uv, at * 2);
		for (const i of p.idx) idx.push(i + at);
		at += p.n;
	}
	for (let i = 0; i < n; i++) {
		for (let e = 0; e < 3; e++) pos[i * 3 + e] = o[e] + rest[i * 3 + e] * k[e];
		sw[i * 4] = 1;
	}
	for (const i of flat)
		pos.set(
			hero.av.W([rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]], ''),
			i * 3,
		); /* on the neck: like the skin */
	const g = m.geometry;
	const put = (name, a, c) => g.setAttribute(name, new THREE.BufferAttribute(a, c));
	g.dispose();
	put('position', pos, 3);
	put('normal', nor, 3);
	put('aRest', rest, 3);
	put('uv', uv, 2);
	put('skinIndex', si, 4);
	put('skinWeight', sw, 4);
	g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
	m.boundingSphere = m.boundingBox = null;
	m.userData.preview = 1;
	hero.made = null;
	return true;
}
// Slides a strand over the skull: turn in degrees round the head, up in degrees over it
export function sweep(s, turn, up, root = 0) {
	const n = s.pts.length - 1;
	return {
		...s,
		pts: s.pts.map((p, i) => {
			const k = lerp(root, 1, smooth(0, 0.75, i / n));
			const a = turn * RAD * k;
			const C = cos(a);
			const Z = sin(a);
			const q = [p[0] * C + p[2] * Z, p[1], p[2] * C - p[0] * Z];
			const r = hypot(...q);
			const h = hypot(q[0], q[2]) || 1e-5;
			const on = smooth(-0.1, -0.03, q[1]);
			const e = Math.asin(clamp(q[1] / (r || 1), -1, 1)) + up * RAD * k * on;
			const m = clamp(e, -1.5, 1.52);
			const f = lerp(h, cos(m) * r, on) / h;
			return [q[0] * f, lerp(q[1] + up * RAD * k * REF, sin(m) * r, on), q[2] * f, p[3]];
		}),
	};
}

export function headAngles(v, hero) {
	const { G, into } = seat(hero);
	const d = nrm(sub(into(v), G.c));
	return [atan2(d[0], d[2]) / RAD, Math.asin(clamp(d[1], -1, 1)) / RAD];
}
// One small stroke of a comb: from a to b in the world, both on the hair
export function comb(list, a, b, hero, { reach = 0.03, only, both = true } = {}) {
	const { G, into } = seat(hero);
	const A = into(a);
	const B = into(b);
	const d = sub(B, A);
	const step = hypot(...d);
	const moved = new Set();
	if (step < 1e-5) return { list, moved };
	const out = list.map((s, i) => {
		if ((only && !only.has(i)) || s.as === 'tie') return s;
		for (const side of s.pair && both ? [1, -1] : [1]) {
			const P = s.pts.map(p => toHead(G, [p[0] * side, p[1], p[2]], s.body));
			const L = [0];
			for (let k = 1; k < P.length; k++) L.push(L[k - 1] + hypot(...sub(P[k], P[k - 1])));
			const all = L[L.length - 1] || 1;
			const sp = seenPath(hero, G, list, s, side);
			let near = 9;
			let at = 0;
			for (let k = 0; k <= 30; k++) {
				const m = hypot(...sub(look(sp, k / 30).p, A));
				if (m < near) {
					near = m;
					at = k / 30;
				}
			}
			const w = 1 - smooth(reach * 0.35, reach, near);
			if (w < 0.02 || at < 0.04) continue;
			const Q = [P[0]];
			const lift = P.map(p => {
				const v = sub(p, G.c);
				const r = hypot(...v) || 1;
				return r - G.skin(v.map(x => x / r));
			});
			for (let k = 1; k < P.length; k++) {
				const t = L[k] / all;
				const g = w * smooth(at - 0.3, at + 0.12, t);
				const want = add(P[k], d, g);
				const from = Q[k - 1];
				const len = L[k] - L[k - 1];
				const v = sub(want, from);
				const l = hypot(...v) || 1;
				let q = add(from, v, len / l);
				if (lift[k] < 0.05) {
					const u = sub(q, G.c);
					const r = hypot(...u) || 1;
					const e = u.map(x => x / r);
					const on = 1 - smooth(0.028, 0.05, lift[k]);
					const need = G.skin(e) + lift[k];
					q = add(G.c, e, lerp(max(r, G.skin(e) + 0.004), need, on));
				} else q = G.off(q, 0.004 + s.w * 0.1);
				Q.push(q);
			}
			moved.add(i);
			return {
				...s,
				pts: Q.map((q, k) => {
					const r = toRef(G, q, s.body);
					return [r[0] * side, r[1], r[2], s.pts[k][3]];
				}),
			};
		}
		return s;
	});
	return { list: out, moved };
}
// k: 0 as it is, 1 straight from the place where it leaves the head to its tip, -1 bent twice as much
export function straighten(s, k) {
	const n = s.pts.length - 1;
	if (n < 2 || !k) return s;
	const L = [0];
	for (let i = 1; i <= n; i++)
		L.push(L[i - 1] + hypot(...sub(s.pts[i].slice(0, 3), s.pts[i - 1].slice(0, 3))));
	let a = 0;
	while (
		a < n - 1 &&
		hypot(s.pts[a + 1][0], s.pts[a + 1][1], s.pts[a + 1][2]) < REF + 0.03 &&
		L[a + 1] / L[n] < 0.85
	)
		a++;
	const A = s.pts[a];
	const B = s.pts[n];
	const len = L[n] - L[a] || 1;
	return {
		...s,
		pts: s.pts.map((p, i) => {
			if (i <= a || i === n) return p;
			const t = (L[i] - L[a]) / len;
			const q = [0, 1, 2].map(e => p[e] + (lerp(A[e], B[e], t) - p[e]) * k);
			const r = hypot(...q) || 1;
			const low = REF + 0.004;
			return [...(r < low ? q.map(v => (v / r) * low) : q), p[3]];
		}),
	};
}

const across = (P, i) => {
	const n = P.length - 1;
	const t = nrm(sub(P[min(n, i + 1)], P[max(0, i - 1)]));
	const o = nrm(P[i].slice(0, 3));
	return nrm(crs(t, flat(o, t)));
};
// Several locks become one wide one that lies where they lay, as far as the outermost reached
export function join(list) {
	if (list.length < 2) return list[0];
	const N = 24;
	const Q = list.map(s => line(s.pts, N).P);
	const main = list.reduce((a, s) => (s.w > a.w ? s : a));
	const M = Array.from({ length: N + 1 }, (_, i) => {
		const m = [0, 1, 2, 3].map(e => Q.reduce((a, q) => a + q[i][e], 0) / Q.length);
		const r = Q.reduce((a, q) => a + hypot(q[i][0], q[i][1], q[i][2]), 0) / Q.length;
		const l = hypot(m[0], m[1], m[2]) || 1;
		return [(m[0] / l) * r, (m[1] / l) * r, (m[2] / l) * r, m[3]];
	});
	let half = 0;
	for (const i of [10, 13, 16, 19]) {
		const c = across(M, i);
		let a = 0;
		Q.forEach((q, k) => {
			a = max(a, abs(dot(sub(q[i], M[i]), c)) + list[k].w);
		});
		half += a / 4;
	}
	const n = clamp(max(...list.map(s => s.pts.length)), 4, MAXPTS);
	const blunt = list.filter(s => s.e > 0.5 || s.cut).length * 2 >= list.length;
	const w = clamp(half, main.w, 0.1);
	return {
		...main,
		as: 'lock',
		w,
		h: clamp(max(...list.map(s => s.h)) * 1.15, 0.003, 0.016),
		nu: 6,
		sx: list.reduce((a, s) => a + s.sx, 0) / list.length,
		body: max(...list.map(s => s.body || 0)),
		pair: list.every(s => s.pair) ? 1 : undefined,
		...(blunt ? { cut: 2, e: 0.9, ts: 0.9 } : {}),
		pts: Array.from({ length: n }, (_, i) => {
			const f = (i / (n - 1)) * N;
			const k = min(N - 1, Math.floor(f));
			return M[k].map((v, e) => lerp(v, M[k + 1][e], f - k));
		}),
	};
}
// One lock becomes two halves side by side
export function split(s) {
	const N = 24;
	const { P } = line(s.pts, N);
	const n = clamp(s.pts.length + 1, 3, MAXPTS);
	return [-1, 1].map(d => ({
		...s,
		w: max(W0, s.w * 0.56),
		h: s.h * 0.9,
		pts: Array.from({ length: n }, (_, i) => {
			const f = (i / (n - 1)) * N;
			const k = min(N - 1, Math.floor(f));
			const p = P[k].map((v, e) => lerp(v, P[k + 1][e], f - k));
			const c = across(P, round(f));
			const o = d * s.w * 0.5 * lerp(s.r0 ?? 0.4, 1, smooth(0, 0.4, i / (n - 1)));
			return [p[0] + c[0] * o, p[1] + c[1] * o, p[2] + c[2] * o, p[3]];
		}),
	}));
}

export function rise(list, at, hero, only, much = 0.0026, reach = 0.06) {
	const { G, into } = seat(hero);
	const A = into(at);
	return list.map((s, i) => {
		if ((only && !only.has(i)) || s.as !== 'lock') return s;
		let done = false;
		const Q = [...s.pts];
		if (Q.length < MAXPTS) {
			const N = 40;
			const { P } = line(s.pts, N);
			const far = p => {
				let d = 9;
				for (const side of s.pair ? [1, -1] : [1])
					d = min(d, hypot(...sub(toHead(G, [p[0] * side, p[1], p[2]], s.body), A)));
				return d;
			};
			let at = 0;
			let best = reach;
			for (let k = 3; k < N; k++) {
				const d = far(P[k]);
				if (d < best) {
					best = d;
					at = k;
				}
			}
			if (at && !Q.some(p => hypot(...sub(p.slice(0, 3), P[at].slice(0, 3))) < 0.012)) {
				const L = [0];
				for (let k = 1; k < Q.length; k++)
					L.push(L[k - 1] + hypot(...sub(Q[k].slice(0, 3), Q[k - 1].slice(0, 3))));
				const here = (at / N) * L[L.length - 1];
				let k = 1;
				while (k < Q.length - 1 && L[k] < here) k++;
				Q.splice(k, 0, [...P[at]]);
			}
		}
		const pts = Q.map((p, k) => {
			if (!k) return p;
			let d = 9;
			for (const side of s.pair ? [1, -1] : [1])
				d = min(d, hypot(...sub(toHead(G, [p[0] * side, p[1], p[2]], s.body), A)));
			const up = much * (1 - smooth(reach * 0.3, reach, d));
			const r = hypot(p[0], p[1], p[2]);
			const off = r - REF;
			if (up < 1e-4 || off > 0.05) return p;
			done = true;
			const q = max(off, min(0.026, off + up));
			return [...p.slice(0, 3).map(v => (v / r) * (REF + q)), p[3]];
		});
		return done ? { ...s, pts } : s;
	});
}

const SPANS = [44, 30, 52, 36, 48, 32];
export function wedges(list, which) {
	const tip = s => s.pts[s.pts.length - 1];
	const turn = s => (atan2(tip(s)[0], tip(s)[2]) / RAD + 360) % 360;
	const out = [...list];
	const sets = new Map();
	for (const i of which) {
		const s = list[i];
		if (s.as !== 'lock') continue;
		const k = s.g + (s.reg === 8 ? 'u' : '') + (s.pair ? 'p' : '');
		(sets.get(k) || sets.set(k, []).get(k)).push(i);
	}
	for (const l of sets.values()) {
		const A = l.map(i => [i, turn(list[i])]).sort((a, b) => a[1] - b[1]);
		let gap = -1;
		let from = 0;
		A.forEach((a, k) => {
			const g = k ? a[1] - A[k - 1][1] : a[1] + 360 - A[A.length - 1][1];
			if (g > gap) {
				gap = g;
				from = k;
			}
		});
		const Q = [...A.slice(from), ...A.slice(0, from).map(a => [a[0], a[1] + 360])];
		const a0 = Q[0][1];
		const all = Q[Q.length - 1][1] - a0;
		const cuts = [];
		let sum = 0;
		for (let k = 0; sum < all + 1 && k < 24; k++) {
			const w = SPANS[k % 6];
			cuts.push([a0 + sum - 0.5, w]);
			sum += w;
		}
		const fit = (all + 1) / sum;
		cuts.forEach(([s0, w], k) => {
			const lo = a0 - 0.5 + (s0 - a0 + 0.5) * fit;
			const hi = lo + w * fit;
			const part = Q.filter(a => a[1] >= lo && a[1] < hi);
			if (!part.length) return;
			const mid = lo + (hi - lo) * (k % 2 ? 0.58 : 0.42);
			const half = (hi - lo) / 2;
			const big = part.reduce((a, b) => (list[b[0]].w > list[a[0]].w ? b : a));
			for (const [i, a] of part) {
				const off = min(1, abs(a - mid) / half);
				const lead = i === big[0];
				const s = trim(list[i], lead ? 1 : 1 - 0.06 - 0.16 * off);
				const n = s.pts.length - 1;
				const go = (mid - a) * (lead ? 0.75 : 0.85) * RAD;
				out[i] = {
					...s,
					cut: 0,
					e: 0.04,
					ts: 0.5,
					tp: 1.15,
					w: lead ? max(s.w, min(0.055, half * RAD * 0.11 * 0.8)) : s.w,
					pts: s.pts.map((p, q) => {
						const f = go * smooth(0.45, 1, q / n);
						const c = cos(f);
						const z = sin(f);
						return [p[0] * c + p[2] * z, p[1], p[2] * c - p[0] * z, p[3]];
					}),
				};
			}
		});
	}
	return out;
}
// Several new locks at a tapped place, side by side in a fan; from eight on in two layers
export function plantFan(hit, hero, n, like, long = 0.16) {
	const one = plant(hit, hero, like);
	if (!one) return [];
	const r0 = one.pts[0];
	const a0 = atan2(r0[0], r0[2]);
	const e0 = Math.asin(clamp(r0[1] / (hypot(r0[0], r0[1], r0[2]) || 1), -1, 1));
	const rows = n > 7 ? 2 : 1;
	const per = Math.ceil(n / rows);
	const out = [];
	for (let q = 0; q < n; q++) {
		const row = Math.floor(q / per);
		const m = row ? n - per : per;
		const f = m > 1 ? ((q % per) / (m - 1)) * 2 - 1 : 0;
		const a = a0 + f * min(0.62, 0.13 * m);
		const lift = row ? 0.006 : 0.014;
		const len = long * (1 - 0.14 * abs(f)) * (row ? 0.86 : 1) * (1 + (((q * 7) % 5) - 2) * 0.025);
		const y0 = sin(e0) * REF;
		const h0 = cos(e0) * REF;
		const body = y0 - len < -0.2;
		const down = long > 0.3 ? 0.115 : 0.105;
		const pts = [0, 0.08, 0.22, 0.45, 0.72, 1].map((t, k) => {
			const y = y0 - len * t;
			const spread = a + f * 0.05 * t;
			const need = sqrt(max(0, (REF + lift) ** 2 - y * y));
			const hang = k ? max(h0 * (1 - t) + lift, y > -REF ? need : 0, k > 1 ? down : 0) : h0;
			return [sin(spread) * hang, y, cos(spread) * hang, 0];
		});
		out.push({
			...one,
			w: like?.w ?? (long > 0.3 ? 0.03 : 0.021),
			h: like?.h ?? 0.008,
			sx: min(0.35, 0.05 / len),
			ts: 0.55,
			tp: 1.5,
			e: 0,
			cut: 0,
			body: body ? 1 : 0,
			b: 0,
			reg: row ? 8 : one.reg,
			inn: row ? 8 : one.inn,
			pts,
		});
	}
	return out;
}
// a bundle that is still free in a layer, so new locks swing together
export const freeBundle = (list, g) => {
	const on = new Set(list.filter(s => s.g === g).map(s => s.b));
	for (let b = 1; b < 61; b++) if (!on.has(b) && !on.has(b + 1) && !on.has(b + 2)) return b;
	return 60;
};
// Lays the picked locks over (dir 1) or under (dir -1) the locks they cross
export function layer(list, picked, dir) {
	const N = 24;
	const out = p => {
		const k = smooth(-0.09, -0.03, p[1]);
		const a = [p[0], p[1] * k, p[2]];
		const l = hypot(...a) || 1e-6;
		return a.map(v => v / l);
	};
	const others = list.flatMap((s, i) =>
		picked.has(i) || s.as === 'tie'
			? []
			: (s.pair ? [1, -1] : [1]).flatMap(m =>
					line(s.pts, N)
						.P.slice(3)
						.map(p => [p[0] * m, p[1], p[2], s.w, s.h]),
				),
	);
	return list.map((s, i) => {
		if (!picked.has(i)) return s;
		const n = clamp(max(s.pts.length, 6), 3, MAXPTS);
		const { P } = line(s.pts, N);
		const Q = Array.from({ length: n }, (_, k) => {
			const f = (k / (n - 1)) * N;
			const a = min(N - 1, Math.floor(f));
			return P[a].map((v, e) => lerp(v, P[a + 1][e], f - a));
		});
		const move = Q.map((p, k) => {
			if (!k) return 0;
			const u = out(p);
			let far = 0;
			for (const q of others) {
				const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
				const r = dot(d, u);
				if (
					abs(r) > 0.05 ||
					hypot(d[0] - u[0] * r, d[1] - u[1] * r, d[2] - u[2] * r) > q[3] * 0.8 + s.w * 0.7
				)
					continue;
				const need = r + dir * (q[4] + s.h * 0.6 + 0.0015);
				far = dir > 0 ? max(far, need) : min(far, need);
			}
			return clamp(far, -0.03, 0.022);
		});
		const soft = move.map((v, k) =>
			k
				? lerp(v, ((move[k - 1] || 0) + v * 2 + (move[k + 1] ?? v)) / 4, 0.5) *
					smooth(0, 0.22, k / (n - 1)) *
					(dir > 0 ? 1 - 0.55 * smooth(0.6, 1, k / (n - 1)) : 1)
				: 0,
		);
		return {
			...s,
			pts: Q.map((p, k) => {
				const u = out(p);
				const q = [0, 1, 2].map(e => p[e] + u[e] * soft[k]);
				const r = hypot(...q);
				const low = REF + 0.003;
				return [...(k && r < low ? q.map(v => (v / r) * low) : q), p[3]];
			}),
		};
	});
}
// Makes one sheet of the picked locks
export function together(list, picked, where) {
	if (!where)
		return list.map((s, i) => {
			if (!picked.has(i) || !s.hold) return s;
			const { hold, ...r } = s;
			return r;
		});
	const I = [...picked].filter(i => list[i].as === 'lock');
	const turn = p => atan2(p[0], p[2]);
	const tip = s => s.pts[s.pts.length - 1];
	const mid = i => {
		const p = list[i].pts[min(2, list[i].pts.length - 1)];
		return turn(p);
	};
	const left = I.reduce((a, i) => a + tip(list[i])[0], 0) >= 0 ? 1 : -1;
	I.sort((a, b) => abs(mid(a)) - abs(mid(b)));
	if (where < 0) I.reverse();
	const n = I.length;
	const w = max(...I.map(i => list[i].w));
	const step = n > 1 ? min(w * 1.55, 0.175 / (n - 1)) : 0;
	const used = new Set(list.filter((_, i) => !picked.has(i)).map(s => s.b));
	let b = 1;
	while (used.has(b) && b < 63) b++;
	const out = [...list];
	I.forEach((i, k) => {
		const s = list[i];
		const m = clamp(max(s.pts.length, 7), 3, MAXPTS);
		const N = 24;
		const { P } = line(s.pts, N);
		const Q = Array.from({ length: m }, (_, j) => {
			const f = (j / (m - 1)) * N;
			const a = min(N - 1, Math.floor(f));
			return P[a].map((v, e) => lerp(v, P[a + 1][e], f - a));
		});
		const x = (0.04 + k * step) * left;
		const z = where > 0 ? 0.112 - max(0, k * step - 0.1) * 0.5 : -0.112;
		out[i] = {
			...s,
			hold: 1,
			g: where > 0 ? 2 : 0,
			b,
			body: 1,
			sx: min(s.sx, 0.45),
			pts: Q.map(p => {
				const t = smooth(-0.02, -0.17, p[1]);
				const q = [lerp(p[0], x, t), p[1], lerp(p[2], z + (k % 2 ? 0.0025 : 0), t)];
				const r = hypot(q[0], q[2]) || 1e-6;
				const need = sqrt(max(0, (REF + 0.004) ** 2 - q[1] * q[1]));
				const o = t && r < need ? need / r : 1;
				/* never through the jaw */ return [q[0] * o, q[1], q[2] * o, p[3] * (1 - t)];
			}),
		};
	});
	return out;
}
// where: { left, right, back } true or false; high: 0 just above the ear to 1 near the parting
const AREA = { left: [36, 128], right: [-128, -36], back: [128, 232] };
export function shave(list, where, high = 0.5, colour, lift = 0.0022) {
	const top = lerp(14, 58, clamp(high));
	const inside = (az, el) =>
		el < top + 3 &&
		Object.keys(AREA).some(
			k =>
				where[k] &&
				(([a, b]) => {
					const x = (((az - a) % 360) + 360) % 360;
					return x >= 0 && x <= b - a;
				})(AREA[k]),
		);
	const rootOf = p => [
		atan2(p[0], p[2]) / RAD,
		Math.asin(clamp(p[1] / (hypot(p[0], p[1], p[2]) || 1), -1, 1)) / RAD,
	];
	const meets = s => {
		const { P } = line(s.pts, 40);
		for (let k = 0; k <= 40; k++) if (P[k][1] > -0.13 && inside(...rootOf(P[k]))) return k / 40;
		return -1;
	};
	const flip = s => {
		const { pair, ...r } = s;
		return { ...r, ...(s.hand ? { hand: -s.hand } : {}), pts: s.pts.map(p => [-p[0], p[1], p[2], -p[3]]) };
	};
	const one = s => {
		const { pair, ...r } = s;
		return r;
	};
	const cutOff = s => {
		const t = meets(s);
		return t < 0
			? [s]
			: t < 0.22
				? []
				: [{ ...trim(s, t), ...(s.as === 'lock' ? { cut: 0, e: 0.12, ts: 0.6, tp: 1.5 } : {}) }];
	};
	const kept = list.flatMap(s => {
		if (!s.pair) return cutOff(s);
		const a = meets(s);
		const b = meets(flip(s));
		return a < 0 && b < 0 ? [s] : [...cutOff(one(s)), ...cutOff(flip(s))];
	});
	const at = (az, el, off) => {
		const r = REF + off;
		return [sin(az * RAD) * cos(el * RAD) * r, sin(el * RAD) * r, cos(az * RAD) * cos(el * RAD) * r, 0];
	};
	const add = [];
	for (const k in AREA) {
		if (!where[k]) continue;
		const [a, b] = AREA[k];
		const n = 6;
		for (let i = 0; i < n; i++) {
			const az = lerp(a, b, (i + 0.5) / n);
			const low =
				k === 'back'
					? -44
					: az % 180 > 0 && abs(((az + 540) % 360) - 180) > 100
						? -34
						: abs(((az + 540) % 360) - 180) < 66
							? -15
							: -16;
			add.push({
				as: 'lock',
				g: 0,
				w: 0.0195,
				h: 0.0022,
				r0: 0.95,
				rise: 0.1,
				ts: 0.93,
				tp: 3,
				e: 0.85,
				nb: 0.9,
				bend: 1,
				ih: 0.2,
				nu: 6,
				edge: 1,
				reg: 0,
				inn: 0,
				sx: 0.98,
				b: 0,
				body: 0,
				cut: 0,
				...(colour ? { c: colour, ci: colour } : {}),
				pts: [0, 0.2, 0.4, 0.6, 0.8, 1].map(t => at(az, lerp(top, low, t), lift)),
			});
		}
	}
	return [...kept, ...add].slice(0, MAXSTRANDS);
}

// Close-shaved locks lie on the skin, but a ready style has a painted scalp above it
export const isClose = s => s.as === 'lock' && s.h < 0.0032 && s.sx > 0.9;
export function sinkScalp(list, piece, J, B, o = {}) {
	const L = list.filter(isClose);
	if (!L.length || !piece) return piece;
	const G = groundOf(J, B, o);
	const T = L.flatMap(s =>
		(s.pair ? [1, -1] : [1]).flatMap(side => {
			const sp = pathOf(G, s, side);
			return Array.from({ length: 15 }, (_, i) => [look(sp, i / 14).p, s.w * G.thick]);
		}),
	);
	for (const p of [].concat(piece)) {
		if (!p?.pos) continue;
		for (let i = 0; i < p.n; i++) {
			const v = sub([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], G.c);
			const r = hypot(...v) || 1e-6;
			const d = v.map(x => x / r);
			const skin = G.skin(d);
			if (r > skin + 0.04 || r < skin - 0.004) continue;
			const q = add(G.c, d, skin);
			let near = 9;
			for (const [t, w] of T) near = min(near, hypot(t[0] - q[0], t[1] - q[1], t[2] - q[2]) - w);
			const k = 1 - smooth(0.012, 0.024, near);
			if (k <= 0) continue;
			const to = add(G.c, d, lerp(r, skin + 0.0006, k));
			for (let e = 0; e < 3; e++) p.pos[i * 3 + e] = to[e];
		}
	}
	return piece;
}
