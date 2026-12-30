// Shapes: simple solids that anybody can stretch, taper, bend, hollow and tilt, and put anywhere on the figure
import { Placed, noteOf, noted, upAt } from './placed.js';
import * as THREE from 'three';
import { Near, Swing } from './strips.js';
import { shapeOf, PART } from './shape.js';
const { sin, cos, abs, min, max, hypot, sign, ceil, round, PI, floor } = Math;
const TAU = PI * 2;
const RAD = PI / 180;
const HEX = /^#[0-9a-f]{6}$/i;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
export const MAXSHAPES = 80;

export const FORMS = {
	ball: { n: 'Ball', s: [300, 300, 300] },
	box: { n: 'Box', s: [300, 300, 300], v: 25 },
	tube: { n: 'Tube', s: [240, 240, 500], v: 15 },
	cone: { n: 'Cone', s: [260, 260, 480], v: 10 },
	disc: { n: 'Disc', s: [400, 400, 60], v: 50, flat: 1 },
	ring: { n: 'Ring', s: [400, 400, 80], o: 65, v: 100, flat: 1 },
	plate: { n: 'Plate', s: [500, 600, 50], v: 40, flat: 1 },
	wedge: { n: 'Wedge', s: [360, 260, 340], v: 15 },
	tooth: { n: 'Tooth', s: [200, 200, 420], b: 25, v: 20 },
	hook: { n: 'Hook', s: [220, 220, 900], b: 140, t: 65, v: 30 },
	leaf: { n: 'Leaf', s: [320, 640, 60], v: 60, flat: 1 },
	star: { n: 'Star', s: [420, 420, 70], v: 30, flat: 1 },
};
const OWN = { n: 'Own part', s: [400, 400, 200] };
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? round(cl(v, a, b)) : d);
const turn = r => ((((r + 180) % 360) + 360) % 360) - 180;
export function cleanShapes(list) {
	const out = [];
	for (const q of Array.isArray(list) ? list : []) {
		if (out.length >= MAXSHAPES) break;
		if (
			!q ||
			typeof q !== 'object' ||
			!(own(FORMS, q.f) || q.f === 'own') ||
			!Array.isArray(q.p) ||
			q.p.length < 3
		)
			continue;
		const F = FORMS[q.f] || OWN;
		const n = [0, 1, 2].map(i => num(q.n?.[i], -100, 100, 0));
		if (!n[0] && !n[1] && !n[2]) n[2] = 100;
		const r = {
			f: q.f,
			p: [0, 1, 2].map(i => num(q.p[i], -25000, 25000, 0)),
			n,
			on: typeof q.on === 'string' && /^[a-z0-9]{1,16}$/i.test(q.on) ? q.on : 'body',
			s: [0, 1, 2].map(i => num(q.s?.[i], 15, 5000, F.s[i])),
			c: ['#7a86a8', '#4a5470'].map((c, i) => (HEX.test(q.c?.[i]) ? q.c[i].toLowerCase() : c)),
		};
		// only what differs from the start of the form is kept: short codes
		for (const [k, a, b, d] of [
			['r', -180, 180, 0],
			['e', -180, 180, 0],
			['u', -180, 180, 0],
			['l', -1500, 1500, 0],
			['t', -100, 100, F.t || 0],
			['b', -270, 270, F.b || 0],
			['o', 0, 90, F.o || 0],
			['v', 0, 100, F.v ?? 0],
		]) {
			const x = num(/^[reu]$/.test(k) && typeof q[k] === 'number' ? turn(q[k]) : q[k], a, b, d);
			if (x !== d) r[k] = x;
		}
		if (q.k === 4 || q.k === 5 || q.k === 6) r.k = q.k;
		if (num(q.w, 0, 100, 0)) r.w = num(q.w, 1, 100, 1);
		if (q.z && typeof q.z === 'object') {
			const z = { n: num(q.z.n, 1, 16, 1), l: num(q.z.l, 1, 12, 1), g: num(q.z.g, -50, 200, -20) };
			if (q.z.b === 0) z.b = 0;
			if (z.n > 1 || z.l > 1) r.z = z;
		}
		if (q.f === 'own') {
			r.i = num(q.i, 0, MAXPARTS - 1, 0);
			for (const k of ['t', 'b', 'o', 'v', 'k']) delete r[k];
		}
		if (q.m) r.m = 1;
		if (num(q.g, 0, 99, 0)) r.g = num(q.g, 1, 99, 1);
		out.push(r);
	}
	return out;
}

// own parts

export const MAXPARTS = 12;
export const INPART = 16;
const label = t =>
	typeof t === 'string'
		? t
				.replace(/[^\p{L}\p{N} .!?&'+-]/gu, '')
				.trim()
				.slice(0, 20)
		: '';
export function cleanParts(list) {
	const out = [];
	for (const q of Array.isArray(list) ? list : []) {
		if (out.length >= MAXPARTS) break;
		const l = [];
		for (const v of Array.isArray(q?.l) ? q.l : []) {
			if (l.length >= INPART) break;
			const c = cleanShapes([{ ...v, p: [0, 0, 0], n: [0, 0, 100], m: 0, g: 0 }])[0];
			if (!c || c.f === 'own') continue;
			const { p, n, on, ...r } = c;
			r.a = [0, 1, 2].map(i => num(v.a?.[i], -4000, 4000, 0));
			l.push(r);
		}
		if (l.length) out.push({ n: label(q.n) || 'Part ' + (out.length + 1), l });
	}
	return out;
}
// all solids of a part as one, with their own colours. size: how large it is as it was built
const whole = new Map();
export function assembled(part, worn = 1) {
	worn = worn < 0.2 ? 0.15 : worn < 0.45 ? 0.3 : worn < 0.75 ? 0.6 : 1;
	const id = worn + JSON.stringify(part.l);
	let W = whole.get(id);
	if (W) return W;
	const L = part.l.map(q => ({ q, S: solid(q, worn), t: (q.r || 0) * RAD }));
	const n = L.reduce((a, e) => a + e.S.n, 0);
	const P = new Float32Array(n * 3);
	const N = new Float32Array(n * 3);
	const reg = new Uint8Array(n);
	const dye = new Uint8Array(n);
	const idx = [];
	const cols = [];
	let v = 0;
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	for (const { q, S, t } of L) {
		const c = cos(t);
		const s = sin(t);
		const base = v;
		const d = cols.length;
		cols.push(...dyes(q));
		for (let i = 0; i < S.n; i++, v++) {
			const x = S.pos[i * 3];
			const y = S.pos[i * 3 + 1];
			const a = S.nor[i * 3];
			const b = S.nor[i * 3 + 1];
			const p = [
				x * c - y * s + q.a[0] / 1e4,
				x * s + y * c + q.a[1] / 1e4,
				S.pos[i * 3 + 2] + q.a[2] / 1e4 + (q.l || 0) / 1e4,
			];
			for (let k = 0; k < 3; k++) {
				P[v * 3 + k] = p[k];
				lo[k] = min(lo[k], p[k]);
				hi[k] = max(hi[k], p[k]);
			}
			N[v * 3] = a * c - b * s;
			N[v * 3 + 1] = a * s + b * c;
			N[v * 3 + 2] = S.nor[i * 3 + 2];
			reg[v] = S.reg[i];
			dye[v] = d + S.dye[i];
		}
		for (const i of S.idx) idx.push(base + i);
	}
	let r = 0;
	for (let i = 0; i < n; i++) r = max(r, hypot(P[i * 3], P[i * 3 + 1]));
	W = {
		n,
		pos: P,
		nor: N,
		idx,
		reg,
		dye,
		cols,
		r,
		high: hi[2],
		size: lo.map((a, k) => max(0.0015, hi[k] - a)),
	};
	if (whole.size > 40) whole.clear();
	whole.set(id, W);
	return W;
}
// a part stretched to the size a shape asks for
const fitted = (W, s) => {
	const k = s.map((v, i) => v / 1e4 / W.size[i]);
	const P = Float32Array.from(W.pos, (v, i) => v * k[i % 3]);
	const N = new Float32Array(W.nor.length);
	for (let i = 0; i < N.length; i += 3) {
		const a = [0, 1, 2].map(j => W.nor[i + j] / k[j]);
		const l = hypot(...a) || 1;
		for (let j = 0; j < 3; j++) N[i + j] = a[j] / l;
	}
	return { ...W, pos: P, nor: N, r: W.r * max(k[0], k[1]), high: W.high * k[2] };
};

export function partOf(hero, picks, name) {
	const U = picks
		.map(i => hero.shapes?.units.find(u => u.i === i && u.side > 0))
		.filter(u => u && u.q.src.f !== 'own')
		.slice(0, INPART);
	if (!U.length) return null;
	const A = U[0].at;
	const k0 = U[0].q.s;
	const on = v => [
		v[0] * A.x[0] + v[1] * A.x[1] + v[2] * A.x[2],
		v[0] * A.y[0] + v[1] * A.y[1] + v[2] * A.y[2],
		v[0] * A.n[0] + v[1] * A.n[1] + v[2] * A.n[2],
	];
	return (
		cleanParts([
			{
				n: name,
				l: U.map(u => {
					const s = u.q.src;
					const d = on(u.at.o.map((v, i) => v - A.o[i]));
					const X = on(u.at.x);
					const Y = on(u.at.y);
					const Z = on(u.at.n);
					const e = (s.e || 0) * RAD;
					const w = (s.u || 0) * RAD;
					const ce = cos(e);
					const se = sin(e);
					const cw = cos(w);
					const sw = sin(w);
					const col = v => [0, 1, 2].map(i => X[i] * v[0] + Y[i] * v[1] + Z[i] * v[2]);
					const a = col([cw, 0, -sw]);
					const b = col([se * sw, ce, se * cw]);
					const c = col([ce * sw, -se, ce * cw]);
					const lean = Math.asin(cl(-a[2], -1, 1));
					const nod = Math.atan2(b[2], c[2]);
					const t = Math.atan2(a[1], a[0]);
					return {
						...s,
						a: d.map(v => round((v / k0) * 1e4)),
						r: round(t / RAD),
						u: round(lean / RAD),
						e: round(nod / RAD),
					};
				}),
			},
		])[0] || null
	);
}

const circle = n => Array.from({ length: n }, (_, i) => [cos((i / n) * TAU) * 0.5, sin((i / n) * TAU) * 0.5]);
const soft = (P, k, m = 4) =>
	P.flatMap((b, i) => {
		const a = P[(i + P.length - 1) % P.length];
		const c = P[(i + 1) % P.length];
		const s = [b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k];
		const e = [b[0] + (c[0] - b[0]) * k, b[1] + (c[1] - b[1]) * k];
		return Array.from({ length: m + 1 }, (_, j) => {
			const t = j / m;
			const u = 1 - t;
			return [u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]];
		});
	});
const box = (v, m = 3) =>
	soft(
		[
			[-0.5, -0.5],
			[0.5, -0.5],
			[0.5, 0.5],
			[-0.5, 0.5],
		],
		0.06 + v * 0.42,
		m,
	);
const star = (v, m = 3) =>
	soft(
		Array.from({ length: 10 }, (_, i) => {
			const a = -PI / 2 + (i / 10) * TAU;
			const q = i % 2 ? 0.24 : 0.5;
			return [cos(a) * q, sin(a) * q];
		}),
		0.06 + v * 0.3,
		m,
	);
const leaf = (v, m = 10) => {
	const L = [];
	for (let i = 0; i <= m; i++) {
		const t = i / m;
		L.push([0.5 * sin(PI * t ** 0.82) ** (1.15 - v * 0.4), t - 0.5]);
	}
	return [
		...L,
		...L.slice(1, -1)
			.reverse()
			.map(([x, y]) => [-x, y]),
	];
};

export function solid(q, worn = 1) {
	const F = FORMS[q.f];
	const val = k => q[k] ?? F[k] ?? 0;
	const [W, H, D] = q.s.map(v => v / 1e4);
	const v = val('v') / 100;
	const o = val('o') / 100;
	const b = val('b') * RAD;
	const tp = val('t') / 100;
	const big = max(W, H);
	const seen = max(W, H) * worn;
	const pick = (...l) => l[seen < 0.01 ? 0 : seen < 0.022 ? 1 : seen < 0.05 ? 2 : 3];
	const n = pick(8, 10, 14, 22);
	const f = q.f;
	const flat = !!F.flat;
	const rows = [];
	const small = min(W, H, flat ? D * 4 : D * 2);
	const e = max(0.05, v) * (flat ? D * 0.5 : min(W, H, D) * 0.28);
	const bev = flat ? max(e, min(D * 0.45, 0.0022)) : e;
	const ex = min(0.45, (flat ? max(bev * 1.1, min(W, H) * 0.035) : e) / max(0.0001, min(W, H)));
	const ez = min(0.48, bev / D);
	if (f === 'ring') {
		const N = pick(10, 14, 20, 28);
		const M = pick(5, 6, 6, 8);
		const R = (1 + o) / 4;
		const r = (1 - o) / 4;
		const pos = [];
		const idx = [];
		for (let i = 0; i < N; i++)
			for (let j = 0; j < M; j++) {
				const a = (i / N) * TAU;
				const c = (j / M) * TAU;
				const k = 0.5 + (1 - v) * -0.22;
				const u = sign(cos(c)) * abs(cos(c)) ** (2 * k);
				const w = sign(sin(c)) * abs(sin(c)) ** (2 * k);
				pos.push([cos(a) * (R + r * u) * W, sin(a) * (R + r * u) * H, (w * 0.5 + 0.5) * D, 0]);
				const i2 = (i + 1) % N;
				const j2 = (j + 1) % M;
				idx.push(i * M + j, i2 * M + j, i2 * M + j2, i * M + j, i2 * M + j2, i * M + j2);
			}
		return finish(pos, idx, q, { b, tp, flat, H, D, val });
	}
	const O =
		f === 'box' || f === 'plate' || f === 'wedge'
			? box(f === 'wedge' ? 0 : v, pick(1, 1, 2, 3))
			: f === 'star'
				? star(v, pick(1, 1, 1, 2))
				: f === 'leaf'
					? leaf(v, pick(4, 5, 7, 9))
					: circle(n);
	const long = flat ? 1 : max(1, ceil(abs(b) / pick(0.45, 0.38, 0.32, 0.24)));
	const edge =
		seen < 0.03
			? [
					[1 - ex, 0],
					[1, ez],
				]
			: [
					[1 - ex, 0],
					[1 - ex * 0.3, ez * 0.3],
					[1, ez],
				];
	const put = (w, z, y = w, i = 0) => rows.push([w, y, z, i]);
	if (f === 'ball') {
		const m = pick(5, 6, 8, 12);
		for (let i = 0; i <= m; i++) {
			const a = (i / m) * PI;
			put(sin(a), 0.5 - cos(a) * 0.5);
		}
	} else if (f === 'cone' || f === 'tooth') {
		const m = f === 'tooth' ? max(pick(3, 4, 5, 7), long) : long;
		const tip = v * 0.16;
		for (const [w, z] of edge.slice(0, 2)) put(w, z);
		for (let i = 0; i <= m; i++) {
			const z = ez + ((1 - ez - tip * 0.4) * i) / m;
			const t = i / m;
			const w = f === 'tooth' ? (1 - t * t) ** 0.72 : 1 - t;
			const end = tip * 0.85;
			put(end + (1 - end) * w, z);
		}
		for (const a of tip < 0.004 ? [1] : [0.55, 1]) put(tip * 0.85 * sqrtc(a), 1 - tip * 0.4 * (1 - a));
	} else if (f === 'wedge') {
		for (const [w, z] of edge) put(w, z);
		for (let i = 1; i <= long; i++) {
			const t = i / long;
			put(1, ez + (1 - ez * 1.6) * t, 1 - t * (1 - 0.1));
		}
		put(1 - ex, 1, 0.03);
		put(0, 1, 0);
	} else {
		const top = o > 0 && !flat ? 1 : 0;
		const dome = flat ? 0.22 * v : 0;
		for (const [w, z] of edge) put(w, z);
		for (let i = 1; i <= long; i++) put(1, ez + ((1 - 2 * ez) * i) / long);
		for (const [w, z] of [...edge].reverse().slice(1)) put(w, 1 - z, undefined, flat ? 2 : 0);
		if (flat) {
			for (const r of rows.slice(0, 2)) r[3] = 3;
			put(1 - ex * 1.35, 1 + dome * 0.02, undefined, 0);
		}
		if (top) {
			const k = min(1 - ex * 1.5, max(0.1, o));
			put(k + ex * 0.3, 1, undefined, 1);
			put(k, 1 - ez * 0.5, undefined, 1);
			for (let i = 1; i <= long; i++) put(k, 1 - ez * 0.5 - ((0.92 - ez * 0.5) * i) / long, undefined, 1);
			put(0, 0.08, 0, 1);
		} else if (o > 0 && f === 'disc') {
			const k = o;
			put(k + 0.02, 1, undefined, 1);
			put(k, 0.72, undefined, 1);
			put(0, 0.72, 0, 1);
		} else
			for (const w of flat && (seen > 0.022 || abs(b) > 0.2)
				? seen > 0.05 || abs(b) > 0.9
					? [0.72, 0.4, 0]
					: [0.55, 0]
				: [0])
				put(w * (1 - ex), 1 + dome * (1 - w * w), undefined, 0);
	}
	const m = O.length;
	const pos = [];
	const idx = [];
	const back = pos.push([0, 0, 0, 0]) - 1;
	for (const [wx, wy, z, i] of rows) for (const [x, y] of O) pos.push([x * wx * W, y * wy * H, z * D, i]);
	for (let r = 0; r < rows.length - 1; r++)
		for (let j = 0; j < m; j++) {
			const a = 1 + r * m + j;
			const c = 1 + r * m + ((j + 1) % m);
			const shut = q => !rows[q][0] && !rows[q][1];
			if (!shut(r)) idx.push(a, c, c + m);
			if (!shut(r + 1)) idx.push(a, c + m, a + m);
		}
	if (rows[0][0]) for (let j = 0; j < m; j++) idx.push(back, 1 + ((j + 1) % m), 1 + j);
	return finish(pos, idx, q, { b, tp, flat, H, D, val });
}
const sqrtc = a => Math.sqrt(max(0, 1 - a * a));
function finish(pos, idx, q, { b, tp, flat, H, D, val }) {
	const n = pos.length;
	const P = new Float32Array(n * 3);
	const N = new Float32Array(n * 3);
	const e = val('e') * RAD;
	const u = val('u') * RAD;
	const L = flat ? H : D;
	const ce = cos(e);
	const se = sin(e);
	const cu = cos(u);
	const su = sin(u);
	let r = 0;
	let high = 0;
	pos.forEach(([x, y, z], i) => {
		const t = flat ? y / H + 0.5 : z / D;
		const k = tp > 0 ? 1 - tp * t : 1 + tp * (1 - t);
		if (flat) x *= k;
		else ((x *= k), (y *= k));
		if (abs(b) > 0.01) {
			const R = L / b;
			if (flat) {
				const a = (t - 0.5) * b;
				const h = R - z;
				y = sin(a) * h;
				z = R - cos(a) * h;
				if (b < 0) z += 0;
			} else {
				const a = t * b;
				const h = R - x;
				x = R - cos(a) * h;
				z = sin(a) * h;
			}
		}
		let y1 = y * ce - z * se;
		let z1 = y * se + z * ce;
		const x1 = x * cu + z1 * su;
		z1 = z1 * cu - x * su;
		P[i * 3] = x1;
		P[i * 3 + 1] = y1;
		P[i * 3 + 2] = z1;
		r = max(r, hypot(x1, y1));
		high = max(high, z1);
	});
	// corners that lie in one place share their direction, so no seam shows
	for (let i = 0; i < idx.length; i += 3) {
		const [a, c, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
		const ax = P[c] - P[a];
		const ay = P[c + 1] - P[a + 1];
		const az = P[c + 2] - P[a + 2];
		const bx = P[d] - P[a];
		const by = P[d + 1] - P[a + 1];
		const bz = P[d + 2] - P[a + 2];
		const g = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
		for (const v of [a, c, d]) for (let k = 0; k < 3; k++) N[v + k] += g[k];
	}
	const M = new Map();
	for (let i = 0; i < n; i++) {
		const k = round(P[i * 3] * 5e4) + ',' + round(P[i * 3 + 1] * 5e4) + ',' + round(P[i * 3 + 2] * 5e4);
		const h = M.get(k);
		if (h) {
			for (let j = 0; j < 3; j++) h[j] += N[i * 3 + j];
		} else M.set(k, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]);
	}
	for (let i = 0; i < n; i++) {
		const h = M.get(
			round(P[i * 3] * 5e4) + ',' + round(P[i * 3 + 1] * 5e4) + ',' + round(P[i * 3 + 2] * 5e4),
		);
		const l = hypot(...h) || 1;
		for (let k = 0; k < 3; k++) N[i * 3 + k] = h[k] / l;
	}
	const reg = new Uint8Array(n).fill(q.k || 0);
	const dye = Uint8Array.from(pos, p => p[3]);
	return { n, pos: P, nor: N, idx, reg, dye, r, high };
}

// lighter or darker, for edges and backs
const tone = (h, k) =>
	'#' +
	[1, 3, 5]
		.map(i => {
			const v = parseInt(h.slice(i, i + 2), 16);
			return round(k > 0 ? v + (255 - v) * k : v * (1 + k))
				.toString(16)
				.padStart(2, '0');
		})
		.join('');
// colour, inside, lighter edge, darker back
export const dyes = q => [...q.c, tone(q.c[0], 0.26), tone(q.c[0], -0.3)];

// all round

export const MOSTPIECES = 320;
const CHAIN = { UpperArm: 0, LowerArm: 1, Hand: 2, UpperLeg: 0, LowerLeg: 1, Foot: 2 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flatOn = (v, n) => add(v, n, -dot(v, n));
const spin = (v, a, t) => {
	const c = cos(t);
	const s = sin(t);
	const x = crs(a, v);
	const d = dot(a, v) * (1 - c);
	return [0, 1, 2].map(i => v[i] * c + x[i] * s + a[i] * d);
};

const upOn = n => nrm(flatOn([0, 1, -0.6 * n[1]], n));
const turnTo = (n, y, u = upOn(n)) => {
	const x = crs(u, n);
	return Math.atan2(-dot(y, x), dot(y, u)) / RAD;
};
// the joints of the tail a spot lies on, from the body to the tip, in the pose the figure is built in
function tailChain(sk, near, s) {
	const at = b => {
		const i = sk.bones.indexOf(b);
		return i < 0 ? null : (e => [e[12], e[13], e[14]])(sk.boneInverses[i].clone().invert().elements);
	};
	const own = [...near.joints(s)]
		.map(([i, w]) => [sk.bones[i], w])
		.filter(([b]) => b && !/^J_Bip/.test(b.name))
		.sort((a, c) => c[1] - a[1])[0]?.[0];
	let b = own || sk.bones.find(b => /^tail/i.test(b.name));
	if (!b) return null;
	while (b.parent?.isBone && !/^J_Bip/.test(b.parent.name) && sk.bones.includes(b.parent)) b = b.parent;
	const P = [];
	for (let x = b; x && P.length < 40; x = x.children.find(k => k.isBone && sk.bones.includes(k))) {
		const p = at(x);
		if (p && (!P.length || hypot(...sub(p, P[P.length - 1])) > 0.004)) P.push(p);
	}
	if (P.length < 2) return null;
	const n = P.length;
	P.push(add(P[n - 1], sub(P[n - 1], P[n - 2]), 0.9));
	/* the last joint is not the tip yet */ return P;
}
export function round_(near, q, grown = () => 1) {
	const Z = q.z;
	const s = near.spot([...q.p, ...q.n, q.on]);
	if (!s) return [q];
	const J = near.hero.av.J;
	const sk = near.L.find(l => l.m.isSkinnedMesh).m.skeleton;
	const b = [...near.joints(s)].sort((a, c) => c[1] - a[1])[0];
	const m = /^J_Bip_([LR])_(UpperArm|LowerArm|Hand|UpperLeg|LowerLeg|Foot)$/.exec(
		sk.bones[b?.[0]]?.name || '',
	);
	const skirt = s.q.m.userData.skirt;
	const arm = m && !skirt;
	const tail = !arm && s.q.key === 'tail' ? tailChain(sk, near, s) : null;
	const limb = arm || tail;
	const P =
		tail ||
		(arm
			? (/Arm|Hand/.test(m[2]) ? ['UpperArm', 'LowerArm', 'Hand'] : ['UpperLeg', 'LowerLeg', 'Foot']).map(
					k => J['J_Bip_' + m[1] + '_' + k],
				)
			: null);
	const mid = J.J_Bip_C_Hips;
	const top = J.J_Bip_C_Neck;
	// the middle line: where it is and which way it runs at a distance d along it
	const dir = limb ? P.slice(1).map((p, i) => nrm(sub(p, P[i]))) : null;
	const len = [0];
	if (limb) P.slice(1).forEach((p, i) => len.push(len[i] + hypot(...sub(p, P[i]))));
	const L1 = limb ? len[1] : 0;
	const whole = limb ? len[len.length - 1] : 0;
	const soft = tail ? 0.1 : 0.05;
	const line = d => {
		if (!limb) {
			const t = cl((d - mid[1]) / (top[1] - mid[1]), 0, 1);
			return { c: [mid[0], d, mid[2] + (top[2] - mid[2]) * t], a: [0, 1, 0] };
		}
		let i = 0;
		while (i < dir.length - 1 && d > len[i + 1]) i++;
		const past = i ? cl((d - len[i]) / soft + 0.5, 0, 1) : 1;
		const next = i < dir.length - 1 ? cl((d - len[i + 1]) / soft + 0.5, 0, 1) : 0;
		let a = dir[i];
		if (past < 1)
			a = add(
				dir[i - 1].map(v => v * (1 - past)),
				dir[i],
				past,
			);
		else if (next > 0)
			a = add(
				dir[i].map(v => v * (1 - next)),
				dir[i + 1],
				next,
			);
		return { c: add(P[i], dir[i], d - len[i]), a: nrm(a) };
	};
	let d0 = s.o[1];
	if (limb) {
		let b0 = 9;
		dir.forEach((v, i) => {
			const t = cl(dot(sub(s.o, P[i]), v), 0, len[i + 1] - len[i] + (i === dir.length - 1 && arm ? 0.14 : 0));
			const e = hypot(...sub(s.o, add(P[i], v, t)));
			if (e < b0 - 1e-6) ((b0 = e), (d0 = len[i] + t));
		});
	}
	const at0 = line(d0);
	const e0 = nrm(flatOn(sub(s.o, at0.c), at0.a));
	const R0 = hypot(...sub(s.o, at0.c));
	const y0 = (() => {
		const u = upAt(near.hero, q, s.n);
		const x = crs(u, s.n);
		const t = (q.r || 0) * RAD;
		return add(
			u.map(v => v * cos(t)),
			x,
			-sin(t),
		);
	})();
	const ax0 = nrm(flatOn(at0.a, s.n));
	const lean = Math.atan2(dot(crs(ax0, y0), s.n), dot(ax0, y0));
	const along = abs(cos(lean)) >= 0.707;
	const g0 = grown(q);
	const W = (q.s[along ? 0 : 1] / 1e4) * g0;
	const H = (q.s[along ? 1 : 0] / 1e4) * g0;
	const close = /^(plate|leaf|disc|box|own)$/.test(q.f);
	const share = close ? 1 + Z.g / 100 : 1.5 + max(0, Z.g) / 100;
	const step = H * share;
	const way = limb ? 1 : -1;
	const ok = k => !/^(hair|mane|headfur|cape|back|backpiece|wings|floating)$/.test(k);
	const mineOnly = h => {
		if (!limb) return 1;
		if (tail) return h.q.key === 'tail';
		const j = [...near.joints(h)].sort((a, c) => c[1] - a[1])[0];
		const n = sk.bones[j?.[0]]?.name || '';
		return (
			(!/Arm|Hand/.test(m[2]) && /C_Hips/.test(n)) /* the top of the thigh */ ||
			(n.includes('_' + m[1] + '_') &&
				(/Arm|Hand/.test(m[2]) ? /Arm|Hand|Shoulder|Thumb|Index|Middle|Ring|Little/ : /Leg|Foot|Toe/).test(n))
		);
	};
	const out = [];
	let d = d0;
	let R1 = R0;
	for (let r = 0; r < Z.l; r++) {
		if (limb && r && d > whole + (tail ? -0.01 : 0.02)) break;
		const { c: c0, a } = line(d);
		const e1 = nrm(flatOn(e0, a));
		const look = (c, e) => {
			const far = min(R1 * 1.7 + 0.02, limb ? 0.13 : 0.34);
			for (const v of [far, R1 * 1.25 + 0.006, R1 * 1.08 + 0.003]) {
				const t = near.ray(add(c, e, v), e, v, ok);
				if (t && mineOnly(t)) return t;
			}
			return null;
		};
		// a limb is not round about its bone, a calf least of all: the row looks for its own middle first
		let c = c0;
		if (limb)
			for (let u = 0; u < 2; u++) {
				let o = [0, 0, 0];
				let w = 0;
				for (let k = 0; k < 12; k++) {
					const e = spin(e1, a, (k / 12) * TAU);
					const h = look(c, e);
					const back = spin(e1, a, ((k + 6) / 12) * TAU);
					const g = h && look(c, back);
					if (!g) continue;
					o = add(o, add(sub(h.o, c), sub(g.o, c)), 0.5);
					w++;
				}
				if (w > 5)
					c = add(
						c,
						flatOn(
							o.map(v => v / w),
							a,
						),
						1,
					);
			}
		const hits = [];
		for (let k = 0; k < Z.n; k++) {
			const t = ((k + (Z.b !== 0 && r % 2 ? 0.5 : 0)) / Z.n) * TAU;
			let g = null;
			if (!r && !k) g = { h: s, e: e1 };
			else
				for (const u of [0, 0.16, -0.16, 0.32, -0.32]) {
					const e = spin(e1, a, t + u);
					const h = look(c, e);
					if (h && dot(h.n, e) > 0.1) {
						g = { h, e };
						break;
					}
				}
			hits.push(g);
		}

		if (tail) {
			const far = g => hypot(...sub(g.h.o, c));
			const R = hits
				.filter(Boolean)
				.map(far)
				.sort((p, q) => p - q);
			const M = R.length ? R[floor((R.length - 1) / 2)] : 0;
			hits.forEach((g, k) => {
				if (!g || !M || far(g) < M * 1.3 + 0.004) return;
				for (const v of [M * 1.12 + 0.003, M * 1.25 + 0.003]) {
					const t = near.ray(add(c, g.e, v), g.e, v, ok);
					if (t && mineOnly(t) && dot(t.n, g.e) > 0.1) {
						hits[k] = { h: t, e: g.e };
						return;
					}
				}
			});
		}
		const thick = hits.filter(Boolean).map(g => hypot(...sub(g.h.o, c)));
		const Rr = thick.length ? thick.reduce((x, v) => x + v, 0) / thick.length : R1;
		const scale = cl(Rr / R0, 0.55, 1.6);
		R1 = Rr;
		const bendy = close && arm && Z.g < 0 ? 1 - cl((abs(d - L1) - 0.02) / 0.06, 0, 1) : 0;
		d += step * scale * way * (1 - bendy * 0.15);
		hits.forEach((g, k) => {
			if (!g || out.length >= 192) return;
			const { h } = g;
			const side = i => hits[(k + i + Z.n) % Z.n]?.h;
			const gap = i => {
				const o = side(i);
				return o && Z.n > 1 ? hypot(...sub(o.o, h.o)) : 0;
			};
			const chord = (gap(1) + gap(-1)) / ((gap(1) > 0) + (gap(-1) > 0) || 1);
			const arc = Z.n > 2 ? (chord * (PI / Z.n)) / sin(PI / Z.n) : chord;
			const w = close && Z.n > 2 && arc ? arc / share : W;
			const ax = nrm(flatOn(a, h.n));
			const y = spin(ax, h.n, lean);
			const m = near.note(h);
			const gi = grown({ p: m.slice(0, 3), n: m.slice(3, 6), on: m[6] });
			const z = q.s.slice();
			z[along ? 0 : 1] = round((w / gi) * 1e4);
			z[along ? 1 : 0] = round(((H * scale * (1 + bendy * 0.55)) / gi) * 1e4);
			const { z: _, ...one } = q;
			out.push({
				...one,
				p: m.slice(0, 3),
				n: m.slice(3, 6),
				on: m[6],
				r: round(turnTo(h.n, y, upAt(near.hero, { p: m.slice(0, 3), n: m.slice(3, 6), on: m[6] }, h.n))),
				s: z,
			});
		});
	}
	return out.length ? out : [q];
}

// swinging A swinging shape hangs by its upper end and turns round that point as one stiff piece
const V3 = THREE.Vector3;
const Q4 = THREE.Quaternion;
const TICK = 1 / 120;
const GRAV = 9.8;
const cloth = (l, p) => Swing.prototype.cloth(l, p);
class Pendulum {
	constructor(u, was) {
		const s = u.q.s;
		const S = u.I.shape();
		const flat = FORMS[u.q.src.f]?.flat || u.q.src.f === 'own';
		const lift = u.q.l / 1e4;
		let lo = [9, 9, 9];
		let hi = [-9, -9, -9];
		for (let i = 0; i < S.n * 3; i++) {
			const v = S.pos[i] * s;
			const k = i % 3;
			lo[k] = min(lo[k], v);
			hi[k] = max(hi[k], v);
		}
		const z = (lo[2] + hi[2]) / 2 + lift;
		const up = u.at.y[1] >= 0;
		this.pin = flat ? new V3(0, up ? hi[1] : lo[1], lo[2] + lift) : new V3(0, 0, lift);
		this.tip = flat
			? new V3(0, up ? lo[1] : hi[1], z)
			: new V3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] + lift);
		this.free = u.q.src.w / 100;
		this.thick = min(0.03, (hi[2] - lo[2]) / 2) + 0.002;
		this.x = was?.x || null;
		this.v = was?.v || new V3();
		this.from = was?.from || null;
		this.left = 0;
		this.stuck = was?.stuck || 0;
	}
	// base: where its small bone is without swinging
	step(dt, base, S, loose, floor, rest) {
		const P = this.pin.clone().applyMatrix4(base);
		const R = this.tip.clone().applyMatrix4(base);
		const len = P.distanceTo(R) || 0.001;
		if (!this.x || !this.from || this.x.distanceTo(P) > len + 0.5) {
			this.x = R.clone();
			this.v.set(0, 0, 0);
			this.from = P.clone();
		}
		this.x.addScaledVector(P.clone().sub(this.from), 0.75);
		this.left = min(0.05, this.left + dt);
		const n = Math.floor(this.left / TICK);
		const out = [0, 0, 0];
		const X = this.x;
		const V = this.v;
		const w = this.free;
		const root = new V3();
		this.left -= n * TICK;
		for (let r = 1; r <= n; r++) {
			root.lerpVectors(this.from, P, r / n);
			const old = X.clone();
			const goal = R.clone().sub(P).add(root);
			V.multiplyScalar(Math.exp(-TICK * (2.2 + 7 * (1 - w))));
			V.y -= GRAV * w * TICK;
			V.addScaledVector(goal.sub(X), (1 - w) * (1 - w) * 260 * TICK + 4 * TICK);
			X.addScaledVector(V, TICK);
			const hold = () => X.sub(root).setLength(len).add(root);
			hold();
			let touch = null;
			for (let k = 0; k < 3; k++)
				for (const t of [1, 0.65]) {
					/* near the pin it always touches: no contact there */ const p = root.clone().lerp(X, t);
					const d = S.at(p.x, p.y, p.z, out, PART.ALL & ~PART.HANDS) - this.thick * t;
					if (d < 0) {
						touch = new V3(...out);
						X.addScaledVector(touch, (-d / t) * (k ? 0.6 : 1));
						hold();
					}
					if (loose.length) {
						const c = cloth(loose, [p.x, p.y, p.z]);
						if (c) {
							const x = p.x - c[0];
							const z = p.z - c[1];
							const l = hypot(x, z) || 1e-6;
							const m = c[2] + this.thick - l;
							if (m > 0 && m < 0.12) {
								touch = new V3(x / l, 0, z / l);
								X.addScaledVector(touch, m / t);
								hold();
							}
						}
					}
				}
			if (X.y < floor + this.thick) {
				X.y = floor + this.thick;
				const a = X.x - root.x;
				const b = X.z - root.z;
				const l = hypot(a, b);
				const h = root.y - X.y;
				const side = Math.sqrt(max(0, len * len - h * h));
				if (abs(h) < len) {
					const g = goal.set(R.x - P.x, 0, R.z - P.z);
					const m = l > 1e-4 ? [a / l, b / l] : [g.x, g.z].map(v => v / (hypot(g.x, g.z) || 1));
					X.x = root.x + m[0] * side;
					X.z = root.z + m[1] * side;
				}
				touch = new V3(0, 1, 0);
			}
			{
				const d = S.at(X.x, X.y, X.z, out, PART.ALL & ~PART.HANDS);
				this.stuck = d < -0.003 ? this.stuck + TICK : max(0, this.stuck - TICK * 2);
				if (this.stuck > 0.15) {
					const a = R.clone().sub(P).add(root);
					const e = S.at(a.x, a.y, a.z, out, PART.ALL & ~PART.HANDS);
					if (e > d + 0.001) {
						const was = X.clone();
						X.lerp(a, 0.04);
						hold();
						old.add(X).sub(was);
					}
				}
			}
			V.copy(X).sub(old).divideScalar(TICK);
			if (touch) V.addScaledVector(touch, -max(0, V.dot(touch) - 0.1)).multiplyScalar(0.96);
			const e = V.length();
			if (e > 3.5) V.multiplyScalar(3.5 / e);
			else if (e < 0.05) V.multiplyScalar(0.9);
		}
		if (rest) V.set(0, 0, 0);
		this.from = P;
	}
	// turns the small bone from where the shape would be to where it hangs
	turn(M) {
		if (!this.x) return;
		const P = this.pin.clone().applyMatrix4(M);
		const a = this.tip.clone().applyMatrix4(M).sub(P).normalize();
		const b = this.x.clone().sub(P).normalize();
		const q = new Q4().setFromUnitVectors(a, b);
		M.premultiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z))
			.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
			.premultiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z));
	}
}

// on the figure
export class Shapes extends Placed {
	constructor(hero) {
		super(hero, 'shapes', MOSTPIECES / 2);
		this.made = new Map();
		this.sizes = new Map();
		this.parts = [];
	}
	// what to save for a spot of the figure, and the list as placed items see it
	note(s) {
		const q = noteOf(s, this.hero);
		if (q.on === 'owntail') return q;
		return { p: this.near.onRef(q.p.map(v => v / 1e4)).map(v => round(v * 1e4)), n: q.n, on: q.on };
	}
	asPlaced() {
		return this.units.filter(u => u.side > 0).map(u => ({ ...noteOf(u.s), s: 1 }));
	}
	thing(q) {
		const s = q.src;
		if (s.f === 'own') {
			const W = assembled(this.parts[s.i], s.x || 1);
			const S = fitted(W, s.s);
			return { r: S.r, high: S.high, stiff: 1, shape: () => S };
		}
		const k = JSON.stringify([s.f, s.s, s.e, s.u, s.t, s.b, s.o, s.v, s.k, s.x]);
		let I = this.made.get(k);
		if (!I) {
			const S = solid(s, s.x || 1);
			if (this.made.size > 300) this.made.clear();
			this.made.set(
				k,
				(I = { r: S.r, high: S.high, stiff: !FORMS[s.f].flat || s.e || s.u || s.b ? 1 : 0, shape: () => S }),
			);
		}
		return I;
	}

	laid(q) {
		const id = JSON.stringify([q.p, q.n, q.on, q.s, q.r, q.z]);
		const L = (this.rounds ||= new Map());
		let P = L.get(id);
		if (!P) {
			if (L.size > 60) L.clear();
			L.set(
				id,
				(P = round_(this.near, q, v => this.size(v)).map(({ p, n, on, r, s }) => ({ p, n, on, r, s }))),
			);
		}
		const { z: _, ...one } = q;
		return P.map(v => ({ ...one, ...v }));
	}
	size(q) {
		const id = q.p.join() + q.on;
		const was = this.sizes.get(id);
		if (was) return was;
		if (this.sizes.size > 400) this.sizes.clear();
		const k = this.measure(q);
		this.sizes.set(id, k);
		return k;
	}
	measure(q) {
		const near = this.near;
		const s = near.spot([...q.p, ...q.n, q.on]);
		const k = s ? near.swell(s) : 1;
		return round(near.grown(q.p.map(v => v / 1e4)) * (abs(k - 1) < 0.15 ? 1 : k) * 100) / 100;
	}
	get near() {
		const h = this.hero;
		return h.strips ? (h.strips.near ||= new Near(h)) : (h.lines ||= new Near(h));
	}
	look(q) {
		const near = this.near;
		const s = near.spot([...q.p, ...q.n, q.on]);
		if (!s) return null;
		const N = s.q.N;
		const m = [0, 1, 2].map(
			k => N[s.V[0] * 3 + k] * s.u[0] + N[s.V[1] * 3 + k] * s.u[1] + N[s.V[2] * 3 + k] * s.u[2],
		);
		return { mesh: s.q.m, t: s.V, u: s.u, flip: m[0] * s.n[0] + m[1] * s.n[1] + m[2] * s.n[2] < 0 };
	}
	same(q) {
		const s = q.src;
		return JSON.stringify([
			s.f,
			s.f === 'own' ? this.parts[s.i] : 0,
			s.s,
			s.e,
			s.u,
			s.t,
			s.b,
			s.o,
			s.v,
			s.k,
			q.r,
			q.s,
		]);
	}
	wear(list, fixed, parts) {
		if (parts) this.parts = parts;
		const of = [];
		const pieces = [];
		let left = MOSTPIECES;
		this.missing = 0;
		/* pieces that found no room any more */ list.forEach((q, i) => {
			const P = q.z ? this.laid(q) : [q];
			for (const v of P) {
				const n = q.m ? 2 : 1;
				if (left < n) {
					this.missing += (P.length - P.indexOf(v)) * n;
					break;
				}
				left -= n;
				of.push(i);
				pieces.push(P.length > 8 ? { ...v, x: P.length > 40 ? 0.3 : 0.5 } : v);
			}
		});
		if (fixed) {
			const F = {};
			for (const i in fixed) if (!list[i]?.z) F[of.indexOf(+i)] = fixed[i];
			fixed = F;
		}
		super.set(
			pieces
				.map(q => (q.f === 'own' && !this.parts[q.i] ? { ...q, f: 'ball', s: [15, 15, 15] } : q))
				.map(q => ({
					k: q.f,
					p: q.p,
					n: q.n,
					on: q.on,
					r: q.r || 0,
					s: this.size(q),
					l: q.l || 0,
					c: q.f === 'own' ? assembled(this.parts[q.i]).cols : dyes(q),
					...(q.m && abs(q.p[0]) > 120 ? { m: 1 } : {}),
					/* in the middle a twin would lie in itself */ src: q,
				})),
			fixed,
		);
		this.units.forEach(u => {
			u.piece = u.i;
			u.i = of[u.i];
		});
		const old = this.pends || new Map();
		const now = new Map();
		this.units.forEach(u => {
			u.pend = u.swings = null;
			if (!u.q.src.w) return;
			const id = u.piece + ':' + u.side;
			now.set(id, (u.pend = new Pendulum(u, old.get(id))));
			u.swings = M => {
				if (!u.bare) u.pend.turn(M);
			};
		});
		this.pends = now;
		this.pegs.was = null;
	}
}
// every frame, after the strips: whatever swings
Shapes.prototype.step = function (dt, sheets) {
	const L = this.units.filter(u => u.pend);
	if (!L.length) return;
	const pegs = this.pegs;
	const loose = (sheets || [])
		.filter(q => !q.cape)
		.map(q => {
			const m = q.av.root.matrixWorld.elements;
			const X = q.xs || q.x;
			const g = new Float64Array(q.n * 3);
			for (let i = 0; i < q.n * 3; i += 3)
				for (let k = 0; k < 3; k++)
					g[i + k] = m[k] * X[i] + m[4 + k] * X[i + 1] + m[8 + k] * X[i + 2] + m[12 + k];
			return { g, n: q.n };
		});
	const S = shapeOf(this.hero.av);
	S.update();
	for (const u of L) u.bare = 1;
	pegs.was = null;
	pegs.update();
	for (const u of L) {
		const base = pegs.bones[this.units.indexOf(u)].matrixWorld;
		u.pend.step(dt, base, S, loose, this.hero.group.matrixWorld.elements[13]);
		u.bare = 0;
	}
	pegs.was = null;
};
export const shapesOf = hero => (hero.shapes ||= new Shapes(hero));
export function wearShapes(hero, list, fixed, parts) {
	noted(hero, 'shapes', list);
	if (!list?.length && !hero.shapes) return;
	shapesOf(hero).wear(list || [], fixed, parts);
}
