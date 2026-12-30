// Soft things round the neck: scarf, cowl, fur collar, fur shawl, cravat, ties, bow and ribbon, feather and leaf collar
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { TAU, PI } from '../js/geo.js';
import { R } from './gear.js';
import { WEAR, hang, measure } from './wear.js';
import { KIT } from './trim.js';
import { roundNeck } from './neck.js';
import { furRoll } from './furtrim.js';
import { OUTFITS2 } from './outfits2.js';
import { ruffles } from './ruffle.js';
const { S, add } = KIT;
const { sin, cos, abs, min, max, floor, round, hypot } = Math;
// How much room there is between the throat and the chin, in metres
const room = N => {
	let y = 9;
	const z = N.pit[2] - 0.01;
	for (const p of N.list)
		if (p.kind === 'face' || (p.key === 'body' && /Face/.test(p.name)))
			for (let i = 0; i < p.n * 3; i += 3)
				if (abs(p.pos[i]) < 0.03 && p.pos[i + 2] > z) y = min(y, p.pos[i + 1]);
	return y < 9 ? y - N.pit[1] : 0.09;
};
// A soft roll of cloth along a ring
const roll = (N, C, rel, { h, w, ph = 0, nu = 64, nv = 16, up = () => 0, r = 0 }) => {
	const F = Array.from({ length: nu + 1 }, (_, i) => C.at(i / nu));
	N.kit.sheet({
		nu,
		nv,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 1,
		r,
		w: (p, u) => F[round(u * nu)].w,
		P: (u, v) => {
			const f = F[round(u * nu)];
			const a = TAU * u;
			const t = TAU * v - PI / 2;
			const k = 1 + 0.09 * sin(t * 3 + a * 3 + ph) + 0.05 * sin(t * 2 - a * 4 + ph * 2);
			const hh = h * (1 + 0.16 * sin(a * 2 + ph));
			const p = add(add(f.p, f.s, cos(t) * hh * k + up(a, cos(t))), f.n, sin(t) * w * k);
			const [d, n] = rel.off(p);
			return d < 0.0045 ? add(p, n, (0.0045 - d) * smooth(-0.026, -0.012, d)) : p;
		},
	});
};

const lies = (Z, { mid, half, y0, L, top = -9, gap = 0.0055, n = 40 }) => {
	const dy = L / n;
	const K = [-1, -0.5, 0, 0.5, 1].map(e => {
		const l = Array.from({ length: n + 1 }, (_, j) => {
			let z = -9;
			for (const q of [-0.35, 0, 0.35]) z = max(z, Z(mid(j / n) + (e + q) * half(j / n), y0 - j * dy));
			return z + gap;
		});
		l[0] = max(l[0], top);
		for (let j = 1; j <= n; j++) l[j] = max(l[j], l[j - 1] - dy * 0.42);
		for (let j = n - 1; j >= 0; j--) l[j] = max(l[j], l[j + 1] - dy * 1.5);
		return l;
	});
	for (let q = 0; q < 3; q++) {
		const W = K.map(l => l.slice());
		K.forEach((l, a) =>
			l.forEach((_, j) => {
				l[j] = max(
					W[a][j] - 0.001,
					(W[a][j] * 2 +
						W[max(0, a - 1)][j] +
						W[min(4, a + 1)][j] +
						W[a][max(0, j - 1)] +
						W[a][min(n, j + 1)]) /
						6,
				);
			}),
		);
	}
	return (e, v) => {
		const f = clamp((e + 1) * 2, 0, 3.999);
		const a = floor(f);
		const g = clamp(v) * n;
		const j = min(n - 1, floor(g));
		return lerp(lerp(K[a][j], K[a + 1][j], f - a), lerp(K[a][j + 1], K[a + 1][j + 1], f - a), g - j);
	};
};

// The joints of a cape's cloth right under an end that lies on it: with them both move as one
const capeUnder = (N, dir, Z, x) => {
	const V = [];
	let hem = 9;
	for (const p of N.list)
		if (p.key === 'cape' && p.kind === 'cloth' && p.space !== 'head')
			for (const i of new Set(p.idx)) {
				const X = p.pos[i * 3];
				const y = p.pos[i * 3 + 1];
				const z = p.pos[i * 3 + 2] * dir;
				if (abs(X - x) > 0.09 || z < Z(X, y) - 0.006) continue;
				V.push([X, y, z * dir, p, i]);
				if (abs(X - x) < 0.05) hem = min(hem, y);
			}
	if (V.length < 6) return null;
	return {
		hem,
		at: q => {
			const l = V.map(v => [(v[0] - q[0]) ** 2 + (v[1] - q[1]) ** 2 + (v[2] - q[2]) ** 2, v])
				.sort((a, b) => a[0] - b[0])
				.slice(0, 4);
			const W = {};
			let s = 0;
			for (const [d, v] of l) {
				const k = 1 / (d + 1e-5);
				const [, , , p, i] = v;
				for (let j = i * 4; j < i * 4 + 4; j++)
					if (p.sw[j]) {
						const b = p.ids[p.si[j]];
						W[b] = (W[b] || 0) + p.sw[j] * k;
					}
				s += k;
			}
			for (const b in W) W[b] /= s;
			return W;
		},
	};
};

const seated = av => {
	const up = s => {
		const q = av.bones[H(s + '_UpperLeg')].quaternion;
		return Math.atan2(-2 * (q.y * q.z + q.w * q.x), 1 - 2 * (q.x * q.x + q.z * q.z));
	};
	return smooth(0.65, 1.15, min(up('L'), up('R')));
}; // 0 standing or walking, 1 with both thighs up
const JS = 6;
const WORN = /^(top|outer|cape|legs|belt|armour|chestplate|harness|work|tech|folk|waistlay|apron|back)$/;
function endsOf(J, o) {
	const n = +(o.ends ?? o.tails ?? 2);
	if (!n || !ctx.late) return null;
	const m = measure(ctx.bodies.get(J));
	const hooded = (ctx.list || []).some(
		q => q.space === 'head' && q.kind === 'cloth' && /^(top|outer|cape)$/.test(q.key),
	); /* under a raised hood only the front is free */
	const dir = o.front || hooded ? 1 : -1;
	const e = S(o, 'elen');
	const part = e > 0 ? lerp(0.5, 0.98, e) : lerp(0.5, 0.24, -e);
	const y0 = m.nk[1] - 0.02;
	const T = Array.from({ length: n }, (_, i) => {
		const share = part * (i ? 0.82 : 1);
		const x = (i ? -1 : 1) * 0.04;
		const q = hang(m, 'scarf' + i, {
			n: 1,
			js: JS,
			y0,
			y1: y0 - share * (y0 - m.kn[1]),
			a0: Math.atan2(x, dir * 0.1),
			a1: Math.atan2(x, dir * 0.1),
			rad: (_, y) => [
				x,
				y,
				m.trunk.c(max(y, m.crotch))[1] + dir * (m.trunk.r(max(y, m.crotch), dir > 0 ? 0 : PI) + 0.03),
			],
			parent: H('C_UpperChest'),
			what: 'scarf',
			stiff: 0.5,
		}).more;
		return { id: 'scarf' + i, share, x, bones: q.addBones, springs: q.springs };
	});
	const B = T.flatMap(t => t.bones);
	const G = T.flatMap(t => t.springs);

	const low = new Set(B.filter(b => b.at[1] < m.hip[1] + 0.12).map(b => b.id));
	const plumb = g => ({
		...g,
		driveAll: 1,
		drive: (c, av, ...r) => {
			c.onLap ??= low.has(c.id) ? 1 : 0;
			c.wt = 0;
			c.sag = dir > 0 ? (c.onLap ? lerp(3, 0.1, seated(av)) : 3) : 1.4;
			c.max = -0.2;
			c.wide = 2;
			if (!c.depth && !/:0$/.test(c.id)) g.drive?.(c, av, ...r);
		},
	});
	return {
		joints: [{ bones: B, spring: (dir > 0 && hang.fold ? hang.fold(G, B, m.hip[1], m) : G).map(plumb) }],
		draw(N, C, h, w, k) {
			const c = N.kit;
			const yR = C.at(dir > 0 ? 0.5 : 0).p[1] - h * 0.1;
			const all = yR - N.J[H('L_LowerLeg')][1];
			const Z = N.depth(
				dir,
				p => (p.kind === 'skin' && p.key === 'body') || (p.kind === 'cloth' && WORN.test(p.key)),
				{ y0: yR - all - 0.03, y1: yR + 0.09 },
			);
			T.forEach((t, i) => {
				const R0 = C.near(t.x, dir);
				let y0 = max(yR, R0.p[1]) + h * 0.1;
				for (
					let q = 0;
					q < 12 && max(Z(t.x - 0.012, y0), Z(t.x, y0), Z(t.x + 0.012, y0)) > R0.p[2] * dir + w * 1.1;
					q++
				)
					y0 += 0.004;
				const L = all * t.share + y0 - yR;
				const half = v =>
					lerp(0.017, 0.037, smooth(0, 0.42, v)) * lerp(1, 0.84, smooth(0.5, 1, v)) * lerp(0.85, 1, k);
				const mid = v => t.x + (t.x > 0 ? 1 : -1) * 0.01 * smooth(0.1, 1, v);
				const top = R0.p[2] * dir + w * 0.25;
				const at = lies(Z, { mid, half, y0, L, top });
				const P = (e, v, lift = 0) => [
					mid(v) + e * half(v),
					y0 - v * L,
					dir * (at(e, v) + lift + 0.0034 * cos(e * PI * 1.5 + i) * smooth(1.1, 0.1, v)),
				];
				const id = j => t.id + ':0:' + j;
				const cape = capeUnder(N, dir, Z, t.x);
				const bone = v => {
					const own = smooth(0.04, 0.2, v);
					const q0 = cape && P(0, v);
					const on = cape ? smooth(cape.hem - 0.015, cape.hem + 0.05, q0[1]) : 0;
					const f = clamp(v) * JS - 0.5;
					const j = clamp(floor(f), 0, JS - 1);
					const s = clamp(f - j);
					const W = {};
					const put = (b, q) => {
						if (q > 0.002) W[b] = (W[b] || 0) + q;
					};
					for (const [b, q] of R0.w) put(b, q * (1 - own));
					put(id(j), own * (1 - on) * (1 - s));
					put(id(min(JS - 1, j + 1)), own * (1 - on) * s);
					if (on) {
						const c = cape.at(q0);
						for (const b in c) put(b, own * on * c[b]);
					}
					const l = Object.entries(W)
						.sort((a, b) => b[1] - a[1])
						.slice(0, 4);
					const sum = l.reduce((a, b) => a + b[1], 0);
					return l.map(([b, q]) => [b, q / sum]);
				};
				for (let j = 0; j <= JS; j++) N.J[j < JS ? id(j) : id(JS) + '_end'] = P(0, j / JS);
				const nv = 34;
				const B2 = Array.from({ length: nv + 1 }, (_, j) => bone(1 - j / nv));
				c.sheet({
					nu: 10,
					nv,
					inn: 'all',
					solid: 1,
					th: 0.005,
					sg: 0,
					r: (u, v) => {
						const d = v * L;
						return o.stripes ? (d > 0.022 && d < 0.115 && floor(d / 0.0155) % 2 ? 4 : 0) : d < 0.036 ? 1 : 0;
					},
					ri: 0,
					c: () => [t.x, y0, 0],
					w: (p, u, v) => B2[round(v * nv)],
					P: (u, v) => P(u * 2 - 1, 1 - v, 0.005),
				});
				if (o.fringe)
					for (let q = 0; q < 9; q++)
						c.sheet({
							nu: 1,
							nv: 4,
							inn: 'all',
							solid: 1,
							th: 0.003,
							sg: 0,
							r: o.stripes ? 4 : 1,
							ri: o.stripes ? 4 : 1,
							c: () => [t.x, y0, 0],
							w: () => B2[0],
							P: (u, v) => {
								const [x, y, z] = P((((q + 0.5) / 9) * 2 - 1) * 0.94 + (u - 0.5) * 0.17, 1, 0.003);
								return [x + 0.003 * sin(q * 2.1) * (1 - v), y + 0.006 - 0.045 * (1 - v), z];
							},
						});
			});
		},
	};
}

// scarf and cowl
const wrap =
	big =>
	(J, o = {}) => {
		const sz = (big ? 1 : 0.88) * (1 + S(o, 'size') * 0.35);
		const hi = max(0, S(o, 'high'));
		const ends = big ? null : endsOf(J, o);
		return roundNeck('neck', J, {
			on: 'roll',
			...(ends ? { joints: ends.joints } : {}),
			draw(N) {
				const k = sz * clamp((room(N) + 0.035) / 0.1, 0.72, 1);
				const h = (big ? 0.031 : 0.025) * k;
				const all = N.ground();
				const gap = N.tall(all, h);
				const inside = gap > 0.016;
				const w = inside ? min(gap * 0.36, (big ? 0.024 : 0.02) * k) : (big ? 0.024 : 0.02) * k;
				const rel = inside
					? N.relief(q => (q.kind === 'skin' && q.key === 'body') || (q.key === 'top' && q.kind === 'cloth'))
					: all;
				const [C, C2] = N.nest({ h, w, on: rel });
				if (!inside) N.within(C, -h * 0.35, w * 0.62);
				roll(N, C, rel, { h, w, ph: 0.4 });
				const wide = max(...C.P.map((p, i) => hypot(p[0] - C2.P[i][0], p[2] - C2.P[i][2])));
				if (wide > w * 1.5)
					roll(
						N,
						C2.like(
							C2.P.map((q, i) =>
								add(
									q.map((v, k) => (v + C.P[i][k]) / 2),
									[0, -1, 0],
									h * 0.12,
								),
							),
							i => C2.N[i],
						),
						N.skin,
						{ h: h * 0.9, w: max(w * 0.8, wide * 0.42), ph: 4.1 },
					);
				roll(N, C2, N.skin, {
					h: h * (1 + hi * 0.55),
					w: w * 0.88,
					ph: 2.3,
					up: (a, t) =>
						hi * 0.018 * max(0, t) * (1 + max(0, cos(a))) +
						(!big && N.petit ? 0.011 * max(0, t) * smooth(0.42, 0.05, abs(a - PI)) : 0),
				});
				N.tuckIn(1);
				N.tuckIn(1);
				ends?.draw(N, C, h, w, k);
			},
		});
	}; // the second time round lies on the first, a little askew

// fur The collar is the thick roll of all fur edges (z/furtrim.js), laid round the neck
const LOCK = [0, 0.72, 1];
const hash = n => {
	const v = sin(n * 127.1 + 11.7) * 43758.5453;
	return v - floor(v);
};
const unit = a => {
	const l = hypot(...a) || 1;
	return a.map(v => v / l);
};
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const fur =
	big =>
	(J, o = {}) => {
		const sz = 1 + S(o, 'size') * 0.35;
		return roundNeck('neck', J, {
			on: 'wrap',
			draw(N) {
				const k = clamp((room(N) + 0.03) / 0.1, 0.62, 1);
				const W = (big ? 0.088 : 0.046) * sz;
				const th = 0.043 * k;
				const tuft = (big ? 0.032 : 0.04) * k;
				const rel = N.ground();
				const caped = N.list.some(
					q => q.key === 'cape' && q.kind === 'cloth' && !q.hold && q.space !== 'head' && q.idx.length,
				);
				const C = caped
					? N.nest({ h: 0.012 * k, w: 0.007, taut: 1, on: rel, chin: 0.05 })[0]
					: N.seam({ out: big ? 0.008 : 0.004, lift: 0.004, on: rel, chin: 0.03 * k });
				const op = o.open ? 0.085 : 0;
				const at = N.apron(C, rel, W, 10);
				const c = N.kit;
				const U = u => (op ? lerp(0.5 + op, 1.5 - op, u) % 1 : u); // open: the gap is in front, at u = .5
				const m = round((C.L * (1 - op * 2) + W * 5.2) / clamp(tuft * 1.1, 0.02, 0.052));
				const nu = m * 3;
				const nv = 13;
				const i0 = c.p.length;
				const F = new Map();
				const raw = (i, t) => {
					const j = op ? clamp(i, 0, nu) : ((i % nu) + nu) % nu;
					const key = j + ':' + t;
					if (!F.has(key)) F.set(key, at(U(j / nu), t));
					return F.get(key);
				};
				const even = (i, t) => {
					const q0 = raw(i, t);
					const p = [0, 0, 0];
					const n = [0, 0, 0];
					const d = [0, 0, 0];
					let s = 0;
					for (let e = -5; e <= 5; e++) {
						const g = 6 - abs(e);
						const q = raw(i + e, t);
						s += g;
						for (let x = 0; x < 3; x++) {
							p[x] += q.p[x] * g;
							n[x] += q.n[x] * g;
							d[x] += q.d[x] * g;
						}
					}
					const P0 = p.map(v => v / s);
					const [far, out] = rel.off(P0);
					return {
						p: far < 0.001 ? add(P0, out, min(0.02, 0.001 - far)) : P0,
						n: unit(n),
						d: unit(d),
						w: q0.w,
					};
				};
				const spot = (u, t) => even(round(u * nu), t);
				if (!big) {
					const r = 0.017 * k * Math.sqrt(sz);
					const mid = clamp((r + tuft * 0.2) / W, 0.25, 0.6);
					const G = Array.from({ length: nu + 1 }, (_, i) => even(i, mid));
					const pt = u => {
						const f = clamp(u) * nu;
						const i = min(nu - 1, floor(f));
						const g = f - i;
						const a = G[i];
						const b = G[i + 1];
						const m = key => [0, 1, 2].map(x => lerp(a[key][x], b[key][x], g));
						return {
							p: Object.assign(add(m('p'), m('n'), r * 0.75), { b: a.p }),
							n: unit(m('n')),
							d: unit(m('d')),
							w: a.w,
						};
					};
					furRoll(c, {
						closed: !op,
						len: (C.L + W * mid * 5.2) * (1 - op * 2),
						r,
						tuft,
						gap: 0.03,
						lean: 0.3,
						fall: 0.3,
						col: 0,
						path: pt,
					});
					return;
				}
				c.sheet({
					nu,
					nv,
					wrap: op ? 0 : 1,
					inn: 0,
					bot: false,
					top: false,
					sg: 0,
					c: () => [0, rel.Q[1], rel.Q[2]],
					r: (u, v) => (v > 0.9 ? 6 : 0),
					w: (p, u) => C.at(U(u)).w,
					P: (u, v) => {
						const j = round(v * nv);
						const i = round(u * nu);
						const l = floor(i / 3) % m;
						const up = LOCK[i % 3];
						const h1 = hash(l);
						const end = op ? min(1, 0.3 + Math.sqrt(clamp(min(u, 1 - u) * 9)) * 0.7) : 1;
						const a = min(1, j / 11); /* over the back of the form, then under its edge */
						const t = j <= 11 ? (1 - cos(a * PI)) / 2 : j === 12 ? 0.9 : 0.7;
						const q = spot(u, t * end);
						const hh =
							th * end * (j <= 11 ? sin(clamp(0.035 + a * 0.93) * PI) ** 0.62 : j === 12 ? 0.1 : 0.04);
						const far = smooth(0.45, 1, a) * (j <= 11 ? 1 : j === 12 ? 0.55 : 0);
						const len = tuft * end * (0.34 + 0.42 * h1) * up * far;
						const p = add(add(add(q.p, q.n, 0.0015 + hh), q.d, len), [0, -1, 0], len * 0.18);
						const e = cross3(q.n, q.d);
						const g = lerp(-1.35, 1.45, a);
						for (let x = 0; x < 3; x++) p[x] += e[x] * len * 0.3 * (0.6 + 0.8 * hash(l * 1.7 + 31));
						p.b = q.p;
						p.ft = min(
							1,
							0.1 +
								(j <= 11 ? 0.4 * smooth(0.02, 0.75, a) : 0) +
								smooth(0.8, 1, a) * (j <= 11 ? 1 : 0.3) * 0.4 * up,
						);
						p.sn =
							j <= 11
								? unit(add([q.n[0] * cos(g), q.n[1] * cos(g), q.n[2] * cos(g)], q.d, sin(g)))
								: unit(add([-q.n[0], -q.n[1], -q.n[2]], q.d, 0.8));
						return p;
					},
				});
				for (let i = i0; i < c.p.length; i++)
					if (c.p[i].ft !== undefined) {
						c.pv[i] = 5.01 + c.p[i].ft * 0.98;
						c.n[i] = c.p[i].sn;
					}
			},
		});
	};

// The fur ruff: the same roll, thicker, close round the neck and standing up from the shoulders
const furRuff = (J, o = {}) => {
	const sz = 1 + S(o, 'size') * 0.35;
	return roundNeck('neck', J, {
		on: 'ruff',
		draw(N) {
			const k = clamp((room(N) + 0.03) / 0.1, 0.62, 1);
			const r = 0.015 * k * Math.sqrt(sz);
			const op = o.open ? 0.07 : 0;
			const C = N.nest({ h: r * 1.25, w: r, taut: 1, on: N.ground(), chin: 0.03 * k })[0];
			const U = u => (op ? lerp(0.5 + op, 1.5 - op, u) % 1 : u);
			N.within(C, -r * 0.3, r * 1.4, 0.001);
			furRoll(N.kit, {
				closed: !op,
				len: C.L * (1 - op * 2),
				r,
				tuft: 0.038 * k * sz,
				gap: 0.026,
				lean: 0.3,
				fall: 0.1,
				col: 0,
				path: u => {
					const f = C.at(U(u));
					const a = Math.atan2(f.p[0] - C.rel.Q[0], f.p[2] - C.rel.Q[2]);
					const n = [sin(a) * 0.55, 0.83, cos(a) * 0.55];
					const d = [sin(a) * 0.86, -0.5, cos(a) * 0.86];
					return { p: Object.assign(add(f.p, [sin(a), 0, cos(a)], r * 0.3), { b: f.p }), n, d, w: f.w };
				},
			});
		},
	});
};

// feather and leaf collar

const blades =
	leafy =>
	(J, o = {}) => {
		const z = 1 + S(o, 'size') * 0.35;
		return roundNeck('folk', J, {
			on: 'collar',
			draw(N) {
				const k = clamp((room(N) + 0.03) / 0.1, 0.7, 1) * z;
				const rel = N.ground();
				const C = N.nest({ h: 0.007, w: 0.006, taut: 1, on: rel, chin: 0.028 })[0];
				const c = N.kit;
				const full = (leafy ? 0.078 : 0.088) * k;
				const at = N.apron(C, rel, full, 12);
				const round1 = t => C.L + t * full * 5.0;
				for (const [L, wd, k0, off] of leafy
					? [
							[1, 0.023, 0.003, 0],
							[0.67, 0.02, 0.0085, 0.5],
						]
					: [
							[1, 0.019, 0.003, 0],
							[0.68, 0.017, 0.0085, 0.5],
						]) {
					const n = max(11, round(round1(L * 0.6) / (wd * k * (leafy ? 1.72 : 1.62))));
					const nv = 8;
					for (let i = 0; i < n; i++) {
						const u0 = (i + off) / n;
						const len = L * (0.95 + 0.06 * sin(i * 2.7));
						c.sheet({
							nu: 4,
							nv,
							inn: 0,
							solid: 1,
							th: 0.0018,
							sg: 0,
							r: (u, v) => (v > 0.74 ? 6 : off ? 3 : 0),
							ri: 2,
							c: () => [0, rel.Q[1], rel.Q[2]],
							w: (p, u, v) => at(u0, v * len).w,
							P: (u, v) => {
								const x = u * 2 - 1;
								const t = v * len;
								const w1 =
									wd *
									k *
									(leafy
										? sin(PI * clamp(v * 0.92 + 0.07)) ** 0.85
										: sin(PI * clamp(v * 0.86 + 0.13)) ** 0.55);
								const q = at(u0 + (x * w1) / round1(t), t);
								return add(q.p, q.n, k0 + 0.0034 * (1 - x * x) + 0.006 * v * v);
							},
						});
					}
				}
				N.ribbon(C, 0.0125, 0.0062);
				const Z = N.front(C, { L: 0.012, W: 0.01 });
				Z.add(q => {
					q.grid(
						(u, v) => {
							const [r, h] = [
								[0, 0.015],
								[0.52, 0.0143],
								[0.84, 0.0118],
								[1, 0.007],
								[0.92, 0.004],
							][round(v * 4)];
							const a = TAU * u;
							return Z.map(0.0105 * r * sin(a), 0.0085 * r * cos(a), h);
						},
						22,
						4,
						{ raw: 1, soft: 1, col: R(4) },
					);
				});
			},
		});
	};

// cravat

const cravat = (J, o = {}) =>
	roundNeck('neck', J, {
		on: 'tie',
		draw(N) {
			const rel = N.ground();
			const C = N.loop({ drop: 0.004, lift: 0.005, side: 0.004, slack: 0, on: rel });
			const c = N.kit;
			roll(N, C, rel, { h: 0.0125, w: 0.005, ph: 1, nv: 12 });
			const f = C.at(0.5);
			const y0 = f.p[1] - 0.004;
			const L = 0.118 * (1 + S(o, 'len') * 0.4);
			for (let i = 0; i < 3; i++) {
				const l = L * [1, 0.72, 0.42][i];
				const wd = [0.046, 0.04, 0.03][i];
				const lift = 0.004 + i * 0.0062;
				const nv = 14;
				c.sheet({
					nu: 36,
					nv,
					inn: 'all',
					solid: 1,
					th: 0.0018,
					sg: 0,
					ri: i ? 0 : 2,
					r: (u, v) => (!i && v < 1.05 / nv ? 6 : 0),
					c: () => [0, y0 - 0.05, rel.Q[2]],
					w: () => f.w,
					P: (u, v) => {
						const x = u * 2 - 1;
						const t = 1 - v;
						const fold = cos(x * PI * (3 - i * 0.5) + i * 0.9);
						const p = [
							x * wd * lerp(0.2, 1, smooth(0, 0.8, t)),
							y0 - l * t * (1 - 0.2 * x * x) + 0.005 * fold * t,
							rel.Q[2] + 0.12,
						];
						for (let k = 0; k < 6; k++) p[2] = rel.at(...rel.polar(p).slice(0, 2))[2];
						return add(
							p,
							rel.off(p)[1],
							max(
								0.0022,
								lift + 0.0052 * fold * smooth(0, 0.25, t) + 0.006 * sin(PI * t ** 0.7) * (1 - x * x),
							),
						);
					},
				});
			}
			const Z = N.front(C, { L: 0.03, W: 0.012 });
			Z.add(q => {
				q.grid(
					(u, v) => {
						const [r, k] = [
							[0, 0.0225],
							[0.55, 0.0222],
							[0.86, 0.0204],
							[1, 0.0178],
							[0.92, 0.015],
						][round(v * 4)];
						const a = TAU * u;
						return Z.map(0.01 * r * sin(a), -0.006 + 0.0118 * r * cos(a), k);
					},
					24,
					4,
					{ raw: 1, soft: 1, col: R(5) },
				);
				q.grid(
					(u, v) => {
						const e = (PI / 2) * v;
						const a = TAU * u;
						return Z.map(
							0.0066 * cos(e) * sin(a),
							-0.006 + 0.0082 * cos(e) * cos(a),
							0.0216 + 0.0042 * sin(e),
						);
					},
					20,
					5,
					{ raw: 1, soft: 1, col: R(4) },
				);
			});
		},
	});

// tie A band under the collar, a knot in its gap, and two blades that lie on the shirt
const TIEZ = p =>
	(p.kind === 'skin' && p.key === 'body') || (p.kind === 'cloth' && /^(top|legs)$/.test(p.key));
const OVER = p =>
	p.kind === 'cloth' &&
	/^(belt|harness|chestplate|armour|work|tech|folk|waistlay|waistplate|apron)$/.test(p.key);
const necktie =
	loose =>
	(J, o = {}) =>
		roundNeck('neck', J, {
			on: 'tie',
			draw(N) {
				const c = N.kit;
				const low = loose && !N.thick();
				const C = N.thick()
					? N.nest({ h: 0.008, w: 0.004, taut: 1 })[0]
					: N.loop({ drop: low ? 0.05 : 0.007, lift: 0.001, side: 0.003, slack: low ? 0.02 : 0 });
				if (!N.filled()) N.ribbon(C, 0.0135, 0.0024);
				const p = C.at(0.5).p;
				const yK = p[1] + 0.004;
				const nk = N.J[H('C_Neck')][1];
				const hip = N.J[H('C_Hips')][1];
				const m = N.m;
				const yW =
					nk -
					((nk - hip) * (m.nk[1] - lerp(m.waist + 0.045, m.waist - 0.02, 0.5 + S(o, 'len') * 0.5))) /
						(m.nk[1] - J[H('C_Hips')][1]);
				const box = { x0: -0.06, x1: 0.06, y0: yW - 0.11, y1: yK + 0.02 };
				const Z = N.depth(1, TIEZ, box);
				const over1 = N.depth(1, OVER, box);
				const over = (x, y) => {
					const z = over1(x, y);
					return z > Z(x, y) - 0.012 ? z : -9;
				}; // only what lies in front of the shirt, not the back of a belt
				// Where a rig, a corset or a belt lies over its way it ends 2 cm below their upper edge, behind them
				let yC = null;
				let yE = yW;
				for (let y = yK - 0.05, run = 0; y > yW - 0.075; y -= 0.004) {
					const on = [-0.012, 0, 0.012].every(x => over(x, y) > -8);
					run = on ? run + 0.004 : 0;
					if (run > 0.026) {
						yC = y + run;
						break;
					}
				}
				if (yC !== null && yC > yW - 0.045) yE = yC - 0.02;
				else yC = null; // an edge just below its own end draws it in as well
				const W = Array.from({ length: 13 }, (_, i) => {
					const y = lerp(yK, yE - 0.02, i / 12);
					return N.touch([0, y, Z(0, y)]);
				});
				const wide = 0.0245 + S(o, 'size') * 0.008;
				const blade = (x1, yB, w0, w1, gap, r) => {
					const y0 = yK - 0.016;
					const L = y0 - yB;
					const tip = w1 * 0.85;
					const mid = v => x1 * v;
					const half = v => lerp(w0, w1, v ** 0.6);
					const at = lies(Z, { mid, half, y0, L, gap, top: p[2] + gap });
					const nv = 26;
					c.sheet({
						nu: 8,
						nv,
						inn: 'all',
						solid: 1,
						th: 0.0022,
						sg: 0,
						r,
						ri: r,
						c: () => [0, yB, p[2] - 0.2],
						w: (_, u, v) => W[round((1 - v) * 12)],
						P: (u, v) => {
							const e = u * 2 - 1;
							const t = 1 - v;
							const y = y0 - t * L + tip * abs(e) * smooth(0.8, 1, t);
							const x = mid(t) + e * half(t);
							const z = at(e, t) + 0.0024 * (1 - e * e);
							const o = yC !== null && y < yC + 0.004 ? over(x, min(y, yC - 0.006)) : -9;
							return [x, y, o > -8 ? min(z, max(Z(x, y) + 0.0012, o - 0.0042)) : z];
						},
					});
				};
				blade(loose ? 0.01 : 0.005, yC !== null ? yE + 0.012 : yE + 0.045, 0.006, 0.0125, 0.0026, 7);
				blade(loose ? -0.01 : 0, yE, 0.0088, wide, 0.0086, 0);
				// the knot: wider at the top, a little uneven, with one dimple where the blade comes out
				const n0 = N.skin.n(0, N.skin.high(0, yK - 0.012));
				const t = clamp(Math.atan2(n0[1], n0[2]), 0, 0.5);
				const cs = cos(t);
				const sn = sin(t);
				const zK = max(p[2], Z(0, yK - 0.004), Z(0, yK - 0.02)) + 0.003;
				c.add(
					b =>
						b.grid(
							(u, v) => {
								const a = TAU * u;
								const s = sin(a);
								const k = cos(a);
								const hw = lerp(0.0142, 0.0098, v) * (v < 0.001 || v > 0.999 ? 0.8 : 1);
								const d = (0.0072 + 0.0024 * sin(PI * v)) * (v < 0.001 || v > 0.999 ? 0.72 : 1);
								const dim = 0.0022 * Math.exp(-((s / 0.3) ** 2)) * smooth(0.45, 1, v) * max(0, k);
								const x = Math.sign(s) * abs(s) ** 0.78 * hw + 0.001 * (0.5 - v);
								const z = Math.sign(k) * abs(k) ** 0.7 * d - dim;
								const y = 0.006 - 0.029 * v + 0.0022 * s * (v < 0.5 ? 1 : 0);
								return [x, yK + y * cs - z * sn, zK + z * cs + -y * sn + 0.003];
							},
							24,
							8,
							{ raw: 1, soft: 1, col: R(0) },
						),
					W[0],
					p,
				);
			},
		});

// ruff

const ruff = (J, o = {}) => {
	const sz = 1 + S(o, 'size') * 0.4;
	return roundNeck('neck', J, {
		on: 'ruff',
		draw(N) {
			const k = clamp((room(N) + 0.03) / 0.1, 0.62, 1);
			const nk = N.J[H('C_Neck')][1];
			const jaw = N.jaw();
			const on = N.relief(
				q =>
					(q.kind === 'skin' && q.key === 'body') ||
					/^headf/.test(q.key) ||
					(q.kind === 'cloth' && q.key === 'top'),
				['hold', 'fold', 'leaf'],
				N.skin,
			);
			const ringAt = y => N.band({ y, w: 0.013 * k, lift: 0.0042, dip: 0.01, on });
			const polar = p => Math.atan2(p[0] - N.skin.Q[0], p[2] - N.skin.Q[2]);
			let y = 0.036;
			{
				let most = 9;
				for (const p of ringAt(y).P) {
					const a = polar(p);
					if (abs(a) < 1.2)
						for (const r of [0.004, 0.02, 0.04])
							most = min(
								most,
								y + jaw(a, hypot(p[0] - N.skin.Q[0], p[2] - N.skin.Q[2]) + r) - 0.01 * k - p[1],
							);
				}
				y = max(0.004, min(y, most));
			}
			const C = ringAt(y);
			const W = 0.056 * sz * lerp(0.78, 1, k);
			const rows = +o.rows > 1 ? 2 : 1;
			const op = o.open ? 0.07 : 0;
			const U = u => (op ? lerp(0.5 + op, 1.5 - op, u) % 1 : u);
			const folds = round(lerp(8, 14, (S(o, 'folds') + 1) / 2));
			const amp = W * 0.235;
			const M = folds * 12;
			N.within(C, -0.004, W * 0.9, 0.001, -0.012);
			const low = N.ground(1);
			// the plain cone, held off everything below it by the depth of a fold, evenly all the way round
			const lay = (long, steep, room1) => {
				const T = [0, 0.1, 0.2, 0.35, 0.5, 0.7, 0.85, 1];
				const G = T.map(t => {
					const raw = Array.from({ length: M + 1 }, (_, i) => {
						const f = C.at(U(i / M));
						const a = polar(f.p);
						const al = lerp(0.62, 0.98, smooth(-1, 1, cos(a))) + steep;
						const d = [sin(a) * cos(al), -sin(al), cos(a) * cos(al)];
						const n = [sin(a) * sin(al), cos(al), cos(a) * sin(al)];
						let p = add(f.p, d, W * long * t);
						const need = 0.003 + (room1 + amp) * smooth(0, 0.8, t);
						let up = 0;
						for (let q = 0; q < 3; q++) {
							const [far] = low.off(add(p, n, up));
							if (far < need) up += min(0.03, need - far);
						}
						return { p, d, n, w: f.w, up: min(up, 0.07) };
					});
					const wrap = i => (op ? clamp(i, 0, M) : ((i % M) + M) % M);
					return raw.map((q, i) => {
						let m = 0;
						let s = 0;
						for (let e = -9; e <= 9; e++) {
							let h = 0;
							for (let g = -3; g <= 3; g++) h = max(h, raw[wrap(i + e + g)].up);
							const g = 10 - abs(e);
							m += h * g;
							s += g;
						}
						return { ...q, p: add(q.p, q.n, m / s) };
					});
				});
				return (u, t) => {
					const i = clamp(round(u * M), 0, M);
					const j = max(
						0,
						T.findIndex(v => v >= t - 1e-6),
					);
					const a = G[max(0, j - 1)][i];
					const b = G[j][i];
					const g = j ? (t - T[j - 1]) / (T[j] - T[j - 1]) : 1;
					const p = [0, 1, 2].map(x => lerp(a.p[x], b.p[x], g));
					const d0 = [0, 1, 2].map(x => b.p[x] - a.p[x]);
					const l = hypot(...d0);
					return { p, n: b.n, d: l > 1e-5 ? d0.map(v => v / l) : b.d, w: b.w };
				};
			};
			ruffles(N.kit, {
				at: lay(1, 0.1, 0),
				at2: lay(1.34, 0.14, 0),
				len: C.L * (1 - op * 2),
				W,
				folds,
				amp,
				rows,
				closed: !op,
				r: 0,
				edge: 1,
				ri: 0,
				gather: 0.46,
			});
			N.ribbon(C, 0.014 * k, 0.0034, op ? { nu: 64 } : {});
		},
	});
};

// bow and ribbon Two soft loops and a knot in the gap of the collar, on a narrow band
const bowtie =
	long =>
	(J, o = {}) =>
		roundNeck('neck', J, {
			on: 'tie',
			draw(N) {
				const c = N.kit;
				const C = N.thick()
					? N.nest({ h: 0.008, w: 0.004, taut: 1 })[0]
					: N.loop({ drop: 0.007, lift: 0.001, side: 0.003, slack: 0 });
				if (!N.filled()) N.ribbon(C, 0.009, 0.0022);
				const p = C.at(0.5).p;
				const y0 = p[1] - 0.002;
				const sz = S(o, 'size');
				const W1 = (long ? 0.052 : 0.046) * (1 + sz * 0.4);
				const H1 = (long ? 0.024 : 0.018) * (1 + sz * 0.3);
				const L = 0.125 * (1 + S(o, 'len') * 0.5);
				const Z = N.depth(1, q => TIEZ(q) || OVER(q), {
					x0: -0.1,
					x1: 0.1,
					y0: y0 - L - 0.03,
					y1: y0 + H1 + 0.02,
				});
				const back = p[2] - 0.03;
				const far = (x, y) => max(back, Z(x, y));
				const z0 = max(p[2], far(0, y0 - 0.006), far(0, y0 + 0.006)) + 0.0085;
				const T = N.touch([0, y0, z0 - 0.008]);
				if (long)
					for (const sd of [1, -1]) {
						const top = y0 - 0.004;
						const len = L * (sd > 0 ? 1 : 0.93);
						const mid = v => sd * lerp(0.004, 0.031, v ** 0.9);
						const half = v => lerp(0.007, 0.015, v ** 0.7);
						const at = lies(Z, { mid, half, y0: top, L: len, gap: sd > 0 ? 0.0052 : 0.003, top: z0 - 0.006 });
						const W = Array.from({ length: 9 }, (_, i) => {
							const y = top - (len * i) / 8;
							const x = mid(i / 8);
							return N.touch([x, y, Z(x, y)]);
						});
						c.sheet({
							nu: 6,
							nv: 18,
							inn: 'all',
							solid: 1,
							th: 0.0022,
							sg: 0,
							r: 0,
							ri: 0,
							c: () => [0, top - len, z0 - 0.2],
							w: (q, u, v) => W[round((1 - v) * 8)],
							P: (u, v) => {
								const e = u * 2 - 1;
								const t = 1 - v;
								const x = mid(t) + e * half(t);
								return [
									x,
									top - t * len + 0.013 * abs(e) * smooth(0.86, 1, t) - 0.006 * sd * e * smooth(0.86, 1, t),
									at(e, t) + 0.0016 * (1 - e * e) + 0.0022 * sin(t * 5 + sd) * smooth(0.1, 0.5, t),
								];
							},
						});
					}
				for (const sd of [1, -1]) {
					const M1 = Array.from({ length: 13 }, (_, j) => {
						const t = j / 12;
						const x = sd * (0.004 + W1 * t);
						const h = lerp(0.006, H1, smooth(0, 0.75, t)) * 0.8;
						let z = -9;
						for (const k of [-1, 0, 1]) z = max(z, Z(x, y0 + h * k));
						return max(z + 0.0085 * (1 - 0.4 * t), z0 - 0.001 - 0.01 * t * t - (long ? 0.004 * t : 0));
					});
					for (let q = 0; q < 2; q++)
						for (let j = 1; j < 12; j++) M1[j] = max(M1[j], (M1[j - 1] + M1[j + 1]) / 2);
					c.add(
						b =>
							b.grid(
								(u, v) => {
									const a = TAU * u;
									const t = v;
									const h = lerp(0.006, H1, smooth(0, 0.75, t)) * (long ? 1 - 0.22 * smooth(0.8, 1, t) : 1);
									const d =
										0.0068 *
										(1 + 0.45 * sin(t * PI)) *
										(1 - 0.55 * smooth(0.85, 1, t)) *
										(1 - 0.3 * max(0, -sin(a)));
									const f = clamp(t) * 12;
									const j = min(11, floor(f));
									return [
										sd * (0.004 + W1 * t),
										y0 + h * cos(a) - (long ? 0.01 * t * t : 0) - 0.0012 * cos(a * 2) * t,
										lerp(M1[j], M1[j + 1], f - j) + d * sin(a),
									];
								},
								20,
								12,
								{ raw: 1, soft: 1, flip: sd < 0, open: 1, col: (u, v) => R(v > 0.95 && long ? 6 : 0) },
							),
						T,
						p,
					);
				}
				c.add(
					b =>
						b.blob([0, y0, z0 + 0.003], [0.0085, 0.0105, 0.0075], {
							e: 0.8,
							nu: 16,
							nv: 10,
							soft: 1,
							col: R(o.gem ? 4 : 7),
						}),
					T,
					p,
				);
			},
		});

OUTFITS2.folk.feather.make = blades(0);
OUTFITS2.folk.leaf.make = blades(1);

// They take the place of the older ones in wear.js, under the same names and with the same options
const cowl = wrap(1);
const scarf = wrap(0);
const collar = fur(0);
const shawl = fur(1);
const bow = bowtie(0);
const ribbon = bowtie(1);
const straight = necktie(0);
const loosened = necktie(1);
Object.assign(WEAR, {
	cowl: (J, o) => cowl(J, o),
	scarf: (J, o) => scarf(J, o),
	fur: (J, o = {}) =>
		(o.s === 'ruffle' ? ruff : o.s === 'ruff' ? furRuff : o.s === 'shawl' ? shawl : collar)(J, o),
	tie: (J, o = {}) =>
		(o.s === 'cravat'
			? cravat
			: o.s === 'loose'
				? loosened
				: o.s === 'bow'
					? bow
					: o.s === 'ribbon'
						? ribbon
						: straight)(J, o),
});
