// Panels: pieces of cloth anybody can lay on a figure, in any number of layers
import { TAU, PI } from '../js/geo.js';
import { H, clamp, lerp, smooth, ctx } from './avatar.js';
import { hang, pullLine, EDGES } from './wear.js';
import { M, Kit, TRUNK, based, asCut, hides, within, tieredCape } from './covers.js';
import { KIT } from './trim.js';
const { sin, cos, abs, min, max, hypot, round, atan2, floor, ceil, sqrt } = Math;
const RAD = PI / 180;
const FROM = ['neck', 'shoulders', 'chest', 'waist', 'hips'];
const isO = o => o && typeof o === 'object' && !Array.isArray(o);
const HEX = /^#[0-9a-f]{6}$/i;
export const MAXPANELS = 6; // each one is a moving sheet of its own; ten cost 3 ms per frame on a PC
export function cleanPanels(L) {
	if (!Array.isArray(L)) return [];
	const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null && v !== '' ? round(clamp(+v, a, b)) : d);
	let tiers = 0;
	return L.filter(isO)
		.filter(p => p.from !== 'neck' || ++tiers <= MAXTIERS)
		.slice(0, MAXPANELS)
		.map(p => {
			const q = {
				from: FROM.includes(p.from) ? p.from : 'waist',
				at: ((num(p.at, -720, 720, 0) % 360) + 360) % 360,
				span: num(p.span, 10, 170, 60),
				len: num(p.len, 5, 100, 50),
			};
			for (const [k, a] of [
				['wide', -100],
				['fall', 0],
				['slant', -100],
				['size', -100],
				['see', 0],
			]) {
				const v = num(p[k], a, 100, 0);
				if (v) q[k] = v;
			}
			const l = num(p.lay, 0, 9, 0);
			if (l) q.lay = l;
			if (p.edge in EDGES && typeof p.edge === 'string') q.edge = p.edge;
			if (NECKS.includes(p.neck) && q.from === 'chest' && !q.at) {
				q.neck = p.neck;
				if (q.neck === 'slit') q.cut = num(p.cut, 0, 100, 30);
			}
			if (q.from === 'shoulders' && abs(sin(q.at * RAD)) <= 0.3) q.at = cos(q.at * RAD) > 0 ? 0 : 180;
			if (q.from === 'neck') {
				delete q.at;
				delete q.span;
				delete q.lay;
			}
			if (Array.isArray(p.c)) q.c = p.c.slice(0, 2).map(x => (HEX.test(x) ? x.toLowerCase() : '#c9a066'));
			return q;
		});
}
// Ready ones to start from
export const MAXTIERS = 3; // they are one moving sheet together, with a colour each
export const READY = {
	tiers: [
		'Tiers',
		[
			{ from: 'neck', len: 70, fall: 50, slant: 50, edge: 'scallop', size: 40, c: ['#e28030', '#784c3c'] },
			{ from: 'neck', len: 48, fall: 50, slant: -50, edge: 'zigzag', size: 30, c: ['#f0e2c4', '#784c3c'] },
			{ from: 'neck', len: 29, fall: 50, slant: 50, c: ['#96aa6e', '#784c3c'] },
		],
	],
	tabard: [
		'Tabard',
		[
			{ from: 'chest', at: 0, span: 92, len: 66, fall: 40, neck: 'round' },
			{ from: 'chest', at: 180, span: 96, len: 66, fall: 40 },
		],
	],
	apron: ['Apron', [{ from: 'waist', at: 0, span: 120, len: 48, fall: 60 }]],
	tails: [
		'Tails',
		[
			{ from: 'waist', at: 158, span: 40, len: 74, fall: 70, slant: -30 },
			{ from: 'waist', at: 202, span: 40, len: 74, fall: 70, slant: 30 },
		],
	],
	long: [
		'Long panel',
		[{ from: 'shoulders', at: 35, span: 60, len: 64, fall: 60, c: ['#5a7ab4', '#33456a'] }],
	],
	half: ['Half skirt', [{ from: 'waist', at: 180, span: 170, len: 62, fall: 70, wide: 40 }]],
};
// Where the next panel goes: beside panel i, at the same height, in the first gap that is wide enough
export const GAPDEG = 4;
export function beside(L, i) {
	const p = L[i];
	if (!p || p.from === 'neck') return null;
	const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
	const same = L.filter(q => q.from === p.from);
	const fits = at => same.every(q => apart(at, q.at) >= (q.span + p.span) / 2 + GAPDEG - 0.01);
	for (let d = p.span + GAPDEG; d <= 180; d++)
		for (const way of p.at > 180 ? [-1, 1] : [1, -1]) {
			const at = (((p.at + way * d) % 360) + 360) % 360;
			if (fits(at)) return round(at) % 360;
		}
	return null;
}
const STOLE = m => m.uc[1] + 0.03 - (0.07 * m.sh[0]) / 0.108;
const TOP = (m, k) =>
	k === 'shoulders'
		? m.sh[1] + 0.012
		: k === 'chest'
			? m.uc[1] + 0.03
			: k === 'hips'
				? m.crotch + 0.075
				: m.waist - 0.004;

const keepCut = (q, J) => {
	q.asCut = {
		X0: q.pos.slice(),
		N0: q.nor.slice(),
		J0: new Map((q.addBones || []).filter(b => J[b.id]).map(b => [b.id, J[b.id].slice()])),
	};
}; // z/trim.js calls it just before it lays the piece on
const lastNamed = make => J => (!ctx.late && ctx.list ? [{ later: () => make(J) }] : make(J));
const towards = (y, top) => 1 + 0.13 * smooth(top - 0.11, top + 0.02, y); // how much wider a panel with a top piece gets towards its upper line
export const panel = (
	p,
	i,
	joined = 0 /* a top piece goes on above it */,
	stole = 0,
	yoke = 0 /* the top piece of a tabard goes on it */,
) =>
	lastNamed(J => {
		const m = M(J);
		const c = new Kit(m);
		const P = TRUNK(m);
		const key = 'panel' + i;
		const mid = p.at * RAD > PI ? p.at * RAD - TAU : p.at * RAD;
		const A = (p.span * RAD) / 2;
		const y0 = stole ? STOLE(m) : TOP(m, yoke ? 'chest' : p.from);
		const y1 = min(y0 - 0.06, lerp(TOP(m, p.from), m.an[1] + 0.03, p.len / 100));
		const L = pullLine({ slant: 0, edge: p.edge, edgeSize: (p.size || 0) / 100 });
		const wide = (p.wide || 0) / 100;
		const soft = (p.fall || 0) / 100;
		const local = a => atan2(sin(a - mid), cos(a - mid));
		const low = max(m.crotch - 0.05, y1);
		const hem = e => y1 + ((p.slant || 0) / 100) * 0.09 * e + max(0, L((e * 0.5 + 0.5) * TAU * 0.999) || 0);

		const NY = 40;
		const NA = 9;
		const RB = (a, y) => {
			const q = P.at(a, y, 0);
			const z = P.mid(y);
			return hypot(q[0], q[2] - z[2]);
		};
		const T = Array.from({ length: NA }, (_, k) => {
			const a = mid + lerp(-A, A, k / (NA - 1));
			const row = [];
			let r = 0;
			for (let j = 0; j <= NY; j++) {
				const y = lerp(y0, y1, j / NY);
				const b = RB(a, max(y, m.crotch - 0.06));
				r = max(b, r - (lerp(0.1, 0.55, soft) * (y0 - y1)) / NY);
				row.push(r);
			}
			return row;
		});
		const fall = (a, y) => {
			const x = clamp((local(a) / A) * 0.5 + 0.5) * (NA - 1);
			const h = clamp((y0 - y) / (y0 - y1)) * NY;
			const i0 = min(NA - 2, floor(x));
			const j0 = min(NY - 1, floor(h));
			const s = x - i0;
			const t = h - j0;
			return lerp(lerp(T[i0][j0], T[i0 + 1][j0], s), lerp(T[i0][j0 + 1], T[i0 + 1][j0 + 1], s), t);
		};
		const put = (a, b, y, k) => {
			const r = fall(b, y) + k;
			return [r * sin(a), y, P.mid(y)[2] + r * cos(a)];
		};
		const ease = y =>
			0.006 +
			(p.lay || 0) * 0.0045 +
			0.01 * smooth(m.crotch, y1, y) +
			0.007 * smooth(m.crotch + 0.05, m.crotch - 0.04, y); /* trousers have pockets that stand off */
		const yJ = min(m.crotch + 0.05, y0 - 0.02);
		const cols = max(4, round(p.span / 14));
		const sw = hang(m, 'pflap' + i, {
			n: cols,
			js: max(3, round((yJ - y1) / 0.11)),
			y0: yJ,
			y1: y1 + 0.01,
			a0: mid - A,
			a1: mid + A,
			parent: H('C_Hips'),
			what: 'wing flap',
			stiff: 0.15,
			grav: 0,
			ramp: 0.07,
			rad: (a, y) => put(a, a, y, ease(y) + 0.006),
		});
		const side = q => (1 + wide * 0.55 * q ** 1.4) * (joined ? towards(lerp(y0, y1, q), y0) : 1);
		const nu = p.edge ? 72 : max(14, round(p.span / 4));
		const nv = max(12, round((y0 - y1) / 0.022));
		const slit = p.neck === 'slit' && p.cut && !p.at ? gapAt(m, p.cut) : null;
		for (const h of slit ? [0, 1] : [-1])
			c.sheet({
				nu: h < 0 ? nu : ceil(nu / 2),
				nv,
				pat: 0.84,
				inn: 'all',
				top: !joined,
				th: 0.003,
				sg: 0,
				ri: 2,
				r: () => 0,
				c: v => P.mid(lerp(y1, y0, v)),
				w: q =>
					q[1] < yJ + 0.02 ? sw.w(q, mid + local(atan2(q[0], q[2] - P.mid(max(q[1], m.crotch))[2]))) : null,
				P: (u0, v) => {
					const u = h < 0 ? u0 : (u0 + h) / 2;
					const e = u * 2 - 1;
					const y = lerp(hem(e), y0, v);
					const a =
						mid +
						e * A * side(1 - v) +
						(slit ? (((h ? 1 : -1) * slit(y)) / RB(mid, y)) * max(0, 1 - abs(e) * 3.5) : 0);
					const f = 0.006 * soft * sin(e * 9 + mid) * smooth(0.75, 0, v);
					return based(put(a, mid + e * A, y, ease(y) + f), P.at(a, y, 0));
				},
			});
		const inside = (a, y) => {
			const d = within(
				local(a),
				y,
				-A,
				A,
				max(y1, yJ + 0.01, m.waist + 0.055),
				y0 + (joined ? 0.03 : 0),
				0.012,
				0.012,
			);
			return slit && y > slitEnd(m, p.cut) - 0.03 ? min(d, abs(sin(local(a))) * RB(a, y) - slit(y)) : d;
		};
		const piece = asCut(c, key, 'trunk', 5.2 + (p.lay || 0) * 0.05, {
			win: 0.003,
			hull: 1,
			fall: 0.8,
			climb: 1.6,
			cling: 1,
			inside: 1,
			loose: 1,
			...hides(m, inside),
			...sw.more /* joints and the springs that move them */,
		});
		if (slit)
			for (let i = 0; i < piece.n; i++) {
				const x = piece.base[i * 3];
				const y = piece.base[i * 3 + 1];
				if (abs(x) < 1e-5 && y < slitEnd(m, p.cut) + 0.001) {
					piece.rim[i] = y < y1 + 1e-4 ? 1 : 0;
					const n = KIT.norm([0, piece.nor[i * 3 + 1], piece.nor[i * 3 + 2]]);
					for (let c = 0; c < 3; c++) piece.nor[i * 3 + c] = n[c];
				}
			} // below the slit both halves are one cloth
		// span: every point's share across the width, 0 at one side edge, 1 at the other
		piece.span = Float32Array.from({ length: piece.n }, (_, i) => {
			const x = piece.base[i * 3];
			const y = piece.base[i * 3 + 1];
			const z = piece.base[i * 3 + 2];
			const q = clamp((y0 - y) / (y0 - y1));
			return clamp((local(atan2(x, z - P.mid(y)[2])) / (A * side(q))) * 0.5 + 0.5);
		}); // Laid on the finished clothes it is only where it is held
		if (stole || yoke) piece.sees = noHood;
		piece.before = keepCut;
		const NR = 28;
		const rowOf = y => clamp((yJ - y) / max(0.05, yJ - y1)) * (NR - 1);
		piece.after = (q, list, J) => {
			const { X0, N0, J0 } = q.asCut;
			q.asCut = null;
			if (y0 > m.uc[1] - 0.05 || stole) topFollows(q, list, m.waist - 0.005, max(yJ + 0.01, m.waist - 0.065));
			{
				let top = -9;
				for (let i = 1; i < q.n * 3; i += 3) top = max(top, q.pos[i]);
				q.presses = (a, y) => (y < top ? smooth(A, A - min(0.22, A * 0.5), abs(local(a))) : 0);
			}
			const X = q.pos;
			const B = q.base;
			const out = new Float32Array(NR);
			const mz = (y, z) => {
				const d = P.mid(y);
				return z - d[2];
			};
			const dir = i => {
				const x = B[i * 3];
				const z = mz(B[i * 3 + 1], B[i * 3 + 2]);
				const l = hypot(x, z) || 1;
				return [x / l, z / l];
			};
			for (let i = 0; i < q.n; i++) {
				const y = q.rest[i * 3 + 1];
				if (y > yJ + 0.02) continue;
				const [u, w] = dir(i);
				const d = (X[i * 3] - X0[i * 3]) * u + (X[i * 3 + 2] - X0[i * 3 + 2]) * w;
				const r = round(rowOf(y));
				if (d > out[r]) out[r] = d;
			}
			for (let s = 0; s < 4; s++) {
				const c = out.slice();
				for (let r = 0; r < NR; r++)
					out[r] = max(c[r] * 0.96, (c[max(0, r - 1)] + 2 * c[r] + c[min(NR - 1, r + 1)]) / 4);
			}
			const at = y => {
				const f = rowOf(y);
				const r = min(NR - 2, floor(f));
				return lerp(out[r], out[r + 1], f - r);
			};
			for (let i = 0; i < q.n; i++) {
				const y = q.rest[i * 3 + 1];
				const k = smooth(yJ + 0.02, yJ - 0.05, y);
				if (k <= 0) continue;
				const [u, w] = dir(i);
				const o = at(y);
				const T = [X0[i * 3] + u * o, X0[i * 3 + 1], X0[i * 3 + 2] + w * o];
				for (let c = 0; c < 3; c++) {
					X[i * 3 + c] = lerp(X[i * 3 + c], T[c], k);
					q.nor[i * 3 + c] = lerp(q.nor[i * 3 + c], N0[i * 3 + c], k);
				}
			}
			for (const [id, v] of J0) {
				const b = q.addBones.find(e => e.id === id).at;
				const l = hypot(b[0], mz(b[1], b[2])) || 1;
				const o = at(b[1]);
				const k = smooth(yJ + 0.02, yJ - 0.05, b[1]);
				const T = [v[0] + (b[0] / l) * o, v[1], v[2] + (mz(b[1], b[2]) / l) * o];
				J[id] = J[id].map((x, c) => lerp(x, T[c], k));
			}
		};
		return [piece];
	});

// The top of a tabard: joins a front and a back panel over both shoulders and leaves the neck free
export const NECKS = ['round', 'square', 'slit'];
const NF = 11;
const NO = 8;
const NU = 8;
const ND = 7;
const NV = 2 * NF + NO + 1; // rows in front, over the shoulder; columns; rows of the round end of the opening
const slitEnd = (m, cut = 0) => TOP(m, 'chest') + 0.012 - 0.115 * clamp(cut / 100);
const gapAt = (m, cut) => {
	const e = slitEnd(m, cut);
	return y => 0.005 * smooth(e, e + 0.024, y);
}; // half its width, closing softly at the lower end
const topAt = (m, x, z) => {
	const F = m.trunk;
	let y = m.nk[1] + 0.05;
	while (y > m.sh[1] - 0.06) {
		const c = F.c(y)[1];
		if (F.r(y, atan2(x, z - c)) >= hypot(x, z - c)) break;
		y -= 0.002;
	}
	return y;
};
// Half the width of what stands off around the neck (a shirt collar, a scarf)
const collarOf = (m, layer) => {
	let x = 0;
	for (const q of ctx.list || []) {
		if (q.kind !== 'cloth' || (q.layer ?? 0) >= layer || !q.idx?.length) continue;
		const X = q.pos;
		for (let i = 0; i < q.n; i++) {
			const a = abs(X[i * 3]);
			const y = X[i * 3 + 1];
			if (
				a < 0.045 ||
				a > 0.095 ||
				y < m.sh[1] - 0.004 ||
				y > m.nk[1] + 0.06 ||
				!(q.leaf?.[i] || y > topAt(m, X[i * 3], X[i * 3 + 2]) + 0.014)
			)
				continue;
			x = max(x, a);
		}
	}
	return x;
};
export const topPiece = (f, b, i, { neck = 'round', cut = 30, of = [0, 1], sees = null } = {}) =>
	lastNamed(J => {
		const m = M(J);
		const d = new Kit(m);
		const P = TRUNK(m);
		const face = KIT.FACE(m);
		const key = 'paneltop' + i;
		const lay = max(f.lay || 0, b.lay || 0);
		const layer = 5.21 + lay * 0.05;
		const y0 = TOP(m, 'chest');
		const yT = m.sh[1] - 0.014;
		const col0 = sees ? collarBeside(m, layer) : collarOf(m, layer);
		const wN = max(0.061, min(0.084, col0 + 0.005));
		const side = (q, back) => {
			const a = ((q.span * RAD) / 2) * towards(y0, y0);
			const e = back ? PI - a : a;
			return abs(P.at(e, y0, 0)[0]);
		};
		const yN = (() => {
			let y = m.sh[1] + 0.028;
			for (; y > yT; y -= 0.002) {
				let x = 0;
				for (let a = PI / 2; a < PI; a += 0.12) x = max(x, P.at(a, y, 0)[0]);
				if (x > wN + 0.004) break;
			}
			return y;
		})();
		const xF = side(f, 0);
		const xB = side(b, 1);
		const xR = min(m.sh[0], max(min(xF, xB), wN + (col0 ? 0.026 : 0.032)));

		const gap = neck === 'slit' ? gapAt(m, cut) : () => 0;
		const arc = (top, deep, low) =>
			Array.from({ length: NF + 1 }, (_, k) => {
				const e = (min(1, k / ND) * PI) / 2;
				const y = k <= ND ? top - deep * sin(e) : lerp(top - deep, y0, (k - ND) / (NF - ND));
				return [max(low(y), k < ND ? wN * cos(e) : 0), y];
			});
		const inF = min(0.061, xF - 0.02);
		const line = Array.from({ length: NF + 1 }, (_, k) => [
			lerp(wN, inF, smooth(0, 1, k / NF)),
			lerp(yT, y0, k / NF),
		]);
		const front =
			neck === 'square' ? line : neck === 'slit' ? arc(yT, 0.014, gap) : arc(yT, yT - y0 - 0.008, () => 0);
		const behind = arc(yN, max(0.01, yN - m.sh[1] - 0.012), () => 0);

		const xE = xO => min(xR, max(xO + 0.004, wN + (col0 ? 0.018 : 0.021)));
		const outer = (xO, k) => lerp(xE(xO), xO, smooth(0, 1, k / NF));
		const ridge = e =>
			Array.from({ length: NO }, (_, i) => {
				const t = (i + 1) / (NO + 1);
				const x = lerp(wN, lerp(lerp(xE(xF), xE(xB), t), xR, sin(t * PI)), e);
				const z = lerp(face(x, yT, 0).p[2], face(x, yT, 1).p[2], t);
				return { p: [x, max(yT, topAt(m, x, z)), z], n: KIT.norm([0, sin(t * PI) + 0.25, cos(t * PI)]) };
			});
		const col = e => {
			const Q = [];
			const at = (I, xO, k) => [lerp(I[k][0], outer(xO, k), e), lerp(I[k][1], lerp(yT, y0, k / NF), e)];
			for (let k = NF; k >= 0; k--) {
				const [x, y] = at(front, xF, k);
				Q.push(face(x, y, 0));
			}
			Q.push(...ridge(e));
			for (let k = 0; k <= NF; k++) {
				const [x, y] = at(behind, xB, k);
				Q.push(face(x, y, 1));
			}
			for (let s = 0; s < 5; s++) {
				const C = Q.map(q => q.p);
				const N = Q.map(q => q.n);
				for (let k = 1; k < Q.length - 1; k++)
					Q[k] = {
						p: C[k].map((v, c) => (C[k - 1][c] + v * 2 + C[k + 1][c]) / 4),
						n: KIT.norm(N[k].map((v, c) => N[k - 1][c] + v * 2 + N[k + 1][c])),
					};
			}
			if (e < 1e-6)
				for (const [I, at] of [
					[front, k => NF - k],
					[behind, k => NF + 1 + NO + k],
				])
					for (let k = ND; k <= NF; k++)
						if (I[k][0] < 0.001) {
							const q = Q[at(k)];
							if (q) {
								q.p[0] = 0;
								q.n = KIT.norm([0, q.n[1], q.n[2]]);
							}
						}
			return Q;
		};
		const G = Array.from({ length: NU + 1 }, (_, k) => col(k / NU));
		const lift = 0.006 + lay * 0.0045;
		const th = 0.003;
		const node = (sd, u, v) => {
			const q = G[round(u * NU)][round(v * NV)];
			return (q['b' + sd] ||= [sd * q.p[0], q.p[1], q.p[2]]);
		};
		for (const sd of [1, -1])
			d.sheet({
				nu: NU,
				nv: NV,
				inn: 'all',
				solid: 1,
				th,
				sg: 0,
				ri: 2,
				r: (u, v) => (v * NV > NF + NO / 2 ? 6 : 0),
				c: v => {
					const q = G[NU >> 1][round(v * NV)];
					return [sd * q.p[0], q.p[1] - 0.06, lerp(q.p[2], P.mid(q.p[1])[2], 0.6)];
				},
				w: (q, u, v) => d.wt(node(sd, u, v), 'trunk'),
				P: (u, v) => {
					const q = G[round(u * NU)][round(v * NV)];
					return based(
						[sd * (q.p[0] + q.n[0] * lift), q.p[1] + q.n[1] * lift, q.p[2] + q.n[2] * lift],
						node(sd, u, v),
					);
				},
			});

		const beneath = (x, y, z, skin) => {
			const ax = abs(x);
			if (skin !== false || y < y0 - 0.004 || (ax > m.ax && y > m.sh[1] - 0.17)) return -1;
			const back = z < P.mid(y)[2];
			const k = clamp((yT - y) / (yT - y0)) * NF;
			const out = outer(back ? xB : xF, k) - ax;
			let d;
			if (!back && neck === 'square') d = ax - lerp(wN, inF, smooth(0, 1, k / NF));
			else {
				const [top, deep] = back
					? [yN, max(0.01, yN - m.sh[1] - 0.012)]
					: [yT, neck === 'slit' ? 0.014 : yT - y0 - 0.008];
				const g = back ? 0 : gap(y);
				d = min(
					ax < wN ? top - deep * sqrt(1 - (ax / wN) ** 2) - y : hypot(ax - wN, max(0, top - y)),
					g > 0 ? ax - g : 9,
				);
			}
			return min(d, out) + 0.004;
		};
		const piece = asCut(d, key, 'trunk', layer, { cover: beneath, hide: beneath });
		const W = NU + 1;
		const H1 = NV + 1;
		const U = piece.baseU;
		const find = p => {
			let k = 0;
			let d0 = 9;
			for (let i = 0; i < U.length; i += 3) {
				const d = abs(U[i] - p[0]) + abs(U[i + 1] - p[1]) + abs(U[i + 2] - p[2]);
				if (d < d0) {
					d0 = d;
					k = i / 3;
				}
			}
			return k;
		};
		const SD = [1, -1].map(sd => {
			const id = new Int32Array(W * H1);
			for (let j = 0; j < H1; j++) for (let k = 0; k < W; k++) id[j * W + k] = find(node(sd, k / NU, j / NV));
			return { sd, id };
		});
		const nor0 = piece.nor.slice();
		if (sees) piece.sees = sees;
		piece.before = keepCut;
		piece.after = (q, list, J) => {
			const { X0 } = q.asCut;
			q.asCut = null;
			evenTop(
				q,
				X0,
				nor0,
				SD,
				W,
				H1,
				th,
				beneathOf(list, q, layer),
				[f, b].map((e, n) => ({
					q: list.find(x => x.key === 'panel' + of[n]),
					j: n ? H1 - 1 : 0,
					A: ((e.span * RAD) / 2) * towards(y0, y0),
					back: n,
				})),
				P,
			);
		};
		return [piece];
	});

export const twoSided = p => p.from === 'shoulders' && !oneSided(p);
export const oneSided = p => p.from === 'shoulders' && abs(sin(p.at * RAD)) > 0.3;
export const sideOf = p => (sin(p.at * RAD) > 0 ? 1 : -1);
export const ofBack = p => cos(p.at * RAD) < 0;
// How far out a collar, a hood or a roll stands beside the neck, among what lies below this layer
const collarBeside = (m, layer) => {
	const u = m.sh[0] / 0.108;
	let x = 0;
	for (const q of ctx.list || []) {
		if (q.kind !== 'cloth' || q.space === 'head' || (q.layer ?? 0) >= layer || !q.idx?.length) continue;
		const X = q.pos;
		for (let i = 0; i < q.n; i++) {
			if (q.hold?.[i]) continue;
			const a = abs(X[i * 3]);
			if (
				a > x &&
				a > 0.055 * u &&
				a < 0.095 * u &&
				X[i * 3 + 1] > m.sh[1] + 0.06 * u &&
				X[i * 3 + 1] < m.sh[1] + 0.13 * u
			)
				x = a;
		}
	}
	return x;
};
// the clothes without a lowered hood: it lies on top of what hangs from the shoulders
const noHood = list =>
	list.map(q => {
		if (q.kind !== 'cloth' || !q.hold) return q;
		const I = [];
		for (let i = 0; i < q.idx.length; i += 3)
			if (!(q.hold[q.idx[i]] && q.hold[q.idx[i + 1]] && q.hold[q.idx[i + 2]]))
				I.push(q.idx[i], q.idx[i + 1], q.idx[i + 2]);
		return { ...q, idx: I };
	});
export const stoleEnd = (p, i, o = null, io = -1) =>
	lastNamed(J => {
		const m = M(J);
		const d = new Kit(m);
		const P = TRUNK(m);
		const face = KIT.FACE(m);
		const key = 'paneltop' + i;
		const lay = max(p.lay || 0, o?.lay || 0);
		const layer = 5.21 + lay * 0.05;
		const y0 = STOLE(m);
		const yT = m.sh[1] - 0.014;
		const sd = sideOf(p);
		const b0 = ofBack(p) ? 1 : 0;
		const wN = max((0.061 * m.sh[0]) / 0.108, min((0.092 * m.sh[0]) / 0.108, collarBeside(m, layer) + 0.005));
		const edge = q => {
			const a0 = q.at * RAD;
			const A = ((q.span * RAD) / 2) * towards(y0, y0);
			const X = [-1, 1].map(e => sd * P.at(a0 + e * A, y0, 0)[0]).sort((a, b) => a - b);
			return [max(0.004, X[0]), X[1]];
		};
		const E0 = edge(p);
		const E1 = o ? edge(o) : null;
		const wide = clamp(max(E0[1] - E0[0], E1 ? E1[1] - E1[0] : 0), 0.045, 0.115);
		const far = m.sh[0] + (0.012 * m.sh[0]) / 0.1;
		const rIn = clamp(E0[0], wN, max(wN, far - wide));
		const rOut = min(far, rIn + wide);
		const DOWN = o ? yT - y0 : 0.06;
		const across = (I, O, e) => lerp(I, O, e);
		const hole = f => ((0.028 * m.sh[0]) / 0.108) * sin(PI * clamp(f)) ** 1.5; // how far the outer edge curves in, f: 0 at the ridge, 1 at the panel
		const col = e => {
			const Q = [];
			const xr = across(rIn, rOut, e);
			const leg = (E, back, len, k) => {
				const f = k / NF;
				const x =
					(E ? lerp(xr, across(E[0], E[1], e), smooth(0, 1, f)) : xr + 0.004 * f) -
					(E ? hole(f) * smooth(0.35, 1, e) : 0);
				return face(x, yT - len * f, back);
			};
			for (let k = NF; k >= 0; k--) Q.push(leg(E0, b0, yT - y0, k));
			for (let r = 1; r <= NO; r++) {
				const t = r / (NO + 1);
				const z = lerp(face(xr, yT, b0).p[2], face(xr, yT, 1 - b0).p[2], t);
				Q.push({
					p: [xr, max(yT, topAt(m, xr, z)), z],
					n: KIT.norm([0, sin(t * PI) + 0.25, cos(t * PI) * (b0 ? -1 : 1)]),
				});
			}
			for (let k = 0; k <= NF; k++) Q.push(leg(E1, 1 - b0, DOWN, k));
			for (let s = 0; s < 5; s++) {
				const C = Q.map(q => q.p);
				const N = Q.map(q => q.n);
				for (let k = 1; k < Q.length - 1; k++)
					Q[k] = {
						p: C[k].map((v, c) => (C[k - 1][c] + v * 2 + C[k + 1][c]) / 4),
						n: KIT.norm(N[k].map((v, c) => N[k - 1][c] + v * 2 + N[k + 1][c])),
					};
			}
			return Q;
		};
		const G = Array.from({ length: NU + 1 }, (_, k) => col(k / NU));
		const lift = 0.006 + lay * 0.0045;
		const th = 0.003;
		const node = (u, v) => {
			const q = G[round(u * NU)][round(v * NV)];
			return (q.b ||= [sd * q.p[0], q.p[1], q.p[2]]);
		};
		d.sheet({
			nu: NU,
			nv: NV,
			inn: 'all',
			solid: 1,
			th,
			sg: 0,
			ri: 2,
			r: (u, v) => (o && v * NV > NF + NO / 2 ? 6 : 0),
			c: v => {
				const q = G[NU >> 1][round(v * NV)];
				return [sd * q.p[0], q.p[1] - 0.06, lerp(q.p[2], P.mid(q.p[1])[2], 0.6)];
			},
			w: (q, u, v) => d.wt(node(u, v), 'trunk'),
			P: (u, v) => {
				const q = G[round(u * NU)][round(v * NV)];
				return based(
					[sd * (q.p[0] + q.n[0] * lift), q.p[1] + q.n[1] * lift, q.p[2] + q.n[2] * lift],
					node(u, v),
				);
			},
		});
		const beneath = (x, y, z, skin) => {
			const ax = x * sd;
			if (skin !== false || ax <= 0 || y < (o ? y0 - 0.004 : y0)) return -1;
			const back = z < P.mid(y)[2] ? 1 : 0;
			const own = back === b0;
			const E = own ? E0 : E1;
			const f = clamp((yT - y) / (yT - y0));
			const end = own || o ? 9 : y - (yT - DOWN);
			const i0 = E ? lerp(rIn, E[0], smooth(0, 1, f)) : rIn;
			const i1 = E ? lerp(rOut, E[1], smooth(0, 1, f)) - hole(f) : rOut;
			return min(ax - i0, i1 - ax, end) + 0.004;
		};
		const piece = asCut(d, key, 'trunk', layer, { cover: beneath, hide: beneath });
		const W = NU + 1;
		const H1 = NV + 1;
		const U = piece.baseU;
		const find = q => {
			let k = 0;
			let d0 = 9;
			for (let i = 0; i < U.length; i += 3) {
				const e = abs(U[i] - q[0]) + abs(U[i + 1] - q[1]) + abs(U[i + 2] - q[2]);
				if (e < d0) {
					d0 = e;
					k = i / 3;
				}
			}
			return k;
		};
		const id = new Int32Array(W * H1);
		for (let j = 0; j < H1; j++) for (let k = 0; k < W; k++) id[j * W + k] = find(node(k / NU, j / NV));
		const nor0 = piece.nor.slice();
		piece.sees = noHood;
		piece.before = keepCut;
		piece.after = (q, list, J) => {
			const { X0 } = q.asCut;
			q.asCut = null;
			evenTop(
				q,
				X0,
				nor0,
				[{ sd, id }],
				W,
				H1,
				th,
				beneathOf(list, q, layer),
				[[p, i, 0], ...(o ? [[o, io, H1 - 1]] : [])].map(([e, n, j]) => ({
					q: list.find(x => x.key === 'panel' + n),
					j,
					A: ((e.span * RAD) / 2) * towards(y0, y0),
					back: ofBack(e),
					mid: e.at * RAD > PI ? e.at * RAD - TAU : e.at * RAD,
				})),
				P,
			);
		};
		return [piece];
	});
const own = (p, i, k, M) => {
	for (let c = 0; c < 4; c++) {
		const w = p.sw[i * 4 + c] * k;
		if (w) {
			const n = p.ids[p.si[i * 4 + c]];
			M.set(n, (M.get(n) || 0) + w);
		}
	}
	return M;
};
const sum = l => {
	const M = new Map();
	let t = 0;
	for (const [m, k] of l) {
		let a = 0;
		for (const v of m.values()) a += v;
		if (!a) continue;
		t += k;
		for (const [n, v] of m) M.set(n, (M.get(n) || 0) + (v / a) * k);
	}
	for (const [n, v] of M) M.set(n, v / (t || 1));
	return M;
};
const four = m => {
	const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
	const t = l.reduce((v, x) => v + x[1], 0) || 1;
	return l.map(([n, w]) => [n, w / t]);
};
const beneathOf = (list, q, layer) =>
	list.filter(
		x =>
			x !== q &&
			x.idx.length &&
			!/^panel/.test(x.key) &&
			((x.kind === 'skin' && x.key === 'body') ||
				(x.kind === 'cloth' &&
					(x.layer ?? 0) < layer &&
					!/^(gloves|shoes|bracers|greaves|hair)$/.test(x.key))),
	);
// things by their place: put them into every cell they reach, ask for the cell of a point
const cells = c => {
	const G = new Map();
	const key = (x, y, z) => (floor(x / c) + 512) * 1048576 + (floor(y / c) + 512) * 1024 + floor(z / c) + 512;
	return {
		put: (lo, hi, v) => {
			for (let x = floor(lo[0] / c); x <= floor(hi[0] / c); x++)
				for (let y = floor(lo[1] / c); y <= floor(hi[1] / c); y++)
					for (let z = floor(lo[2] / c); z <= floor(hi[2] / c); z++) {
						const k = (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
						const l = G.get(k);
						l ? l.push(v) : G.set(k, [v]);
					}
		},
		at: p => G.get(key(p[0], p[1], p[2])) || [],
	};
};
// the joints of the outermost cloth right beneath a place, taken from the very spot on its surface
const jointsUnder = (under, lo) => {
	const T = cells(0.03);
	for (const p of under)
		for (let i = 0; i < p.idx.length; i += 3) {
			const I = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
			if (p.leaf?.[I[0]]) continue;
			const [A, B, C] = I.map(v => [p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]]);
			if (max(A[1], B[1], C[1]) < lo || min(abs(A[0]), abs(B[0]), abs(C[0])) > 0.24) continue;
			const m = A.map((v, c) => (v + B[c] + C[c]) / 3);
			T.put(
				[0, 1, 2].map(c => min(A[c], B[c], C[c]) - 0.028),
				[0, 1, 2].map(c => max(A[c], B[c], C[c]) + 0.028),
				[
					p,
					I,
					A,
					B,
					C,
					m,
					max(
						hypot(A[0] - m[0], A[1] - m[1], A[2] - m[2]),
						hypot(B[0] - m[0], B[1] - m[1], B[2] - m[2]),
						hypot(C[0] - m[0], C[1] - m[1], C[2] - m[2]),
					),
				],
			);
		}
	return (o, n) => {
		const best = new Map();
		for (const [p, I, A, B, C, m, r] of T.at(o)) {
			const g = best.get(p);
			const d0 = g ? g[0] : 0.028;
			const dx = m[0] - o[0];
			const dy = m[1] - o[1];
			const dz = m[2] - o[2];
			const e = d0 + r;
			if (dx * dx + dy * dy + dz * dz > e * e) continue;
			const [u, v, w] = onFace(o, A, B, C);
			const q = A.map((x, c) => x * u + B[c] * v + C[c] * w);
			const d = hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
			if (d < d0)
				best.set(p, [d, (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1] + (q[2] - o[2]) * n[2], I, [u, v, w]]);
		}
		let top = null;
		for (const [p, g] of best) if (!top || g[1] > top[1][1]) top = [p, g];
		const M = new Map();
		if (top) top[1][2].forEach((v, c) => own(top[0], v, top[1][3][c], M));
		return M;
	};
};
// the nearest spot on a face, as shares of its three corners
const onFace = (p, a, b, c) => {
	const { sub } = KIT;
	const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
	const ab = sub(b, a);
	const ac = sub(c, a);
	const ap = sub(p, a);
	const d1 = dot(ab, ap);
	const d2 = dot(ac, ap);
	if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
	const bp = sub(p, b);
	const d3 = dot(ab, bp);
	const d4 = dot(ac, bp);
	if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
	const vc = d1 * d4 - d3 * d2;
	if (vc <= 0 && d1 >= 0 && d3 <= 0) {
		const v = d1 / (d1 - d3 || 1);
		return [1 - v, v, 0];
	}
	const cp = sub(p, c);
	const d5 = dot(ab, cp);
	const d6 = dot(ac, cp);
	if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
	const vb = d5 * d2 - d1 * d6;
	if (vb <= 0 && d2 >= 0 && d6 <= 0) {
		const w = d2 / (d2 - d6 || 1);
		return [1 - w, 0, w];
	}
	const va = d3 * d6 - d5 * d4;
	if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
		const w = (d4 - d3) / (d4 - d3 + (d5 - d6) || 1);
		return [0, 1 - w, w];
	}
	const k = 1 / (va + vb + vc || 1);
	return [1 - (vb + vc) * k, vb * k, vc * k];
};

function evenTop(q, X0, N0, SD, W, H, th, under, ends, P) {
	const S0 = !!q.sees;
	const of = Array.from({ length: q.baseU.length / 3 }, () => []);
	{
		const same = new Map();
		for (let b = 0; b < of.length; b++) {
			const k = [0, 1, 2].map(c => q.baseU[b * 3 + c] + 0).join();
			if (same.has(k)) of[b] = same.get(k);
			else same.set(k, of[b]);
		}
	}
	for (let i = 0; i < q.n; i++) of[q.baseI[i]].push(i);
	const get = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
	const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const X = q.pos;
	const { sub, norm, cross } = KIT;
	const near = cells(0.03);
	{
		let lo = 9;
		for (let i = 0; i < q.n; i++) lo = min(lo, X0[i * 3 + 1]);
		lo -= 0.02;
		for (const p of under)
			for (let i = 0; i < p.idx.length; i += 3) {
				const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
				if (
					p.leaf?.[a] ||
					(S0 && p.hold?.[a]) /* a lowered hood lies on top of a stole */ ||
					p.pos[a * 3 + 1] < lo
				)
					continue;
				const A = get(p.pos, a);
				const B = get(p.pos, b);
				const C = get(p.pos, c);
				if (min(abs(A[0]), abs(B[0]), abs(C[0])) > 0.16) continue;
				const k = clamp(
					ceil(max(hypot(...sub(A, B)), hypot(...sub(A, C)), hypot(...sub(B, C))) / 0.007),
					1,
					12,
				);
				for (let u = 0; u < k; u++)
					for (let v = 0; v < k - u; v++) {
						const f = (u + 1 / 3) / k;
						const g = (v + 1 / 3) / k;
						const spot = A.map((x, c) => x + (B[c] - x) * f + (C[c] - x) * g);
						near.put(
							spot.map(x => x - 0.035),
							spot.map(x => x + 0.035),
							spot,
						);
					}
			}
	}
	const S = SD.map(({ sd, id }) => {
		const O = [];
		const N = [];
		const B = [];
		for (const b of id) {
			const L = of[b] || [];
			const l = L.find(i => q.uv[i * 2] === 2) ?? L[0];
			const n = get(N0, l).map(v => -v);
			const o = L.find(i => dot(get(N0, i), n) > 0) ?? L[0];
			O.push(get(X0, o));
			N.push(norm([n[0] * 0.4, n[1], n[2]]));
			B.push(get(q.baseU, b));
		}
		const mix = (A, u, v) =>
			A.map((_, i) => {
				const j = floor(i / W);
				const k = i % W;
				const a = A[max(0, j - 1) * W + k];
				const b = A[min(H - 1, j + 1) * W + k];
				const c = A[j * W + max(0, k - 1)];
				const d = A[j * W + min(W - 1, k + 1)];
				const e = A[i];
				return Array.isArray(e)
					? e.map((x, t) => x * (1 - u - v) + ((a[t] + b[t]) * v) / 2 + ((c[t] + d[t]) * u) / 2)
					: e * (1 - u - v) + ((a + b) * v) / 2 + ((c + d) * u) / 2;
			});
		const D = O.map((o, e) => {
			const n = N[e];
			let h = -0.002;
			for (const [x, y, z] of near.at(o)) {
				const a = x - o[0];
				const b = y - o[1];
				const c = z - o[2];
				if (abs(a) > 0.05 || abs(b) > 0.05 || abs(c) > 0.05) continue;
				const k = a * n[0] + b * n[1] + c * n[2];
				if (k < h - 0.006 || k > 0.032) continue;
				const l = a * a + b * b + c * c - k * k;
				if (l < 0.00017) h = max(h, k + th + 0.0016 - l * 12);
			}
			return n.map(v => v * h);
		});
		let E = D;
		for (let r = 0; r < 10; r++) E = mix(E, 0.15, 0.5);
		let less = D.map((d, i) => {
			return max(0, dot(d, N[i]) - dot(E[i], N[i]));
		});
		less = less.map((_, i) => {
			const j = floor(i / W);
			const k = i % W;
			let m = 0;
			for (let a = -1; a < 2; a++)
				for (let b = -1; b < 2; b++) m = max(m, less[clamp(j + a, 0, H - 1) * W + clamp(k + b, 0, W - 1)]);
			return m;
		});
		for (let r = 0; r < 4; r++) less = mix(less, 0.2, 0.5);
		return { sd, id, N, B, T: O.map((o, i) => o.map((v, c) => v + E[i][c] + N[i][c] * less[i])) };
	});
	for (const { q: p, j, A, back, mid: m0 } of ends) {
		if (!p?.span) continue;
		let y = -9;
		for (let i = 0; i < p.n; i++) y = max(y, p.base[i * 3 + 1]);
		const mid = m0 ?? (back ? PI : 0);
		const R = [];
		for (let i = 0; i < p.n; i++)
			if (p.base[i * 3 + 1] > y - 1e-5) {
				const a = atan2(p.base[i * 3], p.base[i * 3 + 2] - P.mid(y)[2]);
				if (sin(a) * p.nor[i * 3] + cos(a) * p.nor[i * 3 + 2] > 0) R.push([p.span[i], i]);
			}
		if (R.length < 2) continue;
		R.sort((a, b) => a[0] - b[0]);
		for (const s of S)
			for (let k = 0; k < W; k++) {
				const e = j * W + k;
				const a = atan2(s.B[e][0], s.B[e][2] - P.mid(s.B[e][1])[2]);
				const f = clamp((atan2(sin(a - mid), cos(a - mid)) / A) * 0.5 + 0.5);
				let r = R.findIndex(v => v[0] >= f - 1e-6);
				if (r < 0) r = R.length - 1;
				const g = R[max(0, r - 1)];
				const h = R[r];
				const t = h[0] - g[0] < 1e-6 ? 1 : clamp((f - g[0]) / (h[0] - g[0]));
				const at = [0, 1, 2].map(
					c =>
						lerp(p.pos[g[1] * 3 + c], p.pos[h[1] * 3 + c], t) -
						0.0005 * lerp(p.nor[g[1] * 3 + c], p.nor[h[1] * 3 + c], t) -
						(c === 1 ? 0.002 : 0),
				);
				const d = sub(at, s.T[e]);
				for (let r = 0; r <= NF; r++) {
					const w = 1 - smooth(0, 1, r / NF);
					const i = (j ? j - r : r) * W + k;
					s.T[i] = s.T[i].map((v, c) => v + d[c] * w);
				}
				(s.end ||= new Map()).set(e, {
					n: norm([0, 1, 2].map(c => lerp(p.nor[g[1] * 3 + c], p.nor[h[1] * 3 + c], t))),
					p,
					i: g[1],
					i2: h[1],
					t,
				});
			}
	}
	for (const s of S)
		s.M = s.T.map((_, i) => {
			const j = floor(i / W);
			const k = i % W;
			const at = (a, b) => s.T[clamp(a, 0, H - 1) * W + clamp(b, 0, W - 1)];
			const n = norm(cross(sub(at(j, k + 1), at(j, k - 1)), sub(at(j + 1, k), at(j - 1, k))));
			return s.end?.get(i)?.n || (dot(n, s.N[i]) < 0 ? n.map(v => -v) : n);
		});
	if (S.length > 1)
		for (let j = 0; j < H; j++) {
			const e = j * W;
			const [a, b] = S;
			if (hypot(...sub(a.B[e], b.B[e])) > 0.0005) continue;
			const t = a.T[e].map((v, c) => (v + b.T[e][c]) / 2);
			const n = norm(a.M[e].map((v, c) => v + b.M[e][c]));
			a.T[e] = b.T[e] = t;
			a.M[e] = b.M[e] = n;
		} // where the two halves meet they are one cloth
	q.nor = q.nor.slice();
	q.ids = q.ids.slice();
	q.si = q.si.slice();
	q.sw = q.sw.slice();
	const idAt = n => {
		let k = q.ids.indexOf(n);
		if (k < 0) k = q.ids.push(n) - 1;
		return k;
	};
	const joints = jointsUnder(under, S[0].T[0][1] - 0.05);
	for (const s of S) {
		let L = s.T.map((o, e) => {
			return joints(o, s.N[e]);
		});
		for (let r = 0; r < 1; r++)
			L = L.map((m, e) => {
				const j = floor(e / W);
				const k = e % W;
				const at = (a, b) => L[clamp(a, 0, H - 1) * W + clamp(b, 0, W - 1)];
				return sum([
					[m, 2],
					[at(j - 1, k), 1],
					[at(j + 1, k), 1],
					[at(j, k - 1), 1],
					[at(j, k + 1), 1],
				]);
			});
		if (s.end)
			L = L.map((m, e) => {
				const j = floor(e / W);
				const k = e % W;
				const back = j > H / 2;
				const r = back ? H - 1 - j : j;
				const g = s.end.get((back ? H - 1 : 0) * W + k);
				return g && r < 4
					? sum([
							[own(g.p, g.i2, g.t, own(g.p, g.i, 1 - g.t, new Map())), 1 - r / 4],
							[m, r / 4],
						])
					: m;
			});
		s.L = L.map(m => four(m).map(([n, w]) => [idAt(n), w]));
	}
	if (S.length > 1) {
		const [a, b] = S;
		for (let j = 0; j < H; j++) if (hypot(...sub(a.T[j * W], b.T[j * W])) < 1e-6) b.L[j * W] = a.L[j * W];
	}
	for (const s of S)
		s.id.forEach((b, e) => {
			const n = s.M[e];
			for (const i of of[b] || []) {
				const o = dot(get(N0, i), s.N[e]) > 0;
				for (let c = 0; c < 3; c++) {
					X[i * 3 + c] = s.T[e][c] - (o ? 0 : n[c] * th);
					q.nor[i * 3 + c] = o ? n[c] : -n[c];
				}
				const l = s.L[e];
				if (l.length)
					for (let c = 0; c < 4; c++) {
						q.si[i * 4 + c] = l[c]?.[0] || 0;
						q.sw[i * 4 + c] = l[c]?.[1] || 0;
					}
			}
		});
}
// everything a list of panels is made of
export const isTier = p => p.from === 'neck';
// tiers from the longest, undermost one to the shortest on top
const tiersOf = L => {
	const T = L.filter(isTier).sort((a, b) => b.len - a.len);
	const most = T[0].len;
	return {
		part: lerp(0.14, 0.82, most / 100),
		ease: 0.009,
		close: -0.065,
		fall: max(...T.map(p => p.fall || 0)) / 100,
		list: T.map((p, k) => ({
			hem: p.len / most,
			slant: (p.slant || 0) / 100,
			edge: p.edge,
			edgeSize: (p.size || 0) / 100,
			wide: ((p.wide || 0) / 100) * (p.wide > 0 ? 0.13 : 0.07),
			r: [0, 6, 3][k],
		})),
	};
};
export const panelGear = all => {
	const L = all.filter(p => !isTier(p));
	const tab = L.findIndex(p => p.neck);
	const f = tab >= 0 ? tab : L.findIndex(p => twoSided(p) && !p.at);
	const b =
		tab >= 0
			? L.findIndex((p, i) => i !== tab && p.from === 'chest' && p.at === 180)
			: L.findIndex(p => twoSided(p) && p.at === 180);
	const yoke = tab < 0 && (f >= 0 || b >= 0);
	const one = L.map(oneSided);
	const mate = L.map(() => -1);
	L.forEach((p, i) => {
		if (!one[i] || ofBack(p)) return;
		const k = L.findIndex((q, j) => one[j] && ofBack(q) && sideOf(q) === sideOf(p) && !mate.includes(j));
		if (k >= 0) {
			mate[i] = k;
			mate[k] = i;
		}
	});
	const G = L.map((p, i) => ({
		key: 'panel' + i,
		make: J =>
			panel(
				p,
				i,
				yoke ? i === f || i === b || one[i] : (b >= 0 && (i === f || i === b)) || one[i],
				one[i],
				yoke && (i === f || i === b),
			)(J),
	}));
	L.forEach((p, i) => {
		if (one[i] && !(mate[i] >= 0 && ofBack(p)))
			G.push({
				key: 'paneltop' + i,
				make: J => stoleEnd(p, i, mate[i] >= 0 ? L[mate[i]] : null, mate[i])(J),
			});
	});
	if (all.some(isTier)) G.push({ key: 'cape', make: J => tieredCape(J, { tiers: tiersOf(all) }) });
	if (yoke) {
		const k = f >= 0 ? f : b;
		const A = L[f] || { ...L[b], at: 0 };
		const Z = L[b] || { ...L[f], at: 180 };
		G.push({
			key: 'paneltop' + k,
			make: J => topPiece(A, Z, k, { neck: 'round', of: [f, b], sees: noHood })(J),
		});
	} else if (b >= 0)
		G.push({
			key: 'paneltop' + f,
			make: J => topPiece(L[f], L[b], f, { neck: L[f].neck, cut: L[f].cut, of: [f, b] })(J),
		});
	return G;
};

function topFollows(q, list, hi, lo) {
	let y = 9;
	const B = q.baseU;
	const N = B.length / 3;
	const first = new Int32Array(N).fill(-1);
	for (let i = 0; i < q.n; i++) {
		const b = q.baseI[i];
		if (B[b * 3 + 1] < lo) continue;
		const x = B[b * 3];
		const z = B[b * 3 + 2];
		if (
			first[b] < 0 ||
			q.nor[i * 3] * x + q.nor[i * 3 + 2] * z > q.nor[first[b] * 3] * x + q.nor[first[b] * 3 + 2] * z
		)
			first[b] = i;
		y = min(y, q.pos[i * 3 + 1]);
	}
	if (y > 8) return;
	const at = jointsUnder(beneathOf(list, q, q.layer), y - 0.03);
	const W = new Map();
	q.ids = q.ids.slice();
	q.si = q.si.slice();
	q.sw = q.sw.slice();
	const idAt = n => {
		let k = q.ids.indexOf(n);
		if (k < 0) k = q.ids.push(n) - 1;
		return k;
	};
	for (let b = 0; b < N; b++) {
		const i = first[b];
		if (i < 0) continue;
		const k = smooth(lo, hi, B[b * 3 + 1]);
		const M = at(
			[q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]],
			[q.nor[i * 3], q.nor[i * 3 + 1], q.nor[i * 3 + 2]],
		);
		if (M.size)
			W.set(
				b,
				four(
					sum([
						[own(q, i, 1, new Map()), 1 - k],
						[M, k],
					]),
				).map(([n, w]) => [idAt(n), w]),
			);
	}
	for (let i = 0; i < q.n; i++) {
		const l = W.get(q.baseI[i]);
		if (l)
			for (let c = 0; c < 4; c++) {
				q.si[i * 4 + c] = l[c]?.[0] || 0;
				q.sw[i * 4 + c] = l[c]?.[1] || 0;
			}
	}
}
// colours by piece: { panel0: [six colours],
export const PLAIN = ['#c9a066', '#7a5a38'];
export const panelDyes = all => {
	const D = {};
	const six = c => [c[0], c[0], c[1], c[0], c[0], c[0]];
	const of = p => p.c || PLAIN;
	const L = all.filter(p => !isTier(p));
	const T = all.filter(isTier).sort((a, b) => b.len - a.len);
	L.forEach((p, i) => {
		D['panel' + i] = six(of(p));
		if (oneSided(p)) {
			const k = ofBack(p) ? null : L.find(q => oneSided(q) && ofBack(q) && sideOf(q) === sideOf(p));
			const c = six(of(p));
			if (k) c[1] = of(k)[0];
			D['paneltop' + i] = c;
		}
	});
	const ty = L.findIndex(p => p.neck) < 0 ? L.findIndex(p => twoSided(p) && !p.at) : -1;
	const tb = ty < 0 && !L.some(p => p.neck) ? L.findIndex(p => twoSided(p)) : -1;
	if (ty >= 0 || tb >= 0) {
		const k = max(ty, tb);
		const a = of(L[k]);
		const z = of(L.find(p => twoSided(p) && p.at === 180) || L[k]);
		D['paneltop' + k] = [a[0], z[0], a[1], a[0], a[0], a[0]];
	}
	const f = L.find(p => p.neck);
	if (f) {
		const k = L.find(p => p !== f && p.from === 'chest' && p.at === 180) || f;
		const a = of(f);
		const z = of(k);
		D['paneltop' + L.indexOf(f)] = [a[0], z[0], a[1], a[0], a[0], a[0]];
	}
	if (T.length) {
		const c = k => of(T[min(k, T.length - 1)])[0];
		D.cape = [c(0), c(1), of(T[0])[1], c(2), c(0), '#e2c06a'];
	}
	return D;
};
