// Skirts and coat tails in the exported clips: without the page's cloth a leg would step straight through them
const { sqrt, min, max, abs, hypot, floor } = Math;
const H = 'J_Bip_C_Hips';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => hypot(a[0], a[1], a[2]);
const unit = a => {
	const l = len(a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const mul = (a, b) => [
	a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
	a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
	a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
	a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turn = (q, v) => {
	const [x, y, z, w] = q;
	const a = 2 * (y * v[2] - z * v[1]);
	const b = 2 * (z * v[0] - x * v[2]);
	const c = 2 * (x * v[1] - y * v[0]);
	return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
};
const between = (a, b) => {
	const d = dot(a, b);
	const q = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d];
	const l = hypot(...q);
	return l < 1e-6 ? [1, 0, 0, 0] : q.map(v => v / l);
};
const read = (t, at, n) => {
	const { t: T, v } = t;
	let i = 0;
	let e = T.length - 1;
	while (e - i > 1) {
		const m = (i + e) >> 1;
		if (T[m] <= at) i = m;
		else e = m;
	}
	const u = e > i ? min(1, max(0, (at - T[i]) / (T[e] - T[i] || 1))) : 0;
	let g = 1;
	if (n === 4) {
		let d = 0;
		for (let c = 0; c < 4; c++) d += v[i * 4 + c] * v[e * 4 + c];
		if (d < 0) g = -1;
	}
	const o = [];
	for (let c = 0; c < n; c++) o.push(v[i * n + c] * (1 - u) + v[e * n + c] * g * u);
	if (n === 4) {
		const l = hypot(...o) || 1;
		return o.map(x => x / l);
	}
	return o;
};

// How thick the legs are, trousers and boots included: widest in eight steps down each half
export function legsOf(rigged, surfaces) {
	const { bones, ix, soft, weigh } = rigged;
	const part = {};
	for (const s of ['L', 'R'])
		for (const [a, b] of [
			['UpperLeg', 'LowerLeg'],
			['LowerLeg', 'Foot'],
		]) {
			const A = bones[ix[`J_Bip_${s}_${a}`]].at;
			const B = bones[ix[`J_Bip_${s}_${b}`]].at;
			const d = sub(B, A);
			part[ix[`J_Bip_${s}_${a}`]] = { A, u: unit(d), l: len(d), r: Array.from({ length: 8 }, () => []) };
		}
	for (const s of surfaces) {
		if (s.kind > 1 || s.key === 'placed') continue;
		const seen = new Set();
		for (const v of s.I) {
			if (seen.has(v)) continue;
			seen.add(v);
			const w = weigh(s.si, s.sw, v);
			const p = part[w[0][0]];
			if (!p || w[0][1] < 0.5 || w.some(([b, q]) => q > 0.01 && soft(b))) continue;
			const q = sub(
				[0, 1, 2].map(c => s.P[v * 3 + c] * rigged.k),
				p.A,
			);
			const t = dot(q, p.u) / p.l;
			if (t < 0 || t >= 1) continue;
			p.r[floor(t * 8)].push(sqrt(max(0, dot(q, q) - (t * p.l) ** 2)));
		}
	}
	const wide = {};
	for (const i in part) {
		const p = part[i];
		const r = p.r.map(l => (l.length ? l.sort((a, b) => a - b)[floor(l.length * 0.9)] : 0));
		const low = i => {
			for (let d = 0; d < 8; d++) for (const e of [i - d, i + d]) if (r[e]) return r[e];
			return 0.06 * rigged.k;
		};
		wide[bones[i].name] = r.map((v, i) => v || low(i));
	}
	return wide;
}

// clip: { tracks }. sheets: what rig() made of the cloth. -> more tracks
export function drape(rigged, wide, clip, fps = 20) {
	const { bones, ix, k, sheets } = rigged;
	const hip = bones[ix[H]].at;
	const by = {};
	for (const t of clip.tracks) if (t.path === 'rotation') by[t.bone] = t;
	const end = max(...clip.tracks.map(t => t.t[t.t.length - 1]));
	const n = max(1, Math.round(end * fps));
	const T = Float32Array.from({ length: n + 1 }, (_, i) => (end * i) / n);
	const out = [];
	const at = b => sub(bones[ix[b]].at, hip);
	const legs = ['L', 'R'].map(s => ({
		s,
		a: at(`J_Bip_${s}_UpperLeg`),
		t: sub(at(`J_Bip_${s}_LowerLeg`), at(`J_Bip_${s}_UpperLeg`)),
		c: sub(at(`J_Bip_${s}_Foot`), at(`J_Bip_${s}_LowerLeg`)),
	}));
	const frames = Array.from(T, t =>
		legs.flatMap(g => {
			const q1 = by[`J_Bip_${g.s}_UpperLeg`] ? read(by[`J_Bip_${g.s}_UpperLeg`], t, 4) : [0, 0, 0, 1];
			const q2 = mul(
				q1,
				by[`J_Bip_${g.s}_LowerLeg`] ? read(by[`J_Bip_${g.s}_LowerLeg`], t, 4) : [0, 0, 0, 1],
			);
			const knee = add(g.a, turn(q1, g.t));
			const foot = add(knee, turn(q2, g.c));
			const one = (A, B, r, q) => {
				const d = sub(B, A);
				const l = len(d);
				return { A, u: d.map(v => v / l), l, r, q };
			};
			return [
				one(g.a, knee, wide[`J_Bip_${g.s}_UpperLeg`], q1),
				one(knee, foot, wide[`J_Bip_${g.s}_LowerLeg`], q2),
			];
		}),
	);
	const stand = legs.flatMap(g => {
		const knee = add(g.a, g.t);
		const one = (A, d, r) => ({ A, u: unit(d), l: len(d), r, q: [0, 0, 0, 1] });
		return [one(g.a, g.t, wide[`J_Bip_${g.s}_UpperLeg`]), one(knee, g.c, wide[`J_Bip_${g.s}_LowerLeg`])];
	});

	const lift = (p, g, o, room, side = 0) => {
		const q = sub(p, g.A);
		const s = dot(q, g.u) / g.l;
		if (s < -0.12 || s > 1.1) return 0;
		const f = min(7, max(0, s * 8 - 0.5));
		const i = floor(f);
		const r = g.r[i] + (g.r[min(7, i + 1)] - g.r[i]) * (f - i) + room;
		const o2 = turn(g.q, o);
		const over = unit(add(o2, g.u, -dot(o2, g.u)));
		const h = add(q, g.u, -s * g.l);
		const d = dot(h, over);
		const a = max(0, len(add(h, over, -d)) - side);
		if (a >= r) return 0;
		const ease = min(1, max(0, (s + 0.12) / 0.12)) * min(1, max(0, (1.1 - s) / 0.1));
		return { t: (sqrt(r * r - a * a) - d) * ease, over };
	};
	let under = null;
	const angle = p => Math.atan2(p[0], p[2]);
	const step = (a, b, x) => {
		x = min(1, max(0, (x - a) / (b - a)));
		return x * x * (3 - 2 * x);
	};
	const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
	const half = max(0.03, abs(legs[0].a[0]) * 1.2);
	for (const S of [...sheets].sort((a, b) => /^Coat/.test(a.F) - /^Coat/.test(b.F))) {
		if (S.cape) continue;
		const room = (/^Coat/.test(S.F) ? 0.024 : 0.011) * k;
		const nc = S.cols.length;
		const m = S.chain[0].length;
		const pts = m * 2 - 1;
		const C = S.chain.map(ids => {
			const rest = ids.map(b => sub(bones[b].at, hip));
			const side = min(1, max(0, 0.5 + rest[1][0] / half / 2));
			return {
				ids,
				rest,
				L: rest.slice(1).map((p, i) => len(sub(p, rest[i]))),
				D: rest.slice(1).map((p, i) => unit(sub(p, rest[i]))),
				o: unit([rest[1][0], 0, rest[1][2]]),
				mine: [side, 1 - side],
				moved: [],
				Q: ids.slice(0, -1).map(() => new Float32Array((n + 1) * 4)),
				on:
					under &&
					rest.map(p => {
						const A = angle(p);
						const l = under.map((q, i) => {
							let d = angle(q.rest[1]) - A;
							d -= Math.round(d / 6.2831853) * 6.2831853;
							return [d, i];
						});
						const a = l.filter(e => e[0] <= 0).sort((x, y) => y[0] - x[0])[0] || l[0];
						const b = l.filter(e => e[0] > 0).sort((x, y) => x[0] - y[0])[0] || a;
						const f = a === b ? 0 : -a[0] / (b[0] - a[0] || 1);
						return [
							[a[1], 1 - f],
							[b[1], f],
						].map(([i, w]) => {
							const q = under[i].rest;
							let j = 0;
							while (j < q.length - 2 && q[j + 1][1] > p[1]) j++;
							return [i, w, j, min(1, max(0, (q[j][1] - p[1]) / (q[j][1] - q[j + 1][1] || 1)))];
						});
					}),
			};
		});
		const spots = [];
		for (let c = 0; c < nc; c++) {
			const d = S.s.closed || c < nc - 1 ? (c + 1) % nc : -1;
			for (let i = 1; i < pts; i++) {
				spots.push({ c, d: c, i, o: C[c].o });
				if (d >= 0) spots.push({ c, d, i, o: unit(add(C[c].o, C[d].o)) });
			}
		}
		const at2 = (P, i) => (i % 2 ? mix(P[(i - 1) / 2], P[(i + 1) / 2], 0.5) : P[i / 2]);
		const spot = (A, q) => (q.c === q.d ? at2(A[q.c], q.i) : mix(at2(A[q.c], q.i), at2(A[q.d], q.i), 0.5));
		const all = C.map(q => q.rest);
		for (const q of spots)
			q.slack = stand.map(g => {
				const h = lift(spot(all, q), g, q.o, room);
				return h ? max(0, h.t) : 0;
			});
		const push = (P, i, v, t) => {
			if (i % 2) {
				const j = (i - 1) / 2;
				if (j) P[j] = add(P[j], v, t);
				P[j + 1] = add(P[j + 1], v, t * (j ? 1 : 2));
			} else P[i / 2] = add(P[i / 2], v, t);
		};
		const keep = (P, L, D) => {
			let was = D[0];
			for (let j = 1; j < m; j++) {
				let d = unit(sub(P[j], P[j - 1]));
				const most = j > 1 ? 1.22 : 2.18;
				const a = Math.acos(max(-1, min(1, dot(was, d))));
				if (a > most) {
					const side = add(d, was, -dot(d, was));
					const l = len(side);
					d =
						l > 1e-5
							? unit(
									add(
										[was[0] * Math.cos(most), was[1] * Math.cos(most), was[2] * Math.cos(most)],
										side,
										Math.sin(most) / l,
									),
								)
							: was;
				}
				P[j] = add(P[j - 1], d, L[j - 1]);
				was = d;
			}
		};
		frames.forEach((G, fi) => {
			const tent = min(
				1,
				2 * max(...[0, 2].map(i => step(0.6, 1.35, Math.acos(max(-1, min(1, -G[i].u[1])))))),
			);
			const A = C.map(({ rest, o, on, mine, L, D }) => {
				const high = [0, 1].map(i => {
					const u = G[i * 2].u;
					const d = hypot(u[0], u[2]) || 1;
					return (
						mine[i] *
						step(0.6, 1.35, Math.acos(max(-1, min(1, -u[1])))) *
						step(-0.1, 0.6, (o[0] * u[0] + o[2] * u[2]) / d)
					);
				});
				const P = rest.map((p, i) => {
					let r = p;
					if (!i) return p.slice();
					if (!on) {
						[0, 1].forEach(e => {
							if (high[e] > 0.001) {
								const g = G[e * 2];
								const h = G[e * 2 + 1];
								const K = stand[e * 2 + 1].A;
								const low = step(0.05, -0.05, (p[1] - K[1]) / g.l);
								r = add(r, sub(add(turn(g.q, sub(p, g.A)), g.A), p), high[e] * (1 - low));
								r = add(r, sub(add(turn(h.q, sub(p, K)), h.A), p), high[e] * low);
							}
						});
						return r.slice();
					}
					for (const [c, w, j, f] of on[i]) {
						const M = under[c].moved[fi];
						const U = under[c].rest;
						r = add(add(r, sub(M[j], U[j]), w * (1 - f)), sub(M[j + 1], U[j + 1]), w * f);
					}
					return add(r, o, min(0.022 * k, len(sub(r, p)) * 0.3));
				});
				keep(P, L, D);
				return P;
			});
			for (let round = 0; round < 4; round++) {
				let any = 0;
				for (const q of spots) {
					const own = q.c === q.d;
					const side = own ? S.gap[q.c] * tent : 0;
					if (!own && tent >= 1) continue;
					const p = spot(A, q);
					let best = null;
					G.forEach((g, gi) => {
						const h = lift(p, g, q.o, room, side);
						if (h) {
							h.t = (h.t - q.slack[gi]) * (own ? 1 : 1 - tent);
							if (h.t > 1e-4 && (!best || h.t > best.t)) best = h;
						}
					});
					if (!best) continue;
					any = 1;
					push(A[q.c], q.i, best.over, best.t);
					if (q.d !== q.c) push(A[q.d], q.i, best.over, best.t);
				}
				C.forEach((q, c) => keep(A[c], q.L, q.D));
				if (!any) break;
			}
			C.forEach(({ moved }, c) => moved.push(A[c]));
		});
		const round2 = clip.loop && n > 4;
		for (let pass = 0; pass < 3; pass++)
			for (const q of C) {
				const M = q.moved;
				const near = i => (round2 ? M[(i + n) % n] : M[max(0, min(n, i))]);
				q.moved = M.map((P, i) => {
					const a = near(i - 1);
					const b = near(i + 1);
					const r = P.map((p, j) => (j ? [0, 1, 2].map(e => (a[j][e] + 2 * p[e] + b[j][e]) / 4) : p));
					keep(r, q.L, q.D);
					return r;
				});
			}
		for (const { D, Q, moved } of C)
			moved.forEach((P, fi) => {
				let up = [0, 0, 0, 1];
				for (let j = 0; j < m - 1; j++) {
					const w = mul(between(turn(up, D[j]), unit(sub(P[j + 1], P[j]))), up);
					Q[j].set(mul([-up[0], -up[1], -up[2], up[3]], w), fi * 4);
					up = w;
				}
			});
		for (const { ids, Q } of C)
			ids.slice(0, -1).forEach((b, j) => {
				const v = Q[j];
				for (let i = 4; i < v.length; i += 4)
					if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0)
						for (let e = 0; e < 4; e++) v[i + e] *= -1;
				out.push({ bone: bones[b].name, path: 'rotation', t: T, v, cloth: 1 });
			});
		under ||= C;
	}
	return out;
}
