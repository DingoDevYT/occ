// More footwear
import { TAU, PI, spow } from '../js/geo.js';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import { R } from './gear.js';
import { LAYER, WEAR, skinCut } from './wear.js';
import { KIT, cached } from './trim.js';
const { Kit, M, S, sub, add, norm, cross, based, band, slab, frameOf, barOf, stud, buckleOn, outline } = KIT;
const { sin, cos, abs, min, max, hypot, round, floor, sqrt, atan2 } = Math;
const FLOOR = 0.019;

const ground = (p, f) => {
	const b = [p[0], p[1], p[2]];
	b.fl = f;
	return based(p, b);
};
class Shoe extends Kit {
	mirror(from = 0, tf = 0) {
		const n = this.p.length;
		super.mirror(from, tf);
		for (let i = n; i < this.b.length; i++) {
			const f = this.b[from + i - n].fl;
			if (f) this.b[i].fl = f;
		}
		return this;
	}
	floors() {
		const seen = new Set();
		const l = [];
		for (const v of this.t) {
			const b = this.b[v];
			if (!seen.has(b)) {
				seen.add(b);
				l.push(b.fl || 0);
			}
		}
		return Float32Array.from(l);
	}
} // in the order prim() lists the places
const stand = p => {
	const X = p.pos;
	const up = p.rise || 0;
	for (let v = 0; v < p.n; v++) {
		const f = p.floors[p.baseI[v]];
		if (f) X[v * 3 + 1] = lerp(X[v * 3 + 1], p.rest[v * 3 + 1] + up, f);
	}
};

function last(J, o, C) {
	const m = M(J);
	if (!m.foot3) WEAR.shoes(J, { s: 'trainer' });
	const an = m.an;
	const tb = J[H('L_ToeBase')];
	const X = an[0] + 0.01;
	const zOld = an[2] - 0.07;
	const L0 = max(0.246, m.toeZ);
	const ends = (m.footZ ||= (() => {
		let a = 9;
		let b = -9;
		const P = m.sk.pos;
		for (let i = 0; i < m.sk.n; i++)
			if (P[i * 3 + 1] < an[1] - 0.03 && P[i * 3] > 0) {
				a = min(a, P[i * 3 + 2]);
				b = max(b, P[i * 3 + 2]);
			}
		return [a, b];
	})());
	const z0 = ends[0] - 0.008;
	const toe = o.toe || C.toe || 'round';
	const tip = toe === 'point' ? 0.022 : toe === 'square' ? 0.004 : 0;
	const L = ends[1] + 0.01 + tip - z0;
	const FT = m.foot3;
	const wide = C.wide || 1;
	const cap =
		toe === 'square'
			? t => clamp((1 - t) / 0.05) ** 0.3
			: toe === 'point'
				? t => 1 - clamp((t - 0.66) / 0.34) ** 1.9 * 0.94
				: t => sqrt(max(0, 1 - (1 - clamp((1 - t) / 0.2)) ** 2));
	const end = t => cap(t) * sqrt(max(0, 1 - (1 - clamp(t / 0.17)) ** 2));
	const body = t => 0.03 + 0.01 * smooth(0.05, 0.25, t) + 0.008 * bump(t, 0.72, 0.18);
	const calm = f => {
		let A = Array.from({ length: 41 }, (_, i) => f(i / 40));
		for (let q = 0; q < 10; q++)
			A = A.map((v, i) => (i < 2 || i > 37 ? v : (A[i - 1] + v * 2 + A[i + 1]) / 4));
		return t => {
			const x = clamp(t) * 40;
			const i = min(39, floor(x));
			return lerp(A[i], A[i + 1], x - i);
		};
	};
	const real = t => (z0 + t * L - zOld) / L0;
	const need = (t, u) => (real(t) > 0.985 ? 0 : FT(real(t), u));
	const roomy = (t, a, b) => max(need(t, a), need(t, b)) / max(0.93, end(t));
	const out = calm(t => max(body(t), roomy(t, 1, 0.92)) + 0.0045);
	const inn = calm(t => max(body(t) * 0.86, roomy(t, 0, 0.08)) + 0.004);
	const W = (t, s) => (s > 0 ? out(t) : inn(t)) * wide * end(t);
	const z = t => z0 + t * L;
	const spring = t => 0.01 * smooth(0.78, 1, t) ** 2 * (C.flat ? 0 : 1);
	const w = p => {
		const t = C.stiff ? 0 : smooth(tb[2] - 0.02, tb[2] + 0.03, p[2]);
		const k = smooth(an[1] + 0.01, an[1] + 0.055, p[1]);
		return [
			[H('L_Foot'), (1 - t) * (1 - k)],
			[H('L_ToeBase'), t * (1 - k)],
			[H('L_LowerLeg'), k],
		].filter(q => q[1] > 0.002);
	};
	// u: once round the outline, seen from above. 0 heel, .25 outer side, .5 toe, .75 inner side
	const rim = u => {
		const a = TAU * u;
		const t = 0.5 - 0.5 * cos(a);
		const s = sin(a) >= 0 ? 1 : -1;
		return [X + s * W(t, s) * (abs(sin(a)) < 1e-6 ? 0 : 1), z(t), t];
	};
	return { m, J, o, C, an, tb, X, z0, L, z, W, rim, need, spring, w, ball: tb[2], rise: 0, heel: 0 };
}

// soles rows: [width factor, height 0..1, region]
const SOLES = {
	flat: [
		[0.97, 0, 3],
		[1.04, 0.03, 3],
		[1.055, 0.16, 6],
		[1.055, 0.84, 6],
		[1.03, 1, 6],
	],
	foxed: [
		[0.97, 0, 3],
		[1.045, 0.03, 3],
		[1.06, 0.14, 6],
		[1.06, 0.6, 6],
		[1.056, 0.62, 4],
		[1.056, 0.76, 4],
		[1.055, 0.78, 6],
		[1.03, 1, 6],
	],
	thin: [
		[0.96, 0, 3],
		[1.02, 0.1, 3],
		[1.03, 0.8, 6],
		[1, 1, 6],
	],
	cup: [
		[0.93, 0, 3],
		[1.05, 0.04, 3],
		[1.11, 0.22, 6],
		[1.1, 0.46, 6],
		[1.06, 0.5, 4],
		[1.06, 0.56, 4],
		[1.12, 0.6, 6],
		[1.09, 0.9, 6],
		[1.03, 1, 6],
	],
	lug: [
		[0.93, 0, 3],
		[1.07, 0.02, 3],
		[1.09, 0.34, 3],
		[1.04, 0.4, 3],
		[1.09, 0.46, 6],
		[1.1, 0.84, 6],
		[1.03, 1, 6],
	],
	welt: [
		[0.96, 0, 3],
		[1.02, 0.06, 3],
		[1.02, 0.48, 6],
		[1.09, 0.54, 6],
		[1.09, 0.82, 6],
		[1.02, 1, 6],
	],
};
function sole(c, F, o) {
	const { so = FLOOR, form = 'flat', arch = 0, back = 0 } = o;
	const rows = SOLES[form];
	const n = rows.length;
	const tread = F.o.tread || F.C.tread || (form === 'lug' ? 'lug' : 'plain');
	const cz = F.z(0.5);
	const y0 = -F.rise;
	const nu = tread === 'lug' ? 52 : 36;
	const P = (u, v) => {
		const j = round(v * (n + 1));
		const q = rows[clamp(j - 1, 0, n - 1)];
		const [x, z, t] = F.rim(u);
		const shut = j === 0 || j === n + 1 ? 0.02 : 1;
		const bite =
			tread === 'lug' && q[1] < 0.38 && q[0] > 0.9 && round(u * nu) % 4 < 2
				? 0.05
				: tread === 'ripple' && q[1] > 0.15 && q[1] < 0.55
					? 0.012 * (j % 2)
					: 0;
		const f = (q[0] - bite) * shut;
		const own = arch ? smooth(0.36, 0.5, t) : 0;
		const low = 1 - q[1];
		const y =
			lerp(y0, so + F.spring(t), q[1]) +
			F.spring(t) * low * (F.C.flat ? 0 : 1) +
			(back && t < 0.3 ? back * q[1] : 0);
		const p = [F.X + (x - F.X) * f, y, cz + (z - cz) * (1 + (f - 1) * 0.45)];
		if (arch && z < F.ball) {
			const lift = low * (F.rise * 0.55 + so * 0.4) * smooth(F.ball, F.ball - 0.06, z);
			p[1] += lift;
			return ground(p, low * smooth(F.ball - 0.06, F.ball, z));
		}
		return ground(p, low);
	};
	c.sheet({
		nu,
		nv: n + 1,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		c: () => [F.X, (so + y0) / 2, cz],
		r: (u, v) => rows[clamp(floor(v * (n + 1)), 0, n - 1)][2],
		w: p => F.w([p[0], 0, p[2]]),
		P,
	});
}
// A separate heel under an arched sole, from the lifted foot down to the floor
function heelBlock(c, F, shape, h) {
	const top = FLOOR * 0.7;
	const zh = F.z0 + 0.036;
	const S1 = { block: [1, 0.92], cone: [1, 0.55], slim: [0.95, 0.34], stack: [1, 0.98], cuban: [1, 0.74] }[
		shape
	] || [1, 0.92];
	const n = 7;
	const nu = 18;
	c.sheet({
		nu,
		nv: n + 1,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		c: v => [F.X, lerp(-F.rise, top, v), zh],
		r: (u, v) => (shape === 'stack' && floor(v * (n + 1)) % 2 ? 6 : v < 1.2 / (n + 1) ? 2 : 3),
		w: () => [[H('L_Foot'), 1]],
		P: (u, v) => {
			const j = round(v * (n + 1));
			const q = clamp((j - 1) / (n - 1));
			const k = lerp(S1[1], S1[0], q ** 1.7) * (j ? 1 : 0.02);
			const a = TAU * u;
			const x = F.X + spow(sin(a), 0.75) * 0.031 * k;
			const front = cos(a) > 0 ? 1.0 : 0.95;
			const z =
				zh +
				spow(cos(a), 0.75) * 0.034 * k * front -
				(shape === 'block' || shape === 'stack' ? 0 : 0.01 * (1 - q));
			const y = lerp(-F.rise, top, q);
			return ground([x, y, z], 1 - q);
		},
	});
}

// uppers A place on the upper
const upperAt =
	(F, h, base) =>
	(t, a, k = 0) => {
		const u = a / PI;
		const wi = lerp(F.W(t, -1), F.W(t, 1), smooth(0.2, 0.8, u));
		let x = -spow(cos(a), 0.74) * (wi + k);
		let y = base + F.spring(t) + spow(sin(a), 0.8) * (h(t) + k);
		const g = clamp(atan2(max(0, y), -x) / PI);
		const r = F.need(t, g) + 0.0038 + k;
		const R1 = hypot(x, y);
		if (r > R1 && t > 0.03 && t < 0.985) {
			const f = lerp(1, r / R1, smooth(base, base + 0.022, y));
			x *= f;
			y *= f;
		}
		return [F.X + x, y, F.z(t)];
	};
const PROFILE = {
	low: [
		[0, 0.052],
		[0.12, 0.056],
		[0.3, 0.062],
		[0.48, 0.058],
		[0.64, 0.046],
		[0.8, 0.036],
		[0.93, 0.028],
		[1, 0.008],
	],
	high: [
		[0, 0.06],
		[0.14, 0.074],
		[0.3, 0.082],
		[0.46, 0.068],
		[0.62, 0.048],
		[0.8, 0.038],
		[0.93, 0.03],
		[1, 0.008],
	],
	chunky: [
		[0, 0.062],
		[0.14, 0.078],
		[0.3, 0.084],
		[0.46, 0.07],
		[0.62, 0.054],
		[0.8, 0.046],
		[0.93, 0.038],
		[1, 0.01],
	],
	flat: [
		[0, 0.046],
		[0.12, 0.048],
		[0.3, 0.048],
		[0.48, 0.046],
		[0.64, 0.038],
		[0.8, 0.03],
		[0.93, 0.022],
		[1, 0.006],
	],
};
const curve = l => t => {
	let i = 0;
	while (i < l.length - 2 && t > l[i + 1][0]) i++;
	return lerp(l[i][1], l[i + 1][1], smooth(l[i][0], l[i + 1][0], t));
};
// line(t): how high the leather reaches there; region(t, side 0 top..1 edge, a)
const seam = (F, at, u, v, so, line) => {
	const t = clamp(v, 0.012, 0.988);
	const p = at(t, PI * u);
	if (v < 0.001) {
		p[0] = F.X;
		p[2] = F.z(0.001);
	}
	if (v > 0.999) {
		p[0] = F.X;
		p[1] = so + F.spring(1) + 0.006;
		p[2] = F.z(0.999);
	}
	if (line) p[1] = min(p[1], line(t));
	return p;
};
function upper(c, F, o) {
	const h = curve(PROFILE[o.p || 'low']);
	const at = upperAt(F, h, o.so - 0.004);
	const nu = 22;
	const nv = 30;
	const line = o.line;
	c.sheet({
		nu,
		nv,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		c: v => [F.X, o.so + 0.012, F.z(clamp(v, 0.06, 0.94))],
		r: (u, v) => (o.r ? o.r(v, abs(u - 0.5) * 2, PI * u) : 0),
		w: F.w,
		P: (u, v) => seam(F, at, u, v, o.so, line),
	});
	F.at = at;
	F.h = h;
	return at;
}
// Local measures on the upper, or on the shaft: s sideways, y along, k outwards
const patchAt = (F, t, a, w) => {
	const p = F.at(t, a);
	const x = norm(sub(F.at(t, a + 0.04), F.at(t, a - 0.04)));
	const y = norm(sub(F.at(min(0.99, t + 0.012), a), F.at(t - 0.012, a)));
	const n = norm(cross(y, x));
	const up = n[1] < 0 && abs(n[1]) > 0.3 ? -1 : 1;
	const d = n.map(v => v * up);
	const W = w || F.w(p);
	return {
		map: (s, q, k) => [0, 1, 2].map(i => p[i] + x[i] * s + y[i] * q + d[i] * k),
		add: (c, fn) => c.add(fn, W, p),
	};
};
// A strap over the foot at t, w wide, from one edge of the sole to the other
function overStrap(c, F, t, w, o = {}) {
	const { r = 3, k = 0.0056, a0 = 0.1, a1 = PI - 0.1, low } = o;
	c.sheet({
		nu: 20,
		nv: 3,
		inn: 0,
		solid: 1,
		th: 0.0046,
		sg: 0,
		r,
		ri: r,
		c: () => [F.X, 0.02, F.z(t)],
		w: F.w,
		P: (u, v) => {
			const e = [-0.5, -0.4, 0.4, 0.5][round(v * 3)];
			const a = lerp(a0, a1, u);
			const tt = clamp(t + (e * w) / F.L + (o.slant || 0) * (u - 0.5), 0.02, 0.97);
			const q = [
				[-0.022, 0],
				[0, 0],
				[0.022, 0],
				[0, 0.09],
				[0, -0.09],
			].map(([d, e]) => F.at(clamp(tt + d, 0.02, 0.97), clamp(a + e, 0.02, PI - 0.02), 0));
			const p = F.at(tt, a, k - (abs(e) > 0.45 ? 0.001 : 0));
			const far = max(...q.map(g => hypot(g[0] - F.X, g[1])));
			const own = hypot(p[0] - F.X, p[1]) || 1;
			const g = max(1, (far + k * 0.7) / own);
			p[0] = F.X + (p[0] - F.X) * g;
			p[1] *= g;
			if (F.leg && p[1] > 0.036) {
				const c0 = F.leg.mid(p[1]);
				const dx = p[0] - c0[0];
				const dz = p[2] - c0[2];
				const l = hypot(dx, dz) || 1;
				const R1 = F.leg.r(atan2(dx, dz), p[1]) + k + 0.0022;
				if (l < R1) {
					p[0] = c0[0] + (dx * R1) / l;
					p[2] = c0[2] + (dz * R1) / l;
				}
			}
			if (low) p[1] = max(p[1], low);
			return p;
		},
	});
	if (o.buckle !== 0) {
		const Z = patchAt(F, t + (o.slant || 0) * 0.28, o.at || PI * 0.74);
		Z.add(c, q => {
			frameOf(q, Z, { W: 0.0095, H: w / 2 + 0.0036, k: k + 0.0044, t: 0.002, nu: 14, nv: 5 });
			barOf(q, Z, { s0: -0.0095, s1: 0.0105, k: k + 0.0052, k1: k + 0.0062, t: 0.0014 });
		});
	}
}
const stripe = (c, F, [t0, a0], [t1, a1], w, r) => {
	for (const f of [a => a, a => PI - a])
		c.sheet({
			nu: 8,
			nv: 1,
			inn: 0,
			solid: 1,
			th: 0.0016,
			sg: 0,
			r,
			ri: r,
			c: () => [F.X, 0.03, F.z((t0 + t1) / 2)],
			w: F.w,
			P: (u, v) => F.at(lerp(t0, t1, u) + ((v - 0.5) * w) / F.L, f(lerp(a0, a1, u)), 0.0022),
		});
};
const laces = (c, F, n, t0, t1, w = 0.017) => {
	for (let i = 0; i < n; i++) {
		const Z = patchAt(F, lerp(t0, t1, i / max(1, n - 1)), PI / 2);
		Z.add(c, q => {
			barOf(q, Z, { s0: -w, s1: w, y0: -0.005, y1: 0.005, k: 0.0026, t: 0.0021, r: 4 });
			barOf(q, Z, { s0: -w, s1: w, y0: 0.005, y1: -0.005, k: 0.0046, t: 0.0021, r: 4 });
		});
	}
};

const legOf = (F, ease) => {
	const { m, an, X } = F;
	const mid = y => {
		const q = m.legC(max(y, an[1]));
		const f = smooth(an[1] + 0.035, an[1] - 0.03, y);
		return [lerp(q[0], X, f), lerp(q[1], an[2] + 0.002, f), f];
	};
	const r = (a, y) => {
		const f = mid(y)[2];
		const r0 = m.leg.r(max(y, an[1] + 0.006), a);
		return lerp(r0 + 0.0052, 0.045 + 0.012 * max(0, cos(a)), f) + ease(y, a);
	};
	return {
		reg: 'leg',
		r,
		mid: y => {
			const q = mid(y);
			return [q[0], y, q[1]];
		},
		at: (a, y, k = 0) => {
			const q = mid(y);
			const R1 = r(a, y) + k;
			return [q[0] + R1 * sin(a), y, q[1] + R1 * cos(a)];
		},
	};
};
function shaft(c, F, o) {
	const { y0, y1, ease = () => 0, dip = 0, nv = max(6, round((y1 - y0) / 0.022)), nu = 24 } = o;
	const P = (F.leg = legOf(F, ease));
	const top = a => y1 + dip * cos(a) ** 2 * (cos(a) > 0 ? 1 : (o.dipBack ?? 1));
	const wt = p => (p[1] > F.an[1] + 0.055 ? null : F.w(p));
	c.sheet({
		nu,
		nv,
		wrap: 1,
		inn: 3,
		bot: false,
		top: true,
		th: 0.004,
		sg: 0,
		ri: 2,
		r: o.r || 0,
		c: v => P.mid(lerp(y0, y1, v)),
		w: wt,
		P: (u, v) => {
			const a = TAU * u;
			const y = lerp(y0, top(a), v);
			const j = round(v * nv);
			return P.at(a, y, (o.fold ? o.fold(a, y, v) : 0) - (j ? 0 : 0.009));
		},
	});
	F.top = y1;
	return P;
}
// The rim folded over and down
const cuff = (c, F, y1, h, r = 3, out = 0.007) => {
	const P = F.leg;
	const nu = 24;
	const pf = [
		[-0.006, 0.001],
		[0.004, 0.003],
		[0.0055, 0.006],
		[0, 0.0085],
		[-h * 0.5, 0.0085 + out * 0.6],
		[-h, 0.0085 + out],
		[-h - 0.002, 0.0055 + out],
		[-h * 0.6, 0.0045 + out * 0.5],
	];
	c.sheet({
		nu,
		nv: 7,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		r: (u, v) => (v > 0.82 ? 2 : v > 0.68 ? 6 : r),
		c: () => P.mid(y1 - h / 2),
		w: p => null,
		P: (u, v) => {
			const [d, k] = pf[round(v * 7)];
			const a = TAU * u;
			return P.at(a, y1 + d, k);
		},
	});
};
const legStrap = (c, F, y, w, o = {}) => {
	band(c, F.leg, { t: y, w, k: 0.004, th: 0.0034, r: o.r ?? 3, nu: 24, cinch: 0, tilt: o.tilt });
	buckleOn(c, F.leg, o.at ?? 1.15, y + (o.tilt ? o.tilt(o.at ?? 1.15) : 0), w, {
		k: 0.004,
		r: o.r ?? 3,
		lite: 1,
	});
};
const shaftLaces = (c, F, y0, y1, n) => {
	for (let i = 0; i < n; i++) {
		const y = lerp(y0, y1, n > 1 ? i / (n - 1) : 0);
		const P = F.leg;
		const b = P.at(0, y);
		const Z = { map: (s, q, k) => P.at(s / (P.r(0, y) + 0.004), y + q, k) };
		c.add(
			q => {
				barOf(q, Z, { s0: -0.015, s1: 0.015, y0: -0.0052, y1: 0.0052, k: 0.0026, t: 0.0021, r: 4 });
				barOf(q, Z, { s0: -0.015, s1: 0.015, y0: 0.0052, y1: -0.0052, k: 0.0046, t: 0.0021, r: 4 });
			},
			F.w(b).length > 1 || y < F.an[1] + 0.055 ? F.w(b) : [[H('L_LowerLeg'), 1]],
			b,
		);
	}
};
const zip = (c, F, y0, y1, a) => {
	const P = F.leg;
	const n = 8;
	c.sheet({
		nu: 2,
		nv: n,
		inn: 0,
		solid: 1,
		th: 0.002,
		sg: 0,
		r: 5,
		ri: 5,
		c: () => P.mid((y0 + y1) / 2),
		w: p => (p[1] > F.an[1] + 0.055 ? null : F.w(p)),
		P: (u, v) => P.at(a + (u - 0.5) * 0.16, lerp(y0, y1, v), 0.002 + 0.0012 * (1 - abs(u - 0.5) * 2)),
	});
	const b = P.at(a, y1 - 0.01);
	const Z = { map: (s, q, k) => P.at(a + s / P.r(a, y1), y1 + q, k) };
	c.add(
		q => {
			slab(q, Z, { y: -0.014, W: 0.0042, H: 0.005, k0: 0.002, k1: 0.0062, r: 5, nu: 10 });
			slab(q, Z, { y: -0.03, W: 0.003, H: 0.012, k0: 0.0035, k1: 0.006, r: 4, nu: 10 });
		},
		y1 > F.an[1] + 0.06 ? [[H('L_LowerLeg'), 1]] : F.w(b),
		b,
	);
};
// A box between two corners, for blocky soles, teeth and frames
const block = (c, F, [x0, y0, z0], [x1, y1, z1], r, mv = 1, e = 0.3) => {
	const cx = (x0 + x1) / 2;
	const cz = (z0 + z1) / 2;
	c.sheet({
		nu: 16,
		nv: 5,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		c: () => [cx, (y0 + y1) / 2, cz],
		r,
		w: p => F.w([p[0], 0, cz]),
		P: (u, v) => {
			const j = round(v * 5);
			const f = [0.02, 0.94, 1, 1, 0.94, 0.02][j];
			const y = lerp(y0, y1, [0, 0, 0.12, 0.88, 1, 1][j]);
			const [x, z] = outline(u, ((x1 - x0) / 2) * f, ((z1 - z0) / 2) * f, e);
			const p = [cx + x, y, cz + z];
			return ground(p, 1 - mv);
		},
	});
};
const wheel = (c, F, x, y, z, r, w, col = 6) =>
	c.add(
		q =>
			q.grid(
				(u, v) => {
					const [f, s] = [
						[0, -1],
						[0.55, -1],
						[0.6, -0.86],
						[0.92, -0.86],
						[1, -0.6],
						[1, 0.6],
						[0.92, 0.86],
						[0.6, 0.86],
						[0.55, 1],
						[0, 1],
					][round(v * 9)];
					const a = TAU * u;
					return [x + (s * w) / 2, y + r * f * cos(a), z + r * f * sin(a)];
				},
				14,
				9,
				{ raw: 1, soft: 1, col: (u, v) => R(v < 0.2 || v > 0.8 ? 5 : col) },
			),
		F.w([x, 0, z]),
		Object.assign([x, y, z], { fl: 1 }),
	);
// A cord over the foot or up the leg. path(v) -> a point; both flat sides visible
const cord = (c, F, path, n, rad, o = {}) => {
	const Q = Array.from({ length: n + 1 }, (_, i) => path(i / n));
	const T = Q.map((q, i) => norm(sub(Q[min(n, i + 1)], Q[max(0, i - 1)])));
	c.sheet({
		nu: 6,
		nv: n,
		wrap: 1,
		inn: 0,
		bot: false,
		top: false,
		sg: 0,
		r: o.r ?? 0,
		c: v => Q[round(v * n)],
		w: (p, u, v) => {
			const q = Q[round(v * n)];
			return q[1] > F.an[1] + 0.055 ? null : F.w(q);
		},
		P: (u, v) => {
			const i = round(v * n);
			const q = Q[i];
			const c0 = o.mid(q);
			const d = norm(sub(q, c0));
			const s = norm(cross(d, T[i]));
			const e = norm(cross(T[i], s));
			const a = TAU * u;
			return based(
				[0, 1, 2].map(k => q[k] + s[k] * cos(a) * rad * (o.wide || 1) + e[k] * sin(a) * rad),
				q,
			);
		},
	});
};

// one pair from its recipe
const topOf = (F, f) => {
	const { m, an } = F;
	const kn = m.kn[1];
	return f <= 1 ? lerp(an[1], kn, f) : lerp(kn, m.crotch, f - 1);
};
function pair(J, o, C) {
	const F = last(J, o, C);
	const c = new Shoe(F.m);
	const an = F.an;
	const so = C.so ?? FLOOR;
	const plat = max(0, (C.plat || 0) + S(o, 'sole') * (C.plat ? 0.03 : 0.034));
	const hv = clamp((C.heel || 0) + (o.heel || 0) * (C.heel ? 0.03 : 0.06), 0, 0.095);
	F.rise = plat;
	F.heel = hv;
	c.half(c => C.build(c, F, { so, o, S: k => S(o, k) }));
	const near = (x, y, z) => {
		if (y < an[1] + 0.02) return 0.06;
		const q = F.m.legC(y);
		const dx = abs(x) - q[0];
		const dz = z - q[1];
		return F.m.leg.r(y, atan2(dx, dz)) + 0.036 - hypot(dx, dz);
	};
	const H0 = F.top || 0;
	const line = F.line;
	const deep = C.open
		? null
		: (x, y, z) =>
				abs(x) > 0.3
					? -1
					: min(
							near(x, y, z),
							H0 ? H0 - y - 0.012 : (line ? line(clamp((z - F.z0) / F.L)) : an[1] - 0.02) - y,
						);
	const p = c.prim(
		'shoes',
		{
			layer: LAYER.shoes,
			bare: 1,
			floors: c.floors(),
			settle: stand,
			cover: deep,
			hide: deep && ((x, y, z) => deep(x, y, z) - 0.004),
			...(plat ? { rise: plat } : {}),
			...(hv ? { heel: hv } : {}),
			...(H0 > an[1] + 0.1 ? { boot: H0 } : {}),
		},
		{ no: /Hand|Arm/, s: 0.024 },
	);
	return p;
}
const under = (c, F, form, so) => {
	const h = F.heel;
	const k = F.o.heelShape || F.C.heelShape;
	if (h && k && k !== 'wedge') {
		sole(c, F, { form: form === 'lug' || form === 'cup' ? form : 'thin', so, arch: 1 });
		heelBlock(c, F, k, h);
	} else sole(c, F, { form, so });
};
// Openings of low shoes: high at the heel, low along the side, rising to the tongue at t1
const mouth = (F, so, side, t1, t2, back = 0.02) => {
	const f = t => so + side + back * smooth(0.2, 0.03, t) + 0.2 * smooth(t1, t2, t);
	F.line = f;
	return f;
};

// recipes
const RECIPE = {
	chunk: {
		n: 'Platform sneakers',
		toe: 'round',
		wide: 1.1,
		plat: 0.026,
		build(c, F, { so }) {
			under(c, F, 'cup', so);
			const h = curve(PROFILE.chunky);
			upper(c, F, { p: 'chunky', so, r: t => (t > 0.82 || t < 0.17 ? 3 : 0) });
			stripe(c, F, [0.4, PI - 0.5], [0.52, PI - 0.06], 0.02, 4);
			stripe(c, F, [0.5, PI - 0.5], [0.62, PI - 0.06], 0.01, 4);
			shaft(c, F, {
				y0: so + 0.05,
				y1: an(F) + 0.01,
				ease: (y, a) => 0.006 + 0.003 * max(0, cos(a)),
				dip: 0.01,
				dipBack: 1.1,
				nv: 4,
				r: 3,
			});
			laces(c, F, 4, 0.62, 0.4);
		},
	},
	strapped: {
		n: 'Strapped high-tops',
		wide: 1.05,
		plat: 0.01,
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'foxed', so);
			upper(c, F, { p: 'high', so, r: (t, e) => (t > 0.84 ? 6 : 0) });
			const y1 = an(F) + 0.07 + S('len') * 0.03;
			shaft(c, F, { y0: so + 0.055, y1, ease: () => 0.0045, dip: 0.01, dipBack: 0.4 });
			laces(c, F, 3, 0.62, 0.44);
			overStrap(c, F, 0.47, 0.024, { k: 0.0085 });
			legStrap(c, F, an(F) + 0.012, 0.024);
			legStrap(c, F, y1 - 0.022, 0.024);
		},
	},
	split: {
		n: 'Split-toe boots',
		len: 1,
		build(c, F, { so, S }) {
			const cut = (t, a) => 0.011 * smooth(0.76, 0.84, t) * Math.exp(-(((a - 1.18) / 0.2) ** 2));
			sole(c, F, { form: 'thin', so: so * 0.8 });
			const at0 = upperAt(F, curve(PROFILE.flat), so - 0.008);
			F.at = (t, a, k = 0) => {
				const p = at0(t, a, k);
				const d = cut(t, a);
				return [p[0], p[1] - d * 1.6, p[2] - d * 2.2 * smooth(0.88, 1, t)];
			};
			const nu = 34;
			const nv = 32;
			c.sheet({
				nu,
				nv,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				c: v => [F.X, so + 0.01, F.z(clamp(v, 0.06, 0.92))],
				r: (u, v) => (v > 0.77 && abs(PI * u - 1.18) < 0.11 ? 2 : 0),
				w: F.w,
				P: (u, v) => seam(F, F.at, u, v, so),
			});
			const y1 = topOf(F, 0.46 + S('len') * 0.22);
			shaft(c, F, { y0: so + 0.04, y1, ease: () => 0.002, r: (u, v) => (v > 0.93 ? 6 : 0) });
			for (let i = 0; i < 5; i++) {
				const y = lerp(an(F) + 0.02, y1 - 0.022, i / 4);
				const P = F.leg;
				const b = P.at(PI - 0.35, y);
				const Z = { map: (s, q, k) => P.at(PI - 0.35 + s / P.r(PI, y), y + q, k) };
				c.add(
					q => slab(q, Z, { W: 0.0105, H: 0.004, k0: 0.0005, k1: 0.004, r: 4, nu: 10 }),
					y > an(F) + 0.055 ? [[H('L_LowerLeg'), 1]] : F.w(b),
					b,
				);
			}
		},
	},
	biker: {
		n: 'Buckled biker boots',
		wide: 1.08,
		plat: 0.008,
		toe: 'square',
		len: 1,
		tread: 'lug',
		heelShape: 'stack',
		build(c, F, { so, S }) {
			under(c, F, 'lug', so);
			upper(c, F, { p: 'chunky', so, r: (t, e) => (t > 0.8 ? 3 : 0) });
			const y1 = topOf(F, 0.5 + S('len') * 0.28);
			shaft(c, F, {
				y0: so + 0.055,
				y1,
				ease: y => 0.0065 + 0.004 * smooth(an(F) + 0.05, y1, y),
				r: (u, v) => (v > 0.95 ? 6 : 0),
				fold: (a, y) => 0.0018 * sin(y * 150 + sin(a * 2)) * bump(y, an(F) + 0.035, 0.045),
			});
			overStrap(c, F, 0.47, 0.022);
			const n = clamp(round((y1 - an(F) - 0.03) / 0.055), 1, 4);
			for (let i = 0; i < n; i++)
				legStrap(c, F, lerp(an(F) + 0.035, y1 - 0.026, n > 1 ? i / (n - 1) : 1), 0.022);
		},
	},
	thighs: {
		n: 'Over-the-knee boots',
		toe: 'round',
		heel: 0.038,
		heelShape: 'block',
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'thin', so * 0.8);
			upper(c, F, { p: 'high', so: so * 0.9 });
			const y1 = topOf(F, 1.26 + S('len') * 0.2);
			shaft(c, F, {
				y0: so + 0.055,
				y1,
				nv: 26,
				ease: y => 0.0022 + 0.0045 * smooth(F.m.kn[1], y1, y),
				dip: 0.016,
				dipBack: -0.8,
				r: (u, v) => (v > 0.955 ? 6 : 0),
				fold: (a, y) =>
					0.0016 * sin(y * 140 + sin(a * 2)) * (bump(y, an(F) + 0.03, 0.05) + bump(y, F.m.kn[1], 0.04)),
			});
			zip(c, F, an(F) - 0.01, topOf(F, 0.72), PI / 2 + 0.25);
		},
	},
	stomp: {
		n: 'Platform boots',
		wide: 1.08,
		plat: 0.045,
		len: 1,
		tread: 'lug',
		heelShape: 'wedge',
		build(c, F, { so, S }) {
			under(c, F, 'lug', so);
			upper(c, F, { p: 'chunky', so, r: t => (t > 0.82 ? 3 : 0) });
			const y1 = topOf(F, 0.44 + S('len') * 0.26);
			shaft(c, F, { y0: so + 0.055, y1, ease: () => 0.0055, r: (u, v) => (v > 0.93 ? 3 : 0) });
			laces(c, F, 3, 0.6, 0.42);
			shaftLaces(c, F, an(F) + 0.012, y1 - 0.024, clamp(round((y1 - an(F)) / 0.03), 2, 8));
		},
	},
	mary: {
		n: 'Mary janes',
		heel: 0.022,
		heelShape: 'block',
		build(c, F, { so }) {
			under(c, F, 'thin', so);
			upper(c, F, { p: 'flat', so, line: mouth(F, so, 0.026, 0.66, 0.73) });
			overStrap(c, F, 0.47, 0.015, { r: 0, k: 0.0034 });
		},
	},
	ballet: {
		n: 'Ballet flats',
		flat: 1,
		build(c, F, { so }) {
			sole(c, F, { form: 'thin', so: so * 0.85 });
			upper(c, F, { p: 'flat', so: so * 0.9, line: mouth(F, so, 0.022, 0.7, 0.76), r: (t, e) => 0 });
			const Z = patchAt(F, 0.755, PI / 2);
			Z.add(c, q => {
				for (const e of [1, -1])
					q.grid(
						(u, v) => {
							const a = TAU * u;
							const h = 0.0062 * smooth(0, 0.7, v) * (v > 0.99 ? 0.05 : 1) + 0.0008;
							return Z.map(
								e * (0.001 + 0.0125 * v),
								h * cos(a),
								0.0045 + 0.0026 * sin(a) * (v > 0.99 ? 0.05 : 1),
							);
						},
						9,
						6,
						{ raw: 1, soft: 1, col: R(4) },
					);
				stud(q, Z, 0, 0, 0.0062, 0.003, 4, 0.002);
			});
		},
	},
	brogue: {
		n: 'Brogues',
		toe: 'round',
		heel: 0.012,
		heelShape: 'stack',
		build(c, F, { so }) {
			under(c, F, 'welt', so);
			upper(c, F, {
				p: 'low',
				so,
				line: mouth(F, so, 0.046, 0.5, 0.58, 0.014),
				r: t => (t > 0.8 || t < 0.17 ? 3 : 0),
			});
			laces(c, F, 3, 0.63, 0.53, 0.013);
			for (let i = 0; i < 9; i++) {
				const a = lerp(0.35, PI - 0.35, i / 8);
				const Z = patchAt(F, 0.775 + ((0.05 * abs(i - 4)) / 4) * 0.8, a);
				Z.add(c, q => stud(q, Z, 0, 0, 0.0004, 0.0019, 2, 0.001));
			}
		},
	},
	cowboy: {
		n: 'Cowboy boots',
		toe: 'point',
		heel: 0.034,
		heelShape: 'cuban',
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'welt', so);
			upper(c, F, { p: 'high', so, r: t => (t > 0.84 || t < 0.17 ? 3 : 0) });
			const y1 = topOf(F, 0.62 + S('len') * 0.24);
			const wave = a => 0.026 * cos(a) ** 2;
			shaft(c, F, {
				y0: so + 0.055,
				y1: y1 - 0.012,
				dip: 0.026,
				ease: y => 0.006 + 0.006 * smooth(an(F) + 0.06, y1, y),
				r: (u, v) => (v > 0.94 ? 6 : 0),
			});
			const P = F.leg;
			for (const sd of [PI / 2, -PI / 2])
				for (const [r, k] of [
					[1, 4],
					[0.62, 4],
				])
					cord(
						c,
						F,
						v => {
							const e = TAU * v;
							const y = lerp(an(F) + 0.055, y1 - 0.03, 0.5 + 0.5 * cos(e) * r);
							const s = (0.024 + 0.01 * cos(e * 2)) * sin(e) * r;
							return P.at(sd + s / P.r(sd, y), y, 0.0008);
						},
						26,
						0.0016,
						{ r: k, mid: q => P.mid(q[1]) },
					);
			for (const e of [0.35, -0.35]) {
				const a = (PI / 2) * Math.sign(e);
				const b = P.at(a, y1 - 0.012);
				const Z = { map: (s, q, k) => P.at(a + s / P.r(a, y1), y1 - 0.012 + q, k) };
				c.add(
					q => slab(q, Z, { W: 0.007, H: 0.024, y: 0.006, k0: 0.001, k1: 0.0052, r: 3, nu: 12 }),
					null,
					b,
				);
			}
		},
	},
	zipped: {
		n: 'Side-zip ankle boots',
		toe: 'round',
		heel: 0.04,
		heelShape: 'block',
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'thin', so);
			upper(c, F, { p: 'high', so });
			const y1 = an(F) + 0.072 + S('len') * 0.034;
			shaft(c, F, { y0: so + 0.055, y1, ease: () => 0.0034, dip: -0.006, r: (u, v) => (v > 0.9 ? 6 : 0) });
			zip(c, F, an(F) - 0.024, y1 - 0.006, PI / 2);
		},
	},
	geta: {
		n: 'Wooden sandals',
		stiff: 1,
		plat: 0.042,
		open: 1,
		flat: 1,
		build(c, F, { so }) {
			const x0 = F.X - 0.044;
			const x1 = F.X + 0.05;
			const z = t => F.z(t);
			block(c, F, [x0, so - 0.016, z(-0.01)], [x1, so + 0.001, z(1.03)], 0, 0, 0.42);
			for (const t of [0.24, 0.68])
				block(c, F, [x0 + 0.003, -F.rise, z(t) - 0.011], [x1 - 0.003, so - 0.012, z(t) + 0.011], 6, 0, 0.22);
			thong(c, F, so, 0.0052, 3);
		},
	},
	wrapped: {
		n: 'Wrapped sandals',
		open: 1,
		len: 1,
		build(c, F, { so, S }) {
			sole(c, F, { form: 'thin', so });
			F.at = upperAt(F, curve(PROFILE.flat), so - 0.004);
			overStrap(c, F, 0.78, 0.018, { r: 0, buckle: 0, k: 0.001 });
			overStrap(c, F, 0.6, 0.014, { r: 0, buckle: 0, k: 0.001, slant: 0.07 });
			overStrap(c, F, 0.6, 0.014, { r: 0, buckle: 0, k: 0.0026, slant: -0.07 });
			const y1 = topOf(F, 0.66 + S('len') * 0.28);
			const P = (F.leg = legOf(F, () => -0.004));
			const turns = 2.5;
			for (const d of [1, -1])
				cord(
					c,
					F,
					v => P.at(d * (0.5 + v * turns * TAU), lerp(an(F) - 0.03, y1, v), d > 0 ? 0.001 : 0.0026),
					56,
					0.0021,
					{ r: 0, wide: 2.2, mid: q => P.mid(q[1]) },
				);
			band(c, P, { t: y1, w: 0.012, k: 0.004, th: 0.0026, nu: 22, r: 0, cinch: 0 });
			buckleOn(c, P, 1.1, y1, 0.012, { k: 0.004, lite: 1 });
		},
	},
	flip: {
		n: 'Flip-flops',
		open: 1,
		flat: 1,
		build(c, F, { so }) {
			sole(c, F, { form: 'flat', so: so * 0.95 });
			thong(c, F, so, 0.004, 0);
		},
	},
	slipper: {
		n: 'Slippers',
		flat: 1,
		wide: 1.1,
		build(c, F, { so }) {
			sole(c, F, { form: 'flat', so });
			upper(c, F, { p: 'chunky', so, line: mouth(F, so, 0.006, 0.43, 0.475, 0.002) });
			const h = F.h;
			c.sheet({
				nu: 20,
				nv: 8,
				wrap: 0,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				c: () => [F.X, so + 0.03, F.z(0.46)],
				r: 3,
				w: F.w,
				P: (u, v) => {
					const a = lerp(0.02, PI - 0.02, u);
					const e = TAU * v;
					const p = F.at(0.485, a, 0.004);
					const d = norm([p[0] - F.X, max(0.004, p[1] - so), 0]);
					const r = 0.0165 * (1 + 0.07 * sin(a * 11 + e * 2)) * lerp(0.8, 1, sin(a));
					return add(add(p, d, cos(e) * r), [0, 0, 1], sin(e) * r);
				},
			});
		},
	},
	skate: {
		n: 'Roller skates',
		stiff: 1,
		plat: 0.078,
		flat: 1,
		wide: 1.04,
		len: 1,
		build(c, F, { so, S }) {
			const y = -F.rise;
			const rw = 0.029;
			sole(c, { ...F, rise: 0.004, C: { ...F.C, tread: 'plain' } }, { form: 'flat', so });
			block(c, F, [F.X - 0.017, y + rw + 0.008, F.z(0.1)], [F.X + 0.017, 0.001, F.z(0.9)], 5, 0, 0.25);
			for (const t of [0.2, 0.74]) {
				block(
					c,
					F,
					[F.X - 0.04, y + rw - 0.005, F.z(t) - 0.006],
					[F.X + 0.04, y + rw + 0.005, F.z(t) + 0.006],
					5,
					0,
					0.4,
				);
				for (const sd of [1, -1]) wheel(c, F, F.X + sd * 0.036, y + rw, F.z(t), rw, 0.026, 4);
			}
			c.add(
				q =>
					q.grid(
						(u, v) => {
							const [f, s] = [
								[0, -1],
								[0.9, -1],
								[1, -0.7],
								[0.8, 1],
								[0, 1],
							][round(v * 4)];
							const a = TAU * u;
							return [F.X + 0.017 * f * sin(a), y + 0.03 + s * 0.017, F.z(0.985) + 0.017 * f * cos(a)];
						},
						12,
						4,
						{ raw: 1, soft: 1, col: R(3) },
					),
				[[H('L_Foot'), 1]],
				Object.assign([F.X, y + 0.03, F.z(0.985)], { fl: 1 }),
			);
			upper(c, F, {
				p: 'high',
				so,
				r: (t, e) => (t > 0.82 ? 3 : t < 0.14 ? 3 : e > 0.5 && abs(t - 0.4) < 0 ? 4 : 0),
			});
			stripe(c, F, [0.4, PI - 0.55], [0.46, PI - 0.06], 0.018, 4);
			const y1 = an(F) + 0.098 + S('len') * 0.03;
			shaft(c, F, {
				y0: so + 0.055,
				y1,
				ease: () => 0.0055,
				dip: 0.008,
				dipBack: 0.3,
				r: (u, v) => (v > 0.86 ? 3 : 0),
			});
			laces(c, F, 3, 0.6, 0.42);
			shaftLaces(c, F, an(F) + 0.01, y1 - 0.02, 4);
		},
	},
	armour: {
		n: 'Armoured boots',
		toe: 'point',
		heel: 0.014,
		heelShape: 'block',
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'welt', so);
			upper(c, F, { p: 'high', so, r: () => 3 });
			const y1 = topOf(F, 0.74 + S('len') * 0.2);
			shaft(c, F, { y0: so + 0.055, y1, ease: () => 0.004, r: 3 });
			for (let i = 0; i < 4; i++) {
				const t0 = 0.985 - i * 0.15;
				const w = 0.185;
				c.sheet({
					nu: 12,
					nv: 3,
					inn: 0,
					solid: 1,
					th: 0.0042,
					sg: 0,
					ri: 2,
					r: (u, v) => (v < 0.34 ? 6 : 0),
					c: () => [F.X, 0.02, F.z(t0 - 0.08)],
					w: F.w,
					P: (u, v) =>
						F.at(
							clamp(t0 - w * (1 - v), 0.04, 0.992),
							lerp(0.12, PI - 0.12, u),
							0.004 + 0.0034 * (1 - v) + (3 - i) * 0.0004,
						),
				});
			}
			const P = F.leg;
			const Hh = (y1 - an(F)) / 2 - 0.012;
			for (const [y, h, wd, k, d] of [
				[an(F) + 0.02 + Hh, Hh, 1.55, 0.0055, 0.006],
				[y1 + 0.004, 0.04, 1.05, 0.015, 0.01],
			])
				c.sheet({
					nu: 10,
					nv: 6,
					inn: 'all',
					solid: 1,
					th: 0.0042,
					sg: 0,
					ri: 2,
					r: (u, v) =>
						u < 0.1 || u > 0.9 || v < 1 / 6 || v > 5 / 6 ? 6 : h < 0.05 && abs(u - 0.5) < 0.1 ? 4 : 0,
					c: () => P.mid(y),
					w: () => null,
					P: (u, v) => {
						const x = u * 2 - 1;
						const q = v * 2 - 1;
						return P.at(
							x * wd * sqrt(1 - q * q * 0.36),
							y + q * h * sqrt(1 - x * x * 0.36),
							k + d * (1 - x * x) + (h > 0.05 ? 0.005 * (1 - min(1, abs(x) * 4)) : 0),
						);
					},
				});
			for (const f of [0.34, 0.74]) legStrap(c, F, lerp(an(F), y1, f), 0.018, { at: PI - 0.5, r: 3 });
			F.top = y1;
		},
	},
	robot: {
		n: 'Robot boots',
		wide: 1.16,
		plat: 0.022,
		toe: 'square',
		len: 1,
		build(c, F, { so, S }) {
			under(c, F, 'cup', so);
			upper(c, F, { p: 'chunky', so, r: t => (t > 0.74 ? 3 : t > 0.68 ? 2 : 0) });
			const y1 = topOf(F, 0.66 + S('len') * 0.22);
			const ya = an(F) + 0.03;
			const rows = [
				[ya - 0.012, 0.012, 2],
				[ya, 0.022, 3],
				[ya + 0.016, 0.024, 3],
				[ya + 0.018, 0.012, 2],
				[ya + 0.026, 0.012, 2],
				[ya + 0.028, 0.025, 0],
				[lerp(ya, y1, 0.72), 0.029, 0],
				[lerp(ya, y1, 0.73), 0.022, 4],
				[lerp(ya, y1, 0.79), 0.022, 4],
				[lerp(ya, y1, 0.8), 0.03, 0],
				[y1 - 0.006, 0.032, 0],
				[y1, 0.026, 3],
				[y1 - 0.004, 0.006, 2],
			];
			const n = rows.length - 1;
			shaft(c, F, { y0: so + 0.055, y1: ya, ease: () => 0.012, nv: 4, r: 2 });
			const P = F.leg;
			c.sheet({
				nu: 24,
				nv: n,
				wrap: 1,
				inn: 0,
				bot: false,
				top: false,
				sg: 0,
				r: (u, v) => rows[min(n, floor(v * n) + 1)][2],
				c: v => P.mid(rows[round(v * n)][0]),
				w: p => (p[1] > an(F) + 0.055 ? null : F.w(p)),
				P: (u, v) => {
					const [y, k] = rows[round(v * n)];
					const a = TAU * u;
					const sq = 1 / max(abs(sin(a)), abs(cos(a))) ** 0.35 - 1;
					return P.at(a, y, k - 0.012 + 0.03 * sq);
				},
			});
			F.top = y1;
			for (const sd of [1, -1]) {
				const b = P.at((sd * PI) / 2, an(F) + 0.004);
				c.add(
					q =>
						q.grid(
							(u, v) => {
								const [f, s] = [
									[0, 1],
									[0.62, 1],
									[0.66, 0.7],
									[1, 0.7],
									[1, -0.4],
								][round(v * 4)];
								const a = TAU * u;
								return [b[0] + sd * (0.01 + 0.01 * s), b[1] + 0.021 * f * cos(a), b[2] + 0.021 * f * sin(a)];
							},
							14,
							4,
							{ raw: 1, soft: 1, col: (u, v) => R(v < 0.4 ? 5 : 3) },
						),
					[[H('L_Foot'), 1]],
					b,
				);
			}
			const Z = patchAt(F, 0.86, PI / 2);
			Z.add(c, q => slab(q, Z, { W: 0.02, H: 0.006, k0: 0.001, k1: 0.005, r: 4, nu: 12 }));
		},
	},
	bandaged: {
		n: 'Bandaged feet',
		open: 1,
		len: 1,
		flat: 1,
		build(c, F, { so, S }) {
			sole(c, { ...F, o: {}, C: { flat: 1 } }, { form: 'thin', so: so * 0.85 });
			const at = (F.at = upperAt(F, curve(PROFILE.flat), so - 0.006));
			const wd = 0.024 / F.L;
			const n = 6;
			for (let i = 0; i < n; i++) {
				const t = lerp(0.7, 0.22, i / (n - 1));
				const sl = (i % 2 ? 1 : -1) * 0.05;
				c.sheet({
					nu: 18,
					nv: 2,
					inn: 0,
					solid: 1,
					th: 0.002,
					sg: 0,
					r: i % 2 ? 7 : 0,
					ri: 0,
					c: () => [F.X, 0.02, F.z(t)],
					w: F.w,
					P: (u, v) => {
						const a = lerp(0.02, PI - 0.02, u);
						const p = at(
							clamp(t + sl * (u - 0.5) + (v - 0.5) * wd * 1.95, 0.03, 0.95),
							a,
							0.0002 + 0.0016 * v + 0.0004 * i,
						);
						if (t < 0.4) p[1] = min(p[1], an(F) - 0.004);
						return p;
					},
				});
			}
			skinCut(F.m, c, {
				side: 1,
				off: 0.002,
				th: 0.002,
				keep: (x, y, z) => (x < 0 ? -1 : min(F.z(0.7) - z, an(F) + 0.012 - y)),
			});
			const y1 = topOf(F, 0.4 + S('len') * 0.28);
			const P = (F.leg = legOf(F, () => -0.0036));
			const y0 = an(F) - 0.042;
			const turns = max(3, round((y1 - y0) / 0.02));
			for (let i = 0; i < turns; i++) {
				const y = lerp(y0 + 0.012, y1 - 0.012, i / (turns - 1));
				const sg = i % 2 ? 1 : -1;
				c.sheet({
					nu: 22,
					nv: 2,
					wrap: 1,
					inn: 0,
					solid: 1,
					th: 0.002,
					sg: 0,
					r: i % 2 ? 7 : 0,
					ri: 0,
					c: () => P.mid(y),
					w: p => (p[1] > an(F) + 0.055 ? null : F.w(p)),
					P: (u, v) => {
						const a = TAU * u;
						return P.at(
							a,
							y + (v - 0.5) * 0.034 + sg * 0.0036 * sin(a + i),
							0.0012 + 0.0024 * (1 - v) + (i % 2) * 0.0008,
						);
					},
				});
			}
			const b = P.at(1.2, y1 - 0.02);
			const Z = { map: (s, q, k) => P.at(1.2 + s / 0.05, y1 - 0.02 + q, k) };
			c.add(
				q => {
					slab(q, Z, {
						s: 0.012,
						y: -0.014,
						W: 0.021,
						H: 0.0066,
						k0: 0.002,
						k1: 0.0056,
						rot: -0.8,
						r: 0,
						nu: 10,
					});
					slab(q, Z, { W: 0.008, H: 0.0075, k0: 0.002, k1: 0.0072, r: 0, e: 0.6, nu: 10 });
				},
				y1 > an(F) + 0.06 ? [[H('L_LowerLeg'), 1]] : F.w(b),
				b,
			);
		},
	},
	cuffed: {
		n: 'Fold-over boots',
		wide: 1.04,
		heel: 0.01,
		heelShape: 'stack',
		len: 1,
		fold: 1,
		build(c, F, { so, S }) {
			under(c, F, 'welt', so);
			upper(c, F, { p: 'high', so });
			const y1 = topOf(F, 0.7 + S('len') * 0.24);
			const h = 0.062 * (1 + S('cuff') * 0.55);
			shaft(c, F, {
				y0: so + 0.055,
				y1,
				ease: y => 0.006 + 0.005 * smooth(an(F) + 0.05, y1, y),
				fold: (a, y) => 0.0034 * sin(y * 120 + sin(a * 2 + 0.5) * 1.4) * smooth(y1 - h, an(F) + 0.03, y),
			});
			cuff(c, F, y1, h, 3, 0.01);
			overStrap(c, F, 0.46, 0.018);
		},
	},
};
const an = F => F.an[1];
// A strap from between the toes to both sides
function thong(c, F, so, rad, r) {
	F.at = upperAt(F, curve(PROFILE.flat), so - 0.004);
	const mid = q => [F.X, 0, q[2]];
	const x = PI * 0.36;
	const p0 = F.at(0.8, x, 0.001);
	for (const sd of [0, 1])
		cord(
			c,
			F,
			v => {
				const a = lerp(x, sd ? PI - 0.06 : 0.06, smooth(0, 1, v) ** 0.9);
				const p = F.at(lerp(0.8, sd ? 0.44 : 0.46, v), a, 0.0018);
				return v > 0.97 ? [p[0], so - 0.004, p[2]] : p;
			},
			16,
			rad,
			{ r, wide: 1.7, mid },
		);
	c.add(
		q =>
			q.grid(
				(u, v) => {
					const a = TAU * u;
					const y = lerp(so - 0.003, p0[1] + 0.003, v);
					return [p0[0] + 0.0032 * sin(a), y, p0[2] + 0.004 + 0.0032 * cos(a)];
				},
				8,
				3,
				{ raw: 1, soft: 1, col: R(r) },
			),
		F.w(p0),
		p0,
	);
}

// what the page offers
const sl = n => [n, -1, 1, 0];
const OPT = {
	sole: sl('Platform'),
	len: sl('Height'),
	heel: ['Heel', 0, 1, 0],
	cuff: sl('Cuff'),
	toe: d => [
		'Toe',
		[
			['round', 'Round'],
			['square', 'Square'],
			['point', 'Pointed'],
		],
		d,
	],
	heelShape: d => [
		'Heel shape',
		[
			['block', 'Block'],
			['stack', 'Stacked'],
			['cuban', 'Slanted'],
			['cone', 'Cone'],
			['slim', 'Slim'],
			['wedge', 'Wedge'],
		],
		d,
	],
	tread: d => [
		'Tread',
		[
			['plain', 'Smooth'],
			['ripple', 'Ripple'],
			['lug', 'Deep'],
		],
		d,
	],
};
const COL = {
	chunk: ['#f4f2f8', '#ffffff', '#c9c6d6', '#b48cff', '#ff7ac0', '#d4d8e4'],
	strapped: ['#23252f', '#f2f0f6', '#5b6070', '#d92b3a', '#f2f0f6', '#d4d8e4'],
	split: ['#2a2d3e', '#15161d', '#15161d', '#5b6070', '#d8c08a', '#d8c08a'],
	biker: ['#26242a', '#15141a', '#5b6070', '#3a343c', '#8f96aa', '#d4d8e4'],
	thighs: ['#3a2a4e', '#1f1a2a', '#7a5aa0', '#2a2238', '#d8c08a', '#f0c860'],
	stomp: ['#1f2028', '#15161d', '#5b6070', '#34363f', '#d9ff3a', '#d4d8e4'],
	mary: ['#7a1a2c', '#2a1016', '#eceaf2', '#2a1016', '#7a1a2c', '#f0c860'],
	ballet: ['#ffb0c8', '#c98a9a', '#fff0f4', '#c98a9a', '#ff7a9a', '#f0c860'],
	brogue: ['#8a4a2a', '#3a2018', '#e8c89a', '#5a2c1c', '#2a1812', '#d8c08a'],
	cowboy: ['#a8683a', '#4a2a1c', '#e8c89a', '#6a3a22', '#f0dcb0', '#d8c08a'],
	zipped: ['#4a4d5a', '#1c1e26', '#8f96aa', '#2a2d36', '#ff5a3c', '#d4d8e4'],
	geta: ['#c98f56', '#a06a3a', '#e8c89a', '#a3203a', '#a3203a', '#d8c08a'],
	wrapped: ['#9a6238', '#5a3424', '#d8a878', '#5a3424', '#d8c08a', '#d8c08a'],
	flip: ['#ff8a2e', '#1f9a96', '#3ce0d0', '#0f6a6a', '#ffd21f', '#d4d8e4'],
	slipper: ['#8fd0ff', '#eceaf2', '#d8ecff', '#ffffff', '#ffd21f', '#d4d8e4'],
	skate: ['#ffffff', '#f2f0f6', '#ffd0dc', '#ff7ac0', '#3ce0d0', '#d4d8e4'],
	armour: ['#a9b0c4', '#5b6480', '#2a2d36', '#3a3f50', '#3ce0ff', '#d4d8e4'],
	robot: ['#eceaf2', '#5b6070', '#1c1e26', '#4a4f62', '#3ce0ff', '#d4d8e4'],
	bandaged: ['#eceaf2', '#c9c6d6', '#c9c6d6', '#b9b6c6', '#c9c6d6', '#d4d8e4'],
	cuffed: ['#6a4a34', '#2f2018', '#e8c89a', '#c98a5a', '#d8c08a', '#d8c08a'],
};
const keysOf = C => ({
	sole: OPT.sole,
	...(C.len ? { len: OPT.len } : {}),
	...(C.fold ? { cuff: OPT.cuff } : {}),
	...(C.open || C.flat
		? {}
		: { heel: OPT.heel, heelShape: OPT.heelShape(C.heelShape || 'block'), toe: OPT.toe(C.toe || 'round') }),
	...(C.open || C.flat || C.heelShape === 'block' ? {} : { tread: OPT.tread(C.tread || 'plain') }),
});
// make(J, options) -> parts, all with key 'shoes'. c: upper, sole, lining, collar, laces, metal
export const FOOTWEAR2 = cached({
	shoes: Object.fromEntries(
		Object.entries(RECIPE).map(([k, C]) => [
			k,
			{ n: C.n, make: (J, o = {}) => pair(J, o, { heelShape: 'block', ...C }), opts: keysOf(C), c: COL[k] },
		]),
	),
}).shoes;
