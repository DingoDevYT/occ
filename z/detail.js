// What makes cloth look made
import { take, give } from './canvas.js';
import * as THREE from 'three';
import { H } from './avatar.js';
const { sin, cos, abs, min, max, hypot, round, PI, atan2 } = Math;
const TAU = PI * 2;
export const FABRICS = [
	['cotton', 'Cotton'],
	['denim', 'Denim'],
	['leather', 'Leather'],
	['vinyl', 'Glossy'],
	['satin', 'Satin'],
	['knit', 'Knitted'],
	['quilt', 'Quilted'],
	['metal', 'Metal'],
	['sheer', 'Sheer'],
];
export const LEVELS = [
	['plain', 'Plain'],
	['std', 'Standard'],
	['rich', 'Rich'],
];
export const TRIMS = [
	['none', 'None'],
	['piping', 'Piping'],
	['band', 'Band'],
	['double', 'Double line'],
	['zigzag', 'Zigzag'],
];
export const WEARS = [
	['clean', 'Clean'],
	['faded', 'Faded'],
	['torn', 'Torn edges'],
];
export const STUDS = [
	['snap', 'Press studs'],
	['button', 'Buttons'],
	['rivet', 'Rivets'],
	['dark', 'Dark studs'],
];
const ID = Object.fromEntries(FABRICS.map(([k], i) => [k, i]));
const at = (L, k) =>
	max(
		0,
		L.findIndex(q => q[0] === k),
	);

// 1. edges

export function edgesOf(ps, big = 1) {
	let total = 0;
	for (const p of ps) total += p.n;
	const out = new Float32Array(total * 3);
	const id = new Map();
	const node = new Int32Array(total);
	const X = [];
	const cloth = r => r === 0 || r === 3 || r === 7;
	let b0 = 0;
	for (const p of ps) {
		const P = p.rest || p.pos;
		for (let i = 0; i < p.n; i++) {
			const k = round(P[i * 3] * 4e3) + ',' + round(P[i * 3 + 1] * 4e3) + ',' + round(P[i * 3 + 2] * 4e3);
			let n = id.get(k);
			if (n === undefined) {
				id.set(k, (n = X.length));
				X.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
			}
			node[b0 + i] = n;
		}
		b0 += p.n;
	}
	const E = new Map();
	const N = new Map();
	const link = (a, b) => (N.get(a) || N.set(a, []).get(a)).push(b);
	b0 = 0;
	for (const p of ps) {
		const I = p.idx;
		for (let t = 0; t < I.length; t += 3) {
			const c = cloth(round(p.uv[I[t] * 2]));
			for (let e = 0; e < 3; e++) {
				const a = node[b0 + I[t + e]];
				const b = node[b0 + I[t + ((e + 1) % 3)]];
				if (a === b) continue;
				const k = min(a, b) * 262144 + max(a, b);
				E.set(k, (E.get(k) || 0) | (c ? 1 : 2));
				if (c) {
					link(a, b);
					link(b, a);
				}
			}
		}
		b0 += p.n;
	}

	const cuts = ps
		.filter(p => p.slitCut && p.slitTop !== undefined)
		.map(p => {
			const P = p.rest || p.pos;
			const B = new Map();
			for (let i = 0; i < p.n; i++) {
				const y = round(P[i * 3 + 1] * 50);
				const q = B.get(y) || B.set(y, [9, -9]).get(y);
				q[0] = min(q[0], P[i * 3 + 2]);
				q[1] = max(q[1], P[i * 3 + 2]);
			}
			return {
				at: p.slit,
				y: p.slitTop,
				end: p.src?.J?.J_Bip_C_Chest?.[1] ?? 9,
				/* never up at the neckline */ mid: y => {
					const q = B.get(round(y * 50));
					return q ? (q[0] + q[1]) / 2 : 0;
				},
			};
		});
	const closed = (a, b) =>
		cuts.some(c => {
			const A = X[a];
			const C = X[b];
			const y = (A[1] + C[1]) / 2;
			if (
				y < c.y + 0.004 ||
				y > c.end ||
				abs(A[1] - C[1]) < 0.7 * hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2])
			)
				return false;
			const t = Math.atan2((A[0] + C[0]) / 2, (A[2] + C[2]) / 2 - c.mid(y)) - c.at;
			return abs(Math.atan2(Math.sin(t), Math.cos(t))) < 0.34;
		}); // over the hip the line drifts away from its own direction
	const rim = new Map();
	for (const [k, v] of E)
		if (v === 3) {
			const a = Math.floor(k / 262144);
			const b = k % 262144;
			if (cuts.length && closed(a, b)) continue;
			(rim.get(a) || rim.set(a, []).get(a)).push(b);
			(rim.get(b) || rim.set(b, []).get(b)).push(a);
		}
	if (!rim.size) return out;
	const len = (a, b) => hypot(X[a][0] - X[b][0], X[a][1] - X[b][1], X[a][2] - X[b][2]);
	const S = new Map();
	const D = new Float32Array(X.length).fill(9);
	const src = new Int32Array(X.length).fill(-1);
	const upr = new Map();
	// place along each edge, walked from the back so the join is out of sight
	for (const a of [...rim.keys()].sort((p, q) => X[p][2] - X[q][2])) {
		if (S.has(a)) continue;
		const st = [[a, 0]];
		S.set(a, 0);
		while (st.length) {
			const [n, s] = st.pop();
			for (const m of rim.get(n))
				if (!S.has(m)) {
					const v = s + len(n, m);
					S.set(m, v);
					st.push([m, v]);
				}
		}
	}
	for (const [n, L] of rim) {
		let u = 0;
		let l = 0;
		for (const m of L) {
			u += abs(X[n][1] - X[m][1]);
			l += len(n, m);
		}
		upr.set(n, abs(X[n][0]) > 0.19 ? 0 : min(0.98, u / (l || 1)));
		D[n] = 0;
		src[n] = n;
	}
	let q = [...rim.keys()];
	while (q.length) {
		const nx = new Set();
		for (const n of q)
			for (const m of N.get(n) || []) {
				const s = src[n];
				const d = min(
					D[n] + len(n, m),
					hypot(X[m][0] - X[s][0], X[m][1] - X[s][1], X[m][2] - X[s][2]) * 1.02 + 1e-5,
				);
				if (d < D[m] - 1e-6 && d < 0.09) {
					D[m] = d;
					src[m] = s;
					nx.add(m);
				}
			}
		q = [...nx];
	}
	const place = new Map();
	const near = n => {
		let r = place.get(n);
		if (r) return r;
		const s = src[n];
		const p = X[n];
		r = [D[n], S.get(s) || 0];
		if (D[n] > 0) {
			const ring = new Set([s]);
			for (let k = 0; k < 2; k++) for (const a of [...ring]) for (const b of rim.get(a) || []) ring.add(b);
			for (const a of ring)
				for (const b of rim.get(a) || []) {
					if (b < a) continue;
					const A = X[a];
					const B = X[b];
					const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
					const l2 = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
					if (l2 < 1e-12) continue;
					const u = max(0, min(1, ((p[0] - A[0]) * e[0] + (p[1] - A[1]) * e[1] + (p[2] - A[2]) * e[2]) / l2));
					const d = hypot(p[0] - A[0] - e[0] * u, p[1] - A[1] - e[1] * u, p[2] - A[2] - e[2] * u);
					if (d < r[0]) {
						const sa = S.get(a) || 0;
						const sb = S.get(b) || 0;
						const l = Math.sqrt(l2);
						r = [d, abs(abs(sb - sa) - l) < l * 0.1 ? sa + (sb - sa) * u : sa + l * u];
					}
				}
		}
		place.set(n, r);
		return r;
	};
	b0 = 0;
	for (const p of ps) {
		for (let i = 0; i < p.n; i++) {
			if (!cloth(round(p.uv[i * 2]))) continue;
			const n = node[b0 + i];
			const a = (b0 + i) * 3;
			if (src[n] < 0) {
				out[a] = 0.2;
				out[a + 2] = 1;
				continue;
			}
			const q2 = near(n);
			out[a] = q2[0] / big;
			out[a + 1] = q2[1] / big;
			out[a + 2] = 1 + upr.get(src[n]);
		}
		b0 += p.n;
	}
	return out;
}

// 2. the painted plan
const S = 704;
const made = new Map();
const DASH = [0.007, 0.004];
// Three sheets, added up: 1 fold shade, fold light, seam. 2 thread, second tone, print. 3 metal
class Pen {
	constructor() {
		this.g = [0, 1, 2].map(() => {
			const c = take(S * 2);
			const g = c.getContext('2d', { willReadFrequently: true });
			g.fillStyle = '#000';
			g.fillRect(0, 0, S * 2, S * 2);
			g.globalCompositeOperation = 'lighter';
			return g;
		});
	}
	// fn draws in metres; map turns metres into 0..1 of a part, m is metres per part
	cell(i, map, m, fn) {
		this.map = map;
		this.m = m;
		for (const g of this.g) {
			g.save();
			g.translate((i % 2) * S, (i >> 1) * S);
			g.beginPath();
			g.rect(0, 0, S, S);
			g.clip();
		}
		fn();
		for (const g of this.g) g.restore();
	}
	p(q) {
		const v = this.map(q[0], q[1]);
		return [v[0] * S, v[1] * S];
	}
	w(v) {
		return (v / this.m) * S;
	}
	path(g, pts, close) {
		g.beginPath();
		pts.forEach((q, i) => {
			const v = this.p(q);
			i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1]);
		});
		if (close) g.closePath();
	}
	stroke(k, pts, w, c, dash) {
		const g = this.g[k];
		const B = this.bold || 1;
		g.strokeStyle = c;
		g.lineWidth = max(1.1, this.w(w * B));
		if (dash) dash = dash.map(v => v * B);
		g.lineCap = 'butt';
		g.lineJoin = 'round';
		g.setLineDash(dash ? dash.map(v => this.w(v)) : []);
		this.path(g, pts);
		g.stroke();
		g.setLineDash([]);
	}
	fill(k, pts, c, a = 1) {
		const g = this.g[k];
		g.globalAlpha = a;
		g.fillStyle = c;
		this.path(g, pts, 1);
		g.fill();
		g.globalAlpha = 1;
	}
	seam(pts, w = 0.002) {
		this.stroke(0, pts, w, '#0000ff');
	}
	stitch(pts, w = 0.0015) {
		this.stroke(1, pts, w, '#ff0000', DASH);
	}
	// a seam with its row of topstitching beside it
	top(pts, off = 0.0055) {
		this.seam(pts);
		this.stitch(side(pts, off));
	}
	twin(pts, off = 0.005) {
		this.seam(pts);
		this.stitch(side(pts, off));
		this.stitch(side(pts, off * 1.9));
	}
	shade(pts, a = 0.4) {
		this.fill(0, pts, '#ff0000', a);
	}
	tone(pts, a = 1) {
		this.fill(1, pts, '#00ff00', a);
	}
	print(pts, a = 1) {
		this.fill(1, pts, '#0000ff', a);
	}
	wipe(x, y, r) {
		for (const g of this.g) {
			g.globalCompositeOperation = 'source-over';
			const v = this.p([x, y]);
			g.fillStyle = '#000';
			g.beginPath();
			g.arc(v[0], v[1], this.w(r), 0, TAU);
			g.fill();
			g.globalCompositeOperation = 'lighter';
		}
	}
	disc(k, x, y, r, c) {
		const g = this.g[k];
		const v = this.p([x, y]);
		g.fillStyle = c;
		g.beginPath();
		g.arc(v[0], v[1], this.w(r), 0, TAU);
		g.fill();
	}
	ringAt(k, x, y, r, w, c) {
		const g = this.g[k];
		const v = this.p([x, y]);
		g.strokeStyle = c;
		g.lineWidth = this.w(w);
		g.beginPath();
		g.arc(v[0], v[1], this.w(r), 0, TAU);
		g.stroke();
	}
	stud(x, y, r = 0.0058) {
		const k = this.kind;
		r *= 1 + ((this.bold || 1) - 1) * 0.7;
		this.wipe(x, y, r * 1.45);
		this.ringAt(0, x, y, r * 1.15, r * 0.45, '#0000ff');
		if (k !== 'button') this.disc(2, x, y, r, '#ff0000');
		if (k === 'button') {
			this.disc(1, x, y, r, '#00ff00');
			for (const [a, b] of [
				[-1, -1],
				[1, -1],
				[-1, 1],
				[1, 1],
			])
				this.disc(0, x + a * r * 0.3, y + b * r * 0.3, r * 0.16, '#0000ff');
		} else if (k === 'dark') {
			this.disc(0, x, y, r, '#0000c0');
		} else {
			this.disc(0, x - r * 0.25, y + r * 0.28, r * 0.42, '#00ff00');
			if (k === 'snap') this.ringAt(0, x, y, r * 0.55, r * 0.22, '#0000a0');
		}
	}
	eyelet(x, y, r = 0.0062) {
		r *= 1 + ((this.bold || 1) - 1) * 0.7;
		this.wipe(x, y, r * 1.35);
		this.ringAt(2, x, y, r, r * 0.62, '#ff0000');
		this.disc(0, x, y, r * 0.62, '#0000ff');
	}
	// a closed zip with tape, teeth and pull
	zip(a, b) {
		const d = [b[0] - a[0], b[1] - a[1]];
		const l = hypot(...d);
		const u = [d[0] / l, d[1] / l];
		const n = [-u[1], u[0]];
		const q = (t, s) => [a[0] + u[0] * t + n[0] * s, a[1] + u[1] * t + n[1] * s];
		const w = 0.0068;
		this.tone([q(0, -w), q(l, -w), q(l, w), q(0, w)]);
		this.stitch([q(0, -w - 0.002), q(l, -w - 0.002)]);
		this.stitch([q(0, w + 0.002), q(l, w + 0.002)]);
		this.stroke(2, [q(0, 0), q(l, 0)], 0.0036, '#ff0000', [0.0022, 0.0014]);
		this.fill(2, [q(0, -0.004), q(0.01, -0.004), q(0.01, 0.004), q(0, 0.004)], '#ff0000');
		this.fill(2, [q(0.01, -0.0018), q(0.03, -0.0026), q(0.03, 0.0026), q(0.01, 0.0018)], '#ff0000');
	}
	// one fold: a tapered dark shape with one crisp side and a thin lit lip along it
	fold(a, b, w, bow = 0.18) {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const l = hypot(dx, dy) || 1e-6;
		const nx = -dy / l;
		const ny = dx / l;
		const mid = t => {
			const k = sin(PI * t) * bow * l * 0.35;
			return [a[0] + dx * t + nx * k, a[1] + dy * t + ny * k];
		};
		const edge = k => {
			const p = [];
			for (let i = 0; i <= 14; i++) {
				const t = i / 14;
				const q = mid(t);
				const r = w * sin(PI * t ** 0.62) ** 0.85 * k;
				p.push([q[0] + nx * r, q[1] + ny * r]);
			}
			return p;
		};
		this.fill(0, [...edge(0), ...edge(1).reverse()], '#ff0000');
		this.fill(0, [...edge(-0.42), ...edge(0).reverse()], '#00ff00');
	}
	// small prints from plain shapes. s: half size
	mark(k, x, y, s) {
		s *= 1 + ((this.bold || 1) - 1) * 0.8;
		const R = (x0, y0, x1, y1, sk = 0) =>
			this.print([
				[x + x0 * s + sk * s, y + y1 * s],
				[x + x1 * s + sk * s, y + y1 * s],
				[x + x1 * s, y + y0 * s],
				[x + x0 * s, y + y0 * s],
			]);
		if (k === 'bars') {
			R(-1, -0.7, -0.45, 0.7, 0.35);
			R(-0.2, -0.7, 0.15, 0.7, 0.35);
			R(0.4, -0.7, 0.6, 0.7, 0.35);
		}
		if (k === 'chev')
			for (const o of [-0.55, 0, 0.55])
				this.print([
					[x - s, y + (o + 0.1) * s],
					[x, y + (o - 0.45) * s],
					[x + s, y + (o + 0.1) * s],
					[x + s, y + (o - 0.16) * s],
					[x, y + (o - 0.71) * s],
					[x - s, y + (o - 0.16) * s],
				]);
		if (k === 'steps') {
			R(-1, -0.8, -0.45, -0.25);
			R(-0.28, -0.8, 0.27, 0.2);
			R(0.44, -0.8, 1, 0.65);
			this.disc(1, x - s * 0.72, y + s * 0.35, s * 0.24, '#0000ff');
		}
		if (k === 'tri') {
			this.print([
				[x - s, y - 0.7 * s],
				[x + s, y - 0.7 * s],
				[x, y + s],
			]);
			this.wipe(x, y - 0.1 * s, s * 0.28);
		}
		if (k === 'plus') {
			R(-0.9, -0.24, 0.9, 0.24);
			R(-0.24, -0.9, 0.24, -0.24);
			R(-0.24, 0.24, 0.24, 0.9);
		}
		if (k === 'code') {
			const L = [0.2, 0.1, 0.1, 0.3, 0.1, 0.2, 0.1, 0.1, 0.3, 0.1];
			let u = -1;
			L.forEach((v, i) => {
				if (i % 2 === 0) R(u, -0.35, u + v, 0.55);
				u += v + 0.06;
			});
			R(-1, -0.75, 0.5, -0.52);
		}
		if (k === 'warn')
			for (let i = -3; i <= 3; i++)
				this.print([
					[x + (i * 0.5 - 0.1) * s, y - 0.3 * s],
					[x + (i * 0.5 + 0.15) * s, y - 0.3 * s],
					[x + (i * 0.5 + 0.45) * s, y + 0.3 * s],
					[x + (i * 0.5 + 0.2) * s, y + 0.3 * s],
				]);
		if (k === 'hex') {
			this.stroke(
				1,
				Array.from({ length: 7 }, (_, i) => [x + sin((i / 6) * TAU) * s, y + cos((i / 6) * TAU) * s]),
				s * 0.28,
				'#0000ff',
			);
			this.disc(1, x, y, s * 0.32, '#0000ff');
		}
	}
	num(t, x, y, h) {
		const g = this.g[1];
		const v = this.p([x, y]);
		g.fillStyle = '#0000ff';
		g.font = `italic 900 ${this.w(h)}px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.fillText(t, v[0], v[1]);
	}
	// a pocket: patch, flap or welt, x and y at the middle of its opening
	pocket(k, x, y, w, h, o = {}) {
		const P = (a, b) => [x + a * w, y - b * h];
		if (k === 'welt') {
			const t = o.tilt || 0;
			const q = [
				[x - w, y - t],
				[x + w, y + t],
				[x + w, y + t - h],
				[x - w, y - t - h],
			];
			this.tone(q);
			this.seam([...q, q[0]]);
			this.stitch([
				[q[3][0] - 0.003, q[3][1] - 0.004],
				[q[2][0] + 0.003, q[2][1] - 0.004],
			]);
			return;
		}
		const body = [
			P(-1, 0),
			P(-1, 0.82),
			P(o.point ? 0 : -0.8, 1),
			P(o.point ? 0 : 0.8, 1),
			P(1, 0.82),
			P(1, 0),
		];
		if (!o.flapOnly) {
			this.seam([...body, body[0]]);
			this.stitch(body.map(([a, b]) => [x + (a - x) * 0.88, y - h * 0.5 + (b - y + h * 0.5) * 0.9]));
		}
		if (k === 'flap') {
			const f = o.fh ?? 0.34;
			const F = [
				P(-1.06, -0.02),
				P(1.06, -0.02),
				P(1.06, f * 0.8),
				P(0, f * (o.point ? 1.25 : 0.95)),
				P(-1.06, f * 0.8),
			];
			this.tone(F, 0.85);
			this.seam([...F, F[0]]);
			this.stitch([P(-0.95, f * 0.66), P(0, f * (o.point ? 1.04 : 0.78)), P(0.95, f * 0.66)]);
			if (o.stud !== 0) this.stud(x, y - h * f * 0.62, 0.0052);
		}
	}
}
const side = (P, off) =>
	P.map((q, i) => {
		const a = P[max(0, i - 1)];
		const b = P[min(P.length - 1, i + 1)];
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const l = hypot(dx, dy) || 1;
		return [q[0] - (dy / l) * off, q[1] + (dx / l) * off];
	});
const curve = (a, b, c, n = 12) =>
	Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n;
		const u = 1 - t;
		return [a[0] * u * u + 2 * b[0] * u * t + c[0] * t * t, a[1] * u * u + 2 * b[1] * u * t + c[1] * t * t];
	});

// What each kind of garment gets
const OUT = {
	bomber: 'zip pock',
	varsity: 'btn pock',
	track: 'zip pock',
	hooded: 'zip pock',
	puffer: 'zip pock',
	puffvest: 'zip pock',
	vest: 'zip pock',
	denim: 'btn',
	blazer: 'btn',
	waistcoat: 'btn',
	double: 'btn',
	dbvest: 'btn',
	military: 'btn',
	officer: 'btn',
	coat: 'btn',
	trench: 'btn',
	lab: 'btn pock',
	cardigan: 'btn',
};
const PLAN = {
	// shirts
	tee: {
		R: (p, K) => p.mark(K.mk, 0.55, 0.17, 0.013),
		f: (p, K) => {
			if (K.u) p.pocket('patch', K.x * 0.5, K.y(0.3), 0.024, 0.055);
		},
		b: (p, K) => {
			p.seam([
				[-0.045, K.nk - 0.02],
				[0, K.nk - 0.028],
				[0.045, K.nk - 0.02],
			]);
			p.tone([
				[-0.012, K.nk - 0.036],
				[0.012, K.nk - 0.036],
				[0.012, K.nk - 0.05],
				[-0.012, K.nk - 0.05],
			]);
		},
	},
	shirt: {
		f: (p, K) => {
			p.pocket('flap', K.x * 0.52, K.y(0.26), 0.025, 0.06, { stud: K.u ? 1 : 0, point: 1 });
			for (const s of [1, -1])
				if (K.u) p.seam(curve([s * 0.058, K.y(0.42)], [s * 0.054, K.y(0.62)], [s * 0.06, K.y(0.84)]));
		},
		b: (p, K) => {
			K.yoke(p, 0.17);
			for (const s of [1, -1])
				p.seam(curve([s * 0.05, K.y(0.45)], [s * 0.044, K.y(0.66)], [s * 0.052, K.y(0.9)]));
			p.seam([
				[-0.008, K.y(0.17)],
				[-0.008, K.y(0.4)],
			]);
			p.seam([
				[0.008, K.y(0.17)],
				[0.008, K.y(0.4)],
			]);
		},
	},
	hoodie: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				p.top(
					curve([s * 0.046, K.nk - 0.036], [s * K.x * 0.62, K.y(0.16)], [s * K.x * 0.96, K.y(0.4)]),
					s * 0.0055,
				);
				p.eyelet(s * 0.034, K.nk - 0.058);
			}
			if (K.u) p.mark(K.mk, K.x * 0.62, K.y(0.88), 0.012);
		},
		b: (p, K) => {
			for (const s of [1, -1])
				p.top(
					curve([s * 0.046, K.nk - 0.03], [s * K.x * 0.62, K.y(0.14)], [s * K.x * 0.96, K.y(0.38)]),
					s * 0.0055,
				);
			if (K.u) p.mark('code', 0, K.y(0.3), 0.024);
		},
	},
	tank: {
		f: (p, K) => {
			for (const s of [1, -1]) K.sidePanel(p, s, 0.7);
			if (K.u) p.mark(K.mk, K.x * 0.5, K.y(0.86), 0.01);
		},
		b: (p, K) => {
			for (const s of [1, -1]) K.sidePanel(p, s, 0.7);
			p.seam([
				[0, K.nk - 0.05],
				[0, K.y(1)],
			]);
		},
	},
	sweater: {
		f: (p, K) => {
			if (K.u) p.mark(K.mk, K.x * 0.56, K.y(0.86), 0.014);
		},
		b: () => {},
	},
	// jackets
	bomber: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				p.top(
					[
						[s * 0.04, K.y(0.16)],
						[s * K.x * 1.02, K.y(0.24)],
					],
					-s * 0.0055,
				);
			}
			p.mark(K.mk, -K.x * 0.66, K.y(0.9), 0.012);
		},
		b: (p, K) => {
			p.top(curve([-K.x * 1.05, K.y(0.22)], [0, K.y(0.34)], [K.x * 1.05, K.y(0.22)]), -0.0055);
			p.num(K.no, 0, K.y(K.hooded ? 0.72 : 0.52), K.hooded ? 0.052 : 0.062);
			p.mark('bars', 0, K.y(K.hooded ? 0.88 : 0.7), 0.016);
		},
		L: (p, K) => {
			p.zip([0.55, 0.2], [0.55, 0.36]);
		},
		R: (p, K) => {
			p.mark('chev', 0.55, 0.24, 0.016);
			if (K.u) p.mark('warn', 0.55, 0.8, 0.016);
		},
	},
	denim: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				const x = s * K.x * 0.6;
				const y = K.y(0.27);
				p.twin(
					[
						[s * 0.018, K.y(0.22)],
						[s * K.x * 1.04, K.y(0.22)],
					],
					-s * 0.0045,
				);
				p.pocket('flap', x, y, 0.027, 0.062, { point: 1, fh: 0.42 });
				p.twin(
					[
						[x - s * 0.024, y - 0.062],
						[x - s * 0.034, K.y(0.96)],
					],
					s * 0.0042,
				);
				p.twin(
					[
						[x + s * 0.024, y - 0.062],
						[x + s * 0.012, K.y(0.96)],
					],
					s * 0.0042,
				);
			}
		},
		b: (p, K) => {
			p.twin(curve([-K.x * 1.05, K.y(0.2)], [0, K.y(0.27)], [K.x * 1.05, K.y(0.2)]), -0.0045);
			for (const s of [1, -1])
				p.twin(
					[
						[s * 0.052, K.y(0.24)],
						[s * 0.036, K.y(0.96)],
					],
					s * 0.0042,
				);
			if (K.u) p.mark(K.mk, 0, K.y(0.46), 0.03);
		},
	},
	blazer: {
		f: (p, K) => {
			p.pocket('welt', K.x * 0.58, K.y(0.27), 0.024, 0.012, { tilt: 0.003 });
			for (const s of [1, -1]) {
				p.seam(curve([s * 0.062, K.y(0.4)], [s * 0.056, K.y(0.66)], [s * 0.064, K.y(0.92)]));
				p.pocket('flap', s * K.x * 0.7, K.y(0.92), 0.032, 0.05, { flapOnly: 1, stud: 0, fh: 0.5 });
			}
		},
		b: (p, K) => {
			p.seam([
				[0, K.nk - 0.03],
				[0, K.y(1.25)],
			]);
			for (const s of [1, -1])
				p.seam(curve([s * K.x * 0.92, K.y(0.26)], [s * 0.04, K.y(0.6)], [s * 0.058, K.y(1.15)]));
		},
	},
	coat: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				p.top(
					curve([s * 0.03, K.y(0.12)], [s * K.x * 0.7, K.y(0.36)], [s * K.x * 1.05, K.y(0.3)]),
					-s * 0.0055,
				);
				p.pocket('welt', s * K.x * 0.78, K.y(1.0), 0.01, 0.064);
			}
			if (K.u) p.mark(K.mk, -K.x * 0.7, K.y(1.3), 0.012);
		},
		b: (p, K) => {
			p.top(curve([-K.x * 1.05, K.y(0.24)], [0, K.y(0.44)], [K.x * 1.05, K.y(0.24)]), -0.0055);
			p.top(
				[
					[0, K.y(0.4)],
					[0, K.y(1.8)],
				],
				0.0055,
			);
		},
		L: (p, K) => K.strap(p, 0.82),
		R: (p, K) => K.strap(p, 0.82),
	},
	vest: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				K.sidePanel(p, s, 0.78);
				if (!K.has('pock')) p.pocket('welt', s * K.x * 0.62, K.y(0.74), 0.026, 0.011, { tilt: s * 0.004 });
			}
			p.pocket('welt', K.x * 0.56, K.y(0.32), 0.021, 0.01, { tilt: 0.003 });
		},
		b: (p, K) => {
			p.seam([
				[0, K.nk - 0.03],
				[0, K.y(1)],
			]);
			p.tone([
				[-0.06, K.y(0.74)],
				[0.06, K.y(0.74)],
				[0.06, K.y(0.74) - 0.015],
				[-0.06, K.y(0.74) - 0.015],
			]);
			p.seam([
				[-0.06, K.y(0.74)],
				[0.06, K.y(0.74)],
			]);
			p.seam([
				[-0.06, K.y(0.74) - 0.015],
				[0.06, K.y(0.74) - 0.015],
			]);
			p.fill(
				2,
				[
					[-0.011, K.y(0.74) + 0.004],
					[0.011, K.y(0.74) + 0.004],
					[0.011, K.y(0.74) - 0.019],
					[-0.011, K.y(0.74) - 0.019],
				],
				'#ff0000',
			);
			p.wipe(0, K.y(0.74) - 0.0075, 0.0062);
		},
	},
	robe: {
		f: (p, K) => {
			if (K.u) p.mark('hex', K.x * 0.66, K.y(1.2), 0.015);
		},
		b: (p, K) => {
			p.mark('hex', 0, K.y(K.low ? 0.62 : 0.3), 0.03);
			p.seam([
				[0, K.y(K.low ? 0.78 : 0.46)],
				[0, K.y(1.9)],
			]);
		},
		L: (p, K) => {
			p.seam([
				[-3.2, 0.72],
				[3.2, 0.72],
			]);
		},
		R: (p, K) => {
			p.seam([
				[-3.2, 0.72],
				[3.2, 0.72],
			]);
		},
	},
	puffer: {
		f: (p, K) => {
			K.rolls(p);
			p.mark(K.mk, -K.x * 0.66, K.mid(0.88), 0.012);
		},
		b: (p, K) => {
			K.rolls(p);
			p.num(K.no, 0, K.mid(0.4), 0.046);
		},
		L: (p, K) => K.armRolls(p),
		R: (p, K) => {
			K.armRolls(p);
			p.mark('chev', 0.55, K.arm(2.5), 0.013);
		},
	},
	puffvest: {
		f: (p, K) => {
			K.rolls(p);
			p.pocket('welt', K.x * 0.56, K.mid(0.32) + 0.005, 0.021, 0.01, { tilt: 0.003 });
		},
		b: (p, K) => {
			K.rolls(p);
			const q = K.mid(0.74);
			p.tone([
				[-0.06, q + 0.0075],
				[0.06, q + 0.0075],
				[0.06, q - 0.0075],
				[-0.06, q - 0.0075],
			]);
			for (const e of [0.0075, -0.0075])
				p.seam([
					[-0.06, q + e],
					[0.06, q + e],
				]);
			p.fill(
				2,
				[
					[-0.011, q + 0.0115],
					[0.011, q + 0.0115],
					[0.011, q - 0.0115],
					[-0.011, q - 0.0115],
				],
				'#ff0000',
			);
			p.wipe(0, q, 0.0062);
		},
	},
	// legs, y is a real height
	jeans: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				K.frontPocket(p, s);
				p.stud(s * (K.hip[0] + 0.012), K.hp + 0.05, 0.0036);
				p.stud(s * (K.hip[0] + 0.058), K.hp - 0.022, 0.0036);
				if (K.slim)
					p.seam(
						curve(
							[s * (K.cx(K.kn + 0.05) - 0.04), K.kn + 0.046],
							[s * K.cx(K.kn), K.kn + 0.058],
							[s * (K.cx(K.kn + 0.05) + 0.042), K.kn + 0.046],
						),
					);
			}
			K.fly(p);
		},
		b: (p, K) => {
			K.back(p);
			for (const s of [1, -1])
				p.pocket('patch', s * (K.hip[0] + 0.006), K.hp + 0.01, 0.033, 0.082, { point: 1 });
			if (K.u)
				p.tone([
					[K.hip[0] + 0.02, K.hp + 0.076],
					[K.hip[0] + 0.056, K.hp + 0.074],
					[K.hip[0] + 0.056, K.hp + 0.052],
					[K.hip[0] + 0.02, K.hp + 0.054],
				]);
		},
	},
	cargo: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				K.frontPocket(p, s);
				for (const d of [0.066, -0.06])
					p.top(
						[
							[s * (K.cx(K.kn + d) - 0.06), K.kn + d],
							[s * (K.cx(K.kn + d) + 0.07), K.kn + d + 0.006],
						],
						d > 0 ? s * 0.0055 : -s * 0.0055,
					);
				p.tone(
					[
						[s * (K.cx(K.kn) - 0.062), K.kn + 0.066],
						[s * (K.cx(K.kn) + 0.072), K.kn + 0.072],
						[s * (K.cx(K.kn) + 0.072), K.kn - 0.054],
						[s * (K.cx(K.kn) - 0.062), K.kn - 0.06],
					],
					0.55,
				);
			}
			K.fly(p);
			p.mark(K.mk, -(K.hip[0] + 0.03), K.hip[1] - 0.095, 0.011);
		},
		b: (p, K) => {
			K.back(p);
			for (const s of [1, -1])
				p.pocket('flap', s * (K.hip[0] + 0.006), K.hp + 0.01, 0.034, 0.08, { fh: 0.36 });
		},
	},
	jogger: {
		f: (p, K) => {
			for (const s of [1, -1]) {
				K.frontPocket(p, s);
				p.eyelet(s * 0.016, K.hp + 0.062, 0.005);
			}
			p.mark(K.mk, K.hip[0] + 0.026, K.hip[1] - 0.06, 0.011);
		},
		b: (p, K) => {
			K.back(p);
			p.pocket('welt', K.hip[0] + 0.006, K.hp - 0.004, 0.032, 0.01);
		},
	},
	skirt: {
		f: (p, K) => {
			if (K.u) {
				p.stud(K.hip[0] + 0.02, K.hp + 0.04, 0.006);
				p.stud(K.hip[0] + 0.02, K.hp + 0.01, 0.006);
			}
		},
		b: (p, K) => p.zip([0, K.hp + 0.06], [0, K.hp - 0.04]),
	},
};
const ALIAS = {
	tunic: 'shirt',
	dress: 'tank',
	longdress: 'tank',
	yukata: 'robe',
	double: 'vest',
	hotpants: 'jeans',
	dungarees: 'jeans',
	swim: 'jogger',
	croptee: 'tee',
	longsleeve: 'tee',
	crop: 'tank',
	polo: 'tee',
	blouse: 'shirt',
	ziphoodie: 'hoodie',
	turtle: 'sweater',
	cardigan: 'sweater',
	pinafore: 'tank',
	varsity: 'bomber',
	track: 'bomber',
	hooded: 'bomber',
	military: 'coat',
	officer: 'coat',
	trench: 'coat',
	lab: 'coat',
	waistcoat: 'vest',
	dbvest: 'vest',
	puffvest: 'vest',
	suit: 'bomber',
	skisuit: 'puffer',
	kimono: 'robe',
	haori: 'robe',
	straight: 'jeans',
	slim: 'jeans',
	baggy: 'jeans',
	flare: 'jeans',
	capri: 'jeans',
	shorts: 'jeans',
	short: 'jeans',
	pyjama: 'jogger',
	hakama: 'skirt',
	pleats: 'skirt',
	ruffle: 'skirt',
	long: 'skirt',
	slit: 'skirt',
	mermaid: 'skirt',
};
const QUILTED = /^(puffer|puffvest|skisuit)$/;
const QUILT = { L: (p, K) => K.armRolls(p), R: (p, K) => K.armRolls(p) };
const MARKS = ['bars', 'chev', 'steps', 'tri', 'plus', 'hex'];
const hash = s => {
	let h = 7;
	for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
	return abs(h);
};
// slot: top, outer or legs
export function detailMap(slot, A, J, kind = 'plain', o = {}) {
	const lvl = o.detail || 'std';
	const key = [
		slot,
		kind,
		A.y,
		A.size,
		A.z,
		A.len,
		o.style,
		lvl,
		o.stud,
		o.busy ? 1 : 0,
		o.mat === 'quilt' ? 1 : 0,
		...(/^(off|one)$/.test(o.worn) ? ['worn'] : []),
	]
		.map(v => (typeof v === 'number' ? round(v * 1e4) : v))
		.join('|');
	let t = made.get(key);
	if (t) return t;
	const pen = new Pen();
	const j = n => J[H(n)];
	const u = lvl === 'rich';
	const plain = lvl === 'plain';
	pen.kind = o.stud || 'snap';
	const bold = max(1, min(1.9, 1 + (1.296 / j('L_UpperArm')[1] - 1) * 3.2));
	pen.bold = bold;
	const style =
		o.style || (slot === 'legs' ? (kind === 'skirt' ? 'skirt' : 'jeans') : slot === 'outer' ? 'coat' : 'tee');
	const quilted = QUILTED.test(style);
	const plan = plain
		? quilted
			? QUILT
			: null
		: PLAN[style] || PLAN[ALIAS[style]] || (slot === 'legs' ? PLAN.jeans : null);
	const h0 = hash(style + slot);
	const mk = MARKS[h0 % MARKS.length];
	const no = String(10 + (h0 % 89)).padStart(2, '0');
	const flat = c => (x, y) => [(c ? -x : x) / A.size + 0.5, 0.5 - (y - A.y) / A.size];
	const quiet = o.busy
		? {
				print() {},
				num() {},
				mark() {},
				ringAt(k, ...a) {
					if (k !== 1) Pen.prototype.ringAt.call(this, k, ...a);
				},
			}
		: null;
	if (quiet) Object.assign(pen, quiet);
	if (slot !== 'legs') {
		const s = j('L_UpperArm');
		const hp = j('C_Hips')[1];
		const nk = j('C_Neck')[1];
		const uc = j('C_UpperChest')[1];
		const y = v => s[1] + (hp - s[1]) * v;
		const Y = v => uc + (hp - uc) * v;
		const sx = s[0];
		const K = {
			x: sx,
			y,
			nk,
			u,
			mk,
			no,
			low: /^(off|one)$/.test(o.worn),
			has: q => (OUT[style] || '').includes(q),
			hooded: style === 'hooded',
			mid: v => hp + (round((y(v) - hp) / 0.062 - 0.5) + 0.5) * 0.062,
			arm: n => (0.008 + n * (0.115 * (A.len - 0.05) + 0.0014)) / A.len,

			rolls: p => {
				if (o.mat === 'quilt') return;
				for (let n = Math.ceil(-0.17 / 0.062); hp + n * 0.062 < s[1] + 0.004; n++) {
					const q = hp + n * 0.062;
					for (const h of [0.007, 0.014])
						p.shade(
							[
								[-0.32, q],
								[0.32, q],
								[0.32, q + h],
								[-0.32, q + h],
							],
							0.3,
						);
					p.seam([
						[-0.32, q],
						[0.32, q],
					]);
					if (u)
						p.stitch([
							[-0.32, q - 0.005],
							[0.32, q - 0.005],
						]);
				}
			},
			armRolls: p => {
				if (o.mat === 'quilt') return;
				for (let n = 1; n <= 7; n++) {
					const q = K.arm(n);
					for (const h of [0.007, 0.014])
						p.shade(
							[
								[-3.2, q],
								[3.2, q],
								[3.2, q - h / A.len],
								[-3.2, q - h / A.len],
							],
							0.3,
						);
					p.seam([
						[-3.2, q],
						[3.2, q],
					]);
				}
			},
			yoke: (p, v) =>
				p.top(
					[
						[-sx * 1.02, y(v) + 0.01],
						[0, y(v)],
						[sx * 1.02, y(v) + 0.01],
					],
					-0.0055,
				),
			sidePanel: (p, k, w) => {
				if (/dress|pinafore/.test(style)) {
					const a = [
						...curve([k * sx * 0.98, y(0.3)], [k * sx * w * 0.82, y(0.5)], [k * sx * w * 0.92, y(0.7)]),
						...curve([k * sx * w * 0.92, y(0.7)], [k * sx * 1.02, y(0.92)], [k * sx * 1.34, y(1.16)]).slice(
							1,
						),
						...curve([k * sx * 1.34, y(1.16)], [k * sx * 1.62, y(1.4)], [k * sx * 2.05, y(1.92)]).slice(1),
					];
					p.tone([...a, [k * 0.3, y(1.92)], [k * 0.3, y(0.3)]]);
					p.top(a, k * 0.0055);
					return;
				}
				const a = curve([k * sx * 0.98, y(0.3)], [k * sx * w * 0.82, y(0.62)], [k * sx * w, y(1.15)]);
				p.tone([...a, [k * 0.3, y(1.15)], [k * 0.3, y(0.3)]]);
				p.top(a, k * 0.0055);
			},
			strap: (p, v) => {
				p.tone([
					[-3.2, v - 0.018],
					[3.2, v - 0.018],
					[3.2, v + 0.018],
					[-3.2, v + 0.018],
				]);
				p.seam([
					[-3.2, v - 0.018],
					[3.2, v - 0.018],
				]);
				p.seam([
					[-3.2, v + 0.018],
					[3.2, v + 0.018],
				]);
				p.stud(0.5, v, 0.005);
			},
		};
		for (const c of [0, 1])
			pen.cell(c, flat(c), A.size, () => {
				const F = (k, a, b, w, bow) => pen.fold([a[0] * k, a[1]], [b[0] * k, b[1]], w * -k, bow);
				for (const k of [1, -1]) {
					const q = k > 0 ? 0 : 1;
					if (!c) {
						F(k, [sx * 0.94, Y(-0.4 + q * 0.05)], [0.046, Y(-0.04 + q * 0.04)], 0.016, 0.2);
						F(k, [0.13, Y(0.6 - q * 0.05)], [0.036, Y(0.76)], 0.015, -0.2);
						F(k, [0.028 + q * 0.02, Y(1.04)], [0.108, Y(0.88)], 0.013, 0.2);
					} else {
						F(k, [sx * 0.9, Y(-0.36 + q * 0.06)], [0.026, Y(0.04 + q * 0.05)], 0.018, 0.22);
						F(k, [0.126, Y(0.6 - q * 0.04)], [0.028, Y(0.76)], 0.016, -0.16);
					}
				}
				if (plain) {
					if (quilted) K.rolls(pen);
					return;
				}
				const S2 = [
					[-sx * 0.99, s[1] - 0.022],
					[-0.05, s[1] + 0.012],
				];
				if (!c && !/hoodie/.test(ALIAS[style] || style)) {
					pen.seam(S2);
					pen.seam(S2.map(v => [-v[0], v[1]]));
				}
				plan?.[c ? 'b' : 'f']?.(pen, K);
			});
		// sleeves: x is the angle round the arm (0 on top), y runs 0 to 1 from shoulder to cuff
		const el = (j('L_LowerArm')[0] - A.x0) / A.len;
		for (const c of [2, 3]) {
			const d = c === 2 ? 1 : -1;
			const m = A.len;
			pen.cell(
				c,
				(a, v) => [0.5 - (d * a * 0.05) / A.len, v],
				m,
				() => {
					const M = (a, v) => [a, v];
					const q = c === 2 ? 0 : 0.018;
					const G = pen.map;
					const F = (a, b, w, bow) => {
						pen.map = (x, y2) => [x, y2];
						pen.fold(G(...a), G(...b), w * d, bow);
						pen.map = G;
					};
					F([0.1, el - 0.085 + q], [1.9, el - 0.03 + q], 0.03, 0.2);
					F([0, el + 0.012 + q], [1.8, el + 0.022 + q], 0.032, 0.16);
					F([0.2, el + 0.105 + q], [1.8, el + 0.07 + q], 0.027, -0.2);
					F([-0.4, 0.13 + q], [1.6, 0.26 + q], 0.027, 0.22);
					if (plain && !quilted) return;
					const side0 = c === 2 ? plan?.L : plan?.R;
					if (side0) {
						const metres = pen.map;
						const N = Object.create(pen);
						const U = (a, v) => [a * 0.05, -v * A.len];
						N.map = (x, y2) => [0.5 - (d * x) / A.len, -y2 / A.len];
						const wrap = ['seam', 'stitch', 'shade', 'tone', 'print', 'top', 'twin'];
						const O = {};
						for (const k of wrap)
							O[k] = (P, ...r) =>
								Pen.prototype[k].call(
									N,
									P.map(v => U(...v)),
									...r,
								);
						O.zip = (a, b) => Pen.prototype.zip.call(N, U(...a), U(...b));
						O.mark = (k, x, y2, z) => (quiet ? 0 : Pen.prototype.mark.call(N, k, ...U(x, y2), z));
						O.stud = (x, y2, r) => Pen.prototype.stud.call(N, ...U(x, y2), r);
						side0(O, K);
					}
				},
			);
		}
	} else {
		const h = j('L_UpperLeg');
		const k = j('L_LowerLeg');
		const an = j('L_Foot');
		const hp = j('C_Hips')[1];
		const cx = y => k[0] + (h[0] - k[0]) * max(0, min(1, (y - k[1]) / (h[1] - k[1])));
		const up = h[1];
		const kn = k[1];
		const ft = an[1];
		const skirt = kind === 'skirt';
		const short = kind === 'short';
		const K = {
			hip: h,
			kn,
			hp,
			cx,
			u,
			mk,
			slim: /slim|flare/.test(style),
			frontPocket: (p, s) => {
				const a = curve(
					[s * (h[0] + 0.004), hp + 0.066],
					[s * (h[0] + 0.02), hp - 0.01],
					[s * (h[0] + 0.066), hp - 0.024],
				);
				p.tone([...a, [s * (h[0] + 0.1), hp - 0.02], [s * (h[0] + 0.1), hp + 0.07]], 0.55);
				p.top(a, -s * 0.0055);
			},
			fly: p => {
				p.seam(
					[
						[0, hp + 0.1],
						[0, up - 0.06],
					],
					0.0026,
				);
				const f = curve([0.024, hp + 0.1], [0.026, up - 0.034], [0.002, up - 0.046]);
				p.stitch(f);
			},
			back: p => {
				p.seam(
					[
						[0, hp + 0.1],
						[0, up - 0.08],
					],
					0.0026,
				);
				for (const s of [1, -1])
					p.top(
						[
							[0, hp + 0.036],
							[s * (h[0] + 0.08), hp + 0.056],
						],
						s * 0.0055,
					);
			},
		};
		for (const c of [0, 1])
			pen.cell(c, flat(c), A.size, () => {
				const F = (s, a, b, w, bow) => pen.fold([a[0] * s, a[1]], [b[0] * s, b[1]], w * -s, bow);
				const O = (x, y) => [cx(y) + x, y];
				if (!skirt)
					for (const s of [1, -1]) {
						const q = s > 0 ? 0 : 0.012;
						if (!c) {
							F(s, [0.034, up - 0.036 - q], [0.096, up + 0.012], 0.01, 0.16);
							if (!short) {
								F(s, O(0.054, kn + 0.074 + q), O(-0.022, kn + 0.04 + q), 0.013, -0.2);
								F(s, O(0.048, kn - 0.036 - q), O(-0.024, kn - 0.062), 0.014, -0.18);
								F(s, O(0.044, ft + 0.08 + q), O(-0.032, ft + 0.056), 0.012, -0.2);
							}
						} else {
							if (!short) {
								F(s, O(0.052, kn + 0.042 + q), O(-0.04, kn + 0.018), 0.015, -0.18);
								F(s, O(-0.048, kn), O(0.042, kn - 0.018 - q), 0.015, 0.18);
								F(s, O(-0.046, ft + 0.04), O(0.03, ft + 0.022), 0.012, 0.2);
							}
						}
					}
				if (!plain) plan?.[c ? 'b' : 'f']?.(pen, K);
			});
	}
	t = pack(pen);
	for (const g of pen.g) give(g.canvas);
	t.userData = { edge: [A.z, plain ? 0 : 1, bold, 0.01 * bold] };
	if (made.size > 14) {
		const [k0, v0] = made.entries().next().value;
		made.delete(k0);
		v0.dispose();
	}
	made.set(key, t);
	return t;
}

function pack(pen) {
	const W = S * 2;
	const [a, b, c] = pen.g.map(g => g.getImageData(0, 0, W, W).data);
	const o = new Uint8Array(W * W * 4);
	for (let y = 0; y < W; y++)
		for (let x = 0, i = y * W * 4, q = (W - 1 - y) * W * 4; x < W; x++, i += 4, q += 4) {
			o[q] = 128 + ((a[i + 1] - a[i]) >> 1);
			o[q + 1] = 128 + ((b[i] - a[i + 2]) >> 1);
			o[q + 2] = 128 + ((b[i + 2] - b[i + 1]) >> 1);
			o[q + 3] = c[i];
		}
	const t = new THREE.DataTexture(o, W, W, THREE.RGBAFormat);
	t.colorSpace = THREE.NoColorSpace;
	t.magFilter = THREE.LinearFilter;
	t.minFilter = THREE.LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 4;
	t.needsUpdate = true;
	return t;
}

// the numbers the shader needs

export const detailLook = o => {
	const lvl = o.detail || 'std';
	const on = o.stitch === 0 || (lvl === 'plain' && !QUILTED.test(o.style)) ? 0 : lvl === 'rich' ? 2 : 1;
	const denim = o.mat === 'denim';
	const sc = o.stitchc || (denim ? '#d08a3a' : '');
	return {
		det: [(o.fold ?? 0.6) * 1.15, on, ID[o.mat] || 0, sc ? 1 : 0],
		stitchC: sc || '#000000',
		trim: [at(TRIMS, o.trimk), 0.01 + (o.trimw || 0) * 0.006, on, at(WEARS, o.wear)],
		stripe: o.stripe ?? (o.style === 'track' || o.style === 'jogger' ? 2 : 0),
	};
};
// Reads both layers. mu and pt, the place on the plan, are worked out by ink.js
export const DETAIL = ` { int r0 = int(vG + .5); bool cl = r0 == 0 || r0 == 3 || r0 == 7; vec4 dt = vec4(.50196, .50196, .50196, 0.); if (min(mu.x, mu.y) > .003 && max(mu.x, mu.y) < .997) dt = texture2D(tDetail, (vec2(mod(pt, 2.), 1. - floor(pt * .5)) + mu) * .5);
 float fd = (dt.r - .50196) * 2., th = (dt.g - .50196) * 2.04, pn = (dt.b - .50196) * 2.04, on = step(.5, uDet.y), lc = dot(c, vec3(.3, .55, .15)); fo += (fd > 0. ? fd * .42 : fd) * .52 * uDet.x;
 vec3 cl0 = c, tone = mix(c * 1.9 + vec3(.011, .012, .015), c * .68, smoothstep(.030, .075, lc)), thr = uDet.w > .5 ? uStitch : mix(c * 2.8 + vec3(.035, .036, .040), c * .46, smoothstep(.10, .22, lc)); vec3 ink = mix(tone, uC[4], step(.13, distance(toS(uC[4]), toS(c)))), edg = mix(tone, uC[1], step(.10, distance(toS(uC[1]), toS(c)))), edt = mix(ink, uC[1], step(.24, distance(toS(uC[1]), toS(c))));
 if (cl) { c = mix(c, tone, clamp(-pn, 0., 1.)); c = mix(c, ink, clamp(pn, 0., 1.));
  float sd = abs(R.z - uSide.x); if (uSide.z > .5 && pt < 1.5) { float sw = uSide.w; c = mix(c, edg, uSide.z > 1.5 ? max(aa(sw * .36 - abs(sd - sw * .62)), 0.) : aa(sw - sd)); } c = mix(c, c * .52, band(sd, .0009) * uSide.y * on * step(pt, 1.5));
  if (vE.z > .5) { float d = vE.x, gk = smoothstep(.10, .28, length(vec2(dFdx(d), dFdy(d))) / max(length(vec2(length(dFdx(R)), length(dFdy(R)))), 1e-6)), tk = uTrim.x, tw = uTrim.y, t = 0.; if (tk > .5) { if (tk < 1.5) { t = aa(.0036 - d) * gk; c = mix(c, edt, t); c = mix(c, min(edt * 1.5 + .06, vec3(1.)), aa(.0008 - abs(d - .0020)) * .8 * gk); c = mix(c, cl0 * .55, band(d - .0042, .0006)); } else { if (tk < 2.5) t = aa(tw - d); else if (tk < 3.5) t = max(band(d - .0062, .0019), band(d - .0132, .0019)) * gk; else t = aa(.0045 + tw * .75 * (1. - abs(fract(vE.y * 46.) - .5) * 2.) - d); c = mix(c, edt, t); } }
   float d0 = tk > .5 && tk < 1.5 ? .0088 : tk > 1.5 && tk < 2.5 ? tw - .0028 : tk > 2.5 ? .0215 : .0068, ds = step(fract(vE.y * 92.), .64); vec3 tc = t > .5 && uDet.w < .5 ? edt * .5 : thr; c = mix(c, tc, band(d - d0, .00085) * ds * gk * step(.5, uTrim.z) * .92); c = mix(c, tc, band(d - d0 - .0050, .00085) * step(fract(vE.y * 92. + .5), .64) * gk * step(1.5, uTrim.z) * .92);
   if (uTrim.w > .5) { float wn = vn(vE.y * 70.) * .6 + vn(vE.y * 23.) * .4; c = mix(c, c * .72 + vec3(.16), smoothstep(.026, .0, d + wn * .016) * .55); if (uTrim.w > 1.5 && d < max(0., vn(vE.y * 150.) * .9 + vn(vE.y * 38.) * .7 - .62) * .022 * smoothstep(.55, .25, vE.z - 1.)) discard; } }
  c = mix(c, thr, clamp(th, 0., 1.) * on); c = mix(c, mix(c * 2.1 + vec3(.0085, .0090, .0125), c * .46, smoothstep(.012, .040, lc)), clamp(-th, 0., 1.) * .92 * on); if (dt.a > .01) { c = mix(c, uC[5], dt.a); me = max(me, dt.a * .95); } if (uTrim.w > .5) c = mix(c, c * .80 + vec3(.10), max(fd, 0.) * .5); }
 if (cl && uDet.z < .5) sa = .34;
 if (cl && uDet.z > .5) { float fz = uDet.z, ang = pt > 1.5 ? mu.x : atan(R.x, R.z) / 6.2832; if (fz < 1.5) { wo = .38; sa = .20; float tw = sin((R.x + R.y * .9 + R.z) * 2600.) * clamp(.0010 / max(fwidth(R.x + R.y + R.z), 1e-5), 0., 1.); c *= 1. + .10 * tw; } else if (fz < 2.5) { gl = max(gl, .58); c *= .93; c += (c * 1.8 + .085) * smoothstep(.25, .6, fd) * uDet.x; } else if (fz < 3.5) { gl = max(gl, 1.35); c += (c * 1.6 + .07) * max(fd, 0.) * uDet.x; } else if (fz < 4.5) { sa = 1.; gl = 0.; } else if (fz < 5.5) { wo = 1.; sa = .22; float kq = abs(fract(ang * 92.) - .5); c *= 1. - .16 * smoothstep(.30, .46, kq) * clamp(.0045 / max(fwidth(ang), 1e-5) * .5, 0., 1.); } else if (fz < 6.5) { vec2 qg = vec2(ang * 26. + R.y * 17., ang * 26. - R.y * 17.), qh = abs(fract(qg) - .5); float qm = min(.5 - qh.x, .5 - qh.y); fo += .08 * smoothstep(.02, .30, qm) - .05; sa = .26; c *= 1. - .30 * smoothstep(.055, .035, qm); } else if (fz < 7.5) me = .85; else { sa = .10; gl = 0.; } } }`;
