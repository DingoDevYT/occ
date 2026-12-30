// Cloth sheets: skirts, dresses, coat tails, capes, aprons
import * as THREE from 'three';
import { girth } from './hull.js';
const B = 'J_Bip_';
const TAU = Math.PI * 2;
const { abs, min, max, hypot, atan2, sin, cos, floor, ceil, round, sqrt, exp, PI } = Math;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => {
	const t = cl((v - a) / (b - a || 1e-9));
	return t * t * (3 - 2 * t);
};
const SIDEHOLD = [26, 9];
const GAP = 0.004;
const STEP = 1 / 60;
const ARM = /Arm|Hand|Index|Middle|Ring|Little|Thumb/;
// hold: how strongly the cloth is drawn back to its cut, top row to hem
const FEEL = [
	[0.3, 0.085, 1, 0.5],
	[0.45, 0.2, 0.5, 0.6],
	[0.38, 0.15, 0.5, 0.5],
	[0.36, 0.13, 0.7, 0.3],
	[0.22, 0.05, 1.5, 0.2],
	[0.34, 0.11, 0.8, 0.6],
	[0.45, 0.2, 0.5, 0.5],
	[0.6, 0.4, 0.2, 0.3],
].map(([a, b, wind, rub]) => ({ a, b, wind, rub }));

const EZ = t => (t <= 0 || t >= 1 ? t : t * t * (3 - 2 * t));
const EASE = 0.5;
const G9 = 9.8;
export const WAVE = { calm: 0.07, zeta: 0.42, air: 0.9, tie: 7, firm: 2.2, jolt: 8, give: 0.7, let: 0.07 };
const HEAVY = [0.4, 0.75, 0.8, 0.6, 0.08, 0.55, 0.9, 1];
const HEFT = { cape: 0.28, outer: 0.42, legs: 0.7, top: 0.7 };
const CARRY = 0.5;
const BREEZE = 1.9;

const KEPT = new Map();
const TAGS = new WeakMap();
let tags = 0;
const tagOf = a => {
	let t = TAGS.get(a);
	if (!t) TAGS.set(a, (t = ++tags));
	return t;
};
const marks = p => {
	let h = p.ids.length;
	for (let v = 0; v < p.n; v += 61)
		for (let e = v * 4; e < v * 4 + 4; e++) h = (h * 31 + p.si[e] + round(p.sw[e] * 255)) % 1000000007;
	return h;
};
export const kept = { hits: 0, laid: 0, clear: () => KEPT.clear() };
function again(o, c, parts, mine) {
	const { J, par, k, z0, crotch } = c;
	const { N, R, cape, closed, ids, home } = o.spec;
	const { a0, arc } = o.spec.turn;
	const mid = y => z0(cape ? y : max(y, crotch));
	const top = max(...o.heads.map(b => J[b][1])) + (cape ? 0 : 0.07 * k);
	const low = o.low.map(([i, v]) => parts[i].pos[v * 3 + 1]);
	const g = o.rad.map(e => {
		if (!e) return 0;
		const p = parts[e[0]].pos;
		const v = e[1] * 3;
		return hypot(p[v], p[v + 2] - mid(p[v + 1]));
	});
	const far = 0.012 * k;
	if (
		abs(top - o.top0) > far ||
		low.some((y, i) => abs(y - o.low0[i]) > far) ||
		g.some((v, i) => abs(v - o.g0[i]) > far)
	)
		return null;
	/* too different by now: lay it afresh */ fill(g, N, R, closed, k);
	const pos = ids.map((id, q) => {
		const i = q % N;
		const j = floor(q / N);
		const y = mix(top, low[i], j / (R - 1));
		const a = a0 + (closed ? i / N : i / (N - 1)) * (closed ? TAU : arc);
		return [sin(a) * g[q], y, mid(y) + cos(a) * g[q]];
	});
	ids.forEach((id, q) => {
		J[id] = pos[q];
		par[id] = home;
	});
	o.out.forEach((e, i) => {
		if (!e) return;
		const p = parts[i];
		p.ids = e.ids.slice();
		p.si = e.si.slice();
		p.sw = e.sw.slice();
		p.swUnit = e.unit;
		p.swOwn = 1;
		p.swTop = null;
		p.idx = e.idx;
	});
	for (const id of mine) c.gone.add(id);
	kept.hits++;
	return { ...o.spec, pos, top, k, fab: c.fabric(o.spec.key) };
}
// rows with no cloth of their own take the width beside or above them
function fill(g, N, R, closed, k) {
	for (let j = 0; j < R; j++)
		for (let i = 0; i < N; i++)
			if (!g[j * N + i]) {
				let s2 = 0;
				let m = 0;
				for (let d = 1; d < N && !m; d++)
					for (const e of [i - d, i + d]) {
						const h = closed ? (e + N) % N : cl(e, 0, N - 1);
						const v = g[j * N + h];
						if (v) {
							s2 += v;
							m++;
						}
					}
				g[j * N + i] = m ? s2 / m : j ? g[(j - 1) * N + i] : 0.12 * k;
			}
}
export function layGrid(c, s, n) {
	const { list, J, par, k, z0, crotch } = c;
	const mine = new Set();
	const kids = {};
	for (const id in par) (kids[par[id]] ||= []).push(id);
	const walk = id => {
		mine.add(id);
		(kids[id] || []).forEach(walk);
	};
	s.bones.forEach(walk);
	const cape = /cape|cloak/i.test(s.what);
	const P = list.filter(p => p.key === s.key && p.ids.some(i => mine.has(i)));
	if (!P.length) return null;
	const parts = [...P, ...list.filter(p => p.key !== s.key && p.n && p.ids.some(i => mine.has(i)))];
	const sign = [
		s.key,
		n,
		cape,
		String(c.only),
		cape && c.tail ? 1 : 0,
		...parts.map(p => tagOf(p.idx) + '.' + p.n + '.' + marks(p)),
	].join('|');
	const old = KEPT.get(sign);
	if (old) {
		const a = again(old, c, parts, mine);
		if (a) {
			KEPT.delete(sign);
			KEPT.set(sign, old);
			return a;
		}
	}
	const mid = y => z0(cape ? y : max(y, crotch));
	const base = id => {
		while (mine.has(id)) id = par[id];
		return id;
	};
	const t0 = max(...s.bones.map(b => J[b][1]));
	const top = t0 + (cape ? 0 : 0.07 * k);
	const pts = [];
	for (const p of P) {
		const L = c.live(p);
		for (let v = 0; v < p.n; v++) {
			if (!L[v]) continue;
			let own = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) if (p.sw[e] && mine.has(p.ids[p.si[e]])) own += p.sw[e];
			const x = p.pos[v * 3];
			const y = p.pos[v * 3 + 1];
			const z = p.pos[v * 3 + 2];
			if (y < top + 0.035 * k && (own > 0.01 || ((!cape || y < t0 - 0.03 * k) && !ARM.test(c.boneOf(p, v)))))
				pts.push({ p, v, own, x, y, z, a: atan2(x, z - mid(y)), r: hypot(x, z - mid(y)) });
		}
	}
	const fur = q => {
		if (q.p.rides?.[q.v]) return true;
		/* an empty sleeve on a jacket over the shoulders */ const u = q.p.uv?.[q.v * 2 + 1];
		return u > 4.9 && u < 6.1;
	};
	const plain = pts.some(fur) ? pts.filter(q => !fur(q)) : pts;
	const free = plain.filter(q => q.own > 0.01 || q.y < t0 - 0.05 * k);
	if (free.length < 60) return null;
	// which way round it goes: a full ring, or an open piece with one gap
	const BINS = 180;
	const hit = new Uint8Array(BINS);
	const of = new Map();
	let hemY = 9;
	for (const q of free) if (q.y < hemY) hemY = q.y;
	const usual = t0 - 0.03 * k;
	const below = max(usual, hemY + 0.055 * k);
	for (const q of below > usual ? plain : free)
		if (q.y < below) {
			let e = of.get(q.p);
			if (!e) of.set(q.p, (e = new Float64Array(q.p.n).fill(NaN)));
			e[q.v] = q.a;
		}
	for (const [p, e] of of)
		for (let i = 0, I = p.idx, n = I.length; i < n; i += 3) {
			const t0 = e[I[i]];
			const t1 = e[I[i + 1]];
			const t2 = e[I[i + 2]];
			if (t0 !== t0 || t1 !== t1 || t2 !== t2) continue;
			let d1 = t1 - t0;
			let d2 = t2 - t0;
			d1 -= round(d1 / TAU) * TAU;
			d2 -= round(d2 / TAU) * TAU;
			const lo = min(0, d1, d2);
			const hi = max(0, d1, d2);
			if (hi - lo > 0.6) continue;
			for (let b = floor(((t0 + lo) / TAU) * BINS), b1 = floor(((t0 + hi) / TAU) * BINS); b <= b1; b++)
				hit[((b % BINS) + BINS) % BINS] = 1;
		}
	let gap = 0;
	let at = 0;
	for (let i = 0; i < BINS; i++)
		if (!hit[i]) {
			let g = 0;
			while (g < BINS && !hit[(i + g) % BINS]) g++;
			if (g > gap) {
				gap = g;
				at = i;
			}
		}
	const closed = gap < 1;
	const a0 = closed ? 0 : ((at + gap) / BINS) * TAU;
	const arc = closed ? TAU : (1 - gap / BINS) * TAU;
	const slit = cape && !closed && c.tail ? c.tail : null;
	const N = closed
		? 14
		: slit
			? max(6, 2 * round((arc / TAU) * 7 + 0.5))
			: cl(round((arc / TAU) * 14) + 1, 4, 14);
	const turn = a => {
		let q = (((a - a0) % TAU) + TAU) % TAU;
		if (closed) return (q / TAU) * N;
		if (q > arc + (TAU - arc) / 2) q = 0;
		return cl((q / arc) * (N - 1), 0, N - 1);
	};
	const angle = i => a0 + (closed ? i / N : i / (N - 1)) * (closed ? TAU : arc);
	if (!closed)
		for (const q of free) {
			const o = (((q.a - a0) % TAU) + TAU) % TAU;
			if (o > arc && min(o - arc, TAU - o) > 0.5) return null;
		}
	const lowAt = [];
	const radAt = [];
	const low = Array.from({ length: N }, () => 9);
	for (const q of free) {
		const u = turn(q.a);
		for (const i of [floor(u), floor(u) + 1]) {
			const j = closed ? i % N : min(N - 1, i);
			if (abs(u - i) < 0.75 && q.y < low[j]) {
				low[j] = q.y;
				lowAt[j] = q;
			}
		}
	}
	for (let i = 0; i < N; i++) if (low[i] > 8) low[i] = min(...low);
	const len = top - min(...low);
	const name = cape
		? 'cape'
		: s.key === 'legs'
			? len < 0.4 * k
				? 'skirt'
				: 'longskirt'
			: s.key === 'top'
				? 'dress'
				: s.key === 'outer'
					? 'coat'
					: /^panel/.test(s.key)
						? 'panel'
						: s.key;
	if (len < 0.07 * k || (Array.isArray(c.only) && !c.only.includes(name))) return null;
	const R = cl(round(len / (0.09 * k)) + 1, 3, 7);
	const yOf = (i, j) => mix(top, low[i], j / (R - 1));
	// a tail comes out through a slit: from a little above its root down to the hem the cape is two halves
	let row = 0;
	if (slit) {
		row = 1;
		while (row < R && yOf(N >> 1, row) > slit.y + slit.r + 0.01) row++;
	}
	const split = slit && row < R ? { row, col: N >> 1, y: min(yOf(N >> 1, row - 1), slit.y + slit.r) } : null;
	// the grid lies on the inside of the cloth, so what keeps the grid out of the body keeps the cloth out
	const band = Array.from({ length: 64 }, () => []);
	const lowest = min(...low) - 0.06 * k;
	const bin = y => cl(floor(((y - lowest) / (top + 0.06 * k - lowest)) * 64), 0, 63);
	const reach = (y0, y1) => {
		const l = [];
		for (let b = bin(y0); b <= bin(y1); b++) l.push(band[b]);
		return l;
	};
	for (const q of plain) band[bin(q.y)].push(q);
	const rad = (i, j) => {
		const y = yOf(i, j);
		const a = angle(i);
		const tall = (len / (R - 1)) * 0.45;
		const span = ((closed ? TAU : arc) / N) * 0.62;
		const rs = [];
		for (const l of reach(y - tall, y + tall))
			for (const q of l) {
				if (abs(q.y - y) > tall) continue;
				let d = abs(q.a - a) % TAU;
				if (d > PI) d = TAU - d;
				if (d < span) rs.push(q);
			}
		if (rs.length < 3) return 0;
		rs.sort((x, y2) => x.r - y2.r);
		return (radAt[j * N + i] = rs[floor(rs.length * 0.12)]).r;
	};
	const g = Array.from({ length: N * R }, (_, q) => rad(q % N, floor(q / N)));
	fill(g, N, R, closed, k);
	const tag = `cl:${s.key}${n}`;
	const ids = [];
	const pos = [];
	const home = B + (cape ? 'C_UpperChest' : 'C_Hips');
	for (let j = 0; j < R; j++)
		for (let i = 0; i < N; i++) {
			const y = yOf(i, j);
			const a = angle(i);
			const r = g[j * N + i];
			const id = `${tag}:${i}.${j}:${home}`;
			ids.push(id);
			pos.push([sin(a) * r, y, mid(y) + cos(a) * r]);
			J[id] = pos[pos.length - 1];
			par[id] = home;
		}

	const bind = pos.map(q => {
		const near = [];
		const ds = [9, 9, 9, 9];
		const see = l => {
			for (const t of l) {
				const d = (t.x - q[0]) ** 2 + (t.y - q[1]) ** 2 + (t.z - q[2]) ** 2;
				if (d >= ds[3]) continue;
				let i = 3;
				while (i > 0 && ds[i - 1] > d) {
					ds[i] = ds[i - 1];
					near[i] = near[i - 1];
					i--;
				}
				ds[i] = d;
				near[i] = [d, t];
			}
		};
		const W0 = 0.03 * k;
		for (const l of reach(q[1] - W0, q[1] + W0)) see(l);
		if (ds[3] > (W0 * 0.9) ** 2) {
			ds.fill(9);
			near.length = 0;
			see(plain);
		}
		const W = {};
		let sum = 0;
		for (const [d, t] of near.filter(Boolean)) {
			const f = 1 / (d + 1e-4);
			for (let e = t.v * 4; e < t.v * 4 + 4; e++) {
				const w = t.p.sw[e] * f;
				if (!w) continue;
				const b = base(t.p.ids[t.p.si[e]]);
				W[b] = (W[b] || 0) + w;
				sum += w;
			}
		}
		return Object.entries(W)
			.map(([b, w]) => [b, w / sum])
			.sort((x, y) => y[1] - x[1])
			.slice(0, 4);
	});
	if (!closed && !cape) for (let j = 0; j < R; j++) for (const i of [0, N - 1]) bind[j * N + i] = [[home, 1]];
	const places = new Map();
	const slotOf = (p, id) => {
		let e = places.get(p);
		if (!e) places.set(p, (e = new Map()));
		let i = e.get(id);
		if (i === undefined) e.set(id, (i = c.slot(p, id)));
		return i;
	};
	const tables = new Map();
	const table = p => {
		let t = tables.get(p);
		if (!t) tables.set(p, (t = new Int32Array(ids.length).fill(-1)));
		return t;
	};
	// skin the cloth to the grid: four nearest points, easing in just above the pinned line
	const riders = [];
	for (const p of list) {
		if (p.key === s.key || !p.n || !p.ids.some(i => mine.has(i))) continue;
		const L = c.live(p);
		for (let v = 0; v < p.n; v++) {
			const y = p.pos[v * 3 + 1];
			if (!L[v] || y > top + 0.03 * k || ARM.test(c.boneOf(p, v))) continue;
			const x = p.pos[v * 3];
			const z = p.pos[v * 3 + 2];
			riders.push({ p, v, x, y, z, a: atan2(x, z - mid(y)) });
		}
	}
	for (const q of [...pts, ...riders]) {
		const { p, v } = q;
		const f = ss(top + 0.03 * k, top, q.y);
		if (f <= 0) continue;
		c.edit(p);
		const u = turn(q.a);
		const i0 = closed ? floor(u) % N : min(N - 2, floor(u));
		const i1 = closed ? (i0 + 1) % N : i0 + 1;
		const fu = closed ? u - floor(u) : u - i0;
		const h = i => cl((top - q.y) / (top - low[i])) * (R - 1);
		const vv = mix(h(i0), h(i1), fu);
		const j0 = min(R - 2, floor(vv));
		const fv = EZ(vv - j0);
		const mid = split && i0 === split.col - 1;
		const half = u <= (N - 1) / 2 ? 0 : 1;
		const fa = mid && j0 >= split.row ? half : EZ(fu);
		const fb = mid && j0 + 1 >= split.row ? half : EZ(fu);
		const at4 = v * 4;
		const plain = f >= 1;
		if (plain) {
			const T = table(p);
			const g = [j0 * N + i0, j0 * N + i1, (j0 + 1) * N + i0, (j0 + 1) * N + i1];
			const s4 = [(1 - fa) * (1 - fv), fa * (1 - fv), (1 - fb) * fv, fb * fv];
			let sum = 0;
			let n = 0;
			for (let e = 0; e < 4; e++) if (s4[e] > 0.002) sum += s4[e];
			for (let e = 0; e < 4; e++) {
				if (!(s4[e] > 0.002)) continue;
				const j = g[e];
				p.si[at4 + n] = T[j] >= 0 ? T[j] : (T[j] = slotOf(p, ids[j]));
				p.sw[at4 + n] = (s4[e] / sum) * p.swUnit;
				n++;
			}
			for (; n < 4; n++) {
				p.si[at4 + n] = 0;
				p.sw[at4 + n] = 0;
			}
			continue;
		}
		const W = [
			[j0 * N + i0, (1 - fa) * (1 - fv)],
			[j0 * N + i1, fa * (1 - fv)],
			[(j0 + 1) * N + i0, (1 - fb) * fv],
			[(j0 + 1) * N + i1, fb * fv],
		].filter(e => e[1] > 0.002);
		const o = v * 4;
		let all;
		if (f < 1) {
			const old = {};
			let sum = 0;
			for (let e = o; e < o + 4; e++)
				if (p.sw[e]) {
					const b = base(p.ids[p.si[e]]);
					old[b] = (old[b] || 0) + p.sw[e];
					sum += p.sw[e];
				}
			all = [
				...Object.entries(old)
					.sort((x, y) => y[1] - x[1])
					.slice(0, 2)
					.map(([b, w]) => [slotOf(p, b), (w / sum) * (1 - f)]),
				...W.sort((x, y) => y[1] - x[1])
					.slice(0, 2)
					.map(([i, w]) => [slotOf(p, ids[i]), w * f]),
			];
		} else all = W.map(([i, w]) => [slotOf(p, ids[i]), w]);
		const sum = all.reduce((x, e) => x + e[1], 0) || 1;
		for (let e = 0; e < 4; e++) {
			p.si[o + e] = all[e]?.[0] || 0;
			p.sw[o + e] = ((all[e]?.[1] || 0) / sum) * p.swUnit;
		}
	}
	if (split) {
		let a = -9;
		let b = 9;
		for (const q of pts)
			if (q.y < split.y) {
				const t = turn(q.a);
				if (t <= (N - 1) / 2) a = max(a, t);
				else b = min(b, t);
			}
		split.gap = cl(b - a, 0, 0.6);
		const side = new Map();
		for (const q of pts) {
			let e = side.get(q.p);
			if (!e) side.set(q.p, (e = new Map()));
			e.set(q.v, [q.y < split.y, turn(q.a) <= (N - 1) / 2]);
		}
		for (const [p, e] of side) {
			const keep = [];
			for (let i = 0; i < p.idx.length; i += 3) {
				const t = [e.get(p.idx[i]), e.get(p.idx[i + 1]), e.get(p.idx[i + 2])];
				if (t.every(Boolean) && t.every(z => z[0]) && !(t[0][1] === t[1][1] && t[1][1] === t[2][1])) continue;
				keep.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
			}
			if (keep.length < p.idx.length) p.idx = p.idx.constructor.from(keep);
		}
	} // the one column of cloth across the slit is left out
	for (const id of mine) c.gone.add(id);
	const spec = {
		key: s.key,
		name,
		split,
		cape,
		closed,
		N,
		R,
		ids,
		pos,
		bind,
		home,
		k,
		fab: c.fabric(s.key),
		layer: P[0].layer ?? (cape ? 7 : s.key === 'legs' ? 2 : s.key === 'top' ? 4 : 5),
		turn: { a0, arc },
		top,
	};
	const whole = lowAt.reduce((a, q) => (q && (!a || q.y < a.y) ? q : a), null);
	const ref = q => [parts.indexOf(q.p), q.v];
	kept.laid++;
	KEPT.set(sign, {
		top0: top,
		low0: Array.from({ length: N }, (_, i) => (lowAt[i] || whole).y),
		g0: Array.from({ length: N * R }, (_, q) => (radAt[q] ? radAt[q].r : 0)),
		spec: { ...spec, pos: null, J: null },
		heads: s.bones.slice(),
		low: Array.from({ length: N }, (_, i) => ref(lowAt[i] || whole)),
		rad: Array.from({ length: N * R }, (_, q) => (radAt[q] ? ref(radAt[q]) : null)),
		out: parts.map(p =>
			p.swOwn ? { ids: p.ids.slice(), si: p.si.slice(), sw: p.sw.slice(), unit: p.swUnit, idx: p.idx } : null,
		),
	});
	if (KEPT.size > 12) KEPT.delete(KEPT.keys().next().value);
	return spec;
}

// moving it
const len = (x, y, z = 0) => sqrt(x * x + y * y + z * z); // Math.hypot is many times slower, and this runs in every inner loop
const M = new THREE.Matrix4();
const K = new THREE.Matrix4();
const IM = new THREE.Matrix4();
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const UNDER = {
	legs: /^(body|socks|tights|warmers)$/,
	floor: /^(body|socks|tights|warmers|shoes)$/,
	top: /^(body|socks|tights|warmers|legs|shoes)$/,
	belt: /^(body|socks|tights|warmers|legs|top|shoes)$/,
	outer: /^(body|socks|tights|warmers|legs|top|belt|shoes)$/,
	cape: /^(body|socks|tights|warmers|legs|top|belt|outer|shoes|sleeves|folk|apron|waistlay|work)$/,
};
export class Sheet {
	constructor(av, o) {
		Object.assign(this, o);
		this.av = av;
		this.tiers = !!this.cape && av.list.some(p => p.key === 'cape' && p.over);
		const n = (this.n = o.N * o.R);
		this.feel = FEEL[o.fab] || FEEL[0];
		const F = () => new Float32Array(n * 3);
		this.x = F();
		this.v = F();
		this.old = F();
		this.ta = F();
		this.tb = F();
		this.pa = F();
		this.pb = F();
		this.nrm = F();
		this.dn = F();
		this.tent = 0.045 * o.k;
		this.bones = o.ids.map(i => av.bones[i]);
		for (const b of this.bones) b.matrixAutoUpdate = false;
		this.at = av.bones[o.home];
		this.owe = 0;
		this.fresh = true;
		this.lap = 0;
		this.raised = 0;
		this.give = 0.12;
		this.amount = 1;
		// the bones the pinned line and the old skinning hang on
		const names = [
			...new Set([
				o.home,
				...o.bind.flatMap(l => l.map(e => e[0])),
				...(/^panel/.test(o.key) ? [B + 'L_UpperLeg', B + 'R_UpperLeg'] : []),
			]),
		].filter(b => av.bones[b]);
		this.src = names.map(b => ({ b: av.bones[b], j: av.J[b], m: new Float32Array(12) }));
		const ix = Object.fromEntries(names.map((b, i) => [b, i]));
		this.thighs =
			/^panel/.test(o.key) && ix[B + 'L_UpperLeg'] !== undefined && ix[B + 'R_UpperLeg'] !== undefined
				? [ix[B + 'L_UpperLeg'], ix[B + 'R_UpperLeg']]
				: null;
		this.bw = o.bind.map(l => l.filter(e => ix[e[0]] !== undefined).map(([b, w]) => [ix[b], w]));

		const L = [];
		const P = o.pos;
		const id = (i, j) => j * o.N + (o.closed ? (i + o.N) % o.N : i);
		const d = (a, b) => len(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2]);
		const cut = (a, b) =>
			o.split &&
			a % o.N < o.split.col !== b % o.N < o.split.col &&
			max(floor(a / o.N), floor(b / o.N)) >= o.split.row;
		const add = (a, b, t) => {
			if (!cut(a, b)) L.push(a, b, d(a, b), t);
		};
		const W = o.closed ? o.N : o.N - 1;
		for (let j = 0; j < o.R; j++)
			for (let i = 0; i < o.N; i++) {
				if (j) add(id(i, j - 1), id(i, j), 0);
				if (i < W && j) add(id(i, j), id(i + 1, j), 3);
				if (i < W && j) {
					add(id(i, j - 1), id(i + 1, j), 1);
					add(id(i + 1, j - 1), id(i, j), 1);
				}
				if (j > 1) add(id(i, j - 2), id(i, j), 2);
				if (j && (o.closed || i < o.N - 2)) add(id(i, j), id(i + 2, j), 2);
			}
		this.links = Float32Array.from(L);
		this.reach = P.map((_, q) => {
			let s = 0;
			for (let j = floor(q / o.N); j > 0; j--) s += d((j - 1) * o.N + (q % o.N), j * o.N + (q % o.N));
			return s;
		});
		// rest frames, to turn the cloth between grid points with the grid
		this.rf = new Float32Array(n * 9);
		for (let q = 0; q < n; q++) this.x.set(P[q], q * 3);
		this.frames(this.rf, 0);
	}

	limbs() {
		const { av, k } = this;
		const J = n => av.J[B + n];
		const low = (this.low =
			this.key === 'legs' && this.pos.reduce((m, p) => min(m, p[1]), 9) < J('L_Foot')[1] - 0.02 * k);
		const keys = low ? UNDER.floor : UNDER[this.key] || UNDER.outer;
		const C = [];
		const H2 = 10;
		const D2 = 12;
		const bn = av.skel.bones.map(b => b.name);
		let w = 0;
		for (let j = 1; j < this.R; j++)
			for (let i = 0; i + 1 < this.N; i++) {
				const a = this.pos[j * this.N + i];
				const b = this.pos[j * this.N + i + 1];
				w += len(a[0] - b[0], a[2] - b[2]);
			}
		w /= (this.R - 1) * (this.N - 1);
		const cap = (n, e1, off = [0, 0, 0]) => {
			const a = J(n).map((v, i) => v + off[i]);
			const e = Array.isArray(e1) ? e1 : J(e1);
			const rx = new RegExp(n + '$');
			const d = e.map((v, i) => v - a[i]);
			const L = len(...d);
			const y = d.map(v => v / L);
			const dt = y[2];
			const z = [-y[0] * dt, -y[1] * dt, 1 - y[2] * dt];
			const zl = len(...z);
			const zz = z.map(v => v / zl);
			const xx = [y[1] * zz[2] - y[2] * zz[1], y[2] * zz[0] - y[0] * zz[2], y[0] * zz[1] - y[1] * zz[0]];
			const T = new Float32Array(H2 * D2);
			const S = xx.concat(y, zz);
			for (const p of av.list) {
				if (!keys.test(p.key) || p.space === 'head' || !p.idx.length) continue;
				const live = new Uint8Array(p.n);
				for (const v of p.idx) live[v] = 1;
				for (let v = 0; v < p.n; v++) {
					if (!live[v]) continue;
					let g = 0;
					let all = 0;
					for (let q = v * 4; q < v * 4 + 4; q++) {
						all += p.sw[q];
						if (p.sw[q] && rx.test(bn[p.si[q]])) g += p.sw[q];
					}
					if (g < 0.45 * all) continue;
					const q = [0, 1, 2].map(i => p.pos[v * 3 + i] - a[i]);
					const X = q[0] * xx[0] + q[1] * xx[1] + q[2] * xx[2];
					const Y = (q[0] * y[0] + q[1] * y[1] + q[2] * y[2]) / L;
					const Z = q[0] * zz[0] + q[1] * zz[1] + q[2] * zz[2];
					const r = len(X, Z);
					if (Y < -0.12 || Y > 1.12 || r > 0.24 * k) continue;
					const h = round(cl(Y) * (H2 - 1));
					const c = round((((atan2(X, Z) / TAU) % 1) + 1) * D2) % D2;
					if (r > T[h * D2 + c]) T[h * D2 + c] = r;
				}
			}
			if (T.filter(v => v).length < D2 * 2) return;
			for (let p = 0; p < 4; p++)
				for (let h = 0; h < H2; h++)
					for (let c = 0; c < D2; c++)
						if (!T[h * D2 + c]) {
							const q = [
								T[h * D2 + ((c + 1) % D2)],
								T[h * D2 + ((c + D2 - 1) % D2)],
								h ? T[(h - 1) * D2 + c] : 0,
								h < H2 - 1 ? T[(h + 1) * D2 + c] : 0,
							].filter(Boolean);
							if (q.length) T[h * D2 + c] = max(...q) * 0.98;
						}
			const sag = R => min(0.016 * k, R - sqrt(max(0, R * R - (w * w) / 4)));
			const c = {
				b: av.bones[B + n],
				j: a,
				L,
				S,
				T,
				H2,
				D2,
				top: max(...T) + GAP + 0.016 * k,
				far: ((max(...T) + GAP + 0.016 * k) * 1.7) ** 2,
				A: [0, 0, 0],
				E: [0, 0, 0],
				A0: [0, 0, 0],
				E0: [0, 0, 0],
				a: off,
				e: d.map((v, i) => v + off[i]),
				F: new Float32Array(9),
				leg: true,
				upper: /UpperLeg/.test(n),
				foot: /Foot/.test(n),
				arm: ARM.test(n),
			};
			c.room = this.pos.map(p => {
				const q = p.map((v, i) => v - a[i]);
				const Y = q[0] * y[0] + q[1] * y[1] + q[2] * y[2];
				const X = q[0] * xx[0] + q[1] * xx[1] + q[2] * xx[2];
				const Z = q[0] * zz[0] + q[1] * zz[1] + q[2] * zz[2];
				const t = cl(Y / L);
				const s = this.reachOf(c, t, atan2(X, Z));
				return cl(len(X, Y - t * L, Z) - s, 0.0015, GAP + sag(s));
			});
			C.push(c);
		};
		for (const s of ['L', 'R']) {
			cap(s + '_UpperLeg', s + '_LowerLeg');
			cap(s + '_LowerLeg', s + '_Foot');
			if ((this.cape || low) && av.J[B + s + '_ToeBase'])
				cap(s + '_Foot', s + '_ToeBase', [0, -0.02 * k, -0.07 * k]);
		}
		/* from behind the heel, not from the ankle */ if (this.cape)
			for (const s of ['L', 'R']) {
				const w = J(s + '_Hand');
				const o = J(s + '_LowerArm');
				if (!w || !o) continue;
				const f = hypot(w[0] - o[0], w[1] - o[1], w[2] - o[2]) || 1;
				cap(s + '_UpperArm', s + '_LowerArm');
				cap(s + '_LowerArm', s + '_Hand');
				cap(
					s + '_Hand',
					w.map((v, i) => v + ((v - o[i]) / f) * 0.13 * k),
				);
			}
		/* arms and hands lift a cape */ this.caps = C;

		const h = J('C_Hips');
		const u = J('C_UpperChest');
		const y0 = J('L_UpperLeg')[1] - 0.1 * k;
		const y1 = J('L_UpperArm')[1];
		const rows = 24;
		const NA = 24;
		const T = new Float32Array(rows * NA);
		const mid = y => mix(h[2], u[2], cl((y - h[1]) / (u[1] - h[1])));
		for (const p of av.list) {
			if (!keys.test(p.key) || p.space === 'head' || !p.idx.length || p.sheet) continue;
			const names = av.skel.bones;
			const live = new Uint8Array(p.n);
			for (const v of p.idx) live[v] = 1;
			for (let v = 0; v < p.n; v++) {
				if (!live[v]) continue;
				let b = 0;
				let bw = -1;
				for (let e = v * 4; e < v * 4 + 4; e++)
					if (p.sw[e] > bw) {
						bw = p.sw[e];
						b = p.si[e];
					}
				if (ARM.test(names[b].name) || /LowerLeg|Foot|Toe|^cl:/.test(names[b].name)) continue;
				const x = p.pos[v * 3];
				const y = p.pos[v * 3 + 1];
				const z = p.pos[v * 3 + 2] - mid(y);
				if (y < y0 || y > y1) continue;
				const c =
					round(((y - y0) / (y1 - y0)) * (rows - 1)) * NA +
					(round((((atan2(x, z) / TAU) % 1) + 1) * NA) % NA);
				const r = len(x, z);
				if (r > T[c]) T[c] = r;
			}
		}
		for (let r = 0; r < rows; r++) {
			const c = T.slice(r * NA, r * NA + NA);
			for (let i = 0; i < NA; i++) if (!c[i]) T[r * NA + i] = max(c[(i + 1) % NA], c[(i + NA - 1) % NA]);
		}
		this.trunk = {
			T,
			rows,
			NA,
			y0,
			y1,
			mid,
			hip: av.bones[B + 'C_Hips'],
			hj: h,
			chest: av.bones[B + 'C_UpperChest'],
			cj: u,
			split: mix(h[1], u[1], 0.6),
		};
	}

	fitted() {
		const { n, N, R, x, dn, rf, pos } = this;
		const was = Float32Array.from(x);
		const T = this.trunk;
		const I = j => Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1, ...j]);
		this.slack = new Float32Array((n + N * R * 3) * (this.caps.length + 1));
		for (const c of this.caps) {
			for (let i = 0; i < 3; i++) {
				c.A[i] = c.A0[i] = c.j[i];
				c.E[i] = c.E0[i] = c.j[i] + c.e[i] - c.a[i];
			}
			c.F.set(c.S);
		}
		T.hm = I(T.hj);
		T.cm = I(T.cj);
		for (let q = 0; q < n; q++)
			for (let i = 0; i < 3; i++) {
				x[q * 3 + i] = pos[q][i];
				dn[q * 3 + i] = rf[q * 9 + 6 + i];
			}
		const tails = this.tails;
		this.tails = [];
		this.cutting = true;
		this.collide(1, 0, null, true);
		this.cutting = false;
		this.tails = tails;
		x.set(was);
	}
	reachOf(c, t, a) {
		const h = t * (c.H2 - 1);
		const i = min(c.H2 - 2, floor(h));
		const f = h - i;
		const g = ((((a / TAU) % 1) + 1) % 1) * c.D2;
		const j = floor(g);
		const u = g - j;
		const T = c.T;
		const D = c.D2;
		const p = j % D;
		const q = (j + 1) % D;
		return mix(mix(T[i * D + p], T[i * D + q], u), mix(T[(i + 1) * D + p], T[(i + 1) * D + q], u), f);
	}
	// The way each grid point faces: down, across and out
	frames(out, rest) {
		const { x, N, R, closed, nrm } = this;
		for (let j = 0; j < R; j++)
			for (let i = 0; i < N; i++) {
				const q = (j * N + i) * 3;
				const u = max(0, j - 1);
				const d = min(R - 1, j + 1);
				const l = closed ? (i + N - 1) % N : max(0, i - 1);
				const r = closed ? (i + 1) % N : min(N - 1, i + 1);
				const a = (d * N + i) * 3;
				const b = (u * N + i) * 3;
				const c = (j * N + r) * 3;
				const e = (j * N + l) * 3;
				let ux = x[b] - x[a];
				let uy = x[b + 1] - x[a + 1];
				let uz = x[b + 2] - x[a + 2];
				let sx = x[c] - x[e];
				let sy = x[c + 1] - x[e + 1];
				let sz = x[c + 2] - x[e + 2];
				let m = 1 / (len(ux, uy, uz) || 1);
				ux *= m;
				uy *= m;
				uz *= m;
				let nx = sy * uz - sz * uy;
				let ny = sz * ux - sx * uz;
				let nz = sx * uy - sy * ux;
				m = 1 / (len(nx, ny, nz) || 1);
				nx *= m;
				ny *= m;
				nz *= m;
				const o = q * 3;
				out[o] = uy * nz - uz * ny;
				out[o + 1] = uz * nx - ux * nz;
				out[o + 2] = ux * ny - uy * nx;
				out[o + 3] = ux;
				out[o + 4] = uy;
				out[o + 5] = uz;
				out[o + 6] = nx;
				out[o + 7] = ny;
				out[o + 8] = nz;
				nrm[q] = nx;
				nrm[q + 1] = ny;
				nrm[q + 2] = nz;
			}
	}
	step(dt, S, below) {
		const { av, N, R, n, x, v, old, ta, tb, pa, pb, links, feel } = this;
		const root = av.root.matrixWorld;
		if (!this.caps) {
			this.limbs();
			this.fitted();
		}
		if (this.keep) {
			this.keep = false;
			if (this.lastP) this.fresh = false;
			for (const c of this.caps) if (c.leg) c.new = true;
		}
		IM.copy(root).invert();
		const lod = S.sheetLevel ?? 1;
		if (dt > 0.25) this.fresh = true;
		dt = min(dt, 0.1);
		// body parts, seen from the figure
		for (const s of this.src) {
			M.multiplyMatrices(IM, s.b.matrixWorld);
			const e = M.elements;
			const m = s.m;
			for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 3 + r] = e[c * 4 + r];
		}
		const put = (m, j, p, o, i) => {
			const a = p[0] - j[0];
			const b = p[1] - j[1];
			const c = p[2] - j[2];
			o[i] += (m[0] * a + m[3] * b + m[6] * c + m[9]) * put.w;
			o[i + 1] += (m[1] * a + m[4] * b + m[7] * c + m[10]) * put.w;
			o[i + 2] += (m[2] * a + m[5] * b + m[8] * c + m[11]) * put.w;
		};
		let up = 0;
		let low = 9;
		for (const c of this.caps) {
			if (!c.leg) continue;
			M.multiplyMatrices(IM, c.b.matrixWorld);
			const e = M.elements;
			const f = (p, o) => {
				for (let i = 0; i < 3; i++) o[i] = e[i] * p[0] + e[4 + i] * p[1] + e[8 + i] * p[2] + e[12 + i];
			};
			const now = this.fresh || c.new;
			c.new = false;
			if (!now) {
				c.A0.splice(0, 3, ...c.A);
				c.E0.splice(0, 3, ...c.E);
			}
			f(c.a, c.A);
			f(c.e, c.E);
			for (let i = 0; i < 3; i++) {
				const s = c.S;
				c.F[i] = e[i] * s[0] + e[4 + i] * s[1] + e[8 + i] * s[2];
				c.F[3 + i] = e[i] * s[3] + e[4 + i] * s[4] + e[8 + i] * s[5];
				c.F[6 + i] = e[i] * s[6] + e[4 + i] * s[7] + e[8 + i] * s[8];
			}
			if (now) {
				c.A0.splice(0, 3, ...c.A);
				c.E0.splice(0, 3, ...c.E);
			}
			if (c.upper) {
				const l = len(c.E[0] - c.A[0], c.E[1] - c.A[1], c.E[2] - c.A[2]) || 1;
				const lift = 1 - (c.A[1] - c.E[1]) / l;
				up = max(up, lift);
				low = min(low, lift);
			}
		}
		pa.set(ta);
		pb.set(tb);
		tb.fill(0);
		const sit = (this.sit = this.cape || low > 8 ? 0 : ss(0.4, 0.8, low));
		if (this.low0 !== undefined) {
			if (low < this.low0 - 0.003) this.rises = 1;
			else if (low > this.low0 + 0.003) this.rises = 0;
		}
		this.low0 = low;
		this.going = this.cape || low > 8 || this.rises ? 0 : ss(0.06, 0.3, low);
		this.kneel =
			this.cape || low > 8
				? 0
				: ss(0.02, 0.08, low) *
					(1 -
						(this.rises
							? mix(
									ss(0.6, 0.95, low),
									max(ss(0.35, 0.6, low), ss(0.1, 0.3, low)),
									ss(0.15, 0.2, (this.gd?.L || 0) / this.k),
								)
							: ss(0.35, 0.6, low)));
		/* both thighs up: sitting */ this.raised = ss(0.12, 0.4, up);
		const lap = (this.lap = this.cape ? 0 : ss(0.45, 0.85, up));
		const P = this.pos;
		this.give = this.cape ? 0 : mix(0.12, 0.75, ss(0.1, 0.6, up));
		for (let q = 0; q < n; q++)
			for (const [i, w] of this.bw[q]) {
				put.w = w;
				put(this.src[i].m, this.src[i].j, P[q], tb, q * 3);
			}
		if (sit > 0 && this.thighs) this.onSeat(tb, sit, put);
		const dn = this.dn;
		const rf = this.rf;
		for (let q = 0; q < n; q++) {
			const nx = rf[q * 9 + 6];
			const ny = rf[q * 9 + 7];
			const nz = rf[q * 9 + 8];
			let a = 0;
			let b = 0;
			let c = 0;
			const add = (m, w) => {
				a += (m[0] * nx + m[3] * ny + m[6] * nz) * w;
				b += (m[1] * nx + m[4] * ny + m[7] * nz) * w;
				c += (m[2] * nx + m[5] * ny + m[8] * nz) * w;
			};
			add(this.src[0].m, this.cape ? 1 : 0.2);
			if (!this.cape) for (const [i, w] of this.bw[q]) add(this.src[i].m, w);
			const l = len(a, b, c) || 1;
			dn[q * 3] = a / l;
			dn[q * 3 + 1] = b / l;
			dn[q * 3 + 2] = c / l;
		}
		const hm = this.src[0];
		const lean = this.cape ? 0.45 : 0.3;
		for (let q = 0; q < n; q++) {
			const a = q % N;
			const o = q * 3;
			const t = a * 3;
			if (q < N) {
				ta[o] = tb[o];
				ta[o + 1] = tb[o + 1];
				ta[o + 2] = tb[o + 2];
				continue;
			}
			const m = hm.m;
			const dx = P[q][0] - P[a][0];
			const dy = P[q][1] - P[a][1];
			const dz = P[q][2] - P[a][2];
			const hx = mix(dx, m[0] * dx + m[3] * dy + m[6] * dz, lean);
			const hy = mix(dy, m[1] * dx + m[4] * dy + m[7] * dz, lean);
			const hz = mix(dz, m[2] * dx + m[5] * dy + m[8] * dz, lean);
			const f = this.cape ? 0 : max(lap, 0.7 * (1 - ss(0.06, 0.3, up)));
			ta[o] = mix(tb[t] + hx, tb[o], f);
			ta[o + 1] = mix(tb[t + 1] + hy, tb[o + 1], f);
			ta[o + 2] = mix(tb[t + 2] + hz, tb[o + 2], f);
		}
		root.decompose(v0, q0, v1);
		if (this.fresh || lod <= 0) {
			x.set(lod <= 0 ? tb : ta);
			v.fill(0);
			this.xs = null;
			pa.set(ta);
			pb.set(tb);
			this.owe = 0;
			this.lastP = v0.clone();
			this.lastQ = q0.clone();
			this.vr = [0, 0, 0];
			this.wy = 0;
		}
		// travelling and turning, as a gentle wind
		{
			const s = v1.x || 1;
			const inv = q0.clone().invert();
			const d = v0
				.clone()
				.sub(this.lastP)
				.applyQuaternion(inv)
				.divideScalar(dt * s);
			const far = d.length() * dt > 0.5;
			const SP = S.pace || 0;
			if (SP) d.z += max(0, SP - len(d.x, d.z));
			const IV = (this.iv ||= [0, 0, 0]);
			const DV = (this.dv ||= [0, 0, 0]);
			const ie = 1 - exp(-dt / 0.06);
			[d.x, d.y, d.z].forEach((u, i) => {
				const g = far || this.fresh ? 0 : (cl(u, -6, 6) - IV[i]) * ie;
				IV[i] = far || this.fresh ? cl(u, -6, 6) * (far ? 0 : 1) : IV[i] + g;
				DV[i] = g;
			});
			const l = d.length();
			if (l > BREEZE) d.multiplyScalar(BREEZE / l);
			if (far) d.set(0, 0, 0);
			const dq = this.lastQ.clone().invert().premultiply(q0);
			const full = (2 * atan2(dq.y, dq.w)) / dt;
			const w =
				((this.yaw = far || this.fresh || abs(full) > 25 ? 0 : full),
				cl(2 * atan2(dq.y, dq.w) > PI ? 0 : full, -0.9, 0.9));
			const e = 1 - exp(-dt / 0.12);
			this.vr[0] += (d.x - this.vr[0]) * e;
			this.vr[1] += (d.y - this.vr[1]) * e;
			this.vr[2] += (d.z - this.vr[2]) * e;
			this.wy += (w - this.wy) * e;
			this.lastP.copy(v0);
			this.lastQ.copy(q0);
		}
		(this.x0 ||= new Float32Array(n * 3)).set(x);
		this.moving = !this.fresh;
		const amt = S.amount ?? 1;
		this.owe += dt;
		let steps = lod <= 0 ? 0 : floor(this.owe / STEP + 1e-6);
		this.owe -= steps * STEP;
		if (steps > 4) {
			steps = 4;
			this.owe = 0;
		}
		if (this.fresh) steps = 0;
		const its = lod < 1 ? 2 : 3;
		const wind = feel.wind * amt * 2.2;
		if (steps || (this.moving && lod > 0)) this.wave(dt, amt, below, lod);
		for (let q = 0; q < N * 3; q++) x[q] = ta[q];
		if (lod > 0 && sit < 1) {
			this.solve();
			for (let i = 0, k = this.gd && !(this.cape && this.raised > 0.5) ? 1 : lod < 1 ? 2 : 4; i < k; i++)
				if (!this.collide(1, 0, i ? null : below, true)) break;
			if (!this.gd && (steps || this.moving)) {
				const x0 = this.x0;
				const top = (this.cape ? 5.5 : 3) * dt + 0.002;
				let fast = 0;
				for (let o = 0; o < n * 3; o++) {
					const d = abs(tb[o] - pb[o]);
					if (d > fast) fast = d;
				}
				this.quiet = fast / dt < 0.25;
				const rest = mix(0.14, 1, ss(0.08, 0.6, fast / dt));
				/* on a still body the cloth only eases into place */ for (let o = N * 3; o < n * 3; o += 3) {
					const a = tb[o] - pb[o];
					const b = tb[o + 1] - pb[o + 1];
					const c = tb[o + 2] - pb[o + 2];
					const dx = x[o] - x0[o] - a;
					const dy = x[o + 1] - x0[o + 1] - b;
					const dz = x[o + 2] - x0[o + 2] - c;
					const l = len(dx, dy, dz);
					const s = l > top ? min(rest, top / l) : min(rest, mix(0.22, 1, ss(0.0015, 0.012, l)));
					if (s < 1) {
						x[o] = x0[o] + a + dx * s;
						x[o + 1] = x0[o + 1] + b + dy * s;
						x[o + 2] = x0[o + 2] + c + dz * s;
					}
				}
			}
			for (let i = 0; i < 3; i++) this.solve(1.1);
			if (this.quiet && this.cape) this.collide(1, 0, null, true);
			if (this.gd?.tight) {
				this.most = 0.03 * this.k;
				this.collide(1, 0, null, true);
				this.solve(1.16);
				this.collide(1, 0, null, true);
				this.most = 9;
			}
			if (this.low && !this.caps.some(c => c.foot && c.g && min(c.g[1], c.g[1] + c.g[4]) > 0.45 * this.k)) {
				this.most = 0.03 * this.k;
				this.collide(1, 0, null, true);
				this.most = 9;
			}
			if (this.cape) {
				this.arms();
				this.solve(1.12);
				this.arms();
				if (this.bags) this.press(1);
			}
		}
		if (sit > 0 && lod > 0)
			for (let o = N * 3; o < n * 3; o++) {
				x[o] += (tb[o] - x[o]) * sit;
				v[o] *= 1 - sit;
			}
		if (sit > 0 && !this.cape) {
			if (this.key === 'outer') this.panels(sit);
			else {
				const long = !this.brief();
				const lay = long ? 1 : mix(1, ss(0.31, 0.61, this.far), this.tilted());
				if (lay > 0) this.lapped(sit * lay);
				if (lod > 0 && this.key === 'legs' && (long || lay < 1)) this.seated(long ? sit : sit * (1 - lay));
			}
			if (below && below.x && !below.cape) for (let i = 0; i < 3; i++) this.over(below);
		}
		if (lod > 0 && (sit > 0 || this.floored)) this.onFloor(sit, dt);
		else this.floored = 0;
		if (this.cape && lod > 0) {
			const F = this.trunk.cm || this.src[0].m;
			this.slope(1);
			this.ceiling(F[3], F[4], F[5]);
			if (F[4] > 0.4) this.ceiling(0, 1, 0);
		}
		for (let o = N * 3; o < n * 3; o += 3)
			if (!(abs(x[o]) + abs(x[o + 1]) + abs(x[o + 2]) < 20)) {
				x[o] = tb[o];
				x[o + 1] = tb[o + 1];
				x[o + 2] = tb[o + 2];
				v[o] = v[o + 1] = v[o + 2] = 0;
				this.lost = (this.lost || 0) + 1;
			}
		if (sit > 0 && this.gd?.init) {
			const G = this.gd;
			for (let i = 0; i < G.at.length; i++)
				for (let e = 0; e < 3; e++) {
					let p = 0;
					for (const [q, w] of G.at[i]) p += x[q + e] * w;
					const o = i * 3 + e;
					G.P[o] += (p - G.P[o]) * min(1, sit * 1.5);
					G.V[o] *= 1 - min(1, sit * 5);
				}
			G.cr?.fill(0);
		}
		this.fresh = false;
		this.show(root);
	}
	// The swing of the whole piece
	waves() {
		const { N, R, n, closed, cape, pos, reach, feel } = this;
		const G = (this.gd = {});
		const L = max(...reach.slice(n - N)) || 0.3;
		const nu = (G.nu = closed ? 8 : cape ? 6 : 7);
		const nv = (G.nv = L > 0.55 * this.k ? 4 : 3);
		const m = nu * nv;
		const A = () => new Float64Array(m * 3);
		Object.assign(G, {
			L,
			H: A(),
			H0: A(),
			P: A(),
			O: A(),
			V: A(),
			D: A(),
			F: A(),
			len: new Float64Array(m),
			sum: new Float64Array(m),
			init: false,
		});
		const B = t => [
			(1 - t) ** 3 / 6,
			(3 * t ** 3 - 6 * t * t + 4) / 6,
			(-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
			t ** 3 / 6,
		];
		const along = r => {
			const K = new Map();
			const u = (r / (R - 1)) * nv;
			const i = min(nv, floor(u));
			const w = B(u - i);
			const add = (q, v) => {
				if (q === 0) return;
				if (q < 0) return add(-q, -v);
				if (q > nv) {
					const o = q - nv;
					add(nv, v * (1 + o));
					if (nv > 1) add(nv - 1, -v * o);
					return;
				}
				K.set(q - 1, (K.get(q - 1) || 0) + v);
			};
			w.forEach((v, e) => add(i - 1 + e, v));
			return K;
		};
		const round = c => {
			const K = new Map();
			const u = closed ? (c / N) * nu : (c / (N - 1)) * (nu - 1);
			const i = floor(u);
			const w = B(u - i);
			const add = (q, v) => {
				if (closed) q = (q + nu) % nu;
				else if (q < 0) {
					K.set(0, (K.get(0) || 0) + 2 * v);
					q = 1;
					v = -v;
				} else if (q > nu - 1) {
					const o = q - nu + 1;
					K.set(nu - 1, (K.get(nu - 1) || 0) + v * (1 + o));
					q = nu - 2;
					v = -v * o;
				}
				K.set(q, (K.get(q) || 0) + v);
			};
			w.forEach((v, e) => {
				if (v) add(i - 1 + e, v);
			});
			return K;
		};
		G.w = Array.from({ length: n }, (_, q) => {
			if (q < N) return null;
			const U = round(q % N);
			const W = along(floor(q / N));
			const l = [];
			for (const [c, wu] of U)
				for (const [r, wv] of W) if (abs(wu * wv) > 0.002) l.push([(r * nu + c) * 3, wu * wv]);
			for (const [o, w] of l) G.sum[o / 3] += abs(w);
			return { o: Int32Array.from(l, e => e[0]), w: Float64Array.from(l, e => e[1]) };
		});
		G.at = Array.from({ length: m }, (_, i) => {
			const c = i % nu;
			const r = floor(i / nu) + 1;
			const u = closed ? (c / nu) * N : (c / (nu - 1)) * (N - 1);
			const v = (r / nv) * (R - 1);
			const c0 = min(closed ? N - 1 : N - 2, floor(u));
			const r0 = min(R - 2, floor(v));
			const fu = u - c0;
			const fv = v - r0;
			const c1 = (c0 + 1) % N;
			return [
				[r0 * N + c0, (1 - fu) * (1 - fv)],
				[r0 * N + c1, fu * (1 - fv)],
				[(r0 + 1) * N + c0, (1 - fu) * fv],
				[(r0 + 1) * N + c1, fu * fv],
			].map(e => [e[0] * 3, e[1]]);
		});
		G.top = Array.from({ length: nu }, (_, c) => {
			const u = closed ? (c / nu) * N : (c / (nu - 1)) * (N - 1);
			const c0 = min(closed ? N - 1 : N - 2, floor(u));
			const f = u - c0;
			return [
				[c0 * 3, 1 - f],
				[((c0 + 1) % N) * 3, f],
			];
		});
		const way = j => {
			let l = 0;
			for (let i = 0; i < (closed ? N : N - 1); i++) {
				const a = pos[j * N + i];
				const b = pos[j * N + ((i + 1) % N)];
				l += len(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
			}
			return l;
		};
		const w1 = way(1);
		G.loose = Float64Array.from({ length: m }, (_, i) =>
			cape || !closed
				? 1
				: 0.25 +
					0.75 * ss(0.78, 0.98, way(min(R - 1, Math.round(((floor(i / nu) + 1) / nv) * (R - 1)))) / w1),
		);
		G.tight = G.loose.some(v => v < 0.6);
		const hv = (G.heavy = min(1, (HEAVY[this.fab] ?? 0.4) + (this.key === 'outer' ? 0.2 : cape ? 0.1 : 0)));
		const w2 = (G9 * mix(1.1, 0.5, hv)) / (L * 0.6);
		const firm =
			(WAVE.firm + 13 * feel.b) * (cape ? mix(1.5, 0.55, ss(0.25, 0.75, L)) : this.key === 'outer' ? 0.8 : 1);
		G.line = Float64Array.from({ length: m }, (_, i) => {
			const t = (floor(i / nu) + 1) / nv;
			return (firm * (1.6 - 0.8 * t)) ** 2;
		});
		G.g = G9 * mix(1.1, 0.5, hv);
		G.damp = 2 * WAVE.zeta * mix(0.55, 1.45, hv) * sqrt(w2 + (firm * 1.1) ** 2);
	}
	wave(dt, amt, below, lod) {
		const { x, v, ta, N, n, cape, sit } = this;
		const G = this.gd || (this.waves(), this.gd);
		const { nu, nv, H, H0, P, O, V, D, F, len: ln, at, top, line } = G;
		const m = nu * nv;
		const S3 = [0, 0, 0];
		const soft =
			this.fresh || !G.init
				? 1
				: 1 - exp(-dt / (WAVE.calm * mix(0.7, 1.7, G.heavy) * (1 - 0.97 * this.going)));
		const TS = (G.ts ||= new Float64Array(n * 3));
		const hangs = this.kneel * (1 - ss(0.48, 0.6, G.L / this.k));
		for (let q = N; q < n; q++) {
			const o = q * 3;
			const t = (q % N) * 3;
			const a = ta[o] - ta[t];
			const c = ta[o + 2] - ta[t + 2];
			let b = ta[o + 1] - ta[t + 1];
			if (hangs > 0) {
				const pt = this.pos[q % N];
				const pq = this.pos[q];
				const cut = len(pq[0] - pt[0], pq[1] - pt[1], pq[2] - pt[2]);
				if (cut > len(a, b, c)) b = mix(b, min(b, -sqrt(max(0, cut * cut - a * a - c * c))), hangs);
			}
			TS[o] += (a - TS[o]) * soft;
			TS[o + 1] += (b - TS[o + 1]) * soft;
			TS[o + 2] += (c - TS[o + 2]) * soft;
		}
		const home = o => {
			const t = o % (N * 3);
			S3[0] = ta[t] + TS[o];
			S3[1] = ta[t + 1] + TS[o + 1];
			S3[2] = ta[t + 2] + TS[o + 2];
			const under = 0.012 - S3[1];
			if (under > 0) {
				const dn = this.dn;
				const l = len(dn[o], dn[o + 2]) || 1;
				S3[0] += (dn[o] / l) * under * 0.85;
				S3[2] += (dn[o + 2] / l) * under * 0.85;
				S3[1] = 0.012;
			}
			return S3;
		};
		H0.set(H);
		for (let i = 0; i < m; i++) {
			let a = 0;
			let b = 0;
			let c = 0;
			for (const [o, w] of at[i]) {
				const h = home(o);
				a += h[0] * w;
				b += h[1] * w;
				c += h[2] * w;
			}
			H[i * 3] = a;
			H[i * 3 + 1] = b;
			H[i * 3 + 2] = c;
		}
		const A = top.map(l => {
			const p = [0, 0, 0];
			for (const [o, w] of l) for (let e = 0; e < 3; e++) p[e] += ta[o + e] * w;
			return p;
		});
		for (let i = 0; i < m; i++) {
			const u = i < nu ? A[i] : null;
			const o = i * 3;
			const p = o - nu * 3;
			ln[i] =
				len(H[o] - (u ? u[0] : H[p]), H[o + 1] - (u ? u[1] : H[p + 1]), H[o + 2] - (u ? u[2] : H[p + 2])) ||
				1e-3;
		}
		if (this.fresh || !G.init) {
			H0.set(H);
			P.set(H);
			V.fill(0);
			G.init = true;
		}
		G.up = sit > 0.3 ? 1 : (G.up || 0) * exp(-dt / 0.5);
		const up = cape ? 0 : G.up * 260 * (1 - min(1, sit * 2));
		const ns = min(5, max(1, ceil(dt * 80 - 0.01)));
		const h = dt / ns;
		const DV = this.dv;
		const spin = this.yaw || 0;
		const dw = cl(spin - (G.wy ?? spin), -100 * dt, 100 * dt);
		const most = WAVE.jolt * dt;
		const dl = len(DV[0], DV[1], DV[2]);
		const kd = dl > most ? most / dl : 1;
		const c1 = (G.damp + up * 0.11) * h;
		const swing = mix(1.45, 0.6, G.heavy);
		const air = WAVE.air * mix(1.9, 0.55, G.heavy) * h;
		G.wy = (G.wy ?? spin) + dw;
		const om = cl(G.wy, -6.5, 6.5);
		const fling = om * om * 0.7 * swing * h;
		/* a spin flares it out */ {
			let fast = 0;
			for (let e = N * 3; e < n * 3; e++) {
				const d = abs(this.tb[e] - this.pb[e]);
				if (d > fast) fast = d;
			}
			this.quiet = fast / dt < 0.25;
		}
		for (let i = 0; i < m; i++) {
			const o = i * 3;
			const r = (floor(i / nu) + 1) / nv;
			V[o] -= (DV[0] * kd + dw * P[o + 2]) * swing;
			V[o + 1] -= DV[1] * kd * swing;
			V[o + 2] -= (DV[2] * kd - dw * P[o]) * swing;
		}
		let SH = null;
		if (/^panel/.test(this.key) && nu > 1) {
			const x0 = A[nu - 1][0] - A[0][0];
			const z0 = A[nu - 1][2] - A[0][2];
			const l = len(x0, z0);
			if (l > 0.005) SH = [x0 / l, z0 / l];
		}
		for (let s = 0; s < ns; s++) {
			const f = (s + 1) / ns;
			for (let i = 0; i < m; i++) {
				const o = i * 3;
				const hx = mix(H0[o], H[o], f);
				const hy = mix(H0[o + 1], H[o + 1], f);
				const hz = mix(H0[o + 2], H[o + 2], f);
				const u = i < nu ? A[i] : null;
				const p = o - nu * 3;
				const ex = (H[o] - (u ? u[0] : H[p])) / ln[i];
				const ey = (H[o + 1] - (u ? u[1] : H[p + 1])) / ln[i];
				const ez = (H[o + 2] - (u ? u[2] : H[p + 2])) / ln[i];
				const w = line[i] * (1.7 - 0.7 * amt) + up;
				const iz = 1 / (1 + c1 + air + w * h * h);
				O[o] = P[o];
				O[o + 1] = P[o + 1];
				O[o + 2] = P[o + 2];
				const off = ss(0.03, 0.13, len(P[o] - hx, P[o + 1] - hy, P[o + 2] - hz));
				const g = -G.g * ey * (1 - off);
				const gy = -G.g * off;
				let vx =
					(V[o] +
						((H[o] - H0[o]) / dt) * c1 -
						(this.vr[0] + om * P[o + 2]) * air +
						P[o] * fling +
						((hx - P[o]) * w * (1 - off * 0.7) + g * ex) * h) *
					iz;
				let vy =
					(V[o + 1] +
						((H[o + 1] - H0[o + 1]) / dt) * c1 -
						this.vr[1] * air +
						((hy - P[o + 1]) * w * (1 - off * 0.7) + g * ey + gy) * h) *
					iz;
				let vz =
					(V[o + 2] +
						((H[o + 2] - H0[o + 2]) / dt) * c1 -
						(this.vr[2] - om * P[o]) * air +
						P[o + 2] * fling +
						((hz - P[o + 2]) * w * (1 - off * 0.7) + g * ez) * h) *
					iz;
				const sp = len(vx, vy, vz);
				if (sp > 5) {
					vx *= 5 / sp;
					vy *= 5 / sp;
					vz *= 5 / sp;
				}
				if (SH) {
					const r = (floor(i / nu) + 1) / nv;
					const k = 1 - exp(-mix(SIDEHOLD[0], SIDEHOLD[1], r) * h);
					const d = ((P[o] - hx) * SH[0] + (P[o + 2] - hz) * SH[1]) * k;
					const s = (vx * SH[0] + vz * SH[1]) * k;
					P[o] -= d * SH[0];
					P[o + 2] -= d * SH[1];
					vx -= s * SH[0];
					vz -= s * SH[1];
				}
				P[o] += vx * h;
				P[o + 1] += vy * h;
				P[o + 2] += vz * h;
			}
			const b0 = 22 * h;
			const b = b0 / (1 + b0);
			const tie = 1 - exp(-WAVE.tie * 0.15 * h);
			const drag = (1 - exp(-WAVE.tie * h)) * 0.5;
			for (let e = 0; e < m * 3; e++) D[e] = P[e] - mix(H0[e], H[e], f);
			for (let i = 0; i < m - nu; i++)
				for (let e = 0; e < 3; e++) {
					const o = i * 3 + e;
					const q = o + nu * 3;
					const a = i >= nu ? D[o - nu * 3] : 0;
					const c = (a + D[q] - 2 * D[o]) * b;
					P[o] += c * 0.5;
					P[q] -= c * 0.25;
					if (i >= nu) P[o - nu * 3] -= c * 0.25;
				}
			for (let i = 0; i < m; i++) {
				const c = i % nu;
				if (!this.closed && c === nu - 1) continue;
				if (this.split && cape && c === floor((nu - 1) / 2)) {
				}
				const j = i - c + ((c + 1) % nu);
				const p = i * 3;
				const q = j * 3;
				const X = D[p] - D[q];
				const Y = D[p + 1] - D[q + 1];
				const Z = D[p + 2] - D[q + 2];
				const l = len(X, Y, Z);
				const hi = 0.01 + (0.1 * G.L * (floor(i / nu) + 1)) / nv;
				const w = max(tie, l > hi ? ((l - hi) / l) * 0.6 : 0) * 0.5;
				P[p] -= X * w;
				P[p + 1] -= Y * w;
				P[p + 2] -= Z * w;
				P[q] += X * w;
				P[q + 1] += Y * w;
				P[q + 2] += Z * w;
				for (let e = 0; e < 3; e++) {
					const d = (P[p + e] - O[p + e] - P[q + e] + O[q + e]) * drag;
					P[p + e] -= d;
					P[q + e] += d;
				}
			}
			for (let i = 0; i < m; i++) {
				const o = i * 3;
				const r = (floor(i / nu) + 1) / nv;
				let a = 0;
				let b = 0;
				let c = 0;
				for (const [q, w] of at[i]) {
					a += this.dn[q] * w;
					b += this.dn[q + 1] * w;
					c += this.dn[q + 2] * w;
				}
				const l = len(a, b, c) || 1;
				a /= l;
				b /= l;
				c /= l;
				const d =
					(P[o] - mix(H0[o], H[o], f)) * a +
					(P[o + 1] - mix(H0[o + 1], H[o + 1], f)) * b +
					(P[o + 2] - mix(H0[o + 2], H[o + 2], f)) * c;
				const lim = (0.01 + 0.2 * G.L * r * r) * (cape ? 1.4 : 1);
				if (d >= -lim * 0.5) continue;
				const to = -lim * (1 - 0.5 * exp(-(-d - lim * 0.5) / (lim * 0.5)));
				const k = to - d;
				P[o] += a * k;
				P[o + 1] += b * k;
				P[o + 2] += c * k;
			}
			if (!cape)
				for (let i = 0; i < m; i++) {
					const o = i * 3;
					const r = (floor(i / nu) + 1) / nv;
					const hx = mix(H0[o], H[o], f);
					const hy = mix(H0[o + 1], H[o + 1], f);
					const hz = mix(H0[o + 2], H[o + 2], f);
					const hi = mix(0.07, 0.16, ss(0.3, 0.6, G.L)) * G.L * r;
					const wide = mix(0.3, 0.42, ss(0.3, 0.6, G.L)) * G.L * r;
					const y = P[o + 1] - hy;
					const a = P[o] - hx;
					const c = P[o + 2] - hz;
					const l = sqrt(a * a + c * c);
					if (y > hi * 0.5) P[o + 1] = hy + hi * (1 - 0.5 * exp(-(y - hi * 0.5) / (hi * 0.5)));
					if (l > wide * 0.5) {
						const k = (wide * (1 - 0.5 * exp(-(l - wide * 0.5) / (wide * 0.5)))) / l;
						P[o] = hx + a * k;
						P[o + 2] = hz + c * k;
					}
				}
			for (let i = 0; i < m; i++) {
				const o = i * 3;
				const u = i < nu ? A[i] : null;
				const p = o - nu * 3;
				const a = u ? u[0] : P[p];
				const c = u ? u[1] : P[p + 1];
				const d = u ? u[2] : P[p + 2];
				const X = P[o] - a;
				const Y = P[o + 1] - c;
				const Z = P[o + 2] - d;
				const k = ln[i] / (len(X, Y, Z) || 1e-6);
				F[o] = a + X * k - P[o];
				F[o + 1] = c + Y * k - P[o + 1];
				F[o + 2] = d + Z * k - P[o + 2];
				P[o] += F[o];
				P[o + 1] += F[o + 1];
				P[o + 2] += F[o + 2];
			}
			for (let e = 0; e < m * 3; e++) {
				V[e] = (P[e] - O[e] - (e + nu * 3 < m * 3 ? F[e + nu * 3] * 0.85 : 0)) / h;
				if (!(abs(V[e]) < 1e4)) {
					V[e] = 0;
					P[e] = H[e];
				}
			}
		}
		for (let e = 0; e < m * 3; e++) D[e] = (P[e] - H[e]) * G.loose[floor(e / 3)] * (1 - 0.85 * this.going);
		for (let q = 0; q < N * 3; q++) x[q] = ta[q];
		for (let q = N; q < n; q++) {
			const o = q * 3;
			const W = G.w[q];
			const p = home(o);
			let X = p[0];
			let Y = p[1];
			let Z = p[2];
			for (let e = 0; e < W.o.length; e++) {
				const c = W.o[e];
				const w = W.w[e];
				X += D[c] * w;
				Y += D[c + 1] * w;
				Z += D[c + 2] * w;
			}
			x[o] = X;
			x[o + 1] = Y;
			x[o + 2] = Z;
		}
		/* laid on the body, and the guides are told */ const y = (G.y ||= new Float32Array(n * 3));
		const CR = (G.cr ||= new Float32Array(n * 3));
		y.set(x);
		const push = (G.push ||= new Float32Array(n * 3));
		const keep = this.fresh || cape ? 0 : exp(-dt / WAVE.let);
		for (let e = N * 3; e < n * 3; e++) {
			push[e] *= keep;
			x[e] += CR[e] * keep;
		}
		for (
			let i = 0, k = G.tight ? (lod < 1 ? 4 : 7) : lod < 1 ? 1 : cape && this.raised > 0.5 ? 4 : 2;
			i < k;
			i++
		) {
			this.solve();
			this.self();
			for (let e = N * 3; e < n * 3; e++) push[e] -= x[e];
			this.collide(1, 0, below, true);
			if (cape) {
				const R2 = (G.arm ||= new Float32Array(n * 3));
				if (!i) for (let e = 0; e < R2.length; e++) R2[e] *= keep;
				for (let e = N * 3; e < n * 3; e++) R2[e] -= x[e];
				this.arms();
				for (let e = N * 3; e < n * 3; e++) R2[e] += x[e];
				this.slope();
				if (this.bags) this.press(1);
			}
			for (let e = N * 3; e < n * 3; e++) push[e] += x[e];
		}
		F.fill(0);
		for (let q = N; q < n; q++) {
			const o = q * 3;
			const W = G.w[q];
			const a = push[o];
			const b = push[o + 1];
			const c = push[o + 2];
			if (abs(a) + abs(b) + abs(c) < 1e-4 || a * this.dn[o] + b * this.dn[o + 1] + c * this.dn[o + 2] <= 0)
				continue;
			for (let e = 0; e < W.o.length; e++) {
				const p = W.o[e];
				const w = abs(W.w[e]);
				F[p] += a * w;
				F[p + 1] += b * w;
				F[p + 2] += c * w;
			}
		}
		for (let i = 0; i < m; i++) {
			const o = i * 3;
			const k = (WAVE.give * (cape ? 0.35 : mix(0.1, 1, ss(0.3, 0.55, G.L)))) / (G.sum[i] || 1);
			for (let e = o; e < o + 3; e++) {
				const d = F[e] * k;
				P[e] += d;
				if (V[e] * d < 0) V[e] *= 1 - min(1, abs(d) / 0.004) * 0.5;
			}
		}
		for (let e = N * 3; e < n * 3; e++) CR[e] = x[e] - y[e];
		if (cape) {
			let any = false;
			for (let q = N * 2; q < n; q++) {
				const o = q * 3;
				const u = o - N * 3;
				const w =
					ss(
						0.012,
						0.06,
						max(
							len(G.arm[u], G.arm[u + 1], G.arm[u + 2]),
							len(CR[u], CR[u + 1], CR[u + 2]) * ss(0.45, 0.75, abs(this.dn[u])),
						),
					) * 0.96;
				if (w <= 0) continue;
				any = true;
				const a = x[o] - x[u];
				const b = x[o + 1] - x[u + 1];
				const c = x[o + 2] - x[u + 2];
				const l = len(a, b, c) || 1e-6;
				const X = (a / l) * (1 - w);
				const Y = (b / l) * (1 - w) - w;
				const Z = (c / l) * (1 - w);
				const k = l / (len(X, Y, Z) || 1);
				x[o] = x[u] + X * k;
				x[o + 1] = x[u + 1] + Y * k;
				x[o + 2] = x[u + 2] + Z * k;
			}
			if (any) {
				this.solve();
				this.collide(1, 0, null, true);
				this.arms();
			}
		}
		v.fill(0);
	}

	solve(ease = 1.03) {
		if (this.split) this.zip();
		const { links: L, x, N, n, reach } = this;
		const base = this.give;
		const more = this.cape ? 0 : this.apart();
		const T2 = more && this.tight;
		const sc = (this.slit ??= this.slitAt());
		/* across a slit there is no cloth to stretch */ for (let i = 0; i < L.length; i += 4) {
			const a = L[i] * 3;
			const b = L[i + 1] * 3;
			const r = L[i + 2];
			const t = L[i + 3];
			const give =
				sc >= 0 && L[i + 3] === 3 && L[i] % N === sc
					? base * 0.6
					: T2
						? max(base, more * T2[floor(L[i + 1] / N)])
						: base;
			let dx = x[b] - x[a];
			let dy = x[b + 1] - x[a + 1];
			let dz = x[b + 2] - x[a + 2];
			const l = len(dx, dy, dz) || 1e-6;
			const hi = t === 0 ? r * ease : t === 3 ? r * (ease + give) : t === 1 ? r * (1.08 + give) : 9;
			const lo = t === 0 ? r * mix(0.82, 0.45, this.lap) : t === 3 ? r * 0.82 : t === 1 ? r * 0.7 : r * 0.62;
			let k = l > hi ? (l - hi) / l : l < lo ? ((l - lo) / l) * (t === 2 ? 0.3 : 0.6) : 0;
			if (!k) continue;
			const pin = L[i] < N ? 0 : L[i + 1] < N ? 1 : 0.5;
			const ka = k * pin;
			const kb = k * (1 - pin);
			x[a] += dx * ka;
			x[a + 1] += dy * ka;
			x[a + 2] += dz * ka;
			x[b] -= dx * kb;
			x[b + 1] -= dy * kb;
			x[b + 2] -= dz * kb;
		}
		for (let q = N; q < n; q++) {
			const o = q * 3;
			const t = (q % N) * 3;
			const dx = x[o] - x[t];
			const dy = x[o + 1] - x[t + 1];
			const dz = x[o + 2] - x[t + 2];
			const l = len(dx, dy, dz);
			const m = reach[q] * ease;
			if (l > m) {
				const s = m / l;
				x[o] = x[t] + dx * s;
				x[o + 1] = x[t + 1] + dy * s;
				x[o + 2] = x[t + 2] + dz * s;
			}
		}
		if (!this.cape && this.key !== 'outer') this.slide();
		if (ease > 1.05 && this.last) this.over(this.last);
	} // the last pulls of a frame would draw a sheet back into the one below

	zip() {
		const { split, x, pos, N, R } = this;
		for (let j = split.row; j < R; j++) {
			const a = j * N + split.col - 1;
			const b = a + 1;
			const A = a * 3;
			const B2 = b * 3;
			const dx = x[B2] - x[A];
			const dy = x[B2 + 1] - x[A + 1];
			const dz = x[B2 + 2] - x[A + 2];
			const l = len(dx, dy, dz) || 1e-6;
			const r =
				len(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1], pos[a][2] - pos[b][2]) *
				(1 - 1.15 * (split.gap || 0));
			if (l <= r) continue;
			const k = ((l - r) / l) * 0.4;
			x[A] += dx * k;
			x[A + 1] += dy * k;
			x[A + 2] += dz * k;
			x[B2] -= dx * k;
			x[B2 + 1] -= dy * k;
			x[B2 + 2] -= dz * k;
		}
	}

	apart() {
		const T = (this.knees ||= this.caps.filter(c => c.leg && c.upper));
		if (T.length < 2 || !T[0].g || !T[1].g) return 0;
		const at = i => T[0].g[i] + T[0].g[3 + i] - T[1].g[i] - T[1].g[3 + i];
		const rest = i => T[0].j[i] + T[0].e[i] - T[0].a[i] - T[1].j[i] - T[1].e[i] + T[1].a[i];
		const more = len(at(0), at(2)) - len(rest(0), rest(2));
		return more <= 0 ? 0 : min(0.45, (more * 2) / (this.girth ||= this.round()));
	}
	// Between which two columns the skirt is slit, -1 if it is not
	slitAt() {
		const p = this.cape ? null : this.av.list.find(q => q.key === this.key && typeof q.slit === 'number');
		return p ? floor((((((p.slit - this.turn.a0) / TAU) % 1) + 1) % 1) * this.N) : -1;
	}

	round() {
		const { pos, N, R, closed, caps } = this;
		const c = caps.find(c => c.leg && c.upper);
		const k = c.j[1] - c.L;
		const way = j => {
			let l = 0;
			for (let i = 0; i < (closed ? N : N - 1); i++) {
				const a = pos[j * N + i];
				const b = pos[j * N + ((i + 1) % N)];
				l += len(a[0] - b[0], a[2] - b[2]);
			}
			return l;
		};
		let row = 1;
		for (let j = 1; j < R; j++) if (abs(pos[j * N][1] - k) < abs(pos[row * N][1] - k)) row = j;
		const l = way(row) || 1;
		this.tight = Float32Array.from({ length: R }, (_, j) => 1 - ss(1.1, 1.45, way(j) / l));
		return l;
	}
	// The front of a skirt stays down
	slide() {
		const { x, N, n, k } = this;
		if (!this.along) {
			const T = this.caps.filter(c => c.leg && c.upper);
			const m = [[], [], []];
			const hem = T.length
				? (T[0].j[1] - min(...this.pos.slice(n - N).map(p => (p[2] > 0 ? p[1] : 9)))) / T[0].L
				: 9;
			for (let q = N; q < n && hem < 0.82; q++) {
				const p = this.pos[q];
				if (p[2] <= 0) continue;
				T.forEach((c, i) => {
					const s = c.j[0] < 0 ? -1 : 1;
					const dx = (p[0] - c.j[0]) * s;
					const dz = p[2] - c.j[2];
					const t = c.j[1] - p[1];
					const w = ss(0.2, 0.7, dz / (len(dx, dz) || 1)) * ss(-0.075 * k, -0.035 * k, dx);
					if (w > 0.02 && t > 0.03 * k) m[i].push([q, t, w, dz]);
				});
				const t = T.length ? T[0].j[1] - p[1] : 0;
				const w = 1 - ss(0.02 * k, 0.055 * k, abs(p[0]));
				if (w > 0.02 && t > 0.03 * k) m[2].push([q, t, w, p[2] - (T.length ? T[0].j[2] : 0)]);
			}
			this.along = { T, m };
		}
		const { T, m } = this.along;
		if (T.length < 2 || !T[0].g || !T[1].g || !m[0].length) return;
		const high = max(...T.map(c => c.g[4] / (c.g[7] || 1)));
		const free = ss(-0.17, 0, high);
		if (free >= 1) return;
		/* in a high kick the front goes up with the leg */ const D = (this.lay ||= [
			[0, -1, 0, 0, 0, 0],
			[0, -1, 0, 0, 0, 0],
			[0, -1, 0, 0, 0, 0],
		]);
		T.forEach((c, i) => {
			const g = c.g;
			const d = D[i];
			const y = g[4];
			const z = y < 0 ? max(0, g[5]) : max(1e-4, g[5]);
			const l = len(z, y) || 1;
			d[0] = 0;
			d[1] = y / l;
			d[2] = z / l;
			d[3] = g[0];
			d[4] = g[1];
			d[5] = g[2];
		});
		{
			const a = D[0];
			const b = D[1];
			const d = D[2];
			const w = ss(-0.35, 0.35, b[1] - a[1]);
			const y = mix(b[1], a[1], w);
			const z = mix(b[2], a[2], w);
			const l = len(y, z) || 1;
			d[1] = y / l;
			d[2] = z / l;
			for (let i = 3; i < 6; i++) d[i] = (a[i] + b[i]) / 2;
		}
		for (let i = 0; i < 3; i++) {
			const d = D[i];
			for (const [q, t0, w, r0] of m[i]) {
				const o = q * 3;
				const slack = ((i < 2 ? 0.02 : 0.05) + (1 - w * (1 - free)) * 0.25) * k;
				const Y = x[o + 1] - d[4];
				const Z = x[o + 2] - d[5];
				const f = t0 - slack - Y * d[1] - Z * d[2];
				const h = Y * d[2] - Z * d[1] - r0 - slack;
				if (f > 0) {
					x[o + 1] += d[1] * f;
					x[o + 2] += d[2] * f;
				}
				if (h > 0) {
					x[o + 1] -= d[2] * h;
					x[o + 2] += d[1] * h;
				}
			}
		}
	}
	// Push one place out of the limbs and the trunk
	out(p, d0, d1, d2, q, id = q) {
		let X = p[0];
		let Y = p[1];
		let Z = p[2];
		let hit = false;
		const T = this.trunk;
		const D = this.tent;
		const SL = this.slack;
		const cal = this.cutting;
		const wide = this.caps.length + 1;
		let at = id * wide - 1;
		this.on = null;
		for (const c of this.caps) {
			at++;
			const g = c.g;
			const ax = g[0];
			const ay = g[1];
			const az = g[2];
			const ex = g[3];
			const ey = g[4];
			const ez = g[5];
			const ll = g[6];
			const L = g[7];
			const far = c.top + D;
			const tt = ((X - ax) * ex + (Y - ay) * ey + (Z - az) * ez) / ll;
			const t = cl(tt);
			const over = abs(tt - t) * L;
			if (over > far) continue;
			const px = X - ax - ex * tt;
			const py = Y - ay - ey * tt;
			const pz = Z - az - ez * tt;
			const pp = px * px + py * py + pz * pz;
			if (pp > far * far) continue;
			const co = (d0 * ex + d1 * ey + d2 * ez) / L;
			let ux = d0 - (ex * co) / L;
			let uy = d1 - (ey * co) / L;
			let uz = d2 - (ez * co) / L;
			const ul = len(ux, uy, uz) || 1e-6;
			ux /= ul;
			uy /= ul;
			uz /= ul;
			const al = px * ux + py * uy + pz * uz;
			if (al >= c.top) continue;
			const b2 = max(0, pp - al * al);
			const be = sqrt(b2);
			const F = c.F;
			const k = sqrt(max(1e-6, c.top * c.top * 0.7 - b2));
			const hx = ux * k + px - al * ux;
			const hy = uy * k + py - al * uy;
			const hz = uz * k + pz - al * uz;
			const R =
				this.reachOf(c, t, atan2(hx * F[0] + hy * F[1] + hz * F[2], hx * F[6] + hy * F[7] + hz * F[8])) +
				c.room[q];
			const cut = R * R - over * over;
			const Re = cut > 0 ? sqrt(cut) : 0;
			const side = (Re > be ? sqrt(Re * Re - b2) : 0) - al;
			if (side <= 0) continue;
			let need = ul > 0.05 ? side / ul : 9;
			if (abs(co) > 0.05) need = min(need, ((co > 0 ? 1 - tt : tt) * L + sqrt(max(0, R * R - pp))) / abs(co));
			if (need <= 0) continue; // out through the side or past the end, whichever comes first
			const w =
				(this.cape ? 1 - ss(1.25, 2.3, need / R) : max(0.1, 1 - ss(1.25, 2.3, need / R))) *
				(Re > be ? 1 : 1 - ss(0, D, be - Re)) *
				(over > R ? 1 - ss(0, D, over - R) : 1);
			const h = cal
				? 1
				: (c.upper ? mix(this.cape ? ss(-0.05, 0.28, tt) : ss(-0.2, 0.25, tt), 1, this.raised) : 1) *
					(c.foot && this.low ? 1 - ss(0.22 * this.k, 0.45 * this.k, min(ay, ay + ey)) : 1);
			if (w * h <= 0) continue;
			need *= this.cape ? w * h : w;
			if (cal) {
				SL[at] = c.arm ? 0 : this.low && !c.upper ? min(need, 0.015 * this.k) : need;
				continue;
			}
			need = min((need - SL[at]) * (this.cape ? 1 : h), this.most ?? 9);
			if (need <= 0) continue;
			X += d0 * need;
			Y += d1 * need;
			Z += d2 * need;
			hit = need > 5e-4 || hit;
			this.on = c;
			this.onT = t;
			this.nx = d0;
			this.ny = d1;
			this.nz = d2;
		}
		// the trunk, in the hips' or the chest's own space
		const F = Y > T.split ? T.cm : T.hm;
		const j = Y > T.split ? T.cj : T.hj;
		if (F) {
			const px = X - F[9];
			const py = Y - F[10];
			const pz = Z - F[11];
			const lx = F[0] * px + F[1] * py + F[2] * pz + j[0];
			const ly = F[3] * px + F[4] * py + F[5] * pz + j[1];
			const lz = F[6] * px + F[7] * py + F[8] * pz + j[2];
			if (ly > T.y0 && ly < T.y1) {
				const z = lz - T.mid(ly);
				const r = len(lx, z);
				const a = ((((atan2(lx, z) / TAU) % 1) + 1) % 1) * T.NA;
				const i = floor(a);
				const h = ((ly - T.y0) / (T.y1 - T.y0)) * (T.rows - 1);
				const e = min(T.rows - 2, floor(h));
				const G = (R2, c) => T.T[R2 * T.NA + (c % T.NA)];
				const w =
					mix(mix(G(e, i), G(e, i + 1), a - i), mix(G(e + 1, i), G(e + 1, i + 1), a - i), h - e) *
					(ly < T.y0 + 0.06 ? ss(T.y0, T.y0 + 0.06, ly) : 1);
				const cut = id * wide + wide - 1;
				if (this.cape) {
					let ux = F[0] * d0 + F[1] * d1 + F[2] * d2;
					let uz = F[6] * d0 + F[7] * d1 + F[8] * d2;
					const ul = sqrt(ux * ux + uz * uz);
					if (ul > 0.2) {
						ux /= ul;
						uz /= ul;
						const al = lx * ux + z * uz;
						const sx = lx - al * ux;
						const sz = z - al * uz;
						const be = sqrt(sx * sx + sz * sz);
						const at2 = q2 => {
							const g = ((((q2 / TAU) % 1) + 1) % 1) * T.NA;
							const k2 = floor(g);
							return mix(
								mix(G(e, k2), G(e, k2 + 1), g - k2),
								mix(G(e + 1, k2), G(e + 1, k2 + 1), g - k2),
								h - e,
							);
						};
						const R0 = at2(atan2(ux, uz));
						const R =
							at2(
								atan2(
									ux * sqrt(max(1e-6, R0 * R0 - be * be)) + sx,
									uz * sqrt(max(1e-6, R0 * R0 - be * be)) + sz,
								),
							) +
							GAP +
							0.004;
						let need = R > be ? sqrt(R * R - be * be) - al : 0;
						if (cal) SL[cut] = max(0, need);
						else {
							need -= SL[cut];
							if (need > 0) {
								need *= 1 - ss(0.3, 0.45, need);
								const ox = ux * need;
								const oz = uz * need;
								X += F[0] * ox + F[6] * oz;
								Y += F[1] * ox + F[7] * oz;
								Z += F[2] * ox + F[8] * oz;
								hit = true;
							}
						}
					}
				} else if (cal) SL[cut] = w && r > 1e-4 ? max(0, w + GAP + 0.003 - r) : 0;
				else if (w && r < w + GAP + 0.003 - SL[cut] && r > 1e-4) {
					const k = (w + GAP + 0.003 - SL[cut] - r) / r;
					const ox = lx * k;
					const oz = z * k;
					X += F[0] * ox + F[6] * oz;
					Y += F[1] * ox + F[7] * oz;
					Z += F[2] * ox + F[8] * oz;
					hit = true;
				}
			}
		}
		if (cal) return false;
		if (Y < 0.004) {
			Y = 0.004;
			hit = true;
		}
		p[0] = X;
		p[1] = Y;
		p[2] = Z;
		return hit;
	}

	self() {
		const { x, N, R, pos, closed } = this;
		if (this.cape) return;
		if (!this.twins) {
			const l = [];
			for (let j = 1; j < R; j++) {
				for (let i = 0; i < N; i++) {
					const a = j * N + i;
					const p = pos[a];
					if (p[2] < 0.02) continue;
					let best = 0.06;
					let q = -1;
					for (let k = 0; k < N; k++) {
						const b = j * N + k;
						const d = abs(pos[b][0] - p[0]);
						if (pos[b][2] < -0.02 && d < best) {
							best = d;
							q = b;
						}
					}
					if (q >= 0) l.push([a, q, 0]);
				}
				if (!closed) {
					const a = j * N;
					const b = a + N - 1;
					const L = pos[a][0] > pos[b][0] ? [a, b] : [b, a];
					l.push([...L, 1]);
				}
			}
			this.twins = l;
		}
		const W = this.src[0].m;
		for (const [a, b, side] of this.twins) {
			const A = a * 3;
			const B2 = b * 3;
			const c = side ? 0 : 6;
			const ux = W[c];
			const uy = W[c + 1];
			const uz = W[c + 2];
			const d = (x[A] - x[B2]) * ux + (x[A + 1] - x[B2 + 1]) * uy + (x[A + 2] - x[B2 + 2]) * uz;
			const g = side ? -0.05 * this.k : 0.014;
			if (d >= g) continue;
			const k = min(g - d, 0.03) * 0.5;
			x[A] += ux * k;
			x[A + 1] += uy * k;
			x[A + 2] += uz * k;
			x[B2] -= ux * k;
			x[B2 + 1] -= uy * k;
			x[B2 + 2] -= uz * k;
		}
	}
	// An arm is thinner than the grid is wide and would slip between its points
	arms() {
		const { x, N, R, closed, dn } = this;
		const W = closed ? N : N - 1;
		let hit = false;
		const free = this.freed();
		for (const c of this.caps) {
			if (!c.arm || !c.g) continue;
			const g = c.g;
			const off = free[/(^|_)L_/.test(c.b.name) ? 0 : 1] * 0.3;
			if (off > 0.29) continue;
			c.fat ||= Array.from({ length: c.H2 }, (_, h) => {
				let v = 0;
				for (let k = 0; k < c.D2; k++) v += c.T[h * c.D2 + k];
				return v / c.D2;
			});
			for (const t of (c.spots ||= /Hand/.test(c.b.name)
				? [0.35, 0.9]
				: /Lower/.test(c.b.name)
					? [0.2, 0.5, 0.8, 1]
					: [0.45, 0.7, 0.9, 1])) {
				const px = g[0] + g[3] * t;
				const py = g[1] + g[4] * t;
				const pz = g[2] + g[5] * t;
				const rr = c.fat[round(t * (c.H2 - 1))] + GAP + 0.004;
				let bu = 0;
				let bv = 0;
				let bq = -1;
				let bp = 0;
				let bx = 0;
				let by = 0;
				let bz = 0;
				let best = 0.3;
				for (let j = 1; j < R; j++)
					for (let i = 0; i < W; i++) {
						if (this.split && i === this.split.col - 1 && j >= this.split.row) continue;
						const a = ((j - 1) * N + i) * 3;
						const b = ((j - 1) * N + ((i + 1) % N)) * 3;
						const d = a + N * 3;
						const e = b + N * 3;
						const cx = (x[a] + x[b] + x[d] + x[e]) / 4;
						const cy = (x[a + 1] + x[b + 1] + x[d + 1] + x[e + 1]) / 4;
						const cz = (x[a + 2] + x[b + 2] + x[d + 2] + x[e + 2]) / 4;
						const qx = px - cx;
						const qy = py - cy;
						const qz = pz - cz;
						if (qx * qx + qy * qy + qz * qz > 0.16) continue;
						const ux = (x[b] + x[e] - x[a] - x[d]) / 2;
						const uy = (x[b + 1] + x[e + 1] - x[a + 1] - x[d + 1]) / 2;
						const uz = (x[b + 2] + x[e + 2] - x[a + 2] - x[d + 2]) / 2;
						const vx = (x[d] + x[e] - x[a] - x[b]) / 2;
						const vy = (x[d + 1] + x[e + 1] - x[a + 1] - x[b + 1]) / 2;
						const vz = (x[d + 2] + x[e + 2] - x[a + 2] - x[b + 2]) / 2;
						let nx = uy * vz - uz * vy;
						let ny = uz * vx - ux * vz;
						let nz = ux * vy - uy * vx;
						let l = len(nx, ny, nz);
						if (l < 1e-6) continue;
						const fx = dn[a] + dn[e];
						const fy = dn[a + 1] + dn[e + 1];
						const fz = dn[a + 2] + dn[e + 2];
						if (nx * fx + ny * fy + nz * fz < 0) l = -l;
						nx /= l;
						ny /= l;
						nz /= l;
						const uu = ux * ux + uy * uy + uz * uz;
						const vv = vx * vx + vy * vy + vz * vz;
						const uv = ux * vx + uy * vy + uz * vz;
						const qu = qx * ux + qy * uy + qz * uz;
						const qv = qx * vx + qy * vy + qz * vz;
						const det = uu * vv - uv * uv;
						if (det < 1e-10) continue;
						const u = 0.5 + (qu * vv - qv * uv) / det;
						const v = 0.5 + (qv * uu - qu * uv) / det;
						if (u < -0.04 || u > 1.04 || v < -0.04 || v > 1.04) continue;
						const s = qx * nx + qy * ny + qz * nz;
						if (abs(s) < best) {
							best = abs(s);
							bu = cl(u);
							bv = cl(v);
							bq = (j - 1) * N + i;
							bp = s + rr - off;
							bx = nx;
							by = ny;
							bz = nz;
						}
					}
				if (bq < 0 || bp <= 0) continue;
				hit = true;
				const i = bq % N;
				const k = [bq, bq - i + ((i + 1) % N), bq + N, bq - i + N + ((i + 1) % N)];
				const w = [(1 - bu) * (1 - bv), bu * (1 - bv), (1 - bu) * bv, bu * bv];
				let ss2 = 0;
				for (let e = 0; e < 4; e++) if (k[e] >= N) ss2 += w[e] * w[e];
				if (ss2 < 0.02) continue;
				const p = min(bp, 0.16) / ss2;
				for (let e = 0; e < 4; e++) {
					if (k[e] < N) continue;
					const o = k[e] * 3;
					const f = min(p * w[e], bp * 1.5);
					const roof = max(x[(k[e] % N) * 3 + 1] + 0.015, py + rr);
					x[o] += bx * f;
					x[o + 1] = by > 0 ? max(x[o + 1], min(roof, x[o + 1] + by * f)) : x[o + 1] + by * f;
					x[o + 2] += bz * f;
					const up = k[e] - N;
					if (e < 2 && up >= N) {
						const h = up * 3;
						x[h] += bx * f * 0.35;
						if (by < 0 || x[h + 1] < roof) x[h + 1] = min(max(x[h + 1], roof), x[h + 1] + by * f * 0.35);
						x[h + 2] += bz * f * 0.35;
					}
				}
			}
		}
		return hit;
	}
	// Seated, the cloth is put back to where it was cut, and that can be inside a knee or a thigh
	brief() {
		if (this.short !== undefined) return this.short;
		const u = this.caps.find(c => c.leg && c.upper);
		const { pos, reach, N, n } = this;
		let far = 0;
		if (u)
			for (let q = n - N; q < n; q++)
				if (pos[q][2] > 0.02) far = max(far, (reach[q] + u.j[1] - pos[q % N][1]) / u.L);
		this.far = far;
		return (this.short = !!u && far < 1.25);
	}

	tilted() {
		let t = 0;
		let m = 0;
		for (const c of this.caps)
			if (c.leg && c.upper) {
				t += (c.E[1] - c.A[1]) / c.L;
				m++;
			}
		return m ? ss(0.08, 0.3, t / m) : 0;
	}
	lapped(sit) {
		const { x, v, N, n, R, pos, rf, reach } = this;
		const G = [];
		for (const u of this.caps)
			if (u.leg && u.upper) {
				const w = this.caps.find(
					c => c.leg && !c.upper && !c.foot && c.b.name.replace('Lower', 'Upper') === u.b.name,
				);
				if (w) G.push([u, w, u.j[0] > 0 ? 1 : -1]);
			}
		if (G.length < 2) return;
		const half = abs(G[0][0].j[0]) || 0.08;
		for (let q = N; q < n; q++) {
			const p = pos[q];
			const f = rf[q * 9 + 8] / (len(rf[q * 9 + 6], rf[q * 9 + 8]) || 1);
			const long = !this.brief();
			const front = ss(-0.55, 0.05, f);
			if (front <= 0) continue;
			const top = q % N;
			const row = floor(q / N) / (R - 1);
			let X = 0;
			let Y = 0;
			let Z = 0;
			const left = ss(-0.6, 0.6, p[0] / half);
			for (const [u, w, side] of G) {
				const part = side > 0 ? left : 1 - left;
				if (part <= 0) continue;
				const a = u.A;
				const e = u.E;
				const L = u.L;
				const F = u.F;
				const dx = p[0] - u.j[0];
				const along = i => (e[i] - a[i]) / L;
				const at = j => x[top * 3 + j] - a[j];
				const from = cl(at(0) * along(0) + at(1) * along(1) + at(2) * along(2), -0.6 * L, 0.6 * L);
				const rise = at(0) * F[6] + at(1) * F[7] + at(2) * F[8];
				const full = reach[q];
				const r0 = this.reachOf(u, cl((from + full * 0.8) / L), 0) + GAP + 0.004;
				const need = abs(
					(dx * side > 0 ? r0 * cos(min(abs(dx) / r0, 1.9)) : sqrt(max(0, r0 * r0 - dx * dx))) - rise,
				);
				const s = from + max(0, full - need);
				const knee = long ? 0.018 * this.k * exp(-(((s - L) / (0.1 * this.k)) ** 2)) + 0.006 : 0;
				const r1 = this.reachOf(u, cl(s / L), 0) + GAP + 0.004 + knee;
				const r2 = this.reachOf(w, cl((s - L) / w.L), 0) + GAP + 0.004 + knee;
				const gap = ss(0.5, 0.9, abs(dx) / r1) * (dx * side < 0 ? 1 : 0);
				const lie = r =>
					mix(sqrt(max(0, r * r - dx * dx)), long ? r * 0.25 : r * (0.2 - 1.6 * ss(0.35, 0.9, row)), gap);
				const outer = dx * side > 0;
				const turn = r => min(abs(dx) / r, 1.9);
				const w1 = outer ? side * r1 * sin(turn(r1)) : dx;
				const w2 = outer ? side * r2 * sin(turn(r2)) : dx;
				const h0 = outer ? r1 * cos(turn(r1)) : lie(r1);
				const h1 = full >= need ? h0 : mix(rise, h0, full / need);
				const h2 = outer ? r2 * cos(turn(r2)) : lie(r2);
				const over = s - L;
				const down = ss(-0.3 * r1, 0.9 * r1, over);
				const t2 = max(0, over - r1 * 0.6);
				const W = w.F;
				const dn2 = i => (w.E[i] - w.A[i]) / w.L;
				const back = ss(0.05, 0.55, -(dn2(0) * along(0) + dn2(1) * along(1) + dn2(2) * along(2)));
				const bend = r1 * 0.6;
				const arc = cl((s - L) / bend, 0, PI / 2);
				const fall = max(0, s - L - (bend * PI) / 2);
				for (let i = 0; i < 3; i++) {
					const on =
						a[i] +
						along(i) * min(s, L + r1 * 0.4) +
						F[6 + i] * h1 -
						F[i] * w1; /* the cross axis of a leg points to -x */
					const off = w.A[i] + dn2(i) * t2 + W[6 + i] * h2 - W[i] * w2;
					const z =
						mix(
							mix(on, off, down),
							a[i] +
								along(i) * min(s, L) +
								F[6 + i] * cos(arc) * h1 +
								along(i) * sin(arc) * max(h1, r1 * 0.8) -
								F[i] * w1 * (i === 1 && F[1] * w1 < 0 ? 1 - gap * ss(0, 0.5, arc) : 1) -
								(i === 1 ? fall : 0),
							back,
						) * part;
					if (i === 0) X += z;
					else if (i === 1) Y += z;
					else Z += z;
				}
			}
			const k = front * sit * ss(0, 0.06, reach[q]);
			const o = q * 3;
			Y = max(Y, 0.012);
			x[o] = mix(x[o], X, k);
			x[o + 1] = mix(x[o + 1], Y, k);
			x[o + 2] = mix(x[o + 2], Z, k);
			v[o] *= 1 - k;
			v[o + 1] *= 1 - k;
			v[o + 2] *= 1 - k;
		}
	}
	// The strands of a coat hang on the thighs, those of a panel on the shoulders or the waist
	onSeat(tb, sit, put) {
		const { N, n, k, pos, src, reach } = this;
		const [l, r] = this.thighs;
		const J = src[l].j;
		const half = abs(J[0]) || 0.08;
		const u = this.caps.find(c => c.leg && c.upper);
		if (!u) return;
		const p = [0, 0, 0];
		const at = (x, along, back, T) => {
			const left = ss(-0.6, 0.6, x / half);
			p[0] = x;
			p[1] = J[1] - along;
			p[2] = J[2] - back;
			T.fill(0);
			put.w = left;
			put(src[l].m, src[l].j, p, T, 0);
			put.w = 1 - left;
			put(src[r].m, src[r].j, p, T, 0);
			return T;
		};
		const C = (this.seatA ||= new Float32Array(3));
		const T = (this.seatB ||= new Float32Array(3));
		const under = this.reachOf(u, 0.4, PI) + GAP + 0.006;
		for (let q = N; q < n; q++) {
			const P = pos[q];
			const c = q % N;
			const o = q * 3;
			const t = c * 3;
			const w = ss(-0.02 * k, 0.04 * k, J[2] - P[2]) * sit;
			if (w <= 0) continue;
			const deep = cl((J[2] - pos[c][2]) * 0.8, 0, u.L * 0.45);
			at(P[0], -deep, under, C);
			const way = len(C[0] - tb[t], C[1] - tb[t + 1], C[2] - tb[t + 2]) || 1e-4;
			const s = reach[q];
			if (s <= way) for (let e = 0; e < 3; e++) T[e] = mix(tb[t + e], C[e], s / way);
			else {
				const most = u.L * 0.9 + deep;
				const over = s - way;
				at(P[0], -deep + most * (1 - exp(-over / most)), under, T);
			}
			for (let e = 0; e < 3; e++) tb[o + e] = mix(tb[o + e], T[e], w);
		}
	}

	// Seated, what would hang below the floor lies out along it
	onFloor(sit, dt) {
		const { x, N, R, n: all, pos, dn, closed } = this;
		const D = (this.fd ||= new Float32Array(all * 3));
		const G = (this.fg ||= new Float32Array(all * 3));
		const ease = this.fresh ? 1 : 1 - exp(-dt / 0.09);
		if (!this.floored) D.fill(0);
		G.fill(0);
		if (sit > 0) this.laidOut(sit);
		let far = 0;
		for (let o = N * 3; o < all * 3; o++) {
			D[o] += (G[o] - D[o]) * ease;
			x[o] += D[o];
			far = max(far, abs(D[o]));
		}
		if (sit > 0.6) for (let o = N * 3 + 1; o < all * 3; o += 3) if (x[o] < 0.012) x[o] = 0.012;
		this.floored = far > 0.0015 ? 1 : 0;
	}
	laidOut(sit) {
		const { x, N, R, pos, dn, closed } = this;
		const G = this.fg;
		const soft = ss(0, 0.6, sit);
		const Y = 0.012;
		const K = [0, 0];
		const T = [0, 0];
		let k = 0;
		let t = 0;
		for (const c of this.caps)
			if (c.leg && !c.foot) {
				const A = c.upper ? K : T;
				A[0] += c.E[0];
				A[1] += c.E[2];
				c.upper ? k++ : t++;
			}
		if (!k || !t) return;
		const kx = K[0] / k;
		const kz = K[1] / k;
		const sx = T[0] / t - kx;
		const sz = T[1] / t - kz;
		const s2 = sx * sx + sz * sz || 1e-6;
		const C = (this.floorAt ||= Array.from({ length: N }, () => ({
			j: 0,
			f: 0,
			x: 0,
			z: 0,
			dx: 0,
			dz: 0,
			run: 0,
		})));
		const last = (R - 1) * N;
		const cut = (r, i) => {
			const p = pos[r * N + i];
			const q = pos[(r - 1) * N + i];
			return len(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
		};
		let any = false;
		for (let i = 0; i < N; i++) {
			const q = C[i];
			let j = 1;
			while (j < R && x[(j * N + i) * 3 + 1] >= Y) j++;
			q.j = j;
			q.run = 0;
			if (j === R) {
				const o = (last + i) * 3;
				q.x = x[o];
				q.z = x[o + 2];
				q.dx = q.dz = 0;
				continue;
			}
			any = true;
			const a = ((j - 1) * N + i) * 3;
			const b = (j * N + i) * 3;
			const f = (q.f = x[a + 1] > Y ? (x[a + 1] - Y) / (x[a + 1] - x[b + 1]) : 0);
			q.x = mix(x[a], x[b], f);
			q.z = mix(x[a + 2], x[b + 2], f);
			const u = cl(((q.x - kx) * sx + (q.z - kz) * sz) / s2);
			const ox = q.x - kx - sx * u;
			const oz = q.z - kz - sz * u;
			const l = len(ox, oz) || 1;
			const h = len(dn[b], dn[b + 2]) || 1;
			const w = ss(0.02, 0.06, l);
			const dx = (ox / l) * w + (dn[b] / h) * (1 - w);
			const dz = (oz / l) * w + (dn[b + 2] / h) * (1 - w);
			const e = len(dx, dz) || 1;
			q.dx = dx / e;
			q.dz = dz / e;
			for (let r = j; r < R; r++) q.run += cut(r, i) * (r === j ? 1 - f : 1);
			q.full = q.run;
		}
		if (!any) return;

		for (let s = 0; s < 4; s++)
			for (let m = 0; m < N; m++) {
				const i = s % 2 ? N - 1 - m : m;
				const q = C[i];
				if (q.run <= 0) continue;
				for (const e of [i - 1, i + 1]) {
					if (!closed && (e < 0 || e >= N)) continue;
					const g = (e + N) % N;
					const n = C[g];
					const a = pos[last + i];
					const b = pos[last + g];
					const most = 1.12 * len(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + 0.004;
					const d = len(q.x + q.dx * q.run - n.x - n.dx * n.run, q.z + q.dz * q.run - n.z - n.dz * n.run);
					if (d > most && q.run > n.run) q.run = max(n.run, q.run - (d - most));
				}
			}
		for (let i = 0; i < N; i++) {
			const q = C[i];
			const k = q.full ? q.run / q.full : 0;
			let far = 0;
			for (let r = q.j; r < R; r++) {
				const o = (r * N + i) * 3;
				far += cut(r, i) * (r === q.j ? 1 - q.f : 1);
				G[o] = (q.x + q.dx * far * k - x[o]) * soft;
				G[o + 1] = (Y - x[o + 1]) * soft;
				G[o + 2] = (q.z + q.dz * far * k - x[o + 2]) * soft;
			}
		}
	}

	panels(sit) {
		const { x, v, N, n, pos, rf, reach } = this;
		const G = {};
		for (const u of this.caps)
			if (u.leg && u.upper) {
				const w = this.caps.find(
					c => c.leg && !c.upper && !c.foot && c.b.name.replace('Lower', 'Upper') === u.b.name,
				);
				if (w) G[u.j[0] > 0 ? 1 : -1] = [u, w];
			}
		if (!G[1] || !G[-1]) return;
		for (let q = N; q < n; q++) {
			const p = pos[q];
			const f = rf[q * 9 + 8] / (len(rf[q * 9 + 6], rf[q * 9 + 8]) || 1);
			const front = ss(0.05, 0.5, f) * (p[2] > 0 ? 1 : 0);
			if (front <= 0) continue;
			const [u, w] = G[p[0] > 0 ? 1 : -1];
			const s = reach[q] + u.j[1] - pos[q % N][1];
			if (s <= 0.01) continue;
			const a = u.A;
			const e = u.E;
			const L = u.L;
			const F = u.F;
			const W = w.F;
			const dx = p[0] - u.j[0];
			const room = GAP + 0.01 + 0.016 * this.k * exp(-(((s - L) / (0.09 * this.k)) ** 2));
			const r1 = this.reachOf(u, cl(s / L), 0) + room;
			const r2 = this.reachOf(w, cl((s - L) / w.L), 0) + room;
			const lie = r => {
				const m = abs(dx);
				return m < r * 0.8 ? sqrt(r * r - m * m) : r * 0.6 - (m - r * 0.8) * 1.33;
			};
			const side = r => cl(dx, -r * 1.05, r * 1.05);
			const h1 = lie(r1);
			const h2 = lie(r2);
			const over = s - L;
			const down = ss(-0.2 * r1, 1.0 * r1, over);
			const t2 = max(0, over - r1 * 0.6);
			const o = q * 3;
			const k = front * sit * ss(0, 0.06, reach[q]);
			for (let i = 0; i < 3; i++) {
				const on =
					a[i] +
					((e[i] - a[i]) / L) * min(s, L + r1 * 0.5) +
					F[6 + i] * h1 -
					F[i] * side(r1); /* the cross axis of a leg points to -x */
				const off = w.A[i] + ((w.E[i] - w.A[i]) / w.L) * t2 + W[6 + i] * max(h2, r2 * 0.5) - W[i] * dx;
				let z = mix(on, off, down);
				if (i === 1) z = max(z, 0.012);
				x[o + i] = mix(x[o + i], z, k);
				v[o + i] *= 1 - k;
			}
		}
	}
	seated(sit) {
		const { x, N, R, n, closed, split } = this;
		const most = 0.03 * this.k * sit;
		const W = closed ? N : N - 1;
		const P = [0, 0, 0];
		const out = (X, Y, Z) => {
			P[0] = P[1] = P[2] = 0;
			let far = 0;
			for (const c of this.caps) {
				if (!c.leg || c.foot || !c.g) continue;
				const g = c.g;
				const dx = X - g[0];
				const dy = Y - g[1];
				const dz = Z - g[2];
				const tt = (dx * g[3] + dy * g[4] + dz * g[5]) / g[6];
				if (tt < 0.15 || tt > 1.05) continue;
				const t = cl(tt);
				const rx = dx - g[3] * tt;
				const ry = dy - g[4] * tt;
				const rz = dz - g[5] * tt;
				const r = len(rx, ry, rz);
				const F = c.F;
				const to =
					this.reachOf(c, t, atan2(rx * F[0] + ry * F[1] + rz * F[2], rx * F[6] + ry * F[7] + rz * F[8])) +
					GAP;
				if (r >= to || r < to * 0.45) continue;
				const m = min(to - r, most);
				if (m <= far) continue;
				far = m;
				P[0] = (rx / r) * m;
				P[1] = (ry / r) * m;
				P[2] = (rz / r) * m;
			}
			return far > 0;
		};
		for (let q = N; q < n; q++) {
			const o = q * 3;
			if (out(x[o], x[o + 1], x[o + 2])) {
				x[o] += P[0];
				x[o + 1] += P[1];
				x[o + 2] += P[2];
			}
		}
		for (let j = 1; j < R; j++)
			for (let i = 0; i < W; i++) {
				if (split && i === split.col - 1 && j >= split.row) continue;
				const a = ((j - 1) * N + i) * 3;
				const b = ((j - 1) * N + ((i + 1) % N)) * 3;
				const d = a + N * 3;
				const e = b + N * 3;
				if (
					!out(
						(x[a] + x[b] + x[d] + x[e]) / 4,
						(x[a + 1] + x[b + 1] + x[d + 1] + x[e + 1]) / 4,
						(x[a + 2] + x[b + 2] + x[d + 2] + x[e + 2]) / 4,
					)
				)
					continue;
				for (const o of [a, b, d, e])
					if (o >= N * 3) {
						x[o] += P[0];
						x[o + 1] += P[1];
						x[o + 2] += P[2];
					}
			}
	}

	freed() {
		const r = (this.free ||= [0, 0]);
		const F = this.trunk.cm || this.src[0].m;
		r[0] = r[1] = 0;
		for (const c of this.caps) {
			if (!c.arm || !c.g || !/UpperArm/.test(c.b.name)) continue;
			const g = c.g;
			const d = -(g[3] * F[3] + g[4] * F[4] + g[5] * F[5]) / (g[7] || 1);
			const w = this.stout(c);
			const fl = len(F[6], F[8]) || 1;
			const back = -(g[3] * F[6] + g[5] * F[8]) / fl / (g[7] || 1);
			r[/(^|_)L_/.test(c.b.name) ? 0 : 1] =
				(1 - ss(mix(0.35, 0.05, w), mix(0.72, 0.35, w), d)) * (1 - ss(0, 0.22, back) * ss(0, 0.3, d));
		}
		return r;
	}

	ceiling(ux, uy, uz) {
		const { x, N, n, dn } = this;
		let line = -9;
		for (let i = 0; i < N; i++) line = max(line, x[i * 3] * ux + x[i * 3 + 1] * uy + x[i * 3 + 2] * uz);
		for (let q = N; q < n; q++) {
			const o = q * 3;
			const t = (q % N) * 3;
			const own = x[t] * ux + x[t + 1] * uy + x[t + 2] * uz;
			const top = min(line, own);
			const over = x[o] * ux + x[o + 1] * uy + x[o + 2] * uz - top;
			if (over <= 0) continue;
			const d = dn[o] * ux + dn[o + 1] * uy + dn[o + 2] * uz;
			const hx = dn[o] - ux * d;
			const hy = dn[o + 1] - uy * d;
			const hz = dn[o + 2] - uz * d;
			const l = len(hx, hy, hz) || 1;
			const s = (min(over, 0.1) * 0.4) / l;
			x[o] += hx * s - ux * over;
			x[o + 1] += hy * s - uy * over;
			x[o + 2] += hz * s - uz * over;
		}
	}

	thick(c) {
		return (c.mean ??= (() => {
			let v = 0;
			let m = 0;
			for (let h = 2; h < c.H2 - 2; h++)
				for (let e = 0; e < c.D2; e++)
					if (c.T[h * c.D2 + e]) {
						v += c.T[h * c.D2 + e];
						m++;
					}
			return m ? v / m : 0;
		})());
	} // how thick a limb is with its clothes, on average
	// 1 for an arm so thick for its length that it hangs well off a wide body
	stout(c) {
		return cl((this.thick(c) / c.L - 0.26) / 0.04);
	}
	slope(last) {
		if (!(this.hangs ??= this.pos.reduce((m, p) => min(m, p[1]), 9) < this.av.J[B + 'C_Hips'][1])) return;
		const S = this.caps.filter(c => c.g && /UpperArm/.test(c.b.name));
		if (!S.length) return;
		const F = this.trunk.cm || this.src[0].m;
		const { x, N, n, k } = this;
		const cut = (this.cutOver ||= (() => {
			const J = this.av.J;
			const R = {};
			for (const c of S) R[/(^|_)L_/.test(c.b.name) ? 1 : -1] = J[c.b.name];
			return Float32Array.from({ length: n }, (_, q) => {
				const p = this.pos[q];
				const j = R[p[0] > 0 ? 1 : -1];
				if (!j) return 9;
				const a = abs(p[0]) - abs(j[0]) - 0.04 * k;
				return a <= 0 ? 0 : cl(p[1] - j[1] - 0.03 * k + a * 1.3, 0, 0.03 * k);
			});
		})());
		for (const c of S) {
			const g = c.g;
			const sg = /(^|_)L_/.test(c.b.name) ? 1 : -1;
			const side = (g[3] * F[0] + g[4] * F[1] + g[5] * F[2]) * sg;
			const down = -(g[3] * F[3] + g[4] * F[4] + g[5] * F[5]);
			const w = this.stout(c);
			const steep = cl((down / max(side, 1e-3)) * mix(0.85, 0.7, w), mix(0.65, 0.5, w), 1.3);
			const off = max(0.04 * k, this.thick(c) * mix(1, 1.25, w) + GAP + 0.004);
			for (let q = N; q < n; q++) {
				const o = q * 3;
				const dx = x[o] - g[0];
				const dy = x[o + 1] - g[1];
				const dz = x[o + 2] - g[2];
				const a = (dx * F[0] + dy * F[1] + dz * F[2]) * sg - off;
				if (a <= 0) continue;
				const h = dx * F[3] + dy * F[4] + dz * F[5];
				const over = h - 0.03 * k + a * steep - cut[q];
				if (over <= 0) continue;
				const m = last ? min(over, 0.25) : min(over, 0.06) * 0.6;
				x[o] -= F[3] * m;
				x[o + 1] -= F[4] * m;
				x[o + 2] -= F[5] * m;
			}
		}
	}
	// A pack worn over the cape presses it to the back
	pressed() {
		if (this.held !== undefined) return this.held;
		let any = false;
		const W = new Float32Array(this.n);
		const k = this.k;
		for (const b of this.bags) {
			if (!b.onCape) continue;
			const A = b.ra;
			const E = b.re;
			const e = [E.x - A.x, E.y - A.y, E.z - A.z];
			const ll = e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1e-6;
			for (let q = this.N; q < this.n; q++) {
				const P = this.pos[q];
				const d = [P[0] - A.x, P[1] - A.y, P[2] - A.z];
				const t = cl((d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / ll);
				const v = d.map((c, i) => c - e[i] * t);
				const f = this.rf;
				const al = v[0] * f[q * 9 + 6] + v[1] * f[q * 9 + 7] + v[2] * f[q * 9 + 8];
				const side = sqrt(max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - al * al));
				if (abs(al) > b.r + 0.1 * k) continue;
				const w = 1 - ss(0.7, 1.25, side / b.r);
				if (w > W[q]) {
					W[q] = w;
					any = true;
				}
			}
		}
		return (this.held = any ? W : null);
	}
	press(f) {
		const W = this.pressed();
		if (!W) return;
		const { x, v, tb, pb, N, n } = this;
		for (let q = N; q < n; q++) {
			const w = W[q];
			if (!w) continue;
			for (let o = q * 3; o < q * 3 + 3; o++) {
				x[o] += (mix(pb[o], tb[o], f) - x[o]) * w;
				v[o] *= 1 - w;
			}
		}
	}
	// A tail that hangs down under the cloth pushes it outward, fading to the sides like a tent
	overTail(p, d0, d1, d2, q) {
		let hit = false;
		const T = this.tails;
		const sp = this.split;
		const part0 =
			sp && floor(q / this.N) >= sp.row
				? this.pos[q % this.N < sp.col ? sp.col - 1 : sp.col][0] >=
					this.pos[q % this.N < sp.col ? sp.col : sp.col - 1][0]
					? 1
					: -1
				: 0;
		const X = this.src[0].m;
		/* beside a slit each half goes to its own side */ for (let i = 0; i < T.length; i += 9) {
			const ex = T[i + 3];
			const ey = T[i + 4];
			const ez = T[i + 5];
			const ll = T[i + 6];
			if (!(ll > 0)) continue;
			const R = T[i + 7] + GAP + 0.004;
			const x = p[0] - T[i];
			const y = p[1] - T[i + 1];
			const z = p[2] - T[i + 2];
			const t = (x * ex + y * ey + z * ez) / ll;
			if (t < 0 || t > 1) continue;
			const pack = T[i + 8] > 0;
			const part = pack ? 0 : part0;
			const droop = part || pack ? 1 : ss(0.35, 0.75, -ey / sqrt(ll));
			if (droop <= 0) continue;
			const px = x - ex * t;
			const py = y - ey * t;
			const pz = z - ez * t;
			const pp = px * px + py * py + pz * pz;
			if (pp > R * R * 4) continue;
			let ux = part ? X[0] * part : d0;
			let uy = part ? X[1] * part : d1;
			let uz = part ? X[2] * part : d2;
			const k = (ux * ex + uy * ey + uz * ez) / ll;
			ux -= ex * k;
			uy -= ey * k;
			uz -= ez * k;
			const ul = len(ux, uy, uz) || 1;
			ux /= ul;
			uy /= ul;
			uz /= ul;
			const al = px * ux + py * uy + pz * uz;
			if (al >= R) continue;
			const be = sqrt(max(0, pp - al * al));
			const need = (be < R ? sqrt(R * R - be * be) : 0) - al;
			if (need <= 0) continue;
			const w = (be < R ? 1 : 1 - ss(R, R * 1.7, be)) * (1 - ss(1.4, 2.6, need / R)) * droop;
			if (w <= 0) continue;
			p[0] += ux * need * w;
			p[1] += uy * need * w;
			p[2] += uz * need * w;
			hit = true;
		}
		return hit;
	}
	// f: how far through this frame
	collide(f, rub, below, between) {
		let moved = false;
		const { x, old, N, n } = this;
		const p = (this.pt ||= [0, 0, 0]);
		const dn = this.dn;
		for (const c of this.caps) {
			const g = (c.g ||= new Float64Array(8));
			for (let i = 0; i < 3; i++) {
				g[i] = mix(c.A0[i], c.A[i], f);
				g[3 + i] = mix(c.E0[i], c.E[i], f) - g[i];
			}
			g[6] = g[3] * g[3] + g[4] * g[4] + g[5] * g[5] || 1;
			g[7] = sqrt(g[6]);
		}
		for (let q = N; q < n; q++) {
			const o = q * 3;
			p[0] = x[o];
			p[1] = x[o + 1];
			p[2] = x[o + 2];
			const up = this.tails.length && this.overTail(p, dn[o], dn[o + 1], dn[o + 2], q);
			if (!this.out(p, dn[o], dn[o + 1], dn[o + 2], q) && !up) continue;
			const c = this.on;
			if (rub && c) {
				const t = this.onT;
				const mx = mix(c.A[0] - c.A0[0], c.E[0] - c.E0[0], t);
				const my = mix(c.A[1] - c.A0[1], c.E[1] - c.E0[1], t);
				const mz = mix(c.A[2] - c.A0[2], c.E[2] - c.E0[2], t);
				let rx = p[0] - old[o] - mx;
				let ry = p[1] - old[o + 1] - my;
				let rz = p[2] - old[o + 2] - mz;
				const nn = rx * this.nx + ry * this.ny + rz * this.nz;
				p[0] -= (rx - nn * this.nx) * rub * 0.5;
				p[1] -= (ry - nn * this.ny) * rub * 0.5;
				p[2] -= (rz - nn * this.nz) * rub * 0.5;
			}
			x[o] = p[0];
			x[o + 1] = p[1];
			x[o + 2] = p[2];
		}
		if (between) {
			const C = (this.mids ||= (() => {
				const l = [];
				const R = this.R;
				const W = this.closed ? N : N - 1;
				for (let j = 1; j < R; j++)
					for (let i = 0; i < N; i++) {
						const a = (j - 1) * N + i;
						const b = a + N;
						const e = (i + 1) % N;
						const c = (j - 1) * N + e;
						const d = c + N;
						l.push([a, b, b, a]);
						if (i < W && !(this.split && i === this.split.col - 1 && j >= this.split.row)) {
							l.push([b, d, d, b]);
							l.push([a, b, c, d]);
						}
					}
				return l;
			})());
			let nth = n - 1;
			for (const [a, b, c, d] of C) {
				nth++;
				const A = a * 3;
				const B2 = b * 3;
				const C2 = c * 3;
				const D = d * 3;
				const g = (arr, i) => (arr[A + i] + arr[B2 + i] + arr[C2 + i] + arr[D + i]) / 4;
				const X = (p[0] = g(x, 0));
				const Y = (p[1] = g(x, 1));
				const Z = (p[2] = g(x, 2));
				const up = this.tails.length && this.overTail(p, g(dn, 0), g(dn, 1), g(dn, 2), b);
				if (!this.out(p, g(dn, 0), g(dn, 1), g(dn, 2), b, nth) && !up) continue;
				moved = true;
				const mx = p[0] - X;
				const my = p[1] - Y;
				const mz = p[2] - Z;
				const pair = a === d;
				const kA = a < N;
				const kB = c < N;
				const w = pair ? (kA ? 2 : 1) : kA && kB ? 2 : 1;
				const w2 = min(1.6, w);
				for (const o of pair ? [A, B2] : [A, B2, C2, D])
					if (o >= N * 3) {
						x[o] += mx * w2;
						x[o + 1] += my * w2;
						x[o + 2] += mz * w2;
					}
			}
		}
		if (below) this.over(below);
		return moved;
	}

	over(b) {
		this.last = b;
		const edged = !b.closed && /^panel/.test(b.key);
		const { x, N, n } = this;
		const key = b.key + b.N;
		const thick = b.bulk(this.cape);
		const P = (this.at3 ||= new Float64Array(12));
		let m = (this.onto ||= {})[key];
		if (!m) {
			const on = (A, B) => {
				const low = min(...B.pos.map(r => r[1])) - 0.03;
				const all = new Int16Array(A.n);
				const l = Int16Array.from(A.pos, (p, w) => {
					let best = 9;
					let q = -1;
					B.pos.forEach((r, i) => {
						const d = len(p[0] - r[0], (p[1] - r[1]) * 0.8, p[2] - r[2]);
						if (d < best) {
							best = d;
							q = i;
						}
					});
					all[w] = q;
					return p[1] < low ? -1 : q;
				});
				const S = { x: Float32Array.from(A.pos.flat()) };
				const F = {
					x: Float32Array.from(B.pos.flat()),
					nrm: Float32Array.from(
						B.pos.flatMap((_, q) => [B.rf[q * 9 + 6], B.rf[q * 9 + 7], B.rf[q * 9 + 8]]),
					),
					N: B.N,
					R: B.R,
					closed: B.closed,
				};
				return {
					l,
					cut: l.slice(),
					lap: all,
					lapCut: all.slice(),
					gap: Float32Array.from(l, (e, q) => (e < 0 ? 0 : (this.near(S.x, q * 3, F, l, q, l, P), P[6]))),
				};
			};
			m = this.onto[key] = { up: on(this, b), down: on(b, this) };
		}
		for (let q = N, u = m.up; q < n; q++) {
			if (u.l[q] < 0) continue;
			const o = q * 3;
			if (!this.near(x, o, b, u.l, q, u.cut, P) && edged) continue;
			const d = P[6];
			const g = min(
				max(thick[P[7]], thick[P[8]] * P[10] * 2, thick[P[9]] * P[11] * 2) +
					GAP +
					(this.tiers && /^panel/.test(b.key) ? 0.005 : 0),
				this.tiers && /^panel/.test(b.key) ? 9 : max(0.014, u.gap[q]),
			);
			if (d < g && d > -0.12) {
				x[o] += P[3] * (g - d);
				x[o + 1] += P[4] * (g - d);
				x[o + 2] += P[5] * (g - d);
			}
		}
		const full = this.tiers && /^panel/.test(b.key);
		const seat = this.tiers ? (full ? 1 : ss(0.3, 0.9, b.sit || 0)) : 0;
		for (let e = b.N, u = m.down; e < b.n; e++) {
			const low = u.l[e] < 0;
			if ((low && !seat) || !this.near(b.x, e * 3, this, low ? u.lap : u.l, e, low ? u.lapCut : u.cut, P))
				continue;
			const d = P[6];
			const g =
				low || full ? -(thick[e] + GAP + (full ? 0.005 : 0)) : -min(thick[e] + GAP, max(0.004, -u.gap[e]));
			if (d <= g || d > (low ? 0.14 : 0.08)) continue;
			const s = P[10];
			const t = P[11];
			const w = 1 - s - t;
			const all = w * w + s * s + t * t;
			for (let i = 7; i < 10; i++) {
				const q = P[i];
				const k =
					((i === 7 ? w : i === 8 ? s : t) / all) * (d - g) * (low ? seat * (1 - ss(0.06, 0.14, d)) : 1);
				if (q < N || !k) continue;
				const o = q * 3;
				x[o] += P[3] * k;
				x[o + 1] += P[4] * k;
				x[o + 2] += P[5] * k;
			}
		}
	}

	near(x, o, B, last, q, cut, P) {
		const { x: bx, nrm: bn, N: bN, R: bR, closed } = B;
		const X = x[o];
		const Y = x[o + 1];
		const Z = x[o + 2];
		const far = e => {
			const a = X - bx[e * 3];
			const c = Y - bx[e * 3 + 1];
			const d = Z - bx[e * 3 + 2];
			return a * a + c * c + d * d;
		};
		let i = last[q];
		let best = far(i);
		if (best > 0.04) {
			i = cut[q];
			best = far(i);
		}
		for (let s = 0; s < 2; s++) {
			const c = i % bN;
			const r = (i - c) / bN;
			let to = i;
			for (let dr = -1; dr < 2; dr++)
				for (let dc = -1; dc < 2; dc++) {
					const r2 = r + dr;
					let c2 = c + dc;
					if ((!dr && !dc) || r2 < 0 || r2 >= bR) continue;
					if (c2 < 0 || c2 >= bN) {
						if (!closed) continue;
						c2 = (c2 + bN) % bN;
					}
					const e = r2 * bN + c2;
					const d = far(e);
					if (d < best) {
						best = d;
						to = e;
					}
				}
			if (to === i) break;
			i = to;
		}
		last[q] = i;
		const e = i * 3;
		const c = i % bN;
		const r = (i - c) / bN;
		const wx = X - bx[e];
		const wy = Y - bx[e + 1];
		const wz = Z - bx[e + 2];
		let px = bx[e];
		let py = bx[e + 1];
		let pz = bx[e + 2];
		let nx = bn[e];
		let ny = bn[e + 1];
		let nz = bn[e + 2];
		let inside = true;
		P[7] = i;
		for (let way = 0; way < 2; way++) {
			let t = 0;
			let to = i;
			let back = 0;
			let edge = false;
			for (let s = -1; s < 2; s += 2) {
				let f = -1;
				if (way) {
					if (r + s >= 0 && r + s < bR) f = i + s * bN;
				} else {
					let c2 = c + s;
					if (closed) c2 = (c2 + bN) % bN;
					if (c2 >= 0 && c2 < bN) f = r * bN + c2;
				}
				if (f < 0) {
					edge = true;
					continue;
				}
				const h = f * 3;
				const ax = bx[h] - bx[e];
				const ay = bx[h + 1] - bx[e + 1];
				const az = bx[h + 2] - bx[e + 2];
				const v = (wx * ax + wy * ay + wz * az) / (ax * ax + ay * ay + az * az || 1);
				if (v > t) {
					t = min(v, 0.5);
					to = f;
				}
				if (v < back) back = v;
			}
			if (edge && t === 0 && back < -0.05) inside = false;
			P[8 + way] = to;
			P[10 + way] = t;
			if (!t) continue;
			const h = to * 3;
			px += (bx[h] - bx[e]) * t;
			py += (bx[h + 1] - bx[e + 1]) * t;
			pz += (bx[h + 2] - bx[e + 2]) * t;
			nx += (bn[h] - bn[e]) * t;
			ny += (bn[h + 1] - bn[e + 1]) * t;
			nz += (bn[h + 2] - bn[e + 2]) * t;
		}
		const l = len(nx, ny, nz) || 1;
		P[0] = px;
		P[1] = py;
		P[2] = pz;
		P[3] = nx / l;
		P[4] = ny / l;
		P[5] = nz / l;
		P[6] = (X - px) * P[3] + (Y - py) * P[4] + (Z - pz) * P[5];
		return inside;
	}

	bulk(on) {
		if (on ? this.fatOn : this.fat) return on ? this.fatOn : this.fat;
		const f = (this[on ? 'fatOn' : 'fat'] = new Float32Array(this.n));
		const at = new Map(this.ids.map((id, q) => [id, q]));
		const G = this.av.skel.bones.map(b => at.get(b.name) ?? -1);
		const { pos, rf } = this;
		for (const p of this.av.list) {
			if ((p.key !== this.key && !(on && !/^(cape|hair|mane)$/.test(p.key))) || !p.idx.length) continue;
			for (let v = 0; v < p.n; v++) {
				let s = 0;
				let d = 0;
				for (let e = v * 4; e < v * 4 + 4; e++) {
					const q = G[p.si[e]];
					const w = p.sw[e];
					if (!w || q < 0) continue;
					s += w;
					const r = pos[q];
					const o = q * 9;
					d +=
						w *
						((p.pos[v * 3] - r[0]) * rf[o + 6] +
							(p.pos[v * 3 + 1] - r[1]) * rf[o + 7] +
							(p.pos[v * 3 + 2] - r[2]) * rf[o + 8]);
				}
				if (s < 0.6) continue;
				d = min(d / s, (p.key === this.key ? 0.035 : 0.055) * this.k);
				for (let e = v * 4; e < v * 4 + 4; e++) {
					const q = G[p.si[e]];
					if (q >= 0 && p.sw[e] > 0.2 && d > f[q]) f[q] = d;
				}
			}
		}
		return f;
	}
	// Seated, the cloth leaves its upper edge toward the front and up over the thigh
	rooted(f, k) {
		const { rf, nrm } = this;
		for (let q = 0; q < this.N; q++) {
			const o = q * 9;
			const a = [0, 0, 0, 0, 0, 0];
			for (const [i, w] of this.bw[q]) {
				const m = this.src[i].m;
				for (let e = 0; e < 2; e++)
					for (let r = 0; r < 3; r++)
						a[e * 3 + r] +=
							w * (m[r] * rf[o + 3 + e * 3] + m[3 + r] * rf[o + 4 + e * 3] + m[6 + r] * rf[o + 5 + e * 3]);
			}
			let [ux, uy, uz, nx, ny, nz] = a.map((v, e) => mix(f[o + 3 + e], v, k));
			let l = len(nx, ny, nz) || 1;
			nx /= l;
			ny /= l;
			nz /= l;
			const d = ux * nx + uy * ny + uz * nz;
			ux -= nx * d;
			uy -= ny * d;
			uz -= nz * d;
			l = len(ux, uy, uz) || 1;
			ux /= l;
			uy /= l;
			uz /= l;
			f[o] = uy * nz - uz * ny;
			f[o + 1] = uz * nx - ux * nz;
			f[o + 2] = ux * ny - uy * nx;
			f[o + 3] = ux;
			f[o + 4] = uy;
			f[o + 5] = uz;
			f[o + 6] = nrm[q * 3] = nx;
			f[o + 7] = nrm[q * 3 + 1] = ny;
			f[o + 8] = nrm[q * 3 + 2] = nz;
		}
	}
	// What is drawn: every point eased toward the place its neighbours give it, half way
	eased() {
		const { x, N, R, n, closed, pos, rf, nf, split } = this;
		const y = (this.xe ||= new Float32Array(n * 3));
		y.set(x);
		const ease = EASE * (1 - (this.sit || 0));
		/* a seated lap is laid out point by point already */ if (!nf || ease <= 0) return y;
		const Q = (this.near4 ||= Array.from({ length: n }, (_, q) => {
			const j = floor(q / N);
			const i = q % N;
			const l = [];
			if (!j) return null;
			const far = (a, b) => split && j >= split.row && a < split.col !== b < split.col;
			l.push(q - N);
			if (j < R - 1) l.push(q + N);
			for (const d of [-1, 1]) {
				const k = closed ? (i + d + N) % N : i + d;
				if (k >= 0 && k < N && !far(i, k)) l.push(j * N + k);
			}
			const d0 = [0, 1, 2].map(e => l.reduce((a, b) => a + pos[b][e], 0) / l.length - pos[q][e]);
			const o = q * 9;
			return { l, a: [0, 3, 6].map(b => d0[0] * rf[o + b] + d0[1] * rf[o + b + 1] + d0[2] * rf[o + b + 2]) };
		}));
		for (let q = N; q < n; q++) {
			const { l, a } = Q[q];
			const o = q * 9;
			let inward = 0;
			for (let e = 0; e < 3; e++) {
				let m = 0;
				for (const b of l) m += x[b * 3 + e];
				const d =
					(m / l.length - x[q * 3 + e] - a[0] * nf[o + e] - a[1] * nf[o + 3 + e] - a[2] * nf[o + 6 + e]) *
					ease;
				y[q * 3 + e] += d;
				inward += d * nf[o + 6 + e];
			}
			inward += 0.003 * this.k;
			if (inward < 0) for (let e = 0; e < 3; e++) y[q * 3 + e] -= nf[o + 6 + e] * inward;
		}
		if (!this.cape)
			for (let q = 0; q < N; q++) {
				const o = q * 3;
				const b = o + N * 3;
				const r = q * 9 + 6;
				const dn = this.dn;
				const out =
					(x[b] - x[o]) * dn[o] +
					(x[b + 1] - x[o + 1]) * dn[o + 1] +
					(x[b + 2] - x[o + 2]) * dn[o + 2] -
					(pos[q + N][0] - pos[q][0]) * rf[r] -
					(pos[q + N][1] - pos[q][1]) * rf[r + 1] -
					(pos[q + N][2] - pos[q][2]) * rf[r + 2];
				const m = min(0.024 * this.k, max(0, out - 0.008) * 0.55) * (1 - (this.sit || 0));
				if (m > 0) for (let e = 0; e < 3; e++) y[o + e] += dn[o + e] * m;
			}
		else this.sleeve(y);
		return y;
	}

	sleeve(y) {
		const { N, n, k, dn, caps } = this;
		const most = 0.045 * k;
		for (const c of caps) {
			if (!c.arm || !c.g || !/UpperArm/.test(c.b.name)) continue;
			const g = c.g;
			c.fat ||= Array.from({ length: c.H2 }, (_, h) => {
				let v = 0;
				for (let b = 0; b < c.D2; b++) v += c.T[h * c.D2 + b];
				return v / c.D2;
			});
			for (let q = 0; q < N; q++) {
				const o = q * 3;
				const b = o + N * 3;
				for (let m = 0; m < 3; m++) {
					const w = m / 2.5;
					const X = mix(y[o], y[b], w);
					const Y = mix(y[o + 1], y[b + 1], w);
					const Z = mix(y[o + 2], y[b + 2], w);
					let need = 0;
					for (const t of [0.08, 0.22, 0.36, 0.5]) {
						const px = X - g[0] - g[3] * t;
						const py = Y - g[1] - g[4] * t;
						const pz = Z - g[2] - g[5] * t;
						const al = px * dn[o] + py * dn[o + 1] + pz * dn[o + 2];
						const r = c.fat[round(t * (c.H2 - 1))] * 1.12 + 0.006;
						const l2 = px * px + py * py + pz * pz - al * al;
						if (l2 < r * r && al > -0.12 * k) need = max(need, sqrt(r * r - l2) - al);
					}
					if (need <= 0) continue;
					need = min(need, most);
					for (let e = 0; e < 3; e++) {
						y[o + e] += dn[o + e] * need * (1 - w * 0.5);
						y[b + e] += dn[o + e] * need * min(1, 0.3 + w);
					}
				}
			}
		}
	}
	// write the grid into its joints
	show(root) {
		K.copy(this.at.matrixWorld).invert().multiply(root);
		const f = (this.nf ||= new Float32Array(this.n * 9));
		const { rf } = this;
		const own = this.x;
		const soft = this.eased();
		const first = !this.xs;
		const xs = (this.xs ||= Float32Array.from(soft));
		if (this.gd && !first && !this.jump)
			for (let o = this.N * 3; o < xs.length; o += 3) {
				const a = soft[o] - xs[o];
				const b = soft[o + 1] - xs[o + 1];
				const c = soft[o + 2] - xs[o + 2];
				const k = mix(0.18, 1, ss(0.0004, 0.004, len(a, b, c)));
				xs[o] += a * k;
				xs[o + 1] += b * k;
				xs[o + 2] += c * k;
			}
		else xs.set(soft);
		for (let o = 0; o < this.N * 3; o++) xs[o] = soft[o];
		const x = (this.x = xs);
		this.frames(f);
		this.x = own;
		if (this.sit > 0) this.rooted(f, this.sit);
		for (let q = 0; q < this.n; q++) {
			const o = q * 9;
			const e = M.elements;
			for (let r = 0; r < 3; r++)
				for (let c = 0; c < 3; c++)
					e[c * 4 + r] = f[o + r] * rf[o + c] + f[o + 3 + r] * rf[o + 3 + c] + f[o + 6 + r] * rf[o + 6 + c];
			e[3] = e[7] = e[11] = 0;
			e[15] = 1;
			e[12] = x[q * 3];
			e[13] = x[q * 3 + 1];
			e[14] = x[q * 3 + 2];
			const b = this.bones[q];
			b.matrix.multiplyMatrices(K, M);
			b.matrixWorld.multiplyMatrices(root, M);
		}
	}
	frame(dt, S, below) {
		const T = this.trunk;
		IM.copy(this.av.root.matrixWorld).invert();
		if (T)
			for (const [b, k] of [
				[T.hip, 'hm'],
				[T.chest, 'cm'],
			]) {
				M.multiplyMatrices(IM, b.matrixWorld);
				const e = M.elements;
				const m = (T[k] ||= new Float32Array(12));
				for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m[c * 3 + r] = e[c * 4 + r];
			}
		const K2 = S.tails || [];
		const bags = (this.bags ||= this.cape ? (S.balls || []).filter(b => b.group === 'pack') : []);
		const T2 =
			this.tails?.length === (K2.length + bags.length) * 9
				? this.tails
				: (this.tails = new Float64Array((K2.length + bags.length) * 9));
		bags.forEach((b, i) => {
			const o = (K2.length + i) * 9;
			v0.copy(b.a).applyMatrix4(b.b.matrixWorld).applyMatrix4(IM);
			v1.copy(b.e).applyMatrix4(b.b.matrixWorld).applyMatrix4(IM);
			T2[o] = v0.x;
			T2[o + 1] = v0.y;
			T2[o + 2] = v0.z;
			T2[o + 3] = v1.x - v0.x;
			T2[o + 4] = v1.y - v0.y;
			T2[o + 5] = v1.z - v0.z;
			T2[o + 6] = T2[o + 3] ** 2 + T2[o + 4] ** 2 + T2[o + 5] ** 2 || 1e-6;
			T2[o + 7] = b.r;
			T2[o + 8] = 1;
			if (b.onCape) T2[o + 6] = 0;
		});
		if (this.split && !this.mid) {
			const root = c => (c.up && c.up.tail ? root(c.up) : c);
			const sum = new Map();
			for (const c of K2) {
				const q = root(c);
				sum.set(q, (sum.get(q) || 0) + abs(this.av.J[c.id][0] + c.dir.x * c.len));
			}
			const best = [...sum].sort((a, b) => a[1] - b[1])[0]?.[0];
			this.mid = new Set(K2.filter(c => root(c) === best));
		} // of a fan of tails only the middle one parts the cape
		K2.forEach((c, i) => {
			const o = i * 9;
			if (!c.cap.known || !this.cape || (this.mid && !this.mid.has(c))) {
				T2[o + 6] = 0;
				return;
			}
			v0.copy(c.cap.A).applyMatrix4(IM);
			v1.copy(c.cap.E).applyMatrix4(IM);
			T2[o] = v0.x;
			T2[o + 1] = v0.y;
			T2[o + 2] = v0.z;
			T2[o + 3] = v1.x - v0.x;
			T2[o + 4] = v1.y - v0.y;
			T2[o + 5] = v1.z - v0.z;
			T2[o + 6] = T2[o + 3] ** 2 + T2[o + 4] ** 2 + T2[o + 5] ** 2 || 1;
			T2[o + 7] = c.th;
		});
		this.step(dt, S, below);
	}
}
// All sheets of one character, inside to outside
export class Sheets {
	constructor(av) {
		this.list = (av.sheets || []).map(o => new Sheet(av, o)).sort((a, b) => a.layer - b.layer);
	}
	reset() {
		for (const s of this.list) s.fresh = true;
	}
	// the same cloth on a rebuilt character goes on moving
	adopt(o) {
		for (const s of this.list) {
			const q = o?.list.find(z => z.key === s.key && z.n === s.n);
			if (q && !q.fresh) {
				for (const k of ['x', 'v', 'ta', 'tb']) s[k].set(q[k]);
				s.lastP = q.lastP?.clone();
				s.lastQ = q.lastQ?.clone();
				s.vr = [...q.vr];
				s.wy = q.wy;
				s.keep = true;
			}
		}
	}
	// Hair lies on the cloth: kept on the outer side of the piece of sheet it is over
	lift(c) {
		if (!this.list.length || !this.inv) return;
		const p = v0.copy(c.p).applyMatrix4(this.inv);
		const seen = (c.over ||= []);
		let moved = false;
		for (let i = 0; i < this.list.length; i++) {
			const s = this.list[i];
			const { x, N, R, n, nrm, closed } = s;
			if (s.fresh) continue;
			const D = q => (x[q * 3] - p.x) ** 2 + (x[q * 3 + 1] - p.y) ** 2 + (x[q * 3 + 2] - p.z) ** 2;
			let q = seen[i];
			let best = 9;
			if (q === undefined) {
				for (let k = 0; k < n; k++) {
					const d = D(k);
					if (d < best) {
						best = d;
						q = k;
					}
				}
			} else {
				best = D(q);
				const r = floor(q / N);
				const a = q % N;
				for (let j = max(0, r - 1); j <= min(R - 1, r + 1); j++)
					for (let k = -1; k <= 1; k++) {
						let b = a + k;
						if (closed) b = (b + N) % N;
						else if (b < 0 || b >= N) continue;
						const e = j * N + b;
						const d = D(e);
						if (d < best) {
							best = d;
							q = e;
						}
					}
			}
			seen[i] = q;
			if (best > 0.0256) continue;
			const o = q * 3;
			const d = (p.x - x[o]) * nrm[o] + (p.y - x[o + 1]) * nrm[o + 1] + (p.z - x[o + 2]) * nrm[o + 2];
			const side = sqrt(max(0, best - d * d));
			const g = GAP + 0.006 + 0.028 * s.k + c.th;
			if (d >= g || d < -0.13 || side > 0.1) continue;
			const w = (1 - ss(0.055, 0.1, side)) * (1 - ss(0.09, 0.13, -d)) * 0.6;
			p.x += nrm[o] * (g - d) * w;
			p.y += nrm[o + 1] * (g - d) * w;
			p.z += nrm[o + 2] * (g - d) * w;
			moved = true;
		}
		if (moved) c.p.copy(p.applyMatrix4(this.mat));
	}
	step(dt, S) {
		this.mat = S.av.root.matrixWorld;
		this.inv = (this.inv || new THREE.Matrix4()).copy(this.mat).invert();
		this.list.forEach((s, i) => {
			if (!s.caps) {
				s.limbs();
				s.fitted();
			}
			s.frame(dt, S, this.under(s, i));
		});
	}
	// the layer a sheet lies on: the one before it
	under(s, i) {
		const L = this.list;
		const P = q => /^panel/.test(q.key);
		for (let j = i - 1; j >= 0; j--) {
			const b = L[j];
			if (!P(s) && !P(b)) return b;
			if (s.closed || b.closed) return b;
			const d = abs(
				atan2(
					sin(s.turn.a0 + s.turn.arc / 2 - b.turn.a0 - b.turn.arc / 2),
					cos(s.turn.a0 + s.turn.arc / 2 - b.turn.a0 - b.turn.arc / 2),
				),
			);
			if (d < (s.turn.arc + b.turn.arc) / 2 - 0.1) return b;
		}
		return null;
	}
}
