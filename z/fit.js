// Fitting: everything worn on the head is modelled on a person's head
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { frame, hatFit, pressHair } from './face.js';
import { solid } from './gear.js';
import { headNow } from './heads.js';
import { surfaceOf as critterSurface } from './critter.js';
const { sin, cos, abs, min, max, hypot, sqrt, atan2, asin, floor, round, PI } = Math;
const TAU = PI * 2;
export const DOME = { x: 0.121, y: 0.131, z: 0.131 }; // the standard hat, about F.c moved back 6 mm

const NA = 72;
const NE = 37;
// surface: { c, R(direction) }
export function fitting(surface, F, [k, ky] = [1, 1], gap = 0.004) {
	let T = new Float32Array(NA * NE);
	let mean = 0;
	for (let j = 0; j < NE; j++)
		for (let i = 0; i < NA; i++) {
			const a = (i / NA) * TAU;
			const e = (j / (NE - 1) - 0.5) * PI;
			T[j * NA + i] = surface.R([sin(a) * cos(e), sin(e), cos(a) * cos(e)]);
		}
	for (let n = 0; n < 3; n++) {
		const C = T.slice();
		for (let j = 0; j < NE; j++)
			for (let i = 0; i < NA; i++) {
				const g = (a, b) => C[clamp(b, 0, NE - 1) * NA + ((a + NA) % NA)];
				T[j * NA + i] = max(
					C[j * NA + i] * 0.998,
					(g(i, j) * 2 + g(i + 1, j) + g(i - 1, j) + g(i, j + 1) + g(i, j - 1)) / 6,
				);
			}
	}
	for (let j = NE >> 1; j < NE - 4; j++) for (let i = 0; i < NA; i++) mean += T[j * NA + i];
	const m = clamp(mean / (NA * (NE - 4 - (NE >> 1))) / 0.128, 0.85, 1.35);
	const R = d => {
		const a = ((atan2(d[0], d[2]) / TAU) * NA + NA) % NA;
		const e = clamp((asin(clamp(d[1], -1, 1)) / PI + 0.5) * (NE - 1), 0, NE - 1.001);
		const i = floor(a);
		const j = floor(e);
		const u = a - i;
		const v = e - j;
		const g = (p, q) => T[q * NA + (p % NA)];
		return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v);
	};
	const c0 = [0, F.c[1], F.c[2] - 0.006];
	const c1 = surface.c;
	const D = d => 1 / hypot(d[0] / (DOME.x * k), d[1] / (DOME.y * ky), d[2] / (DOME.z * k));
	const turn = (a, b, f) => q => {
		const d = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
		const s = hypot(...d);
		if (s < 1e-6) return [...b];
		const u = d.map(v => v / s);
		const r = f(u, s);
		return [b[0] + u[0] * r, b[1] + u[1] * r, b[2] + u[2] * r];
	};

	const IN = [
		[0, 0],
		[0.5, 0.4],
		[0.9, 0.55],
		[1, 1],
	];
	const ease = (x, a, b) => {
		for (let i = 1; i < IN.length; i++)
			if (x <= IN[i][a] || i === IN.length - 1)
				return lerp(IN[i - 1][b], IN[i][b], (x - IN[i - 1][a]) / (IN[i][a] - IN[i - 1][a]));
	};
	const fwd = turn(c0, c1, (u, s) => {
		const d = D(u);
		const r = R(u);
		return s >= d
			? r + gap + (s - d) * m
			: s < d * 0.5
				? (s / d) * 2 * (r + gap * 0.4)
				: r + gap * ease(s / d, 0, 1);
	});
	const inv = turn(c1, c0, (u, s) => {
		const d = D(u);
		const r = R(u);
		return s >= r + gap
			? d + (s - r - gap) / m
			: s < r + gap * 0.4
				? (s / (r + gap * 0.4)) * d * 0.5
				: d * ease((s - r) / gap, 1, 0);
	});
	return { fwd, inv, m, R };
}

function refine(p, f, L, passes = 3) {
	for (let q = 0; q < passes; q++) {
		const X = p.pos;
		const I = p.idx;
		const at = i => f([X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]);
		const Y = Array.from({ length: p.n }, (_, i) => at(i));
		const mid = new Map();
		const pos = [];
		const nor = [];
		const uv = [];
		const si = [];
		const sw = [];
		let n = p.n;
		const W = p.uv.length / p.n;
		const half = (a, b) => {
			const d = hypot(Y[a][0] - Y[b][0], Y[a][1] - Y[b][1], Y[a][2] - Y[b][2]);
			if (d < L) return -1;
			const k = min(a, b) * 65536 * 4 + max(a, b);
			let m = mid.get(k);
			if (m === undefined) {
				m = n++;
				mid.set(k, m);
				for (let c = 0; c < 3; c++) {
					pos.push((X[a * 3 + c] + X[b * 3 + c]) / 2);
					nor.push((p.nor[a * 3 + c] + p.nor[b * 3 + c]) / 2);
				}
				for (let c = 0; c < W; c++) uv.push((p.uv[a * W + c] + p.uv[b * W + c]) / 2);
				for (let c = 0; c < 4; c++) {
					si.push(p.si[a * 4 + c]);
					sw.push(p.sw[a * 4 + c]);
				}
			}
			return m;
		};
		const out = [];
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, c] = [I[i], I[i + 1], I[i + 2]];
			const u = half(a, b);
			const v = half(b, c);
			const w = half(c, a);
			const k = (u >= 0) + (v >= 0) + (w >= 0);
			if (!k) out.push(a, b, c);
			else if (k === 3) out.push(a, u, w, u, b, v, w, v, c, u, v, w);
			else if (k === 1) {
				if (u >= 0) out.push(a, u, c, u, b, c);
				else if (v >= 0) out.push(a, b, v, a, v, c);
				else out.push(a, b, w, w, b, c);
			} else if (u < 0) out.push(a, b, v, a, v, w, w, v, c);
			else if (v < 0) out.push(a, u, w, u, b, c, u, c, w);
			else out.push(a, u, c, u, v, c, u, b, v);
		}
		if (n === p.n || n > 60000) return;
		const F = (o, e) => {
			const A = new Float32Array(o.length + e.length);
			A.set(o);
			A.set(e, o.length);
			return A;
		};
		p.pos = F(X, pos);
		p.nor = F(p.nor, nor);
		p.uv = F(p.uv, uv);
		p.sw = F(p.sw, sw);
		const S = new Uint16Array(p.si.length + si.length);
		S.set(p.si);
		S.set(si, p.si.length);
		p.si = S;
		p.idx = out;
		p.n = n;
	}
}
// Moves a piece and its joints; surface directions turn with it
function carry(p, f, L = 0) {
	if (L && !p.morphs?.length) refine(p, f, L);
	const X = p.pos;
	const N = p.nor;
	const h = 5e-4;
	for (let i = 0; i < p.n * 3; i += 3) {
		const q = [X[i], X[i + 1], X[i + 2]];
		const o = f(q);
		const a = f([q[0] + h, q[1], q[2]]).map((v, c) => v - o[c]);
		const b = f([q[0], q[1] + h, q[2]]).map((v, c) => v - o[c]);
		const e = f([q[0], q[1], q[2] + h]).map((v, c) => v - o[c]);
		const x = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
		const A = x(b, e);
		const B = x(e, a);
		const C = x(a, b);
		const n = [0, 1, 2].map(c => A[c] * N[i] + B[c] * N[i + 1] + C[c] * N[i + 2]);
		const l = hypot(...n);
		X.set(o, i);
		if (l > 0)
			N.set(
				n.map(v => v / l),
				i,
			);
	}
	for (const b of p.addBones || []) b.at = f(b.at);
}

const looks = list =>
	list
		.filter(
			p =>
				p.kind === 'hair' ||
				(p.key === 'body' && /_SKIN/.test(p.name)) ||
				/^(headfur|critter|kit|muzzle|snout)$/.test(p.key) ||
				p.part?.key === 'muzzle',
		)
		.map(p => p.pos);
const alike = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const NT = 90;
const NY = 74;
const wrapA = a => atan2(sin(a), cos(a));
const seen = new WeakMap();
const cells = (F, list, want, y0, dy, far) => {
	const M = new Float32Array(NT * NY);
	const put = (x, y, z) => {
		const j = round((y - y0) / dy);
		const q = z - F.az;
		if (j < 0 || j >= NY) return;
		if (far && hypot(x, q) > far(atan2(x, q), y)) return;
		const k = j * NT + ((round((atan2(x, q) / TAU) * NT) + NT) % NT);
		M[k] = max(M[k], hypot(x, q));
	};
	let any = 0;
	for (const p of list) {
		if (!want(p) || !p.idx.length) continue;
		any = 1;
		const P = p.pos;
		const I = p.idx;
		for (let t = 0; t < I.length; t += 3) {
			const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
			if (P[a + 1] < y0 || abs(P[a]) > 0.3) continue;
			for (const [f, g, q] of [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
				[0.34, 0.33, 0.33],
				[0.5, 0.5, 0],
				[0, 0.5, 0.5],
				[0.5, 0, 0.5],
			])
				put(
					P[a] * f + P[b] * g + P[c] * q,
					P[a + 1] * f + P[b + 1] * g + P[c + 1] * q,
					P[a + 2] * f + P[b + 2] * g + P[c + 2] * q,
				);
		}
	}
	return any ? M : null;
};
const relax = (M, n, keep) => {
	for (let q = 0; q < n; q++) {
		const C = M.slice();
		for (let j = 0; j < NY; j++)
			for (let i = 0; i < NT; i++) {
				const k = j * NT + i;
				let s = 0;
				let w = 0;
				for (const v of [
					C[j * NT + ((i + 1) % NT)],
					C[j * NT + ((i + NT - 1) % NT)],
					C[min(NY - 1, j + 1) * NT + i],
					C[max(0, j - 1) * NT + i],
				])
					if (v) {
						s += v;
						w++;
					}
				if (!w) continue;
				M[k] = C[k] ? max(C[k] * keep, (C[k] + s / w) / 2) : s / w;
			}
	}
	return M;
};
// The head as it is now: headNow's points, and skin(angle, y, off): a point off the surface, 0 = front
export function measure(B, list = ctx.list || []) {
	const h = headNow(B, list);
	const F = h.F;
	const face = list.find(p => p.key === 'body' && /Face_00_SKIN/.test(p.name) && p.n > 400) || B.prims[0];
	const now = looks(list);
	const was = seen.get(list);
	if (was && was.S === list.surface && alike(was.now, now)) return was.m;
	const y0 = F.chin - 0.1;
	const dy = 0.0038;
	const look = M => (th, y) => {
		const u = ((((th / TAU) * NT) % NT) + NT) % NT;
		const v = clamp((y - y0) / dy, 0, NY - 1.01);
		const i = floor(u);
		const j = floor(v);
		const g = (a, b) => M[b * NT + (a % NT)];
		return lerp(lerp(g(i, j), g(i + 1, j), u - i), lerp(g(i, j + 1), g(i + 1, j + 1), u - i), v - j);
	};
	let rad;
	const S = list.surface;
	const kit = p => /^(kit|muzzle|snout|beak\w*|bill)$/.test(p.key) || p.part?.key === 'muzzle';
	if (!S && !h.form && !list.some(kit))
		rad = (th, y) => {
			const q = F.skin(th, y);
			const r = hypot(q[0], q[2] - F.az);
			if (abs(th) > 0.7) return r;
			const z = h.z(q[0], y);
			return z === null ? r : max(r, hypot(q[0], z - F.az));
		};
	else {
		const base = S
			? (() => {
					const f = fitting(S, F, [1, 1], 0);
					const R = f.R;
					const inside = q => {
						const d = [q[0] - S.c[0], q[1] - S.c[1], q[2] - S.c[2]];
						const s = hypot(...d) || 1e-6;
						return s < R(d.map(v => v / s));
					};
					return (th, y) => {
						let a = 0;
						let b = 0.32;
						for (let i = 0; i < 13; i++) {
							const r = (a + b) / 2;
							inside([sin(th) * r, y, F.az + cos(th) * r]) ? (a = r) : (b = r);
						}
						return a;
					};
				})()
			: null;
		const M =
			cells(
				F,
				list,
				p =>
					S
						? kit(p) || (p.key === 'body' && /Face_00_SKIN/.test(p.name) && !S.plain)
						: (p.key === 'body' && /_SKIN/.test(p.name)) || p.key === 'headfur' || kit(p),
				y0,
				dy,
			) || new Float32Array(NT * NY);
		if (base)
			for (let j = 0; j < NY; j++)
				for (let i = 0; i < NT; i++) {
					const k = j * NT + i;
					const th = wrapA((i / NT) * TAU);
					M[k] = max(base(th, y0 + j * dy), abs(th) < 1 ? M[k] : 0);
				}
		const L = look(relax(M, 4, 0.996));
		rad = (th, y) => L(th, y) || 0.09;
	}
	const sn = h.snout || (list.some(kit) ? ctx.snout : null);
	const nose =
		sn && !sn.q?.beak && !sn.trunk
			? (th, y) => {
					if (abs(th) > 1.1 || y > sn.root.y + sn.root.h * 1.7 || y < sn.root.y - sn.root.h * 2.4) return 0;
					let R0 = 0;
					for (let z = sn.root.z; z <= sn.tip[2] + 0.001; z += 0.004) {
						const w = sn.half(z);
						const x = min(w, abs(Math.tan(th)) * (z - F.az));
						const t = sn.top(z) + 0.003;
						const u = sn.under(z) - 0.003;
						if (abs(Math.tan(th)) * (z - F.az) <= w * 1.04 && y <= t && y >= u)
							R0 = max(R0, hypot(x, z - F.az));
					}
					return R0 ? R0 + 0.014 * Math.exp(-((th / 0.3) ** 2)) * smooth(0.03, 0.008, abs(y - sn.tip[1])) : 0;
				}
			: null;
	const over =
		nose &&
		(() => {
			const M = new Float32Array(NT * NY);
			for (let j = 0; j < NY; j++)
				for (let i = 0; i < NT; i++) {
					const th = wrapA((i / NT) * TAU);
					M[j * NT + i] = max(rad(th, y0 + j * dy), nose(th, y0 + j * dy));
				}
			return look(relax(relax(M, 3, 1), 2, 0.998));
		})();
	const skin = (th, y, off = 0) => {
		const r = (over ? over(th, y) : rad(th, y)) + off;
		return [sin(th) * r, y, F.az + cos(th) * r];
	};
	const front = (x, y) => {
		let z = h.eye[2];
		for (let i = 0; i < 7; i++) {
			const r = rad(atan2(x, max(0.02, z - F.az)), y);
			z = lerp(z, F.az + sqrt(max(1e-6, r * r - x * x)), 0.8);
		}
		return S?.plain ? z : max(z, h.z(x, y) ?? -9);
	};

	let TM = null;
	const tent = () => {
		if (!TM) {
			const M =
				cells(
					F,
					list,
					p => p.key === 'body' && /Face_00_SKIN/.test(p.name) && p.n > 400,
					y0,
					dy,
					(th, y) => (abs(th) < 1.45 && y < F.ey + 0.01 && y > F.chin - 0.045 ? 0.2 : 0),
				) || new Float32Array(NT * NY);
			for (let j = 0; j < NY; j++) {
				const y = y0 + j * dy;
				if (y > F.ey + 0.01 || y < F.chin - 0.045) continue;
				for (let i = 0; i < NT; i++) {
					const th = wrapA((i / NT) * TAU);
					if (abs(th) < 1.3) M[j * NT + i] = max(M[j * NT + i], rad(th, y));
				}
			}
			TM = look(relax(M, 5, 0.9995));
		}
		return TM;
	};
	const HM = cells(
		F,
		list,
		p => p.kind === 'hair',
		y0,
		dy,
		S || h.form ? (th, y) => rad(th, y) + 0.045 : () => 0.152,
	);
	const hair = HM ? look(relax(HM, 3, 0.97)) : () => 0;
	const m = { ...h, snout: sn, skin, front, hair, tent, S };
	seen.set(list, { now, S, m });
	return m;
}

// carrying the pieces over
const human = new WeakMap();
const old = B => {
	let m = human.get(B);
	if (!m) {
		const F = frame(B);
		human.set(
			B,
			(m = {
				F,
				r: (th, y) => {
					const q = F.skin(clamp(th, -1.5, 1.5), y);
					return hypot(q[0], q[2] - F.az);
				},
			}),
		);
	}
	return m;
};
const REACH = /^(hat|clips|wholehat)$/;
const GLASS = /^glasses$/;
const MASK = /^mask$/;
const RING = /^rings$/;
const eyeOf = B => {
	const h =
		human2.get(B) ||
		headNow(
			B,
			B.prims.map(p => ({ ...p, key: 'body' })),
		);
	human2.set(B, h);
	return [h.eyeW, h.eyeH];
};
const human2 = new WeakMap();
export { eyeOf }; // half width and half height of a person's eye, to scale things made for it

function onEyes(p, m, B) {
	const F = m.F;
	const sx = clamp(m.eye[0] / F.ex, 0.8, 1.5);
	const sy = clamp(m.eyeH / eyeOf(B)[1], 1, 1.45);
	const dy = m.eye[1] - F.ey;
	const X = p.pos;
	const edge = F.ez + 0.01;
	const beast = !m.S?.plain && !!(m.form || m.S);
	const gap = m.S?.plain ? 0.005 : 0.003;
	for (let i = 1; i < p.n * 3; i += 3)
		if (X[i + 1] > F.az) X[i] = F.ey + (X[i] - F.ey) * lerp(1, sy, smooth(F.az, edge, X[i + 1]));
	let dz = m.eye[2] - F.ez;
	for (let i = 0; i < p.n * 3; i += 3)
		if (X[i + 2] > edge) dz = max(dz, m.front(X[i] * sx, X[i + 1] + dy) + (beast ? 0 : 0.0035) - X[i + 2]);
	carry(
		p,
		([x, y, z]) => {
			const w = smooth(F.az - 0.01, edge, z);
			const a = abs(x) * sx;
			const Z = z + dz * w;
			const q = m.skin(clamp(atan2(a, Z - F.az), 0, 2.2), y + dy, gap);
			const side = max(
				a,
				w < 0.999 ? hypot(q[0], q[2] - F.az) * sin(clamp(atan2(a, Z - F.az), 0.01, 2.2)) : 0,
			);
			const X2 = lerp(side, a, w);
			const th = atan2(X2, Z - F.az);
			const r0 = hypot(X2, Z - F.az);
			const g = m.skin(th, y + dy, gap);
			const hug = hypot(g[0], g[2] - F.az);
			const r1 = beast
				? lerp(
						hug - gap + lerp(0.0085, -0.034, smooth(1.12, 1.24, th)),
						max(r0, hug),
						smooth(F.az + 0.05, edge, z),
					)
				: max(r0, hug);
			return [Math.sign(x) * sin(th) * r1, y + dy, F.az + cos(th) * r1];
		},
		m.S?.plain ? 0.007 : 0,
	);
}
// Masks keep their distance from the skin all the way round
function onFace(p, m, B, list) {
	const F = m.F;
	const scarf = /^gaiter/.test(p.name) && !!m.form && !m.S;
	const bare = scarf ? bareSkin(list, F) : null;
	const o = old(B);
	const person = !m.S && !m.form && !m.snout;
	const dy = m.S?.plain ? 0 : person ? 0 : (m.mouth?.[1] ?? F.my) - F.my;
	const my = person ? (list.mouth ?? F.my) - F.my : 0;
	const chin = person ? (list.chin ?? F.chin) - F.chin : 0;
	const tent = person ? m.tent() : null;
	const loops = !person && !m.S?.plain && !/^gaiter/.test(p.name);
	if (loops) shortLoops(p, F);
	// a person's mask follows a moved mouth and reaches down to a moved chin
	const drop = y => (y > F.my ? my * smooth(F.ey - 0.01, F.my, y) : lerp(my, chin, smooth(F.my, F.chin, y)));
	carry(p, ([x, y, z]) => {
		const q = z - F.az;
		const th = atan2(x, q);
		const r = hypot(x, q);
		const w = person ? smooth(1.5, 1.15, abs(th)) : 1;
		const Y =
			y + (person ? drop(y) * w : dy) - (scarf ? 0.024 * smooth(F.chin - 0.004, F.chin - 0.05, y) : 0);
		const n = m.skin(th, Y);
		const s = hypot(n[0], n[2] - F.az);
		const petit = !!m.S && !m.S.plain && /^gaiter/.test(p.name);
		const t0 = petit
			? s + lerp(r - o.r(th, y), min(r - o.r(th, y), 0.005), smooth(0.7, 1.1, abs(th)))
			: r + w * (max(s, tent ? tent(th, Y) : 0) - o.r(th, y));
		const t = scarf
			? max(
					lerp(
						t0,
						min(t0, r + 0.005),
						max(smooth(0.75, 1.25, abs(th)), smooth(F.chin + 0.008, F.chin - 0.014, Y)),
					),
					bare(th, Y) + 0.0055,
				)
			: loops
				? lerp(t0, s - 0.007, smooth(1.05, 1.16, abs(th)))
				: t0;
		return [sin(th) * t, Y, F.az + cos(th) * t];
	});
	if (scarf) flatten(p, list, F);
}
// How far out the skin itself reaches, without any fur on it
function bareSkin(list, F) {
	const y0 = F.chin - 0.1;
	const dy = 0.0038;
	const M =
		cells(
			F,
			list,
			p => p.key === 'body' && /_SKIN/.test(p.name),
			y0,
			dy,
			(th, y) => (y < F.chin - 0.012 ? 0.07 : 0.135),
		) || new Float32Array(NT * NY);
	relax(M, 4, 1);
	return (th, y) => {
		const u = ((((th / TAU) * NT) % NT) + NT) % NT;
		const v = clamp((y - y0) / dy, 0, NY - 1.01);
		const i = floor(u);
		const j = floor(v);
		const g = (a, b) => M[b * NT + (a % NT)];
		return max(g(i, j), g(i + 1, j), g(i, j + 1), g(i + 1, j + 1));
	};
}
// Fur inside the scarf lies flat; just above its edge it bends back out
function flatten(p, list, F) {
	const y0 = F.chin - 0.1;
	const dy = 0.0038;
	const M = cells(F, [p], () => true, y0, dy);
	if (!M) return;
	const lo = new Float32Array(NT).fill(9);
	const hi = new Float32Array(NT).fill(-9);
	for (let i = 0; i < NT; i++)
		for (let j = 0; j < NY; j++)
			if (M[j * NT + i]) {
				lo[i] = min(lo[i], y0 + j * dy);
				hi[i] = max(hi[i], y0 + j * dy);
			}
	relax(M, 6, 0.998);
	for (const q of list)
		if (/^(headfur|headform)$/.test(q.key) || /^bit_(cheeks|jowls|chin|mane)$/.test(q.part?.key || '')) {
			const X = q.pos;
			for (let i = 0; i < q.n * 3; i += 3) {
				const z = X[i + 2] - F.az;
				const th = atan2(X[i], z);
				const k = (round((th / TAU) * NT) + NT) % NT;
				const y = X[i + 1];
				const w = max(smooth(0.48, 0.78, abs(th)), smooth(F.chin + 0.012, F.chin - 0.006, y));
				if (!w || y < lo[k] || y > hi[k] + 0.03) continue;
				let at = 9;
				{
					const j = clamp(round((min(y, hi[k]) - y0) / dy), 0, NY - 1);
					for (let a = -3; a <= 3; a++)
						for (let b = -1; b <= 1; b++) {
							const v = M[clamp(j + b, 0, NY - 1) * NT + ((k + a + NT) % NT)];
							if (v) at = min(at, v);
						}
					if (at > 8) at = 0;
				}
				const most = at - 0.0045 + max(0, y - hi[k]) * 1.3;
				const g = hypot(X[i], z);
				if (!at || g <= most) continue;
				const t = lerp(g, most, w);
				X[i] = sin(th) * t;
				X[i + 2] = F.az + cos(th) * t;
			}
			const low = v => {
				const k = (round((atan2(X[v * 3], X[v * 3 + 2] - F.az) / TAU) * NT) + NT) % NT;
				return lo[k] < 9 && X[v * 3 + 1] < lo[k] + 0.012;
			};
			const I = q.idx;
			const keep = [];
			for (let t = 0; t < I.length; t += 3)
				if (!low(I[t]) || !low(I[t + 1]) || !low(I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]);
			q.idx = keep;
		}
}

function onSnout(p, m, B) {
	const F = m.F;
	const o = old(B);
	const t0 = m.snout;
	const sn = t0.trunk
		? {
				root: t0.root,
				tip: [0, t0.root.y, t0.root.z + t0.root.h * 1.5],
				trunk: 1,
				half: () => t0.root.w * 1.02,
				top: () => t0.root.y + t0.root.h,
				under: () => t0.root.y - t0.root.h,
			}
		: t0;
	const z0 = sn.root.z;
	const z1 = sn.tip[2];
	const len = max(0.012, z1 - z0);
	const yl = F.chin - 0.004;
	const yh = F.ey - 0.03;
	const edge = 1.05;
	const f0 = 0.34;
	const side = z => max(0.004, sn.half(z));
	const at = (th, y, d) => {
		const sg = th < 0 ? -1 : 1;
		const s = min(1, abs(th) / edge);
		const v = clamp((y - yl) / (yh - yl), -0.15, 1.15);
		const tip = side(z1 - len * 0.12);
		let x;
		let z;
		let nx;
		let nz;
		if (s < f0) {
			const q = ((s / f0) * PI) / 2;
			x = tip * sin(q);
			z = z1 - tip * 0.55 * (1 - cos(q));
			nx = sin(q);
			nz = cos(q);
		} else {
			const k = (s - f0) / (1 - f0);
			z = lerp(z1 - tip * 0.55, z0 + len * 0.12, k);
			x = side(min(z, z1 - len * 0.12));
			nx = 1;
			nz = 0;
		}
		const zz = clamp(z, z0, z1 - len * 0.1);
		const T = sn.top(zz);
		const U = sn.under(zz);
		const mid = (T + U) / 2;
		const h = max(0.004, (T - U) / 2);
		const a = lerp(-1.3, 1.3, v);
		const g = 0.0035 + max(0, d - 0.006);
		const c = cos(a) ** 0.6;
		return [sg * (x * lerp(0.45, 1, c) + nx * g * c), mid + sin(a) * (h + g), z + nz * g];
	};
	shortLoops(p, F);
	carry(p, ([x, y, z]) => {
		const q = z - F.az;
		const th = atan2(x, q);
		const r = hypot(x, q);
		const d = r - o.r(th, y);
		const a = at(clamp(th, -edge, edge), y, d);
		const w = smooth(edge, edge + 0.14, abs(th));
		if (!w) return a;
		const e = m.skin(
			(th < 0 ? -1 : 1) * min(abs(th), 1.45),
			lerp(a[1], F.ey - 0.03 + (m.eye[1] - F.ey), w),
			-0.01 * w + 0.002,
		);
		const b = a.map((v, i) => lerp(v, e[i], w));
		return b;
	});
}

function shortLoops(p, F) {
	const X = p.pos;
	const far = i => abs(atan2(X[i * 3], X[i * 3 + 2] - F.az)) > 1.17;
	const I = p.idx;
	const keep = [];
	for (let t = 0; t < I.length; t += 3)
		if (!far(I[t]) || !far(I[t + 1]) || !far(I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]);
	p.idx = keep;
}

const onTop = new WeakMap();
const under = new WeakMap();
export function wearOver(list, F, S) {
	const on = list.filter(
		p => p.space === 'head' && (p.part?.key === 'hat' || p.key === 'hat') && p.idx.length,
	);
	if (!on.length) return;
	const was = list.seat?.at(list);
	const to = fitting(S, F, was ? [1, 1] : hatFit(list, F), 0.0065).fwd;
	for (const p of on) carry(p, was ? v => to(was.inv(v)) : to);
}
export function headTop(...q) {
	return hairTop(...q);
}
function hairTop(list, F, bare) {
	const kept = bare ? under : onTop;
	const now = looks(list);
	const was = kept.get(list);
	if (was && alike(was.now, now)) return was.S;
	const c = [0, F.c[1], F.c[2] - 0.006];
	const T = new Float32Array(NA * NE);
	const put = (x, y, z, far) => {
		const r = hypot(x, (y -= c[1]), (z -= c[2]));
		if (r > far || r < 0.03) return;
		const j = round((asin(clamp(y / r, -1, 1)) / PI + 0.5) * (NE - 1));
		const k = j * NA + ((round((atan2(x, z) / TAU) * NA) + NA) % NA);
		T[k] = max(T[k], r);
	};
	for (const p of list) {
		const hair = p.kind === 'hair';
		if (hair && bare) continue;
		if ((!hair && !(p.key === 'body' && /_SKIN/.test(p.name)) && p.key !== 'headfur') || !p.idx.length)
			continue;
		const P = p.pos;
		const I = p.idx;
		for (let i = 0; i < I.length; i += 3) {
			const [a, b, d] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
			if (P[a + 1] < F.chin - 0.02) continue;
			for (const [u, v, w] of [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
				[0.34, 0.33, 0.33],
				[0.5, 0.5, 0],
				[0, 0.5, 0.5],
				[0.5, 0, 0.5],
			])
				put(
					P[a] * u + P[b] * v + P[d] * w,
					P[a + 1] * u + P[b + 1] * v + P[d + 1] * w,
					P[a + 2] * u + P[b + 2] * v + P[d + 2] * w,
					hair ? 0.162 : 0.13,
				);
		}
	}
	for (let n = 0; n < 6; n++) {
		const C = T.slice();
		for (let j = 0; j < NE; j++)
			for (let i = 0; i < NA; i++) {
				const k = j * NA + i;
				let s = 0;
				let m = 0;
				for (const [a, b] of [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1],
				]) {
					const v = C[clamp(j + b, 0, NE - 1) * NA + ((i + a + NA) % NA)];
					if (v) {
						s += v;
						m++;
					}
				}
				if (m) T[k] = C[k] ? max(C[k] * 0.994, (C[k] * 2 + s / m) / 3) : s / m;
			}
	}
	const S = {
		c,
		R: d => {
			const a = ((atan2(d[0], d[2]) / TAU) * NA + NA) % NA;
			const e = clamp((asin(clamp(d[1], -1, 1)) / PI + 0.5) * (NE - 1), 0, NE - 1.001);
			const i = floor(a);
			const j = floor(e);
			const G = (p, q) => T[q * NA + (p % NA)] || 0.118;
			return lerp(lerp(G(i, j), G(i + 1, j), a - i), lerp(G(i, j + 1), G(i + 1, j + 1), a - i), e - j);
		},
	};
	kept.set(list, { now, S });
	return S;
}
// Hair that was opened into locks can leave a clip's usual place bare
function onLocks(p, list, F, to) {
	if (!list.some(q => q.name === 'strands_HAIR' && q.idx.length)) return null;
	const c = [0, F.c[1], F.c[2] - 0.006];
	const skin = hairTop(list, F, 1);
	const NX = 120;
	const NY = 60;
	const has = new Uint8Array(NX * NY);
	const cell = v => {
		const r = hypot(...v) || 1;
		return (
			clamp(round((asin(clamp(v[1] / r, -1, 1)) / PI + 0.5) * (NY - 1)), 0, NY - 1) * NX +
			((round((atan2(v[0], v[2]) / TAU) * NX) + NX) % NX)
		);
	};
	for (const q of list) {
		if (q.name !== 'strands_HAIR') continue;
		const P = q.pos;
		const I = q.idx;
		for (let i = 0; i < I.length; i += 3)
			for (const [u, v, w] of [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
				[0.34, 0.33, 0.33],
				[0.5, 0.5, 0],
				[0, 0.5, 0.5],
				[0.5, 0, 0.5],
			]) {
				const d = [0, 1, 2].map(
					e => P[I[i] * 3 + e] * u + P[I[i + 1] * 3 + e] * v + P[I[i + 2] * 3 + e] * w - c[e],
				);
				const r = hypot(...d);
				if (r < 0.175 && r > skin.R(d.map(x => x / r)) + 0.0035) has[cell(d)] = 1;
			}
	}
	const X = p.pos;
	const side = [[], []];
	for (let i = 0; i < p.n; i += max(1, p.n >> 9)) {
		const q = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]];
		if (abs(q[0]) < 0.008) return null;
		side[q[0] > 0 ? 0 : 1].push(q);
	}
	const turn = (q, s, da, de) => {
		const v = q.map((x, e) => x - c[e]);
		const r = hypot(...v) || 1;
		const a = atan2(v[0] * s, v[2]) + da;
		const e = min(1.45, asin(clamp(v[1] / r, -1, 1)) + de);
		return [c[0] + s * sin(a) * cos(e) * r, c[1] + sin(e) * r, c[2] + cos(a) * cos(e) * r];
	};
	const best = side.map((l, k) => {
		if (!l.length) return [0, 0];
		const s = k ? -1 : 1;
		const bare = (da, de) =>
			l.reduce((n, q) => {
				const v = to(turn(q, s, da, de));
				return n + !has[cell([v[0] - c[0], v[1] - c[1], v[2] - c[2]])];
			}, 0) / l.length;
		if (bare(0, 0) < 0.06) return [0, 0];
		let b = [0, 0];
		let low = 9;
		for (let de = 0; de <= 0.36; de += 0.12)
			for (let da = -0.6; da <= 0.901; da += 0.1) {
				const m = bare(da, de) + abs(da) * 0.22 + de * 0.3;
				if (m < low - 1e-6) {
					low = m;
					b = [da, de];
				}
			}
		return b;
	});
	return best.some(b => b[0] || b[1])
		? q => {
				const k = q[0] > 0 ? 0 : 1;
				return turn(q, k ? -1 : 1, ...best[k]);
			}
		: null;
}

function strapOn(p, list, F) {
	const S = hairTop(list, F, 1);
	const hair = list.some(q => q.kind === 'hair' && q.n > 30 && q.idx.length);
	const [, cy, cz] = S.c;
	const W = p.uv.length / p.n;
	const N = 48;
	const sum = new Float32Array(N);
	const cnt = new Float32Array(N);
	const X = p.pos;
	for (let i = 0; i < p.n; i++)
		if (round(p.uv[i * W]) === 1) {
			const x = X[i * 3];
			const z = X[i * 3 + 2] - cz;
			const k = floor((atan2(x, z) / TAU + 1) * N) % N;
			sum[k] += hypot(x, z);
			cnt[k]++;
		}
	const mid = th => {
		const a = (th / TAU + 1) * N - 0.5;
		const i = floor(a);
		const g = j => {
			j = (j + N) % N;
			return cnt[j] ? sum[j] / cnt[j] : 0;
		};
		const u = g(i % N);
		const v = g((i + 1) % N);
		return u && v ? lerp(u, v, a - i) : u || v;
	};
	const skull = (th, y) => {
		let q = 0.11;
		for (let n = 0; n < 5; n++) {
			const d = [sin(th) * q, y - cy, cos(th) * q];
			const l = hypot(...d);
			q = sqrt(max(1e-5, S.R(d.map(v => v / l)) ** 2 - (y - cy) ** 2));
		}
		return q;
	};
	carry(p, ([x, y, z]) => {
		const th = atan2(x, z - cz);
		const w = smooth(0.95, 1.35, abs(th));
		if (!w) return [x, y, z];
		const r = hypot(x, z - cz);
		const m = mid(th);
		const q = lerp(
			r,
			skull(th, y) + 0.0022 - (hair ? 0.0045 * smooth(1.7, 2.2, abs(th)) : 0) + (m ? r - m : 0),
			w,
		);
		return [sin(th) * q, y, cz + cos(th) * q];
	});
}
export function seatWorn(p, key, list, B) {
	const how =
		p.seat ||
		(REACH.test(key)
			? 'hat'
			: GLASS.test(key)
				? 'eyes'
				: MASK.test(key)
					? 'face'
					: RING.test(key)
						? 'ear'
						: '');
	if (!how || how === 'own' || p.space !== 'head') return;
	if (key === 'clips' && !list.surface && (p.pin || !p.seat)) {
		const F = frame(B);
		const to = fitting(hairTop(list, F), F, p.pin ? hatFit(list, F) : [1, 1], 0.0005).fwd;
		const go = onLocks(p, list, F, to);
		carry(p, go ? q => to(go(q)) : to);
		return;
	}
	if (how === 'hat') {
		const f = list.seat;
		const F = frame(B);
		const hairy = list.some(q => q.kind === 'hair' && q.n > 30 && q.idx.length);
		if (f && !list.surface?.plain && /^(headband|visor)/.test(p.name))
			carry(p, fitting(list.surface, F, hatFit(list, F), hairy ? 0.004 : -0.002).fwd);
		else if (f) carry(p, f.at(list).fwd, list.surface?.plain ? 0.013 : 0);
		else if (hairy && /^hatmini/.test(p.name))
			carry(p, fitting(hairTop(list, F), F, hatFit(list, F), 0.0005).fwd);
		else if (
			list.some(q => q.key === 'headfur' && q.idx.length) &&
			!list.some(q => q.kind === 'hair' && q.n > 30 && q.idx.length)
		)
			carry(p, fitting(hairTop(list, F), F, hatFit(list, F), 0.005).fwd);
		return;
	}
	const m = measure(B, list);
	if (/^eyepatch/.test(p.name) && !m.S && !m.form) strapOn(p, list, m.F);
	const bent =
		how === 'face' &&
		((list.chin !== undefined && abs(list.chin - m.F.chin) > 0.0015) ||
			(list.mouth !== undefined && abs(list.mouth - m.F.my) > 0.0015) ||
			[0, 0.01, 0.02].some(
				d => (m.h0 = m.z(0, m.F.my + d)) !== null && m.h0 > m.F.skin(0, m.F.my + d)[2] + 0.008,
			));
	if (
		!bent &&
		!m.S &&
		!m.snout &&
		!m.form &&
		!list.some(q => /^(kit|muzzle|snout|beak\w*|bill)$/.test(q.key))
	)
		return;
	if (how === 'eyes') onEyes(p, m, B);
	else if (how === 'face') {
		const sn = m.snout;
		if (sn && !/^gaiter/.test(p.name) && (sn.q?.beak || sn.trunk || sn.tip[2] - sn.root.z > 0.105))
			onSnout(p, m, B);
		else onFace(p, m, B, list);
	} else {
		const F = m.F;
		const x = m.skin(1.6, F.ey - 0.034, 0.002)[0] - 0.1045;
		carry(p, q => [q[0] + Math.sign(q[0]) * x, q[1], q[2]]);
	}
}
// For the gear list, right after the head itself
export function seatGear(cfg) {
	const shape = (cfg.gear || []).find(q => q.surface);
	return {
		key: 'fit',
		make: (J, B, list) => {
			const S = shape
				? { ...shape.surface(J, B), plain: 1 }
				: /^critter(kit)?$/.test(cfg.headform?.s || '')
					? critterSurface(B, cfg.headform.o || {})
					: null;
			list.surface = S;
			if (S) {
				const F = frame(B);
				const made = new Map();
				list.seat = {
					at: L => {
						const hair = L.some(p => p.kind === 'hair' && p.n > 30 && p.idx.length);
						const fit = hatFit(L, F);
						const k = fit.join() + hair;
						return (
							made.get(k) || made.set(k, fitting(S, F, fit, hair ? 0.012 : shape ? 0.011 : 0.006)).get(k)
						);
					},
				};
			}
			if (S)
				for (const q of cfg.gear || [])
					if (q.press) {
						const F = frame(B);
						const fit = hatFit(list, F);
						for (const p of list)
							if (/^(headform|headfur)$/.test(p.key))
								pressOn(list, p.pos, p.n, F, { ...q.press, k: min(q.press.k ?? 0.955, 0.7) }, fit);
					}
			const was = ctx.seat;
			ctx.seat = (p, key) => {
				if (p.stand && S) return standOn(p, list, S);
				was?.(p, key);
				seatWorn(p, key, list, B);
			};
			return [
				{
					later: () => {
						const L = ctx.list;
						const F = frame(B);
						const on = L.find(p => p.part?.key === 'hat' && p.part.press?.r.y < 0.19);
						if (on)
							for (const p of L)
								if (/^bit_/.test(p.part?.key) && p.space === 'head')
									pressOn(L, p.pos, p.n, F, { ...on.part.press, k: 0.8 }, hatFit(L, F));
						tuckIn(L, F);
						return openings(L, F);
					},
				},
			];
		},
	};
}

const HOLE = { key: 'hathole', design: '{ c = uC[0] * .34; me = 0.; gl = 0.; }' };

function tuckIn(list, F) {
	if (list.some(p => p.part?.key === 'hat' && p.part.under))
		for (const p of list)
			if (p.part?.key === 'ears' && p.space === 'head') {
				p.idx = [];
				p.tucked = 1;
			}
	/* chosen: the ears stay under the hat */ const own = list.filter(
		p => p.along && p.space === 'head' && p.idx.length,
	);
	const hats = list.filter(
		p => p.part?.key === 'hat' && p.space === 'head' && p.part.press?.r.y < 0.19 && p.idx.length,
	);
	if (!own.length || !hats.length) return;
	const c = [0, F.c[1], F.c[2] - 0.006];
	const NX = 144;
	const NY = 72;
	const M = 48;
	const T = new Float32Array(NX * NY);
	const cell = (x, y, z, r) =>
		min(NY - 1, round((asin(clamp(y / r, -1, 1)) / PI + 0.5) * (NY - 1))) * NX +
		((round((atan2(x, z) / TAU) * NX) + NX) % NX);
	for (const p of hats) {
		const X = p.pos;
		const Nn = p.nor;
		const I = p.idx;
		for (let i = 0; i < I.length; i += 3)
			for (const [a, b, d] of [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
				[0.34, 0.33, 0.33],
				[0.5, 0.5, 0],
				[0, 0.5, 0.5],
				[0.5, 0, 0.5],
			]) {
				const v = [0, 1, 2].map(
					e => X[I[i] * 3 + e] * a + X[I[i + 1] * 3 + e] * b + X[I[i + 2] * 3 + e] * d - c[e],
				);
				const r = hypot(...v);
				if (r < 0.03 || (r > 0.165 && v[1] < r * 0.5)) continue;
				/* a brim is no wall */ if (
					[0, 1, 2].reduce(
						(q, e) => q + (Nn[I[i] * 3 + e] + Nn[I[i + 1] * 3 + e] + Nn[I[i + 2] * 3 + e]) * v[e],
						0,
					) <
					r * 0.6
				)
					continue;
				const k = cell(...v, r);
				T[k] = T[k] ? min(T[k], r) : r;
			}
	}
	for (const p of own) {
		const X = p.pos;
		const W = p.uv.length / p.n;
		const slice = i => min(M - 1, floor(clamp(p.uv[i * W + 1]) * M));
		const at = i => {
			const x = X[i * 3] - c[0];
			const y = X[i * 3 + 1] - c[1];
			const z = X[i * 3 + 2] - c[2];
			const r = hypot(x, y, z) || 1e-6;
			return [r, T[cell(x, y, z, r)], x, y, z];
		};
		let sides = 0;
		let tucked = 0;
		for (const s of [1, -1]) {
			const all = new Float32Array(M);
			const out = new Float32Array(M);
			let n = 0;
			for (let i = 0; i < p.n; i++) {
				if (X[i * 3] * s < 0) continue;
				n++;
				const [r, h] = at(i);
				const k = slice(i);
				all[k]++;
				if (!h || r > h + 0.001) out[k]++;
			}
			if (!n) continue;
			sides++;
			if (all.some((v, k) => v && out[k] >= v * 0.5)) continue;
			tucked++;
			const o = [];
			for (let i = 0; i < p.idx.length; i += 3)
				if (X[p.idx[i] * 3] * s < 0) o.push(p.idx[i], p.idx[i + 1], p.idx[i + 2]);
			p.idx = o;
		}
		if (sides && tucked === sides) p.tucked = 1;
	}
}
// Finds where the ears really cross the hat, and lays a rim round each crossing
export function openings(
	list,
	F,
	hats = list.filter(
		p => p.part?.key === 'hat' && p.space === 'head' && p.part.press?.r.y < 0.19 && p.idx.length,
	),
	key = 'hat',
) {
	const ears = list.filter(
		p =>
			/^(ears|horns|extras|bit_sideears|bit_gills)$/.test(p.part?.key) &&
			p.space === 'head' &&
			p.idx.length &&
			!p.tucked,
	);
	if (!hats.length || !ears.length) return [];
	const C = [0, F.c[1], F.c[2] - 0.006];
	const G = 0.012;
	const grid = new Map();
	const tris = [];
	const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
	const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const unit = a => {
		const l = hypot(...a) || 1;
		return a.map(v => v / l);
	};
	const cell = v => floor(v / G) + 512;
	const id = (i, j, k) => (i * 1024 + j) * 1024 + k;
	const boxOf = P => [0, 1, 2].map(c => [cell(min(...P.map(v => v[c]))), cell(max(...P.map(v => v[c])))]);
	const each = (b, f) => {
		for (let i = b[0][0]; i <= b[0][1]; i++)
			for (let j = b[1][0]; j <= b[1][1]; j++) for (let k = b[2][0]; k <= b[2][1]; k++) f(id(i, j, k));
	};
	for (const p of hats) {
		const X = p.pos;
		const N = p.nor;
		const at = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
		for (let t = 0; t < p.idx.length; t += 3) {
			const [i, j, k] = [p.idx[t], p.idx[t + 1], p.idx[t + 2]];
			const a = at(X, i);
			const b = at(X, j);
			const c = at(X, k);
			const n = unit([0, 1, 2].map(q => N[i * 3 + q] + N[j * 3 + q] + N[k * 3 + q]));
			const T = { a, u: sub(b, a), v: sub(c, a), n, out: dot(n, sub(a, C)) > 0 };
			const m = tris.push(T) - 1;
			each(boxOf([a, b, c]), q => {
				const g = grid.get(q);
				g ? g.push(m) : grid.set(q, [m]);
			});
		}
	}
	const cut = (o, d, T, lo = 0, hi = 1) => {
		const h = crs(d, T.v);
		const e = dot(T.u, h);
		if (abs(e) < 1e-14) return -9;
		const w = sub(o, T.a);
		const x = dot(w, h) / e;
		if (x < -1e-6 || x > 1 + 1e-6) return -9;
		const q = crs(w, T.u);
		const y = dot(d, q) / e;
		if (y < -1e-6 || x + y > 1 + 1e-6) return -9;
		const t = dot(T.v, q) / e;
		return t >= lo && t <= hi ? t : -9;
	};
	let hits = [];
	for (const p of ears) {
		const X = p.pos;
		const done = new Set();
		const at = i => [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]];
		for (let t = 0; t < p.idx.length; t += 3)
			for (let e = 0; e < 3; e++) {
				const i = p.idx[t + e];
				const j = p.idx[t + ((e + 1) % 3)];
				const k = min(i, j) * 65536 + max(i, j);
				if (done.has(k)) continue;
				done.add(k);
				const a = at(i);
				const d = sub(at(j), a);
				const near = new Set();
				each(boxOf([a, at(j)]), q => {
					for (const m of grid.get(q) || []) near.add(m);
				});
				for (const m of near) {
					const s = cut(a, d, tris[m]);
					if (s >= 0) hits.push({ p: a.map((v, c) => v + d[c] * s), n: tris[m].n, out: tris[m].out });
				}
			}
	}
	const outer = hits.filter(h => h.out);
	if (outer.length > hits.length * 0.3) hits = outer;
	if (hits.length > 1500) {
		const step = hits.length / 1500;
		hits = Array.from({ length: 1500 }, (_, i) => hits[floor(i * step)]);
	}
	const left = new Set(hits);
	const rims = [];
	while (left.size) {
		const [first] = left;
		left.delete(first);
		const set = [first];
		for (let i = 0; i < set.length; i++)
			for (const h of left)
				if (hypot(...sub(h.p, set[i].p)) < 0.014) {
					left.delete(h);
					set.push(h);
				}
		if (set.length < 6) continue;
		const c = [0, 1, 2].map(q => set.reduce((v, h) => v + h.p[q], 0) / set.length);
		const n = unit([0, 1, 2].map(q => set.reduce((v, h) => v + h.n[q], 0)));
		const u = unit(crs(abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
		const v = crs(n, u);
		const P = set
			.map(h => {
				const d = sub(h.p, c);
				return [dot(d, u), dot(d, v), dot(d, n)];
			})
			.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
		const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
		const half = Q => {
			const H = [];
			for (const q of Q) {
				while (H.length > 1 && turn(H[H.length - 2], H[H.length - 1], q) <= 0) H.pop();
				H.push(q);
			}
			H.pop();
			return H;
		};
		let L = [...half(P), ...half([...P].reverse())];
		if (L.length < 3 || max(...P.map(q => hypot(q[0], q[1]))) < 0.004) continue;
		const mid = [0, 1].map(q => L.reduce((s, p) => s + p[q], 0) / L.length);
		L = L.map(q => {
			const d = [q[0] - mid[0], q[1] - mid[1]];
			const l = hypot(...d) || 1;
			return [q[0] + (d[0] / l) * 0.0022, q[1] + (d[1] / l) * 0.0022];
		});
		const M = 44;
		const even = L => {
			const len = L.map((q, i) => {
				const e = L[(i + 1) % L.length];
				return hypot(e[0] - q[0], e[1] - q[1]);
			});
			const all = len.reduce((a, b) => a + b, 0);
			const o = [];
			let i = 0;
			let s = 0;
			for (let k = 0; k < M; k++) {
				const w = (k / M) * all;
				while (s + len[i] < w && i < L.length - 1) s += len[i++];
				const f = (w - s) / (len[i] || 1);
				const e = L[(i + 1) % L.length];
				o.push([lerp(L[i][0], e[0], f), lerp(L[i][1], e[1], f)]);
			}
			return o;
		};
		L = even(L);
		for (let k = 0; k < 3; k++) {
			L = L.map(q => {
				let d = 9;
				let b = q;
				for (const p of P) {
					const e = hypot(p[0] - q[0], p[1] - q[1]);
					if (e < d) {
						d = e;
						b = p;
					}
				}
				const f = d > 0.0032 ? 0.0032 / d : 1;
				return [b[0] + (q[0] - b[0]) * f, b[1] + (q[1] - b[1]) * f];
			});
			L = even(L);
		}
		for (let k = 0; k < 3; k++)
			L = L.map((q, i) => {
				const a = L[(i + M - 1) % M];
				const b = L[(i + 1) % M];
				return [(q[0] * 2 + a[0] + b[0]) / 4, (q[1] * 2 + a[1] + b[1]) / 4];
			});
		// each point drops onto the hat from outside; where there is no hat under it the rim runs out
		const R = max(...L.map(q => hypot(q[0], q[1]))) + 0.02;
		const by = tris.filter(T => T.out && hypot(...sub(T.a, c)) < R + 0.03);
		const drop = q => {
			let sw = 0;
			let sh = 0;
			for (const p of P) {
				const w = 1 / ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + 1e-7);
				sw += w;
				sh += p[2] * w;
			}
			const h0 = sh / sw;
			const o = [0, 1, 2].map(k => c[k] + u[k] * q[0] + v[k] * q[1] + n[k] * (h0 + 0.012));
			let best = 9;
			for (const T of by) {
				const t = cut(
					o,
					n.map(k => -k),
					T,
					0,
					0.026,
				);
				if (t >= 0 && t < best) best = t;
			}
			return { p: o.map((k, i) => k - n[i] * (best < 9 ? best : 0.012)), ok: best < 9 ? 1 : 0 };
		};
		const ring = L.map(drop);
		const wide = ring.map((q, i) => {
			let s = 0;
			for (let k = -2; k <= 2; k++) s += ring[(i + k + M) % M].ok;
			return smooth(0.6, 1, s / 5);
		});
		if (wide.filter(w => w > 0.5).length < M * 0.3) continue;
		rims.push({ L, u, v, n, ring, wide, M });
	}
	if (!rims.length) return [];
	return [
		solid(
			'hathole',
			'cloth',
			[H('C_Head')],
			b =>
				b.skin(
					() => [0, 1],
					() => {
						for (const { L, u, v, n, ring, wide, M } of rims) {
							b.grid(
								(s, t) => {
									const i = round(s * M) % M;
									const a = TAU * t;
									const A = L[(i + M - 1) % M];
									const Z = L[(i + 1) % M];
									const d = [Z[1] - A[1], A[0] - Z[0]];
									const l = hypot(...d) || 1;
									const w = wide[i];
									const x = (cos(a) * 0.0066 + 0.003) * w;
									const h = (0.0006 + sin(a) * 0.0052) * w;
									return ring[i].p.map((p, k) => p + ((u[k] * d[0] + v[k] * d[1]) / l) * x + n[k] * h);
								},
								M,
								8,
								{ raw: 1, soft: 1, col: () => [0, 0, 0] },
							);
						}
					},
				),
			{ key, space: 'head', seat: 'own', cast: 0, look: HOLE },
		),
	];
}

function standOn(p, list, S) {
	const to = list.seat.at(list).fwd(p.stand);
	const d = [to[0] - S.c[0], to[1] - S.c[1], to[2] - S.c[2]];
	const l = hypot(...d) || 1;
	const m = d.map((v, i) => to[i] - (v / l) * 0.024 - p.stand[i]);
	const X = p.pos;
	const mv = (A, i) => {
		A[i] += (A[i] < 0 ? -1 : 1) * m[0];
		A[i + 1] += m[1];
		A[i + 2] += m[2];
	};
	for (let i = 0; i < p.n * 3; i += 3) mv(X, i);
	for (const b of p.addBones || []) {
		b.at = [...b.at];
		mv(b.at, 0);
	}
}
// Pressing hair down under a hat, on any head
function drawIn(P, n, F, press, [fx, fy] = [1, 1]) {
	const { y0, r } = press;
	const top = press.dip ? 1.16 : 1.08;
	if (r.y < 0.19) return;
	for (let i = 0; i < n; i++) {
		const x = P[i * 3] / fx;
		const y = (P[i * 3 + 1] - F.c[1]) / fy;
		const z = (P[i * 3 + 2] - F.c[2] + 0.006) / fx;
		const l = hypot(x / r.x, z / r.z);
		if (l <= top || l > 1.62) continue;
		const yb = y0(atan2(x / r.x, z / r.z));
		const w = smooth(yb - 0.02, yb + 0.004, y) * smooth(yb + 0.072, yb + 0.046, y) * smooth(1.62, 1.42, l);
		if (!w) continue;
		const k = lerp(1, top / l, w);
		P[i * 3] = x * k * fx;
		P[i * 3 + 2] = F.c[2] - 0.006 + z * k * fx;
	}
}
export function pressOn(list, P, n, F, press, fit) {
	const f = list.seat?.at(list);
	const own = list.some(p => p.name === 'strands_HAIR' && p.n === n);
	if (!f) {
		if (own) drawIn(P, n, F, press, fit);
		return pressHair(P, n, F, press, fit);
	}
	const Q = new Float32Array(n * 3);
	for (let i = 0; i < n * 3; i += 3) Q.set(f.inv([P[i], P[i + 1], P[i + 2]]), i);
	const R = Q.slice();
	if (own) drawIn(R, n, F, press, fit);
	pressHair(R, n, F, press, fit);
	for (let i = 0; i < n * 3; i += 3)
		if (R[i] !== Q[i] || R[i + 1] !== Q[i + 1] || R[i + 2] !== Q[i + 2])
			P.set(f.fwd([R[i], R[i + 1], R[i + 2]]), i);
}
