// "Open it up": a ready-made belt, strap, choker or chain is read from the finished figure and becomes strips that lie where it lay
import { foot } from './strips.js';
const { hypot, min, max, abs, round, atan2, sin, cos, PI, floor, ceil } = Math;
const TAU = PI * 2;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid = l => (l.length ? [...l].sort((a, b) => a - b)[floor(l.length / 2)] : 0);

function parts(g, rest) {
	const P = (rest && g.attributes.aRest) || g.attributes.position;
	const U = g.attributes.uv;
	const I = g.index.array;
	const n = P.count;
	const f = Array.from({ length: n }, (_, i) => i);
	const F = i => {
		while (f[i] !== i) i = f[i] = f[f[i]];
		return i;
	};
	const seen = new Map();
	const C = new Map();
	for (let i = 0; i < n; i++) {
		const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => round(v * 2e4)).join();
		seen.has(k) ? (f[F(i)] = F(seen.get(k))) : seen.set(k, i);
	}
	for (let i = 0; i < I.length; i += 3) {
		f[F(I[i + 1])] = F(I[i]);
		f[F(I[i + 2])] = F(I[i]);
	}
	for (const v of new Set(I)) {
		const r = F(v);
		(C.get(r) || C.set(r, []).get(r)).push([P.getX(v), P.getY(v), P.getZ(v), U ? round(U.getX(v)) : 0]);
	}
	return [...C.values()].map(V => {
		const lo = [9, 9, 9];
		const hi = [-9, -9, -9];
		for (const p of V)
			for (let k = 0; k < 3; k++) {
				lo[k] = min(lo[k], p[k]);
				hi[k] = max(hi[k], p[k]);
			}
		const c = lo.map((v, k) => (v + hi[k]) / 2);
		return {
			V,
			c,
			reg: mid(V.map(p => p[3])),
			size: max(...hi.map((v, k) => v - lo[k])),
			hole: V.reduce((a, p) => min(a, hypot(...sub(p, c))), 9),
		};
	});
}
// the way a ring faces: the direction in which its points are spread least
function facing(V, c, open) {
	let best = [0, 1, 0];
	let d0 = 9;
	const U = open && V.length > 260 ? V.filter((_, i) => i % ceil(V.length / 260) === 0) : V;
	const say = a => {
		let s = 0;
		if (open) {
			let m = 9;
			for (const p of U) {
				const d = sub(p, c);
				const h = dot(d, a);
				m = min(m, dot(d, d) - h * h);
			}
			s = -m;
		} else s = V.reduce((x, p) => x + dot(sub(p, c), a) ** 2, 0) / V.length;
		if (s < d0) ((d0 = s), (best = a));
	};
	for (let i = 0; i <= 12; i++)
		for (let j = 0; j < 24; j++) {
			const t = ((i / 12) * PI) / 2;
			const a = (j / 24) * TAU;
			say([sin(t) * cos(a), cos(t), sin(t) * sin(a)]);
		}
	for (let r = 0.1; r > 0.004; r /= 2)
		for (let k = 0; k < 12; k++) {
			const a = (k / 12) * TAU;
			const u = nrm(crs(best, abs(best[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
			const w = crs(best, u);
			say(nrm(add(add(best, u, r * cos(a)), w, r * sin(a))));
		}
	return best;
}
const frame = (V, c, open) => {
	const n = facing(V, c, open);
	const x = nrm(
		sub(
			[0, 0, 1],
			n.map(v => v * n[2]),
		),
	);
	const y = crs(n, x);
	return {
		c,
		n,
		at: p => {
			const d = sub(p, c);
			return [atan2(dot(d, y), dot(d, x)), dot(d, n), hypot(dot(d, x), dot(d, y))];
		},
		out: a =>
			add(
				x.map(v => v * cos(a)),
				y,
				sin(a),
			),
	};
};

function straps(near, mesh, tapes, hue, free) {
	const C = parts(mesh.geometry, 1);
	const big = [...C].sort((a, b) => b.size - a.size);
	const small = C.filter(o => o.size < 0.06);
	const out = [];
	const done = [];
	for (const t of tapes) {
		const W = t.way;
		const n = W.length;
		const closed = hypot(...sub(W[0].p, W[n - 1].p)) < 0.012;
		const len = [0];
		for (let i = 1; i < n; i++) len.push(len[i - 1] + hypot(...sub(W[i].p, W[i - 1].p)));
		const T = len[n - 1];
		const N = min(22, max(6, round(T / 0.045)));
		const at = d => {
			let i = 1;
			while (i < n - 1 && len[i] < d) i++;
			const k = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
			return {
				p: add(W[i - 1].p, sub(W[i].p, W[i - 1].p), k),
				n: nrm(add(W[i - 1].n, sub(W[i].n, W[i - 1].n), k)),
			};
		};
		// the other half of a pair is the mirror of the first
		const twin = done.find(q =>
			[0, 0.5, 1].every(u => {
				const a = at(u * T).p;
				const b = q.at(u * q.T).p;
				return hypot(a[0] + b[0], a[1] - b[1], a[2] - b[2]) < 0.02;
			}),
		);
		if (twin && !closed) {
			twin.q.m = 1;
			continue;
		}
		const p = [];
		for (let i = 0; i < N; i++) {
			const e = at((closed ? i / N : i / (N - 1)) * T);
			const h = near.closest(e.p, e.n, 0.06, free);
			if (h) p.push(near.note(h));
		}
		if (p.length < N * 0.7) {
			openUp.why = 'it hangs free for too long';
			return null;
		}
		// what lies on this line: links make it a chain, a frame is its buckle
		const on = small
			.map(o => {
				let d0 = 9;
				let u = 0;
				for (let i = 0; i <= 80; i++) {
					const d = hypot(...sub(at((i / 80) * T).p, o.c));
					if (d < d0) ((d0 = d), (u = i / 80));
				}
				return { o, u, d: d0 };
			})
			.filter(e => e.d < t.w * 0.6 + 0.012);
		const links = on.length > T / 0.035;
		const bag =
			!links &&
			C.find(o => {
				if (o === big[0] || o.size < 0.034 || o.size > 0.22 || o.hole > o.size * 0.22) return 0;
				const n = facing(o.V, o.c);
				const d = o.V.map(p => dot(sub(p, o.c), n));
				return (
					max(...d) - min(...d) > 0.016 &&
					[...Array(81).keys()].some(i => hypot(...sub(at((i / 80) * T).p, o.c)) < 0.06)
				);
			});
		if (bag) {
			openUp.why = 'a bag of ' + (bag.size * 100).toFixed(1) + ' cm hangs on it';
			return null;
		}
		const q = {
			k: links ? 'chain' : 'strap',
			p,
			w: round((links ? mid(on.map(e => e.o.size)) * 0.62 : t.w) * 1e4),
			t: links ? 20 : 26,
			a: 0,
		};
		const tint = hue(links ? mid(on.map(e => e.o.reg)) : big[0].reg);
		if (closed) q.o = 1;
		if (t.slack) q.s = -30;
		q.c = [tint, tint, hue(5)];
		if (!links) {
			let knot = [];
			let best0 = 0;
			for (const e of on) {
				const g = on.filter(f => abs(f.u - e.u) * T < t.w * 0.8 + 0.01);
				const worth =
					g.length +
					(g.some(f => f.o.hole > f.o.size * 0.2) ? 20 : 0) -
					(!closed && min(e.u, 1 - e.u) * T < 0.05 ? 30 : 0);
				if (worth > best0) ((best0 = worth), (knot = g));
			}
			if (knot.length > 1) {
				const best = [...knot].sort((a, b) => b.o.size - a.o.size)[0];
				q.b = round((knot.reduce((a, e) => a + e.u, 0) / knot.length) * 100) % 100;
				q.c[2] = hue(best.o.reg);
				q.z = 90;
			}
		}
		done.push({ q, at, T });
		out.push(q);
	}
	return out.length ? out : null;
}
// what the button on the page offers: pieces that were compared with the original, before and after
export const OPENS = {
	belt: /^(belt|big|studs)$/,
	waistlay: /^belts$/,
	legstrap: /^(thigh|shin|band|cuffs|spikes)$/,
	neck: /^choker$/,
	necklace: /^(spikes|chunky)$/,
	wrist: /^(bracelet|sweat|friends)$/,
	harness: /^(braces|cross)$/,
	armour: /^harness$/,
	overskirt: /^chains$/,
};
const SHUT = { wrist: /^cord$/ }; // wound round several times
export function openUp(hero, near, id, col = [], style = '', N = 18) {
	openUp.why = '';
	if (SHUT[id]?.test(style)) {
		openUp.why = 'it is wound round several times';
		return null;
	}
	const mesh = hero.meshes.find(m => m.userData.key === id);
	const g = mesh?.geometry;
	if (!g) return null;
	const dyes =
		mesh.material?.userData?.uC?.value || mesh.material?.userData?.u?.uC?.value || mesh.userData?.uC?.value;
	const hue = r => {
		const v = dyes?.[r];
		return v?.getHexString
			? '#' + v.getHexString()
			: r === 0
				? col[0] || '#3a3f50'
				: r === 5
					? col[2] || col[1] || '#d4d8e4'
					: col[min(r, col.length - 1)] || col[0] || '#5b6480';
	};
	const C = parts(g);
	const rings = C.filter(o => o.hole > o.size * 0.22 && o.size > 0.035).sort(
		(a, b) => b.V.length - a.V.length,
	);
	const rest = C.filter(o => !rings.includes(o));
	const free = k => k !== id && !/^(hair|mane|headfur|cape|back|backpiece)$/.test(k);
	const list = [];
	const lines = [];
	const lay = (F, pts, tall) => {
		const p = [];
		for (const { p: q, a } of pts) {
			const o = F.out(a);
			const s = near.ray(add(q, o, 0.008), o, 0.05, free);
			if (s && dot(s.n, o) > 0.15) {
				p.push(near.note(s));
				if (tall) {
					tall.push(abs(dot(sub(q, s.o), o)));
					(tall.hits ||= []).push(s.o);
				}
			}
		}
		return p.length > pts.length * 0.7 ? p : null;
	};
	// how far along the ring an angle is, 0 to 1, counted from the first point of the strip
	const along = (pts, a) => {
		const n = pts.length;
		const d = pts.map((e, i) => hypot(...sub(pts[(i + 1) % n].p, e.p)));
		const T = d.reduce((x, v) => x + v, 0);
		const u = (((((a - pts[0].a) / TAU) % 1) + 1) % 1) * n;
		const i = floor(u) % n;
		return (d.slice(0, i).reduce((x, v) => x + v, 0) + d[i] * (u - floor(u))) / T;
	};
	const tapes = hero.av.list.filter(p => p.key === id && p.tapes?.length).flatMap(p => p.tapes);
	if (tapes.length) return straps(near, mesh, tapes, hue, free);

	const cut = (R, F, N) => {
		const b = Array.from({ length: N }, () => []);
		for (const p of R.V) {
			const [a, h, r] = F.at(p);
			b[floor((a / TAU + 1) * N) % N].push([a, h, r, p]);
		}
		if (b.some(l => !l.length)) return null;
		const pts = b.map((l, i) => {
			const a = ((i + 0.5) / N) * TAU - TAU;
			const hs = l.map(q => q[1]);
			const h = (max(...hs) + min(...hs)) / 2;
			const r = mid(l.map(q => q[2]));
			return { a, p: add(add(F.c, F.out(a), r), F.n, h) };
		});
		const W = [];
		const T = [];
		b.forEach((l, i) => {
			const o = F.out(pts[i].a);
			const t = nrm(sub(pts[(i + 1) % N].p, pts[(i + N - 1) % N].p));
			const s = nrm(crs(o, t));
			const u = crs(t, s);
			const range = v => {
				const d = l.map(q => dot(sub(q[3], pts[i].p), v));
				return max(...d) - min(...d);
			};
			W.push(range(s));
			T.push(range(u));
		});
		return { pts, w: mid(W), t: mid(T) };
	};
	for (const R of rings) {
		const F = frame(R.V, R.c, 1);
		const X = cut(R, F, N) || cut(R, F, 12) || cut(R, F, 8);
		if (!X) continue;
		const { pts, w, t } = X;
		if (max(...pts.map(e => hypot(...sub(e.p, F.c)))) < 0.024) {
			rest.push(R);
			continue;
		}

		const over = lines.find(L => {
			if (w > L.w * 1.02 || abs(dot(L.F.n, F.n)) < 0.9) return 0;
			const far = pts.map(e => {
				const [a] = L.F.at(e.p);
				const q = L.pts.reduce(
					(m, z) => {
						const d = abs(sin((z.a - a) / 2));
						return d < m[0] ? [d, z] : m;
					},
					[9, null],
				)[1];
				const d = sub(e.p, q.p);
				const h = dot(d, L.F.n);
				return max(abs(h) - L.w * 0.62, abs(dot(d, L.F.out(q.a))) - 0.012);
			});
			return mid(far) < 0.004 && max(...far) < 0.014;
		});
		if (over) {
			if (R.reg !== over.reg && w < over.w * 0.3) over.q.c[1] = hue(R.reg);
			continue;
		}
		const tall = [];
		const p = lay(F, pts, tall);
		if (!p) {
			rest.push(R);
			continue;
		}
		const ringway = l => l.reduce((x, v, i) => x + hypot(...sub(l[(i + 1) % l.length], v)), 0);
		const share = min(1.05, max(0.7, ringway(tall.hits) / ringway(pts.map(e => e.p))));
		const thin = w < 0.01;
		const links = thin && R.V.length > 1500;
		const q = {
			k: links ? 'chain' : thin && abs(w - t) < w * 0.35 ? 'cord' : 'strap',
			o: 1,
			p,
			w: round(w * 1e4),
			t: round(min(0.008, max(0.0012, min(t * 0.7, mid(tall) + min(t, 0.004) / 2))) * 1e4),
			a: 0,
			c: [hue(R.reg), hue(R.reg), hue(5)],
		};
		const M = pts.map(e => F.at(e.p));
		const n = M.length;
		const local = p => {
			const [a, h, r] = F.at(p);
			const u = (((((a - pts[0].a) / TAU) % 1) + 1) % 1) * n;
			const i = floor(u) % n;
			const k = u - floor(u);
			const A = M[i];
			const B = M[(i + 1) % n];
			return [a, h - A[1] - (B[1] - A[1]) * k, r - A[2] - (B[2] - A[2]) * k];
		};
		lines.push({ F, w, q, pts, local, share, reg: R.reg, r: mid(M.map(e => e[2])) });
		list.push(q);
	}
	// single links in a circle
	if (!rings.length && rest.length > 8) {
		const c = [0, 1, 2].map(k => rest.reduce((a, o) => a + o.c[k], 0) / rest.length);
		const F = frame(
			rest.map(o => o.c),
			c,
		);
		const L = rest
			.filter(o => o.size < 0.05)
			.map(o => ({ o, a: F.at(o.c)[0] }))
			.sort((a, b) => a.a - b.a);
		const step = max(1, floor(L.length / N));
		const p = lay(
			F,
			L.filter((_, i) => i % step === 0).map(e => ({ a: e.a, p: e.o.c })),
		);
		if (!p) return null;
		const size = mid(rest.map(o => o.size));
		const flat = o => {
			const n = facing(o.V, o.c);
			const d = o.V.map(p => dot(sub(p, o.c), n));
			return (max(...d) - min(...d)) / o.size;
		};
		const hollow = mid(rest.slice(0, 7).map(flat)) < 0.5;
		const tint = hue(mid(rest.map(o => o.reg)));
		const round1 = L.reduce((a, e, i) => a + hypot(...sub(L[(i + 1) % L.length].o.c, e.o.c)), 0) / L.length;
		list.push(
			hollow
				? { k: 'chain', o: 1, p, w: round(size * 0.62 * 1e4), t: 20, a: 0, c: [tint, tint, '#d4d8e4'] }
				: {
						k: 'bare',
						o: 1,
						p,
						w: 100,
						t: 0,
						a: 0,
						c: [tint, tint, tint],
						r: {
							k: 'bead',
							s: round(size * 1e4),
							g: max(0, round((round1 - size) * 1e4)),
							d: 0,
							m: 0,
							c: tint,
							n: min(60, rest.length),
							x: 0,
						},
					},
		);
		return list;
	}
	// the small things: each belongs to the ring it lies on
	const mine = lines.map(() => []);
	for (const o of rest) {
		let k = -1;
		let d0 = 9;
		lines.forEach((L, i) => {
			const Q = o.V.map(p => L.local(p));
			const d =
				min(...Q.map(q => hypot(max(0, abs(q[1]) - L.w / 2), max(0, abs(q[2]) - 0.006)))) +
				abs(mid(Q.map(q => q[1]))) * 0.2;
			if (d < d0) ((d0 = d), (k = i));
		});
		if (k >= 0 && d0 < 0.02) mine[k].push({ o, a: L0(lines[k], o) });
		else if (o.size > 0.015) {
			openUp.why =
				'a part of ' +
				(o.size * 100).toFixed(1) +
				' cm is ' +
				(d0 * 100).toFixed(1) +
				' cm away from every strap';
			return null;
		} /* something hangs on it that a strip cannot show */
	}
	lines.forEach((L, i) => {
		const S = mine[i].map(e => {
			const lo = [9, 9, 9];
			const hi = [-9, -9, -9];
			for (const p of e.o.V) {
				const [a, h, r] = L.local(p);
				const x = [atan2(sin(a - e.a), cos(a - e.a)) * L.r, h, r];
				for (let k = 0; k < 3; k++) {
					lo[k] = min(lo[k], x[k]);
					hi[k] = max(hi[k], x[k]);
				}
			}
			return {
				...e,
				along: hi[0] - lo[0],
				up: hi[1] - lo[1],
				out: hi[2] - lo[2],
				low: lo[1],
				open: e.o.hole > e.o.size * 0.22,
			};
		});
		if (!S.length) return;
		if (S.some(e => !e.open && e.low < -L.w / 2 - 0.01 && e.o.size > 0.014)) {
			const e = S.find(e => !e.open && e.low < -L.w / 2 - 0.01 && e.o.size > 0.014);
			openUp.why =
				'something hangs here: ' +
				[e.along, e.up, e.out].map(v => (v * 100).toFixed(1)).join('x') +
				' cm, ' +
				((e.low + e.up / 2) * 100).toFixed(1) +
				' cm below the middle, strap ' +
				(L.w * 100).toFixed(1) +
				' cm';
			L.lost = 1;
			return;
		}
		const loop = e => e.up > L.w * 0.8 && e.along < e.up * 0.45;
		// a ring that hangs below the edge, with its small loop
		const ring = S.filter(e => e.open && e.low + e.up / 2 < -L.w / 2 && e.o.size > 0.01).sort(
			(a, b) => b.o.size - a.o.size,
		)[0];
		const left = ring ? S.filter(e => abs(sin((e.a - ring.a) / 2)) * 2 * L.r > ring.o.size * 0.75) : S;
		const put = (k, s, n, x, g, reg, y = 0) => {
			L.q.r = {
				k,
				s: round(s * 1e4),
				g: max(0, min(1500, round(g * 1e4))),
				d: 0,
				m: 0,
				c: hue(reg),
				...(n ? { n, x: round(x * 100) } : {}),
				...(y ? { y: round(y) } : {}),
			};
		};
		// equal things side by side, all the way round or only on a part of it
		let best = [];
		for (const e of left)
			if (!loop(e)) {
				const g = left.filter(
					f => !loop(f) && abs(f.o.size - e.o.size) < e.o.size * 0.22 && abs(f.out - e.out) < e.out * 0.45,
				);
				if (g.length > best.length) best = g;
			}
		const mids = best.map(e => e.low + e.up / 2).sort((a, b) => a - b);
		const cuts = mids.filter((v, i) => i && v - mids[i - 1] > L.w * 0.14);
		const many = min(3, cuts.length + 1);
		const one = many > 1 ? best.filter(e => e.low + e.up / 2 < cuts[0] - 1e-6) : best;
		const order = [...one].sort((a, b) => a.a - b.a);
		const A = order.map(e => e.a);
		const n = A.length;
		const apart = mid(order.slice(1).map((e, i) => hypot(...sub(e.o.c, order[i].o.c))));
		const gaps = A.map((v, k) => (k + 1 < n ? A[k + 1] - v : A[0] + TAU - v));
		const wide = max(0, ...gaps);
		const k0 = gaps.indexOf(wide);
		const usual = mid(gaps);
		let rows = [];
		if (
			n >= 4 &&
			gaps.filter((v, k) => k !== k0 && v < usual * 1.7 && v > usual * 0.5).length >= (n - 1) * 0.75
		) {
			rows = best;
			const s = mid(best.map(e => max(e.along, e.up)));
			const out = mid(best.map(e => e.out));
			const kind = out > s * 0.72 ? 'spike' : 'stud';
			const full = wide < usual * 1.8;
			const count = min(60, round((TAU - wide) / usual) + 1);
			const step = apart * L.share;
			const mitte = A[(k0 + 1) % n] + (TAU - wide) / 2;
			put(
				kind,
				kind === 'spike' ? out : s,
				full ? 0 : count,
				full ? 0 : along(L.pts, mitte),
				step - foot(kind, kind === 'spike' ? out : s),
				best[0].o.reg,
			);
			if (many > 1) L.q.r.l = many;
		} else if (ring)
			put(
				'ring',
				ring.o.size,
				1,
				along(L.pts, ring.a),
				0.05,
				ring.o.reg,
				max(-300, ((ring.low + ring.up / 2) / (L.w / 2)) * 100),
			);
		// what is left at one place is the buckle, when it frames the strap
		const rest = left.filter(e => !rows.includes(e));
		let knot = [];
		for (const e of rest) {
			const near = rest.filter(f => abs(sin((e.a - f.a) / 2)) * 2 * L.r < L.w * 0.9 + 0.012);
			if (near.length > knot.length && near.some(f => !loop(f) && f.along > L.w * 0.4)) knot = near;
		}
		if (knot.length && L.w > 0.013) {
			const x = knot.reduce((a, e) => a + cos(e.a), 0);
			const y = knot.reduce((a, e) => a + sin(e.a), 0);
			const big = [...knot].sort((a, b) => b.o.size - a.o.size)[0];
			L.q.c[2] = hue(big.o.reg);
			L.q.z = 90;
			L.q.b = round(along(L.pts, atan2(y, x)) * 100) % 100;
		}
	});
	// the same thing on both sides is one strip with a mirror
	for (let i = 0; i < list.length; i++)
		for (let j = list.length - 1; j > i; j--) {
			const a = lines[i];
			const b = lines[j];
			if (
				a &&
				b &&
				!a.gone &&
				!b.gone &&
				abs(a.F.c[0]) > 0.03 &&
				hypot(a.F.c[0] + b.F.c[0], a.F.c[1] - b.F.c[1], a.F.c[2] - b.F.c[2]) < 0.012 &&
				abs(a.w - b.w) < 0.004
			) {
				b.gone = 1;
				a.q.m = 1;
			}
		}
	{
		const keep = list.filter((_, i) => !lines[i]?.gone);
		list.length = 0;
		list.push(...keep);
	}
	return list.length && !lines.some(L => L.lost) ? list : null;
}
const L0 = (L, o) => L.F.at(o.c)[0];
