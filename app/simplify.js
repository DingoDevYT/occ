// Takes points out of a surface where nobody can see it: flat stretches of cloth that the page cuts finely for its own cloth movement
const { abs, sqrt, hypot, max, round } = Math;
// s: { P, N, I, si, sw, shapes, also }
export function simplify(s, tol = 0.0005) {
	const { P, N, sw, si, also = [] } = s;
	const n = P.length / 3;
	const T2 = tol * tol;
	let I = Uint32Array.from(s.I);

	const stay = new Uint8Array(n);
	const key = new Map();
	const use = new Uint8Array(n);
	const edge = new Map();
	for (const v of I) use[v] = 1;
	for (let v = 0; v < n; v++)
		if (use[v]) {
			const k = round(P[v * 3] * 5e4) + ',' + round(P[v * 3 + 1] * 5e4) + ',' + round(P[v * 3 + 2] * 5e4);
			const o = key.get(k);
			if (o === undefined) key.set(k, v);
			else stay[v] = stay[o] = 1;
		}
	for (let t = 0; t < I.length; t += 3)
		for (let e = 0; e < 3; e++) {
			const a = I[t + e];
			const b = I[t + ((e + 1) % 3)];
			const k = a < b ? a * n + b : b * n + a;
			edge.set(k, (edge.get(k) || 0) + 1);
		}
	for (const [k, c] of edge)
		if (c !== 2) {
			stay[k % n] = 1;
			stay[Math.floor(k / n)] = 1;
		}
	// Q: how far a place is from the planes a point started on
	const Q = new Float64Array(n * 10);
	const F = [0, 0, 0];
	const H = [0, 0, 0];
	const far = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
	const face = (a, b, c, o) => {
		const ux = P[b * 3] - P[a * 3];
		const uy = P[b * 3 + 1] - P[a * 3 + 1];
		const uz = P[b * 3 + 2] - P[a * 3 + 2];
		const vx = P[c * 3] - P[a * 3];
		const vy = P[c * 3 + 1] - P[a * 3 + 1];
		const vz = P[c * 3 + 2] - P[a * 3 + 2];
		o[0] = uy * vz - uz * vy;
		o[1] = uz * vx - ux * vz;
		o[2] = ux * vy - uy * vx;
		const l = sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]);
		if (l > 1e-16) {
			o[0] /= l;
			o[1] /= l;
			o[2] /= l;
		}
		return l;
	};
	for (let t = 0; t < I.length; t += 3) {
		if (!(face(I[t], I[t + 1], I[t + 2], F) > 1e-14)) continue;
		const [x, y, z] = F;
		const d = -(x * P[I[t] * 3] + y * P[I[t] * 3 + 1] + z * P[I[t] * 3 + 2]);
		const q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
		for (let e = 0; e < 3; e++) for (let k = 0; k < 10; k++) Q[I[t + e] * 10 + k] += q[k];
	}
	const off = (v, u) => {
		const o = v * 10;
		const x = P[u * 3];
		const y = P[u * 3 + 1];
		const z = P[u * 3 + 2];
		return (
			Q[o] * x * x +
			2 * Q[o + 1] * x * y +
			2 * Q[o + 2] * x * z +
			2 * Q[o + 3] * x +
			Q[o + 4] * y * y +
			2 * Q[o + 5] * y * z +
			2 * Q[o + 6] * y +
			Q[o + 7] * z * z +
			2 * Q[o + 8] * z +
			Q[o + 9]
		);
	};
	const shapes = (s.shapes || []).map(q => q.d).filter(d => d && d.some(x => x));
	const W = new Map();
	for (let round2 = 0; round2 < 14; round2++) {
		const head = new Int32Array(n + 1);
		const cand = [];
		for (const v of I) head[v + 1]++;
		for (let v = 0; v < n; v++) head[v + 1] += head[v];
		const at = head.slice();
		const list = new Uint32Array(I.length);
		for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) list[at[I[t + e]]++] = t;
		const around = v => {
			const r = new Set();
			for (let k = head[v]; k < head[v + 1]; k++)
				for (let e = 0; e < 3; e++) if (I[list[k] + e] !== v) r.add(I[list[k] + e]);
			return r;
		};
		for (let v = 0; v < n; v++) {
			if (stay[v] || head[v] === head[v + 1]) continue;
			const ring = around(v);
			if (ring.size < 3 || ring.size > 14) continue;
			// what the neighbours would give in its place: light, weights and face shapes must be nearly the same
			let sum = 0;
			const R = [];
			for (const u of ring) {
				const w = 1 / max(far(u, v), 1e-5);
				R.push([u, w]);
				sum += w;
			}
			let x = 0;
			let y = 0;
			let z = 0;
			for (const e of R) {
				e[1] /= sum;
				x += N[e[0] * 3] * e[1];
				y += N[e[0] * 3 + 1] * e[1];
				z += N[e[0] * 3 + 2] * e[1];
			}
			if (x * N[v * 3] + y * N[v * 3 + 1] + z * N[v * 3 + 2] < 0.985 * (hypot(x, y, z) || 1)) continue;
			W.clear();
			for (let e = 0; e < 4; e++) {
				const w = sw[v * 4 + e];
				if (w) W.set(si[v * 4 + e], (W.get(si[v * 4 + e]) || 0) + w);
				for (const [u, k] of R) {
					const q = sw[u * 4 + e];
					if (q) W.set(si[u * 4 + e], (W.get(si[u * 4 + e]) || 0) - q * k);
				}
			}
			let dw = 0;
			for (const q of W.values()) dw += abs(q);
			if (dw > 0.12) continue;
			if (
				also.some(({ a, n: m, tol: T }) => {
					for (let c = 0; c < m; c++) {
						let d = a[v * m + c];
						for (const [u, k] of R) d -= a[u * m + c] * k;
						if (abs(d) > T[c]) return true;
					}
					return false;
				})
			)
				continue;
			if (
				shapes.some(d => {
					let a = d[v * 3];
					let b = d[v * 3 + 1];
					let c = d[v * 3 + 2];
					for (const [u, k] of R) {
						a -= d[u * 3] * k;
						b -= d[u * 3 + 1] * k;
						c -= d[u * 3 + 2] * k;
					}
					return a * a + b * b + c * c > T2 * 0.25;
				})
			)
				continue;
			let best = s.calm?.[v] ? T2 / 25 : T2;
			let to = -1;
			for (const u of ring) {
				const d = max(0, off(v, u));
				if (d >= best || also.some(q => q.same && q.a[u * q.n] !== q.a[v * q.n])) continue;
				let good = true;
				let shared = 0;
				/* what remains may not flip nor become a needle */ for (
					let k = head[v];
					k < head[v + 1] && good;
					k++
				) {
					const t = list[k];
					const a = I[t];
					const b = I[t + 1];
					const c = I[t + 2];
					if (a === u || b === u || c === u) {
						shared++;
						continue;
					}
					face(a, b, c, F);
					const A = a === v ? u : a;
					const B = b === v ? u : b;
					const C = c === v ? u : c;
					const l = face(A, B, C, H);
					const e = max(far(A, B), far(A, C), far(B, C));
					if (F[0] * H[0] + F[1] * H[1] + F[2] * H[2] < 0.96 || l < e * e * 0.08 || e > 0.05) good = false;
				}
				if (good && shared === 2) {
					best = d;
					to = u;
				}
			}
			if (to >= 0) cand.push([best, v, to]);
		}
		cand.sort((a, b) => a[0] - b[0]);
		const lock = new Uint8Array(n);
		const go = new Int32Array(n).fill(-1);
		let k = 0;
		for (const [, v, u] of cand) {
			if (lock[v] || lock[u]) continue;
			const ring = around(v);
			let free = true;
			let twice = 0;
			for (const w of ring) if (lock[w]) free = false;
			if (!free) continue;
			const near = around(u);
			for (const w of ring) if (w !== u && near.has(w)) twice++;
			if (twice !== 2) continue;
			go[v] = u;
			lock[v] = 1;
			for (const w of ring) lock[w] = 1;
			for (let e = 0; e < 10; e++) Q[u * 10 + e] += Q[v * 10 + e];
			k++;
		}
		if (k < 8) break;
		const out = [];
		for (let t = 0; t < I.length; t += 3) {
			const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(v => (go[v] >= 0 ? go[v] : v));
			if (a !== b && b !== c && a !== c) out.push(a, b, c);
		}
		I = Uint32Array.from(out);
	}
	return I;
}
