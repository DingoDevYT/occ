// Faces with features taken away, ready to be drawn on
import { frame } from './face.js';
const { abs, min, max, hypot, floor, round } = Math;
export const hides = h => !!h && !!(h.eyes || h.mouth || h.nose);
const EYES = /Iris|EyeWhite|Eyeline|Eyelash|Highlight|EyeExtra/;

const spots = (F, h) => {
	const my = F.ey > 1.5 ? 1.5359 : 1.3869;
	const k = (F.ey - F.chin) / 0.092;
	const L = [];
	if (h.eyes) L.push([F.ex, F.ey + 0.001, 0.0345, 0.0262 * k]);
	if (h.nose)
		L.push(
			h.mouth
				? [0, F.ey + (my - F.ey) * 0.58, 0.023, 0.026 * k]
				: [0, F.ey + (my - F.ey) * 0.54, 0.018, 0.018 * k],
		);
	if (h.mouth) L.push([0, my - 0.003 * k, 0.038, 0.0215 * k]);
	if (h.eyes && h.nose) L.push([0, F.ey + 0.006 * k, 0.03, 0.033 * k]);
	if (h.eyes && h.nose && h.mouth) L.push([0, F.ey - 0.028 * k, 0.062, 0.056 * k]);
	return L;
};
const cache = new WeakMap();
function solve(A, b) {
	const n = b.length;
	for (let i = 0; i < n; i++) {
		let p = i;
		for (let r = i + 1; r < n; r++) if (abs(A[r][i]) > abs(A[p][i])) p = r;
		[A[i], A[p]] = [A[p], A[i]];
		[b[i], b[p]] = [b[p], b[i]];
		const d = A[i][i] || 1e-12;
		for (let r = i + 1; r < n; r++) {
			const f = A[r][i] / d;
			if (!f) continue;
			for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
			b[r] -= f * b[i];
		}
	}
	for (let i = n - 1; i >= 0; i--) {
		for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
		b[i] /= A[i][i] || 1e-12;
	}
	return b;
}
function smooth(p, B, h) {
	const F = frame(B);
	const S = spots(F, h);
	const at = new Map();
	const w = [];
	const X = [];
	const rep = [];
	for (let i = 0; i < p.n; i++) {
		const q = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
		const k = q.map(v => round(v * 2e4)).join();
		let m = at.get(k);
		if (m === undefined) {
			at.set(k, (m = X.length));
			X.push(q);
			rep.push(i);
		}
		w.push(m);
	}
	const inside = (q, s, g = 1) => {
		const x = s[0] ? abs(q[0]) : q[0];
		return q[2] > F.ez - 0.045 && ((x - s[0]) / (s[2] * g)) ** 2 + ((q[1] - s[1]) / (s[3] * g)) ** 2 < 1;
	};
	const any = (q, g) => S.some(s => inside(q, s, g));
	// open edges inside those places: one loop per eye, one for the mouth
	const I = Array.from(p.idx);
	const dir = new Map();
	for (let i = 0; i < I.length; i += 3)
		for (let c = 0; c < 3; c++) {
			const a = w[I[i + c]];
			const b = w[I[i + ((c + 1) % 3)]];
			if (a !== b) dir.set(a * 65536 + b, 1);
		}
	const next = new Map();
	for (const k of dir.keys()) {
		const a = floor(k / 65536);
		const b = k % 65536;
		if (!dir.has(b * 65536 + a) && any(X[a], 1) && any(X[b], 1)) next.set(a, b);
	}
	const extra = [];
	const add = (q, from) => {
		X.push(q);
		const v = p.n + extra.length;
		extra.push(rep[from]);
		rep.push(v);
		w.push(X.length - 1);
		return X.length - 1;
	};
	while (next.size) {
		const s = next.keys().next().value;
		const L = [];
		let a = s;
		while (next.has(a)) {
			L.push(a);
			const b = next.get(a);
			next.delete(a);
			a = b;
		}
		if (L.length < 4 || a !== s) continue;
		const c = [0, 1, 2].map(k => L.reduce((t, n) => t + X[n][k], 0) / L.length);
		const rings = [0.66, 0.33].map(f =>
			L.map(n =>
				add(
					X[n].map((v, k) => c[k] + (v - c[k]) * f),
					n,
				),
			),
		);
		const mid = add(c, L[0]);
		let out = L;
		for (const R of rings) {
			for (let i = 0; i < L.length; i++) {
				const j = (i + 1) % L.length;
				I.push(rep[out[j]], rep[out[i]], rep[R[i]], rep[out[j]], rep[R[i]], rep[R[j]]);
			}
			out = R;
		}
		for (let i = 0; i < L.length; i++) I.push(rep[out[(i + 1) % L.length]], rep[out[i]], rep[mid]);
	}
	const m = X.length;
	const N = Array.from({ length: m }, () => new Set());
	for (let i = 0; i < I.length; i += 3)
		for (let c = 0; c < 3; c++) {
			const a = w[I[i + c]];
			const b = w[I[i + ((c + 1) % 3)]];
			if (a !== b) {
				N[a].add(b);
				N[b].add(a);
			}
		}
	const orig = X.map(q => q.slice());
	const isNew = n => rep[n] >= p.n;
	const free = [];
	for (let n = 0; n < m; n++) if (isNew(n) || any(orig[n], 1)) free.push(n);
	const loose = new Set(free);
	const nb = free.map(n => [...N[n]]);
	const relax = (V, t) => {
		for (let k = 0; k < t; k++)
			for (let i = 0; i < free.length; i++) {
				const L = nb[i];
				let s = 0;
				for (const u of L) s += V[u];
				V[free[i]] = s / L.length;
			}
		return V;
	};
	const x = relax(
		Float64Array.from(X, q => q[0]),
		500,
	);
	const y = relax(
		Float64Array.from(X, q => q[1]),
		500,
	);
	const z = Float64Array.from(X, q => q[2]);

	{
		const ny = F.ey + ((F.ey > 1.5 ? 1.5359 : 1.3869) - F.ey) * 0.56;
		const kk = (F.ey - F.chin) / 0.092;
		const feature = q =>
			((abs(q[0]) - F.ex) / 0.031) ** 2 + ((q[1] - F.ey - 0.001) / (0.024 * kk)) ** 2 < 1 ||
			(q[0] / 0.0165) ** 2 + ((q[1] - ny) / (0.021 * kk)) ** 2 < 1;
		const D = [];
		const W = [];
		for (let n = 0; n < m; n++) {
			if (isNew(n) || !any(orig[n], 1.45) || orig[n][2] < F.ez - 0.04 || p.nor[rep[n] * 3 + 2] < 0.42)
				continue;
			if (loose.has(n)) {
				if (feature(orig[n])) continue;
				D.push(n);
				W.push(0.12);
			} else {
				D.push(n);
				W.push(2e-3);
			}
		}
		const M = D.length;
		const G = 1 / 0.05;
		const phi = (a, b, c, d) => {
			const r = ((a - c) ** 2 + (b - d) ** 2) * G * G;
			return r < 1e-9 ? 0 : r * Math.log(r);
		};
		const A = Array.from({ length: M + 3 }, () => new Float64Array(M + 3));
		const b = new Float64Array(M + 3);
		const at2 = D.map(n => orig[n]);
		for (let i = 0; i < M; i++) {
			for (let j = 0; j < M; j++) A[i][j] = phi(at2[i][0], at2[i][1], at2[j][0], at2[j][1]);
			A[i][i] += W[i];
			const T = [1, at2[i][0] * G, (at2[i][1] - F.ey) * G];
			for (let c = 0; c < 3; c++) A[i][M + c] = A[M + c][i] = T[c];
			b[i] = at2[i][2];
		}
		const s = solve(A, b);
		const raw = new Float64Array(m);
		const f = (X2, Y2) => {
			let v = s[M] + s[M + 1] * X2 * G + s[M + 2] * (Y2 - F.ey) * G;
			for (let i = 0; i < M; i++) v += s[i] * phi(X2, Y2, at2[i][0], at2[i][1]);
			return v;
		};
		for (let n = 0; n < m; n++)
			if (!loose.has(n)) {
				let edge = false;
				for (const u of N[n])
					if (loose.has(u)) {
						edge = true;
						break;
					}
				raw[n] = edge ? z[n] - f(x[n], y[n]) : 0;
			}
		relax(raw, 300);
		for (const n of free) z[n] = f(x[n], y[n]) + raw[n];
	}
	// back to the mesh
	const n1 = p.n + extra.length;
	const grow = (A, s) => {
		const O = new A.constructor(n1 * s);
		O.set(A.length === p.n * s ? A : A.slice(0, p.n * s));
		extra.forEach((v, i) => {
			for (let c = 0; c < s; c++) O[(p.n + i) * s + c] = A[v * s + c];
		});
		return O;
	};
	const pos = grow(Float32Array.from(p.pos), 3);
	const nor = grow(Float32Array.from(p.nor), 3);
	for (let i = 0; i < n1; i++) {
		const n = w[i];
		if (loose.has(n)) {
			pos[i * 3] = x[n];
			pos[i * 3 + 1] = y[n];
			pos[i * 3 + 2] = z[n];
		}
	}
	const Q = new Float32Array(m * 3);
	for (let i = 0; i < I.length; i += 3) {
		const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
		const ux = pos[b] - pos[a];
		const uy = pos[b + 1] - pos[a + 1];
		const uz = pos[b + 2] - pos[a + 2];
		const vx = pos[c] - pos[a];
		const vy = pos[c + 1] - pos[a + 1];
		const vz = pos[c + 2] - pos[a + 2];
		const X2 = uy * vz - uz * vy;
		const Y2 = uz * vx - ux * vz;
		const Z2 = ux * vy - uy * vx;
		for (const v of [a, b, c]) {
			const n = w[v / 3] * 3;
			Q[n] += X2;
			Q[n + 1] += Y2;
			Q[n + 2] += Z2;
		}
	}
	for (let i = 0; i < n1; i++) {
		const n = w[i];
		if (!loose.has(n)) continue;
		const l = hypot(Q[n * 3], Q[n * 3 + 1], Q[n * 3 + 2]) || 1;
		for (let c = 0; c < 3; c++) nor[i * 3 + c] = Q[n * 3 + c] / l;
	}
	// expressions: eye and mouth shapes stop, the rest pass smoothly across
	const zero = new Float32Array(n1 * 3);
	const morphs = p.morphs.map((d, k) => {
		const name = B.names[k].replace(/^.*Fcl_/, '').toLowerCase();
		if ((h.eyes && /^eye_|eyeextra/.test(name)) || (h.mouth && /^(mth|ha)_/.test(name))) return zero;
		let live = false;
		for (let i = 0; i < d.length && !live; i++) live = d[i] !== 0;
		if (!live) return zero;
		const O = new Float32Array(n1 * 3);
		O.set(d);
		const V = [0, 1, 2].map(c => {
			const a = new Float64Array(m);
			for (let n = 0; n < m; n++) if (!loose.has(n)) a[n] = d[rep[n] * 3 + c];
			return relax(a, 160);
		});
		for (let i = 0; i < n1; i++) {
			const n = w[i];
			if (loose.has(n)) for (let c = 0; c < 3; c++) O[i * 3 + c] = V[c][n];
		}
		return O;
	});
	return { n: n1, idx: I, pos, nor, uv: grow(p.uv, 2), si: grow(p.si, 4), sw: grow(p.sw, 4), morphs };
}
// Gear entry: runs before anything else touches the face
export const plainGear = h => ({
	key: 'plain',
	make: (J, B, list) => {
		for (const p of list) {
			if (p.key !== 'body') continue;
			if ((h.eyes && EYES.test(p.name)) || (h.mouth && /FaceMouth/.test(p.name))) {
				p.idx = [];
				continue;
			}
			if (!/Face_00_SKIN/.test(p.name) || p.n < 400) continue;
			let m = cache.get(p.idx);
			if (!m) cache.set(p.idx, (m = {}));
			const k = [h.eyes, h.mouth, h.nose].map(v => (v ? 1 : 0)).join('');
			const o = (m[k] ||= smooth(p, B, h));
			Object.assign(p, o, { pos: o.pos.slice(), nor: o.nor.slice(), si: o.si.slice() });
		}
		return [];
	},
});

export const BARE =
	' { rt = mix(rt, vec3(1.), max(smoothstep(uEye.y + .010, uEye.y + .042, R.y), step(uKind, .5) * smoothstep(uEye.y - .078, uEye.y - .056, R.y))); }';
export const EARLESS =
	' { rt = mix(rt, vec3(1.), 1. - smoothstep(.046, .074, length(vec3(abs(R.x) - .078, R.y - uEye.y + .014, R.z - uEye.z + .086)))); }';
// Evens out the painted shading over the same places
export const PLAIN = (h, my) => {
	const f = v => v.toFixed(5);
	const e = (x, y, a, b) =>
		`rt = mix(rt, vec3(1.), 1. - smoothstep(.86, 1.12, length(vec2((${x}) / ${f(a)}, (R.y - (${y})) / ${f(b)}))));`;
	if (h.eyes && h.mouth) return ' rt = vec3(1.); ';
	return ` { ${h.eyes ? e('abs(R.x) - uEye.x', 'uEye.y + .001', 0.046, 0.036) : ''} ${h.nose ? e('R.x', `mix(uEye.y, ${f(my)}, .52)`, 0.026, h.mouth ? 0.034 : 0.021) : ''} ${h.mouth ? e('R.x', `${f(my)} - .004`, 0.046, 0.026) : ''} }`;
};
