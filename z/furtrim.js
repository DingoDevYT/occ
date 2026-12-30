const { sin, cos, abs, max, min, round, hypot, PI } = Math;
const TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
	const l = hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
// The shape, put({ nu, nv, P, sg, wrap, w })
const hash = n => {
	const v = sin(n * 127.1 + 11.7) * 43758.5453;
	return v - Math.floor(v);
};
const LOCK = [0, 0.72, 1];
function shapes(o, put) {
	const r = o.r ?? 0.014;
	const L = o.tuft ?? 0.04;
	const R = r + L * 0.3;
	const step = min(0.052, max(0.02, L * 1.1 * ((o.gap ?? 0.03) / 0.03)));
	const lean = o.lean ?? 0.3;
	const m = max(4, round(o.len / step));
	const S = LOCK.length;
	const wrapU = u => (o.closed ? ((u % 1) + 1) % 1 : min(1, max(0, u)));
	let away = 1;
	const at = u => {
		const q = o.path(wrapU(u));
		const e = min(0.03, (0.8 * step) / o.len);
		const a = o.path(wrapU(u - e)).p;
		const b = o.path(wrapU(u + e)).p;
		const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
		const n = unit(add(q.n, t, -dot(q.n, t)));
		const x = cross(t, n);
		return {
			p: q.p,
			b: q.p.b || q.p,
			w: q.w || null,
			raw: unit(q.d),
			t,
			n,
			x,
			d: [x[0] * away, x[1] * away, x[2] * away],
			s:
				(o.closed ? 1 : min(1, 0.5 + 7 * min(u, 1 - u))) *
				(q.room === undefined ? 1 : min(1, max(0.22, q.room / (R * 1.14 + L * 0.55)))),
		};
	};

	{
		let best = 0;
		for (let i = 0; i < 12; i++) {
			const F = at((i + 0.37) / 12);
			const k = dot(F.x, F.raw);
			if (abs(k) > abs(best)) best = k;
		}
		away = best < 0 ? -1 : 1;
	}
	const f0 = at(0.37);
	const sg = dot(cross(f0.t, f0.d), f0.n) < 0 ? -1 : 1;
	const seen = new Map();
	const spot = u => {
		const k = round(u * m * S);
		if (!seen.has(k)) seen.set(k, at(u));
		return seen.get(k);
	};
	put({
		nu: m * S,
		nv: 9,
		wrap: o.closed ? 1 : 0,
		sg,
		w: f0.w ? u => at(u).w : null,
		P: (u, v) => {
			const F = spot(u);
			const k = round(u * m * S);
			const i = Math.floor(k / S) % m;
			const h1 = hash(i);
			const h2 = hash(i * 1.7 + 31);
			const up = LOCK[k % S];
			const a = TAU * v;
			const c = cos(a);
			const z = sin(a);
			const out = max(0, cos(a - 0.85));
			const W = out * out;
			const big = 1 + 0.05 * sin(i * 2.1) + 0.04 * sin(i * 0.83 + 2);
			// sleeves lie sideways while they are cut, and a brim's fur may stand up: only the rest falls
			const free = abs(F.raw[0]) > 0.7 || F.raw[1] > 0.5;
			const steep = free ? 0 : F.t[1] * F.t[1];
			const fall = free ? 0 : (o.fall ?? 0.55) * (0.5 + 0.5 * steep);
			const D = unit(add(add(F.d, F.n, 0.45), [0, -1, 0], fall));
			const len = L * (0.34 + 0.42 * h1) * up * W * F.s;
			const p = add(
				add(
					add(add(F.p, F.n, R * F.s * big * (0.38 + 0.92 * c)), F.d, R * F.s * big * (0.12 + 1.02 * z)),
					D,
					len,
				),
				F.t,
				len * lean * (0.6 + 0.8 * h2) * (1 - 0.5 * steep),
			);
			p.b = F.b;
			p.ft = min(1, 0.06 + W * (0.34 + 0.6 * up));
			p.sn = unit(add([F.n[0] * c, F.n[1] * c, F.n[2] * c], F.d, z));
			return p;
		},
	});
}

export function furRoll(c, o) {
	const r = o.col ?? 1;
	const i0 = c.p.length;
	shapes(o, q =>
		c.sheet({
			nu: q.nu,
			nv: q.nv,
			wrap: q.wrap,
			inn: 0,
			bot: false,
			top: false,
			r,
			P: q.P,
			...(q.sg ? { sg: q.sg } : { c: q.mid }),
			...(q.w ? { w: (p, u) => q.w(u) } : {}),
		}),
	);
	for (let i = i0; i < c.p.length; i++)
		if (c.p[i].ft !== undefined) {
			c.pv[i] = 5.01 + c.p[i].ft * 0.98;
			if (c.p[i].sn) c.n[i] = c.p[i].sn;
		}
}
// The same for a Builder
export function furRollB(b, o) {
	const g = (o.col ?? 1) / 8 + 0.001;
	shapes(o, q =>
		b.grid(q.sg === -1 ? (u, v) => q.P(u, 1 - v) : q.P, q.nu, q.nv, {
			raw: 1,
			soft: 1,
			col: q.sg ? [g, 0.13, 0] : (u, v) => [g, 0.01 + 0.98 * v, 0],
			open: q.wrap ? 0 : 1,
			...(o.w ? { w: o.w } : {}),
		}),
	);
}
