// Things worn over an outfit: aprons (hoods and short capes follow)
import { TAU, PI } from '../js/geo.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { sway, hang, pullLine } from './wear.js';
import { R } from './gear.js';
import { furRoll } from './furtrim.js';
import { raiseHood } from './hood.js';
import { KIT, CLOTHKIT, figure, layOutside } from './trim.js';
const { sin, cos, abs, min, max, round, floor, ceil, hypot, atan2 } = Math;
const { norm, Kit, M, S, based, TRUNK, band, spot, stud, bowOn, ribbon, shoulderPath, FACE, finish, it } =
	KIT;
const METAL = R(5);
const { folds, foldAt, painted, hides, within, ribbonEnd, waistY, sleeveGap, sitJoints, lapJoints } =
	CLOTHKIT;

// aprons The mesh is laid out here already as fine as it has to be
const asCut = (c, key, reg, layer, more) =>
	Object.assign(finish(c, 'gloves', reg, layer, {}, more), { key, name: key + '_CLOTH' });
const LAY = 4.45; // over the top and the skirt, under belts and coats
// A coat or jacket worn over it: whatever it closes over is left out, so nothing can show through
const shut = (q, y) => {
	let hem = 9;
	for (const v of q.idx) hem = min(hem, q.base[v * 3 + 1]);
	return hem < y - 0.16 && q.cover(0, y, 0.3, false) > -0.02 ? hem : 9;
};
const beneath = (p, low, room = 0.035) => {
	const C = (ctx.list || []).filter(q => q.key === 'outer' && q.cover);
	if (!C.length) return p;
	const B = p.base;
	const D = new Float32Array(p.n).fill(-9);
	const T = [];
	const hem = C.reduce((h, q) => min(h, shut(q, low - 0.02)), 9);
	for (const v of p.idx)
		if (D[v] === -9)
			D[v] = C.reduce((m, q) => max(m, q.cover(B[v * 3], B[v * 3 + 1], B[v * 3 + 2], false)), -0.2);
	for (let i = 0; i < p.idx.length; i += 3) {
		const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
		const y = B[a * 3 + 1];
		if (y < low + 0.035 && y > hem + 0.02) continue;
		if ((D[a] + D[b] + D[c]) / 3 <= (B[a * 3 + 1] < low ? 0.01 : room)) T.push(a, b, c);
	}
	p.idx = T;
	return p;
};
// A gathered edge along a strap: it stands off to the outside and dies away at both ends
const frill = (c, r, sd, w, n) => {
	const nu = n * 4;
	const Z = [];
	const at = i => (Z[i] ||= (z => ({ z, b: z.map(0, 0, 0) }))(r.spot(lerp(0.012, r.T - 0.012, i / nu))));
	c.sheet({
		nu,
		nv: 1,
		inn: 'all',
		solid: 1,
		th: 0.0022,
		sg: 1,
		r: 6,
		ri: 6,
		c: null,
		w: (p, u) => c.wt(at(round(u * nu)).b, 'trunk'),
		P: (u, v) => {
			const { z, b } = at(round(u * nu));
			const e = sin(PI * clamp(u, 0.02, 0.98)) ** 0.5;
			const k = 1 - v;
			return based(
				z.map(0, -sd * (0.004 + w * k * e), 0.006 + 0.01 * k * e + 0.0038 * sin(u * n * TAU) * k * e),
				b,
			);
		},
	});
};
// Cut once everything else is on, so it knows the coat and the sleeves really worn
const last =
	make =>
	(J, o = {}) =>
		!ctx.late && ctx.list ? [{ later: () => make(J, o).map(p => ({ ...p, key: undefined })) }] : make(J, o);

const close = F =>
	F.flatMap((f, i) => {
		const g = F[i + 1];
		if (!g) return [f];
		const a = f[0] + f[1];
		const b = g[0] + g[1];
		const n = Math.max(1, Math.ceil((b - a) / 0.11));
		return Array.from({ length: n }, (_, k) =>
			k ? [lerp(f[0], g[0], k / n), lerp(f[1], g[1], k / n), lerp(f[2], g[2], k / n), f[3]] : f,
		);
	});
const apron = kind =>
	last((J, o) => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const maid = kind === 'maid';
		const y0 = waistY(m) + 0.008;
		const w = maid ? 0.034 : 0.028;
		const y1 = lerp(m.crotch - 0.02, m.kn[1] + 0.02, clamp((maid ? 0.34 : 0.55) + S(o, 'len') * 0.45));
		const A = (maid ? 1.02 : 1.16) + S(o, 'width') * 0.22;
		const z = maid ? 1 : 0.72;
		const hem = a =>
			y1 + (maid ? 0.085 * smooth(0.25, 1, abs(a) / A) ** 1.6 : 0.016 * smooth(0.8, 1, abs(a) / A));
		const FO = close(folds(-A, A, 4, 0.055, 1, 0.045));
		const nu = FO.length - 1;
		const nv = 10;
		const sw = sway(m, 'apron', {
			n: 7,
			y1,
			a0: -A,
			a1: A,
			free: 0.5,
			mid: 0.14,
			rad: (a, y) => P.at(a, y, 0.014),
		});
		const pl = (ctx.list || []).some(p => p.key === 'legs' && p.skirt) ? 0.0025 : 0;
		const k = (a, q, fo = 0) => 0.005 + (0.005 + pl) * q ** 0.85 - 0.001 * fo * smooth(-0.1, 0.6, q);
		c.sheet({
			nu,
			nv,
			pat: 0.84,
			inn: 'all',
			th: 0.003,
			sg: 0,
			ri: 2,
			r: (u, v) =>
				!maid && (v < 1 / nv || u < 1 / nu || u > 1 - 1 / nu) ? 6 : painted(FO, u) && v > 0.3 ? 7 : 0,
			c: v => P.mid(lerp(y1, y0, v)),
			w: p => sw.w(p),
			P: (u, v) => {
				const [a, fo] = foldAt(FO, round(u * nu), smooth(1, 0.1, v));
				const y = lerp(hem(a), y0, round(v * nv) === 1 ? 0.045 : v);
				return based(P.at(a, y, k(a, 1 - v, fo)), P.at(a, y, 0));
			},
		});
		if (maid) {
			const n = 12;
			const nu = n * 4;
			c.sheet({
				nu,
				nv: 1,
				inn: 'all',
				solid: 1,
				th: 0.0022,
				sg: 0,
				r: 6,
				ri: 6,
				c: () => P.mid(y1),
				w: p => sw.w(p),
				P: (u, v) => {
					const a = lerp(-A, A, u) * 1.01;
					const e = 1 - v;
					const y = hem(a) + 0.012 - 0.036 * e;
					return based(P.at(a, y, 0.0075 + 0.008 * e + 0.0042 * sin(u * n * TAU) * e), P.at(a, y, 0));
				},
			});
		}
		if (o.pocket !== 0)
			for (const sd of maid ? [1] : [1, -1]) {
				const nu = 6;
				const nv = 4;
				const a0 = maid ? 0.56 : 0.46;
				const W = 0.21;
				const yP = lerp(y0, y1, maid ? 0.34 : 0.36);
				const H1 = min(0.085, (y0 - y1) * 0.3);
				c.sheet({
					nu,
					nv,
					inn: 'all',
					solid: 1,
					th: 0.0024,
					sg: 0,
					ri: 0,
					r: (u, v) => (v > 1 - 1.5 / nv ? 6 : 0),
					c: () => P.mid(yP),
					w: p => sw.w(p),
					P: (u, v) => {
						const e = u * 2 - 1;
						const a = sd * a0 + e * W * lerp(0.86, 1, smooth(0, 0.4, v));
						const y = yP - H1 * (1 - v) - 0.01 * (1 - v) * (1 - e * e);
						const l = 0.003 + 0.0036 * smooth(0, 0.25, min(min(u, 1 - u) * 1.6, v + 0.02)) * (0.6 + 0.4 * v);
						return based(P.at(a, y, k(a, (y0 - y) / (y0 - y1)) + l), P.at(a, y, 0));
					},
				});
			}
		band(c, P, { t: y0, w, k: 0.0068, th: 0.0036, r: 6, nu: 32, cinch: 0 });
		const tie = o.bow !== 0 && !(ctx.list || []).some(q => q.ring?.back);
		const E = !tie
			? []
			: [1, -1].map(sd =>
					ribbonEnd(m, c, P, 'apron' + (sd > 0 ? 'a' : 'b'), {
						a: PI - sd * 0.06,
						y: y0,
						L: (maid ? 0.27 : 0.19) * (sd > 0 ? 1 : 0.86),
						w: 0.034 * z,
						da: -sd * 0.2,
						k: 0.0125,
						r: 6,
					}),
				);
		if (tie) bowOn(spot(c, P, PI, y0 + 0.003), 0.105 * z, 0.048 * z, 0.0085, 6);
		const L0 = ctx.list || [];
		const side = L0.some(p => (p.key === 'legs' && p.skirt) || (p.key === 'top' && p.addBones?.length))
			? 0.014
			: 0.045;
		const out = [
			asCut(c, 'apron', 'trunk', LAY, {
				win: 0.003,
				hull: 1,
				fall: 0.8,
				climb: 1.6,
				even: [0, 2],
				cling: 1,
				inside: 1,
				loose: 1,
				cinch: [y0, w / 2],
				...hides(m, (a, y) => within(a, y, -A, A, hem(a), y0, side, side)),
				lap: { key: 'apron', top: y0 - w / 2, hip: m.J ? m.J[H('L_UpperLeg')] : J[H('L_UpperLeg')] },
				...(E.length ? { press: 'apron', ribbon: 1, deep: maid ? 0.12 : 0 } : {}),
				addBones: [
					...lapJoints('apron').addBones,
					...sw.more.addBones,
					...E.flatMap(e => e.addBones).map(b =>
						b.parent === H('C_Hips') ? { ...b, parent: 'sit_apronC' } : b,
					),
					...(E.length ? sitJoints('apron').addBones : []),
				],
				springs: [
					...lapJoints('apron').springs,
					...sw.more.springs,
					...E.flatMap(e => e.springs),
					...(E.length ? sitJoints('apron').springs : []),
				],
			}),
		];
		if (kind === 'waist') return out.map(p => beneath(p, y0 - 0.02)).filter(p => p.idx.length);
		const d = new Kit(m);
		const face = FACE(m);
		const yT = m.uc[1] - (maid ? 0.012 : 0.026) + S(o, 'high') * 0.028;
		const wT = maid ? 0.078 : 0.07;
		const wB = maid ? 0.064 : 0.104;
		const bu = 12;
		const bv = 8;
		const G = [];
		const id = (u, v) => round(u * bu) * 99 + round(v * bv);
		d.sheet({
			nu: bu,
			nv: bv,
			inn: 'all',
			solid: 1,
			th: 0.003,
			sg: 0,
			ri: 0,
			r: (u, v) => (v > 1 - 1 / bv || (!maid && (u < 1 / bu || u > 1 - 1 / bu)) ? 6 : 0),
			c: () => P.mid(m.ch[1]),
			w: (p, u, v) => d.wt(G[id(u, v)], 'trunk'),
			P: (u, v) => {
				const i = round(u * bu);
				const e = (i === 1 ? 0.075 : i === bu - 1 ? 0.925 : u) * 2 - 1;
				const y = lerp(
					y0 - 0.004,
					yT - (maid ? 0.01 * (1 - e * e) : 0),
					round(v * bv) === bv - 1 ? 0.925 : v,
				);
				const b = (G[id(u, v)] ||= face(e * lerp(wB, wT, smooth(0, 0.8, v)), y, 0).p);
				const z0 = P.mid(y)[2];
				const l = 1 + 0.0058 / (Math.hypot(b[0], b[2] - z0) || 1);
				return based([b[0] * l, y, z0 + (b[2] - z0) * l], b);
			},
		});
		for (const sd of [1, -1]) {
			const r = ribbon(
				d,
				shoulderPath(
					m,
					sd * (wT - 0.012),
					yT - 0.02,
					sd * 0.078,
					maid || o.back === 'h' ? sd * 0.058 : -sd * 0.05,
					y0,
				),
				{ w: maid ? 0.017 : 0.018, k: sd > 0 ? 0.0068 : 0.0056, th: 0.0032, r: maid ? 0 : 6 },
			);
			if (maid) frill(d, r, sd, 0.03, 9);
			else {
				const Z = r.spot(0.012);
				Z.add(q => stud(q, Z, 0, 0, 0.0072, 0.0056, 5));
			}
		}
		const under = (x, y, z, skin) =>
			z < P.mid(y)[2]
				? -1
				: (skin === false ? 0 : -0.008) +
					min(
						lerp(wB, wT, smooth(0, 0.8, (y - y0) / (yT - y0))) - abs(x) - 0.018,
						y - y0 + 0.01,
						yT - y - 0.024,
					);
		out.push(
			asCut(d, 'apron', 'trunk', LAY - 0.02, {
				win: 0.008,
				hull: 1,
				crest: 1,
				cling: 2,
				even: 0,
				inside: 1,
				cover: under,
				hide: under,
			}),
		);
		return out.map(p => beneath(p, y0 - 0.02)).filter(p => p.idx.length);
	});
const WHITE = ['#f6f3ea', '#e9e2d2', '#cfc6b4', '#ffffff', '#c9ccd6'];
const CANVAS = ['#5a7a6a', '#c9a066', '#3f574b', '#ffffff', '#d8b25a'];
const BOW = { bow: ['Bow', 'toggle', 1] };
const POCKET = { pocket: ['Pocket', 'toggle', 1] };
const HIGH = { high: ['Bib height', -1, 1, 0] };
export const COVERS = {
	apron: {
		waist: it('Waist apron', apron('waist'), 'len width', CANVAS, { ...POCKET, ...BOW }),
		bib: it('Bib apron', apron('bib'), 'len width', CANVAS, {
			...HIGH,
			back: [
				'Straps',
				[
					['x', 'Crossed'],
					['h', 'Straight'],
				],
				'x',
			],
			...POCKET,
			...BOW,
		}),
		maid: it('Frilled apron', apron('maid'), 'len width', WHITE, { ...HIGH, ...POCKET, ...BOW }),
	},
};

// capes One cut for all of them
const NB = 48;
const STEP = 0.02;
const shapeOf = (F, o) => {
	const u = F.unit;
	const yT = F.nk[1] + (F.roll ? -0.006 : 0.028) * u;
	const yS = F.sh[1] - 0.035 * u;
	const y1 = min(o.hem(F), yS - 0.05 * u);
	const n = ceil((yS - y1) / STEP) + 2;
	const R = [];
	const fl = o.flare * u * (o.bell ? 1.5 : 1);
	const W0 = F.sh[0] + F.arm * lerp(1.06, 1.14, max(0, o.firm)) + 0.016 * u;
	for (let i = 0; i < n; i++) {
		const y = yS - i * STEP;
		const dn = clamp((yS - y) / max(0.12, 0.8 * u));
		const wide =
			W0 +
			((o.back ? 0.02 : o.drape ? 0.028 : 0.075) * u + F.arm * 0.2 * (1 - max(0, o.firm))) *
				smooth(0, 0.22 * u, yS - y) +
			(o.back ? 0 : (o.drape ? 0.012 : 0.045) * u * smooth(0.16 * u, 0.46 * u, yS - y)) +
			fl * dn;
		const row = (R[i] = new Float32Array(NB));
		for (let b = 0; b < NB; b++) {
			const a = (b / NB) * TAU;
			const body = F.r(a, y);
			const deep =
				F.r(cos(a) > 0 ? 0 : PI, y) +
				0.012 * u +
				fl * 0.7 * dn +
				(o.back || cos(a) < 0 ? 0 : 0.085 * u * smooth(0.08 * u, 0.34 * u, yS - y));
			const e = (abs(sin(a) / wide) ** 2.9 + abs(cos(a) / deep) ** 2.9) ** (-1 / 2.9);
			const pk = F.pack
				? max(
						F.pack(a, y),
						F.pack(a, y + 0.02),
						F.pack(a, y - 0.02),
						F.pack(a - 0.13, y) * 0.97,
						F.pack(a + 0.13, y) * 0.97,
					)
				: 0;
			row[b] = max(
				e,
				body + lerp(0.009, 0.015, smooth(yS - 0.2 * u, yS, y)),
				pk ? pk + 0.014 : 0,
				i ? R[i - 1][b] - STEP * (o.bell ? -0.04 : 0.04) : 0,
			);
		}
	}
	for (let t = 0; t < 2; t++)
		for (const r of R) {
			const c = r.slice();
			for (let b = 0; b < NB; b++)
				r[b] = max(c[b] - 0.001, (c[b] * 2 + c[(b + 1) % NB] + c[(b + NB - 1) % NB]) / 4);
		}
	const at = (a, y) => {
		const f = clamp((yS - y) / STEP, 0, n - 1.001);
		const i = floor(f);
		const g = ((((a / TAU) % 1) + 1) % 1) * NB;
		const b = floor(g) % NB;
		const d = (b + 1) % NB;
		const t = g - floor(g);
		return lerp(lerp(R[i][b], R[i][d], t), lerp(R[i + 1][b], R[i + 1][d], t), f - i);
	};
	const qs = clamp((0.15 * u) / max(0.15 * u, yT - y1), 0.1, 0.46);
	const raw = (a, q, f = 0) => {
		let y;
		let r;
		if (q < qs) {
			const p = ((q / qs) * PI) / 2;
			const t = q / qs;
			const g = max(0, o.firm);
			y = lerp(yT, yS, lerp(t ** 1.35, 1 - cos(p), g));
			r = lerp(
				min(max(F.r(a, yT), 0.045 * u), 0.1 * u) + 0.01 * u,
				at(a, yS),
				lerp(t ** 0.92, sin(p) ** 0.8, g),
			);
		} else {
			y = lerp(yS, y1, (q - qs) / (1 - qs));
			r = at(a, y);
		}
		r = max(
			r *
				(1 -
					(o.drape ? min(o.fold, (0.045 * u) / max(0.1, r)) : o.fold) *
						f *
						(o.drape
							? smooth(qs * 0.75, qs + 0.3, q)
							: smooth(qs * (o.bell ? 2 : 0.5), o.bell ? 1 : 0.85, q))),
			q > qs ? F.r(a, y) + 0.007 : 0,
		);
		const z0 = F.z(y);
		let x = r * sin(a);
		let z = z0 + r * cos(a);
		if (q < qs * 1.8 || y > F.sh[1] - 0.1 * u) {
			const s = x < 0 ? -1 : 1;
			const dx = abs(x) - F.sh[0];
			const dy = max(0, y - F.sh[1]);
			const dz = z - F.sh[2];
			const l = hypot(dx, dy, dz) || 1e-6;
			const need = F.arm * 1.1 + 0.019 * u;
			if (l < need && (dx > -0.02 || dy > 0)) {
				const k = need / l;
				if (dy > 0) y = F.sh[1] + dy * k;
				x = s * (F.sh[0] + dx * (dx > 0 ? k : 1));
				z = F.sh[2] + dz * (dy > 0 ? 1 : k);
			}
			const Y = abs(x) < F.sh[0] * 0.72 ? F.top?.(x, z) : undefined;
			if (Y !== undefined && y < Y + 0.014 && q < qs) y = min(Y + 0.014, y + 0.06 * u);
		}
		return [x, y, z];
	};

	const qe = min(0.8, qs * 2.1);
	const M = 36;
	const TAB = [];
	const RAW = [];
	const I0 = [];
	for (let b = 0; b < NB; b++) {
		const a = (b / NB) * TAU;
		const W = [];
		for (let j = 0; j <= M; j++) {
			const p = raw(a, (qe * j) / M);
			W.push([hypot(p[0], p[2] - F.z(p[1])), p[1]]);
		}
		let i0 = 0;
		while (i0 < M - 4 && yT - W[i0][1] < 0.045 * u) i0++;
		const H = [];
		for (let j = i0; j <= M; j++) {
			const c = W[j];
			while (H.length > 1) {
				const [p, q] = [H[H.length - 2], H[H.length - 1]];
				if ((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]) >= 0) H.pop();
				else break;
			}
			H.push(c);
		}
		/* back to even steps along the thread */ const L = [0];
		for (let i = 1; i < H.length; i++) L.push(L[i - 1] + hypot(H[i][0] - H[i - 1][0], H[i][1] - H[i - 1][1]));
		const m = M - i0;
		const all = L[L.length - 1];
		let k = 0;
		let V = [];
		for (let j = 0; j <= m; j++) {
			const d = (all * j) / m;
			while (k < L.length - 2 && L[k + 1] < d) k++;
			const t = clamp((d - L[k]) / (L[k + 1] - L[k] || 1));
			V.push([lerp(H[k][0], H[k + 1][0], t), lerp(H[k][1], H[k + 1][1], t)]);
		}
		for (let t = 0; t < 14; t++)
			V = V.map((v, j) =>
				j && j < m
					? [(V[j - 1][0] + v[0] * 2 + V[j + 1][0]) / 4, (V[j - 1][1] + v[1] * 2 + V[j + 1][1]) / 4]
					: v,
			);
		TAB.push([...W.slice(0, i0), ...V]);
		RAW.push(W);
		I0.push(i0);
	}
	for (let t = 0; t < 4; t++)
		for (let j = 0; j < M; j++) {
			const R0 = TAB.map(c => c[j]);
			const k = 0.5 * (1 - (j / M) ** 2);
			for (let b = 0; b < NB; b++) {
				const l = R0[(b + NB - 1) % NB];
				const r = R0[(b + 1) % NB];
				const c = R0[b];
				TAB[b][j] = [lerp(c[0], (l[0] + r[0]) / 2, k), lerp(c[1], (l[1] + r[1]) / 2, k)];
			}
		}
	for (let b = 0; b < NB; b++) {
		const V = TAB[b];
		const W = RAW[b];
		const i0 = I0[b];
		const nor = V.map((_, j) => {
			const p = V[max(0, j - 1)];
			const q = V[min(M, j + 1)];
			const l = hypot(q[0] - p[0], q[1] - p[1]) || 1;
			return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
		});
		let D = V.map((v, j) => {
			if (j < i0 || j === M) return 0;
			let d = 0;
			for (let i = i0; i <= M; i++) {
				const x = W[i][0] - v[0];
				const y = W[i][1] - v[1];
				const n = nor[j];
				const al = x * n[0] + y * n[1];
				const si = abs(x * n[1] - y * n[0]);
				if (si < 0.02 * u) d = max(d, al);
			}
			return min(d, 0.06 * u);
		});
		D = D.map((_, j) => max(D[max(0, j - 1)], D[j], D[min(M, j + 1)]));
		for (let t = 0; t < 3; t++) D = D.map((d, j) => (D[max(0, j - 1)] + 2 * d + D[min(M, j + 1)]) / 4);
		D[M] = 0;
		TAB[b] = V.map((v, j) => [v[0] + nor[j][0] * D[j], v[1] + nor[j][1] * D[j]]);
	}
	return {
		yT,
		yS,
		y1,
		qs,
		at: (a, q, f = 0) => {
			if (q >= qe) return raw(a, q, f);
			const g = ((((a / TAU) % 1) + 1) % 1) * NB;
			const b = floor(g) % NB;
			const t = g - floor(g);
			const h = clamp(q / qe) * M;
			const i = min(M - 1, floor(h));
			const w = h - i;
			const A = TAB[b];
			const B = TAB[(b + 1) % NB];
			const v = c => lerp(lerp(A[i][c], A[i + 1][c], w), lerp(B[i][c], B[i + 1][c], w), t);
			const y = v(1);
			const r =
				v(0) *
				(1 -
					(o.drape ? min(o.fold, (0.045 * u) / max(0.1, v(0))) : o.fold) *
						f *
						(o.drape
							? smooth(qs * 0.75, qs + 0.3, q)
							: smooth(qs * (o.bell ? 2 : 0.5), o.bell ? 1 : 0.85, q)));
			return [r * sin(a), y, F.z(y) + r * cos(a)];
		},
	};
};

const flatSleeves = (p, list, J) => {
	const S = list.filter(e => e.key === 'sleeves' && e.idx.length);
	if (!S.length || !p.pos) return;
	const hip = J[H('C_Hips')];
	const u = J[H('C_Head')][1] / 1.4;
	for (const sd of [1, -1]) {
		const T = sd > 0 ? 'L' : 'R';
		const E = J[H(T + '_LowerArm')];
		const W = J[H(T + '_Hand')];
		const A = J[H(T + '_UpperArm')];
		if (!E || !W) continue;
		let low = 9;
		for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i] * sd > 0.1 * u) low = min(low, p.pos[i + 1]);
		if (low > hip[1] + 0.06 * u) continue;
		const lie = (d, a, m) =>
			d <= a ? [d, 1] : [a + (m - a) * (1 - Math.exp(-(d - a) / (m - a))), Math.exp(-(d - a) / (m - a))];
		for (const e of S) {
			const X = (e.pos = e.pos.slice());
			const N = (e.nor = e.nor.slice());
			for (let i = 0; i < X.length; i += 3) {
				if ((X[i] - A[0] * 0.6) * sd < 0) continue;
				const far = (X[i] - E[0]) * sd > 0;
				const a = far ? E : A;
				const b = far ? W : E;
				const t = (X[i] - a[0]) / (b[0] - a[0] || 1);
				const cy = a[1] + (b[1] - a[1]) * t;
				const cz = a[2] + (b[2] - a[2]) * t;
				const [dy, gy] = lie(X[i + 1] - cy, 0.034 * u, 0.06 * u);
				const [db, gb] = lie(cz - X[i + 2], 0.038 * u, 0.055 * u);
				X[i + 1] = cy + dy;
				X[i + 2] = cz - db;
				if (gy < 1 || gb < 1) {
					const ny = N[i + 1] / max(0.25, gy);
					const nz = N[i + 2] / max(0.25, gb);
					const l = Math.hypot(N[i], ny, nz) || 1;
					N[i] /= l;
					N[i + 1] = ny / l;
					N[i + 2] = nz / l;
				}
			}
		}
	}
};
const place = (a, q, f) => [sin(a) * (1 + f), q, cos(a) * (1 + f)];
const settleCape = o => (p, list, J) => {
	flatSleeves(p, list, J);
	for (const e of list)
		if (/^(top|outer)$/.test(e.key) && e.hold && e.idx.length) {
			const Q = e.base || e.rest;
			const nk = J[H('C_Neck')];
			const X1 = (e.pos = e.pos.slice());
			const C = new Float32Array(e.n).fill(-9);
			for (const v of new Set(e.idx))
				if (e.hold[v]) {
					const i = v * 3;
					const c = (C[v] = o.up ? 9 : (p.cover?.(Q[i], Q[i + 1], Q[i + 2], false) ?? -9));
					const k = smooth(-0.03, 0.006, c);
					if (k) {
						X1[i] *= 1 - 0.2 * k;
						X1[i + 1] -= 0.02 * k;
						X1[i + 2] = nk[2] + (X1[i + 2] - nk[2]) * (1 - 0.2 * k);
					}
				}
			e.idx = e.idx.filter((_, i) => {
				const t = i - (i % 3);
				return !(C[e.idx[t]] > 0.012 && C[e.idx[t + 1]] > 0.012 && C[e.idx[t + 2]] > 0.012);
			});
		}
	p.settle = null;
	const u = J[H('C_Head')][1] / 1.4;
	const y1 = o.hem({
		nk: J[H('C_Neck')],
		sh: J[H('L_UpperArm')],
		kn: J[H('L_LowerLeg')],
		an: J[H('L_Foot')],
		up: J[H('L_UpperLeg')],
		unit: u,
	});
	const F = figure(
		p,
		p.hold || o.up ? list : list.filter(e => e.key !== 'neck' || e.inCape),
		J,
		y1 - 0.04,
		J[H('C_Neck')][1] + 0.05,
	);
	const P2 = shapeOf(
		Object.assign(F, {
			unit: min(1, u),
			roll:
				!p.hold &&
				!o.up &&
				list.some(
					e =>
						e.key === 'neck' &&
						!e.inCape &&
						e.idx.length &&
						e.idx.some(v => abs(e.pos[v * 3]) > 0.075 * u && e.pos[v * 3 + 1] > J[H('C_Neck')][1] - 0.05 * u),
				),
		}),
		o,
	);
	const P1 = o.first;
	const B = p.base;
	const Q = p.rest;
	const X = p.pos;
	const N0 = p.nor0 || p.nor;
	const memo = new Map();
	const old = new Float32Array(X.length);
	for (let i = 0; i < p.n * 3; i += 3) {
		const k = B[i] + '|' + B[i + 1] + '|' + B[i + 2];
		let e = memo.get(k);
		if (!e) {
			const a = atan2(B[i], B[i + 2]);
			const f = hypot(B[i], B[i + 2]) - 1;
			e = [P1.at(a, B[i + 1], f), P2.at(a, B[i + 1], f)];
			memo.set(k, e);
		}
		for (let c = 0; c < 3; c++) {
			old[i + c] = Q[i + c];
			X[i + c] = e[1][c] + (Q[i + c] - e[0][c]) * (c === 1 ? 1 : 1);
		}
	}
	// directions: how each place turned between the two shapes
	const id = new Map();
	const w = new Int32Array(p.n);
	for (let i = 0; i < p.n; i++) {
		const r = N0[i * 3] * B[i * 3] + N0[i * 3 + 2] * B[i * 3 + 2] < 0 ? 1 : 0;
		const k = round(Q[i * 3] * 4e3) + '|' + round(Q[i * 3 + 1] * 4e3) + '|' + round(Q[i * 3 + 2] * 4e3) + r;
		let v = id.get(k);
		if (v === undefined) id.set(k, (v = id.size));
		w[i] = v;
	}
	const G = [new Float32Array(id.size * 3), new Float32Array(id.size * 3)];
	[Q, X].forEach((P, g) => {
		for (let t = 0; t < p.idx.length; t += 3) {
			const [a, b, c] = [p.idx[t] * 3, p.idx[t + 1] * 3, p.idx[t + 2] * 3];
			const U = [0, 1, 2].map(k => P[b + k] - P[a + k]);
			const V = [0, 1, 2].map(k => P[c + k] - P[a + k]);
			const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
			for (const v of [a, b, c]) for (let k = 0; k < 3; k++) G[g][w[v / 3] * 3 + k] += n[k];
		}
	});
	const N = (p.nor = N0.slice());
	for (let i = 0; i < p.n; i++) {
		const v = w[i] * 3;
		const g = k => {
			const q = [G[k][v], G[k][v + 1], G[k][v + 2]];
			const l = hypot(...q);
			return l > 1e-12 ? q.map(x => x / l) : null;
		};
		const A = g(0);
		const D = g(1);
		if (!A || !D) continue;
		const n = [N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]];
		const h = [0, 1, 2].map(k => A[k] + D[k]);
		const hh = h[0] ** 2 + h[1] ** 2 + h[2] ** 2;
		if (hh < 1e-6) continue;
		const s = 2 * (A[0] * n[0] + A[1] * n[1] + A[2] * n[2]);
		const r = n.map((x, k) => x - (2 * h[k] * (h[0] * n[0] + h[1] * n[1] + h[2] * n[2])) / hh);
		const o2 = r.map((x, k) => x + s * D[k]);
		for (let k = 0; k < 3; k++) N[i * 3 + k] = o2[k];
	}
	for (const b of p.addBones || []) {
		const [, i, j] = b.id.replace('_end', '').split(':').map(Number);
		if (J[b.id]) J[b.id] = P2.at(o.angles[i], lerp(o.pin(P2), 1, j / o.js));
	}
	if (F.roll)
		for (const e of list)
			if (e.key === 'neck' && !e.inCape && e.idx.length && !e.addBones?.length)
				layOutside(e, [p], J, list); /* a scarf lies on the collar of the cape */
};
const HEM = {
	long: [0.8, 0.22],
	torn: [0.76, 0.2],
	half: [0.52, 0.16],
	short: [0.34, 0.14],
	cloak: [0.84, 0.16],
	capelet: [0.19, 0.12],
	open: [0.21, 0.12],
	one: [0.3, 0.16],
};
const fine = (F, on) =>
	on
		? F.flatMap((e, i) =>
				i < F.length - 1 ? [e, [0, 1, 2].map(k => (e[k] + F[i + 1][k]) / 2).concat(e[3])] : [e],
			)
		: F;
const cape = (kind, hood = '') =>
	last((J, o) => {
		const m = M(J);
		const c = new Kit(m);
		const back = /long|short|torn|half/.test(kind);
		const ring = kind === 'capelet';
		const one = kind === 'one';
		const sd = o.side === 'right' ? -1 : 1;
		const [L0, L1] = HEM[kind];
		const TI = (ring && o.tiers) || null;
		const JK = o.jacket || null;
		const part = TI ? TI.part : JK ? clamp(JK.part, 0.2, 0.97) : clamp(L0 + S(o, 'len') * L1, 0.13, 0.97);
		const rag = kind === 'torn' || o.trim === 'ragged' ? 1 : 0;
		const gap = sleeveGap(m);
		const fur = o.trim === 'fur';
		const plain = o.trim === 'none' || rag || fur;
		const q0 = {
			up: hood === 'up',
			back,
			flare: (kind === 'cloak' ? 0.03 : back ? 0.075 : 0.055) * (1 + S(o, 'size') * 0.8),
			firm: S(o, 'shoulder'),
			fold: kind === 'short' ? 0.13 : kind === 'cloak' ? 0.2 : back ? 0.12 : 0.085,
			drape: kind === 'cloak',
			bell: kind === 'short',
			hem: F => lerp(F.nk[1] + 0.01, F.an[1] + 0.03, part),
		};
		const F = {
			nk: m.nk,
			sh: m.sh,
			kn: m.kn,
			an: m.an,
			unit: 1,
			arm: m.arm.r(m.sh[0] + 0.09, 0) + gap * 0.7,
			z: y => m.trunk.c(max(y, m.crotch))[1],
			r: (a, y) => m.trunk.r(max(y, m.crotch), a) + 0.01,
		};
		const P = (q0.first = shapeOf(F, q0));
		const edge = q =>
			JK
				? lerp(0.46, 0.58, smooth(0, 0.5, q))
				: back
					? lerp(0.62, 1.98, smooth(P.qs * 0.15, P.qs * 1.25, q))
					: ring
						? 0
						: lerp(
								kind === 'open' ? 0.34 : 0.26,
								kind === 'open' ? 0.62 : 0.52,
								smooth(0, kind === 'cloak' ? 0.45 : 0.8, q),
							);
		const A0 = one ? (sd > 0 ? -0.26 : PI - 0.3) : back ? 1.98 : ring ? 0 : 0.3;
		const A1 = one ? A0 + PI + 0.56 : TAU - A0;
		const nf = one ? 5 : kind === 'short' ? 4 : back ? 7 : ring ? 9 : kind === 'cloak' ? 9 : 10;
		const FO = fine(folds(0, TAU, nf, 0.1, 0.8, 0.05), kind === 'short');
		const drape = kind === 'cloak';
		const NF = 11;
		const nu = ring ? nf * 6 : drape ? NF * 6 : FO.length - 1;
		const wave = u => {
			const x = u * NF;
			const i = floor(x);
			return (0.5 - 0.5 * cos(x * TAU)) ** 1.25 * (1 - 0.38 * (i % 2) - 0.16 * sin(i * 2.1 + 0.6));
		};
		const len = P.yT - P.y1;
		const nv = max(9, round(len / (back && len < 0.7 ? 0.015 : back ? 0.02 : 0.028)));
		const js = (q0.js = TI ? 5 : kind === 'capelet' || kind === 'open' || kind === 'short' ? 3 : 5);
		const nj = back ? 8 : 12;
		const pinQ = X =>
			kind === 'capelet' || kind === 'open'
				? X.qs * 0.72
				: clamp(X.qs + ((1 - X.qs) * 0.02) / max(0.05, X.yS - X.y1), X.qs, 0.7);
		q0.pin = pinQ;
		q0.angles = Array.from({ length: nj }, (_, i) =>
			ring ? ((i + 0.5) / nj) * TAU : lerp(A0, A1, i / (nj - 1)),
		);
		const yOf = q => P.at(PI, q)[1];
		const h = hang(m, 'cape', {
			n: nj,
			js,
			y0: yOf(pinQ(P)),
			y1: P.y1,
			a0: A0,
			a1: ring ? TAU : A1,
			rad: (a, y) => P.at(a, lerp(pinQ(P), 1, clamp((yOf(pinQ(P)) - y) / (yOf(pinQ(P)) - P.y1)))),
			parent: H('C_UpperChest'),
			what: kind === 'cloak' ? 'cloak' : 'cape',
			stiff: TI ? lerp(0.55, 0.16, TI.fall) : 0.5,
			grav: 0,
			near: { no: /Arm|Hand|Leg|Hips/, s: 0.045 },
			ramp: 0.06,
		});
		const lay = (u, v) => {
			const i = round(u * nu);
			const q = 1 - v;
			let a;
			let f;
			if (ring) {
				a = u * TAU;
				f = max(0, cos(a * nf)) ** 3;
			} else if (drape) {
				const e = edge(q);
				a = lerp(e, TAU - e, u + 0.01 * sin(u * 23) * smooth(0.2, 0.9, q));
				f = wave(u);
			} else {
				const [t, fo] = foldAt(FO, i, smooth(0.05, 0.9, q));
				const e = edge(q);
				a = one ? lerp(A0, A1, clamp(t / TAU)) : lerp(e, TAU - e, clamp(t / TAU));
				f = fo;
			}
			const tear = rag
				? 0.055 * abs(((((a * 3.7 + sin(a * 2.3)) % 1) + 1) % 1) - 0.5) * 2 +
					0.02 * sin(a * 11) +
					0.014 * sin(a * 23 + 1)
				: 0.01 * sin(a * 2 + 0.6);
			return [a, clamp(q - ((max(0, tear) * smooth(0.75, 1, q)) / max(0.3, len)) * 0.9), f];
		};
		const put = (l, d) => {
			const p = P.at(...l);
			const b = place(...l);
			if (d) {
				const n = Math.sqrt(p[0] ** 2 + (p[2] - F.z(p[1])) ** 2) || 1;
				p[0] += (p[0] / n) * d[0];
				p[2] += ((p[2] - F.z(p[1])) / n) * d[0];
				p[1] += d[1];
			}
			p.b = b;
			return p;
		};
		// room between tiers: upwards on the shoulder, turning smoothly to outwards below it
		const off = ([a, q, f], d, k) => {
			const p = P.at(a, q, f);
			const e = 1.35 * smooth(P.qs * 1.5, P.qs * 0.15, q);
			const z0 = F.z(p[1]);
			const r = hypot(p[0], p[2] - z0) || 1;
			const in1 = max(F.r(a, p[1]) + 0.022 - r, TI.close * smooth(P.qs * 1.1, 1, q) + own1(k, q));
			p[0] += sin(a) * in1 + sin(a) * cos(e) * d;
			p[1] += sin(e) * d;
			p[2] += cos(a) * in1 + cos(a) * cos(e) * d;
			p.b = place(a, q, f);
			return p;
		};
		// how far a tier stands closer to the body (minus) or further out, in metres
		const last1 = TI && TI.list.length - 1;
		const own1 = (k, q) => {
			const T = TI.list[k];
			if (k === last1) return T.wide * smooth(P.qs * 1.1, T.hem, q);
			const u = max(P.qs * 1.1, TI.list[k + 1].hem + 0.012);
			const up = own1(k + 1, min(q, u));
			return q <= u ? up : lerp(up, T.wide, smooth(u, max(u + 0.08, T.hem), q));
		};
		if (TI)
			TI.list.forEach((T, k) => {
				const L = pullLine(T);
				const up = TI.list[k + 1];
				const DQ = 0.016 / len;
				const top = up ? floor(max(0, up.hem - 0.2, min(up.hem - 0.1, P.qs * 1.25)) / DQ) * DQ : 0;
				const n1 = 108;
				const low = Math.min(...Array.from({ length: 48 }, (_, e) => L((e / 48) * TAU)));
				const hemQ = a => clamp(T.hem - (L(a) - low) / len, 0.05, 1);
				const rows = max(4, ceil((T.hem - top) / DQ));
				const at = (u, v) => {
					const a = u * TAU;
					return [a, min(hemQ(a), top + (rows - round(v * rows)) * DQ), max(0, cos(a * nf)) ** 3];
				};
				c.sheet({
					nu: n1,
					nv: rows,
					wrap: 1,
					inn: 'all',
					th: 0.0032,
					sg: 0,
					ri: 2,
					c: v => [0, lerp(P.y1, P.yT, v), F.z(m.uc[1])],
					r: () => T.r,
					w: p => h.w(p),
					P: (u, v) => off(at(u, v), k * TI.ease, k),
				});
				(c.tierEnds ||= []).push(c.t.length);
			});
		else
			c.sheet({
				nu,
				nv,
				wrap: ring ? 1 : 0,
				inn: 'all',
				th: 0.0042,
				sg: 0,
				ri: 2,
				c: v => [0, lerp(P.y1, P.yT, v), F.z(m.uc[1])],
				r: (u, v) =>
					!plain && (v < 1 / nv || (!ring && (u < 1 / nu || u > 1 - 1 / nu)))
						? 6
						: !ring && (drape ? wave(u) > 0.62 : painted(FO, u)) && v < 0.74
							? 7
							: 0,
				w: p => h.w(p),
				P: (u, v) => put(lay(u, round(v * nv) === 1 ? min(v, 0.024 / max(0.15, len) + 0.012) : v)),
			});
		// a rolled band at the neck and a clasp in front
		{
			const nu = 40;
			const g = back || kind === 'cloak' || kind === 'open' ? 0.16 : 0;
			if (!one && !hood && !JK)
				c.sheet({
					nu,
					nv: 8,
					wrap: g ? 0 : 1,
					inn: 0,
					top: false,
					bot: false,
					sg: 1,
					r: TI ? TI.list[TI.list.length - 1].r : 6,
					c: null,
					w: p => h.w(p),
					P: (u, v) => {
						const a = g ? lerp(g, TAU - g, u) : TAU * u;
						const e = TAU * v;
						return put([a, 0.015, 0], [0.003 + 0.008 * cos(e), 0.004 + 0.0125 * sin(e)]);
					},
				});
			if (!one && !hood && !JK && (g || kind === 'capelet')) {
				const b0 = place(0, 0.02, 0);
				const w0 = h.w(put([0, 0.02, 0]));
				for (const s of [1, -1]) {
					const q = put([s * 0.2, 0.02, 0], [0.012, 0]);
					c.add(
						b => b.blob(q, [0.0125, 0.0125, 0.006], { nu: 18, nv: 10, soft: 1, col: METAL }),
						w0,
						place(s * 0.2, 0.02, 0),
					);
				}
				const A = put([0.2, 0.02, 0], [0.014, 0]);
				const B = put([-0.2, 0.02, 0], [0.014, 0]);
				const C = put([0, 0.02, 0], [0.017, -0.006]);
				c.add(
					b => b.tube([A, C, B], [0.0026, 0.003, 0.0026], { nu: 7, nv: 12, soft: 1, col: METAL }),
					w0,
					b0,
				);
			}
		}

		if (JK) {
			const g = 0.46;
			const H0 = JK.collar === 'none' ? 0 : 0.034;
			if (H0)
				c.sheet({
					nu: 36,
					nv: 9,
					wrap: 0,
					inn: 'all',
					th: 0.003,
					sg: 0,
					ri: 2,
					r: () => 1,
					c: null,
					w: p => h.w(p),
					P: (u, v) => {
						const a = lerp(g, TAU - g, u);
						const front = smooth(0.9, 0.0, min(u, 1 - u) * 6);
						const t = v * 2 - 1;
						const up = 1 - abs(t) ** 1.7;
						const out = t < 0 ? 0 : t;
						/* v 0 the seam, .5 the fold, 1 the outer edge */ return put(
							[a, 0.012, 0],
							[0.004 + 0.01 * out + 0.01 * out ** 2, 0.006 + H0 * up - 0.012 * out * (1 - front * 0.4)],
						);
					},
				});
			{
				const LS = hypot(...m.el.map((v, i) => v - m.sh[i])) * 1.95;
				const y0 = m.sh[1] - 0.05;
				const qAt = y => {
					let a = 0;
					let b = 1;
					for (let i = 0; i < 18; i++) {
						const k = (a + b) / 2;
						P.at(PI / 2, k)[1] > y ? (a = k) : (b = k);
					}
					return (a + b) / 2;
				};
				for (const sd2 of [1, -1]) {
					const own = (JK.sleeves || [1, 1])[sd2 > 0 ? 0 : 1];
					if (!own) continue;
					const L = LS * own;
					const mid = sd2 * 1.78;
					const nv2 = 22;
					const yAt = v => y0 - L * (1 - v);
					c.sheet({
						nu: 12,
						nv: nv2,
						wrap: 0,
						inn: 'all',
						th: 0.003,
						sg: 0,
						ri: 3,
						r: (u, v) => (v < 1.5 / nv2 ? 1 : 3),
						c: v => [0, yAt(v), F.z(yAt(v))],
						w: p => h.w(p),
						P: (u, v) => {
							const down = 1 - v;
							const y = yAt(v);
							const q = min(0.995, qAt(y));
							const w = lerp(0.052, 0.036, down) * smooth(-0.06, 0.16, down);
							const r = max(0.08, hypot(P.at(mid, q)[0], P.at(mid, q)[2] - F.z(y)));
							return put(
								[mid + (w * (u * 2 - 1)) / r, q, 0],
								[0.0055 + lerp(0.005, 0.0085, smooth(0, 0.45, down)) * sin(PI * u) ** 0.7, 0],
							);
						},
					});
				}
			}
		}

		if (hood === 'down') {
			const nu = 48;
			const nh = 14;
			c.hold = c.p.length;
			c.sheet({
				nu,
				nv: nh,
				wrap: 1,
				inn: 0,
				top: false,
				bot: false,
				sg: 1,
				c: null,
				r: (u, v) => (v > 0.22 && v < 0.5 ? 2 : 0),
				w: p => h.w(p),
				P: (u, v) => {
					const a = TAU * u;
					const e = TAU * v;
					const bk = (0.5 - 0.5 * cos(a)) ** 1.6;
					const tip = Math.exp(-((Math.atan2(sin(a - PI), cos(a - PI)) / 0.55) ** 2));
					const rx = lerp(0.011, 0.04, bk);
					const ry = lerp(0.016, 0.046, bk);
					const soft = 1 + (0.07 * sin(a * 3 + e) + 0.05 * sin(a * 5 - e * 2 + 1)) * bk;
					const low = max(0, -sin(e));
					return put(
						[a, lerp(0.07, 0.17, bk), 0],
						[
							0.012 + rx * (1 + cos(e) * soft) + 0.01 * tip * low,
							0.01 + ry * sin(e) * soft - (0.034 * tip + 0.012 * bk) * low,
						],
					);
				},
			});
			c.holdEnd = c.p.length;
		}
		// a soft roll of fur along the open edges and the hem
		if (fur) {
			const roll = (path, len, closed, r, tuft) => {
				const i0 = c.p.length;
				furRoll(c, { path, len, closed, r, tuft, gap: 0.036, rows: 1, col: 6 });
				for (let i = i0; i < c.p.length; i++) c.w[i] = h.w(c.p[i]);
			};
			const pt = (u, q) => {
				const l = lay(u, q);
				const g = put(l);
				const g2 = P.at(l[0], min(1, l[1] + 0.03), l[2]);
				const g1 = P.at(l[0], max(0, l[1] - 0.03), l[2]);
				const n = [sin(l[0]), 0, cos(l[0])];
				return {
					p: g,
					n,
					d: norm([g2[0] - g1[0], g2[1] - g1[1], g2[2] - g1[2]]),
					...(!one && !ring && (u <= 0 || u >= 1) ? { room: abs(g[0]) } : {}),
				}; /* room: how far the middle is */
			};
			const girth = 2 * PI * hypot(P.at(PI / 2, 1)[0], P.at(0, 1)[2]) * 0.75;
			if (ring) roll(u => pt(u, 0), girth, 1, 0.014, 0.042);
			else {
				const T = len * 1.06;
				const all = girth + T * 2;
				const a = T / all;
				roll(
					u => (u < a ? pt(0, 1 - u / a) : u > 1 - a ? pt(1, (u - 1 + a) / a) : pt((u - a) / (1 - 2 * a), 0)),
					all,
					0,
					0.014,
					0.042,
				);
			}
		}
		const held = (x, y, z, skin) => {
			const z0 = F.z(y);
			const dz = z - z0;
			const r = hypot(x, dz);
			const a = abs(atan2(x, dz));
			const t = clamp((r - 0.055) / max(0.05, P.at(PI / 2, P.qs)[0] - 0.055));
			const q = t * P.qs;
			const e = one ? (x * sd > 0 ? 0.3 : 9) : back ? edge(q) : ring ? -9 : edge(q);
			return (
				min(
					(a - e) * 0.13 - 0.008,
					m.sh[0] + (back ? 0.08 : one ? max(0.12, P.at(PI / 2, P.qs)[0] - m.sh[0] + 0.03) : 0.12) - abs(x),
					y - (m.sh[1] - (one ? 0.13 : 0.1)),
					r - 0.05,
				) - (skin === false ? 0 : 0.01)
			);
		};
		const p = c.prim(
			'gloves',
			{ layer: 7, cover: held, hide: held, crotch: m.crotch, ...h.more, settle: settleCape(q0) },
			{ no: /Arm|Hand|Leg/ },
		);
		p.nor0 = p.nor;
		p.key = 'cape';
		p.name = 'cape_CLOTH';
		if (TI) {
			p.over = new Float32Array(p.n);
			p.idx.forEach((v, t) => {
				let k = c.tierEnds.findIndex(e => t < e);
				if (k < 0) k = last1;
				p.over[v] = k * TI.ease;
			});
		}
		if (JK) p.rides = Uint8Array.from({ length: p.n }, (_, i) => (Math.floor(p.uv[i * 2]) === 3 ? 1 : 0));
		if (hood === 'up') {
			const up = raiseHood(J, p, { size: o.room, ears: o.ears, point: o.point, fur: o.fur });
			return [
				p,
				{
					later: () =>
						[].concat(up.later()).map((q, i) =>
							i
								? { ...q, key: undefined }
								: {
										...q,
										key: undefined,
										settle: (s, list, JJ) =>
											layOutside(
												s,
												list.filter(e => e.key === s.key && e !== s && e.space !== 'head' && e.idx.length),
												JJ,
												list,
											),
									},
						),
				},
			];
		}
		if (!one) return [p];
		const d = hang.kit(m);
		const face = FACE(m);
		const Q = [];
		const yb = m.uc[1] - 0.075;
		const q1 = -sd * m.trunk.r(yb, (-sd * PI) / 2) * 0.985;
		for (const bk of [0, 1])
			for (let i = bk; i <= 12; i++) {
				const t = bk ? 1 - i / 12 : i / 12;
				Q.push(face(lerp(sd * 0.004, q1, t), lerp(m.sh[1] - 0.034, yb, t), bk));
			}
		Q.forEach((q, i) => {
			q.y = i && i < Q.length - 1 ? 1 : 0;
		});
		Q[0].pin = Q[Q.length - 1].pin = 2;
		const t = hang.tape(d, Q, {
			w: 0.022,
			wide: u => lerp(0.55, 1, smooth(0, 0.1, min(u, 1 - u))),
			k: 0.001,
			th: 0.003,
			r: 3,
		});
		hang.buckle(d, t, 0.24, 0.011, 5);
		return [p, hang.strapped(d, 'cape', 5.5)];
	});
export const jacketCape = cape('cloak');
COVERS.cape = {
	cloak: ['Cloak', 'cloak'],
	long: ['Long cape', 'long'],
	short: ['Short cape', 'short'],
	torn: ['Torn cape', 'torn'],
	half: ['Half cape', 'half'],
	capelet: ['Capelet', 'capelet'],
	open: ['Open capelet', 'open'],
	one: ['One-shoulder cape', 'one'],
	hooded: ['Hooded capelet', 'capelet', 'down'],
	hoodup: ['Capelet, hood up', 'capelet', 'up'],
};
for (const k in COVERS.cape) {
	const [n, kind, hood] = COVERS.cape[k];
	COVERS.cape[k] = it(n, cape(kind, hood), 'len', ['#8a2f3a', '#e8c27a', '#4a1a24', '#ffffff', '#e2c06a'], {
		size: ['Fullness', -1, 1, 0],
		shoulder: ['Shoulders, soft to firm', -1, 1, 0],
		...(kind === 'one'
			? {
					side: [
						'Side',
						[
							['left', 'Left'],
							['right', 'Right'],
						],
						'left',
					],
				}
			: {}),
		trim: [
			'Edge',
			[
				['band', 'Band'],
				['fur', 'Fur'],
				['ragged', 'Ragged'],
				['none', 'Plain'],
			],
			kind === 'torn' ? 'ragged' : 'band',
		],
	});
}
// the same cape for the slot of the straps: z/trim.js, sideCape
CLOTHKIT.oneShoulder = cape('one');
export const tieredCape = cape('capelet');
export { M, Kit, TRUNK, based, asCut, hides, within }; // for z/panels.js
