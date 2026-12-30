// Anything drawn by hand: brush lines, shape stamps and typed words, on faces and on clothes
import { H } from './avatar.js';
import { take, give } from './canvas.js';
const { sin, cos, PI } = Math;
const TAU = PI * 2;
const F = '"Arial Black", Impact, "Helvetica Neue", sans-serif';
const poly = (g, p) => {
	g.beginPath();
	p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
	g.closePath();
	g.fill();
};
const starP = (x, y, r, k = 0.42, n = 5, rot = 0) =>
	Array.from({ length: n * 2 }, (_, i) => {
		const a = -PI / 2 + rot + (i / n) * PI;
		const q = i % 2 ? r * k : r;
		return [x + cos(a) * q, y + sin(a) * q];
	});
export const FONTS = {
	block: ['Block', '900', '"Rubik Mono One", "Arial Black", Impact, sans-serif'],
	marker: ['Marker', '400', '"Permanent Marker", "Marker Felt", "Comic Sans MS", cursive'],
	comic: ['Comic', '400', 'Bangers, Impact, sans-serif'],
	tall: ['Tall', 'italic 900', '"Barlow Condensed", "Arial Narrow", Impact, sans-serif'],
};
const words = (g, t, x, y, size, w, f) => {
	const [, wt, fam] = FONTS[f] || FONTS.block;
	let s = size;
	g.font = `${wt} ${s}px ${fam}`;
	const m = g.measureText(t).width;
	if (m > w) {
		s *= w / m;
		g.font = `${wt} ${s}px ${fam}`;
	}
	g.fillText(t, x, y + s * 0.36);
};
export const DRAW = {
	text: (g, a, b, t, f) => {
		const w = (t || 'OC').trim().split(/\s+/).slice(0, 3);
		g.save();
		const h = Math.min(190, 400 / w.length);
		w.forEach((q, i) => words(g, q, 256, 256 + (i - (w.length - 1) / 2) * h * 0.92, h * 1.15, 480, f));
		g.restore();
	},
	number: (g, a, b, t) => {
		g.save();
		g.transform(1, 0, -0.14, 1, 40, 0);
		words(g, (t || '09').trim().slice(0, 3), 256, 225, 330, 400);
		g.restore();
		g.fillStyle = b;
		for (let i = 0; i < 9; i++)
			poly(g, [
				[40 + i * 50, 400],
				[66 + i * 50, 400],
				[46 + i * 50, 446],
				[20 + i * 50, 446],
			]);
	},
	signal: (g, a, b) => {
		g.save();
		g.translate(256, 190);
		g.transform(1, -0.06, -0.12, 1, 0, 0);
		g.font = `900 150px ${F}`;
		g.fillText('NO', 0, 0);
		g.scale(0.86, 1);
		g.fillText('SIGNAL', 0, 135);
		g.restore();
		g.fillStyle = b;
		g.fillRect(40, 372, 432, 20);
		for (let i = 0; i < 26; i++) g.fillRect(44 + i * 17, 404, i % 3 ? 5 : 11, 44);
	},
	cat: (g, a, b) => {
		g.lineWidth = 26;
		g.strokeStyle = a;
		g.beginPath();
		g.moveTo(96, 300);
		g.lineTo(96, 110);
		g.lineTo(186, 190);
		g.lineTo(326, 190);
		g.lineTo(416, 110);
		g.lineTo(416, 300);
		g.quadraticCurveTo(416, 420, 256, 420);
		g.quadraticCurveTo(96, 420, 96, 300);
		g.stroke();
		g.fillStyle = b;
		g.fillRect(170, 262, 34, 62);
		g.fillRect(308, 262, 34, 62);
		g.fillStyle = a;
		g.fillRect(238, 340, 36, 18);
	},
	star: (g, a, b) => {
		poly(g, starP(256, 262, 206, 0.46));
		g.fillStyle = b;
		poly(g, starP(256, 262, 104, 0.46));
	},
	heart: (g, a, b) => {
		const h = (s, y) => {
			g.beginPath();
			g.moveTo(256, y + s);
			g.bezierCurveTo(256 - s * 1.75, y - s * 0.1, 256 - s * 0.95, y - s * 1.25, 256, y - s * 0.4);
			g.bezierCurveTo(256 + s * 0.95, y - s * 1.25, 256 + s * 1.75, y - s * 0.1, 256, y + s);
			g.fill();
		};
		h(196, 256);
		g.fillStyle = b;
		poly(g, [
			[262, 150],
			[214, 268],
			[262, 268],
			[236, 380],
			[316, 236],
			[266, 236],
			[300, 150],
		]);
	},
	bolt: (g, a, b) => {
		poly(g, [
			[310, 40],
			[120, 280],
			[240, 280],
			[190, 472],
			[396, 204],
			[274, 204],
			[340, 40],
		]);
		g.fillStyle = b;
		g.fillRect(60, 340, 84, 18);
		g.fillRect(40, 376, 104, 18);
		g.fillRect(372, 118, 84, 18);
		g.fillRect(372, 154, 104, 18);
	},
	skull: (g, a, b) => {
		g.beginPath();
		g.ellipse(256, 220, 158, 146, 0, 0, TAU);
		g.fill();
		g.beginPath();
		g.roundRect(172, 300, 168, 128, 26);
		g.fill();
		g.fillStyle = b;
		for (const s of [-1, 1]) {
			g.beginPath();
			g.ellipse(256 + s * 68, 236, 42, 50, s * 0.2, 0, TAU);
			g.fill();
		}
		poly(g, [
			[256, 284],
			[234, 326],
			[278, 326],
		]);
		g.globalCompositeOperation = 'destination-out';
		for (const x of [204, 238, 272, 306]) g.fillRect(x - 5, 372, 10, 60);
		g.globalCompositeOperation = 'source-over';
	},
	moon: (g, a, b) => {
		g.beginPath();
		g.arc(236, 256, 184, 0, TAU);
		g.fill();
		g.globalCompositeOperation = 'destination-out';
		g.beginPath();
		g.arc(306, 214, 158, 0, TAU);
		g.fill();
		g.globalCompositeOperation = 'source-over';
		g.fillStyle = b;
		poly(g, starP(338, 220, 74, 0.4, 4));
		poly(g, starP(430, 330, 38, 0.4, 4));
	},
	flame: (g, a, b) => {
		const f = (k, y) => {
			const X = x => 256 + (x - 256) * k;
			const Y = v => y + (v - 470) * k;
			g.beginPath();
			g.moveTo(X(256), Y(470));
			g.bezierCurveTo(X(110), Y(470), X(82), Y(330), X(150), Y(228));
			g.bezierCurveTo(X(166), Y(276), X(196), Y(288), X(206), Y(270));
			g.bezierCurveTo(X(190), Y(170), X(236), Y(90), X(312), Y(38));
			g.bezierCurveTo(X(296), Y(130), X(352), Y(170), X(386), Y(238));
			g.bezierCurveTo(X(446), Y(356), X(394), Y(470), X(256), Y(470));
			g.fill();
		};
		f(1, 470);
		g.fillStyle = b;
		f(0.5, 456);
	},
	flower: (g, a, b) => {
		for (let i = 0; i < 6; i++) {
			const t = (i / 6) * TAU - PI / 2;
			g.beginPath();
			g.ellipse(256 + cos(t) * 116, 256 + sin(t) * 116, 100, 74, t, 0, TAU);
			g.fill();
		}
		g.fillStyle = b;
		g.beginPath();
		g.arc(256, 256, 74, 0, TAU);
		g.fill();
	},
	smile: (g, a, b) => {
		g.beginPath();
		g.arc(256, 256, 194, 0, TAU);
		g.fill();
		g.fillStyle = g.strokeStyle = b;
		for (const s of [-1, 1]) {
			g.beginPath();
			g.ellipse(256 + s * 62, 208, 22, 42, 0, 0, TAU);
			g.fill();
		}
		g.lineWidth = 24;
		g.lineCap = 'round';
		g.beginPath();
		g.arc(256, 260, 108, 0.35, PI - 0.35);
		g.stroke();
	},
	paw: (g, a, b) => {
		g.beginPath();
		g.moveTo(256, 236);
		g.bezierCurveTo(340, 236, 400, 330, 378, 392);
		g.bezierCurveTo(356, 446, 300, 412, 256, 412);
		g.bezierCurveTo(212, 412, 156, 446, 134, 392);
		g.bezierCurveTo(112, 330, 172, 236, 256, 236);
		g.fill();
		g.fillStyle = b;
		for (const [x, y, r] of [
			[116, 232, -0.45],
			[204, 136, -0.12],
			[308, 136, 0.12],
			[396, 232, 0.45],
		]) {
			g.beginPath();
			g.ellipse(x, y, 40, 58, r, 0, TAU);
			g.fill();
		}
	},
	eye: (g, a, b) => {
		g.beginPath();
		g.moveTo(40, 256);
		g.quadraticCurveTo(256, 60, 472, 256);
		g.quadraticCurveTo(256, 452, 40, 256);
		g.fill();
		g.fillStyle = b;
		g.beginPath();
		g.arc(256, 256, 92, 0, TAU);
		g.fill();
		g.fillStyle = a;
		poly(g, [
			[256, 180],
			[280, 256],
			[256, 332],
			[232, 256],
		]);
	},
	cross: (g, a, b) => {
		g.fillRect(204, 60, 104, 392);
		g.fillRect(60, 204, 392, 104);
		g.fillStyle = b;
		g.fillRect(236, 92, 40, 328);
		g.fillRect(92, 236, 328, 40);
	},
	check: (g, a, b) => {
		for (let y = 0; y < 4; y++)
			for (let x = 0; x < 10; x++) {
				g.fillStyle = (x + y) % 2 ? b : a;
				g.fillRect(6 + x * 50, 156 + y * 50, 50, 50);
			}
	},
};
const line = (g, s, S) => {
	const p = s.p;
	const n = p.length / 2;
	const k = S / 1000;
	if (!n) return;
	g.strokeStyle = g.fillStyle = s.c;
	g.lineWidth = s.w * k;
	g.lineCap = g.lineJoin = 'round';
	g.beginPath();
	if (n === 1) {
		g.arc(p[0] * k, p[1] * k, g.lineWidth / 2, 0, TAU);
		g.fill();
		return;
	}
	g.moveTo(p[0] * k, p[1] * k);
	for (let i = 1; i < n - 1; i++)
		g.quadraticCurveTo(
			p[i * 2] * k,
			p[i * 2 + 1] * k,
			((p[i * 2] + p[i * 2 + 2]) / 2) * k,
			((p[i * 2 + 1] + p[i * 2 + 3]) / 2) * k,
		);
	g.lineTo(p[n * 2 - 2] * k, p[n * 2 - 1] * k);
	g.stroke();
};
const pics = new Map();
export function stampPic(s, size = 512) {
	const key = [s.k, s.c, s.b, s.t || '', s.f || '', size].join('|');
	let c = pics.get(key);
	if (!c) {
		c = document.createElement('canvas');
		c.width = c.height = size;
		const g = c.getContext('2d');
		g.scale(size / 512, size / 512);
		g.fillStyle = s.c;
		g.textAlign = 'center';
		g.lineJoin = 'round';
		DRAW[s.k]?.(g, s.c, s.b || s.c, s.t, s.f);
		pics.set(key, c);
		let sum = 0;
		for (const q of pics.values()) sum += q.width * q.height;
		for (const [k, q] of pics) {
			if (sum < 4.2e6 || q === c) break;
			sum -= q.width * q.height;
			pics.delete(k);
			q.width = q.height = 0;
		}
	}
	return c;
} // at most 16 MB of stamps
export const forget = () => pics.clear(); // after fonts arrive
const stamp = (g, s, S) => {
	if (!DRAW[s.k]) return;
	const k = S / 1000;
	const w = s.w * k;
	g.translate(s.p[0] * k, s.p[1] * k);
	g.rotate(((s.r || 0) * PI) / 180);
	if (s.m) g.scale(-1, 1);
	g.drawImage(stampPic(s), -w / 2, -w / 2, w, w);
};
const shape = (g, s, S) => {
	const k = S / 1000;
	const [a, b, c, d] = s.p.map(v => v * k);
	g.strokeStyle = g.fillStyle = s.c;
	g.lineWidth = (s.w || 0) * k;
	g.lineCap = 'round';
	g.lineJoin = 'miter';
	g.beginPath();
	if (s.k === 'seg') {
		g.moveTo(a, b);
		g.lineTo(c, d);
		g.lineWidth = Math.max(2, s.w) * k;
		g.stroke();
		return;
	}
	if (s.k === 'box') g.rect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b));
	else g.ellipse((a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2, Math.abs(d - b) / 2, 0, 0, TAU);
	s.w ? g.stroke() : g.fill();
};

function bucket(g, s, S) {
	const im = g.getImageData(0, 0, S, S);
	const d = im.data;
	const u = new Uint32Array(d.buffer);
	const x0 = Math.round((s.p[0] / 1000) * S);
	const y0 = Math.round((s.p[1] / 1000) * S);
	if (x0 < 0 || y0 < 0 || x0 >= S || y0 >= S) return;
	const i0 = (y0 * S + x0) * 4;
	const r = d[i0];
	const gg = d[i0 + 1];
	const b = d[i0 + 2];
	const a = d[i0 + 3];
	const near = i => {
		i *= 4;
		const e = d[i + 3];
		if (Math.abs(e - a) > 96) return false;
		if (a < 32 && e < 128) return true;
		return Math.abs(d[i] - r) + Math.abs(d[i + 1] - gg) + Math.abs(d[i + 2] - b) < 90;
	};
	const m = new Uint8Array(S * S);
	const st = [y0 * S + x0];
	while (st.length) {
		let i = st.pop();
		if (m[i]) continue;
		const y = (i / S) | 0;
		let l = i;
		let q = i;
		const L = y * S;
		const H = L + S - 1;
		while (l > L && !m[l - 1] && near(l - 1)) l--;
		while (q < H && !m[q + 1] && near(q + 1)) q++;
		let up = 0;
		let dn = 0;
		for (let j = l; j <= q; j++) {
			m[j] = 1;
			if (y > 0) {
				const t = !m[j - S] && near(j - S);
				if (t && !up) st.push(j - S);
				up = t;
			}
			if (y < S - 1) {
				const t = !m[j + S] && near(j + S);
				if (t && !dn) st.push(j + S);
				dn = t;
			}
		}
	}
	for (let pass = 2; pass < 4; pass++)
		for (let y = 1; y < S - 1; y++)
			for (let x = 1; x < S - 1; x++) {
				const i = y * S + x;
				if (
					!m[i] &&
					((m[i - 1] && m[i - 1] < pass) ||
						(m[i + 1] && m[i + 1] < pass) ||
						(m[i - S] && m[i - S] < pass) ||
						(m[i + S] && m[i + S] < pass))
				)
					m[i] = pass;
			}
	const n = parseInt(s.c.slice(1), 16);
	const c = ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0;
	for (let i = 0; i < m.length; i++) if (m[i]) u[i] = c;
	g.putImageData(im, 0, 0);
}
// Draws a list into a square of S pixels
export function inkTo(g, list, S, side = 0) {
	for (const s of list || []) {
		if ((s.s || 0) !== side || !s.p?.length) continue;
		g.save();
		if (s.e) g.globalCompositeOperation = 'destination-out';
		s.k === 'fill'
			? bucket(g, s, S)
			: /^(seg|box|oval)$/.test(s.k)
				? shape(g, s, S)
				: s.k
					? stamp(g, s, S)
					: line(g, s, S);
		g.restore();
	}
}
// Which item is under a finger, topmost first. Used by the move tool
export const boxOf = s => {
	if (s.k && !/^(seg|box|oval|fill)$/.test(s.k))
		return [s.p[0] - s.w * 0.42, s.p[1] - s.w * 0.42, s.p[0] + s.w * 0.42, s.p[1] + s.w * 0.42];
	let a = 1e9;
	let b = 1e9;
	let c = -1e9;
	let d = -1e9;
	for (let i = 0; i < s.p.length; i += 2) {
		a = Math.min(a, s.p[i]);
		c = Math.max(c, s.p[i]);
		b = Math.min(b, s.p[i + 1]);
		d = Math.max(d, s.p[i + 1]);
	}
	const w = Math.max(14, (s.w || 0) / 2);
	return [a - w, b - w, c + w, d + w];
};
export const hitInk = (list, side, x, y) => {
	for (let i = list.length - 1; i >= 0; i--) {
		const s = list[i];
		if ((s.s || 0) !== side || s.e || s.k === 'fill') continue;
		const b = boxOf(s);
		if (x < b[0] || y < b[1] || x > b[2] || y > b[3]) continue;
		if (s.k) return i;
		const w = Math.max(26, s.w * 0.7);
		for (let j = 0; j < s.p.length; j += 2) if (Math.hypot(s.p[j] - x, s.p[j + 1] - y) < w) return i;
	}
	return -1;
};

export const PARTS = {
	top: ['Front', 'Back', 'Left sleeve', 'Right sleeve'],
	outer: ['Front', 'Back', 'Left sleeve', 'Right sleeve'],
	legs: ['Front', 'Back'],
	wholehead: ['Front', 'Back', 'Left side', 'Right side'],
	hat: ['Front', 'Back', 'Left side', 'Right side'],
	cape: ['Back'],
	tail: ['Left side', 'Right side'],
};
const SEAM = 0.05;

export function unroll(ps) {
	const n = ps.reduce((a, p) => a + p.n, 0);
	const out = new Float32Array(n * 3);
	const all = [];
	let size = 0.1;
	for (const p of ps) {
		const Q = p.rest || p.pos;
		const L = p.along || lineOf(p);
		const K = L.length / 12;
		const D = (i, k, o) =>
			(Q[i * 3] - L[k * 12]) * L[k * 12 + o] +
			(Q[i * 3 + 1] - L[k * 12 + 1]) * L[k * 12 + o + 1] +
			(Q[i * 3 + 2] - L[k * 12 + 2]) * L[k * 12 + o + 2];
		const S = [0];
		for (let k = 1; k < K; k++)
			S.push(
				S[k - 1] +
					Math.hypot(
						L[k * 12] - L[k * 12 - 12],
						L[k * 12 + 1] - L[k * 12 - 11],
						L[k * 12 + 2] - L[k * 12 - 10],
					),
			);
		const nr = (p.ids || []).map(q => {
			const m = /^tailD*(?:d+:)?(d+)$/.exec(String(q));
			return m ? +m[1] : -1;
		});
		const N = Math.max(1, ...nr);
		const V = new Float32Array(p.n * 3);
		const used = new Set(p.idx);
		const far = new Float32Array(K);
		for (const i of used) {
			let g = 0;
			let m = 0;
			for (let e = i * 4; e < i * 4 + 4; e++) {
				const j = nr[p.si[e]];
				const w = p.sw[e];
				if (w && j >= 0) {
					g += w;
					m += w * j;
				}
			}
			const mid = g ? (m / g / N) * K : K / 2;
			const r = p.along && g ? K * 0.24 : K;
			let k = 0;
			let best = 9;
			for (let q = Math.max(0, Math.floor(mid - r)); q <= Math.min(K - 1, Math.ceil(mid + r)); q++) {
				const d =
					(Q[i * 3] - L[q * 12]) ** 2 +
					(Q[i * 3 + 1] - L[q * 12 + 1]) ** 2 +
					(Q[i * 3 + 2] - L[q * 12 + 2]) ** 2;
				if (d < best) {
					best = d;
					k = q;
				}
			}
			const y = D(i, k, 6);
			const z = -D(i, k, 3);
			V[i * 3] = S[k] + D(i, k, 9);
			V[i * 3 + 1] = Math.PI / 2 - Math.acos(Math.max(-1, Math.min(1, y / (Math.hypot(y, z) || 1))));
			V[i * 3 + 2] = z;
			far[k] = Math.max(far[k], Math.hypot(y, z));
		}

		let R = Array.from(far);
		for (let r = 0; r < 4; r++)
			R = R.map((v, k) => (R[Math.max(0, k - 1)] + v * 2 + R[Math.min(K - 1, k + 1)]) / 4);
		let lo = 9;
		let hi = -9;
		let wide = 0;
		for (const i of used) {
			const x = V[i * 3];
			const q = Math.max(0, Math.min(K - 1.001, (x / (S[K - 1] || 1)) * (K - 1)));
			const k = Math.floor(q);
			const t = R[k] + (R[k + 1] - R[k]) * (q - k);
			V[i * 3 + 1] *= t;
			lo = Math.min(lo, x);
			hi = Math.max(hi, x);
			wide = Math.max(wide, Math.abs(V[i * 3 + 1]));
		}
		size = Math.max(size, (hi - lo) * 1.04, wide * 2 * 1.04);
		all.push([V, (lo + hi) / 2]);
	}
	let at = 0;
	for (const [V, mid] of all)
		for (let i = 0; i < V.length; i += 3) {
			out[at] = (V[i] - mid) / size + 0.5;
			out[at + 1] = V[i + 1] / size + 0.5;
			out[at + 2] = V[i + 2];
			at += 3;
		}
	return out;
}
// A tail that is not made by tailSet of z/creature.js has no line of its own: its joints, joined
function lineOf(p) {
	const Q = p.rest || p.pos;
	const P = (p.addBones || []).map(b => b.at);
	const out = [];
	if (P.length < 2) {
		let lo = [9, 9, 9];
		let hi = [-9, -9, -9];
		for (const i of new Set(p.idx))
			for (let c = 0; c < 3; c++) {
				lo[c] = Math.min(lo[c], Q[i * 3 + c]);
				hi[c] = Math.max(hi[c], Q[i * 3 + c]);
			}
		const m = lo.map((v, c) => (v + hi[c]) / 2);
		P.splice(0, 9, [m[0], m[1], hi[2]], [m[0], m[1], lo[2]]);
	}
	let U = [0, 1, 0];
	for (let i = 1; i < P.length; i++) {
		const d = P[i].map((v, c) => v - P[i - 1][c]);
		const l = Math.hypot(...d) || 1;
		const T = d.map(v => v / l);
		const k = U[0] * T[0] + U[1] * T[1] + U[2] * T[2];
		const u = U.map((v, c) => v - T[c] * k);
		const m = Math.hypot(...u) || 1;
		U = u.map(v => v / m);
		const S = [U[1] * T[2] - U[2] * T[1], U[2] * T[0] - U[0] * T[2], U[0] * T[1] - U[1] * T[0]];
		for (let j = i > 1 ? 1 : 0; j <= 8; j++)
			out.push(...P[i - 1].map((v, c) => v + (d[c] * j) / 8), ...S, ...U, ...T);
	}
	return Float32Array.from(out);
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const inkHere =
	'vec4 d = texture2D(tDecal, (vec2(mod(pt, 2.), 1. - floor(pt * .5)) + mu) * .5); c = toL(toS(c) * (1. - d.a) + d.rgb);';
export function area(slot, J, c) {
	if (slot === 'tail' && c?.o?.roll && c.s !== 'puff' /* a ball has no length to go along */)
		return { roll: 1, box: 1, y: 0, size: 1 };
	if (slot === 'hat') {
		const h = J[H('C_Head')];
		return { head: [0, h[1] + 0.15, h[2] - 0.004], any: 1, y: h[1] + 0.15, size: 0.44, z: h[2] - 0.004 };
	}
	if (slot === 'cape') {
		const a = J[H('C_Neck')][1] + 0.04;
		const b = J[H('L_LowerLeg')][1] - 0.16;
		const y = (a + b) / 2;
		const z = J[H('C_Chest')][2];
		return { box: [0, y, z], mode: 'z', size: a - b, y, z };
	}
	if (slot === 'tail') {
		const h = J[H('C_Hips')];
		return { box: [0, h[1] + 0.05, h[2] - 0.4], mode: 'x', size: 0.86, y: h[1] + 0.05, z: h[2] - 0.4 };
	}
	if (slot === 'wholehead') {
		const h = J[H('C_Head')];
		return { head: [0, h[1] + 0.084, h[2] + 0.004], y: h[1] + 0.084, size: 0.42, z: h[2] + 0.004 };
	}
	const y = n => J[H(n)][1];
	const s = J[H('L_UpperArm')];
	const w = J[H('L_Hand')];
	const z = J[H('C_UpperChest')][2] - 0.004;
	const span =
		slot === 'legs'
			? [y('C_Hips') + 0.1, y('L_Foot') - 0.03]
			: slot === 'outer'
				? [y('C_Neck') + 0.03, y('C_Hips') - 0.16]
				: [y('C_Neck') + 0.015, y('C_Hips') - 0.13];
	return {
		y: (span[0] + span[1]) / 2,
		size: span[0] - span[1],
		z: slot === 'legs' ? J[H('L_UpperLeg')][2] - 0.004 : z,
		arms: slot !== 'legs',
		s,
		x0: s[0] - 0.02,
		len: w[0] - s[0] + 0.05,
	};
}
// Where a point of the garment lies: [part, x, y] with x and y 0 to 1, y up
export function flat(A, [x, y, z]) {
	if (A.box) {
		const X = x - A.box[0];
		const Y = (y - A.box[1]) / A.size + 0.5;
		const Z = z - A.box[2];
		return A.mode === 'z'
			? [0, -X / A.size + 0.5, Y]
			: X > 0
				? [0, -Z / A.size + 0.5, Y]
				: [1, Z / A.size + 0.5, Y];
	}
	if (A.head) {
		const q = [x - A.head[0], y - A.head[1], z - A.head[2]];
		const s = Math.abs(q[0]) > Math.abs(q[2]) * 1.02;
		const p = s ? (q[0] > 0 ? 2 : 3) : q[2] > 0 ? 0 : 1;
		return [p, [q[0], -q[0], -q[2], q[2]][p] / A.size + 0.5, q[1] / A.size + 0.5];
	}
	const ax = Math.abs(x);
	if (A.arms && ax - (A.s[0] + 0.01) - Math.max(0, A.s[1] + 0.05 - y) * 0.3 > 0 && y > A.s[1] - 0.22) {
		const a = Math.atan2(z - A.s[2], y - A.s[1]) * (x > 0 ? -1 : 1);
		return [x > 0 ? 2 : 3, 0.5 + (a * SEAM) / A.len, 1 - (ax - A.x0) / A.len];
	}
	const bk = z < A.z;
	return [bk ? 1 : 0, (bk ? -x : x) / A.size + 0.5, (y - A.y) / A.size + 0.5];
}
export const inkGLSL = (A, more = '') => {
	const f = v => (+v).toFixed(4);
	if (A.roll)
		return ` if (gl_FrontFacing) { float pt = vE.z > 0. ? 0. : 1.; vec2 mu = vec2(vE.z > 0. ? vE.x : 1. - vE.x, vE.y); if (min(mu.x, mu.y) > .003 && max(mu.x, mu.y) < .997) { ${inkHere} } if (uDec.x > .5 && abs(pt + 1. - uDec.x) > .5) { c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), .5) * .45; } }`;
	if (A.box)
		return ` if (gl_FrontFacing) { vec3 q = R - vec3(${A.box.map(f).join(', ')}); ${A.mode === 'z' ? 'float pt = 0.; vec2 mu = vec2(-q.x, q.y)' : 'float pt = q.x > 0. ? 0. : 1.; vec2 mu = vec2(q.x > 0. ? -q.z : q.z, q.y)'} / ${f(A.size)} + .5; if (min(mu.x, mu.y) > .003 && max(mu.x, mu.y) < .997) { vec4 d = texture2D(tDecal, (vec2(mod(pt, 2.), 1. - floor(pt * .5)) + mu) * .5); c = toL(toS(c) * (1. - d.a) + d.rgb); } if (uDec.x > .5 && abs(pt + 1. - uDec.x) > .5) { c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), .5) * .45; } }`;
	if (A.head)
		return ` if (${A.any ? 'true' : 'gl_FrontFacing && int(vG + .5) == 0'}) { vec3 q = R - vec3(${A.head.map(f).join(', ')}); bool sd = abs(q.x) > abs(q.z) * 1.02; float pt = sd ? (q.x > 0. ? 2. : 3.) : (q.z > 0. ? 0. : 1.); vec2 mu = vec2(pt < .5 ? q.x : pt < 1.5 ? -q.x : pt < 2.5 ? -q.z : q.z, q.y) / ${f(A.size)} + .5; if (min(mu.x, mu.y) > .003 && max(mu.x, mu.y) < .997) { vec4 d = texture2D(tDecal, (vec2(mod(pt, 2.), 1. - floor(pt * .5)) + mu) * .5); c = toL(toS(c) * (1. - d.a) + d.rgb); } if (uDec.x > .5 && abs(pt + 1. - uDec.x) > .5) { c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), .5) * .45; } }`;
	return ` if (gl_FrontFacing) { float ax = abs(R.x), pt; vec2 mu; if (${f(A.arms ? 1 : 0)} > .5 && ax - ${f(A.s[0] + 0.01)} - max(0., ${f(A.s[1] + 0.05)} - R.y) * .30 > 0. && R.y > ${f(A.s[1] - 0.22)}) { pt = R.x > 0. ? 2. : 3.; mu = vec2(.5 + atan(R.z - ${f(A.s[2])}, R.y - ${f(A.s[1])}) * (R.x > 0. ? -1. : 1.) * ${f(SEAM / A.len)}, 1. - (ax - ${f(A.x0)}) / ${f(A.len)}); } else { pt = step(R.z, ${f(A.z)}); mu = vec2((pt > .5 ? -R.x : R.x), R.y - ${f(A.y)}) / ${f(A.size)} + .5; } ${more}
 if (min(mu.x, mu.y) > .003 && max(mu.x, mu.y) < .997) { vec4 d = texture2D(tDecal, (vec2(mod(pt, 2.), 1. - floor(pt * .5)) + mu) * .5); c = toL(toS(c) * (1. - d.a) + d.rgb); } if (uDec.x > .5 && abs(pt + 1. - uDec.x) > .5) { c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), .5) * .38; } }`;
};
export function sideCanvas(list, side, S = 1024, cv = document.createElement('canvas')) {
	if (cv.width !== S) cv.width = cv.height = S;
	const g = cv.getContext('2d', { willReadFrequently: true });
	g.setTransform(1, 0, 0, 1, 0, 0);
	g.clearRect(0, 0, S, S);
	inkTo(g, list, S, side);
	return cv;
}
export function areaCanvas(list, S = 1024, cv = document.createElement('canvas')) {
	if (cv.width !== S * 2) cv.width = cv.height = S * 2;
	const g = cv.getContext('2d');
	g.clearRect(0, 0, S * 2, S * 2);
	const half = take(S);
	for (const p of [0, 1, 2, 3])
		if ((list || []).some(s => (s.s || 0) === p)) {
			sideCanvas(list, p, S, half);
			g.drawImage(half, (p % 2) * S, (p >> 1) * S, S, S);
		}
	give(half);
	return cv;
}
