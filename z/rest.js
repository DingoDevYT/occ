// Lays a stiff thing (bag, badge, bow, radio) on what is really worn under it, once everybody is dressed and shaped
import { H, clamp, lerp, smooth } from './avatar.js';
const { sin, cos, abs, min, max, hypot, floor, round, atan2 } = Math;
const C = 0.009;
const MOVES = new WeakMap();
const ARM = /_(UpperArm|LowerArm|Hand|Index|Middle|Ring|Little|Thumb)/;
const HEAD = /C_Head|_Face|Hair|Eye/;
const dom = new WeakMap();
// what a point mostly follows: 1 arm, 2 head, 0 the rest
const kinds = p => {
	let K = dom.get(p.si);
	if (!K) {
		const a = p.ids.map(n => (ARM.test(n) ? 1 : HEAD.test(n) ? 2 : 0));
		K = new Uint8Array(p.n);
		for (let v = 0; v < p.n; v++) {
			const s = [0, 0, 0];
			for (let e = v * 4; e < v * 4 + 4; e++) s[a[p.si[e]]] += p.sw[e];
			K[v] = s[1] > 0.5 ? 1 : s[2] > 0.5 ? 2 : 0;
		}
		dom.set(p.si, K);
	}
	return K;
};
const foot = (p, v) =>
	[0, 1, 2].map(k => p.pos[v * 3 + k] - p.rest[v * 3 + k] + (p.base ? p.base[v * 3 + k] : p.rest[v * 3 + k]));

// Points of the clothes in the frame of the piece: s across, y up, k outwards
function ground(p, list, fr, box, back) {
	const T = new Map();
	const stop = [];
	const tail = [];
	const key = (s, y) => (floor(s / C) + 512) * 1024 + floor(y / C) + 512;
	const put = (M, s, y, k) => {
		const q = key(s, y);
		if (!(M.get(q) >= k)) M.set(q, k);
	};
	for (const q of list) {
		if (q === p || !q.idx.length || q.key === p.key) continue;
		const cloth = q.kind === 'cloth';
		const body = q.key === 'body' && q.kind === 'skin';
		const t = q.key === 'tail' || q.part?.key === 'tail';
		const head = q.space === 'head' && (q.kind === 'skin' || /headfur|headform/.test(q.key));
		if (
			(t && !back) ||
			(head && !back) ||
			(!t &&
				!head &&
				!body &&
				!(
					cloth &&
					q.space !== 'head' &&
					(/^(top|outer|legs|belt|apron|armour|braces|socks|tights)$/.test(q.key) ||
						(back && q.key === 'cape' && !q.trim) ||
						(back && q.key === 'back' && p.key === 'backpiece' && !q.soft) ||
						(q.trim && q.seated && !q.float && q.reg !== 'arm' && (q.layer || 0) < (p.layer || 9)))
				))
		)
			continue;
		const X = q.pos;
		const I = q.idx;
		const K = head ? null : kinds(q);
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, d] = [I[i], I[i + 1], I[i + 2]];
			const kd = head ? 2 : K[a];
			if (kd === 1 || (!head && (K[b] === 1 || K[d] === 1))) continue;
			const P = [a, b, d].map(v => fr.to(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]));
			if (
				max(P[0][0], P[1][0], P[2][0]) < box[0] ||
				min(P[0][0], P[1][0], P[2][0]) > box[1] ||
				max(P[0][1], P[1][1], P[2][1]) < box[2] ||
				min(P[0][1], P[1][1], P[2][1]) > box[3] ||
				max(P[0][2], P[1][2], P[2][2]) < -0.4
			)
				continue;
			const e = max(
				hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]),
				hypot(P[0][0] - P[2][0], P[0][1] - P[2][1]),
				hypot(P[1][0] - P[2][0], P[1][1] - P[2][1]),
			);
			const n = clamp(Math.ceil(e / C), 1, 8);
			const soft = q.hold && q.hold[a] && back;
			for (let u = 0; u <= n; u++)
				for (let v = 0; v <= n - u; v++) {
					const f = u / n;
					const g = v / n;
					const h = 1 - f - g;
					const s = P[0][0] * h + P[1][0] * f + P[2][0] * g;
					const y = P[0][1] * h + P[1][1] * f + P[2][1] * g;
					const k = P[0][2] * h + P[1][2] * f + P[2][2] * g;
					if (kd === 2) stop.push([s, y, k, 1]);
					else if (soft) stop.push([s, y, k, 0.35]);
					else if (t) tail.push([s, y, k, 1]);
					else put(T, s, y, k);
				}
		}
	}
	const at = (s, y) => {
		const i = floor(s / C) + 512;
		const j = floor(y / C) + 512;
		let b = T.get(i * 1024 + j);
		if (b !== undefined) return b;
		for (const [a, c] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		]) {
			const v = T.get((i + a) * 1024 + j + c);
			if (v !== undefined && !(b >= v)) b = v;
		}
		return b;
	};
	return { at, stop, tail, size: T.size };
}

// One stiff piece: V its points. Returns the move as a function of a point and of a direction
function lay(p, V, list, o) {
	const f0 = o.back
		? (() => {
				const c = [0, 0, 0];
				for (const v of V) for (let k = 0; k < 3; k++) c[k] += p.pos[v * 3 + k] / V.length;
				return c;
			})()
		: foot(p, V[0]);
	const mid = V.reduce(
		(s, v) => [
			s[0] + p.pos[v * 3] / V.length,
			s[1] + p.pos[v * 3 + 1] / V.length,
			s[2] + p.pos[v * 3 + 2] / V.length,
		],
		[0, 0, 0],
	);
	const cz = o.cz(f0[1]);
	const a = o.back ? Math.PI : atan2(f0[0], f0[2] - cz);
	const n = [sin(a), 0, cos(a)];
	const x = [cos(a), 0, -sin(a)];
	const O = [mid[0], mid[1], mid[2]];
	const fr = {
		to: (X, Y, Z) => [(X - O[0]) * x[0] + (Z - O[2]) * x[2], Y - O[1], (X - O[0]) * n[0] + (Z - O[2]) * n[2]],
	};
	const Q = V.map(v => fr.to(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]));
	const lo = [9, 9, 9];
	const hi = [-9, -9, -9];
	for (const q of Q)
		for (let k = 0; k < 3; k++) {
			lo[k] = min(lo[k], q[k]);
			hi[k] = max(hi[k], q[k]);
		}
	// the side towards the body, square by square, and how thick the piece is there
	const under = new Map();
	for (const q of Q) {
		const k = (floor(q[0] / C) + 512) * 1024 + floor(q[1] / C) + 512;
		const u = under.get(k);
		if (!u) under.set(k, [q[0], q[1], q[2], q[2]]);
		else {
			if (q[2] < u[2]) {
				u[0] = q[0];
				u[1] = q[1];
				u[2] = q[2];
			}
			u[3] = max(u[3], q[2]);
		}
	}
	let U = [...under.values()];
	if (U.length > 260) {
		const st = U.length / 260;
		U = Array.from({ length: 260 }, (_, i) => U[floor(i * st)]);
	}
	const G = ground(p, list, fr, [lo[0] - 0.03, hi[0] + 0.03, lo[1] - 0.13, hi[1] + 0.13], o.back);
	if (G.size < 6) return null;
	const k0 = lo[2];
	const touch = U.map(u => u[2] < k0 + max(0.01, (hi[2] - lo[2]) * 0.18));
	const fit = (th, ph, dy, sc) => {
		const c = cos(th);
		const s = sin(th);
		const e = cos(ph);
		const g = sin(ph);
		const need = [];
		const T = [];
		U.forEach((u, i) => {
			const X = u[0] * sc;
			const Y = u[1] * sc;
			const K = (u[2] - k0) * sc;
			const y1 = Y * c - K * s;
			const k1 = Y * s + K * c;
			const x2 = X * e + k1 * g;
			const k2 = -X * g + k1 * e;
			const S = G.at(x2, y1 + dy);
			if (S === undefined) return;
			need.push(S - k2);
			if (touch[i]) T.push([k2, S]);
		});
		if (need.length < 4) return null;
		need.sort((q, r) => q - r);
		const d = need[floor((need.length - 1) * 0.965)];
		const off = T.map(([k, S]) => min(0.05, max(0, d + k - S))).sort((q, r) => q - r);
		return {
			d,
			gap: off.length ? off.reduce((q, r) => q + r, 0) / off.length : 0.05,
			near: off[floor(off.length * 0.15)] ?? 0.05,
		};
	};
	// out of the way of the head and the hood above it and the tail below it, before anything else
	let dy = 0;
	let sc = 1;
	if (o.back && (G.stop.length || G.tail.length)) {
		const cell = new Map();
		for (const u of U)
			cell.set(floor(u[0] / 0.02) * 4096 + floor(u[1] / 0.02), [
				min(u[2], cell.get(floor(u[0] / 0.02) * 4096 + floor(u[1] / 0.02))?.[0] ?? 9),
				max(u[3], cell.get(floor(u[0] / 0.02) * 4096 + floor(u[1] / 0.02))?.[1] ?? -9),
			]);
		const first = fit(0, 0, 0, 1)?.d ?? 0;
		const hit = (P, dy, sc, pad) => {
			let w = 0;
			for (const [s, y, k, g] of P) {
				const u = cell.get(floor(s / sc / 0.02) * 4096 + floor((y - dy) / sc / 0.02));
				if (u && k > first + (u[0] - k0) * sc - pad && k < first + (u[1] - k0) * sc + pad) w += g;
			}
			return w;
		};
		let best = 1e9;
		for (const S of o.grow === 0 ? [1] : [1, 0.9, 0.8, 0.7])
			for (let i = 0; i <= 26; i++) {
				const D = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.009;
				const w =
					hit(G.stop, D, S, 0.006) * 0.004 + hit(G.tail, D, S, 0.012) * 0.02 + abs(D) * 1.1 + (1 - S) * 0.55;
				if (w < best - 1e-6) {
					best = w;
					dy = D;
					sc = S;
				}
			}
	}
	let B = null;
	const R = o.max ?? (o.back ? 0.52 : 0.45);
	const seek = (t0, p0, r, m) => {
		for (let i = -m; i <= m; i++)
			for (let j = o.back ? 0 : -m; j <= (o.back ? 0 : m); j++) {
				const th = t0 + (i / m) * r;
				const ph = p0 + (j / m) * r;
				if (abs(th) > R || abs(ph) > R) continue;
				const f = fit(th, ph, dy, sc);
				if (!f) continue;
				const w = f.gap + 0.0045 * (th * th + ph * ph) + max(0, f.d) * 0.02;
				if (!B || w < B.w) B = { ...f, w, th, ph };
			}
	};
	seek(0, 0, R, 6);
	if (!B) return null;
	seek(B.th, B.ph, R / 6, 4);
	const c = cos(B.th);
	const s = sin(B.th);
	const e = cos(B.ph);
	const g = sin(B.ph);
	const up = B.d + (o.gap ?? 0.0015);
	const turn = q => {
		const y1 = q[1] * c - q[2] * s;
		const k1 = q[1] * s + q[2] * c;
		return [q[0] * e + k1 * g, y1, -q[0] * g + k1 * e];
	};
	const out = q => [x[0] * q[0] + n[0] * q[2], q[1], x[2] * q[0] + n[2] * q[2]];
	return {
		point: P => {
			const q = fr.to(...P);
			const t = turn([q[0] * sc, q[1] * sc, (q[2] - k0) * sc]);
			const w = out([t[0], t[1] + dy, t[2] + up]);
			return [O[0] + w[0], O[1] + w[1], O[2] + w[2]];
		},
		dir: N => out(turn([N[0] * x[0] + N[2] * x[2], N[1], N[0] * n[0] + N[2] * n[2]])),
		info: { near: B.near, gap: B.gap, tilt: B.th, yaw: B.ph, dy, sc, d: up - lo[2] },
	};
}

export function rest(p, list, J, o = {}) {
	if (!p.idx.length) return;
	const uc = J[H('C_UpperChest')];
	const sp = J[H('C_Spine')];
	const hp = J[H('C_Hips')];
	const cz = y =>
		y > sp[1]
			? lerp(sp[2], uc[2], clamp((y - sp[1]) / (uc[1] - sp[1])))
			: lerp(hp[2], sp[2], clamp((y - hp[1]) / (sp[1] - hp[1])));
	if (o.back)
		for (const q of list)
			if (
				q !== p &&
				((q.key === 'cape' && !q.trim) || (p.key === 'backpiece' && q.key === 'back' && !q.soft)) &&
				q.settle
			) {
				const f = q.settle;
				q.settle = null;
				f(q, list, J);
			} // the cape first: the bag lies on it
	const live = new Set(p.idx);
	const groups = new Map();
	for (const v of live) {
		const k = o.one || !p.baseI ? 0 : p.baseI[v];
		(groups.get(k) || groups.set(k, []).get(k)).push(v);
	}
	const kept = MOVES.get(list) || MOVES.set(list, new Map()).get(list);
	const moves = [];
	p.pos = p.pos.slice();
	p.nor = p.nor.slice();
	p.sat = [];
	for (const [k, V] of groups) {
		const m = o.same ? kept.get(o.same) : lay(p, V, list, { ...o, cz });
		if (!m) continue;
		if (o.name) kept.set(o.name, m);
		moves.push([k, V, m]);
		p.sat.push(m.info);
		for (const v of V) {
			p.pos.set(m.point([p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]]), v * 3);
			p.nor.set(m.dir([p.nor[v * 3], p.nor[v * 3 + 1], p.nor[v * 3 + 2]]), v * 3);
		}
	}
	if (
		o.back &&
		moves.length &&
		list.some(q => q.key === 'cape' && !q.trim && q.kind === 'cloth' && q.idx.length)
	)
		p.onCape = 1; // the cape is held down where a pack lies on it: see solids in hull.js
	if (moves.length)
		for (const b of p.addBones || [])
			if (J[b.id]) {
				let best = moves[0];
				let d0 = 9;
				if (moves.length > 1 && p.baseU)
					for (const m of moves) {
						const d =
							abs(p.baseU[m[0] * 3] - b.at[0]) +
							abs(p.baseU[m[0] * 3 + 1] - b.at[1]) +
							abs(p.baseU[m[0] * 3 + 2] - b.at[2]);
						if (d < d0) {
							d0 = d;
							best = m;
						}
					}
				J[b.id] = best[2].point(J[b.id]);
			}
	p.seated = 1;
}

export function follow(p, list, J, gap = 0.005) {
	if (!p.idx.length) return;
	const V = [...new Set(p.idx)];
	const X = p.pos;
	const lo = [9, 9];
	const hi = [-9, -9];
	for (const v of V) {
		lo[0] = min(lo[0], -X[v * 3]);
		hi[0] = max(hi[0], -X[v * 3]);
		lo[1] = min(lo[1], X[v * 3 + 1]);
		hi[1] = max(hi[1], X[v * 3 + 1]);
	}
	const fr = { to: (x, y, z) => [-x, y, -z] };
	const G = ground(p, list, fr, [lo[0] - 0.02, hi[0] + 0.02, lo[1] - 0.02, hi[1] + 0.02], 1);
	const n = Math.ceil((hi[1] - lo[1]) / C) + 1;
	const swing = list.some(q => q.key === 'cape' && !q.trim && q.idx.length) ? 0.034 : 0.011;
	/* a cape billows further than a skirt swings */ if (G.size < 6) return;
	for (const sd of [1, -1]) {
		const own = V.filter(v => X[v * 3] * sd >= 0);
		const row = v => clamp(round((hi[1] - X[v * 3 + 1]) / C), 0, n - 1);
		const D = new Float32Array(n);
		if (!own.length) continue;
		for (const v of own) {
			const S = G.at(-X[v * 3], X[v * 3 + 1]);
			if (S !== undefined)
				D[row(v)] = max(
					D[row(v)],
					S + gap + swing * smooth(0.2, 1, row(v) / n) + X[v * 3 + 2],
				); /* more room towards the ends, where a skirt swings */
		}
		let E = D.map((d, i) => {
			let m = 0;
			for (let j = max(0, i - 2); j <= min(n - 1, i + 2); j++) m = max(m, D[j]);
			return m;
		});
		for (let i = 1; i < n; i++) E[i] = max(E[i], E[i - 1] - C * 0.35);
		for (let i = n - 2; i >= 0; i--) E[i] = max(E[i], E[i + 1] - C * 1.1);
		/* it leaves the knot in a slope, never in a step */ for (let q = 0; q < 3; q++)
			E = E.map((e, i) => max(D[i], (E[max(0, i - 1)] + e * 2 + E[min(n - 1, i + 1)]) / 4));
		const at = y => {
			const f = clamp((hi[1] - y) / C, 0, n - 1);
			const i = min(n - 2, floor(f));
			return n < 2 ? E[0] : lerp(E[i], E[i + 1], f - i);
		};
		for (const v of own) X[v * 3 + 2] -= at(X[v * 3 + 1]);
		for (const b of p.addBones || [])
			if (J[b.id] && b.at[0] * sd >= 0) J[b.id] = [J[b.id][0], J[b.id][1], J[b.id][2] - at(J[b.id][1])];
	}
}

export function underSkirt(p, list, J) {
	if (!p.idx.length) return;
	const N = 24;
	const z0 = J[H('C_Hips')][2];
	const bin = (x, z) => floor((atan2(x, z - z0) / (Math.PI * 2) + 1) * N) % N;
	const hem = new Float32Array(N).fill(9);
	for (const q of list) {
		if (
			q === p ||
			q.trim ||
			q.kind !== 'cloth' ||
			!q.idx.length ||
			!(q.key === 'legs' ? q.skirt : /^(top|outer)$/.test(q.key) && q.addBones?.length)
		)
			continue;
		for (const v of q.idx) {
			const y = q.pos[v * 3 + 1];
			if (y > J[H('L_UpperLeg')][1] || Math.abs(q.rest[v * 3]) > 0.45) continue;
			const b = bin(q.pos[v * 3], q.pos[v * 3 + 2]);
			hem[b] = min(hem[b], y);
		}
	}
	if (!hem.some(y => y < 9)) return;
	const at = v => p.pos[v * 3 + 1] > hem[bin(p.pos[v * 3], p.pos[v * 3 + 2])] + 0.055;
	const I = p.idx;
	const keep = [];
	for (let t = 0; t < I.length; t += 3)
		if (!at(I[t]) || !at(I[t + 1]) || !at(I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]);
	if (keep.length >= 3) p.idx = keep;
	else p.idx = I.slice(0, 3);
}
