// Openings in clothes: a list on a garment, each one a shape at a place on the cloth
export const SHAPES = {
	round: 'Round',
	drop: 'Drop',
	diamond: 'Diamond',
	heart: 'Heart',
	square: 'Square',
	slit: 'Long slit',
	slits: 'Three slits',
};
export const MOST = 4;
const { abs, sin, cos, max, min, hypot, round, sqrt } = Math;
const RAD = Math.PI / 180;
const cl = (v, a, b) => min(b, max(a, v));
const whole = (v, a, b, d) => {
	const n = round(+v);
	return Number.isFinite(n) ? cl(n, a, b) : d;
};
export const cleanHoles = l =>
	(Array.isArray(l) ? l : [])
		.filter(q => q && typeof q === 'object' && Object.hasOwn(SHAPES, q.f) && Array.isArray(q.p))
		.slice(0, MOST)
		.map(q => {
			const r = {
				f: q.f,
				p: [whole(q.p[0], -900, 900, 0), whole(q.p[1], 0, 2200, 1000), whole(q.p[2], -400, 400, 0)],
				a: whole(q.a, -180, 180, 0),
				w: whole(q.w, 8, 120, 28),
				h: whole(q.h, 8, 140, 28),
			};
			const t = whole(q.r, -180, 180, 0);
			if (t) r.r = t;
			if (q.m) r.m = 1;
			return r;
		});
// both sides written out, in metres
export const each = l =>
	(l || []).flatMap(q => {
		const one = s => {
			const a = q.a * RAD * s;
			return {
				f: q.f,
				c: [(q.p[0] / 1000) * s, q.p[1] / 1000, q.p[2] / 1000],
				n: [sin(a), cos(a)],
				w: q.w / 1000,
				h: q.h / 1000,
				t: [cos((q.r || 0) * RAD * s), sin((q.r || 0) * RAD * s)],
			};
		};
		return q.m && (abs(q.p[0]) > 12 || q.r) ? [one(1), one(-1)] : [one(1)];
	});
const F = {
	round: (x, y, w, h) => (hypot(x / w, y / h) - 1) * min(w, h),
	square: (x, y, w, h) => {
		const r = min(w, h) * 0.25;
		const a = abs(x) - w + r;
		const b = abs(y) - h + r;
		return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r;
	},
	diamond: (x, y, w, h) => ((abs(x) / w + abs(y) / h - 1) * w * h) / hypot(w, h),
	drop: (x, y, w, h) => {
		const t = cl((y / h + 1) / 2, 0, 1);
		const p = t < 0.36 ? sqrt(max(0, 1 - ((t - 0.36) / 0.36) ** 2)) : 1 - ((t - 0.36) / 0.64) ** 1.5;
		return max((abs(x) / w - p) * w * 0.75, abs(y) - h);
	},
	heart: (x, y, w, h) => {
		const a = abs(x) / w;
		const b = (y / h) * 1.1 + 0.1 - sqrt(a) * 0.55;
		return (hypot(a, b) - 1) * min(w, h) * 0.8;
	},
	slit: (x, y, w, h) => max((abs(x) / w - (1 - (y / h) ** 2)) * w * 0.8, abs(y) - h),
	slits: (x, y, w, h) => {
		const s = (h * 2) / 3;
		const k = cl(round(y / s), -1, 1);
		const v = y - k * s;
		const u = x / w;
		return max((abs(v) / (s * 0.3) - (1 - u * u)) * s * 0.24, abs(x) - w);
	},
};
const KEYS = Object.keys(SHAPES);
// How far a point at rest is outside the nearest opening, in metres; below zero it is in it
export const outside = L => (x, y, z) => {
	let d = 9;
	for (const q of L) {
		const X = x - q.c[0];
		const Y = y - q.c[1];
		const Z = z - q.c[2];
		const k = X * q.n[0] + Z * q.n[1];
		if (k < -0.075 || k > 0.16) continue;
		const u = X * q.n[1] - Z * q.n[0];
		d = min(d, F[q.f](u * q.t[0] + Y * q.t[1], Y * q.t[0] - u * q.t[1], q.w, q.h));
	}
	return d;
};
// The same for the graphics card
export const HOLEFN = `
float holeAt(vec3 c, vec2 n, vec2 t, vec2 s, int f) { vec3 q = vR - c; float k = dot(q.xz, n); if (k < -.075 || k > .16) return 9.; float u = q.x * n.y - q.z * n.x; vec2 e = vec2(u * t.x + q.y * t.y, q.y * t.x - u * t.y), g = e / s; float m = min(s.x, s.y);
  if (f == 0) return (length(g) - 1.) * m; if (f == 1) { float v = clamp((g.y + 1.) * .5, 0., 1.), p = v < .36 ? sqrt(max(0., 1. - pow((.36 - v) / .36, 2.))) : 1. - pow((v - .36) / .64, 1.5); return max((abs(g.x) - p) * s.x * .75, abs(e.y) - s.y); } if (f == 2) return (abs(g.x) + abs(g.y) - 1.) * s.x * s.y / length(s);
  if (f == 3) { float a = abs(g.x); return (length(vec2(a, g.y * 1.1 + .1 - sqrt(a) * .55)) - 1.) * m * .8; } if (f == 4) { float r = m * .25; vec2 b = abs(e) - s + r; return length(max(b, 0.)) + min(max(b.x, b.y), 0.) - r; } if (f == 5) return max((abs(g.x) - 1. + g.y * g.y) * s.x * .8, abs(e.y) - s.y);
  float h = s.y * 2. / 3., v = e.y - clamp(floor(e.y / h + .5), -1., 1.) * h; return max((abs(v) / (h * .3) - 1. + g.x * g.x) * h * .24, abs(e.x) - s.x); }`;
const f4 = v => {
	const s = v.toFixed(4);
	return v < 0 ? '(' + s + ')' : s;
};
export const holeCode = l => {
	const L = each(l);
	return L.length
		? `float hd = 9.; ${L.map(q => `hd = min(hd, holeAt(vec3(${q.c.map(f4).join(', ')}), vec2(${q.n.map(f4).join(', ')}), vec2(${q.t.map(f4).join(', ')}), vec2(${f4(q.w)}, ${f4(q.h)}), ${KEYS.indexOf(q.f)}));`).join(' ')} if (hd < 0.) discard;`
		: '';
};
export const HOLEEDGE =
	' if (gl_FrontFacing && hd < .0062) { float hb = hd / .0062; c = uC[1] * mix(.72, 1.06, smoothstep(0., .45, hb)) * mix(1., .80, smoothstep(.80, 1., hb)); gl = max(gl, .10); } else if (!gl_FrontFacing && hd < .0050) c *= .8;';
