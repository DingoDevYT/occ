// Lays every surface of a figure flat next to each other on one square picture, so all colours of a character fit in a single texture
const { abs, min, max, hypot, ceil, floor, sqrt, atan2, sin, cos } = Math;
const JOIN = 0.52;
const KEEP = 0.2;

// Cuts one surface into patches that can lie flat without folding over themselves
function patches(P, I) {
	const T = I.length / 3;
	const N = new Float32Array(T * 3);
	const A = new Float32Array(T);
	const key = new Map();
	const weld = new Int32Array(P.length / 3);
	for (let v = 0; v < weld.length; v++) {
		const k =
			Math.round(P[v * 3] * 2e4) +
			',' +
			Math.round(P[v * 3 + 1] * 2e4) +
			',' +
			Math.round(P[v * 3 + 2] * 2e4);
		let w = key.get(k);
		if (w === undefined) key.set(k, (w = key.size));
		weld[v] = w;
	}
	for (let t = 0; t < T; t++) {
		const a = I[t * 3] * 3;
		const b = I[t * 3 + 1] * 3;
		const c = I[t * 3 + 2] * 3;
		const ux = P[b] - P[a];
		const uy = P[b + 1] - P[a + 1];
		const uz = P[b + 2] - P[a + 2];
		const vx = P[c] - P[a];
		const vy = P[c + 1] - P[a + 1];
		const vz = P[c + 2] - P[a + 2];
		const x = uy * vz - uz * vy;
		const y = uz * vx - ux * vz;
		const z = ux * vy - uy * vx;
		const l = hypot(x, y, z);
		A[t] = l / 2;
		if (l > 1e-14) {
			N[t * 3] = x / l;
			N[t * 3 + 1] = y / l;
			N[t * 3 + 2] = z / l;
		}
	}
	const near = new Int32Array(T * 3).fill(-1);
	const edge = new Map();
	const n = key.size;
	for (let t = 0; t < T; t++)
		for (let e = 0; e < 3; e++) {
			const a = weld[I[t * 3 + e]];
			const b = weld[I[t * 3 + ((e + 1) % 3)]];
			const k = a < b ? a * n + b : b * n + a;
			const o = edge.get(k);
			if (o === undefined) edge.set(k, t * 3 + e);
			else if (o >= 0) {
				near[t * 3 + e] = floor(o / 3);
				near[o] = t;
				edge.set(k, -1);
			}
		}
	const of = new Int32Array(T).fill(-1);
	const out = [];
	const order = Uint32Array.from({ length: T }, (_, i) => i).sort((a, b) => A[b] - A[a]);
	const dot = (t, d) => N[t * 3] * d[0] + N[t * 3 + 1] * d[1] + N[t * 3 + 2] * d[2];
	const unit = d => {
		const l = hypot(...d) || 1;
		return d.map(v => v / l);
	};
	const grow = (seed, lim) => {
		const id = out.length;
		const l = [seed];
		const s = [N[seed * 3] * A[seed], N[seed * 3 + 1] * A[seed], N[seed * 3 + 2] * A[seed]];
		let d = unit(s);
		if (!A[seed]) d = [0, 0, 1];
		of[seed] = id;
		for (let i = 0; i < l.length; i++)
			for (let e = 0; e < 3; e++) {
				const q = near[l[i] * 3 + e];
				if (q < 0 || of[q] >= 0) continue;
				if (A[q] > 1e-13 && dot(q, d) < lim) continue;
				of[q] = id;
				l.push(q);
				for (let k = 0; k < 3; k++) s[k] += N[q * 3 + k] * A[q];
				if (l.length % 6 === 0) d = unit(s);
			}
		d = unit(s);
		const stay = [];
		for (const t of l)
			if ((t === seed && dot(t, d) > 0) || A[t] <= 1e-13 || dot(t, d) > KEEP) stay.push(t);
			else of[t] = -1;
		if (!stay.length) {
			of[seed] = id;
			stay.push(seed);
			d = unit([N[seed * 3], N[seed * 3 + 1], N[seed * 3 + 2]]);
		}
		out.push({ t: stay, n: d });
	};
	for (const t of order) if (of[t] < 0) grow(t, JOIN);
	for (let t = 0; t < T; t++) if (of[t] < 0) grow(t, JOIN);
	// crumbs join a neighbour when they can lie flat with it
	for (let round = 0; round < 2; round++)
		for (let i = 0; i < out.length; i++) {
			const p = out[i];
			if (!p || p.t.length > 6) continue;
			const to = new Map();
			for (const t of p.t)
				for (let e = 0; e < 3; e++) {
					const q = near[t * 3 + e];
					if (q >= 0 && of[q] !== i && out[of[q]]) to.set(of[q], (to.get(of[q]) || 0) + 1);
				}
			let best = -1;
			let b = 0;
			for (const [j, w] of to)
				if (w > b && p.t.every(t => A[t] <= 1e-13 || dot(t, out[j].n) > KEEP)) {
					b = w;
					best = j;
				}
			if (best < 0) continue;
			for (const t of p.t) {
				of[t] = best;
				out[best].t.push(t);
			}
			out[i] = null;
		}
	return out.filter(Boolean);
}

// Seen straight on, turned so that its long side lies along the picture
function flatten(P, I, p) {
	const [nx, ny, nz] = p.n;
	const up = abs(ny) > 0.9 ? [0, 0, 1] : [0, 1, 0];
	let x = [up[1] * nz - up[2] * ny, up[2] * nx - up[0] * nz, up[0] * ny - up[1] * nx];
	const l = hypot(...x);
	x = x.map(v => v / l);
	const y = [ny * x[2] - nz * x[1], nz * x[0] - nx * x[2], nx * x[1] - ny * x[0]];
	const ids = new Map();
	const q = [];
	for (const t of p.t)
		for (let e = 0; e < 3; e++) {
			const v = I[t * 3 + e];
			if (ids.has(v)) continue;
			ids.set(v, q.length / 2);
			const a = v * 3;
			q.push(
				P[a] * x[0] + P[a + 1] * x[1] + P[a + 2] * x[2],
				P[a] * y[0] + P[a + 1] * y[1] + P[a + 2] * y[2],
			);
		}
	let mx = 0;
	let my = 0;
	let sxx = 0;
	let syy = 0;
	let sxy = 0;
	const n = q.length / 2;
	for (let i = 0; i < n; i++) {
		mx += q[i * 2];
		my += q[i * 2 + 1];
	}
	mx /= n;
	my /= n;
	for (let i = 0; i < n; i++) {
		const a = q[i * 2] - mx;
		const b = q[i * 2 + 1] - my;
		sxx += a * a;
		syy += b * b;
		sxy += a * b;
	}
	const box = r => {
		const c = cos(r);
		const s = sin(r);
		let x0 = 9e9;
		let x1 = -9e9;
		let y0 = 9e9;
		let y1 = -9e9;
		for (let i = 0; i < n; i++) {
			const a = q[i * 2] * c + q[i * 2 + 1] * s;
			const b = q[i * 2 + 1] * c - q[i * 2] * s;
			if (a < x0) x0 = a;
			if (a > x1) x1 = a;
			if (b < y0) y0 = b;
			if (b > y1) y1 = b;
		}
		return [x1 - x0, y1 - y0, x0, y0];
	};
	const r0 = atan2(2 * sxy, sxx - syy) / 2;
	let best = null;
	let turn = 0;
	for (const r of [r0, 0, r0 + Math.PI / 4, Math.PI / 2, r0 - 0.2, r0 + 0.2]) {
		let k = box(r);
		let rr = r;
		if (k[1] > k[0]) {
			rr = r + Math.PI / 2;
			k = box(rr);
		}
		const a = (k[0] + 0.004) * (k[1] + 0.004);
		if (!best || a < best.a * 0.999) {
			best = { a, k };
			turn = rr;
		}
	}
	const c = cos(turn);
	const s = sin(turn);
	const uv = new Float32Array(n * 2);
	for (let i = 0; i < n; i++) {
		uv[i * 2] = q[i * 2] * c + q[i * 2 + 1] * s - best.k[2];
		uv[i * 2 + 1] = q[i * 2 + 1] * c - q[i * 2] * s - best.k[3];
	}
	return { ids, uv, w: best.k[0], h: best.k[1] };
}

function overlaps(I, p, f, res) {
	const W = ceil(f.w * res) + 2;
	const H = ceil(f.h * res) + 2;
	if (W * H > 4e6) return [];
	const own = new Int32Array(W * H).fill(-1);
	const out = [];
	for (const t of p.t) {
		const a = f.ids.get(I[t * 3]) * 2;
		const b = f.ids.get(I[t * 3 + 1]) * 2;
		const c = f.ids.get(I[t * 3 + 2]) * 2;
		const U = f.uv;
		const ax = U[a] * res + 1;
		const ay = U[a + 1] * res + 1;
		const bx = U[b] * res + 1;
		const by = U[b + 1] * res + 1;
		const cx = U[c] * res + 1;
		const cy = U[c + 1] * res + 1;
		const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
		if (ar < 0.02) continue;
		let hit = 0;
		let all = 0;
		const x0 = max(0, floor(min(ax, bx, cx)));
		const x1 = min(W - 1, ceil(max(ax, bx, cx)));
		const y0 = max(0, floor(min(ay, by, cy)));
		const y1 = min(H - 1, ceil(max(ay, by, cy)));
		const mine = [];
		for (let y = y0; y <= y1; y++)
			for (let x = x0; x <= x1; x++) {
				const px = x + 0.5;
				const py = y + 0.5;
				const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / ar;
				const v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / ar;
				const w = 1 - u - v;
				if (u < 0.06 || v < 0.06 || w < 0.06) continue;
				all++;
				const o = own[y * W + x];
				if (o >= 0) hit++;
				else mine.push(y * W + x);
			}
		if (hit > 1 || (hit && hit === all)) out.push(t);
		else for (const k of mine) own[k] = t;
	}
	return out;
}

function halves(I, p, f) {
	const need = (f.w + 0.006) * (f.h + 0.006);
	if (p.t.length < 8 || need < 0.0012) return null;
	let area = 0;
	const U = f.uv;
	const mid = p.t.map(t => {
		const [a, b, c] = [0, 1, 2].map(e => f.ids.get(I[t * 3 + e]) * 2);
		area += abs((U[b] - U[a]) * (U[c + 1] - U[a + 1]) - (U[c] - U[a]) * (U[b + 1] - U[a + 1])) / 2;
		return [
			min(U[a], U[b], U[c]),
			max(U[a], U[b], U[c]),
			min(U[a + 1], U[b + 1], U[c + 1]),
			max(U[a + 1], U[b + 1], U[c + 1]),
		];
	});
	if (area > need * 0.7) return null;
	let best = need * 0.9;
	let cut = null;
	for (const ax of [0, 1])
		for (let k = 1; k < 12; k++) {
			const at = ((ax ? f.h : f.w) * k) / 12;
			const B = [
				[9e9, -9e9, 9e9, -9e9],
				[9e9, -9e9, 9e9, -9e9],
			];
			const n = [0, 0];
			for (const m of mid) {
				const g = (m[ax * 2] + m[ax * 2 + 1]) / 2 < at ? 0 : 1;
				const b = B[g];
				n[g]++;
				if (m[0] < b[0]) b[0] = m[0];
				if (m[1] > b[1]) b[1] = m[1];
				if (m[2] < b[2]) b[2] = m[2];
				if (m[3] > b[3]) b[3] = m[3];
			}
			if (!n[0] || !n[1]) continue;
			const a = B.reduce((q, b) => q + (b[1] - b[0] + 0.006) * (b[3] - b[2] + 0.006), 0);
			if (a < best) {
				best = a;
				cut = [ax, at];
			}
		}
	if (!cut) return null;
	const L = [[], []];
	p.t.forEach((t, i) => {
		const m = mid[i];
		L[(m[cut[0] * 2] + m[cut[0] * 2 + 1]) / 2 < cut[1] ? 0 : 1].push(t);
	});
	return L.map(t => ({ t, n: p.n }));
}

export function unwrap(surfaces, size = 2048, pad = 2, top = 1100) {
	const all = [];
	surfaces.forEach((s, si) => {
		let todo = patches(s.P, s.I);
		for (let round = 0; todo.length && round < 12; round++) {
			const more = [];
			for (const p of todo) {
				const f = flatten(s.P, s.I, p);
				const two = round < 9 && halves(s.I, p, f);
				if (two) {
					more.push(...two);
					continue;
				}
				const bad = round < 10 ? overlaps(s.I, p, f, 500 * sqrt(s.d)) : [];
				if (bad.length && bad.length < p.t.length) {
					const B = new Set(bad);
					const keep = { t: p.t.filter(t => !B.has(t)), n: p.n };
					more.push({ t: bad, n: p.n });
					all.push({ si, p: keep, f: flatten(s.P, s.I, keep) });
				} else all.push({ si, p, f });
			}
			todo = more;
		}
	});
	// the largest scale at which everything still fits
	const place = S => {
		for (const c of all) {
			const k = S * surfaces[c.si].d;
			c.w = max(1, ceil(c.f.w * k)) + 2 * pad;
			c.h = max(1, ceil(c.f.h * k)) + 2 * pad;
			if (c.w > size || c.h > size) return false;
		}
		const L = all.slice().sort((a, b) => b.h - a.h || b.w - a.w);
		let sky = [[0, 0, size]];
		/* x, y, width */ for (const c of L) {
			let by = 9e9;
			let bi = -1;
			let bw = 9e9;
			for (let i = 0; i < sky.length; i++) {
				const x = sky[i][0];
				if (x + c.w > size) break;
				let y = 0;
				let w = c.w;
				let j = i;
				while (w > 0) {
					y = max(y, sky[j][1]);
					w -= sky[j][2];
					j++;
				}
				if (y + c.h > size) continue;
				if (y < by || (y === by && sky[i][2] < bw)) {
					by = y;
					bi = i;
					bw = sky[i][2];
				}
			}
			if (bi < 0) return false;
			c.x = sky[bi][0];
			c.y = by;
			const end = c.x + c.w;
			const nu = [[c.x, by + c.h, c.w]];
			let i = bi;
			while (i < sky.length && sky[i][0] < end) {
				const q = sky[i];
				const r = q[0] + q[2];
				if (r > end) nu.push([end, q[1], r - end]);
				i++;
			}
			sky.splice(bi, i - bi, ...nu);
			for (let k = max(0, bi - 1); k < sky.length - 1;)
				if (sky[k][1] === sky[k + 1][1]) {
					sky[k][2] += sky[k + 1][2];
					sky.splice(k + 1, 1);
				} else if (k > bi + 2) break;
				else k++;
		}
		return true;
	};
	let lo = 40;
	let hi = top;
	if (place(hi)) lo = hi;
	else {
		for (let i = 0; i < 9; i++) {
			const m = sqrt(lo * hi);
			if (place(m)) lo = m;
			else hi = m;
		}
		if (!place(lo)) throw new Error('the picture is too small for this figure');
	}
	const list = surfaces.map(() => ({ src: [], uv: [], idx: [], rects: [] }));
	for (const c of all) {
		const o = list[c.si];
		const s = surfaces[c.si];
		const k = lo * s.d;
		const at = o.src.length;
		const U = c.f.uv;
		for (const [v, i] of c.f.ids) {
			o.src.push(v);
			o.uv.push((c.x + pad + U[i * 2] * k) / size, 1 - (c.y + pad + U[i * 2 + 1] * k) / size);
		}
		for (const t of c.p.t) for (let e = 0; e < 3; e++) o.idx.push(at + c.f.ids.get(s.I[t * 3 + e]));
		o.rects.push([c.x, size - c.y - c.h, c.w, c.h]);
	}
	return {
		size,
		scale: lo,
		patches: all.length,
		list: list.map(o => ({
			src: Uint32Array.from(o.src),
			idx: Uint32Array.from(o.idx),
			uv: Float32Array.from(o.uv),
			rects: o.rects,
		})),
	};
}
