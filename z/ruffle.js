// One builder for every ruffle: neck, wrists, headdress, hems
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { TAU, PI } from '../js/geo.js';
import { WEAR, measure } from './wear.js';
import { KIT } from './trim.js';
import { OUTFITS2 } from './outfits2.js';
import { COVERS } from './covers.js';
import { wave, layers } from './wave.js';
export { wave };
const { sin, cos, abs, min, max, floor, round, hypot, atan2 } = Math;
const { S, Kit, add, sub, norm, cross } = KIT;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const DOWN = [0, -1, 0];
export function ruffle(c, o) {
	const F = wave(o);
	const { P, nu, nv } = F;
	const i0 = c.p.length;
	const q = o.at(0.31, 0.4);
	const a = o.at(0.31 - 0.01, 0.4).p;
	const b = o.at(0.31 + 0.01, 0.4).p;
	const sg = dot(cross(sub(b, a), q.d), q.n) < 0 ? -1 : 1;
	const edge = o.edge ?? 1;
	const r = o.r ?? 0;
	c.sheet({
		nu,
		nv,
		wrap: o.closed ? 1 : 0,
		inn: 'all',
		solid: 1,
		th: o.th ?? 0.0022,
		sg,
		r: (u, v) => (v > 1 - 1 / nv ? edge : r),
		ri: o.ri ?? r,
		w: p => p.w,
		P,
	});
	for (let i = i0; i < c.p.length; i++) {
		const k = c.p[i].dim;
		c.pv[i] = 5.01 + 0.98 * (c.p[i].tone ?? 0.4); /* the inside is dark */
		if (k)
			c.n[i] = norm(
				add(
					c.n[i].map(v => v * (1 - 0.3 * k)),
					o.dark || DOWN,
					0.45 * k,
				),
			);
	}
	return F;
}

// rows: 1 or 2
export function ruffles(c, o) {
	let F;
	for (const q of layers(o, o.rows)) F = ruffle(c, q);
	return F;
}

// at a hem Laid when the garment is finished: shaped, dressed and draped
const NA = 180;
function laidHem(p, list, J) {
	const key = p.key;
	const G = list.filter(
		q => q !== p && q.key === key && q.kind === 'cloth' && !q.ruffled && q.idx.length > 60 && q.rim,
	);
	if (!G.length) {
		p.idx = [];
		return;
	}
	for (const g of G)
		if (g.settle && !g.settled) {
			const f = g.settle;
			g.settle = null;
			f(g, list, J);
			g.settled = 1;
		}
	const hip = J[H('C_Hips')];
	const g = G.reduce((a, b) => {
		const lo = q => {
			let y = 9;
			for (const v of q.idx) if (q.rim[v]) y = min(y, q.pos[v * 3 + 1]);
			return y;
		};
		return lo(b) < lo(a) ? b : a;
	});
	const X = g.pos;
	const used = new Set(g.idx);
	let lo = 9;
	let hi = -9;
	let cx = 0;
	let cz = 0;
	let n = 0;
	for (const v of used)
		if (g.rim[v] && X[v * 3 + 1] < hip[1] + 0.02) {
			lo = min(lo, X[v * 3 + 1]);
			hi = max(hi, X[v * 3 + 1]);
		}
	if (hi < lo) {
		p.idx = [];
		return;
	}
	for (const v of used)
		if (X[v * 3 + 1] < lo + 0.06) {
			cx += X[v * 3];
			cz += X[v * 3 + 2];
			n++;
		}
	const open = key === 'apron';
	cx /= n;
	cz = open ? hip[2] : cz / n;
	if (abs(cx) < 0.02) cx = 0;
	// in every direction the lowest marked point, and how far out the cloth is at and above it
	const low = Array(NA).fill(null);
	const bin = v => {
		const a = atan2(X[v * 3] - cx, X[v * 3 + 2] - cz);
		return ((round((a / TAU) * NA) % NA) + NA) % NA;
	};
	const rad = v => hypot(X[v * 3] - cx, X[v * 3 + 2] - cz);
	for (const v of used) {
		if (!g.rim[v] || X[v * 3 + 1] > hip[1] + 0.02) continue;
		const k = bin(v);
		const y = X[v * 3 + 1];
		const q = low[k];
		if (!q || y < q.y - 0.004 || (y < q.y + 0.004 && rad(v) > q.r)) low[k] = { v, y, r: rad(v) };
	}
	let i0 = 0;
	let i1 = NA;
	let closed = 1;
	if (open) {
		const has = i => low[((i % NA) + NA) % NA];
		for (const s of [-1, 1]) {
			let e = 0;
			for (let i = 0, gap = 0; i < NA / 2 && gap < 6; i++)
				if (has(s * i)) {
					e = s * i;
					gap = 0;
				} else gap++;
			if (s < 0) i0 = e;
			else i1 = e;
		}
		closed = 0;
	}
	/* an open piece: only what hangs together in front */ {
		const hi = low.map((q, i) => {
			if (!q) return 0;
			let m = 9;
			for (let e = -5; e <= 5; e++) {
				const w = low[(((i + e) % NA) + NA) % NA];
				if (w) m = min(m, w.y);
			}
			return q.y > m + 0.04;
		});
		hi.forEach((v, i) => {
			if (v) low[i] = null;
		});
	} /* a pocket is no hem */
	if (!open && g.slit != null) {
		const Ys = low
			.filter(Boolean)
			.map(q => q.y)
			.sort((a, b) => a - b);
		const line = Ys[Ys.length >> 1] + 0.03;
		const k0 = round((g.slit / TAU) * NA);
		const ok = i => {
			const q = low[((i % NA) + NA) % NA];
			return q && q.y < line;
		};
		const go = s => {
			let e = 0;
			while (e < 32 && !(ok(k0 + s * e) && (ok(k0 + s * (e + 1)) || ok(k0 + s * (e + 2))))) e++;
			return e;
		};
		const a = go(1);
		const b = go(-1);
		if (a + b > 3 && a < 32 && b < 32) {
			i0 = k0 + a;
			i1 = k0 - b + NA;
			closed = 0;
			for (let i = k0 - b + 1; i < k0 + a; i++) low[((i % NA) + NA) % NA] = null;
		}
	}
	/* a slit: the ring begins and ends at it */ const at0 = i => low[((i % NA) + NA) % NA];
	const fill = i => {
		for (let e = 0; e < NA; e++)
			for (const s of [-e, e]) {
				const q = at0(i + s);
				if (q && (closed || (i + s >= i0 && i + s <= i1))) return q;
			}
	};
	const M = closed ? NA : i1 - i0;
	const at01 = k => {
		if (closed) return ((k % NA) + NA) % NA;
		const r = (((k - i0) % NA) + NA) % NA;
		return r > (M + NA) / 2 ? r - NA : r;
	}; /* a direction as a place along the ruffle */
	const Q = Array.from({ length: M + 1 }, (_, i) => fill(i0 + i));
	const even = (L, w) =>
		L.map((_, i) => {
			let s = 0;
			let t = 0;
			for (let e = -w; e <= w; e++) {
				const j = closed ? (((i + e) % M) + M) % M : clamp(i + e, 0, M);
				const k = w + 1 - abs(e);
				s += L[j] * k;
				t += k;
			}
			return s / t;
		});
	const wavy = Q.reduce((m, q, i) => (i ? max(m, abs(q.y - Q[max(0, i - 5)].y)) : m), 0) > 0.012 && !open;
	const Y = even(
		wavy
			? Q.map((_, i) => {
					let y = 9;
					for (let e = -5; e <= 5; e++)
						y = min(y, Q[closed ? (((i + e) % M) + M) % M : clamp(i + e, 0, M)].y);
					return y;
				})
			: Q.map(q => q.y),
		wavy ? 14 : 3,
	);
	// the outside of the cloth near the hem, 1 cm a row, so that the seam and an upper row lie on it
	const NY = 16;
	const R = new Float32Array(NA * NY);
	const T = g.idx;
	for (let t = 0; t < T.length; t += 3) {
		const v = [T[t], T[t + 1], T[t + 2]];
		if (min(...v.map(k => X[k * 3 + 1])) > hi + NY * 0.01) continue;
		for (let a = 0; a <= 4; a++)
			for (let b = 0; a + b <= 4; b++) {
				const w = [a / 4, b / 4, 1 - (a + b) / 4];
				const q = [0, 1, 2].map(c => v.reduce((s, k, i) => s + X[k * 3 + c] * w[i], 0));
				const k = ((round((atan2(q[0] - cx, q[2] - cz) / TAU) * NA) % NA) + NA) % NA;
				const i = at01(k);
				if (i < 0 || i > M) continue;
				const j = round((q[1] - Y[min(M, i)]) / 0.01);
				if (j >= 0 && j < NY) R[k * NY + j] = max(R[k * NY + j], hypot(q[0] - cx, q[2] - cz));
			}
	}
	const out = Array.from({ length: NY }, (_, j) => {
		const L = Q.map((q, i) => R[((((i0 + i) % NA) + NA) % NA) * NY + j] || 0);
		for (let i = 0; i <= M; i++) if (!L[i]) L[i] = Q[i].r;
		return even(
			L.map((_, i) => {
				let m = 0;
				for (let e = -2; e <= 2; e++) m = max(m, L[closed ? (((i + e) % M) + M) % M : clamp(i + e, 0, M)]);
				return m;
			}),
			wavy ? 12 : 4,
		);
	});
	// the joints of the cloth at a place: from its outermost point there, or the nearest one
	const at1 = new Int32Array(NA * NY).fill(-1);
	for (const v of used) {
		const k = bin(v);
		const e = at01(k);
		if (e < 0 || e > M) continue;
		const j = round((X[v * 3 + 1] - Y[min(M, e)]) / 0.01);
		if (j < 0 || j >= NY) continue;
		const q = at1[k * NY + j];
		if (q < 0 || rad(v) > rad(q)) at1[k * NY + j] = v;
	}
	const bones = new Map();
	const boneAt = (f, y) => {
		const e = clamp(round(f), 0, M);
		const j = clamp(round(y / 0.01), 0, NY - 1);
		const k = e * NY + j;
		if (bones.has(k)) return bones.get(k);
		let v = Q[e].v;
		seek: for (let d = 0; d < 9; d++)
			for (let a = -d; a <= d; a++)
				for (const b of [d - abs(a), abs(a) - d]) {
					const c = e + a;
					const w = j + b;
					if (w < 0 || w >= NY || (!closed && (c < 0 || c > M))) continue;
					const h = at1[((((i0 + c) % NA) + NA) % NA) * NY + w];
					if (h >= 0) {
						v = h;
						break seek;
					}
				}
		const l = [];
		for (let q = v * 4; q < v * 4 + 4; q++) if (g.sw[q]) l.push([g.ids[g.si[q]], g.sw[q]]);
		bones.set(k, l);
		return l;
	};
	const o = p.ruffled;
	const z = (1 + S(o, 'size') * 0.4) * clamp(hip[1] / 0.9, 0.58, 1); /* smaller on a small figure */
	const W = min(
		0.062 * z,
		(hip[1] - lo) * (+o.rows > 1 ? 0.17 : 0.22) /* two rows take a quarter of a skirt at most */,
	);
	const A = i => ((i0 + i) / NA) * TAU;
	const mix = (L, f) => {
		const i = clamp(floor(f), 0, M - 1);
		return lerp(L[i], L[i + 1], f - i);
	};
	const c = new Kit(measure(list.find(q => q.kind === 'skin' && q.key === 'body').src));
	const len = Q.reduce((s, _, i) => (i ? s + hypot((mix(out[0], i) * TAU) / NA, Y[i] - Y[i - 1]) : 0), 0);
	const rAt = (f, y) => {
		const k = clamp(y / 0.01, 0, NY - 1.01);
		const a = floor(k);
		return lerp(mix(out[a], f), mix(out[a + 1], f), k - a);
	};
	// up: how far above the old hem its seam sits
	const row = (up, w1, off) => (u, t) => {
		const f = u * M;
		const a = A(f);
		const long = w1 * (1 + 0.03 * sin(2 * a + 0.6) + 0.02 * sin(3 * a + 2));
		const y = up - long * t;
		const s0 = clamp((rAt(f, max(0, y)) - rAt(f, max(0, y) + 0.03)) / 0.03, -0.15, 0.6);
		const slope = s0 + 0.08 * smooth(0, 0.6, t);
		const l = hypot(1, slope);
		const r = rAt(f, max(0, y)) + max(0, -y) * slope + off + 0.008 * smooth(0.2, 1, t);
		return {
			p: [cx + sin(a) * r, mix(Y, f) + y, cz + cos(a) * r],
			n: [sin(a) / l, slope / l, cos(a) / l],
			d: [(sin(a) * slope) / l, -1 / l, (cos(a) * slope) / l],
			w: boneAt(f, max(0, y)),
		};
	};
	const fold = lerp(0.05, 0.074, smooth(0.3, 0.8, hip[1] - lo)) * z ** 0.5;
	const deep = min((len / max(4, round(len / fold))) * 0.27, W * 0.19);
	const two = +o.rows > 1;
	const common = {
		len,
		W,
		fold,
		amp: deep,
		lift: t => deep * (0.24 + 0.8 * smooth(0, 0.8, t)) /* the folds go outwards from the cloth, never in */,
		closed,
		r: 1,
		edge: 1,
		ri: 1,
		plain: 1,
	};
	const seam = two ? W * 1.46 : W * 0.88;
	const F = ruffle(
		c,
		two
			? {
					...common,
					at: row(W * 1.36, W * 1.49, 0.003),
					from: 0.32,
					steps: [0, 0.18, 0.4, 0.66, 0.95, 1],
					lift: t => deep * (0.24 + 0.8 * smooth(0.32, 0.86, t)),
				}
			: { ...common, at: row(W * 0.88, W * 1.01, 0.003), steps: [0, 0.1, 0.28, 0.52, 0.94, 1] },
	);
	if (two) ruffle(c, { ...common, at: row(seam, W * 0.9, 0.005 + F.amp * 0.9), folds: F.folds, ph: PI });
	let strip = [];
	{
		const I = [];
		const cut = [];
		const under = v => {
			const a = (atan2(X[v * 3] - cx, X[v * 3 + 2] - cz) / TAU) * NA;
			const f = at01(a);
			return f > -1.5 && f < M + 1.5 && X[v * 3 + 1] < mix(Y, clamp(f, 0, M)) + seam - 0.024;
		};
		for (let t = 0; t < g.idx.length; t += 3)
			(under(g.idx[t]) && under(g.idx[t + 1]) && under(g.idx[t + 2]) ? cut : I).push(
				g.idx[t],
				g.idx[t + 1],
				g.idx[t + 2],
			);
		if (I.length) {
			strip = cut;
			const seen = new Set(I);
			for (const v of g.idx)
				if (!seen.has(v)) {
					seen.add(v);
					I.push(v, v, v);
				}
			g.idx = I;

			const e = v => {
				const a = (atan2(X[v * 3] - cx, X[v * 3 + 2] - cz) / TAU) * NA;
				const f = at01(a);
				return f > -1.5 && f < M + 1.5 ? X[v * 3 + 1] - mix(Y, clamp(f, 0, M)) - seam : 9;
			};
			const h = new Map();
			for (const v of I) if (!h.has(v)) h.set(v, e(v));
			const no = new Set();
			for (let t = 0; t < I.length; t += 3)
				for (let a = 0; a < 3; a++)
					for (let b = 0; b < 3; b++) {
						const v = h.get(I[t + a]);
						const w = h.get(I[t + b]);
						if (w > -0.002 && (v + w) / 2 > -0.002) no.add(I[t + a]);
					}
			g.uv = g.uv.slice();
			for (const [v, y] of h) if (y < -0.002 && !no.has(v)) g.uv[v * 2] = 1;
		}
	} // the strip whose place it takes is not drawn there any more
	const q = c.prim('gloves_' + key);
	for (const k of ['n', 'pos', 'nor', 'uv', 'idx', 'si', 'sw', 'ids', 'rim']) p[k] = q[k];
	if (strip.length)
		lining(p, g, strip, v => {
			const x = X[v * 3] - cx;
			const z = X[v * 3 + 2] - cz;
			const y = X[v * 3 + 1];
			const r = hypot(x, z);
			const a = (atan2(x, z) / TAU) * NA;
			const f = clamp(at01(a), 0, M);
			const top = seam - 0.024;
			const t = clamp((y - mix(Y, f)) / top);
			const h = top * t;
			const j = clamp(round((y - mix(Y, f)) / 0.01), 0, NY - 1);
			const far = R[bin(v) * NY + j] || r;
			const k = (r - max(0, far - rAt(f, h) + 0.0005) - 0.0005 * (1 - t)) / r;
			return [cx + x * k, mix(Y, f) + h, cz + z * k];
		});
	p.rest = p.pos.slice();
}

function lining(p, g, I, at) {
	const n0 = p.n;
	const to = new Map();
	const ids = p.ids.slice();
	const slot = g.ids.map(id => {
		let i = ids.indexOf(id);
		if (i < 0) i = ids.push(id) - 1;
		return i;
	});
	const O = { pos: [], nor: [], uv: [], si: [], sw: [], rim: [] };
	const idx = Array.from(p.idx);
	for (const v of I) {
		let k = to.get(v);
		if (k === undefined) {
			to.set(v, (k = n0 + to.size));
			O.pos.push(...at(v));
			O.nor.push(g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]);
			O.uv.push(1, 5.01 + 0.98 * 0.36);
			for (let e = v * 4; e < v * 4 + 4; e++) {
				O.si.push(slot[g.si[e]] ?? 0);
				O.sw.push(g.sw[e]);
			}
			O.rim.push(g.rim[v]);
		}
		idx.push(k);
	}
	for (const k in O) {
		const T = p[k].constructor;
		const L = new T(p[k].length + O[k].length);
		L.set(p[k]);
		L.set(O[k], p[k].length);
		p[k] = L;
	}
	p.lined = n0;
	p.n = n0 + to.size;
	p.ids = ids;
	p.idx = idx;
}

// The piece itself: only a mark until everything is finished
export const hemRuffle = (J, key, o) => ({
	later: () => {
		const q = J[H('C_Hips')];
		return {
			name: key + 'ruffle_CLOTH',
			key,
			kind: 'cloth',
			n: 3,
			pos: Float32Array.from([...q, ...q, ...q]),
			nor: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]),
			uv: new Float32Array(6),
			idx: [0, 1, 2],
			si: new Uint16Array(12),
			sw: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
			ids: [H('C_Hips')],
			morphs: [],
			map: null,
			alpha: 'OPAQUE',
			gear: 1,
			cover: null,
			layer: 9,
			ruffled: o,
			settle: laidHem,
		};
	},
});

// at the wrists A narrow band with a ruffle that falls over the back of the hand
const cuffs = (J, o = {}) => {
	const m = KIT.M(J);
	const c = new Kit(m);
	const P = KIT.ARMAT(m);
	const z =
		(S(o, 'size') < 0 ? lerp(0.68, 0.46, -S(o, 'size')) : lerp(0.68, 1.05, S(o, 'size'))) *
		clamp((m.wr[0] - m.sh[0]) / 0.46, 0.62, 1);
	const t = lerp(m.sh[0], m.wr[0], 0.955 + S(o, 'height') * 0.05);
	const W = 0.046 * z;
	const G = new Map();
	const base = u => {
		const k = round(u * 3600);
		if (!G.has(k)) G.set(k, P.at(u * TAU, t, 0));
		return G.get(k);
	};
	const r0 = P.r(0, t);
	const flare = 0.5;
	const l = hypot(1, flare);
	c.half(c => {
		KIT.band(c, P, { t: t - 0.004, w: 0.012, k: 0.0058, th: 0.003, r: 1, nu: 26, cinch: 0 });
		const at = long => (u, s) => {
			const b = base(u);
			const a = u * TAU;
			const rad = [0, cos(a), sin(a)];
			const d = [1 / l, (rad[1] * flare) / l, (rad[2] * flare) / l];
			const n = [-flare / l, rad[1] / l, rad[2] / l];
			return { p: add(add(b, rad, 0.007), d, W * long * s), n, d, b, w: c.wt(b, 'arm') };
		};
		ruffles(c, {
			at: at(1),
			at2: at(1.3),
			len: TAU * (r0 + 0.01),
			W,
			folds: 9,
			amp: W * 0.2,
			rows: +o.rows,
			closed: 1,
			r: 0,
			edge: 1,
			ri: 0,
		});
	});
	return KIT.finish(c, 'folk', 'arm', 5.66, { side: o.side || 'both' }, { win: 0.014, hull: 1, gap: 0.008 });
};
const ROWS2 = [
	'Rows',
	[
		[1, 'One'],
		[2, 'Two'],
	],
	1,
];
OUTFITS2.folk.rufwrist = KIT.it(
	'Ruffled cuffs',
	cuffs,
	'side height size',
	['#ffffff', '#cfccde', '#b9b5c9', '#ffffff', '#d4d8e4'],
	{ rows: ROWS2 },
);

// aprons
export const HEMS = [
	'Ruffled hem',
	[
		[0, 'None'],
		[1, 'One row'],
		[2, 'Two rows'],
	],
	0,
];
for (const k in COVERS.apron) {
	const q = COVERS.apron[k];
	const make = q.make;
	q.opts = { ...q.opts, ruf: HEMS };
	q.make = (J, o = {}) =>
		+o.ruf ? [].concat(make(J, o), hemRuffle(J, 'apron', { rows: o.ruf })) : make(J, o);
}
