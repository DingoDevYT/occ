// The bare shape of folded cloth, for everything that needs folds: ruffles (z/ruffle.js), the headdress, drawn strips
const { sin, cos, abs, min, max, floor, round, hypot, PI } = Math;
const TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = a => {
	const l = hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
const FINE = [0, 0.07, 0.22, 0.45, 0.72, 0.94, 1];
const PLAIN = [0, 0.12, 0.45, 0.93, 1]; // rows from seam to edge, the last strip is the edge line

export function wave(o) {
	const ROWS = o.steps || (o.plain ? PLAIN : FINE);
	const st = o.from || 0; /* the strip is flat down to here */
	const SEG = o.plain ? 8 : 12;
	const { at, W, closed = 0, ph = 0, lift = () => 0, gather = 0.2 } = o;
	const folds = max(closed ? 4 : 2, round(o.folds || o.len / (o.fold || 0.034)));
	const per = o.len / folds;
	const amp = o.amp ?? (o.pleat ? max(0.004, per * 0.16) : min(per * 0.34, W * 0.3));
	const nu = folds * SEG;
	const nv = ROWS.length - 1;
	const seen = new Map();
	// free: for a Builder, which asks for places between the points as well
	const rowT = v => {
		const f = clamp(v) * nv;
		const a = min(nv - 1, floor(f));
		return lerp(ROWS[a], ROWS[a + 1], f - a);
	};
	const turn = f => (closed ? ((f % nu) + nu) % nu : clamp(f, 0, nu));
	const base = o.free
		? (f, t) => at(turn(f) / nu, t)
		: (f, t) => {
				const k = turn(f) * 16 + ROWS.indexOf(t);
				if (!seen.has(k)) seen.set(k, at(turn(f) / nu, t));
				return seen.get(k);
			};
	const P = (u, v) => {
		const i = o.free ? u * nu : round(u * nu);
		const t = o.free ? rowT(v) : ROWS[round(v * nv)];
		const q = base(i, t);
		const a = base(i - 2, t).p;
		const b = base(i + 2, t).p;
		const T = norm(sub(b, a));
		const f = (i / nu) * folds * TAU + ph;
		const g = q.k ?? 1;
		const end = closed ? 1 : smooth(-0.01, 0.75 / folds, min(i, nu - i) / nu);
		const full = (gather + (1 - gather) * smooth(st, st + 0.8 * (1 - st), t)) * end;
		const s = sin(f);
		const k = amp * full * g;
		if (o.pleat)
			return pressed(o, {
				q,
				T,
				t,
				x: f / TAU,
				per,
				amp,
				end: end * g,
				top: SEG === 8 ? 0.625 : 2 / 3,
				l: lift(t),
			});

		let p = add(q.p, q.n, lift(t) + k * s);
		p = add(p, T, -per * 0.085 * full * sin(2 * f));
		p = add(p, q.d, W * 0.055 * t * s * end * g);
		p.b = q.b || q.p;
		p.w = q.w;
		p.dim = clamp(smooth(0.3, -0.75, s) * (0.55 + 0.45 * t) * end + 0.3 * smooth(0.3, 0, t));
		p.tone = clamp(
			lerp(0.34 + 0.66 * smooth(-0.85, 0.3, s), 1, smooth(0.93, 1, t) * 0.8) - 0.22 * smooth(0.16, 0, t),
		);
		return p;
	};
	const near = o.pleat && (SEG === 8 ? [0, 5] : [0, 8]);
	const creases = !near
		? []
		: Array.from({ length: nu + 1 }, (_, i) => i).filter(i =>
				near.includes(((((o.pleat < 0 ? -1 : 1) * (i + round((ph / TAU) * SEG))) % SEG) + SEG) % SEG),
			);
	return { P, nu, nv, folds, amp, per, creases };
}

function pressed(o, { q, T, t, x, per, amp, end, top, l }) {
	const way = o.pleat < 0 ? -1 : 1;
	const over = clamp(o.over ?? 0.55, 0.1, 1);
	let f = x - floor(x + 1e-6);
	if (f < 1e-6) f = 0;
	if (way < 0) f = f ? 1 - f : 0;
	const on = f <= top + 1e-6;
	const a = on ? f / top : 1 - (f - top) / (1 - top);
	const at = on ? a * (1 + over) : 1 + over * a;
	const open = lerp(0.75, 1, t);
	const hid = over / (1 + over);
	let p = add(q.p, q.n, l + amp * a * open * end);
	p = add(p, T, way * (at - f) * per * end);
	p.b = q.b || q.p;
	p.w = q.w;
	p.dim = clamp((on ? 0.85 * smooth(hid * 1.05, hid * 0.55, a) : 0.9 * (1 - a)) * end);
	p.tone = clamp(
		lerp(
			on ? lerp(0.28, 1, smooth(hid * 0.8, hid + 0.22, a)) : lerp(0.24, 1, smooth(0.75, 1, a)),
			1,
			smooth(0.93, 1, t) * 0.6 * (on ? 1 : 0),
		) -
			0.18 * smooth(0.16, 0, t),
	);
	return p;
}

// One to three rows on each other
export function layers(o, n = o.rows || 1) {
	n = clamp(round(n), 1, 3);
	if (n < 2) return [o];
	const F = wave(o);
	const back = o.back ?? 1.32;
	const gap = F.amp * 1.6 + 0.0015;
	const l = o.lift || (() => 0);
	const out = [];
	for (let j = n - 1; j >= 0; j--) {
		const far = 1 + (back - 1) * j;
		out.push({
			...o,
			folds: F.folds,
			...(j
				? {
						at:
							(j === 1 && o.at2) ||
							((u, t) => {
								const q = o.at(u, t);
								return { ...q, p: add(q.p, q.d, o.W * (far - 1) * t) };
							}),
						W: o.W * far,
						amp: F.amp * 1.05,
						ph: (o.ph || 0) + (o.pleat ? (j % 2 ? PI : 0) : j * 0.8),
					}
				: {}),
			lift: j === n - 1 ? t => l(t) : t => l(t) + (n - 1 - j) * gap * (0.25 + 0.75 * smooth(0, 0.7, t)),
		});
	}
	return out;
}
