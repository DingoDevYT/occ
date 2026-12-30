// Machine limbs
import * as THREE from 'three';
import { H, clamp, lerp, smooth, bump, ctx } from './avatar.js';
import { measure, Cloth } from './wear.js';
import { R } from './gear.js';
const { sin, cos, abs, max, min, round, hypot, atan2, sign } = Math;
const PI = Math.PI;
const TAU = PI * 2;
const norm = v => {
	const l = hypot(...v) || 1;
	return v.map(x => x / l);
};
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const S = (o, k) => clamp(o[k] ?? 0, -1, 1);
const only = b => [[H(b), 1]];
const sideOf = o => (o.side === 'left' ? 1 : o.side === 'right' ? -1 : 0);
// A closed shell between two points: prof gives [t, radius share] and reg the colour along it
function shell(c, bone, ax, rad, prof, o = {}) {
	const n = prof.length - 1;
	const d = norm(sub(ax(1), ax(0)));
	const u0 = norm(cross(d, abs(d[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]));
	const v0 = cross(d, u0);
	c.sheet({
		nu: o.nu || 28,
		nv: n * 2,
		wrap: 1,
		inn: 0,
		top: false,
		bot: false,
		sg: 0,
		soft: 0,
		c: v => ax(v * 1),
		w: () => only(bone),
		r: (u, v) => {
			const i = min(n - 1, Math.floor(v * n));
			return typeof o.r === 'function' ? o.r(u, v, i) : (prof[i][2] ?? 0);
		},
		P: (u, v) => {
			const f = v * n;
			const i = min(n - 1, Math.floor(f));
			const q = f - i;
			const t = lerp(prof[i][0], prof[i + 1][0], q);
			const k = lerp(prof[i][1], prof[i + 1][1], q);
			const a = TAU * u;
			const p = ax(t);
			const r1 = rad(clamp(t), a) * k;
			return add(add(p, u0, cos(a) * r1), v0, sin(a) * r1);
		},
	});
}
const orb = (c, bone, p, r1, col = 3, e = 1) =>
	c.add(
		b => b.blob(p, Array.isArray(r1) ? r1 : [r1, r1, r1], { e, nu: 20, nv: 14, soft: 1, col: R(col) }),
		only(bone),
	);
// a round hinge: axis across the limb
const hinge = (c, bone, p, axis, r1, w1, col = 3) => {
	const d = norm(axis);
	const u0 = norm(cross(d, abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
	const v0 = cross(d, u0);
	const pf = [
		[-1, 0, 5],
		[-1, 0.62, 5],
		[-0.92, 0.7, col],
		[-0.88, 1, col],
		[0.88, 1, col],
		[0.92, 0.7, 5],
		[1, 0.62, 5],
		[1, 0, 5],
	];
	c.sheet({
		nu: 24,
		nv: 7,
		wrap: 1,
		inn: 0,
		top: false,
		bot: false,
		sg: 0,
		soft: 0,
		c: () => p,
		w: () => only(bone),
		r: (u, v) => pf[min(6, Math.floor(v * 7))][2],
		P: (u, v) => {
			const q = pf[round(v * 7)];
			const a = TAU * u;
			return add(add(add(p, d, q[0] * w1), u0, cos(a) * r1 * q[1]), v0, sin(a) * r1 * q[1]);
		},
	});
};
// Sleeves lie over the arm
function underSleeve(p, list, J) {
	const A = J[H('L_UpperArm')];
	const E = J[H('L_LowerArm')];
	const W = J[H('L_Hand')];
	const axis = x => {
		const f = x < E[0] ? (x - A[0]) / (E[0] - A[0]) : 1 + (x - E[0]) / (W[0] - E[0]);
		const a = f < 1 ? A : E;
		const b = f < 1 ? E : W;
		const t = f < 1 ? f : f - 1;
		return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
	};
	const STEP = 0.01;
	const x0 = A[0] + 0.045;
	const NB = 80;
	const bin = x => Math.max(0, Math.min(NB - 1, Math.floor((x - x0) / STEP)));
	const out = {};
	let any = 0;
	for (const sd of [1, -1]) {
		const inner = new Float32Array(NB).fill(9);
		const full = new Float32Array(NB);
		let hem = 0;
		for (const q of list) {
			if (q === p || q.kind !== 'cloth' || q.trim || !q.idx?.length || !/^(outer|top|sleeves)$/.test(q.key))
				continue;
			const seen = new Uint8Array(q.n);
			for (const v of q.idx) {
				if (seen[v]) continue;
				seen[v] = 1;
				const x = q.pos[v * 3] * sd;
				if (x < x0 || x > W[0] + 0.06) continue;
				const c = axis(x);
				const r = hypot(q.pos[v * 3 + 1] - c[0], q.pos[v * 3 + 2] - c[1]);
				if (r > 0.16) continue;
				const b = bin(x);
				inner[b] = min(inner[b], r);
				full[b]++;
				hem = max(hem, x);
			}
		}
		if (hem < x0 + 0.02) continue;
		for (let r = 0; r < 4; r++)
			for (let b = 0; b < NB; b++)
				if (inner[b] > 8) inner[b] = min(b ? inner[b - 1] : 9, b < NB - 1 ? inner[b + 1] : 9);
		out[sd] = { hem, inner };
		any = 1;
	}
	if (!any) return;
	const X = (p.pos = p.pos.slice());
	const gone = new Uint8Array(p.n);
	for (let v = 0; v < p.n; v++) {
		const sd = X[v * 3] < 0 ? -1 : 1;
		const S = out[sd];
		if (!S) continue;
		const x = X[v * 3] * sd;
		const c = axis(x);
		const y = X[v * 3 + 1] - c[0];
		const z = X[v * 3 + 2] - c[1];
		const r = hypot(y, z);
		const rin = S.inner[bin(max(x, x0))];
		const wide = Math.max(0, rin - 0.045);
		const deep = S.hem - x;
		if (deep > 0.035 + wide * 2.2) {
			gone[v] = 1;
			continue;
		}
		if (deep > -0.004 && r > rin - 0.0045 && rin < 8) {
			const k = Math.max(0.55, (rin - 0.0045) / r);
			X[v * 3 + 1] = c[0] + y * k;
			X[v * 3 + 2] = c[1] + z * k;
		}
	}
	const I = [];
	for (let t = 0; t < p.idx.length; t += 3)
		if (!(gone[p.idx[t]] && gone[p.idx[t + 1]] && gone[p.idx[t + 2]]))
			I.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]);
	p.idx = I;
}
export const MECH = {
	// from the shoulder down, fingers and all. side: left | right | both. s: plate | slim | heavy
	arm(J, o = {}) {
		const m = measure(ctx.bodies.get(J));
		const c = new Cloth(m);
		const sd = sideOf(o);
		const fat = o.s === 'heavy' ? 1.2 : o.s === 'slim' ? 0.94 : 1.05;
		const sh = m.sh;
		const el = m.el;
		const wr = m.wr;
		const j = n => J[H('L_' + n)];
		const put = fn => (sd ? c.one(fn, sd) : c.half(fn));
		const along = (a, b) => t => [0, 1, 2].map(k => lerp(a[k], b[k], t));
		const rA = x => (t, a) => {
			let r = 0;
			for (let i = 0; i < 6; i++) r += m.arm.r(clamp(x(t), sh[0] + 0.045, wr[0] + 0.01), (i / 6) * TAU) / 6;
			return r;
		};
		put(c => {
			const A = along([sh[0] + 0.034, sh[1], sh[2]], el);
			const B = along(el, wr); // core first, thin, all the way
			shell(
				c,
				'L_UpperArm',
				A,
				() => 0.021,
				[
					[-0.1, 1, 3],
					[1, 1, 3],
				],
				{ nu: 14 },
			);
			shell(
				c,
				'L_LowerArm',
				B,
				() => 0.019,
				[
					[0, 1, 3],
					[1.02, 0.9, 3],
				],
				{ nu: 14 },
			);
			orb(c, 'L_UpperArm', [sh[0] + 0.012, sh[1], sh[2]], 0.043 * fat, 3);
			shell(
				c,
				'L_UpperArm',
				A,
				rA(t => lerp(sh[0] + 0.034, el[0], t)),
				[
					[0.0, 0.72, 6],
					[0.02, 1.1 * fat, 6],
					[0.1, 1.18 * fat, 6],
					[0.12, 1.12 * fat, 0],
					[0.4, 1.12 * fat, 0],
					[0.66, 1.1 * fat, 0],
					[0.8, 1.02 * fat, 6],
					[0.84, 0.96 * fat, 6],
					[0.845, 0.5, 3],
				],
			);
			hinge(c, 'L_UpperArm', el, [0, 1, 0], 0.029 * fat, 0.034 * fat, 3);
			shell(
				c,
				'L_LowerArm',
				B,
				rA(t => lerp(el[0], wr[0], t)),
				[
					[0.145, 0.5, 3],
					[0.15, 1.02 * fat, 6],
					[0.2, 1.16 * fat, 6],
					[0.22, 1.22 * fat, 0],
					[0.45, 1.24 * fat, 0],
					[0.72, 1.22 * fat, 0],
					[0.8, 1.26 * fat, 6],
					[0.88, 1.22 * fat, 6],
					[0.885, 0.55, 3],
				],
			);
			if (o.light !== 0)
				for (const f of [0.42, 0.5, 0.58])
					c.sheet({
						nu: 6,
						nv: 2,
						inn: 0,
						sg: 0,
						r: 4,
						soft: 0,
						th: 0.001,
						w: () => only('L_LowerArm'),
						c: () => B(f),
						P: (u, v) => {
							const t = f + (v - 0.5) * 0.045;
							const a = (u - 0.5) * 0.9;
							const x = lerp(el[0], wr[0], t);
							const q = m.armC(x);
							const r1 = rA(() => x)(0, 0) * 1.255 * fat;
							return [x, q[1] + r1 * cos(a), q[0] + r1 * sin(a)];
						},
					});
			const M1 = j('Middle1');
			const hp = [lerp(wr[0], M1[0], 0.5), lerp(wr[1], M1[1], 0.5) + 0.001, wr[2] + 0.002];
			orb(c, 'L_LowerArm', wr, 0.017, 3);
			c.add(
				b =>
					b.blob(hp, [(M1[0] - wr[0]) * 0.5, 0.0145, 0.037], { e: 0.55, nu: 24, nv: 16, soft: 1, col: R(0) }),
				only('L_Hand'),
			);
			c.add(
				b =>
					b.blob([hp[0], hp[1] + 0.0085, hp[2]], [(M1[0] - wr[0]) * 0.3, 0.0095, 0.024], {
						e: 0.5,
						nu: 20,
						nv: 12,
						soft: 1,
						col: R(6),
					}),
				only('L_Hand'),
			);
			for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
				const P = [1, 2, 3].map(i => j(f + i)).filter(Boolean);
				if (P.length < 3) continue;
				const tip = add(P[2], norm(sub(P[2], P[1])), hypot(...sub(P[2], P[1])) * 0.95);
				P.push(tip);
				const w1 = f === 'Little' ? 0.0066 : f === 'Thumb' ? 0.0088 : 0.0076;
				for (let i = 0; i < 3; i++) {
					orb(c, 'L_' + f + (i + 1), P[i], w1 * 0.82, 3);
					const ax = along(P[i], P[i + 1]);
					shell(
						c,
						'L_' + f + (i + 1),
						ax,
						() => w1 * (1 - i * 0.06),
						i < 2
							? [
									[0.13, 0.55, 3],
									[0.16, 0.98, 0],
									[0.3, 1.08, 0],
									[0.8, 1.02, 0],
									[0.86, 0.9, 6],
									[0.87, 0.5, 3],
								]
							: [
									[0.13, 0.55, 3],
									[0.16, 0.98, 0],
									[0.45, 1.04, 0],
									[0.8, 0.86, 0],
									[0.96, 0.5, 6],
									[1, 0.02, 6],
								],
						{ nu: 12 },
					);
				}
			}
		});
		const x0 = sh[0] + 0.016;
		return c.prim('mecharm', {
			layer: 0.5,
			cover: (x, y) => (y < sh[1] - 0.17 || (sd && x * sd < 0) ? -1 : abs(x) - x0),
			name: 'mech_CLOTH',
			settle: underSleeve,
		});
	},
	// from the hip joint down, with a jointed foot
	leg(J, o = {}) {
		const m = measure(ctx.bodies.get(J));
		const c = new Cloth(m);
		const sd = sideOf(o);
		const fat = o.s === 'heavy' ? 1.14 : o.s === 'slim' ? 0.92 : 1.0;
		const kn = m.kn;
		const an = m.an;
		const tb = J[H('L_ToeBase')];
		const yT = m.crotch - 0.055;
		const put = fn => (sd ? c.one(fn, sd) : c.half(fn));
		const along = (a, b) => t => [0, 1, 2].map(k => lerp(a[k], b[k], t));
		const C = y => {
			const q = m.legC(max(y, an[1]));
			return [q[0], y, q[1]];
		};
		const U = t => C(lerp(yT, kn[1], t));
		const D = t => C(lerp(kn[1], an[1], t));
		const rL = f => (t, a) => m.leg.r(clamp(f(t), an[1] + 0.012, m.crotch - 0.006), -a);
		// shells follow the leg's own section, so trousers and boots still fit over them
		const ring = (bone, ax, y, pf) => {
			const n = pf.length - 1;
			c.sheet({
				nu: 30,
				nv: n * 2,
				wrap: 1,
				inn: 0,
				top: false,
				bot: false,
				sg: 0,
				soft: 0,
				w: () => only(bone),
				c: v => ax(v),
				r: (u, v) => pf[min(n - 1, Math.floor(v * n))][2] ?? 0,
				P: (u, v) => {
					const f = v * n;
					const i = min(n - 1, Math.floor(f));
					const q = f - i;
					const t = lerp(pf[i][0], pf[i + 1][0], q);
					const k = lerp(pf[i][1], pf[i + 1][1], q);
					const a = TAU * u;
					const p = ax(t);
					const r1 = m.leg.r(clamp(p[1], an[1] + 0.012, m.crotch - 0.006), a) * k;
					return [max(0.0015, p[0] + r1 * sin(a)), p[1], p[2] + r1 * cos(a)];
				},
			});
		};
		put(c => {
			ring('L_UpperLeg', U, 0, [
				[-0.1, 0.62, 3],
				[1.02, 0.62, 3],
			]);
			ring('L_LowerLeg', D, 0, [
				[0, 0.6, 3],
				[1, 0.72, 3],
			]);
			ring('L_UpperLeg', U, 0, [
				[0.03, 0.62, 3],
				[0.035, 1.0 * fat, 6],
				[0.1, 1.05 * fat, 6],
				[0.12, 1.02 * fat, 0],
				[0.4, 1.03 * fat, 0],
				[0.72, 1.02 * fat, 0],
				[0.8, 1.05 * fat, 6],
				[0.865, 0.98 * fat, 6],
				[0.87, 0.6, 3],
			]);
			hinge(c, 'L_UpperLeg', kn, [1, 0, 0], 0.037 * fat, 0.043 * fat, 3);
			c.add(
				b =>
					b.blob([kn[0], kn[1] + 0.004, kn[2] + 0.036 * fat], [0.026, 0.036, 0.014], {
						e: 0.7,
						nu: 20,
						nv: 14,
						soft: 1,
						col: R(6),
					}),
				[
					[H('L_LowerLeg'), 0.5],
					[H('L_UpperLeg'), 0.5],
				],
			);
			ring('L_LowerLeg', D, 0, [
				[0.135, 0.6, 3],
				[0.14, 1.0 * fat, 6],
				[0.19, 1.07 * fat, 6],
				[0.21, 1.05 * fat, 0],
				[0.5, 1.05 * fat, 0],
				[0.74, 1.1 * fat, 0],
				[0.8, 1.16 * fat, 6],
				[0.885, 1.12 * fat, 6],
				[0.89, 0.7, 3],
			]);
			if (o.light !== 0)
				for (const f of [0.4, 0.47, 0.54])
					c.sheet({
						nu: 5,
						nv: 2,
						inn: 0,
						sg: 0,
						r: 4,
						soft: 0,
						w: () => only('L_LowerLeg'),
						c: () => D(f),
						P: (u, v) => {
							const t = f + (v - 0.5) * 0.04;
							const a = PI / 2 + (u - 0.5) * 0.55;
							const p = D(t);
							const r1 = m.leg.r(p[1], a) * 1.062 * fat;
							return [p[0] + r1 * sin(a), p[1], p[2] + r1 * cos(a)];
						},
					});
			orb(c, 'L_LowerLeg', [an[0], an[1] + 0.002, an[2]], 0.025, 3);
			const hx = an[0] + 0.006;
			c.add(
				b =>
					b.blob([hx, 0.04, lerp(an[2], tb[2], 0.22)], [0.031, 0.04, 0.066], {
						e: 0.55,
						nu: 26,
						nv: 18,
						soft: 1,
						col: R(0),
					}),
				only('L_Foot'),
			);
			c.add(
				b =>
					b.blob([hx, 0.02, an[2] - 0.03], [0.029, 0.021, 0.03], {
						e: 0.5,
						nu: 20,
						nv: 12,
						soft: 1,
						col: R(6),
					}),
				only('L_Foot'),
			);
			c.add(
				b =>
					b.blob([hx, 0.062, lerp(an[2], tb[2], 0.42)], [0.022, 0.014, 0.036], {
						e: 0.6,
						nu: 18,
						nv: 12,
						soft: 1,
						col: R(6),
					}),
				only('L_Foot'),
			);
			hinge(c, 'L_Foot', [hx + 0.002, 0.026, tb[2]], [1, 0, 0], 0.017, 0.032, 3);
			c.add(
				b =>
					b.blob([hx + 0.004, 0.023, tb[2] + 0.04], [0.036, 0.022, 0.036], {
						e: 0.55,
						nu: 24,
						nv: 16,
						soft: 1,
						col: R(0),
					}),
				only('L_ToeBase'),
			);
		});
		return c.prim('mechleg', {
			layer: 0.5,
			cover: (x, y) => (abs(x) > 0.34 || (sd && x * sd < 0) ? -1 : yT + 0.006 - y),
			name: 'mech_CLOTH',
		});
	},
};
// Panel lines for a whole machine body, in the form look.body coats use: { dye, glsl }
export const PANELS = {
	n: 'Machine panels',
	cols: ['Shell', 'Second shell', 'Seams', 'Joints', 'Light'],
	opts: { two: ['Two-tone', 0, 1, 1], light: ['Chest light', 0, 1, 1] },
	glsl: (J, o) => panels(J, o).glsl,
};
export function panels(J, o = {}) {
	const f = v => Number(v).toFixed(4);
	const j = n => J[H(n)];
	const sh = j('L_UpperArm');
	const el = j('L_LowerArm');
	const wr = j('L_Hand');
	const hip = j('L_UpperLeg');
	const kn = j('L_LowerLeg');
	const an = j('L_Foot');
	const nk = j('C_Neck');
	const uc = j('C_UpperChest');
	const sp = j('C_Spine');
	const W = 0.0011;
	return {
		dye: o.dye || ['#d8dce6', '#8a92a8', '#2a2e3c', '#3a4054', '#4ad0ff', '#c8ccd8'],
		glsl: `{ float ax = abs(R.x), seam = 0., joint = 0., sec = 0.; bool arm = ax > ${f(sh[0] + 0.02)} && R.y > ${f(sh[1] - 0.16)};
    #define LN(d) seam = max(seam, 1. - smoothstep(${f(W)}, ${f(W)} + fwidth(d) * 1.5, abs(d)))
    #define JT(d, w) joint = max(joint, 1. - smoothstep(w, w + fwidth(d) * 1.5, abs(d)))
    if (arm) { JT(ax - ${f(sh[0] + 0.034)}, .0065); JT(ax - ${f(el[0])}, .0085); JT(ax - ${f(wr[0] - 0.004)}, .0055); LN(ax - ${f(lerp(sh[0], el[0], 0.52))}); LN(ax - ${f(lerp(el[0], wr[0], 0.3))}); LN(ax - ${f(lerp(el[0], wr[0], 0.74))}); if (ax > ${f(sh[0] + 0.05)} && ax < ${f(wr[0] - 0.02)}) LN(R.z - ${f(sh[2])}); sec = step(${f(lerp(el[0], wr[0], 0.3))}, ax) * step(ax, ${f(lerp(el[0], wr[0], 0.74))}); }
    else if (R.y < ${f(hip[1] - 0.085)}) { JT(R.y - ${f(hip[1] - 0.1)}, .0060); JT(R.y - ${f(kn[1])}, .0100); JT(R.y - ${f(an[1] + 0.004)}, .0070); LN(R.y - ${f(lerp(hip[1], kn[1], 0.55))}); LN(R.y - ${f(lerp(kn[1], an[1], 0.24))}); LN(R.y - ${f(lerp(kn[1], an[1], 0.78))}); if (R.y > ${f(an[1] + 0.03)}) LN(ax - ${f(hip[0] * 0.86)}); sec = step(R.y, ${f(lerp(kn[1], an[1], 0.24))}) * step(${f(lerp(kn[1], an[1], 0.78))}, R.y); }
    else if (R.y < ${f(nk[1] + 0.05)}) { JT(R.y - ${f(nk[1] + 0.012)}, .0050); JT(R.y - ${f(sp[1] + 0.02)}, .0060); float v = R.y - ${f(uc[1] - 0.035)} - ax * .55; LN(v); LN(ax - ${f(sh[0] * 0.62)} - max(0., ${f(uc[1])} - R.y) * .25); LN(R.y - ${f(hip[1] + 0.012)} - ax * .5); if (R.y < ${f(uc[1] - 0.04)}) LN(R.x); sec = step(v, 0.) * step(${f(sp[1] + 0.026)}, R.y); }
    c = mix(uC[0], uC[1], sec * ${f(o.two ?? 1)}); c = mix(c, uC[2], seam); c = mix(c, uC[3], joint); ${o.light === 0 ? '' : `if (R.z > 0. && !arm) { float d = length(vec2(R.x, R.y - ${f(uc[1] - 0.012)})); c = mix(c, uC[2], 1. - smoothstep(.0150, .0162, d)); c = mix(c, uC[4], 1. - smoothstep(.0105, .0117, d)); }`} }`,
	};
}
