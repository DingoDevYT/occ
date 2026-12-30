// Tools for shaping heads: measurements, the skull and muzzle pulls, fur locks, noses, beaks and hinged jaws
import * as THREE from 'three';
import { TAU, PI } from '../js/geo.js';
import { solid, R, both } from './gear.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { frame } from './face.js';
const { sin, cos, abs, min, max, hypot, sqrt, exp } = Math;
const FACE = /FACE$|EYE$|Face_00_SKIN/;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FUR = 7; // region painted by the coat

// measurements
const info = new WeakMap();
function headE(B) {
	let E = info.get(B);
	if (E) return E;
	const F = frame(B);
	const p = B.prims.find(q => /Face_00_SKIN/.test(q.name) && q.n > 400);
	const T = [];
	for (let i = 0; i < p.idx.length; i += 3)
		T.push([0, 1, 2].map(k => [0, 1, 2].map(c => p.pos[p.idx[i + k] * 3 + c])));
	// the front of the original face at (x, y)
	const zAt = (x, y) => {
		let z = -9;
		for (const [a, b, c] of T) {
			const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
			if (abs(d) < 1e-12) continue;
			const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
			const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
			if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
			z = max(z, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
		}
		return z < -8 ? F.ez : z;
	};
	E = {
		eye: [F.ex, F.ey, F.ez],
		chin: F.chin,
		mouth: [F.ey > 1.5 ? 1.5359 : 1.3869],
		k: (F.ey - F.chin) / 0.092,
		slit: F.ey > 1.5 ? 0.0199 : 0.0122,
		zAt,
		F,
	};
	{
		let top = -9;
		let back = 9;
		let fore = -9;
		const cy = F.ey + 0.04 * E.k;
		for (const q of B.prims)
			if (/_SKIN/.test(q.name))
				for (let i = 0; i < q.n; i++) {
					const x = abs(q.pos[i * 3]);
					const y = q.pos[i * 3 + 1];
					const z = q.pos[i * 3 + 2];
					if (x > 0.03 || y < F.chin) continue;
					top = max(top, y);
					if (abs(y - cy) < 0.022) {
						back = min(back, z);
						fore = max(fore, z);
					}
				}
		E.ball = { c: [0, cy, (back + fore) / 2], r: [0.09, top - cy, (fore - back) / 2] };
	}
	{
		const w = B.prims.find(q => /EyeWhite/.test(q.name));
		let lo = 9;
		let hi = -9;
		for (let i = 0; i < w.n; i++) {
			lo = min(lo, w.pos[i * 3 + 1]);
			hi = max(hi, w.pos[i * 3 + 1]);
		}
		E.eyeH = (hi - lo) / 2;
	}
	info.set(B, E);
	return E;
}

// Broader, lower and rounder than a person's
const skull = (E, q = {}) => {
	const [, ey, ez] = E.eye;
	const k = E.k;
	return ([x, y, z]) => {
		const f = smooth(E.chin - 0.006, E.chin + 0.04 * k, y);
		if (!f) return [x, y, z];
		const a = min(1.1, abs(x) / 0.092);
		const t = smooth(ey + 0.012, ey + 0.135 * k, y);
		const b = exp(-(((y - ey + 0.012) / (0.07 * k)) ** 2));
		const back = smooth(ez - 0.02, ez - 0.09, z);
		return [
			x * (1 + (q.broad || 0) * b * f * lerp(0.35, 1, smooth(0.2, 0.8, a))),
			y - ((q.low || 0) * t + (q.dome || 0) * a * a * t) * f,
			(z => {
				const c = ez - 0.085;
				const u = (q.slope || 0) * smooth(ey + 0.014, ey + 0.105 * k, y) * f;
				return z > c ? c + (z - c) * (1 - u) : z;
			})(z),
		];
	};
};
// the pull: q describes one kind of muzzle
function muzzle(E, q) {
	const [ex, ey, ez] = E.eye;
	const k = E.k;
	const my = E.mouth[0];
	const cy = E.chin;
	const top = ey + q.top * k;
	const tip = ey - q.tip * k;
	const eye = q.eye;
	const cs = cos(eye.tilt);
	const sn = sin(eye.tilt);
	const ny = lerp(ey, my, 0.52);
	return ([x, y, z]) => {
		const S = x < 0 ? -1 : 1;
		let a = abs(x);
		if (z < ez - 0.075) return [x, y, z];
		const front = smooth(ez - 0.046, ez - 0.004, z);
		const y0 = y;
		const a0 = a;
		// eyes move as whole patches: smaller, further out, tilted
		{
			const dx = a - ex;
			const dy = y - ey;
			const w = exp(-((dx / 0.029) ** 4) - (dy / 0.027) ** 4) * smooth(ez - 0.045, ez - 0.015, z);
			const rx = (dx * cs - dy * sn) * eye.s;
			const ry = (dx * sn + dy * cs) * eye.s * (eye.h ?? 1);
			a += (rx - dx + eye.out) * w;
			y += (ry - dy + eye.up) * w;
			z -= (eye.in || 0) * w;
		}
		// the human nose goes, then the front of the face comes forward
		z -= (q.plain ? 0 : 0.0105) * exp(-((a0 / 0.011) ** 2) - ((y0 - ny) / 0.013) ** 2) * front;
		const t = clamp((top - y0) / (top - tip));
		const jaw = smooth(my + 0.001, cy + 0.003, y0);
		const h = y0 > tip ? t ** q.dip : lerp(1, q.jaw, jaw);
		const wy =
			lerp(q.bridge, q.wide, smooth(0, 1, clamp((top - y0) / (top - my - 0.008)))) * lerp(1, q.chin, jaw);
		const r = a0 / wy;
		const side = 1 - smooth(0.62, 1.42, r);
		z += (q.len * k * h * side - q.round * min(r, 1.2) ** 2 * smooth(0.3, 1, t) * side) * front;
		a *= 1 + (q.flare || 0) * h * side * front;
		const m = exp(-(((y0 - my) / 0.014) ** 4)) * (1 - smooth(E.slit * 1.1, E.slit * 2.6, a0)) * front;
		a *= 1 + (q.mouth * (0.0122 / E.slit) - 1) * m;
		y += (q.lip || 0) * k * m * (a / 0.03) ** 2;
		// skull: wider cheeks, a fuller jaw, a brow ridge
		const body = 1 - side * h;
		a *=
			1 +
			q.cheek * exp(-(((y0 - (ey - 0.034 * k)) / 0.034) ** 2)) * smooth(0.03, 0.06, a0) * body +
			(q.jowl || 0) * jaw * smooth(0.012, 0.04, a0) * smooth(ez - 0.075, ez - 0.02, z) * body;
		z +=
			(q.brow || 0) *
			exp(-(((y0 - ey - 0.021 * k + a0 * 0.1) / 0.0105) ** 2)) *
			smooth(0.064, 0.04, a0) *
			front;
		y -= (q.deep || 0) * k * jaw * smooth(ez - 0.07, ez - 0.03, z);
		return [S * a, y, z];
	};
}

// finer face mesh, so the pull stays round
const fine = new WeakMap();
function split(p) {
	let o = fine.get(p.idx);
	if (o) return o;
	const n0 = p.n;
	const I = p.idx;
	const mid = new Map();
	const pairs = [];
	const out = [];
	const M = (a, b) => {
		const k = a < b ? a * 65536 + b : b * 65536 + a;
		let q = mid.get(k);
		if (q === undefined) {
			q = n0 + pairs.length;
			pairs.push([a, b]);
			mid.set(k, q);
		}
		return q;
	};
	for (let i = 0; i < I.length; i += 3) {
		const [a, b, c] = [I[i], I[i + 1], I[i + 2]];
		const x = M(a, b);
		const y = M(b, c);
		const z = M(c, a);
		out.push(a, x, z, x, b, y, z, y, c, x, y, z);
	}
	const n = n0 + pairs.length;
	const grow = (A, s, mix = 1) => {
		const O = new A.constructor(n * s);
		O.set(A.subarray ? A.subarray(0, n0 * s) : A);
		pairs.forEach(([a, b], i) => {
			for (let c = 0; c < s; c++)
				O[(n0 + i) * s + c] = mix ? (A[a * s + c] + A[b * s + c]) / 2 : A[a * s + c];
		});
		return O;
	};
	o = {
		n,
		idx: out,
		pos: grow(p.pos, 3),
		nor: grow(p.nor, 3),
		uv: grow(p.uv, 2),
		si: grow(p.si, 4, 0),
		sw: grow(p.sw, 4, 0),
		morphs: p.morphs.map(d => grow(d, 3)),
	};
	fine.set(p.idx, o);
	return o;
}
// Even, welded surface directions; untouched parts keep the ones they had
function directions(p, P0) {
	const n = p.n;
	const P = p.pos;
	const I = p.idx;
	const at = new Map();
	const w = new Int32Array(n);
	let m = 0;
	for (let i = 0; i < n; i++) {
		const k =
			Math.round(P0[i * 3] * 2e4) +
			',' +
			Math.round(P0[i * 3 + 1] * 2e4) +
			',' +
			Math.round(P0[i * 3 + 2] * 2e4);
		let q = at.get(k);
		if (q === undefined) at.set(k, (q = m++));
		w[i] = q;
	}
	const N = new Float32Array(m * 3);
	const sum = X => {
		N.fill(0);
		for (let i = 0; i < I.length; i += 3) {
			const a = I[i] * 3;
			const b = I[i + 1] * 3;
			const c = I[i + 2] * 3;
			const ux = X[b] - X[a];
			const uy = X[b + 1] - X[a + 1];
			const uz = X[b + 2] - X[a + 2];
			const vx = X[c] - X[a];
			const vy = X[c + 1] - X[a + 1];
			const vz = X[c + 2] - X[a + 2];
			const x = uy * vz - uz * vy;
			const y = uz * vx - ux * vz;
			const z = ux * vy - uy * vx;
			for (const v of [I[i], I[i + 1], I[i + 2]]) {
				const j = w[v] * 3;
				N[j] += x;
				N[j + 1] += y;
				N[j + 2] += z;
			}
		}
	};
	sum(P);
	const out = p.nor.slice();
	for (let i = 0; i < n; i++) {
		const j = w[i] * 3;
		const l = hypot(N[j], N[j + 1], N[j + 2]) || 1;
		const d = hypot(P[i * 3] - P0[i * 3], P[i * 3 + 1] - P0[i * 3 + 1], P[i * 3 + 2] - P0[i * 3 + 2]);
		const k = smooth(0, 0.002, d);
		let x = 0;
		let y = 0;
		let z = 0;
		x = lerp(p.nor[i * 3], N[j] / l, k);
		y = lerp(p.nor[i * 3 + 1], N[j + 1] / l, k);
		z = lerp(p.nor[i * 3 + 2], N[j + 2] / l, k);
		const q = hypot(x, y, z) || 1;
		out[i * 3] = x / q;
		out[i * 3 + 1] = y / q;
		out[i * 3 + 2] = z / q;
	}
	return out;
}
const done = new Map(); // finished faces, kept for the last few settings
// The back and top of the head belong to the body mesh; they follow the same skull
function scalp(list, E, fn) {
	for (const p of list) {
		if (p.key !== 'body' || !/Body.*_SKIN/.test(p.name)) continue;
		const P0 = p.pos.slice();
		for (let i = 0; i < p.n; i++) {
			const a = i * 3;
			if (P0[a + 1] < E.chin - 0.01 || abs(P0[a]) > 0.13) continue;
			const q = fn([P0[a], P0[a + 1], P0[a + 2]]);
			p.pos[a] = q[0];
			p.pos[a + 1] = q[1];
			p.pos[a + 2] = q[2];
		}
		p.nor = directions(p, P0);
	}
}
function pull(list, B, fn, key, fix) {
	for (const p of list) {
		if (p.key !== 'body' || !FACE.test(p.name)) continue;
		const id = key + '|' + p.name + p.n;
		let o = done.get(id);
		if (!o) {
			const s = p.n > 300 ? split(p) : p;
			const n = s.n;
			const P0 = s.pos;
			const pos = new Float32Array(n * 3);
			for (let i = 0; i < n; i++) pos.set(fn([P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]]), i * 3);
			const morphs = s.morphs.map((d, m) => {
				const u = new Float32Array(n * 3);
				const own = fn.morph?.(B.names[m] || '', p.name);
				if (own === 0) return u;
				for (let i = 0; i < n; i++) {
					const a = i * 3;
					if (own?.all) {
						const q = own([P0[a], P0[a + 1], P0[a + 2]], [pos[a], pos[a + 1], pos[a + 2]]);
						if (q) {
							u[a] = q[0] - pos[a];
							u[a + 1] = q[1] - pos[a + 1];
							u[a + 2] = q[2] - pos[a + 2];
						}
						continue;
					}
					if (!d[a] && !d[a + 1] && !d[a + 2]) continue;
					let q = fn([P0[a] + d[a], P0[a + 1] + d[a + 1], P0[a + 2] + d[a + 2]]);
					if (own) q = own(q, [pos[a], pos[a + 1], pos[a + 2]], [P0[a], P0[a + 1], P0[a + 2]]);
					u[a] = q[0] - pos[a];
					u[a + 1] = q[1] - pos[a + 1];
					u[a + 2] = q[2] - pos[a + 2];
				}
				return u;
			});
			o = { n, idx: s.idx, pos, uv: s.uv, si: s.si, sw: s.sw, morphs, nor: s.nor };
			if (/_SKIN/.test(p.name)) {
				o.nor = directions(o, P0);
				if (fix)
					for (let i = 0; i < n; i++) {
						const a = i * 3;
						o.nor.set(fix([pos[a], pos[a + 1], pos[a + 2]], [o.nor[a], o.nor[a + 1], o.nor[a + 2]]), a);
					}
			}
			if (done.size > 60) done.delete(done.keys().next().value);
			done.set(id, o);
		}
		Object.assign(p, o, {
			pos: o.pos.slice(),
			nor: o.nor.slice(),
			idx: o.idx,
			si: o.si.slice(),
			form: key.replace(/\{.*$/, ''),
		});
	}
}

const nows = new WeakMap();
function headNow(B, list = ctx.list) {
	const E = headE(B);
	const face =
		(list || []).find(p => p.key === 'body' && /Face_00_SKIN/.test(p.name) && p.n > 400) ||
		B.prims.find(p => /Face_00_SKIN/.test(p.name) && p.n > 400);
	const P = face.pos;
	let o = nows.get(P);
	if (o) {
		o.snout = ctx.snout || null;
		return o;
	}
	const S = 0.008;
	const bins = new Map();
	const I = face.idx;
	const at = (i, c) => P[i * 3 + c];
	for (let i = 0; i < I.length; i += 3) {
		const t = [I[i], I[i + 1], I[i + 2]];
		const x = t.map(v => at(v, 0));
		const y = t.map(v => at(v, 1));
		for (let a = Math.floor(min(...x) / S); a <= Math.floor(max(...x) / S); a++)
			for (let b = Math.floor(min(...y) / S); b <= Math.floor(max(...y) / S); b++) {
				const k = a * 4096 + b;
				(bins.get(k) || bins.set(k, []).get(k)).push(t);
			}
	}
	const z = (x, y) => {
		let r = -9;
		for (const [a, b, c] of bins.get(Math.floor(x / S) * 4096 + Math.floor(y / S)) || []) {
			const ax = at(a, 0);
			const ay = at(a, 1);
			const bx = at(b, 0);
			const by = at(b, 1);
			const cx = at(c, 0);
			const cy = at(c, 1);
			const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
			if (abs(d) < 1e-13) continue;
			const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
			const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
			if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
			r = max(r, u * at(a, 2) + v * at(b, 2) + (1 - u - v) * at(c, 2));
		}
		return r < -8 ? null : r;
	};
	const box = re => {
		const p = (list || B.prims).find(q => re.test(q.name)) || B.prims.find(q => re.test(q.name));
		const lo = [9, 9, 9];
		const hi = [-9, -9, -9];
		const m = [0, 0, 0];
		let n = 0;
		for (let i = 0; i < p.n; i++)
			if (p.pos[i * 3] > 0) {
				n++;
				for (let c = 0; c < 3; c++) {
					const v = p.pos[i * 3 + c];
					m[c] += v;
					lo[c] = min(lo[c], v);
					hi[c] = max(hi[c], v);
				}
			}
		return { m: m.map(v => v / n), lo, hi };
	};
	const ir = box(/Iris/);
	const wh = box(/EyeWhite/);
	const eye = ir.m;
	const src = B.prims.find(p => /Face_00_SKIN/.test(p.name) && p.n > 400);
	// points of the original face, found again where they ended up
	const near = (x, y) => {
		let b = 0;
		let d = 9;
		for (let i = 0; i < src.n; i++) {
			const q = hypot(src.pos[i * 3] - x, src.pos[i * 3 + 1] - y, (src.pos[i * 3 + 2] - E.zAt(x, y)) * 0.5);
			if (q < d) {
				d = q;
				b = i;
			}
		}
		return [0, at(b, 1), at(b, 2)];
	};
	const mouth = near(0, E.mouth[0]);
	const chin = near(0, E.chin + 0.002);
	let tip = mouth;
	for (let y = eye[1]; y > mouth[1] - 0.004; y -= 0.0015) {
		const q = z(0, y);
		if (q !== null && q > tip[2]) tip = [0, y, q];
	}
	const sk = (list || []).filter(p => p.key === 'body' && /_SKIN/.test(p.name) && p.n > 300);
	const cy = eye[1] + 0.04 * E.k;
	let top = -9;
	let back = 9;
	let fore = -9;
	let wide = 0;
	for (const p of sk.length ? sk : B.prims.filter(p => /_SKIN/.test(p.name)))
		for (let i = 0; i < p.n; i++) {
			const x = abs(p.pos[i * 3]);
			const y = p.pos[i * 3 + 1];
			const q = p.pos[i * 3 + 2];
			if (y < E.chin || x > 0.15) continue;
			if (x < 0.03) top = max(top, y);
			if (abs(y - cy) < 0.022) {
				if (x < 0.03) {
					back = min(back, q);
					fore = max(fore, q);
				}
				wide = max(wide, x);
			}
		}
	o = {
		form: face.form || '',
		z,
		eye,
		eyeW: (wh.hi[0] - wh.lo[0]) / 2,
		eyeH: (wh.hi[1] - wh.lo[1]) / 2,
		bridge: [0, eye[1], z(0, eye[1]) ?? eye[2]],
		tip,
		mouth,
		chin,
		skull: { c: [0, cy, (back + fore) / 2], r: [wide, top - cy, (fore - back) / 2] },
		F: E.F,
	};
	o.snout = ctx.snout || null;
	nows.set(P, o);
	return o;
}

// fur pieces
const bones = () => [H('C_Head'), H('C_Neck'), H('C_UpperChest')];
// One lock of fur: a flat leaf that swells, bends and ends in a point
const lock = (b, at, dir, out, len, w, o = {}) => {
	const d = V(...dir).normalize();
	const n = V(...out)
		.addScaledVector(d, -V(...out).dot(d))
		.normalize();
	const s = V().crossVectors(d, n);
	const A = V(...at);
	const th = o.th ?? 0.34;
	const bend = o.bend ?? 0.18;
	b.grid(
		(u, v) => {
			const t = v * 1.22 - 0.22;
			const q = TAU * u;
			const f =
				t < 0.3 ? lerp(o.root ?? 0.86, 1, smooth(-0.22, 0.3, t)) : (1 - ((t - 0.3) / 0.7) ** 1.55) ** 0.92;
			const c = cos(q);
			const z = sin(q);
			const ww = w * max(f, 0.004);
			const p = A.clone()
				.addScaledVector(d, len * t)
				.addScaledVector(n, len * bend * (t * t) + (o.lift || 0))
				.addScaledVector(s, ww * c + (o.sway || 0) * len * t * t)
				.addScaledVector(n, ww * th * z * (1 - 0.35 * c * c));
			return [p.x, p.y, p.z];
		},
		14,
		9,
		{ raw: 1, soft: 1, col: R(o.col ?? FUR) },
	);
};

const collarPoints = lo => {
	const L = [];
	for (const p of ctx.list || [])
		if (p.kind === 'cloth' && /^(top|outer|neck)$/.test(p.key))
			for (let i = 0; i < p.n * 3; i += 3)
				if (p.pos[i + 1] > lo) L.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]);
	return L;
};
const freeShare = (pts, cz, at, dir, L, w) => {
	const l = Math.hypot(...dir);
	for (const t of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92, 1]) {
		const x = at[0] + (dir[0] / l) * L * t;
		const y = at[1] + (dir[1] / l) * L * t;
		const z = at[2] + (dir[2] / l) * L * t - cz;
		const r = Math.hypot(x, z) || 1e-5;
		const r1 = r + 0.2 * L * t * t + w * 0.3;
		const dx = x / r;
		const dz = z / r;
		for (const p of pts) {
			if (Math.abs(p[1] - y) > 0.007) continue;
			const q = p[0] * dx + (p[2] - cz) * dz;
			if (q > r1 && q < r1 + 0.05 && Math.abs(p[0] * dz - (p[2] - cz) * dx) < 0.009) return t;
		}
	}
	return 1;
};
// Fur round the neck in overlapping rows, longest at the front
const ruff = (b, E, J, o) => {
	const worn = (ctx.list || []).some(p => /^(top|outer|neck)$/.test(p.key) && p.n);
	const coat = (ctx.list || []).some(p => p.key === 'outer' && p.n);
	if (worn)
		o = {
			...o,
			rows: Math.min(o.rows ?? 3, 2),
			len: (o.len ?? 0.046) * 0.62,
			r1: Math.min(o.r1 ?? 0.05, 0.056),
			fwd: Math.min(o.fwd || 0, 0.003),
			r0: lerp(o.r0 ?? 0.076, 0.054, 0.9),
			low: Math.min(o.low ?? 0.03, 0.012),
			bib: 0,
		};
	const n = J[H('C_Neck')];
	const k = E.k;
	const y1 = E.chin + (o.high ?? 0.004);
	const y0 = n[1] - (o.low ?? 0.03) * k;
	const cz = n[2] + 0.01;
	const fr = f => smooth(0.02, 0.55, f);
	const rad = (t, f) =>
		lerp(lerp(min(o.r1 ?? 0.05, 0.056), 0.05, t), lerp(o.r1 ?? 0.05, o.r0 ?? 0.076, t), fr(f)) * k; // slim at the nape, so collars and hoods sit over it
	const cloth = o.part === 'locks' ? collarPoints(y0 - 0.1) : [];
	if (o.part !== 'locks')
		b.grid(
			(u, v) => {
				const th = TAU * u;
				const t = 1 - v;
				const f = 0.5 + 0.5 * cos(th);
				const r = rad(t, f);
				return [
					sin(th) * r * 1.02,
					lerp(y1 + 0.012 * (1 - f), lerp(n[1] + 0.014 * k, y0, fr(f)), t) - (o.bib || 0) * 0.4 * f * t,
					cz + cos(th) * r * lerp(0.92, 1.0, f) + (o.fwd || 0) * f * (1 - t),
				];
			},
			40,
			10,
			{ raw: 1, soft: 1, col: R(FUR) },
		);
	if (o.part === 'ring') return;
	const rows = o.rows ?? 3;
	for (let j = rows - 1; j >= 0; j--) {
		const t = (j + 0.25) / rows;
		const m = (o.n ?? 11) + j;
		for (let i = 0; i < m; i++) {
			const th = ((i + (j % 2) * 0.5) / m) * TAU;
			const a = th > PI ? th - TAU : th;
			const side = coat ? smooth(0.98, 0.55, abs(a)) : 1;
			const f = 0.5 + 0.5 * cos(th);
			const r = rad(t, f) * 0.97;
			const L =
				(o.len ?? 0.046) * k * lerp(0.36, 1.28, fr(f)) * (j === rows - 1 ? 1.12 : 1) * lerp(0.55, 1, side);
			const y = lerp(y1 + 0.012 * (1 - f), lerp(n[1] + 0.014 * k, y0, fr(f)), t) - (o.bib || 0) * 0.4 * f * t;
			if (side <= 0.02) continue;
			const at = [sin(th) * r, y, cz + cos(th) * r * lerp(0.92, 1, f) + (o.fwd || 0) * f * (1 - t)];
			const dir = [sin(th) * 0.42 * fr(f), -1, cos(th) * 0.36 * fr(f)];
			const w = ((TAU * r) / m) * 0.74;
			const free = cloth.length ? freeShare(cloth, cz, at, dir, L, w) : 1;
			if (free < 0.3) continue;
			lock(b, at, dir, [sin(th), 0.15, cos(th)], L * free, w, {
				bend: 0.2,
				th: 0.4,
				sway: 0.1 * Math.sign(sin(a * 3 + j)),
			});
		}
	}
};
const cheeks = (b, E, g, L) =>
	both(b, () => {
		for (const [y, z, len, w, dir, lift] of L) {
			const Y = E.eye[1] - y * E.k;
			const x = o => o;
			const base = [lerp(0.08, 0.058, smooth(0.012, 0.08, y)) * 1.0, Y, E.eye[2] - z];
			lock(b, base, dir, [1, 0.1, 0.35], len * E.k, w * E.k, { bend: 0.1, th: 0.42, lift: lift || 0 });
		}
	});
// Fur over the top of the head: clumps that start at the brow and sweep back to the nape
const crown = (b, E, sk, rows) => {
	const k = E.k;
	const C = E.ball.c;
	const [rx, ry, rz] = E.ball.r;
	for (const [deg, n, spread, len, w, lift = 0.012] of [...rows].reverse()) {
		const p = (deg * PI) / 180;
		for (let i = 0; i < n; i++) {
			const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
			const th = u * spread;
			const e = [sin(th), sin(p) * cos(th), cos(p) * cos(th)];
			const at = sk([C[0] + e[0] * rx, C[1] + e[1] * ry, C[2] + e[2] * rz]);
			const N = V(e[0] / rx, e[1] / ry, e[2] / rz).normalize();
			const back = V(sin(th) * 0.42, cos(p) * cos(th) * 0.9 + (p < 1.2 ? 0.15 : 0), -sin(p)).normalize();
			const l = len * k * (1 - 0.16 * abs(u));
			const L = (l * l) / 0.21;
			lock(
				b,
				at.map((v, c) => v - N.getComponent(c) * w * 0.74),
				back.toArray(),
				N.toArray(),
				l,
				w * k,
				{ bend: (lift + w * 0.74 - L) / l, th: 0.44, sway: u * 0.16, root: 0.3 },
			);
		}
	}
};
// Nose: a rounded wedge set on the end of the muzzle
const nose = (b, E, g, y, w, h, d, o = {}) => {
	if (g.hide?.nose) return;
	const Y = E.eye[1] - y * E.k;
	const p = g([0, Y, E.zAt(0, Y)]);
	b.in(
		new THREE.Matrix4()
			.makeTranslation(0, p[1], p[2] - d * (o.sink ?? 0.62))
			.multiply(new THREE.Matrix4().makeRotationX(o.tilt ?? -0.16)),
		() =>
			b.blob([0, 0, 0], [w, h, d], {
				nu: 26,
				nv: 18,
				soft: 1,
				e: 0.86,
				f: (x, y2, z) => {
					const t = y2 / h;
					const low = smooth(0.25, -1, t);
					return [
						x * lerp(1, 0.42, low) * (1 + 0.06 * t),
						y2 - (o.heart ?? 0.1) * h * exp(-((x / w / 0.3) ** 2)) * smooth(0, 1, t),
						z * lerp(1, 0.82, low),
					];
				},
				col: R(0),
			}),
	);
};

const OPEN = {
	mth_a: 1,
	mth_o: 0.72,
	mth_e: 0.55,
	mth_surprised: 0.85,
	mth_joy: 0.62,
	mth_i: 0.22,
	mth_u: 0.28,
	mth_angry: 0.18,
	mth_fun: 0.1,
	all_joy: 0.62,
	all_surprised: 0.85,
	all_angry: 0.18,
};
const hinge = (p, B, at, angle) => {
	const zero = new Float32Array(p.n * 3);
	const turn = k => {
		const d = new Float32Array(p.n * 3);
		const a = angle * k;
		const c = cos(a);
		const n = sin(a);
		for (let i = 0; i < p.n; i++) {
			const y = p.pos[i * 3 + 1] - at[1];
			const z = p.pos[i * 3 + 2] - at[2];
			d[i * 3 + 1] = y * c - z * n - y;
			d[i * 3 + 2] = y * n + z * c - z;
		}
		return d;
	};
	p.morphs = B.names.map(n => {
		const k = OPEN[n.replace(/^.*Fcl_/, '').toLowerCase()];
		return k ? turn(k) : zero;
	});
	return p;
};
// One half of a beak
const beak = (b, q, low, col) =>
	b.grid(
		(u, v) => {
			const a = TAU * u;
			const t = v * 1.0;
			const tip = q.flat ? (1 - t ** 5) ** 0.5 * lerp(1, q.flat, smooth(0, 0.9, t)) : (1 - t ** 1.7) ** 0.85;
			const w = q.w * max(tip, 0.001) * (q.flat ? lerp(0.86, 1.05, sin(t * PI * 0.5)) : 1);
			const h =
				(low ? q.h * 0.52 : q.h) *
				max((1 - t ** (q.flat ? 3 : 1.6)) ** 0.8, 0.001) *
				(q.flat ? lerp(1, 0.55, smooth(0, 0.7, t)) : 1);
			const c = cos(a);
			const n = sin(a);
			const L = q.len * (low ? (q.under ?? 0.9) : 1);
			return [
				c * w * (1 - 0.1 * n * n),
				q.y +
					(q.up || 0) * t * t -
					(low ? 0 : (q.drop || 0) * smooth(0.45, 1, t) ** 1.6) +
					(low ? (n > 0 ? n * h * 0.1 : n * h) : n > 0 ? n * h : n * h * 0.12),
				q.z + L * t,
			];
		},
		26,
		18,
		{ raw: 1, soft: 1, col },
	);
// A lion's mane: big locks standing off the head all round the face
const mane = (b, E, sk, m) => {
	const [, ey, ez] = E.eye;
	const k = E.k;
	for (const [z, n, len, w, back] of [
		[-0.105, 15, 0.1, 0.034, 0.9],
		[-0.066, 15, 0.082, 0.031, 0.55],
	])
		for (let i = 0; i < n; i++) {
			const a = ((i + (z < -0.08 ? 0.5 : 0)) / n) * TAU;
			const x = sin(a);
			const y = cos(a);
			const low = y < 0 ? 1.12 : 1;
			lock(
				b,
				sk([x * 0.074, ey + 0.018 * k + y * 0.088 * k, ez + z]),
				[x, y * low - 0.1, -back],
				[x * 0.2, y * 0.2, 1],
				len * k * m * lerp(1, 1.16, smooth(0, -1, y)),
				w * k,
				{ bend: 0.1, th: 0.42 },
			);
		}
};
const nostrils = (b, E, g, y, x) => {
	if (g.hide?.nose) return;
	const Y = E.eye[1] - y * E.k;
	const p = g([x * 0.8, Y, E.zAt(x * 0.8, Y)]);
	both(b, () =>
		b.blob([x, p[1] + 0.001, p[2] - 0.0005], [0.0034, 0.002, 0.0022], { nu: 12, nv: 8, soft: 1, col: R(0) }),
	);
};
// A row of spines from the brow to the nape
const spines = (b, E, sk, n, len, w) => {
	const k = E.k;
	for (let i = 0; i < n; i++) {
		const p = (lerp(50, 172, i / (n - 1)) * PI) / 180;
		const m = sin(lerp(0.55, 2.5, i / (n - 1)));
		const at = sk([0, E.ball.c[1] + sin(p) * E.ball.r[1] * 0.97, E.ball.c[2] + cos(p) * E.ball.r[2] * 0.97]);
		lock(
			b,
			at,
			[0, sin(p) * 0.8 + 0.12, cos(p) * 0.8 - 0.62],
			[0, cos(p), sin(p)],
			len * k * m,
			w * k * (0.7 + 0.3 * m),
			{ bend: 0.1, th: 0.55, col: 2 },
		);
	}
};
export {
	FACE,
	V,
	FUR,
	info,
	headE,
	skull,
	muzzle,
	fine,
	split,
	directions,
	done,
	scalp,
	pull,
	nows,
	headNow,
	bones,
	lock,
	ruff,
	cheeks,
	crown,
	nose,
	OPEN,
	hinge,
	beak,
	mane,
	nostrils,
	spines,
};
