// How loose hair, scarf ends, cords and strips move
import { shapeOf, PART } from './shape.js';
const SKIN = 0.004;
const G = 9.8;
const STEP = 1 / 80;
const { min, max, sqrt, abs, ceil, floor, round, exp, PI } = Math;
const len3 = (x, y, z) => sqrt(x * x + y * y + z * z);
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ss = (a, b, v) => {
	const t = cl((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const out = [0, 0, 0];
const M = new Float64Array(9);
const M2 = new Float64Array(9);

export const FEEL = {
	calm: 0.1,
	zeta: 0.38,
	air: 0.75,
	late: 0.085,
	own: 0.8,
	show: 0.022,
	tie: 5,
	bend: 26,
	jolt: 8.5,
};
export const flows = c =>
	!c.tail &&
	!c.sway &&
	((c.hair && !/ear|wing/.test(c.what)) || /scarf|cord|string|braid|rope|strap|ribbon/.test(c.what));
const mat = (m, q) => {
	const { x, y, z, w } = q;
	m[0] = 1 - 2 * (y * y + z * z);
	m[1] = 2 * (x * y - w * z);
	m[2] = 2 * (x * z + w * y);
	m[3] = 2 * (x * y + w * z);
	m[4] = 1 - 2 * (x * x + z * z);
	m[5] = 2 * (y * z - w * x);
	m[6] = 2 * (x * z - w * y);
	m[7] = 2 * (y * z + w * x);
	m[8] = 1 - 2 * (x * x + y * y);
	return m;
};
export function prepare(S, list) {
	const V = S.t1.constructor;
	const av = S.av;
	const J = av.J;
	const mine = new Set(list);
	const kids = new Map();
	const hs = (S.hs = J.J_Bip_C_Head[1] / 1.32);
	const F = (S.fl = { cap: [], shell: 0, runs: [], guides: [], T: [], ready: -1, init: false });
	for (const c of list) if (c.up && mine.has(c.up)) kids.set(c.up, c);
	S.runs = F.runs;
	const heads = (F.heads = []);
	const C = (F.c = []);
	// the runs of joints, as lines in the space of what carries them
	for (const c of list) {
		if (c.up && mine.has(c.up)) continue;
		const run = [];
		let L = 0;
		for (let q = c; q; q = kids.get(q)) {
			run.push(q);
			L += q.len;
		}
		const b = c.b.parent;
		let h = heads.find(e => e.b === b);
		if (!h)
			heads.push(
				(h = {
					b,
					at: J[b.name] || [0, 0, 0],
					np: new V(),
					nq: S.q1.clone(),
					fp: new V(),
					fq: S.q1.clone(),
					mp: new V(),
					mq: S.q1.clone(),
					lp: new V(),
					lq: S.q1.clone(),
					s: 1,
					known: false,
				}),
			);
		const line = [J[c.id].map((v, e) => v - h.at[e])];
		const arc = [0];
		run.forEach((q, i) => {
			const e = new V().copy(q.dir).applyQuaternion(q.rest);
			const a = line[i];
			const j = J[q.id];
			line.push([j[0] - h.at[0] + e.x * q.len, j[1] - h.at[1] + e.y * q.len, j[2] - h.at[2] + e.z * q.len]);
			arc.push(arc[i] + q.len);
			q.no = i;
			q.i = C.length;
			q.run = F.runs.length;
			C.push(q);
		});
		const tag = /^hair:(.+?)_\d+$/.exec(c.id)?.[1] || c.id;
		F.runs.push({
			c: run,
			n: run.length,
			L,
			line,
			arc,
			h,
			tag,
			back: /^b\d+$/.test(tag) ? +tag.slice(1) : -1,
			hair: c.hair,
			key: c.key || c.what,
		});
	}
	if (!C.length) return;
	// which of them move as one
	const at = (r, s) => {
		let i = 0;
		while (i < r.n - 1 && r.arc[i + 1] < s) i++;
		const t = (s - r.arc[i]) / (r.arc[i + 1] - r.arc[i] || 1);
		const a = r.line[i];
		const b = r.line[i + 1];
		return [0, 1, 2].map(e => a[e] + (b[e] - a[e]) * t);
	};
	const guide = (rs, o = {}) => {
		const L = max(...rs.map(r => r.L));
		const n = o.n || cl(round(L / 0.095), 2, 9);
		const home = [];
		for (let i = 0; i <= n; i++) {
			const p = [0, 0, 0];
			for (const r of rs) {
				const q = at(r, (r.L * i) / n);
				for (let e = 0; e < 3; e++) p[e] += q[e] / rs.length;
			}
			home.push(p);
		}
		const g = { i: F.guides.length, n, L, home, h: rs[0].h, ties: [], ...o };
		F.guides.push(g);
		return g;
	};
	const back = F.runs.filter(r => r.back >= 0 && r.L > 0.16 * hs).sort((a, b) => a.back - b.back);
	const rest = F.runs.filter(r => !back.includes(r)).sort((a, b) => b.L - a.L);
	if (back.length) {
		const n = back.length;
		const m = n < 3 ? 1 : 3;
		const gs = Array.from({ length: m }, (_, i) =>
			guide(
				m === 1
					? back
					: i === 0
						? back.slice(0, max(1, floor(n / 3)))
						: i === 2
							? back.slice(n - max(1, floor(n / 3)))
							: back.slice(floor(n / 3), n - floor(n / 3)),
				{ side: -1 },
			),
		);
		for (let i = 1; i < m; i++) gs[i].ties.push(gs[i - 1]);
		back.forEach((r, i) => {
			const u = n > 1 ? (i / (n - 1)) * (m - 1) : 0;
			const a = min(m - 1, floor(u));
			const t = ss(0, 1, u - a);
			r.by =
				t > 0.01 && a < m - 1
					? [
							[gs[a], 1 - t],
							[gs[a + 1], t],
						]
					: [[gs[a], 1]];
		});
	}
	let short = null;
	for (const r of rest) {
		if (r.L < 0.16 * hs && r.hair) {
			short ||= new Map();
			let g = short.get(r.h);
			if (!g) {
				short.set(r.h, (g = guide([r], { n: 2, small: 1 })));
				g.L = 0.12 * hs;
				g.home = [0, 1, 2].map(i => [0, 0.02 - 0.06 * i * hs, -0.05 * hs]);
			}
			r.by = [[g, 0.8]];
			continue;
		}
		const A = r.line[0];
		const E = r.line[r.n];
		const near = F.guides.find(
			g =>
				!g.small &&
				g.side !== -1 &&
				g.h === r.h &&
				len3(...g.home[0].map((v, e) => v - A[e])) < 0.07 * hs &&
				len3(...g.home[g.n].map((v, e) => v - E[e])) < 0.1 * hs,
		);
		r.by = [[near || guide([r], { side: 0 }), 1]];
	}
	// side locks that fall in front of the chest stay there, hair on the back stays behind
	const zc = J.J_Bip_C_UpperChest[2];
	for (const g of F.guides)
		if (g.side === 0 && g.home[g.n][1] + g.h.at[1] < J.J_Bip_C_Neck[1] + 0.02)
			g.side = g.home[g.n][2] + g.h.at[2] > zc ? 1 : -1;
	for (const g of F.guides) {
		const m = g.home[max(1, floor(g.n / 2))];
		g.face =
			!g.small &&
			g.h.b.name === 'J_Bip_C_Head' &&
			(g.side === 1 || m[2] > 0.02 * hs) &&
			len3(m[0], m[2], 0) < 0.16 * hs &&
			!/pony|twin|tail|braid|drill|loop/.test(F.runs.find(r => r.by[0][0] === g)?.tag || '');
	}
	let N = 0;
	for (const g of F.guides) {
		g.o = N;
		N += g.n;
	}
	const A3 = k => new Float64Array(N * k);
	Object.assign(F, {
		N,
		P: A3(3),
		O: A3(3),
		V: A3(3),
		HM: A3(3),
		HG: A3(3),
		HW: A3(3),
		TG: A3(3),
		KEEP: A3(3),
		FIX: A3(3),
		D: A3(3),
		DS: A3(3),
		DL: A3(3),
		len: A3(1),
		line: A3(1),
	});
	for (const g of F.guides) {
		const long = min(1, g.L / (0.45 * hs));
		g.long = long;
		g.spring = g.small ? 11 ** 2 : 0;
		const w2 = G / (g.L * 0.6) + (g.small ? g.spring : (3.6 * (1 - long)) ** 2);
		g.damp = 2 * (g.small ? 0.62 : g.face ? 0.85 : g.side === 1 ? 0.56 : FEEL.zeta) * sqrt(w2);
		for (let i = 0; i < g.n; i++) {
			const a = g.home[i];
			const b = g.home[i + 1];
			const q = g.o + i;
			const o = q * 3;
			const l = len3(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-3;
			const e = [0, 1, 2].map(k => (b[k] - a[k]) / l);
			const t = (i + 1) / g.n;
			F.len[q] = l;
			for (let k = 0; k < 3; k++) F.HM[o + k] = b[k];
			F.KEEP[o] = -e[1] * e[0] * G;
			F.KEEP[o + 1] = (1 - e[1] * e[1]) * G;
			F.KEEP[o + 2] = -e[1] * e[2] * G;
			const jaw = -0.015 * hs;
			let hx = b[0];
			let hy = b[1];
			let hz = b[2];
			if (g.face && b[1] < jaw) {
				let j = 0;
				while (j < g.n && g.home[j + 1][1] > jaw) j++;
				const p = g.home[j];
				const r = g.home[j + 1];
				const f = cl((p[1] - jaw) / (p[1] - r[1] || 1));
				hx = p[0] + (r[0] - p[0]) * f + (b[0] - p[0] - (r[0] - p[0]) * f) * 0.3;
				hz = p[2] + (r[2] - p[2]) * f;
			}
			F.HG[o] = hx;
			F.HG[o + 1] = hy;
			F.HG[o + 2] = hz;
			if (g.face) {
				const u = i ? [F.HG[o - 3], F.HG[o - 2], F.HG[o - 1]] : a;
				const d = [hx - u[0], hy - u[1], hz - u[2]];
				const m = len3(...d) || 1;
				F.KEEP[o] = ((-d[1] * d[0]) / m / m) * G;
				F.KEEP[o + 1] = (1 - (d[1] / m) ** 2) * G;
				F.KEEP[o + 2] = ((-d[1] * d[2]) / m / m) * G;
			}
			F.line[q] = g.small ? g.spring : ((7.5 - 4.5 * long) * (1 - t) + 3.6 * (1 - long) + 1.1) ** 2;
		}
	}

	const basis = (g, s, w, K) => {
		const u = min(g.n + 0.5, (s / g.L) * g.n);
		const i = min(g.n, floor(u));
		const t = u - i;
		const B = [
			(1 - t) ** 3 / 6,
			(3 * t ** 3 - 6 * t * t + 4) / 6,
			(-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
			t ** 3 / 6,
		];
		const add = (q, v) => {
			if (q === 0) return;
			if (q < 0) return add(-q, -v);
			if (q > g.n) {
				const m = q - g.n;
				add(g.n, v * (1 + m));
				if (g.n > 1) add(g.n - 1, -v * m);
				return;
			}
			K.set(g.o + q - 1, (K.get(g.o + q - 1) || 0) + v);
		};
		B.forEach((v, e) => add(i - 1 + e, v * w));
		return K;
	};
	const shares = (r, s) => {
		const K = new Map();
		for (const [g, w] of r.by) basis(g, s, w, K);
		return [...K].filter(e => abs(e[1]) > 0.002);
	};
	const dice = k => {
		const v = Math.sin(k * 127.1 + 11.7) * 43758.5;
		return v - floor(v);
	};
	for (const r of F.runs) {
		r.own = r.by.length > 1 || r.back >= 0 ? dice(F.runs.indexOf(r)) * 2 - 1 : 0;
		r.K = r.c.map((_, i) => {
			const l = shares(r, r.arc[i + 1]);
			return {
				q: Int32Array.from(l, e => e[0] * 3),
				w: Float64Array.from(l, e => e[1]),
				soft: r.by[0][0].face ? 0 : ss(0, 0.22 * hs, r.arc[i + 1]),
				t: r.arc[i + 1] / r.L,
			};
		});
		r.mask =
			PART.HEAD |
			PART.NECK |
			PART.CHEST |
			PART.ARMS |
			(r.L > 0.28 * hs ? PART.FORES | PART.HANDS | PART.HIPS : 0) |
			(r.line[r.n][1] + r.h.at[1] < (r.hair ? 0.95 : 1.3) * hs ? PART.THIGHS : 0);
	}
	// points on the outer side of the hair that lies closest to the body, every few centimetres
	const nr = new Map(av.skel.bones.map((b, i) => [b.name, i]));
	const who = new Map();
	const cells = new Map();
	const mz = (J.J_Bip_C_Hips[2] + J.J_Bip_C_UpperChest[2]) / 2;
	const hd = J.J_Bip_C_Head;
	const neck = J.J_Bip_C_Neck[1];
	for (const c of C) {
		const i = nr.get(c.id);
		if (i !== undefined) who.set(i, c);
	}
	for (const p of av.list) {
		if ((p.kind !== 'hair' && !/^(neck|top|outer)$/.test(p.key)) || !p.idx?.length) continue;
		for (let v = 0; v < p.n; v++) {
			let sum = 0;
			let w = 0;
			let c = null;
			let own = 0;
			for (let e = v * 4; e < v * 4 + 4; e++) {
				sum += p.sw[e];
				const q = who.get(p.si[e]);
				if (q) {
					own += p.sw[e];
					if (p.sw[e] > w) {
						w = p.sw[e];
						c = q;
					}
				}
			}
			if (!c) {
				if (
					p.kind === 'hair' &&
					F.cap.length < 900 &&
					v % 5 === 0 &&
					p.pos[v * 3 + 1] > hd[1] + 0.02 &&
					p.pos[v * 3 + 2] < hd[2] + 0.03
				)
					F.cap.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]);
				continue;
			}
			if (own < sum * 0.7) continue;
			const r = F.runs[c.run];
			if (r.by[0][0].small) continue;
			const pos = [p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]];
			const high = pos[1] > neck + 0.05;
			const x = pos[0];
			const z = pos[2] - (high ? hd[2] : mz);
			const y = high ? pos[1] - hd[1] - 0.08 : 0;
			const l = len3(x, y, z) || 1;
			const N3 = p.nor;
			if ((N3[v * 3] * x + N3[v * 3 + 1] * y + N3[v * 3 + 2] * z) / l < 0.2) continue;
			const a = r.line[c.no];
			const b = r.line[c.no + 1];
			const t =
				[0, 1, 2].reduce((s, e) => s + (pos[e] - r.h.at[e] - a[e]) * (b[e] - a[e]), 0) / (c.len * c.len);
			const s = r.arc[c.no] + t * c.len;
			if (s < 0.05) continue;
			const mid = [0, 1, 2].map(e => a[e] + (b[e] - a[e]) * t + r.h.at[e]);
			const turn = (pos[2] - mid[2]) * x - (pos[0] - mid[0]) * z;
			const key = c.run * 256 + floor(s / (0.085 * hs)) * 2 + (turn > 0 ? 1 : 0);
			(cells.get(key) || cells.set(key, []).get(key)).push([l, s, pos, r]);
		}
	}
	for (const l of cells.values()) {
		l.sort((a, b) => a[0] - b[0]);
		const [, s, pos, r] = l[floor(l.length * 0.1)];
		const K = shares(r, s);
		const s2 = K.reduce((m, e) => m + e[1] * e[1], 0);
		if (s2 < 0.02) continue;
		F.T.push({
			r,
			q: Int32Array.from(K, e => e[0] * 3),
			w: Float64Array.from(K, e => e[1]),
			s: min(4, 1 / s2),
			soft: r.by[0][0].face ? 0 : ss(0, 0.22 * hs, s),
			pos,
			a: pos.map((v, e) => v - r.h.at[e]),
			deep: 0,
			near: 0,
			n: [0, 0, 0],
			on: false,
			x: [0, 0, 0],
			side: r.by[0][0].side,
		});
	}
}
const P0 = { x: 0, y: 0, z: 0 };
export function flow(S, dt) {
	const F = S.fl;
	if (!F?.N) return;
	const shape = shapeOf(S.av);
	const { P, O, V, HM, HG, HW, TG, KEEP, FIX, D, DS, DL, len, line, guides, runs, heads, T } = F;
	const d = S.t3;
	const rest = S.t5;
	const q1 = S.q1;
	const q2 = S.q2;
	const am = S.amount;
	const V3 = d.constructor;
	const root = S.av.root.matrixWorld;
	shape.grow();
	if (F.ready !== shape.made) {
		F.ready = shape.made;
		if (shape.made & PART.HEAD && !F.shell) {
			const l = [];
			for (let i = 0; i < F.cap.length; i += 3)
				l.push(shape.atRest(F.cap[i], F.cap[i + 1], F.cap[i + 2], PART.HEAD));
			l.sort((a, b) => a - b);
			F.shell = l.length ? min(0.026, max(SKIN, l[floor(l.length * 0.7)])) : SKIN;
		}
		for (const t of T) {
			t.deep = max(-0.06, min(0, shape.atRest(t.pos[0], t.pos[1], t.pos[2], t.r.mask & ~PART.HEAD) - SKIN));
			t.deepH = max(
				-0.08,
				min(
					0,
					shape.atRest(t.pos[0], t.pos[1], t.pos[2], PART.HEAD) -
						(t.skin = t.r.by[0][0].face ? 0.006 : F.shell),
				),
			);
		}
	}
	// the head as the hair feels it: where it is on the figure, without the shake of single steps
	const rp = S.t4;
	const rq = q1;
	root.decompose(rp, rq, d);
	const rs = d.x || 1;
	const ir = q2.copy(rq).invert();
	const soft = 1 - exp(-dt / FEEL.calm);
	for (const h of heads) {
		h.b.matrixWorld.decompose(h.np, h.nq, d);
		h.s = d.x;
		const p = (h.tp ||= new V3());
		const q = (h.tq ||= rq.clone());
		p.copy(h.np).sub(rp).applyQuaternion(ir);
		q.copy(ir).multiply(h.nq);
		if (!h.known) {
			h.mp.copy(p);
			h.mq.copy(q);
		} else {
			h.lp.copy(h.fp);
			h.lq.copy(h.fq);
			h.mp.lerp(p, soft);
			h.mq.slerp(q, soft);
			const l = h.mp.distanceTo(p);
			const a = h.mq.angleTo(q);
			if (l > 0.022 * S.hs) h.mp.lerp(p, 1 - (0.022 * S.hs) / l);
			if (a > 0.1) h.mq.slerp(q, 1 - 0.1 / a);
		}
		h.fp.copy(h.mp).applyQuaternion(rq).add(rp);
		h.fq.copy(rq).multiply(h.mq);
		if (!h.known) {
			h.lp.copy(h.fp);
			h.lq.copy(h.fq);
		}
	}
	const fresh = !F.init || heads.some(h => !h.known);
	const n = min(6, max(1, ceil(dt / STEP - 0.01)));
	const h = dt / n;
	for (const e of heads) e.known = true;

	{
		const L = (F.last ||= [rp.x, rp.y, rp.z]);
		const U = (F.speed ||= [0, 0, 0]);
		const u = [(rp.x - L[0]) / dt, (rp.y - L[1]) / dt, (rp.z - L[2]) / dt];
		if (!fresh) {
			const x = u[0] - U[0];
			const y = u[1] - U[1];
			const z = u[2] - U[2];
			const a = len3(x, y, z);
			const most = FEEL.jolt * rs * dt;
			if (a > most) {
				const k = 1 - most / a;
				for (let o = 0; o < V.length; o += 3) {
					V[o] += x * k;
					V[o + 1] += y * k;
					V[o + 2] += z * k;
				}
			}
		}
		L[0] = rp.x;
		L[1] = rp.y;
		L[2] = rp.z;
		F.speed = u;
	}
	// going down, hair lifts a little and drops back: it has weight
	for (const e of heads) {
		const u = (e.tp.y - (e.ly ?? e.tp.y)) / dt;
		const y = u - (e.uy ?? u);
		const my = FEEL.jolt * 0.4 * rs * dt;
		e.ly = e.tp.y;
		e.uy = u;
		if (!fresh && y < -my)
			for (const g of guides)
				if (g.h === e) for (let o = g.o * 3 + 1; o < (g.o + g.n) * 3; o += 3) V[o] += y + my;
	}
	const HN = shape.handsN;
	const HX = shape.hands;
	const fore = PART.FORES | PART.HANDS;
	const turn = (F.turn = ((F.turn || 0) + 1) & 3);
	const fw = S.av.bones.J_Bip_C_UpperChest.matrixWorld.elements;
	const fl = len3(fw[8], fw[9], fw[10]) || 1;
	const fx = fw[8] / fl;
	const fy = fw[9] / fl;
	const fz = fw[10] / fl;
	const busy = (F.busy ||= []);
	busy.length = 0;
	shape.between(1);

	let hh = null;
	for (const t of T) {
		const e = t.r.h;
		if (e !== hh) {
			hh = e;
			mat(M, e.nq);
			mat(M2, e.fq);
		}
		const s = e.s;
		const x = t.a[0] * s;
		const y = t.a[1] * s;
		const z = t.a[2] * s;
		const k = t.soft;
		const j = 1 - k;
		t.x[0] = (e.np.x + M[0] * x + M[1] * y + M[2] * z) * j + (e.fp.x + M2[0] * x + M2[1] * y + M2[2] * z) * k;
		t.x[1] = (e.np.y + M[3] * x + M[4] * y + M[5] * z) * j + (e.fp.y + M2[3] * x + M2[4] * y + M2[5] * z) * k;
		t.x[2] = (e.np.z + M[6] * x + M[7] * y + M[8] * z) * j + (e.fp.z + M2[6] * x + M2[7] * y + M2[8] * z) * k;
	}

	let lap = null;
	if (runs.some(r => !r.hair)) {
		const b = S.av.bones;
		const p = n => {
			const e = b['J_Bip_' + n].matrixWorld.elements;
			return [e[12], e[13], e[14]];
		};
		const a = p('L_UpperLeg');
		const c = p('R_UpperLeg');
		const k = p('L_LowerLeg');
		const l = p('R_LowerLeg');
		const A = a.map((v, e) => (v + c[e]) / 2);
		const X = a.map((v, e) => (k[e] + l[e]) / 2 - A[e]);
		const L = len3(...X) || 1;
		const Z = a.map((v, e) => c[e] - v);
		const w = len3(...Z) || 1;
		const kw = len3(k[0] - l[0], k[1] - l[1], k[2] - l[2]);
		for (let e = 0; e < 3; e++) {
			X[e] /= L;
			Z[e] /= w;
		}
		const U = [X[1] * Z[2] - X[2] * Z[1], X[2] * Z[0] - X[0] * Z[2], X[0] * Z[1] - X[1] * Z[0]];
		if (U[1] < 0) for (let e = 0; e < 3; e++) U[e] = -U[e];
		if (X[1] > -0.55 && kw < 0.34 * S.hs) lap = { A, X, Z, U, L, w: w / 2, k: kw / 2 };
	}
	for (let i = 0; i < n; i++) {
		const f = (i + 1) / n;
		const lastly = i === n - 1;
		for (const g of guides) {
			const e = g.h;
			const s = e.s;
			const a0 = g.o;
			const a1 = a0 + g.n;
			const q = rest;
			const W = (F.W ||= q1.clone()).slerpQuaternions(e.lq, e.fq, f);
			const m = mat(M, W);
			const bx = e.lp.x + (e.fp.x - e.lp.x) * f;
			const by = e.lp.y + (e.fp.y - e.lp.y) * f;
			const bz = e.lp.z + (e.fp.z - e.lp.z) * f;
			const r0 = g.home[0];
			const Ax = bx + (m[0] * r0[0] + m[1] * r0[1] + m[2] * r0[2]) * s;
			const Ay = by + (m[3] * r0[0] + m[4] * r0[1] + m[5] * r0[2]) * s;
			const Az = bz + (m[6] * r0[0] + m[7] * r0[1] + m[8] * r0[2]) * s;
			g.A = [Ax, Ay, Az];
			g.up = m[4];
			const fh = g.face ? len3(m[2], m[8], 0) : 0;
			const hang = fh > 0.2 ? 0.9 * ss(0.3, 0.7, m[4]) : 0;
			const yz = hang ? m[8] / fh : 1;
			const yx = hang ? m[2] / fh : 0;
			const c1 = g.damp * h;
			const air = FEEL.air * h;
			const tight = 1.7 - 0.7 * am;
			for (let k = a0; k < a1; k++) {
				const o = k * 3;
				const x = HM[o] * s;
				const y = HM[o + 1] * s;
				const z = HM[o + 2] * s;
				const hx = bx + m[0] * x + m[1] * y + m[2] * z;
				const hy = by + m[3] * x + m[4] * y + m[5] * z;
				const hz = bz + m[6] * x + m[7] * y + m[8] * z;
				let tx = hx;
				let ty = hy;
				let tz = hz;
				if (hang) {
					const w = hang * ss(0.05, 0.5, (k - a0 + 1) / g.n);
					const u = (HG[o] - r0[0]) * s;
					const v = (HG[o + 1] - r0[1]) * s;
					const q = (HG[o + 2] - r0[2]) * s;
					tx += (Ax + yz * u + yx * q - hx) * w;
					ty += (Ay + v - hy) * w;
					tz += (Az - yx * u + yz * q - hz) * w;
				}
				TG[o] = tx;
				TG[o + 1] = ty;
				TG[o + 2] = tz;
				if (fresh) {
					P[o] = HW[o] = hx;
					P[o + 1] = HW[o + 1] = hy;
					P[o + 2] = HW[o + 2] = hz;
					V[o] = V[o + 1] = V[o + 2] = 0;
				}
				const kx = KEEP[o];
				const ky = KEEP[o + 1];
				const kz = KEEP[o + 2];
				const w = line[k] * tight;
				const iz = 1 / (1 + c1 + air + w * h * h);
				O[o] = P[o];
				O[o + 1] = P[o + 1];
				O[o + 2] = P[o + 2];
				let vx =
					(V[o] + ((hx - HW[o]) / h) * c1 + ((tx - P[o]) * w + m[0] * kx + m[1] * ky + m[2] * kz) * h) * iz;
				let vy =
					(V[o + 1] +
						((hy - HW[o + 1]) / h) * c1 +
						((ty - P[o + 1]) * w + m[3] * kx + m[4] * ky + m[5] * kz - G) * h) *
					iz;
				let vz =
					(V[o + 2] +
						((hz - HW[o + 2]) / h) * c1 +
						((tz - P[o + 2]) * w + m[6] * kx + m[7] * ky + m[8] * kz) * h) *
					iz;
				const sp = len3(vx, vy, vz);
				if (sp > 7) {
					vx *= 7 / sp;
					vy *= 7 / sp;
					vz *= 7 / sp;
				}
				P[o] += vx * h;
				P[o + 1] += vy * h;
				P[o + 2] += vz * h;
				HW[o] = hx;
				HW[o + 1] = hy;
				HW[o + 2] = hz;
			}
			// no sharp bend: the swing itself is kept round, whatever shape the lock was drawn in
			const b0 = FEEL.bend * h;
			const b = b0 / (1 + b0);
			for (let k = a0; k < a1 - 1; k++)
				for (let e = 0; e < 3; e++) {
					const o = k * 3 + e;
					const a = k > a0 ? P[o - 3] - HW[o - 3] : 0;
					const c = (a + P[o + 3] - HW[o + 3] - 2 * (P[o] - HW[o])) * b;
					P[o] += c * 0.5;
					P[o + 3] -= c * 0.25;
					if (k > a0) P[o - 3] -= c * 0.25;
				}
			for (let it = 0; it < 3; it++)
				for (let k = a0; k < a1; k++) {
					const o = k * 3;
					const u = o - 3;
					const top = k === a0;
					const x = P[o] - (top ? Ax : P[u]);
					const y = P[o + 1] - (top ? Ay : P[u + 1]);
					const z = P[o + 2] - (top ? Az : P[u + 2]);
					const l = len3(x, y, z) || 1e-6;
					const e = ((l - len[k] * s) / l) * (top ? 1 : 0.5);
					P[o] -= x * e;
					P[o + 1] -= y * e;
					P[o + 2] -= z * e;
					if (!top) {
						P[u] += x * e;
						P[u + 1] += y * e;
						P[u + 2] += z * e;
					}
				}
		}

		for (const g of guides) {
			if (!g.face) continue;
			const s = g.h.s;
			g.hit = (g.hit || 0) * exp(-h / 0.15);
			const tip = 1 + 6 * max(0, 0.75 - g.up) + 3 * g.hit;
			for (let k = 0; k < g.n; k++) {
				const o = (g.o + k) * 3;
				const t = (k + 1) / g.n;
				const most = 0.03 * s * S.hs * t ** 1.6 * tip;
				const x = P[o] - TG[o];
				const y = P[o + 1] - TG[o + 1];
				const z = P[o + 2] - TG[o + 2];
				const l = len3(x, y, z);
				if (l < most * 0.5) continue;
				const e = 1 - (most * (0.5 + 0.5 * (1 - exp(-(l - most * 0.5) / (most * 0.5))))) / l;
				P[o] -= x * e;
				P[o + 1] -= y * e;
				P[o + 2] -= z * e;
			}
		}
		// neighbours lie on each other: what one does, the next one does too
		const tie = 1 - exp(-FEEL.tie * h);
		for (const g of guides)
			for (const g2 of g.ties)
				for (let k = 0; k < min(g.n, g2.n); k++) {
					const a = (g.o + k) * 3;
					const b = (g2.o + k) * 3;
					const x = P[a] - HW[a] - P[b] + HW[b];
					const y = P[a + 1] - HW[a + 1] - P[b + 1] + HW[b + 1];
					const z = P[a + 2] - HW[a + 2] - P[b + 2] + HW[b + 2];
					const l = len3(x, y, z);
					const most = (0.012 + (0.14 * g.L * (k + 1)) / g.n) * g.h.s;
					const w = max(tie, l > most ? ((l - most) / l) * 0.6 : 0) * 0.5;
					P[a] -= x * w;
					P[a + 1] -= y * w;
					P[a + 2] -= z * w;
					P[b] += x * w;
					P[b + 1] += y * w;
					P[b + 2] += z * w;
				}
		// the outer side of the locks against body, hands, cloth and tails
		if (!i)
			for (let j = 0; j < T.length; j++) {
				const t = T[j];
				if (t.near ? (j + turn) & 1 : (j & 3) !== turn) {
					if (t.near) busy.push(t);
					continue;
				}
				let x = t.x[0];
				let y = t.x[1];
				let z = t.x[2];
				for (let e = 0; e < t.q.length; e++) {
					const o = t.q[e];
					const w = t.w[e];
					x += (P[o] - HW[o]) * w;
					y += (P[o + 1] - HW[o + 1]) * w;
					z += (P[o + 2] - HW[o + 2]) * w;
				}
				t.near = shape.near(x, y, z, HN ? t.r.mask & ~fore : t.r.mask, 0.06);
				if (t.near) busy.push(t);
				else t.on = false;
			}
		for (let j = 0; j < busy.length; j++) {
			const t = busy[j];
			const s = t.r.h.s;
			let x = t.x[0];
			let y = t.x[1];
			let z = t.x[2];
			for (let e = 0; e < t.q.length; e++) {
				const o = t.q[e];
				const w = t.w[e];
				x += (P[o] - HW[o]) * w;
				y += (P[o + 1] - HW[o + 1]) * w;
				z += (P[o + 2] - HW[o + 2]) * w;
			}
			let px = 0;
			let py = 0;
			let pz = 0;
			let D0 = shape.at(x, y, z, out, t.near & ~PART.HEAD);
			let e0 = (SKIN + t.deep) * s - D0;
			if (t.near & PART.HEAD) {
				const ox = out[0];
				const oy = out[1];
				const oz = out[2];
				const Dh = shape.at(x, y, z, out, PART.HEAD);
				const e1 = (t.skin + t.deepH) * s - Dh;
				if (Dh < 0.035 && (e1 > e0 || D0 > 0.034)) {
					D0 = Dh;
					e0 = e1;
				} else {
					out[0] = ox;
					out[1] = oy;
					out[2] = oz;
				}
			}
			if (D0 > 0.034) t.on = false;
			else {
				let nx = out[0];
				let ny = out[1];
				let nz = out[2];
				const c = (nx * fx + ny * fy + nz * fz) * t.side;
				if (t.side && c < 0) {
					nx -= fx * t.side * c * 1.4;
					ny -= fy * t.side * c * 1.4;
					nz -= fz * t.side * c * 1.4;
					const l = len3(nx, ny, nz) || 1;
					nx /= l;
					ny /= l;
					nz /= l;
				}
				const N = t.n;
				if (!t.on) {
					t.on = true;
					N[0] = nx;
					N[1] = ny;
					N[2] = nz;
				} else {
					const k = 1 - exp(-14 * h);
					N[0] += (nx - N[0]) * k;
					N[1] += (ny - N[1]) * k;
					N[2] += (nz - N[2]) * k;
					const l = len3(N[0], N[1], N[2]);
					if (l > 0.2) {
						N[0] /= l;
						N[1] /= l;
						N[2] /= l;
					}
				}
				if (e0 > 0) {
					const e = min(e0, 0.03 * s);
					px = N[0] * e;
					py = N[1] * e;
					pz = N[2] * e;
				}
			}
			if (lap && !t.r.hair) {
				const { A, X, Z, U, L } = lap;
				const a = x - A[0];
				const b = y - A[1];
				const c = z - A[2];
				const u = a * X[0] + b * X[1] + c * X[2];
				const v = a * Z[0] + b * Z[1] + c * Z[2];
				const h0 = a * U[0] + b * U[1] + c * U[2];
				const w = lap.w + (lap.k - lap.w) * cl(u / L);
				if (u > 0.01 && u < L * 1.04 && abs(v) < w + 0.05 && h0 > -0.22) {
					const m = abs(v) < w ? (v < 0 ? -w : w) - v : 0;
					const up = h0 < 0.02 ? 0.02 - h0 : 0;
					const D2 = shape.at(
						x + Z[0] * m + U[0] * up,
						y + Z[1] * m + U[1] * up,
						z + Z[2] * m + U[2] * up,
						null,
						PART.THIGHS,
					);
					const e = min(0.04, SKIN * s - D2 + up);
					if (e > 0) {
						px = U[0] * e;
						py = U[1] * e;
						pz = U[2] * e;
					}
				}
			}
			for (let a = 0; a < HN * 7; a += 7) {
				const ex = HX[a + 3] - HX[a];
				const ey = HX[a + 4] - HX[a + 1];
				const ez = HX[a + 5] - HX[a + 2];
				const wx = x - HX[a];
				const wy = y - HX[a + 1];
				const wz = z - HX[a + 2];
				if (wx * wx + wy * wy + wz * wz > 0.12) continue;
				const u = cl((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1));
				const gx = wx - ex * u;
				const gy = wy - ey * u;
				const gz = wz - ez * u;
				const l = len3(gx, gy, gz);
				const g = HX[a + 6] + 0.003 - l;
				if (g <= 0 || l < 1e-5) continue;
				const q = min(g, 0.03) / l;
				px += gx * q;
				py += gy * q;
				pz += gz * q;
			}
			if (lastly && S.sheets.list.length && (t.r.hair || !t.r.c[0].lies)) {
				const p = (t.p ||= { p: new V3(), th: -0.006 });
				p.p.set(x + px, y + py, z + pz);
				S.sheets.lift(p);
				px = p.p.x - x;
				py = p.p.y - y;
				pz = p.p.z - z;
			}
			if (!(px || py || pz)) continue;
			if (D0 < 0.034 && !(t.near & PART.HEAD)) t.r.by[0][0].hit = 1;
			const k = t.s * 0.5;
			const mu = 0.06;
			for (let e = 0; e < t.q.length; e++) {
				const o = t.q[e];
				const w = t.w[e] * k;
				P[o] += px * w;
				P[o + 1] += py * w;
				P[o + 2] += pz * w;
				O[o] += px * w * 0.9 + (P[o] - O[o]) * mu * abs(t.w[e]);
				O[o + 1] += py * w * 0.9 + (P[o + 1] - O[o + 1]) * mu * abs(t.w[e]);
				O[o + 2] += pz * w * 0.9 + (P[o + 2] - O[o + 2]) * mu * abs(t.w[e]);
			}
		}
		for (const g of guides) {
			const s = g.h.s;
			const a0 = g.o;
			const a1 = a0 + g.n;
			const A = g.A;
			const c = (g.c ||= runs.find(r => r.by[0][0] === g)?.c[0] || F.c[0]);
			for (let k = a0; k < a1; k++) {
				const o = k * 3;
				if (c.meets?.length || (lastly && c.lies)) {
					const y = (g.p ||= { p: new V3(), th: 0.004, meets: c.meets, side: c.side, s: 1, len: len[k] });
					y.s = s;
					y.p.set(P[o], P[o + 1], P[o + 2]);
					if (c.meets?.length) S.apart(y, f);
					else S.carry(y);
					P[o] = y.p.x;
					P[o + 1] = y.p.y;
					P[o + 2] = y.p.z;
				}
				const low = S.floor + 0.008 * s;
				if (P[o + 1] < low) {
					P[o + 1] = low;
					O[o] += (P[o] - O[o]) * 0.2;
					O[o + 2] += (P[o + 2] - O[o + 2]) * 0.2;
				}
				// the length, once more from the root outward: what the lower end could not follow slows the upper one
				const top = k === a0;
				const u = o - 3;
				const ax = top ? A[0] : P[u];
				const ay = top ? A[1] : P[u + 1];
				const az = top ? A[2] : P[u + 2];
				const x = P[o] - ax;
				const y = P[o + 1] - ay;
				const z = P[o + 2] - az;
				const q = (len[k] * s) / (len3(x, y, z) || 1e-6);
				FIX[o] = ax + x * q - P[o];
				FIX[o + 1] = ay + y * q - P[o + 1];
				FIX[o + 2] = az + z * q - P[o + 2];
				P[o] += FIX[o];
				P[o + 1] += FIX[o + 1];
				P[o + 2] += FIX[o + 2];
			}
			const ih = 1 / h;
			const b0 = 9 * h;
			const b = b0 / (1 + b0);
			for (let e = a0 * 3; e < a1 * 3; e++) {
				V[e] = (P[e] - O[e] - (e + 3 < a1 * 3 ? FIX[e + 3] * 0.85 : 0)) * ih;
				if (!(abs(V[e]) < 1e5)) {
					V[e] = 0;
					P[e] = HW[e];
				}
			}
			for (let e = 0; e < 3; e++) {
				let was = 0;
				for (let k = a0; k < a1; k++) {
					const o = k * 3 + e;
					const v = V[o];
					const w = V[min(a1 - 1, k + 1) * 3 + e];
					if (k > a0) V[o] = v + ((was + w) * 0.5 - v) * b;
					was = v;
				}
			}
		}
	}
	// the swing as it is shown, and the same a little later for what single locks have of their own
	const kS = fresh ? 1 : 1 - exp(-dt / FEEL.show);
	const kL = fresh ? 1 : 1 - exp(-dt / FEEL.late);
	for (let e = 0; e < P.length; e++) {
		D[e] = P[e] - HW[e];
		DS[e] += (D[e] - DS[e]) * kS;
		DL[e] += (DS[e] - DL[e]) * kL;
	}
	hh = null;
	for (const r of runs) {
		const e = r.h;
		const s = e.s;
		if (e !== hh) {
			hh = e;
			mat(M, e.nq);
			mat(M2, e.fq);
		}
		const l0 = r.line[0];
		const own = r.own * FEEL.own;
		const big = 1 + r.own * 0.05;
		let up = e.nq;
		let ax = e.np.x + (M[0] * l0[0] + M[1] * l0[1] + M[2] * l0[2]) * s;
		let ay = e.np.y + (M[3] * l0[0] + M[4] * l0[1] + M[5] * l0[2]) * s;
		let az = e.np.z + (M[6] * l0[0] + M[7] * l0[1] + M[8] * l0[2]) * s;
		for (let k = 0; k < r.n; k++) {
			const c = r.c[k];
			const B = r.K[k];
			const a = r.line[k + 1];
			const x0 = a[0] * s;
			const y0 = a[1] * s;
			const z0 = a[2] * s;
			const j = B.soft;
			const i = 1 - j;
			const late = max(0, own) * B.t * B.t;
			const much = 1 + (big - 1) * B.t;
			let x =
				(e.np.x + M[0] * x0 + M[1] * y0 + M[2] * z0) * i +
				(e.fp.x + M2[0] * x0 + M2[1] * y0 + M2[2] * z0) * j;
			let y =
				(e.np.y + M[3] * x0 + M[4] * y0 + M[5] * z0) * i +
				(e.fp.y + M2[3] * x0 + M2[4] * y0 + M2[5] * z0) * j;
			let z =
				(e.np.z + M[6] * x0 + M[7] * y0 + M[8] * z0) * i +
				(e.fp.z + M2[6] * x0 + M2[7] * y0 + M2[8] * z0) * j;
			for (let t = 0; t < B.q.length; t++) {
				const o = B.q[t];
				const w = B.w[t] * much;
				x += (DS[o] + (DL[o] - DS[o]) * late) * w;
				y += (DS[o + 1] + (DL[o + 1] - DS[o + 1]) * late) * w;
				z += (DS[o + 2] + (DL[o + 2] - DS[o + 2]) * late) * w;
			}
			d.set(x - ax, y - ay, z - az).normalize();
			ax = x;
			ay = y;
			az = z;
			rest.copy(c.dir).applyQuaternion(c.rest).applyQuaternion(up);
			const w = c.wq.setFromUnitVectors(rest, d).multiply(up).multiply(c.rest);
			c.b.quaternion.copy(q2.copy(up).invert()).multiply(w).normalize();
			c.b.updateWorldMatrix(false, false);
			(c.p ||= new V3()).set(x, y, z);
			up = w;
		}
	}
	F.init = true;
}
export function rested(S) {
	const F = S.fl;
	if (!F) return;
	F.init = false;
	for (const h of F.heads || []) h.known = false;
}
